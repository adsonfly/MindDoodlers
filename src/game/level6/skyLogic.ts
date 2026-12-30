import { MathUtils as M, Vector3 } from "three";
import type { InputState, PlayerState } from "../types";
import type { StorageLike } from "../progressStorage";
import { PHYS, reverseGravity, stepPlayerPhysics } from "../physics";
import { Duel, type DuelCue, type DuelHud, type Phase } from "./duel";
import { box } from "../level5/gateLogic";

export const stages=["soar","bloom","vault","launch","hunted","wire","complete"] as const;
export type Stage=typeof stages[number];
export const lengths={departure:13, ambush:8, clash:11.4, reckoning:17.6};
export type Film=keyof typeof lengths;
export type Cue=DuelCue|"wing"|"snap"|"thunder"|"wind"|"light"|"lock"|"step"|"land"|"jump"|"hurt"|"up"|"down"|"gem"|"finish";
export interface SkyHud {
  movie:Film|null; duel:DuelHud|null; stage:Stage; speaker:string|null;
  hearts:number; gust:number; flying:boolean; danger:boolean; flash:number;
  fade:number; ready:boolean; secret:boolean; falls:number;
}
export const key="minddoodlers_shattered_sky_v1";
interface Save {stage:Stage; armourPhase:Phase; jewels:number; secret:boolean; seconds:number; falls:number}
export const height=7;
export const first=212, takeoff=254, mill=494;
export const platforms=[
  box("terrace",0,-214,15,13,-3,0),box("garden",-12,-213,6,6,-3,0),
  box("walkway",-8.25,-213,2,2.6,-.4,0),
  box("arch",0,-226,5.8,24,height,height+.8,"overhead"),
  box("perch",0,-236,10,8,-3,0),box("pier",0,-253,11,8,-3,0),
  box("windmill",0,-497,19,18,-3,0),
];
export const boards=Array.from({length:9},(_,i)=>box("slat"+i,0,-240.5-i,3.75,1,-.26,0));
export const rings=[
  [22,0,5],[43,-3,6],[68,-5,8],[91,0,6],[112,5,4],[137,6,7],[164,1,8],[188,-3,5],
];
export const debris=[[64,1,4],[110,-1,7],[160,-5,6]];
export const goals={
  soar:"Ride the wind rings",bloom:"Find the blue bloom",vault:"Cross the ceiling",
  launch:"Reach the kite",hunted:"Break Raven’s armour",wire:"Check on Raven",complete:"Above the Clouds",
};
export const actions={bloom:"Flip up",vault:"Flip down",launch:"Launch",wire:"Talk"};
// Distances increase into the scene. Checkpoints never store velocities or a position in midair.
const starts:Record<Stage,number>={soar:0,bloom:first,vault:217,launch:235,hunted:takeoff,wire:mill,complete:500};
const targets:Record<keyof typeof actions,number>={bloom:217,vault:235,launch:254,wire:498};
function fresh():Save{return {stage:"soar",armourPhase:0,jewels:0,secret:false,seconds:0,falls:0};}
export function readSky(storage?:StorageLike):Save|null{
  try{
    const s=JSON.parse((storage??localStorage).getItem(key)??"null");
    if(!s || !stages.includes(s.stage))return null;
    const count=(v:unknown)=>typeof v==="number" && Number.isFinite(v) && v>0 ? v:0;
    const mask=(1<<rings.length)-1;
    const armourPhase=s.armourPhase===1 || s.armourPhase===2?s.armourPhase:0;
    // Old chase saves at the mill predate the battle and have no armour checkpoint.
    const stage=s.stage==="wire" && s.armourPhase===undefined?"hunted":s.stage;
    return {stage,armourPhase,jewels:count(s.jewels)&mask,secret:s.secret===true,
      seconds:count(s.seconds),falls:Math.floor(count(s.falls))};
  }catch{return null;}
}
export class Flight {
  readonly p:PlayerState={
    pos:new Vector3(),vel:new Vector3(),yaw:Math.PI,gravDir:-1,visualRoll:0,grounded:true,
    coyoteTimer:0,jumpBufferTimer:0,walkPhase:0,speedRatio:0,expr:"neutral",exprTimer:0,squash:0,checkpointId:"soar",
  };
  readonly slats=boards.map(b=>({...b}));
  readonly boxes=[...platforms,...this.slats];
  readonly falling=boards.map(()=>0);
  readonly duel:Duel;
  readonly entry=new Vector3();
  state:Save;
  movie:Film|null=null;
  time=0;filmTime=0;elapsed=0;landing=0;
  toast="";toastLife=0;
  yaw=0;pitch=.28;flip=0;
  hearts=3;hurt=0;fade=0;gust=0;boost=0;bank=0;flare=0;
  lastRing=-1;
  private held=false;
  private used=false;
  constructor(restart=false,private readonly cue:(c:Cue)=>void=()=>{},private readonly storage?:StorageLike){
    this.duel=new Duel(cue);
    const save=restart?null:readSky(storage);
    this.state=save && save.stage!=="complete"?save:fresh();
    this.restore();
    if(!save || save.stage==="complete")this.startFilm("departure");
  }
  get stage(){return this.state.stage;}
  get index(){return stages.indexOf(this.stage);}
  get flying(){return this.stage==="soar"||this.stage==="hunted";}
  get s(){return -this.p.pos.z;}
  get battling(){return this.stage==="hunted" && !this.movie;}
  get shield(){return this.battling?this.duel.guard>0:this.gust>2.1;}
  get count(){return rings.reduce((n,_,i)=>n+((this.state.jewels>>i)&1),0);}
  get destination(){
    const s=this.stage;
    return s==="soar"?first:s==="hunted"?mill:s==="complete"?500:targets[s];
  }
  get distance(){return Math.hypot(this.p.pos.x,this.s-this.destination);}
  get action(){
    const s=this.stage;
    return s!=="soar" && s!=="hunted" && s!=="complete" && !this.movie && !this.flip &&
      this.p.grounded && this.distance<2.2 ? actions[s]:null;
  }
  get danger(){
    return this.battling && this.duel.threatened(this.p.pos);
  }
  get hint(){
    if(this.flip||this.action)return null;
    if(this.battling)return this.duel.hint(this.p.pos);
    if(this.flying){
      if(this.distance<18)return "Gliding in to land";
      if(this.elapsed<4.6)return "Steer with the stick  ·  Up to climb, down to dive";
      if(this.elapsed<8.5)return "Tap Gust to fly through rocks";
      if(this.count<2)return "Fly through the gold rings";
      return null;
    }
    if(this.stage==="bloom" && !this.state.secret)return "A glint behind the waterfall…";
    if(this.stage==="launch" && this.s<249)return "Keep moving across the bridge";
    return null;
  }
  private save(){
    try{(this.storage??localStorage).setItem(key,JSON.stringify(this.state));}catch{/* offline storage may be disabled */}
  }
  private tell(t:string){this.toast=t;this.toastLife=1.7;}
  restore(){
    const p=this.p,inv=this.stage==="vault";
    p.pos.set(0,inv?height:this.flying?5:0,-starts[this.stage]);p.vel.set(0,0,0);
    p.gravDir=inv?1:-1;p.visualRoll=inv?Math.PI:0;p.yaw=Math.PI;
    p.walkPhase=p.speedRatio=p.jumpBufferTimer=p.squash=0;p.grounded=!this.flying;
    p.coyoteTimer=PHYS.coyoteTime;p.checkpointId=this.stage;
    this.movie=null;this.pitch=.28;this.hearts=3;this.lastRing=-1;
    this.falling.fill(0);this.slats.forEach(b=>b.active=true);
    this.toastLife=this.elapsed=this.flip=this.yaw=this.hurt=this.gust=this.bank=this.boost=0;
    this.landing=this.fade=this.flare=this.filmTime=0;
    this.duel.reset(this.state.armourPhase);
    if(this.battling){
      p.pos.z=-takeoff-201*this.duel.progress;this.hearts=this.duel.hearts;
      this.duel.pose(p);
    }
  }
  private checkpoint(s:Stage){
    this.state.stage=s;this.restore();this.save();
  }
  startFilm(m:Film){
    this.movie=m;this.entry.copy(this.p.pos);this.filmTime=this.toastLife=0;
  }
  finishFilm(){
    const m=this.movie;if(!m)return;
    this.checkpoint(m==="departure"?"soar":m==="ambush"?"hunted":m==="clash"?"wire":"complete");
    if(m==="clash"){this.cue("land");this.tell("The storm has cleared");}
    if(m==="reckoning"){this.filmTime=lengths.reckoning;this.cue("finish");}
  }
  private retry(){
    this.state.falls++;this.restore();this.save();this.fade=1;this.tell(this.battling?"Armour checkpoint  ·  Try again":"Back at the checkpoint");
  }
  private hit(){
    if(this.hurt || this.shield)return;
    this.cue("hurt");this.hurt=1.15;this.hearts--;
    if(!this.hearts)this.retry();
  }
  private glide(dt:number,i:InputState,jump:boolean){
    const {pos,vel}=this.p;
    const old=this.s,end=this.destination;
    if(jump && this.gust===0 && old<end-16){this.gust=3.15;this.cue("wind");}
    const rate=this.shield?17:this.boost?13:9.4;
    const speed=M.damp(-vel.z||9.4,rate,6,dt);
    vel.z=-speed;
    pos.z-=speed*dt;
    const s=this.s;
    // A shallow bank, inertial drift and a gentle pull into a nearby wind
    // current. Release the stick to maintain height, including on touch.
    const ring=rings.find(([z])=>z>s && z-s<11);
    const pull=ring?1-M.smoothstep(Math.hypot(ring[1]-pos.x,ring[2]-pos.y),1.2,3.5):0;
    const steer=(v:number,d:number)=>v*7.6+(1-Math.abs(v))*pull*d*2.7;
    vel.x=M.damp(vel.x,steer(i.moveX,ring?ring[1]-pos.x:0),6,dt);
    vel.y=M.damp(vel.y,steer(i.moveY,ring?ring[2]-pos.y:0)*.84,6,dt);
    const trim=M.smoothstep(end-s,5,19);
    pos.x=M.clamp(pos.x+vel.x*dt*trim,-8,8);
    pos.y=M.clamp(pos.y+vel.y*dt*trim,trim,10);
    this.bank=M.damp(this.bank,-vel.x*.055*trim,5,dt);
    if(trim<1){
      pos.x=M.damp(pos.x,0,6*(1-trim),dt);
      pos.y=M.damp(pos.y,Math.max(0,end-s)*.18,10*(1-trim),dt);
    }
    if(s>=end){
      this.checkpoint("bloom");this.landing=.84;this.cue("land");this.tell("Safe landing  ·  Checkpoint");return;
    }
    rings.forEach(([z,x,y],idx)=>{
      if(old<z && s>=z && Math.hypot(pos.x-x,pos.y-y)<2.42){
        this.boost=1;this.flare=.55;this.lastRing=idx;
        this.state.jewels|=1<<idx;this.save();this.cue("gem");
      }
    });
    for(const [z,x,y] of debris){
      if(old<z && s>=z && Math.hypot(pos.x-x,pos.y-y)<2.04){this.hit();if(this.fade)return;}
    }
  }
  private battle(dt:number,i:InputState){
    const boss=this.duel;
    const result=boss.advance(dt,this.p,i);
    this.hearts=boss.hearts;this.hurt=boss.hit;
    this.bank=M.damp(this.bank,-this.p.vel.x*.041,7,dt);
    if(result==="retry"){this.retry();return;}
    if(this.state.armourPhase!==boss.phase){
      this.state.armourPhase=boss.phase;this.save();
    }
    if(result==="finish")this.startFilm("clash");
  }
  private walk(dt:number,i:InputState,jump:boolean,use:boolean){
    const {p,stage}=this;
    if(use && this.action){
      if(stage==="launch"||stage==="wire"){this.startFilm(stage==="wire"?"reckoning":"ambush");return;}
      this.flip=stage==="bloom"?1:-1;
      reverseGravity(p,this.flip>0?1:-1,3.6);this.cue(this.flip>0?"up":"down");
      p.vel.x=p.vel.z=0;
    }
    this.yaw+=i.camDeltaYaw;
    this.pitch=M.clamp(this.pitch+i.camDeltaPitch,.04,.53);
    const before=p.walkPhase;
    stepPlayerPhysics(p,this.flip?{...i,moveX:0,moveY:0,jumpPressed:false}:{...i,jumpPressed:jump},this.yaw,this.boxes,dt,()=>this.cue("land"),()=>this.cue("jump"));
    if(this.flip){
      p.pos.x=M.damp(p.pos.x,0,9,dt);p.pos.z=M.damp(p.pos.z,-this.destination,9,dt);
      if(p.grounded){this.checkpoint(this.flip>0?"vault":"launch");this.cue("light");}
      return;
    }
    if(p.grounded && Math.floor(before*2)!==Math.floor(p.walkPhase*2))this.cue("step");
    if(stage==="bloom" && !this.state.secret && p.grounded && Math.hypot(p.pos.x+12,this.s-213)<1.7){
      this.state.secret=true;this.save();this.cue("gem");this.tell("Secret island  ·  Star diamond");
    }
    if(stage==="launch")this.slats.forEach((b,k)=>{
      if(this.s>242+k && !this.falling[k]){this.falling[k]=.01;b.active=false;if(k%3===0)this.cue("snap");}
      if(this.falling[k])this.falling[k]+=dt;
    });
    if(p.pos.y>height+3 || p.pos.y< -3.4){this.cue("hurt");this.retry();}
  }
  advance(dt:number,i:InputState){
    if(dt<=0 || this.stage==="complete")return;
    this.time+=dt;this.state.seconds+=dt;
    const jump=i.jumpPressed&&!this.held,use=i.interactPressed&&!this.used;
    this.held=i.jumpPressed;this.used=i.interactPressed;
    if(this.movie){
      const old=this.filmTime;this.filmTime+=dt;
      const at=(t:number)=>old<t && this.filmTime>=t;
      if(this.movie==="departure"){
        if(at(3.8))this.cue("snap");if(at(6.8))this.cue("light");if(at(9.4))this.cue("wind");
      }else if(this.movie==="ambush"){
        if(at(.8)||at(3.5))this.cue("wing");if(at(2.25))this.cue("thunder");if(at(5.45))this.cue("wind");
      }else if(this.movie==="clash"){
        if(at(1.55))this.cue("thunder");if(at(3.56))this.cue("burst");
        if(at(4.42))this.cue("shatter");if(at(6.35))this.cue("wing");
        if(at(8.32))this.cue("thunder");if(at(10.76))this.cue("land");
      }else{
        if(at(8.76))this.cue("light");if(at(12.58))this.cue("snap");
      }
      if(this.filmTime>=lengths[this.movie])this.finishFilm();
      return;
    }
    this.elapsed+=dt;
    const decay=(v:number)=>Math.max(0,v-dt);
    this.fade=Math.max(0,this.fade-dt/.38);this.landing=decay(this.landing);
    this.gust=decay(this.gust);this.boost=decay(this.boost);this.toastLife=decay(this.toastLife);
    this.flare=decay(this.flare);this.hurt=decay(this.hurt);
    if(this.battling)this.battle(dt,i);
    else if(this.flying)this.glide(dt,i,jump);
    else this.walk(dt,i,jump,use);
  }
}

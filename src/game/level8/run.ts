import {MathUtils,Vector3} from "three";
import {respawnAtCheckpoint,stepPlayerPhysics} from "../physics";
import {claimRewardedAdHearts,consumeChanceHeart,heartsFor,loadPlayerProgress,type StorageLike} from "../progressStorage";
import type {InputState,PlayerState} from "../types";
import {arena,boss,centre,cityFloor,code,dials,distance,gate,glyphs,ground,heights,idols,inscription,intro,
  lengths,mirrors,order,relicText,secrets,stages,start,tablet,tombClue,waves,type Stage,type Film,type Point} from "./route";
import {Battle} from "./battle";

export type Cue="stone"|"glass"|"thunder"|"wind"|"shift"|"warning"|"step"|"hit"|"land"|"drip"|"wing";
export const saveKey="minddoodlers_sun_1";
interface Save{
  stage:Stage;seen:boolean;seconds:number;falls:number;guard:number;relics:number;
  angles:number[];script:number;rings:number[];unsealed:boolean;wave:number;kills:number;energy:number;
}
export interface SunHud{
  stage:Stage;movie:Film|null;falls:number;secrets:number;kills:number;count:string;speaker:string;fade:number;flash:number;
  radar:{x:number;y:number;king:boolean;wind:boolean}[];
  action:string;danger:boolean;hp:number;max:number;guard:number;energy:number;call:number;roll:number;aim:number;range:number;
  lit:boolean;charge:number;ultimate:boolean;combo:number;
}
const fresh=():Save=>({stage:"mirrors",seen:false,seconds:0,falls:0,guard:4,relics:0,angles:[2,1,3],
  script:0,rings:[0,0,0],unsealed:false,wave:0,kills:0,energy:0});
const valid=(n:number,max:number)=>Number.isInteger(n)&&n>=0&&n<=max;
const validWheels=(arr:number[])=>Array.isArray(arr)&&arr.length===3&&arr.every(n=>valid(n,3));
function local(store?:StorageLike){
  try{return store??(typeof window==="undefined"?undefined:window.localStorage);}catch{return undefined;}
}
export function readSun(store?:StorageLike):Save|null{
  try{
    const d=JSON.parse(local(store)?.getItem(saveKey)??"null") as Save;
    if(!d||!stages.includes(d.stage)||typeof d.seen!=="boolean"||typeof d.unsealed!=="boolean"||
      !validWheels(d.angles)||!validWheels(d.rings)||!valid(d.wave,waves.length-1)||!valid(d.script,3)||
      !valid(d.guard,4)||!valid(d.relics,63)||d.energy>100||
      ![d.seconds,d.falls,d.kills,d.energy].every(n=>Number.isFinite(n)&&n>=0))return null;
    return d;
  }catch{return null;}
}
const beats:Partial<Record<Film,[number,Cue][]>>={
  awakening:[[.5,"stone"],[5,"warning"],[7.6,"thunder"],[9,"stone"],[11,"wing"],[12.8,"wind"],[17,"wing"],[22,"wind"],[28.2,"land"]],
  inscription:[[1,"glass"],[4,"stone"],[8,"wing"]],confession:[[1,"stone"],[8,"warning"],[12,"wing"]],
  rising:[[2,"warning"],[4.5,"stone"],[7.6,"stone"],[11,"hit"],[13.5,"wing"],[17.5,"thunder"]],
  pharaoh:[[1,"stone"],[4,"stone"],[7,"warning"],[11,"thunder"]],
  tempest:[[1,"stone"],[3,"wind"],[6,"wind"]],fracture:[[1,"thunder"],[6,"warning"]],
  reflection:[[.35,"thunder"],[2,"glass"],[6,"wind"],[12,"drip"],[19,"stone"],[26,"warning"],[32,"shift"]],
};
export class SunRun{
  state:Save;
  p:PlayerState={pos:new Vector3(),vel:new Vector3(),grounded:true,yaw:Math.PI,gravDir:-1,visualRoll:0,
    coyoteTimer:0,jumpBufferTimer:0,walkPhase:0,speedRatio:0,expr:"neutral",exprTimer:0,squash:0,checkpointId:""};
  hearts:number;
  movie:Film|null=null;
  f=0;t=0;pitch=0;yaw=0;hurt=0;toast="";life=0;cast=0;scout=0;
  fight!:Battle;
  constructor(restart=false,readonly cue:(s:Cue)=>void=()=>{},private store?:StorageLike){
    const prior=restart?null:readSun(store);
    this.state=prior&&!(prior.stage==="complete"&&prior.seen)?prior:fresh();
    this.hearts=heartsFor(8,loadPlayerProgress(store));
    this.restore();this.movie=this.state.seen?null:this.intro;this.save();
  }
  private save(){try{local(this.store)?.setItem(saveKey,JSON.stringify(this.state));}catch{/* Session only. */}}
  get stage(){return this.state.stage;}
  get intro(){return this.stage==="tomb"&&this.state.unsealed?"confession":intro[this.stage]??null;}
  get x(){return this.p.pos.x;}
  get z(){return this.p.pos.z;}
  get solved(){return this.state.angles.filter(n=>!n).length;}
  get relicCount(){return secrets.filter((_,k)=>this.state.relics&(1<<k)).length;}
  get battling(){return arena(this.stage);}
  get clue(){
    const d=this.state;
    if(this.battling)return null;
    if(this.stage==="mirrors"){
      const k=d.angles.findIndex(n=>n!==0);
      if(k===1&&this.p.pos.y<.5&&Math.hypot(this.x-26,this.z-37.48)>1.6)return [26,37.48] as Point;
      return mirrors[k]??tablet;
    }
    if(this.stage==="script"){
      if(!d.script)return tablet;
      return this.scout?idols[order[d.script-1]]:this.z<-5?[-28,-2] as Point:null;
    }
    if(!d.unsealed)return dials[d.rings.findIndex((n,k)=>n!==code[k])];
    return gate;
  }
  near(pt:Point,r=2.42){return distance(this.x,this.z,pt)<r;}
  get active(){
    if(!this.p.grounded||this.movie||this.battling)return -1;
    if(this.stage==="mirrors")return mirrors.findIndex((pt,k)=>this.near(pt)&&Math.abs(this.p.pos.y-heights[k])<.5);
    if(this.stage==="script")return this.state.script?idols.findIndex(pt=>this.near(pt)):this.near(tablet)?3:-1;
    if(this.state.unsealed)return this.near(gate,3)?3:-1;
    return dials.findIndex(pt=>this.near(pt));
  }
  get action(){
    const k=this.active;
    if(k===-1)return "";
    if(this.stage==="mirrors")return this.state.angles[k]?"Rotate":"";
    if(this.stage==="script")return k===3?"Read":glyphs[k];
    return k===3?"Enter":"Turn";
  }
  get count(){
    const d=this.state;
    if(this.stage==="army")return "Wave "+(d.wave+1)+" of 4 · "+(waves[d.wave].length-this.fight.spawned+this.fight.alive.length)+" left";
    if(boss(this.stage))return "Pharaoh · "+(stages.indexOf(this.stage)-3)+" / 3";
    if(this.stage==="script")return d.script?"Seals · "+(d.script-1)+" / 3":"West temple";
    if(this.stage==="tomb")return d.unsealed?"The burial ground":d.rings.map(n=>glyphs[n]).join(" · ");
    return "Mirrors "+this.solved+" / 3  ·  Relics "+this.relicCount+" / 6";
  }
  get hint():string{
    const d=this.state,b=this.fight;
    if(this.battling){
      if(b.thunder)return "Thunder Eclipse";
      if(b.ready)return "Unleash Thunder Eclipse!";
      if(b.danger)return b.mobs.some(m=>m.wind&&m.attack==="quake")?"Jump the ground smash!":"Roll as the red circle closes";
      if(b.charge>.32)return "Hold Strike to charge a gravity slam";
      if(this.stage==="storm"||this.stage==="crown")return b.open?"Strike the exposed jewel!":"Call Raven to expose the jewel";
      if(this.stage==="duel")return "Dodge his blade, then strike";
      if(b.alive.some(m=>m.kind==="priest"))return "Stop the priest before he raises more guards";
      if(b.alive.some(m=>m.kind==="guardian"))return "Hold Strike to break the shields";
      return "Strike in combos · Jump and strike to slam";
    }
    if(this.stage==="mirrors"){
      if(this.action)return "Turn the beam toward the gold marker";
      if(this.state.angles[0]===0&&this.state.angles[1]!==0&&this.p.pos.y<3.5)return "Jump up the east rooftop steps";
      return this.solved?"Follow the light to the next mirror":"Find the sun mirrors · Call Raven for guidance";
    }
    if(this.stage==="script")return d.script?inscription:"Read the tablet in the west temple";
    if(d.unsealed)return "Meet Raven at the burial ground";
    return tombClue;
  }
  restore(){
    const d=this.state;
    const spawn=this.battling?[0,centre+10]:this.stage==="script"?[-28,5]:
      this.stage==="tomb"?d.unsealed?[27,-3]:[-28,2]:start;
    respawnAtCheckpoint(this.p,{id:this.stage,label:this.stage,pos:[spawn[0],0,spawn[1]],gravDir:-1,yaw:Math.PI});
    this.p.speedRatio=this.p.squash=0;this.p.grounded=true;
    this.yaw=this.pitch=this.cast=this.scout=this.hurt=0;
    this.fight=new Battle(this.stage,d.wave,this.cue,()=>this.damage(),(s,l)=>this.tell(s,l));
    this.fight.power=d.energy;
  }
  revive(){
    if(this.hearts)return;
    this.hearts=heartsFor(8,claimRewardedAdHearts(this.store,8));this.state.guard=4;this.restore();this.save();
  }
  private damage(){
    if(!this.hearts)return;
    this.hurt=.44;this.cue("hit");
    if(--this.state.guard<=0){
      this.hearts=consumeChanceHeart(this.hearts,this.store,8).heartsRemaining;this.state.falls++;
      this.state.guard=this.hearts?4:0;this.tell("Heart lost",1);
    }
    this.save();
  }
  private tell(s:string,l=2){this.life=l;this.toast=s;}
  private enter(s:Stage){
    this.state.stage=s;this.state.seen=false;this.f=this.life=0;
    this.restore();this.movie=this.intro;this.save();
  }
  finishFilm(){
    if(!this.hearts||!this.movie)return;
    this.movie=null;this.state.seen=true;this.f=0;this.save();
  }
  private use(){
    const k=this.active,d=this.state;
    if(k<0||!this.action)return;
    this.cast=.39;this.cue("glass");
    if(this.stage==="mirrors"){
      d.angles[k]=(d.angles[k]+1)%4;
      if(!d.angles[k])this.tell("Sun mirror aligned · "+this.solved+" / 3");
      if(this.solved===3)this.enter("script");
    }else if(this.stage==="script"){
      if(!d.script){d.script=1;this.tell("Touch the three seals in the order of the story",3);}
      else if(k===order[d.script-1]){
        if(d.script===3)this.enter("tomb");
        else{d.script++;this.tell("Seal "+(d.script-1)+" lit");}
      }else{d.script=1;this.cue("warning");this.tell("The seals reset. Which sign came first?",2.5);}
    }else if(k===3)this.enter("army");
    else{
      d.rings[k]=(d.rings[k]+1)%4;
      if(d.rings.every((n,j)=>n===code[j])){
        d.unsealed=true;d.seen=false;this.movie="confession";this.f=0;
      }
    }
    this.save();
  }
  advance(dt:number,i:InputState){
    if(dt<=0||!this.hearts||this.stage==="complete"&&!this.movie)return;
    const tick=(v:number)=>Math.max(0,v-dt);
    this.t+=dt;this.life=tick(this.life);this.hurt=tick(this.hurt);
    if(this.movie){
      const before=this.f;this.f+=dt;
      for(const [at,s] of beats[this.movie]??[])if(before<at&&this.f>=at)this.cue(s);
      if(this.f>=lengths[this.movie])this.finishFilm();
      return;
    }
    const d=this.state,p=this.p,b=this.fight;
    d.seconds+=dt;this.cast=tick(this.cast);this.scout=tick(this.scout);
    if(!this.battling){
      if(i.interactPressed&&this.action){this.use();return;}
      if(i.gravityPulsePressed){
        this.scout=6;this.cue("wing");
        if(this.stage==="script"&&d.script)this.tell("Raven · "+glyphs[order[d.script-1]]+" is next");
        if(this.stage==="tomb"&&!d.unsealed)this.tell("Raven · Read the rings from left to right");
      }
      if(Math.floor(this.t/5)!==Math.floor((this.t-dt)/5))this.cue("wind");
      secrets.forEach((pt,k)=>{
        if(!(d.relics&(1<<k))&&this.near(pt,1.45)&&Math.abs(p.pos.y-(k===2?3.6:0))<1.5){
          d.relics|=1<<k;d.energy=Math.min(100,d.energy+12);
          this.tell(relicText[k]+"  ·  +12% Eclipse",3.7);this.cue("glass");this.save();
        }
      });
    }
    const last=p.walkPhase;
    if(!b.thunder){
      this.yaw+=i.camDeltaYaw;this.pitch=MathUtils.clamp(this.pitch+i.camDeltaPitch,-.28,.68);
      stepPlayerPhysics(p,i,this.yaw,this.battling?[ground]:cityFloor,dt,()=>this.cue("land"),()=>this.cue("wing"));
      if(Math.floor(last*2)!==Math.floor(p.walkPhase*2))this.cue("step");
    }
    if(!this.battling){
      p.pos.x=MathUtils.clamp(p.pos.x,-46,46);p.pos.z=MathUtils.clamp(p.pos.z,-20,56);
      // Leave a clear landing just inside the necropolis until the tomb opens.
      if(this.z<-14&&Math.abs(this.x)>5)p.pos.z=-14;
      return;
    }
    b.update(dt,i,p);
    if(!this.hearts||!b.victory||b.thunder)return;
    d.kills+=b.defeated;d.energy=b.power;
    if(this.stage==="army"&&d.wave<waves.length-1){
      d.wave++;this.restore();this.tell("Wave "+(d.wave+1)+" · Checkpoint",2);this.save();
    }else this.enter(stages[stages.indexOf(this.stage)+1]);
  }
}

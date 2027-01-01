import { MathUtils, Vector3 } from "three";
import { respawnAtCheckpoint, reverseGravity, stepPlayerPhysics } from "../physics";
import { claimRewardedAdHearts, consumeChanceHeart, heartsFor, loadPlayerProgress, type StorageLike } from "../progressStorage";
import type { InputState, PlayerState } from "../types";
import { Guardian, type Sound } from "./guardian";
import { allFeathers, feathers, hasFeather, readRecord, recordKey, type MillRecord } from "./feathers";
import { beamX, bladeS, boosts, brakes, ceiling, chains, circuit, connected, direction, exits, films, freeWindow,
  impacts, initial, layout, locks, movies, pendulums, presses, pressHeight, pressPhase, rooms, saws, swing,
  target, type Film, type Room } from "./route";

export const saveKey="minddoodlers_windmill_1";
const boostDuration=1.8;
export interface MillHud {
  stage:Room; movie:Film|null; speaker:string; fade:number; flash:number; action:string; power:string;
  warning:number; shield:number; thunder:number; hp:number; danger:boolean; count:string; falls:number;
  record:MillRecord; newBest:boolean; perfect:boolean; counterReady:boolean; exposed:number;
  pickup:boolean; gliding:boolean;
}
export interface Progress {
  stage:Room; step:number; turns:number[]; seconds:number; falls:number; flips:number; seen:boolean;
}
function fresh():Progress{return {stage:"bridge",step:0,turns:initial.slice(),seconds:0,falls:0,flips:0,seen:false};}
function local(storage?:StorageLike){
  try{return storage??(typeof window!=="undefined"?window.localStorage:undefined);}
  catch{return undefined;}
}
export function readMill(storage?:StorageLike):Progress|null{
  try{
    const p=JSON.parse(local(storage)?.getItem(saveKey)??"null") as Progress;
    if(!p||!rooms.includes(p.stage)||!Array.isArray(p.turns)||p.turns.length!==target.length||
      !p.turns.every(n=>Number.isInteger(n)&&n>=0&&n<4))return null;
    const max={bridge:3,works:3,gravity:4,rescue:3,core:0,guardian:2,complete:0};
    if(!Number.isInteger(p.step)||p.step<0||p.step>max[p.stage])return null;
    return p;
  }catch{return null;}
}

export class MillRun {
  state:Progress;
  record:MillRecord;
  newBest=false;
  bank=0;pickup=0;
  readonly pickupPos=new Vector3();
  p:PlayerState={pos:new Vector3(),vel:new Vector3(),grounded:true,yaw:Math.PI,gravDir:-1,visualRoll:0,
    coyoteTimer:0,jumpBufferTimer:0,walkPhase:0,speedRatio:0,expr:"neutral",exprTimer:0,squash:0,checkpointId:""};
  hearts:number;
  movie:Film|null=null;filmTime=0;time=0;roomTime=0;hurt=0;cast=0;invulnerable=0;
  toast="";toastLife=0;shield=0;impact=0;warning=0;rockX=0;rockS=0;
  boost=0;takeoff=new Vector3();yaw=0;pitch=0;
  floor=layout("bridge");falling=new Map<string,number>();boss=new Guardian();
  constructor(restart=false,readonly cue:(s:Sound)=>void=()=>{},private storage?:StorageLike){
    const prior=restart?null:readMill(storage);
    this.state=prior&&prior.stage!=="complete"?prior:fresh();
    this.record=readRecord(local(storage));
    this.hearts=heartsFor(7,loadPlayerProgress(storage));
    this.restore();
    this.movie=this.state.seen?null:movies[this.stage];
    this.save();
  }
  private save(){try{local(this.storage)?.setItem(saveKey,JSON.stringify(this.state));}catch{/* private browsing */}}
  private saveRecord(){
    try{local(this.storage)?.setItem(recordKey,JSON.stringify(this.record));}catch{/* keep session rewards */}
  }
  private collect(){
    if(this.record.mask===allFeathers)return;
    const centerY=this.p.pos.y-this.p.gravDir*.84;
    for(let i=0;i<feathers.length;i++){
      const f=feathers[i];
      if(f.room!==this.stage||hasFeather(this.record.mask,i))continue;
      if(this.stage==="bridge"&&(!this.boost||this.step!==i))continue;
      if(Math.abs(f.y-centerY)>1.03||Math.hypot(f.x-this.p.pos.x,f.s-this.s)>1.22)continue;
      this.record={...this.record,mask:this.record.mask|(1<<i)};
      this.pickup=1.35;this.pickupPos.set(f.x,f.y,-f.s);
      this.cue(this.record.mask===allFeathers?"ready":"gem");
      this.saveRecord();
      break;
    }
  }
  get stage(){return this.state.stage;}
  get step(){return this.state.step;}
  get s(){return -this.p.pos.z;}
  get flightArc(){return Math.sin(this.boost*Math.PI/boostDuration);}
  get energy(){return connected(this.state.turns);}
  get nearExit(){return this.s>=exits[this.stage]-2.3&&Math.abs(this.p.pos.x)<2.6;}
  get up(){return this.p.gravDir===1;}
  near(pt:number[],r=2.25){return Math.hypot(this.p.pos.x-pt[0],this.s-pt[1])<r;}
  get safe(){return this.stage==="bridge"&&this.step<3&&!this.boost&&this.s>=boosts[this.step][0]-4.2;}
  get next(){
    switch(this.stage){
      case "works":return brakes[this.step];
      case "gravity":return locks[this.step];
      case "rescue":return chains[this.step];
      case "core":return circuit[this.energy];
    }
  }
  get action(){
    if(this.movie||this.boost||!this.p.grounded)return "";
    if(this.stage==="guardian")return this.boss.final?"Unite":"";
    if(this.next)return this.near(this.next)&&(this.stage!=="gravity"||this.up===(this.step%2===0))?
      this.stage==="works"?"Brake":this.stage==="gravity"?"Seal":this.stage==="rescue"?
      (freeWindow(this.roomTime,this.step)?"Release":""):"Turn":"";
    if(!this.nearExit)return "";
    return this.stage==="bridge"?"Enter":this.stage==="core"?"Ignite":"Open";
  }
  get power(){
    if(this.stage==="gravity")return this.up?"Drop":"Flip";
    if(this.stage==="bridge"&&this.step<3&&!this.boost)return this.safe?"Boost":"Shield";
    if(this.stage==="guardian"&&!this.boss.final)return "Thunder";
    return "";
  }
  get hint(){
    if(this.boost||this.safe){
      if(!hasFeather(this.record.mask,this.step)){
        const side=feathers[this.step].x>0?"right →":"← left";
        return (this.boost?"Steer ":"Boost, then steer ")+side+" for the feather";
      }
      return this.boost?"Storm Raven · Wind Boost":"Wind Boost · Let Raven carry you across";
    }
    if(this.stage==="bridge"&&this.step<3){
      if(this.warning)return this.shield?"Raven is guarding you":"Falling debris · Use Wing Shield!";
      return this.s<5?"Run across the planks before they fall":"Keep moving to the gold launch pad";
    }
    if(this.stage==="guardian")return this.boss.hint(this.p);
    if(this.stage==="works"&&feathers.some((f,i)=>f.room==="works"&&!hasFeather(this.record.mask,i)&&f.s>this.s&&f.s-this.s<6))
      return "Jump over the red teeth to grab the feather";
    if(this.next){
      const d=Math.ceil(Math.hypot(this.p.pos.x-this.next[0],this.s-this.next[1]));
      if(this.stage==="works")return this.action?"Lock the drive shaft":"Jump the red gears · Reach brake "+(this.step+1)+"  ·  "+d+" m";
      if(this.stage==="gravity"){
        const flipHere=[3,16,29,42][this.step];
        if(this.up!==(this.step%2===0))return this.s>=flipHere?
          (this.up?"Drop onto the gold runway":"Flip to the blue ceiling"):"Reach the glowing flip strip";
        return "Activate the "+(this.up?"ceiling":"floor")+" seal  ·  "+d+" m";
      }
      if(this.stage==="rescue")return !this.near(this.next)?"Reach Raven’s glowing shackle  ·  "+d+" m":
        this.action?"Release now!":"Wait for the rings to meet";
      if(this.stage==="core")return !this.near(this.next)?"Follow the current to prism "+(this.energy+1)+"  ·  "+d+" m":
        "Turn "+direction[this.state.turns[this.energy]]+" toward "+direction[target[this.energy]]+" to connect the beam";
    }
    return this.nearExit?(this.stage==="core"?"Wake the Wind Core":"Through the archway"):"Follow the light to the far door";
  }
  get count(){
    switch(this.stage){
      case "works":return this.step+" / 3 brakes";
      case "bridge":return this.step+" / 3 crossings";
      case "gravity":return this.step+" / 4 seals";
      case "rescue":return this.step+" / 3 shackles";
      case "core":return this.energy+" / 6 prisms";
      default:return "";
    }
  }
  restore(){
    let x=0,s=0,up=false;
    if(this.step){
      if(this.stage==="bridge")s=boosts[this.step-1][1];
      if(this.stage==="works")[x,s]=brakes[this.step-1];
      if(this.stage==="gravity"){[x,s]=locks[this.step-1];up=this.step%2===1;}
      if(this.stage==="rescue")[x,s]=chains[this.step-1];
    }
    if(this.stage==="core"&&this.energy)[x,s]=circuit[this.energy-1];
    if(this.stage==="guardian")s=4;
    else if((this.stage!=="bridge"&&this.step)||(this.stage==="core"&&this.energy))s-=1.47;
    respawnAtCheckpoint(this.p,{id:this.stage,label:this.stage,pos:[x,up?ceiling:0,-s],gravDir:up?1:-1,yaw:Math.PI});
    this.p.speedRatio=this.p.squash=0;this.floor=layout(this.stage);this.falling.clear();this.rockS=0;
    this.roomTime=this.yaw=this.pitch=this.boost=this.shield=this.warning=this.impact=this.cast=0;
    this.bank=this.pickup=0;
    this.boss=new Guardian(this.stage==="guardian"?this.step:0);this.invulnerable=1.1;
  }
  private notify(text:string){this.toast=text;this.toastLife=1.65;}
  private checkpoint(){
    this.state.step++;this.save();this.cue(this.stage==="rescue"?"rattle":"gem");this.notify("Checkpoint  ·  "+(this.count||"Armour ring broken"));
  }
  private enter(room:Room){
    this.state.stage=room;this.state.step=0;this.state.seen=false;this.toastLife=this.hurt=0;
    this.movie=movies[room];this.filmTime=0;this.restore();this.save();
  }
  finishFilm(){
    if(!this.movie||!this.hearts)return;
    if(this.movie==="dawn"){
      const seconds=Math.floor(this.state.seconds);
      this.newBest=seconds>0&&(!this.record.best||seconds<this.record.best);
      this.record={...this.record,best:this.newBest?seconds:this.record.best,
        flawless:this.record.flawless||this.state.falls===0};
      this.saveRecord();this.enter("complete");return;
    }
    this.movie=null;this.state.seen=true;this.roomTime=0;this.save();
  }
  revive(){
    if(this.hearts)return;
    this.hearts=heartsFor(7,claimRewardedAdHearts(this.storage,7));
    this.restore();this.hurt=0;this.cue("ready");
  }
  private damage(){
    if(!this.hearts)return;
    this.hearts=consumeChanceHeart(this.hearts,this.storage,7).heartsRemaining;
    this.state.falls++;this.hurt=.55;this.cue("hurt");this.save();
    if(this.stage==="guardian"){this.invulnerable=2;this.boss.shieldWait=0;}
    else this.restore();
  }
  private use(){
    if(!this.action)return;
    this.cast=.45;
    if(this.stage==="guardian"){
      this.movie="dawn";this.filmTime=0;this.cue("charge");return;
    }
    if(this.next){
      if(this.stage==="core"){
        const n=this.energy;
        this.state.turns[n]=(this.state.turns[n]+1)%4;this.save();
        this.cue(this.energy>n?"gem":"spark");
        if(this.energy>n)this.notify("Current linked  ·  "+this.count);
      }else this.checkpoint();
    }else{
      this.cue("impact");this.enter(rooms[rooms.indexOf(this.stage)+1]);
    }
  }
  private cross(dt:number,i:InputState){
    if(this.step>=3)return;
    if(i.gravityPulsePressed&&!this.boost){
      if(this.safe){
        this.boost=boostDuration;this.bank=0;this.takeoff.copy(this.p.pos);this.p.vel.setScalar(0);
        this.p.grounded=false;this.warning=0;this.cue("wing");
      }else if(!this.shield){this.shield=1.95;this.cue("shield");}
    }
    if(this.boost){
      this.boost=Math.max(0,this.boost-dt);
      const u=1-this.boost/boostDuration;
      // Steer across the arc. Raven takes over for the last third to land on the pad.
      this.bank=MathUtils.clamp(this.bank+dt*i.moveX*2.65,-1,1);
      const drift=this.bank*(1-MathUtils.smoothstep(u,.66,1));
      this.p.pos.set(this.takeoff.x*(1-MathUtils.smoothstep(u,0,.48))+drift*2.55,
        this.takeoff.y*(1-u)+this.flightArc*3.45,
        MathUtils.lerp(this.takeoff.z,-boosts[this.step][1],u));
      this.p.yaw=Math.PI-drift*.24;
      this.collect();
      if(!this.boost){this.bank=0;this.p.grounded=true;this.checkpoint();}
      return;
    }
    for(const b of this.floor){
      if(!b.id.startsWith("plank"))continue;
      if(this.p.grounded&&this.p.pos.z<=b.maxZ&&!this.falling.has(b.id))this.falling.set(b.id,this.roomTime);
      if(this.roomTime-(this.falling.get(b.id)??Infinity)>.94)b.active=false;
    }
    if(this.warning){
      this.warning=Math.max(0,this.warning-dt);
      if(!this.warning){
        this.impact=.42;this.cue(this.shield?"spark":"impact");
        if(!this.shield&&this.near([this.rockX,this.rockS],3.7))this.damage();
      }
    }else if(this.s>=impacts[this.step]&&this.rockS<impacts[this.step]){
      this.rockS=impacts[this.step]+6;this.rockX=this.p.pos.x;this.warning=1.28;this.cue("charge");
    }
  }
  advance(dt:number,i:InputState){
    if(dt<=0||!this.hearts||this.stage==="complete")return;
    const tick=(x:number)=>Math.max(0,x-dt);
    // Short one-shots follow the mechanism clocks, with no backing track.
    if(this.stage==="bridge"&&Math.floor(this.time/2.7)!==Math.floor((this.time+dt)/2.7))this.cue("draft");
    this.time+=dt;this.toastLife=tick(this.toastLife);this.hurt=tick(this.hurt);
    if(this.movie){
      this.filmTime+=dt;
      const beats:Partial<Record<Film,number[]>>={landing:[3.1,5,13],inside:[2],inversion:[2],snare:[2.6,4],freed:[2],awaken:[3,6],dawn:[2.6,5,12.5,21.8]};
      for(const n of beats[this.movie]??[])if(this.filmTime>=n&&this.filmTime-dt<n)
        this.cue(n===13||this.movie==="freed"?"wing":n===5||n===2.6?"thunder":"impact");
      if(this.filmTime>=films[this.movie])this.finishFilm();
      return;
    }
    this.roomTime+=dt;this.state.seconds+=dt;this.invulnerable=tick(this.invulnerable);
    this.cast=tick(this.cast);this.shield=tick(this.shield);this.impact=tick(this.impact);this.pickup=tick(this.pickup);
    if(this.stage==="bridge"){
      const flying=this.boost;
      this.cross(dt,i);if(flying||this.boost||!this.hearts)return;
    }
    if(i.interactPressed&&this.action){this.use();return;}
    const p=this.p,t=this.roomTime;
    if(this.stage==="gravity"&&i.gravityPulsePressed&&p.grounded){
      reverseGravity(p,this.up?-1:1,3);this.state.flips++;this.cue("gust");
    }
    const arena=this.stage==="guardian";
    const clamp=MathUtils.clamp;
    this.yaw=arena?0:clamp(this.yaw+i.camDeltaYaw,-.92,.92);
    this.pitch=clamp(this.pitch+i.camDeltaPitch,-.32,.32);
    const last=p.walkPhase;
    stepPlayerPhysics(p,i,this.yaw,this.floor,dt,()=>this.cue("land"),()=>this.cue("gust"));
    if(Math.floor(p.walkPhase*2)!==Math.floor(last*2))this.cue("step");
    if(p.pos.y< -3.2||p.pos.y>ceiling+3.2){this.damage();return;}
    const width=arena?8:this.stage==="works"?4.55:this.stage==="gravity"?5:9;
    p.pos.x=clamp(p.pos.x,-width,width);
    const gate=this.stage==="rescue"&&this.step<3?11:this.next&&(this.stage==="works"||this.stage==="gravity")?this.next[1]+1.8:exits[this.stage]+.65;
    p.pos.z=clamp(p.pos.z,arena?-13:-gate,arena?-.4:3.8);
    if(this.stage==="works"){
      if(presses.some((s,k)=>Math.abs(this.s-s)<12&&pressPhase(t-dt,k)<.66&&pressPhase(t,k)>=.66))this.cue("piston");
      if(pendulums.some((s,k)=>Math.abs(this.s-s)<7&&swing(t-dt,k)*swing(t,k)<0))this.cue("rattle");
    }
    if(this.stage==="works"&&!this.invulnerable){
      const crushed=presses.some((s,k)=>Math.abs(this.s-s)<1.13&&pressHeight(pressPhase(t,k))<.34);
      const struck=pendulums.some((s,k)=>this.near([7*Math.sin(swing(t,k)),s],1.22));
      const cut=saws.some(s=>Math.abs(this.s-s)<.61&&p.pos.y<.78);
      if(crushed||struck||cut){this.damage();return;}
    }
    if(this.stage==="gravity"&&!this.invulnerable&&bladeS.some((s,k)=>this.near([beamX(t,k),s],.94))){this.damage();return;}
    if(!arena&&this.stage!=="bridge")this.collect();
    if(arena){
      if(this.boss.advance(dt,i,p,this.cue)&&!this.invulnerable)this.damage();
      if(this.boss.band>this.step)this.checkpoint();
      if(this.boss.fire>0)p.yaw=Math.atan2(-p.pos.x,-19-p.pos.z);
    }
  }
}

import { MathUtils, Vector3 } from "three";
import { respawnAtCheckpoint,reverseGravity,stepPlayerPhysics } from "../physics";
import { claimRewardedAdHearts,consumeChanceHeart,heartsFor,loadPlayerProgress,type StorageLike } from "../progressStorage";
import type { InputState,PlayerState } from "../types";
import { arena,birdLane,bridges,covers,ends,flight,gaps,gates,gaze,height,hurdle,intro,lengths,locks,
  lore,radius,rails,rotating,rush,seals,spacing,stages,stations,surfaces,symbols,targets,water,
  type Film,type Point,type Stage } from "./route";

export type Cue="stone"|"glass"|"thunder"|"wind"|"shift"|"warning"|"step"|"hit"|"land"|"drip"|"wing";
export const saveKey="minddoodlers_below_1";
interface Save{stage:Stage;step:number;seen:boolean;seconds:number;falls:number;flips:number}
export interface BelowHud{
  stage:Stage;movie:Film|null;falls:number;memories:number;count:string;speaker:string;fade:number;flash:number;
  action:string;shift:number;power:string;wait:number;danger:boolean;meter:number;hp:number;lit:boolean;up:boolean;
  progress:number;climbing:boolean;
}
const base=():Save=>({stage:"fall",step:0,seen:false,seconds:0,falls:0,flips:0});
const maxStep=(s:Stage)=>rush(s)?2:arena(s)?6:stations[s]?.length??0;
function local(store?:StorageLike){
  try{return store??(typeof window==="undefined"?undefined:window.localStorage);}catch{return undefined;}
}
export function readBelow(store?:StorageLike):Save|null{
  try{
    const data=JSON.parse(local(store)?.getItem(saveKey)??"null") as Save;
    if(!data||!stages.includes(data.stage)||typeof data.seen!=="boolean"||
      !Number.isInteger(data.step)||data.step<0||data.step>maxStep(data.stage)||
      ![data.seconds,data.falls,data.flips].every(v=>Number.isFinite(v)&&v>=0))return null;
    return data;
  }catch{return null;}
}

const beats:Record<Film,[number,Cue][]>={
  awakening:[[.22,"stone"],[4,"warning"],[8,"stone"],[11,"thunder"],[12,"wind"],[14,"wing"],[20,"wind"]],
  arrival:[[1,"wing"],[3,"land"],[8,"glass"]],search:[[2,"warning"],[6,"hit"]],inversion:[[3,"shift"],[6,"glass"]],
  confession:[[1,"step"],[8,"stone"],[15,"glass"],[26,"thunder"]],pursuit:[[2,"stone"],[5,"hit"],[9,"thunder"]],
  blackout:[[2,"stone"],[6,"thunder"]],fracture:[[1,"thunder"],[4,"stone"],[8,"wind"]],
  reflection:[[1,"thunder"],[3,"glass"],[7,"wind"],[11,"stone"],[19,"shift"],[28,"warning"]],
};
const clamp=MathUtils.clamp;
const lerp=MathUtils.lerp;
const shieldLength=4.5;
const attackTime=1.85;
export class BelowRun{
  state:Save;
  p:PlayerState={pos:new Vector3(),vel:new Vector3(),grounded:true,yaw:Math.PI,gravDir:-1,visualRoll:0,
    coyoteTimer:0,jumpBufferTimer:0,walkPhase:0,speedRatio:0,expr:"neutral",exprTimer:0,squash:0,checkpointId:""};
  floor=surfaces("fall");
  hearts:number;
  movie:Film|null=null;
  f=0;t=0;clock=0;pitch=0;yaw=0;
  launched=false;
  shade=0;charge=1;exposure=0;climb=0;hurt=0;safe=0;
  toast="";life=0;cast=0;lit=0;cool=0;strike=0;
  warning=0;impact=0;pattern=0;nextHit=0;aim=0;
  constructor(restart=false,readonly cue:(s:Cue)=>void=()=>{},private store?:StorageLike){
    const prior=restart?null:readBelow(store);
    this.state=prior&&prior.stage!=="complete"?prior:base();
    this.hearts=heartsFor(8,loadPlayerProgress(store));
    this.restore();this.movie=this.state.seen?null:intro[this.stage];this.save();
  }
  private save(){try{local(this.store)?.setItem(saveKey,JSON.stringify(this.state));}catch{/* session only */}}
  get stage(){return this.state.stage;}
  get step(){return this.state.step;}
  get s(){return -this.p.pos.z;}
  get x(){return this.p.pos.x;}
  get up(){return this.p.gravDir===1;}
  get shadow(){return this.shade>0||!!this.climb;}
  get unlocked(){return this.stage!=="fall"&&(this.stage!=="city"||this.step>0);}
  get end(){return ends[this.stage];}
  get current(){return stations[this.stage]?.[this.step];}
  get rail(){return this.stage==="maze"&&(this.step===2||this.step===4)?rails[this.step===2?0:1]:undefined;}
  get covered(){return covers.some(([x,s])=>Math.abs(this.x-x)<2.25&&this.s>s-5.3&&this.s<s-.3);}
  get underWing(){return Math.abs(this.x-birdLane(this.s))<2.12;}
  get scanned(){return this.stage==="watch"&&this.s>4&&!this.covered&&!this.shadow&&Math.abs(this.x-gaze(this.clock))<2.45;}
  get nextObstacle(){return Math.floor((this.s+spacing(this.stage)*.32)/spacing(this.stage));}
  get axis(){return targets[this.step]??0;}
  get matched(){return this.stage!=="eclipse"||this.up===(this.step%2===1);}
  get aligned(){return Math.abs(this.x-this.axis)<2.52;}
  get lethal(){return this.warning>0&&this.inAttack();}
  get meter(){return this.stage==="watch"?this.exposure:this.warning/attackTime;}
  get power(){
    if(arena(this.stage)&&this.step===6)return "";
    if((this.stage==="maze"&&(!this.rail||this.up))||(this.stage==="eclipse"&&!this.matched))return "Flip";
    if(arena(this.stage)&&this.step<6)return "Raven";
    return "";
  }
  near(pt:Point,r=radius){return Math.hypot(this.x-pt[0],this.s-pt[1])<r;}
  get action(){
    if(this.movie||this.climb||!this.p.grounded||rush(this.stage))return "";
    if(arena(this.stage))return this.step===6?"Unite":"";
    if(this.rail&&!this.up&&this.near(this.rail,2.7))return "Climb";
    if(this.current){
      if(this.stage==="thief")return symbols[locks.findIndex(p=>this.near(p))]??"";
      if(!this.near(this.current))return "";
      if(this.stage==="maze"&&this.up!==(this.step%2===0))return "";
      return this.stage==="watch"?"Silence":this.stage==="city"?"Recall":"Seal";
    }
    return this.s>this.end-2.8&&Math.abs(this.x)<3&&!this.up?"Enter":"";
  }
  get count(){
    if(rush(this.stage))return Math.floor(this.s)+" / "+this.end+" m";
    if(arena(this.stage))return (this.stage==="night"?"II":"III")+" · "+this.step+" / 6";
    return this.step+" / "+maxStep(this.stage)+" "+({city:"memories",watch:"beacons",thief:"runes",maze:"seals"} as Partial<Record<Stage,string>>)[this.stage];
  }
  get hint():string{
    const k=this.nextObstacle;
    if(!this.launched&&rush(this.stage))return this.stage==="fall"?"Steer to dive · Aim for the gold ring":"Move to start the escape";
    if(this.stage==="fall")return k>=flight.length?"Follow Raven into the city":flight[k]===0?"Through the middle":flight[k]>0?"Steer right  →":"←  Steer left";
    if(this.climb)return "Ride the shadow up the wall";
    if(this.stage==="hunt"){
      const h=hurdle[k];
      return !h?"The prison is straight ahead":h==="jump"?"Jump the red shockwave":h==="shift"?"Shift through the bars":h==="left"?"←  Dodge left":"Dodge right  →";
    }
    if(arena(this.stage)){
      if(this.step===6)return "Unite with Raven!";
      if(this.lethal&&this.warning<1.3&&!this.shadow)return this.pattern===1?"Jump or shift through the shockwave!":"Shift or escape the red lanes!";
      if(!this.matched)return "Flip gravity to reach the "+(this.up?"floor":"ceiling")+" seal";
      if(!this.aligned)return this.axis>0?"Go to the right sigil  →":"←  Go to the left sigil";
      if(!this.lit)return this.cool?"Dodge until Raven is ready":"Call Raven to reveal the weak point";
      if(this.stage==="eclipse"&&!this.shadow)return "Shift into shadow for a surprise strike";
      return "Strike the glowing seal!";
    }
    if(this.stage==="thief"&&this.current)return ["First · What woke Doodle in the forest?",
      "Second · What sealed the Warden?", "Third · What separated the kingdoms?", "Last · What set the islands rising?"][this.step];
    if(this.scanned)return "The Eye sees you! Shift or move!";
    if(this.stage==="watch"&&bridges.some(s=>this.s>s-6&&this.s<s+3))return "Follow Raven’s shadow across the light";
    if(this.action)return this.action==="Climb"?"Climb the violet wall":this.action==="Enter"?"Step through the arch":"Use "+this.action+" at the ring";
    if(!this.current)return this.up?"Flip back to the floor":"Reach the lit arch straight ahead";
    if(this.stage==="city"&&gaps.some(s=>s-this.s>-.5&&s-this.s<5)&&!water.some(s=>s>this.s&&!this.shadow&&s-this.s<5))return "Jump the glowing canal";
    if(this.stage==="city"&&!this.shadow&&water.some(s=>s-this.s>0&&s-this.s<5))return "Shift through the prison bars";
    if(this.stage==="maze"){
      if(Math.abs(this.current[1]-4-this.s)<1.6&&Math.sign(this.current[0])*this.x<2.45)return this.current[0]>0?"Pass on the right  →":"←  Pass on the left";
      if(this.rail&&!this.up&&this.s>this.rail[1]-5)return "Climb the "+(this.rail[0]>0?"right":"left")+" violet wall";
      if(gates.some(s=>s-this.s>0&&s-this.s<5))return "Shift through the bars";
      if(this.rail&&!this.up)return "Look for the "+(this.rail[0]>0?"right":"left")+" violet wall";
      if(this.up!==(this.step%2===0))return "Flip to the "+(this.up?"floor":"ceiling")+" seal";
    }
    const dx=this.current[0]-this.x,dz=this.current[1]-this.s;
    return (Math.abs(dx)<2?"":dx>0?"Right · ":"Left · ")+(dz< -1?"Behind you · ":"")+
      (this.stage==="watch"?"Beacon ":this.stage==="city"?"Memory ":"Seal ")+(this.step+1)+" · "+Math.ceil(Math.hypot(dx,dz))+" m";
  }
  restore(){
    const {stage,step}=this;
    const last=stations[stage]?.[step-1];
    const up=stage==="maze"&&step%2===1;
    const s=rush(stage)?step*this.end/3:arena(stage)?4:last?.[1]??0;
    respawnAtCheckpoint(this.p,{id:stage,label:stage,pos:[last?.[0]??0,up?height:0,-s],gravDir:up?1:-1,yaw:Math.PI});
    this.p.speedRatio=this.p.squash=0;this.floor=surfaces(stage);
    this.launched=false;
    this.clock=this.yaw=this.pitch=this.exposure=this.shade=this.climb=this.warning=this.impact=this.lit=this.strike=this.cast=this.cool=0;
    this.nextHit=3.4;this.charge=1;this.safe=1.2;this.pattern=0;
    if(stage==="fall")this.p.grounded=false;
  }
  revive(){
    if(this.hearts)return;
    this.hearts=heartsFor(8,claimRewardedAdHearts(this.store,8));this.restore();this.hurt=0;
  }
  private damage(){
    if(!this.hearts||this.safe)return;
    this.hearts=consumeChanceHeart(this.hearts,this.store,8).heartsRemaining;
    this.state.falls++;this.cue("hit");this.hurt=.48;this.life=0;
    if(arena(this.stage)){this.safe=2;this.charge=1;}else this.restore();
    this.save();
  }
  private tell(text:string,life=2){this.toast=text;this.life=life;}
  private enter(stage:Stage){
    this.state.stage=stage;this.state.step=0;this.state.seen=false;
    this.f=this.life=this.hurt=0;this.restore();this.movie=intro[stage];this.save();
  }
  finishFilm(){
    if(!this.hearts||!this.movie)return;
    if(this.movie==="reflection"){this.enter("complete");return;}
    this.movie=null;this.state.seen=true;this.f=0;this.save();
  }
  private checkpoint(){
    this.state.step++;this.save();this.cue("glass");
    if(this.stage==="city")this.tell(lore[this.step-1],4.3);
    else if(!arena(this.stage))this.tell("Checkpoint · "+this.count,1.56);
  }
  private use(){
    if(this.action==="Unite"){
      if(this.stage==="night")this.enter("eclipse");
      else {this.movie="reflection";this.f=0;this.cue("thunder");}
    }else if(this.action==="Climb"){
      this.climb=1.3;this.shade=0;this.charge=1;this.p.vel.setScalar(0);this.cue("shift");
    }else if(this.action==="Enter"){
      this.enter(stages[stages.indexOf(this.stage)+1]);
    }else if(this.stage==="thief"&&!this.near(this.current!)){
      this.tell("The lock remembers "+symbols[this.step]+" first");this.cue("warning");
    }else{
      this.cast=.46;this.checkpoint();
    }
  }
  private sprint(dt:number,i:InputState){
    const fall=this.stage==="fall",p=this.p;
    const speed=fall?9:7.2;
    const old=this.s;
    p.pos.z-=dt*speed;
    p.vel.x=lerp(p.vel.x,clamp(i.moveX,-1,1)*8.6,1-Math.exp(-dt*15));
    p.pos.x=clamp(this.x+dt*p.vel.x,-6.95,6.95);
    if(!fall){
      if(i.jumpPressed&&p.grounded){p.vel.y=7.6;p.grounded=false;this.cue("wing");}
      p.vel.y-=18*dt;p.pos.y+=p.vel.y*dt;
      if(p.pos.y<=0){if(!p.grounded)this.cue("land");p.grounded=true;p.vel.y=p.pos.y=0;}
      p.speedRatio=1;p.walkPhase+=dt*speed/2.2;
    }
    const gap=spacing(this.stage),k=Math.floor(this.s/gap);
    const line=gap*(k+.68);
    if(old<line&&this.s>=line){
      const h=hurdle[k];
      const bad=fall?Math.abs(this.x-flight[k])>2.92:h==="jump"?p.pos.y<.58:h==="shift"?!this.shadow:h==="left"?this.x> -1.3:this.x<1.3;
      if(bad){this.damage();return;}
      this.cue(fall?"wing":"stone");
    }
    if(this.s>=this.end)this.enter(fall?"city":"night");
    else if(this.s>=this.end*(this.step+1)/3)this.checkpoint();
  }
  private inAttack(){
    if(this.pattern===1)return (this.up?height-this.p.pos.y:this.p.pos.y)<.75;
    if(this.pattern===2)return Math.abs(this.x)>3.1;
    return Math.abs(this.x-this.aim)<2.7;
  }
  private battle(dt:number,i:InputState){
    if(this.step===6)return;
    if(i.gravityPulsePressed&&this.power==="Raven"&&!this.cool){
      this.lit=3.6;this.cool=5.6;this.cue("thunder");
    }
    if((i.attackPressed||i.attackHeld)&&!this.strike){
      this.strike=.46;this.cast=.38;
      if(this.lit&&this.aligned&&this.matched&&(this.stage==="night"||this.shadow)){
        this.lit=0;this.cool=2.5;this.charge=1;this.shade=0;this.safe=.65;this.checkpoint();this.cue("hit");
        if(this.step===6){this.warning=this.impact=0;return;}
      }else this.cue("wing");
    }
    if(this.warning){
      this.warning=Math.max(0,this.warning-dt);
      if(!this.warning){
        this.impact=.55;this.cue("stone");
        if(!this.shadow&&this.inAttack())this.damage();
        this.nextHit=this.stage==="night"?2.45:1.75;
      }
    }else if((this.nextHit-=dt)<=0){
      this.pattern=(this.pattern+1)%3;this.aim=this.x;this.warning=attackTime;this.cue("warning");
    }
  }
  advance(dt:number,i:InputState){
    if(dt<=0||!this.hearts||this.stage==="complete")return;
    const tick=(n:number)=>Math.max(0,n-dt);
    this.t+=dt;this.life=tick(this.life);this.hurt=tick(this.hurt);
    if(this.movie){
      this.f+=dt;
      for(const [time,cue] of beats[this.movie])if(this.f-dt<time&&this.f>=time)this.cue(cue);
      if(this.f>=lengths[this.movie])this.finishFilm();
      return;
    }
    if(rush(this.stage)&&!this.launched){
      if(Math.abs(i.moveX)+Math.abs(i.moveY)<.1&&!i.jumpPressed)return;
      this.launched=true;
    }
    this.clock+=dt;this.state.seconds+=dt;this.safe=tick(this.safe);
    this.cast=tick(this.cast);this.lit=tick(this.lit);this.cool=tick(this.cool);
    this.impact=tick(this.impact);this.strike=tick(this.strike);
    if(Math.floor(this.clock/3.45)!==Math.floor((this.clock-dt)/3.45))this.cue(rush(this.stage)?"wind":"drip");
    const p=this.p;
    if(this.climb){
      this.climb=tick(this.climb);
      const u=MathUtils.smoothstep(1-this.climb/1.3,0,1);
      p.pos.set(this.rail![0],height*u,-this.rail![1]);p.visualRoll=Math.sign(this.x)*Math.PI*u;
      if(!this.climb){p.gravDir=1;p.visualRoll=Math.PI;p.grounded=true;this.state.flips++;this.cue("land");}
      return;
    }
    if(this.unlocked&&i.dodgePressed){
      if(this.shade)this.shade=0;
      else if(this.charge>.25){this.shade=shieldLength*this.charge;this.cue("shift");}
    }
    if(this.shade){this.shade=tick(this.shade);this.charge=this.shade/shieldLength;}
    else this.charge=Math.min(1,this.charge+dt*.35);
    if(rush(this.stage)){this.sprint(dt,i);return;}
    if(i.interactPressed&&this.action){this.use();return;}
    if(i.gravityPulsePressed&&this.power==="Flip"&&p.grounded){
      reverseGravity(p,this.up?-1:1,4);this.state.flips++;this.cue("shift");
    }
    const old=this.s,last=p.walkPhase;
    this.yaw=arena(this.stage)?0:clamp(this.yaw+i.camDeltaYaw,-.82,.82);
    this.pitch=clamp(this.pitch+i.camDeltaPitch,-.32,.32);
    stepPlayerPhysics(p,i,this.yaw,this.floor,dt,()=>this.cue("land"),()=>this.cue("wing"));
    if(Math.floor(last*2)!==Math.floor(p.walkPhase*2))this.cue("step");
    const width=this.stage==="city"?9:7.88;
    p.pos.x=clamp(this.x,-width,width);
    const limit=this.current&&this.stage!=="thief"?this.current[1]+2:this.end;
    p.pos.z=clamp(p.pos.z,arena(this.stage)?-12:-limit,arena(this.stage)?-.5:1.8);
    if(arena(this.stage)){this.battle(dt,i);return;}
    const bars=this.stage==="city"?water:this.stage==="maze"?gates:[];
    if(!this.shadow){
      for(const s of bars){
        if(old<=s&&this.s>s-.56)p.pos.z=-s+.56;
        if(old>s&&this.s<s+.56)p.pos.z=-s-.56;
      }
    }
    if(this.stage==="city"&&gaps.some(s=>Math.abs(this.s-s)<.85&&p.pos.y<.32)){this.damage();return;}
    if(this.stage==="watch"){
      const exposed=this.scanned||(!this.shadow&&!this.underWing&&bridges.some(s=>Math.abs(this.s-s)<3.15));
      this.exposure=clamp(this.exposure+dt*(exposed?.92:-1.15),0,1);
      if(this.exposure>=1)this.damage();
    }
    if(this.stage==="maze"&&seals.some((pt,k)=>this.near([rotating(this.clock,k),pt[1]-6],1.02))&&!this.shadow)this.damage();
  }
}

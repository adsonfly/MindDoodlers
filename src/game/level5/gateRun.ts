import { Vector3, MathUtils } from "three";
import { PHYS, reverseGravity, stepPlayerPhysics } from "../physics";
import type { BoxCollider, InputState, PlayerState } from "../types";
import { claimRewardedAdHearts, consumeChanceHeart, heartsFor, loadPlayerProgress, type StorageLike } from "../progressStorage";
import {
  box, canUse, fresh, HEIGHT, landings, lengths, onTop, overhead, pads, readGate, roads, STAGES, writeGate,
  type Goal, type Movie, type Progress, type Stage,
} from "./gateLogic";

export type Cue = "step"|"jump"|"land"|"up"|"down"|"click"|"lock"|"bell"|"clue"|"fall"|"snap"|"wind"|"finish";
const platforms = () => [
  box("lookout",0,12,17,16,-3,0),box("court",0,-40,21,26,-5,0),
  ...pads.map(overhead),
  box("mirror",-3.25,10.8,1.28,1.22,0,2.5,"wall"),
  box("brass",-2.45,-13,1.28,1.22,HEIGHT-2.5,HEIGHT,"wall"),
  box("ladder",-5.8,-38.8,1.6,1,0,1.2,"wall"),
  ...[-1,1].map(s=>box("handle"+s,6.6*s,-45.7,1.7,2.05,0,2.35,"wall")),
  box("car",0,-50,4.93,3.42,0,4,"wall"),
  box("altar",0,19,2.55,2.1,0,3.4,"wall"),
];

// Simulation and persistence are independent of WebGL and the quality setting.
export class GateRun {
  hearts: number;
  readonly p: PlayerState = {
    pos:new Vector3(),vel:new Vector3(),yaw:Math.PI,gravDir:-1,visualRoll:0,grounded:true,
    coyoteTimer:0,jumpBufferTimer:0,walkPhase:0,speedRatio:0,expr:"neutral",exprTimer:0,squash:0,checkpointId:"lookout",
  };
  readonly bridges = roads.map(path=>path.map(overhead));
  readonly boxes:BoxCollider[]=[...platforms(),...this.bridges.flat()];
  readonly cameraBoxes=this.boxes.filter(c=>c.id!=="altar");
  readonly entry=new Vector3();
  state:Progress;
  movie:Movie|null=null;
  time=0;
  filmTime=0;
  yaw=0;
  pitch=.31;
  flip=0;
  fade=0;
  turnTime=0;
  toast="";
  toastLife=0;
  private prevJump=false;
  private prevUse=false;
  constructor(restart=false,private readonly cue:(cue:Cue)=>void=()=>{},private readonly storage?:StorageLike){
    this.hearts=heartsFor(5,loadPlayerProgress(storage));
    const saved=restart?null:readGate(storage);
    this.state=saved && saved.stage!=="complete"?saved:fresh();
    if(restart)writeGate(this.state,this.storage);
    this.restore();
    if(!saved || saved.stage==="complete")this.startFilm("opening");
    // Keep a completed save until the player actually starts the new crossing.
  }
  get stage(){return this.state.stage;}
  revive(){
    if(this.hearts!==0)return;
    this.hearts=heartsFor(5,claimRewardedAdHearts(this.storage,5));
    this.cue("bell");
  }
  get index(){return STAGES.indexOf(this.stage);}
  get action(){
    return this.movie || !this.p.grounded || this.turnTime>0 || this.flip || this.fade>.1
      ? null:canUse(this.state,this.p.pos);
  }
  private tell(text:string,duration=2.2){this.toast=text;this.toastLife=duration;}
  private commit(stage:Stage) {
    this.state.stage=stage;
    this.p.checkpointId=stage;
    writeGate(this.state,this.storage);
  }
  private sync(){
    for(const c of this.bridges[0])c.active=this.index>=1 && !(this.stage==="flower" && this.turnTime>0);
    for(const c of this.bridges[1])c.active=this.index>=4 && !(this.stage==="bend" && this.turnTime>0);
  }
  restore(){
    const [x,z,d]=landings[this.stage];
    const p=this.p;
    p.pos.set(x,d===1?HEIGHT:0,z);p.vel.set(0,0,0);
    p.gravDir=d;p.visualRoll=d>0?Math.PI:0;p.yaw=Math.PI;
    p.walkPhase=p.speedRatio=p.jumpBufferTimer=p.squash=0;p.grounded=true;p.coyoteTimer=PHYS.coyoteTime;
    p.checkpointId=this.stage;
    this.movie=null;this.yaw=0;this.pitch=.31;
    this.turnTime=this.flip=this.fade=this.filmTime=this.toastLife=0;
    this.sync();
  }
  private startFilm(film:Movie){
    this.movie=film;this.filmTime=0;
    this.entry.copy(this.p.pos);this.p.vel.set(0,0,0);
    this.toastLife=0;
  }
  finishFilm(){
    if(!this.movie)return;
    const film=this.movie;
    this.movie=null;
    if(film==="opening")this.commit("lookout");
    if(film==="rescue")this.commit("winch");
    if(film==="release"){this.state.rails=3;this.commit("lift");}
    if(film==="ride"){this.commit("complete");this.cue("finish");return;}
    this.restore();
    if(film==="rescue"||film==="release")this.p.pos.copy(this.entry);
    if(film==="rescue")this.tell("Safe aboard  ·  Checkpoint");
    if(film==="release")this.tell("The rails are aligned");
  }
  private use(g:Goal){
    const s=this.state;
    if(g==="mirror"||g==="prism"){
      this.turnTime=.83;
      if(g==="mirror")this.commit("flower");
      else {s.turns++;this.commit(s.turns===2?"bend":"refuge");}
      this.cue("click");
      this.p.vel.set(0,0,0);
      this.p.yaw=g==="mirror"?Math.PI*.74:-Math.PI*.65;
    } else if(g==="blue"||g==="gold"){
      this.flip=g==="blue"?1:-1;
      reverseGravity(this.p,this.flip===1?1:-1,3.6);
      this.p.vel.x=this.p.vel.z=0;
      this.p.jumpBufferTimer=0;this.cue(this.flip===1?"up":"down");
    } else if(g==="clue"){
      s.clue=true;this.commit(s.stage);
      this.tell("The thief’s mark!  His sketch links the lift to a windmill.",5.4);
      this.cue("clue");
    } else if(g==="ladder")this.startFilm("rescue");
    else if(g==="ride"){this.yaw=0;this.pitch=.31;this.startFilm("ride");}
    else{
      const mask=g==="west"?1:2;
      this.cue("click");
      if((s.rails|mask)===3)this.startFilm("release");
      else{
        s.rails=mask;this.turnTime=.83;this.p.vel.set(0,0,0);this.commit("winch");
        this.tell("One rail aligned");
      }
    }
    this.sync();
  }
  advance(dt:number,input:InputState) {
    if(dt<=0 || !this.hearts || this.stage==="complete")return;
    const p=this.p;
    this.time+=dt;this.state.seconds+=dt;
    const use=input.interactPressed && !this.prevUse;
    const jump=input.jumpPressed && !this.prevJump;
    this.prevUse=input.interactPressed;this.prevJump=input.jumpPressed;
    this.toastLife=Math.max(0,this.toastLife-dt);
    if(this.movie){
      const film=this.movie;
      if(film==="ride" && this.filmTime<3.9){
        this.yaw=MathUtils.clamp(this.yaw+input.camDeltaYaw,-.54,.54);
        this.pitch=MathUtils.clamp(this.pitch+input.camDeltaPitch,.1,.56);
      }
      const old=this.filmTime;
      this.filmTime+=dt;
      const at=(t:number)=>old<t&&this.filmTime>=t;
      if(film==="opening"){
        if(at(2.45)||at(12.6))this.cue("bell");
        if([4.1,4.92,5.74,6.56,7.38].some(at))this.cue("snap");
        if(at(8.7))this.cue("up");
      }
      if(film==="rescue" && at(1.32))this.cue("click");
      if(film==="release" && at(3.2))this.cue("lock");
      if(film==="ride"){
        if(at(1))this.cue("wind");
        if(at(9.6))this.cue("down");
      }
      if(this.filmTime>=lengths[film])this.finishFilm();
      return;
    }
    if(this.fade>0)this.fade=Math.max(0,this.fade-dt*2.7);
    if(this.turnTime>0){
      this.turnTime=Math.max(0,this.turnTime-dt);
      p.speedRatio=0;
      if(!this.turnTime){this.sync();this.cue(this.stage==="refuge"?"click":"lock");}
      return;
    }
    if(use && this.action){this.use(this.action);return;}
    this.yaw+=input.camDeltaYaw;
    this.pitch=MathUtils.clamp(this.pitch+input.camDeltaPitch,.05,.56);
    const before=p.walkPhase;
    const filtered=this.flip ? {...input,moveX:0,moveY:0,jumpPressed:false} : {...input,jumpPressed:jump};
    stepPlayerPhysics(p,filtered,this.yaw,this.boxes,dt,()=>this.cue("land"),()=>this.cue("jump"));
    if (this.flip) {
      const target=this.flip>0?6:-32.35;
      p.pos.x=MathUtils.damp(p.pos.x,0,9,dt);
      p.pos.z=MathUtils.damp(p.pos.z,target,9,dt);
      if(p.grounded){
        this.commit(this.flip>0?"cross":"ladder");this.flip=0;
        this.tell("Checkpoint",1.15);
      }
    }
    if(p.grounded && Math.floor(before*2)!==Math.floor(p.walkPhase*2))this.cue("step");
    if(p.grounded && p.gravDir===1){
      if (this.stage==="cross" && onTop(p.pos,pads[1]) && p.pos.z<-10.7){
        this.commit("refuge");this.cue("bell");this.tell("Refuge  ·  Checkpoint");
      }
      if(this.stage==="bend" && onTop(p.pos,pads[2]) && p.pos.z<-29.4){
        this.commit("gold");this.cue("bell");
      }
    }
    if(p.gravDir<0 && !this.flip){
      const near=this.index<2;
      p.pos.x=MathUtils.clamp(p.pos.x,near?-6.26:-8.45,near?6.26:8.45);
      p.pos.z=MathUtils.clamp(p.pos.z,near?4.35:-51.75,near?18: -27.38);
    }
    if(p.pos.y>HEIGHT+2.9 || p.pos.y< -3.2){
      this.hearts=consumeChanceHeart(this.hearts,this.storage,5).heartsRemaining;
      this.state.falls++;this.cue("fall");this.restore();
      if(this.hearts){this.fade=1;this.tell("Back on safe stone",1.4);}
      writeGate(this.state,this.storage);
    }
  }
}

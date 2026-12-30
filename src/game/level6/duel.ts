import {MathUtils as M, Vector3} from "three";
import type {InputState, PlayerState} from "../types";

export const armour=900, segment=300, lives=5, rollTime=.62, shieldTime=1.65;
export const rollWait=2.8, shieldWait=5.1;
export const phases=["The Hunt","Thunderstorm","Final Clash"] as const;
export type Phase=0|1|2;
export type Threat="bolt"|"dive"|"cyclone"|"rocks"|"fork"|"nova";
export type DuelCue="shot"|"block"|"roll"|"burst"|"shatter"|"ward"|"wing"|"lock"|"hurt"|"thunder"|"crack"|"prime";
interface Shot {start:Vector3; age:number; duration:number; side:number; power:boolean}
export interface DuelHud {
  hp:number;phase:Phase;charge:number;roll:number;shield:number;rolling:boolean;guarded:boolean;
  threat:Threat|null;urgent:boolean;warning:number;counter:boolean;firing:boolean;
}
const sequence:ReadonlyArray<ReadonlyArray<Threat>>=[
  ["bolt","bolt","dive","bolt","fork","dive"],
  ["cyclone","bolt","rocks","dive","fork","cyclone","dive","bolt"],
  ["fork","dive","cyclone","fork","rocks","bolt","dive","fork"],
];
const windup:Record<Threat,number>={bolt:1.55,dive:1.38,cyclone:1.93,rocks:1.7,fork:1.38,nova:4.2};
const advice:Record<Threat,string>={
  bolt:"Lightning!  Move or shield",fork:"Split bolts!  Climb or shield",
  dive:"Dive!  Roll away",cyclone:"Twister!  Steer sideways",
  rocks:"Falling rocks!  Climb or dive",nova:"Counter now!  Tap Ultimate",
};
export const canBlock=(type:Threat|null)=>type==="bolt"||type==="fork";
export const forkWidth=4.65;
export function inStrike(type:Threat,x:number,y:number){
  if(type==="nova")return true;
  if(type==="cyclone")return Math.abs(x)<2.55;
  if(type==="rocks")return Math.abs(y)<1.85;
  if(type==="fork")return Math.hypot(Math.min(Math.abs(x),Math.abs(Math.abs(x)-forkWidth)),y)<1.96;
  return Math.hypot(x,y)<(type==="dive"?2.85:2.22);
}

// The player steers on a plane perpendicular to the line of flight. Each
// telegraph and its collision test use the same locked point on that plane.
export class Duel {
  phase:Phase=0;
  hp=armour; hearts=lives; charge=0;
  time=0;phaseTime=0;breakTime=0;
  shots:Shot[]=[];
  volley=0;shotWait=0;shotSide=1;impact=0;burst=0;hit=0;block=0;
  guard=0;wardWait=0;roll=0;rollCooldown=0;side=1;
  wave=0;rest=3;threat:Threat|null=null;remaining=0;delay=0;
  strike=0;last:Threat|null=null;counter=false;
  readonly target=new Vector3();
  readonly bird=new Vector3();
  constructor(private readonly cue:(c:DuelCue)=>void=()=>{}){}
  reset(phase:Phase){
    this.hp=armour-phase*segment;this.hearts=lives;this.phase=phase;
    this.charge=phase===0?0:32;
    this.shots.length=0;this.shotSide=1;this.volley=0;
    this.wave=this.time=this.phaseTime=this.breakTime=this.shotWait=this.impact=this.burst=this.hit=this.block=0;
    this.guard=this.wardWait=this.roll=this.rollCooldown=this.strike=this.remaining=this.delay=0;
    this.threat=this.last=null;this.counter=false;this.rest=phase===0?3:1.75;
  }
  get progress(){return 1-this.hp/armour;}
  get spin(){return this.roll?this.side*2*Math.PI*M.smoothstep(rollTime-this.roll,0,rollTime):0;}
  get urgent(){return this.remaining>0 && this.remaining<(canBlock(this.threat)?.98:.53);}
  get wind(){return this.threat?1-this.remaining/this.delay:0;}
  get dive(){
    if(this.threat==="dive")return M.smoothstep(this.wind,.38,1);
    return this.last==="dive"?M.smoothstep(this.strike,0,.65):0;
  }
  get hud():DuelHud{
    return {hp:this.hp,phase:this.phase,charge:this.charge,roll:Math.ceil(this.rollCooldown*10)/10,
      shield:Math.ceil(this.wardWait*10)/10,rolling:this.roll>0,guarded:this.guard>0,
      threat:this.threat,urgent:this.urgent,warning:Math.round(this.wind*100),counter:this.counter,firing:this.shotWait>.055};
  }
  threatened(pos:Vector3){
    return this.threat!==null && inStrike(this.threat,pos.x-this.target.x,pos.y-this.target.y);
  }
  hint(pos:Vector3){
    if(this.counter)return advice.nova;
    if(this.breakTime)return this.phase===1?"Armour cracked  ·  Watch the wind":"Last armour plate  ·  Stay airborne";
    if(this.threat){
      if(!this.threatened(pos))return "Clear of the strike";
      if(this.guard && canBlock(this.threat))return "Shield up";
      if(this.roll)return "Rolling";
      if(!this.wardWait || !canBlock(this.threat))return advice[this.threat];
      return "Lightning!  Move or roll";
    }
    if(this.block)return "Perfect block  ·  Energy gained";
    if(this.charge>=100)return "Ultimate ready";
    if(this.phaseTime<3 || this.time>4 && !this.shots.length && !this.shotWait)return "Hold Fire to attack  ·  Auto-aim";
    return null;
  }
  // The same target position is used for homing shots, armour sparks and
  // the visible bird. Raven commits to the locked location, giving Doodle time to dodge.
  pose(p:PlayerState){
    const {time:t,dive:d}=this;
    const x=4.88*Math.sin(.77*t)+1.38*Math.sin(1.74*t);
    const y=9.42+.38*(p.pos.y-5)+.72*Math.cos(t*1.74);
    this.bird.set(M.lerp(x,this.target.x,d),M.lerp(y,this.target.y+1.22,d),
      p.pos.z-13+11.9*d-.64*Math.sin(t*1.3)*(1-d)-this.impact*1.35);
    if(this.counter)this.bird.x*=.21;
  }
  private chargeBy(value:number){
    if(this.charge<100 && this.charge+value>=100)this.cue("prime");
    this.charge=Math.min(100,this.charge+value);
  }
  private shoot(p:PlayerState,power:boolean){
    const side=this.shotSide*=-1;
    this.shots.push({start:p.pos.clone().add(new Vector3(.59*side,1.34,-.25)),side,age:0,
      duration:power?.54:.36,power});
    if(power){this.charge=0;this.cue("burst");}
    else {this.shotWait=.245;this.cue("shot");}
  }
  private damage(power:boolean){
    this.hp=Math.max(1,this.hp-(power?39:3));
    this.impact=power?.42:.135;
    if(power){this.cue("crack");this.burst=.62;}
    else this.chargeBy(2);
    const boundary=armour-(this.phase+1)*segment;
    if(this.hp>boundary && this.hp>1)return;
    this.shots.length=0;
    this.threat=this.last=null;this.strike=this.remaining=this.wave=0;
    if(this.phase<2){
      this.hp=boundary;this.phase=this.phase===0?1:2;
      this.phaseTime=0;this.breakTime=1.54;this.rest=1.3;
      this.hearts=Math.min(lives,this.hearts+1);
      this.cue("shatter");
    }else{
      this.counter=true;this.charge=100;this.rest=0;this.cue("prime");
    }
  }
  private defend(p:PlayerState){
    const type=this.threat!;
    this.cue(type==="dive"?"wing":"thunder");
    if(type!=="nova" && (this.roll>0 || !this.threatened(p.pos))){
      this.chargeBy(this.roll?10:5);
    }else if(this.guard>0 && canBlock(type)){
      this.cue("block");this.block=.71;this.chargeBy(24);
    }else if(!this.hit){
      this.hearts--;this.hit=.95;this.cue("hurt");
    }
    this.last=type;this.threat=null;this.strike=.65;
    this.rest=type==="nova"?.8:[1.67,1.07,.72][this.phase];
  }
  private fly(dt:number,p:PlayerState,i:InputState){
    const {vel,pos}=p;
    const x=this.roll>0?this.side*10.3:i.moveX*8.2;
    vel.x=M.damp(vel.x,x,11,dt);vel.y=M.damp(vel.y,i.moveY*6.95,10,dt);
    pos.x=M.clamp(pos.x+dt*vel.x,-6.8,6.8);pos.y=M.clamp(pos.y+dt*vel.y,2.2,8.45);
    // The mill only comes closer as the player breaks Raven's armour.
    const distance=254+201*this.progress;
    vel.z=M.damp(vel.z,Math.max(-8,(-distance-pos.z)*1.15),4,dt);
    pos.z+=vel.z*dt;
  }
  advance(dt:number,p:PlayerState,i:InputState):"fight"|"retry"|"finish"{
    if(dt<=0)return "fight";
    this.time+=dt;this.phaseTime+=dt;
    const down=(v:number)=>Math.max(0,v-dt);
    this.hit=down(this.hit);this.impact=down(this.impact);this.block=down(this.block);this.burst=down(this.burst);
    this.guard=down(this.guard);this.wardWait=down(this.wardWait);this.strike=down(this.strike);
    this.roll=down(this.roll);this.rollCooldown=down(this.rollCooldown);
    this.breakTime=down(this.breakTime);this.shotWait=down(this.shotWait);
    if(!this.counter){
      if(i.dodgePressed && !this.rollCooldown){
        this.side=Math.abs(i.moveX)>.18?Math.sign(i.moveX):p.pos.x>0?-1:1;
        this.roll=rollTime;this.rollCooldown=rollWait;this.cue("roll");
      }
      if(i.gravityPulsePressed && !this.wardWait){
        this.guard=shieldTime;this.wardWait=shieldWait;this.cue("ward");
      }
    }
    this.fly(dt,p,i);
    // A tap fires a short volley so one thumb can leave Fire to defend.
    this.volley=(i.attackHeld||i.attackPressed) ? .56 : down(this.volley);
    if(!this.breakTime){
      if(i.interactPressed && this.charge===100){
        if(this.counter){this.hp=0;this.cue("burst");return "finish";}
        this.shoot(p,true);
      }
      if(!this.counter && this.volley>0 && !this.shotWait)this.shoot(p,false);
    }
    for(let j=this.shots.length-1;j>=0;j--){
      const b=this.shots[j];b.age+=dt;
      if(b.age>=b.duration){
        this.shots.splice(j,1);this.damage(b.power);
        if(!this.shots.length)break;
      }
    }
    if(!this.breakTime){
      if(!this.threat){
        this.rest=down(this.rest);
        if(!this.rest){
          const deck=sequence[this.phase];
          this.threat=this.counter?"nova":deck[this.wave++%deck.length];
          this.target.copy(p.pos);
          this.remaining=this.delay=windup[this.threat]*(this.counter?1:1-this.phase*.092);
          this.cue("lock");
        }
      }else{
        this.remaining=down(this.remaining);
        if(!this.remaining)this.defend(p);
      }
    }
    this.pose(p);
    return this.hearts?"fight":"retry";
  }
}

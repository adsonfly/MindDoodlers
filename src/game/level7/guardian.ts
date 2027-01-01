import type { InputState, PlayerState } from "../types";

export type Sound = "wing"|"gust"|"thunder"|"shield"|"impact"|"charge"|"spark"|"ready"|"hurt"|"gem"|"shot"|"step"|"land"|"piston"|"rattle"|"draft";
export type Strike = "fist"|"wave"|"fork";
export const patterns:Strike[][] = [
  ["fist","wave","fist"], ["fork","wave","fist","fork"], ["wave","fork","fist","wave","fork"],
];
export const armour=36;
const counterWindow=.44;
const exposedDuration=2.55;

// One lightning strike breaks the shell for a short volley. Every cracked ring
// is a durable checkpoint. Evading with movement saves the shield for a wave.
export class Guardian {
  hp=armour;
  open=0; lightning=0; shield=0; shieldWait=0; fire=0; hit=0;
  wait=2.8; warning=0; windup=0; impact=0; index=0;
  strike:Strike="fist";
  x=0; s=0; hand=1;
  counter=0;
  get exposure(){return this.open/exposedDuration;}
  counterReady(p:PlayerState){
    return this.warning>0&&this.warning<=counterWindow&&!this.shieldWait&&this.danger(p.pos.x,-p.pos.z,p.pos.y);
  }
  constructor(band=0){this.hp=armour-band*12;}
  get band(){return Math.min(2,Math.floor((armour-this.hp)/12));}
  get final(){return this.hp===0;}
  hint(p:PlayerState){
    if(this.final)return "Combine gravity and lightning!";
    if(this.counterReady(p))return "Shield now for a lightning counter!";
    if(this.counter&&this.open)return "Perfect shield · Hold Fire!";
    if(this.warning>0)return this.shield?"Wing Shield active":this.strike==="wave"?"Jump the shockwave or shield!":
      this.strike==="fork"?"Leave the red lanes or shield!":"Move out of the circle or shield!";
    if(this.open)return "Core exposed · Hold Fire";
    return this.lightning?"Keep moving · Raven is recharging":"Call Thunder Strike to break the armour";
  }
  danger(x:number,s:number,y:number){
    if(this.strike==="wave")return y<.64;
    if(this.strike==="fork")return [-5,0,5].some(n=>Math.abs(x-this.x-n)<1.36);
    return Math.hypot(x-this.x,s-this.s)<2.75;
  }
  advance(dt:number,i:InputState,p:PlayerState,cue:(s:Sound)=>void){
    if(this.final)return false;
    const tick=(n:number)=>Math.max(0,n-dt);
    this.shield=tick(this.shield);this.shieldWait=tick(this.shieldWait);
    this.lightning=tick(this.lightning);this.open=tick(this.open);
    this.fire=tick(this.fire);this.hit=tick(this.hit);this.impact=tick(this.impact);
    this.counter=tick(this.counter);
    if(i.dodgePressed&&!this.shieldWait){
      this.shield=1.65;this.shieldWait=5.5;cue("shield");
    }
    if(i.gravityPulsePressed&&!this.lightning){
      this.lightning=7;this.open=exposedDuration;cue("thunder");
    }
    if((i.attackPressed||i.attackHeld)&&!this.fire){
      this.fire=.35;
      if(this.open){
        this.hit=.19;this.hp--;cue(this.hp%12?"shot":"impact");
        if(this.hp%12===0){this.open=0;this.lightning=3.5;}
        if(this.final){this.warning=this.impact=this.counter=0;return false;}
      }else cue("spark");
    }
    if(this.warning){
      this.warning=tick(this.warning);
      if(!this.warning){
        this.impact=.48;this.wait=2.45-this.band*.42;
        const targeted=this.danger(p.pos.x,-p.pos.z,p.pos.y);
        // A last-moment block reflects a real hit. An early shield remains safe.
        if(targeted&&this.shield>=1.65-counterWindow){
          this.counter=1.35;this.open=exposedDuration;cue("thunder");
        }else cue(this.shield?"shield":"impact");
        return !this.shield&&targeted;
      }
    }else{
      this.wait=tick(this.wait);
      if(!this.wait){
        const pattern=patterns[this.band];
        this.strike=pattern[this.index++%pattern.length];
        this.x=p.pos.x;this.s=-p.pos.z;this.hand=this.x>0?1:-1;
        this.warning=this.windup=1.75-this.band*.2;cue("charge");
      }
    }
    return false;
  }
}

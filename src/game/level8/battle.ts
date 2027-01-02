import {MathUtils} from "three";
import type {InputState,PlayerState} from "../types";
import {boss,bossHealth,centre,graves,waves,type EnemyKind,type Stage} from "./route";
import type {Cue} from "./run";

export interface Enemy{
  id:number;kind:EnemyKind;x:number;z:number;yaw:number;life:number;max:number;rise:number;
  cooldown:number;wind:number;duration:number;aimX:number;aimZ:number;attack:Attack;
  hit:number;stun:number;stride:number;fall:number;size:number;swung:number;
}
type Attack="slash"|"arrow"|"lunge"|"quake"|"summon"|"boulder";
type Missile={x:number;z:number;vx:number;vz:number;life:number;rock:boolean};
type Effect={x:number;z:number;kind:"bolt"|"dust"|"ring"|"shield"|"spark"|"parry";time:number;length:number};
const stats:Record<EnemyKind,[number,number,number]>={
  wrapped:[4,1.45,1],hunter:[4,3.25,.89],archer:[4,1.65,1],guardian:[8,1.28,1.18],
  priest:[6,1.32,1.16],giant:[13,1.12,1.64],pharaoh:[34,1.46,2.12],
};
const dist=(a:Enemy,x:number,z:number)=>Math.hypot(a.x-x,a.z-z);
const decay=(n:number,dt:number)=>Math.max(0,n-dt);
const clamp=MathUtils.clamp;
export class Battle{
  mobs:Enemy[]=[];shots:Missile[]=[];fx:Effect[]=[];
  elapsed=0;spawned=0;next=0;id=0;defeated=0;revivals=0;
  power=0;attack=0;combo=0;chain=0;charge=0;roll=0;rollWait=0;dx=0;dz=0;
  call=0;guard=0;auto=2.5;intercept=0;air=0;storm=0;slam=0;dash=0;thunder=0;blink=0;
  hitPause=0;shield=0;turn=0;open=0;counter=0;summons=0;cracks=0;focus?:Enemy;carried?:Enemy;
  constructor(readonly stage:Stage,readonly wave:number,readonly cue:(name:Cue)=>void,
    readonly injury:()=>void,readonly say:(msg:string,seconds?:number)=>void){
    if(boss(stage)){
      this.spawn("pharaoh",0,centre-8);
      this.king!.rise=0;
      this.king!.cooldown=3;
    }
  }
  get king(){return this.mobs.find(m=>m.kind==="pharaoh");}
  get final(){return this.stage==="crown";}
  get ready(){return this.power>=100;}
  get victory(){
    return this.stage==="army"?this.spawned===waves[this.wave].length&&!this.mobs.length:
      boss(this.stage)&&!this.king;
  }
  get danger(){return this.mobs.some(m=>m.wind>0&&m.wind<.65&&m.attack!=="summon")||this.shots.length>0;}
  get alive(){return this.mobs.filter(m=>m.life>0);}
  private spawn(kind:EnemyKind,x:number,z:number){
    const [hp,,size]=stats[kind];
    const max=kind==="pharaoh"?bossHealth[this.stage as keyof typeof bossHealth]:hp;
    this.mobs.push({id:this.id++,x,z,kind,life:max,max,hit:0,stun:0,swung:0,wind:0,duration:1,fall:0,yaw:0,
      rise:1.25,cooldown:1.2+this.id%4*.31,stride:0,aimX:x,aimZ:z,attack:"slash",
      size:kind==="pharaoh"&&this.final?3.26:size});
  }
  flash(kind:Effect["kind"],x:number,z:number,length=.48){
    this.fx.push({kind,x,z,time:length,length});
  }
  private strike(m:Enemy,amount:number,heavy=false,finish=false){
    if(m.life<=0||m.rise>.45)return;
    const king=m.kind==="pharaoh";
    if(king&&this.stage!=="duel"&&!this.open&&!finish)amount=.5;
    if(m.kind==="guardian"&&!heavy)amount=.5;
    m.life=Math.max(king&&this.final&&!finish?1:0,m.life-amount);
    this.power=Math.min(100,this.power+(king?5:4)*amount);
    if(king&&this.final&&m.life===1&&!finish)this.power=100;
    m.hit=.19;
    if(!king&&heavy){m.stun=.8;m.wind=0;}
    this.flash("spark",m.x,m.z,.31);
    if(!m.life){
      m.fall=.68;m.wind=0;this.defeated++;
      this.flash("dust",m.x,m.z,.76);this.cue("stone");
    }
  }
  private threat(p:PlayerState){
    let best=Infinity,target:Enemy|undefined;
    for(const m of this.mobs)if(m.life&&m.rise<.5){
      const d=dist(m,p.pos.x,p.pos.z)-.7*m.size;
      if(d<best){best=d;target=m;}
    }
    return target;
  }
  private defend(p:PlayerState,m?:Enemy){
    const {x,z}=p.pos;
    if(this.roll>.16){
      if(this.roll>.32){
        this.counter=.68;this.power=Math.min(100,this.power+18);this.flash("parry",x,z);
        if(m)this.strike(m,5,true);
        this.cue("glass");this.say("Perfect counter!",1);
      }
      return;
    }
    if(this.guard||this.shield)return;
    if(this.alive.filter(a=>dist(a,x,z)<3.8).length>=3&&this.auto<1.8){
      this.auto=6;this.guard=1.6;this.flash("shield",x,z,1.6);
      this.cue("wing");this.say("Raven · Stay under my wings!",1.7);
      for(const a of this.alive)if(dist(a,x,z)<4.6)this.strike(a,2,true);
      return;
    }
    this.shield=1.55;this.injury();
  }
  private act(i:InputState,p:PlayerState,dt:number){
    const {x,z}=p.pos;
    this.focus=this.threat(p);
    const m=this.focus;
    if(i.interactPressed&&this.ready){
      this.power=0;this.thunder=2.45;this.cue("wind");this.shots=[];this.charge=0;return;
    }
    if(i.dodgePressed&&!this.rollWait){
      this.roll=.52;this.rollWait=1.15;this.cue("shift");
      const speed=Math.hypot(p.vel.x,p.vel.z);
      this.dx=speed>1?p.vel.x/speed:-Math.sin(p.yaw);
      this.dz=speed>1?p.vel.z/speed:-Math.cos(p.yaw);
    }
    if(this.roll){
      p.pos.x+=this.dx*dt*7.5;p.pos.z+=this.dz*dt*7.5;
    }
    if(i.gravityPulsePressed&&!this.call){
      this.call=7;this.open=5.2;this.storm=1;this.guard=1.3;this.cue("thunder");
      this.flash("shield",x,z,1.3);this.shots=[];
      for(const a of this.alive){
        this.flash("bolt",a.x,a.z,.58);this.strike(a,3,true);
      }
    }
    if(!this.auto&&m){
      this.auto=4.4;this.carried=m;this.air=.86;this.cue("wing");
      this.flash("bolt",m.x,m.z,.32);this.strike(m,1,true);
    }
    if(i.attackHeld)this.charge=Math.min(.92,this.charge+dt);
    const releasing=!i.attackHeld&&this.charge>.04;
    const charged=this.charge>=.9||releasing&&this.charge>.54;
    if(releasing||charged)this.charge=0;
    if(this.attack||this.roll>.24||!(i.attackPressed||charged))return;
    this.combo=this.chain?this.combo%3+1:1;
    this.chain=1.09;
    const aerial=!p.grounded,strong=charged||aerial||this.combo===3;
    this.attack=strong?.56:.32;this.slam=strong?.56:0;this.cue(strong?"stone":"shift");
    if(aerial){p.vel.y=-14;this.dash=.4;}
    if(strong)this.flash("ring",x,z,.58);
    if(m)p.yaw=Math.atan2(m.x-x,m.z-z);
    for(const a of this.alive){
      const range=(strong?4.5:2.25)+a.size*.72;
      if(dist(a,x,z)>range||(!strong&&a!==m))continue;
      this.strike(a,charged?6:aerial?4:strong?3:2,strong);
      this.hitPause=.038;
    }
  }
  private updateEnemy(m:Enemy,p:PlayerState,dt:number){
    const {x,z,y}=p.pos;
    m.hit=decay(m.hit,dt);m.stun=decay(m.stun,dt);m.swung=decay(m.swung,dt);
    if(!m.life){m.fall=decay(m.fall,dt);return;}
    if(m.rise||m.stun){m.rise=decay(m.rise,dt);return;}
    const kind=m.kind,royal=kind==="pharaoh",d=dist(m,x,z),reach=1.5+m.size;
    if(m.wind){
      m.wind=decay(m.wind,dt);
      if(m.wind)return;
      m.cooldown=royal?1.72:kind==="hunter"?2.28:3.17;m.swung=.52;
      const a=m.attack,ax=m.aimX,az=m.aimZ;
      if(a==="summon"){
        this.flash("ring",m.x,m.z);this.cue("stone");
        if(this.alive.length<7&&this.revivals<2){
          this.spawn("wrapped",m.x+1,m.z);this.revivals++;this.say("Priest revived a guard",1.45);
        }
      }else if(a==="arrow"||a==="boulder"){
        const len=Math.hypot(ax-m.x,az-m.z)||1,speed=a==="arrow"?10:8;
        this.shots.push({x:m.x,z:m.z,vx:(ax-m.x)*speed/len,vz:(az-m.z)*speed/len,life:4,rock:a==="boulder"});
        this.cue("wing");
      }else if(a==="quake"){
        this.cue("stone");this.flash("ring",m.x,m.z,.54);
        if(royal&&this.stage==="storm")this.cracks++;
        if(d<6.3&&y<.8)this.defend(p,m);
      }else{
        if(a==="lunge"){m.x=ax;m.z=az;}
        if(Math.hypot(x-ax,z-az)<(royal?3.4:1.95)&&d<reach+3.8)this.defend(p,m);
      }
      return;
    }
    m.yaw=Math.atan2(x-m.x,z-m.z);m.cooldown=decay(m.cooldown,dt);
    const archer=kind==="archer",priest=kind==="priest"&&this.defeated>this.revivals&&this.revivals<2;
    const ranged=archer||priest||royal&&this.stage==="storm"&&this.turn%2===0;
    const gap=ranged?11:kind==="hunter"?4.2:reach-.55;
    if(d>gap){
      const speed=stats[kind][1]*(this.final?1.46:1);
      m.x+=Math.sin(m.yaw)*speed*dt;m.z+=Math.cos(m.yaw)*speed*dt;m.stride+=dt*speed*3;
    }
    if(!m.cooldown&&d<gap+1.18&&this.mobs.filter(a=>a.wind>0).length<3){
      m.attack=archer?"arrow":priest?"summon":kind==="hunter"?"lunge":
        kind==="giant"?"quake":royal?ranged?"boulder":this.turn%3===1?"quake":"slash":"slash";
      if(royal)this.turn++;
      m.aimX=x;m.aimZ=z;m.wind=m.duration=royal?1.42:kind==="hunter"?.89:1.16;
      if(royal||m.attack==="quake")this.cue("warning");
    }
  }
  update(dt:number,i:InputState,p:PlayerState){
    if(this.hitPause){this.hitPause=decay(this.hitPause,dt);if(!i.attackPressed&&!i.dodgePressed&&!i.interactPressed&&!i.gravityPulsePressed)return;}
    this.fx=this.fx.filter(e=>(e.time-=dt)>0);
    this.blink=decay(this.blink,dt);
    if(this.thunder){
      const before=this.thunder;this.thunder=decay(this.thunder,dt);
      if(before>1.05&&this.thunder<=1.05){this.cue("thunder");this.flash("bolt",p.pos.x,p.pos.z,.6);}
      if(before>.69&&this.thunder<=.69){
        this.flash("ring",p.pos.x,p.pos.z,.73);this.blink=.45;this.cue("stone");this.open=5;
        for(const m of this.alive){
          m.rise=0;this.strike(m,m.kind==="pharaoh"?14:18,true,true);
        }
        this.power=0;this.guard=2;
      }
      return;
    }
    for(const k of ["guard","auto","intercept","call","attack","chain","roll","rollWait","slam","air","storm","shield","open","dash","counter"] as const)
      this[k]=decay(this[k],dt);
    this.elapsed+=dt;this.next-=dt;
    if(this.stage==="storm")this.cracks=Math.max(this.cracks,this.elapsed/4);
    if(this.stage==="army"){
      const line=waves[this.wave];
      if(this.next<=0&&this.spawned<line.length&&this.alive.length<6){
        const [x,z]=graves[(this.spawned*7+this.wave*13+4)%graves.length];
        this.spawn(line[this.spawned++],x,z);this.next=this.wave===0?2.55:1.8;
      }
    }else if(this.king?.life&&this.elapsed>10+this.summons*14&&this.summons<3){
      this.spawn(this.summons%2?"hunter":"wrapped",this.summons%2?13:-13,centre);
      this.summons++;
    }
    this.act(i,p,dt);
    for(const m of this.mobs)this.updateEnemy(m,p,dt);
    this.mobs=this.mobs.filter(m=>m.life||m.fall);
    this.shots=this.shots.filter(s=>{
      s.x+=s.vx*dt;s.z+=s.vz*dt;s.life-=dt;
      const d=Math.hypot(s.x-p.pos.x,s.z-p.pos.z);
      if(!s.rock&&d<3.2&&!this.guard&&!this.intercept){
        this.guard=1.1;this.intercept=6;this.flash("shield",p.pos.x,p.pos.z,1.1);this.cue("glass");return false;
      }
      if(d<(s.rock?1.52:.88)&&p.pos.y<1.13){
        this.defend(p);this.flash("dust",s.x,s.z);return false;
      }
      return s.life>0;
    });
    for(const [k,m] of this.mobs.entries()){
      if(!m.life)continue;
      const push=(x:number,z:number,gap:number)=>{
        const d=dist(m,x,z)||.001,u=Math.max(0,gap-d)/d;
        m.x+=(m.x-x)*u;m.z+=(m.z-z)*u;
      };
      push(p.pos.x,p.pos.z,.44+.58*m.size);
      for(let j=0;j<k;j++){const a=this.mobs[j];push(a.x,a.z,.6*(a.size+m.size));}
    }
    const d=Math.hypot(p.pos.x,p.pos.z-centre);
    if(d>15.8){p.pos.x*=15.8/d;p.pos.z=centre+(p.pos.z-centre)*15.8/d;}
    this.power=clamp(this.power,0,100);
  }
}

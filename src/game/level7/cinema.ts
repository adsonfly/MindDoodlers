import * as T from "three";
import { platformPose } from "../heroMotion";
import { ease, pi, V } from "../level5/art";
import type { MillRun } from "./mill";
import { boosts, films } from "./route";

type XYZ=[number,number,number];
const v=(...xyz:XYZ)=>new V(...xyz);
// One continuous lens move across the cut between chapters seven and eight.
export function vaultView(q:number):XYZ{
  return [-1.7+2.03*ease(q,13,18),.23,8.7+4*ease(q,14,20)-4.4*ease(q,22,25)];
}
export function direct(r:MillRun,cam:T.PerspectiveCamera){
  const {stage,p,filmTime:f,movie,time:t}=r;
  const landing=movie==="landing",dawn=movie==="dawn",done=stage==="complete";
  const outside=landing&&f<15.7||dawn&&f>=4.8&&f<12.5;
  const vault=done||dawn&&f>=12.5;
  const hero=p.pos.clone(),bird=v(0,0,0);
  let {mode,phase,tilt}=platformPose(p,stage==="gravity"&&!p.grounded&&Math.abs(p.vel.y)>7);
  let yaw=p.yaw,turn=pi,fold=0,scale=.42,speaker="",subtitle="",storm=stage==="bridge"?.57:0;
  let flash=0,fade=movie?1-ease(f,0,.45):0;
  const line=(who:string,text:string)=>{speaker=who;subtitle=text;};
  const shot=(eye:T.Vector3,aim:T.Vector3,lens=50,roll=0)=>{
    cam.position.copy(eye);cam.lookAt(aim);cam.rotateZ(roll);
    cam.fov=lens+(cam.aspect<1.52?7:0);cam.updateProjectionMatrix();cam.updateMatrixWorld();
  };
  const pan=(start:number,end:number,a:XYZ,b:XYZ,aim:T.Vector3,lens=50,bank=0)=>
    shot(v(...a).lerp(v(...b),ease(f,start,end)),aim,lens,bank);
  const pulse=(at:number,life=.42)=>Math.max(0,1-Math.abs(f-at)/life);
  bird.set(hero.x+(hero.x>3?-2.83:2.83),2.97+.27*Math.sin(t*3.21),hero.z-1.34);
  if(stage==="rescue"){
    bird.set(0,3+.17*Math.sin(t*4),-13);scale=.85;turn=0;fold=.58;
  }
  if(landing&&outside){
    hero.set(-.62,0,-496.43);yaw=pi-.34;
    bird.set(.49,1.19,-498.86);fold=1;turn=-.31;scale=1;
    storm=.24+.61*ease(f,2,6);flash=pulse(3.1);
    if(f<3.12){
      pan(0,3.12,[12,15,-442],[2,8,-467],v(1,2,-497),49,-.04);
    }else if(f<6.1){
      pan(3.12,6.1,[14,5,-453],[23,-1,-449],v(18,5-11*ease(f,3.12,6.1),-468),53,.08);
      mode="shock";line("Storm Raven","We have very little time.");
    }else if(f<10.4){
      pan(6.1,10.4,[2.8,1.5,-493.9],[1.87,1.69,-495.27],v(.17,1.79,-498.13),46);
      line("Storm Raven","Once the last blade stops, everything falls.");
    }else if(f<13){
      pan(10.4,13,[-1.65,1.63,-498.8],[-1.4,1.22,-498.51],v(-.62,1.08,-496.43),45);
      mode="reach";line("Doodle","Then let’s get inside!");
    }else{
      const q=ease(f,13,15.7);
      fold=1-ease(f,13,13.48);turn*=fold;
      hero.add(v(4*q,5*Math.sin(pi*q)+q*2,12*q));mode="trailGlide";phase=t*.78;yaw=.28;
      bird.lerp(hero.clone().add(v(0,2.12,0)),ease(f,13,13.44));
      shot(hero.clone().add(v(6,1.87,6.9)),hero.clone().add(v(0,1.44,0)),53,-.12*q);
      fade=ease(f,15.29,15.7);
    }
  }else if(landing){
    const q=1-ease(f,15.7,17.65);
    hero.set(0,4*q,4*q);mode=q?"trailGlide":"stand";
    bird.lerp(hero.clone().add(v(0,2.12,0)),q);scale=.42+.58*q;
    pan(15.7,18,[6,6,9],[0,3.9,6.7],v(0,1.3,-2),53);fade=1-ease(f,15.7,16.17);
  }else if(movie==="inside"){
    pan(0,5,[-3.5,3.8,-25],[1,3.9,6],v(0,1.4,-6),58);
    line("Storm Raven","Three brakes. Watch the red teeth and the presses.");
  }else if(movie==="inversion"){
    pan(0,5,[3.4,1.36,-5],[-1.8,4.8,4.3],v(-2,5.8,-11),54,.19*Math.sin(pi*f/5));
    line("Doodle","The seals are on both sides. I can reverse gravity.");
  }else if(movie==="snare"){
    const q=ease(f,0,2.64);
    bird.set(2*(1-q),3+Math.sin(pi*q),-1-12*q);turn=pi*(1-q);fold=.58*q;
    mode="shock";flash=pulse(2.67);
    if(f<3)shot(bird.clone().add(v(4.3,.6,4.7)),bird,51);
    else pan(3,8,[0,2.2,-8],[-4,4.4,4.9],v(0,2.66,-12.6),49,-.04);
    if(f>=3)line("Storm Raven","The lock is tightening! Open each shackle when the rings meet.");
  }else if(movie==="freed"){
    const q=ease(f,0,3);bird.set(1.67,1.7+1.28*q,-1.36-q*2);turn=pi*q;
    pan(0,6,[-2,1.25,3.8],[3,6.4,6.1],v(.9,1.7,-1-5*q),54);
    if(f<3)line("Storm Raven","You came back for me.");
    else line("Doodle","Together, remember? Let’s light the Core.");
  }else if(movie==="awaken"){
    mode="shock";flash=pulse(3);
    if(f<4.7)pan(0,4.7,[2,1.65,-8],[0,6.81,-7],v(0,3+ease(f,1.5,4.7)*4.9,-18),53);
    else pan(4.7,9,[-5,3.4,-7],[0,5.9,5.6],v(0,4.4,-14),56);
    if(f>1.6&&f<5.3)line("Iron Guardian","Wind Core online. Intruders detected.");
    if(f>=5.3)line("Storm Raven","My lightning cracks the armour. Hit the exposed Core!");
  }else if(dawn&&!outside&&!vault){
    const q=ease(f,0,2.66);
    hero.lerp(v(0,3.84,-9),q);bird.set(2.6,4+2*q,-6-5*q);
    mode="sealCast";yaw=pi;scale=.86;flash=Math.max(pulse(2.6,.75),ease(f,4.2,4.8));
    shot(hero.clone().add(v(-4.8,1,4)),hero.clone().lerp(v(0,5,-19),.45),57,.12*q);
    line("Doodle & Raven","Together!");
  }else if(dawn&&outside){
    storm=.8*(1-ease(f,4.8,7));flash=1-ease(f,4.8,5.65);
    if(f<8.4)pan(4.8,8.4,[-2,6,-492],[3,10,-478],v(-4,7,-502),51);
    else{
      pan(8.4,12.5,[3,10,-451],[19,16,-438],v(9,4,-490),51,-.028);
      line("Storm Raven","Look! The islands are rising.");
    }
    fade=ease(f,12.02,12.5);
  }else if(vault){
    const q=done?27:f;
    fade=done?0:1-ease(q,12.5,13.42)+ease(q,24.3,26.4);
    shot(v(...vaultView(q)),v(0,.14,0),44);
    if(q<15.9)line("Doodle","A hidden chamber… under the Core?");
    else if(q<19.5)line("Doodle","The thief’s mark from the Gate. And the Sacred Diamond!");
    else if(q<24.3)line("Unknown voice","Thank you, Doodle. You’ve finally awakened it.");
  }else{
    if(r.cast||r.boss.fire){mode="sealCast";phase=t*2;}
    if(r.boost){
      const arc=r.flightArc;
      const carry=ease(r.boost,0,.31);
      bird.lerp(hero.clone().add(v(0,2.49,-.34)),carry);
      mode="trailGlide";phase=t*.9;scale=.42+carry*.23;
      shot(v(hero.x*(1-.32*arc),3.99+hero.y*.32,hero.z+6.62+arc*1.27),
        v(hero.x*(1-.18*arc),1.18+hero.y*.98,hero.z-2.3),55+arc*6,-r.bank*arc*.065);
    }else if(stage==="guardian"){
      bird.set(-3.7+Math.sin(t*2)*1.64,4.68+.62*Math.sin(t*2.7),-10.5);scale=.82;
      const pulse=r.boss.counter>.65?Math.sin(pi*(1.35-r.boss.counter)/.7):0;
      shot(v(hero.x*.75,6.2,hero.z+9.4),v(hero.x*.56,2.65,hero.z-5),58-pulse*3);
    }else{
      const gravity=stage==="gravity",wide=stage==="core"||stage==="rescue";
      if(stage==="bridge"&&r.step<3){
        const edge=boosts[r.step][0],ready=ease(r.s,edge-7,edge-4.2);
        bird.lerp(hero.clone().add(v(0,2.49,-.34)),ready);scale+=ready*.23;
      }
      const y=gravity?T.MathUtils.clamp(hero.y+ (r.up?-1:1),1,6):1.18+hero.y*.49;
      const eyeHeight=gravity?3.48+r.pitch*3:wide?6.12+r.pitch*5:3.99+hero.y*.65+r.pitch*5;
      const arm=wide?6.84:6.62;
      const eye=v(hero.x+Math.sin(r.yaw)*arm,eyeHeight,hero.z+Math.cos(r.yaw)*arm);
      eye.x=T.MathUtils.clamp(eye.x,wide?-10:-6.4,wide?10:6.4);
      const aim=v(hero.x-Math.sin(r.yaw)*2.3,y,hero.z-Math.cos(r.yaw)*2.3);
      if(gravity)bird.y=3.56;
      if(stage==="rescue"&&r.step===3){
        bird.set(hero.x+2.61,3.52,hero.z-1.88);fold=0;scale=.46;turn=pi;
      }
      shot(eye,aim,wide?59:55);
    }
  }
  if(movie&&movie!=="dawn"&&!landing)fade=Math.max(fade,ease(f,films[movie]-.4,films[movie]));
  return {hero,bird,yaw,turn,fold,scale,mode,phase,tilt,speaker,subtitle,storm,flash,fade,outside,vault};
}

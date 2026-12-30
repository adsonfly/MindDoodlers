import * as T from "three";
import { V, pi, ease } from "../level5/art";
import { type Flight, height } from "./skyLogic";
import { raycastCameraColliders } from "../../engine/style_core";

type XYZ=[number,number,number];
const v=(...xyz:XYZ)=>new V(...xyz);
const mix=T.MathUtils.lerp;
const frame=(cam:T.PerspectiveCamera,pos:T.Vector3,target:T.Vector3,fov:number,bank=0)=>{
  cam.position.copy(pos);cam.lookAt(target);cam.rotateZ(bank);
  const lens=fov+(cam.aspect<1.48?7:0);
  if(cam.fov!==lens){cam.fov=lens;cam.updateProjectionMatrix();}
  cam.updateMatrixWorld();
};

export function direct(r:Flight,cam:T.PerspectiveCamera,cable:T.CatmullRomCurve3){
  const {p,movie,filmTime:f,time:t,stage}=r;
  const end=movie==="reckoning"||stage==="complete";
  const flying=r.flying;
  const hero=p.pos.clone(),kite=hero.clone(),raven=v(0,0,0);
  const kid=v(-1.46,0,8.3);
  let yaw=p.yaw,mode="stand",phase=0,bird=false,child=false;
  let turn=0,look=0,fold=0,dive=0,roll=0,talk=false,storm=0,flash=0;
  let speaker="",subtitle="",sail=flying,glide=false,bank=r.bank,pitch=0;
  const shot=(q:number,from:XYZ,to:XYZ,at:T.Vector3,lens=44,tilt=0)=>frame(cam,v(...from).lerp(v(...to),q),at,lens,tilt);
  const line=(who:string,words:string)=>{speaker=who;subtitle=words;};
  function flightCam(strength:number,start?:T.Vector3){
    const speed=r.shield?1:r.boost?.46:0;
    const aim=v(hero.x*.49,hero.y+1.77,hero.z-5.36);
    const eye=v(hero.x*.81+bank*1.95,hero.y+6.55+pitch,hero.z+9.5);
    if(start)eye.lerp(start,1-strength);
    frame(cam,eye,aim,51+speed*4.7,bank*-.16);
  }
  if(movie==="departure"||movie==="ambush"){
    const opening=movie==="departure";
    const lift=opening?9.25:5.32,endTime=opening?13:8;
    const u=ease(f,lift,endTime),leap=ease(f,lift,lift+1.7);
    const ground=opening?v(.24,0,7.55):r.entry;
    hero.copy(ground).lerp(v(0,0,opening?0:-254),u);
    hero.y=leap*(4.84+.16*u)+.54*Math.sin(pi*leap);
    yaw=pi;child=opening;
    glide=f>=lift;mode=glide?"trailGlide":f>lift-2?"reach":"stand";phase=f*.84;
    sail=true;kite.copy(hero).add(v(mix(1.62,0,leap),2.83+.37*Math.sin(3*t)*(1-leap),-.54));
    bank=(1-leap)*(.21+.13*Math.sin(t*4));
    if(opening){
      if(f<5.66){
        const q=ease(f,0,5.7);
        shot(q,[13,13,-451],[5,8,-460],v(8,7-q*4,-484),48,.032*(1-q));
        if(f>3.62)line("Child","The mill stopped. Our island is falling!");
      }else if(f<lift){
        shot(ease(f,5.63,lift),[-2.11,1.49,2.04],[-.26,1.72,1.88],v(.03,1.66,7.71),46);
        if(f<6.65)line("Child","The mill stopped. Our island is falling!");
        else if(f>6.82)line("Child","Take my kite. Follow the wind!");
      }else flightCam(u,v(1.78,2.1,13.5));
    }else{
      storm=.22+.64*ease(f,0,4.2);flash=1-ease(Math.abs(f-2.25),.02,.31);
      bird=true;
      const q=ease(f,0,4.4);
      raven.set(mix(-6,1,q),mix(14,4.2,q)+2.1*u,mix(-282,-263,q)-u*11);
      turn=-.19;dive=.76*(1-q);
      if(f<2.25)shot(f/2.25,[-3.8,1,-249.3],[.82,2.46,-250.4],v(0,4,-262),51);
      else if(f<5.32){
        const b=ease(f,2.25,5.32);
        shot(b,[4.8,6,-253],[-.2,4.9,-257.45],raven.clone().add(v(0,.36,0)),42);
        talk=f>2.59&&f<4.97;
        if(f>2.52)line("Storm Raven","Turn back, little spark.");
      }else flightCam(u,v(-4,1.7,-246));
    }
  }else if(end){
    const walk=ease(f,0,1.67);
    hero.copy(r.entry).lerp(v(0,0,-499.05),walk);
    yaw=pi-pi*.92*ease(f,8.07,9.44);
    mode=walk<1?"walk":f<5.86?"reach":f<10?"shock":"stand";phase=walk*2;
    bird=f>=5.85;
    const drop=ease(f,5.85,8.52);
    raven.set(1.75+4*(1-drop),1.32+10*(1-drop)-.21*Math.sin(pi*ease(f,8.52,9.08)),-494.1+12*(1-drop));
    fold=ease(f,8.19,9.72);turn=pi+.22;look=.11;
    if(f<2.42){
      shot(ease(f,0,2.42),[-1.98,2.44,-496.6],[2.01,1.08,-497.8],v(0,.81,-499.62),41);
    }else if(f<5.86){
      const q=ease(f,2.41,5.86);
      shot(q,[1,2.32,-496.41],[9.8,12,-505],cable.getPointAt(.15+.85*q).add(v(0,q*5,0)),55,-.05*Math.sin(pi*q));
      line("Doodle","The cable runs straight to the fortress…");
    }else if(f<9.76){
      shot(ease(f,5.85,9.76),[6.61,2.87,-501.97],[4.35,2.46,-501.42],v(.89,1.54+3.21*(1-drop),-496),53);
    }else if(f<14.86){
      const q=ease(f,9.76,14.9);
      shot(q,[.38,1.72,-498.93],[1.18,1.9,-497.8],v(1.52,2,-494.96),41);
      talk=f<14.5;
      line("Storm Raven",f<11.81?"You saved one child…":"but how many worlds will you destroy?");
    }else{
      shot(ease(f,14.86,17),[2.4,1.12,-496.1],[5.64,3.63,-489.74],v(-1.5,2.5,-500),48);
      if(f<15.68)line("Storm Raven","but how many worlds will you destroy?");
    }
  }else if(flying){
    glide=true;mode="trailGlide";phase=t*.91;yaw=pi;
    const trim=ease(r.destination-r.s,0,8);
    hero.y+=.11*Math.sin(t*3.16)*trim;pitch=r.p.vel.y*.031*trim;
    kite.copy(hero).add(v(bank*-1.49,2.71+.07*Math.sin(3*t),-.21));
    flightCam(1);
    if(stage==="hunted"){
      const clear=ease(r.s,437,491);
      storm=.86*(1-clear);flash=r.strike*.89;bird=r.s<483;
      const side=r.target%2?-1:1;
      const approaching=r.attack?ease(1.65-r.attack,0,1.65):0;
      const retreat=1-ease(r.strike,0,.46);
      const swoop=r.strike?1-retreat:approaching;
      raven.set((r.strike?-side:side)*(6+Math.sin(t)-swoop*3.44)+p.pos.x*.42,9.3+.49*Math.sin(t*2.3)-swoop*2.45,hero.z-16+swoop*10);
      turn=-.22*Math.sign(raven.x-hero.x);roll=.19*Math.sin(2*t);dive=swoop*.84;
    }
  }else{
    const inv=p.gravDir>0,sign=inv?-1:1;
    const center=r.flip?T.MathUtils.clamp(p.pos.y+sign*.76,1.14,height-1.14):
      (inv?height:0)+1.14*sign+.37*(p.pos.y-(inv?height:0));
    const aim=v(p.pos.x,center,p.pos.z),arm=Math.cos(r.pitch)*6.35;
    const elevation=r.flip?1-2*ease(center,1.14,height-1.14):sign;
    const dir=v(Math.sin(r.yaw)*arm,Math.sin(r.pitch)*6.35*elevation,Math.cos(r.yaw)*arm);
    const dist=dir.length();dir.normalize();
    const hit=raycastCameraColliders(aim,dir,dist+.33,r.boxes);
    const eye=aim.clone().addScaledVector(dir,hit===null?dist:Math.max(.24,hit-.38));
    eye.y=T.MathUtils.clamp(eye.y,1.18,height-1.18);
    // Ease out of the flight camera while the canopy folds on touchdown.
    const touchdown=ease(r.landing,0,.84);
    if(touchdown){
      sail=true;kite.copy(hero).add(v(0,1.15+1.56*touchdown,-.21));
      eye.lerp(v(hero.x,hero.y+6.55,hero.z+9.5),touchdown);
      aim.lerp(v(hero.x,hero.y+1.77,hero.z-5.36),touchdown);
    }
    frame(cam,eye,aim,52-touchdown);
    storm=stage==="launch"?.22*ease(r.s,236,254):0;
    if(stage==="launch"){sail=true;kite.set(0,2.58+.25*Math.sin(3*t),-254);bank=-.21;}
    const moving=p.speedRatio>.075;
    mode=r.flip?"shock":!p.grounded?"trailLeap":moving?p.speedRatio>.68&&Math.cos(p.yaw-r.yaw)<-.53?"trailRun":"walk":"stand";
    phase=!p.grounded?T.MathUtils.clamp(.4+p.vel.y*p.gravDir*.05,0,.8):moving?p.walkPhase:0;
  }
  return {hero,mode,yaw,phase,glide,storm,flash,raven,bird,look,turn,fold,dive,roll,talk,kid,child,kite,sail,bank,pitch,speaker,subtitle};
}

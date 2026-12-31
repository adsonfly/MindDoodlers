import * as T from "three";
import { platformPose } from "../heroMotion";
import { V, pi, ease } from "../level5/art";
import { type Flight, ambushFlash, height, lengths, ravenArrival } from "./skyLogic";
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
  let yaw=p.yaw,mode="stand",phase=0,tilt=0,bird=false,child=false;
  let actorRoll=0,scale=1,kiteScale=1,turn=0,look=0,fold=0,dive=0,roll=0,talk=false,storm=0,flash=0;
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
  if(movie==="departure"){
    const lift=9.25;
    const u=ease(f,lift,lengths.departure),leap=ease(f,lift,lift+1.7);
    hero.set(.24,0,7.55).lerp(v(0,0,0),u);
    hero.y=leap*(4.84+.16*u)+.54*Math.sin(pi*leap);
    yaw=pi;child=true;
    glide=f>=lift;mode=glide?"trailGlide":f>lift-2?"reach":"stand";phase=f*.84;
    sail=true;kite.copy(hero).add(v(mix(1.62,0,leap),2.83+.37*Math.sin(3*t)*(1-leap),-.54));
    bank=(1-leap)*(.21+.13*Math.sin(t*4));
    if(f<5.66){
      const q=ease(f,0,5.7);
      shot(q,[13,13,-451],[5,8,-460],v(8,7-q*4,-484),48,.032*(1-q));
      if(f>3.62)line("Child","The mill stopped. Our island is falling!");
    }else if(f<lift){
      shot(ease(f,5.63,lift),[-2.11,1.49,2.04],[-.26,1.72,1.88],v(.03,1.66,7.71),46);
      if(f<6.65)line("Child","The mill stopped. Our island is falling!");
      else if(f>6.82)line("Child","Take my kite. Follow the wind!");
    }else flightCam(u,v(1.78,2.1,13.5));
  }else if(movie==="ambush"){
    // Follow one continuous flight from the pier into the battle camera.
    const lift=ease(f,0,1.65),swoop=ease(f,ravenArrival,5.6),settle=ease(f,6.2,lengths.ambush);
    yaw=pi;glide=f>.12;mode=glide?"trailGlide":"reach";phase=t*.96;
    hero.y+=.113*Math.sin(t*3.27)*lift;
    bank=-.21*(1-lift)+.12*Math.sin(pi*swoop);
    kite.copy(hero).add(v(-2.72*Math.sin(bank),.79+1.93*Math.cos(bank),-.16));
    if(f>1.24&&f<ravenArrival)line("Doodle","Next stop, the windmill!");
    storm=.22+.59*ease(f,3.28,5.2)-.25*settle;
    flash=1-ease(Math.abs(f-ambushFlash),.02,.31);
    bird=f>=ravenArrival;
    raven.set(24*(1-swoop),14-5*swoop+1.14*settle,hero.z-10+3*swoop-6*settle);
    turn=-.69*(1-swoop);roll=.47*Math.sin(pi*swoop)+.135*Math.sin(t*2.25)*settle;
    dive=.74*(1-swoop);scale=1.32;
    talk=f>5.23&&f<7.25;
    if(talk)line("Storm Raven","Turn back, little spark.");
    const follow=ease(f,0,2.4);
    const eye=v(-3*follow*(1-settle),mix(2.9,5.9,follow),mix(6.1,9.5,follow)+1.5*settle).add(p.pos);
    const aim=v(0,mix(1.14,2.1,follow),-6*follow).add(p.pos);
    frame(cam,eye,aim,52-follow+4*swoop*(1-settle),-.043*bank);
  }else if(movie==="clash"){
    // Orbit around the contact point, then track the unarmoured bird to the mill.
    const blast=ease(f,3.54,4.49),fall=ease(f,5.92,8.32),land=ease(f,8.03,10.76);
    const z=r.entry.z+p.vel.z*f;
    bird=true;storm=1-ease(f,4.2,8.98);flash=1-ease(Math.abs(f-4.42),.02,.43);
    turn=-.17*(1-fall)-.31*fall;scale=1.33-.33*fall;
    const gather=ease(f,0,1.05);
    hero.copy(r.entry).lerp(v(-1.72,5,z),gather);
    hero.z=z;
    const approach=ease(f,6.5,8.82);
    hero.lerp(v(-1.4,4,-490.6),approach);
    hero.lerp(v(0,0,-494),land);
    hero.y+=.16*Math.sin(f*3)*(1-land);
    yaw=pi;mode=land<1?"trailGlide":"shock";glide=land<1;phase=f*.61;
    bank=-.18*Math.sin(f*2.35);sail=f<10.76;kiteScale=1-ease(f,10.03,10.76);
    kite.copy(hero).add(v(-bank*1.7,2.7,-.12));
    raven.copy(r.duel.bird);raven.z+=p.vel.z*f;
    raven.lerp(v(1.84,8.66,z-13),gather);
    raven.y+=blast*1.58;raven.z-=blast*1.36;
    raven.lerp(v(.49,1.19,-498.86),fall);
    raven.y-=.37*Math.sin(pi*ease(f,8.32,8.96));
    fold=ease(f,7.55,8.66);roll=-.14-2*pi*ease(f,4.4,7.91)-.93*Math.sin(pi*fall);dive=.82*Math.sin(pi*fall);
    if(f<1.53){
      shot(ease(f,0,1.53),[4,7,z+7.5],[4.67,7.5,z+3.7],hero.clone().add(v(.7,1.74,-1)),44,-.072);
    }else if(f<4.42){
      const q=ease(f,1.53,4.42);
      shot(q,[17,9,z-1.2],[14.6,7.6,z-9.34],v(0,7.6,z-6.65),52,-.072+.13*q);
    }else if(f<6.35){
      const q=ease(f,4.42,6.35);
      shot(q,[1.5,9.1,z-8],[7,11,z-5],raven,49,-.15*q);
    }else if(f<8.83){
      const q=ease(f,6.35,8.83);
      shot(q,[-7,5,-487],[-4.86,1.45,-495.6],raven,52,.09*(1-q));
    }else{
      const q=ease(f,8.83,11.4);
      shot(q,[5.25,4.27,-486.62],[3.32,2.14,-489.3],v(-.26,3.27-1.92*q,-495.4),49);
    }
  }else if(end){
    const walk=ease(f,0,1.25);
    hero.copy(r.entry).lerp(v(-.62,0,-496.43),walk);
    yaw=pi-.34;mode=walk<1?"walk":f<3.78?"shock":f<6.6?"reach":"stand";phase=walk*1.54;
    bird=true;raven.set(.49,1.19,-498.86);fold=1;turn=-.31;look=-.07;roll=-.14;
    if(f<3.87){
      shot(ease(f,0,3.87),[3.2,1.64,-494.51],[2.53,1.73,-495.41],v(.04,1.58,-498.09),46);
      if(f>.39){talk=true;line("Storm Raven","Do you even know what you’ve done?");}
    }else if(f<6.63){
      shot(ease(f,3.87,6.63),[-1.26,1.17,-498.6],[-.54,1.24,-498.32],v(-.62,1.18,-496.41),43);
      line("Doodle","I was trying to save them.");
    }else if(f<9.39){
      shot(ease(f,6.63,9.39),[.5,1.96,-494.97],[.09,2.07,-495.65],v(.31,2.1,-498.55),42);
      talk=f>7.07 && f<8.66;
      if(f>7.01)line("Storm Raven","So was I.");
    }else if(f<13.24){
      const q=ease(f,9.39,13.24);
      shot(q,[1.55,7.82,-496.17],[11.85,14,-509],cable.getPointAt(.29+.71*q).add(v(0,1+q*4,0)),55,-.05*Math.sin(pi*q));
      line("Storm Raven","That mill holds the islands in the sky.");
    }else{
      const q=ease(f,13.24,17.6);
      shot(q,[7,10,-460],[12,15,-442],v(7,5-7*q,-483),50,-.04*q);
      if(f<16.99)line("Doodle","Then we fix it. Together.");
    }
  }else if(r.battling){
    const d=r.duel;
    glide=true;mode="trailGlide";phase=t*.96;yaw=pi;bird=true;
    hero.y+=.113*Math.sin(t*3.27);
    actorRoll=bank*.64+d.spin;
    hero.x+=.79*Math.sin(actorRoll);
    bank+=d.spin;pitch=p.vel.y*.024;
    kite.copy(hero).add(v(-2.72*Math.sin(bank),.79+1.93*Math.cos(bank),-.16));
    scale=1.32-.29*d.dive;
    raven.copy(d.bird);
    turn=.53*Math.atan2(p.pos.x-raven.x,7);
    dive=d.dive;roll=.135*Math.sin(t*2.25)+d.dive*.59;
    storm=.56+.23*ease(d.time,5,22)+.1*(d.phase-(d.breakTime?ease(d.breakTime,0,1.54):0));
    flash=Math.min(.59,Math.max(0,(d.strike-.45)*1.9,d.burst*.55,d.breakTime-1.02));
    const jolt=Math.max(0,d.hit-.64,d.burst-.31,d.breakTime-1.22);
    const eye=v(.48*p.pos.x+.33*r.bank,10.9+.72*(p.pos.y-5)+jolt*.57*Math.sin(63*t),p.pos.z+11);
    const aim=v(.35*p.pos.x+.11*raven.x,7.1+.63*(p.pos.y-5)-.87*Math.sin(pi*d.roll/.62),p.pos.z-6);
    frame(cam,eye,aim,51+4*Math.sin(pi*d.roll/.62)-d.burst*3,-.043*r.bank+.017*Math.sin(43*t)*jolt);
  }else if(flying){
    glide=true;mode="trailGlide";phase=t*.91;yaw=pi;
    const trim=ease(r.destination-r.s,0,8);
    hero.y+=.11*Math.sin(t*3.16)*trim;pitch=r.p.vel.y*.031*trim;
    kite.copy(hero).add(v(bank*-1.49,2.71+.07*Math.sin(3*t),-.21));
    flightCam(1);
  }else{
    if(stage==="wire"){
      bird=true;raven.set(.49,1.19,-498.86);fold=1;turn=-.31;roll=-.14;
    }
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
    ({mode,phase,tilt}=platformPose(p,!!r.flip));
  }
  if(glide&&!r.battling)actorRoll=bank*.64;
  return {hero,actorRoll,scale,kiteScale,mode,yaw,phase,tilt,glide,storm,flash,raven,bird,look,turn,fold,dive,roll,talk,kid,child,kite,sail,bank,pitch,speaker,subtitle};
}

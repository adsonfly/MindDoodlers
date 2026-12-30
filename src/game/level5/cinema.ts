import * as T from "three";
import { V, ease, pi } from "./art";
import type { GateRun } from "./gateRun";

type Point = [number,number,number];
const lerp=T.MathUtils.lerp;
const v=(x:number,y:number,z:number)=>new V(x,y,z);

// Cameras use the same world, moving props and actors as play. Each shot
// has an authored eyeline so a narrow phone never crops the action.
export function direct(r:GateRun,cam:T.PerspectiveCamera){
  const {movie,filmTime:t,entry}=r;
  const opening=movie==="opening",rescue=movie==="rescue",release=movie==="release";
  const ride=movie==="ride" || r.stage==="complete";
  const seated=r.index>=7||ride;
  const lift=ride?ease(t,1.85,10.2):0;
  const car=v(0,12.56*lift,-50-20.16*lift);
  const hero=r.p.pos.clone(),kid=v(-11.55,-3.14,-38.8),shadow=v(0,0,0);
  let heroMode="stand",kidMode="stand",shadowMode="reach",showShadow=false;
  let heroYaw=pi,kidYaw=0,shadowYaw=0,subtitle="",speaker="";
  let hand=v(0,0,0),kite=v(1.96,3.5,.25);
  const shot=(k:number,from:Point,to:Point,at:T.Vector3,fov=45)=>{
    cam.position.set(...from).lerp(v(...to),k);
    cam.lookAt(at);
    const lens=fov+Math.max(0,1.7-cam.aspect)*13;
    if(cam.fov!==lens){cam.fov=lens;cam.updateProjectionMatrix();}
  };
  if(opening){
    const drop=ease(t,7.5,8.86),save=ease(t,9.35,12.16);
    // Arc around the outside of the stone corner, keeping the child in view.
    kid.set(-1.18-10.37*ease(save,0,.58),-3.14*drop+3.41*Math.sin(pi*save),
      -26.2-12.6*ease(save,.47,1));
    kidMode=t<7.5?"cheer":t<11?"shock":"stand";
    kidYaw=t<8?0:t<10.74?1.15:-1.37;
    shadow.copy(kid).add(v(-.86,-.26,-.05));
    shadow.y-=4*(1-ease(t,7.89,8.7));
    shadowYaw=t<10.74?1.09:-.92;showShadow=t>=7.89&&t<12.16;
    if(t>=9.19)shadow.z-=1.17*ease(save,.25,.52);
    heroMode=t<3?"happy":t<10?"shock":"point";
    heroYaw=t<2.9?.24:pi;
    if(t<3.9){
      shot(ease(t,0,4.25),[4.2,2.2,10.55],[-1.2,2.87,11.35],v(0,1.97,17.5),52);
    }else if(t<7.42){
      shot(ease(t,3.7,7.82),[5.27,5.76,4.82],[3.26,2.84,-11.35],
        v(0,0,lerp(-4,-20,ease(t,3.8,7.74))),54);
    }else if(t<10.74){
      const track=kid.x+1.18;
      shot(ease(t,7.39,10.55),[2.72+track,1.14,-20.36],[.58+track,-.73,-21.3],
        kid.clone().add(v(-.48,1.02,0)),48);
      speaker="Child";subtitle="Help!";
    }else if(t<12.16){
      shot(ease(t,10.72,12.26),[-17.85,2.4,-25.7],[-17,-.37,-37.6],kid.clone().add(v(-.47,1,0)),52);
    }else if(t<14.28){
      showShadow=true;shadow.set(-1.84,0,9.3);shadowMode="point";shadowYaw=.52;
      shot(ease(t,12.1,14.51),[-.44,1.41,13.3],[-.9,1.32,12.73],v(-1.68,1.03,9.3),42);
      speaker="Shadow";subtitle="Take the lower path.";
    }else{
      shot(ease(t,14.28,16),[2.9,1.21,9.15],[.69,1.74,12.54],v(0,2.86,4.22),58);
      speaker="Shadow";subtitle="Leave the gate shut.";
    }
  }
  const aboard=car.clone().add(v(.94,.42,.24));
  if(seated)kid.copy(aboard);
  if(rescue){
    const walk=ease(t,3.62,7.35);
    const tryFlower=Math.sin(pi*ease(t,0,1.24));
    kid.z+=.46*tryFlower;
    kid.x+=.37*ease(t,.7,1.26)-.29*tryFlower;
    kid.y+=3.23*ease(t,1.25,3.6);
    kid.x+=1.87*ease(t,3,3.66);
    kid.lerp(aboard,walk);
    kid.y+=Math.sin(pi*ease(t,3.28,3.88))*.41;
    if(t>1.26&&t<3.48){
      kid.z+=.11*Math.sin(t*10);
      kid.y+=.04*Math.cos(t*20);
    }
    kidMode=t<.83?"reach":t<1.26?"shock":t<3.62?"reach":t<7.26?"walk":"cheer";
    kidYaw=t<.83?-.88:t<3.6?pi/2:t<7.26?2.34:.12;
    heroYaw=-pi/2;heroMode=t<1.45?"reach":"point";
    if(t<3.75){
      shot(ease(t,0,3.96),[-16.3,-1.03,-36.7],[-15.42,2.07,-37],kid.clone().add(v(.12,.88,0)),49);
      subtitle="Hold on!";speaker="Doodle";
    }else{
      shot(ease(t,3.68,7.56),[-6.75,3.8,-33.78],[3.62,2.68,-43.79],kid.clone().add(v(.15,1.17,0)),55);
      subtitle="The flower only works for you!";speaker="Child";
    }
  }
  if(release){
    showShadow=t<4.55;
    shadow.set(-1.82,0,-47.74);
    shadowYaw=t<2.4?pi:0;shadowMode=t<2.32?"reach":"point";
    heroYaw=-Math.sign(entry.x)*pi*.65;
    heroMode=t<1.48?"reach":"shock";
    if(t<2.35){
      shot(ease(t,0,2.45),[.12,2.38,-43.4],[.72,1.46,-43.74],v(-.52,1.36,-48.43),48);
      subtitle="That cable carries the wind.";speaker="Shadow";
    }else if(t<4.45){
      shot(ease(t,2.29,4.5),[2.71,1.25,-46.4],[2.87,1.68,-45.77],v(.16,1.29,-49.22),40);
      subtitle="Please. I want to go home.";speaker="Child";
    }else{
      shot(ease(t,4.45,5.5),[-1.7,1.65,-42.36],[0,3.4,-41.5],v(0,3.06,-52),58);
    }
  }
  if(ride){
    const board=ease(t,0,1.43);
    hero.copy(entry).lerp(car.clone().add(v(-.86,.42,.25)),board);
    hero.y+=.46*Math.sin(board*pi);
    heroMode=t<1.43?"walk":t<7.6?"cheer":t<9.58?"reach":"shock";
    heroYaw=t<1.43?pi:-.52;
    kidMode=t<8?"cheer":"point";kidYaw=.63;
    if(t<4.32){
      const pan=6*r.yaw*(1-ease(t,3,4.32)),tilt=4*(r.pitch-.31)*(1-ease(t,3,4.32));
      shot(ease(t,0,4.5),[4.32+pan,2.16+tilt,-44.77],[-2.44+pan,4.72+tilt,-47.32],car.clone().add(v(0,1.55,0)),48);
    }else if(t<7.83){
      shot(ease(t,4.3,8.34),[7.3,7.26,-61.18],[7.93,13.01,-61.46],car.clone().add(v(-1.44,1.44,-.72)),54);
    }else if(t<9.68){
      heroYaw=1.18;kidYaw=-1.03;kidMode="reach";
      const from=car.clone().add(v(1.26,1.57,5.14)).toArray() as Point;
      const to=car.clone().add(v(-.48,1.84,4.73)).toArray() as Point;
      shot(ease(t,7.8,9.8),from,to,car.clone().add(v(0,1.48,0)),43);
    }else if(t<11.68){
      shot(ease(t,8.25,11.74),[-2.6,16.84,-60.88],[-4,20.14,-64.2],v(-11.53,21,-77.51),57);
      subtitle="Where did the wind go?";speaker="Doodle";
    }else{
      shot(ease(t,11.68,15),[-6.42,16.5,-58],[.88,18.65,-54.1],
        v(lerp(-3.7,4.6,ease(t,11.62,14.46)),22.55,-79.22),58);
      subtitle="Look at what you just lit.";speaker="Shadow";
    }
  }
  hand=kid.clone().add(v(.31,1.02,.08));
  if(seated || rescue && t>7.3)hand=car.clone().add(v(2.18,1.38,1.4));
  if(ride){
    const childGrip=kid.clone().add(v(-.4,.94,.47));
    hand.lerp(childGrip,ease(t,7.4,8.09)).lerp(hero.clone().add(v(.45,1,.47)),ease(t,8.1,9.02));
  }
  const sag=ride?ease(t,8,10.1):0;
  const gust=ride?ease(t,12,14.1):0;
  kite.set(1.61+.39*Math.sin(r.time*2)+gust*2.2,3.58+Math.sin(r.time*2.7)*.41-4.26*sag+2.43*gust,.32);
  if(ride)kite.z+=1.84*ease(t,7.5,8.05);
  if(opening && t<3.9){
    const sweep=ease(t,0,3.8);
    hand.set(lerp(-6.8,7.6,sweep),2.9+Math.sin(pi*sweep),17.76);
    kite.set(0,.01,0);
  }
  return {car,hero,kid,shadow,heroMode,kidMode,shadowMode,heroYaw,kidYaw,shadowYaw,showShadow,
    subtitle,speaker,hand,kite,lift};
}

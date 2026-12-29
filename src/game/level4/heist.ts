import * as T from "three";
import type { GameDoodleActor } from "../character";
import type { CaveHeistWorldBuild } from "./caveHeistWorld";

export const HEIST_DURATION = 25;
export const IMPACT = 19.38;
const V=T.Vector3, ease=T.MathUtils.smoothstep, lerp=T.MathUtils.lerp;

// Positions are in the same cave coordinates for every camera and actor.
export function stageHeist(world:CaveHeistWorldBuild,hero:GameDoodleActor,camera:T.PerspectiveCamera,t:number) {
  const {ogre,diamond}=world;
  const approach=ease(t,1,7.96), reach=ease(t,8.25,9.5), snatch=ease(t,9.5,10.38);
  const recoil=ease(t,11.9,13.45), rise=ease(t,13.3,16.08);
  const dodge=ease(t,18.53,19.48), sprint=Math.max(0,t-20.32);
  const hx=-2.7+1.39*approach-.56*recoil-1.43*dodge+3.3*ease(t,20.4,23.23);
  const hz=4.4-7.74*approach+.82*recoil-.75*dodge-1.05*sprint*sprint;
  const stepUp=ease(t,6.62,7.78)*(1-ease(t,9.76,10.51));
  const hy=.52*Math.sin(dodge*Math.PI) + .84*stepUp;
  const eye=new V(),look=new V();
  const pan=(a:number[],b:number[],u:number)=>{
    eye.set(lerp(a[0],b[0],u),lerp(a[1],b[1],u),lerp(a[2],b[2],u));
    look.set(lerp(a[3],b[3],u),lerp(a[4],b[4],u),lerp(a[5],b[5],u));
  };

  ogre.root.position.set(3.45-2.72*ease(t,21.9,24.93),0,-5.9-.54*Math.max(0,sprint-1.65)**2);
  ogre.root.rotation.y=-.66-.32*rise-2.16*ease(t,20.43,21.63);
  if(t<12.05)ogre.setPose("sleep",t);
  else if(t<17.38){
    ogre.setPose("wake",t,rise);
    ogre.eyeLeft.scale.y=.035+ease(t,12.09,12.29);
    ogre.eyeRight.scale.y=.035+ease(t,12.48,12.73);
    ogre.browLeft.rotation.z=-.08-.47*ease(t,12.1,13.22);
    ogre.browRight.rotation.z=-ogre.browLeft.rotation.z;
    ogre.head.rotation.y-=.28*ease(t,12.58,13.45)*(1-rise);
  } else if(t<20.6){
    const windup=ease(t,17.38,18.91),hit=ease(t,18.94,IMPACT),recover=ease(t,19.42,20.6);
    ogre.setPose("swing",t,.38+.07*windup+.38*hit);
    ogre.armLeft.rotation.x=-2.3-.49*windup+2.1*hit+.45*recover;
    ogre.armRight.rotation.x=-1.9+2.4*windup-.43*hit;
    ogre.foreLeft.rotation.x=-.36+hit*.15;
    // The grip stays parented to the wrist through wind-up and impact.
    const target=new V(3.7-3.7*hit,10-8.46*hit, -6.65+3.15*hit);
    ogre.club.parent!.worldToLocal(target);
    const axis=target.sub(ogre.club.position);
    ogre.club.quaternion.setFromUnitVectors(new V(0,1,0),axis.normalize());
  } else ogre.setPose("chase",t,1.1);

  if(t<7.5){
    const u=ease(t,0,8.15);
    pan([-5.2,4.5,8.57,-.48,1.98,-3.92],[-5.48,2.28,3.55,.34,1.83,-3.97],u);
  } else if(t<11.2){
    pan([-2.44,2.07,1.29,-.48,1.61,-3.53],[-1.68,1.74,.25,-.85,1.28,-3.41],ease(t,7.5,11.65));
  } else if(t<13.52){
    const p=ogre.head.localToWorld(new V(0,.12,.62));
    eye.copy(p).add(new V(-2.55,.14,3.42).multiplyScalar(1-.17*ease(t,11.2,13.65)));
    look.copy(p);
  } else if(t<17.38){
    pan([-4.65,1.33,4.14,1.57,2.54,-4.83],[-5.2,1.78,5.56,1.42,3.62,-4.81],ease(t,13.45,17.6));
  } else if(t<20.65){
    pan([-3.97,2.53,6.24,1.12,3.6,-4.48],[-3.01,1.65,6.38,.11,2.68,-3.85],ease(t,18.7,19.95));
    const k=t-IMPACT,shake=k>=0?.22*Math.exp(-5*k):0;
    eye.x+=shake*Math.sin(94*k);eye.y+=shake*Math.cos(78*k);
  } else {
    const u=ease(t,20.65,23.98);
    eye.set(hx-2.8*(1-u),2.25+1.2*u,hz+4.1+1.8*u);
    look.set(hx+.67*(1-u),1.35+.55*u,hz-2-u*4.9);
  }
  camera.position.copy(eye); camera.lookAt(look);
  hero.update({
    pos:new V(hx,hy,hz), yaw:Math.PI-(Math.PI/2)*ease(t,5.45,7.66)*(1-ease(t,19.82,20.52)),
    visualRoll:Math.sin(dodge*Math.PI)*.4,gravDir:-1,camPos:eye,
    mode:t<7.86?"walk":t<9.65?"reach":t<11.92?"carry":t<18.53?"shock":t<20.31?"crouch":"trailRun",
    phase:approach*7.2+1.4*sprint+.105*sprint*sprint,expr:t<11.91?"focus":"hurt",squash:.14*Math.sin(dodge*Math.PI),
    timeSec:t,grounded:hy<.02 || stepUp>.98,surfaceY:stepUp*.84,hitFlash:0,
  });
  const held = new V(hx+.42,hy+(t>18.6&&t<20.31?.74:1.06)+.05*Math.sin(t*10),hz+.18);
  diamond.position.set(0,2.56+.09*Math.sin(t*2),-3.5).lerp(new V(-.72,1.89,-3.23),reach).lerp(held,snatch);
  diamond.scale.setScalar(.95-.51*reach);
  diamond.rotation.y=t*2.9;
  world.update(t,t>=9.5,ease(t,12.7,14));
}

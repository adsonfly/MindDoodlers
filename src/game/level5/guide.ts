import { goalFor, pads, roads, targets, type Goal, type Progress } from "./gateLogic";

type Position = {x:number;z:number};
type Point = readonly [number,number];
type Destination = Exclude<Goal,"clue"> | "refuge" | "takeoff";
export const steps = 10;
export interface Guidance {
  step:number;
  destination:Destination;
  title:string;
  hint:string|null;
  target:Point;
  path:Point[];
  distance:number;
  jump:boolean;
  ready:boolean;
}

const titles:Record<Destination,string> = {
  mirror:"Turn the sun mirror", blue:"Reach the blue flower", refuge:"Cross the shadow bridge",
  prism:"Turn the second mirror", takeoff:"Jump the gap", gold:"Use the gold flower",
  ladder:"Lower the rescue ladder", west:"Turn the left wheel", east:"Turn the right wheel",
  ride:"Board the cable lift",
};
const [approach,landing]=roads[1];
const takeoff:Point=[landing.x,approach.back+1.7];
const refuge:Point=[pads[1].x,pads[1].front-2];
const points={...targets,refuge,takeoff};
const numbers: Record<Destination,number>={
  mirror:1,blue:2,refuge:3,prism:4,takeoff:5,gold:6,ladder:7,west:8,east:8,ride:10,
};

// The destination and the next safe piece of ground are not always the same.
// Every leg ends on a solid tile. Never lay a trail across the jump itself.
export function guideFor(s:Progress,p:Position,action:Goal|null):Guidance|null {
  if(s.stage==="complete")return null;
  let dest:Destination=goalFor(s);
  const path:Point[]=[];
  if (s.stage==="cross") {
    dest="refuge";
    if(p.z>pads[0].back+.9)path.push([0,pads[0].back+.5]);
  } else if (s.stage==="bend" && p.z>landing.front) {
    dest="takeoff";
    if (p.z>approach.front+1 || (p.z>approach.front && p.x<-.05))
      path.push([landing.x,approach.front+.46]);
  } else if (s.stage==="bend" && p.z>landing.back+.4) {
    path.push([landing.x,landing.back+.17]);
  } else if(s.stage==="winch"){
    if(action==="east" || action==="west")dest=action;
    // Leave space around the ladder drum and the two winch housings.
    if(p.z>-38.45 && p.x<-4.55)path.push([-3.82,-37.55]);
    if(p.z>-40 && p.x<-3.55)path.push([-3.82,-40.48]);
    if(p.z>-44 && Math.abs(p.x-points[dest][0])>1.4)
      path.push([points[dest][0],-43.7]);
    else if(p.z<=-44 && Math.abs(p.x-points[dest][0])>5){
      if(Math.abs(p.x)>5.15)path.push([Math.sign(p.x)*4.86,-43.35]);
      path.push([points[dest][0],-43.58]);
    }
  } else if(s.stage==="lift" && Math.abs(p.x)>3.5) {
    path.push([Math.sign(p.x)*3.38,-44.14]);
  }
  const target=points[dest];
  const step=numbers[dest]+(s.stage==="winch" && s.rails!==0?1:0);
  const ready=action===dest;
  const aligned=Math.abs(p.x-landing.x)<landing.width/2-.32;
  const jump=dest==="takeoff" && aligned && p.z<=approach.back+2.64 && p.z>=approach.back-.22;
  let title=titles[dest],hint:string|null=null;
  if(dest==="mirror" && !ready)hint="Follow the gold arrows";
  if(dest==="prism")title+=s.turns?"  1/2":"  0/2";
  if(dest==="takeoff"){
    if(jump)hint="Jump now!";
    else if(!aligned)hint="Line up with the arrows";
    else if(p.z>approach.back)hint="Jump at the gold line";
  }
  if(dest==="refuge")hint="Stay between the gold edges";
  let distance=0,x=p.x,z=p.z;
  path.push(target);
  for(const [tx,tz] of path){distance+=Math.hypot(tx-x,tz-z);x=tx;z=tz;}
  return {step,destination:dest,title,hint,target,path,distance:Math.ceil(distance),jump,ready};
}

export function pinPosition(x:number,y:number,behind:boolean,side:number,inverted:boolean){
  // Coordinates in normalized screen space. Keep the side arrows clear of both thumbs.
  const off=behind || Math.abs(x)>.89;
  if(off) {
    const left=behind?side<0:x<0;
    return {x:left?6:94,y:45,facing:left?"left":"right"};
  }
  const px=50+x*50;
  let py=50-y*50+(inverted?6.8:-6.8);
  // Leave space around Doodle, the objective panel and the controls.
  if(Math.abs(px-50)<6.2)py=inverted?Math.max(py,71):Math.min(py,31);
  const top=px<36?25:13;
  return {x:px,y:Math.min(px<24||px>76?57:77,Math.max(top,py)),facing:inverted?"up":"down"};
}

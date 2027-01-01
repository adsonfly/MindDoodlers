import * as T from "three";
import { ease,pi,V } from "../level5/art";
import { platformPose } from "../heroMotion";
import { vaultView } from "../level7/cinema";
import { arena,birdLane,lengths,type Film } from "./route";
import type { BelowRun } from "./run";
import type { BodyMode } from "../../engine/toon";

type Pt=[number,number,number];
type Dialogue=[number,number,string,string];
const dialogue:Record<Film,Dialogue[]>={
  awakening:[
    [.12,3.8,"Unknown voice","Thank you, Doodle. You’ve finally awakened it."],
    [4.05,7.24,"Doodle","Raven… what did we just wake up?"],
    [7.3,11.5,"Storm Raven","Impossible. This kingdom was sealed centuries ago."],
    [12.1,14.7,"Storm Raven","Doodle! Hold on!"],
    [21,25.5,"Storm Raven","Steer us through the gold rings!"],
  ],
  arrival:[[1,5,"Doodle","The windows are lit. Where is everybody?"],
    [5.1,9,"Storm Raven","Trapped in those crystals. Go on. Touch one."],
    [9.3,13.8,"Storm Raven","Their memories will teach you to move as a shadow."]],
  search:[[.3,4.4,"Storm Raven","The Eye is looking for a heartbeat. Hide behind stone or Shift."],
    [4.65,9.6,"Doodle","I’ll follow your shadow across the light and silence the beacons."]],
  inversion:[[.1,4.5,"Doodle","The road continues on the ceiling."],
    [4.7,9.6,"Storm Raven","Flip gravity. Where the walls glow violet, climb them in shadow."]],
  confession:[[.8,4.1,"The Thief","You repaired the windmill?"],
    [4.2,7.45,"Doodle","We saved an entire kingdom!"],
    [7.63,11.22,"The Thief","And you unlocked the prison beneath it."],
    [11.5,15.45,"The Thief","The Sacred Diamond was the seal. I took it to stop the wind."],
    [15.6,19.6,"Doodle","Your sketch at the Gate… you were trying to warn us."],
    [19.8,24.5,"The Thief","Someone wanted that Eye awake. Someone who knew you’d save the islands."],
    [24.8,29.62,"The Thief","Use the memories in order. The lock leads to the Warden."]],
  pursuit:[[.4,4,"Eclipse Warden","The sky chose its freedom. Now I take yours."],
    [5.2,8.5,"Doodle","That’s the eye from the vault!"],
    [9.1,13.6,"Storm Raven","Run! Jump the waves and Shift through the bars."]],
  blackout:[[.45,4,"Doodle","I can’t see his hands!"],
    [4.4,10.4,"Storm Raven","Stand in the gold circle. Call my lightning, then strike his hand!"]],
  fracture:[[.3,4,"Eclipse Warden","Even gravity bows to me."],
    [4.3,8.4,"Storm Raven","Follow the rings. Flip between floor and ceiling."],
    [8.6,12.7,"Doodle","Light his hands. I’ll strike from the shadows."]],
  reflection:[[.14,2.94,"Doodle & Raven","Together!"],
    [4.4,8.4,"Storm Raven","Listen. The city is waking up."],
    [9.5,13.6,"Doodle","Wait… that throne. Somebody’s still here."],
    [16.8,20,"Doodle","Who are you?"],
    [21,26.25,"Shadow Doodle","I’m the part of you they left behind."]],
};
const vec=(...args:Pt)=>new V(...args);
export function directBelow(r:BelowRun,cam:T.PerspectiveCamera){
  const {p,movie,f,t,stage}=r;
  const entry=movie==="awakening"&&f<14.1;
  const ending=movie==="reflection"||stage==="complete";
  const hero=p.pos.clone(),bird=hero.clone().add(vec(r.x>2?-2.55:2.55,3+.31*Math.sin(t*3),-1.36));
  const pose=platformPose(p,Math.abs(p.vel.y)>7);
  let mode:BodyMode=pose.mode,phase=pose.phase,tilt=pose.tilt,yaw=p.yaw,turn=pi,scale=.44,fold=0;
  let title=0,flash=0,fade=0,actors=true;
  const npc=vec(0,0,-18);
  const line=movie?dialogue[movie].find(([a,b])=>f>=a&&f<=b):null;
  const pulse=(at:number,w=.36)=>1-ease(Math.abs(f-at),0,w);
  const shot=(eye:T.Vector3,aim:T.Vector3,lens=49,roll=0)=>{
    cam.position.copy(eye);cam.lookAt(aim);cam.rotateZ(roll);
    cam.fov=lens+(cam.aspect<1.52?7:0);cam.updateProjectionMatrix();cam.updateMatrixWorld();
  };
  const pan=(a:number,b:number,eye:Pt,to:Pt,aim:Pt,lens=49,roll=0)=>{
    shot(vec(...eye).lerp(vec(...to),ease(f,a,b)),vec(...aim),lens,roll);
  };
  if(movie){
    mode="stand";phase=0;tilt=0;
    fade=Math.max(1-ease(f,0,.43),ease(f,lengths[movie]-.52,lengths[movie]));
  }
  if(entry){
    // Same camera pose, vault mesh, open lids and lighting as the last Level 7 frame.
    const u=ease(f,2.8,6.4),fall=Math.max(0,f-11.25);
    actors=f>=3.1;mode=fall?"shock":"stand";
    hero.set(-.98,-4.1-fall*fall*3.5,6.36);
    bird.set(1.63,-2.83+ease(f,8,11.7)*1.63-fall*fall*1.85,6.26);
    turn=-2.19;fold=1-ease(f,8,10);scale=.83;
    const shake=(pulse(9,1.5)+pulse(11.41,1.8))*.064*Math.sin(38*f);
    if(f<6.4)shot(vec(...vaultView(27)).lerp(vec(-3.8,-2.17,10.55),u),vec(0,.14,0).lerp(vec(-.36,-2.17,4.8),u),44+u*17);
    else if(f<9.7)pan(6.4,9.7,[-.42,-2.98,2.73],[-.21,-2.31,2.8],[.3,-2.76,6.42],51,shake);
    else shot(vec(4,2.3,11.8),vec(0,-4.17-fall*fall*2.9,6.7),62,shake);
    flash=.45*pulse(11.16)+pulse(14.1,.38);
  }else if(movie==="awakening"){
    const q=ease(f,14.1,20.6),angle=pi*(1-q),d=6+4*q;
    hero.set(0,2*(1-q),0);mode="trailGlide";phase=t*.81;scale=.61;
    bird.set(1.63*(1-q),hero.y+2.45+1.9*(1-q),-1+q);
    shot(vec(Math.sin(angle)*d,hero.y+1.5+q*2.2,Math.cos(angle)*d),hero.clone().add(vec(0,1,-1.3*q)),53+q*9,.28*Math.sin(angle));
    title=ease(f,16,17.1)*(1-ease(f,19.5,21));flash=pulse(14.1,.38);
  }else if(movie==="arrival"){
    const q=1-ease(f,0,3.35);
    hero.y=q*7;bird.set(2.32*(1-q),2.5+q*7,-1);mode=q?"trailGlide":"stand";
    if(f<6)pan(0,6,[-8,8,10],[2,2.1,6],[1,2,0],55);
    else pan(6,14,[-1,1.2,-10],[-6.5,2.53,-11.4],[-6,1.35,-15],45);
  }else if(movie==="search"){
    pan(0,10,[0,7,-12],[6,3,6],[0,6,-21],54,.065*Math.sin(f));
  }else if(movie==="inversion"){
    pan(0,10,[0,4,5],[4,4,-9],[4,5,-19],62,pi*Math.sin(f*pi/10));
  }else if(movie==="confession"){
    hero.set(-1,0,-1);npc.set(1.2,0,-3.72+2.2*ease(f,0,4));bird.set(-4.3,1.22,-1.5);
    yaw=1.28;turn=1.26;fold=1;scale=.78;
    if(f<4.2)pan(0,4.2,[-1,2.11,3],[.38,1.15,1.05],[1.2,1,-1.82],43);
    else if(f<7.55||f>15.5&&f<19.8)pan(4,7.6,[1.05,1.5,2],[.68,1.34,1.1],[-1.17,1.14,-1.54],48);
    else if(f<11.5||f>19.75&&f<24.8)pan(7.6,11.5,[-1.7,1.4,1.44],[-.58,1.18,.82],[1.2,1.2,-1.52],39);
    else pan(11.5,29,[2.6,3.3,4.6],[.16,2.8,4.88],[0,1.32,-1.73],49);
  }else if(movie==="pursuit"){
    mode="shock";flash=.56*pulse(5.16,.6);
    if(f<9)pan(0,9,[3,.96,.6],[-1.4,4.42,1.6],[0,5,-14],58,.04*Math.sin(7*f));
    else {yaw=0;turn=0;pan(9,14,[0,1.33,3.5],[2.6,2.7,7],[0,2.8,-5],59);}
  }else if(movie==="blackout"||movie==="fracture"){
    flash=.64*pulse(movie==="fracture"?4:6,.67);
    bird.set(-3,4,-10);scale=.69;
    if(f<4)pan(0,4,[0,5.4,-5],[3.25,4.3,-6],[0,5.6,-17],53);
    else pan(4,12,[-3.6,5.7,-4],[0,4,7],[0,4,-14],64,movie==="fracture"?.23*Math.sin(pi*f):0);
  }else if(ending){
    const u=stage==="complete"?27:f;
    hero.set(-1.13,0,-7);bird.set(-3.21,1.24,-8);scale=.81;fold=1;
    npc.set(0,1.55+.25*ease(u,16,19),-14.44+1.3*ease(u,16,19));
    if(u<6.5){mode="sealCast";phase=t*.9;pan(0,6.5,[-2,1.31,-2],[3,4,2],[0,4,-17],57);flash=pulse(2.87,1.07);}
    else if(u<14)pan(6.5,14,[5.62,6.43,-.4],[-1.35,2.13,-3.5],[0,3,-14],51);
    else if(u<17||u>=20)pan(17.1,26,[1.4,3.33,-9.28],[.05,3.05,-11.19],[0,3,-13.13],42);
    else pan(17,20,[-2.4,1.72,-10.4],[-1.38,1.26,-9.28],[-1.14,1.1,-7],44);
    fade=ease(u,25.1,27.16);
    title=stage==="complete"?0:ease(u,27.12,28.25)*(1-ease(u,30.84,31.92));
  }else if(stage==="fall"){
    mode="trailGlide";phase=t*.82;scale=.59;
    bird.set(r.x,2.48,-r.s-.12);
    shot(vec(.66*r.x,2.75,10-r.s),vec(.82*r.x,1,-r.s-6),61,-p.vel.x*.009);
  }else if(arena(stage)){
    bird.set((r.axis<0?1:-1)*(4.7+.65*Math.cos(t*.85)),3.52+.54*Math.sin(2*t),-11.7);scale=.47;
    if(r.cast){mode="sealCast";phase=t*2;}
    shot(vec(r.x*.58,4.32,10.82-r.s),vec(r.x*.41,3.84,-r.s-6),58,.026*Math.sin(t*31)*r.impact);
  }else if(stage==="hunt"){
    shot(vec(r.x*.67,4.13,8.53-r.s),vec(r.x*.7,1.1,-r.s-6),58,-p.vel.x*.006);
  }else{
    const flip=stage==="maze",high=stage==="thief";
    if(r.cast)mode="reach";
    if(flip)bird.y=4;
    if(stage==="watch")bird.set(birdLane(r.s),3.75+.1*Math.sin(t*3),-r.s-.68);
    const arm=high?8.32:7.5;
    shot(vec(T.MathUtils.clamp(hero.x+arm*Math.sin(r.yaw),-8.86,8.86),
      (flip?4:high?7.86:4.94+hero.y*.45)+r.pitch*4,hero.z+arm*Math.cos(r.yaw)),
      vec(hero.x-Math.sin(r.yaw)*3,flip?1.72+hero.y*.55:stage==="watch"?2.15:1.11+hero.y*.4,hero.z-3.18),flip?62:58);
  }
  return {hero,bird,npc,mode,phase,tilt,yaw,turn,scale,fold,title,flash,fade,actors,entry,ending,
    speaker:line?.[2]??"",subtitle:line?.[3]??""};
}

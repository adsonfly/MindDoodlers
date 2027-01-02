import * as T from "three";
import {ease,pi,V} from "../level5/art";
import {platformPose} from "../heroMotion";
import {vaultView} from "../level7/cinema";
import {cityFloor,graves,lengths,type Film} from "./route";
import type {SunRun} from "./run";

type Pt=[number,number,number];
const lines:Record<Film,[number,number,string,string][]>={
  awakening:[
    [1.6,5,"Doodle","Raven… that eye is looking straight at us."],
    [5.3,8.1,"Storm Raven","The Wind Core was a lock. We opened it."],
    [9.1,12.46,"Storm Raven","Doodle! Take my claws!"],
    [14.3,17.9,"Doodle","Is that… Earth? Where did the city come from?"],
    [18.3,22.8,"Storm Raven","The Sun Kingdom. It vanished a thousand years ago."],
    [26.4,30.5,"Doodle","The markets are full. Where are the people?"],
  ],
  inscription:[[.4,4.5,"Storm Raven","The mirrors lit the west temple. I can read the tablet now."],
    [5,9.6,"Doodle","Three seals. The story must tell us which one to touch first."]],
  confession:[[.3,4.5,"Doodle","That’s the mark the thief drew at the Forbidden Gate."],
    [4.9,9.4,"Storm Raven","He stole the Diamond to keep the Eye asleep. We put it back."],
    [9.7,14.5,"Doodle","Look at the names on the graves. It’s everyone in the city."]],
  rising:[[.45,3.12,"Doodle","Raven? The wind just stopped."],[7,10.35,"Storm Raven","Those are the missing people. The curse is making them fight us!"],
    [12.4,15.48,"Storm Raven","Doodle! Get behind me!"],[18.42,20.8,"Doodle","We’ll break that curse. Together."]],
  pharaoh:[[1,4.65,"Immortal Pharaoh","Another face behind those same eyes."],
    [5.1,8.5,"Doodle","What did you do to your people?"],
    [9.1,13.5,"Immortal Pharaoh","You gave the order. I obeyed."]],
  tempest:[[.4,4.25,"Storm Raven","Stay close. His jewel is hidden in the storm."],
    [4.6,8.7,"Doodle","Light it up for me. I’ll do the rest."]],
  fracture:[[.55,4.35,"Immortal Pharaoh","My heart holds the last name. You cannot have it."],
    [5.1,10.4,"Storm Raven","Break the jewel with Thunder Eclipse. It’ll set them all free."]],
  reflection:[[.4,2.58,"Doodle & Raven","Together!"],[5.8,9.06,"Doodle","Raven! They’re alive!"],
    [9.5,13.67,"Immortal Pharaoh","You believe you have defeated the darkness?"],
    [14,16.51,"Doodle","Who cursed you?"],[16.88,20.65,"Immortal Pharaoh","Someone who looks exactly like you."],
    [23.4,25.75,"Storm Raven","Doodle… don’t go any closer."],[26.6,30.3,"Shadow Doodle","Finally… we meet."]],
};
const vec=(...args:Pt)=>new V(...args);
export function directSun(r:SunRun,cam:T.PerspectiveCamera){
  const {p,movie,f,t,fight:b,stage}=r;
  const entry=movie==="awakening"&&f<13;
  const ending=stage==="complete",duel=r.battling;
  const hero=p.pos.clone(),bird=hero.clone().add(vec(2.37,2.94+.23*Math.sin(t*3),-1.52));
  let {mode,phase,tilt}=platformPose(p,false);
  let yaw=p.yaw,turn=pi,fold=0,scale=.44,actors=true,title=0,flash=0,fade=0;
  let dark=duel?1:0;
  const line=movie?lines[movie].find(([a,b])=>f>=a&&f<=b):null;
  const pulse=(at:number,w=.43)=>1-ease(Math.abs(f-at),0,w);
  const shot=(eye:T.Vector3,aim:T.Vector3,lens=49,roll=0)=>{
    cam.position.copy(eye);cam.lookAt(aim);cam.rotateZ(roll);
    cam.fov=lens+(cam.aspect<1.52?7:0);cam.updateProjectionMatrix();cam.updateMatrixWorld();
  };
  const pan=(a:number,b:number,eye:Pt,to:Pt,aim:Pt,lens=49,roll=0)=>
    shot(vec(...eye).lerp(vec(...to),ease(f,a,b)),vec(...aim),lens,roll);
  if(movie){
    mode="stand";phase=0;tilt=0;
    if(movie!=="awakening")fade=Math.max(1-ease(f,0,.38),ease(f,lengths[movie]-.46,lengths[movie]));
  }
  if(entry){
    const u=ease(f,2.6,6.1),lift=ease(f,10.6,13),drop=ease(f,9.15,10.7);
    actors=f>=2.88;mode=lift?"trailGlide":drop?"shock":"stand";
    hero.set(-.92,-4.1-drop*1.26+lift*10,6.36);
    bird.set(1.71-2.63*drop,hero.y+1.26+drop*.85,6.26);
    turn=-2.19+drop*2.28;fold=1-ease(f,7,9);scale=.86;
    const shake=.058*pulse(9,2.32)*Math.sin(38*f);
    if(f<6.1)shot(vec(...vaultView(27)).lerp(vec(-3.8,-2.17,10.55),u),vec(0,.14,0).lerp(vec(-.36,-2.17,4.8),u),44+u*17);
    else if(f<9.36)pan(6.1,9.36,[-.42,-2.98,2.73],[-.21,-2.31,2.8],[.3,-2.76,6.42],51,shake);
    else shot(vec(3,-1+lift*2,11.8),hero.clone().add(vec(0,1.36,0)),63,shake);
    flash=.61*pulse(7.6)+pulse(13,.65);
  }else if(movie==="awakening"){
    const u=ease(f,13,28.3),turning=ease(f,13,19.5),arc=pi*(1-turning),zoom=ease(f,23,30.98);
    mode=f<28.3?"trailGlide":"stand";phase=t*.81;scale=.85-.41*zoom;
    hero.set(5*Math.sin(pi*u),43*(1-u),51+23*(1-u));
    bird.copy(hero).add(vec(2.37*zoom,2.14+.8*zoom,-1.52*zoom));
    const d=6+12*Math.sin(turning*pi*.5)-12*zoom;
    shot(hero.clone().add(vec(Math.sin(arc)*d,2.7+5*Math.sin(u*pi)+.54*zoom,Math.cos(arc)*d)),
      hero.clone().add(vec(0,1.21-8*Math.sin(u*pi),-10*turning+8.6*zoom)),54+8*Math.sin(u*pi),.21*Math.sin(arc));
    flash=pulse(13,.65);title=ease(f,22.76,23.75)*(1-ease(f,25.65,26.42));
  }else if(movie==="inscription"){
    hero.set(-28,0,5);bird.set(-24,4,-4);turn=-.91;
    if(f<4.9)pan(0,4.9,[-16,11,7],[-24,5,1],[-28,3.4,-10]);
    else pan(4.9,10,[-38,2,1],[-26,3,3],[-28,1,-2],56);
  }else if(movie==="confession"){
    hero.set(27,0,-3);bird.set(29,2.3,-4);turn=-1.27;
    if(f<5)pan(0,5,[28,3,-2],[26,4,-5],[27,4,-9]);
    else if(f<9.6)pan(5,9.6,[25,2,-6],[26,1,-7],[28,1.4,-3]);
    else pan(9.6,15,[10,15,-18],[3,7,-25],[0,2,-43],52);
  }else if(movie==="rising"){
    dark=ease(f,0,5.3);const [x,z]=graves[0];
    hero.set(0,0,-25);bird.set(2.4-2.4*ease(f,12,15),2+2*Math.sin(ease(f,12,17)*pi),-26-3*ease(f,12,16));
    scale=.73;turn=pi;
    if(f<3)pan(0,3,[-1,1,-22],[1,1.1,-23],[5,6.2,-37],63);
    else if(f<7)pan(3,7,[x+1.6,.51,z+3.34],[x+2.1,1.42,z+4.4],[x+.65,1,z+.49],44,.04);
    else if(f<12)pan(7,12,[8,1.5,-34],[3,6,-37],[15,1.18,-39],60,-.05);
    else if(f<17.5)pan(12,17.5,[3,1,-32],[-2,1.1,-33],[0,1.88,-27],62);
    else pan(17.5,21,[7,4,-18],[0,7,-17],[0,1,-32],60);
    flash=pulse(17.58,.69);
  }else if(movie==="pharaoh"||movie==="tempest"||movie==="fracture"){
    const king=b.king!,y=king.size*1.52;
    if(movie==="pharaoh"&&f<6)pan(0,6,[-5,2,-42],[2,10,-45],[0,9.8,-51],52,.035);
    else if(movie==="tempest")pan(0,9,[13,4,-31],[-9,4,-34],[0,y,-43],62,-.04);
    else if(movie==="fracture")pan(0,11,[2,3,-33],[0,8,-27],[0,y,-43],54);
    else pan(6,14,[8,3,-33],[-3,2,-21],[0,3.8,-44],56);
    flash=pulse(movie==="fracture"?1:4)*.64;
  }else if(ending){
    actors=!!movie&&f<22;dark=movie?1-ease(f,1,6):0;flash=movie?pulse(1.22,.95):0;
    hero.set(0,0,-36);bird.set(2.24,2.45,-36.4);
    if(!movie||f>=25){
      const u=movie?ease(f,25,30):1;
      shot(vec(1.48-u*1.48,4,-49-u*6.6),vec(0,3.36,-58.43),48-u*9);
      if(movie){fade=ease(f,30,31.13);title=ease(f,31.12,31.96);}
    }else if(f<5.5)pan(0,5.5,[-6,2,-29],[1,6,-32],[0,3,-43],57);
    else if(f<10)pan(5.5,10,[9,1,-38],[11,3,-31],[19,1,-34],55);
    else if(f<17)pan(10,17,[0,2,-42],[-3,1,-40],[1,1.34,-36],41);
    else pan(17,25,[6,3,-41],[0,4,-51],[0,4,-58],53);
  }else{
    const v=r.yaw,forward=vec(-Math.sin(v),0,-Math.cos(v)),right=vec(Math.cos(v),0,-Math.sin(v));
    const c=r.clue;
    bird.copy(hero).addScaledVector(right,2.45).addScaledVector(forward,1.8);
    bird.y+=2.94+.17*Math.sin(t*3.4);turn=v+pi;
    if(r.scout&&c){
      const target=vec(c[0],4.55,c[1]);
      bird.lerp(target,ease(r.scout,0,1)*ease(6-r.scout,0,1.7));
      turn=Math.atan2(c[0]-r.x,c[1]-r.z);
    }
    if(b.carried&&b.air)bird.lerp(vec(b.carried.x,3+b.carried.size*2,b.carried.z),Math.sin(pi*b.air/.86));
    if(b.guard&&!b.air&&!b.thunder){bird.set(r.x,3.3,r.z-1);scale=.69;}
    if(r.cast||b.attack||b.charge||b.thunder){mode="sealCast";phase=t*2;}
    if(b.roll){mode="trailSlide";phase=1-b.roll/.52;}
    const aim=hero.clone().addScaledVector(forward,duel?1.32:1.48);aim.y=duel?(b.king?2.1:1.15):hero.y+1.1;
    const eye=hero.clone().addScaledVector(forward,duel?-8.2:-6);
    eye.y=duel?6.4+r.pitch*6:hero.y+3.24+r.pitch*5;
    if(!duel){
      // Retract the boom when a nearby facade would hide Doodle.
      const origin=hero.clone().add(vec(0,1.32,0)),ray=eye.clone().sub(origin);
      for(let k=1;k<=18;k++){
        const at=origin.clone().addScaledVector(ray,k/18);
        if(cityFloor.some(o=>at.x>o.minX-.18&&at.x<o.maxX+.18&&at.z>o.minZ-.18&&at.z<o.maxZ+.18&&at.y<o.maxY+.25)){
          eye.copy(origin).addScaledVector(ray,Math.max(.23,(k-1)/18));eye.y+=.52;break;
        }
      }
    }
    if(b.thunder){
      const u=1-b.thunder/2.45,spin=Math.sin(pi*u);
      const theta=v+spin*1.13;
      eye.set(r.x+Math.sin(theta)*10,6+spin*3,r.z+Math.cos(theta)*10);
      hero.y+=3*Math.sin(pi*ease(u,0,.72));bird.set(r.x+.5,4+spin*4.2,r.z);scale=.68;
      aim.set(r.x,1+spin*3,r.z);
    }
    const impact=Math.max(r.hurt,b.blink,b.slam*.48);
    eye.x+=Math.sin(t*87)*impact*.32;eye.y+=Math.sin(t*76)*impact*.27;
    shot(eye,aim,duel?61:54);
    flash=Math.max(b.blink,b.storm*.31,r.hurt*.45);
  }
  return {hero,bird,mode,phase,tilt,yaw,turn,scale,fold,actors,entry,ending,dark,flash,fade,title,
    speaker:line?.[2]??"",subtitle:line?.[3]??""};
}

import * as T from "three";
import { randomStream } from "../level4/trailArt";
import { cascade, trailSky } from "../level4/trailLight";
import { batch, GateArt, group, pi, V } from "./art";

// Distant islands share the same painted horizon as the mountain chase.
export function valley(root:T.Group,a:GateArt){
  const rand=randomStream(798);
  const sky=trailSky();
  root.add(sky.mesh);
  const landscape=group(root),clock={value:0},water=cascade(clock);
  const grove=(p:T.Group,x:number,y:number,z:number,size:number,tint:T.Material)=>{
    const branch=group(p,x,y,z);
    branch.scale.setScalar(size);
    branch.rotation.y=rand()*pi;
    a.mesh(branch,a.base,a.wood,0,1.6,0,.37,3.5,.37,true).rotation.z=-.16;
    for(let i=0;i<5;i++){
      const ang=i*2.4,reach=i===0?0:1.52;
      const tip=new V(Math.cos(ang)*reach,4.9-i*.38,Math.sin(ang)*reach);
      a.stem(branch,a.wood,new V(.16,1.1,0),tip,.16,a.base);
      for(let j=0;j<3;j++){
        const crown=a.mesh(branch,a.sheet,tint,tip.x,tip.y,tip.z,4.5,3.3,1);
        crown.rotation.set(.33,j*pi/3,.15*Math.sin(ang),"YXZ");
      }
    }
    a.pool(p,x,y,z,3.6*size);
  };
  function island(p:T.Group,x:number,y:number,z:number,r:number){
    a.mesh(p,a.rock,a.rockMat,x,y-r*1.18,z,r,r*1.52,r).rotation.z=.17;
    a.mesh(p,a.base,a.grass,x,y-.47,z,r*.97,1,r*.95);
    for(let j=0;j<5;j++){
      const ang=j*pi*.4;
      a.mesh(p,a.rock,a.rockMat,x+r*.67*Math.sin(ang),y-r*.91,z+r*.67*Math.cos(ang),
        r*.41,r*(.67+rand()*.54),r*.35).rotation.x=.15;
    }
  }
  for(const side of [-1,1]){
    for(let i=0;i<9;i++){
      const x=side*(19+rand()*18+(side<0 && i>=4 && i<=6?15:0)),z=22-i*12,y=-5+rand()*14,r=4+rand()*6;
      island(landscape,x,y,z,r);
      grove(landscape,x,y,z,.8+rand()*1.3,[a.pink,a.emerald,a.yellow][i%3]);
      if(i%2===0){
        const falls=a.mesh(landscape,a.sheet,water,x-side*r*.68,y-12,z+r*.64,3.5,24,1);
        falls.rotation.y=-side*.58;
      }
    }
    for(let j=0;j<11;j++){
      const x=side*(7+rand()*31),z=24-j*10;
      a.mesh(landscape,a.sheet,a.mist,x,-10+rand()*4,z,32,12,1).rotation.x=-.76;
    }
  }
  // Stone courts separated by a true open drop. Garden beds soften the edges.
  function garden(p:T.Group,z:number,depth:number,width:number){
    a.block(p,a.rockMat,0,-6.36,z,width-.4,11.6,depth-.3);
    // Strata protruding from the cliff face break up the flat wall.
    for(let j=-3;j<=3;j++){
      const x=j*width/7.7;
      a.mesh(p,a.rock,a.rockMat,x,-8.37-.75*Math.sin(j*5),z+(z>0?-1:1)*(depth/2-.84),
        2,4.6,1.56).rotation.z=Math.sin(j*4)*.25;
    }
    a.block(p,a.jade,0,-.69,z,width+.05,.55,depth+.06);
    a.block(p,a.gold,0,-.46,z,width+.17,.085,depth+.11);
    a.block(p,a.stone,0,-.21,z,width,.42,depth);
    a.mesh(p,a.sheet,a.path,0,.013,z,width-.23,depth-.15,1).rotation.x=-pi/2;
    for(const side of [-1,1])for(let i=0;i<5;i++)
      a.pool(p,side*(width*.42-1.35),0,z+depth*(i-2)*.192,4.6);
    for(const side of [-1,1]){
      for(const offset of [2.5,2.67]){
        a.block(p,offset===2.5?a.jade:a.gold,side*offset,.023,z,.1,.018,depth-.22);
      }
      const rim=side*(width/2-.8);
      if(side<0 && z<0){
        for(const [start,end] of [[-52.8,-40.6],[-37,-27.2]])
          a.block(p,a.grass,rim,.018,(start+end)/2,1.58,.06,end-start);
      }else a.block(p,a.grass,rim,.018,z,1.58,.06,depth-.34);
      for(let i=0;i<4;i++){
        const nz=z-depth*.43+depth*.28*i;
        // Leave the west wall clear for the stranded child and ladder.
        if(side<0 && z<0 && i>=1)continue;
        const tx=rim+side*1.28;
        a.mesh(p,a.rock,a.rockMat,tx,-2.4,nz,2.65,3.1,3.4);
        grove(p,tx,.16,nz,.85+rand()*.41,[a.emerald,a.pink,a.yellow,a.emerald][i]);
        a.lantern(p,rim-side*.94,0,nz);
      }
      for(let i=0;i<depth*3;i++){
        const nz=z+(rand()-.5)*(depth-.8),px=rim+(rand()-.5)*1.64;
        if(side<0 && z<0 && Math.abs(nz+38.8)<2.3)continue;
        a.mesh(p,a.sheet,i%3?a.flowers:a.bush,px,.36,nz,1.6,.9+rand()*.35,1).rotation.y=rand()*pi;
      }
    }
  }
  const near=group(root),far=group(root);
  garden(near,12,16,17);
  garden(far,-40,26,21);
  // A tall, distant viaduct and ribbons of falling water give the ravine depth.
  for(const side of [-1,1]){
    for(let i=0;i<6;i++){
      const x=side*(10+rand()*3+(side<0&&i>3?10:0)),z=2-6*i,y=rand()*5-4;
      a.mesh(landscape,a.rock,a.rockMat,x,y-8,z,4.65,10,4.9);
      a.mesh(landscape,a.base,a.grass,x,y,z,3.53,.66,3.55);
      if(i%2===0)grove(landscape,x,y,z,1.24,i===2?a.pink:a.emerald);
      if(i%2===1){
        a.mesh(landscape,a.sheet,water,x-side*3.05,y-9.2,z+1,3.3,19.4,1).rotation.y=-side*1.2;
      }
    }
  }
  batch(landscape);batch(near);batch(far);
  const wind=group(root,-12,16,-78);
  const blades=group(wind,0,5.9,1.85);
  island(wind,0,0,0,7.4);
  a.mesh(wind,a.base,a.stone,0,3.1,0,2.25,6.25,2.25);
  a.mesh(wind,a.spire,a.flag,0,7.66,0,2.42,3.55,2.42);
  a.mesh(wind,a.drum,a.jade,0,1,0,2.44,.54,2.44);
  for(let i=0;i<4;i++){
    const arm=group(blades);arm.rotation.z=i*pi/2;
    a.block(arm,a.wood,0,2.96,0,.22,6,.2);
    a.block(arm,a.stone,.48,3.9,0,.96,4.2,.13);
    for(const y of [2,3.33,4.66,5.8])a.block(arm,a.flag,.48,y,.08,1,.18,.08);
  }
  a.mesh(blades,a.gem,a.gold,0,0,.18,.78);
  batch(blades);
  const fortress=group(root,18,24,-96);
  island(fortress,0,0,0,9);
  for(let i=-3;i<=3;i++){
    const h=9-Math.abs(i)*1.9+(i%2===0?2:0);
    a.mesh(fortress,a.drum,a.dark,i*2.1,h/2,i%2*1.7,1.44,h,1.44);
    a.mesh(fortress,a.spire,a.jade,i*2.1,h+2,i%2*1.7,1.82,4.6,1.82);
    for(let j=0;j<2;j++)a.block(fortress,a.skyGold,i*2.1,h-1.6-j*2,i%2*1.7+1.44,.44,.83,.12);
  }
  for(let i=-3;i<=3;i++){
    a.mesh(fortress,a.drum,a.gold,i*2.1,.64,i%2*1.7,1.51,.12,1.51);
    a.block(fortress,a.gold,i*2.1,8.86-Math.abs(i)*1.9+(i%2===0?2:0),i%2*1.7,2.63,.19,2.63);
  }
  a.ring(fortress,a.gold,0,5,2.4,1.21);
  a.mesh(fortress,a.gem,a.cyan,0,5,2.4,.44,.91,.32);
  a.mesh(fortress,a.sheet,a.ice,0,5,2.6,6.8,6.8,1);
  batch(fortress);
  const cloud=group(root);
  for(let i=0;i<13;i++){
    a.mesh(cloud,a.sheet,a.mist,rand()*52-26,10+rand()*8,-71-rand()*12,28,12,1);
  }
  batch(cloud);
  const sparkle=new T.InstancedMesh(a.sheet,a.glint,92);
  sparkle.frustumCulled=false;root.add(sparkle);
  const pose=new T.Object3D();
  return {wind,blades,fortress,update(t:number,cam:T.Camera,dusk:number,ascent:number){
    clock.value=t;
    sky.mesh.position.copy(cam.position);
    sky.select(0,4,.12+.84*dusk);
    near.visible=cam.position.z>-38;
    far.visible=cam.position.z<27;
    fortress.visible=ascent>.68;
    cloud.position.y=-ascent*9;
    for(let i=0;i<sparkle.count;i++){
      const k=(i*1.618+t*.122)%1;
      pose.position.set(Math.sin(7.21*i+t*.18)*9,k*8-1,(i*11.31)%71-54);
      pose.quaternion.copy(cam.quaternion);
      pose.scale.setScalar(Math.sin(pi*k)*(.17+.12*Math.sin(i+t*3)));
      pose.updateMatrix(); sparkle.setMatrixAt(i,pose.matrix);
    }
    sparkle.instanceMatrix.needsUpdate=true;
  }};
}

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
  const detail=randomStream(506);
  // A ledge has a broad upper lip and narrows into a suspended crag. Its
  // cliff UVs run from the grass line all the way down to the cloud layer.
  const cliff=new T.CylinderGeometry(1,.37,1,17,4);
  const pos=cliff.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),angle=Math.atan2(x,z);
    const k=(1+.1*Math.sin(angle*5)+.065*Math.sin(angle*9+y*2))*(1+.21*(.25-y*y));
    pos.setXYZ(i,x*k,y+(.5-y)*.088*Math.cos(4*angle),z*k);
  }
  cliff.computeVertexNormals();
  const lip=new T.CylinderGeometry(.96,1,.42,22);
  const cap=new T.CircleGeometry(1,22);
  const spill=new T.PlaneGeometry(1,1,10,12);
  for(let i=0;i<spill.attributes.position.count;i++){
    const attr=spill.attributes.position,x=attr.getX(i),f=.5-attr.getY(i);
    const edge=1.35*(1-Math.exp(-f*14))+.18*Math.cos(9*x);
    attr.setXYZ(i,x*(.73+.56*f),.5-f+.13*f*f*Math.sin(18*x),edge);
  }
  const waterfall=(x:number,y:number,z:number,yaw:number,w:number)=>{
    const fall=group(landscape,x,y,z);
    fall.rotation.y=yaw;
    a.mesh(fall,spill,water,0,-10,0,w,20,1);
    a.mesh(fall,a.sheet,a.mist,0,-6,2.4,w*2.4,5,1);
    a.mesh(fall,a.sheet,a.ice,0,-.12,.4,w*1.6,1.4,1);
    for(let j=0;j<14;j++){
      a.mesh(fall,a.leaf,a.ice,(detail()-.5)*w*.81,-detail()*.24,.14,.4,.16,.28);
    }
  };
  const ledge=(p:T.Group,x:number,y:number,z:number,r:number,h:number)=>{
    a.mesh(p,cliff,a.rockMat,x,y-h/2-.2,z,r,h,r);
    a.mesh(p,lip,a.turf,x,y-.21,z,r,1,r);
    a.mesh(p,cap,a.grass,x,y+.013,z,r*.956,r*.956,1).rotation.x=-pi/2;
    for(let n=0;n<8;n++){
      const ang=n*.785,rad=r*(.34+.38*detail());
      a.mesh(p,a.sheet,n%3?a.bush:a.flowers,x+rad*Math.sin(ang),y+.44,z+rad*Math.cos(ang),2,1.14,1).rotation.y=ang;
    }
    for(let j=0;j<13;j++){
      const ang=j*2*pi/13,c=Math.cos(ang),s=Math.sin(ang);
      const px=x+r*.89*s,pz=z+r*.89*c;
      const size=r*(.12+.12*detail());
      a.mesh(p,a.rock,a.rockMat,px,y-size*.72,pz,size,size*(.91+detail()),size*.88);
      a.mesh(p,a.sheet,j%3?a.bush:a.flowers,px,y+size*.34,pz,size*2.25,size*1.24,1).rotation.y=ang;
      const drop=r*(.46+detail()*.92);
      a.mesh(p,a.sheet,a.ivy,x+s*(r+.15),y+.19-drop*.5,z+c*(r+.15),r*.68,drop,1).rotation.y=ang;
    }
  };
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
    ledge(p,x,y,z,r,r*2.34);
    for(let j=0;j<5;j++){
      const ang=j*pi*.4;
      a.mesh(p,a.rock,a.rockMat,x+r*.65*Math.sin(ang),y-r*1.33,z+r*.65*Math.cos(ang),
        r*.36,r*(.74+rand()*.54),r*.34).rotation.x=.15;
    }
  }
  for(const side of [-1,1]){
    for(let i=0;i<9;i++){
      const x=side*(19+rand()*18+(side<0 && i>=4 && i<=6?15:0)),z=22-i*12,y=-5+rand()*14,r=4+rand()*6;
      island(landscape,x,y,z,r);
      grove(landscape,x,y,z,.8+rand()*1.3,[a.pink,a.emerald,a.yellow][i%3]);
      if(i%2===0){
        waterfall(x-side*r*.73,y,z+r*.7,-side*.82,3.5);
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
    a.mesh(p,a.sheet,a.mosaic,0,.021,z,5,depth-.12,1).rotation.x=-pi/2;
    a.mesh(p,a.sheet,a.shadows,0,.039,z,width-.12,depth-.2,1).rotation.x=-pi/2;
    const front=z+(z>0?-1:1)*(depth/2+.1);
    for(const side of [-1,1]){
      for(let j=1;j<=4;j++){
        const h=1.82+detail()*2.76;
        a.mesh(p,a.sheet,a.ivy,side*j*width*.109,-h/2-.11,front,3.48,h,1);
      }
      for(let j=0;j<7;j++){
        const nz=z+(j-3)*depth*.14;
        if(side<0&&Math.abs(nz+38.8)<2.45)continue;
        a.mesh(p,a.sheet,a.ivy,side*(width/2+.12),-1.62,nz,3.6,3.36,1).rotation.y=pi/2;
      }
    }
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
  // Shorter cliffs frame the near side of the ravine.
  for(const side of [-1,1]){
    for(let i=0;i<6;i++){
      const x=side*(10+rand()*3+(side<0&&i>3?10:0)),z=2-6*i,y=rand()*5-4;
      ledge(landscape,x,y,z,3.55,17);
      if(i%2===0)grove(landscape,x,y,z,1.24,i===2?a.pink:a.emerald);
      if(i%2===1){
        waterfall(x-side*3.45,y,z+1.06,-side*1.22,3.35);
      }
    }
  }
  for(let j=0;j<8;j++){
    const ray=a.mesh(landscape,a.sheet,a.rays,j%2?-5.8:5.8,5,11-j*7.4,3+detail()*3,19,1);
    ray.rotation.z=-.45;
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
  const petals=new T.InstancedMesh(new T.CircleGeometry(1,6),a.petal,60);
  petals.frustumCulled=false;root.add(petals);
  const pose=new T.Object3D();
  return {wind,blades,fortress,update(t:number,cam:T.Camera,dusk:number,ascent:number){
    clock.value=t;
    a.shadows.alphaMap!.offset.x=.012*Math.sin(t*.31);
    a.rays.opacity=.135+.031*Math.sin(t*.64);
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
    // Wind carries petals in from the gardens, away from the guidance trail.
    for(let j=0;j<petals.count;j++){
      const side=j%2?1:-1,phase=j*1.33+t*1.7;
      const fall=(j*.618+t*(.104+.021*Math.cos(j)))%1;
      pose.position.set(side*(7.9-4.67*fall+Math.sin(phase)*.52),6*(1-fall),16-j*1.47+Math.cos(phase));
      pose.rotation.set(phase,phase*.53,j+phase*.31);
      const size=.085*Math.sin(pi*fall);
      pose.scale.set(size,size*.55,1);pose.updateMatrix();petals.setMatrixAt(j,pose.matrix);
    }
    petals.instanceMatrix.needsUpdate=true;
  }};
}

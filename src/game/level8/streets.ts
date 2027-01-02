import * as T from "three";
import {batch,ease,group,pi,solid,V} from "../level5/art";
import {paint,randomStream} from "../level4/trailArt";
import {buildings,centre,code,dials,glyphs,graves,heights,idols,mirrors,order,palms,pillars,roof,secrets,stalls,steps,tablet} from "./route";
import {horizon,palace,SunArt} from "./palace";
import type {SunRun} from "./run";

function symbol(k:number){
  const tex=paint(256,256,c=>{
    c.fillStyle="#144558";c.fillRect(0,0,256,256);
    c.strokeStyle=c.fillStyle="#ffdf8e";c.lineWidth=9;c.strokeRect(6,6,244,244);
    c.font="bold 38px Georgia";c.textAlign="center";c.fillText(glyphs[k].toUpperCase(),128,220);
    c.translate(128,98);c.lineCap="round";
    const disk=(x:number,y:number,r:number)=>{c.beginPath();c.arc(x,y,r,0,2*pi);c.fill();};
    if(k===0){
      disk(0,0,43);for(let j=0;j<12;j++){c.rotate(pi/6);c.fillRect(-4,54,8,19);}
    }else if(k===1){
      c.rotate(-.61);for(let j=0;j<5;j++){c.beginPath();c.ellipse(0,-45+23*j,76-j*11,9,0,0,2*pi);c.fill();}
    }else if(k===2){
      c.beginPath();c.moveTo(-89,0);c.quadraticCurveTo(0,-98,89,0);c.quadraticCurveTo(0,98,-89,0);c.stroke();disk(0,0,26);
    }else{disk(0,0,62);c.fillStyle="#144558";disk(28,-26,56);}
  });
  return new T.MeshBasicMaterial({map:tex,side:T.DoubleSide});
}
// Projected ground shade is shared by all static casters on low-end devices.
function streetShade(){
  const texture=paint(1536,1536,(c)=>{
    c.translate(768,768);c.scale(12,12);
    c.fillStyle="#281934";c.shadowColor="#302349";c.shadowBlur=8;
    const shape=(x:number,z:number,w:number,d:number,h:number)=>{
      const dx=h*.68,dz=h*.45;
      c.beginPath();c.moveTo(x+w/2,z+d/2);c.lineTo(x-w/2,z+d/2);
      c.lineTo(x-w/2-dx,z+d/2-dz);c.lineTo(x-w/2-dx,z-d/2-dz);
      c.lineTo(x+w/2-dx,z-d/2-dz);c.lineTo(x+w/2,z-d/2);c.fill();
    };
    for(const [x,z,w,d,h] of [...buildings,roof])shape(x,z,w,d,h);
    for(const [x,z] of pillars)shape(x,z,2.1,2.1,7);
    for(const [x,z] of stalls)shape(x,z,5.4,3.5,3);
    for(const [x,z] of graves)shape(x,z,1.41,2.6,1.81);
    for(const s of [-1,1]){
      shape(10.4*s,46,2.15,15,7.46);shape(28*s,-9,20,7,8.5);shape(5*s,-16,2,2,8);
      shape(18*s,-51,4,4,17);shape(5.8*s,-54.8,3,3,14);
    }
    for(const [x,z] of palms){
      shape(x,z,.56,.56,7);
      c.save();c.translate(x-4.76,z-3.15);
      for(let k=0;k<10;k++){
        c.rotate(2.4);c.beginPath();c.ellipse(0,1.55,.33,1.78,0,0,pi*2);c.fill();
      }
      c.restore();
    }
  });
  return new T.MeshBasicMaterial({map:texture,transparent:true,opacity:.36,depthWrite:false});
}
export function streets(p:T.Group,a:SunArt){
  const rand=randomStream(126),sky=horizon(p,a),doors=palace(p,a),base=group(p),decor=group(p);
  const shade=streetShade();
  a.mesh(p,a.sheet,shade,0,.121,0,128).rotation.x=-pi/2;
  const water=solid(0x32baba,paint(512,512,(c,r)=>{
    c.fillStyle="#8ae0ff";c.fillRect(0,0,512,512);
    for(let j=0;j<250;j++){c.fillStyle=j%4?"#4687b87a":"#ffffffca";c.fillRect(r()*512,r()*512,3+r()*45,r()*5);}
  }),.36);
  water.map!.wrapS=T.RepeatWrapping;
  water.roughness=.14;
  const floor=solid(0xe9be88,a.sandstone.map!.clone());
  floor.map!.wrapS=floor.map!.wrapT=T.RepeatWrapping;floor.map!.repeat.set(13,9);floor.map!.needsUpdate=true;
  a.block(base,floor,0,-.28,0,144,.56,142);
  for(const s of [-1,1]){
    for(let k=0;k<13;k++){
      a.block(base,a.path,0,.012,53-k*5.5,9,.038,5.5);
      a.block(base,a.gold,4.45*s,.05,53-k*5.5,.12,.04,5.5);
    }
    for(let k=0;k<7;k++)a.block(base,a.path,s*(5.5+5*k),.02,4,5,.038,5.5);
    for(let k=0;k<4;k++)a.column(base,s*10.4,52-k*4,6.8);
    a.block(base,a.sandstone,s*10.4,7.6,46,2.4,1.4,15,true);
    a.block(base,a.lapis,s*10.4,8.3,46,2.6,.42,15.3);
    a.tower(base,s*5,-16,8,1.52);
    for(let j=0;j<3;j++){
      a.block(base,water,s*8,.052,27+j*9,2.5,.04,9);
      a.block(base,a.gold,s*9.33,.069,27+j*9,.11,.12,9);
    }
    a.block(base,a.sandstone,s*28,4,-12,20,8,2,true);
    a.block(base,a.lapis,s*28,7.7,-9,20,1,7.8,true);a.block(base,a.gold,s*28,8.31,-9,20.5,.25,8.1);
    a.emblem(base,s*28,7.8,-4.92,1.52);
    for(let j=-2;j<=2;j++){
      a.mesh(base,a.sheet,a.cloth,s*28+j*3.75,4,-10.86,2.5,7);
    }
  }
  for(const [x,z] of pillars)a.column(base,x,z,7.1,.86);
  for(const [i,[x,z,w,d,h]] of [...buildings,roof].entries()){
    const b=group(base,x,0,z);
    a.block(b,a.sandstone,0,h/2,0,w,h,d).castShadow=true;
    for(const [k,y] of [h*.125,h-.6,h-.2].entries())
      a.block(b,k===1?a.lapis:k?a.gold:a.pale,0,y,0,w+.36,k?.35:.48,d+.36);
    for(const s of [-1,1]){
      for(let k=0;k<3;k++){
        const win=group(b,s*(w/2+.03),h*.6,(k-1)*d*.28);win.rotation.y=s*pi/2;
        a.block(win,a.dark,0,0,0,1,1.6,.06);a.block(win,a.russet,0,-.85,0,1.4,.23,.44);
        a.block(win,a.wood,0,0,.1,.12,1.61,.11);
      }
      const door=group(b,0,0,s*(d/2+.05));door.rotation.y=s===1?0:pi;
      a.block(door,a.wood,0,1.52,0,2.3,3.04,.16);
      for(const q of [-1,1]){
        a.block(door,a.pale,q*1.32,1.55,.13,.31,3.12,.42);
        a.mesh(door,a.sheet,a.cloth,q*w*.33,h*.52,.12,1.3,h*.68);
      }
      a.block(door,a.pale,0,3.26,.15,3.3,.41,.87);
      a.ring(door,a.gold,.66,1.64,.23,.21);
    }
    if(i<buildings.length){
      for(const s of [-1,1]){
        a.block(b,a.sandstone,0,h+.35,s*d*.46,w,.7,.45);
        a.block(b,a.sandstone,s*w*.47,h+.35,0,.42,.7,d);
      }
      if(i%2){
        a.mesh(b,a.leaf,a.lapis,0,h,0,3,2.56,3);a.mesh(b,a.gem,a.gold,0,h+2.79,0,.37,.88,.37);
      }else for(let j=0;j<4;j++)a.mesh(b,a.drum,a.russet,-2+j,h+.5,1,.42,1,.42);
    }
  }
  for(const [x,z,w,d,h] of steps){
    a.block(base,a.pale,x,h/2,z,w,h,d);
    a.block(base,a.lapis,x,h-.12,z+d/2,.95*w,.16,.08);
  }
  for(const [i,[x,z]] of stalls.entries()){
    const stall=group(decor,x,0,z);
    for(let j=0;j<7;j++){
      a.block(stall,j%2?a.pale:i%2?a.lapis:a.russet,-2.4+j*.8,3,0,.81,.13,3.6).rotation.x=.24;
      a.block(stall,j%2?a.pale:i%2?a.lapis:a.russet,-2.4+j*.8,2.42,1.75,.81,.42,.1);
    }
    for(const s of [-1,1])for(const q of [-1,1])a.block(stall,a.wood,s*2.3,1.45,q*1.3,.12,2.9,.12);
    a.block(stall,a.wood,0,.55,.66,4.87,1.1,1.47);
    for(let j=0;j<24;j++)a.mesh(stall,a.rock,j%2?a.ochre:a.flag,rand()*4-2,1.26,rand()+.18,.22);
    for(let j=0;j<3;j++){
      a.mesh(stall,a.leaf,a.russet,j-1,.58,-.72,.46,.67,.46);
      a.mesh(stall,a.drum,a.gold,j-1,1.16,-.72,.26,.22,.26);
    }
  }
  const leaves=group(p);
  for(const [x,z] of palms){
    const h=5.7+rand()*3;
    a.mesh(decor,a.columnGeo,a.wood,x,h/2,z,.29,h,.29,true);
    for(let j=0;j<9;j++){
      const m=a.mesh(leaves,a.leafGeo,a.palm,x,h,z,.75+rand()*.54,1,1,true);
      m.rotation.set(rand()*.81-.61,j*2.4,0,"YXZ");
      a.mesh(decor,a.base,a.wood,x,h-.7*j,z,.35,.58,.35);
    }
    for(let j=0;j<4;j++){
      const grass=a.mesh(decor,a.sheet,a.bush,x+rand()-.5,.44,z+rand()-.5,1.54,1);
      grass.rotation.y=j*.82;
    }
    a.pool(decor,x,.054,z,3.2);
  }
  batch(leaves);
  for(let k=0;k<3;k++){
    const r=4-k*1.41;
    a.mesh(base,a.drum,a.pale,0,.39+k*.99,21,r,.71,r);
    a.mesh(base,a.drum,water,0,.76+k*.99,21,r-.18,.083,r-.18);
    a.mesh(base,a.drum,a.lapis,0,.44+k*.99,21,r+.02,.24,r+.02);
  }
  const sprays=group(p);
  for(let j=0;j<16;j++){
    const spray=group(sprays,0,0,21);spray.rotation.y=j*pi/8;
    for(let k=1;k<=8;k++){
      const u=k/8;a.mesh(spray,a.leaf,a.blueGlass,0,2.8+u*3-u*u*5,3.55*u,.045,.12+u*.08,.05);
    }
  }
  batch(sprays);
  const lids=new T.InstancedMesh(a.cube,a.lapis,graves.length);
  const inlays=new T.InstancedMesh(a.gem,a.gold,graves.length);
  lids.frustumCulled=inlays.frustumCulled=false;p.add(lids,inlays);
  const lid=new T.Object3D(),plate=new T.Matrix4().makeScale(1.21,.17,2.06);
  const emblem=new T.Matrix4().makeScale(.43,.09,.83).setPosition(0,.1,0);
  const world=new T.Matrix4();
  for(const [k,[x,z]] of graves.entries()){
    const g=group(decor,x,0,z);g.rotation.y=Math.atan2(-x,centre-z);
    a.block(g,a.sandstone,0,.23,0,1.4,.46,2.37);
    a.block(g,k%3?a.pale:a.lapis,0,1,-.9,1.27,1.9,.43);
    a.mesh(g,a.drum,a.gold,0,1.45,-.6,.41,.1,.41).rotation.x=pi/2;
    a.pool(g,0,.025,0,1.96);
  }
  // Flat inlays with distinct radial bands, so their edges cannot fight for depth.
  for(let j=0;j<5;j++){
    const edge=16.2-j*.405;
    a.mesh(base,new T.RingGeometry(edge-.405,edge,96),j%2?a.gold:a.lapis,0,.065,centre,1).rotation.x=-pi/2;
  }
  for(let j=0;j<12;j++){
    const g=group(base,0,0,centre);g.rotation.y=pi*j/6;
    a.mesh(g,a.gem,a.lapis,0,.065,11,.83,.04,2.8);
    a.mesh(g,a.gem,a.gold,0,.11,12,.46,.04,1.76);
  }
  a.mesh(base,a.sheet,a.medallion,0,.085,centre,15,15).rotation.x=-pi/2;
  const storm=group(p);
  const breeze=a.mist.clone();breeze.color.setHex(0xf7a445);breeze.opacity=.57;
  const wrecks=Array.from({length:4},(_,j)=>{
    const x=j%2?14:-14,z=centre+(j>1?10:-10);
    const top=group(p,x,0,z);a.column(top,0,0,5.25,.72);batch(top);return top;
  });
  const blowing=Array.from({length:26},()=>a.mesh(storm,a.sheet,breeze,0,0,0,14+rand()*11,2+rand()*3));
  const signs=glyphs.map((_,k)=>symbol(k));
  const runes=[...idols,...dials].map(([x,z],j)=>{
    a.block(base,a.lapis,x,.84,z,1.84,1.68,1.12);a.block(base,a.gold,x,1.69,z,2,.14,1.22);
    const face=a.mesh(p,a.sheet,signs[j%3],x,1.12,z+.62,1.54);
    const lit=a.ring(p,a.cyan,x,.16,z,1.49,true);
    return {face,lit};
  });
  a.mesh(base,a.sheet,a.medallion,-28,3.36,-10.71,5.75);
  a.block(base,a.lapis,27,3,-10,4,6,1);
  a.emblem(base,27,4,-9,1);
  const sundials=mirrors.map(([x,z],k)=>{
    const y=heights[k];
    a.mesh(base,a.drum,a.lapis,x,y+.39,z,.82,.83,.82);
    a.mesh(base,a.drum,a.gold,x,y+.8,z,.91,.14,.91);
    const g=group(p,x,y+1.88,z);
    a.mesh(g,a.circle,a.blueGlass,0,0,0,1.03);a.ring(g,a.gold,0,0,0,1.07);
    a.mesh(g,a.sheet,a.glint,0,0,0,3.42);a.mesh(g,a.sheet,a.medallion,0,0,-.03,2.1).rotation.y=pi;
    const pt=mirrors[k+1]??tablet,dy=k===2?3.36:heights[k+1]+1.88;
    const ray=a.mesh(p,a.drum,a.skyGold,x,y+1.9,z,.051,1,.051);
    return {g,ray,goal:new V(pt[0],dy,pt[1])};
  });
  batch(base);batch(decor);
  const relics=secrets.map(([x,z],k)=>{
    const g=group(p,x,1+(k===2?3.6:0),z);
    a.mesh(g,a.gem,a.gold,0,0,0,.24,.53,.24);a.ring(g,a.skyGold,0,0,0,.55);
    a.mesh(g,a.sheet,a.glow,0,0,0,2.7);return g;
  });
  const beacon=group(p);
  a.ring(beacon,a.skyGold,0,.13,0,1.85,true);
  a.mesh(beacon,a.gem,a.skyGold,0,3,0,.36,.73,.36);
  a.mesh(beacon,a.sheet,a.glow,0,3,0,4);
  const spear=a.mesh(beacon,a.sheet,a.rays,0,5,0,3,10);spear.material=a.rays.clone();spear.material.opacity=.75;
  return (cam:T.PerspectiveCamera,r:SunRun,dark:number)=>{
    const over=r.stage==="complete",rise=r.movie==="rising";
    shade.opacity=.36-.16*dark;
    storm.visible=r.stage==="storm";
    const n=storm.visible?r.fight.cracks:r.stage==="crown"||over?5:0;
    wrecks.forEach((obj,k)=>{
      obj.rotation.z=(k%2?-1:1)*Math.min(1,Math.max(0,n-k))*1.51;
    });
    if(storm.visible)blowing.forEach((m,j)=>{
      const u=(r.t*.22+j*.16)%1;
      m.position.set(-22+44*u,j%6*.86,centre+15*Math.sin(j*24));m.rotation.y=.44*Math.sin(j);
    });
    graves.forEach(([x,z],k)=>{
      const v=rise?ease(r.f,3.35+k%7*.58,4.78+k%7*.58):r.battling||over?1:0;
      lid.position.set(x+v*1.44,.49+Math.sin(v*pi)*2.41,z);
      lid.rotation.set(0,Math.atan2(-x,centre-z),v*pi);lid.updateMatrix();
      lids.setMatrixAt(k,world.multiplyMatrices(lid.matrix,plate));
      inlays.setMatrixAt(k,world.multiplyMatrices(lid.matrix,emblem));
    });
    lids.instanceMatrix.needsUpdate=inlays.instanceMatrix.needsUpdate=true;
    sky(cam,r,dark);doors(r.stage==="complete"?r.movie?r.f:34:0);
    water.map!.offset.x=r.t*.18;leaves.position.x=.071*Math.sin(1.9*r.t);sprays.position.y=Math.sin(r.t*8)*.055;
    const d=r.state;
    runes.forEach(({face,lit},j)=>{
      if(j>=3)face.material=signs[d.rings[j-3]];
      lit.visible=j>=3?d.rings[j-3]===code[j-3]:d.stage==="script"?order.indexOf(j)<d.script-1:d.stage!=="mirrors";
    });
    sundials.forEach(({g,ray,goal},k)=>{
      const v=goal.clone().sub(g.position),on=d.angles[k]===0;
      if(!on)v.normalize().multiplyScalar(4.3).applyAxisAngle(new V(0,1,0),d.angles[k]*pi/2);
      g.rotation.y=Math.atan2(v.x,v.z)+.5;
      ray.position.copy(g.position).addScaledVector(v,.5);ray.scale.y=v.length();
      ray.quaternion.setFromUnitVectors(new V(0,1,0),v.normalize());
      ray.material=on?a.skyGold:a.ember;
    });
    relics.forEach((g,k)=>{g.visible=!(d.relics&(1<<k));g.rotation.y=r.t;});
    const target=r.clue;
    beacon.visible=!!target&&!r.movie&&!r.battling&&r.stage!=="complete";
    if(target){
      beacon.position.set(target[0],(target===mirrors[1]?3.6:0)+.13+.09*Math.sin(3*r.t),target[1]);
      beacon.rotation.y=r.yaw;
    }
  };
}

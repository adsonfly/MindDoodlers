import * as T from "three";
import { batch, ease, group, pi, V } from "../level5/art";
import { allFeathers, feathers, hasFeather } from "./feathers";
import type { ForgeArt } from "./foundry";
import type { MillRun } from "./mill";

// A gold quill framed by a rotating brass astrolabe. The large airborne
// version is a gate the player can actually steer through.
function quill(a:ForgeArt){
  const g=new T.Group();
  const plumage=group(g);
  plumage.rotation.z=-.54;
  a.stem(plumage,a.ivory,new V(0,-.74,0),new V(0,.68,0),.034);
  for(let i=0;i<8;i++){
    const y=-.48+i*.135;
    for(const side of [-1,1]){
      const width=(.11+.18*Math.sin(pi*i/7))*(side>0?.8:1);
      const barb=a.mesh(plumage,a.gem,side>0?a.skyGold:a.gold,side*width*.5,y+.14,0,.103,width*.83,.066);
      barb.rotation.z=-side*.71;
    }
  }
  a.mesh(plumage,a.gem,a.skyGold,0,.62,0,.11,.24,.062);
  return batch(g);
}
function gate(a:ForgeArt){
  const g=new T.Group();
  a.ring(g,a.gold,0,0,0,1);
  a.ring(g,a.cyan,0,0,0,.91);
  for(let j=0;j<12;j++){
    const tick=group(g);tick.rotation.z=j*pi/6;
    a.mesh(tick,a.gem,j%3?a.skyGold:a.ivory,0,1.04,0,.046,j%3?.072:.19,.046);
  }
  return batch(g);
}

export function featherEffects(parent:T.Group,a:ForgeArt,wrists:T.Group[]){
  const model=quill(a),frame=gate(a);
  const picks=feathers.map(f=>{
    const node=group(parent,f.x,f.y,-f.s);
    const gold=model.clone(),rim=frame.clone();
    node.add(gold,rim);
    const air=f.room==="bridge";
    rim.scale.setScalar(air?1.56:.82);
    gold.scale.setScalar(air?1:.75);
    a.mesh(node,a.sheet,a.glow,0,0,-.18,air?4.3:2.73);
    a.mesh(node,a.sheet,a.glint,.19,.48,.14,.91);
    return {node,rim,gold};
  });
  const particles=new T.InstancedMesh(a.gem,a.skyGold,26);
  particles.frustumCulled=false;parent.add(particles);
  const spark=new T.Object3D();
  const wave=a.ring(parent,a.cyan,0,0,0,1,true);

  // Two strips follow the actual wrist transforms. Sample in seconds, so
  // trail length stays consistent at both supported frame rates.
  const segments=15;
  const trails=wrists.map(wrist=>{
    const geometry=new T.PlaneGeometry(1,1,1,segments);
    const points=Array.from({length:segments+1},()=>new V());
    const positions=geometry.getAttribute("position") as T.BufferAttribute;
    positions.setUsage(T.DynamicDrawUsage);
    const mat=new T.MeshBasicMaterial({color:0xffcc49,transparent:true,opacity:.84,side:T.DoubleSide,
      depthWrite:false,toneMapped:false});
    const mesh=new T.Mesh(geometry,mat);mesh.frustumCulled=false;parent.add(mesh);
    let previous=-1;
    const tip=new V();
    return (r:MillRun,active:boolean,gold:boolean)=>{
      mesh.visible=active;
      if(!active){previous=-1;return;}
      mat.color.setHex(gold?0xffcd3b:0x96faff);
      wrist.localToWorld(tip.set(4.21,.15,-.22));
      if(previous<0||points[0].distanceToSquared(tip)>10){
        for(const p of points)p.copy(tip);
        previous=r.time;
      }
      const blend=1-Math.exp(-42*(r.time-previous));
      previous=r.time;
      for(let j=segments;j>0;j--)points[j].lerp(points[j-1],blend);
      points[0].copy(tip);
      points.forEach((p,j)=>{
        const u=j/segments,w=(1-u)*(r.boost?.119:.07);
        positions.setXYZ(j*2,p.x-w*.44,p.y+w,p.z+u*1.38);
        positions.setXYZ(j*2+1,p.x+w*.44,p.y-w,p.z+u*1.38);
      });
      positions.needsUpdate=true;
    };
  });

  return (r:MillRun,film:boolean)=>{
    const t=r.time,gold=r.record.mask===allFeathers;
    picks.forEach(({node,rim,gold:quill},i)=>{
      const f=feathers[i];
      node.visible=!film&&r.stage===f.room&&!hasFeather(r.record.mask,i)&&
        f.s-r.s<26&&f.s-r.s> -2.3&&(f.room!=="bridge"||i===r.step);
      if(!node.visible)return;
      node.position.y=f.y+.11*Math.sin(t*3.7+i);
      rim.rotation.z=t*.91+i*.35;
      quill.rotation.y=.47*Math.sin(t*2.5);
    });
    const counter=r.boss.counter;
    const life=counter||r.pickup;
    const u=1-life/1.35;
    particles.visible=wave.visible=!film&&!!life&&u<.73;
    if(particles.visible){
      const origin=counter?r.p.pos:r.pickupPos;
      wave.position.copy(origin);
      if(counter)wave.position.y+=.23;
      wave.material=counter?a.cyan:a.skyGold;
      wave.scale.setScalar(.4+ease(u,0,.7)*(counter?4.3:2.3));
      wave.visible=u<.47;
      particles.position.copy(origin);
      for(let j=0;j<particles.count;j++){
        const phi=j*2.4,rad=(.34+u*(1.74+j%6))*(counter?1.45:1);
        spark.position.set(rad*Math.sin(phi),(.9+j%7)*u-4*u*u+.28*Math.sin(j),rad*Math.cos(phi));
        spark.rotation.set(t+j,j,phi+u*4);
        const size=.15*(1-ease(u,.06,.73));
        spark.scale.set(size*.51,size*1.78,size*.52);
        spark.updateMatrix();particles.setMatrixAt(j,spark.matrix);
      }
      particles.instanceMatrix.needsUpdate=true;
    }
    for(const trail of trails)trail(r,!film&&(gold||!!r.boost||!!counter)&&
      !(r.stage==="rescue"&&r.step<3),gold);
  };
}

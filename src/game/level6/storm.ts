import * as T from "three";
import {GateArt, V, group, batch, lit, pi, ease} from "../level5/art";
import type {Flight} from "./skyLogic";
import {forkWidth} from "./duel";

type View={raven:T.Vector3;hero:T.Vector3;scale:number};
const up=new V(0,1,0);
const mix=T.MathUtils.lerp;
const clamp=T.MathUtils.clamp;
const gold=0xffc33a, violet=0xd378ff, red=0xff4167, teal=0x69edff;
function shine(a:GateArt,hex:number){
  const m=a.ice.clone();m.color.setHex(hex);return m;
}
function orb(r:T.Group,a:GateArt,color:number){
  const g=group(r);
  a.mesh(g,a.leaf,lit(color),0,0,0,.45);
  a.mesh(g,a.gem,lit(0xfffbe5),0,0,0,.34,.69,.5);
  a.mesh(g,a.sheet,shine(a,color),0,0,0,3.3);
  a.mesh(g,a.sheet,a.glint,0,0,.1,2.24);
  return g;
}
function wave(r:T.Group,a:GateArt,color:number){
  const m=new T.MeshBasicMaterial({color,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending});
  const o=a.ring(r,m,0,0,0,1);
  return (pos:T.Vector3,k:number,rad:number,cam:T.Camera)=>{
    o.visible=k>0&&k<1;
    if(!o.visible)return;
    o.position.copy(pos);o.quaternion.copy(cam.quaternion);
    o.scale.setScalar(.12+Math.sqrt(k)*rad);m.opacity=1-k;
  };
}

// A bright, articulated filament inside a wider translucent beam.
function arc(parent:T.Group,a:GateArt,color:number){
  const root=group(parent),nodes=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,6),lit(0xfff6ee),18);
  nodes.frustumCulled=false;root.add(nodes);
  const shell=new T.MeshBasicMaterial({color,transparent:true,opacity:.68,depthWrite:false});
  const beam=a.mesh(root,a.drum,shell,0,0,0,1);
  const haze=shell.clone();haze.blending=T.AdditiveBlending;haze.opacity=.23;
  const halo=a.mesh(root,a.drum,haze,0,0,0,1);
  const pose=new T.Object3D(),diff=new V(),p=new V(),q=new V();
  return (from:T.Vector3,to:T.Vector3,size:number,t:number)=>{
    root.visible=size>.005;
    if(!root.visible)return;
    diff.subVectors(to,from);const length=diff.length();
    beam.position.copy(from).lerp(to,.5);beam.quaternion.setFromUnitVectors(up,diff.normalize());
    beam.scale.set(size,length,size);
    halo.position.copy(beam.position);halo.quaternion.copy(beam.quaternion);
    halo.scale.set(size*1.74,length,size*1.74);
    p.copy(from);
    for(let j=0;j<nodes.count;j++){
      const s=(j+1)/nodes.count,amp=Math.sin(s*pi)*Math.min(.55,.1+size*2.6);
      q.copy(from).lerp(to,s);
      q.y+=amp*Math.sin(46*t+j*3.83);q.x+=amp*Math.cos(t*30+j*1.95);
      pose.position.copy(p).lerp(q,.5);diff.subVectors(q,p);
      pose.scale.set(size*.44,diff.length()+size*.32,size*.44);
      pose.quaternion.setFromUnitVectors(up,diff.normalize());pose.updateMatrix();
      nodes.setMatrixAt(j,pose.matrix);p.copy(q);
    }
    nodes.instanceMatrix.needsUpdate=true;
  };
}
function vortex(root:T.Group,a:GateArt){
  const funnel=group(root);
  const veil=new T.MeshBasicMaterial({color:0x9f82ff,transparent:true,opacity:.36,depthWrite:false,side:T.DoubleSide});
  const thread=new T.MeshBasicMaterial({color:0xf4d5ff,transparent:true,opacity:.74,depthWrite:false});
  a.mesh(funnel,new T.CylinderGeometry(3.46,.58,18,24,1,true),veil,0,0,0,1);
  for(let k=0;k<3;k++){
    const points=[];
    for(let j=0;j<72;j++){
      const u=j/71,theta=22*u+k*2.094,rad=.56+3.28*u;
      points.push(new V(Math.cos(theta)*rad,18*u-9,Math.sin(theta)*rad));
    }
    a.mesh(funnel,new T.TubeGeometry(new T.CatmullRomCurve3(points),84,.073,4,false),thread,0,0,0,1);
  }
  for(let j=0;j<28;j++){
    const s=j/28,th=j*2.4;
    const r=1.03+3*s;
    a.mesh(funnel,a.rock,a.dark,r*Math.cos(th),s*16-8,r*Math.sin(th),.24,.16,.22).rotation.z=th;
  }
  return batch(funnel);
}

export function stormEffects(parent:T.Group,a:GateArt){
  const root=group(parent),battle=group(root),finale=group(root);
  const pearl=lit(0xfff6cd),sun=lit(gold),purple=lit(violet),chalk=lit(0xffece2);
  const light=shine(a,gold),shade=shine(a,0xaf40ff);
  const bolts=Array.from({length:4},()=>{
    const b=group(battle);
    a.mesh(b,a.leaf,pearl,0,0,0,.117,.13,.51);
    a.mesh(b,a.spire,sun,0,0,.71,.135,1.14,.13).rotation.x=pi/2;
    a.mesh(b,a.sheet,light,0,0,0,1.63);
    return b;
  });
  const massive=orb(battle,a,gold);
  const fireTrail=arc(battle,a,gold);
  const front=orb(root,a,violet);
  const pulse=wave(battle,a,gold),crack=wave(battle,a,teal);
  const lock=group(battle);
  const danger=lit(red),outline=lit(0xffe9e0);
  const ring=new T.TorusGeometry(1,.016,5,80);
  const tickRing=new T.TorusGeometry(1,.028,5,80);
  const marks=[0,-1,1].map(()=>{
    const g=group(lock),rim=group(g);
    a.mesh(rim,ring,danger,0,0,0,1);
    for(let i=0;i<8;i++){
      const notch=group(rim);notch.rotation.z=i*pi/4;
      a.mesh(notch,a.gem,i%2?danger:outline,0,1.07,0,.055,.136,.05);
    }
    batch(rim);
    const timer=a.mesh(g,tickRing,danger,0,0,0,1);
    const shot=orb(battle,a,violet);
    const ray=arc(battle,a,violet);
    return {g,timer,shot,ray};
  });
  const lines=group(lock);
  for(const s of [-1,1])for(let j=0;j<14;j++)
    a.block(lines,danger,s*2.51,j*1.35-8.78,0,.09,.91,.03);
  batch(lines);
  const twister=vortex(battle,a);
  const rocks=Array.from({length:7},(_,i)=>{
    const g=group(battle);
    a.mesh(g,a.rock,a.rockMat,0,0,0,1.31,1.52,1.18);
    a.ring(g,purple,0,0,0,1.39,true);
    for(let j=0;j<5;j++){
      const th=1.257*j;
      a.mesh(g,a.gem,shade,Math.sin(th),.08,Math.cos(th),.28,.7,.4);
    }
    g.rotation.z=i*1.73;return batch(g);
  });
  const collision=orb(finale,a,0xffb76a),left=arc(finale,a,gold),right=arc(finale,a,0x9d47ff);
  const aftershock=wave(finale,a,0xffdea6);
  const debris=new T.InstancedMesh(a.gem,a.gold,44);
  debris.frustumCulled=false;finale.add(debris);
  const wake=new T.InstancedMesh(a.sheet,light,76);wake.frustumCulled=false;root.add(wake);
  const gust=new T.MeshBasicMaterial({color:0xd3dfff,transparent:true,depthWrite:false,opacity:.45,side:T.DoubleSide});
  const slip=new T.InstancedMesh(a.sheet,gust,55);slip.frustumCulled=false;battle.add(slip);
  const streak=group(battle);
  for(let j=0;j<24;j++){
    const blade=group(streak);blade.rotation.z=j*.262;
    a.mesh(blade,a.gem,j%2?purple:chalk,0,1.38,0,.059,.33,.052);
  }
  batch(streak);
  const pose=new T.Object3D(),target=new V(),emit=new V(),focus=new V(),point=new V(),hit=new V(),dir=new V();
  return (r:Flight,cam:T.PerspectiveCamera,shot:View)=>{
    const d=r.duel,f=r.filmTime,t=r.time;
    root.visible=r.battling || r.movie==="clash";
    if(!root.visible)return;
    battle.visible=r.battling;finale.visible=!battle.visible;
    const {hero,raven}=shot;
    hit.copy(raven);hit.z+=shot.scale*1.16;
    hit.y+=.17*Math.sin(t*3.62-.8);
    emit.copy(hero);emit.y+=1.38;emit.z-=.27;
    let scatter=0;
    if(battle.visible){
      // A salvo curls out from either hand and converges on the breastplate.
      massive.visible=false;
      fireTrail(emit,hit,0,t);
      bolts.forEach((o,j)=>{
        const b=d.shots[j];o.visible=!!b&&!b.power;
        if(!b)return;
        const k=b.age/b.duration;
        const m=b.power?massive:o;
        m.visible=true;m.position.copy(b.start).lerp(hit,k);
        m.position.x+=b.side*Math.sin(pi*k)*1.56;m.position.y+=Math.sin(pi*k)*.76;
        if(b.power){m.scale.setScalar(1.72);m.quaternion.copy(cam.quaternion);fireTrail(emit,m.position,.11,t);}
        else m.lookAt(hit);
      });
      pulse(hit,d.burst?1-d.burst/.62:d.impact?1-d.impact/.135:0,d.burst?5.2:1.48,cam);
      crack(emit,d.block?1-d.block/.71:0,3.47,cam);
      const kind=d.threat??(d.strike?d.last:null),warning=!!d.threat;
      const k=warning?d.wind:1,spent=warning?0:1-d.strike/.65;
      const targetZ=r.p.pos.z;
      target.set(d.target.x,d.target.y+1.18,targetZ);
      const active=kind!==null;
      front.visible=active && warning;
      front.position.copy(hit);front.quaternion.copy(cam.quaternion);
      front.scale.setScalar((.43+1.17*k+(d.counter?.68:0))*(1+.07*Math.sin(33*t)));
      danger.color.setHex(r.danger?red:teal);
      lock.visible=warning && !d.counter;
      lock.position.copy(target);lock.position.z-=.28;
      const lane=kind==="cyclone"||kind==="rocks";
      lines.visible=lane;
      lines.rotation.z=kind==="rocks"?pi/2:0;
      lines.scale.set(kind==="rocks"?.74:1,1.45,1);
      const rad=kind==="fork"?1.96:kind==="dive"?2.85:2.22;
      marks.forEach(({g,timer,shot:m,ray},j)=>{
        const use=active&&!lane&&(j===0||kind==="fork");
        g.visible=use;
        const dx=j===0?0:j===1?-forkWidth:forkWidth;
        g.position.x=dx;g.scale.setScalar(rad);g.rotation.z=t*.61;
        timer.scale.setScalar(1+(1-k)*.43);
        const b=point.copy(target);b.x+=dx;
        const approaching=ease(k,.42,1);
        m.visible=use&&warning&&kind!=="dive"&&kind!=="nova"&&approaching>0;
        m.position.copy(hit).lerp(b,approaching);
        m.quaternion.copy(cam.quaternion);m.scale.setScalar(.89);
        ray(hit,b,use&&!warning&&kind!=="dive"?.152*(1-ease(spent,0,.55)):0,t+j);
      });
      twister.visible=kind==="cyclone"&&spent<.43;
      if(twister.visible){
        twister.position.copy(target);twister.position.z+=-14*(1-k)+13*spent;
        twister.rotation.y=-t*6;twister.scale.setScalar(.62+.38*k-.85*spent);
      }
      rocks.forEach((o,j)=>{
        o.visible=kind==="rocks"&&spent<.48;
        if(o.visible){
          o.position.set(3*(j-3),target.y+8*(1-k)**2-4*spent,targetZ-16*(1-k)+11*spent);
          o.rotation.y=t*3+j;
        }
      });
      streak.visible=d.roll>0||d.counter;
      streak.position.copy(emit);streak.rotation.z=t*6;streak.scale.setScalar(d.counter?1.82:1.34);
      scatter=Math.max(d.impact*3,d.burst*1.34,d.breakTime*.65);
      focus.copy(hit);
      for(let j=0;j<slip.count;j++){
        const a=j*2.4;
        pose.position.set(hero.x+Math.cos(a)*9.5,hero.y+2+Math.sin(a)*6.2,targetZ-25+((j*1.76+t*(d.roll?32:15))%33));
        pose.rotation.set(pi/2-.22,0,0);pose.scale.set(.018,d.roll?4.8:.99,1);
        pose.updateMatrix();slip.setMatrixAt(j,pose.matrix);
      }
      slip.instanceMatrix.needsUpdate=true;
    }else{
      const impact=ease(f,3.54,4.46),dissolve=1-ease(f,4.39,4.71);
      focus.copy(emit).lerp(hit,.46+.047*Math.cos(8*f)+.52*impact);
      const power=ease(f,.34,1.58)*dissolve;
      left(emit,focus,power*(.195+.22*impact),f*.32);
      right(hit,focus,power*.26,f*.35);
      collision.visible=power>0;collision.position.copy(focus);collision.quaternion.copy(cam.quaternion);
      collision.scale.setScalar(power*(1.69+.8*impact+.18*Math.sin(18*f)));
      front.visible=f<4.5;front.position.copy(hit);front.scale.setScalar(1.92*dissolve);
      front.quaternion.copy(cam.quaternion);
      aftershock(hit,clamp((f-4.43)/1.48,0,1),11,cam);
      const drop=clamp((f-4.42)*.46,0,1);
      debris.visible=drop>0&&drop<1;
      if(debris.visible){
        for(let j=0;j<debris.count;j++){
          const angle=j*2.4;
          dir.set(Math.cos(angle),Math.sin(angle),.72*Math.sin(j*7));
          pose.position.copy(hit).addScaledVector(dir,(2+j%7)*drop);
          pose.position.y-=drop*drop*4;
          pose.rotation.set(j+drop*4,j*drop,angle);
          pose.scale.set(.16,.55,.11).multiplyScalar(1-drop);
          pose.updateMatrix();debris.setMatrixAt(j,pose.matrix);
        }
        debris.instanceMatrix.needsUpdate=true;
      }
      scatter=power;
    }
    wake.visible=scatter>0;
    if(wake.visible){
      for(let j=0;j<wake.count;j++){
        const angle=j*2.4,u=(t*1.82+j*.618)%1;
        dir.set(Math.cos(angle),Math.sin(angle),.52*Math.sin(j));
        pose.position.copy(focus).addScaledVector(dir,u*(1.9+scatter*2.7));
        pose.position.y-=u*u*.47;pose.quaternion.copy(cam.quaternion);pose.rotateZ(angle);
        pose.scale.set(.63,.22,1).multiplyScalar((1-u)*Math.min(1,scatter*2));
        pose.updateMatrix();wake.setMatrixAt(j,pose.matrix);
      }
      wake.instanceMatrix.needsUpdate=true;
    }
  };
}

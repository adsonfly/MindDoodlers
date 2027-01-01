import * as T from "three";
import { batch,group,pi,V,ease } from "../level5/art";
import type { BelowArt } from "./palace";
import type { BelowRun } from "./run";
import { arena,height,targets } from "./route";

function joint(o:T.Object3D,from:T.Vector3,to:T.Vector3,width:number){
  const dir=to.clone().sub(from);
  o.position.copy(from).lerp(to,.5);
  o.scale.set(width,dir.length(),width);
  o.quaternion.setFromUnitVectors(new V(0,1,0),dir.normalize());
}

export function warden(parent:T.Group,a:BelowArt){
  const root=group(parent),body=group(root),mask=group(body),crown=group(body,0,0,-2);
  // A split gilded sun disc and a mask around the eye in the vault.
  for(const size of [4.76,5.26,5.54])a.ring(crown,size===5.26?a.moon:a.gold,0,0,0,size);
  for(let j=0;j<32;j++){
    const ray=group(crown);ray.rotation.z=j*pi/16;
    a.mesh(ray,a.gem,j%2?a.gold:a.royal,0,5.32,.24,.35,j%2?.82:1.89,.19);
    a.mesh(ray,a.gem,a.ivory,0,5.35,.5,.12,.3,.14);
  }
  batch(crown);
  a.mesh(mask,a.rock,a.ink,0,-2.3,0,3.24,3.9,2);
  a.mesh(mask,a.rock,a.indigo,0,.7,0,3.5,3.36,2.1);
  for(const d of [-1,1]){
    for(let i=0;i<5;i++){
      const plate=group(mask,d*(2.26-i*.25),.76-i*.92,1.47);
      plate.rotation.z=-d*(.43+i*.08);
      a.mesh(plate,a.gem,a.gold,0,0,0,1.05,2.09,.54);
      a.mesh(plate,a.gem,a.royal,0,.08,.1,.94,1.95,.56);
      a.mesh(plate,a.gem,a.moon,0,.14,.67,.081,1.24,.06);
    }
    for(let i=0;i<3;i++){
      const horn=group(mask,d*(1.32+i*.93),2.86-i*.22,.96);
      horn.rotation.z=-d*(.16+i*.37);
      a.mesh(horn,a.gem,a.gold,0,.62,0,.68,2.38,.52);
      a.mesh(horn,a.gem,a.ink,0,.22,.28,.42,1.64,.37);
    }
    a.stem(mask,a.gold,new V(0,1.38,2.62),new V(d*2.78,2.38,1.82),.19);
  }
  a.mesh(mask,a.gem,a.gold,0,-2.1,2,1.07,1.84,.55);
  a.mesh(mask,a.gem,a.rail,0,-2.1,2.29,.73,1.36,.41);
  a.mesh(mask,a.leaf,a.ink,0,.41,1.92,2.53,1.34,.8);
  a.mesh(mask,a.leaf,a.flame,0,.41,2.17,2.28,1.08,.76);
  a.mesh(mask,a.leaf,a.ember,0,.41,2.46,1.38,1,.54);
  const eye=a.mesh(body,a.leaf,a.ink,0,.41,2.89,.39,1.01,.22);
  a.mesh(eye,a.sheet,a.red,0,0,1.42,14,5,1);
  a.mesh(eye,a.leaf,a.ivory,-.39,.36,1,.34,.13,.21);
  batch(mask);

  const arms=targets.map((x,k)=>{
    const d=Math.sign(x);
    const arm=group(body),hand=group(arm),palm=group(hand);
    const upper=a.mesh(arm,a.thin,a.indigo,0,0,0,1),lower=a.mesh(arm,a.base,a.lilac,0,0,0,1);
    const elbow=a.mesh(arm,a.rock,a.gold,0,0,0,.87);
    const row=[1,1,0,0,-1,-1][k];
    a.mesh(palm,a.rock,a.ink,0,0,0,1.19,1.13,.96);
    a.ring(palm,a.gold,0,0,.77,.8);
    for(let j=0;j<4;j++){
      const claw=group(palm,(j-1.5)*.56,.82,.02);
      claw.rotation.z=(1.5-j)*.24;
      a.mesh(claw,a.thin,a.indigo,0,.47,0,.29,1.16,.32);
      a.mesh(claw,a.spire,a.gold,0,1.24,.19,.32,.99,.34).rotation.x=.64;
    }
    batch(palm);
    const gem=a.mesh(hand,a.gem,a.flame,0,0,.86,.59,.73,.26);
    const glow=a.mesh(hand,a.sheet,a.ice,0,0,1.24,6);
    const shoulder=new V(d*2.34,row*1.36-1,0);
    return {d,row,arm,upper,lower,elbow,hand,gem,glow,shoulder};
  });

  const effect=group(root),aim=group(effect),danger=group(effect);
  a.ring(aim,a.skyGold,0,0,0,2.45,true);
  a.ring(aim,a.cyan,0,0,0,2.18,true);
  a.disk(aim,a.light,0,0,0,2.44);
  a.mesh(aim,a.sheet,a.ice,0,.4,-.9,3.4);
  const spike=a.mesh(aim,a.gem,a.skyGold,0,.64,0,.29,.57,.29);
  const lane=[-1,1].map(()=>a.block(danger,a.beam,0,0,-7,1,.06,15));
  const wave=a.block(danger,a.flame,0,0,-14,18,.33,.35);
  const bolts=[a.ice,a.glow].map((m,k)=>{
    const streak=group(effect);
    for(let j=0;j<14;j++){
      const pt=(n:number)=>new V(n&&n<14?.067*Math.sin(n*5.34):0,n/14,.032*Math.sin(n*16));
      a.stem(streak,j%3===0?(k?a.skyGold:a.blue):a.ivory,pt(j),pt(j+1),.012,a.thin);
    }
    batch(streak);
    const burst=a.mesh(effect,a.sheet,m,0,0,0,6);
    return {streak,burst};
  });
  const rocks=Array.from({length:28},(_,k)=>{
    const shard=group(root);
    a.mesh(shard,a.rock,k%2?a.indigo:a.lilac,0,0,0,.49+k%4*.18,.64,.93);
    a.mesh(shard,a.gem,a.skyGold,0,.47,.23,.13,.35,.12);
    return shard;
  });
  return (r:BelowRun,bird:T.Vector3)=>{
    const {stage,t,f,movie}=r;
    const chase=stage==="hunt",dawn=movie==="reflection",rift=stage==="eclipse";
    root.visible=(arena(stage)||chase)&&(!dawn||f<6);
    if(!root.visible)return;
    effect.visible=!movie&&!chase&&r.step<6;
    const sink=dawn?ease(f,1.64,5):0;
    const rise=movie==="pursuit"?1-ease(f,1,6):0;
    body.position.set(.32*Math.sin(t*1.3),5.31+.38*Math.sin(t*1.6)-rise*8-sink*12,
      chase?(movie?-14:17.4-r.s):-19);
    body.rotation.y=chase&&!movie?pi:0;
    body.rotation.z=r.strike*.18*Math.sin(t*48)+sink*.56;
    body.rotation.x=sink;
    eye.position.x=.63*Math.sin(t*2.1);
    crown.rotation.z=t*(rift?.39:.16);
    rocks.forEach((m,k)=>{
      m.visible=rift;
      m.position.set((k%2?1:-1)*(8.9+k%7),5+5.3*Math.cos(t*.46+k*1.5),-k*17.7%25);
      m.rotation.set(k+t*.35,k*.3+t*.67,k+t*.25);
    });
    const swing=r.impact?ease(r.impact,0,.37):0;
    for(let k=0;k<6;k++){
      const v=arms[k],{d,row,arm,hand,elbow,shoulder}=v;
      const target=r.step===k&&!movie&&!chase,spent=!movie&&k<r.step;
      arm.visible=!spent||rift||chase;
      elbow.position.set(d*(4.83+1.1*Math.cos(t*.77+k)),row*2.22-1.2,.29);
      hand.position.set(d*(6.25+(1-Math.abs(row))*1.59),row*3.23-.73+.57*Math.sin(t*2+k),1.9);
      if(chase&&!movie){
        // The camera runs ahead of the Warden, between its outstretched claws.
        hand.position.z=13.6+1.57*Math.sin(t*3+k);
        hand.position.x=d*(8.8-r.x*d*.63);
        hand.position.y-=2.4;
      }
      if(target&&r.lit)hand.position.lerp(new V(d*5.4,0,4.6),ease(3.6-r.lit,0,.38));
      if(!row&&r.pattern===0&&!movie&&!chase&&swing&&Math.sign(r.aim||1)===d)
        hand.position.lerp(new V(r.aim,1.12-body.position.y,19-r.s),swing);
      hand.rotation.z=-d*(.95-row*.8+.25*Math.sin(t*2+k));
      v.gem.material=spent?a.ink:target&&r.lit?a.cyan:a.flame;v.glow.visible=!!(target&&r.lit);
      joint(v.upper,shoulder,elbow.position,.56);joint(v.lower,elbow.position,hand.position,.7);
    }
    if(!effect.visible)return;
    const top=rift&&r.step%2===1;
    aim.position.set(r.axis,top?height-.08:.08,-r.s);
    aim.rotation.z=top?pi:0;spike.rotation.y=t*3;spike.visible=!r.aligned;
    danger.visible=!!(r.warning||r.impact);
    danger.position.y=r.up?height-.14:.14;
    lane.forEach((m,k)=>{
      m.visible=r.pattern!==1&&(!k||r.pattern===2);
      m.position.x=r.pattern===2?(k?5.6:-5.6):r.aim;
      m.scale.x=r.pattern===2?5:5.4;
      m.material=r.impact?a.flame:a.beam;
    });
    wave.visible=r.pattern===1;
    wave.position.z=r.warning?-r.s-8*r.meter:-r.s+6*(1-r.impact/.55);
    const target=arms[r.step].hand.getWorldPosition(new V());target.z+=1;
    bolts.forEach(({streak,burst},k)=>{
      const fired=k?r.cast>.06:r.lit>2.98;
      streak.visible=burst.visible=fired;if(!fired)return;
      const from=k?r.p.pos.clone().add(new V(0,r.up?-1:1,0)):bird;
      joint(streak,from,target,7);
      burst.position.copy(target);
    });
  };
}

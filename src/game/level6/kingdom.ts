import * as T from "three";
import { GateArt, V, group, batch, pi, ease, lit, solid } from "../level5/art";
import { paint } from "../level4/trailArt";
import { Flight, platforms, boards, height } from "./skyLogic";

export function kingdom(root:T.Group,a:GateArt,millOnly=false){
  const water=new T.MeshBasicMaterial({map:paint(256,512,(c,r)=>{
    c.fillStyle="#2cbfe7";c.fillRect(0,0,256,512);
    for(let j=0;j<140;j++){
      c.fillStyle=r()<.5?"#efffff77":"#257dce44";c.fillRect(256*r(),512*r(),15*r(),180*r()+20);
    }
  }),transparent:true,opacity:.79,side:T.DoubleSide,depthWrite:false});
  water.map!.wrapT=T.RepeatWrapping;water.map!.repeat.y=2;
  const violet=lit(0xb472ff),supplies=solid(0x773127);
  function crag(g:T.Group,x:number,y:number,z:number,r:number){
    a.mesh(g,a.base,a.rockMat,x,y-r*.48,z,r*.94,r*.96,r*.94).rotation.z=pi;
    a.mesh(g,a.drum,a.grass,x,y-r*.06,z,r,.12*r,r);
    a.pool(g,x,y,z,r*.8);
    for(let j=0;j<9;j++){
      const h=(1.1+.49*Math.cos(j*7))*r,xx=x+.69*r*Math.cos(j*.698),zz=z+.69*r*Math.sin(j*.698);
      a.mesh(g,a.rock,a.rockMat,xx,y-h*.56,zz,r*.3,h*.55,r*.3).rotation.y=j;
      a.mesh(g,a.rock,a.turf,xx,y-.15,zz,r*.37,r*.17,r*.32);
      if(j%3===0)a.mesh(g,a.sheet,a.ivy,xx,y-r*.29,zz+.31*r,.51*r,.66*r,1);
    }
  }
  function cascade(g:T.Group,x:number,y:number,z:number,w:number,h:number){
    a.mesh(g,a.sheet,water,x,y-h*.5,z,w,h,1);
    a.mesh(g,a.sheet,a.mist,x,y-h*.85,z,w*3,w*2,1);
    for(let i=-2;i<=2;i++)a.mesh(g,a.leaf,a.cyan,x+i*w*.22,y,z,.186*w,.094*w,.23*w);
  }
  function palace(g:T.Group,x:number,y:number,z:number,r:number,evil=false){
    const castle=group(g,x,y,z);castle.scale.setScalar(r);
    if(!evil)castle.rotation.y=.36*Math.sin(z);
    for(let i=-2;i<=2;i++){
      const h=9-1.88*Math.abs(i)+(i%2===0?1.5:0),b=group(castle,i*2.5,0,Math.abs(i%2)*2);
      a.mesh(b,a.drum,evil?a.dark:a.stone,0,h*.5,0,1.46,h,1.46);
      a.mesh(b,a.spire,evil?a.dark:a.jade,0,h+2.3,0,1.96,4.9,1.96);
      a.mesh(b,a.gem,a.gold,0,h+4.92,0,.18,.89,.18);
      for(const j of [1,h-1.16,h])a.mesh(b,a.drum,a.gold,0,j,0,1.6,.21,1.6);
      for(const u of [-.5,.5])a.block(b,evil?violet:a.skyGold,u,h-2.54,1.4,.45,1.32,.14);
      if(!evil && i%2===0)a.block(b,a.flag,.86,h+4.91,0,1.78,.67,.13);
    }
    a.ring(castle,a.gold,0,4.4,3.1,1.56);
    a.mesh(castle,a.gem,evil?violet:a.cyan,0,4.4,3.1,.66,1.36,.8);
  }
  function grove(g:T.Group,x:number,y:number,z:number,h:number,blush:boolean){
    a.pool(g,x,y,z,h*.72);
    a.mesh(g,a.base,a.wood,x,y+h*.36,z,.12*h,.78*h,.11*h);
    for(let j=0;j<4;j++){
      const xx=x+h*.31*Math.cos(j*2.1),yy=y+h*(.75+.28*Math.cos(j*4));
      for(let k=0;k<3;k++){
        const leaves=a.mesh(g,a.sheet,blush?a.pink:a.emerald,xx,yy+.07*h,z,h*1.4,h*1.23,1);
        leaves.rotation.y=(k-1)*1.04;
      }
    }
  }
  const ranges:{g:T.Group;z:number}[]=[];
  for(let j=millOnly?6:0;j<9;j++){
    const start=j*64;
    const g=group(root);ranges.push({g,z:-start-23});
    for(let k=0;k<4;k++){
      const side=(j+k)%2?1:-1,id=j*4+k;
      const x=side*(20+6*Math.sin(2*id)+3*(k%2)),z=-start-k*16,y=-.4+7.46*Math.sin(id*5.45);
      if(z< -425 && side>0)continue;
      const r=4.9+1.5*Math.cos(id);
      crag(g,x,y,z,r);
      if(k===2)palace(g,x,y,z,.6+.14*Math.sin(id));
      else{
        grove(g,x,y,z,2.76,id%3===0);grove(g,x+1.89,y,z+.4,1.94,id%3!==0);
        if(k===0){
          for(const s of [-1,1])a.mesh(g,a.base,a.stone,x+s*1.85,y+2.56,z-1.9,.66,5.26,.66);
          a.ring(g,a.gold,x,y+5,z-1.9,1.87);
        }
      }
      if(k%2===0)cascade(g,x-side*r*.42,y+.15,z+r*.96,2,24);
      for(let n=0;n<4;n++)a.mesh(g,a.rock,a.rockMat,x+side*(n-2)*1.3,y-9-n*1.3,z+2*n,.6,.88,.74);
    }
    batch(g);
  }
  function trim(g:T.Group,x:number,z:number,w:number,d:number){
    a.block(g,a.rockMat,x,-1.44,z,w,2.64,d);
    a.block(g,a.grass,x,-.155,z,w,.31,d);
    const n=Math.max(1,Math.floor(d/2));
    for(let j=0;j<n;j++){
      const u=z+d*.5-d/n*(j+.5);
      a.block(g,a.path,x,-.122,u,Math.min(4.4,w),.265,d/n-.018);
      a.mesh(g,a.sheet,a.shadows,x,.024,u,w,d/n,1).rotation.x=-pi/2;
      for(const s of [-1,1]){
        const ix=x+s*w*.46;
        a.mesh(g,a.rock,a.rockMat,ix,-2.6-(j%2),u,1.3,3.1,1.56);
        if(w>5){
          a.mesh(g,a.sheet,a.flowers,ix-s*.89,.39,u,2.8,1,1);
          a.mesh(g,a.sheet,a.bush,ix,.54,u,2.3,1.43,1);
          a.mesh(g,a.sheet,a.ivy,ix,-1.12,u,2.4,2.8,1).rotation.y=s*pi/2;
          if(j%3===0)a.lantern(g,x+s*2.61,0,u);
        }
      }
    }
    for(const s of [-1,1])a.block(g,a.gold,x+s*2.08,.016,z,.058,.025,d);
  }
  const dock=group(root),garden=group(root),last=group(root);
  trim(dock,0,10,13,12);
  for(const s of [-1,1]){
    grove(dock,s*5,0,11,4,s>0);
    a.block(dock,a.jade,s*3,2.7,6,.66,5.4,.66);
    a.mesh(dock,a.spire,a.gold,s*3,5.9,6,.48,1.32,.48);
    a.mesh(dock,a.sheet,a.ribbon,s*4,3.9,6,1.9,2.8,1);
  }
  batch(dock);
  for(const b of platforms){
    const {minX,maxX,minZ,maxZ,id}=b;
    const x=(minX+maxX)*.5,z=(minZ+maxZ)*.5,w=maxX-minX,d=maxZ-minZ;
    if(id==="arch"){
      for(let i=0;i<12;i++){
        a.block(garden,a.jade,0,height+.41,-215-2*i,w,.8,1.99);
        a.mesh(garden,a.sheet,a.mosaic,0,height-.01,-215-2*i,w,2,1).rotation.x=pi/2;
        for(const s of [-1,1]){
          a.block(garden,a.gold,s*2.81,height+.06,-215-2*i,.18,.2,2);
          a.mesh(garden,a.gem,a.cyan,s*2.57,height-.28,-215-2*i,.16,.58,.16);
        }
      }
    }else if(id==="walkway")a.block(garden,a.wood,x,-.2,z,w,.4,d);
    else trim(id==="windmill"?last:garden,x,z,w,d);
  }
  for(const [x,z] of [[6,-218],[-6,-217],[-14,-214],[4,-238],[-4,-252],[7,-499],[-8,-501]]){
    grove(z< -300?last:garden,x,0,z,3.6,x<0);
  }
  for(const s of [-1,1]){
    a.mesh(garden,a.base,a.stone,3.77*s,3.91,-217,.57,7.84,.57);
    a.mesh(garden,a.sheet,a.ribbon,3.75*s,5.45,-216.46,1.02,3.86,1);
    for(const y of [.35,6.8,7.7])a.mesh(garden,a.drum,a.gold,3.77*s,y,-217,.73,.33,.73);
    a.stem(garden,a.wood,new V(s*1.84,1,-240),new V(s*1.84,.3,-244.5),.037);
    a.stem(garden,a.wood,new V(s*1.84,.3,-244.5),new V(s*1.84,1,-249),.037);
    for(const k of [240,249])a.block(garden,a.wood,s*1.84,.44,-k,.22,1.34,.22);
  }
  crag(garden,-11,9,-215,3.34);
  cascade(garden,-11,9,-210.95,4.7,19);
  batch(garden);
  const petals=[0,1].map(k=>{
    const g=group(root,0,k?height-.15:.15,k?-235:-217);
    for(let i=0;i<9;i++){
      const f=group(g);f.rotation.y=i*.698;
      a.mesh(f,a.leaf,k?a.skyGold:a.cyan,.42,0,0,.42,.14,.18).rotation.z=.42;
    }
    a.mesh(g,a.gem,a.gold,0,.33,0,.23,.43,.23);
    a.mesh(g,a.sheet,k?a.glow:a.ice,0,.28,0,2.68);
    if(k)g.rotation.z=pi;return batch(g);
  });
  const planks=boards.map(b=>{
    const g=group(root,0,-.13,(b.minZ+b.maxZ)/2);
    a.block(g,a.wood,0,0,0,3.76,.26,.97,true);
    for(const s of [-1,1])a.mesh(g,a.drum,a.gold,1.56*s,.13,0,.102,.04,.102);
    return batch(g);
  });
  const secret=group(root,-12,1.3,-213);
  a.mesh(secret,a.gem,a.cyan,0,0,0,.5,.79,.5);
  a.ring(secret,a.gold,0,0,0,.85);a.mesh(secret,a.sheet,a.ice,0,0,0,3.7);

  // A stationary mill and a physical, sagging cable, visible from both the
  // playable terrace and the tracking shot all the way to the citadel.
  const mill=group(last,-4,0,-502);
  a.mesh(mill,a.base,a.stone,0,5.1,0,2.91,10.2,2.91);
  a.mesh(mill,a.spire,supplies,0,12,0,3.13,4.85,3.13);
  for(const h of [.7,3.86,9.9]){
    const w=3.12-h*.065;
    a.mesh(mill,a.drum,a.jade,0,h,0,w,.6,w);
    a.mesh(mill,a.drum,a.gold,0,h+.34,0,w+.05,.13,w+.05);
  }
  const hub=millOnly?group(root,-4,7.46,-499.15):group(mill,0,7.46,2.85);hub.rotation.z=.59;
  for(let i=0;i<4;i++){
    const arm=group(hub);arm.rotation.z=i*pi*.5;
    a.block(arm,a.wood,0,3.52,0,.27,7.1,.26);
    a.block(arm,a.stone,.66,4.48,0,1.21,4.96,.12);
    for(const h of [2.1,3.55,5,6.45,6.89])a.block(arm,a.flag,.64,h,.12,1.38,.17,.09);
  }
  a.mesh(hub,a.drum,a.gold,0,0,.12,.9,.6,.9).rotation.x=pi/2;
  a.mesh(hub,a.gem,a.dark,0,0,.49,.68,.68,.57);
  const fortress=group(last,32,8,-538);
  crag(fortress,0,0,0,11);palace(fortress,0,0,0,1.28,true);
  const cable=new T.CatmullRomCurve3([new V(-3,1.7,-499.6),new V(0,.43,-500),new V(8,.5,-502),new V(19,-3,-516),new V(32,12,-534)]);
  a.mesh(last,new T.TubeGeometry(cable,88,.31,9,false),a.dark,0,0,0,1);
  for(let i=0;i<52;i++){
    const k=i/52,b=cable.getPointAt(k),tangent=cable.getTangentAt(k);
    a.stem(last,i%3===0?violet:a.bronze,b,b.clone().addScaledVector(tangent,.16),.339);
  }
  a.mesh(last,a.gem,a.gold,0,.54,-500,.64,.71,.58);
  a.pool(last,-4,.018,-502,4.47);batch(last);
  const spark=group(root);
  a.mesh(spark,a.leaf,violet,0,0,0,.4);a.mesh(spark,a.sheet,a.ice,0,0,0,3.8);
  const falling=group(root,18,5,-468);crag(falling,0,0,0,6);palace(falling,0,0,0,.6);batch(falling);
  const fragments=[[-6,4,-473],[-14,10,-490],[23,10,-495]].map(([x,y,z],i)=>{
    const island=group(root,x,y,z);
    crag(island,0,0,0,2.6+i*.44);grove(island,0,.05,0,2.4+i*.32,i===1);
    batch(island);return {island,y};
  });
  // Two halves pivot separately as the island's support cable gives way.
  const tethers:T.Group[]=[];
  if(millOnly){
    batch(hub);
    a.stem(root,a.dark,new V(-3,1.7,-499.6),new V(5,7,-465),.15);
    a.stem(falling,a.bronze,new V(4,.16,2),new V(5,0,3),.22);
    for(const side of [-1,1]){
      const strand=group(root,14+side*9,7,-465);
      a.stem(strand,a.dark,new V(),new V(-side*9,-1,0),.15);
      for(let i=1;i<9;i++)a.stem(strand,a.bronze,new V(-side*i,-i/9,0),
        new V(-side*(i+.18),-(i+.18)/9,0),.21);
      a.mesh(strand,a.gem,a.cyan,-side*9,-1,0,.22);
      tethers.push(batch(strand));
    }
  }
  return {cable,millView(fall:number,rotation:number){
    dock.visible=garden.visible=secret.visible=spark.visible=false;
    for(const m of [...petals,...planks])m.visible=false;
    hub.rotation.z=.59+rotation;
    tethers.forEach((strand,i)=>{
      strand.position.y=i?7-14*fall:7;
      strand.rotation.z=(i?-1:1)*ease(fall,.03,.51)*1.39;
    });
    spark.visible=fall>.015&&fall<.21;
    spark.position.set(14,6,-465);spark.scale.setScalar(2.7*(1-ease(fall,.08,.21)));
    falling.position.y=7-14*fall;falling.rotation.z=.41*fall;
    fragments.forEach(({island,y},i)=>{
      island.position.y=y-18*fall;island.rotation.z=(i===1?1:-1)*.66*fall;
    });
  },update(r:Flight,cam:T.Camera){
    const t=r.time,f=r.filmTime,z=cam.position.z;
    for(const b of ranges)b.g.visible=Math.abs(z-b.z)<107;
    water.map!.offset.y=t*.53;a.shadows.alphaMap!.offset.x=.012*Math.sin(t*.73);
    dock.visible=z> -37;garden.visible=Math.abs(z+231)<100;last.visible=z< -360;
    petals.forEach((m,k)=>{m.visible=k?r.index===2:r.index<=1;m.rotation.y=t;});
    secret.visible=garden.visible&&!r.state.secret;secret.rotation.y=t*1.86;secret.position.y=1.24+.16*Math.sin(3*t);
    planks.forEach((g,k)=>{
      const age=r.falling[k];g.visible=garden.visible&&age<1.6;
      g.rotation.set(.54*age,k*.015,Math.sin(k+1)*2*age);g.position.y=-.13-9*age*age;
    });
    spark.visible=last.visible;
    const u=r.movie==="reckoning"?.29+.71*ease(f,9.39,13.24):t*.16%1;
    spark.position.copy(cable.getPointAt(u));spark.quaternion.copy(cam.quaternion);
    const collapse=r.movie==="reckoning" || r.stage==="complete";
    const fallTime=collapse?f-11.3:f;
    falling.visible=r.movie==="departure"&&f<6 || collapse && f>13.23;
    fragments.forEach(({island,y},i)=>{
      island.visible=collapse&&f>13.23;
      const drop=ease(f,13.12+.3*i,17.07+.46*i);
      island.position.y=y-18*drop;island.rotation.z=(i===1?1:-1)*.66*drop;
    });
    falling.position.y=7-ease(fallTime,2,6.5)*14;falling.rotation.z=ease(fallTime,2,7)*.41;
  }};
}

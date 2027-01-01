import * as T from "three";
import { batch,group,pi } from "../level5/art";
import { paint } from "../level4/trailArt";
import { arena,birdLane,bridges,ceiling,covers,ends,flight,gaps,gates,gaze,height,hurdle,
  partitions,rails,rotating,rush,seals,spacing,stations,symbols,water,type Stage } from "./route";
import type { BelowArt } from "./palace";
import type { BelowRun } from "./run";

// A few reusable street sections, with distant quarters culled as the camera travels.
function avenue(g:T.Group,a:BelowArt,stage:Stage){
  const section=stage==="hunt"?18:16;
  const blocks=Array.from({length:Math.ceil((ends[stage]+6)/section)},(_,k)=>{
    const s=section*k+section/2-5;
    const chunk=group(g,0,0,-s);
    for(const h of ceiling(stage)?[0,height]:[0]){
      const tile=group(chunk,0,h,0);if(h)tile.rotation.z=pi;
      a.block(tile,a.road,0,-.51,0,20,1,section);
      for(const d of [-1,1]){
        a.block(tile,a.gold,d*9.75,.16,0,.42,.38,section);
        a.block(tile,a.blue,d*9.5,.16,0,.085,.12,section);
        if(!h)for(const z of [-5.3,2.7])a.lantern(tile,d*9.36,.04,z);
      }
    }
    const high=stage==="maze"||stage==="thief"||arena(stage);
    for(const d of [-1,1]){
      const x=d*(high?10.5:11.6);
      a.mesh(chunk,a.thin,a.indigo,x,2,-4,1.08,17,1.08);
      for(const y of [.46,1.25,6.55,7.65])a.mesh(chunk,a.thin,a.gold,x,y,-4,1.29,.22,1.29);
      a.mesh(chunk,a.spire,a.royal,x,12,-4,1.58,5.2,1.58);
      a.mesh(chunk,a.gem,a.skyGold,x,14.76,-4,.19,.65,.19);
      if(stage==="city"||stage==="thief"){
        // Gold-framed shopfronts and hanging awnings between the towers.
        const shop=group(chunk,11.6*d,0,2.3);shop.rotation.y=-d*pi/2;
        a.block(shop,a.indigo,0,3,0,8.3,7,2);
        a.block(shop,a.gold,0,6.13,0,8.9,.22,2.2);
        for(let j=-3;j<=3;j++){
          a.block(shop,j%2?a.royal:a.lilac,j*1.17,3.5,1.68,1.14,.25,2.2).rotation.x=.33;
          a.block(shop,j%2?a.royal:a.lilac,j*1.17,2.92,2.69,1.14,.53,.1);
          a.block(shop,a.skyGold,j*1.17,2.64,2.69,1.14,.08,.12);
          a.block(shop,j%2?a.skyGold:a.blue,j*1.1,4.9,1.01,.47,1.12,.13);
          a.mesh(shop,a.gem,a.skyGold,j*1.1,5.46,1.02,.24,.44,.07);
        }
        for(const x of [-3,0,3]){
          a.mesh(shop,a.leaf,a.ember,x,2,2.25,.34,.47,.34);
          a.mesh(shop,a.sheet,a.glow,x,2,2.41,2.52);
          a.block(shop,a.gold,x,2.47,2.25,.06,.82,.06);
        }
      }
      if(stage==="hunt"){
        const rubble=group(chunk,d*9.24,0,3);
        rubble.rotation.z=d*.37;
        for(let j=0;j<5;j++){
          a.mesh(rubble,a.rock,a.indigo,0,j*1.65,0,1.34,1.25,1.58);
          a.mesh(rubble,a.gem,a.flame,-d*.58,j*1.65,.78,.16,1.26,.13);
        }
      }
      if(k%3===0&&stage!=="hunt")a.statue(chunk,12.7*d,3,d);
      else a.spireCity(chunk,d*17,-1.4,1,7+k*4%9);
      if(k%2===1)a.spireCity(chunk,d*21,24,0,10,true);
      if(k%3!==1){
        a.mesh(chunk,a.sheet,a.flow,16*d,0,-6,4.12,39).rotation.y=-d*.66;
        a.mesh(chunk,a.sheet,a.ice,15.2*d,.55,-5,8,11);
      }
      for(let j=0;j<4;j++){
        const x=d*(9.26+(j%3)*.27);
        a.mesh(chunk,a.gem,j%2?a.moon:a.rail,x,.32+j*.16,-j*.67,.23,.54+j*.21,.3).rotation.z=d*.34;
      }
    }
    return {s,chunk:batch(chunk)};
  });
  return (s:number)=>blocks.forEach(o=>o.chunk.visible=o.s-s> -27&&o.s-s<66);
}

function gauntlet(g:T.Group,a:BelowArt,stage:Stage){
  const fall=stage==="fall",stride=spacing(stage);
  const pass=Array.from({length:flight.length},(_,k)=>{
    const s=(k+.68)*stride;
    const root=group(g,0,0,-s),moving=group(root),fixed=group(root);
    if(fall){
      const rim=group(moving,0,1,0);
      a.ring(rim,a.indigo,0,0,0,12.3);
      a.ring(rim,a.gold,0,0,0,11.6);
      for(let j=0;j<16;j++){
        const op=group(rim);op.rotation.z=pi*j/8;
        a.block(op,a.indigo,0,13,0,4.8,2.58,5.6);
        a.block(op,a.gold,0,11.74,.5,1,.41,2.72);
        a.mesh(op,a.gem,a.moon,0,11.25,1,.39,.8,.44);
        if(j%2)a.mesh(op,a.rock,a.lilac,0,10.4,-6,.7+j%4,1.73,1.28);
      }
      for(const side of [-1,1]){
        const edge=flight[k]+side*2.95;
        a.block(fixed,a.indigo,edge+side*6.5,1,0,13,4.1,1.15);
        for(let j=0;j<7;j++)a.mesh(fixed,a.rock,a.lilac,edge+side*(1.1+j*1.65),.78+.45*Math.sin(j*3.6),.57,1.23,2.2,1.2);
        a.block(fixed,a.flame,edge,1,.96,.13,4.5,.1);
      }
      a.ring(fixed,a.skyGold,flight[k],1,.21,2.91);
      a.ring(fixed,a.cyan,flight[k],1,.18,2.72);
      a.mesh(fixed,a.sheet,a.glow,flight[k],1,.1,7);
      for(let j=0;j<12;j++){
        const d=group(fixed,flight[k],1,0);d.rotation.z=pi*j/6;
        a.mesh(d,a.gem,a.skyGold,0,2.9,.33,.12,.34,.12);
      }
    }else{
      const h=hurdle[k];
      if(h==="shift")bars(fixed,a,0,5);
      else if(h==="jump"){
        for(let j=-15;j<=15;j++)a.mesh(fixed,a.spire,a.flame,j*.56,.34,0,.33,.83,.31);
        a.block(fixed,a.ember,0,.07,0,18,.09,.46);
      }else{
        const side=h==="left"?1:-1;
        for(let j=0;j<6;j++){
          a.mesh(fixed,a.rock,a.indigo,(j*1.8-.48)*side,1.48,0,1.1,1.8,1.55);
          a.mesh(fixed,a.gem,a.flame,(j*1.8-.48)*side,1.57,1.45,.11,.88,.12);
        }
        a.block(fixed,a.flame,3.75*side,.1,1.63,10.3,.1,.25);
        a.ring(fixed,a.skyGold,-4.6*side,1.64,.4,1.93);
      }
    }
    batch(fixed);batch(moving);return {root,moving,s};
  });
  return (r:BelowRun)=>pass.forEach(({root,moving,s},k)=>{
    root.visible=!r.movie&&s-r.s>-.48&&s-r.s<80;
    if(root.visible)moving.rotation.z=k*.86+Math.sin(r.t*.61+k)*.22;
  });
}
function bars(g:T.Group,a:BelowArt,s:number,h:number){
  for(let x=-9;x<=9;x++){
    a.block(g,a.rail,x,h/2,-s,.12,h,.13);
    a.mesh(g,a.gem,a.moon,x,h*.52,-s,.22,.53,.23);
  }
  a.block(g,a.veil,0,h/2,-s,18,h,.02);
  a.block(g,a.gold,0,h,-s,19,.34,.57);
}

function glyph(index:number){
  const map=paint(384,128,c=>{
    c.fillStyle="#160e35";c.roundRect(3,3,378,122,40);c.fill();
    c.strokeStyle="#ffd084";c.lineWidth=6;c.stroke();
    c.font="bold 65px Georgia";c.textAlign="center";c.fillStyle="#ffdf8c";c.fillText(symbols[index],192,85);
  });
  return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
}

export function streets(root:T.Group,a:BelowArt,stage:Stage){
  const fall=stage==="fall";
  const road=fall?null:avenue(root,a,stage);
  const chase=rush(stage)?gauntlet(root,a,stage):null;
  const fixed=group(root);
  if(!arena(stage)&&!rush(stage))a.archway(fixed,-ends[stage]-1);
  if(stage==="city"){
    for(const s of gaps){
      a.mesh(fixed,a.sheet,a.flow,0,.045,-s,20,1.72).rotation.x=-pi/2;
      for(const d of [-1,1])a.block(fixed,a.flame,0,.06,-s+d*.87,20,.09,.075);
    }
  }
  const screens=(stage==="city"?water:stage==="maze"?gates:[]).map(s=>{
    const part=group(root);bars(part,a,s,stage==="maze"?height:5);batch(part);return {s,part};
  });
  const dividers=stage==="maze"?partitions.map(([x,s])=>{
    const part=group(root,x,0,-s);
    a.block(part,a.indigo,0,height/2,0,12,height,.79);
    for(const y of [.25,7.75])a.block(part,a.gold,0,y,.2,12,.28,.63);
    for(let j=-5;j<=5;j+=2){
      a.block(part,a.royal,j,4,.4,1.82,6.9,.2);
      a.mesh(part,a.gem,a.lilac,j,4,.5,.92,3.36,.11);
      a.mesh(part,a.gem,a.moon,j,4,.63,.21,1.16,.15);
    }
    const sign=Math.sign(x);
    for(const d of [-1,1])a.block(part,a.skyGold,-5.6*sign,4+d*.46,.62,.18,1.3,.15).rotation.z=-sign*d*.72;
    return {s,part:batch(part)};
  }):[];
  const shelters:{s:number;part:T.Group}[]=[];
  const wheel=stage==="watch"?group(root):null;
  const ray=group(root);
  const shade=group(root);
  if(wheel){
    a.mesh(wheel,a.leaf,a.ink,0,0,0,4.7,2.3,1.8);
    a.ring(wheel,a.gold,0,0,0,3.52);
    a.mesh(wheel,a.leaf,a.flame,0,0,1,2.3,1.7,1.3);
    a.mesh(wheel,a.leaf,a.ink,0,0,2,.55,1.5,.52);
    a.mesh(wheel,a.sheet,a.red,0,0,2.62,9);
    for(let j=0;j<16;j++){
      const rim=group(wheel);rim.rotation.z=j*pi/8;
      a.mesh(rim,a.gem,a.gold,0,3.73,0,.28,1,.31);
    }
    batch(wheel);
    a.mesh(ray,a.spire,a.beam,0,4,-10,3,21,3).rotation.x=-1.2;
    a.block(ray,a.beam,0,.08,0,4.92,.044,35);
    for(const x of [-2.45,2.45])a.block(ray,a.flame,x,.09,0,.055,.05,35);
    for(const [x,s] of covers){
      const part=group(root);
      a.block(part,a.indigo,x,1.62,-s,4.48,3.24,.47);
      a.block(part,a.gold,x,3.35,-s,4.55,.21,.6);
      a.block(fixed,a.light,x,.1,-s+2.8,4.5,.03,5);
      a.mesh(part,a.gem,a.cyan,x,1.74,-s+.35,.51,.9,.21);
      a.ring(part,a.gold,x,1.74,-s+.41,1.13);
      for(const d of [-1,1]){
        a.block(part,a.lilac,x+d*1.89,1.58,-s+.32,.38,3.14,.41);
        a.mesh(part,a.gem,a.skyGold,x+d*1.89,3.52,-s+.31,.24,.56,.24);
      }
      shelters.push({s,part:batch(part)});
    }
    for(const s of bridges)a.block(fixed,a.beam,0,.04,-s,18,.032,6.3);
    a.disk(shade,a.ink,0,.13,0,2.12);
    a.ring(shade,a.blue,0,.15,0,2.12,true);
  }
  if(stage==="maze")for(const [x,s] of rails){
    a.block(fixed,a.royal,x,height/2,-s,.35,height,4.1);
    for(let j=0;j<8;j++){
      for(const d of [-1,1])a.block(fixed,a.moon,x-.22*Math.sign(x),j+.48,-s+d*.49,.09,.13,1.2).rotation.x=d*.56;
    }
    a.ring(fixed,a.moon,x, .1,-s,1.85,true);
  }
  const traps=stage==="maze"?seals.map(([,s])=>{
    const g=group(root,0,4,-s+6);
    a.block(g,a.flame,0,0,0,.18,8,.25);
    a.block(g,a.beam,0,0,0,1.97,8,.22);
    for(const y of [-3.69,3.69])a.mesh(g,a.gem,a.ember,0,y,0,1,.89,1);
    return batch(g);
  }):[];
  const nodes=(stations[stage]??[]).map(([x,s],k)=>{
    const high=stage==="maze"&&k%2===0;
    const node=group(root,x,high?height:0,-s);
    if(high)node.rotation.z=pi;
    const base=group(node);
    a.mesh(base,a.thin,a.ink,0,.09,0,1.45,.18,1.45);
    a.ring(base,a.gold,0,.22,0,1.41,true);
    a.ring(base,a.lilac,0,.24,0,1.22,true);
    if(stage==="thief")a.mesh(base,a.sheet,glyph(k),0,2.96,0,3.62,1.21);
    const light=a.ring(node,a.skyGold,0,.24,0,1.88,true);
    const star=a.mesh(node,a.gem,a.skyGold,0,1.55,0,.52,.88,.52);
    const flare=a.mesh(node,a.sheet,a.glow,0,1.5,0,4.6);
    const beam=a.mesh(node,a.thin,a.light,0,2.4,0,.18,4.75,.18);
    const mark=a.mesh(node,a.spire,a.ivory,0,3.12,0,.28,.52,.28);mark.rotation.z=pi;
    batch(base);return {star,light,flare,beam,mark,node,s};
  });
  batch(fixed);
  return (r:BelowRun)=>{
    const s=r.s,t=r.t;
    road?.(s);chase?.(r);
    for(const list of [screens,dividers,shelters])for(const q of list)q.part.visible=q.s>s-.23&&q.s<s+48;
    if(wheel){
      wheel.position.set(gaze(r.clock),6.75,-s-21);ray.position.set(gaze(r.clock),0,-s);
      shade.position.set(birdLane(s),0,-s);
    }
    traps.forEach((trap,j)=>trap.position.x=rotating(r.clock,j));
    nodes.forEach(({star,light,flare,beam,mark,node,s:z},k)=>{
      const active=k===r.step,done=k<r.step;
      node.visible=!r.movie||stage!=="thief";node.visible&&=stage==="thief"||z>s-4&&z<s+49;
      const guide=stage!=="thief"&&active;
      light.material=star.material=done?a.cyan:guide?a.skyGold:a.rail;
      star.position.y=1.52+.19*Math.sin(t*2.8+k);
      star.rotation.y=t*1.52;star.visible=!done;
      flare.visible=beam.visible=guide;
      mark.visible=active&&stage!=="thief";mark.position.y=3.02+.18*Math.cos(t*4);
    });
  };
}

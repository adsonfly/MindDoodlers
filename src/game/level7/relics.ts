import * as T from "three";
import { batch, ease, group, pi, V } from "../level5/art";
import type { ForgeArt } from "./foundry";
import type { MillRun } from "./mill";
import { brakes, ceiling, chains, chainPhase, circuit, exits, freeWindow, locks, target, type Room } from "./route";

export function stations(root:T.Group,a:ForgeArt,room:Room){
  const core=room==="core",trap=room==="rescue",flip=room==="gravity";
  const list=core?circuit:trap?chains:flip?locks:brakes;
  const marker=group(root);
  a.mesh(marker,a.gem,a.ivory,0,0,0,.23,.49,.23);
  a.mesh(marker,a.sheet,a.glow,0,0,0,2.6);
  const arrow=group(root);
  for(const sign of [-1,1])a.block(arrow,a.skyGold,sign*.19,0,-1.56,.53,.052,.13).rotation.y=-sign*.67;
  const items=list.map(([x,s],i)=>{
    const top=flip&&i%2===0;
    const base=group(root,x,top?ceiling:0,-s);
    if(top)base.rotation.z=pi;
    a.mesh(base,a.drum,a.dark,0,.08,0,1.14,.16,1.14);
    a.ring(base,a.gold,0,.19,0,1.03,true);
    const ring=a.ring(base,a.cyan,0,.09,0,1.7,true);
    const dial=group(base,0,.22,0);
    a.mesh(dial,a.base,a.bronze,0,.3,0,.56,.63,.56);
    a.mesh(dial,a.drum,a.gold,0,.63,0,.58,.19,.58);
    const stone=a.mesh(dial,a.gem,a.cyan,0,1.03,0,.39,.68,.39);
    const glow=a.mesh(dial,a.sheet,a.ice,0,1,.13,2.9);
    const line=group(root,x,core?.37:1.19,-s);
    if(core){
      a.block(dial,a.skyGold,0,.13,-1.16,.16,.12,.93);
      a.mesh(dial,a.spire,a.skyGold,0,.13,-1.78,.38,.72,.38).rotation.x=-pi/2;
      const [nx,ns]=list[i+1]??[0,23];
      const len=Math.hypot(nx-x,ns-s);
      line.rotation.y=-target[i]*pi/2;
      a.block(line,a.aqua,0,0,-len/2,.13,.13,len);
      a.block(line,a.glass,0,0,-len/2,.42,.42,len);
      const pipe=group(root,x,.055,-s);pipe.rotation.y=line.rotation.y;
      a.block(pipe,a.dark,0,0,-len/2,.56,.075,len);
      for(const sign of [-1,1])a.block(pipe,a.gold,.32*sign,0,-len/2,.068,.12,len);
    }else if(trap){
      const b=new V(-x,2.1,s-13);
      for(let j=0;j<15;j++){
        const pt=b.clone().multiplyScalar(j/15);
        a.ring(line,j%2?a.ember:a.gold,pt.x,pt.y,pt.z,b.length()/23).rotation.y=j%2?1.23:0;
      }
      batch(line);
    }else{
      const gate=group(line,-x,-1.19,-2.5);
      for(const sign of [-1,1]){
        a.block(gate,a.bronze,sign*4.85,3.5,0,.39,7,.64);
        a.block(gate,a.gold,sign*4.85,3.5,.34,.086,7,.08);
      }
      for(let j=0;j<10;j++)a.block(gate,a.aqua,0,.38+j*.71,0,9.5,.062,.077);
      a.block(gate,a.glass,0,3.5,0,9.5,7,.066);
      batch(line);
    }
    return {base,dial,stone,glow,line,ring,top};
  });
  const cage=group(root,0,0,-13);
  if(trap){
    const g=cage;
    a.gear(g,0,3,-1.5,4.3);
    a.ring(g,a.ember,0,3,.1,2.33);
    a.mesh(g,a.leaf,a.glass,0,3,0,2.35);
  }
  if(core){
    a.stem(root,a.aqua,new V(0,.19,-.5),new V(0,.19,-4),.075);
    a.mesh(root,a.gem,a.cyan,0,.19,-.5,.17);
    const altar=group(root,0,0,-23);
    a.gear(altar,0,3,0,3.66);
    a.mesh(altar,a.gem,a.cyan,0,3,1,1.2,2,1.2);
    a.mesh(altar,a.sheet,a.ice,0,3,1.5,8);
  }
  return (r:MillRun)=>{
    const n=core?r.energy:r.step;
    const [x,s]=list[n]??[0,exits[room]];
    arrow.visible=(trap||core)&&!r.movie&&!r.near([x,s],2.25);
    arrow.position.set(r.p.pos.x,.18,r.p.pos.z);
    arrow.rotation.y=Math.atan2(r.p.pos.x-x,s-r.s);
    cage.visible=trap&&n<3;
    if(trap&&r.movie==="snare")cage.scale.setScalar(ease(r.filmTime,2.24,2.77));else cage.scale.setScalar(1);
    items.forEach(({base,dial,stone,glow,line,ring,top},i)=>{
      const live=i===n,done=i<n;
      const ready=live&&(!trap||freeWindow(r.roomTime,i));
      const close=r.near(list[i],1.14);
      dial.scale.y=close?.15:1;
      glow.visible=(ready||done)&&!close;
      stone.material=done?a.cyan:ready?a.skyGold:trap?a.ember:a.iron;
      dial.rotation.y=core?-r.state.turns[i]*pi/2:r.time;
      ring.visible=live;ring.material=ready?a.skyGold:a.ember;
      ring.scale.setScalar(trap?1.05+4.2*Math.max(0,Math.abs(chainPhase(r.roomTime,i)-.5)-.2):1.64+.12*Math.cos(r.time*4));
      line.visible=core?done:!done;
      if(trap&&r.movie==="snare")line.scale.setScalar(ease(r.filmTime,2.3,2.78));else line.scale.setScalar(1);
      if(live)marker.position.copy(base.position).add(new V(0,(top?-1:1)*(2.62+.22*Math.sin(r.time*4)),0));
    });
    if(n===list.length)marker.position.set(0,2.9,-exits[room]);
  };
}

export function warden(root:T.Group,a:ForgeArt){
  const body=group(root,0,5,-19),shell=group(body);
  const hands=[-1,1].map(sign=>{
    const gauntlet=group(root);
    a.mesh(gauntlet,a.base,a.midnight,0,.08,0,1.84,3.68,1.84);
    for(const y of [-1.47,.12,1.31])a.mesh(gauntlet,a.drum,a.gold,0,y,0,1.85,.24,1.85);
    for(let k=-1;k<3;k++){
      const x=k*.79-.38;
      a.block(gauntlet,a.iron,x,-.6,1.57,.75,1.72,1,true);
      a.block(gauntlet,a.ember,x,-.6,2.08,.48,.104,.05);
    }
    a.block(gauntlet,a.bronze,-sign*1.66,.17,.84,1.26,1.1,1.7,true);
    a.mesh(shell,a.rock,a.iron,sign*3.15,.97,-.11,2.24,1.95,2);
    a.mesh(shell,a.rock,a.gold,sign*3.15,1.58,-.11,2.36,1.66,2.09);
    a.ring(shell,a.ember,sign*3.16,1.14,1.89,.82);
    for(let i=0;i<5;i++){
      const wing=group(shell,sign*(3+i*.34),1.3-i*.62,-1.9);
      wing.rotation.z=-sign*(.66+i*.36);
      a.mesh(wing,a.gem,a.gold,0,3.15,0,.89,3.91,.42);
      a.mesh(wing,a.gem,a.jade,0,3,.19,.66,3.4,.42);
      a.block(wing,a.skyGold,0,3.34,.61,.058,4.79,.08);
    }
    return batch(gauntlet);
  });
  a.mesh(shell,a.base,a.midnight,0,-.66,0,3.64,5.38,2.3).rotation.z=pi;
  for(let k=0;k<3;k++)a.mesh(shell,a.base,k===0?a.gold:a.iron,0,-2.4+k*.82,0,2.49+.37*k,.81,2).rotation.z=pi;
  a.mesh(shell,a.rock,a.bronze,0,3,0,2.21,2.22,1.86);
  a.block(shell,a.midnight,0,3.18,1.58,3.58,1.49,.94,true);
  a.mesh(shell,a.gem,a.ember,0,3.25,2.09,1.39,.29,.14);
  a.mesh(shell,a.gem,a.ivory,0,3.25,2.14,.23,.47,.13);
  for(const sign of [-1,1]){
    a.block(shell,a.gold,.94*sign,3.94,1.96,2.11,.51,.68,true).rotation.z=sign*.24;
    a.mesh(shell,a.spire,a.gold,sign*1.73,4.62,0,.63,3,.67).rotation.z=-sign*.42;
  }
  a.mesh(shell,a.gem,a.gold,0,4.2,1.74,.57,1.22,.67);
  a.ring(shell,a.gold,0,0,2.32,1.94);
  batch(shell);
  const halo=a.gear(body,0,1.2,-2.28,6.48);
  const plates=a.gear(body,0,0,2.28,1.72);
  const core=a.mesh(body,a.gem,a.ember,0,0,2.73,.89,1.46,.74);
  const flare=a.mesh(body,a.sheet,a.ice,0,0,3.53,6);
  const reticle=group(root),lanes=group(root);
  a.mesh(reticle,a.drum,a.danger,0,.105,0,2.75,.01,2.75);
  const circle=a.ring(reticle,a.ember,0,.14,0,2.75,true);
  for(const x of [-5,0,5]){
    a.block(lanes,a.danger,x,.106,0,2.72,.01,18);
    for(const sign of [-1,1])a.block(lanes,a.ember,x+sign*1.36,.135,0,.082,.03,18);
  }
  const wave=a.block(root,a.ember,0,.24,0,20,.4,.27);
  const strike=group(root);
  for(const x of [-5,0,5])a.mesh(strike,a.spire,a.ember,x,5,0,1.15,10,1.15);
  const bolt=group(root);
  for(let k=0;k<12;k++){
    const node=(n:number)=>new V(n===0||n===12?0:.078*Math.sin(n*16),n/12,.035*Math.sin(n*9));
    a.stem(bolt,k%2?a.aqua:a.ivory,node(k),node(k+1),.012);
  }
  batch(bolt);
  const reflected=bolt.clone();
  root.add(reflected);
  const bullet=a.mesh(root,a.gem,a.skyGold,0,0,0,.28);
  a.mesh(bullet,a.sheet,a.glow,0,0,0,7);
  return (r:MillRun,hero:T.Vector3,bird:T.Vector3)=>{
    const b=r.boss,f=r.filmTime,t=r.time;
    const sleep=r.movie==="awaken"?1-ease(f,1.8,5):0;
    const end=r.movie==="dawn"?ease(f,2.5,4.8):0;
    body.position.y=5+.22*Math.sin(t*1.6)-sleep*4-end*8;
    body.rotation.x=sleep*.28+end*.9;body.rotation.z=b.hit*Math.sin(t*52)*.18;
    halo.rotation.z=t*.29;plates.rotation.z=-t*(b.open?2:.4);plates.visible=!b.final;
    flare.visible=!!b.open||b.final;
    core.rotation.y=t*2;core.material=b.hit||b.final?a.ivory:b.open?a.cyan:a.ember;
    const signal=!!(b.warning||b.impact);
    reticle.visible=signal&&b.strike==="fist";lanes.visible=strike.visible=signal&&b.strike==="fork";
    wave.visible=signal&&b.strike==="wave";
    reticle.position.set(b.x,0,-b.s);circle.scale.setScalar(2.75*(b.warning?b.warning/b.windup:1));
    lanes.position.set(b.x,0,-7);strike.position.set(b.x,0,-7);strike.visible=lanes.visible&&!!b.impact;
    wave.position.z=b.warning?-14:.15;
    wave.position.y=.19+.06*Math.cos(t*25);
    wave.scale.z=b.warning?.3:28;
    hands.forEach((g,i)=>{
      const side=i*2-1;
      g.position.set(side*5.62,body.position.y-1+.31*Math.sin(t*2+i),-15);
      if(side===b.hand&&reticle.visible){
        const up=ease(1-b.warning/b.windup,0,.62),down=ease(b.warning,0,.31);
        g.position.lerp(new V(b.x,1.8+down*7.6,-b.s),up*(b.impact?ease(b.impact,0,.33):1));
      }
    });
    const dest=new V(0,body.position.y,-16);
    reflected.visible=b.counter>.86;
    if(reflected.visible){
      reflected.position.copy(hero).y+=1.35;
      const link=bird.clone().sub(reflected.position);
      reflected.scale.setScalar(link.length());
      reflected.quaternion.setFromUnitVectors(new V(0,1,0),link.normalize());
      reflected.rotateY(t*24);
    }
    bolt.visible=b.lightning>6.35||b.counter>.68||r.movie==="dawn";
    if(bolt.visible){
      bolt.position.copy(bird);bolt.scale.setScalar(bird.distanceTo(dest));
      bolt.quaternion.setFromUnitVectors(new V(0,1,0),dest.clone().sub(bird).normalize());
      bolt.rotateY(t*17);
    }
    bullet.visible=b.fire>.12||r.movie==="dawn";
    bullet.position.copy(hero).add(new V(0,1,0)).lerp(dest,r.movie==="dawn"?ease(f,0,2.5):( .35-b.fire)/.23);
    bullet.scale.setScalar(r.movie==="dawn"?1+ease(f,0,2.6)*2:.28);
  };
}

// The opened vault under the turbine. Two sliding shutters frame a mechanical iris.
export function vault(root:T.Group,a:ForgeArt){
  const back=group(root);
  a.block(back,a.midnight,0,0,-3,62,39,.8);
  const iris=group(root);
  for(let i=0;i<4;i++)a.ring(back,i%2?a.bronze:a.gold,0,0,-1,5+i*1.31);
  a.mesh(iris,a.leaf,a.scarlet,0,0,-.95,5.32,3.82,1.69);
  a.mesh(iris,a.leaf,a.ember,0,0,.42,3.52,3.29,.56);
  for(let i=0;i<48;i++){
    const spoke=group(iris);spoke.rotation.z=i*pi/24;
    a.mesh(spoke,a.gem,i%3?a.skyGold:a.bronze,0,2.45,.79,.108,.54+.36*Math.sin(i*13),.06);
  }
  a.mesh(iris,a.leaf,a.midnight,0,0,.96,1.58,3.51,.42);
  a.mesh(iris,a.leaf,a.ivory,-.79,1.2,1.39,.41);
  a.mesh(iris,a.sheet,a.glint,-.79,1.2,1.46,3.32);
  const lids=[-1,1].map(s=>{
    const lid=group(root);a.block(lid,a.iron,0,5*s,1.61,26,10,.66);
    a.block(lid,a.gold,0,.1*s,2.01,26,.2,.14);
    for(let i=-5;i<=5;i++)a.block(lid,a.midnight,i*2.32,5*s,2,2.16,9.24,.25);
    return batch(lid);
  });
  const sigil=group(root,0,.35,2.38);
  a.block(sigil,a.flag,-1.98,0,0,2.4,3.58,.14);
  a.block(sigil,a.midnight,-1.98,0,.12,1.23,1.23,.05).rotation.z=pi/4;
  a.mesh(sigil,a.sheet,a.chart,1.41,0,0,4.4);
  const points=[[-1.36,.55],[-.78,1.17],[.78,1.17],[1.36,.55],[0,-1.23],[-1.36,.55],[1.36,.55]];
  const at=(i:number)=>new V(1.41+points[i][0],points[i][1],.21);
  for(let i=1;i<points.length;i++)a.stem(sigil,a.skyGold,at(i-1),at(i),.048);
  for(const k of [1,2])a.stem(sigil,a.skyGold,at(k),at(4),.045);
  batch(back);batch(sigil);batch(iris);
  return (f:number)=>{
    const u=ease(f,21.3,23.3);
    iris.scale.y=.05+u*.95;iris.position.x=.67*(1-ease(f,23.4,24.05));
    sigil.position.y=.35+u*5;
    lids.forEach((g,k)=>g.position.y=(k*2-1)*4.72*u);
  };
}

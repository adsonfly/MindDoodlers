import * as T from "three";
import { batch, GateArt, group, lit, pi, solid, V } from "../level5/art";
import { paint } from "../level4/trailArt";
import type { MillRun } from "./mill";
import { beamX, bladeS, ceiling, exits, layout,
  pendulums, presses, pressHeight, pressPhase, saws, swing, type Room } from "./route";

export class ForgeArt extends GateArt {
  ember=lit(0xff5234);
  aqua=lit(0x28e1e8);
  ivory=lit(0xfffae2);
  iron=solid(0x395270,undefined,.33);
  // Riveted, enamelled deck panels. One repeat tiles a four-metre square.
  tile=solid(0xffffff,paint(512,512,(c,rand)=>{
    c.fillStyle="#171f36";c.fillRect(0,0,512,512);
    for(let i=0;i<4;i++){
      const x=i%2*256,y=Math.floor(i/2)*256;
      const light=c.createLinearGradient(x,y,x+244,y+256);
      light.addColorStop(0,"#728699");light.addColorStop(.43,"#4a687f");light.addColorStop(1,"#394761");
      c.fillStyle=light;c.fillRect(x+2,y+2,252,252);
      c.strokeStyle="#abcac844";c.lineWidth=3;c.strokeRect(x+9,y+9,238,238);
      for(const u of [21,235])for(const v of [21,235]){
        c.fillStyle="#1e354e";c.beginPath();c.arc(x+u,y+v,6,0,2*pi);c.fill();
        c.fillStyle="#ebc084";c.beginPath();c.arc(x+u,y+v-1,3.7,0,2*pi);c.fill();
      }
    }
    for(let i=0;i<3600;i++){c.fillStyle=i%2?"#fff1":"#13263222";c.fillRect(rand()*512,rand()*512,rand()*13,1);}
  }),.14);
  medallion=new T.MeshBasicMaterial({map:paint(1024,1024,c=>{
    c.translate(512,512);
    c.fillStyle="#19364b";c.beginPath();c.arc(0,0,501,0,2*pi);c.fill();
    for(const r of [492,482,405,388,302,126,108,62]){
      c.strokeStyle=r===388?"#99ebf1":"#d9a257";c.lineWidth=r%2?11:4;
      c.beginPath();c.arc(0,0,r,0,2*pi);c.stroke();
    }
    for(let i=0;i<72;i++){
      c.rotate(pi/36);c.fillStyle=i%3?"#738398":"#edc073";
      c.fillRect(-4,418,8,i%3?23:49);
      if(i%6===0){
        c.beginPath();c.moveTo(0,370);c.lineTo(56,154);c.lineTo(0,114);c.lineTo(-56,154);c.closePath();
        c.stroke();c.fillStyle=i%18?"#26667a":"#da994c";c.fill();
      }
    }
  }),transparent:true,opacity:.88,depthWrite:false});
  constructor(){
    super();this.tile.map!.wrapS=T.RepeatWrapping;this.tile.map!.repeat.x=3;
  }
  midnight=solid(0x11192f);
  scarlet=solid(0xca3721);
  danger=new T.MeshBasicMaterial({color:0xff3520,transparent:true,opacity:.4,depthWrite:false});
  glass=new T.MeshBasicMaterial({color:0x61dfff,transparent:true,opacity:.19,depthWrite:false,side:T.DoubleSide});
  wheel(){
    const o=new T.Group();
    this.ring(o,this.gold,0,0,0,.89);this.ring(o,this.bronze,0,0,0,.75);
    this.ring(o,this.skyGold,0,0,.08,.72);
    for(let i=0;i<20;i++){
      const g=group(o);g.rotation.z=i*pi/10;
      this.block(g,this.bronze,0,.86,0,.28,.19,.24);
      this.block(g,this.gold,0,.98,0,.13,.19,.22);
      if(i%2===0){
        this.block(g,this.bronze,0,.42,0,.094,.76,.18);
        this.mesh(g,this.drum,this.gold,0,.81,.136,.04,.04,.04).rotation.x=pi/2;
      }
    }
    this.mesh(o,this.drum,this.iron,0,0,0,.29,.48,.29).rotation.x=pi/2;
    this.ring(o,this.gold,0,0,.24,.24);
    this.mesh(o,this.gem,this.cyan,0,0,.28,.125);
    return batch(o);
  }
  cog=this.wheel();
  gear(g:T.Group,x:number,y:number,z:number,r:number){
    const o=this.cog.clone();o.position.set(x,y,z);o.scale.setScalar(r);g.add(o);return o;
  }
  arch(g:T.Group,x:number,y:number,z:number,size=1){
    const gate=group(g,x,y,z);gate.scale.setScalar(size);
    this.block(gate,this.midnight,0,2,-.52,5.3,4.6,.86);
    this.mesh(gate,this.drum,this.midnight,0,4,-.5,2.65,.9,2.65).rotation.x=pi/2;
    for(const s of [-1,1]){
      this.block(gate,this.gold,s*2.55,2,0,.4,4,.55);
      this.block(gate,this.cyan,s*2.25,2,.08,.07,4,.1);
      this.block(gate,this.jade,s*3,2.6,0,.66,5.2,.72);
      this.mesh(gate,this.spire,this.gold,s*3,5.8,0,.53,1.5,.53);
      this.lantern(gate,s*2.86,0,1);
    }
    for(let i=0;i<=18;i++){
      const b=group(gate,0,4,0);b.rotation.z=pi*(i/18-.5);
      this.block(b,this.gold,0,2.5,0,.406,.43,.46);
      this.block(b,this.cyan,0,2.25,0,.39,.08,.16);
    }
    this.mesh(gate,this.sheet,this.ice,0,2,.27,7);
    this.ring(gate,this.skyGold,0,2.5,.4,1.28);
    this.mesh(gate,this.gem,this.cyan,0,2.5,.4,.56,1,.36);
  }
}

export function bridge(root:T.Group,a:ForgeArt){
  const fixed=group(root);
  const boards=layout("bridge").map(b=>{
    const x=(b.minX+b.maxX)/2,z=(b.minZ+b.maxZ)/2,w=b.maxX-b.minX,d=b.maxZ-b.minZ;
    const weak=b.id.startsWith("plank"),g=group(weak?root:fixed,x,0,z);
    a.block(g,weak?a.wood:b.id==="floor"?a.mosaic:a.jade,0,-.18,0,w,.36,d-.028);
    for(const sign of [-1,1]){
      a.block(g,weak?a.bronze:a.gold,sign*(w*.5-.22),.005,0,.18,.02,d);
      if(d<2)a.mesh(g,a.drum,a.gold,sign*(w*.5-.22),.025,0,.066,.038,.066);
      if(!weak&&Math.floor(-z)%3===0)a.lantern(g,sign*(w*.5-.26),0,0);
    }
    return {g,weak,id:b.id};
  }).filter(b=>b.weak);
  for(const z of [20,51,78]){
    a.ring(fixed,a.skyGold,0,.05,-z,1.63,true);
    a.ring(fixed,a.aqua,0,.05,-z,1.39,true);
    for(let k=0;k<3;k++)for(const s of [-1,1])
      a.block(fixed,a.skyGold,s*.35,.07,-z+.53*k-.53,.82,.04,.15).rotation.y=-s*.41;
  }
  for(const [start,end] of [[3,22],[30,53],[62,80],[90,99]])for(const sign of [-1,1]){
    const nodes=[start,(start+end)/2,end].map((s,i)=>new V(sign*(i===1?3.8:2.68),i===1?-.9:2.4,-s));
    a.mesh(fixed,new T.TubeGeometry(new T.CatmullRomCurve3(nodes),25,.083,6,false),a.bronze,0,0,0,1);
    for(const v of [nodes[0],nodes[2]]){
      a.block(fixed,a.wood,v.x,.75,v.z,.34,4.5,.34);
      a.mesh(fixed,a.spire,a.gold,v.x,3.28,v.z,.4,.75,.4);
      a.mesh(fixed,a.sheet,a.ribbon,v.x+sign*.96,1.51,v.z,1.6,2.81,1);
      for(const y of [0,2.45])a.block(fixed,a.gold,v.x,y,v.z,.42,.23,.42);
    }
  }
  for(let j=0;j<18;j++){
    const side=j%2?1:-1,x=side*(13+7*Math.sin(j*3.51)),z=-j*6,y=-7+Math.sin(j*7.46)*11;
    a.mesh(fixed,a.rock,a.rockMat,x,y-3.6,z,4.5,5,4.5);
    for(let k=0;k<7;k++){
      const xx=x+2.68*Math.sin(k*.9),zz=z+2.68*Math.cos(k*.9);
      a.mesh(fixed,a.rock,a.turf,xx,y,zz,1.62,.66,1.56);
      a.mesh(fixed,a.rock,a.rockMat,xx,y-2.86,zz,1.44,3.2+Math.cos(k+j),1.38);
      if(k%3===0)a.mesh(fixed,a.sheet,a.ivy,xx,y-1.24,zz+.85,1.77,3.1,1);
    }
    a.mesh(fixed,a.drum,a.grass,x,y,z,4,.67,4);
    for(let k=-1;k<=1;k++){
      const h=3.5+2*Math.sin(k+j);
      a.mesh(fixed,a.base,a.stone,x+2*k,y+h/2,z,1.3,h,1.3);
      a.mesh(fixed,a.spire,k?a.jade:a.flag,x+2*k,y+h+1,z,1.38,2.85,1.38);
      a.mesh(fixed,a.drum,a.gold,x+2*k,y+h-.18,z,1.18,.15,1.18);
      a.mesh(fixed,a.gem,a.gold,x+2*k,y+h+2.48,z,.14,.55,.14);
      if(!k)a.block(fixed,a.flag,x+.41,y+h+2.58,z,.94,.39,.06);
      a.block(fixed,a.skyGold,x+2*k,y+h-.74,z+1,.35,.85,.12);
    }
  }
  a.mesh(fixed,a.base,a.stone,0,9,-115,14,34,14);
  for(let j=0;j<5;j++){
    a.mesh(fixed,a.drum,a.jade,0,j*6-1,-115,13.6-.61*j,1,13.6-.61*j);
    a.mesh(fixed,a.drum,a.gold,0,j*6-.5,-115,13.8-.61*j,.22,13.8-.61*j);
  }
  a.arch(fixed,0,0,-101,1.4);
  const rotor=a.gear(root,0,17,-102,8);
  batch(fixed);
  const rock=group(root),mark=group(root);
  for(let i=0;i<8;i++)a.mesh(rock,a.rock,i%2?a.wood:a.rockMat,Math.cos(i*6.9)*1.28,Math.sin(i)*1.9,Math.sin(i*6.9)*1.28,.5+i*.06);
  a.mesh(mark,a.drum,a.danger,0,.054,0,3.7,.01,3.7);a.ring(mark,a.ember,0,.12,0,3.7,true);
  return (r:MillRun)=>{
    rotor.rotation.z=Math.sin(.38*r.time)*.15;
    for(const {g,id} of boards){
      const age=r.roomTime-(r.falling.get(id)??Infinity),fall=Math.max(0,age-.91);
      g.visible=fall<1.65&&Math.abs(g.position.z+r.s)<39;
      g.position.y=-fall*fall*9;
      g.rotation.z=age>0?Math.sin(r.time*33)*.048+fall*2:0;
    }
    mark.visible=!!r.warning;rock.visible=!!(r.warning||r.impact);
    mark.position.set(r.rockX,0,-r.rockS);
    rock.position.set(r.rockX,r.warning?1+10*r.warning:1-16*(.42-r.impact),-r.rockS);
    rock.rotation.set(r.time*3,r.time,0);
  };
}

export function hall(root:T.Group,a:ForgeArt,room:Room){
  const hall=group(root),end=exits[room],wide=room!=="works"&&room!=="gravity";
  const gears:T.Group[]=[];
  const cold=room==="gravity";
  for(const b of layout(room)){
    const top=b.minY>0,sg=top?-1:1,w=b.maxX-b.minX;
    const n=Math.ceil((b.maxZ-b.minZ)/4),d=(b.maxZ-b.minZ)/n;
    for(let k=0;k<n;k++){
      const g=group(hall,0,top?ceiling:0,b.maxZ-(k+.5)*d);
      if(top)g.rotation.z=pi;
      a.block(g,top?a.jade:a.tile,0,-.32,0,w,.62,d-.022);
      for(const s of [-1,1]){
        a.block(g,a.dark,s*(w*.5-.49),-.12,0,.98,.29,d);
        for(const inset of [.18,.9])a.block(g,sg<0?a.cyan:a.gold,s*(w*.5-inset),.038,0,.08,.023,d);
        a.block(g,a.bronze,s*(w*.5-1.08),.01,0,.05,.025,d);
        if(k%2===0)a.lantern(g,s*(w*.5-.54),0,0);
      }
      if(!wide){
        a.block(g,a.jade,0,.005,0,1.56,.016,d);
        for(const sign of [-1,1])a.block(g,top?a.cyan:a.skyGold,.27*sign,.025,0,.66,.017,.095).rotation.y=-sign*.57;
      }
    }
  }
  if(wide){
    const center=room==="core"?12:room==="guardian"?7:13;
    a.mesh(hall,a.sheet,a.medallion,0,.045,-center,15,15,1).rotation.x=-pi/2;
    for(const sign of [-1,1]){
      for(let j=0;j<7;j++){
        const x=sign*8.7,z=2-j*4;
        a.block(hall,a.bronze,x,.036,z,.14,.035,4);
        a.mesh(hall,a.gem,a.skyGold,x,.048,z,.25,.041,.46);
      }
    }
  }
  // Recessed clock faces, twin copper pipes and a vaulted steel nave.
  const w=wide?12:8.6;
  for(let k=0;k<Math.ceil((end+19)/8);k++){
    const z=7-k*8;
    for(const sign of [-1,1]){
      const bay=group(hall,w*sign,0,z);bay.rotation.y=-sign*pi/2;
      a.block(bay,a.midnight,0,3,-1.04,8.06,31,1.2);
      a.block(bay,a.iron,3.81,3,.3,.76,26,1.27);
      for(const h of [-2,1.6,8,12.5])a.block(bay,a.bronze,0,h,.19,8.1,.35,.66);
      for(const x of [-3.35,-2.88,3.15]){
        a.mesh(bay,a.drum,a.bronze,x,2,.62,.21,26,.21);
        for(const y of [0,6,9])a.mesh(bay,a.drum,a.gold,x,y,.62,.26,.21,.26);
      }
      a.ring(bay,a.gold,0,5,.02,2.72);
      a.mesh(bay,a.sheet,a.lookingGlass,0,5,0,5.25,5.25,1);
      a.mesh(bay,a.sheet,cold?a.ice:a.glow,0,5,.26,8);
      a.mesh(bay,a.sheet,a.rays,0,3,1,6,12,1).rotation.x=-.32;
      const gear=a.gear(root,(w-1.25)*sign,k%2?2:7,z,2.75);
      gear.rotation.y=-sign*pi*.5;gears.push(gear);
      const rib=group(bay,3.81,13,0);
      a.block(rib,a.jade,0,0,w*.5,.82,.81,w*1.05).rotation.x=-.29;
      a.mesh(bay,a.sheet,a.ribbon,2.83,7.87,1.89,1.78,6,1);
    }
  }
  a.block(hall,a.midnight,0,15,-end/2,2*w,1,end+36);
  a.block(hall,a.midnight,0,3,-end-6,w*2,29,.53);
  a.mesh(hall,a.sheet,a.lookingGlass,0,6,-end-5.6,16,16,1);
  a.mesh(hall,a.sheet,cold?a.ice:a.glow,0,6,-end-5.4,24);
  a.gear(hall,0,6,-end-4.9,8.9);
  if(!wide||room==="rescue")a.arch(hall,0,0,-end-1.8);
  batch(hall);
  return (r:MillRun)=>{
    gears.forEach((g,k)=>{
      g.visible=Math.abs(g.position.z+r.s)<35||!!r.movie;
      g.rotation.z=r.time*(k%2?1:-1)*.34;
    });
  };
}

export function machines(root:T.Group,a:ForgeArt){
  const steel=group(root);
  const hammers=presses.map(s=>{
    const ram=group(root,0,0,-s);
    for(const sign of [-1,1]){
      a.mesh(ram,a.drum,a.bronze,sign*3,5,0,.57,10,.57);
      a.mesh(ram,a.drum,a.gold,sign*3,1.9,0,.69,.5,.69);
    }
    a.block(ram,a.dark,0,.78,0,9.7,1.56,2);
    a.block(ram,a.gold,0,1.37,0,9.84,.23,2.19);
    a.block(ram,a.ember,0,.12,0,9.88,.17,2.21);
    for(let k=-6;k<=6;k++)a.block(ram,a.gold,k*.7,.77,1.02,.35,.86,.06).rotation.z=.34;
    const warn=a.block(root,a.danger,0,.06,-s,10,.03,2.3);
    return {ram:batch(ram),warn};
  });
  const pendula=pendulums.map(s=>{
    const g=group(root,0,7.68,-s);
    for(let j=0;j<15;j++)a.ring(g,j%3?a.gold:a.iron,0,-j*.44,0,.24).rotation.y=j%2?1.16:0;
    a.mesh(g,a.rock,a.midnight,0,-7,0,.95);
    a.ring(g,a.ember,0,-7,0,.98);
    a.ring(g,a.gold,0,-7,0,.95,true);
    a.mesh(g,a.gem,a.ember,0,-7,.87,.31);
    return batch(g);
  });
  const cutters=saws.map(s=>{
    const axle=group(root,0,-.26,-s);
    a.stem(axle,a.iron,new V(-5,0,0),new V(5,0,0),.71);
    for(let i=-6;i<=6;i++){
      a.mesh(axle,a.drum,a.ember,i*.74,0,0,.97,.16,.97).rotation.z=pi/2;
      for(let k=0;k<8;k++){
        const g=group(axle,i*.74);g.rotation.x=k*pi*.25;
        a.block(g,a.gold,0,1,0,.15,.28,.3);
      }
    }
    return batch(axle);
  });
  const lasers=bladeS.map(s=>{
    const g=group(root,0,0,-s);
    a.stem(g,a.ember,new V(0,0,0),new V(0,7,0),.125);
    for(const y of [0,7]){
      a.ring(g,a.ember,0,y?.06+6.86:.08,0,.86,true);
      a.mesh(g,a.gem,a.gold,0,y,0,.41,.83,.41);
    }
    a.mesh(g,a.sheet,a.glow,0,3.5,0,1.4,8,1);
    return batch(g);
  });
  for(const [i,s] of [4,17,30,43].entries()){
    const y=i%2===0?.052:ceiling-.052;
    a.block(steel,i%2?a.skyGold:a.cyan,0,y,-s,10,.042,.16);
    a.ring(steel,i%2?a.skyGold:a.cyan,0,y,-s,1.38,true);
  }
  batch(steel);
  return (r:MillRun)=>{
    const t=r.roomTime;
    steel.visible=r.stage==="gravity";
    lasers.forEach((g,k)=>{g.visible=steel.visible&&bladeS[k]>r.s-1;g.position.x=beamX(t,k);});
    hammers.forEach(({ram,warn},k)=>{
      ram.visible=!steel.visible&&presses[k]>r.s-1.3&&presses[k]<r.s+35;
      const u=pressPhase(t,k);ram.position.y=pressHeight(u)*5.35;
      warn.visible=ram.visible&&u>.34&&u<.95;
    });
    pendula.forEach((g,k)=>{g.visible=!steel.visible&&pendulums[k]>r.s-1.2&&pendulums[k]<r.s+35;g.rotation.z=swing(t,k);});
    cutters.forEach((g,k)=>{g.visible=!steel.visible&&Math.abs(saws[k]-r.s)<35;g.rotation.x=t*4;});
  };
}

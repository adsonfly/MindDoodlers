import * as T from "three";
import { batch,group,lit,pi,solid,V } from "../level5/art";
import { ForgeArt } from "../level7/foundry";
import { paint } from "../level4/trailArt";

// A continuous painted cavern at infinity, with nearer buildings in the scene
// providing parallax. Both skylines point toward the same band of violet light.
function cavern(){
  return paint(2048,1024,(c,r)=>{
    const wash=c.createLinearGradient(0,0,0,1024);
    for(const [u,color] of [[0,"#050821"],[.26,"#17204e"],[.43,"#594399"],[.51,"#cb89cf"],
      [.58,"#6152bd"],[.7,"#1d4075"],[.86,"#101033"],[1,"#070722"]] as const)wash.addColorStop(u,color);
    c.fillStyle=wash;c.fillRect(0,0,2048,1024);
    for(let i=0;i<90;i++){
      const x=r()*2048,y=305+r()*322;
      const g=c.createRadialGradient(x,y,2,x,y,124);
      g.addColorStop(0,i%2?"#f3a5eb25":"#65cfff24");g.addColorStop(1,"#796bde00");
      c.fillStyle=g;c.fillRect(x-124,y-124,248,248);
    }
    for(let i=0;i<3550;i++){
      const x=r()*2048,y=r()*1024;
      c.fillStyle=i%3?"#ccf4ff93":"#ffdfb9c7";
      c.fillRect(x,y,1,1+r()*1.6);
      if(i%47===0){c.fillRect(x-3,y,7,1);c.fillRect(x,y-4,1,9);}
    }
    for(const side of [1,-1]){
      c.save();if(side<0){c.translate(0,1024);c.scale(1,-1);}
      for(let layer=0;layer<3;layer++){
        for(let x=0;x<2048;){
          const w=7+r()*(17+layer*16),y=(side===1?526:675)+85*layer-90*r()+37*Math.sin(x*.026);
          c.fillStyle=["#41357f83","#302968d9","#171a43"][layer];c.fillRect(x,y,w,1024-y);
          c.beginPath();c.moveTo(x-2,y);c.lineTo(x+w*.5,y-w*1.41);
          c.lineTo(x+w+2,y);c.fill();
          c.fillRect(x+w*.48,y-w*1.8,1,w);
          for(let j=0;j<10;j++){
            c.fillStyle=r()>.4?"#ffcf9c9e":"#68eaff9f";
            c.fillRect(x+1+r()*(w-3),y+3+r()*140,1.3,3.1);
          }
          x+=w*.92;
        }
      }
      c.restore();
    }
  });
}

function enamel(){
  return paint(768,768,(c,r)=>{
    c.fillStyle="#161e42";c.fillRect(0,0,768,768);
    for(let y=0;y<768;y+=128)for(let x=0;x<768;x+=128){
      const g=c.createLinearGradient(x,y,x+128,y+128);
      g.addColorStop(0,"#657fa5");g.addColorStop(.09,"#485d86");g.addColorStop(.8,r()<.5?"#384575":"#374c76");g.addColorStop(1,"#273461");
      c.fillStyle=g;c.fillRect(x+1,y+1,126,126);
      c.strokeStyle="#c6d2ff30";c.strokeRect(x+6,y+6,116,116);
    }
    for(let j=0;j<15000;j++){
      c.fillStyle=j%2?"#adceff19":"#11152521";
      c.fillRect(r()*768,r()*768,r()*12,r()*2);
    }
    for(const x of [19,43,256,512,725,749]){
      c.fillStyle=x===256||x===512?"#bc9e75":"#edbe70";c.fillRect(x,0,3,768);
    }
    for(let j=0;j<6;j++){
      c.save();c.translate(384,j*128+64);c.rotate(pi/4);
      c.fillStyle="#5ad6ed55";c.fillRect(-6,-6,12,12);
      c.strokeStyle="#eac08d";c.strokeRect(-14,-14,28,28);c.restore();
    }
    for(const x of [135,633])for(let j=0;j<2;j++){
      c.save();c.translate(x,j*384+192);c.scale(.47,1);c.rotate(pi/4);
      c.strokeStyle="#a6abce8a";c.lineWidth=3;
      c.strokeRect(-116,-116,232,232);c.strokeRect(-98,-98,196,196);c.restore();
    }
  });
}

export class BelowArt extends ForgeArt {
  indigo=solid(0x293065,undefined,.18);
  ink=solid(0x100e2c);
  lilac=solid(0x7c63ad,undefined,.29);
  royal=solid(0x67338e,undefined,.22);
  flame=lit(0xff486c);
  moon=lit(0xd4a0ff);
  rail=lit(0x9b63ff);
  blue=lit(0x4ad7ff);
  road=solid(0xffffff,enamel(),.12);
  haze=this.ice.clone();
  red=this.glow.clone();
  flow=new T.MeshBasicMaterial({map:paint(128,512,(c,r)=>{
    c.fillStyle="#5787e6";c.fillRect(0,0,128,512);
    for(let j=0;j<260;j++){
      c.fillStyle=j%3?"#8dfdfc61":"#422cc16a";
      c.fillRect(r()*128,r()*512,1+r()*3,22+r()*108);
    }
  }),side:T.DoubleSide,transparent:true,opacity:.78,depthWrite:false});
  light=new T.MeshBasicMaterial({color:0x55dfff,transparent:true,opacity:.28,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending});
  beam=new T.MeshBasicMaterial({color:0xff214f,transparent:true,opacity:.33,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending});
  veil=new T.MeshBasicMaterial({color:0x9f68fc,transparent:true,opacity:.37,side:T.DoubleSide,depthWrite:false});
  round=new T.CircleGeometry(1,48);
  thin=new T.CylinderGeometry(1,1,1,8);
  constructor(){
    super();this.haze.color.setHex(0xb35fff);this.red.color.setHex(0xfa1455);
    this.flow.map!.wrapT=T.RepeatWrapping;this.flow.map!.repeat.y=2;
    this.road.emissive.setHex(0x101428);
    this.indigo.emissive.setHex(0x0d0921);
  }
  disk(g:T.Group,m:T.Material,x:number,y:number,z:number,r:number){
    const o=this.mesh(g,this.round,m,x,y,z,r);o.rotation.x=-pi/2;return o;
  }
  archway(g:T.Group,z:number,scale=1){
    const p=group(g,0,0,z);p.scale.setScalar(scale);
    for(const side of [-1,1]){
      this.block(p,this.indigo,side*3,2.6,0,1.25,5.2,1.6);
      this.block(p,this.gold,side*3,4.7,0,1.62,.44,2);
      this.block(p,this.skyGold,side*2.44,2.39,.83,.09,4.7,.1);
      this.mesh(p,this.spire,this.royal,side*3,6.5,0,.9,3.4,.9);
      this.mesh(p,this.gem,this.cyan,side*3,8.33,0,.13,.46,.13);
      this.stem(p,this.gold,new V(side*2.77,4.53,0),new V(0,7.2,0),.31,this.thin);
      this.stem(p,this.cyan,new V(side*2.47,4.53,.28),new V(0,6.88,.28),.07,this.thin);
      this.lantern(p,side*3.08,0,1.15);
    }
    this.mesh(p,this.sheet,this.haze,0,2.66,-.45,8,9);
    this.mesh(p,this.gem,this.cyan,0,6.6,.4,.26,.62,.22);
  }
  spireCity(g:T.Group,x:number,y:number,z:number,h:number,inverse=false){
    const tower=group(g,x,y,z);tower.scale.setScalar(h/10);
    if(inverse)tower.rotation.z=pi;
    this.mesh(tower,this.thin,this.indigo,0,-14,0,2.15,39,2.15);
    for(const Y of [1,5,5.56])this.mesh(tower,this.thin,this.gold,0,Y,0,2.35,.19,2.35);
    this.mesh(tower,this.spire,this.royal,0,8.5,0,2.83,6,2.83);
    this.mesh(tower,this.spire,this.gold,0,11.36,0,.41,2.9,.41);
    this.mesh(tower,this.gem,this.cyan,0,13,0,.16,.56,.16);
    for(let j=0;j<8;j++){
      const panel=group(tower);panel.rotation.y=(j+.5)*pi/4;
      this.block(panel,this.ink,0,3,2,.96,2.9,.12);
      this.block(panel,j%2?this.skyGold:this.moon,0,3.13,2.09,.25,2.18,.045);
      this.block(panel,this.skyGold,.64,5.75,1.83,.09,.94,.14);
    }
  }
  statue(g:T.Group,x:number,z:number,d:number){
    const o=group(g,x,0,z);o.rotation.y=-d*.87;
    this.mesh(o,this.base,this.indigo,0,1,0,2.6,2,2.6);
    this.mesh(o,this.base,this.lilac,0,4.85,0,2.02,6,1.6);
    this.mesh(o,this.rock,this.indigo,0,8.9,0,1.72,2.18,1.57);
    this.mesh(o,this.leaf,this.ink,0,8.71,1.28,1.15,1.23,.48);
    this.ring(o,this.gold,0,9.28,-.9,2.9);
    for(const side of [-1,1]){
      this.mesh(o,this.gem,this.cyan,side*.45,8.76,1.72,.32,.08,.1);
      this.stem(o,this.lilac,new V(side*1.61,7,0),new V(side*.55,5.6,2.5),.68,this.thin);
      this.mesh(o,this.spire,this.gold,side*1.04,10.8,.2,.44,3.1,.44);
    }
    this.mesh(o,this.gem,this.moon,0,6.26,2.55,.69,1.24,.69);
    this.mesh(o,this.sheet,this.haze,0,6.3,2.55,6);
  }
}

export function skyline(parent:T.Group,a:BelowArt){
  const root=group(parent);
  const dome=a.mesh(root,new T.CylinderGeometry(128,128,166,72,1,true),
    new T.MeshBasicMaterial({map:cavern(),fog:false,side:T.BackSide}),0,0,0,1);
  // The diving camera can look past the edge of the cylinder.
  for(const side of [-1,1]){
    const cap=a.disk(root,new T.MeshBasicMaterial({color:side===1?0x050821:0x070722,side:T.DoubleSide,fog:false}),0,0,0,134);
    dome.add(cap);cap.position.y=side*82.5;
  }
  const city=group(root);
  for(let j=0;j<24;j++){
    const angle=2*pi*j/24;
    const x=47*Math.sin(angle),z=47*Math.cos(angle);
    a.spireCity(city,x,-13+5*Math.sin(j*34),z,10+7*Math.cos(7*j));
    if(j%2===0)a.spireCity(city,x,27,z,11+6*Math.sin(j*17),true);
  }
  batch(city);
  const stars=new T.InstancedMesh(a.gem,a.ivory,195);
  const m=new T.Object3D();stars.frustumCulled=false;root.add(stars);
  return (cam:T.Camera,t:number)=>{
    dome.position.copy(cam.position);city.position.z=cam.position.z*.83;
    stars.position.copy(cam.position);
    for(let i=0;i<stars.count;i++){
      const u=i*11.7+t*.46;
      m.position.set(16*Math.sin(i*82)+.38*Math.sin(u),(i*9.175+t*.55)%18-8,-1-i*31.32%31);
      m.scale.setScalar(.012+.027*(1+Math.cos(u)));m.scale.y*=1.65;m.updateMatrix();stars.setMatrixAt(i,m.matrix);
    }
    stars.instanceMatrix.needsUpdate=true;a.flow.map!.offset.y=t*.46;
  };
}

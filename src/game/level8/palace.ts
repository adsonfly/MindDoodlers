import * as T from "three";
import {batch,ease,group,lit,pi,solid,V} from "../level5/art";
import {ForgeArt} from "../level7/foundry";
import {paint,randomStream} from "../level4/trailArt";
import type {SunRun} from "./run";

function masonry(){
  return paint(512,512,(c,r)=>{
    c.fillStyle="#86583c";c.fillRect(0,0,512,512);
    for(let y=0;y<8;y++)for(let j=-1;j<4;j++){
      const x=j*128+y%2*64,v=y*64;
      c.fillStyle="hsl("+(28+r()*10)+",65%,"+(67+r()*14)+"%)";c.fillRect(x+1,v+1,126,62);
      c.fillStyle="#fff2c36b";c.fillRect(x+2,v+1,124,2);c.fillRect(x+1,v+1,2,60);
      c.fillStyle="#6f463344";c.fillRect(x+3,v+58,122,5);
      c.strokeStyle="#92573e58";c.beginPath();c.moveTo(x+5,v);c.lineTo(x+12,v+9);c.lineTo(x+8,v+19);c.stroke();
    }
    for(let i=0;i<19000;i++){
      c.fillStyle=i%3?"#ffc47b36":"#7e462827";c.fillRect(r()*512,r()*512,r()*5+.5,1+r()*1.5);
    }
  });
}
function tapestry(){
  return paint(384,768,(c,r)=>{
    c.fillStyle="#086374";c.fillRect(0,0,384,768);
    c.fillStyle="#e9b151";c.fillRect(12,0,10,768);c.fillRect(362,0,10,768);
    c.translate(192,384);
    for(const s of [-1,1]){
      c.save();c.scale(1,s);
      for(let j=0;j<5;j++){
        c.strokeStyle=j===2?"#dc5b39":"#f7cd74";c.lineWidth=j===2?28:8;
        c.beginPath();c.moveTo(-155,215+j*32);c.lineTo(0,132+j*32);c.lineTo(155,215+j*32);c.stroke();
      }
      c.restore();
    }
    for(let k=0;k<32;k++){
      c.rotate(pi/16);c.fillStyle=k%2?"#fcd37e":"#efa83c";c.fillRect(-4,72,8,k%2?19:48);
    }
    c.beginPath();c.arc(0,0,60,0,2*pi);c.fillStyle="#ffcb65";c.fill();
    for(let k=0;k<3000;k++){c.fillStyle="#301b1d21";c.fillRect(r()*384-192,r()*768-384,2,4);}
  });
}
function frond(){
  const g=new T.BufferGeometry(),v:number[]=[],uv:number[]=[],tri:number[]=[];
  for(let i=0;i<=12;i++){
    const t=i/12;
    for(let s=-1;s<=1;s++){
      v.push(s*(.02+.52*Math.sin(t*pi)),3.7*t-4.5*t*t-.14*Math.abs(s),3.55*t);
      uv.push((s+1)/2,t);
      const j=i*3+s+1;
      if(t&&s<1)tri.push(j-3,j,j+1,j-3,j+1,j-2);
    }
  }
  g.setAttribute("position",new T.Float32BufferAttribute(v,3));g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  g.setIndex(tri);g.computeVertexNormals();return g;
}
export class SunArt extends ForgeArt{
  sandstone=solid(0xffffff,masonry());
  pale=solid(0xffe4af);
  russet=solid(0xb55232);
  lapis=solid(0x12607a,undefined,.16);
  cloth=solid(0xffffff,tapestry());
  dune=solid(0xf3b561);
  ochre=solid(0xdf883b);
  blueGlass=lit(0x75f8f5);
  scarletLight=lit(0xff342d);
  leafGeo=frond();
  palm=solid(0xf6ffcc,paint(128,256,(c,r)=>{
    for(let k=0;k<32;k++){
      c.fillStyle=k%2?"#408549":"#4a9852";
      for(const s of [-1,1]){
        c.beginPath();c.moveTo(64,k*8);c.lineTo(64+s*64,k*8+12);c.lineTo(64+s*64,k*8+17+r()*4);c.lineTo(64,k*8+9);c.fill();
      }
    }
    c.fillStyle="#b1bc51";c.fillRect(62,0,4,256);
  }));
  circle=new T.CircleGeometry(1,40);
  columnGeo=new T.CylinderGeometry(.86,1,1,12);
  obelisk=new T.CylinderGeometry(.53,1,1,4,1,false,pi/4);
  constructor(){
    super();
    this.palm.side=this.cloth.side=T.DoubleSide;this.palm.alphaTest=.45;
    this.gold.emissive.setHex(0x552004);
  }
  column(p:T.Group,x:number,z:number,h:number,w=.75){
    this.mesh(p,this.columnGeo,this.sandstone,x,h/2,z,w,h,w,true);
    for(const v of [.04,.84,.96]){
      this.mesh(p,this.drum,this.lapis,x,h*v,z,w*1.18,.44,w*1.18);
      this.mesh(p,this.drum,this.gold,x,h*v+.26,z,w*1.23,.12,w*1.23);
    }
    this.block(p,this.pale,x,h,z,w*2.85,.47,w*2.85);
    this.pool(p,x,.02,z,w*2.95);
  }
  tower(p:T.Group,x:number,z:number,h:number,w:number){
    this.mesh(p,this.obelisk,this.sandstone,x,h/2,z,w,h,w,true);
    this.mesh(p,this.spire,this.gold,x,h+w*.6,z,w*.58,w*1.27,w*.58);
    this.mesh(p,this.sheet,this.cloth,x,h*.56,z+w*.56,w*.52,h*.59).rotation.x=-.36*w/h;
    this.block(p,this.lapis,x,.8,z,w*1.68,1.6,w*1.68);this.block(p,this.gold,x,1.63,z,w*1.76,.14,w*1.76);
  }
  emblem(p:T.Group,x:number,y:number,z:number,s:number){
    const a=group(p,x,y,z);a.scale.setScalar(s);
    for(const d of [-1,1])for(let i=0;i<7;i++){
      const q=group(a,d*(.9+i*.37),.1+i*.068,0);q.rotation.z=d*(.66-i*.067);
      this.mesh(q,this.gem,i%2?this.gold:this.lapis,0,-.1,0,.25,.94-i*.064,.16);
    }
    this.mesh(a,this.circle,this.gold,0,0,.06,1);this.ring(a,this.skyGold,0,0,.12,.85);
    this.mesh(a,this.leaf,this.ember,0,0,.17,.63,.63,.22);
  }
}

export function palace(p:T.Group,a:SunArt){
  const walls=group(p);
  for(const s of [-1,1]){
    for(let k=0;k<3;k++){
      const h=[20,15,10][k],x=s*(11+k*13),z=-62-k*2;
      a.mesh(walls,a.obelisk,a.sandstone,x,h/2,z,13,h,9,true);
      for(const [dy,mat] of [[0,a.lapis],[1,a.pale],[1.7,a.gold]] as const)
        a.block(walls,mat,x,h+dy,z,11+dy,dy===1.7?.25:1,9+dy);
      a.mesh(walls,a.sheet,a.cloth,x,h*.54,z+5.2,4,h*.68).rotation.x=-3/h;
    }
    a.tower(walls,s*18,-51,17,2.4);
    a.column(walls,s*5.8,-54.8,13,1.17);
    for(let j=0;j<5;j++)a.column(walls,s*(22+j*5),-53,7.9,.93);
  }
  a.block(walls,a.sandstone,0,16,-58,15,6,5,true);
  a.block(walls,a.gold,0,19,-57,16,.36,6);
  a.emblem(walls,0,16.4,-55.22,2.34);
  a.block(walls,a.midnight,0,6.5,-63,16,13,1);
  for(let k=0;k<7;k++)a.block(walls,k===6?a.gold:a.pale,0,.14+k*.26,-59,15-k,.28,17-k);
  a.block(walls,a.lapis,0,4.9,-60,4.5,6,1);
  a.emblem(walls,0,7,-59.24,1.6);
  for(const s of [-1,1]){
    a.block(walls,a.gold,s*2.1,3.65,-58.4,.6,3.66,3);
    a.mesh(walls,a.gem,a.ember,s*2.12,5.82,-57.32,.49,.92,.49);
  }
  batch(walls);
  const doors=[-1,1].map(s=>{
    const door=group(p,0,0,-55);
    a.block(door,a.lapis,0,7,0,5.2,12,.53);
    for(let j=-2;j<=2;j++){
      a.block(door,a.gold,j*1.17,7,.31,.11,11,.12);
      for(let k=0;k<5;k++)a.mesh(door,a.gem,a.gold,j*1.17,2.6+2*k,.44,.2,.28,.17);
    }
    a.mesh(door,a.sheet,a.cloth,0,7,.5,3.6,9);
    batch(door);return {door,s};
  });
  return (f:number)=>{for(const {door,s} of doors)door.position.x=s*(2.61+5.6*ease(f,18,22));};
}
export function horizon(g:T.Group,a:SunArt){
  const rand=randomStream(812);
  const mat=new T.ShaderMaterial({depthWrite:false,side:T.BackSide,uniforms:{dark:{value:0},time:{value:0}},
    vertexShader:"varying vec3 ray; void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:`varying vec3 ray; uniform float dark,time;
    void main(){
      vec3 d=normalize(ray);float h=clamp(d.y,0.,1.);
      vec3 sky=mix(vec3(1.,.75,.46),vec3(.09,.56,.89),smoothstep(-.04,.31,h));
      sky=mix(sky,vec3(.008,.127,.52),smoothstep(.23,.86,h));
      vec3 night=mix(vec3(.66,.23,.10),vec3(.027,.022,.105),smoothstep(-.1,.55,h));
      sky=mix(sky,night,dark);
      vec3 sun=normalize(vec3(.34,.38,-1.));float r=length(sun-d);
      float burst=.65+.21*sin(12.*atan(sun.x-d.x,sun.y-d.y)+.12*time);
      sky+=vec3(1.,.69,.24)*(.012*burst/max(.002,r*r)+.65*exp(-r*6.));
      sky=mix(sky,vec3(.013,.005,.035),smoothstep(.01,.32,dark)*(1.-smoothstep(.067,.071,length(sun+vec3(.21*(1.-dark),0.,0.)-d))));
      gl_FragColor=vec4(sky,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  const dome=a.mesh(g,new T.SphereGeometry(245,40,24),mat,0,0,0,1);dome.renderOrder=-10;
  const mountains=group(g);
  for(let i=0;i<62;i++){
    const ang=i*2.4,d=79+rand()*33,x=Math.cos(ang)*d,z=Math.sin(ang)*d;
    a.mesh(mountains,a.rock,i%2?a.ochre:a.dune,x,-6,z,12+rand()*17,11+rand()*19,19);
    if(i%4===0)a.mesh(mountains,a.spire,a.dune,x,5,z,17,35,17).rotation.y=i*.9;
  }
  for(const s of [-1,1])for(let j=-6;j<=6;j++){
    const h=6+rand()*12;
    a.block(mountains,a.sandstone,s*56,h/2,j*9,12,h,9);
    a.block(mountains,a.pale,s*56,h,j*9,13,.52,10);
    if(j%2===0)a.mesh(mountains,a.leaf,a.lapis,s*56,h,j*9,4,3,4);
  }
  batch(mountains);
  const mist=group(g),cloudMat=a.mist.clone();cloudMat.fog=false;
  for(let i=0;i<34;i++){
    const theta=i*2.4;
    a.mesh(mist,a.sheet,cloudMat,Math.sin(theta)*114,12+rand()*27,Math.cos(theta)*114,35+rand()*58,11+rand()*13)
      .rotation.y=theta;
  }
  batch(mist);
  const dust=new T.BufferGeometry(),pos=[];
  for(let j=0;j<1200;j++)pos.push(rand()*74-37,rand()*14-2,rand()*74-37);
  dust.setAttribute("position",new T.Float32BufferAttribute(pos,3));
  const motes=new T.Points(dust,new T.PointsMaterial({color:0xffde91,transparent:true,depthWrite:false,size:.064}));
  g.add(motes);
  const flock=Array.from({length:8},(_,j)=>{
    const bird=group(g);
    const wings=[-1,1].map(s=>a.mesh(bird,a.gem,a.dark,s*.34,0,0,.52,.038,.17));
    return {bird,wings,j};
  });
  return (cam:T.PerspectiveCamera,r:SunRun,dark:number)=>{
    const t=r.t,sand=r.stage==="storm";
    dome.position.copy(cam.position);mat.uniforms.dark.value=dark;mat.uniforms.time.value=t;
    mist.position.copy(cam.position);mist.rotation.y=t*.004;cloudMat.opacity=.84-dark*.6;
    motes.position.set(r.x,0,r.z);motes.rotation.y=t*(sand?.64:.024);
    motes.material.size=sand?.17:.053;motes.material.opacity=sand?.93:.64;
    for(const {bird,wings,j} of flock){
      bird.position.set(25*Math.sin(t*.15+j*.1),15+j*1.27+Math.sin(t+j),-13+20*Math.cos(t*.17+j*.27));
      bird.rotation.y=pi/2+t*.16;
      wings.forEach((w,k)=>w.rotation.z=(k*2-1)*Math.sin(t*5+j)*.54);
    }
  };
}

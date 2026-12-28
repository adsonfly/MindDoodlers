import * as T from "three";

export function randomStream(seed: number) {
  let v = (seed + 41) >>> 0;
  return () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
}

export function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D, r: () => number) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext("2d")!, randomStream(491));
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Staggered stone courses, bevels, mortar, lichen and pools of canopy shadow.
export function paving() {
  return paint(768, 1536, (c,r) => {
    c.fillStyle = "#746449";
    c.fillRect(0,0,768,1536);
    for (let row=0; row<48; row++) {
      let x = -r()*62;
      while (x < 768) {
        const y = row*32, w = 39 + r()*39;
        const l = 59+r()*25;
        const g = c.createLinearGradient(0,y,0,y+31);
        g.addColorStop(0,"#fff9d7");
        g.addColorStop(.14,"hsl(43 28% "+(l+6)+"%)");
        g.addColorStop(.83,"hsl(42 24% "+l+"%)");
        g.addColorStop(1,"#96896e");
        c.fillStyle=g;
        c.beginPath();c.roundRect(x+1,y+1,w-2,30,3+r()*5);c.fill();
        if (r()<.12) {
          c.strokeStyle="#4c3a263d"; c.lineWidth=1.7;
          c.beginPath();c.moveTo(x+w*.72,y);
          c.lineTo(x+w*.43,y+10);c.lineTo(x+w*.51,y+15);c.lineTo(x+w*.24,y+24);c.stroke();
        }
        x+=w;
      }
    }
    for(let i=0;i<38000;i++) {
      c.fillStyle = i%2 ? "#582e1719":"#fffbe128";
      c.fillRect(r()*768,r()*1536,r()*5+1,r()*3+1);
    }
    // Windblown debris and broken moss along the seams between stones.
    for(let i=0;i<380;i++){
      const y=Math.floor(r()*48)*32, x=(i%2?1:-1)*(384-280*r()**2)+384;
      c.fillStyle=["#4f722989","#81932c9c","#9a702654"][i%3];
      c.beginPath();c.ellipse(x,y,6+r()*22,1+r()*3,0,0,7);c.fill();
      c.fillStyle=i%3?"#acb733":"#ffd64e";
      c.beginPath();c.ellipse(x+5,y+12,3+r()*7,3,r()*3,0,7);c.fill();
    }
    for(let i=0;i<18000;i++) {
      const y=r()*1536, side=i%2;
      let x=r()**2*(123+32*Math.sin(y*.021+side)+16*Math.sin(y*.037));
      c.fillStyle = ["#374722","#91a638","#568531","#81963e","#bbca53"][i%5];
      c.beginPath();c.ellipse(side ? x : 768-x,y,2+r()*11,2+r()*6,r()*3,0,7);c.fill();
    }
    for(let i=0;i<60;i++) {
      const x=i%2 ? r()*185 : 768-r()*188, y=r()*1536;
      const g=c.createRadialGradient(x,y,4,x,y,48+r()*160);
      g.addColorStop(0,"rgba(19,44,33,.34)");g.addColorStop(1,"rgba(20,33,34,0)");
      c.fillStyle=g;c.fillRect(x-208,y-208,416,416);
    }
  });
}

export function foliage() {
  return paint(512,384,(c,r)=>{
    // A single crown has many leaf sprays, shaded from the base upward.
    for(let j=0;j<350;j++){
      const a=r()*6.283, rad=Math.sqrt(r());
      const x=256+Math.cos(a)*rad*217, y=192+Math.sin(a)*rad*119+Math.sin(x*.033)*23;
      for(let i=0;i<20;i++){
        const t=i/20*6.283, f=r()*29;
        const v=Math.min(255,Math.floor(105+(340-y)*.43+r()*45-(i<4?46:0)));
        c.fillStyle="rgb("+v+","+v+","+Math.floor(v*.9)+")";
        c.beginPath();c.ellipse(x+Math.cos(t)*f,y+Math.sin(t)*f,5+r()*11,3+r()*5,t+.3,0,7);c.fill();
      }
    }
  });
}

export function wildflowers() {
  return paint(256,192,(c,r)=>{
    for(let i=0;i<85;i++){
      const x=48+r()*160, y=100+r()*80;
      c.fillStyle=["#286b35","#65ad36","#bddb4a","#499341"][i%4];
      c.beginPath(); c.moveTo(x-16,196); c.quadraticCurveTo(x-15,y,x+70*r()-40,y-57);
      c.quadraticCurveTo(x+10,y,x+9,196);c.fill();
    }
    for(let j=0;j<14;j++) {
      const x=28+r()*200,y=27+r()*120;
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3;
        c.fillStyle=["#ffb4db","#ec3fa2","#fd8837","#d6bcff","#fff8da"][j%5];
        c.beginPath();c.ellipse(x+Math.cos(a)*8,y+Math.sin(a)*8,10,5,a,0,7);c.fill();
      }
      c.fillStyle="#ffcf46";c.beginPath();c.arc(x,y,5,0,7);c.fill();
    }
  });
}

// Soft tileable canopy shadow. Two scales sampled in road space keep the
// shadow anchored to the path as the camera moves and the route turns.
export function canopy() {
  const tex=paint(512,512,(c,r)=>{
    c.fillStyle="black";c.fillRect(0,0,512,512);
    for(let j=0;j<35;j++){
      const u=r()*512,v=r()*512,radius=24+54*r();
      for(let i=0;i<60;i++){
        const a=r()*6.283, f=radius*Math.sqrt(r());
        const x=u+Math.cos(a)*f, y=v+Math.sin(a)*f;
        const w=3+r()*14;
        c.fillStyle=i%4?"#ffffff68":"#ffffffa0";
        for(let k=-1;k<2;k++)for(let l=-1;l<2;l++){
          const px=x+k*512,py=y+l*512;
          if(px< -20||px>532||py< -20||py>532)continue;
          c.beginPath();c.ellipse(px,py,w,w*.54,a,0,7);c.fill();
        }
      }
    }
  });
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.colorSpace=T.NoColorSpace;
  tex.anisotropy=1;
  return tex;
}

export function fern() {
  return paint(320,256,(c,r)=>{
    for(let j=0;j<14;j++){
      const yaw=(j%2?1:-1)*(.14+r()*1.25);
      const length=120+r()*117;
      c.save();c.translate(160,256);c.rotate(yaw*.68);
      for(let i=0;i<=13;i++){
        const t=i/13, x=yaw*43*t*t,y=-length*t;
        const w=39*Math.sin((t+.12)*2.79);
        for(const sign of [-1,1]){
          c.fillStyle=["#186650","#228146","#649f38","#97c53e","#d5ec66"][Math.floor(t*3.7+r())];
          c.beginPath();c.moveTo(x,y+13);c.quadraticCurveTo(x+sign*w*.85,y+8,x+sign*w,y-w*.6);
          c.quadraticCurveTo(x+sign*4,y-6,x,y+3);c.fill();
        }
      }
      c.restore();
    }
  });
}

export function mist() {
  return paint(512,256,(c,r)=>{
    for(let i=0;i<95;i++){
      const x=78+r()*356, y=156+(r()-.5)*86-Math.sin((x-78)/356*Math.PI)*43;
      const rad=26+r()*51;
      const g=c.createRadialGradient(x,y,0,x,y,rad);
      g.addColorStop(0,"#fffdf4ad");g.addColorStop(.42,"#e6f6ff70");g.addColorStop(1,"#acccff00");
      c.fillStyle=g;c.fillRect(x-rad,y-rad,2*rad,2*rad);
    }
  });
}

export function halo(star=false) {
  return paint(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,"#ffffffd9");g.addColorStop(.27,"#ffffff53");g.addColorStop(1,"#ffffff00");
    c.fillStyle=g;c.fillRect(0,0,128,128);
    if(star){
      c.fillStyle="white";c.beginPath();
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4,len=i%2?6:59;
        c.lineTo(64+Math.cos(a)*len,64+Math.sin(a)*len);
      }
      c.fill();
    }
  });
}

export function sunlight() {
  return paint(192,384,(c,r)=>{
    for(let i=0;i<90;i++){
      const x=18+r()*155,w=2+r()*17;
      const g=c.createLinearGradient(x-w,0,x+w,0);
      g.addColorStop(0,"#ffefb900");g.addColorStop(.5,"#fff7c623");g.addColorStop(1,"#ffffca00");
      c.fillStyle=g;c.fillRect(x-w,0,2*w,384);
    }
    c.globalCompositeOperation="destination-in";
    const mask=c.createLinearGradient(0,0,0,384);
    mask.addColorStop(0,"#fff0");mask.addColorStop(.27,"white");mask.addColorStop(1,"#fff0");
    c.fillStyle=mask;c.fillRect(0,0,192,384);
  });
}

export function grain(wood: boolean) {
  return paint(256,256,(c,r)=>{
    c.fillStyle="#efefef";c.fillRect(0,0,256,256);
    for(let i=0;i<1300;i++){
      c.strokeStyle=i%3?"#30180020":"#ffffe735";
      c.lineWidth=r()*3;
      const x=r()*256,y=r()*256;
      c.beginPath();c.moveTo(x,y);
      if(wood)c.quadraticCurveTo(x+8,y+38,x-2,y+112);
      else c.lineTo(x+21*r(),y+8*r());
      c.stroke();
    }
  });
}

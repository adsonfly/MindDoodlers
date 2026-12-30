import * as T from "three";
import { paint } from "../level4/trailArt";

// Painted bevels and tiny chips stay visible on Android without parallax maps.
// The middle course runs the full length of the garden between two jade rails.
export function causeway(){
  const texture=paint(512,1024,(c,r)=>{
    c.fillStyle="#82684a";c.fillRect(0,0,512,1024);
    for(let row=0;row<16;row++){
      const y=row*64;
      for(let i=-1;i<5;i++){
        const x=i*104+48+(row%2)*52;
        const g=c.createLinearGradient(x,y,x+13,y+65);
        const l=69+r()*12;
        g.addColorStop(0,"#fff8dc");g.addColorStop(.08,"hsl(40 63% "+(l+6)+"%)");
        g.addColorStop(.86,"hsl(37 52% "+l+"%)");g.addColorStop(1,"#b38b5e");
        c.beginPath();c.roundRect(x+.7,y+1,102.8,62.5,5);c.fillStyle=g;c.fill();
        if(r()<.26){
          c.strokeStyle="#85664161";c.lineWidth=1.3;
          c.beginPath();c.moveTo(x+49,y);c.lineTo(x+33,y+12);c.lineTo(x+36,y+18);
          c.lineTo(x+15,y+24);c.stroke();
        }
      }
    }
    for(const x of [0,464]){
      c.fillStyle="#24525b";c.fillRect(x,0,48,1024);
      for(let y=0;y<1024;y+=64){
        c.fillStyle="#428383";c.fillRect(x+6,y+2,36,60);
        c.beginPath();c.moveTo(x+24,y+5);c.lineTo(x+42,y+32);
        c.lineTo(x+24,y+59);c.lineTo(x+6,y+32);c.closePath();
        c.strokeStyle="#ffe4a3";c.lineWidth=3;c.stroke();
        c.fillStyle="#f7c15e";c.beginPath();c.arc(x+24,y+32,5,0,Math.PI*2);c.fill();
      }
    }
    for(let i=0;i<18000;i++){
      c.fillStyle=i%2?"#43240c15":"#fffcec36";
      c.fillRect(r()*512,r()*1024,1+r()*4,.6+r()*2);
    }
  });
  texture.wrapT=T.RepeatWrapping;texture.repeat.y=2;
  return texture;
}

export function sunGlass(){
  return paint(384,384,(c,r)=>{
    const g=c.createRadialGradient(156,106,7,192,192,193);
    g.addColorStop(0,"#fffde4");g.addColorStop(.27,"#9dfcfc");g.addColorStop(.7,"#1ab5dc");
    g.addColorStop(.9,"#176099");g.addColorStop(1,"#8ffffe");
    c.fillStyle=g;c.fillRect(0,0,384,384);
    c.translate(192,192);c.save();c.rotate(.7);
    c.fillStyle="#f5ffff59";c.fillRect(-134,-230,52,460);c.fillRect(-76,-230,11,460);c.restore();
    for(let j=0;j<36;j++){
      c.rotate(Math.PI/18);
      c.fillStyle="#c9fff9";c.fillRect(-1.5,-174,3,j%3?7:16);
      c.fillStyle="#fffff1";c.fillRect(-1,-60-r()*92,2,2);
    }
    for(const rad of [109,151,177]){
      c.strokeStyle="#edffffb5";c.lineWidth=2;
      c.beginPath();c.arc(0,0,rad,0,2*Math.PI);c.stroke();
    }
  });
}

// Engraved celestial chart under each gravity landing.
export function starMap(){
  return paint(512,512,(c,r)=>{
    const g=c.createRadialGradient(256,256,0,256,256,346);
    g.addColorStop(0,"#6498b2");g.addColorStop(.48,"#355f82");
    g.addColorStop(.8,"#203957");g.addColorStop(1,"#101a35");
    c.fillStyle=g;c.fillRect(0,0,512,512);
    for(let i=0;i<930;i++){
      c.fillStyle=i%6?"#e2e8ff71":"#ffe293";
      c.fillRect(512*r(),512*r(),2,2);
    }
    c.translate(256,256);
    c.lineWidth=2;
    for(const radius of [61,67,149,186,192,223,237]){
      c.strokeStyle="#e5e7ca98";
      c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.stroke();
    }
    for(let i=0;i<48;i++){
      c.rotate(Math.PI/24);
      c.fillStyle=i%3?"#ccf5ff91":"#ffe39e";
      c.fillRect(-1.5,225,3,i%3?6:13);
      if(i%6===0){
        c.strokeStyle="#88e5ffd1";
        c.beginPath();c.moveTo(-28,67);c.lineTo(0,179);c.lineTo(28,67);c.stroke();
        c.beginPath();c.arc(0,204,5,0,Math.PI*2);c.fill();
      }
    }
  });
}

export function stoneStrata(){
  return paint(512,512,(c,r)=>{
    const g=c.createLinearGradient(0,0,0,512);
    g.addColorStop(0,"#605b63");g.addColorStop(.13,"#adb0ab");g.addColorStop(.43,"#847f91");
    g.addColorStop(.87,"#524967");g.addColorStop(1,"#3b3750");
    c.fillStyle=g;c.fillRect(0,0,512,512);
    for(let i=0;i<340;i++){
      const x=r()*512,y=r()*512,w=r()*43,h=8+r()*119;
      c.fillStyle=i%3?"#372e431d":"#ffe4cd27";
      c.beginPath();c.moveTo(x,y);c.lineTo(x+w,y-h*.16);c.lineTo(x+w*.69,y+h*.52);
      c.lineTo(x-w*.2,y+h);c.fill();
    }
    for(let i=0;i<3000;i++){
      c.fillStyle=i%2?"#38203723":"#ffeacf28";
      c.fillRect(r()*512,r()*512,r()*8,1+r()*3);
    }
  });
}

// Long and short tendrils with layered leaves and a few hanging flowers.
export function vines(){
  return paint(512,384,(c,r)=>{
    for(let j=0;j<43;j++){
      const x=16+r()*480,height=30+r()**2*325,phase=6*r();
      const side=(y:number)=>x+Math.sin(y*.032+phase)*6;
      c.strokeStyle="#27442f";c.lineWidth=3;c.beginPath();c.moveTo(x,0);
      for(let y=0;y<height;y+=8)c.lineTo(side(y),y);
      c.stroke();
      for(let y=2;y<height;y+=7+r()*8){
        const s=r()<.5?-1:1;
        c.fillStyle=["#214942","#4e8138","#6da93d","#a6c64b","#e4df75"][Math.floor(r()*4.3)];
        c.beginPath();c.ellipse(side(y)+5*s,y,7+r()*6,3+r()*3,s*.91,0,Math.PI*2);c.fill();
      }
      if(j%4===0)for(let k=0;k<7;k++){
        c.fillStyle=k%2?"#ff89b2":"#bf416f";
        c.beginPath();c.arc(side(height)+r()*12-6,height+k*3,4,0,Math.PI*2);c.fill();
      }
    }
  });
}

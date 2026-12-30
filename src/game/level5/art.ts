import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeStaticMeshesByMaterial } from "../../engine/style_core";
import { painted } from "../chapterArt";
import { halo, grain, foliage, mist, fern, wildflowers, paving, paint, canopy, sunlight } from "../level4/trailArt";
import { causeway, stoneStrata, sunGlass, starMap, vines } from "./surfaces";

export const pi = Math.PI;
export const V = T.Vector3;
export const ease = T.MathUtils.smoothstep;
export function group(parent:T.Object3D,x=0,y=0,z=0) {
  const g=new T.Group(); g.position.set(x,y,z);parent.add(g);return g;
}
export function batch(root:T.Group) { mergeStaticMeshesByMaterial(root); return root; }
export function solid(color:number, map?:T.Texture, metal=0) {
  return new T.MeshStandardMaterial({color,map:map??null,roughness:.84-.53*metal,metalness:metal});
}
export function lit(color:number) {return new T.MeshBasicMaterial({color,toneMapped:false});}
function silk(color:number,map:T.Texture,alpha:number,add=true){
  return new T.MeshBasicMaterial({color,map,transparent:true,opacity:alpha,side:T.DoubleSide,depthWrite:false,
    blending:add?T.AdditiveBlending:T.NormalBlending});
}
const decal=(map:T.Texture,color=0xffffff)=>new T.MeshBasicMaterial({map,color,alphaTest:.44,side:T.DoubleSide});
function pattern(){
  return paint(384,768,(c,rand)=>{
    const sky=c.createLinearGradient(0,0,384,0);
    for(const [t,col] of [[0,"#35215a"],[.1,"#443580"],[.5,"#554086"],[.9,"#423685"],[1,"#312056"]] as const)
      sky.addColorStop(t,col);
    c.fillStyle=sky;c.fillRect(0,0,384,768);
    for(let i=0;i<650;i++){
      c.fillStyle=i%4?"#8cbdf04f":"#efeaffc7";
      c.beginPath();c.arc(rand()*384,rand()*768,.5+rand()*1.6,0,2*pi);c.fill();
    }
    c.lineWidth=3;c.strokeStyle="#ba9aff88";
    for(let i=0;i<=4;i++){
      const y=i*192;
      c.beginPath();c.moveTo(34,y);c.lineTo(192,y+96);c.lineTo(350,y);c.lineTo(192,y-96);c.closePath();c.stroke();
    }
  });
}

// All resources are owned by this chapter. Sharing geometry keeps each
// repeated detail cheap enough to bake into a single material batch.
export class GateArt {
  cube=new T.BoxGeometry();
  bevel=new RoundedBoxGeometry(1,1,1,1,.105);
  sheet=new T.PlaneGeometry();
  drum=new T.CylinderGeometry(1,1,1,24);
  base=new T.CylinderGeometry(.76,1,1,10);
  spire=new T.ConeGeometry(1,1,8);
  gem=new T.OctahedronGeometry();
  rock=new T.DodecahedronGeometry();
  leaf=new T.SphereGeometry(1,8,5);
  torus=new T.TorusGeometry(1,.052,6,44);
  skyGold=lit(0xffe993);
  cyan=lit(0x97fcff);
  glint=silk(0xffefad,halo(true),.95);
  glow=silk(0xffcf63,halo(),.7);
  ice=silk(0x50dcff,this.glow.map!,1);
  shade=silk(0x231733,this.glow.map!,.74,false);
  mist=silk(0xfff3ec,mist(),.84,false);
  flag=solid(0xbd263e);
  stone=solid(0xdbdac6,painted("limestone",1.2,1.7));
  path=solid(0xfff2d6,paving());
  grass=solid(0x9fca87,painted("meadow",2,2));
  turf=solid(0x84a25a,grain(false));
  mosaic=solid(0xfff7e8,causeway());
  ivy=decal(vines());
  chart=decal(starMap());
  lookingGlass=decal(sunGlass());
  rays=silk(0xffe6ab,sunlight(),.14);
  petal=new T.MeshBasicMaterial({color:0xffbd66,side:T.DoubleSide});
  shadows=new T.MeshBasicMaterial({color:0x352345,transparent:true,depthWrite:false,
    alphaMap:canopy(),opacity:.31,side:T.DoubleSide});
  gold=solid(0xffbc4c,grain(false),.42);
  bronze=solid(0x995035,undefined,.38);
  dark=solid(0x14243d);
  jade=solid(0x166769,grain(false),.21);
  rockMat=solid(0xaca2bc,stoneStrata());
  wood=solid(0x855137,grain(true));
  ceiling=lit(0x446381);
  ribbon=decal(pattern());
  emerald=decal(foliage(),0x59b270);
  pink=decal(this.emerald.map!,0xff6990);
  yellow=decal(this.emerald.map!,0xffbc43);
  flowers=decal(wildflowers());
  bush=decal(fern(),0xb6f8b2);
  constructor(){
    this.gold.emissive.setHex(0x72310a);
    this.path.map!.wrapT=T.RepeatWrapping;this.path.map!.repeat.set(1,1.35);
    this.shadows.alphaMap!.repeat.set(2.3,2.5);
    this.gold.roughness=.37;
  }
  mesh(parent:T.Object3D,geo:T.BufferGeometry,mat:T.Material,x:number,y:number,z:number,
    w:number,h=w,d=w,cast=false){
    const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(w,h,d);
    m.castShadow=cast;m.receiveShadow=!mat.transparent;parent.add(m);return m;
  }
  block(p:T.Object3D,m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,round=false){
    return this.mesh(p,round?this.bevel:this.cube,m,x,y,z,w,h,d,round);
  }
  ring(p:T.Object3D,m:T.Material,x:number,y:number,z:number,r:number,flat=false){
    const o=this.mesh(p,this.torus,m,x,y,z,r);if(flat)o.rotation.x=pi/2;return o;
  }
  pool(p:T.Object3D,x:number,y:number,z:number,r:number){
    this.mesh(p,this.sheet,this.shade,x,y+.036,z,r*2,r*1.5,1).rotation.x=-pi/2;
  }
  stem(p:T.Object3D,mat:T.Material,a:T.Vector3,b:T.Vector3,r:number,geo:T.BufferGeometry=this.drum){
    const v=b.clone().sub(a),c=b.clone().lerp(a,.5);
    const o=this.mesh(p,geo,mat,c.x,c.y,c.z,r,v.length(),r);
    o.quaternion.setFromUnitVectors(new V(0,1,0),v.normalize());return o;
  }
  lantern(p:T.Object3D,x:number,y:number,z:number){
    this.mesh(p,this.base,this.dark,x,y+.42,z,.27,.86,.27);
    this.mesh(p,this.drum,this.gold,x,y+.83,z,.33,.12,.33);
    this.mesh(p,this.gem,this.skyGold,x,y+1.18,z,.19,.39,.19);
    this.mesh(p,this.sheet,this.glow,x,y+1.21,z,1.35,1.35,1);
    this.pool(p,x,y,z,.68);
  }
}

import * as T from "three";
import { paint } from "../level4/trailArt";
import { GateArt, group, pi, batch } from "../level5/art";

// Pre-paint shaded, soft-edged cumulus lobes once. Depth layers below the
// player slide at different rates, with a single draw for each bank.
function cloud(){
  return paint(768,384,(c,rand)=>{
    function puff(x:number,y:number,r:number){
      const g=c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,"#fff");g.addColorStop(.6,"#fffefd");
      g.addColorStop(.82,"#f5faffeb");g.addColorStop(.94,"#effaff7a");g.addColorStop(1,"#ecf9ff00");
      c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
    }
    for(let i=0;i<32;i++){
      const x=100+555*rand(),q=Math.sin((x-100)/555*pi);
      puff(x,238-92*q*rand(),39+rand()*46+q*32);
    }
    c.globalCompositeOperation="source-atop";
    const g=c.createLinearGradient(0,51,0,346);
    g.addColorStop(0,"#fff9e3");g.addColorStop(.34,"#fffdf7");g.addColorStop(.72,"#bfdbff");g.addColorStop(1,"#6790ca");
    c.fillStyle=g;c.fillRect(0,0,768,384);
    for(let i=0;i<100;i++){
      const x=50+rand()*680,y=90+rand()*265,r=22+rand()*77;
      const h=c.createRadialGradient(x-r*.3,y-r*.61,1,x,y,r);
      h.addColorStop(0,"#fffef1df");h.addColorStop(.64,"#e0edfe4a");h.addColorStop(1,"#c1d2fa00");
      c.fillStyle=h;c.fillRect(x-r,y-r,r*2,r*2);
    }
  });
}
export function weather(root:T.Group,a:GateArt){
  const uniforms={storm:{value:0},flash:{value:0}};
  const dome=new T.Mesh(new T.SphereGeometry(132,40,24),new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,vertexShader:`
    varying vec3 ray;
    void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
    varying vec3 ray;uniform float storm,flash;
    void main(){
      vec3 d=normalize(ray);
      float sun=max(dot(d,normalize(vec3(-.58,.32,-1.))),0.);
      vec3 sea=mix(vec3(.45,.78,1.),vec3(.06,.19,.48),smoothstep(0.,.72,-d.y));
      vec3 day=mix(sea,vec3(.013,.17,.55),smoothstep(-.24,.54,d.y));
      day+=vec3(1.,.67,.25)*(pow(sun,12.)*.28+pow(sun,280.)*.82+smoothstep(.997,.998,sun));
      vec3 dusk=mix(vec3(.34,.19,.47),vec3(.019,.021,.084),smoothstep(-.36,.18,d.y));
      gl_FragColor=vec4(mix(day,dusk,storm)+vec3(.4,.38,.7)*flash,1.);
      #include <colorspace_fragment>
    }`
  }));
  dome.renderOrder=-100;root.add(dome);
  const forks=group(root);
  const silver=new T.MeshBasicMaterial({color:0xcddaff,fog:false,transparent:true,depthWrite:false});
  const purple= a.ice.clone();purple.color.setHex(0xb36aff);
  // Distant fork lightning stays outside the playable corridor.
  for(let j=0;j<2;j++){
    let p=new T.Vector3(0,20,0);
    for(let k=0;k<17;k++){
      const q=new T.Vector3(Math.sin(k*3.51+j*17)*Math.sin(3.781*k)*1.84+k*.4,19-1.74*k,0);
      a.stem(forks,silver,p,q,.066);
      if(k%4===1)a.stem(forks,silver,q,q.clone().add(new T.Vector3(-3-j,-3,0)),.036);
      a.mesh(forks,a.sheet,purple,q.x,q.y,0,7);
      p=q;
    }
  }
  batch(forks);
  const vapor=new T.MeshBasicMaterial({map:cloud(),depthWrite:false,transparent:true,side:T.DoubleSide,fog:false});
  const clouds=new T.InstancedMesh(a.sheet,vapor,150);
  clouds.renderOrder=-20;clouds.frustumCulled=false;root.add(clouds);
  const pose=new T.Object3D();
  const joy=group(root);
  const rainbow=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.43,depthWrite:false,side:T.DoubleSide});
  const geo=new T.RingGeometry(20,22.2,96,6,0,pi);
  const verts=geo.getAttribute("position"),cols=[];
  for(let i=0;i<verts.count;i++){
    const radius=Math.hypot(verts.getX(i),verts.getY(i));
    cols.push(...new T.Color().setHSL((22.2-radius)*.34,1,.66).toArray());
  }
  geo.setAttribute("color",new T.Float32BufferAttribute(cols,3));
  for(const [x,z] of [[-23,-72],[19,-196],[-21,-287]])a.mesh(joy,geo,rainbow,x,-5,z,1);
  batch(joy);
  const pollen=new T.InstancedMesh(a.sheet,a.glint,110);
  pollen.frustumCulled=false;root.add(pollen);
  const rainMat=new T.MeshBasicMaterial({transparent:true,depthWrite:false,color:0xa3ceff,opacity:.44});
  const rain=new T.InstancedMesh(a.sheet,rainMat,300);rain.frustumCulled=false;root.add(rain);
  const warm=new T.Color(0xfffbf7),cold=new T.Color(0x474376);
  return (cam:T.Camera,t:number,storm:number,flash:number,fast:boolean)=>{
    const {x,y,z}=cam.position;
    dome.position.copy(cam.position);uniforms.storm.value=storm;uniforms.flash.value=flash;
    vapor.color.copy(warm).lerp(cold,storm).addScalar(flash*.42);
    joy.visible=storm<.48;rainbow.opacity=.43*(1-T.MathUtils.smoothstep(storm,.12,.48));
    const period=t%5.6,side=Math.floor(t/5.6)%2?1:-1;
    forks.visible=storm>.68 && period<.49;
    if(forks.visible){
      forks.position.set(x+side*27,7,z-41);
      forks.scale.x=-side;silver.opacity=.93*(1-T.MathUtils.smoothstep(period,.08,.49));
      purple.opacity=silver.opacity*.55;
    }
    const start=Math.floor((-z-96)/10);
    const angle=Math.atan2(cam.matrixWorld.elements[8],cam.matrixWorld.elements[10]);
    for(let k=0;k<clouds.count;k++){
      const j=start+Math.floor(k/7),slot=k%7,id=7*j+slot;
      const side=slot%2?-1:1;
      const xx=(slot<2?side*(40+7*Math.sin(j*1.9+slot)):slot<4?side*16:slot===4?0:side*28);
      const yy=slot<2?1+9*Math.cos(id*1.34):slot===4?-13:slot<5?-10:-21;
      pose.position.set(xx+Math.sin(id*11+t*.1)*4,yy+2.4*Math.cos(id*7.77+t*.16),-j*10+Math.sin(id)*4);
      pose.rotation.set(slot>=2?-.46:0,angle,Math.sin(id)*.08,"YXZ");
      const w=slot<2?32:slot<5?26:56;
      const fade=T.MathUtils.smoothstep(Math.abs(pose.position.z-z),5,11);
      pose.scale.set(w,w*(.38+.09*Math.sin(id))*(slot<2?1:fade),1);pose.updateMatrix();clouds.setMatrixAt(k,pose.matrix);
    }
    clouds.instanceMatrix.needsUpdate=true;
    for(let j=0;j<pollen.count;j++){
      const u=(j*.618+t*.21)%1;
      pose.position.set(x+Math.sin(j*7.38+t*.24)*11,y-8+u*14,z-((j*11.77)%24)+4);
      pose.quaternion.copy(cam.quaternion);const s=(fast?.16:.085)*Math.sin(u*pi);
      pose.scale.set(s,s,1);pose.updateMatrix();pollen.setMatrixAt(j,pose.matrix);
    }
    pollen.instanceMatrix.needsUpdate=true;
    rain.visible=storm>.15;rainMat.opacity=storm*.46;
    if(rain.visible){
      for(let j=0;j<rain.count;j++){
        const u=(j*.918+t*1.68)%1;
        pose.position.set(x+Math.sin(j*1.44)*12-2*u,y+8-16*u,z-((j*5.23)%18)-2);
        pose.rotation.set(-.47,angle,-.13,"YXZ");pose.scale.set(.017,.57,1);pose.updateMatrix();rain.setMatrixAt(j,pose.matrix);
      }
      rain.instanceMatrix.needsUpdate=true;
    }
  };
}

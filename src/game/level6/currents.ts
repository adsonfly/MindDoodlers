import * as T from "three";
import { GateArt, group, batch, pi, lit, V } from "../level5/art";
import { type Flight, ambushFlash, rings, debris } from "./skyLogic";

export function currents(root:T.Group,a:GateArt){
  const lavender=lit(0xcd70ff),rose=lit(0xff4591);
  const hoops=rings.map(([s,x,y])=>{
    const halo=group(root,x,y+1.15,-s),frame=group(halo);
    a.ring(frame,a.gold,0,0,0,2.93);
    a.ring(frame,a.skyGold,0,0,.1,2.86).scale.z=.23;
    for(let k=0;k<12;k++){
      const trim=group(frame);trim.rotation.z=k*pi/6;
      const w=k%3===0?.44:.17;
      a.mesh(trim,a.gem,a.gold,0,2.92,.06,w,w*1.55,w*.65);
      a.mesh(trim,a.gem,a.cyan,0,2.92,w*.78,w*.55,w*.86,w*.31);
      if(k%3===0)a.mesh(trim,a.sheet,a.glint,0,2.92,.39,1.85);
    }
    batch(frame);
    const diamond=group(halo);
    a.mesh(diamond,a.gem,a.jade,0,0,0,.5,.77,.51);
    a.mesh(diamond,a.gem,a.cyan,0,0,.05,.47,.71,.5);
    a.mesh(diamond,a.sheet,a.ice,0,0,.14,2.8);
    return {halo,frame,diamond};
  });
  const stones=debris.map(([s,x,y],k)=>{
    const g=group(root,x,y+1,-s);
    a.mesh(g,a.rock,a.dark,0,0,0,1.43,1.38,1.47);
    a.ring(g,rose,0,0,0,1.54,true);
    for(let j=0;j<7;j++){
      const b=group(g);b.rotation.y=j*pi*2/7;
      a.mesh(b,a.gem,lavender,0,0,1.28,.23,.64,.23).rotation.x=.45;
      a.mesh(b,a.rock,a.rockMat,.24,.54,1.1,.4,.58,.6);
    }
    g.rotation.z=k*.9+.38;return batch(g);
  });
  const shield=a.mesh(root,new T.SphereGeometry(1,28,16),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying float rim;
      void main(){vec4 pos=modelViewMatrix*vec4(position,1.);
        rim=1.-max(0.,dot(normalize(-pos.xyz),normalize(normalMatrix*normal)));
        gl_Position=projectionMatrix*pos;}`,
    fragmentShader:`varying float rim;
      void main(){gl_FragColor=vec4(.17,.76,1.,.08+.89*pow(rim,2.));}`
  }),0,0,0,2.62,2.19,2.1);
  const strike=group(root);
  let from=new V(0,-2,0);
  for(let j=0;j<15;j++){
    const to=new V(Math.cos(j*4)*1.17,j*1.5,Math.sin(j*2)*.56);
    a.stem(strike,a.cyan,from,to,.116);
    if(j%3===2)a.stem(strike,lavender,to,new V(-to.x*2.9,to.y-4,to.z-1.6),.063);
    a.mesh(strike,a.sheet,a.ice,to.x,to.y,to.z,4.5);
    from=to;
  }
  batch(strike);
  const sparks=new T.InstancedMesh(a.gem,a.skyGold,26),dummy=new T.Object3D();
  sparks.frustumCulled=false;root.add(sparks);
  // The path of the air current links successive rings. White motes
  // stream toward the next opening, so height changes are visible early.
  const ribbon=a.glint.clone();ribbon.color.setHex(0xb6f7ff);
  const wind=new T.InstancedMesh(a.sheet,ribbon,44);
  wind.frustumCulled=false;root.add(wind);
  const up=new V(0,1,0),along=new V();
  return (r:Flight,cam:T.Camera)=>{
    const t=r.time,z=-cam.position.z;
    const toMill=r.battling || (r.movie==="ambush" && r.filmTime>1);
    wind.visible=toMill || (r.stage==="soar" && !r.movie);
    if(toMill){
      // Streaks pass either side of the kite, leaving the attack lanes clear.
      wind.count=wind.instanceMatrix.count;
      for(let i=0;i<wind.count;i++){
        const k=(i*.618+t*.78)%1,side=i%2?1:-1;
        dummy.position.set(r.p.pos.x+side*(3.7+4.7*(i*.47%1)),r.p.pos.y-2+7*(i*.39%1),r.p.pos.z-17+23*k);
        dummy.quaternion.setFromUnitVectors(up,along.set(.014*side,0,1).normalize());
        dummy.scale.set(.13,3.1*Math.sin(k*pi),1);
        dummy.updateMatrix();wind.setMatrixAt(i,dummy.matrix);
      }
      wind.instanceMatrix.needsUpdate=true;
    }else if(wind.visible){
      const next=rings.findIndex(([s])=>s>r.s);
      wind.count=0;
      for(let i=0;i<wind.instanceMatrix.count&&next>=0;i++){
        const j=next+Math.floor(i/22);
        if(j>=rings.length)break;
        const [s,x,y]=rings[j],[prev,px,py]=j===0?[0,0,5]:rings[j-1];
        const k=(i*.618+t*.45)%1,d=prev+(s-prev)*k;
        if(d<r.s+1)continue;
        const w=i%2===0?1:-1;
        dummy.position.set(px+(x-px)*k+w*(1.64+.27*Math.cos(i+t*3)),py+1+(y-py)*k+.38*Math.sin(i+t*2),-d);
        dummy.quaternion.setFromUnitVectors(up,along.set(x-px,y-py,prev-s).normalize());
        dummy.scale.set(.18,.85*Math.sin(k*pi),1);
        dummy.updateMatrix();wind.setMatrixAt(wind.count++,dummy.matrix);
      }
      wind.instanceMatrix.needsUpdate=true;
    }
    hoops.forEach(({halo,frame,diamond},i)=>{
      const dist=rings[i][0]-z;
      halo.visible=rings[i][0]>r.s && dist<76 && r.stage==="soar";
      if(!halo.visible)return;
      frame.rotation.z=t*.33+i;
      diamond.rotation.y=t*2.13;
      diamond.visible=!(r.state.jewels&(1<<i));
      diamond.position.y=.18*Math.sin(3*t+i);
    });
    stones.forEach((m,k)=>{
      const dist=debris[k][0]-z;
      m.visible=debris[k][0]>r.s && dist<73 && r.stage==="soar";
      m.rotation.y=t*.83;m.rotation.x=t*.49;
    });
    shield.visible=r.shield;shield.position.copy(r.p.pos);shield.position.y+=1.26;
    strike.visible=r.movie==="ambush" && Math.abs(r.filmTime-ambushFlash)<.18;
    if(strike.visible){strike.position.set(5,3,r.p.pos.z-15);strike.scale.x=.78+Math.sin(72*t)*.29;}
    sparks.visible=r.flare>0;
    if(r.flare>0){
      const k=1-r.flare/.55;
      const [,x,y]=rings[r.lastRing];
      for(let i=0;i<sparks.count;i++){
        const angle=i*2.4+1.9*k,d=1+k*(1.65+i%4);
        dummy.position.set(x+d*Math.sin(angle),y+1+d*Math.cos(angle),r.p.pos.z-k*(i%5));
        dummy.scale.set(.09,.23,.12).multiplyScalar(1-k);dummy.rotation.z=-angle;dummy.updateMatrix();
        sparks.setMatrixAt(i,dummy.matrix);
      }
      sparks.instanceMatrix.needsUpdate=true;
    }
  };
}

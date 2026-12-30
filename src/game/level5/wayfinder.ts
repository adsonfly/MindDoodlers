import * as T from "three";
import { paint } from "../level4/trailArt";
import { HEIGHT } from "./gateLogic";
import { guideFor, pinPosition, type Guidance } from "./guide";
import type { GateRun } from "./gateRun";

const stopHeight:Record<Guidance["destination"],number>={
  mirror:2.77,blue:1.46,refuge:.5,prism:2.84,takeoff:.32,gold:1.5,
  ladder:1.63,west:2.94,east:2.94,ride:4.08,
};

function arrowTexture(){
  return paint(192,152,c=>{
    c.lineJoin="round";c.lineWidth=11;
    c.shadowBlur=13;c.shadowColor="#582003";c.shadowOffsetY=9;
    const g=c.createLinearGradient(0,24,0,139);
    g.addColorStop(0,"#ffffec");g.addColorStop(.38,"#ffed56");g.addColorStop(1,"#ff9100");
    c.beginPath();c.moveTo(96,20);c.lineTo(170,83);c.lineTo(170,126);
    c.lineTo(96,78);c.lineTo(22,126);c.lineTo(22,83);c.closePath();
    c.fillStyle=g;c.strokeStyle="#753305";c.stroke();c.fill();
    c.shadowColor="transparent";c.lineWidth=5;c.strokeStyle="#fff4bb";c.stroke();
  });
}

function beaconTexture(){
  return paint(384,384,c=>{
    c.translate(192,192);
    c.shadowBlur=13;c.shadowColor="#ffbc26";c.strokeStyle="#fffacc";
    for(const radius of [128,157]){
      c.beginPath();c.lineWidth=radius===128?8:3;
      c.arc(0,0,radius,0,Math.PI*2);c.stroke();
    }
    c.fillStyle="#ffd438";c.lineWidth=4;
    for(let i=0;i<12;i++){
      c.rotate(Math.PI/6);
      c.beginPath();c.moveTo(0,130);c.lineTo(-9,146);c.lineTo(0,174);c.lineTo(9,146);
      c.closePath();c.fill();c.stroke();
    }
  });
}

// World-space arrows share a draw call. The badge stays crisp when dynamic
// resolution lowers the 3D buffer on a phone.
export class Wayfinder {
  private readonly pin=document.createElement("div");
  private readonly trail=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
    map:arrowTexture(),transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,
  }),14);
  private readonly ring=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
    map:beaconTexture(),transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,
  }));
  private readonly pose=new T.Object3D();
  private readonly point=new T.Vector3();
  constructor(root:T.Group,container:HTMLElement){
    this.pin.className="gate-pin";
    this.pin.hidden=true;
    this.pin.setAttribute("aria-hidden","true");
    container.appendChild(this.pin);
    this.trail.frustumCulled=false;
    this.trail.renderOrder=5;this.ring.renderOrder=4;
    root.add(this.trail,this.ring);
  }
  update(r:GateRun,cam:T.PerspectiveCamera){
    const nav=r.movie || r.stage==="complete"?null:guideFor(r.state,r.p.pos,r.action);
    return this.display(r,cam,nav,HEIGHT);
  }
  display<N extends Pick<Guidance,"ready"|"target"|"path"|"hint"> & Partial<Pick<Guidance,"step"|"destination"|"jump">>>(
    r:Pick<GateRun,"p"|"time"|"yaw"|"fade"|"flip">&{turnTime?:number},
    cam:T.PerspectiveCamera,nav:N|null,height:number){
    const p=r.p,inv=p.gravDir===1;
    this.ring.visible=this.trail.visible=false;
    if(!nav || r.fade>.1 || r.flip || r.turnTime){
      this.pin.hidden=true;
      return nav;
    }
    const {target:[tx,tz],step,destination,ready}=nav;
    const floor=inv?height:0, sign=inv?-1:1;
    const y=floor+sign*.086;
    this.ring.visible=destination!=="takeoff";
    this.ring.position.set(tx,y,tz);
    this.ring.rotation.set(-Math.PI/2,0,r.time*.38);
    this.ring.scale.setScalar((destination==="ride"?5.48:3.85)+.14*Math.sin(4*r.time));
    this.ring.material.opacity=.86+.13*Math.sin(4*r.time);
    this.trail.visible=!ready && p.grounded && !nav.jump;
    let used=0,x=p.pos.x,z=p.pos.z;
    if(this.trail.visible){
      for(const [ax,az] of nav.path){
        const dx=ax-x,dz=az-z,len=Math.hypot(dx,dz);
        // Measure backwards from each bend so the arrows stay planted as
        // Doodle moves. Fade the nearest one instead of sliding it along.
        const limit=ax===tx&&az===tz?len-1.52:len-.58;
        const start=limit-1.22*Math.floor(limit/1.22);
        for(let offset=start;offset<=limit+.001 && used<14 && len>.01;offset+=1.22){
          const fade=used===0 && x===p.pos.x && z===p.pos.z?T.MathUtils.smoothstep(offset,.44,1.36):1;
          const scale=(.79+.12*Math.cos(5*r.time+(len-offset)*1.25))*fade;
          this.pose.position.set(x+dx*offset/len,y+sign*.025,z+dz*offset/len);
          this.pose.rotation.set(-Math.PI/2,Math.atan2(-dx,-dz),0,"YXZ");
          this.pose.scale.set(scale,scale*.91,1);this.pose.updateMatrix();
          this.trail.setMatrixAt(used++,this.pose.matrix);
        }
        x=ax;z=az;
      }
      this.trail.count=used;
      this.trail.instanceMatrix.needsUpdate=true;
    }
    // Once in range, emphasize the button instead of covering the character.
    if(ready || nav.jump || !p.grounded && destination==="takeoff"){
      this.pin.hidden=true;
      return nav;
    }
    cam.updateMatrixWorld();
    this.point.set(tx,floor+sign*(destination?stopHeight[destination]:1.65),tz).project(cam);
    const side=(tx-p.pos.x)*Math.cos(r.yaw)-(tz-p.pos.z)*Math.sin(r.yaw);
    const behind=(tx-p.pos.x)*Math.sin(r.yaw)+(tz-p.pos.z)*Math.cos(r.yaw)>1;
    const pin=pinPosition(this.point.x,this.point.y,this.point.z>1||behind,side,inv);
    const edge=pin.facing==="left" || pin.facing==="right";
    if(edge)nav.hint=pin.facing==="left"?"Turn left":"Turn right";
    // Numbered stops belong to the gate. Other chapters use the world
    // beacon, showing a small directional chevron only if it leaves frame.
    this.pin.hidden=step===undefined && !edge;
    if(this.pin.hidden)return nav;
    this.pin.classList.toggle("sky-bearing",step===undefined);
    const label=step===undefined?"":String(step);
    if(this.pin.textContent!==label)this.pin.textContent=label;
    if(this.pin.dataset.facing!==pin.facing)this.pin.dataset.facing=pin.facing;
    this.pin.style.transform="translate3d("+pin.x+"vw,"+pin.y+"vh,0) translate(-50%,-50%)";
    return nav;
  }
  dispose(){this.pin.remove();}
}

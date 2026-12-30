import * as T from "three";
import { batch, GateArt, group, pi, V, ease } from "./art";
import { HEIGHT as H, pads, roads, targets } from "./gateLogic";
import { buildSacredDiamondMesh } from "../level4/caveHeistWorld";

export function archway(root:T.Group,a:GateArt) {
  const scenery=group(root);
  // The five stone spans slide into the cliff in sequence. Their undersides
  // remain visible from the side when the camera follows the falling child.
  const spans=Array.from({length:5},(_,i)=>{
    const g=group(root,0,0,.9-6.2*i);
    a.block(g,a.stone,0,-.42,0,4.45,.84,6.2,true);
    for(const s of [-1,1]){
      a.block(g,a.jade,s*2,-.1,0,.36,.38,6.2);
      a.block(g,a.gold,s*2,.1,0,.21,.08,6.2);
    }
    return batch(g);
  });
  for(const s of pads){
    const z=(s.back+s.front)/2,depth=s.front-s.back;
    a.block(scenery,a.jade,0,H+.43,z,s.width,.8,depth,true);
    a.block(scenery,a.ceiling,0,H-.007,z,s.width-.53,.03,depth-.14);
    a.mesh(scenery,a.sheet,a.chart,0,H-.025,z,s.width-.55,depth-.17,1).rotation.x=pi/2;
    for(const sx of [-1,1])for(const sz of [-1,1]){
      const q=group(scenery,sx*(s.width*.5-.75),H-.038,z+sz*(depth*.5-.67));
      a.block(q,a.gold,0,0,0,1.16,.027,.073).rotation.y=-sx*sz*.79;
      a.mesh(q,a.gem,a.cyan,-sx*.41,0,-sz*.41,.117,.054,.117);
    }
    a.block(scenery,a.stone,0,H+.13,z,s.width-.15,.26,depth);
    for(const side of [-1,1]){
      const x=side*(s.width/2-.19);
      a.block(scenery,a.gold,x,H+.1,z,.25,.42,depth);
      a.block(scenery,a.dark,x,H-1.1,z,.5,2.55,.63,true);
      for(const lift of [.36,1.79,2.24])a.block(scenery,a.gold,x,H-lift,z,.61,.1,.7,true);
      a.block(scenery,a.jade,x,H-1.1,z,.31,1.23,.69);
      a.mesh(scenery,a.gem,a.skyGold,x,H-2.55,z,.29,.59,.29);
      a.mesh(scenery,a.sheet,a.glow,x,H-2.55,z,1.65,1.65,1);
      a.stem(scenery,a.gold,new V(x,H+.5,z),new V(side*11,H+4,z),.075);
    }
    a.ring(scenery,a.gold,0,H-.045,z,1.48,true);
    a.ring(scenery,a.jade,0,H-.032,z,1.73,true);
    for(let n=0;n<16;n++){
      const q=group(scenery,0,H-.048,z); q.rotation.y=n*pi/8;
      a.mesh(q,a.gem,n%4?a.gold:a.skyGold,1.99,0,0,.24,.067,.084);
    }
  }
  const mirrors=[targets.mirror,targets.prism].map(([x,z],i)=>{
    const g=group(root,x,i?H:0,z);
    if(i)g.rotation.z=pi;
    a.mesh(g,a.base,a.jade,0,.29,0,.7,.58,.7);
    a.mesh(g,a.drum,a.gold,0,.57,0,.68,.12,.68);
    const disc=group(g,0,1.55,0);
    a.mesh(disc,a.drum,a.jade,0,0,0,.83,.21,.83).rotation.x=pi/2;
    a.mesh(disc,a.drum,a.lookingGlass,0,0,.11,.73,.05,.73).rotation.x=pi/2;
    a.ring(disc,a.gold,0,0,.145,.735);
    a.mesh(disc,a.sheet,a.glint,-.34,.37,.19,.51,.51,1);
    a.mesh(g,a.drum,a.gold,0,.14,0,.77,.098,.77);
    for(let n=0;n<12;n++){
      const a0=n*pi/6;
      a.mesh(g,a.gem,a.gold,.607*Math.sin(a0),.348,.607*Math.cos(a0),.055,.147,.055);
    }
    a.ring(disc,a.gold,0,0,.1,.87);
    for(let k=0;k<12;k++){
      const q=k*pi/6;
      a.mesh(disc,a.gem,a.gold,Math.cos(q)*.98,Math.sin(q)*.98,.05,.12,.23,.09).rotation.z=q-pi/2;
    }
    a.mesh(disc,a.gem,a.gold,0,0,.18,.215,.45,.108);
    a.mesh(disc,a.gem,a.skyGold,0,0,.25,.102,.224,.051);
    a.ring(g,a.gold,0,.055,0,1.14,true);
    if(!i)a.pool(g,0,0,0,1.26);
    return batch(disc);
  });

  const flowers=[targets.blue,targets.gold].map(([x,z],i)=>{
    const g=group(root,x,i?H:0,z);
    if(i)g.rotation.z=pi;
    const col=i?a.gold:a.jade,light=i?a.skyGold:a.cyan;
    a.mesh(g,a.drum,col,0,.46,0,.08,.92,.08);
    for(let j=0;j<9;j++){
      const petal=group(g);petal.rotation.y=j*pi*2/9;
      a.mesh(petal,a.leaf,light,.43,.86,0,.45,.135,.24).rotation.z=.35;
      a.mesh(petal,a.leaf,a.jade,.32,.24,0,.34,.075,.13).rotation.z=.5;
    }
    a.mesh(g,a.gem,i?a.gold:a.skyGold,0,1,0,.32,.45,.32);
    a.ring(g,light,0,.04,0,1.35,true);
    a.mesh(g,a.sheet,i?a.glow:a.ice,0,1,0,3.2,3.2,1);
    return batch(g);
  });
  const bridges=roads.map(path=>{
    const g=group(root);
    for(const s of path){
      const z=(s.front+s.back)/2,d=s.front-s.back;
      a.block(g,a.dark,s.x,H+.12,z,s.width,.24,d);
      a.mesh(g,a.sheet,a.ribbon,s.x,H-.012,z,s.width,d,1).rotation.x=pi/2;
      for(const side of [-1,1]){
        const x=s.x+side*(s.width/2-.08);
        a.block(g,a.gold,x,H+.055,z,.15,.22,d);
        for(let j=0;j<d-.12;j+=.37)
          a.block(g,a.skyGold,x-side*.16,H-.036,s.front-j-.12,.088,.04,.21);
      }
      for(let j=.9;j<d;j+=1.72)for(const side of [-1,1]){
        a.mesh(g,a.gem,a.cyan,s.x+side*(s.width/2-.44),H-.035,s.front-j,.066,.025,.17);
      }
      if(s.id==="east"||s.id==="jump") {
        a.block(g,a.skyGold,s.x,H-.035,s.id==="east"?s.back+.11:s.front-.11,s.width,.055,.2);
      }
    }
    return batch(g);
  });
  const echo=group(root);
  for (const s of roads.flat()){
    const z=(s.front+s.back)/2,d=s.front-s.back;
    a.block(echo,a.dark,s.x,H+.09,z,s.width,.12,d);
    for(const side of [-1,1])a.block(echo,a.jade,s.x+side*(s.width*.5-.06),H+.03,z,.12,.08,d);
  }
  batch(echo);
  const lead=a.mesh(root,a.sheet,a.ice,0,H-.08,0,3.8,3.8,1);
  lead.rotation.x=pi/2;
  const altar=group(root,0,0,19);
  a.mesh(altar,a.base,a.jade,0,.73,0,1.26,1.46,1.26);
  a.mesh(altar,a.drum,a.gold,0,1.45,0,1.33,.28,1.33);
  a.ring(altar,a.gold,0,2.95,-.66,2.46);
  a.ring(altar,a.jade,0,2.95,-.66,2.75);
  for(let i=0;i<20;i++){
    const angle=i*pi/10;
    a.mesh(altar,a.gem,a.gold,Math.sin(angle)*2.92,2.95+Math.cos(angle)*2.92,-.66,.16,.51,.17).rotation.z=-angle;
  }
  a.pool(altar,0,0,0,3.1);batch(altar);
  const jewel=buildSacredDiamondMesh(1.23);root.add(jewel);
  const sundial=group(root,0,.049,19);
  a.mesh(sundial,a.sheet,a.shade,0,0,-4.48,2.6,10,1).rotation.x=-pi/2;
  a.mesh(sundial,a.sheet,a.glow,0,2.91,-.41,6.9,6.9,1);
  const beam=a.mesh(root,a.drum,a.skyGold,0,3,19,.023,1,.023);
  const reflected=beam.clone();root.add(reflected);
  const ray=(obj:T.Mesh,start:T.Vector3,finish:T.Vector3,k:number)=>{
    const v=finish.clone().sub(start);
    obj.visible=k>0;
    obj.position.copy(start).lerp(finish,k/2);
    obj.scale.y=v.length()*k;
    obj.quaternion.setFromUnitVectors(new V(0,1,0),v.normalize());
  };
  const leaf=a.mesh(root,a.leaf,a.gold,0,0,0,.18,.036,.08);
  batch(scenery);
  return {update(t:number,intro:number,first:number,second:number,turns:number,hideAltar:boolean){
    jewel.visible=altar.visible=sundial.visible=!hideAltar;
    sundial.rotation.y=-.98+ease(intro,2.2,4.12)*1.37;
    echo.visible=intro>7.4 && first<1;
    echo.scale.x=.01+.99*ease(intro,7.4,9.8);
    jewel.position.set(0,2.98+.11*Math.sin(t*3),19);jewel.rotation.y=t*1.94;
    ray(beam,jewel.position,new V(-3.25,1.55,10.8),ease(intro,2.25,3.85));
    if(hideAltar)beam.visible=false;
    lead.visible=first===1;
    lead.position.z=2.2-(t%2.4)*5;
    ray(reflected,new V(-3.25,1.55,10.8),new V(0,H-.1,4.35),Math.max(first,ease(intro,14.2,15.62)*.71));
    spans.forEach((g,i)=>{
      const u=ease(intro,4.08+i*.82,5.22+i*.82);
      g.visible=u<1;
      g.position.x=(i%2?1:-1)*u*13;g.position.y=-u*3.5;g.rotation.z=u*.34;
    });
    mirrors[0].rotation.y=-.65+first*1.13;
    mirrors[1].rotation.y=-.95+turns*.78;
    flowers.forEach((g,i)=>{g.rotation.y=t*.88;g.scale.setScalar((i?1:ease(intro,14.04,15.16))*(.94+.065*Math.sin(t*3+i)));});
    [first,second].forEach((value,i)=>{
      const g=bridges[i];g.visible=value>0;
      g.position.y=H*(1-value);g.scale.y=value;
      g.scale.x=.025+value*.975;
    });
    leaf.visible=first===1;
    leaf.position.set(.3*Math.sin(t*2),H-.11-1.2*(1-t%2/2)**2,1.5-t%2);
    leaf.rotation.y=t*3;
  }};
}

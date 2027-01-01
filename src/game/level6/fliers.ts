import * as T from "three";
import { GateArt, V, solid, lit, group, batch, pi } from "../level5/art";

// Convex ridges give individual flight feathers a catchlight as the wrist rolls.
function blade(){
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute([
    0,0,0, .15,.44,0, .62,.38,0, 1,-.14,0, .46,-.46,0, .09,-.36,0,
    .44,.04,.17, .44,.04,-.1],3));
  const idx:number[]=[];
  for(let i=0;i<6;i++)idx.push(6,(i+1)%6,i,7,i,(i+1)%6);
  g.setIndex(idx);const flat=g.toNonIndexed();flat.computeVertexNormals();return flat;
}
function bill(){
  const g=new T.BufferGeometry(),v:number[]=[],ix:number[]=[];
  const rows=[[0,.31,.24,0],[.32,.29,.19,.015],[.57,.18,.125,-.04],[.71,.09,.102,-.17],[.66,.01,.01,-.34]];
  rows.forEach(([z,w,h,y],i)=>{
    v.push(-w,y,z,0,y+h,z,w,y,z,0,y-.09,z);
    if(i)for(let j=0;j<4;j++){
      const a=(i-1)*4+j,b=(i-1)*4+(j+1)%4;ix.push(a,a+4,b,b,a+4,b+4);
    }
  });
  g.setAttribute("position",new T.Float32BufferAttribute(v,3));g.setIndex(ix);g.computeVertexNormals();return g;
}
export function stormRaven(parent:T.Group,a:GateArt){
  const root=group(parent),body=group(root),head=group(body,0,.56,.68),jaw=group(head,0,-.14,.38);
  const black=solid(0x12152f,undefined,.49),steel=solid(0x3b4978,undefined,.44);
  const blue=solid(0x222a52,undefined,.33),violet=lit(0xb961ff),core=lit(0xffeaff);
  const aura=a.ice.clone();aura.color.setHex(0xb02dff);
  const feather=blade(),breast=group(body);
  a.mesh(breast,a.leaf,black,0,0,-.24,.84,.84,1.35);
  for(let i=0;i<4;i++){
    const ring=a.ring(breast,i===0?a.gold:blue,0,.35-i*.18,.2-i*.08,.79-i*.045,true);
    ring.rotation.x=1.1;
  }
  const shield=group(body,0,-.03,1.02);
  a.mesh(shield,a.gem,a.gold,0,0,0,.32,.44,.14);
  a.mesh(shield,a.gem,violet,0,.01,.08,.23,.34,.12);
  a.mesh(shield,a.gem,core,0,.02,.165,.087,.19,.07);
  a.mesh(shield,a.sheet,aura,0,0,.26,1.44);
  const face=group(head);
  a.mesh(face,a.leaf,black,0,0,0,.69,.61,.69);
  const brass=solid(0xe2953e,undefined,.35);brass.side=T.DoubleSide;
  a.mesh(face,bill(),brass,0,-.09,.36,1);
  a.mesh(jaw,a.spire,a.bronze,0,-.07,.2,.205,.53,.102).rotation.x=pi/2;
  const tail=group(body,0,.08,-1);
  for(let j=-3;j<=3;j++){
    const f=group(tail);f.rotation.set(1.37,pi*.5+j*.16,0,"YXZ");
    a.mesh(f,feather,j%2?black:steel,0,0,0,1.96-.16*Math.abs(j),.42,.65);
  }
  batch(tail);
  const wings=[-1,1].map(s=>{
    const mask=group(face);mask.scale.x=s;
    const eye=group(mask,.332,.05,.52);
    eye.rotation.set(0,.43,.37,"YXZ");
    a.mesh(eye,a.leaf,violet,0,0,0,.219,.105,.081);
    a.mesh(eye,a.leaf,core,-.03,0,.061,.081,.084,.031);
    a.mesh(eye,a.sheet,aura,0,0,.12,.88,.73);
    a.mesh(eye,feather,steel,-.266,.079,.09,.77,.22,.55).rotation.z=.075;
    for(let j=0;j<4;j++){
      const g=group(mask,.1,.39-.21*j,.09);
      g.rotation.set(0,.76,.71-j*.39,"YXZ");
      a.mesh(g,feather,j%2?blue:steel,0,0,0,1+j*.04,.43,.62);
      a.mesh(g,feather,j===1?a.gold:black,.21,.035,.08,.68,.12,.42);
    }
    a.mesh(mask,a.leaf,brass,.12,-.016,.8,.038,.032,.076);
    const flank=group(breast);flank.scale.x=s;
    for(let j=0;j<5;j++){
      const tuft=group(flank,.03,.32-.18*j,.85-.036*j);
      tuft.rotation.set(0,.33,-.41,"YXZ");
      a.mesh(tuft,feather,j%2?steel:blue,0,0,0,.89-j*.053,.38,.54);
    }
    const leg=group(body,.345*s,-.44,.06);
    a.mesh(leg,a.base,steel,0,-.24,0,.164,.53,.17);
    a.mesh(leg,a.drum,a.gold,0,-.49,0,.159,.1,.164);
    for(let j=-1;j<=1;j++){
      const claw=group(leg);claw.rotation.y=j*.55;
      a.stem(claw,brass,new V(0,-.52,0),new V(0,-.64,.35),.068);
      a.mesh(claw,a.spire,a.gold,0,-.717,.36,.072,.24,.07).rotation.x=2.88;
    }
    batch(leg);
    const mirror=group(body,.54*s,.24,0);mirror.scale.x=s;
    const shoulder=group(mirror),arm=group(shoulder),wrist=group(shoulder,1.73,.14,0);
    for(const [part,n] of [[arm,0],[wrist,1]] as const){
      a.stem(part,steel,new V(),new V(1.73,.14,0),.177);
      a.mesh(part,a.drum,a.gold,0,0,0,.31,.41,.31).rotation.x=pi/2;
      a.mesh(part,a.gem,black,0,0,.2,.27,.27,.15);
      a.mesh(part,a.gem,violet,0,0,.32,.135,.135,.088);
      for(let j=0;j<8;j++){
        const f=group(part,.18+j*.199,.05+j*.008,-.09);
        f.rotation.set(.91-j*.054,0,n? -1.27+j*.19:-1.35+j*.072,"ZXY");
        const len=n?1.62+j*.176:1.49+j*.037;
        a.mesh(f,feather,[blue,black,steel][j%3],0,0,0,len,.49,.72);
        a.mesh(f,feather,j%3===1?violet:steel,.34,.024,.122,len*.74,.088,.19);
        a.mesh(f,feather,j%2?blue:steel,-.04,0,.116,len*.53,.46,.72);
        a.mesh(f,feather,j%3===0?a.gold:black,-.07,.02,.232,len*.32,.31,.53);
      }
      a.stem(part,a.gold,new V(.11,.14,.12),new V(1.7,.29,.12),.043);
      batch(part);
    }
    return {shoulder,wrist,leg};
  });
  batch(face);batch(breast);batch(shield);
  return {root,wrists:wings.map(w=>w.wrist),update(t:number,fold:number,dive:number,talk:boolean,look:number,hit=0,broken=false,charge=0){
    shield.visible=!broken;
    shield.scale.setScalar(1+.16*charge+.15*Math.sin(t*11)*charge);
    const flash=Math.min(hit*6,1);
    steel.emissive.setRGB(.63*flash,.27*flash,.12*flash+.07*charge);
    blue.emissive.setRGB(.24*flash,.09*flash,.22*flash+.05*charge);
    violet.color.setHex(broken?0x74cedf:0xb961ff).lerp(core.color,flash);
    aura.opacity=broken?.26:.85+charge*.15;
    const beat=t*(3.62),fly=1-fold;
    body.position.y=.22*Math.sin(beat-.8)*fly+.036*Math.cos(t*3);
    body.rotation.x=fold*-.44+dive*.33+.07*Math.cos(beat)*fly;
    head.rotation.set(.08*Math.sin(beat+.56)+fold*.56-dive*.24+(broken&&!talk?.24:0),look,.07*Math.cos(t*2)+.12*flash);
    jaw.rotation.x=talk?.09+.33*Math.abs(Math.sin(t*10)*Math.cos(t*2)):.03;
    tail.rotation.x=.26*Math.sin(beat+.67)*fly-.22;
    for(const {shoulder,wrist,leg} of wings){
      shoulder.rotation.set(.16*Math.cos(beat),fold*1.12+dive*.63,.19+fly*.58*Math.sin(beat)-fold*.29,"YXZ");
      wrist.rotation.set(.12*Math.sin(beat-1.7),.13+fold*.43+dive*.36,fly*(.47*Math.sin(beat-1.05)-.2)-fold*.28);
      leg.rotation.x=fly*(1.14+.19*Math.cos(beat))-fold*.22;
    }
  }};
}

export function redKite(parent:T.Group,a:GateArt){
  const root=group(parent),sail=group(root),scarlet=solid(0xf52137),wine=solid(0xa90e31);
  scarlet.side=wine.side=T.DoubleSide;scarlet.emissive.setHex(0x820718);
  const nose=new V(0,.7,-1.25),keel=new V(0,-.18,1.05),hub=new V(0,.57,0);
  const tails=[-1,1].map(s=>{
    const tip=new V(s*2.16,-.2,.25),rib=new V(s*1.43,.23,-.28);
    const rear=new V(s*.9,.04,.51);
    for(const [left,right,mat] of [[nose,rib,scarlet],[rib,tip,wine],[tip,rear,scarlet],[rear,keel,wine]] as const){
      const geom=new T.BufferGeometry().setFromPoints([left,right,hub]);geom.computeVertexNormals();
      a.mesh(sail,geom,mat,0,0,0,1);a.stem(sail,a.gold,left,right,.032);
    }
    a.stem(sail,a.skyGold,hub,tip,.022);a.stem(sail,a.gold,nose,rear,.019);
    const stream=group(root,tip.x,tip.y,tip.z);
    return Array.from({length:12},(_,k)=>a.block(stream,k===2||k===9?a.skyGold:a.flag,0,0,0,.14-.005*k,.032,.19));
  });
  a.stem(sail,a.gold,keel,nose,.033);
  a.mesh(sail,a.gem,a.skyGold,0,.18,.62,.19,.27,.1);
  batch(sail);
  const lines=[-1,1].map(s=>({
    s,tip:new V(s*1.48,.01,.21),hub:new V(0,.4,-.25),
    outer:a.mesh(root,a.drum,a.bronze,0,0,0,1),inner:a.mesh(root,a.drum,a.gold,0,0,0,1),
    grip:a.mesh(root,a.leaf,a.gold,0,0,0,.047),
  }));
  const hand=new V(),up=new V(0,1,0),dir=new V();
  function tie(m:T.Mesh,start:T.Vector3,end:T.Vector3,w:number){
    m.position.copy(start).lerp(end,.5);dir.copy(end).sub(start);
    m.scale.set(w,dir.length(),w);m.quaternion.setFromUnitVectors(up,dir.normalize());
  }
  return {root,update(t:number,bank:number,pitch:number,hero:T.Vector3,glide:boolean,phase:number,roll:number){
    root.rotation.z=bank+.038*Math.sin(3*t);
    root.rotation.x=pitch+.035*Math.cos(4*t);
    // Convert the grips into the moving sail's space so the lines follow
    // the existing animated Doodle pose even when the wings roll.
    for(const {s,tip,hub,outer,inner,grip} of lines){
      if(glide){
        hand.set(.55*s*Math.cos(roll)-.96*Math.sin(roll),.79+.17*Math.cos(roll)+.55*s*Math.sin(roll)+.047*s*Math.cos(2*pi*phase),.04);
        hand.add(hero);root.worldToLocal(hand);
      }else if(hero.distanceToSquared(root.position)<16){
        hand.copy(hero);hand.x+=s*.28;hand.y+=1.04;root.worldToLocal(hand);
      }else hand.set(.27*s,-1.67,0);
      tie(outer,hand,tip,.021);tie(inner,hand,hub,.015);grip.position.copy(hand);
    }
    tails.forEach((r,j)=>{
      let y=0,x=0,z=0;
      r.forEach((m,i)=>{
        const th=.52*Math.cos(7*t-i*.64+j)-.29;
        m.rotation.x=-th;m.rotation.y=.19*Math.sin(6*t-i*.53+j);
        const u=.167*Math.sin(m.rotation.y),v=.17*Math.sin(th),w=.17*Math.cos(th);
        m.position.set(x+u*.5,y+v*.5,z+w*.5);x+=u;y+=v;z+=w;
      });
    });
  }};
}

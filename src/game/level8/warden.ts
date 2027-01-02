import * as T from "three";
import {ease,group,pi,solid,V} from "../level5/art";
import type {SunArt} from "./palace";
import {boss,centre,graves,type EnemyKind} from "./route";
import type {SunRun} from "./run";

// A single palette per primitive. All limbs of every soldier share six draw calls.
export function army(root:T.Group,a:SunArt){
  const ivory=0xffedc8,linen=0xd1a573,ink=0x221d33,gold=0xffaf27,jade=0x087487;
  const matrix=new T.Matrix4(),color=new T.Color(),body=new T.Matrix4(),part=new T.Object3D();
  function pool(geo:T.BufferGeometry,limit:number,unlit=false){
    const m=new T.InstancedMesh(geo,unlit?new T.MeshBasicMaterial():solid(0xffffff),limit);
    m.castShadow=!unlit;m.receiveShadow=true;m.frustumCulled=false;m.count=0;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(m);
    return m;
  }
  const box=pool(a.cube,1450),head=pool(a.leaf,760),band=pool(new T.CylinderGeometry(.95,1,1,10),1680);
  const shard=pool(a.gem,780),light=pool(a.gem,520,true),ring=pool(a.torus,64,true);
  const batches=[box,head,band,shard,light,ring];
  function piece(m:T.InstancedMesh,c:number,x:number,y:number,z:number,w:number,h=w,d=w,pitch=0,tilt=0){
    if(m.count>=m.instanceMatrix.count)return;
    part.position.set(x,y,z);part.rotation.set(pitch,0,tilt);part.scale.set(w,h,d);part.updateMatrix();
    m.setMatrixAt(m.count,matrix.multiplyMatrices(body,part.matrix));m.setColorAt(m.count++,color.setHex(c));
  }
  function at(x:number,y:number,z:number,yaw=0,s=1,tilt=0){
    part.position.set(x,y,z);part.rotation.set(0,yaw,tilt,"YXZ");part.scale.setScalar(s);part.updateMatrix();
    body.copy(part.matrix);
  }
  function person(kind:EnemyKind,x:number,y:number,z:number,yaw:number,size:number,walk:number,raise:number,
      hit=false,fall=0,free=false,stone=false,lit=false){
    at(x,y,z,yaw,size,fall*pi*.52);
    const king=kind==="pharaoh",giant=kind==="giant",guard=kind==="guardian",priest=kind==="priest";
    const armor=king||guard||priest,bone=hit?0xffffff:stone?0x9f7250:free?0x9a5736:ivory;
    const accent=hit?ivory:stone?linen:king?gold:priest?0xb95df3:kind==="hunter"?0xde442e:jade;
    const wrap=free?jade:stone?0xae7e59:linen;
    const sway=Math.sin(walk),breathe=.046*Math.sin(walk*2);
    at(x,.035,z,yaw,size);piece(head,0x412c32,0,0,0,.66,.025,.52);
    at(x,y,z,yaw,size,fall*pi*.52);
    piece(band,free?ivory:wrap,0,1.04+breathe,0,.345,.92,.26);
    for(let k=0;k<6;k++)piece(band,k%2?bone:wrap,0,.78+k*.126+breathe,0,.31+k*.014,.137,.279,0,(k%2?1:-1)*.065);
    piece(band,accent,0,.82+breathe,0,.377,.139,.295);
    piece(shard,gold,0,.83+breathe,.3,.113,.151,.046);
    if(armor||free){
      for(let k=0;k<4;k++)piece(band,k%2?accent:gold,0,1.31+k*.068+breathe,0,.483-.034*k,.07,.322);
      piece(light,lit?0x80ffff:0xff3929,0,1.24+breathe,.34,.141,.201,.097);
    }
    const h=1.87+breathe;
    piece(head,free?bone:ink,0,h,0,.368,.388,.321);
    for(const s of [-1,1]){
      piece(light,stone?0xb87b3c:free?ink:hit?0xffffff:priest?0xf380ff:0xff4a17,s*.143,h+.023,.308,.104,.055,.059,0,s*.24);
      if(king||priest){
        piece(box,king?jade:ink,.408*s,h-.09,-.09,.235,.93,.44,0,s*.179);
        for(let j=0;j<6;j++)piece(box,accent,s*(.47-j*.022),h-.46+j*.135,.14,.23,.043,.044,0,s*.179);
      }
    }
    for(let j=0;j<4;j++)piece(band,free?ink:j%2?bone:wrap,0,h+[-.22,-.103,.163,.274][j],0,
      j===3?.276:.377,.146,j===3?.263:.338,0,(j-1.4)*.073);
    piece(head,bone,0,h+.31,0,.26,.084,.255);
    if(armor||giant){
      piece(band,accent,0,h+.185,0,.425,.14,.395);
      piece(shard,gold,0,h+.329,.379,.108,.28,.09);
      if(king){
        piece(head,gold,0,h+.527,-.082,.486,.499,.17);
        piece(head,0x9f281d,0,h+.56,.045,.366,.37,.12);
        piece(shard,jade,0,h-.336,.297,.094,.271,.08);
      }
    }
    for(const s of [-1,1]){
      const v=s*sway,leg=v*.45;
      piece(band,wrap,s*.185,.418,leg*.37,.139,.739,.155,leg);
      for(let k=0;k<3;k++)piece(band,bone,s*.185,.24+.157*k,leg*(.56-.157*k),.154,.082,.163,leg);
      piece(head,bone,s*.185,.114+.061*Math.abs(v),leg*.73+.1,.164,.134,.25);
      const bend=(free?.28:king?.56:1.08)+.21*v+raise*1.28;
      const sy=Math.cos(bend),sz=Math.sin(bend),ax=s*(giant?.61:.467),ay=1.41+breathe;
      piece(head,armor?accent:bone,ax,ay,0,.203,.205,.197);
      piece(band,wrap,ax,ay-sy*.414,sz*.414,.133,.837,.142,-bend);
      for(let k=0;k<3;k++)piece(band,k===2&&armor?gold:bone,ax,ay-sy*(.28+.19*k),sz*(.28+.19*k),.147,.105,.149,-bend);
      const hand=ay-sy*.85,front=sz*.85;
      piece(head,bone,ax,hand,front,.164,.176,.188);
      if(s<0&&(king||guard)){
        piece(box,jade,ax,hand,front+.12,.72,1.02,.137);
        for(const u of [-1,1])piece(box,gold,ax+u*.34,hand,front+.21,.072,1.05,.072);
        piece(shard,gold,ax,hand,front+.25,.29,.45,.11);
      }
      if(s===1&&(king||priest)){
        piece(band,gold,ax,hand+.25,front,.052,2.13,.052);
        piece(shard,king?ivory:accent,ax,hand+1.39,front,.22,.67,.143);
      }
      if(s>0&&kind==="archer")piece(ring,0xd66a31,ax,hand,front+.05,.338,.68,.35);
      if(giant)piece(head,0x583b37,ax,hand,front,.323,.33,.31);
    }
  }
  const aura=group(root);
  const slash=a.mesh(aura,new T.TorusGeometry(1,.048,5,34,4.15),a.skyGold,0,0,0,1);
  const shield=a.mesh(aura,a.leaf,new T.MeshBasicMaterial({color:0x6cebff,wireframe:true,transparent:true,opacity:.34}),0,1,0,1.73);
  const bolt=(x:number,z:number,t:number)=>{
    at(x,0,z);
    for(let j=0;j<10;j++)piece(light,j%2?0x68faff:0xffffff,.28*Math.sin(t*38+j),j*1.4+.7,0,.19,1.71,.18,0,j%2?.34:-.34);
  };
  return (r:SunRun)=>{
    const {movie,f,t,fight:b,stage,x,z}=r;
    for(const m of batches)m.count=0;
    const rising=movie==="rising",end=stage==="complete",q=end&&!movie?34:f;
    if(rising||r.battling||end){
      const clear=end&&q>=5;
      for(let j=0;j<graves.length;j++){
        const [gx,gz]=graves[j],u=rising?ease(f,4.3+(j%7)*.65,7.4+(j%7)*.65):1;
        const dir=Math.atan2(-gx,centre-gz),s=clear?1.02:.93;
        if(u>0&&(!r.battling||stage==="army"&&j%2===0||clear)){
          const step=1.45+Math.sin(j*9)*.44+(rising?ease(f,8,15)*3:0);
          person("wrapped",gx+Math.sin(dir)*step,-2.31*(1-u),gz+Math.cos(dir)*step,dir,s,t*(rising?4:.5)+j,.12,false,0,clear);
        }
        if(rising&&f>3&&j===0){
          at(gx+1,-1.21+1.11*ease(f,3,4.4),gz+.8);
          piece(band,linen,0,.37,0,.18,1,.18);piece(head,ivory,0,.99,0,.24,.29,.16);
          for(let k=0;k<4;k++)piece(band,ivory,k*.11-.16,1.28,0,.047,.37,.054,0,(1.5-k)*.16);
        }
      }
      if(rising&&f>17.42&&f<18.42)for(const v of [-5,0,5])bolt(v,centre,t);
    }
    if(!boss(stage)&&!end)person("pharaoh",0,1.72,-51,0,4.7,0,0,false,0,false,true);
    if(movie==="pharaoh")person("pharaoh",0,1.72*(1-ease(f,6,11)),-51+8*ease(f,6,11),0,
      4.7-2.58*ease(f,6,11),f,Math.sin(ease(f,4,10)*pi),false,0,false,f<4);
    if(end&&q<6)person("pharaoh",0,0,centre-8,0,3.26,0,0,true,ease(q,.3,4));
    for(const m of b.mobs){
      if(movie==="pharaoh")continue;
      const lift=m.kind==="pharaoh"?0:Math.sin(pi*ease(b.thunder,.69,2.45))*4.6+(b.carried===m?2.23*Math.sin(pi*b.air/.86):0);
      person(m.kind,m.x,-2.5*m.size*m.rise/1.25+lift,m.z,m.yaw,m.size,m.stride,
        m.wind?1-m.wind/m.duration:m.swung*1.44,!!m.hit,m.fall?1-m.fall/.68:0,false,false,b.open>0);
      if(m.wind){
        const shock=m.attack==="quake",radius=shock?6.3:m.kind==="pharaoh"?3.4:1.95;
        at(shock?m.x:m.aimX,.173,shock?m.z:m.aimZ);
        piece(ring,0xff3926,0,0,0,radius,radius,.6,pi/2);
        piece(ring,0xffac29,0,.04,0,radius*m.wind/m.duration,radius*m.wind/m.duration,.6,pi/2);
      }
      if(m.life&&m.life<m.max&&m.kind!=="pharaoh"){
        at(m.x,2.6*m.size+lift,m.z,r.yaw);
        piece(box,ink,0,0,0,1.47,.162,.06);piece(box,0xff4a1e,0,0,.064,m.life/m.max*1.43,.129,.08);
      }
    }
    for(const s of b.shots){
      at(s.x,1,s.z,Math.atan2(s.vx,s.vz));
      if(s.rock)piece(head,0x723829,0,0,0,1.19,1.19,1.19,t*6);
      piece(light,0xffba4b,0,0,0,.12,.12,1.33);
    }
    for(const e of b.fx){
      const u=1-e.time/e.length;
      if(e.kind==="bolt"){bolt(e.x,e.z,t);continue;}
      at(e.x,.22,e.z);
      const burst=e.kind==="ring",c=e.kind==="shield"?0x5ffffa:e.kind==="dust"?linen:0xffdd87;
      if(burst||e.kind==="parry"){
        const w=.6+u*(b.thunder?25:6);
        piece(ring,c,0,0,0,w,w,1.53,pi/2);
      }
      for(let k=0;k<13;k++){
        const theta=k*2.4,d=(.5+u*3)*(burst?2:1);
        piece(shard,c,d*Math.cos(theta),.73+Math.sin(u*pi)*(k%5)*.56,d*Math.sin(theta),.12*(1-u),.27*(1-u),.14*(1-u),theta,u*4);
      }
    }
    if(b.charge>.12||b.thunder){
      at(x,.18,z);
      piece(ring,0x5dffff,0,0,0,1.3+2*b.charge,1.3+2*b.charge,.83,pi/2);
    }
    aura.position.copy(r.p.pos);shield.visible=b.guard>0;
    slash.visible=!!b.attack;slash.position.y=1;
    slash.rotation.set(pi/2+.41,r.p.yaw,t*14,"YXZ");slash.scale.setScalar(b.slam?3:1.92);
    for(const m of batches){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
  };
}

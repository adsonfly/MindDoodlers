import * as T from "three";
import {batch,GateArt,group,pi,V} from "./art";
import {targets} from "./gateLogic";

export function skyGate(parent:T.Group,a:GateArt) {
  const court=group(parent);
  const doors:T.Group[]=[], wheels:T.Group[]=[],cables:T.Group[]=[];
  for (const side of [-1,1]){
    const tower=group(court,side*5.5,0,-54);
    a.block(tower,a.stone,0,6.5,0,3.4,13,4,true);
    a.block(tower,a.jade,0,6,2.06,2.1,12,.26);
    for(const edge of [-1,1]){
      a.block(tower,a.gold,edge*.98,6,2.21,.068,11,.072);
      a.block(tower,a.dark,edge*1.23,6,2.01,.14,10,.34);
      for(const level of [2.36,9.92]){
        a.block(tower,a.gold,edge*.51,level,2.27,1.44,.12,.16).rotation.z=level<5?edge*.75:-edge*.75;
      }
    }
    for(const h of [4.4,6.5,8.6]){
      a.ring(tower,a.gold,0,h,2.29,.63);
      a.mesh(tower,a.sheet,a.glow,0,h,2.46,2.86,2.86,1);
    }
    a.mesh(tower,a.sheet,a.ivy,side*1.42,10,2.35,1.9,4.9,1);
    a.mesh(tower,a.sheet,a.ivy,side*2.19,9.5,0,4.5,5.6,1).rotation.y=pi/2;
    for (const [y,r,h,m] of [[.86,4,1.7,a.dark],[1.74,4.2,.26,a.gold],[10.7,3.84,.41,a.gold],[12,4.34,1.9,a.dark],[13,4.52,.28,a.gold]] as const)
      a.block(tower,m,0,y,0,r,h,r,true);
    a.mesh(tower,a.spire,a.jade,0,15.1,0,2.57,4.3,2.57);
    a.mesh(tower,a.gem,a.gold,0,17.51,0,.38,.9,.38);
    for(let i=0;i<3;i++)
      a.mesh(tower,a.gem,i===1?a.cyan:a.gold,0,4.4+2.1*i,2.31,.53,1,.2);
    const door=group(parent,side*1.9,0,-54);
    a.block(door,a.dark,0,5.5,0,3.8,11,1.25);
    for(let i=0;i<4;i++)
      a.block(door,a.jade,i*.85-1.28,5.5,.72,.76,10.4,.21,true);
    for(const y of [1.22,8.9]){
      a.block(door,a.bronze,0,y,.84,3.8,.44,.24);
      for(let i=-1;i<2;i++)a.mesh(door,a.gem,a.gold,i*1.2,y,1.03,.15);
    }
    a.block(door,a.gold,-side*1.79,5.5,.93,.21,11,.19);
    const rim=new T.Mesh(new T.TorusGeometry(2.59,.19,8,38,pi),a.gold);
    rim.position.set(-side*1.9,5,1.18);rim.rotation.z=-side*pi/2;door.add(rim);
    for(let i=0;i<9;i++){
      const angle=pi/10*(i+1);
      a.mesh(door,a.gem,a.skyGold,side*(Math.sin(angle)*2.15-1.9),5+Math.cos(angle)*2.15,1.11,
         .14,.27,.135).rotation.z=-angle*side;
    }
    for(const s of [-1,1]){
      a.block(door,a.gold,s*1.39,5.3,.88,.066,9,.09);
      for(const h of [2.05,8.04]){
        const g=group(door,s*1.18,h,.97);g.rotation.z=pi/4;
        a.block(g,a.gold,0,0,0,.47,.47,.096);
        a.block(g,a.dark,0,0,.06,.31,.31,.07);
        a.mesh(g,a.gem,a.skyGold,0,0,.13,.11);
      }
    }
    doors.push(batch(door));
    const [x,z]=side<0?targets.west:targets.east;
    a.block(court,a.jade,x,.72,z,1.4,1.44,1.26,true);
    for(const h of [.17,1.28])a.block(court,a.gold,x,h,z,1.48,.12,1.35,true);
    a.block(court,a.dark,x,.093,z,1.75,.18,1.62,true);
    for(const off of [-.53,.53])a.block(court,a.bronze,x+off,.72,z,.16,1.11,1.35);
    a.ring(court,a.gold,x,.05,z,1.42,true);
    a.pool(court,x,0,z,1.82);
    const wheel=group(parent,x,1.34,z+.68);
    a.ring(wheel,a.gold,0,0,0,.99);
    a.ring(wheel,a.bronze,0,0,.06,.87);
    a.ring(wheel,a.gold,0,0,.17,.36);
    a.mesh(wheel,a.drum,a.dark,0,0,.045,.38,.14,.38).rotation.x=pi/2;
    for(let i=0;i<6;i++){
      const g=group(wheel); g.rotation.z=i*pi/3;
      a.block(g,a.wood,0,.62,0,.13,1.22,.15);
      a.mesh(g,a.gem,a.gold,0,1.22,0,.12,.25,.11);
    }
    a.mesh(wheel,a.gem,a.cyan,0,0,.15,.35);
    wheels.push(batch(wheel));
    const cable=group(parent);
    for(const p of [court,cable]){
      const mat=p===court?a.dark:a.skyGold;
      const h=p===court?.06:.136;
      a.block(p,mat,x,h/2,z-2.65,.21,h,5.3);
      a.block(p,mat,x/2,h/2,z-5.22,Math.abs(x),h,.21);
    }
    cables.push(batch(cable));
  }
  a.block(court,a.dark,0,11.58,-54,9,1.72,2.24,true);
  a.block(court,a.gold,0,12.31,-54,9,.29,2.4);
  a.ring(court,a.gold,0,11.8,-52.65,1.36);
  a.mesh(court,a.gem,a.cyan,0,11.8,-52.48,.78,1.16,.46);
  // Lift cable, sky dock and local sky power line.
  const track=new V(0,19,-73);
  for(const s of [-1,1]){
    a.stem(court,a.dark,new V(s*1.69,4,-50),new V(s*1.69,20.23,-76),.082);
    a.stem(court,a.gold,new V(s*1.69,4.08,-50),new V(s*1.69,20.31,-76),.039);
    a.stem(court,a.dark,new V(s*1.69,20.22,-76),new V(s*4,20.29,-74),.146);
    a.mesh(court,a.drum,a.dark,s*4,15,-74,.39,11,.39);
    a.mesh(court,a.gem,a.gold,s*4,21,-74,.59,1,.59);
  }
  a.block(court,a.wood,track.x,12.28,-74,10,.63,4.18,true);
  a.block(court,a.gold,0,12.18,-74,10.1,.15,4.28);
  a.stem(court,a.dark,new V(-5.5,13,-54),new V(-12,20,-78),.11);
  const current=a.stem(parent,a.skyGold,new V(-5.5,13,-54),new V(-12,20,-78),.13);
  const gear=group(parent,-1.04,1.26,-48.24);
  a.mesh(gear,a.drum,a.bronze,0,0,0,.42,.12,.42).rotation.x=pi/2;
  a.ring(gear,a.gold,0,0,.09,.37);
  a.mesh(gear,a.gem,a.cyan,0,0,.145,.16);
  for(let n=0;n<12;n++){
    const ang=n*pi/6;
    a.block(gear,a.gold,Math.sin(ang)*.44,Math.cos(ang)*.44,0,.11,.14,.15).rotation.z=-ang;
  }
  batch(gear);
  const car=group(parent,0,0,-50);
  a.block(car,a.jade,0,.15,0,4.92,.28,3.35,true);
  a.block(car,a.gold,0,.29,0,4.98,.12,3.41);
  for(let j=0;j<8;j++)a.block(car,a.wood,0,.36,-1.39+j*.4,4.79,.12,.37);
  for(const s of [-1,1]){
    for(const z of [-1.36,1.36]) {
      a.block(car,a.bronze,s*2.19,2.1,z,.16,3.5,.16);
      a.mesh(car,a.gem,a.gold,s*2.19,1.42,z,.24);
    }
    a.block(car,a.gold,s*2.19,1.12,0,.16,.12,3);
    for(const z of [-.9,0,.9])a.block(car,a.bronze,s*2.19,.74,z,.065,.7,.065);
    a.mesh(car,a.drum,a.dark,s*1.7,4.05,0,.38,.27,.38).rotation.z=pi/2;
  }
  a.block(car,a.jade,0,3.78,0,5.12,.33,3.55,true);
  for(const s of [-1,1]){
    a.ring(car,a.gold,s*2.565,3.78,0,.268).rotation.y=pi/2;
    a.mesh(car,a.gem,a.skyGold,s*2.585,3.78,0,.06,.164,.164);
    a.block(car,a.gold,s*2.57,3.76,0,.053,.048,3);
  }
  a.pool(court,0,0,-50,3.53);
  for(const s of [-1,1]){
    a.block(car,a.bronze,s*2.25,3.42,0,.16,.09,2.83);
    for(const z of [-1.36,1.36]){
      a.mesh(car,a.gem,a.skyGold,s*2.19,3.04,z,.13,.26,.13);
      a.mesh(car,a.sheet,a.glow,s*2.19,3.04,z,1.4,1.4,1);
    }
  }
  a.block(car,a.gold,0,3.62,0,5.21,.09,3.6);
  batch(car);

  // Winch, suspended ladder and low shelf where the Shadow leaves the child.
  const [x,z]=targets.ladder;
  a.block(court,a.wood,x,.42,z,1.6,.82,.9,true);
  a.pool(court,x,0,z,1.83);
  a.block(court,a.jade,x,.13,z,1.76,.24,1.07,true);
  a.mesh(court,a.drum,a.bronze,x,1.06,z,.31,1.15,.31).rotation.x=pi/2;
  for(const d of [-.56,.56]){
    a.mesh(court,a.drum,a.gold,x,1.06,z+d,.43,.11,.43).rotation.x=pi/2;
    a.mesh(court,a.gem,a.cyan,x,1.06,z+d*1.2,.176);
    a.block(court,a.bronze,x+d,.51,z,.128,.66,1.01,true);
  }
  for(let j=0;j<9;j++)a.ring(court,a.gold,x,1.06,z-.42+j*.105,.327);
  a.block(court,a.dark,x,.49,z+.46,.72,.46,.05,true);
  for(let j=0;j<2;j++)
    a.block(court,a.skyGold,x,.51+j*.14,z+.49,.4,.044,.044);
  for(const s of [-1,1])a.block(court,a.skyGold,x+s*.126,.55,z+.49,.037,.35,.044);
  a.stem(court,a.bronze,new V(x,1.26,z),new V(-10.72,.62,z),.053);
  a.block(court,a.stone,-12.1,-3.65,z,3.69,.83,4.7,true);
  a.block(court,a.grass,-12.1,-3.22,z,3.71,.12,4.7);
  const flower=group(parent,-11.96,-3.16,z+.95);
  a.mesh(flower,a.drum,a.jade,0,.31,0,.047,.62,.047);
  for(let j=0;j<8;j++){
    const petal=group(flower);petal.rotation.y=j*pi/4;
    a.mesh(petal,a.leaf,a.cyan,.27,.61,0,.29,.086,.12).rotation.z=.36;
  }
  a.mesh(flower,a.gem,a.skyGold,0,.76,0,.18,.29,.18);
  a.mesh(flower,a.sheet,a.ice,0,.64,0,1.96,1.96,1);
  batch(flower);
  const ladder=group(parent,-10.84,.52,z);
  for(const s of [-1,1])a.block(ladder,a.wood,0,-1.9,s*.59,.11,4.38,.11);
  for(let i=0;i<10;i++)a.block(ladder,a.gold,0,-.42*i,0,.14,.12,1.23);
  batch(ladder);
  const [tx,tz]=targets.clue;
  const scrap=group(parent,tx,0,tz);
  a.mesh(scrap,a.drum,a.bronze,0,.18,0,.92,.34,.92);
  for(let i=0;i<12;i++){
    const ang=i*pi/6;
    a.block(scrap,a.gold,Math.sin(ang)*.96,.18,Math.cos(ang)*.96,.23,.28,.32).rotation.y=ang;
  }
  a.block(scrap,a.flag,0,.7,0,.65,.85,.07).rotation.z=.17;
  a.mesh(scrap,a.gem,a.dark,0,.81,.09,.27,.17,.06);
  a.mesh(scrap,a.sheet,a.glint,0,1.3,0,.74,.74,1);
  a.block(scrap,a.dark,0,.064,1.93,2.74,.096,1.35);
  // A chalk sketch: windmill, transfer arrow, then the diamond.
  a.block(scrap,a.skyGold,-.92,.125,2.11,.087,.018,.68);
  for(const s of [-1,1]){
    a.block(scrap,a.skyGold,-.92,.135,1.77,.73,.02,.068).rotation.y=s*pi/4;
    a.block(scrap,a.skyGold,.29,.135,1.92+s*.113,.35,.02,.056).rotation.y=s*.71;
    for(const u of [-1,1])
      a.block(scrap,a.cyan,.88+s*.163,.132,1.92+u*.202,.525,.02,.058).rotation.y=s*u*.9;
  }
  a.block(scrap,a.skyGold,0,.135,1.92,.87,.02,.064);
  batch(scrap);batch(court);
  const kite=group(parent);
  // Folded silk, two-tone facets and little bows on a waving tail.
  const tip=new V(0,1,0),tail=new V(0,-1.28,0),hub=new V(0,0,.21);
  const silk=a.flag.clone();silk.side=T.DoubleSide;
  const saffron=a.gold.clone();saffron.side=T.DoubleSide;
  for(const s of [-1,1]){
    const corner=new V(.87*s,.1,0);
    for(const end of [tip,tail]){
      const geo=new T.BufferGeometry().setFromPoints([end,corner,hub]);geo.computeVertexNormals();
      a.mesh(kite,geo,end===tip || s>0 ? silk : saffron,0,0,0,1);
      a.stem(kite,a.skyGold,end,corner,.018);
    }
  }
  a.stem(kite,a.skyGold,tip,tail,.022);batch(kite);
  const bows=Array.from({length:7},()=>a.mesh(parent,a.gem,a.flag,0,0,0,.23,.095,.058));
  const string=a.mesh(parent,a.drum,a.bronze,0,0,0,.012,1,.012);
  function fly(t:number,hand:T.Vector3,offset:T.Vector3){
    kite.position.copy(hand).add(offset);
    kite.rotation.z=Math.sin(2.4*t)*.14-.23;kite.rotation.y=Math.sin(t*1.8)*.28;
    string.position.copy(hand).lerp(kite.position,.5);
    string.scale.y=offset.length();string.quaternion.setFromUnitVectors(new V(0,1,0),offset.clone().normalize());
    bows.forEach((bow,i)=>{
      bow.position.copy(kite.position).add(new V(-.29+.29*Math.sin(t*5-i*.84),-1.27-.24*i,.18*i));
      bow.rotation.z=.41*Math.cos(t*5-i*.84);
    });
  }
  return {current,car,doors,wheels,cables,ladder,fly,scrap,gear,flower};
}

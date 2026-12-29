import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { biomeAtSegment, gliderAt, sceneryAt, getBiomeStartSegment, getChaseSegment, laneToX, SEGMENT_LENGTH as L } from "./level4Logic";
import { MountainRoute } from "./route";
import { foliage, halo, sunlight, mist, fern, grain, randomStream, wildflowers } from "./trailArt";
import { cascade, trailSky, trailStone } from "./trailLight";
import type { ChaseSegmentBlueprint } from "./types";

const ROAD = [0xffc044, 0xfff8ee, 0xb7d1d3, 0x75ecff, 0xeba360].map(hex=>new T.Color(hex));
const SHADE = [.92,.29,.82,0,0];
const WIDTH = [5.05,4.12,5.05,3.65,4.12];
const AIR_START=getBiomeStartSegment(3)*L, AIR_END=getBiomeStartSegment(4)*L;
const dustColors=[0xffed94,0xfffbcc,0x70ffeb,0xcffbff,0xffca70].map(hex=>new T.Color(hex));
const LEAVES = [0xbada4e,0x69bb49,0x35875a,0xe0dc5e,0x86c33b];
const STONE = [0x768174,0xa2a087,0x818984,0x627062];
const metal = (color: number) => new T.MeshStandardMaterial({color,roughness:.34,metalness:.26});
const V = T.Vector3;
type Pool = T.InstancedMesh<T.BufferGeometry,T.Material>;
const pose = new T.Object3D();
const tint = new T.Color();

export function createTrail(root: T.Group, world: T.Group) {
  const route = new MountainRoute();
  const plain = new T.MeshLambertMaterial({map:grain(false)});
  const timber = new T.MeshLambertMaterial({map:grain(true)});
  const bark = new T.CylinderGeometry(.36,.54,1,8);
  const rock = new T.IcosahedronGeometry(.56,1);
  const column = new RoundedBoxGeometry(1,1,1,1,.075);
  const prism = new T.OctahedronGeometry(.64);
  const quad = new T.PlaneGeometry(1,1);
  const leaves = new T.MeshBasicMaterial({map:foliage(),side:T.DoubleSide,alphaTest:.45});
  const blooms = new T.MeshBasicMaterial({map:wildflowers(),side:T.DoubleSide,alphaTest:.5});
  const fronds = new T.MeshBasicMaterial({map:fern(),side:T.DoubleSide,alphaTest:.4});
  const luminous = new T.MeshBasicMaterial();
  // Clip only foreground scenery between the rear camera and the runner.
  // Work in world space after instance and track transforms, including bends.
  const breeze={value:0};
  for(const material of [leaves,plain,timber,blooms,fronds]){
    const moves=material===leaves||material===blooms||material===fronds;
    material.customProgramCacheKey=()=>moves?"foliage":"trail";
    material.onBeforeCompile=shader=>{
      shader.uniforms.trailTime=breeze;
      shader.vertexShader="varying vec3 trailPoint; uniform float trailTime;\n"+shader.vertexShader.replace(
        "#include <project_vertex>",
        `trailPoint = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;
         ${moves?"transformed.x += .023 * (position.y + .5) * sin(1.74 * trailTime + trailPoint.x*.8 + trailPoint.z*.47);":""}
         #include <project_vertex>`);
      shader.fragmentShader="varying vec3 trailPoint;\n"+shader.fragmentShader.replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
         if (trailPoint.z > 2.42 && trailPoint.y > .6 && trailPoint.y < 6.5 && abs(trailPoint.x) < 4.6) discard;`);
    };
  }
  const roadMat=trailStone(breeze);
  const {mesh:sky,select}=trailSky();
  world.add(sky);
  sky.renderOrder=1;
  const cloudMat=new T.MeshBasicMaterial({map:mist(),transparent:true,depthWrite:false,side:T.DoubleSide,opacity:.86});
  const rayMat=new T.MeshBasicMaterial({map:sunlight(),transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,opacity:.23,side:T.DoubleSide,fog:false});
  const water=cascade(breeze);
  const sparkle=new T.MeshBasicMaterial({map:halo(true),transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,side:T.DoubleSide,fog:false});
  const glow=new T.MeshBasicMaterial({map:halo(),transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,side:T.DoubleSide,fog:false,opacity:.5});
  const shadow=new T.MeshBasicMaterial({map:glow.map,transparent:true,depthWrite:false,side:T.DoubleSide,opacity:.73,color:0x25241c});
  const gems = new T.OctahedronGeometry(.31);
  gems.scale(1.03,1.47,1.03);
  const facets=[];
  for(let i=0;i<gems.attributes.position.count;i++){
    const tone=[0xffea88,0xffac13,0xffffdb,0xff7503,0xffdf5a,0xf68908,0xfff5a1,0xee6302][Math.floor(i/3)];
    const top=gems.attributes.position.getY(i)>0;
    facets.push(...new T.Color(top?0xffffdf:tone).toArray());
  }
  gems.setAttribute("color",new T.Float32BufferAttribute(facets,3));
  const gemMat = new T.MeshStandardMaterial({vertexColors:true,emissive:0xff6c04,emissiveIntensity:.16,metalness:.21,roughness:.18});
  const ring = new T.TorusGeometry(.44,.055,6,20);
  const coin = new T.Mesh(ring,metal(0xffc756));
  const wind = new T.Group();
  const board = new T.Mesh(new T.CylinderGeometry(1.16,.68,.32,8),metal(0x285c74));
  board.position.y=-.15;
  wind.add(board);
  const wakes:T.Mesh[]=[];
  const wakeMat=new T.MeshBasicMaterial({map:halo(),color:0x62f5ff,opacity:.56,transparent:true,
    side:T.DoubleSide,blending:T.AdditiveBlending,depthWrite:false});
  const wings:T.Group[]=[];
  for(const side of [-1,1]){
    const wake=new T.Mesh(quad,wakeMat);
    wake.rotation.x=-Math.PI*.5;wake.position.set(side*1.25,-.08,1.49);
    wake.scale.set(.31,3.5,1);wind.add(wake);wakes.push(wake);
    const wing=new T.Group();
    wing.position.set(side*.79,0,0);
    wings.push(wing);wind.add(wing);
    for(let i=0;i<4;i++){
      const blade=new T.Mesh(new T.OctahedronGeometry(1),metal(i===0?0xffdc63:0x51ece3));
      blade.scale.set(.92-i*.122,.082,.23);
      blade.position.set(side*(.79-i*.086),.11,-.32+i*.31);
      blade.rotation.y=-side*(.19+i*.15);
      wing.add(blade);
    }
    const fin = new T.Mesh(new T.OctahedronGeometry(1),metal(0x23cecf));
    fin.scale.set(.53,.14,.55);fin.position.set(side*1.11,-.09,.15);
    fin.rotation.z=side*.19;wind.add(fin);
  }
  const rim = new T.Mesh(new T.TorusGeometry(1.04,.085,6,32),metal(0xffcd50));
  rim.rotation.x=Math.PI/2;wind.add(rim);
  world.add(wind);

  // Distance-fade translucent accents before adjacent bends overlap, especially
  // at the vanishing point where additive lights can hide the next obstacle.
  for(const mat of [glow,rayMat,sparkle]){
    mat.onBeforeCompile=shader=>{
      shader.vertexShader="varying float fade;\n"+shader.vertexShader.replace("#include <project_vertex>",
        "#include <project_vertex>\nfade=1.-smoothstep(22.,63.,-mvPosition.z);");
      shader.fragmentShader="varying float fade;\n"+shader.fragmentShader.replace("#include <map_fragment>",
        "#include <map_fragment>\ndiffuseColor.a*=fade;");
    };
  }
  function makeSection() {
    const group=new T.Group();
    root.add(group);
    const pools:Pool[]=[];
    function pool(geo:T.BufferGeometry, mat:T.Material, count:number, cast=false) {
      const mesh:Pool=new T.InstancedMesh(geo,mat,count);
      mesh.frustumCulled=false;
      mesh.castShadow=cast;mesh.receiveShadow=mat===plain;
      group.add(mesh);pools.push(mesh);return mesh;
    }
    const rocks=pool(rock,plain,150), limbs=pool(bark,timber,112,true);
    const crowns=pool(quad,leaves,98), herbs=pool(quad,blooms,54);
    const blocks=pool(column,plain,86,true), crystals=pool(prism,plain,48);
    const bright=pool(prism,luminous,42),drops=pool(quad,water,6);
    const plants=pool(quad,fronds,54),rays=pool(quad,rayMat,5),clouds=pool(quad,cloudMat,14);
    const glints=pool(quad,sparkle,6), halos=pool(quad,glow,22),shadows=pool(quad,shadow,10);
    const trails=pool(gems,gemMat,6);
    const roadGeo=new T.BufferGeometry();
    const points=new T.BufferAttribute(new Float32Array((L+1)*6),3);
    roadGeo.setAttribute("position",points);
    const uv:number[]=[];
    for(let i=0;i<=L;i++) uv.push(0,i/L,1,i/L);
    roadGeo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    const distances=new T.BufferAttribute(new Float32Array((L+1)*2),1);
    roadGeo.setAttribute("trailDistance",distances);
    const grade=new T.BufferAttribute(new Float32Array((L+1)*2),1);
    const palette=new T.BufferAttribute(new Float32Array((L+1)*6),3);
    roadGeo.setAttribute("shadeAmount",grade);
    roadGeo.setAttribute("color",palette);
    const deck=new T.Mesh(roadGeo,roadMat);
    deck.frustumCulled=false;deck.receiveShadow=true;
    group.add(deck);

    const gate=pool(prism,plain,12);
    const reward=new T.Group();
    const gem=new T.Mesh(prism,new T.MeshStandardMaterial({emissiveIntensity:.65}));
    gem.scale.set(.57,.83,.57);
    reward.add(gem,coin.clone());group.add(reward);
    let bp:ChaseSegmentBlueprint;
    let base=-1, style=-1, fixedHalos=0;
    // Each batch is populated in scenery, obstacle, pickup order. Retire a
    // passed obstacle as a unit so its trim cannot float behind the hero.
    const obstacleBatches=[limbs,blocks,rocks,crystals,bright,shadows,gate];
    const beforeObstacle=new Uint16Array(obstacleBatches.length);
    const withObstacle=new Uint16Array(obstacleBatches.length);
    function put(batch:Pool,d:number,x:number,y:number,w:number,h:number,z:number,color:number,roll=0,tilt=0,yaw=0) {
      const f=route.at(base*L+d,x);
      pose.position.set(f.x,f.y+y,f.z);
      pose.rotation.set(tilt,-f.a+yaw,roll,"YXZ");
      pose.scale.set(w,h,z);pose.updateMatrix();
      const n=batch.count++;
      batch.setMatrixAt(n,pose.matrix);
      batch.setColorAt(n,tint.setHex(color));
    }

    function build(index:number,biome:number){
      base=index;style=biome;
      bp=getChaseSegment(index);
      const r=randomStream(index*463);
      for(const b of pools)b.count=0;
      const woods=biome===0||biome===2, air=biome===3, bridge=biome===4;
      const width=WIDTH[biome];
      const faces:number[]=[];
      for(let j=0;j<=L;j++){
        // Neighbouring sections sample exactly the same boundary vertices.
        const i=j*2,distance=index*L+j;
        const {from,next,mix}=sceneryAt(distance);
        const half=T.MathUtils.lerp(WIDTH[from],WIDTH[next],mix);
        tint.copy(ROAD[from]).lerp(ROAD[next],mix);
        for(let k=0;k<2;k++){
          const p=route.at(distance,(k*2-1)*half);
          grade.setX(i+k,T.MathUtils.lerp(SHADE[from],SHADE[next],mix));
          palette.setXYZ(i+k,tint.r,tint.g,tint.b);
          distances.setX(i+k,index*L+j);
          points.setXYZ(i+k,p.x,p.y-.025,p.z);
        }
        if(j<L && !(bp.obstacleKind==="gap_pit" && j>=9 && j<13))
          faces.push(i,i+1,i+2,i+2,i+1,i+3);
      }
      palette.needsUpdate=grade.needsUpdate=true;
      distances.needsUpdate=true;
      points.needsUpdate=true;
      if(!roadGeo.index) roadGeo.setIndex(new T.BufferAttribute(new Uint16Array(L*6),1));
      roadGeo.index!.array.fill(0);
      roadGeo.index!.array.set(faces);
      roadGeo.index!.needsUpdate=true;
      roadGeo.setDrawRange(0,faces.length);
      roadGeo.computeVertexNormals();
      deck.visible=!air&&!bridge;
      function tree(d:number,x:number,s:number,red=false){
        const lean=-Math.sign(x)*(.04+r()*.31);
        const trunk=0x755038;
        put(limbs,d,x,s*.64,2.07*s,2.5*s,2.16*s,trunk,lean*.54);
        put(limbs,d,x,s*3,1.62*s,7.2*s,1.66*s,trunk,lean);
        for(let k=0;k<4;k++){
          const side=k%2?1:-1, a=k*1.56;
          put(limbs,d+Math.sin(a)*s*.65,x+Math.cos(a)*s*.7,.32*s,.63*s,2.48*s,.7*s,0x573b27,-1.14,0,a);
          const xx=x-lean*s*5;
          put(limbs,d+(k-1.5)*s*.62,xx+side*s*1.1,(5+k*.52)*s,.8*s,4.2*s,.78*s,0x553c2b,-side*(.66+r()*.4),.16);
          const cx=xx+side*(1.52+r()*.82)*s,cy=(5.35+k*.84+r())*s;
          const shade=red?[0xf46929,0xe73243,0xc23244,0xff9348][k]:LEAVES[Math.floor(r()*5)];
          const spread=(4.8+r()*3.6)*s;
          for(let q=0;q<3;q++)
            put(crowns,d+(k-1.5)*s+(q-1)*s,cx,cy+.2*s,spread,(2.8+r()*2.3)*s,1,shade,r()*.49-.25,.18,q*1.04);
        }
      }
      if(woods){
        for(let i=0;i<2;i++){
          const d=4+i*10+r()*3;
          put(rays,d,1+r()*3,5,2+r()*3.5,15,1,0xfff6d7,-.43,0,.14);
          put(rays,d+.22,3+r()*2,5,.75,15,1,0xffffff,-.43);
        }
      }
      for(const side of [-1,1]){
        if(woods) {
          for(let n=0;n<3;n++){
            const d=3+n*6.6;
            put(rocks,d,side*10,-2.25,13,4.8,12,0x70a044);
            put(rocks,d,side*17,-.6,14,7+r()*8,16,0x477237);
            const tx=side*(6.05+r()*3.5),td=d+r()*2;
            if(n!==1 || r()>.45)tree(td,tx,.83+r()*.52);
            put(shadows,td,side*4.3,.06,5.6,4.8,1,0xffffff,0,-Math.PI/2);
            if(n===1)put(crowns,td,side*3.68,8.8,9,5.1,1,LEAVES[1+index%4],side*.11);
            put(crowns,d,side*(5.4+r()),.55,3.5,2,1,LEAVES[n],0,0,side*1.04);
            put(crowns,d,side*8.15,3.85,5.3,4.5,1,LEAVES[n+1],0,0,side*1.04);
          }
        } else if(!air){
          if(index%3===0)put(clouds,10,side*23,-9,38,16,1,0xfff9d9,0,0,-side*.6);
          if(bridge) {
            for(let i=0;i<4;i++){
              const d=2.5+i*5;
              put(limbs,d,side*4, .85,.36,2.3,.36,0x694022);
              put(limbs,d,side*4,1.86,.44,.25,.44,0xf8ac38);
              if(i%2===0){
                put(bright,d,side*4,2.36,.57,.99,.57,0xffdf6f);
                put(limbs,d,side*4,2.71,.89,.18,.89,0x754526);
                put(halos,d,side*4,2.34,2.5,2.5,1,0xff9718);
              }
              const a=route.at(index*L+d,side*4), b=route.at(index*L+d+5,side*4);
              const delta=new V(b.x-a.x,b.y-a.y,b.z-a.z);
              pose.position.set((a.x+b.x)/2,(a.y+b.y)/2+1.54,(a.z+b.z)/2);
              pose.scale.set(.15,delta.length()+.07,.15);
              pose.quaternion.setFromUnitVectors(new V(0,1,0),delta.normalize());
              pose.updateMatrix();
              limbs.setMatrixAt(limbs.count,pose.matrix);
              limbs.setColorAt(limbs.count++,tint.setHex(0xddaa59));
            }
          } else if(index%3===1 && side===(index%2?1:-1)){
            put(rocks,12,side*5.75,-1.62,5.8,3.5,9,0x557f32);
            tree(12,side*5.84,1.08,true);
          }
        }
        if(air){
          for(let j=0;j<4;j++){
            const d=r()*20,x=side*(9+r()*22);
            put(clouds,d,x,-4-r()*6,24+r()*14,11+r()*6,1,j%2?0xffe2f1:0xfffced,0,-.17,-side*.55);
            if(j===0)put(crystals,d,x,-3+r()*4,2.25,7+r()*6,2.7,0x41cccd,side*.3);
          }
          for(let j=0;j<10;j++)put(bright,j*2,side*3.91,-.25,.1,.1,2.1,0x96fcff);
          if(index%2) {
            put(rocks,11,side*14,-2,8,6,10,0x89765f);
            put(rocks,11,side*14,.37,8,1.67,10,0x81bd51);
            tree(11,side*14,.72);
          }
        }
        if(!air&&!bridge){
          for(let j=0;j<10;j++){
            const d=1+j*2;
            if(bp.obstacleKind==="gap_pit" && d>=9 && d<=13)continue;
            const {from,next,mix}=sceneryAt(index*L+d);
            const shoulder=T.MathUtils.lerp(WIDTH[from],WIDTH[next],mix);
            const x=side*(shoulder+.16+r()*.62);
            put(rocks,d,x,-1.38,2.1+r(),2.5+r(),3.4,woods?0x669431:STONE[j%4],r()*.35);
            if(r()>.27)put(rocks,d,x,.05,1.35+r(),.38+r()*.68,2.6,LEAVES[j%5]);
            const tuftHeight=.65+r()*(woods?1.33:.99);
            put(plants,d+.42,side*(shoulder-.65+r()*.65),tuftHeight*.44,tuftHeight*1.58,tuftHeight,1,
              j%2?0xe6fc92:0x9dd9b5,side*r()*.35,0,r()-.5);
            if(r()>.58)put(herbs,d,side*(shoulder-.85+r()*.74),.24,.78+r()*.79,.54+r()*.52,1,
              [0xffb656,0xd6bcff,0xff85c9,0xffffff][index%4],0,0,r()-.5);
            if(r()>.67)put(rocks,d,x+side*.39,.37,1+r(),.9+r()*1.75,1.8,STONE[j%4],r()*.88);
          }
          if(biome===2)for(let j=0;j<2;j++){
            const d=3+j*10, x=side*5.3, h=3+r()*5;
            put(blocks,d,x,h*.5,1.1,h,1.1,0xb1a277,side*.065);
            for(let k=0;k<3;k++)put(blocks,d,x,[.48,h-.32,h][k],1.71,.38,1.71,k===1?0x4b8477:0xd2c591);
            put(bright,d-.58,x,2,.45,1.43,.38,0x65f7d9);
            put(halos,d-.8,x,2,2.3,2.75,1,0x3ffad9);
            put(blocks,d,x,h+.45,1.4,.6,1.4,0x52817b);
            put(plants,d-.74,x,h+.03,1.92,1.5,1,0x7ca663,Math.PI);
            put(blocks,d,x,.9,1.4,.21,1.4,0xb3904f);
            if(j===0)put(blocks,d,x-side*.7,h+.93,3.1,.47,1.57,0xe8d2a7);
          }
          if(biome===1 && index%3===0){
            const x=side*19;
            for(let n=0;n<3;n++){
              const d=10+n*5;
              put(rocks,d,x,-9.45,11,24,10,0x566e6f);
              put(rocks,d,x,2.61,11.1,3.5,10,0x8eae37);
              put(crowns,d,x-side*2,4.22,6,2.6,1,0xaed345,0,0,-side*.76);
            }
            for(let k=0;k<3;k++)put(drops,13+k*1.4,side*13.95,-8.7,1.72,24.66,1,
              k%2?0xfaffff:0x96edff,0,0,-side*1.34);
            put(clouds,15,side*13,-7.7,16,7,1,0xd2faff,0,0,-side*1.21);
          }
        }
      }
      if(!air)for(let j=0;j<20;j++){
        if(bp.obstacleKind==="gap_pit" && j>=9 && j<13)continue;
        const k=j+.5;
        const slope=route.at(index*L+j+1).y-route.at(index*L+j).y;
        if(bridge) {
          put(blocks,k,0,-.16,8.24,.33,.99,[0x94512c,0xb56d39,0xbe8050,0xaf6737][Math.floor(r()*4)],0,slope);
          for(const side of [-1,1])put(limbs,k,side*3.48,.015,.16,.06,.16,0x50301e);
        }
        else if(j%2===0)put(blocks,k+.5,0,-1.98,width*1.93,3.38,3,0x706852,0,slope);
      }
      // A glowing stone lip marks takeoff. Wisps span the seam at both
      // landings without covering the center lane or the next obstacle.
      for(const edge of [AIR_START,AIR_END]) {
        if(index*L!==edge) continue;
        for(const sign of [-1,1]){
          put(clouds,2,sign*6.7,-2.35,14.5,5.8,1,0xf1faff,0,-.4,sign*.42);
          put(blocks,0,sign*4.17,1.19,.56,2.48,.56,0x1f5358);
          put(blocks,0,sign*4.17,2.38,.8,.2,.8,0xf2c372);
          put(bright,0,sign*4.17,3.07,.79,1.82,.79,0x63f6ff);
          put(halos,-.1,sign*4.17,3.07,3.6,3.6,1,0x64d7ff);
        }
        put(blocks,0,0,-.14,8.24,.31,.55,0xc38c4d);
        for(let i=-3;i<=3;i++)put(bright,-.04,i,.02,.34,.06,.32,0x9bf9ff);
      }
      if(bp.turnDir){
        const side=bp.turnDir==="left"?-1:1;
        for(let j=0;j<3;j++){
          const d=12+j*3;
          put(limbs,d,-side*4.44,1.18,.15,2.4,.15,0x563a2e);
          put(blocks,d,-side*4.44,2,1.4,1.25,.22,0x493748,0,0,side*.53);
          for(const dir of [-1,1])put(blocks,d-.16,-side*4.44,2+dir*.19,.72,.19,.28,0xffd742,-dir*side*.66,0,side*.53);
        }
      }
      obstacleBatches.forEach((batch,i)=>{beforeObstacle[i]=batch.count;});
      const oz=L*.56;
      if(air && bp.obstacleKind==="gap_pit"){
        for(let i=-4;i<=4;i++)put(crystals,oz,i,.15,1.1,1.45,1.1,0xbc6ff2);
      }
      if(!air && bp.obstacleKind!=="gap_pit" && bp.obstacleKind!=="none" && bp.obstacleKind!=="crystal_gate"){
        put(shadows,oz,0,.06,11,3,1,0xffffff,0,-Math.PI/2);
      }
      switch(bp.obstacleKind){
        case "jump_log":
          if(air)put(blocks,oz,0,.47,8.9,.74,.42,0x48bdda);
          else put(limbs,oz,0,.47,1.05,8.9,1.12,0x854823,Math.PI*.5);
          for(const x of [-3.3,-2.95,2.95,3.3])put(limbs,oz,x,.47,1.27,.2,1.28,0xf8b746,Math.PI*.5);
          break;
        case "slide_arch":
          for(const x of [-3.95,3.95])put(blocks,oz,x,1.15,1.1,2.35,1.1,air?0x187286:0x73624f);
          put(blocks,oz,0,1.94,8.9,1.24,1.25,air?0x175782:0x854824);
          put(blocks,oz,0,2.59,9.1,.23,1.47,air?0xffbc3f:0x729736);
          for(const side of [-1,1]){
            put(blocks,oz,side*3.95,1.3,1.35,.33,1.35,0xffb236);
            put(bright,oz,side*3.95,3.03,.64,1.17,.64,0xffc141);
          }
          for(let j=-3;j<=3;j++)put(bright,oz-.66,j,1.87,.32,.59,.25,0xffda53);
          break;
        case "lane_block":
          for(const lane of bp.blockedLanes){
            const x=laneToX(lane);
            if(air){
              put(crystals,oz,x,1.42,2.01,3.42,2.12,0x523776);
              for(const side of [-1,1])put(crystals,oz,x+.65*side,1.39,.89,2.54,1.18,0x952d61,-side*.36);
            } else {
              put(rocks,oz,x,.67,2.67,1.85,2.5,STONE[2],.14);
              put(rocks,oz,x+.21,1.73,1.89,2.31,2.1,STONE[3],-.38);
              put(rocks,oz,x-.64,1.18,1.16,2.17,1.8,STONE[1],.3);
            }
            put(crystals,oz-1,x,1.8,.76,1.68,.43,0xd84a40);
          }break;
        case "crystal_gate":
          for(let j=-4;j<=4;j++)put(gate,oz,j,1.24,1.35,3.1+r(),1.18,j%2?0x32c7ce:0x9671e3,j*.06);
          break;
      }
      obstacleBatches.forEach((batch,i)=>{withObstacle[i]=batch.count;});
      if(bp.powerup){
        const p=route.at(index*L+bp.powerup.zFrac*L,laneToX(bp.powerup.lane));
        reward.position.set(p.x,p.y+1.37,p.z);
        gem.material.color.setHex({boost:0xff8845,shield:0x32ceff,magnet:0xea81ff}[bp.powerup.kind]);
        gem.material.emissive.copy(gem.material.color);
      }
      fixedHalos=halos.count;
      for(const b of pools) {
        b.instanceMatrix.needsUpdate=true;
        if(b.instanceColor)b.instanceColor.needsUpdate=true;
      }
    }

    return (index:number,biome:number,smashed:Set<number>,taken:Map<string,boolean>,used:Set<number>,time:number,localDistance:number)=>{
      group.visible=index>=0;
      if(index<0)return;
      if(index!==base||style!==biome)build(index,biome);
      reward.visible=!!bp.powerup&&!used.has(index);
      reward.rotation.y=time*2.4;
      const limits=localDistance>L*.56+.72 ? beforeObstacle : withObstacle;
      for(let i=0;i<limits.length;i++)obstacleBatches[i].count=limits[i];
      if(smashed.has(index))gate.count=0;
      trails.count=glints.count=0;halos.count=fixedHalos;
      for(let i=0;i<bp.shardCount;i++){
        if(taken.has(index+":"+i))continue;
        const t=i/(bp.shardCount-1);
        const y=bp.shardArc==="slide"?.62:1.02+(bp.shardArc==="jump"?Math.sin(t*Math.PI)*1.8:0);
        const along=(.16+.72*t)*L,offset=laneToX(bp.shardLane);
        const h=y+.09*Math.sin(time*4+i);
        put(trails,along,offset,h,1,1,1,0xffffff,.1*Math.sin(time*3+i),0,time*3+i);
        const flash=.88*Math.pow(Math.max(0,Math.sin(5*time+i*2.4+index)),6);
        if(flash>.01)put(glints,along-.27,offset-.09,h+.18,flash,flash,1,0xfffbe0,time*.68);
        put(halos,along,offset,h,1.42,1.55,1,0xffbc2e);
      }
      for(const mesh of [trails,glints,halos]){
        mesh.instanceMatrix.needsUpdate=true;
        if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
      }
      for(const batch of pools)batch.visible=batch.count>0;
    };
  }

  const slots=Array.from({length:7},makeSection);
  const moteCount=100;
  const motes=new T.InstancedMesh(prism,new T.MeshBasicMaterial({color:0xfff9bc}),moteCount);
  motes.frustumCulled=false;root.add(motes);

  function applyBiomeVisuals(from:number,next=from,mix=0){
    select(from,next,mix);
    motes.material.color.copy(dustColors[from]).lerp(dustColors[next],mix);
  }
  function syncWindow(index:number,z:number,smashed:Set<number>,taken:Map<string,boolean>,used:Set<number>,time:number,x:number,y:number){
    breeze.value=time;
    const d=index*L+z;
    const f=route.at(d);
    root.rotation.y=f.a;
    root.position.set(-f.x,-f.y,-f.z).applyAxisAngle(new V(0,1,0),f.a);
    sky.rotation.y=f.a;
    for(let i=index-1;i<=index+5;i++){
      slots[(i+slots.length)%slots.length](i,biomeAtSegment(i),smashed,taken,used,time,d-i*L);
    }
    for(let i=0;i<moteCount;i++){
      const p=route.at(d-5+((i*1.07+112-d%107)%107),(i%2?1:-1)*(1+(i*17%11)+Math.sin(time+i)));
      pose.position.set(p.x,p.y+1+(i*7%9)+Math.sin(time*2+i),p.z);
      pose.scale.setScalar(.02+.045*((1+Math.cos(i+time*2))*.5));
      pose.updateMatrix();motes.setMatrixAt(i,pose.matrix);
    }
    motes.instanceMatrix.needsUpdate=true;
    const lift=gliderAt(d);
    wind.scale.setScalar(lift);
    wind.position.set(x,y+lift*(.24+.055*Math.sin(time*4.8)),0);
    wind.rotation.z=-x*.044+.024*Math.sin(time*3);
    for(const [i,wing] of wings.entries())wing.rotation.z=(i?1:-1)*(.13+.2*Math.sin(time*5.6));
    for(let i=0;i<wakes.length;i++){
      const length=3.4+.53*Math.sin(time*9+i);
      wakes[i].scale.y=length;
      wakes[i].position.z=length*.49;
    }
    wind.visible=lift>.001 && root.visible;
    const look=route.at(d+9);
    return {bend:(look.x-f.x)*Math.cos(f.a)+(look.z-f.z)*Math.sin(f.a),rise:look.y-f.y};
  }
  return { applyBiomeVisuals, syncWindow, wind };
}

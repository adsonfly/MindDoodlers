/**
 * Act 1 — The Cave Heist World (`src/game/level4/caveHeistWorld.ts`).
 *
 * A grounded, atmospheric torchlit limestone cavern (NOT floating in empty air!):
 *  - Carved stone cavern floor with golden rune inlay beneath the Sacred Rift Diamond pedestal
 *  - Arched rocky cave ceiling, thick boulders, hanging stalactites & mossy ledges
 *  - Flickering warm wall torches & glowing emerald/cyan crystal clusters
 *  - Massive sleeping Red Ogre Giant resting beside the pedestal
 *  - Bright sunlit cave mouth exit arch in the distance teasing Act 2 (Emerald Gorge & Chase!)
 */
import * as THREE from "three";
import { makeCanvasTex } from "../../engine/pbr_kit";
import { createHorizon, inlay, painted } from "../chapterArt";
import { fern, halo, sunlight } from "./trailArt";
import { createRedOgreRig, type OgreRig } from "./ogreModel";

export interface CaveHeistWorldBuild {
  group: THREE.Group;
  horizonMat: THREE.ShaderMaterial;
  ogre: OgreRig;
  diamond: THREE.Group;
  pedestal: THREE.Group;
  pedestalTop: THREE.Vector3;
  caveExitPos: THREE.Vector3;
  torchFlames: THREE.Mesh[];
  torchLights: THREE.PointLight[];
  dustMotes: THREE.InstancedMesh;
  update: (time: number, diamondTaken: boolean, wakePulse: number) => void;
}

/**
 * Shared hero prop across all 4 acts: the dazzling **Sacred Rift Diamond**!
 */
export function buildSacredDiamondMesh(scale = 1.0): THREE.Group {
  const g = new THREE.Group();
  g.scale.setScalar(scale);

  const outerMat = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.15,
    roughness: 0.08,
    metalness: 0.25,
    transparent: true,
    opacity: 0.92,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
  });
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });

  // Classic brilliant-cut octahedron top & elongated bottom facet
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.36, 8), outerMat);
  crown.position.y = 0.24;
  g.add(crown);

  const pavilion = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.72, 8), outerMat);
  pavilion.rotation.x = Math.PI;
  pavilion.position.y = -0.3;
  g.add(pavilion);

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), coreMat);
  core.position.y = 0.02;
  g.add(core);

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.54, 0.74, 24), haloMat);
  ring.rotation.x = Math.PI * 0.12;
  g.add(ring);

  const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.68, 24), haloMat);
  ring2.rotation.y = Math.PI * 0.5;
  g.add(ring2);

  return g;
}

export function buildCaveHeistWorld(): CaveHeistWorldBuild {
  const group = new THREE.Group();

  // Outer painted horizon visible strictly through the bright cave mouth exit!
  const horizonMat = createHorizon();
  horizonMat.uniforms.chapter.value = 1;
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(90, 24, 14), horizonMat);
  group.add(skyDome);

  const limestoneTex = painted("limestone", 5, 6);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x887f82,
    map: limestoneTex,
    roughness: 0.88,
    metalness: 0.04,
  });
  const auraTexture = halo();
  const embers = new THREE.SpriteMaterial({map:auraTexture,transparent:true,
    depthWrite:false,blending:THREE.AdditiveBlending,color:0xff871c,opacity:.85});
  const fernMat = new THREE.MeshBasicMaterial({map:fern(),color:0x72a091,alphaTest:.36,side:THREE.DoubleSide});
  const panel = new THREE.PlaneGeometry(1,1);
  const rockTex = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#4d3e38";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 65; i++) {
      const x = (i * 41) % w;
      const y = (i * 29) % h;
      const rad = 8 + (i % 14);
      ctx.fillStyle = i % 2 === 0 ? "rgba(96,76,66,0.38)" : "rgba(38,26,24,0.45)";
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xbed8f6,
    map: rockTex,
    roughness: 0.94,
    metalness: 0.02,
  });
  const mossMat = new THREE.MeshStandardMaterial({
    color: 0x3f6a34,
    roughness: 0.92,
  });
  const crystalCyanMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0891b2,
    emissiveIntensity: 0.85,
    roughness: 0.16,
    metalness: 0.1,
  });
  const crystalAmberMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.75,
    roughness: 0.18,
  });

  // Solid grounded cavern floor stretching from entrance (+Z) through chamber (0) to exit arch (-Z)
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(18, 19, 1.4, 24), floorMat);
  floor.position.set(0, -0.7, -2);
  group.add(floor);

  // Extended runway floor out the sunlit cave mouth
  const exitPath = new THREE.Mesh(new THREE.BoxGeometry(10, 1.2, 24), floorMat);
  exitPath.position.set(0, -0.62, -23);
  group.add(exitPath);

  // Golden ancient floor inlay circling the Diamond pedestal
  inlay(group, "sun", 7.8, 0, 0.04, -3.5, "#7dd3fc", 0.78);

  // Arched rocky cavern dome walls enclosing player (open at -Z for sunlit exit arch!)
  const wallPositions: Array<[number, number, number, number, number, number]> = [
    [-12.5, 4.5, 2, 5.2, 9.5, 6.2],
    [-13.2, 4.2, -5.5, 4.8, 9.2, 6.5],
    [-10.5, 4.5, -12.5, 5.0, 9.8, 6.0],
    [12.5, 4.5, 2, 5.2, 9.5, 6.2],
    [13.2, 4.2, -5.5, 4.8, 9.2, 6.5],
    [10.5, 4.5, -12.5, 5.0, 9.8, 6.0],
    [-8.5, 5.0, 11.5, 6.5, 10.5, 5.2],
    [0, 5.4, 13.5, 8.5, 11.2, 5.2],
    [8.5, 5.0, 11.5, 6.5, 10.5, 5.2],
  ];
  for (const [x, y, z, sx, sy, sz] of wallPositions) {
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), rockMat);
    boulder.position.set(x, y, z);
    boulder.scale.set(sx, sy, sz);
    boulder.rotation.set(x * 0.13, z * 0.21, y * 0.08);
    group.add(boulder);
  }

  // Vaulted cave roof shell spanning overhead
  const roof = new THREE.Mesh(
    new THREE.SphereGeometry(17.5, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshStandardMaterial({ color: 0x3b2f2b, roughness: 0.96, side: THREE.BackSide }),
  );
  roof.scale.set(1.0, 0.72, 1.15);
  roof.position.set(0, 1.2, 1.0);
  group.add(roof);

  // Hanging stalactites framing the cavern silhouette dramatically
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const rad = 6 + (i % 3) * 3.1;
    const sx = Math.cos(angle) * rad;
    const sz = -2 + Math.sin(angle) * rad * 0.9;
    if (sz < -12 && Math.abs(sx) < 5) continue; // keep exit mouth clear
    const h = 2.1 + (i % 4) * 0.85;
    const stal = new THREE.Mesh(new THREE.ConeGeometry(0.45 + (i % 2) * 0.18, h, 6), rockMat);
    stal.rotation.x = Math.PI;
    stal.position.set(sx, 9.8 - h * 0.42 + (i % 2) * 0.6, sz);
    group.add(stal);
  }

  // Sunlit cave exit archway at -Z (creates instant curiosity & escape goal!)
  const archGroup = new THREE.Group();
  archGroup.position.set(0, 0, -15.5);
  group.add(archGroup);
  const archRing = new THREE.Mesh(new THREE.TorusGeometry(4.6, 1.2, 8, 18, Math.PI), rockMat);
  archRing.position.y = 1.6;
  archGroup.add(archRing);
  // Grounded stone arch abutments connecting archRing solidly down into the floor
  for (const side of [-1, 1]) {
    const abutment = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.4, 2.6), rockMat);
    abutment.position.set(side * 4.6, 1.0, 0);
    archGroup.add(abutment);
  }
  // Window onto the same painted valley as the first bend. Crop the atlas
  // with geometry UVs so the rest of the dome keeps its independent mapping.
  const opening = new THREE.Shape();
  opening.moveTo(-3.98,-3.2);opening.lineTo(3.98,-3.2);
  opening.absarc(0,-1.53,3.98,0,Math.PI,false);
  opening.closePath();
  const vista = new THREE.ShapeGeometry(opening,24);
  const uv = vista.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,.26+.04*uv.getX(i),.82+.055*uv.getY(i));
  const valley = new THREE.Mesh(vista,new THREE.MeshBasicMaterial({
    map:horizonMat.uniforms.plate.value,fog:false,color:0xfffddb
  }));
  valley.position.set(0,3.12,-.67);
  archGroup.add(valley);
  const border = new THREE.MeshStandardMaterial({color:0xcd9841,metalness:.44,roughness:.35});
  const crescent=new THREE.Mesh(new THREE.TorusGeometry(3.64,.071,6,36,Math.PI),border);
  crescent.position.set(0,1.6,.78);
  archGroup.add(crescent);
  const stone=new THREE.BoxGeometry(1,1,1);
  for(let i=0;i<13;i++){
    const a=Math.PI*i/12;
    const carved=new THREE.Mesh(stone,i===6?border:rockMat);
    carved.position.set(Math.cos(a)*4.54,1.6+Math.sin(a)*4.54,.79);
    carved.scale.set(i===6?2.2:1.66,1.09,.88);
    carved.rotation.z=a;
    archGroup.add(carved);
    if(i%3){
      const ivy=new THREE.Mesh(panel,fernMat);
      ivy.position.copy(carved.position);ivy.position.z=1.32;
      ivy.scale.set(1.8,1.1+i%3,1);ivy.rotation.z=a+1.58;
      archGroup.add(ivy);
    }
  }
  const glowPortal = new THREE.Mesh(
    vista,
    new THREE.MeshBasicMaterial({ color: 0xfff6d9, fog:false, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  glowPortal.position.set(0, 3.12, -0.5);
  archGroup.add(glowPortal);
  const exitLight = new THREE.Mesh(panel,new THREE.MeshBasicMaterial({map:sunlight(),color:0xffefb1,
    transparent:true,opacity:.33,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,depthWrite:false}));
  exitLight.scale.set(6.5,12,1);exitLight.rotation.x=-1.06;
  exitLight.position.set(0,2.21,4.65);archGroup.add(exitLight);

  // Subtle green moss tufts & crystal clusters around cavern floor
  const crystalCoords: Array<[number, number, number, boolean]> = [
    [-6.5, 0, -5.8, true],
    [7.0, 0, -6.4, true],
    [-8.2, 0, 1.8, false],
    [7.8, 0, 2.5, false],
    [-3.8, 0, -11.8, true],
    [4.2, 0, -11.5, true],
  ];
  for (const [cx, cy, cz, isCyan] of crystalCoords) {
    const cluster = new THREE.Group();
    cluster.position.set(cx, cy, cz);
    for (let k = 0; k < 3; k++) {
      const shard = new THREE.Mesh(
        new THREE.ConeGeometry(0.28 - k * 0.05, 1.35 + k * 0.4, 5),
        isCyan ? crystalCyanMat : crystalAmberMat,
      );
      shard.position.set((k - 1) * 0.36, 0.55 + k * 0.14, (k % 2) * 0.2);
      shard.rotation.set((k - 1) * 0.2, k * 0.8, (1 - k) * 0.28);
      cluster.add(shard);
    }
    group.add(cluster);

    const moss = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.25, 0.14, 10), mossMat);
    moss.position.set(cx, 0.04, cz);
    group.add(moss);
    const frond = new THREE.Mesh(panel,fernMat);
    frond.scale.set(2.8,1.68,1);
    frond.position.set(cx+.28,.65,cz+.32);
    frond.rotation.y = -.12*cx;
    group.add(frond);
  }

  // Carved Stone Pedestal at center-back holding the glowing Sacred Rift Diamond
  const pedestal = new THREE.Group();
  pedestal.position.set(0, 0, -3.5);
  group.add(pedestal);
  const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.75, 0.45, 8), floorMat);
  pedBase.position.y = 0.22;
  pedestal.add(pedBase);
  const carvedStone=new THREE.MeshStandardMaterial({color:0x355468,roughness:.5,metalness:.22});
  const pedShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.05, 1.25, 8), carvedStone);
  pedShaft.position.y = 1.05;
  pedestal.add(pedShaft);
  const pedTop = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.82, 0.28, 8), floorMat);
  pedTop.position.y = 1.76;
  pedestal.add(pedTop);

  // glowing pressure plate ring on pedestal top (clicks when Diamond is lifted!)
  const plateRing = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.62, 16),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, toneMapped: false }),
  );
  plateRing.rotation.x = -Math.PI / 2;
  plateRing.position.y = 1.92;
  pedestal.add(plateRing);
  const rune=new THREE.OctahedronGeometry(.19);
  for(let i=0;i<8;i++){
    const a=(i+.5)*Math.PI/4;
    const holder=new THREE.Group();
    holder.rotation.y=a;pedestal.add(holder);
    const jewel=new THREE.Mesh(rune,plateRing.material);
    jewel.scale.set(.86,1.62,.6);jewel.position.set(0,.99,.87);holder.add(jewel);
    for(const sign of [-1,1]){
      const band=new THREE.Mesh(stone,border);
      band.scale.set(.042,.86,.12);band.rotation.x=-.23;
      band.position.set(.27*sign,.98,.837);holder.add(band);
    }
  }

  const diamond = buildSacredDiamondMesh(0.95);
  const pedestalTop = new THREE.Vector3(0, 2.55, -3.5);
  diamond.position.copy(pedestalTop);
  group.add(diamond);
  const radiance = new THREE.Sprite(new THREE.SpriteMaterial({map:auraTexture,color:0x34dbff,
    transparent:true,opacity:.55,depthWrite:false,blending:THREE.AdditiveBlending}));
  diamond.add(radiance);
  const glint=new THREE.Sprite(new THREE.SpriteMaterial({map:halo(true),transparent:true,
    depthWrite:false,blending:THREE.AdditiveBlending}));
  diamond.add(glint);glint.position.set(-.22,.21,.31);

  // Pedestal dramatic spotlight cone
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 1.08, 10.5, 14, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.045,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  beam.position.set(0, 6.2, -3.5);
  group.add(beam);

  // Massive Sleeping Red Ogre Giant resting right beside the pedestal!
  const ogre = createRedOgreRig(1.38);
  ogre.root.position.set(3.45, 0, -5.9);
  ogre.root.rotation.y = -0.58; // angled toward pedestal & hero for dramatic frame!
  group.add(ogre.root);

  // Warm flickering wall torches lining the cavern
  const torchFlames: THREE.Mesh[] = [];
  const torchLights: THREE.PointLight[] = [];
  const torchCoords: Array<[number, number, number]> = [
    [-5.8, 3.2, 2.2],
    [5.8, 3.2, 2.2],
    [-6.6, 3.4, -7.2],
    [6.6, 3.4, -7.2],
  ];
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x4b2e19, roughness: 0.9 });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffaa33, toneMapped: false });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2a2422, roughness: 0.65, metalness: 0.45 });
  for (let i = 0; i < torchCoords.length; i++) {
    const [tx, ty, tz] = torchCoords[i];
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 1.4, 6), poleMat);
    pole.position.set(tx, ty - 0.5, tz);
    group.add(pole);

    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.16, 0.34, 8), ironMat);
    cup.position.set(tx, ty + 0.12, tz);
    group.add(cup);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.62, 6), flameMat);
    flame.position.set(tx, ty + 0.48, tz);
    group.add(flame);
    torchFlames.push(flame);
    const flare = new THREE.Sprite(embers);
    flare.scale.set(9.8,6.8,1);flame.add(flare);

    // Keep point lights modest (2 warm key lights on opposite sides) for mobile & WebGL perf
    if (i < 2) {
      const pt = new THREE.PointLight(0xff8e3c, 16, 18, 1.4);
      pt.position.set(tx * 0.85, ty + 0.5, tz - 1.5);
      group.add(pt);
      torchLights.push(pt);
    }
  }

  // Soft cyan glow from the Diamond pedestal
  const diamondLight = new THREE.PointLight(0x38bdf8, 14, 15, 1.3);
  diamondLight.position.set(0, 3.1, -3.5);
  group.add(diamondLight);

  // Floating magical cave dust motes
  const dustCount = 48;
  const dustMotes = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.032, 0),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.72, toneMapped: false }),
    dustCount,
  );
  dustMotes.frustumCulled = false;
  group.add(dustMotes);

  const pose = new THREE.Object3D();

  const steps=new THREE.Mesh(new THREE.CylinderGeometry(1.63,2.3,.33,12),rockMat);
  steps.position.set(0,.12,-3.5);
  group.add(steps);
  const foothold=new THREE.Mesh(new THREE.CylinderGeometry(.61,.72,.83,8),floorMat);
  foothold.position.set(-1.53,.415,-3.28);
  foothold.receiveShadow=true;
  group.add(foothold);
  for(let i=0;i<72;i++){
    const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(1,0),rockMat);
    const a=i*2.4,radius=7+(i%6)*.61;
    const x=Math.sin(a)*radius, z=Math.cos(a)*radius-4.35;
    if(Math.abs(x)<3.1 || (z>0 && x<1))continue;
    rock.position.set(x,.1,z);
    rock.scale.set(.58+(i%5)*.32,.26+(i%7)*.31,1.16);
    rock.rotation.set(i*.15,i*.2,0);
    group.add(rock);
  }
  const rubble=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1),rockMat,44);
  rubble.frustumCulled=false;
  group.add(rubble);
  const fill = new THREE.PointLight(0xffd297,6.1,10,1.4);
  fill.position.set(1.2,5.6,-2.8);
  group.add(fill);
  const edge = new THREE.PointLight(0x72eaff,19,12,1.3);
  edge.position.set(3.2,5,-8.1);
  group.add(edge);
  const flash = new THREE.PointLight(0xffbc50,0,10);
  flash.position.set(0,2.1,-3.5);
  group.add(flash);
  for(let k=0;k<3;k++){
    const band=new THREE.Mesh(new THREE.TorusGeometry([1.32,.87,1.01][k],.056,8,32),
      new THREE.MeshStandardMaterial({color:0xffbe51,roughness:.27,metalness:.35}));
    band.rotation.x=Math.PI/2;
    band.position.y=[.43,1.44,1.8][k];
    pedestal.add(band);
  }
  const update = (time: number, diamondTaken: boolean, wakePulse: number) => {
    // Flicker torches & dramatic alarm flash when Giant wakes
    for (let i = 0; i < torchFlames.length; i++) {
      const f = torchFlames[i];
      const flick = 0.85 + Math.sin(time * 13 + i * 2.1) * 0.16;
      f.scale.set(flick, 0.9 + Math.cos(time * 17 + i) * 0.18, flick);
    }
    for (let i = 0; i < torchLights.length; i++) {
      torchLights[i].intensity = 10 + Math.sin(time * 11 + i) * 2.2 + wakePulse * 5;
      torchLights[i].color.setHex(wakePulse > 0.25 ? 0xff4520 : 0xff8e3c);
    }
    diamondLight.intensity = diamondTaken ? 1.55 + wakePulse * 1.1 : 5 + Math.sin(time * 3.2) * 2.5;
    beam.visible = !diamondTaken;
    radiance.scale.setScalar(3.4+.37*Math.sin(time*3));
    glint.scale.setScalar(.34+.91*Math.pow(Math.max(0,Math.sin(time*3)),5));
    glint.material.rotation=time*.77;
    plateRing.position.y=1.92+THREE.MathUtils.smoothstep(time,9.3,9.52)*.14;
    const fall=time-19.38;
    rubble.visible=fall>=0;
    pedestal.visible=fall<0;
    foothold.visible=fall<0;
    flash.intensity=fall<0?0:39*Math.exp(-fall*10);
    if(rubble.visible){
      for(let i=0;i<rubble.count;i++){
        const a=i*2.399, t=Math.min(1.55,fall), velocity=2.55+(i%8)*.97;
        const range=.25+Math.min(t,velocity*.18)*(.9+(i%6)*.67);
        const size=.125+.062*(i%5);
        pose.position.set(Math.sin(a)*range,Math.max(size*.68,1.48+velocity*t-11*t*t),-3.5+Math.cos(a)*range);
        pose.rotation.set(a+t*i*.68,a*3,t*i*.36);
        pose.scale.set(size*1.35,size*.86,size);
        pose.updateMatrix();rubble.setMatrixAt(i,pose.matrix);
      }
      rubble.instanceMatrix.needsUpdate=true;
    }
    glowPortal.material.opacity=.09+.91*THREE.MathUtils.smoothstep(time,21.7,23.73);
    diamondLight.position.copy(diamond.position);
    floor.receiveShadow=true;
    (plateRing.material as THREE.MeshBasicMaterial).color.setHex(diamondTaken ? 0xff4433 : 0x38bdf8);

    // Floating dust motes drifting softly upward
    for (let i = 0; i < dustCount; i++) {
      const ph = (time * 0.12 + i / dustCount) % 1;
      const a = i * 2.399 + time * 0.15;
      const rad = 1.6 + (i % 9) * 1.15;
      pose.position.set(Math.cos(a) * rad, 0.6 + ph * 8.2, -3.5 + Math.sin(a) * rad * 0.8);
      pose.rotation.set(time + i, time * 0.6, 0);
      pose.scale.setScalar(0.65 + Math.sin(ph * Math.PI) * 0.8);
      pose.updateMatrix();
      dustMotes.setMatrixAt(i, pose.matrix);
    }
    dustMotes.instanceMatrix.needsUpdate = true;
  };

  return {
    group,
    horizonMat,
    ogre,
    diamond,
    pedestal,
    pedestalTop,
    caveExitPos: new THREE.Vector3(0, 0, -16),
    torchFlames,
    torchLights,
    dustMotes,
    update,
  };
}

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
import { createRedOgreRig, type OgreRig } from "./ogreModel";

export interface CaveHeistWorldBuild {
  group: THREE.Group;
  horizonMat: THREE.ShaderMaterial;
  ogre: OgreRig;
  diamond: THREE.Group;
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
    color: 0xa69482,
    map: limestoneTex,
    roughness: 0.88,
    metalness: 0.04,
  });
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
    color: 0xffffff,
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
  const glowPortal = new THREE.Mesh(
    new THREE.PlaneGeometry(8.5, 6.2),
    new THREE.MeshBasicMaterial({ color: 0xcbeeff, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  glowPortal.position.set(0, 3.0, -0.5);
  archGroup.add(glowPortal);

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
  }

  // Carved Stone Pedestal at center-back holding the glowing Sacred Rift Diamond
  const pedestal = new THREE.Group();
  pedestal.position.set(0, 0, -3.5);
  group.add(pedestal);
  const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.75, 0.45, 8), floorMat);
  pedBase.position.y = 0.22;
  pedestal.add(pedBase);
  const pedShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.05, 1.25, 8), floorMat);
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

  const diamond = buildSacredDiamondMesh(0.95);
  const pedestalTop = new THREE.Vector3(0, 2.55, -3.5);
  diamond.position.copy(pedestalTop);
  group.add(diamond);

  // Pedestal dramatic spotlight cone
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.7, 2.35, 10.5, 14, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.14,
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
    new THREE.OctahedronGeometry(0.06, 0),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.72, toneMapped: false }),
    dustCount,
  );
  dustMotes.frustumCulled = false;
  group.add(dustMotes);

  const pose = new THREE.Object3D();

  const update = (time: number, diamondTaken: boolean, wakePulse: number) => {
    // Flicker torches & dramatic alarm flash when Giant wakes
    for (let i = 0; i < torchFlames.length; i++) {
      const f = torchFlames[i];
      const flick = 0.85 + Math.sin(time * 13 + i * 2.1) * 0.16;
      f.scale.set(flick, 0.9 + Math.cos(time * 17 + i) * 0.18, flick);
    }
    for (let i = 0; i < torchLights.length; i++) {
      torchLights[i].intensity = 15 + Math.sin(time * 11 + i) * 3.2 + wakePulse * 14;
      torchLights[i].color.setHex(wakePulse > 0.25 ? 0xff4520 : 0xff8e3c);
    }
    diamondLight.intensity = diamondTaken ? 4 + wakePulse * 8 : 13 + Math.sin(time * 3.2) * 2.5;
    beam.visible = !diamondTaken;
    plateRing.material = plateRing.material;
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
    pedestalTop,
    caveExitPos: new THREE.Vector3(0, 0, -16),
    torchFlames,
    torchLights,
    dustMotes,
    update,
  };
}

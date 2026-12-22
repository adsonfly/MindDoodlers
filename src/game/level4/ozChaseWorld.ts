/**
 * Act 2 & Act 3 — The 5-Biome Temple Run: Oz Chase & Trapbridge Climax World (`src/game/level4/ozChaseWorld.ts`).
 *
 * Uses a fast **local pooled sliding-window** of 7 streaming track chunks centered
 * around the running hero so memory stays tiny and frame rate stays locked at 60 FPS!
 *
 * Features:
 *  - Smooth biome theming across all 5 environments:
 *      0: Giant's Cavern      (torchlit limestone cave walls & hanging stalactites)
 *      1: Emerald Gorge       (sunlit painted meadow cliffs, rushing waterfalls & vine arches)
 *      2: Cursed Jungle Ruins (ancient overgrown temple pillars, torches & Two-Color Crystal Gates)
 *      3: Sun-Scorched Canyon (golden canyon mesas, glowing lava fissures & desert arches)
 *      4: Trapbridge Approach (torchlit stone fortress road & ominous chasm mist)
 *  - Real visual 90° left/right corner junctions with glowing directional chevrons!
 *  - Obstacles: Jump Logs, Slide Stone Arches, Lane Blocks, Chasm Gaps, Candy-Crush Crystal Gates
 *  - Glowing Diamond Shard arcs & Shield / Magnet / Boost power-up orbs
 *  - Articulated 3D **Red Ogre Giant** visibly stomping & swinging his club right behind the hero!
 *  - **Act 3 Trapbridge Climax setpiece**: cracked plank bridge spanning a deep misty Trap Pit,
 *    glowing tension ropes, rune latch crystal, safe far ledge, and shattering trapdoor planks!
 */
import * as THREE from "three";
import { makeCanvasTex } from "../../engine/pbr_kit";
import { createHorizon, painted } from "../chapterArt";
import {
  LANE_WIDTH,
  OZ_BIOMES,
  ROAD_HALF_WIDTH,
  SEGMENT_LENGTH,
  getChaseSegment,
  laneToX,
} from "./level4Logic";
import { createRedOgreRig, type OgreRig } from "./ogreModel";
import type { ChaseSegmentBlueprint } from "./types";

const WINDOW_SLOTS = 7;

export interface SegmentVisualSlot {
  group: THREE.Group;
  floorMain: THREE.Mesh;
  floorAfterGap: THREE.Mesh;
  leftRail: THREE.Mesh;
  rightRail: THREE.Mesh;
  leftWall: THREE.Mesh;
  rightWall: THREE.Mesh;
  leftDeco: THREE.Group;
  rightDeco: THREE.Group;
  biomeGateArch: THREE.Group;
  // Turn junction visuals
  turnFloorExt: THREE.Mesh;
  turnArrowMesh: THREE.Mesh;
  turnBarrier: THREE.Mesh;
  // Obstacle groups (toggled cleanly by blueprint)
  jumpLog: THREE.Group;
  slideArch: THREE.Group;
  laneBlocks: THREE.Mesh[]; // 3 lanes (-1,0,1)
  crystalGate: THREE.Group;
  crystalGateShatter: THREE.Mesh[];
  // Collectibles
  shards: THREE.Mesh[];
  shardTaken: boolean[];
  powerupMesh: THREE.Group;
  powerupMat: THREE.MeshStandardMaterial;
  // Current bound segment index
  boundIndex: number;
  gateSmashed: boolean;
  powerupTaken: boolean;
}

export interface TrapBridgeSetpiece {
  group: THREE.Group;
  planks: THREE.Mesh[];
  ropeLeft: THREE.Mesh;
  ropeRight: THREE.Mesh;
  latchCrystal: THREE.Mesh;
  latchRing: THREE.Mesh;
  dustBurst: THREE.InstancedMesh;
  update: (time: number, ropeCut: boolean, fallTimer: number) => void;
}

export interface OzChaseWorldBuild {
  group: THREE.Group;
  horizonMat: THREE.ShaderMaterial;
  trackRoot: THREE.Group;
  slots: SegmentVisualSlot[];
  ogre: OgreRig;
  trapBridge: TrapBridgeSetpiece;
  ambientLight: THREE.PointLight;
  applyBiomeVisuals: (biomeIndex: number) => void;
  syncWindow: (
    baseSegIndex: number,
    localZ: number,
    smashedSet: Set<number>,
    shardTakenMap: Map<string, boolean>,
    powerupTakenSet: Set<number>,
    time: number,
  ) => void;
  getSlotForSegment: (segIndex: number) => SegmentVisualSlot | null;
}

function makeChevronTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 22;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowColor = "#f59e0b";
    ctx.shadowBlur = 18;
    // Right-pointing arrow (rotated 180° for left!)
    for (let i = 0; i < 2; i++) {
      const ox = 48 + i * 68;
      ctx.beginPath();
      ctx.moveTo(ox, 56);
      ctx.lineTo(ox + 68, h / 2);
      ctx.lineTo(ox, h - 56);
      ctx.stroke();
    }
  });
}

function makeWoodPlankTex(): THREE.CanvasTexture {
  return makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#754724";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#3f220e";
    ctx.lineWidth = 4;
    for (let y = 0; y < h; y += 32) {
      ctx.fillStyle = y % 64 === 0 ? "#85522c" : "#6c4020";
      ctx.fillRect(0, y + 2, w, 28);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // iron nail dots
    ctx.fillStyle = "#2b2520";
    for (let y = 14; y < h; y += 32) {
      ctx.beginPath();
      ctx.arc(14, y, 3, 0, Math.PI * 2);
      ctx.arc(w - 14, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function buildOzChaseWorld(): OzChaseWorldBuild {
  const group = new THREE.Group();

  const horizonMat = createHorizon();
  horizonMat.uniforms.chapter.value = 2;
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(160, 24, 14), horizonMat);
  group.add(skyDome);

  // Shared biome textures using upgraded painted() artwork
  const biomeTex = [
    painted("limestone", 2, 3),
    painted("meadow", 2, 3),
    painted("meadow", 2, 3),
    painted("limestone", 2, 3),
    painted("clockwork", 2, 3),
  ];

  const roadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: biomeTex[0],
    roughness: 0.86,
    metalness: 0.04,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: painted("limestone", 2, 2),
    roughness: 0.92,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x3b2c26,
    roughness: 0.88,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xff9b3d,
    emissive: 0xff7722,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: makeWoodPlankTex(),
    roughness: 0.85,
  });
  const stoneBlockMat = new THREE.MeshStandardMaterial({
    color: 0x7d746e,
    map: painted("limestone", 1, 1),
    roughness: 0.84,
  });
  const waterfallMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.65,
  });
  const vineMat = new THREE.MeshStandardMaterial({
    color: 0x2f6d31,
    roughness: 0.9,
  });
  const chevronTex = makeChevronTexture();
  const chevronMat = new THREE.MeshBasicMaterial({
    map: chevronTex,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.0,
    roughness: 0.1,
    metalness: 0.3,
  });
  const crystalPinkMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xe11d48,
    emissiveIntensity: 0.95,
    roughness: 0.14,
  });
  const crystalCyanMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0891b2,
    emissiveIntensity: 0.95,
    roughness: 0.14,
  });

  // Track root sits under sliding-window segments going forward toward -Z!
  const trackRoot = new THREE.Group();
  group.add(trackRoot);

  // Subtle warm torch / biome accent light following player zone
  const ambientLight = new THREE.PointLight(0xffaa55, 12, 26, 1.3);
  ambientLight.position.set(0, 5.5, -4);
  group.add(ambientLight);

  const slots: SegmentVisualSlot[] = [];

  for (let s = 0; s < WINDOW_SLOTS; s++) {
    const sg = new THREE.Group();
    trackRoot.add(sg);

    // Primary road slab (split when gap_pit is active!)
    const floorMain = new THREE.Mesh(
      new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2, 1.8, SEGMENT_LENGTH + 0.1),
      roadMat,
    );
    floorMain.position.set(0, -0.9, -SEGMENT_LENGTH / 2);
    sg.add(floorMain);

    const floorAfterGap = new THREE.Mesh(
      new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2, 1.8, SEGMENT_LENGTH * 0.36),
      roadMat,
    );
    floorAfterGap.position.set(0, -0.9, -SEGMENT_LENGTH * 0.82);
    floorAfterGap.visible = false;
    sg.add(floorAfterGap);

    // Low carved stone lane curbs on left & right edges
    const leftRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.52, SEGMENT_LENGTH + 0.1),
      railMat,
    );
    leftRail.position.set(-ROAD_HALF_WIDTH - 0.15, 0.2, -SEGMENT_LENGTH / 2);
    sg.add(leftRail);

    const rightRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.52, SEGMENT_LENGTH + 0.1),
      railMat,
    );
    rightRail.position.set(ROAD_HALF_WIDTH + 0.15, 0.2, -SEGMENT_LENGTH / 2);
    sg.add(rightRail);

    // Towering flanking walls / cliffs / mesas / canyon rocks framing the vista!
    const leftWall = new THREE.Mesh(
      new THREE.BoxGeometry(7.5, 16, SEGMENT_LENGTH + 0.2),
      wallMat,
    );
    leftWall.position.set(-ROAD_HALF_WIDTH - 6.8, 5.2, -SEGMENT_LENGTH / 2);
    sg.add(leftWall);

    const rightWall = new THREE.Mesh(
      new THREE.BoxGeometry(7.5, 16, SEGMENT_LENGTH + 0.2),
      wallMat,
    );
    rightWall.position.set(ROAD_HALF_WIDTH + 6.8, 5.2, -SEGMENT_LENGTH / 2);
    sg.add(rightWall);

    // Left / right environmental accent pillars (torches, waterfalls, vines)
    const leftDeco = new THREE.Group();
    const rightDeco = new THREE.Group();
    for (const [grp, sx] of [[leftDeco, -1], [rightDeco, 1]] as const) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 5.6, 8), stoneBlockMat);
      pillar.position.set(sx * (ROAD_HALF_WIDTH + 0.9), 2.8, -SEGMENT_LENGTH * 0.35);
      grp.add(pillar);

      const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), accentMat);
      beacon.position.set(sx * (ROAD_HALF_WIDTH + 0.9), 5.9, -SEGMENT_LENGTH * 0.35);
      grp.add(beacon);

      const fall = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 13.5), waterfallMat);
      fall.position.set(sx * (ROAD_HALF_WIDTH + 2.9), 4.2, -SEGMENT_LENGTH * 0.7);
      fall.rotation.y = sx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      fall.name = "waterfall";
      grp.add(fall);

      const vine = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.2, 1.4), vineMat);
      vine.position.set(sx * (ROAD_HALF_WIDTH + 2.8), 6.5, -SEGMENT_LENGTH * 0.5);
      vine.name = "vine";
      grp.add(vine);

      sg.add(grp);
    }

    // Grand Biome Entrance Archway (shown at start of each 60s biome!)
    const biomeGateArch = new THREE.Group();
    const archPillarL = new THREE.Mesh(new THREE.BoxGeometry(1.5, 9.5, 1.8), stoneBlockMat);
    archPillarL.position.set(-ROAD_HALF_WIDTH - 0.6, 4.75, -1.5);
    const archPillarR = new THREE.Mesh(new THREE.BoxGeometry(1.5, 9.5, 1.8), stoneBlockMat);
    archPillarR.position.set(ROAD_HALF_WIDTH + 0.6, 4.75, -1.5);
    const archCross = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 2.8, 1.6, 2.2), stoneBlockMat);
    archCross.position.set(0, 9.1, -1.5);
    const archRune = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), accentMat);
    archRune.position.set(0, 9.1, -0.35);
    biomeGateArch.add(archPillarL, archPillarR, archCross, archRune);
    biomeGateArch.visible = false;
    sg.add(biomeGateArch);

    // 90° Turn Junction extension deck + bold yellow chevron + end barrier wall
    const turnFloorExt = new THREE.Mesh(
      new THREE.BoxGeometry(26, 1.8, ROAD_HALF_WIDTH * 2.2),
      roadMat,
    );
    turnFloorExt.position.set(0, -0.92, -SEGMENT_LENGTH * 0.85);
    turnFloorExt.visible = false;
    sg.add(turnFloorExt);

    const turnArrowMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 5.8), chevronMat);
    turnArrowMesh.position.set(0, 3.1, -SEGMENT_LENGTH * 0.82);
    turnArrowMesh.visible = false;
    sg.add(turnArrowMesh);

    const turnBarrier = new THREE.Mesh(new THREE.BoxGeometry(10.5, 4.2, 1.4), stoneBlockMat);
    turnBarrier.position.set(0, 2.0, -SEGMENT_LENGTH - 0.8);
    turnBarrier.visible = false;
    sg.add(turnBarrier);

    // ---- OBSTACLE: Jump Log ----
    const jumpLog = new THREE.Group();
    const logCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, ROAD_HALF_WIDTH * 2 - 0.3, 10), woodMat);
    logCyl.rotation.z = Math.PI / 2;
    logCyl.position.y = 0.56;
    jumpLog.add(logCyl);
    jumpLog.position.set(0, 0, -SEGMENT_LENGTH * 0.56);
    jumpLog.visible = false;
    sg.add(jumpLog);

    // ---- OBSTACLE: Slide Stone Arch ----
    const slideArch = new THREE.Group();
    const sL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.0, 1.3), stoneBlockMat);
    sL.position.set(-ROAD_HALF_WIDTH + 0.5, 2.0, 0);
    const sR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.0, 1.3), stoneBlockMat);
    sR.position.set(ROAD_HALF_WIDTH - 0.5, 2.0, 0);
    const sBeam = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2, 1.9, 1.4), woodMat);
    sBeam.position.set(0, 2.18, 0);
    const sStripe = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 - 0.4, 0.22, 1.5), accentMat);
    sStripe.position.set(0, 1.24, 0);
    slideArch.add(sL, sR, sBeam, sStripe);
    slideArch.position.set(0, 0, -SEGMENT_LENGTH * 0.56);
    slideArch.visible = false;
    sg.add(slideArch);

    // ---- OBSTACLE: Lane Blocks (-1, 0, 1) ----
    const laneBlocks: THREE.Mesh[] = [];
    for (let l = -1; l <= 1; l++) {
      const blk = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.6, 2.2), stoneBlockMat);
      blk.position.set(laneToX(l), 1.3, -SEGMENT_LENGTH * 0.56);
      blk.visible = false;
      sg.add(blk);
      laneBlocks.push(blk);
    }

    // ---- OBSTACLE: Two-Color Crystal Barrier Gate (Candy-Crush smashable!) ----
    const crystalGate = new THREE.Group();
    crystalGate.position.set(0, 0, -SEGMENT_LENGTH * 0.56);
    const crystalGateShatter: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const gx = -3.1 + i * 1.24;
      const gy = i % 2 === 0 ? 1.55 : 2.35;
      const cry = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.75, 0),
        i % 2 === 0 ? crystalPinkMat : crystalCyanMat,
      );
      cry.position.set(gx, gy, 0);
      cry.scale.set(0.95, 1.45, 0.65);
      crystalGate.add(cry);
      crystalGateShatter.push(cry);
    }
    crystalGate.visible = false;
    sg.add(crystalGate);

    // ---- Collectibles: 5 guiding diamond shards ----
    const shards: THREE.Mesh[] = [];
    const shardTaken: boolean[] = [];
    for (let i = 0; i < 5; i++) {
      const sh = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), shardMat);
      sh.scale.set(0.75, 1.25, 0.75);
      sg.add(sh);
      shards.push(sh);
      shardTaken.push(false);
    }

    // ---- Collectible Power-Up Orb (Shield / Magnet / Boost) ----
    const powerupMesh = new THREE.Group();
    const powerupMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.15,
      roughness: 0.12,
      metalness: 0.5,
    });
    const puCore = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), powerupMat);
    const puRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.72, 0.08, 8, 18),
      new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    );
    powerupMesh.add(puCore, puRing);
    powerupMesh.visible = false;
    sg.add(powerupMesh);

    slots.push({
      group: sg,
      floorMain,
      floorAfterGap,
      leftRail,
      rightRail,
      leftWall,
      rightWall,
      leftDeco,
      rightDeco,
      biomeGateArch,
      turnFloorExt,
      turnArrowMesh,
      turnBarrier,
      jumpLog,
      slideArch,
      laneBlocks,
      crystalGate,
      crystalGateShatter,
      shards,
      shardTaken,
      powerupMesh,
      powerupMat,
      boundIndex: -1,
      gateSmashed: false,
      powerupTaken: false,
    });
  }

  // ---- THE CHASING 3D RED OGRE GIANT (follows behind hero!) ----
  const ogre = createRedOgreRig(1.25);
  ogre.root.position.set(0, 0, 7.2);
  ogre.root.rotation.y = Math.PI; // facing forward (-Z) chasing the hero!
  group.add(ogre.root);

  // ---- ACT 3 SETPIECE: Cracked Chasm Trapbridge + Tension Ropes + Rune Latch + Trap Pit ----
  const trapGroup = new THREE.Group();
  trapGroup.visible = false;
  group.add(trapGroup);

  const safeNearLedge = new THREE.Mesh(new THREE.BoxGeometry(10.5, 4.0, 12), stoneBlockMat);
  safeNearLedge.position.set(0, -2.0, 12);
  trapGroup.add(safeNearLedge);

  const safeFarLedge = new THREE.Mesh(new THREE.BoxGeometry(12.5, 4.0, 16), stoneBlockMat);
  safeFarLedge.position.set(0, -2.0, -14);
  trapGroup.add(safeFarLedge);

  // Textured Trap Pit canyon walls descending cleanly BELOW bridge level so sky vista shines!
  const pitWallMat = new THREE.MeshStandardMaterial({
    color: 0x544a58,
    map: painted("limestone", 2, 3),
    roughness: 0.94,
  });
  for (const sx of [-11.5, 11.5]) {
    const pw = new THREE.Mesh(new THREE.BoxGeometry(8, 28, 24), pitWallMat);
    pw.position.set(sx, -16.5, 0);
    trapGroup.add(pw);
  }
  const pitGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({ color: 0x0b0816, side: THREE.DoubleSide }),
  );
  pitGlow.rotation.x = -Math.PI / 2;
  pitGlow.position.set(0, -22, 0);
  trapGroup.add(pitGlow);

  // 8 wooden bridge planks that shatter & fall downward when rope latch is cut!
  const planks: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.36, 1.38), woodMat);
    plank.position.set(0, -0.18, 5.25 - i * 1.5);
    trapGroup.add(plank);
    planks.push(plank);
  }

  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.7,
    roughness: 0.5,
  });
  const ropeLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 14.5, 6), ropeMat);
  ropeLeft.rotation.x = Math.PI / 2;
  ropeLeft.position.set(-2.95, 1.35, -0.4);
  trapGroup.add(ropeLeft);

  const ropeRight = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 14.5, 6), ropeMat);
  ropeRight.rotation.x = Math.PI / 2;
  ropeRight.position.set(2.95, 1.35, -0.4);
  trapGroup.add(ropeRight);

  // Anchor post & glowing Rune Latch Crystal at the safe far ledge!
  const anchorPost = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.8, 1.1), stoneBlockMat);
  anchorPost.position.set(2.95, 1.4, -7.2);
  trapGroup.add(anchorPost);

  const latchCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.65, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.45,
      roughness: 0.1,
    }),
  );
  latchCrystal.position.set(2.95, 2.95, -7.2);
  trapGroup.add(latchCrystal);

  const latchRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.25, 24),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, transparent: true, opacity: 0.9, toneMapped: false }),
  );
  latchRing.position.set(2.95, 2.95, -7.2);
  trapGroup.add(latchRing);

  // Dust plume bursting out of Trap Pit when bridge collapses
  const dustCount = 26;
  const dustBurst = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.55, 0),
    new THREE.MeshBasicMaterial({ color: 0xd6d3d1, transparent: true, opacity: 0.72 }),
    dustCount,
  );
  dustBurst.frustumCulled = false;
  dustBurst.visible = false;
  trapGroup.add(dustBurst);

  const poseTmp = new THREE.Object3D();

  const trapBridge: TrapBridgeSetpiece = {
    group: trapGroup,
    planks,
    ropeLeft,
    ropeRight,
    latchCrystal,
    latchRing,
    dustBurst,
    update(time: number, ropeCut: boolean, fallTimer: number) {
      latchCrystal.rotation.y = time * 3.2;
      latchRing.scale.setScalar(1 + Math.sin(time * 7) * 0.18);
      latchRing.visible = !ropeCut;
      latchCrystal.visible = !ropeCut;

      if (!ropeCut) {
        ropeLeft.rotation.set(Math.PI / 2, 0, 0);
        ropeRight.rotation.set(Math.PI / 2, 0, 0);
        ropeLeft.position.set(-2.95, 1.35, -0.4);
        ropeRight.position.set(2.95, 1.35, -0.4);
        dustBurst.visible = false;
        for (let i = 0; i < planks.length; i++) {
          const jitter = Math.sin(time * 24 + i * 1.4) * 0.03;
          planks[i].position.set(0, -0.18 + jitter, 5.25 - i * 1.5);
          planks[i].rotation.set(0, 0, jitter * 0.4);
        }
      } else {
        // Ropes whip aside, planks splinter & plunge into the Trap Pit!
        const ft = Math.max(0, fallTimer);
        ropeLeft.position.set(-2.95 - ft * 1.1, 1.35 - ft * ft * 2.5, -0.4);
        ropeRight.position.set(2.95 + ft * 1.4, 1.35 - ft * ft * 3.1, -0.4);
        ropeRight.rotation.z = ft * 1.4;
        ropeLeft.rotation.z = -ft * 1.1;

        for (let i = 0; i < planks.length; i++) {
          const delay = Math.abs(i - 3.5) * 0.08;
          const pt = Math.max(0, ft - delay);
          const fallY = -0.18 - pt * pt * 7.8;
          planks[i].position.set(
            Math.sin(i * 2.1) * pt * 0.9,
            fallY,
            5.25 - i * 1.5,
          );
          planks[i].rotation.set(pt * (i % 2 === 0 ? 1.8 : -1.6), pt * 0.7, pt * (i - 3.5) * 0.4);
        }

        dustBurst.visible = ft > 0.35;
        for (let i = 0; i < dustCount; i++) {
          const p = Math.min(1, Math.max(0, (ft - 0.35) / 2.2));
          const ang = (i / dustCount) * Math.PI * 2;
          const r = 1.4 + p * (4.5 + (i % 3) * 1.4);
          poseTmp.position.set(Math.cos(ang) * r, -1.2 + p * (4.8 + (i % 4) * 1.2), -0.5 + Math.sin(ang) * r * 0.9);
          poseTmp.scale.setScalar((0.8 + (i % 3) * 0.45) * (1 - p * 0.55));
          poseTmp.rotation.set(time + i, time * 0.5, 0);
          poseTmp.updateMatrix();
          dustBurst.setMatrixAt(i, poseTmp.matrix);
        }
        dustBurst.instanceMatrix.needsUpdate = true;
      }
    },
  };

  let activeBiome = -1;
  const applyBiomeVisuals = (biomeIndex: number) => {
    const idx = Math.max(0, Math.min(OZ_BIOMES.length - 1, Math.floor(biomeIndex)));
    if (idx === activeBiome) return;
    activeBiome = idx;
    const b = OZ_BIOMES[idx];
    roadMat.map = biomeTex[idx];
    roadMat.color.set(b.groundHex);
    roadMat.needsUpdate = true;
    wallMat.color.set(b.wallHex);
    accentMat.color.set(b.accentHex);
    accentMat.emissive.set(b.accentHex);
    horizonMat.uniforms.chapter.value = b.chapterArt;
    horizonMat.uniforms.c0.value.set(b.skyHorizon);
    horizonMat.uniforms.c1.value.set(b.skyHorizon);
    horizonMat.uniforms.c2.value.set(b.skyTop);
    horizonMat.uniforms.c3.value.set(b.skyTop);
    ambientLight.color.set(b.accentHex);

    // Toggle biome-specific props (waterfalls, vines)
    for (const slot of slots) {
      for (const grp of [slot.leftDeco, slot.rightDeco]) {
        const wf = grp.getObjectByName("waterfall");
        const vn = grp.getObjectByName("vine");
        if (wf) wf.visible = b.hasWaterfalls;
        if (vn) vn.visible = b.hasVines;
      }
    }
  };
  applyBiomeVisuals(0);

  const bindSlotToSegment = (
    slot: SegmentVisualSlot,
    bp: ChaseSegmentBlueprint,
    smashed: boolean,
    shardTakenMap: Map<string, boolean>,
    puTaken: boolean,
  ) => {
    slot.boundIndex = bp.index;
    slot.gateSmashed = smashed;
    slot.powerupTaken = puTaken;

    const isGap = bp.obstacleKind === "gap_pit";
    if (isGap) {
      slot.floorMain.scale.z = 0.44;
      slot.floorMain.position.z = -SEGMENT_LENGTH * 0.22;
      slot.floorAfterGap.visible = true;
    } else {
      slot.floorMain.scale.z = 1.0;
      slot.floorMain.position.z = -SEGMENT_LENGTH * 0.5;
      slot.floorAfterGap.visible = false;
    }

    slot.biomeGateArch.visible = bp.isBiomeGate;

    // 90° Turn junction extension
    if (bp.turnDir) {
      slot.turnFloorExt.visible = true;
      slot.turnBarrier.visible = true;
      slot.turnArrowMesh.visible = true;
      slot.turnArrowMesh.rotation.z = bp.turnDir === "left" ? Math.PI : 0;
    } else {
      slot.turnFloorExt.visible = false;
      slot.turnBarrier.visible = false;
      slot.turnArrowMesh.visible = false;
    }

    // Obstacles
    slot.jumpLog.visible = bp.obstacleKind === "jump_log";
    slot.slideArch.visible = bp.obstacleKind === "slide_arch";
    for (let i = 0; i < 3; i++) {
      const lane = i - 1;
      slot.laneBlocks[i].visible =
        bp.obstacleKind === "lane_block" && bp.blockedLanes.includes(lane);
    }
    slot.crystalGate.visible = bp.obstacleKind === "crystal_gate" && !smashed;

    // Shard trail positions
    for (let i = 0; i < slot.shards.length; i++) {
      const sh = slot.shards[i];
      const frac = 0.16 + (i / Math.max(1, slot.shards.length - 1)) * 0.72;
      const sx = laneToX(bp.shardLane);
      let sy = 1.15;
      if (bp.shardArc === "jump") {
        sy = 1.15 + Math.sin((i / (slot.shards.length - 1)) * Math.PI) * 1.95;
      } else if (bp.shardArc === "slide") {
        sy = 0.48;
      }
      sh.position.set(sx, sy, -bp.length * frac);
      const taken = Boolean(shardTakenMap.get(`${bp.index}:${i}`));
      slot.shardTaken[i] = taken;
      sh.visible = !taken && i < bp.shardCount;
    }

    // Power-up orb
    if (bp.powerup && !puTaken) {
      slot.powerupMesh.visible = true;
      slot.powerupMesh.position.set(laneToX(bp.powerup.lane), 1.45, -bp.length * bp.powerup.zFrac);
      const col =
        bp.powerup.kind === "shield"
          ? 0x38bdf8
          : bp.powerup.kind === "magnet"
            ? 0xa855f7
            : 0xfacc15;
      slot.powerupMat.color.setHex(col);
      slot.powerupMat.emissive.setHex(col);
    } else {
      slot.powerupMesh.visible = false;
    }
  };

  const syncWindow = (
    baseSegIndex: number,
    localZ: number,
    smashedSet: Set<number>,
    shardTakenMap: Map<string, boolean>,
    powerupTakenSet: Set<number>,
    time: number,
  ) => {
    // Keep track scrolling smoothly toward +Z as player runs forward toward -Z!
    trackRoot.position.z = localZ;

    for (let s = 0; s < WINDOW_SLOTS; s++) {
      // Slot 0 sits just behind player so the chasing Ogre runs on solid ground!
      const rel = s - 1;
      const segIdx = Math.max(0, baseSegIndex + rel);
      const slot = slots[s];
      slot.group.position.set(0, 0, -rel * SEGMENT_LENGTH);

      const bp = getChaseSegment(segIdx);
      const isSmashed = smashedSet.has(segIdx);
      const isPuTaken = powerupTakenSet.has(segIdx);
      bindSlotToSegment(slot, bp, isSmashed, shardTakenMap, isPuTaken);

      // Animate spinning shards, powerup & pulsing turn chevron
      for (let i = 0; i < slot.shards.length; i++) {
        if (slot.shards[i].visible) {
          slot.shards[i].rotation.y = time * 3.2 + i * 0.6;
        }
      }
      if (slot.powerupMesh.visible) {
        slot.powerupMesh.rotation.y = time * 2.8;
        slot.powerupMesh.position.y = 1.45 + Math.sin(time * 4.5) * 0.22;
      }
      if (slot.turnArrowMesh.visible) {
        slot.turnArrowMesh.scale.setScalar(0.92 + Math.sin(time * 9) * 0.14);
      }
      if (slot.crystalGate.visible) {
        for (let c = 0; c < slot.crystalGateShatter.length; c++) {
          const cry = slot.crystalGateShatter[c];
          cry.rotation.y = time * 2.1 + c;
        }
      }
    }
  };

  const getSlotForSegment = (segIndex: number): SegmentVisualSlot | null => {
    for (const s of slots) {
      if (s.boundIndex === segIndex) return s;
    }
    return null;
  };

  return {
    group,
    horizonMat,
    trackRoot,
    slots,
    ogre,
    trapBridge,
    ambientLight,
    applyBiomeVisuals,
    syncWindow,
    getSlotForSegment,
  };
}

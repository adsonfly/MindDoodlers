/**
 * Level 3 Scenes C, D & E — Sky Belfry Boss Arena & The Sleeping Giant (`src/game/level3/belfryWorld.ts`).
 *
 * Open-air sky observatory above the clouds:
 *  - Articulated 12+ part Clockwork Colossus ("The Sleeping Giant") with hinged chest doors,
 *    glowing Sapphire Heart Core, spinning crown gear halo, and articulated pendulum-hammer arms
 *  - 2 Interactive Gravity Anchor Pillars (overload & stagger the Giant)
 *  - 2 Orbital Gear Drones (Phase 2 & 3) + Expanding Jumpable Shockwave Ring + 6 Pooled Falling Clock-Weights
 *  - Grand Belfry Pedestal & Sky Restoration Beam for the Level 3 Finale
 */
import * as THREE from "three";
import { pbrBox, pbrCyl, pbrStd } from "../../engine/pbr_kit";
import { disposeObject3D, markNoInk, mergeStaticMeshesByMaterial } from "../../engine/style_core";
import {
  addDistantFloatingPillars,
  addPuffyCloudCluster,
  makePaintedMetalMat,
  texAshlarStone,
} from "../../engine/stylized_kit";
import type { BoxCollider } from "../types";
import { GIANT_ARENA_RADIUS, GIANT_CENTER_Z } from "./level3Logic";
import type { GiantBossState } from "./types";

export interface FallingClockWeight {
  active: boolean;
  x: number;
  y: number;
  z: number;
  age: number;
  mesh: THREE.Group;
  warnRing: THREE.Mesh;
}

export interface BelfryWorldBuild {
  root: THREE.Group;
  colliders: BoxCollider[];
  camBlockers: THREE.Object3D[];
  anchorPositions: [THREE.Vector3, THREE.Vector3];
  pedestalPos: THREE.Vector3;
  fallingWeights: FallingClockWeight[];
  spawnClockWeight: (x: number, z: number) => void;
  update: (
    timeSec: number,
    dt: number,
    opts: {
      boss: GiantBossState;
      bossRiseK: number; // 0..1 during awakening intro
      anchorReady: boolean;
      tetherBeamAge: number;
      finaleBeamK: number; // 0..1 during finale sky restoration
      pacified: boolean;
    },
  ) => void;
  dispose: () => void;
}

export function buildBelfryWorld(): BelfryWorldBuild {
  const root = new THREE.Group();
  const colliders: BoxCollider[] = [];
  const camBlockers: THREE.Object3D[] = [];

  const stoneTex = texAshlarStone("#505874", "#3c435c", "#1e2234", 97, [6, 6]);
  const floorMat = pbrStd("#ffffff", { map: stoneTex, roughness: 0.88 });
  const darkStoneMat = pbrStd("#343a52", { roughness: 0.9 });
  const armorMat = pbrStd("#24283b", { roughness: 0.62, metalness: 0.35 });
  const brassMat = makePaintedMetalMat("#e6ad42", 0.26);
  const ironMat = makePaintedMetalMat("#464f68", 0.4);
  const cyanMat = new THREE.MeshLambertMaterial({ color: "#7dd3fc", emissive: new THREE.Color("#0284c7"), emissiveIntensity: 1.85 });
  const crimsonMat = new THREE.MeshLambertMaterial({ color: "#fca5a5", emissive: new THREE.Color("#dc2626"), emissiveIntensity: 1.9 });
  const coreHeartMat = new THREE.MeshLambertMaterial({ color: "#bae6fd", emissive: new THREE.Color("#0ea5e9"), emissiveIntensity: 2.2 });
  const eyeMat = new THREE.MeshLambertMaterial({ color: "#fecaca", emissive: new THREE.Color("#ef4444"), emissiveIntensity: 2.3 });
  const wristCrystalMat = new THREE.MeshLambertMaterial({ color: "#fde047", emissive: new THREE.Color("#f59e0b"), emissiveIntensity: 1.8 });

  // ---- 1. Open-Air Circular Sky Belfry Platform (radius = 15.6m) ----
  const floorMesh = new THREE.Mesh(new THREE.CylinderGeometry(GIANT_ARENA_RADIUS + 1.1, GIANT_ARENA_RADIUS + 0.5, 1.4, 28), floorMat);
  floorMesh.position.y = -0.7;
  floorMesh.receiveShadow = true;
  root.add(floorMesh);

  // Monumental tapered spire column supporting the observatory above the clouds
  const spireBase = new THREE.Mesh(new THREE.CylinderGeometry(GIANT_ARENA_RADIUS - 0.8, 6.2, 18, 12), darkStoneMat);
  spireBase.position.y = -10.3;
  root.add(spireBase);

  // Concentric inlaid brass clock-dial rings on the observatory deck
  for (const r of [5.2, 10.6, GIANT_ARENA_RADIUS + 0.45]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.16, 7, 36), brassMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.04;
    root.add(ring);
  }

  // 8 Open-Sky Stone Bell-Tower Perimeter Columns (with wide gaps so horizon & clouds shine through!)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = Math.cos(a) * (GIANT_ARENA_RADIUS + 0.3);
    const pz = Math.sin(a) * (GIANT_ARENA_RADIUS + 0.3);
    pbrBox(root, 1.35, 0.6, 1.35, darkStoneMat, px, 0.3, pz, { radius: 0.05 });
    pbrCyl(root, 0.46, 0.54, 7.6, darkStoneMat, px, 4.2, pz, { seg: 8 });
    pbrCyl(root, 0.65, 0.65, 0.28, brassMat, px, 8.1, pz, { seg: 8 });
    // Glowing perimeter lantern brazier atop each column
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), crimsonMat);
    beacon.position.set(px, 8.6, pz);
    root.add(beacon);
    colliders.push({
      id: `belfry_col_${i}`,
      minX: px - 0.72,
      maxX: px + 0.72,
      minY: 0,
      maxY: 8.2,
      minZ: pz - 0.72,
      maxZ: pz + 0.72,
      kind: "wall",
    });
  }

  // Ground collider covering the observatory
  colliders.push({
    id: "belfry_floor",
    minX: -16.5,
    maxX: 16.5,
    minY: -2.0,
    maxY: 0.0,
    minZ: -16.5,
    maxZ: 16.5,
    kind: "ground",
  });

  // ---- 2. Two Interactive Gravity Anchor Pillars (West & East) ----
  const anchorPositions: [THREE.Vector3, THREE.Vector3] = [
    new THREE.Vector3(-10.2, 0, 2.2),
    new THREE.Vector3(10.2, 0, 2.2),
  ];
  const anchorMat = new THREE.MeshLambertMaterial({ color: "#7dd3fc", emissive: new THREE.Color("#0284c7"), emissiveIntensity: 1.8 });
  const anchorRings: THREE.Mesh[] = [];
  for (let i = 0; i < anchorPositions.length; i++) {
    const pos = anchorPositions[i];
    const ag = new THREE.Group();
    ag.position.copy(pos);
    pbrCyl(ag, 1.18, 1.35, 0.38, ironMat, 0, 0.19, 0, { seg: 10 });
    pbrCyl(ag, 0.48, 0.6, 1.55, brassMat, 0, 1.05, 0, { seg: 10 });
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), anchorMat);
    crystal.position.y = 2.25;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.08, 8, 22), anchorMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.08;
    markNoInk(halo);
    ag.add(crystal, halo);
    anchorRings.push(halo);
    root.add(ag);
    colliders.push({
      id: `belfry_anchor_${i}`,
      minX: pos.x - 0.85,
      maxX: pos.x + 0.85,
      minY: 0,
      maxY: 2.5,
      minZ: pos.z - 0.85,
      maxZ: pos.z + 0.85,
      kind: "wall",
    });
  }

  // Gravity Overload Tether Beam (hidden unless active!)
  const tetherBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 4.4, 10.5, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: "#38bdf8",
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  tetherBeam.position.set(0, 5.2, GIANT_CENTER_Z);
  tetherBeam.visible = false;
  markNoInk(tetherBeam);
  root.add(tetherBeam);

  // ---- 3. Grand Clock Pedestal (South Rim — Finale Core Socket, clear of combat spawn!) ----
  const pedestalPos = new THREE.Vector3(0, 0, 13.4);
  const pedGroup = new THREE.Group();
  pedGroup.position.copy(pedestalPos);
  pbrCyl(pedGroup, 1.6, 1.9, 0.42, darkStoneMat, 0, 0.21, 0, { seg: 12 });
  pbrCyl(pedGroup, 0.72, 0.9, 1.25, brassMat, 0, 0.95, 0, { seg: 10 });
  const pedRing = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.08, 8, 24), cyanMat);
  pedRing.rotation.x = Math.PI / 2;
  pedRing.position.y = 0.07;
  markNoInk(pedRing);
  const finaleBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 1.35, 36, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: "#fde047",
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  finaleBeam.position.y = 19.2;
  finaleBeam.visible = false;
  markNoInk(finaleBeam);
  pedGroup.add(pedRing, finaleBeam);
  root.add(pedGroup);
  colliders.push({
    id: "belfry_grand_pedestal",
    minX: pedestalPos.x - 1.55,
    maxX: pedestalPos.x + 1.55,
    minY: 0,
    maxY: 1.9,
    minZ: pedestalPos.z - 1.55,
    maxZ: pedestalPos.z + 1.55,
    kind: "wall",
  });

  // ---- 4. THE SLEEPING GIANT — Articulated 12+ Part Mechanical Colossus ----
  const giantRoot = new THREE.Group();
  giantRoot.position.set(0, 0, GIANT_CENTER_Z);

  // Heavy mechanical waist plinth + torso chassis
  pbrCyl(giantRoot, 2.35, 2.85, 1.5, ironMat, 0, 0.75, 0, { seg: 12 });
  const giantTorso = new THREE.Group();
  giantTorso.position.set(0, 1.5, 0);

  // Armored upper chest & dorsal clockwork spine
  pbrBox(giantTorso, 4.4, 3.8, 2.9, armorMat, 0, 2.0, 0, { radius: 0.16 });
  pbrBox(giantTorso, 4.8, 0.45, 3.2, brassMat, 0, 3.85, 0, { radius: 0.06 });
  pbrBox(giantTorso, 3.6, 0.4, 3.1, brassMat, 0, 0.35, 0, { radius: 0.06 });

  // Glowing Sapphire Heart Core recessed inside chest furnace
  const heartCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 1), coreHeartMat);
  heartCore.position.set(0, 2.05, 1.25);
  giantTorso.add(heartCore);

  // Hinged Chest Furnace Doors (swing wide open when staggered / exposed!)
  const chestDoorLPivot = new THREE.Group();
  chestDoorLPivot.position.set(-1.15, 2.05, 1.52);
  pbrBox(chestDoorLPivot, 1.12, 2.15, 0.24, brassMat, 0.56, 0, 0, { radius: 0.04 });
  const chestDoorRPivot = new THREE.Group();
  chestDoorRPivot.position.set(1.15, 2.05, 1.52);
  pbrBox(chestDoorRPivot, 1.12, 2.15, 0.24, brassMat, -0.56, 0, 0, { radius: 0.04 });
  giantTorso.add(chestDoorLPivot, chestDoorRPivot);

  // Towering Clockwork Head + Glowing Eyes + Spinning Crown Gear Halo
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 4.85, 0.15);
  pbrCyl(headGroup, 1.25, 1.4, 1.75, armorMat, 0, 0, 0, { seg: 10 });
  pbrCyl(headGroup, 1.38, 1.38, 0.22, brassMat, 0, 0.85, 0, { seg: 10 });
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.18), eyeMat);
  eyeL.position.set(-0.44, 0.15, 1.26);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.18), eyeMat);
  eyeR.position.set(0.44, 0.15, 1.26);
  const crownHalo = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.14, 7, 18), brassMat);
  crownHalo.position.set(0, 0.45, -0.65);
  headGroup.add(eyeL, eyeR, crownHalo);
  giantTorso.add(headGroup);

  // Articulated Left & Right Pendulum-Hammer Arms with Wrist Crystals
  const buildGiantArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 2.95, 3.35, 0.1);
    // Heavy shoulder pauldron
    pbrBox(pivot, 1.45, 1.35, 1.65, brassMat, side * 0.2, 0.1, 0, { radius: 0.1 });
    // Upper arm beam
    pbrBox(pivot, 0.88, 2.35, 0.92, ironMat, side * 0.35, -1.45, 0.1, { radius: 0.06 });
    // Massive Pendulum-Hammer Forearm
    pbrBox(pivot, 1.32, 2.55, 1.35, armorMat, side * 0.42, -3.55, 0.35, { radius: 0.1 });
    pbrBox(pivot, 1.48, 0.36, 1.48, brassMat, side * 0.42, -4.65, 0.35, { radius: 0.04 });
    // Glowing Weak-Point Wrist Crystal
    const wristCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), wristCrystalMat);
    wristCrystal.position.set(side * 0.42, -3.55, 1.15);
    pivot.add(wristCrystal);
    return pivot;
  };
  const armL = buildGiantArm(-1);
  const armR = buildGiantArm(1);
  giantTorso.add(armL, armR);
  giantRoot.add(giantTorso);
  root.add(giantRoot);

  // ---- 5. Expanding Shockwave Ring + Sweep Telegraph Arc ----
  const shockwaveMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.82, 1.0, 36),
    new THREE.MeshBasicMaterial({
      color: "#ef4444",
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  shockwaveMesh.rotation.x = -Math.PI / 2;
  shockwaveMesh.position.set(0, 0.09, GIANT_CENTER_Z);
  shockwaveMesh.visible = false;
  markNoInk(shockwaveMesh);
  root.add(shockwaveMesh);

  const sweepTelegraph = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 7.2, 24, 1, -0.95, 1.9),
    new THREE.MeshBasicMaterial({
      color: "#f97316",
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  sweepTelegraph.rotation.x = -Math.PI / 2;
  sweepTelegraph.position.set(0, 0.07, GIANT_CENTER_Z);
  sweepTelegraph.visible = false;
  markNoInk(sweepTelegraph);
  root.add(sweepTelegraph);

  // Slam impact telegraph ring matching exact 3.4m fist slam radius!
  const slamTelegraphMat = new THREE.MeshBasicMaterial({
    color: "#ef4444",
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const slamTelegraph = new THREE.Mesh(new THREE.RingGeometry(0.6, 3.4, 28), slamTelegraphMat);
  slamTelegraph.rotation.x = -Math.PI / 2;
  slamTelegraph.position.set(0, 0.075, GIANT_CENTER_Z + 6.2);
  slamTelegraph.visible = false;
  markNoInk(slamTelegraph);
  root.add(slamTelegraph);

  // ---- 6. Two Orbital Gear Drones (Phase 2 & 3) ----
  const droneMeshes: THREE.Group[] = [];
  const droneMat = new THREE.MeshLambertMaterial({ color: "#fb923c", emissive: new THREE.Color("#ea580c"), emissiveIntensity: 1.5 });
  for (let i = 0; i < 2; i++) {
    const dg = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.16, 7, 16), brassMat);
    ring.rotation.x = Math.PI / 2;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.44, 0), droneMat);
    dg.add(ring, core);
    dg.visible = false;
    root.add(dg);
    droneMeshes.push(dg);
  }

  // ---- 7. Pre-Allocated Falling Clock-Weights Pool (6 meshes, zero runtime GC!) ----
  const fallingWeights: FallingClockWeight[] = [];
  const weightWarnGeo = new THREE.RingGeometry(0.95, 1.45, 20);
  const weightWarnMat = new THREE.MeshBasicMaterial({
    color: "#ef4444",
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (let i = 0; i < 6; i++) {
    const wg = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 1.55, 10), ironMat);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.24, 10), brassMat);
    cap.position.y = 0.78;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.55, 10), crimsonMat);
    tip.rotation.x = Math.PI;
    tip.position.y = -1.0;
    wg.add(body, cap, tip);
    wg.visible = false;

    const warnRing = new THREE.Mesh(weightWarnGeo, weightWarnMat);
    warnRing.rotation.x = -Math.PI / 2;
    warnRing.position.y = 0.06;
    warnRing.visible = false;
    markNoInk(warnRing);

    root.add(wg, warnRing);
    fallingWeights.push({ active: false, x: 0, y: 14, z: 0, age: 0, mesh: wg, warnRing });
  }

  const spawnClockWeight = (x: number, z: number) => {
    const slot = fallingWeights.find((w) => !w.active) ?? fallingWeights[0];
    slot.active = true;
    slot.x = x;
    slot.z = z;
    slot.y = 13.5;
    slot.age = 0;
    slot.mesh.position.set(x, 13.5, z);
    slot.mesh.visible = true;
    slot.warnRing.position.set(x, 0.06, z);
    slot.warnRing.visible = true;
  };

  // Distant floating sky spires & clouds framing the high-altitude belfry
  addDistantFloatingPillars(root);
  const clouds = addPuffyCloudCluster(root, [
    [-28, 4, -36, 14],
    [28, 6, -38, 15],
    [0, 10, -56, 17],
    [-36, -2, 6, 12],
    [36, 0, 8, 13],
  ]);

  // Batch static arena architecture by material (~90 -> ~22 draw calls!)
  mergeStaticMeshesByMaterial(root, [
    ...anchorRings,
    tetherBeam,
    pedRing,
    finaleBeam,
    giantRoot,
    shockwaveMesh,
    sweepTelegraph,
    slamTelegraph,
    ...droneMeshes,
    ...fallingWeights.flatMap((w) => [w.mesh, w.warnRing]),
  ]);

  let lastPacified: boolean | null = null;
  let lastAnchorReady: boolean | null = null;

  const update: BelfryWorldBuild["update"] = (timeSec, dt, opts) => {
    const b = opts.boss;

    // Awakening rise animation (0..1)
    giantRoot.position.y = -7.5 * (1 - opts.bossRiseK);
    giantRoot.rotation.y = b.facingYaw;

    // Eye & lighting shift when defeated/pacified
    if (lastPacified !== opts.pacified) {
      lastPacified = opts.pacified;
      if (opts.pacified) {
        eyeMat.color.set("#bae6fd");
        eyeMat.emissive.set("#38bdf8");
        eyeMat.emissiveIntensity = 1.6;
        crimsonMat.color.set("#fde68a");
        crimsonMat.emissive.set("#f59e0b");
      } else {
        eyeMat.color.set("#fecaca");
        eyeMat.emissive.set("#ef4444");
        eyeMat.emissiveIntensity = 2.3;
        crimsonMat.color.set("#fca5a5");
        crimsonMat.emissive.set("#dc2626");
      }
    }

    // Chest furnace doors & glowing Sapphire Heart Core
    const openAngle = b.coreExposed * 1.45;
    chestDoorLPivot.rotation.y = -openAngle;
    chestDoorRPivot.rotation.y = openAngle;
    heartCore.rotation.y = timeSec * (2.2 + b.coreExposed * 3.5);
    coreHeartMat.emissiveIntensity =
      b.hitFlashTimer > 0 ? 4.2 : 1.5 + b.coreExposed * 1.8 + Math.sin(timeSec * 5.0) * 0.35;
    // Crisp white/cyan hit flash across Colossus armor chassis
    const gFlash = b.hitFlashTimer > 0 ? Math.min(1, b.hitFlashTimer * 6.0) : 0;
    armorMat.emissive.set(gFlash > 0 ? "#bae6fd" : "#000000");
    armorMat.emissiveIntensity = gFlash * 0.65;
    ironMat.emissive.set(gFlash > 0 ? "#e0f2fe" : "#000000");
    ironMat.emissiveIntensity = gFlash * 0.4;

    // Crown gear halo spin & head bow when staggered/pacified
    crownHalo.rotation.z = timeSec * (opts.pacified ? 0.35 : b.phase * 0.9);
    const targetHeadPitch = opts.pacified ? 0.38 : b.action === "staggered" ? 0.45 : Math.sin(timeSec * 2.2) * 0.05;
    headGroup.rotation.x += (targetHeadPitch - headGroup.rotation.x) * Math.min(1, dt * 6);

    // Articulated Pendulum-Hammer Arm poses per boss action
    let armLPitch = Math.sin(timeSec * 2.4) * 0.14;
    let armRPitch = -armLPitch;
    let armLRoll = 0.08;
    let armRRoll = -0.08;

    if (b.action === "windup_sweep") {
      armRPitch = -0.35;
      armRRoll = -1.15;
    } else if (b.action === "sweep") {
      const k = 1 - Math.max(0, b.actionTimer / 0.52);
      armRPitch = -0.55;
      armRRoll = -1.1 + k * 2.1;
    } else if (b.action === "windup_slam") {
      armLPitch = -2.1;
      armRPitch = -2.1;
    } else if (b.action === "slam" || b.action === "arm_exposed") {
      armLPitch = -0.95;
      armRPitch = -0.95;
    } else if (b.action === "windup_ring") {
      armLPitch = -1.65;
      armRPitch = -1.65;
      armLRoll = 0.42;
      armRRoll = -0.42;
    } else if (b.action === "staggered" || opts.pacified) {
      armLPitch = 0.25;
      armRPitch = 0.25;
      armLRoll = 0.32;
      armRRoll = -0.32;
    }

    const armLerp = Math.min(1, dt * 11);
    armL.rotation.x += (armLPitch - armL.rotation.x) * armLerp;
    armR.rotation.x += (armRPitch - armR.rotation.x) * armLerp;
    armL.rotation.z += (armLRoll - armL.rotation.z) * armLerp;
    armR.rotation.z += (armRRoll - armR.rotation.z) * armLerp;
    wristCrystalMat.emissiveIntensity = b.action === "arm_exposed" ? 2.6 + Math.sin(timeSec * 12) * 0.6 : 1.1;

    // Expanding Shockwave Ring visual
    if (b.shockwaveRadius > 0) {
      shockwaveMesh.visible = true;
      shockwaveMesh.scale.setScalar(b.shockwaveRadius);
      (shockwaveMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(
        0,
        0.88 * (1 - b.shockwaveRadius / (GIANT_ARENA_RADIUS + 3)),
      );
    } else {
      shockwaveMesh.visible = false;
    }

    // Sweep Telegraph Sector visual
    const showSweep = b.action === "windup_sweep" || b.action === "sweep";
    sweepTelegraph.visible = showSweep;
    if (showSweep) {
      sweepTelegraph.rotation.z = -b.sweepAngle + Math.PI / 2;
      (sweepTelegraph.material as THREE.MeshBasicMaterial).opacity =
        b.action === "sweep" ? 0.55 : 0.25 + Math.sin(timeSec * 18) * 0.14;
    }

    // Slam Impact Zone Telegraph visual (exact 3.4m radius at fist landing spot!)
    const showSlam = b.action === "windup_slam" || b.action === "slam";
    slamTelegraph.visible = showSlam;
    if (showSlam) {
      slamTelegraph.position.set(
        Math.sin(b.facingYaw) * 6.2,
        0.075,
        GIANT_CENTER_Z + Math.cos(b.facingYaw) * 6.2,
      );
      const pulse = b.action === "slam" ? 1.08 : 0.92 + Math.sin(timeSec * 22) * 0.08;
      slamTelegraph.scale.setScalar(pulse);
      slamTelegraphMat.color.set(b.action === "slam" ? "#fde047" : "#ef4444");
      slamTelegraphMat.opacity = b.action === "slam" ? 0.72 : 0.26 + Math.sin(timeSec * 20) * 0.16;
    }

    // Orbital Gear Drones
    for (let i = 0; i < droneMeshes.length; i++) {
      const dm = droneMeshes[i];
      const st = b.drones[i];
      dm.visible = Boolean(st?.active);
      if (st?.active) {
        dm.position.set(st.x, st.height + Math.sin(timeSec * 4.5 + i * 2) * 0.25, st.z);
        dm.rotation.y = timeSec * 4.2 * (i === 0 ? 1 : -1);
        const pulseScale = st.telegraphing ? 1.25 + Math.sin(timeSec * 24) * 0.15 : 1.0;
        dm.scale.setScalar(pulseScale);
      }
    }

    // Gravity Anchor Pillar visual state
    if (lastAnchorReady !== opts.anchorReady) {
      lastAnchorReady = opts.anchorReady;
      anchorMat.color.set(opts.anchorReady ? "#7dd3fc" : "#64748b");
      anchorMat.emissive.set(opts.anchorReady ? "#0284c7" : "#1e293b");
      anchorMat.emissiveIntensity = opts.anchorReady ? 1.9 : 0.35;
    }
    for (const r of anchorRings) {
      const sc = opts.anchorReady ? 1 + Math.sin(timeSec * 4.4) * 0.08 : 0.92;
      r.scale.set(sc, sc, 1);
    }

    // Gravity Overload Tether Beam
    const tetherActive = opts.tetherBeamAge >= 0 && opts.tetherBeamAge < 3.6;
    tetherBeam.visible = tetherActive;
    if (tetherActive) {
      const fade = opts.tetherBeamAge < 0.3 ? opts.tetherBeamAge / 0.3 : Math.max(0, 1 - (opts.tetherBeamAge - 2.8) / 0.8);
      (tetherBeam.material as THREE.MeshBasicMaterial).opacity = fade * 0.44;
      tetherBeam.rotation.y = timeSec * 3.8;
    }

    // Finale Sky Restoration Beam
    finaleBeam.visible = opts.finaleBeamK > 0.02;
    if (finaleBeam.visible) {
      finaleBeam.scale.set(0.6 + opts.finaleBeamK * 0.9, 1, 0.6 + opts.finaleBeamK * 0.9);
      (finaleBeam.material as THREE.MeshBasicMaterial).opacity = Math.min(0.82, opts.finaleBeamK * 0.88);
      finaleBeam.rotation.y = timeSec * 2.2;
    }

    // Falling Clock-Weights physics update
    for (const fw of fallingWeights) {
      if (!fw.active) continue;
      fw.age += dt;
      // 0.65s red ground warning telegraph before plunging down!
      if (fw.age < 0.65) {
        fw.y = 13.5;
        fw.warnRing.scale.setScalar(0.85 + Math.sin(fw.age * 22) * 0.18);
      } else {
        fw.y -= 24.0 * dt;
      }
      fw.mesh.position.set(fw.x, Math.max(0.6, fw.y), fw.z);
      fw.mesh.rotation.y += dt * 3.5;
      if (fw.y <= 0.65 && fw.age > 1.35) {
        fw.active = false;
        fw.mesh.visible = false;
        fw.warnRing.visible = false;
      }
    }

    for (let i = 0; i < clouds.length; i++) {
      clouds[i].position.x += Math.sin(timeSec * 0.06 + i) * 0.004;
    }
  };

  return {
    root,
    colliders,
    camBlockers,
    anchorPositions,
    pedestalPos,
    fallingWeights,
    spawnClockWeight,
    update,
    dispose: () => disposeObject3D(root),
  };
}

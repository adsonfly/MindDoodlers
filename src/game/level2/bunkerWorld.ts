import { painted, inlay } from "../chapterArt";
/**
 * Level 2, Scenes C, D & E — Underground Bunker, Burrow Guardian Boss & Industrial Elevator
 * (`src/game/level2/bunkerWorld.ts`).
 *
 * Features:
 *  - Reinforced 26m circular underground arena with stone masonry walls, rusted walkways, pipes & generators
 *  - 4 protective stone pillars with colliders (cover during Phase 2 falling stones)
 *  - Massive sealed mechanical Boss Gate (slides open during Boss Intro)
 *  - 2 interactive Gravity Devices (East & West) projecting cyan levitation beams into the central arena
 *  - Industrial Emergency Elevator with Core Power Socket & rising shaft
 *  - Multi-part stylized 3D Burrow Guardian creature (rock armor, glowing amber eyes, digging claws,
 *    mechanical plates, hinged weak-point core, burrow crack warning ring & falling boulder pool)
 */
import * as THREE from "three";
import { pbrBox, pbrBrass, pbrCyl, pbrStd } from "../../engine/pbr_kit";
import { disposeObject3D, markNoInk, mergeStaticMeshesByMaterial } from "../../engine/style_core";
import { makePaintedMetalMat, texAshlarStone } from "../../engine/stylized_kit";
import type { BoxCollider } from "../types";
import type { BossState } from "./combatLogic";

export interface FallingStone {
  active: boolean;
  x: number;
  z: number;
  y: number;
  age: number;
  mesh: THREE.Mesh;
  warnRing: THREE.Mesh;
}

export interface BunkerWorldBuild {
  root: THREE.Group;
  colliders: BoxCollider[];
  camBlockers: THREE.Object3D[];
  gravityDevicePositions: [THREE.Vector3, THREE.Vector3];
  elevatorSocketPos: THREE.Vector3;
  elevatorCabinPos: THREE.Vector3;
  droppedCorePos: THREE.Vector3;
  fallingStones: FallingStone[];
  spawnFallingStone: (x: number, z: number) => void;
  update: (
    timeSec: number,
    dt: number,
    opts: {
      alarmRed: boolean;
      bossGateOpen: boolean;
      bossVisible: boolean;
      boss: BossState;
      gravityBeamAge: number;
      coreDropped: boolean;
      elevatorPowered: boolean;
      elevatorLiftY: number;
      thiefTelegraph?: {
        x: number;
        z: number;
        yaw: number;
        action: string;
      } | null;
    },
  ) => void;
  dispose: () => void;
}

export function buildBunkerWorld(): BunkerWorldBuild {
  const root = new THREE.Group();
  const colliders: BoxCollider[] = [];
  const camBlockers: THREE.Object3D[] = [];

  const stoneDarkMat = pbrStd("#ffffff", {
    map: texAshlarStone("#505873", "#3e455c", "#1b1d2e", 211, [8, 3]),
    roughness: 0.88,
  });
  const floorStoneMat = pbrStd("#ffffff", {
    map: painted("clockwork", 3),
    roughness: 0.84,
  });
  const rustIronMat = makePaintedMetalMat("#5a4842", 0.48);
  const steelMat = makePaintedMetalMat("#475569", 0.35);
  const brassMat = makePaintedMetalMat("#dfa946", 0.28);
  const cyanGlowMat = new THREE.MeshLambertMaterial({
    color: "#38bdf8",
    emissive: "#22d3ee",
    emissiveIntensity: 1.65,
  });
  const alarmMat = new THREE.MeshLambertMaterial({
    color: "#f87171",
    emissive: "#ef4444",
    emissiveIntensity: 0.4,
  });

  // ---- 1. Circular Bunker Floor & Vaulted Industrial Walls ----
  const arenaRadius = 13.6;
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(arenaRadius + 1.2, arenaRadius + 1.4, 0.5, 32), floorStoneMat);
  floor.position.y = -0.25;
  floor.receiveShadow = true;
  root.add(floor);
  inlay(root, "sun", 24, 0, .014, 0, "#ffbf5f", .65);

  // Walkable floor collider
  colliders.push({
    id: "bunker_floor",
    minX: -14.5,
    maxX: 14.5,
    minY: -2,
    maxY: 0,
    minZ: -14.5,
    maxZ: 14.5,
    kind: "ground",
  });

  // Central combat arena glowing ring marking the Gravity Levitation Zone (radius 7.2m)
  const centerRing = new THREE.Mesh(new THREE.RingGeometry(6.85, 7.25, 36), new THREE.MeshBasicMaterial({
    color: "#38bdf8",
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
  }));
  centerRing.rotation.x = -Math.PI / 2;
  centerRing.position.y = 0.025;
  markNoInk(centerRing);
  root.add(centerRing);

  // Enclosed cylindrical stone vault wall (BackSide so never leaks sky!)
  const wallCyl = new THREE.Mesh(
    new THREE.CylinderGeometry(arenaRadius + 0.8, arenaRadius + 0.8, 12.5, 28, 1, true),
    pbrStd("#ffffff", { map: texAshlarStone("#464d68", "#353b54", "#181a2c", 227, [12, 3]), roughness: 0.9, side: THREE.BackSide }),
  );
  wallCyl.position.y = 6.0;
  root.add(wallCyl);

  // Vault ceiling cap
  const ceiling = new THREE.Mesh(
    new THREE.CircleGeometry(arenaRadius + 1.2, 24),
    pbrStd("#262b42", { roughness: 0.95, side: THREE.DoubleSide }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 12.2;
  root.add(ceiling);

  // Industrial vertical steel ribs & red alarm beacons around wall
  const ribCount = 12;
  for (let i = 0; i < ribCount; i++) {
    const a = (i / ribCount) * Math.PI * 2;
    const rx = Math.cos(a) * (arenaRadius + 0.1);
    const rz = Math.sin(a) * (arenaRadius + 0.1);
    pbrBox(root, 0.85, 11.8, 0.85, steelMat, rx, 5.9, rz, { ry: -a });
    // Emergency alarm light beacon
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.35, 0.35), alarmMat);
    lamp.position.set(Math.cos(a) * (arenaRadius - 0.35), 8.2, Math.sin(a) * (arenaRadius - 0.35));
    lamp.rotation.y = -a + Math.PI / 2;
    root.add(lamp);
  }

  // Continuous horizontal industrial conduits hugging the cylindrical vault wall
  for (const pipeY of [4.6, 5.4]) {
    const wallPipe = new THREE.Mesh(new THREE.TorusGeometry(arenaRadius - 0.18, 0.2, 8, 36), rustIronMat);
    wallPipe.rotation.x = Math.PI / 2;
    wallPipe.position.y = pipeY;
    root.add(wallPipe);
  }

  // Upper Rusted Metal Walkway Ring (raised to 7.2m so camera always sits clearly below it)
  const catwalk = new THREE.Mesh(new THREE.RingGeometry(arenaRadius - 1.5, arenaRadius + 0.5, 28), rustIronMat);
  catwalk.rotation.x = -Math.PI / 2;
  catwalk.position.y = 7.2;
  root.add(catwalk);

  // Mechanical Generators & Glowing Blue Energy Conduits flanking the North Wall
  for (const gx of [-8.2, 8.2]) {
    const gen = new THREE.Group();
    gen.position.set(gx, 0, -10.8);
    pbrBox(gen, 2.4, 2.2, 1.8, steelMat, 0, 1.1, 0, { radius: 0.08 });
    pbrCyl(gen, 0.45, 0.45, 3.6, cyanGlowMat, 0, 3.1, 0, { seg: 10 });
    pbrCyl(gen, 0.65, 0.65, 0.24, brassMat, 0, 2.4, 0, { seg: 10 });
    pbrCyl(gen, 0.65, 0.65, 0.24, brassMat, 0, 4.7, 0, { seg: 10 });
    root.add(gen);
    colliders.push({
      id: `bunker_gen_${gx < 0 ? "w" : "e"}`,
      minX: gx - 1.25,
      maxX: gx + 1.25,
      minY: 0,
      maxY: 4.9,
      minZ: -10.8 - 0.95,
      maxZ: -10.8 + 0.95,
      kind: "wall",
    });
  }

  // ---- 2. Four Protective Stone Pillars (Cover during Phase 2 Falling Stones) ----
  const pillarCoords: [number, number][] = [
    [-6.2, -5.8],
    [6.2, -5.8],
    [-6.2, 5.8],
    [6.2, 5.8],
  ];
  pillarCoords.forEach(([px, pz], idx) => {
    const pg = new THREE.Group();
    pg.position.set(px, 0, pz);
    pbrBox(pg, 1.85, 0.5, 1.85, stoneDarkMat, 0, 0.25, 0, { radius: 0.06 });
    const shaft = pbrCyl(pg, 0.68, 0.78, 11.4, stoneDarkMat, 0, 5.9, 0, { seg: 10 });
    pbrCyl(pg, 0.85, 0.85, 0.28, brassMat, 0, 2.6, 0, { seg: 10 });
    pbrCyl(pg, 0.85, 0.85, 0.28, brassMat, 0, 6.2, 0, { seg: 10 });
    root.add(pg);
    camBlockers.push(shaft);
    colliders.push({
      id: `bunker_pillar_${idx}`,
      minX: px - 0.92,
      maxX: px + 0.92,
      minY: 0,
      maxY: 11,
      minZ: pz - 0.92,
      maxZ: pz + 0.92,
      kind: "wall",
    });
  });

  // ---- 3. Massive Sealed Mechanical Boss Door (North Wall at Z = -13.1) ----
  const gateFrame = new THREE.Group();
  gateFrame.position.set(0, 0, -13.1);
  pbrBox(gateFrame, 1.4, 7.6, 1.6, steelMat, -3.7, 3.8, 0);
  pbrBox(gateFrame, 1.4, 7.6, 1.6, steelMat, 3.7, 3.8, 0);
  pbrBox(gateFrame, 8.8, 1.3, 1.8, brassMat, 0, 7.8, 0);
  // Dark recessed boss lair behind the gate
  pbrBox(gateFrame, 6.4, 7.2, 0.4, pbrStd("#0c0d1a", { roughness: 0.98 }), 0, 3.6, -1.2);
  const bossDoorL = pbrBox(gateFrame, 3.1, 7.0, 0.55, rustIronMat, -1.55, 3.5, 0, { radius: 0.04 });
  const bossDoorR = pbrBox(gateFrame, 3.1, 7.0, 0.55, rustIronMat, 1.55, 3.5, 0, { radius: 0.04 });
  root.add(gateFrame);

  // Solid Boss Gate frame jambs + toggleable closed center door collider
  const bossDoorCollider: BoxCollider = {
    id: "bunker_boss_door",
    minX: -3.2,
    maxX: 3.2,
    minY: 0,
    maxY: 7.4,
    minZ: -13.5,
    maxZ: -12.7,
    kind: "wall",
    active: true,
  };
  colliders.push(
    { id: "bunker_gate_jamb_l", minX: -4.4, maxX: -3.0, minY: 0, maxY: 7.8, minZ: -13.9, maxZ: -12.3, kind: "wall" },
    { id: "bunker_gate_jamb_r", minX: 3.0, maxX: 4.4, minY: 0, maxY: 7.8, minZ: -13.9, maxZ: -12.3, kind: "wall" },
    bossDoorCollider,
  );

  // ---- 4. Two Interactive Gravity Devices (West & East Pedestals) ----
  const gravityDevicePositions: [THREE.Vector3, THREE.Vector3] = [
    new THREE.Vector3(-9.2, 0, 0),
    new THREE.Vector3(9.2, 0, 0),
  ];
  const devRings: THREE.Mesh[] = [];
  gravityDevicePositions.forEach((pos, idx) => {
    const dev = new THREE.Group();
    dev.position.copy(pos);
    pbrCyl(dev, 1.15, 1.35, 0.35, steelMat, 0, 0.18, 0, { seg: 12 });
    pbrCyl(dev, 0.52, 0.64, 1.15, brassMat, 0, 0.85, 0, { seg: 10 });
    const coil = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), cyanGlowMat);
    coil.position.y = 1.85;
    const padRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.08, 8, 24),
      cyanGlowMat,
    );
    padRing.rotation.x = Math.PI / 2;
    padRing.position.y = 0.08;
    markNoInk(padRing);
    dev.add(coil, padRing);
    devRings.push(padRing);
    root.add(dev);
    colliders.push({
      id: `bunker_gravity_dev_${idx}`,
      minX: pos.x - 1.15,
      maxX: pos.x + 1.15,
      minY: 0,
      maxY: 2.3,
      minZ: pos.z - 1.15,
      maxZ: pos.z + 1.15,
      kind: "wall",
    });
  });

  // Gravity Levitation Vortex Beam at Arena Center (visible when Gravity Device activates!)
  const gravityBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 4.6, 8.0, 18, 1, true),
    new THREE.MeshBasicMaterial({
      color: "#38bdf8",
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  gravityBeam.position.y = 4.0;
  gravityBeam.visible = false;
  markNoInk(gravityBeam);
  root.add(gravityBeam);

  // ---- 5. Industrial Emergency Elevator & Core Power Socket (Southwest Alcove — keeps North-South combat camera 100% clear!) ----
  const elevatorCabinPos = new THREE.Vector3(-8.4, 0, 9.6);
  const elevatorSocketPos = new THREE.Vector3(-5.2, 0, 10.6);
  const elevCabin = new THREE.Group();
  elevCabin.position.copy(elevatorCabinPos);
  elevCabin.rotation.y = -0.68;
  pbrBox(elevCabin, 3.6, 0.25, 3.2, steelMat, 0, 0.12, 0);
  pbrBox(elevCabin, 0.28, 4.1, 3.2, rustIronMat, -1.72, 2.15, 0);
  pbrBox(elevCabin, 0.28, 4.1, 3.2, rustIronMat, 1.72, 2.15, 0);
  pbrBox(elevCabin, 3.6, 4.1, 0.28, rustIronMat, 0, 2.15, 1.52);
  pbrBox(elevCabin, 3.8, 0.3, 3.4, brassMat, 0, 4.25, 0);
  const elevDoorL = pbrBox(elevCabin, 1.62, 3.8, 0.16, steelMat, -0.82, 2.0, -1.5);
  const elevDoorR = pbrBox(elevCabin, 1.62, 3.8, 0.16, steelMat, 0.82, 2.0, -1.5);
  const elevLightMat = new THREE.MeshLambertMaterial({ color: "#fbbf24", emissive: "#f59e0b", emissiveIntensity: 0.35 });
  const elevLamp = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.22, 0.35), elevLightMat);
  elevLamp.position.set(0, 3.85, 0);
  elevCabin.add(elevLamp);
  root.add(elevCabin);

  // Core Power Socket Pedestal next to the Elevator
  const socketGroup = new THREE.Group();
  socketGroup.position.copy(elevatorSocketPos);
  pbrBox(socketGroup, 0.9, 1.45, 0.9, steelMat, 0, 0.72, 0, { radius: 0.05 });
  const socketRingMat = new THREE.MeshLambertMaterial({ color: "#f59e0b", emissive: "#d97706", emissiveIntensity: 0.6 });
  const socketOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), socketRingMat);
  socketOrb.position.y = 1.72;
  socketGroup.add(socketOrb);
  root.add(socketGroup);

  // Solid colliders for Power Socket Pedestal + Elevator Cabin outer walls (keeping front doorway open when powered!)
  colliders.push({
    id: "bunker_power_socket",
    minX: elevatorSocketPos.x - 0.52,
    maxX: elevatorSocketPos.x + 0.52,
    minY: 0,
    maxY: 2.0,
    minZ: elevatorSocketPos.z - 0.52,
    maxZ: elevatorSocketPos.z + 0.52,
    kind: "wall",
  });
  const elevWallColliders: BoxCollider[] = [
    { id: "bunker_elev_back", minX: elevatorCabinPos.x - 2.35, maxX: elevatorCabinPos.x + 0.4, minY: 0, maxY: 4.3, minZ: elevatorCabinPos.z + 0.85, maxZ: elevatorCabinPos.z + 2.45, kind: "wall" },
    { id: "bunker_elev_side_w", minX: elevatorCabinPos.x - 2.55, maxX: elevatorCabinPos.x - 1.55, minY: 0, maxY: 4.3, minZ: elevatorCabinPos.z - 1.55, maxZ: elevatorCabinPos.z + 1.85, kind: "wall" },
  ];
  colliders.push(...elevWallColliders);

  // ---- 6. Recoverable Gravity Stabilizer Core (drops after Boss Victory!) ----
  const droppedCorePos = new THREE.Vector3(0, 0, -1.5);
  const droppedCore = new THREE.Group();
  droppedCore.position.set(droppedCorePos.x, 1.25, droppedCorePos.z);
  droppedCore.visible = false;
  const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), cyanGlowMat);
  const coreHalo = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.06, 8, 20), brassMat);
  const coreBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 1.1, 7.0, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false }),
  );
  coreBeam.position.y = 2.6;
  markNoInk(coreBeam);
  droppedCore.add(coreGem, coreHalo, coreBeam);
  root.add(droppedCore);

  // ---- 7. Composite Multi-Part Stylized 3D Boss: THE BURROW GUARDIAN ----
  const bossGroup = new THREE.Group();
  bossGroup.visible = false;

  const rockArmorMat = pbrStd("#ffffff", { map: texAshlarStone("#585266", "#423d50", "#1c1824", 301, [2, 2]), roughness: 0.86 });
  const furBodyMat = pbrStd("#3e354a", { roughness: 0.9 });
  const clawMetalMat = makePaintedMetalMat("#cbd5e1", 0.26);
  const amberEyeMat = new THREE.MeshLambertMaterial({ color: "#fde047", emissive: "#f59e0b", emissiveIntensity: 2.0 });
  const weakCoreMat = new THREE.MeshLambertMaterial({ color: "#38bdf8", emissive: "#22d3ee", emissiveIntensity: 2.2 });

  // Primary Mole Torso & Rock Shell
  const bossTorso = new THREE.Mesh(new THREE.DodecahedronGeometry(1.75, 1), furBodyMat);
  bossTorso.scale.set(1.15, 0.98, 1.32);
  bossTorso.position.set(0, 1.75, 0);
  bossTorso.castShadow = true;
  bossGroup.add(bossTorso);

  // Rock-Armored Snout + Glowing Amber Eyes + Angry Brow Plates
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.65, 7), furBodyMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 1.55, 2.25);
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), pbrStd("#d97777", { roughness: 0.6 }));
  noseTip.position.set(0, 1.52, 3.05);
  bossGroup.add(snout, noseTip);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), amberEyeMat);
    eye.position.set(side * 0.68, 2.05, 1.85);
    pbrBox(bossGroup, 0.68, 0.22, 0.34, rockArmorMat, side * 0.68, 2.34, 1.85, { rz: -side * 0.26, radius: 0.04 });
    // Mechanical brass shoulder pauldrons
    pbrBox(bossGroup, 0.95, 0.85, 1.1, brassMat, side * 1.85, 2.25, 0.45, { rz: side * 0.22, radius: 0.1 });
    bossGroup.add(eye);
  }

  // Articulated Left & Right Heavy Digging Arms with 3 Giant Claws each
  const makeArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 1.95, 1.75, 0.75);
    pbrBox(arm, 0.88, 1.65, 0.92, rockArmorMat, 0, -0.65, 0.35, { rx: -0.35, radius: 0.1 });
    pbrBox(arm, 0.96, 0.55, 0.96, brassMat, 0, -1.25, 0.72, { radius: 0.06 });
    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.05, 6), clawMetalMat);
      claw.rotation.x = Math.PI * 0.65;
      claw.position.set(c * 0.28, -1.45, 1.25);
      arm.add(claw);
    }
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bossGroup.add(leftArm, rightArm);

  // Hinged Mechanical Back Armor Plates that open to reveal the pulsing Weak-Point Core!
  const armorPlateL = new THREE.Group();
  armorPlateL.position.set(-0.35, 3.05, -0.2);
  pbrBox(armorPlateL, 1.45, 0.42, 2.2, rockArmorMat, -0.65, 0, 0, { rz: 0.22, radius: 0.08 });
  pbrBox(armorPlateL, 1.5, 0.16, 0.35, brassMat, -0.65, 0.2, 0.6);

  const armorPlateR = new THREE.Group();
  armorPlateR.position.set(0.35, 3.05, -0.2);
  pbrBox(armorPlateR, 1.45, 0.42, 2.2, rockArmorMat, 0.65, 0, 0, { rz: -0.22, radius: 0.08 });
  pbrBox(armorPlateR, 1.5, 0.16, 0.35, brassMat, 0.65, 0.2, 0.6);

  const bossWeakCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 1), weakCoreMat);
  bossWeakCore.position.set(0, 2.95, -0.15);

  // 3 glowing Rock Armor Seals that shatter sequentially as HP drops & chain-smashes hit!
  const armorSeals: THREE.Mesh[] = [];
  const sealCoords: [number, number, number][] = [
    [-1.12, 3.25, 0.55],
    [0.0, 3.65, 0.25],
    [1.12, 3.25, 0.55],
  ];
  for (let i = 0; i < sealCoords.length; i++) {
    const [sx, sy, sz] = sealCoords[i];
    const sealMat = new THREE.MeshBasicMaterial({ color: "#38bdf8" });
    const seal = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), sealMat);
    seal.position.set(sx, sy, sz);
    markNoInk(seal);
    bossGroup.add(seal);
    armorSeals.push(seal);
  }

  bossGroup.add(armorPlateL, armorPlateR, bossWeakCore);
  root.add(bossGroup);

  // Ground Combat Attack Telegraphs (1-to-1 with real hitboxes!)
  const slamWarnMat = new THREE.MeshBasicMaterial({
    color: "#ef4444",
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const bossSlamRing = new THREE.Mesh(new THREE.RingGeometry(0.5, 4.1, 32), slamWarnMat);
  bossSlamRing.rotation.x = -Math.PI / 2;
  bossSlamRing.position.y = 0.055;
  bossSlamRing.visible = false;
  markNoInk(bossSlamRing);

  const bossSwipeMat = new THREE.MeshBasicMaterial({
    color: "#f97316",
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const bossSwipeArc = new THREE.Mesh(new THREE.RingGeometry(1.1, 3.4, 20, 1, -0.95, 1.9), bossSwipeMat);
  bossSwipeArc.rotation.x = -Math.PI / 2;
  bossSwipeArc.rotation.z = -Math.PI / 2;
  bossSwipeArc.position.y = 0.06;
  const bossSwipePivot = new THREE.Group();
  bossSwipePivot.add(bossSwipeArc);
  bossSwipePivot.visible = false;
  markNoInk(bossSwipePivot);

  const bossChargeMat = new THREE.MeshBasicMaterial({
    color: "#ef4444",
    transparent: true,
    opacity: 0.38,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const bossChargeLane = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 8.8), bossChargeMat);
  bossChargeLane.rotation.x = -Math.PI / 2;
  bossChargeLane.position.set(0, 0.055, 4.4);
  const bossChargePivot = new THREE.Group();
  bossChargePivot.add(bossChargeLane);
  bossChargePivot.visible = false;
  markNoInk(bossChargePivot);

  // Thief Combat Ground Telegraphs (lunge strip + spin ring + stagger dizzy halo)
  const thiefLungeMat = new THREE.MeshBasicMaterial({
    color: "#f43f5e",
    transparent: true,
    opacity: 0.46,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const thiefLungePlane = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 4.4), thiefLungeMat);
  thiefLungePlane.rotation.x = -Math.PI / 2;
  thiefLungePlane.position.set(0, 0.06, 2.2);
  const thiefLungePivot = new THREE.Group();
  thiefLungePivot.add(thiefLungePlane);
  thiefLungePivot.visible = false;
  markNoInk(thiefLungePivot);

  const thiefSpinMat = new THREE.MeshBasicMaterial({
    color: "#f43f5e",
    transparent: true,
    opacity: 0.38,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const thiefSpinRing = new THREE.Mesh(new THREE.RingGeometry(0.65, 2.25, 24), thiefSpinMat);
  thiefSpinRing.rotation.x = -Math.PI / 2;
  thiefSpinRing.position.y = 0.06;
  thiefSpinRing.visible = false;
  markNoInk(thiefSpinRing);

  const thiefStunGroup = new THREE.Group();
  thiefStunGroup.visible = false;
  const stunMat = new THREE.MeshBasicMaterial({ color: "#fde047" });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), stunMat);
    star.position.set(Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42);
    thiefStunGroup.add(star);
  }
  markNoInk(thiefStunGroup);

  root.add(bossSlamRing, bossSwipePivot, bossChargePivot, thiefLungePivot, thiefSpinRing, thiefStunGroup);

  // Phase 2 Burrow Ambush Ground Vibration & Crack Warning Ring!
  const burrowWarnGroup = new THREE.Group();
  burrowWarnGroup.visible = false;
  const burrowRingOuter = new THREE.Mesh(
    new THREE.RingGeometry(2.1, 2.85, 24),
    new THREE.MeshBasicMaterial({ color: "#f97316", transparent: true, opacity: 0.82, side: THREE.DoubleSide }),
  );
  burrowRingOuter.rotation.x = -Math.PI / 2;
  burrowRingOuter.position.y = 0.05;
  const dirtMound = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.8, 9), pbrStd("#6b4f35", { roughness: 0.95 }));
  dirtMound.position.y = 0.35;
  markNoInk(burrowRingOuter);
  burrowWarnGroup.add(burrowRingOuter, dirtMound);
  root.add(burrowWarnGroup);

  // ---- 8. Pre-Allocated Falling Ceiling Boulders Pool (Phase 2) ----
  const fallingStones: FallingStone[] = [];
  const stoneGeo = new THREE.DodecahedronGeometry(0.92, 0);
  const warnGeo = new THREE.RingGeometry(0.9, 1.32, 18);
  const warnMat = new THREE.MeshBasicMaterial({ color: "#ef4444", transparent: true, opacity: 0.78, side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const mesh = new THREE.Mesh(stoneGeo, rockArmorMat);
    mesh.visible = false;
    const warnRing = new THREE.Mesh(warnGeo, warnMat);
    warnRing.rotation.x = -Math.PI / 2;
    warnRing.position.y = 0.04;
    warnRing.visible = false;
    markNoInk(warnRing);
    root.add(mesh, warnRing);
    fallingStones.push({ active: false, x: 0, z: 0, y: 12, age: 0, mesh, warnRing });
  }

  const spawnFallingStone = (x: number, z: number) => {
    const slot = fallingStones.find((s) => !s.active) ?? fallingStones[0];
    slot.active = true;
    slot.x = x;
    slot.z = z;
    slot.y = 11.5;
    slot.age = 0;
    slot.mesh.position.set(x, 11.5, z);
    slot.mesh.visible = true;
    slot.warnRing.position.set(x, 0.04, z);
    slot.warnRing.visible = true;
  };

  // Batch static bunker pillars, wall ribs, alarm lamps, generators, conduits & gate frame by material
  mergeStaticMeshesByMaterial(root, [
    bossDoorL,
    bossDoorR,
    ...devRings,
    gravityBeam,
    elevCabin,
    socketOrb,
    droppedCore,
    bossGroup,
    bossSlamRing,
    bossSwipePivot,
    bossChargePivot,
    thiefLungePivot,
    thiefSpinRing,
    thiefStunGroup,
    burrowWarnGroup,
    ...fallingStones.flatMap((s) => [s.mesh, s.warnRing]),
  ]);

  // ---- Per-frame Bunker & Boss Animation ----
  let lastElevatorPowered: boolean | null = null;
  const update: BunkerWorldBuild["update"] = (timeSec, dt, opts) => {
    // Red emergency alarm pulse
    alarmMat.emissiveIntensity = opts.alarmRed ? 1.55 + Math.sin(timeSec * 6.5) * 0.65 : 0.25;

    // Boss Mechanical Gate sliding open & collider sync
    const gateTarget = opts.bossGateOpen ? 4.4 : 1.55;
    bossDoorL.position.x += (-gateTarget - bossDoorL.position.x) * Math.min(1, dt * 3.8);
    bossDoorR.position.x += (gateTarget - bossDoorR.position.x) * Math.min(1, dt * 3.8);
    bossDoorCollider.active = !opts.bossGateOpen;

    // Gravity device ring pulse + levitation vortex beam (hide mesh when inactive to skip alpha overdraw!)
    for (const r of devRings) {
      const s = 1 + Math.sin(timeSec * 4.2) * 0.06;
      r.scale.set(s, s, 1);
    }
    const beamActive = opts.gravityBeamAge >= 0 && opts.gravityBeamAge < 4.2;
    gravityBeam.visible = beamActive;
    if (beamActive) {
      const fade = opts.gravityBeamAge < 0.4 ? opts.gravityBeamAge / 0.4 : Math.max(0, 1 - (opts.gravityBeamAge - 3.4) / 0.8);
      (gravityBeam.material as THREE.MeshBasicMaterial).opacity = fade * 0.34;
      gravityBeam.rotation.y = timeSec * 3.2;
    }

    // Dropped Core animation
    droppedCore.visible = opts.coreDropped;
    if (opts.coreDropped) {
      droppedCore.rotation.y = timeSec * 2.1;
      droppedCore.position.y = 1.25 + Math.sin(timeSec * 3.5) * 0.14;
    }

    // Elevator activation & ascending lift (only mutate material colors when powered state transitions)
    if (lastElevatorPowered !== opts.elevatorPowered) {
      lastElevatorPowered = opts.elevatorPowered;
      elevLightMat.color.set(opts.elevatorPowered ? "#38bdf8" : "#fbbf24");
      elevLightMat.emissive.set(opts.elevatorPowered ? "#22d3ee" : "#d97706");
      elevLightMat.emissiveIntensity = opts.elevatorPowered ? 1.7 : 0.25;
      socketRingMat.color.set(opts.elevatorPowered ? "#38bdf8" : "#f59e0b");
      socketRingMat.emissive.set(opts.elevatorPowered ? "#22d3ee" : "#d97706");
      socketRingMat.emissiveIntensity = opts.elevatorPowered ? 1.9 : 0.65;
    }
    const doorSlide = opts.elevatorPowered && opts.elevatorLiftY < 0.2 ? 1.68 : 0.88;
    elevDoorL.position.x += (-doorSlide - elevDoorL.position.x) * Math.min(1, dt * 5);
    elevDoorR.position.x += (doorSlide - elevDoorR.position.x) * Math.min(1, dt * 5);
    elevCabin.position.y = opts.elevatorLiftY;

    // Burrow Guardian Pose & Animation
    bossGroup.visible = opts.bossVisible;
    const b = opts.boss;
    if (opts.bossVisible) {
      bossGroup.position.set(b.x, b.y, b.z);
      bossGroup.rotation.y = b.yaw;

      // Breathing & combat arm articulation
      const breathe = Math.sin(timeSec * 3.4) * 0.05;
      bossTorso.scale.set(1.15 + breathe, 0.98 - breathe, 1.32);

      let armLRot = Math.sin(timeSec * 3.2) * 0.14;
      let armRRot = -armLRot;
      if (b.action === "windup_slam") {
        armLRot = -1.65;
        armRRot = -1.65;
      } else if (b.action === "slam") {
        armLRot = 0.85;
        armRRot = 0.85;
      } else if (b.action === "windup_swipe") {
        armRRot = -1.35;
      } else if (b.action === "swipe") {
        armRRot = 0.95;
      } else if (b.action === "levitated") {
        armLRot = -0.8 + Math.sin(timeSec * 14) * 0.35;
        armRRot = -0.8 - Math.sin(timeSec * 14) * 0.35;
      } else if (b.action === "defeated") {
        bossGroup.rotation.x = 0.28;
        armLRot = 0.6;
        armRRot = 0.6;
      } else {
        bossGroup.rotation.x = 0;
      }
      leftArm.rotation.x = armLRot;
      rightArm.rotation.x = armRRot;

      // Back Armor Plates open cleanly when exposed / levitated!
      armorPlateL.rotation.z = b.armorOpen * 1.12;
      armorPlateR.rotation.z = -b.armorOpen * 1.12;
      bossWeakCore.rotation.y = timeSec * 3.6;
      weakCoreMat.emissiveIntensity = b.action === "defeated" ? 0.1 : 1.4 + b.armorOpen * 1.4;
      amberEyeMat.emissiveIntensity = b.action === "defeated" ? 0.08 : b.hitFlash > 0 ? 3.2 : 1.9;
      // 3 shatterable armor seals crack off cleanly as HP drops (100% -> 66% -> 33% -> 0%)
      const hpRatio = b.hp / Math.max(1, b.maxHp);
      for (let si = 0; si < armorSeals.length; si++) {
        const threshold = (si + 1) / 3.4;
        const alive = b.action !== "defeated" && hpRatio > si * 0.28;
        armorSeals[si].visible = alive;
        if (alive) {
          armorSeals[si].rotation.y = timeSec * 4.2 + si * 1.4;
          const pulse = 1 + Math.sin(timeSec * 8 + si) * 0.14;
          armorSeals[si].scale.setScalar(b.armorOpen > 0.3 ? pulse * 1.25 : pulse);
          (armorSeals[si].material as THREE.MeshBasicMaterial).color.set(
            b.hitFlash > 0 ? "#ffffff" : hpRatio < threshold ? "#fde047" : "#38bdf8",
          );
        }
      }
      // Crisp emissive hit-flash across Boss torso & rock shell
      const flashAmt = b.hitFlash > 0 ? Math.min(1, b.hitFlash * 4.2) : 0;
      furBodyMat.emissive.set(flashAmt > 0 ? "#e0f2fe" : "#000000");
      furBodyMat.emissiveIntensity = flashAmt * 0.65;
      rockArmorMat.emissive.set(flashAmt > 0 ? "#bae6fd" : "#000000");
      rockArmorMat.emissiveIntensity = flashAmt * 0.5;
    }

    // Ground attack telegraphs for Burrow Guardian (exact hitbox radii!)
    const showSlam = opts.bossVisible && (b.action === "windup_slam" || b.action === "slam");
    bossSlamRing.visible = showSlam;
    if (showSlam) {
      bossSlamRing.position.set(b.x, 0.055, b.z);
      const pulse = b.action === "slam" ? 1.06 : 0.92 + Math.sin(timeSec * 22) * 0.08;
      bossSlamRing.scale.setScalar(pulse);
      slamWarnMat.opacity = b.action === "slam" ? 0.72 : 0.25 + Math.sin(timeSec * 18) * 0.14;
      slamWarnMat.color.set(b.action === "slam" ? "#fde047" : "#ef4444");
    }

    const showSwipe = opts.bossVisible && (b.action === "windup_swipe" || b.action === "swipe");
    bossSwipePivot.visible = showSwipe;
    if (showSwipe) {
      bossSwipePivot.position.set(b.x, 0, b.z);
      bossSwipePivot.rotation.y = b.yaw;
      bossSwipeMat.opacity = b.action === "swipe" ? 0.72 : 0.28 + Math.sin(timeSec * 20) * 0.14;
    }

    const showCharge = opts.bossVisible && (b.action === "windup_charge" || b.action === "charge");
    bossChargePivot.visible = showCharge;
    if (showCharge) {
      bossChargePivot.position.set(b.x, 0, b.z);
      bossChargePivot.rotation.y = b.yaw;
      bossChargeMat.opacity = b.action === "charge" ? 0.45 : 0.22 + Math.sin(timeSec * 22) * 0.14;
    }

    // Thief ground combat telegraphs & stagger dizzy stars
    const tt = opts.thiefTelegraph;
    const showThiefLunge = Boolean(tt && (tt.action === "windup_lunge" || tt.action === "lunge"));
    thiefLungePivot.visible = showThiefLunge;
    if (showThiefLunge && tt) {
      thiefLungePivot.position.set(tt.x, 0, tt.z);
      thiefLungePivot.rotation.y = tt.yaw;
      thiefLungeMat.opacity = tt.action === "lunge" ? 0.65 : 0.28 + Math.sin(timeSec * 24) * 0.16;
    }
    const showThiefSpin = Boolean(tt && (tt.action === "windup_spin" || tt.action === "spin"));
    thiefSpinRing.visible = showThiefSpin;
    if (showThiefSpin && tt) {
      thiefSpinRing.position.set(tt.x, 0.06, tt.z);
      thiefSpinMat.opacity = tt.action === "spin" ? 0.62 : 0.26 + Math.sin(timeSec * 24) * 0.15;
    }
    const showThiefStun = Boolean(tt && tt.action === "staggered");
    thiefStunGroup.visible = showThiefStun;
    if (showThiefStun && tt) {
      thiefStunGroup.position.set(tt.x, 2.02, tt.z);
      thiefStunGroup.rotation.y = timeSec * 5.2;
    }

    // Burrow warning ring visibility during Phase 2 burrow_track
    const showBurrow = opts.bossVisible && (b.action === "burrow_track" || b.action === "burrow_emerge");
    burrowWarnGroup.visible = showBurrow;
    if (showBurrow) {
      burrowWarnGroup.position.set(b.burrowTargetX, 0, b.burrowTargetZ);
      const pulse = 1 + Math.sin(timeSec * 18) * 0.1;
      burrowRingOuter.scale.set(pulse, pulse, 1);
      dirtMound.rotation.y = timeSec * 8;
    }

    // Update falling ceiling stones
    for (const s of fallingStones) {
      if (!s.active) continue;
      s.age += dt;
      if (s.age > 0.65) {
        s.y -= dt * 19.5;
        s.mesh.position.y = Math.max(0.45, s.y);
        s.mesh.rotation.x += dt * 4;
      }
      if (s.age > 1.75) {
        s.active = false;
        s.mesh.visible = false;
        s.warnRing.visible = false;
      }
    }
  };

  const dispose = () => {
    disposeObject3D(root);
  };

  return {
    root,
    colliders,
    camBlockers,
    gravityDevicePositions,
    elevatorSocketPos,
    elevatorCabinPos,
    droppedCorePos,
    fallingStones,
    spawnFallingStone,
    update,
    dispose,
  };
}

import { painted, marketFlags, inlay } from "../chapterArt";
/**
 * Level 2, Scene A — Ground-Level Town (`src/game/level2/townWorld.ts`).
 *
 * Built on continuous natural terrain (zero floating islands), ringed by rolling hills & tree groves:
 *  - Ancient Tower Exit Arch (South spawn) -> Stone-Paved Main Road -> Town Fountain Plaza
 *  - Central Core Machine housing the glowing Gravity Stabilizer Core (theft focal point)
 *  - 10 distinctive half-timbered buildings/shops with signs, striped awnings, and shutters
 *  - Wooden market stalls, fallen market cart on the chase route, crates, barrels & iron chests
 *  - Abandoned Stone Well with cracked masonry & hinged hatch cover (Thief escape & Hole Entry)
 *  - Surface Emergency Elevator exit pavilion (connected to Scene E Elevator Escape!)
 *  - Distant Clock Tower landmark whose beacon turns ominous crimson red in the Ending Cinematic
 *  - 5 animated MindDoodlers townspeople reacting to the town & theft
 */
import * as THREE from "three";
import { makeCanvasTex, pbrBox, pbrBrass, pbrCyl, pbrStd } from "../../engine/pbr_kit";
import { disposeObject3D, markNoInk, mergeStaticMeshesByMaterial } from "../../engine/style_core";
import {
  addGlowHalo,
  addIronChest,
  addPuffyCloudCluster,
  addReferenceCottage,
  addStylizedGrassField,
  addStylizedTree,
  createStylizedPool,
  makePaintedMetalMat,
  texAshlarStone,
  texPaintedGrass,
  texPaintedPlanks,
  texStylizedWater,
} from "../../engine/stylized_kit";
import { VILLAGER_BAKER, VILLAGER_MERCHANT, WORKER_BUCKET, WORKER_PIPE, type Outfit } from "../../engine/toon";
import { GameDoodleActor, getActorNpcBudget } from "../character";
import type { BoxCollider } from "../types";

export interface TownWorldBuild {
  root: THREE.Group;
  colliders: BoxCollider[];
  camBlockers: THREE.Object3D[];
  coreMesh: THREE.Group;
  wellHatch: THREE.Group;
  elevatorDoors: [THREE.Mesh, THREE.Mesh];
  clockBeaconMat: THREE.MeshLambertMaterial;
  clockBeam: THREE.Mesh;
  wellPos: THREE.Vector3;
  coreMachinePos: THREE.Vector3;
  elevatorPos: THREE.Vector3;
  rooftopPerchPos: THREE.Vector3;
  chaseWaypoints: THREE.Vector3[];
  npcPositions: THREE.Vector3[];
  update: (
    timeSec: number,
    camPos: THREE.Vector3,
    opts: {
      corePresent: boolean;
      wellOpen: boolean;
      wellHatchSnap?: boolean;
      alarmRed: boolean;
      thiefFleeing: boolean;
      glassShatterAge?: number;
      showWellArrow?: boolean;
    },
  ) => void;
  dispose: () => void;
}

const VILLAGER_KID: Outfit = {
  jacket: "#3b82f6",
  sleeves: "#60a5fa",
  pants: "#3a455a",
  boots: "#483228",
  hat: "cap",
  cap: "#f59e0b",
  skin: "#fef9f6",
  build: "kid",
};

function makeShopSignTex(title: string, subtitle: string, accent = "#c94c38"): THREE.CanvasTexture {
  return makeCanvasTex(256, 96, (g, w, h) => {
    g.fillStyle = "#f4e6cc";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#3a2318";
    g.lineWidth = 8;
    g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = accent;
    g.fillRect(10, 10, w - 20, 10);
    g.fillStyle = "#241726";
    g.font = "900 28px sans-serif";
    g.textAlign = "center";
    g.fillText(title, w / 2, 52);
    g.fillStyle = "#5c4230";
    g.font = "700 16px sans-serif";
    g.fillText(subtitle, w / 2, 76);
  });
}

function makeClockFaceTex(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (g, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    g.fillStyle = "#f7eed8";
    g.beginPath();
    g.arc(cx, cy, 118, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#241726";
    g.lineWidth = 10;
    g.stroke();
    g.strokeStyle = "#4d3524";
    g.lineWidth = 5;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 84, cy + Math.sin(a) * 84);
      g.lineTo(cx + Math.cos(a) * 104, cy + Math.sin(a) * 104);
      g.stroke();
    }
    // Clock hands
    g.strokeStyle = "#241726";
    g.lineWidth = 9;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx - 20, cy - 58);
    g.moveTo(cx, cy);
    g.lineTo(cx + 68, cy - 16);
    g.stroke();
    g.fillStyle = "#c94c38";
    g.beginPath();
    g.arc(cx, cy, 10, 0, Math.PI * 2);
    g.fill();
  });
}

export function buildTownWorld(): TownWorldBuild {
  const root = new THREE.Group();
  const colliders: BoxCollider[] = [];
  const camBlockers: THREE.Object3D[] = [];
  const pool = createStylizedPool();

  const addBoxCol = (
    id: string,
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    kind: BoxCollider["kind"] = "wall",
  ) => {
    colliders.push({
      id,
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minY: cy - h / 2,
      maxY: cy + h / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      kind,
    });
  };

  // ---- 1. Continuous Natural Terrain (180x180m lush meadow + distant rolling hills — zero floating islands!) ----
  const grassTex = painted("meadow", 24);
  const groundMat = pbrStd("#ffffff", { map: grassTex, roughness: 0.92 });
  const groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(210, 210), groundMat);
  groundMesh.rotation.x = -Math.PI / 2;
  groundMesh.receiveShadow = true;
  root.add(groundMesh);

  // Continuous walkable ground collider across playable town (-56..56 X, -50..46 Z)
  colliders.push({
    id: "town_ground",
    minX: -58,
    maxX: 58,
    minY: -2,
    maxY: 0,
    minZ: -54,
    maxZ: 48,
    kind: "ground",
  });

  // Soft perimeter containment walls (invisible outer edge beyond fences/trees)
  addBoxCol("bound_s", 0, 3, 44, 114, 8, 2);
  addBoxCol("bound_n", 0, 3, -44, 114, 8, 2);
  addBoxCol("bound_w", -52, 3, 0, 2, 8, 92);
  addBoxCol("bound_e", 52, 3, 0, 2, 8, 92);

  // Rolling distant natural hills encircling the valley horizon
  const hillMat1 = pbrStd("#5a9b42", { roughness: 0.92 });
  const hillMat2 = pbrStd("#4e846a", { roughness: 0.94 });
  const hillSpecs: [number, number, number, number, boolean][] = [
    [-72, -62, 36, 15, false],
    [-28, -78, 42, 19, true],
    [26, -76, 40, 18, true],
    [74, -58, 34, 14, false],
    [-78, 6, 32, 13, false],
    [78, 4, 34, 14, false],
    [-68, 64, 36, 14, true],
    [68, 62, 36, 14, true],
    [0, 76, 44, 16, true],
  ];
  for (const [hx, hz, hr, hh, far] of hillSpecs) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(hr, 14, 10), far ? hillMat2 : hillMat1);
    hill.scale.set(1.25, hh / hr, 1.0);
    hill.position.set(hx, -hh * 0.28, hz);
    hill.receiveShadow = true;
    root.add(hill);
  }

  // ---- 2. Stone-Paved Main Roads & Central Plaza ----
  const roadTex = painted("limestone", 2, 16);
  const roadMat = pbrStd("#ffffff", { map: roadTex, roughness: 0.86 });
  const plazaTex = painted("limestone", 5);
  const plazaMat = pbrStd("#ffffff", { map: plazaTex, roughness: 0.86 });

  // Main North-South Avenue (Ancient Tower -> Central Square -> Clock Tower view)
  const mainRoad = pbrBox(root, 6.8, 0.08, 72, roadMat, 0, 0.01, -2, { radius: 0.02, cast: false });
  mainRoad.receiveShadow = true;
  // Central Plaza Circle (Y offset +0.025 to avoid Z-fighting)
  const plaza = pbrCyl(root, 12.2, 12.6, 0.1, plazaMat, 0, 0.025, 10, { seg: 28, cast: false });
  plaza.receiveShadow = true;
  // Chase Lane Road curving East & North from Central Plaza toward the Abandoned Well!
  pbrBox(root, 26, 0.08, 5.4, pbrStd("#ffffff", { map: texAshlarStone("#e3d6c1", "#d0c1aa", "#564c44", 91, [8, 2]), roughness: 0.86 }), 12, 0.015, 2, {
    ry: 0.36,
    cast: false,
  });
  pbrBox(root, 5.4, 0.08, 28, pbrStd("#ffffff", { map: texAshlarStone("#e3d6c1", "#d0c1aa", "#564c44", 93, [2, 8]), roughness: 0.86 }), 23.5, 0.015, -13, {
    ry: 0.05,
    cast: false,
  });

  // ---- 3. Ancient Tower Entrance Arch (South Spawn Landmark at Z = 36) ----
  const towerStoneMat = pbrStd("#ffffff", { map: texAshlarStone("#dcd3c4", "#c5bbaa", "#4a433d", 32, [2, 4]), roughness: 0.82 });
  const brassMat = makePaintedMetalMat("#dfa946", 0.3);
  const archGroup = new THREE.Group();
  archGroup.position.set(0, 0, 36.5);
  const tPillarL = pbrBox(archGroup, 2.4, 8.2, 2.6, towerStoneMat, -3.4, 4.1, 0, { radius: 0.08 });
  const tPillarR = pbrBox(archGroup, 2.4, 8.2, 2.6, towerStoneMat, 3.4, 4.1, 0, { radius: 0.08 });
  pbrBox(archGroup, 9.8, 1.8, 3.0, towerStoneMat, 0, 8.6, 0, { radius: 0.1 });
  pbrBox(archGroup, 5.2, 6.8, 0.8, pbrStd("#1d263e", { roughness: 0.9 }), 0, 3.5, 0.6);
  const runeGlowMat = new THREE.MeshLambertMaterial({
    color: "#38bdf8",
    emissive: "#38bdf8",
    emissiveIntensity: 1.5,
  });
  pbrBox(archGroup, 4.2, 0.24, 0.2, runeGlowMat, 0, 7.2, -1.52);
  pbrCyl(archGroup, 0.45, 0.85, 2.6, brassMat, 0, 10.6, 0, { seg: 8 });
  root.add(archGroup);
  camBlockers.push(tPillarL, tPillarR);
  addBoxCol("tower_arch_l", -3.4, 4, 36.5, 2.6, 8, 2.8);
  addBoxCol("tower_arch_r", 3.4, 4, 36.5, 2.6, 8, 2.8);
  addBoxCol("tower_arch_back", 0, 4, 37.6, 8.8, 8, 1.4);

  // ---- 4. Town Fountain (Center Plaza at (0, 0, 8.2)) ----
  const waterTex = texStylizedWater("#30a4e0", "#1c7eb8", [2, 2]);
  const waterMat = new THREE.MeshLambertMaterial({ map: waterTex });
  const fountain = new THREE.Group();
  fountain.position.set(0, 0, 8.2);
  pbrCyl(fountain, 2.65, 2.85, 0.65, towerStoneMat, 0, 0.32, 0, { seg: 16 });
  const poolDisc = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.08, 16), waterMat);
  poolDisc.position.y = 0.58;
  markNoInk(poolDisc);
  fountain.add(poolDisc);
  pbrCyl(fountain, 0.42, 0.62, 1.65, towerStoneMat, 0, 1.05, 0, { seg: 10 });
  pbrCyl(fountain, 1.1, 0.52, 0.28, towerStoneMat, 0, 1.85, 0, { seg: 12 });
  pbrCyl(fountain, 0.18, 0.24, 0.72, brassMat, 0, 2.3, 0, { seg: 8 });
  const fountainSpout = new THREE.Mesh(
    new THREE.ConeGeometry(0.45, 1.1, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: "#9ee8ff", transparent: true, opacity: 0.68, side: THREE.DoubleSide }),
  );
  fountainSpout.position.y = 2.18;
  markNoInk(fountainSpout);
  fountain.add(fountainSpout);
  root.add(fountain);
  addBoxCol("town_fountain", 0, 1.2, 8.2, 5.2, 2.6, 5.2);

  // ---- 5. Central Public Machine housing the Gravity Stabilizer Core (0, 0, 18.5) ----
  // Proportioned to MindDoodlers character reach height (gem sits at y = 1.38 right at hand/eye level!)
  const coreMachinePos = new THREE.Vector3(0, 0, 18.5);
  const ironMat = makePaintedMetalMat("#465266", 0.38);
  const machine = new THREE.Group();
  machine.position.copy(coreMachinePos);
  pbrCyl(machine, 1.45, 1.65, 0.26, towerStoneMat, 0, 0.13, 0, { seg: 14 });
  pbrBox(machine, 1.18, 0.66, 1.18, ironMat, 0, 0.58, 0, { radius: 0.06 });
  // Brass protective housing ribs around the core chamber (y = 0.91 .. 1.88)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    pbrBox(machine, 0.1, 0.98, 0.1, brassMat, Math.cos(a) * 0.54, 1.4, Math.sin(a) * 0.54, { radius: 0.02 });
  }
  pbrCyl(machine, 0.74, 0.82, 0.18, brassMat, 0, 1.94, 0, { seg: 10 });
  const glassCyl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.56, 0.94, 14, 1, true),
    new THREE.MeshBasicMaterial({ color: "#a5f3fc", transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }),
  );
  glassCyl.position.y = 1.38;
  markNoInk(glassCyl);
  machine.add(glassCyl);

  // Shatter glass shards & cyan burst sparks when the Thief rips open the Core housing!
  const shatterShards: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; rx: number; rz: number }[] = [];
  const shardMat = new THREE.MeshBasicMaterial({ color: "#bae6fd", transparent: true, opacity: 0.92, side: THREE.DoubleSide });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.25;
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 + (i % 3) * 0.03, 0), shardMat);
    shard.visible = false;
    markNoInk(shard);
    machine.add(shard);
    shatterShards.push({
      mesh: shard,
      vx: Math.cos(a) * (2.6 + (i % 3) * 0.8),
      vy: 1.8 + (i % 4) * 0.7,
      vz: Math.sin(a) * (2.6 + (i % 3) * 0.8),
      rx: 6 + i,
      rz: 5 + i * 0.7,
    });
  }

  // The Glowing Gravity Stabilizer Core inside the housing! (Extra-clear faceted gem silhouette at y = 1.38)
  const coreMesh = new THREE.Group();
  coreMesh.position.set(0, 1.38, 0);
  const coreCrystalMat = new THREE.MeshLambertMaterial({
    color: "#38bdf8",
    emissive: "#22d3ee",
    emissiveIntensity: 2.1,
  });
  const coreCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), coreCrystalMat);
  coreCrystal.scale.set(0.88, 1.24, 0.88);
  const coreInner = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.19, 0),
    new THREE.MeshBasicMaterial({ color: "#ffffff" }),
  );
  const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.05, 8, 22), brassMat);
  coreMesh.add(coreCrystal, coreInner, coreRing);
  machine.add(coreMesh);
  root.add(machine);
  addBoxCol("core_machine", coreMachinePos.x, 1.0, coreMachinePos.z, 2.0, 2.2, 2.0);

  // ---- 6. 10 Distinctive Town Buildings (Half-Timbered Cottages & Shops) ----
  const winMat = new THREE.MeshLambertMaterial({
    color: "#fde68a",
    emissive: "#f59e0b",
    emissiveIntensity: 0.32,
  });
  const woodTrimMat = pbrStd("#6a3f22", { roughness: 0.82 });
  const buildingSpecs: {
    x: number;
    z: number;
    ry: number;
    roof: "terracotta" | "slate";
    awning: string;
    sign?: [string, string];
  }[] = [
    { x: -10.5, z: 24.5, ry: Math.PI * 0.48, roof: "terracotta", awning: "#d94f3d", sign: ["BAKERY", "FRESH LOAVES"] },
    { x: 10.5, z: 23.0, ry: -Math.PI * 0.48, roof: "slate", awning: "#2563eb", sign: ["CLOCKWORK", "REPAIRS"] },
    { x: -14.5, z: 14.5, ry: Math.PI * 0.36, roof: "slate", awning: "#16a34a", sign: ["HERBALIST", "TONICS"] },
    { x: 12.0, z: 14.2, ry: -Math.PI * 0.42, roof: "terracotta", awning: "#ea580c", sign: ["MARKET", "GOODS"] },
    { x: -13.5, z: -2.0, ry: Math.PI * 0.45, roof: "terracotta", awning: "#b91c1c" },
    { x: -11.0, z: -16.0, ry: Math.PI * 0.42, roof: "slate", awning: "#0284c7" },
    { x: 11.5, z: -13.5, ry: -Math.PI * 0.52, roof: "terracotta", awning: "#d97706", sign: ["SMITHY", "IRON & BRASS"] },
    { x: 31.5, z: -4.0, ry: -Math.PI * 0.55, roof: "slate", awning: "#4f46e5" },
    { x: 32.0, z: -16.5, ry: -Math.PI * 0.52, roof: "terracotta", awning: "#dc2626" },
    { x: 16.5, z: -28.0, ry: 0.15, roof: "slate", awning: "#0d9488" },
  ];
  buildingSpecs.forEach((b, idx) => {
    const cot = addReferenceCottage(root, b.x, 0, b.z, b.ry, {
      roofColor: b.roof,
      awningColor: b.awning,
      winMat,
      woodMat: woodTrimMat,
      pool,
    });
    cot.scale.setScalar(1.38);
    camBlockers.push(cot);
    addBoxCol(`town_house_${idx}`, b.x, 2.5, b.z, 5.2, 5.4, 4.8);

    if (b.sign) {
      const signMat = pbrStd("#ffffff", { map: makeShopSignTex(b.sign[0], b.sign[1], b.awning), roughness: 0.7 });
      const signPost = new THREE.Group();
      signPost.position.set(b.x, 0, b.z);
      signPost.rotation.y = b.ry;
      pbrBox(signPost, 1.9, 0.72, 0.12, signMat, 0, 3.1, 2.35, { radius: 0.02 });
      root.add(signPost);
    }
  });

  // Thief's rooftop perch is on Building #4 at (12.0, 0, 14.2) — right beside the Core Machine!
  const rooftopPerchPos = new THREE.Vector3(10.2, 5.1, 15.2);

  // ---- 7. Wooden Market Stalls, Fallen Market Cart (Chase Obstacle!), Barrels, Crates & Chests ----
  const plankMat = pbrStd("#ffffff", { map: texPaintedPlanks("#c9884a", "#b47439", "#2a1912", 42, [2, 2]), roughness: 0.8 });
  const crateRedMat = pbrStd("#ef4444", { roughness: 0.72 });
  const crateAmberMat = pbrStd("#f59e0b", { roughness: 0.72 });
  const crateLimeMat = pbrStd("#84cc16", { roughness: 0.72 });
  const addMarketStall = (x: number, z: number, ry: number, stripeHex: string) => {
    const st = new THREE.Group();
    st.position.set(x, 0, z);
    st.rotation.y = ry;
    pbrBox(st, 2.8, 0.95, 1.25, plankMat, 0, 0.48, 0, { radius: 0.03 });
    for (const px of [-1.25, 1.25]) {
      pbrBox(st, 0.14, 2.35, 0.14, woodTrimMat, px, 1.18, -0.52);
      pbrBox(st, 0.14, 2.15, 0.14, woodTrimMat, px, 1.08, 0.52);
    }
    let canopyMat = pool.awningMats.get(`stall_${stripeHex}`);
    if (!canopyMat) {
      const canopyTex = makeCanvasTex(256, 128, (g, w, h) => {
        for (let i = 0; i < 8; i++) {
          g.fillStyle = i % 2 === 0 ? stripeHex : "#fff8eb";
          g.fillRect((i * w) / 8, 0, w / 8 + 1, h);
        }
      });
      canopyMat = pbrStd("#ffffff", { map: canopyTex, roughness: 0.85 });
      pool.awningMats.set(`stall_${stripeHex}`, canopyMat);
    }
    pbrBox(st, 3.1, 0.12, 1.65, canopyMat, 0, 2.28, 0, { rx: 0.18, radius: 0.02 });
    // Colorful produce crates on counter
    pbrBox(st, 0.65, 0.34, 0.55, crateRedMat, -0.7, 1.12, 0.1, { radius: 0.06 });
    pbrBox(st, 0.65, 0.34, 0.55, crateAmberMat, 0.05, 1.12, 0.05, { radius: 0.06 });
    pbrBox(st, 0.65, 0.34, 0.55, crateLimeMat, 0.8, 1.12, 0.1, { radius: 0.06 });
    root.add(st);
    addBoxCol(`stall_${x}_${z}`, x, 1.1, z, 2.6, 2.4, 1.4);
  };
  addMarketStall(-7.8, 15.5, 0.55, "#dc2626");
  addMarketStall(8.2, 6.2, -0.7, "#0284c7");
  addMarketStall(17.5, 3.2, -0.35, "#16a34a");
  addMarketStall(17.2, -10.0, 1.35, "#d97706");

  // Fallen Market Cart on the Town Chase Lane (Jumpable obstacle at (21.5, 0, -5.0)!)
  const fallenCart = new THREE.Group();
  fallenCart.position.set(22.8, 0, -5.5);
  fallenCart.rotation.y = 0.08;
  pbrBox(fallenCart, 2.8, 0.75, 1.15, plankMat, 0, 0.42, 0, { rz: 0.16, radius: 0.04 });
  pbrCyl(fallenCart, 0.48, 0.48, 0.12, woodTrimMat, -1.25, 0.48, 0.62, { rx: Math.PI / 2, seg: 12 });
  pbrCyl(fallenCart, 0.48, 0.48, 0.12, woodTrimMat, 1.25, 0.48, -0.62, { rx: Math.PI / 2, seg: 12 });
  // Spilled fruit crates beside the cart
  pbrBox(fallenCart, 0.58, 0.45, 0.58, plankMat, -1.8, 0.24, 0.45, { ry: 0.4, radius: 0.03 });
  root.add(fallenCart);
  // Jumpable low collider (maxY = 0.82 so player easily clears with jump!)
  addBoxCol("fallen_cart", 22.8, 0.41, -5.5, 2.9, 0.82, 1.2, "crate");

  // Decorative iron chests & barrels around shops (all solid obstacles!)
  const chestSpots: [number, number, number][] = [
    [-7.2, 21.8, 0.45],
    [7.6, 20.6, -0.5],
    [27.0, -10.5, -1.2],
  ];
  chestSpots.forEach(([cx, cz, ry], idx) => {
    addIronChest(root, cx, 0, cz, ry, 0.95, pool);
    addBoxCol(`town_chest_${idx}`, cx, 0.5, cz, 1.05, 1.0, 0.8);
  });
  const barrelSpots: [number, number][] = [
    [-6.6, 18.2],
    [6.8, 17.5],
    [14.2, 1.8],
    [27.2, -14.8],
    [-9.2, 4.0],
  ];
  barrelSpots.forEach(([bx, bz], idx) => {
    pbrCyl(root, 0.36, 0.32, 0.88, plankMat, bx, 0.44, bz, { seg: 10 });
    pbrCyl(root, 0.38, 0.38, 0.08, ironMat, bx, 0.24, bz, { seg: 10 });
    pbrCyl(root, 0.38, 0.38, 0.08, ironMat, bx, 0.68, bz, { seg: 10 });
    addBoxCol(`town_barrel_${idx}`, bx, 0.44, bz, 0.8, 0.92, 0.8);
  });

  // ---- 8. Abandoned Stone Well / Underground Entrance at (24.0, 0, -23.5) ----
  const wellPos = new THREE.Vector3(24.0, 0, -23.5);
  const wellGroup = new THREE.Group();
  wellGroup.position.copy(wellPos);
  // Wide cracked stone apron surrounding the well
  const crackedStoneMat = pbrStd("#ffffff", { map: texAshlarStone("#b8afa2", "#9e9487", "#362f2b", 123, [3, 3]), roughness: 0.9 });
  pbrCyl(wellGroup, 4.1, 4.4, 0.14, crackedStoneMat, 0, 0.07, 0, { seg: 16, cast: false });

  // Deep abyss dark opening + concentric glowing depth vortex rings so the open hole is unmistakably readable!
  const holePit = new THREE.Mesh(
    new THREE.CircleGeometry(1.92, 24),
    new THREE.MeshBasicMaterial({ color: "#05040d" }),
  );
  holePit.rotation.x = -Math.PI / 2;
  holePit.position.y = 0.22;
  markNoInk(holePit);
  wellGroup.add(holePit);

  const wellDepthRings: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const r = 1.65 - i * 0.45;
    const dr = new THREE.Mesh(
      new THREE.RingGeometry(r - 0.08, r, 24),
      new THREE.MeshBasicMaterial({
        color: i === 0 ? "#38bdf8" : i === 1 ? "#0284c7" : "#1d4ed8",
        transparent: true,
        opacity: 0.72 - i * 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    dr.rotation.x = -Math.PI / 2;
    dr.position.y = 0.24 + i * 0.005;
    markNoInk(dr);
    wellGroup.add(dr);
    wellDepthRings.push(dr);
  }

  // Thick circular stone well curb wall (lower gap on South-front for clean jump-in silhouette)
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    // South entry side (sin(a) > 0.7) is slightly broken down so players clearly see into the hole
    const isFrontGap = Math.sin(a) > 0.72;
    const segH = isFrontGap ? 0.42 : 0.92 + (i % 2) * 0.14;
    pbrBox(wellGroup, 1.38, segH, 0.48, crackedStoneMat, Math.cos(a) * 2.08, segH / 2 + 0.12, Math.sin(a) * 2.08, {
      ry: -a + Math.PI / 2,
      radius: 0.06,
    });
  }

  // Iconic rustic wooden well crossbar posts on East & West rims (never blocks South approach view!)
  pbrBox(wellGroup, 0.24, 2.8, 0.24, woodTrimMat, -2.18, 1.5, -0.35, { radius: 0.03 });
  pbrBox(wellGroup, 0.24, 2.8, 0.24, woodTrimMat, 2.18, 1.5, -0.35, { radius: 0.03 });
  pbrCyl(wellGroup, 0.14, 0.14, 4.65, woodTrimMat, 0, 2.85, -0.35, { rz: Math.PI / 2, seg: 10 });

  // Glowing cyan beacon ring around outer stone curb
  const wellGuideRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.55, 0.1, 8, 32),
    new THREE.MeshLambertMaterial({ color: "#38bdf8", emissive: "#38bdf8", emissiveIntensity: 1.65 }),
  );
  wellGuideRing.rotation.x = Math.PI / 2;
  wellGuideRing.position.y = 0.24;
  markNoInk(wellGuideRing);
  wellGroup.add(wellGuideRing);

  // Floating Pulsing Downward 3D Arrow Beacon above the open well mouth (crystal-clear jump target!)
  const wellDownArrow = new THREE.Group();
  wellDownArrow.position.set(0, 2.25, 0);
  const wellArrowMat = new THREE.MeshLambertMaterial({
    color: "#e0f2fe",
    emissive: "#38bdf8",
    emissiveIntensity: 1.9,
  });
  const waCone = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.72, 4), wellArrowMat);
  waCone.rotation.x = Math.PI;
  waCone.position.y = -0.36;
  const waStem = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.65, 0.24), wellArrowMat);
  waStem.position.y = 0.28;
  wellDownArrow.add(waCone, waStem);
  wellDownArrow.visible = false;
  markNoInk(wellDownArrow);
  wellGroup.add(wellDownArrow);

  // Hinged Concealed Iron-Timber Hatch Cover (flips wide open when Thief arrives!)
  const wellHatch = new THREE.Group();
  wellHatch.position.set(0, 1.02, -1.95);
  pbrBox(wellHatch, 3.85, 0.16, 3.85, plankMat, 0, 0, 1.95, { radius: 0.04 });
  pbrBox(wellHatch, 3.92, 0.18, 0.26, ironMat, 0, 0.02, 1.0);
  pbrBox(wellHatch, 3.92, 0.18, 0.26, ironMat, 0, 0.02, 2.9);
  wellGroup.add(wellHatch);
  root.add(wellGroup);

  // ---- 9. Surface Emergency Elevator Pavilion at (-10.5, 0, 4.5) (Scene E Return Point!) ----
  const elevatorPos = new THREE.Vector3(-10.5, 0, 4.5);
  const elevGroup = new THREE.Group();
  elevGroup.position.copy(elevatorPos);
  elevGroup.rotation.y = Math.PI * 0.42;
  pbrBox(elevGroup, 3.7, 0.32, 3.7, towerStoneMat, 0, 0.16, 0, { radius: 0.05 });
  // Four stylized corner stone-and-iron columns + brass canopy roof
  for (const [cx, cz] of [
    [-1.48, -1.48],
    [1.48, -1.48],
    [-1.48, 1.48],
    [1.48, 1.48],
  ]) {
    pbrBox(elevGroup, 0.42, 3.6, 0.42, towerStoneMat, cx, 1.95, cz, { radius: 0.04 });
  }
  pbrBox(elevGroup, 3.1, 3.4, 0.22, towerStoneMat, 0, 1.85, -1.48, { radius: 0.03 });
  pbrBox(elevGroup, 3.9, 0.35, 3.9, brassMat, 0, 3.85, 0, { radius: 0.06 });
  const pavCap = new THREE.Mesh(new THREE.ConeGeometry(2.45, 1.45, 4), pbrStd("#3b5c8a", { roughness: 0.72 }));
  pavCap.position.y = 4.72;
  pavCap.rotation.y = Math.PI / 4;
  elevGroup.add(pavCap);
  // Warm interior amber shaft glow visible through open side frames
  const elevGlow = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 2.9, 2.4),
    new THREE.MeshBasicMaterial({ color: "#fde68a", transparent: true, opacity: 0.28, depthWrite: false }),
  );
  elevGlow.position.y = 1.85;
  markNoInk(elevGlow);
  elevGroup.add(elevGlow);
  const doorL = pbrBox(elevGroup, 1.25, 3.2, 0.14, ironMat, -0.64, 1.78, 1.48, { radius: 0.02 });
  const doorR = pbrBox(elevGroup, 1.25, 3.2, 0.14, ironMat, 0.64, 1.78, 1.48, { radius: 0.02 });
  root.add(elevGroup);
  addBoxCol("town_elevator", elevatorPos.x, 2, elevatorPos.z, 3.4, 4.2, 3.4);

  // ---- 10. Distant Clock Tower Landmark (North-East rise at (13, 0, -56) — Full Spire & Clock Face Visible!) ----
  const clockTower = new THREE.Group();
  clockTower.position.set(13, 0, -56);
  clockTower.rotation.y = -0.18;
  pbrBox(clockTower, 5.6, 12.6, 5.6, towerStoneMat, 0, 6.3, 0, { radius: 0.12 });
  pbrBox(clockTower, 6.4, 0.75, 6.4, brassMat, 0, 12.8, 0, { radius: 0.06 });
  pbrBox(clockTower, 4.8, 4.8, 4.8, towerStoneMat, 0, 15.5, 0, { radius: 0.08 });
  // Clock face facing Town Square
  const clockFaceMat = pbrStd("#ffffff", { map: makeClockFaceTex(), roughness: 0.55 });
  const faceFront = new THREE.Mesh(new THREE.CircleGeometry(1.95, 24), clockFaceMat);
  faceFront.position.set(0, 15.5, 2.46);
  clockTower.add(faceFront);
  // Tall pointed roof spire
  const spireMesh = new THREE.Mesh(
    new THREE.ConeGeometry(3.8, 6.6, 4),
    pbrStd("#345075", { roughness: 0.75 }),
  );
  spireMesh.position.y = 21.1;
  spireMesh.rotation.y = Math.PI / 4;
  clockTower.add(spireMesh);
  // Crimson Beacon Orb + Sky Beam (calm amber during Day -> bright ominous red in Ending Cinematic!)
  const clockBeaconMat = new THREE.MeshLambertMaterial({
    color: "#fbbf24",
    emissive: "#f59e0b",
    emissiveIntensity: 0.6,
  });
  const beaconOrb = new THREE.Mesh(new THREE.OctahedronGeometry(1.05, 1), clockBeaconMat);
  beaconOrb.position.y = 24.9;
  clockTower.add(beaconOrb);

  const clockBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 2.4, 32, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: "#ff2a3a",
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  clockBeam.position.y = 40;
  markNoInk(clockBeam);
  clockTower.add(clockBeam);
  root.add(clockTower);
  addBoxCol("clock_tower", 13, 8, -56, 6.4, 14, 6.4);

  // ---- 11. Stylized Trees, Bushes, Flowers & Puffy Clouds ----
  const treeSpots: [number, number, number][] = [
    [-22, 26, 1.2],
    [21, 25, 1.15],
    [-24, 6, 1.3],
    [24, 12, 1.2],
    [-20, -10, 1.25],
    [-19, -26, 1.15],
    [5, -24, 1.1],
    [35, -24, 1.3],
    [34, 12, 1.25],
    [-34, -20, 1.35],
    [-34, 18, 1.3],
    [38, -10, 1.3],
    [-10, -34, 1.25],
    [11, -34, 1.25],
  ];
  treeSpots.forEach(([tx, tz, sc], idx) => {
    addStylizedTree(root, tx, tz, {
      height: 4.5 + (idx % 3) * 0.55,
      crownScale: sc,
      leafTop: idx % 3 === 0 ? "#6ec23c" : "#5aad34",
      leafBot: "#3b7828",
      seed: 13 + idx * 7,
      pool,
    });
    addBoxCol(`town_tree_${idx}`, tx, 1.8, tz, 0.95, 3.6, 0.95);
  });

  // Low perimeter wooden picket fence around the town edge (solid!)
  const fencePosts: [number, number, number][] = [
    [-28, 32, 0],
    [-20, 34, 0.1],
    [20, 34, -0.1],
    [28, 32, 0],
  ];
  fencePosts.forEach(([fx, fz, ry], idx) => {
    const fg = new THREE.Group();
    fg.position.set(fx, 0, fz);
    fg.rotation.y = ry;
    pbrBox(fg, 6.5, 0.14, 0.12, woodTrimMat, 0, 0.82, 0);
    pbrBox(fg, 6.5, 0.14, 0.12, woodTrimMat, 0, 0.42, 0);
    for (const px of [-3, -1, 1, 3]) {
      pbrBox(fg, 0.16, 1.1, 0.16, woodTrimMat, px, 0.55, 0);
    }
    root.add(fg);
    addBoxCol(`town_fence_${idx}`, fx, 0.55, fz, 6.4, 1.15, 0.36);
  });

  addPuffyCloudCluster(root, [
    [-38, 28, -56, 7.5],
    [0, 33, -72, 9.0],
    [42, 26, -54, 7.0],
    [-55, 24, -12, 6.5],
    [54, 25, -8, 6.8],
  ]);

  // ---- 12. 5 Animated MindDoodlers Townspeople ----
  const townspeopleSpecs: { outfit: Outfit; home: [number, number]; walkRadius: number; seed: number; scale: number }[] = [
    { outfit: VILLAGER_BAKER, home: [-5.8, 20.5], walkRadius: 1.6, seed: 31, scale: 0.98 },
    { outfit: VILLAGER_MERCHANT, home: [6.2, 10.5], walkRadius: 1.8, seed: 47, scale: 1.0 },
    { outfit: WORKER_BUCKET, home: [-5.5, 2.5], walkRadius: 2.2, seed: 53, scale: 0.96 },
    { outfit: WORKER_PIPE, home: [13.8, -1.2], walkRadius: 1.5, seed: 61, scale: 0.97 },
    { outfit: VILLAGER_KID, home: [4.8, 15.2], walkRadius: 1.4, seed: 73, scale: 0.78 },
  ];
  const townspeople = townspeopleSpecs.map((sp) => {
    const actor = new GameDoodleActor(sp.outfit, { scale: sp.scale, seed: sp.seed, isNpc: true });
    root.add(actor.group);
    return { ...sp, actor, pos: new THREE.Vector3(sp.home[0], 0, sp.home[1]), lastDrawTime: -10 };
  });

  // Glow halos on Gravity Core machine & Abandoned Well portal for mobile bloom parity
  addGlowHalo(coreMesh, 0, 0, 0, "#38bdf8", 2.2, 0.72);
  addGlowHalo(root, wellPos.x, 1.15, wellPos.z, "#38bdf8", 2.4, 0.55);

  // Lush 3D wind-swaying grass tufts & wildflowers framing the cobblestone plaza
  addStylizedGrassField(
    root,
    [
      { minX: -24, maxX: -5, minZ: -12, maxZ: 30, y: 0.0 },
      { minX: 5, maxX: 28, minZ: 8, maxZ: 30, y: 0.0 },
      { minX: -22, maxX: 16, minZ: -32, maxZ: -14, y: 0.0 },
    ],
    { count: 190, flowerCount: 50, seed: 202 },
  );

  // Batch all static cottages, trees, stalls, barrels, fences, hills & architecture by material (~550 -> ~30 draw calls!)
  marketFlags(root);
  inlay(root, "sun", 6.5, 0, .105, 18.5, "#008d9b", .8);
  mergeStaticMeshesByMaterial(root, [
    coreMesh,
    glassCyl,
    ...shatterShards.map((s) => s.mesh),
    wellHatch,
    wellGuideRing,
    ...wellDepthRings,
    wellDownArrow,
    doorL,
    doorR,
    clockBeam,
    beaconOrb,
    fountainSpout,
    poolDisc,
    elevGlow,
    ...townspeople.map((n) => n.actor.group),
  ]);

  // Deterministic Thief Town Escape Route Waypoints (Core Machine -> Plaza East -> Jump Fallen Cart -> Abandoned Well)
  const chaseWaypoints = [
    new THREE.Vector3(0.0, 0, 17.0),
    new THREE.Vector3(6.8, 0, 11.5),
    new THREE.Vector3(13.5, 0, 4.5),
    new THREE.Vector3(21.2, 0, -1.5),
    new THREE.Vector3(22.8, 0, -5.5), // Jumps right over fallen market cart!
    new THREE.Vector3(23.8, 0, -14.5),
    new THREE.Vector3(24.0, 0, -21.2), // Reaches Abandoned Well rim
  ];

  const update: TownWorldBuild["update"] = (timeSec, camPos, opts) => {
    coreMesh.visible = opts.corePresent;
    if (opts.corePresent) {
      coreMesh.rotation.y = timeSec * 1.9;
      coreMesh.position.y = 1.38 + Math.sin(timeSec * 3.2) * 0.06;
    }

    // Breakable glass housing + animated shatter burst during Theft Cutscene!
    const shatterAge = opts.glassShatterAge ?? -1;
    glassCyl.visible = opts.corePresent && shatterAge < 0;
    if (shatterAge >= 0 && shatterAge < 1.35) {
      for (const sh of shatterShards) {
        sh.mesh.visible = true;
        sh.mesh.position.set(
          sh.vx * shatterAge,
          Math.max(0.15, 1.38 + sh.vy * shatterAge - 4.8 * shatterAge * shatterAge),
          sh.vz * shatterAge,
        );
        sh.mesh.rotation.set(sh.rx * shatterAge, sh.rz * shatterAge, 0);
      }
      shardMat.opacity = Math.max(0, 1 - shatterAge / 1.35);
    } else {
      for (const sh of shatterShards) sh.mesh.visible = false;
    }

    // Well hatch folds completely open behind the North rim (-2.45 rad) so it NEVER blocks the well mouth!
    const targetHatchRot = opts.wellOpen ? -2.45 : 0;
    if (opts.wellHatchSnap) {
      wellHatch.rotation.x = targetHatchRot;
    } else {
      wellHatch.rotation.x += (targetHatchRot - wellHatch.rotation.x) * 0.2;
    }
    wellGuideRing.visible = opts.thiefFleeing || opts.wellOpen;
    if (wellGuideRing.visible) {
      const s = 1 + Math.sin(timeSec * 4.5) * 0.07;
      wellGuideRing.scale.set(s, s, 1);
    }
    for (let idx = 0; idx < wellDepthRings.length; idx++) {
      const dr = wellDepthRings[idx];
      dr.visible = opts.wellOpen;
      if (opts.wellOpen) {
        const pulse = 0.92 + Math.sin(timeSec * 4.2 - idx * 1.1) * 0.08;
        dr.scale.set(pulse, pulse, 1);
      }
    }
    wellDownArrow.visible = Boolean(opts.showWellArrow && opts.wellOpen);
    if (wellDownArrow.visible) {
      wellDownArrow.position.y = 2.15 + Math.sin(timeSec * 5.2) * 0.34;
      wellDownArrow.rotation.y = timeSec * 2.2;
    }

    // Distant Clock Tower crimson light for Level 2 Ending Cinematic!
    if (opts.alarmRed) {
      const pulse = 1.6 + Math.sin(timeSec * 5.2) * 0.55;
      clockBeaconMat.color.set("#ff2e44");
      clockBeaconMat.emissive.set("#ff1a2e");
      clockBeaconMat.emissiveIntensity = pulse;
      (clockBeam.material as THREE.MeshBasicMaterial).opacity = 0.28 + Math.sin(timeSec * 4.0) * 0.08;
    } else {
      clockBeaconMat.color.set("#fbbf24");
      clockBeaconMat.emissive.set("#f59e0b");
      clockBeaconMat.emissiveIntensity = 0.5;
      (clockBeam.material as THREE.MeshBasicMaterial).opacity = 0;
    }

    // Animated townspeople strolling peacefully (throttled & distance-culled on mobile to cut canvas uploads!)
    const npcBudget = getActorNpcBudget();
    for (let i = 0; i < townspeople.length; i++) {
      const npc = townspeople[i];
      const ang = timeSec * 0.45 + i * 1.7;
      const nx = npc.home[0] + (opts.thiefFleeing ? 0 : Math.cos(ang) * npc.walkRadius);
      const nz = npc.home[1] + (opts.thiefFleeing ? 0 : Math.sin(ang) * npc.walkRadius * 0.65);
      const dx = nx - npc.pos.x;
      const dz = nz - npc.pos.z;
      npc.pos.set(nx, 0, nz);

      const camDist = Math.hypot(camPos.x - nx, camPos.z - nz);
      const inRange = camDist <= npcBudget.cullDist;
      npc.actor.group.visible = inRange;
      if (!inRange) continue;

      if (npc.lastDrawTime > -1 && timeSec - npc.lastDrawTime < npcBudget.updateIntervalSec) {
        npc.actor.group.position.set(nx, 0, nz);
        continue;
      }
      npc.lastDrawTime = timeSec;

      const yaw = opts.thiefFleeing
        ? Math.atan2(wellPos.x - nx, wellPos.z - nz)
        : Math.hypot(dx, dz) > 0.001
          ? Math.atan2(dx, dz)
          : 0;
      npc.actor.update({
        pos: npc.pos,
        yaw,
        visualRoll: 0,
        gravDir: -1,
        camPos,
        mode: opts.thiefFleeing ? "shock" : "walk",
        phase: opts.thiefFleeing ? 0 : timeSec * 1.2 + i * 0.3,
        expr: opts.thiefFleeing ? "gasp" : "smile",
        squash: 0,
        timeSec,
        grounded: true,
      });
    }
  };

  const dispose = () => {
    for (const npc of townspeople) npc.actor.dispose();
    disposeObject3D(root);
  };

  return {
    root,
    colliders,
    camBlockers,
    coreMesh,
    wellHatch,
    elevatorDoors: [doorL, doorR],
    clockBeaconMat,
    clockBeam,
    wellPos,
    coreMachinePos,
    elevatorPos,
    rooftopPerchPos,
    chaseWaypoints,
    npcPositions: townspeople.map((n) => n.pos),
    update,
    dispose,
  };
}

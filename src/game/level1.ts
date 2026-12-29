import { painted, flowerTrail, inlay } from "./chapterArt";
/**
 * Level 1: The Glowing Flower — MindDoodlers: The Broken World (`src/game/level1.ts`).
 * Reference-grade stylized 3D world:
 *  - Hand-painted low-frequency textures (ashlar stone, painted planks, lush grass with V-tufts, cerulean river)
 *  - Crisp 3D inkable silhouettes (layered stylized trees, iron-banded chests, ornate Ancient Tower, sculpted cliffs)
 *  - Distant atmospheric floating rock pillars & 3-tone NOINK puffy clouds
 *  - Selective HDR bloom emissives (> 1.2) on the Blue Flower, Memory Orbs, Lanterns, and Ancient Tower Runes
 */
import * as THREE from "three";
import {
  addCatenaryWire,
  addPbrPointLight,
  makeCanvasTex,
  pbrBox,
  pbrCyl,
  pbrGold,
  pbrStd,
  pbrWetGround,
  propGeometry,
} from "../engine/pbr_kit";
import { addBoulderCluster, addTimberFence } from "../engine/ref_props";
import { applyStylizedToon, disposeObject3D, markNoInk, mergeStaticMeshesByMaterial } from "../engine/style_core";
import {
  addContactShadowDisc,
  addDistantFloatingPillars,
  addGlowHalo,
  addIronChest,
  addPuffyCloudCluster,
  addStylizedGrassField,
  addStylizedTree,
  createStylizedPool,
  makePaintedMetalMat,
  texAshlarStone,
  texPaintedGrass,
  texPaintedPlanks,
  texStylizedWater,
} from "../engine/stylized_kit";
import type { BoxCollider, Checkpoint, Interactable, MemoryOrb } from "./types";

export interface Level1SceneRefs {
  root: THREE.Group;
  camBlockers: THREE.Object3D[];
  colliders: BoxCollider[];
  cameraColliders: BoxCollider[];
  interactables: Interactable[];
  orbs: MemoryOrb[];
  checkpoints: Checkpoint[];
  orbMeshes: Map<string, THREE.Mesh>;
  flowerGroup: THREE.Group;
  flowerGlowMat: THREE.MeshLambertMaterial;
  restoreGroup: THREE.Group;
  pulseRing: THREE.Mesh;
  towerRuneMat: THREE.MeshLambertMaterial;
  towerBeam: THREE.Mesh;
  towerLight: THREE.PointLight;
  courtyardFlowers: {
    mat: THREE.MeshLambertMaterial;
  }[];
  hatchMesh: THREE.Mesh;
  waterfallTex: THREE.CanvasTexture;
  riverTex: THREE.CanvasTexture;
  machineGears: THREE.Group[];
  machineCoreMat: THREE.MeshLambertMaterial;
  machineLight: THREE.PointLight;
  skyCrackGroup: THREE.Group;
  skyCrackMat: THREE.MeshBasicMaterial;
  floatingRocks: { mesh: THREE.Mesh; basePos: [number, number, number]; speed: number }[];
  clouds: THREE.Object3D[];
  update: (
    timeSec: number,
    gravDir: -1 | 1,
    pulseAge: number,
    cutsceneT: number,
    openingAnomaly: number,
  ) => void;
  dispose: () => void;
}

function makeSignTex(title: string, subtitle: string): THREE.CanvasTexture {
  return makeCanvasTex(512, 256, (g, w, h) => {
    const oak = g.createLinearGradient(0, 0, 0, h);
    oak.addColorStop(0, "#ffd797");
    oak.addColorStop(.25, "#edb46f");
    oak.addColorStop(1, "#c48848");
    g.fillStyle = oak;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#ffdd92";
    for (const x of [32, w - 32]) {
      g.beginPath();
      g.arc(x, h / 2, 8, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "#241726";
    g.font = "900 42px 'Segoe UI', sans-serif";
    g.textAlign = "center";
    g.fillText(title, w / 2, 108);
    g.fillStyle = "#4d2c1b";
    g.font = "700 26px 'Segoe UI', sans-serif";
    g.fillText(subtitle, w / 2, 168);
  });
}

function makeLaunchPadTex(): THREE.CanvasTexture {
  return makeCanvasTex(512, 512, (g, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    g.clearRect(0, 0, w, h);

    // Solid high-contrast dark-slate medallion so the sign pops crisply off stone & grass
    g.fillStyle = "rgba(15, 23, 42, 0.94)";
    g.beginPath();
    g.arc(cx, cy, 224, 0, Math.PI * 2);
    g.fill();

    // Inner radial cyan energy glow
    const gr = g.createRadialGradient(cx, cy, 24, cx, cy, 210);
    gr.addColorStop(0, "rgba(56, 189, 248, 0.42)");
    gr.addColorStop(0.65, "rgba(14, 165, 233, 0.18)");
    gr.addColorStop(1, "rgba(15, 23, 42, 0.0)");
    g.fillStyle = gr;
    g.beginPath();
    g.arc(cx, cy, 210, 0, Math.PI * 2);
    g.fill();

    // Crisp outer cyan & white border rings
    g.strokeStyle = "#38bdf8";
    g.lineWidth = 18;
    g.beginPath();
    g.arc(cx, cy, 212, 0, Math.PI * 2);
    g.stroke();

    g.strokeStyle = "#e0f2fe";
    g.lineWidth = 10;
    g.setLineDash([28, 18]);
    g.beginPath();
    g.arc(cx, cy, 174, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);

    // Bold glowing double-upward gravity chevrons
    g.strokeStyle = "#7dd3fc";
    g.lineWidth = 28;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.beginPath();
    g.moveTo(cx - 72, cy + 72);
    g.lineTo(cx, cy + 4);
    g.lineTo(cx + 72, cy + 72);
    g.stroke();

    g.strokeStyle = "#ffffff";
    g.lineWidth = 28;
    g.beginPath();
    g.moveTo(cx - 86, cy - 8);
    g.lineTo(cx, cy - 92);
    g.lineTo(cx + 86, cy - 8);
    g.stroke();
  });
}

function makeGlowingFlower(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  petalHex: string,
  emissiveHex: string,
  upsideDown = false,
  shared?: {
    stoneMat?: THREE.Material;
    stemMat?: THREE.Material;
    coreMat?: THREE.Material;
  },
): {
  group: THREE.Group;
  head: THREE.Group;
  mat: THREE.MeshLambertMaterial;
} {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (upsideDown) g.rotation.x = Math.PI;

  const stoneMat = shared?.stoneMat ?? pbrStd("#d8cbb8", { roughness: 0.82 });
  const stemMat = shared?.stemMat ?? pbrStd("#349452", { roughness: 0.68 });
  // Emissive > 1.2 triggers clean selective HDR bloom on magical petals!
  const petalMat = applyStylizedToon(
    new THREE.MeshLambertMaterial({
      color: petalHex,
      emissive: new THREE.Color(emissiveHex),
      emissiveIntensity: 1.35,
    }),
  );

  pbrCyl(g, 0.56, 0.74, 0.26, stoneMat, 0, 0.13, 0, { seg: 10 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.085, 0.78, 8), stemMat);
  stem.position.y = 0.58;
  g.add(stem);

  // Stylized leaves along stem
  for (const s of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), stemMat);
    leaf.scale.set(0.6, 0.25, 1.5);
    leaf.position.set(s * 0.16, 0.48, 0);
    leaf.rotation.z = s * 0.48;
    g.add(leaf);
  }

  const head = new THREE.Group();
  head.position.y = 0.98;
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 12, 10),
    shared?.coreMat ?? pbrGold("#ffe478", 0.25),
  );
  head.add(core);

  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 10), petalMat);
    petal.scale.set(0.75, 0.36, 1.48);
    petal.position.set(Math.sin(ang) * 0.29, 0.04, Math.cos(ang) * 0.29);
    petal.rotation.y = ang;
    petal.rotation.x = -0.25;
    head.add(petal);
  }
  g.add(head);

  parent.add(g);
  return { group: g, head, mat: petalMat };
}

function addLanternPost(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  woodMat: THREE.Material,
  ironMat: THREE.Material,
  bulbMat: THREE.Material,
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  pbrCyl(g, 0.065, 0.09, 1.52, woodMat, 0, 0.76, 0, { seg: 8 });
  pbrBox(g, 0.42, 0.08, 0.09, woodMat, 0.16, 1.44, 0, { radius: 0.02 });
  pbrBox(g, 0.16, 0.05, 0.16, ironMat, 0.32, 1.36, 0, { radius: 0.01 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), bulbMat);
  bulb.position.set(0.32, 1.24, 0);
  g.add(bulb);
  addGlowHalo(g, 0.32, 1.24, 0, "#fbbf24", 1.35, 0.55);
  addContactShadowDisc(g, 0, 0, 0, 0.45);
  parent.add(g);
}

function addSculptedCliffRidge(
  parent: THREE.Group,
  x: number,
  z: number,
  seed: number,
  rockMat: THREE.Material,
  mossMat: THREE.Material,
): void {
  let s = (seed * 131 + 17) >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

  const g = new THREE.Group();
  g.position.set(x, 0, z);
  for (let i = 0; i < 4; i++) {
    const h = 2.2 + rnd() * 2.45;
    const r = 1.8 + rnd() * 1.4;
    const ox = (rnd() - 0.5) * 2.2;
    const oz = (i - 1.5) * 3.4 + (rnd() - 0.5) * 1.2;
    const spire = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), rockMat);
    spire.scale.set(1.05, h / r, 1.15);
    spire.position.set(ox, h * 0.35 - 1.5, oz);
    spire.rotation.set(rnd() * 0.2, rnd() * 3.1, rnd() * 0.2);
    spire.castShadow = true;
    spire.receiveShadow = true;
    g.add(spire);

    const cap = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.92, 1), mossMat);
    cap.scale.set(1.12, 0.42, 1.15);
    cap.position.set(ox, h * 0.85 - 1.45, oz);
    cap.receiveShadow = true;
    g.add(cap);
  }
  parent.add(g);
}

function buildGear(radius: number, teeth: number, thickness: number, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, thickness, 20), mat);
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.32, radius * 0.32, thickness * 1.3, 12), mat);
  hub.rotation.x = Math.PI / 2;
  g.add(hub);
  for (let i = 0; i < teeth; i++) {
    const ang = (i / teeth) * Math.PI * 2;
    const tooth = new THREE.Mesh(propGeometry(radius * 0.22, radius * 0.28, thickness * 0.92), mat);
    tooth.position.set(Math.cos(ang) * (radius + radius * 0.08), Math.sin(ang) * (radius + radius * 0.08), 0);
    tooth.rotation.z = ang;
    g.add(tooth);
  }
  return g;
}

export function buildLevel1(): Level1SceneRefs {
  const root = new THREE.Group();
  const camBlockers: THREE.Object3D[] = [];
  const colliders: BoxCollider[] = [];
  const interactables: Interactable[] = [];
  const orbMeshes = new Map<string, THREE.Mesh>();
  const pool = createStylizedPool();
  const lanternIronMat = makePaintedMetalMat("#3a4254", 0.35);
  const lanternBulbMat = new THREE.MeshLambertMaterial({
    color: "#fff7c2",
    emissive: new THREE.Color("#f59e0b"),
    emissiveIntensity: 1.65,
  });

  const addTerrainBlock = (
    id: string,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    kind: BoxCollider["kind"] = "ground",
    radius = 0.16,
    blocksCam = true,
  ) => {
    const m = pbrBox(root, w, h, d, mat, x, y, z, { radius, cast: true, recv: true });
    if (blocksCam) camBlockers.push(m);
    colliders.push({
      id,
      minX: x - w / 2,
      maxX: x + w / 2,
      minY: y - h / 2,
      maxY: y + h / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      kind,
      active: true,
    });
    return m;
  };

  // ---- Hand-Painted Stylized Reference Materials (clean low-frequency fields + crisp seams) ----
  const grassMat = pbrStd("#ffffff", {
    map: painted("meadow", 2.8, 2.6),
    roughness: 0.86,
  });
  const cliffRockMat = pbrStd("#9f99ae", {
    map: painted("limestone", 3, 2),
    roughness: 0.88,
  });
  const cobbleMat = pbrStd("#ffffff", {
    map: painted("limestone", 1, 3),
    roughness: 0.78,
  });
  const plankMat = pbrStd("#ffffff", {
    map: texPaintedPlanks("#cb8b4b", "#b9793c", "#2a1812", 12, [2, 2]),
    roughness: 0.76,
  });
  const ruinStoneMat = pbrStd("#bee2ff", {
    map: painted("limestone"),
    roughness: 0.78,
  });
  const mountainRockMat = applyStylizedToon(
    new THREE.MeshLambertMaterial({
      color: "#657ba0",
      flatShading: true,
    }),
  );

  // ---- 1. Near Forest Meadow (Spawn Clearing: z = +2.5 .. +16.5, top y = 0) ----
  addTerrainBlock("near_cliff", 17.0, 6.0, 14.0, cliffRockMat, 0, -3.15, 9.5, "ground", 0.25);
  const nearGrass = pbrBox(root, 17.2, 0.36, 14.2, grassMat, 0, -0.17, 9.5, { radius: 0.14 });
  camBlockers.push(nearGrass);

  colliders.push(
    { id: "bound_south", minX: -9, maxX: 9, minY: -2, maxY: 12, minZ: 16.0, maxZ: 17.5, kind: "wall", active: true },
    { id: "bound_west_near", minX: -9.5, maxX: -8.0, minY: -2, maxY: 12, minZ: 2.5, maxZ: 16.5, kind: "wall", active: true },
    { id: "bound_east_near", minX: 8.0, maxX: 9.5, minY: -2, maxY: 12, minZ: 2.5, maxZ: 16.5, kind: "wall", active: true },
  );

  // Bright ashlar stone path & warm lanterns
  pbrBox(root, 2.6, 0.07, 9.5, cobbleMat, 0, 0.01, 8.2, { radius: 0.02, cast: false });
  pbrBox(root, 3.6, 0.07, 2.0, cobbleMat, -1.7, 0.01, 4.2, { radius: 0.02, cast: false });
  // Keep hanging bulbs clear of the gravity-flower sightline, including at
  // the lowest orbit. Their camera volumes don't block player movement.
  const lanternVolumes: BoxCollider[] = [];
  const lantern = (x: number, z: number) => {
    addLanternPost(root, x, 0, z, plankMat, lanternIronMat, lanternBulbMat);
    lanternVolumes.push({ id: "lantern_" + x, minX: x - .2, maxX: x + .58,
      minY: 0, maxY: 1.87, minZ: z - .24, maxZ: z + .24, kind: "wall" });
  };
  lantern(-2.68, 10.6);
  lantern(1.65, 2.9);

  // Hand-painted wooden signpost at clearing
  pbrCyl(root, 0.07, 0.095, 1.42, plankMat, 2.36, 0.71, 10.43);
  const signMat = pbrStd("#ffffff", { map: makeSignTex("ANCIENT TOWER", "CROSS THE CANYON →"), roughness: 0.74 });
  pbrBox(root, 1.4, 0.68, 0.18, signMat, 2.3, 1.28, 10.6, { ry: -0.35, radius: 0.06, segments: 2 });

  // Cozy timber fences, climbing crate & signature reference iron-banded chest (`short12`/`short13`)
  addTimberFence(root, -6.5, 12.6, -3.2, 13.0, 3, 0.95);
  addTimberFence(root, 3.2, 12.8, 6.5, 12.2, 3, 0.95);
  addTerrainBlock("spawn_crate", 0.95, 0.95, 0.95, plankMat, 3.8, 0.475, 8.8, "crate", 0.06, false);
  addIronChest(root, -4.4, 0, 10.4, 0.45, 1.05, pool);
  addIronChest(root, 4.8, 0, 6.2, -0.55, 0.95, pool);

  // Stylized two-tone storybook trees & boulders placed outside camera orbit paths
  addStylizedTree(root, -6.8, 12.8, { height: 5.0, crownScale: 1.22, seed: 11, leafTop: "#67b83c", leafBot: "#42822d", pool });
  addStylizedTree(root, -7.2, 6.4, { height: 4.5, crownScale: 1.12, seed: 12, leafTop: "#5aa837", leafBot: "#397228", pool });
  addStylizedTree(root, 6.6, 12.2, { height: 4.8, crownScale: 1.16, seed: 13, leafTop: "#71c040", leafBot: "#45882f", pool });
  addStylizedTree(root, 7.0, 5.2, { height: 4.3, crownScale: 1.06, seed: 14, leafTop: "#5aa837", leafBot: "#3a7428", pool });
  addBoulderCluster(root, -6.4, 9.5, 1.15, "#a69c8e", 21);
  addBoulderCluster(root, 6.2, 8.2, 1.0, "#9d9284", 22);
  colliders.push(
    { id: "l1_signpost", minX: 2.05, maxX: 2.55, minY: 0, maxY: 1.6, minZ: 10.35, maxZ: 10.85, kind: "wall" },
    { id: "l1_chest_nw", minX: -4.95, maxX: -3.85, minY: 0, maxY: 1.0, minZ: 9.95, maxZ: 10.85, kind: "wall" },
    { id: "l1_chest_e", minX: 4.25, maxX: 5.35, minY: 0, maxY: 1.0, minZ: 5.75, maxZ: 6.65, kind: "wall" },
    { id: "l1_tree_1", minX: -7.3, maxX: -6.3, minY: 0, maxY: 4.0, minZ: 12.3, maxZ: 13.3, kind: "wall" },
    { id: "l1_tree_2", minX: -7.7, maxX: -6.7, minY: 0, maxY: 4.0, minZ: 5.9, maxZ: 6.9, kind: "wall" },
    { id: "l1_tree_3", minX: 6.1, maxX: 7.1, minY: 0, maxY: 4.0, minZ: 11.7, maxZ: 12.7, kind: "wall" },
    { id: "l1_tree_4", minX: 6.5, maxX: 7.5, minY: 0, maxY: 4.0, minZ: 4.7, maxZ: 5.7, kind: "wall" },
    { id: "l1_boulder_w", minX: -7.2, maxX: -5.6, minY: 0, maxY: 1.6, minZ: 8.7, maxZ: 10.3, kind: "wall" },
    { id: "l1_boulder_e", minX: 5.4, maxX: 7.0, minY: 0, maxY: 1.5, minZ: 7.4, maxZ: 9.0, kind: "wall" },
  );

  // ---- 2. Deep Canyon, Sculpted Cliffs & Stylized Cerulean River (z = -6.5 .. +2.5) ----
  const canyonFloorMat = pbrWetGround("#524a42", 301, [6, 4]);
  const canyonFloor = new THREE.Mesh(new THREE.PlaneGeometry(48, 30), canyonFloorMat);
  canyonFloor.rotation.x = -Math.PI / 2;
  canyonFloor.position.set(0, -5.8, -2);
  canyonFloor.receiveShadow = true;
  root.add(canyonFloor);

  const riverTex = texStylizedWater("#2ea4de", "#1c7db8", [4, 2]);
  const riverMat = new THREE.MeshBasicMaterial({
    map: riverTex,
    transparent: true,
    opacity: 0.9,
  });
  const river = new THREE.Mesh(new THREE.BoxGeometry(42, 0.14, 8.6), riverMat);
  river.position.set(0, -5.2, -2.0);
  markNoInk(river);
  root.add(river);

  // Stylized waterfall on the east cliff
  const waterfallTex = makeCanvasTex(
    256,
    512,
    (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, "#2b9ed4");
      gr.addColorStop(0.5, "#baf4ff");
      gr.addColorStop(1, "#2b9ed4");
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(255,255,255,0.68)";
      for (let i = 0; i < 36; i++) {
        g.fillRect((i * 43) % w, (i * 71) % h, 10, 66);
      }
    },
    { repeat: [1, 2] },
  );
  const waterfallMat = new THREE.MeshBasicMaterial({
    map: waterfallTex,
    transparent: true,
    opacity: 0.9,
  });
  const waterfallMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 9.6), waterfallMat);
  waterfallMesh.position.set(11.0, -0.8, -2.0);
  waterfallMesh.rotation.y = -Math.PI / 2;
  markNoInk(waterfallMesh);
  root.add(waterfallMesh);

  addSculptedCliffRidge(root, -12.6, -2.0, 41, mountainRockMat, grassMat);
  addSculptedCliffRidge(root, 12.8, -2.0, 42, mountainRockMat, grassMat);
  addSculptedCliffRidge(root, -13.5, 9.5, 43, mountainRockMat, grassMat);
  addSculptedCliffRidge(root, 13.5, 9.5, 44, mountainRockMat, grassMat);
  addSculptedCliffRidge(root, -13.5, -16.0, 45, mountainRockMat, grassMat);
  addSculptedCliffRidge(root, 13.5, -16.0, 46, mountainRockMat, grassMat);


  // ---- 3. Broken Wooden Bridge ----
  addTerrainBlock("bridge_stub_near", 2.5, 0.24, 2.2, plankMat, 0, -0.08, 1.6, "ground", 0.04);
  pbrBox(root, 2.2, 0.16, 1.1, plankMat, 0, -0.52, 0.05, { rx: 0.58, radius: 0.03 });
  addTerrainBlock("bridge_stub_far", 2.5, 0.24, 2.0, plankMat, 0, -0.08, -5.7, "ground", 0.04);
  pbrBox(root, 2.2, 0.16, 1.0, plankMat, 0, -0.46, -4.35, { rx: -0.52, radius: 0.03 });
  for (const sx of [-1.2, 1.2]) {
    pbrCyl(root, 0.09, 0.11, 1.35, plankMat, sx, 0.62, 2.5);
    pbrCyl(root, 0.09, 0.11, 1.25, plankMat, sx, 0.58, 0.7);
    pbrCyl(root, 0.09, 0.11, 1.35, plankMat, sx, 0.62, -6.4);
    addCatenaryWire(root, [sx, 1.15, 2.5], [sx, 1.05, 0.7], 0.18, 0.028);
    addCatenaryWire(root, [sx, 1.05, 0.7], [sx, -0.45, -0.6], 0.35, 0.024);
  }

  // ---- 4. Checkpoint A: Blue Gravity Flower + Raised Glowing Gravity Reversal Pad ----
  const flower = makeGlowingFlower(root, -2.6, 0.0, 4.0, "#38bdf8", "#0ea5e9", false);
  flower.group.scale.setScalar(1.23);
  flower.head.rotation.x = .58;
  addGlowHalo(root, -2.6, 1.18, 4.0, "#38bdf8", 2.6, 0.75);
  // Give the blue flower a local pool of light on the surrounding stone.
  const flowerLight = addPbrPointLight(root, "#49dfff", 2.4, 3.8, -2.6, 1.08, 4.18);

  // Raised beveled stone plinth + glowing cyan halo ring sitting proudly ABOVE the cobble floor (top = 0.045)
  pbrCyl(root, 1.18, 1.32, 0.08, ruinStoneMat, -1.4, 0.08, 3.6, { seg: 20, cast: false });
  const padHaloMat = new THREE.MeshLambertMaterial({
    color: "#38bdf8",
    emissive: "#0ea5e9",
    emissiveIntensity: 1.7,
  });
  const padRim = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.065, 10, 32), padHaloMat);
  padRim.rotation.x = Math.PI / 2;
  padRim.position.set(-1.4, 0.125, 3.6);
  markNoInk(padRim);
  root.add(padRim);

  const launchPad = new THREE.Mesh(
    new THREE.CircleGeometry(1.12, 32),
    new THREE.MeshBasicMaterial({
      map: makeLaunchPadTex(),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  launchPad.rotation.x = -Math.PI / 2;
  launchPad.position.set(-1.4, 0.135, 3.6);
  markNoInk(launchPad);
  root.add(launchPad);

  // Animated rising holographic cyan gravity rings + floating upward arrow signifier above the pad!
  const gravityLiftRings: THREE.Mesh[] = [];
  for (let i = 0; i < 2; i++) {
    const gr = new THREE.Mesh(
      new THREE.TorusGeometry(0.92 - i * 0.14, 0.032, 8, 28),
      new THREE.MeshBasicMaterial({
        color: "#7dd3fc",
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      }),
    );
    gr.rotation.x = Math.PI / 2;
    gr.position.set(-1.4, 0.4 + i * 0.65, 3.6);
    markNoInk(gr);
    root.add(gr);
    gravityLiftRings.push(gr);
  }
  const gravityUpArrow = new THREE.Group();
  gravityUpArrow.position.set(-1.4, 1.45, 3.6);
  const arrowMat = new THREE.MeshLambertMaterial({
    color: "#e0f2fe",
    emissive: "#38bdf8",
    emissiveIntensity: 1.75,
  });
  const arrowTip = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.42, 4), arrowMat);
  arrowTip.position.y = 0.24;
  const arrowStem = new THREE.Mesh(propGeometry(0.14, 0.36, 0.14), arrowMat);
  arrowStem.position.y = -0.1;
  gravityUpArrow.add(arrowTip, arrowStem);
  markNoInk(gravityUpArrow);
  root.add(gravityUpArrow);

  interactables.push({
    id: "gravity_flower_1",
    kind: "gravity_flower",
    label: "Reverse Gravity",
    pos: [-1.8, 0.75, 3.7],
    radius: 2.45,
    requiredGrav: -1,
    activated: false,
  });

  const pulseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.7, 36),
    new THREE.MeshBasicMaterial({
      color: "#5eead4",
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  pulseRing.rotation.x = -Math.PI / 2;
  pulseRing.position.set(-2.6, 0.35, 4.0);
  pulseRing.visible = false;
  markNoInk(pulseRing);
  root.add(pulseRing);

  // ---- 5. Overhead Inverted Ruin Platforms (Ceiling walkable underside at y = 6.2) ----
  const cyanMossMat = applyStylizedToon(
    new THREE.MeshLambertMaterial({
      color: "#5ce1ff",
      emissive: new THREE.Color("#0ea5e9"),
      emissiveIntensity: 1.35,
    }),
  );

  addTerrainBlock("overhead_1", 9.2, 1.1, 6.6, ruinStoneMat, -0.6, 6.75, 2.8, "overhead", 0.18);
  pbrBox(root, 8.6, 0.12, 0.28, cyanMossMat, -0.6, 6.18, 5.8, { radius: 0.04, cast: false });
  pbrBox(root, 8.6, 0.12, 0.28, cyanMossMat, -0.6, 6.18, -0.2, { radius: 0.04, cast: false });

  addTerrainBlock("overhead_2", 5.2, 1.0, 3.8, ruinStoneMat, 0.0, 6.7, -3.4, "overhead", 0.16);

  addTerrainBlock("overhead_3", 7.4, 1.1, 5.0, ruinStoneMat, 0.0, 6.75, -8.9, "overhead", 0.18);
  pbrBox(root, 6.8, 0.12, 0.28, cyanMossMat, 0.0, 6.18, -6.7, { radius: 0.04, cast: false });

  const columnMat = pbrStd("#d3e3ff", { map: painted("limestone", .55, 3.3), roughness: .87 });
  const goldTrim = makePaintedMetalMat("#d59546", .35);
  // Ornate stepped stone pillars flanking the sky arches (solid obstacles!)
  for (const [px, pz] of [[-5.6, 4.4], [4.5, 4.4], [-4.8, -9.2], [4.8, -9.2]] as const) {
    const pil = pbrBox(root, 1.15, 7.4, 1.15, columnMat, px, 3.6, pz, { radius: .22 });
    for (const y of [.66, 5.76]) {
      pbrBox(root, 1.31, .15, 1.31, goldTrim, px, y, pz, {radius:.03});
      pbrBox(root, 1.27, .18, 1.27, grassMat, px, y+.17, pz, {radius:.06});
    }
    pbrBox(root, 1.5, 0.45, 1.5, ruinStoneMat, px, 0.22, pz, { radius: 0.14, segments: 2 });
    pbrBox(root, 1.45, 0.42, 1.45, ruinStoneMat, px, 6.95, pz, { radius: 0.13, segments: 2 });
    camBlockers.push(pil);
    colliders.push({
      id: `l1_pillar_${px}_${pz}`,
      minX: px - 0.72,
      maxX: px + 0.72,
      minY: 0,
      maxY: 7.2,
      minZ: pz - 0.72,
      maxZ: pz + 0.72,
      kind: "wall",
    });
  }

  // ---- 6. Checkpoint B: Golden Gravity Restore Crystal ----
  const restore = makeGlowingFlower(root, 0.0, 6.2, -9.6, "#fde047", "#f59e0b", true);
  addGlowHalo(root, 0.0, 5.2, -9.6, "#fde047", 2.3, 0.62);
  interactables.push({
    id: "restore_crystal_1",
    kind: "restore_crystal",
    label: "Restore Gravity",
    pos: [0.0, 5.2, -9.6],
    radius: 2.2,
    requiredGrav: 1,
    activated: false,
  });

  // ---- 7. Far Canyon Cliff & Ancient Tower Courtyard ----
  addTerrainBlock("far_cliff", 17.0, 6.0, 17.5, cliffRockMat, 0, -3.15, -15.25, "ground", 0.25);
  const farGrass = pbrBox(root, 17.2, 0.36, 17.6, grassMat, 0, -0.17, -15.25, { radius: 0.14 });
  camBlockers.push(farGrass);

  colliders.push(
    { id: "bound_north", minX: -9, maxX: 9, minY: -2, maxY: 12, minZ: -24.5, maxZ: -23.0, kind: "wall", active: true },
    { id: "bound_west_far", minX: -9.5, maxX: -8.0, minY: -2, maxY: 12, minZ: -24.0, maxZ: -6.5, kind: "wall", active: true },
    { id: "bound_east_far", minX: 8.0, maxX: 9.5, minY: -2, maxY: 12, minZ: -24.0, maxZ: -6.5, kind: "wall", active: true },
  );

  pbrBox(root, 3.0, 0.07, 9.8, cobbleMat, 0, 0.01, -11.4, { radius: 0.02, cast: false });
  lantern(-1.75, -8.5);
  lantern(1.75, -8.5);
  addIronChest(root, -4.2, 0, -11.8, 0.4, 1.0, pool);

  addStylizedTree(root, -6.9, -9.8, { height: 4.8, crownScale: 1.12, seed: 31, leafTop: "#64b338", leafBot: "#3d7a2b", pool });
  addStylizedTree(root, 7.0, -10.8, { height: 4.9, crownScale: 1.12, seed: 32, leafTop: "#6ec03f", leafBot: "#42812e", pool });
  addStylizedTree(root, -6.5, -18.8, { height: 5.2, crownScale: 1.22, seed: 33, leafTop: "#57a334", leafBot: "#366c26", pool });
  addStylizedTree(root, 6.7, -18.8, { height: 4.9, crownScale: 1.16, seed: 34, leafTop: "#64b338", leafBot: "#3e7d2b", pool });
  addBoulderCluster(root, 5.4, -14.0, 1.0, "#9d9284", 35);
  addBoulderCluster(root, -5.6, -14.2, 1.0, "#94897c", 36);
  colliders.push(
    { id: "l1_chest_far", minX: -4.75, maxX: -3.65, minY: 0, maxY: 1.0, minZ: -12.25, maxZ: -11.35, kind: "wall" },
    { id: "l1_tree_5", minX: -7.4, maxX: -6.4, minY: 0, maxY: 4.0, minZ: -10.3, maxZ: -9.3, kind: "wall" },
    { id: "l1_tree_6", minX: 6.5, maxX: 7.5, minY: 0, maxY: 4.0, minZ: -11.3, maxZ: -10.3, kind: "wall" },
    { id: "l1_tree_7", minX: -7.0, maxX: -6.0, minY: 0, maxY: 4.0, minZ: -19.3, maxZ: -18.3, kind: "wall" },
    { id: "l1_tree_8", minX: 6.2, maxX: 7.2, minY: 0, maxY: 4.0, minZ: -19.3, maxZ: -18.3, kind: "wall" },
    { id: "l1_boulder_fe", minX: 4.6, maxX: 6.2, minY: 0, maxY: 1.5, minZ: -14.8, maxZ: -13.2, kind: "wall" },
    { id: "l1_boulder_fw", minX: -6.4, maxX: -4.8, minY: 0, maxY: 1.5, minZ: -15.0, maxZ: -13.4, kind: "wall" },
  );

  // ---- 8. Ornate Stylized Ancient Tower (`short19` crisp architectural silhouette) ----
  const towerMat = pbrStd("#ffffff", {
    map: texAshlarStone("#d8d3c8", "#beb8ab", "#424a58", 177, [4, 6]),
    roughness: 0.74,
  });
  const brassMat = makePaintedMetalMat("#e5b248", 0.28);
  const towerRuneMat = applyStylizedToon(
    new THREE.MeshLambertMaterial({
      color: "#5ce1ff",
      emissive: new THREE.Color("#0ea5e9"),
      emissiveIntensity: 1.35,
    }),
  );

  // Stepped masonry plinth, main tower shaft, corner buttresses, cornice & ornate brass spire
  addTerrainBlock("tower_base", 4.8, 1.2, 4.8, ruinStoneMat, 0, 0.6, -18.8, "wall", 0.12);
  addTerrainBlock("tower_body", 3.3, 7.4, 3.3, towerMat, 0, 4.9, -18.8, "wall", 0.14);
  for (const bx of [-1.85, 1.85]) {
    for (const bz of [-17.05, -20.55]) {
      pbrBox(root, 0.58, 7.2, 0.58, columnMat, bx, 4.4, bz, { radius: 0.06 });
    }
  }
  pbrBox(root, 3.9, 0.36, 3.9, ruinStoneMat, 0, 8.6, -18.8, { radius: 0.06 });
  pbrCyl(root, 1.85, 2.08, 0.45, brassMat, 0, 8.95, -18.8, { seg: 12 });
  pbrCyl(root, 0.22, 1.65, 2.5, brassMat, 0, 10.35, -18.8, { seg: 12 });
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), brassMat);
  finial.position.set(0, 11.75, -18.8);
  root.add(finial);

  // Glowing carved portal frame & rune rings
  pbrBox(root, 2.5, 3.1, 0.22, ruinStoneMat, 0, 3.45, -17.12, { radius: 0.04 });
  pbrBox(root, 1.95, 2.55, 0.24, towerRuneMat, 0, 3.4, -17.08, { radius: 0.03, cast: false });
  pbrCyl(root, 1.82, 1.82, 0.24, towerRuneMat, 0, 6.4, -18.8, { seg: 16 });
  const towerLight = addPbrPointLight(root, "#38bdf8", 3.5, 14, 0, 4.5, -16.4);

  const towerBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.75, 26, 16),
    new THREE.MeshBasicMaterial({
      color: "#7dd3fc",
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  towerBeam.position.set(0, 21.5, -18.8);
  towerBeam.visible = false;
  markNoInk(towerBeam);
  root.add(towerBeam);

  const darkPitMat = new THREE.MeshBasicMaterial({ color: "#15192e" });
  pbrBox(root, 2.2, 0.1, 2.6, darkPitMat, 0, -0.02, -14.6, { cast: false, recv: false });
  for (let s = 0; s < 5; s++) {
    pbrBox(root, 1.9, 0.22, 0.48, ruinStoneMat, 0, -0.22 - s * 0.24, -13.6 - s * 0.44, { radius: 0.03 });
  }
  const hatchMesh = pbrBox(root, 2.45, 0.22, 2.85, ruinStoneMat, 0, 0.08, -14.6, { radius: 0.05 });
  const runeRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.24, 32), towerRuneMat);
  runeRing.rotation.x = -Math.PI / 2;
  runeRing.position.set(0, 0.085, -12.6);
  markNoInk(runeRing);
  root.add(runeRing);

  interactables.push({
    id: "tower_rune_1",
    kind: "tower_rune",
    label: "Activate Ancient Tower",
    pos: [0, 0.5, -12.6],
    radius: 2.0,
    requiredGrav: -1,
    activated: false,
  });

  const sharedFlowerMats = {
    stoneMat: pbrStd("#d8cbb8", { roughness: 0.82 }),
    stemMat: pbrStd("#349452", { roughness: 0.68 }),
    coreMat: pbrGold("#ffe478", 0.25),
  };
  const f1 = makeGlowingFlower(root, -3.6, 0, -14.2, "#60a5fa", "#38bdf8", false, sharedFlowerMats);
  const f2 = makeGlowingFlower(root, 3.6, 0, -14.2, "#60a5fa", "#38bdf8", false, sharedFlowerMats);
  const f3 = makeGlowingFlower(root, -3.2, 0, -16.8, "#60a5fa", "#38bdf8", false, sharedFlowerMats);
  const f4 = makeGlowingFlower(root, 3.2, 0, -16.8, "#60a5fa", "#38bdf8", false, sharedFlowerMats);
  const courtyardFlowers = [f1, f2, f3, f4].map((cf) => {
    cf.mat.emissiveIntensity = 0.4;
    return cf;
  });

  // ---- 9. Subterranean Ancient Machine Chamber ----
  const chamber = new THREE.Group();
  chamber.position.set(0, -13.0, -18.8);
  const darkVaultMat = pbrStd("#2d3452", { roughness: 0.82, metalness: 0.18 });
  pbrCyl(chamber, 6.2, 6.2, 0.4, darkVaultMat, 0, -2.2, 0, { seg: 20 });
  pbrCyl(chamber, 6.5, 6.5, 5.2, darkVaultMat, 0, 0.4, -3.0, { seg: 16 });
  const machineCoreMat = new THREE.MeshLambertMaterial({
    color: "#5ce1ff",
    emissive: new THREE.Color("#0ea5e9"),
    emissiveIntensity: 2.0,
  });
  const coreSphere = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 1), machineCoreMat);
  coreSphere.position.set(0, 0.2, 0);
  chamber.add(coreSphere);
  const machineLight = addPbrPointLight(chamber, "#38bdf8", 6.5, 18, 0, 0.6, 1.5);

  const g1 = buildGear(2.1, 12, 0.35, brassMat);
  g1.position.set(-2.3, 0.6, -0.4);
  const g2 = buildGear(1.5, 10, 0.35, brassMat);
  g2.position.set(2.1, -0.1, -0.3);
  const g3 = buildGear(2.8, 16, 0.3, brassMat);
  g3.position.set(0, 1.8, -1.2);
  chamber.add(g1, g2, g3);
  const machineGears = [g1, g2, g3];
  chamber.visible = false;
  root.add(chamber);
  machineLight.visible = false;
  machineLight.intensity = 0;

  // ---- 10. Sky Rift, Floating Rocks & 3-Tone Painted Puffy Clouds (NOINK) ----
  const skyCrackGroup = new THREE.Group();
  skyCrackGroup.position.set(0, 21.0, -24.0);
  const skyCrackMat = new THREE.MeshBasicMaterial({
    color: "#7dd3fc",
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 5; i++) {
    const bolt = new THREE.Mesh(new THREE.PlaneGeometry(5.5 - i * 0.6, 0.42), skyCrackMat);
    bolt.position.set((i - 2) * 3.2, Math.sin(i * 1.4) * 1.6, 0);
    bolt.rotation.z = (i % 2 === 0 ? 1 : -1) * (0.28 + i * 0.08);
    skyCrackGroup.add(bolt);
  }
  markNoInk(skyCrackGroup);
  root.add(skyCrackGroup);

  const floatingRocks: { mesh: THREE.Mesh; basePos: [number, number, number]; speed: number }[] = [];
  const rockCoords: [number, number, number][] = [
    [-9.5, 5.2, -5.0],
    [9.2, 6.4, -4.5],
    [-8.4, 7.6, -12.0],
    [8.8, 8.2, -13.5],
    [-4.5, 9.5, -22.0],
    [5.2, 10.4, -22.5],
    [-11.0, 3.8, 2.0],
    [10.8, 4.4, 3.5],
  ];
  rockCoords.forEach((bp, idx) => {
    const rMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65 + (idx % 3) * 0.3, 0), mountainRockMat);
    rMesh.position.set(...bp);
    root.add(rMesh);
    floatingRocks.push({ mesh: rMesh, basePos: bp, speed: 0.9 + (idx % 4) * 0.35 });
  });

  // Reference 3-tone puffy clouds with cool lavender undersides (tagged NOINK)
  const clouds = addPuffyCloudCluster(root, [
    [-22, 22, -38, 12],
    [20, 24, -42, 13],
    [0, 26, -54, 15],
    [-34, 19, -8, 10],
    [34, 20, -6, 11],
    [-12, 21, -72, 16],
    [18, 22, -76, 15],
  ]);

  // ---- 11. Collectible Memory Orbs (HDR Bloom > 1.6) ----
  const orbs: MemoryOrb[] = [
    { id: "orb_1", pos: [3.8, 1.55, 8.8], collected: false },
    { id: "orb_2", pos: [0.0, 4.9, -3.4], collected: false },
    { id: "orb_3", pos: [3.6, 1.05, -11.5], collected: false },
  ];
  const orbMat = new THREE.MeshLambertMaterial({
    color: "#fef08a",
    emissive: new THREE.Color("#facc15"),
    emissiveIntensity: 1.85,
  });
  for (const orb of orbs) {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 1), orbMat);
    m.position.set(...orb.pos);
    addGlowHalo(m, 0, 0, 0, "#fde047", 1.3, 0.65);
    root.add(m);
    orbMeshes.set(orb.id, m);
  }

  // Lush 3D wind-swaying grass tufts & meadow wildflowers (2 InstancedMesh draw calls!)
  addStylizedGrassField(
    root,
    [
      { minX: -7.8, maxX: 7.8, minZ: 3.2, maxZ: 15.2, y: 0.0, avoidX: [-1.8, 1.8] },
      { minX: -7.8, maxX: 7.8, minZ: -22.5, maxZ: -7.4, y: 0.0, avoidX: [-2.4, 2.4] },
    ],
    { count: 210, flowerCount: 54, seed: 101 },
  );

  // ---- 12. Checkpoints ----
  const checkpoints: Checkpoint[] = [
    { id: "cp_spawn", label: "Forest Clearing", pos: [0, 0, 12.2], gravDir: -1, yaw: Math.PI },
    { id: "cp_flower", label: "Gravity Flower", pos: [-1.2, 0, 4.2], gravDir: -1, yaw: Math.PI },
    { id: "cp_canyon", label: "Far Canyon Cliff", pos: [0, 0, -8.8], gravDir: -1, yaw: Math.PI },
  ];

  // Batch static cliffs, trees, chests, ruins, lanterns, and pillars by material (~180 -> ~25 draw calls!)
  mergeStaticMeshesByMaterial(root, [
    flower.group,
    restore.group,
    pulseRing,
    padRim,
    launchPad,
    ...gravityLiftRings,
    gravityUpArrow,
    towerBeam,
    hatchMesh,
    runeRing,
    ...courtyardFlowers.map((cf) => cf.head),
    chamber,
    skyCrackGroup,
    ...floatingRocks.map((fr) => fr.mesh),
    ...orbMeshes.values(),
    river,
    waterfallMesh,
  ]);
  const updatePetals = flowerTrail(root);
  inlay(root, "flower", 3.7, -1.4, 6.175, 3.55, "#45faff");
  inlay(root, "flower", 3.2, 0, 6.175, -3.4, "#45faff");
  inlay(root, "flower", 3.3, 0, 6.175, -8.75, "#ffdf70");

  // ---- Animation Update Loop ----
  const update = (
    timeSec: number,
    _gravDir: -1 | 1,
    pulseAge: number,
    cutsceneT: number,
    openingAnomaly: number,
  ) => {
    updatePetals(timeSec, _gravDir > 0);
    waterfallTex.offset.y = -(timeSec * 0.85) % 1;
    riverTex.offset.x = (timeSec * 0.12) % 1;

    flower.group.children[4].rotation.y = timeSec * 0.7;
    const pulse = Math.sin(timeSec * 2.8);
    flower.mat.emissiveIntensity = .82 + pulse * .12;
    flowerLight.intensity = 2.4 + pulse * .45;

    // Animate rising holographic rings & upward arrow above Gravity Reversal Pad
    for (let idx = 0; idx < gravityLiftRings.length; idx++) {
      const gr = gravityLiftRings[idx];
      const cyc = (timeSec * 0.65 + idx * 0.5) % 1;
      gr.position.y = 0.22 + cyc * 1.45;
      const sc = 1.0 - cyc * 0.26;
      gr.scale.setScalar(sc);
      (gr.material as THREE.MeshBasicMaterial).opacity = Math.sin(cyc * Math.PI) * 0.78;
    }
    gravityUpArrow.position.y = 2.08 + Math.sin(timeSec * 3.4) * 0.13;
    gravityUpArrow.rotation.y = timeSec * 1.6;
    padHaloMat.emissiveIntensity = 1.55 + Math.sin(timeSec * 3.6) * 0.35;

    restore.group.children[4].rotation.y = -timeSec * 0.9;
    restore.mat.emissiveIntensity = 1.45 + Math.sin(timeSec * 3.1) * 0.2;

    if (chamber.visible) {
      const gearSpeed = 0.6 + openingAnomaly * 2.8;
      machineGears[0].rotation.z = timeSec * gearSpeed;
      machineGears[1].rotation.z = -timeSec * gearSpeed * 1.4;
      machineGears[2].rotation.z = timeSec * gearSpeed * 0.75;
      machineCoreMat.emissiveIntensity = 1.8 + Math.sin(timeSec * 4.0) * 0.45 + openingAnomaly * 2.0;
      machineLight.visible = true;
      machineLight.intensity = 6.0 + openingAnomaly * 8.0;
    } else if (machineLight.visible) {
      machineLight.visible = false;
      machineLight.intensity = 0;
    }

    const targetCrackOpacity = Math.max(0.18, openingAnomaly * 0.92);
    if (Math.abs(skyCrackMat.opacity - targetCrackOpacity) > 0.001) {
      skyCrackMat.opacity = targetCrackOpacity;
    }
    const lift = openingAnomaly * 3.2;
    for (let idx = 0; idx < floatingRocks.length; idx++) {
      const fr = floatingRocks[idx];
      fr.mesh.position.y = fr.basePos[1] + lift + Math.sin(timeSec * fr.speed + idx) * 0.45;
      fr.mesh.rotation.y = timeSec * 0.35 + idx;
      fr.mesh.rotation.x = timeSec * 0.18;
    }

    for (let idx = 0; idx < clouds.length; idx++) {
      clouds[idx].position.x += Math.sin(timeSec * 0.08 + idx) * 0.005;
    }

    if (pulseAge >= 0 && pulseAge < 0.75) {
      const t = pulseAge / 0.75;
      pulseRing.visible = true;
      pulseRing.scale.setScalar(1 + t * 9.5);
      (pulseRing.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
    } else {
      pulseRing.visible = false;
    }

    for (let idx = 0; idx < orbs.length; idx++) {
      const orb = orbs[idx];
      const m = orbMeshes.get(orb.id);
      if (!m) continue;
      m.visible = !orb.collected;
      if (!orb.collected) {
        m.position.y = orb.pos[1] + Math.sin(timeSec * 2.6 + idx * 1.4) * 0.14;
        m.rotation.y = timeSec * 1.8 + idx;
      }
    }

    if (cutsceneT > 0) {
      for (let idx = 0; idx < courtyardFlowers.length; idx++) {
        const start = 1.8 + idx * 0.45;
        const k = Math.max(0, Math.min(1, (cutsceneT - start) / 0.6));
        courtyardFlowers[idx].mat.emissiveIntensity = 0.4 + k * 1.35;
      }
      const beamK = Math.max(0, Math.min(1, (cutsceneT - 3.8) / 0.8));
      towerBeam.visible = beamK > 0.01;
      (towerBeam.material as THREE.MeshBasicMaterial).opacity = beamK * 0.75;
      towerRuneMat.emissiveIntensity = 1.35 + beamK * 2.4;
      towerLight.intensity = 3.5 + beamK * 11.0;

      const hatchK = Math.max(0, Math.min(1, (cutsceneT - 5.8) / 1.8));
      const smoothHatch = hatchK * hatchK * (3 - 2 * hatchK);
      hatchMesh.position.x = -smoothHatch * 2.75;
    } else {
      hatchMesh.position.x = 0;
      towerBeam.visible = false;
      towerRuneMat.emissiveIntensity = 1.25 + Math.sin(timeSec * 2.2) * 0.2;
    }
  };

  return {
    root,
    camBlockers,
    colliders,
    // Invisible player boundaries shouldn't pull the camera into the hero.
    cameraColliders: colliders.filter(c => !c.id.startsWith("bound_")).concat(lanternVolumes),
    interactables,
    orbs,
    checkpoints,
    orbMeshes,
    flowerGroup: flower.group,
    flowerGlowMat: flower.mat,
    restoreGroup: restore.group,
    pulseRing,
    towerRuneMat,
    towerBeam,
    towerLight,
    courtyardFlowers,
    hatchMesh,
    waterfallTex,
    riverTex,
    machineGears,
    machineCoreMat,
    machineLight,
    skyCrackGroup,
    skyCrackMat,
    floatingRocks,
    clouds,
    update,
    dispose: () => {
      root.traverse(node => { if (node instanceof THREE.InstancedMesh) node.dispose(); });
      disposeObject3D(root);
    },
  };
}

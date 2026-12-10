/**
 * Level 1: The Glowing Flower — MindDoodlers: The Broken World (`src/game/level1.ts`).
 * Upgraded colorful, layered PBR 3D Magical Forest + Subterranean Ancient Machine Chamber
 * + Sky Rift anomalies for the 70s Opening Story & smooth Level 1 gameplay.
 */
import * as THREE from "three";
import {
  addCatenaryWire,
  addPbrPointLight,
  makeCanvasTex,
  makeRoughnessNoiseTex,
  pbrBox,
  pbrBrass,
  pbrCyl,
  pbrGlass,
  pbrGold,
  pbrStd,
  pbrWetGround,
} from "../engine/pbr_kit";
import {
  addBoulderCluster,
  addFoliageTree,
  addTimberFence,
  texCobbleStone,
  texPlankFloor,
} from "../engine/ref_props";
import type { BoxCollider, Checkpoint, Interactable, MemoryOrb } from "./types";

export interface Level1SceneRefs {
  root: THREE.Group;
  /** Only solid terrain/stone slabs for camera collision (excludes leaves, flowers, orbs) */
  camBlockers: THREE.Object3D[];
  colliders: BoxCollider[];
  interactables: Interactable[];
  orbs: MemoryOrb[];
  checkpoints: Checkpoint[];
  orbMeshes: Map<string, THREE.Mesh>;
  flowerGroup: THREE.Group;
  flowerGlowMat: THREE.MeshStandardMaterial;
  restoreGroup: THREE.Group;
  pulseRing: THREE.Mesh;
  towerRuneMat: THREE.MeshStandardMaterial;
  towerBeam: THREE.Mesh;
  towerLight: THREE.PointLight;
  courtyardFlowers: {
    mat: THREE.MeshStandardMaterial;
  }[];
  hatchMesh: THREE.Mesh;
  waterfallTex: THREE.CanvasTexture;
  machineGears: THREE.Group[];
  machineCoreMat: THREE.MeshStandardMaterial;
  machineLight: THREE.PointLight;
  skyCrackGroup: THREE.Group;
  skyCrackMat: THREE.MeshBasicMaterial;
  floatingRocks: { mesh: THREE.Mesh; basePos: [number, number, number]; speed: number }[];
  clouds: THREE.Group[];
  update: (
    timeSec: number,
    gravDir: -1 | 1,
    pulseAge: number,
    cutsceneT: number,
    openingAnomaly: number,
  ) => void;
}

function makeSignTex(title: string, subtitle: string): THREE.CanvasTexture {
  return makeCanvasTex(512, 256, (g, w, h) => {
    g.fillStyle = "#b87f47";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#5c391a";
    g.lineWidth = 14;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = "#2b190d";
    g.font = "900 42px 'Segoe UI', sans-serif";
    g.textAlign = "center";
    g.fillText(title, w / 2, 108);
    g.fillStyle = "#4b2c16";
    g.font = "700 26px 'Segoe UI', sans-serif";
    g.fillText(subtitle, w / 2, 168);
  });
}

function makeMossGrassTex(baseHex = "#4f8d42", accentHex = "#6ab253"): THREE.CanvasTexture {
  return makeCanvasTex(
    512,
    512,
    (g, w, h) => {
      g.fillStyle = baseHex;
      g.fillRect(0, 0, w, h);
      let s = 1337;
      const rnd = () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };
      for (let i = 0; i < 480; i++) {
        g.fillStyle = i % 3 === 0 ? accentHex : i % 2 === 0 ? "#3f7634" : "#80ca62";
        g.globalAlpha = 0.28 + rnd() * 0.36;
        g.beginPath();
        g.ellipse(rnd() * w, rnd() * h, 6 + rnd() * 18, 4 + rnd() * 12, rnd() * Math.PI, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    },
    { repeat: [4, 4] },
  );
}

function makeLaunchPadTex(): THREE.CanvasTexture {
  return makeCanvasTex(256, 256, (g, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    g.clearRect(0, 0, w, h);

    // Clean painted stone sign ring (no glow)
    g.fillStyle = "rgba(30, 41, 59, 0.55)";
    g.beginPath();
    g.arc(cx, cy, 98, 0, Math.PI * 2);
    g.fill();

    g.strokeStyle = "#cbd5e1";
    g.lineWidth = 8;
    g.beginPath();
    g.arc(cx, cy, 94, 0, Math.PI * 2);
    g.stroke();

    g.strokeStyle = "#38bdf8";
    g.lineWidth = 5;
    g.setLineDash([16, 12]);
    g.beginPath();
    g.arc(cx, cy, 72, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);

    // Clean upward chevron sign
    g.strokeStyle = "#f8fafc";
    g.lineWidth = 11;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.beginPath();
    g.moveTo(cx - 28, cy + 16);
    g.lineTo(cx, cy - 18);
    g.lineTo(cx + 28, cy + 16);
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
): {
  group: THREE.Group;
  mat: THREE.MeshStandardMaterial;
} {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (upsideDown) g.rotation.x = Math.PI;

  const stoneMat = pbrStd("#7e838a", { roughness: 0.8 });
  const stemMat = pbrStd("#2d7a47", { roughness: 0.65 });
  const petalMat = new THREE.MeshStandardMaterial({
    color: petalHex,
    emissive: new THREE.Color(emissiveHex),
    emissiveIntensity: 0.28,
    roughness: 0.45,
    metalness: 0.05,
  });

  pbrCyl(g, 0.56, 0.72, 0.24, stoneMat, 0, 0.12, 0, { seg: 10 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 0.75, 8), stemMat);
  stem.position.y = 0.58;
  stem.castShadow = true;
  g.add(stem);

  const head = new THREE.Group();
  head.position.y = 0.96;
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), pbrGold("#ffe478", 0.25));
  head.add(core);

  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), petalMat);
    petal.scale.set(0.75, 0.35, 1.45);
    petal.position.set(Math.sin(ang) * 0.28, 0.04, Math.cos(ang) * 0.28);
    petal.rotation.y = ang;
    petal.rotation.x = -0.25;
    head.add(petal);
  }
  g.add(head);

  parent.add(g);
  return { group: g, mat: petalMat };
}

function addLanternPost(parent: THREE.Group, x: number, y: number, z: number, woodMat: THREE.Material): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  pbrCyl(g, 0.06, 0.08, 1.45, woodMat, 0, 0.72, 0, { seg: 8 });
  pbrBox(g, 0.36, 0.07, 0.08, woodMat, 0.14, 1.38, 0, { radius: 0.02 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: "#fef08a",
    emissive: new THREE.Color("#f59e0b"),
    emissiveIntensity: 0.75,
    roughness: 0.25,
  });
  const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), bulbMat);
  bulb.position.set(0.28, 1.24, 0);
  g.add(bulb);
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
    const h = 3.2 + rnd() * 5.2;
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
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.22, radius * 0.28, thickness * 0.92), mat);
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

  // Shared PBR materials
  const grassMat = pbrStd("#ffffff", {
    map: makeMossGrassTex("#4d8d40", "#6fb854"),
    roughness: 0.85,
    roughnessMap: makeRoughnessNoiseTex(71, 155, 0.3, [4, 4]),
  });
  const cliffRockMat = pbrStd("#ffffff", {
    map: texCobbleStone("#72675a", "#453e36", 55, [3, 4]),
    roughness: 0.88,
    roughnessMap: makeRoughnessNoiseTex(88, 160, 0.4, [3, 3]),
  });
  const cobbleMat = pbrStd("#ffffff", {
    map: texCobbleStone("#948b7c", "#584f44", 42, [4, 4]),
    roughness: 0.72,
  });
  const plankMat = pbrStd("#ffffff", {
    map: texPlankFloor("#b67d47", "#7c4c24", 12, [2, 2]),
    roughness: 0.76,
  });
  const ruinStoneMat = pbrStd("#ffffff", {
    map: texCobbleStone("#73818f", "#44505c", 95, [3, 3]),
    roughness: 0.78,
  });
  const mountainRockMat = new THREE.MeshStandardMaterial({
    color: "#6b655c",
    roughness: 0.92,
    flatShading: true,
  });

  // ---- 1. Near Forest Meadow (Spawn Clearing: z = +2.5 .. +16.5, top y = 0) ----
  addTerrainBlock("near_cliff", 17.0, 6.0, 14.0, cliffRockMat, 0, -3.15, 9.5, "ground", 0.25);
  const nearGrass = pbrBox(root, 17.2, 0.36, 14.2, grassMat, 0, -0.17, 9.5, { radius: 0.14 });
  camBlockers.push(nearGrass);

  colliders.push(
    { id: "bound_south", minX: -9, maxX: 9, minY: -2, maxY: 12, minZ: 16.0, maxZ: 17.5, kind: "wall", active: true },
    { id: "bound_west_near", minX: -9.5, maxX: -8.0, minY: -2, maxY: 12, minZ: 2.5, maxZ: 16.5, kind: "wall", active: true },
    { id: "bound_east_near", minX: 8.0, maxX: 9.5, minY: -2, maxY: 12, minZ: 2.5, maxZ: 16.5, kind: "wall", active: true },
  );

  // Cobble path & lantern posts
  pbrBox(root, 2.5, 0.06, 9.5, cobbleMat, 0, 0.01, 8.2, { radius: 0.02, cast: false });
  pbrBox(root, 3.6, 0.06, 2.0, cobbleMat, -1.7, 0.01, 4.2, { radius: 0.02, cast: false });
  addLanternPost(root, 1.5, 0, 10.6, plankMat);
  addLanternPost(root, -1.6, 0, 2.9, plankMat);

  // Wooden signpost at clearing
  pbrCyl(root, 0.07, 0.09, 1.35, plankMat, 2.3, 0.67, 10.6);
  const signMat = pbrStd("#ffffff", { map: makeSignTex("ANCIENT TOWER", "CROSS THE CANYON →"), roughness: 0.7 });
  pbrBox(root, 1.35, 0.65, 0.08, signMat, 2.3, 1.25, 10.6, { ry: -0.35, radius: 0.02 });

  // Cozy wooden fence & climbing crate
  addTimberFence(root, -6.5, 12.6, -3.2, 13.0, 3, 0.95);
  addTimberFence(root, 3.2, 12.8, 6.5, 12.2, 3, 0.95);
  addTerrainBlock("spawn_crate", 0.95, 0.95, 0.95, plankMat, 3.8, 0.475, 8.8, "crate", 0.06, false);

  // Trees & boulders placed outside camera orbit paths so nothing blocks the screen
  addFoliageTree(root, -6.8, 12.8, { height: 5.0, crownScale: 1.2, seed: 11, leafColor: "#48863d" });
  addFoliageTree(root, -7.2, 6.4, { height: 4.5, crownScale: 1.1, seed: 12, leafColor: "#3e7838" });
  addFoliageTree(root, 6.6, 12.2, { height: 4.8, crownScale: 1.15, seed: 13, leafColor: "#509242" });
  addFoliageTree(root, 7.0, 5.2, { height: 4.3, crownScale: 1.05, seed: 14, leafColor: "#3d7a36" });
  addBoulderCluster(root, -6.4, 9.5, 1.15, "#7e766b", 21);
  addBoulderCluster(root, 6.2, 8.2, 1.0, "#756d63", 22);

  // ---- 2. Deep Canyon, Sculpted Cliffs & Waterfall River (z = -6.5 .. +2.5) ----
  const canyonFloorMat = pbrWetGround("#483e35", 301, [6, 4]);
  const canyonFloor = new THREE.Mesh(new THREE.PlaneGeometry(48, 30), canyonFloorMat);
  canyonFloor.rotation.x = -Math.PI / 2;
  canyonFloor.position.set(0, -5.8, -2);
  canyonFloor.receiveShadow = true;
  root.add(canyonFloor);

  const riverMat = pbrGlass("#3ca6c9", { opacity: 0.68, roughness: 0.08, ior: 1.33, seed: 204 });
  const river = new THREE.Mesh(new THREE.BoxGeometry(42, 0.14, 8.6), riverMat);
  river.position.set(0, -5.2, -2.0);
  root.add(river);

  // Dramatic waterfall + foam pool on the east cliff
  const waterfallTex = makeCanvasTex(
    256,
    512,
    (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, "#3ca3cc");
      gr.addColorStop(0.5, "#a5f3fc");
      gr.addColorStop(1, "#3ca3cc");
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(255,255,255,0.48)";
      for (let i = 0; i < 48; i++) {
        g.fillRect((i * 37) % w, (i * 71) % h, 9, 58);
      }
    },
    { repeat: [1, 2] },
  );
  const waterfallMat = new THREE.MeshStandardMaterial({
    map: waterfallTex,
    emissive: new THREE.Color("#2b8eb5"),
    emissiveIntensity: 0.35,
    roughness: 0.15,
    transparent: true,
    opacity: 0.88,
  });
  const waterfallMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 9.6), waterfallMat);
  waterfallMesh.position.set(11.0, -0.8, -2.0);
  waterfallMesh.rotation.y = -Math.PI / 2;
  root.add(waterfallMesh);

  // Sculpted mossy cliff ridges replacing flat brown box walls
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

  // ---- 4. Checkpoint A: Blue Gravity Flower + Clean Ground Sign Mark (under overhead_1) ----
  const flower = makeGlowingFlower(root, -2.6, 0.0, 4.0, "#38bdf8", "#0ea5e9", false);

  // Clean painted ground sign circle directly beneath safe center of overhead_1 (-1.4, 3.6) — no glow
  const launchPad = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 2.2),
    new THREE.MeshBasicMaterial({
      map: makeLaunchPadTex(),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  launchPad.rotation.x = -Math.PI / 2;
  launchPad.position.set(-1.4, 0.04, 3.6);
  root.add(launchPad);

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
  root.add(pulseRing);

  // ---- 5. Generous Overhead Inverted Ruin Platforms (Ceiling walkable underside at y = 6.2!) ----
  const cyanMossMat = new THREE.MeshStandardMaterial({
    color: "#38bdf8",
    emissive: new THREE.Color("#0284c7"),
    emissiveIntensity: 1.05,
    roughness: 0.32,
  });

  // Platform O1: Wide catching arch directly over the Gravity Flower clearing (x: -5.2..+4.0, z: -0.5..+6.1)
  addTerrainBlock("overhead_1", 9.2, 1.1, 6.6, ruinStoneMat, -0.6, 6.75, 2.8, "overhead", 0.18);
  pbrBox(root, 8.6, 0.12, 0.28, cyanMossMat, -0.6, 6.18, 5.8, { radius: 0.04, cast: false });
  pbrBox(root, 8.6, 0.12, 0.28, cyanMossMat, -0.6, 6.18, -0.2, { radius: 0.04, cast: false });

  // Platform O2: Mid-canyon floating stepping slab
  addTerrainBlock("overhead_2", 5.2, 1.0, 3.8, ruinStoneMat, 0.0, 6.7, -3.4, "overhead", 0.16);
  pbrBox(root, 4.6, 0.12, 0.24, cyanMossMat, 0.0, 6.18, -3.4, { radius: 0.04, cast: false });

  // Platform O3: Far-side sky arch above far cliff
  addTerrainBlock("overhead_3", 7.4, 1.1, 5.0, ruinStoneMat, 0.0, 6.75, -8.9, "overhead", 0.18);
  pbrBox(root, 6.8, 0.12, 0.28, cyanMossMat, 0.0, 6.18, -6.7, { radius: 0.04, cast: false });

  // Support pillars flanking the sky arches
  for (const [px, pz] of [[-5.6, 4.4], [4.5, 4.4], [-4.8, -9.2], [4.8, -9.2]] as const) {
    const pil = pbrBox(root, 1.15, 7.4, 1.15, ruinStoneMat, px, 3.6, pz, { radius: 0.12 });
    camBlockers.push(pil);
  }

  // ---- 6. Checkpoint B: Golden Gravity Restore Crystal ----
  const restore = makeGlowingFlower(root, 0.0, 6.2, -9.6, "#fbbf24", "#f59e0b", true);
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

  pbrBox(root, 3.0, 0.06, 9.8, cobbleMat, 0, 0.01, -11.4, { radius: 0.02, cast: false });
  addLanternPost(root, -1.7, 0, -8.5, plankMat);
  addLanternPost(root, 1.7, 0, -8.5, plankMat);

  // Courtyard trees kept wide so Orb #3 & Tower view are completely unobstructed
  addFoliageTree(root, -6.9, -9.8, { height: 4.8, crownScale: 1.1, seed: 31, leafColor: "#46833c" });
  addFoliageTree(root, 7.0, -10.8, { height: 4.9, crownScale: 1.1, seed: 32, leafColor: "#4f8f41" });
  addFoliageTree(root, -6.5, -18.8, { height: 5.2, crownScale: 1.2, seed: 33, leafColor: "#3c7435" });
  addFoliageTree(root, 6.7, -18.8, { height: 4.9, crownScale: 1.15, seed: 34, leafColor: "#48863d" });
  addBoulderCluster(root, 5.4, -14.0, 1.0, "#726c64", 35);
  addBoulderCluster(root, -5.6, -14.2, 1.0, "#6a645d", 36);

  // ---- 8. The Ancient Tower & Secret Underground Passage ----
  const towerMat = pbrStd("#ffffff", {
    map: texCobbleStone("#657180", "#3a434f", 177, [4, 6]),
    roughness: 0.72,
  });
  const brassMat = pbrBrass("#d6a545", 0.3);
  const towerRuneMat = new THREE.MeshStandardMaterial({
    color: "#38bdf8",
    emissive: new THREE.Color("#0ea5e9"),
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });

  addTerrainBlock("tower_base", 4.6, 1.2, 4.6, ruinStoneMat, 0, 0.6, -18.8, "wall", 0.16);
  addTerrainBlock("tower_body", 3.2, 7.2, 3.2, towerMat, 0, 4.8, -18.8, "wall", 0.2);
  pbrCyl(root, 1.85, 2.05, 0.45, brassMat, 0, 8.5, -18.8, { seg: 12 });
  pbrCyl(root, 0.18, 1.55, 2.3, brassMat, 0, 9.8, -18.8, { seg: 12 });
  pbrBox(root, 2.2, 2.8, 0.16, towerRuneMat, 0, 3.4, -17.16, { radius: 0.04, cast: false });
  pbrCyl(root, 1.72, 1.72, 0.22, towerRuneMat, 0, 6.2, -18.8, { seg: 16 });
  const towerLight = addPbrPointLight(root, "#38bdf8", 3.5, 14, 0, 4.5, -16.6);

  const towerBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.75, 26, 16),
    new THREE.MeshBasicMaterial({
      color: "#67e8f9",
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  towerBeam.position.set(0, 21.5, -18.8);
  towerBeam.visible = false;
  root.add(towerBeam);

  const darkPitMat = new THREE.MeshBasicMaterial({ color: "#090d16" });
  pbrBox(root, 2.2, 0.1, 2.6, darkPitMat, 0, -0.02, -14.6, { cast: false, recv: false });
  for (let s = 0; s < 5; s++) {
    pbrBox(root, 1.9, 0.22, 0.48, ruinStoneMat, 0, -0.22 - s * 0.24, -13.6 - s * 0.44, { radius: 0.03 });
  }
  const hatchMesh = pbrBox(root, 2.45, 0.22, 2.85, ruinStoneMat, 0, 0.08, -14.6, { radius: 0.05 });
  const runeRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.2, 32), towerRuneMat);
  runeRing.rotation.x = -Math.PI / 2;
  runeRing.position.set(0, 0.05, -12.6);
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

  // Courtyard flowers placed comfortably to the sides
  const f1 = makeGlowingFlower(root, -3.6, 0, -14.2, "#60a5fa", "#38bdf8", false);
  const f2 = makeGlowingFlower(root, 3.6, 0, -14.2, "#60a5fa", "#38bdf8", false);
  const f3 = makeGlowingFlower(root, -3.2, 0, -16.8, "#60a5fa", "#38bdf8", false);
  const f4 = makeGlowingFlower(root, 3.2, 0, -16.8, "#60a5fa", "#38bdf8", false);
  const courtyardFlowers = [f1, f2, f3, f4].map((cf) => {
    cf.mat.emissiveIntensity = 0.15;
    return cf;
  });

  // ---- 9. Subterranean Ancient Machine Chamber (y = -13, z = -18.8, for 70s Opening Story!) ----
  const chamber = new THREE.Group();
  chamber.position.set(0, -13.0, -18.8);
  const darkVaultMat = pbrStd("#222838", { roughness: 0.85, metalness: 0.2 });
  pbrCyl(chamber, 6.2, 6.2, 0.4, darkVaultMat, 0, -2.2, 0, { seg: 20 });
  pbrCyl(chamber, 6.5, 6.5, 5.2, darkVaultMat, 0, 0.4, -3.0, { seg: 16 });
  const machineCoreMat = new THREE.MeshStandardMaterial({
    color: "#38bdf8",
    emissive: new THREE.Color("#0284c7"),
    emissiveIntensity: 1.8,
    roughness: 0.15,
    metalness: 0.3,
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
  machineLight.intensity = 0;

  // ---- 10. Sky Rift & Floating Anomalies (for Opening Story + Distant Atmosphere) ----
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
    rMesh.castShadow = true;
    root.add(rMesh);
    floatingRocks.push({ mesh: rMesh, basePos: bp, speed: 0.9 + (idx % 4) * 0.35 });
  });

  // Stylized soft white clouds
  const clouds: THREE.Group[] = [];
  const cloudMat = new THREE.MeshStandardMaterial({ color: "#fbf8f1", roughness: 0.95, metalness: 0 });
  const cloudSpots: [number, number, number][] = [
    [-18, 20, -28],
    [16, 22, -32],
    [0, 24, -44],
    [-26, 18, 4],
    [26, 19, 6],
  ];
  for (const [cx, cy, cz] of cloudSpots) {
    const cg = new THREE.Group();
    cg.position.set(cx, cy, cz);
    for (let j = 0; j < 3; j++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(2.2 - j * 0.35, 10, 8), cloudMat);
      puff.scale.set(1.5, 0.72, 1.0);
      puff.position.set((j - 1) * 2.1, (j % 2) * 0.45, 0);
      cg.add(puff);
    }
    root.add(cg);
    clouds.push(cg);
  }

  // ---- 11. Collectible Memory Orbs ----
  const orbs: MemoryOrb[] = [
    { id: "orb_1", pos: [3.8, 1.55, 8.8], collected: false },
    { id: "orb_2", pos: [0.0, 4.9, -3.4], collected: false },
    { id: "orb_3", pos: [3.6, 1.05, -11.5], collected: false },
  ];
  const orbMat = new THREE.MeshStandardMaterial({
    color: "#fde047",
    emissive: new THREE.Color("#facc15"),
    emissiveIntensity: 1.6,
    roughness: 0.15,
    metalness: 0.4,
  });
  for (const orb of orbs) {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 1), orbMat);
    m.position.set(...orb.pos);
    m.castShadow = true;
    root.add(m);
    orbMeshes.set(orb.id, m);
  }

  // ---- 12. Checkpoints ----
  const checkpoints: Checkpoint[] = [
    { id: "cp_spawn", label: "Forest Clearing", pos: [0, 0, 12.2], gravDir: -1, yaw: Math.PI },
    { id: "cp_flower", label: "Gravity Flower", pos: [-1.2, 0, 4.2], gravDir: -1, yaw: Math.PI },
    { id: "cp_canyon", label: "Far Canyon Cliff", pos: [0, 0, -8.8], gravDir: -1, yaw: Math.PI },
  ];

  // ---- Animation Update Loop ----
  const update = (
    timeSec: number,
    gravDir: -1 | 1,
    pulseAge: number,
    cutsceneT: number,
    openingAnomaly: number,
  ) => {
    waterfallTex.offset.y = -(timeSec * 0.85) % 1;

    flower.group.children[2].rotation.y = timeSec * 0.7;
    flower.mat.emissiveIntensity = 0.28;

    restore.group.children[2].rotation.y = -timeSec * 0.9;
    restore.mat.emissiveIntensity = 0.35;

    // Gears in subterranean machine chamber spin faster during anomaly
    const gearSpeed = 0.6 + openingAnomaly * 2.8;
    machineGears[0].rotation.z = timeSec * gearSpeed;
    machineGears[1].rotation.z = -timeSec * gearSpeed * 1.4;
    machineGears[2].rotation.z = timeSec * gearSpeed * 0.75;
    machineCoreMat.emissiveIntensity = 1.6 + Math.sin(timeSec * 4.0) * 0.45 + openingAnomaly * 2.0;
    machineLight.intensity = 6.0 + openingAnomaly * 8.0;

    // Sky crack & floating boulders
    skyCrackMat.opacity = Math.max(0.18, openingAnomaly * 0.92);
    floatingRocks.forEach((fr, idx) => {
      const lift = openingAnomaly * 3.2;
      fr.mesh.position.y = fr.basePos[1] + lift + Math.sin(timeSec * fr.speed + idx) * 0.45;
      fr.mesh.rotation.y = timeSec * 0.35 + idx;
      fr.mesh.rotation.x = timeSec * 0.18;
    });

    clouds.forEach((cg, idx) => {
      cg.position.x += Math.sin(timeSec * 0.08 + idx) * 0.004;
    });

    if (pulseAge >= 0 && pulseAge < 0.75) {
      const t = pulseAge / 0.75;
      pulseRing.visible = true;
      pulseRing.scale.setScalar(1 + t * 9.5);
      (pulseRing.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
    } else {
      pulseRing.visible = false;
    }

    orbs.forEach((orb, idx) => {
      const m = orbMeshes.get(orb.id);
      if (!m) return;
      m.visible = !orb.collected;
      if (!orb.collected) {
        m.position.y = orb.pos[1] + Math.sin(timeSec * 2.6 + idx * 1.4) * 0.14;
        m.rotation.y = timeSec * 1.8 + idx;
      }
    });

    if (cutsceneT > 0) {
      courtyardFlowers.forEach((cf, idx) => {
        const start = 1.8 + idx * 0.45;
        const k = Math.max(0, Math.min(1, (cutsceneT - start) / 0.6));
        cf.mat.emissiveIntensity = 0.15 + k * 0.85;
      });
      const beamK = Math.max(0, Math.min(1, (cutsceneT - 3.8) / 0.8));
      towerBeam.visible = beamK > 0.01;
      (towerBeam.material as THREE.MeshBasicMaterial).opacity = beamK * 0.75;
      towerRuneMat.emissiveIntensity = 0.45 + beamK * 2.4;
      towerLight.intensity = 3.5 + beamK * 11.0;

      const hatchK = Math.max(0, Math.min(1, (cutsceneT - 5.8) / 1.8));
      const smoothHatch = hatchK * hatchK * (3 - 2 * hatchK);
      hatchMesh.position.x = -smoothHatch * 2.75;
    } else {
      hatchMesh.position.x = 0;
      towerBeam.visible = false;
      towerRuneMat.emissiveIntensity = 0.5 + Math.sin(timeSec * 2.2) * 0.15;
    }
  };

  return {
    root,
    camBlockers,
    colliders,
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
    machineGears,
    machineCoreMat,
    machineLight,
    skyCrackGroup,
    skyCrackMat,
    floatingRocks,
    clouds,
    update,
  };
}

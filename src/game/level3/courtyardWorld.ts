/**
 * Level 3 Scene A — Clockwork Courtyard & Fractured Gravity Bridge (`src/game/level3/courtyardWorld.ts`).
 *
 * Open-air cliffside cobblestone plaza framing the colossal crimson Clock Tower straight ahead:
 *  - Two ancient brass Pendulum Relays (West & East) restore the 4-slab floating Gravity Bridge
 *  - Half-timbered watch-cottages, stylized trees, floating sky spires & puffy clouds
 *  - Zero extra PointLights (uses sun + hemi + emissive runes + shader accent)
 *  - Batched static geometry via `mergeStaticMeshesByMaterial` for smooth 30 FPS mobile play
 */
import * as THREE from "three";
import { makeCanvasTex, pbrBox, pbrCyl, pbrStd } from "../../engine/pbr_kit";
import { disposeObject3D, markNoInk, mergeStaticMeshesByMaterial } from "../../engine/style_core";
import {
  addDistantFloatingPillars,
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
} from "../../engine/stylized_kit";
import type { BoxCollider } from "../types";
import { COURTYARD_RELAYS, TOWER_GATE_POS } from "./level3Logic";

export interface CourtyardWorldBuild {
  root: THREE.Group;
  colliders: BoxCollider[];
  camBlockers: THREE.Object3D[];
  bridgeColliders: BoxCollider[];
  update: (
    timeSec: number,
    dt: number,
    opts: {
      activatedRelays: ReadonlySet<string>;
      bridgeRestored: boolean;
      towerShockRadius: number;
    },
  ) => void;
  dispose: () => void;
}

function makeClockFaceTexture(): THREE.CanvasTexture {
  return makeCanvasTex(512, 512, (g, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const r = w * 0.45;
    g.clearRect(0, 0, w, h);

    // Warm ivory dial with subtle crimson corrupted rim glow
    const bg = g.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
    bg.addColorStop(0, "#fff4d6");
    bg.addColorStop(0.75, "#f3d5a5");
    bg.addColorStop(1, "#dc2626");
    g.fillStyle = bg;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();

    // Outer brass/ink bezel
    g.strokeStyle = "#241720";
    g.lineWidth = 14;
    g.stroke();

    // 12 bold Roman-style hour ticks
    g.strokeStyle = "#241720";
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const inner = i % 3 === 0 ? r * 0.68 : r * 0.78;
      g.lineWidth = i % 3 === 0 ? 12 : 7;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      g.lineTo(cx + Math.cos(a) * (r * 0.91), cy + Math.sin(a) * (r * 0.91));
      g.stroke();
    }

    // Inner brass gear ring
    g.strokeStyle = "#b45309";
    g.lineWidth = 6;
    g.beginPath();
    g.arc(cx, cy, r * 0.46, 0, Math.PI * 2);
    g.stroke();
  });
}

export function buildCourtyardWorld(): CourtyardWorldBuild {
  const root = new THREE.Group();
  const colliders: BoxCollider[] = [];
  const camBlockers: THREE.Object3D[] = [];
  const pool = createStylizedPool();

  const stoneTex = texAshlarStone("#d8cec0", "#c2b5a2", "#473e39", 61, [5, 5]);
  const grassTex = texPaintedGrass("#629b38", "#75b244", "#4a7c28", 131, [4, 4]);
  const woodTex = texPaintedPlanks("#b87c45", "#a36834", "#2a1912", 29, [2, 2]);
  const stoneMat = pbrStd("#ffffff", { map: stoneTex, roughness: 0.86 });
  const darkStoneMat = pbrStd("#565c72", { roughness: 0.88 });
  const grassMat = pbrStd("#ffffff", { map: grassTex, roughness: 0.9 });
  const woodMat = pbrStd("#ffffff", { map: woodTex, roughness: 0.82 });
  const brassMat = makePaintedMetalMat("#e0aa42", 0.28);
  const ironMat = makePaintedMetalMat("#3e4658", 0.4);
  const winGlowMat = new THREE.MeshLambertMaterial({ color: "#fef3c7", emissive: new THREE.Color("#f59e0b"), emissiveIntensity: 0.9 });
  const crimsonMat = new THREE.MeshLambertMaterial({ color: "#f87171", emissive: new THREE.Color("#dc2626"), emissiveIntensity: 1.85 });
  const cyanMat = new THREE.MeshLambertMaterial({ color: "#7dd3fc", emissive: new THREE.Color("#0284c7"), emissiveIntensity: 1.75 });

  // ---- 1. Main Courtyard Cliff Plaza (y = 0, x = -15..15, z = -4.5..14.5) ----
  pbrBox(root, 30, 1.4, 19, stoneMat, 0, -0.7, 5.0, { radius: 0.08, cast: false });
  // Tapered cliff underside so floating courtyard feels monumental above the clouds
  const cliffUnder = new THREE.Mesh(new THREE.CylinderGeometry(16.5, 5.5, 14, 10), darkStoneMat);
  cliffUnder.position.set(0, -8.3, 5.0);
  root.add(cliffUnder);

  colliders.push({
    id: "courtyard_floor",
    minX: -15.0,
    maxX: 15.0,
    minY: -2.0,
    maxY: 0.0,
    minZ: -4.5,
    maxZ: 14.5,
    kind: "ground",
  });

  // Flanking meadow lawns & stone planters framing the cobblestone square
  pbrBox(root, 7.2, 0.28, 12.0, grassMat, -10.8, 0.14, 6.2, { radius: 0.05, cast: false });
  pbrBox(root, 7.2, 0.28, 12.0, grassMat, 10.8, 0.14, 6.2, { radius: 0.05, cast: false });

  // Low carved perimeter stone balustrades (open vista to sky & tower)
  const addRail = (id: string, x: number, z: number, w: number, d: number) => {
    pbrBox(root, w, 1.05, d, darkStoneMat, x, 0.52, z, { radius: 0.05 });
    pbrBox(root, w + 0.12, 0.16, d + 0.12, brassMat, x, 1.08, z, { radius: 0.02 });
    colliders.push({
      id,
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minY: 0,
      maxY: 2.2,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5,
      kind: "wall",
    });
  };
  addRail("rail_south", 0, 14.2, 29.2, 0.7);
  addRail("rail_west", -14.6, 5.0, 0.7, 18.8);
  addRail("rail_east", 14.6, 5.0, 0.7, 18.8);
  addRail("rail_north_w", -9.2, -4.2, 10.8, 0.7);
  addRail("rail_north_e", 9.2, -4.2, 10.8, 0.7);

  // Ornamental entry stone arch & cottages flanking courtyard flanks
  addReferenceCottage(root, -11.4, 0.26, 9.8, 0.62, { roofColor: "slate", awningColor: "#0284c7", winMat: winGlowMat, woodMat, pool });
  addReferenceCottage(root, 11.4, 0.26, 9.8, -0.62, { roofColor: "terracotta", awningColor: "#b91c1c", winMat: winGlowMat, woodMat, pool });
  colliders.push(
    { id: "cot_w", minX: -13.4, maxX: -9.4, minY: 0, maxY: 4.5, minZ: 7.8, maxZ: 11.8, kind: "wall" },
    { id: "cot_e", minX: 9.4, maxX: 13.4, minY: 0, maxY: 4.5, minZ: 7.8, maxZ: 11.8, kind: "wall" },
  );

  addStylizedTree(root, -12.6, 0.2, { height: 4.4, crownScale: 1.05, seed: 31, pool });
  addStylizedTree(root, 12.6, 0.2, { height: 4.6, crownScale: 1.1, seed: 47, pool });
  addIronChest(root, -6.2, 0, 11.6, 0.4, 1.0, pool);
  addIronChest(root, 6.4, 0, 11.5, -0.35, 1.0, pool);
  colliders.push(
    { id: "court_tree_w", minX: -13.1, maxX: -12.1, minY: 0, maxY: 3.8, minZ: -0.3, maxZ: 0.7, kind: "wall" },
    { id: "court_tree_e", minX: 12.1, maxX: 13.1, minY: 0, maxY: 3.8, minZ: -0.3, maxZ: 0.7, kind: "wall" },
    { id: "court_chest_w", minX: -6.75, maxX: -5.65, minY: 0, maxY: 1.0, minZ: 11.15, maxZ: 12.05, kind: "wall" },
    { id: "court_chest_e", minX: 5.85, maxX: 6.95, minY: 0, maxY: 1.0, minZ: 11.05, maxZ: 11.95, kind: "wall" },
  );

  // ---- 2. Two Interactive Pendulum Relays (West & East Courtyard) ----
  const relayVisuals: {
    id: string;
    ring: THREE.Mesh;
    crystal: THREE.Mesh;
    mat: THREE.MeshLambertMaterial;
    beam: THREE.Mesh;
  }[] = [];

  for (const relay of COURTYARD_RELAYS) {
    const rg = new THREE.Group();
    rg.position.set(relay.x, 0, relay.z);
    pbrCyl(rg, 1.55, 1.75, 0.42, darkStoneMat, 0, 0.21, 0, { seg: 10 });
    pbrCyl(rg, 0.62, 0.78, 1.35, brassMat, 0, 0.95, 0, { seg: 10 });

    const rMat = new THREE.MeshLambertMaterial({
      color: "#fbbf24",
      emissive: new THREE.Color("#f59e0b"),
      emissiveIntensity: 1.35,
    });
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), rMat);
    crystal.position.y = 2.25;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.08, 8, 22), rMat);
    ring.position.y = 2.25;
    markNoInk(ring);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.34, 9.5, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: "#38bdf8",
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    beam.position.y = 6.2;
    beam.visible = false;
    markNoInk(beam);

    rg.add(crystal, ring, beam);
    addGlowHalo(crystal, 0, 0, 0, "#fbbf24", 1.85, 0.62);
    root.add(rg);
    relayVisuals.push({ id: relay.id, ring, crystal, mat: rMat, beam });
    colliders.push({
      id: `court_relay_${relay.id}`,
      minX: relay.x - 1.15,
      maxX: relay.x + 1.15,
      minY: 0,
      maxY: 2.8,
      minZ: relay.z - 1.15,
      maxZ: relay.z + 1.15,
      kind: "wall",
    });
  }

  // Stylized 3D wind-swaying grass & wildflowers on the flanking courtyard lawns (y = 0.28)
  addStylizedGrassField(
    root,
    [
      { minX: -13.8, maxX: -7.6, minZ: 0.6, maxZ: 11.6, y: 0.28 },
      { minX: 7.6, maxX: 13.8, minZ: 0.6, maxZ: 11.6, y: 0.28 },
    ],
    { count: 110, flowerCount: 32, seed: 303 },
  );

  // ---- 3. Fractured 4-Slab Floating Gravity Bridge (z = -6.5 .. -19.5) ----
  const bridgeSlabs: { group: THREE.Group; baseZ: number; idx: number; glowMat: THREE.MeshLambertMaterial }[] = [];
  const bridgeColliders: BoxCollider[] = [];
  const slabZCoords = [-6.8, -10.8, -14.8, -18.8];
  slabZCoords.forEach((sz, idx) => {
    const sg = new THREE.Group();
    const restOffX = idx % 2 === 0 ? -3.4 : 3.4;
    sg.position.set(restOffX, -1.65, sz);
    pbrBox(sg, 5.2, 0.65, 3.5, stoneMat, 0, -0.32, 0, { radius: 0.06, cast: false });
    pbrBox(sg, 5.4, 0.14, 0.24, brassMat, 0, 0.04, 1.68, { cast: false });
    pbrBox(sg, 5.4, 0.14, 0.24, brassMat, 0, 0.04, -1.68, { cast: false });
    const glowMat = new THREE.MeshLambertMaterial({
      color: "#64748b",
      emissive: new THREE.Color("#1e293b"),
      emissiveIntensity: 0.4,
    });
    const runeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 3.2), glowMat);
    runeStrip.position.set(0, 0.02, 0);
    markNoInk(runeStrip);
    sg.add(runeStrip);
    root.add(sg);
    bridgeSlabs.push({ group: sg, baseZ: sz, idx, glowMat });

    const bc: BoxCollider = {
      id: `bridge_slab_${idx}`,
      minX: -2.7,
      maxX: 2.7,
      minY: -1.2,
      maxY: 0.0,
      minZ: sz - 2.05,
      maxZ: sz + 2.05,
      kind: "ground",
      active: false,
    };
    bridgeColliders.push(bc);
    colliders.push(bc);
  });

  // ---- 4. North Tower Landing & Colossal Crimson Clock Tower Landmark ----
  pbrBox(root, 16.5, 1.5, 9.5, stoneMat, 0, -0.75, -25.2, { radius: 0.08, cast: false });
  const northCliff = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 3.8, 16, 9), darkStoneMat);
  northCliff.position.set(0, -9.2, -26.8);
  root.add(northCliff);
  colliders.push({
    id: "tower_landing_floor",
    minX: -8.2,
    maxX: 8.2,
    minY: -2.0,
    maxY: 0.0,
    minZ: -29.8,
    maxZ: -20.5,
    kind: "ground",
  });

  // Colossal Clock Tower (z = -31.5, soaring up to y = 34m!)
  const towerGroup = new THREE.Group();
  towerGroup.position.set(0, 0, -31.5);
  pbrBox(towerGroup, 11.4, 3.6, 10.6, darkStoneMat, 0, 1.8, 0, { radius: 0.12 });
  pbrBox(towerGroup, 9.2, 20.5, 8.6, stoneMat, 0, 13.8, 0, { radius: 0.14 });
  // Four corner stone buttresses + brass clockwork bands
  for (const bx of [-4.6, 4.6]) {
    for (const bz of [-4.2, 4.2]) {
      pbrBox(towerGroup, 1.45, 22.8, 1.45, darkStoneMat, bx, 11.4, bz, { radius: 0.08 });
    }
  }
  pbrBox(towerGroup, 10.6, 0.65, 10.0, brassMat, 0, 12.2, 0, { radius: 0.06 });
  pbrBox(towerGroup, 10.8, 0.72, 10.2, brassMat, 0, 24.1, 0, { radius: 0.06 });
  // Pitched copper/obsidian bell-tower roof spire + crimson beacon crystal
  const spire = new THREE.Mesh(new THREE.ConeGeometry(6.6, 10.5, 4), ironMat);
  spire.position.set(0, 29.6, 0);
  spire.rotation.y = Math.PI / 4;
  towerGroup.add(spire);
  const beaconCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), crimsonMat);
  beaconCrystal.position.set(0, 35.6, 0);
  towerGroup.add(beaconCrystal);

  // Giant Illuminated Clock Face (facing south toward spawn!)
  const clockTex = makeClockFaceTexture();
  const clockFaceMat = new THREE.MeshBasicMaterial({ map: clockTex, transparent: true });
  const clockFace = new THREE.Mesh(new THREE.CircleGeometry(3.45, 28), clockFaceMat);
  clockFace.position.set(0, 18.2, 4.38);
  markNoInk(clockFace);
  towerGroup.add(clockFace);
  const clockRim = new THREE.Mesh(new THREE.TorusGeometry(3.52, 0.24, 8, 28), brassMat);
  clockRim.position.set(0, 18.2, 4.36);
  towerGroup.add(clockRim);

  // Rotating Giant Clock Hands (dynamic!)
  const clockHandsPivot = new THREE.Group();
  clockHandsPivot.position.set(0, 18.2, 4.5);
  const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.0, 0.14), ironMat);
  hourHand.position.y = 0.85;
  const hourPivot = new THREE.Group();
  hourPivot.add(hourHand);
  const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.85, 0.14), crimsonMat);
  minHand.position.y = 1.25;
  const minPivot = new THREE.Group();
  minPivot.add(minHand);
  clockHandsPivot.add(hourPivot, minPivot);
  towerGroup.add(clockHandsPivot);

  // Arched Clock Tower Entry Gate (z = -26.2 world)
  pbrBox(towerGroup, 4.8, 5.4, 1.4, darkStoneMat, 0, 2.7, 5.1, { radius: 0.08 });
  const gatePortalMat = new THREE.MeshLambertMaterial({
    color: "#38bdf8",
    emissive: new THREE.Color("#0284c7"),
    emissiveIntensity: 1.5,
  });
  const gatePortal = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.4), gatePortalMat);
  gatePortal.position.set(0, 2.35, 5.84);
  markNoInk(gatePortal);
  towerGroup.add(gatePortal);
  root.add(towerGroup);
  camBlockers.push(towerGroup);

  // Tower Gate floor beacon ring
  const gateRing = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.85, 28), cyanMat);
  gateRing.rotation.x = -Math.PI / 2;
  gateRing.position.set(TOWER_GATE_POS.x, 0.05, TOWER_GATE_POS.z);
  markNoInk(gateRing);
  root.add(gateRing);

  // Pulsing Crimson Shockwave Ring from Tower (visual atmosphere + bridge telegraph)
  const shockRing = new THREE.Mesh(
    new THREE.RingGeometry(0.75, 1.15, 32),
    new THREE.MeshBasicMaterial({
      color: "#ef4444",
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  shockRing.rotation.x = -Math.PI / 2;
  shockRing.position.set(0, 0.08, 3.0);
  shockRing.visible = false;
  markNoInk(shockRing);
  root.add(shockRing);

  // Distant floating sky spires & puffy clouds for sweeping horizon depth
  addDistantFloatingPillars(root);
  const clouds = addPuffyCloudCluster(root, [
    [-26, 16, -42, 13],
    [26, 18, -46, 14],
    [0, 24, -62, 16],
    [-34, 8, -14, 11],
    [34, 10, -16, 11],
  ]);

  // Batch static world geometry by material (~120 -> ~22 draw calls!)
  mergeStaticMeshesByMaterial(root, [
    ...relayVisuals.flatMap((rv) => [rv.ring, rv.crystal, rv.beam]),
    ...bridgeSlabs.map((bs) => bs.group),
    beaconCrystal,
    clockFace,
    clockHandsPivot,
    gatePortal,
    gateRing,
    shockRing,
  ]);

  let bridgeLerp = 0;

  const update: CourtyardWorldBuild["update"] = (timeSec, dt, opts) => {
    // Giant Clock Tower hands tick eerily fast with crimson pulse
    minPivot.rotation.z = -timeSec * 0.72;
    hourPivot.rotation.z = -timeSec * 0.14;
    beaconCrystal.rotation.y = timeSec * 1.4;
    crimsonMat.emissiveIntensity = 1.55 + Math.sin(timeSec * 4.5) * 0.5;

    // Pendulum Relays visual feedback
    for (const rv of relayVisuals) {
      const on = opts.activatedRelays.has(rv.id);
      rv.crystal.rotation.y = timeSec * (on ? 2.6 : 0.9);
      rv.ring.rotation.x = timeSec * (on ? 2.2 : 0.7);
      rv.ring.rotation.y = timeSec * (on ? 1.8 : 0.5);
      rv.beam.visible = on;
      if (on) {
        rv.mat.color.set("#7dd3fc");
        rv.mat.emissive.set("#0284c7");
        rv.mat.emissiveIntensity = 1.85 + Math.sin(timeSec * 5.0) * 0.35;
      }
    }

    // Smoothly assemble the 4-slab Gravity Bridge when both relays are active
    const targetBridge = opts.bridgeRestored ? 1 : 0;
    bridgeLerp += (targetBridge - bridgeLerp) * Math.min(1, dt * 3.0);
    for (let i = 0; i < bridgeSlabs.length; i++) {
      const bs = bridgeSlabs[i];
      const restOffX = bs.idx % 2 === 0 ? -3.4 : 3.4;
      const bob = Math.sin(timeSec * 2.1 + bs.idx * 1.2) * (opts.bridgeRestored ? 0.04 : 0.28);
      bs.group.position.x = restOffX * (1 - bridgeLerp);
      bs.group.position.y = -1.65 * (1 - bridgeLerp) + bob;
      bridgeColliders[i].active = bridgeLerp > 0.65;
      if (opts.bridgeRestored) {
        bs.glowMat.color.set("#38bdf8");
        bs.glowMat.emissive.set("#0284c7");
        bs.glowMat.emissiveIntensity = 1.65 + Math.sin(timeSec * 4.2 + i) * 0.3;
      }
    }

    // Tower Gate portal pulse
    gatePortalMat.emissiveIntensity = opts.bridgeRestored ? 1.8 + Math.sin(timeSec * 4.5) * 0.45 : 0.55;
    gateRing.scale.setScalar(1 + Math.sin(timeSec * 3.5) * 0.07);

    // Courtyard crimson pulse shockwave (when active)
    if (opts.towerShockRadius > 0) {
      shockRing.visible = true;
      shockRing.scale.setScalar(opts.towerShockRadius);
      (shockRing.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.75 * (1 - opts.towerShockRadius / 15));
    } else {
      shockRing.visible = false;
    }

    for (let i = 0; i < clouds.length; i++) {
      clouds[i].position.x += Math.sin(timeSec * 0.07 + i) * 0.004;
    }
  };

  return {
    root,
    colliders,
    camBlockers,
    bridgeColliders,
    update,
    dispose: () => disposeObject3D(root),
  };
}

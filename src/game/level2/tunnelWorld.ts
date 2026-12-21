/**
 * Level 2, Scene B — Underground Sliding Tunnel & Streaming 24-Obstacle System (`src/game/level2/tunnelWorld.ts`).
 *
 * Mobile-first offline streaming architecture:
 *  - Splits the 560m curved tunnel shell AND instanced decorative arches into 4 zone chunks:
 *      Zone 1 (0..152m): Earth Tunnel — warm packed clay, roots, timber support ribs
 *      Zone 2 (152..288m): Insect Nest — earthy olive-umber cavern, amber hive pods, glowing webbing
 *      Zone 3 (288..426m): Crystal Cavern — deep amethyst rock walls, luminous cyan & violet crystals
 *      Zone 4 (426..560m): Bunker Approach — steel bulkhead ribs, yellow hazard trim, emergency red beacons
 *  - Streams & recycles the 24 PRD obstacles on demand inside the active window `[playerDist - 10 .. playerDist + 98]`:
 *    only 3–5 obstacles live in the scene graph at once; passed or pulse-shattered obstacles are immediately unloaded.
 *  - Shares primitive geometries, materials, and contact-shadow textures across all obstacles (zero mid-chase allocations).
 */
import * as THREE from "three";
import { makeCanvasTex, pbrBox, pbrCyl, pbrStd } from "../../engine/pbr_kit";
import { computeActiveObstacleRange } from "../../engine/performanceManager";
import { applyStylizedToon, disposeObject3D, markNoInk, mergeStaticMeshesByMaterial } from "../../engine/style_core";
import { makePaintedMetalMat, texAshlarStone, texPaintedPlanks } from "../../engine/stylized_kit";
import {
  LANE_WIDTH,
  LEVEL2_OBSTACLES,
  TUNNEL_LENGTH,
  getMovingObstacleX,
  isTunnelSegmentVisible,
  sampleTunnelFrame,
} from "./obstacles";
import type { ObstacleConfig } from "./types";

export interface TunnelWorldBuild {
  root: THREE.Group;
  update: (timeSec: number, playerDist: number, shatteredIds: Set<string>) => void;
  getActiveObstacleCount: () => number;
  dispose: () => void;
}

interface MountedObstacle {
  cfg: ObstacleConfig;
  group: THREE.Group;
  parts: Record<string, THREE.Object3D>;
}

function makeTunnelStripTex(): THREE.CanvasTexture {
  return makeCanvasTex(
    512,
    512,
    (g, w, h) => {
      // Shadowed stone blocks, inset guide rails, and pools of lantern light.
      // The shell's U coordinate wraps around the tunnel, with the road in its first third.
      g.fillStyle = "#8c818c";
      g.fillRect(0, 0, w, h);
      for (let row = 0; row < 9; row++) {
        for (let col = -1; col < 17; col++) {
          const x = (col + (row % 2) * .5) * w / 16, y = row * h / 9;
          const l = 63 + Math.sin(row * 17 + col * 23) * 10;
          g.fillStyle = "hsl(29 18% " + l + "%)";
          g.beginPath(); g.roundRect(x+1, y+1, w/16-2, h/9-2, 5); g.fill();
          g.fillStyle = "#fff5cf55"; g.fillRect(x+5, y+1, w/16-10, 2);
        }
      }
      const road = w/3;
      g.fillStyle = "#c8c0b4"; g.fillRect(0, 0, road, h);
      for (const x of [6, road-6, road/8, road*7/8]) {
        g.fillStyle = "#4d4754"; g.fillRect(x-2,0,4,h);
        g.fillStyle = "#ffe7a4"; g.fillRect(x-1,0,1.6,h);
      }
      for (let y=0; y<h; y+=32) {
        g.fillStyle = "#fff0b6";
        for (const x of [road*.3, road*.7]) g.fillRect(x, y, 1.8, 15);
      }
      const wash = g.createLinearGradient(0,0,0,h);
      wash.addColorStop(0,"#281c4766"); wash.addColorStop(.5,"#ffeab45c"); wash.addColorStop(1,"#281c4766");
      g.fillStyle = wash; g.fillRect(0,0,w,h);
    },
    { repeat: [1, 1] },
  );
}

function makeWarningMat(hex: string): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: hex,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  mat.userData.shared = true;
  return mat;
}

function makeObstacleContactShadowMat(): THREE.MeshBasicMaterial {
  const tex = makeCanvasTex(96, 96, (g) => {
    g.clearRect(0, 0, 96, 96);
    const gr = g.createRadialGradient(48, 48, 6, 48, 48, 44);
    gr.addColorStop(0, "rgba(20, 14, 34, 0.56)");
    gr.addColorStop(0.6, "rgba(20, 14, 34, 0.24)");
    gr.addColorStop(1, "rgba(20, 14, 34, 0.0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 96, 96);
  });
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.userData.shared = true;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
  });
  mat.userData.shared = true;
  return mat;
}

const TUNNEL_PROFILE: [number, number][] = [
  [-3.65, 0.0],
  [-2.1, -0.05],
  [0.0, -0.08],
  [2.1, -0.05],
  [3.65, 0.0],
  [4.4, 1.4],
  [4.2, 3.3],
  [2.6, 5.1],
  [0.0, 5.8],
  [-2.6, 5.1],
  [-4.2, 3.3],
  [-4.4, 1.4],
  [-3.65, 0.0],
];

const C_EARTH = new THREE.Color("#9c6844");
const C_EARTH_FLOOR = new THREE.Color("#c9945d");
const C_NEST = new THREE.Color("#6b623c");
const C_NEST_FLOOR = new THREE.Color("#9e8b52");
const C_CRYSTAL = new THREE.Color("#4f4680");
const C_CRYSTAL_FLOOR = new THREE.Color("#736ca8");
const C_BUNKER = new THREE.Color("#445266");
const C_BUNKER_FLOOR = new THREE.Color("#6b788a");

/**
 * Build one curved tunnel shell chunk covering `[startD .. endD]` so distant zones
 * are completely skipped by GPU vertex & fragment shaders (~75% fewer tunnel triangles!).
 */
function buildCurvedTunnelShellChunk(
  parent: THREE.Object3D,
  startD: number,
  endD: number,
  steps: number,
  tunnelMat: THREE.Material,
): void {
  const ringSegs = 12;
  const cols = TUNNEL_PROFILE.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const tmpC = new THREE.Color();
  const tmpWallC = new THREE.Color();
  const tmpFloorC = new THREE.Color();

  for (let i = 0; i <= steps; i++) {
    const d = startD + (i / steps) * (endD - startD);
    const frame = sampleTunnelFrame(Math.max(0, d));
    const backOffset = d < 0 ? d : 0;
    const fx = frame.pos[0] + frame.forward[0] * backOffset;
    const fy = frame.pos[1] + frame.forward[1] * backOffset;
    const fz = frame.pos[2] + frame.forward[2] * backOffset;

    let wallC = C_EARTH;
    let floorC = C_EARTH_FLOOR;
    if (d < 146) {
      wallC = C_EARTH;
      floorC = C_EARTH_FLOOR;
    } else if (d < 158) {
      const k = (d - 146) / 12;
      wallC = tmpWallC.copy(C_EARTH).lerp(C_NEST, k);
      floorC = tmpFloorC.copy(C_EARTH_FLOOR).lerp(C_NEST_FLOOR, k);
    } else if (d < 282) {
      wallC = C_NEST;
      floorC = C_NEST_FLOOR;
    } else if (d < 294) {
      const k = (d - 282) / 12;
      wallC = tmpWallC.copy(C_NEST).lerp(C_CRYSTAL, k);
      floorC = tmpFloorC.copy(C_NEST_FLOOR).lerp(C_CRYSTAL_FLOOR, k);
    } else if (d < 420) {
      wallC = C_CRYSTAL;
      floorC = C_CRYSTAL_FLOOR;
    } else if (d < 432) {
      const k = (d - 420) / 12;
      wallC = tmpWallC.copy(C_CRYSTAL).lerp(C_BUNKER, k);
      floorC = tmpFloorC.copy(C_CRYSTAL_FLOOR).lerp(C_BUNKER_FLOOR, k);
    } else {
      wallC = C_BUNKER;
      floorC = C_BUNKER_FLOOR;
    }

    for (let j = 0; j < cols; j++) {
      const [lx, ly] = TUNNEL_PROFILE[j];
      const wx = fx + frame.right[0] * lx + frame.up[0] * ly;
      const wy = fy + frame.right[1] * lx + frame.up[1] * ly;
      const wz = fz + frame.right[2] * lx + frame.up[2] * ly;
      positions.push(wx, wy, wz);
      uvs.push(j / ringSegs, d / 14 + .5);

      const isFloor = j <= 4 || j === cols - 1;
      tmpC.copy(isFloor ? floorC : wallC);
      if (j === 2) tmpC.multiplyScalar(1.08);
      colors.push(tmpC.r, tmpC.g, tmpC.b);
    }
  }

  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, tunnelMat);
  mesh.receiveShadow = true;
  parent.add(mesh);
}

/** Build a 4x4 transform matrix oriented at distance `d` along the tunnel (local +X = right, +Y = up, -Z = forward). */
function tunnelFrameMatrix(dist: number, out = new THREE.Matrix4()): THREE.Matrix4 {
  const frame = sampleTunnelFrame(dist);
  out.makeBasis(
    new THREE.Vector3(frame.right[0], frame.right[1], frame.right[2]),
    new THREE.Vector3(frame.up[0], frame.up[1], frame.up[2]),
    new THREE.Vector3(-frame.forward[0], -frame.forward[1], -frame.forward[2]),
  );
  out.setPosition(frame.pos[0], frame.pos[1], frame.pos[2]);
  return out;
}

/** Orient a THREE.Group at distance `d` along the tunnel so local +X = right, +Y = up, -Z = forward. */
function placeOnTunnel(group: THREE.Group, dist: number): void {
  const m = tunnelFrameMatrix(dist);
  group.position.setFromMatrixPosition(m);
  group.quaternion.setFromRotationMatrix(m);
}

/** Helper to turn a collected list of world matrices into a single GPU-instanced draw call. */
function addInstancedBatch(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  matrices: THREE.Matrix4[],
  noInk = false,
): void {
  if (matrices.length === 0) {
    geometry.dispose();
    return;
  }
  const inst = new THREE.InstancedMesh(geometry, material, matrices.length);
  for (let i = 0; i < matrices.length; i++) {
    inst.setMatrixAt(i, matrices[i]);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  if (noInk) markNoInk(inst);
  parent.add(inst);
}

/** Dispose only non-shared geometries inside a streamed obstacle subtree when unloading it. */
function disposeStreamedObstacle(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !mesh.geometry.userData?.shared && typeof mesh.geometry.dispose === "function") {
      geos.add(mesh.geometry);
    }
  });
  for (const g of geos) g.dispose();
}

export function buildTunnelWorld(): TunnelWorldBuild {
  const root = new THREE.Group();

  // ---- Shared Materials & Textures (allocated once per tunnel session, disposed in tunnel.dispose()) ----
  const sharedTextures: THREE.Texture[] = [];
  const sharedMaterials: THREE.Material[] = [];
  const sharedGeometries: THREE.BufferGeometry[] = [];

  const trackSharedTex = <T extends THREE.Texture>(t: T): T => {
    t.userData.shared = true;
    sharedTextures.push(t);
    return t;
  };
  const trackSharedMat = <T extends THREE.Material>(m: T): T => {
    m.userData.shared = true;
    sharedMaterials.push(m);
    return m;
  };
  const trackSharedGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    g.userData.shared = true;
    sharedGeometries.push(g);
    return g;
  };

  const tunnelStripTex = trackSharedTex(makeTunnelStripTex());
  const tunnelMat = trackSharedMat(
    pbrStd("#ffffff", {
      map: tunnelStripTex,
      vertexColors: true,
      roughness: 0.88,
      side: THREE.FrontSide,
    }),
  );

  const woodMat = trackSharedMat(
    pbrStd("#ffffff", { map: texPaintedPlanks("#9c6334", "#824e24", "#24150e", 19, [1, 1]), roughness: 0.84 }),
  );
  const rockMat = trackSharedMat(
    pbrStd("#ffffff", { map: texAshlarStone("#8d8074", "#72665c", "#2c2426", 55, [1, 1]), roughness: 0.9 }),
  );
  const darkRockMat = trackSharedMat(pbrStd("#5a525e", { roughness: 0.9 }));
  const mudMat = trackSharedMat(pbrStd("#4a331d", { roughness: 0.75 }));
  const rootBarkMat = trackSharedMat(pbrStd("#5c3a22", { roughness: 0.88 }));
  const ironMat = trackSharedMat(makePaintedMetalMat("#465366", 0.36));
  const hazardStripeMat = trackSharedMat(pbrStd("#f59e0b", { roughness: 0.55 }));
  const beetleShellMat = trackSharedMat(makePaintedMetalMat("#2e8b57", 0.25));
  const beetleEyeMat = trackSharedMat(new THREE.MeshBasicMaterial({ color: "#fde047" }));
  const crystalCyanMat = trackSharedMat(
    applyStylizedToon(new THREE.MeshLambertMaterial({ color: "#38bdf8", emissive: "#0ea5e9", emissiveIntensity: 0.95 })),
  );
  const crystalVioletMat = trackSharedMat(
    applyStylizedToon(new THREE.MeshLambertMaterial({ color: "#a855f7", emissive: "#9333ea", emissiveIntensity: 0.9 })),
  );
  const electricMat = trackSharedMat(new THREE.MeshBasicMaterial({ color: "#67e8f9" }));
  const beaconAmberMat = trackSharedMat(new THREE.MeshBasicMaterial({ color: "#fbbf24" }));
  const beaconRedMat = trackSharedMat(new THREE.MeshBasicMaterial({ color: "#f87171" }));
  const warnAmberMat = trackSharedMat(makeWarningMat("#f59e0b"));
  const warnRedMat = trackSharedMat(makeWarningMat("#ef4444"));
  const webMat = trackSharedMat(
    new THREE.MeshBasicMaterial({
      color: "#e2e8f0",
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    }),
  );
  const obstacleShadowMat = trackSharedMat(makeObstacleContactShadowMat());
  if (obstacleShadowMat.map) sharedTextures.push(obstacleShadowMat.map);

  // Shared obstacle primitive geometries (zero re-allocation as obstacles stream in & recycle!)
  const obstacleShadowGeo = trackSharedGeo(new THREE.PlaneGeometry(1, 1));
  const rockDodecaGeo = trackSharedGeo(new THREE.DodecahedronGeometry(1.0, 0));
  const boulderGeo = trackSharedGeo(new THREE.DodecahedronGeometry(1.22, 1));
  const mudCircleGeo = trackSharedGeo(new THREE.CircleGeometry(1.15, 14));
  const warnRingGeo = trackSharedGeo(new THREE.RingGeometry(0.8, 1.22, 18));
  const webPlaneGeo = trackSharedGeo(new THREE.PlaneGeometry(5.2, 2.4));
  const crystalConeGeo = trackSharedGeo(new THREE.ConeGeometry(0.65, 1.0, 6));
  const beetleShellGeo = trackSharedGeo(new THREE.SphereGeometry(0.72, 10, 8));
  const beetleHeadGeo = trackSharedGeo(new THREE.SphereGeometry(0.36, 8, 8));
  const beetleEyeGeo = trackSharedGeo(new THREE.SphereGeometry(0.11, 6, 6));
  const beetleLegGeo = trackSharedGeo(new THREE.BoxGeometry(1.85, 0.1, 0.12));

  const addContactShadow = (parent: THREE.Object3D, x: number, z: number, sx: number, sz: number) => {
    const sh = new THREE.Mesh(obstacleShadowGeo, obstacleShadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(x, 0.025, z);
    sh.scale.set(sx, sz, 1);
    sh.renderOrder = 0;
    markNoInk(sh);
    parent.add(sh);
  };

  // ---- Decorative Zone Arches & Speed-Cue Ribs every 14m batched into per-zone InstancedMeshes ----
  const woodPostMats: THREE.Matrix4[] = [];
  const woodBeamMats: THREE.Matrix4[] = [];
  const lampMats: THREE.Matrix4[] = [];
  const podMats: THREE.Matrix4[] = [];
  const crystalBaseMats: THREE.Matrix4[] = [];
  const crystalCyanMats: THREE.Matrix4[] = [];
  const crystalVioletMats: THREE.Matrix4[] = [];
  const ironPostMats: THREE.Matrix4[] = [];
  const ironBeamMats: THREE.Matrix4[] = [];
  const redLightMats: THREE.Matrix4[] = [];

  const frameMat = new THREE.Matrix4();
  const localObj = new THREE.Object3D();
  const pushLocal = (
    bucket: THREE.Matrix4[],
    lx: number,
    ly: number,
    lz: number,
    rx = 0,
    ry = 0,
    rz = 0,
    sx = 1,
    sy = 1,
    sz = 1,
  ) => {
    localObj.position.set(lx, ly, lz);
    localObj.rotation.set(rx, ry, rz);
    localObj.scale.set(sx, sy, sz);
    localObj.updateMatrix();
    bucket.push(new THREE.Matrix4().multiplyMatrices(frameMat, localObj.matrix));
  };

  for (let d = 14; d <= TUNNEL_LENGTH; d += 14) {
    tunnelFrameMatrix(d, frameMat);
    if (d < 152) {
      pushLocal(woodPostMats, -3.5, 2.4, 0);
      pushLocal(woodPostMats, 3.5, 2.4, 0);
      pushLocal(woodBeamMats, 0, 4.9, 0);
      pushLocal(lampMats, -3.1, 3.6, 0, 0, 0, 0, 1.6, 1.8, 1.6);
      pushLocal(lampMats, 3.1, 3.6, 0, 0, 0, 0, 1.6, 1.8, 1.6);
    } else if (d < 288) {
      pushLocal(podMats, d % 28 === 0 ? -3.6 : 3.6, 2.6, 0, 0, 0, 0, 0.8, 1.35, 0.8);
    } else if (d < 426) {
      for (const side of [-1, 1]) {
        pushLocal(crystalBaseMats, side * 3.55, 0.42, 0);
        pushLocal(side < 0 ? crystalCyanMats : crystalVioletMats, side * 3.45, 1.05, 0, 0, 0, side * 0.48, 1, 1, 1);
        pushLocal(
          side < 0 ? crystalVioletMats : crystalCyanMats,
          side * 3.25,
          0.58,
          0.35,
          0,
          0,
          side * 0.68,
          0.63,
          0.62,
          0.63,
        );
      }
    } else {
      pushLocal(ironPostMats, -3.5, 2.5, 0);
      pushLocal(ironPostMats, 3.5, 2.5, 0);
      pushLocal(ironBeamMats, 0, 5.05, 0);
      pushLocal(redLightMats, 0, 4.72, 0.22);
    }
  }

  const zone1Group = new THREE.Group();
  const zone2Group = new THREE.Group();
  const zone3Group = new THREE.Group();
  const zone4Group = new THREE.Group();

  // Chunked curved tunnel shell (each zone owns its own seamless shell chunk -> ~75% fewer triangles rendered per frame!)
  buildCurvedTunnelShellChunk(zone1Group, -12, 158, 38, tunnelMat);
  buildCurvedTunnelShellChunk(zone2Group, 148, 294, 34, tunnelMat);
  buildCurvedTunnelShellChunk(zone3Group, 284, 432, 34, tunnelMat);
  buildCurvedTunnelShellChunk(zone4Group, 422, TUNNEL_LENGTH + 18, 36, tunnelMat);

  addInstancedBatch(zone1Group, new THREE.BoxGeometry(0.34, 4.8, 0.36), woodMat, woodPostMats);
  addInstancedBatch(zone1Group, new THREE.BoxGeometry(7.6, 0.36, 0.42), woodMat, woodBeamMats);
  addInstancedBatch(zone1Group, new THREE.OctahedronGeometry(0.22, 0), beaconAmberMat, lampMats, true);
  addInstancedBatch(zone2Group, new THREE.SphereGeometry(0.58, 8, 6), beaconAmberMat, podMats, true);
  addInstancedBatch(zone3Group, new THREE.DodecahedronGeometry(0.55, 0), darkRockMat, crystalBaseMats);
  addInstancedBatch(zone3Group, new THREE.ConeGeometry(0.38, 1.85, 6), crystalCyanMat, crystalCyanMats);
  addInstancedBatch(zone3Group, new THREE.ConeGeometry(0.38, 1.85, 6), crystalVioletMat, crystalVioletMats);
  addInstancedBatch(zone4Group, new THREE.BoxGeometry(0.42, 5.1, 0.45), ironMat, ironPostMats);
  addInstancedBatch(zone4Group, new THREE.BoxGeometry(7.6, 0.45, 0.48), ironMat, ironBeamMats);
  addInstancedBatch(zone4Group, new THREE.BoxGeometry(0.65, 0.2, 0.25), beaconRedMat, redLightMats, true);

  const zoneBatches = [
    { minD: 0, maxD: 152, group: zone1Group },
    { minD: 152, maxD: 288, group: zone2Group },
    { minD: 288, maxD: 426, group: zone3Group },
    { minD: 426, maxD: TUNNEL_LENGTH + 20, group: zone4Group },
  ];
  for (const zb of zoneBatches) {
    zb.group.visible = zb.minD <= 112;
    root.add(zb.group);
  }

  // Checkpoint Arches (sleek glowing cyan ring gates at CP2, CP3, CP4)
  const cullableProps: { dist: number; group: THREE.Group }[] = [];
  const cpGateMat = trackSharedMat(new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.72 }));
  const cpGateGeo = trackSharedGeo(new THREE.TorusGeometry(3.62, 0.085, 8, 28, Math.PI));
  for (const cpDist of [152, 288, 426]) {
    const cpArch = new THREE.Group();
    placeOnTunnel(cpArch, cpDist);
    const gate = new THREE.Mesh(cpGateGeo, cpGateMat);
    gate.position.y = 0.15;
    markNoInk(gate);
    cpArch.add(gate);
    cpArch.visible = isTunnelSegmentVisible(cpDist, 0);
    root.add(cpArch);
    cullableProps.push({ dist: cpDist, group: cpArch });
  }

  // ---- On-Demand Streaming & Recycling Factory for All 24 PRD Obstacles ----
  const makeBeetle = (): THREE.Group => {
    const bg = new THREE.Group();
    const shell = new THREE.Mesh(beetleShellGeo, beetleShellMat);
    shell.scale.set(1.15, 0.72, 1.35);
    shell.position.y = 0.52;
    const head = new THREE.Mesh(beetleHeadGeo, ironMat);
    head.position.set(0, 0.42, 0.85);
    const eyeL = new THREE.Mesh(beetleEyeGeo, beetleEyeMat);
    eyeL.position.set(-0.18, 0.52, 1.12);
    const eyeR = new THREE.Mesh(beetleEyeGeo, beetleEyeMat);
    eyeR.position.set(0.18, 0.52, 1.12);
    for (const lz of [-0.4, 0, 0.4]) {
      const leg = new THREE.Mesh(beetleLegGeo, darkRockMat);
      leg.position.set(0, 0.18, lz);
      bg.add(leg);
    }
    addContactShadow(bg, 0, 0, 2.2, 2.4);
    bg.add(shell, head, eyeL, eyeR);
    return bg;
  };

  const buildObstacleInstance = (cfg: ObstacleConfig): MountedObstacle => {
    const g = new THREE.Group();
    placeOnTunnel(g, cfg.distance);
    const parts: Record<string, THREE.Object3D> = {};

    switch (cfg.type) {
      case "central_rock": {
        const rock = new THREE.Mesh(rockDodecaGeo, rockMat);
        rock.scale.set(1.15, 0.94, 1.05);
        rock.position.set(0, 0.75, 0);
        g.add(rock);
        addContactShadow(g, 0, 0, 2.7, 2.4);
        break;
      }
      case "low_root": {
        pbrCyl(g, 0.42, 0.48, 7.6, rootBarkMat, 0, 1.65, 0, { rz: Math.PI / 2, seg: 9 });
        pbrBox(g, 6.8, 0.18, 0.18, hazardStripeMat, 0, 1.18, 0.42);
        addContactShadow(g, 0, 0, 7.2, 1.4);
        break;
      }
      case "fallen_beam": {
        pbrCyl(g, 0.36, 0.38, 7.2, woodMat, 0, 0.36, 0, { rz: Math.PI / 2, seg: 10 });
        pbrBox(g, 6.6, 0.12, 0.14, hazardStripeMat, 0, 0.68, 0.25);
        addContactShadow(g, 0, 0, 7.4, 1.3);
        break;
      }
      case "staggered_stones": {
        for (const [sx, sz] of [
          [-LANE_WIDTH, 0.3],
          [0, -0.35],
        ]) {
          const r = new THREE.Mesh(rockDodecaGeo, rockMat);
          r.scale.setScalar(0.98);
          r.position.set(sx, 0.72, sz);
          g.add(r);
          addContactShadow(g, sx, sz, 2.4, 2.2);
        }
        break;
      }
      case "mud_and_rock": {
        const mud = new THREE.Mesh(mudCircleGeo, mudMat);
        mud.rotation.x = -Math.PI / 2;
        mud.position.set(0.15, 0.04, 0);
        markNoInk(mud);
        g.add(mud);
        const r = new THREE.Mesh(rockDodecaGeo, rockMat);
        r.scale.setScalar(1.05);
        r.position.set(LANE_WIDTH, 0.8, 0);
        g.add(r);
        addContactShadow(g, LANE_WIDTH, 0, 2.5, 2.3);
        break;
      }
      case "narrow_curve": {
        pbrBox(g, 2.2, 3.8, 2.4, rockMat, -2.65, 1.9, 0, { radius: 0.18 });
        pbrBox(g, 2.2, 3.8, 2.4, rockMat, 2.65, 1.9, 0, { radius: 0.18 });
        break;
      }
      case "crawling_beetle": {
        const b = makeBeetle();
        g.add(b);
        parts.mover = b;
        break;
      }
      case "hanging_web": {
        const webPlane = new THREE.Mesh(webPlaneGeo, webMat);
        webPlane.position.set(0.8, 2.45, 0);
        markNoInk(webPlane);
        g.add(webPlane);
        pbrBox(g, 5.2, 0.14, 0.14, hazardStripeMat, 0.8, 1.25, 0.08);
        break;
      }
      case "moving_insects": {
        const b1 = makeBeetle();
        b1.scale.setScalar(0.84);
        const b2 = makeBeetle();
        b2.scale.setScalar(0.84);
        b2.position.z = -0.3;
        g.add(b1, b2);
        parts.m1 = b1;
        parts.m2 = b2;
        break;
      }
      case "burrowing_insect": {
        const warn = new THREE.Mesh(warnRingGeo, warnAmberMat);
        warn.rotation.x = -Math.PI / 2;
        warn.position.set(-LANE_WIDTH, 0.05, 0);
        markNoInk(warn);
        const burrower = makeBeetle();
        burrower.position.set(-LANE_WIDTH, 0, 0);
        burrower.rotation.x = -0.4;
        g.add(warn, burrower);
        parts.burrower = burrower;
        break;
      }
      case "falling_soil": {
        const warn = new THREE.Mesh(warnRingGeo, warnRedMat);
        warn.rotation.x = -Math.PI / 2;
        warn.position.set(0, 0.05, 0);
        markNoInk(warn);
        const chunk = new THREE.Mesh(rockDodecaGeo, rockMat);
        chunk.scale.setScalar(1.05);
        chunk.position.set(0, 3.2, 0);
        g.add(warn, chunk);
        parts.falling = chunk;
        break;
      }
      case "beetle_swarm": {
        for (const [bx, bz] of [
          [-LANE_WIDTH, 0.25],
          [-0.7, -0.35],
          [0.15, 0.3],
        ]) {
          const b = makeBeetle();
          b.scale.setScalar(0.75);
          b.position.set(bx, 0, bz);
          g.add(b);
        }
        break;
      }
      case "crystal_cluster": {
        for (const [cx, h, rot] of [
          [0, 2.3, 0.12],
          [LANE_WIDTH, 2.6, -0.15],
          [1.1, 1.85, 0.24],
        ]) {
          const sp = new THREE.Mesh(crystalConeGeo, cx > 0.5 ? crystalVioletMat : crystalCyanMat);
          sp.scale.set(0.95, h, 0.95);
          sp.position.set(cx, h * 0.45, 0);
          sp.rotation.z = rot;
          g.add(sp);
          addContactShadow(g, cx, 0, 1.9, 1.9);
        }
        break;
      }
      case "rolling_boulder": {
        const boulder = new THREE.Mesh(boulderGeo, rockMat);
        boulder.position.set(0, 1.18, 0);
        g.add(boulder);
        addContactShadow(g, 0, 0, 2.9, 2.7);
        parts.boulder = boulder;
        break;
      }
      case "broken_rail": {
        pbrBox(g, 7.0, 0.36, 0.26, ironMat, 0, 0.24, 0, { rx: 0.25 });
        pbrBox(g, 7.0, 0.28, 0.22, hazardStripeMat, 0, 0.56, 0.16);
        break;
      }
      case "stone_pendulum": {
        const pivot = new THREE.Group();
        pivot.position.set(0, 5.2, 0);
        pbrCyl(pivot, 0.08, 0.08, 4.0, ironMat, 0, -2.0, 0, { seg: 6 });
        const head = new THREE.Mesh(rockDodecaGeo, darkRockMat);
        head.scale.setScalar(0.95);
        head.position.set(0, -4.15, 0);
        pivot.add(head);
        g.add(pivot);
        parts.pendulum = pivot;
        break;
      }
      case "collapsing_ceiling": {
        const warn = new THREE.Mesh(warnRingGeo, warnRedMat);
        warn.rotation.x = -Math.PI / 2;
        warn.position.set(LANE_WIDTH, 0.05, 0);
        markNoInk(warn);
        const slab = pbrBox(g, 2.2, 1.8, 1.8, darkRockMat, LANE_WIDTH, 3.4, 0, { radius: 0.1 });
        g.add(warn);
        parts.falling = slab;
        break;
      }
      case "crystal_barrier": {
        const wall = new THREE.Group();
        for (let i = -3; i <= 3; i++) {
          const h = 3.6 + (Math.abs(i) % 2) * 0.6;
          const sp = new THREE.Mesh(crystalConeGeo, crystalCyanMat);
          sp.scale.set(1.15, h, 1.15);
          sp.position.set(i * 0.92, 1.8, (i % 2) * 0.18);
          wall.add(sp);
        }
        g.add(wall);
        parts.barrier = wall;
        break;
      }
      case "metal_pipe": {
        pbrCyl(g, 0.45, 0.45, 7.6, ironMat, 0, 1.72, 0, { rz: Math.PI / 2, seg: 12 });
        pbrBox(g, 6.8, 0.18, 0.18, hazardStripeMat, 0, 1.22, 0.42);
        break;
      }
      case "ventilation_fan": {
        const hub = new THREE.Group();
        hub.position.set(0, 2.15, 0);
        pbrCyl(hub, 0.42, 0.42, 0.45, ironMat, 0, 0, 0, { rx: Math.PI / 2, seg: 10 });
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          pbrBox(hub, 2.6, 0.34, 0.12, hazardStripeMat, Math.cos(a) * 1.1, Math.sin(a) * 1.1, 0, { rz: a });
        }
        g.add(hub);
        parts.fan = hub;
        break;
      }
      case "security_gate": {
        const doorL = pbrBox(g, 4.4, 4.2, 0.45, ironMat, -3.5, 2.1, 0, { radius: 0.04 });
        const doorR = pbrBox(g, 4.4, 4.2, 0.45, ironMat, 3.5, 2.1, 0, { radius: 0.04 });
        pbrBox(doorL, 0.24, 4.0, 0.5, beaconRedMat, 2.1, 0, 0);
        pbrBox(doorR, 0.24, 4.0, 0.5, beaconRedMat, -2.1, 0, 0);
        parts.doorL = doorL;
        parts.doorR = doorR;
        break;
      }
      case "electric_floor": {
        const grid = pbrBox(g, 4.5, 0.16, 2.2, electricMat, -0.85, 0.08, 0);
        markNoInk(grid);
        parts.electric = grid;
        break;
      }
      case "rapid_debris": {
        pbrBox(g, 7.2, 0.65, 0.65, ironMat, 0, 1.68, 0);
        pbrBox(g, 6.8, 0.18, 0.18, hazardStripeMat, 0, 1.24, 0.35);
        pbrBox(g, 2.2, 1.4, 1.4, darkRockMat, LANE_WIDTH, 0.7, 0, { radius: 0.1 });
        break;
      }
      case "collapsing_entrance": {
        pbrBox(g, 2.2, 4.4, 1.4, ironMat, -2.6, 2.2, 0);
        pbrBox(g, 2.2, 4.4, 1.4, ironMat, 2.6, 2.2, 0);
        const topDoor = pbrBox(g, 6.8, 2.4, 1.2, ironMat, 0, 2.45, 0);
        pbrBox(topDoor, 6.6, 0.24, 1.26, beaconRedMat, 0, -1.12, 0);
        parts.topDoor = topDoor;
        break;
      }
    }

    // Merge static-only obstacles using non-shared geometries so each static obstacle is 1-2 draw calls
    if (Object.keys(parts).length === 0) {
      let hasSharedGeo = false;
      g.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh && m.geometry?.userData?.shared) hasSharedGeo = true;
      });
      if (!hasSharedGeo) {
        mergeStaticMeshesByMaterial(g);
      }
    }
    return { cfg, group: g, parts };
  };

  const mountedObstacles = new Map<string, MountedObstacle>();
  const desiredIds = new Set<string>();

  // ---- Per-frame Zone Streaming, Obstacle Mounting/Unloading & Animations ----
  const update: TunnelWorldBuild["update"] = (timeSec, playerDist, shatteredIds) => {
    for (let i = 0; i < zoneBatches.length; i++) {
      const zb = zoneBatches[i];
      zb.group.visible = playerDist >= zb.minD - 115 && playerDist <= zb.maxD + 22;
    }
    for (let i = 0; i < cullableProps.length; i++) {
      const p = cullableProps[i];
      p.group.visible = isTunnelSegmentVisible(p.dist, playerDist);
    }

    // Stream only nearby non-shattered obstacles inside [playerDist - 10 .. playerDist + 98]
    desiredIds.clear();
    const { start, end } = computeActiveObstacleRange(LEVEL2_OBSTACLES, playerDist, 10, 98);
    for (let i = start; i < end; i++) {
      const cfg = LEVEL2_OBSTACLES[i];
      if (!shatteredIds.has(cfg.id)) {
        desiredIds.add(cfg.id);
        if (!mountedObstacles.has(cfg.id)) {
          const built = buildObstacleInstance(cfg);
          root.add(built.group);
          mountedObstacles.set(cfg.id, built);
        }
      }
    }

    // Immediately unload passed or pulse-shattered obstacles so GPU memory stays flat
    for (const [id, item] of mountedObstacles) {
      if (!desiredIds.has(id)) {
        root.remove(item.group);
        disposeStreamedObstacle(item.group);
        mountedObstacles.delete(id);
      }
    }

    // Animate only the 3–5 currently mounted obstacles
    for (const item of mountedObstacles.values()) {
      const { cfg, parts } = item;
      const distAhead = cfg.distance - playerDist;

      if (cfg.type === "crawling_beetle" && parts.mover) {
        const bx = getMovingObstacleX(cfg, timeSec);
        parts.mover.position.x = bx;
        parts.mover.rotation.y = Math.cos(timeSec * (cfg.speed ?? 1.3) + cfg.index) >= 0 ? Math.PI / 2 : -Math.PI / 2;
      } else if (cfg.type === "moving_insects" && parts.m1 && parts.m2) {
        const bx = getMovingObstacleX(cfg, timeSec);
        parts.m1.position.x = bx;
        parts.m2.position.x = -bx;
      } else if (cfg.type === "burrowing_insect" && parts.burrower) {
        const emerge = Math.max(0, Math.min(1, 1 - (distAhead - 5) / 14));
        parts.burrower.position.y = -0.9 + emerge * 1.05;
      } else if ((cfg.type === "falling_soil" || cfg.type === "collapsing_ceiling") && parts.falling) {
        const drop = Math.max(0, Math.min(1, 1 - (distAhead - 3) / 15));
        parts.falling.position.y = 4.2 - drop * 3.3;
      } else if (cfg.type === "rolling_boulder" && parts.boulder) {
        parts.boulder.rotation.x = timeSec * 5.2;
      } else if (cfg.type === "stone_pendulum" && parts.pendulum) {
        const swX = getMovingObstacleX(cfg, timeSec);
        parts.pendulum.rotation.z = Math.asin(Math.max(-0.9, Math.min(0.9, swX / 4.1)));
      } else if (cfg.type === "crystal_barrier" && parts.barrier) {
        parts.barrier.visible = !shatteredIds.has(cfg.id);
      } else if (cfg.type === "ventilation_fan" && parts.fan) {
        parts.fan.rotation.z = timeSec * 3.4;
      } else if (cfg.type === "security_gate" && parts.doorL && parts.doorR) {
        const gapX = getMovingObstacleX(cfg, timeSec);
        parts.doorL.position.x = gapX - 3.65;
        parts.doorR.position.x = gapX + 3.65;
      } else if (cfg.type === "electric_floor" && parts.electric) {
        const sc = 0.88 + Math.sin(timeSec * 22) * 0.14;
        parts.electric.scale.y = sc;
      } else if (cfg.type === "collapsing_entrance" && parts.topDoor) {
        const closeT = Math.max(0, Math.min(1, 1 - (distAhead - 4) / 20));
        parts.topDoor.position.y = 3.2 - closeT * 0.85;
      }
    }
  };

  // Pre-stream initial zone-1 window at d = 0 so the opening chase frame is immediately populated
  update(0, 0, new Set<string>());

  const dispose = () => {
    for (const item of mountedObstacles.values()) {
      root.remove(item.group);
      disposeStreamedObstacle(item.group);
    }
    mountedObstacles.clear();
    disposeObject3D(root);
    for (const g of sharedGeometries) g.dispose();
    for (const m of sharedMaterials) m.dispose();
    for (const t of sharedTextures) t.dispose();
  };

  return {
    root,
    update,
    getActiveObstacleCount: () => mountedObstacles.size,
    dispose,
  };
}

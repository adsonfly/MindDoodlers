/**
 * Opening Story World (UPGRADED) - `src/game/openingStoryWorld.ts`
 * Drop-in replacement. Same imports/exports as the original, plus:
 *  - gradient sky dome (sun / dusk-red cataclysm / moonlit stars), drifting clouds
 *  - time-keyed lighting + fog (`atmosphere(t)` for the scene), sun/moon/hemi lights
 *  - particles: pollen, smoke, debris dust, machine embers, fireflies, flower spores
 *  - staggered house/tree lift-off with tremor, ground cracks, rift glow + light
 *  - lightning arcs, core halo, shards, rune ring in the machine chamber
 *  - flower bloom sequence, bloom ring, beam, ridge beacon in the glade
 *  - keyframed cinematic camera (`cameraShot(t)`) with handheld sway + shake
 */
import * as THREE from "three";
import {
  addPbrPointLight,
  makeCanvasTex,
  pbrBox,
  pbrBrass,
  pbrCyl,
  pbrGlass,
  pbrGold,
  pbrStd,
  pbrWetGround,
} from "../engine/pbr_kit";
import { SIDE_OUTFITS } from "../engine/pbr_actors";
import {
  addBoulderCluster,
  addFoliageTree,
  addTimberFence,
  texCobbleStone,
  texPlankFloor,
} from "../engine/ref_props";
import { GameDoodleActor, HERO_OUTFIT, SHADOW_OUTFIT } from "./character";

type ActorFrame = Parameters<GameDoodleActor["update"]>[0];
type V3 = [number, number, number];

export interface StoryCameraShot { position: THREE.Vector3; target: THREE.Vector3; fov: number }
export interface StoryAtmosphere { fogColor: THREE.Color; fogDensity: number }

export interface OpeningStoryRefs {
  root: THREE.Group;
  hero: GameDoodleActor;
  shadow: GameDoodleActor;
  villager1: GameDoodleActor;
  villager2: GameDoodleActor;
  kid: GameDoodleActor;
  update: (t: number, camPos: THREE.Vector3) => void;
  dispose: () => void;
  /** optional: apply to scene.fog / scene.background each frame */
  atmosphere: (t: number) => StoryAtmosphere;
  /** optional: cinematic camera for time t */
  cameraShot: (t: number) => StoryCameraShot;
}

// ---------------------------------------------------------------- timeline
const T_CALM_END = 11.4;
const T_CATA = 24.5;
const T_CATA_END = 36.8;
const T_FIGHT_END = 44.6;
const T_RIDGE = 59.5;
const T_HIDE = 66.0;
const BLOOM_START = 47.0;
const BLOOM_PEAK = 53.5;
const T_SURGE = 20.5;

// ---------------------------------------------------------------- math
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const sstep = (a: number, b: number, x: number) => {
  const k = clamp01((x - a) / Math.max(1e-6, b - a));
  return k * k * (3 - 2 * k);
};
const pulse = (x: number, c: number, w: number) => Math.exp(-(((x - c) / w) ** 2));
const fract = (x: number) => x - Math.floor(x);
const hash1 = (i: number, k: number) => fract(Math.sin(i * 127.1 + k * 311.7) * 43758.5453);
const yawOf = (dx: number, dz: number) => Math.atan2(dx, dz);
const mix3 = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const hex3 = (h: string): V3 => {
  const c = new THREE.Color(h);
  return [c.r, c.g, c.b];
};

// ---------------------------------------------------------------- look keys
interface Look { top: V3; mid: V3; bot: V3; fog: V3; fogD: number; sunI: number; moonI: number; hemiI: number; stars: number; sun: V3 }
const mkLook = (top: string, mid: string, bot: string, fog: string, fogD: number, sunI: number, moonI: number, hemiI: number, stars: number, sun: string): Look => ({
  top: hex3(top), mid: hex3(mid), bot: hex3(bot), fog: hex3(fog), fogD, sunI, moonI, hemiI, stars, sun: hex3(sun),
});
const LOOKS: Array<{ t: number; l: Look }> = [
  { t: 0, l: mkLook("#2f7fd8", "#8cc8f0", "#fbe6c0", "#cfe6f2", 0.012, 2.4, 0, 0.85, 0, "#fff0c8") },
  { t: 23, l: mkLook("#2f7fd8", "#8cc8f0", "#fbe6c0", "#cfe6f2", 0.012, 2.4, 0, 0.85, 0, "#fff0c8") },
  { t: T_CATA + 2, l: mkLook("#3a1a44", "#b0455a", "#f08a3c", "#8a4a58", 0.03, 1.0, 0, 0.45, 0.1, "#ff9a5a") },
  { t: T_CATA_END, l: mkLook("#1a0c30", "#6a2450", "#c0402e", "#552848", 0.04, 0.5, 0, 0.35, 0.25, "#ff6a40") },
  { t: T_FIGHT_END - 0.1, l: mkLook("#0a1030", "#14224a", "#1e3050", "#101a34", 0.02, 0, 0.8, 0.4, 1, "#9ab8ff") },
  { t: 70, l: mkLook("#050a24", "#10204a", "#1c3a5a", "#0a1430", 0.022, 0, 1.0, 0.45, 1, "#9ab8ff") },
];
function sampleLook(t: number): Look {
  let i = 0;
  while (i < LOOKS.length - 2 && t >= LOOKS[i + 1].t) i++;
  const a = LOOKS[i], b = LOOKS[i + 1];
  const k = sstep(a.t, b.t, t);
  return {
    top: mix3(a.l.top, b.l.top, k), mid: mix3(a.l.mid, b.l.mid, k), bot: mix3(a.l.bot, b.l.bot, k),
    fog: mix3(a.l.fog, b.l.fog, k), fogD: lerp(a.l.fogD, b.l.fogD, k), sunI: lerp(a.l.sunI, b.l.sunI, k),
    moonI: lerp(a.l.moonI, b.l.moonI, k), hemiI: lerp(a.l.hemiI, b.l.hemiI, k),
    stars: lerp(a.l.stars, b.l.stars, k), sun: mix3(a.l.sun, b.l.sun, k),
  };
}
const cataEnv = (t: number) => (t < T_CATA ? 0 : t < T_CATA_END ? sstep(T_CATA, T_CATA + 5.5, t) : 0);
const surgeEnv = (t: number) => (t < T_SURGE ? 0 : t < T_FIGHT_END ? sstep(T_SURGE, T_SURGE + 2.5, t) : 0);
const flashAt = (t: number) => pulse(t, T_CATA + 0.15, 0.12) * 0.9 + pulse(t, T_CATA + 3.2, 0.1) * 0.5 + pulse(t, T_CATA_END - 0.3, 0.12) * 0.7 + pulse(t, BLOOM_PEAK, 0.25) * 0.4;
const shakeAmount = (t: number) =>
  0.05 * cataEnv(t) * (t < T_CATA_END ? 1 : 0) + 0.04 * surgeEnv(t) * (t > T_CATA_END && t < T_FIGHT_END ? 1 : 0.4 * surgeEnv(t) * (t < T_CALM_END + 20 ? 1 : 0)) * (t < T_CATA ? 0.35 : 1) + 0.03 * pulse(t, BLOOM_PEAK, 0.3);

// ---------------------------------------------------------------- building blocks
function buildGear(radius: number, teeth: number, thickness: number, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, thickness, 24), mat);
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.3, radius * 0.3, thickness * 1.35, 12), mat);
  hub.rotation.x = Math.PI / 2;
  g.add(hub);
  for (let i = 0; i < teeth; i++) {
    const ang = (i / teeth) * Math.PI * 2;
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.22, radius * 0.3, thickness * 0.9), mat);
    tooth.position.set(Math.cos(ang) * (radius + radius * 0.08), Math.sin(ang) * (radius + radius * 0.08), 0);
    tooth.rotation.z = ang;
    g.add(tooth);
  }
  return g;
}

function addVillageCottage(
  parent: THREE.Group, x: number, y: number, z: number, ry: number,
  wallMat: THREE.Material, roofMat: THREE.Material, woodMat: THREE.Material, winMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  pbrBox(g, 3.2, 2.3, 2.8, wallMat, 0, 1.15, 0, { radius: 0.08 });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.55, 1.6, 4), roofMat);
  roof.position.y = 3.05;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  g.add(roof);
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.0, 0.4), woodMat);
  chimney.position.set(0.8, 3.3, -0.4);
  g.add(chimney);
  pbrBox(g, 0.72, 1.35, 0.12, woodMat, 0, 0.68, 1.42, { radius: 0.03 });
  pbrBox(g, 0.56, 0.56, 0.12, winMat, -0.88, 1.35, 1.42, { radius: 0.02, cast: false });
  pbrBox(g, 0.56, 0.56, 0.12, winMat, 0.88, 1.35, 1.42, { radius: 0.02, cast: false });
  parent.add(g);
  return g;
}

/** Deterministic particle cloud: positions are a pure function of time. */
function makeParticles(
  parent: THREE.Object3D, count: number, tex: THREE.Texture, color: string, size: number,
  fn: (i: number, t: number, r: [number, number, number], out: THREE.Vector3) => void,
  additive = true,
) {
  const pos = new Float32Array(count * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color, size, map: tex, transparent: true, depthWrite: false, opacity: 0,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true, fog: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  parent.add(pts);
  const v = new THREE.Vector3();
  const seeds: Array<[number, number, number]> = [];
  for (let i = 0; i < count; i++) seeds.push([hash1(i, 1), hash1(i, 2), hash1(i, 3)]);
  return {
    pts,
    set(t: number, amt: number) {
      pts.visible = amt > 0.01;
      if (!pts.visible) return;
      mat.opacity = clamp01(amt);
      for (let i = 0; i < count; i++) {
        fn(i, t, seeds[i], v);
        pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}

export function buildOpeningStoryWorld(): OpeningStoryRefs {
  const root = new THREE.Group();

  // ---- textures --------------------------------------------------------------
  const softTex = makeCanvasTex(64, 64, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.4, "rgba(255,255,255,0.45)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  }, { repeat: [1, 1] });
  const grassTex = makeCanvasTex(512, 512, (g, w, h) => {
    g.fillStyle = "#4d9141";
    g.fillRect(0, 0, w, h);
    let s = 2026;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 520; i++) {
      g.fillStyle = i % 3 === 0 ? "#7ccf5e" : i % 3 === 1 ? "#3b7633" : "#5aa84a";
      g.globalAlpha = 0.34;
      g.beginPath();
      g.ellipse(rnd() * w, rnd() * h, 8 + rnd() * 20, 5 + rnd() * 14, rnd() * 3.1, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }, { repeat: [6, 6] });

  // ---- shared materials ------------------------------------------------------
  const meadowMat = pbrStd("#ffffff", { map: grassTex, roughness: 0.86 });
  const cobbleMat = pbrStd("#ffffff", { map: texCobbleStone("#9b9182", "#5e5449", 18, [5, 5]), roughness: 0.72 });
  const plankMat = pbrStd("#ffffff", { map: texPlankFloor("#b67d47", "#7c4c24", 12, [2, 2]), roughness: 0.74 });
  const wallMat = pbrStd("#f4e8d2", { roughness: 0.82 });
  const roofRedMat = pbrStd("#c84d3b", { roughness: 0.75 });
  const roofBlueMat = pbrStd("#3c6e9c", { roughness: 0.75 });
  const winGlowMat = new THREE.MeshStandardMaterial({ color: "#fde68a", emissive: new THREE.Color("#f59e0b"), emissiveIntensity: 0.9, roughness: 0.3 });
  const stoneDarkMat = pbrStd("#283042", { roughness: 0.85, metalness: 0.15 });
  const rockMat = new THREE.MeshStandardMaterial({ color: "#686259", roughness: 0.92, flatShading: true });
  const brassMat = pbrBrass("#d6a545", 0.28);

  // ---- global lights ---------------------------------------------------------
  const hemi = new THREE.HemisphereLight("#bfe0ff", "#3a4a2e", 0.8);
  const sunLight = new THREE.DirectionalLight("#fff0c8", 2.4);
  sunLight.position.set(14, 22, 12);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunLight.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 70 });
  const moonLight = new THREE.DirectionalLight("#9ab8ff", 0);
  moonLight.position.set(40, 18, 8);
  root.add(hemi, sunLight, moonLight);

  // ---- sky dome + clouds -----------------------------------------------------
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uBot: { value: new THREE.Color() },
      uStars: { value: 0 }, uTime: { value: 0 }, uFlash: { value: 0 },
    },
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    fragmentShader: `
      varying vec3 vP; uniform vec3 uTop,uMid,uBot; uniform float uStars,uTime,uFlash;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      void main(){
        float y = clamp(vP.y*0.5+0.5, 0.0, 1.0);
        vec3 c = mix(uBot, uMid, smoothstep(0.35,0.55,y));
        c = mix(c, uTop, smoothstep(0.55,1.0,y));
        vec2 g = floor(vec2(atan(vP.x,vP.z)*60.0, vP.y*120.0));
        float s = step(0.992, h(g)) * (0.6+0.4*sin(uTime*2.0 + h(g+3.0)*20.0));
        c += vec3(s) * uStars * smoothstep(0.5,0.8,y);
        c += vec3(0.9,0.95,1.0) * uFlash * 0.6;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), skyMat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  root.add(sky);

  const cloudAnchor = new THREE.Group();
  root.add(cloudAnchor);
  const clouds: Array<{ sp: THREE.Sprite; ang: number; rad: number; y: number; speed: number }> = [];
  for (let i = 0; i < 18; i++) {
    const m = new THREE.SpriteMaterial({ map: softTex, transparent: true, opacity: 0.55, depthWrite: false, fog: false });
    const sp = new THREE.Sprite(m);
    sp.scale.set(40 + hash1(i, 1) * 30, 12 + hash1(i, 2) * 8, 1);
    cloudAnchor.add(sp);
    clouds.push({ sp, ang: hash1(i, 3) * 6.28, rad: 90 + hash1(i, 4) * 50, y: 30 + hash1(i, 5) * 30, speed: 0.004 + hash1(i, 6) * 0.006 });
  }

  // =========================================================================
  // ZONE 1: VILLAGE
  // =========================================================================
  const villageGroup = new THREE.Group();
  root.add(villageGroup);

  pbrBox(villageGroup, 26, 2.0, 26, meadowMat, -15.5, -1.0, 6, { radius: 0.2 });
  pbrBox(villageGroup, 26, 2.0, 26, meadowMat, 15.5, -1.0, 6, { radius: 0.2 });
  const riverBed = new THREE.Mesh(new THREE.PlaneGeometry(14, 34), pbrWetGround("#364552", 55, [4, 6]));
  riverBed.rotation.x = -Math.PI / 2;
  riverBed.position.set(0, -1.35, 6);
  villageGroup.add(riverBed);
  const villageRiver = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.2, 32), pbrGlass("#38bdf8", { opacity: 0.72, roughness: 0.08, ior: 1.33, seed: 111 }));
  villageRiver.position.set(0, -0.42, 6);
  villageGroup.add(villageRiver);

  const bridgeGroup = new THREE.Group();
  villageGroup.add(bridgeGroup);
  pbrBox(bridgeGroup, 8.2, 0.26, 2.8, plankMat, 0, 0.24, 6.0, { radius: 0.05 });
  addTimberFence(bridgeGroup, -4.0, 4.7, 4.0, 4.7, 5, 1.0);
  addTimberFence(bridgeGroup, -4.0, 7.3, 4.0, 7.3, 5, 1.0);
  pbrBox(villageGroup, 26, 0.06, 3.0, cobbleMat, 0, 0.02, 6.0, { radius: 0.02, cast: false });

  // lamp posts (light up when the sky turns)
  const lampLights: THREE.PointLight[] = [];
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: "#ffd48a", transparent: true, opacity: 0 });
  for (const lx of [-3.8, 3.8]) {
    pbrCyl(bridgeGroup, 0.05, 0.07, 1.5, stoneDarkMat, lx, 0.9, 4.6, { seg: 8 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), lampGlowMat);
    bulb.position.set(lx, 1.7, 4.6);
    bridgeGroup.add(bulb);
    lampLights.push(addPbrPointLight(villageGroup, "#ffb866", 0, 9, lx, 1.8, 4.6) as THREE.PointLight);
  }

  const cot1 = addVillageCottage(villageGroup, -7.8, 0, 2.0, 0.45, wallMat, roofRedMat, plankMat, winGlowMat);
  const cot2 = addVillageCottage(villageGroup, 8.2, 0, 1.8, -0.5, wallMat, roofBlueMat, plankMat, winGlowMat);
  addVillageCottage(villageGroup, -8.5, 0, 10.6, 0.9, wallMat, roofBlueMat, plankMat, winGlowMat);

  const millWheel = new THREE.Group();
  millWheel.position.set(-3.3, 0.85, 1.8);
  const millRing = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.14, 8, 24), plankMat);
  millRing.rotation.y = Math.PI / 2;
  millWheel.add(millRing);
  for (let i = 0; i < 8; i++) {
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 2.7), plankMat);
    paddle.rotation.x = (i / 8) * Math.PI * 2;
    millWheel.add(paddle);
  }
  villageGroup.add(millWheel);

  // trees + lifters
  const t1 = addFoliageTree(villageGroup, -11.5, 5.5, { height: 5.2, crownScale: 1.2, seed: 101 });
  const t2 = addFoliageTree(villageGroup, 11.2, 9.8, { height: 5.0, crownScale: 1.15, seed: 102 });
  const t3 = addFoliageTree(villageGroup, 7.2, 11.8, { height: 4.5, crownScale: 1.0, seed: 103 });
  addFoliageTree(villageGroup, -6.2, -3.4, { height: 5.4, crownScale: 1.25, seed: 104 });
  addFoliageTree(villageGroup, 6.4, -4.0, { height: 5.0, crownScale: 1.1, seed: 105 });
  const lifters = [
    { obj: t1 as THREE.Object3D, delay: 0.4, height: 11, tilt: 0.5, spin: 0.25 },
    { obj: t2 as THREE.Object3D, delay: 1.0, height: 13, tilt: -0.6, spin: -0.2 },
    { obj: t3 as THREE.Object3D, delay: 1.6, height: 9, tilt: 0.4, spin: 0.3 },
    { obj: cot1 as THREE.Object3D, delay: 0.8, height: 10, tilt: -0.3, spin: 0.15 },
    { obj: cot2 as THREE.Object3D, delay: 1.3, height: 12, tilt: 0.35, spin: -0.18 },
  ].map((l) => ({ ...l, baseX: l.obj.position.x, baseY: l.obj.position.y, baseZ: l.obj.position.z, ry: l.obj.rotation.y }));

  addBoulderCluster(villageGroup, -5.2, 9.2, 1.1, "#7c756b", 51);
  addBoulderCluster(villageGroup, 5.8, 3.2, 1.0, "#756d63", 52);

  // layered, hazed mountains
  const ridgeMats: Array<{ m: THREE.MeshStandardMaterial; haze: number }> = [];
  for (let layer = 0; layer < 3; layer++) {
    const m = new THREE.MeshStandardMaterial({ color: "#6a7a8a", roughness: 1, flatShading: true });
    ridgeMats.push({ m, haze: 0.25 + layer * 0.28 });
    for (let i = -4; i <= 4; i++) {
      const mh = 8 + ((Math.abs(i) + layer) % 3) * 3.2 + layer * 2;
      const mtn = new THREE.Mesh(new THREE.ConeGeometry(7.5 + layer, mh, 6), m);
      mtn.position.set(i * 9.5 + layer * 3, mh * 0.42 - 1, -18 - layer * 9 - Math.abs(i));
      villageGroup.add(mtn);
    }
  }

  // cataclysm props
  const risingWaterMat = new THREE.MeshStandardMaterial({ color: "#38bdf8", emissive: new THREE.Color("#0284c7"), emissiveIntensity: 0.85, roughness: 0.1, transparent: true, opacity: 0.85 });
  const risingWaterBlobs: Array<{ mesh: THREE.Mesh; bx: number; bz: number; speed: number }> = [];
  for (let i = 0; i < 20; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.28 + (i % 4) * 0.16, 12, 10), risingWaterMat);
    const bx = ((i * 1.7) % 5.2) - 2.6, bz = -2 + ((i * 2.3) % 15);
    m.visible = false;
    villageGroup.add(m);
    risingWaterBlobs.push({ mesh: m, bx, bz, speed: 0.8 + (i % 5) * 0.35 });
  }
  const risingRocks: Array<{ mesh: THREE.Mesh; bx: number; bz: number; rot: number }> = [];
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 + (i % 3) * 0.35, 0), rockMat);
    m.visible = false;
    villageGroup.add(m);
    risingRocks.push({ mesh: m, bx: ((i * 3.7) % 18) - 9, bz: -4 + ((i * 2.9) % 16), rot: (i % 2 === 0 ? 1 : -1) * 0.8 });
  }

  // ground cracks
  const crackMat = new THREE.MeshBasicMaterial({ color: "#ff8a3c", transparent: true, opacity: 0, side: THREE.DoubleSide });
  const cracks: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const c = new THREE.Mesh(new THREE.PlaneGeometry(3.5 + hash1(i, 1) * 2, 0.12), crackMat);
    c.rotation.x = -Math.PI / 2;
    c.rotation.z = hash1(i, 2) * 3.14;
    c.position.set(-6 + i * 2.4, 0.05, 3 + hash1(i, 3) * 9);
    c.scale.set(0.001, 0.001, 1);
    villageGroup.add(c);
    cracks.push(c);
  }

  // sky rift
  const riftGroup = new THREE.Group();
  riftGroup.position.set(0, 15.5, -14);
  riftGroup.visible = false;
  const riftMat = new THREE.MeshBasicMaterial({ color: "#7dd3fc", transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const bolts: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const bolt = new THREE.Mesh(new THREE.PlaneGeometry(7.2 - Math.abs(i - 3) * 0.7, 0.55), riftMat);
    bolt.position.set((i - 3) * 3.4, Math.sin(i * 1.3) * 1.9, 0);
    bolt.rotation.z = (i % 2 === 0 ? 1 : -1) * (0.25 + i * 0.06);
    riftGroup.add(bolt);
    bolts.push(bolt);
  }
  const riftGlowMat = new THREE.SpriteMaterial({ map: softTex, color: "#7dd3fc", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const riftGlow = new THREE.Sprite(riftGlowMat);
  riftGlow.scale.set(34, 18, 1);
  riftGroup.add(riftGlow);
  const riftLight = addPbrPointLight(riftGroup, "#7dd3fc", 0, 60, 0, 0, 8) as THREE.PointLight;
  villageGroup.add(riftGroup);

  // birds + butterflies
  const birdMat = new THREE.MeshBasicMaterial({ color: "#2a2a30", side: THREE.DoubleSide });
  const birds: Array<{ g: THREE.Group; wl: THREE.Mesh; wr: THREE.Mesh; a0: number; rad: number; h: number; sp: number; ph: number }> = [];
  for (let i = 0; i < 7; i++) {
    const g = new THREE.Group();
    const wl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.18), birdMat);
    const wr = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.18), birdMat);
    wl.position.x = -0.25; wr.position.x = 0.25;
    g.add(wl, wr);
    villageGroup.add(g);
    birds.push({ g, wl, wr, a0: hash1(i, 1) * 6.28, rad: 9 + hash1(i, 2) * 6, h: 9 + hash1(i, 3) * 4, sp: 0.18 + hash1(i, 4) * 0.1, ph: hash1(i, 5) * 6 });
  }
  const bflyMats = ["#ffb347", "#f472b6", "#a78bfa"].map((c) => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
  const butterflies: Array<{ g: THREE.Group; wl: THREE.Mesh; wr: THREE.Mesh; cx: number; cz: number; rad: number; ph: number }> = [];
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    const wl = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.12), bflyMats[i % 3]);
    const wr = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.12), bflyMats[i % 3]);
    wl.position.x = -0.08; wr.position.x = 0.08;
    g.add(wl, wr);
    villageGroup.add(g);
    butterflies.push({ g, wl, wr, cx: -6 + i * 2.4, cz: 3 + hash1(i, 2) * 7, rad: 1 + hash1(i, 3), ph: hash1(i, 4) * 6 });
  }

  // village particles
  const pollenSys = makeParticles(villageGroup, 90, softTex, "#fff3b0", 0.12, (i, t, r, o) => {
    o.set(-12 + r[0] * 24 + Math.sin(t * 0.3 + i) * 0.8, 0.5 + fract(r[1] + t * 0.03) * 5, 0 + r[2] * 16 + Math.cos(t * 0.25 + i) * 0.8);
  });
  const smokeSys = makeParticles(villageGroup, 40, softTex, "#cfcfd6", 0.7, (i, t, r, o) => {
    const u = fract(t * 0.18 + r[0]);
    o.set(-7.0 + Math.sin(u * 5 + i) * 0.4 + u * 1.2, 4.0 + u * 3.5, 1.7 + Math.cos(u * 4 + i) * 0.3);
  }, false);
  const dustSys = makeParticles(villageGroup, 120, softTex, "#e8b890", 0.35, (i, t, r, o) => {
    const u = fract(t * 0.4 * (0.5 + r[0]) + r[1]);
    o.set(-10 + r[2] * 20, 0.1 + u * 7, 2 + r[0] * 10 + Math.sin(t + i) * 0.5);
  });
  const leafSys = makeParticles(villageGroup, 60, softTex, "#7ccf5e", 0.22, (i, t, r, o) => {
    const u = fract(t * 0.25 * (0.6 + r[0]) + r[1]);
    o.set(-8 + r[2] * 16 + Math.sin(t * 2 + i) * 1.2, 0.3 + u * 12, 2 + r[0] * 9);
  });

  // =========================================================================
  // ZONE 2: MACHINE CHAMBER
  // =========================================================================
  const chamber = new THREE.Group();
  chamber.position.set(0, -24, 0);
  root.add(chamber);

  pbrCyl(chamber, 12, 12, 0.6, stoneDarkMat, 0, -3.5, 0, { seg: 24 });
  pbrBox(chamber, 22, 0.5, 16, stoneDarkMat, 0, 7.2, 0, { radius: 0.1 });
  for (const [px, pz] of [[-5.6, -3.5], [5.6, -3.5], [-6.2, 3.2], [6.2, 3.2]] as const) {
    pbrCyl(chamber, 0.75, 0.9, 10.5, stoneDarkMat, px, 1.8, pz, { seg: 12 });
  }
  pbrBox(chamber, 6.2, 0.3, 2.4, brassMat, 0, -2.0, 2.5, { radius: 0.05 });

  const coreMat = new THREE.MeshStandardMaterial({ color: "#38bdf8", emissive: new THREE.Color("#0ea5e9"), emissiveIntensity: 1.6, roughness: 0.15, metalness: 0.3 });
  const coreSphere = new THREE.Mesh(new THREE.OctahedronGeometry(1.7, 1), coreMat);
  coreSphere.position.set(0, 1.0, -1.6);
  const coreRing = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.16, 10, 40), coreMat);
  coreRing.position.set(0, 1.0, -1.6);
  const coreHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: "#38bdf8", transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
  coreHalo.position.set(0, 1.0, -1.6);
  coreHalo.scale.set(9, 9, 1);
  chamber.add(coreSphere, coreRing, coreHalo);

  const shockRing = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.65, 40), new THREE.MeshBasicMaterial({ color: "#7dd3fc", side: THREE.DoubleSide, transparent: true, opacity: 0 }));
  shockRing.position.set(0, 1.0, -1.2);
  chamber.add(shockRing);

  const shardMat = new THREE.MeshStandardMaterial({ color: "#7dd3fc", emissive: new THREE.Color("#38bdf8"), emissiveIntensity: 1.2, flatShading: true });
  const shards: THREE.Mesh[] = [];
  for (let i = 0; i < 10; i++) {
    const s = new THREE.Mesh(new THREE.TetrahedronGeometry(0.18 + (i % 3) * 0.06), shardMat);
    s.position.set(0, 1.0, -1.6);
    chamber.add(s);
    shards.push(s);
  }

  const chamberLight = addPbrPointLight(chamber, "#38bdf8", 8.0, 24, 0, 1.8, 1.2) as THREE.PointLight;
  const redSurgeLight = addPbrPointLight(chamber, "#f43f5e", 0.0, 20, 0, 2.5, -1.0) as THREE.PointLight;

  const gears: THREE.Group[] = [
    buildGear(2.8, 14, 0.45, brassMat), buildGear(2.0, 10, 0.45, brassMat), buildGear(3.4, 18, 0.4, brassMat),
    buildGear(1.8, 10, 0.4, brassMat), buildGear(2.4, 12, 0.4, brassMat),
  ];
  gears[0].position.set(-3.4, 1.2, -2.4);
  gears[1].position.set(3.2, 0.2, -2.2);
  gears[2].position.set(0, 3.6, -3.2);
  gears[3].position.set(-4.2, -1.2, 0.2);
  gears[4].position.set(4.0, -1.0, 0.4);
  gears.forEach((g) => chamber.add(g));

  // lightning arcs core -> gears
  const ARC_PTS = 14;
  const arcs = gears.map((_, i) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(ARC_PTS * 3), 3));
    const mat = new THREE.LineBasicMaterial({ color: "#a5e8ff", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    chamber.add(line);
    return { i, geo, mat };
  });

  const emberSys = makeParticles(chamber, 140, softTex, "#ffb060", 0.16, (i, t, r, o) => {
    const u = fract(t * 0.3 * (0.5 + r[0]) + r[1]);
    o.set(-8 + r[2] * 16 + Math.sin(t + i) * 0.5, -3 + u * 11, -4 + r[0] * 9);
  });
  const moteSys = makeParticles(chamber, 80, softTex, "#bfe9ff", 0.1, (i, t, r, o) => {
    o.set(-9 + r[0] * 18 + Math.sin(t * 0.4 + i) * 0.6, -2 + r[1] * 8 + Math.cos(t * 0.3 + i) * 0.4, -5 + r[2] * 11);
  });

  // =========================================================================
  // ZONE 3: GLADE
  // =========================================================================
  const glade = new THREE.Group();
  glade.position.set(48, 0, 0);
  root.add(glade);

  pbrBox(glade, 24, 1.2, 24, meadowMat, 0, -0.6, 0, { radius: 0.2 });
  addFoliageTree(glade, -5.2, -3.2, { height: 5.0, crownScale: 1.2, seed: 201, leafColor: "#2d5f3e" });
  addFoliageTree(glade, 5.4, -2.8, { height: 5.2, crownScale: 1.25, seed: 202, leafColor: "#2d5f3e" });
  addFoliageTree(glade, -4.6, 4.5, { height: 4.4, crownScale: 1.0, seed: 203, leafColor: "#285538" });
  addBoulderCluster(glade, -2.8, -1.6, 0.9, "#5d6470", 71);
  addBoulderCluster(glade, 3.2, 2.2, 1.0, "#5d6470", 72);

  const gladeFlower = new THREE.Group();
  gladeFlower.position.set(1.2, 0, -0.8);
  const fPetalMat = new THREE.MeshStandardMaterial({ color: "#38bdf8", emissive: new THREE.Color("#0ea5e9"), emissiveIntensity: 0.5, roughness: 0.25 });
  pbrCyl(gladeFlower, 0.48, 0.65, 0.22, stoneDarkMat, 0, 0.11, 0, { seg: 12 });
  pbrCyl(gladeFlower, 0.05, 0.075, 0.72, pbrStd("#2d7a47"), 0, 0.52, 0, { seg: 8 });
  const fHead = new THREE.Group();
  fHead.position.y = 0.62;
  fHead.add(new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), pbrGold("#fde047", 0.2)));
  const petals: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), fPetalMat);
    p.position.set(Math.sin(a) * 0.28, 0.04, Math.cos(a) * 0.28);
    p.rotation.y = a;
    fHead.add(p);
    petals.push(p);
  }
  gladeFlower.add(fHead);
  const gladeFlowerLight = addPbrPointLight(gladeFlower, "#38bdf8", 1.2, 10.0, 0, 1.25, 0) as THREE.PointLight;
  const flowerGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: "#7dd3fc", transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending, depthWrite: false }));
  flowerGlow.position.set(0, 0.9, 0);
  gladeFlower.add(flowerGlow);
  const groundGlow = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }));
  groundGlow.rotation.x = -Math.PI / 2;
  groundGlow.position.y = 0.03;
  gladeFlower.add(groundGlow);
  const bloomRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 48), new THREE.MeshBasicMaterial({ color: "#bfe9ff", side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false }));
  bloomRing.rotation.x = -Math.PI / 2;
  bloomRing.position.y = 0.06;
  bloomRing.visible = false;
  gladeFlower.add(bloomRing);
  const beamMat = new THREE.MeshBasicMaterial({ color: "#7dd3fc", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.7, 12, 20, 1, true), beamMat);
  beam.position.y = 6;
  gladeFlower.add(beam);
  glade.add(gladeFlower);

  // ridge + tower
  const ridgeGroup = new THREE.Group();
  ridgeGroup.position.set(0, 0, -15.6);
  for (let i = -3; i <= 3; i++) {
    const r = 2.6 + (Math.abs(i) % 2) * 0.7;
    const h = 4.0 + (i === 0 ? 0.3 : (Math.abs(i) % 2) * 0.8);
    const spire = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), rockMat);
    spire.scale.set(1.25, h / r, 1.0);
    spire.position.set(i * 3.1, h * 0.35 - 0.85, (Math.abs(i) % 2) * -0.8);
    spire.rotation.y = i * 0.7;
    spire.castShadow = true;
    spire.receiveShadow = true;
    ridgeGroup.add(spire);
  }
  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(20, 0.45, 4.8), meadowMat);
  ridgeCap.position.set(0, 3.65, 1.2);
  ridgeCap.receiveShadow = true;
  ridgeGroup.add(ridgeCap);
  glade.add(ridgeGroup);
  pbrCyl(glade, 1.5, 1.8, 7.0, stoneDarkMat, 0, 6.8, -16.5, { seg: 12 });
  pbrCyl(glade, 0.15, 1.6, 2.4, brassMat, 0, 11.4, -16.5, { seg: 12 });
  const beaconGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: "#ff4060", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  beaconGlow.position.set(0, 12.2, -16.5);
  beaconGlow.scale.set(8, 8, 1);
  glade.add(beaconGlow);
  const shadowLight = addPbrPointLight(glade, "#ff4060", 0, 22, 0, 6, -12) as THREE.PointLight;

  const fireflySys = makeParticles(glade, 90, softTex, "#e6ff9a", 0.16, (i, t, r, o) => {
    o.set(-10 + r[0] * 20 + Math.sin(t * 0.5 + i) * 1.2, 0.4 + r[1] * 3.5 + Math.sin(t * 1.3 + i * 2) * 0.3, -6 + r[2] * 14 + Math.cos(t * 0.4 + i) * 1.2);
  });
  const sporeSys = makeParticles(glade, 100, softTex, "#9fe8ff", 0.14, (i, t, r, o) => {
    const u = fract(t * 0.22 * (0.5 + r[0]) + r[1]);
    const ang = r[2] * 6.28 + t * 0.6;
    o.set(1.2 + Math.cos(ang) * (0.3 + u * 3.2), 0.9 + u * 6, -0.8 + Math.sin(ang) * (0.3 + u * 3.2));
  });
  const mistSys = makeParticles(glade, 40, softTex, "#aebde0", 1.6, (i, t, r, o) => {
    o.set(-11 + r[0] * 22 + Math.sin(t * 0.15 + i) * 1.5, 0.3 + r[1] * 0.6, -8 + r[2] * 16);
  }, false);

  // =========================================================================
  // ACTORS
  // =========================================================================
  const hero = new GameDoodleActor(HERO_OUTFIT, { scale: 1.0, seed: 7 });
  const shadow = new GameDoodleActor(SHADOW_OUTFIT, { scale: 1.05, seed: 19 });
  const villager1 = new GameDoodleActor(SIDE_OUTFITS.ordinaryMan, { scale: 1.0, seed: 21 });
  const villager2 = new GameDoodleActor(SIDE_OUTFITS.ordinaryWoman, { scale: 1.0, seed: 22 });
  const kid = new GameDoodleActor(SIDE_OUTFITS.youngBoy, { scale: 0.85, seed: 23 });
  root.add(hero.group, shadow.group, villager1.group, villager2.group, kid.group);

  const mk = (x: number, y: number, z: number, yaw: number, mode: string, expr: string, phase: number, squash: number, t: number, camPos: THREE.Vector3): ActorFrame =>
    ({
      pos: new THREE.Vector3(x, y, z), yaw, visualRoll: 0, gravDir: -1, camPos,
      mode, phase: ((phase % 1) + 1) % 1, expr, squash, timeSec: t, grounded: true,
    }) as unknown as ActorFrame;
  const BRIDGE_TOP = 0.37;
  const groundY = (x: number, z: number) => (Math.abs(x) < 4.1 && z > 4.6 && z < 7.4 ? BRIDGE_TOP : 0);
  const path = (pts: Array<[number, number]>, u: number) => {
    const n = pts.length - 1;
    const f = clamp01(u) * n, i = Math.min(n - 1, Math.floor(f)), k = f - i;
    const a = pts[i], b = pts[i + 1];
    let dist = 0;
    for (let j = 0; j < i; j++) dist += Math.hypot(pts[j + 1][0] - pts[j][0], pts[j + 1][1] - pts[j][1]);
    dist += Math.hypot(b[0] - a[0], b[1] - a[1]) * k;
    return { x: lerp(a[0], b[0], k), z: lerp(a[1], b[1], k), dx: b[0] - a[0], dz: b[1] - a[1], dist };
  };

  // =========================================================================
  // ANIMATION
  // =========================================================================
  const dummy = new THREE.Vector3();
  const update = (t: number, camPos: THREE.Vector3) => {
    const L = sampleLook(t);
    const flash = flashAt(t);
    const cat = cataEnv(t);
    const surge = surgeEnv(t);
    const bloomK = sstep(BLOOM_START, BLOOM_PEAK, t);
    const ridgeK = sstep(T_RIDGE, T_RIDGE + 1.5, t);
    const inChamberZone = (t >= T_CALM_END && t < T_CATA) || (t >= T_CATA_END && t < T_FIGHT_END);

    villageGroup.visible = t < T_CALM_END + 0.5 || (t >= T_CATA - 0.5 && t < T_CATA_END + 0.5);
    chamber.visible = inChamberZone || Math.abs(t - T_CALM_END) < 0.5 || Math.abs(t - T_CATA_END) < 0.5;
    glade.visible = t >= T_FIGHT_END - 0.5;

    // sky + lights
    root.worldToLocal(dummy.copy(camPos));
    sky.position.copy(dummy);
    sky.visible = !inChamberZone;
    cloudAnchor.position.set(dummy.x, 0, dummy.z);
    cloudAnchor.visible = !inChamberZone;
    const u = skyMat.uniforms;
    (u.uTop.value as THREE.Color).setRGB(...L.top);
    (u.uMid.value as THREE.Color).setRGB(...L.mid);
    (u.uBot.value as THREE.Color).setRGB(...L.bot);
    u.uStars.value = L.stars;
    u.uTime.value = t;
    u.uFlash.value = flash;
    for (const c of clouds) {
      const a = c.ang + t * c.speed;
      c.sp.position.set(Math.cos(a) * c.rad, c.y, Math.sin(a) * c.rad);
      const cc = mix3(mix3(L.mid, [1, 1, 1], 0.5), L.fog, 0.3);
      c.sp.material.color.setRGB(cc[0], cc[1], cc[2]);
    }
    ridgeMats.forEach(({ m, haze }) => {
      const c = mix3(mix3(L.bot, L.top, 0.4), L.fog, haze);
      m.color.setRGB(c[0], c[1], c[2]);
    });
    sunLight.intensity = L.sunI;
    sunLight.color.setRGB(...L.sun);
    moonLight.intensity = L.moonI;
    hemi.intensity = L.hemiI + flash * 1.3;
    hemi.color.setRGB(...L.mid);

    // ---- village
    if (villageGroup.visible) {
      const tc = t - T_CATA;
      millWheel.rotation.z = -t * 1.1;
      villageRiver.position.y = -0.42 - cat * 0.3;
      bridgeGroup.position.y = Math.sin(t * 47) * 0.012 * cat;
      const lampK = t >= T_CATA ? sstep(T_CATA + 1.5, T_CATA + 5, t) : 0;
      lampLights.forEach((l, i) => (l.intensity = lampK * (1.7 + Math.sin(t * 9 + i * 2) * 0.25 + flash * 3)));
      lampGlowMat.opacity = lampK * 0.9;
      winGlowMat.emissiveIntensity = 0.6 + 0.4 * lampK + 0.08 * Math.sin(t * 6.1);

      lifters.forEach((l, i) => {
        const k = t >= T_CATA ? sstep(0, 3.5, tc - l.delay) : 0;
        const tremor = t >= T_CATA ? sstep(0, 0.4, tc) * (1 - k) : 0;
        l.obj.position.set(
          l.baseX + Math.sin(t * 53 + i * 3.1) * 0.025 * tremor,
          l.baseY + k * l.height + k * 0.18 * Math.sin(t * 1.7 + i * 1.9),
          l.baseZ + Math.cos(t * 47 + i) * 0.025 * tremor,
        );
        l.obj.rotation.z = Math.sin(t * 1.2 + i) * 0.012 * (1 + cat * 2.5) + k * l.tilt * 0.45;
        l.obj.rotation.x = k * Math.sin(t * 0.9 + i) * 0.12;
        l.obj.rotation.y = l.ry + k * Math.max(0, tc - l.delay) * l.spin;
      });

      const crackK = sstep(T_CATA + 0.3, T_CATA + 3, t) * (t < T_CATA_END ? 1 : 0);
      crackMat.opacity = crackK * (0.7 + 0.3 * Math.sin(t * 3));
      cracks.forEach((c) => c.scale.set(Math.max(0.001, crackK), Math.max(0.001, crackK), 1));

      risingWaterBlobs.forEach((b, idx) => {
        b.mesh.visible = cat > 0.05;
        if (b.mesh.visible) {
          b.mesh.position.set(b.bx + Math.sin(t * 2 + idx) * 0.35, -0.3 + ((Math.max(0, tc) * b.speed * 1.4) % 14), b.bz);
          b.mesh.scale.setScalar(1 + 0.12 * Math.sin(t * 6 + idx));
        }
      });
      risingRocks.forEach((r, idx) => {
        r.mesh.visible = cat > 0.05;
        if (r.mesh.visible) {
          const rise = Math.min(13, Math.max(0, tc) * (0.75 + (idx % 3) * 0.28));
          r.mesh.position.set(r.bx, -0.3 + rise + Math.sin(t * 1.6 + idx) * 0.25, r.bz);
          r.mesh.rotation.set(t * r.rot, t * r.rot * 0.7, 0);
        }
      });

      const riftK = sstep(T_CATA + 0.5, T_CATA + 4.5, t) * (t < T_CATA_END ? 1 : 0);
      riftGroup.visible = riftK > 0.001;
      if (riftGroup.visible) {
        riftGroup.rotation.z = Math.sin(t * 0.3) * 0.02;
        riftMat.opacity = Math.min(1, riftK * (0.85 + 0.15 * Math.sin(t * 14)) + flash * 0.15);
        bolts.forEach((b) => b.scale.set(0.15 + 0.85 * riftK, 0.2 + 0.8 * riftK, 1));
        riftGlowMat.opacity = Math.min(1, riftK * 0.55 + flash * 0.4);
        riftLight.intensity = riftK * (9 + 4 * Math.sin(t * 13)) + flash * 40;
      }

      const scatter = sstep(T_CATA, T_CATA + 4, t);
      birds.forEach((b) => {
        b.g.visible = t < T_CATA_END;
        const a = b.a0 + t * b.sp * (1 + scatter * 3), r = b.rad * (1 + scatter * 3.5);
        b.g.position.set(Math.cos(a) * r, b.h + scatter * 10, 6 + Math.sin(a) * r);
        b.g.rotation.y = yawOf(-Math.sin(a), Math.cos(a));
        const f = Math.sin(t * (9 + scatter * 6) + b.ph) * 0.6;
        b.wl.rotation.z = f; b.wr.rotation.z = -f;
      });
      const bfK = 1 - sstep(T_CATA - 0.2, T_CATA + 0.8, t);
      butterflies.forEach((b) => {
        b.g.visible = bfK > 0.01;
        const a1 = t * 0.5 + b.ph, a2 = t * 0.7 + b.ph * 1.3;
        b.g.position.set(b.cx + Math.cos(a1) * b.rad, 0.7 + 0.35 * Math.sin(t * 1.9 + b.ph), b.cz + Math.sin(a2) * b.rad * 0.8);
        b.g.rotation.y = yawOf(-Math.sin(a1), Math.cos(a2));
        b.g.scale.setScalar(bfK);
        const f = Math.sin(t * 20 + b.ph) * 0.9;
        b.wl.rotation.z = f; b.wr.rotation.z = -f;
      });

      smokeSys.set(t, 0.4 * (1 - cat * 0.3));
      pollenSys.set(t, 0.8 * (1 - sstep(T_CATA, T_CATA + 2, t)));
      leafSys.set(t, cat);
      dustSys.set(t, cat * 0.6);
    }

    // ---- chamber
    if (chamber.visible) {
      const ang = 0.25 * t + 3.6 * surge * Math.max(0, t - T_SURGE) * 0.5;
      gears.forEach((g, i) => (g.rotation.z = ang * [1, -1.35, 0.8, -1.5, 1.2][i]));
      coreRing.rotation.set(Math.sin(t * 1.8) * 0.4, t * (0.5 + surge * 2.2), 0);
      coreSphere.rotation.y = t * 0.4;
      coreHalo.scale.set(9 + surge * 5, 9 + surge * 5, 1);
      (coreHalo.material as THREE.SpriteMaterial).opacity = 0.35 + surge * 0.5;
      coreMat.emissiveIntensity = 0.8 + surge * 2.6 + Math.sin(t * 8) * surge * 0.6;
      shards.forEach((s, i) => {
        const a = (i / shards.length) * Math.PI * 2 + t * 0.6 * (i % 2 ? 1 : -1);
        s.position.set(Math.cos(a) * 3.2, 1 + Math.sin(a * 1.3 + i) * 1.1, -1.6 + Math.sin(a) * 3.2);
        s.rotation.set(t * 1.3 + i, a, 0);
      });
      chamberLight.intensity = 6.0 + surge * 7.0;
      redSurgeLight.intensity = surge * (4.0 + Math.sin(t * 16) * 2.5);
      const pc = (t * 1.6) % 1;
      shockRing.visible = surge > 0.2;
      shockRing.scale.setScalar(1 + pc * 4.2);
      (shockRing.material as THREE.MeshBasicMaterial).opacity = surge * (1 - pc) * 0.8;

      for (const a of arcs) {
        const g = gears[a.i].position;
        const arr = a.geo.attributes.position.array as Float32Array;
        for (let j = 0; j < ARC_PTS; j++) {
          const k = j / (ARC_PTS - 1), env = Math.sin(Math.PI * k) * 0.4;
          arr[j * 3] = lerp(0, g.x, k) + (Math.sin(t * 41 + a.i * 13 + j * 7.3) * 0.5 + Math.sin(t * 67 + j * 3.1) * 0.5) * env;
          arr[j * 3 + 1] = lerp(1.0, g.y, k) + (Math.sin(t * 53 + a.i * 5 + j * 4.7) * 0.5 + Math.sin(t * 71 + j * 2.3) * 0.5) * env;
          arr[j * 3 + 2] = lerp(-1.6, g.z, k) + Math.sin(t * 59 + a.i * 3 + j * 5.9) * env * 0.6;
        }
        a.geo.attributes.position.needsUpdate = true;
        a.mat.opacity = surge * (0.25 + 0.75 * Math.max(0, Math.sin(t * 23 + a.i * 2.1)));
      }
      emberSys.set(t, 0.4 + 0.6 * surge);
      moteSys.set(t, 0.7);
    }

    // ---- glade
    if (glade.visible) {
      petals.forEach((p, i) => {
        const a = (i / petals.length) * Math.PI * 2;
        p.rotation.set(lerp(-1.3, -0.25, bloomK) + Math.sin(t * 2 + i) * 0.04 * bloomK, a, 0);
        p.scale.set(0.75 * lerp(0.55, 1, bloomK), 0.35 * lerp(0.6, 1, bloomK), 1.45 * lerp(0.7, 1, bloomK));
      });
      fHead.position.y = lerp(0.62, 0.92, bloomK);
      fHead.rotation.y = t * 0.55;
      fPetalMat.emissiveIntensity = 0.5 + 1.3 * bloomK + Math.sin(t * 3.5) * 0.4 * bloomK;
      gladeFlowerLight.intensity = 1.2 + 4.0 * bloomK + 6 * pulse(t, BLOOM_PEAK, 0.5);
      (flowerGlow.material as THREE.SpriteMaterial).opacity = 0.15 + 0.55 * bloomK;
      flowerGlow.scale.setScalar(2.5 + 3.5 * bloomK);
      groundGlow.scale.setScalar(2 + 6 * bloomK);
      (groundGlow.material as THREE.MeshBasicMaterial).opacity = 0.2 + 0.5 * bloomK;
      const ringK = clamp01((t - BLOOM_PEAK + 0.2) / 2.2);
      bloomRing.visible = ringK > 0 && ringK < 1;
      bloomRing.scale.setScalar(0.5 + ringK * 9);
      (bloomRing.material as THREE.MeshBasicMaterial).opacity = (1 - ringK) * 0.9;
      beamMat.opacity = bloomK * 0.22 + 0.3 * pulse(t, BLOOM_PEAK, 0.4);
      (beaconGlow.material as THREE.SpriteMaterial).opacity = ridgeK * (0.6 + 0.3 * Math.sin(t * 2.6));
      shadowLight.intensity = ridgeK * (3.5 + Math.sin(t * 5) * 0.5);
      fireflySys.set(t, 0.9);
      sporeSys.set(t, bloomK);
      mistSys.set(t, 0.18);
    }

    // ---- actors
    const inVillage = t < T_CALM_END || (t >= T_CATA && t < T_CATA_END);
    const inChamber = t >= T_CATA_END && t < T_FIGHT_END;
    const inGlade = t >= T_FIGHT_END && t < T_HIDE;
    villager1.group.visible = villager2.group.visible = kid.group.visible = inVillage;

    if (inVillage) {
      if (t < T_CALM_END) {
        villager1.update(mk(-1.4, BRIDGE_TOP, 6.1, 1.4 + Math.sin(t * 0.7) * 0.08, "stand", "smile", 0, 0.012 * Math.sin(t * 2.1), t, camPos));
        villager2.update(mk(1.5, BRIDGE_TOP, 5.9, -1.4 + Math.sin(t * 0.6 + 1) * 0.08, "stand", "smile", 0, 0.012 * Math.sin(t * 1.9 + 1), t, camPos));
        const raw = 0.55 * t + 0.9, range = 1.8, m = Math.abs(((raw % (2 * range)) + 2 * range) % (2 * range) - range);
        const x = -0.9 + (range - m);
        const dir = Math.cos(raw * Math.PI / range) < 0 ? -1 : 1;
        kid.update(mk(x, groundY(x, 6.4), 6.4, dir * Math.PI / 2, "walk", "smile", (0.55 * t) / 0.8, 0, t, camPos));
      } else {
        const tc = t - T_CATA;
        const tremble = Math.sin(t * 40) * 0.01 * (1 - sstep(0.9, 1.1, tc));
        const p1 = path([[-1.4, 6.1], [-3.6, 6.5], [-5.6, 7.6], [-6.4, 8.6]], sstep(1.0, 4.6, tc));
        if (tc < 1.0) villager1.update(mk(-1.4 + tremble, BRIDGE_TOP, 6.1, 0.3, "shock", "gasp", 0, 0.02 * Math.sin(t * 30), t, camPos));
        else if (tc < 4.6) villager1.update(mk(p1.x, groundY(p1.x, p1.z), p1.z, yawOf(p1.dx, p1.dz), "walk", "shock", p1.dist / 1.5, 0, t, camPos));
        else villager1.update(mk(p1.x, 0, p1.z, 0.6, "despair", "shock", 0, 0.015 * Math.sin(t * 11), t, camPos));

        const p2 = path([[1.5, 5.9], [3.2, 6.4], [5.2, 7.3], [6.0, 8.6]], sstep(1.5, 5.2, tc));
        if (tc < 1.5) villager2.update(mk(1.5, BRIDGE_TOP, 5.9, -0.4, "shock", "shock", 0, 0.02 * Math.sin(t * 28), t, camPos));
        else if (tc < 5.2) villager2.update(mk(p2.x, groundY(p2.x, p2.z), p2.z, yawOf(p2.dx, p2.dz), "walk", "shock", p2.dist / 1.5, 0, t, camPos));
        else villager2.update(mk(p2.x, 0, p2.z, -0.5, "despair", "shock", 0, 0.015 * Math.sin(t * 9 + 1), t, camPos));

        const pk = path([[-0.9, 6.4], [2.4, 6.6], [4.8, 7.5], [5.5, 8.5]], sstep(0.7, 4.8, tc));
        const trip = -0.12 * pulse(tc, 2.6, 0.12) + 0.1 * pulse(tc, 2.85, 0.12);
        if (tc < 0.7) kid.update(mk(-0.9, BRIDGE_TOP, 6.4, 0, "shock", "gasp", 0, 0.02 * Math.sin(t * 30), t, camPos));
        else if (tc < 4.8) kid.update(mk(pk.x, groundY(pk.x, pk.z), pk.z, yawOf(pk.dx, pk.dz), "walk", "shock", pk.dist / 1.1, trip, t, camPos));
        else kid.update(mk(pk.x, 0, pk.z, -0.3, "despair", "gasp", 0, 0.015 * Math.sin(t * 13), t, camPos));
      }
    }

    shadow.group.visible = inChamber || (t >= T_RIDGE && t < T_HIDE);
    if (inChamber) {
      const P = 0.9, yaw = Math.PI * 0.58;
      const ts = t - T_CATA_END, idx = Math.floor(ts / P), ph = ts / P - idx;
      const lunge = ph < 0.5 ? -0.25 * sstep(0, 0.5, ph) : ph < 0.62 ? lerp(-0.25, 0.45, sstep(0.5, 0.62, ph)) : 0.45 * (1 - sstep(0.62, 1, ph));
      const squash = ph < 0.5 ? -0.05 * sstep(0, 0.5, ph) : 0.08 * pulse(ph, 0.58, 0.05);
      shadow.update(mk(-0.9 + Math.sin(yaw) * lunge, -25.85, 2.2 + Math.cos(yaw) * lunge, yaw, idx % 2 === 0 ? "hammer" : "wrench", "strain", t * 1.8, squash, t, camPos));
      redSurgeLight.intensity += 6 * pulse(t, T_CATA_END + (idx + 0.58) * P, 0.06);
    } else if (t >= T_RIDGE && t < T_HIDE) {
      shadow.update(mk(48.0, 3.9 + Math.sin(t * 1.3) * 0.04, -13.5, 0, "point", "scowl", 0, 0.01 * Math.sin(t * 1.9), t, camPos));
    }

    hero.group.visible = t < T_CALM_END || inGlade;
    if (t < T_CALM_END) {
      const k = lerp(t / T_CALM_END, sstep(0, T_CALM_END, t), 0.35);
      const x = lerp(5.2, -0.2, k);
      hero.update(mk(x, groundY(x, 5.8), 5.8, -Math.PI / 2, "walk", "smile", Math.abs(5.2 - x) / 1.1, 0.008 * Math.sin(t * 2.4), t, camPos));
    } else if (inGlade) {
      const wakeT = t - T_FIGHT_END;
      const lin = clamp01((wakeT - 2.2) / 4.8);
      const lx = lerp(-1.4, 0.05, lerp(lin, sstep(2.2, 7.0, wakeT), 0.4));
      const mode = wakeT < 2.2 ? "kneel" : wakeT < 7.0 ? "walk" : t > 56.0 ? "reach" : "stand";
      const expr = wakeT < 2.2 ? "gasp" : t > 56.0 ? "curious" : "gasp";
      const yaw = lerp(1.4, yawOf(1.2 - lx, -0.8 + 0.5), sstep(1.5, 3.0, wakeT));
      const jump = -0.07 * pulse(t, BLOOM_PEAK - 0.35, 0.2) + 0.1 * pulse(t, BLOOM_PEAK + 0.05, 0.15);
      hero.update(mk(48 + lx, 0, -0.5, yaw, mode, expr, (lx + 1.4) / 0.9, jump + 0.01 * Math.sin(t * 2.2), t, camPos));
    }
  };

  // ---- atmosphere + camera
  const atmosphere = (t: number): StoryAtmosphere => {
    const L = sampleLook(t);
    return { fogColor: new THREE.Color(L.fog[0], L.fog[1], L.fog[2]), fogDensity: L.fogD };
  };
  const KEYS: Array<{ t: number; p: V3; l: V3; fov: number }> = [
    { t: 0, p: [8.5, 1.5, 10.5], l: [5.0, 1.1, 5.8], fov: 40 },
    { t: 5.7, p: [4.2, 1.4, 9.6], l: [2.0, 1.2, 5.9], fov: 36 },
    { t: T_CALM_END - 0.1, p: [0.8, 1.3, 9.0], l: [-0.4, 1.2, 5.9], fov: 32 },
    { t: T_CALM_END, p: [-9, -21.5, 13], l: [0, -23, -1.6], fov: 52 },
    { t: T_SURGE, p: [-4.5, -22, 9], l: [0, -23.2, -1.6], fov: 42 },
    { t: T_CATA - 0.1, p: [0.5, -22.2, 5.2], l: [0, -23, -1.6], fov: 30 },
    { t: T_CATA, p: [3.5, 1.0, 12.5], l: [0, 5.0, 5.0], fov: 55 },
    { t: 30, p: [0, 2.0, 13.5], l: [0, 9.0, 0.0], fov: 62 },
    { t: T_CATA_END - 0.1, p: [-3, 1.6, 13], l: [-1, 7, 2], fov: 58 },
    { t: T_CATA_END, p: [-6.5, -23.2, 8.5], l: [-0.9, -24.6, 2.2], fov: 44 },
    { t: T_FIGHT_END - 0.1, p: [-2.5, -23.8, 7.0], l: [-0.6, -24.8, 1.6], fov: 38 },
    { t: T_FIGHT_END, p: [44.6, 0.9, 3.4], l: [46.6, 0.5, -0.5], fov: 46 },
    { t: 51.0, p: [46.4, 1.2, 3.0], l: [48.6, 0.8, -0.8], fov: 36 },
    { t: 55.0, p: [47.2, 0.9, 2.2], l: [49.2, 1.0, -0.8], fov: 30 },
    { t: T_RIDGE - 0.1, p: [47.0, 1.8, 3.8], l: [48.6, 2.8, -8], fov: 42 },
    { t: T_RIDGE, p: [47.2, 1.6, 3.0], l: [48, 3.6, -13.5], fov: 40 },
    { t: 70, p: [47.6, 2.2, -1.5], l: [48, 3.9, -13.5], fov: 34 },
  ];
  const cameraShot = (t: number): StoryCameraShot => {
    const tt = Math.min(Math.max(t, 0), 70);
    let i = 0;
    while (i < KEYS.length - 2 && tt >= KEYS[i + 1].t) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    const raw = clamp01((tt - a.t) / Math.max(1e-4, b.t - a.t));
    const k = lerp(raw, raw * raw * (3 - 2 * raw), 0.5);
    const hx = Math.sin(t * 0.9) * 0.025 + Math.sin(t * 2.3) * 0.01, hy = Math.cos(t * 1.1) * 0.02;
    const sh = shakeAmount(t);
    const sx = Math.sin(t * 61) * sh, sy = Math.sin(t * 73 + 1) * sh;
    return {
      position: new THREE.Vector3(lerp(a.p[0], b.p[0], k) + hx + sx, lerp(a.p[1], b.p[1], k) + hy + sy, lerp(a.p[2], b.p[2], k)),
      target: new THREE.Vector3(lerp(a.l[0], b.l[0], k) + sx * 0.5, lerp(a.l[1], b.l[1], k) + sy * 0.5, lerp(a.l[2], b.l[2], k)),
      fov: lerp(a.fov, b.fov, k),
    };
  };

  const dispose = () => {
    hero.dispose(); shadow.dispose(); villager1.dispose(); villager2.dispose(); kid.dispose();
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
    });
    softTex.dispose();
    grassTex.dispose();
  };

  return { root, hero, shadow, villager1, villager2, kid, update, dispose, atmosphere, cameraShot };
} 
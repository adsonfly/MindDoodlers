/**
 * Opening Story World (REFERENCE QUALITY UPGRADE) — `src/game/openingStoryWorld.ts`
 * Rebuilds Acts 1..6 to match the reference visual grammar (`short12`, `short13`, `short16`, `short19`):
 *  - Half-timbered gabled medieval village cottages with tiled terracotta/slate roofs, shutters, awnings & glass glints
 *  - Clean painted grass with V-tufts, bright ashlar roads, painted wood plank bridge, stylized cerulean river
 *  - 3-tone puffy NOINK sky clouds & vibrant multi-stop Day / Cataclysm-Violet / Midnight-Glade sky dome
 *  - Ornate clockwork Ancient Machine Chamber with painted matcap brass gears & glowing cyan/crimson core bloom
 *  - Night Forest Glade with dynamic practical character rim-light split from the Blooming Blue Flower
 */
import * as THREE from "three";
import {
  addPbrPointLight,
  makeCanvasTex,
  pbrBox,
  pbrCyl,
  pbrGold,
  pbrStd,
  pbrWetGround,
} from "../engine/pbr_kit";
import { SIDE_OUTFITS } from "../engine/pbr_actors";
import { addBarrel, addBoulderCluster, addTimberFence } from "../engine/ref_props";
import { STYLE_PRESETS, STYLE_UNIFORMS, applyStylizedToon, blendStylePresets, markNoInk, type StylePreset } from "../engine/style_core";
import {
  addIronChest,
  addReferenceCottage,
  addStylizedTree,
  makePaintedMetalMat,
  texAshlarStone,
  texPaintedGrass,
  texPaintedPlanks,
  texPuffyCloud,
  texStylizedWater,
} from "../engine/stylized_kit";
import { GameDoodleActor, HERO_OUTFIT, SHADOW_OUTFIT } from "./character";

type ActorFrame = Parameters<GameDoodleActor["update"]>[0];
type V3 = [number, number, number];

export interface StoryCameraShot {
  position: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
}
export interface StoryAtmosphere {
  fogColor: THREE.Color;
  fogDensity: number;
  preset: StylePreset;
}

export interface OpeningStoryRefs {
  root: THREE.Group;
  hero: GameDoodleActor;
  shadow: GameDoodleActor;
  villager1: GameDoodleActor;
  villager2: GameDoodleActor;
  kid: GameDoodleActor;
  update: (t: number, camPos: THREE.Vector3) => void;
  dispose: () => void;
  atmosphere: (t: number) => StoryAtmosphere;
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

// ---------------------------------------------------------------- look keys (vibrant reference sky & fog stops)
interface Look {
  top: V3;
  mid: V3;
  bot: V3;
  fog: V3;
  fogD: number;
  sunI: number;
  moonI: number;
  hemiI: number;
  stars: number;
  sun: V3;
}
const mkLook = (
  top: string,
  mid: string,
  bot: string,
  fog: string,
  fogD: number,
  sunI: number,
  moonI: number,
  hemiI: number,
  stars: number,
  sun: string,
): Look => ({
  top: hex3(top),
  mid: hex3(mid),
  bot: hex3(bot),
  fog: hex3(fog),
  fogD,
  sunI,
  moonI,
  hemiI,
  stars,
  sun: hex3(sun),
});

const LOOKS: Array<{ t: number; l: Look }> = [
  { t: 0, l: mkLook("#1e6bd6", "#58a8ef", "#c9e6f7", "#bfe0f5", 0.011, 2.4, 0, 0.88, 0, "#fff4d6") },
  { t: T_CALM_END - 0.15, l: mkLook("#1e6bd6", "#58a8ef", "#c9e6f7", "#bfe0f5", 0.011, 2.4, 0, 0.88, 0, "#fff4d6") },
  // Underground Machine Chamber (11.4s..24.4s): deep indigo-violet subterranean atmosphere!
  { t: T_CALM_END + 0.05, l: mkLook("#0d0f26", "#161a3b", "#1d224a", "#141836", 0.026, 0.25, 0.35, 0.36, 0, "#7dd3fc") },
  { t: T_CATA - 0.15, l: mkLook("#0d0f26", "#161a3b", "#1d224a", "#141836", 0.026, 0.25, 0.35, 0.36, 0, "#7dd3fc") },
  // Cataclysm Sunset over Village (24.5s..36.8s)
  { t: T_CATA + 0.15, l: mkLook("#3e1e58", "#b94c6b", "#f49754", "#9c566e", 0.022, 1.6, 0, 0.56, 0.12, "#ffaa66") },
  { t: T_CATA_END - 0.15, l: mkLook("#22103b", "#772d5d", "#d45a3e", "#633258", 0.028, 0.9, 0, 0.44, 0.28, "#ff7b4a") },
  // Underground Chamber Battle (36.8s..44.6s)
  { t: T_CATA_END + 0.1, l: mkLook("#0d0e24", "#181838", "#231d46", "#141532", 0.026, 0.2, 0.3, 0.34, 0, "#7dd3fc") },
  { t: T_FIGHT_END - 0.15, l: mkLook("#0d0e24", "#181838", "#231d46", "#141532", 0.026, 0.2, 0.3, 0.34, 0, "#7dd3fc") },
  // Night Forest Glade (44.6s..70s): rich midnight indigo night sky & cool moonlight
  { t: T_FIGHT_END + 0.1, l: mkLook("#070d26", "#101e48", "#1a2f5c", "#0f1938", 0.024, 0, 0.65, 0.34, 1, "#9cc2ff") },
  { t: 70, l: mkLook("#060b22", "#0f1c44", "#182c58", "#0d1634", 0.024, 0, 0.72, 0.36, 1, "#9cc2ff") },
];

function sampleLook(t: number): Look {
  let i = 0;
  while (i < LOOKS.length - 2 && t >= LOOKS[i + 1].t) i++;
  const a = LOOKS[i],
    b = LOOKS[i + 1];
  const k = sstep(a.t, b.t, t);
  return {
    top: mix3(a.l.top, b.l.top, k),
    mid: mix3(a.l.mid, b.l.mid, k),
    bot: mix3(a.l.bot, b.l.bot, k),
    fog: mix3(a.l.fog, b.l.fog, k),
    fogD: lerp(a.l.fogD, b.l.fogD, k),
    sunI: lerp(a.l.sunI, b.l.sunI, k),
    moonI: lerp(a.l.moonI, b.l.moonI, k),
    hemiI: lerp(a.l.hemiI, b.l.hemiI, k),
    stars: lerp(a.l.stars, b.l.stars, k),
    sun: mix3(a.l.sun, b.l.sun, k),
  };
}

function sampleStoryPreset(t: number): StylePreset {
  if (t < T_CALM_END) return STYLE_PRESETS.day;
  if (t < T_CATA) return STYLE_PRESETS.chamber;
  if (t < T_CATA_END) {
    const k = sstep(T_CATA, T_CATA + 3.0, t);
    return blendStylePresets(STYLE_PRESETS.golden, STYLE_PRESETS.cataclysm, k);
  }
  if (t < T_FIGHT_END) return STYLE_PRESETS.chamber;
  return STYLE_PRESETS.glade;
}

const cataEnv = (t: number) => (t < T_CATA ? 0 : t < T_CATA_END ? sstep(T_CATA, T_CATA + 5.5, t) : 0);
const surgeEnv = (t: number) => (t < T_SURGE ? 0 : t < T_FIGHT_END ? sstep(T_SURGE, T_SURGE + 2.5, t) : 0);
const flashAt = (t: number) =>
  pulse(t, T_CATA + 0.15, 0.12) * 0.9 +
  pulse(t, T_CATA + 3.2, 0.1) * 0.5 +
  pulse(t, T_CATA_END - 0.3, 0.12) * 0.7 +
  pulse(t, BLOOM_PEAK, 0.25) * 0.4;
const shakeAmount = (t: number) =>
  0.05 * cataEnv(t) * (t < T_CATA_END ? 1 : 0) +
  0.04 * surgeEnv(t) * (t > T_CATA_END && t < T_FIGHT_END ? 1 : 0.4 * surgeEnv(t) * (t < T_CALM_END + 20 ? 1 : 0)) * (t < T_CATA ? 0.35 : 1) +
  0.03 * pulse(t, BLOOM_PEAK, 0.3);

function buildGear(radius: number, teeth: number, thickness: number, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, thickness, 24), mat);
  rim.rotation.x = Math.PI / 2;
  g.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.32, radius * 0.32, thickness * 1.4, 12), mat);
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

function makeParticles(
  parent: THREE.Object3D,
  count: number,
  tex: THREE.Texture,
  color: string,
  size: number,
  fn: (i: number, t: number, r: [number, number, number], out: THREE.Vector3) => void,
  additive = true,
) {
  const pos = new Float32Array(count * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color,
    size,
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    sizeAttenuation: true,
    fog: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  markNoInk(pts);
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
        pos[i * 3] = v.x;
        pos[i * 3 + 1] = v.y;
        pos[i * 3 + 2] = v.z;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}

export function buildOpeningStoryWorld(): OpeningStoryRefs {
  const root = new THREE.Group();

  // ---- Hand-Painted Stylized Reference Textures ----
  const softTex = makeCanvasTex(
    64,
    64,
    (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, "rgba(255,255,255,1)");
      gr.addColorStop(0.4, "rgba(255,255,255,0.45)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    },
    { repeat: [1, 1] },
  );
  const cloudTex = texPuffyCloud();
  const grassTex = texPaintedGrass("#6fb03b", "#86c84a", "#56922c", 2026, [6, 6]);
  const riverTex = texStylizedWater("#32a8e2", "#1e81bd", [2, 6]);

  // ---- Shared Stylized Materials ----
  const meadowMat = pbrStd("#ffffff", { map: grassTex, roughness: 0.86 });
  const cobbleMat = pbrStd("#ffffff", { map: texAshlarStone("#e2d6c4", "#cfc0ab", "#594f47", 18, [6, 2]), roughness: 0.76 });
  const plankMat = pbrStd("#ffffff", { map: texPaintedPlanks("#cb8b4b", "#b8783b", "#2a1812", 12, [3, 2]), roughness: 0.74 });
  const winGlowMat = applyStylizedToon(
    new THREE.MeshLambertMaterial({
      color: "#fff3b8",
      emissive: new THREE.Color("#f59e0b"),
      emissiveIntensity: 1.25,
    }),
  );
  const stoneDarkMat = pbrStd("#ffffff", { map: texAshlarStone("#3b4466", "#2c3352", "#171a30", 73, [4, 4]), roughness: 0.82 });
  const gladeGrassMat = pbrStd("#ffffff", {
    map: texPaintedGrass("#2c5746", "#396e57", "#1e3f35", 3030, [6, 6]),
    roughness: 0.88,
  });
  const rockMat = applyStylizedToon(new THREE.MeshLambertMaterial({ color: "#8c8276", flatShading: true }));
  const brassMat = makePaintedMetalMat("#cf922c", 0.28);

  // ---- Global Story Lights ----
  const hemi = new THREE.HemisphereLight("#cbe6ff", "#4f6240", 0.9);
  const sunLight = new THREE.DirectionalLight("#fff5dc", 2.5);
  sunLight.position.set(14, 22, 12);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  Object.assign(sunLight.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 70 });
  const moonLight = new THREE.DirectionalLight("#a8caff", 0);
  moonLight.position.set(40, 18, 8);
  root.add(hemi, sunLight, moonLight);

  // ---- Vibrant Reference Sky Dome + 3-Tone Puffy Clouds (NOINK) ----
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color() },
      uMid: { value: new THREE.Color() },
      uBot: { value: new THREE.Color() },
      uStars: { value: 0 },
      uTime: { value: 0 },
      uFlash: { value: 0 },
    },
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    fragmentShader: `
      varying vec3 vP; uniform vec3 uTop,uMid,uBot; uniform float uStars,uTime,uFlash;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      void main(){
        float y = clamp(vP.y*0.5+0.5, 0.0, 1.0);
        vec3 c = mix(uBot, uMid, smoothstep(0.38,0.56,y));
        c = mix(c, uTop, smoothstep(0.56,0.96,y));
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
  markNoInk(sky);
  root.add(sky);

  const cloudAnchor = new THREE.Group();
  root.add(cloudAnchor);
  const clouds: Array<{ sp: THREE.Sprite; ang: number; rad: number; y: number; speed: number }> = [];
  for (let i = 0; i < 16; i++) {
    const m = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.94, depthWrite: false, fog: false });
    const sp = new THREE.Sprite(m);
    const sc = 26 + hash1(i, 1) * 18;
    sp.scale.set(sc * 2.0, sc * 0.98, 1);
    markNoInk(sp);
    cloudAnchor.add(sp);
    clouds.push({
      sp,
      ang: hash1(i, 3) * 6.28,
      rad: 85 + hash1(i, 4) * 45,
      y: 26 + hash1(i, 5) * 26,
      speed: 0.004 + hash1(i, 6) * 0.005,
    });
  }

  // =========================================================================
  // ZONE 1: VILLAGE (`short13` Storybook Half-Timbered Village)
  // =========================================================================
  const villageGroup = new THREE.Group();
  root.add(villageGroup);

  pbrBox(villageGroup, 26, 2.0, 26, meadowMat, -15.5, -1.0, 6, { radius: 0.2 });
  pbrBox(villageGroup, 26, 2.0, 26, meadowMat, 15.5, -1.0, 6, { radius: 0.2 });
  const riverBed = new THREE.Mesh(new THREE.PlaneGeometry(14, 34), pbrWetGround("#3b4c5e", 55, [4, 6]));
  riverBed.rotation.x = -Math.PI / 2;
  riverBed.position.set(0, -1.35, 6);
  villageGroup.add(riverBed);

  const villageRiver = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 0.2, 32),
    new THREE.MeshBasicMaterial({ map: riverTex, transparent: true, opacity: 0.92 }),
  );
  villageRiver.position.set(0, -0.42, 6);
  markNoInk(villageRiver);
  villageGroup.add(villageRiver);

  const bridgeGroup = new THREE.Group();
  villageGroup.add(bridgeGroup);
  pbrBox(bridgeGroup, 8.2, 0.28, 2.9, plankMat, 0, 0.24, 6.0, { radius: 0.05 });
  addTimberFence(bridgeGroup, -4.0, 4.7, 4.0, 4.7, 5, 1.0);
  addTimberFence(bridgeGroup, -4.0, 7.3, 4.0, 7.3, 5, 1.0);
  pbrBox(villageGroup, 26, 0.07, 3.1, cobbleMat, 0, 0.02, 6.0, { radius: 0.02, cast: false });

  // Stylized lamp posts with iron lantern cages & peaked roofs (look great both day & night!)
  const lampLights: THREE.PointLight[] = [];
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: "#ffe099", transparent: true, opacity: 0.65 });
  const ironCapMat = makePaintedMetalMat("#323a4f", 0.35);
  for (const lx of [-3.8, 3.8]) {
    pbrCyl(bridgeGroup, 0.06, 0.08, 1.55, ironCapMat, lx, 0.92, 4.6, { seg: 8 });
    pbrBox(bridgeGroup, 0.28, 0.06, 0.28, ironCapMat, lx, 1.62, 4.6, { radius: 0.01 });
    pbrCyl(bridgeGroup, 0.03, 0.24, 0.16, ironCapMat, lx, 1.94, 4.6, { seg: 4, ry: Math.PI / 4 });
    const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), lampGlowMat);
    bulb.position.set(lx, 1.76, 4.6);
    markNoInk(bulb);
    bridgeGroup.add(bulb);
    lampLights.push(addPbrPointLight(villageGroup, "#ffb866", 0, 9, lx, 1.8, 4.6));
  }

  // Detailed half-timbered gabled cottages (`short13` craft!)
  const cot1 = addReferenceCottage(villageGroup, -7.8, 0, 2.0, 0.45, {
    roofColor: "terracotta",
    awningColor: "#d94f3d",
    winMat: winGlowMat,
    woodMat: plankMat,
  });
  const cot2 = addReferenceCottage(villageGroup, 8.2, 0, 1.8, -0.5, {
    roofColor: "slate",
    awningColor: "#3b82f6",
    winMat: winGlowMat,
    woodMat: plankMat,
  });
  addReferenceCottage(villageGroup, -8.5, 0, 10.6, 0.9, {
    roofColor: "terracotta",
    awningColor: "#e59a32",
    winMat: winGlowMat,
    woodMat: plankMat,
  });

  // Reference foreground street props: iron-banded chests & oak barrels (`short12`/`short13`)
  addIronChest(villageGroup, -5.2, 0, 3.8, 0.35, 0.95);
  addBarrel(villageGroup, -5.9, 4.1, 0.95);
  addIronChest(villageGroup, 5.6, 0, 7.9, -0.42, 0.95);
  addBarrel(villageGroup, 6.4, 7.6, 0.9);

  // Wooden Mill Wheel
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

  // Stylized two-tone village trees + cataclysm lifters
  const t1 = addStylizedTree(villageGroup, -11.5, 5.5, { height: 5.2, crownScale: 1.22, seed: 101, leafTop: "#67b83c", leafBot: "#40802c" });
  const t2 = addStylizedTree(villageGroup, 11.2, 9.8, { height: 5.0, crownScale: 1.16, seed: 102, leafTop: "#71c040", leafBot: "#44852e" });
  const t3 = addStylizedTree(villageGroup, 7.2, 11.8, { height: 4.5, crownScale: 1.02, seed: 103, leafTop: "#5aa837", leafBot: "#3a7228" });
  addStylizedTree(villageGroup, -6.2, -3.4, { height: 5.4, crownScale: 1.26, seed: 104, leafTop: "#64b338", leafBot: "#3d7a2b" });
  addStylizedTree(villageGroup, 6.4, -4.0, { height: 5.0, crownScale: 1.12, seed: 105, leafTop: "#6ec03f", leafBot: "#42812e" });
  const lifters = [
    { obj: t1 as THREE.Object3D, delay: 0.4, height: 11, tilt: 0.5, spin: 0.25 },
    { obj: t2 as THREE.Object3D, delay: 1.0, height: 13, tilt: -0.6, spin: -0.2 },
    { obj: t3 as THREE.Object3D, delay: 1.6, height: 9, tilt: 0.4, spin: 0.3 },
    { obj: cot1 as THREE.Object3D, delay: 0.8, height: 10, tilt: -0.3, spin: 0.15 },
    { obj: cot2 as THREE.Object3D, delay: 1.3, height: 12, tilt: 0.35, spin: -0.18 },
  ].map((l) => ({ ...l, baseX: l.obj.position.x, baseY: l.obj.position.y, baseZ: l.obj.position.z, ry: l.obj.rotation.y }));

  addBoulderCluster(villageGroup, -5.2, 9.2, 1.1, "#a69c8e", 51);
  addBoulderCluster(villageGroup, 5.8, 3.2, 1.0, "#9d9284", 52);

  // Layered aerial-hazed distant mountain ridges (rich cool slate-blue peaks like short12/short13)
  const ridgeMats: Array<{ m: THREE.MeshLambertMaterial; haze: number; base: V3 }> = [];
  const ridgeBaseCols: V3[] = [hex3("#4d7a78"), hex3("#5582a8"), hex3("#6c9bc7")];
  for (let layer = 0; layer < 3; layer++) {
    const m = applyStylizedToon(new THREE.MeshLambertMaterial({ color: "#5582a8", flatShading: true }));
    ridgeMats.push({ m, haze: 0.18 + layer * 0.22, base: ridgeBaseCols[layer] });
    for (let i = -4; i <= 4; i++) {
      const mh = 8 + ((Math.abs(i) + layer) % 3) * 3.2 + layer * 2;
      const mtn = new THREE.Mesh(new THREE.ConeGeometry(7.5 + layer, mh, 6), m);
      mtn.position.set(i * 9.5 + layer * 3, mh * 0.42 - 1, -18 - layer * 9 - Math.abs(i));
      villageGroup.add(mtn);
    }
  }

  // Cataclysm rising river blobs & rocks
  const risingWaterMat = new THREE.MeshLambertMaterial({
    color: "#5ce1ff",
    emissive: new THREE.Color("#0ea5e9"),
    emissiveIntensity: 1.35,
    transparent: true,
    opacity: 0.9,
  });
  const risingWaterBlobs: Array<{ mesh: THREE.Mesh; bx: number; bz: number; speed: number }> = [];
  for (let i = 0; i < 20; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.28 + (i % 4) * 0.16, 12, 10), risingWaterMat);
    const bx = ((i * 1.7) % 5.2) - 2.6,
      bz = -2 + ((i * 2.3) % 15);
    m.visible = false;
    markNoInk(m);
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

  // Ground cracks & Sky Rift (NOINK + selective bloom glow)
  const crackMat = new THREE.MeshBasicMaterial({ color: "#ff9e4a", transparent: true, opacity: 0, side: THREE.DoubleSide });
  const cracks: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const c = new THREE.Mesh(new THREE.PlaneGeometry(3.5 + hash1(i, 1) * 2, 0.14), crackMat);
    c.rotation.x = -Math.PI / 2;
    c.rotation.z = hash1(i, 2) * 3.14;
    c.position.set(-6 + i * 2.4, 0.06, 3 + hash1(i, 3) * 9);
    c.scale.set(0.001, 0.001, 1);
    markNoInk(c);
    villageGroup.add(c);
    cracks.push(c);
  }

  const riftGroup = new THREE.Group();
  riftGroup.position.set(0, 15.5, -14);
  riftGroup.visible = false;
  const riftMat = new THREE.MeshBasicMaterial({
    color: "#9ef0ff",
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const bolts: THREE.Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const bolt = new THREE.Mesh(new THREE.PlaneGeometry(7.2 - Math.abs(i - 3) * 0.7, 0.55), riftMat);
    bolt.position.set((i - 3) * 3.4, Math.sin(i * 1.3) * 1.9, 0);
    bolt.rotation.z = (i % 2 === 0 ? 1 : -1) * (0.25 + i * 0.06);
    riftGroup.add(bolt);
    bolts.push(bolt);
  }
  const riftGlowMat = new THREE.SpriteMaterial({
    map: softTex,
    color: "#7dd3fc",
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const riftGlow = new THREE.Sprite(riftGlowMat);
  riftGlow.scale.set(34, 18, 1);
  riftGroup.add(riftGlow);
  const riftLight = addPbrPointLight(riftGroup, "#7dd3fc", 0, 60, 0, 0, 8);
  markNoInk(riftGroup);
  villageGroup.add(riftGroup);

  // Birds + Butterflies (NOINK)
  const birdMat = new THREE.MeshBasicMaterial({ color: "#241726", side: THREE.DoubleSide });
  const birds: Array<{ g: THREE.Group; wl: THREE.Mesh; wr: THREE.Mesh; a0: number; rad: number; h: number; sp: number; ph: number }> = [];
  for (let i = 0; i < 7; i++) {
    const g = new THREE.Group();
    const wl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.18), birdMat);
    const wr = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.18), birdMat);
    wl.position.x = -0.25;
    wr.position.x = 0.25;
    g.add(wl, wr);
    markNoInk(g);
    villageGroup.add(g);
    birds.push({ g, wl, wr, a0: hash1(i, 1) * 6.28, rad: 9 + hash1(i, 2) * 6, h: 9 + hash1(i, 3) * 4, sp: 0.18 + hash1(i, 4) * 0.1, ph: hash1(i, 5) * 6 });
  }
  const bflyMats = ["#ffb347", "#f472b6", "#a78bfa"].map((c) => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
  const butterflies: Array<{ g: THREE.Group; wl: THREE.Mesh; wr: THREE.Mesh; cx: number; cz: number; rad: number; ph: number }> = [];
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    const wl = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.12), bflyMats[i % 3]);
    const wr = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.12), bflyMats[i % 3]);
    wl.position.x = -0.08;
    wr.position.x = 0.08;
    g.add(wl, wr);
    markNoInk(g);
    villageGroup.add(g);
    butterflies.push({ g, wl, wr, cx: -6 + i * 2.4, cz: 3 + hash1(i, 2) * 7, rad: 1 + hash1(i, 3), ph: hash1(i, 4) * 6 });
  }

  // Village particles (NOINK)
  const pollenSys = makeParticles(villageGroup, 90, softTex, "#fff3b0", 0.12, (i, t, r, o) => {
    o.set(-12 + r[0] * 24 + Math.sin(t * 0.3 + i) * 0.8, 0.5 + fract(r[1] + t * 0.03) * 5, 0 + r[2] * 16 + Math.cos(t * 0.25 + i) * 0.8);
  });
  const smokeSys = makeParticles(
    villageGroup,
    40,
    softTex,
    "#e5e7f0",
    0.7,
    (i, t, r, o) => {
      const u = fract(t * 0.18 + r[0]);
      o.set(-7.0 + Math.sin(u * 5 + i) * 0.4 + u * 1.2, 4.7 + u * 3.5, 1.5 + Math.cos(u * 4 + i) * 0.3);
    },
    false,
  );
  const dustSys = makeParticles(villageGroup, 120, softTex, "#f2c499", 0.35, (i, t, r, o) => {
    const u = fract(t * 0.4 * (0.5 + r[0]) + r[1]);
    o.set(-10 + r[2] * 20, 0.1 + u * 7, 2 + r[0] * 10 + Math.sin(t + i) * 0.5);
  });
  const leafSys = makeParticles(villageGroup, 60, softTex, "#84d957", 0.22, (i, t, r, o) => {
    const u = fract(t * 0.25 * (0.6 + r[0]) + r[1]);
    o.set(-8 + r[2] * 16 + Math.sin(t * 2 + i) * 1.2, 0.3 + u * 12, 2 + r[0] * 9);
  });

  // =========================================================================
  // ZONE 2: ANCIENT MACHINE CHAMBER (Indigo-Violet Shadows + Painted Brass Gears)
  // =========================================================================
  const chamber = new THREE.Group();
  chamber.position.set(0, -24, 0);
  root.add(chamber);

  pbrCyl(chamber, 12.5, 12.5, 0.6, stoneDarkMat, 0, -3.5, 0, { seg: 24 });
  pbrBox(chamber, 26, 0.5, 26, stoneDarkMat, 0, 7.2, 0, { radius: 0.1 });
  // Enclosed deep-indigo subterranean stone vault wall so sky never leaks behind the gears!
  const vaultWallMat = applyStylizedToon(
    new THREE.MeshLambertMaterial({
      color: "#22274a",
      map: texAshlarStone("#333b63", "#252b4c", "#14172b", 84, [8, 3]),
      side: THREE.BackSide,
    }),
  );
  const vaultWall = new THREE.Mesh(new THREE.CylinderGeometry(13.2, 13.2, 12.5, 24, 1, true), vaultWallMat);
  vaultWall.position.set(0, 1.8, 0);
  chamber.add(vaultWall);
  // Stepped ringed pillars + iron catwalk
  for (const [px, pz] of [[-5.6, -3.5], [5.6, -3.5], [-6.2, 3.2], [6.2, 3.2]] as const) {
    pbrCyl(chamber, 0.75, 0.9, 10.5, stoneDarkMat, px, 1.8, pz, { seg: 12 });
    pbrCyl(chamber, 1.05, 1.05, 0.45, brassMat, px, -2.8, pz, { seg: 12 });
    pbrCyl(chamber, 0.98, 0.98, 0.38, brassMat, px, 2.2, pz, { seg: 12 });
  }
  pbrBox(chamber, 6.4, 0.32, 2.5, brassMat, 0, -2.0, 2.5, { radius: 0.05 });

  const coreMat = new THREE.MeshLambertMaterial({
    color: "#67e8f9",
    emissive: new THREE.Color("#0ea5e9"),
    emissiveIntensity: 2.0,
  });
  const coreSphere = new THREE.Mesh(new THREE.OctahedronGeometry(1.7, 1), coreMat);
  coreSphere.position.set(0, 1.0, -1.6);
  const coreRing = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.16, 10, 40), coreMat);
  coreRing.position.set(0, 1.0, -1.6);
  const coreHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: softTex, color: "#38bdf8", transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  coreHalo.position.set(0, 1.0, -1.6);
  coreHalo.scale.set(9, 9, 1);
  markNoInk(coreHalo);
  chamber.add(coreSphere, coreRing, coreHalo);

  const shockRing = new THREE.Mesh(
    new THREE.RingGeometry(1.2, 1.65, 40),
    new THREE.MeshBasicMaterial({ color: "#7dd3fc", side: THREE.DoubleSide, transparent: true, opacity: 0 }),
  );
  shockRing.position.set(0, 1.0, -1.2);
  markNoInk(shockRing);
  chamber.add(shockRing);

  const shardMat = new THREE.MeshLambertMaterial({
    color: "#7dd3fc",
    emissive: new THREE.Color("#38bdf8"),
    emissiveIntensity: 1.6,
    flatShading: true,
  });
  const shards: THREE.Mesh[] = [];
  for (let i = 0; i < 10; i++) {
    const s = new THREE.Mesh(new THREE.TetrahedronGeometry(0.18 + (i % 3) * 0.06), shardMat);
    s.position.set(0, 1.0, -1.6);
    chamber.add(s);
    shards.push(s);
  }

  const chamberLight = addPbrPointLight(chamber, "#38bdf8", 8.0, 24, 0, 1.8, 1.2);
  const redSurgeLight = addPbrPointLight(chamber, "#f43f5e", 0.0, 20, 0, 2.5, -1.0);

  const gears: THREE.Group[] = [
    buildGear(2.8, 14, 0.45, brassMat),
    buildGear(2.0, 10, 0.45, brassMat),
    buildGear(3.4, 18, 0.4, brassMat),
    buildGear(1.8, 10, 0.4, brassMat),
    buildGear(2.4, 12, 0.4, brassMat),
  ];
  gears[0].position.set(-3.4, 1.2, -2.4);
  gears[1].position.set(3.2, 0.2, -2.2);
  gears[2].position.set(0, 3.6, -3.2);
  gears[3].position.set(-4.2, -1.2, 0.2);
  gears[4].position.set(4.0, -1.0, 0.4);
  gears.forEach((g) => chamber.add(g));

  const ARC_PTS = 14;
  const arcs = gears.map((_, i) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(ARC_PTS * 3), 3));
    const mat = new THREE.LineBasicMaterial({ color: "#a5e8ff", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    markNoInk(line);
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
  // ZONE 3: NIGHT FOREST GLADE (Midnight Indigo Shadows + Blooming Blue Flower)
  // =========================================================================
  const glade = new THREE.Group();
  glade.position.set(48, 0, 0);
  root.add(glade);

  pbrBox(glade, 24, 1.2, 24, gladeGrassMat, 0, -0.6, 0, { radius: 0.2 });
  addStylizedTree(glade, -5.2, -3.2, { height: 5.0, crownScale: 1.22, seed: 201, leafTop: "#3d8258", leafBot: "#244f3c" });
  addStylizedTree(glade, 5.4, -2.8, { height: 5.2, crownScale: 1.26, seed: 202, leafTop: "#3d8258", leafBot: "#244f3c" });
  addStylizedTree(glade, -4.6, 4.5, { height: 4.4, crownScale: 1.04, seed: 203, leafTop: "#36734e", leafBot: "#204434" });
  addBoulderCluster(glade, -2.8, -1.6, 0.9, "#6e7788", 71);
  addBoulderCluster(glade, 3.2, 2.2, 1.0, "#6e7788", 72);

  const gladeFlower = new THREE.Group();
  gladeFlower.position.set(1.2, 0, -0.8);
  const fPetalMat = applyStylizedToon(
    new THREE.MeshLambertMaterial({
      color: "#5ce1ff",
      emissive: new THREE.Color("#0ea5e9"),
      emissiveIntensity: 1.2,
    }),
  );
  pbrCyl(gladeFlower, 0.48, 0.65, 0.22, stoneDarkMat, 0, 0.11, 0, { seg: 12 });
  pbrCyl(gladeFlower, 0.05, 0.075, 0.72, pbrStd("#2d864c"), 0, 0.52, 0, { seg: 8 });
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
  const gladeFlowerLight = addPbrPointLight(gladeFlower, "#38bdf8", 1.8, 12.0, 0, 1.25, 0);
  const flowerGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: softTex, color: "#7dd3fc", transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  flowerGlow.position.set(0, 0.9, 0);
  markNoInk(flowerGlow);
  gladeFlower.add(flowerGlow);

  const groundGlow = new THREE.Mesh(
    new THREE.CircleGeometry(1, 32),
    new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  groundGlow.rotation.x = -Math.PI / 2;
  groundGlow.position.y = 0.03;
  markNoInk(groundGlow);
  gladeFlower.add(groundGlow);

  const bloomRing = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 1.0, 48),
    new THREE.MeshBasicMaterial({ color: "#bfe9ff", side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false }),
  );
  bloomRing.rotation.x = -Math.PI / 2;
  bloomRing.position.y = 0.06;
  bloomRing.visible = false;
  markNoInk(bloomRing);
  gladeFlower.add(bloomRing);

  const beamMat = new THREE.MeshBasicMaterial({
    color: "#7dd3fc",
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.7, 12, 20, 1, true), beamMat);
  beam.position.y = 6;
  markNoInk(beam);
  gladeFlower.add(beam);
  glade.add(gladeFlower);

  // Ridge + Ancient Tower silhouette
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

  pbrCyl(glade, 1.5, 1.85, 7.2, stoneDarkMat, 0, 6.8, -16.5, { seg: 12 });
  pbrCyl(glade, 0.18, 1.65, 2.5, brassMat, 0, 11.4, -16.5, { seg: 12 });
  const beaconGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: softTex, color: "#ff4060", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  beaconGlow.position.set(0, 12.2, -16.5);
  beaconGlow.scale.set(8, 8, 1);
  markNoInk(beaconGlow);
  glade.add(beaconGlow);
  const shadowLight = addPbrPointLight(glade, "#ff4060", 0, 22, 0, 6, -12);

  const fireflySys = makeParticles(glade, 90, softTex, "#e6ff9a", 0.16, (i, t, r, o) => {
    o.set(-10 + r[0] * 20 + Math.sin(t * 0.5 + i) * 1.2, 0.4 + r[1] * 3.5 + Math.sin(t * 1.3 + i * 2) * 0.3, -6 + r[2] * 14 + Math.cos(t * 0.4 + i) * 1.2);
  });
  const sporeSys = makeParticles(glade, 100, softTex, "#9fe8ff", 0.14, (i, t, r, o) => {
    const u = fract(t * 0.22 * (0.5 + r[0]) + r[1]);
    const ang = r[2] * 6.28 + t * 0.6;
    o.set(1.2 + Math.cos(ang) * (0.3 + u * 3.2), 0.9 + u * 6, -0.8 + Math.sin(ang) * (0.3 + u * 3.2));
  });
  const mistSys = makeParticles(
    glade,
    40,
    softTex,
    "#aebde0",
    1.6,
    (i, t, r, o) => {
      o.set(-11 + r[0] * 22 + Math.sin(t * 0.15 + i) * 1.5, 0.3 + r[1] * 0.6, -8 + r[2] * 16);
    },
    false,
  );

  // =========================================================================
  // ACTORS (Character V2 with cardShade + NOINK + 4-frame half-lid blinks)
  // =========================================================================
  const hero = new GameDoodleActor(HERO_OUTFIT, { scale: 1.0, seed: 7 });
  const shadow = new GameDoodleActor(SHADOW_OUTFIT, { scale: 1.05, seed: 19 });
  const villager1 = new GameDoodleActor(SIDE_OUTFITS.ordinaryMan, { scale: 1.0, seed: 21 });
  const villager2 = new GameDoodleActor(SIDE_OUTFITS.ordinaryWoman, { scale: 1.0, seed: 22 });
  const kid = new GameDoodleActor(SIDE_OUTFITS.youngBoy, { scale: 0.85, seed: 23 });
  root.add(hero.group, shadow.group, villager1.group, villager2.group, kid.group);

  const actorFogCol = new THREE.Color();
  const actorPosScratch = new THREE.Vector3();
  const mk = (
    x: number,
    y: number,
    z: number,
    yaw: number,
    mode: string,
    expr: string,
    phase: number,
    squash: number,
    t: number,
    camPos: THREE.Vector3,
    fogNear: number,
    fogFar: number,
  ): ActorFrame =>
    ({
      pos: actorPosScratch.set(x, y, z),
      yaw,
      visualRoll: 0,
      gravDir: -1,
      camPos,
      mode,
      phase: ((phase % 1) + 1) % 1,
      expr,
      squash,
      timeSec: t,
      grounded: true,
      fogColor: actorFogCol,
      fogNear,
      fogFar,
    }) as unknown as ActorFrame;

  const BRIDGE_TOP = 0.37;
  const groundY = (x: number, z: number) => (Math.abs(x) < 4.1 && z > 4.6 && z < 7.4 ? BRIDGE_TOP : 0);
  const path = (pts: Array<[number, number]>, u: number) => {
    const n = pts.length - 1;
    const f = clamp01(u) * n,
      i = Math.min(n - 1, Math.floor(f)),
      k = f - i;
    const a = pts[i],
      b = pts[i + 1];
    let dist = 0;
    for (let j = 0; j < i; j++) dist += Math.hypot(pts[j + 1][0] - pts[j][0], pts[j + 1][1] - pts[j][1]);
    dist += Math.hypot(b[0] - a[0], b[1] - a[1]) * k;
    return { x: lerp(a[0], b[0], k), z: lerp(a[1], b[1], k), dx: b[0] - a[0], dz: b[1] - a[1], dist };
  };

  // =========================================================================
  // ANIMATION LOOP
  // =========================================================================
  const dummy = new THREE.Vector3();
  const update = (t: number, camPos: THREE.Vector3) => {
    const L = sampleLook(t);
    const preset = sampleStoryPreset(t);
    const flash = flashAt(t);
    const cat = cataEnv(t);
    const surge = surgeEnv(t);
    const bloomK = sstep(BLOOM_START, BLOOM_PEAK, t);
    const ridgeK = sstep(T_RIDGE, T_RIDGE + 1.5, t);
    const inChamberZone = (t >= T_CALM_END && t < T_CATA) || (t >= T_CATA_END && t < T_FIGHT_END);

    actorFogCol.setRGB(L.fog[0], L.fog[1], L.fog[2]);

    // Practical character face-split light sync (`short04_0180` / `short16` craft!)
    if (inChamberZone) {
      STYLE_UNIFORMS.uCharAccentPos.value.set(0, -23.0, -1.6);
      STYLE_UNIFORMS.uCharAccentCol.value.set(surge > 0.35 ? "#ff6b8b" : "#5ce1ff");
      STYLE_UNIFORMS.uCharAccentIntensity.value = 1.45 + surge * 1.1;
    } else if (t >= T_FIGHT_END && t < T_HIDE) {
      STYLE_UNIFORMS.uCharAccentPos.value.set(49.2, 1.1, -0.8);
      STYLE_UNIFORMS.uCharAccentCol.value.set("#5ce1ff");
      STYLE_UNIFORMS.uCharAccentIntensity.value = 0.9 + bloomK * 1.85;
    } else {
      STYLE_UNIFORMS.uCharAccentIntensity.value = 0.0;
    }

    villageGroup.visible = t < T_CALM_END + 0.5 || (t >= T_CATA - 0.5 && t < T_CATA_END + 0.5);
    chamber.visible = inChamberZone || Math.abs(t - T_CALM_END) < 0.5 || Math.abs(t - T_CATA_END) < 0.5;
    glade.visible = t >= T_FIGHT_END - 0.5;

    // Sky + clouds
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
      const cc = mix3([1, 1, 1], L.bot, t >= T_CATA ? 0.52 : 0.14);
      c.sp.material.color.setRGB(cc[0], cc[1], cc[2]);
    }
    ridgeMats.forEach(({ m, haze, base }) => {
      const c = mix3(base, L.fog, haze);
      m.color.setRGB(c[0], c[1], c[2]);
    });
    sunLight.intensity = L.sunI;
    sunLight.color.setRGB(...L.sun);
    moonLight.intensity = L.moonI;
    hemi.intensity = L.hemiI + flash * 1.3;
    hemi.color.setRGB(...L.mid);

    // ---- Village
    if (villageGroup.visible) {
      riverTex.offset.y = -(t * 0.18) % 1;
      const tc = t - T_CATA;
      millWheel.rotation.z = -t * 1.1;
      villageRiver.position.y = -0.42 - cat * 0.3;
      bridgeGroup.position.y = Math.sin(t * 47) * 0.012 * cat;
      const lampK = t >= T_CATA ? sstep(T_CATA + 1.5, T_CATA + 5, t) : 0;
      lampLights.forEach((l, i) => (l.intensity = lampK * (1.7 + Math.sin(t * 9 + i * 2) * 0.25 + flash * 3)));
      lampGlowMat.opacity = lampK * 0.95;
      winGlowMat.emissiveIntensity = 0.85 + 0.65 * lampK + 0.08 * Math.sin(t * 6.1);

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
        const a = b.a0 + t * b.sp * (1 + scatter * 3),
          r = b.rad * (1 + scatter * 3.5);
        b.g.position.set(Math.cos(a) * r, b.h + scatter * 10, 6 + Math.sin(a) * r);
        b.g.rotation.y = yawOf(-Math.sin(a), Math.cos(a));
        const f = Math.sin(t * (9 + scatter * 6) + b.ph) * 0.6;
        b.wl.rotation.z = f;
        b.wr.rotation.z = -f;
      });
      const bfK = 1 - sstep(T_CATA - 0.2, T_CATA + 0.8, t);
      butterflies.forEach((b) => {
        b.g.visible = bfK > 0.01;
        const a1 = t * 0.5 + b.ph,
          a2 = t * 0.7 + b.ph * 1.3;
        b.g.position.set(b.cx + Math.cos(a1) * b.rad, 0.7 + 0.35 * Math.sin(t * 1.9 + b.ph), b.cz + Math.sin(a2) * b.rad * 0.8);
        b.g.rotation.y = yawOf(-Math.sin(a1), Math.cos(a2));
        b.g.scale.setScalar(bfK);
        const f = Math.sin(t * 20 + b.ph) * 0.9;
        b.wl.rotation.z = f;
        b.wr.rotation.z = -f;
      });

      smokeSys.set(t, 0.4 * (1 - cat * 0.3));
      pollenSys.set(t, 0.8 * (1 - sstep(T_CATA, T_CATA + 2, t)));
      leafSys.set(t, cat);
      dustSys.set(t, cat * 0.6);
    }

    // ---- Chamber
    if (chamber.visible) {
      const ang = 0.25 * t + 3.6 * surge * Math.max(0, t - T_SURGE) * 0.5;
      gears.forEach((g, i) => (g.rotation.z = ang * [1, -1.35, 0.8, -1.5, 1.2][i]));
      coreRing.rotation.set(Math.sin(t * 1.8) * 0.4, t * (0.5 + surge * 2.2), 0);
      coreSphere.rotation.y = t * 0.4;
      coreHalo.scale.set(9 + surge * 5, 9 + surge * 5, 1);
      (coreHalo.material as THREE.SpriteMaterial).opacity = 0.4 + surge * 0.5;
      coreMat.emissiveIntensity = 1.4 + surge * 2.6 + Math.sin(t * 8) * surge * 0.6;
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
          const k = j / (ARC_PTS - 1),
            env = Math.sin(Math.PI * k) * 0.4;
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

    // ---- Glade
    if (glade.visible) {
      petals.forEach((p, i) => {
        const a = (i / petals.length) * Math.PI * 2;
        p.rotation.set(lerp(-1.3, -0.25, bloomK) + Math.sin(t * 2 + i) * 0.04 * bloomK, a, 0);
        p.scale.set(0.75 * lerp(0.55, 1, bloomK), 0.35 * lerp(0.6, 1, bloomK), 1.45 * lerp(0.7, 1, bloomK));
      });
      fHead.position.y = lerp(0.62, 0.92, bloomK);
      fHead.rotation.y = t * 0.55;
      fPetalMat.emissiveIntensity = 1.1 + 1.5 * bloomK + Math.sin(t * 3.5) * 0.4 * bloomK;
      gladeFlowerLight.intensity = 1.8 + 4.4 * bloomK + 6 * pulse(t, BLOOM_PEAK, 0.5);
      (flowerGlow.material as THREE.SpriteMaterial).opacity = 0.2 + 0.58 * bloomK;
      flowerGlow.scale.setScalar(2.6 + 3.6 * bloomK);
      groundGlow.scale.setScalar(2 + 6 * bloomK);
      (groundGlow.material as THREE.MeshBasicMaterial).opacity = 0.24 + 0.52 * bloomK;
      const ringK = clamp01((t - BLOOM_PEAK + 0.2) / 2.2);
      bloomRing.visible = ringK > 0 && ringK < 1;
      bloomRing.scale.setScalar(0.5 + ringK * 9);
      (bloomRing.material as THREE.MeshBasicMaterial).opacity = (1 - ringK) * 0.9;
      beamMat.opacity = bloomK * 0.24 + 0.32 * pulse(t, BLOOM_PEAK, 0.4);
      (beaconGlow.material as THREE.SpriteMaterial).opacity = ridgeK * (0.65 + 0.3 * Math.sin(t * 2.6));
      shadowLight.intensity = ridgeK * (3.5 + Math.sin(t * 5) * 0.5);
      fireflySys.set(t, 0.9);
      sporeSys.set(t, bloomK);
      mistSys.set(t, 0.18);
    }

    // ---- Actors
    const inVillage = t < T_CALM_END || (t >= T_CATA && t < T_CATA_END);
    const inChamber = t >= T_CATA_END && t < T_FIGHT_END;
    const inGlade = t >= T_FIGHT_END && t < T_HIDE;
    villager1.group.visible = villager2.group.visible = kid.group.visible = inVillage;
    const fn = preset.fogNear;
    const ff = preset.fogFar;

    if (inVillage) {
      if (t < T_CALM_END) {
        villager1.update(mk(-2.1, BRIDGE_TOP, 5.5, 1.3 + Math.sin(t * 0.7) * 0.08, "stand", "smile", 0, 0.012 * Math.sin(t * 2.1), t, camPos, fn, ff));
        villager2.update(mk(1.6, BRIDGE_TOP, 5.4, -1.4 + Math.sin(t * 0.6 + 1) * 0.08, "stand", "smile", 0, 0.012 * Math.sin(t * 1.9 + 1), t, camPos, fn, ff));
        const raw = 0.55 * t + 0.9,
          range = 1.6,
          m = Math.abs((((raw % (2 * range)) + 2 * range) % (2 * range)) - range);
        const x = -0.3 + (range - m);
        const dir = Math.cos((raw * Math.PI) / range) < 0 ? -1 : 1;
        kid.update(mk(x, groundY(x, 6.6), 6.6, (dir * Math.PI) / 2, "walk", "smile", (0.55 * t) / 0.8, 0, t, camPos, fn, ff));
      } else {
        const tc = t - T_CATA;
        const tremble = Math.sin(t * 40) * 0.01 * (1 - sstep(0.9, 1.1, tc));
        const p1 = path([[-1.4, 6.1], [-3.6, 6.5], [-5.6, 7.6], [-6.4, 8.6]], sstep(1.0, 4.6, tc));
        if (tc < 1.0) villager1.update(mk(-1.4 + tremble, BRIDGE_TOP, 6.1, 0.3, "shock", "gasp", 0, 0.02 * Math.sin(t * 30), t, camPos, fn, ff));
        else if (tc < 4.6) villager1.update(mk(p1.x, groundY(p1.x, p1.z), p1.z, yawOf(p1.dx, p1.dz), "walk", "shock", p1.dist / 1.5, 0, t, camPos, fn, ff));
        else villager1.update(mk(p1.x, 0, p1.z, 0.6, "despair", "shock", 0, 0.015 * Math.sin(t * 11), t, camPos, fn, ff));

        const p2 = path([[1.5, 5.9], [3.2, 6.4], [5.2, 7.3], [6.0, 8.6]], sstep(1.5, 5.2, tc));
        if (tc < 1.5) villager2.update(mk(1.5, BRIDGE_TOP, 5.9, -0.4, "shock", "shock", 0, 0.02 * Math.sin(t * 28), t, camPos, fn, ff));
        else if (tc < 5.2) villager2.update(mk(p2.x, groundY(p2.x, p2.z), p2.z, yawOf(p2.dx, p2.dz), "walk", "shock", p2.dist / 1.5, 0, t, camPos, fn, ff));
        else villager2.update(mk(p2.x, 0, p2.z, -0.5, "despair", "shock", 0, 0.015 * Math.sin(t * 9 + 1), t, camPos, fn, ff));

        const pk = path([[-0.9, 6.4], [2.4, 6.6], [4.8, 7.5], [5.5, 8.5]], sstep(0.7, 4.8, tc));
        const trip = -0.12 * pulse(tc, 2.6, 0.12) + 0.1 * pulse(tc, 2.85, 0.12);
        if (tc < 0.7) kid.update(mk(-0.9, BRIDGE_TOP, 6.4, 0, "shock", "gasp", 0, 0.02 * Math.sin(t * 30), t, camPos, fn, ff));
        else if (tc < 4.8) kid.update(mk(pk.x, groundY(pk.x, pk.z), pk.z, yawOf(pk.dx, pk.dz), "walk", "shock", pk.dist / 1.1, trip, t, camPos, fn, ff));
        else kid.update(mk(pk.x, 0, pk.z, -0.3, "despair", "gasp", 0, 0.015 * Math.sin(t * 13), t, camPos, fn, ff));
      }
    }

    shadow.group.visible = inChamber || (t >= T_RIDGE && t < T_HIDE);
    if (inChamber) {
      const P = 0.9,
        yaw = Math.PI * 0.58;
      const ts = t - T_CATA_END,
        idx = Math.floor(ts / P),
        ph = ts / P - idx;
      const lunge = ph < 0.5 ? -0.25 * sstep(0, 0.5, ph) : ph < 0.62 ? lerp(-0.25, 0.45, sstep(0.5, 0.62, ph)) : 0.45 * (1 - sstep(0.62, 1, ph));
      const squash = ph < 0.5 ? -0.05 * sstep(0, 0.5, ph) : 0.08 * pulse(ph, 0.58, 0.05);
      shadow.update(mk(-0.9 + Math.sin(yaw) * lunge, -25.85, 2.2 + Math.cos(yaw) * lunge, yaw, idx % 2 === 0 ? "hammer" : "wrench", "strain", t * 1.8, squash, t, camPos, fn, ff));
      redSurgeLight.intensity += 6 * pulse(t, T_CATA_END + (idx + 0.58) * P, 0.06);
    } else if (t >= T_RIDGE && t < T_HIDE) {
      shadow.update(mk(48.0, 3.9 + Math.sin(t * 1.3) * 0.04, -13.5, 0, "point", "scowl", 0, 0.01 * Math.sin(t * 1.9), t, camPos, fn, ff));
    }

    hero.group.visible = t < T_CALM_END || inGlade;
    if (t < T_CALM_END) {
      const k = lerp(t / T_CALM_END, sstep(0, T_CALM_END, t), 0.35);
      const x = lerp(5.2, -0.2, k);
      hero.update(mk(x, groundY(x, 5.8), 5.8, -Math.PI / 2, "walk", "smile", Math.abs(5.2 - x) / 1.1, 0.008 * Math.sin(t * 2.4), t, camPos, fn, ff));
    } else if (inGlade) {
      const wakeT = t - T_FIGHT_END;
      const lin = clamp01((wakeT - 2.2) / 4.8);
      const lx = lerp(-1.4, 0.05, lerp(lin, sstep(2.2, 7.0, wakeT), 0.4));
      const mode = wakeT < 2.2 ? "kneel" : wakeT < 7.0 ? "walk" : t > 56.0 ? "reach" : "stand";
      const expr = wakeT < 2.2 ? "gasp" : t > 56.0 ? "curious" : "gasp";
      const yaw = lerp(1.4, yawOf(1.2 - lx, -0.8 + 0.5), sstep(1.5, 3.0, wakeT));
      const jump = -0.07 * pulse(t, BLOOM_PEAK - 0.35, 0.2) + 0.1 * pulse(t, BLOOM_PEAK + 0.05, 0.15);
      hero.update(mk(48 + lx, 0, -0.5, yaw, mode, expr, (lx + 1.4) / 0.9, jump + 0.01 * Math.sin(t * 2.2), t, camPos, fn, ff));
    }
  };

  // ---- Atmosphere + Camera Shots (zero per-frame Vector3 / Color allocations)
  const atmoFogColor = new THREE.Color();
  const atmosphere = (t: number): StoryAtmosphere => {
    const L = sampleLook(t);
    return {
      fogColor: atmoFogColor.setRGB(L.fog[0], L.fog[1], L.fog[2]),
      fogDensity: L.fogD,
      preset: sampleStoryPreset(t),
    };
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
    { t: T_FIGHT_END, p: [46.8, 1.15, 2.8], l: [47.8, 0.75, -0.6], fov: 44 },
    { t: 51.0, p: [48.6, 1.15, 2.2], l: [48.1, 0.9, -0.6], fov: 36 },
    { t: 55.0, p: [49.4, 1.05, 1.7], l: [48.3, 0.95, -0.7], fov: 32 },
    { t: T_RIDGE - 0.1, p: [47.4, 1.8, 3.6], l: [48.4, 2.8, -8], fov: 42 },
    { t: T_RIDGE, p: [47.2, 1.6, 3.0], l: [48, 3.6, -13.5], fov: 40 },
    { t: 70, p: [47.6, 2.2, -1.5], l: [48, 3.9, -13.5], fov: 34 },
  ];

  const shotPos = new THREE.Vector3();
  const shotTarget = new THREE.Vector3();
  const cameraShot = (t: number): StoryCameraShot => {
    const tt = Math.min(Math.max(t, 0), 70);
    let i = 0;
    while (i < KEYS.length - 2 && tt >= KEYS[i + 1].t) i++;
    const a = KEYS[i],
      b = KEYS[i + 1];
    const raw = clamp01((tt - a.t) / Math.max(1e-4, b.t - a.t));
    const k = lerp(raw, raw * raw * (3 - 2 * raw), 0.5);
    const hx = Math.sin(t * 0.9) * 0.025 + Math.sin(t * 2.3) * 0.01,
      hy = Math.cos(t * 1.1) * 0.02;
    const sh = shakeAmount(t);
    const sx = Math.sin(t * 61) * sh,
      sy = Math.sin(t * 73 + 1) * sh;
    return {
      position: shotPos.set(lerp(a.p[0], b.p[0], k) + hx + sx, lerp(a.p[1], b.p[1], k) + hy + sy, lerp(a.p[2], b.p[2], k)),
      target: shotTarget.set(lerp(a.l[0], b.l[0], k) + sx * 0.5, lerp(a.l[1], b.l[1], k) + sy * 0.5, lerp(a.l[2], b.l[2], k)),
      fov: lerp(a.fov, b.fov, k),
    };
  };

  const dispose = () => {
    hero.dispose();
    shadow.dispose();
    villager1.dispose();
    villager2.dispose();
    kid.dispose();
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
    });
    softTex.dispose();
    cloudTex.dispose();
    grassTex.dispose();
    riverTex.dispose();
  };

  return { root, hero, shadow, villager1, villager2, kid, update, dispose, atmosphere, cameraShot };
}
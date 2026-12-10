/**
 * Core Stylized Rendering Presets, Shared Shader Uniforms & Pure Math (`src/engine/style_core.ts`).
 * Implements the reference visual grammar:
 *  - NOINK tagging so 2D characters, sky, clouds, and FX are excluded from 3D world outlines
 *  - Stylized two-tone lighting & colored shadows (warm day, violet-blue golden/sunset, indigo night)
 *  - 4-frame half-lid blink envelope (0.5 -> 1 -> 1 -> 0.5)
 *  - Live 2D screen-space sun angle for character crescent shading & thick-thin ink weighting
 *  - Automatic GPU / Mobile / Software-WebGL quality tier selection
 */
import * as THREE from "three";

export type StyleMood = "day" | "golden" | "cataclysm" | "chamber" | "glade" | "inverted";
export type QualityTier = "high" | "medium" | "software";

export interface StylePreset {
  sunAzDeg: number;
  sunElDeg: number;
  sunCol: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  /** Lit diffuse multiplier on world surfaces */
  litCol: string;
  /** Colored shadow multiplier on world surfaces (never muddy grey or crushed black) */
  shadeCol: string;
  /** Subtle top/edge sky rim color */
  rimCol: string;
  rimStrength: number;
  /** Character card directional shade / lit / rim colors */
  charLitCol: string;
  charShadeCol: string;
  charRimCol: string;
  charRimStrength: number;
  /** Fog & aerial haze */
  fogCol: string;
  fogNear: number;
  fogFar: number;
  /** 5-stop sky dome gradient (horizon -> zenith) */
  skyStops: [string, string, string, string, string];
  /** Color grading & ink parameters */
  inkCol: string;
  inkStrength: number;
  gradeShadowLift: [number, number, number];
  gradeGain: [number, number, number];
  gradeSaturation: number;
  gradeContrast: number;
  gradeVignette: number;
  bloomStrength: number;
  dofBlur: number;
}

export const STYLE_PRESETS: Record<StyleMood, StylePreset> = {
  day: {
    sunAzDeg: 64,
    sunElDeg: 46,
    sunCol: "#fff6e2",
    sunIntensity: 2.35,
    hemiSky: "#cbe6ff",
    hemiGround: "#8e7d62",
    hemiIntensity: 0.92,
    litCol: "#fffaf0",
    shadeCol: "#6d7fa8", // saturated cool-lavender sky shadow (~0.52 luminance, never grey)
    rimCol: "#c8e8ff",
    rimStrength: 0.22,
    charLitCol: "#ffffff",
    charShadeCol: "#c8d0eb", // crisp bright lavender shadow keeping white heads V >= 0.88
    charRimCol: "#fff8df",
    charRimStrength: 0.24,
    fogCol: "#cce6f7",
    fogNear: 26,
    fogFar: 170,
    skyStops: ["#d8ecf7", "#a8d6f6", "#6ab3f0", "#3d8ee8", "#2674dd"],
    inkCol: "#0e0c14",
    inkStrength: 0.88,
    gradeShadowLift: [0.014, 0.012, 0.022],
    gradeGain: [1.03, 1.01, 0.99],
    gradeSaturation: 1.14,
    gradeContrast: 1.04,
    gradeVignette: 0.14,
    bloomStrength: 0.42,
    dofBlur: 0.28,
  },
  golden: {
    sunAzDeg: 26,
    sunElDeg: 18,
    sunCol: "#ffba68",
    sunIntensity: 2.75,
    hemiSky: "#dfa5bc",
    hemiGround: "#594462",
    hemiIntensity: 0.72,
    litCol: "#ffe1b5",
    shadeCol: "#56507d", // reference violet-blue sunset shadow (B > R)
    rimCol: "#ffd28a",
    rimStrength: 0.34,
    charLitCol: "#fff3df",
    charShadeCol: "#998dc2",
    charRimCol: "#ffcf82",
    charRimStrength: 0.38,
    fogCol: "#dba08a",
    fogNear: 20,
    fogFar: 145,
    skyStops: ["#ffd392", "#f29a74", "#b56384", "#6e4687", "#422e66"],
    inkCol: "#181024",
    inkStrength: 0.88,
    gradeShadowLift: [0.022, 0.014, 0.036],
    gradeGain: [1.06, 0.99, 0.96],
    gradeSaturation: 1.18,
    gradeContrast: 1.06,
    gradeVignette: 0.2,
    bloomStrength: 0.55,
    dofBlur: 0.42,
  },
  cataclysm: {
    sunAzDeg: 22,
    sunElDeg: 16,
    sunCol: "#ff9b5e",
    sunIntensity: 2.1,
    hemiSky: "#a65c82",
    hemiGround: "#3b284f",
    hemiIntensity: 0.65,
    litCol: "#ffc699",
    shadeCol: "#4a3b6b", // dramatic violet cataclysm shadow
    rimCol: "#8fdcff",
    rimStrength: 0.38,
    charLitCol: "#ffe9d6",
    charShadeCol: "#8574b0",
    charRimCol: "#8fe3ff",
    charRimStrength: 0.44,
    fogCol: "#8c4e68",
    fogNear: 14,
    fogFar: 105,
    skyStops: ["#ee8a4e", "#c24e66", "#763063", "#3e1d52", "#221038"],
    inkCol: "#140b1f",
    inkStrength: 0.9,
    gradeShadowLift: [0.024, 0.012, 0.038],
    gradeGain: [1.07, 0.97, 0.98],
    gradeSaturation: 1.2,
    gradeContrast: 1.08,
    gradeVignette: 0.26,
    bloomStrength: 0.68,
    dofBlur: 0.48,
  },
  chamber: {
    sunAzDeg: 40,
    sunElDeg: 32,
    sunCol: "#8cdbff",
    sunIntensity: 1.65,
    hemiSky: "#4c6fa8",
    hemiGround: "#29224a",
    hemiIntensity: 0.72,
    litCol: "#ccefff",
    shadeCol: "#2e2b54", // rich indigo-violet underground shadow (L* >= 20)
    rimCol: "#5ce1ff",
    rimStrength: 0.45,
    charLitCol: "#e6f6ff",
    charShadeCol: "#6d74ad",
    charRimCol: "#64e4ff",
    charRimStrength: 0.55,
    fogCol: "#1d2040",
    fogNear: 10,
    fogFar: 55,
    skyStops: ["#262a52", "#1e2246", "#181b3b", "#131632", "#0f1229"],
    inkCol: "#0c0a1a",
    inkStrength: 0.92,
    gradeShadowLift: [0.016, 0.018, 0.042],
    gradeGain: [0.97, 1.02, 1.07],
    gradeSaturation: 1.16,
    gradeContrast: 1.07,
    gradeVignette: 0.28,
    bloomStrength: 0.72,
    dofBlur: 0.52,
  },
  glade: {
    sunAzDeg: 50,
    sunElDeg: 26,
    sunCol: "#a8caff",
    sunIntensity: 1.55,
    hemiSky: "#4468a6",
    hemiGround: "#222546",
    hemiIntensity: 0.68,
    litCol: "#d6ebff",
    shadeCol: "#2d3560", // midnight indigo-blue shadow
    rimCol: "#67e8f9",
    rimStrength: 0.46,
    charLitCol: "#eef8ff",
    charShadeCol: "#6c7eb5",
    charRimCol: "#5ce1ff",
    charRimStrength: 0.58,
    fogCol: "#1a2548",
    fogNear: 12,
    fogFar: 68,
    skyStops: ["#25406b", "#1a2f59", "#132148", "#0c1638", "#08102a"],
    inkCol: "#0b0d1e",
    inkStrength: 0.9,
    gradeShadowLift: [0.014, 0.02, 0.044],
    gradeGain: [0.96, 1.02, 1.08],
    gradeSaturation: 1.18,
    gradeContrast: 1.07,
    gradeVignette: 0.26,
    bloomStrength: 0.76,
    dofBlur: 0.58,
  },
  inverted: {
    sunAzDeg: 58,
    sunElDeg: 38,
    sunCol: "#e6f6ff",
    sunIntensity: 2.2,
    hemiSky: "#8ed4ff",
    hemiGround: "#4f467a",
    hemiIntensity: 0.88,
    litCol: "#f2fbff",
    shadeCol: "#5a5c96", // cool periwinkle-violet inverted shadow
    rimCol: "#67e8f9",
    rimStrength: 0.36,
    charLitCol: "#ffffff",
    charShadeCol: "#b4bce8",
    charRimCol: "#6ce6ff",
    charRimStrength: 0.4,
    fogCol: "#9dcce8",
    fogNear: 24,
    fogFar: 155,
    skyStops: ["#bce2f5", "#86c0ee", "#5696e2", "#3a6cc9", "#284ba8"],
    inkCol: "#110e20",
    inkStrength: 0.88,
    gradeShadowLift: [0.016, 0.016, 0.032],
    gradeGain: [1.0, 1.02, 1.05],
    gradeSaturation: 1.16,
    gradeContrast: 1.05,
    gradeVignette: 0.18,
    bloomStrength: 0.54,
    dofBlur: 0.3,
  },
};

/** Shared reactive shader uniforms read by all stylized world & character materials. */
export const STYLE_UNIFORMS = {
  uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
  uLitCol: { value: new THREE.Color(STYLE_PRESETS.day.litCol) },
  uShadeCol: { value: new THREE.Color(STYLE_PRESETS.day.shadeCol) },
  uRimCol: { value: new THREE.Color(STYLE_PRESETS.day.rimCol) },
  uRimStrength: { value: STYLE_PRESETS.day.rimStrength },
  uCharLitCol: { value: new THREE.Color(STYLE_PRESETS.day.charLitCol) },
  uCharShadeCol: { value: new THREE.Color(STYLE_PRESETS.day.charShadeCol) },
  uCharRimCol: { value: new THREE.Color(STYLE_PRESETS.day.charRimCol) },
  uCharRimStrength: { value: STYLE_PRESETS.day.charRimStrength },
  /** Practical point light highlight (Glowing Flower / Ancient Machine core) for character face splits */
  uCharAccentPos: { value: new THREE.Vector3(0, -100, 0) },
  uCharAccentCol: { value: new THREE.Color("#38bdf8") },
  uCharAccentIntensity: { value: 0.0 },
};

/** Tag an Object3D subtree so the 3D World InkPass skips it (characters, sky, clouds, beams, particles). */
export function markNoInk<T extends THREE.Object3D>(obj: T): T {
  obj.userData.noInk = true;
  obj.traverse((child) => {
    child.userData.noInk = true;
  });
  return obj;
}

/**
 * Exact 4-frame half-lid blink envelope from `references/reports/motion.md`:
 *   frame 0 -> 0.5 (half closed)
 *   frame 1 -> 1.0 (closed)
 *   frame 2 -> 1.0 (closed)
 *   frame 3 -> 0.5 (half open)
 *   else    -> 0.0 (open)
 */
export function sampleBlinkLid(timeSec: number, seed: number): number {
  const fps = 30;
  const periodFrames = 96 + (Math.abs(seed * 17) % 38);
  const offset = Math.abs(seed * 29) % periodFrames;
  const f = (Math.floor(Math.max(0, timeSec) * fps) + offset) % periodFrames;
  if (f === 0 || f === 3) return 0.5;
  if (f === 1 || f === 2) return 1.0;
  return 0;
}

/**
 * Compute 2D canvas light angle (radians, canvas Y-down) from 3D sun direction and camera view,
 * so 2D character crescent shadows & 3:1 thick-thin outlines align cleanly with the 3D scene sun.
 */
export function computeSunDir2D(
  sunWorldDir: { x: number; y: number; z: number },
  camPos: { x: number; y: number; z: number },
  actorPos: { x: number; y: number; z: number },
): number {
  const vx = camPos.x - actorPos.x;
  const vz = camPos.z - actorPos.z;
  const vLen = Math.hypot(vx, vz) || 1;
  // Camera right vector in XZ plane (facing from actor toward camera)
  const rx = vz / vLen;
  const rz = -vx / vLen;
  const sx = sunWorldDir.x * rx + sunWorldDir.z * rz;
  const sy = -sunWorldDir.y; // canvas Y points downward
  return Math.atan2(sy, sx);
}

/** Select optimal post-processing quality tier for GPU, mobile, or CPU software WebGL. */
export function selectQualityTier(opts: { isSoftwareGl: boolean; isMobile: boolean }): QualityTier {
  if (opts.isSoftwareGl) return "software";
  if (opts.isMobile) return "medium";
  return "high";
}

const _cA = new THREE.Color();
const _cB = new THREE.Color();

function lerpHex(a: string, b: string, k: number): string {
  _cA.set(a);
  _cB.set(b);
  _cA.lerp(_cB, k);
  return "#" + _cA.getHexString();
}

function lerpNum(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}

function lerpV3(a: [number, number, number], b: [number, number, number], k: number): [number, number, number] {
  return [lerpNum(a[0], b[0], k), lerpNum(a[1], b[1], k), lerpNum(a[2], b[2], k)];
}

/** Smoothly blend two style presets (e.g. day -> inverted, day -> cataclysm, chamber -> glade). */
export function blendStylePresets(a: StylePreset, b: StylePreset, rawK: number): StylePreset {
  const k = Math.max(0, Math.min(1, rawK));
  return {
    sunAzDeg: lerpNum(a.sunAzDeg, b.sunAzDeg, k),
    sunElDeg: lerpNum(a.sunElDeg, b.sunElDeg, k),
    sunCol: lerpHex(a.sunCol, b.sunCol, k),
    sunIntensity: lerpNum(a.sunIntensity, b.sunIntensity, k),
    hemiSky: lerpHex(a.hemiSky, b.hemiSky, k),
    hemiGround: lerpHex(a.hemiGround, b.hemiGround, k),
    hemiIntensity: lerpNum(a.hemiIntensity, b.hemiIntensity, k),
    litCol: lerpHex(a.litCol, b.litCol, k),
    shadeCol: lerpHex(a.shadeCol, b.shadeCol, k),
    rimCol: lerpHex(a.rimCol, b.rimCol, k),
    rimStrength: lerpNum(a.rimStrength, b.rimStrength, k),
    charLitCol: lerpHex(a.charLitCol, b.charLitCol, k),
    charShadeCol: lerpHex(a.charShadeCol, b.charShadeCol, k),
    charRimCol: lerpHex(a.charRimCol, b.charRimCol, k),
    charRimStrength: lerpNum(a.charRimStrength, b.charRimStrength, k),
    fogCol: lerpHex(a.fogCol, b.fogCol, k),
    fogNear: lerpNum(a.fogNear, b.fogNear, k),
    fogFar: lerpNum(a.fogFar, b.fogFar, k),
    skyStops: [
      lerpHex(a.skyStops[0], b.skyStops[0], k),
      lerpHex(a.skyStops[1], b.skyStops[1], k),
      lerpHex(a.skyStops[2], b.skyStops[2], k),
      lerpHex(a.skyStops[3], b.skyStops[3], k),
      lerpHex(a.skyStops[4], b.skyStops[4], k),
    ],
    inkCol: lerpHex(a.inkCol, b.inkCol, k),
    inkStrength: lerpNum(a.inkStrength, b.inkStrength, k),
    gradeShadowLift: lerpV3(a.gradeShadowLift, b.gradeShadowLift, k),
    gradeGain: lerpV3(a.gradeGain, b.gradeGain, k),
    gradeSaturation: lerpNum(a.gradeSaturation, b.gradeSaturation, k),
    gradeContrast: lerpNum(a.gradeContrast, b.gradeContrast, k),
    gradeVignette: lerpNum(a.gradeVignette, b.gradeVignette, k),
    bloomStrength: lerpNum(a.bloomStrength, b.bloomStrength, k),
    dofBlur: lerpNum(a.dofBlur, b.dofBlur, k),
  };
}

/** Push a StylePreset into the global STYLE_UNIFORMS so every world & character shader updates immediately. */
export function applyStylePresetToUniforms(p: StylePreset): void {
  const az = (p.sunAzDeg * Math.PI) / 180;
  const el = (p.sunElDeg * Math.PI) / 180;
  STYLE_UNIFORMS.uSunDir.value
    .set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az))
    .normalize();
  STYLE_UNIFORMS.uLitCol.value.set(p.litCol);
  STYLE_UNIFORMS.uShadeCol.value.set(p.shadeCol);
  STYLE_UNIFORMS.uRimCol.value.set(p.rimCol);
  STYLE_UNIFORMS.uRimStrength.value = p.rimStrength;
  STYLE_UNIFORMS.uCharLitCol.value.set(p.charLitCol);
  STYLE_UNIFORMS.uCharShadeCol.value.set(p.charShadeCol);
  STYLE_UNIFORMS.uCharRimCol.value.set(p.charRimCol);
  STYLE_UNIFORMS.uCharRimStrength.value = p.charRimStrength;
}

/**
 * Inject stylized two-tone cel shading + colored shadows + sky rim into a MeshStandardMaterial.
 * Preserves shadow maps, point lights, emissive HDR (for selective bloom), and Three.js fog.
 */
export function applyStylizedToon(
  mat: THREE.MeshStandardMaterial,
  opts: { shadeFloor?: number; rimBoost?: number; metalBand?: boolean } = {},
): THREE.MeshStandardMaterial {
  if (mat.userData.stylizedToonApplied) return mat;
  mat.userData.stylizedToonApplied = true;
  const shadeFloor = opts.shadeFloor ?? 0.42;
  const rimBoost = opts.rimBoost ?? 1.0;
  const metalBand = opts.metalBand ?? false;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uStyleSunDir = STYLE_UNIFORMS.uSunDir;
    shader.uniforms.uStyleLitCol = STYLE_UNIFORMS.uLitCol;
    shader.uniforms.uStyleShadeCol = STYLE_UNIFORMS.uShadeCol;
    shader.uniforms.uStyleRimCol = STYLE_UNIFORMS.uRimCol;
    shader.uniforms.uStyleRimStrength = STYLE_UNIFORMS.uRimStrength;

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vStyleWorldNormal;
        varying vec3 vStyleWorldPos;`,
      )
      .replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
        vStyleWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
        vStyleWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );

    const metalChunk = metalBand
      ? `
        vec3 halfV = normalize(sunDir + viewDirW);
        float specBand = smoothstep(0.76, 0.86, max(dot(wn, halfV), 0.0));
        float secBand = smoothstep(0.42, 0.56, max(dot(wn, normalize(vec3(-sunDir.x, 0.7, -sunDir.z))), 0.0)) * 0.28;
        stylizedLit += diffuseColor.rgb * (specBand * 0.65 + secBand) * uStyleLitCol;`
      : "";

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform vec3 uStyleSunDir;
        uniform vec3 uStyleLitCol;
        uniform vec3 uStyleShadeCol;
        uniform vec3 uStyleRimCol;
        uniform float uStyleRimStrength;
        varying vec3 vStyleWorldNormal;
        varying vec3 vStyleWorldPos;`,
      )
      .replace(
        "#include <opaque_fragment>",
        `
        vec3 wn = normalize(vStyleWorldNormal);
        vec3 sunDir = normalize(uStyleSunDir);
        vec3 viewDirW = normalize(cameraPosition - vStyleWorldPos);

        float ndl = dot(wn, sunDir);
        float celBand = smoothstep(-0.06, 0.20, ndl);
        float pbrLuma = dot(outgoingLight - totalEmissiveRadiance, vec3(0.299, 0.587, 0.114));
        float shadowCue = smoothstep(0.05, 0.30, pbrLuma);
        float sunTerm = clamp(celBand * (0.38 + 0.62 * shadowCue), 0.0, 1.0);

        vec3 albedo = diffuseColor.rgb;
        vec3 shadeTint = max(uStyleShadeCol * 0.76, vec3(${shadeFloor.toFixed(2)} * 0.32));
        vec3 stylizedLit = albedo * mix(shadeTint, uStyleLitCol * 1.02, sunTerm);

        float fresnel = pow(1.0 - max(dot(wn, viewDirW), 0.0), 3.0);
        float upMask = smoothstep(-0.2, 0.7, wn.y);
        stylizedLit += uStyleRimCol * fresnel * (0.35 + 0.65 * upMask) * uStyleRimStrength * ${rimBoost.toFixed(2)};
        ${metalChunk}

        vec3 pbrNoEmissive = max(outgoingLight - totalEmissiveRadiance, vec3(0.0));
        vec3 localLift = max(pbrNoEmissive - albedo * 0.95, vec3(0.0)) * 0.42;
        outgoingLight = mix(pbrNoEmissive, stylizedLit, 0.84) + localLift + totalEmissiveRadiance;
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => `stylized_toon_${shadeFloor}_${rimBoost}_${metalBand ? 1 : 0}`;
  return mat;
}

/**
 * Soft PBR Atmosphere & Lighting Presets (`src/longform/pbr_base/pbr_lights.ts`).
 * Replaces harsh cel two-tone overrides with natural directional keys, Hemisphere sky/ground bounce,
 * PMREM RoomEnvironment reflections, fog, sky-dome gradients, and cool-dusk/warm-day 2D card ambient lift.
 */
import * as THREE from "three";
import type { MoodWeights, V3 } from "./types";

export type GreedyLight = "day" | "golden" | "twilight";

export type PbrLightPreset = {
  az: number;
  el: number;
  sunCol: string;
  sunI: number;
  sky: string;
  ground: string;
  hemiI: number;
  envI: number;
  /** Ambient cool-sky / warm-floor bounce injected on shadow side of 2D characters */
  charAmbient: V3;
  /** Warm vs blue-dusk blend on lit face of 2D characters */
  fog: string;
  fogNear: number;
  fogFar: number;
  skyStops: string[];
  skyElevDeg: number[];
  sunDiscVis: number;
  sunDiscCol: string;
  bias: number;
  normalBias: number;
};

export const PBR_LIGHTS: Record<GreedyLight, PbrLightPreset> = {
  day: {
    az: 68,
    el: 46,
    sunCol: "#fff4df",
    sunI: 3.1,
    sky: "#cfe2ff",
    ground: "#8c7a62",
    hemiI: 0.85,
    envI: 0.42,
    charAmbient: [0.34, 0.37, 0.44],
    fog: "#bdd4ed",
    fogNear: 28,
    fogFar: 260,
    skyStops: ["#c8dcf2", "#9ec1ea", "#6c9fe0", "#4d85d2", "#356fc2"],
    skyElevDeg: [0, 3, 8, 16, 40],
    sunDiscVis: 0.0,
    sunDiscCol: "#fff4e0",
    bias: -0.0003,
    normalBias: 0.016,
  },
  golden: {
    az: 24,
    el: 14,
    sunCol: "#ffb768",
    sunI: 4.2,
    sky: "#d4a8bc",
    ground: "#5e433c",
    hemiI: 0.62,
    envI: 0.40,
    charAmbient: [0.30, 0.28, 0.42],
    fog: "#d99f7c",
    fogNear: 24,
    fogFar: 220,
    skyStops: ["#ffce8d", "#efa57a", "#b47182", "#754f85", "#4c386e"],
    skyElevDeg: [0, 3, 9, 18, 42],
    sunDiscVis: 1.0,
    sunDiscCol: "#ffd6a0",
    bias: -0.00035,
    normalBias: 0.018,
  },
  twilight: {
    az: 42,
    el: 22,
    sunCol: "#ffd69c",
    sunI: 3.4,
    sky: "#476eb8",
    ground: "#261f3d",
    hemiI: 0.46,
    envI: 0.45,
    charAmbient: [0.18, 0.26, 0.48],
    fog: "#2c3252",
    fogNear: 12,
    fogFar: 90,
    skyStops: ["#4a4d78", "#3a426d", "#2c345c", "#202747", "#181d38"],
    skyElevDeg: [0, 4, 10, 20, 42],
    sunDiscVis: 0.0,
    sunDiscCol: "#ffc98e",
    bias: -0.0003,
    normalBias: 0.015,
  },
};

const _cA = new THREE.Color();
const _cB = new THREE.Color();
const _cC = new THREE.Color();

export function blendHex3(a: string, b: string, c: string, wd: number, wg: number, wt: number, out = new THREE.Color()): THREE.Color {
  _cA.set(a);
  _cB.set(b);
  _cC.set(c);
  return out.setRGB(
    _cA.r * wd + _cB.r * wg + _cC.r * wt,
    _cA.g * wd + _cB.g * wg + _cC.g * wt,
    _cA.b * wd + _cB.b * wg + _cC.b * wt,
  );
}

export function lerpPbrPreset(w: MoodWeights) {
  const s = Math.max(1e-5, w.day + w.golden + w.twilight);
  const wd = w.day / s;
  const wg = w.golden / s;
  const wt = w.twilight / s;
  const D = PBR_LIGHTS.day;
  const G = PBR_LIGHTS.golden;
  const T = PBR_LIGHTS.twilight;
  const B = (a: number, b: number, c: number) => a * wd + b * wg + c * wt;
  return {
    az: B(D.az, G.az, T.az),
    el: B(D.el, G.el, T.el),
    sunCol: "#" + blendHex3(D.sunCol, G.sunCol, T.sunCol, wd, wg, wt).getHexString(),
    sunI: B(D.sunI, G.sunI, T.sunI),
    sky: "#" + blendHex3(D.sky, G.sky, T.sky, wd, wg, wt).getHexString(),
    ground: "#" + blendHex3(D.ground, G.ground, T.ground, wd, wg, wt).getHexString(),
    hemiI: B(D.hemiI, G.hemiI, T.hemiI),
    envI: B(D.envI, G.envI, T.envI),
    charAmbient: [
      B(D.charAmbient[0], G.charAmbient[0], T.charAmbient[0]),
      B(D.charAmbient[1], G.charAmbient[1], T.charAmbient[1]),
      B(D.charAmbient[2], G.charAmbient[2], T.charAmbient[2]),
    ] as V3,
    fog: "#" + blendHex3(D.fog, G.fog, T.fog, wd, wg, wt).getHexString(),
    fogNear: B(D.fogNear, G.fogNear, T.fogNear),
    fogFar: B(D.fogFar, G.fogFar, T.fogFar),
    skyStops: D.skyStops.map((_, i) => "#" + blendHex3(D.skyStops[i], G.skyStops[i], T.skyStops[i], wd, wg, wt).getHexString()),
    skyElevDeg: D.skyElevDeg.map((_, i) => B(D.skyElevDeg[i], G.skyElevDeg[i], T.skyElevDeg[i])),
    sunDiscVis: B(D.sunDiscVis, G.sunDiscVis, T.sunDiscVis),
    sunDiscCol: "#" + blendHex3(D.sunDiscCol, G.sunDiscCol, T.sunDiscCol, wd, wg, wt).getHexString(),
    bias: B(D.bias, G.bias, T.bias),
    normalBias: B(D.normalBias, G.normalBias, T.normalBias),
  };
}

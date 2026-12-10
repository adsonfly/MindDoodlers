/**
 * Shared Soft-PBR Long-Form Engine Types & Shake-Free Spline Math (`src/longform/pbr_base/types.ts`).
 * Supports 2D shadow-receiving Canvas Characters (`toon.ts`) inside PBR `MeshStandardMaterial` 3D worlds
 * with zero `.glb` dependencies and zero world ink outlines.
 */
import * as THREE from "three";
import type { Outfit, BodyMode, Prop } from "./toon";
import type { SurfaceAnchor } from "./surfaces";
import type { WorldWhip } from "./world_transition";

export const LF_FPS = 30;
export const LF_WIDTH = 1920;
export const LF_HEIGHT = 1080;

export type V3 = [number, number, number];
export type WorldId = string;

export type MoodWeights = { day: number; golden: number; twilight: number };
export type CamState = { pos: V3; look: V3; roll: number; fov: number };
export type DofState = { focus?: V3; cInf: number };

export type ActorFrame = {
  id: string;
  world: WorldId;
  outfit: Outfit;
  pos: V3;
  /** Semantic surface anchor (`floor`, `porch`, `bed`, `labBed`, `cot`, `sofa`); overrides magic `pos[1]`. */
  anchor?: SurfaceAnchor;
  yaw?: number;
  /** Optional world-space point `[x, y, z]` the character faces and tracks with their eyes. */
  lookAt?: V3;
  mode: BodyMode;
  prop?: Prop;
  /** Walk progression in CYCLES (e.g., ~0.036 cycles/frame or distance-linked), NOT raw radians! */
  phase?: number;
  headTilt?: number;
  /** Torso lean/recoil angle in degrees (`negative = recoil back`, `positive = lean forward`). */
  tilt?: number;
  /** Anticipation/landing squash & stretch (`-0.18..+0.18`). */
  squash?: number;
  expr?: string;
  talk?: boolean;
  blink?: boolean | number;
  facing?: -1 | 0 | 1;
  look?: number;
  /** Vertical pupil gaze (`-1 = eye-roll up`, `+1 = look down`). */
  lookY?: number;
  swing?: number;
  wave?: number;
  sweat?: number;
  breathe?: number;
  scale?: number;
  shadowScale?: number;
  seed?: number;
};

export type FxFrame = {
  kind: "sparkle" | "sweat";
  world: WorldId;
  pos: V3;
  t01: number;
  scale?: number;
};

export type CamKey = [number, V3, V3, number?, number?]; // [frame, pos, look, fov=40, roll=0]
export type PathKey = [number, number, number, number?]; // [frame, x, z, crouch01?]
export type DofKey = [number, V3?, number?]; // [frame, focusPoint, cInf]
export type MoodKey = [number, number, number, number]; // [frame, day, golden, twilight]

export type WorldRuntime = {
  id: WorldId;
  root: THREE.Group;
  groundY?: (x: number, z: number) => number;
  update?: (localFrame: number, totalPartFrames: number, specId: string) => void;
};
export type WorldHandle = WorldRuntime;

export type PartSpec = {
  id: string;
  totalFrames: number;
  initialWorld: WorldId;
  whips: WorldWhip[];
  camAt: (f: number) => CamState;
  dofAt: (f: number) => DofState;
  moodAt: (f: number) => MoodWeights;
  actorsAt: (f: number) => ActorFrame[];
  fxAt?: (f: number) => FxFrame[];
  /** Optional tone mapper (`"aces"` -> ACESFilmicToneMapping) and subtle organic film grain. */
  toneMapping?: "neutral" | "aces";
  grain?: number;
  /** Optional custom PBR key light direction / tight shadow radius override per frame */
  keyOverrideAt?: (f: number) => {
    keyPos?: V3;
    keyTarget?: V3;
    keyColor?: string;
    keyIntensity?: number;
    shadowRadius?: number;
    hemiIntensity?: number;
    envIntensity?: number;
    ambientLift?: [number, number, number];
  } | null;
};

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth01 = (v: number): number => {
  const u = clamp01(v);
  return u * u * (3 - 2 * u);
};
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const lerpV3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export const evalCamKeys = (keys: readonly CamKey[], f: number): CamState => {
  if (f <= keys[0][0]) {
    const [, p, l, fov = 40, roll = 0] = keys[0];
    return { pos: [...p], look: [...l], fov, roll };
  }
  const last = keys[keys.length - 1];
  if (f >= last[0]) {
    const [, p, l, fov = 40, roll = 0] = last;
    return { pos: [...p], look: [...l], fov, roll };
  }
  let idx = 0;
  for (let i = 0; i < keys.length - 1; i++) {
    if (f >= keys[i][0] && f <= keys[i + 1][0]) { idx = i; break; }
  }
  const k0 = keys[Math.max(0, idx - 1)];
  const k1 = keys[idx];
  const k2 = keys[idx + 1];
  const k3 = keys[Math.min(keys.length - 1, idx + 2)];
  const span = Math.max(1, k2[0] - k1[0]);
  const t = clamp01((f - k1[0]) / span);
  const t2 = t * t;
  const t3 = t2 * t;
  const cr = (v0: number, v1: number, v2: number, v3: number) =>
    0.5 * (2 * v1 + (-v0 + v2) * t + (2 * v0 - 5 * v1 + 4 * v2 - v3) * t2 + (-v0 + 3 * v1 - 3 * v2 + v3) * t3);
  return {
    pos: [cr(k0[1][0], k1[1][0], k2[1][0], k3[1][0]), cr(k0[1][1], k1[1][1], k2[1][1], k3[1][1]), cr(k0[1][2], k1[1][2], k2[1][2], k3[1][2])],
    look: [cr(k0[2][0], k1[2][0], k2[2][0], k3[2][0]), cr(k0[2][1], k1[2][1], k2[2][1], k3[2][1]), cr(k0[2][2], k1[2][2], k2[2][2], k3[2][2])],
    fov: lerp(k1[3] ?? 40, k2[3] ?? 40, smooth01(t)),
    roll: lerp(k1[4] ?? 0, k2[4] ?? 0, smooth01(t)),
  };
};

export const evalPathXZ = (keys: readonly PathKey[], f: number): { x: number; z: number; yaw: number; walking: boolean; crouch01: number } => {
  if (f <= keys[0][0]) {
    const k1 = keys[Math.min(1, keys.length - 1)];
    const yaw = Math.atan2(k1[1] - keys[0][1], k1[2] - keys[0][2]);
    return { x: keys[0][1], z: keys[0][2], yaw: Number.isFinite(yaw) ? yaw : 0, walking: false, crouch01: keys[0][3] ?? 0 };
  }
  const last = keys[keys.length - 1];
  if (f >= last[0]) {
    const prev = keys[Math.max(0, keys.length - 2)];
    const dx = last[1] - prev[1], dz = last[2] - prev[2];
    const yaw = Math.hypot(dx, dz) > 0.02 ? Math.atan2(dx, dz) : 0;
    return { x: last[1], z: last[2], yaw, walking: false, crouch01: last[3] ?? 0 };
  }
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (f >= a[0] && f <= b[0]) {
      const t = smooth01((f - a[0]) / Math.max(1, b[0] - a[0]));
      const dx = b[1] - a[1], dz = b[2] - a[2];
      const dist = Math.hypot(dx, dz);
      const yaw = dist > 0.03 ? Math.atan2(dx, dz) : 0;
      return {
        x: lerp(a[1], b[1], t),
        z: lerp(a[2], b[2], t),
        yaw,
        walking: dist > 0.08,
        crouch01: lerp(a[3] ?? 0, b[3] ?? 0, t),
      };
    }
  }
  return { x: last[1], z: last[2], yaw: 0, walking: false, crouch01: last[3] ?? 0 };
};

export const evalDofKeys = (keys: readonly DofKey[], f: number, fallbackLook: V3): DofState => {
  if (f <= keys[0][0]) return { focus: keys[0][1] ?? fallbackLook, cInf: keys[0][2] ?? 6 };
  const last = keys[keys.length - 1];
  if (f >= last[0]) return { focus: last[1] ?? fallbackLook, cInf: last[2] ?? 6 };
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (f >= a[0] && f <= b[0]) {
      const t = smooth01((f - a[0]) / Math.max(1, b[0] - a[0]));
      return {
        focus: lerpV3(a[1] ?? fallbackLook, b[1] ?? fallbackLook, t),
        cInf: lerp(a[2] ?? 6, b[2] ?? 6, t),
      };
    }
  }
  return { focus: fallbackLook, cInf: 6 };
};

export const evalMoodKeys = (keys: readonly MoodKey[], f: number): MoodWeights => {
  const norm = (d: number, g: number, tw: number): MoodWeights => {
    const s = Math.max(1e-4, d + g + tw);
    return { day: d / s, golden: g / s, twilight: tw / s };
  };
  if (f <= keys[0][0]) return norm(keys[0][1], keys[0][2], keys[0][3]);
  const last = keys[keys.length - 1];
  if (f >= last[0]) return norm(last[1], last[2], last[3]);
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (f >= a[0] && f <= b[0]) {
      const t = smooth01((f - a[0]) / Math.max(1, b[0] - a[0]));
      return norm(lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t));
    }
  }
  return { day: 1, golden: 0, twilight: 0 };
};

export const evalCam = (f: number, keys: readonly CamKey[]) => evalCamKeys(keys, f);
export const evalDof = (f: number, keys: readonly DofKey[]) => evalDofKeys(keys, f, [0, 1, 0]);
export const evalMood = (f: number, keys: readonly MoodKey[]) => evalMoodKeys(keys, f);
export const evalPath = (f: number, keys: readonly PathKey[]) => {
  const p = evalPathXZ(keys, f);
  return { x: p.x, z: p.z, crouch: p.crouch01, yaw: p.yaw, walking: p.walking };
};

/**
 * Velocity- & distance-coupled path evaluator (zero ice-skating, zero moonwalking, zero yaw=0 snap):
 * - Computes exact cumulative XZ arc distance traveled up to frame `f` (`phase = cumDist * 0.72` cycles).
 * - Sets `walking = true` ONLY when actual step speed > 0.0045 m/frame (~0.135 m/s).
 * - Preserves the last valid movement heading whenever the character pauses cleanly at a waypoint.
 */
export const evalIntentPath = (
  keys: readonly (readonly [number, number, number, number?])[],
  f: number,
  defaultYaw = 0,
): { x: number; z: number; yaw: number; walking: boolean; phase: number; speed: number; crouch01: number } => {
  const sampleAt = (fr: number): { x: number; z: number; yaw: number; segMove: boolean; crouch01: number } => {
    if (fr <= keys[0][0]) {
      let yaw = defaultYaw;
      for (let j = 0; j < keys.length - 1; j++) {
        const dx = keys[j + 1][1] - keys[j][1];
        const dz = keys[j + 1][2] - keys[j][2];
        if (Math.hypot(dx, dz) > 0.04) { yaw = Math.atan2(dx, dz); break; }
      }
      return { x: keys[0][1], z: keys[0][2], yaw, segMove: false, crouch01: keys[0][3] ?? 0 };
    }
    const last = keys[keys.length - 1];
    let lastValidYaw = defaultYaw;
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1];
      const dx = b[1] - a[1], dz = b[2] - a[2];
      const dist = Math.hypot(dx, dz);
      if (dist > 0.04) lastValidYaw = Math.atan2(dx, dz);
      if (fr >= a[0] && fr <= b[0]) {
        const t = smooth01((fr - a[0]) / Math.max(1, b[0] - a[0]));
        return {
          x: lerp(a[1], b[1], t),
          z: lerp(a[2], b[2], t),
          yaw: lastValidYaw,
          segMove: dist > 0.04,
          crouch01: lerp(a[3] ?? 0, b[3] ?? 0, t),
        };
      }
    }
    return { x: last[1], z: last[2], yaw: lastValidYaw, segMove: false, crouch01: last[3] ?? 0 };
  };

  let cumDist = 0;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    const segLen = Math.hypot(b[1] - a[1], b[2] - a[2]);
    if (f >= b[0]) {
      cumDist += segLen;
    } else if (f > a[0]) {
      const t = smooth01((f - a[0]) / Math.max(1, b[0] - a[0]));
      cumDist += segLen * t;
      break;
    } else {
      break;
    }
  }
  const cur = sampleAt(f);
  const prev = sampleAt(Math.max(keys[0][0], f - 1));
  const speed = f > keys[0][0] ? Math.hypot(cur.x - prev.x, cur.z - prev.z) : 0;
  return {
    x: cur.x,
    z: cur.z,
    yaw: cur.yaw,
    walking: cur.segMove && speed > 0.0045,
    phase: cumDist * 0.72,
    speed,
    crouch01: cur.crouch01,
  };
};

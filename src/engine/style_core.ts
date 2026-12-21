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
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type StyleMood = "day" | "golden" | "cataclysm" | "chamber" | "glade" | "inverted";
export type QualityTier = "high" | "medium" | "mobile_fast" | "software";
export type GraphicsQuality = "low" | "medium" | "high";

export interface GraphicsProfile {
  quality: GraphicsQuality;
  tier: QualityTier;
  directRender: boolean;
  pixelRatio: number;
  shadows: boolean;
  shadowMapSize: 512 | 1024;
  postScale: number;
  envIntensity: number;
  actorCanvasScale: number;
  actorSingleCanvas: boolean;
  actorMaxCache: number;
  actorMipmaps: boolean;
  actorAnisotropy: number;
  actorPhaseSteps: number;
  actorBreatheSteps: number;
  actorLightBuckets: number;
  actorEnableHeadTilt: boolean;
  npcUpdateHz: number;
  npcCullDist: number;
  lowPolyGeometry: boolean;
  textureScale: number;
}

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
  /** 0.0 = HDR offscreen post-pipeline (linear output); 1.0 = single-pass direct-to-screen (sRGB output) */
  uDirectOutput: { value: 0.0 },
  /** Global wind clock (seconds) for instanced stylized foliage sway */
  uWindTime: { value: 0.0 },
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

/**
 * Compute minimum elapsed ms between rendered frames so 90Hz/120Hz mobile displays
 * never runaway past the selected 30 FPS or 60 FPS cap and trigger GPU thermal throttling.
 */
export function resolveFrameIntervalMs(fpsCap: 30 | 60, isSoftwareGl: boolean): number {
  if (isSoftwareGl) return 0;
  return fpsCap === 30 ? 28 : 15.2;
}

/**
 * Deterministic deadline-based frame pacer for 60Hz/90Hz/120Hz displays.
 * Unlike a naive `rawDtMs < 15.2` check (which halves 60Hz -> 30 FPS whenever vsync jitter
 * produces a 13ms delta after a 20ms frame), advancing a fixed cadence deadline tolerates
 * normal ~4.5ms vsync jitter at 60Hz while cleanly skipping excess frames on 90Hz/120Hz panels.
 */
export class FramePacer {
  private nextDueMs = -1;
  private lastRenderMs = -1;

  reset(): void {
    this.nextDueMs = -1;
    this.lastRenderMs = -1;
  }

  shouldRender(
    nowMs: number,
    fpsCap: 30 | 60,
    isSoftwareGl: boolean,
  ): { render: boolean; dtMs: number } {
    if (this.lastRenderMs < 0) {
      this.lastRenderMs = nowMs;
      this.nextDueMs = nowMs + 1000 / fpsCap;
      return { render: true, dtMs: 1000 / fpsCap };
    }

    const dtMs = Math.max(0, nowMs - this.lastRenderMs);
    if (isSoftwareGl) {
      this.lastRenderMs = nowMs;
      this.nextDueMs = nowMs;
      return { render: true, dtMs };
    }

    const intervalMs = 1000 / fpsCap;
    const jitterGraceMs = fpsCap === 60 ? 4.5 : 5.0;

    if (nowMs + jitterGraceMs < this.nextDueMs) {
      return { render: false, dtMs: 0 };
    }

    // Advance deadline by fixed cadence step, resetting if browser paused or tab lagged badly
    let nextDue = this.nextDueMs + intervalMs;
    if (nextDue < nowMs - intervalMs * 0.5) {
      nextDue = nowMs + intervalMs;
    } else if (nextDue > nowMs + intervalMs + jitterGraceMs) {
      nextDue = nowMs + intervalMs;
    }
    this.nextDueMs = nextDue;
    this.lastRenderMs = nowMs;
    return { render: true, dtMs };
  }
}

export interface AtlasUvRect {
  slot: number;
  col: number;
  row: number;
  /** UV offset X [0..1] */
  u: number;
  /** UV offset Y [0..1] (WebGL bottom-left origin) */
  v: number;
  /** UV width [0..1] */
  w: number;
  /** UV height [0..1] */
  h: number;
}

/**
 * Pure LRU grid slot allocator for packing hand-drawn 2D character poses into a single
 * power-of-two WebGL Sprite Atlas texture (eliminates per-pose texture switching & VRAM churn).
 */
export class SpriteAtlasAllocator {
  readonly cols: number;
  readonly rows: number;
  readonly capacity: number;
  private readonly keyToSlot = new Map<string, number>();
  private readonly freeSlots: number[] = [];

  constructor(cols: number, rows: number) {
    this.cols = Math.max(1, Math.floor(cols));
    this.rows = Math.max(1, Math.floor(rows));
    this.capacity = this.cols * this.rows;
    for (let i = this.capacity - 1; i >= 0; i--) {
      this.freeSlots.push(i);
    }
  }

  get size(): number {
    return this.keyToSlot.size;
  }

  clear(): void {
    this.keyToSlot.clear();
    this.freeSlots.length = 0;
    for (let i = this.capacity - 1; i >= 0; i--) {
      this.freeSlots.push(i);
    }
  }

  getUvRect(slot: number): AtlasUvRect {
    const col = slot % this.cols;
    const row = Math.floor(slot / this.cols);
    const w = 1 / this.cols;
    const h = 1 / this.rows;
    // Canvas Y=0 is top, WebGL UV V=1 is top -> flip row into V offset
    const u = col * w;
    const v = 1 - (row + 1) * h;
    return { slot, col, row, u, v, w, h };
  }

  /**
   * Look up or allocate a slot for `key`. Returns `{ rect, hit }`:
   *  - `hit: true` -> pose is already baked in the GPU atlas (zero canvas draw / zero GPU upload!)
   *  - `hit: false` -> caller should draw the pose into `(rect.col, rect.row)` once
   */
  acquire(key: string): { rect: AtlasUvRect; hit: boolean } {
    const existing = this.keyToSlot.get(key);
    if (existing !== undefined) {
      // Refresh LRU recency
      this.keyToSlot.delete(key);
      this.keyToSlot.set(key, existing);
      return { rect: this.getUvRect(existing), hit: true };
    }

    let slot: number;
    if (this.freeSlots.length > 0) {
      slot = this.freeSlots.pop()!;
    } else {
      const oldestKey = this.keyToSlot.keys().next().value as string;
      slot = this.keyToSlot.get(oldestKey)!;
      this.keyToSlot.delete(oldestKey);
    }
    this.keyToSlot.set(key, slot);
    return { rect: this.getUvRect(slot), hit: false };
  }
}

/**
 * Adapt the internal resolution during active play. The frame pacer caps
 * healthy devices at the target, so sustained on-budget frames must count
 * toward recovery too. A longer recovery window limits oscillation.
 */
export class ThermalResolutionGovernor {
  private targetFps: 30 | 60;
  private readonly minScale: number;
  private readonly maxScale: number;
  private scale = 1.0;
  private emaMs: number;
  private overBudgetSec = 0;
  private underBudgetSec = 0;

  constructor(opts: { targetFps: 30 | 60; minScale?: number; maxScale?: number }) {
    this.targetFps = opts.targetFps;
    this.minScale = opts.minScale ?? 0.65;
    this.maxScale = opts.maxScale ?? 1.0;
    this.emaMs = 1000 / opts.targetFps;
  }

  getScale(): number {
    return this.scale;
  }

  reset(targetFps?: 30 | 60): void {
    if (targetFps) this.targetFps = targetFps;
    this.scale = this.maxScale;
    this.emaMs = 1000 / this.targetFps;
    this.overBudgetSec = 0;
    this.underBudgetSec = 0;
  }

  setTargetFps(targetFps: 30 | 60): void {
    if (this.targetFps === targetFps) return;
    this.targetFps = targetFps;
    this.emaMs = 1000 / targetFps;
    this.overBudgetSec = 0;
    this.underBudgetSec = 0;
  }

  sampleFrame(rawDtMs: number): number | null {
    // Ignore tab-resume pauses or bogus zero-ms timestamps
    if (!Number.isFinite(rawDtMs) || rawDtMs <= 0 || rawDtMs > 250) return null;
    this.emaMs = this.emaMs * 0.9 + rawDtMs * 0.1;
    const targetMs = 1000 / this.targetFps;
    const dtSec = rawDtMs / 1000;

    if (this.emaMs > targetMs * 1.25) {
      this.overBudgetSec += dtSec;
      this.underBudgetSec = 0;
      if (this.overBudgetSec >= 2.0) {
        this.overBudgetSec = 0;
        const next = Math.max(this.minScale, Number((this.scale - 0.12).toFixed(2)));
        if (next !== this.scale) {
          this.scale = next;
          this.emaMs = targetMs;
          return this.scale;
        }
      }
    } else if (this.emaMs <= targetMs * 1.05 && this.scale < this.maxScale) {
      this.underBudgetSec += dtSec;
      this.overBudgetSec = 0;
      if (this.underBudgetSec >= 6.0) {
        this.underBudgetSec = 0;
        const next = Math.min(this.maxScale, Number((this.scale + 0.08).toFixed(2)));
        if (next !== this.scale) {
          this.scale = next;
          this.emaMs = targetMs;
          return this.scale;
        }
      }
    } else {
      this.overBudgetSec = Math.max(0, this.overBudgetSec - dtSec * 0.5);
      this.underBudgetSec = Math.max(0, this.underBudgetSec - dtSec * 0.5);
    }
    return null;
  }
}

// Use actual screen dimensions. A fixed DPR cap undersamples dense Android
// displays and can also waste fill rate on tablets and ultra-wide windows.
function phonePixelRatio(target: 720 | 1080, dpr: number, width: number, height: number) {
  const shortSide = Math.max(1, Math.min(width, height));
  const pixelBudget = target === 720 ? 1_200_000 : 2_700_000;
  return Math.min(dpr, Math.max(1, target / shortSide),
    Math.sqrt(pixelBudget / Math.max(1, width * height)));
}

/**
 * Resolve complete GPU, resolution, shadow, post-processing, and character VRAM budgets
 * from the user's chosen GraphicsQuality ("low" | "medium" | "high") and device profile.
 * The phone default uses a single render pass. Full HD keeps the optional
 * ink and bloom passes. Low remains available for battery saving.
 */
export function resolveGraphicsProfile(opts: {
  quality: GraphicsQuality;
  isMobile: boolean;
  isSoftwareGl: boolean;
  devicePixelRatio?: number;
  viewportWidth?: number;
  viewportHeight?: number;
}): GraphicsProfile {
  const dpr = Math.max(1, opts.devicePixelRatio ?? 1);
  const width = opts.viewportWidth ?? 800;
  const height = opts.viewportHeight ?? 360;

  if (opts.isSoftwareGl) {
    return {
      quality: opts.quality,
      tier: "software",
      directRender: true,
      pixelRatio: 1,
      shadows: false,
      shadowMapSize: 512,
      postScale: 1,
      envIntensity: 0.28,
      actorCanvasScale: 0.5,
      actorSingleCanvas: true,
      actorMaxCache: 1,
      actorMipmaps: false,
      actorAnisotropy: 1,
      actorPhaseSteps: 10,
      actorBreatheSteps: 1,
      actorLightBuckets: 1,
      actorEnableHeadTilt: false,
      npcUpdateHz: 8,
      npcCullDist: 26,
      lowPolyGeometry: true,
      textureScale: 0.5,
    };
  }

  if (opts.quality === "low") {
    // Cool Mobile Thermal-Safe preset: single-pass direct render, zero MSAA / zero shadow pass,
    // compact pre-warmed pose pool at 0.48x (~0.5MB per pose, 0 mid-chase uploads, cool GPU!)
    const lowDpr = opts.isMobile ? (dpr >= 2.5 ? 0.78 : Math.min(dpr, 0.88)) : Math.min(dpr, 1.0);
    return {
      quality: "low",
      tier: "mobile_fast",
      directRender: true,
      pixelRatio: lowDpr,
      shadows: false,
      shadowMapSize: 512,
      postScale: 1,
      envIntensity: 0.24,
      actorCanvasScale: 0.48,
      actorSingleCanvas: false,
      actorMaxCache: 20,
      actorMipmaps: false,
      actorAnisotropy: 1,
      actorPhaseSteps: 8,
      actorBreatheSteps: 1,
      actorLightBuckets: 1,
      actorEnableHeadTilt: false,
      npcUpdateHz: 5,
      npcCullDist: 22,
      lowPolyGeometry: opts.isMobile,
      textureScale: opts.isMobile ? 0.5 : 1,
    };
  }

  if (opts.quality === "medium") {
    // HD on phones, with no extra scene or shadow pass.
    return {
      quality: "medium",
      tier: "mobile_fast",
      directRender: true,
      pixelRatio: opts.isMobile ? phonePixelRatio(720, dpr, width, height) : Math.min(dpr, 1.25),
      shadows: !opts.isMobile,
      shadowMapSize: 512,
      postScale: 1,
      envIntensity: 0.28,
      actorCanvasScale: opts.isMobile ? 0.64 : 0.56,
      actorSingleCanvas: false,
      actorMaxCache: 22,
      actorMipmaps: false,
      actorAnisotropy: 2,
      actorPhaseSteps: 10,
      actorBreatheSteps: 1,
      actorLightBuckets: 1,
      actorEnableHeadTilt: false,
      npcUpdateHz: 8,
      npcCullDist: 32,
      lowPolyGeometry: opts.isMobile,
      textureScale: 1,
    };
  }

  return {
    quality: "high",
    tier: "high",
    directRender: false,
    pixelRatio: opts.isMobile ? phonePixelRatio(1080, dpr, width, height) : Math.min(dpr, 1.35),
    shadows: true,
    shadowMapSize: 1024,
    postScale: 1.0,
    envIntensity: 0.34,
    actorCanvasScale: 0.72,
    actorSingleCanvas: false,
    actorMaxCache: 28,
    actorMipmaps: false,
    actorAnisotropy: opts.isMobile ? 4 : 2,
    actorPhaseSteps: 16,
    actorBreatheSteps: 2,
    actorLightBuckets: 6,
    actorEnableHeadTilt: true,
    npcUpdateHz: 15,
    npcCullDist: 48,
    lowPolyGeometry: false,
    textureScale: 1,
  };
}

/**
 * Pure O(N) Ray-AABB slab intersection for third-person camera collision against solid BoxColliders.
 * Replaces expensive recursive Three.js triangle raycasting (~10ms/frame) with ~0.002ms pure math!
 */
export function raycastCameraColliders(
  origin: { x: number; y: number; z: number },
  dir: { x: number; y: number; z: number },
  maxDist: number,
  colliders: ReadonlyArray<{
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
    kind?: string;
    active?: boolean;
  }>,
): number | null {
  let closest = maxDist;
  let hit = false;
  const invX = Math.abs(dir.x) > 1e-7 ? 1 / dir.x : Infinity;
  const invY = Math.abs(dir.y) > 1e-7 ? 1 / dir.y : Infinity;
  const invZ = Math.abs(dir.z) > 1e-7 ? 1 / dir.z : Infinity;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.active === false) continue;
    // Skip low climbable crates so camera stays smooth around props
    if (c.kind === "crate") continue;

    let tmin = 0;
    let tmax = closest;

    if (Number.isFinite(invX)) {
      const tx1 = (c.minX - origin.x) * invX;
      const tx2 = (c.maxX - origin.x) * invX;
      tmin = Math.max(tmin, Math.min(tx1, tx2));
      tmax = Math.min(tmax, Math.max(tx1, tx2));
    } else if (origin.x < c.minX || origin.x > c.maxX) {
      continue;
    }

    if (Number.isFinite(invY)) {
      const ty1 = (c.minY - origin.y) * invY;
      const ty2 = (c.maxY - origin.y) * invY;
      tmin = Math.max(tmin, Math.min(ty1, ty2));
      tmax = Math.min(tmax, Math.max(ty1, ty2));
    } else if (origin.y < c.minY || origin.y > c.maxY) {
      continue;
    }

    if (Number.isFinite(invZ)) {
      const tz1 = (c.minZ - origin.z) * invZ;
      const tz2 = (c.maxZ - origin.z) * invZ;
      tmin = Math.max(tmin, Math.min(tz1, tz2));
      tmax = Math.min(tmax, Math.max(tz1, tz2));
    } else if (origin.z < c.minZ || origin.z > c.maxZ) {
      continue;
    }

    if (tmax >= tmin && tmin > 0 && tmin < closest) {
      closest = tmin;
      hit = true;
    }
  }
  return hit ? closest : null;
}

/**
 * Merge static meshes inside `root` grouped by material + shadow/noInk flags into batched meshes.
 * Collapses 500+ individual building/tree/prop draw calls down to ~20-30 draw calls for locked 60 FPS!
 */
export function mergeStaticMeshesByMaterial(
  root: THREE.Object3D,
  skipSubtrees: Iterable<THREE.Object3D> = [],
): number {
  const skipSet = new Set<THREE.Object3D>(skipSubtrees);
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();

  type Bucket = {
    mat: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    noInk: boolean;
    meshes: THREE.Mesh[];
  };

  const buckets = new Map<string, Bucket>();
  const matIds = new Map<THREE.Material, number>();
  let nextMatId = 1;

  const walk = (obj: THREE.Object3D) => {
    if (skipSet.has(obj)) return;
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      if (
        !(mesh as THREE.InstancedMesh).isInstancedMesh &&
        !(mesh as THREE.SkinnedMesh).isSkinnedMesh &&
        mesh.geometry &&
        !Array.isArray(mesh.material) &&
        mesh.material &&
        mesh.geometry.attributes.position
      ) {
        let mid = matIds.get(mesh.material);
        if (!mid) {
          mid = nextMatId++;
          matIds.set(mesh.material, mid);
        }
        const noInk = mesh.userData?.noInk === true;
        const key = `${mid}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|${noInk ? 1 : 0}`;
        let b = buckets.get(key);
        if (!b) {
          b = {
            mat: mesh.material,
            castShadow: mesh.castShadow,
            receiveShadow: mesh.receiveShadow,
            noInk,
            meshes: [],
          };
          buckets.set(key, b);
        }
        b.meshes.push(mesh);
      }
    }
    for (let i = 0; i < obj.children.length; i++) {
      walk(obj.children[i]);
    }
  };
  walk(root);

  const relMat = new THREE.Matrix4();
  let mergedCount = 0;

  for (const b of buckets.values()) {
    if (b.meshes.length < 2) continue;

    const allHaveUv = b.meshes.every((m) => Boolean(m.geometry.attributes.uv));
    const allHaveColor = b.meshes.every((m) => Boolean(m.geometry.attributes.color));
    const prepared: THREE.BufferGeometry[] = [];

    for (const mesh of b.meshes) {
      const src = mesh.geometry;
      const g = src.index ? src.toNonIndexed() : src.clone();
      if (!g.attributes.normal) g.computeVertexNormals();
      relMat.multiplyMatrices(invRoot, mesh.matrixWorld);
      g.applyMatrix4(relMat);

      // Keep only consistent vertex attributes across all geometries in the bucket
      for (const attrName of Object.keys(g.attributes)) {
        if (attrName === "position" || attrName === "normal") continue;
        if (attrName === "uv" && allHaveUv) continue;
        if (attrName === "color" && allHaveColor) continue;
        g.deleteAttribute(attrName);
      }
      g.clearGroups();
      prepared.push(g);
    }

    const mergedGeo = mergeGeometries(prepared, false);
    for (const pg of prepared) pg.dispose();
    if (!mergedGeo) continue;

    for (const mesh of b.meshes) {
      mesh.parent?.remove(mesh);
      mesh.geometry.dispose();
    }

    const batched = new THREE.Mesh(mergedGeo, b.mat);
    batched.castShadow = b.castShadow;
    batched.receiveShadow = b.receiveShadow;
    if (b.noInk) markNoInk(batched);
    root.add(batched);
    mergedCount += b.meshes.length;
  }

  return mergedCount;
}

/** Safely dispose all geometries, materials, and non-shared textures inside an Object3D subtree. */
export function disposeObject3D(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === "function") {
      geometries.add(mesh.geometry);
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        for (const m of mesh.material) materials.add(m);
      } else {
        materials.add(mesh.material);
      }
    }
  });
  for (const g of geometries) g.dispose();
  for (const m of materials) {
    const std = m as THREE.MeshStandardMaterial;
    if (std.map && !std.map.userData?.shared) std.map.dispose();
    if (std.bumpMap && !std.bumpMap.userData?.shared) std.bumpMap.dispose();
    if (std.roughnessMap && !std.roughnessMap.userData?.shared) std.roughnessMap.dispose();
    if (std.normalMap && !std.normalMap.userData?.shared) std.normalMap.dispose();
    if (std.alphaMap && !std.alphaMap.userData?.shared) std.alphaMap.dispose();
    if (std.emissiveMap && !std.emissiveMap.userData?.shared) std.emissiveMap.dispose();
    m.dispose();
  }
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
 * Inject stylized two-tone cel shading + colored shadows + sky rim into a MeshStandardMaterial or MeshLambertMaterial.
 * Preserves shadow maps, point lights, emissive HDR (for selective bloom), and Three.js fog.
 * Matte stylized world surfaces use MeshLambertMaterial to skip expensive GGX & PMREM CubeUV IBL on mobile GPUs.
 */
export function applyStylizedToon<T extends THREE.MeshStandardMaterial | THREE.MeshLambertMaterial>(
  mat: T,
  opts: { shadeFloor?: number; rimBoost?: number; metalBand?: boolean } = {},
): T {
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
        vec3 sunDir = uStyleSunDir;
        vec3 viewDirW = normalize(cameraPosition - vStyleWorldPos);

        float ndl = dot(wn, sunDir);
        float celBand = smoothstep(-0.06, 0.20, ndl);
        float pbrLuma = dot(outgoingLight - totalEmissiveRadiance, vec3(0.299, 0.587, 0.114));
        float shadowCue = smoothstep(0.05, 0.30, pbrLuma);
        float sunTerm = clamp(celBand * (0.38 + 0.62 * shadowCue), 0.0, 1.0);

        vec3 albedo = diffuseColor.rgb;
        vec3 shadeTint = max(uStyleShadeCol * 0.76, vec3(${shadeFloor.toFixed(2)} * 0.32));
        vec3 stylizedLit = albedo * mix(shadeTint, uStyleLitCol * 1.04, sunTerm);
        // Subtle sky-hemisphere lift preserves crisp storybook separation even when IBL is disabled on mobile
        stylizedLit += albedo * uStyleLitCol * (0.09 * (0.5 + 0.5 * wn.y));

        float ndv = 1.0 - max(dot(wn, viewDirW), 0.0);
        float fresnel = ndv * ndv * ndv;
        float upMask = smoothstep(-0.2, 0.7, wn.y);
        stylizedLit += uStyleRimCol * fresnel * (0.35 + 0.65 * upMask) * uStyleRimStrength * ${rimBoost.toFixed(2)};
        ${metalChunk}

        vec3 pbrNoEmissive = max(outgoingLight - totalEmissiveRadiance, vec3(0.0));
        vec3 localLift = max(pbrNoEmissive - albedo * 0.95, vec3(0.0)) * 0.42;
        outgoingLight = mix(pbrNoEmissive, stylizedLit, 0.84) + localLift + totalEmissiveRadiance;
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => `stylized_toon_${mat.type}_${shadeFloor}_${rimBoost}_${metalBand ? 1 : 0}`;
  return mat;
}

/**
 * Interactive 2D-in-3D MindDoodlers Character Renderer V2 (`src/game/character.ts`).
 * Reference-grade upgrade:
 *  - Custom `cardShade` GLSL shader preserving bright white/skin heads (V >= 0.92) and crisp #241726 ink lines
 *  - Curved-normal directional scene shading + subtle rim light + dramatic practical light-pool split (flower/core)
 *  - Tagged NOINK so 3D World InkPass never boxes or double-outlines characters
 *  - Exact 4-frame half-lid blink envelope (0.5 -> 1 -> 1 -> 0.5) & live 2D sun-angle crescent shading
 *  - Planted bouncy walk bob + sun-offset soft multiply ground contact shadow
 */
import * as THREE from "three";
import { Pen, bodyBack, bodyFront, bodySide, type BodyMode, type Outfit } from "../engine/toon";
import { LEAD_MINDDOODLER, SU } from "../engine/pbr_actors";
import { makeCanvasTex } from "../engine/pbr_kit";
import {
  STYLE_UNIFORMS,
  SpriteAtlasAllocator,
  computeSunDir2D,
  markNoInk,
  sampleBlinkLid,
  type GraphicsProfile,
} from "../engine/style_core";
import type { GravityDir } from "./types";

interface ActorPerfState {
  canvasScale: number;
  singleCanvas: boolean;
  maxCache: number;
  mipmaps: boolean;
  anisotropy: number;
  phaseSteps: number;
  breatheSteps: number;
  lightBuckets: number;
  enableHeadTilt: boolean;
  npcUpdateHz: number;
  npcCullDist: number;
  shadows: boolean;
}

const actorPerf: ActorPerfState = {
  canvasScale: 0.62,
  singleCanvas: false,
  maxCache: 18,
  mipmaps: false,
  anisotropy: 2,
  phaseSteps: 10,
  breatheSteps: 1,
  lightBuckets: 1,
  enableHeadTilt: false,
  npcUpdateHz: 10,
  npcCullDist: 28,
  shadows: false,
};

const liveActors = new Set<GameDoodleActor>();

/** Update global character VRAM & redraw settings live whenever Graphics Quality changes. */
export function applyGraphicsProfileToActors(profile: GraphicsProfile): void {
  const needsReset =
    actorPerf.canvasScale !== profile.actorCanvasScale ||
    actorPerf.singleCanvas !== profile.actorSingleCanvas ||
    actorPerf.mipmaps !== profile.actorMipmaps ||
    actorPerf.anisotropy !== profile.actorAnisotropy;
  actorPerf.canvasScale = profile.actorCanvasScale;
  actorPerf.singleCanvas = profile.actorSingleCanvas;
  actorPerf.maxCache = profile.actorMaxCache;
  actorPerf.mipmaps = profile.actorMipmaps;
  actorPerf.anisotropy = profile.actorAnisotropy;
  actorPerf.phaseSteps = profile.actorPhaseSteps;
  actorPerf.breatheSteps = profile.actorBreatheSteps;
  actorPerf.lightBuckets = profile.actorLightBuckets;
  actorPerf.enableHeadTilt = profile.actorEnableHeadTilt;
  actorPerf.npcUpdateHz = profile.npcUpdateHz;
  actorPerf.npcCullDist = profile.npcCullDist;
  actorPerf.shadows = profile.shadows;
  for (const actor of liveActors) {
    actor.applyPerfUpdate(needsReset);
  }
}

export function getActorNpcBudget(): { updateIntervalSec: number; cullDist: number } {
  return {
    updateIntervalSec: 1 / Math.max(4, actorPerf.npcUpdateHz),
    cullDist: actorPerf.npcCullDist,
  };
}

export const HERO_OUTFIT: Outfit = {
  ...LEAD_MINDDOODLER,
  skin: "#fef9f6",
  jacket: "#0ca4aa",
  sleeves: "#0d9096",
  hair: "#7a4924",
  pants: "#3c4962",
  boots: "#42302a",
};

export const SHADOW_OUTFIT: Outfit = {
  jacket: "#2e284a", // L* >= 20 plum-indigo (never crushed black)
  sleeves: "#3d3560",
  pants: "#27233f",
  boots: "#241e36",
  hat: "hair",
  hair: "#211d36",
  skin: "#e3ddf5",
  glasses: false,
  scarf: "#5ce1ff",
  build: "adult",
};

export const THIEF_OUTFIT: Outfit = {
  jacket: "#363147", // sleek charcoal-violet tunic (L* >= 22)
  sleeves: "#49415e",
  pants: "#292638",
  boots: "#382824",
  hat: "goggles", // distinctive masked bandit goggles silhouette!
  cap: "#2d2840",
  hair: "#241c2e",
  skin: "#f7ece4",
  scarf: "#e11d48", // vibrant crimson thief scarf so he stands out clearly in chase!
  belt: "#543828",
  beltBuckle: "#fbbf24",
  glasses: false,
  build: "adult",
};

type AngleView = "front" | "side" | "back";
type TexEntry = {
  cv: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  pen: Pen;
  tex: THREE.CanvasTexture;
  w: number;
  h: number;
};

interface AtlasBuffer {
  cv: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  pen: Pen;
  tex: THREE.CanvasTexture;
  allocator: SpriteAtlasAllocator;
  cellW: number;
  cellH: number;
  drawK: number;
  scaleK: number;
}

const CARD_W = 600 * SU;
const CARD_H = 1000 * SU;

// Curved-normal billboard (10x1 subdivided cylinder arc) so scene directional light & practical pools sculpt the 2D card
const GAME_BODY_GEO = (() => {
  const g = new THREE.PlaneGeometry(CARD_W, CARD_H, 10, 1);
  g.translate(0, (975 - 500) * SU, 0);
  const pos = g.attributes.position;
  const nrm = g.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const nxFrac = pos.getX(i) / (CARD_W * 0.5);
    const ang = nxFrac * 0.85;
    nrm.setXYZ(i, Math.sin(ang), 0.1, Math.cos(ang));
  }
  nrm.needsUpdate = true;
  return g;
})();

const BLANK_TEX = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 2;
  return new THREE.CanvasTexture(c);
})();

let sharedBlobTex: THREE.CanvasTexture | null = null;
function getSharedBlobTex(): THREE.CanvasTexture {
  if (!sharedBlobTex) {
    sharedBlobTex = makeCanvasTex(96, 96, (g) => {
      g.clearRect(0, 0, 96, 96);
      const gr = g.createRadialGradient(48, 48, 4, 48, 48, 44);
      gr.addColorStop(0, "rgba(24, 18, 42, 0.58)");
      gr.addColorStop(0.55, "rgba(24, 18, 42, 0.24)");
      gr.addColorStop(1, "rgba(24, 18, 42, 0.0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 96, 96);
    });
    sharedBlobTex.generateMipmaps = false;
    sharedBlobTex.minFilter = THREE.LinearFilter;
    sharedBlobTex.userData.shared = true;
  }
  return sharedBlobTex;
}

const SHARED_BLOB_GEO = new THREE.PlaneGeometry(1.02, 0.68);
const SHARED_SHADOW_CAPSULE_GEO = new THREE.CapsuleGeometry(0.17, 0.88, 3, 6);
const SHARED_SHADOW_CAPSULE_MAT = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

const CARD_SHADE_VERT = `
uniform vec4 uUvRect;
varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying float vFogDepth;

void main() {
  vUv = uv * uUvRect.zw + uUvRect.xy;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vec4 mv = viewMatrix * wp;
  vFogDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const CARD_SHADE_FRAG = `
precision highp float;
varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying float vFogDepth;

uniform sampler2D uMap;
uniform vec3 uSunDir;
uniform vec3 uCharLitCol;
uniform vec3 uCharShadeCol;
uniform vec3 uCharRimCol;
uniform float uCharRimStrength;
uniform vec3 uAccentPos;
uniform vec3 uAccentCol;
uniform float uAccentIntensity;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uDirectOutput;

void main() {
  vec4 tex = texture2D(uMap, vUv);
  if (tex.a < 0.12) discard;

  // Convert sRGB canvas art to linear space for HDR pipeline
  vec3 albedo = pow(max(tex.rgb, vec3(0.0)), vec3(2.2));
  float lum = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
  // Protect crisp dark-plum ink lines from being washed out by shading or rim
  float inkProtect = smoothstep(0.025, 0.09, lum);

  vec3 wn = normalize(vWorldNormal);
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  if (!gl_FrontFacing) wn = -wn;

  // Smooth directional scene ramp across curved billboard normal
  float ndl = dot(wn, normalize(uSunDir));
  float litMask = smoothstep(-0.35, 0.45, ndl);
  vec3 sceneTint = mix(uCharShadeCol, uCharLitCol, litMask);

  // Subtle top/edge rim light matching reference character integration
  float fresnel = pow(1.0 - max(dot(wn, viewDir), 0.0), 2.4);
  vec3 rim = uCharRimCol * fresnel * uCharRimStrength * inkProtect;

  // Dramatic practical point-light split (Glowing Flower / Ancient Machine Core)
  vec3 accentLift = vec3(0.0);
  if (uAccentIntensity > 0.01) {
    vec3 toLight = uAccentPos - vWorldPos;
    float d = length(toLight);
    vec3 lDir = toLight / max(d, 0.001);
    float att = 1.0 / (1.0 + d * d * 0.14);
    float splitNdl = smoothstep(-0.15, 0.42, dot(wn, lDir));
    accentLift = uAccentCol * (0.25 + 0.85 * splitNdl) * att * uAccentIntensity * inkProtect;
  }

  // Keep heads bright & readable (clamp max below bloom threshold 1.02 so white faces never wash out!)
  vec3 col = albedo * mix(vec3(1.0), sceneTint, inkProtect) + rim + accentLift * albedo;
  col = min(col, vec3(0.98));

  // Subtle aerial perspective fog blend (kept lighter on characters so hero pops crisply)
  float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth) * 0.65;
  col = mix(col, pow(max(uFogColor, vec3(0.0)), vec3(2.2)), clamp(fogFactor, 0.0, 0.65));

  // When rendering directly to screen (Mobile Fast / Software WebGL), convert linear -> sRGB here
  if (uDirectOutput > 0.5) {
    col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
  }

  gl_FragColor = vec4(col, tex.a);
}
`;

function makeCardShadeMat(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: CARD_SHADE_VERT,
    fragmentShader: CARD_SHADE_FRAG,
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: BLANK_TEX },
      uUvRect: { value: new THREE.Vector4(0, 0, 1, 1) },
      uSunDir: STYLE_UNIFORMS.uSunDir,
      uCharLitCol: STYLE_UNIFORMS.uCharLitCol,
      uCharShadeCol: STYLE_UNIFORMS.uCharShadeCol,
      uCharRimCol: STYLE_UNIFORMS.uCharRimCol,
      uCharRimStrength: STYLE_UNIFORMS.uCharRimStrength,
      uAccentPos: STYLE_UNIFORMS.uCharAccentPos,
      uAccentCol: STYLE_UNIFORMS.uCharAccentCol,
      uAccentIntensity: STYLE_UNIFORMS.uCharAccentIntensity,
      uFogColor: { value: new THREE.Color("#cce6f7") },
      uFogNear: { value: 26 },
      uFogFar: { value: 170 },
      uDirectOutput: STYLE_UNIFORMS.uDirectOutput,
    },
  });
}

export class GameDoodleActor {
  readonly group = new THREE.Group();
  private pivot = new THREE.Group();
  private mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private shadowCapsule: THREE.Mesh;
  private blob: THREE.Mesh;
  private atlas: AtlasBuffer | null = null;
  /** Persistent single-canvas texture used for distant NPCs & software-WebGL (<0.5MB VRAM total!) */
  private reusableEntry: (TexEntry & { scaleK: number }) | null = null;
  private lastKey = "";
  private lastView: AngleView = "front";
  private outfit: Outfit;
  private seed: number;
  private scale: number;
  private isNpc: boolean;

  constructor(outfit: Outfit = HERO_OUTFIT, opts: { scale?: number; seed?: number; isNpc?: boolean } = {}) {
    this.outfit = outfit;
    this.scale = opts.scale ?? 1.0;
    this.seed = opts.seed ?? 7;
    this.isNpc = opts.isNpc ?? false;

    this.mat = makeCardShadeMat();

    this.mesh = new THREE.Mesh(GAME_BODY_GEO, this.mat);
    this.mesh.renderOrder = 2;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.frustumCulled = false;

    this.shadowCapsule = new THREE.Mesh(SHARED_SHADOW_CAPSULE_GEO, SHARED_SHADOW_CAPSULE_MAT);
    this.shadowCapsule.castShadow = actorPerf.shadows;
    this.shadowCapsule.receiveShadow = false;
    this.shadowCapsule.visible = actorPerf.shadows;
    this.shadowCapsule.position.y = 0.78 * this.scale;
    this.shadowCapsule.scale.setScalar(this.scale);

    this.blob = new THREE.Mesh(
      SHARED_BLOB_GEO,
      new THREE.MeshBasicMaterial({
        map: getSharedBlobTex(),
        transparent: true,
        depthWrite: false,
        opacity: 0.82,
        side: THREE.DoubleSide,
      }),
    );
    this.blob.rotation.x = -Math.PI / 2;
    this.blob.scale.set(this.scale, this.scale, 1);
    this.blob.position.y = 0.018;
    this.blob.renderOrder = 0;

    this.pivot.add(this.mesh, this.shadowCapsule, this.blob);
    this.group.add(this.pivot);
    // CRITICAL: Tag entire character group NOINK so the 3D World InkPass never boxes or double-outlines them!
    markNoInk(this.group);
    liveActors.add(this);
  }

  /** Called automatically when Graphics Quality changes to free old VRAM immediately. */
  applyPerfUpdate(clearTextures: boolean): void {
    this.shadowCapsule.castShadow = actorPerf.shadows;
    this.shadowCapsule.visible = actorPerf.shadows;
    if (clearTextures) {
      this.clearTextureCaches();
    }
  }

  private clearTextureCaches(): void {
    if (this.atlas) {
      this.atlas.tex.dispose();
      this.atlas = null;
    }
    if (this.reusableEntry) {
      this.reusableEntry.tex.dispose();
      this.reusableEntry = null;
    }
    this.lastKey = "";
    this.mat.uniforms.uMap.value = BLANK_TEX;
    (this.mat.uniforms.uUvRect.value as THREE.Vector4).set(0, 0, 1, 1);
  }

  /** Create and pre-bake the single crisp GPU Sprite Atlas for Hero / Thief (0 mid-chase uploads!). */
  private ensureAtlas(k: number): AtlasBuffer {
    if (this.atlas && this.atlas.scaleK === k) return this.atlas;
    if (this.atlas) {
      this.atlas.tex.dispose();
      this.atlas = null;
    }

    const cols = actorPerf.maxCache >= 24 ? 6 : 5;
    const rows = actorPerf.maxCache >= 24 ? 4 : 3;
    const maxDim = actorPerf.maxCache >= 24 ? 2560 : 2048;
    const maxCellW = Math.floor(maxDim / cols);
    const maxCellH = Math.floor(maxDim / rows);
    const drawK = Math.min(k, maxCellW / 600, maxCellH / 1000);
    const cellW = Math.max(64, Math.floor(600 * drawK));
    const cellH = Math.max(100, Math.floor(1000 * drawK));

    const cv = document.createElement("canvas");
    cv.width = cols * cellW;
    cv.height = rows * cellH;
    const ctx = cv.getContext("2d")!;
    const pen = new Pen(ctx);
    const allocator = new SpriteAtlasAllocator(cols, rows);

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = actorPerf.anisotropy;

    const buf: AtlasBuffer = { cv, ctx, pen, tex, allocator, cellW, cellH, drawK, scaleK: k };
    this.atlas = buf;

    // Pre-bake core back-view chase/walk cycle + stand + jump poses ONCE so gameplay runs with 0 canvas redraws!
    const isHero = this.outfit.skin === "#fef9f6" || this.outfit.skin === "#fcfaf7";
    const steps = Math.max(1, actorPerf.phaseSteps);
    const bakeBack = (poseKey: string, mode: BodyMode, snapPhase: number, snapSq = 0) => {
      const { rect, hit } = buf.allocator.acquire(poseKey);
      if (hit) return;
      this.drawIntoAtlasCell(buf, rect.col, rect.row, (p) => {
        bodyBack(p, this.outfit, {
          phase: snapPhase,
          mode,
          tilt: 0,
          headTilt: 0,
          squash: snapSq,
          breathe: 0,
          light: -0.85,
          seed: this.seed,
          whiteBackHead: isHero,
        });
      });
    };

    const prewarmSteps = Math.min(steps, buf.allocator.capacity - 3);
    for (let i = 0; i < prewarmSteps; i++) {
      // Matches key format: `${vTag}|${face}|${mode}|${expr}|${qLid}|${qPhase}|${qSq}|${qTilt}|${qHeadTilt}|${qBreathe}|${lightBucket}`
      bakeBack(`B|1|walk|neutral|0|${i}|0|0|0|0|0`, "walk", i / steps, 0);
    }
    bakeBack("B|1|stand|neutral|0|0|0|0|0|0|0", "stand", 0, 0);
    bakeBack("B|1|shock|shock|0|0|0|0|0|0|0", "shock", 0, 0);
    tex.needsUpdate = true;

    return buf;
  }

  private drawIntoAtlasCell(buf: AtlasBuffer, col: number, row: number, drawFn: (pen: Pen) => void): void {
    const ox = col * buf.cellW;
    const oy = row * buf.cellH;
    const ctx = buf.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(ox, oy, buf.cellW, buf.cellH);
    ctx.beginPath();
    ctx.rect(ox, oy, buf.cellW, buf.cellH);
    ctx.clip();
    ctx.setTransform(buf.drawK, 0, 0, buf.drawK, ox, oy);
    drawFn(buf.pen);
    ctx.restore();
  }

  private pickView(yaw: number, pos: THREE.Vector3, camPos: THREE.Vector3): { view: AngleView; face: -1 | 0 | 1 } {
    const vx = camPos.x - pos.x;
    const vz = camPos.z - pos.z;
    const d = Math.hypot(vx, vz) || 1;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const dotF = (fx * vx + fz * vz) / d;
    const dotR = (fz * vx - fx * vz) / d;

    let view: AngleView = dotF < -0.45 ? "back" : Math.abs(dotF) <= 0.42 ? "side" : "front";
    if (this.lastView === "back" && dotF < -0.34) view = "back";
    else if (this.lastView === "front" && dotF > 0.34) view = "front";
    else if (this.lastView === "side" && dotF > -0.5 && dotF < 0.5) view = "side";
    this.lastView = view;

    if (view !== "front") return { view, face: dotR >= 0 ? 1 : -1 };
    const face: -1 | 0 | 1 = dotR > 0.16 ? 1 : dotR < -0.16 ? -1 : 0;
    return { view: "front", face };
  }

  update(params: {
    pos: THREE.Vector3;
    yaw: number;
    visualRoll: number;
    gravDir: GravityDir;
    camPos: THREE.Vector3;
    mode: BodyMode;
    phase: number;
    expr: string;
    squash: number;
    tilt?: number;
    timeSec: number;
    grounded: boolean;
    surfaceY?: number;
    fogColor?: THREE.Color;
    fogNear?: number;
    fogFar?: number;
  }): void {
    const {
      pos,
      yaw,
      visualRoll,
      gravDir,
      camPos,
      mode,
      phase,
      expr,
      squash,
      tilt = 0,
      timeSec,
      grounded,
      surfaceY,
      fogColor,
      fogNear,
      fogFar,
    } = params;

    if (fogColor) (this.mat.uniforms.uFogColor.value as THREE.Color).copy(fogColor);
    if (fogNear !== undefined) this.mat.uniforms.uFogNear.value = fogNear;
    if (fogFar !== undefined) this.mat.uniforms.uFogFar.value = fogFar;

    // Reference planted walk bounce (4% vertical bob synchronized to 2x stride frequency)
    const walkBob = mode === "walk" && grounded ? Math.abs(Math.sin(phase * Math.PI * 2)) * 0.055 * this.scale : 0;
    this.group.position.set(pos.x, pos.y + (gravDir < 0 ? walkBob : -walkBob), pos.z);

    const camYaw = Math.atan2(camPos.x - pos.x, camPos.z - pos.z);
    this.mesh.rotation.y = camYaw;

    this.pivot.rotation.set(0, 0, 0);
    if (Math.abs(visualRoll) > 0.001) {
      this.pivot.rotation.order = "YXZ";
      this.pivot.rotation.y = camYaw;
      this.pivot.rotation.z = visualRoll;
      this.mesh.rotation.y = 0;
    }

    const { view, face } = this.pickView(yaw, pos, camPos);
    // Exact 4-frame half-lid blink (0, 0.5, 1, 1, 0.5) on idle/expressive poses only (zero blink cache churn while running!)
    const canBlink = mode === "stand" || mode === "cheer" || mode === "point" || mode === "reach" || mode === "carry";
    const lid = canBlink ? sampleBlinkLid(timeSec, this.seed) : 0;
    const breathe = Math.sin(timeSec * 2.6 + this.seed);
    const cyc = ((phase % 1) + 1) % 1;

    // On low/medium (lightBuckets <= 1), lock crisp upper-left 2D key light and let live GLSL cardShade handle 3D sun direction!
    const lightBuckets = actorPerf.lightBuckets;
    let lightBucket = 0;
    let qLight = -0.85;
    if (lightBuckets > 1) {
      const sun2D = computeSunDir2D(STYLE_UNIFORMS.uSunDir.value, camPos, pos);
      lightBucket = Math.round((sun2D / (Math.PI * 2)) * lightBuckets);
      qLight = (lightBucket / lightBuckets) * Math.PI * 2;
    }
    const headTilt = actorPerf.enableHeadTilt && mode === "stand" ? Math.sin(timeSec * 1.4 + this.seed) * 2.2 : 0;

    const useSingle = this.isNpc || actorPerf.singleCanvas;
    const qPhase = Math.round(cyc * actorPerf.phaseSteps) % Math.max(1, actorPerf.phaseSteps);
    const qSq = Math.abs(squash) < 0.08 ? 0 : Math.round(squash * 4);
    // Keep 2D canvas tilt only for intentional "reach" pose; apply running/sliding lean via 0ms 3D mesh.rotation.z!
    const qTilt = mode === "reach" && Math.abs(tilt) >= 2.5 ? Math.sign(tilt) : 0;
    const qHeadTilt = actorPerf.enableHeadTilt && mode === "stand" ? Math.round(headTilt) : 0;
    const qBreathe = mode === "walk" ? 0 : Math.round(breathe * actorPerf.breatheSteps);
    const qLid = Math.round(lid * 2);
    const vTag = view === "back" ? "B" : view === "side" ? "S" : "F";
    const key = `${vTag}|${face}|${mode}|${expr}|${qLid}|${qPhase}|${qSq}|${qTilt}|${qHeadTilt}|${qBreathe}|${lightBucket}`;

    const drawPose = (pen: Pen) => {
      const snapPhase = qPhase / Math.max(1, actorPerf.phaseSteps);
      const snapTilt = qTilt * 4.5;
      const snapSq = qSq / 4;
      const snapBreathe = actorPerf.breatheSteps > 0 ? qBreathe / actorPerf.breatheSteps : 0;
      if (view === "back") {
        const isHero = this.outfit.skin === "#fef9f6" || this.outfit.skin === "#fcfaf7";
        bodyBack(pen, this.outfit, {
          phase: snapPhase,
          mode,
          tilt: snapTilt,
          headTilt: qHeadTilt,
          squash: snapSq,
          breathe: snapBreathe,
          light: qLight,
          seed: this.seed,
          whiteBackHead: isHero,
        });
      } else if (view === "side") {
        bodySide(pen, this.outfit, {
          phase: snapPhase,
          mode,
          expr,
          blink: lid,
          tilt: snapTilt,
          headTilt: qHeadTilt,
          squash: snapSq,
          breathe: snapBreathe,
          light: qLight,
          seed: this.seed,
        });
      } else {
        bodyFront(pen, this.outfit, {
          phase: snapPhase,
          mode,
          expr,
          blink: lid,
          facing: face,
          tilt: snapTilt,
          headTilt: qHeadTilt,
          squash: snapSq,
          breathe: snapBreathe,
          light: qLight,
          seed: this.seed,
        });
      }
    };

    if (useSingle) {
      // NPC / SOFTWARE-GL MODE: Reuse ONE canvas + ONE GPU texture per actor (<0.5MB VRAM total!)
      const k = actorPerf.canvasScale;
      if (!this.reusableEntry || this.reusableEntry.scaleK !== k) {
        if (this.reusableEntry) this.reusableEntry.tex.dispose();
        const w = Math.round(600 * k);
        const h = Math.round(1000 * k);
        const cv = document.createElement("canvas");
        cv.width = w;
        cv.height = h;
        const ctx = cv.getContext("2d")!;
        const tex = new THREE.CanvasTexture(cv);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.generateMipmaps = false;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = 1;
        this.reusableEntry = { cv, ctx, pen: new Pen(ctx), tex, w, h, scaleK: k };
        this.lastKey = "";
      }

      if (key !== this.lastKey) {
        const r = this.reusableEntry;
        r.ctx.setTransform(1, 0, 0, 1, 0, 0);
        r.ctx.clearRect(0, 0, r.w, r.h);
        r.ctx.setTransform(k, 0, 0, k, 0, 0);
        drawPose(r.pen);
        r.tex.needsUpdate = true;
        this.lastKey = key;
      }
      if (this.mat.uniforms.uMap.value !== this.reusableEntry.tex) {
        this.mat.uniforms.uMap.value = this.reusableEntry.tex;
      }
      (this.mat.uniforms.uUvRect.value as THREE.Vector4).set(0, 0, 1, 1);
    } else {
      // HERO / THIEF CRISP PRE-BAKED SINGLE-TEXTURE GPU SPRITE ATLAS (0 texture switches, 0 mid-chase uploads!)
      const atlas = this.ensureAtlas(actorPerf.canvasScale);
      // Normalize back-view face sign (back silhouette is symmetric, so fold -1/1 -> 1 for 100% pre-baked atlas hits!)
      const atlasKey =
        view === "back"
          ? `B|1|${mode}|${mode === "walk" ? "neutral" : expr}|0|${qPhase}|${qSq}|${qTilt}|${qHeadTilt}|${qBreathe}|${lightBucket}`
          : key;
      const { rect, hit } = atlas.allocator.acquire(atlasKey);
      if (!hit) {
        this.drawIntoAtlasCell(atlas, rect.col, rect.row, drawPose);
        atlas.tex.needsUpdate = true;
      }
      if (this.mat.uniforms.uMap.value !== atlas.tex) {
        this.mat.uniforms.uMap.value = atlas.tex;
      }
      const padU = 1.5 / atlas.cv.width;
      const padV = 1.5 / atlas.cv.height;
      (this.mat.uniforms.uUvRect.value as THREE.Vector4).set(
        rect.u + padU,
        rect.v + padV,
        Math.max(0.001, rect.w - padU * 2),
        Math.max(0.001, rect.h - padV * 2),
      );
    }

    const flipSign = view === "side" ? -face : 1;
    this.mesh.scale.set(flipSign * this.scale, this.scale, this.scale);
    // Apply smooth zero-cost 3D tilt lean for running/sliding (avoids 3x 2D canvas redraws!)
    const leanRad = mode !== "reach" ? Math.max(-0.14, Math.min(0.14, -tilt * 0.014)) : 0;
    this.mesh.rotation.z = leanRad;

    // Sun-offset soft ground contact shadow blob (stays planted on floor even during walk bob!)
    if (grounded || surfaceY !== undefined) {
      const distToSurf = surfaceY !== undefined ? Math.abs(pos.y - surfaceY) : 0;
      const blobFade = grounded ? 1 : Math.max(0, 1 - distToSurf / 2.2);
      this.blob.visible = blobFade > 0.05;
      (this.blob.material as THREE.MeshBasicMaterial).opacity = 0.76 * blobFade;
      const sunOffX = -STYLE_UNIFORMS.uSunDir.value.x * 0.14;
      const sunOffZ = -STYLE_UNIFORMS.uSunDir.value.z * 0.14;
      this.blob.position.x = sunOffX;
      this.blob.position.z = sunOffZ;
      if (surfaceY !== undefined && !grounded) {
        const localY = (surfaceY - pos.y) * (gravDir < 0 ? 1 : -1);
        this.blob.position.y = localY + 0.02;
      } else {
        this.blob.position.y = 0.018 - walkBob;
      }
    } else {
      this.blob.visible = false;
    }
  }

  dispose(): void {
    liveActors.delete(this);
    this.clearTextureCaches();
    this.mat.dispose();
    (this.blob.material as THREE.Material).dispose();
  }
}

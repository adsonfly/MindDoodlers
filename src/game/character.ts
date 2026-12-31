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
import { Pen, bodyBack, bodyFront, bodySide, type BodyMode, type FrontOpts, type Outfit } from "../engine/toon";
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

export interface CharacterAtlasHooks {
  initTexture: (tex: THREE.Texture) => void;
  uploadTile: (srcTex: THREE.Texture, dstTex: THREE.Texture, dstX: number, dstY: number) => void;
  maxTextureSize?: number;
}

let atlasHooks: CharacterAtlasHooks | null = null;

/** Wire WebGL partial tile upload hooks from GameCanvas so character atlases never trigger full-atlas stalls. */
export function setCharacterAtlasHooks(hooks: CharacterAtlasHooks | null): void {
  atlasHooks = hooks;
}

const liveActors = new Set<GameDoodleActor>();

/** Update global character VRAM & redraw settings live whenever Graphics Quality changes or WebGL context restores. */
export function applyGraphicsProfileToActors(profile: GraphicsProfile, forceReset = false): void {
  const needsReset =
    forceReset ||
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
type AtlasState = {
  allocator: SpriteAtlasAllocator;
  atlasCv: HTMLCanvasElement;
  atlasCtx: CanvasRenderingContext2D;
  atlasTex: THREE.CanvasTexture;
  scratchCv: HTMLCanvasElement;
  scratchCtx: CanvasRenderingContext2D;
  scratchPen: Pen;
  scratchTex: THREE.CanvasTexture;
  cellW: number;
  cellH: number;
  cols: number;
  rows: number;
  scaleK: number;
  gpuUploaded: boolean;
};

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
const SHARED_DUST_GEO = new THREE.SphereGeometry(0.11, 7, 5);
const SHARED_RING_GEO = new THREE.RingGeometry(0.26, 0.42, 18);

interface DustPuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  worldX: number;
  worldY: number;
  worldZ: number;
  velY: number;
  age: number;
  life: number;
}

const CARD_SHADE_VERT = `
uniform vec4 uUvRect;
varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying float vFogDepth;
varying float vLocalY;

void main() {
  vUv = uv * uUvRect.zw + uUvRect.xy;
  vLocalY = clamp((position.y + 0.05) / 1.55, 0.0, 1.0);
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
varying float vLocalY;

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
uniform float uHitFlash;

void main() {
  vec4 tex = texture2D(uMap, vUv);
  if (tex.a < 0.12) discard;

  // Fast gamma approximation (x*x) avoids 9 expensive pow() ALU ops per character pixel on mobile
  vec3 albedo = tex.rgb * tex.rgb;
  float lum = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
  // Protect crisp dark-plum ink lines from being washed out by shading or rim
  float inkProtect = smoothstep(0.025, 0.09, lum);

  vec3 wn = normalize(vWorldNormal);
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  if (!gl_FrontFacing) wn = -wn;

  // Crisp curved-normal cel ramp + subtle boot/ground ambient occlusion
  float ndl = dot(wn, uSunDir);
  float litMask = smoothstep(-0.24, 0.36, ndl);
  float footAo = mix(0.76, 1.0, smoothstep(0.0, 0.24, vLocalY));
  vec3 sceneTint = mix(uCharShadeCol, uCharLitCol, litMask) * mix(1.0, footAo, inkProtect);

  // Crisp Fresnel rim highlight for 3D character separation against terrain
  float ndv = 1.0 - max(dot(wn, viewDir), 0.0);
  float fresnel = ndv * ndv;
  vec3 rim = uCharRimCol * fresnel * (uCharRimStrength * 1.35) * inkProtect;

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
  col = mix(col, uFogColor * uFogColor, clamp(fogFactor, 0.0, 0.65));

  // Crisp white/warm flash on combat impact so hits feel unmistakable
  if (uHitFlash > 0.01) {
    col = mix(col, vec3(1.0, 0.96, 0.86), clamp(uHitFlash, 0.0, 0.88));
  }

  // When rendering directly to screen (Mobile Fast / Software WebGL), convert linear -> sRGB here
  if (uDirectOutput > 0.5) {
    col = sqrt(max(col, vec3(0.0)));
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
      uHitFlash: { value: 0 },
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
  /** Single pre-allocated GPU sprite atlas per actor (eliminates per-pose texture switching & runtime uploads!) */
  private atlas: AtlasState | null = null;
  private lastKey = "";
  private lastView: AngleView = "front";
  private outfit: Outfit;
  private seed: number;
  private scale: number;
  private isNpc: boolean;
  private dustPuffs: DustPuff[] = [];
  private dustCursor = 0;
  private landRing: THREE.Mesh | null = null;
  private landRingMat: THREE.MeshBasicMaterial | null = null;
  private landRingWorld = new THREE.Vector3();
  private landRingAge = -1;
  private prevStepHalf = -1;
  private prevGrounded = true;
  private prevUpdateTime = -1;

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

    // Lightweight pooled footstep dust & landing ring VFX for main characters (0ms GC per frame)
    if (!this.isNpc) {
      for (let i = 0; i < 6; i++) {
        const dMat = new THREE.MeshBasicMaterial({
          color: "#f4efe6",
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const dMesh = new THREE.Mesh(SHARED_DUST_GEO, dMat);
        dMesh.visible = false;
        dMesh.renderOrder = 1;
        this.group.add(dMesh);
        this.dustPuffs.push({
          mesh: dMesh,
          mat: dMat,
          worldX: 0,
          worldY: 0,
          worldZ: 0,
          velY: 0.45,
          age: -1,
          life: 0.42,
        });
      }
      this.landRingMat = new THREE.MeshBasicMaterial({
        color: "#e0f2fe",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this.landRing = new THREE.Mesh(SHARED_RING_GEO, this.landRingMat);
      this.landRing.rotation.x = -Math.PI / 2;
      this.landRing.visible = false;
      this.landRing.renderOrder = 1;
      this.group.add(this.landRing);
    }

    // CRITICAL: Tag entire character group NOINK so the 3D World InkPass never boxes or double-outlines them!
    markNoInk(this.group);
    liveActors.add(this);
  }

  private spawnDustPuff(wx: number, wy: number, wz: number, life = 0.42): void {
    if (this.dustPuffs.length === 0) return;
    const p = this.dustPuffs[this.dustCursor % this.dustPuffs.length];
    this.dustCursor++;
    p.worldX = wx + (Math.random() - 0.5) * 0.22;
    p.worldY = wy + 0.08;
    p.worldZ = wz + (Math.random() - 0.5) * 0.22;
    p.velY = 0.45 + Math.random() * 0.25;
    p.age = 0;
    p.life = life;
    p.mesh.visible = true;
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
      this.atlas.atlasTex.dispose();
      this.atlas.scratchTex.dispose();
      this.atlas = null;
    }
    this.lastKey = "";
    this.mat.uniforms.uMap.value = BLANK_TEX;
    (this.mat.uniforms.uUvRect.value as THREE.Vector4).set(0, 0, 1, 1);
  }

  /**
   * Allocate ONE bounded SpriteAtlas texture for this actor and pre-bake core walk/stand poses.
   * Hero & Thief get 18-24 slots; NPCs get a compact 12-slot walk/stand atlas so NPCs do 0 CPU draws after warmup.
   */
  private ensureAtlas(rawScaleK: number): AtlasState {
    const isSingleSlot = actorPerf.singleCanvas;
    // Keep main characters (Hero / Thief) razor-sharp on mobile while NPCs stay ultra-compact
    const effectiveK = isSingleSlot
      ? rawScaleK
      : this.isNpc
        ? Math.min(rawScaleK, 0.34)
        : Math.max(rawScaleK, 0.64);
    if (this.atlas && this.atlas.scaleK === effectiveK) {
      return this.atlas;
    }
    this.clearTextureCaches();

    const cellW = Math.max(64, Math.round(600 * effectiveK));
    const cellH = Math.max(96, Math.round(1000 * effectiveK));
    const maxDim = Math.min(4096, atlasHooks?.maxTextureSize ?? 2048);

    let cols = 1;
    let rows = 1;
    if (!isSingleSlot) {
      const targetSlots = this.isNpc ? 12 : actorPerf.maxCache;
      const maxCols = Math.max(2, Math.floor(maxDim / cellW));
      const maxRows = Math.max(2, Math.floor(maxDim / cellH));
      cols = Math.min(maxCols, this.isNpc ? 4 : 6);
      rows = Math.min(maxRows, Math.max(2, Math.ceil(targetSlots / cols)));
    }

    const atlasCv = document.createElement("canvas");
    atlasCv.width = cols * cellW;
    atlasCv.height = rows * cellH;
    const atlasCtx = atlasCv.getContext("2d")!;
    const atlasTex = new THREE.CanvasTexture(atlasCv);
    atlasTex.colorSpace = THREE.SRGBColorSpace;
    atlasTex.generateMipmaps = false;
    atlasTex.minFilter = THREE.LinearFilter;
    atlasTex.magFilter = THREE.LinearFilter;
    atlasTex.anisotropy = Math.max(2, actorPerf.anisotropy);

    const scratchCv = document.createElement("canvas");
    scratchCv.width = cellW;
    scratchCv.height = cellH;
    const scratchCtx = scratchCv.getContext("2d")!;
    const scratchPen = new Pen(scratchCtx);
    const scratchTex = new THREE.CanvasTexture(scratchCv);
    scratchTex.colorSpace = THREE.SRGBColorSpace;
    scratchTex.generateMipmaps = false;
    scratchTex.minFilter = THREE.LinearFilter;
    scratchTex.magFilter = THREE.LinearFilter;

    const allocator = new SpriteAtlasAllocator(cols, rows);
    const state: AtlasState = {
      allocator,
      atlasCv,
      atlasCtx,
      atlasTex,
      scratchCv,
      scratchCtx,
      scratchPen,
      scratchTex,
      cellW,
      cellH,
      cols,
      rows,
      scaleK: effectiveK,
      gpuUploaded: false,
    };

    // Pre-bake core back-view walk + stand poses for Hero/Thief directly into the single atlas before upload
    if (!isSingleSlot && !this.isNpc) {
      const isHero = this.outfit.skin === "#fef9f6" || this.outfit.skin === "#fcfaf7";
      const steps = Math.max(1, actorPerf.phaseSteps);
      const atlasPen = new Pen(atlasCtx);
      const bakePrewarm = (poseKey: string, mode: BodyMode, snapPhase: number) => {
        if (allocator.size >= allocator.capacity - 4) return;
        const { rect, hit } = allocator.acquire(poseKey);
        if (hit) return;
        atlasCtx.setTransform(1, 0, 0, 1, 0, 0);
        atlasCtx.clearRect(rect.col * cellW, rect.row * cellH, cellW, cellH);
        atlasCtx.setTransform(effectiveK, 0, 0, effectiveK, rect.col * cellW, rect.row * cellH);
        bodyBack(atlasPen, this.outfit, {
          phase: snapPhase,
          mode,
          tilt: 0,
          headTilt: 0,
          squash: 0,
          breathe: 0,
          light: -0.85,
          seed: this.seed,
          whiteBackHead: isHero,
        });
      };
      for (let i = 0; i < steps; i++) {
        bakePrewarm(`B|1|walk|neutral|0|${i}|0|0|0|0|0`, "walk", i / steps);
      }
      bakePrewarm("B|1|stand|neutral|0|0|0|0|0|0|0", "stand", 0);
      bakePrewarm("B|1|shock|neutral|0|0|0|0|0|0|0", "shock", 0);
      bakePrewarm("B|1|point|neutral|0|0|0|0|0|0|0", "point", 0);
      atlasTex.needsUpdate = true;
      if (atlasHooks) {
        atlasHooks.initTexture(atlasTex);
        state.gpuUploaded = true;
      }
    }

    this.atlas = state;
    this.mat.uniforms.uMap.value = atlasTex;
    return state;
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

  /** Shared front view for the game atlas and live menu canvas. */
  drawFrontPose(pen: Pen, pose: Omit<FrontOpts, "seed">): void {
    bodyFront(pen, this.outfit, { light: -.85, ...pose, seed: this.seed });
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
    /** Backward travel of the road under a stationary runner, in units/sec. */
    roadSpeed?: number;
    fogColor?: THREE.Color;
    fogNear?: number;
    fogFar?: number;
    hitFlash?: number;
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
      hitFlash = 0,
    } = params;

    if (fogColor) (this.mat.uniforms.uFogColor.value as THREE.Color).copy(fogColor);
    if (fogNear !== undefined) this.mat.uniforms.uFogNear.value = fogNear;
    if (fogFar !== undefined) this.mat.uniforms.uFogFar.value = fogFar;
    this.mat.uniforms.uHitFlash.value = hitFlash;

    // Reference planted walk bounce (4% vertical bob synchronized to 2x stride frequency)
    const striding = mode === "walk" || mode === "trailRun";
    const running = mode === "trailRun";
    const flight = Math.sin(Math.PI * Math.max(0, ((phase % .5)-.30)/.20));
    const walkBob = running && grounded ? .066*this.scale*flight*flight :
      striding && grounded ? Math.abs(Math.sin(phase * Math.PI * 2)) * 0.055 * this.scale : 0;
    // Keep the drawing centered in the collider while its feet turn through 180°.
    const rollOffset = (-gravDir - Math.cos(visualRoll)) * .79 * this.scale;
    this.group.position.set(pos.x, pos.y + rollOffset - gravDir * walkBob, pos.z);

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

    // Keep paired footfalls exactly half a cycle apart. Bound cached sprint
    // frames so an action pose still fits on smaller sprite atlases.
    const steps = running ? (actorPerf.phaseSteps>=16 ? 20 : 12) : Math.max(1,actorPerf.phaseSteps);
    const qPhase = Math.round(cyc*steps)%steps;
    const qSq = Math.abs(squash) < 0.08 ? 0 : Math.round(squash * 4);
    // Keep 2D canvas tilt only for intentional "reach" pose; apply running/sliding lean via 0ms 3D mesh.rotation.z!
    const qTilt = mode === "reach" && Math.abs(tilt) >= 2.5 ? Math.sign(tilt) : 0;
    const qHeadTilt = actorPerf.enableHeadTilt && mode === "stand" ? Math.round(headTilt) : 0;
    const qBreathe = striding || mode.startsWith("trail") ? 0 : Math.round(breathe * actorPerf.breatheSteps);
    const qLid = Math.round(lid * 2);
    const vTag = view === "back" ? "B" : view === "side" ? "S" : "F";
    const key = `${vTag}|${face}|${mode}|${expr}|${qLid}|${qPhase}|${qSq}|${qTilt}|${qHeadTilt}|${qBreathe}|${lightBucket}`;

    const drawPose = (pen: Pen) => {
      const snapPhase = qPhase / steps;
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
        this.drawFrontPose(pen, {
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
        });
      }
    };

    const atlas = this.ensureAtlas(actorPerf.canvasScale);
    const normKey =
      view === "back"
        ? `B|1|${mode}|${striding ? "neutral" : expr}|0|${qPhase}|${qSq}|${qTilt}|${qHeadTilt}|${qBreathe}|${lightBucket}`
        : key;

    if (atlas.allocator.capacity === 1) {
      if (normKey !== this.lastKey) {
        atlas.atlasCtx.setTransform(1, 0, 0, 1, 0, 0);
        atlas.atlasCtx.clearRect(0, 0, atlas.cellW, atlas.cellH);
        atlas.atlasCtx.setTransform(atlas.scaleK, 0, 0, atlas.scaleK, 0, 0);
        drawPose(new Pen(atlas.atlasCtx));
        atlas.atlasTex.needsUpdate = true;
        this.lastKey = normKey;
      }
      if (this.mat.uniforms.uMap.value !== atlas.atlasTex) {
        this.mat.uniforms.uMap.value = atlas.atlasTex;
      }
      (this.mat.uniforms.uUvRect.value as THREE.Vector4).set(0, 0, 1, 1);
    } else {
      const { rect, hit } = atlas.allocator.acquire(normKey);
      if (!hit) {
        if (atlasHooks) {
          if (!atlas.gpuUploaded) {
            atlas.atlasTex.needsUpdate = true;
            atlasHooks.initTexture(atlas.atlasTex);
            atlas.gpuUploaded = true;
          }
          // Draw ONLY the missing cell (~0.25-0.5MB) and upload just that sub-rectangle via texSubImage2D!
          atlas.scratchCtx.setTransform(1, 0, 0, 1, 0, 0);
          atlas.scratchCtx.clearRect(0, 0, atlas.cellW, atlas.cellH);
          atlas.scratchCtx.setTransform(atlas.scaleK, 0, 0, atlas.scaleK, 0, 0);
          drawPose(atlas.scratchPen);
          const dstX = rect.col * atlas.cellW;
          const dstY = (atlas.rows - 1 - rect.row) * atlas.cellH;
          atlasHooks.uploadTile(atlas.scratchTex, atlas.atlasTex, dstX, dstY);
        } else {
          atlas.atlasCtx.setTransform(1, 0, 0, 1, 0, 0);
          atlas.atlasCtx.clearRect(rect.col * atlas.cellW, rect.row * atlas.cellH, atlas.cellW, atlas.cellH);
          atlas.atlasCtx.setTransform(atlas.scaleK, 0, 0, atlas.scaleK, rect.col * atlas.cellW, rect.row * atlas.cellH);
          drawPose(new Pen(atlas.atlasCtx));
          atlas.atlasTex.needsUpdate = true;
        }
      }
      if (this.mat.uniforms.uMap.value !== atlas.atlasTex) {
        this.mat.uniforms.uMap.value = atlas.atlasTex;
      }
      (this.mat.uniforms.uUvRect.value as THREE.Vector4).set(rect.u, rect.v, rect.w, rect.h);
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
        // Clear the raised flagstones as well as the underlying collider.
        this.blob.position.y = 0.068 - walkBob;
      }
    } else {
      this.blob.visible = false;
    }

    // Update footstep dust puffs & landing ring VFX
    if (this.dustPuffs.length > 0) {
      const dtVfx = this.prevUpdateTime < 0 ? 0.016 : Math.min(0.05, Math.max(0, timeSec - this.prevUpdateTime));
      this.prevUpdateTime = timeSec;

      if (!this.prevGrounded && grounded) {
        this.spawnDustPuff(pos.x - 0.16, pos.y, pos.z, 0.45);
        this.spawnDustPuff(pos.x + 0.16, pos.y, pos.z, 0.45);
        if (this.landRing) {
          this.landRingWorld.set(pos.x, pos.y + (gravDir < 0 ? 0.03 : -0.03), pos.z);
          this.landRingAge = 0;
          this.landRing.visible = true;
        }
      }
      this.prevGrounded = grounded;

      if (striding && grounded) {
        const stepHalf = Math.floor(cyc * 2);
        if (stepHalf !== this.prevStepHalf) {
          this.prevStepHalf = stepHalf;
          const footOffset=running ? (stepHalf===0 ? -.14 : .14)*this.scale : 0;
          this.spawnDustPuff(pos.x + footOffset, pos.y, pos.z, running ? .23 : .36);
        }
      } else {
        this.prevStepHalf = -1;
      }

      const gx = this.group.position.x;
      const gy = this.group.position.y;
      const gz = this.group.position.z;
      for (let i = 0; i < this.dustPuffs.length; i++) {
        const p = this.dustPuffs[i];
        if (p.age < 0) continue;
        p.age += dtVfx;
        if (p.age >= p.life) {
          p.age = -1;
          p.mesh.visible = false;
          continue;
        }
        const k = p.age / p.life;
        p.worldZ += (params.roadSpeed ?? 0) * dtVfx;
        p.worldY += p.velY * dtVfx * (gravDir < 0 ? 1 : -1);
        p.mesh.position.set(p.worldX - gx, p.worldY - gy, p.worldZ - gz);
        p.mesh.scale.setScalar((0.75 + k * 1.15) * this.scale);
        p.mat.opacity = (1 - k) * (1 - k) * 0.42;
      }

      if (this.landRing && this.landRingMat && this.landRingAge >= 0) {
        this.landRingAge += dtVfx;
        const rk = this.landRingAge / 0.34;
        if (rk >= 1) {
          this.landRingAge = -1;
          this.landRing.visible = false;
        } else {
          this.landRingWorld.z += (params.roadSpeed ?? 0) * dtVfx;
          this.landRing.position.set(this.landRingWorld.x - gx, this.landRingWorld.y - gy, this.landRingWorld.z - gz);
          this.landRing.scale.setScalar((0.65 + rk * 1.75) * this.scale);
          this.landRingMat.opacity = (1 - rk) * 0.55;
        }
      }
    }
  }

  dispose(): void {
    liveActors.delete(this);
    this.clearTextureCaches();
    this.mat.dispose();
    (this.blob.material as THREE.Material).dispose();
    for (const p of this.dustPuffs) p.mat.dispose();
    this.landRingMat?.dispose();
  }
}

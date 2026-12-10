/**
 * Interactive 2D-in-3D MindDoodlers Character Renderer (`src/game/character.ts`).
 * Uses the exact `toon.ts` 3-angle turnaround artwork (`bodyFront`, `bodySide`, `bodyBack`),
 * curved-normal `BODY_GEO` billboard, `LEAD_MINDDOODLER` outfit, real 3D shadow capsule,
 * and smooth 180° gravity-inversion roll for upside-down ceiling walking.
 */
import * as THREE from "three";
import { Pen, bodyBack, bodyFront, bodySide, type BodyMode, type Outfit } from "../engine/toon";
import { LEAD_MINDDOODLER, PBR_CHAR_AMBIENT, SU } from "../engine/pbr_actors";
import { makeCanvasTex } from "../engine/pbr_kit";
import type { GravityDir } from "./types";

export const HERO_OUTFIT: Outfit = {
  ...LEAD_MINDDOODLER,
};

export const SHADOW_OUTFIT: Outfit = {
  jacket: "#252136",
  sleeves: "#332e4a",
  pants: "#1f1c2e",
  boots: "#1a1726",
  hat: "hair",
  hair: "#1b1829",
  skin: "#dcd6ee",
  glasses: false,
  scarf: "#4be1ff",
  build: "adult",
};

type AngleView = "front" | "side" | "back";

type TexEntry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };

const CARD_W = 600 * SU;
const CARD_H = 1000 * SU;

// Feet-at-origin curved-normal billboard (matches pbr_actors.ts BODY_GEO)
const GAME_BODY_GEO = (() => {
  const g = new THREE.PlaneGeometry(CARD_W, CARD_H, 10, 1);
  g.translate(0, (975 - 500) * SU, 0);
  const pos = g.attributes.position;
  const nrm = g.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const nxFrac = pos.getX(i) / (CARD_W * 0.5);
    const ang = nxFrac * 0.85;
    nrm.setXYZ(i, Math.sin(ang), 0.08, Math.cos(ang));
  }
  nrm.needsUpdate = true;
  return g;
})();

const BLANK_TEX = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 2;
  return new THREE.CanvasTexture(c);
})();

const makeBlobTex = () =>
  makeCanvasTex(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128);
    const gr = g.createRadialGradient(64, 64, 8, 64, 64, 62);
    gr.addColorStop(0, "rgba(18, 15, 30, 0.62)");
    gr.addColorStop(0.55, "rgba(18, 15, 30, 0.24)");
    gr.addColorStop(1, "rgba(18, 15, 30, 0.0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  });

function makeShadowCardMat(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    map: BLANK_TEX,
    transparent: true,
    alphaTest: 0.08,
    roughness: 0.84,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPbrCharAmb = PBR_CHAR_AMBIENT;
    shader.fragmentShader =
      "uniform vec3 uPbrCharAmb;\n" +
      shader.fragmentShader.replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
         reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * 0.45 + diffuseColor.rgb * uPbrCharAmb;`,
      );
  };
  return mat;
}

export class GameDoodleActor {
  readonly group = new THREE.Group();
  private pivot = new THREE.Group();
  private mesh: THREE.Mesh;
  private mat: THREE.MeshStandardMaterial;
  private depthMat: THREE.MeshDepthMaterial;
  private shadowCapsule: THREE.Mesh;
  private blob: THREE.Mesh;
  private cache = new Map<string, TexEntry>();
  private lastView: AngleView = "front";
  private outfit: Outfit;
  private seed: number;
  private scale: number;

  constructor(outfit: Outfit = HERO_OUTFIT, opts: { scale?: number; seed?: number } = {}) {
    this.outfit = outfit;
    this.scale = opts.scale ?? 1.0;
    this.seed = opts.seed ?? 7;

    this.mat = makeShadowCardMat();
    this.depthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: BLANK_TEX,
      alphaTest: 0.08,
    });

    this.mesh = new THREE.Mesh(GAME_BODY_GEO, this.mat);
    this.mesh.customDepthMaterial = this.depthMat;
    this.mesh.renderOrder = 1;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;

    this.shadowCapsule = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.17, 0.88, 4, 8),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
    );
    this.shadowCapsule.castShadow = true;
    this.shadowCapsule.receiveShadow = false;
    this.shadowCapsule.position.y = 0.78 * this.scale;
    this.shadowCapsule.scale.setScalar(this.scale);

    this.blob = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95 * this.scale, 0.62 * this.scale),
      new THREE.MeshBasicMaterial({
        map: makeBlobTex(),
        transparent: true,
        depthWrite: false,
        opacity: 0.8,
        side: THREE.DoubleSide,
      }),
    );
    this.blob.rotation.x = -Math.PI / 2;
    this.blob.position.y = 0.015;
    this.blob.renderOrder = 0;

    this.pivot.add(this.mesh, this.shadowCapsule, this.blob);
    this.group.add(this.pivot);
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
  }): void {
    const { pos, yaw, visualRoll, gravDir, camPos, mode, phase, expr, squash, tilt = 0, timeSec, grounded, surfaceY } = params;

    this.group.position.copy(pos);
    // Smoothly flip entire character pivot around Z (in local yaw space) when gravity inverts
    const camYaw = Math.atan2(camPos.x - pos.x, camPos.z - pos.z);
    this.mesh.rotation.y = camYaw;

    // Apply visualRoll around camera-forward-perpendicular axis (camera right) by rotating pivot along camYaw!
    this.pivot.rotation.set(0, 0, 0);
    if (Math.abs(visualRoll) > 0.001) {
      // Rotate around the axis pointing toward the camera so the doodle flips cleanly upside down in screen space
      this.pivot.rotation.order = "YXZ";
      this.pivot.rotation.y = camYaw;
      this.pivot.rotation.z = visualRoll;
      this.mesh.rotation.y = 0;
    }

    const { view, face } = this.pickView(yaw, pos, camPos);
    const blink = ((Math.floor(timeSec * 30) + this.seed * 19) % 97) < 3;
    const breathe = Math.sin(timeSec * 2.6 + this.seed);
    const cyc = ((phase % 1) + 1) % 1;
    const qPhase = Math.round(cyc * 24);
    const qSq = Math.round(squash * 12);
    const qTilt = Math.round(tilt * 2);
    const qBreathe = Math.round(breathe * 3);
    const vTag = view === "back" ? "B" : view === "side" ? "S" : "F";
    const key = `${vTag}|${face}|${mode}|${expr}|${blink ? 1 : 0}|${qPhase}|${qSq}|${qTilt}|${qBreathe}`;

    let entry = this.cache.get(key);
    if (!entry) {
      // Keep canvas size crisp yet fast on mobile GPUs
      const k = 0.72;
      const w = Math.round(600 * k);
      const h = Math.round(1000 * k);
      const cv = document.createElement("canvas");
      cv.width = w;
      cv.height = h;
      const g = cv.getContext("2d")!;
      g.setTransform(k, 0, 0, k, 0, 0);
      const pen = new Pen(g);

      if (view === "back") {
        const isHero = this.outfit.skin === "#fcfaf7";
        bodyBack(pen, this.outfit, {
          phase: cyc,
          mode,
          tilt,
          squash,
          breathe,
          seed: this.seed,
          whiteBackHead: isHero,
        });
      } else if (view === "side") {
        bodySide(pen, this.outfit, {
          phase: cyc,
          mode,
          expr,
          blink,
          tilt,
          squash,
          breathe,
          seed: this.seed,
        });
      } else {
        bodyFront(pen, this.outfit, {
          phase: cyc,
          mode,
          expr,
          blink,
          facing: face,
          tilt,
          squash,
          breathe,
          seed: this.seed,
        });
      }

      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      entry = { cv, tex, w, h };

      // Cap cache to prevent unbounded growth across long play sessions
      if (this.cache.size > 260) {
        const oldestKey = this.cache.keys().next().value;
        if (oldestKey) {
          this.cache.get(oldestKey)?.tex.dispose();
          this.cache.delete(oldestKey);
        }
      }
      this.cache.set(key, entry);
    }

    if (this.mat.map !== entry.tex) {
      this.mat.map = entry.tex;
      this.mat.needsUpdate = true;
      this.depthMat.map = entry.tex;
      this.depthMat.needsUpdate = true;
    }

    // Mirror X when side-facing left, or mirror horizontally when upside down so left/right match
    const flipSign = view === "side" ? -face : 1;
    this.mesh.scale.set(flipSign * this.scale, this.scale, this.scale);

    // Keep contact blob visible when grounded or close to surface
    if (grounded || surfaceY !== undefined) {
      const distToSurf = surfaceY !== undefined ? Math.abs(pos.y - surfaceY) : 0;
      const blobFade = grounded ? 1 : Math.max(0, 1 - distToSurf / 2.2);
      this.blob.visible = blobFade > 0.05;
      (this.blob.material as THREE.MeshBasicMaterial).opacity = 0.78 * blobFade;
      if (surfaceY !== undefined && !grounded) {
        const localY = (surfaceY - pos.y) * (gravDir < 0 ? 1 : -1);
        this.blob.position.y = localY + 0.02;
      } else {
        this.blob.position.y = 0.015;
      }
    } else {
      this.blob.visible = false;
    }
  }

  dispose(): void {
    for (const entry of this.cache.values()) {
      entry.tex.dispose();
    }
    this.cache.clear();
    this.mat.dispose();
    this.depthMat.dispose();
  }
}

/**
 * Soft-PBR Shadow-Receiving 2D Canvas Character Manager (`src/longform/pbr_base/pbr_actors.ts`).
 * Combines 3D-curved-normal `PlaneGeometry(w, h, 10, 1)` billboards (for sculpted face/cloth shading!),
 * 3-angle `toon.ts` turnarounds (`bodyFront`, `bodySide`, `bodyBack`), `receiveShadow = true` + `castShadow = true`
 * (`customDepthMaterial`), grounded under-boot shadows, and full MindDoodlers Cast Library presets.
 */
import * as THREE from "three";
import { Pen, bodyFront, bodySide, bodyBack, fxSparkle, fxSweat, type Outfit } from "./toon";
import { makeCanvasTex } from "./pbr_kit";
import { SURFACES, hipHeightWorld, resolveAnchoredPosY } from "./surfaces";
import type { ActorFrame, FxFrame, V3 } from "./types";

export const PBR_CHAR_AMBIENT = {
  value: new THREE.Vector3(0.22, 0.29, 0.48),
};

export const LEAD_MINDDOODLER: Outfit = {
  jacket: "#099aa0",
  sleeves: "#0b8a90",
  pants: "#3a4558",
  boots: "#3e2e2a",
  hat: "hair",
  hair: "#734422",
  skin: "#fcfaf7",
  glasses: true,
  build: "adult",
};

/** Full 12-Character MindDoodlers Archetype Library (100% pure 2D Canvas, zero .glb models). */
export const SIDE_OUTFITS = {
  ancestor: {
    jacket: "#9b6432", sleeves: "#f6d8b8", cavemanHide: true, ropeBelt: "#d9b980",
    toolPouch: "#a47448", pants: "#382920", boots: "#875c34",
    hat: "caveman", hair: "#4a2a19", beard: "#5c3621", skin: "#f9dfc0", build: "adult",
  } satisfies Outfit,
  ordinaryMan: {
    jacket: "#d8cdb8", sleeves: "#e6dcc8", ropeBelt: "#8e6b46", pants: "#41495b", boots: "#3d2d28",
    hat: "hair", hair: "#8e5936", skin: "#fcf6ee", build: "adult",
  } satisfies Outfit,
  wealthyMan: {
    jacket: "#aa243b", sleeves: "#c4354e", cravat: "#f0c954", buttons: "#f0c954",
    belt: "#4a2c24", beltBuckle: "#f0c850", pants: "#333c4f", boots: "#382824",
    hat: "hair", hair: "#7c5234", moustache: "#4e3325", skin: "#fcf6ee", build: "stout",
  } satisfies Outfit,
  wiseElder: {
    jacket: "#d8b482", sleeves: "#e6c79a", belt: "#6b472b", pants: "#4b4e5a", boots: "#45342c",
    hat: "grandma_bun", hair: "#e2ded9", beard: "#e8e4de", moustache: "#e8e4de", skin: "#faeee0", build: "adult",
  } satisfies Outfit,
  youngInnovator: {
    jacket: "#5b7d9a", sleeves: "#faecd0", overalls: "#8f5f36", belt: "#5e3d28", buttons: "#f0c446",
    pants: "#3b475a", boots: "#3e2e28", hat: "goggles", hair: "#6a3c24", skin: "#fcf6ee", build: "adult",
  } satisfies Outfit,
  skeptic: {
    jacket: "#48688c", sleeves: "#f8dfc2", belt: "#3d4656", pants: "#2e3545", boots: "#382a24",
    hat: "caveman", hair: "#5a3d2b", skin: "#f8dfc2", build: "adult",
  } satisfies Outfit,
  powerfulMan: {
    jacket: "#a41e38", sleeves: "#b82a45", royalCape: "#a41e38", sash: "#ecc048",
    belt: "#4a2c24", beltBuckle: "#f2ca52", buttons: "#f2ca52",
    pants: "#2d3448", boots: "#382824", hat: "crown", hair: "#4a2a19", beard: "#4a2a19",
    skin: "#fcf6ee", build: "stout",
  } satisfies Outfit,
  ordinaryWoman: {
    jacket: "#6b9682", dress: "#5b8571", apron: "#e8dec6", belt: "#6e4b2e", pants: "#41495b", boots: "#3f2e2a",
    hat: "bun", hair: "#c26c3b", skin: "#fcf6ee", build: "adult",
  } satisfies Outfit,
  intelligentWoman: {
    jacket: "#42689c", dress: "#355582", sleeves: "#f8dfc2", scarf: "#e8c066",
    pants: "#3b4658", boots: "#3f2e2a", hat: "bun", hair: "#633c26", glasses: true, skin: "#fcf6ee", build: "adult",
  } satisfies Outfit,
  youngBoy: {
    jacket: "#d8c49b", sleeves: "#e5d3af", ropeBelt: "#947450", pants: "#465066", boots: "#42322b",
    hat: "hair", hair: "#8c5b36", skin: "#fcf6ee", build: "kid",
  } satisfies Outfit,
  youngGirl: {
    jacket: "#d68fb4", dress: "#c67aa2", pants: "#465066", boots: "#42322b",
    hat: "pigtails", hair: "#694129", skin: "#fcf6ee", build: "kid",
  } satisfies Outfit,
  elderlyWoman: {
    jacket: "#748658", dress: "#627348", scarf: "#8b4b32", pants: "#4a4e5a", boots: "#45342c",
    hat: "grandma_bun", hair: "#e4e0db", skin: "#faeee0", build: "adult",
  } satisfies Outfit,
  guard: {
    jacket: "#1d428a", sleeves: "#2550a2", belt: "#1c1f28", beltBuckle: "#d8b448",
    buttons: "#f0c84b", pants: "#202533", boots: "#282220", hat: "cap", cap: "#17336b", skin: "#f9f6f0", build: "adult",
  } satisfies Outfit,
};

const makeBlobTex = () =>
  makeCanvasTex(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128);
    const gr = g.createRadialGradient(64, 64, 8, 64, 64, 62);
    gr.addColorStop(0, "rgba(18, 15, 30, 0.65)");
    gr.addColorStop(0.55, "rgba(18, 15, 30, 0.25)");
    gr.addColorStop(1, "rgba(18, 15, 30, 0.0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  });

type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };

const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { cv, tex, w, h };
};

export const SU = 0.00216;
const CARD_W = 600 * SU;
const CARD_H = 1000 * SU;

/**
 * Curved-normal billboard geometry: subdivides horizontally (`10x1`) and bends vertex normals
 * across `[-0.85..+0.85] rad` like a gentle 3D capsule/cylinder so directional key/fill/bounce light
 * sculpts smooth face & cloth gradients rather than uniform cardboard flatness!
 */
const BODY_GEO = (() => {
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

const CARD = new THREE.PlaneGeometry(1, 1);
const BLANK_TEX = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 2;
  return new THREE.CanvasTexture(c);
})();

class CanvasPool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];

  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void): Req {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }

  flush(): void {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) {
      const l = want.get(r.key);
      if (l) l.push(r);
      else want.set(r.key, [r]);
    }
    for (const [k, e] of this.live) {
      if (!want.has(k)) {
        this.live.delete(k);
        this.free.push(e);
      }
    }
    for (const [k, rs] of want) {
      let e = this.live.get(k);
      if (!e) {
        const r = rs[0];
        const i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, e.w, e.h);
        g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(k, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

type AngleView = "front" | "side" | "back";
const viewMem = new Map<string, AngleView>();

const pickView = (id: string, yaw: number, pos: V3, camPos: V3, forcedFacing?: -1 | 0 | 1): { view: AngleView; face: -1 | 0 | 1 } => {
  if (forcedFacing !== undefined) return { view: "front", face: forcedFacing };
  const vx = camPos[0] - pos[0], vz = camPos[2] - pos[2];
  const d = Math.hypot(vx, vz) || 1;
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const dotF = (fx * vx + fz * vz) / d;
  const dotR = (fz * vx - fx * vz) / d;
  const prev = viewMem.get(id);
  let view: AngleView = dotF < -0.45 ? "back" : Math.abs(dotF) <= 0.42 ? "side" : "front";
  // Hysteresis prevents 1-frame front/side/back flicker when curved camera orbits cross +/-0.42
  if (prev === "back" && dotF < -0.34) view = "back";
  else if (prev === "front" && dotF > 0.34) view = "front";
  else if (prev === "side" && dotF > -0.50 && dotF < 0.50) view = "side";
  viewMem.set(id, view);
  if (view !== "front") return { view, face: dotR >= 0 ? 1 : -1 };
  const face: -1 | 0 | 1 = dotR > 0.16 ? 1 : dotR < -0.16 ? -1 : 0;
  return { view: "front", face };
};

const makeShadowCardMat = () => {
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
    shader.fragmentShader = "uniform vec3 uPbrCharAmb;\n" + shader.fragmentShader.replace(
      "#include <lights_fragment_end>",
      `#include <lights_fragment_end>
       reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * 0.45 + diffuseColor.rgb * uPbrCharAmb;`,
    );
  };
  return mat;
};

type ActorSlot = {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  depthMat: THREE.MeshDepthMaterial;
  shadowCapsule: THREE.Mesh;
  blob: THREE.Mesh;
  r?: Req;
};
type FxSlot = { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; r?: Req };

export class PbrCastManager {
  readonly root = new THREE.Group();
  private pool = new CanvasPool();
  private actorSlots: ActorSlot[] = [];
  private fxSlots: FxSlot[] = [];
  private blobGeo = new THREE.PlaneGeometry(1, 1);
  private capsuleGeo = new THREE.CapsuleGeometry(0.17, 0.88, 4, 8);
  private capsuleMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  private blobMat = new THREE.MeshBasicMaterial({
    map: makeBlobTex(),
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
  });

  private ensureActor(i: number): ActorSlot {
    while (this.actorSlots.length <= i) {
      const mat = makeShadowCardMat();
      const depthMat = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: BLANK_TEX,
        alphaTest: 0.08,
      });
      const mesh = new THREE.Mesh(BODY_GEO, mat);
      mesh.customDepthMaterial = depthMat;
      mesh.renderOrder = 1;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;

      // Invisible 3D volume proxy casts crisp real shadows onto bed, sofa cushions & floor from any light angle!
      const shadowCapsule = new THREE.Mesh(this.capsuleGeo, this.capsuleMat);
      shadowCapsule.castShadow = true;
      shadowCapsule.receiveShadow = false;
      shadowCapsule.frustumCulled = false;

      const blob = new THREE.Mesh(this.blobGeo, this.blobMat);
      blob.rotation.x = -Math.PI / 2;
      blob.renderOrder = 0;
      blob.frustumCulled = false;
      this.root.add(mesh, shadowCapsule, blob);
      this.actorSlots.push({ mesh, mat, depthMat, shadowCapsule, blob });
    }
    return this.actorSlots[i];
  }

  private ensureFx(i: number): FxSlot {
    while (this.fxSlots.length <= i) {
      const mat = new THREE.MeshBasicMaterial({ map: BLANK_TEX, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(CARD, mat);
      mesh.frustumCulled = false;
      this.root.add(mesh);
      this.fxSlots.push({ mesh, mat });
    }
    return this.fxSlots[i];
  }

  sync(actors: ActorFrame[], fxs: FxFrame[], activeWorld: string, camPos: V3, sunPos: THREE.Vector3, pxHeight: number, frame = 0): void {
    const visibleActors = actors.filter((a) => a.world === activeWorld);
    const visibleFx = fxs.filter((fx) => fx.world === activeWorld);

    visibleActors.forEach((a, i) => {
      const slot = this.ensureActor(i);
      const sc = a.scale ?? 1;
      const seed = a.seed ?? 1;
      const posY = resolveAnchoredPosY(a.anchor, a.mode, a.outfit, sc, a.pos[1]);
      const resolvedPos: V3 = [a.pos[0], posY, a.pos[2]];
      let effYaw = a.yaw ?? 0;
      let autoLook: number | undefined;
      let autoLookY: number | undefined;
      if (a.lookAt) {
        const tx = a.lookAt[0] - resolvedPos[0];
        const tz = a.lookAt[2] - resolvedPos[2];
        const distXZ = Math.hypot(tx, tz);
        if (distXZ > 0.05) {
          const targetYaw = Math.atan2(tx, tz);
          if (a.yaw === undefined) effYaw = targetYaw;
          let dyaw = targetYaw - effYaw;
          while (dyaw > Math.PI) dyaw -= Math.PI * 2;
          while (dyaw < -Math.PI) dyaw += Math.PI * 2;
          autoLook = Math.max(-1, Math.min(1, dyaw / 0.85));
        }
        const eyeY = resolvedPos[1] + 1.48 * sc;
        const dy = a.lookAt[1] - eyeY;
        const dist3 = Math.max(0.4, Math.hypot(distXZ, dy));
        autoLookY = Math.max(-0.85, Math.min(0.85, -dy / (dist3 * 0.75)));
      }
      const { view, face } = pickView(`${a.world}|${a.id}`, effYaw, resolvedPos, camPos, a.facing);
      const camYaw = Math.atan2(camPos[0] - resolvedPos[0], camPos[2] - resolvedPos[2]);
      const talking = !!a.talk;
      // Frame-driven syllabic speech alternation (works even when standing still!)
      const talkAmt = talking ? (((Math.floor(frame / 4) + seed) % 3) === 0 ? 0 : 1) : 0;
      const breatheVal = a.breathe ?? Math.sin(frame * 0.085 + seed * 1.7);
      const autoBlink = a.blink !== undefined ? a.blink : ((frame + seed * 23) % (88 + (seed % 37))) < 3;
      const swingVal = a.swing ?? (talking && a.mode === "stand" ? Math.sin(frame * 0.22 + seed * 1.3) * 0.55 : 0);
      // Only nod/tilt when speaking or explicitly choreographed — zero aimless idle head-wag!
      const headTiltVal = (a.headTilt ?? 0) + (talking ? Math.sin(frame * 0.19 + seed * 2.1) * 2.4 : 0);
      const tiltVal = a.tilt ?? 0;
      const lookVal = a.look ?? autoLook ?? 0;
      const lookYVal = a.lookY ?? autoLookY ?? 0;
      const exprVal = talking && (!a.expr || a.expr === "smile" || a.expr === "curious")
        ? (talkAmt ? "curious" : "smile")
        : (a.expr ?? (talkAmt ? "curious" : "neutral"));

      const dist = Math.max(1.6, Math.hypot(camPos[0] - resolvedPos[0], camPos[1] - resolvedPos[1], camPos[2] - resolvedPos[2]));
      const k = Math.max(0.45, Math.min(1.6, (2.4 * pxHeight) / (dist * 1080)));
      const kw = Math.round(600 * k);
      const kh = Math.round(1000 * k);

      const cyc = ((a.phase ?? 0) % 1 + 1) % 1;
      const qPhase = Math.round(cyc * 30);
      const qSwing = Math.round(swingVal * 8);
      const qTilt = Math.round(headTiltVal * 4);
      const qBodyTilt = Math.round(tiltVal * 3);
      const qBreathe = Math.round(breatheVal * 4);
      const qSq = Math.round((a.squash ?? 0) * 16);
      const qLook = Math.round(lookVal * 6);
      const qLookY = Math.round(lookYVal * 6);
      const qWave = Math.round((a.wave ?? 0) * 6);
      const qSweat = Math.round((a.sweat ?? 0) * 4);
      const qBlink = autoBlink ? 1 : 0;
      const propId = Array.isArray(a.prop) ? `${a.prop[0]}_${Math.round(a.prop[1] * 8)}` : (a.prop ?? "");
      const vTag = view === "back" ? "B" : view === "side" ? "S" : "F";
      const key = `${a.id}|${vTag}|${face}|${a.mode}|${propId}|${exprVal}|${talkAmt}|${qBlink}|${qTilt}|${qBodyTilt}|${qBreathe}|${qSq}|${qLook}|${qLookY}|${qWave}|${qSweat}|${qSwing}|${qPhase}`;

      slot.r = this.pool.req(key, kw, kh, k, (p) => {
        if (view === "back") {
          bodyBack(p, a.outfit, {
            phase: a.phase ?? 0,
            mode: a.mode,
            tilt: tiltVal,
            headTilt: headTiltVal,
            squash: a.squash ?? 0,
            breathe: breatheVal,
            seed,
          });
        } else if (view === "side") {
          bodySide(p, a.outfit, {
            phase: a.phase ?? 0,
            mode: a.mode,
            expr: exprVal,
            blink: autoBlink,
            prop: a.prop,
            tilt: tiltVal,
            headTilt: headTiltVal,
            lookY: lookYVal,
            sweat: a.sweat ?? 0,
            swing: swingVal,
            breathe: breatheVal,
            seed,
          });
        } else {
          bodyFront(p, a.outfit, {
            phase: a.phase ?? 0,
            mode: a.mode,
            expr: exprVal,
            blink: autoBlink,
            prop: a.prop,
            facing: face,
            look: lookVal,
            lookY: lookYVal,
            tilt: tiltVal,
            headTilt: headTiltVal,
            squash: a.squash ?? 0,
            wave: a.wave,
            sweat: a.sweat ?? 0,
            swing: swingVal,
            breathe: breatheVal,
            seed,
          });
        }
      });

      slot.mesh.visible = true;
      slot.mesh.position.set(resolvedPos[0], resolvedPos[1], resolvedPos[2]);
      slot.mesh.rotation.y = camYaw;
      const sx = (view === "side" ? -face : 1) * sc;
      slot.mesh.scale.set(sx, sc, sc);

      const isSeated = a.mode === "bedSit" || a.mode === "sofaSit" || a.mode === "rest" || a.mode === "sleep" || a.mode === "despair";
      const hipH = hipHeightWorld(a.mode, a.outfit, sc);
      slot.shadowCapsule.visible = true;
      slot.shadowCapsule.position.set(
        resolvedPos[0],
        resolvedPos[1] + (isSeated ? hipH + 0.42 * sc : 0.78 * sc),
        resolvedPos[2],
      );
      slot.shadowCapsule.scale.set(sc, (isSeated ? 0.65 : 1.0) * sc, sc);

      const decalY = a.anchor ? SURFACES[a.anchor] : resolvedPos[1];
      const bs = (a.shadowScale ?? 1) * sc;
      slot.blob.visible = true;
      slot.blob.position.set(resolvedPos[0], decalY + 0.013, resolvedPos[2]);
      slot.blob.scale.set(0.92 * bs, 0.58 * bs, 1);
      slot.blob.position.x -= Math.sign(sunPos.x || 1) * 0.05;
    });

    for (let i = visibleActors.length; i < this.actorSlots.length; i++) {
      this.actorSlots[i].mesh.visible = false;
      this.actorSlots[i].shadowCapsule.visible = false;
      this.actorSlots[i].blob.visible = false;
    }

    visibleFx.forEach((fx, i) => {
      const slot = this.ensureFx(i);
      const qT = Math.round(fx.t01 * 18);
      const key = `fx|${fx.kind}|${qT}`;
      slot.r = this.pool.req(key, 240, 240, 0.8, (p) => {
        if (fx.kind === "sparkle") fxSparkle(p.g, fx.t01);
        else fxSweat(p.g, fx.t01);
      });
      slot.mesh.visible = true;
      slot.mesh.position.set(...fx.pos);
      slot.mesh.rotation.y = Math.atan2(camPos[0] - fx.pos[0], camPos[2] - fx.pos[2]);
      slot.mesh.scale.setScalar(fx.scale ?? 1.0);
    });

    for (let i = visibleFx.length; i < this.fxSlots.length; i++) {
      this.fxSlots[i].mesh.visible = false;
    }

    this.pool.flush();
    visibleActors.forEach((_, i) => {
      const s = this.actorSlots[i];
      if (s.r?.tex && s.mat.map !== s.r.tex) {
        s.mat.map = s.r.tex;
        s.mat.needsUpdate = true;
        s.depthMat.map = s.r.tex;
        s.depthMat.needsUpdate = true;
      }
    });
    visibleFx.forEach((_, i) => {
      const s = this.fxSlots[i];
      if (s.r?.tex && s.mat.map !== s.r.tex) {
        s.mat.map = s.r.tex;
        s.mat.needsUpdate = true;
      }
    });
  }
}

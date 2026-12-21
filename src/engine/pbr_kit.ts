/**
 * Reusable Soft-PBR 3D World Kit (`src/longform/pbr_base/pbr_kit.ts`).
 * Provides physical MeshStandardMaterial presets (satin wet asphalt, metallic chrome/brass,
 * emissive neon signs with Bloom glow, overhead catenary wires, detailed interior alcoves),
 * plus seamless upgrade of read-only `src/shared/kit/` props without Two-Tone / world InkPass outlines.
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { applyStylizedToon, type GraphicsProfile } from "./style_core";

let kitLowPolyGeometry = false;
let kitTextureScale = 1;
let kitAnisotropy = 2;

export function getKitTextureScale(): number {
  return kitTextureScale;
}

export function applyGraphicsProfileToKit(profile: Pick<GraphicsProfile, "lowPolyGeometry" | "textureScale" | "actorAnisotropy">): void {
  kitLowPolyGeometry = profile.lowPolyGeometry;
  kitTextureScale = Math.max(0.5, Math.min(1, profile.textureScale));
  kitAnisotropy = Math.max(1, profile.actorAnisotropy);
}

export function makeCanvasTex(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  opts: { srgb?: boolean; repeat?: [number, number] } = {},
): THREE.CanvasTexture {
  const { srgb = true, repeat } = opts;
  const sw = kitTextureScale < 1 ? Math.max(64, Math.round(w * kitTextureScale)) : w;
  const sh = kitTextureScale < 1 ? Math.max(64, Math.round(h * kitTextureScale)) : h;
  const c = document.createElement("canvas");
  c.width = sw;
  c.height = sh;
  const ctx = c.getContext("2d")!;
  if (sw !== w || sh !== h) {
    ctx.scale(sw / w, sh / h);
  }
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = kitAnisotropy;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.needsUpdate = true;
  return tex;
}

const noiseTexCache = new Map<string, THREE.CanvasTexture>();

export function clearPbrNoiseCache(): void {
  for (const tex of noiseTexCache.values()) {
    tex.dispose();
  }
  noiseTexCache.clear();
}

export function makeRoughnessNoiseTex(seed = 42, base = 138, streakAlpha = 0.42, repeat: [number, number] = [3, 3]): THREE.CanvasTexture {
  const key = `${seed}|${base}|${streakAlpha}|${repeat[0]}|${repeat[1]}|${kitTextureScale}`;
  const cached = noiseTexCache.get(key);
  if (cached) return cached;
  const tex = makeCanvasTex(
    512,
    512,
    (g, w, h) => {
      g.fillStyle = `rgb(${base},${base},${base})`;
      g.fillRect(0, 0, w, h);
      let s = (seed >>> 0) || 1;
      const rnd = () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };
      const count = Math.round(5500 * kitTextureScale * kitTextureScale);
      for (let i = 0; i < count; i++) {
        const v = Math.max(25, Math.min(240, Math.floor(70 + rnd() * 115)));
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 8, 2 + rnd() * 6);
      }
      const gr = g.createLinearGradient(0, h * 0.25, w, h * 0.75);
      gr.addColorStop(0, `rgba(40,40,40,${streakAlpha})`);
      gr.addColorStop(0.5, "rgba(185,185,185,0.12)");
      gr.addColorStop(1, `rgba(55,55,55,${streakAlpha})`);
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    },
    { srgb: false, repeat },
  );
  tex.userData.shared = true;
  noiseTexCache.set(key, tex);
  return tex;
}

export const pbrStd = (
  color: string,
  opts: {
    roughness?: number;
    metalness?: number;
    map?: THREE.Texture | null;
    roughnessMap?: THREE.Texture | null;
    bumpMap?: THREE.Texture | null;
    bumpScale?: number;
    envMapIntensity?: number;
    side?: THREE.Side;
    vertexColors?: boolean;
  } = {},
): THREE.MeshStandardMaterial | THREE.MeshLambertMaterial => {
  const roughness = opts.roughness ?? 0.65;
  const metalness = opts.metalness ?? 0.05;
  // Matte stylized world surfaces skip GGX microfacet BRDF & PMREM CubeUV IBL sampling (~2.5-3x cooler on mobile GPUs!)
  if (metalness <= 0.15 && roughness >= 0.5 && !opts.roughnessMap && !opts.bumpMap) {
    return applyStylizedToon(
      new THREE.MeshLambertMaterial({
        color,
        map: opts.map ?? null,
        side: opts.side ?? THREE.FrontSide,
        vertexColors: opts.vertexColors ?? false,
      }),
    );
  }
  return applyStylizedToon(
    new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      map: opts.map ?? null,
      roughnessMap: opts.roughnessMap ?? null,
      bumpMap: opts.bumpMap ?? null,
      bumpScale: opts.bumpScale ?? 0.015,
      envMapIntensity: opts.envMapIntensity ?? 0.65,
      side: opts.side ?? THREE.FrontSide,
      vertexColors: opts.vertexColors ?? false,
    }),
  );
};

export const pbrChrome = (color = "#d6dbe6", roughness = 0.24) =>
  applyStylizedToon(
    new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.68, envMapIntensity: 1.0 }),
    { shadeFloor: 0.36, rimBoost: 1.35, metalBand: true },
  );

export const pbrBrass = (color = "#dfa946", roughness = 0.28) =>
  applyStylizedToon(
    new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.58, envMapIntensity: 1.0 }),
    { shadeFloor: 0.38, rimBoost: 1.35, metalBand: true },
  );

export const pbrGold = (color = "#f2bf38", roughness = 0.20) => {
  if (kitLowPolyGeometry) {
    return applyStylizedToon(
      new THREE.MeshLambertMaterial({
        color,
        emissive: new THREE.Color("#6b4406"),
        emissiveIntensity: 0.24,
      }),
      { shadeFloor: 0.44, rimBoost: 1.35, metalBand: true },
    );
  }
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness: 0.92,
    clearcoat: 0.45,
    clearcoatRoughness: 0.14,
    emissive: new THREE.Color("#6b4406"),
    emissiveIntensity: 0.18,
    envMapIntensity: 1.45,
  });
};

/**
 * Tag a furniture mesh layer for intentional 2D-card sorting:
 * - `"behind"` (mattress, back cushion, sofa seat): `renderOrder = -1`, `depthWrite = false` so seated actor draws over it cleanly.
 * - `"front"` (blanket, sofa front apron, armrests, table edge): `renderOrder = 2`, normal `depthWrite = true` so it covers legs cleanly.
 */
export function tagRenderLayer(obj: THREE.Object3D, layer: "behind" | "front"): THREE.Object3D {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (layer === "behind") {
      mesh.renderOrder = -1;
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => {
          const c = m.clone();
          c.depthWrite = false;
          return c;
        });
      } else if (mesh.material) {
        const c = mesh.material.clone();
        c.depthWrite = false;
        mesh.material = c;
      }
    } else {
      mesh.renderOrder = 2;
    }
  });
  return obj;
}

/**
 * Raise/indent segmented cloth vertices around `(hipX, hipZ)` with a smooth Gaussian mound (for blankets)
 * or negative cushion dent (for sofas), storing original Y in `userData.baseY` so deformations stay clean.
 */
export function deformClothMound(
  geom: THREE.BufferGeometry,
  bumps: Array<{ x: number; z: number; peak?: number; sigma?: number }>,
): THREE.BufferGeometry {
  const pos = geom.attributes.position as THREE.BufferAttribute;
  let baseY = geom.userData.baseY as Float32Array | undefined;
  if (!baseY) {
    baseY = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) baseY[i] = pos.getY(i);
    geom.userData.baseY = baseY;
  }
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    const by = baseY[i];
    if (by > 0) {
      let dy = 0;
      for (const b of bumps) {
        const d = Math.hypot(vx - b.x, vz - b.z);
        const s = b.sigma ?? 0.35;
        dy += (b.peak ?? 0.16) * Math.exp(-(d * d) / (2 * s * s));
      }
      pos.setY(i, by + dy);
    }
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

export const pbrWetGround = (color = "#383e54", seed = 42, repeat: [number, number] = [3, 3]) =>
  pbrStd(color, {
    roughness: 0.56,
    metalness: 0.14,
    roughnessMap: makeRoughnessNoiseTex(seed, 138, 0.42, repeat),
    envMapIntensity: 0.85,
  });

export const pbrGlass = (
  color = "#d8e7f5",
  opts: { transmission?: number; roughness?: number; ior?: number; thickness?: number; seed?: number; opacity?: number } = {},
) =>
  new THREE.MeshPhysicalMaterial({
    color,
    roughness: opts.roughness ?? 0.14,
    ior: opts.ior ?? 1.5,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    roughnessMap: makeRoughnessNoiseTex(opts.seed ?? 91, 80, 0.52, [2, 2]),
    transparent: true,
    opacity: opts.opacity ?? 0.30,
    depthWrite: false,
    envMapIntensity: 1.55,
  });

export const pbrFabric = (
  color: string,
  opts: { roughness?: number; sheen?: number; sheenColor?: string; seed?: number; repeat?: [number, number]; bumpScale?: number } = {},
) => {
  const sheenCol = new THREE.Color(opts.sheenColor ?? "#ffffff").lerp(new THREE.Color(color), 0.35);
  const bump = makeRoughnessNoiseTex(opts.seed ?? 57, 130, 0.25, opts.repeat ?? [6, 6]);
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: opts.roughness ?? 0.88,
    metalness: 0.0,
    sheen: opts.sheen ?? 0.88,
    sheenRoughness: 0.65,
    sheenColor: sheenCol,
    bumpMap: bump,
    bumpScale: opts.bumpScale ?? 0.014,
    envMapIntensity: 0.55,
  });
};

export const pbrLacquer = (
  color: string,
  opts: { roughness?: number; clearcoat?: number; clearcoatRoughness?: number; map?: THREE.Texture | null; seed?: number } = {},
) =>
  new THREE.MeshPhysicalMaterial({
    color,
    roughness: opts.roughness ?? 0.38,
    metalness: 0.04,
    clearcoat: opts.clearcoat ?? 0.78,
    clearcoatRoughness: opts.clearcoatRoughness ?? 0.15,
    map: opts.map ?? null,
    roughnessMap: makeRoughnessNoiseTex(opts.seed ?? 73, 128, 0.30, [3, 3]),
    envMapIntensity: 1.05,
  });

export const pbrEmissiveSign = (tex: THREE.Texture, emissiveHex = "#ffdca8", emissiveIntensity = 0.78) =>
  new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: new THREE.Color(emissiveHex),
    emissiveIntensity,
    roughness: 0.30,
    metalness: 0.20,
  });

type EdgeOptions = { radius?: number; segments?: number; sharp?: boolean };

/** Roll just the visible edges inward. The original dimensions still define
 * collision surfaces and platforms. Preserve fine trim and low-cost geometry. */
export function propGeometry(w: number, h: number, d: number, opts: EdgeOptions = {}) {
  const size = Math.min(w, h, d);
  if (kitLowPolyGeometry || opts.sharp || opts.radius === 0 || size < .105) {
    return new THREE.BoxGeometry(w, h, d);
  }
  const radius = Math.min(size * .36, opts.radius ?? Math.min(.19, size * .21));
  if (radius < .015) return new THREE.BoxGeometry(w, h, d);
  // Spend the extra arc segments only on large, visible bevels.
  const segments = opts.segments ?? (radius >= .15 ? 2 : 1);
  return new RoundedBoxGeometry(w, h, d, segments, radius);
}

export function pbrBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  opts: EdgeOptions & { rx?: number; ry?: number; rz?: number; cast?: boolean; recv?: boolean } = {},
): THREE.Mesh {
  const geo = propGeometry(w, h, d, opts);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (opts.rx || opts.ry || opts.rz) m.rotation.set(opts.rx ?? 0, opts.ry ?? 0, opts.rz ?? 0);
  m.castShadow = opts.cast ?? true;
  m.receiveShadow = opts.recv ?? true;
  parent.add(m);
  return m;
}

export function pbrCyl(
  parent: THREE.Object3D,
  rt: number,
  rb: number,
  h: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  opts: { seg?: number; rx?: number; ry?: number; rz?: number; cast?: boolean; recv?: boolean } = {},
): THREE.Mesh {
  const baseSeg = opts.seg ?? 16;
  const seg = kitLowPolyGeometry ? Math.min(baseSeg, Math.max(8, Math.round(baseSeg * .65)))
    : Math.max(rt + rb > .8 ? 16 : 10, baseSeg);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  if (opts.rx || opts.ry || opts.rz) m.rotation.set(opts.rx ?? 0, opts.ry ?? 0, opts.rz ?? 0);
  m.castShadow = opts.cast ?? true;
  m.receiveShadow = opts.recv ?? true;
  parent.add(m);
  return m;
}

export function addCatenaryWire(
  parent: THREE.Object3D,
  p0: [number, number, number],
  p1: [number, number, number],
  sag = 0.35,
  radius = 0.008,
  color = "#1e1b28",
): THREE.Mesh {
  const mid = new THREE.Vector3((p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5 - sag, (p0[2] + p1[2]) * 0.5);
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...p0), mid, new THREE.Vector3(...p1));
  const mesh = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 18, radius, 5, false),
    new THREE.MeshLambertMaterial({ color }),
  );
  parent.add(mesh);
  return mesh;
}

export function addPbrPointLight(
  parent: THREE.Object3D,
  color: string,
  intensity: number,
  distance: number,
  x: number,
  y: number,
  z: number,
  decay = 1.5,
): THREE.PointLight {
  const pt = new THREE.PointLight(color, intensity, distance, decay);
  pt.position.set(x, y, z);
  pt.castShadow = false;
  parent.add(pt);
  return pt;
}

export function addPbrSpotLight(
  parent: THREE.Object3D,
  color: string,
  intensity: number,
  distance: number,
  x: number,
  y: number,
  z: number,
  tx: number,
  ty: number,
  tz: number,
  opts: { angle?: number; penumbra?: number; castShadow?: boolean; decay?: number } = {},
): THREE.SpotLight {
  const sp = new THREE.SpotLight(color, intensity, distance, opts.angle ?? 0.62, opts.penumbra ?? 0.68, opts.decay ?? 1.4);
  sp.position.set(x, y, z);
  sp.target.position.set(tx, ty, tz);
  if (opts.castShadow) {
    sp.castShadow = true;
    sp.shadow.mapSize.set(512, 512);
    sp.shadow.bias = -0.0006;
    sp.shadow.normalBias = 0.02;
  }
  parent.add(sp, sp.target);
  return sp;
}

export function addLightCone(
  parent: THREE.Object3D,
  color: string,
  radiusTop: number,
  radiusBot: number,
  length: number,
  opacity = 0.16,
): THREE.Mesh {
  const tex = makeCanvasTex(64, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, "rgba(255,255,255,0.0)");
    gr.addColorStop(0.18, "rgba(255,255,255,0.72)");
    gr.addColorStop(0.65, "rgba(255,255,255,0.25)");
    gr.addColorStop(1, "rgba(255,255,255,0.0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
  const mat = new THREE.MeshBasicMaterial({
    color,
    alphaMap: tex,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const geo = new THREE.CylinderGeometry(radiusTop, radiusBot, length, 18, 1, true);
  geo.translate(0, -length * 0.5, 0);
  const mesh = new THREE.Mesh(geo, mat);
  parent.add(mesh);
  return mesh;
}

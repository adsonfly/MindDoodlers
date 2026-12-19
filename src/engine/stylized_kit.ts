/**
 * Stylized Reference Material Shader, Hand-Painted Low-Frequency Textures & 3D Architecture Kit
 * (`src/engine/stylized_kit.ts`).
 *
 * Implements the reference look from `references/reports/textures.md` & `lighting.md`:
 *  - Stylized two-tone cel/painted lighting with colored shadows (warm day, violet dusk, indigo night)
 *  - Painted matcap-style specular bands for brass/iron machinery
 *  - Clean flat-painted textures with crisp ink-style seams, sunlit lips, knots, nails & V-tufts
 *  - Detailed half-timbered gabled cottages, layered stylized foliage trees, iron-banded chests,
 *    3-tone puffy NOINK clouds, and hazy distant floating cliff spires
 */
import * as THREE from "three";
import { STYLE_UNIFORMS, applyStylizedToon, markNoInk } from "./style_core";
import { getKitTextureScale, makeCanvasTex, pbrBox, pbrBrass, pbrCyl, pbrStd } from "./pbr_kit";
import { BoundedAssetCache } from "./performanceManager";

export { applyStylizedToon };

const stylizedTexCache = new BoundedAssetCache<THREE.CanvasTexture>(24);

function cachedStylizedTex(key: string, factory: () => THREE.CanvasTexture): THREE.CanvasTexture {
  const fullKey = `${key}@s${getKitTextureScale()}`;
  return stylizedTexCache.getOrCreate(
    fullKey,
    () => {
      const tex = factory();
      tex.userData.shared = true;
      return tex;
    },
    (evicted) => evicted.dispose(),
  );
}

/** Dispose all cached shared procedural textures (call on full renderer teardown). */
export function clearStylizedTextureCache(): void {
  stylizedTexCache.clear((tex) => tex.dispose());
}

export function getStylizedTextureCacheStats() {
  return stylizedTexCache.stats;
}

/** Painted matcap-sheen metallic material for Ancient Machine gears, pipes, and Tower brass. */
export function makePaintedMetalMat(color = "#dfa946", _roughness = 0.32): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ color });
  return applyStylizedToon(mat, { shadeFloor: 0.36, rimBoost: 1.35, metalBand: true });
}

// =========================================================================
// HAND-PAINTED LOW-FREQUENCY REFERENCE TEXTURES (`references/reports/textures.md`)
// =========================================================================

/** Clean hand-painted wood planks with crisp 4px dark gaps, sunlit top lip, shaded bottom lip, knots & nails. */
export function texPaintedPlanks(
  base = "#c98b4e",
  alt = "#b97b3f",
  gap = "#2a1912",
  seed = 17,
  repeat: [number, number] = [3, 3],
): THREE.CanvasTexture {
  return cachedStylizedTex(`planks|${base}|${alt}|${gap}|${seed}|${repeat[0]}x${repeat[1]}`, () =>
    makeCanvasTex(
      512,
      512,
      (g, w, h) => {
        g.fillStyle = base;
        g.fillRect(0, 0, w, h);
        let s = seed >>> 0;
        const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

        const rows = 6;
        const rh = h / rows;
        for (let r = 0; r < rows; r++) {
          const y0 = r * rh;
          // Subtle per-plank flat color variation (clean painted field, no dirty noise)
          g.fillStyle = r % 2 === 0 ? base : alt;
          g.fillRect(0, y0, w, rh);
          if (rnd() > 0.55) {
            g.fillStyle = "rgba(255, 232, 195, 0.12)";
            g.fillRect(0, y0, w, rh);
          }

          // Sunlit top bevel lip & shaded bottom lip
          g.fillStyle = "rgba(255, 240, 205, 0.34)";
          g.fillRect(0, y0 + 4, w, 4);
          g.fillStyle = "rgba(48, 26, 16, 0.22)";
          g.fillRect(0, y0 + rh - 6, w, 4);

          // Sparse crisp painted wood grain sweeps (2-3 clean lines per plank)
          g.strokeStyle = "rgba(72, 42, 24, 0.26)";
          g.lineWidth = 2;
          for (let k = 0; k < 3; k++) {
            const gy = y0 + 16 + k * (rh * 0.26) + (rnd() - 0.5) * 6;
            g.beginPath();
            g.moveTo(0, gy);
            g.bezierCurveTo(w * 0.33, gy + (rnd() - 0.5) * 10, w * 0.66, gy + (rnd() - 0.5) * 10, w, gy);
            g.stroke();
          }

          // Occasional painted knot oval
          if (rnd() > 0.45) {
            const kx = 70 + rnd() * (w - 140);
            const ky = y0 + rh * (0.35 + rnd() * 0.3);
            g.strokeStyle = "rgba(62, 34, 20, 0.36)";
            g.lineWidth = 2.2;
            g.beginPath();
            g.ellipse(kx, ky, 16, 6, 0, 0, Math.PI * 2);
            g.stroke();
            g.beginPath();
            g.ellipse(kx, ky, 7, 3, 0, 0, Math.PI * 2);
            g.stroke();
          }

          // Crisp 4px plank seam + staggered vertical butt joint + iron nail dots
          g.fillStyle = gap;
          g.fillRect(0, y0, w, 4);
          const splitX = Math.round(((r * 179 + 110) % (w - 90)) + 45);
          g.fillRect(splitX, y0, 4, rh);
          g.fillStyle = "rgba(38, 24, 20, 0.72)";
          for (const nx of [splitX - 14, splitX + 18]) {
            g.beginPath();
            g.arc(nx, y0 + 18, 3.2, 0, Math.PI * 2);
            g.arc(nx, y0 + rh - 18, 3.2, 0, Math.PI * 2);
            g.fill();
          }
        }
      },
      { repeat },
    ),
  );
}

/** Bright warm ashlar stonework (`#ddd0bf` / `#cfc1ae`) with crisp painted mortar lines (`short13` / `short19`). */
export function texAshlarStone(
  light = "#e2d6c4",
  mid = "#cfc0ab",
  mortar = "#4f4640",
  seed = 44,
  repeat: [number, number] = [3, 3],
): THREE.CanvasTexture {
  return cachedStylizedTex(`ashlar|${light}|${mid}|${mortar}|${seed}|${repeat[0]}x${repeat[1]}`, () =>
    makeCanvasTex(
      512,
      512,
      (g, w, h) => {
        g.fillStyle = mortar;
        g.fillRect(0, 0, w, h);
        let s = seed >>> 0;
        const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

        const rows = 6;
        const rh = h / rows;
        for (let r = 0; r < rows; r++) {
          let x = r % 2 === 0 ? 0 : -48;
          while (x < w) {
            const bw = 96 + Math.floor(rnd() * 44);
            g.fillStyle = rnd() > 0.45 ? light : mid;
            g.beginPath();
            g.roundRect(x + 3, r * rh + 3, bw - 6, rh - 6, 5);
            g.fill();

            // Sunlit top highlight strip & soft shaded bottom edge
            g.fillStyle = "rgba(255, 252, 244, 0.36)";
            g.fillRect(x + 6, r * rh + 5, bw - 12, 4);
            g.fillStyle = "rgba(62, 54, 68, 0.16)";
            g.fillRect(x + 6, (r + 1) * rh - 9, bw - 12, 4);

            x += bw;
          }
        }
      },
      { repeat },
    ),
  );
}

/** Hand-lined overlapping terracotta or slate-blue scalloped roof tiles (`short13`). */
export function texTerracottaRoof(
  base = "#cf5c40",
  shade = "#b24730",
  line = "#2c1816",
  repeat: [number, number] = [3, 3],
): THREE.CanvasTexture {
  return cachedStylizedTex(`roof|${base}|${shade}|${line}|${repeat[0]}x${repeat[1]}`, () =>
    makeCanvasTex(
      512,
      512,
      (g, w, h) => {
        g.fillStyle = base;
        g.fillRect(0, 0, w, h);
        const rows = 8;
        const cols = 8;
        const rh = h / rows;
        const cw = w / cols;

        for (let r = 0; r < rows; r++) {
          const y0 = r * rh;
          const xOff = (r % 2) * (cw * 0.5);
          for (let c = -1; c <= cols; c++) {
            const x0 = c * cw + xOff;
            g.fillStyle = (c + r) % 3 === 0 ? shade : base;
            g.beginPath();
            g.moveTo(x0, y0);
            g.lineTo(x0 + cw, y0);
            g.lineTo(x0 + cw, y0 + rh * 0.72);
            g.quadraticCurveTo(x0 + cw * 0.5, y0 + rh * 1.08, x0, y0 + rh * 0.72);
            g.closePath();
            g.fill();

            // Crisp ink tile seam
            g.strokeStyle = line;
            g.lineWidth = 3;
            g.stroke();

            // Subtle sunlit rim on tile crown
            g.strokeStyle = "rgba(255, 232, 200, 0.28)";
            g.lineWidth = 2;
            g.beginPath();
            g.moveTo(x0 + 6, y0 + 6);
            g.lineTo(x0 + cw - 6, y0 + 6);
            g.stroke();
          }
        }
      },
      { repeat },
    ),
  );
}

/** Crisp medieval half-timbered plaster wall (`short13` style). */
export function texTimberPlaster(
  plaster = "#f6ebd6",
  beam = "#754728",
  ink = "#241720",
): THREE.CanvasTexture {
  return cachedStylizedTex(`timber|${plaster}|${beam}|${ink}`, () =>
    makeCanvasTex(512, 512, (g, w, h) => {
      g.fillStyle = plaster;
      g.fillRect(0, 0, w, h);
      // Subtle sunlit plaster patch warmth
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, "rgba(255,252,240,0.22)");
      gr.addColorStop(1, "rgba(180,152,126,0.22)");
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);

      // Stone plinth at base
      g.fillStyle = "#b8ab9a";
      g.fillRect(0, h - 86, w, 86);

      // Timber beams (posts, sill, header, diagonal braces)
      const drawBeam = (x: number, y: number, bw: number, bh: number) => {
        g.fillStyle = beam;
        g.fillRect(x, y, bw, bh);
        g.strokeStyle = ink;
        g.lineWidth = 4;
        g.strokeRect(x, y, bw, bh);
      };
      drawBeam(0, 0, w, 30);
      drawBeam(0, h - 102, w, 24);
      drawBeam(0, h * 0.46, w, 24);
      drawBeam(0, 0, 32, h - 86);
      drawBeam(w - 32, 0, 32, h - 86);
      drawBeam(w * 0.5 - 14, 0, 28, h - 86);

      // Diagonal timber cross-braces in lower corners
      g.strokeStyle = beam;
      g.lineWidth = 20;
      g.beginPath();
      g.moveTo(26, h - 98);
      g.lineTo(w * 0.28, h * 0.48);
      g.moveTo(w - 26, h - 98);
      g.lineTo(w * 0.72, h * 0.48);
      g.stroke();
      g.strokeStyle = ink;
      g.lineWidth = 3.5;
      g.beginPath();
      g.moveTo(16, h - 98);
      g.lineTo(w * 0.28 - 10, h * 0.48);
      g.moveTo(36, h - 98);
      g.lineTo(w * 0.28 + 10, h * 0.48);
      g.stroke();
    }),
  );
}

/** Broad-patch lush painted grass (`#71b038`) with crisp V-tufts and sparse wild daisies (`textures.md`, `short13`). */
export function texPaintedGrass(
  base = "#6fb03b",
  lightPatch = "#84c448",
  darkPatch = "#56912c",
  seed = 109,
  repeat: [number, number] = [4, 4],
): THREE.CanvasTexture {
  return cachedStylizedTex(`grass|${base}|${lightPatch}|${darkPatch}|${seed}|${repeat[0]}x${repeat[1]}`, () =>
    makeCanvasTex(
      512,
      512,
      (g, w, h) => {
        g.fillStyle = base;
        g.fillRect(0, 0, w, h);
        let s = seed >>> 0;
        const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

        // Broad low-frequency sunlit & shaded meadow patches (zero noisy grain)
        for (let i = 0; i < 24; i++) {
          g.fillStyle = i % 2 === 0 ? lightPatch : darkPatch;
          g.globalAlpha = 0.32;
          g.beginPath();
          g.ellipse(rnd() * w, rnd() * h, 42 + rnd() * 72, 26 + rnd() * 48, rnd() * Math.PI, 0, Math.PI * 2);
          g.fill();
        }
        g.globalAlpha = 1;

        // Crisp hand-painted V-tufts
        g.strokeStyle = "#3b6e22";
        g.lineWidth = 3;
        g.lineCap = "round";
        for (let i = 0; i < 64; i++) {
          const tx = 14 + rnd() * (w - 28);
          const ty = 18 + rnd() * (h - 24);
          const sz = 7 + rnd() * 6;
          g.beginPath();
          g.moveTo(tx - sz * 0.7, ty - sz);
          g.lineTo(tx, ty);
          g.lineTo(tx + sz * 0.7, ty - sz * 0.9);
          g.moveTo(tx, ty);
          g.lineTo(tx + (rnd() - 0.5) * 4, ty - sz * 1.15);
          g.stroke();
        }

        // Sparse tiny cream & yellow meadow wildflowers
        for (let i = 0; i < 16; i++) {
          const fx = 12 + rnd() * (w - 24);
          const fy = 12 + rnd() * (h - 24);
          g.fillStyle = i % 3 === 0 ? "#fde047" : "#fff9e6";
          g.beginPath();
          g.arc(fx, fy, 3.6, 0, Math.PI * 2);
          g.fill();
        }
      },
      { repeat },
    ),
  );
}

/** Stylized water texture with clean cerulean base and crisp horizontal white wave glints (`short01` / `short12`). */
export function texStylizedWater(
  base = "#2d9ad4",
  deep = "#1d7cb8",
  repeat: [number, number] = [3, 6],
): THREE.CanvasTexture {
  // Unshared because river & waterfall meshes animate `.offset` independently every frame
  return makeCanvasTex(
    512,
    512,
    (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, deep);
      gr.addColorStop(0.5, base);
      gr.addColorStop(1, deep);
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);

      // Clean horizontal wave troughs & crisp white surface glints
      for (let i = 0; i < 34; i++) {
        const x = (i * 89) % (w - 70);
        const y = (i * 47) % (h - 14);
        const len = 36 + (i % 4) * 18;
        g.fillStyle = i % 3 === 0 ? "rgba(255, 255, 255, 0.65)" : "rgba(186, 242, 255, 0.38)";
        g.beginPath();
        g.roundRect(x, y, len, 4.5, 3);
        g.fill();
      }
    },
    { repeat },
  );
}

/** 3-tone painted puffy cloud sprite with bright cream crown and cool lavender underside (`depth.md`, `short04`). */
export function texPuffyCloud(): THREE.CanvasTexture {
  return cachedStylizedTex("puffy_cloud", () =>
    makeCanvasTex(512, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const drawPuffs = (ox: number, oy: number, col: string) => {
        g.fillStyle = col;
        const puffs: [number, number, number][] = [
          [120, 152, 54],
          [192, 118, 72],
          [278, 108, 82],
          [362, 134, 62],
          [412, 162, 42],
          [150, 168, 52],
          [258, 168, 62],
          [345, 170, 52],
        ];
        for (const [x, y, r] of puffs) {
          g.beginPath();
          g.arc(x + ox, y + oy, r, 0, Math.PI * 2);
          g.fill();
        }
        g.fillRect(110 + ox, 154 + oy, 304, 52);
      };
      // Underside cool lavender shadow -> soft cream mid -> bright sunlit crown
      drawPuffs(0, 10, "#c8d2ec");
      drawPuffs(0, 2, "#eef4fc");
      drawPuffs(0, -6, "#ffffff");
    }),
  );
}

// =========================================================================
// PER-WORLD SHARED MATERIAL POOL (prevents duplicate CanvasTextures & enables mesh batching)
// =========================================================================

export interface StylizedPool {
  cottageWall?: THREE.Material;
  roofTerracotta?: THREE.Material;
  roofSlate?: THREE.Material;
  cottageStone?: THREE.Material;
  cottageDoor?: THREE.Material;
  cottageBrass?: THREE.Material;
  shutterSlate?: THREE.Material;
  shutterGreen?: THREE.Material;
  awningMats: Map<string, THREE.Material>;
  treeBark?: THREE.Material;
  leafMats: Map<string, THREE.Material>;
  chestWood?: THREE.Material;
  chestIron?: THREE.Material;
  chestGold?: THREE.Material;
  contactShadowMat?: THREE.Material;
  inkHullMat?: THREE.Material;
}

export function createStylizedPool(): StylizedPool {
  return {
    awningMats: new Map(),
    leafMats: new Map(),
  };
}

let sharedContactTex: THREE.CanvasTexture | null = null;
function getSharedContactTex(): THREE.CanvasTexture {
  if (!sharedContactTex) {
    sharedContactTex = makeCanvasTex(96, 96, (g) => {
      g.clearRect(0, 0, 96, 96);
      const gr = g.createRadialGradient(48, 48, 6, 48, 48, 46);
      gr.addColorStop(0, "rgba(22, 16, 38, 0.56)");
      gr.addColorStop(0.55, "rgba(22, 16, 38, 0.22)");
      gr.addColorStop(1, "rgba(22, 16, 38, 0.0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 96, 96);
    });
    sharedContactTex.generateMipmaps = false;
    sharedContactTex.minFilter = THREE.LinearFilter;
    sharedContactTex.userData.shared = true;
  }
  return sharedContactTex;
}

let sharedGlowTex: THREE.CanvasTexture | null = null;
function getSharedGlowTex(): THREE.CanvasTexture {
  if (!sharedGlowTex) {
    sharedGlowTex = makeCanvasTex(96, 96, (g) => {
      g.clearRect(0, 0, 96, 96);
      const gr = g.createRadialGradient(48, 48, 2, 48, 48, 46);
      gr.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      gr.addColorStop(0.32, "rgba(255, 255, 255, 0.45)");
      gr.addColorStop(0.7, "rgba(255, 255, 255, 0.12)");
      gr.addColorStop(1, "rgba(255, 255, 255, 0.0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 96, 96);
    });
    sharedGlowTex.generateMipmaps = false;
    sharedGlowTex.minFilter = THREE.LinearFilter;
    sharedGlowTex.userData.shared = true;
  }
  return sharedGlowTex;
}

/** Add a soft ground-contact AO shadow disc so props feel planted even when real-time shadows are off on mobile. */
export function addContactShadowDisc(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  radius = 1.0,
  pool?: StylizedPool,
): THREE.Mesh {
  const mat =
    pool?.contactShadowMat ??
    (() => {
      const m = new THREE.MeshBasicMaterial({
        map: getSharedContactTex(),
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      if (pool) pool.contactShadowMat = m;
      return m;
    })();
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.set(x, y + 0.015, z);
  disc.renderOrder = 0;
  markNoInk(disc);
  parent.add(disc);
  return disc;
}

/** Add a mobile-cheap BackSide inverted-hull plum ink outline around a hero prop mesh. */
export function addInkHull(srcMesh: THREE.Mesh, thicknessScale = 1.05, pool?: StylizedPool): THREE.Mesh {
  const mat =
    pool?.inkHullMat ??
    (() => {
      const m = new THREE.MeshBasicMaterial({
        color: "#241726",
        side: THREE.BackSide,
      });
      if (pool) pool.inkHullMat = m;
      return m;
    })();
  const hull = new THREE.Mesh(srcMesh.geometry.clone(), mat);
  hull.position.copy(srcMesh.position);
  hull.rotation.copy(srcMesh.rotation);
  hull.scale.copy(srcMesh.scale).multiplyScalar(thicknessScale);
  hull.castShadow = false;
  hull.receiveShadow = false;
  markNoInk(hull);
  srcMesh.parent?.add(hull);
  return hull;
}

/** Add a soft additive radial glow billboard for mobile Bloom parity around flowers, orbs, lanterns & relays. */
export function addGlowHalo(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  colorHex: string,
  size = 1.8,
  opacity = 0.65,
): THREE.Sprite {
  const mat = new THREE.SpriteMaterial({
    map: getSharedGlowTex(),
    color: colorHex,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sp = new THREE.Sprite(mat);
  sp.position.set(x, y, z);
  sp.scale.set(size, size, 1);
  markNoInk(sp);
  parent.add(sp);
  return sp;
}

export interface GrassPatchRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y?: number;
  /** Optional exclusion box (e.g. cobble path) where grass won't spawn */
  avoidX?: [number, number];
}

/**
 * Scatter stylized 3D wind-swaying grass tufts & colorful meadow wildflowers in 2 InstancedMesh draw calls!
 */
export function addStylizedGrassField(
  parent: THREE.Object3D,
  patches: GrassPatchRect[],
  opts: { count?: number; flowerCount?: number; seed?: number } = {},
): void {
  const tuftCount = opts.count ?? 180;
  const flowerCount = opts.flowerCount ?? 48;
  let s = ((opts.seed ?? 77) * 9301 + 49297) >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

  const samplePoint = (): [number, number, number] | null => {
    for (let tries = 0; tries < 8; tries++) {
      const p = patches[Math.floor(rnd() * patches.length)];
      const x = p.minX + rnd() * (p.maxX - p.minX);
      const z = p.minZ + rnd() * (p.maxZ - p.minZ);
      if (p.avoidX && x >= p.avoidX[0] && x <= p.avoidX[1]) continue;
      return [x, p.y ?? 0, z];
    }
    return null;
  };

  // Sculpted 3-blade stylized grass tuft geometry with dark-root -> sunny-tip vertex colors
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const rootCol = new THREE.Color("#3b7324");
  const tipCol = new THREE.Color("#9be05a");
  const bladeAngles = [0, 2.094, 4.188];

  for (const ang of bladeAngles) {
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const lean = 0.08;
    const h = 0.34;
    const w = 0.075;
    const p0 = [-sa * w + ca * 0.03, 0, ca * w + sa * 0.03];
    const p1 = [sa * w + ca * 0.03, 0, -ca * w + sa * 0.03];
    const p2 = [ca * (0.03 + lean), h, sa * (0.03 + lean)];
    positions.push(...p0, ...p1, ...p2);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    colors.push(rootCol.r, rootCol.g, rootCol.b, rootCol.r, rootCol.g, rootCol.b, tipCol.r, tipCol.g, tipCol.b);
  }
  const tuftGeo = new THREE.BufferGeometry();
  tuftGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  tuftGeo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  tuftGeo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));

  const tuftMat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  applyStylizedToon(tuftMat, { shadeFloor: 0.52, rimBoost: 0.7 });
  const prevGrassCompile = tuftMat.onBeforeCompile;
  tuftMat.onBeforeCompile = (shader, renderer) => {
    prevGrassCompile?.(shader, renderer);
    shader.uniforms.uWindTime = STYLE_UNIFORMS.uWindTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uWindTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float tipW = smoothstep(0.05, 0.34, position.y);
        vec4 instW = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sway = sin(uWindTime * 2.4 + instW.x * 0.7 + instW.z * 0.55) * 0.09 * tipW;
        transformed.x += sway;
        transformed.z += sway * 0.55;`,
      );
  };
  tuftMat.customProgramCacheKey = () => "stylized_toon_grass_wind";

  const grassInst = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  grassInst.castShadow = false;
  grassInst.receiveShadow = true;
  markNoInk(grassInst);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let placed = 0;
  for (let i = 0; i < tuftCount; i++) {
    const pt = samplePoint();
    if (!pt) continue;
    dummy.position.set(pt[0], pt[1], pt[2]);
    dummy.rotation.set(0, rnd() * Math.PI * 2, 0);
    const sc = 0.75 + rnd() * 0.65;
    dummy.scale.set(sc, sc * (0.85 + rnd() * 0.45), sc);
    dummy.updateMatrix();
    grassInst.setMatrixAt(placed, dummy.matrix);
    tint.setHSL(0.25 + (rnd() - 0.5) * 0.04, 0.62, 0.48 + rnd() * 0.1);
    grassInst.setColorAt(placed, tint);
    placed++;
  }
  grassInst.count = placed;
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  parent.add(grassInst);

  if (flowerCount > 0) {
    const flGeo = new THREE.OctahedronGeometry(0.09, 0);
    const flMat = new THREE.MeshLambertMaterial({ color: "#ffffff" });
    applyStylizedToon(flMat, { shadeFloor: 0.6, rimBoost: 1.0 });
    const flInst = new THREE.InstancedMesh(flGeo, flMat, flowerCount);
    markNoInk(flInst);
    const palette = ["#fef08a", "#ffffff", "#bae6fd", "#fda4af"];
    let fPlaced = 0;
    for (let i = 0; i < flowerCount; i++) {
      const pt = samplePoint();
      if (!pt) continue;
      dummy.position.set(pt[0], pt[1] + 0.18, pt[2]);
      dummy.rotation.set(rnd() * 0.3, rnd() * Math.PI * 2, rnd() * 0.3);
      dummy.scale.set(1.0, 0.55, 1.0);
      dummy.updateMatrix();
      flInst.setMatrixAt(fPlaced, dummy.matrix);
      tint.set(palette[i % palette.length]);
      flInst.setColorAt(fPlaced, tint);
      fPlaced++;
    }
    flInst.count = fPlaced;
    flInst.instanceMatrix.needsUpdate = true;
    if (flInst.instanceColor) flInst.instanceColor.needsUpdate = true;
    parent.add(flInst);
  }
}

// =========================================================================
// DETAILED REFERENCE 3D ARCHITECTURE & PROPS (`short12`, `short13`, `short19`)
// =========================================================================

/**
 * Handcrafted half-timbered village cottage (`short13` reference architecture):
 * Overhanging pitched gabled roof (tiled), ridge beam, framed recessed windows with diagonal glass glints,
 * painted shutters, striped cloth awning, timber door with iron handle, and stone chimney!
 */
export function addReferenceCottage(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  ry: number,
  opts: {
    roofColor?: "terracotta" | "slate";
    awningColor?: string;
    winMat: THREE.Material;
    woodMat?: THREE.Material;
    pool?: StylizedPool;
  },
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  const pool = opts.pool;

  const wallMat =
    pool?.cottageWall ??
    (() => {
      const m = pbrStd("#ffffff", { map: texTimberPlaster(), roughness: 0.85 });
      if (pool) pool.cottageWall = m;
      return m;
    })();

  const isSlate = opts.roofColor === "slate";
  const roofMat =
    (isSlate ? pool?.roofSlate : pool?.roofTerracotta) ??
    (() => {
      const roofTex = isSlate
        ? texTerracottaRoof("#4272a3", "#325b85", "#192536", [3, 2])
        : texTerracottaRoof("#cf5c40", "#b24730", "#2c1816", [3, 2]);
      const m = pbrStd("#ffffff", { map: roofTex, roughness: 0.78 });
      if (pool) {
        if (isSlate) pool.roofSlate = m;
        else pool.roofTerracotta = m;
      }
      return m;
    })();

  const trimMat = opts.woodMat ?? pbrStd("#6e4326", { roughness: 0.8 });

  const stoneMat =
    pool?.cottageStone ??
    (() => {
      const m = pbrStd("#ffffff", { map: texAshlarStone("#dcd0be", "#c8baa6", "#584f48", 51, [2, 1]), roughness: 0.85 });
      if (pool) pool.cottageStone = m;
      return m;
    })();

  const shutterMat =
    (isSlate ? pool?.shutterSlate : pool?.shutterGreen) ??
    (() => {
      const m = pbrStd(isSlate ? "#3b6e8c" : "#3f7d58", { roughness: 0.8 });
      if (pool) {
        if (isSlate) pool.shutterSlate = m;
        else pool.shutterGreen = m;
      }
      return m;
    })();

  const doorMat =
    pool?.cottageDoor ??
    (() => {
      const m = pbrStd("#8c5630", { roughness: 0.78 });
      if (pool) pool.cottageDoor = m;
      return m;
    })();

  const knobMat =
    pool?.cottageBrass ??
    (() => {
      const m = pbrBrass("#f0c448", 0.28);
      if (pool) pool.cottageBrass = m;
      return m;
    })();

  // Stone foundation plinth
  pbrBox(g, 3.6, 0.42, 3.2, stoneMat, 0, 0.21, 0, { radius: 0.04 });
  // Half-timbered main wall body
  pbrBox(g, 3.35, 2.35, 2.95, wallMat, 0, 1.55, 0, { radius: 0.04 });

  // Overhanging Pitched Gabled Roof (extruded triangular prism + two tiled slope slabs!)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-1.7, 0);
  gableShape.lineTo(1.7, 0);
  gableShape.lineTo(0, 1.48);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 2.92, bevelEnabled: false });
  gableGeo.translate(0, 0, -1.46);
  const gableMesh = new THREE.Mesh(gableGeo, wallMat);
  gableMesh.position.set(0, 2.7, 0);
  gableMesh.castShadow = true;
  gableMesh.receiveShadow = true;
  g.add(gableMesh);

  // Two overlapping pitched roof planes with generous eaves
  const slopeLen = 2.38;
  const slopeAngle = Math.atan2(1.48, 1.7);
  pbrBox(g, slopeLen, 0.16, 3.55, roofMat, -0.96, 3.42, 0, { rz: slopeAngle, radius: 0.03 });
  pbrBox(g, slopeLen, 0.16, 3.55, roofMat, 0.96, 3.42, 0, { rz: -slopeAngle, radius: 0.03 });
  // Ridge cap beam
  pbrBox(g, 0.24, 0.22, 3.66, trimMat, 0, 4.22, 0, { radius: 0.03 });

  // Stone chimney with top cap
  pbrBox(g, 0.52, 1.35, 0.52, stoneMat, 0.92, 3.85, -0.55, { radius: 0.04 });
  pbrBox(g, 0.64, 0.14, 0.64, trimMat, 0.92, 4.54, -0.55, { radius: 0.02 });

  // Timber Door + Frame + Brass Knob
  pbrBox(g, 0.88, 1.52, 0.14, trimMat, 0, 1.15, 1.48, { radius: 0.03 });
  pbrBox(g, 0.7, 1.38, 0.16, doorMat, 0, 1.1, 1.49, { radius: 0.02 });
  pbrBox(g, 0.09, 0.09, 0.09, knobMat, 0.22, 1.08, 1.6, { radius: 0.02 });

  // Striped cloth awning above the door (`short13` street storefront charm)
  const awningCol = opts.awningColor ?? (isSlate ? "#3b82f6" : "#d94f3d");
  let awningMat = pool?.awningMats.get(awningCol);
  if (!awningMat) {
    const awningTex = makeCanvasTex(256, 128, (ctx, aw, ah) => {
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? awningCol : "#fbf5e8";
        ctx.fillRect((i * aw) / 8, 0, aw / 8 + 1, ah);
      }
      ctx.fillStyle = "#241726";
      ctx.fillRect(0, ah - 8, aw, 8);
    });
    awningMat = pbrStd("#ffffff", { map: awningTex, roughness: 0.85 });
    pool?.awningMats.set(awningCol, awningMat);
  }
  pbrBox(g, 1.38, 0.08, 0.76, awningMat, 0, 2.02, 1.78, { rx: 0.34, radius: 0.02 });

  // Two recessed framed windows with shutters & diagonal cross mullions
  for (const wx of [-1.05, 1.05]) {
    pbrBox(g, 0.66, 0.7, 0.14, trimMat, wx, 1.66, 1.48, { radius: 0.02 });
    pbrBox(g, 0.52, 0.56, 0.16, opts.winMat, wx, 1.66, 1.49, { radius: 0.01, cast: false });
    // Mullion cross
    pbrBox(g, 0.54, 0.04, 0.18, trimMat, wx, 1.66, 1.5, { cast: false });
    pbrBox(g, 0.04, 0.58, 0.18, trimMat, wx, 1.66, 1.5, { cast: false });
    // Louvered shutters flanking each window
    pbrBox(g, 0.18, 0.68, 0.06, shutterMat, wx - 0.42, 1.66, 1.52, { ry: 0.18 });
    pbrBox(g, 0.18, 0.68, 0.06, shutterMat, wx + 0.42, 1.66, 1.52, { ry: -0.18 });
  }

  parent.add(g);
  return g;
}

/** Layered stylized storybook foliage tree with sculpted bark, roots, and bright two-tone leaf clusters (`short13`). */
export function addStylizedTree(
  parent: THREE.Object3D,
  x: number,
  z: number,
  opts: { height?: number; crownScale?: number; leafTop?: string; leafBot?: string; seed?: number; pool?: StylizedPool } = {},
): THREE.Group {
  const {
    height = 4.8,
    crownScale = 1.15,
    leafTop = "#64b338",
    leafBot = "#3e7d2b",
    seed = 11,
    pool,
  } = opts;
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const barkMat =
    pool?.treeBark ??
    (() => {
      const m = pbrStd("#6e472b", { roughness: 0.9 });
      if (pool) pool.treeBark = m;
      return m;
    })();

  const getLeafMat = (hex: string, roughness: number) => {
    const key = `${hex}_${roughness}`;
    let m = pool?.leafMats.get(key);
    if (!m) {
      m = pbrStd(hex, { roughness });
      pool?.leafMats.set(key, m);
    }
    return m;
  };
  const topLeafMat = getLeafMat(leafTop, 0.78);
  const botLeafMat = getLeafMat(leafBot, 0.84);

  // Tapered trunk + flared base roots + forks
  pbrCyl(g, 0.16, 0.3, height * 0.58, barkMat, 0, height * 0.29, 0, { seg: 8 });
  pbrCyl(g, 0.08, 0.14, height * 0.34, barkMat, -0.42 * crownScale, height * 0.58, 0.12, { seg: 6, rz: 0.52 });
  pbrCyl(g, 0.08, 0.14, height * 0.34, barkMat, 0.44 * crownScale, height * 0.6, -0.1, { seg: 6, rz: -0.48 });

  // Layered lush stylized canopy lobes (flatter crisp icosahedra that pick up clean 3D ink silhouettes)
  const lobes: [number, number, number, number, boolean][] = [
    [0, height * 0.86, 0, 1.24, true],
    [-0.84, height * 0.72, 0.32, 0.92, false],
    [0.86, height * 0.76, -0.22, 0.96, true],
    [0.14, height * 1.02, -0.26, 0.86, true],
    [-0.36, height * 0.68, -0.64, 0.82, false],
    [0.42, height * 0.66, 0.58, 0.78, false],
  ];
  for (let i = 0; i < lobes.length; i++) {
    const [lx, ly, lz, lr, isTop] = lobes[i];
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(lr * crownScale, 1), isTop ? topLeafMat : botLeafMat);
    m.scale.set(1.22, 0.82, 1.15);
    m.position.set(lx * crownScale, ly, lz * crownScale);
    m.rotation.set(0.1 * i, (seed + i) * 0.85, 0.08 * (i % 2 === 0 ? 1 : -1));
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    if (i < 3) addInkHull(m, 1.045, pool);
  }
  addContactShadowDisc(g, 0, 0, 0, 1.75 * crownScale, pool);

  parent.add(g);
  return g;
}

/** Iron-banded wooden chest / supply crate (`short12` / `short13` signature foreground prop). */
export function addIronChest(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  ry = 0,
  scale = 1.0,
  pool?: StylizedPool,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  g.scale.setScalar(scale);

  const wood =
    pool?.chestWood ??
    (() => {
      const m = pbrStd("#ffffff", { map: texPaintedPlanks("#b8753c", "#a3632e", "#2b1710", 88, [1, 1]), roughness: 0.78 });
      if (pool) pool.chestWood = m;
      return m;
    })();
  const iron =
    pool?.chestIron ??
    (() => {
      const m = makePaintedMetalMat("#3e4656", 0.38);
      if (pool) pool.chestIron = m;
      return m;
    })();
  const gold =
    pool?.chestGold ??
    (() => {
      const m = makePaintedMetalMat("#f0c248", 0.25);
      if (pool) pool.chestGold = m;
      return m;
    })();

  const baseBox = pbrBox(g, 0.98, 0.52, 0.62, wood, 0, 0.26, 0, { radius: 0.03 });
  // Clean beveled trunk lid (solid closed geometry for razor-sharp 3D InkPass silhouette)
  const lidBox = pbrBox(g, 1.02, 0.24, 0.66, wood, 0, 0.62, 0, { radius: 0.09 });
  addInkHull(baseBox, 1.05, pool);
  addInkHull(lidBox, 1.05, pool);
  addContactShadowDisc(g, 0, 0, 0, 0.85, pool);

  // Iron bands + brass lock plate
  for (const bx of [-0.34, 0.34]) {
    pbrBox(g, 0.09, 0.76, 0.68, iron, bx, 0.38, 0, { radius: 0.02 });
  }
  pbrBox(g, 0.16, 0.18, 0.07, gold, 0, 0.48, 0.34, { radius: 0.01 });

  parent.add(g);
  return g;
}

/** Atmospheric distant floating cliff pillars & islands (`short12` / `short19` skyline depth). */
export function addDistantFloatingPillars(parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = pbrStd("#7e92ad", { roughness: 0.95 });
  const grassCapMat = pbrStd("#5f9c54", { roughness: 0.92 });

  const specs: [number, number, number, number, number][] = [
    [-28, 10, -42, 3.8, 12.5],
    [30, 12, -46, 4.4, 14.0],
    [-18, 16, -64, 5.2, 16.0],
    [22, 15, -68, 4.8, 15.0],
    [0, 20, -78, 6.2, 18.0],
    [-38, 8, -22, 3.2, 10.0],
    [38, 9, -24, 3.5, 11.0],
  ];
  for (let i = 0; i < specs.length; i++) {
    const [px, py, pz, r, h] = specs[i];
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.22, h, 7), stoneMat);
    spire.position.set(px, py, pz);
    spire.rotation.y = i * 0.9;
    g.add(spire);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.06, r * 0.98, 0.9, 7), grassCapMat);
    cap.position.set(px, py + h * 0.5, pz);
    cap.rotation.y = i * 0.9;
    g.add(cap);
  }
  parent.add(g);
  return g;
}

/** 3-tone painted puffy cloud sprites tagged NOINK so sky clouds stay airy and never get black boxes. */
export function addPuffyCloudCluster(
  parent: THREE.Object3D,
  spots: [number, number, number, number][],
): THREE.Sprite[] {
  const tex = texPuffyCloud();
  const sharedMat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    fog: false,
  });
  const sprites: THREE.Sprite[] = [];
  for (const [cx, cy, cz, scale] of spots) {
    const sp = new THREE.Sprite(sharedMat);
    sp.position.set(cx, cy, cz);
    sp.scale.set(scale * 2.1, scale * 1.05, 1);
    markNoInk(sp);
    parent.add(sp);
    sprites.push(sp);
  }
  return sprites;
}

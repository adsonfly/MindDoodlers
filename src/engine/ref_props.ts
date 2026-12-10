/**
 * Reference-Grade Soft-PBR Texture & Prop Builders (`src/longform/rich_vs_poor/shared/ref_props.ts`).
 * Built exclusively for the redesigned `rich_vs_poor` worlds so every interior, courtyard, canyon,
 * pier, throne hall, and dusk street carries dense foreground parallax, tactile PBR surfaces,
 * glowing practical bulbs/lanterns, crisp painted signage, and authentic material separation.
 */
import * as THREE from "three";
import {
  addPbrPointLight,
  makeCanvasTex,
  makeRoughnessNoiseTex,
  pbrBox,
  pbrBrass,
  pbrChrome,
  pbrCyl,
  pbrEmissiveSign,
  pbrStd,
} from "./pbr_kit";

export const texPlankFloor = (base = "#6f4b2b", dark = "#4f321a", seed = 11, repeat: [number, number] = [5, 5]) =>
  makeCanvasTex(512, 512, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    let s = seed >>> 0;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const rows = 6;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      g.fillStyle = r % 2 === 0 ? base : dark;
      g.globalAlpha = 0.24;
      g.fillRect(0, r * rh, w, rh);
      g.globalAlpha = 1;
      for (let i = 0; i < 18; i++) {
        g.strokeStyle = rnd() > 0.5 ? "rgba(28,16,8,0.16)" : "rgba(255,218,170,0.09)";
        g.lineWidth = 1 + rnd() * 2;
        g.beginPath();
        const yy = r * rh + rnd() * rh;
        g.moveTo(0, yy);
        g.bezierCurveTo(w * 0.35, yy + (rnd() - 0.5) * 6, w * 0.7, yy + (rnd() - 0.5) * 6, w, yy);
        g.stroke();
      }
      g.fillStyle = "rgba(18,10,6,0.52)";
      g.fillRect(0, r * rh, w, 3);
      const splitX = ((r * 197 + 90) % w);
      g.fillRect(splitX, r * rh, 3, rh);
    }
  }, { repeat });

export const texMarbleTile = (c1 = "#eae2d2", c2 = "#d4c5aa", vein = "#9d8b70", repeat: [number, number] = [4, 4]) =>
  makeCanvasTex(512, 512, (g, w, h) => {
    const q = w / 2;
    g.fillStyle = c1;
    g.fillRect(0, 0, w, h);
    g.fillStyle = c2;
    g.fillRect(q, 0, q, q);
    g.fillRect(0, q, q, q);
    g.strokeStyle = vein;
    g.lineWidth = 2;
    g.globalAlpha = 0.28;
    for (let i = 0; i < 14; i++) {
      g.beginPath();
      g.moveTo((i * 73) % w, 0);
      g.bezierCurveTo(w * 0.3, (i * 47) % h, w * 0.7, (i * 89) % h, w, (i * 61) % h);
      g.stroke();
    }
    g.globalAlpha = 0.45;
    g.lineWidth = 4;
    g.strokeRect(0, 0, w, h);
    g.beginPath();
    g.moveTo(q, 0); g.lineTo(q, h);
    g.moveTo(0, q); g.lineTo(w, q);
    g.stroke();
    g.globalAlpha = 1;
  }, { repeat });

export const texWallpaperStripe = (c1 = "#4f6a5c", c2 = "#40584c", trim = "#d6b97a", repeat: [number, number] = [4, 2]) =>
  makeCanvasTex(512, 512, (g, w, h) => {
    g.fillStyle = c1;
    g.fillRect(0, 0, w, h);
    g.fillStyle = c2;
    for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 32, h);
    g.fillStyle = "rgba(255,255,255,0.06)";
    for (let x = 30; x < w; x += 64) g.fillRect(x, 0, 2, h);
    g.fillStyle = trim;
    g.fillRect(0, h - 18, w, 18);
  }, { repeat });

export const texTuftedVelvet = (base = "#4b121c", hi = "#631926", repeat: [number, number] = [4, 3]) =>
  makeCanvasTex(512, 512, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    const step = 128;
    // Soft diagonal damask diamond seams
    g.strokeStyle = "rgba(22,4,8,0.42)";
    g.lineWidth = 4;
    for (let i = -h; i <= w + h; i += step) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke();
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i - h, h); g.stroke();
    }
    for (let y = 0; y <= h; y += step) {
      for (let x = 0; x <= w; x += step) {
        const sx = x + ((y / step) % 2) * 64;
        const gr = g.createRadialGradient(sx, y, 2, sx, y, 42);
        gr.addColorStop(0, "rgba(18,4,8,0.55)");
        gr.addColorStop(0.55, hi);
        gr.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gr;
        g.beginPath();
        g.arc(sx, y, 42, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#8a6830";
        g.beginPath();
        g.arc(sx, y, 3.5, 0, Math.PI * 2);
        g.fill();
      }
    }
  }, { repeat });

export const texCobbleStone = (base = "#6a645a", mortar = "#3e3932", seed = 77, repeat: [number, number] = [5, 5]) =>
  makeCanvasTex(512, 512, (g, w, h) => {
    g.fillStyle = mortar;
    g.fillRect(0, 0, w, h);
    let s = seed >>> 0;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const rows = 8;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = (r % 2) * -32;
      while (x < w) {
        const bw = 54 + rnd() * 34;
        const shade = 0.85 + rnd() * 0.28;
        const gr = g.createLinearGradient(x, r * rh, x, (r + 1) * rh);
        gr.addColorStop(0, base);
        gr.addColorStop(1, mortar);
        g.fillStyle = gr;
        g.globalAlpha = Math.min(1, shade);
        g.beginPath();
        g.roundRect(x + 3, r * rh + 3, bw - 6, rh - 6, 8);
        g.fill();
        g.globalAlpha = 1;
        x += bw;
      }
    }
  }, { repeat });

export const texOrientalRug = (outer = "#7b1f28", inner = "#1f3a52", gold = "#d8ad56") =>
  makeCanvasTex(512, 512, (g, w, h) => {
    g.fillStyle = outer;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = gold;
    g.lineWidth = 16;
    g.strokeRect(22, 22, w - 44, h - 44);
    g.lineWidth = 6;
    g.strokeRect(42, 42, w - 84, h - 84);
    g.fillStyle = inner;
    g.fillRect(58, 58, w - 116, h - 116);
    g.strokeStyle = "#d9c293";
    g.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      g.strokeRect(86 + i * 16, 86 + i * 16, w - 172 - i * 32, h - 172 - i * 32);
    }
    g.fillStyle = gold;
    g.beginPath();
    g.ellipse(w / 2, h / 2, 72, 92, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = outer;
    g.beginPath();
    g.ellipse(w / 2, h / 2, 44, 58, 0, 0, Math.PI * 2);
    g.fill();
  });

export const texLabelCanvas = (label: string, sub: string, bg = "#b88a56", ink = "#2a180c", border = "#6b4322") =>
  makeCanvasTex(512, 256, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = border;
    g.lineWidth = 14;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = ink;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "900 74px Georgia, serif";
    g.fillText(label, w / 2, sub ? h * 0.42 : h * 0.5);
    if (sub) {
      g.font = "700 32px Arial, sans-serif";
      g.fillText(sub, w / 2, h * 0.72);
    }
  });

/** Wooden crate with battens, protruding golden straw wisps (reference `CARCASS` motif!), and bold stencil placard. */
export function addLabeledCrate(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  size: [number, number, number],
  label: string,
  sub = "",
  ry = 0,
  straw = true,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  const [w, h, d] = size;
  const wood = pbrStd("#9b6a3b", { roughness: 0.78, metalness: 0.04, roughnessMap: makeRoughnessNoiseTex(19, 155, 0.25, [2, 2]) });
  const trim = pbrStd("#6a4220", { roughness: 0.84, metalness: 0.04 });
  pbrBox(g, w, h, d, wood, 0, h / 2, 0);
  // Corner slats
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      pbrBox(g, 0.06, h + 0.02, 0.06, trim, sx * (w / 2 - 0.02), h / 2, sz * (d / 2 - 0.02));
    }
  }
  pbrBox(g, w + 0.03, 0.06, d + 0.03, trim, 0, h - 0.03, 0);
  pbrBox(g, w + 0.03, 0.06, d + 0.03, trim, 0, 0.03, 0);
  // Stencil placard front & back
  const placard = pbrStd("#ffffff", { map: texLabelCanvas(label, sub), roughness: 0.65 });
  pbrBox(g, w * 0.78, h * 0.52, 0.02, placard, 0, h * 0.52, d / 2 + 0.012);
  pbrBox(g, w * 0.78, h * 0.52, 0.02, placard, 0, h * 0.52, -d / 2 - 0.012);
  if (straw) {
    const strawMat = pbrStd("#e5be63", { roughness: 0.90 });
    for (let i = 0; i < 6; i++) {
      const ang = (i - 2.5) * 0.28;
      pbrBox(g, 0.035, 0.24, 0.035, strawMat, (i - 2.5) * (w * 0.14), h + 0.06, (i % 2 === 0 ? 1 : -1) * d * 0.22, { rz: ang, rx: 0.25 });
    }
  }
  parent.add(g);
  return g;
}

/** Framed wall artwork / portrait (`"OUR ANCESTORS"`, sepia parchment, gold/brass molding). */
export function addFramedArt(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  ry: number,
  drawArt: (g: CanvasRenderingContext2D, cw: number, ch: number) => void,
  frameCol = "#c79a42",
): THREE.Group {
  const grp = new THREE.Group();
  grp.position.set(x, y, z);
  grp.rotation.y = ry;
  const frameMat = pbrBrass(frameCol, 0.34);
  const t = 0.055;
  pbrBox(grp, w + t * 2, t, 0.055, frameMat, 0, h / 2 + t / 2, 0);
  pbrBox(grp, w + t * 2, t, 0.055, frameMat, 0, -h / 2 - t / 2, 0);
  pbrBox(grp, t, h, 0.055, frameMat, -w / 2 - t / 2, 0, 0);
  pbrBox(grp, t, h, 0.055, frameMat, w / 2 + t / 2, 0, 0);
  const artTex = makeCanvasTex(512, Math.max(256, Math.round(512 * (h / w))), drawArt);
  pbrBox(grp, w, h, 0.02, pbrStd("#ffffff", { map: artTex, roughness: 0.55 }), 0, 0, -0.006);
  parent.add(grp);
  return grp;
}

/** Hanging Edison / Brass Pendant Lamp with cord, brass shade, emissive filament bulb, and real PointLight. */
export function addPendantLamp(
  parent: THREE.Object3D,
  x: number,
  topY: number,
  bulbY: number,
  z: number,
  lightColor = "#ffcf7a",
  intensity = 1.6,
  distance = 8,
): THREE.Group {
  const g = new THREE.Group();
  const cordLen = Math.max(0.2, topY - bulbY);
  pbrCyl(g, 0.012, 0.012, cordLen, pbrStd("#1d1a22", { roughness: 0.8 }), x, bulbY + cordLen / 2, z, { cast: false });
  pbrCyl(g, 0.04, 0.24, 0.14, pbrBrass("#c4933b", 0.30), x, bulbY + 0.07, z);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: "#fff5da",
    emissive: new THREE.Color(lightColor),
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), bulbMat);
  bulb.position.set(x, bulbY - 0.02, z);
  g.add(bulb);
  if (intensity > 0) addPbrPointLight(g, lightColor, intensity, distance, x, bulbY - 0.12, z);
  parent.add(g);
  return g;
}

/** Wall Brass Sconce with warm glow halo. */
export function addWallSconce(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  ry = 0,
  lightColor = "#ffbe68",
  intensity = 1.15,
  distance = 6.5,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  pbrBox(g, 0.14, 0.22, 0.04, pbrBrass(), 0, 0, 0);
  pbrBox(g, 0.04, 0.04, 0.16, pbrBrass(), 0, -0.02, 0.08);
  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 12, 10),
    new THREE.MeshStandardMaterial({ color: "#fff4d6", emissive: new THREE.Color(lightColor), emissiveIntensity: 2.0, roughness: 0.2 }),
  );
  globe.position.set(0, 0.08, 0.14);
  g.add(globe);
  if (intensity > 0) addPbrPointLight(g, lightColor, intensity, distance, 0, 0.12, 0.30);
  parent.add(g);
  return g;
}

/** Rich Storytelling Table with scattered papers, gold/copper coin stacks, books, or goblet/mug. */
export function addStoryTable(
  parent: THREE.Object3D,
  x: number,
  z: number,
  opts: { w?: number; d?: number; h?: number; ry?: number; coins?: boolean; books?: boolean; bills?: boolean; lamp?: boolean; lampColor?: string } = {},
): THREE.Group {
  const { w = 1.65, d = 0.88, h = 0.76, ry = 0, coins = true, books = true, bills = false, lamp = false, lampColor = "#ffd078" } = opts;
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  const topMat = pbrStd("#734525", { roughness: 0.52, metalness: 0.06, map: texPlankFloor("#7d4c2a", "#5f361b", 33, [2, 1]) });
  const legMat = pbrStd("#492914", { roughness: 0.68 });
  pbrBox(g, w, 0.075, d, topMat, 0, h - 0.038, 0);
  pbrBox(g, w - 0.12, 0.09, d - 0.12, legMat, 0, h - 0.10, 0);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      pbrCyl(g, 0.045, 0.036, h - 0.07, legMat, sx * (w / 2 - 0.12), (h - 0.07) / 2, sz * (d / 2 - 0.10), { seg: 10 });
    }
  }
  // Open parchment ledger / papers
  const paper = pbrStd("#f5ebd2", { roughness: 0.85 });
  pbrBox(g, 0.34, 0.012, 0.44, paper, -w * 0.16, h + 0.006, 0.06, { ry: 0.14 });
  pbrBox(g, 0.30, 0.014, 0.38, paper, -w * 0.12, h + 0.015, -0.02, { ry: -0.08 });
  if (coins) {
    const gold = pbrBrass("#f2bf46", 0.24);
    for (let i = 0; i < 4; i++) {
      const ch = 0.045 + (i % 3) * 0.035;
      pbrCyl(g, 0.042, 0.042, ch, gold, w * 0.24 + (i - 1.5) * 0.085, h + ch / 2, 0.12 + ((i * 7) % 3 - 1) * 0.08, { seg: 12 });
    }
  }
  if (books) {
    pbrBox(g, 0.24, 0.05, 0.32, pbrStd("#7e242a", { roughness: 0.72 }), -w * 0.34, h + 0.025, -0.14, { ry: 0.12 });
    pbrBox(g, 0.22, 0.045, 0.29, pbrStd("#224962", { roughness: 0.72 }), -w * 0.33, h + 0.072, -0.13, { ry: -0.06 });
  }
  if (bills) {
    const billMat = pbrStd("#5c8f4c", { roughness: 0.80 });
    pbrBox(g, 0.17, 0.032, 0.09, billMat, w * 0.10, h + 0.016, 0.22, { ry: 0.18 });
    pbrBox(g, 0.17, 0.032, 0.09, billMat, w * 0.12, h + 0.048, 0.21, { ry: -0.06 });
  }
  if (lamp) {
    pbrCyl(g, 0.07, 0.10, 0.03, pbrBrass(), w * 0.32, h + 0.015, -d * 0.24);
    pbrCyl(g, 0.02, 0.025, 0.34, pbrBrass(), w * 0.32, h + 0.18, -d * 0.24);
    pbrCyl(g, 0.11, 0.19, 0.17, pbrEmissiveSign(texLabelCanvas("", "", "#ffdf9a", "#fff", "#c89448"), lampColor, 0.65), w * 0.32, h + 0.36, -d * 0.24);
    addPbrPointLight(g, lampColor, 1.35, 5.5, w * 0.32, h + 0.42, -d * 0.24);
  }
  parent.add(g);
  return g;
}

/** Sun-baked or mossy organic boulder cluster (`short01` / `short07` layered rocks). */
export function addBoulderCluster(
  parent: THREE.Object3D,
  x: number,
  z: number,
  scale = 1,
  color = "#7e766b",
  seed = 1,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  let s = (seed * 97 + 13) >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.94, metalness: 0.02, flatShading: true });
  const count = 3;
  for (let i = 0; i < count; i++) {
    const r = (0.38 + rnd() * 0.42) * scale;
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), mat);
    m.scale.set(1.1 + rnd() * 0.35, 0.7 + rnd() * 0.35, 0.9 + rnd() * 0.35);
    m.position.set((i - 1) * 0.45 * scale, r * 0.45, (rnd() - 0.5) * 0.45 * scale);
    m.rotation.set(rnd() * 0.8, rnd() * 3.1, rnd() * 0.5);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  parent.add(g);
  return g;
}

/** Lush multi-lobe stylized tree / bough cluster (`short01` / `short05` layered foliage canopy). */
export function addFoliageTree(
  parent: THREE.Object3D,
  x: number,
  z: number,
  opts: { height?: number; trunkR?: number; leafColor?: string; crownScale?: number; seed?: number } = {},
): THREE.Group {
  const { height = 4.2, trunkR = 0.22, leafColor = "#3f6e3a", crownScale = 1.0, seed = 5 } = opts;
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const bark = pbrStd("#563b26", { roughness: 0.92, metalness: 0.02 });
  const leaf = pbrStd(leafColor, { roughness: 0.80, metalness: 0.02 });
  const leafDark = pbrStd("#2d5229", { roughness: 0.84, metalness: 0.02 });
  pbrCyl(g, trunkR * 0.72, trunkR * 1.15, height * 0.62, bark, 0, height * 0.31, 0, { seg: 10 });
  // Branches
  pbrCyl(g, trunkR * 0.35, trunkR * 0.52, height * 0.34, bark, -0.45 * crownScale, height * 0.62, 0.12, { seg: 8, rz: 0.52 });
  pbrCyl(g, trunkR * 0.35, trunkR * 0.52, height * 0.34, bark, 0.45 * crownScale, height * 0.64, -0.10, { seg: 8, rz: -0.48 });
  const puffs: [number, number, number, number, boolean][] = [
    [0, height * 0.82, 0, 1.15, true],
    [-0.75, height * 0.72, 0.32, 0.85, false],
    [0.78, height * 0.75, -0.25, 0.88, true],
    [0.12, height * 0.96, -0.35, 0.82, false],
    [-0.32, height * 0.70, -0.58, 0.76, false],
  ];
  for (let i = 0; i < puffs.length; i++) {
    const [px, py, pz, pr, bright] = puffs[i];
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(pr * crownScale, 1), bright ? leaf : leafDark);
    m.scale.set(1.18, 0.84, 1.12);
    m.position.set(px * crownScale, py, pz * crownScale);
    m.rotation.y = (seed + i) * 0.9;
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  parent.add(g);
  return g;
}

/** Rustic timber fence / rail section (`short01` / `w3` / `w4` foreground depth framing). */
export function addTimberFence(
  parent: THREE.Object3D,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  posts = 3,
  h = 0.95,
): THREE.Group {
  const g = new THREE.Group();
  const wood = pbrStd("#6a4629", { roughness: 0.85, metalness: 0.04 });
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  const ry = Math.atan2(dx, dz);
  for (let i = 0; i < posts; i++) {
    const t = posts === 1 ? 0.5 : i / (posts - 1);
    pbrBox(g, 0.10, h, 0.10, wood, x0 + dx * t, h / 2, z0 + dz * t, { ry });
  }
  const mx = (x0 + x1) / 2;
  const mz = (z0 + z1) / 2;
  pbrBox(g, 0.06, 0.09, len, wood, mx, h * 0.78, mz, { ry });
  pbrBox(g, 0.06, 0.09, len, wood, mx, h * 0.40, mz, { ry });
  parent.add(g);
  return g;
}

/** Oak barrel (`short01` / dock & cellar prop). */
export function addBarrel(parent: THREE.Object3D, x: number, z: number, scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const wood = pbrStd("#754826", { roughness: 0.78 });
  const iron = pbrChrome("#434852", 0.36);
  pbrCyl(g, 0.25 * scale, 0.23 * scale, 0.76 * scale, wood, 0, 0.38 * scale, 0, { seg: 14 });
  pbrCyl(g, 0.262 * scale, 0.262 * scale, 0.05 * scale, iron, 0, 0.58 * scale, 0, { seg: 14 });
  pbrCyl(g, 0.256 * scale, 0.256 * scale, 0.05 * scale, iron, 0, 0.18 * scale, 0, { seg: 14 });
  parent.add(g);
  return g;
}

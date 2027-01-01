// Flat 2D plum-ink cartoon cast & FX for pipeline ("Two Men: Buckets vs Pipeline").
// Superellipse bean heads (pointed crown 1.75 / full jaw 2.3, chin taper, seeded side bulge + tilt),
// bean torsos, single-stroke limbs with ink-dot hands, thick-thin plum outline weighted away from light,
// active story props (yokeBuckets, wrench, blueprint, coinBag, blistered wraps, emptyPockets), and 2D FX.
// Design space: 600 x 1000 (soles at y = 975).
export const INK = "#241726";
export const SKIN = "#fef9f6";
const WHITE = "#ffffff";
const MOUTH = "#4d1a28";
const TONGUE = "#e86e78";
type C3 = [number, number, number];
const SH_SKIN: C3 = [0.87, 0.85, 0.94];
const SH_CLOTH: C3 = [0.62, 0.64, 0.76];
const SH_FELT: C3 = [0.60, 0.60, 0.72];

export type Build = "adult" | "stout" | "kid";
export type Outfit = {
  jacket: string; pants: string; boots: string;
  hat?: "straw" | "straw_cap" | "tophat" | "cap" | "bonnet" | "hair" | "fedora" | "caveman" | "crown" | "goggles" | "bun" | "grandma_bun" | "pigtails" | null;
  belt?: string | null; beltBuckle?: string; buttons?: string;
  overalls?: string; suspenders?: string; toolPouch?: string; scarf?: string;
  patch?: string; sleeves?: string; cravat?: string; apron?: string;
  sash?: string; moustache?: string; beard?: string; skin?: string; head?: number;
  cap?: string; hair?: string; dress?: string; build?: Build;
  glasses?: boolean; tie?: string; ribbon?: string;
  emberEyes?: boolean;
  cavemanHide?: boolean; royalCape?: string; ropeBelt?: string;
};
type P2 = [number, number];

const rad = (d: number) => (d * Math.PI) / 180;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export const mul = (c: string, m: C3) => {
  const n = parseInt(c.slice(1), 16);
  const ch = (v: number, k: number) => Math.min(255, Math.round(v * k)).toString(16).padStart(2, "0");
  return `#${ch((n >> 16) & 255, m[0])}${ch((n >> 8) & 255, m[1])}${ch(n & 255, m[2])}`;
};
export const shade = (c: string, k: number) => mul(c, [k, k, k]);
export const mix = (a: string, b: string, t: number) => {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((A >> s) & 255) * (1 - t) + ((B >> s) & 255) * t).toString(16).padStart(2, "0");
  return `#${ch(16)}${ch(8)}${ch(0)}`;
};

const rnd = (seed: number, k: number) => { const x = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const rotPts = (pts: P2[], a: number, cx: number, cy: number): P2[] =>
  pts.map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]);
const rotAbout = (q: P2, a: number, c: P2): P2 => rotPts([q], a, c[0], c[1])[0];
const lerp2 = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const curve = (a: P2, k: P2, b: P2, n = 10): P2[] => {
  const c: P2 = [2 * k[0] - (a[0] + b[0]) / 2, 2 * k[1] - (a[1] + b[1]) / 2], out: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s = 1 - t;
    out.push([s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1]]);
  }
  return out;
};

// All sunlit skin tones keep HSV V >= 0.86 so faces pop brightly against backgrounds
export const SKINS = [SKIN, "#f7cea6", "#edd2b8", "#f0c69c"];

// ---------------- pipeline cast outfits (high chroma separation, all darks L* >= 18) ----------------
export const WORKER_BUCKET: Outfit = {
  jacket: "#4f8f96",     // dusty-teal work shirt under overalls
  sleeves: "#5aa2aa",    // rolled chambray-teal sleeves
  overalls: "#34568b",   // indigo denim overalls bib & straps
  pants: "#34568b",      // matching indigo denim trousers
  boots: "#4c352a",      // dark umber boots (L* >= 24)
  hat: "straw_cap",      // brimmed golden straw work cap
  ribbon: "#b84a39",     // warm rust band
  buttons: "#f0c446",    // brass overall clasps
  skin: SKIN,            // V = 1.00 >= 0.86
  build: "adult",
};

export const WORKER_PIPE: Outfit = {
  jacket: "#f5dc96",     // crisp honey-gold / cream shirt
  sleeves: "#faecd0",    // rolled cream cuffs
  suspenders: "#7a2e38", // rich burgundy-brown suspenders
  belt: "#5e3824",       // leather work belt
  beltBuckle: "#ebb846",
  toolPouch: "#844a2a",  // leather hip tool pouch
  pants: "#3f4c5e",      // slate-navy trousers (L* >= 30)
  boots: "#4a3228",      // dark umber boots (L* >= 24)
  hat: "cap",            // workman cap
  cap: "#3d638c",        // slate-cobalt cap
  buttons: "#f0c446",
  skin: "#fce0be",       // V = 0.99 >= 0.86
  build: "adult",
};

export const VILLAGER_BAKER: Outfit = {
  jacket: "#d46b48",     // coral-terracotta tunic
  sleeves: "#faf3e3",
  apron: "#faf4e6",      // crisp cream baker apron
  pants: "#444a5c",
  boots: "#48332a",
  hat: "cap",
  cap: "#f2ead8",        // baker cap
  moustache: "#6a4228",
  build: "stout",
  skin: SKIN,
};

export const VILLAGER_MERCHANT: Outfit = {
  jacket: "#d99b26",     // mustard vested merchant
  sleeves: "#f8f1e4",
  cravat: "#943444",     // burgundy cravat
  belt: "#543728",
  beltBuckle: "#f0c850",
  pants: "#384664",
  boots: "#46322b",
  hat: "fedora",
  ribbon: "#b84a39",
  buttons: "#f2d06b",
  build: "stout",
  skin: "#f7cea6",
};

export const VILLAGER_NEIGHBOR: Outfit = {
  jacket: "#489166",     // sage-emerald neighbor tunic
  sleeves: "#f0e6d2",
  belt: "#6b4528",
  beltBuckle: "#d9b154",
  pants: "#4d463e",
  boots: "#48332a",
  hat: "straw",          // wide-brim straw hat
  ribbon: "#c8523b",
  buttons: "#e6be58",
  skin: "#edd2b8",
  build: "adult",
};

export const VILLAGER_SCARF: Outfit = {
  jacket: "#834291",     // plum-violet coat
  dress: "#3e7082",      // teal-slate skirt
  scarf: "#f4ca52",      // warm golden neck scarf
  pants: "#42485c",
  boots: "#46322b",
  hat: "hair",
  hair: "#6a422b",
  buttons: "#f0c450",
  skin: "#fbe0c6",
  build: "adult",
};

export const VILLAGERS: Outfit[] = [
  VILLAGER_BAKER,
  VILLAGER_MERCHANT,
  VILLAGER_NEIGHBOR,
  VILLAGER_SCARF,
];

export const HERO_POOR: Outfit = {
  jacket: "#4f7799",     // dusty slate-cobalt work tunic
  sleeves: "#faecd0",    // rolled cream cuffs
  belt: "#5e3824",       // leather belt
  beltBuckle: "#ebb846",
  pants: "#4d453b",      // warm umber trousers
  boots: "#4c352a",
  hat: "straw_cap",
  ribbon: "#b84a39",
  buttons: "#f0c446",
  skin: SKIN,
  build: "adult",
};

export const HERO_INN: Outfit = {
  jacket: "#2f6e55",     // crisp emerald innkeeper vest over cream shirt
  sleeves: "#faf3e3",
  apron: "#faf4e6",      // spotless white-cream tavern apron
  cravat: "#b84438",     // warm ruby necktie
  belt: "#563424",
  beltBuckle: "#f2cb55",
  pants: "#3b475a",
  boots: "#4a3228",
  hat: "cap",
  cap: "#2c5644",
  buttons: "#f2cb55",
  skin: SKIN,
  build: "adult",
};

export const BROTHER: Outfit = {
  jacket: "#d99b26",     // mustard-gold smug coat
  sleeves: "#f8f1e4",
  cravat: "#823456",
  belt: "#543728",
  beltBuckle: "#f0c850",
  pants: "#3a4864",
  boots: "#46322b",
  hat: "fedora",
  ribbon: "#a84438",
  buttons: "#f2d06b",
  skin: "#f7cea6",
  build: "adult",
};

export const NEIGHBOR_A: Outfit = {
  jacket: "#c96548",     // warm coral-terracotta tunic
  sleeves: "#f5ebd8",
  apron: "#eae0cb",
  pants: "#4d463e",
  boots: "#48332a",
  hat: "straw",
  ribbon: "#8a4228",
  skin: "#edd2b8",
  build: "adult",
};

export const NEIGHBOR_B: Outfit = {
  jacket: "#4d8a64",     // sage-olive neighbor coat
  sleeves: "#f0e6d2",
  scarf: "#ebb846",
  belt: "#664328",
  pants: "#424a5c",
  boots: "#48332a",
  hat: "cap",
  cap: "#695240",
  skin: "#f7cea6",
  build: "stout",
};

export const RICH_MERCHANT: Outfit = {
  jacket: "#7a365c",     // regal plum merchant coat
  sleeves: "#faf1e2",
  cravat: "#eab842",
  belt: "#543222",
  beltBuckle: "#ffd452",
  pants: "#343f58",
  boots: "#46322b",
  hat: "tophat",
  ribbon: "#d9a438",
  buttons: "#f5cf64",
  moustache: "#5e3e28",
  skin: "#fce0be",
  build: "stout",
};

export const WORKER_CREW: Outfit[] = [
  WORKER_BUCKET,
  WORKER_PIPE,
];

export const GUEST_TRAVELLERS: Outfit[] = [
  VILLAGER_MERCHANT,
  VILLAGER_NEIGHBOR,
  VILLAGER_SCARF,
];

// Legacy aliases preserved for compatibility
export const FARMER_POOR: Outfit = WORKER_BUCKET;
export const FARMER_RICH: Outfit = WORKER_PIPE;
export const MERCHANT: Outfit = VILLAGER_MERCHANT;
export const TOWN_A: Outfit = VILLAGER_NEIGHBOR;
export const TOWN_B: Outfit = VILLAGER_SCARF;
export const KID: Outfit = {
  jacket: "#f08a2c", pants: "#3b5b9a", boots: "#f4f1ea", hat: "cap", cap: "#e2453c", build: "kid", skin: SKIN,
};
export const PARENT: Outfit = {
  jacket: "#7b5ac9", pants: "#3b3f52", boots: "#5a3b2a", hat: "hair", hair: "#5a3b2a", skin: SKIN,
};
export const townsfolk = (v = 0): Outfit => VILLAGERS[Math.abs(v) % VILLAGERS.length];

// ---------------- ancestors long-form cast outfits (all skin V >= 0.88, L* >= 18 floor) ----------------
export const MODERN_ALEX: Outfit = {
  jacket: "#486b99", sleeves: "#e8eef7", pants: "#3e485c", boots: "#4e392d",
  hat: "hair", hair: "#593d2b", glasses: true, skin: SKIN, build: "adult",
};
export const TRIBAL_HERO: Outfit = {
  jacket: "#c98b54", sleeves: "#e3b986", belt: "#6e4226", sash: "#b84a36",
  pants: "#785336", boots: "#5a3d28", hat: "hair", hair: "#4a3328", skin: "#f7cea6", build: "adult",
};
export const TRIBAL_HUNTER: Outfit = {
  jacket: "#b35b38", sleeves: "#d9986c", belt: "#5e3824", sash: "#d9a94e",
  pants: "#6e4c32", boots: "#523828", hat: "hair", hair: "#422c24", skin: "#f0c69c", build: "adult",
};
export const TRIBAL_GATHERER: Outfit = {
  jacket: "#6b9158", sleeves: "#cfe0b4", belt: "#704c2c", ribbon: "#d45d42",
  pants: "#694e38", boots: "#543a2a", hat: "hair", hair: "#563829", skin: "#f7cea6", build: "adult",
};
export const TRIBAL_ELDER: Outfit = {
  jacket: "#8f4a48", sleeves: "#d6a496", belt: "#5a3a28", moustache: "#d8d0c4",
  pants: "#5e463a", boots: "#4c362a", hat: "hair", hair: "#cfc7ba", skin: "#edd2b8", build: "stout",
};
export const TRIBAL_KID: Outfit = {
  jacket: "#e2983b", sleeves: "#f5cf86", pants: "#74543a", boots: "#583c2c",
  hat: "hair", hair: "#4c3224", skin: SKIN, build: "kid",
};
export const PROFESSOR_LEE: Outfit = {
  jacket: "#b89f6d", sleeves: "#f5ebd6", cravat: "#9e3c38", belt: "#5a3a26", beltBuckle: "#ebb846",
  pants: "#4d5244", boots: "#4d3629", hat: "fedora", ribbon: "#5e3e28", glasses: true, skin: "#fce0be", build: "stout",
};
export const AGTA_FARMER: Outfit = {
  jacket: "#507882", sleeves: "#d6c8ad", apron: "#8f6948", belt: "#5e3b26",
  pants: "#4c463c", boots: "#523a2c", hat: "straw", ribbon: "#c2503a", skin: "#edd2b8", build: "adult",
};
export const ARCHAEOLOGIST: Outfit = {
  jacket: "#c9a468", sleeves: "#f4ebd8", scarf: "#3b6e9c", belt: "#5a3a26", beltBuckle: "#f0c446",
  toolPouch: "#7a4a2b", pants: "#4d4c42", boots: "#4d3629", hat: "fedora", ribbon: "#6e4228", glasses: true, skin: SKIN, build: "adult",
};

// ---------------- Pen ----------------
export class Pen {
  g: CanvasRenderingContext2D;
  ol = 12;
  /** [angle, cx, cy] rotation about (cx, cy), optional post-translation [.., dx, dy] */
  rot: number[] | null = null;
  constructor(g: CanvasRenderingContext2D) { this.g = g; }
  P(x: number, y: number): P2 {
    if (!this.rot) return [x, y];
    const r = this.rot, a = r[0], cx = r[1], cy = r[2], dx = r.length > 3 ? r[3] : 0, dy = r.length > 4 ? r[4] : 0, c = Math.cos(a), s = Math.sin(a);
    return [cx + (x - cx) * c - (y - cy) * s + dx, cy + (x - cx) * s + (y - cy) * c + dy];
  }
  path(pts: P2[], close: boolean) {
    const g = this.g;
    g.beginPath();
    pts.forEach((p, i) => { const [x, y] = this.P(p[0], p[1]); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    if (close) g.closePath();
  }
  poly(pts: P2[], fill: string | null, ol?: number, inkCol = INK) {
    const g = this.g, w = ol ?? this.ol;
    this.path(pts, true);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (w) { g.lineWidth = w; g.strokeStyle = inkCol; g.lineJoin = "round"; g.stroke(); }
  }
  ell(cx: number, cy: number, rx: number, ry: number, fill: string | null, ol?: number, a0 = 0, a1 = 360, rot = 0, inkCol = INK) {
    this.poly(ellPts(cx, cy, rx, ry, a0, a1, rot), fill, ol, inkCol);
  }
  line(pts: P2[], fill: string, w: number, ink = true, inkCol = INK) {
    const g = this.g;
    g.lineCap = "round"; g.lineJoin = "round";
    if (ink) { this.path(pts, false); g.strokeStyle = inkCol; g.lineWidth = w + 2 * this.ol * 0.9; g.stroke(); }
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
  }
  stroke(pts: P2[], w: number, fill = INK) {
    const g = this.g;
    g.lineCap = "round"; g.lineJoin = "round";
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
  }
  arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, w: number, fill = INK) {
    const pts: P2[] = [];
    for (let i = 0; i <= 24; i++) pts.push([cx + rx * Math.cos(rad(a0 + ((a1 - a0) * i) / 24)), cy + ry * Math.sin(rad(a0 + ((a1 - a0) * i) / 24))]);
    this.stroke(pts, w, fill);
  }
  dot(cx: number, cy: number, r: number, fill = INK) {
    const [x, y] = this.P(cx, cy);
    this.g.beginPath(); this.g.arc(x, y, r, 0, Math.PI * 2); this.g.fillStyle = fill; this.g.fill();
  }
  clip(pts: P2[], fn: () => void) { const g = this.g; g.save(); this.path(pts, true); g.clip(); fn(); g.restore(); }
  shadedFill(pts: P2[], base: string, shadow: string, light: number, R: number, shift = 0.45, r0 = 1.05, r1 = 1.25) {
    const g = this.g, n = pts.length;
    let cx = 0, cy = 0;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; }
    const [gx, gy] = this.P(cx + Math.cos(light) * shift * R, cy + Math.sin(light) * shift * R);
    const gr = g.createRadialGradient(gx, gy, 0, gx, gy, r1 * R);
    gr.addColorStop(0, base); gr.addColorStop(r0 / r1, base); gr.addColorStop(1, shadow);
    this.path(pts, true); g.fillStyle = gr; g.fill();
  }
  gradFill(pts: P2[], base: string, shadow: string, light: number, flat = 0.22) {
    const g = this.g, dx = Math.cos(light), dy = Math.sin(light), n = pts.length;
    let cx = 0, cy = 0, lo = Infinity, hi = -Infinity;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; const d = x * dx + y * dy; lo = Math.min(lo, d); hi = Math.max(hi, d); }
    const dc = cx * dx + cy * dy;
    const [ax, ay] = this.P(cx + dx * (hi - dc), cy + dy * (hi - dc)), [bx, by] = this.P(cx + dx * (lo - dc), cy + dy * (lo - dc));
    const gr = g.createLinearGradient(ax, ay, bx, by);
    gr.addColorStop(0, base); gr.addColorStop(flat, base); gr.addColorStop(1, shadow);
    this.path(pts, true); g.fillStyle = gr; g.fill();
  }
  inkRing(pts: P2[], w0: number, thick: number, k = 0.45, col = INK) {
    const n = pts.length;
    let cx = 0, cy = 0;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; }
    const out: P2[] = [], inn: P2[] = [];
    pts.forEach((q, i) => {
      const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
      let nx = b[1] - a[1], ny = a[0] - b[0];
      const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const h = 0.5 * w0 * (1 + k * Math.cos(Math.atan2(q[1] - cy, q[0] - cx) - thick));
      out.push([q[0] + nx * h, q[1] + ny * h]); inn.push([q[0] - nx * h, q[1] - ny * h]);
    });
    const g = this.g;
    const trace = (r: P2[]) => { r.forEach(([x0, y0], i) => { const [x, y] = this.P(x0, y0); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); };
    g.beginPath(); trace(out); trace(inn.reverse());
    g.fillStyle = col; g.fill("evenodd");
  }
  band(pts: P2[], fill: string, w: number, rim: number, cap: CanvasLineCap = "butt") {
    const g = this.g; g.lineCap = cap; g.lineJoin = "round";
    this.path(pts, false); g.strokeStyle = INK; g.lineWidth = w + 2 * rim; g.stroke();
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
    g.lineCap = "round";
  }
}

const asPen = (target: Pen | CanvasRenderingContext2D): Pen =>
  target instanceof Pen ? target : new Pen(target);

const ellPts = (cx: number, cy: number, rx: number, ry: number, a0 = 0, a1 = 360, rot = 0, n = 48): P2[] => {
  const r = rad(rot), pts: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = rad(a0 + ((a1 - a0) * i) / n), x = rx * Math.cos(a), y = ry * Math.sin(a);
    pts.push([cx + x * Math.cos(r) - y * Math.sin(r), cy + x * Math.sin(r) + y * Math.cos(r)]);
  }
  return pts;
};

const rrect = (x0: number, y0: number, x1: number, y1: number, r: number, n = 8): P2[] => {
  const pts: P2[] = [];
  for (const [cx, cy, a] of [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]])
    for (let i = 0; i <= n; i++) pts.push([cx + r * Math.cos(rad(a + (90 * i) / n)), cy + r * Math.sin(rad(a + (90 * i) / n))]);
  return pts;
};

const taper = (p: Pen, a: P2, b: P2, wa: number, wb: number, col = INK) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  p.poly([[a[0] + nx * wa / 2, a[1] + ny * wa / 2], [b[0] + nx * wb / 2, b[1] + ny * wb / 2],
  [b[0] - nx * wb / 2, b[1] - ny * wb / 2], [a[0] - nx * wa / 2, a[1] - ny * wa / 2]], col, 0);
  p.dot(a[0], a[1], wa / 2, col); p.dot(b[0], b[1], wb / 2, col);
};

// ---------------- contours ----------------
export type Blob = { a: number; b: number; nTop: number; nBot: number; egg: number; asym: number; rot: number; noise: number; seed: number };

export const blobPts = (cx: number, cy: number, B: Blob, n = 72): P2[] => {
  const ph = [rnd(B.seed, 11), rnd(B.seed, 12), rnd(B.seed, 13)].map((v) => v * Math.PI * 2);
  const pts: P2[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = 2 / (s < 0 ? B.nTop : B.nBot);
    let X = Math.sign(c) * Math.abs(c) ** e;
    const Y = Math.sign(s) * Math.abs(s) ** e;
    X *= (1 + B.egg * Y) * (1 + B.asym * Math.sign(X));
    const r = 1 + B.noise * (Math.cos(2 * t + ph[0]) + 0.7 * Math.cos(3 * t + ph[1]) + 0.5 * Math.cos(4 * t + ph[2]));
    const x = B.a * X * r, y = B.b * Y * r;
    pts.push([cx + x * Math.cos(B.rot) - y * Math.sin(B.rot), cy + x * Math.sin(B.rot) + y * Math.cos(B.rot)]);
  }
  return pts;
};

export const headBlob = (seed: number, a = 118, facing = 0): Blob => ({
  a, b: a * (0.94 + 0.08 * (rnd(seed, 1) - 0.5)),
  nTop: 1.75 + 0.3 * (rnd(seed, 2) - 0.5), nBot: 2.3 + 0.3 * (rnd(seed, 3) - 0.5),
  egg: -0.12 + 0.06 * (rnd(seed, 4) - 0.5),
  asym: (0.06 + 0.04 * rnd(seed, 5)) * (facing || (rnd(seed, 6) < 0.5 ? -1 : 1)),
  rot: rad(8 * (rnd(seed, 7) - 0.5)), noise: 0.008, seed,
});

export const thickAngle = (light: number) => Math.atan2(-Math.sin(light) + 0.8, -Math.cos(light));
const DEF_LIGHT = rad(-120);

// ---------------- faces & extended story expressions ----------------
export type Expr =
  | "neutral" | "stern" | "grin" | "laugh" | "whistle" | "nervous" | "shock"
  | "relief" | "relief_open" | "dazed" | "pained" | "smile" | "smile_closed" | "lick"
  | "happy" | "curious" | "amazed" | "greedy" | "furious" | "regretful" | "sad" | "cry" | "gasp" | "proud"
  | "strain" | "determined" | "smug" | "despair" | "sleep";

type EyeK = "dot" | "small" | "lid" | "slit" | "happy" | "dash" | "squeeze" | "shock" | "shockHalf" | "spiral" | "sad" | "sleep";
type MouthK = "dash" | "frown" | "smirk" | "smile" | "smileWide" | "grin" | "laugh" | "o" | "O" | "wave" | "teeth" | "lick";

const FACE: Record<Expr, { eye: [EyeK, EyeK]; brow: [number, number]; mouth: MouthK }> = {
  neutral: { eye: ["lid", "lid"], brow: [0, -1], mouth: "dash" },
  stern: { eye: ["lid", "lid"], brow: [3, -2], mouth: "frown" },
  grin: { eye: ["happy", "happy"], brow: [-3, -3], mouth: "grin" },
  laugh: { eye: ["squeeze", "squeeze"], brow: [-4, -4], mouth: "laugh" },
  whistle: { eye: ["dash", "dash"], brow: [-2, -4], mouth: "o" },
  nervous: { eye: ["small", "small"], brow: [-3, 2], mouth: "wave" },
  shock: { eye: ["shock", "shock"], brow: [-7, -6], mouth: "O" },
  relief: { eye: ["happy", "happy"], brow: [-2, 1], mouth: "smileWide" },
  relief_open: { eye: ["happy", "happy"], brow: [-2, 1], mouth: "grin" },
  dazed: { eye: ["spiral", "spiral"], brow: [-3, 2], mouth: "wave" },
  pained: { eye: ["sad", "sad"], brow: [-4, 4], mouth: "wave" },
  smile: { eye: ["dot", "dot"], brow: [0, -1], mouth: "smirk" },
  smile_closed: { eye: ["happy", "happy"], brow: [0, -1], mouth: "smile" },
  lick: { eye: ["dot", "dot"], brow: [0, -1], mouth: "lick" },
  happy: { eye: ["happy", "happy"], brow: [-3, -2], mouth: "smileWide" },
  curious: { eye: ["dot", "dot"], brow: [-5, 1], mouth: "o" },
  amazed: { eye: ["shock", "shock"], brow: [-7, -7], mouth: "grin" },
  greedy: { eye: ["slit", "slit"], brow: [5, -4], mouth: "lick" },
  furious: { eye: ["slit", "lid"], brow: [7, -4], mouth: "teeth" },
  regretful: { eye: ["sad", "sad"], brow: [-4, 4], mouth: "frown" },
  sad: { eye: ["sad", "sad"], brow: [-4, 4], mouth: "wave" },
  cry: { eye: ["squeeze", "squeeze"], brow: [-5, 4], mouth: "frown" },
  gasp: { eye: ["shock", "shock"], brow: [-8, -6], mouth: "O" },
  proud: { eye: ["happy", "lid"], brow: [-2, -3], mouth: "smileWide" },
  // Pipeline story expressions
  strain: { eye: ["squeeze", "slit"], brow: [5, -3], mouth: "teeth" },
  determined: { eye: ["lid", "lid"], brow: [4, -3], mouth: "dash" },
  smug: { eye: ["slit", "slit"], brow: [3, -4], mouth: "smirk" },
  despair: { eye: ["sad", "sad"], brow: [-6, 5], mouth: "frown" },
  sleep: { eye: ["sleep", "sleep"], brow: [-1, -1], mouth: "smile" },
};

const EXPR_ALIASES: Record<string, Expr> = {
  wonder: "amazed", awe: "amazed", stunned: "shock", jawdrop: "shock",
  ashamed: "regretful", worried: "nervous", scared: "shock", angry: "furious", mad: "furious",
  content: "relief", peaceful: "sleep", sleeping: "sleep", asleep: "sleep",
  excited: "grin", delighted: "laugh", cower: "shock",
  effort: "strain", strained: "strain", exhausted: "strain", tired: "pained", wince: "pained",
  focus: "determined", focused: "determined", count: "smug", point: "laugh", laughing: "laugh",
  eager: "grin", plead: "sad", weary: "pained", hopeful: "smile",
  surprised: "shock", calm: "smile_closed",
};

const resolveExpr = (raw?: string): Expr => {
  if (!raw) return "neutral";
  const k = raw.toLowerCase();
  if (k in FACE) return k as Expr;
  return EXPR_ALIASES[k] ?? "neutral";
};

const halfLid = (k: EyeK): EyeK => (k === "dot" || k === "small" || k === "sad" ? "lid" : k === "lid" ? "slit" : k === "shock" ? "shockHalf" : k);
const eyeKind = (k: EyeK, lid: number): EyeK =>
  lid >= 1 && k !== "happy" && k !== "squeeze" && k !== "spiral" && k !== "sleep" ? "dash" : lid > 0 ? halfLid(k) : k;
const lidOf = (b: boolean | number | undefined) => (b === true ? 1 : Number(b) || 0);

const eye = (p: Pen, kind: EyeK, x: number, ey: number, u: number, side: number, look: number, skin: string, lookY = 0) => {
  const lx = x + look * 3.2 * u, ly = ey + lookY * 3.2 * u, lw = 3.8 * u;
  switch (kind) {
    case "dot": p.ell(lx, ly, 3.8 * u, 5.5 * u, INK, 0); break;
    case "small": p.ell(lx, ly, 3 * u, 4.4 * u, INK, 0); break;
    case "sad":
      p.ell(lx, ly + 1.5 * u, 4.0 * u, 5.0 * u, INK, 0);
      p.arc(x, ey + 5.5 * u, 7 * u, 3 * u, 15, 165, 1.8 * u, "#8bd4ff"); // moist lower rim
      break;
    case "lid": p.ell(lx, ly - u, 7 * u, 6 * u, INK, 0, 0, 180); p.stroke([[x - 9 * u, ey - u], [x + 9 * u, ey - u]], lw); break;
    case "slit": p.ell(lx, ly, 7 * u, 2.6 * u, INK, 0, 0, 180); p.stroke([[x - 9 * u, ey], [x + 9 * u, ey]], lw); break;
    case "happy": p.arc(x, ey + 3 * u, 8 * u, 6 * u, 200, 340, lw); break;
    case "sleep":
      // Peaceful closed eyelid resting downward with gentle lash line
      p.arc(x, ey - 2 * u, 8.5 * u, 5.5 * u, 15, 165, lw);
      p.stroke([[x + side * 7 * u, ey + 2 * u], [x + side * 10 * u, ey + 4.5 * u]], 2.4 * u);
      break;
    case "dash": p.stroke([[x - 8.5 * u, ey], [x + 8.5 * u, ey]], lw); break;
    case "squeeze": p.stroke([[x + 6 * u * side, ey - 5 * u], [x - 6 * u * side, ey], [x + 6 * u * side, ey + 5 * u]], lw); break;
    case "shock": case "shockHalf":
      p.ell(x, ey, 11 * u, 11 * u, WHITE, 2.6 * u); p.dot(lx - side * 1.5 * u, ly + 1.0 * u, 3 * u);
      if (kind === "shockHalf") { p.ell(x, ey, 11 * u, 11 * u, skin, 0, 180, 360); p.stroke([[x - 11 * u, ey], [x + 11 * u, ey]], 2.6 * u); }
      break;
    default: {
      const s: P2[] = [];
      for (let t = 1; t < 15; t++) s.push([x + Math.cos(t * 0.9) * t * 0.55 * u, ey + Math.sin(t * 0.9) * t * 0.55 * u]);
      p.stroke(s, 2.4 * u);
    }
  }
};

const dmouth = (p: Pen, mx: number, y: number, rx: number, ry: number, u: number, tongue = false) => {
  p.ell(mx, y, rx, ry, MOUTH, 0, 0, 180);
  p.clip([[mx - rx, y], [mx + rx, y], [mx + rx, y + 3 * u], [mx - rx, y + 3 * u]], () => p.ell(mx, y, rx, ry, WHITE, 0, 0, 180));
  if (tongue) p.ell(mx + 2 * u, y + 0.62 * ry, 0.4 * rx, 0.28 * ry, TONGUE, 0);
  p.ell(mx, y, rx, ry, null, 3 * u, 0, 180);
};

const mouth = (p: Pen, kind: MouthK, mx: number, my: number, u: number, k = 1) => {
  const mw = 4 * u;
  switch (kind) {
    case "dash": p.stroke([[mx - 5.5 * u * k, my], [mx + 5.5 * u * k, my - 0.8 * u]], mw); break;
    case "frown": p.arc(mx, my + 3 * u, 6.5 * u * k, 3.5 * u, 200, 340, mw); break;
    case "smirk": p.arc(mx + u, my - 3 * u, 7 * u * k, 4 * u, 10, 150, mw); break;
    case "smile": p.arc(mx, my - 3 * u, 8 * u * k, 4.5 * u, 20, 160, mw); break;
    case "smileWide": p.arc(mx, my - 4 * u, 11 * u * k, 6 * u, 15, 165, mw); break;
    case "grin": dmouth(p, mx, my - u, 12 * u * k, 8 * u, u); break;
    case "laugh": dmouth(p, mx, my, 16 * u * k, 11 * u, u, true); break;
    case "o": p.ell(mx + 4 * u, my, 3.5 * u, 4 * u, MOUTH, 2.8 * u); break;
    case "O": p.ell(mx, my + 2 * u, 9 * u * k, 11 * u, MOUTH, 3.2 * u); break;
    case "wave": { const s: P2[] = []; for (let i = 0; i <= 12; i++) s.push([mx - 9 * u * k + i * 1.5 * u * k, my + 1.5 * u * Math.sin(i * 1.3)]); p.stroke(s, 3 * u); break; }
    case "teeth":
      p.poly([[mx - 12 * u * k, my - 4 * u], [mx + 12 * u * k, my - 4 * u], [mx + 11 * u * k, my + 4 * u], [mx - 11 * u * k, my + 4 * u]], WHITE, 3 * u);
      for (const j of [-1, 0, 1]) p.stroke([[mx + j * 6 * u * k, my - 4 * u], [mx + j * 6 * u * k, my + 4 * u]], 1.5 * u);
      break;
    case "lick": p.arc(mx, my - 3 * u, 8 * u * k, 4.5 * u, 20, 160, mw); p.ell(mx + 6 * u * k, my + 3 * u, 3.6 * u, 4.6 * u, TONGUE, 2.4 * u); break;
  }
};

const drawFaceSweat = (p: Pen, sx: number, sy: number, u: number) => {
  const pts: P2[] = [[sx, sy - 9 * u], [sx + 5 * u, sy + 1 * u], [sx, sy + 6 * u], [sx - 5 * u, sy + 1 * u]];
  p.poly(pts, "#8ee0ff", 2.0 * u);
  p.dot(sx - 1.4 * u, sy + 1 * u, 1.4 * u, WHITE);
};

const faceFront = (
  p: Pen, cx: number, cy: number, W: number, expr: Expr, facing: number, look: number, lid: number,
  brim: boolean, skin: string, moustache?: string, stout = false, sweat = 0, lookY = 0,
) => {
  const u = W / 100, F = FACE[expr], fx = cx + 7 * u * facing;
  const ex = (F.eye[0] === "shock" ? 12 : 13) * u, ey = cy;
  for (const side of [-1, 1]) {
    const x = fx + side * ex;
    const kind = eyeKind(F.eye[(facing ? side === facing : side > 0) ? 1 : 0], lid);
    eye(p, kind, x, ey, u, side, look, skin, lookY);
    const [dI, dO] = F.brow, by = ey - (brim ? 17 : 20) * u;
    if (kind === "shock" || kind === "shockHalf") p.arc(x, by - 6 * u, 9 * u, 3 * u, 200, 340, 4 * u);
    else if (kind === "sleep") p.arc(x, by + 2 * u, 8 * u, 2.5 * u, 195, 345, 2.8 * u);
    else taper(p, [x - side * 8.5 * u, by + dI * u], [x + side * 8.5 * u, by + dO * u], 5 * u, 2.5 * u);
  }
  if (expr === "shock" || expr === "gasp") {
    // Comic impact accent ticks flanking upper crown (Flying Thunder reaction signature)
    for (const sx of [-1, 1]) {
      p.stroke([[cx + sx * 52 * u, cy - 30 * u], [cx + sx * 62 * u, cy - 38 * u]], 2.6 * u, INK);
      p.stroke([[cx + sx * 54 * u, cy - 16 * u], [cx + sx * 65 * u, cy - 18 * u]], 2.2 * u, INK);
    }
  }
  const mx = cx + 8 * u * facing, my = cy + 20 * u;
  mouth(p, F.mouth, mx, my, u);
  if (expr === "sleep") {
    p.ell(fx - 20 * u, cy + 12 * u, 6.5 * u, 3.8 * u, "#f6a29a", 0);
    p.ell(fx + 20 * u, cy + 12 * u, 6.5 * u, 3.8 * u, "#f6a29a", 0);
  }
  if (moustache) for (const s of [-1, 1])
    taper(p, [mx + s * 1.5 * u, cy + 12.5 * u], [mx + s * (stout ? 19 : 15) * u, cy + (stout ? 10.5 : 15) * u], stout ? 5.5 * u : 4.5 * u, 1.6 * u, moustache);
  if (expr === "nervous" || expr === "gasp" || expr === "strain" || sweat > 0.15) {
    drawFaceSweat(p, cx + 38 * u * (facing || 1), cy - 16 * u, u);
  }
};

const drawGlassesFront = (p: Pen, cx: number, cy: number, W: number, facing: number) => {
  const u = W / 100, fx = cx + 7 * u * facing, ex = 13 * u;
  for (const s of [-1, 1]) p.ell(fx + s * ex, cy, 11 * u, 11 * u, null, 2.2 * u);
  p.stroke([[fx - 2 * u, cy], [fx + 2 * u, cy]], 2.2 * u);
};
const drawGlassesSide = (p: Pen, hx: number, hy: number, W: number) => {
  const u = W / 100, ex = hx + 27 * u;
  p.ell(ex, hy, 11 * u, 11 * u, null, 2.2 * u);
  p.stroke([[ex - 11 * u, hy], [hx - 10 * u, hy + 2 * u]], 2 * u);
};

const faceSide = (
  p: Pen, hx: number, hy: number, W: number, expr: Expr, lid: number, brim: boolean,
  skin: string, moustache?: string, stout = false, sweat = 0, lookY = 0,
) => {
  const u = W / 100, F = FACE[expr], ex = hx + 27 * u, ey = hy;
  const kind = eyeKind(F.eye[1], lid);
  eye(p, kind, ex, ey, u, 1, 0.6, skin, lookY);
  const by = ey - (brim ? 17 : 20) * u, [dI, dO] = F.brow;
  if (kind === "shock" || kind === "shockHalf") p.arc(ex, by - 6 * u, 9 * u, 3 * u, 200, 340, 4 * u);
  else if (kind === "sleep") p.arc(ex, by + 2 * u, 7.5 * u, 2.5 * u, 195, 345, 2.8 * u);
  else taper(p, [ex + 8 * u, by + dI * u], [ex - 7 * u, by - u + dO * u], 5 * u, 2.5 * u);
  p.stroke([[hx + 44 * u, hy + 4 * u], [hx + 47.5 * u, hy + 9 * u], [hx + 43 * u, hy + 10 * u]], 3 * u);
  mouth(p, F.mouth, hx + 33 * u, hy + 21 * u, u, 0.62);
  if (expr === "sleep") p.ell(hx + 22 * u, hy + 12 * u, 6 * u, 3.5 * u, "#f6a29a", 0);
  if (moustache) taper(p, [hx + 41 * u, hy + 13.5 * u], [hx + 25 * u, hy + (stout ? 11.5 : 16) * u], stout ? 5.5 * u : 4.5 * u, 1.6 * u, moustache);
  if (expr === "nervous" || expr === "gasp" || expr === "strain" || sweat > 0.15) {
    drawFaceSweat(p, hx - 22 * u, hy - 18 * u, u);
  }
};

// ---------------- hats (straw, straw_cap, top hat, workman cap, bonnet, fedora, hair) ----------------
const BONNET = "#e9cf8f", BONNET_BRIM = "#d6b46a";
const hatBehind = (p: Pen, o: Outfit, H: Blob, cx: number, hc: number, light: number, thick: number, ow: number, side: boolean) => {
  const W = 2 * H.a, HH = 2 * H.b, u = W / 100;
  if (o.hat === "caveman") {
    // Shaggy spiked prehistoric hair aura wrapping behind head (`Prehistoric MindDoodlers Character Sheet`)
    const hcol = o.hair ?? "#4e2e1d";
    const pts: P2[] = [];
    const spikes = 16;
    for (let i = 0; i <= spikes; i++) {
      const ang = rad(165 + (i / spikes) * 210);
      const rBoost = i % 2 === 0 ? 1.26 : 1.07;
      pts.push([cx + (side ? -6 * u : 0) + Math.cos(ang) * H.a * rBoost, hc + Math.sin(ang) * H.b * rBoost]);
    }
    pts.push([cx + H.a * 0.88, hc + H.b * 0.36], [cx - H.a * 0.88, hc + H.b * 0.36]);
    p.shadedFill(pts, hcol, mul(hcol, SH_FELT), light, H.a * 1.25, 0.35);
    p.poly(pts, null, ow);
    return;
  }
  if (o.hat === "bun" || o.hat === "grandma_bun") {
    const hcol = o.hat === "grandma_bun" ? (o.hair ?? "#e6e2dc") : (o.hair ?? "#663e26");
    const bx = side ? cx - H.a * 0.85 : cx - (H.a * 0.12);
    const by = hc - H.b * 0.96;
    p.ell(bx, by, 18 * u, 16 * u, hcol, ow);
    return;
  }
  if (o.hat === "pigtails") {
    const hcol = o.hair ?? "#6e4228";
    const dir = side ? -1 : 1;
    const drawTail = (sx: number) => {
      const pPts: P2[] = [[cx + sx * H.a * 0.92, hc - 6 * u], [cx + sx * (H.a + 26 * u), hc - 14 * u], [cx + sx * (H.a + 18 * u), hc + 10 * u], [cx + sx * H.a * 0.95, hc + 4 * u]];
      p.poly(pPts, hcol, ow * 0.9);
    };
    if (side) drawTail(dir);
    else { drawTail(-1); drawTail(1); }
    return;
  }
  if (o.hat !== "bonnet") return;
  const bb = blobPts(cx - (side ? 12 : 0) * (H.a / 50), hc - 0.07 * 2 * H.b, { ...H, a: H.a * 1.17, b: H.b * 1.13, asym: 0, egg: 0.04, seed: H.seed + 3 });
  p.shadedFill(bb, BONNET, mul(BONNET, SH_CLOTH), light, H.a * 1.17);
  p.inkRing(bb, ow * 0.85, thick);
};

const hatOn = (p: Pen, o: Outfit, hp: P2[], H: Blob, cx: number, hc: number, light: number, seed: number, facing: number, side: boolean) => {
  const W = 2 * H.a, HH = 2 * H.b, u = W / 100, crown = hc - H.b, ow = 0.85 * 5 * u;
  const a = H.rot + rad(3.5 * (rnd(seed, 20) - 0.5));
  const R = (pts: P2[]) => rotPts(pts, a, cx, hc);
  const sag = (yb: number, wb: number): P2[] => {
    const base: P2[] = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; base.push([cx + wb * (2 * t - 1), yb + 3 * u * (1 - (2 * t - 1) ** 2)]); }
    return base;
  };
  if (o.hat === "straw") {
    const yb = crown + 0.25 * HH, ht = 0.38 * HH, wb = 0.36 * W, wt = 0.26 * W;
    const body = R([...sag(yb, wb).reverse(), [cx - wt, yb - ht * 0.82], [cx, yb - ht * 1.04], [cx + wt, yb - ht * 0.82]]);
    p.shadedFill(body, "#edd077", "#c49b3e", light, wt, 0.4);
    p.clip(body, () => {
      for (let row = 0; row < 3; row++) {
        const ry = yb - (0.14 + row * 0.09) * HH;
        p.stroke(R([[cx - wb, ry], [cx + wb, ry]]), 1.1 * u, "#b88930");
      }
      p.band(R([[cx - wb, yb - 0.08 * HH], [cx + wb, yb - 0.08 * HH]]), o.ribbon ?? "#b84a39", 0.085 * HH, 0.7 * u);
    });
    p.poly(body, null, ow);
    const [bx, by] = R([[cx + (side ? 6 * u : 2 * u * facing), yb + 2 * u]])[0];
    p.ell(bx, by, side ? 0.62 * W : 0.60 * W, 0.068 * HH, "#dfba58", ow, 0, 360, (a * 180) / Math.PI);
    p.arc(bx, by, side ? 0.52 * W : 0.50 * W, 0.045 * HH, 15, 165, 1.3 * u, "#b5852d");
  } else if (o.hat === "straw_cap") {
    // Brimmed golden straw work cap (Worker A): woven crown hugging skull + forward straw sun visor
    const cut = crown + 0.30 * HH;
    const keep = (x: number, y: number) => y < cut;
    const n = hp.length, startIdx = Math.max(0, hp.findIndex(([x, y], i) => keep(x, y) && !keep(hp[(i + n - 1) % n][0], hp[(i + n - 1) % n][1])));
    const arc = [...hp.slice(startIdx), ...hp.slice(0, startIdx)].filter(([x, y]) => keep(x, y))
      .map(([x, y]) => [cx + (x - cx) * 1.04, hc + (y - hc) * 1.04] as P2);
    if (arc.length < 3) return;
    p.shadedFill(arc, "#edd077", "#c49b3e", light, H.a, 0.35);
    p.clip(arc, () => {
      for (let row = 0; row < 2; row++) {
        const ry = cut - (0.09 + row * 0.08) * HH;
        p.stroke(R([[cx - 0.55 * W, ry], [cx + 0.55 * W, ry]]), 1.1 * u, "#b5842c");
      }
      p.band(R([[cx - 0.55 * W, cut - 0.04 * HH], [cx + 0.55 * W, cut - 0.04 * HH]]), o.ribbon ?? "#b84a39", 0.06 * HH, 0.6 * u);
    });
    p.poly(arc, null, ow);
    const deg = (a * 180) / Math.PI;
    if (side) {
      p.poly(R([[cx + 36 * u, cut - 2 * u], [cx + 76 * u, cut + 4 * u], [cx + 36 * u, cut + 7 * u]]), "#d6ad48", ow);
    } else {
      const s = facing || 1, [px, py] = R([[cx + s * 5 * u, cut + 1.5 * u]])[0];
      p.ell(px, py, 36 * u, 0.065 * HH, "#d6ad48", ow, 0, 180, deg);
    }
  } else if (o.hat === "cap" || o.hat === "hair") {
    const cut = crown + (o.hat === "cap" ? 0.3 : 0.42) * HH;
    const keep = (x: number, y: number) => y < cut || (side && o.hat === "hair" && x < cx - 6 * u && y < hc + 0.42 * H.b);
    const n = hp.length, startIdx = Math.max(0, hp.findIndex(([x, y], i) => keep(x, y) && !keep(hp[(i + n - 1) % n][0], hp[(i + n - 1) % n][1])));
    const arc = [...hp.slice(startIdx), ...hp.slice(0, startIdx)].filter(([x, y]) => keep(x, y))
      .map(([x, y]) => [cx + (x - cx) * 1.03, hc + (y - hc) * 1.03] as P2);
    if (arc.length < 3) return;
    if (o.hat === "hair") {
      const [x0, y0] = arc[arc.length - 1], [x1, y1] = arc[0];
      for (let i = 1; i < 6; i++) arc.push([x0 + ((x1 - x0) * i) / 6, y0 + ((y1 - y0) * i) / 6 + (i % 2 ? 4 * u : 0)]);
    }
    const col = o.hat === "cap" ? (o.cap ?? "#4d6b8a") : (o.hair ?? "#5a3b2a");
    p.shadedFill(arc, col, mul(col, SH_FELT), light, H.a, 0.35);
    p.poly(arc, null, ow);
    if (o.hat === "hair") {
      const s = side ? -1 : facing || 1;
      p.stroke([[cx + s * 10 * u, cut - 30 * u], [cx + s * 2 * u, cut - 12 * u]], 1.2 * u);
    }
    if (o.hat === "cap") {
      const deg = (a * 180) / Math.PI;
      if (side) p.poly(R([[cx + 40 * u, cut - 2 * u], [cx + 74 * u, cut + 4 * u], [cx + 40 * u, cut + 6 * u]]), shade(col, 0.8), ow);
      else {
        const s = facing || (rnd(seed, 21) < 0.5 ? -1 : 1), [px, py] = R([[cx + s * 4 * u, cut + 1.5 * u]])[0];
        p.ell(px, py, 32 * u, 0.06 * HH, shade(col, 0.8), ow, 0, 180, deg);
      }
    }
  } else if (o.hat === "fedora") {
    const yb = crown + 0.25 * HH, ht = 0.42 * HH, wb = 0.36 * W, wt = 0.28 * W, col = "#5e5668";
    const body = R([...sag(yb, wb).reverse(), [cx - wt, yb - ht], [cx - 0.1 * wt, yb - ht * 0.85], [cx + wt, yb - ht]]);
    p.shadedFill(body, col, mul(col, SH_FELT), light, wt, 0.4);
    p.clip(body, () => p.band(R([[cx - wb, yb - 0.08 * HH], [cx + wb, yb - 0.08 * HH]]), o.ribbon ?? "#d4a644", 0.09 * HH, 0.6 * u));
    p.poly(body, null, ow);
    const [bx, by] = R([[cx + (side ? 6 * u : 2 * u * facing), yb + 1.5 * u]])[0];
    p.ell(bx, by, side ? 0.52 * W : 0.48 * W, 0.055 * HH, shade(col, 0.85), ow, 0, 360, (a * 180) / Math.PI);
  } else if (o.hat === "tophat") {
    const yb = crown + 0.22 * HH, ht = 0.82 * HH, wb = 0.31 * W, wt = 0.34 * W, col = "#423a4f";
    const body = R([...sag(yb, wb).reverse(), [cx - wt, yb - ht], [cx + wt, yb - ht]]);
    p.shadedFill(body, col, mul(col, SH_FELT), light, wt, 0.4);
    p.clip(body, () => p.band(R([[cx - wt - 4 * u, yb - 0.13 * HH], [cx + wt + 4 * u, yb - 0.13 * HH]]), o.ribbon ?? "#f0bc3c", 0.14 * HH, 0.8 * u));
    p.poly(body, null, ow);
    const [bx, by] = R([[cx, yb + 1 * u]])[0];
    p.ell(bx, by, 0.46 * W, 0.05 * HH, "#352e40", ow, 0, 360, (a * 180) / Math.PI);
  } else if (o.hat === "bonnet") {
    const [bx, by] = R([[cx + (side ? 6 * u : 0), crown + 0.16 * HH]])[0];
    p.arc(bx, by, 0.5 * W, 0.2 * HH, 200, 340, 7 * u, BONNET_BRIM);
    p.arc(bx, by, 0.5 * W + 3.5 * u, 0.2 * HH + 3.5 * u, 200, 340, 1.2 * u);
    const cy = hc + H.b * 0.98;
    p.stroke([[cx - 14 * u, cy - 4 * u], [cx, cy + 2 * u], [cx + 14 * u, cy - 4 * u]], 2 * u, BONNET_BRIM);
  } else if (o.hat === "crown") {
    const yb = crown + 0.22 * HH, cw = 0.28 * W, ch = 0.34 * HH;
    const crownPts = R([
      [cx - cw, yb],
      [cx - cw * 1.08, yb - ch * 0.92],
      [cx - cw * 0.45, yb - ch * 0.44],
      [cx, yb - ch * 1.05],
      [cx + cw * 0.45, yb - ch * 0.44],
      [cx + cw * 1.08, yb - ch * 0.92],
      [cx + cw, yb],
    ]);
    p.shadedFill(crownPts, "#f5c842", "#c48d24", light, cw, 0.4);
    p.poly(crownPts, null, ow);
    p.dot(cx, yb - ch * 0.35, 3.2 * u, "#d93b3b");
  } else if (o.hat === "goggles" || o.hat === "bun" || o.hat === "grandma_bun" || o.hat === "pigtails" || o.hat === "caveman") {
    const cut = crown + (o.hat === "caveman" ? 0.36 : 0.42) * HH;
    const keep = (x: number, y: number) => y < cut || (side && x < cx - 6 * u && y < hc + 0.42 * H.b);
    const n = hp.length, startIdx = Math.max(0, hp.findIndex(([x, y], i) => keep(x, y) && !keep(hp[(i + n - 1) % n][0], hp[(i + n - 1) % n][1])));
    const arc = [...hp.slice(startIdx), ...hp.slice(0, startIdx)].filter(([x, y]) => keep(x, y))
      .map(([x, y]) => [cx + (x - cx) * 1.03, hc + (y - hc) * 1.03] as P2);
    if (arc.length >= 3) {
      const col = o.hat === "grandma_bun" ? (o.hair ?? "#e6e2dc") : (o.hair ?? "#5a3b2a");
      p.shadedFill(arc, col, mul(col, SH_FELT), light, H.a, 0.35);
      // Open scalp rim stroke only — prevents an artificial straight black bar across the forehead.
      p.stroke(arc, ow);
    }
    if (o.hat === "goggles") {
      const gy = crown + 0.20 * HH;
      p.band(R([[cx - H.a * 0.96, gy], [cx + H.a * 0.96, gy]]), "#543220", 6 * u, 1.5 * u);
      if (side) {
        p.ell(cx + 18 * u, gy, 12 * u, 11 * u, "#8ad8e8", ow * 0.9);
      } else {
        const fx = cx + facing * 5 * u;
        for (const s of [-1, 1]) {
          p.ell(fx + s * 14 * u, gy, 11 * u, 10.5 * u, "#b8823c", ow * 0.8);
          p.ell(fx + s * 14 * u, gy, 7.5 * u, 7.2 * u, "#94e0f0", 1.5 * u);
        }
      }
    }
  }
  // Jawline beard / stubble (`caveman` whisker stubble + `King`/`Wise Elder` round beard without flat cheek-cut bar)
  if (o.beard) {
    if (o.hat === "caveman") {
      // Crisp lower-jaw stubble ticks matching `Prehistoric MindDoodlers Character Sheet.png`
      for (let i = -5; i <= 5; i++) {
        const ang = rad(90 + i * 11);
        const bx = cx + Math.cos(ang) * H.a * 0.88;
        const by = hc + Math.sin(ang) * H.b * 0.86;
        p.stroke([[bx, by], [bx + Math.cos(ang) * 7 * u, by + Math.sin(ang) * 7 * u]], 2.1 * u, INK);
      }
    } else {
      const bCol = o.beard;
      const jawPts: P2[] = [];
      for (let i = 0; i <= 14; i++) {
        const a = rad(20 + (140 * i) / 14);
        jawPts.push([cx + Math.cos(a) * H.a * 1.01, hc + Math.sin(a) * H.b * 1.01]);
      }
      // Dip slightly along top center so the mouth remains uncrowded above the beard.
      const fillPts: P2[] = [
        jawPts[0],
        [cx + facing * 12 * u, hc + H.b * 0.44],
        jawPts[jawPts.length - 1],
        ...jawPts.slice().reverse(),
      ];
      p.shadedFill(fillPts, bCol, mul(bCol, SH_FELT), light, H.a * 0.8, 0.3);
      p.stroke(jawPts, ow * 0.82);
    }
  }
};

// ---------------- bodies & props ----------------
export type Arms = [P2[], P2[]];
export type Prop =
  | null
  | "yokeBuckets"
  | "coinBag"
  | "wrench"
  | "blueprint"
  | "blistered"
  | "emptyPockets"
  | "pointing"
  | "egg_basket"
  | "bread_basket"
  | "golden_egg"
  | "coin_pouch"
  | "lantern"
  | "shovel"
  | "goldPan"
  | "boots"
  | "rope"
  | "cleaver"
  | ["cleaver", number]
  | string;

export type BodyMode =
  | "crouch" | "walk" | "carry" | "lugUphill" | "walkCarry" | "dip"
  | "hammer" | "repair" | "work" | "wrench" | "valve" | "spin" | "survey" | "inspect"
  | "count" | "smug" | "despair" | "slump" | "sleep" | "point" | "laugh" | "shock"
  | "rest" | "bedSit" | "sofaSit" | "scowl" | "reach" | "kneel" | "march" | "stroll" | "stand" | "sit" | string;

const BUILD: Record<Build, { a: number; torso: number; legs: number; tw: number }> = {
  adult: { a: 118, torso: 1.1, legs: 1.4, tw: 0.8 },
  stout: { a: 118, torso: 1.15, legs: 1.32, tw: 0.92 },
  kid: { a: 112, torso: 0.85, legs: 1.0, tw: 0.72 },
};

export type FrontOpts = {
  phase?: number; expr?: string; mode?: BodyMode; look?: number; lookY?: number; blink?: boolean | number; lift?: number;
  prop?: Prop; tilt?: number; headTilt?: number; squash?: number; wave?: number;
  light?: number; facing?: -1 | 0 | 1; seed?: number;
  blistered?: boolean; sweat?: number; swing?: number; breathe?: number;
  whiteBackHead?: boolean;
  /** Planted front-view exercise pose. All three controls blend from 0 to 1. */
  warmup?: { bend: number; reach: number; nod: number };
};

export type SideOpts = {
  phase?: number; expr?: string; mode?: BodyMode; blink?: boolean | number; stomp?: number; pose?: number;
  stride?: number; light?: number; seed?: number; prop?: Prop; tilt?: number; headTilt?: number; squash?: number;
  lookY?: number; blistered?: boolean; sweat?: number; swing?: number; breathe?: number;
};

const footStroke = (p: Pen, a: P2, b: P2, w: number, col: string) => {
  if (col !== INK) p.stroke([a, b], w + 3, INK);
  p.stroke([a, b], w, col);
};

export const frontSize = (): [number, number] => [600, 1000];
export const sideSize = (): [number, number] => [600, 1000];

const propKey = (prop: Prop): string => {
  const raw = Array.isArray(prop) ? prop[0] : (prop ?? "");
  if (raw === "yoke" || raw === "buckets" || raw === "yoke_buckets") return "yokeBuckets";
  if (raw === "coin_bag" || raw === "coin_pouch" || raw === "coins") return "coinBag";
  if (raw === "pipe_wrench") return "wrench";
  if (raw === "plan" || raw === "scroll") return "blueprint";
  if (raw === "bandaged") return "blistered";
  if (raw === "empty_pockets" || raw === "pockets") return "emptyPockets";
  return raw;
};

const drawHandDot = (p: Pen, x: number, y: number, u: number, blistered = false, withTicks = false) => {
  if (!blistered) {
    p.dot(x, y, 5.5 * u);
    return;
  }
  // Reddened sore palm halo + crisp white cloth bandage wrap
  p.ell(x, y, 8.2 * u, 7.6 * u, "#f07266", 1.8 * u);
  p.poly([[x - 7.5 * u, y - 5 * u], [x + 7.5 * u, y - 5 * u], [x + 6.5 * u, y + 6 * u], [x - 6.5 * u, y + 6 * u]], "#faf4e8", 2.0 * u);
  p.stroke([[x - 6.5 * u, y - 1 * u], [x + 6.5 * u, y + 2 * u]], 1.8 * u, "#cfc5b4");
  p.stroke([[x - 5.5 * u, y + 3 * u], [x + 6 * u, y - 2 * u]], 1.6 * u, INK);
  if (withTicks) {
    for (const a of [-55, 0, 55]) {
      const r = rad(a - 90);
      p.stroke([[x + Math.cos(r) * 11 * u, y + Math.sin(r) * 11 * u], [x + Math.cos(r) * 17 * u, y + Math.sin(r) * 17 * u]], 1.9 * u, "#ef5e4f");
    }
  }
};

const drawWoodenBucket = (p: Pen, bx: number, by: number, u: number, slosh = 0) => {
  const bwT = 17 * u, bwB = 13 * u, bh = 30 * u;
  // Iron bail handle
  p.arc(bx, by - 4 * u, bwT * 0.9, 12 * u, 185, 355, 2.4 * u, "#545b68");
  // Sloshing azure water visible at rim
  p.ell(bx, by - 1 * u, bwT * 0.9, 5.5 * u, "#4ec2f2", 2.0 * u, 0, 360, clamp(slosh, -1, 1) * -10);
  p.arc(bx - 3 * u, by - 2 * u, bwT * 0.52, 2.6 * u, 180, 350, 1.8 * u, "#e4f9ff");
  // Oak bucket stave body
  p.poly([[bx - bwT, by], [bx + bwT, by], [bx + bwB, by + bh], [bx - bwB, by + bh]], "#b6753d", 2.6 * u);
  for (const sx of [-6, 0, 6]) {
    p.stroke([[bx + sx * u, by + 2 * u], [bx + sx * 0.78 * u, by + bh - 2 * u]], 1.4 * u, "#834d22");
  }
  // Twin iron hoops (L* >= 24)
  for (const hy of [6, 22]) {
    const hw = lerp2([bwT, 0], [bwB, 0], hy / bh)[0];
    p.band([[bx - hw, by + hy * u], [bx + hw, by + hy * u]], "#5a6270", 3.6 * u, 1.3 * u);
  }
};

const drawYokeBuckets = (p: Pen, tcx: number, sy: number, u: number, side: boolean, swing = 0) => {
  const sw = clamp(swing, -1, 1);
  const ang = rad(sw * 13);
  if (side) {
    // Profile yoke across shoulder: far bucket behind, near bucket in front
    p.band([[tcx - 42 * u, sy + 2 * u], [tcx + 56 * u, sy - 4 * u]], "#9c6334", 7.5 * u, 2.4 * u, "round");
    for (const [ex, ey, k] of [[-38, 2, -1], [52, -4, 1]] as const) {
      const ropeLen = 40 * u;
      const bx = tcx + ex * u + Math.sin(ang * k) * ropeLen;
      const by = sy + ey * u + Math.cos(ang * k) * ropeLen;
      p.stroke([[tcx + ex * u, sy + ey * u], [bx, by]], 2.8 * u, "#8b6940");
      drawWoodenBucket(p, bx, by, u * 0.94, sw * k);
    }
  } else {
    // Front/3-4 yoke extending symmetrically across shoulders, inside [45..555] safe margin
    const yL = tcx - 66 * u, yR = tcx + 66 * u;
    p.band([[yL, sy + 2 * u], [tcx - 16 * u, sy - 4 * u], [tcx + 16 * u, sy - 4 * u], [yR, sy + 2 * u]], "#9c6334", 8 * u, 2.5 * u, "round");
    for (const [ex, k] of [[yL, -1], [yR, 1]] as const) {
      const ropeLen = 44 * u;
      const bx = ex + Math.sin(ang) * ropeLen * 0.85;
      const by = sy + 2 * u + Math.cos(ang) * ropeLen;
      p.stroke([[ex, sy + 2 * u], [bx, by]], 2.8 * u, "#8b6940");
      drawWoodenBucket(p, bx, by, u * 0.92, sw * k);
    }
  }
};

const drawEmptyPockets = (p: Pen, tcx: number, hipY: number, T_a: number, HH: number, u: number, side: boolean) => {
  const sides = side ? [0.62, -0.52] : [-0.94, 0.94];
  for (const s of sides) {
    const px = tcx + s * T_a;
    const py = hipY + 0.04 * HH;
    const dir = Math.sign(s) || 1;
    const pkt: P2[] = [
      [px - 6 * u * dir, py],
      [px + 14 * u * dir, py + 4 * u],
      [px + 18 * u * dir, py + 28 * u],
      [px + 4 * u * dir, py + 34 * u],
      [px - 4 * u * dir, py + 18 * u],
    ];
    p.shadedFill(pkt, "#fbf7ee", "#ddd5c5", DEF_LIGHT, 20 * u, 0.35);
    p.poly(pkt, null, 2.4 * u);
    p.stroke([[px + 2 * u * dir, py + 8 * u], [px + 10 * u * dir, py + 24 * u]], 1.5 * u, "#bfb6a5");
  }
};

const drawHandProp = (p: Pen, prop: Prop, hx: number, hy: number, u: number, facing: number, swingAngle = 0, blistered = false) => {
  if (!prop) return;
  const key = propKey(prop);
  const kVal = Array.isArray(prop) ? clamp(prop[1], 0, 1) : swingAngle;
  switch (key) {
    case "yokeBuckets":
    case "emptyPockets": {
      drawHandDot(p, hx, hy, u, blistered);
      break;
    }
    case "blistered": {
      drawHandDot(p, hx, hy, u, true, true);
      break;
    }
    case "wrench": {
      // Heavy forged steel pipe wrench with red enamel handle grip & specular jaw edge
      const ang = rad(-34 + 38 * clamp(kVal, -1, 1));
      const Rh = (pts: P2[]) => rotPts(pts, ang, hx, hy);
      // Red forged grip handle
      p.band(Rh([[hx - 4 * u, hy + 14 * u], [hx + 4 * u, hy - 28 * u]]), "#c94336", 7.2 * u, 2.2 * u, "round");
      p.stroke(Rh([[hx - 1 * u, hy + 10 * u], [hx + 3 * u, hy - 24 * u]]), 2.0 * u, "#eb7a6c");
      // Steel head & hook jaw
      const jaw = Rh([
        [hx - 6 * u, hy - 26 * u],
        [hx + 22 * u, hy - 34 * u],
        [hx + 24 * u, hy - 48 * u],
        [hx + 10 * u, hy - 48 * u],
        [hx + 8 * u, hy - 40 * u],
        [hx - 4 * u, hy - 40 * u],
        [hx - 6 * u, hy - 54 * u],
        [hx + 16 * u, hy - 56 * u],
        [hx + 14 * u, hy - 64 * u],
        [hx - 12 * u, hy - 60 * u],
      ]);
      p.poly(jaw, "#8b97a8", 2.5 * u);
      // Knurled brass/steel adjusting nut
      p.poly(Rh([[hx - 2 * u, hy - 36 * u], [hx + 6 * u, hy - 36 * u], [hx + 6 * u, hy - 28 * u], [hx - 2 * u, hy - 28 * u]]), "#5b6370", 1.8 * u);
      p.stroke(Rh([[hx - 8 * u, hy - 58 * u], [hx + 11 * u, hy - 61 * u]]), 1.8 * u, "#eef5fc");
      drawHandDot(p, hx, hy, u, blistered);
      break;
    }
    case "blueprint": {
      // Unrolled cyan engineering scroll with crisp white pipe schematic
      const bx = hx + 4 * u * (facing || 1), by = hy - 8 * u;
      p.poly([[bx - 26 * u, by - 18 * u], [bx + 26 * u, by - 18 * u], [bx + 24 * u, by + 18 * u], [bx - 28 * u, by + 18 * u]], "#2d7ec9", 2.4 * u);
      // White schematic lines (spring -> pipe -> cistern)
      p.stroke([[bx - 20 * u, by + 6 * u], [bx + 4 * u, by - 4 * u], [bx + 18 * u, by - 4 * u]], 2.1 * u, "#eaf6ff");
      p.ell(bx + 16 * u, by - 4 * u, 5 * u, 5 * u, null, 1.8 * u, 0, 360, 0, "#eaf6ff");
      p.stroke([[bx - 18 * u, by - 10 * u], [bx - 4 * u, by - 10 * u]], 1.5 * u, "#9ad2ff");
      // Top & bottom rolled scroll cylinders
      p.band([[bx - 28 * u, by - 18 * u], [bx + 28 * u, by - 18 * u]], "#e6d4ae", 6.5 * u, 1.8 * u, "round");
      p.band([[bx - 29 * u, by + 18 * u], [bx + 27 * u, by + 18 * u]], "#d8c398", 6.5 * u, 1.8 * u, "round");
      drawHandDot(p, hx, hy, u, blistered);
      break;
    }
    case "coinBag": {
      // Plump gold-stitched coin bag + gleaming gold coins peeking out
      p.ell(hx + 4 * u, hy - 11 * u, 7.5 * u, 7.5 * u, "#ffe14d", 2 * u);
      p.ell(hx - 4 * u, hy - 14 * u, 6.5 * u, 6.5 * u, "#ffd230", 2 * u);
      p.poly([[hx - 8 * u, hy - 12 * u], [hx + 12 * u, hy - 12 * u], [hx + 6 * u, hy - 4 * u], [hx - 2 * u, hy - 4 * u]], "#c89634", 2 * u);
      p.ell(hx + 2 * u, hy + 8 * u, 16 * u, 14 * u, "#d4a03c", 2.4 * u);
      p.stroke([[hx - 7 * u, hy - 4 * u], [hx + 11 * u, hy - 4 * u]], 2.6 * u, "#8a5c1d");
      p.arc(hx + 2 * u, hy + 9 * u, 5.5 * u, 5.5 * u, 0, 360, 1.9 * u, "#fff39c");
      drawHandDot(p, hx, hy, u, blistered);
      break;
    }
    case "coinStack": {
      // Gleaming stack of gold coins in counting hand
      for (let i = 0; i < 3; i++) {
        const cy = hy - (2 + i * 5.5) * u;
        p.ell(hx, cy, 8.5 * u, 4.2 * u, "#ffd93b", 1.8 * u);
      }
      p.arc(hx - 2 * u, hy - 14 * u, 4 * u, 2 * u, 190, 340, 1.5 * u, "#fffbe0");
      drawHandDot(p, hx, hy + 4 * u, u, blistered);
      break;
    }
    case "golden_egg": {
      const g = p.g;
      const [gx, gy] = p.P(hx, hy - 14 * u);
      const gr = g.createRadialGradient(gx - 6 * u, gy - 8 * u, 2 * u, gx, gy, 28 * u);
      gr.addColorStop(0, "#fff8be");
      gr.addColorStop(0.35, "#ffd942");
      gr.addColorStop(1, "#c98314");
      const eggPts = ellPts(hx, hy - 14 * u, 17 * u, 23 * u);
      p.path(eggPts, true); g.fillStyle = gr; g.fill();
      p.poly(eggPts, null, 2.8 * u);
      p.arc(hx - 5 * u, hy - 22 * u, 6 * u, 8 * u, 195, 290, 2.6 * u, "#ffffff");
      p.stroke([[hx + 16 * u, hy - 34 * u], [hx + 16 * u, hy - 22 * u]], 2.2 * u, "#fff6b0");
      p.stroke([[hx + 10 * u, hy - 28 * u], [hx + 22 * u, hy - 28 * u]], 2.2 * u, "#fff6b0");
      drawHandDot(p, hx, hy + 2 * u, u, blistered);
      break;
    }
    case "egg_basket": {
      const bx = hx - 4 * u * (facing || 1), by = hy + 6 * u;
      for (const [ex, ey] of [[-12, -16], [10, -15], [0, -22]] as const) {
        p.ell(bx + ex * u, by + ey * u, 10 * u, 13 * u, "#ffd638", 2.2 * u);
        p.arc(bx + (ex - 3) * u, by + (ey - 4) * u, 3.5 * u, 5 * u, 195, 290, 1.8 * u, "#fff8c4");
      }
      p.poly([[bx - 26 * u, by - 10 * u], [bx + 26 * u, by - 10 * u], [bx + 20 * u, by + 18 * u], [bx - 20 * u, by + 18 * u]], "#c89248", 2.6 * u);
      for (const wy of [-2, 6, 12]) p.stroke([[bx - 22 * u, by + wy * u], [bx + 22 * u, by + wy * u]], 1.6 * u, "#8c5c26");
      p.band([[bx - 28 * u, by - 10 * u], [bx + 28 * u, by - 10 * u]], "#e2b164", 5 * u, 1.8 * u, "round");
      p.arc(bx, by - 10 * u, 22 * u, 24 * u, 185, 355, 3.5 * u, "#a47032");
      drawHandDot(p, hx, hy, u, blistered);
      break;
    }
    case "bread_basket": {
      const bx = hx - 3 * u * (facing || 1), by = hy + 6 * u;
      for (const [lx, ly, rot] of [[-10, -17, -15], [9, -18, 18], [0, -13, 2]] as const) {
        p.ell(bx + lx * u, by + ly * u, 13 * u, 8.5 * u, "#d89242", 2.2 * u, 0, 360, rot);
        p.stroke([[bx + (lx - 4) * u, by + (ly - 2) * u], [bx + (lx + 3) * u, by + (ly - 4) * u]], 1.8 * u, "#f5cf86");
      }
      p.poly([[bx - 24 * u, by - 10 * u], [bx + 24 * u, by - 10 * u], [bx + 18 * u, by + 16 * u], [bx - 18 * u, by + 16 * u]], "#c48e44", 2.4 * u);
      p.poly([[bx - 16 * u, by - 10 * u], [bx + 4 * u, by - 10 * u], [bx + 1 * u, by + 5 * u], [bx - 12 * u, by + 2 * u]], "#faf4e6", 1.8 * u);
      p.band([[bx - 26 * u, by - 10 * u], [bx + 26 * u, by - 10 * u]], "#e0ad60", 4.5 * u, 1.6 * u, "round");
      drawHandDot(p, hx, hy, u, blistered);
      break;
    }
    case "lantern": {
      const lx = hx + 4 * u, ly = hy + 26 * u;
      p.arc(lx, ly - 24 * u, 9 * u, 11 * u, 190, 350, 2.4 * u, "#463a44");
      p.poly([[lx - 11 * u, ly - 14 * u], [lx + 11 * u, ly - 14 * u], [lx + 14 * u, ly + 12 * u], [lx - 14 * u, ly + 12 * u]], "#ffe875", 2.4 * u);
      p.ell(lx, ly - 1 * u, 6 * u, 8 * u, "#ffae24", 0);
      p.ell(lx, ly - 2 * u, 3 * u, 4.5 * u, "#ffffff", 0);
      p.poly([[lx - 14 * u, ly - 14 * u], [lx + 14 * u, ly - 14 * u], [lx + 8 * u, ly - 22 * u], [lx - 8 * u, ly - 22 * u]], "#d49f3a", 2.2 * u);
      p.poly([[lx - 15 * u, ly + 12 * u], [lx + 15 * u, ly + 12 * u], [lx + 12 * u, ly + 18 * u], [lx - 12 * u, ly + 18 * u]], "#d49f3a", 2.2 * u);
      p.stroke([[lx - 7 * u, ly - 14 * u], [lx - 9 * u, ly + 12 * u]], 1.8 * u, "#3c323e");
      p.stroke([[lx + 7 * u, ly - 14 * u], [lx + 9 * u, ly + 12 * u]], 1.8 * u, "#3c323e");
      drawHandDot(p, hx, hy, u, blistered);
      break;
    }
    case "cleaver": {
      const ang = rad(-56 + 34 * kVal);
      const Rh = (pts: P2[]) => rotPts(pts, ang, hx, hy);
      p.band(Rh([[hx, hy + 10 * u], [hx, hy - 22 * u]]), "#8c5730", 5.5 * u, 1.8 * u, "round");
      const blade = Rh([[hx - 4 * u, hy - 22 * u], [hx + 28 * u, hy - 22 * u], [hx + 30 * u, hy - 64 * u], [hx - 4 * u, hy - 60 * u]]);
      p.poly(blade, "#5d616b", 2.6 * u);
      p.poly(Rh([[hx + 22 * u, hy - 22 * u], [hx + 28 * u, hy - 22 * u], [hx + 30 * u, hy - 64 * u], [hx + 24 * u, hy - 63 * u]]), "#a5b0bf", 0);
      p.stroke(Rh([[hx + 27 * u, hy - 24 * u], [hx + 29 * u, hy - 62 * u]]), 2 * u, "#eef4fc");
      p.dot(Rh([[hx + 20 * u, hy - 54 * u]])[0][0], Rh([[hx + 20 * u, hy - 54 * u]])[0][1], 2.2 * u, INK);
      drawHandDot(p, hx, hy, u, blistered);
      break;
    }
    case "pointing": {
      const d = facing || 1;
      drawHandDot(p, hx, hy, u, blistered);
      taper(p, [hx + 2 * u * d, hy], [hx + 17 * u * d, hy - 3 * u], 4.2 * u, 1.6 * u, SKIN);
      p.stroke([[hx + 2 * u * d, hy], [hx + 17 * u * d, hy - 3 * u]], 2 * u);
      break;
    }
    case "twoBags": {
      // Twin heavy gold coin bags offered enthusiastically
      for (const ox of [-15, 16]) {
        const bx = hx + ox * u, by = hy;
        p.ell(bx, by - 13 * u, 6.2 * u, 6.2 * u, "#ffe14d", 1.8 * u);
        p.poly([[bx - 6 * u, by - 11 * u], [bx + 8 * u, by - 11 * u], [bx + 4 * u, by - 4 * u], [bx - 2 * u, by - 4 * u]], "#c89634", 1.8 * u);
        p.ell(bx + 1 * u, by + 7 * u, 13 * u, 11.5 * u, "#d4a03c", 2.2 * u);
        p.stroke([[bx - 6 * u, by - 4 * u], [bx + 7 * u, by - 4 * u]], 2.2 * u, "#8a5c1d");
        p.arc(bx + 1 * u, by + 8 * u, 4.2 * u, 4.2 * u, 0, 360, 1.7 * u, "#fff39c");
      }
      drawHandDot(p, hx, hy, u, blistered);
      break;
    }
    case "ledger": {
      const bx = hx + 3 * u * (facing || 1), by = hy - 6 * u;
      p.poly([[bx - 16 * u, by - 14 * u], [bx + 16 * u, by - 17 * u], [bx + 18 * u, by + 13 * u], [bx - 14 * u, by + 16 * u]], "#7d452c", 2.4 * u);
      p.poly([[bx - 12 * u, by - 11 * u], [bx + 13 * u, by - 14 * u], [bx + 14 * u, by + 10 * u], [bx - 11 * u, by + 12 * u]], "#f7f1e0", 1.6 * u);
      p.stroke([[bx - 8 * u, by - 5 * u], [bx + 9 * u, by - 7 * u]], 1.4 * u, "#4c5a6e");
      p.stroke([[bx - 7 * u, by + 1 * u], [bx + 9 * u, by - 1 * u]], 1.4 * u, "#4c5a6e");
      p.stroke([[bx - 6 * u, by + 6 * u], [bx + 7 * u, by + 4 * u]], 1.4 * u, "#b84438");
      drawHandDot(p, hx, hy, u, blistered);
      break;
    }
    case "pickaxe": {
      const ang = rad(-42 + 44 * clamp(kVal, -1, 1));
      const Rh = (pts: P2[]) => rotPts(pts, ang, hx, hy);
      p.band(Rh([[hx, hy + 16 * u], [hx, hy - 38 * u]]), "#8c5730", 5.2 * u, 2.0 * u, "round");
      const head = Rh([
        [hx - 28 * u, hy - 28 * u], [hx - 8 * u, hy - 42 * u], [hx + 10 * u, hy - 42 * u], [hx + 28 * u, hy - 28 * u],
        [hx + 22 * u, hy - 24 * u], [hx + 6 * u, hy - 33 * u], [hx - 6 * u, hy - 33 * u], [hx - 22 * u, hy - 24 * u],
      ]);
      p.poly(head, "#6b7687", 2.4 * u);
      p.stroke(Rh([[hx - 24 * u, hy - 28 * u], [hx - 6 * u, hy - 39 * u], [hx + 8 * u, hy - 39 * u]]), 1.8 * u, "#dce8f5");
      drawHandDot(p, hx, hy, u, blistered);
      break;
    }
    case "mug": {
      const mx = hx + 2 * u * (facing || 1), my = hy - 12 * u;
      p.arc(mx + 12 * u, my + 2 * u, 7 * u, 9 * u, 270, 90, 2.6 * u, "#784c28");
      p.poly([[mx - 12 * u, my - 10 * u], [mx + 12 * u, my - 10 * u], [mx + 10 * u, my + 14 * u], [mx - 10 * u, my + 14 * u]], "#c88642", 2.4 * u);
      p.stroke([[mx - 11 * u, my - 3 * u], [mx + 11 * u, my - 3 * u]], 2.2 * u, "#5c6472");
      p.stroke([[mx - 10 * u, my + 7 * u], [mx + 10 * u, my + 7 * u]], 2.2 * u, "#5c6472");
      p.ell(mx, my - 12 * u, 13 * u, 5.5 * u, "#fff8e8", 2.0 * u);
      drawHandDot(p, hx, hy + 2 * u, u, blistered);
      break;
    }
    case "loaf": {
      const lx = hx + 2 * u * (facing || 1), ly = hy - 4 * u;
      p.ell(lx, ly, 16 * u, 9.5 * u, "#d69448", 2.3 * u, 0, 360, -8);
      p.stroke([[lx - 7 * u, ly - 3 * u], [lx - 2 * u, ly + 2 * u]], 1.7 * u, "#f5d38c");
      p.stroke([[lx + 1 * u, ly - 4 * u], [lx + 6 * u, ly + 1 * u]], 1.7 * u, "#f5d38c");
      drawHandDot(p, hx, hy + 2 * u, u, blistered);
      break;
    }
    case "spear": {
      const ang = rad(-18 + 26 * clamp(kVal, -1, 1));
      const Rh = (pts: P2[]) => rotPts(pts, ang, hx, hy);
      p.band(Rh([[hx, hy + 34 * u], [hx, hy - 58 * u]]), "#8a5630", 4.6 * u, 1.8 * u, "round");
      p.poly(Rh([[hx - 8 * u, hy - 54 * u], [hx + 8 * u, hy - 54 * u], [hx, hy - 78 * u]]), "#8f98a6", 2.2 * u);
      p.stroke(Rh([[hx - 2 * u, hy - 58 * u], [hx, hy - 73 * u]]), 1.5 * u, "#e4edf5");
      drawHandDot(p, hx, hy, u, blistered);
      break;
    }
    case "basket": {
      const bx = hx + 3 * u * (facing || 1), by = hy + 6 * u;
      p.arc(bx, by - 10 * u, 16 * u, 14 * u, 185, 355, 2.5 * u, "#8f6232");
      p.poly([[bx - 21 * u, by - 8 * u], [bx + 21 * u, by - 8 * u], [bx + 15 * u, by + 16 * u], [bx - 15 * u, by + 16 * u]], "#c9964e", 2.3 * u);
      for (const [fx, fy, col] of [[-7, -11, "#d95040"], [4, -13, "#78ab48"], [10, -9, "#e26a48"], [-1, -9, "#f0a848"]] as const) {
        p.ell(bx + fx * u, by + fy * u, 5.5 * u, 5.0 * u, col, 1.5 * u);
      }
      p.band([[bx - 22 * u, by - 8 * u], [bx + 22 * u, by - 8 * u]], "#deae66", 4.2 * u, 1.5 * u, "round");
      drawHandDot(p, hx, hy, u, blistered);
      break;
    }
    case "hoe": {
      const ang = rad(-30 + 36 * clamp(kVal, -1, 1));
      const Rh = (pts: P2[]) => rotPts(pts, ang, hx, hy);
      p.band(Rh([[hx, hy + 28 * u], [hx, hy - 48 * u]]), "#8f5b34", 5.0 * u, 1.8 * u, "round");
      p.poly(Rh([[hx - 4 * u, hy - 48 * u], [hx + 24 * u, hy - 40 * u], [hx + 20 * u, hy - 28 * u], [hx - 4 * u, hy - 38 * u]]), "#6d7585", 2.3 * u);
      drawHandDot(p, hx, hy, u, blistered);
      break;
    }
    case "brush": {
      const ang = rad(24 + 28 * clamp(kVal, -1, 1));
      const Rh = (pts: P2[]) => rotPts(pts, ang, hx, hy);
      p.band(Rh([[hx, hy + 10 * u], [hx, hy - 22 * u]]), "#8c5630", 4.2 * u, 1.6 * u, "round");
      p.poly(Rh([[hx - 7 * u, hy - 22 * u], [hx + 7 * u, hy - 22 * u], [hx + 11 * u, hy - 36 * u], [hx - 11 * u, hy - 36 * u]]), "#efe0b4", 2.0 * u);
      p.band(Rh([[hx - 5 * u, hy - 22 * u], [hx + 5 * u, hy - 22 * u]]), "#b89a56", 3.5 * u, 1.2 * u, "butt");
      drawHandDot(p, hx, hy, u, blistered);
      break;
    }
    case "shell": {
      const sx = hx + 4 * u * (facing || 1), sy = hy - 8 * u;
      p.ell(sx, sy, 13 * u, 11 * u, "#fff4e2", 2.2 * u, 0, 360, -10);
      p.stroke([[sx - 6 * u, sy + 6 * u], [sx - 2 * u, sy - 6 * u]], 1.4 * u, "#d4b496");
      p.stroke([[sx + 4 * u, sy + 6 * u], [sx + 1 * u, sy - 6 * u]], 1.4 * u, "#d4b496");
      p.dot(sx, sy + 2 * u, 3.0 * u, INK);
      drawHandDot(p, hx, hy + 2 * u, u, blistered);
      break;
    }
    case "flute": {
      const ang = rad(-22 + 12 * clamp(kVal, -1, 1));
      const Rh = (pts: P2[]) => rotPts(pts, ang, hx, hy);
      p.band(Rh([[hx - 10 * u, hy - 4 * u], [hx + 36 * u, hy - 14 * u]]), "#faeed4", 6.2 * u, 2.0 * u, "round");
      for (const t of [0.35, 0.52, 0.68, 0.84]) {
        const pt = Rh([[hx - 10 * u + 46 * u * t, hy - 4 * u - 10 * u * t]])[0];
        p.dot(pt[0], pt[1], 1.7 * u, INK);
      }
      drawHandDot(p, hx, hy, u, blistered);
      break;
    }
    case "phone": {
      const px = hx + 3 * u * (facing || 1), py = hy - 10 * u;
      p.poly([[px - 8 * u, py - 14 * u], [px + 8 * u, py - 14 * u], [px + 8 * u, py + 14 * u], [px - 8 * u, py + 14 * u]], "#3c4658", 2.1 * u);
      p.poly([[px - 6 * u, py - 11 * u], [px + 6 * u, py - 11 * u], [px + 6 * u, py + 9 * u], [px - 6 * u, py + 9 * u]], "#bfe6ff", 0);
      drawHandDot(p, hx, hy + 2 * u, u, blistered);
      break;
    }
    case "empty_plate": {
      const px = hx + 4 * u * (facing || 1), py = hy - 8 * u;
      p.ell(px, py, 16 * u, 10 * u, "#faf7f0", 2.2 * u);
      p.ell(px, py, 10 * u, 6 * u, "#e4dfd2", 1.5 * u);
      drawHandDot(p, hx, hy + 2 * u, u, blistered);
      break;
    }
    case "shovel": {
      const ang = rad(-26 + 34 * clamp(kVal, -1, 1));
      const Rh = (pts: P2[]) => rotPts(pts, ang, hx, hy);
      p.band(Rh([[hx, hy + 24 * u], [hx, hy - 44 * u]]), "#8f5b34", 5.0 * u, 1.8 * u, "round");
      p.poly(Rh([[hx - 8 * u, hy + 22 * u], [hx + 8 * u, hy + 22 * u], [hx + 6 * u, hy + 30 * u], [hx - 6 * u, hy + 30 * u]]), "#6b4222", 1.8 * u);
      const blade = Rh([
        [hx - 13 * u, hy - 42 * u], [hx + 13 * u, hy - 42 * u],
        [hx + 11 * u, hy - 62 * u], [hx, hy - 70 * u], [hx - 11 * u, hy - 62 * u],
      ]);
      p.poly(blade, "#788496", 2.3 * u);
      p.stroke(Rh([[hx - 7 * u, hy - 46 * u], [hx - 5 * u, hy - 61 * u]]), 1.6 * u, "#dce6f2");
      drawHandDot(p, hx, hy, u, blistered);
      break;
    }
    case "goldPan": {
      const gx = hx + 4 * u * (facing || 1), gy = hy - 8 * u;
      p.ell(gx, gy, 18 * u, 9.5 * u, "#6c7684", 2.2 * u);
      p.ell(gx, gy - 1.5 * u, 12 * u, 5.5 * u, "#4f5866", 1.3 * u);
      p.dot(gx - 3 * u, gy - 1 * u, 2.5 * u, "#f6c838");
      p.dot(gx + 4 * u, gy - 2 * u, 2.0 * u, "#ffe066");
      drawHandDot(p, hx, hy + 2 * u, u, blistered);
      break;
    }
    case "boots": {
      const bx = hx + 4 * u * (facing || 1), by = hy - 4 * u;
      p.poly([[bx - 11 * u, by - 14 * u], [bx - 1 * u, by - 14 * u], [bx + 3 * u, by + 6 * u], [bx - 12 * u, by + 6 * u]], "#6b4328", 2.1 * u);
      p.poly([[bx + 2 * u, by - 12 * u], [bx + 12 * u, by - 12 * u], [bx + 16 * u, by + 8 * u], [bx + 1 * u, by + 8 * u]], "#5a3820", 2.1 * u);
      drawHandDot(p, hx, hy - 6 * u, u, blistered);
      break;
    }
    case "rope": {
      const rx = hx + 4 * u * (facing || 1), ry = hy - 6 * u;
      p.arc(rx, ry, 13 * u, 10 * u, 0, 355, 4.2 * u, "#cfa76e");
      p.arc(rx, ry + 2 * u, 10 * u, 7.5 * u, 0, 355, 3.2 * u, "#b88d54");
      drawHandDot(p, hx, hy - 6 * u, u, blistered);
      break;
    }
  }
};

const drawClothingOverlays = (
  p: Pen, o: Outfit, tp: P2[], tcx: number, chin: number, torsoBot: number, HH: number, T_a: number,
  u: number, facing: number, light: number, thick: number, ow: number, side: boolean,
) => {
  p.gradFill(tp, o.jacket, mul(o.jacket, SH_CLOTH), light);
  p.clip(tp, () => {
    // Indigo work overalls bib + straps + pocket (Worker A)
    if (o.overalls) {
      const bw = side ? 0.62 * T_a : 0.68 * T_a;
      const bibTop = chin + 0.28 * HH;
      const bx = tcx + (side ? 0.16 * T_a : 3 * u * facing);
      // Lower overalls body + chest bib
      p.poly([[tcx - 1.2 * T_a, chin + 0.56 * HH], [tcx + 1.2 * T_a, chin + 0.56 * HH], [tcx + 1.2 * T_a, torsoBot + 8 * u], [tcx - 1.2 * T_a, torsoBot + 8 * u]], o.overalls, 2.0 * u);
      p.poly([[bx - bw, bibTop], [bx + bw, bibTop], [bx + bw * 1.08, chin + 0.60 * HH], [bx - bw * 1.08, chin + 0.60 * HH]], o.overalls, 2.0 * u);
      // Shoulder straps
      for (const s of (side ? [0.28] : [-0.46, 0.46])) {
        const sx = tcx + s * T_a;
        p.band([[sx, chin - 0.04 * HH], [sx, bibTop + 4 * u]], o.overalls, 6.2 * u, 1.6 * u);
        p.dot(sx, bibTop + 3 * u, 2.6 * u, INK);
        p.dot(sx, bibTop + 3 * u, 1.9 * u, o.buttons ?? "#f0c446");
      }
      // Bib chest pocket
      p.poly([[bx - 10 * u, bibTop + 9 * u], [bx + 10 * u, bibTop + 9 * u], [bx + 8 * u, bibTop + 21 * u], [bx - 8 * u, bibTop + 21 * u]], shade(o.overalls, 0.88), 1.6 * u);
    }
    // Burgundy-brown suspenders (Worker B)
    if (o.suspenders) {
      const by = torsoBot - 0.34 * HH;
      for (const s of (side ? [0.30] : [-0.46, 0.46])) {
        const sx = tcx + s * T_a + (side ? 0 : 2 * u * facing);
        p.band([[sx, chin - 0.04 * HH], [sx, by]], o.suspenders, 5.2 * u, 1.4 * u);
        p.dot(sx, by - 4 * u, 2.2 * u, o.buttons ?? "#f0c446");
      }
    }
    // Cream baker apron (Villager Baker)
    if (o.apron) {
      const aw = side ? 0.55 * T_a : 0.72 * T_a;
      p.poly([
        [tcx - aw, chin + 0.14 * HH],
        [tcx + aw, chin + 0.14 * HH],
        [tcx + aw * 1.15, torsoBot + 0.05 * HH],
        [tcx - aw * 1.15, torsoBot + 0.05 * HH],
      ], o.apron, 2.0 * u);
      p.band([[tcx - 1.2 * T_a, chin + 0.44 * HH], [tcx + 1.2 * T_a, chin + 0.44 * HH]], shade(o.apron, 0.92), 3.2 * u, 1.2 * u);
    }
    // Diagonal leopard spots + fur collar + rope belt + tooth pendant (`Prehistoric MindDoodlers Character Sheet`)
    if (o.cavemanHide) {
      for (const [sx, sy, rx, ry] of [
        [-0.38, 0.42, 7, 5], [0.22, 0.36, 6, 4.5], [-0.15, 0.62, 8, 5.5],
        [0.42, 0.64, 6.5, 5], [-0.42, 0.85, 7, 5], [0.12, 0.86, 7.5, 5],
      ] as const) {
        p.ell(tcx + sx * T_a, chin + sy * HH, rx * u, ry * u, "#5e361b", 0);
      }
      // Diagonal cream fleece trim across chest/shoulder
      p.band([[tcx - 1.15 * T_a, chin + 0.28 * HH], [tcx + 0.95 * T_a, chin + 0.04 * HH]], "#f3e3c6", 11 * u, 2.0 * u, "round");
    }
    // Royal crimson cape & white ermine collar (`Powerful Man` from reference sheet)
    if (o.royalCape) {
      p.poly([[tcx - 1.2 * T_a, chin + 0.18 * HH], [tcx + 1.2 * T_a, chin + 0.18 * HH], [tcx + 1.2 * T_a, chin + 0.36 * HH], [tcx - 1.2 * T_a, chin + 0.36 * HH]], "#faf5ee", 2.0 * u);
      for (const ex of [-0.55, 0.0, 0.55]) p.dot(tcx + ex * T_a, chin + 0.27 * HH, 2.2 * u, "#2a1c22");
    }
    if (o.patch) {
      const px = tcx + (side ? 0.28 : 0.36) * T_a, py = chin + 0.56 * HH;
      p.poly([[px - 10 * u, py - 10 * u], [px + 10 * u, py - 8 * u], [px + 9 * u, py + 11 * u], [px - 11 * u, py + 9 * u]], o.patch, 1.5 * u);
      p.stroke([[px - 12 * u, py - 3 * u], [px - 7 * u, py - 3 * u]], 1.2 * u);
      p.stroke([[px + 7 * u, py + 2 * u], [px + 12 * u, py + 2 * u]], 1.2 * u);
    }
    // Worn horizontal leather waist belt + brass buckle OR braided prehistoric rope belt
    if (o.ropeBelt) {
      const by = torsoBot - 0.34 * HH;
      p.band([[tcx - 1.3 * T_a, by], [tcx + 1.3 * T_a, by]], o.ropeBelt, 7 * u, 1.8 * u);
      const kx = tcx + (side ? 0.45 * T_a : 14 * u);
      p.band([[kx, by + 2 * u], [kx + 3 * u, by + 24 * u]], o.ropeBelt, 4.5 * u, 1.5 * u);
    } else if (o.belt) {
      const by = torsoBot - 0.34 * HH;
      p.band([[tcx - 1.3 * T_a, by], [tcx + 1.3 * T_a, by]], o.belt, 6 * u, 1.6 * u);
      const bx = tcx + (side ? 0.55 * T_a : 4 * u * facing);
      p.poly([[bx - 5 * u, by - 5 * u], [bx + 5 * u, by - 5 * u], [bx + 5 * u, by + 5 * u], [bx - 5 * u, by + 5 * u]], o.beltBuckle ?? "#d9b154", 1.6 * u);
    }
    // Gold buttons
    if (!o.apron && !o.overalls && !o.suspenders && o.buttons) {
      for (let i = 0; i < 4; i++) {
        const y = chin + 0.16 * HH + i * 0.2 * HH;
        if (o.belt && Math.abs(y - (torsoBot - 0.34 * HH)) < 0.08 * HH) continue;
        const bx = tcx + (side ? 0.72 * T_a : 3 * u * facing);
        p.dot(bx, y, 2.9 * u, INK);
        p.dot(bx, y, 2.1 * u, o.buttons);
      }
    }
  });
  // Leather tool pouch hanging on Worker B's belt
  if (o.toolPouch) {
    const px = tcx + (side ? 0.12 * T_a : -0.78 * T_a), py = torsoBot - 0.25 * HH;
    p.poly([[px - 9 * u, py - 6 * u], [px + 9 * u, py - 6 * u], [px + 8 * u, py + 12 * u], [px - 8 * u, py + 12 * u]], o.toolPouch, 2.0 * u);
    p.poly([[px - 9 * u, py - 6 * u], [px + 9 * u, py - 6 * u], [px + 7 * u, py + 2 * u], [px - 7 * u, py + 2 * u]], shade(o.toolPouch, 0.85), 1.8 * u);
    p.dot(px, py + 1 * u, 1.8 * u, "#f0c446");
  }
  if (o.cravat) {
    const cx = tcx + (side ? 0.45 * T_a : 3 * u * facing), cy = chin + 0.06 * HH;
    p.poly([[cx - 9 * u, cy], [cx + 9 * u, cy], [cx + 7 * u, cy + 16 * u], [cx, cy + 22 * u], [cx - 7 * u, cy + 16 * u]], o.cravat, 1.8 * u);
    p.stroke([[cx, cy + 4 * u], [cx, cy + 16 * u]], 1.4 * u, "#cfc5b4");
  }
  if (o.tie) {
    const cx = tcx + (side ? 0.45 * T_a : 2 * u * facing);
    p.poly([[cx - 5 * u, chin + 0.05 * HH], [cx + 5 * u, chin + 0.05 * HH], [cx + 7 * u, chin + 0.48 * HH], [cx, chin + 0.58 * HH], [cx - 7 * u, chin + 0.48 * HH]], o.tie, 1.5 * u);
  }
  if (o.scarf) {
    const sx = tcx + (side ? 0.35 * T_a : 2 * u * facing), sy = chin + 0.08 * HH;
    p.band([[tcx - 0.56 * T_a, sy], [tcx + 0.56 * T_a, sy]], o.scarf, 9 * u, 2.0 * u, "round");
    p.poly([[sx - 6 * u, sy + 2 * u], [sx + 7 * u, sy + 2 * u], [sx + 10 * u, sy + 26 * u], [sx - 4 * u, sy + 24 * u]], o.scarf, 2.0 * u);
  }
  p.inkRing(tp, ow, thick);
  // White animal-tooth pendant worn around neck
  if (o.cavemanHide && !side) {
    const nx = tcx + 2 * u * facing, ny = chin + 0.08 * HH;
    p.stroke([[tcx - 0.38 * T_a, chin + 0.01 * HH], [nx, ny + 6 * u], [tcx + 0.38 * T_a, chin + 0.01 * HH]], 2.2 * u, "#8a5a32");
    p.poly([[nx - 5 * u, ny + 4 * u], [nx + 5 * u, ny + 4 * u], [nx, ny + 18 * u]], "#faf3e3", 1.8 * u);
  }
};

const normalizeMode = (rawMode: string, prop: Prop): string => {
  const pk = propKey(prop);
  if (rawMode === "march" || rawMode === "stroll") return "walk";
  if (rawMode === "lugUphill" || rawMode === "walkCarry") return "carry";
  if (rawMode === "hammer" || rawMode === "repair" || rawMode === "work" || rawMode === "wrench") return "work";
  if (rawMode === "valve" || rawMode === "spin") return "valve";
  if (rawMode === "survey" || rawMode === "inspect") return "survey";
  if (rawMode === "dip") return "crouch";
  if (rawMode === "despair" || rawMode === "slump" || pk === "emptyPockets") return "despair";
  if (rawMode === "sit" || rawMode === "sitCrate") return "rest";
  if (rawMode === "point" || rawMode === "laugh") return "point";
  if (rawMode === "shock" || rawMode === "gasp") return "shock";
  if (rawMode === "cheer" || rawMode === "innkeeper") return "cheer";
  if (rawMode === "beg" || rawMode === "offer") return rawMode;
  if (rawMode === "refuse") return "refuse";
  if (rawMode === "smartGrin") return "smartGrin";
  return rawMode;
};

export const bodyFront = (p: Pen, o: Outfit, opts: FrontOpts) => {
  const {
    phase = 0, expr: rawExpr = "neutral", mode: rawMode = "walk", look = 0, lookY = 0, blink = false,
    lift = 52, prop = null, tilt = 0, headTilt = 0, squash = 0, wave, light = DEF_LIGHT, facing = 0, seed = 1,
    blistered = false, sweat = 0, swing = 0, breathe = 0,
  } = opts;
  const sq = clamp(squash, -0.18, 0.18);
  const expr = resolveExpr(rawExpr);
  const mode = normalizeMode(rawMode, prop);
  const pk = propKey(prop);
  const isSleep = mode === "sleep" || expr === "sleep";
  const isBlistered = blistered || pk === "blistered";
  const { warmup } = opts;
  const Bd = BUILD[o.build ?? "adult"], skin = o.skin ?? SKIN, two = Math.PI * 2, lid = lidOf(blink);
  const H = headBlob(seed, Bd.a, facing), W = 2 * H.a, HH = 2 * H.b, u = W / 100;
  const tall = (1 + Bd.torso + Bd.legs) * HH, sole = 975;

  const walking = mode === "walk" || mode === "carry";
  const bob = mode === "walk"
    ? 0.02 * tall * Math.cos(2 * two * phase)
    : mode === "carry"
      ? 0.018 * tall * Math.cos(2 * two * phase)
      : isSleep
        ? -0.012 * HH * breathe
        : mode === "point"
          ? -0.012 * HH * Math.abs(Math.sin(two * phase * 2))
          : 0.006 * HH * breathe;

  let torsoDrop = warmup ? .57 * HH * warmup.bend : 0;
  if (mode === "rest" || mode === "bedSit" || mode === "sofaSit" || isSleep) torsoDrop = 0.72 * HH;
  else if (mode === "despair") torsoDrop = 0.68 * HH;
  else if (mode === "crouch") torsoDrop = 0.44 * HH;
  else if (mode === "kneel") torsoDrop = 0.66 * HH;
  else if (mode === "count" || mode === "work") torsoDrop = 0.06 * HH;
  else if (mode === "reach" || mode === "valve") torsoDrop = 0.14 * HH;

  const torsoBot = sole - Bd.legs * HH + bob + torsoDrop + sq * 0.42 * HH;
  const chin = torsoBot - Bd.torso * HH, hc = chin - H.b, hipY = torsoBot - 0.12 * HH;
  const thick = thickAngle(light), ow = 5 * u;
  const legCol = mix(o.pants, INK, 0.42);
  const armCol = mix(o.sleeves ?? o.jacket, INK, o.sleeves ? 0.25 : 0.45);
  const footCol = o.boots;
  const legW = 5.8 * u, footW = 7.5 * u;

  // ---- legs + boots (world grounded cleanly to sole = 975) ----
  p.rot = null;
  if (mode === "bedSit") {
    // Seated in bed/cot: no dangling legs drawn below hip (`blanket` covers lower half cleanly)
  } else if (mode === "sofaSit") {
    // Seated on sofa cushion: short forward thigh stubs + lower calves hanging cleanly at cushion front edge
    for (const side of [-1, 1]) {
      const h: P2 = [300 + side * 15 * u, hipY];
      const knee: P2 = [300 + side * 24 * u, hipY + 0.18 * HH];
      const f: P2 = [300 + side * 25 * u, Math.min(sole - 16 * u, hipY + 0.66 * HH)];
      p.stroke(curve(h, [300 + side * 21 * u, hipY + 0.08 * HH], knee), legW * 1.06, legCol);
      p.stroke([knee, f], legW, legCol);
      footStroke(p, [f[0] - side * 2 * u, f[1]], [f[0] + side * 12 * u, f[1] + 2 * u], footW, footCol);
    }
  } else if (mode === "rest" || mode === "despair" || isSleep) {
    for (const side of [-1, 1]) {
      const spread = mode === "despair" ? 26 : 36;
      const h: P2 = [300 + side * 15 * u, hipY], k: P2 = [300 + side * spread * u, hipY + 0.14 * HH], f: P2 = [300 + side * (spread + 2) * u, sole - 6 * u];
      p.stroke(curve(h, k, f), legW, legCol);
      footStroke(p, [f[0] - side * 2 * u, f[1]], [f[0] + side * 13 * u, f[1] - 3 * u], footW, footCol);
    }
  } else if (mode === "crouch") {
    for (const side of [-1, 1]) {
      const h: P2 = [300 + side * 15 * u, hipY], k: P2 = [300 + side * 42 * u, hipY + 0.18 * HH], f: P2 = [300 + side * 26 * u, sole - 4 * u];
      p.stroke(curve(h, k, f), legW, legCol);
      footStroke(p, [f[0] - side * 2 * u, f[1]], [f[0] + side * 14 * u, f[1] + 0.5 * u], footW, footCol);
    }
  } else if (mode === "kneel") {
    for (const side of [-1, 1]) {
      const h: P2 = [300 + side * 15 * u, hipY], knee: P2 = [300 + side * 24 * u, sole - 12 * u], f: P2 = [300 + side * 36 * u, sole - 6 * u];
      p.stroke([h, knee, f], legW, legCol);
      footStroke(p, f, [f[0] + side * 10 * u, f[1] - 2 * u], footW, footCol);
    }
  } else if (mode === "reach" || mode === "valve" || mode === "work") {
    const dir = facing || 1;
    const hB: P2 = [300 - dir * 14 * u, hipY], fB: P2 = [300 - dir * 30 * u, sole - 4 * u];
    const hF: P2 = [300 + dir * 14 * u, hipY], kF: P2 = [300 + dir * 34 * u, (hipY + sole) * 0.52], fF: P2 = [300 + dir * 30 * u, sole - 4 * u];
    p.stroke([hB, fB], legW, legCol);
    footStroke(p, [fB[0] - dir * 2 * u, fB[1]], [fB[0] + dir * 12 * u, fB[1]], footW, footCol);
    p.stroke(curve(hF, kF, fF), legW, legCol);
    footStroke(p, [fF[0] - dir * 2 * u, fF[1]], [fF[0] + dir * 14 * u, fF[1] + 0.5 * u], footW, footCol);
  } else if (o.dress) {
    for (const side of [-1, 1]) {
      const fx = 300 + side * 12 * u, fy = sole - 4 * u;
      p.stroke([[fx, sole - 0.4 * HH], [fx + side * u, fy]], legW, legCol);
      footStroke(p, [fx - side * 3 * u, fy], [fx + side * 12 * u, fy + u], footW, footCol);
    }
  } else {
    const L = mode === "walk" ? lift * 1.15 : mode === "carry" ? lift * 0.72 : 0;
    const stanceW = mode === "scowl" || mode === "survey" ? 26 * u : 21 * u;
    const fDir = facing || 0.75;
    for (const [side, ph] of [[-1, 0], [1, 0.5]] as const) {
      const sVal = Math.sin(two * (phase + ph));
      const up = Math.max(0, sVal) * L;
      const strideOff = walking ? sVal * 15 * u * fDir : 0;
      const hx = 300 + side * 15 * u, fx = 300 + side * stanceW + strideOff, fy = sole - 4 * u - up;
      const k: P2 = [(hx + fx) / 2 + side * (2 * u + up * 0.18), (hipY + fy) / 2 - up * 0.10];
      if (warmup?.bend) {
        k[0] += side * 23 * u * warmup.bend;
        k[1] -= 6 * u * warmup.bend;
        p.stroke([[hx, hipY], k, [fx, fy]], legW, legCol);
      } else p.stroke(curve([hx, hipY], k, [fx, fy]), legW, legCol);
      footStroke(p, [fx - side * 3 * u, fy], [fx + side * 13 * u + strideOff * 0.15, fy + 0.5 * u], footW, footCol);
    }
  }

  // ---- upper body rotation about hips ----
  const sway = mode === "walk" ? 1.6 * Math.sin(two * phase) : mode === "carry" ? 1.4 * Math.sin(two * phase) : mode === "work" ? 2.5 * swing : 0;
  const poseLean = mode === "crouch" || mode === "work"
    ? 8 * (facing || 1)
    : mode === "reach" || mode === "valve" || mode === "despair"
      ? 10 * (facing || 1)
      : mode === "kneel"
        ? 5 * (facing || 1)
        : isSleep
          ? -8 * (facing || 1)
          : mode === "rest"
            ? -4 * (facing || 1)
            : mode === "bedSit" || mode === "sofaSit"
              ? 2 * (facing || 1)
              : mode === "shock"
                ? -7 * (facing || 1)
                : 0;
  const A = tilt + sway + poseLean;
  p.rot = A ? [rad(A), 300, hipY] : null;

  const dress = !!o.dress && mode !== "rest" && mode !== "bedSit" && mode !== "sofaSit" && mode !== "kneel" && mode !== "despair" && !isSleep;
  const breatheW = 1 + 0.022 * breathe + sq * 0.34;
  const T: Blob = {
    a: (((Bd.tw / 2) * W) / 1.06) * breatheW, b: 0.5 * (torsoBot - (chin - 0.25 * HH)), nTop: 2.2, nBot: 2.6,
    egg: o.build === "stout" ? 0.17 : 0.12, asym: 0.04 * facing, rot: 0, noise: 0.006, seed: seed + 7,
  };
  const tcx = 300 + 3 * u * facing, tcy = torsoBot - T.b, tp = blobPts(tcx, tcy, T);
  const sh = (side: number): P2 => [tcx + side * 0.85 * T.a, chin + 0.12 * HH];
  const hang = (side: number, fwd: number): [P2, P2, P2] => {
    const S = sh(side), ex = tcx + side * (1.12 * T.a + 4 * u);
    const hx = ex + side * 3 * u - side * 6 * u * Math.max(0, fwd) + side * 4 * u * Math.max(0, -fwd);
    return [S, [ex, S[1] + 0.48 * HH], [hx, chin + 1.04 * HH - Math.abs(fwd) * 9 * u]];
  };

  const sw = walking ? Math.sin(two * phase) * 1.35 : 0;
  const dir = facing || 1;
  type Arm = { pts: [P2, P2, P2]; front: boolean; withProp?: Prop | boolean };
  const arms: Arm[] = [];

  if (warmup && (warmup.bend || warmup.reach)) {
    const { bend, reach } = warmup;
    for (const side of [-1, 1]) {
      const [shoulder, elbow, hand] = hang(side, 0);
      if (side === 1) hand[1] += 5 * u * breathe;
      if (bend) {
        // Bring both hands together as the knees bend, keeping the boots planted.
        const e: P2 = [tcx + side * 48 * u, shoulder[1] + .39 * HH];
        const h: P2 = [tcx + side * 6 * u, shoulder[1] + .30 * HH];
        arms.push({ pts:[shoulder, lerp2(elbow,e,bend), lerp2(hand,h,bend)], front:true });
      } else {
        // Rotate the two existing arm segments about the shoulder and elbow.
        const lift = (a:P2, b:P2, degrees:number):P2 =>
          rotAbout(b, -side * rad(degrees * reach), a);
        const e = lift(shoulder, elbow, 95);
        const h = lift(elbow, hand, 145);
        arms.push({ pts:[shoulder, e, [h[0]+e[0]-elbow[0],h[1]+e[1]-elbow[1]]], front:false });
      }
    }
  } else if (pk === "yokeBuckets") {
    // Both hands raised to grip the shoulder yoke beam symmetrically
    for (const side of [-1, 1]) {
      const S = sh(side);
      arms.push({ pts: [S, [tcx + side * (1.28 * T.a + 8 * u), S[1] - 0.06 * HH], [tcx + side * 46 * u, S[1] - 0.04 * HH]], front: true });
    }
  } else if (mode === "despair" || pk === "emptyPockets") {
    // Both arms splayed outward beside turned-out empty white pockets
    for (const side of [-1, 1]) {
      const S = sh(side);
      arms.push({ pts: [S, [tcx + side * (1.24 * T.a + 12 * u), S[1] + 0.34 * HH], [tcx + side * (1.35 * T.a + 20 * u), S[1] + 0.56 * HH]], front: true });
    }
  } else if (isSleep) {
    // Serene relaxed arms resting peacefully across belly/lap
    for (const side of [-1, 1]) {
      const S = sh(side);
      arms.push({ pts: [S, [tcx + side * (1.06 * T.a + 6 * u), S[1] + 0.34 * HH], [tcx + side * (0.36 * T.a), torsoBot - 0.14 * HH + 3 * u * breathe]], front: true });
    }
  } else if (mode === "shock") {
    // Both arms thrown upward beside cheeks in stunned jaw-drop
    for (const side of [-1, 1]) {
      const S = sh(side);
      arms.push({ pts: [S, [tcx + side * (1.34 * T.a + 12 * u), S[1] + 0.02 * HH], [tcx + side * (1.14 * T.a + 10 * u), chin - 0.16 * HH]], front: true });
    }
  } else if (mode === "point") {
    // One hand on belly laughing, other arm reaching out pointing!
    const SL = sh(-dir), SR = sh(dir);
    arms.push({ pts: [SL, [tcx - dir * (1.06 * T.a + 6 * u), SL[1] + 0.34 * HH], [tcx - dir * 0.25 * T.a, SL[1] + 0.44 * HH]], front: true });
    const wv = wave ?? 0;
    arms.push({ pts: [SR, [tcx + dir * (1.16 * T.a + 10 * u), SR[1] + 0.08 * HH], [tcx + dir * (1.42 * T.a + 24 * u), SR[1] - 0.06 * HH + 8 * u * wv]], front: true, withProp: "pointing" });
  } else if (mode === "valve") {
    // Both hands turning the gate valve wheel in front
    const crank = Math.sin(two * phase) * 10 * u;
    const SL = sh(-1), SR = sh(1);
    arms.push({ pts: [SL, [tcx - 1.05 * T.a - 6 * u, SL[1] + 0.24 * HH], [tcx - 0.18 * T.a, SL[1] + 0.14 * HH + crank]], front: true });
    arms.push({ pts: [SR, [tcx + 1.05 * T.a + 6 * u, SR[1] + 0.24 * HH], [tcx + 0.32 * T.a, SR[1] + 0.14 * HH - crank]], front: true });
  } else if (mode === "work") {
    // Active wrench ratcheting / pipe assembly
    const SL = sh(-dir), SR = sh(dir);
    arms.push({ pts: [SL, [tcx - dir * (1.05 * T.a + 6 * u), SL[1] + 0.32 * HH], [tcx - dir * 0.35 * T.a, SL[1] + 0.38 * HH]], front: false });
    arms.push({
      pts: [SR, [tcx + dir * (1.15 * T.a + 10 * u), SR[1] + 0.18 * HH], [tcx + dir * (0.95 * T.a + 12 * u), SR[1] + 0.14 * HH - 12 * u * swing]],
      front: true,
      withProp: prop ?? "wrench",
    });
  } else if (mode === "survey") {
    // Holding cyan blueprint scroll while stroking chin / studying route
    const SL = sh(-dir), SR = sh(dir);
    arms.push({ pts: [SL, [tcx - dir * (1.0 * T.a + 6 * u), SL[1] + 0.32 * HH], [tcx - dir * 0.28 * T.a, chin + 0.06 * HH]], front: true });
    arms.push({ pts: [SR, [tcx + dir * (1.06 * T.a + 6 * u), SR[1] + 0.34 * HH], [tcx + dir * 0.35 * T.a, SR[1] + 0.34 * HH]], front: true, withProp: prop ?? "blueprint" });
  } else if (pk === "blistered") {
    // Holding both bandaged/blistered hands up in front of chest in pain
    for (const side of [-1, 1]) {
      const S = sh(side);
      arms.push({ pts: [S, [tcx + side * (1.08 * T.a + 8 * u), S[1] + 0.34 * HH], [tcx + side * (0.42 * T.a), S[1] + 0.28 * HH]], front: true, withProp: "blistered" });
    }
  } else if (mode === "kneel") {
    for (const side of [-1, 1]) {
      const S = sh(side);
      if (prop === "lantern" && side === 1) {
        arms.push({ pts: [S, [tcx + 1.2 * T.a + 10 * u, S[1] + 0.3 * HH], [tcx + 1.35 * T.a + 20 * u, S[1] + 0.22 * HH]], front: true, withProp: true });
      } else {
        arms.push({ pts: [S, [tcx + side * (1.15 * T.a + 14 * u), S[1] - 0.35 * HH], [300 + side * (H.a * 0.88), hc - 0.08 * H.b]], front: true });
      }
    }
  } else if (mode === "bedSit" || mode === "sofaSit") {
    const bobA = 3 * u * breathe;
    const talkLift = Math.abs(swing) > 0.04 ? -10 * u * Math.abs(swing) : 0;
    for (const side of [-1, 1]) {
      const S = sh(side);
      const fwdHand: P2 = mode === "bedSit"
        ? [tcx + side * (0.48 * T.a), torsoBot - 0.12 * HH + bobA]
        : [tcx + side * (0.62 * T.a), torsoBot - 0.06 * HH + bobA + (side === 1 ? talkLift : 0)];
      arms.push({
        pts: [S, [tcx + side * (1.06 * T.a + 6 * u), S[1] + 0.36 * HH], fwdHand],
        front: true,
        withProp: side === 1 && !!prop,
      });
    }
  } else if (mode === "rest") {
    const bobA = 4 * u * breathe;
    for (const side of [-1, 1]) {
      const S = sh(side);
      arms.push({ pts: [S, [tcx + side * (1.1 * T.a + 6 * u), S[1] + 0.42 * HH], [tcx + side * (0.75 * T.a), torsoBot - 0.06 * HH + bobA]], front: true, withProp: side === 1 && !!prop });
    }
  } else if (mode === "crouch") {
    const SL = sh(-dir), SR = sh(dir);
    arms.push({ pts: [SL, [tcx - dir * (1.05 * T.a + 6 * u), SL[1] + 0.4 * HH], [tcx - dir * 0.9 * T.a, torsoBot + 0.08 * HH]], front: false });
    if (prop) {
      arms.push({ pts: [SR, [tcx + dir * (1.1 * T.a + 6 * u), SR[1] + 0.35 * HH], [tcx + dir * 0.45 * T.a, SR[1] + 0.36 * HH]], front: true, withProp: true });
    } else {
      arms.push({ pts: [SR, [tcx + dir * (1.2 * T.a + 12 * u), SR[1] + 0.25 * HH], [tcx + dir * (1.4 * T.a + 22 * u), torsoBot + 0.14 * HH]], front: true });
    }
  } else if (mode === "count" || mode === "smug") {
    const bobC = Math.sin(two * phase) * 8 * u;
    const SL = sh(-1), SR = sh(1);
    arms.push({ pts: [SL, [tcx - 0.95 * T.a - 6 * u, SL[1] + 0.38 * HH], [tcx - 0.35 * T.a, SL[1] + 0.42 * HH]], front: true, withProp: prop ?? "coinBag" });
    arms.push({ pts: [SR, [tcx + 0.95 * T.a + 8 * u, SR[1] + 0.32 * HH], [tcx + 0.25 * T.a, SR[1] + 0.30 * HH + bobC]], front: true, withProp: "coinStack" });
  } else if (mode === "scowl") {
    for (const side of [-1, 1]) {
      const S = sh(side);
      arms.push({
        pts: [S, [tcx + side * (1.15 * T.a + 8 * u), S[1] + 0.36 * HH], [tcx + side * (0.65 * T.a), S[1] + 0.56 * HH]],
        front: true,
        withProp: side === dir && !!prop,
      });
    }
  } else if (mode === "reach") {
    const SL = sh(-dir), SR = sh(dir);
    arms.push({ pts: [SL, [tcx - dir * (1.10 * T.a + 6 * u), SL[1] + 0.32 * HH], [tcx - dir * (1.18 * T.a + 12 * u), SL[1] + 0.54 * HH]], front: false });
    arms.push({
      pts: [SR, [tcx + dir * (1.06 * T.a + 8 * u), SR[1] + 0.04 * HH], [tcx + dir * (1.18 * T.a + 8 * u), SR[1] - 0.12 * HH]],
      front: true,
      withProp: true,
    });
  } else if (mode === "refuse") {
    const SL = sh(-dir), SR = sh(dir);
    arms.push({ pts: [SL, [tcx - dir * (1.08 * T.a + 6 * u), SL[1] + 0.34 * HH], [tcx - dir * 0.45 * T.a, SL[1] + 0.38 * HH]], front: false });
    arms.push({ pts: [SR, [tcx + dir * (1.16 * T.a + 10 * u), SR[1] + 0.06 * HH], [tcx + dir * (1.36 * T.a + 16 * u), SR[1] - 0.16 * HH + 10 * u * swing]], front: true, withProp: !!prop });
  } else if (mode === "beg" || mode === "offer") {
    const SL = sh(-1), SR = sh(1);
    const fwdShift = mode === "offer" ? 1.15 : 0.92;
    arms.push({ pts: [SL, [tcx - fwdShift * T.a - 6 * u, SL[1] + 0.24 * HH], [tcx - 0.25 * T.a, SL[1] + 0.18 * HH + 5 * u * swing]], front: true });
    arms.push({ pts: [SR, [tcx + fwdShift * T.a + 6 * u, SR[1] + 0.24 * HH], [tcx + 0.25 * T.a, SR[1] + 0.18 * HH + 5 * u * swing]], front: true, withProp: !!prop });
  } else if (mode === "smartGrin") {
    const SL = sh(-dir), SR = sh(dir);
    arms.push({ pts: [SL, [tcx - dir * (1.05 * T.a + 6 * u), SL[1] + 0.34 * HH], [tcx - dir * 0.35 * T.a, SL[1] + 0.36 * HH]], front: true, withProp: !!prop });
    arms.push({ pts: [SR, [tcx + dir * (1.14 * T.a + 10 * u), SR[1] - 0.05 * HH], [tcx + dir * (0.85 * H.a), hc - 0.15 * H.b + 4 * u * swing]], front: true });
  } else if (mode === "cheer") {
    const SL = sh(-dir), SR = sh(dir);
    arms.push({ pts: [SL, [tcx - dir * (1.08 * T.a + 6 * u), SL[1] + 0.28 * HH], [tcx - dir * 0.55 * T.a, SL[1] + 0.42 * HH]], front: false });
    arms.push({ pts: [SR, [tcx + dir * (1.20 * T.a + 10 * u), SR[1] - 0.10 * HH], [tcx + dir * (1.28 * T.a + 14 * u), chin - 0.38 * HH + 10 * u * swing]], front: true, withProp: !!prop });
  } else if (mode === "carry" || pk === "egg_basket" || pk === "bread_basket" || pk === "golden_egg" || pk === "blueprint") {
    const SL = sh(-1), SR = sh(1);
    arms.push({ pts: [SL, [tcx - 1.0 * T.a - 6 * u, SL[1] + 0.4 * HH], [tcx - 0.22 * T.a, SL[1] + 0.42 * HH]], front: true });
    arms.push({ pts: [SR, [tcx + 1.0 * T.a + 6 * u, SR[1] + 0.4 * HH], [tcx + 0.22 * T.a, SR[1] + 0.42 * HH]], front: true, withProp: true });
  } else {
    const bobIdle = !walking ? 5 * u * breathe : 0;
    const talkBeat = !walking && Math.abs(swing) > 0.04;
    arms.push({ pts: hang(-1, -sw + (talkBeat ? swing * 0.25 : 0)), front: false });
    if (wave !== undefined && Math.abs(wave) > 0.001) {
      const S = sh(1);
      arms.push({ pts: [S, [tcx + 1.1 * T.a + 10 * u + 3 * u * wave, S[1] - 0.22 * HH], [tcx + 1.18 * T.a + 16 * u + 12 * u * wave, S[1] - 0.6 * HH]], front: false, withProp: !!prop });
    } else if (prop === "lantern") {
      const S = sh(1);
      arms.push({ pts: [S, [tcx + 1.12 * T.a + 8 * u, S[1] + 0.28 * HH], [tcx + 1.32 * T.a + 18 * u, S[1] + 0.26 * HH]], front: true, withProp: true });
    } else if (prop) {
      const S = sh(1);
      arms.push({ pts: [S, [tcx + 1.05 * T.a + 6 * u, S[1] + 0.42 * HH], [tcx + 0.42 * T.a, S[1] + 0.44 * HH + bobIdle + (talkBeat ? swing * 6 * u : 0)]], front: true, withProp: true });
    } else if (talkBeat) {
      // Active conversational palm/elbow beat instead of hanging stiff statue-still during dialogue!
      const S = sh(dir);
      const liftY = 0.24 * HH - Math.abs(swing) * 0.16 * HH;
      arms.push({ pts: [S, [tcx + dir * (1.16 * T.a + 8 * u), S[1] + 0.32 * HH], [tcx + dir * (1.22 * T.a + 14 * u), S[1] + liftY + swing * 8 * u]], front: true });
    } else {
      const h1 = hang(1, sw);
      h1[2] = [h1[2][0], h1[2][1] + bobIdle];
      arms.push({ pts: h1, front: false });
    }
  }

  const drawArm = (a: Arm) => {
    p.stroke(curve(a.pts[0], a.pts[1], a.pts[2]), 5.2 * u, armCol);
    drawHandDot(p, a.pts[2][0], a.pts[2][1], u, isBlistered);
  };
  for (const a of arms) if (!a.front) {
    drawArm(a);
    const ap = typeof a.withProp === "string" ? a.withProp : a.withProp ? prop : null;
    if (ap) drawHandProp(p, ap, a.pts[2][0], a.pts[2][1], u, facing, swing || (wave ?? 0), isBlistered);
  }

  if (dress) {
    const D: Blob = { a: 0.5 * W * 0.98, b: 0.5 * ((sole - 0.35 * HH) - (chin - 0.2 * HH)), nTop: 2.0, nBot: 3.0, egg: 0.35, asym: 0.03 * facing, rot: 0, noise: 0.006, seed: seed + 9 };
    const dp = blobPts(300, sole - 0.35 * HH - D.b, D);
    p.gradFill(dp, o.dress!, mul(o.dress!, SH_CLOTH), light);
    p.inkRing(dp, ow, thick);
    const Sw: Blob = { a: 0.37 * W, b: 0.3 * HH, nTop: 2.2, nBot: 2.4, egg: 0.1, asym: 0, rot: 0, noise: 0.006, seed: seed + 8 };
    const sp = blobPts(300, chin + 0.12 * HH, Sw);
    drawClothingOverlays(p, o, sp, 300, chin, torsoBot, HH, Sw.a, u, facing, light, thick, ow * 0.9, false);
  } else {
    drawClothingOverlays(p, o, tp, tcx, chin, torsoBot, HH, T.a, u, facing, light, thick, ow, false);
  }

  if (pk === "emptyPockets" || mode === "despair") {
    drawEmptyPockets(p, tcx, hipY, T.a, HH, u, false);
  }

  for (const a of arms) if (a.front) {
    drawArm(a);
    const ap = typeof a.withProp === "string" ? a.withProp : a.withProp ? prop : null;
    if (ap) {
      const swingK = mode === "reach" ? 0.72 : mode === "work" ? swing : (swing || 0.35);
      drawHandProp(p, ap, a.pts[2][0], a.pts[2][1], u, facing, swingK, isBlistered);
    }
  }

  if (pk === "yokeBuckets") {
    drawYokeBuckets(p, tcx, chin + 0.08 * HH, u, false, swing || sw * 0.7);
  }

  // ---- head ----
  const Ah = A + headTilt, [cpx, cpy] = rotAbout([300, chin], rad(A), [300, hipY]);
  p.rot = Ah ? [rad(Ah), 300, chin, cpx - 300, cpy - chin] : null;
  hatBehind(p, o, H, 300, hc, light, thick, ow, false);
  const hp = blobPts(300, hc, H);
  p.shadedFill(hp, skin, mul(skin, SH_SKIN), light, H.a);
  p.inkRing(hp, ow, thick);
  hatOn(p, o, hp, H, 300, hc, light, seed, facing, false);
  const brim = !!o.hat && o.hat !== "hair" && o.hat !== "bonnet" && o.hat !== "cap" && o.hat !== "straw_cap";
  const faceY = hc + (warmup?.nod ?? 0) * 10 * u;
  faceFront(p, 300, faceY, W, expr, facing, look, lid, brim, skin, o.moustache, o.build === "stout", sweat, lookY);
  if (o.emberEyes && lid < .74) {
    for (const side of [-1, 1]) {
      const e = W / 100, x = 300 + (7 * facing + 13 * side + 3.2 * look) * e;
      p.ell(x, faceY, 8.4 * e, 9.4 * e, "#9e1735", 0);
      p.ell(x, faceY, 6 * e, 7 * e, "#ff2647", 0);
      p.ell(x, faceY, 2.4 * e, 4.8 * e, "#fff1cb", 0);
    }
  }
  if (o.glasses) drawGlassesFront(p, 300, faceY, W, facing);
  p.rot = null;
};

const ik = (hip: P2, ank: P2, l1: number, l2: number): P2 => {
  const dx = ank[0] - hip[0], dy = ank[1] - hip[1], d = clamp(Math.hypot(dx, dy), 1, l1 + l2 - 0.01);
  const A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), k = Math.atan2(dy, dx) - A;
  return [hip[0] + l1 * Math.cos(k), hip[1] + l1 * Math.sin(k)];
};

export const bodySide = (p: Pen, o: Outfit, opts: SideOpts) => {
  const {
    phase = 0, expr: rawExpr = "neutral", mode: rawMode = "walk", blink = false,
    stomp = 1, stride = 1, light = DEF_LIGHT, seed = 1, prop = null, tilt = 0, headTilt = 0,
    lookY = 0, blistered = false, sweat = 0, swing = 0, breathe = 0,
  } = opts;
  const expr = resolveExpr(rawExpr);
  const mode = normalizeMode(rawMode, prop);
  const pk = propKey(prop);
  const isSleep = mode === "sleep" || expr === "sleep";
  const isBlistered = blistered || pk === "blistered";
  const Bd = BUILD[o.build ?? "adult"], skin = o.skin ?? SKIN, two = Math.PI * 2, lid = lidOf(blink);
  const H: Blob = { ...headBlob(seed, Bd.a, 1), asym: 0.12, rot: rad(3 + 3 * (rnd(seed, 7) - 0.5)) };
  const W = 2 * H.a, HH = 2 * H.b, u = W / 100, sole = 975, ankY = sole - 4 * u;
  const thick = thickAngle(light), ow = 5 * u;
  const legLen = (Bd.legs + 0.12) * HH - 4 * u, l1 = legLen / 2, l2 = legLen / 2;
  const nearCol = mix(o.pants, INK, 0.42), farCol = mix(o.pants, INK, 0.62), footCol = o.boots;
  type LegS = { ank: P2; pitch: number; near: boolean };
  const legs: LegS[] = [];
  let hipY = ankY - legLen * 0.995, lean = tilt, nearFwd = 0;

  if (mode === "walk" || mode === "carry") {
    const S = 230 * stride, liftH = Math.max(18, 34 + 48 * (stomp - 1));
    const st = (ph: number) => {
      const c = (((phase + ph) % 1) + 1) % 1;
      if (c < 0.5) { const s = c / 0.5; return { x: S / 2 - S * s, h: 0, stance: true, s }; }
      const s = (c - 0.5) / 0.5;
      return { x: -S / 2 + S * s - (S / Math.PI) * Math.sin(2 * Math.PI * s), h: liftH * Math.sin(Math.PI * s), stance: false, s };
    };
    const nL = st(0), fL = st(0.5), stance = nL.stance ? nL : fL;
    const Leff = legLen * (1 - 0.035 * Math.sin(Math.PI * stance.s));
    hipY = ankY - Math.sqrt(Math.max(1, Leff * Leff - stance.x * stance.x));
    for (const [L, near] of [[fL, false], [nL, true]] as const)
      legs.push({ ank: [300 + L.x, ankY - L.h], pitch: L.stance ? 0 : rad(35 * Math.sin(Math.PI * L.s) * (1 - 1.6 * L.s)), near });
    lean += (pk === "yokeBuckets" ? 8.5 : 3.5) + 2.5 * Math.cos(2 * two * phase);
    nearFwd = nL.x / (S / 2);
  } else if (mode === "crouch" || mode === "kneel") {
    hipY = ankY - (mode === "kneel" ? 0.52 : 0.68) * legLen;
    legs.push({ ank: [300 - 18 * u, ankY], pitch: 0, near: false }, { ank: [300 + 20 * u, ankY], pitch: 0, near: true });
    lean += 12;
  } else if (mode === "reach" || mode === "valve" || mode === "work") {
    hipY = ankY - 0.86 * legLen;
    legs.push({ ank: [300 - 0.45 * legLen, ankY], pitch: rad(-8), near: false }, { ank: [300 + 0.35 * legLen, ankY], pitch: 0, near: true });
    lean += mode === "work" ? 10 + 2.2 * swing : 14;
  } else if (mode === "bedSit") {
    hipY = ankY - 0.52 * legLen;
    lean += 2;
  } else if (mode === "sofaSit") {
    hipY = ankY - 0.52 * legLen;
    legs.push(
      { ank: [300 + 0.44 * legLen, ankY - 14 * u], pitch: rad(8), near: false },
      { ank: [300 + 0.48 * legLen, ankY - 14 * u], pitch: rad(8), near: true },
    );
    lean += -2;
  } else if (mode === "rest" || mode === "despair" || isSleep) {
    hipY = ankY - 0.52 * legLen - (isSleep ? 2.5 * u * breathe : 0);
    legs.push({ ank: [300 + 0.45 * legLen, ankY], pitch: 0, near: false }, { ank: [300 + 0.5 * legLen, ankY], pitch: 0, near: true });
    lean += mode === "despair" ? 10 : isSleep ? -9 : -4;
  } else {
    legs.push({ ank: [300 - 4 * u, ankY], pitch: 0, near: false }, { ank: [300 + 4 * u, ankY], pitch: 0, near: true });
    if (mode === "shock") lean -= 7;
  }

  const torsoBot = hipY + 0.12 * HH, chin = torsoBot - Bd.torso * HH, hc = chin - H.b, hip: P2 = [300, hipY];
  p.rot = null;
  for (const L of legs) {
    const knee = mode === "kneel" ? ([300 + 18 * u, ankY - 6 * u] as P2) : ik(hip, L.ank, l1, l2);
    const hp0: P2 = [300 + (L.near ? 0 : -5 * u), hipY];
    p.stroke([hp0, knee, L.ank], 5.8 * u, L.near ? nearCol : farCol);
    const c = Math.cos(L.pitch), s = Math.sin(L.pitch);
    footStroke(p, [L.ank[0] - 3 * u * c, L.ank[1] - 3 * u * s], [L.ank[0] + 13 * u * c, L.ank[1] + 13 * u * s + 0.5 * u],
      7.5 * u, L.near ? footCol : shade(footCol, 0.82));
  }

  p.rot = lean ? [rad(lean), 300, hipY] : null;
  const breatheW = 1 + 0.018 * breathe;
  const T: Blob = { a: (o.build === "stout" ? 0.36 : 0.31) * W * breatheW, b: 0.5 * (torsoBot - (chin - 0.25 * HH)), nTop: 2.2, nBot: 2.5, egg: 0.1, asym: 0.06, rot: 0, noise: 0.006, seed: seed + 7 };
  const tcx = 300 + 2 * u, tcy = torsoBot - T.b, tp = blobPts(tcx, tcy, T);
  const armCol = mix(o.sleeves ?? o.jacket, INK, o.sleeves ? 0.25 : 0.45);
  const farArm = mix(o.sleeves ?? o.jacket, INK, 0.6);
  const S: P2 = [tcx + 0.05 * T.a, chin + 0.14 * HH], aLen = 0.95 * HH;
  const swingArm = (ang: number): [P2, P2, P2] => {
    const e: P2 = [S[0] + Math.sin(ang) * aLen * 0.5, S[1] + Math.cos(ang) * aLen * 0.5], a2 = ang + rad(16) * Math.sign(ang || 1);
    return [S, e, [e[0] + Math.sin(a2) * aLen * 0.5, e[1] + Math.cos(a2) * aLen * 0.5]];
  };

  let near: [P2, P2, P2], far: [P2, P2, P2] | null;
  let activeProp: Prop = prop;
  if (pk === "yokeBuckets") {
    near = [S, [S[0] + 0.12 * HH, S[1] + 0.10 * HH], [S[0] + 0.26 * HH, S[1] - 0.04 * HH]];
    far = null;
  } else if (mode === "despair" || pk === "emptyPockets") {
    near = [S, [S[0] + 0.16 * HH, S[1] + 0.42 * HH], [S[0] + 0.32 * HH, S[1] + 0.56 * HH]];
    far = [S, [S[0] + 0.26 * HH, S[1] + 0.40 * HH], [S[0] + 0.44 * HH, S[1] + 0.52 * HH]];
  } else if (isSleep) {
    near = [S, [S[0] + 0.18 * HH, S[1] + 0.38 * HH], [S[0] + 0.34 * HH, S[1] + 0.42 * HH + 3 * u * breathe]];
    far = null;
  } else if (mode === "shock") {
    near = [S, [S[0] + 0.22 * HH, S[1] + 0.12 * HH], [S[0] + 0.28 * HH, chin - 0.12 * HH]];
    far = [S, [S[0] + 0.30 * HH, S[1] + 0.10 * HH], [S[0] + 0.38 * HH, chin - 0.14 * HH]];
  } else if (mode === "point") {
    near = [S, [S[0] + 0.34 * HH, S[1] + 0.04 * HH], [S[0] + 0.64 * HH, S[1] - 0.06 * HH + 6 * u * swing]];
    far = swingArm(rad(-18));
    activeProp = "pointing";
  } else if (mode === "work" || mode === "valve") {
    const liftK = -12 * u * swing;
    near = [S, [S[0] + 0.30 * HH, S[1] + 0.22 * HH], [S[0] + 0.56 * HH, S[1] + 0.12 * HH + liftK]];
    far = [S, [S[0] + 0.34 * HH, S[1] + 0.18 * HH], [S[0] + 0.58 * HH, S[1] + 0.08 * HH - liftK]];
    if (mode === "work" && !activeProp) activeProp = "wrench";
  } else if (mode === "survey") {
    near = [S, [S[0] + 0.24 * HH, S[1] + 0.36 * HH], [S[0] + 0.48 * HH, S[1] + 0.28 * HH]];
    far = null;
    if (!activeProp) activeProp = "blueprint";
  } else if (mode === "count" || mode === "smug") {
    near = [S, [S[0] + 0.24 * HH, S[1] + 0.34 * HH], [S[0] + 0.48 * HH, S[1] + 0.26 * HH + 5 * u * Math.sin(two * phase)]];
    far = [S, [S[0] + 0.28 * HH, S[1] + 0.32 * HH], [S[0] + 0.54 * HH, S[1] + 0.24 * HH]];
    if (!activeProp) activeProp = "coinBag";
  } else if (mode === "reach") {
    near = [S, [S[0] + 0.36 * HH, S[1] + 0.05 * HH], [S[0] + 0.66 * HH, S[1] - 0.06 * HH]];
    far = swingArm(rad(-25));
  } else if (mode === "refuse") {
    near = [S, [S[0] + 0.32 * HH, S[1] + 0.08 * HH], [S[0] + 0.56 * HH, S[1] - 0.14 * HH + 10 * u * swing]];
    far = swingArm(rad(-14));
  } else if (mode === "beg" || mode === "offer") {
    near = [S, [S[0] + 0.30 * HH, S[1] + 0.22 * HH], [S[0] + 0.58 * HH, S[1] + 0.16 * HH + 5 * u * swing]];
    far = [S, [S[0] + 0.34 * HH, S[1] + 0.18 * HH], [S[0] + 0.62 * HH, S[1] + 0.14 * HH + 5 * u * swing]];
  } else if (mode === "smartGrin") {
    near = [S, [S[0] + 0.26 * HH, S[1] + 0.05 * HH], [S[0] + 0.18 * HH, hc - 0.12 * H.b + 4 * u * swing]];
    far = [S, [S[0] + 0.22 * HH, S[1] + 0.34 * HH], [S[0] + 0.44 * HH, S[1] + 0.28 * HH]];
    if (prop) {
      drawHandProp(p, prop, far[2][0], far[2][1], u, 1, swing || 0.25, isBlistered);
      activeProp = null;
    }
  } else if (mode === "cheer") {
    near = [S, [S[0] + 0.30 * HH, S[1] - 0.04 * HH], [S[0] + 0.50 * HH, chin - 0.34 * HH + 10 * u * swing]];
    far = swingArm(rad(-16));
  } else if (mode === "bedSit" || mode === "sofaSit") {
    const talkLift = Math.abs(swing) > 0.04 ? -8 * u * Math.abs(swing) : 0;
    near = [S, [S[0] + 0.22 * HH, S[1] + 0.34 * HH], [S[0] + 0.46 * HH, S[1] + 0.38 * HH + talkLift]];
    far = [S, [S[0] + 0.28 * HH, S[1] + 0.32 * HH], [S[0] + 0.50 * HH, S[1] + 0.36 * HH]];
  } else if (mode === "carry" || prop) {
    near = [S, [S[0] + 0.22 * HH, S[1] + 0.38 * HH], [S[0] + 0.52 * HH, S[1] + 0.32 * HH]];
    far = [S, [S[0] + 0.28 * HH, S[1] + 0.35 * HH], [S[0] + 0.56 * HH, S[1] + 0.28 * HH]];
  } else {
    near = swingArm(rad(-30) * nearFwd + 0.05 * breathe);
    far = mode === "walk" ? swingArm(rad(30) * nearFwd) : null;
  }

  if (far) { p.stroke(curve(far[0], far[1], far[2]), 5.2 * u, farArm); drawHandDot(p, far[2][0], far[2][1], u, isBlistered); }
  drawClothingOverlays(p, o, tp, tcx, chin, torsoBot, HH, T.a, u, 1, light, thick, ow, true);
  if (pk === "emptyPockets" || mode === "despair") drawEmptyPockets(p, tcx, hipY, T.a, HH, u, true);
  p.stroke(curve(near[0], near[1], near[2]), 5.2 * u, armCol);
  drawHandDot(p, near[2][0], near[2][1], u, isBlistered, pk === "blistered");
  if (activeProp) drawHandProp(p, activeProp, near[2][0], near[2][1], u, 1, mode === "reach" ? 0.7 : swing || 0.35, isBlistered);
  if (pk === "yokeBuckets") drawYokeBuckets(p, tcx, chin + 0.08 * HH, u, true, swing || Math.sin(two * phase) * 0.7);

  const hx = 300 + 4 * u;
  const Ah = lean + headTilt, [cpx, cpy] = rotAbout([hx, chin], rad(lean), [300, hipY]);
  p.rot = Ah ? [rad(Ah), hx, chin, cpx - hx, cpy - chin] : p.rot;
  hatBehind(p, o, H, hx, hc, light, thick, ow, true);
  const hp = blobPts(hx, hc, H);
  p.shadedFill(hp, skin, mul(skin, SH_SKIN), light, H.a);
  p.inkRing(hp, ow, thick);
  hatOn(p, o, hp, H, hx, hc, light, seed, 1, true);
  const brim = !!o.hat && o.hat !== "hair" && o.hat !== "bonnet" && o.hat !== "cap" && o.hat !== "straw_cap";
  faceSide(p, hx, hc, W, expr, lid, brim, skin, o.moustache, o.build === "stout", sweat, lookY);
  if (o.glasses) drawGlassesSide(p, hx, hc, W);
  p.rot = null;
};

/**
 * Full 2D Back-View Turnaround (`bodyBack`): reveals hair dome, collar/cape/hide, rope belt,
 * hip pouch, and walking legs from behind during wide camera orbits (eliminating 1-card monotony).
 */
export const bodyBack = (p: Pen, o: Outfit, opts: FrontOpts) => {
  const { phase = 0, mode: rawMode = "walk", lift = 52, tilt = 0, headTilt = 0, squash = 0, light = DEF_LIGHT, seed = 1, breathe = 0 } = opts;
  // Level 4 action silhouettes. Keep the original
  // drawing, clothes and proportions, changing the limb targets per action.
  const running = rawMode === "trailRun", jumping = rawMode === "trailLeap";
  const sliding = rawMode === "trailSlide", gliding = rawMode === "trailGlide";
  const arc = jumping ? Math.sin(Math.PI * Math.min(1,phase * 1.25)) : 0;
  const sq = clamp(squash, -0.18, 0.18);
  const mode = normalizeMode(rawMode, null);
  const Bd = BUILD[o.build ?? "adult"], two = Math.PI * 2;
  const H = headBlob(seed, Bd.a, 0), W = 2 * H.a, HH = 2 * H.b, u = W / 100;
  const tall = (1 + Bd.torso + Bd.legs) * HH, sole = 975;
  const walking = running || mode === "walk" || mode === "carry";
  // Absorb impact on a flexed supporting leg, then extend into toe-off.
  const transfer = Math.cos(two*(phase-.11));
  const bob = running ? .094*HH*Math.cos(two*2*(phase-.105))
    : walking ? 0.028 * tall * Math.cos(2 * two * phase) : 0.005 * HH * breathe;
  const torsoDrop = sliding ? 1.08 * HH : gliding ? (.17+.04*Math.sin(two*phase))*HH : mode === "crouch" ? 0.44 * HH : 0;
  const torsoBot = sole - Bd.legs * HH + bob + torsoDrop + sq * 0.42 * HH;
  const chin = torsoBot - Bd.torso * HH, hc = chin - H.b, hipY = torsoBot - 0.12 * HH;
  const thick = thickAngle(light), ow = 5 * u;
  const legCol = mix(o.pants, INK, 0.48), armCol = mix(o.sleeves ?? o.jacket, INK, 0.32), footCol = o.boots;
  const legW = 5.8 * u, footW = 7.5 * u;

  // 1) Back Legs + Heels (pronounced alternating step lift, knee flare & heel tilt for 3rd-person readability)
  p.rot = null;
  const L = walking ? lift * 1.75 : 0;
  for (const [side, ph] of [[-1, 0], [1, 0.5]] as const) {
    if (running) {
      // A foot bears weight for 30% of the stride, then the heel folds
      // back under the hips. The knee leads on the return to contact.
      const t=(phase+ph)%1;
      const swing=Math.max(0,(t-.30)/.70);
      const heel=swing<.37 ? Math.sin(swing/.37*Math.PI*.5)**2
        : Math.cos((swing-.37)/.63*Math.PI*.5)**2;
      const kneeDrive=Math.sin(Math.PI*Math.max(0,(t-.51)/.49))**2;
      const plant=t<.30 ? Math.sin(t/.30*Math.PI) : 0;
      const hipX=300+(side*14-4*transfer)*u;
      const footX=300+side*(16+11*heel-6*kneeDrive-3*plant)*u;
      const footY=sole-5*u-HH*(.82*heel+.32*kneeDrive);
      const kneeX=300+side*(16+7*plant+14*kneeDrive-7*heel)*u;
      const kneeY=hipY+HH*(.71-.39*kneeDrive-.13*heel);
      p.stroke([[hipX,hipY],[kneeX,kneeY],[footX,footY]],legW,legCol);
      const angle=heel*9*u;
      footStroke(p,[footX-side*5*u,footY-angle],[footX+side*9*u,footY+.22*angle],footW,footCol);
      continue;
    }
    const stepWave = Math.sin(two * (phase + ph));
    const liftK = jumping ? arc : Math.max(0, stepWave);
    const up = jumping ? (side === -1 ? .85 : .48)*HH*arc : liftK * L;
    const strideShift = walking ? Math.cos(two * (phase + ph)) * 6 * u : 0;
    const hx = 300 + side * 16 * u;
    const spread = sliding ? 18 : gliding ? 13 : jumping ? 17*arc : 0;
    const fx = 300 + side * (21 + spread - liftK * 4) * u;
    const fy = sole - 4 * u - up;
    const k: P2 = [
      (hx + fx) / 2 + side * (4 + liftK * 11 + (sliding ? 21 : jumping ? 22*arc : gliding ? 9 : 0)) * u,
      (hipY + fy) / 2 - up * 0.18 + strideShift * 0.3,
    ];
    p.stroke(curve([hx, hipY], k, [fx, fy]), legW, legCol);
    // Heel lifts upward at an angle as the foot leaves the ground
    const heelTilt = liftK * 6 * u;
    footStroke(p, [fx - side * 5 * u, fy - heelTilt], [fx + side * 8 * u, fy + heelTilt * 0.35], footW, footCol);
  }

  // 2) Upper Torso & Back Cape/Hide + Arms
  const sway = running ? -4.5*transfer : walking ? 2.8 * Math.sin(two * phase) : 0;
  const A = tilt + sway;
  p.rot = A ? [rad(A), 300, hipY] : null;
  const tcx = 300;
  const T: Blob = { a: 0.5 * Bd.tw * W, b: 0.5 * (torsoBot - chin), nTop: 2.3, nBot: 1.9, egg: 0.06, asym: 0, rot: 0, noise: 0.008, seed: seed + 5 };
  const tp = blobPts(tcx, (chin + torsoBot) / 2, T);

  const sw = walking ? Math.sin(two * phase) : 0;
  for (const side of [-1, 1]) {
    const sx = tcx + side * T.a * 0.96, sy = chin + 0.14 * HH;
    if (running) {
      // The opposite arm drives up as the lead leg strikes. Let the wrist
      // follow the elbow a fraction later and keep the hand outside the coat.
      const drive=side*Math.cos(two*phase);
      const wrist=side*Math.cos(two*(phase-.0625));
      const shoulder:P2=[sx,sy+drive*.07*HH];
      const elbow:P2=[sx+side*(23-9*drive)*u,sy+(.52-.12*drive)*HH];
      const hand:P2=[sx+side*(12+6*wrist)*u,sy+(.32-.47*wrist)*HH];
      p.stroke([shoulder,elbow,hand],5.2*u,armCol);
      drawHandDot(p,hand[0],hand[1],u,false);
      continue;
    }
    if (rawMode === "sealCast") {
      const cast = Math.sin(Math.PI * Math.min(1, phase * 1.25));
      const hand: P2 = [sx + side * (12 + 41 * cast) * u, sy + (.75 - 1.25 * cast) * HH];
      p.stroke([[sx, sy], [sx + side * (23 + 28 * cast) * u, sy + (.44 - .55 * cast) * HH], hand], 5.2 * u, armCol);
      drawHandDot(p, hand[0], hand[1], u, false);
      continue;
    }
    const extension = jumping ? 66*arc : gliding ? 61 : sliding ? 20 : 0;
    const reach = jumping ? (side===1 ? 1.4 : .86)*arc : gliding ? .69+side*.12*Math.cos(two*phase) : 0;
    const armY = torsoBot - (.06+reach)*HH + side*sw*24*u;
    const elbowX = sx + side*(14+extension*.56+Math.abs(sw)*4)*u;
    const handX = sx + side*(9+extension-side*sw*5)*u;
    const pts: P2[] = [[sx, sy], [elbowX, (sy + armY) * 0.5], [handX, armY]];
    p.stroke(curve(pts[0], pts[1], pts[2]), 5.2 * u, armCol);
    drawHandDot(p, pts[2][0], pts[2][1], u, false);
  }

  // Back dress/cape or jacket fill (clean, zero chest buttons/cravat!)
  const backCol = o.royalCape ?? o.dress ?? o.jacket;
  p.gradFill(tp, backCol, mul(backCol, SH_CLOTH), light);
  p.clip(tp, () => {
    if (o.royalCape) {
      p.poly([[tcx - 1.2 * T.a, chin], [tcx + 1.2 * T.a, chin], [tcx + 1.2 * T.a, chin + 0.30 * HH], [tcx - 1.2 * T.a, chin + 0.30 * HH]], "#faf5ee", 2.0 * u);
    }
    if (o.ropeBelt || o.belt) {
      p.band([[tcx - 1.3 * T.a, torsoBot - 0.34 * HH], [tcx + 1.3 * T.a, torsoBot - 0.34 * HH]], o.ropeBelt ?? o.belt ?? "#4a2c24", 6.5 * u, 1.6 * u);
    }
  });
  p.inkRing(tp, ow, thick);

  // 3) Full Back of Head (Hair dome / Caveman spikes / Bun / Cap / Tophat — zero eyes/mouth!)
  const Ah = A + headTilt, [cpx, cpy] = rotAbout([300, chin], rad(A), [300, hipY]);
  p.rot = Ah ? [rad(Ah), 300, chin, cpx - 300, cpy - chin] : null;
  hatBehind(p, o, H, 300, hc, light, thick, ow, false);
  const hp = blobPts(300, hc, H);
  const useWhiteBack = !!opts.whiteBackHead && o.hat === "hair";
  const hCol = useWhiteBack
    ? (o.skin ?? WHITE)
    : o.hat === "cap"
      ? (o.cap ?? "#3e638c")
      : o.hat === "grandma_bun"
        ? (o.hair ?? "#e6e2dc")
        : (o.hair ?? "#663d24");
  p.shadedFill(hp, hCol, mul(hCol, useWhiteBack ? SH_SKIN : SH_FELT), light, H.a, useWhiteBack ? 0.25 : 0.32);
  p.inkRing(hp, ow, thick);
  if (o.hat === "crown" || useWhiteBack) hatOn(p, o, hp, H, 300, hc, light, seed, 0, false);
  p.rot = null;
};

// ---------------- Custom Plump White Golden Goose Rig ----------------
export type GooseOpts = {
  mode?: "nest" | "flap" | "walk" | "cower" | string;
  expr?: string;
  flap?: number;
  wingPhase?: number;
  blink?: number | boolean;
  light?: number;
  seed?: number;
};

export const gooseSize = (): [number, number] => [520, 520];

const drawWebbedFoot = (p: Pen, hx: number, hy: number, fx: number, fy: number, pitch: number, col: string, darkCol: string, ow: number) => {
  p.line([[hx, hy], [fx, fy]], col, 13, true);
  const c = Math.cos(pitch), s = Math.sin(pitch);
  const tip = (dx: number, dy: number): P2 => [fx + dx * c - dy * s, fy + dx * s + dy * c];
  p.poly([tip(-6, -2), tip(34, -8), tip(38, 4), tip(28, 12), tip(-8, 6)], col, ow * 0.78);
  p.stroke([tip(4, 1), tip(30, -3)], 3.2, darkCol);
};

const drawGooseWing = (p: Pen, sx: number, sy: number, ang: number, spread: number, baseCol: string, shadeCol: string, light: number, ow: number) => {
  const pts = rotPts([
    [sx - 12, sy - 16],
    [sx - 78 - 32 * spread, sy - 44 - 22 * spread],
    [sx - 124 - 44 * spread, sy - 14 - 16 * spread],
    [sx - 114 - 38 * spread, sy + 12],
    [sx - 92 - 22 * spread, sy + 30],
    [sx - 44, sy + 32],
    [sx + 8, sy + 12],
  ], ang, sx, sy);
  p.shadedFill(pts, baseCol, shadeCol, light, 85, 0.35);
  p.poly(pts, null, ow);
  // Crisp feather scallops inside wing
  for (const [fx, fy] of [[-52, 6], [-84, -4]] as const) {
    const a = rotAbout([sx + fx - 14 * spread, sy + fy], ang, [sx, sy]);
    const b = rotAbout([sx + fx - 32 * spread, sy + fy + 10], ang, [sx, sy]);
    p.stroke([a, b], 3.4, "#bfb5c8");
  }
};

export const drawGoose = (target: Pen | CanvasRenderingContext2D, opts: GooseOpts = {}) => {
  const p = asPen(target);
  const {
    mode = "nest", expr: rawExpr = "proud", flap = 0, wingPhase = 0,
    blink = false, light = DEF_LIGHT,
  } = opts;
  const g = p.g;
  const sole = 490;
  const ow = 9.2;
  const thick = thickAngle(light);
  const lid = lidOf(blink);
  const PLUMAGE = "#fff7ea";     // warm luminous ivory (keeps V >= 0.90 & triggers golden rim in cardshade)
  const PLUM_SH = "#ded6e8";     // cool lavender-cream shadow tint
  const BILL = "#f49424";
  const BILL_SH = "#c96616";

  const isNest = mode === "nest";
  const isCower = mode === "cower";
  const isFlap = mode === "flap" || flap > 0.25;
  const isWalk = mode === "walk";

  const bob = isWalk ? Math.abs(Math.sin(wingPhase * Math.PI * 2)) * 10 : isNest ? Math.sin(wingPhase * Math.PI * 2) * 3 : 0;
  const bodyCx = isCower ? 252 : 244;
  const bodyCy = isCower ? 416 : isNest ? 394 + bob : isFlap ? 344 - flap * 16 : 362 - bob;
  const bodyRx = isCower ? 116 : 110;
  const bodyRy = isCower ? 66 : 76;
  const bodyTilt = isFlap ? rad(-11 * Math.max(0.35, flap)) : isCower ? rad(7) : rad(-4);

  // Curved neck + head anchor
  const neckBase: P2 = [bodyCx + 52, bodyCy - 18];
  const headCx = isCower ? 314 + Math.sin(wingPhase * 22) * 3 * flap : isFlap ? 350 : 344;
  const headCy = isCower ? 300 : isFlap ? 162 - flap * 8 : isNest ? 198 + bob * 0.6 : 178 - bob * 0.6;

  // 1) Legs & webbed orange feet
  if (isNest) {
    // Cozy tucked feet peeking subtly under belly
    drawWebbedFoot(p, bodyCx - 16, bodyCy + 42, bodyCx - 10, bodyCy + 64, 0.1, BILL_SH, "#9e4d0c", ow);
    drawWebbedFoot(p, bodyCx + 22, bodyCy + 44, bodyCx + 28, bodyCy + 66, 0, BILL, BILL_SH, ow);
  } else if (isCower) {
    drawWebbedFoot(p, bodyCx - 18, bodyCy + 34, bodyCx - 22, sole - 4, 0, BILL_SH, "#9e4d0c", ow);
    drawWebbedFoot(p, bodyCx + 24, bodyCy + 36, bodyCx + 20, sole - 4, 0, BILL, BILL_SH, ow);
  } else {
    const stride = isWalk ? Math.sin(wingPhase * Math.PI * 2) * 38 : isFlap ? Math.sin(wingPhase * Math.PI * 2) * 18 : 0;
    const liftF = isWalk ? Math.max(0, Math.sin(wingPhase * Math.PI * 2)) * 22 : isFlap ? 18 * flap : 0;
    const liftN = isWalk ? Math.max(0, -Math.sin(wingPhase * Math.PI * 2)) * 22 : isFlap ? 10 * flap : 0;
    drawWebbedFoot(p, bodyCx - 10, bodyCy + 48, bodyCx - 12 - stride, sole - 4 - liftF, -0.08 * stride / 38, BILL_SH, "#9e4d0c", ow);
    drawWebbedFoot(p, bodyCx + 22, bodyCy + 48, bodyCx + 22 + stride, sole - 4 - liftN, 0.08 * stride / 38, BILL, BILL_SH, ow);
  }

  // 2) Far wing (visible when flapping!)
  if (isFlap) {
    const beat = Math.sin(wingPhase * Math.PI * 2);
    const farAng = rad(32 + 48 * beat * Math.max(0.4, flap));
    drawGooseWing(p, bodyCx + 18, bodyCy - 36, farAng, 0.8, "#ede5d8", "#ccc3d9", light, ow);
  }

  // 3) Tail tuft + plump body + graceful curved S-neck as one unified contour
  const tail = rotPts([
    [bodyCx - 86, bodyCy - 18],
    [bodyCx - 134, bodyCy - 42],
    [bodyCx - 118, bodyCy - 14],
    [bodyCx - 138, bodyCy - 8],
    [bodyCx - 100, bodyCy + 14],
  ], bodyTilt, bodyCx, bodyCy);
  p.shadedFill(tail, PLUMAGE, PLUM_SH, light, 55);
  p.poly(tail, null, ow);

  const bodyPts = ellPts(bodyCx, bodyCy, bodyRx, bodyRy, 0, 360, (bodyTilt * 180) / Math.PI, 56);
  p.shadedFill(bodyPts, PLUMAGE, PLUM_SH, light, bodyRx);

  // Warm golden chest sheen (subtle magical glow of the Golden Goose)
  p.clip(bodyPts, () => {
    const gr = g.createRadialGradient(bodyCx + 42, bodyCy + 8, 8, bodyCx + 42, bodyCy + 8, 84);
    gr.addColorStop(0, "rgba(255, 212, 74, 0.45)");
    gr.addColorStop(0.6, "rgba(255, 224, 118, 0.18)");
    gr.addColorStop(1, "rgba(255, 224, 118, 0)");
    g.fillStyle = gr;
    g.fillRect(bodyCx - 60, bodyCy - 90, 210, 190);
  });
  p.inkRing(bodyPts, ow, thick);

  // Graceful curved S-neck connecting chest/shoulder seamlessly into head
  const neckW = 24;
  const neckSpine = curve(neckBase, [neckBase[0] - 8, (neckBase[1] + headCy) * 0.5 + 10], [headCx - 6, headCy + 16], 16);
  const leftEdge: P2[] = [], rightEdge: P2[] = [];
  neckSpine.forEach((pt, i) => {
    const nxt = neckSpine[Math.min(neckSpine.length - 1, i + 1)];
    const prv = neckSpine[Math.max(0, i - 1)];
    const dx = nxt[0] - prv[0], dy = nxt[1] - prv[1], ln = Math.hypot(dx, dy) || 1;
    const nx = -dy / ln, ny = dx / ln;
    const taperW = neckW * (1.28 - 0.34 * (i / (neckSpine.length - 1)));
    leftEdge.push([pt[0] + nx * taperW, pt[1] + ny * taperW]);
    rightEdge.push([pt[0] - nx * taperW, pt[1] - ny * taperW]);
  });
  const neckPoly = [...leftEdge, ...rightEdge.reverse()];
  p.shadedFill(neckPoly, PLUMAGE, PLUM_SH, light, 50);
  p.stroke(leftEdge, ow * 0.92, INK);
  p.stroke(rightEdge.reverse(), ow * 0.92, INK);

  // 4) Near articulated wing
  if (isFlap) {
    const beat = Math.sin(wingPhase * Math.PI * 2);
    const nearAng = rad(18 - 64 * beat * Math.max(0.45, flap));
    drawGooseWing(p, bodyCx - 4, bodyCy - 18, nearAng, 0.9, PLUMAGE, PLUM_SH, light, ow);
  } else {
    const foldLift = isCower ? rad(12) : rad(-6 + Math.sin(wingPhase * Math.PI * 2) * 3);
    const wing = rotPts([
      [bodyCx + 28, bodyCy - 20],
      [bodyCx - 24, bodyCy - 30],
      [bodyCx - 86, bodyCy - 8],
      [bodyCx - 98, bodyCy + 14],
      [bodyCx - 54, bodyCy + 34],
      [bodyCx + 10, bodyCy + 28],
    ], foldLift, bodyCx, bodyCy);
    p.shadedFill(wing, PLUMAGE, PLUM_SH, light, 75, 0.4);
    p.inkRing(wing, ow * 0.85, thick);
    p.stroke(rotPts([[bodyCx - 30, bodyCy + 4], [bodyCx - 74, bodyCy + 6]], foldLift, bodyCx, bodyCy), 3.4, "#bfb5c8");
    p.stroke(rotPts([[bodyCx - 20, bodyCy + 18], [bodyCx - 62, bodyCy + 20]], foldLift, bodyCx, bodyCy), 3.4, "#bfb5c8");
  }

  // 5) Head, cute crest tuft, expressive eye, and orange bill
  const headB: Blob = { a: 45, b: 41, nTop: 1.85, nBot: 2.2, egg: -0.06, asym: 0.08, rot: rad(isCower ? -10 : 4), noise: 0.006, seed: 19 };
  const hp = blobPts(headCx, headCy, headB, 48);
  p.shadedFill(hp, PLUMAGE, PLUM_SH, light, 45);
  p.inkRing(hp, ow * 0.95, thick);

  // Cute crown feather tuft
  p.poly([[headCx - 16, headCy - 38], [headCx - 28, headCy - 52], [headCx - 8, headCy - 42]], PLUMAGE, ow * 0.68);

  // Orange bill (open grin/squawk when proud/grin/shock/nervous)
  const ex = resolveExpr(rawExpr);
  const openBill = ex === "proud" || ex === "grin" || ex === "laugh" || ex === "amazed" || ex === "shock" || ex === "gasp" || (isFlap && flap > 0.3);
  const bx0 = headCx + 34, by0 = headCy + 2;
  if (openBill) {
    // Upper beak
    p.poly([[bx0 - 4, by0 - 12], [bx0 + 46, by0 - 6], [bx0 + 48, by0 + 2], [bx0 - 2, by0 + 3]], BILL, ow * 0.72);
    // Open mouth interior
    p.poly([[bx0 + 2, by0 + 1], [bx0 + 38, by0 + 2], [bx0 + 34, by0 + 13], [bx0 + 2, by0 + 12]], MOUTH, ow * 0.55);
    // Lower beak
    p.poly([[bx0 - 2, by0 + 9], [bx0 + 38, by0 + 12], [bx0 + 32, by0 + 20], [bx0 - 4, by0 + 16]], BILL_SH, ow * 0.72);
  } else {
    p.poly([[bx0 - 4, by0 - 10], [bx0 + 46, by0 - 1], [bx0 + 44, by0 + 9], [bx0 - 4, by0 + 12]], BILL, ow * 0.75);
    p.stroke([[bx0 + 2, by0 + 5], [bx0 + 40, by0 + 5]], 3.2, INK);
  }
  p.dot(bx0 + 16, by0 - 3, 2.8, INK); // nostril

  // Expressive goose eye + brow (with 4-frame blink lids)
  const exX = headCx + 15, exY = headCy - 6;
  if (lid >= 1) {
    p.stroke([[exX - 10, exY], [exX + 10, exY]], 4.6, INK);
  } else if (lid > 0) {
    p.ell(exX, exY, 8, 5, INK, 0, 0, 180);
    p.stroke([[exX - 10, exY], [exX + 10, exY]], 4.4, INK);
  } else if (ex === "shock" || ex === "gasp" || isCower) {
    p.ell(exX, exY, 14, 14, WHITE, 3.6);
    p.dot(exX + 3, exY + 1, 4.5, INK);
    p.arc(exX, exY - 17, 11, 5, 200, 340, 4.4, INK);
  } else if (ex === "nervous" || ex === "sad" || ex === "regretful") {
    p.ell(exX, exY, 12, 12, WHITE, 3.4);
    p.dot(exX + 2, exY + 2, 4.2, INK);
    taper(p, [exX - 11, exY - 15], [exX + 10, exY - 19], 5, 2.5, INK);
  } else if (ex === "proud" || ex === "grin" || ex === "happy" || ex === "laugh") {
    p.arc(exX, exY + 4, 10, 8, 195, 345, 5.0, INK);
    taper(p, [exX - 9, exY - 14], [exX + 10, exY - 11], 4.5, 2.4, INK);
  } else {
    p.ell(exX, exY, 6.2, 8.2, INK, 0);
    taper(p, [exX - 9, exY - 15], [exX + 9, exY - 13], 4.4, 2.4, INK);
  }
};

// ---------------- 2D Story FX ----------------
/** Comic billowing thought cloud containing a gleaming mountain of gold coins & golden eggs; u in 0..1 animates shimmer. */
export const fxThoughtGold = (target: Pen | CanvasRenderingContext2D, u = 0.5) => {
  const p = asPen(target), g = p.g;
  // Trailing thought puff circles at bottom-left
  p.ell(84, 336, 15, 13, WHITE, 6.5);
  p.ell(118, 298, 23, 19, WHITE, 7.5);

  // Main scalloped billowing thought cloud (center ~228, 155)
  const lobes: [number, number, number, number][] = [
    [130, 170, 68, 60], [180, 96, 78, 66], [268, 92, 84, 68],
    [332, 160, 72, 62], [278, 224, 78, 56], [180, 224, 72, 54],
  ];
  // Outer ink halo pass then clean white cloud fill so inner seams vanish
  for (const [cx, cy, rx, ry] of lobes) p.ell(cx, cy, rx + 7, ry + 7, INK, 0);
  p.ell(228, 160, 132, 88, INK, 0);
  for (const [cx, cy, rx, ry] of lobes) p.ell(cx, cy, rx, ry, WHITE, 0);
  p.ell(228, 160, 125, 82, "#fbf9ff", 0);
  // Subtle lower cloud shade
  p.ell(232, 206, 98, 24, "#ece6f5", 0);

  // Mountain of gleaming gold coins inside the cloud
  const mtn: P2[] = [[116, 214], [156, 156], [206, 114], [244, 110], [292, 154], [342, 214]];
  const gr = g.createLinearGradient(180, 100, 290, 220);
  gr.addColorStop(0, "#ffe96b"); gr.addColorStop(0.5, "#ffca24"); gr.addColorStop(1, "#cf8212");
  p.path(mtn, true); g.fillStyle = gr; g.fill();
  p.poly(mtn, null, 5.5);

  // Individual stacked coins & 3 crowning golden eggs
  const coins: [number, number][] = [
    [152, 200], [182, 196], [212, 202], [244, 198], [276, 202], [306, 200],
    [172, 176], [202, 174], [234, 176], [266, 176], [292, 180],
    [194, 152], [224, 148], [254, 154],
  ];
  for (const [cx, cy] of coins) {
    p.ell(cx, cy, 13, 8.5, "#ffd83d", 3);
    p.arc(cx, cy - 1, 7, 4, 190, 340, 2.2, "#fff9cc");
  }
  for (const [ex, ey, r] of [[204, 126, -12], [256, 128, 14], [230, 114, 0]] as const) {
    p.ell(ex, ey, 16, 22, "#ffe04a", 4, 0, 360, r);
    p.arc(ex - 4, ey - 7, 5, 7, 195, 285, 2.6, WHITE);
  }
  // Animated 4-point sparkles
  const pulse = 0.75 + 0.35 * Math.sin(u * Math.PI * 2);
  for (const [sx, sy, sr] of [[150, 118, 14], [308, 114, 16], [230, 74, 13]] as const) {
    const r = sr * pulse;
    p.poly([[sx, sy - r], [sx + r * 0.28, sy - r * 0.28], [sx + r, sy], [sx + r * 0.28, sy + r * 0.28],
    [sx, sy + r], [sx - r * 0.28, sy + r * 0.28], [sx - r, sy], [sx - r * 0.28, sy - r * 0.28]], "#fff7b0", 2.5);
  }
};

/** Soft tumbling white goose feather outlined in light plum ink (160 x 160). */
export const fxFeather = (target: Pen | CanvasRenderingContext2D, u = 0) => {
  const p = asPen(target);
  const sway = Math.sin(u * Math.PI * 2) * 14;
  const LIGHT_PLUM = "#5d4660";
  const pts: P2[] = [
    [32, 118 + sway * 0.3],
    [54, 72 + sway * 0.2],
    [84, 42 - sway * 0.2],
    [128, 28 - sway * 0.4],
    [118, 62 - sway * 0.1],
    [102, 72],
    [112, 82],
    [82, 108 + sway * 0.2],
    [48, 124 + sway * 0.3],
  ];
  p.shadedFill(pts, "#fff9f0", "#e6dfef", rad(-110), 65, 0.35);
  p.poly(pts, null, 5.2, LIGHT_PLUM);
  p.stroke([[20, 132 + sway * 0.4], [64, 90 + sway * 0.1], [116, 40 - sway * 0.3]], 3.6, "#cfc4db");
};

/** Bright sparkling cartoon teardrop (120 x 160). */
export const fxTear = (target: Pen | CanvasRenderingContext2D, u = 0.5) => {
  const p = asPen(target), g = p.g;
  const stretch = 1 + 0.12 * Math.sin(u * Math.PI * 2);
  const pts: P2[] = [];
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const k = (1 - Math.cos(a)) * 0.5;
    pts.push([60 + 36 * Math.sin(a) * k * 1.15, 22 + 108 * stretch * k]);
  }
  const gr = g.createLinearGradient(40, 32, 82, 128);
  gr.addColorStop(0, "#d8f5ff"); gr.addColorStop(0.5, "#7ed4ff"); gr.addColorStop(1, "#3ea8eb");
  p.path(pts, true); g.fillStyle = gr; g.fill();
  p.poly(pts, null, 5.5);
  p.arc(50, 96, 8, 16, 160, 260, 4.5, WHITE);
  // Tiny glint star
  const r = 10 + 4 * Math.sin(u * Math.PI * 2);
  p.stroke([[82, 42 - r], [82, 42 + r]], 3.2, WHITE);
  p.stroke([[82 - r, 42], [82 + r, 42]], 3.2, WHITE);
};

/** Crisp 4-point golden star burst (160 x 160); u in 0..1 pulses scale & secondary glints. */
export const fxSparkle = (target: Pen | CanvasRenderingContext2D, u = 0.5) => {
  const p = asPen(target);
  const s = 0.65 + 0.35 * Math.sin(clamp(u, 0, 1) * Math.PI);
  const R = 64 * s, r = 15 * s, c = 80;
  p.poly([
    [c, c - R], [c + r, c - r], [c + R, c], [c + r, c + r],
    [c, c + R], [c - r, c + r], [c - R, c], [c - r, c - r],
  ], "#ffd842", 5);
  p.poly([
    [c, c - R * 0.65], [c + r * 0.55, c - r * 0.55], [c + R * 0.65, c], [c + r * 0.55, c + r * 0.55],
    [c, c + R * 0.65], [c - r * 0.55, c + r * 0.55], [c - R * 0.65, c], [c - r * 0.55, c - r * 0.55],
  ], "#fffbe0", 0);
  // Small diagonal glints
  for (const [dx, dy] of [[-44, -40], [46, 38]] as const) {
    const gr = 12 * s;
    p.stroke([[c + dx, c + dy - gr], [c + dx, c + dy + gr]], 4, "#fff4b0");
    p.stroke([[c + dx - gr, c + dy], [c + dx + gr, c + dy]], 4, "#fff4b0");
  }
};

/** Ground shadow tail (128 x 256, multiply blend). */
export const fxShadow = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE; g.fillRect(0, 0, 128, 256);
  g.save(); g.filter = "blur(9px)";
  const lg = g.createLinearGradient(0, 205, 0, 22);
  lg.addColorStop(0, mix(col, WHITE, 0.08)); lg.addColorStop(0.55, mix(col, WHITE, 0.3)); lg.addColorStop(1, mix(col, WHITE, 0.85));
  g.fillStyle = lg;
  g.beginPath(); g.moveTo(40, 205); g.bezierCurveTo(36, 120, 46, 50, 64, 30); g.bezierCurveTo(82, 50, 92, 120, 88, 205); g.closePath(); g.fill();
  g.fillStyle = col; g.beginPath(); g.ellipse(64, 205, 30, 17, 0, 0, Math.PI * 2); g.fill();
  g.restore();
};

/** Tight elliptical ground contact shadow under feet (128 x 128, multiply blend). */
export const fxContact = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE; g.fillRect(0, 0, 128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [r, k] of [[0, 0], [0.32, 0.02], [0.5, 0.22], [0.66, 0.58], [0.82, 0.88], [1, 1]] as const) gr.addColorStop(r, mix(col, WHITE, k));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
};

/** Flying cartoon sweat droplet (100 x 130); u in 0..1 animates stretch. */
export const fxSweat = (target: Pen | CanvasRenderingContext2D, u = 0.5) => {
  const p = asPen(target), g = p.g;
  const stretch = 1 + 0.16 * Math.sin(u * Math.PI * 2);
  const pts: P2[] = [];
  for (let i = 0; i <= 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const k = (1 - Math.cos(a)) * 0.5;
    pts.push([50 + 28 * Math.sin(a) * k * 1.15, 18 + 88 * stretch * k]);
  }
  const gr = g.createLinearGradient(34, 24, 68, 108);
  gr.addColorStop(0, "#ebfbff"); gr.addColorStop(0.55, "#7ed4ff"); gr.addColorStop(1, "#3ba4eb");
  p.path(pts, true); g.fillStyle = gr; g.fill();
  p.poly(pts, null, 5.2);
  p.arc(43, 82, 6, 12, 160, 260, 4.0, WHITE);
};

/** Peaceful floating cartoon sleep "Z" (120 x 120); u in 0..1 pulses gentle float. */
export const fxZzz = (target: Pen | CanvasRenderingContext2D, u = 0.5) => {
  const p = asPen(target);
  const s = 0.85 + 0.15 * Math.sin(u * Math.PI * 2);
  const c = 60, h = 24 * s, w = 22 * s;
  const pts: P2[] = [[c - w, c - h], [c + w, c - h], [c - w, c + h], [c + w, c + h]];
  p.stroke(pts, 14 * s, INK);
  p.stroke(pts, 7.5 * s, "#fff6d6");
};

export const fxBlob = fxContact;

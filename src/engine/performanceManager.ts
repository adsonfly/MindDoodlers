/**
 * MindDoodlers Performance Manager (`src/engine/performanceManager.ts`).
 *
 * Unified offline-first mobile performance architecture reusable across Level 1, Level 2,
 * and every future chapter:
 *  A. Single-level & single-zone lifecycle controller (unloads inactive worlds cleanly)
 *  B. Streaming window & recycling scheduler for Level 2's 4 underground zones & 24 obstacles
 *  C. Proximity broadphase physics filter (zero per-frame allocations)
 *  D. Sustained frame-time audit ring buffer & draw-call / VRAM snapshot (`window.__perfAudit`)
 *  E. Mobile 60 FPS default & Low / Balanced / High preset storage helpers
 */
import type { GraphicsQuality } from "./style_core";

export type ChapterId = "story" | "level1" | "level2" | "level3" | "level4" | "level5" | "level6" | "level7" | "level8";

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const FPS_CAP_STORAGE_KEY = "minddoodlers_fps_cap_v1";

/** Default 60 FPS target on both mobile phones and desktop (Pause menu still offers 30 FPS saver). */
export function getDefaultFpsCap(_isMobile: boolean): 30 | 60 {
  return 60;
}

export function loadFpsCap(isMobile: boolean, storage?: StorageAdapter): 30 | 60 {
  try {
    const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
    const raw = store?.getItem(FPS_CAP_STORAGE_KEY);
    if (raw === "30") return 30;
    if (raw === "60") return 60;
  } catch {
    // Offline / restricted storage fallback
  }
  return getDefaultFpsCap(isMobile);
}

export function saveFpsCap(cap: 30 | 60, storage?: StorageAdapter): void {
  try {
    const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
    store?.setItem(FPS_CAP_STORAGE_KEY, String(cap));
  } catch {
    // Ignore quota errors
  }
}

export function getPresetDisplayName(quality: GraphicsQuality): string {
  if (quality === "low") return "Low (Ultra Cool)";
  if (quality === "medium") return "Balanced (Smooth)";
  return "High (Full HD & Bloom)";
}

/**
 * Single-resource lifecycle controller that guarantees only one chapter (or sub-zone)
 * remains loaded in GPU memory at a time and tracks clean disposals across transitions.
 */
export class SceneLifecycleManager<TKey extends string, TWorld> {
  private activeKey: TKey | null = null;
  private activeWorld: TWorld | null = null;
  private transitionCount = 0;
  private disposalCount = 0;

  get currentKey(): TKey | null {
    return this.activeKey;
  }

  get currentWorld(): TWorld | null {
    return this.activeWorld;
  }

  get stats(): { activeKey: TKey | null; residentCount: number; transitions: number; disposals: number } {
    return {
      activeKey: this.activeKey,
      residentCount: this.activeWorld ? 1 : 0,
      transitions: this.transitionCount,
      disposals: this.disposalCount,
    };
  }

  /** Activate `key`, disposing any previously resident world first if switching. */
  activate(key: TKey, factory: () => TWorld, disposeFn: (world: TWorld) => void): TWorld {
    if (this.activeKey === key && this.activeWorld !== null) {
      return this.activeWorld;
    }
    if (this.activeWorld !== null) {
      disposeFn(this.activeWorld);
      this.activeWorld = null;
      this.activeKey = null;
      this.disposalCount++;
    }
    const created = factory();
    this.activeKey = key;
    this.activeWorld = created;
    this.transitionCount++;
    return created;
  }

  /** Unload whatever world is currently resident. */
  release(disposeFn: (world: TWorld) => void): void {
    if (this.activeWorld !== null) {
      disposeFn(this.activeWorld);
      this.activeWorld = null;
      this.activeKey = null;
      this.disposalCount++;
    }
  }
}

/**
 * Bounded LRU cache for shared procedural textures/materials across levels.
 * Prevents duplicate canvas rasterization & duplicate WebGL texture uploads while
 * guaranteeing memory never grows without bound across quality switches or chapters.
 */
export class BoundedAssetCache<T> {
  private readonly entries = new Map<string, T>();
  private readonly maxEntries: number;
  private hitCount = 0;
  private missCount = 0;
  private evictCount = 0;

  constructor(maxEntries = 24) {
    this.maxEntries = Math.max(4, maxEntries);
  }

  get size(): number {
    return this.entries.size;
  }

  get stats(): { size: number; hits: number; misses: number; evictions: number } {
    return {
      size: this.entries.size,
      hits: this.hitCount,
      misses: this.missCount,
      evictions: this.evictCount,
    };
  }

  getOrCreate(key: string, factory: () => T, onEvict?: (value: T) => void): T {
    const existing = this.entries.get(key);
    if (existing !== undefined) {
      // Refresh recency order for LRU eviction
      this.entries.delete(key);
      this.entries.set(key, existing);
      this.hitCount++;
      return existing;
    }
    this.missCount++;
    const created = factory();
    this.entries.set(key, created);
    while (this.entries.size > this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      const oldestVal = this.entries.get(oldestKey);
      this.entries.delete(oldestKey);
      this.evictCount++;
      if (oldestVal !== undefined && onEvict) onEvict(oldestVal);
    }
    return created;
  }

  clear(onDispose?: (value: T) => void): void {
    if (onDispose) {
      for (const value of this.entries.values()) {
        onDispose(value);
      }
    }
    this.entries.clear();
  }
}

export interface DistanceIndexedItem {
  readonly id: string;
  readonly distance: number;
}

/**
 * Pure O(log N + K) streaming window selector over a distance-sorted obstacle list.
 * Returns indices [startIdx, endIdxExclusive] covering `[playerDist - lookBehind .. playerDist + lookAhead]`.
 */
export function computeActiveObstacleRange<T extends DistanceIndexedItem>(
  items: ReadonlyArray<T>,
  playerDist: number,
  lookBehind = 10,
  lookAhead = 96,
): { start: number; end: number } {
  const minD = playerDist - lookBehind;
  const maxD = playerDist + lookAhead;
  const n = items.length;

  // Binary search for first item with distance >= minD
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (items[mid].distance < minD) lo = mid + 1;
    else hi = mid;
  }
  const start = lo;

  // Scan forward until distance > maxD (usually 3..5 items!)
  let end = start;
  while (end < n && items[end].distance <= maxD) {
    end++;
  }
  return { start, end };
}

export interface AabbLike {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  active?: boolean;
}

/**
 * Proximity broadphase filter: populates `out` with only active AABB colliders within
 * `radius` of `(px, py, pz)` so physics never checks distant buildings or far platforms.
 * Zero heap allocations per frame when reusing `out`.
 */
export function filterNearbyColliders<T extends AabbLike>(
  px: number,
  py: number,
  pz: number,
  radius: number,
  colliders: ReadonlyArray<T>,
  out: T[] = [],
): T[] {
  out.length = 0;
  const minX = px - radius;
  const maxX = px + radius;
  const minY = py - radius;
  const maxY = py + radius;
  const minZ = pz - radius;
  const maxZ = pz + radius;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.active === false) continue;
    if (c.maxX < minX || c.minX > maxX) continue;
    if (c.maxZ < minZ || c.minZ > maxZ) continue;
    if (c.maxY < minY || c.minY > maxY) continue;
    out.push(c);
  }
  return out;
}

export interface PerfAuditSnapshot {
  avgFps: number;
  avgFrameMs: number;
  p95FrameMs: number;
  maxFrameMs: number;
  sampleCount: number;
  targetFps: 30 | 60;
  quality: GraphicsQuality;
  pixelRatio: number;
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  activeLevel: ChapterId | "title";
  activeZone: string;
  mountedObstacles: number;
  levelTransitions: number;
}

/**
 * Zero-allocation ring buffer tracking sustained frame times (avg + p95 + max)
 * for Phase 1–6 offline Android & Playwright performance auditing.
 */
export class PerfAuditTracker {
  private readonly buf: Float32Array;
  private readonly sortedScratch: Float32Array;
  private head = 0;
  private count = 0;
  private maxMs = 0;
  private transitions = 0;
  private lastLevel: ChapterId | "title" = "title";
  private lastZone = "title";

  constructor(capacity = 180) {
    this.buf = new Float32Array(Math.max(16, capacity));
    this.sortedScratch = new Float32Array(this.buf.length);
  }

  recordFrame(frameMs: number): void {
    const clamped = Math.max(0.5, Math.min(250, frameMs));
    this.buf[this.head] = clamped;
    this.head = (this.head + 1) % this.buf.length;
    if (this.count < this.buf.length) this.count++;
    if (clamped > this.maxMs) this.maxMs = clamped;
  }

  recordLocation(level: ChapterId | "title", zone: string): void {
    if (level !== this.lastLevel) {
      this.transitions++;
      this.lastLevel = level;
    }
    this.lastZone = zone;
  }

  reset(): void {
    this.head = 0;
    this.count = 0;
    this.maxMs = 0;
  }

  snapshot(runtime: {
    targetFps: 30 | 60;
    quality: GraphicsQuality;
    pixelRatio: number;
    calls: number;
    triangles: number;
    geometries: number;
    textures: number;
    mountedObstacles: number;
  }): PerfAuditSnapshot {
    let sum = 0;
    for (let i = 0; i < this.count; i++) {
      const v = this.buf[i];
      sum += v;
      this.sortedScratch[i] = v;
    }
    const avgMs = this.count > 0 ? sum / this.count : 1000 / runtime.targetFps;
    let p95Ms = avgMs;
    if (this.count > 0) {
      const view = this.sortedScratch.subarray(0, this.count);
      view.sort();
      const idx = Math.min(this.count - 1, Math.floor(this.count * 0.95));
      p95Ms = view[idx];
    }

    return {
      avgFps: Number((1000 / Math.max(1, avgMs)).toFixed(1)),
      avgFrameMs: Number(avgMs.toFixed(2)),
      p95FrameMs: Number(p95Ms.toFixed(2)),
      maxFrameMs: Number(this.maxMs.toFixed(2)),
      sampleCount: this.count,
      targetFps: runtime.targetFps,
      quality: runtime.quality,
      pixelRatio: Number(runtime.pixelRatio.toFixed(2)),
      calls: runtime.calls,
      triangles: runtime.triangles,
      geometries: runtime.geometries,
      textures: runtime.textures,
      activeLevel: this.lastLevel,
      activeZone: this.lastZone,
      mountedObstacles: runtime.mountedObstacles,
      levelTransitions: this.transitions,
    };
  }
}

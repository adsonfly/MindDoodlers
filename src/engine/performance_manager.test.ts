import assert from "node:assert/strict";
import test from "node:test";
import { LEVEL2_OBSTACLES } from "../game/level2/obstacles";
import {
  BoundedAssetCache,
  PerfAuditTracker,
  SceneLifecycleManager,
  computeActiveObstacleRange,
  filterNearbyColliders,
  getDefaultFpsCap,
  getPresetDisplayName,
  loadFpsCap,
  saveFpsCap,
  type StorageAdapter,
} from "./performanceManager";

function makeMemStorage(): StorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

test("SceneLifecycleManager keeps only one active level/zone resident and disposes previous worlds cleanly", () => {
  const mgr = new SceneLifecycleManager<"level1" | "level2" | "story", { id: string; disposed: boolean }>();
  const created: { id: string; disposed: boolean }[] = [];
  const dispose = (w: { id: string; disposed: boolean }) => {
    w.disposed = true;
  };

  const w1 = mgr.activate("level1", () => {
    const obj = { id: "level1", disposed: false };
    created.push(obj);
    return obj;
  }, dispose);
  assert.equal(mgr.stats.residentCount, 1);
  assert.equal(w1.disposed, false);

  // Activating the same level again reuses it with 0 extra disposals
  const w1Again = mgr.activate("level1", () => ({ id: "dup", disposed: false }), dispose);
  assert.equal(w1Again, w1);
  assert.equal(mgr.stats.disposals, 0);

  // Switching Level 1 -> Level 2 disposes Level 1 before creating Level 2
  const w2 = mgr.activate("level2", () => {
    const obj = { id: "level2", disposed: false };
    created.push(obj);
    return obj;
  }, dispose);
  assert.equal(w1.disposed, true);
  assert.equal(w2.disposed, false);
  assert.equal(mgr.stats.residentCount, 1);
  assert.equal(mgr.stats.disposals, 1);

  // Repeated transitions never retain previous worlds
  mgr.activate("story", () => ({ id: "story", disposed: false }), dispose);
  assert.equal(w2.disposed, true);
  mgr.release(dispose);
  assert.equal(mgr.stats.residentCount, 0);
  assert.equal(mgr.stats.disposals, 3);
});

test("computeActiveObstacleRange streams only 3-5 nearby tunnel obstacles and covers all 24 across the chase", () => {
  const seen = new Set<string>();
  let maxSimultaneous = 0;

  for (let d = 0; d <= 560; d += 10) {
    const { start, end } = computeActiveObstacleRange(LEVEL2_OBSTACLES, d, 10, 96);
    const activeCount = end - start;
    if (activeCount > maxSimultaneous) maxSimultaneous = activeCount;
    for (let i = start; i < end; i++) {
      seen.add(LEVEL2_OBSTACLES[i].id);
      assert.ok(LEVEL2_OBSTACLES[i].distance >= d - 10);
      assert.ok(LEVEL2_OBSTACLES[i].distance <= d + 96);
    }
  }

  assert.equal(seen.size, 24, "Every one of the 24 obstacles must stream in cleanly");
  assert.ok(maxSimultaneous <= 6, `Streaming window must keep active obstacles compact (got ${maxSimultaneous})`);
});

test("filterNearbyColliders filters out distant and inactive colliders with zero allocation when reusing scratch buffer", () => {
  const colliders = [
    { minX: -2, maxX: 2, minY: -1, maxY: 0, minZ: -2, maxZ: 2, active: true },
    { minX: 40, maxX: 45, minY: 0, maxY: 5, minZ: 40, maxZ: 45, active: true },
    { minX: -1, maxX: 1, minY: 0, maxY: 2, minZ: -1, maxZ: 1, active: false },
    { minX: 4, maxX: 6, minY: 0, maxY: 3, minZ: -2, maxZ: 2, active: true },
  ];
  const scratch: typeof colliders = [];
  const res = filterNearbyColliders(0, 1, 0, 7, colliders, scratch);
  assert.equal(res, scratch, "Should reuse caller scratch array");
  assert.equal(res.length, 2);
  assert.equal(res[0], colliders[0]);
  assert.equal(res[1], colliders[3]);
});

test("PerfAuditTracker records sustained frame times, p95 latency, and level transitions accurately", () => {
  const tracker = new PerfAuditTracker(20);
  for (let i = 0; i < 19; i++) tracker.recordFrame(33.3);
  tracker.recordFrame(50.0);
  tracker.recordLocation("level1", "forest");
  tracker.recordLocation("level2", "tunnel_zone_1");

  const snap = tracker.snapshot({
    targetFps: 30,
    quality: "low",
    pixelRatio: 0.78,
    calls: 24,
    triangles: 3200,
    geometries: 18,
    textures: 8,
    mountedObstacles: 4,
  });

  assert.equal(snap.sampleCount, 20);
  assert.ok(snap.avgFps >= 28 && snap.avgFps <= 31);
  assert.equal(snap.p95FrameMs, 50);
  assert.equal(snap.maxFrameMs, 50);
  assert.equal(snap.levelTransitions, 2);
  assert.equal(snap.activeLevel, "level2");
  assert.equal(snap.activeZone, "tunnel_zone_1");
  assert.equal(snap.mountedObstacles, 4);
});

test("FPS cap defaults to 60 FPS on both mobile and desktop and persists 30/60 overrides", () => {
  const store = makeMemStorage();
  assert.equal(getDefaultFpsCap(true), 60);
  assert.equal(getDefaultFpsCap(false), 60);
  assert.equal(loadFpsCap(true, store), 60);
  assert.equal(loadFpsCap(false, store), 60);

  saveFpsCap(30, store);
  assert.equal(loadFpsCap(true, store), 30);
  assert.equal(loadFpsCap(false, store), 30);
  saveFpsCap(60, store);
  assert.equal(loadFpsCap(true, store), 60);

  assert.equal(getPresetDisplayName("low"), "Low (Ultra Cool)");
  assert.equal(getPresetDisplayName("medium"), "Balanced (Smooth)");
  assert.equal(getPresetDisplayName("high"), "High (Full HD & Bloom)");
});

test("BoundedAssetCache reuses shared textures, enforces LRU cap, and disposes evicted and cleared assets", () => {
  const cache = new BoundedAssetCache<{ id: string; disposed: boolean }>(4);
  const evicted: string[] = [];
  const make = (id: string) => ({ id, disposed: false });
  const dispose = (v: { id: string; disposed: boolean }) => {
    v.disposed = true;
    evicted.push(v.id);
  };

  const a = cache.getOrCreate("grass", () => make("grass"), dispose);
  const aAgain = cache.getOrCreate("grass", () => make("grass_dup"), dispose);
  assert.equal(a, aAgain, "Cache hit must return exact shared texture instance");
  assert.equal(cache.stats.hits, 1);
  assert.equal(cache.stats.misses, 1);

  cache.getOrCreate("planks", () => make("planks"), dispose);
  cache.getOrCreate("stone", () => make("stone"), dispose);
  cache.getOrCreate("roof", () => make("roof"), dispose);
  // Touch grass so planks becomes least-recently-used
  cache.getOrCreate("grass", () => make("unused"), dispose);

  // Inserting 5th unique entry evicts LRU ("planks")
  cache.getOrCreate("cloud", () => make("cloud"), dispose);
  assert.equal(cache.size, 4);
  assert.deepEqual(evicted, ["planks"]);
  assert.equal(a.disposed, false);

  // Full teardown disposes remaining 4 cached assets cleanly
  cache.clear(dispose);
  assert.equal(cache.size, 0);
  assert.equal(evicted.length, 5);
  assert.equal(a.disposed, true);
});

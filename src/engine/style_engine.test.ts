import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  FramePacer,
  STYLE_PRESETS,
  SpriteAtlasAllocator,
  ThermalResolutionGovernor,
  blendStylePresets,
  computeSunDir2D,
  disposeObject3D,
  mergeStaticMeshesByMaterial,
  raycastCameraColliders,
  resolveFrameIntervalMs,
  resolveGraphicsProfile,
  sampleBlinkLid,
  selectQualityTier,
} from "./style_core";
import { loadGraphicsQuality, saveGraphicsQuality, type StorageLike } from "../game/progressStorage";
import { propGeometry } from "./pbr_kit";
import { isTunnelSegmentVisible } from "../game/level2/obstacles";

test("sampleBlinkLid produces exact 4-frame half-lid blink envelope", () => {
  const seed = 7;
  const lids: number[] = [];
  for (let f = 0; f < 160; f++) {
    lids.push(sampleBlinkLid(f / 30 + 0.001, seed));
  }
  const idx = lids.findIndex((v, i) => i > 0 && lids[i - 1] === 0 && v === 0.5);
  assert.ok(idx >= 0, "expected a blink start frame within 160 frames");
  assert.equal(lids[idx], 0.5);
  assert.equal(lids[idx + 1], 1.0);
  assert.equal(lids[idx + 2], 1.0);
  assert.equal(lids[idx + 3], 0.5);
  assert.equal(lids[idx + 4], 0);
});

test("computeSunDir2D maps 3D sun direction into canvas 2D light angle", () => {
  // Camera at +Z looking toward origin -> camera right is +X
  const angRightUp = computeSunDir2D(
    { x: 1, y: 1, z: 0 },
    { x: 0, y: 2, z: 10 },
    { x: 0, y: 0, z: 0 },
  );
  // In canvas Y-down coords, right (+X) and up (-Y) is -PI/4
  assert.ok(Math.abs(angRightUp - -Math.PI / 4) < 1e-5);

  const angLeftUp = computeSunDir2D(
    { x: -1, y: 1, z: 0 },
    { x: 0, y: 2, z: 10 },
    { x: 0, y: 0, z: 0 },
  );
  assert.ok(Math.abs(angLeftUp - (-3 * Math.PI) / 4) < 1e-5);
});

test("golden preset keeps violet-blue shadows (blue > red) and blends smoothly", () => {
  const goldenShade = new THREE.Color(STYLE_PRESETS.golden.shadeCol);
  assert.ok(goldenShade.b > goldenShade.r, "golden shadow must lean violet-blue");

  const mid = blendStylePresets(STYLE_PRESETS.day, STYLE_PRESETS.golden, 0.5);
  assert.ok(mid.sunElDeg < STYLE_PRESETS.day.sunElDeg && mid.sunElDeg > STYLE_PRESETS.golden.sunElDeg);
  assert.ok(mid.gradeShadowLift[2] > 0.01, "shadow floor stays lifted (never crushed pure black)");
});

test("selectQualityTier picks appropriate post-processing tier", () => {
  assert.equal(selectQualityTier({ isSoftwareGl: true, isMobile: false }), "software");
  assert.equal(selectQualityTier({ isSoftwareGl: false, isMobile: true }), "medium");
  assert.equal(selectQualityTier({ isSoftwareGl: false, isMobile: false }), "high");
});

test("resolveGraphicsProfile enforces cool thermal-safe mobile low, direct-pass medium, and bounded high tiers", () => {
  const mobileLow = resolveGraphicsProfile({
    quality: "low",
    isMobile: true,
    isSoftwareGl: false,
    devicePixelRatio: 3,
  });
  assert.equal(mobileLow.tier, "mobile_fast");
  assert.equal(mobileLow.directRender, true);
  assert.equal(mobileLow.shadows, false);
  assert.equal(mobileLow.actorSingleCanvas, false);
  assert.ok(mobileLow.actorMaxCache >= 16 && mobileLow.actorMaxCache <= 24, "compact pose pool prevents thrashing while staying VRAM-light");
  assert.equal(mobileLow.actorLightBuckets, 1, "low tier uses GLSL cardShade lighting instead of 4x 2D canvas buckets");
  assert.equal(mobileLow.actorMipmaps, false);
  assert.equal(mobileLow.lowPolyGeometry, true, "mobile low tier skips beveled RoundedBoxGeometry");
  assert.equal(mobileLow.textureScale, 0.5, "mobile low tier halves procedural texture resolution (4x less bandwidth)");
  assert.ok(mobileLow.pixelRatio <= 0.85, `expected thermal-safe mobile DPR <= 0.85, got ${mobileLow.pixelRatio}`);
  assert.ok(mobileLow.actorCanvasScale >= 0.4 && mobileLow.actorCanvasScale <= 0.52, "mobile character cache stays compact & clear");

  const desktopMed = resolveGraphicsProfile({
    quality: "medium",
    isMobile: false,
    isSoftwareGl: false,
    devicePixelRatio: 2,
  });
  assert.equal(desktopMed.tier, "mobile_fast");
  assert.equal(desktopMed.directRender, true);
  assert.equal(desktopMed.shadows, true);
  assert.equal(desktopMed.shadowMapSize, 512);
  assert.ok(desktopMed.pixelRatio <= 1.25);

  const desktopHigh = resolveGraphicsProfile({
    quality: "high",
    isMobile: false,
    isSoftwareGl: false,
    devicePixelRatio: 2,
  });
  assert.equal(desktopHigh.tier, "high");
  assert.equal(desktopHigh.directRender, false);
  assert.equal(desktopHigh.shadows, true);
  assert.equal(desktopHigh.actorSingleCanvas, false);
  assert.ok(desktopHigh.actorMaxCache <= 32, "desktop cache stays strictly bounded <= 32");
});

test("mobile HD and Full HD scale the 3D scene to the screen and keep tablet buffers bounded", () => {
  const phone = { isMobile: true, isSoftwareGl: false, devicePixelRatio: 3,
    viewportWidth: 800, viewportHeight: 360 };
  const hd = resolveGraphicsProfile({ ...phone, quality: "medium" });
  const full = resolveGraphicsProfile({ ...phone, quality: "high" });
  assert.equal(hd.pixelRatio * 360, 720);
  assert.equal(full.pixelRatio * 360, 1080);
  assert.equal(hd.directRender, true);
  assert.equal(hd.shadows, false);
  assert.equal(hd.textureScale, 1);
  const rotated = resolveGraphicsProfile({ ...phone, quality: "medium", viewportWidth: 360, viewportHeight: 800 });
  assert.equal(rotated.pixelRatio, hd.pixelRatio);
  for (const quality of ["medium", "high"] as const) {
    const native = resolveGraphicsProfile({ ...phone, quality, devicePixelRatio: 1.5 });
    assert.equal(native.pixelRatio, 1.5);
    const wide = resolveGraphicsProfile({ ...phone, quality, viewportWidth: 1800, viewportHeight: 640 });
    assert.ok(wide.pixelRatio ** 2 * 1800 * 640 <= (quality === "medium" ? 1_200_001 : 2_700_001));
    assert.equal(resolveGraphicsProfile({ ...phone, quality, isSoftwareGl: true }).pixelRatio, 1);
  }
});

test("props have rounded edges without changing platform dimensions or sharp opt-outs", () => {
  const prop = propGeometry(4, 2, 1);
  const sharp = propGeometry(4, 2, 1, { sharp: true });
  prop.computeBoundingBox();
  const size = prop.boundingBox!.getSize(new THREE.Vector3());
  assert.ok(size.distanceTo(new THREE.Vector3(4, 2, 1)) < .0001);
  assert.ok(prop.attributes.position.count > sharp.attributes.position.count);
  prop.dispose();
  sharp.dispose();
});

test("default to high on phones and desktops and keep explicit quality choices", () => {
  const map = new Map<string, string>();
  const store: StorageLike = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
  assert.equal(loadGraphicsQuality(true, store), "high");
  assert.equal(loadGraphicsQuality(false, store), "high");
  saveGraphicsQuality("medium", store);
  assert.equal(loadGraphicsQuality(true, store), "medium");
  saveGraphicsQuality("low", store);
  assert.equal(loadGraphicsQuality(true, store), "low");
  saveGraphicsQuality("high", store);
  assert.equal(loadGraphicsQuality(true, store), "high");
});

test("raycastCameraColliders computes exact Ray-AABB hit distances and ignores crates/inactive boxes", () => {
  const colliders = [
    { minX: -2, maxX: 2, minY: 0, maxY: 4, minZ: 4, maxZ: 6, kind: "wall" },
    { minX: -1, maxX: 1, minY: 0, maxY: 1, minZ: 1.5, maxZ: 2.5, kind: "crate" },
    { minX: -2, maxX: 2, minY: 0, maxY: 4, minZ: 2, maxZ: 3, kind: "wall", active: false },
  ];
  const hit = raycastCameraColliders({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: 1 }, 10, colliders);
  assert.ok(hit !== null && Math.abs(hit - 4) < 1e-5, `expected wall hit at 4, got ${hit}`);

  const miss = raycastCameraColliders({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 10, colliders);
  assert.equal(miss, null);
});

test("mergeStaticMeshesByMaterial collapses shared-material meshes while skipping dynamic subtrees", () => {
  const root = new THREE.Group();
  const sharedMat = new THREE.MeshStandardMaterial({ color: "#ffffff" });
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), sharedMat);
    m.position.set(i * 2, 0, 0);
    root.add(m);
  }
  const dynamicMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), sharedMat);
  dynamicMesh.position.set(0, 5, 0);
  root.add(dynamicMesh);

  const merged = mergeStaticMeshesByMaterial(root, [dynamicMesh]);
  assert.equal(merged, 6);
  let meshCount = 0;
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshCount++;
  });
  assert.equal(meshCount, 2, "6 static meshes should merge into 1 + 1 skipped dynamic mesh = 2");
  disposeObject3D(root);
});

test("isTunnelSegmentVisible culls far ribs and obstacles outside active camera window", () => {
  assert.equal(isTunnelSegmentVisible(10, 100), false, "far behind player should be culled");
  assert.equal(isTunnelSegmentVisible(90, 100), true, "recently passed segment stays visible");
  assert.equal(isTunnelSegmentVisible(180, 100), true, "upcoming obstacle within 112m stays visible");
  assert.equal(isTunnelSegmentVisible(260, 100), false, "far ahead segment beyond 112m should be culled");
});

test("disposeObject3D safely disposes geometries and materials without throwing", () => {
  const g = new THREE.Group();
  const m1 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  const m2 = new THREE.Mesh(new THREE.SphereGeometry(0.5), [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()]);
  g.add(m1, m2);
  assert.doesNotThrow(() => disposeObject3D(g));
});

test("resolveFrameIntervalMs prevents 90Hz/120Hz runaway on both 30 and 60 FPS caps", () => {
  assert.equal(resolveFrameIntervalMs(30, false), 28);
  assert.ok(resolveFrameIntervalMs(60, false) >= 15 && resolveFrameIntervalMs(60, false) < 16.5);
  assert.equal(resolveFrameIntervalMs(30, true), 0);
  assert.equal(resolveFrameIntervalMs(60, true), 0);
});

test("FramePacer sustains 60 FPS on jittery 60Hz panels and paces 90Hz/120Hz panels cleanly", () => {
  // 1) Jittery 60Hz Android rAF timestamps (e.g. 20ms followed by 13ms): NEVER drops to 30 FPS!
  const p60 = new FramePacer();
  const jittery60Hz = [0, 20.1, 33.0, 50.2, 66.7, 85.4, 99.8, 116.7];
  let rendered60 = 0;
  for (const t of jittery60Hz) {
    if (p60.shouldRender(t, 60, false).render) rendered60++;
  }
  assert.equal(rendered60, jittery60Hz.length, "60Hz display with vsync jitter must never skip frames under 60 FPS cap");

  // 2) 120Hz display (8.333ms ticks) with 60 FPS cap renders ~60 frames across 1 second
  const p120 = new FramePacer();
  let rendered120 = 0;
  for (let i = 0; i < 120; i++) {
    if (p120.shouldRender(i * (1000 / 120), 60, false).render) rendered120++;
  }
  assert.ok(rendered120 >= 58 && rendered120 <= 62, `expected ~60 FPS on 120Hz panel, got ${rendered120}`);

  // 3) 90Hz display (11.111ms ticks) with 60 FPS cap renders ~60 frames across 1 second
  const p90 = new FramePacer();
  let rendered90 = 0;
  for (let i = 0; i < 90; i++) {
    if (p90.shouldRender(i * (1000 / 90), 60, false).render) rendered90++;
  }
  assert.ok(rendered90 >= 58 && rendered90 <= 62, `expected ~60 FPS on 90Hz panel, got ${rendered90}`);

  // 4) 60Hz display with 30 FPS battery-saver cap renders ~30 frames across 1 second
  const p30 = new FramePacer();
  let rendered30 = 0;
  for (let i = 0; i < 60; i++) {
    if (p30.shouldRender(i * (1000 / 60), 30, false).render) rendered30++;
  }
  assert.ok(rendered30 >= 29 && rendered30 <= 31, `expected ~30 FPS on 60Hz in saver mode, got ${rendered30}`);

  // 5) Software WebGL always renders immediately on callback
  const pSw = new FramePacer();
  assert.equal(pSw.shouldRender(10, 60, true).render, true);
  assert.equal(pSw.shouldRender(15, 60, true).render, true);
});

test("ThermalResolutionGovernor steps down under sustained lag, clamps at 0.65 floor, and recovers with headroom", () => {
  const gov = new ThermalResolutionGovernor({ targetFps: 30 });
  assert.equal(gov.getScale(), 1.0);

  // Single spike or tab-resume (>250ms) must not trigger premature downscale
  assert.equal(gov.sampleFrame(320), null);
  assert.equal(gov.sampleFrame(55), null);
  assert.equal(gov.getScale(), 1.0);

  // Sustained slow frames (~52ms vs 33.3ms budget) for >2.0s should step down (~0.88)
  let stepped: number | null = null;
  for (let i = 0; i < 80; i++) {
    const r = gov.sampleFrame(52);
    if (r !== null) {
      stepped = r;
      break;
    }
  }
  assert.ok(stepped !== null && stepped < 1.0 && stepped >= 0.85, `expected first step-down ~0.88, got ${stepped}`);

  // Extended heavy lag clamps cleanly at thermal-safe floor (0.65)
  for (let i = 0; i < 360; i++) gov.sampleFrame(65);
  assert.equal(gov.getScale(), 0.65);

  // Sustained fast cool frames (< 25ms) for >6s gently recover resolution
  let recovered: number | null = null;
  for (let i = 0; i < 400; i++) {
    const r = gov.sampleFrame(20);
    if (r !== null) {
      recovered = r;
      break;
    }
  }
  assert.ok(recovered !== null && recovered > 0.65, `expected recovery above 0.65, got ${recovered}`);
});

test("dynamic resolution returns to full sharpness at the actual 30 and 60 FPS caps", () => {
  for (const targetFps of [30, 60] as const) {
    const gov = new ThermalResolutionGovernor({ targetFps, minScale: 0.8 });
    for (let i = 0; i < 200; i++) gov.sampleFrame(65);
    assert.equal(gov.getScale(), 0.8);
    for (let i = 0; i < 25 * targetFps; i++) gov.sampleFrame(1000 / targetFps);
    assert.equal(gov.getScale(), 1);
  }
});

test("SpriteAtlasAllocator packs poses into valid WebGL UV rects, hits cache with 0 redraws, and recycles LRU slots", () => {
  const atlas = new SpriteAtlasAllocator(5, 3);
  assert.equal(atlas.capacity, 15);

  const first = atlas.acquire("walk_0");
  assert.equal(first.hit, false);
  assert.equal(first.rect.slot, 0);
  assert.equal(first.rect.col, 0);
  assert.equal(first.rect.row, 0);
  assert.ok(Math.abs(first.rect.u - 0) < 1e-6);
  assert.ok(Math.abs(first.rect.v - 2 / 3) < 1e-6, "top canvas row maps to upper WebGL V band");
  assert.ok(Math.abs(first.rect.w - 0.2) < 1e-6);
  assert.ok(Math.abs(first.rect.h - 1 / 3) < 1e-6);

  // Re-acquiring returns instant hit with identical slot
  const hit = atlas.acquire("walk_0");
  assert.equal(hit.hit, true);
  assert.equal(hit.rect.slot, 0);

  // Fill remaining 14 slots
  for (let i = 1; i < 15; i++) {
    const r = atlas.acquire(`walk_${i}`);
    assert.equal(r.hit, false);
  }
  assert.equal(atlas.size, 15);

  // Touch walk_0 so walk_1 becomes least-recently-used, then overflow -> should recycle walk_1's slot (1)
  assert.equal(atlas.acquire("walk_0").hit, true);
  const evicted = atlas.acquire("jump_0");
  assert.equal(evicted.hit, false);
  assert.equal(evicted.rect.slot, 1, "LRU eviction should recycle oldest unused slot (walk_1)");
  assert.equal(atlas.size, 15, "capacity remains strictly bounded");
  assert.equal(atlas.acquire("walk_0").hit, true, "recently used walk_0 stays cached");

  atlas.clear();
  assert.equal(atlas.size, 0);
});

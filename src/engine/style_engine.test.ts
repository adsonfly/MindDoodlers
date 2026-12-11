import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  STYLE_PRESETS,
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

test("resolveGraphicsProfile enforces thermal-safe low, direct-pass medium, and bounded high tiers", () => {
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
  assert.ok(mobileLow.actorMaxCache >= 16 && mobileLow.actorMaxCache <= 28, "pooled low cache prevents pose thrashing while staying VRAM-compact");
  assert.equal(mobileLow.actorLightBuckets, 1, "low tier uses GLSL cardShade lighting instead of 4x 2D canvas buckets");
  assert.equal(mobileLow.actorMipmaps, false);
  assert.equal(mobileLow.lowPolyGeometry, true, "mobile low tier skips beveled RoundedBoxGeometry");
  assert.equal(mobileLow.textureScale, 0.5, "mobile low tier halves procedural texture resolution (4x less bandwidth)");
  assert.ok(mobileLow.pixelRatio <= 0.85, `expected mobile DPR cap <= 0.85, got ${mobileLow.pixelRatio}`);
  assert.ok(mobileLow.actorCanvasScale <= 0.45, "mobile actor scale should be <= 0.45 (~5x less VRAM)");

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
  assert.ok(desktopHigh.actorMaxCache <= 40, "desktop cache should stay bounded <= 40");
});

test("graphics quality storage defaults phones to low and desktop/preview to medium, and persists overrides", () => {
  const map = new Map<string, string>();
  const store: StorageLike = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
  assert.equal(loadGraphicsQuality(true, store), "low");
  assert.equal(loadGraphicsQuality(false, store), "medium");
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

test("ThermalResolutionGovernor steps down under sustained thermal lag, clamps at floor, and recovers with headroom", () => {
  const gov = new ThermalResolutionGovernor({ targetFps: 30, minScale: 0.65, maxScale: 1.0 });
  assert.equal(gov.getScale(), 1.0);

  // Single spike or tab-resume (>250ms) must not trigger premature downscale
  assert.equal(gov.sampleFrame(320), null);
  assert.equal(gov.sampleFrame(55), null);
  assert.equal(gov.getScale(), 1.0);

  // Sustained slow frames (~52ms vs 33.3ms budget) for >2.2s should step down smoothly
  let stepped: number | null = null;
  for (let i = 0; i < 80; i++) {
    const r = gov.sampleFrame(52);
    if (r !== null) {
      stepped = r;
      break;
    }
  }
  assert.ok(stepped !== null && stepped < 1.0 && stepped >= 0.85, `expected first step-down ~0.88, got ${stepped}`);

  // Extended heavy lag clamps cleanly at minScale (0.65)
  for (let i = 0; i < 300; i++) gov.sampleFrame(65);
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

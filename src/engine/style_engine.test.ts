import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {
  STYLE_PRESETS,
  blendStylePresets,
  computeSunDir2D,
  sampleBlinkLid,
  selectQualityTier,
} from "./style_core";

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

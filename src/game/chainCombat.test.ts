import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_CHAIN_ORBS,
  advanceComboStep,
  checkBladeClash,
  countReadyChainOrbs,
  createComboState,
  isPerfectDodgeWindow,
  registerComboHit,
  resetComboStreak,
  spawnChainOrbCluster,
  stepChainOrbs,
  tickComboState,
  triggerChainDetonation,
  type ChainOrb,
} from "./chainCombat";

describe("chainCombat — 3-hit combo & Perfect Dodge counter", () => {
  it("cycles 1 -> 2 -> 3 -> 1 with escalating damage multipliers", () => {
    const c = createComboState();
    const s1 = advanceComboStep(c);
    assert.equal(s1.swingStep, 1);
    assert.equal(s1.isFinisher, false);
    assert.equal(s1.dmgMult, 1.0);

    const s2 = advanceComboStep(c);
    assert.equal(s2.swingStep, 2);
    assert.equal(s2.isFinisher, false);
    assert.equal(s2.dmgMult, 1.25);

    const s3 = advanceComboStep(c);
    assert.equal(s3.swingStep, 3);
    assert.equal(s3.isFinisher, true);
    assert.equal(s3.dmgMult, 1.6);

    const s4 = advanceComboStep(c);
    assert.equal(s4.swingStep, 1);
  });

  it("resets combo step after window expires and clears streak on damage", () => {
    const c = createComboState();
    advanceComboStep(c);
    registerComboHit(c);
    registerComboHit(c);
    assert.equal(c.step, 2);
    assert.equal(c.streak, 2);

    tickComboState(c, 2.0);
    assert.equal(c.step, 1);
    assert.equal(c.windowSec, 0);

    resetComboStreak(c);
    assert.equal(c.streak, 0);
  });

  it("consumes Perfect Dodge counter window to unleash a 1.85x finisher", () => {
    const c = createComboState();
    c.counterWindowSec = 1.5;
    const res = advanceComboStep(c);
    assert.equal(res.isCounter, true);
    assert.equal(res.isFinisher, true);
    assert.equal(res.swingStep, 3);
    assert.equal(res.dmgMult, 1.85);
    assert.equal(c.counterWindowSec, 0);
    assert.equal(c.step, 1);
  });
});

describe("chainCombat — Blade Clash & Perfect Dodge detection", () => {
  it("triggers Blade Clash only during active lunge/spin in melee range", () => {
    assert.equal(checkBladeClash("lunge", 2.5), true);
    assert.equal(checkBladeClash("spin", 3.4), true);
    assert.equal(checkBladeClash("lunge", 4.5), false);
    assert.equal(checkBladeClash("circle", 2.0), false);
  });

  it("detects Perfect Dodge windups within danger range", () => {
    assert.equal(isPerfectDodgeWindow("windup_slam", 5.0, 6.2), true);
    assert.equal(isPerfectDodgeWindow("sweep", 7.0, 9.2), true);
    assert.equal(isPerfectDodgeWindow("idle", 2.0, 9.2), false);
    assert.equal(isPerfectDodgeWindow("windup_lunge", 8.0, 4.6), false);
  });
});

describe("chainCombat — Candy-Crush BFS domino chain detonation", () => {
  it("clamps spawned orbs inside arena and respects MAX_CHAIN_ORBS cap", () => {
    const orbs: ChainOrb[] = [];
    spawnChainOrbCluster(orbs, "shard", 11.0, 0, 4, 5, 11.2, 0, 0);
    for (const o of orbs) {
      assert.ok(Math.hypot(o.x, o.z) <= 11.2 - 0.89);
    }

    spawnChainOrbCluster(orbs, "gear", 0, 0, 12, 6, 12.0, 0, 0.5);
    assert.equal(orbs.length, MAX_CHAIN_ORBS);
  });

  it("propagates a staggered BFS domino cascade across linked orbs", () => {
    const orbs: ChainOrb[] = [
      { id: 1, kind: "shard", x: 0, y: 0.92, z: 0, vx: 0, vy: 0, vz: 0, age: 0, maxAge: 14, state: "idle", popDelay: 0, chainIndex: 0, damage: 5 },
      { id: 2, kind: "shard", x: 4.5, y: 0.92, z: 0, vx: 0, vy: 0, vz: 0, age: 0, maxAge: 14, state: "idle", popDelay: 0, chainIndex: 0, damage: 5 },
      { id: 3, kind: "shard", x: 9.0, y: 0.92, z: 0, vx: 0, vy: 0, vz: 0, age: 0, maxAge: 14, state: "idle", popDelay: 0, chainIndex: 0, damage: 5 },
      { id: 4, kind: "shard", x: 30.0, y: 0.92, z: 0, vx: 0, vy: 0, vz: 0, age: 0, maxAge: 14, state: "idle", popDelay: 0, chainIndex: 0, damage: 5 },
    ];

    assert.equal(countReadyChainOrbs(orbs, 0, 0, 5.2), 2);

    const det = triggerChainDetonation(orbs, 0, 0, 2.0, 5.2, 0.1);
    assert.equal(det.triggeredCount, 3);
    assert.equal(det.totalPotentialDamage, 15);
    assert.equal(orbs[3].state, "idle"); // distant orb stays untouched

    const pop0 = stepChainOrbs(orbs, 0.05, 40, 0);
    assert.deepEqual(pop0.map((p) => p.id), [1]);
    assert.equal(pop0[0].chainIndex, 0);

    const pop1 = stepChainOrbs(orbs, 0.1, 40, 0);
    assert.deepEqual(pop1.map((p) => p.id), [2]);
    assert.equal(pop1[0].chainIndex, 1);

    const pop2 = stepChainOrbs(orbs, 0.1, 40, 0);
    assert.deepEqual(pop2.map((p) => p.id), [3]);
    assert.equal(pop2[0].chainIndex, 2);

    assert.equal(orbs.length, 1);
    assert.equal(orbs[0].id, 4);
  });
});

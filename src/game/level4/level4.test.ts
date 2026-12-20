import assert from "node:assert/strict";
import test from "node:test";
import {
  ARCHITECT_MAX_HP,
  RIFT_BEACONS,
  createArchitectBossState,
  getSmashWaveBlueprint,
  isRiftGateUnlocked,
  loadLevel4Save,
  resolveArchitectPhase,
  saveLevel4Save,
  spawnMirrorClone,
  staggerArchitectBoss,
  stepArchitectBoss,
  stepMirrorClones,
  strikeArchitectBoss,
  type SimpleStorage,
} from "./level4Logic";

function makeMemStorage(): SimpleStorage {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

test("isRiftGateUnlocked requires all 3 Rift Beacons", () => {
  const s = new Set<string>();
  assert.equal(isRiftGateUnlocked(s), false);
  s.add(RIFT_BEACONS[0].id);
  s.add(RIFT_BEACONS[1].id);
  assert.equal(isRiftGateUnlocked(s), false);
  s.add(RIFT_BEACONS[2].id);
  assert.equal(isRiftGateUnlocked(s), true);
});

test("getSmashWaveBlueprint escalates across waves 1..3 with two-color prisms", () => {
  const w1 = getSmashWaveBlueprint(1);
  const w2 = getSmashWaveBlueprint(2);
  const w3 = getSmashWaveBlueprint(3);
  assert.ok(w1.crystals.length >= 6);
  assert.equal(w1.clones.length, 0);
  assert.ok(w2.crystals.some((c) => c.kind === "gear") && w2.crystals.some((c) => c.kind === "shard"));
  assert.equal(w2.clones.length, 1);
  assert.ok(w3.crystals.length > w2.crystals.length);
  assert.equal(w3.clones.length, 2);
});

test("stepMirrorClones telegraphs lunge and respects player dodge", () => {
  const clone = spawnMirrorClone(0, -2.5, 2);
  clone.action = "windup_lunge";
  clone.timer = 0.05;
  const ev1 = stepMirrorClones([clone], 0, 0, true, 0.1, 11);
  assert.equal(clone.action, "lunge");
  assert.equal(ev1.playerHit, false);

  const clone2 = spawnMirrorClone(0, -1.0, 2);
  clone2.action = "lunge";
  clone2.timer = 0.25;
  const ev2 = stepMirrorClones([clone2], 0, 0, false, 0.05, 11);
  assert.equal(ev2.playerHit, true);
});

test("stepArchitectBoss transitions cleanly across 3 phases and staggers on pillar bonk", () => {
  const boss = createArchitectBossState();
  assert.equal(resolveArchitectPhase(ARCHITECT_MAX_HP), 1);
  assert.equal(resolveArchitectPhase(Math.round(ARCHITECT_MAX_HP * 0.6)), 2);
  assert.equal(resolveArchitectPhase(Math.round(ARCHITECT_MAX_HP * 0.25)), 3);

  // Trigger Phase 2 transition
  boss.hp = Math.round(ARCHITECT_MAX_HP * 0.6);
  const evPhase2 = stepArchitectBoss(boss, 0.05, 0, 0, 6, false, 13);
  assert.equal(evPhase2.phaseChangedTo, 2);
  assert.equal(boss.shieldActive, true);
  assert.equal(evPhase2.summonWave, true);

  // Charge into a solid pillar bonks & staggers
  boss.action = "charge";
  boss.actionTimer = 0.8;
  boss.yaw = Math.PI / 2; // +X
  boss.x = 5.0;
  boss.z = -5.8;
  const pillar = [{ id: "p", minX: 6.8, maxX: 8.5, minY: 0, maxY: 7, minZ: -6.7, maxZ: -4.9, kind: "wall" as const, active: true }];
  const evBonk = stepArchitectBoss(boss, 0.12, 0, 0, 6, false, 13, pillar);
  assert.equal(evBonk.pillarBonk, true);
  assert.equal(boss.action, "staggered");
  assert.equal(boss.shieldActive, false);
});

test("stepArchitectBoss shockwave ring hits grounded player and is jumped over", () => {
  const boss = createArchitectBossState();
  boss.x = 0;
  boss.z = 0;
  boss.shockwaveRadius = 4.9;
  boss.shockwaveHitPlayer = false;

  const evJump = stepArchitectBoss(boss, 0.02, 0, 1.2, 5.1, false, 13);
  assert.equal(evJump.playerDamaged, false);

  boss.shockwaveRadius = 4.9;
  boss.shockwaveHitPlayer = false;
  const evGround = stepArchitectBoss(boss, 0.02, 0, 0.0, 5.1, false, 13);
  assert.equal(evGround.playerDamaged, true);
});

test("strikeArchitectBoss applies shield reduction vs staggered critical multiplier", () => {
  const boss = createArchitectBossState();
  boss.x = 0;
  boss.z = 0;
  boss.shieldActive = true;
  const shielded = strikeArchitectBoss(boss, 0, 2.5, 14);
  staggerArchitectBoss(boss, 3.0);
  const staggered = strikeArchitectBoss(boss, 0, 2.5, 14);
  assert.ok(staggered.dealt > shielded.dealt * 3);
  assert.equal(staggered.weakPoint, true);
});

test("saveLevel4Save and loadLevel4Save roundtrip cleanly", () => {
  const store = makeMemStorage();
  saveLevel4Save({ checkpoint: "CP3", bestTimeSec: 118, sagaCompleted: true }, store);
  const loaded = loadLevel4Save(store);
  assert.equal(loaded.checkpoint, "CP3");
  assert.equal(loaded.bestTimeSec, 118);
  assert.equal(loaded.sagaCompleted, true);
});

import assert from "node:assert/strict";
import test from "node:test";
import { GIANT_COLLISION_RADIUS, HERO_COLLISION_RADIUS } from "../level2/combatLogic";
import { separateSolidActors } from "../physics";
import {
  loadPlayerProgress,
  restartSameLevelWithoutAd,
  setPersistedCurrentLevel,
  type StorageLike,
} from "../progressStorage";
import {
  ASCENT_PENDULUMS,
  COURTYARD_RELAYS,
  GIANT_BOSS_MAX_HP,
  GIANT_CENTER_Z,
  checkPendulumHitPlayer,
  computePendulumBobPosition,
  createGiantBossState,
  getAscentTierForY,
  isGravityBridgeRestored,
  loadLevel3Save,
  resolveGiantBossPhase,
  saveLevel3Save,
  staggerGiantBoss,
  stepGiantBoss,
  strikeGiantBoss,
} from "./level3Logic";

function makeMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test("Courtyard Gravity Bridge requires both West and East Pendulum Relays", () => {
  const active = new Set<string>();
  assert.equal(isGravityBridgeRestored(active), false);

  active.add(COURTYARD_RELAYS[0].id);
  assert.equal(isGravityBridgeRestored(active), false);

  active.add(COURTYARD_RELAYS[1].id);
  assert.equal(isGravityBridgeRestored(active), true);
});

test("Clockwork Ascent tier resolution & swinging pendulum collision math", () => {
  assert.equal(getAscentTierForY(0), 1);
  assert.equal(getAscentTierForY(6.9), 1);
  assert.equal(getAscentTierForY(7.0), 2);
  assert.equal(getAscentTierForY(14.9), 2);
  assert.equal(getAscentTierForY(15.0), 3);

  const p1 = ASCENT_PENDULUMS[0];
  const bob = computePendulumBobPosition(p1, 0.4);
  assert.equal(checkPendulumHitPlayer(p1, 0.4, bob.x, bob.y - 0.85, bob.z), true);
  assert.equal(checkPendulumHitPlayer(p1, 0.4, bob.x + 5.0, bob.y - 0.85, bob.z), false);
});

test("Sleeping Giant 3-phase transitions, orbital drone activation, and stagger 2.5x criticals", () => {
  const boss = createGiantBossState();
  assert.equal(boss.hp, GIANT_BOSS_MAX_HP);
  assert.equal(boss.phase, 1);
  assert.equal(boss.drones[0].active, false);
  assert.equal(boss.drones[1].active, false);

  assert.equal(resolveGiantBossPhase(180), 1);
  assert.equal(resolveGiantBossPhase(120), 2);
  assert.equal(resolveGiantBossPhase(60), 3);

  // Out-of-range strike misses cleanly
  const miss = strikeGiantBoss(boss, 0, GIANT_CENTER_Z + 12, 12);
  assert.equal(miss.dealt, 0);

  // Armored strike deals 0.75x (9 damage)
  const armored = strikeGiantBoss(boss, 0, GIANT_CENTER_Z + 5.0, 12);
  assert.equal(armored.dealt, 9);
  assert.equal(armored.weakPoint, false);

  // Gravity Anchor stagger opens Sapphire Heart Core for 2.5x critical (30 damage)
  assert.equal(staggerGiantBoss(boss, 4.5), true);
  assert.equal(boss.action, "staggered");
  const crit1 = strikeGiantBoss(boss, 0, GIANT_CENTER_Z + 5.0, 12);
  assert.equal(crit1.dealt, 30);
  assert.equal(crit1.weakPoint, true);

  // Drop HP into Phase 2 (<= 120) and verify Drone 0 activates
  boss.hp = 115;
  const ev2 = stepGiantBoss(boss, 0.1, 0, 0, GIANT_CENTER_Z + 9.0, false);
  assert.equal(ev2.phaseChangedTo, 2);
  assert.equal(boss.phase, 2);
  assert.equal(boss.drones[0].active, true);
  assert.equal(boss.drones[1].active, false);

  // Drop HP into Phase 3 (<= 60) and verify both Drones activate
  boss.hp = 55;
  const ev3 = stepGiantBoss(boss, 0.1, 0, 0, GIANT_CENTER_Z + 9.0, false);
  assert.equal(ev3.phaseChangedTo, 3);
  assert.equal(boss.phase, 3);
  assert.equal(boss.drones[0].active, true);
  assert.equal(boss.drones[1].active, true);

  // Final lethal strike defeats boss
  boss.hp = 20;
  const kill = strikeGiantBoss(boss, 0, GIANT_CENTER_Z + 5.0, 12);
  assert.equal(kill.defeated, true);
  assert.equal(boss.hp, 0);
  assert.equal(boss.action, "defeated");
});

test("Sleeping Giant Shockwave Ring damages grounded player and is safely avoided by jumping", () => {
  const boss = createGiantBossState();
  boss.action = "shockwave_ring";
  boss.actionTimer = 1.0;
  boss.shockwaveRadius = 7.6;
  boss.shockwaveHitPlayer = false;

  // Player jumping at y = 1.1 clears the shockwave ring safely
  const jumpedEv = stepGiantBoss(boss, 0.05, 0, 1.1, GIANT_CENTER_Z + 8.1, false);
  assert.equal(jumpedEv.playerDamaged, false);

  // Grounded player at y = 0.0 gets hit when ring reaches distance
  boss.shockwaveRadius = 7.6;
  boss.shockwaveHitPlayer = false;
  const hitEv = stepGiantBoss(boss, 0.05, 0, 0.0, GIANT_CENTER_Z + 8.1, false);
  assert.equal(hitEv.playerDamaged, true);
  assert.ok(hitEv.damageReason?.includes("Shockwave Ring"));
});

test("Level 3 save data and persistent player progress never demote unlocked Level 3", () => {
  const store = makeMemoryStorage();

  // Level 3 checkpoint & restoration save round-trip
  saveLevel3Save({ checkpoint: "CP3", bestTimeSec: 184, worldRestored: true }, store);
  const loadedSave = loadLevel3Save(store);
  assert.equal(loadedSave.checkpoint, "CP3");
  assert.equal(loadedSave.bestTimeSec, 184);
  assert.equal(loadedSave.worldRestored, true);

  // Unlock Level 3 via progressStorage and confirm monotonic lock
  const p3 = setPersistedCurrentLevel(3, { level2Completed: true }, store);
  assert.equal(p3.currentLevel, 3);
  assert.equal(p3.level2Completed, true);

  // Switching back to Level 2 or declining an AdMob revive in Level 3 never downgrades currentLevel
  const stay3 = setPersistedCurrentLevel(2, undefined, store);
  assert.equal(stay3.currentLevel, 3);

  const afterDecline = restartSameLevelWithoutAd(3, store);
  assert.equal(afterDecline.currentLevel, 3);
  assert.equal(afterDecline.level2Hearts, 3);
  assert.equal(loadPlayerProgress(store).currentLevel, 3);
});

test("Sleeping Giant plinth separates Hero cleanly and slam telegraph matches landing coordinates", () => {
  const player = { x: 0.4, z: GIANT_CENTER_Z + 1.2 };
  const giant = { x: 0, z: GIANT_CENTER_Z };
  const pushed = separateSolidActors(player, HERO_COLLISION_RADIUS, giant, GIANT_COLLISION_RADIUS, 1.0, 0.0);
  assert.equal(pushed, true);
  assert.equal(giant.x, 0);
  assert.equal(giant.z, GIANT_CENTER_Z);
  const dist = Math.hypot(player.x - giant.x, player.z - giant.z);
  assert.ok(
    Math.abs(dist - (HERO_COLLISION_RADIUS + GIANT_COLLISION_RADIUS)) < 1e-6,
    `Expected clean plinth clearance ${HERO_COLLISION_RADIUS + GIANT_COLLISION_RADIUS}, got ${dist}`,
  );

  // Verify slam windup/impact landing point sits at 6.2m forward along facingYaw
  const boss = createGiantBossState();
  boss.facingYaw = 0;
  const slamX = Math.sin(boss.facingYaw) * 6.2;
  const slamZ = GIANT_CENTER_Z + Math.cos(boss.facingYaw) * 6.2;
  boss.action = "slam";
  boss.actionTimer = 0.25;
  boss.didDamageThisAction = false;
  const ev = stepGiantBoss(boss, 0.05, slamX, 0, slamZ + 2.5, false);
  assert.equal(ev.playerDamaged, true);
});

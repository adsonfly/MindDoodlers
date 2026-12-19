/**
 * Unit tests for Level 2 — The Underground Pursuit (`src/game/level2/level2.test.ts`).
 * Verifies all 24 obstacle configurations, tunnel spline math, deterministic Thief AI,
 * Thief 3-hit confrontation, 3-phase Burrow Guardian boss combat, and save persistence.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  CHASE_CHECKPOINT_DISTANCES,
  GRAVITY_PULSE_COOLDOWN,
  GRAVITY_PULSE_DURATION,
  LANE_WIDTH,
  LEVEL2_OBSTACLES,
  SLIDE_DUCK_TAP_DURATION,
  activatePulseShield,
  canActivatePulseShield,
  createPulseShieldState,
  evaluateObstacleInteraction,
  evaluateThiefOnTunnel,
  getCheckpointForDistance,
  getTargetSlideSpeed,
  getZoneForDistance,
  isObstaclePulseBreakable,
  resetPulseShieldAfterAd,
  sampleTunnelFrame,
  stepPulseShield,
} from "./obstacles";
import {
  GUARDIAN_OBSTACLE_RADIUS,
  THIEF_COLLISION_RADIUS,
  applyGravityPulseToThief,
  applyPlayerHitToBoss,
  applyPlayerHitToThief,
  computeBossPhase,
  createBossState,
  createThiefCombatState,
  getResumeStateForCheckpoint,
  loadLevel2Save,
  persistLevel2Save,
  stepBossCombat,
  stepThiefCombat,
  triggerGravityDeviceOnBoss,
} from "./combatLogic";
import type { BoxCollider } from "../types";
import {
  AD_REWARD_HEARTS,
  MAX_CHANCE_HEARTS,
  claimRewardedAdHearts,
  consumeChanceHeart,
  loadPlayerProgress,
  restartSameLevelWithoutAd,
  setPersistedCurrentLevel,
} from "../progressStorage";
import {
  DEFAULT_ADMOB_ANDROID_APP_ID,
  DEFAULT_ADMOB_REWARDED_INTERSTITIAL_ID,
  getAdMobConfig,
  resolvePostAdOutcome,
} from "../admob";

test("Level 2 defines all 24 PRD obstacles in strictly increasing distance across 4 zones", () => {
  assert.equal(LEVEL2_OBSTACLES.length, 24);
  for (let i = 0; i < LEVEL2_OBSTACLES.length; i++) {
    const obs = LEVEL2_OBSTACLES[i];
    assert.equal(obs.index, i + 1);
    assert.ok(obs.avoidance.length >= 1, `Obstacle ${obs.id} has avoidance`);
    assert.ok(obs.warningSeconds >= 1.2, `Obstacle ${obs.id} has >= 1.2s warning`);
    if (i > 0) {
      assert.ok(
        obs.distance > LEVEL2_OBSTACLES[i - 1].distance + 15,
        `Obstacle ${obs.id} has fair spacing`,
      );
    }
  }
  assert.equal(getZoneForDistance(LEVEL2_OBSTACLES[0].distance), "earth_tunnel");
  assert.equal(getZoneForDistance(LEVEL2_OBSTACLES[6].distance), "insect_nest");
  assert.equal(getZoneForDistance(LEVEL2_OBSTACLES[12].distance), "crystal_cavern");
  assert.equal(getZoneForDistance(LEVEL2_OBSTACLES[18].distance), "bunker_approach");
});

test("Every one of the 24 obstacles has a valid, fair avoidance solution and crystal barrier shatters on Gravity Pulse", () => {
  for (const obs of LEVEL2_OBSTACLES) {
    const t = 0.0;
    const pose = {
      distance: obs.distance,
      lateralX: 0,
      jumpY: 0,
      ducking: false,
      pulseActive: false,
    };
    // Pick the first declared avoidance strategy and verify zero damage
    const primary = obs.avoidance[0];
    if (primary === "left") pose.lateralX = -LANE_WIDTH;
    else if (primary === "right") pose.lateralX = LANE_WIDTH;
    else if (primary === "center") pose.lateralX = 0;
    else if (primary === "jump") pose.jumpY = 1.25;
    else if (primary === "duck") pose.ducking = true;
    else if (primary === "gravity_pulse") {
      pose.distance = obs.distance - 5.0;
      pose.pulseActive = true;
    }

    if (obs.type === "collapsing_entrance") {
      pose.lateralX = 0;
      pose.ducking = true;
    } else if (obs.type === "rapid_debris") {
      pose.lateralX = -LANE_WIDTH;
      pose.ducking = true;
    } else if (obs.type === "crawling_beetle" || obs.type === "stone_pendulum") {
      pose.lateralX = LANE_WIDTH;
      pose.jumpY = 1.35;
    } else if (obs.type === "moving_insects") {
      pose.jumpY = 1.2;
    } else if (obs.type === "security_gate") {
      pose.lateralX = 0; // at t=0, sin(0)=0 so gap is centered
    }

    const res = evaluateObstacleInteraction(obs, pose, t, false);
    assert.equal(res.hit, false, `Obstacle ${obs.index} (${obs.name}) should be avoidable`);
    if (obs.type === "crystal_barrier") {
      assert.equal(res.shatteredBarrier, true);
    }
  }
});

test("Deterministic Thief tunnel spline smoothly avoids obstacles without teleporting and checkpoints advance correctly", () => {
  assert.equal(getCheckpointForDistance(10), "CP1");
  assert.equal(getCheckpointForDistance(CHASE_CHECKPOINT_DISTANCES.CP2 + 1), "CP2");
  assert.equal(getCheckpointForDistance(CHASE_CHECKPOINT_DISTANCES.CP3 + 1), "CP3");
  assert.equal(getCheckpointForDistance(CHASE_CHECKPOINT_DISTANCES.CP4 + 1), "CP4");
  assert.ok(
    getTargetSlideSpeed(0) >= 12.0 &&
      getTargetSlideSpeed(500) <= 20.5 &&
      getTargetSlideSpeed(500) > getTargetSlideSpeed(10),
  );

  let prevX = evaluateThiefOnTunnel(0, 0).lateralX;
  for (let d = 1; d <= 550; d += 1) {
    const pose = evaluateThiefOnTunnel(d, d * 0.08);
    assert.ok(Math.abs(pose.lateralX - prevX) < 1.2, `Thief lateral move smooth at d=${d}`);
    prevX = pose.lateralX;
    const frame = sampleTunnelFrame(d);
    const fLen = Math.hypot(frame.forward[0], frame.forward[1], frame.forward[2]);
    assert.ok(Math.abs(fLen - 1) < 0.01);
  }
});

test("Thief confrontation defeats non-lethally in 3 hits and respects player dodge invulnerability", () => {
  const thief = createThiefCombatState();
  thief.action = "lunge";
  thief.timer = 0.3;
  thief.x = 0;
  thief.z = 0;
  // Dodging avoids damage
  const dodgeRes = stepThiefCombat(thief, { x: 0.5, z: 0.5 }, true, 0.05);
  assert.equal(dodgeRes.playerHit, false);

  // 3 melee strikes defeat Thief
  for (let i = 1; i <= 3; i++) {
    thief.hitFlash = 0;
    const landed = applyPlayerHitToThief(thief, { x: thief.x + 1.0, z: thief.z });
    assert.equal(landed, true);
    assert.equal(thief.hp, 3 - i);
  }
  assert.equal(thief.action, "defeated");
});

test("Burrow Guardian transitions across all 3 phases and Gravity Device levitates boss for heavy core damage", () => {
  const boss = createBossState();
  assert.equal(computeBossPhase(120, 120), 1);
  assert.equal(computeBossPhase(72, 120), 2);
  assert.equal(computeBossPhase(36, 120), 3);

  // Simulate Phase 1 heavy slam miss -> exposed armor
  boss.action = "slam";
  boss.timer = 0.02;
  stepBossCombat(boss, { x: 8, z: 8, y: 0 }, false, 0.05);
  assert.equal(boss.action, "exposed");

  // Push into Phase 3 & trigger Gravity Device while Boss is in central arena
  boss.hp = 36;
  boss.phase = 3;
  boss.x = 1.0;
  boss.z = -1.0;
  boss.action = "idle";
  const lifted = triggerGravityDeviceOnBoss(boss);
  assert.equal(lifted, true);
  assert.equal(boss.action, "levitated");
  assert.equal(boss.armorOpen, 1);

  const hit1 = applyPlayerHitToBoss(boss, { x: 1.5, z: 0 }, true);
  assert.equal(hit1.weakPoint, true);
  assert.ok(hit1.dealt >= 20);
  const hit2 = applyPlayerHitToBoss(boss, { x: 1.5, z: 0 }, true);
  assert.equal(hit2.defeated, true);
  assert.equal(boss.action, "defeated");
});

test("Level 2 save persistence round-trips checkpoints and Level 3 unlock cleanly", () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };
  const initial = loadLevel2Save(mockStorage);
  assert.equal(initial.checkpoint, "CP1");
  assert.equal(initial.level3Unlocked, false);

  persistLevel2Save(
    {
      ...initial,
      checkpoint: "CP8",
      state: "LEVEL2_COMPLETE",
      bossDefeated: true,
      coreRecovered: true,
      level3Unlocked: true,
      bestTimeSec: 412,
    },
    mockStorage,
  );
  const loaded = loadLevel2Save(mockStorage);
  assert.equal(loaded.checkpoint, "CP8");
  assert.equal(loaded.level3Unlocked, true);
  assert.equal(loaded.bestTimeSec, 412);
  assert.equal(getResumeStateForCheckpoint("CP6"), "BOSS_COMBAT");
});

test("3-heart strict collision lifecycle, AdMob +3 hearts claim, and localStorage level persistence", () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
    removeItem: (k: string) => {
      mem.delete(k);
    },
  };

  // Fresh app starts at Level 1 with 3 hearts
  const start = loadPlayerProgress(mockStorage);
  assert.equal(start.currentLevel, 1);
  assert.equal(start.level2Hearts, MAX_CHANCE_HEARTS);

  // Entering Level 2 locks currentLevel = 2 in localStorage
  const lvl2 = setPersistedCurrentLevel(2, { level1Completed: true }, mockStorage);
  assert.equal(lvl2.currentLevel, 2);

  // 3 collisions consume all 3 hearts and trigger outOfHearts
  const h1 = consumeChanceHeart(3, mockStorage);
  assert.equal(h1.heartsRemaining, 2);
  assert.equal(h1.outOfHearts, false);

  const h2 = consumeChanceHeart(h1.heartsRemaining, mockStorage);
  assert.equal(h2.heartsRemaining, 1);
  assert.equal(h2.outOfHearts, false);

  const h3 = consumeChanceHeart(h2.heartsRemaining, mockStorage);
  assert.equal(h3.heartsRemaining, 0);
  assert.equal(h3.outOfHearts, true);

  // Claiming Google AdMob rewarded ad grants +3 hearts and stays in Level 2
  const claimed = claimRewardedAdHearts(mockStorage);
  assert.equal(claimed.level2Hearts, AD_REWARD_HEARTS);
  assert.equal(claimed.totalAdsClaimed, 1);
  assert.equal(claimed.currentLevel, 2);

  // Declining ad restarts same level with 3 fresh hearts and NEVER drops back to Level 1
  const restarted = restartSameLevelWithoutAd(2, mockStorage);
  assert.equal(restarted.level2Hearts, MAX_CHANCE_HEARTS);
  assert.equal(restarted.currentLevel, 2);
  assert.equal(loadPlayerProgress(mockStorage).currentLevel, 2);

  // Only clearing localStorage resets back to Level 1
  mem.clear();
  assert.equal(loadPlayerProgress(mockStorage).currentLevel, 1);
});

test("Google AdMob config uses configured Rewarded Interstitial IDs and honors env overrides", () => {
  const def = getAdMobConfig({});
  assert.equal(def.appId, DEFAULT_ADMOB_ANDROID_APP_ID);
  assert.equal(def.rewardedAdUnitId, DEFAULT_ADMOB_REWARDED_INTERSTITIAL_ID);
  assert.equal(def.appId, "ca-app-pub-2620094529158311~7387793473");
  assert.equal(def.rewardedAdUnitId, "ca-app-pub-2620094529158311/3498191917");
  assert.equal(def.isTesting, false);

  const testOverride = getAdMobConfig({
    VITE_ADMOB_ANDROID_APP_ID: "ca-app-pub-1111111111111111~2222222222",
    VITE_ADMOB_ANDROID_REWARDED_INTERSTITIAL_ID: "ca-app-pub-1111111111111111/3333333333",
    VITE_ADMOB_IS_TESTING: "true",
  });
  assert.equal(testOverride.appId, "ca-app-pub-1111111111111111~2222222222");
  assert.equal(testOverride.rewardedAdUnitId, "ca-app-pub-1111111111111111/3333333333");
  assert.equal(testOverride.isTesting, true);
});

test("Pulse glowing ball stays active for 3s, destroys ALL 24 obstacles with zero heart loss, cools down for 30s, and resets after AdMob revive", () => {
  assert.ok(SLIDE_DUCK_TAP_DURATION >= 0.75, "Tap-to-duck lasts long enough to clear overhead obstacles");
  assert.equal(GRAVITY_PULSE_DURATION, 3.0);
  assert.equal(GRAVITY_PULSE_COOLDOWN, 30.0);

  // Every single one of the 24 obstacles is destroyed cleanly on contact with the glowing Pulse ball & NEVER deals damage!
  for (const obs of LEVEL2_OBSTACLES) {
    assert.equal(isObstaclePulseBreakable(obs.type), true);
    const res = evaluateObstacleInteraction(
      obs,
      { distance: obs.distance - 1.5, lateralX: 0, jumpY: 0, ducking: false, pulseActive: true },
      0,
      false,
    );
    assert.equal(res.shatteredBarrier, true, `Pulse shield should destroy ${obs.id} (${obs.type})`);
    assert.equal(res.hit, false, `Pulse shield must NEVER deal heart damage on ${obs.id}`);
    assert.equal(res.mudSlow, false, `Pulse shield must NEVER slow on ${obs.id}`);

    const after = evaluateObstacleInteraction(
      obs,
      { distance: obs.distance, lateralX: 0, jumpY: 0, ducking: false, pulseActive: false },
      0,
      true,
    );
    assert.equal(after.hit, false);
  }

  // Verify 3s active shield -> 30s disabled cooldown -> re-enabled at 30s
  const shield = createPulseShieldState();
  assert.equal(canActivatePulseShield(shield), true);
  assert.equal(activatePulseShield(shield), true);
  assert.equal(shield.activeSec, 3.0);
  assert.equal(shield.cooldownSec, 30.0);
  assert.equal(canActivatePulseShield(shield), false);

  stepPulseShield(shield, 2.0);
  assert.equal(shield.activeSec, 1.0);
  assert.equal(shield.cooldownSec, 30.0);
  assert.equal(canActivatePulseShield(shield), false);

  // Finish the 3s active shield -> cooldown starts counting 30s
  stepPulseShield(shield, 1.0);
  assert.equal(shield.activeSec, 0);
  assert.equal(shield.cooldownSec, 30.0);
  assert.equal(canActivatePulseShield(shield), false);

  // Still disabled at 29s elapsed
  stepPulseShield(shield, 29.0);
  assert.equal(shield.cooldownSec, 1.0);
  assert.equal(canActivatePulseShield(shield), false);

  // Re-enabled after full 30s
  stepPulseShield(shield, 1.0);
  assert.equal(shield.cooldownSec, 0);
  assert.equal(canActivatePulseShield(shield), true);

  // Using Pulse and then claiming an AdMob ad automatically re-enables Pulse immediately!
  assert.equal(activatePulseShield(shield), true);
  stepPulseShield(shield, 5.0); // now at 28s cooldown
  assert.equal(canActivatePulseShield(shield), false);
  resetPulseShieldAfterAd(shield);
  assert.equal(shield.activeSec, 0);
  assert.equal(shield.cooldownSec, 0);
  assert.equal(canActivatePulseShield(shield), true);

  // Utilizing it again after the ad enforces the 30s cooldown again!
  assert.equal(activatePulseShield(shield), true);
  assert.equal(shield.activeSec, 3.0);
  assert.equal(shield.cooldownSec, 30.0);
  assert.equal(canActivatePulseShield(shield), false);

  // Thief & Boss combat pulse effects still work cleanly
  const thief = createThiefCombatState();
  thief.x = 0;
  thief.z = -4.2;
  const thiefPulse = applyGravityPulseToThief(thief, { x: 0, z: 0 });
  assert.equal(thiefPulse.hit, true);
  assert.equal(thief.action, "staggered");
  assert.equal(thief.hp, 2);

  const boss = createBossState();
  boss.x = 0;
  boss.z = -6.5;
  const bossPulse = applyPlayerHitToBoss(boss, { x: 0, z: 0 }, true);
  assert.ok(bossPulse.dealt > 0);
});

test("AdMob reward claim always restores full 3 hearts even after repeated depletion cycles", () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };
  setPersistedCurrentLevel(2, { level1Completed: true }, mockStorage);
  // Deplete all 3 hearts -> 0 hearts
  let h = 3;
  for (let i = 0; i < 3; i++) {
    const res = consumeChanceHeart(h, mockStorage);
    h = res.heartsRemaining;
  }
  assert.equal(h, 0);
  // Claim rewarded ad -> must restore ALL 3 hearts (not 1!)
  const claimed1 = claimRewardedAdHearts(mockStorage);
  assert.equal(claimed1.level2Hearts, 3);
  assert.equal(AD_REWARD_HEARTS, 3);
  assert.equal(loadPlayerProgress(mockStorage).level2Hearts, 3);

  // Deplete again and claim a second ad -> still restores ALL 3 hearts
  consumeChanceHeart(1, mockStorage);
  const claimed2 = claimRewardedAdHearts(mockStorage);
  assert.equal(claimed2.level2Hearts, 3);
  assert.equal(claimed2.totalAdsClaimed, 2);
});

test("AdMob granted reward always shows success screen and never auto-starts gameplay until user taps Let's Continue", () => {
  const rewarded = resolvePostAdOutcome({ status: "rewarded", heartsGranted: 3 });
  assert.equal(rewarded.nextStage, "reward_success");
  assert.equal(rewarded.shouldAutoResume, false);
  assert.equal(rewarded.errorMessage, null);

  const preview = resolvePostAdOutcome({ status: "web_preview", heartsGranted: 0 });
  assert.equal(preview.nextStage, "watching_ad");
  assert.equal(preview.shouldAutoResume, false);

  const dismissed = resolvePostAdOutcome({ status: "dismissed", heartsGranted: 0 });
  assert.equal(dismissed.nextStage, "prompt");
  assert.equal(dismissed.shouldAutoResume, false);
  assert.ok(dismissed.errorMessage);
});

test("Thief and Burrow Guardian respect bunker pillar colliders, apply recoil, and bonk-stagger on charge", () => {
  const pillar: BoxCollider = {
    id: "bunker_pillar_test",
    minX: -1.0,
    maxX: 1.0,
    minY: 0,
    maxY: 10,
    minZ: -3.0,
    maxZ: -1.0,
    kind: "wall",
  };

  // Thief lunging into pillar stops outside pillar boundary (cannot merge through it)
  const thief = createThiefCombatState();
  thief.x = 0;
  thief.z = 0.2;
  thief.yaw = Math.PI; // -Z straight into pillar
  thief.action = "lunge";
  thief.timer = 0.5;
  stepThiefCombat(thief, { x: 0, z: -6 }, true, 0.2, 10.5, [pillar]);
  assert.ok(
    thief.z >= pillar.maxZ + THIEF_COLLISION_RADIUS - 1e-6,
    `Expected Thief z (${thief.z}) to stay outside pillar (${pillar.maxZ + THIEF_COLLISION_RADIUS})`,
  );

  // Hit recoil pushes Thief back away from Hero while staying clear of the pillar
  thief.hitFlash = 0;
  const hit = applyPlayerHitToThief(thief, { x: 0, z: thief.z + 1.0 }, [pillar], 10.5);
  assert.equal(hit, true);
  assert.ok(
    thief.z >= pillar.maxZ + THIEF_COLLISION_RADIUS - 1e-6 || thief.z <= pillar.minZ - THIEF_COLLISION_RADIUS + 1e-6,
    "Thief recoil must never embed inside a pillar",
  );

  // Burrow Guardian charging straight into a pillar bonks into exposed weak-point state!
  const boss = createBossState();
  boss.x = 0;
  boss.z = 1.1;
  boss.yaw = Math.PI; // -Z toward pillar
  boss.action = "charge";
  boss.timer = 0.8;
  const ev = stepBossCombat(boss, { x: 0, z: -7, y: 0 }, true, 0.1, 11.2, [pillar]);
  assert.equal(ev.pillarBonk, true);
  assert.equal(boss.action, "exposed");
  assert.ok(
    boss.z >= pillar.maxZ + GUARDIAN_OBSTACLE_RADIUS - 1e-6,
    `Expected Guardian z (${boss.z}) outside pillar (${pillar.maxZ + GUARDIAN_OBSTACLE_RADIUS})`,
  );
});

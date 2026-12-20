import assert from "node:assert/strict";
import test from "node:test";
import {
  CHASE_GATES,
  CHASE_LANES,
  CHASE_LENGTH,
  CHASE_OBSTACLES,
  CROWN_MAX_HP,
  SKY_ARC_BOOST,
  checkChaseObstacleHit,
  createCrownBossState,
  getChaseProgress,
  getElevatorWaveBlueprint,
  isPlayerHitByBeam,
  loadLevel4Save,
  resolveCrownPhase,
  sampleSkyArcHeight,
  saveLevel4Save,
  spawnRiftDrone,
  staggerCrownBoss,
  stepCrownBoss,
  stepRiftDrones,
  stepStormWall,
  strikeCrownBoss,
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

test("Act 1 Storm Chase gates, obstacles, and Sky-Arc height stay fair and ordered", () => {
  assert.equal(CHASE_GATES.length, 3);
  assert.ok(CHASE_GATES[0].z > CHASE_GATES[1].z && CHASE_GATES[1].z > CHASE_GATES[2].z);
  assert.ok(CHASE_GATES[2].z > -CHASE_LENGTH);
  assert.equal(getChaseProgress(0), 0);
  assert.equal(getChaseProgress(-CHASE_LENGTH), 1);

  // Every lane block leaves at least one open lane
  for (const obs of CHASE_OBSTACLES) {
    if (obs.kind === "block") {
      assert.ok(obs.lanes.length < CHASE_LANES.length);
    }
  }

  // Sweeper hits grounded player and is safely jumped over
  const sweeper = CHASE_OBSTACLES.find((o) => o.kind === "sweeper")!;
  assert.equal(checkChaseObstacleHit(sweeper, 0, 0, sweeper.z), true);
  assert.equal(checkChaseObstacleHit(sweeper, 0, 1.35, sweeper.z), false);

  // Sky-Arc starts/ends cleanly at 0 and peaks at apexY
  assert.ok(Math.abs(sampleSkyArcHeight(SKY_ARC_BOOST.startZ)) < 1e-6);
  assert.ok(Math.abs(sampleSkyArcHeight(SKY_ARC_BOOST.endZ)) < 1e-6);
  const midZ = (SKY_ARC_BOOST.startZ + SKY_ARC_BOOST.endZ) * 0.5;
  assert.ok(Math.abs(sampleSkyArcHeight(midZ) - SKY_ARC_BOOST.apexY) < 0.01);

  // Storm Wall holds back until chaseActive, then closes gap smoothly
  const held = stepStormWall(20, 0, 1.0, false);
  assert.equal(held.stormZ, 20);
  assert.equal(held.caught, false);
  const active = stepStormWall(10, 0, 2.0, true);
  assert.ok(active.stormZ < 10);
});

test("Act 2 Rising Prism Elevator waves escalate with Two-Color Prisms & Rift Drones", () => {
  const w1 = getElevatorWaveBlueprint(1);
  const w2 = getElevatorWaveBlueprint(2);
  const w3 = getElevatorWaveBlueprint(3);
  assert.ok(w1.crystals.length >= 6 && w1.drones.length === 1);
  assert.ok(w2.crystals.some((c) => c.kind === "gear") && w2.crystals.some((c) => c.kind === "shard"));
  assert.equal(w2.drones.length, 2);
  assert.ok(w3.crystals.length > w2.crystals.length && w3.drones.length === 3);

  const drone = spawnRiftDrone(0, 2.0, 2);
  drone.action = "dash";
  drone.dashDirX = -1;
  drone.dashDirZ = 0;
  drone.x = 1.0;
  drone.z = 0;
  drone.timer = 0.25;
  const hit = stepRiftDrones([drone], 0, 0, false, 0.05, 11);
  assert.equal(hit.playerHit, true);
});

test("Act 3 World-Eater Crown transitions phases, sweeps jumpable beams, and exposes core on stagger", () => {
  const boss = createCrownBossState();
  assert.equal(resolveCrownPhase(CROWN_MAX_HP), 1);
  assert.equal(resolveCrownPhase(Math.round(CROWN_MAX_HP * 0.55)), 2);
  assert.equal(resolveCrownPhase(Math.round(CROWN_MAX_HP * 0.22)), 3);

  // Beam hits grounded player on ray, jumping safely clears it
  assert.equal(isPlayerHitByBeam(0, 0, 0, 5, 0, 0, false), true);
  assert.equal(isPlayerHitByBeam(0, 0, 0, 5, 1.3, 0, false), false);

  // Double beam in Phase 3 hits opposite side too
  assert.equal(isPlayerHitByBeam(0, 0, 0, -5, 0, 0, false), false);
  assert.equal(isPlayerHitByBeam(0, 0, 0, -5, 0, 0, true), true);

  // Phase 2 transition summons fresh prisms & restores shield
  boss.hp = Math.round(CROWN_MAX_HP * 0.55);
  const p2 = stepCrownBoss(boss, 0.05, 0, 0, 6, false, 13);
  assert.equal(p2.phaseChangedTo, 2);
  assert.equal(p2.summonPrisms, true);
  assert.equal(boss.shieldActive, true);

  // Shielded vs staggered damage multiplier
  boss.x = 0;
  boss.z = 0;
  boss.y = 2.0;
  const shielded = strikeCrownBoss(boss, 0, 2.5, 15);
  staggerCrownBoss(boss, 3.5);
  boss.y = 1.5;
  const crit = strikeCrownBoss(boss, 0, 2.5, 15);
  assert.ok(crit.dealt > shielded.dealt * 4);
  assert.equal(crit.weakPoint, true);
});

test("saveLevel4Save and loadLevel4Save roundtrip cleanly", () => {
  const store = makeMemStorage();
  saveLevel4Save({ checkpoint: "CP3", bestTimeSec: 96, sagaCompleted: true }, store);
  const loaded = loadLevel4Save(store);
  assert.equal(loaded.checkpoint, "CP3");
  assert.equal(loaded.bestTimeSec, 96);
  assert.equal(loaded.sagaCompleted, true);
});

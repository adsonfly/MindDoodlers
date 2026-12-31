import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { Level1Camera } from "./level1Camera";
import { groundMode, platformPose, walkTilt } from "./heroMotion";
import { altarFloor, FINALE_TIME, isSanctuaryRun, moveInSanctuary, restorationAt, SOCKET_TIME } from "./level4/altarMotion";
import { GateRun } from "./level5/gateRun";
import { Flight } from "./level6/skyLogic";
import {
  PHYS,
  reverseGravity,
  clampToCircle,
  resolveCircleVsAABBs,
  respawnAtCheckpoint,
  separateSolidActors,
  stepPlayerPhysics,
} from "./physics";
import type { BoxCollider, Checkpoint, InputState, PlayerState } from "./types";

function makePlayer(overrides: Partial<PlayerState> = {}): PlayerState {
  return {
    pos: new THREE.Vector3(0, 0, 0),
    vel: new THREE.Vector3(0, 0, 0),
    yaw: Math.PI,
    gravDir: -1,
    visualRoll: 0,
    grounded: true,
    coyoteTimer: PHYS.coyoteTime,
    jumpBufferTimer: 0,
    walkPhase: 0,
    speedRatio: 0,
    expr: "neutral",
    exprTimer: 0,
    squash: 0,
    checkpointId: "cp_spawn",
    ...overrides,
  };
}

function makeInput(overrides: Partial<InputState> = {}): InputState {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    jumpPressed: false,
    interactPressed: false,
    camDeltaYaw: 0,
    camDeltaPitch: 0,
    ...overrides,
  };
}

const groundFloor: BoxCollider = {
  id: "floor",
  minX: -10,
  maxX: 10,
  minY: -1,
  maxY: 0,
  minZ: -10,
  maxZ: 10,
  kind: "ground",
};

const ceilingSlab: BoxCollider = {
  id: "ceiling",
  minX: -10,
  maxX: 10,
  minY: 6.2,
  maxY: 7.0,
  minZ: -10,
  maxZ: 10,
  kind: "overhead",
};

test("the sky levels keep the Level 1 walk cycle from a slow start through sprint and stop", () => {
  for (const fps of [30, 60, 120]) for (const inverted of [false, true]) {
    const reference = makePlayer();
    const gate = new GateRun(true);
    const sky = new Flight(true);
    gate.state.stage = inverted ? "cross" : "lookout";
    sky.state.stage = inverted ? "vault" : "bloom";
    gate.restore();
    sky.restore();
    for (const moveY of [.15, .55, 1, 0]) {
      const input = makeInput({ moveY });
      for (let i = 0; i < fps / 5; i++) {
        stepPlayerPhysics(reference, input, 0, [groundFloor], 1 / fps);
        gate.advance(1 / fps, input);
        sky.advance(1 / fps, input);
        for (const p of [gate.p, sky.p]) {
          assert.equal(p.speedRatio, reference.speedRatio);
          assert.deepEqual(platformPose(p, false), {
            mode: groundMode(reference.speedRatio),
            phase: reference.walkPhase,
            tilt: walkTilt(reference.speedRatio),
          });
        }
      }
      assert.equal(groundMode(reference.speedRatio), moveY > .15 ? "walk" : "stand");
    }
  }
});

test("a full sprint uses Level 1's lean in every direction and yields to jumps and gravity flips", () => {
  const p = makePlayer({ speedRatio: 1, walkPhase: .31 });
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    p.yaw = yaw;
    assert.deepEqual(platformPose(p, false), { mode: "walk", phase: .31, tilt: 6 });
  }
  p.grounded = false;
  assert.equal(platformPose(p, false).mode, "trailLeap");
  assert.equal(platformPose(p, true).mode, "shock");
});

test("Level 4 keeps its forward run stride and walks at Level 1 cadence", () => {
  for (const moveY of [.5, 1]) {
    const speed = moveY === 1 ? PHYS.runSpeed : PHYS.walkSpeed * moveY;
    const p = makePlayer({ pos: new THREE.Vector3(0, .08, 9), vel: new THREE.Vector3(0, 0, -speed) });
    const noop = () => {};
    moveInSanctuary(p, makeInput({ moveY }), [], true, 1 / 60, noop, noop, noop);
    assert.equal(isSanctuaryRun(p), moveY === 1);
    const stride = moveY === 1 ? 2.82 : 2.2;
    assert.ok(Math.abs(p.walkPhase - speed / 60 / stride) < 1e-9);
  }
});

test("the Level 1 camera stays clear of both surfaces at low pitch, in flight and on respawn", () => {
  for (const fps of [30, 60, 120]) {
    const rig = new Level1Camera();
    const p = makePlayer({ pos: new THREE.Vector3(-1.4, -.15, 3.6) });
    const eye = new THREE.Vector3(0, -.5, 9);
    const look = new THREE.Vector3(0, 1.5, 3);
    for (let i = 0; i < 5 * fps; i++) {
      const t = i / fps;
      p.gravDir = t >= 1 && t < 3 ? 1 : -1;
      p.pos.y = t < 1 ? -.15 : t < 2 ? 1.43 + 4.77 * (t - 1) :
        t < 3 ? 6.2 : t < 4 ? 4.62 - (t - 3) * 10.5 : -.15;
      rig.follow(eye, look, p, t * Math.PI, t > 2 && t < 4 ? 1 : -.22,
        t > 1 && t < 2, [groundFloor, ceilingSlab], 1 / fps);
      assert.ok(eye.y >= 1 && eye.y <= 5.7);
    }
  }
});

test("a sudden turn resolves the interpolated camera against a wall in the same frame", () => {
  const rig = new Level1Camera();
  const eye = new THREE.Vector3(0, 2, 6);
  const look = new THREE.Vector3(0, 1.4, 0);
  const wall: BoxCollider = { ...groundFloor, id: "pillar", kind: "wall", maxY: 8, minZ: 3, maxZ: 3.7 };
  rig.follow(eye, look, makePlayer(), .15, .3, false, [wall], 1/60);
  assert.ok(eye.z < 2.7 && eye.z > 2);
  rig.follow(eye, look, makePlayer(), .15, .3, false, [], 1/60);
  assert.ok(eye.z > 2.7 && eye.z < 4);
  wall.minZ = .58;
  rig.follow(eye, look, makePlayer(), 0, .3, false, [wall], 1/60);
  assert.ok(eye.distanceTo(look) >= 2.45);
  assert.ok(eye.y > look.y && eye.z < wall.minZ);
});

test("altar strides follow real travel on the climb and descent, stopping at the closed seal", () => {
  for (const fps of [30, 60, 120]) {
    const p = makePlayer({ pos: new THREE.Vector3(0, .08, 9.2) });
    let contacts = 0;
    const noJump = () => assert.fail("a slope should not trigger a jump or landing");
    const step = (moveY: number, dt = 1 / fps) => moveInSanctuary(p, makeInput({moveY}), [], false, dt,
      noJump, noJump, () => contacts++);
    for (let i = 0; i < 3 * fps; i++) {
      step(1);
      assert.equal(p.grounded, true);
      assert.equal(p.pos.y, altarFloor(0, p.pos.z));
    }
    assert.equal(p.pos.z, -4.18);
    assert.ok(contacts >= 9 && contacts <= 10);
    const phase = p.walkPhase;
    step(1);
    assert.equal(p.walkPhase, phase);
    assert.equal(p.speedRatio, 0);
    step(-1, 0);
    assert.equal(p.pos.z, -4.18);
    for (let i = 0; i < 2 * fps; i++) {
      step(-1);
      assert.equal(p.grounded, true);
      assert.equal(p.pos.y, altarFloor(0, p.pos.z));
    }
    assert.ok(contacts >= 16);
  }
});

test("an altar jump lands exactly once and the diamond settles before the victory hop", () => {
  const p = makePlayer({pos: new THREE.Vector3(0, .08, 9.2)});
  let jumps = 0, lands = 0;
  for (let i = 0; i < 90; i++) {
    moveInSanctuary(p, makeInput({jumpPressed: i === 0, moveY: 1}), [], true, 1 / 60,
      () => jumps++, () => lands++, () => {});
    if (!p.grounded) assert.equal(p.walkPhase, 0);
  }
  assert.deepEqual([jumps, lands], [1, 1]);
  assert.equal(restorationAt(0).flight, 0);
  assert.ok(restorationAt(.8).lift > 1.5);
  assert.equal(restorationAt(SOCKET_TIME).flight, 1);
  assert.equal(restorationAt(SOCKET_TIME).hop, 0);
  assert.ok(restorationAt(2.36).hop > .6);
  assert.equal(restorationAt(FINALE_TIME).hop, 0);
  assert.equal(restorationAt(FINALE_TIME).bloom, 1);
});

test("flower launch and return keep the body clear of both takeoff surfaces", () => {
  for (const fps of [30, 60]) {
    for (const startX of [-2.6, -1.4, 0]) {
      const player = makePlayer({ pos: new THREE.Vector3(startX, 0, 4) });
      for (const dir of [1, -1] as const) {
        const center = player.pos.y - player.gravDir * PHYS.height / 2;
        reverseGravity(player, dir, dir === 1 ? 5.2 : 2.6);
        assert.ok(Math.abs(player.pos.y - dir * PHYS.height / 2 - center) < 1e-6);
        for (let frame = 0; frame < fps && !player.grounded; frame++) {
          player.vel.x = (-1.4 - player.pos.x) * 5.2;
          player.vel.z = (3.6 - player.pos.z) * 5.2;
          stepPlayerPhysics(player, makeInput(), 0, [groundFloor, ceilingSlab], 1 / fps);
          assert.ok(Math.abs(player.pos.x + 1.4) <= 1.41);
        }
        assert.ok(player.grounded);
        assert.equal(player.pos.y, dir === 1 ? 6.2 : 0);
      }
    }
  }
});

test("normal gravity keeps player grounded on floor and allows jumping", () => {
  const player = makePlayer({ pos: new THREE.Vector3(0, 0.05, 0), grounded: false });
  let landed = 0;
  let jumped = 0;

  // Step until player lands on y = 0
  for (let i = 0; i < 10; i++) {
    stepPlayerPhysics(player, makeInput(), 0, [groundFloor], 1 / 60, () => landed++, () => jumped++);
  }
  assert.equal(player.grounded, true);
  assert.equal(player.pos.y, 0);
  assert.equal(landed, 1);

  // Trigger jump
  stepPlayerPhysics(player, makeInput({ jumpPressed: true }), 0, [groundFloor], 1 / 60, () => landed++, () => jumped++);
  assert.equal(jumped, 1);
  assert.equal(player.grounded, false);
  assert.ok(player.vel.y > 0, "Normal jump must launch upward");
});

test("inverted gravity attaches feet to overhead slab and jumps downward", () => {
  const player = makePlayer({
    pos: new THREE.Vector3(0, 6.1, 0),
    gravDir: 1,
    visualRoll: Math.PI,
    grounded: false,
  });
  let jumped = 0;

  for (let i = 0; i < 15; i++) {
    stepPlayerPhysics(player, makeInput(), 0, [ceilingSlab], 1 / 60);
  }
  assert.equal(player.grounded, true);
  assert.equal(player.pos.y, ceilingSlab.minY);

  stepPlayerPhysics(player, makeInput({ jumpPressed: true }), 0, [ceilingSlab], 1 / 60, undefined, () => jumped++);
  assert.equal(jumped, 1);
  assert.equal(player.grounded, false);
  assert.ok(player.vel.y < 0, "Inverted jump must launch downward");
});

test("horizontal movement respects solid wall AABB colliders", () => {
  const wall: BoxCollider = {
    id: "wall",
    minX: 1.0,
    maxX: 2.0,
    minY: 0,
    maxY: 3,
    minZ: -5,
    maxZ: 5,
    kind: "wall",
  };
  const player = makePlayer({ pos: new THREE.Vector3(0, 0, 0) });

  for (let i = 0; i < 60; i++) {
    stepPlayerPhysics(player, makeInput({ moveX: 1 }), 0, [groundFloor, wall], 1 / 60);
  }

  assert.ok(
    player.pos.x <= wall.minX - PHYS.radius + 1e-6,
    `Expected player x (${player.pos.x}) to stop at wall boundary (${wall.minX - PHYS.radius})`,
  );
});

test("out-of-bounds fall triggers fellOut and respawnAtCheckpoint restores state", () => {
  const player = makePlayer({ pos: new THREE.Vector3(0, -5.9, 0), vel: new THREE.Vector3(0, -10, 0), grounded: false });
  const { fellOut } = stepPlayerPhysics(player, makeInput(), 0, [], 1 / 30);
  assert.equal(fellOut, true);

  const cp: Checkpoint = {
    id: "cp_flower",
    label: "Glowing Flower",
    pos: [-1.2, 0, 4.5],
    gravDir: -1,
    yaw: Math.PI,
  };
  respawnAtCheckpoint(player, cp);
  assert.equal(player.pos.x, -1.2);
  assert.equal(player.pos.y, 0);
  assert.equal(player.pos.z, 4.5);
  assert.equal(player.vel.length(), 0);
  assert.equal(player.grounded, true);
  assert.equal(player.gravDir, -1);
});

test("resolveCircleVsAABBs ejects overlapping zero-velocity actors and ignores ground/overhead/inactive boxes", () => {
  const pillar: BoxCollider = {
    id: "pillar",
    minX: -1,
    maxX: 1,
    minY: 0,
    maxY: 4,
    minZ: -1,
    maxZ: 1,
    kind: "wall",
  };
  const inactiveDoor: BoxCollider = {
    id: "door",
    minX: -5,
    maxX: 5,
    minY: 0,
    maxY: 4,
    minZ: -5,
    maxZ: 5,
    kind: "wall",
    active: false,
  };

  // Overlapping pillar face pushed cleanly outward along shortest axis
  const actorA = { x: 1.2, z: 0.1 };
  const normal = { x: 0, z: 0 };
  const hitA = resolveCircleVsAABBs(actorA, 0, 1.58, 0.48, [groundFloor, ceilingSlab, inactiveDoor, pillar], -1, normal);
  assert.equal(hitA, true);
  assert.ok(actorA.x >= 1.48 - 1e-6, `Expected actorA.x (${actorA.x}) >= 1.48`);
  assert.ok(normal.x > 0.9);

  // Strictly inside pillar center is still ejected outside bounds
  const actorB = { x: 0.15, z: 0.8 };
  const hitB = resolveCircleVsAABBs(actorB, 0, 1.58, 0.48, [pillar]);
  assert.equal(hitB, true);
  assert.ok(actorB.z >= 1.48 - 1e-6, `Expected actorB.z (${actorB.z}) >= 1.48`);

  // Zero-velocity player spawned overlapping a pillar is cleanly depenetrated by stepPlayerPhysics
  const overlappingPlayer = makePlayer({ pos: new THREE.Vector3(1.15, 0, 0), vel: new THREE.Vector3(0, 0, 0) });
  stepPlayerPhysics(overlappingPlayer, makeInput(), 0, [groundFloor, pillar], 1 / 60);
  assert.ok(
    overlappingPlayer.pos.x >= 1 + PHYS.radius - 1e-6,
    `Expected player depenetrated to >= ${1 + PHYS.radius}, got ${overlappingPlayer.pos.x}`,
  );
});

test("separateSolidActors keeps characters solid under symmetric, heavy-boss, and exact-overlap cases", () => {
  // Symmetric Hero vs Thief (0.5 / 0.5)
  const hero = { x: 0, z: 0 };
  const thief = { x: 0.4, z: 0 };
  assert.equal(separateSolidActors(hero, 0.48, thief, 0.5, 0.5, 0.5), true);
  const sep = Math.hypot(thief.x - hero.x, thief.z - hero.z);
  assert.ok(Math.abs(sep - 0.98) < 1e-6, `Expected separation 0.98, got ${sep}`);
  assert.ok(hero.x < 0 && thief.x > 0.4);

  // Heavy immovable boss (1.0 / 0.0)
  const player = { x: 1.0, z: 0 };
  const boss = { x: 0, z: 0 };
  assert.equal(separateSolidActors(player, 0.48, boss, 2.4, 1.0, 0.0), true);
  assert.equal(boss.x, 0);
  assert.ok(Math.abs(player.x - 2.88) < 1e-6);

  // Exact overlap fallback separates deterministically along Z
  const p1 = { x: 2, z: 2 };
  const p2 = { x: 2, z: 2 };
  assert.equal(separateSolidActors(p1, 0.5, p2, 0.5, 0.5, 0.5), true);
  assert.ok(Math.abs(Math.hypot(p1.x - p2.x, p1.z - p2.z) - 1.0) < 1e-6);
});

test("clampToCircle keeps actors inside round arenas with optional center offset", () => {
  const pos = { x: 0, z: -20 };
  assert.equal(clampToCircle(pos, 10, 0, -4), true);
  assert.ok(Math.abs(Math.hypot(pos.x, pos.z + 4) - 10) < 1e-6);
  assert.equal(clampToCircle(pos, 10, 0, -4), false);
});

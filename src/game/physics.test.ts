import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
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

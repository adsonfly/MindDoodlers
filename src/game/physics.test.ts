import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { PHYS, respawnAtCheckpoint, stepPlayerPhysics } from "./physics";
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

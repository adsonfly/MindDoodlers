/**
 * 3D Character Controller & Bidirectional Gravity Physics (`src/game/physics.ts`).
 * Supports normal (gravDir = -1, feet down) and inverted (gravDir = +1, feet up on overhead surfaces)
 * with responsive coyote time (0.12s), jump buffering (0.15s), and AABB collision resolution.
 */
import * as THREE from "three";
import { filterNearbyColliders } from "../engine/performanceManager";
import type { BoxCollider, Checkpoint, InputState, PlayerState } from "./types";

const nearbyColliderScratch: BoxCollider[] = [];

export const PHYS = {
  walkSpeed: 3.5,
  runSpeed: 5.5,
  walkStride: 2.2,
  jumpHeight: 1.55,
  gravity: 18.0,
  coyoteTime: 0.12,
  jumpBuffer: 0.15,
  radius: 0.34,
  height: 1.58,
  maxFallSpeed: 18.0,
};

// The collider is anchored at the feet. Switching ends must keep the body
// in the same volume so the launch does not overlap the departure platform.
export function reverseGravity(player: PlayerState, dir: -1 | 1, speed: number): void {
  if (player.gravDir === dir) return;
  player.pos.y += dir * PHYS.height;
  player.gravDir = dir;
  player.vel.y = dir * speed;
  player.grounded = false;
  player.jumpBufferTimer = player.coyoteTimer = 0;
}

const JUMP_SPEED = Math.sqrt(2 * PHYS.gravity * PHYS.jumpHeight);

export interface XZPoint {
  x: number;
  z: number;
}

/**
 * Push a circular actor cleanly out of any overlapping solid AABB colliders using the
 * shortest horizontal penetration axis. Works even when velocity is zero (e.g. knockback,
 * dodge dashes, moving enemies pushing the player, or spawn adjustments).
 * Returns whether any collision pushout occurred (and optionally writes outward normal).
 */
export function resolveCircleVsAABBs(
  pos: XZPoint,
  feetY: number,
  height: number,
  radius: number,
  colliders: ReadonlyArray<BoxCollider>,
  gravDir: -1 | 1 = -1,
  outNormal?: XZPoint,
): boolean {
  const botY = gravDir < 0 ? feetY : feetY - height;
  const topY = gravDir < 0 ? feetY + height : feetY;
  let collided = false;
  let nxSum = 0;
  let nzSum = 0;

  // Two passes resolve corner wedges cleanly without allocations
  for (let pass = 0; pass < 2; pass++) {
    let passHit = false;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.active === false) continue;
      if (c.kind === "ground" || c.kind === "overhead") continue;
      if (topY <= c.minY + 0.04 || botY >= c.maxY - 0.04) continue;

      const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq >= radius * radius) continue;

      passHit = true;
      collided = true;
      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        const nx = dx / dist;
        const nz = dz / dist;
        pos.x += nx * push;
        pos.z += nz * push;
        nxSum += nx;
        nzSum += nz;
      } else {
        // Center is strictly inside AABB — eject along minimum penetration axis
        const penL = pos.x - c.minX + radius;
        const penR = c.maxX - pos.x + radius;
        const penB = pos.z - c.minZ + radius;
        const penF = c.maxZ - pos.z + radius;
        const minPen = Math.min(penL, penR, penB, penF);
        if (minPen === penL) {
          pos.x = c.minX - radius;
          nxSum -= 1;
        } else if (minPen === penR) {
          pos.x = c.maxX + radius;
          nxSum += 1;
        } else if (minPen === penB) {
          pos.z = c.minZ - radius;
          nzSum -= 1;
        } else {
          pos.z = c.maxZ + radius;
          nzSum += 1;
        }
      }
    }
    if (!passHit) break;
  }

  if (collided && outNormal) {
    const nLen = Math.hypot(nxSum, nzSum);
    if (nLen > 1e-5) {
      outNormal.x = nxSum / nLen;
      outNormal.z = nzSum / nLen;
    } else {
      outNormal.x = 0;
      outNormal.z = 0;
    }
  }
  return collided;
}

/**
 * Treat two characters as solid physical obstacles so they can NEVER overlap or merge.
 * Weights control how much each actor yields (e.g. Hero vs Thief = 0.5 / 0.5;
 * Hero vs massive Boss = 1.0 / 0.0; Hero vs NPC = 0.78 / 0.22).
 */
export function separateSolidActors(
  a: XZPoint,
  radiusA: number,
  b: XZPoint,
  radiusB: number,
  weightA = 0.5,
  weightB = 0.5,
): boolean {
  const minDist = radiusA + radiusB;
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) return false;

  const wSum = weightA + weightB;
  const wa = wSum > 0 ? weightA / wSum : 0.5;
  const wb = wSum > 0 ? weightB / wSum : 0.5;

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const overlap = minDist - dist;
    const nx = dx / dist;
    const nz = dz / dist;
    a.x += nx * overlap * wa;
    a.z += nz * overlap * wa;
    b.x -= nx * overlap * wb;
    b.z -= nz * overlap * wb;
  } else {
    // Exact overlap fallback — separate deterministically along +Z/-Z
    a.z += minDist * wa;
    b.z -= minDist * wb;
  }
  return true;
}

/** Keep a circular actor inside a round arena boundary centered at (centerX, centerZ). */
export function clampToCircle(pos: XZPoint, maxRadius: number, centerX = 0, centerZ = 0): boolean {
  const dx = pos.x - centerX;
  const dz = pos.z - centerZ;
  const rSq = dx * dx + dz * dz;
  if (rSq <= maxRadius * maxRadius) return false;
  const r = Math.sqrt(rSq);
  pos.x = centerX + (dx / r) * maxRadius;
  pos.z = centerZ + (dz / r) * maxRadius;
  return true;
}

const pushNormalScratch: XZPoint = { x: 0, z: 0 };

export function stepPlayerPhysics(
  player: PlayerState,
  input: InputState,
  camYaw: number,
  colliders: BoxCollider[],
  dt: number,
  onLand?: () => void,
  onJump?: () => void,
): { fellOut: boolean } {
  const clampedDt = Math.min(dt, 0.05);

  // Camera-relative horizontal movement vector
  const mag = Math.hypot(input.moveX, input.moveY);
  const clampedMag = Math.min(1, mag);
  const wantSprint = input.sprint || clampedMag > 0.78;
  const targetSpeed = clampedMag > 0.08 ? (wantSprint ? PHYS.runSpeed : PHYS.walkSpeed) * clampedMag : 0;

  if (clampedMag > 0.08) {
    // Camera forward in XZ plane: camera sits at +sin(yaw), +cos(yaw) relative to target, looking toward -sin, -cos
    const fwdX = -Math.sin(camYaw);
    const fwdZ = -Math.cos(camYaw);
    const rightX = Math.cos(camYaw);
    const rightZ = -Math.sin(camYaw);

    const dirX = fwdX * input.moveY + rightX * input.moveX;
    const dirZ = fwdZ * input.moveY + rightZ * input.moveX;
    const len = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / len;
    const nz = dirZ / len;

    const accel = player.grounded ? 18 : 10;
    const blend = Math.min(1, accel * clampedDt);
    player.vel.x += (nx * targetSpeed - player.vel.x) * blend;
    player.vel.z += (nz * targetSpeed - player.vel.z) * blend;

    const desiredYaw = Math.atan2(nx, nz);
    let dy = desiredYaw - player.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    player.yaw += dy * Math.min(1, 14 * clampedDt);
  } else {
    const decel = player.grounded ? 16 : 4;
    const blend = Math.min(1, decel * clampedDt);
    player.vel.x += (0 - player.vel.x) * blend;
    player.vel.z += (0 - player.vel.z) * blend;
  }

  // Coyote & jump buffer timers
  if (player.grounded) {
    player.coyoteTimer = PHYS.coyoteTime;
  } else {
    player.coyoteTimer = Math.max(0, player.coyoteTimer - clampedDt);
  }

  if (input.jumpPressed) {
    player.jumpBufferTimer = PHYS.jumpBuffer;
  } else {
    player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - clampedDt);
  }

  // Execute jump along opposite of gravity direction
  if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
    player.vel.y = -player.gravDir * JUMP_SPEED;
    player.grounded = false;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.squash = -0.14;
    onJump?.();
  }

  // Apply gravity along gravDir (-1 down, +1 up)
  player.vel.y += player.gravDir * PHYS.gravity * clampedDt;
  if (player.gravDir < 0) {
    player.vel.y = Math.max(-PHYS.maxFallSpeed, player.vel.y);
  } else {
    player.vel.y = Math.min(PHYS.maxFallSpeed, player.vel.y);
  }

  const r = PHYS.radius;
  const h = PHYS.height;

  // Helper to get vertical bounds [botY, topY] given anchor pos.y (pos.y is always the feet!)
  const ySpan = (feetY: number): [number, number] =>
    player.gravDir < 0 ? [feetY, feetY + h] : [feetY - h, feetY];

  // Proximity broadphase: only resolve AABBs near the player (zero per-frame allocations)
  const nearColliders = filterNearbyColliders(
    player.pos.x,
    player.pos.y,
    player.pos.z,
    6.5,
    colliders,
    nearbyColliderScratch,
  );

  // Resolve X axis
  player.pos.x += player.vel.x * clampedDt;
  {
    const [botY, topY] = ySpan(player.pos.y);
    for (let i = 0; i < nearColliders.length; i++) {
      const c = nearColliders[i];
      if (topY <= c.minY + 0.04 || botY >= c.maxY - 0.04) continue;
      if (player.pos.z + r <= c.minZ + 0.01 || player.pos.z - r >= c.maxZ - 0.01) continue;
      if (player.pos.x + r > c.minX && player.pos.x - r < c.maxX) {
        if (player.vel.x > 0) {
          player.pos.x = c.minX - r;
          player.vel.x = 0;
        } else if (player.vel.x < 0) {
          player.pos.x = c.maxX + r;
          player.vel.x = 0;
        }
      }
    }
  }

  // Resolve Z axis
  player.pos.z += player.vel.z * clampedDt;
  {
    const [botY, topY] = ySpan(player.pos.y);
    for (let i = 0; i < nearColliders.length; i++) {
      const c = nearColliders[i];
      if (topY <= c.minY + 0.04 || botY >= c.maxY - 0.04) continue;
      if (player.pos.x + r <= c.minX + 0.01 || player.pos.x - r >= c.maxX - 0.01) continue;
      if (player.pos.z + r > c.minZ && player.pos.z - r < c.maxZ) {
        if (player.vel.z > 0) {
          player.pos.z = c.minZ - r;
          player.vel.z = 0;
        } else if (player.vel.z < 0) {
          player.pos.z = c.maxZ + r;
          player.vel.z = 0;
        }
      }
    }
  }

  // Solid depenetration fallback for zero-velocity / corner-overlap / pushed-in cases
  if (resolveCircleVsAABBs(player.pos, player.pos.y, h, r, nearColliders, player.gravDir, pushNormalScratch)) {
    const vn = player.vel.x * pushNormalScratch.x + player.vel.z * pushNormalScratch.z;
    if (vn < 0) {
      player.vel.x -= pushNormalScratch.x * vn;
      player.vel.z -= pushNormalScratch.z * vn;
    }
  }

  // Resolve Y axis (feet-anchored)
  const wasGrounded = player.grounded;
  player.grounded = false;
  const prevFeetY = player.pos.y;
  player.pos.y += player.vel.y * clampedDt;

  for (let i = 0; i < nearColliders.length; i++) {
    const c = nearColliders[i];
    if (player.pos.x + r * 0.88 <= c.minX || player.pos.x - r * 0.88 >= c.maxX) continue;
    if (player.pos.z + r * 0.88 <= c.minZ || player.pos.z - r * 0.88 >= c.maxZ) continue;

    if (player.gravDir < 0) {
      // Normal gravity: feet at pos.y, head at pos.y + h
      if (player.vel.y <= 0 && prevFeetY >= c.maxY - 0.14 && player.pos.y <= c.maxY) {
        player.pos.y = c.maxY;
        player.vel.y = 0;
        player.grounded = true;
      } else if (player.vel.y > 0 && prevFeetY + h <= c.minY + 0.14 && player.pos.y + h >= c.minY) {
        player.pos.y = c.minY - h;
        player.vel.y = 0;
      }
    } else {
      // Inverted gravity: feet at pos.y (ceiling underside), head at pos.y - h
      if (player.vel.y >= 0 && prevFeetY <= c.minY + 0.14 && player.pos.y >= c.minY) {
        player.pos.y = c.minY;
        player.vel.y = 0;
        player.grounded = true;
      } else if (player.vel.y < 0 && prevFeetY - h >= c.maxY - 0.14 && player.pos.y - h <= c.maxY) {
        player.pos.y = c.maxY + h;
        player.vel.y = 0;
      }
    }
  }

  if (!wasGrounded && player.grounded) {
    player.squash = 0.15;
    onLand?.();
  }

  // Smooth squash recovery & visual gravity roll (0 -> PI over ~0.55s)
  player.squash += (0 - player.squash) * Math.min(1, 11 * clampedDt);
  const targetRoll = player.gravDir < 0 ? 0 : Math.PI;
  player.visualRoll += (targetRoll - player.visualRoll) * Math.min(1, 9.5 * clampedDt);

  const horizSpeed = Math.hypot(player.vel.x, player.vel.z);
  player.speedRatio = Math.min(1, horizSpeed / PHYS.runSpeed);
  if (player.grounded && horizSpeed > 0.25) {
    player.walkPhase += (horizSpeed / PHYS.walkStride) * clampedDt;
  }

  if (player.exprTimer > 0) {
    player.exprTimer = Math.max(0, player.exprTimer - clampedDt);
    if (player.exprTimer === 0) player.expr = "neutral";
  }

  // Bounded vertical fail-safe (canyon fall or floating sky loss)
  const fellOut = player.pos.y < -6.0 || player.pos.y > 14.5;
  return { fellOut };
}

export function respawnAtCheckpoint(player: PlayerState, cp: Checkpoint): void {
  player.pos.set(cp.pos[0], cp.pos[1], cp.pos[2]);
  player.vel.set(0, 0, 0);
  player.gravDir = cp.gravDir;
  player.visualRoll = cp.gravDir < 0 ? 0 : Math.PI;
  player.yaw = cp.yaw;
  player.grounded = true;
  player.coyoteTimer = PHYS.coyoteTime;
  player.jumpBufferTimer = 0;
  player.expr = "gasp";
  player.exprTimer = 0.8;
}

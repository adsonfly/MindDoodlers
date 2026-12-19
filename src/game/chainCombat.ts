/**
 * Pure Combo, Blade-Clash, Perfect-Dodge & "Chain-Smash" Domino Logic (`src/game/chainCombat.ts`).
 *
 * Brings Candy-Crush-style chain-reaction satisfaction to real-time 3D combat:
 *  - 3-hit kinetic combo chain (Slash -> Reverse Cut -> Finisher Slam)
 *  - Blade Clash when Hero strikes into an enemy's active lunge/spin
 *  - Perfect Dodge Time-Snap window when dodging inside a telegraph
 *  - Domino Chain Orbs ("shard" in Thief/Guardian fights, "gear" in Sleeping Giant fight)
 *    where striking one orb triggers a staggered ~0.11s BFS cascade popping the entire cluster!
 */
import { clampToCircle } from "./physics";

export type ChainOrbKind = "shard" | "gear";
export type ChainOrbState = "idle" | "queued" | "detonated";

export interface ChainOrb {
  id: number;
  kind: ChainOrbKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  state: ChainOrbState;
  /** Remaining countdown before this orb pops inside a chain cascade */
  popDelay: number;
  /** Cascade index (0, 1, 2, ...) for escalating musical chime pitch */
  chainIndex: number;
  /** Bonus damage dealt when its homing bolt impacts the enemy/boss */
  damage: number;
}

export interface ComboState {
  /** Next attack step in the 3-hit combo (1 -> 2 -> 3 -> 1) */
  step: 1 | 2 | 3;
  /** Time left before combo resets back to step 1 */
  windowSec: number;
  /** Consecutive hits landed without taking damage */
  streak: number;
  /** Seconds left in Perfect Dodge Counter window (grants empowered smash + bonus orbs) */
  counterWindowSec: number;
  /** Brief cinematic hit-slow timer for Perfect Dodge Time-Snap */
  timeSnapSec: number;
  /** Active chain cascade counter for live HUD badge */
  activeChainCount: number;
  activeChainResetSec: number;
}

export function createComboState(): ComboState {
  return {
    step: 1,
    windowSec: 0,
    streak: 0,
    counterWindowSec: 0,
    timeSnapSec: 0,
    activeChainCount: 0,
    activeChainResetSec: 0,
  };
}

export function tickComboState(combo: ComboState, dt: number): void {
  if (combo.windowSec > 0) {
    combo.windowSec = Math.max(0, combo.windowSec - dt);
    if (combo.windowSec === 0) {
      combo.step = 1;
    }
  }
  if (combo.counterWindowSec > 0) {
    combo.counterWindowSec = Math.max(0, combo.counterWindowSec - dt);
  }
  if (combo.timeSnapSec > 0) {
    combo.timeSnapSec = Math.max(0, combo.timeSnapSec - dt);
  }
  if (combo.activeChainResetSec > 0) {
    combo.activeChainResetSec = Math.max(0, combo.activeChainResetSec - dt);
    if (combo.activeChainResetSec === 0) {
      combo.activeChainCount = 0;
    }
  }
}

export interface ComboSwingResult {
  swingStep: 1 | 2 | 3;
  isFinisher: boolean;
  isCounter: boolean;
  dmgMult: number;
}

/** Advance the 3-hit combo on player attack press. Consumes Perfect Dodge counter if active. */
export function advanceComboStep(combo: ComboState): ComboSwingResult {
  const isCounter = combo.counterWindowSec > 0;
  const swingStep: 1 | 2 | 3 = isCounter ? 3 : combo.step;
  const isFinisher = swingStep === 3;
  const dmgMult = isCounter ? 1.85 : swingStep === 3 ? 1.6 : swingStep === 2 ? 1.25 : 1.0;

  combo.step = isFinisher ? 1 : ((swingStep + 1) as 1 | 2 | 3);
  combo.windowSec = 1.45;
  if (isCounter) {
    combo.counterWindowSec = 0;
  }
  return { swingStep, isFinisher, isCounter, dmgMult };
}

export function registerComboHit(combo: ComboState): void {
  combo.streak++;
  combo.windowSec = Math.max(combo.windowSec, 1.5);
}

export function resetComboStreak(combo: ComboState): void {
  combo.streak = 0;
  combo.step = 1;
  combo.windowSec = 0;
}

/** True when Hero attacks right into an enemy's active melee lunge/spin -> sparks Blade Clash! */
export function checkBladeClash(enemyAction: string, dist: number): boolean {
  return (enemyAction === "lunge" || enemyAction === "spin") && dist <= 3.65;
}

/** True when dodging right inside a nearby danger windup/attack grants a Perfect Dodge Time-Snap! */
export function isPerfectDodgeWindow(enemyAction: string, dist: number, maxRange: number): boolean {
  if (dist > maxRange) return false;
  return (
    enemyAction === "windup_lunge" ||
    enemyAction === "lunge" ||
    enemyAction === "windup_spin" ||
    enemyAction === "spin" ||
    enemyAction === "windup_slam" ||
    enemyAction === "slam" ||
    enemyAction === "windup_swipe" ||
    enemyAction === "swipe" ||
    enemyAction === "windup_charge" ||
    enemyAction === "charge" ||
    enemyAction === "windup_sweep" ||
    enemyAction === "sweep"
  );
}

export const MAX_CHAIN_ORBS = 12;

let nextOrbId = 1;

/** Spawn a tight pop-out cluster of floating chain-reaction orbs around a combat impact point. */
export function spawnChainOrbCluster(
  orbs: ChainOrb[],
  kind: ChainOrbKind,
  cx: number,
  cz: number,
  count: number,
  damagePerOrb: number,
  arenaRadius: number,
  centerZ = 0,
  seedAngle = 0,
  stationary = false,
): ChainOrb[] {
  const spawned: ChainOrb[] = [];
  for (let i = 0; i < count; i++) {
    // Cap pool at MAX_CHAIN_ORBS by evicting oldest idle orb
    if (orbs.length >= MAX_CHAIN_ORBS) {
      const oldestIdx = orbs.findIndex((o) => o.state === "idle");
      if (oldestIdx >= 0) orbs.splice(oldestIdx, 1);
      else break;
    }
    const ang = seedAngle + (i / Math.max(1, count)) * Math.PI * 2 + 0.35;
    const speed = stationary ? 0 : 2.6 + (i % 2) * 1.15;
    const orb: ChainOrb = {
      id: nextOrbId++,
      kind,
      x: stationary ? cx : cx + Math.cos(ang) * 0.45,
      y: stationary ? 1.08 : 0.9,
      z: stationary ? cz : cz + Math.sin(ang) * 0.45,
      vx: stationary ? 0 : Math.cos(ang) * speed,
      vy: stationary ? 0 : 3.4 + (i % 2) * 0.8,
      vz: stationary ? 0 : Math.sin(ang) * speed,
      age: 0,
      maxAge: 14.0,
      state: "idle",
      popDelay: 0,
      chainIndex: 0,
      damage: damagePerOrb,
    };
    const tmp = { x: orb.x, z: orb.z };
    clampToCircle(tmp, arenaRadius - 0.9, 0, centerZ);
    orb.x = tmp.x;
    orb.z = tmp.z;
    orbs.push(orb);
    spawned.push(orb);
  }
  return spawned;
}

/**
 * Trigger a Candy-Crush-style BFS domino cascade starting from orbs within `triggerRadius` of (ox, oz).
 * Every linked orb within `linkRadius` queues up with staggered ~0.11s pop delays so the entire block
 * explodes in an electric 1-second chain!
 */
export function triggerChainDetonation(
  orbs: ChainOrb[],
  ox: number,
  oz: number,
  triggerRadius = 4.6,
  linkRadius = 6.2,
  stepDelaySec = 0.105,
): { triggeredCount: number; totalPotentialDamage: number } {
  const seeds: ChainOrb[] = [];
  for (let i = 0; i < orbs.length; i++) {
    const o = orbs[i];
    if (o.state !== "idle") continue;
    if (Math.hypot(o.x - ox, o.z - oz) <= triggerRadius) {
      seeds.push(o);
    }
  }
  if (seeds.length === 0) {
    return { triggeredCount: 0, totalPotentialDamage: 0 };
  }

  // BFS flood-fill through neighboring idle orbs for genuine domino propagation
  const queue: Array<{ orb: ChainOrb; wave: number }> = [];
  const visited = new Set<number>();
  for (const s of seeds) {
    s.state = "queued";
    visited.add(s.id);
    queue.push({ orb: s, wave: 0 });
  }

  let chainIdx = 0;
  let totalPotentialDamage = 0;
  while (queue.length > 0) {
    const current = queue.shift()!;
    current.orb.chainIndex = chainIdx;
    current.orb.popDelay = 0.04 + chainIdx * stepDelaySec;
    totalPotentialDamage += current.orb.damage;
    chainIdx++;

    for (let i = 0; i < orbs.length; i++) {
      const n = orbs[i];
      if (n.state !== "idle" || visited.has(n.id)) continue;
      if (Math.hypot(n.x - current.orb.x, n.z - current.orb.z) <= linkRadius) {
        n.state = "queued";
        visited.add(n.id);
        queue.push({ orb: n, wave: current.wave + 1 });
      }
    }
  }

  return { triggeredCount: chainIdx, totalPotentialDamage };
}

export interface PoppedOrbEvent {
  id: number;
  kind: ChainOrbKind;
  x: number;
  y: number;
  z: number;
  chainIndex: number;
  damage: number;
}

/** Advance all active chain orbs and emit popped events in exact staggered domino order. */
export function stepChainOrbs(
  orbs: ChainOrb[],
  dt: number,
  arenaRadius: number,
  centerZ = 0,
): PoppedOrbEvent[] {
  const popped: PoppedOrbEvent[] = [];
  for (let i = orbs.length - 1; i >= 0; i--) {
    const o = orbs[i];
    o.age += dt;

    // Pop-out bounce physics onto crisp floating hover height (y = 0.92m)
    if (o.y > 0.92 || o.vy > 0) {
      o.x += o.vx * dt;
      o.z += o.vz * dt;
      o.vy -= 12.5 * dt;
      o.y += o.vy * dt;
      o.vx *= Math.max(0, 1 - dt * 3.2);
      o.vz *= Math.max(0, 1 - dt * 3.2);
      if (o.y <= 0.92 && o.vy < 0) {
        o.y = 0.92;
        o.vy = 0;
        o.vx = 0;
        o.vz = 0;
      }
      const tmp = { x: o.x, z: o.z };
      clampToCircle(tmp, arenaRadius - 0.85, 0, centerZ);
      o.x = tmp.x;
      o.z = tmp.z;
    }

    if (o.state === "queued") {
      o.popDelay -= dt;
      if (o.popDelay <= 0) {
        o.state = "detonated";
        popped.push({
          id: o.id,
          kind: o.kind,
          x: o.x,
          y: o.y,
          z: o.z,
          chainIndex: o.chainIndex,
          damage: o.damage,
        });
        orbs.splice(i, 1);
      }
    } else if (o.age >= o.maxAge) {
      orbs.splice(i, 1);
    }
  }
  return popped;
}

/** Count nearby idle orbs so the HUD can highlight Pulse / Attack when a juicy chain is ready! */
export function countReadyChainOrbs(orbs: ReadonlyArray<ChainOrb>, ox: number, oz: number, radius = 5.4): number {
  let n = 0;
  for (let i = 0; i < orbs.length; i++) {
    const o = orbs[i];
    if (o.state === "idle" && Math.hypot(o.x - ox, o.z - oz) <= radius) {
      n++;
    }
  }
  return n;
}

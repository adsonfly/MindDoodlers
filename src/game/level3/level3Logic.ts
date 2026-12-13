/**
 * Pure, Unit-Testable Gameplay & Boss Logic for Level 3 — The Sleeping Giant (`src/game/level3/level3Logic.ts`).
 *
 * Covers:
 *  - Courtyard Pendulum Relay & Gravity Bridge restoration
 *  - Clockwork Ascent tier tracking, pendulum sweep & gear platform hazard checks
 *  - Sleeping Giant 3-phase boss state machine (Sweep, Fist Slam, Shockwave Ring,
 *    Orbital Gear Drones, Gravity Anchor / Pulse stagger & 2.5x core weak-point damage)
 *  - Level 3 localStorage persistence
 */
import type { GiantBossState, Level3CheckpointId, Level3SaveData } from "./types";

export const LEVEL3_SAVE_KEY = "minddoodlers_level3_save_v1";
export const GIANT_BOSS_MAX_HP = 180;
export const GIANT_ARENA_RADIUS = 14.5;
export const GIANT_CENTER_Z = -3.8;
export const ASCENT_TOTAL_HEIGHT = 24.0;

export const DEFAULT_LEVEL3_SAVE: Level3SaveData = {
  checkpoint: "CP1",
  bestTimeSec: null,
  worldRestored: false,
};

export interface SimpleStorage {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export function loadLevel3Save(storage?: SimpleStorage): Level3SaveData {
  try {
    const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
    const raw = store?.getItem(LEVEL3_SAVE_KEY);
    if (!raw) return { ...DEFAULT_LEVEL3_SAVE };
    const parsed = JSON.parse(raw) as Partial<Level3SaveData>;
    const cp: Level3CheckpointId =
      parsed.checkpoint === "CP3" || parsed.checkpoint === "CP2" ? parsed.checkpoint : "CP1";
    return {
      checkpoint: cp,
      bestTimeSec: typeof parsed.bestTimeSec === "number" && Number.isFinite(parsed.bestTimeSec) ? parsed.bestTimeSec : null,
      worldRestored: Boolean(parsed.worldRestored),
    };
  } catch {
    return { ...DEFAULT_LEVEL3_SAVE };
  }
}

export function saveLevel3Save(data: Level3SaveData, storage?: SimpleStorage): void {
  try {
    const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
    store?.setItem(LEVEL3_SAVE_KEY, JSON.stringify(data));
  } catch {
    // Ignore restricted/offline quota errors
  }
}

export interface CourtyardRelaySpec {
  readonly id: string;
  readonly label: string;
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

export const COURTYARD_RELAYS: readonly CourtyardRelaySpec[] = [
  { id: "relay_west", label: "Activate West Pendulum Relay", x: -9.5, z: 3.5, radius: 2.3 },
  { id: "relay_east", label: "Activate East Pendulum Relay", x: 9.5, z: 3.5, radius: 2.3 },
] as const;

export const TOWER_GATE_POS = { x: 0, z: -24.5, radius: 2.8 } as const;

/** Determine whether the fractured Gravity Bridge to the Clock Tower is fully assembled. */
export function isGravityBridgeRestored(activatedRelays: ReadonlySet<string>): boolean {
  return COURTYARD_RELAYS.every((r) => activatedRelays.has(r.id));
}

export interface AscentPendulumSpec {
  readonly id: string;
  readonly tier: 1 | 2 | 3;
  readonly pivotY: number;
  readonly sweepY: number;
  readonly z: number;
  readonly speed: number;
  readonly phase: number;
  readonly maxAngle: number;
  readonly armLength: number;
}

export const ASCENT_PENDULUMS: readonly AscentPendulumSpec[] = [
  { id: "pend_1", tier: 1, pivotY: 7.4, sweepY: 3.4, z: -2.0, speed: 1.55, phase: 0.0, maxAngle: 0.72, armLength: 4.0 },
  { id: "pend_2", tier: 2, pivotY: 15.2, sweepY: 11.2, z: 1.5, speed: 1.85, phase: 1.6, maxAngle: 0.78, armLength: 4.0 },
  { id: "pend_3", tier: 3, pivotY: 22.8, sweepY: 18.8, z: -1.8, speed: 2.1, phase: 3.1, maxAngle: 0.8, armLength: 4.0 },
] as const;

export function getAscentTierForY(playerY: number): 1 | 2 | 3 {
  if (playerY >= 15.0) return 3;
  if (playerY >= 7.0) return 2;
  return 1;
}

export function computePendulumBobPosition(spec: AscentPendulumSpec, timeSec: number): { x: number; y: number; z: number; angle: number } {
  const angle = Math.sin(timeSec * spec.speed + spec.phase) * spec.maxAngle;
  return {
    x: Math.sin(angle) * spec.armLength,
    y: spec.pivotY - Math.cos(angle) * spec.armLength,
    z: spec.z,
    angle,
  };
}

export function checkPendulumHitPlayer(
  spec: AscentPendulumSpec,
  timeSec: number,
  px: number,
  py: number,
  pz: number,
): boolean {
  const bob = computePendulumBobPosition(spec, timeSec);
  const dx = px - bob.x;
  const dy = py + 0.85 - bob.y;
  const dz = pz - bob.z;
  return Math.hypot(dx, dz) < 1.22 && Math.abs(dy) < 1.15;
}

// =========================================================================
// THE SLEEPING GIANT — 3-PHASE BOSS STATE MACHINE
// =========================================================================

export function createGiantBossState(): GiantBossState {
  return {
    hp: GIANT_BOSS_MAX_HP,
    maxHp: GIANT_BOSS_MAX_HP,
    phase: 1,
    action: "idle",
    actionTimer: 1.35,
    facingYaw: 0,
    staggerTimer: 0,
    coreExposed: 0,
    hitFlashTimer: 0,
    sweepAngle: 0,
    shockwaveRadius: -1,
    shockwaveHitPlayer: false,
    didDamageThisAction: false,
    weightsToDrop: 0,
    weightSpawnTimer: 0,
    drones: [
      { id: 0, angle: 0, radius: 7.4, height: 2.8, x: 7.4, z: GIANT_CENTER_Z, fireTimer: 2.8, telegraphing: false, active: false },
      { id: 1, angle: Math.PI, radius: 7.4, height: 2.8, x: -7.4, z: GIANT_CENTER_Z, fireTimer: 4.5, telegraphing: false, active: false },
    ],
  };
}

export function resolveGiantBossPhase(hp: number): 1 | 2 | 3 {
  if (hp <= 60) return 3;
  if (hp <= 120) return 2;
  return 1;
}

export interface GiantStepEvents {
  playerDamaged: boolean;
  damageReason: string | null;
  spawnWeightAt: { x: number; z: number } | null;
  alertPrompt: string | null;
  phaseChangedTo: 1 | 2 | 3 | null;
}

/**
 * Pure simulation tick for The Sleeping Giant boss fight.
 * Guarantees fair >= 0.6s windup telegraphs before every attack, jumpable shockwave rings,
 * orbital gear drones in Phase 2+, and Gravity Anchor / Pulse staggers.
 */
export function stepGiantBoss(
  boss: GiantBossState,
  dt: number,
  playerX: number,
  playerY: number,
  playerZ: number,
  playerInvuln: boolean,
): GiantStepEvents {
  const events: GiantStepEvents = {
    playerDamaged: false,
    damageReason: null,
    spawnWeightAt: null,
    alertPrompt: null,
    phaseChangedTo: null,
  };

  if (boss.hitFlashTimer > 0) boss.hitFlashTimer = Math.max(0, boss.hitFlashTimer - dt);
  if (boss.action === "defeated") {
    boss.coreExposed = Math.max(0, boss.coreExposed - dt * 1.5);
    boss.shockwaveRadius = -1;
    for (const d of boss.drones) d.active = false;
    return events;
  }

  // Update phase transitions cleanly
  const nextPhase = resolveGiantBossPhase(boss.hp);
  if (nextPhase !== boss.phase) {
    boss.phase = nextPhase;
    events.phaseChangedTo = nextPhase;
    if (nextPhase >= 2) {
      boss.drones[0].active = true;
      boss.drones[1].active = nextPhase === 3;
    }
  }

  const dx = playerX;
  const dz = playerZ - GIANT_CENTER_Z;
  const distToGiant = Math.hypot(dx, dz);
  const angleToPlayer = Math.atan2(dx, dz);

  // Smoothly turn colossal torso toward player except mid-sweep or staggered
  if (boss.action !== "sweep" && boss.action !== "staggered") {
    let diff = angleToPlayer - boss.facingYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    boss.facingYaw += diff * Math.min(1, dt * 3.2);
  }

  // Update orbital Gear Drones (distinct orbiting/area-denial enemy policy in Phase 2+)
  const droneSpeed = boss.phase === 3 ? 0.95 : 0.68;
  for (const drone of boss.drones) {
    if (!drone.active) continue;
    drone.angle += dt * droneSpeed;
    drone.x = Math.sin(drone.angle) * drone.radius;
    drone.z = GIANT_CENTER_Z + Math.cos(drone.angle) * drone.radius;
    if (boss.action !== "staggered") {
      drone.fireTimer -= dt;
      drone.telegraphing = drone.fireTimer <= 0.65 && drone.fireTimer > 0;
      if (drone.fireTimer <= 0) {
        drone.fireTimer = boss.phase === 3 ? 4.4 : 5.6;
        drone.telegraphing = false;
        // Drone drops a targeted clock-weight pulse near player if no other weight is spawning this tick
        if (!events.spawnWeightAt) {
          events.spawnWeightAt = { x: playerX, z: playerZ };
        }
      }
    } else {
      drone.telegraphing = false;
    }
  }

  // Expand active ground shockwave ring (avoidable by jumping y >= 0.72 or dodging!)
  if (boss.shockwaveRadius >= 0) {
    const ringSpeed = boss.phase === 3 ? 11.2 : 9.4;
    boss.shockwaveRadius += ringSpeed * dt;
    if (
      !boss.shockwaveHitPlayer &&
      !playerInvuln &&
      playerY < 0.72 &&
      Math.abs(distToGiant - boss.shockwaveRadius) < 0.85
    ) {
      boss.shockwaveHitPlayer = true;
      events.playerDamaged = true;
      events.damageReason = "Caught by the Giant's Shockwave Ring! Jump over it!";
    }
    if (boss.shockwaveRadius > GIANT_ARENA_RADIUS + 2.5) {
      boss.shockwaveRadius = -1;
    }
  }

  // Core furnace exposure interpolation
  const targetExposure = boss.action === "staggered" ? 1.0 : boss.action === "arm_exposed" ? 0.65 : 0.15;
  boss.coreExposed += (targetExposure - boss.coreExposed) * Math.min(1, dt * 6);

  boss.actionTimer -= dt;

  if (boss.action === "staggered") {
    boss.staggerTimer = Math.max(0, boss.actionTimer);
    events.alertPrompt = "CORE EXPOSED! STRIKE NOW!";
    if (boss.actionTimer <= 0) {
      boss.action = "idle";
      boss.actionTimer = 0.9;
    }
    return events;
  }

  if (boss.action === "idle") {
    if (boss.actionTimer <= 0) {
      boss.didDamageThisAction = false;
      // Pick next telegraphed attack based on phase & distance
      if (boss.phase === 1) {
        if (distToGiant < 7.8) {
          boss.action = "windup_sweep";
          boss.actionTimer = 0.82;
          boss.sweepAngle = angleToPlayer;
        } else {
          boss.action = "windup_slam";
          boss.actionTimer = 0.85;
        }
      } else if (boss.phase === 2) {
        if (distToGiant < 6.8) {
          boss.action = "windup_sweep";
          boss.actionTimer = 0.72;
          boss.sweepAngle = angleToPlayer;
        } else if (boss.shockwaveRadius < 0) {
          boss.action = "windup_ring";
          boss.actionTimer = 0.82;
        } else {
          boss.action = "summon_weights";
          boss.actionTimer = 1.9;
          boss.weightsToDrop = 3;
          boss.weightSpawnTimer = 0.2;
        }
      } else {
        // Phase 3 overdrive combo
        if (boss.shockwaveRadius < 0 && distToGiant > 5.5) {
          boss.action = "windup_ring";
          boss.actionTimer = 0.72;
        } else if (distToGiant < 7.5) {
          boss.action = "windup_sweep";
          boss.actionTimer = 0.65;
          boss.sweepAngle = angleToPlayer;
        } else {
          boss.action = "windup_slam";
          boss.actionTimer = 0.7;
        }
      }
    }
    return events;
  }

  if (boss.action === "windup_sweep") {
    events.alertPrompt = "PENDULUM SWEEP! DODGE BACK!";
    if (boss.actionTimer <= 0) {
      boss.action = "sweep";
      boss.actionTimer = 0.52;
      boss.didDamageThisAction = false;
    }
    return events;
  }

  if (boss.action === "sweep") {
    if (!boss.didDamageThisAction && !playerInvuln && distToGiant < 7.2 && playerY < 1.55) {
      let angDiff = angleToPlayer - boss.sweepAngle;
      while (angDiff > Math.PI) angDiff -= Math.PI * 2;
      while (angDiff < -Math.PI) angDiff += Math.PI * 2;
      if (Math.abs(angDiff) < 1.15) {
        boss.didDamageThisAction = true;
        events.playerDamaged = true;
        events.damageReason = "Swept by the Giant's Pendulum Arm!";
      }
    }
    if (boss.actionTimer <= 0) {
      boss.action = "arm_exposed";
      boss.actionTimer = boss.phase === 3 ? 1.55 : 2.1;
    }
    return events;
  }

  if (boss.action === "windup_slam") {
    events.alertPrompt = "COLOSSUS SLAM! DODGE!";
    if (boss.actionTimer <= 0) {
      boss.action = "slam";
      boss.actionTimer = 0.35;
      boss.didDamageThisAction = false;
      // Trigger falling clock-weight near player on Phase 2/3 slams
      if (boss.phase >= 2) {
        events.spawnWeightAt = { x: playerX, z: playerZ };
      }
    }
    return events;
  }

  if (boss.action === "slam") {
    const slamX = Math.sin(boss.facingYaw) * 6.2;
    const slamZ = GIANT_CENTER_Z + Math.cos(boss.facingYaw) * 6.2;
    if (!boss.didDamageThisAction && !playerInvuln && Math.hypot(playerX - slamX, playerZ - slamZ) < 3.4 && playerY < 1.2) {
      boss.didDamageThisAction = true;
      events.playerDamaged = true;
      events.damageReason = "Crushed by the Sleeping Giant's Slam!";
    }
    if (boss.actionTimer <= 0) {
      boss.action = "arm_exposed";
      boss.actionTimer = boss.phase === 3 ? 1.7 : 2.3;
    }
    return events;
  }

  if (boss.action === "arm_exposed") {
    events.alertPrompt = "WRIST CRYSTAL EXPOSED! ATTACK!";
    if (boss.actionTimer <= 0) {
      boss.action = "idle";
      boss.actionTimer = boss.phase === 3 ? 0.65 : 1.05;
    }
    return events;
  }

  if (boss.action === "windup_ring") {
    events.alertPrompt = "SHOCKWAVE RING! JUMP!";
    if (boss.actionTimer <= 0) {
      boss.action = "shockwave_ring";
      boss.actionTimer = 0.75;
      boss.shockwaveRadius = 2.6;
      boss.shockwaveHitPlayer = false;
    }
    return events;
  }

  if (boss.action === "shockwave_ring") {
    if (boss.actionTimer <= 0) {
      boss.action = "idle";
      boss.actionTimer = boss.phase === 3 ? 0.85 : 1.25;
    }
    return events;
  }

  if (boss.action === "summon_weights") {
    events.alertPrompt = "FALLING CLOCK-WEIGHTS! KEEP MOVING!";
    boss.weightSpawnTimer -= dt;
    if (boss.weightsToDrop > 0 && boss.weightSpawnTimer <= 0) {
      boss.weightsToDrop--;
      boss.weightSpawnTimer = 0.55;
      events.spawnWeightAt = { x: playerX, z: playerZ };
    }
    if (boss.actionTimer <= 0) {
      boss.action = "idle";
      boss.actionTimer = 1.0;
    }
    return events;
  }

  return events;
}

/** Overload the Sleeping Giant via Gravity Anchor Pillar or Gravity Pulse, exposing its Sapphire Heart Core! */
export function staggerGiantBoss(boss: GiantBossState, durationSec = 4.6): boolean {
  if (boss.action === "defeated") return false;
  boss.action = "staggered";
  boss.actionTimer = durationSec;
  boss.staggerTimer = durationSec;
  boss.coreExposed = 1.0;
  boss.hitFlashTimer = 0.22;
  return true;
}

/** Resolve player melee strike against The Sleeping Giant (2.5x critical damage when staggered or wrist exposed!). */
export function strikeGiantBoss(
  boss: GiantBossState,
  playerX: number,
  playerZ: number,
  baseDamage = 12,
): { dealt: number; weakPoint: boolean; defeated: boolean } {
  if (boss.action === "defeated") return { dealt: 0, weakPoint: false, defeated: false };
  const distToGiant = Math.hypot(playerX, playerZ - GIANT_CENTER_Z);
  // Generous melee reach against the massive Colossus chassis & grounded wrist
  if (distToGiant > 7.4) return { dealt: 0, weakPoint: false, defeated: false };

  const weakPoint = boss.action === "staggered" || boss.action === "arm_exposed";
  const mult = boss.action === "staggered" ? 2.5 : boss.action === "arm_exposed" ? 1.65 : 0.75;
  const dealt = Math.max(4, Math.round(baseDamage * mult));
  boss.hp = Math.max(0, boss.hp - dealt);
  boss.hitFlashTimer = 0.16;

  if (boss.hp <= 0) {
    boss.action = "defeated";
    boss.actionTimer = 0;
    return { dealt, weakPoint, defeated: true };
  }
  return { dealt, weakPoint, defeated: false };
}

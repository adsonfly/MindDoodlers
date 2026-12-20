/**
 * Pure, Unit-Testable Gameplay & Boss Logic for Level 4 — The Shattered Rift (`src/game/level4/level4Logic.ts`).
 *
 * Covers:
 *  - Zone 1 (Rift Sky-Isles): 3 Rift Beacons (including 1 inverted-gravity beacon) & Citadel Gate unlock
 *  - Zone 2 (Rift Block-Smash Arena): 3 escalating Candy-Crush waves of Cyan Shards + Gold Nova Prisms + Mirror Clones
 *  - Zone 3 (The Rift Architect): 3-phase boss with pillar-bonk charges, solid Mirror Clones, shield break,
 *    shockwave rings, and Two-Color domino chain payoffs
 *  - localStorage save persistence
 */
import type { ChainOrbKind } from "../chainCombat";
import { clampToCircle, resolveCircleVsAABBs } from "../physics";
import type { BoxCollider, GravityDir } from "../types";
import type { ArchitectBossState, Level4CheckpointId, Level4SaveData, MirrorCloneState } from "./types";

export const LEVEL4_SAVE_KEY = "minddoodlers_level4_save_v1";
export const ARCHITECT_MAX_HP = 220;
export const SANCTUM_ARENA_RADIUS = 14.2;
export const SMASH_ARENA_RADIUS = 11.8;
export const ARCHITECT_COLLISION_RADIUS = 1.9;
export const CLONE_COLLISION_RADIUS = 0.52;
export const SMASH_TOTAL_WAVES = 3;

export const DEFAULT_LEVEL4_SAVE: Level4SaveData = {
  checkpoint: "CP1",
  bestTimeSec: null,
  sagaCompleted: false,
};

export interface SimpleStorage {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export function loadLevel4Save(storage?: SimpleStorage): Level4SaveData {
  try {
    const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
    const raw = store?.getItem(LEVEL4_SAVE_KEY);
    if (!raw) return { ...DEFAULT_LEVEL4_SAVE };
    const parsed = JSON.parse(raw) as Partial<Level4SaveData>;
    const cp: Level4CheckpointId =
      parsed.checkpoint === "CP3" || parsed.checkpoint === "CP2" ? parsed.checkpoint : "CP1";
    return {
      checkpoint: cp,
      bestTimeSec: typeof parsed.bestTimeSec === "number" && Number.isFinite(parsed.bestTimeSec) ? parsed.bestTimeSec : null,
      sagaCompleted: Boolean(parsed.sagaCompleted),
    };
  } catch {
    return { ...DEFAULT_LEVEL4_SAVE };
  }
}

export function saveLevel4Save(data: Level4SaveData, storage?: SimpleStorage): void {
  try {
    const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
    store?.setItem(LEVEL4_SAVE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage restrictions
  }
}

// =========================================================================
// ZONE 1 — RIFT SKY-ISLES BEACONS & GRAVITY FLIP
// =========================================================================
export interface RiftBeaconSpec {
  readonly id: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly requiredGrav: GravityDir;
  readonly radius: number;
}

export const RIFT_BEACONS: readonly RiftBeaconSpec[] = [
  { id: "beacon_west", label: "Ignite West Rift Beacon", x: -9.5, y: 0.9, z: 2.0, requiredGrav: -1, radius: 2.5 },
  { id: "beacon_east", label: "Ignite East Rift Beacon", x: 9.5, y: 0.9, z: 2.0, requiredGrav: -1, radius: 2.5 },
  { id: "beacon_sky", label: "Ignite Sky-Slab Beacon", x: 0, y: 5.8, z: -6.5, requiredGrav: 1, radius: 2.8 },
] as const;

export const RIFT_GATE_POS = { x: 0, z: -16.8, radius: 3.1 } as const;

export const RIFT_GRAV_PADS: ReadonlyArray<{ id: string; x: number; z: number; radius: number; label: string }> = [
  { id: "grav_pad_center", x: 0, z: -2.5, radius: 2.1, label: "Flip Gravity to Sky-Slab" },
  { id: "grav_pad_return", x: 0, z: -10.5, radius: 2.1, label: "Flip Gravity Down" },
];

export function isRiftGateUnlocked(activatedBeacons: ReadonlySet<string>): boolean {
  return RIFT_BEACONS.every((b) => activatedBeacons.has(b.id));
}

// =========================================================================
// ZONE 2 — RIFT BLOCK-SMASH ARENA (Candy-Crush Action Sub-Game)
// =========================================================================
export interface SmashCrystalSpawn {
  kind: ChainOrbKind;
  x: number;
  z: number;
  damage: number;
}

export interface SmashWaveBlueprint {
  wave: number;
  crystals: SmashCrystalSpawn[];
  clones: Array<{ x: number; z: number }>;
  prompt: string;
}

export function getSmashWaveBlueprint(wave: number): SmashWaveBlueprint {
  if (wave === 1) {
    return {
      wave: 1,
      prompt: "Wave 1/3 · Strike or Pulse ONE crystal to chain-smash the cluster!",
      crystals: [
        { kind: "shard", x: -3.2, z: -2.2, damage: 1 },
        { kind: "shard", x: 0, z: -3.0, damage: 1 },
        { kind: "shard", x: 3.2, z: -2.2, damage: 1 },
        { kind: "gear", x: 0, z: -0.2, damage: 2 },
        { kind: "shard", x: -2.2, z: 1.0, damage: 1 },
        { kind: "shard", x: 2.2, z: 1.0, damage: 1 },
      ],
      clones: [],
    };
  }
  if (wave === 2) {
    return {
      wave: 2,
      prompt: "Wave 2/3 · Pop the Gold Nova Prism to shatter the Mirror Clone!",
      crystals: [
        { kind: "gear", x: -3.4, z: -2.8, damage: 2 },
        { kind: "shard", x: -1.1, z: -3.6, damage: 1 },
        { kind: "shard", x: 1.1, z: -3.6, damage: 1 },
        { kind: "gear", x: 3.4, z: -2.8, damage: 2 },
        { kind: "shard", x: -1.8, z: -0.4, damage: 1 },
        { kind: "shard", x: 1.8, z: -0.4, damage: 1 },
        { kind: "gear", x: 0, z: 1.8, damage: 2 },
      ],
      clones: [{ x: 0, z: -2.2 }],
    };
  }
  return {
    wave: 3,
    prompt: "Wave 3/3 · MEGA CHAIN! Detonate the whole dome to unlock the Sanctum!",
    crystals: [
      { kind: "gear", x: -4.2, z: -3.8, damage: 2 },
      { kind: "shard", x: -2.1, z: -4.8, damage: 1 },
      { kind: "gear", x: 0, z: -5.2, damage: 2 },
      { kind: "shard", x: 2.1, z: -4.8, damage: 1 },
      { kind: "gear", x: 4.2, z: -3.8, damage: 2 },
      { kind: "shard", x: -3.0, z: -1.2, damage: 1 },
      { kind: "gear", x: 0, z: -1.6, damage: 2 },
      { kind: "shard", x: 3.0, z: -1.2, damage: 1 },
      { kind: "shard", x: -1.6, z: 1.6, damage: 1 },
      { kind: "shard", x: 1.6, z: 1.6, damage: 1 },
    ],
    clones: [
      { x: -3.6, z: -2.8 },
      { x: 3.6, z: -2.8 },
    ],
  };
}

// =========================================================================
// MIRROR CLONES (Solid AI Actors shared by Smash Arena & Architect Boss)
// =========================================================================
let nextCloneId = 1;

export function spawnMirrorClone(x: number, z: number, hp = 2): MirrorCloneState {
  return {
    id: nextCloneId++,
    x,
    z,
    yaw: 0,
    hp,
    action: "circle",
    timer: 1.0 + (nextCloneId % 3) * 0.35,
    hitFlash: 0,
    didDamage: false,
  };
}

export function stepMirrorClones(
  clones: MirrorCloneState[],
  px: number,
  pz: number,
  playerDodging: boolean,
  dt: number,
  arenaRadius: number,
  colliders?: ReadonlyArray<BoxCollider>,
): { playerHit: boolean; telegraphLabel: string | null } {
  let playerHit = false;
  let telegraphLabel: string | null = null;

  for (let i = clones.length - 1; i >= 0; i--) {
    const c = clones[i];
    if (c.action === "defeated") {
      clones.splice(i, 1);
      continue;
    }
    c.hitFlash = Math.max(0, c.hitFlash - dt);
    c.timer -= dt;

    const dx = px - c.x;
    const dz = pz - c.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    const dirX = dx / dist;
    const dirZ = dz / dist;

    if (c.action === "circle") {
      c.yaw = Math.atan2(dirX, dirZ);
      const strafeDir = c.id % 2 === 0 ? 1 : -1;
      const radial = (dist - 3.6) * 1.1;
      c.x += (dirX * radial - dirZ * strafeDir * 2.6) * dt;
      c.z += (dirZ * radial + dirX * strafeDir * 2.6) * dt;
      if (c.timer <= 0 && dist < 8.5) {
        c.action = "windup_lunge";
        c.timer = 0.6;
        c.didDamage = false;
      }
    } else if (c.action === "windup_lunge") {
      c.yaw = Math.atan2(dirX, dirZ);
      telegraphLabel = "MIRROR CLONE LUNGE — CLASH OR DODGE!";
      if (c.timer <= 0) {
        c.action = "lunge";
        c.timer = 0.34;
      }
    } else if (c.action === "lunge") {
      const move = 10.2 * dt;
      const steps = colliders && colliders.length > 0 ? Math.max(1, Math.ceil(move / 0.35)) : 1;
      const sx = (Math.sin(c.yaw) * move) / steps;
      const sz = (Math.cos(c.yaw) * move) / steps;
      for (let s = 0; s < steps; s++) {
        c.x += sx;
        c.z += sz;
        if (colliders && colliders.length > 0) {
          if (resolveCircleVsAABBs(c, 0, 1.6, CLONE_COLLISION_RADIUS, colliders)) break;
        }
      }
      if (!c.didDamage && !playerDodging && dist < 1.75) {
        c.didDamage = true;
        playerHit = true;
      }
      if (c.timer <= 0) {
        c.action = "circle";
        c.timer = 1.4;
      }
    } else if (c.action === "staggered") {
      if (c.timer <= 0) {
        c.action = "circle";
        c.timer = 0.9;
      }
    }

    if (colliders && colliders.length > 0) {
      resolveCircleVsAABBs(c, 0, 1.6, CLONE_COLLISION_RADIUS, colliders);
    }
    clampToCircle(c, arenaRadius - 0.8);
  }

  return { playerHit, telegraphLabel };
}

// =========================================================================
// ZONE 3 — THE RIFT ARCHITECT (3-Phase Final Boss)
// =========================================================================
export function createArchitectBossState(): ArchitectBossState {
  return {
    x: 0,
    z: -6.2,
    yaw: 0,
    hp: ARCHITECT_MAX_HP,
    maxHp: ARCHITECT_MAX_HP,
    phase: 1,
    action: "idle",
    actionTimer: 1.25,
    cycleCount: 0,
    shieldActive: false,
    coreExposed: 0.25,
    hitFlashTimer: 0,
    didDamageThisAction: false,
    shockwaveRadius: -1,
    shockwaveHitPlayer: false,
    anchorCooldown: 0,
    clones: [],
  };
}

export function resolveArchitectPhase(hp: number, maxHp = ARCHITECT_MAX_HP): 1 | 2 | 3 {
  const ratio = hp / Math.max(1, maxHp);
  if (ratio <= 0.34) return 3;
  if (ratio <= 0.67) return 2;
  return 1;
}

export interface ArchitectStepEvents {
  playerDamaged: boolean;
  damageReason: string | null;
  alertPrompt: string | null;
  phaseChangedTo: 1 | 2 | 3 | null;
  pillarBonk: boolean;
  summonWave: boolean;
}

export function staggerArchitectBoss(boss: ArchitectBossState, durationSec = 4.2): boolean {
  if (boss.action === "defeated") return false;
  boss.action = "staggered";
  boss.actionTimer = durationSec;
  boss.shieldActive = false;
  boss.coreExposed = 1.0;
  boss.hitFlashTimer = 0.22;
  return true;
}

export function stepArchitectBoss(
  boss: ArchitectBossState,
  dt: number,
  px: number,
  py: number,
  pz: number,
  playerInvuln: boolean,
  arenaRadius = SANCTUM_ARENA_RADIUS - 1.2,
  colliders?: ReadonlyArray<BoxCollider>,
): ArchitectStepEvents {
  const events: ArchitectStepEvents = {
    playerDamaged: false,
    damageReason: null,
    alertPrompt: null,
    phaseChangedTo: null,
    pillarBonk: false,
    summonWave: false,
  };

  if (boss.hitFlashTimer > 0) boss.hitFlashTimer = Math.max(0, boss.hitFlashTimer - dt);
  if (boss.anchorCooldown > 0) boss.anchorCooldown = Math.max(0, boss.anchorCooldown - dt);
  if (boss.action === "defeated") {
    boss.shieldActive = false;
    boss.coreExposed = Math.max(0, boss.coreExposed - dt * 1.4);
    boss.shockwaveRadius = -1;
    boss.clones.length = 0;
    return events;
  }

  const nextPhase = resolveArchitectPhase(boss.hp, boss.maxHp);
  if (nextPhase !== boss.phase) {
    boss.phase = nextPhase;
    events.phaseChangedTo = nextPhase;
    if (nextPhase >= 2) {
      boss.shieldActive = true;
      events.summonWave = true;
    }
  }

  // Step active Mirror Clones
  if (boss.clones.length > 0) {
    const cEv = stepMirrorClones(boss.clones, px, pz, playerInvuln, dt, arenaRadius, colliders);
    if (cEv.playerHit) {
      events.playerDamaged = true;
      events.damageReason = "Struck by a Mirror Clone!";
    }
    if (cEv.telegraphLabel && !events.alertPrompt) {
      events.alertPrompt = cEv.telegraphLabel;
    }
  }

  // Expanding Gravity-Shift Shockwave Ring (jumpable y >= 0.72 or dodgeable!)
  if (boss.shockwaveRadius >= 0) {
    const ringSpd = boss.phase === 3 ? 11.4 : 9.6;
    boss.shockwaveRadius += ringSpd * dt;
    const dRing = Math.hypot(px - boss.x, pz - boss.z);
    if (!boss.shockwaveHitPlayer && !playerInvuln && py < 0.72 && Math.abs(dRing - boss.shockwaveRadius) < 0.9) {
      boss.shockwaveHitPlayer = true;
      events.playerDamaged = true;
      events.damageReason = "Caught by the Rift Shockwave! Jump over it!";
    }
    if (boss.shockwaveRadius > arenaRadius + 3.0) {
      boss.shockwaveRadius = -1;
    }
  }

  const targetCore = boss.action === "staggered" ? 1.0 : boss.action === "exposed" ? 0.85 : boss.shieldActive ? 0.1 : 0.35;
  boss.coreExposed += (targetCore - boss.coreExposed) * Math.min(1, dt * 6);

  boss.actionTimer -= dt;
  const dx = px - boss.x;
  const dz = pz - boss.z;
  const dist = Math.hypot(dx, dz) || 0.001;
  const dirX = dx / dist;
  const dirZ = dz / dist;

  if (boss.action === "staggered") {
    events.alertPrompt = "SHIELD SHATTERED — STRIKE THE CORE!";
    if (boss.actionTimer <= 0) {
      boss.action = "idle";
      boss.actionTimer = 0.95;
    }
    return events;
  }

  if (boss.action === "exposed") {
    events.alertPrompt = "CORE EXPOSED — FINISH HIM!";
    if (boss.actionTimer <= 0) {
      boss.action = "idle";
      boss.actionTimer = 0.85;
    }
    return events;
  }

  if (boss.action === "idle") {
    boss.yaw = Math.atan2(dirX, dirZ);
    const moveSpd = boss.phase === 3 ? 3.8 : 2.8;
    if (dist > 4.2) {
      boss.x += dirX * moveSpd * dt;
      boss.z += dirZ * moveSpd * dt;
    }
    if (boss.actionTimer <= 0) {
      boss.didDamageThisAction = false;
      boss.cycleCount++;
      if (boss.phase === 1) {
        if (boss.cycleCount % 2 === 1) {
          boss.action = "windup_slash";
          boss.actionTimer = 0.72;
        } else {
          boss.action = "windup_charge";
          boss.actionTimer = 0.78;
        }
      } else if (boss.phase === 2) {
        const mod = boss.cycleCount % 3;
        if (mod === 1 && boss.clones.length === 0) {
          boss.action = "summon_prisms";
          boss.actionTimer = 0.9;
        } else if (mod === 2 && boss.shockwaveRadius < 0) {
          boss.action = "windup_ring";
          boss.actionTimer = 0.8;
        } else {
          boss.action = "windup_charge";
          boss.actionTimer = 0.72;
        }
      } else {
        const mod = boss.cycleCount % 3;
        if (mod === 1 && boss.shockwaveRadius < 0) {
          boss.action = "windup_ring";
          boss.actionTimer = 0.68;
        } else if (mod === 2) {
          boss.action = "summon_prisms";
          boss.actionTimer = 0.75;
        } else {
          boss.action = "windup_charge";
          boss.actionTimer = 0.66;
        }
      }
    }
  } else if (boss.action === "windup_slash") {
    boss.yaw = Math.atan2(dirX, dirZ);
    events.alertPrompt = "RIFT SLASH — DODGE OR CLASH!";
    if (boss.actionTimer <= 0) {
      boss.action = "slash";
      boss.actionTimer = 0.36;
    }
  } else if (boss.action === "slash") {
    boss.x += dirX * 5.2 * dt;
    boss.z += dirZ * 5.2 * dt;
    if (!boss.didDamageThisAction && !playerInvuln && dist < 3.4) {
      boss.didDamageThisAction = true;
      events.playerDamaged = true;
      events.damageReason = "Sliced by the Rift Architect!";
    }
    if (boss.actionTimer <= 0) {
      boss.action = "exposed";
      boss.actionTimer = 1.85;
    }
  } else if (boss.action === "windup_charge") {
    boss.yaw = Math.atan2(dirX, dirZ);
    events.alertPrompt = "ARCHITECT CHARGE — LURE INTO A PILLAR!";
    if (boss.actionTimer <= 0) {
      boss.action = "charge";
      boss.actionTimer = 0.85;
    }
  } else if (boss.action === "charge") {
    const spd = boss.phase === 3 ? 13.0 : 10.8;
    const total = spd * dt;
    const steps = colliders && colliders.length > 0 ? Math.max(1, Math.ceil(total / 0.35)) : 1;
    const sx = (Math.sin(boss.yaw) * total) / steps;
    const sz = (Math.cos(boss.yaw) * total) / steps;
    let bonked = false;
    for (let s = 0; s < steps; s++) {
      boss.x += sx;
      boss.z += sz;
      if (colliders && colliders.length > 0) {
        if (resolveCircleVsAABBs(boss, 0, 3.8, ARCHITECT_COLLISION_RADIUS, colliders)) {
          bonked = true;
          break;
        }
      }
    }
    if (bonked) {
      staggerArchitectBoss(boss, 3.4);
      events.pillarBonk = true;
      events.alertPrompt = "BONKED ON PILLAR — STRIKE CORE!";
    } else if (!boss.didDamageThisAction && !playerInvuln && dist < 2.8) {
      boss.didDamageThisAction = true;
      events.playerDamaged = true;
      events.damageReason = "Ram-charged by the Rift Architect!";
    }
    if (!bonked && boss.actionTimer <= 0) {
      boss.action = boss.phase === 1 ? "exposed" : "idle";
      boss.actionTimer = boss.phase === 1 ? 1.8 : 1.05;
    }
  } else if (boss.action === "summon_prisms") {
    events.alertPrompt = "POP A NOVA PRISM TO SHATTER CLONES!";
    if (boss.actionTimer <= 0) {
      boss.shieldActive = true;
      events.summonWave = true;
      boss.action = "idle";
      boss.actionTimer = 1.4;
    }
  } else if (boss.action === "windup_ring") {
    events.alertPrompt = "GRAVITY SHOCKWAVE — JUMP!";
    if (boss.actionTimer <= 0) {
      boss.action = "shockwave_ring";
      boss.actionTimer = 0.72;
      boss.shockwaveRadius = 2.4;
      boss.shockwaveHitPlayer = false;
    }
  } else if (boss.action === "shockwave_ring") {
    if (boss.actionTimer <= 0) {
      boss.action = "idle";
      boss.actionTimer = boss.phase === 3 ? 0.85 : 1.25;
    }
  }

  if (colliders && colliders.length > 0) {
    resolveCircleVsAABBs(boss, 0, 3.8, ARCHITECT_COLLISION_RADIUS, colliders);
  }
  clampToCircle(boss, arenaRadius);

  return events;
}

export function strikeArchitectBoss(
  boss: ArchitectBossState,
  px: number,
  pz: number,
  baseDamage = 14,
): { dealt: number; weakPoint: boolean; defeated: boolean } {
  if (boss.action === "defeated") return { dealt: 0, weakPoint: false, defeated: false };
  const dist = Math.hypot(px - boss.x, pz - boss.z);
  if (dist > 5.2) return { dealt: 0, weakPoint: false, defeated: false };

  const weakPoint = boss.action === "staggered" || boss.action === "exposed";
  const mult = boss.action === "staggered" ? 2.4 : boss.action === "exposed" ? 1.55 : boss.shieldActive ? 0.5 : 0.85;
  const dealt = Math.max(4, Math.round(baseDamage * mult));
  boss.hp = Math.max(0, boss.hp - dealt);
  boss.hitFlashTimer = 0.18;

  if (boss.hp <= 0) {
    boss.action = "defeated";
    boss.actionTimer = 0;
    boss.shieldActive = false;
    return { dealt, weakPoint, defeated: true };
  }
  return { dealt, weakPoint, defeated: false };
}

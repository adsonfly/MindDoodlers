/**
 * Level 2 — Pure Combat Logic (Thief Confrontation + 3-Phase Burrow Guardian Boss) & Save Persistence
 * (`src/game/level2/combatLogic.ts`).
 *
 * Pure, deterministic, unit-testable rules:
 *  - Thief Confrontation: 2 readable attack patterns (lunge slash & spinning toss), 3 hits stagger/defeat
 *  - Burrow Guardian Boss:
 *      Phase 1 (100%–70% HP): Ground slam, claw swipe, charge -> missed slam exposes armor weak point
 *      Phase 2 (70%–35% HP): Burrows underground with marked vibration ring + falling boulders -> emerge punish
 *      Phase 3 (35%–0% HP): Aggressive charges -> interactive Gravity Device lifts Boss & exposes core!
 *  - localStorage save/load for Level 2 checkpoints (CP1–CP8) and Level 3 unlock
 */
import { clampToCircle, resolveCircleVsAABBs } from "../physics";
import type { BoxCollider } from "../types";
import type { Level2CheckpointId, Level2SaveData, Level2State } from "./types";

export const HERO_COLLISION_RADIUS = 0.48;
export const THIEF_COLLISION_RADIUS = 0.5;
export const GUARDIAN_COLLISION_RADIUS = 2.4;
export const GUARDIAN_OBSTACLE_RADIUS = 1.95;
export const NPC_COLLISION_RADIUS = 0.46;
export const GIANT_COLLISION_RADIUS = 2.88;

export const SAVE_STORAGE_KEY = "minddoodlers_level2_save_v1";

export const DEFAULT_LEVEL2_SAVE: Level2SaveData = {
  level: 2,
  checkpoint: "CP1",
  state: "LEVEL2_INTRO",
  playerHp: 5,
  coreRecovered: false,
  bossDefeated: false,
  thiefDefeated: false,
  bossIntroSeen: false,
  theftSeen: false,
  level3Unlocked: false,
  bestTimeSec: null,
};

export function loadLevel2Save(storage?: Pick<Storage, "getItem">): Level2SaveData {
  try {
    const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
    if (!store) return { ...DEFAULT_LEVEL2_SAVE };
    const raw = store.getItem(SAVE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LEVEL2_SAVE };
    const parsed = JSON.parse(raw) as Partial<Level2SaveData>;
    return { ...DEFAULT_LEVEL2_SAVE, ...parsed, level: 2 };
  } catch {
    return { ...DEFAULT_LEVEL2_SAVE };
  }
}

export function persistLevel2Save(data: Level2SaveData, storage?: Pick<Storage, "setItem">): void {
  try {
    const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
    if (!store) return;
    store.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

// CP1 spans the town and the first stretch of tunnel. Do not rewind the
// player to the theft after the drop, or send a new run to an old boss.
export function retryState(state: Level2State, checkpoint: Level2CheckpointId): Level2State {
  if (state === "TOWN_EXPLORE" || state === "TOWN_CHASE" || state === "SLIDE_CHASE") return state;
  return getResumeStateForCheckpoint(checkpoint);
}

export function getResumeStateForCheckpoint(cp: Level2CheckpointId): Level2State {
  switch (cp) {
    case "CP1":
      return "TOWN_CHASE";
    case "CP2":
    case "CP3":
    case "CP4":
      return "SLIDE_CHASE";
    case "CP5":
      return "THIEF_COMBAT";
    case "CP6":
      return "BOSS_COMBAT";
    case "CP7":
      return "CORE_RECOVERY";
    case "CP8":
      return "LEVEL2_COMPLETE";
  }
}

// =========================================================================
// THIEF CONFRONTATION (Scene C — 3 hits stagger & defeat non-lethally)
// =========================================================================
export type ThiefCombatAction = "circle" | "windup_lunge" | "lunge" | "windup_spin" | "spin" | "staggered" | "defeated";

export interface ThiefCombatState {
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  action: ThiefCombatAction;
  timer: number;
  patternIndex: number;
  hitFlash: number;
  attackHitApplied: boolean;
}

export function createThiefCombatState(): ThiefCombatState {
  return {
    x: 0,
    z: -4.8,
    yaw: 0,
    hp: 3,
    maxHp: 3,
    action: "circle",
    timer: 1.1,
    patternIndex: 0,
    hitFlash: 0,
    attackHitApplied: false,
  };
}

export interface CombatStepEvents {
  playerHit: boolean;
  enemyHit: boolean;
  enemyDefeated: boolean;
  telegraphLabel: string | null;
  spawnFallingStone?: [number, number];
  pillarBonk?: boolean;
}

export function stepThiefCombat(
  thief: ThiefCombatState,
  playerPos: { x: number; z: number },
  playerDodging: boolean,
  dt: number,
  arenaRadius = 10.5,
  colliders?: ReadonlyArray<BoxCollider>,
): CombatStepEvents {
  const events: CombatStepEvents = {
    playerHit: false,
    enemyHit: false,
    enemyDefeated: false,
    telegraphLabel: null,
  };
  if (thief.action === "defeated") return events;

  thief.hitFlash = Math.max(0, thief.hitFlash - dt);
  thief.timer -= dt;

  const dx = playerPos.x - thief.x;
  const dz = playerPos.z - thief.z;
  const dist = Math.hypot(dx, dz) || 0.001;
  const dirX = dx / dist;
  const dirZ = dz / dist;

  if (thief.action === "circle") {
    thief.yaw = Math.atan2(dirX, dirZ);
    // Strafe around the player keeping 3.8m distance
    const desired = 3.8;
    const radial = (dist - desired) * 1.4;
    const strafe = (thief.patternIndex % 2 === 0 ? 1 : -1) * 3.1;
    thief.x += (dirX * radial - dirZ * strafe) * dt;
    thief.z += (dirZ * radial + dirX * strafe) * dt;
    if (thief.timer <= 0) {
      thief.attackHitApplied = false;
      thief.action = thief.patternIndex % 2 === 0 ? "windup_lunge" : "windup_spin";
      thief.timer = 0.62;
      thief.patternIndex++;
    }
  } else if (thief.action === "windup_lunge") {
    thief.yaw = Math.atan2(dirX, dirZ);
    events.telegraphLabel = "THIEF LUNGE — DODGE!";
    if (thief.timer <= 0) {
      thief.action = "lunge";
      thief.timer = 0.38;
    }
  } else if (thief.action === "lunge") {
    const totalMove = 11.5 * dt;
    const steps = colliders && colliders.length > 0 ? Math.max(1, Math.ceil(totalMove / 0.35)) : 1;
    const sx = (Math.sin(thief.yaw) * totalMove) / steps;
    const sz = (Math.cos(thief.yaw) * totalMove) / steps;
    for (let s = 0; s < steps; s++) {
      thief.x += sx;
      thief.z += sz;
      if (colliders && colliders.length > 0) {
        if (resolveCircleVsAABBs(thief, 0, 1.58, THIEF_COLLISION_RADIUS, colliders)) break;
      }
    }
    if (!thief.attackHitApplied && dist < 1.85 && !playerDodging) {
      thief.attackHitApplied = true;
      events.playerHit = true;
    }
    if (thief.timer <= 0) {
      thief.action = "circle";
      thief.timer = 1.25;
    }
  } else if (thief.action === "windup_spin") {
    thief.yaw = Math.atan2(dirX, dirZ);
    events.telegraphLabel = "SPINNING STRIKE — BACK OFF!";
    if (thief.timer <= 0) {
      thief.action = "spin";
      thief.timer = 0.48;
    }
  } else if (thief.action === "spin") {
    thief.yaw += dt * 14.0;
    thief.x += dirX * 4.5 * dt;
    thief.z += dirZ * 4.5 * dt;
    if (!thief.attackHitApplied && dist < 2.25 && !playerDodging) {
      thief.attackHitApplied = true;
      events.playerHit = true;
    }
    if (thief.timer <= 0) {
      thief.action = "circle";
      thief.timer = 1.35;
    }
  } else if (thief.action === "staggered") {
    if (thief.timer <= 0) {
      thief.action = "circle";
      thief.timer = 0.9;
    }
  }

  // Resolve against solid bunker obstacles and circular arena wall
  if (colliders && colliders.length > 0) {
    resolveCircleVsAABBs(thief, 0, 1.58, THIEF_COLLISION_RADIUS, colliders);
  }
  clampToCircle(thief, arenaRadius);

  return events;
}

export function applyPlayerHitToThief(
  thief: ThiefCombatState,
  playerPos: { x: number; z: number },
  colliders?: ReadonlyArray<BoxCollider>,
  arenaRadius = 10.5,
): boolean {
  if (thief.action === "defeated" || thief.hitFlash > 0.08) return false;
  const dx = thief.x - playerPos.x;
  const dz = thief.z - playerPos.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 3.15) return false;

  // Physical recoil knockback away from hero strike
  const nx = dist > 0.01 ? dx / dist : 0;
  const nz = dist > 0.01 ? dz / dist : -1;
  thief.x += nx * 0.95;
  thief.z += nz * 0.95;
  if (colliders && colliders.length > 0) {
    resolveCircleVsAABBs(thief, 0, 1.58, THIEF_COLLISION_RADIUS, colliders);
  }
  clampToCircle(thief, arenaRadius);

  thief.hp = Math.max(0, thief.hp - 1);
  thief.hitFlash = 0.35;
  if (thief.hp <= 0) {
    thief.action = "defeated";
    thief.timer = 0;
  } else {
    thief.action = "staggered";
    thief.timer = 0.65;
  }
  return true;
}

/**
 * Gravity Pulse shockwave against the Masked Thief:
 * Wide 6.8m radius pushes him back, interrupts attacks, staggers him, and deals 1 hit!
 */
export function applyGravityPulseToThief(
  thief: ThiefCombatState,
  playerPos: { x: number; z: number },
  arenaRadius = 10.5,
  colliders?: ReadonlyArray<BoxCollider>,
): { hit: boolean; defeated: boolean } {
  if (thief.action === "defeated") return { hit: false, defeated: false };
  const dx = thief.x - playerPos.x;
  const dz = thief.z - playerPos.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 6.8) return { hit: false, defeated: false };

  // Knock Thief back cleanly away from player
  const nx = dist > 0.01 ? dx / dist : 0;
  const nz = dist > 0.01 ? dz / dist : -1;
  thief.x += nx * 2.4;
  thief.z += nz * 2.4;
  if (colliders && colliders.length > 0) {
    resolveCircleVsAABBs(thief, 0, 1.58, THIEF_COLLISION_RADIUS, colliders);
  }
  clampToCircle(thief, arenaRadius);

  thief.hp = Math.max(0, thief.hp - 1);
  thief.hitFlash = 0.4;
  thief.attackHitApplied = true;
  if (thief.hp <= 0) {
    thief.action = "defeated";
    thief.timer = 0;
    return { hit: true, defeated: true };
  }
  thief.action = "staggered";
  thief.timer = 0.95;
  return { hit: true, defeated: false };
}

// =========================================================================
// BURROW GUARDIAN BOSS (Scene D — 3 Distinct Phases, 120 Max HP)
// =========================================================================
export type BossAction =
  | "idle"
  | "windup_slam"
  | "slam"
  | "windup_swipe"
  | "swipe"
  | "windup_charge"
  | "charge"
  | "exposed"
  | "burrow_down"
  | "burrow_track"
  | "burrow_emerge"
  | "levitated"
  | "defeated";

export interface BossState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  action: BossAction;
  timer: number;
  cycleCount: number;
  hitFlash: number;
  attackHitApplied: boolean;
  /** Marked ground coordinates where the Guardian will emerge in Phase 2 */
  burrowTargetX: number;
  burrowTargetZ: number;
  /** Armor openness 0..1 (1 = core clearly glowing & vulnerable!) */
  armorOpen: number;
  /** Gravity device readiness in Phase 3 */
  gravityDeviceCooldown: number;
  fallingStoneTimer: number;
}

export function createBossState(): BossState {
  return {
    x: 0,
    y: 0,
    z: -6.5,
    yaw: 0,
    hp: 120,
    maxHp: 120,
    phase: 1,
    action: "idle",
    timer: 1.2,
    cycleCount: 0,
    hitFlash: 0,
    attackHitApplied: false,
    burrowTargetX: 0,
    burrowTargetZ: 0,
    armorOpen: 0,
    gravityDeviceCooldown: 0,
    fallingStoneTimer: 0,
  };
}

export function computeBossPhase(hp: number, maxHp: number): 1 | 2 | 3 {
  const ratio = hp / Math.max(1, maxHp);
  if (ratio > 0.7) return 1;
  if (ratio > 0.35) return 2;
  return 3;
}

export function isBossInCentralArena(boss: BossState): boolean {
  return Math.hypot(boss.x, boss.z) < 7.2 && boss.action !== "burrow_down" && boss.action !== "burrow_track";
}

/**
 * Trigger an interactive Gravity Device (Phase 3 counterattack, also grants brief stun in Phase 1/2 if boss is central).
 */
export function triggerGravityDeviceOnBoss(boss: BossState): boolean {
  if (boss.action === "defeated" || boss.action === "levitated" || boss.gravityDeviceCooldown > 0) return false;
  if (!isBossInCentralArena(boss)) return false;

  boss.action = "levitated";
  boss.timer = 4.2;
  boss.armorOpen = 1;
  boss.gravityDeviceCooldown = 7.5;
  boss.attackHitApplied = false;
  return true;
}

export function stepBossCombat(
  boss: BossState,
  playerPos: { x: number; z: number; y: number },
  playerDodging: boolean,
  dt: number,
  arenaRadius = 11.2,
  colliders?: ReadonlyArray<BoxCollider>,
): CombatStepEvents {
  const events: CombatStepEvents = {
    playerHit: false,
    enemyHit: false,
    enemyDefeated: false,
    telegraphLabel: null,
  };
  if (boss.action === "defeated") {
    boss.y = Math.max(0, boss.y - dt * 5);
    boss.armorOpen = Math.max(0, boss.armorOpen - dt * 1.5);
    return events;
  }

  boss.phase = computeBossPhase(boss.hp, boss.maxHp);
  boss.hitFlash = Math.max(0, boss.hitFlash - dt);
  boss.gravityDeviceCooldown = Math.max(0, boss.gravityDeviceCooldown - dt);
  boss.timer -= dt;

  const dx = playerPos.x - boss.x;
  const dz = playerPos.z - boss.z;
  const dist = Math.hypot(dx, dz) || 0.001;
  const dirX = dx / dist;
  const dirZ = dz / dist;

  // Smooth armor open / height animation
  const targetArmor = boss.action === "exposed" || boss.action === "levitated" ? 1 : 0;
  boss.armorOpen += (targetArmor - boss.armorOpen) * Math.min(1, dt * 6);
  const targetY =
    boss.action === "levitated"
      ? 2.4
      : boss.action === "burrow_track"
        ? -3.4
        : boss.action === "burrow_down"
          ? -2.8
          : 0;
  boss.y += (targetY - boss.y) * Math.min(1, dt * 6.5);

  if (boss.action === "idle") {
    boss.yaw = Math.atan2(dirX, dirZ);
    // Stalk toward player / central arena
    const moveSpeed = boss.phase === 3 ? 3.8 : 2.6;
    if (dist > 3.2) {
      boss.x += dirX * moveSpeed * dt;
      boss.z += dirZ * moveSpeed * dt;
    }
    if (boss.phase === 3 && isBossInCentralArena(boss) && boss.gravityDeviceCooldown <= 0) {
      events.telegraphLabel = "ACTIVATE GRAVITY DEVICE!";
    }
    if (boss.timer <= 0) {
      boss.attackHitApplied = false;
      boss.cycleCount++;
      if (boss.phase === 1) {
        const mod = boss.cycleCount % 3;
        if (mod === 1) {
          boss.action = "windup_slam";
          boss.timer = 0.85;
        } else if (mod === 2) {
          boss.action = "windup_swipe";
          boss.timer = 0.65;
        } else {
          boss.action = "windup_charge";
          boss.timer = 0.78;
        }
      } else if (boss.phase === 2) {
        if (boss.cycleCount % 2 === 1) {
          boss.action = "burrow_down";
          boss.timer = 0.7;
          boss.fallingStoneTimer = 0.4;
        } else {
          boss.action = "windup_slam";
          boss.timer = 0.8;
        }
      } else {
        // Phase 3: aggressive charges & slams through center arena so Gravity Devices shine!
        if (boss.cycleCount % 2 === 1) {
          boss.action = "windup_charge";
          boss.timer = 0.68;
        } else {
          boss.action = "windup_slam";
          boss.timer = 0.72;
        }
      }
    }
  } else if (boss.action === "windup_slam") {
    boss.yaw = Math.atan2(dirX, dirZ);
    events.telegraphLabel = "GROUND SLAM — DODGE OR JUMP!";
    if (boss.timer <= 0) {
      boss.action = "slam";
      boss.timer = 0.35;
    }
  } else if (boss.action === "slam") {
    if (!boss.attackHitApplied && dist < 4.1 && playerPos.y < 0.7 && !playerDodging) {
      boss.attackHitApplied = true;
      events.playerHit = true;
    }
    if (boss.timer <= 0) {
      // Missed heavy slam opens armor briefly!
      boss.action = "exposed";
      boss.timer = 2.6;
    }
  } else if (boss.action === "windup_swipe") {
    boss.yaw = Math.atan2(dirX, dirZ);
    events.telegraphLabel = "CLAW SWIPE — DODGE!";
    if (boss.timer <= 0) {
      boss.action = "swipe";
      boss.timer = 0.35;
    }
  } else if (boss.action === "swipe") {
    boss.x += Math.sin(boss.yaw) * 4.2 * dt;
    boss.z += Math.cos(boss.yaw) * 4.2 * dt;
    if (!boss.attackHitApplied && dist < 3.4 && !playerDodging) {
      boss.attackHitApplied = true;
      events.playerHit = true;
    }
    if (boss.timer <= 0) {
      boss.action = "idle";
      boss.timer = 0.95;
    }
  } else if (boss.action === "windup_charge") {
    boss.yaw = Math.atan2(dirX, dirZ);
    events.telegraphLabel = boss.phase === 3 ? "CHARGE — LURE TO CENTER & GRAVITY PULSE!" : "GUARDIAN CHARGE — SIDESTEP!";
    if (boss.timer <= 0) {
      boss.action = "charge";
      boss.timer = 0.85;
    }
  } else if (boss.action === "charge") {
    const spd = boss.phase === 3 ? 12.2 : 10.2;
    const totalMove = spd * dt;
    const steps = colliders && colliders.length > 0 ? Math.max(1, Math.ceil(totalMove / 0.35)) : 1;
    const sx = (Math.sin(boss.yaw) * totalMove) / steps;
    const sz = (Math.cos(boss.yaw) * totalMove) / steps;
    let chargeBonked = false;
    for (let s = 0; s < steps; s++) {
      boss.x += sx;
      boss.z += sz;
      if (colliders && colliders.length > 0) {
        if (resolveCircleVsAABBs(boss, 0, 3.6, GUARDIAN_OBSTACLE_RADIUS, colliders)) {
          chargeBonked = true;
          break;
        }
      }
    }
    if (chargeBonked) {
      boss.action = "exposed";
      boss.timer = 2.2;
      boss.armorOpen = Math.max(boss.armorOpen, 0.35);
      events.pillarBonk = true;
      events.telegraphLabel = "STUNNED ON PILLAR — STRIKE CORE!";
    } else if (!boss.attackHitApplied && dist < 2.6 && !playerDodging) {
      boss.attackHitApplied = true;
      events.playerHit = true;
    }
    if (!chargeBonked && boss.timer <= 0) {
      boss.action = boss.phase === 1 ? "exposed" : "idle";
      boss.timer = boss.phase === 1 ? 2.1 : 1.1;
    }
  } else if (boss.action === "exposed") {
    events.telegraphLabel = "ARMOR OPEN — STRIKE WEAK POINT!";
    if (boss.timer <= 0) {
      boss.action = "idle";
      boss.timer = 1.0;
    }
  } else if (boss.action === "burrow_down") {
    events.telegraphLabel = "GUARDIAN BURROWING — STAY MOVING!";
    if (boss.timer <= 0) {
      boss.action = "burrow_track";
      boss.timer = 2.0;
      boss.burrowTargetX = playerPos.x;
      boss.burrowTargetZ = playerPos.z;
    }
  } else if (boss.action === "burrow_track") {
    events.telegraphLabel = "WATCH THE CRACKS — MOVE AWAY!";
    // Track player slowly for the first 1.1s, then lock target for 0.9s fair dodge window
    if (boss.timer > 0.9) {
      boss.burrowTargetX += (playerPos.x - boss.burrowTargetX) * Math.min(1, dt * 3.2);
      boss.burrowTargetZ += (playerPos.z - boss.burrowTargetZ) * Math.min(1, dt * 3.2);
    }
    boss.x = boss.burrowTargetX;
    boss.z = boss.burrowTargetZ;

    // Periodic falling ceiling stone warning in Phase 2
    boss.fallingStoneTimer -= dt;
    if (boss.fallingStoneTimer <= 0) {
      boss.fallingStoneTimer = 0.72;
      events.spawnFallingStone = [
        playerPos.x + Math.sin(boss.cycleCount * 2.1 + boss.timer * 4) * 2.4,
        playerPos.z + Math.cos(boss.cycleCount * 1.7 + boss.timer * 3) * 2.4,
      ];
    }
    if (boss.timer <= 0) {
      boss.action = "burrow_emerge";
      boss.timer = 0.45;
      boss.attackHitApplied = false;
    }
  } else if (boss.action === "burrow_emerge") {
    const dEmerg = Math.hypot(playerPos.x - boss.burrowTargetX, playerPos.z - boss.burrowTargetZ);
    if (!boss.attackHitApplied && dEmerg < 2.9 && !playerDodging) {
      boss.attackHitApplied = true;
      events.playerHit = true;
    }
    if (boss.timer <= 0) {
      // Emerging exposes armor for player counterattack!
      boss.action = "exposed";
      boss.timer = 2.7;
    }
  } else if (boss.action === "levitated") {
    boss.yaw += dt * 2.2;
    events.telegraphLabel = "CORE EXPOSED — ATTACK NOW!";
    if (boss.timer <= 0) {
      boss.action = "idle";
      boss.timer = 1.25;
    }
  }

  // Solid obstacle collision when above ground (skip closed boss gate jamb/door inside tunnel mouth)
  if (
    colliders &&
    colliders.length > 0 &&
    boss.action !== "burrow_down" &&
    boss.action !== "burrow_track"
  ) {
    const hitObstacle = resolveCircleVsAABBs(boss, 0, 3.6, GUARDIAN_OBSTACLE_RADIUS, colliders);
    if (hitObstacle && boss.action === "charge") {
      // Slamming headfirst into a bunker pillar stuns the Guardian & opens its armor!
      boss.action = "exposed";
      boss.timer = 2.2;
      boss.armorOpen = Math.max(boss.armorOpen, 0.35);
      events.pillarBonk = true;
      events.telegraphLabel = "STUNNED ON PILLAR — STRIKE CORE!";
    }
  }

  // Clamp inside circular arena
  clampToCircle(boss, arenaRadius);

  return events;
}

export function applyPlayerHitToBoss(
  boss: BossState,
  playerPos: { x: number; z: number },
  isGravityStrike = false,
): { dealt: number; weakPoint: boolean; defeated: boolean } {
  if (boss.action === "defeated" || boss.action === "burrow_down" || boss.action === "burrow_track") {
    return { dealt: 0, weakPoint: false, defeated: false };
  }
  const dist = Math.hypot(playerPos.x - boss.x, playerPos.z - boss.z);
  const reach = isGravityStrike ? 7.2 : boss.action === "levitated" ? 4.8 : 4.0;
  if (dist > reach) return { dealt: 0, weakPoint: false, defeated: false };

  const weakPoint = boss.action === "exposed" || boss.action === "levitated";
  let dealt = 0;
  if (boss.action === "levitated") {
    dealt = isGravityStrike ? 26 : 18;
  } else if (boss.action === "exposed") {
    dealt = isGravityStrike ? 20 : 14;
  } else if (boss.phase < 3) {
    // Glancing rock-armor hit still gives tactile feedback, while weak point deals 3.5x
    dealt = 4;
  } else {
    // Phase 3 heavy armor encourages Gravity Device levitation (still deals chip 3 damage so never soft-locks)
    dealt = isGravityStrike ? 8 : 3;
  }

  boss.hp = Math.max(0, boss.hp - dealt);
  boss.hitFlash = 0.25;
  boss.phase = computeBossPhase(boss.hp, boss.maxHp);
  const defeated = boss.hp <= 0;
  if (defeated) {
    boss.action = "defeated";
    boss.timer = 0;
  }
  return { dealt, weakPoint, defeated };
}

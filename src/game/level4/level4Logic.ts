/**
 * Pure, Unit-Testable Logic for Level 4 — Collapse of the Sky Citadel (`src/game/level4/level4Logic.ts`).
 *
 * Covers:
 *  - Act 1 (Sky-Bridge Storm Chase): 176m crumbling sky-bridge, Rift Storm Wall, 3 Crystal Barrier Gates
 *    (Candy-Crush chain blast openings), lane blocks, jumpable sweepers, and auto-framed Sky-Arc boost ring.
 *  - Act 2 (Rising Prism Elevator): 3 escalating waves of Two-Color Prisms + hovering Rift Drones.
 *  - Act 3 (The World-Eater Crown): 3-phase celestial crown boss with sweeping laser beams, Prism Rain
 *    shield-breaks, Skyfall Slam shockwaves, Sky-Pylon overloads, and blazing exposed-core combos.
 */
import type { ChainOrbKind } from "../chainCombat";
import { clampToCircle } from "../physics";
import type { CrownBossState, Level4CheckpointId, Level4SaveData, RiftDroneState } from "./types";

export const LEVEL4_SAVE_KEY = "minddoodlers_level4_save_v2";
export const CHASE_LENGTH = 176;
export const CHASE_HALF_WIDTH = 5.1;
export const CHASE_LANES: readonly number[] = [-3.0, 0, 3.0];

export const ELEVATOR_RADIUS = 12.2;
export const ELEVATOR_TOTAL_WAVES = 3;
export const DRONE_COLLISION_RADIUS = 0.65;

export const SANCTUM_ARENA_RADIUS = 14.2;
export const CROWN_MAX_HP = 240;
export const CROWN_COLLISION_RADIUS = 2.15;
export const CROWN_BEAM_LENGTH = 14.2;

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
// ACT 1 — THE SHATTERING SKY-BRIDGE (STORM CHASE + CHAIN GATES)
// =========================================================================
export interface ChaseGateSpec {
  readonly id: string;
  readonly z: number;
  readonly label: string;
}

export const CHASE_GATES: readonly ChaseGateSpec[] = [
  { id: "gate_1", z: -46, label: "Shatter First Crystal Gate!" },
  { id: "gate_2", z: -98, label: "Shatter Twin Crystal Gate!" },
  { id: "gate_3", z: -148, label: "Shatter Citadel Lock Gate!" },
] as const;

export const SKY_ARC_BOOST = {
  startZ: -68,
  endZ: -84,
  apexY: 4.8,
} as const;

export interface ChaseObstacleSpec {
  readonly id: string;
  readonly kind: "sweeper" | "block";
  readonly z: number;
  /** Blocked lane indices (0 = left -3, 1 = center 0, 2 = right +3). Empty for full-width sweeper. */
  readonly lanes: readonly number[];
  readonly label?: string;
}

export const CHASE_OBSTACLES: readonly ChaseObstacleSpec[] = [
  { id: "obs_1", kind: "sweeper", z: -18, lanes: [0, 1, 2], label: "JUMP!" },
  { id: "obs_2", kind: "block", z: -32, lanes: [1], label: "DODGE!" },
  { id: "obs_3", kind: "block", z: -58, lanes: [0, 2], label: "CENTER!" },
  // -68 to -84 is the cinematic Sky-Arc Boost Tunnel!
  { id: "obs_4", kind: "sweeper", z: -88, lanes: [0, 1, 2], label: "JUMP!" },
  { id: "obs_5", kind: "block", z: -112, lanes: [0, 1], label: "RIGHT!" },
  { id: "obs_6", kind: "block", z: -124, lanes: [1, 2], label: "LEFT!" },
  { id: "obs_7", kind: "sweeper", z: -135, lanes: [0, 1, 2], label: "JUMP!" },
  { id: "obs_8", kind: "block", z: -160, lanes: [0], label: "DODGE!" },
] as const;

export function getChaseProgress(playerZ: number): number {
  return Math.max(0, Math.min(1, -playerZ / CHASE_LENGTH));
}

export function stepStormWall(
  stormZ: number,
  playerZ: number,
  dt: number,
  chaseActive: boolean,
): { stormZ: number; caught: boolean; gap: number } {
  if (!chaseActive) {
    return { stormZ, caught: false, gap: stormZ - playerZ };
  }
  const progress = getChaseProgress(playerZ);
  // Base chase speed rises with progress, with gentle rubber-banding if player falls way behind or sprints way ahead
  let speed = 5.4 + progress * 2.2;
  const gapNow = stormZ - playerZ;
  if (gapNow > 24) {
    speed += Math.min(6.5, (gapNow - 24) * 0.45);
  }
  const nextStormZ = stormZ - speed * dt;
  const nextGap = nextStormZ - playerZ;
  return {
    stormZ: nextStormZ,
    caught: nextGap <= 0.85,
    gap: Math.max(0, nextGap),
  };
}

/** Smooth parabolic arc height when riding the Sky-Arc Boost Tunnel (-68 -> -84). */
export function sampleSkyArcHeight(z: number): number {
  if (z > SKY_ARC_BOOST.startZ || z < SKY_ARC_BOOST.endZ) return 0;
  const t = (SKY_ARC_BOOST.startZ - z) / (SKY_ARC_BOOST.startZ - SKY_ARC_BOOST.endZ);
  return Math.sin(t * Math.PI) * SKY_ARC_BOOST.apexY;
}

export function checkChaseObstacleHit(
  obs: ChaseObstacleSpec,
  playerX: number,
  playerY: number,
  playerZ: number,
): boolean {
  if (Math.abs(playerZ - obs.z) > 0.95) return false;
  if (obs.kind === "sweeper") {
    return playerY < 0.92;
  }
  // Lane block
  for (let i = 0; i < obs.lanes.length; i++) {
    const laneX = CHASE_LANES[obs.lanes[i]];
    if (Math.abs(playerX - laneX) < 1.32 && playerY < 2.2) {
      return true;
    }
  }
  return false;
}

// =========================================================================
// ACT 2 — THE RISING PRISM ELEVATOR (3-WAVE CHAIN-SMASH + RIFT DRONES)
// =========================================================================
export interface ElevatorCrystalSpawn {
  kind: ChainOrbKind;
  x: number;
  z: number;
  damage: number;
}

export interface ElevatorWaveBlueprint {
  wave: number;
  prompt: string;
  crystals: ElevatorCrystalSpawn[];
  drones: Array<{ angle: number; radius: number; hp: number }>;
}

export function getElevatorWaveBlueprint(wave: number): ElevatorWaveBlueprint {
  if (wave === 1) {
    return {
      wave: 1,
      prompt: "Wave 1 · Smash the Cyan & Gold Prisms!",
      crystals: [
        { kind: "shard", x: -3.8, z: -2.0, damage: 10 },
        { kind: "shard", x: -1.9, z: -3.1, damage: 10 },
        { kind: "gear", x: 0.0, z: -3.5, damage: 16 },
        { kind: "shard", x: 1.9, z: -3.1, damage: 10 },
        { kind: "shard", x: 3.8, z: -2.0, damage: 10 },
        { kind: "gear", x: 0.0, z: -1.1, damage: 14 },
        { kind: "shard", x: -2.2, z: -0.4, damage: 10 },
        { kind: "shard", x: 2.2, z: -0.4, damage: 10 },
      ],
      drones: [{ angle: -Math.PI * 0.35, radius: 6.4, hp: 2 }],
    };
  }
  if (wave === 2) {
    return {
      wave: 2,
      prompt: "Wave 2 · Rift Drones Closing In — Chain Them!",
      crystals: [
        { kind: "shard", x: -5.4, z: -0.8, damage: 10 },
        { kind: "gear", x: -3.4, z: -2.8, damage: 16 },
        { kind: "shard", x: -1.6, z: -4.2, damage: 10 },
        { kind: "gear", x: 0.0, z: -2.4, damage: 18 },
        { kind: "shard", x: 1.6, z: -4.2, damage: 10 },
        { kind: "gear", x: 3.4, z: -2.8, damage: 16 },
        { kind: "shard", x: 5.4, z: -0.8, damage: 10 },
        { kind: "shard", x: -2.4, z: 1.6, damage: 10 },
        { kind: "shard", x: 2.4, z: 1.6, damage: 10 },
      ],
      drones: [
        { angle: 0.8, radius: 7.4, hp: 2 },
        { angle: 2.35, radius: 7.4, hp: 2 },
      ],
    };
  }
  return {
    wave: 3,
    prompt: "Final Wave · MEGA CHAIN Through the Storm Dome!",
    crystals: [
      { kind: "gear", x: 0, z: -2.0, damage: 22 },
      { kind: "shard", x: -2.2, z: -2.0, damage: 10 },
      { kind: "shard", x: 2.2, z: -2.0, damage: 10 },
      { kind: "shard", x: -4.2, z: -2.8, damage: 10 },
      { kind: "shard", x: 4.2, z: -2.8, damage: 10 },
      { kind: "gear", x: 0, z: -4.8, damage: 20 },
      { kind: "shard", x: -2.5, z: -5.2, damage: 10 },
      { kind: "shard", x: 2.5, z: -5.2, damage: 10 },
      { kind: "gear", x: -4.0, z: 0.8, damage: 16 },
      { kind: "gear", x: 4.0, z: 0.8, damage: 16 },
      { kind: "shard", x: -1.8, z: 1.8, damage: 10 },
      { kind: "shard", x: 1.8, z: 1.8, damage: 10 },
    ],
    drones: [
      { angle: 0.5, radius: 7.8, hp: 3 },
      { angle: 2.6, radius: 7.8, hp: 3 },
      { angle: Math.PI * 1.5, radius: 8.2, hp: 2 },
    ],
  };
}

let nextDroneId = 1;
export function spawnRiftDrone(orbitAngle: number, orbitRadius: number, hp = 2): RiftDroneState {
  return {
    id: nextDroneId++,
    x: Math.cos(orbitAngle) * orbitRadius,
    y: 1.55,
    z: Math.sin(orbitAngle) * orbitRadius,
    yaw: Math.atan2(-Math.cos(orbitAngle), -Math.sin(orbitAngle)),
    hp,
    action: "orbit",
    timer: 1.6 + (nextDroneId % 3) * 0.65,
    orbitAngle,
    orbitRadius,
    dashDirX: 0,
    dashDirZ: 1,
    hitFlash: 0,
    didDamage: false,
  };
}

export interface DroneStepEvents {
  playerHit: boolean;
  telegraphLabel: string | null;
}

export function stepRiftDrones(
  drones: RiftDroneState[],
  playerX: number,
  playerZ: number,
  playerInvuln: boolean,
  dt: number,
  arenaRadius: number,
): DroneStepEvents {
  let playerHit = false;
  let telegraphLabel: string | null = null;

  for (let i = 0; i < drones.length; i++) {
    const d = drones[i];
    if (d.action === "defeated") continue;
    if (d.hitFlash > 0) d.hitFlash = Math.max(0, d.hitFlash - dt);

    const dx = playerX - d.x;
    const dz = playerZ - d.z;
    const dist = Math.hypot(dx, dz) || 1;
    const nx = dx / dist;
    const nz = dz / dist;

    if (d.action === "staggered") {
      d.timer -= dt;
      d.y = 1.05;
      if (d.timer <= 0) {
        d.action = "orbit";
        d.timer = 1.7;
      }
      continue;
    }

    if (d.action === "orbit") {
      d.orbitAngle += dt * (i % 2 === 0 ? 0.72 : -0.72);
      const tx = Math.cos(d.orbitAngle) * d.orbitRadius;
      const tz = Math.sin(d.orbitAngle) * d.orbitRadius;
      d.x += (tx - d.x) * Math.min(1, dt * 3.0);
      d.z += (tz - d.z) * Math.min(1, dt * 3.0);
      d.y = 1.65 + Math.sin(d.orbitAngle * 3.0) * 0.25;
      d.yaw = Math.atan2(nx, nz);
      d.timer -= dt;
      if (d.timer <= 0 && dist < 13.0) {
        d.action = "windup_dash";
        d.timer = 0.78;
        d.dashDirX = nx;
        d.dashDirZ = nz;
        d.didDamage = false;
      }
    } else if (d.action === "windup_dash") {
      d.y = 1.35;
      d.yaw = Math.atan2(d.dashDirX, d.dashDirZ);
      telegraphLabel = "DRONE DASH! DODGE!";
      d.timer -= dt;
      if (d.timer <= 0) {
        d.action = "dash";
        d.timer = 0.56;
      }
    } else if (d.action === "dash") {
      d.x += d.dashDirX * 14.5 * dt;
      d.z += d.dashDirZ * 14.5 * dt;
      d.y = 1.15;
      if (!d.didDamage && !playerInvuln && dist < 1.38) {
        d.didDamage = true;
        playerHit = true;
      }
      d.timer -= dt;
      if (d.timer <= 0) {
        d.action = "orbit";
        d.timer = 2.0;
        d.orbitAngle = Math.atan2(d.z, d.x);
      }
    }

    clampToCircle(d, arenaRadius - 0.8);
  }

  return { playerHit, telegraphLabel };
}

// =========================================================================
// ACT 3 — FINAL BOSS: THE WORLD-EATER CROWN (3-PHASE SPECTACLE FINALE)
// =========================================================================
export function createCrownBossState(): CrownBossState {
  return {
    x: 0,
    y: 3.7,
    z: -6.2,
    yaw: 0,
    hp: CROWN_MAX_HP,
    maxHp: CROWN_MAX_HP,
    phase: 1,
    action: "glide",
    actionTimer: 2.0,
    cycleCount: 0,
    shieldActive: true,
    coreExposed: 0,
    hitFlashTimer: 0,
    didDamageThisAction: false,
    beamActive: false,
    beamTelegraph: false,
    beamAngle: Math.PI * 0.5,
    beamSpeed: 0.9,
    beamHitPlayer: false,
    slamTargetX: 0,
    slamTargetZ: 0,
    slamRingProgress: -1,
    shockwaveRadius: -1,
    shockwaveHitPlayer: false,
    orbitAngle: -Math.PI * 0.5,
    pylonCooldown: 0,
  };
}

export function resolveCrownPhase(hp: number): 1 | 2 | 3 {
  if (hp <= Math.floor(CROWN_MAX_HP * 0.34)) return 3;
  if (hp <= Math.floor(CROWN_MAX_HP * 0.68)) return 2;
  return 1;
}

export function staggerCrownBoss(boss: CrownBossState, duration = 4.0): void {
  boss.action = "staggered";
  boss.actionTimer = duration;
  boss.shieldActive = false;
  boss.coreExposed = 1;
  boss.beamActive = false;
  boss.beamTelegraph = false;
  boss.slamRingProgress = -1;
}

export interface CrownStepEvents {
  phaseChangedTo: 1 | 2 | 3 | null;
  playerDamaged: boolean;
  damageReason: string | null;
  alertPrompt: string | null;
  summonPrisms: boolean;
  slamImpact: boolean;
}

/** Check if player stands inside a rotating sweeping beam from the Crown center. */
export function isPlayerHitByBeam(
  bossX: number,
  bossZ: number,
  beamAngle: number,
  playerX: number,
  playerY: number,
  playerZ: number,
  doubleBeam: boolean,
): boolean {
  if (playerY > 0.95) return false; // Jumping cleanly clears the beam!
  const dx = playerX - bossX;
  const dz = playerZ - bossZ;
  const r = Math.hypot(dx, dz);
  if (r > CROWN_BEAM_LENGTH || r < 1.2) return false;

  const checkAngle = (ang: number) => {
    const bx = Math.cos(ang);
    const bz = Math.sin(ang);
    const along = dx * bx + dz * bz;
    if (along < 0) return false;
    const perp = Math.abs(dx * -bz + dz * bx);
    return perp < 0.72;
  };
  return checkAngle(beamAngle) || (doubleBeam && checkAngle(beamAngle + Math.PI));
}

export function stepCrownBoss(
  boss: CrownBossState,
  dt: number,
  playerX: number,
  playerY: number,
  playerZ: number,
  playerInvuln: boolean,
  arenaRadius: number,
): CrownStepEvents {
  const ev: CrownStepEvents = {
    phaseChangedTo: null,
    playerDamaged: false,
    damageReason: null,
    alertPrompt: null,
    summonPrisms: false,
    slamImpact: false,
  };

  if (boss.action === "defeated") return ev;
  if (boss.hitFlashTimer > 0) boss.hitFlashTimer = Math.max(0, boss.hitFlashTimer - dt);
  if (boss.pylonCooldown > 0) boss.pylonCooldown = Math.max(0, boss.pylonCooldown - dt);

  const nextPhase = resolveCrownPhase(boss.hp);
  if (nextPhase > boss.phase) {
    boss.phase = nextPhase;
    boss.shieldActive = true;
    boss.action = "prism_rain";
    boss.actionTimer = 1.4;
    boss.beamActive = false;
    boss.beamTelegraph = false;
    boss.slamRingProgress = -1;
    ev.phaseChangedTo = nextPhase;
    ev.summonPrisms = true;
  }

  // Active shockwave ring expansion
  if (boss.shockwaveRadius >= 0) {
    boss.shockwaveRadius += (9.6 + boss.phase * 1.1) * dt;
    const dist = Math.hypot(playerX - boss.slamTargetX, playerZ - boss.slamTargetZ);
    if (
      !boss.shockwaveHitPlayer &&
      !playerInvuln &&
      playerY < 0.88 &&
      Math.abs(dist - boss.shockwaveRadius) < 0.95
    ) {
      boss.shockwaveHitPlayer = true;
      ev.playerDamaged = true;
      ev.damageReason = "Hit by the Skyfall Shockwave!";
    }
    if (boss.shockwaveRadius > arenaRadius + 4.5) {
      boss.shockwaveRadius = -1;
    }
  }

  boss.actionTimer -= dt;
  const distToPlayer = Math.hypot(playerX - boss.x, playerZ - boss.z);

  if (boss.action === "staggered" || boss.action === "exposed") {
    boss.y += (1.55 - boss.y) * Math.min(1, dt * 6.5);
    boss.coreExposed = 1;
    ev.alertPrompt = boss.action === "staggered" ? "CORE SHATTERED · COMBO NOW!" : "EXPOSED · STRIKE!";
    if (boss.actionTimer <= 0) {
      boss.action = "glide";
      boss.actionTimer = 1.6;
      boss.coreExposed = 0;
      boss.shieldActive = true;
    }
    return ev;
  }

  if (boss.action === "glide") {
    boss.coreExposed = 0;
    boss.beamActive = false;
    boss.beamTelegraph = false;
    boss.orbitAngle += dt * (0.45 + boss.phase * 0.14);
    const orbitR = 5.8;
    const tx = Math.cos(boss.orbitAngle) * orbitR;
    const tz = Math.sin(boss.orbitAngle) * orbitR;
    boss.x += (tx - boss.x) * Math.min(1, dt * 2.4);
    boss.z += (tz - boss.z) * Math.min(1, dt * 2.4);
    boss.y += (3.6 - boss.y) * Math.min(1, dt * 3.5);
    boss.yaw = Math.atan2(playerX - boss.x, playerZ - boss.z);

    if (boss.actionTimer <= 0) {
      boss.cycleCount++;
      const slot = boss.cycleCount % 3;
      if (slot === 1) {
        boss.action = "windup_beam";
        boss.actionTimer = Math.max(0.85, 1.15 - boss.phase * 0.08);
        boss.beamAngle = Math.atan2(playerZ - boss.z, playerX - boss.x);
        boss.beamSpeed = (boss.phase === 3 ? 1.32 : 0.96) * (boss.cycleCount % 2 === 0 ? -1 : 1);
        boss.beamTelegraph = true;
        boss.beamActive = false;
        boss.beamHitPlayer = false;
      } else if (slot === 2) {
        boss.action = "windup_skyfall";
        boss.actionTimer = 1.15;
        boss.slamTargetX = playerX;
        boss.slamTargetZ = playerZ;
        boss.slamRingProgress = 0.05;
        boss.didDamageThisAction = false;
      } else {
        boss.action = "prism_rain";
        boss.actionTimer = 1.25;
        ev.summonPrisms = true;
      }
    }
  } else if (boss.action === "prism_rain") {
    boss.y += (4.3 - boss.y) * Math.min(1, dt * 3.2);
    boss.yaw += dt * 3.2;
    ev.alertPrompt = "PRISMS DROPPED · SMASH OR PULSE (Q)!";
    if (boss.actionTimer <= 0) {
      boss.action = "glide";
      boss.actionTimer = 1.5;
    }
  } else if (boss.action === "windup_beam") {
    boss.beamTelegraph = true;
    boss.beamActive = false;
    boss.y += (2.8 - boss.y) * Math.min(1, dt * 4.5);
    ev.alertPrompt = boss.phase === 3 ? "DOUBLE BEAM · JUMP!" : "SWEEP BEAM · JUMP!";
    if (boss.actionTimer <= 0) {
      boss.action = "laser_sweep";
      boss.actionTimer = boss.phase === 3 ? 2.5 : 2.1;
      boss.beamTelegraph = false;
      boss.beamActive = true;
      boss.beamHitPlayer = false;
    }
  } else if (boss.action === "laser_sweep") {
    boss.beamActive = true;
    boss.beamAngle += boss.beamSpeed * dt;
    ev.alertPrompt = "JUMP OVER THE BEAM!";
    if (
      !boss.beamHitPlayer &&
      !playerInvuln &&
      isPlayerHitByBeam(boss.x, boss.z, boss.beamAngle, playerX, playerY, playerZ, boss.phase === 3)
    ) {
      boss.beamHitPlayer = true;
      ev.playerDamaged = true;
      ev.damageReason = "Sliced by the World-Eater Beam!";
    }
    if (boss.actionTimer <= 0) {
      boss.beamActive = false;
      boss.action = "glide";
      boss.actionTimer = 1.1;
    }
  } else if (boss.action === "windup_skyfall") {
    boss.x += (boss.slamTargetX - boss.x) * Math.min(1, dt * 3.5);
    boss.z += (boss.slamTargetZ - boss.z) * Math.min(1, dt * 3.5);
    boss.y += (7.2 - boss.y) * Math.min(1, dt * 3.8);
    boss.slamRingProgress = Math.min(1, 1 - boss.actionTimer / 1.15);
    ev.alertPrompt = "SKYFALL SLAM · MOVE & JUMP!";
    if (boss.actionTimer <= 0) {
      boss.action = "skyfall_slam";
      boss.actionTimer = 0.35;
      boss.y = 1.35;
      boss.slamRingProgress = -1;
      boss.shockwaveRadius = 0.9;
      boss.shockwaveHitPlayer = false;
      ev.slamImpact = true;
      if (!boss.didDamageThisAction && !playerInvuln && Math.hypot(playerX - boss.slamTargetX, playerZ - boss.slamTargetZ) < 2.8) {
        boss.didDamageThisAction = true;
        ev.playerDamaged = true;
        ev.damageReason = "Crushed by Skyfall Slam!";
      }
    }
  } else if (boss.action === "skyfall_slam") {
    boss.y = 1.45;
    if (boss.actionTimer <= 0) {
      // Brief rewarding melee punish window after every Skyfall Slam!
      boss.action = "exposed";
      boss.actionTimer = 2.6;
      boss.coreExposed = 1;
      boss.shieldActive = false;
    }
  }

  // Keep player collision push-out clean if boss is very low
  if (distToPlayer < 0.01) {
    boss.z -= 0.05;
  }

  clampToCircle(boss, arenaRadius - 2.2);
  return ev;
}

export function strikeCrownBoss(
  boss: CrownBossState,
  playerX: number,
  playerZ: number,
  baseDamage = 14,
): { dealt: number; weakPoint: boolean } {
  if (boss.action === "defeated") return { dealt: 0, weakPoint: false };
  const dist = Math.hypot(playerX - boss.x, playerZ - boss.z);
  const maxReach = boss.y > 4.2 ? 0 : 4.8; // Can hit when Crown dips down low or staggered!
  if (dist > maxReach) return { dealt: 0, weakPoint: false };

  const weakPoint = boss.action === "staggered" || boss.action === "exposed";
  const mult = weakPoint ? 2.6 : boss.shieldActive ? 0.3 : 1.0;
  const dealt = Math.max(2, Math.round(baseDamage * mult));
  boss.hp = Math.max(0, boss.hp - dealt);
  boss.hitFlashTimer = 0.2;
  return { dealt, weakPoint };
}

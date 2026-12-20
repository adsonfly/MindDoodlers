/**
 * Core Types for Level 4 — Collapse of the Sky Citadel (`src/game/level4/types.ts`).
 */
import type { CombatPopupDto, GravityDir } from "../types";

export type Level4State =
  | "RIFT_ISLES" // Act 1: The Shattering Sky-Bridge (Storm Chase + Chain Gates)
  | "SMASH_ARENA" // Act 2: The Rising Prism Elevator (3-Wave Chain-Smash Sub-Game)
  | "ARCHITECT_INTRO" // Act 3A: World-Eater Crown Awakening Cinematic
  | "ARCHITECT_BOSS" // Act 3B: The World-Eater Crown (3-Phase Final Boss)
  | "WORLD_REBORN" // Finale: Sunlit restoration beam
  | "LEVEL4_COMPLETE";

export type Level4CheckpointId = "CP1" | "CP2" | "CP3";

export type Level4HudMode = "explore" | "smash" | "combat" | "cinematic" | "complete";

export type CrownBossAction =
  | "glide"
  | "prism_rain"
  | "windup_beam"
  | "laser_sweep"
  | "windup_skyfall"
  | "skyfall_slam"
  | "exposed"
  | "staggered"
  | "defeated";

export interface RiftDroneState {
  id: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  action: "orbit" | "windup_dash" | "dash" | "staggered" | "defeated";
  timer: number;
  orbitAngle: number;
  orbitRadius: number;
  dashDirX: number;
  dashDirZ: number;
  hitFlash: number;
  didDamage: boolean;
}

export interface CrownBossState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  action: CrownBossAction;
  actionTimer: number;
  cycleCount: number;
  shieldActive: boolean;
  coreExposed: number; // 0..1 visual core flare
  hitFlashTimer: number;
  didDamageThisAction: boolean;
  // Rotating ground laser sweep
  beamActive: boolean;
  beamTelegraph: boolean;
  beamAngle: number;
  beamSpeed: number;
  beamHitPlayer: boolean;
  // Skyfall slam shockwave & target ring
  slamTargetX: number;
  slamTargetZ: number;
  slamRingProgress: number; // 0..1 telegraph fill, -1 inactive
  shockwaveRadius: number; // -1 inactive
  shockwaveHitPlayer: boolean;
  orbitAngle: number;
  pylonCooldown: number;
}

export interface Level4SaveData {
  checkpoint: Level4CheckpointId;
  bestTimeSec: number | null;
  sagaCompleted: boolean;
}

export interface Level4HudData {
  state: Level4State;
  hudMode: Level4HudMode;
  checkpoint: Level4CheckpointId;
  playerHp: number;
  playerMaxHp: number;
  gravDir: GravityDir;
  /** Repurposed cleanly for Act 1 Crystal Gates shattered */
  beaconsActivated: number;
  beaconsTotal: number;
  /** Act 1 Storm Chase telemetry (0..1 progress & storm gap in meters) */
  chaseProgress?: number;
  chaseStormGap?: number;
  smashWave: number; // 1..3
  smashWavesTotal: number;
  smashCrystalsLeft: number;
  clonesActive: number;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: 1 | 2 | 3;
  bossStaggered: boolean;
  bossShielded: boolean;
  gravityPulseCooldown: number; // 0..1
  gravityPulseCooldownSec: number;
  gravityPulseActive: boolean;
  gravityPulseActiveSec: number;
  gravityPulseRecommended: boolean;
  dodgeCooldown: number; // 0..1
  attackCooldown: number; // 0..1
  dialogueSpeaker: string | null;
  dialogueText: string | null;
  alertPrompt: string | null;
  bossRetries: number;
  canSkipCinematic: boolean;
  outOfHearts: boolean;
  outReason: string | null;
  outLocationLabel: string | null;
  /** Combo & Candy-Crush Two-Color Chain-Smash telemetry */
  comboStreak?: number;
  comboStep?: 1 | 2 | 3;
  perfectDodgeActive?: boolean;
  readyChainOrbs?: number;
  activeChainCount?: number;
  popups?: CombatPopupDto[];
}

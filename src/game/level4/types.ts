/**
 * Core Types for Level 4 — The Shattered Rift (`src/game/level4/types.ts`).
 */
import type { CombatPopupDto, GravityDir } from "../types";

export type Level4State =
  | "RIFT_ISLES"
  | "SMASH_ARENA"
  | "ARCHITECT_INTRO"
  | "ARCHITECT_BOSS"
  | "WORLD_REBORN"
  | "LEVEL4_COMPLETE";

export type Level4CheckpointId = "CP1" | "CP2" | "CP3";

export type Level4HudMode = "explore" | "smash" | "combat" | "cinematic" | "complete";

export type ArchitectAction =
  | "idle"
  | "windup_slash"
  | "slash"
  | "windup_charge"
  | "charge"
  | "summon_prisms"
  | "windup_ring"
  | "shockwave_ring"
  | "staggered"
  | "exposed"
  | "defeated";

export interface MirrorCloneState {
  id: number;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  action: "circle" | "windup_lunge" | "lunge" | "staggered" | "defeated";
  timer: number;
  hitFlash: number;
  didDamage: boolean;
}

export interface ArchitectBossState {
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  action: ArchitectAction;
  actionTimer: number;
  cycleCount: number;
  shieldActive: boolean;
  coreExposed: number; // 0..1 visual chest core glow
  hitFlashTimer: number;
  didDamageThisAction: boolean;
  shockwaveRadius: number; // -1 when inactive
  shockwaveHitPlayer: boolean;
  anchorCooldown: number;
  clones: MirrorCloneState[];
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
  beaconsActivated: number;
  beaconsTotal: number;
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

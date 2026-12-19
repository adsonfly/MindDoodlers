/**
 * Core Types for Level 3 — The Sleeping Giant (`src/game/level3/types.ts`).
 */
import type { CombatPopupDto } from "../types";

export type Level3State =
  | "TOWER_COURTYARD"
  | "CLOCKWORK_ASCENT"
  | "GIANT_AWAKENING"
  | "GIANT_BOSS"
  | "FINALE_RESTORE"
  | "LEVEL3_COMPLETE";

export type Level3CheckpointId = "CP1" | "CP2" | "CP3";

export type Level3HudMode = "explore" | "ascent" | "combat" | "cinematic" | "complete";

export type GiantBossAction =
  | "idle"
  | "windup_sweep"
  | "sweep"
  | "windup_slam"
  | "slam"
  | "arm_exposed"
  | "windup_ring"
  | "shockwave_ring"
  | "summon_weights"
  | "staggered"
  | "defeated";

export interface GiantDroneState {
  id: number;
  angle: number;
  radius: number;
  height: number;
  x: number;
  z: number;
  fireTimer: number;
  telegraphing: boolean;
  active: boolean;
}

export interface GiantBossState {
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  action: GiantBossAction;
  actionTimer: number;
  facingYaw: number;
  staggerTimer: number;
  coreExposed: number; // 0..1 visual chest furnace exposure
  hitFlashTimer: number;
  /** Sweeping arm arc center angle during sweep telegraph/active */
  sweepAngle: number;
  /** Expanding shockwave ring radius (-1 when inactive) */
  shockwaveRadius: number;
  shockwaveHitPlayer: boolean;
  /** Attack hit flag for current swing/slam */
  didDamageThisAction: boolean;
  /** Falling clock-weight counter for current volley */
  weightsToDrop: number;
  weightSpawnTimer: number;
  /** Orbital gear drones unlocked in Phase 2 & 3 */
  drones: GiantDroneState[];
}

export interface Level3SaveData {
  checkpoint: Level3CheckpointId;
  bestTimeSec: number | null;
  worldRestored: boolean;
}

export interface Level3HudData {
  state: Level3State;
  hudMode: Level3HudMode;
  checkpoint: Level3CheckpointId;
  playerHp: number;
  playerMaxHp: number;
  relaysActivated: number;
  relaysTotal: number;
  ascentTier: number; // 1..3
  ascentProgress: number; // 0..1
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: 1 | 2 | 3;
  bossStaggered: boolean;
  gravityPulseCooldown: number; // 0..1
  gravityPulseCooldownSec: number;
  gravityPulseActive: boolean;
  gravityPulseActiveSec: number;
  gravityPulseRecommended: boolean;
  dodgeCooldown: number; // 0..1
  attackCooldown: number; // 0..1
  hasCore: boolean;
  dialogueSpeaker: string | null;
  dialogueText: string | null;
  alertPrompt: string | null;
  ascentHitsTaken: number;
  bossRetries: number;
  canSkipCinematic: boolean;
  outOfHearts: boolean;
  outReason: string | null;
  outLocationLabel: string | null;
  /** Combo & Candy-Crush chain-smash combat telemetry */
  comboStreak?: number;
  comboStep?: 1 | 2 | 3;
  perfectDodgeActive?: boolean;
  readyChainOrbs?: number;
  activeChainCount?: number;
  popups?: CombatPopupDto[];
}

/**
 * Core Types for Level 4 — The Stolen Diamond (`src/game/level4/types.ts`).
 *
 * 4-Act Adventure:
 *   1. CAVE_HEIST      — Animated underground cavern cutscene: steal the Diamond, wake the Red Ogre Giant
 *   2. OZ_CHASE        — 5-minute (300s) Temple Run: Oz-style auto-run chase across 5 sunlit & subterranean biomes
 *   3. TRAP_ESCAPE     — Climax at the cracked chasm bridge: leap safe, slash rope latch, Giant plunges into the Trap Pit
 *   4. ALTAR_FINALE    — Grounded sunlit temple: carry the Diamond, shatter the 2-color seal, restore the Altar
 *   5. WORLD_REBORN    — Radiant golden restoration beam cinematic
 *   6. LEVEL4_COMPLETE — Saga mastery summary screen
 */
import type { CombatPopupDto, GravityDir } from "../types";

export type Level4State =
  | "CAVE_HEIST"
  | "OZ_CHASE"
  | "TRAP_ESCAPE"
  | "ALTAR_FINALE"
  | "WORLD_REBORN"
  | "LEVEL4_COMPLETE";

/** Maps legacy URL deep-links (from earlier Level 4 builds) cleanly to the new states. */
export function normalizeLevel4State(raw: string | null | undefined): Level4State {
  switch (raw) {
    case "CAVE_HEIST":
    case "RIFT_ISLES":
      return "CAVE_HEIST";
    case "OZ_CHASE":
    case "SMASH_ARENA":
      return "OZ_CHASE";
    case "TRAP_ESCAPE":
    case "ARCHITECT_INTRO":
      return "TRAP_ESCAPE";
    case "ALTAR_FINALE":
    case "ARCHITECT_BOSS":
      return "ALTAR_FINALE";
    case "WORLD_REBORN":
      return "WORLD_REBORN";
    case "LEVEL4_COMPLETE":
      return "LEVEL4_COMPLETE";
    default:
      return "CAVE_HEIST";
  }
}

export type Level4CheckpointId = "CP1" | "CP2" | "CP3" | "CP4" | "CP5" | "TRAP" | "ALTAR";

export type Level4HudMode = "explore" | "chase" | "smash" | "combat" | "cinematic" | "complete";

export type ChasePowerupKind = "shield" | "magnet" | "boost";

export type ChaseTurnDir = "left" | "right";

export type ChaseObstacleKind =
  | "none"
  | "jump_log" // jump over (all lanes or partial)
  | "slide_arch" // slide/duck under
  | "lane_block" // stone pillar / cart occupying 1-2 lanes
  | "gap_pit" // floor gap: jump across!
  | "crystal_gate"; // Candy-Crush 2-color seal blocking path: smash/pulse through!

export interface ChaseSegmentBlueprint {
  index: number;
  biomeIndex: 0 | 1 | 2 | 3 | 4;
  length: number;
  /** Non-null when this segment ends with a sharp 90° junction turn! */
  turnDir: ChaseTurnDir | null;
  obstacleKind: ChaseObstacleKind;
  /** Blocked lanes for `lane_block` / partial `jump_log` (values in -1, 0, 1). */
  blockedLanes: number[];
  /** Suggested shard lane arc (-1, 0, 1) and whether shards arc upward (jump) or low (slide). */
  shardLane: number;
  shardArc: "flat" | "jump" | "slide";
  shardCount: number;
  /** Optional collectible power-up placed on this segment. */
  powerup: { kind: ChasePowerupKind; lane: number; zFrac: number } | null;
  /** Extra environmental prop seed for deterministic cliffs/torches/waterfalls/pillars. */
  propSeed: number;
  /** Whether a biome arch / checkpoint marker sits at the start of this segment. */
  isBiomeGate: boolean;
}

export interface Level4SaveData {
  checkpoint: Level4CheckpointId;
  biomeCheckpoint: 0 | 1 | 2 | 3 | 4;
  bestTimeSec: number | null;
  bestShards: number;
  sagaCompleted: boolean;
}

export interface Level4HudData {
  state: Level4State;
  hudMode: Level4HudMode;
  checkpoint: Level4CheckpointId;
  playerHp: number;
  playerMaxHp: number;
  gravDir: GravityDir;
  /** Gates smashed during chase OR seal cluster progress at altar */
  beaconsActivated: number;
  beaconsTotal: number;
  /** Oz Chase telemetry */
  biomeIndex: number; // 0..4
  biomeName: string;
  chaseTimeSec: number;
  chaseDurationSec: number;
  chaseProgress: number; // 0..1
  chaseDistanceM: number;
  chaseSpeed: number;
  giantGapM: number; // meters behind hero (smaller = danger!)
  stumbleCount: number;
  shardsCollected: number;
  carryingDiamond: boolean;
  pendingTurnDir: ChaseTurnDir | null;
  turnUrgency: number; // 0..1 as corner approaches
  trapPromptActive: boolean;
  trapStage: "approach" | "cut" | "fall" | "done";
  powerupActive: ChasePowerupKind | null;
  powerupTimeLeft: number;
  ogrePortraitUrl: string | null;
  altarSealBroken: boolean;
  altarDiamondPlaced: boolean;
  /** Legacy-compatible fields used by shared HUD widgets */
  smashWave: number;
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

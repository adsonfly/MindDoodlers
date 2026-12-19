/**
 * Level 2 — The Underground Pursuit: Types, State Machine & Save Schema (`src/game/level2/types.ts`).
 */
import type { CombatPopupDto } from "../types";

export type Level2State =
  | "LEVEL2_INTRO"
  | "TOWN_EXPLORE"
  | "THEFT_CUTSCENE"
  | "TOWN_CHASE"
  | "HOLE_JUMP"
  | "SLIDE_CHASE"
  | "BUNKER_ENTRY"
  | "THIEF_COMBAT"
  | "BOSS_INTRO"
  | "BOSS_COMBAT"
  | "CORE_RECOVERY"
  | "ELEVATOR_ESCAPE"
  | "LEVEL2_COMPLETE";

export type Level2CheckpointId = "CP1" | "CP2" | "CP3" | "CP4" | "CP5" | "CP6" | "CP7" | "CP8";

export type TunnelZoneId = "earth_tunnel" | "insect_nest" | "crystal_cavern" | "bunker_approach";

export type LaneId = "left" | "center" | "right" | "all";

export type AvoidanceAction = "left" | "center" | "right" | "jump" | "duck" | "gravity_pulse";

export type ObstacleType =
  | "central_rock"
  | "low_root"
  | "fallen_beam"
  | "staggered_stones"
  | "mud_and_rock"
  | "narrow_curve"
  | "crawling_beetle"
  | "hanging_web"
  | "moving_insects"
  | "burrowing_insect"
  | "falling_soil"
  | "beetle_swarm"
  | "crystal_cluster"
  | "rolling_boulder"
  | "broken_rail"
  | "stone_pendulum"
  | "collapsing_ceiling"
  | "crystal_barrier"
  | "metal_pipe"
  | "ventilation_fan"
  | "security_gate"
  | "electric_floor"
  | "rapid_debris"
  | "collapsing_entrance";

export type ThiefAnimState =
  | "running"
  | "jumping"
  | "falling_hole"
  | "sliding_straight"
  | "sliding_left"
  | "sliding_right"
  | "ducking"
  | "jumping_obstacle"
  | "looking_backward"
  | "losing_balance"
  | "recovering"
  | "landing_bunker"
  | "frightened"
  | "defeated";

export interface ObstacleConfig {
  id: string;
  index: number; // 1..24
  name: string;
  type: ObstacleType;
  zone: TunnelZoneId;
  distance: number; // meters along tunnel spline
  lane: LaneId;
  warningSeconds: number;
  avoidance: AvoidanceAction[];
  damage: number;
  thiefAnimation: ThiefAnimState;
  thiefTargetLane: -1 | 0 | 1;
  /** Optional custom width / height hints */
  speed?: number;
}

export interface Level2SaveData {
  level: 2;
  checkpoint: Level2CheckpointId;
  state: Level2State;
  playerHp: number;
  coreRecovered: boolean;
  bossDefeated: boolean;
  thiefDefeated: boolean;
  bossIntroSeen: boolean;
  theftSeen: boolean;
  level3Unlocked: boolean;
  bestTimeSec: number | null;
}

export type Level2HudMode = "cinematic" | "explore" | "chase" | "combat" | "complete";

export interface Level2HudData {
  state: Level2State;
  hudMode: Level2HudMode;
  checkpoint: Level2CheckpointId;
  playerHp: number;
  playerMaxHp: number;
  /** Chase specific */
  chaseZoneLabel: string | null;
  chaseObstacleIndex: number; // 0..24
  chaseObstaclesTotal: number;
  chaseProgress: number; // 0..1
  chaseSpeed: number;
  isDucking: boolean;
  /** Combat & Boss specific */
  enemyName: string | null;
  enemyHp: number;
  enemyMaxHp: number;
  enemyPhase: number; // 1 | 2 | 3
  enemyStaggered: boolean;
  /** Gravity pulse & dodge cooldowns (0 = ready, 0..1 = recharging) */
  gravityPulseCooldown: number;
  gravityPulseCooldownSec: number;
  gravityPulseActive: boolean;
  gravityPulseActiveSec: number;
  gravityPulseRecommended: boolean;
  dodgeCooldown: number;
  attackCooldown: number;
  /** Core & Dialogue */
  hasCore: boolean;
  dialogueSpeaker: string | null;
  dialogueText: string | null;
  /** Optional warning callout (e.g., "DUCK!", "GRAVITY PULSE!", "BURROW AMBUSH!") */
  alertPrompt: string | null;
  /** Completion stats */
  level3Unlocked: boolean;
  chaseHitsTaken: number;
  bossRetries: number;
  canSkipCinematic: boolean;
  /** Out-of-hearts & Google AdMob rewarded revive state */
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

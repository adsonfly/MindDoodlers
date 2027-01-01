/**
 * Core types for MindDoodlers: The Broken World (`src/game/types.ts`).
 */
import * as THREE from "three";
import type { Level2HudData } from "./level2/types";
import type { Level3HudData } from "./level3/types";
import type { Level4HudData } from "./level4/types";

export type GamePhase = "title" | "opening" | "playing" | "cutscene" | "complete";

export type GravityDir = -1 | 1; // -1 = normal downward gravity, +1 = inverted upward gravity

export interface BoxCollider {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  /** Optional tag for special surfaces (e.g. "overhead" | "ground" | "crate") */
  kind?: "ground" | "overhead" | "wall" | "crate" | "hatch";
  /** Dynamic offset when a movable collider (like a crate or sliding hatch) moves */
  active?: boolean;
}

export interface Interactable {
  id: string;
  kind: "gravity_flower" | "restore_crystal" | "tower_rune";
  label: string;
  pos: [number, number, number];
  radius: number;
  /** Which gravity state this interactable works in, or "any" */
  requiredGrav?: GravityDir | "any";
  activated?: boolean;
}

export interface MemoryOrb {
  id: string;
  pos: [number, number, number];
  collected: boolean;
}

export interface Checkpoint {
  id: string;
  label: string;
  pos: [number, number, number];
  gravDir: GravityDir;
  yaw: number;
}

export interface PlayerState {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  gravDir: GravityDir;
  /** Smoothly interpolated gravity roll in radians (0 = normal, PI = upside down) */
  visualRoll: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  walkPhase: number;
  speedRatio: number; // 0..1
  expr: string;
  exprTimer: number;
  squash: number;
  checkpointId: string;
}

export type ActiveLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface InputState {
  runnerSteer?: number;
  runnerSwipe?: "left" | "right" | "up" | "down";
  runnerHold?: boolean;
  moveX: number; // -1..1 (right positive)
  moveY: number; // -1..1 (forward positive)
  sprint: boolean;
  jumpPressed: boolean;
  interactPressed: boolean;
  duckPressed?: boolean;
  duckHeld?: boolean;
  attackPressed?: boolean;
  attackHeld?: boolean;
  dodgePressed?: boolean;
  gravityPulsePressed?: boolean;
  camDeltaYaw: number;
  camDeltaPitch: number;
}

export interface HudSnapshot {
  hearts?: number;
  activeLevel: ActiveLevel;
  phase: GamePhase;
  objective: string;
  hint: string | null;
  nearbyInteractable: { id: string; label: string; kind: Interactable["kind"] | "level2_action" | "level3_action" | "level4_action" | "level5_action" | "level6_action" | "level7_action" | "level8_action" } | null;
  gravDir: GravityDir;
  orbsCollected: number;
  orbsTotal: number;
  checkpointToast: string | null;
  cutsceneSubtitle: string | null;
  cutsceneProgress: number; // 0..1
  openingTitleAlpha?: number;
  elapsedSec: number;
  gravityFlips: number;
  fps: number;
  level2?: Level2HudData | null;
  level3?: Level3HudData | null;
  level4?: Level4HudData | null;
  level8?: import("./level8/run").BelowHud;
  level7?: import("./level7/mill").MillHud;
  level6?: import("./level6/skyLogic").SkyHud;
  level5?: {
    movie: import("./level5/gateLogic").Movie | null;
    stage: import("./level5/gateLogic").Stage;
    step:number;
    distance:number;
    ready:boolean;
    jump:boolean;
    speaker: string;
    falls: number;
    fade: number;
  };
}

export interface CombatPopupDto {
  id: number;
  /** Screen-space X/Y percentages (10..90) */
  xPct: number;
  yPct: number;
  text: string;
  color: string;
  /** 0..1 lifetime progress */
  ageRatio: number;
  /** Scale emphasis for finishers, crits, clashes & chain blasts */
  big?: boolean;
}

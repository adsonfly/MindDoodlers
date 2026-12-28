/**
 * Pure, deterministic gameplay logic for Level 4 — The Stolen Diamond (`src/game/level4/level4Logic.ts`).
 *
 * Covers:
 *  - 5 streaming biomes across the 5-minute (300s) Temple Run: Oz auto-run chase
 *  - Deterministic chunk generator with fair obstacles, crystal gates, 90° turns, guiding shards & power-ups
 *  - Turn input buffer math so swiping just before or during a corner feels crisp & forgiving
 *  - Red Ogre Giant chasing gap / stumble / lunge / hit logic
 *  - Trap-hole escape climax sequence
 *  - Altar of Restoration seal & placement helpers
 *  - Persistent biome checkpoint save/load
 */
import type {
  ChaseObstacleKind,
  ChasePowerupKind,
  ChaseSegmentBlueprint,
  ChaseTurnDir,
  Level4CheckpointId,
  Level4SaveData,
} from "./types";

export const LEVEL4_SAVE_KEY = "rift_level4_stolen_diamond_v1";

/** Total duration of the Temple Run: Oz chase (5 minutes = 300 seconds). */
export const OZ_CHASE_DURATION_SEC = 300;
/** Each biome lasts 60 seconds (5 biomes total). */
export const BIOME_DURATION_SEC = 60;
export const BIOME_COUNT = 5;

export const LANE_WIDTH = 2.65;
export const ROAD_HALF_WIDTH = 4.35;
export const SEGMENT_LENGTH = 20;

// Integrate sideways speed independently of the render rate. Level phone holds position.
export function steerRunner(x: number, tilt: number, dt: number) {
  const speed = Math.sign(tilt)*Math.min(1,Math.abs(tilt))**1.22*12;
  return Math.max(-3.22,Math.min(3.22,x+speed*dt));
}

export interface BiomeDefinition {
  index: 0 | 1 | 2 | 3 | 4;
  id: string;
  name: string;
  subtitle: string;
  checkpointId: Level4CheckpointId;
  baseSpeed: number;
  maxSpeed: number;
  fogColor: string;
  groundHex: string;
  wallHex: string;
  accentHex: string;
  skyTop: string;
  skyHorizon: string;
  chapterArt: 1 | 2 | 3 | 4;
  paintedSurface: "meadow" | "limestone" | "clockwork" | "rift";
  hasTorches: boolean;
  hasWaterfalls: boolean;
  hasVines: boolean;
  hasEmbers: boolean;
}

export const OZ_BIOMES: readonly BiomeDefinition[] = [
  {
    index: 0,
    id: "forest",
    name: "Enchanted Forest",
    subtitle: "Follow the diamond trail",
    checkpointId: "CP1",
    baseSpeed: 13.0,
    maxSpeed: 14.2,
    fogColor: "#2a1b18",
    groundHex: "#6f5c4e",
    wallHex: "#493730",
    accentHex: "#ff9b3d",
    skyTop: "#1f1419",
    skyHorizon: "#573222",
    chapterArt: 2,
    paintedSurface: "limestone",
    hasTorches: true,
    hasWaterfalls: false,
    hasVines: false,
    hasEmbers: true,
  },
  {
    index: 1,
    id: "gorge",
    name: "Emerald Highlands",
    subtitle: "Sunlit cliffs & sharp turns!",
    checkpointId: "CP2",
    baseSpeed: 14.2,
    maxSpeed: 15.6,
    fogColor: "#8ed3ef",
    groundHex: "#7db34b",
    wallHex: "#557d3b",
    accentHex: "#38bdf8",
    skyTop: "#2f80ed",
    skyHorizon: "#cbeeff",
    chapterArt: 1,
    paintedSurface: "meadow",
    hasTorches: false,
    hasWaterfalls: true,
    hasVines: true,
    hasEmbers: false,
  },
  {
    index: 2,
    id: "ruins",
    name: "Forgotten Kingdom",
    subtitle: "Swipe up through crystal gates",
    checkpointId: "CP3",
    baseSpeed: 15.2,
    maxSpeed: 16.5,
    fogColor: "#46685e",
    groundHex: "#648252",
    wallHex: "#4a5648",
    accentHex: "#22d3ee",
    skyTop: "#1b4332",
    skyHorizon: "#98c1a3",
    chapterArt: 1,
    paintedSurface: "meadow",
    hasTorches: true,
    hasWaterfalls: false,
    hasVines: true,
    hasEmbers: false,
  },
  {
    index: 3,
    id: "sky",
    name: "Sky Kingdom",
    subtitle: "Ride the wind",
    checkpointId: "CP4",
    baseSpeed: 16.2,
    maxSpeed: 17.6,
    fogColor: "#e6a36b",
    groundHex: "#c98650",
    wallHex: "#8c4a2e",
    accentHex: "#fb923c",
    skyTop: "#b84f26",
    skyHorizon: "#ffd291",
    chapterArt: 2,
    paintedSurface: "limestone",
    hasTorches: true,
    hasWaterfalls: false,
    hasVines: false,
    hasEmbers: true,
  },
  {
    index: 4,
    id: "trapbridge",
    name: "The Last Crossing",
    subtitle: "Lure him to the chasm!",
    checkpointId: "CP5",
    baseSpeed: 17.0,
    maxSpeed: 18.6,
    fogColor: "#452c54",
    groundHex: "#5d586e",
    wallHex: "#3e374f",
    accentHex: "#facc15",
    skyTop: "#24193c",
    skyHorizon: "#c4714f",
    chapterArt: 4,
    paintedSurface: "clockwork",
    hasTorches: true,
    hasWaterfalls: false,
    hasVines: false,
    hasEmbers: true,
  },
] as const;

export function getBiomeForTime(chaseTimeSec: number): BiomeDefinition {
  const idx = Math.max(0, Math.min(BIOME_COUNT - 1, Math.floor(chaseTimeSec / BIOME_DURATION_SEC)));
  return OZ_BIOMES[idx];
}

export function getRunSpeedForTime(chaseTimeSec: number, boostActive: boolean, stumbledTimer: number): number {
  const biome = getBiomeForTime(chaseTimeSec);
  const localT = Math.max(0, Math.min(1, (chaseTimeSec % BIOME_DURATION_SEC) / BIOME_DURATION_SEC));
  let speed = biome.baseSpeed + (biome.maxSpeed - biome.baseSpeed) * localT;
  if (boostActive) speed *= 1.32;
  if (stumbledTimer > 0) speed *= 0.68;
  return Number(speed.toFixed(2));
}

function hashSeed(n: number): number {
  let x = (n + 0x6d2b79f5) | 0;
  x = Math.imul(x ^ (x >>> 15), x | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

/**
 * Generates a deterministic, guaranteed-fair Temple Run: Oz segment for `index`.
 * Segment 0..1 are always clear launch lanes so the player starts smoothly right after the Cave Heist!
 */
export function getChaseSegment(index: number): ChaseSegmentBlueprint {
  const safeIdx = Math.max(0, Math.floor(index));
  // Map segment index (~15.5m/s * 60s / 20m ≈ 46 segments/biome)
  const biomeIdx = Math.min(BIOME_COUNT - 1, Math.floor(safeIdx / 46)) as 0 | 1 | 2 | 3 | 4;
  const localIdx = safeIdx % 46;
  const r1 = hashSeed(safeIdx * 13 + 7);
  const r2 = hashSeed(safeIdx * 29 + 31);
  const r3 = hashSeed(safeIdx * 47 + 97);

  // Opening runway and biome gate breathing room
  const isBiomeGate = localIdx === 0 && safeIdx > 0;
  if (safeIdx <= 2 || isBiomeGate || localIdx % 8 === 7 ||
      (localIdx % 8 === 5 && localIdx <= 37) || localIdx === 45) {
    return {
      index: safeIdx,
      biomeIndex: biomeIdx,
      length: SEGMENT_LENGTH,
      turnDir: null,
      obstacleKind: "none",
      blockedLanes: [],
      shardLane: 0,
      shardArc: "flat",
      shardCount: 5,
      powerup: isBiomeGate ? { kind: "shield", lane: 0, zFrac: 0.62 } : null,
      propSeed: safeIdx * 17,
      isBiomeGate,
    };
  }

  // Sharp 90° junction turns every ~7–9 segments (never right back-to-back!)
  const wantsTurn = localIdx >= 6 && localIdx <= 38 && localIdx % 8 === 6;
  if (wantsTurn) {
    const turnDir: ChaseTurnDir = r1 < 0.5 ? "left" : "right";
    return {
      index: safeIdx,
      biomeIndex: biomeIdx,
      length: SEGMENT_LENGTH,
      turnDir,
      obstacleKind: "none",
      blockedLanes: [],
      shardLane: 0,
      shardArc: "flat",
      shardCount: 4,
      powerup: null,
      propSeed: safeIdx * 19,
      isBiomeGate: false,
    };
  }

  // Crystal Barrier Gates appear prominently in Jungle Ruins & every biome climax!
  const isCrystalGate =
    (biomeIdx === 2 && localIdx % 9 === 6) ||
    (biomeIdx !== 2 && localIdx === 20);

  let obstacleKind: ChaseObstacleKind = "none";
  let blockedLanes: number[] = [];
  let shardLane = Math.floor(r2 * 3) - 1;
  let shardArc: "flat" | "jump" | "slide" = "flat";

  if (safeIdx === 3 || safeIdx === 9) {
    obstacleKind = safeIdx === 3 ? "jump_log" : "slide_arch";
    shardArc = safeIdx === 3 ? "jump" : "slide";
    shardLane = 0;
    blockedLanes = [-1, 0, 1];
  } else if (isCrystalGate) {
    obstacleKind = "crystal_gate";
    blockedLanes = [];
    shardLane = 0;
    shardArc = "flat";
  } else if (localIdx % 2 === 0 && biomeIdx < 2) {
    shardLane = 0;
  } else if (r1 < 0.22) {
    obstacleKind = "jump_log";
    blockedLanes = [-1, 0, 1];
    shardArc = "jump";
  } else if (r1 < 0.44) {
    obstacleKind = "slide_arch";
    blockedLanes = [-1, 0, 1];
    shardArc = "slide";
  } else if (r1 < 0.64) {
    obstacleKind = "gap_pit";
    blockedLanes = [-1, 0, 1];
    shardLane = 0;
    shardArc = "jump";
  } else if (r1 < 0.90) {
    obstacleKind = "lane_block";
    // Always leave AT LEAST 1 open lane guaranteed!
    if (r3 < 0.34) {
      blockedLanes = [-1, 0];
      shardLane = 1;
    } else if (r3 < 0.67) {
      blockedLanes = [0, 1];
      shardLane = -1;
    } else {
      blockedLanes = [-1, 1];
      shardLane = 0;
    }
    shardArc = "flat";
  } else {
    obstacleKind = "none";
    shardArc = "flat";
  }

  let powerup: { kind: ChasePowerupKind; lane: number; zFrac: number } | null = null;
  if (localIdx % 13 === 8 && obstacleKind !== "gap_pit") {
    const pRoll = hashSeed(safeIdx * 61 + 5);
    const kind: ChasePowerupKind = pRoll < 0.36 ? "magnet" : pRoll < 0.72 ? "shield" : "boost";
    powerup = { kind, lane: shardLane, zFrac: 0.25 };
  }

  return {
    index: safeIdx,
    biomeIndex: biomeIdx,
    length: SEGMENT_LENGTH,
    turnDir: null,
    obstacleKind,
    blockedLanes,
    shardLane,
    shardArc,
    shardCount: 5,
    powerup,
    propSeed: safeIdx * 23,
    isBiomeGate: false,
  };
}

/**
 * Checks whether a queued turn input succeeds for the active corner segment.
 * Forgiving window: player can press/swipe Left/Right as early as 11m before the corner edge!
 */
export function evaluateTurnInput(
  segmentTurnDir: ChaseTurnDir | null,
  distToTurnM: number,
  queuedTurn: ChaseTurnDir | null,
  queuedTurnTimer: number,
): "none" | "turn_ok" | "turn_missed" {
  if (!segmentTurnDir) return "none";
  if (distToTurnM <= 11.5 && distToTurnM >= -1.8 && queuedTurn === segmentTurnDir && queuedTurnTimer > 0) {
    return "turn_ok";
  }
  if (distToTurnM <= 0) {
    return "turn_missed";
  }
  return "none";
}

export interface ObstacleHitResult {
  hit: "none" | "stumble" | "major" | "smash_gate";
  reason: string;
}

/**
 * Fair collision evaluation for a player on an Oz Chase segment.
 * `localZ` goes from `0` (entry) to `SEGMENT_LENGTH` (exit). Obstacle sits centered at `z = SEGMENT_LENGTH * 0.56`.
 */
export function checkChaseSegmentObstacle(
  seg: ChaseSegmentBlueprint,
  localZ: number,
  playerLane: number, // signed, continuous position in lane widths
  playerY: number,
  isSliding: boolean,
  isPulsingOrBoosting: boolean,
  gateAlreadySmashed: boolean,
): ObstacleHitResult {
  if (seg.obstacleKind === "none") return { hit: "none", reason: "" };
  const oz = seg.length * 0.56;
  const dist = Math.abs(localZ - oz);

  if (seg.obstacleKind === "crystal_gate") {
    if (gateAlreadySmashed || dist > 1.75) return { hit: "none", reason: "" };
    if (isPulsingOrBoosting) {
      return { hit: "smash_gate", reason: "" };
    }
    return { hit: "stumble", reason: "Clashed with the Crystal Gate!" };
  }

  if (seg.obstacleKind === "jump_log") {
    if (dist > 0.95) return { hit: "none", reason: "" };
    if (playerY >= 0.82) return { hit: "none", reason: "" };
    return { hit: "stumble", reason: "Tripped on a fallen log!" };
  }

  if (seg.obstacleKind === "slide_arch") {
    if (dist > 1.05) return { hit: "none", reason: "" };
    if (isSliding || playerY < -0.1) return { hit: "none", reason: "" };
    return { hit: "stumble", reason: "Clipped the low stone arch!" };
  }

  if (seg.obstacleKind === "gap_pit") {
    if (dist > 1.85) return { hit: "none", reason: "" };
    if (playerY >= 0.45 || isPulsingOrBoosting) return { hit: "none", reason: "" };
    return { hit: "major", reason: "Fell into the gorge chasm!" };
  }

  if (seg.obstacleKind === "lane_block") {
    if (dist > 1.25) return { hit: "none", reason: "" };
    if (seg.blockedLanes.some(lane => Math.abs(lane - playerLane) < .51)) {
      return { hit: "major", reason: "Slammed into a stone barrier!" };
    }
    return { hit: "none", reason: "" };
  }

  return { hit: "none", reason: "" };
}

export interface OgreChaserState {
  gapM: number; // distance behind hero (ideal ~7.5m, danger < 3.6m, caught <= 0.6m)
  swinging: boolean;
  swingTimer: number;
  roarCooldown: number;
  stumbleCount: number;
}

export function createOgreChaserState(): OgreChaserState {
  return {
    gapM: 7.4,
    swinging: false,
    swingTimer: 0,
    roarCooldown: 4.5,
    stumbleCount: 0,
  };
}

export function stepOgreChaser(
  state: OgreChaserState,
  dt: number,
  cleanRunSec: number,
  boostActive: boolean,
  hasStumbledRecently: boolean,
): { caught: boolean; roared: boolean } {
  let roared = false;
  state.roarCooldown = Math.max(0, state.roarCooldown - dt);
  if (state.swingTimer > 0) {
    state.swingTimer = Math.max(0, state.swingTimer - dt);
    state.swinging = state.swingTimer > 0;
  }

  // Clean running slowly restores breathing room up to 7.8m (boost pushes to 10.5m!).
  // Stumbling lets the Giant surge menacingly closer!
  const targetGap = boostActive ? 10.5 : hasStumbledRecently ? 2.4 : cleanRunSec > 4 ? 7.8 : 5.8;
  const pullSpeed = hasStumbledRecently ? 3.2 : boostActive ? 4.5 : 0.75;
  state.gapM += (targetGap - state.gapM) * Math.min(1, dt * (pullSpeed * 0.45));

  if (state.gapM < 3.8 && state.roarCooldown <= 0) {
    state.roarCooldown = 5.5;
    roared = true;
  }

  if (state.gapM <= 0.65) {
    state.swinging = true;
    state.swingTimer = 0.65;
    state.gapM = 8.4; // reset distance after club strike
    return { caught: true, roared: true };
  }
  return { caught: false, roared };
}

export function applyStumbleToOgre(state: OgreChaserState, isMajor: boolean): { caught: boolean } {
  state.stumbleCount += 1;
  state.gapM = Math.max(0.4, state.gapM - (isMajor ? 4.8 : 3.2));
  state.swinging = true;
  state.swingTimer = 0.55;
  if (state.gapM <= 0.8) {
    state.gapM = 8.4;
    return { caught: true };
  }
  return { caught: false };
}

/**
 * Computes which lane index (-1, 0, 1) corresponds to a horizontal X coordinate.
 */
export function snapLaneIndex(x: number): -1 | 0 | 1 {
  if (x < -LANE_WIDTH * 0.5) return -1;
  if (x > LANE_WIDTH * 0.5) return 1;
  return 0;
}

export function laneToX(lane: number): number {
  return Math.max(-1, Math.min(1, Math.round(lane))) * LANE_WIDTH;
}

/** Maps a biome index (0..4) to the starting segment index for instant biome jumps & checkpoints. */
export function getBiomeStartSegment(biomeIndex: number): number {
  const clamped = Math.max(0, Math.min(BIOME_COUNT - 1, Math.floor(biomeIndex)));
  return clamped * 46;
}

export function getBiomeStartTime(biomeIndex: number): number {
  const clamped = Math.max(0, Math.min(BIOME_COUNT - 1, Math.floor(biomeIndex)));
  return clamped * BIOME_DURATION_SEC;
}

/** Default save state */
export function defaultLevel4Save(): Level4SaveData {
  return {
    checkpoint: "CP1",
    biomeCheckpoint: 0,
    bestTimeSec: null,
    bestShards: 0,
    sagaCompleted: false,
  };
}

export function loadLevel4Save(): Level4SaveData {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(LEVEL4_SAVE_KEY) : null;
    if (!raw) return defaultLevel4Save();
    const parsed = JSON.parse(raw) as Partial<Level4SaveData>;
    const biome =
      typeof parsed.biomeCheckpoint === "number" && parsed.biomeCheckpoint >= 0 && parsed.biomeCheckpoint <= 4
        ? (Math.floor(parsed.biomeCheckpoint) as 0 | 1 | 2 | 3 | 4)
        : 0;
    return {
      checkpoint: parsed.checkpoint ?? OZ_BIOMES[biome].checkpointId,
      biomeCheckpoint: biome,
      bestTimeSec: typeof parsed.bestTimeSec === "number" ? parsed.bestTimeSec : null,
      bestShards: typeof parsed.bestShards === "number" ? parsed.bestShards : 0,
      sagaCompleted: Boolean(parsed.sagaCompleted),
    };
  } catch {
    return defaultLevel4Save();
  }
}

export function saveLevel4Save(data: Level4SaveData): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(LEVEL4_SAVE_KEY, JSON.stringify(data));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function formatChaseClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

/** Trap Climax state helper */
export function evaluateTrapStage(
  timer: number,
  ropeCut: boolean,
): "approach" | "cut" | "fall" | "done" {
  if (!ropeCut) {
    return timer < 2.2 ? "approach" : "cut";
  }
  return timer < 4.8 ? "fall" : "done";
}

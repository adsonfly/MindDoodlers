/**
 * Pure, deterministic gameplay logic for Level 4 — The Stolen Diamond (`src/game/level4/level4Logic.ts`).
 *
 * Covers:
 *  - Five landscapes along a continuous one-minute chase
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

/** Active pursuit only. The heist, pauses and rope prompt do not consume time. */
export const OZ_CHASE_DURATION_SEC = 60;
export const BIOME_COUNT = 5;
export const BIOME_DURATION_SEC = OZ_CHASE_DURATION_SEC / BIOME_COUNT;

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
    baseSpeed: 15.6,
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
    baseSpeed: 16.5,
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
    baseSpeed: 17.6,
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
  const localT = Math.max(0, Math.min(1, (chaseTimeSec - biome.index * BIOME_DURATION_SEC) / BIOME_DURATION_SEC));
  let speed = biome.baseSpeed + (biome.maxSpeed - biome.baseSpeed) * localT;
  if (boostActive) speed *= 1.32;
  if (stumbledTimer > 0) speed *= 0.68;
  return Number(speed.toFixed(2));
}

// One entry per 20 m. A clear approach and exit let the camera reveal the
// next landscape before another input is needed. Turns have two clear sides.
type Beat = ChaseObstacleKind | ChasePowerupKind | ChaseTurnDir | "passLeft" | "passRight";
const COURSE: readonly (readonly Beat[])[] = [
  ["none","none","jump_log","magnet","slide_arch","none","passRight","none"],
  ["none","jump_log","none","left","none","passLeft","shield","gap_pit","none"],
  ["none","crystal_gate","none","right","none","slide_arch","magnet","crystal_gate","none","none"],
  ["none","boost","slide_arch","none","left","none","passRight","jump_log","none","none"],
  ["none","passLeft","slide_arch","none","right","none","gap_pit","shield","crystal_gate","none","none"],
];
const starts=[0];
for(const section of COURSE) starts.push(starts[starts.length-1]+section.length);
export const CHASE_SEGMENTS=starts[BIOME_COUNT];
export const CRYSTAL_GATE_COUNT=COURSE.flat().filter(b=>b==="crystal_gate").length;

function smooth(x:number) {
  const u=Math.min(1,Math.max(0,x));
  return u*u*(3-2*u);
}

export function biomeAtSegment(index:number) {
  let zone=0;
  while(zone<BIOME_COUNT-1 && index>=starts[zone+1]) zone++;
  return OZ_BIOMES[zone].index;
}

// The same interpolation drives the lighting, the distant sky, and the road.
// The end of one transition is exactly the start of the next steady section.
export function sceneryAt(distance:number) {
  const span=26;
  const next=Math.min(BIOME_COUNT-1,biomeAtSegment((distance+span)/SEGMENT_LENGTH));
  const from=Math.max(0,next-1);
  const mix=next===0 ? 0 : smooth((distance-starts[next]*SEGMENT_LENGTH+span)/(2*span));
  return {from, next, mix};
}

export function gliderAt(distance:number) {
  const start=starts[3]*SEGMENT_LENGTH,end=starts[4]*SEGMENT_LENGTH;
  return smooth((distance-start+14)/14)*smooth((end-distance+14)/14);
}

// A cubic between checkpoint distances matches both endpoint speeds. Temporary
// pace changes ease out before a boundary, with no teleport on a boost or retry.
export function chaseDistanceAt(seconds:number,offsetM=0) {
  const t=Math.max(0,Math.min(seconds,OZ_CHASE_DURATION_SEC));
  const zone=getBiomeForTime(t);
  const local=t-zone.index*BIOME_DURATION_SEC;
  const u=local/BIOME_DURATION_SEC;
  const length=COURSE[zone.index].length*SEGMENT_LENGTH;
  const tangent=BIOME_DURATION_SEC*(zone.baseSpeed*(1-u)-zone.maxSpeed*u);
  const easeInOut=smooth(local/2)*smooth((BIOME_DURATION_SEC-local)/2);
  return starts[zone.index]*SEGMENT_LENGTH+length*smooth(u)+u*(1-u)*tangent+offsetM*easeInOut;
}

export function advanceChase(time:number,offsetM:number,dt:number,boost:boolean,stumble:number) {
  let seconds=Math.min(OZ_CHASE_DURATION_SEC,time+dt);
  const boundary=Math.round(seconds/BIOME_DURATION_SEC)*BIOME_DURATION_SEC;
  if(Math.abs(seconds-boundary)<1e-8)seconds=boundary;
  const target=stumble>0 ? -3 : boost ? 3 : 0;
  const offset=target+(offsetM-target)*Math.exp(-1.55*dt);
  return {seconds,offset,distance:chaseDistanceAt(seconds,offset)};
}

export function getChaseSegment(index:number): ChaseSegmentBlueprint {
  const i=Math.max(0,Math.floor(index));
  const biomeIndex=biomeAtSegment(i);
  const local=i-starts[biomeIndex];
  const beat=COURSE[biomeIndex][local]??"none";
  let obstacleKind:ChaseObstacleKind="none";
  let turnDir:ChaseTurnDir|null=null;
  let powerup:ChaseSegmentBlueprint["powerup"]=null;
  let shardLane=0;
  switch(beat) {
    case "left": case "right": turnDir=beat;break;
    case "shield": case "boost": case "magnet":
      // A shield is a visible optional detour, never an invisible free miss.
      shardLane=beat==="shield" ? (biomeIndex===1 ? -1 : 1) : 0;
      powerup={kind:beat,lane:shardLane,zFrac:.54};break;
    case "passLeft": case "passRight":
      obstacleKind="lane_block";shardLane=beat==="passLeft"?-1:1;break;
    default: obstacleKind=beat;
  }
  const blockedLanes=obstacleKind==="lane_block"?[-1,0,1].filter(x=>x!==shardLane)
    : obstacleKind==="jump_log"||obstacleKind==="slide_arch"?[-1,0,1]:[];
  const jump=obstacleKind==="jump_log"||obstacleKind==="gap_pit"||obstacleKind==="crystal_gate";
  return {
    index:i,biomeIndex,length:SEGMENT_LENGTH,turnDir,obstacleKind,blockedLanes,shardLane,
    shardArc:jump?"jump":obstacleKind==="slide_arch"?"slide":"flat",
    shardCount:i>=CHASE_SEGMENTS?0:turnDir?4:5,powerup,propSeed:i*23,
    isBiomeGate:local===0&&i>0,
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
  return starts[clamped];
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

/**
 * Level 2 — Pure 24-Obstacle Sequence, Curved Tunnel Spline Math & Deterministic Thief AI
 * (`src/game/level2/obstacles.ts`).
 *
 * Pure, dependency-light logic module (unit-tested with node:test):
 *  - All 24 PRD obstacle encounters across 4 distinct underground zones
 *  - Checkpoints CP2 (after Obs 6), CP3 (after Obs 12), CP4 (after Obs 18)
 *  - Deterministic curved 3D tunnel frame (position, forward, right, up, curvature bank)
 *  - Deterministic Thief path solver with believable lane changes, ducks, jumps, look-backs & late stumble
 *  - Fair collision & avoidance evaluator supporting lane steering, jump, duck, and Gravity Pulse
 */
import type { Level2CheckpointId, ObstacleConfig, ThiefAnimState, TunnelZoneId } from "./types";

export const LANE_WIDTH = 2.05; // meters between Left (-2.05), Center (0), Right (+2.05)
export const TUNNEL_HALF_WIDTH = 3.35;
export const TUNNEL_LENGTH = 560; // meters from hole entry to underground bunker landing

export const ZONE_LABELS: Record<TunnelZoneId, string> = {
  earth_tunnel: "Zone 1 · Earth Tunnel",
  insect_nest: "Zone 2 · Insect Nest",
  crystal_cavern: "Zone 3 · Crystal Cavern",
  bunker_approach: "Zone 4 · Bunker Approach",
};

/** All 24 PRD-designed obstacle encounters across 4 zones (spaced ~20–23m apart for fair 1.5–2.2s read windows). */
export const LEVEL2_OBSTACLES: ObstacleConfig[] = [
  // ---- ZONE 1: EARTH TUNNEL (Obstacles 1–6) ----
  {
    id: "L2_OBS_001",
    index: 1,
    name: "Small Central Rock",
    type: "central_rock",
    zone: "earth_tunnel",
    distance: 32,
    lane: "center",
    warningSeconds: 1.8,
    avoidance: ["left", "right"],
    damage: 1,
    thiefAnimation: "sliding_left",
    thiefTargetLane: -1,
  },
  {
    id: "L2_OBS_002",
    index: 2,
    name: "Low Tree Root",
    type: "low_root",
    zone: "earth_tunnel",
    distance: 54,
    lane: "all",
    warningSeconds: 1.7,
    avoidance: ["duck"],
    damage: 1,
    thiefAnimation: "ducking",
    thiefTargetLane: 0,
  },
  {
    id: "L2_OBS_003",
    index: 3,
    name: "Fallen Wooden Beam",
    type: "fallen_beam",
    zone: "earth_tunnel",
    distance: 76,
    lane: "all",
    warningSeconds: 1.7,
    avoidance: ["jump"],
    damage: 1,
    thiefAnimation: "jumping_obstacle",
    thiefTargetLane: 0,
  },
  {
    id: "L2_OBS_004",
    index: 4,
    name: "Two Staggered Stones",
    type: "staggered_stones",
    zone: "earth_tunnel",
    distance: 98,
    lane: "left",
    warningSeconds: 1.6,
    avoidance: ["right"],
    damage: 1,
    thiefAnimation: "sliding_right",
    thiefTargetLane: 1,
  },
  {
    id: "L2_OBS_005",
    index: 5,
    name: "Mud Patch & Rock",
    type: "mud_and_rock",
    zone: "earth_tunnel",
    distance: 120,
    lane: "right",
    warningSeconds: 1.6,
    avoidance: ["left", "jump"],
    damage: 1,
    thiefAnimation: "sliding_left",
    thiefTargetLane: -1,
  },
  {
    id: "L2_OBS_006",
    index: 6,
    name: "Narrow Curved Passage",
    type: "narrow_curve",
    zone: "earth_tunnel",
    distance: 142,
    lane: "center",
    warningSeconds: 1.6,
    avoidance: ["center"],
    damage: 1,
    thiefAnimation: "looking_backward",
    thiefTargetLane: 0,
  },

  // ---- CHECKPOINT 1 (CP2) AT d = 154m ----
  // ---- ZONE 2: INSECT NEST (Obstacles 7–12) ----
  {
    id: "L2_OBS_007",
    index: 7,
    name: "Giant Crawling Beetle",
    type: "crawling_beetle",
    zone: "insect_nest",
    distance: 168,
    lane: "center",
    warningSeconds: 1.6,
    avoidance: ["left", "right"],
    damage: 1,
    thiefAnimation: "sliding_right",
    thiefTargetLane: 1,
    speed: 1.3,
  },
  {
    id: "L2_OBS_008",
    index: 8,
    name: "Hanging Spiderweb",
    type: "hanging_web",
    zone: "insect_nest",
    distance: 190,
    lane: "all",
    warningSeconds: 1.5,
    avoidance: ["duck", "left"],
    damage: 1,
    thiefAnimation: "ducking",
    thiefTargetLane: -1,
  },
  {
    id: "L2_OBS_009",
    index: 9,
    name: "Two Moving Insects",
    type: "moving_insects",
    zone: "insect_nest",
    distance: 212,
    lane: "center",
    warningSeconds: 1.5,
    avoidance: ["left", "center", "right"],
    damage: 1,
    thiefAnimation: "sliding_left",
    thiefTargetLane: -1,
    speed: 1.6,
  },
  {
    id: "L2_OBS_010",
    index: 10,
    name: "Burrowing Insect Emerging",
    type: "burrowing_insect",
    zone: "insect_nest",
    distance: 234,
    lane: "left",
    warningSeconds: 1.5,
    avoidance: ["center", "right"],
    damage: 1,
    thiefAnimation: "sliding_right",
    thiefTargetLane: 1,
  },
  {
    id: "L2_OBS_011",
    index: 11,
    name: "Falling Soil Chunks",
    type: "falling_soil",
    zone: "insect_nest",
    distance: 256,
    lane: "center",
    warningSeconds: 1.5,
    avoidance: ["left", "right"],
    damage: 1,
    thiefAnimation: "sliding_left",
    thiefTargetLane: -1,
  },
  {
    id: "L2_OBS_012",
    index: 12,
    name: "Beetle Swarm Corridor",
    type: "beetle_swarm",
    zone: "insect_nest",
    distance: 278,
    lane: "right",
    warningSeconds: 1.5,
    avoidance: ["right"],
    damage: 1,
    thiefAnimation: "sliding_right",
    thiefTargetLane: 1,
  },

  // ---- CHECKPOINT 2 (CP3) AT d = 290m ----
  // ---- ZONE 3: CRYSTAL CAVERN (Obstacles 13–18) ----
  {
    id: "L2_OBS_013",
    index: 13,
    name: "Crystal Spike Cluster",
    type: "crystal_cluster",
    zone: "crystal_cavern",
    distance: 306,
    lane: "left",
    warningSeconds: 1.5,
    avoidance: ["left"],
    damage: 1,
    thiefAnimation: "sliding_left",
    thiefTargetLane: -1,
  },
  {
    id: "L2_OBS_014",
    index: 14,
    name: "Rolling Boulder",
    type: "rolling_boulder",
    zone: "crystal_cavern",
    distance: 328,
    lane: "center",
    warningSeconds: 1.5,
    avoidance: ["left", "right"],
    damage: 1,
    thiefAnimation: "sliding_left",
    thiefTargetLane: -1,
    speed: 4.0,
  },
  {
    id: "L2_OBS_015",
    index: 15,
    name: "Broken Underground Rail",
    type: "broken_rail",
    zone: "crystal_cavern",
    distance: 350,
    lane: "all",
    warningSeconds: 1.4,
    avoidance: ["jump"],
    damage: 1,
    thiefAnimation: "jumping_obstacle",
    thiefTargetLane: 0,
  },
  {
    id: "L2_OBS_016",
    index: 16,
    name: "Swinging Stone Pendulum",
    type: "stone_pendulum",
    zone: "crystal_cavern",
    distance: 372,
    lane: "center",
    warningSeconds: 1.4,
    avoidance: ["left", "center", "right"],
    damage: 1,
    thiefAnimation: "sliding_right",
    thiefTargetLane: 1,
    speed: 1.9,
  },
  {
    id: "L2_OBS_017",
    index: 17,
    name: "Collapsing Tunnel Ceiling",
    type: "collapsing_ceiling",
    zone: "crystal_cavern",
    distance: 394,
    lane: "right",
    warningSeconds: 1.4,
    avoidance: ["left", "center"],
    damage: 1,
    thiefAnimation: "sliding_left",
    thiefTargetLane: -1,
  },
  {
    id: "L2_OBS_018",
    index: 18,
    name: "Crystal Barrier",
    type: "crystal_barrier",
    zone: "crystal_cavern",
    distance: 416,
    lane: "all",
    warningSeconds: 1.7,
    avoidance: ["gravity_pulse"],
    damage: 1,
    thiefAnimation: "jumping_obstacle",
    thiefTargetLane: 0,
  },

  // ---- CHECKPOINT 3 (CP4) AT d = 428m ----
  // ---- ZONE 4: BUNKER APPROACH (Obstacles 19–24) ----
  {
    id: "L2_OBS_019",
    index: 19,
    name: "Broken Metal Pipe",
    type: "metal_pipe",
    zone: "bunker_approach",
    distance: 444,
    lane: "all",
    warningSeconds: 1.35,
    avoidance: ["duck"],
    damage: 1,
    thiefAnimation: "ducking",
    thiefTargetLane: 0,
  },
  {
    id: "L2_OBS_020",
    index: 20,
    name: "Rotating Ventilation Fan",
    type: "ventilation_fan",
    zone: "bunker_approach",
    distance: 465,
    lane: "center",
    warningSeconds: 1.35,
    avoidance: ["left", "right", "duck"],
    damage: 1,
    thiefAnimation: "sliding_left",
    thiefTargetLane: -1,
    speed: 2.2,
  },
  {
    id: "L2_OBS_021",
    index: 21,
    name: "Moving Security Gate",
    type: "security_gate",
    zone: "bunker_approach",
    distance: 486,
    lane: "center",
    warningSeconds: 1.35,
    avoidance: ["left", "center", "right"],
    damage: 1,
    thiefAnimation: "sliding_right",
    thiefTargetLane: 1,
    speed: 1.7,
  },
  {
    id: "L2_OBS_022",
    index: 22,
    name: "Electrical Floor Hazard",
    type: "electric_floor",
    zone: "bunker_approach",
    distance: 507,
    lane: "center",
    warningSeconds: 1.3,
    avoidance: ["jump", "right"],
    damage: 1,
    thiefAnimation: "jumping_obstacle",
    thiefTargetLane: 1,
  },
  {
    id: "L2_OBS_023",
    index: 23,
    name: "Rapid Debris Sequence",
    type: "rapid_debris",
    zone: "bunker_approach",
    distance: 528,
    lane: "all",
    warningSeconds: 1.3,
    avoidance: ["duck", "left"],
    damage: 1,
    thiefAnimation: "losing_balance",
    thiefTargetLane: -1,
  },
  {
    id: "L2_OBS_024",
    index: 24,
    name: "Collapsing Bunker Entrance",
    type: "collapsing_entrance",
    zone: "bunker_approach",
    distance: 548,
    lane: "center",
    warningSeconds: 1.35,
    avoidance: ["center", "duck"],
    damage: 1,
    thiefAnimation: "recovering",
    thiefTargetLane: 0,
  },
];

export const CHASE_CHECKPOINT_DISTANCES: Record<"CP1" | "CP2" | "CP3" | "CP4", number> = {
  CP1: 0,
  CP2: 152, // right after Obstacle 6 (d=142)
  CP3: 288, // right after Obstacle 12 (d=278)
  CP4: 426, // right after Obstacle 18 (d=416)
};

export function getZoneForDistance(dist: number): TunnelZoneId {
  if (dist < 152) return "earth_tunnel";
  if (dist < 288) return "insect_nest";
  if (dist < 426) return "crystal_cavern";
  return "bunker_approach";
}

export function getCheckpointForDistance(dist: number): Level2CheckpointId {
  if (dist >= CHASE_CHECKPOINT_DISTANCES.CP4) return "CP4";
  if (dist >= CHASE_CHECKPOINT_DISTANCES.CP3) return "CP3";
  if (dist >= CHASE_CHECKPOINT_DISTANCES.CP2) return "CP2";
  return "CP1";
}

export function getTargetSlideSpeed(dist: number): number {
  // Fast, exhilarating underground pursuit: 12.0 m/s launch -> 14.0..20.5 m/s across 4 zones
  if (dist < 20) return 12.0 + (dist / 20) * 2.0; // Launch: 12.0..14.0 m/s
  if (dist < 152) return 14.0 + ((dist - 20) / 132) * 1.8; // Zone 1: 14.0..15.8 m/s
  if (dist < 288) return 15.8 + ((dist - 152) / 136) * 1.6; // Zone 2: 15.8..17.4 m/s
  if (dist < 426) return 17.4 + ((dist - 288) / 138) * 1.6; // Zone 3: 17.4..19.0 m/s
  return Math.min(20.5, 19.0 + ((dist - 426) / 134) * 1.5); // Zone 4: 19.0..20.5 m/s
}

export interface TunnelFrame {
  pos: [number, number, number];
  forward: [number, number, number];
  right: [number, number, number];
  up: [number, number, number];
  bankRad: number;
}

/**
 * Deterministic smoothly curving & descending 3D tunnel centerline.
 * Starts at (0, -2, 0) and winds underground along -Z with gentle S-curves and downhill slope.
 */
export function sampleTunnelPoint(dist: number): [number, number, number] {
  const s = Math.max(0, dist);
  // Sweeping S-curves tuned so obstacles stay clearly readable 20m+ ahead
  const x =
    Math.sin(s * 0.022) * 14.0 +
    Math.sin(s * 0.051 + 0.9) * 5.2 +
    Math.cos(s * 0.013) * 4.5 -
    4.5;
  // Steep initial drop easing into steady underground slide descent
  const y = -3.0 - s * 0.24 - Math.sin(s * 0.03) * 1.6;
  const z = -s * 0.96;
  return [x, y, z];
}

export function sampleTunnelFrame(dist: number): TunnelFrame {
  const eps = 0.4;
  const p0 = sampleTunnelPoint(dist);
  const pPrev = sampleTunnelPoint(Math.max(0, dist - eps));
  const pNext = sampleTunnelPoint(dist + eps);

  let fx = pNext[0] - pPrev[0];
  let fy = pNext[1] - pPrev[1];
  let fz = pNext[2] - pPrev[2];
  const fLen = Math.hypot(fx, fy, fz) || 1;
  fx /= fLen;
  fy /= fLen;
  fz /= fLen;

  // World-up cross forward -> right vector (keep tunnel floor level laterally)
  // right = normalize(forward x worldUp)
  let rx = -fz;
  let ry = 0;
  let rz = fx;
  const rLen = Math.hypot(rx, rz) || 1;
  rx /= rLen;
  rz /= rLen;

  // up = right x forward
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;

  // Compute curvature for smooth camera banking
  const pAhead = sampleTunnelPoint(dist + 4.0);
  const dx2 = pAhead[0] - 2 * pNext[0] + pPrev[0];
  const bankRad = Math.max(-0.18, Math.min(0.18, -dx2 * 0.22));

  return {
    pos: p0,
    forward: [fx, fy, fz],
    right: [rx, ry, rz],
    up: [ux, uy, uz],
    bankRad,
  };
}

/** Deterministic oscillating lateral offset for moving hazards (beetles, pendulum, security gate). */
export function getMovingObstacleX(obs: ObstacleConfig, timeSec: number): number {
  const spd = obs.speed ?? 1.5;
  switch (obs.type) {
    case "crawling_beetle":
      return Math.sin(timeSec * spd + obs.index) * (LANE_WIDTH * 0.95);
    case "moving_insects":
      return Math.sin(timeSec * spd + obs.index * 0.7) * (LANE_WIDTH * 1.0);
    case "stone_pendulum":
      return Math.sin(timeSec * spd + 0.5) * (LANE_WIDTH * 1.05);
    case "security_gate":
      // Opens one lane smoothly back and forth
      return Math.sin(timeSec * spd) * LANE_WIDTH;
    default:
      return obs.lane === "left" ? -LANE_WIDTH : obs.lane === "right" ? LANE_WIDTH : 0;
  }
}

export interface PlayerSlidePose {
  distance: number;
  lateralX: number; // meters from tunnel centerline (-TUNNEL_HALF_WIDTH..+TUNNEL_HALF_WIDTH)
  jumpY: number; // height above tunnel floor (0..2.2m)
  ducking: boolean;
  pulseActive: boolean;
}

export interface ObstacleCheckResult {
  hit: boolean;
  shatteredBarrier: boolean;
  mudSlow: boolean;
}

export const SLIDE_DUCK_TAP_DURATION = 0.85;
export const SLIDE_DUCK_HOLD_REFRESH = 0.35;
export const GRAVITY_PULSE_DURATION = 3.0;
export const GRAVITY_PULSE_COOLDOWN = 30.0;

export interface PulseShieldState {
  activeSec: number;
  cooldownSec: number;
}

export function createPulseShieldState(): PulseShieldState {
  return { activeSec: 0, cooldownSec: 0 };
}

export function canActivatePulseShield(state: PulseShieldState): boolean {
  return state.activeSec <= 0 && state.cooldownSec <= 0;
}

export function activatePulseShield(state: PulseShieldState): boolean {
  if (!canActivatePulseShield(state)) return false;
  state.activeSec = GRAVITY_PULSE_DURATION;
  state.cooldownSec = GRAVITY_PULSE_COOLDOWN;
  return true;
}

/** Step 3s active glowing-ball shield first, then 30s cooldown before PULSE re-enables. */
export function stepPulseShield(state: PulseShieldState, dt: number): void {
  if (dt <= 0) return;
  if (state.activeSec > 0) {
    if (dt >= state.activeSec) {
      const rem = dt - state.activeSec;
      state.activeSec = 0;
      state.cooldownSec = Math.max(0, state.cooldownSec - rem);
    } else {
      state.activeSec -= dt;
    }
  } else if (state.cooldownSec > 0) {
    state.cooldownSec = Math.max(0, state.cooldownSec - dt);
  }
}

/** Automatically re-enable the PULSE button immediately after claiming an AdMob +3 Hearts reward. */
export function resetPulseShieldAfterAd(state: PulseShieldState): void {
  state.activeSec = 0;
  state.cooldownSec = 0;
}

/** While the glowing Pulse Energy Ball is active, ANY obstacle colliding with it gets destroyed! */
export function isObstaclePulseBreakable(_type: ObstacleConfig["type"]): boolean {
  return true;
}

/**
 * Evaluate fair collision between sliding player and a single obstacle encounter.
 * Returns { hit, shatteredBarrier, mudSlow }.
 * While `player.pulseActive` is true (character inside glowing ball):
 *  - ANY obstacle colliding with the glowing ball is destroyed (`shatteredBarrier: true`).
 *  - The player NEVER takes damage (`hit: false`) and NEVER gets slowed (`mudSlow: false`).
 */
export function evaluateObstacleInteraction(
  obs: ObstacleConfig,
  player: PlayerSlidePose,
  timeSec: number,
  alreadyShattered: boolean,
): ObstacleCheckResult {
  if (alreadyShattered) {
    return { hit: false, shatteredBarrier: false, mudSlow: false };
  }

  const dz = player.distance - obs.distance;

  // Glowing Pulse Ball Shield: ANY obstacle that meets the glowing ball is immediately destroyed with zero heart loss!
  if (player.pulseActive) {
    const shatterReach = obs.type === "crystal_barrier" ? -8.5 : -3.4;
    if (dz > shatterReach && dz < 2.2) {
      return { hit: false, shatteredBarrier: true, mudSlow: false };
    }
    return { hit: false, shatteredBarrier: false, mudSlow: false };
  }

  // Crystal barrier without Pulse active hits cleanly on impact
  if (obs.type === "crystal_barrier") {
    if (Math.abs(dz) < 1.15) {
      return { hit: true, shatteredBarrier: false, mudSlow: false };
    }
    return { hit: false, shatteredBarrier: false, mudSlow: false };
  }

  // Trigger window along tunnel axis
  if (Math.abs(dz) > 1.15) {
    return { hit: false, shatteredBarrier: false, mudSlow: false };
  }

  const px = player.lateralX;
  const py = player.jumpY;
  const duck = player.ducking;

  switch (obs.type) {
    case "central_rock":
      return { hit: Math.abs(px) < 1.05 && py < 0.9, shatteredBarrier: false, mudSlow: false };

    case "low_root":
    case "metal_pipe":
      return { hit: !duck, shatteredBarrier: false, mudSlow: false };

    case "fallen_beam":
    case "broken_rail":
      return { hit: py < 0.72, shatteredBarrier: false, mudSlow: false };

    case "staggered_stones":
      // Blocks left & center; right lane is wide open
      return { hit: px < 0.9 && py < 0.95, shatteredBarrier: false, mudSlow: false };

    case "mud_and_rock": {
      const inMud = px > -0.6 && px < 1.1 && py < 0.4;
      const hitRock = px > 1.05 && py < 0.9;
      return { hit: hitRock, shatteredBarrier: false, mudSlow: inMud };
    }

    case "narrow_curve":
      // Narrow safe center channel (|px| < 1.35)
      return { hit: Math.abs(px) > 1.45, shatteredBarrier: false, mudSlow: false };

    case "crawling_beetle": {
      const bx = getMovingObstacleX(obs, timeSec);
      return { hit: Math.abs(px - bx) < 1.05 && py < 0.95, shatteredBarrier: false, mudSlow: false };
    }

    case "hanging_web":
      // Covers center & right overhead; duck anywhere OR take far-left lane
      return { hit: !duck && px > -1.25, shatteredBarrier: false, mudSlow: false };

    case "moving_insects": {
      const bx = getMovingObstacleX(obs, timeSec);
      const bx2 = -bx;
      const hit1 = Math.abs(px - bx) < 0.82 && py < 0.85;
      const hit2 = Math.abs(px - bx2) < 0.82 && py < 0.85;
      return { hit: hit1 || hit2, shatteredBarrier: false, mudSlow: false };
    }

    case "burrowing_insect":
      // Emerges on left lane (-LANE_WIDTH)
      return { hit: px < -0.75 && py < 1.1, shatteredBarrier: false, mudSlow: false };

    case "falling_soil":
      // Impact zone marked in center
      return { hit: Math.abs(px) < 1.1, shatteredBarrier: false, mudSlow: false };

    case "beetle_swarm":
      // Swarm blocks left & center; open corridor on right (px > 0.85)
      return { hit: px < 0.8, shatteredBarrier: false, mudSlow: false };

    case "crystal_cluster":
      // Blocks center & right; open lane on left (px < -0.8)
      return { hit: px > -0.75, shatteredBarrier: false, mudSlow: false };

    case "rolling_boulder":
      // Rolls down center lane
      return { hit: Math.abs(px) < 1.15 && py < 1.25, shatteredBarrier: false, mudSlow: false };

    case "stone_pendulum": {
      const swX = getMovingObstacleX(obs, timeSec);
      return { hit: Math.abs(px - swX) < 1.0 && py < 1.3, shatteredBarrier: false, mudSlow: false };
    }

    case "collapsing_ceiling":
      // Debris slams right lane (px > 0.75)
      return { hit: px > 0.75, shatteredBarrier: false, mudSlow: false };

    case "ventilation_fan":
      // Rotating blades cover center unless ducking or taking far left/right
      return { hit: Math.abs(px) < 1.2 && !duck, shatteredBarrier: false, mudSlow: false };

    case "security_gate": {
      // Safe gap moves smoothly at gateGapX
      const gapX = getMovingObstacleX(obs, timeSec);
      return { hit: Math.abs(px - gapX) > 1.28, shatteredBarrier: false, mudSlow: false };
    }

    case "electric_floor":
      // Electrifies left & center floor; jump OR ride right lane
      return { hit: px < 0.95 && py < 0.62, shatteredBarrier: false, mudSlow: false };

    case "rapid_debris":
      // High lintel + right rubble -> duck on left or center
      return { hit: !duck || px > 1.1, shatteredBarrier: false, mudSlow: false };

    case "collapsing_entrance":
      // Narrowing low doorway in center -> center + duck (or low dash)
      return { hit: Math.abs(px) > 1.35 || !duck, shatteredBarrier: false, mudSlow: false };

    default:
      return { hit: false, shatteredBarrier: false, mudSlow: false };
  }
}

export interface ThiefTunnelPose {
  lateralX: number;
  jumpY: number;
  ducking: boolean;
  anim: ThiefAnimState;
}

/**
 * Deterministic spline-based Thief AI along the tunnel.
 * Thief smoothly weaves into each upcoming obstacle's safe lane, jumps beams, ducks pipes,
 * glances back cleanly, and stumbles near Obstacle 23 so the player closes the gap before the bunker!
 */
function laneForObs(obs: ObstacleConfig, timeSec: number): number {
  if (obs.type === "security_gate") {
    return getMovingObstacleX(obs, timeSec);
  }
  if (obs.type === "crawling_beetle" || obs.type === "stone_pendulum") {
    const hazX = getMovingObstacleX(obs, timeSec);
    return Math.max(-LANE_WIDTH, Math.min(LANE_WIDTH, -hazX * 1.15));
  }
  return obs.thiefTargetLane * LANE_WIDTH;
}

export function evaluateThiefOnTunnel(thiefDist: number, timeSec: number): ThiefTunnelPose {
  let targetLaneX = 0;
  let anim: ThiefAnimState = "sliding_straight";
  let jumpY = 0;
  let ducking = false;

  // Locate surrounding obstacles [prevObs, nextObs] around thiefDist for C1-smooth lane spline
  let prevObs: ObstacleConfig | null = null;
  let nextObs: ObstacleConfig | null = null;
  for (const obs of LEVEL2_OBSTACLES) {
    if (obs.distance >= thiefDist) {
      nextObs = obs;
      break;
    }
    prevObs = obs;
  }

  const prevLaneX = prevObs ? laneForObs(prevObs, timeSec) : 0;
  const prevDist = prevObs ? prevObs.distance : 0;

  if (nextObs) {
    const nextLaneX = laneForObs(nextObs, timeSec);
    const span = Math.max(6, nextObs.distance - prevDist);
    const t = Math.max(0, Math.min(1, (thiefDist - prevDist) / span));
    const smoothT = t * t * (3 - 2 * t);
    targetLaneX = prevLaneX + (nextLaneX - prevLaneX) * smoothT;

    const toObs = nextObs.distance - thiefDist;
    const fromPrev = prevObs ? thiefDist - prevObs.distance : 99;
    const activeObs = fromPrev < 2.2 && prevObs ? prevObs : toObs < 5.5 ? nextObs : null;
    if (activeObs) {
      const rel = activeObs.distance - thiefDist;
      anim = activeObs.thiefAnimation;
      if (anim === "jumping_obstacle") {
        const jPhase = Math.max(0, Math.min(1, 1 - (rel + 2.0) / 7.2));
        jumpY = Math.sin(jPhase * Math.PI) * 1.45;
      } else if (anim === "ducking" || activeObs.type === "collapsing_entrance") {
        ducking = true;
      }
    } else if (Math.abs(nextLaneX - prevLaneX) > 0.4) {
      anim = nextLaneX < prevLaneX ? "sliding_left" : "sliding_right";
    }
  } else {
    targetLaneX = prevLaneX * Math.max(0, 1 - (thiefDist - prevDist) / 14);
    anim = "landing_bunker";
  }

  return { lateralX: targetLaneX, jumpY, ducking, anim };
}

/** Distance-culling window along the 560m tunnel so mobile GPUs only render & animate nearby ribs and obstacles. */
export function isTunnelSegmentVisible(segmentDist: number, playerDist: number): boolean {
  const rel = segmentDist - playerDist;
  return rel >= -18 && rel <= 112;
}


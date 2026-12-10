/**
 * Deterministic Multi-World Whip-Pan Transition Controller (`src/longform/<proj>/shared/world_transition.ts`).
 *
 * Dual Camera Law:
 *   - Same world  -> whipVel = [0, 0], continuous shake-free Hero-follow runs untouched.
 *   - World shift -> 5-7f directional whip-pan accelerates out of World A, swaps `activeWorld`
 *                    at peak smear (u >= 0.5), and settles smoothly into World B.
 */
export type WhipDir = "left" | "right" | "up" | "down";

export type WorldWhip = {
  /** Frame index (local to part or global) where the 5-7f world shift begins. */
  startFrame: number;
  /** Duration in frames (recommended: 6 frames = 0.20s @ 30fps). */
  durationFrames: number;
  fromWorld: string;
  toWorld: string;
  dir?: WhipDir;
  /** Peak UV smear magnitude (clamped safely <= 0.20 inside WhipBlur). */
  strength?: number;
};

export type WhipEval = {
  activeWorld: string;
  /** Camera lookAt angular swing offset [yawRad, pitchRad] during active whip frames. */
  yawOffsetRad: number;
  pitchOffsetRad: number;
  /** Normalized directional WhipBlur velocity [vx, vy] (0,0 outside transitions!). */
  whipVel: [number, number];
  isWhipping: boolean;
};

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

export function evalWorldWhip(
  frame: number,
  transitions: readonly WorldWhip[],
  initialWorld: string
): WhipEval {
  let current = initialWorld;
  for (const tr of transitions) {
    const dur = Math.max(4, tr.durationFrames || 6);
    const end = tr.startFrame + dur;
    if (frame >= end) {
      current = tr.toWorld;
      continue;
    }
    if (frame >= tr.startFrame && frame < end) {
      const u = clamp01((frame - tr.startFrame + 0.5) / dur);
      const pastMid = u >= 0.5;
      current = pastMid ? tr.toWorld : tr.fromWorld;

      // strength === 0 -> pure continuous Portal Glide (zero whip blur, zero angular swing)
      if ((tr.strength ?? 0.16) <= 0.001) {
        return {
          activeWorld: current,
          yawOffsetRad: 0,
          pitchOffsetRad: 0,
          whipVel: [0, 0],
          isWhipping: false,
        };
      }

      // Smooth bell curve velocity peaking cleanly at midpoint (u = 0.5).
      const bell = Math.sin(Math.PI * u);
      const smear = bell * bell * Math.min(0.2, tr.strength ?? 0.16);
      // Outgoing swing ramps away (+), incoming swing settles back from opposite side (- -> 0).
      const swingSign = pastMid ? -(1 - u) * 2.0 : u * 2.0;
      const swing = Math.sin(Math.PI * 0.5 * swingSign) * 0.55;

      const dir = tr.dir ?? "right";
      const sx = dir === "right" ? 1 : dir === "left" ? -1 : 0;
      const sy = dir === "up" ? 1 : dir === "down" ? -1 : 0;
      return {
        activeWorld: current,
        yawOffsetRad: sx * swing,
        pitchOffsetRad: sy * swing * 0.7,
        whipVel: [sx * smear, sy * smear],
        isWhipping: true,
      };
    }
  }
  return {
    activeWorld: current,
    yawOffsetRad: 0,
    pitchOffsetRad: 0,
    whipVel: [0, 0],
    isWhipping: false,
  };
}

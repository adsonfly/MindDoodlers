import { MathUtils } from "three";
import type { PlayerState } from "./types";

// Level 1 uses the same cycle at every speed. Physics advances it by distance.
export function groundMode(speedRatio: number) {
  return speedRatio > 0.12 ? "walk" : "stand";
}

export function walkTilt(speedRatio: number) {
  return speedRatio * 6;
}

// The sky levels share jump and gravity-flip poses on either side of a platform.
export function platformPose(p: PlayerState, flipping: boolean) {
  if (!p.grounded || flipping) {
    const phase = MathUtils.clamp(.4 + p.vel.y * p.gravDir * .05, 0, .8);
    return { mode: flipping ? "shock" : "trailLeap", phase, tilt: 0 };
  }
  return { mode: groundMode(p.speedRatio), phase: p.walkPhase, tilt: walkTilt(p.speedRatio) };
}

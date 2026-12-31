import { MathUtils } from "three";
import { PHYS, stepPlayerPhysics } from "../physics";
import type { BoxCollider, InputState, PlayerState } from "../types";

export const PLAZA = .08;
export const TERRACE = 2.1;
export const RAMP_START = 5.3;
export const RAMP_END = -3.85;
export const ALTAR_Z = -13.2;
export const SOCKET_TIME = 1.4;
export const FINALE_TIME = 5.2;

export function isSanctuaryRun(player: PlayerState) {
  return player.speedRatio > .57 && Math.cos(player.yaw) < -.52;
}

export function altarFloor(_x: number, z: number) {
  const t = MathUtils.clamp((RAMP_START - z) / (RAMP_START - RAMP_END), 0, 1);
  return MathUtils.lerp(PLAZA, TERRACE, t);
}

// The central processional ramp and the two courts have a continuous surface.
// Resolve feet against it BEFORE counting strides, including on the way down.
export function moveInSanctuary(player: PlayerState, input: InputState, colliders: BoxCollider[],
  sealOpen: boolean, dt: number, onJump: () => void, onLand: () => void, onFootfall: () => void) {
  if (dt <= 0) return;
  const {pos, vel} = player;
  const x = pos.x, z = pos.z, planted = player.grounded, phase = player.walkPhase;
  stepPlayerPhysics(player, input, 0, colliders, dt, undefined, onJump);
  pos.z = MathUtils.clamp(pos.z, sealOpen ? ALTAR_Z + 3.05 : -4.18, 15);
  // Flared railings guide the approach without letting feet cross the edges.
  const width = 3.88 + 4.4 * MathUtils.smoothstep(pos.z, RAMP_START, 9);
  pos.x = MathUtils.clamp(pos.x, -width, width);
  if (pos.z === z) vel.z = 0;
  if (pos.x === x) vel.x = 0;

  const floor = altarFloor(pos.x, pos.z);
  if (vel.y <= 0 && (planted || pos.y <= floor)) {
    pos.y = floor;
    vel.y = 0;
    player.grounded = true;
    if (!planted) {
      player.squash = .18;
      onLand();
    }
  }
  const distance = Math.hypot(pos.x - x, pos.z - z);
  const speed = distance / dt;
  player.speedRatio = Math.min(1, speed / PHYS.runSpeed);
  player.walkPhase = phase;
  if (player.grounded && speed > .25) {
    const stride = isSanctuaryRun(player)
      ? 2.1 + .72 * MathUtils.smoothstep(speed, 2, PHYS.runSpeed)
      : PHYS.walkStride;
    player.walkPhase = (phase + distance / stride) % 1;
    if (Math.floor(2 * phase) !== Math.floor(2 * player.walkPhase)) onFootfall();
  }
}

// One continuous throw, then a wave of light and a small celebratory hop.
export function restorationAt(t: number) {
  const flight = MathUtils.smoothstep(t, .22, SOCKET_TIME);
  const bloom = MathUtils.smoothstep(t, SOCKET_TIME, FINALE_TIME - .35);
  const hop = MathUtils.clamp((t - 2.05) / .62, 0, 1);
  return {
    flight, bloom,
    lift: 1.62 * 4 * flight * (1 - flight),
    hop: .63 * 4 * hop * (1 - hop),
    turn: MathUtils.smoothstep(t, 1.62, 2.23),
    cheer: MathUtils.smoothstep(t, 1.94, 2.27) - MathUtils.smoothstep(t, 3.65, 4.28),
  };
}

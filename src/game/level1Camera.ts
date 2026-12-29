import { MathUtils, Vector3 } from "three";
import { raycastCameraColliders } from "../engine/style_core";
import type { BoxCollider, PlayerState } from "./types";

// The grass cap and bridge decking sit above the cliff collision boxes. Keep
// the whole near plane in the open space between them and the inverted path.
const LOW = 1.05;
const HIGH = 5.62;
const safeHeight = (y: number) => MathUtils.clamp(y, LOW, HIGH);

export class Level1Camera {
  private readonly target = new Vector3();
  private readonly eye = new Vector3();
  private readonly ray = new Vector3();

  follow(pos: Vector3, look: Vector3, player: Pick<PlayerState, "pos" | "gravDir">,
    yaw: number, pitch: number, launching: boolean, colliders: BoxCollider[], dt: number) {
    const { target, eye, ray } = this;
    const { x, y, z } = player.pos;
    const inverted = player.gravDir > 0;
    const reveal = inverted || launching ? 0 :
      1 - MathUtils.smoothstep(Math.hypot(x + 1.4, z - 3.6), 1.8, 7.8);
    const distance = inverted ? 5.6 : 6.25 + reveal * 2.85;
    const angle = inverted ? -MathUtils.clamp(pitch * .55, .06, .32) : pitch - .12 - .26 * reveal;
    const arm = Math.cos(angle) * distance;
    // A low orbit still needs to frame the hero's feet during the flower reveal.
    const height = inverted ? -.95 : 1.35 + reveal * (1.05 + .48 * MathUtils.smoothstep(pitch, -.18, .3));
    target.set(x, MathUtils.clamp(y + height, .65, HIGH), z);
    eye.set(x + Math.sin(yaw) * arm,
      safeHeight(target.y + Math.sin(angle) * distance + (inverted ? -.35 : .55)),
      z + Math.cos(yaw) * arm);

    // Test the actual interpolated view. Smoothing after the collision check
    // otherwise sends the lens through a corner on quick pans and gravity flips.
    pos.lerp(eye, 1 - Math.exp(-10 * dt));
    look.lerp(target, 1 - Math.exp(-13 * dt));
    ray.copy(pos).sub(look);
    const length = ray.length();
    if (length > .001) {
      ray.divideScalar(length);
      const hit = raycastCameraColliders(look, ray, length + .38, colliders);
      if (hit !== null) {
        pos.copy(look).addScaledVector(ray, Math.max(.04, hit - .38));
        // At a pillar or a lantern, use the open space above (below when
        // inverted) rather than collapsing the boom to a first-person view.
        const vertical = Math.sqrt(Math.max(0, 2.5 ** 2 - (pos.x - look.x) ** 2 - (pos.z - look.z) ** 2));
        if (vertical > 0) pos.y = inverted ? Math.min(pos.y, look.y - vertical) : Math.max(pos.y, look.y + vertical);
      }
    }
    pos.y = safeHeight(pos.y);
  }
}

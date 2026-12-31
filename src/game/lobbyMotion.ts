import type { FrontOpts } from "../engine/toon";

export const warmupSeconds = 14;

// Each beat eases in, holds briefly, then eases out. Only the breath crosses
// the loop boundary, completing five full cycles in the same period.
export function lobbyPose(seconds: number): Omit<FrontOpts, "seed"> {
  const t = seconds % warmupSeconds;
  function ease(start: number, end: number) {
    const u = Math.max(0, Math.min(1, (t - start) / (end - start)));
    return u * u * (3 - 2 * u);
  }
  const beat = (a: number, b: number, c: number, d: number) => ease(a,b) - ease(c,d);
  const left = beat(.46, 1, 1.48, 1.93);
  const right = beat(1.48, 1.98, 2.36, 2.83);
  const check = beat(.42, .93, 2.39, 2.85);
  const bend = beat(2.67, 3.38, 3.54, 4.17) + beat(4.45, 5.16, 5.39, 6.08);
  const reach = beat(6.91, 7.84, 10.74, 11.69);
  const stretch = beat(7.83, 8.46, 8.71, 9.26) - beat(9.26, 9.89, 10.14, 10.75);
  const nod = check + .54 * bend;
  const blink = [.36, 2.58, 6.34, 9.24, 11.95, 13.27]
    .some(at => t >= at && t < at + .13);
  return {
    mode: "stand", facing: 0, blink,
    expr: check > .05 ? "curious" : bend > .25 ? "determined" :
      t > 6.4 && t < 12 ? "smile" : "neutral",
    look: 1.04 * (right - left) - .47 * stretch,
    lookY: check * 1.1 - .48 * reach,
    tilt: 7.8 * stretch + 2.4 * (right - left),
    headTilt: 5.6 * (right - left) - 2.3 * stretch,
    breathe: Math.sin(10 * Math.PI * t / warmupSeconds),
    warmup: { bend, reach, nod },
  };
}

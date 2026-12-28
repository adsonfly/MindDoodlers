import { getChaseSegment, SEGMENT_LENGTH } from "./level4Logic";

// Arc length parametrisation. Both curbs, the road mesh and every prop use this
// frame. The runner is at the origin, with the course rotating beneath it.
export class MountainRoute {
  private readonly centers = [{ x: 0, z: 0 }];
  private readonly headings = [0];
  private heading(d: number) {
    const i = Math.max(0, Math.floor((d + SEGMENT_LENGTH / 2) / SEGMENT_LENGTH));
    while (this.headings.length <= i) {
      const n = this.headings.length - 1;
      const turn = getChaseSegment(n).turnDir;
      this.headings.push(this.headings[n] + (turn === "left" ? -1 : turn === "right" ? 1 : 0) * Math.PI / 2);
    }
    const a = this.headings[Math.max(0, i - 1)];
    const blend = Math.min(1, Math.max(0, .5 + (d - i * SEGMENT_LENGTH) / 20));
    return a + (this.headings[i] - a) * blend + .19 * Math.sin(d / 23) + .1 * Math.sin(d / 9);
  }

  at(d: number, offset = 0) {
    const n = Math.max(0, Math.floor(d));
    while (this.centers.length <= n) {
      const k = this.centers.length - 1;
      const p = this.centers[k], angle = this.heading(k + .5);
      this.centers.push({ x: p.x + Math.sin(angle), z: p.z - Math.cos(angle) });
    }
    const a = this.heading(d), step = this.heading(n + .5);
    return {
      x: this.centers[n].x + (d - n) * Math.sin(step) + offset * Math.cos(a),
      z: this.centers[n].z - (d - n) * Math.cos(step) + offset * Math.sin(a),
      y: 2.9 * Math.sin(d / 26) + .78 * Math.sin(d / 9.7),
      a,
    };
  }
}

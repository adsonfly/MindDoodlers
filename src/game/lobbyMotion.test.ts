import test from "node:test";
import assert from "node:assert/strict";
import { lobbyPose, warmupSeconds } from "./lobbyMotion";

test("The idle loop starts and ends on Doodle's standing pose", () => {
  const rest = lobbyPose(0);
  assert.equal(rest.mode, "stand");
  assert.deepEqual(rest.warmup, {bend:0, reach:0, nod:0});
  assert.deepEqual(lobbyPose(warmupSeconds), rest);
  assert.deepEqual(lobbyPose(2*warmupSeconds), rest);
  assert.ok(Math.abs(lobbyPose(warmupSeconds-.0001).breathe!) < .001);
  for (const hz of [30,60,120]) {
    let last: NonNullable<typeof rest.warmup> = rest.warmup!;
    for (let i=1;i<=hz*warmupSeconds;i++) {
      const pose = lobbyPose(i/hz);
      assert.equal(pose.mode,"stand");
      const current = pose.warmup!;
      for (const key of ["bend","reach","nod"] as const) {
        assert.ok(current[key]>=0 && current[key]<=1);
        assert.ok(Math.abs(last[key]-current[key])<.12);
      }
      last=current;
    }
  }
});

test("Doodle checks both feet, squats twice and stretches to both sides", () => {
  const left=lobbyPose(1.2),right=lobbyPose(2.1);
  assert.ok(left.look!<0 && right.look!>0 && left.lookY!>0 && right.lookY!>0);
  assert.equal(lobbyPose(3.5).warmup!.bend,1);
  assert.equal(lobbyPose(4.3).warmup!.bend,0);
  assert.equal(lobbyPose(5.2).warmup!.bend,1);
  assert.ok(lobbyPose(8.5).tilt!>0 && lobbyPose(10).tilt!<0);
  assert.equal(lobbyPose(8.5).warmup!.reach,1);
});

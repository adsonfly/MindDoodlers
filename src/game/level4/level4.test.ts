import assert from "node:assert/strict";
import test from "node:test";
import {
  BIOME_COUNT,
  BIOME_DURATION_SEC,
  LANE_WIDTH,
  OZ_BIOMES,
  OZ_CHASE_DURATION_SEC,
  SEGMENT_LENGTH,
  applyStumbleToOgre,
  checkChaseSegmentObstacle,
  createOgreChaserState,
  evaluateTrapStage,
  evaluateTurnInput,
  formatChaseClock,
  getBiomeForTime,
  getBiomeStartSegment,
  getBiomeStartTime,
  getChaseSegment,
  getRunSpeedForTime,
  laneToX,
  snapLaneIndex,
  stepOgreChaser,
  steerRunner,
} from "./level4Logic";
import { MountainRoute } from "./route";
import { normalizeLevel4State } from "./types";

test("legacy deep-link state names normalize cleanly to the new 4-act states", () => {
  assert.equal(normalizeLevel4State("RIFT_ISLES"), "CAVE_HEIST");
  assert.equal(normalizeLevel4State("SMASH_ARENA"), "OZ_CHASE");
  assert.equal(normalizeLevel4State("ARCHITECT_INTRO"), "TRAP_ESCAPE");
  assert.equal(normalizeLevel4State("ARCHITECT_BOSS"), "ALTAR_FINALE");
  assert.equal(normalizeLevel4State("WORLD_REBORN"), "WORLD_REBORN");
  assert.equal(normalizeLevel4State("LEVEL4_COMPLETE"), "LEVEL4_COMPLETE");
  assert.equal(normalizeLevel4State("CAVE_HEIST"), "CAVE_HEIST");
  assert.equal(normalizeLevel4State("unknown_value"), "CAVE_HEIST");
});

test("5-minute chase divides cleanly into 5 escalating biomes", () => {
  assert.equal(OZ_CHASE_DURATION_SEC, 300);
  assert.equal(BIOME_COUNT, 5);
  assert.equal(OZ_BIOMES.length, 5);

  assert.equal(getBiomeForTime(0).name, "Enchanted Forest");
  assert.equal(getBiomeForTime(60).name, "Emerald Highlands");
  assert.equal(getBiomeForTime(120).name, "Forgotten Kingdom");
  assert.equal(getBiomeForTime(180).name, "Sky Kingdom");
  assert.equal(getBiomeForTime(240).name, "The Last Crossing");
  assert.equal(getBiomeForTime(299.9).index, 4);
  assert.equal(getBiomeForTime(400).index, 4);

  // Speed escalates across biomes
  assert.ok(getRunSpeedForTime(250, false, 0) > getRunSpeedForTime(10, false, 0));
  assert.ok(getRunSpeedForTime(120, true, 0) > getRunSpeedForTime(120, false, 0));
  assert.ok(getRunSpeedForTime(120, false, 0.5) < getRunSpeedForTime(120, false, 0));

  for (let i = 0; i < BIOME_COUNT; i++) {
    assert.equal(getBiomeStartTime(i), i * BIOME_DURATION_SEC);
    assert.ok(getBiomeStartSegment(i) >= 0);
  }
});

test("deterministic chase segment generator stays fair across all 5 biomes", () => {
  // Opening launch segments must always be clear
  assert.equal(getChaseSegment(0).obstacleKind, "none");
  assert.equal(getChaseSegment(1).obstacleKind, "none");

  let turnCount = 0;
  let gateCount = 0;
  for (let i = 0; i < 230; i++) {
    const seg = getChaseSegment(i);
    assert.equal(seg.length, SEGMENT_LENGTH);
    if (seg.obstacleKind === "lane_block") {
      // Every lane block segment MUST leave at least one open lane!
      assert.ok(seg.blockedLanes.length < 3, `segment ${i} blocked all 3 lanes`);
    }
    if (seg.turnDir) {
      turnCount++;
      // Turns never combine with obstacles inside the same chunk
      assert.equal(seg.obstacleKind, "none");
    }
    if (seg.obstacleKind === "crystal_gate") {
      gateCount++;
    }
  }
  assert.ok(turnCount >= 12, "should include plenty of 90° junction turns");
  assert.ok(gateCount >= 5, "should include Candy-Crush crystal barrier gates");
});

test("forgiving 90-degree turn input buffer evaluates ok vs missed accurately", () => {
  assert.equal(evaluateTurnInput("left", 10.0, "left", 0.5), "turn_ok");
  assert.equal(evaluateTurnInput("right", 2.0, "right", 0.2), "turn_ok");
  assert.equal(evaluateTurnInput("left", 15.0, "left", 0.5), "none");
  assert.equal(evaluateTurnInput("left", 0, null, 0), "turn_missed");
  assert.equal(evaluateTurnInput("left", -2.5, "right", 0.5), "turn_missed");
  assert.equal(evaluateTurnInput(null, 0, "left", 0.5), "none");
});

test("obstacle collisions reward jumping logs, sliding arches, and pulsing crystal gates", () => {
  const oz = SEGMENT_LENGTH * 0.56;
  const logSeg = { ...getChaseSegment(0), obstacleKind: "jump_log" as const, blockedLanes: [-1, 0, 1] };
  assert.equal(checkChaseSegmentObstacle(logSeg, oz, 0, 1.3, false, false, false).hit, "none");
  assert.equal(checkChaseSegmentObstacle(logSeg, oz, 0, 0.1, false, false, false).hit, "stumble");

  const archSeg = { ...getChaseSegment(0), obstacleKind: "slide_arch" as const, blockedLanes: [-1, 0, 1] };
  assert.equal(checkChaseSegmentObstacle(archSeg, oz, 0, 0, true, false, false).hit, "none");
  assert.equal(checkChaseSegmentObstacle(archSeg, oz, 0, 0, false, false, false).hit, "stumble");

  const gateSeg = { ...getChaseSegment(0), obstacleKind: "crystal_gate" as const };
  assert.equal(checkChaseSegmentObstacle(gateSeg, oz, 0, 0, false, true, false).hit, "smash_gate");
  assert.equal(checkChaseSegmentObstacle(gateSeg, oz, 0, 0, false, false, false).hit, "stumble");
  assert.equal(checkChaseSegmentObstacle(gateSeg, oz, 0, 0, false, false, true).hit, "none");

  const laneSeg = { ...getChaseSegment(0), obstacleKind: "lane_block" as const, blockedLanes: [-1, 0] };
  assert.equal(checkChaseSegmentObstacle(laneSeg, oz, 1, 0, false, false, false).hit, "none");
  assert.equal(checkChaseSegmentObstacle(laneSeg, oz, 0, 0, false, false, false).hit, "major");
});

test("Red Ogre Giant chaser gap closes on stumble and recovers on clean running", () => {
  const ogre = createOgreChaserState();
  const startGap = ogre.gapM;
  const res1 = applyStumbleToOgre(ogre, false);
  assert.equal(res1.caught, false);
  assert.ok(ogre.gapM < startGap);
  assert.equal(ogre.stumbleCount, 1);

  const res2 = applyStumbleToOgre(ogre, true);
  assert.equal(res2.caught, true);
  assert.ok(ogre.gapM > 7);

  // Clean run boost widens breathing room
  const prevGap = ogre.gapM;
  stepOgreChaser(ogre, 0.5, 5.0, true, false);
  assert.ok(ogre.gapM >= prevGap);
});

test("lane mapping, trap climax staging, and clock formatting work properly", () => {
  assert.equal(laneToX(-1), -LANE_WIDTH);
  assert.equal(laneToX(0), 0);
  assert.equal(laneToX(1), LANE_WIDTH);
  assert.equal(snapLaneIndex(-2.0), -1);
  assert.equal(snapLaneIndex(0.2), 0);
  assert.equal(snapLaneIndex(2.2), 1);

  assert.equal(evaluateTrapStage(0.8, false), "approach");
  assert.equal(evaluateTrapStage(2.6, false), "cut");
  assert.equal(evaluateTrapStage(1.5, true), "fall");
  assert.equal(evaluateTrapStage(5.2, true), "done");

  assert.equal(formatChaseClock(0), "00:00");
  assert.equal(formatChaseClock(75), "01:15");
  assert.equal(formatChaseClock(300), "05:00");
});

test("tilt is continuous, frame-rate independent and neutral holds position",()=>{
  const run=(fps:number)=>{
    let x=0;
    for(let f=0;f<fps;f++)x=steerRunner(x,.2,1/fps);
    return x;
  };
  const partial=run(60);
  assert.ok(partial>0 && partial<LANE_WIDTH);
  assert.ok(Math.abs(partial-run(30))<1e-6);
  assert.equal(steerRunner(partial,0,.1),partial);
  assert.equal(steerRunner(0,-1,10),-3.22);
  assert.equal(steerRunner(0,1,10),3.22);
  const barrier={...getChaseSegment(0),obstacleKind:"lane_block" as const,blockedLanes:[0,1]};
  assert.equal(checkChaseSegmentObstacle(barrier,11.2,-.4,0,false,false,false).hit,"major");
  assert.equal(checkChaseSegmentObstacle(barrier,11.2,-.7,0,false,false,false).hit,"none");
});

test("curves turn with the sign, keep a constant road width and clear the exit",()=>{
  const route=new MountainRoute();
  for(let i=0;i<280;i++){
    const seg=getChaseSegment(i);
    const d=(i+1)*SEGMENT_LENGTH;
    if(seg.turnDir){
      const turn=route.at(d+10).a-route.at(d-10).a;
      assert.ok(turn*(seg.turnDir==="left"?-1:1)>1.13);
      assert.equal(getChaseSegment(i+1).obstacleKind,"none");
      assert.equal(getChaseSegment(i-1).obstacleKind,"none");
    }
    const left=route.at(d,-4), right=route.at(d,4);
    assert.ok(Math.abs(Math.hypot(left.x-right.x,left.z-right.z)-8)<1e-7);
    const prev=route.at(d-.01);
    const next=route.at(d+.01);
    assert.ok(Math.hypot(next.x-prev.x,next.z-prev.z)<.021);
  }
});

test("each chapter can be restarted safely and powerups occur on the route",()=>{
  const available=new Set<string>();
  for(let i=0;i<230;i++){
    const seg=getChaseSegment(i);
    if(i%46===0)assert.equal(seg.obstacleKind,"none");
    if(seg.powerup)available.add(seg.powerup.kind);
  }
  assert.deepEqual([...available].sort(),["boost","magnet","shield"]);
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  BIOME_COUNT,
  CHASE_SEGMENTS,
  CRYSTAL_GATE_COUNT,
  advanceChase,
  chaseDistanceAt,
  sceneryAt,
  gliderAt,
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

test("One-minute chase visits all five environments in twelve-second sections", () => {
  assert.equal(OZ_CHASE_DURATION_SEC, 60);
  assert.equal(BIOME_DURATION_SEC,12);
  assert.equal(BIOME_COUNT, 5);
  assert.equal(OZ_BIOMES.length, 5);

  assert.equal(getBiomeForTime(0).name, "Enchanted Forest");
  assert.equal(getBiomeForTime(12).name, "Emerald Highlands");
  assert.equal(getBiomeForTime(24).name, "Forgotten Kingdom");
  assert.equal(getBiomeForTime(36).name, "Sky Kingdom");
  assert.equal(getBiomeForTime(48).name, "The Last Crossing");
  assert.equal(getBiomeForTime(59.99).index, 4);
  assert.equal(getBiomeForTime(400).index, 4);

  // Speed escalates across biomes
  assert.ok(getRunSpeedForTime(55, false, 0) > getRunSpeedForTime(10, false, 0));
  assert.ok(getRunSpeedForTime(28, true, 0) > getRunSpeedForTime(28, false, 0));
  assert.ok(getRunSpeedForTime(28, false, 0.5) < getRunSpeedForTime(28, false, 0));

  for (let i = 0; i < BIOME_COUNT; i++) {
    assert.equal(getBiomeStartTime(i), i * BIOME_DURATION_SEC);
    assert.equal(getBiomeStartSegment(i)*SEGMENT_LENGTH,chaseDistanceAt(i*12));
    assert.equal(getChaseSegment(getBiomeStartSegment(i)).biomeIndex,i);
  }
});

test("deterministic chase segment generator stays fair across all 5 biomes", () => {
  // Opening launch segments must always be clear
  assert.equal(getChaseSegment(0).obstacleKind, "none");
  assert.equal(getChaseSegment(1).obstacleKind, "none");

  let turnCount = 0;
  let gateCount = 0;
  for (let i = 0; i < CHASE_SEGMENTS; i++) {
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
  assert.ok(turnCount >= 4, "should include plenty of 90° junction turns");
  assert.ok(gateCount === CRYSTAL_GATE_COUNT && gateCount>0, "the HUD counts the available gates");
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
  assert.equal(formatChaseClock(OZ_CHASE_DURATION_SEC), "01:00");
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
  for(let i=0;i<CHASE_SEGMENTS+6;i++){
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
  for(let i=0;i<CHASE_SEGMENTS;i++){
    const seg=getChaseSegment(i);
    if(seg.isBiomeGate||i===0)assert.equal(seg.obstacleKind,"none");
    if(seg.powerup)available.add(seg.powerup.kind);
  }
  assert.deepEqual([...available].sort(),["boost","magnet","shield"]);
});

test("route position and checkpoint time agree through boosts, stumbles and pauses",()=>{
  for(const fps of [20,30,60,90,120]){
    let t=0, offset=0, distance=0;
    for(let i=1;i<=60*fps;i++){
      const advance=advanceChase(t,offset,1/fps,i%(fps*7)<fps*4,i%(fps*5)<fps ? 1:0);
      const speed=(advance.distance-distance)*fps;
      assert.ok(speed>3&&speed<30,"pace must stay forward with no jumps");
      t=advance.seconds;
      offset=advance.offset;
      distance=advance.distance;
      assert.equal(getChaseSegment(Math.floor(distance/SEGMENT_LENGTH)).biomeIndex,getBiomeForTime(t).index);
      if(i%(12*fps)===0) {
        assert.equal(t,i/fps);
        assert.equal(distance%SEGMENT_LENGTH,0);
        assert.equal(advanceChase(t,offset,0,false,0).distance,distance);
      }
    }
    assert.equal(t,60);
    assert.equal(distance,CHASE_SEGMENTS*SEGMENT_LENGTH);
  }
});

test("crossings have clear approaches, smooth scenery and a deployed glider over open air",()=>{
  for(let i=1;i<BIOME_COUNT;i++){
    const seg=getBiomeStartSegment(i),d=seg*SEGMENT_LENGTH;
    for(const j of [seg-1,seg]){
      assert.equal(getChaseSegment(j).obstacleKind,"none");
      assert.equal(getChaseSegment(j).turnDir,null);
    }
    const weight=(m:number)=>{const b=sceneryAt(m);return b.from+(b.next-b.from)*b.mix;};
    assert.equal(weight(d-26),i-1);
    assert.equal(weight(d),i-.5);
    assert.equal(weight(d+26),i);
    for(let x=d-30;x<=d+30;x++)assert.ok(Math.abs(weight(x)-weight(x-.1))<.004);
  }
  for(let t=36;t<=48;t+=.125)assert.equal(gliderAt(chaseDistanceAt(t)),1);
  assert.equal(gliderAt(chaseDistanceAt(35)),0);
  assert.equal(gliderAt(chaseDistanceAt(49)),0);
});

test("each required action has a collision and a clean way through",()=>{
  for(let i=0;i<CHASE_SEGMENTS;i++){
    const seg=getChaseSegment(i);
    if(seg.powerup?.kind==="shield")assert.notEqual(seg.powerup.lane,0);
    if(seg.obstacleKind==="none") continue;
    const latch=seg.length*.56;
    const hit=checkChaseSegmentObstacle(seg,latch,0,0,false,false,false);
    assert.ok(hit.hit==="major" || hit.hit==="stumble");
    const clear=checkChaseSegmentObstacle(seg,latch,seg.shardLane,seg.shardArc==="jump"?1.5:0,
      seg.shardArc==="slide",seg.obstacleKind==="crystal_gate",false);
    assert.ok(clear.hit==="none"||clear.hit==="smash_gate");
  }
});

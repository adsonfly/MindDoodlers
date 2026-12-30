import test from "node:test";
import assert from "node:assert/strict";
import type { InputState } from "../types";
import { Flight, rings, readSky, key, takeoff, height, first, type Stage } from "./skyLogic";
import { setPersistedCurrentLevel,loadPlayerProgress } from "../progressStorage";

function memory(){
  const map=new Map<string,string>();
  return {getItem:(k:string)=>map.get(k)??null,setItem:(k:string,s:string)=>{map.set(k,s);}};
}
const idle:InputState={moveX:0,moveY:0,camDeltaPitch:0,camDeltaYaw:0,sprint:false,jumpPressed:false,interactPressed:false};
function setup(stage:Stage){
  const r=new Flight(true);r.state.stage=stage;r.restore();return r;
}
for(const rate of [30,60,120]){
  test("Fly through both routes, reverse twice, use Gust and inspect the cable at "+rate+" Hz",()=>{
    const store=memory(),r=new Flight(false,()=>{},store);
    const movies=new Set<string>(),steps=new Set<string>();
    for(let i=0;i<rate*130 && r.stage!=="complete";i++){
      steps.add(r.stage);
      if(r.movie)movies.add(r.movie);
      const input={...idle};
      if(!r.movie){
        if(r.flying){
          const next=rings.find(([s])=>s>r.s && s<r.destination);
          if(next && next[0]-r.s<21){
            const turn=(v:number)=>Math.max(-1,Math.min(1,v*1.1));
            input.moveX=turn(next[1]-r.p.pos.x);input.moveY=turn(next[2]-r.p.pos.y);
          }
          input.jumpPressed=r.attack>0 && r.attack<.52 && r.gust===0;
        }else if(r.action)input.interactPressed=true;
        else input.moveY=1;
      }
      r.advance(1/rate,input);
    }
    assert.deepEqual([...movies],["departure","ambush","reckoning"]);
    assert.deepEqual([...steps],["soar","bloom","vault","launch","hunted","wire"]);
    assert.equal(r.stage,"complete");assert.equal(r.state.falls,0);
    assert.equal(r.count,rings.length);
    assert.equal(readSky(store)?.stage,"complete");
    const replay=new Flight(false,()=>{},store);assert.equal(replay.movie,"departure");
    assert.equal(replay.count,0);
  });
}
test("Flight remembers every ring only once, clamps drift and auto-lands from the edge",()=>{
  const r=setup("soar");
  for(let k=0;k<2;k++){
    r.restore();
    while(r.s<24)r.advance(1/60,idle);
    assert.equal(r.count,1);
  }
  for(let k=0;k<1700&&r.flying;k++)r.advance(1/60,{...idle,moveX:-1,moveY:1});
  assert.equal(r.stage,"bloom");assert.deepEqual(r.p.pos.toArray(),[0,0,-first]);
});
test("The Raven tracks once, hits an idle kite, gives a checkpoint after three losses",()=>{
  const r=setup("hunted");
  for(let k=0;k<1800 && !r.state.falls;k++)r.advance(1/60,idle);
  assert.equal(r.state.falls,1);assert.equal(r.hearts,3);assert.equal(r.s,takeoff);
  assert.equal(r.attack,0);assert.equal(r.gust,0);
});
test("A late dodge avoids the marked location. Gust expires and cannot be held to auto-fire",()=>{
  const r=setup("hunted");
  while(!r.attack)r.advance(1/60,idle);
  assert.ok(r.danger);
  while(r.attack)r.advance(1/60,{...idle,moveX:-1});
  assert.equal(r.hearts,3);
  const held={...idle,jumpPressed:true};
  r.advance(1/60,held);assert.ok(r.shield);
  const frozen=JSON.stringify(r);r.advance(0,held);assert.equal(JSON.stringify(r),frozen);
  for(let k=0;k<200;k++)r.advance(1/60,held);
  assert.equal(r.gust,0);
});
test("Collisions cost a heart unless the kite is shielded",()=>{
  for(const shield of [true,false]){
    const r=setup("soar");r.p.pos.set(1,4,-63.95);
    r.advance(1/30,{...idle,jumpPressed:shield});
    assert.equal(r.hearts,shield?3:2);
  }
});
test("Optional island can be reached and left via the walkway. Saving preserves the star",()=>{
  const store=memory(),r=new Flight(true,()=>{},store);
  r.state.stage="bloom";r.restore();
  for(const x of [-12,0]){
    for(let k=0;k<170 && Math.abs(x-r.p.pos.x)>.15;k++)
      r.advance(1/60,{...idle,moveX:Math.sign(x-r.p.pos.x)});
    assert.ok(Math.abs(x-r.p.pos.x)<.2);
  }
  assert.ok(r.state.secret);assert.equal(r.state.falls,0);
  const reloaded=new Flight(false,()=>{},store);assert.equal(reloaded.state.secret,true);
  assert.equal(reloaded.stage,"bloom");
});
test("Falling from the ceiling or a collapsing slat restores a stable, playable checkpoint",()=>{
  for(const stage of ["vault","launch"] as const){
    const r=setup(stage);
    if(stage==="launch"){
      while(r.s<245)r.advance(1/60,{...idle,moveY:1});
      assert.equal(r.slats[0].active,false);
    }
    for(let i=0;i<180&&!r.fade;i++)r.advance(1/60,{...idle,moveX:1});
    assert.equal(r.state.falls,1);assert.ok(r.slats.every(b=>b.active));
    assert.equal(r.p.pos.y,stage==="vault"?height:0);assert.ok(r.p.grounded);
  }
});
test("Skipping all films, broken storage, and a Level 5 replay leave the highest map pin available",()=>{
  const store=memory();store.setItem(key,"{bad");assert.equal(readSky(store),null);
  const r=new Flight(false,()=>{},store);
  r.finishFilm();assert.equal(r.stage,"soar");
  r.startFilm("ambush");r.finishFilm();assert.equal(r.stage,"hunted");
  const later=new Flight(false,()=>{},store);assert.equal(later.s,takeoff);
  later.startFilm("reckoning");later.finishFilm();assert.equal(readSky(store)?.stage,"complete");
  setPersistedCurrentLevel(6,{},store);setPersistedCurrentLevel(5,{},store);
  assert.equal(loadPlayerProgress(store).currentLevel,6);
})

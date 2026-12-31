import test from "node:test";
import assert from "node:assert/strict";
import type { InputState } from "../types";
import { canBlock, inStrike, lives, armour, segment } from "./duel";
import { Flight, rings, readSky, key, takeoff, interception, mill, height, first, type Stage } from "./skyLogic";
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
  test("Fly, reverse twice, win every battle phase and talk to Raven at "+rate+" Hz",()=>{
    const store=memory(),r=new Flight(false,()=>{},store);
    const movies=new Set<string>(),steps=new Set<string>();
    const phases=new Set<number>();let flightTime=0,fightTime=0;
    for(let i=0;i<rate*175 && r.stage!=="complete";i++){
      steps.add(r.stage);
      if(r.movie)movies.add(r.movie);
      const input={...idle};
      if(!r.movie){
        if(r.battling){
          fightTime+=1/rate;const d=r.duel;phases.add(d.phase);
          input.attackHeld=true;
          input.interactPressed=d.charge===100 && !d.breakTime && i%3===0;
          if(d.threat&&d.remaining<.46 && d.threat!=="nova"){
            if(canBlock(d.threat)&&!d.wardWait)input.gravityPulsePressed=true;
            else if(!d.guard||!canBlock(d.threat))input.dodgePressed=true;
          }
          // Steer out of locked attacks when a roll or shield is on cooldown.
          if(d.threat==="rocks" || (d.threat==="fork" && d.wardWait))input.moveY=d.target.y<5?1:-1;
          if(d.threat==="cyclone" || (d.threat==="dive" && d.rollCooldown))input.moveX=d.target.x<0?1:-1;
        }else if(r.flying){
          flightTime+=1/rate;
          const next=rings.find(([s])=>s>r.s && s<r.destination);
          if(next && next[0]-r.s<21){
            const turn=(v:number)=>Math.max(-1,Math.min(1,v*1.1));
            input.moveX=turn(next[1]-r.p.pos.x);input.moveY=turn(next[2]-r.p.pos.y);
          }

        }else if(r.action)input.interactPressed=true;
        else input.moveY=1;
      }
      r.advance(1/rate,input);
    }
    assert.deepEqual([...movies],["departure","ambush","clash","reckoning"]);
    assert.deepEqual([...steps],["soar","bloom","vault","launch","hunted","wire"]);
    assert.equal(r.stage,"complete");assert.equal(r.state.falls,0);
    assert.equal(r.count,rings.length);
    assert.deepEqual([...phases],[0,1,2]);
    assert.ok(flightTime>=17 && flightTime<23,"flight "+flightTime);
    assert.ok(fightTime>=58 && fightTime<90,"fight "+fightTime);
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
test("Doodle takes off for the mill before Raven arrives and keeps moving through the transition",()=>{
  const r=setup("launch");
  r.p.pos.z=-takeoff;
  r.advance(1/60,{...idle,interactPressed:true});
  assert.equal(r.movie,"ambush");assert.equal(r.destination,mill);
  for(let i=0;i<490;i++){
    const last=r.s;
    r.advance(1/60,idle);
    assert.ok(r.s>last && r.s-last<.2,"unbroken forward flight");
    if(i===175){
      assert.ok(!r.p.grounded && r.p.pos.y>=5 && r.s>takeoff+10);
      assert.equal(r.battling,false);
    }
  }
  assert.ok(r.battling && r.s>interception && r.p.vel.z<0);
  assert.equal(r.duel.hp,armour);
});
test("Firing, steering and rolling do not set forward speed, and pausing freezes flight",()=>{
  const quiet=setup("hunted"),active=setup("hunted");
  for(let i=0;i<150;i++){
    quiet.advance(1/60,idle);
    active.advance(1/60,{...idle,attackHeld:true,moveX:1,dodgePressed:i===60});
  }
  assert.ok(active.duel.hp<armour && active.p.pos.x>0);
  assert.equal(quiet.duel.hp,armour);assert.equal(quiet.s,active.s);
  assert.ok(quiet.s>interception+6);
  const last=quiet.s;quiet.advance(0,idle);assert.equal(quiet.s,last);
});
test("A long defensive flight keeps approaching the mill without bypassing Raven",()=>{
  const r=setup("hunted");
  for(let i=0;i<120*30;i++){
    const before=r.s;
    r.advance(1/30,{...idle,dodgePressed:!!r.duel.threat && r.duel.remaining<.3});
    assert.ok(r.s>before && r.s<mill-20);
  }
  assert.ok(r.battling && r.s>mill-45);
  assert.equal(r.duel.hp,armour);assert.equal(r.hearts,lives);
});
test("A defeated pilot stays frozen at zero until a rewarded continue",()=>{
  const r=setup("hunted");
  for(let k=0;k<1800 && !r.state.falls;k++)r.advance(1/60,idle);
  assert.equal(r.state.falls,1);assert.equal(r.hearts,0);
  const before=JSON.stringify(r);
  for(let k=0;k<120;k++)r.advance(1/60,{...idle,attackHeld:true});
  assert.equal(JSON.stringify(r),before);
  const t=r.duel.time;
  r.revive();
  assert.equal(r.hearts,3);assert.equal(r.duel.hearts,3);
  assert.equal(r.duel.time,t);assert.ok(r.shield);
});
test("A shield absorbs bolts, roll evades dives and the same locked attack cannot hit twice",()=>{
  for(const [kind,defense,loss] of [
    ["bolt","shield",0],["fork","shield",0],["cyclone","shield",1],["rocks","roll",0],
    ["dive","shield",1],["dive","roll",0],["nova","roll",1],
  ] as const){
    const r=setup("hunted"),d=r.duel;
    d.threat=kind;d.target.copy(r.p.pos);d.delay=d.remaining=.08;
    r.advance(1/60,{...idle,dodgePressed:defense==="roll",gravityPulsePressed:defense==="shield"});
    const frozen=JSON.stringify(r);r.advance(0,idle);assert.equal(JSON.stringify(r),frozen);
    for(let i=0;i<24;i++)r.advance(1/60,idle);
    assert.equal(d.hearts,lives-loss,kind);
    if(kind==="bolt")assert.equal(d.charge,24);
  }
});
test("Locked aim can be outflown and does not snap back",()=>{
  const r=setup("hunted"),d=r.duel;
  for(let i=0;i<200&&!d.threat;i++)r.advance(1/60,idle);
  assert.equal(d.threat,"bolt");assert.ok(r.danger);
  while(d.threat)r.advance(1/60,{...idle,moveX:1});
  assert.equal(r.hearts,lives);assert.equal(d.target.x,0);
  assert.ok(inStrike("fork",4.65,0));assert.ok(!inStrike("fork",0,3));
  assert.ok(!inStrike("rocks",0,2));assert.ok(!inStrike("cyclone",3,0));
});
test("A tap fires a short burst, requires travel and stops firing on release",()=>{
  const r=setup("hunted");
  r.advance(1/60,{...idle,attackPressed:true});
  assert.equal(r.duel.hp,armour);assert.equal(r.duel.shots.length,1);
  for(let i=0;i<133;i++)r.advance(1/60,idle);
  assert.equal(r.duel.hp,armour-9);assert.equal(r.duel.shots.length,0);
});
test("Phase checkpoints survive a reload, a loss and a manual retry with no active hazards",()=>{
  const store=memory(),r=new Flight(true,()=>{},store);
  r.finishFilm();r.p.pos.set(1,4,-63.95);r.advance(1/30,idle);
  assert.equal(r.hearts,2);
  r.startFilm("ambush");r.finishFilm();r.duel.hp=armour-segment+2;
  assert.equal(r.duel.hearts,2);
  for(let i=0;i<30 && r.duel.phase===0;i++)r.advance(1/60,{...idle,attackHeld:true});
  const checkpoint=r.s;
  assert.ok(checkpoint>interception);
  const next=new Flight(false,()=>{},store);assert.equal(next.duel.phase,1);
  assert.equal(next.s,checkpoint);
  assert.equal(next.duel.hp,armour-segment);assert.equal(next.hearts,2);
  next.duel.hearts=1;next.duel.threat="bolt";next.duel.remaining=.001;next.duel.target.copy(next.p.pos);
  next.advance(1/30,idle);assert.equal(next.state.falls,1);assert.equal(next.duel.phase,1);
  next.restore();assert.equal(next.duel.shots.length,0);assert.equal(next.duel.threat,null);
  assert.equal(next.s,checkpoint);
  assert.equal(next.hearts,0);assert.equal(next.duel.hearts,0);
  const resumed=new Flight(false,()=>{},store);
  assert.equal(resumed.hearts,0);
  resumed.revive();resumed.revive();
  assert.equal(loadPlayerProgress(store).totalAdsClaimed,1);
  assert.equal(new Flight(false,()=>{},store).hearts,3);
});
test("Only an Ultimate counters the final beam. Skipping the clash reaches the grounded Raven",()=>{
  const r=setup("hunted"),d=r.duel;
  d.phase=2;d.hp=3;
  for(let i=0;i<30;i++)r.advance(1/60,{...idle,attackHeld:true});
  assert.ok(d.counter);assert.equal(d.charge,100);
  for(let i=0;i<270;i++)r.advance(1/60,{...idle,attackHeld:true,gravityPulsePressed:true});
  assert.equal(r.movie,null);assert.equal(d.hp,1);assert.equal(r.hearts,lives-1);
  r.advance(1/60,{...idle,interactPressed:true});assert.equal(r.movie,"clash");
  r.finishFilm();assert.equal(r.stage,"wire");assert.ok(r.p.grounded);
});
test("A pre-battle windmill checkpoint is upgraded without dropping earlier rewards",()=>{
  const store=memory();
  store.setItem(key,JSON.stringify({stage:"wire",secret:true,jewels:0x1ffff}));
  const r=new Flight(false,()=>{},store);
  assert.equal(r.stage,"hunted");assert.equal(r.duel.phase,0);
  assert.equal(r.state.secret,true);assert.equal(r.count,rings.length);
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
    r.restore();assert.equal(r.hearts,2);
    assert.equal(r.p.pos.y,stage==="vault"?height:0);assert.ok(r.p.grounded);
  }
});
test("Skipping all films, broken storage, and a Level 5 replay leave the highest map pin available",()=>{
  const store=memory();store.setItem(key,"{bad");assert.equal(readSky(store),null);
  const r=new Flight(false,()=>{},store);
  r.finishFilm();assert.equal(r.stage,"soar");
  r.startFilm("ambush");r.finishFilm();assert.equal(r.stage,"hunted");
  const later=new Flight(false,()=>{},store);assert.equal(later.s,interception);
  later.startFilm("reckoning");later.finishFilm();assert.equal(readSky(store)?.stage,"complete");
  setPersistedCurrentLevel(6,{},store);setPersistedCurrentLevel(5,{},store);
  assert.equal(loadPlayerProgress(store).currentLevel,6);
})

import test from "node:test";
import assert from "node:assert/strict";
import type { InputState } from "../types";
import { GateRun } from "./gateRun";
import { fresh, HEIGHT, readGate, writeGate, type Goal } from "./gateLogic";

const idle: InputState={moveX:0,moveY:0,camDeltaPitch:0,camDeltaYaw:0,sprint:false,jumpPressed:false,interactPressed:false};
function memory(){
  const data=new Map<string,string>();
  return {getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value);}};
}

for (const fps of [30,60,120]) test(`Full crossing at ${fps} fps using only player controls`,()=>{
  const storage=memory(),r=new GateRun(false,undefined,storage);
  const tick=(input:Partial<InputState>={})=>r.advance(1/fps,{...idle,...input});
  const wait=(n:number)=>{for(let t=0;t<Math.ceil(n*fps);t++)tick();};
  const use=(target:Goal)=>{
    assert.equal(r.action,target,`Expected ${target} at ${r.p.pos.toArray()} in ${r.stage}`);
    tick({interactPressed:true});wait(1);
  };
  const walk=(x:number,z:number,jump=false)=>{
    const p=r.p.pos;
    for(let i=0;i<6*fps;i++){
      const dx=x-p.x,dz=p.z-z,d=Math.hypot(dx,dz);
      if(d<.36){wait(.28);return;}
      const leap=jump && p.z< -19.16;
      if(leap)jump=false;
      tick({moveX:dx/d,moveY:dz/d,jumpPressed:leap});
    }
    assert.fail(`Stuck at ${p.toArray()} in ${r.stage} walking to ${x},${z}`);
  };
  assert.equal(r.movie,"opening");
  wait(16.2);walk(-2,12);use("mirror");
  walk(0,6.6);use("blue");assert.equal(r.p.gravDir,1);
  walk(0,-12);walk(-1,-12.6);use("prism");
  assert.equal(new GateRun(false,undefined,storage).state.turns,1);
  use("prism");walk(2.15,-15.3);walk(2.15,-27,true);
  walk(0,-32);use("gold");assert.equal(r.p.gravDir,-1);
  if(fps===60){walk(7.1,-35);use("clue");}
  walk(-5.35,-37.26);use("ladder");assert.equal(r.movie,"rescue");
  wait(7);assert.equal(new GateRun(false,undefined,storage).stage,"winch");
  // The camera returns to the winch after the rescue. Walk around its base.
  walk(-3.7,-37.5);walk(-3.7,-40.5);
  const east=fps===30;
  walk(east?6:-6,-44);use(east?"east":"west");
  assert.equal(new GateRun(false,undefined,storage).state.rails,east?2:1);
  walk(east?-6:6,-44);use(east?"west":"east");assert.equal(r.movie,"release");
  wait(5);walk(0,-47.92);use("ride");assert.equal(r.movie,"ride");
  wait(15);
  assert.equal(readGate(storage)?.stage,"complete");
  assert.equal(r.state.falls,0);
  assert.equal(r.state.clue,fps===60);
  assert.equal(new GateRun(false,undefined,storage).movie,"opening");
});
test("Falling off a shadow restores inverted gravity and the active path",()=>{
  const storage=memory();
  writeGate({...fresh(),stage:"bend",turns:2},storage);
  const r=new GateRun(false,undefined,storage);
  for(let n=0;n<150&&!r.state.falls;n++)r.advance(1/60,{...idle,moveX:1});
  assert.equal(r.state.falls,1);
  assert.equal(r.p.pos.y,HEIGHT);
  assert.equal(r.p.gravDir,1);
  assert.equal(r.stage,"bend");
  assert.ok(r.bridges.flat().every(c=>c.active));
  assert.equal(readGate(storage)?.falls,1);
});
test("An unfinished turn is safe on reload and holding use cannot turn twice",()=>{
  const storage=memory();
  writeGate({...fresh(),stage:"refuge"},storage);
  const r=new GateRun(false,undefined,storage);
  r.p.pos.x=-1.2;
  for(let i=0;i<90;i++)r.advance(1/60,{...idle,interactPressed:true});
  assert.equal(r.state.turns,1);
  assert.ok(r.bridges[1].every(c=>!c.active));
  r.advance(1/60,idle);
  r.advance(1/60,{...idle,interactPressed:true});
  assert.ok(r.bridges[1].every(c=>!c.active));
  const again=new GateRun(false,undefined,storage);
  assert.equal(again.stage,"bend");
  assert.ok(again.bridges[1].every(c=>c.active));
});
test("Sprint alone cannot clear the break in the second span",()=>{
  for(const fps of [30,60,120]){
    const storage=memory();
    writeGate({...fresh(),stage:"bend",turns:2},storage);
    const r=new GateRun(false,undefined,storage);
    r.p.pos.x=2.15;
    for(let n=0;n<fps*3&&!r.state.falls;n++)r.advance(1/fps,{...idle,moveY:1});
    assert.equal(r.state.falls,1,`Running across without a jump at ${fps} fps`);
    assert.equal(r.stage,"bend");
  }
});
test("Skipping the rescue and restoring a half-finished lift never strands the child",()=>{
  const storage=memory();
  writeGate({...fresh(),stage:"ladder",clue:true},storage);
  const r=new GateRun(false,undefined,storage);
  r.p.pos.set(-5,0,-37.4);
  r.advance(1/60,{...idle,interactPressed:true});
  assert.equal(r.movie,"rescue");
  r.finishFilm();
  r.advance(1/60,idle);
  r.p.pos.set(6.5,0,-44);
  r.advance(1/60,{...idle,interactPressed:true});
  const next=new GateRun(false,undefined,storage);
  assert.equal(next.stage,"winch");
  assert.equal(next.state.clue,true);
  assert.equal(next.state.rails,2);
  next.p.pos.set(-6.5,0,-44);
  next.advance(1/60,{...idle,interactPressed:true});
  assert.equal(next.movie,"release");
  next.finishFilm();
  assert.equal(new GateRun(false,undefined,storage).stage,"lift");
});
test("Three falls stop the gate run and preserve its checkpoint through a reload",()=>{
  const store=memory();
  writeGate({...fresh(),stage:"cross"},store);
  const r=new GateRun(false,undefined,store);
  for(const left of [2,1,0]){
    r.p.pos.y=HEIGHT+4;
    r.advance(1/60,idle);
    r.restore();
    assert.equal(r.hearts,left);
  }
  const paused=new GateRun(false,undefined,store);
  assert.equal(paused.hearts,0);
  const frozen=JSON.stringify(paused);
  paused.advance(1/30,{...idle,moveY:1});
  assert.equal(JSON.stringify(paused),frozen);
  paused.revive();
  assert.equal(paused.hearts,3);
  assert.equal(paused.stage,"cross");
});

test("Malformed saves, restart, skip, and pause",()=>{
  const storage=memory();
  storage.setItem("","{");
  assert.equal(readGate(storage),null);
  writeGate({...fresh(),stage:"winch",rails:3,falls:-9},storage);
  assert.equal(readGate(storage)?.rails,0);
  assert.equal(readGate(storage)?.falls,0);
  const r=new GateRun(true,undefined,storage);
  r.advance(0,idle);
  assert.equal(r.filmTime,0);
  r.finishFilm();
  assert.equal(r.movie,null);
  assert.equal(readGate(storage)?.stage,"lookout");
  assert.ok(r.bridges.flat().every(c=>!c.active));
});

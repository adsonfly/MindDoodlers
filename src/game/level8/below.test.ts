import test from "node:test";
import assert from "node:assert/strict";
import {PerspectiveCamera} from "three";
import {directSun} from "./cinema";
import {vaultView} from "../level7/cinema";
import {SunRun,readSun,saveKey} from "./run";
import {completeChapter,loadPlayerProgress,restartSameLevelWithoutAd} from "../progressStorage";
import type {InputState} from "../types";
const still:InputState={moveX:0,moveY:0,sprint:false,jumpPressed:false,interactPressed:false,camDeltaPitch:0,camDeltaYaw:0};
function memory(){
  const m=new Map<string,string>();
  return {getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v);}};
}
test("The last frame of the Wind Core vault opens the Sun Kingdom",()=>{
  const store=memory();
  assert.equal(completeChapter(7,store).currentLevel,8);
  store.setItem("minddoodlers_below_1",'{"stage":"eclipse","seen":true}');
  const r=new SunRun(false,undefined,store),cam=new PerspectiveCamera(50,1.78,.2,400);
  const frame=directSun(r,cam);
  assert.deepEqual(cam.position.toArray(),vaultView(27));assert.equal(cam.fov,44);
  assert.equal(frame.entry,true);assert.equal(frame.fade,0);assert.equal(frame.actors,false);
  assert.equal(r.movie,"awakening");assert.equal(loadPlayerProgress(store).level8Completed,false);
  assert.equal(completeChapter(8,store).currentLevel,8);
  assert.ok(completeChapter(6,store).level8Completed);
});

for(const fps of [30,60])test("Playable street route, seals, waves, Pharaoh and throne at "+fps+" fps",()=>{
  const store=memory(),r=new SunRun(false,undefined,store);
  const films=new Set<string>(),foes=new Set<string>(),cam=new PerspectiveCamera(50,16/9,.2,400);
  const where=()=>[r.stage,r.state.wave,r.p.pos.toArray().map(v=>v.toFixed(1)),r.hint,r.hearts,r.state.guard].join(" · ");
  const frame=(i:Partial<InputState>={})=>{
    if(r.movie){
      films.add(r.movie);const q=directSun(r,cam);
      if(r.movie==="reflection"&&r.f>32)assert.ok(q.title>.95);
      assert.ok(cam.matrixWorld.elements.every(Number.isFinite));
    }
    r.advance(1/fps,{...still,...i});
    assert.ok(r.hearts>0,where());
  };
  function film(){let n=0;while(r.movie&&n++<fps*40)frame();assert.ok(!r.movie,where());}
  const go=(x:number,z:number,jump=false)=>{
    for(let j=0;j<fps*13;j++){
      const dx=x-r.x,dz=z-r.z,d=Math.hypot(dx,dz);
      if(d<.26){for(let k=0;k<fps*.65;k++)frame();return;}
      frame({moveX:dx/d,moveY:-dz/d,jumpPressed:jump});
    }
    assert.fail("Blocked reaching "+[x,z]+" from "+where());
  };
  function use(n=1){
    for(let j=0;j<n;j++){assert.ok(r.action,where());frame({interactPressed:true});}
  }
  film();go(0,36);go(-14,36);use(2);
  go(26,37.48);go(26,25,true);use(3);
  go(26,18);go(26,4);go(21,3);go(-28,3.5);use();
  film();go(-28,-9);use();go(-28,-2);go(-35,-2);use();assert.equal(r.state.script,1);
  go(-28,-2);use();go(-35,-2);use();go(-21,-2);use();
  go(22,-2);go(22,-5);use(2);go(27,-5);use(3);go(32,-5);use();film();
  go(22,-3);go(0,-3);go(0,-19);use();film();
  let ultimates=0;
  for(let j=0;j<fps*460&&(r.stage!=="complete"||r.movie);j++){
    if(r.movie){film();continue;}
    const b=r.fight;
    const targets=b.alive.sort((m,n)=>Math.hypot(m.x-r.x,m.z-r.z)-Math.hypot(n.x-r.x,n.z-r.z));
    targets.forEach(m=>foes.add(m.kind));
    const a=targets[0],dx=a?a.x-r.x:0,dz=a?a.z-r.z:0,d=Math.hypot(dx,dz);
    const close=d<(a?.size??1)*.68+2;
    const roll=targets.some(m=>m.wind>0&&m.wind<.16&&Math.hypot(m.x-r.x,m.z-r.z)<5);
    const command=b.ready&&!b.thunder;
    if(command)ultimates++;
    frame({moveX:close?0:dx/d,moveY:close?0:-dz/d,attackPressed:close&&b.attack===0,
      dodgePressed:roll&&!b.rollWait,interactPressed:command,gravityPulsePressed:!b.call&&!!a&&!a.rise});
  }
  assert.equal(r.stage,"complete",where());assert.equal(r.movie,null);
  assert.equal(films.size,8);assert.equal(foes.size,7);assert.ok(ultimates>0);
  assert.ok(r.state.kills>=39);assert.equal(readSun(store)?.stage,"complete");
});

function checkpoint(stage:"army"|"crown"|"storm"){
  const store=memory(),first=new SunRun(true,undefined,store);
  store.setItem(saveKey,JSON.stringify({...first.state,stage,seen:true}));
  return {store,r:new SunRun(false,undefined,store)};
}
test("No new hearts from a checkpoint, closing, or replaying a cinematic",()=>{
  const {store,r}=checkpoint("army");
  for(let j=0;j<60*135&&r.hearts;j++)r.advance(1/60,still);
  assert.equal(r.hearts,0);
  const resumed=new SunRun(false,undefined,store);
  resumed.restore();resumed.finishFilm();resumed.advance(1,still);
  assert.equal(resumed.hearts,0);assert.equal(resumed.state.falls,3);
  resumed.revive();resumed.revive();
  assert.equal(loadPlayerProgress(store).totalAdsClaimed,1);assert.equal(resumed.hearts,3);
  assert.equal(resumed.state.guard,4);
  restartSameLevelWithoutAd(8,store);
  assert.equal(new SunRun(true,undefined,store).stage,"mirrors");
});
test("The final jewel survives a charged attack until Thunder Eclipse",()=>{
  const {r}=checkpoint("crown"),b=r.fight,m=b.king!;
  m.life=1;m.z=r.z-3;b.open=3;
  r.advance(1/60,{...still,attackPressed:true});
  assert.equal(m.life,1);assert.equal(b.power,100);
  r.advance(1/60,{...still,interactPressed:true});assert.ok(b.thunder);
  for(let i=0;i<240;i++)r.advance(1/60,still);
  assert.equal(r.movie,"reflection");
});
test("Raven intercepts an arrow and the player can counter the next strike",()=>{
  const {r}=checkpoint("storm"),b=r.fight,m=b.king!;
  b.shots.push({x:r.x,z:r.z-2,vx:0,vz:10,rock:false,life:2});
  r.advance(1/60,still);assert.ok(b.guard);assert.equal(b.shots.length,0);
  b.guard=0;m.wind=.01;m.attack="slash";m.aimX=r.x;m.aimZ=r.z;m.z=r.z-3;
  r.advance(1/60,{...still,dodgePressed:true});
  assert.ok(b.counter);assert.equal(r.state.guard,4);
});
test("Malformed Sun Kingdom checkpoints cannot point to nonexistent waves",()=>{
  const store=memory(),r=new SunRun(true,undefined,store);
  for(const bad of [{wave:4},{angles:[0]},{guard:-1},{script:10},{stage:"fall"}]){
    store.setItem(saveKey,JSON.stringify({...r.state,...bad}));assert.equal(readSun(store),null);
  }
});

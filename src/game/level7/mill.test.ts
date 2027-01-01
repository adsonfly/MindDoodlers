import test from "node:test";
import assert from "node:assert/strict";
import { completeChapter, loadPlayerProgress, restartSameLevelWithoutAd } from "../progressStorage";
import { MillRun, readMill, saveKey } from "./mill";
import { beamX, bladeS, brakes, exits, films, pendulums, pressHeight, presses, pressPhase, saws, swing } from "./route";
import { Guardian } from "./guardian";
import type { InputState } from "../types";

const rest:InputState={moveX:0,moveY:0,jumpPressed:false,sprint:false,interactPressed:false,camDeltaPitch:0,camDeltaYaw:0};
function memory(){
  const save=new Map<string,string>();
  return {getItem:(k:string)=>save.get(k)??null,setItem:(k:string,v:string)=>{save.set(k,v);}};
}
test("Completing the mill earns its own seal, and only the sixth ending advances to the new map pin",()=>{
  const store=memory();
  assert.equal(completeChapter(5,store).currentLevel,6);
  assert.equal(completeChapter(6,store).currentLevel,7);
  assert.equal(loadPlayerProgress(store).level7Completed,false);
  assert.equal(completeChapter(7,store).level7Completed,true);
  assert.equal(completeChapter(3,store).currentLevel,7);
});
test("Bridge deaths stay spent across relaunch, ad revive and a full restart are separate paths",()=>{
  const store=memory();
  let r=new MillRun(false,undefined,store);
  r.finishFilm();
  const input={...rest,moveY:1};
  for(let i=0;i<420&&!r.safe;i++)r.advance(1/60,{...input,gravityPulsePressed:!!r.warning&&!r.shield});
  r.advance(1/60,{...rest,gravityPulsePressed:true});
  for(let i=0;i<90;i++)r.advance(1/60,rest);
  assert.equal(r.step,1);
  for(let life=2;life>=0;life--){
    for(let i=0;i<150&&r.hearts>life;i++)r.advance(1/60,{...rest,moveX:1});
    r=new MillRun(false,undefined,store);
    assert.equal(r.hearts,life);assert.equal(r.step,1);
  }
  r.advance(.04,input);assert.equal(r.s,32);
  r.revive();r.revive();assert.equal(r.hearts,3);assert.equal(r.s,32);
  assert.equal(loadPlayerProgress(store).totalAdsClaimed,1);
  for(let i=0;i<420&&r.hearts;i++)r.advance(1/60,{...rest,moveX:1});
  assert.equal(r.hearts,0);
  restartSameLevelWithoutAd(7,store);
  r=new MillRun(true,undefined,store);assert.equal(r.hearts,3);assert.equal(r.movie,"landing");assert.equal(r.step,0);
});
test("Corrupt saves fall back safely and paused scenes keep their camera time",()=>{
  const store=memory();
  store.setItem(saveKey,'{"stage":"gravity","step":99,"turns":[]}');
  assert.equal(readMill(store),null);
  const r=new MillRun(false,undefined,store);
  r.advance(0,rest);assert.equal(r.filmTime,0);assert.equal(r.movie,"landing");
});
test("Guardian attack footprints and shield use the same telegraphs",()=>{
  const b=new Guardian(),p=new MillRun(false,undefined,memory()).p;
  b.x=2;b.s=3;
  assert.ok(b.danger(2,3,0));assert.ok(!b.danger(-1,3,0));
  b.strike="fork";assert.ok(b.danger(-3,4,0));assert.ok(!b.danger(0,1,0));
  b.strike="wave";assert.ok(b.danger(0,0,0));assert.ok(!b.danger(0,0,1));
  b.warning=.01;assert.ok(b.advance(.02,rest,p,()=>{}));
  b.warning=.01;assert.ok(!b.advance(.02,{...rest,dodgePressed:true},p,()=>{}));
});

// Input-only playthrough. Move, wait for clear lanes, time jumps and cast.
// No checkpoint writes, teleporting, invulnerability or film skipping.
for(const fps of [30,60])test("From the Level 6 landing to the vault at "+fps+" fps",()=>{
  const store=memory(),r=new MillRun(false,undefined,store),dt=1/fps;
  const seen=new Set<string>();
  function frame(i:Partial<InputState>={}){
    const before=[r.stage,r.step,r.s.toFixed(2),r.p.pos.x.toFixed(2),r.roomTime.toFixed(2)].join(" ");
    if(r.movie)seen.add(r.movie);
    r.advance(dt,{...rest,...i});
    assert.equal(r.hearts,3,"unexpected hit at "+before);
    assert.ok(r.time<320,"stuck at "+before);
  }
  function film(){while(r.movie)frame();}
  function move(x:number,s:number){
    while(Math.abs(r.p.pos.x-x)>.23||Math.abs(r.s-s)>.23){
      const dx=x-r.p.pos.x,dz=s-r.s;
      frame({moveX:Math.abs(dx)>.23?Math.sign(dx):0,moveY:Math.abs(dz)>.23?Math.sign(dz):0});
    }
    for(let k=0;k<fps*.23;k++)frame();
  }
  function use(){assert.ok(r.action,r.hint);frame({interactPressed:true});}
  film();
  while(r.step<3)frame({moveY:1,gravityPulsePressed:r.safe||!!r.warning&&!r.shield});
  move(0,99);use();film();
  for(const stop of [...brakes.map(b=>b[1]),exits.works]){
    const targets=[
      ...presses.map((s,k)=>({s,clear:(t:number)=>pressHeight(pressPhase(t,k))>.8})),
      ...pendulums.map((s,k)=>({s,clear:(t:number)=>Math.abs(7*Math.sin(swing(t,k)))>1.4})),
    ].filter(v=>v.s>r.s&&v.s<stop).sort((a,b)=>a.s-b.s);
    while(r.s<stop-.15){
      const next=targets[0];
      if(next&&next.s-r.s<1.76){
        while(![.05,.15,.25,.35,.45,.55,.65].every(d=>next.clear(r.roomTime+d)))frame();
        targets.shift();
      }
      frame({moveY:1,jumpPressed:r.p.grounded&&saws.some(z=>z>r.s&&z-r.s<2.06)});
    }
    move(r.next?.[0]??0,stop);use();
    if(stop!==exits.works)move(0,stop);
  }
  film();
  for(const s of [4,17,30,43]){
    const x=r.next![0];
    move(x,s);frame({gravityPulsePressed:true});
    while(!r.p.grounded)frame();
    const k=bladeS.findIndex(z=>z>s&&z<s+7);
    while(![.05,.15,.25,.35,.45,.55,.65].every(d=>Math.abs(beamX(r.roomTime+d,k)-x)>1.3))frame();
    move(x,r.next![1]);use();
  }
  move(0,exits.gravity);use();film();
  for(let k=0;k<3;k++){
    const [x,s]=r.next!;move(x,s);while(!r.action)frame();use();
  }
  move(0,exits.rescue);use();film();
  while(r.next){
    const [x,s]=r.next;move(x,s);const n=r.energy;
    while(n===r.energy)use();
    const reload=new MillRun(false,undefined,store);
    assert.equal(reload.energy,r.energy);assert.equal(reload.stage,"core");
  }
  move(0,exits.core);use();film();
  while(!r.boss.final){
    const b=r.boss;
    const avoid=b.warning>0&&!!b.shieldWait&&!b.shield;
    frame({attackHeld:true,gravityPulsePressed:!b.lightning,
      dodgePressed:!!b.warning&&b.warning<.65&&!b.shieldWait,
      moveX:avoid&&b.strike!=="wave"&&Math.abs(r.p.pos.x-b.x)<3.1?(b.x>0?-1:1):0,
      jumpPressed:avoid&&b.strike==="wave"&&b.warning<.5&&r.p.grounded});
  }
  use();film();
  assert.equal(r.stage,"complete");assert.equal(readMill(store)?.stage,"complete");
  assert.deepEqual([...seen],Object.keys(films));
});

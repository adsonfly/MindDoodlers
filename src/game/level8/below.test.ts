import test from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera } from "three";
import { directBelow } from "./cinema";
import { vaultView } from "../level7/cinema";
import { BelowRun,readBelow,saveKey } from "./run";
import { flight,gaps,gates,hurdle,lengths,seals,spacing,water } from "./route";
import { completeChapter,loadPlayerProgress,restartSameLevelWithoutAd } from "../progressStorage";
import type { InputState } from "../types";

const still:InputState={moveX:0,moveY:0,sprint:false,jumpPressed:false,interactPressed:false,camDeltaPitch:0,camDeltaYaw:0};
function memory(){
  const m=new Map<string,string>();
  return {getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v);}};
}
test("The vault leads to chapter eight and its seal does not create a ninth level",()=>{
  const store=memory();
  assert.equal(completeChapter(7,store).currentLevel,8);
  assert.equal(loadPlayerProgress(store).level8Completed,false);
  assert.equal(completeChapter(8,store).currentLevel,8);
  assert.ok(completeChapter(6,store).level8Completed);
});
test("A missed descent costs a persistent heart. Only a reward or a full restart can continue at zero.",()=>{
  const store=memory();
  store.setItem(saveKey,'{"stage":"night","step":999}');
  assert.equal(readBelow(store),null);
  const r=new BelowRun(false,undefined,store);r.finishFilm();
  for(let k=0;k<360;k++)r.advance(1/60,still);
  assert.equal(r.hearts,3);
  for(let k=0;k<600;k++)r.advance(1/60,{...still,moveY:1});
  assert.equal(r.hearts,0);
  const resumed=new BelowRun(false,undefined,store);
  assert.equal(resumed.hearts,0);resumed.advance(1,still);assert.equal(resumed.s,0);
  resumed.revive();resumed.revive();
  assert.equal(loadPlayerProgress(store).totalAdsClaimed,1);assert.equal(resumed.hearts,3);
  assert.equal(resumed.state.falls,3);
  restartSameLevelWithoutAd(8,store);
  assert.equal(new BelowRun(true,undefined,store).state.falls,0);
});
for(const fps of [30,60])test("Input-only journey from the open eye to Shadow Doodle at "+fps+" fps",()=>{
  const store=memory(),r=new BelowRun(false,undefined,store);
  const seen=new Set<string>();
  const camera=new PerspectiveCamera(50,16/9,.1,320);
  let titleSeen=false;
  const where=()=>[r.stage,r.step,r.s.toFixed(2),r.x.toFixed(2),r.clock.toFixed(2),r.hint].join(" · ");
  function frame(input:Partial<InputState>={}){
    const before=where();
    if(r.movie){
      seen.add(r.movie);
      const shot=directBelow(r,camera);
      if(r.movie==="awakening"&&r.f===0)assert.deepEqual(camera.position.toArray(),vaultView(27));
      if(r.movie==="reflection"&&shot.title>.98&&shot.fade===1)titleSeen=true;
      assert.ok(camera.matrixWorld.elements.every(Number.isFinite));
    }
    r.advance(1/fps,{...still,...input});
    assert.equal(r.hearts,3,"damage at "+before);
    assert.ok(r.t<900,"stuck at "+before);
  }
  function film(){while(r.movie)frame();}
  function use(){
    assert.ok(r.action,where());frame({interactPressed:true});
    assert.equal(readBelow(store)?.step,r.step);
  }
  function move(x:number,s:number){
    while(Math.abs(r.x-x)>.23||Math.abs(r.s-s)>.23){
      const dx=x-r.x,ds=s-r.s;
      const shift=r.stage==="watch"?r.scanned||r.exposure>.35:
        r.stage==="city"?water.some(q=>q-r.s>0&&q-r.s<3):
        r.stage==="maze"&&(gates.some(q=>q-r.s>0&&q-r.s<2)||seals.some(pt=>Math.abs(pt[1]-6-r.s)<2));
      frame({moveX:Math.abs(dx)>.23?Math.sign(dx):0,moveY:Math.abs(ds)>.23?Math.sign(ds):0,
        jumpPressed:r.stage==="city"&&gaps.some(q=>q-r.s>0&&q-r.s<2.1),
        dodgePressed:!r.shadow&&shift});
    }
    for(let j=0;j<fps*.21;j++)frame();
  }
  function rush(){
    while(!r.movie){
      const k=r.nextObstacle,h=hurdle[k];
      const x=r.stage==="fall"?flight[k]??0:h==="left"?-4:h==="right"?4:0;
      const d=(k+.68)*spacing(r.stage)-r.s;
      frame({moveY:1,moveX:Math.abs(x-r.x)>.54?Math.sign(x-r.x):0,jumpPressed:h==="jump"&&d<3,
        dodgePressed:h==="shift"&&d<2&&!r.shadow});
    }
  }
  film();rush();film();
  for(const stage of ["city","watch","maze","thief"]){
    assert.equal(r.stage,stage);
    while(r.current){
      if(r.rail){
        move(...r.rail);use();while(r.climb)frame();
        assert.ok(r.up);
      }
      if(r.stage==="maze"&&r.up!==(r.step%2===0)){
        frame({gravityPulsePressed:true});while(!r.p.grounded)frame();
      }
      move(...r.current);use();
      const reload=new BelowRun(false,undefined,store);
      assert.equal(reload.stage,r.stage);assert.equal(reload.step,r.step);
    }
    move(0,r.end);use();film();
  }
  assert.equal(String(r.stage),"hunt");rush();film();
  for(const stage of ["night","eclipse"]){
    assert.equal(r.stage,stage);
    while(r.step<6){
      const dx=r.axis-r.x;
      frame({moveX:Math.abs(dx)>1?Math.sign(dx):0,
        gravityPulsePressed:r.p.grounded&&(!r.matched||r.aligned&&!r.cool),
        dodgePressed:!r.shadow&&(r.lethal&&r.warning<.45||r.stage==="eclipse"&&!!r.lit),
        attackPressed:r.p.grounded&&r.aligned&&!!r.lit&&(r.stage==="night"||r.shadow)});
    }
    while(!r.p.grounded)frame();
    use();film();
  }
  assert.equal(r.stage,"complete");assert.equal(readBelow(store)?.stage,"complete");
  assert.ok(titleSeen);assert.deepEqual([...seen],Object.keys(lengths));assert.ok(r.state.flips>=11);
});

test("Only a real seal strike advances the eclipse. Pausing preserves timers and shadow.",()=>{
  const store=memory();
  store.setItem(saveKey,JSON.stringify({stage:"eclipse",step:0,seen:true,seconds:10,falls:1,flips:0}));
  const r=new BelowRun(false,undefined,store);
  assert.equal(r.movie,null);
  r.advance(1/60,{...still,gravityPulsePressed:true});
  const lit=r.lit;
  r.advance(0,{...still,dodgePressed:true});
  assert.equal(r.lit,lit);assert.ok(!r.shadow);
  for(let j=0;j<50;j++)r.advance(1/60,{...still,moveX:-1,attackHeld:true});
  assert.ok(r.aligned);assert.equal(r.step,0);
  for(let j=0;j<32;j++)r.advance(1/60,{...still,attackHeld:true,dodgePressed:j===0});
  assert.equal(r.step,1);assert.equal(r.power,"Flip");
  const reload=new BelowRun(false,undefined,store);
  assert.equal(reload.step,1);assert.equal(reload.power,"Flip");assert.equal(reload.state.falls,1);
});
test("The thief keeps the lock closed for a wrong memory without charging a heart",()=>{
  const store=memory();
  store.setItem(saveKey,JSON.stringify({stage:"thief",step:0,seen:true,seconds:10,falls:0,flips:0}));
  const r=new BelowRun(false,undefined,store);
  for(let k=0;k<92;k++)r.advance(1/60,{...still,moveX:-1,moveY:1});
  assert.equal(r.action,"Diamond");
  r.advance(1/60,{...still,interactPressed:true});
  assert.equal(r.step,0);assert.equal(r.hearts,3);assert.match(r.toast,/Flower/);
});

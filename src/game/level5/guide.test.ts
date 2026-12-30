import test from "node:test";
import assert from "node:assert/strict";
import { canUse, fresh, roads, type Stage } from "./gateLogic";
import { guideFor, pinPosition, steps } from "./guide";
import { GateRun } from "./gateRun";

test("The first destination is the sun mirror. Both turns stay on the same step.",()=>{
  const s=fresh();
  const start=guideFor(s,{x:0,z:16},null)!;
  assert.equal(start.destination,"mirror");
  assert.equal(start.step,1);
  assert.equal(start.ready,false);
  const near={x:-2,z:12};
  assert.ok(guideFor(s,near,canUse(s,near))?.ready);
  const turn=guideFor({...s,stage:"refuge",turns:1},{x:-1,z:-13},"prism")!;
  assert.equal(turn.step,4);
  assert.match(turn.title,/1\/2/);
  assert.equal(guideFor({...s,stage:"complete"},near,null),null);
});

test("The jump prompt waits for a safe approach and the route stays off the gap",()=>{
  const s={...fresh(),stage:"bend" as Stage,turns:2};
  const [approach,landing]=roads[1];
  const at=(x:number,z:number)=>guideFor(s,{x,z},null)!;
  assert.ok(at(.1,-13).path.every(([,z])=>z>=approach.back));
  assert.equal(at(-.4,-19).jump,false);
  assert.equal(at(landing.x,-19).jump,true);
  assert.equal(at(landing.x,-17).jump,false);
  assert.equal(at(landing.x,-23).step,6);
  assert.ok(at(landing.x,-23).path.every(([,z])=>z<=landing.front));
});

test("Either wheel can go first. Optional clues don't take over the main guide.",()=>{
  const s={...fresh(),stage:"winch" as Stage};
  const p={x:6,z:-44};
  assert.equal(guideFor(s,p,"east")?.step,8);
  assert.equal(guideFor(s,p,"east")?.destination,"east");
  for(const rails of [1,2]){
    const next=guideFor({...s,rails},p,null)!;
    assert.equal(next.destination,rails===1?"east":"west");
    assert.equal(next.step,9);
  }
  assert.equal(guideFor({...s,stage:"ladder"},{x:7,z:-36},"clue")?.destination,"ladder");
});

test("Screen edge indicators stay above the controls, including behind the player",()=>{
  assert.equal(pinPosition(1.1,.65,false,2,false).facing,"right");
  assert.equal(pinPosition(.1,-.3,true,-2,true).facing,"left");
  assert.equal(pinPosition(0,0,false,0,true).facing,"up");
  assert.equal(pinPosition(0,0,false,0,false).facing,"down");
  for(const x of [-3,-.75,0,.8,3])for(const y of [-3,0,3]){
    const pin=pinPosition(x,y,false,0,true);
    assert.ok(pin.x>=5 && pin.x<=95 && pin.y>=12 && pin.y<=77);
  }
});

// Follow only the displayed trail, button cues and checkpoint data.
for(const fps of [30,60])test(`A first-time player can follow all ten steps at ${fps} fps`,()=>{
  const r=new GateRun(true);
  const seen=new Set<number>();
  for(let i=0;i<fps*120 && r.stage!=="complete";i++){
    if(r.movie){r.finishFilm();continue;}
    const p=r.p.pos,g=guideFor(r.state,p,r.action)!;
    seen.add(g.step);
    const [x,z]=g.path[0];
    const dx=x-p.x,dz=p.z-z;
    const len=Math.hypot(dx,dz)||1;
    const leap=g.jump && r.p.grounded;
    const air=r.stage==="bend" && !r.p.grounded;
    r.advance(1/fps,{moveX:air||leap?0:dx/len,moveY:air||leap?1:dz/len,
      sprint:true,interactPressed:g.ready,jumpPressed:leap,camDeltaPitch:0,camDeltaYaw:0});
  }
  assert.equal(r.stage,"complete",`Stuck at ${r.stage}: ${r.p.pos.toArray()}`);
  assert.equal(seen.size,steps);
  assert.equal(r.state.falls,0);
});

import * as T from "three";
import { SIDE_OUTFITS } from "../../engine/pbr_actors";
import { blendStylePresets, disposeObject3D, STYLE_PRESETS, STYLE_UNIFORMS, raycastCameraColliders } from "../../engine/style_core";
import { sound } from "../audio";
import { GameDoodleActor, HERO_OUTFIT, SHADOW_OUTFIT } from "../character";
import type { HudSnapshot,InputState } from "../types";
import { GateArt, ease, pi, V } from "./art";
import { valley } from "./valley";
import { archway } from "./bridge";
import { skyGate } from "./skyGate";
import { actions, goalFor, HEIGHT as H, lengths, objective, targets } from "./gateLogic";
import { GateRun, type Cue } from "./gateRun";
import { direct } from "./cinema";

function cue(name:Cue){
  switch(name){
    case "up":case "down":sound.playGravityFlip(name==="up");break;
    case "land":sound.playLand();break;
    case "jump":sound.playJump();break;
    case "step":sound.playRunnerStep(false);break;
    case "click":sound.playClash();break;
    case "lock":sound.playCheckpoint();break;
    case "clue":case "bell":sound.playDiamond(0,true);break;
    case "fall":sound.playHurt();break;
    case "snap":sound.playBossSlam();break;
    case "wind":sound.playGravityPulse();break;
    case "finish":sound.playVictory();break;
  }
}
const day=blendStylePresets(STYLE_PRESETS.day,STYLE_PRESETS.golden,.3);
const sunset=blendStylePresets(STYLE_PRESETS.day,STYLE_PRESETS.golden,.82);
export class Level05Controller {
  readonly root=new T.Group();
  readonly run: GateRun;
  private readonly art=new GateArt();
  private readonly world=valley(this.root,this.art);
  private readonly bridge=archway(this.root,this.art);
  private readonly gate=skyGate(this.root,this.art);
  private readonly hero=new GameDoodleActor(HERO_OUTFIT);
  private readonly child=new GameDoodleActor(SIDE_OUTFITS.youngBoy,{scale:.85,seed:23});
  private readonly watcher=new GameDoodleActor(SHADOW_OUTFIT,{scale:1.05,seed:19,isNpc:true});
  private readonly marker=this.art.mesh(this.root,this.art.gem,this.art.skyGold,0,0,0,.17,.32,.17);
  private readonly glint=this.art.mesh(this.root,this.art.sheet,this.art.glint,0,0,0,1.31,1.31,1);
  private readonly rescueGlow=this.art.mesh(this.root,this.art.sheet,this.art.ice,0,0,0,1);
  private readonly tether=this.art.mesh(this.root,this.art.drum,this.art.cyan,0,0,0,.034,1,.034);
  private readonly eye=new V();
  private readonly aim=new V();
  private readonly dir=new V();
  private readonly point=new V();
  private pin=true;
  private windAngle=0;

  constructor(restart=false){
    this.run=new GateRun(restart,cue);
    this.root.add(this.hero.group,this.child.group,this.watcher.group);
  }
  respawnAtCheckpoint(){
    if(this.run.movie || this.run.stage==="complete")return;
    this.run.restore();this.pin=true;cue("bell");
  }
  skipCinematic(){this.run.finishFilm();this.pin=true;}
  private follow(cam:T.PerspectiveCamera,dt:number){
    const {p,yaw,pitch,flip}=this.run;
    const inv=p.gravDir===1;
    const d=inv?6.48:6.85;
    const off=inv?-1:1;
    const h=flip?p.pos.y-off*.79:(inv?H:0)+off*1.2+
      .38*(p.pos.y-(inv?H:0));
    const k=this.pin?1:1-Math.exp(-11*dt);
    const focus=flip?T.MathUtils.clamp(h,1.1,H-1.1):h;
    const elevation=pitch+(inv?.123:0);
    const arm=Math.cos(elevation)*d;
    this.aim.lerp(this.point.set(p.pos.x,focus,p.pos.z),k);
    this.eye.lerp(this.point.set(p.pos.x+Math.sin(yaw)*arm,
      T.MathUtils.clamp(focus+Math.sin(elevation)*d*off,1.2,H-1.28),
      p.pos.z+Math.cos(yaw)*arm),k);
    this.pin=false;
    const direction=this.dir.copy(this.eye).sub(this.aim);
    const length=direction.length();
    direction.normalize();
    const hit=raycastCameraColliders(this.aim,direction,length+.28,this.run.cameraBoxes);
    cam.position.copy(this.eye);
    if(hit!==null) {
      cam.position.copy(this.aim).addScaledVector(direction,Math.max(.1,hit-.32));
      if(hit<3)cam.position.y=T.MathUtils.clamp(cam.position.y+off*(3-hit),.84,H-.88);
    }
    cam.lookAt(this.aim);
    const lens=cam.aspect<1.45?58:52;
    if(cam.fov!==lens){cam.fov=lens;cam.updateProjectionMatrix();}
  }

  step(dt:number,input:InputState,cam:T.PerspectiveCamera,fps:number){
    const r=this.run,wasFilm=r.movie;
    r.advance(dt,input);
    const {state,p,time:t,filmTime:f,movie,stage,index}=r;
    const done=stage==="complete",film=!!movie||done;
    if(wasFilm!==movie||r.fade>.9)this.pin=true;
    if(!film)this.follow(cam,dt);
    const shot=direct(r,cam);
    const {gate,hero,child,watcher}=this;
    const turning=1-ease(r.turnTime,0,.83);
    const second=state.turns-(stage==="bend"||stage==="refuge"?1-turning:0);
    this.bridge.update(t,movie==="opening"?f:20,index===0?0:stage==="flower"?turning:1,
      index<4?0:stage==="bend"?turning:1,Math.max(0,second),!film&&cam.position.z>17.3);
    const lift=shot.lift;
    const gateOpen=movie==="ride"||done?ease(f,.78,2.8)*(1-ease(f,6.7,9.1)):0;
    gate.car.position.copy(shot.car);
    gate.gear.position.y=1.26+shot.car.y;
    gate.gear.position.z=shot.car.z+1.76;
    gate.gear.rotation.z=movie==="release"?ease(f,0,.56)*2.6+ease(f,3.2,5)*5.9:lift*18;
    gate.ladder.scale.y=movie==="rescue"?Math.max(.01,ease(f,0,1.24)):index>=7?1:.01;
    gate.scrap.visible=!state.clue;
    gate.flower.rotation.y=t*.78;
    gate.flower.scale.setScalar(.91+.09*Math.sin(3*t));
    gate.current.visible=lift<.88;
    gate.fly(t,shot.hand,shot.kite);
    for(let i=0;i<2;i++){
      const locked=state.rails&(1<<i);
      const turn=locked?turning:movie==="release"?.63*ease(f,0,.6)+.37*ease(f,3.2,4.5):0;
      gate.wheels[i].rotation.z=pi*.9*turn;
      gate.doors[i].position.x=(i?1:-1)*(1.9+gateOpen*4.08);
      gate.cables[i].visible=turn>.5;
    }
    const dusk=movie==="ride"||done?ease(f,6,13):0;
    this.windAngle+=dt*1.42*(movie==="ride"||done?1-ease(f,8,10.9):1);
    this.world.blades.rotation.z=this.windAngle;
    this.world.wind.position.y=16-(movie==="ride"||done?ease(f,10.7,15)*3.72:0);
    this.world.update(t,cam,dusk,lift);
    const shared={visualRoll:0,gravDir:-1 as const,camPos:cam.position,grounded:true,
      squash:0,timeSec:t,phase:0,hitFlash:0};
    if(film)hero.update({...shared,pos:shot.hero,yaw:shot.heroYaw,mode:shot.heroMode,
      expr:shot.heroMode==="shock"?"shock":"happy",phase:shot.heroMode==="walk"?f*1.8:0});
    else{
      const moving=p.speedRatio>.075,run=moving&&p.speedRatio>.68&&Math.cos(p.yaw-r.yaw)<-.53;
      const motion=run?"trailRun":moving?"walk":"stand";
      const air=p.vel.y*p.gravDir;
      hero.update({...shared,pos:p.pos,yaw:p.yaw,gravDir:p.gravDir,visualRoll:p.visualRoll,
        grounded:p.grounded,surfaceY:p.gravDir===1?H:0,
        mode:r.turnTime?"reach":r.flip?"shock":!p.grounded?"trailLeap":motion,
        expr:r.flip?"shock":"focus",squash:p.squash,
        phase:r.turnTime?turning*.77:!p.grounded?T.MathUtils.clamp(.4+air*.05,0,.8):moving?p.walkPhase:0});
    }
    child.group.visible=film||index>=5;
    if(child.group.visible)child.update({...shared,pos:shot.kid,yaw:shot.kidYaw,mode:shot.kidMode,
      tilt:movie==="rescue"&&shot.kidMode==="reach"?9*Math.sin(f*8):0,
      phase:shot.kidMode==="walk"?f*1.74:shot.kidMode==="reach"?f*1.45:0,expr:shot.kidMode==="shock"?"shock":"happy"});
    const catchLight=movie==="opening"?ease(f,8.19,8.73)*(1-ease(f,11.52,12.14)):0;
    this.tether.visible=this.rescueGlow.visible=catchLight>0;
    if(catchLight){
      const start=this.eye.copy(shot.shadow).add(this.point.set(.26,1.04,.12));
      const end=this.aim.copy(shot.kid).add(this.point.set(-.15,.66,.11));
      this.rescueGlow.position.copy(end);
      this.rescueGlow.scale.setScalar((2.15+.3*Math.cos(f*12))*catchLight);
      this.rescueGlow.quaternion.copy(cam.quaternion);
      this.tether.position.copy(start).lerp(end,.5);
      this.tether.scale.set(.038*catchLight,end.distanceTo(start),.038*catchLight);
      this.tether.quaternion.setFromUnitVectors(this.dir.set(0,1,0),end.sub(start).normalize());
    }
    watcher.group.visible=shot.showShadow;
    if(shot.showShadow)watcher.update({...shared,pos:shot.shadow,yaw:shot.shadowYaw,mode:shot.shadowMode,expr:"focus"});
    const goal=goalFor(state),[gx,gz]=targets[goal];
    const action=r.action;
    this.marker.visible=this.glint.visible=!film && !action && !r.flip;
    const y=goal==="prism"||goal==="gold"?H-2.98:goal==="ride"?4.67:goal==="blue"?2.29:3.19;
    this.marker.position.set(gx,y+.17*Math.sin(t*3),gz);
    this.marker.rotation.y=t*2;
    this.glint.position.copy(this.marker.position);this.glint.quaternion.copy(cam.quaternion);
    cam.updateMatrixWorld();
    this.point.copy(this.marker.position).project(cam);
    const outOfSight=Math.abs(this.point.x)>.91 || this.point.z>1;
    const side=(gx-p.pos.x)*Math.cos(r.yaw)-(gz-p.pos.z)*Math.sin(r.yaw);
    let hint=outOfSight?(side<0?"‹  Look left":"Look right  ›"):null;
    if(!hint&&stage==="lookout")hint="Follow the gold diamond";
    if(!hint&&stage==="cross")hint="Follow the stitched edges";
    if(!hint&&stage==="bend")hint=p.pos.z> -19?"Keep right on the bend":p.pos.z> -21?"Jump at the gold line":null;
    if(!hint&&stage==="winch")hint="Turn both brass wheels";
    if(r.flip || r.turnTime || film || action)hint=null;
    STYLE_UNIFORMS.uSunDir.value.set(.58,.8,.33).normalize();
    const hud:HudSnapshot={
      openingTitleAlpha:movie==="opening"?ease(f,.04,.61)*(1-ease(f,3.16,3.8)):0,
      activeLevel:5,phase:done?"complete":movie?"cutscene":"playing",
      objective:objective(state),hint,nearbyInteractable:!film && action?{id:action,label:actions[action],kind:"level5_action"}:null,
      gravDir:p.gravDir,orbsCollected:state.clue?1:0,orbsTotal:1,
      checkpointToast:r.toastLife?r.toast:null,cutsceneSubtitle:shot.subtitle||null,
      cutsceneProgress:movie?f/lengths[movie]:0,gravityFlips:index>=6?2:index>=2?1:0,
      elapsedSec:state.seconds,fps:Math.round(fps),level2:null,level3:null,level4:null,
      level5:{movie,speaker:shot.speaker,falls:state.falls,fade:r.fade,stage},
    };
    const preset=dusk===0?day:dusk===1?sunset:blendStylePresets(day,sunset,dusk);
    return {hud,preset,focusDist:film?12:cam.position.distanceTo(p.pos),dofScale:film?.046:.012};
  }
  dispose(){
    for(const actor of [this.hero,this.child,this.watcher]){
      this.root.remove(actor.group);actor.dispose();
    }
    this.root.traverse(m=>{if(m instanceof T.InstancedMesh)m.dispose();});
    disposeObject3D(this.root);
  }
}

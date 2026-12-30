import * as T from "three";
import { SIDE_OUTFITS } from "../../engine/pbr_actors";
import { blendStylePresets, disposeObject3D, STYLE_PRESETS, STYLE_UNIFORMS } from "../../engine/style_core";
import { sound } from "../audio";
import { GameDoodleActor, HERO_OUTFIT } from "../character";
import type { HudSnapshot, InputState } from "../types";
import { GateArt, ease } from "../level5/art";
import { Wayfinder } from "../level5/wayfinder";
import { Flight, goals, height, lengths, rings, type Cue } from "./skyLogic";
import { direct } from "./cinema";
import { weather } from "./sky";
import { redKite, stormRaven } from "./fliers";
import { kingdom } from "./kingdom";
import { stormEffects } from "./storm";
import { currents } from "./currents";

const day={...blendStylePresets(STYLE_PRESETS.day,STYLE_PRESETS.golden,.21),
  fogNear:13,fogFar:90,fogCol:"#c1e5ff",hemiGround:"#e4c7b9",hemiIntensity:1.62,
  sunIntensity:2.14,gradeVignette:.14};
const dark={...day,fogNear:8,fogFar:63,fogCol:"#8986b5",hemiGround:"#ac98bb",sunIntensity:1.13,gradeVignette:.29};
function cue(c:Cue){
  switch(c){
    case "shot":sound.playSunBolt(false);break;
    case "block":sound.playClash();sound.playSunBolt(true);break;
    case "crack":case "shatter":sound.playSkyEffect("thunder");sound.playClash();break;
    case "roll":sound.playSkyEffect("wing");sound.playDodge();break;
    case "ward":sound.playGravityPulse();break;
    case "burst":sound.playSkyEffect("gust");sound.playSunBolt(true);break;
    case "prime":sound.playCheckpoint();break;
    case "wing":sound.playSkyEffect("wing");break;
    case "snap":sound.playClash();break;
    case "thunder":sound.playSkyEffect("thunder");sound.playBossSlam();break;
    case "wind":sound.playSkyEffect("gust");sound.playGravityPulse();break;
    case "light":sound.playCheckpoint();break;
    case "lock":sound.playSkyEffect("charge");sound.playDodge();break;
    case "step":sound.playRunnerStep(false);break;
    case "jump":sound.playJump();break;
    case "hurt":sound.playHurt();break;
    case "land":sound.playLand();break;
    case "up":case "down":sound.playGravityFlip(c==="up");break;
    case "gem":sound.playDiamond(0,true);break;
    case "finish":sound.playVictory();break;
  }
}

export class Level06Controller {
  readonly root=new T.Group();
  readonly flight:Flight;
  private readonly art=new GateArt();
  private readonly guide:Wayfinder;
  private readonly sky=weather(this.root,this.art);
  private readonly islands=kingdom(this.root,this.art);
  private readonly effects=stormEffects(this.root,this.art);
  private readonly air=currents(this.root,this.art);
  private readonly raven=stormRaven(this.root,this.art);
  private readonly kite=redKite(this.root,this.art);
  private readonly hero=new GameDoodleActor(HERO_OUTFIT);
  private readonly child=new GameDoodleActor(SIDE_OUTFITS.youngBoy,{scale:.85,seed:23});

  constructor(restart:boolean,container:HTMLElement){
    this.flight=new Flight(restart,cue);this.guide=new Wayfinder(this.root,container);
    this.root.add(this.hero.group,this.child.group);
  }
  respawnAtCheckpoint(){
    if(this.flight.movie || this.flight.stage==="complete")return;
    this.flight.restore();cue("light");
  }
  skipCinematic(){this.flight.finishFilm();}
  step(dt:number,input:InputState,cam:T.PerspectiveCamera,fps:number){
    const r=this.flight,old=r.movie;
    r.advance(dt,input);
    const {movie,filmTime:f,time:t,state,stage,p,index,action}=r;
    const done=stage==="complete",film=!!movie||done;
    const shot=direct(r,cam,this.islands.cable);
    const {hero,kite,child,raven}=this;
    raven.root.visible=shot.bird;
    if(shot.bird){
      raven.root.position.copy(shot.raven);raven.root.rotation.set(0,shot.turn,shot.roll,"YXZ");
      raven.root.scale.setScalar(shot.scale);
      const broken=stage==="wire"||done||(movie==="clash"&&f>4.4);
      raven.update(t,shot.fold,shot.dive,shot.talk,shot.look,r.battling?r.duel.impact:0,broken,r.battling?r.duel.wind:0);
    }
    kite.root.visible=shot.sail;
    if(shot.sail){
      kite.root.position.copy(shot.kite);
      kite.root.scale.setScalar(shot.kiteScale*(r.landing?Math.max(.01,ease(r.landing,0,.84)):1));
      kite.update(t,shot.bank,shot.pitch,shot.hero,shot.glide,shot.phase,shot.actorRoll);
    }
    const shared={camPos:cam.position,timeSec:t,phase:0,grounded:true,squash:0,gravDir:-1 as const,visualRoll:0,hitFlash:0};
    child.group.visible=shot.child;
    if(shot.child)child.update({...shared,pos:shot.kid,yaw:2.01,mode:f<9?"point":"cheer",expr:"happy",phase:t*1.5});
    hero.update({...shared,pos:shot.hero,mode:shot.mode,yaw:shot.yaw,phase:shot.phase,
      expr:r.hurt||shot.mode==="shock"?"shock":shot.child?"happy":"focus",gravDir:p.gravDir,
      grounded:film?!shot.glide:p.grounded,squash:p.squash,hitFlash:r.hurt*.55,
      visualRoll:shot.glide?shot.actorRoll:p.visualRoll,surfaceY:shot.glide?undefined:p.gravDir===1?height:0});
    const storm=shot.storm;
    if(dt>0&&!done && Math.floor(t*3.5)!==Math.floor((t-dt)*3.5))
      sound.playSkyEffect(storm>.35?"storm":"air");
    this.effects(r,cam,shot);
    this.sky(cam,t,storm,shot.flash,r.shield);this.islands.update(r,cam);this.air(r,cam);
    const path:[number,number][]=[];
    if(stage==="bloom" && p.pos.x< -6)path.push([-7,-213]);
    if(stage==="launch" && r.s<240)path.push([0,-239.5]);
    path.push([0,-r.destination]);
    const nav=this.guide.display(r,cam,film||r.flying?null:{
      target:[0,-r.destination] as const,path,ready:!!action,hint:r.hint,
    },height);
    STYLE_UNIFORMS.uSunDir.value.set(.58,.84,.34).normalize();
    const hud:HudSnapshot={
      openingTitleAlpha:movie==="departure"?ease(f,.18,.98)*(1-ease(f,2.94,3.62)):0,
      activeLevel:6,phase:done?"complete":movie?"cutscene":"playing",
      objective:goals[stage],hint:film?null:nav?.hint??r.hint,
      nearbyInteractable:action?{id:stage,label:action,kind:"level6_action"}:null,
      gravDir:p.gravDir,orbsCollected:r.count,orbsTotal:rings.length,
      checkpointToast:r.toastLife?r.toast:null,cutsceneSubtitle:shot.subtitle||null,
      cutsceneProgress:movie?f/lengths[movie]:0,gravityFlips:index>=3?2:index===2?1:0,
      elapsedSec:state.seconds,fps:Math.round(fps),level2:null,level3:null,level4:null,
      level6:{stage,movie,duel:r.battling?r.duel.hud:null,speaker:shot.speaker||null,hearts:r.hearts,ready:!!action,
        flying:r.flying,falls:state.falls,secret:state.secret,fade:r.fade,flash:Math.max(0,r.hurt*2-1.24),
        gust:Math.ceil(r.gust*10)/10,danger:r.danger},
    };
    const preset=storm?blendStylePresets(day,dark,storm):day;
    return {hud,preset,focusDist:film?10:cam.position.distanceTo(p.pos),dofScale:film&&old===movie?.036:.008};
  }
  dispose(){
    this.guide.dispose();
    for(const actor of [this.hero,this.child]){this.root.remove(actor.group);actor.dispose();}
    this.root.traverse(m=>{if(m instanceof T.InstancedMesh)m.dispose();});
    disposeObject3D(this.root);
  }
}

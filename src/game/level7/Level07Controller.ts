import * as T from "three";
import { blendStylePresets, disposeObject3D, STYLE_PRESETS, STYLE_UNIFORMS } from "../../engine/style_core";
import { GameDoodleActor, HERO_OUTFIT } from "../character";
import { sound } from "../audio";
import type { HudSnapshot, InputState } from "../types";
import { ease, group } from "../level5/art";
import { kingdom } from "../level6/kingdom";
import { weather } from "../level6/sky";
import { stormRaven } from "../level6/fliers";
import { MillRun } from "./mill";
import { films, titles, type Room } from "./route";
import { ForgeArt, bridge, hall, machines } from "./foundry";
import { stations, vault, warden } from "./relics";
import { direct } from "./cinema";
import type { Sound } from "./guardian";
import { featherEffects } from "./featherArt";

const light={...STYLE_PRESETS.day,fogNear:16,fogFar:106,fogCol:"#d0edff",hemiGround:"#e6c7ac",hemiIntensity:1.7,sunIntensity:2.22,gradeVignette:.17};
const rain={...light,fogCol:"#8286b1",hemiGround:"#ac97bf",sunIntensity:1.26,gradeVignette:.26};
export const vaultLighting={...light,fogNear:7,fogFar:49,fogCol:"#283851",hemiGround:"#d1a19a",sunIntensity:1.74,hemiIntensity:1.51,gradeVignette:.28};
function cue(s:Sound){
  if(s==="step")sound.playRunnerStep(false);
  else if(s==="land")sound.playLand();
  else sound.playSkyEffect(s);
}
export class Level07Controller {
  readonly root=new T.Group();
  readonly run:MillRun;
  private art=new ForgeArt();
  private hero=new GameDoodleActor(HERO_OUTFIT);
  private raven=stormRaven(this.root,this.art);
  private feathers=featherEffects(this.root,this.art,this.raven.wrists);
  private skies=group(this.root);
  private sky=weather(this.skies,this.art);
  private terrace=group(this.root);
  private islands=kingdom(this.terrace,this.art,true);
  private shield=this.art.mesh(this.root,this.art.leaf,this.art.glass,0,0,0,1.64);
  private aura=this.art.ring(this.root,this.art.cyan,0,0,0,1.52,true);
  private rooms=new Map<Room,{root:T.Group;update:(r:MillRun)=>void}>();
  private machinery=group(this.root);
  private animateMachines?:ReturnType<typeof machines>;
  private boss?:ReturnType<typeof warden>;
  private crypt=group(this.root);
  private eye?:ReturnType<typeof vault>;
  private sparks=new T.InstancedMesh(this.art.sheet,this.art.glint,90);
  private pose=new T.Object3D();
  constructor(restart=false){
    this.run=new MillRun(restart,cue);
    this.sparks.frustumCulled=false;this.root.add(this.hero.group,this.sparks);
  }
  private showRoom(room:Room){
    const a=this.art;
    if(!this.rooms.has(room)){
      const root=group(this.root);
      const floor=room==="bridge"?bridge(root,a):hall(root,a,room);
      const switches=["works","gravity","rescue","core"].includes(room)?stations(root,a,room):null;
      if(room==="guardian")this.boss=warden(root,a);
      this.rooms.set(room,{root,update:r=>{floor(r);switches?.(r);}});
    }
    const current=this.rooms.get(room)!;
    current.root.visible=true;current.update(this.run);
    if(room==="works"||room==="gravity"){
      this.machinery.visible=true;
      this.animateMachines??=machines(this.machinery,a);
      this.animateMachines(this.run);
    }
  }
  respawnAtCheckpoint(){
    if(!this.run.movie&&this.run.hearts&&this.run.stage!=="complete")this.run.restore();
  }
  skipCinematic(){this.run.finishFilm();}
  step(dt:number,input:InputState,cam:T.PerspectiveCamera,fps:number){
    const r=this.run;
    r.advance(dt,input);
    const {stage,time:t,movie,p,filmTime:f,state,boss:b}=r;
    const shot=direct(r,cam);
    const done=stage==="complete",film=!!movie||done;
    const {outside,vault:below,storm}=shot;
    this.terrace.visible=outside;this.crypt.visible=below;
    this.skies.visible=outside||stage==="bridge";
    this.rooms.forEach(q=>q.root.visible=false);this.machinery.visible=false;
    if(outside){
      const start=movie==="landing";
      this.islands.millView(start?ease(f,3,6.4):1-ease(f,7,12),start?.24*ease(f,0,5):(f-4.8)*1.56);
    }else if(below){
      this.eye??=vault(this.crypt,this.art);this.eye(done?27:f);
    }else{
      this.showRoom(stage);
      if(stage==="guardian")this.boss?.(r,shot.hero,shot.bird);
    }
    if(this.skies.visible)this.sky(cam,t,storm,shot.flash,!!r.boost);
    const actors=!below&&!(movie==="dawn"&&outside);
    this.raven.root.visible=actors;this.hero.group.visible=actors;
    if(actors){
      this.raven.root.position.copy(shot.bird);
      this.raven.root.rotation.set(0,shot.turn,.23*r.bank*r.flightArc,"YXZ");
      this.raven.root.scale.setScalar(shot.scale);
      this.raven.update(t,shot.fold,0,shot.speaker==="Storm Raven",0,0,true,b.lightning>6.35||b.counter>.68?1:0);
      this.hero.update({pos:shot.hero,camPos:cam.position,timeSec:t,mode:shot.mode,yaw:shot.yaw,phase:shot.phase,tilt:shot.tilt,
        expr:r.hurt||shot.mode==="shock"?"shock":movie==="freed"?"happy":"focus",gravDir:p.gravDir,
        grounded:!film?p.grounded:shot.mode!=="trailGlide",squash:p.squash,hitFlash:r.hurt,
        visualRoll:p.visualRoll,surfaceY:shot.hero.y>0&&!p.grounded?undefined:r.up?7:0});
    }
    this.feathers(r,film);
    this.aura.visible=this.shield.visible=!!(r.shield||b.shield)&&!film;
    this.shield.position.copy(p.pos);this.shield.position.y+=.91;
    this.aura.position.copy(this.shield.position);this.aura.rotation.x=t*3;
    this.sparks.visible=!this.skies.visible;
    if(this.sparks.visible){
      for(let k=0;k<this.sparks.count;k++){
        const u=(k*.754+t*.24)%1,pose=this.pose;
        pose.position.set(Math.sin(k*74+t*.45)*10,u*10-1,cam.position.z-2-(k*9.63)%21);
        pose.scale.setScalar(Math.sin(Math.PI*u)*.15);pose.quaternion.copy(cam.quaternion);
        pose.updateMatrix();this.sparks.setMatrixAt(k,pose.matrix);
      }
      this.sparks.instanceMatrix.needsUpdate=true;
    }
    STYLE_UNIFORMS.uSunDir.value.set(.52,.81,.38).normalize();
    const hud:HudSnapshot={
      activeLevel:7,phase:done?"complete":movie?"cutscene":"playing",hearts:r.hearts,
      openingTitleAlpha:movie==="landing"?ease(f,.26,.83)*(1-ease(f,2.41,3.04)):0,
      objective:titles[stage],hint:film?null:r.hint,nearbyInteractable:r.action?{id:stage,label:r.action,kind:"level7_action"}:null,
      gravDir:p.gravDir,gravityFlips:state.flips,orbsCollected:r.energy,orbsTotal:6,
      cutsceneSubtitle:shot.subtitle||null,cutsceneProgress:movie?f/films[movie]:0,
      checkpointToast:r.toastLife?r.toast:null,elapsedSec:state.seconds,fps:Math.round(fps),
      level2:null,level3:null,level4:null,
      level7:{stage,movie,speaker:shot.speaker,fade:shot.fade,flash:Math.max(shot.flash,r.hurt,Math.max(0,b.lightning-6.76)),
        action:r.action,power:r.power,count:r.count,falls:state.falls,
        record:r.record,newBest:r.newBest,perfect:!!b.counter,counterReady:b.counterReady(p),exposed:b.exposure,
        pickup:!!r.pickup,gliding:!!r.boost,
        hp:b.hp,shield:b.shieldWait,thunder:b.lightning,warning:b.warning?b.warning/b.windup:r.warning/1.28,
        danger:!!(b.warning&&!b.shield||r.warning&&!r.shield)},
    };
    const preset=this.skies.visible?blendStylePresets(light,rain,storm):vaultLighting;
    return {hud,preset,focusDist:film?10:cam.position.distanceTo(p.pos),dofScale:film?.024:.006};
  }
  dispose(){
    this.root.remove(this.hero.group);this.hero.dispose();
    this.root.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose();});
    disposeObject3D(this.root);
  }
}

import * as T from "three";
import {GameDoodleActor,HERO_OUTFIT} from "../character";
import {blendStylePresets,disposeObject3D,STYLE_PRESETS,STYLE_UNIFORMS} from "../../engine/style_core";
import {sound} from "../audio";
import {batch,ease,group,pi} from "../level5/art";
import {stormRaven} from "../level6/fliers";
import {vaultLighting} from "../level7/Level07Controller";
import {vault} from "../level7/relics";
import type {HudSnapshot,InputState} from "../types";
import {SunRun} from "./run";
import {SunArt} from "./palace";
import {lengths,titles} from "./route";
import {streets} from "./streets";
import {directSun} from "./cinema";
import {army} from "./warden";

const noon={...STYLE_PRESETS.day,fogNear:23,fogFar:133,fogCol:"#ffdfb6",sunCol:"#ffe4b7",hemiSky:"#ceeaff",
  hemiGround:"#e4b080",hemiIntensity:1.33,sunIntensity:1.91,rimCol:"#ffdb98",rimStrength:.54,gradeVignette:.18};
const eclipse={...noon,fogNear:13,fogFar:83,fogCol:"#81516b",sunCol:"#ff8849",hemiSky:"#7c85c5",
  hemiGround:"#85596b",hemiIntensity:1.05,sunIntensity:1.12,rimCol:"#b2f4ff",rimStrength:.9,gradeVignette:.26};
const sandstorm={...eclipse,fogNear:6,fogFar:39,fogCol:"#db9c62",sunCol:"#ffe6ab"};
const darkOutfit={...HERO_OUTFIT,skin:"#322950",jacket:"#33235d",hair:"#1e153d",sleeves:"#603a95",boots:"#291941",emberEyes:true};

function chamber(g:T.Group,a:SunArt){
  const iris=vault(g,a);
  const rear=group(g,0,-4.1,15.4);
  a.block(rear,a.midnight,0,5,-.07,40,25,1);
  for(const d of [-1,1]){
    a.block(rear,a.midnight,d*10,1,-8,.56,44,28);
    for(let k=0;k<4;k++){
      const x=d*(1.45+2.5*k);
      a.block(rear,a.iron,x,1.85,-.76,.64,15,.51);
      a.block(rear,a.gold,x,3.81,-1,1.07,.43,.81);
      a.mesh(rear,a.gem,a.aqua,x,2.47,-1.21,.24,.82,.23);
      a.mesh(rear,a.sheet,a.ice,x,2.47,-1.47,4);
    }
  }
  batch(rear);
  const tiles=Array.from({length:63},(_,k)=>{
    const x=k%9-4,z=Math.floor(k/9);
    const tile=group(g,x*2.01,-4.51,z*2.01+1);
    a.block(tile,a.iron,0,0,0,2,.78,2);
    a.block(tile,a.gold,0,-.43,0,2.035,.14,2.035);
    return {tile,x,z};
  });
  const beam=a.mesh(g,a.drum,a.skyGold,0,0,4,.1,4,.1);beam.rotation.x=pi/2;
  const halo=a.mesh(g,a.sheet,a.glow,0,0,4,7);
  return (f:number)=>{
    rear.visible=f>2.6;beam.visible=halo.visible=f>7.2;
    beam.scale.set(.16,8,.16);halo.scale.setScalar(10+Math.sin(f*15));
    iris(27);
    tiles.forEach(({tile,x,z},k)=>{
      const q=Math.max(0,f-9.08-.17*Math.hypot(x,z-3));
      tile.visible=f>2.6;tile.position.y=-4.51-6*q*q;
      tile.position.x=x*(2.01+.14*ease(f,8.6,11.3)+q*.5);
      tile.rotation.set(q*Math.sin(k),q*.3,q*Math.cos(k));
    });
  };
}


export class Level08Controller {
  readonly root=new T.Group();
  readonly run:SunRun;
  private art=new SunArt();
  private hero=new GameDoodleActor(HERO_OUTFIT);
  private shade?:GameDoodleActor;
  private raven=stormRaven(this.root,this.art);
  private crypt=group(this.root);
  private eye=chamber(this.crypt,this.art);
  private world=group(this.root);
  private city=streets(this.world,this.art);
  private foes=army(this.world,this.art);
  private score?:HTMLAudioElement;
  private starting=false;
  private retry=0;
  constructor(restart=false){
    this.run=new SunRun(restart,fx=>sound.playBelow(fx));this.root.add(this.hero.group);
  }
  skipCinematic(){this.run.finishFilm();}
  respawnAtCheckpoint(){
    if(this.run.hearts&&!this.run.movie&&this.run.stage!=="complete")this.run.restore();
  }
  private music(dt:number){
    const r=this.run;
    const playing=r.battling&&!(r.movie==="rising"&&r.f<17.5)&&!sound.isMuted()&&
      sound.skyVolume>0&&r.hearts>0&&dt>0&&!document.hidden;
    if(!playing){this.score?.pause();return;}
    if(!this.score){this.score=new Audio("/art/eclipsed.mp3");this.score.loop=true;}
    this.score.volume=sound.skyVolume*(r.movie ? .0023 : .0046);
    if(this.score.paused&&!this.starting&&r.t>=this.retry){
      this.starting=true;
      void this.score.play().catch(()=>{this.retry=r.t+1;}).finally(()=>{this.starting=false;});
    }
  }
  step(dt:number,input:InputState,cam:T.PerspectiveCamera,fps:number){
    const r=this.run;r.advance(dt,input);this.music(dt);
    const {stage,movie,t,f,p,state,fight:b}=r,done=stage==="complete"&&!movie,film=done||!!movie;
    const q=directSun(r,cam);
    this.crypt.visible=q.entry;this.world.visible=!q.entry;
    if(q.entry)this.eye(f);
    else{this.city(cam,r,q.dark);this.foes(r);}
    this.raven.root.visible=this.hero.group.visible=q.actors;
    if(q.actors){
      this.raven.root.position.copy(q.bird);
      this.raven.root.rotation.set(0,q.turn,.06*Math.sin(2*t),"YXZ");
      this.raven.root.scale.setScalar(q.scale);
      this.raven.update(t,q.fold,0,q.speaker==="Storm Raven",0,0,true,b.storm||b.thunder?1:0);
      this.hero.update({pos:q.hero,yaw:q.yaw,visualRoll:b.roll?pi*2*b.roll/.52:0,gravDir:-1,
        mode:q.mode,phase:q.phase,tilt:q.tilt,camPos:cam.position,timeSec:t,squash:p.squash,
        expr:q.mode==="shock"||r.hurt?"shock":film&&q.speaker==="Doodle"?"gasp":"focus",
        grounded:film?q.mode==="stand":p.grounded&&!b.thunder,surfaceY:film?q.hero.y:p.grounded?p.pos.y:0,hitFlash:r.hurt*.6});
    }
    if(q.ending&&(done||f>17)){
      if(!this.shade){this.shade=new GameDoodleActor(darkOutfit,{seed:7});this.root.add(this.shade.group);}
      this.shade.update({pos:new T.Vector3(0,2.03,-58.04),camPos:cam.position,timeSec:1.1,mode:f<26&&!done?"sit":"stand",
        yaw:0,phase:t*.84,expr:"focus",grounded:true,squash:0,gravDir:-1,visualRoll:0,surfaceY:2.03});
    }
    STYLE_UNIFORMS.uSunDir.value.set(.52,.81,.38).normalize();
    const target=r.clue??(b.focus?[b.focus.x,b.focus.z]:null);
    const radar=b.alive.map(m=>{
      const dx=m.x-r.x,dz=m.z-r.z;
      const a=Math.atan2(dx,-dz)+r.yaw,dist=Math.min(42,Math.hypot(dx,dz)*2.18);
      return {x:50+Math.sin(a)*dist,y:50-Math.cos(a)*dist,king:m.kind==="pharaoh",wind:!!m.wind};
    });
    const hud:HudSnapshot={
      activeLevel:8,phase:done?"complete":film?"cutscene":"playing",hearts:r.hearts,
      openingTitleAlpha:q.title,objective:titles[stage],hint:film?null:r.hint,
      nearbyInteractable:r.action?{id:stage,label:r.action,kind:"level8_action"}:null,
      gravDir:-1,gravityFlips:0,orbsCollected:r.relicCount,orbsTotal:6,
      cutsceneSubtitle:q.subtitle||null,cutsceneProgress:movie?f/lengths[movie]:0,
      checkpointToast:r.life?r.toast:null,elapsedSec:state.seconds,fps:Math.round(fps),
      level2:null,level3:null,level4:null,
      level8:{stage,movie,action:r.action,count:r.count,falls:state.falls,secrets:r.relicCount,kills:state.kills+b.defeated,
        hp:b.king?.life??0,max:b.king?.max??0,guard:state.guard,speaker:q.speaker,fade:q.fade,flash:q.flash,
        radar,energy:b.power,danger:b.danger,charge:b.charge,call:b.call,roll:b.rollWait,lit:!!b.open,ultimate:!!b.thunder,
        combo:b.chain?b.combo:0,aim:target?Math.atan2(target[0]-r.x,r.z-target[1])+r.yaw:0,
        range:target?Math.round(Math.hypot(target[0]-r.x,target[1]-r.z)):-1},
    };
    const preset=q.entry?vaultLighting:stage==="storm"?sandstorm:q.dark===0?noon:q.dark===1?eclipse:
      blendStylePresets(noon,eclipse,q.dark);
    return {hud,preset,focusDist:q.entry?10:q.ending?cam.position.distanceTo(new T.Vector3(0,3.4,-58)):cam.position.distanceTo(q.hero),dofScale:q.entry?.024:film?.012:.004};
  }
  dispose(){
    if(this.score){this.score.pause();this.score.removeAttribute("src");this.score.load();}
    for(const npc of [this.hero,this.shade])if(npc){this.root.remove(npc.group);npc.dispose();}
    this.root.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose();});
    disposeObject3D(this.root);
  }
}

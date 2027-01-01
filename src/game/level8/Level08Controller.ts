import * as T from "three";
import { GameDoodleActor, HERO_OUTFIT, THIEF_OUTFIT } from "../character";
import { blendStylePresets, disposeObject3D, STYLE_UNIFORMS } from "../../engine/style_core";
import { sound } from "../audio";
import { batch,ease,group,pi } from "../level5/art";
import { stormRaven } from "../level6/fliers";
import { vaultLighting } from "../level7/Level07Controller";
import { vault } from "../level7/relics";
import type { HudSnapshot,InputState } from "../types";
import { BelowRun } from "./run";
import { BelowArt,skyline } from "./palace";
import { arena,lengths,titles,type Stage } from "./route";
import { streets } from "./streets";
import { directBelow } from "./cinema";
import { warden } from "./warden";

const twilight={...vaultLighting,fogNear:9,fogFar:69,fogCol:"#534187",sunCol:"#ffe2d4",hemiSky:"#bdcdff",
  hemiGround:"#cf88fa",hemiIntensity:1.51,sunIntensity:1.99,rimCol:"#acfdff",rimStrength:.85,gradeVignette:.28};
const night={...twilight,fogCol:"#120f32",fogNear:6,fogFar:39,sunIntensity:.15,hemiIntensity:.46,gradeVignette:.48};
const lightning={...twilight,fogCol:"#8dc7ee",sunIntensity:3.1,hemiIntensity:2.3};
const darkOutfit={...HERO_OUTFIT,skin:"#322950",jacket:"#33235d",hair:"#1e153d",sleeves:"#603a95",boots:"#291941"};

function chamber(g:T.Group,a:BelowArt){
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
    a.block(tile,a.indigo,0,0,0,2,.78,2);
    a.block(tile,a.moon,0,-.43,0,2.035,.14,2.035);
    return {tile,x,z};
  });
  return (f:number)=>{
    iris(27);
    tiles.forEach(({tile,x,z},k)=>{
      const q=Math.max(0,f-10.94-.17*Math.hypot(x,z-3));
      tile.position.y=-4.51-6*q*q;
      tile.position.x=x*(2.01+.14*ease(f,8.6,11.3)+q*.5);
      tile.rotation.set(q*Math.sin(k),q*.3,q*Math.cos(k));
    });
  };
}

function throne(g:T.Group,a:BelowArt){
  const base=group(g);
  for(let j=0;j<6;j++)a.block(base,j%2?a.gold:a.indigo,0,.14+j*.275,-16,11-j,.28,10-j);
  a.block(base,a.royal,0,3.73,-15.7,3.78,4.66,1);
  for(const d of [-1,1]){
    a.block(base,a.gold,d*1.76,4,-15.18,.29,5.28,.64);
    a.block(base,a.indigo,d*1.57,2.16,-14.53,.58,.97,2.56);
    a.mesh(base,a.gem,a.flame,d*1.75,6.6,-15.27,.38,1.03,.36);
  }
  for(let i=0;i<19;i++){
    const r=group(base,0,4.3,-16.55);r.rotation.z=pi*(i-9)*.087;
    a.mesh(r,a.gem,i%2?a.lilac:a.gold,0,2.42,0,.36,2.21,.28);
  }
  a.ring(base,a.skyGold,0,4.12,-16.4,3.26);
  a.mesh(base,a.sheet,a.haze,0,4,-15,10);
  batch(base);
  const gem=group(g);
  a.mesh(gem,a.gem,a.ink,0,0,0,.28,.42,.28);
  a.ring(gem,a.flame,0,0,0,.34);
  a.mesh(gem,a.sheet,a.red,0,0,0,1.83);
  return (r:BelowRun)=>{
    gem.rotation.y=r.t*2;gem.position.set(.51,2.71+.06*Math.sin(r.t*3),-14.21+ease(r.f,16,19)*1.3);
  };
}

export class Level08Controller {
  readonly root=new T.Group();
  readonly run:BelowRun;
  private art=new BelowArt();
  private hero=new GameDoodleActor(HERO_OUTFIT);
  private shade=new GameDoodleActor(darkOutfit);
  private other?:GameDoodleActor;
  private otherRole="";
  private raven=stormRaven(this.root,this.art);
  private crypt=group(this.root);
  private eye=chamber(this.crypt,this.art);
  private sky=group(this.root);
  private air=skyline(this.sky,this.art);
  private pulse=group(this.root);
  private chamber=group(this.root);
  private throne=throne(this.chamber,this.art);
  private boss?:ReturnType<typeof warden>;
  private road?:{stage:Stage;root:T.Group;update:ReturnType<typeof streets>};
  private shadeRing=this.art.ring(this.pulse,this.art.moon,0,.1,0,.83,true);
  constructor(restart=false){
    this.run=new BelowRun(restart,fx=>sound.playBelow(fx));
    this.root.add(this.hero.group,this.shade.group);
    this.art.mesh(this.pulse,this.art.sheet,this.art.haze,0,.83,-.18,3.46);
    for(let j=0;j<8;j++){
      const p=group(this.shadeRing);p.rotation.z=pi*j/4;
      this.art.mesh(p,this.art.gem,this.art.cyan,0,1,0,.07,.26,.1);
    }
  }
  skipCinematic(){this.run.finishFilm();}
  respawnAtCheckpoint(){
    if(this.run.hearts&&!this.run.movie&&this.run.stage!=="complete")this.run.restore();
  }
  private showStreet(stage:Stage){
    if(this.road?.stage!==stage){
      if(this.road){
        this.root.remove(this.road.root);
        // Only free merged stage geometry here. The base primitives and materials
        // are reused by the other districts, the actors and the skyline.
        const shared=new Set(Object.values(this.art));
        this.road.root.traverse(o=>{
          if(o instanceof T.Mesh){
            if(!shared.has(o.geometry))o.geometry.dispose();
            if(!shared.has(o.material)){o.material.map?.dispose();o.material.dispose();}
          }
        });
      }
      const root=group(this.root);
      this.road={stage,root,update:streets(root,this.art,stage)};
    }
    this.road.root.visible=true;this.road.update(this.run);
  }
  step(dt:number,input:InputState,cam:T.PerspectiveCamera,fps:number){
    const r=this.run;r.advance(dt,input);
    const {stage,movie,t,f,p,state}=r,done=stage==="complete",film=done||!!movie;
    const q=directBelow(r,cam);
    this.crypt.visible=q.entry;this.sky.visible=!q.entry;
    if(this.road)this.road.root.visible=false;
    if(q.entry)this.eye(f);
    else{
      this.air(cam,t);
      this.showStreet(done?"eclipse":stage);
    }
    this.chamber.visible=q.ending&&(done||f>5.25);
    if(this.chamber.visible)this.throne(r);
    if(arena(stage)||stage==="hunt")this.boss??=warden(this.root,this.art);
    this.boss?.(r,q.bird);
    this.raven.root.visible=q.actors;
    if(q.actors){
      this.raven.root.position.copy(q.bird);
      this.raven.root.rotation.set(0,q.turn,stage==="fall"?-.032*p.vel.x:.06*Math.sin(2*t),"YXZ");
      this.raven.root.scale.setScalar(q.scale);
      this.raven.update(t,q.fold,0,q.speaker==="Storm Raven",0,0,true,r.lit>2.94?1:0);
    }
    const shifting=r.shadow&&!film;
    this.hero.group.visible=q.actors&&!shifting;
    this.shade.group.visible=this.pulse.visible=shifting;
    if(shifting){
      this.pulse.position.copy(q.hero);this.pulse.rotation.z=p.visualRoll;
      this.shadeRing.rotation.set(pi/2,0,t*3.38);
    }
    const active=shifting?this.shade:this.hero;
    if(q.actors)active.update({pos:q.hero,yaw:q.yaw,visualRoll:film?0:p.visualRoll,gravDir:film?-1:p.gravDir,
      mode:q.mode,phase:q.phase,tilt:q.tilt,camPos:cam.position,timeSec:t,squash:p.squash,
      expr:q.mode==="shock"||r.hurt?"shock":film&&q.speaker==="Doodle"?"gasp":"focus",grounded:film?q.mode==="stand":p.grounded,
      surfaceY:film?q.hero.y:r.up?8:0,hitFlash:r.hurt});
    const role=this.chamber.visible?"shadow":stage==="thief"?"thief":"";
    if(role!==this.otherRole){
      if(this.other){this.root.remove(this.other.group);this.other.dispose();this.other=undefined;}
      this.otherRole=role;
      if(role){
        this.other=new GameDoodleActor(role==="thief"?THIEF_OUTFIT:{...darkOutfit,emberEyes:true},{seed:7});
        this.root.add(this.other.group);
      }
    }
    if(this.other)this.other.update({pos:q.npc,camPos:cam.position,timeSec:t,mode:movie==="confession"&&f<4?"walk":
      role==="shadow"&&f>16?"reach":"stand",yaw:role==="thief"&&movie?-.81:0,
      phase:t*.84,expr:"focus",grounded:true,squash:0,gravDir:-1,visualRoll:0,surfaceY:q.npc.y});
    STYLE_UNIFORMS.uSunDir.value.set(.52,.81,.38).normalize();
    const flash=Math.max(q.flash,.72*r.hurt,.57*ease(r.lit,3.29,3.6));
    const hud:HudSnapshot={
      activeLevel:8,phase:done?"complete":film?"cutscene":"playing",hearts:r.hearts,
      openingTitleAlpha:q.title,objective:titles[stage],hint:film?null:r.hint,
      nearbyInteractable:r.action?{id:stage,label:r.action,kind:"level8_action"}:null,
      gravDir:p.gravDir,gravityFlips:state.flips,orbsCollected:stage==="city"?r.step:stage==="fall"?0:4,orbsTotal:4,
      cutsceneSubtitle:q.subtitle||null,cutsceneProgress:movie?f/lengths[movie]:0,
      checkpointToast:r.life?r.toast:null,elapsedSec:state.seconds,fps:Math.round(fps),
      level2:null,level3:null,level4:null,
      level8:{stage,movie,action:r.action,count:r.count,power:r.power,wait:r.power==="Raven"?r.cool:0,
        falls:state.falls,memories:stage==="city"?r.step:stage==="fall"?0:4,up:r.up,
        hp:arena(stage)?6-r.step:0,lit:!!r.lit,speaker:q.speaker,fade:q.fade,flash,
        shift:r.unlocked?r.charge:-1,climbing:r.shadow,progress:r.end?r.s/r.end:1,
        meter:r.meter,danger:r.scanned||r.lethal&&!r.shadow||r.exposure>.31},
    };
    const dark=stage==="night"||q.ending;
    const preset=q.entry?vaultLighting:blendStylePresets(dark?night:twilight,lightning,
      Math.max(flash,ease(r.lit,0,1.5)*.73));
    return {hud,preset,focusDist:cam.position.distanceTo(q.hero),dofScale:film?.018:.004};
  }
  dispose(){
    for(const npc of [this.hero,this.shade,this.other])if(npc){this.root.remove(npc.group);npc.dispose();}
    this.root.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose();});
    disposeObject3D(this.root);
  }
}

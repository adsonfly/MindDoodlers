/**
 * Level 2 — Complete State Machine, Cinematics, Slide Controller, Combat & Camera Orchestrator
 * (`src/game/level2/Level02Controller.ts`).
 *
 * Manages all 13 PRD states end-to-end:
 *   LEVEL2_INTRO -> TOWN_EXPLORE -> THEFT_CUTSCENE -> TOWN_CHASE -> HOLE_JUMP ->
 *   SLIDE_CHASE (24 obstacles, 4 zones, CP2/CP3/CP4) -> BUNKER_ENTRY -> THIEF_COMBAT ->
 *   BOSS_INTRO -> BOSS_COMBAT (3-Phase Burrow Guardian) -> CORE_RECOVERY ->
 *   ELEVATOR_ESCAPE -> LEVEL2_COMPLETE (unlocks Level 3 — The Sleeping Giant)
 */
import * as THREE from "three";
import {
  STYLE_PRESETS,
  STYLE_UNIFORMS,
  blendStylePresets,
  markNoInk,
  type StylePreset,
} from "../../engine/style_core";
import type { BodyMode } from "../../engine/toon";
import { sound } from "../audio";
import { GameDoodleActor, HERO_OUTFIT, THIEF_OUTFIT } from "../character";
import { PHYS, stepPlayerPhysics } from "../physics";
import type { HudSnapshot, InputState, PlayerState } from "../types";
import { buildBunkerWorld, type BunkerWorldBuild } from "./bunkerWorld";
import {
  applyPlayerHitToBoss,
  applyPlayerHitToThief,
  createBossState,
  createThiefCombatState,
  getResumeStateForCheckpoint,
  isBossInCentralArena,
  loadLevel2Save,
  persistLevel2Save,
  stepBossCombat,
  stepThiefCombat,
  triggerGravityDeviceOnBoss,
  type BossState,
  type ThiefCombatState,
} from "./combatLogic";
import {
  CHASE_CHECKPOINT_DISTANCES,
  LANE_WIDTH,
  LEVEL2_OBSTACLES,
  TUNNEL_HALF_WIDTH,
  TUNNEL_LENGTH,
  ZONE_LABELS,
  evaluateObstacleInteraction,
  evaluateThiefOnTunnel,
  getCheckpointForDistance,
  getTargetSlideSpeed,
  getZoneForDistance,
  sampleTunnelFrame,
} from "./obstacles";
import { buildTownWorld, type TownWorldBuild } from "./townWorld";
import { buildTunnelWorld, type TunnelWorldBuild } from "./tunnelWorld";
import type { Level2CheckpointId, Level2HudData, Level2HudMode, Level2SaveData, Level2State } from "./types";

export interface Level2FrameOutput {
  preset: StylePreset;
  hud: HudSnapshot;
  focusDist: number;
  dofScale: number;
}

export class Level02Controller {
  readonly root = new THREE.Group();
  private town: TownWorldBuild;
  private tunnel: TunnelWorldBuild;
  private bunker: BunkerWorldBuild;
  private hero: GameDoodleActor;
  private thief: GameDoodleActor;

  // Player carry core & gravity pulse visual VFX
  private heldCoreMesh: THREE.Group;
  private pulseRingMesh: THREE.Mesh;
  private attackArcMesh: THREE.Mesh;

  private state: Level2State = "LEVEL2_INTRO";
  private save: Level2SaveData;
  private stateT = 0;
  private elapsedSec = 0;

  // Exploration & Combat player controller
  private player: PlayerState;
  private playerHp = 5;
  private playerMaxHp = 5;
  private invulnTimer = 0;
  private attackCooldown = 0;
  private attackVisualTimer = 0;
  private dodgeCooldown = 0;
  private dodgeTimer = 0;
  private dodgeDirX = 0;
  private dodgeDirZ = -1;
  private gravityPulseCooldown = 0;
  private gravityPulseActiveTimer = 0;
  private hitstopTimer = 0;
  private shakeTrauma = 0;

  // Camera
  private camYaw = 0;
  private camPitch = 0.28;
  private camPos = new THREE.Vector3(0, 4, 40);
  private camLook = new THREE.Vector3(0, 1.5, 28);
  private camBank = 0;
  private desiredCamPos = new THREE.Vector3();
  private desiredCamLook = new THREE.Vector3();
  private raycaster = new THREE.Raycaster();
  private rayDir = new THREE.Vector3();

  // Town Chase state
  private thiefPos = new THREE.Vector3(10.2, 5.1, 15.2);
  private thiefYaw = 0;
  private thiefWaypointIdx = 0;
  private thiefWaitingAtWell = false;
  private coreInMachine = true;
  private wellOpen = false;

  // Underground Sliding Chase state
  private slideDist = 0;
  private slideSpeed = 7.4;
  private slideLateralX = 0;
  private slideJumpY = 0;
  private slideJumpVel = 0;
  private slideDuckTimer = 0;
  private slideMudTimer = 0;
  private slideThiefDist = 11.5;
  private shatteredObsIds = new Set<string>();
  private hitObsIds = new Set<string>();
  private chaseHitsTaken = 0;
  private chaseRespawnFlash = 0;

  // Bunker Combat & Boss state
  private thiefCombat: ThiefCombatState = createThiefCombatState();
  private boss: BossState = createBossState();
  private bossRetries = 0;
  private gravityBeamAge = -1;
  private elevatorPowered = false;
  private elevatorLiftY = 0;
  private hasCore = false;
  private coreDropped = false;

  // Feedback & Toast
  private toastText: string | null = null;
  private toastTimer = 0;
  private alertPrompt: string | null = null;

  constructor() {
    this.save = loadLevel2Save();
    this.town = buildTownWorld();
    this.tunnel = buildTunnelWorld();
    this.bunker = buildBunkerWorld();

    this.tunnel.root.visible = false;
    this.bunker.root.visible = false;
    this.root.add(this.town.root, this.tunnel.root, this.bunker.root);

    this.hero = new GameDoodleActor(HERO_OUTFIT, { scale: 1.0, seed: 7 });
    this.thief = new GameDoodleActor(THIEF_OUTFIT, { scale: 1.02, seed: 23 });
    this.root.add(this.hero.group, this.thief.group);

    // Floating Gravity Stabilizer Core held by Thief or Hero
    this.heldCoreMesh = new THREE.Group();
    const coreMat = new THREE.MeshStandardMaterial({
      color: "#38bdf8",
      emissive: "#22d3ee",
      emissiveIntensity: 2.0,
      roughness: 0.15,
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), coreMat);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.035, 8, 18),
      new THREE.MeshStandardMaterial({ color: "#fbbf24", emissive: "#f59e0b", emissiveIntensity: 0.7 }),
    );
    this.heldCoreMesh.add(gem, halo);
    this.heldCoreMesh.visible = false;
    markNoInk(this.heldCoreMesh);
    this.root.add(this.heldCoreMesh);

    // Gravity Pulse Expanding Cyan Shockwave Ring
    this.pulseRingMesh = new THREE.Mesh(
      new THREE.TorusGeometry(1.0, 0.1, 8, 28),
      new THREE.MeshBasicMaterial({ color: "#38bdf8", transparent: true, opacity: 0.85, depthWrite: false }),
    );
    this.pulseRingMesh.rotation.x = Math.PI / 2;
    this.pulseRingMesh.visible = false;
    markNoInk(this.pulseRingMesh);
    this.root.add(this.pulseRingMesh);

    // Melee Attack Slash Arc
    this.attackArcMesh = new THREE.Mesh(
      new THREE.TorusGeometry(1.45, 0.12, 6, 18, Math.PI * 0.75),
      new THREE.MeshBasicMaterial({ color: "#e0f2fe", transparent: true, opacity: 0.85, depthWrite: false }),
    );
    this.attackArcMesh.rotation.x = Math.PI / 2;
    this.attackArcMesh.visible = false;
    markNoInk(this.attackArcMesh);
    this.root.add(this.attackArcMesh);

    this.player = {
      pos: new THREE.Vector3(0, 0, 31.5),
      vel: new THREE.Vector3(),
      yaw: Math.PI,
      gravDir: -1,
      visualRoll: 0,
      grounded: true,
      coyoteTimer: PHYS.coyoteTime,
      jumpBufferTimer: 0,
      walkPhase: 0,
      speedRatio: 0,
      expr: "neutral",
      exprTimer: 0,
      squash: 0,
      checkpointId: "CP1",
    };
  }

  private showToast(msg: string, sec = 2.0): void {
    this.toastText = msg;
    this.toastTimer = sec;
  }

  private saveProgress(cp: Level2CheckpointId, nextState?: Level2State): void {
    this.save.checkpoint = cp;
    this.save.state = nextState ?? this.state;
    this.save.playerHp = this.playerHp;
    this.save.coreRecovered = this.hasCore;
    this.save.bossDefeated = this.boss.action === "defeated";
    this.save.thiefDefeated = this.thiefCombat.action === "defeated";
    if (cp === "CP8") {
      this.save.level3Unlocked = true;
      if (this.save.bestTimeSec === null || this.elapsedSec < this.save.bestTimeSec) {
        this.save.bestTimeSec = Math.round(this.elapsedSec);
      }
    }
    persistLevel2Save(this.save);
  }

  private setActiveWorld(world: "town" | "tunnel" | "bunker"): void {
    this.town.root.visible = world === "town";
    this.tunnel.root.visible = world === "tunnel";
    this.bunker.root.visible = world === "bunker";
  }

  /** Start fresh from Level 2 Opening Intro (exiting the Ancient Tower into Town). */
  startFresh(): void {
    this.elapsedSec = 0;
    this.chaseHitsTaken = 0;
    this.bossRetries = 0;
    this.hasCore = false;
    this.coreDropped = false;
    this.coreInMachine = true;
    this.wellOpen = false;
    this.elevatorPowered = false;
    this.elevatorLiftY = 0;
    this.gravityBeamAge = -1;
    this.shatteredObsIds.clear();
    this.hitObsIds.clear();
    this.thiefCombat = createThiefCombatState();
    this.boss = createBossState();
    this.enterState("LEVEL2_INTRO");
  }

  /** Jump cleanly to any Level 2 state (used by checkpoints, menu, or ?level2At= verification). */
  enterState(next: Level2State, opts?: { zone?: number; fromCheckpoint?: Level2CheckpointId }): void {
    this.state = next;
    this.stateT = 0;
    this.alertPrompt = null;
    this.invulnTimer = 0.6;
    this.hitstopTimer = 0;
    this.shakeTrauma = 0;
    this.attackVisualTimer = 0;
    this.gravityPulseActiveTimer = 0;

    switch (next) {
      case "LEVEL2_INTRO":
        this.setActiveWorld("town");
        this.coreInMachine = true;
        this.wellOpen = false;
        this.hasCore = false;
        this.player.pos.set(0, 0, 31.5);
        this.player.vel.set(0, 0, 0);
        this.player.yaw = Math.PI;
        this.camYaw = 0;
        this.camPitch = 0.25;
        this.thiefPos.copy(this.town.rooftopPerchPos);
        this.thief.group.visible = false;
        break;

      case "TOWN_EXPLORE":
        this.setActiveWorld("town");
        this.coreInMachine = true;
        this.wellOpen = false;
        this.playerMaxHp = 5;
        this.playerHp = 5;
        this.player.pos.set(0, 0, 29.5);
        this.player.vel.set(0, 0, 0);
        this.player.yaw = Math.PI;
        this.camYaw = 0;
        this.camPitch = 0.26;
        this.camPos.set(0, 3.4, 35.5);
        this.camLook.set(0, 1.4, 24.5);
        this.thief.group.visible = false;
        break;

      case "THEFT_CUTSCENE":
        this.setActiveWorld("town");
        this.coreInMachine = true;
        this.wellOpen = false;
        this.player.pos.set(0, 0, 22.8);
        this.player.vel.set(0, 0, 0);
        this.player.yaw = Math.PI;
        this.thiefPos.copy(this.town.rooftopPerchPos);
        this.thief.group.visible = true;
        this.save.theftSeen = true;
        break;

      case "TOWN_CHASE":
        this.setActiveWorld("town");
        this.coreInMachine = false;
        this.wellOpen = false;
        this.playerMaxHp = 5;
        this.playerHp = 5;
        this.player.pos.set(0, 0, 21.8);
        this.player.vel.set(0, 0, 0);
        this.player.yaw = Math.PI * 0.78;
        this.camYaw = -0.35;
        this.camPitch = 0.28;
        this.camPos.set(-2.5, 3.6, 26.8);
        this.camLook.set(2.5, 1.4, 16.5);
        this.thiefPos.set(3.2, 0, 14.5);
        this.thiefWaypointIdx = 1;
        this.thiefWaitingAtWell = false;
        this.thief.group.visible = true;
        this.saveProgress("CP1", "TOWN_CHASE");
        this.showToast("Checkpoint CP1 · Catch the Thief!", 2.2);
        break;

      case "HOLE_JUMP":
        this.setActiveWorld("town");
        this.wellOpen = true;
        this.thief.group.visible = false;
        this.player.pos.set(this.town.wellPos.x, 0.2, this.town.wellPos.z + 1.8);
        this.player.vel.set(0, 0, 0);
        break;

      case "SLIDE_CHASE": {
        this.setActiveWorld("tunnel");
        let startDist = 0;
        if (opts?.fromCheckpoint && opts.fromCheckpoint in CHASE_CHECKPOINT_DISTANCES) {
          startDist = CHASE_CHECKPOINT_DISTANCES[opts.fromCheckpoint as keyof typeof CHASE_CHECKPOINT_DISTANCES];
        } else if (opts?.zone === 2) {
          startDist = CHASE_CHECKPOINT_DISTANCES.CP2;
        } else if (opts?.zone === 3) {
          startDist = CHASE_CHECKPOINT_DISTANCES.CP3;
        } else if (opts?.zone === 4) {
          startDist = CHASE_CHECKPOINT_DISTANCES.CP4;
        }
        this.slideDist = startDist;
        this.slideSpeed = getTargetSlideSpeed(startDist);
        this.slideLateralX = 0;
        this.slideJumpY = 0;
        this.slideJumpVel = 0;
        this.slideDuckTimer = 0;
        this.slideMudTimer = 0;
        this.slideThiefDist = startDist + 11.0;
        this.playerMaxHp = 3; // PRD: 3-hit health system during chase
        this.playerHp = 3;
        this.hitObsIds.clear();
        this.shatteredObsIds.clear();
        this.thief.group.visible = true;
        this.coreInMachine = false;
        const cp = getCheckpointForDistance(startDist);
        this.saveProgress(cp, "SLIDE_CHASE");
        break;
      }

      case "BUNKER_ENTRY":
        this.setActiveWorld("bunker");
        this.player.pos.set(0, 0, 6.2);
        this.player.vel.set(0, 0, 0);
        this.player.yaw = Math.PI;
        this.thiefPos.set(0, 0, -6.2);
        this.thief.group.visible = true;
        this.saveProgress("CP5", "THIEF_COMBAT");
        this.showToast("Checkpoint CP5 · Underground Bunker", 2.0);
        break;

      case "THIEF_COMBAT":
        this.setActiveWorld("bunker");
        this.playerMaxHp = 5;
        this.playerHp = 5;
        this.player.pos.set(0, 0, 5.8);
        this.player.vel.set(0, 0, 0);
        this.player.yaw = Math.PI;
        this.camYaw = 0;
        this.camPitch = 0.3;
        this.camPos.set(0, 4.4, 12.2);
        this.camLook.set(0, 1.3, 0);
        this.thiefCombat = createThiefCombatState();
        this.thief.group.visible = true;
        this.saveProgress("CP5", "THIEF_COMBAT");
        break;

      case "BOSS_INTRO":
        this.setActiveWorld("bunker");
        this.player.pos.set(0, 0, 6.4);
        this.player.vel.set(0, 0, 0);
        this.player.yaw = Math.PI;
        this.thiefCombat.action = "defeated";
        this.thiefCombat.x = -3.4;
        this.thiefCombat.z = -1.5;
        this.thief.group.visible = true;
        this.boss = createBossState();
        this.boss.x = 0;
        this.boss.z = -14.2;
        sound.playAlarm();
        break;

      case "BOSS_COMBAT":
        this.setActiveWorld("bunker");
        this.playerMaxHp = 5;
        this.playerHp = 5;
        this.player.pos.set(0, 0, 4.8);
        this.player.vel.set(0, 0, 0);
        this.player.yaw = Math.PI;
        this.camYaw = 0;
        this.camPitch = 0.34;
        this.camPos.set(0, 4.8, 10.8);
        this.camLook.set(0, 1.8, -2.5);
        this.boss = createBossState();
        this.thiefCombat.action = "defeated";
        this.thiefCombat.x = -9.6;
        this.thiefCombat.z = 5.4;
        this.thief.group.visible = true;
        this.save.bossIntroSeen = true;
        this.saveProgress("CP6", "BOSS_COMBAT");
        this.showToast("Checkpoint CP6 · The Burrow Guardian", 2.2);
        break;

      case "CORE_RECOVERY":
        this.setActiveWorld("bunker");
        this.boss.action = "defeated";
        this.boss.hp = 0;
        this.boss.x = 0;
        this.boss.z = -6.8;
        this.coreDropped = true;
        this.hasCore = false;
        this.elevatorPowered = false;
        this.elevatorLiftY = 0;
        this.player.pos.set(0, 0, 4.8);
        this.player.vel.set(0, 0, 0);
        this.player.yaw = Math.PI;
        this.camYaw = 0;
        this.camPitch = 0.28;
        this.thief.group.visible = true;
        this.saveProgress("CP7", "CORE_RECOVERY");
        this.showToast("Checkpoint CP7 · Recover the Core!", 2.2);
        break;

      case "ELEVATOR_ESCAPE":
        this.setActiveWorld("bunker");
        this.hasCore = true;
        this.coreDropped = false;
        this.elevatorPowered = true;
        this.elevatorLiftY = 0;
        this.player.pos.set(this.bunker.elevatorCabinPos.x, 0.2, this.bunker.elevatorCabinPos.z);
        this.player.yaw = 0.7;
        this.thief.group.visible = false;
        sound.playTowerCutscene();
        break;

      case "LEVEL2_COMPLETE":
        this.setActiveWorld("town");
        this.hasCore = true;
        this.coreInMachine = false;
        this.player.pos.set(this.town.elevatorPos.x + 2.4, 0, this.town.elevatorPos.z + 1.0);
        this.player.yaw = Math.PI;
        this.thief.group.visible = false;
        this.saveProgress("CP8", "LEVEL2_COMPLETE");
        sound.playVictory();
        break;
    }
  }

  respawnAtLatestCheckpoint(): void {
    const cp = this.save.checkpoint;
    if (cp === "CP2" || cp === "CP3" || cp === "CP4") {
      this.enterState("SLIDE_CHASE", { fromCheckpoint: cp });
      this.showToast(`Respawned at ${cp}`, 1.6);
    } else if (cp === "CP6") {
      this.bossRetries++;
      this.enterState("BOSS_COMBAT");
      this.showToast("Boss Retry — Full Health!", 1.8);
    } else {
      this.enterState(getResumeStateForCheckpoint(cp));
      this.showToast(`Checkpoint ${cp}`, 1.6);
    }
  }

  skipActiveCinematic(): void {
    if (this.state === "LEVEL2_INTRO") this.enterState("TOWN_EXPLORE");
    else if (this.state === "THEFT_CUTSCENE") this.enterState("TOWN_CHASE");
    else if (this.state === "HOLE_JUMP") this.enterState("SLIDE_CHASE");
    else if (this.state === "BUNKER_ENTRY") this.enterState("THIEF_COMBAT");
    else if (this.state === "BOSS_INTRO") this.enterState("BOSS_COMBAT");
    else if (this.state === "ELEVATOR_ESCAPE") this.enterState("LEVEL2_COMPLETE");
  }

  private triggerGravityPulse(): void {
    if (this.gravityPulseCooldown > 0) return;
    this.gravityPulseCooldown = 2.6;
    this.gravityPulseActiveTimer = 0.55;
    sound.playGravityPulse();
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.32);

    if (this.state === "BOSS_COMBAT") {
      // Check if near either Gravity Device OR trigger contextual counterattack when Boss is central!
      const nearDevice = this.bunker.gravityDevicePositions.some(
        (p) => Math.hypot(this.player.pos.x - p.x, this.player.pos.z - p.z) < 4.8,
      );
      if ((nearDevice || isBossInCentralArena(this.boss)) && triggerGravityDeviceOnBoss(this.boss)) {
        this.gravityBeamAge = 0;
        this.hitstopTimer = 0.06;
        this.shakeTrauma = 0.55;
        this.showToast("Gravity Device Activated! Strike the Core!", 2.2);
      } else {
        // Still deals a short-range kinetic burst if near the Boss
        const hit = applyPlayerHitToBoss(this.boss, this.player.pos, true);
        if (hit.dealt > 0) {
          this.hitstopTimer = 0.045;
          if (hit.defeated) {
            sound.playVictory();
            this.enterState("CORE_RECOVERY");
          }
        }
      }
    } else if (this.state === "THIEF_COMBAT") {
      const landed = applyPlayerHitToThief(this.thiefCombat, this.player.pos);
      if (landed) {
        this.hitstopTimer = 0.05;
        sound.playAttack();
        if (this.thiefCombat.action === "defeated") {
          this.enterState("BOSS_INTRO");
        }
      }
    }
  }

  private damagePlayer(amount: number): void {
    if (this.invulnTimer > 0) return;
    this.playerHp = Math.max(0, this.playerHp - amount);
    this.invulnTimer = 1.05;
    this.hitstopTimer = 0.055;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.52);
    this.player.expr = "shock";
    this.player.exprTimer = 0.85;
    sound.playHurt();

    if (this.state === "SLIDE_CHASE") {
      this.chaseHitsTaken++;
      if (this.playerHp <= 0) {
        this.chaseRespawnFlash = 0.5;
        const cp = getCheckpointForDistance(this.slideDist);
        this.enterState("SLIDE_CHASE", { fromCheckpoint: cp });
        this.showToast(`Retry from ${cp}`, 1.6);
      }
    } else if (this.state === "THIEF_COMBAT" && this.playerHp <= 0) {
      this.enterState("THIEF_COMBAT");
      this.showToast("Thief Encounter Restarted", 1.6);
    } else if (this.state === "BOSS_COMBAT" && this.playerHp <= 0) {
      this.bossRetries++;
      this.enterState("BOSS_COMBAT");
      this.showToast("Boss Checkpoint Restored — Full Health!", 1.8);
    }
  }

  update(
    dt: number,
    totalTime: number,
    input: InputState,
    camera: THREE.PerspectiveCamera,
    fps: number,
    isPaused: boolean,
  ): Level2FrameOutput {
    const rawDt = isPaused ? 0 : dt;
    if (!isPaused && this.state !== "LEVEL2_COMPLETE") {
      this.elapsedSec += rawDt;
    }

    // Real-time decay of VFX & hitstop
    this.shakeTrauma = Math.max(0, this.shakeTrauma - rawDt * 1.9);
    this.toastTimer = Math.max(0, this.toastTimer - rawDt);
    if (this.toastTimer <= 0) this.toastText = null;
    this.chaseRespawnFlash = Math.max(0, this.chaseRespawnFlash - rawDt);
    this.attackVisualTimer = Math.max(0, this.attackVisualTimer - rawDt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
    }
    const simDt = this.hitstopTimer > 0 ? 0 : rawDt;

    this.stateT += simDt;
    this.invulnTimer = Math.max(0, this.invulnTimer - simDt);
    this.attackCooldown = Math.max(0, this.attackCooldown - simDt);
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - simDt);
    this.dodgeTimer = Math.max(0, this.dodgeTimer - simDt);
    this.gravityPulseCooldown = Math.max(0, this.gravityPulseCooldown - simDt);
    this.gravityPulseActiveTimer = Math.max(0, this.gravityPulseActiveTimer - simDt);
    if (this.gravityBeamAge >= 0) {
      this.gravityBeamAge += simDt;
      if (this.gravityBeamAge > 4.4) this.gravityBeamAge = -1;
    }

    // Handle Gravity Pulse press during active gameplay
    if (input.gravityPulsePressed && (this.state === "SLIDE_CHASE" || this.state === "BOSS_COMBAT" || this.state === "THIEF_COMBAT")) {
      this.triggerGravityPulse();
    }

    let activePreset: StylePreset = STYLE_PRESETS.day;
    let subtitle: string | null = null;
    let dialogueSpeaker: string | null = null;
    let dialogueText: string | null = null;
    let objective = "Explore the Town";
    let hint: string | null = null;
    let nearbyInter: HudSnapshot["nearbyInteractable"] = null;
    let hudMode: Level2HudMode = "explore";
    let heroMode: BodyMode = "stand";
    let heroExpr = this.player.expr;
    let heroSquash = this.player.squash;
    let heroTilt = 0;
    let thiefMode: BodyMode = "stand";
    let thiefExpr = "smirk";
    let thiefTilt = 0;
    let thiefSquash = 0;
    let targetFov = 48;
    let bossVisible = false;
    let bossGateOpen = false;
    let bunkerAlarm = false;
    let townAlarmRed = false;
    let enemyName: string | null = null;
    let enemyHp = 0;
    let enemyMaxHp = 0;
    let enemyPhase = 1;
    let enemyStaggered = false;
    let gravityPulseRecommended = false;
    this.alertPrompt = null;

    // =========================================================================
    // STATE MACHINE EXECUTION
    // =========================================================================
    if (this.state === "LEVEL2_INTRO") {
      hudMode = "cinematic";
      activePreset = STYLE_PRESETS.day;
      // 4.5s sweeping camera exiting the Ancient Tower revealing the lively Ground-Level Town
      const k = Math.min(1, this.stateT / 4.5);
      const sm = k * k * (3 - 2 * k);
      this.player.pos.set(0, 0, 33.5 - sm * 4.0);
      this.player.yaw = Math.PI;
      heroMode = k < 0.88 ? "walk" : "stand";
      this.player.walkPhase += simDt * 1.4;
      subtitle = "Beyond the Ancient Tower lies Oakhaven — where the Gravity Stabilizer Core keeps the valley steady.";
      this.camPos.set(Math.sin(sm * 0.8) * 5.2, 6.2 - sm * 2.6, 38.5 - sm * 3.5);
      this.camLook.set(0, 2.2 - sm * 0.6, 16.5 - sm * 6.0);
      if (this.stateT >= 4.6) {
        this.enterState("TOWN_EXPLORE");
      }
    } else if (this.state === "TOWN_EXPLORE") {
      hudMode = "explore";
      activePreset = STYLE_PRESETS.day;
      objective = "Inspect the Gravity Stabilizer Core";
      hint = "Follow the stone road to the glowing Core Machine in Town Square";

      this.camYaw += input.camDeltaYaw;
      this.camPitch = Math.max(-0.1, Math.min(0.85, this.camPitch + input.camDeltaPitch));
      stepPlayerPhysics(
        this.player,
        input,
        this.camYaw,
        this.town.colliders,
        simDt,
        () => sound.playLand(),
        () => sound.playJump(),
      );
      if (this.player.grounded && this.player.speedRatio > 0.12) {
        sound.playStep(this.player.speedRatio > 0.65);
      }
      heroMode = !this.player.grounded ? "shock" : this.player.speedRatio > 0.12 ? "walk" : "stand";
      heroTilt = this.player.speedRatio * 6;
      this.updateThirdPersonCam(simDt, this.town.camBlockers, 5.8, 1.35);

      const dCore = Math.hypot(
        this.player.pos.x - this.town.coreMachinePos.x,
        this.player.pos.z - this.town.coreMachinePos.z,
      );
      if (dCore < 6.4) {
        this.enterState("THEFT_CUTSCENE");
      }
    } else if (this.state === "THEFT_CUTSCENE") {
      // PRD 2.2: Opening Theft Cutscene (~11s snappy playable pacing)
      hudMode = "cinematic";
      activePreset = STYLE_PRESETS.day;
      this.thief.group.visible = true;
      heroExpr = "gasp";
      if (this.stateT < 2.2) {
        // 0..2.2s: Hero admires glowing Core Machine; Masked Thief perches on rooftop
        const t = this.stateT / 2.2;
        this.thiefPos.copy(this.town.rooftopPerchPos);
        this.thiefYaw = Math.atan2(-this.thiefPos.x, this.town.coreMachinePos.z - this.thiefPos.z);
        subtitle = "The Gravity Stabilizer Core hums inside the town machine...";
        this.camPos.set(-3.8 + t * 5.2, 2.8 + t * 2.2, 22.8 - t * 2.5);
        this.camLook.set(t * 5.5, 2.2 + t * 2.1, 17.5);
      } else if (this.stateT < 4.6) {
        // 2.2..4.6s: Thief leaps dramatically off rooftop down to the Core Machine!
        const t = (this.stateT - 2.2) / 2.4;
        this.thiefPos.lerpVectors(this.town.rooftopPerchPos, new THREE.Vector3(0.4, 0, 18.0), t);
        this.thiefPos.y += Math.sin(t * Math.PI) * 2.6;
        thiefMode = t < 0.85 ? "shock" : "stand";
        subtitle = "A masked thief drops from the rooftops!";
        this.camPos.set(4.5, 3.6, 23.2);
        this.camLook.copy(this.thiefPos).add(new THREE.Vector3(0, 1.2, 0));
      } else if (this.stateT < 7.6) {
        // 4.6..7.6s: Thief yanks out the Core, laughs & taunts Player!
        this.coreInMachine = false;
        this.thiefPos.set(0.6, 0, 17.8);
        this.thiefYaw = 0; // faces player
        thiefMode = "point";
        thiefExpr = "smirk";
        heroMode = "shock";
        dialogueSpeaker = "Masked Thief";
        dialogueText = "Too slow! You'll never get this back!";
        subtitle = 'Thief: "Too slow! You\'ll never get this back!"';
        this.camPos.set(2.2, 2.2, 21.8);
        this.camLook.set(0.4, 1.45, 17.8);
      } else {
        // 7.6..9.6s: Thief sprints away toward East Market Lane!
        const t = Math.min(1, (this.stateT - 7.6) / 2.0);
        this.thiefPos.set(0.6 + t * 5.5, 0, 17.8 - t * 4.5);
        this.thiefYaw = Math.atan2(5.5, -4.5);
        thiefMode = "walk";
        thiefTilt = 9;
        this.camPos.set(-1.5, 3.4, 24.5);
        this.camLook.set(2.5, 1.4, 15.5);
        if (this.stateT >= 9.6) {
          this.enterState("TOWN_CHASE");
        }
      }
    } else if (this.state === "TOWN_CHASE") {
      hudMode = "explore";
      activePreset = STYLE_PRESETS.day;
      objective = "Catch the Thief before he escapes!";
      hint = "Sprint after the Thief, jump the fallen market cart, and follow him into the Abandoned Well";
      this.thief.group.visible = true;

      this.camYaw += input.camDeltaYaw;
      this.camPitch = Math.max(-0.1, Math.min(0.85, this.camPitch + input.camDeltaPitch));
      stepPlayerPhysics(
        this.player,
        input,
        this.camYaw,
        this.town.colliders,
        simDt,
        () => sound.playLand(),
        () => sound.playJump(),
      );
      if (this.player.grounded && this.player.speedRatio > 0.12) {
        sound.playStep(this.player.speedRatio > 0.65);
      }
      heroMode = !this.player.grounded ? "shock" : this.player.speedRatio > 0.12 ? "walk" : "stand";
      heroTilt = this.player.speedRatio * 6.5;
      this.updateThirdPersonCam(simDt, this.town.camBlockers, 5.8, 1.35);

      // Scripted Thief Pursuit AI (keeps fair lead; jumps fallen cart; waits at Abandoned Well if player falls behind!)
      const waypoints = this.town.chaseWaypoints;
      if (this.thiefWaypointIdx < waypoints.length) {
        const target = waypoints[this.thiefWaypointIdx];
        const dx = target.x - this.thiefPos.x;
        const dz = target.z - this.thiefPos.z;
        const dWp = Math.hypot(dx, dz);
        const dPlayerToThief = Math.hypot(this.player.pos.x - this.thiefPos.x, this.player.pos.z - this.thiefPos.z);
        // Rubber-band gently so Thief stays visible ahead (never loses player)
        const thiefSpd = dPlayerToThief > 14 ? 4.2 : dPlayerToThief < 6 ? 8.2 : 6.6;
        if (dWp < 0.7) {
          this.thiefWaypointIdx++;
        } else {
          this.thiefPos.x += (dx / dWp) * thiefSpd * simDt;
          this.thiefPos.z += (dz / dWp) * thiefSpd * simDt;
          this.thiefYaw = Math.atan2(dx, dz);
          // Jump cleanly over the fallen market cart at (22.8, 0, -5.5)!
          const dCart = Math.hypot(this.thiefPos.x - 22.8, this.thiefPos.z + 5.5);
          this.thiefPos.y = dCart < 2.2 ? Math.cos((dCart / 2.2) * (Math.PI / 2)) * 1.55 : 0;
          thiefMode = this.thiefPos.y > 0.2 ? "shock" : "walk";
          thiefTilt = 8;
        }
      } else {
        // Reached Abandoned Well! Opens hatch and waits briefly until player gets close, then leaps down!
        this.wellOpen = true;
        this.thiefWaitingAtWell = true;
        this.thiefPos.set(this.town.wellPos.x, 0.2, this.town.wellPos.z + 1.9);
        this.thiefYaw = Math.atan2(this.player.pos.x - this.thiefPos.x, this.player.pos.z - this.thiefPos.z);
        thiefMode = "point";
        thiefExpr = "smirk";
      }

      const dWell = Math.hypot(this.player.pos.x - this.town.wellPos.x, this.player.pos.z - this.town.wellPos.z);
      if (dWell < 5.5 && this.thiefWaitingAtWell) {
        nearbyInter = { id: "jump_well", label: "Jump Into Well", kind: "level2_action" };
        if (dWell < 2.55 || input.interactPressed) {
          sound.playJump();
          this.enterState("HOLE_JUMP");
        }
      }
    } else if (this.state === "HOLE_JUMP") {
      // PRD: 4.5s dramatic transition jumping down the Abandoned Well into the Earth Tunnel
      hudMode = "cinematic";
      activePreset = STYLE_PRESETS.day;
      this.wellOpen = true;
      const t = Math.min(1, this.stateT / 3.4);
      subtitle = "The Thief plunges into the underground tunnel — you leap right after him!";
      this.player.pos.set(
        this.town.wellPos.x,
        Math.sin(Math.min(1, t * 1.4) * Math.PI) * 1.9 - Math.max(0, t - 0.4) * 9.5,
        this.town.wellPos.z + (1 - Math.min(1, t * 1.6)) * 1.8,
      );
      heroMode = "shock";
      heroExpr = "gasp";
      this.camPos.set(this.town.wellPos.x - 2.6, 4.6 - t * 2.2, this.town.wellPos.z + 5.2 - t * 2.4);
      this.camLook.set(this.town.wellPos.x, Math.max(-2.5, this.player.pos.y), this.town.wellPos.z);
      if (this.stateT >= 3.4) {
        this.enterState("SLIDE_CHASE");
      }
    } else if (this.state === "SLIDE_CHASE") {
      // =========================================================================
      // SCENE B — UNDERGROUND SLIDING CHASE (24 OBSTACLES ACROSS 4 ZONES)
      // =========================================================================
      hudMode = "chase";
      const zone = getZoneForDistance(this.slideDist);
      activePreset =
        zone === "earth_tunnel"
          ? blendStylePresets(STYLE_PRESETS.golden, STYLE_PRESETS.chamber, 0.35)
          : zone === "insect_nest"
            ? blendStylePresets(STYLE_PRESETS.glade, STYLE_PRESETS.chamber, 0.5)
            : zone === "crystal_cavern"
              ? STYLE_PRESETS.chamber
              : blendStylePresets(STYLE_PRESETS.chamber, STYLE_PRESETS.cataclysm, 0.35);

      objective = `Pursue the Thief · ${ZONE_LABELS[zone]}`;

      // Forward sliding speed (7 -> 9-11 -> 13 m/s) with brief mud slow
      const targetSpd = getTargetSlideSpeed(this.slideDist) * (this.slideMudTimer > 0 ? 0.72 : 1.0);
      this.slideMudTimer = Math.max(0, this.slideMudTimer - simDt);
      this.slideSpeed += (targetSpd - this.slideSpeed) * Math.min(1, simDt * 3.5);
      this.slideDist += this.slideSpeed * simDt;

      // Lateral steering (5.6 m/s smooth responsive lane control)
      const steer = input.moveX;
      this.slideLateralX += steer * 5.8 * simDt;
      this.slideLateralX = Math.max(-TUNNEL_HALF_WIDTH + 0.55, Math.min(TUNNEL_HALF_WIDTH - 0.55, this.slideLateralX));

      // Jump (approx 0.65s air arc)
      if (input.jumpPressed && this.slideJumpY <= 0.02) {
        this.slideJumpVel = 7.8;
        this.slideDuckTimer = 0;
        sound.playJump();
      }
      if (this.slideJumpY > 0 || this.slideJumpVel > 0) {
        this.slideJumpY += this.slideJumpVel * simDt;
        this.slideJumpVel -= 24.0 * simDt;
        if (this.slideJumpY <= 0) {
          this.slideJumpY = 0;
          this.slideJumpVel = 0;
          sound.playLand();
        }
      }

      // Duck (hold S/Down/Duck button or tap for 0.7s slide crouch)
      if (input.duckHeld || input.moveY < -0.5) {
        this.slideDuckTimer = Math.max(this.slideDuckTimer, 0.22);
      }
      if (this.slideDuckTimer > 0) {
        this.slideDuckTimer = Math.max(0, this.slideDuckTimer - simDt);
      }
      const isDucking = this.slideDuckTimer > 0 && this.slideJumpY <= 0.05;

      // Checkpoint advancement (CP2 after Obs 6, CP3 after Obs 12, CP4 after Obs 18)
      const newCp = getCheckpointForDistance(this.slideDist);
      if (newCp !== this.save.checkpoint && (newCp === "CP2" || newCp === "CP3" || newCp === "CP4")) {
        this.saveProgress(newCp, "SLIDE_CHASE");
        sound.playCheckpoint();
        this.showToast(`Checkpoint ${newCp} · ${ZONE_LABELS[zone]}`, 2.0);
      }

      // Upcoming obstacle warning cue & fair collision evaluation across all 24 encounters
      const playerSlidePose = {
        distance: this.slideDist,
        lateralX: this.slideLateralX,
        jumpY: this.slideJumpY,
        ducking: isDucking,
        pulseActive: this.gravityPulseActiveTimer > 0,
      };

      for (const obs of LEVEL2_OBSTACLES) {
        const ahead = obs.distance - this.slideDist;
        if (ahead > 0 && ahead < obs.warningSeconds * this.slideSpeed) {
          if (obs.type === "crystal_barrier" && !this.shatteredObsIds.has(obs.id)) {
            this.alertPrompt = "CRYSTAL BARRIER — USE GRAVITY PULSE!";
            gravityPulseRecommended = true;
          } else if (obs.avoidance.includes("duck") && !obs.avoidance.includes("left") && !obs.avoidance.includes("right")) {
            this.alertPrompt = `LOW ${obs.name.toUpperCase()} — DUCK!`;
          } else if (obs.avoidance.length === 1 && obs.avoidance[0] === "jump") {
            this.alertPrompt = `${obs.name.toUpperCase()} — JUMP!`;
          }
        }
        const res = evaluateObstacleInteraction(obs, playerSlidePose, totalTime, this.shatteredObsIds.has(obs.id));
        if (res.shatteredBarrier) {
          this.shatteredObsIds.add(obs.id);
          this.hitstopTimer = 0.06;
          this.shakeTrauma = 0.45;
          this.showToast("Crystal Barrier Shattered!", 1.5);
        }
        if (res.mudSlow) {
          this.slideMudTimer = 0.45;
        }
        if (res.hit && !this.hitObsIds.has(obs.id)) {
          this.hitObsIds.add(obs.id);
          this.damagePlayer(obs.damage);
        }
      }

      // Position Player on Curved Tunnel Frame
      const pFrame = sampleTunnelFrame(this.slideDist);
      this.player.pos.set(
        pFrame.pos[0] + pFrame.right[0] * this.slideLateralX + pFrame.up[0] * this.slideJumpY,
        pFrame.pos[1] + pFrame.right[1] * this.slideLateralX + pFrame.up[1] * this.slideJumpY,
        pFrame.pos[2] + pFrame.right[2] * this.slideLateralX + pFrame.up[2] * this.slideJumpY,
      );
      this.player.yaw = Math.atan2(pFrame.forward[0], pFrame.forward[2]);
      this.player.grounded = this.slideJumpY <= 0.05;
      heroMode = this.slideJumpY > 0.15 ? "shock" : "walk";
      heroSquash = isDucking ? -0.42 : 0;
      heroTilt = steer * 11;
      heroExpr = isDucking ? "scowl" : "determined";

      // Deterministic Thief ahead on the spline (closes gap near Obs 23 stumble!)
      const targetLead = this.slideDist > 518 ? 6.5 : 10.5;
      this.slideThiefDist += (this.slideDist + targetLead - this.slideThiefDist) * Math.min(1, simDt * 3.0);
      const tFrame = sampleTunnelFrame(this.slideThiefDist);
      const tPose = evaluateThiefOnTunnel(this.slideThiefDist, totalTime);
      this.thiefPos.set(
        tFrame.pos[0] + tFrame.right[0] * tPose.lateralX + tFrame.up[0] * tPose.jumpY,
        tFrame.pos[1] + tFrame.right[1] * tPose.lateralX + tFrame.up[1] * tPose.jumpY,
        tFrame.pos[2] + tFrame.right[2] * tPose.lateralX + tFrame.up[2] * tPose.jumpY,
      );
      this.thiefYaw = Math.atan2(tFrame.forward[0], tFrame.forward[2]);
      thiefMode = tPose.anim === "jumping_obstacle" ? "shock" : tPose.anim === "looking_backward" ? "point" : "walk";
      thiefSquash = tPose.ducking ? -0.42 : 0;
      thiefTilt = tPose.anim === "sliding_left" ? -10 : tPose.anim === "sliding_right" ? 10 : 0;

      // Predictive Chase Camera: elevated, follows tunnel curvature with smooth banking & speed FOV!
      const lookFrame = sampleTunnelFrame(this.slideDist + 11.0);
      this.desiredCamPos.set(
        pFrame.pos[0] - pFrame.forward[0] * 6.0 + pFrame.right[0] * (this.slideLateralX * 0.55) + pFrame.up[0] * 2.65,
        pFrame.pos[1] - pFrame.forward[1] * 6.0 + pFrame.right[1] * (this.slideLateralX * 0.55) + pFrame.up[1] * 2.65,
        pFrame.pos[2] - pFrame.forward[2] * 6.0 + pFrame.right[2] * (this.slideLateralX * 0.55) + pFrame.up[2] * 2.65,
      );
      this.desiredCamLook.set(
        lookFrame.pos[0] + lookFrame.right[0] * (this.slideLateralX * 0.35) + lookFrame.up[0] * 1.1,
        lookFrame.pos[1] + lookFrame.right[1] * (this.slideLateralX * 0.35) + lookFrame.up[1] * 1.1,
        lookFrame.pos[2] + lookFrame.right[2] * (this.slideLateralX * 0.35) + lookFrame.up[2] * 1.1,
      );
      this.camPos.lerp(this.desiredCamPos, Math.min(1, simDt * 9.0 + (this.stateT < 0.05 ? 1 : 0)));
      this.camLook.lerp(this.desiredCamLook, Math.min(1, simDt * 11.0 + (this.stateT < 0.05 ? 1 : 0)));
      this.camBank += (pFrame.bankRad - this.camBank) * Math.min(1, simDt * 6.0);
      targetFov = 50 + ((this.slideSpeed - 7.4) / 5.6) * 9.5;

      // Update tunnel animated obstacles
      this.tunnel.update(totalTime, this.slideDist, this.shatteredObsIds);

      // End of 24-Obstacle Chase -> Land in Underground Bunker!
      if (this.slideDist >= TUNNEL_LENGTH) {
        sound.playLand();
        this.enterState("BUNKER_ENTRY");
      }
    } else if (this.state === "BUNKER_ENTRY") {
      hudMode = "cinematic";
      activePreset = STYLE_PRESETS.chamber;
      this.thief.group.visible = true;
      const t = Math.min(1, this.stateT / 3.4);
      this.player.pos.set(0, 0, 7.0 - t * 1.2);
      this.thiefPos.set(0, 0, -5.8 - t * 3.8);
      this.thiefYaw = t > 0.55 ? 0 : Math.PI;
      thiefMode = t > 0.55 ? "shock" : "walk";
      thiefExpr = t > 0.55 ? "gasp" : "scowl";
      dialogueSpeaker = "Masked Thief";
      dialogueText = "Locked?! Fine — you want the Core, come take it!";
      subtitle = 'Thief: "Locked?! Fine — you want the Core, come take it!"';
      this.camPos.set(3.8 - t * 3.8, 3.6, 10.5 - t * 1.2);
      this.camLook.set(0, 1.5, -4.5);
      if (this.stateT >= 3.4) {
        this.enterState("THIEF_COMBAT");
      }
    } else if (this.state === "THIEF_COMBAT") {
      // =========================================================================
      // SCENE C — THIEF CONFRONTATION (3 HITS TO STAGGER & DEFEAT)
      // =========================================================================
      hudMode = "combat";
      activePreset = STYLE_PRESETS.chamber;
      objective = "Defeat the Masked Thief";
      hint = "Dodge his lunge and land 3 strikes to recover the Core";
      enemyName = "Masked Thief";
      enemyHp = this.thiefCombat.hp;
      enemyMaxHp = this.thiefCombat.maxHp;
      enemyStaggered = this.thiefCombat.action === "staggered";

      this.stepArenaPlayer(simDt, input);
      const ev = stepThiefCombat(this.thiefCombat, this.player.pos, this.dodgeTimer > 0, simDt);
      if (ev.telegraphLabel) this.alertPrompt = ev.telegraphLabel;
      if (ev.playerHit) this.damagePlayer(1);

      if (input.attackPressed && this.attackCooldown <= 0) {
        this.attackCooldown = 0.42;
        this.attackVisualTimer = 0.22;
        sound.playAttack();
        if (applyPlayerHitToThief(this.thiefCombat, this.player.pos)) {
          this.hitstopTimer = 0.055;
          this.shakeTrauma = 0.35;
          if (this.thiefCombat.action === "defeated") {
            this.showToast("Thief Defeated!", 1.8);
            this.enterState("BOSS_INTRO");
          }
        }
      }

      this.thiefPos.set(this.thiefCombat.x, 0, this.thiefCombat.z);
      this.thiefYaw = this.thiefCombat.yaw;
      thiefMode =
        this.thiefCombat.action === "staggered"
          ? "shock"
          : this.thiefCombat.action === "lunge" || this.thiefCombat.action === "spin"
            ? "point"
            : "walk";
      thiefExpr = this.thiefCombat.action === "staggered" ? "gasp" : "scowl";

      heroMode = this.attackVisualTimer > 0 ? "point" : this.dodgeTimer > 0 ? "shock" : this.player.speedRatio > 0.1 ? "walk" : "stand";
      this.updateCombatCam(simDt, this.thiefPos);
    } else if (this.state === "BOSS_INTRO") {
      // PRD 8.3: Thief reveals he was hired -> Red Alarm -> Giant Boss Door opens -> Burrow Guardian emerges!
      hudMode = "cinematic";
      bunkerAlarm = this.stateT > 3.8;
      bossGateOpen = this.stateT > 4.6;
      bossVisible = this.stateT > 4.8;
      activePreset = bunkerAlarm ? blendStylePresets(STYLE_PRESETS.chamber, STYLE_PRESETS.cataclysm, 0.42) : STYLE_PRESETS.chamber;
      this.thiefPos.set(-3.4, 0, -1.5);
      thiefMode = "shock";
      thiefExpr = "gasp";
      thiefSquash = -0.35;

      if (this.stateT < 3.6) {
        dialogueSpeaker = "Masked Thief";
        dialogueText = "You don't understand... I wasn't stealing it for myself.";
        subtitle = 'Thief: "You don\'t understand... I wasn\'t stealing it for myself."';
        this.camPos.set(-0.5, 2.2, 4.2);
        this.camLook.set(-3.4, 1.0, -1.5);
      } else if (this.stateT < 5.6) {
        dialogueSpeaker = "Masked Thief";
        dialogueText = "He knows you're here.";
        subtitle = 'Thief: "He knows you\'re here."';
        this.shakeTrauma = 0.35;
        this.camPos.set(0, 3.2, 5.2);
        this.camLook.set(0, 3.2, -12.5);
      } else {
        const k = Math.min(1, (this.stateT - 5.6) / 3.4);
        this.boss.z = -14.2 + k * 7.8;
        this.boss.y = 0;
        this.boss.yaw = 0;
        subtitle = "THE BURROW GUARDIAN — Protector of the Underground Machinery!";
        this.camPos.set(Math.sin(k * 0.6) * 4.5, 3.4 + k * 1.4, 5.8 + k * 3.8);
        this.camLook.set(0, 2.4, this.boss.z);
        if (this.stateT >= 9.0) {
          this.enterState("BOSS_COMBAT");
        }
      }
    } else if (this.state === "BOSS_COMBAT") {
      // =========================================================================
      // SCENE D — FIRST VILLAIN: 3-PHASE BURROW GUARDIAN BOSS FIGHT
      // =========================================================================
      hudMode = "combat";
      bossVisible = true;
      bossGateOpen = true;
      bunkerAlarm = true;
      activePreset = blendStylePresets(STYLE_PRESETS.chamber, STYLE_PRESETS.cataclysm, 0.32);
      enemyName = "The Burrow Guardian";
      enemyHp = this.boss.hp;
      enemyMaxHp = this.boss.maxHp;
      enemyPhase = this.boss.phase;
      enemyStaggered = this.boss.action === "exposed" || this.boss.action === "levitated";
      gravityPulseRecommended = this.boss.phase === 3 && isBossInCentralArena(this.boss) && this.boss.gravityDeviceCooldown <= 0;

      objective =
        this.boss.phase === 1
          ? "Phase 1 · Dodge Heavy Slams & Strike Exposed Armor"
          : this.boss.phase === 2
            ? "Phase 2 · Avoid Underground Ambush & Falling Stones"
            : "Phase 3 · Lure Guardian to Center & Activate Gravity Device!";

      this.stepArenaPlayer(simDt, input);

      const prevAction = this.boss.action;
      const ev = stepBossCombat(this.boss, this.player.pos, this.dodgeTimer > 0, simDt);
      if (prevAction !== "slam" && this.boss.action === "slam") {
        sound.playBossSlam();
        this.shakeTrauma = 0.55;
      }
      if (ev.telegraphLabel) this.alertPrompt = ev.telegraphLabel;
      if (ev.playerHit) this.damagePlayer(1);
      if (ev.spawnFallingStone) {
        this.bunker.spawnFallingStone(ev.spawnFallingStone[0], ev.spawnFallingStone[1]);
      }

      // Check Phase 2 falling ceiling boulder impacts (pillars protect player!)
      for (const st of this.bunker.fallingStones) {
        if (st.active && st.y < 1.2 && st.age > 0.9 && st.age < 1.2) {
          const dStone = Math.hypot(this.player.pos.x - st.x, this.player.pos.z - st.z);
          if (dStone < 1.35 && this.dodgeTimer <= 0) {
            this.damagePlayer(1);
          }
        }
      }

      // Contextual Interact near Gravity Devices
      for (const dp of this.bunker.gravityDevicePositions) {
        if (Math.hypot(this.player.pos.x - dp.x, this.player.pos.z - dp.z) < 3.4) {
          nearbyInter = { id: "gravity_device", label: "Activate Gravity Device", kind: "level2_action" };
          if (input.interactPressed) {
            this.triggerGravityPulse();
          }
          break;
        }
      }

      // Player Melee Attack
      if (input.attackPressed && this.attackCooldown <= 0) {
        this.attackCooldown = 0.4;
        this.attackVisualTimer = 0.22;
        sound.playAttack();
        const hit = applyPlayerHitToBoss(this.boss, this.player.pos, false);
        if (hit.dealt > 0) {
          this.hitstopTimer = hit.weakPoint ? 0.065 : 0.03;
          this.shakeTrauma = Math.min(1, this.shakeTrauma + (hit.weakPoint ? 0.45 : 0.18));
          if (hit.weakPoint) this.showToast(`Weak Point Hit! -${hit.dealt}`, 0.9);
          if (hit.defeated) {
            sound.playVictory();
            this.showToast("The Burrow Guardian Defeated!", 2.5);
            this.enterState("CORE_RECOVERY");
          }
        }
      }

      heroMode = this.attackVisualTimer > 0 ? "point" : this.dodgeTimer > 0 ? "shock" : this.player.speedRatio > 0.1 ? "walk" : "stand";
      const bossFocus = new THREE.Vector3(this.boss.x, Math.max(1.2, this.boss.y + 1.5), this.boss.z);
      this.updateCombatCam(simDt, bossFocus);
    } else if (this.state === "CORE_RECOVERY") {
      // =========================================================================
      // SCENE E (PART 1) — RECOVER CORE & ACTIVATE EMERGENCY ELEVATOR
      // =========================================================================
      hudMode = "explore";
      bossVisible = true;
      bossGateOpen = true;
      bunkerAlarm = false;
      activePreset = STYLE_PRESETS.chamber;

      objective = !this.hasCore
        ? "Recover the Gravity Stabilizer Core"
        : !this.elevatorPowered
          ? "Insert the Core into the Elevator Power Socket"
          : "Enter the Emergency Elevator";
      hint = !this.hasCore
        ? "Walk to the glowing Core in the center of the arena"
        : !this.elevatorPowered
          ? "Bring the Core to the glowing Power Socket by the South Elevator"
          : "Step inside the illuminated elevator cabin to return to town";

      this.stepArenaPlayer(simDt, input);
      heroMode = this.player.speedRatio > 0.1 ? "walk" : "stand";
      this.updateThirdPersonCam(simDt, this.bunker.camBlockers, 6.2, 1.4);

      if (!this.hasCore) {
        const dCore = Math.hypot(
          this.player.pos.x - this.bunker.droppedCorePos.x,
          this.player.pos.z - this.bunker.droppedCorePos.z,
        );
        if (dCore < 3.2) {
          nearbyInter = { id: "pickup_core", label: "Collect Gravity Core", kind: "level2_action" };
          if (dCore < 1.8 || input.interactPressed) {
            this.hasCore = true;
            this.coreDropped = false;
            sound.playOrb();
            this.showToast("Gravity Stabilizer Core Recovered!", 2.4);
          }
        }
      } else if (!this.elevatorPowered) {
        const dSock = Math.hypot(
          this.player.pos.x - this.bunker.elevatorSocketPos.x,
          this.player.pos.z - this.bunker.elevatorSocketPos.z,
        );
        if (dSock < 3.6) {
          nearbyInter = { id: "insert_core", label: "Power Up Elevator", kind: "level2_action" };
          if (input.interactPressed || dSock < 1.85) {
            this.elevatorPowered = true;
            sound.playGravityFlip(true);
            this.showToast("Emergency Elevator Activated!", 2.2);
          }
        }
      } else {
        const dCabin = Math.hypot(
          this.player.pos.x - this.bunker.elevatorCabinPos.x,
          this.player.pos.z - this.bunker.elevatorCabinPos.z,
        );
        if (dCabin < 3.0) {
          nearbyInter = { id: "ride_elevator", label: "Ascend to Town", kind: "level2_action" };
          if (dCabin < 1.9 || input.interactPressed) {
            this.enterState("ELEVATOR_ESCAPE");
          }
        }
      }
    } else if (this.state === "ELEVATOR_ESCAPE") {
      // =========================================================================
      // SCENE E (PART 2) — 11s ELEVATOR ESCAPE & CLOCK TOWER RED LIGHT ENDING
      // =========================================================================
      hudMode = "cinematic";
      if (this.stateT < 5.2) {
        // Ascending inside underground bunker shaft
        this.setActiveWorld("bunker");
        activePreset = STYLE_PRESETS.chamber;
        const k = this.stateT / 5.2;
        this.elevatorLiftY = k * 10.5;
        const ep = this.bunker.elevatorCabinPos;
        this.player.pos.set(ep.x, this.elevatorLiftY + 0.25, ep.z);
        this.player.yaw = 0.72;
        heroMode = "stand";
        heroExpr = "smile";
        dialogueSpeaker = "Mysterious Voice";
        dialogueText = "You found what was stolen. But you have awakened something much worse.";
        subtitle = '"You found what was stolen. But you have awakened something much worse."';
        this.camPos.set(ep.x + 3.4, this.elevatorLiftY + 2.2, ep.z - 3.8);
        this.camLook.set(ep.x, this.elevatorLiftY + 1.4, ep.z);
      } else {
        // Doors open back onto the recognizable Town Square — distant Clock Tower pulses crimson red!
        this.setActiveWorld("town");
        townAlarmRed = true;
        activePreset = STYLE_PRESETS.golden;
        const k = Math.min(1, (this.stateT - 5.2) / 5.5);
        this.town.elevatorDoors[0].position.x = -0.64 - Math.min(1, k * 2.5) * 0.85;
        this.town.elevatorDoors[1].position.x = 0.64 + Math.min(1, k * 2.5) * 0.85;
        this.player.pos.set(this.town.elevatorPos.x + 1.4 + k * 2.8, 0, this.town.elevatorPos.z + k * 1.2);
        this.player.yaw = Math.atan2(13 - this.player.pos.x, -56 - this.player.pos.z);
        heroMode = k < 0.45 ? "walk" : "shock";
        heroExpr = k < 0.45 ? "curious" : "gasp";
        subtitle = "The town appears peaceful... until the distant Clock Tower erupts in crimson light.";
        this.camPos.set(-5.0 + k * 6.5, 2.8 + k * 5.2, 12.5 - k * 5.5);
        this.camLook.set(13 * k, 4.5 + k * 14.5, -20 - k * 36);
        if (this.stateT >= 10.8) {
          this.enterState("LEVEL2_COMPLETE");
        }
      }
    } else if (this.state === "LEVEL2_COMPLETE") {
      hudMode = "complete";
      this.setActiveWorld("town");
      townAlarmRed = true;
      activePreset = STYLE_PRESETS.golden;
      this.camPos.set(2.5 + Math.sin(totalTime * 0.18) * 6.5, 9.2, -16.0);
      this.camLook.set(13, 17.5, -56);
    }

    // ---- Apply Subtle Camera Shake & FOV ----
    const shakeAmp = this.shakeTrauma * this.shakeTrauma * 0.32;
    const shakeX = Math.sin(totalTime * 54) * shakeAmp;
    const shakeY = Math.cos(totalTime * 61) * shakeAmp;
    camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z);
    camera.lookAt(this.camLook);
    if (this.state === "SLIDE_CHASE" && Math.abs(this.camBank) > 0.002) {
      camera.rotateZ(this.camBank);
    }
    if (Math.abs(camera.fov - targetFov) > 0.08) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
      camera.updateProjectionMatrix();
    }

    // ---- Update Active World Animations ----
    if (this.town.root.visible) {
      this.town.update(totalTime, camera.position, {
        corePresent: this.coreInMachine,
        wellOpen: this.wellOpen,
        alarmRed: townAlarmRed,
        thiefFleeing: this.state === "TOWN_CHASE" || this.state === "HOLE_JUMP",
      });
    }
    if (this.bunker.root.visible) {
      this.bunker.update(totalTime, simDt, {
        alarmRed: bunkerAlarm,
        bossGateOpen,
        bossVisible,
        boss: this.boss,
        gravityBeamAge: this.gravityBeamAge,
        coreDropped: this.coreDropped,
        elevatorPowered: this.elevatorPowered,
        elevatorLiftY: this.elevatorLiftY,
      });
    }

    // ---- Practical Character Accent Light ----
    if (this.state === "BOSS_COMBAT" && this.boss.armorOpen > 0.2) {
      STYLE_UNIFORMS.uCharAccentPos.value.set(this.boss.x, this.boss.y + 2.5, this.boss.z);
      STYLE_UNIFORMS.uCharAccentCol.value.set("#38bdf8");
      STYLE_UNIFORMS.uCharAccentIntensity.value = 1.25 * this.boss.armorOpen;
    } else if (this.hasCore) {
      STYLE_UNIFORMS.uCharAccentPos.value.set(this.player.pos.x, this.player.pos.y + 1.4, this.player.pos.z);
      STYLE_UNIFORMS.uCharAccentCol.value.set("#38bdf8");
      STYLE_UNIFORMS.uCharAccentIntensity.value = 0.95;
    } else {
      STYLE_UNIFORMS.uCharAccentIntensity.value = 0.0;
    }

    // ---- Update Hero & Thief 2D-in-3D Actors ----
    this.hero.update({
      pos: this.player.pos,
      yaw: this.player.yaw,
      visualRoll: 0,
      gravDir: -1,
      camPos: camera.position,
      mode: heroMode,
      phase: this.state === "SLIDE_CHASE" ? totalTime * 2.2 : this.player.walkPhase,
      expr: heroExpr,
      squash: heroSquash,
      tilt: heroTilt,
      timeSec: totalTime,
      grounded: this.player.grounded,
    });

    if (this.thief.group.visible) {
      this.thief.update({
        pos: this.thiefPos,
        yaw: this.thiefYaw,
        visualRoll: 0,
        gravDir: -1,
        camPos: camera.position,
        mode: thiefMode,
        phase: totalTime * 2.4,
        expr: thiefExpr,
        squash: thiefSquash,
        tilt: thiefTilt,
        timeSec: totalTime,
        grounded: this.thiefPos.y <= 0.1,
      });
    }

    // Held Core visual (follows Thief while stolen, follows Hero once recovered!)
    if (this.hasCore) {
      this.heldCoreMesh.visible = true;
      this.heldCoreMesh.position.set(this.player.pos.x, this.player.pos.y + 1.85, this.player.pos.z);
      this.heldCoreMesh.rotation.y = totalTime * 3.0;
    } else if (!this.coreInMachine && !this.coreDropped && this.thief.group.visible && this.thiefCombat.action !== "defeated") {
      this.heldCoreMesh.visible = true;
      this.heldCoreMesh.position.set(this.thiefPos.x, this.thiefPos.y + 1.78, this.thiefPos.z);
      this.heldCoreMesh.rotation.y = totalTime * 3.2;
    } else {
      this.heldCoreMesh.visible = false;
    }

    // Gravity Pulse Shockwave Ring VFX
    if (this.gravityPulseActiveTimer > 0) {
      this.pulseRingMesh.visible = true;
      const k = 1 - this.gravityPulseActiveTimer / 0.55;
      this.pulseRingMesh.position.set(this.player.pos.x, this.player.pos.y + 0.8, this.player.pos.z);
      this.pulseRingMesh.scale.setScalar(0.8 + k * 4.5);
      (this.pulseRingMesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9;
    } else {
      this.pulseRingMesh.visible = false;
    }

    // Melee Attack Arc VFX
    if (this.attackVisualTimer > 0) {
      this.attackArcMesh.visible = true;
      this.attackArcMesh.position.set(this.player.pos.x, this.player.pos.y + 1.0, this.player.pos.z);
      this.attackArcMesh.rotation.z = -this.player.yaw + Math.PI * 0.65;
    } else {
      this.attackArcMesh.visible = false;
    }

    // ---- Build Level 2 HUD Snapshot ----
    const passedObs = LEVEL2_OBSTACLES.filter((o) => this.slideDist >= o.distance).length;
    const l2Hud: Level2HudData = {
      state: this.state,
      hudMode,
      checkpoint: this.save.checkpoint,
      playerHp: this.playerHp,
      playerMaxHp: this.playerMaxHp,
      chaseZoneLabel: this.state === "SLIDE_CHASE" ? ZONE_LABELS[getZoneForDistance(this.slideDist)] : null,
      chaseObstacleIndex: passedObs,
      chaseObstaclesTotal: LEVEL2_OBSTACLES.length,
      chaseProgress: Math.max(0, Math.min(1, this.slideDist / TUNNEL_LENGTH)),
      chaseSpeed: Math.round(this.slideSpeed),
      isDucking: this.slideDuckTimer > 0,
      enemyName,
      enemyHp,
      enemyMaxHp,
      enemyPhase,
      enemyStaggered,
      gravityPulseCooldown: Math.min(1, this.gravityPulseCooldown / 2.6),
      gravityPulseRecommended,
      dodgeCooldown: Math.min(1, this.dodgeCooldown / 0.85),
      attackCooldown: Math.min(1, this.attackCooldown / 0.42),
      hasCore: this.hasCore,
      dialogueSpeaker,
      dialogueText,
      alertPrompt: this.alertPrompt,
      level3Unlocked: this.save.level3Unlocked,
      chaseHitsTaken: this.chaseHitsTaken,
      bossRetries: this.bossRetries,
      canSkipCinematic: hudMode === "cinematic",
    };

    return {
      preset: activePreset,
      focusDist: camera.position.distanceTo(hudMode === "cinematic" ? this.camLook : this.player.pos),
      dofScale: hudMode === "cinematic" ? 0.85 : 0.25,
      hud: {
        activeLevel: 2,
        phase: this.state === "LEVEL2_COMPLETE" ? "complete" : hudMode === "cinematic" ? "cutscene" : "playing",
        objective,
        hint,
        nearbyInteractable: nearbyInter,
        gravDir: -1,
        orbsCollected: passedObs,
        orbsTotal: 24,
        checkpointToast: this.toastText,
        cutsceneSubtitle: subtitle,
        cutsceneProgress: 0,
        elapsedSec: this.elapsedSec,
        gravityFlips: 0,
        fps,
        level2: l2Hud,
      },
    };
  }

  private stepArenaPlayer(dt: number, input: InputState): void {
    this.camYaw += input.camDeltaYaw;
    this.camPitch = Math.max(-0.08, Math.min(0.82, this.camPitch + input.camDeltaPitch));

    // Dodge roll burst with brief invulnerability frames
    if (input.dodgePressed && this.dodgeCooldown <= 0) {
      this.dodgeCooldown = 0.85;
      this.dodgeTimer = 0.34;
      const fx = -Math.sin(this.camYaw);
      const fz = -Math.cos(this.camYaw);
      const rx = Math.cos(this.camYaw);
      const rz = -Math.sin(this.camYaw);
      let dx = rx * input.moveX + fx * input.moveY;
      let dz = rz * input.moveX + fz * input.moveY;
      const len = Math.hypot(dx, dz);
      if (len > 0.1) {
        dx /= len;
        dz /= len;
      } else {
        dx = Math.sin(this.player.yaw);
        dz = Math.cos(this.player.yaw);
      }
      this.dodgeDirX = dx;
      this.dodgeDirZ = dz;
      sound.playDodge();
    }

    if (this.dodgeTimer > 0) {
      this.player.pos.x += this.dodgeDirX * 11.5 * dt;
      this.player.pos.z += this.dodgeDirZ * 11.5 * dt;
      this.player.yaw = Math.atan2(this.dodgeDirX, this.dodgeDirZ);
    } else {
      stepPlayerPhysics(
        this.player,
        input,
        this.camYaw,
        this.bunker.colliders,
        dt,
        () => sound.playLand(),
        () => sound.playJump(),
      );
      if (this.player.grounded && this.player.speedRatio > 0.12) {
        sound.playStep(this.player.speedRatio > 0.65);
      }
    }

    // Clamp cleanly inside circular underground bunker wall (radius 12.6m)
    const r = Math.hypot(this.player.pos.x, this.player.pos.z);
    if (r > 12.6) {
      this.player.pos.x = (this.player.pos.x / r) * 12.6;
      this.player.pos.z = (this.player.pos.z / r) * 12.6;
    }
  }

  private updateThirdPersonCam(dt: number, blockers: THREE.Object3D[], dist: number, focusYOff: number): void {
    this.desiredCamLook.set(this.player.pos.x, this.player.pos.y + focusYOff, this.player.pos.z);
    const horiz = Math.cos(this.camPitch) * dist;
    this.desiredCamPos.set(
      this.desiredCamLook.x + Math.sin(this.camYaw) * horiz,
      this.desiredCamLook.y + Math.sin(this.camPitch) * dist + 0.65,
      this.desiredCamLook.z + Math.cos(this.camYaw) * horiz,
    );
    this.rayDir.copy(this.desiredCamPos).sub(this.desiredCamLook);
    const fullDist = this.rayDir.length() || 1;
    this.rayDir.divideScalar(fullDist);
    this.raycaster.set(this.desiredCamLook, this.rayDir);
    const hits = this.raycaster.intersectObjects(blockers, true);
    if (hits.length > 0 && hits[0].distance < fullDist - 0.35 && hits[0].distance > 1.8) {
      this.desiredCamPos.copy(this.desiredCamLook).addScaledVector(this.rayDir, hits[0].distance - 0.35);
    }
    this.camPos.lerp(this.desiredCamPos, Math.min(1, 9.5 * dt));
    this.camLook.lerp(this.desiredCamLook, Math.min(1, 12.0 * dt));
  }

  /** Wider Combat Camera with gentle soft lock-on keeping both Player and Enemy/Boss clearly framed! */
  private updateCombatCam(dt: number, enemyPos: THREE.Vector3): void {
    const midX = this.player.pos.x * 0.52 + enemyPos.x * 0.48;
    const midZ = this.player.pos.z * 0.52 + enemyPos.z * 0.48;
    this.desiredCamLook.set(midX, 1.75, midZ);
    // Softly orient camera behind player facing enemy without abrupt snaps
    const toEnemyX = enemyPos.x - this.player.pos.x;
    const toEnemyZ = enemyPos.z - this.player.pos.z;
    const len = Math.hypot(toEnemyX, toEnemyZ) || 1;
    const backX = -toEnemyX / len;
    const backZ = -toEnemyZ / len;
    this.desiredCamPos.set(
      this.player.pos.x + backX * 6.4,
      4.5,
      this.player.pos.z + backZ * 6.4,
    );
    // Keep camera comfortably inside the unobstructed bunker interior (radius 11.1m)
    const cr = Math.hypot(this.desiredCamPos.x, this.desiredCamPos.z);
    if (cr > 11.1) {
      this.desiredCamPos.x = (this.desiredCamPos.x / cr) * 11.1;
      this.desiredCamPos.z = (this.desiredCamPos.z / cr) * 11.1;
    }
    this.camPos.lerp(this.desiredCamPos, Math.min(1, 5.2 * dt));
    this.camLook.lerp(this.desiredCamLook, Math.min(1, 7.5 * dt));
  }

  dispose(): void {
    this.town.dispose();
    this.hero.dispose();
    this.thief.dispose();
  }
}

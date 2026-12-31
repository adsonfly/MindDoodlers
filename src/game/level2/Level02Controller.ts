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
import { computeActiveObstacleRange } from "../../engine/performanceManager";
import {
  STYLE_PRESETS,
  STYLE_UNIFORMS,
  blendStylePresets,
  disposeObject3D,
  markNoInk,
  raycastCameraColliders,
  type StylePreset,
} from "../../engine/style_core";
import type { BodyMode } from "../../engine/toon";
import { sound } from "../audio";
import {
  type ChainOrb,
  advanceComboStep,
  checkBladeClash,
  countReadyChainOrbs,
  createComboState,
  isPerfectDodgeWindow,
  registerComboHit,
  resetComboStreak,
  spawnChainOrbCluster,
  stepChainOrbs,
  tickComboState,
  triggerChainDetonation,
} from "../chainCombat";
import { GameDoodleActor, HERO_OUTFIT, THIEF_OUTFIT } from "../character";
import { groundMode, walkTilt } from "../heroMotion";
import { CombatVfxPool, createSlashArcMesh, updateSlashArcMesh } from "../combatVfx";
import { PHYS, clampToCircle, resolveCircleVsAABBs, separateSolidActors, stepPlayerPhysics } from "../physics";
import {
  AD_REWARD_HEARTS,
  MAX_CHANCE_HEARTS,
  claimRewardedAdHearts,
  consumeChanceHeart,
  loadPlayerProgress,
  restartSameLevelWithoutAd,
  setPersistedCurrentLevel,
} from "../progressStorage";
import type { BoxCollider, CombatPopupDto, HudSnapshot, InputState, PlayerState } from "../types";
import { buildBunkerWorld, type BunkerWorldBuild } from "./bunkerWorld";
import {
  GUARDIAN_COLLISION_RADIUS,
  HERO_COLLISION_RADIUS,
  NPC_COLLISION_RADIUS,
  THIEF_COLLISION_RADIUS,
  applyGravityPulseToThief,
  applyPlayerHitToBoss,
  applyPlayerHitToThief,
  createBossState,
  createThiefCombatState,
  retryState,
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
  GRAVITY_PULSE_COOLDOWN,
  GRAVITY_PULSE_DURATION,
  LANE_WIDTH,
  LEVEL2_OBSTACLES,
  SLIDE_DUCK_HOLD_REFRESH,
  SLIDE_DUCK_TAP_DURATION,
  TUNNEL_HALF_WIDTH,
  TUNNEL_LENGTH,
  ZONE_LABELS,
  activatePulseShield,
  createPulseShieldState,
  evaluateObstacleInteraction,
  evaluateThiefOnTunnel,
  getCheckpointForDistance,
  getTargetSlideSpeed,
  getZoneForDistance,
  resetPulseShieldAfterAd,
  sampleTunnelFrame,
  stepPulseShield,
  type PulseShieldState,
} from "./obstacles";
import { buildTownWorld, type TownWorldBuild } from "./townWorld";
import { buildTunnelWorld, type TunnelWorldBuild } from "./tunnelWorld";
import type { Level2CheckpointId, Level2HudData, Level2HudMode, Level2SaveData, Level2State, ObstacleConfig } from "./types";

export interface Level2FrameOutput {
  preset: StylePreset;
  hud: HudSnapshot;
  focusDist: number;
  dofScale: number;
}

// Pre-computed Level 2 blended presets (zero hex-string / object allocations per frame!)
const PRESET_EARTH_TUNNEL = blendStylePresets(STYLE_PRESETS.golden, STYLE_PRESETS.chamber, 0.35);
const PRESET_INSECT_NEST = blendStylePresets(STYLE_PRESETS.glade, STYLE_PRESETS.chamber, 0.5);
const PRESET_BUNKER_APPROACH = blendStylePresets(STYLE_PRESETS.chamber, STYLE_PRESETS.cataclysm, 0.35);
const PRESET_BOSS_INTRO_ALARM = blendStylePresets(STYLE_PRESETS.chamber, STYLE_PRESETS.cataclysm, 0.42);
const PRESET_BOSS_COMBAT = blendStylePresets(STYLE_PRESETS.chamber, STYLE_PRESETS.cataclysm, 0.32);

export class Level02Controller {
  readonly root = new THREE.Group();
  private _town: TownWorldBuild | null = null;
  private _tunnel: TunnelWorldBuild | null = null;
  private _bunker: BunkerWorldBuild | null = null;
  private readonly onWorldBuilt?: () => void;
  private hero: GameDoodleActor;
  private thief: GameDoodleActor;

  private get town(): TownWorldBuild {
    if (!this._town) {
      this._town = buildTownWorld();
      this._town.root.visible = false;
      this.root.add(this._town.root);
    }
    return this._town;
  }

  private get tunnel(): TunnelWorldBuild {
    if (!this._tunnel) {
      this._tunnel = buildTunnelWorld();
      this._tunnel.root.visible = false;
      this.root.add(this._tunnel.root);
    }
    return this._tunnel;
  }

  private get bunker(): BunkerWorldBuild {
    if (!this._bunker) {
      this._bunker = buildBunkerWorld();
      this._bunker.root.visible = false;
      this.root.add(this._bunker.root);
    }
    return this._bunker;
  }

  // Player carry core & glowing Pulse Energy Ball VFX
  private heldCoreMesh: THREE.Group;
  private pulseWaveGroup: THREE.Group;
  private pulseBallMat: THREE.ShaderMaterial;
  private pulseCoreMat: THREE.MeshBasicMaterial;
  private pulseRingMat: THREE.MeshBasicMaterial;
  private pulseRingA: THREE.Mesh;
  private pulseRingB: THREE.Mesh;
  private heroSlash: THREE.Group;
  private thiefSlash: THREE.Group;
  private vfx: CombatVfxPool;
  private heroHitFlash = 0;

  private state: Level2State = "LEVEL2_INTRO";
  private save: Level2SaveData;
  private stateT = 0;
  private elapsedSec = 0;

  // Exploration & Combat player controller (3-heart serious chance system)
  private player: PlayerState;
  private playerHp = loadPlayerProgress().level2Hearts;
  private playerMaxHp = MAX_CHANCE_HEARTS;
  private outOfHearts = false;
  private outReason: string | null = null;
  private outLocationLabel: string | null = null;
  private reviveSpot: {
    state: Level2State;
    slideDist: number;
    crashObsId?: string;
    playerPosX: number;
    playerPosZ: number;
  } | null = null;
  private invulnTimer = 0;
  private attackCooldown = 0;
  private attackVisualTimer = 0;
  private dodgeCooldown = 0;
  private dodgeTimer = 0;
  private dodgeDirX = 0;
  private dodgeDirZ = -1;
  private pulseShield: PulseShieldState = createPulseShieldState();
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
  private rayDir = new THREE.Vector3();
  private _tmpV1 = new THREE.Vector3();
  private _tmpCorePos = new THREE.Vector3();
  private _bossFocus = new THREE.Vector3();

  // Town Chase state
  private thiefPos = new THREE.Vector3(10.2, 5.1, 15.2);
  private thiefYaw = 0;
  private thiefWaypointIdx = 0;
  private thiefWellStage: "running" | "waiting" | "diving" | "gone" = "running";
  private thiefDiveT = 0;
  private coreInMachine = true;
  private glassShatterAge = -1;
  private glassShatterTriggered = false;
  private holeLandPlayed = false;
  private wellOpen = false;
  private heldCoreOverride: THREE.Vector3 | null = null;

  // Underground Sliding Chase state
  private slideDist = 0;
  private slideSpeed = 12.0;
  private slideLateralX = 0;
  private slideJumpY = 0;
  private slideJumpVel = 0;
  private slideDuckTimer = 0;
  private heroDuckVisual = 0;
  private pulseStartDist = 0;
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

  // Chain-Smash Combo, Domino Orbs & Floating Combat Popups
  private combo = createComboState();
  private chainOrbs: ChainOrb[] = [];
  private popups: Array<{
    id: number;
    wx: number;
    wy: number;
    wz: number;
    text: string;
    color: string;
    age: number;
    life: number;
    big: boolean;
  }> = [];
  private nextPopupId = 1;
  private currentSwingStep: 1 | 2 | 3 = 1;
  private currentSwingColor = "#38bdf8";
  private afterimageTimer = 0;
  private _projV = new THREE.Vector3();
  private prevBossSealCount = 3;

  // Feedback & Toast
  private toastText: string | null = null;
  private toastTimer = 0;
  private alertPrompt: string | null = null;

  constructor(opts?: { onWorldBuilt?: () => void }) {
    this.onWorldBuilt = opts?.onWorldBuilt;
    this.save = loadLevel2Save();
    // Sub-worlds (Town, Tunnel, Bunker) are built lazily on demand via setActiveWorld()
    // so mobile devices never hold all 3 heavy 3D worlds in GPU memory at once!

    this.hero = new GameDoodleActor(HERO_OUTFIT, { scale: 1.0, seed: 7 });
    this.thief = new GameDoodleActor(THIEF_OUTFIT, { scale: 1.02, seed: 23 });
    this.root.add(this.hero.group, this.thief.group);

    // Gleaming Gravity Stabilizer Core gem held in Thief's or Hero's hand
    this.heldCoreMesh = new THREE.Group();
    const coreMat = new THREE.MeshLambertMaterial({
      color: "#38bdf8",
      emissive: "#22d3ee",
      emissiveIntensity: 2.2,
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), coreMat);
    gem.scale.set(0.86, 1.26, 0.86);
    const gemCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.17, 0),
      new THREE.MeshBasicMaterial({ color: "#ffffff" }),
    );
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.4, 0.042, 8, 22),
      new THREE.MeshStandardMaterial({ color: "#fbbf24", emissive: "#f59e0b", emissiveIntensity: 0.85 }),
    );
    const glowAura = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 12, 10),
      new THREE.MeshBasicMaterial({ color: "#7dd3fc", transparent: true, opacity: 0.26, depthWrite: false }),
    );
    this.heldCoreMesh.add(gem, gemCore, halo, glowAura);
    this.heldCoreMesh.visible = false;
    markNoInk(this.heldCoreMesh);
    this.root.add(this.heldCoreMesh);

    // Glowing Protective Pulse Energy Ball surrounding the Hero (3s shield that destroys any obstacle on contact!)
    this.pulseWaveGroup = new THREE.Group();
    this.pulseBallMat = new THREE.ShaderMaterial({
      uniforms: {
        uCoreCol: { value: new THREE.Color("#22d3ee") },
        uRimCol: { value: new THREE.Color("#e0f2fe") },
        uOpacity: { value: 0.92 },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormalV = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uCoreCol;
        uniform vec3 uRimCol;
        uniform float uOpacity;
        uniform float uTime;
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        void main() {
          float ndv = clamp(abs(dot(normalize(vNormalV), normalize(vViewDir))), 0.0, 1.0);
          float fresnel = pow(1.0 - ndv, 1.75);
          float band = 0.5 + 0.5 * sin(vLocalPos.y * 8.0 - uTime * 9.0);
          vec3 col = mix(uCoreCol, uRimCol, clamp(fresnel * 1.15 + band * 0.14, 0.0, 1.0));
          float alpha = clamp((0.16 + fresnel * 0.78 + band * 0.06) * uOpacity, 0.0, 0.96);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    });
    this.pulseCoreMat = new THREE.MeshBasicMaterial({
      color: "#38bdf8",
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
    });
    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: "#e0f2fe",
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const outerBall = new THREE.Mesh(new THREE.SphereGeometry(1.48, 22, 16), this.pulseBallMat);
    const innerGlow = new THREE.Mesh(new THREE.SphereGeometry(1.36, 16, 12), this.pulseCoreMat);
    this.pulseRingA = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.045, 6, 28), this.pulseRingMat);
    this.pulseRingA.rotation.x = Math.PI * 0.36;
    this.pulseRingB = new THREE.Mesh(new THREE.TorusGeometry(1.46, 0.036, 6, 28), this.pulseRingMat);
    this.pulseRingB.rotation.x = -Math.PI * 0.34;
    this.pulseRingB.rotation.y = Math.PI * 0.45;
    outerBall.renderOrder = 4;
    innerGlow.renderOrder = 3;
    this.pulseRingA.renderOrder = 4;
    this.pulseRingB.renderOrder = 4;
    this.pulseWaveGroup.add(innerGlow, outerBall, this.pulseRingA, this.pulseRingB);
    this.pulseWaveGroup.visible = false;
    markNoInk(this.pulseWaveGroup);
    this.root.add(this.pulseWaveGroup);

    // Directional Melee Slash Arcs & Zero-GC Pooled Impact Sparks/Rings
    this.heroSlash = createSlashArcMesh(0.95, 2.15, "#38bdf8");
    this.thiefSlash = createSlashArcMesh(0.85, 1.95, "#f43f5e");
    this.vfx = new CombatVfxPool(32, 6, 10, 12);
    this.root.add(this.heroSlash, this.thiefSlash, this.vfx.group);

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

  private spawnPopup(
    wx: number,
    wy: number,
    wz: number,
    text: string,
    color: string,
    big = false,
    life = 0.78,
  ): void {
    if (this.popups.length >= 6) {
      this.popups.shift();
    }
    this.popups.push({
      id: this.nextPopupId++,
      wx,
      wy,
      wz,
      text,
      color,
      age: 0,
      life,
      big,
    });
  }

  private projectPopups(camera: THREE.PerspectiveCamera): CombatPopupDto[] {
    if (this.popups.length === 0) return [];
    const out: CombatPopupDto[] = [];
    for (let i = 0; i < this.popups.length; i++) {
      const p = this.popups[i];
      this._projV.set(p.wx, p.wy + (p.age / p.life) * 0.9, p.wz);
      this._projV.project(camera);
      if (this._projV.z > 1) continue;
      const xPct = Math.max(10, Math.min(90, (this._projV.x * 0.5 + 0.5) * 100));
      const yPct = Math.max(16, Math.min(80, (-this._projV.y * 0.5 + 0.5) * 100));
      out.push({
        id: p.id,
        xPct,
        yPct,
        text: p.text,
        color: p.color,
        ageRatio: Math.min(1, p.age / p.life),
        big: p.big,
      });
    }
    return out;
  }

  private countGuardianSeals(hp: number, maxHp: number): number {
    const r = hp / Math.max(1, maxHp);
    return (r > 0.56 ? 1 : 0) + (r > 0.28 ? 1 : 0) + (r > 0.0 ? 1 : 0);
  }

  private checkGuardianSealShatter(): void {
    const nextSeals = this.countGuardianSeals(this.boss.hp, this.boss.maxHp);
    if (nextSeals < this.prevBossSealCount) {
      this.prevBossSealCount = nextSeals;
      this.vfx.spawnHitBurst(this.boss.x, 3.0, this.boss.z, "#fbbf24", { count: 16, speed: 6.8, ringScale: 5.2 });
      this.spawnPopup(this.boss.x, 3.3, this.boss.z, "SEAL SHATTER!", "#fbbf24", true, 0.95);
      sound.playClash();
      spawnChainOrbCluster(this.chainOrbs, "shard", this.boss.x, this.boss.z, 2, 6, 11.2, 0, this.stateT * 1.4);
    }
  }

  private triggerCombatChain(ox: number, oz: number, triggerRadius: number): number {
    const res = triggerChainDetonation(this.chainOrbs, ox, oz, triggerRadius, 6.6, 0.105);
    if (res.triggeredCount > 0) {
      this.combo.activeChainCount = Math.max(this.combo.activeChainCount, res.triggeredCount);
      this.combo.activeChainResetSec = 1.85;
      this.spawnPopup(
        ox,
        2.15,
        oz,
        res.triggeredCount >= 2 ? `CHAIN x${res.triggeredCount}!` : "SMASH!",
        "#38bdf8",
        res.triggeredCount >= 3,
        0.92,
      );
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.22);
    }
    return res.triggeredCount;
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

  private releaseWorld(world: "town" | "tunnel" | "bunker"): void {
    if (world === "town" && this._town) {
      this.root.remove(this._town.root);
      this._town.dispose();
      this._town = null;
    } else if (world === "tunnel" && this._tunnel) {
      this.root.remove(this._tunnel.root);
      this._tunnel.dispose();
      this._tunnel = null;
    } else if (world === "bunker" && this._bunker) {
      this.root.remove(this._bunker.root);
      this._bunker.dispose();
      this._bunker = null;
    }
  }

  private setActiveWorld(world: "town" | "tunnel" | "bunker"): void {
    // Free inactive sub-worlds so only ONE heavy Level 2 world stays resident in mobile VRAM
    if (world !== "town") this.releaseWorld("town");
    if (world !== "tunnel") this.releaseWorld("tunnel");
    if (world !== "bunker") this.releaseWorld("bunker");

    const wasNew =
      (world === "town" && !this._town) ||
      (world === "tunnel" && !this._tunnel) ||
      (world === "bunker" && !this._bunker);

    if (world === "town") {
      this.town.root.visible = true;
    } else if (world === "tunnel") {
      this.tunnel.root.visible = true;
    } else {
      this.bunker.root.visible = true;
    }
    if (wasNew && this.root.visible) {
      this.onWorldBuilt?.();
    }
  }

  /** Start fresh from Level 2 Opening Intro (exiting the Ancient Tower into Town). */
  startFresh(): void {
    const prog = loadPlayerProgress();
    this.playerMaxHp = MAX_CHANCE_HEARTS;
    this.playerHp = prog.level2Hearts;
    if (!this.playerHp) {
      const cp = this.save.checkpoint;
      this.enterState(cp === "CP8" ? "LEVEL2_INTRO" : retryState(this.save.state, cp), { fromCheckpoint: cp });
      return;
    }
    this.outOfHearts = false;
    this.outReason = null;
    this.outLocationLabel = null;
    this.reviveSpot = null;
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
    resetPulseShieldAfterAd(this.pulseShield);
    this.shatteredObsIds.clear();
    this.hitObsIds.clear();
    this.thiefCombat = createThiefCombatState();
    this.boss = createBossState();
    this.enterState("LEVEL2_INTRO");
  }

  /** Jump cleanly to any Level 2 state (used by checkpoints, menu, or ?level2At= verification). */
  enterState(
    next: Level2State,
    opts?: {
      zone?: number;
      fromCheckpoint?: Level2CheckpointId;
      seekT?: number;
      nearWell?: boolean;
      preserveHearts?: boolean;
      outOfHearts?: boolean;
    },
  ): void {
    setPersistedCurrentLevel(2);
    this.state = next;
    this.stateT = opts?.seekT ?? 0;
    this.alertPrompt = null;
    this.invulnTimer = 0.6;
    this.hitstopTimer = 0;
    this.shakeTrauma = 0;
    this.attackVisualTimer = 0;
    this.heroHitFlash = 0;
    this.pulseShield.activeSec = 0;
    if (!opts?.preserveHearts) {
      this.pulseShield.cooldownSec = 0;
    }
    this.slideDuckTimer = 0;
    this.heroDuckVisual = 0;
    this.heldCoreOverride = null;
    this.combo = createComboState();
    this.chainOrbs.length = 0;
    this.popups.length = 0;
    this.currentSwingStep = 1;
    this.currentSwingColor = "#38bdf8";
    this.afterimageTimer = 0;
    this.prevBossSealCount = 3;
    this.outOfHearts = this.playerHp === 0;
    this.outReason = null;
    this.outLocationLabel = null;
    this.hero.group.scale.setScalar(1);
    this.thief.group.scale.setScalar(1);
    this.playerMaxHp = MAX_CHANCE_HEARTS;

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
        this.saveProgress("CP1", "TOWN_EXPLORE");
        this.coreInMachine = true;
        this.wellOpen = false;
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
        this.glassShatterAge = -1;
        this.glassShatterTriggered = false;
        this.wellOpen = false;
        this.player.pos.set(-0.6, 0, 23.2);
        this.player.vel.set(0, 0, 0);
        this.player.yaw = Math.PI;
        this.thiefPos.copy(this.town.rooftopPerchPos);
        this.thief.group.visible = true;
        this.save.theftSeen = true;
        break;

      case "TOWN_CHASE":
        this.setActiveWorld("town");
        this.coreInMachine = false;
        this.glassShatterAge = -1;
        this.wellOpen = false;
        if (opts?.nearWell) {
          this.player.pos.set(this.town.wellPos.x, 0, this.town.wellPos.z + 13.5);
          this.player.yaw = Math.PI;
          this.camYaw = 0;
          this.camPitch = 0.24;
          this.camPos.set(this.town.wellPos.x, 3.6, this.town.wellPos.z + 19.2);
          this.camLook.set(this.town.wellPos.x, 1.3, this.town.wellPos.z);
          this.thiefPos.set(this.town.wellPos.x, 0.22, this.town.wellPos.z + 2.15);
          this.thiefWaypointIdx = this.town.chaseWaypoints.length;
          this.thiefWellStage = "waiting";
          this.wellOpen = true;
        } else {
          this.player.pos.set(0, 0, 21.8);
          this.player.yaw = Math.PI * 0.78;
          this.camYaw = -0.35;
          this.camPitch = 0.28;
          this.camPos.set(-2.5, 3.6, 26.8);
          this.camLook.set(2.5, 1.4, 16.5);
          this.thiefPos.set(3.2, 0, 14.5);
          this.thiefWaypointIdx = 1;
          this.thiefWellStage = "running";
        }
        this.player.vel.set(0, 0, 0);
        this.thiefDiveT = 0;
        this.thief.group.visible = true;
        this.saveProgress("CP1", "TOWN_CHASE");
        this.showToast("Checkpoint CP1 · Catch the Thief!", 2.2);
        break;

      case "HOLE_JUMP":
        this.setActiveWorld("town");
        this.wellOpen = true;
        this.holeLandPlayed = false;
        this.thiefWellStage = "gone";
        this.thief.group.visible = false;
        this.player.pos.set(this.town.wellPos.x, 0.1, this.town.wellPos.z + 2.65);
        this.player.yaw = Math.PI;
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
        this.slideThiefDist = startDist + 13.5;
        this.hitObsIds.clear();
        this.shatteredObsIds.clear();
        this.thief.group.visible = true;
        this.coreInMachine = false;
        const cp = getCheckpointForDistance(startDist);
        this.saveProgress(cp, "SLIDE_CHASE");
        if (opts?.outOfHearts) {
          this.slideDist = Math.max(startDist, 32);
          this.playerHp = 0;
          this.outOfHearts = true;
          this.outReason = "Collided with Small Central Rock!";
          this.outLocationLabel = `${ZONE_LABELS[getZoneForDistance(this.slideDist)]} · Obstacle 1/24`;
          this.reviveSpot = {
            state: "SLIDE_CHASE",
            slideDist: Math.max(0, this.slideDist - 12),
            playerPosX: 0,
            playerPosZ: 0,
          };
        }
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
        this.player.pos.set(0, 0, 5.8);
        this.player.vel.set(0, 0, 0);
        this.player.yaw = Math.PI;
        this.camYaw = 0;
        this.camPitch = 0.3;
        this.camPos.set(0, 4.4, 12.2);
        this.camLook.set(0, 1.3, 0);
        this.thiefCombat = createThiefCombatState();
        this.thief.group.visible = true;
        spawnChainOrbCluster(this.chainOrbs, "shard", -2.2, -1.2, 1, 1, 10.5, 0, 0.3, true);
        spawnChainOrbCluster(this.chainOrbs, "shard", 2.2, -1.2, 1, 1, 10.5, 0, 2.5, true);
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
        this.player.pos.set(0, 0, 4.8);
        this.player.vel.set(0, 0, 0);
        this.player.yaw = Math.PI;
        this.camYaw = 0;
        this.camPitch = 0.34;
        this.camPos.set(0, 4.8, 10.8);
        this.camLook.set(0, 1.8, -2.5);
        this.boss = createBossState();
        this.prevBossSealCount = 3;
        this.thiefCombat.action = "defeated";
        this.thiefCombat.x = -9.6;
        this.thiefCombat.z = 5.4;
        this.thief.group.visible = true;
        spawnChainOrbCluster(this.chainOrbs, "shard", -2.8, -1.2, 1, 5, 11.2, 0, 0.2, true);
        spawnChainOrbCluster(this.chainOrbs, "shard", 2.8, -1.2, 1, 5, 11.2, 0, 2.2, true);
        spawnChainOrbCluster(this.chainOrbs, "shard", 0, 0.8, 1, 5, 11.2, 0, 4.1, true);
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
    if (this.outOfHearts) return;
    const cp = this.save.checkpoint;
    const destination = retryState(this.state, cp);
    if (destination === "SLIDE_CHASE") {
      this.enterState("SLIDE_CHASE", { fromCheckpoint: cp });
      this.showToast("Back in the tunnel", 1.6);
    } else if (cp === "CP6") {
      this.bossRetries++;
      this.enterState("BOSS_COMBAT");
      this.showToast("Guardian battle restarted", 1.8);
    } else {
      this.enterState(destination);
      this.showToast("Back at the checkpoint", 1.6);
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
    if (!activatePulseShield(this.pulseShield)) return;
    this.pulseStartDist = this.slideDist;
    sound.playGravityPulse();
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.32);
    this.vfx.spawnHitBurst(this.player.pos.x, this.player.pos.y + 1.0, this.player.pos.z, "#38bdf8", {
      count: 12,
      speed: 6.2,
      ringScale: 4.8,
    });

    if (this.state === "BOSS_COMBAT") {
      // Clear any falling ceiling stones near the player!
      let clearedStones = 0;
      for (const st of this.bunker.fallingStones) {
        if (st.active && Math.hypot(this.player.pos.x - st.x, this.player.pos.z - st.z) < 7.5) {
          st.active = false;
          clearedStones++;
        }
      }

      // Check if near either Gravity Device OR trigger contextual counterattack when Boss is central!
      const nearDevice = this.bunker.gravityDevicePositions.some(
        (p) => Math.hypot(this.player.pos.x - p.x, this.player.pos.z - p.z) < 5.2,
      );
      if ((nearDevice || isBossInCentralArena(this.boss)) && triggerGravityDeviceOnBoss(this.boss)) {
        this.gravityBeamAge = 0;
        this.hitstopTimer = 0.06;
        this.shakeTrauma = 0.55;
        this.vfx.spawnHitBurst(this.boss.x, 1.8, this.boss.z, "#38bdf8", { count: 16, speed: 6.8, ringScale: 5.8 });
        spawnChainOrbCluster(this.chainOrbs, "shard", this.boss.x, this.boss.z, 3, 6, 11.2, 0, this.stateT * 2.1);
        this.triggerCombatChain(this.player.pos.x, this.player.pos.z, 9.2);
        this.spawnPopup(this.boss.x, 3.1, this.boss.z, "GRAVITY LIFT!", "#38bdf8", true, 0.95);
        this.showToast("Gravity Device Activated! Strike the Core!", 2.2);
      } else {
        // Wide 7.2m kinetic shockwave hit + instant domino detonation across nearby shards!
        const hit = applyPlayerHitToBoss(this.boss, this.player.pos, true);
        this.triggerCombatChain(this.player.pos.x, this.player.pos.z, 8.8);
        if (hit.dealt > 0) {
          registerComboHit(this.combo);
          this.hitstopTimer = 0.05;
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.3);
          this.vfx.spawnHitBurst(
            (this.player.pos.x + this.boss.x) * 0.5,
            1.6,
            (this.player.pos.z + this.boss.z) * 0.5,
            hit.weakPoint ? "#fde047" : "#38bdf8",
            { count: 14, speed: 6.2, ringScale: 4.6 },
          );
          this.spawnPopup(
            this.boss.x,
            2.6,
            this.boss.z,
            hit.weakPoint ? `CRIT -${hit.dealt}` : `-${hit.dealt}`,
            hit.weakPoint ? "#fde047" : "#38bdf8",
            hit.weakPoint,
          );
          spawnChainOrbCluster(this.chainOrbs, "shard", this.boss.x, this.boss.z, 2, 5, 11.2, 0, this.stateT * 2.1);
          this.checkGuardianSealShatter();
          this.showToast(
            hit.weakPoint ? `Pulse Shield Weak Point! -${hit.dealt}` : `Pulse Shield Shockwave! -${hit.dealt}`,
            1.4,
          );
          if (hit.defeated) {
            sound.playVictory();
            this.showToast("The Burrow Guardian Defeated!", 2.5);
            this.enterState("CORE_RECOVERY");
          }
        } else if (clearedStones > 0) {
          this.showToast("Pulse Shield Shattered Falling Stones!", 1.4);
        } else {
          this.showToast("Pulse Shield Active (3s)!", 1.5);
        }
      }
    } else if (this.state === "THIEF_COMBAT") {
      const triggered = this.triggerCombatChain(this.player.pos.x, this.player.pos.z, 8.2);
      const res = applyGravityPulseToThief(this.thiefCombat, this.player.pos, 10.5, this.bunker.colliders);
      if (res.hit) {
        registerComboHit(this.combo);
        this.hitstopTimer = 0.055;
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.3);
        this.vfx.spawnHitBurst(this.thiefCombat.x, 1.1, this.thiefCombat.z, "#38bdf8", {
          count: 14,
          speed: 6.0,
          ringScale: 4.2,
        });
        this.spawnPopup(this.thiefCombat.x, 2.0, this.thiefCombat.z, "PULSE HIT!", "#38bdf8", true);
        sound.playAttack();
        if (res.defeated) {
          this.showToast("Thief Defeated!", 1.8);
          this.enterState("BOSS_INTRO");
        } else {
          spawnChainOrbCluster(this.chainOrbs, "shard", this.thiefCombat.x, this.thiefCombat.z, 2, 1, 10.5, 0, this.stateT * 1.9);
          this.showToast("Pulse Shield! Thief Staggered!", 1.5);
        }
      } else if (triggered > 0) {
        this.showToast(`Chain Reaction x${triggered}!`, 1.4);
      } else {
        this.showToast("Pulse Shield Active (3s)!", 1.4);
      }
    } else if (this.state === "SLIDE_CHASE") {
      this.showToast("Pulse Shield Active (3s) — Smash Obstacles!", 1.4);
    }
  }

  /** Claim +3 Hearts after watching Google AdMob Rewarded Ad and continue RIGHT where the player got out! */
  reviveWithAdHearts(): void {
    if (!this.outOfHearts) return;
    const prog = claimRewardedAdHearts();
    this.playerMaxHp = MAX_CHANCE_HEARTS;
    this.playerHp = Math.max(AD_REWARD_HEARTS, prog.level2Hearts);
    this.outOfHearts = false;
    this.outReason = null;
    this.outLocationLabel = null;
    // Automatically re-enable the PULSE button after claiming the AdMob reward!
    resetPulseShieldAfterAd(this.pulseShield);
    // Generous 3.0s revive shield so player NEVER loses hearts immediately after the ad closes!
    this.invulnTimer = 3.0;
    this.hitstopTimer = 0;
    this.shakeTrauma = 0;
    this.slideDuckTimer = 0;
    this.heroDuckVisual = 0;
    this.hero.group.scale.setScalar(1);

    if (this.reviveSpot) {
      const spot = this.reviveSpot;
      this.reviveSpot = null;
      if (spot.state === "SLIDE_CHASE") {
        this.setActiveWorld("tunnel");
        this.state = "SLIDE_CHASE";
        this.slideDist = spot.slideDist;
        this.slideSpeed = getTargetSlideSpeed(spot.slideDist);
        this.slideLateralX = 0;
        this.slideJumpY = 0;
        this.slideJumpVel = 0;
        this.slideDuckTimer = 0;
        this.slideMudTimer = 0;
        this.slideThiefDist = spot.slideDist + 13.5;
        this.hitObsIds.clear();
        if (spot.crashObsId) {
          // Ensure the exact obstacle that caused the crash won't immediately clip the player on resume
          this.hitObsIds.add(spot.crashObsId);
        }
        this.thief.group.visible = true;
      } else {
        // Combat revive: keep enemy HP, give safe spacing, and reset enemy mid-swing timers!
        this.state = spot.state;
        this.player.pos.set(spot.playerPosX, 0, spot.playerPosZ);
        this.player.vel.set(0, 0, 0);
        if (spot.state === "THIEF_COMBAT" && this.thiefCombat.action !== "defeated") {
          this.thiefCombat.action = "circle";
          this.thiefCombat.timer = 1.4;
          this.thiefCombat.attackHitApplied = true;
          const dx = this.thiefCombat.x - this.player.pos.x;
          const dz = this.thiefCombat.z - this.player.pos.z;
          const d = Math.hypot(dx, dz) || 1;
          if (d < 5.5) {
            this.thiefCombat.x = this.player.pos.x + (dx / d) * 5.8;
            this.thiefCombat.z = this.player.pos.z + (dz / d) * 5.8;
          }
        } else if (spot.state === "BOSS_COMBAT" && this.boss.action !== "defeated") {
          this.boss.action = "idle";
          this.boss.timer = 1.5;
          this.boss.attackHitApplied = true;
          const dx = this.boss.x - this.player.pos.x;
          const dz = this.boss.z - this.player.pos.z;
          const d = Math.hypot(dx, dz) || 1;
          if (d < 6.0) {
            this.boss.x = this.player.pos.x + (dx / d) * 6.5;
            this.boss.z = this.player.pos.z + (dz / d) * 6.5;
          }
        }
      }
    }
    this.saveProgress(this.save.checkpoint, this.state);
    sound.playCheckpoint();
    this.showToast(`+${AD_REWARD_HEARTS} Hearts Claimed! Resuming where you left off!`, 2.6);
  }

  /** Decline the ad -> restart Level 2 from the very beginning with 3 fresh hearts, staying locked in Level 2. */
  declineAdAndRestartLevel(): void {
    restartSameLevelWithoutAd(2);
    this.startFresh();
    this.showToast("Level 2 Restarted · 3 Fresh Hearts", 2.0);
  }

  /** Strict single-collision rule in the underground hole chase: hitting ANY obstacle immediately ends that chance! */
  private onSlideObstacleCollision(obs: ObstacleConfig): void {
    this.chaseHitsTaken++;
    this.hitstopTimer = 0.09;
    this.shakeTrauma = 0.72;
    this.player.expr = "shock";
    this.player.exprTimer = 0.9;
    sound.playHurt();

    const { heartsRemaining, outOfHearts } = consumeChanceHeart(this.playerHp);
    this.playerHp = heartsRemaining;
    const zoneLabel = ZONE_LABELS[getZoneForDistance(obs.distance)];
    const resumeDist = Math.max(0, obs.distance - 18);
    this.reviveSpot = {
      state: "SLIDE_CHASE",
      slideDist: resumeDist,
      crashObsId: obs.id,
      playerPosX: 0,
      playerPosZ: 0,
    };

    if (outOfHearts) {
      // All 3 hearts depleted -> freeze at crash site and open Google AdMob Rewarded Revive Modal
      this.outOfHearts = true;
      this.outReason = `Collided with ${obs.name}!`;
      this.outLocationLabel = `${zoneLabel} · Obstacle ${obs.index}/24`;
      return;
    }

    // Chance is immediately over -> reset cleanly to current zone checkpoint with remaining hearts!
    this.chaseRespawnFlash = 0.5;
    const cp = getCheckpointForDistance(this.slideDist);
    this.enterState("SLIDE_CHASE", { fromCheckpoint: cp, preserveHearts: true });
    this.showToast(
      `Chance Over! Hit ${obs.name} · ${heartsRemaining} Heart${heartsRemaining === 1 ? "" : "s"} Left`,
      2.2,
    );
  }

  private damagePlayer(amount: number, sourceLabel = "Enemy Strike"): void {
    // Player is completely protected inside the 3s glowing Pulse Ball (zero heart loss!)
    if (this.invulnTimer > 0 || this.outOfHearts || this.pulseShield.activeSec > 0) return;
    this.invulnTimer = 1.05;
    this.heroHitFlash = 0.24;
    this.hitstopTimer = 0.055;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.52);
    this.player.expr = "shock";
    this.player.exprTimer = 0.85;
    this.vfx.spawnHitBurst(this.player.pos.x, this.player.pos.y + 1.05, this.player.pos.z, "#f43f5e", {
      count: 10,
      speed: 5.0,
      ringScale: 3.0,
    });
    resetComboStreak(this.combo);
    this.spawnPopup(this.player.pos.x, this.player.pos.y + 1.9, this.player.pos.z, "-1 ♥", "#f43f5e", true, 0.85);
    sound.playHurt();

    const { heartsRemaining, outOfHearts } = consumeChanceHeart(Math.max(0, this.playerHp - (amount - 1)));
    this.playerHp = heartsRemaining;

    if (outOfHearts) {
      this.outOfHearts = true;
      this.outReason = `Defeated by ${sourceLabel}!`;
      this.outLocationLabel =
        this.state === "BOSS_COMBAT"
          ? `The Burrow Guardian · Phase ${this.boss.phase}`
          : this.state === "THIEF_COMBAT"
            ? "Underground Bunker · Masked Thief Duel"
            : "Level 2 · Underground Pursuit";
      this.reviveSpot = {
        state: this.state,
        slideDist: this.slideDist,
        playerPosX: this.player.pos.x,
        playerPosZ: this.player.pos.z,
      };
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
    const frozen = isPaused || this.outOfHearts;
    const rawDt = frozen ? 0 : dt;
    if (!frozen && this.state !== "LEVEL2_COMPLETE") {
      this.elapsedSec += rawDt;
    }

    // Real-time decay of VFX & hitstop
    this.shakeTrauma = Math.max(0, this.shakeTrauma - rawDt * 1.9);
    this.toastTimer = Math.max(0, this.toastTimer - rawDt);
    if (this.toastTimer <= 0) this.toastText = null;
    this.chaseRespawnFlash = Math.max(0, this.chaseRespawnFlash - rawDt);
    this.attackVisualTimer = Math.max(0, this.attackVisualTimer - rawDt);
    this.heroHitFlash = Math.max(0, this.heroHitFlash - rawDt);
    tickComboState(this.combo, rawDt);
    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].age += rawDt;
      if (this.popups[i].age >= this.popups[i].life) {
        this.popups.splice(i, 1);
      }
    }

    const boltTargetX =
      this.state === "THIEF_COMBAT" ? this.thiefCombat.x : this.state === "BOSS_COMBAT" ? this.boss.x : 0;
    const boltTargetY =
      this.state === "THIEF_COMBAT"
        ? 1.15
        : this.state === "BOSS_COMBAT"
          ? Math.max(1.5, this.boss.y + 1.85)
          : 1.6;
    const boltTargetZ =
      this.state === "THIEF_COMBAT" ? this.thiefCombat.z : this.state === "BOSS_COMBAT" ? this.boss.z : 0;

    const boltImpacts = this.vfx.update(rawDt, boltTargetX, boltTargetY, boltTargetZ);
    for (let i = 0; i < boltImpacts.length; i++) {
      const imp = boltImpacts[i];
      if (this.state === "BOSS_COMBAT" && this.boss.action !== "defeated") {
        const exposed = this.boss.action === "exposed" || this.boss.action === "levitated";
        const bonus = exposed ? imp.damage + 2 : imp.damage;
        this.boss.hp = Math.max(0, this.boss.hp - bonus);
        this.boss.hitFlash = 0.2;
        registerComboHit(this.combo);
        this.vfx.spawnHitBurst(imp.targetX, imp.targetY, imp.targetZ, imp.chainIndex >= 2 ? "#fde047" : "#38bdf8", {
          count: 8,
          speed: 5.2,
          ringScale: 2.8,
        });
        this.spawnPopup(
          imp.targetX + (Math.random() - 0.5) * 0.9,
          imp.targetY + 0.9,
          imp.targetZ,
          `-${bonus}`,
          imp.chainIndex >= 2 ? "#fde047" : "#38bdf8",
          imp.chainIndex >= 2,
          0.7,
        );
        this.checkGuardianSealShatter();
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.14);
        if (this.boss.hp <= 0) {
          this.boss.action = "defeated";
          this.boss.timer = 0;
          this.vfx.spawnHitBurst(this.boss.x, 1.8, this.boss.z, "#fde047", { count: 22, speed: 7.5, ringScale: 7.2 });
          sound.playVictory();
          this.showToast("The Burrow Guardian Defeated!", 2.5);
          this.enterState("CORE_RECOVERY");
        }
      } else if (this.state === "THIEF_COMBAT" && this.thiefCombat.action !== "defeated") {
        this.thiefCombat.hitFlash = 0.3;
        this.thiefCombat.action = "staggered";
        this.thiefCombat.timer = Math.max(this.thiefCombat.timer, 0.72);
        registerComboHit(this.combo);
        this.vfx.spawnHitBurst(imp.targetX, imp.targetY, imp.targetZ, "#38bdf8", {
          count: 9,
          speed: 5.0,
          ringScale: 2.6,
        });
        // First shard of a chain deals 1 clean stun-damage hit so Thief stays exciting & fair
        if (imp.chainIndex === 0 && this.thiefCombat.hp > 0) {
          this.thiefCombat.hp = Math.max(0, this.thiefCombat.hp - 1);
          this.spawnPopup(imp.targetX, imp.targetY + 0.9, imp.targetZ, "CHAIN HIT!", "#fde047", true);
          if (this.thiefCombat.hp <= 0) {
            this.thiefCombat.action = "defeated";
            this.showToast("Thief Defeated!", 1.8);
            this.enterState("BOSS_INTRO");
          }
        } else {
          this.spawnPopup(imp.targetX + (Math.random() - 0.5) * 0.6, imp.targetY + 0.8, imp.targetZ, "STUN!", "#38bdf8");
        }
      }
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
    }
    const timeScale =
      this.combo.timeSnapSec > 0 && (this.state === "THIEF_COMBAT" || this.state === "BOSS_COMBAT") ? 0.38 : 1.0;
    const simDt = this.hitstopTimer > 0 ? 0 : rawDt * timeScale;

    if (simDt > 0 && (this.state === "THIEF_COMBAT" || this.state === "BOSS_COMBAT")) {
      const popped = stepChainOrbs(this.chainOrbs, simDt, this.state === "BOSS_COMBAT" ? 11.2 : 10.5, 0);
      for (let i = 0; i < popped.length; i++) {
        const p = popped[i];
        sound.playChainPop(p.chainIndex);
        this.vfx.spawnHitBurst(p.x, p.y, p.z, p.chainIndex >= 2 ? "#fde047" : "#38bdf8", {
          count: 7,
          speed: 4.8,
          ringScale: 2.2,
        });
        this.vfx.spawnHomingBolt(p.x, p.y, p.z, p.chainIndex >= 2 ? "#fde047" : "#38bdf8", p.damage, p.chainIndex);
        this.combo.activeChainCount = Math.max(this.combo.activeChainCount, p.chainIndex + 1);
        this.combo.activeChainResetSec = 1.65;
      }
    }

    this.stateT += simDt;
    this.invulnTimer = Math.max(0, this.invulnTimer - simDt);
    this.attackCooldown = Math.max(0, this.attackCooldown - simDt);
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - simDt);
    this.dodgeTimer = Math.max(0, this.dodgeTimer - simDt);
    stepPulseShield(this.pulseShield, simDt);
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
      this.separateHeroFromTownNpcs();
      if (this.player.grounded && groundMode(this.player.speedRatio) === "walk") {
        sound.playStep(this.player.speedRatio > 0.65);
      }
      heroMode = !this.player.grounded ? "shock" : groundMode(this.player.speedRatio);
      heroTilt = walkTilt(this.player.speedRatio);
      this.updateThirdPersonCam(simDt, this.town.colliders, 5.8, 1.35);

      const dCore = Math.hypot(
        this.player.pos.x - this.town.coreMachinePos.x,
        this.player.pos.z - this.town.coreMachinePos.z,
      );
      if (dCore < 6.4) {
        this.enterState("THEFT_CUTSCENE");
      }
    } else if (this.state === "THEFT_CUTSCENE") {
      // PRD 2.2: Opening Theft Cutscene — Choreographed 5-Beat Gem Heist with Close-Up Grab!
      hudMode = "cinematic";
      activePreset = STYLE_PRESETS.day;
      this.thief.group.visible = true;
      heroExpr = "gasp";
      this.heldCoreOverride = null;
      if (this.glassShatterAge >= 0) this.glassShatterAge += simDt;

      if (this.stateT < 2.0) {
        // Beat 1 (0..2.0s): Core glows inside glass machine; Thief crouches on rooftop eyeing it
        const t = this.stateT / 2.0;
        this.coreInMachine = true;
        this.thiefPos.copy(this.town.rooftopPerchPos);
        this.thiefYaw = Math.atan2(-this.thiefPos.x, this.town.coreMachinePos.z - this.thiefPos.z);
        thiefMode = "crouch";
        thiefExpr = "smirk";
        subtitle = "The Gravity Stabilizer Core hums inside the town machine...";
        this.camPos.set(-3.4 + t * 5.0, 2.7 + t * 2.2, 22.8 - t * 2.2);
        this.camLook.set(t * 5.2, 2.2 + t * 2.1, 17.6);
      } else if (this.stateT < 3.6) {
        // Beat 2 (2.0..3.6s): Thief vaults off rooftop & lands right beside the Core Machine!
        const t = (this.stateT - 2.0) / 1.6;
        this.coreInMachine = true;
        this._tmpV1.set(1.18, 0, 18.5);
        this.thiefPos.lerpVectors(this.town.rooftopPerchPos, this._tmpV1, t);
        this.thiefPos.y += Math.sin(t * Math.PI) * 2.5;
        this.thiefYaw = -Math.PI / 2; // facing directly toward the Core Machine!
        thiefMode = t < 0.88 ? "shock" : "crouch";
        subtitle = "A masked thief drops straight onto the Core Machine!";
        this.camPos.set(4.6, 3.2, 23.0);
        this.camLook.set(this.thiefPos.x - 0.3, this.thiefPos.y + 1.25, this.thiefPos.z);
      } else if (this.stateT < 5.6) {
        // Beat 3 (3.6..5.6s): CLOSE-UP GENUINE GEM GRAB — Thief steps onto plinth (y=0.26), reaches RIGHT ONTO gem (y=1.38) & yanks it out!
        const t = (this.stateT - 3.6) / 2.0;
        this.thiefPos.set(1.06, 0.25, 18.55);
        this.thiefYaw = -Math.PI / 2; // crisp side profile facing straight into the Core chamber!
        heroMode = "shock";
        subtitle = "The Thief shatters the chamber and snatches the Gravity Core!";

        // Tight clear close-up framing BOTH the lowered Core housing (y=1.38) and Thief's outstretched hand!
        this.camPos.set(0.55, 1.58, 21.85);
        this.camLook.set(0.52, 1.3, 18.5);

        if (t < 0.34) {
          // Arm reaching directly into glass chamber right onto the gem
          this.coreInMachine = true;
          thiefMode = "reach";
          thiefTilt = 14;
          thiefExpr = "scowl";
        } else {
          // Glass shatters -> physically yank gem straight from machine (0.0, 1.38) into Thief's outstretched hand (0.56, 1.34) -> chest (0.86, 1.24)!
          if (!this.glassShatterTriggered) {
            this.glassShatterTriggered = true;
            this.glassShatterAge = 0;
            this.shakeTrauma = 0.32;
            sound.playGravityPulse();
          }
          this.coreInMachine = false;
          const pull = Math.min(1, (t - 0.34) / 0.58);
          const sm = pull * pull * (3 - 2 * pull);
          if (pull < 0.62) {
            thiefMode = "reach";
            thiefTilt = 12 - pull * 8;
            thiefExpr = "smirk";
          } else {
            thiefMode = "carry";
            thiefTilt = 2;
            thiefExpr = "smirk";
          }
          if (sm < 0.5) {
            const p1 = sm / 0.5;
            this.heldCoreOverride = this._tmpCorePos.set(
              0.0 + p1 * 0.56,
              1.38 - p1 * 0.04,
              18.5 + p1 * 0.15,
            );
          } else {
            const p2 = (sm - 0.5) / 0.5;
            this.heldCoreOverride = this._tmpCorePos.set(
              0.56 + p2 * 0.34,
              1.34 - p2 * 0.1,
              18.65 + p2 * 0.14,
            );
          }
        }
      } else if (this.stateT < 8.4) {
        // Beat 4 (5.6..8.4s): Thief spins to Hero, hoists the gleaming gem HIGH in his raised hand & taunts!
        this.coreInMachine = false;
        this.thiefPos.set(1.05, 0, 18.5);
        this.thiefYaw = 0; // faces player directly
        thiefMode = "cheer";
        thiefExpr = "smirk";
        heroMode = "shock";
        // Anchor gleaming gem right in the Thief's raised triumph hand!
        this.heldCoreOverride = this._tmpCorePos.set(
          this.thiefPos.x + 0.46,
          this.thiefPos.y + 1.62 + Math.sin(totalTime * 6) * 0.04,
          this.thiefPos.z + 0.22,
        );
        dialogueSpeaker = "Masked Thief";
        dialogueText = "Too slow! You'll never get this back!";
        subtitle = 'Thief: "Too slow! You\'ll never get this back!"';
        this.camPos.set(1.65, 2.15, 22.1);
        this.camLook.set(0.95, 1.42, 18.5);
      } else {
        // Beat 5 (8.4..10.4s): Thief sprints away toward East Market Lane clutching the gem!
        this.coreInMachine = false;
        const t = Math.min(1, (this.stateT - 8.4) / 2.0);
        this.thiefPos.set(1.05 + t * 5.6, 0, 18.5 - t * 4.8);
        this.thiefYaw = Math.atan2(5.6, -4.8);
        thiefMode = "walk";
        thiefTilt = 10;
        this.camPos.set(-1.5, 3.4, 24.5);
        this.camLook.set(2.8, 1.4, 15.8);
        if (this.stateT >= 10.4) {
          this.enterState("TOWN_CHASE");
        }
      }
    } else if (this.state === "TOWN_CHASE") {
      hudMode = "explore";
      activePreset = STYLE_PRESETS.day;
      this.heldCoreOverride = null;
      const dWell = Math.hypot(this.player.pos.x - this.town.wellPos.x, this.player.pos.z - this.town.wellPos.z);

      objective =
        this.thiefWellStage === "gone" || this.thiefWellStage === "diving"
          ? "Jump into the Abandoned Well!"
          : "Catch the Thief before he escapes!";
      hint =
        this.thiefWellStage === "gone" || this.thiefWellStage === "diving"
          ? "The Thief jumped down the Abandoned Well — run to the glowing stone well and jump in!"
          : "Sprint after the Thief, jump the fallen market cart, and follow him to the Abandoned Well";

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
      if (this.player.grounded && groundMode(this.player.speedRatio) === "walk") {
        sound.playStep(this.player.speedRatio > 0.65);
      }
      heroMode = !this.player.grounded ? "shock" : groundMode(this.player.speedRatio);
      heroTilt = walkTilt(this.player.speedRatio);
      this.updateThirdPersonCam(simDt, this.town.colliders, 5.8, 1.35);

      // Scripted Thief Pursuit AI: runs to well -> waits on rim -> JUMPS INTO HOLE when player closes within 11.5m!
      const waypoints = this.town.chaseWaypoints;
      if (this.thiefWellStage === "running") {
        this.thief.group.visible = true;
        if (this.thiefWaypointIdx < waypoints.length) {
          const target = waypoints[this.thiefWaypointIdx];
          const dx = target.x - this.thiefPos.x;
          const dz = target.z - this.thiefPos.z;
          const dWp = Math.hypot(dx, dz);
          const dPlayerToThief = Math.hypot(this.player.pos.x - this.thiefPos.x, this.player.pos.z - this.thiefPos.z);
          const thiefSpd = dPlayerToThief > 14 ? 4.4 : dPlayerToThief < 6 ? 8.4 : 6.8;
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
          // Thief arrived at the Abandoned Well! Opens hatch & waits on the rim for the player to close in
          this.thiefWellStage = "waiting";
          this.wellOpen = true;
          this.showToast("The Thief opened the Abandoned Well!", 2.0);
        }
      } else if (this.thiefWellStage === "waiting") {
        this.thief.group.visible = true;
        this.wellOpen = true;
        this.thiefPos.set(this.town.wellPos.x, 0.22, this.town.wellPos.z + 2.15);
        this.thiefYaw = Math.atan2(this.player.pos.x - this.thiefPos.x, this.player.pos.z - this.thiefPos.z);
        thiefMode = "cheer";
        thiefExpr = "smirk";
        // Once player reaches within 11.5m of the well, the Thief leaps straight into the hole!
        if (dWell <= 11.5) {
          this.thiefWellStage = "diving";
          this.thiefDiveT = 0;
          sound.playJump();
          this.showToast("The Thief jumped into the well! Follow him!", 2.2);
        }
      } else if (this.thiefWellStage === "diving") {
        this.thief.group.visible = true;
        this.wellOpen = true;
        this.thiefDiveT += simDt;
        this.alertPrompt = "THE THIEF JUMPED IN — FOLLOW HIM!";
        if (this.thiefDiveT < 0.65) {
          // High unmistakable arc straight over the stone well rim into the open center!
          const k = this.thiefDiveT / 0.65;
          this.thiefPos.set(
            this.town.wellPos.x,
            0.22 + Math.sin(k * Math.PI) * 2.45 + k * 0.25,
            this.town.wellPos.z + 2.15 * (1 - k),
          );
          this.thiefYaw = Math.PI;
          thiefMode = "shock";
          thiefExpr = "smirk";
          this.thief.group.scale.setScalar(1);
        } else if (this.thiefDiveT < 1.15) {
          // Plunging cleanly down into the glowing dark well abyss (perspectival shrink so zero grass clipping!)
          const k2 = (this.thiefDiveT - 0.65) / 0.5;
          this.thiefPos.set(this.town.wellPos.x, 0.47 - k2 * 0.22, this.town.wellPos.z);
          this.thiefYaw = Math.PI;
          thiefMode = "shock";
          this.thief.group.scale.setScalar(Math.max(0.06, 1 - k2 * 0.92));
        } else {
          this.thiefWellStage = "gone";
          this.thief.group.visible = false;
          this.thief.group.scale.setScalar(1);
        }
      } else {
        this.thief.group.visible = false;
        this.wellOpen = true;
      }

      // Solid Hero vs NPCs and Hero vs Thief separation during Town Chase
      this.separateHeroFromTownNpcs();
      if (
        this.thief.group.visible &&
        this.thiefPos.y < 1.15 &&
        this.thiefWellStage !== "diving" &&
        this.thiefWellStage !== "gone"
      ) {
        separateSolidActors(this.player.pos, HERO_COLLISION_RADIUS, this.thiefPos, THIEF_COLLISION_RADIUS, 0.5, 0.5);
        resolveCircleVsAABBs(this.player.pos, this.player.pos.y, PHYS.height, HERO_COLLISION_RADIUS, this.town.colliders);
      }

      if (dWell < 6.0 && this.thiefWellStage !== "running") {
        nearbyInter = { id: "jump_well", label: "Jump Into Well", kind: "level2_action" };
        if (dWell < 2.85 || input.interactPressed) {
          sound.playJump();
          this.enterState("HOLE_JUMP");
        }
      }
    } else if (this.state === "HOLE_JUMP") {
      // Crystal-clear 3-Phase Hole Jump (2.85s):
      // Phase 1 (0..1.0s): Hero leaps HIGH over the stone well curb in clear side-quarter view
      // Phase 2 (1.0..1.75s): Overhead shot watching Hero plunge cleanly down into the glowing dark shaft
      // Phase 3 (1.75..2.85s): Seamless cut into Underground Tunnel chute landing -> SLIDE_CHASE!
      hudMode = "cinematic";
      this.wellOpen = true;
      this.heldCoreOverride = null;

      if (this.stateT < 1.0) {
        this.setActiveWorld("town");
        activePreset = STYLE_PRESETS.day;
        this.thief.group.visible = false;
        this.hero.group.scale.setScalar(1);
        const k = this.stateT / 1.0;
        const sm = k * k * (3 - 2 * k);
        this.player.pos.set(
          this.town.wellPos.x,
          Math.sin(k * Math.PI) * 1.75 + sm * 0.45,
          this.town.wellPos.z + (1 - sm) * 2.7,
        );
        this.player.yaw = Math.PI;
        heroMode = "shock";
        heroExpr = "gasp";
        heroTilt = 12;
        subtitle = "You leap straight over the stone rim after the Thief!";
        // Wide crystal-clear side-3/4 shot keeping FULL Hero body + ENTIRE open stone well & glowing pit cleanly framed!
        this.camPos.set(this.town.wellPos.x - 5.9, 3.85, this.town.wellPos.z + 5.8);
        this.camLook.set(this.town.wellPos.x, 1.45, this.town.wellPos.z + 0.35);
      } else if (this.stateT < 1.75) {
        this.setActiveWorld("town");
        activePreset = STYLE_PRESETS.day;
        this.thief.group.visible = false;
        const k = (this.stateT - 1.0) / 0.75;
        const easeIn = k * k;
        // Hero drops straight down inside the dark glowing shaft (perspectival shrink avoids flat grass occlusion!)
        this.player.pos.set(this.town.wellPos.x, 0.52 - easeIn * 0.25, this.town.wellPos.z);
        this.player.yaw = Math.PI + k * 2.2;
        this.hero.group.scale.setScalar(Math.max(0.08, 1 - easeIn * 0.9));
        heroMode = "shock";
        heroExpr = "gasp";
        subtitle = "Plunging down the Abandoned Well into the dark earth below...";
        // Overhead look-down directly into the glowing open well shaft
        this.camPos.set(this.town.wellPos.x - 1.0, 6.2 - k * 1.4, this.town.wellPos.z + 2.35 - k * 0.55);
        this.camLook.set(this.town.wellPos.x, 0.22, this.town.wellPos.z);
      } else {
        // Seamless entry inside the Underground Earth Tunnel!
        this.setActiveWorld("tunnel");
        activePreset = PRESET_EARTH_TUNNEL;
        this.hero.group.scale.setScalar(1);
        this.thief.group.visible = true;
        const k = Math.min(1, (this.stateT - 1.75) / 1.1);
        const dropK = Math.min(1, k / 0.55);
        const fHero = sampleTunnelFrame(1.5 + k * 4.5);
        const dropY = (1 - dropK * dropK) * 3.6;
        if (dropK >= 1 && !this.holeLandPlayed) {
          this.holeLandPlayed = true;
          sound.playLand();
          this.shakeTrauma = 0.28;
        }
        this.player.pos.set(
          fHero.pos[0] + fHero.up[0] * dropY,
          fHero.pos[1] + fHero.up[1] * dropY,
          fHero.pos[2] + fHero.up[2] * dropY,
        );
        this.player.yaw = Math.atan2(fHero.forward[0], fHero.forward[2]);
        heroMode = dropY > 0.2 ? "shock" : "walk";
        heroSquash = dropK >= 1 && k < 0.72 ? -0.32 : 0;
        heroExpr = "determined";

        // Show Thief already sprinting ahead inside the Earth Tunnel!
        const fThief = sampleTunnelFrame(12.5 + k * 5.0);
        this.thiefPos.set(fThief.pos[0], fThief.pos[1], fThief.pos[2]);
        this.thiefYaw = Math.atan2(fThief.forward[0], fThief.forward[2]);
        thiefMode = "walk";

        subtitle = "You land on the underground slide — the Thief is right ahead!";
        this.camPos.set(
          fHero.pos[0] - fHero.forward[0] * 5.4 + fHero.up[0] * 2.4,
          fHero.pos[1] - fHero.forward[1] * 5.4 + fHero.up[1] * 2.4,
          fHero.pos[2] - fHero.forward[2] * 5.4 + fHero.up[2] * 2.4,
        );
        this.camLook.set(
          fHero.pos[0] + fHero.forward[0] * 7.5 + fHero.up[0] * 1.1,
          fHero.pos[1] + fHero.forward[1] * 7.5 + fHero.up[1] * 1.1,
          fHero.pos[2] + fHero.forward[2] * 7.5 + fHero.up[2] * 1.1,
        );
        if (this.stateT >= 2.85) {
          this.enterState("SLIDE_CHASE");
        }
      }
    } else if (this.state === "SLIDE_CHASE") {
      // =========================================================================
      // SCENE B — UNDERGROUND SLIDING CHASE (24 OBSTACLES ACROSS 4 ZONES)
      // =========================================================================
      hudMode = "chase";
      const zone = getZoneForDistance(this.slideDist);
      activePreset =
        zone === "earth_tunnel"
          ? PRESET_EARTH_TUNNEL
          : zone === "insect_nest"
            ? PRESET_INSECT_NEST
            : zone === "crystal_cavern"
              ? STYLE_PRESETS.chamber
              : PRESET_BUNKER_APPROACH;

      objective = `Pursue the Thief · ${ZONE_LABELS[zone]}`;

      // Fast underground sliding speed (12.0 -> 20.5 m/s) with responsive joystick forward-boost / back-brake & mud slow!
      const speedMod = input.moveY > 0.35 ? 1.18 : input.moveY < -0.45 ? 0.88 : 1.0;
      const targetSpd = getTargetSlideSpeed(this.slideDist) * speedMod * (this.slideMudTimer > 0 ? 0.72 : 1.0);
      this.slideMudTimer = Math.max(0, this.slideMudTimer - simDt);
      this.slideSpeed += (targetSpd - this.slideSpeed) * Math.min(1, simDt * 5.0);
      this.slideDist += this.slideSpeed * simDt;

      // Snappy lateral steering tuned for responsive mobile touch & keyboard dodging (9.6 m/s)
      const steer = input.moveX;
      this.slideLateralX += steer * 9.6 * simDt;
      this.slideLateralX = Math.max(-TUNNEL_HALF_WIDTH + 0.55, Math.min(TUNNEL_HALF_WIDTH - 0.55, this.slideLateralX));

      // Crisp high-speed jump (~0.58s air arc clearing beams & rails cleanly)
      if (input.jumpPressed && this.slideJumpY <= 0.02) {
        this.slideJumpVel = 8.8;
        this.slideDuckTimer = 0;
        sound.playJump();
      }
      if (this.slideJumpY > 0 || this.slideJumpVel > 0) {
        this.slideJumpY += this.slideJumpVel * simDt;
        this.slideJumpVel -= 30.0 * simDt;
        if (this.slideJumpY <= 0) {
          this.slideJumpY = 0;
          this.slideJumpVel = 0;
          sound.playLand();
        }
      }

      // Duck: tap DUCK / S / Down / C for a full 0.85s slide-crouch, or hold to stay crouched!
      const wasDucking = this.slideDuckTimer > 0.05;
      if (input.duckPressed) {
        this.slideDuckTimer = Math.max(this.slideDuckTimer, SLIDE_DUCK_TAP_DURATION);
        if (this.slideJumpY > 0.05) {
          this.slideJumpVel = Math.min(this.slideJumpVel, -22.0);
        }
        if (!wasDucking) {
          sound.playDodge();
        }
      }
      if (input.duckHeld || input.moveY < -0.5) {
        this.slideDuckTimer = Math.max(this.slideDuckTimer, SLIDE_DUCK_HOLD_REFRESH);
        if (this.slideJumpY > 0.05) {
          this.slideJumpVel = Math.min(this.slideJumpVel, -20.0);
        }
      }
      if (this.slideDuckTimer > 0) {
        this.slideDuckTimer = Math.max(0, this.slideDuckTimer - simDt);
      }
      const isDucking = this.slideDuckTimer > 0 && this.slideJumpY <= 0.12;
      this.heroDuckVisual += ((isDucking ? 1 : 0) - this.heroDuckVisual) * Math.min(1, simDt * 18.0 + (isDucking && this.heroDuckVisual < 0.2 ? 0.45 : 0));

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
        pulseActive: this.pulseShield.activeSec > 0,
      };

      const obsRange = computeActiveObstacleRange(LEVEL2_OBSTACLES, this.slideDist, 5, 48);
      for (let oi = obsRange.start; oi < obsRange.end; oi++) {
        const obs = LEVEL2_OBSTACLES[oi];
        const ahead = obs.distance - this.slideDist;
        if (!this.shatteredObsIds.has(obs.id) && ahead > 0 && ahead < obs.warningSeconds * this.slideSpeed) {
          if (obs.type === "crystal_barrier") {
            this.alertPrompt = "CRYSTAL BARRIER — USE PULSE SHIELD!";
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
          this.hitstopTimer = obs.type === "crystal_barrier" ? 0.05 : 0.025;
          this.shakeTrauma = Math.min(1, this.shakeTrauma + (obs.type === "crystal_barrier" ? 0.4 : 0.22));
          sound.playAttack();
          this.showToast(`Pulse Shield Destroyed ${obs.name}!`, 1.2);
        }
        if (res.mudSlow && this.pulseShield.activeSec <= 0) {
          this.slideMudTimer = 0.45;
        }
        if (
          res.hit &&
          !this.hitObsIds.has(obs.id) &&
          this.invulnTimer <= 0 &&
          this.pulseShield.activeSec <= 0 &&
          !this.outOfHearts
        ) {
          this.hitObsIds.add(obs.id);
          this.onSlideObstacleCollision(obs);
          break;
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
      heroMode = this.slideJumpY > 0.15 ? "shock" : isDucking ? "crouch" : "walk";
      heroSquash = isDucking ? 0.16 : 0;
      heroTilt = steer * 11;
      heroExpr = isDucking ? "scowl" : "determined";
      this.hero.group.scale.set(1 + this.heroDuckVisual * 0.16, 1 - this.heroDuckVisual * 0.34, 1);

      // Deterministic Thief ahead on the spline (closes gap near Obs 23 stumble!)
      const targetLead = this.slideDist > 518 ? 7.5 : 13.5;
      this.slideThiefDist += (this.slideDist + targetLead - this.slideThiefDist) * Math.min(1, simDt * 3.8);
      const tFrame = sampleTunnelFrame(this.slideThiefDist);
      const tPose = evaluateThiefOnTunnel(this.slideThiefDist, totalTime);
      this.thiefPos.set(
        tFrame.pos[0] + tFrame.right[0] * tPose.lateralX + tFrame.up[0] * tPose.jumpY,
        tFrame.pos[1] + tFrame.right[1] * tPose.lateralX + tFrame.up[1] * tPose.jumpY,
        tFrame.pos[2] + tFrame.right[2] * tPose.lateralX + tFrame.up[2] * tPose.jumpY,
      );
      this.thiefYaw = Math.atan2(tFrame.forward[0], tFrame.forward[2]);
      thiefMode = tPose.anim === "jumping_obstacle" ? "shock" : tPose.ducking ? "crouch" : tPose.anim === "looking_backward" ? "point" : "walk";
      thiefSquash = tPose.ducking ? 0.16 : 0;
      thiefTilt = tPose.anim === "sliding_left" ? -10 : tPose.anim === "sliding_right" ? 10 : 0;
      this.thief.group.scale.set(tPose.ducking ? 1.12 : 1.0, tPose.ducking ? 0.72 : 1.0, 1.0);

      // Predictive Chase Camera: elevated, follows tunnel curvature with smooth banking & high-speed FOV!
      const lookFrame = sampleTunnelFrame(this.slideDist + 12.5);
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
      this.camPos.lerp(this.desiredCamPos, Math.min(1, simDt * 10.0 + (this.stateT < 0.05 ? 1 : 0)));
      this.camLook.lerp(this.desiredCamLook, Math.min(1, simDt * 12.0 + (this.stateT < 0.05 ? 1 : 0)));
      this.camBank += (pFrame.bankRad - this.camBank) * Math.min(1, simDt * 6.0);
      targetFov = 52 + Math.max(0, (this.slideSpeed - 12.0) / 8.5) * 10.5;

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
      const ev = stepThiefCombat(
        this.thiefCombat,
        this.player.pos,
        this.dodgeTimer > 0,
        simDt,
        10.5,
        this.bunker.colliders,
      );
      if (ev.telegraphLabel) this.alertPrompt = ev.telegraphLabel;
      if (ev.playerHit) this.damagePlayer(1, "the Masked Thief");

      // Shadow afterimage trail during Thief's fast lunge
      if (this.thiefCombat.action === "lunge") {
        this.afterimageTimer -= simDt;
        if (this.afterimageTimer <= 0) {
          this.afterimageTimer = 0.085;
          this.vfx.spawnAfterimage(this.thiefCombat.x, 0, this.thiefCombat.z, "#f43f5e", 0.96);
        }
      }

      if (input.attackPressed && this.attackCooldown <= 0) {
        const swing = advanceComboStep(this.combo);
        this.currentSwingStep = swing.swingStep;
        this.currentSwingColor = swing.isCounter ? "#fef08a" : swing.swingStep === 3 ? "#fde047" : swing.swingStep === 2 ? "#60a5fa" : "#38bdf8";
        this.attackCooldown = swing.swingStep === 3 ? 0.44 : 0.34;
        this.attackVisualTimer = swing.swingStep === 3 ? 0.28 : 0.22;
        this.aimAndLungeHero(this.thiefCombat.x, this.thiefCombat.z, 4.4, swing.swingStep === 3 ? 0.5 : 0.36);

        const distThief = Math.hypot(this.thiefCombat.x - this.player.pos.x, this.thiefCombat.z - this.player.pos.z);
        if (checkBladeClash(this.thiefCombat.action, distThief)) {
          // Dramatic Blade Clash! Recoil both apart, stagger Thief, drop 3 glowing Gravity Shards!
          sound.playClash();
          this.hitstopTimer = 0.085;
          this.shakeTrauma = 0.55;
          const mx = (this.player.pos.x + this.thiefCombat.x) * 0.5;
          const mz = (this.player.pos.z + this.thiefCombat.z) * 0.5;
          const dx = this.thiefCombat.x - this.player.pos.x;
          const dz = this.thiefCombat.z - this.player.pos.z;
          const len = Math.hypot(dx, dz) || 1;
          this.thiefCombat.x += (dx / len) * 1.45;
          this.thiefCombat.z += (dz / len) * 1.45;
          this.player.pos.x -= (dx / len) * 1.1;
          this.player.pos.z -= (dz / len) * 1.1;
          this.thiefCombat.action = "staggered";
          this.thiefCombat.timer = 1.15;
          this.thiefCombat.hitFlash = 0.35;
          registerComboHit(this.combo);
          this.vfx.spawnHitBurst(mx, 1.2, mz, "#fde047", { count: 18, speed: 6.8, ringScale: 4.5 });
          this.spawnPopup(mx, 2.25, mz, "CLASH!", "#fde047", true, 0.92);
          spawnChainOrbCluster(this.chainOrbs, "shard", mx, mz, 3, 1, 10.5, 0, this.stateT * 2.3);
        } else {
          sound.playComboSlash(swing.swingStep);
          const didChain = swing.isFinisher || swing.isCounter;
          if (didChain) {
            this.triggerCombatChain(this.player.pos.x, this.player.pos.z, 5.8);
          }
          if (applyPlayerHitToThief(this.thiefCombat, this.player.pos, this.bunker.colliders, 10.5)) {
            registerComboHit(this.combo);
            this.hitstopTimer = swing.isFinisher ? 0.075 : 0.05;
            this.shakeTrauma = swing.isFinisher ? 0.45 : 0.3;
            const mx = (this.player.pos.x + this.thiefCombat.x) * 0.5;
            const mz = (this.player.pos.z + this.thiefCombat.z) * 0.5;
            this.vfx.spawnHitBurst(mx, 1.15, mz, swing.isFinisher ? "#fde047" : "#38bdf8", {
              count: swing.isFinisher ? 16 : 11,
              speed: swing.isFinisher ? 6.4 : 5.4,
              ringScale: swing.isFinisher ? 4.2 : 3.2,
            });
            this.spawnPopup(
              this.thiefCombat.x,
              2.05,
              this.thiefCombat.z,
              swing.isCounter ? "COUNTER!" : swing.isFinisher ? "FINISHER!" : "HIT!",
              swing.isFinisher || swing.isCounter ? "#fde047" : "#ffffff",
              swing.isFinisher || swing.isCounter,
            );
            if (this.thiefCombat.action === "defeated") {
              this.vfx.spawnHitBurst(this.thiefCombat.x, 1.2, this.thiefCombat.z, "#fde047", { count: 20, speed: 6.8, ringScale: 5.4 });
              this.showToast("Thief Defeated!", 1.8);
              this.enterState("BOSS_INTRO");
            } else {
              spawnChainOrbCluster(this.chainOrbs, "shard", this.thiefCombat.x, this.thiefCombat.z, 2, 1, 10.5, 0, this.stateT * 1.7);
            }
          }
        }
      }

      // Solid physical separation between Hero and Thief (zero character merging!)
      separateSolidActors(
        this.player.pos,
        HERO_COLLISION_RADIUS,
        this.thiefCombat,
        THIEF_COLLISION_RADIUS,
        0.5,
        0.5,
      );
      resolveCircleVsAABBs(this.player.pos, this.player.pos.y, PHYS.height, HERO_COLLISION_RADIUS, this.bunker.colliders);
      resolveCircleVsAABBs(this.thiefCombat, 0, 1.58, THIEF_COLLISION_RADIUS, this.bunker.colliders);
      clampToCircle(this.player.pos, 12.6);
      clampToCircle(this.thiefCombat, 10.5);

      this.thiefPos.set(this.thiefCombat.x, 0, this.thiefCombat.z);
      this.thiefYaw = this.thiefCombat.yaw;
      thiefMode =
        this.thiefCombat.action === "staggered"
          ? "shock"
          : this.thiefCombat.action === "lunge" || this.thiefCombat.action === "spin"
            ? "point"
            : "walk";
      thiefExpr = this.thiefCombat.action === "staggered" ? "gasp" : "scowl";

      heroMode = this.attackVisualTimer > 0 ? "point" : this.dodgeTimer > 0 ? "shock" : groundMode(this.player.speedRatio);
      if (heroMode === "walk") heroTilt = walkTilt(this.player.speedRatio);
      this.updateCombatCam(simDt, this.thiefPos);
    } else if (this.state === "BOSS_INTRO") {
      // PRD 8.3: Thief reveals he was hired -> Red Alarm -> Giant Boss Door opens -> Burrow Guardian emerges!
      hudMode = "cinematic";
      bunkerAlarm = this.stateT > 3.8;
      bossGateOpen = this.stateT > 4.6;
      bossVisible = this.stateT > 4.8;
      activePreset = bunkerAlarm ? PRESET_BOSS_INTRO_ALARM : STYLE_PRESETS.chamber;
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
      activePreset = PRESET_BOSS_COMBAT;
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
      const ev = stepBossCombat(this.boss, this.player.pos, this.dodgeTimer > 0, simDt, 11.2, this.bunker.colliders);
      if (prevAction !== "slam" && this.boss.action === "slam") {
        sound.playBossSlam();
        this.shakeTrauma = 0.55;
        this.vfx.spawnHitBurst(this.boss.x, 0.25, this.boss.z, "#f97316", {
          count: 16,
          speed: 7.2,
          ringScale: 7.4,
        });
      }
      if (ev.pillarBonk) {
        sound.playBossSlam();
        this.shakeTrauma = 0.58;
        this.hitstopTimer = 0.06;
        this.vfx.spawnHitBurst(this.boss.x, 1.8, this.boss.z, "#fbbf24", {
          count: 16,
          speed: 6.4,
          ringScale: 5.2,
        });
        spawnChainOrbCluster(this.chainOrbs, "shard", this.boss.x, this.boss.z, 3, 6, 11.2, 0, this.stateT * 1.9);
        this.spawnPopup(this.boss.x, 3.0, this.boss.z, "STUNNED!", "#fbbf24", true, 0.9);
        this.showToast("Guardian Slammed a Pillar! Strike the Core!", 2.0);
      }
      if (ev.telegraphLabel) this.alertPrompt = ev.telegraphLabel;
      if (ev.playerHit) this.damagePlayer(1, "the Burrow Guardian");
      if (ev.spawnFallingStone) {
        this.bunker.spawnFallingStone(ev.spawnFallingStone[0], ev.spawnFallingStone[1]);
      }

      // Check Phase 2 falling ceiling boulder impacts (glowing Pulse Ball destroys colliding boulders!)
      for (const st of this.bunker.fallingStones) {
        if (st.active && st.y < 2.2) {
          const dStone = Math.hypot(this.player.pos.x - st.x, this.player.pos.z - st.z);
          if (this.pulseShield.activeSec > 0 && dStone < 2.4) {
            st.active = false;
            this.vfx.spawnHitBurst(st.x, Math.max(0.4, st.y), st.z, "#94a3b8", {
              count: 10,
              speed: 5.5,
              ringScale: 3.0,
            });
            sound.playAttack();
            this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.2);
            continue;
          }
          if (st.y < 1.2 && st.age > 0.9 && st.age < 1.2 && dStone < 1.35 && this.dodgeTimer <= 0) {
            this.damagePlayer(1, "a Falling Boulder");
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

      // Player Melee Attack (3-hit combo + Counter Finisher + Domino Chain trigger!)
      if (input.attackPressed && this.attackCooldown <= 0) {
        const swing = advanceComboStep(this.combo);
        this.currentSwingStep = swing.swingStep;
        this.currentSwingColor = swing.isCounter ? "#fef08a" : swing.swingStep === 3 ? "#fde047" : swing.swingStep === 2 ? "#60a5fa" : "#38bdf8";
        this.attackCooldown = swing.swingStep === 3 ? 0.44 : 0.34;
        this.attackVisualTimer = swing.swingStep === 3 ? 0.28 : 0.22;
        this.aimAndLungeHero(this.boss.x, this.boss.z, 5.6, swing.swingStep === 3 ? 0.46 : 0.34);
        sound.playComboSlash(swing.swingStep);
        if (swing.isFinisher || swing.isCounter) {
          this.triggerCombatChain(this.player.pos.x, this.player.pos.z, 6.2);
        }
        const hit = applyPlayerHitToBoss(this.boss, this.player.pos, false);
        if (hit.dealt > 0) {
          const extra = Math.round(hit.dealt * (swing.dmgMult - 1));
          const totalDealt = hit.dealt + extra;
          if (extra > 0) {
            this.boss.hp = Math.max(0, this.boss.hp - extra);
          }
          registerComboHit(this.combo);
          this.hitstopTimer = hit.weakPoint || swing.isFinisher ? 0.068 : 0.032;
          this.shakeTrauma = Math.min(1, this.shakeTrauma + (hit.weakPoint || swing.isFinisher ? 0.46 : 0.18));
          const mx = this.player.pos.x + (this.boss.x - this.player.pos.x) * 0.48;
          const mz = this.player.pos.z + (this.boss.z - this.player.pos.z) * 0.48;
          this.vfx.spawnHitBurst(mx, 1.45, mz, hit.weakPoint || swing.isFinisher ? "#fde047" : "#e2e8f0", {
            count: hit.weakPoint || swing.isFinisher ? 15 : 9,
            speed: hit.weakPoint || swing.isFinisher ? 6.4 : 4.4,
            ringScale: hit.weakPoint || swing.isFinisher ? 4.6 : 2.6,
          });
          this.spawnPopup(
            this.boss.x,
            2.65,
            this.boss.z,
            swing.isCounter ? `COUNTER -${totalDealt}` : hit.weakPoint ? `CRIT -${totalDealt}` : `-${totalDealt}`,
            hit.weakPoint || swing.isCounter || swing.isFinisher ? "#fde047" : "#f8fafc",
            hit.weakPoint || swing.isCounter || swing.isFinisher,
          );
          if (hit.weakPoint || swing.isFinisher) {
            spawnChainOrbCluster(this.chainOrbs, "shard", this.boss.x, this.boss.z, hit.weakPoint ? 2 : 1, 5, 11.2, 0, this.stateT * 2.1);
          }
          this.checkGuardianSealShatter();
          if (hit.weakPoint) this.showToast(`Weak Point Hit! -${totalDealt}`, 0.9);
          if (this.boss.hp <= 0) {
            this.boss.action = "defeated";
            this.boss.timer = 0;
            this.vfx.spawnHitBurst(this.boss.x, 1.8, this.boss.z, "#fde047", { count: 22, speed: 7.5, ringScale: 7.2 });
            sound.playVictory();
            this.showToast("The Burrow Guardian Defeated!", 2.5);
            this.enterState("CORE_RECOVERY");
          }
        }
      }

      // Solid physical separation: Hero vs Burrow Guardian & defeated Thief
      if (this.boss.action !== "burrow_down" && this.boss.action !== "burrow_track") {
        separateSolidActors(
          this.player.pos,
          HERO_COLLISION_RADIUS,
          this.boss,
          GUARDIAN_COLLISION_RADIUS,
          1.0,
          0.0,
        );
      }
      if (this.thief.group.visible) {
        separateSolidActors(
          this.player.pos,
          HERO_COLLISION_RADIUS,
          this.thiefPos,
          THIEF_COLLISION_RADIUS,
          1.0,
          0.0,
        );
      }
      resolveCircleVsAABBs(this.player.pos, this.player.pos.y, PHYS.height, HERO_COLLISION_RADIUS, this.bunker.colliders);
      clampToCircle(this.player.pos, 12.6);

      heroMode = this.attackVisualTimer > 0 ? "point" : this.dodgeTimer > 0 ? "shock" : groundMode(this.player.speedRatio);
      if (heroMode === "walk") heroTilt = walkTilt(this.player.speedRatio);
      this._bossFocus.set(this.boss.x, Math.max(1.2, this.boss.y + 1.5), this.boss.z);
      this.updateCombatCam(simDt, this._bossFocus);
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
      separateSolidActors(this.player.pos, HERO_COLLISION_RADIUS, this.boss, GUARDIAN_COLLISION_RADIUS, 1.0, 0.0);
      if (this.thief.group.visible) {
        separateSolidActors(this.player.pos, HERO_COLLISION_RADIUS, this.thiefPos, THIEF_COLLISION_RADIUS, 1.0, 0.0);
      }
      resolveCircleVsAABBs(this.player.pos, this.player.pos.y, PHYS.height, HERO_COLLISION_RADIUS, this.bunker.colliders);
      clampToCircle(this.player.pos, 12.6);
      heroMode = groundMode(this.player.speedRatio);
      heroTilt = walkTilt(this.player.speedRatio);
      this.updateThirdPersonCam(simDt, this.bunker.colliders, 6.2, 1.4);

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
    if (this._town?.root.visible) {
      this._town.update(totalTime, camera.position, {
        corePresent: this.coreInMachine,
        wellOpen: this.wellOpen,
        wellHatchSnap: this.state === "HOLE_JUMP",
        alarmRed: townAlarmRed,
        thiefFleeing: this.state === "TOWN_CHASE" || this.state === "HOLE_JUMP",
        glassShatterAge: this.glassShatterAge,
        showWellArrow:
          this.state === "TOWN_CHASE" && (this.thiefWellStage === "diving" || this.thiefWellStage === "gone"),
      });
    }
    if (this._bunker?.root.visible) {
      this._bunker.update(totalTime, simDt, {
        alarmRed: bunkerAlarm,
        bossGateOpen,
        bossVisible,
        boss: this.boss,
        gravityBeamAge: this.gravityBeamAge,
        coreDropped: this.coreDropped,
        elevatorPowered: this.elevatorPowered,
        elevatorLiftY: this.elevatorLiftY,
        thiefTelegraph:
          this.state === "THIEF_COMBAT"
            ? {
                x: this.thiefCombat.x,
                z: this.thiefCombat.z,
                yaw: this.thiefCombat.yaw,
                action: this.thiefCombat.action,
              }
            : null,
      });
    }

    // ---- Practical Character Accent Light ----
    if (this.state === "BOSS_COMBAT" && this.boss.armorOpen > 0.2) {
      STYLE_UNIFORMS.uCharAccentPos.value.set(this.boss.x, this.boss.y + 2.5, this.boss.z);
      STYLE_UNIFORMS.uCharAccentCol.value.set("#38bdf8");
      STYLE_UNIFORMS.uCharAccentIntensity.value = 1.25 * this.boss.armorOpen;
    } else if (this.heldCoreOverride) {
      STYLE_UNIFORMS.uCharAccentPos.value.copy(this.heldCoreOverride);
      STYLE_UNIFORMS.uCharAccentCol.value.set("#38bdf8");
      STYLE_UNIFORMS.uCharAccentIntensity.value = 1.35;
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
      hitFlash: this.heroHitFlash > 0 ? Math.min(1, this.heroHitFlash * 4.0) : 0,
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
        hitFlash: this.state === "THIEF_COMBAT" && this.thiefCombat.hitFlash > 0 ? Math.min(1, this.thiefCombat.hitFlash * 2.8) : 0,
      });
    }

    // Held Core visual (genuinely anchored in Thief's or Hero's hand, not floating over head!)
    if (this.heldCoreOverride) {
      this.heldCoreMesh.visible = true;
      this.heldCoreMesh.position.copy(this.heldCoreOverride);
      this.heldCoreMesh.scale.setScalar(1.0);
      this.heldCoreMesh.rotation.y = totalTime * 3.4;
      this.heldCoreMesh.rotation.z = Math.sin(totalTime * 2.4) * 0.25;
    } else if (this.hasCore) {
      this.heldCoreMesh.visible = true;
      const fx = Math.sin(this.player.yaw);
      const fz = Math.cos(this.player.yaw);
      this.heldCoreMesh.position.set(
        this.player.pos.x + fx * 0.42,
        this.player.pos.y + 1.12,
        this.player.pos.z + fz * 0.42,
      );
      this.heldCoreMesh.scale.setScalar(0.95);
      this.heldCoreMesh.rotation.y = totalTime * 3.0;
    } else if (!this.coreInMachine && !this.coreDropped && this.thief.group.visible && this.thiefCombat.action !== "defeated") {
      this.heldCoreMesh.visible = true;
      const fx = Math.sin(this.thiefYaw);
      const fz = Math.cos(this.thiefYaw);
      const rx = Math.cos(this.thiefYaw);
      const rz = -Math.sin(this.thiefYaw);
      const sc = this.thief.group.scale.x;
      const yOff = this.thiefWellStage === "waiting" ? 1.56 : 1.08;
      this.heldCoreMesh.position.set(
        this.thiefPos.x + (fx * 0.34 + rx * 0.38) * sc,
        this.thiefPos.y + yOff * sc,
        this.thiefPos.z + (fz * 0.34 + rz * 0.38) * sc,
      );
      this.heldCoreMesh.scale.setScalar(0.92 * sc);
      this.heldCoreMesh.rotation.y = totalTime * 3.2;
    } else {
      this.heldCoreMesh.visible = false;
    }

    // Glowing Protective Pulse Ball VFX enclosing the Hero for 3 full seconds!
    if (this.pulseShield.activeSec > 0) {
      this.pulseWaveGroup.visible = true;
      const rem = this.pulseShield.activeSec;
      const fadeEnd = rem < 0.5 ? 0.55 + Math.sin(totalTime * 34) * 0.35 : 1.0;
      const breathe = 1.0 + Math.sin(totalTime * 11) * 0.045;
      this.pulseWaveGroup.position.set(this.player.pos.x, this.player.pos.y + 0.92, this.player.pos.z);
      this.pulseWaveGroup.rotation.set(0, totalTime * 1.4, 0);
      this.pulseWaveGroup.scale.setScalar(breathe);
      this.pulseRingA.rotation.z = totalTime * 3.8;
      this.pulseRingB.rotation.z = -totalTime * 3.1;
      this.pulseBallMat.uniforms.uTime.value = totalTime;
      this.pulseBallMat.uniforms.uOpacity.value = 0.94 * fadeEnd;
      this.pulseCoreMat.opacity = 0.18 * fadeEnd;
      this.pulseRingMat.opacity = 0.86 * fadeEnd;
      STYLE_UNIFORMS.uCharAccentPos.value.set(this.player.pos.x, this.player.pos.y + 1.0, this.player.pos.z);
      STYLE_UNIFORMS.uCharAccentCol.value.set("#38bdf8");
      STYLE_UNIFORMS.uCharAccentIntensity.value = 1.35 * fadeEnd;
    } else {
      this.pulseWaveGroup.visible = false;
    }

    // Directional Crescent Slash Arc VFX (Hero 3-hit combo & Thief) + Floating Chain Orbs
    updateSlashArcMesh(
      this.heroSlash,
      this.player.pos.x,
      this.player.pos.y + 1.05,
      this.player.pos.z,
      this.player.yaw,
      this.attackVisualTimer,
      this.currentSwingStep === 3 ? 0.28 : 0.22,
      1.05,
      this.currentSwingStep,
      this.currentSwingColor,
    );
    this.vfx.syncChainOrbs(this.chainOrbs, totalTime);
    if (
      this.state === "THIEF_COMBAT" &&
      (this.thiefCombat.action === "lunge" || this.thiefCombat.action === "spin")
    ) {
      const dur = this.thiefCombat.action === "lunge" ? 0.38 : 0.48;
      updateSlashArcMesh(
        this.thiefSlash,
        this.thiefCombat.x,
        1.02,
        this.thiefCombat.z,
        this.thiefCombat.yaw,
        Math.max(0.02, this.thiefCombat.timer),
        dur,
        this.thiefCombat.action === "spin" ? 1.18 : 1.0,
      );
    } else {
      this.thiefSlash.visible = false;
    }

    // ---- Build Level 2 HUD Snapshot ----
    let passedObs = 0;
    for (let i = 0; i < LEVEL2_OBSTACLES.length; i++) {
      if (this.slideDist >= LEVEL2_OBSTACLES[i].distance) passedObs++;
    }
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
      gravityPulseCooldown:
        this.pulseShield.activeSec > 0 ? 1 : Math.min(1, this.pulseShield.cooldownSec / GRAVITY_PULSE_COOLDOWN),
      gravityPulseCooldownSec: Math.max(0, this.pulseShield.cooldownSec),
      gravityPulseActive: this.pulseShield.activeSec > 0,
      gravityPulseActiveSec: Math.max(0, this.pulseShield.activeSec),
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
      outOfHearts: this.outOfHearts,
      outReason: this.outReason,
      outLocationLabel: this.outLocationLabel,
      comboStreak: this.combo.streak,
      comboStep: this.combo.step,
      perfectDodgeActive: this.combo.counterWindowSec > 0,
      readyChainOrbs:
        this.state === "THIEF_COMBAT" || this.state === "BOSS_COMBAT"
          ? countReadyChainOrbs(this.chainOrbs, this.player.pos.x, this.player.pos.z, 8.6)
          : 0,
      activeChainCount: this.combo.activeChainCount,
      popups: this.projectPopups(camera),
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
      const dEnemy =
        this.state === "THIEF_COMBAT"
          ? Math.hypot(this.thiefCombat.x - this.player.pos.x, this.thiefCombat.z - this.player.pos.z)
          : this.state === "BOSS_COMBAT"
            ? Math.hypot(this.boss.x - this.player.pos.x, this.boss.z - this.player.pos.z)
            : 999;
      const enemyAction =
        this.state === "THIEF_COMBAT"
          ? this.thiefCombat.action
          : this.state === "BOSS_COMBAT"
            ? this.boss.action
            : "";
      if (isPerfectDodgeWindow(enemyAction, dEnemy, this.state === "BOSS_COMBAT" ? 6.4 : 4.6)) {
        this.combo.counterWindowSec = 2.1;
        this.combo.timeSnapSec = 0.22;
        sound.playPerfectDodge();
        this.vfx.spawnAfterimage(this.player.pos.x, this.player.pos.y, this.player.pos.z, "#38bdf8", 1.12);
        this.spawnPopup(this.player.pos.x, this.player.pos.y + 2.1, this.player.pos.z, "TIME SNAP!", "#38bdf8", true, 0.9);
      } else {
        sound.playDodge();
        this.vfx.spawnAfterimage(this.player.pos.x, this.player.pos.y, this.player.pos.z, "#94a3b8", 0.95);
      }
    }

    if (this.dodgeTimer > 0) {
      this.player.pos.x += this.dodgeDirX * 11.5 * dt;
      this.player.pos.z += this.dodgeDirZ * 11.5 * dt;
      this.player.yaw = Math.atan2(this.dodgeDirX, this.dodgeDirZ);
      resolveCircleVsAABBs(
        this.player.pos,
        this.player.pos.y,
        PHYS.height,
        HERO_COLLISION_RADIUS,
        this.bunker.colliders,
      );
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
      if (this.player.grounded && groundMode(this.player.speedRatio) === "walk") {
        sound.playStep(this.player.speedRatio > 0.65);
      }
    }

    // Clamp cleanly inside circular underground bunker wall (radius 12.6m)
    clampToCircle(this.player.pos, 12.6);
  }

  /** Push Hero cleanly outside Townspeople so NPCs act as solid obstacles without trapping Hero in walls. */
  private separateHeroFromTownNpcs(): void {
    const npcs = this.town.npcPositions;
    let pushed = false;
    for (let i = 0; i < npcs.length; i++) {
      if (
        separateSolidActors(
          this.player.pos,
          HERO_COLLISION_RADIUS,
          npcs[i],
          NPC_COLLISION_RADIUS,
          1.0,
          0.0,
        )
      ) {
        pushed = true;
      }
    }
    if (pushed) {
      resolveCircleVsAABBs(
        this.player.pos,
        this.player.pos.y,
        PHYS.height,
        HERO_COLLISION_RADIUS,
        this.town.colliders,
      );
    }
  }

  /** Auto-orient Hero toward the nearest combat target and take a crisp forward lunge step on attack. */
  private aimAndLungeHero(targetX: number, targetZ: number, maxAimDist: number, lungeDist: number): void {
    const dx = targetX - this.player.pos.x;
    const dz = targetZ - this.player.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.05 && d <= maxAimDist) {
      const nx = dx / d;
      const nz = dz / d;
      this.player.yaw = Math.atan2(nx, nz);
      if (d > 1.35) {
        const step = Math.min(lungeDist, d - 1.25);
        this.player.pos.x += nx * step;
        this.player.pos.z += nz * step;
        resolveCircleVsAABBs(
          this.player.pos,
          this.player.pos.y,
          PHYS.height,
          HERO_COLLISION_RADIUS,
          this.bunker.colliders,
        );
      }
    }
  }

  private updateThirdPersonCam(dt: number, colliders: ReadonlyArray<BoxCollider>, dist: number, focusYOff: number): void {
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
    const hitDist = raycastCameraColliders(this.desiredCamLook, this.rayDir, fullDist, colliders);
    if (hitDist !== null && hitDist < fullDist - 0.35 && hitDist > 1.8) {
      this.desiredCamPos.copy(this.desiredCamLook).addScaledVector(this.rayDir, hitDist - 0.35);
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

  getPerfMetrics(): { activeZone: string; mountedObstacles: number } {
    if (this._tunnel?.root.visible) {
      return {
        activeZone: `tunnel_zone_${getZoneForDistance(this.slideDist)}`,
        mountedObstacles: this._tunnel.getActiveObstacleCount(),
      };
    }
    if (this._bunker?.root.visible) {
      return { activeZone: "bunker", mountedObstacles: 0 };
    }
    return { activeZone: "town", mountedObstacles: 0 };
  }

  dispose(): void {
    this.releaseWorld("town");
    this.releaseWorld("tunnel");
    this.releaseWorld("bunker");
    this.hero.dispose();
    this.thief.dispose();
    this.vfx.dispose();
    disposeObject3D(this.root);
  }
}

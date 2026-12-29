/**
 * Level 4 — The Stolen Diamond Master Controller (`src/game/level4/Level04Controller.ts`).
 *
 * Uses `SceneLifecycleManager` so ONLY ONE sub-world (`cave`, `chase`, `altar`) is in VRAM at once:
 *  - Act 1: CAVE_HEIST      — Animated underground cavern cutscene (steal Diamond, wake Red Ogre Giant)
 *  - Act 2: OZ_CHASE        — One-minute chase across five landscapes with 90° turns & Giant
 *  - Act 3: TRAP_ESCAPE     — Cracked Trapbridge climax: cut glowing rope latch, Giant plunges into pit
 *  - Act 4: ALTAR_FINALE    — Sunlit grounded temple: shatter 2-color seal & fit Diamond into Ancient Altar
 *  - Finale: WORLD_REBORN   — Golden restoration sky beam & celebration petals -> LEVEL4_COMPLETE
 */
import * as THREE from "three";
import { SceneLifecycleManager } from "../../engine/performanceManager";
import {
  STYLE_PRESETS,
  STYLE_UNIFORMS,
  blendStylePresets,
  disposeObject3D,
  type StylePreset,
} from "../../engine/style_core";
import { HEIST_DURATION, IMPACT, stageHeist } from "./heist";
import { sound } from "../audio";
import {
  type ChainOrb,
  advanceComboStep,
  countReadyChainOrbs,
  createComboState,
  registerComboHit,
  spawnChainOrbCluster,
  stepChainOrbs,
  tickComboState,
  triggerChainDetonation,
} from "../chainCombat";
import { GameDoodleActor, HERO_OUTFIT } from "../character";
import { CombatVfxPool, createSlashArcMesh, updateSlashArcMesh } from "../combatVfx";
import {
  GRAVITY_PULSE_COOLDOWN,
  activatePulseShield,
  createPulseShieldState,
  resetPulseShieldAfterAd,
  stepPulseShield,
  type PulseShieldState,
} from "../level2/obstacles";
import { stepPlayerPhysics } from "../physics";
import {
  MAX_CHANCE_HEARTS,
  claimRewardedAdHearts,
  consumeChanceHeart,
  loadPlayerProgress,
  restartSameLevelWithoutAd,
  setPersistedCurrentLevel,
} from "../progressStorage";
import type { CombatPopupDto, HudSnapshot, InputState, PlayerState } from "../types";
import { buildAltarWorld, type AltarWorldBuild } from "./altarWorld";
import { buildCaveHeistWorld, buildSacredDiamondMesh, type CaveHeistWorldBuild } from "./caveHeistWorld";
import {
  BIOME_COUNT,
  CRYSTAL_GATE_COUNT,
  advanceChase,
  sceneryAt,
  gliderAt,
  OZ_BIOMES,
  OZ_CHASE_DURATION_SEC,
  SEGMENT_LENGTH,
  applyStumbleToOgre,
  checkChaseSegmentObstacle,
  createOgreChaserState,
  evaluateTrapStage,
  evaluateTurnInput,
  formatChaseClock,
  getBiomeForTime,
  getBiomeStartSegment,
  getBiomeStartTime,
  getChaseSegment,
  getRunSpeedForTime,
  laneToX,
  LANE_WIDTH,
  steerRunner,
  snapLaneIndex,
  loadLevel4Save,
  saveLevel4Save,
  stepOgreChaser,
  type OgreChaserState,
} from "./level4Logic";
import { buildOzChaseWorld, type OzChaseWorldBuild } from "./ozChaseWorld";
import {
  normalizeLevel4State,
  type ChasePowerupKind,
  type ChaseTurnDir,
  type Level4HudData,
  type Level4HudMode,
  type Level4SaveData,
  type Level4State,
} from "./types";

export interface Level4StepResult {
  preset: StylePreset;
  hud: HudSnapshot;
  focusDist: number;
  dofScale: number;
}

type ZoneKey = "cave" | "chase" | "altar";
type ZoneWorld = CaveHeistWorldBuild | OzChaseWorldBuild | AltarWorldBuild;

interface ActivePopup {
  id: number;
  text: string;
  color: string;
  xPct: number;
  yPct: number;
  age: number;
  life: number;
}

const LATCH_Z = SEGMENT_LENGTH * .56;
const PRESET_CAVE = blendStylePresets(STYLE_PRESETS.chamber, STYLE_PRESETS.cataclysm, 0.25);
const PRESET_BIOMES: StylePreset[] = [
  blendStylePresets(STYLE_PRESETS.day, STYLE_PRESETS.golden, .28),
  STYLE_PRESETS.day,
  blendStylePresets(STYLE_PRESETS.day, STYLE_PRESETS.chamber, .23),
  STYLE_PRESETS.day,
  blendStylePresets(STYLE_PRESETS.golden, STYLE_PRESETS.cataclysm, .18),
];
const PRESET_ALTAR = blendStylePresets(STYLE_PRESETS.day, STYLE_PRESETS.golden, 0.28);
const PRESET_REBORN = blendStylePresets(STYLE_PRESETS.day, STYLE_PRESETS.golden, 0.55);

export class Level04Controller {
  readonly root = new THREE.Group();
  private readonly lifecycle = new SceneLifecycleManager<ZoneKey, ZoneWorld>();
  private readonly hero: GameDoodleActor;
  private readonly carriedDiamond: THREE.Group;
  private readonly slashArc: THREE.Group;
  private readonly vfx: CombatVfxPool;
  private readonly onLevel4Completed?: () => void;

  private state: Level4State = "CAVE_HEIST";
  private save: Level4SaveData;

  private player: PlayerState = {
    pos: new THREE.Vector3(0, 0, 0),
    vel: new THREE.Vector3(0, 0, 0),
    yaw: Math.PI,
    gravDir: -1,
    visualRoll: 0,
    grounded: true,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    walkPhase: 0,
    speedRatio: 0,
    expr: "happy",
    exprTimer: 0,
    squash: 0,
    checkpointId: "ALTAR",
  };

  private playerHp = MAX_CHANCE_HEARTS;
  private outOfHearts = false;
  private outReason: string | null = null;
  private outLocationLabel: string | null = null;
  private elapsedSec = 0;
  private invulnTimer = 0;
  private hitFlashTimer = 0;
  private shakeTimer = 0;
  private shakeMag = 0;
  private hitstopTimer = 0;

  // Pulse / Shield & Slash timers
  private pulseState: PulseShieldState = createPulseShieldState();
  private attackCooldown = 0;
  private dodgeCooldown = 0;
  private slashTimer = 0;
  private slashDuration = 0.24;
  private slashColor = "#38bdf8";
  private lastSwingStep: 1 | 2 | 3 = 1;

  // Combo & Two-Color Chain orbs (Altar seal)
  private combo = createComboState();
  private chainOrbs: ChainOrb[] = [];
  private activeChainCount = 0;
  private popups: ActivePopup[] = [];
  private popupSeq = 1;

  // Act 1 — Cave Heist cutscene clock
  private heistTime = 0;
  private heistClicked = false;
  private heistRoared = false;
  private heistBoltPlayed = false;

  // Act 2 — One-minute chase state
  private chaseTimeSec = 0;
  private chaseDistanceM = 0;
  private lastDiamondAt = -10;
  private diamondChain = 0;
  private paceOffset = 0;
  private roadSpeed = 0;
  private stridePhase = 0;
  private chaseSegIndex = 0;
  private chaseLocalZ = 0;
  private targetLane: -1 | 0 | 1 = 0;
  private laneX = 0;
  private chaseY = 0;
  private chaseVy = 0;
  private slideTimer = 0;
  private stumbleTimer = 0;
  private cleanRunSec = 0;
  private lastBiomeIdx = 0;
  private shardsCollected = 0;
  private gatesSmashed = 0;
  private readonly smashedGates = new Set<number>();
  private readonly hitObstacles = new Set<number>();
  private readonly takenShards = new Map<string, boolean>();
  private readonly takenPowerups = new Set<number>();
  private activePowerup: ChasePowerupKind | null = null;
  private powerupTimeLeft = 0;
  private ogreChaser: OgreChaserState = createOgreChaserState();

  // Turn input buffer & smooth camera whip on 90° corner junctions
  private queuedTurn: ChaseTurnDir | null = null;
  private queuedTurnTimer = 0;
  private turnHandledSeg = -1;
  private jumpBuffer = 0;
  private lastBeat = -1;
  private flank = -1;
  private cameraX = 0;
  private cameraBank = 0;
  private cameraLift = 0;
  private landingTime = 0;
  private chaseLens = 0;
  private prevMoveX = 0;
  private prevMoveY = 0;
  private prevJump = false;
  private prevDuck = false;

  // Act 3 — Trap Escape Climax
  private trapTimer = 0;
  private trapRopeCut = false;
  private trapBooomPlayed = false;
  private trapAlertPlayed = false;

  // Act 4 — Altar Finale
  private altarSealBroken = false;
  private altarDiamondPlaced = false;
  private rebornTimer = 0;
  private dialogueSpeaker: string | null = null;
  private dialogueText: string | null = null;
  private alertPrompt: string | null = null;

  constructor(opts: { onLevel4Completed?: () => void; onWorldBuilt?: () => void } = {}) {
    this.onLevel4Completed = opts.onLevel4Completed;
    void opts.onWorldBuilt;
    this.save = loadLevel4Save();

    this.hero = new GameDoodleActor(HERO_OUTFIT);
    this.hero.group.visible = true;
    this.root.add(this.hero.group);

    this.carriedDiamond = buildSacredDiamondMesh(0.38);
    this.carriedDiamond.visible = false;
    this.root.add(this.carriedDiamond);

    this.slashArc = createSlashArcMesh(0.6, 2.2, "#38bdf8");
    this.slashArc.visible = false;
    this.root.add(this.slashArc);

    this.vfx = new CombatVfxPool(64, 16, 12, 16);
    this.root.add(this.vfx.group);

  }

  getPerfMetrics(): { activeZone: string; mountedObstacles: number } {
    return {
      activeZone: this.lifecycle.currentKey ?? "none",
      mountedObstacles: this.state === "OZ_CHASE" ? 7 : this.state === "TRAP_ESCAPE" ? 8 : 6,
    };
  }

  getState(): Level4State {
    return this.state;
  }

  private ensureZone(key: ZoneKey): ZoneWorld {
    return this.lifecycle.activate(
      key,
      () => {
        const w: ZoneWorld =
          key === "cave"
            ? buildCaveHeistWorld()
            : key === "chase"
              ? buildOzChaseWorld()
              : buildAltarWorld();
        this.root.add(w.group);
        return w;
      },
      (oldWorld) => {
        this.root.remove(oldWorld.group);
        oldWorld.group.traverse(o=>{ if (o instanceof THREE.InstancedMesh) o.dispose(); });
        disposeObject3D(oldWorld.group);
      },
    );
  }

  private releaseCurrentZone(): void {
    this.lifecycle.release((w) => {
      this.root.remove(w.group);
      w.group.traverse(o=>{ if (o instanceof THREE.InstancedMesh) o.dispose(); });
      disposeObject3D(w.group);
    });
  }

  private pushPopup(text: string, color: string, xPct = 50, yPct = 42): void {
    this.popups.push({
      id: this.popupSeq++,
      text,
      color,
      xPct,
      yPct,
      age: 0,
      life: 1.05,
    });
    if (this.popups.length > 6) this.popups.shift();
  }

  startFresh(): void {
    const prog = loadPlayerProgress();
    this.playerHp = Math.max(1, prog.level2Hearts);
    this.outOfHearts = prog.level2Hearts <= 0;
    this.outReason = null;
    this.outLocationLabel = null;
    this.elapsedSec = 0;
    this.shardsCollected = 0;
    this.gatesSmashed = 0;
    this.save = { ...this.save, checkpoint: "CP1", biomeCheckpoint: 0 };
    saveLevel4Save(this.save);
    setPersistedCurrentLevel(4);
    this.enterState("CAVE_HEIST", { outOfHearts: this.outOfHearts });
  }

  enterState(
    nextRaw: Level4State | string,
    opts?: { outOfHearts?: boolean; biome?: number },
  ): void {
    const next = normalizeLevel4State(nextRaw);
    this.state = next;
    this.outOfHearts = Boolean(opts?.outOfHearts);
    this.outReason = null;
    this.invulnTimer = 0.4;
    this.shakeTimer = 0;
    this.hitstopTimer = 0;
    this.hitFlashTimer = 0;
    this.slashTimer = 0;
    this.slashArc.visible = false;
    this.popups = [];
    this.chainOrbs = [];
    this.activeChainCount = 0;
    this.vfx.syncChainOrbs([], 0);
    this.pulseState = createPulseShieldState();
    this.attackCooldown = 0;
    this.dodgeCooldown = 0;
    this.dialogueSpeaker = null;
    this.dialogueText = null;
    this.alertPrompt = null;
    setPersistedCurrentLevel(4);

    if (next === "CAVE_HEIST") {
      this.ensureZone("cave");
      this.heistTime = 0;
      this.heistClicked = false;
      this.heistRoared = false;
      this.heistBoltPlayed = false;
      this.carriedDiamond.visible = false;
      this.hero.group.visible = true;
      return;
    }

    if (next === "OZ_CHASE") {
      const targetBiome =
        typeof opts?.biome === "number"
          ? Math.max(0, Math.min(BIOME_COUNT - 1, Math.floor(opts.biome)))
          : this.save.biomeCheckpoint;
      const world = this.ensureZone("chase") as OzChaseWorldBuild;
      world.trapBridge.group.visible = false;
      world.trackRoot.visible = true;
      world.ogre.root.visible = true;

      this.chaseTimeSec = getBiomeStartTime(targetBiome);
      this.chaseSegIndex = getBiomeStartSegment(targetBiome);
      this.chaseDistanceM = this.chaseSegIndex * SEGMENT_LENGTH;
      this.paceOffset = this.stridePhase = 0;
      this.lastDiamondAt = -10;
      this.roadSpeed = getRunSpeedForTime(this.chaseTimeSec,false,0);
      this.cameraX = this.cameraBank = this.cameraLift = this.landingTime = this.chaseLens = 0;
      this.flank = -1;
      this.chaseLocalZ = 0;
      this.targetLane = 0;
      this.laneX = 0;
      this.chaseY = 0;
      this.chaseVy = 0;
      this.slideTimer = 0;
      this.stumbleTimer = 0;
      this.cleanRunSec = 0;
      this.lastBiomeIdx = targetBiome;
      this.smashedGates.clear();
      this.hitObstacles.clear();
      this.takenShards.clear();
      this.takenPowerups.clear();
      this.activePowerup = null;
      this.powerupTimeLeft = 0;
      this.queuedTurn = null;
      this.queuedTurnTimer = 0;
      this.turnHandledSeg = -1;
      this.jumpBuffer = 0;
      this.lastBeat = -1;
      this.ogreChaser = createOgreChaserState();
      this.hero.group.visible = true;
      this.carriedDiamond.visible = true;
      this.save.biomeCheckpoint = targetBiome as 0 | 1 | 2 | 3 | 4;
      this.save.checkpoint = OZ_BIOMES[targetBiome].checkpointId;
      saveLevel4Save(this.save);
      world.applyBiomeVisuals(targetBiome);
      this.pushPopup(OZ_BIOMES[targetBiome].name.toUpperCase(), OZ_BIOMES[targetBiome].accentHex, 50, 32);
      return;
    }

    if (next === "TRAP_ESCAPE") {
      const world = this.ensureZone("chase") as OzChaseWorldBuild;
      world.applyBiomeVisuals(4);
      world.trackRoot.visible = false;
      world.wind.visible = false;
      world.trapBridge.group.visible = true;
      world.ogre.root.visible = true;
      this.trapTimer = 0;
      world.trapBridge.update(0,false,0);
      this.trapRopeCut = false;
      this.trapBooomPlayed = false;
      this.trapAlertPlayed = false;
      this.chaseTimeSec = OZ_CHASE_DURATION_SEC;
      this.save.checkpoint = "TRAP";
      saveLevel4Save(this.save);
      this.hero.group.visible = true;
      this.carriedDiamond.visible = true;
      return;
    }

    if (next === "ALTAR_FINALE") {
      const world = this.ensureZone("altar") as AltarWorldBuild;
      this.altarSealBroken = false;
      this.altarDiamondPlaced = false;
      this.rebornTimer = 0;
      this.player.pos.set(0, world.getFloorY(0, 9.2), 9.2);
      this.player.vel.set(0, 0, 0);
      this.player.yaw = Math.PI;
      this.player.grounded = true;
      this.hero.group.visible = true;
      this.carriedDiamond.visible = true;
      this.save.checkpoint = "ALTAR";
      saveLevel4Save(this.save);
      spawnChainOrbCluster(
        this.chainOrbs,
        "shard",
        world.sealPos.x - 1.1,
        world.sealPos.z,
        3,
        10,
        16,
        world.sealPos.z,
        0,
        true,
      );
      spawnChainOrbCluster(
        this.chainOrbs,
        "gear",
        world.sealPos.x + 1.1,
        world.sealPos.z,
        3,
        10,
        16,
        world.sealPos.z,
        1.1,
        true,
      );
      return;
    }

    if (next === "WORLD_REBORN") {
      this.ensureZone("altar");
      this.altarSealBroken = true;
      this.altarDiamondPlaced = true;
      this.rebornTimer = 0;
      this.carriedDiamond.visible = false;
      this.hero.group.visible = true;
      this.player.pos.set(0, 2.1, -9.0);
      this.player.yaw = Math.PI;
      sound.playVictory();
      return;
    }

    if (next === "LEVEL4_COMPLETE") {
      this.ensureZone("altar");
      this.altarSealBroken = true;
      this.altarDiamondPlaced = true;
      this.rebornTimer = 1;
      this.carriedDiamond.visible = false;
      this.save.sagaCompleted = true;
      if (this.save.bestTimeSec === null || this.elapsedSec < this.save.bestTimeSec) {
        this.save.bestTimeSec = Math.round(this.elapsedSec);
      }
      if (this.shardsCollected > this.save.bestShards) {
        this.save.bestShards = this.shardsCollected;
      }
      saveLevel4Save(this.save);
      this.onLevel4Completed?.();
    }
  }

  /** Instant warp helper called by the Pause Menu or URL query param (`?level4Biome=0..4`). */
  jumpToBiome(biomeIndex: number): void {
    this.enterState("OZ_CHASE", { biome: biomeIndex });
  }

  skipCinematic(): void {
    if (this.state === "CAVE_HEIST") {
      sound.playCheckpoint();
      this.enterState("OZ_CHASE", { biome: 0 });
    } else if (this.state === "TRAP_ESCAPE") {
      sound.playCheckpoint();
      this.enterState("ALTAR_FINALE");
    } else if (this.state === "WORLD_REBORN") {
      this.enterState("LEVEL4_COMPLETE");
    }
  }

  respawnAtCheckpoint(): void {
    const prog = loadPlayerProgress();
    this.playerHp = Math.max(1, prog.level2Hearts);
    this.outOfHearts = false;
    this.outReason = null;
    if (this.state === "OZ_CHASE" || this.save.checkpoint.startsWith("CP")) {
      this.enterState("OZ_CHASE", { biome: this.save.biomeCheckpoint });
    } else if (this.state === "TRAP_ESCAPE") {
      this.enterState("TRAP_ESCAPE");
    } else {
      this.enterState("ALTAR_FINALE");
    }
  }

  claimAdRevive(): void {
    claimRewardedAdHearts();
    this.playerHp = MAX_CHANCE_HEARTS;
    this.outOfHearts = false;
    this.outReason = null;
    resetPulseShieldAfterAd(this.pulseState);
    this.ogreChaser.gapM = 8.4;
    this.hitFlashTimer = 0;
    this.invulnTimer = 2.4;
    sound.playCheckpoint();
  }

  restartFromStartAfterDecliningAd(): void {
    restartSameLevelWithoutAd(4);
    this.startFresh();
  }

  private damagePlayer(reason: string, locationLabel: string): void {
    if (this.invulnTimer > 0 || this.outOfHearts) return;
    if (this.activePowerup === "shield") {
      this.activePowerup = null;
      this.powerupTimeLeft = 0;
      this.invulnTimer = .4;
      sound.playClash();
      this.pushPopup("SHIELD SAVED!", "#38bdf8", 50, 36);
      return;
    }
    const res = consumeChanceHeart(this.playerHp);
    this.playerHp = res.heartsRemaining;
    this.invulnTimer = .4;
    this.hitFlashTimer = 0.25;
    this.shakeTimer = 0.32;
    this.shakeMag = 0.45;
    sound.playHurt();
    this.pushPopup("−1 ♥  "+reason, "#ff887c", 50, 38);
    if (res.outOfHearts) {
      this.outOfHearts = true;
      this.outReason = reason;
      this.outLocationLabel = locationLabel;
    }
  }

  private triggerPulseOrAttack(worldX: number, worldY: number, worldZ: number): void {
    this.slashTimer = this.slashDuration;
    this.attackCooldown = 0.28;
    const swing = advanceComboStep(this.combo);
    this.lastSwingStep = swing.swingStep;
    this.slashColor = swing.swingStep === 3 ? "#facc15" : swing.swingStep === 2 ? "#f43f5e" : "#38bdf8";
    sound.playComboSlash(swing.swingStep);
    this.vfx.spawnHitBurst(worldX, worldY + 1.0, worldZ - 1.2, this.slashColor, { count: 14, speed: 6.2 });
    if (activatePulseShield(this.pulseState)) {
      sound.playGravityPulse();
    }
  }

  step(
    rawDt: number,
    totalTime: number,
    input: InputState,
    camera: THREE.PerspectiveCamera,
    paused: boolean,
    measuredFps: number,
  ): Level4StepResult {
    const running = this.state === "OZ_CHASE" || this.state === "TRAP_ESCAPE";
    const dt = paused || this.outOfHearts || (running && input.runnerHold) ? 0 : Math.min(rawDt, 0.05);
    if (this.state !== "OZ_CHASE") {
      const fov = this.state === "TRAP_ESCAPE" ? 57 : 48;
      if (camera.fov !== fov) { camera.fov=fov; camera.updateProjectionMatrix(); }
    }
    this.elapsedSec += dt;
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    this.slashTimer = Math.max(0, this.slashTimer - dt);
    this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    stepPulseShield(this.pulseState, dt);
    tickComboState(this.combo, dt);

    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].age += dt;
      if (this.popups[i].age >= this.popups[i].life) this.popups.splice(i, 1);
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    }

    let preset = PRESET_CAVE;
    let phase: HudSnapshot["phase"] = "playing";
    let hudMode: Level4HudMode = "explore";
    let objective = "Steal the Sacred Diamond";
    let hint: string | null = null;
    let nearbyInteractable: HudSnapshot["nearbyInteractable"] = null;
    let focusDist = 14;
    let dofScale = 0.08;

    // Edge triggers for crisp Oz Chase controls (Arrows/WASD/Space/Swipes)
    const moveRightEdge = input.moveX > 0.45 && this.prevMoveX <= 0.45;
    const moveLeftEdge = input.moveX < -0.45 && this.prevMoveX >= -0.45;
    const moveUpEdge = input.moveY > 0.55 && this.prevMoveY <= 0.55;
    const moveDownEdge = input.moveY < -0.55 && this.prevMoveY >= -0.55;
    const jumpEdge = (input.jumpPressed && !this.prevJump) || moveUpEdge;
    const duckNow = Boolean(input.duckPressed || input.duckHeld);
    const duckEdge = (duckNow && !this.prevDuck) || moveDownEdge;
    this.prevMoveX = input.moveX;
    this.prevMoveY = input.moveY;
    this.prevJump = input.jumpPressed;
    this.prevDuck = duckNow;

    // ---- ACT 1: CAVE HEIST (Animated Intro Cutscene) ----
    if (this.state === "CAVE_HEIST") {
      const world = this.ensureZone("cave") as CaveHeistWorldBuild;
      phase = "cutscene";
      hudMode = "cinematic";
      preset = PRESET_CAVE;
      objective = "Steal the Sacred Diamond";

      if (this.hitstopTimer <= 0) this.heistTime += dt;
      const t = this.heistTime;
      stageHeist(world,this.hero,camera,t);
      if(t>=9.5 && !this.heistClicked){
        this.heistClicked=true;
        sound.playDiamond(0,true);
        this.vfx.spawnHitBurst(0,1.98,-3.5,"#83f4ff",{count:10,speed:2.7});
      }
      if(t>=12.15 && t-dt<12.15)sound.playAlarm();
      if(t>=15.25 && !this.heistRoared){
        this.heistRoared=true;
        sound.playBossSlam();
      }
      if(t>=18.95 && t-dt<18.95)sound.playAttack();
      if(t>=IMPACT && t-dt<IMPACT){
        sound.playBossSlam();
        sound.playClash();
        this.vfx.spawnHitBurst(0,1.85,-3.5,"#ffa640",{count:38,speed:9.5});
      }
      if(t>20.32 && !this.heistBoltPlayed){this.heistBoltPlayed=true;sound.playDodge();}
      if((t>2 && t<7.4) || t>20.7)sound.playStep(t>20.7);
      this.dialogueSpeaker=null;
      this.dialogueText=t<1.1?null:t<4.2?"The Stolen Diamond":t<5.8?null:
        t<8?"Quietly…":t<10.15?null:t<11.15?"Click.":t<15.26?null:
        t<17.45?"Give it back!":t<20.75?null:t<22.3?"Run!":null;
      focusDist=8;
      dofScale=0;
      if(t>=HEIST_DURATION) {
        this.enterState("OZ_CHASE",{biome:0});
        return this.step(0,totalTime,input,camera,paused,measuredFps);
      }
    }

    // ---- ACT 2: ONE-MINUTE MOUNTAIN CHASE ----
    else if (this.state === "OZ_CHASE") {
      const world = this.ensureZone("chase") as OzChaseWorldBuild;
      world.trapBridge.group.visible = false;
      world.trackRoot.visible = true;
      world.ogre.root.visible = true;
      hudMode = "chase";
      phase = "playing";

      const boostActive = this.activePowerup === "boost" || this.pulseState.activeSec > 0;
      const progress = advanceChase(this.chaseTimeSec,this.paceOffset,dt,boostActive,this.stumbleTimer);
      const stepDist = progress.distance-this.chaseDistanceM;
      if (dt>0) this.roadSpeed=stepDist/dt;
      const runSpeed = this.roadSpeed;
      this.paceOffset=progress.offset;
      this.chaseTimeSec=progress.seconds;
      this.chaseDistanceM=progress.distance;
      const curBiome = getBiomeForTime(this.chaseTimeSec);
      const {from,next,mix}=sceneryAt(this.chaseDistanceM);
      preset = mix===1 ? PRESET_BIOMES[next] : mix===0 ? PRESET_BIOMES[from]
        : blendStylePresets(PRESET_BIOMES[from],PRESET_BIOMES[next],mix);
      world.applyBiomeVisuals(from,next,mix);
      objective = `${curBiome.name} · ${formatChaseClock(this.chaseTimeSec)} / ${formatChaseClock(OZ_CHASE_DURATION_SEC)}`;

      if (curBiome.index !== this.lastBiomeIdx) {
        this.lastBiomeIdx = curBiome.index;
        this.save.biomeCheckpoint = curBiome.index;
        this.save.checkpoint = curBiome.checkpointId;
        saveLevel4Save(this.save);
        sound.playCheckpoint();
      }


      if (this.powerupTimeLeft > 0) {
        this.powerupTimeLeft = Math.max(0, this.powerupTimeLeft - dt);
        if (this.powerupTimeLeft <= 0) this.activePowerup = null;
      }
      this.slideTimer = Math.max(0, this.slideTimer - dt);
      this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
      this.queuedTurnTimer = Math.max(0, this.queuedTurnTimer - dt);
      if (this.queuedTurnTimer <= 0) this.queuedTurn = null;


      const seg = getChaseSegment(this.chaseSegIndex);
      const nextSeg = getChaseSegment(this.chaseSegIndex + 1);
      const activeTurnSeg = seg.turnDir
        ? { bp: seg, distToTurn: seg.length - this.chaseLocalZ }
        : nextSeg.turnDir
          ? { bp: nextSeg, distToTurn: seg.length - this.chaseLocalZ + nextSeg.length }
          : null;

      const swipe = input.runnerSwipe;
      const steer = input.runnerSteer;
      const turn = swipe === "left" || swipe === "right" ? swipe :
        moveLeftEdge ? "left" : moveRightEdge ? "right" : null;
      if (dt > 0 && turn) {
        if (activeTurnSeg && activeTurnSeg.distToTurn <= 32) {
          this.queuedTurn = turn;
          this.queuedTurnTimer = 3;
        } else if (steer === undefined) {
          this.targetLane = Math.max(-1, Math.min(1, this.targetLane + (turn === "right" ? 1 : -1))) as -1|0|1;
        }
      }
      this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
      if (dt > 0 && (jumpEdge || swipe === "up")) this.jumpBuffer = .17;
      if (this.jumpBuffer > 0 && this.chaseY <= .04) {
        this.jumpBuffer = 0;
        this.chaseVy = 11.4;
        this.slideTimer = 0;
        sound.playJump();
      }
      if (dt > 0 && (duckEdge || swipe === "down")) {
        this.jumpBuffer = 0;
        this.slideTimer = .81;
        if (this.chaseY > .2) this.chaseVy = -14;
        sound.playDodge();
      }
      if (dt > 0 && (input.attackPressed || input.gravityPulsePressed || input.dodgePressed) && this.attackCooldown <= 0) {
        this.triggerPulseOrAttack(this.laneX, this.chaseY, 0);
      }
      const airborne = this.chaseY > 0;
      this.chaseVy -= 28.5 * dt;
      this.chaseY = Math.max(0,this.chaseY + this.chaseVy*dt);
      if (!this.chaseY) this.chaseVy = 0;
      this.landingTime = airborne && !this.chaseY ? .24 : Math.max(0,this.landingTime-dt);

      const goalX = steer === undefined ? laneToX(this.targetLane) : this.laneX + steer * 1.14;
      if (steer === undefined) this.laneX += (goalX - this.laneX) * (1 - Math.exp(-dt * 16));
      else {
        this.laneX = steerRunner(this.laneX,steer,dt);
        this.targetLane = snapLaneIndex(this.laneX);
      }
      this.chaseLocalZ = this.chaseDistanceM - this.chaseSegIndex * SEGMENT_LENGTH;
      const beat = Math.floor(this.chaseDistanceM / 4.25);
      if (beat !== this.lastBeat && dt > 0) {
        this.lastBeat = beat;
        sound.playPursuitBeat(beat, Math.max(0,1-this.ogreChaser.gapM/7.8), curBiome.index===3);
      }

      if (seg.turnDir && this.turnHandledSeg !== seg.index) {
        const distToEdge = seg.length - this.chaseLocalZ;
        const tRes = evaluateTurnInput(seg.turnDir, distToEdge, this.queuedTurn, this.queuedTurnTimer);
        if (tRes === "turn_ok") {
          this.turnHandledSeg = seg.index;
          this.queuedTurn = null;
          this.queuedTurnTimer = 0;

          this.cleanRunSec += 1.5;
          sound.playPerfectDodge();
          this.pushPopup("SHARP TURN!", "#facc15", 50, 34);
          this.vfx.spawnHitBurst(this.laneX, 1.0, 0, "#facc15", { count: 10, speed: 5.5 });
        } else if (tRes === "turn_missed") {
          this.turnHandledSeg = seg.index;
          this.stumbleTimer = 1.0;
          this.cleanRunSec = 0;
          applyStumbleToOgre(this.ogreChaser,false);
          this.damagePlayer("Missed turn",curBiome.name);
        }
      }

      if (this.chaseLocalZ >= seg.length) {
        this.chaseLocalZ -= seg.length;
        this.chaseSegIndex += 1;
      }

      const curSeg = getChaseSegment(this.chaseSegIndex);
      if (!this.hitObstacles.has(curSeg.index)) {
        const obsRes = checkChaseSegmentObstacle(
          curSeg,
          this.chaseLocalZ,
          this.laneX / LANE_WIDTH,
          this.chaseY,
          this.slideTimer > 0,
          boostActive || this.slashTimer > 0 || (curSeg.obstacleKind==="crystal_gate" && this.chaseY > .12),
          this.smashedGates.has(curSeg.index),
        );
        if (this.chaseLocalZ > LATCH_Z + 1.86 &&
            (curSeg.obstacleKind === "gap_pit" || curSeg.obstacleKind === "jump_log" ||
             curSeg.obstacleKind === "slide_arch" || curSeg.obstacleKind === "lane_block")) {
          this.hitObstacles.add(curSeg.index);
          const tight = curSeg.obstacleKind === "lane_block"
            ? Math.abs(this.laneX-laneToX(curSeg.shardLane)) > .79
            : curSeg.obstacleKind === "slide_arch" ? this.slideTimer < .16 : this.chaseY < 1.1;
          if (tight) {
            this.shardsCollected += 3;
            this.pushPopup("Close call  +3", "#ffdc61");
            sound.playPerfectDodge();
          }
        }
        if (obsRes.hit === "smash_gate") {
          this.smashedGates.add(curSeg.index);
          this.hitObstacles.add(curSeg.index);
          this.gatesSmashed += 1;
          this.cleanRunSec += 2.0;
          this.hitstopTimer = 0.05;
          this.shakeTimer = 0.22;
          this.shakeMag = 0.32;
          registerComboHit(this.combo);
          sound.playChainPop(4);
          this.vfx.spawnHitBurst(this.laneX, 1.8, -1.2, "#22d3ee", { count: 22, speed: 8.5 });
          this.pushPopup("CRYSTAL SMASH! +5", "#22d3ee", 50, 32);
          this.shardsCollected += 5;
        } else if (obsRes.hit === "stumble" || obsRes.hit === "major") {
          // The obstacle owns the hit. The giant closing in is visual feedback,
          // never a second charge or a prerequisite for losing a heart.
          this.hitObstacles.add(curSeg.index);
          this.stumbleTimer = obsRes.hit==="major" ? 1.15 : 1;
          this.cleanRunSec = 0;
          applyStumbleToOgre(this.ogreChaser,obsRes.hit==="major");
          this.damagePlayer(obsRes.reason, curBiome.name);
        } else {
          this.cleanRunSec += dt;
        }
      }

      const magnetOn = this.activePowerup === "magnet";
      for (let i = 0; i < curSeg.shardCount; i++) {
        const key = `${curSeg.index}:${i}`;
        if (this.takenShards.get(key)) continue;
        const frac = 0.16 + (i / Math.max(1, curSeg.shardCount - 1)) * 0.72;
        const sz = curSeg.length * frac;
        const sx = laneToX(curSeg.shardLane);
        const dx = Math.abs(sx - this.laneX);
        const dz = Math.abs(sz - this.chaseLocalZ);
        if ((dx < 1.35 || magnetOn) && dz < 1.65) {
          this.takenShards.set(key, true);
          this.shardsCollected += 1;
          const chain=this.chaseTimeSec-this.lastDiamondAt<.49 && this.diamondChain<4;
          this.diamondChain=chain ? this.diamondChain+1 : 0;
          this.lastDiamondAt=this.chaseTimeSec;
          sound.playDiamond(this.diamondChain);
        }
      }

      if (curSeg.powerup && !this.takenPowerups.has(curSeg.index)) {
        const pz = curSeg.length * curSeg.powerup.zFrac;
        const px = laneToX(curSeg.powerup.lane);
        if (Math.abs(px - this.laneX) < 1.5 && Math.abs(pz - this.chaseLocalZ) < 1.8) {
          this.takenPowerups.add(curSeg.index);
          this.activePowerup = curSeg.powerup.kind;
          this.powerupTimeLeft = 4.5;
          sound.playCheckpoint();
          const label =
            curSeg.powerup.kind === "shield"
              ? "SHIELD READY!"
              : curSeg.powerup.kind === "magnet"
                ? "SHARD MAGNET!"
                : "DIAMOND BOOST!";
          const col =
            curSeg.powerup.kind === "shield"
              ? "#38bdf8"
              : curSeg.powerup.kind === "magnet"
                ? "#c084fc"
                : "#facc15";
          this.pushPopup(label, col, 50, 34);
          this.vfx.spawnHitBurst(this.laneX, 1.4, 0, col, { count: 14, speed: 6 });
        }
      }

      const ogreRes = stepOgreChaser(
        this.ogreChaser,
        dt,
        this.cleanRunSec,
        boostActive,
        this.stumbleTimer > 0,
      );
      if (ogreRes.roared) sound.playBossSlam();
      if (ogreRes.caught) {
        this.damagePlayer("Caught by the Red Giant!", curBiome.name);
      }

      const {bend,rise} = world.syncWindow(
        this.chaseSegIndex, this.chaseLocalZ, this.smashedGates, this.takenShards,
        this.takenPowerups, this.elapsedSec, this.laneX, this.chaseY,
      );
      const gap = this.ogreChaser.gapM;
      world.ogre.root.visible = curBiome.index !== 3 && gap < 6.9;
      world.ogre.root.scale.setScalar(.49);
      // Pick the approach side while off screen. Never teleport the giant
      // across the hero when the player quickly changes lanes.
      const flank = gap < 6.9 ? this.flank : this.laneX > .55 ? -1 : this.laneX < -.55 ? 1 : this.flank;
      this.flank = flank;
      const ogreX = this.laneX*.9 + flank*(1.63+Math.max(0,gap-2)*.34);
      world.ogre.root.position.set(ogreX,-.06,Math.max(3.8,gap));
      world.ogre.root.rotation.y = Math.PI + flank * .18;
      world.ogre.setPose(this.ogreChaser.swinging ? "swing" : "chase",
        this.elapsedSec, this.ogreChaser.swinging ? 1 - this.ogreChaser.swingTimer / .65 : 1);

      const glide = gliderAt(this.chaseDistanceM);
      const air = glide>.56;
      // Let the stride lengthen as pace increases, preserving a readable cadence.
      if (!air && this.slideTimer<=0 && this.chaseY<=.05) {
        if(airborne)this.stridePhase=Math.round(this.stridePhase*2)*.5;
        else {
          const prevFoot=Math.floor(this.stridePhase*2);
          this.stridePhase=(this.stridePhase+stepDist/(3.7+.205*runSpeed))%1;
          if(prevFoot!==Math.floor(this.stridePhase*2))sound.playRunnerStep(curBiome.index===4);
        }
      }
      const stride = Math.sin(this.stridePhase*Math.PI*2);
      const running = this.slideTimer<=0 && this.chaseY<=.05 && !air;
      const hover = glide*(.24+.055*Math.sin(this.elapsedSec*4.8));
      const lean = THREE.MathUtils.clamp(goalX-this.laneX,-1.4,1.4);
      const landing = Math.sin(Math.PI*this.landingTime/.24);
      const tuck = this.slideTimer>0 ? Math.min(1,this.slideTimer*9,(.81-this.slideTimer)*9) : 0;
      const targetFov = (camera.aspect < .8 ? 62 : 50) + (boostActive ? 5 : 0) + tuck*1.6;
      const damp = THREE.MathUtils.damp;
      this.chaseLens = this.chaseLens ? damp(this.chaseLens,targetFov,6.5,dt) : targetFov;
      if (Math.abs(camera.fov-this.chaseLens)>.02) {
        camera.fov=this.chaseLens;
        camera.updateProjectionMatrix();
      }
      this.cameraX=damp(this.cameraX,this.laneX,13,dt);
      this.cameraLift=damp(this.cameraLift,this.chaseY*.24-tuck*.4+hover*.72,11,dt);
      const roll=THREE.MathUtils.clamp(bend*.022+lean*.014,-.075,.075);
      this.cameraBank=damp(this.cameraBank,roll,7,dt);
      camera.position.set(this.cameraX*.75-bend*.22,5.57+this.cameraLift-rise*.49-landing*.15,9.74);
      camera.lookAt(this.laneX*.42+bend*.94,.64+rise*.92+this.cameraLift*.55,-10);
      camera.rotateZ(this.cameraBank);
      if (this.shakeTimer > 0) {
        camera.position.x += Math.sin(totalTime*109)*this.shakeMag*.29;
        camera.position.y += Math.cos(totalTime*81)*this.shakeMag*.31;
      }
      this.hero.update({
        pos: new THREE.Vector3(this.laneX,this.chaseY+hover,0),
        yaw: Math.PI-lean*.18,
        visualRoll: -lean*.114-bend*.025+(air ? Math.sin(this.elapsedSec*3)*.027 : running ? stride*.013 : 0),
        gravDir:-1,camPos:camera.position,roadSpeed:runSpeed,
        mode: this.slideTimer>0 ? "trailSlide" : this.chaseY>.05 ? "trailLeap" : air ? "trailGlide" : "trailRun",
        phase: this.slideTimer>0 ? 0 : this.chaseY>.05 ? THREE.MathUtils.clamp(.4-this.chaseVy/28.5,0,.8)
          : air ? this.elapsedSec*.8 : this.stridePhase,
        expr: gap<4 ? "hurt" : boostActive ? "happy" : "focus",
        squash: .18*landing,timeSec:this.elapsedSec,grounded:this.chaseY<=.05,
        surfaceY:hover, hitFlash:this.hitFlashTimer*2.4,
      });
      this.carriedDiamond.visible=true;
      this.carriedDiamond.position.set(this.laneX+.59-lean*.084,this.chaseY+hover+1.34-.69*tuck
        +(running ? .061*Math.cos(4*Math.PI*this.stridePhase+.7) : Math.sin(this.elapsedSec*6)*.075)+this.chaseY*.13,.29);
      this.carriedDiamond.rotation.y=this.elapsedSec*4;
      const upcoming = this.chaseLocalZ > LATCH_Z ? getChaseSegment(this.chaseSegIndex+1) : curSeg;
      const dist = LATCH_Z - this.chaseLocalZ + (upcoming===curSeg ? 0 : SEGMENT_LENGTH);
      const notice=upcoming.obstacleKind==="lane_block"?1.25:.83;
      if (dist < (runSpeed*notice) && !this.hitObstacles.has(upcoming.index)) {
        switch (upcoming.obstacleKind) {
          case "gap_pit": case "jump_log": hint="↑  Swipe up to jump"; break;
          case "slide_arch": hint="↓  Swipe down to slide"; break;
          case "crystal_gate": hint="↑  Swipe up to shatter"; break;
          case "lane_block":
            if (Math.abs(this.laneX-laneToX(upcoming.shardLane))>1.14) {
              const action=steer===undefined ? "Swipe" : "Tilt";
              hint=upcoming.shardLane<0 ? "‹  "+action+" left" : action+" right  ›";
            }
            break;
        }
      }

      if (this.chaseTimeSec >= OZ_CHASE_DURATION_SEC) {
        this.enterState("TRAP_ESCAPE");
        return this.step(0,totalTime,input,camera,paused,measuredFps);
      }
      focusDist = 18;
      dofScale = 0;
    }

    // ---- ACT 3: TRAP-HOLE ESCAPE CLIMAX ----
    else if (this.state === "TRAP_ESCAPE") {
      const world = this.ensureZone("chase") as OzChaseWorldBuild;
      world.trackRoot.visible = false;
      world.trapBridge.group.visible = true;
      world.ogre.root.visible = true;
      preset = PRESET_BIOMES[4];
      this.trapTimer += dt;
      const stage = evaluateTrapStage(this.trapTimer, this.trapRopeCut);
      objective =
        stage === "fall" || stage === "done"
          ? "The Red Giant fell into the trap!"
          : "Leap across & cut the rope latch!";
      phase = stage === "fall" || stage === "done" ? "cutscene" : "playing";
      hudMode = stage === "fall" || stage === "done" ? "cinematic" : "chase";

      if (!this.trapRopeCut) {
        const p = Math.min(1, this.trapTimer / 2.2);
        const hz = THREE.MathUtils.lerp(11.0, -9.8, p);
        const hy = p > 0.65 && p < 0.92 ? Math.sin(((p - 0.65) / 0.27) * Math.PI) * 2.1 : 0;
        const oz = THREE.MathUtils.lerp(17.0, 1.5, Math.min(1, this.trapTimer / 2.1));

        this.hero.update({
          pos: new THREE.Vector3(0, hy, hz),
          yaw: Math.PI-2.85*THREE.MathUtils.smoothstep(this.trapTimer,2.09,2.42),
          visualRoll: 0,
          gravDir: -1,
          camPos: camera.position,
          mode: p<1 ? "walk" : "stand",
          phase: p<1 ? this.trapTimer*1.9 : 0,
          expr: "focus",
          squash: 0,
          timeSec: totalTime,
          grounded: hy <= 0.05,
          surfaceY: 0,
          hitFlash: 0,
        });
        this.carriedDiamond.position.set(.58, hy + 1.36, hz + .3);

        world.ogre.root.scale.setScalar(1.25);
        world.ogre.root.position.set(0, 0, oz);
        world.ogre.root.rotation.y = Math.PI;
        if(this.trapTimer<2.1)world.ogre.setPose("chase",totalTime,1.3);
        else world.ogre.setPose("threat",this.trapTimer-2.1);

        if (stage === "cut") {
          if (!this.trapAlertPlayed) {
            this.trapAlertPlayed = true;
            sound.playAlarm();
          }
          this.alertPrompt = "Swipe across the rope";
          hint = "Cut the glowing yellow rope as the Giant hits the bridge!";
        }
        if (dt > 0 && this.trapTimer >= 2 && (input.runnerSwipe === "left" || input.runnerSwipe === "right" ||
            input.attackPressed || input.gravityPulsePressed || input.interactPressed || jumpEdge)) {
          this.trapRopeCut = true;
          this.trapTimer = 0;
          this.triggerPulseOrAttack(2.95, 2.2, -7.2);
          this.vfx.spawnHitBurst(2.95, 2.95, -7.2, "#facc15", { count: 24, speed: 9.0 });
          sound.playBossSlam();
          this.shakeTimer = 0.65;
          this.shakeMag = 0.5;
          this.pushPopup("SNAP!! TRAP SPRUNG!", "#facc15", 50, 32);
        }

        world.trapBridge.update(totalTime, false, 0);
        camera.position.set(.6, 5.6, -19.6);
        camera.lookAt(1, 2.45, -.7);
      } else {
        const ft = this.trapTimer;
        if (!this.trapBooomPlayed && ft > 2.2) {
          this.trapBooomPlayed = true;
          sound.playBossSlam();
          this.shakeTimer = 0.8;
          this.shakeMag = 0.65;
        }
        world.trapBridge.update(totalTime, true, ft);

        this.hero.update({
          pos: new THREE.Vector3(0, 0, -9.8),
          yaw: 0,
          visualRoll: 0,
          gravDir: -1,
          camPos: camera.position,
          mode: "stand",
          phase: 0,
          expr: "happy",
          squash: 0,
          timeSec: totalTime,
          grounded: true,
          surfaceY: 0,
          hitFlash: 0,
        });
        this.carriedDiamond.position.set(.58,1.36+Math.sin(totalTime*4)*.11,-9.5);

        const skidDur = 0.72;
        if (ft < skidDur) {
          const skid = 1-(1-ft/skidDur)**3;
          world.ogre.root.position.set(.19*Math.sin(ft*9),.09*Math.sin(ft*19),1.5-1.1*skid);
          world.ogre.setPose("skid", ft, 1);
          this.dialogueSpeaker = "Red Ogre Giant";
          this.dialogueText = "WHOAAA!! WAIT—NO, NO, NOOOO!!";
        } else {
          const dropT = ft - skidDur;
          world.ogre.root.position.set(0, -dropT * dropT * 9.2, 0.4);
          world.ogre.root.rotation.y = Math.PI + dropT * .58;
          world.ogre.setPose("fall", dropT, 1);
          this.dialogueSpeaker = "Hero";
          this.dialogueText = "Ha! Gotcha! Now let's return this Diamond to the Ancient Altar!";
        }

        // Keep the falling giant centered as the camera cranes over the edge.
        const fall = THREE.MathUtils.smoothstep(ft, .54, 1.83);
        const drop = Math.max(0,ft-skidDur);
        camera.position.set(.6-fall*.2, 5.6+6.4*fall, -19.6+fall*15.3);
        camera.lookAt(1-fall, 2.45-9.2*drop*drop, -.7+fall*1.1);
        if (this.shakeTimer > 0) {
          camera.position.x += (Math.random() - 0.5) * this.shakeMag;
          camera.position.y += (Math.random() - 0.5) * this.shakeMag;
        }

        if (ft > 2.7) {
          this.enterState("ALTAR_FINALE");
          return this.step(0,totalTime,input,camera,paused,measuredFps);
        }
      }
      focusDist = 14;
      dofScale = 0.12;
    }

    // ---- ACT 4: SUNLIT GROUND ALTAR FINALE (Free-Roam!) ----
    else if (this.state === "ALTAR_FINALE") {
      const world = this.ensureZone("altar") as AltarWorldBuild;
      preset = PRESET_ALTAR;
      hudMode = "explore";
      phase = "playing";
      objective = this.altarSealBroken
        ? "Place the Diamond into the Ancient Altar"
        : "Shatter the 2-color Crystal Seal!";

      const moveLen = Math.hypot(input.moveX, input.moveY);
      stepPlayerPhysics(this.player, input, 0, world.colliders, dt, () => sound.playLand(), () => sound.playJump());
      this.player.pos.x = Math.max(-18, Math.min(18, this.player.pos.x));
      this.player.pos.z = Math.max(-22, Math.min(16, this.player.pos.z));
      if (!this.altarSealBroken && this.player.pos.z < -4.2) {
        this.player.pos.z = -4.2;
      }
      const floorY = world.getFloorY(this.player.pos.x, this.player.pos.z);
      if (this.player.pos.y < floorY) {
        this.player.pos.y = floorY;
        this.player.vel.y = 0;
        this.player.grounded = true;
      }

      if (!this.altarSealBroken) {
        stepChainOrbs(this.chainOrbs, dt, 18, world.sealPos.z);
        this.vfx.syncChainOrbs(this.chainOrbs, totalTime);
        const distSeal = Math.hypot(
          this.player.pos.x - world.sealPos.x,
          this.player.pos.z - world.sealPos.z,
        );
        if (distSeal < 5.0) {
          hint = "Press Q / Attack to shatter the Crystal Seal!";
          if (input.attackPressed || input.gravityPulsePressed || input.interactPressed) {
            this.triggerPulseOrAttack(this.player.pos.x, this.player.pos.y, this.player.pos.z);
            const det = triggerChainDetonation(this.chainOrbs, world.sealPos.x, world.sealPos.z, 6.0, 4.5);
            this.activeChainCount = det.triggeredCount;
            this.altarSealBroken = true;
            sound.playChainPop(6);
            this.vfx.spawnHitBurst(world.sealPos.x, world.sealPos.y + 1.4, world.sealPos.z, "#facc15", {
              count: 26,
              speed: 8.5,
            });
            this.chainOrbs = [];
            this.vfx.syncChainOrbs([], totalTime);
            this.pushPopup("SEAL SHATTERED!", "#22d3ee", 50, 32);
          }
        }
      } else {
        const distAltar = Math.hypot(
          this.player.pos.x - world.altarPos.x,
          this.player.pos.z - world.altarPos.z,
        );
        if (distAltar < 4.4) {
          nearbyInteractable = {
            id: "altar_socket",
            label: "Place Sacred Diamond",
            kind: "level4_action",
          };
          hint = "Press E / Interact to restore the Broken World!";
          if (input.interactPressed || input.attackPressed || distAltar < 2.2) {
            this.altarDiamondPlaced = true;
            this.vfx.spawnHitBurst(world.altarPos.x, world.altarPos.y + 3.0, world.altarPos.z, "#facc15", {
              count: 32,
              speed: 9.5,
            });
            this.enterState("WORLD_REBORN");
          }
        }
      }

      world.update(totalTime, this.altarSealBroken, this.altarDiamondPlaced, 0);

      this.hero.update({
        pos: this.player.pos,
        yaw: this.player.yaw,
        visualRoll: 0,
        gravDir: -1,
        camPos: camera.position,
        mode: moveLen > 0.08 ? "walk" : "stand",
        phase: this.player.walkPhase,
        expr: "happy",
        squash: this.player.squash,
        timeSec: totalTime,
        grounded: this.player.grounded,
        surfaceY: floorY,
        hitFlash: 0,
      });

      this.carriedDiamond.visible = true;
      this.carriedDiamond.position.set(
        this.player.pos.x + 0.65,
        this.player.pos.y + 1.9 + Math.sin(totalTime * 4) * 0.14,
        this.player.pos.z,
      );
      this.carriedDiamond.rotation.y = totalTime * 3.0;

      camera.position.lerp(
        new THREE.Vector3(this.player.pos.x * 0.65, this.player.pos.y + 5.1, this.player.pos.z + 9.2),
        Math.min(1, dt * 6 + 0.08),
      );
      camera.lookAt(this.player.pos.x * 0.4, this.player.pos.y + 2.0, this.player.pos.z - 6.0);
      focusDist = 16;
      dofScale = 0.06;
    }

    // ---- FINALE: WORLD REBORN (Golden Sky Beam) ----
    else if (this.state === "WORLD_REBORN") {
      const world = this.ensureZone("altar") as AltarWorldBuild;
      phase = "cutscene";
      hudMode = "cinematic";
      preset = PRESET_REBORN;
      this.rebornTimer += dt;
      const p = Math.min(1, this.rebornTimer / 3.8);
      world.update(totalTime, true, true, p);

      this.hero.update({
        pos: new THREE.Vector3(0, 2.1, -9.0),
        yaw: Math.PI,
        visualRoll: 0,
        gravDir: -1,
        camPos: camera.position,
        mode: "stand",
        phase: 0,
        expr: "happy",
        squash: 0,
        timeSec: totalTime,
        grounded: true,
        surfaceY: 2.1,
        hitFlash: 0,
      });

      this.dialogueSpeaker = "The Ancient Altar";
      this.dialogueText = "The Sacred Diamond shines once more. The Broken World is healed!";
      objective = "The Broken World is Restored!";

      const orbit = p * 1.1;
      camera.position.set(Math.sin(orbit) * 14, 7.2 + p * 3.2, -13.2 + Math.cos(orbit) * 14);
      camera.lookAt(0, 5.2, -13.2);

      if (this.rebornTimer >= 5.2) {
        this.enterState("LEVEL4_COMPLETE");
      }
      focusDist = 18;
      dofScale = 0.09;
    }

    // ---- COMPLETE ----
    else {
      const world = this.ensureZone("altar") as AltarWorldBuild;
      phase = "complete";
      hudMode = "complete";
      preset = PRESET_REBORN;
      world.update(totalTime, true, true, 1);
      objective = "Level 4 Complete — The Stolen Diamond";
      camera.position.set(11, 8.5, 2);
      camera.lookAt(0, 4.8, -13.2);
    }

    // Update slash arc & pooled combat VFX
    if (this.slashTimer > 0) {
      this.slashArc.visible = true;
      updateSlashArcMesh(
        this.slashArc,
        this.state === "OZ_CHASE" ? this.laneX : this.player.pos.x,
        (this.state === "OZ_CHASE" ? this.chaseY : this.player.pos.y) + 1.0,
        this.state === "OZ_CHASE" ? -0.4 : this.player.pos.z,
        Math.PI,
        this.slashTimer,
        this.slashDuration,
        1.25,
        this.lastSwingStep,
        this.slashColor,
      );
    } else {
      this.slashArc.visible = false;
    }
    this.vfx.update(dt, 0, 2, -6);

    const curBiome = getBiomeForTime(this.chaseTimeSec);
    const segNow = getChaseSegment(this.chaseSegIndex);
    const segNext = getChaseSegment(this.chaseSegIndex + 1);
    const upcomingTurn: ChaseTurnDir | null =
      this.state === "OZ_CHASE"
        ? this.turnHandledSeg === segNow.index ? null : segNow.turnDir ?? (segNext.turnDir && this.chaseLocalZ > 8 ? segNext.turnDir : null)
        : null;
    const turnDist = segNow.turnDir
      ? segNow.length - this.chaseLocalZ
      : segNext.turnDir
        ? segNow.length - this.chaseLocalZ + segNext.length
        : 99;
    const turnUrgency = upcomingTurn ? Math.max(0, Math.min(1, 1 - turnDist / 20)) : 0;

    const popupDtos: CombatPopupDto[] = this.popups.map((p) => ({
      id: p.id,
      xPct: p.xPct,
      yPct: p.yPct,
      text: p.text,
      color: p.color,
      ageRatio: Math.min(1, p.age / p.life),
    }));

    const l4Hud: Level4HudData = {
      state: this.state,
      hudMode,
      checkpoint: this.save.checkpoint,
      playerHp: this.playerHp,
      playerMaxHp: MAX_CHANCE_HEARTS,
      gravDir: -1,
      beaconsActivated: this.state === "ALTAR_FINALE" ? (this.altarSealBroken ? 1 : 0) : this.gatesSmashed,
      beaconsTotal: this.state === "ALTAR_FINALE" ? 1 : CRYSTAL_GATE_COUNT,
      biomeIndex: curBiome.index,
      biomeName: curBiome.name,
      chaseTimeSec: this.chaseTimeSec,
      chaseDurationSec: OZ_CHASE_DURATION_SEC,
      chaseProgress: Math.min(1, this.chaseTimeSec / OZ_CHASE_DURATION_SEC),
      chaseDistanceM: Math.round(this.chaseDistanceM),
      chaseSpeed: Number(this.roadSpeed.toFixed(1)),
      giantGapM: Number(this.ogreChaser.gapM.toFixed(1)),
      stumbleCount: this.ogreChaser.stumbleCount,
      shardsCollected: this.shardsCollected,
      carryingDiamond:
        this.state !== "CAVE_HEIST" && this.state !== "WORLD_REBORN" && this.state !== "LEVEL4_COMPLETE",
      pendingTurnDir: upcomingTurn,
      turnUrgency,
      trapPromptActive: this.state === "TRAP_ESCAPE" && !this.trapRopeCut && this.trapTimer >= 2.0,
      trapStage: evaluateTrapStage(this.trapTimer, this.trapRopeCut),
      powerupActive: this.activePowerup,
      powerupTimeLeft: Number(this.powerupTimeLeft.toFixed(1)),
      ogrePortraitUrl: null,
      altarSealBroken: this.altarSealBroken,
      altarDiamondPlaced: this.altarDiamondPlaced,
      smashWave: curBiome.index + 1,
      smashWavesTotal: BIOME_COUNT,
      smashCrystalsLeft: this.altarSealBroken ? 0 : 6,
      clonesActive: 0,
      bossName: null,
      bossHp: 0,
      bossMaxHp: 100,
      bossPhase: 1,
      bossStaggered: false,
      bossShielded: false,
      gravityPulseCooldown: this.pulseState.cooldownSec / GRAVITY_PULSE_COOLDOWN,
      gravityPulseCooldownSec: Number(this.pulseState.cooldownSec.toFixed(1)),
      gravityPulseActive: this.pulseState.activeSec > 0,
      gravityPulseActiveSec: Number(this.pulseState.activeSec.toFixed(1)),
      gravityPulseRecommended:
        this.state === "OZ_CHASE" &&
        segNow.obstacleKind === "crystal_gate" &&
        !this.smashedGates.has(segNow.index),
      dodgeCooldown: this.dodgeCooldown,
      attackCooldown: this.attackCooldown,
      dialogueSpeaker: this.dialogueSpeaker,
      dialogueText: this.dialogueText,
      alertPrompt: this.alertPrompt,
      bossRetries: this.ogreChaser.stumbleCount,
      canSkipCinematic:
        this.state === "CAVE_HEIST" || this.state === "WORLD_REBORN",
      outOfHearts: this.outOfHearts,
      outReason: this.outReason,
      outLocationLabel: this.outLocationLabel,
      comboStreak: this.combo.streak,
      comboStep: this.combo.step,
      perfectDodgeActive: false,
      readyChainOrbs: countReadyChainOrbs(this.chainOrbs, this.player.pos.x, this.player.pos.z, 6.0),
      activeChainCount: this.activeChainCount,
      popups: popupDtos,
    };

    STYLE_UNIFORMS.uSunDir.value.set(0.55, 0.72, 0.42).normalize();

    return {
      preset,
      focusDist,
      dofScale,
      hud: {
        activeLevel: 4,
        phase,
        objective,
        hint,
        nearbyInteractable,
        gravDir: -1,
        orbsCollected: this.shardsCollected,
        orbsTotal: 100,
        checkpointToast: null,
        cutsceneSubtitle: this.dialogueText,
        cutsceneProgress:
          this.state === "CAVE_HEIST"
            ? Math.min(1, this.heistTime / HEIST_DURATION)
            : this.state === "WORLD_REBORN"
              ? Math.min(1, this.rebornTimer / 5.2)
              : 0,
        elapsedSec: this.elapsedSec,
        gravityFlips: 0,
        fps: Math.round(measuredFps),
        level2: null,
        level3: null,
        level4: l4Hud,
      },
    };
  }

  dispose(): void {
    this.releaseCurrentZone();
    this.vfx.dispose();
    disposeObject3D(this.hero.group);
    disposeObject3D(this.carriedDiamond);
    disposeObject3D(this.slashArc);
  }
}

/**
 * Level 4 — Collapse of the Sky Citadel Master Controller (`src/game/level4/Level04Controller.ts`).
 *
 * Completely redesigned 3-act grand finale using `SceneLifecycleManager` (only ONE zone in VRAM):
 *  1. RIFT_ISLES (CP1): THE SHATTERING SKY-BRIDGE — High-speed chase away from the roaring Rift Storm Wall
 *     with crumbling slabs, lane blocks, jumpable sweepers, auto-guided Sky-Arc Boost Tunnel, and
 *     3 Crystal Barrier Gates blown wide open by Candy-Crush chain blasts!
 *  2. SMASH_ARENA (CP2): THE RISING PRISM ELEVATOR — 3 escalating waves of Two-Color Prisms + hovering
 *     Rift Drones on an elevator rocketing straight through the storm clouds!
 *  3. ARCHITECT_INTRO -> ARCHITECT_BOSS (CP3): THE WORLD-EATER CROWN — Fresh 3-phase celestial Crown boss
 *     with rotating sweeping beams, Prism Rain shield-breaks, Skyfall Slam shockwaves, Sky-Pylons,
 *     and blazing exposed-core combos!
 *  4. WORLD_REBORN -> LEVEL4_COMPLETE: Radiant daylight restoration finale!
 */
import * as THREE from "three";
import { SceneLifecycleManager } from "../../engine/performanceManager";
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
import { GameDoodleActor, HERO_OUTFIT } from "../character";
import { CombatVfxPool, createSlashArcMesh, updateSlashArcMesh } from "../combatVfx";
import { HERO_COLLISION_RADIUS } from "../level2/combatLogic";
import {
  GRAVITY_PULSE_COOLDOWN,
  activatePulseShield,
  createPulseShieldState,
  resetPulseShieldAfterAd,
  stepPulseShield,
  type PulseShieldState,
} from "../level2/obstacles";
import { PHYS, clampToCircle, resolveCircleVsAABBs, separateSolidActors, stepPlayerPhysics } from "../physics";
import {
  MAX_CHANCE_HEARTS,
  claimRewardedAdHearts,
  consumeChanceHeart,
  loadPlayerProgress,
  restartSameLevelWithoutAd,
  setPersistedCurrentLevel,
} from "../progressStorage";
import type { BoxCollider, CombatPopupDto, HudSnapshot, InputState, PlayerState } from "../types";
import { buildIslesWorld, type IslesWorldBuild } from "./islesWorld";
import {
  CHASE_GATES,
  CHASE_HALF_WIDTH,
  CHASE_LENGTH,
  CHASE_OBSTACLES,
  CROWN_COLLISION_RADIUS,
  DRONE_COLLISION_RADIUS,
  ELEVATOR_RADIUS,
  ELEVATOR_TOTAL_WAVES,
  SANCTUM_ARENA_RADIUS,
  SKY_ARC_BOOST,
  checkChaseObstacleHit,
  createCrownBossState,
  getChaseProgress,
  getElevatorWaveBlueprint,
  loadLevel4Save,
  sampleSkyArcHeight,
  saveLevel4Save,
  spawnRiftDrone,
  staggerCrownBoss,
  stepCrownBoss,
  stepRiftDrones,
  stepStormWall,
  strikeCrownBoss,
} from "./level4Logic";
import { buildSanctumWorld, type SanctumWorldBuild } from "./sanctumWorld";
import { buildSmashArenaWorld, type SmashArenaWorldBuild } from "./smashArenaWorld";
import type {
  CrownBossState,
  Level4HudData,
  Level4HudMode,
  Level4SaveData,
  Level4State,
  RiftDroneState,
} from "./types";

export interface Level4StepResult {
  preset: StylePreset;
  hud: HudSnapshot;
  focusDist: number;
  dofScale: number;
}

type Level4ZoneKey = "isles" | "smash" | "sanctum";
type Level4ZoneWorld = IslesWorldBuild | SmashArenaWorldBuild | SanctumWorldBuild;

const PRESET_CHASE = blendStylePresets(STYLE_PRESETS.cataclysm, STYLE_PRESETS.inverted, 0.35);
const PRESET_ELEV_W1 = blendStylePresets(STYLE_PRESETS.inverted, STYLE_PRESETS.chamber, 0.32);
const PRESET_ELEV_W2 = blendStylePresets(STYLE_PRESETS.cataclysm, STYLE_PRESETS.golden, 0.45);
const PRESET_ELEV_W3 = blendStylePresets(STYLE_PRESETS.golden, STYLE_PRESETS.day, 0.38);
const PRESET_SANCTUM_P1 = blendStylePresets(STYLE_PRESETS.cataclysm, STYLE_PRESETS.chamber, 0.28);
const PRESET_SANCTUM_P2 = blendStylePresets(STYLE_PRESETS.cataclysm, STYLE_PRESETS.golden, 0.4);
const PRESET_SANCTUM_P3 = blendStylePresets(STYLE_PRESETS.golden, STYLE_PRESETS.cataclysm, 0.22);
const PRESET_REBORN = blendStylePresets(STYLE_PRESETS.day, STYLE_PRESETS.glade, 0.25);

export class Level04Controller {
  public readonly root = new THREE.Group();
  private readonly zoneMgr = new SceneLifecycleManager<Level4ZoneKey, Level4ZoneWorld>();
  private readonly onWorldBuilt?: () => void;

  private readonly hero: GameDoodleActor;
  private readonly pulseWaveGroup: THREE.Group;
  private readonly pulseRingA: THREE.Mesh;
  private readonly pulseRingB: THREE.Mesh;
  private readonly pulseRingMat: THREE.MeshBasicMaterial;
  private readonly pulseCoreMat: THREE.MeshBasicMaterial;
  private readonly heroSlash: THREE.Group;
  private readonly vfx: CombatVfxPool;
  private heroHitFlash = 0;

  private state: Level4State = "RIFT_ISLES";
  private stateT = 0;
  private elapsedSec = 0;
  private gravityFlips = 0;
  private save: Level4SaveData = loadLevel4Save();

  private readonly player: PlayerState;
  private playerHp = MAX_CHANCE_HEARTS;
  private readonly playerMaxHp = MAX_CHANCE_HEARTS;
  private invulnTimer = 0;
  private dodgeTimer = 0;
  private dodgeCooldown = 0;
  private dodgeDirX = 0;
  private dodgeDirZ = -1;
  private attackCooldown = 0;
  private attackVisualTimer = 0;
  private pulseShield: PulseShieldState = createPulseShieldState();
  private hitstopTimer = 0;
  private shakeTrauma = 0;

  // Act 1: Shattering Sky-Bridge Chase state
  private stormZ = 22;
  private chaseActive = false;
  private chaseBoostTimer = 0;
  private chaseVelY = 0;
  private chaseObstacleCooldown = 0;
  private readonly shatteredGates = new Set<string>();
  private lastGatePoppedId: string | null = null;
  private inSkyArc = false;

  // Act 2: Rising Prism Elevator state
  private smashWave = 1;
  private smashGateOpen = false;
  private smashWaveTransitionTimer = 0;
  private readonly drones: RiftDroneState[] = [];
  private activeBoltsInFlight = 0;

  // Act 3: World-Eater Crown boss state
  private boss: CrownBossState = createCrownBossState();
  private bossRetries = 0;
  private pylonCooldown = 0;
  private tetherBeamAge = -1;

  // AdMob 3-heart chance modal state
  private outOfHearts = false;
  private outReason: string | null = null;
  private outLocationLabel: string | null = null;

  // Instanced Crystal Orbs (shared across ALL 3 acts for non-stop Candy-Crush chains!)
  private readonly orbMeshPool: THREE.InstancedMesh;
  private readonly maxOrbPool = 24;
  private readonly _orbMat = new THREE.Matrix4();
  private readonly _orbPos = new THREE.Vector3();
  private readonly _orbQuat = new THREE.Quaternion();
  private readonly _orbScale = new THREE.Vector3();
  private readonly _orbEuler = new THREE.Euler();
  private readonly _orbColor = new THREE.Color();

  private camYaw = 0;
  private camPitch = 0.2;
  private readonly camPos = new THREE.Vector3(0, 4.4, 12.2);
  private readonly camLook = new THREE.Vector3(0, 2.0, -14.0);
  private readonly _rayDir = new THREE.Vector3();
  private readonly _desiredCamPos = new THREE.Vector3();
  private readonly _desiredCamLook = new THREE.Vector3();
  private readonly _bossFocus = new THREE.Vector3();
  private readonly _projV = new THREE.Vector3();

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
  private toastText: string | null = null;
  private toastTimer = 0;
  private alertPrompt: string | null = null;

  constructor(opts?: { onWorldBuilt?: () => void }) {
    this.onWorldBuilt = opts?.onWorldBuilt;

    this.hero = new GameDoodleActor(HERO_OUTFIT, { scale: 1.0, seed: 7 });
    this.root.add(this.hero.group);

    this.pulseWaveGroup = new THREE.Group();
    this.pulseCoreMat = new THREE.MeshBasicMaterial({
      color: "#38bdf8",
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1.42, 16, 12), this.pulseCoreMat);
    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: "#bae6fd",
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.pulseRingA = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.08, 8, 28), this.pulseRingMat);
    this.pulseRingB = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.08, 8, 28), this.pulseRingMat);
    this.pulseRingB.rotation.x = Math.PI / 2;
    markNoInk(shell);
    markNoInk(this.pulseRingA);
    markNoInk(this.pulseRingB);
    this.pulseWaveGroup.add(shell, this.pulseRingA, this.pulseRingB);
    this.pulseWaveGroup.visible = false;
    this.root.add(this.pulseWaveGroup);

    this.heroSlash = createSlashArcMesh(0.85, 2.35, "#38bdf8");
    this.root.add(this.heroSlash);
    this.vfx = new CombatVfxPool(36, 8, 12, 16);
    this.root.add(this.vfx.group);

    const orbGeo = new THREE.OctahedronGeometry(0.46, 0);
    const orbMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    this.orbMeshPool = new THREE.InstancedMesh(orbGeo, orbMat, this.maxOrbPool);
    this.orbMeshPool.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.orbMeshPool.frustumCulled = false;
    this.orbMeshPool.count = 0;
    markNoInk(this.orbMeshPool);
    this.root.add(this.orbMeshPool);

    this.player = {
      pos: new THREE.Vector3(0, 0, 2.0),
      vel: new THREE.Vector3(),
      yaw: Math.PI,
      gravDir: -1,
      visualRoll: 0,
      grounded: true,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      walkPhase: 0,
      speedRatio: 0,
      expr: "neutral",
      exprTimer: 0,
      squash: 0,
      checkpointId: "CP1",
    };

    const p = loadPlayerProgress();
    this.playerHp = Math.max(0, Math.min(this.playerMaxHp, p.level2Hearts));
    this.setActiveZone("isles");
  }

  private setActiveZone(key: Level4ZoneKey): Level4ZoneWorld {
    const prevKey = this.zoneMgr.currentKey;
    const world = this.zoneMgr.activate(
      key,
      () => {
        if (key === "isles") return buildIslesWorld();
        if (key === "smash") return buildSmashArenaWorld();
        return buildSanctumWorld();
      },
      (w) => {
        this.root.remove(w.root);
        w.dispose();
      },
    );
    if (prevKey !== key) {
      this.root.add(world.root);
      this.onWorldBuilt?.();
    }
    return world;
  }

  public getPerfMetrics(): { activeZone: string; mountedObstacles: number } {
    return {
      activeZone: `level4_${this.zoneMgr.currentKey ?? "idle"}`,
      mountedObstacles: this.zoneMgr.currentWorld?.colliders.length ?? 0,
    };
  }

  public getState(): Level4State {
    return this.state;
  }

  public startFresh(): void {
    this.save = { checkpoint: "CP1", bestTimeSec: this.save.bestTimeSec, sagaCompleted: this.save.sagaCompleted };
    saveLevel4Save(this.save);
    this.elapsedSec = 0;
    this.gravityFlips = 0;
    this.bossRetries = 0;
    this.shatteredGates.clear();
    this.outOfHearts = false;
    this.outReason = null;
    this.outLocationLabel = null;
    this.playerHp = this.playerMaxHp;
    resetPulseShieldAfterAd(this.pulseShield);
    setPersistedCurrentLevel(4, { level1Completed: true, level2Completed: true });
    this.enterState("RIFT_ISLES");
  }

  private seedChaseGateCrystals(): void {
    this.chainOrbs.length = 0;
    for (let g = 0; g < CHASE_GATES.length; g++) {
      const gate = CHASE_GATES[g];
      if (this.shatteredGates.has(gate.id)) continue;
      // Big unmistakable Cyan + Gold crystal trio right in front of each Crystal Gate!
      const cz = gate.z + 3.4;
      spawnChainOrbCluster(this.chainOrbs, "shard", -2.1, cz, 1, 10, 220, 0, g * 1.1, true);
      spawnChainOrbCluster(this.chainOrbs, "gear", 0, cz - 0.6, 1, 16, 220, 0, g * 1.1 + 0.5, true);
      spawnChainOrbCluster(this.chainOrbs, "shard", 2.1, cz, 1, 10, 220, 0, g * 1.1 + 1.0, true);
    }
  }

  private loadElevatorWave(wave: number): void {
    this.smashWave = wave;
    this.smashGateOpen = false;
    this.smashWaveTransitionTimer = 0;
    this.chainOrbs.length = 0;
    this.drones.length = 0;
    this.activeBoltsInFlight = 0;

    const bp = getElevatorWaveBlueprint(wave);
    for (let i = 0; i < bp.crystals.length; i++) {
      const c = bp.crystals[i];
      spawnChainOrbCluster(
        this.chainOrbs,
        c.kind,
        c.x,
        c.z,
        1,
        c.damage,
        ELEVATOR_RADIUS - 0.9,
        0,
        i * 0.7,
        true,
      );
    }
    for (const d of bp.drones) {
      this.drones.push(spawnRiftDrone(d.angle, d.radius, d.hp));
    }
    this.showToast(bp.prompt, 2.6);
  }

  private seedCrownPrisms(): void {
    const spots: Array<{ kind: "shard" | "gear"; x: number; z: number; dmg: number }> = [
      { kind: "shard", x: -3.6, z: 1.6, dmg: 12 },
      { kind: "gear", x: -1.3, z: -0.6, dmg: 18 },
      { kind: "gear", x: 1.3, z: -0.6, dmg: 18 },
      { kind: "shard", x: 3.6, z: 1.6, dmg: 12 },
    ];
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      spawnChainOrbCluster(
        this.chainOrbs,
        s.kind,
        s.x,
        s.z,
        1,
        s.dmg,
        SANCTUM_ARENA_RADIUS - 1.2,
        0,
        i * 1.1,
        true,
      );
    }
  }

  public enterState(next: Level4State, opts?: { outOfHearts?: boolean }): void {
    this.state = next;
    this.stateT = 0;
    this.alertPrompt = null;
    this.hitstopTimer = 0;
    this.invulnTimer = 0.65;
    this.dodgeTimer = 0;
    this.attackVisualTimer = 0;
    this.heroHitFlash = 0;
    this.combo = createComboState();
    this.chainOrbs.length = 0;
    this.popups.length = 0;
    this.activeBoltsInFlight = 0;
    this.currentSwingStep = 1;
    this.currentSwingColor = "#38bdf8";
    this.player.vel.set(0, 0, 0);
    this.player.gravDir = -1;
    this.player.visualRoll = 0;
    this.player.grounded = true;
    this.hero.group.visible = true;

    if (next === "RIFT_ISLES") {
      this.setActiveZone("isles");
      this.shatteredGates.clear();
      this.lastGatePoppedId = null;
      this.stormZ = 22;
      this.chaseActive = false;
      this.chaseBoostTimer = 0;
      this.chaseVelY = 0;
      this.chaseObstacleCooldown = 0;
      this.inSkyArc = false;
      this.player.pos.set(0, 0, 0);
      this.player.yaw = Math.PI;
      this.camYaw = 0;
      this.camPitch = 0.19;
      this.camPos.set(0, 4.4, 9.6);
      this.camLook.set(0, 1.8, -16);
      this.seedChaseGateCrystals();
      this.saveCheckpoint("CP1");
      this.showToast("Act 1 · Outrun the Rift Storm!", 2.6);
    } else if (next === "SMASH_ARENA") {
      this.setActiveZone("smash");
      this.player.pos.set(0, 0, 6.8);
      this.player.yaw = Math.PI;
      this.camYaw = 0;
      this.camPitch = 0.34;
      this.camPos.set(0, 5.8, 13.4);
      this.camLook.set(0, 1.2, -1.8);
      this.loadElevatorWave(1);
      this.saveCheckpoint("CP2");
    } else if (next === "ARCHITECT_INTRO") {
      this.setActiveZone("sanctum");
      this.boss = createCrownBossState();
      this.player.pos.set(0, 0, 8.2);
      this.player.yaw = Math.PI;
      this.camPos.set(4.5, 4.0, 14.5);
      this.camLook.set(0, 3.6, -5.8);
      this.saveCheckpoint("CP3");
    } else if (next === "ARCHITECT_BOSS") {
      this.setActiveZone("sanctum");
      this.boss = createCrownBossState();
      this.pylonCooldown = 0;
      this.tetherBeamAge = -1;
      this.player.pos.set(0, 0, 8.0);
      this.player.yaw = Math.PI;
      this.camYaw = 0;
      this.camPitch = 0.24;
      this.camPos.set(0, 4.8, 14.8);
      this.camLook.set(0, 3.0, -5.8);
      this.seedCrownPrisms();
      this.saveCheckpoint("CP3");
      this.showToast("Final Boss · The World-Eater Crown!", 2.6);
    } else if (next === "WORLD_REBORN") {
      this.setActiveZone("sanctum");
      this.boss.action = "defeated";
      this.boss.hp = 0;
      this.player.pos.set(0, 0, 2.2);
      this.player.yaw = 0;
      sound.playVictory();
    } else if (next === "LEVEL4_COMPLETE") {
      this.setActiveZone("sanctum");
      this.boss.action = "defeated";
      this.boss.hp = 0;
      this.save.sagaCompleted = true;
      if (this.save.bestTimeSec === null || this.elapsedSec < this.save.bestTimeSec) {
        this.save.bestTimeSec = Math.round(this.elapsedSec);
      }
      saveLevel4Save(this.save);
      setPersistedCurrentLevel(4, { level1Completed: true, level2Completed: true });
    }

    if (opts?.outOfHearts) {
      this.playerHp = 0;
      this.outOfHearts = true;
      this.outReason =
        next === "ARCHITECT_BOSS"
          ? "Overwhelmed by The World-Eater Crown"
          : next === "SMASH_ARENA"
            ? "Struck down on the Prism Elevator"
            : "Swallowed by the Rift Storm";
      this.outLocationLabel =
        next === "ARCHITECT_BOSS"
          ? "Crown Sky-Sanctum"
          : next === "SMASH_ARENA"
            ? "Rising Prism Elevator"
            : "Shattering Sky-Bridge";
    }
  }

  public skipCinematic(): void {
    if (this.state === "ARCHITECT_INTRO") this.enterState("ARCHITECT_BOSS");
    else if (this.state === "WORLD_REBORN") this.enterState("LEVEL4_COMPLETE");
  }

  public respawnAtCheckpoint(): void {
    this.outOfHearts = false;
    this.outReason = null;
    this.outLocationLabel = null;
    if (this.playerHp <= 0) this.playerHp = this.playerMaxHp;
    if (this.state === "ARCHITECT_BOSS") {
      this.bossRetries++;
      this.enterState("ARCHITECT_BOSS");
    } else if (this.state === "SMASH_ARENA") {
      this.enterState("SMASH_ARENA");
    } else {
      this.enterState("RIFT_ISLES");
    }
  }

  public claimAdRevive(): void {
    claimRewardedAdHearts();
    this.playerHp = this.playerMaxHp;
    this.outOfHearts = false;
    this.outReason = null;
    this.outLocationLabel = null;
    this.invulnTimer = 2.4;
    resetPulseShieldAfterAd(this.pulseShield);
    if (this.state === "RIFT_ISLES") {
      this.stormZ = this.player.pos.z + 24;
      this.chaseActive = false;
    } else if (this.state === "SMASH_ARENA") {
      this.player.pos.set(0, 0.1, 6.8);
    } else if (this.state === "ARCHITECT_BOSS") {
      this.player.pos.set(0, 0.1, 8.2);
    }
    sound.playVictory();
    this.showToast("+3 Hearts Restored! Keep Pushing!", 2.4);
  }

  public restartFromStartAfterDecliningAd(): void {
    restartSameLevelWithoutAd(4);
    this.outOfHearts = false;
    this.outReason = null;
    this.outLocationLabel = null;
    this.playerHp = this.playerMaxHp;
    this.bossRetries = 0;
    this.shatteredGates.clear();
    resetPulseShieldAfterAd(this.pulseShield);
    this.enterState("RIFT_ISLES");
  }

  private saveCheckpoint(cp: "CP1" | "CP2" | "CP3"): void {
    this.save.checkpoint = cp;
    this.player.checkpointId = cp;
    saveLevel4Save(this.save);
  }

  private showToast(text: string, sec = 2.0): void {
    this.toastText = text;
    this.toastTimer = sec;
  }

  private spawnPopup(wx: number, wy: number, wz: number, text: string, color: string, big = false, life = 0.78): void {
    if (this.popups.length > 10) this.popups.shift();
    this.popups.push({ id: this.nextPopupId++, wx, wy, wz, text, color, age: 0, life, big });
  }

  private shatterChaseGate(gateId: string, gx: number, gz: number): void {
    if (this.shatteredGates.has(gateId)) return;
    this.shatteredGates.add(gateId);
    this.lastGatePoppedId = gateId;
    this.chaseBoostTimer = 1.9;
    this.hitstopTimer = 0.045;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.42);
    sound.playClash();
    this.vfx.spawnHitBurst(gx, 2.8, gz, "#fde047", { count: 18, speed: 7.4, ringScale: 6.4 });
    this.spawnPopup(gx, 3.6, gz, "GATE SHATTERED! +BOOST!", "#fde047", true, 1.0);
    this.showToast(`Crystal Gate ${this.shatteredGates.size}/${CHASE_GATES.length} Shattered! TURBO!`, 1.8);
    // Remove any remaining idle orbs belonging to this shattered gate
    for (let i = this.chainOrbs.length - 1; i >= 0; i--) {
      if (Math.abs(this.chainOrbs[i].z - (gz + 3.4)) < 3.0) {
        this.chainOrbs.splice(i, 1);
      }
    }
  }

  private triggerPrismChain(ox: number, oz: number, radius: number, boostDamage = 0): number {
    const res = triggerChainDetonation(this.chainOrbs, ox, oz, radius, Math.max(6.4, boostDamage));
    const count = res.triggeredCount;
    if (count > 0) {
      sound.playChainPop(0);
      this.combo.activeChainCount = Math.max(this.combo.activeChainCount, count);
      this.combo.activeChainResetSec = 2.4;
      if (count >= 3) {
        this.spawnPopup(ox, 2.5, oz, `MEGA CHAIN x${count}!`, "#fde047", true, 1.0);
      }
    }
    return count;
  }

  private celebrateCrownDefeat(): void {
    this.boss.action = "defeated";
    this.boss.hp = 0;
    this.boss.beamActive = false;
    this.boss.beamTelegraph = false;
    this.boss.shockwaveRadius = -1;
    this.boss.slamRingProgress = -1;
    this.shakeTrauma = 1.0;
    this.hitstopTimer = 0.08;
    sound.playVictory();
    this.vfx.spawnHitBurst(this.boss.x, 3.2, this.boss.z, "#fde047", { count: 24, speed: 8.6, ringScale: 8.5 });
    this.spawnPopup(this.boss.x, 4.4, this.boss.z, "WORLD RESTORED!", "#fde047", true, 1.4);
    this.enterState("WORLD_REBORN");
  }

  private applyPlayerDamage(reason: string, locationLabel: string): void {
    if (this.invulnTimer > 0 || this.pulseShield.activeSec > 0 || this.outOfHearts) return;
    resetComboStreak(this.combo);
    this.heroHitFlash = 0.34;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.45);
    this.invulnTimer = 1.25;
    sound.playHurt();
    this.vfx.spawnHitBurst(this.player.pos.x, this.player.pos.y + 1.1, this.player.pos.z, "#fb7185", {
      count: 10,
      speed: 5.0,
      ringScale: 3.0,
    });
    const res = consumeChanceHeart(this.playerHp);
    this.playerHp = res.heartsRemaining;
    if (res.outOfHearts) {
      this.playerHp = 0;
      this.outOfHearts = true;
      this.outReason = reason;
      this.outLocationLabel = locationLabel;
    } else {
      this.showToast(`${reason} (${this.playerHp}/${this.playerMaxHp} ♥)`, 1.6);
    }
  }

  private stepFreePlayer(dt: number, input: InputState, colliders: BoxCollider[], arenaRadiusLimit?: number): void {
    this.camYaw += input.camDeltaYaw;
    this.camPitch = Math.max(0.1, Math.min(0.84, this.camPitch + input.camDeltaPitch));

    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.attackVisualTimer > 0) this.attackVisualTimer = Math.max(0, this.attackVisualTimer - dt);

    if (input.dodgePressed && this.dodgeCooldown <= 0 && this.dodgeTimer <= 0) {
      this.dodgeTimer = 0.24;
      this.dodgeCooldown = 0.85;
      this.invulnTimer = Math.max(this.invulnTimer, 0.34);
      const hasStick = Math.hypot(input.moveX, input.moveY) > 0.15;
      if (hasStick) {
        const fx = -Math.sin(this.camYaw);
        const fz = -Math.cos(this.camYaw);
        const rx = Math.cos(this.camYaw);
        const rz = -Math.sin(this.camYaw);
        const mx = rx * input.moveX + fx * input.moveY;
        const mz = rz * input.moveX + fz * input.moveY;
        const mLen = Math.hypot(mx, mz) || 1;
        this.dodgeDirX = mx / mLen;
        this.dodgeDirZ = mz / mLen;
      } else {
        this.dodgeDirX = Math.sin(this.player.yaw);
        this.dodgeDirZ = Math.cos(this.player.yaw);
      }

      const dBoss = Math.hypot(this.player.pos.x - this.boss.x, this.player.pos.z - this.boss.z);
      const bossPerf =
        this.state === "ARCHITECT_BOSS" &&
        isPerfectDodgeWindow(
          this.boss.action === "windup_beam" || this.boss.action === "windup_skyfall" ? "windup_lunge" : this.boss.action,
          dBoss,
          12.0,
        );
      const dronePerf =
        this.state === "SMASH_ARENA" &&
        this.drones.some(
          (d) =>
            d.action !== "defeated" &&
            isPerfectDodgeWindow(d.action, Math.hypot(this.player.pos.x - d.x, this.player.pos.z - d.z), 6.2),
        );
      if (bossPerf || dronePerf) {
        this.combo.counterWindowSec = 2.2;
        this.combo.timeSnapSec = 0.24;
        sound.playPerfectDodge();
        this.vfx.spawnAfterimage(this.player.pos.x, this.player.pos.y, this.player.pos.z, "#fde047", 1.15);
        this.spawnPopup(this.player.pos.x, this.player.pos.y + 2.1, this.player.pos.z, "TIME SNAP!", "#fde047", true, 0.9);
      } else {
        sound.playJump();
        this.vfx.spawnAfterimage(this.player.pos.x, this.player.pos.y, this.player.pos.z, "#38bdf8", 0.95);
      }
    }

    if (this.dodgeTimer > 0) {
      this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
      this.player.pos.x += this.dodgeDirX * 13.0 * dt;
      this.player.pos.z += this.dodgeDirZ * 13.0 * dt;
      this.player.speedRatio = 1;
      resolveCircleVsAABBs(this.player.pos, this.player.pos.y, PHYS.height, HERO_COLLISION_RADIUS, colliders, this.player.gravDir);
    } else {
      const wasGrounded = this.player.grounded;
      stepPlayerPhysics(this.player, input, this.camYaw, colliders, dt);
      if (wasGrounded && !this.player.grounded && this.player.vel.y * -this.player.gravDir > 0.5) {
        sound.playJump();
      }
    }

    if (arenaRadiusLimit !== undefined) {
      clampToCircle(this.player.pos, arenaRadiusLimit);
    }
  }

  private handleMeleeAgainstDrones(swing: { swingStep: 1 | 2 | 3; isFinisher: boolean; isCounter: boolean }): boolean {
    let hitAny = false;
    for (let i = this.drones.length - 1; i >= 0; i--) {
      const d = this.drones[i];
      if (d.action === "defeated") continue;
      const dist = Math.hypot(this.player.pos.x - d.x, this.player.pos.z - d.z);
      if (dist > 4.4) continue;
      hitAny = true;
      const clashed = checkBladeClash(d.action === "dash" ? "lunge" : d.action, dist);
      if (clashed) {
        sound.playClash();
        d.action = "staggered";
        d.timer = 2.0;
        d.hitFlash = 0.3;
        this.spawnPopup(d.x, 2.3, d.z, "CLASH!", "#fde047", true, 0.85);
        this.vfx.spawnHitBurst(d.x, d.y, d.z, "#fde047", { count: 14, speed: 6.5, ringScale: 4.2 });
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.3);
      }
      const dmg = clashed || swing.isFinisher || swing.isCounter ? 2 : 1;
      d.hp -= dmg;
      d.hitFlash = 0.22;
      registerComboHit(this.combo);
      if (d.hp <= 0) {
        d.action = "defeated";
        this.vfx.spawnHitBurst(d.x, d.y, d.z, "#e879f9", { count: 16, speed: 6.8, ringScale: 4.6 });
        this.spawnPopup(d.x, 2.4, d.z, "DRONE DOWN!", "#fde047", true, 0.9);
        spawnChainOrbCluster(this.chainOrbs, "shard", d.x, d.z, 2, 10, ELEVATOR_RADIUS - 0.9, 0, this.stateT * 2.0);
      } else {
        this.vfx.spawnHitBurst(d.x, d.y, d.z, "#38bdf8", { count: 8, speed: 4.5, ringScale: 2.6 });
        this.spawnPopup(d.x, 2.1, d.z, `-${dmg}`, "#f8fafc", false, 0.65);
      }
    }
    return hitAny;
  }

  private updateThirdPersonCam(dt: number, colliders: BoxCollider[], dist = 8.4, height = 2.8, lookYOffset = 1.6, maxRadius?: number): void {
    const k = 1 - Math.exp(-8.5 * dt);
    const lookX = this.player.pos.x;
    const lookY = this.player.pos.y + lookYOffset;
    const lookZ = this.player.pos.z;
    this._desiredCamLook.set(lookX, lookY, lookZ);
    const ox = Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist;
    const oy = Math.sin(this.camPitch) * dist + height * 0.5;
    const oz = Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist;
    this._desiredCamPos.set(lookX + ox, lookY + oy, lookZ + oz);

    if (maxRadius !== undefined) {
      const r = Math.hypot(this._desiredCamPos.x, this._desiredCamPos.z);
      if (r > maxRadius) {
        const s = maxRadius / r;
        this._desiredCamPos.x *= s;
        this._desiredCamPos.z *= s;
      }
    }

    if (colliders.length > 0) {
      this._rayDir.subVectors(this._desiredCamPos, this._desiredCamLook);
      const maxD = this._rayDir.length();
      if (maxD > 0.2) {
        this._rayDir.divideScalar(maxD);
        const hitDist = raycastCameraColliders(this._desiredCamLook, this._rayDir, maxD, colliders);
        if (hitDist !== null && hitDist < maxD - 0.35) {
          this._desiredCamPos.copy(this._desiredCamLook).addScaledVector(this._rayDir, Math.max(1.8, hitDist - 0.35));
        }
      }
    }
    this.camPos.lerp(this._desiredCamPos, k);
    this.camLook.lerp(this._desiredCamLook, k);
  }

  private updateCombatCam(dt: number, focus: THREE.Vector3): void {
    const k = 1 - Math.exp(-7.5 * dt);
    const dx = this.player.pos.x - focus.x;
    const dz = this.player.pos.z - focus.z;
    const dLen = Math.hypot(dx, dz) || 1;
    const nx = dx / dLen;
    const nz = dz / dLen;
    this._desiredCamPos.set(this.player.pos.x + nx * 8.5, Math.max(4.4, this.player.pos.y + 4.4), this.player.pos.z + nz * 8.5);
    this._desiredCamLook.set(
      this.player.pos.x * 0.38 + focus.x * 0.62,
      this.player.pos.y * 0.2 + focus.y * 0.8,
      this.player.pos.z * 0.36 + focus.z * 0.64,
    );
    this.camPos.lerp(this._desiredCamPos, k);
    this.camLook.lerp(this._desiredCamLook, k);
  }

  public step(
    dt: number,
    totalTime: number,
    input: InputState,
    camera: THREE.PerspectiveCamera,
    paused = false,
    measuredFps = 60,
  ): Level4StepResult {
    const rawDt = Math.min(0.05, Math.max(0.001, dt));
    if (this.toastTimer > 0 && !paused) {
      this.toastTimer -= rawDt;
      if (this.toastTimer <= 0) this.toastText = null;
    }
    if (this.shakeTrauma > 0 && !paused) this.shakeTrauma = Math.max(0, this.shakeTrauma - rawDt * 2.1);

    if (!paused) {
      this.heroHitFlash = Math.max(0, this.heroHitFlash - rawDt);
      tickComboState(this.combo, rawDt);
      for (let i = this.popups.length - 1; i >= 0; i--) {
        this.popups[i].age += rawDt;
        if (this.popups[i].age >= this.popups[i].life) this.popups.splice(i, 1);
      }
      const targetX = this.state === "ARCHITECT_BOSS" ? this.boss.x : 0;
      const targetY = this.state === "ARCHITECT_BOSS" ? this.boss.y : 1.6;
      const targetZ = this.state === "ARCHITECT_BOSS" ? this.boss.z : -2.2;
      const boltImpacts = this.vfx.update(rawDt, targetX, targetY, targetZ);
      this.activeBoltsInFlight = Math.max(0, this.activeBoltsInFlight - boltImpacts.length);
      for (let h = 0; h < boltImpacts.length; h++) {
        const hit = boltImpacts[h];
        const boltCol = hit.damage >= 16 ? "#fde047" : "#38bdf8";
        if (this.state === "ARCHITECT_BOSS" && this.boss.action !== "defeated") {
          const dealt = Math.max(8, Math.round(hit.damage * (this.boss.action === "staggered" || this.boss.action === "exposed" ? 1.5 : 1.0)));
          this.boss.hp = Math.max(0, this.boss.hp - dealt);
          this.boss.hitFlashTimer = 0.16;
          this.boss.shieldActive = false;
          registerComboHit(this.combo);
          this.vfx.spawnHitBurst(this.boss.x, this.boss.y, this.boss.z, boltCol, { count: 10, speed: 5.8, ringScale: 3.6 });
          this.spawnPopup(this.boss.x, this.boss.y + 1.4, this.boss.z, `CHAIN -${dealt}`, boltCol, true, 0.78);
          if (this.boss.hp <= 0) {
            this.celebrateCrownDefeat();
          } else if (hit.damage >= 16 && this.boss.action !== "staggered") {
            staggerCrownBoss(this.boss, 3.6);
            this.spawnPopup(this.boss.x, this.boss.y + 2.2, this.boss.z, "SHIELD BROKEN!", "#fde047", true, 1.0);
          }
        } else if (this.state === "SMASH_ARENA") {
          const targetDrone = this.drones.find((d) => d.action !== "defeated");
          if (targetDrone) {
            targetDrone.hp -= 1;
            targetDrone.hitFlash = 0.25;
            this.vfx.spawnHitBurst(targetDrone.x, targetDrone.y, targetDrone.z, boltCol, { count: 8, speed: 5.0, ringScale: 3.2 });
            if (targetDrone.hp <= 0) {
              targetDrone.action = "defeated";
              this.spawnPopup(targetDrone.x, 2.3, targetDrone.z, "DRONE DOWN!", "#fde047", true, 0.85);
            }
          }
        }
      }
    }

    let simDt = paused || this.outOfHearts ? 0 : rawDt;
    if (this.hitstopTimer > 0 && simDt > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - simDt);
      simDt = 0;
    } else if (simDt > 0) {
      const slowK = this.combo.timeSnapSec > 0 && (this.state === "SMASH_ARENA" || this.state === "ARCHITECT_BOSS") ? 0.36 : 1.0;
      simDt *= slowK;
      this.stateT += simDt;
      this.elapsedSec += simDt;
    }

    // Step Candy-Crush domino chain cascades across ALL 3 acts!
    if (simDt > 0) {
      const radius = this.state === "SMASH_ARENA" ? ELEVATOR_RADIUS - 0.9 : this.state === "ARCHITECT_BOSS" ? SANCTUM_ARENA_RADIUS - 1.2 : 240;
      const poppedOrbs = stepChainOrbs(this.chainOrbs, simDt, radius);
      for (const orb of poppedOrbs) {
        sound.playChainPop(orb.chainIndex);
        this.combo.activeChainCount = Math.max(this.combo.activeChainCount, orb.chainIndex + 1);
        this.combo.activeChainResetSec = 2.2;
        const burstCol = orb.kind === "gear" ? "#fde047" : "#38bdf8";
        this.vfx.spawnHitBurst(orb.x, orb.y, orb.z, burstCol, { count: 9, speed: 5.4, ringScale: 3.2 });
        if (this.state === "RIFT_ISLES") {
          for (const g of CHASE_GATES) {
            if (!this.shatteredGates.has(g.id) && Math.abs(orb.z - (g.z + 3.4)) < 3.2) {
              this.shatterChaseGate(g.id, 0, g.z);
              break;
            }
          }
        } else if (this.state === "SMASH_ARENA") {
          this.activeBoltsInFlight++;
          this.vfx.spawnHomingBolt(orb.x, orb.y, orb.z, burstCol, orb.damage, orb.chainIndex);
        } else if (this.state === "ARCHITECT_BOSS") {
          this.activeBoltsInFlight++;
          this.vfx.spawnHomingBolt(orb.x, orb.y, orb.z, burstCol, orb.damage, orb.chainIndex);
        }
      }
    }

    if (this.invulnTimer > 0 && simDt > 0) this.invulnTimer = Math.max(0, this.invulnTimer - simDt);
    if (this.chaseBoostTimer > 0 && simDt > 0) this.chaseBoostTimer = Math.max(0, this.chaseBoostTimer - simDt);
    if (this.chaseObstacleCooldown > 0 && simDt > 0) this.chaseObstacleCooldown = Math.max(0, this.chaseObstacleCooldown - simDt);
    if (this.pylonCooldown > 0 && simDt > 0) this.pylonCooldown = Math.max(0, this.pylonCooldown - simDt);
    if (this.tetherBeamAge >= 0 && simDt > 0) {
      this.tetherBeamAge += simDt;
      if (this.tetherBeamAge > 1.2) this.tetherBeamAge = -1;
    }

    // Handle Q (Pulse / Chain Blast / Shield) across ALL 3 acts!
    if (simDt > 0) {
      stepPulseShield(this.pulseShield, simDt);
      if (input.gravityPulsePressed) {
        if (this.state === "RIFT_ISLES") {
          const popped = this.triggerPrismChain(this.player.pos.x, this.player.pos.z, 12.5, 10);
          sound.playGravityPulse();
          this.vfx.spawnHitBurst(this.player.pos.x, this.player.pos.y + 1.0, this.player.pos.z, "#38bdf8", {
            count: 14,
            speed: 6.4,
            ringScale: 5.0,
          });
          if (popped === 0) {
            this.chaseBoostTimer = Math.max(this.chaseBoostTimer, 0.95);
            activatePulseShield(this.pulseShield);
            this.showToast("Rift Surge Shield!", 1.2);
          }
        } else if (this.state === "SMASH_ARENA") {
          const popped = this.triggerPrismChain(this.player.pos.x, this.player.pos.z, 15.0, 12);
          sound.playGravityPulse();
          this.vfx.spawnHitBurst(this.player.pos.x, this.player.pos.y + 1.0, this.player.pos.z, "#38bdf8", {
            count: 14,
            speed: 6.4,
            ringScale: 5.2,
          });
          if (popped === 0) {
            activatePulseShield(this.pulseShield);
            this.showToast("Pulse Shield Active!", 1.2);
          }
        } else if (this.state === "ARCHITECT_BOSS") {
          const popped = this.triggerPrismChain(this.player.pos.x, this.player.pos.z, 16.0, 14);
          if (activatePulseShield(this.pulseShield)) {
            sound.playGravityPulse();
            this.vfx.spawnHitBurst(this.player.pos.x, this.player.pos.y + 1.0, this.player.pos.z, "#38bdf8", {
              count: 14,
              speed: 6.4,
              ringScale: 5.2,
            });
            const dBoss = Math.hypot(this.player.pos.x - this.boss.x, this.player.pos.z - this.boss.z);
            if (dBoss < 10.5 && this.boss.action !== "staggered" && this.boss.action !== "defeated") {
              staggerCrownBoss(this.boss, 3.8);
              this.tetherBeamAge = 0;
              this.spawnPopup(this.boss.x, this.boss.y + 2.0, this.boss.z, "OVERLOAD!", "#38bdf8", true, 0.95);
            }
          } else if (popped > 0) {
            sound.playGravityPulse();
          }
        }
      }
    }

    let hudMode: Level4HudMode = "explore";
    let activePreset: StylePreset = PRESET_CHASE;
    let objective = "Outrun the Rift Storm!";
    let hint: string | null = null;
    let nearbyInter: HudSnapshot["nearbyInteractable"] = null;
    let dialogueSpeaker: string | null = null;
    let dialogueText: string | null = null;
    let subtitle: string | null = null;
    let heroMode: BodyMode = "stand";
    let heroExpr = "neutral";
    let gravityPulseRecommended = false;
    let bossName: string | null = null;

    if (this.state === "RIFT_ISLES") {
      // =========================================================================
      // ACT 1 — THE SHATTERING SKY-BRIDGE (HIGH-SPEED STORM CHASE)
      // =========================================================================
      const iw = this.setActiveZone("isles") as IslesWorldBuild;
      hudMode = "explore";
      activePreset = PRESET_CHASE;
      const pct = Math.round(getChaseProgress(this.player.pos.z) * 100);
      objective = `Escape the Rift Storm · ${pct}%`;
      hint = "Hold W / Up to sprint · Space to jump beams · Press Q / Smash near Crystal Gates!";
      gravityPulseRecommended = CHASE_GATES.some(
        (g) => !this.shatteredGates.has(g.id) && Math.abs(this.player.pos.z - g.z) < 12,
      );

      if (simDt > 0) {
        if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - simDt);
        if (this.attackVisualTimer > 0) this.attackVisualTimer = Math.max(0, this.attackVisualTimer - simDt);

        const isMovingForward = input.moveY > 0.1 || input.sprint;
        if (isMovingForward || Math.abs(this.player.pos.z) > 2.5) {
          this.chaseActive = true;
        }

        // Crisp responsive Sky-Bridge runner movement (fast forward, silky lane steering!)
        const baseFwd = this.chaseActive ? (this.chaseBoostTimer > 0 ? 11.8 : 8.6) : 0;
        const steer = input.moveX;
        const fwdInput = this.chaseActive ? (input.moveY < -0.15 ? 4.8 : baseFwd) : input.moveY * 7.5;
        this.player.vel.x += (steer * 8.2 - this.player.vel.x) * Math.min(1, simDt * 14);
        this.player.vel.z += (-fwdInput - this.player.vel.z) * Math.min(1, simDt * 10);

        this.player.pos.x += this.player.vel.x * simDt;
        this.player.pos.z += this.player.vel.z * simDt;
        this.player.pos.x = Math.max(-CHASE_HALF_WIDTH + 0.65, Math.min(CHASE_HALF_WIDTH - 0.65, this.player.pos.x));

        // Smooth Sky-Arc Boost Tunnel (-68 -> -84) lifts hero cleanly along glowing rings!
        const arcY = sampleSkyArcHeight(this.player.pos.z);
        if (arcY > 0.05) {
          this.inSkyArc = true;
          this.player.pos.x += (0 - this.player.pos.x) * Math.min(1, simDt * 8);
          this.player.pos.y += (arcY - this.player.pos.y) * Math.min(1, simDt * 14);
          this.chaseVelY = 0;
          this.player.grounded = false;
        } else {
          if (this.inSkyArc) {
            this.inSkyArc = false;
            this.chaseBoostTimer = Math.max(this.chaseBoostTimer, 1.0);
            this.spawnPopup(this.player.pos.x, 2.2, this.player.pos.z, "SKY BOOST!", "#38bdf8", true, 0.85);
            sound.playGravityFlip(true);
          }
          if (input.jumpPressed && this.player.grounded) {
            this.chaseVelY = 8.4;
            this.player.grounded = false;
            sound.playJump();
          }
          this.chaseVelY -= 21.0 * simDt;
          this.player.pos.y += this.chaseVelY * simDt;
          if (this.player.pos.y <= 0) {
            this.player.pos.y = 0;
            this.chaseVelY = 0;
            this.player.grounded = true;
          }
        }

        // Visual facing & stride speed
        this.player.yaw = Math.PI + Math.atan2(-this.player.vel.x, Math.max(0.5, -this.player.vel.z)) * 0.45;
        const speed = Math.hypot(this.player.vel.x, this.player.vel.z);
        this.player.speedRatio = Math.min(1, speed / 8.0);
        if (this.player.grounded && speed > 0.3) this.player.walkPhase += (speed / 2.2) * simDt;

        // Attack swings shatter gate crystals effortlessly
        if (input.attackPressed && this.attackCooldown <= 0) {
          this.attackCooldown = 0.28;
          this.attackVisualTimer = 0.24;
          sound.playComboSlash(3);
          this.triggerPrismChain(this.player.pos.x, this.player.pos.z, 9.5, 10);
        }

        // Auto-trigger Crystal Gate chain blasts when running straight into them!
        for (const gate of CHASE_GATES) {
          if (this.shatteredGates.has(gate.id)) continue;
          const distToCluster = Math.abs(this.player.pos.z - (gate.z + 3.4));
          if (distToCluster < 6.5) {
            nearbyInter = { id: gate.id, label: gate.label, kind: "level4_action" };
            if (distToCluster < 2.1 || input.interactPressed) {
              this.triggerPrismChain(0, gate.z + 3.4, 8.5, 10);
              this.shatterChaseGate(gate.id, 0, gate.z);
            }
          }
          // Soft physical clamp if gate somehow still intact
          if (!this.shatteredGates.has(gate.id) && this.player.pos.z < gate.z + 1.0 && this.player.pos.z > gate.z - 2.0) {
            this.player.pos.z = gate.z + 1.0;
          }
        }

        // Fair obstacle checks
        this.alertPrompt = null;
        for (const obs of CHASE_OBSTACLES) {
          const dz = this.player.pos.z - obs.z;
          if (dz > 1.2 && dz < 10.5 && obs.label) {
            this.alertPrompt = obs.label;
          }
          if (this.chaseObstacleCooldown <= 0 && !this.inSkyArc && checkChaseObstacleHit(obs, this.player.pos.x, this.player.pos.y, this.player.pos.z)) {
            this.chaseObstacleCooldown = 0.9;
            this.applyPlayerDamage(
              obs.kind === "sweeper" ? "Clipped by a Rift Beam!" : "Slammed into a Fallen Pillar!",
              "Shattering Sky-Bridge",
            );
          }
        }

        // Roaring Rift Storm Wall pursuit!
        const stormRes = stepStormWall(this.stormZ, this.player.pos.z, simDt, this.chaseActive);
        this.stormZ = stormRes.stormZ;
        if (stormRes.caught) {
          this.applyPlayerDamage("Swallowed by the Rift Storm!", "Shattering Sky-Bridge");
          this.stormZ = this.player.pos.z + 18;
          this.chaseBoostTimer = 1.6;
        }

        // Finish line -> Act 2: Rising Prism Elevator!
        if (this.player.pos.z <= -CHASE_LENGTH + 2.2) {
          sound.playVictory();
          this.vfx.spawnHitBurst(0, 2.5, -CHASE_LENGTH, "#fde047", { count: 20, speed: 7.4, ringScale: 6.5 });
          this.enterState("SMASH_ARENA");
        }
      }

      heroMode = !this.player.grounded ? "shock" : this.player.speedRatio > 0.12 ? "walk" : "stand";
      // Smooth dynamic forward chase camera
      const k = 1 - Math.exp(-9.0 * rawDt);
      this._desiredCamPos.set(this.player.pos.x * 0.52, this.player.pos.y + (this.inSkyArc ? 3.2 : 4.2), this.player.pos.z + 9.2);
      this._desiredCamLook.set(this.player.pos.x * 0.45, this.player.pos.y + 1.8, this.player.pos.z - 12.0);
      this.camPos.lerp(this._desiredCamPos, k);
      this.camLook.lerp(this._desiredCamLook, k);
      iw.update(totalTime, {
        stormZ: this.stormZ,
        shatteredGates: this.shatteredGates,
        playerZ: this.player.pos.z,
      });
    } else if (this.state === "SMASH_ARENA") {
      // =========================================================================
      // ACT 2 — THE RISING PRISM ELEVATOR (3-WAVE CHAIN-SMASH + RIFT DRONES)
      // =========================================================================
      const sw = this.setActiveZone("smash") as SmashArenaWorldBuild;
      hudMode = "smash";
      activePreset = this.smashWave === 3 ? PRESET_ELEV_W3 : this.smashWave === 2 ? PRESET_ELEV_W2 : PRESET_ELEV_W1;
      const aliveDrones = this.drones.filter((d) => d.action !== "defeated").length;
      objective = this.smashGateOpen
        ? "Storm Dome Breached! Enter the Crown Gate"
        : `Elevator Wave ${this.smashWave}/${ELEVATOR_TOTAL_WAVES} · ${this.chainOrbs.length} Prisms & ${aliveDrones} Drones`;
      hint = this.smashGateOpen
        ? "Sprint north into the golden Crown Portal!"
        : "Hit any prism or press Q (Pulse) for a MEGA CHAIN blast!";
      gravityPulseRecommended = this.chainOrbs.length > 0;

      if (simDt > 0) {
        this.stepFreePlayer(simDt, input, sw.colliders, ELEVATOR_RADIUS - 0.8);
        const dEv = stepRiftDrones(
          this.drones,
          this.player.pos.x,
          this.player.pos.z,
          this.invulnTimer > 0 || this.pulseShield.activeSec > 0,
          simDt,
          ELEVATOR_RADIUS - 0.7,
        );
        this.alertPrompt = dEv.telegraphLabel;
        if (dEv.playerHit) {
          this.applyPlayerDamage("Blasted by a Rift Drone!", `Prism Elevator · Wave ${this.smashWave}`);
        }
        for (const d of this.drones) {
          if (d.action === "defeated") continue;
          separateSolidActors(this.player.pos, HERO_COLLISION_RADIUS, d, DRONE_COLLISION_RADIUS, 0.6, 0.4);
        }

        if (input.attackPressed && this.attackCooldown <= 0) {
          const swing = advanceComboStep(this.combo);
          this.currentSwingStep = swing.swingStep;
          this.currentSwingColor = swing.swingStep === 3 ? "#fde047" : swing.swingStep === 2 ? "#e879f9" : "#38bdf8";
          this.attackCooldown = swing.swingStep === 3 ? 0.4 : 0.28;
          this.attackVisualTimer = swing.swingStep === 3 ? 0.28 : 0.22;
          sound.playComboSlash(swing.swingStep);
          this.handleMeleeAgainstDrones(swing);
          const triggered = this.triggerPrismChain(this.player.pos.x, this.player.pos.z, 5.8, 11);
          if (triggered > 0) this.hitstopTimer = 0.04;
        }

        const remainingDrones = this.drones.filter((d) => d.action !== "defeated").length;
        if (!this.smashGateOpen && this.chainOrbs.length === 0 && remainingDrones === 0 && this.activeBoltsInFlight === 0) {
          this.smashWaveTransitionTimer += simDt;
          if (this.smashWaveTransitionTimer >= 0.6) {
            if (this.smashWave < ELEVATOR_TOTAL_WAVES) {
              sound.playVictory();
              this.loadElevatorWave(this.smashWave + 1);
            } else {
              this.smashGateOpen = true;
              sound.playVictory();
              this.vfx.spawnHitBurst(0, 2.2, -ELEVATOR_RADIUS + 1.0, "#fde047", { count: 22, speed: 7.6, ringScale: 7.0 });
              this.showToast("ASCENSION COMPLETE! Enter the Crown Portal!", 3.0);
            }
          }
        }

        if (this.smashGateOpen) {
          const dGate = Math.hypot(this.player.pos.x, this.player.pos.z - (-ELEVATOR_RADIUS + 1.0));
          if (dGate < 4.5) {
            nearbyInter = { id: "enter_sanctum", label: "Enter World-Eater Sanctum", kind: "level4_action" };
            if (dGate < 3.0 || input.interactPressed) {
              sound.playGravityFlip(true);
              this.enterState("ARCHITECT_INTRO");
            }
          }
        }
      }

      heroMode = this.attackVisualTimer > 0 ? "point" : this.dodgeTimer > 0 ? "shock" : this.player.speedRatio > 0.1 ? "walk" : "stand";
      this.updateThirdPersonCam(rawDt, sw.colliders, 9.6, 3.2, 1.4, ELEVATOR_RADIUS + 3.2);
      sw.update(totalTime, { drones: this.drones, gateOpen: this.smashGateOpen, wave: this.smashWave });
    } else if (this.state === "ARCHITECT_INTRO") {
      // =========================================================================
      // ACT 3A — WORLD-EATER CROWN AWAKENING CINEMATIC
      // =========================================================================
      const bdw = this.setActiveZone("sanctum") as SanctumWorldBuild;
      hudMode = "cinematic";
      activePreset = PRESET_SANCTUM_P1;
      const riseK = Math.min(1, Math.max(0, (this.stateT - 0.3) / 2.6));
      const smoothRise = riseK * riseK * (3 - 2 * riseK);
      dialogueSpeaker = "The World-Eater Crown";
      dialogueText = "You escaped my storm... Now watch the sky itself shatter!";
      subtitle = "The World-Eater Crown awakens! Jump its beams & chain Prisms to break its shield!";
      heroMode = "point";
      heroExpr = "gasp";
      this.camPos.set(4.5 * (1 - Math.min(1, this.stateT / 3.8)), 3.2 + smoothRise * 2.1, 14.5);
      this.camLook.set(0, 2.8 + smoothRise * 1.4, -5.8);
      bdw.update(totalTime, {
        boss: this.boss,
        bossRiseK: smoothRise,
        pylonReady: true,
        tetherBeamAge: -1,
        finaleBeamK: 0,
        pacified: false,
      });
      if (this.stateT >= 4.0) this.enterState("ARCHITECT_BOSS");
    } else if (this.state === "ARCHITECT_BOSS") {
      // =========================================================================
      // ACT 3B — 3-PHASE FINAL BOSS: THE WORLD-EATER CROWN
      // =========================================================================
      const bdw = this.setActiveZone("sanctum") as SanctumWorldBuild;
      hudMode = "combat";
      activePreset = this.boss.phase === 3 ? PRESET_SANCTUM_P3 : this.boss.phase === 2 ? PRESET_SANCTUM_P2 : PRESET_SANCTUM_P1;
      bossName = "The World-Eater Crown";
      objective = this.boss.action === "staggered" || this.boss.action === "exposed"
        ? "CORE EXPOSED — Rush In & Combo!"
        : this.boss.shieldActive
          ? "Chain Prisms, Press Q, or Fire a Sky-Pylon to Crack Its Shield!"
          : `Phase ${this.boss.phase}/3 · Shatter The World-Eater Crown`;

      if (simDt > 0) {
        this.stepFreePlayer(simDt, input, bdw.colliders, SANCTUM_ARENA_RADIUS - 0.8);
        if (this.boss.y < 2.8) {
          separateSolidActors(this.player.pos, HERO_COLLISION_RADIUS, this.boss, CROWN_COLLISION_RADIUS, 1.0, 0.0);
        }
        clampToCircle(this.player.pos, SANCTUM_ARENA_RADIUS - 0.8);

        const bEv = stepCrownBoss(
          this.boss,
          simDt,
          this.player.pos.x,
          this.player.pos.y,
          this.player.pos.z,
          this.invulnTimer > 0 || this.pulseShield.activeSec > 0,
          SANCTUM_ARENA_RADIUS - 1.1,
        );
        this.alertPrompt = bEv.alertPrompt;
        if (bEv.phaseChangedTo) {
          sound.playGravityFlip(false);
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.55);
          this.showToast(`World-Eater Crown enters Phase ${bEv.phaseChangedTo}!`, 2.4);
        }
        if (bEv.slamImpact) {
          sound.playClash();
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.65);
          this.vfx.spawnHitBurst(this.boss.slamTargetX, 0.8, this.boss.slamTargetZ, "#fb7185", {
            count: 20,
            speed: 7.4,
            ringScale: 7.5,
          });
        }
        if (bEv.summonPrisms) {
          this.seedCrownPrisms();
          this.showToast("Prisms dropped! Smash or press Q to blast the Crown!", 2.2);
        }
        if (bEv.playerDamaged && bEv.damageReason) {
          this.applyPlayerDamage(bEv.damageReason, `World-Eater Crown · Phase ${this.boss.phase}`);
        }

        // Golden Sky-Pylons overload & crash the Crown straight to the deck!
        if (this.pylonCooldown <= 0 && this.boss.action !== "staggered" && this.boss.action !== "defeated") {
          for (let i = 0; i < bdw.pylonPositions.length; i++) {
            const pp = bdw.pylonPositions[i];
            const dPylon = Math.hypot(this.player.pos.x - pp.x, this.player.pos.z - pp.z);
            if (dPylon < 3.0) {
              nearbyInter = { id: `l4_pylon_${i}`, label: "Fire Golden Sky-Pylon", kind: "level4_action" };
              if (input.interactPressed || dPylon < 1.8) {
                this.pylonCooldown = 9.0;
                this.tetherBeamAge = 0;
                staggerCrownBoss(this.boss, 4.2);
                sound.playGravityFlip(true);
                this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.52);
                this.seedCrownPrisms();
                this.triggerPrismChain(this.boss.x, this.boss.z, 13.0, 14);
                this.spawnPopup(this.boss.x, this.boss.y + 2.2, this.boss.z, "PYLON OVERLOAD!", "#fde047", true, 1.0);
              }
            }
          }
        }

        // 3-hit melee combo + Prism chain triggers
        if (input.attackPressed && this.attackCooldown <= 0) {
          const swing = advanceComboStep(this.combo);
          this.currentSwingStep = swing.swingStep;
          this.currentSwingColor = swing.isCounter ? "#fef08a" : swing.swingStep === 3 ? "#fde047" : swing.swingStep === 2 ? "#c084fc" : "#38bdf8";
          this.attackCooldown = swing.swingStep === 3 ? 0.42 : 0.3;
          this.attackVisualTimer = swing.swingStep === 3 ? 0.28 : 0.22;
          sound.playComboSlash(swing.swingStep);

          this.triggerPrismChain(this.player.pos.x, this.player.pos.z, swing.isFinisher ? 8.6 : 5.6, 12);

          const hit = strikeCrownBoss(this.boss, this.player.pos.x, this.player.pos.z, 15);
          if (hit.dealt > 0) {
            const extra = Math.round(hit.dealt * (swing.dmgMult - 1));
            const total = hit.dealt + extra;
            if (extra > 0) this.boss.hp = Math.max(0, this.boss.hp - extra);
            registerComboHit(this.combo);
            this.hitstopTimer = hit.weakPoint || swing.isFinisher ? 0.068 : 0.032;
            this.shakeTrauma = Math.min(1, this.shakeTrauma + (hit.weakPoint ? 0.44 : 0.16));
            this.vfx.spawnHitBurst(this.boss.x, this.boss.y, this.boss.z, hit.weakPoint ? "#fde047" : "#38bdf8", {
              count: hit.weakPoint ? 16 : 8,
              speed: 6.4,
              ringScale: hit.weakPoint ? 5.0 : 2.8,
            });
            this.spawnPopup(
              this.boss.x,
              this.boss.y + 1.8,
              this.boss.z,
              swing.isCounter ? `COUNTER -${total}` : hit.weakPoint ? `CRIT -${total}` : `-${total}`,
              hit.weakPoint || swing.isCounter ? "#fde047" : "#f8fafc",
              hit.weakPoint || swing.isCounter,
            );
            if (this.boss.hp <= 0) this.celebrateCrownDefeat();
          }
        }

        gravityPulseRecommended =
          this.chainOrbs.length >= 2 ||
          (this.pulseShield.cooldownSec <= 0 && (this.boss.shieldActive || this.boss.action === "windup_beam"));
      }

      heroMode = this.attackVisualTimer > 0 ? "point" : this.dodgeTimer > 0 ? "shock" : this.player.speedRatio > 0.1 ? "walk" : "stand";
      this._bossFocus.set(this.boss.x, Math.max(2.2, this.boss.y * 0.75), this.boss.z);
      this.updateCombatCam(rawDt, this._bossFocus);
      bdw.update(totalTime, {
        boss: this.boss,
        bossRiseK: 1,
        pylonReady: this.pylonCooldown <= 0,
        tetherBeamAge: this.tetherBeamAge,
        finaleBeamK: 0,
        pacified: false,
      });
    } else if (this.state === "WORLD_REBORN") {
      // =========================================================================
      // FINALE — WORLD REBORN (RADIANT SUNLIGHT RESTORATION)
      // =========================================================================
      const bdw = this.setActiveZone("sanctum") as SanctumWorldBuild;
      hudMode = "cinematic";
      activePreset = PRESET_REBORN;
      const k = Math.min(1, this.stateT / 4.2);
      dialogueSpeaker = "The Sky Restored";
      dialogueText = "The World-Eater Crown is shattered — sunlight floods back across the Broken World!";
      subtitle = "The Broken World is reborn in radiant daylight.";
      heroMode = "cheer";
      heroExpr = "happy";
      this.camPos.set(Math.sin(k * 0.9) * 5.2, 3.0 + k * 0.8, 13.8);
      this.camLook.set(0, 2.2, -1.5);
      bdw.update(totalTime, {
        boss: this.boss,
        bossRiseK: 1,
        pylonReady: false,
        tetherBeamAge: -1,
        finaleBeamK: Math.min(1, this.stateT / 1.4),
        pacified: true,
      });
      if (this.stateT >= 5.2) this.enterState("LEVEL4_COMPLETE");
    } else {
      // LEVEL4_COMPLETE
      const bdw = this.setActiveZone("sanctum") as SanctumWorldBuild;
      hudMode = "complete";
      activePreset = PRESET_REBORN;
      heroMode = "cheer";
      heroExpr = "happy";
      this.camPos.set(Math.sin(totalTime * 0.25) * 12, 5.2, Math.cos(totalTime * 0.25) * 12);
      this.camLook.set(0, 2.4, 0);
      bdw.update(totalTime, {
        boss: this.boss,
        bossRiseK: 1,
        pylonReady: false,
        tetherBeamAge: -1,
        finaleBeamK: 0.55,
        pacified: true,
      });
    }

    // Apply hero transform & stride via GameDoodleActor.update
    this.hero.update({
      pos: this.player.pos,
      yaw: this.player.yaw,
      visualRoll: this.player.visualRoll,
      gravDir: this.player.gravDir,
      camPos: camera.position,
      mode: heroMode,
      phase: this.player.walkPhase,
      expr: this.heroHitFlash > 0 ? "wince" : heroExpr,
      squash: this.player.squash,
      timeSec: totalTime,
      grounded: this.player.grounded,
      surfaceY: 0,
      hitFlash: this.heroHitFlash > 0 ? 1 : 0,
    });
    if (this.pulseShield.activeSec > 0) {
      this.pulseWaveGroup.visible = true;
      this.pulseWaveGroup.position.set(this.player.pos.x, this.player.pos.y + 1.0, this.player.pos.z);
      this.pulseRingA.rotation.y = totalTime * 5;
      this.pulseRingB.rotation.z = -totalTime * 6;
    } else {
      this.pulseWaveGroup.visible = false;
    }
    updateSlashArcMesh(
      this.heroSlash,
      this.player.pos.x,
      this.player.pos.y + 1.05,
      this.player.pos.z,
      this.player.yaw,
      this.attackVisualTimer,
      this.currentSwingStep === 3 ? 0.28 : 0.22,
      1.0,
      this.currentSwingStep,
      this.currentSwingColor,
    );
    this.vfx.syncChainOrbs(this.chainOrbs, totalTime);
    this.orbMeshPool.count = 0;

    // Apply camera with micro trauma shake
    const shake = this.shakeTrauma * this.shakeTrauma * 0.34;
    camera.position.set(
      this.camPos.x + (shake > 0.01 ? (Math.sin(totalTime * 47) * shake) : 0),
      this.camPos.y + (shake > 0.01 ? (Math.cos(totalTime * 53) * shake) : 0),
      this.camPos.z,
    );
    camera.lookAt(this.camLook);
    STYLE_UNIFORMS.uCharAccentIntensity.value = this.state === "ARCHITECT_BOSS" && this.boss.coreExposed > 0.3 ? 0.85 : 0.0;

    // Project popups into screen space
    const projectedPopups: CombatPopupDto[] = [];
    for (let i = 0; i < this.popups.length; i++) {
      const p = this.popups[i];
      this._projV.set(p.wx, p.wy + (p.age / p.life) * 0.9, p.wz).project(camera);
      if (this._projV.z > 1) continue;
      projectedPopups.push({
        id: p.id,
        xPct: Math.max(10, Math.min(90, (this._projV.x * 0.5 + 0.5) * 100)),
        yPct: Math.max(12, Math.min(82, (-this._projV.y * 0.5 + 0.5) * 100)),
        text: p.text,
        color: p.color,
        ageRatio: p.age / p.life,
        big: p.big,
      });
    }

    const readyOrbs = countReadyChainOrbs(this.chainOrbs, this.player.pos.x, this.player.pos.z, 8.5);
    const l4Hud: Level4HudData = {
      state: this.state,
      hudMode,
      checkpoint: this.save.checkpoint,
      playerHp: this.playerHp,
      playerMaxHp: this.playerMaxHp,
      gravDir: this.player.gravDir,
      beaconsActivated: this.shatteredGates.size,
      beaconsTotal: CHASE_GATES.length,
      chaseProgress: this.state === "RIFT_ISLES" ? getChaseProgress(this.player.pos.z) : undefined,
      chaseStormGap: this.state === "RIFT_ISLES" ? Math.max(0, this.stormZ - this.player.pos.z) : undefined,
      smashWave: this.smashWave,
      smashWavesTotal: ELEVATOR_TOTAL_WAVES,
      smashCrystalsLeft: this.chainOrbs.length,
      clonesActive: this.state === "SMASH_ARENA" ? this.drones.filter((d) => d.action !== "defeated").length : 0,
      bossName,
      bossHp: this.boss.hp,
      bossMaxHp: this.boss.maxHp,
      bossPhase: this.boss.phase,
      bossStaggered: this.boss.action === "staggered" || this.boss.action === "exposed",
      bossShielded: this.boss.shieldActive,
      gravityPulseCooldown: Math.min(1, this.pulseShield.cooldownSec / GRAVITY_PULSE_COOLDOWN),
      gravityPulseCooldownSec: this.pulseShield.cooldownSec,
      gravityPulseActive: this.pulseShield.activeSec > 0,
      gravityPulseActiveSec: this.pulseShield.activeSec,
      gravityPulseRecommended,
      dodgeCooldown: Math.min(1, this.dodgeCooldown / 0.85),
      attackCooldown: Math.min(1, this.attackCooldown / 0.42),
      dialogueSpeaker,
      dialogueText,
      alertPrompt: this.alertPrompt,
      bossRetries: this.bossRetries,
      canSkipCinematic: this.state === "ARCHITECT_INTRO" || this.state === "WORLD_REBORN",
      outOfHearts: this.outOfHearts,
      outReason: this.outReason,
      outLocationLabel: this.outLocationLabel,
      comboStreak: this.combo.streak,
      comboStep: this.combo.step,
      perfectDodgeActive: this.combo.counterWindowSec > 0,
      readyChainOrbs: readyOrbs,
      activeChainCount: this.combo.activeChainCount,
      popups: projectedPopups,
    };

    return {
      preset: activePreset,
      focusDist: 10.5,
      dofScale: this.state === "RIFT_ISLES" ? 0.55 : 0.72,
      hud: {
        activeLevel: 4,
        phase: this.state === "LEVEL4_COMPLETE" ? "complete" : this.state === "ARCHITECT_INTRO" || this.state === "WORLD_REBORN" ? "cutscene" : "playing",
        objective,
        hint,
        nearbyInteractable: nearbyInter,
        gravDir: this.player.gravDir,
        orbsCollected: this.state === "SMASH_ARENA" ? this.smashWave : this.shatteredGates.size,
        orbsTotal: this.state === "SMASH_ARENA" ? ELEVATOR_TOTAL_WAVES : CHASE_GATES.length,
        checkpointToast: this.toastText,
        cutsceneSubtitle: subtitle,
        cutsceneProgress:
          this.state === "ARCHITECT_INTRO"
            ? Math.min(1, this.stateT / 4.0)
            : this.state === "WORLD_REBORN"
              ? Math.min(1, this.stateT / 5.2)
              : 0,
        elapsedSec: this.elapsedSec,
        gravityFlips: this.gravityFlips,
        fps: measuredFps,
        level4: l4Hud,
      },
    };
  }

  public dispose(): void {
    this.zoneMgr.release((w) => {
      this.root.remove(w.root);
      w.dispose();
    });
    this.vfx.dispose();
    disposeObject3D(this.orbMeshPool);
    disposeObject3D(this.hero.group);
    disposeObject3D(this.pulseWaveGroup);
    disposeObject3D(this.heroSlash);
  }
}

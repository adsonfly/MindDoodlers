/**
 * Level 4 — The Shattered Rift Master Controller (`src/game/level4/Level04Controller.ts`).
 *
 * Uses MindDoodlers Performance Manager (`SceneLifecycleManager`) so only ONE sub-zone
 * (`isles`, `smash`, or `sanctum`) stays resident in VRAM at any time.
 *
 * Zones:
 *  1. RIFT_ISLES (CP1): Gravity-flip sky-islands with 3 Rift Beacons (1 inverted under Sky-Slab).
 *  2. SMASH_ARENA (CP2): 3-wave Candy-Crush Block-Smash sub-game with Two-Color Prisms + Mirror Clones.
 *  3. ARCHITECT_INTRO -> ARCHITECT_BOSS (CP3): 3-phase final boss with pillar-bonk charges, Gravity Anchors,
 *     solid Mirror Clones, jumpable Shockwave Ring, and Two-Color domino chain payoffs.
 *  4. WORLD_REBORN -> LEVEL4_COMPLETE: 6s golden sky beam finale + mastery summary.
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
  ARCHITECT_COLLISION_RADIUS,
  CLONE_COLLISION_RADIUS,
  RIFT_BEACONS,
  RIFT_GATE_POS,
  RIFT_GRAV_PADS,
  SANCTUM_ARENA_RADIUS,
  SMASH_ARENA_RADIUS,
  SMASH_TOTAL_WAVES,
  createArchitectBossState,
  getSmashWaveBlueprint,
  isRiftGateUnlocked,
  loadLevel4Save,
  saveLevel4Save,
  spawnMirrorClone,
  staggerArchitectBoss,
  stepArchitectBoss,
  stepMirrorClones,
  strikeArchitectBoss,
} from "./level4Logic";
import { buildSanctumWorld, type SanctumWorldBuild } from "./sanctumWorld";
import { buildSmashArenaWorld, type SmashArenaWorldBuild } from "./smashArenaWorld";
import type {
  ArchitectBossState,
  Level4HudData,
  Level4HudMode,
  Level4SaveData,
  Level4State,
  MirrorCloneState,
} from "./types";

export interface Level4StepResult {
  preset: StylePreset;
  hud: HudSnapshot;
  focusDist: number;
  dofScale: number;
}

type Level4ZoneKey = "isles" | "smash" | "sanctum";
type Level4ZoneWorld = IslesWorldBuild | SmashArenaWorldBuild | SanctumWorldBuild;

const PRESET_ISLES = blendStylePresets(STYLE_PRESETS.golden, STYLE_PRESETS.day, 0.35);
const PRESET_SMASH = blendStylePresets(STYLE_PRESETS.chamber, STYLE_PRESETS.golden, 0.25);
const PRESET_SANCTUM = blendStylePresets(STYLE_PRESETS.cataclysm, STYLE_PRESETS.chamber, 0.42);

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
  private dodgeDirZ = 1;
  private attackCooldown = 0;
  private attackVisualTimer = 0;
  private gravPadCooldown = 0;
  private pulseShield: PulseShieldState = createPulseShieldState();
  private hitstopTimer = 0;
  private shakeTrauma = 0;

  // Zone 1: Rift Sky-Isles state
  private readonly activatedBeacons = new Set<string>();

  // Zone 2: Smash Arena sub-game state
  private smashWave = 1;
  private smashGateOpen = false;
  private smashWaveTransitionTimer = 0;
  private readonly smashClones: MirrorCloneState[] = [];
  private activeBoltsInFlight = 0;

  // Zone 3: Architect Boss state
  private boss: ArchitectBossState = createArchitectBossState();
  private bossRetries = 0;
  private anchorCooldown = 0;
  private tetherBeamAge = -1;

  // AdMob 3-heart chance modal state
  private outOfHearts = false;
  private outReason: string | null = null;
  private outLocationLabel: string | null = null;

  // Camera & VFX helpers
  private camYaw = 0;
  private camPitch = 0.24;
  private readonly camPos = new THREE.Vector3(0, 3.6, 13.5);
  private readonly camLook = new THREE.Vector3(0, 1.5, 0);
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
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.pulseRingA = new THREE.Mesh(new THREE.TorusGeometry(1.44, 0.055, 8, 24), this.pulseRingMat);
    this.pulseRingA.rotation.x = Math.PI * 0.44;
    this.pulseRingB = new THREE.Mesh(new THREE.TorusGeometry(1.44, 0.055, 8, 24), this.pulseRingMat);
    this.pulseRingB.rotation.y = Math.PI * 0.44;
    this.pulseWaveGroup.add(shell, this.pulseRingA, this.pulseRingB);
    this.pulseWaveGroup.visible = false;
    markNoInk(this.pulseWaveGroup);
    this.root.add(this.pulseWaveGroup);

    this.heroSlash = createSlashArcMesh(0.95, 2.25, "#38bdf8");
    this.vfx = new CombatVfxPool(36, 7, 12, 12);
    this.root.add(this.heroSlash, this.vfx.group);

    this.player = {
      pos: new THREE.Vector3(0, 0, 7.6),
      vel: new THREE.Vector3(),
      yaw: Math.PI,
      gravDir: -1,
      visualRoll: 0,
      grounded: true,
      coyoteTimer: 0.14,
      jumpBufferTimer: 0,
      walkPhase: 0,
      speedRatio: 0,
      expr: "neutral",
      exprTimer: 0,
      squash: 0,
      checkpointId: "CP1",
    };

    const persisted = loadPlayerProgress();
    this.playerHp = persisted.level2Hearts > 0 ? persisted.level2Hearts : MAX_CHANCE_HEARTS;
  }

  private setActiveZone(key: Level4ZoneKey): Level4ZoneWorld {
    const prevKey = this.zoneMgr.currentKey;
    const world = this.zoneMgr.activate(
      key,
      () => {
        const built =
          key === "isles"
            ? buildIslesWorld()
            : key === "smash"
              ? buildSmashArenaWorld()
              : buildSanctumWorld();
        this.root.add(built.root);
        return built;
      },
      (oldWorld) => {
        this.root.remove(oldWorld.root);
        oldWorld.dispose();
      },
    );
    if (prevKey !== key) {
      this.onWorldBuilt?.();
    }
    return world;
  }

  public getPerfMetrics(): { activeZone: string; mountedObstacles: number } {
    return {
      activeZone: `level4_${this.zoneMgr.currentKey ?? "idle"}`,
      mountedObstacles: this.chainOrbs.length,
    };
  }

  public getState(): Level4State {
    return this.state;
  }

  public startFresh(): void {
    this.elapsedSec = 0;
    this.gravityFlips = 0;
    this.bossRetries = 0;
    this.activatedBeacons.clear();
    this.outOfHearts = false;
    this.outReason = null;
    this.outLocationLabel = null;
    this.playerHp = MAX_CHANCE_HEARTS;
    this.pulseShield = createPulseShieldState();
    this.enterState("RIFT_ISLES");
  }

  private loadSmashWave(wave: number): void {
    this.smashWave = wave;
    this.smashGateOpen = false;
    this.smashWaveTransitionTimer = 0;
    this.chainOrbs.length = 0;
    this.smashClones.length = 0;
    this.activeBoltsInFlight = 0;

    const bp = getSmashWaveBlueprint(wave);
    for (let i = 0; i < bp.crystals.length; i++) {
      const c = bp.crystals[i];
      spawnChainOrbCluster(
        this.chainOrbs,
        c.kind,
        c.x,
        c.z,
        1,
        c.damage,
        SMASH_ARENA_RADIUS - 0.8,
        0,
        i * 0.8,
        true,
      );
    }
    for (const cl of bp.clones) {
      this.smashClones.push(spawnMirrorClone(cl.x, cl.z, 2));
    }
    this.showToast(bp.prompt, 2.8);
  }

  private seedArchitectPrisms(includeClone = false): void {
    const spots: Array<{ kind: "shard" | "gear"; x: number; z: number; dmg: number }> = [
      { kind: "shard", x: -3.1, z: 0.4, dmg: 6 },
      { kind: "gear", x: -1.1, z: -0.9, dmg: 10 },
      { kind: "gear", x: 1.1, z: -0.9, dmg: 10 },
      { kind: "shard", x: 3.1, z: 0.4, dmg: 6 },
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
        SANCTUM_ARENA_RADIUS - 1.1,
        0,
        i * 1.1,
        true,
      );
    }
    if (includeClone && this.boss.clones.length < 2) {
      this.boss.clones.push(spawnMirrorClone(-4.8, -1.5, 2));
      if (this.boss.phase === 3 && this.boss.clones.length < 2) {
        this.boss.clones.push(spawnMirrorClone(4.8, -1.5, 2));
      }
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
    this.gravPadCooldown = 0;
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
      this.player.pos.set(0, 0, 7.6);
      this.player.yaw = Math.PI;
      this.camYaw = 0;
      this.camPitch = 0.16;
      this.camPos.set(0, 3.8, 14.8);
      this.camLook.set(0, 2.2, -5.0);
      this.saveCheckpoint("CP1");
      this.showToast("Level 4 · The Shattered Rift", 2.5);
    } else if (next === "SMASH_ARENA") {
      this.setActiveZone("smash");
      this.player.pos.set(0, 0, 7.0);
      this.player.yaw = Math.PI;
      this.camYaw = 0;
      this.camPitch = 0.34;
      this.camPos.set(0, 5.4, 13.0);
      this.camLook.set(0, 1.0, -2.0);
      this.loadSmashWave(1);
      this.saveCheckpoint("CP2");
    } else if (next === "ARCHITECT_INTRO") {
      this.setActiveZone("sanctum");
      this.boss = createArchitectBossState();
      this.player.pos.set(0, 0, 7.8);
      this.player.yaw = Math.PI;
      this.camPos.set(4.5, 3.6, 13.5);
      this.camLook.set(0, 3.0, -5.8);
      this.saveCheckpoint("CP3");
    } else if (next === "ARCHITECT_BOSS") {
      this.setActiveZone("sanctum");
      this.boss = createArchitectBossState();
      this.anchorCooldown = 0;
      this.tetherBeamAge = -1;
      this.player.pos.set(0, 0, 7.4);
      this.player.yaw = Math.PI;
      this.camYaw = 0;
      this.camPitch = 0.24;
      this.camPos.set(0, 4.4, 14.2);
      this.camLook.set(0, 2.5, -5.8);
      this.seedArchitectPrisms(false);
      this.saveCheckpoint("CP3");
      this.showToast("Final Boss · The Rift Architect", 2.6);
    } else if (next === "WORLD_REBORN") {
      this.setActiveZone("sanctum");
      this.boss.action = "defeated";
      this.boss.hp = 0;
      this.player.pos.set(0, 0, 7.4);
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
      this.outReason = next === "ARCHITECT_BOSS" ? "Struck by The Rift Architect" : "Fell into the Shattered Rift";
      this.outLocationLabel = next === "ARCHITECT_BOSS" ? "Citadel Sanctum" : next === "SMASH_ARENA" ? "Rift Block-Smash Arena" : "Rift Sky-Isles";
    }
  }

  public skipCinematic(): void {
    if (this.state === "ARCHITECT_INTRO") {
      this.enterState("ARCHITECT_BOSS");
    } else if (this.state === "WORLD_REBORN") {
      this.enterState("LEVEL4_COMPLETE");
    }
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
    this.invulnTimer = 2.2;
    resetPulseShieldAfterAd(this.pulseShield);
    if (this.state === "RIFT_ISLES") {
      this.player.gravDir = -1;
      this.player.pos.set(0, 0.2, 5.5);
      this.player.vel.set(0, 0, 0);
    } else if (this.state === "SMASH_ARENA") {
      this.player.pos.set(0, 0.2, 6.8);
      this.player.vel.set(0, 0, 0);
    } else if (this.state === "ARCHITECT_BOSS") {
      this.player.pos.set(0, 0.2, 8.2);
      this.player.vel.set(0, 0, 0);
    }
    sound.playVictory();
    this.showToast("+3 Hearts Restored! Keep Fighting!", 2.4);
  }

  public restartFromStartAfterDecliningAd(): void {
    restartSameLevelWithoutAd(4);
    this.startFresh();
  }

  private saveCheckpoint(cp: "CP1" | "CP2" | "CP3"): void {
    this.save.checkpoint = cp;
    saveLevel4Save(this.save);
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
    life = 0.8,
  ): void {
    if (this.popups.length >= 6) this.popups.shift();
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
      this._projV.set(p.wx, p.wy + (p.age / p.life) * 0.95, p.wz);
      this._projV.project(camera);
      if (this._projV.z > 1) continue;
      out.push({
        id: p.id,
        xPct: Math.max(10, Math.min(90, (this._projV.x * 0.5 + 0.5) * 100)),
        yPct: Math.max(16, Math.min(80, (-this._projV.y * 0.5 + 0.5) * 100)),
        text: p.text,
        color: p.color,
        ageRatio: Math.min(1, p.age / p.life),
        big: p.big,
      });
    }
    return out;
  }

  private triggerPrismChain(ox: number, oz: number, triggerRadius: number, linkRadius = 8.4): number {
    const res = triggerChainDetonation(this.chainOrbs, ox, oz, triggerRadius, linkRadius, 0.095);
    if (res.triggeredCount > 0) {
      this.combo.activeChainCount = Math.max(this.combo.activeChainCount, res.triggeredCount);
      this.combo.activeChainResetSec = 1.9;
      this.spawnPopup(
        ox,
        2.3,
        oz,
        res.triggeredCount >= 3 ? `MEGA CHAIN x${res.triggeredCount}!` : res.triggeredCount >= 2 ? `CHAIN x${res.triggeredCount}!` : "POP!",
        res.triggeredCount >= 3 ? "#fde047" : "#38bdf8",
        res.triggeredCount >= 2,
        0.95,
      );
      this.shakeTrauma = Math.min(1, this.shakeTrauma + Math.min(0.42, 0.14 + res.triggeredCount * 0.04));
    }
    return res.triggeredCount;
  }

  private shatterNearbyClones(clones: MirrorCloneState[], x: number, z: number, radius: number, damage: number): number {
    let shattered = 0;
    for (let i = clones.length - 1; i >= 0; i--) {
      const c = clones[i];
      if (c.action === "defeated") continue;
      if (Math.hypot(c.x - x, c.z - z) <= radius) {
        c.hp -= damage;
        c.hitFlash = 0.25;
        if (c.hp <= 0) {
          c.action = "defeated";
          shattered++;
          this.vfx.spawnHitBurst(c.x, 1.1, c.z, "#fde047", { count: 14, speed: 6.5, ringScale: 4.5 });
          this.spawnPopup(c.x, 2.3, c.z, "SHATTERED!", "#fde047", true, 0.85);
          sound.playClash();
        } else {
          c.action = "staggered";
          c.timer = 1.3;
          this.vfx.spawnHitBurst(c.x, 1.1, c.z, "#c084fc", { count: 8, speed: 4.8, ringScale: 2.8 });
        }
      }
    }
    return shattered;
  }

  private celebrateArchitectDefeat(): void {
    this.boss.action = "defeated";
    this.boss.hp = 0;
    this.boss.clones.length = 0;
    this.vfx.spawnHitBurst(this.boss.x, 2.8, this.boss.z, "#fde047", { count: 28, speed: 8.8, ringScale: 9.2 });
    this.vfx.spawnHitBurst(this.boss.x - 2.4, 2.2, this.boss.z + 1.0, "#38bdf8", { count: 16, speed: 7.0, ringScale: 6.6 });
    this.vfx.spawnHitBurst(this.boss.x + 2.4, 2.2, this.boss.z + 1.0, "#c084fc", { count: 16, speed: 7.0, ringScale: 6.6 });
    this.enterState("WORLD_REBORN");
  }

  private applyPlayerDamage(reason: string, locationLabel: string): void {
    if (this.invulnTimer > 0 || this.pulseShield.activeSec > 0 || this.outOfHearts) return;
    sound.playHurt();
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.55);
    this.hitstopTimer = 0.05;
    this.invulnTimer = 1.25;
    this.heroHitFlash = 0.24;
    resetComboStreak(this.combo);
    this.spawnPopup(this.player.pos.x, this.player.pos.y + 1.9, this.player.pos.z, "-1 ♥", "#f43f5e", true, 0.85);
    this.vfx.spawnHitBurst(this.player.pos.x, this.player.pos.y + 1.05, this.player.pos.z, "#f43f5e", {
      count: 10,
      speed: 5.2,
      ringScale: 3.2,
    });
    const res = consumeChanceHeart(this.playerHp);
    this.playerHp = res.heartsRemaining;
    if (res.outOfHearts) {
      this.outOfHearts = true;
      this.outReason = reason;
      this.outLocationLabel = locationLabel;
    } else {
      this.showToast(`${reason} (${this.playerHp}/${this.playerMaxHp} ♥)`, 1.6);
    }
  }

  private stepFreePlayer(dt: number, input: InputState, colliders: BoxCollider[], arenaRadiusLimit?: number): void {
    this.camYaw += input.camDeltaYaw;
    this.camPitch = Math.max(0.08, Math.min(0.84, this.camPitch + input.camDeltaPitch));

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
      const bossPerf = this.state === "ARCHITECT_BOSS" && isPerfectDodgeWindow(this.boss.action, dBoss, 9.5);
      const clonePerf =
        (this.state === "SMASH_ARENA" ? this.smashClones : this.boss.clones).some(
          (c) => c.action !== "defeated" && isPerfectDodgeWindow(c.action, Math.hypot(this.player.pos.x - c.x, this.player.pos.z - c.z), 5.6),
        );
      if (bossPerf || clonePerf) {
        this.combo.counterWindowSec = 2.2;
        this.combo.timeSnapSec = 0.24;
        sound.playPerfectDodge();
        this.vfx.spawnAfterimage(this.player.pos.x, this.player.pos.y, this.player.pos.z, "#fde047", 1.15);
        this.spawnPopup(this.player.pos.x, this.player.pos.y + 2.1, this.player.pos.z, "TIME SNAP!", "#fde047", true, 0.9);
      } else {
        sound.playJump();
        if (this.state === "SMASH_ARENA" || this.state === "ARCHITECT_BOSS") {
          this.vfx.spawnAfterimage(this.player.pos.x, this.player.pos.y, this.player.pos.z, "#38bdf8", 0.95);
        }
      }
    }

    if (this.dodgeTimer > 0) {
      this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
      this.player.pos.x += this.dodgeDirX * 12.6 * dt;
      this.player.pos.z += this.dodgeDirZ * 12.6 * dt;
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

  private flipPlayerGravity(reason?: string): void {
    this.player.gravDir = this.player.gravDir === -1 ? 1 : -1;
    this.player.grounded = false;
    this.player.vel.y = this.player.gravDir * 2.2;
    this.gravPadCooldown = 1.0;
    this.gravityFlips++;
    sound.playGravityFlip(this.player.gravDir === 1);
    this.vfx.spawnHitBurst(this.player.pos.x, this.player.pos.y + 0.8, this.player.pos.z, "#7dd3fc", {
      count: 10,
      speed: 4.8,
      ringScale: 3.4,
    });
    if (reason) this.showToast(reason, 1.5);
  }

  private handleMeleeAgainstClones(clones: MirrorCloneState[], swing: { swingStep: 1 | 2 | 3; isFinisher: boolean; isCounter: boolean; dmgMult: number }): boolean {
    let hitAny = false;
    for (let i = clones.length - 1; i >= 0; i--) {
      const c = clones[i];
      if (c.action === "defeated") continue;
      const d = Math.hypot(this.player.pos.x - c.x, this.player.pos.z - c.z);
      if (d > 4.2) continue;
      hitAny = true;
      const clashed = checkBladeClash(c.action, d);
      if (clashed) {
        sound.playClash();
        c.action = "staggered";
        c.timer = 1.8;
        c.hitFlash = 0.28;
        this.spawnPopup(c.x, 2.2, c.z, "CLASH!", "#fde047", true, 0.85);
        this.vfx.spawnHitBurst(c.x, 1.1, c.z, "#fde047", { count: 14, speed: 6.5, ringScale: 4.2 });
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.3);
      }
      const dmg = clashed || swing.isFinisher || swing.isCounter ? 2 : 1;
      c.hp -= dmg;
      c.hitFlash = 0.2;
      registerComboHit(this.combo);
      if (c.hp <= 0) {
        c.action = "defeated";
        this.vfx.spawnHitBurst(c.x, 1.1, c.z, "#c084fc", { count: 14, speed: 6.2, ringScale: 4.2 });
        this.spawnPopup(c.x, 2.2, c.z, "SHATTERED!", "#fde047", true, 0.85);
        spawnChainOrbCluster(this.chainOrbs, "shard", c.x, c.z, 2, 5, this.state === "SMASH_ARENA" ? SMASH_ARENA_RADIUS - 0.8 : SANCTUM_ARENA_RADIUS - 1.0, 0, this.stateT * 2.1);
      } else {
        this.vfx.spawnHitBurst(c.x, 1.1, c.z, "#38bdf8", { count: 8, speed: 4.5, ringScale: 2.6 });
        this.spawnPopup(c.x, 2.1, c.z, `-${dmg}`, "#f8fafc", false, 0.65);
      }
    }
    return hitAny;
  }

  private updateThirdPersonCam(dt: number, colliders: BoxCollider[], dist = 7.4, height = 2.4, lookYOffset = 1.6, maxRadius?: number): void {
    const k = 1 - Math.exp(-8.5 * dt);
    const lookX = this.player.pos.x;
    const lookY = this.player.pos.y + (this.player.gravDir === 1 ? -lookYOffset * 0.45 : lookYOffset);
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
    this._desiredCamPos.set(this.player.pos.x + nx * 6.4, Math.max(3.8, this.player.pos.y + 4.1), this.player.pos.z + nz * 6.4);
    this._desiredCamLook.set(
      this.player.pos.x * 0.35 + focus.x * 0.65,
      this.player.pos.y * 0.25 + focus.y * 0.75,
      this.player.pos.z * 0.35 + focus.z * 0.65,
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
    if (this.gravPadCooldown > 0 && !paused) this.gravPadCooldown = Math.max(0, this.gravPadCooldown - rawDt);

    if (!paused) {
      this.heroHitFlash = Math.max(0, this.heroHitFlash - rawDt);
      tickComboState(this.combo, rawDt);
      for (let i = this.popups.length - 1; i >= 0; i--) {
        this.popups[i].age += rawDt;
        if (this.popups[i].age >= this.popups[i].life) this.popups.splice(i, 1);
      }
      const targetX = this.state === "ARCHITECT_BOSS" ? this.boss.x : 0;
      const targetY = this.state === "ARCHITECT_BOSS" ? 2.2 : 1.4;
      const targetZ = this.state === "ARCHITECT_BOSS" ? this.boss.z : -2.4;
      const boltImpacts = this.vfx.update(rawDt, targetX, targetY, targetZ);
      for (let i = 0; i < boltImpacts.length; i++) {
        const imp = boltImpacts[i];
        this.activeBoltsInFlight = Math.max(0, this.activeBoltsInFlight - 1);
        if (this.state === "ARCHITECT_BOSS" && this.boss.action !== "defeated") {
          const bonus = this.boss.action === "staggered" ? imp.damage + 4 : imp.damage;
          this.boss.hp = Math.max(0, this.boss.hp - bonus);
          this.boss.hitFlashTimer = 0.18;
          registerComboHit(this.combo);
          this.vfx.spawnHitBurst(this.boss.x, 2.2, this.boss.z, imp.chainIndex >= 2 ? "#fde047" : "#38bdf8", {
            count: 10,
            speed: 5.8,
            ringScale: 3.4,
          });
          this.spawnPopup(
            this.boss.x + (Math.random() - 0.5) * 1.4,
            3.2 + (imp.chainIndex % 2) * 0.55,
            this.boss.z + 0.8,
            `-${bonus}`,
            imp.chainIndex >= 2 ? "#fde047" : "#38bdf8",
            imp.chainIndex >= 2,
            0.72,
          );
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.14);
          if (this.boss.hp <= 0) this.celebrateArchitectDefeat();
        }
      }
    }

    let simDt = rawDt;
    if (paused || this.outOfHearts) {
      simDt = 0;
    } else if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
      simDt = 0;
    } else {
      const slowK = this.combo.timeSnapSec > 0 && (this.state === "SMASH_ARENA" || this.state === "ARCHITECT_BOSS") ? 0.36 : 1.0;
      simDt = rawDt * slowK;
      this.stateT += simDt;
      if (this.state !== "LEVEL4_COMPLETE") this.elapsedSec += rawDt;

      // Step Candy-Crush domino chain orbs in both Smash Arena & Architect Boss!
      if (simDt > 0 && (this.state === "SMASH_ARENA" || this.state === "ARCHITECT_BOSS")) {
        const radius = this.state === "SMASH_ARENA" ? SMASH_ARENA_RADIUS - 0.8 : SANCTUM_ARENA_RADIUS - 1.0;
        const popped = stepChainOrbs(this.chainOrbs, simDt, radius, 0);
        for (let i = 0; i < popped.length; i++) {
          const p = popped[i];
          sound.playChainPop(p.chainIndex);
          const isGold = p.kind === "gear";
          this.vfx.spawnHitBurst(p.x, p.y, p.z, isGold ? "#fde047" : "#38bdf8", {
            count: isGold ? 14 : 9,
            speed: isGold ? 6.6 : 5.2,
            ringScale: isGold ? 4.4 : 2.6,
          });
          registerComboHit(this.combo);
          this.combo.activeChainCount = Math.max(this.combo.activeChainCount, p.chainIndex + 1);
          this.combo.activeChainResetSec = 1.75;

          if (this.state === "SMASH_ARENA") {
            if (isGold) {
              this.shatterNearbyClones(this.smashClones, p.x, p.z, 7.2, 2);
            } else {
              this.shatterNearbyClones(this.smashClones, p.x, p.z, 3.8, 1);
            }
          } else if (this.state === "ARCHITECT_BOSS") {
            this.vfx.spawnHomingBolt(p.x, p.y, p.z, isGold ? "#fde047" : "#38bdf8", p.damage, p.chainIndex);
            this.activeBoltsInFlight++;
            if (isGold) {
              // Gold Nova Prism cracks Architect's shield & shatters nearby Mirror Clones!
              if (this.boss.shieldActive) {
                this.boss.shieldActive = false;
                this.spawnPopup(this.boss.x, 3.8, this.boss.z, "SHIELD BREAK!", "#fde047", true, 0.95);
              }
              this.shatterNearbyClones(this.boss.clones, p.x, p.z, 8.2, 2);
            }
          }
        }
      }
    }

    if (this.invulnTimer > 0 && simDt > 0) this.invulnTimer = Math.max(0, this.invulnTimer - simDt);
    if (this.anchorCooldown > 0 && simDt > 0) this.anchorCooldown = Math.max(0, this.anchorCooldown - simDt);
    if (this.tetherBeamAge >= 0 && simDt > 0) {
      this.tetherBeamAge += simDt;
      if (this.tetherBeamAge > 1.4) this.tetherBeamAge = -1;
    }

    // Handle Gravity Pulse / Detonate action (Q)
    if (simDt > 0) {
      stepPulseShield(this.pulseShield, simDt);
      if (input.gravityPulsePressed) {
        if (this.state === "RIFT_ISLES") {
          this.flipPlayerGravity(this.player.gravDir === -1 ? "Gravity Flipped Up!" : "Gravity Restored!");
        } else if (this.state === "SMASH_ARENA") {
          // Always allow responsive Candy-Crush chain detonation in Smash Arena!
          const popped = this.triggerPrismChain(this.player.pos.x, this.player.pos.z, 14.0, 9.0);
          sound.playGravityPulse();
          this.vfx.spawnHitBurst(this.player.pos.x, this.player.pos.y + 1.0, this.player.pos.z, "#38bdf8", {
            count: 14,
            speed: 6.4,
            ringScale: 5.2,
          });
          if (popped === 0) {
            activatePulseShield(this.pulseShield);
            this.showToast("Gravity Shield Active!", 1.2);
          }
        } else if (this.state === "ARCHITECT_BOSS") {
          const popped = this.triggerPrismChain(this.player.pos.x, this.player.pos.z, 15.0, 9.2);
          if (activatePulseShield(this.pulseShield)) {
            sound.playGravityPulse();
            this.vfx.spawnHitBurst(this.player.pos.x, this.player.pos.y + 1.0, this.player.pos.z, "#38bdf8", {
              count: 14,
              speed: 6.4,
              ringScale: 5.0,
            });
            const dBoss = Math.hypot(this.player.pos.x - this.boss.x, this.player.pos.z - this.boss.z);
            if (dBoss < 10.5 && this.boss.action !== "staggered" && this.boss.action !== "defeated") {
              staggerArchitectBoss(this.boss, 3.6);
              this.tetherBeamAge = 0;
              this.spawnPopup(this.boss.x, 3.8, this.boss.z, "OVERLOAD!", "#38bdf8", true, 0.95);
            }
          } else if (popped > 0) {
            sound.playGravityPulse();
          }
        }
      }
    }

    let hudMode: Level4HudMode = "explore";
    let activePreset: StylePreset = PRESET_ISLES;
    let objective = "Ignite All 3 Rift Beacons";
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
      // ZONE 1 — RIFT SKY-ISLES (Gravity-Flip Exploration + 3 Rift Beacons)
      // =========================================================================
      const iw = this.setActiveZone("isles") as IslesWorldBuild;
      hudMode = "explore";
      activePreset = PRESET_ISLES;
      const gateUnlocked = isRiftGateUnlocked(this.activatedBeacons);
      objective = gateUnlocked
        ? "Enter the Citadel Rift Gate"
        : `Ignite Rift Beacons (${this.activatedBeacons.size}/${RIFT_BEACONS.length})`;
      hint = gateUnlocked
        ? "Sprint north across the sky bridge into the golden Rift Gate!"
        : "Use glowing Gravity Flip Pads (or Q) to reach the upside-down Sky-Slab Beacon";

      if (simDt > 0) {
        this.stepFreePlayer(simDt, input, iw.colliders);
        // Smooth gravity roll visual interpolation
        const targetRoll = this.player.gravDir === 1 ? Math.PI : 0;
        this.player.visualRoll += (targetRoll - this.player.visualRoll) * Math.min(1, simDt * 9);

        // Gravity flip pads
        if (this.gravPadCooldown <= 0) {
          for (const pad of RIFT_GRAV_PADS) {
            const d = Math.hypot(this.player.pos.x - pad.x, this.player.pos.z - pad.z);
            if (d < pad.radius + 0.9) {
              nearbyInter = { id: pad.id, label: pad.label, kind: "level4_action" };
              if (d < pad.radius * 0.72 || input.interactPressed) {
                this.flipPlayerGravity(pad.label);
                break;
              }
            }
          }
        }

        // Fall safety net (top or bottom!)
        if (this.player.pos.y < -7.5 || this.player.pos.y > 12.5) {
          this.applyPlayerDamage("Drifted off the Rift Sky-Isles!", "Rift Sky-Isles");
          this.player.gravDir = -1;
          this.player.pos.set(0, 0.2, 5.5);
          this.player.vel.set(0, 0, 0);
        }

        // 3 Rift Beacons
        for (const b of RIFT_BEACONS) {
          if (this.activatedBeacons.has(b.id)) continue;
          const d = Math.hypot(this.player.pos.x - b.x, this.player.pos.z - b.z);
          const dy = Math.abs(this.player.pos.y - b.y);
          if (d < b.radius + 1.2 && dy < 3.6) {
            nearbyInter = { id: b.id, label: b.label, kind: "level4_action" };
            if ((d < b.radius && dy < 2.6) || input.interactPressed) {
              this.activatedBeacons.add(b.id);
              sound.playOrb();
              this.vfx.spawnHitBurst(b.x, b.y, b.z, "#fde047", { count: 14, speed: 6.0, ringScale: 4.0 });
              this.spawnPopup(b.x, b.y + 1.2, b.z, "BEACON LIT!", "#fde047", true, 0.95);
              if (isRiftGateUnlocked(this.activatedBeacons)) {
                sound.playVictory();
                this.showToast("All 3 Beacons Lit! Citadel Gate Unlocked!", 2.8);
              } else {
                this.showToast(`Rift Beacon Lit (${this.activatedBeacons.size}/${RIFT_BEACONS.length})!`, 2.0);
              }
            }
          }
        }

        // Gate transition to SMASH_ARENA
        if (gateUnlocked) {
          const dGate = Math.hypot(this.player.pos.x - RIFT_GATE_POS.x, this.player.pos.z - RIFT_GATE_POS.z);
          if (dGate < RIFT_GATE_POS.radius + 1.4) {
            nearbyInter = { id: "enter_smash", label: "Enter Rift Block-Smash Arena", kind: "level4_action" };
            if (dGate < RIFT_GATE_POS.radius * 0.8 || input.interactPressed) {
              sound.playGravityFlip(true);
              this.enterState("SMASH_ARENA");
            }
          }
        }
      }

      heroMode = !this.player.grounded ? "shock" : this.player.speedRatio > 0.12 ? "walk" : "stand";
      this.updateThirdPersonCam(rawDt, iw.colliders, 7.6, 2.2, 1.8);
      iw.update(totalTime, { activatedBeacons: this.activatedBeacons, gateUnlocked });
    } else if (this.state === "SMASH_ARENA") {
      // =========================================================================
      // ZONE 2 — RIFT BLOCK-SMASH ARENA (Candy-Crush Sub-Game)
      // =========================================================================
      const sw = this.setActiveZone("smash") as SmashArenaWorldBuild;
      hudMode = "smash";
      activePreset = PRESET_SMASH;
      const aliveClones = this.smashClones.filter((c) => c.action !== "defeated").length;
      objective = this.smashGateOpen
        ? "Arena Cleared! Enter the North Sanctum Gate"
        : `Wave ${this.smashWave}/${SMASH_TOTAL_WAVES} · Smash ${this.chainOrbs.length} Prisms & ${aliveClones} Clones`;
      hint = this.smashGateOpen
        ? "Sprint straight north through the golden Sanctum Gate!"
        : "Strike or press Q (Pulse) on ONE crystal to trigger a massive domino chain!";
      gravityPulseRecommended = this.chainOrbs.length > 0;

      if (simDt > 0) {
        this.stepFreePlayer(simDt, input, sw.colliders, SMASH_ARENA_RADIUS - 0.7);
        const cEv = stepMirrorClones(
          this.smashClones,
          this.player.pos.x,
          this.player.pos.z,
          this.invulnTimer > 0 || this.pulseShield.activeSec > 0,
          simDt,
          SMASH_ARENA_RADIUS - 0.6,
          sw.colliders,
        );
        this.alertPrompt = cEv.telegraphLabel;
        if (cEv.playerHit) {
          this.applyPlayerDamage("Struck by a Mirror Clone!", `Rift Smash Arena · Wave ${this.smashWave}`);
        }
        for (const c of this.smashClones) {
          if (c.action === "defeated") continue;
          separateSolidActors(this.player.pos, HERO_COLLISION_RADIUS, c, CLONE_COLLISION_RADIUS, 0.55, 0.45);
        }

        // Attack swings trigger BOTH crystal domino chains & clone slashes
        if (input.attackPressed && this.attackCooldown <= 0) {
          const swing = advanceComboStep(this.combo);
          this.currentSwingStep = swing.swingStep;
          this.currentSwingColor = swing.swingStep === 3 ? "#fde047" : swing.swingStep === 2 ? "#fbbf24" : "#38bdf8";
          this.attackCooldown = swing.swingStep === 3 ? 0.42 : 0.3;
          this.attackVisualTimer = swing.swingStep === 3 ? 0.28 : 0.22;
          sound.playComboSlash(swing.swingStep);
          this.handleMeleeAgainstClones(this.smashClones, swing);
          const triggered = this.triggerPrismChain(this.player.pos.x, this.player.pos.z, 5.4, 8.6);
          if (triggered > 0) {
            this.hitstopTimer = 0.04;
          }
        }

        // Wave progression when every crystal & clone is cleared
        const remainingClones = this.smashClones.filter((c) => c.action !== "defeated").length;
        if (!this.smashGateOpen && this.chainOrbs.length === 0 && remainingClones === 0 && this.activeBoltsInFlight === 0) {
          this.smashWaveTransitionTimer += simDt;
          if (this.smashWaveTransitionTimer >= 0.65) {
            if (this.smashWave < SMASH_TOTAL_WAVES) {
              sound.playVictory();
              this.loadSmashWave(this.smashWave + 1);
            } else {
              this.smashGateOpen = true;
              sound.playVictory();
              this.vfx.spawnHitBurst(0, 2.2, -SMASH_ARENA_RADIUS + 1.2, "#fde047", {
                count: 20,
                speed: 7.4,
                ringScale: 6.8,
              });
              this.showToast("MEGA CLEAR! North Sanctum Gate Unlocked!", 3.0);
            }
          }
        }

        if (this.smashGateOpen) {
          const dGate = Math.hypot(this.player.pos.x, this.player.pos.z - (-SMASH_ARENA_RADIUS + 1.0));
          if (dGate < 4.2) {
            nearbyInter = { id: "enter_sanctum", label: "Enter Citadel Sanctum", kind: "level4_action" };
            if (dGate < 2.8 || input.interactPressed) {
              sound.playGravityFlip(true);
              this.enterState("ARCHITECT_INTRO");
            }
          }
        }
      }

      heroMode = this.attackVisualTimer > 0 ? "point" : this.dodgeTimer > 0 ? "shock" : this.player.speedRatio > 0.1 ? "walk" : "stand";
      this.updateThirdPersonCam(rawDt, sw.colliders, 9.2, 3.2, 1.4, SMASH_ARENA_RADIUS + 3.0);
      sw.update(totalTime, { clones: this.smashClones, gateOpen: this.smashGateOpen, wave: this.smashWave });
    } else if (this.state === "ARCHITECT_INTRO") {
      // =========================================================================
      // ZONE 3A — 4.4s CINEMATIC INTRO: THE RIFT ARCHITECT RISES
      // =========================================================================
      const bdw = this.setActiveZone("sanctum") as SanctumWorldBuild;
      hudMode = "cinematic";
      activePreset = PRESET_SANCTUM;
      const riseK = Math.min(1, Math.max(0, (this.stateT - 0.5) / 2.8));
      const smoothRise = riseK * riseK * (3 - 2 * riseK);
      dialogueSpeaker = "The Rift Architect";
      dialogueText = "You shattered my dome... Now face the architect of the Broken World!";
      subtitle = "The Rift Architect rises! Use Pillars, Anchors & Two-Color Prism chains!";
      heroMode = "point";
      heroExpr = "gasp";
      this.camPos.set(4.5 * (1 - Math.min(1, this.stateT / 4.2)), 3.2 + smoothRise * 2.2, 13.6);
      this.camLook.set(0, 2.2 + smoothRise * 1.4, -5.8);
      bdw.update(totalTime, {
        boss: this.boss,
        bossRiseK: smoothRise,
        anchorReady: true,
        tetherBeamAge: -1,
        finaleBeamK: 0,
        pacified: false,
      });
      if (this.stateT >= 4.4) this.enterState("ARCHITECT_BOSS");
    } else if (this.state === "ARCHITECT_BOSS") {
      // =========================================================================
      // ZONE 3B — 3-PHASE FINAL BOSS: THE RIFT ARCHITECT
      // =========================================================================
      const bdw = this.setActiveZone("sanctum") as SanctumWorldBuild;
      hudMode = "combat";
      activePreset = PRESET_SANCTUM;
      bossName = "The Rift Architect";
      objective = this.boss.shieldActive
        ? "Pop a Gold Nova Prism or Gravity Anchor to Shatter His Shield!"
        : this.boss.action === "staggered"
          ? "SHIELD SHATTERED — Strike the Exposed Core!"
          : `Phase ${this.boss.phase}/3 · Defeat The Rift Architect`;

      if (simDt > 0) {
        this.stepFreePlayer(simDt, input, bdw.colliders, SANCTUM_ARENA_RADIUS - 0.7);
        separateSolidActors(this.player.pos, HERO_COLLISION_RADIUS, this.boss, ARCHITECT_COLLISION_RADIUS, 1.0, 0.0);
        for (const c of this.boss.clones) {
          if (c.action === "defeated") continue;
          separateSolidActors(this.player.pos, HERO_COLLISION_RADIUS, c, CLONE_COLLISION_RADIUS, 0.55, 0.45);
        }
        resolveCircleVsAABBs(this.player.pos, this.player.pos.y, PHYS.height, HERO_COLLISION_RADIUS, bdw.colliders);
        clampToCircle(this.player.pos, SANCTUM_ARENA_RADIUS - 0.7);

        const bEv = stepArchitectBoss(
          this.boss,
          simDt,
          this.player.pos.x,
          this.player.pos.y,
          this.player.pos.z,
          this.invulnTimer > 0 || this.pulseShield.activeSec > 0,
          SANCTUM_ARENA_RADIUS - 1.1,
          bdw.colliders,
        );
        this.alertPrompt = bEv.alertPrompt;
        if (bEv.phaseChangedTo) {
          sound.playGravityFlip(false);
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.52);
          this.showToast(`The Rift Architect enters Phase ${bEv.phaseChangedTo}!`, 2.4);
        }
        if (bEv.pillarBonk) {
          sound.playClash();
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.45);
          this.seedArchitectPrisms(false);
          this.spawnPopup(this.boss.x, 4.0, this.boss.z, "BONK! STAGGERED!", "#fde047", true, 1.0);
        }
        if (bEv.summonWave) {
          this.seedArchitectPrisms(true);
          this.showToast("Two-Color Prisms & Mirror Clones summoned!", 2.0);
        }
        if (bEv.playerDamaged && bEv.damageReason) {
          this.applyPlayerDamage(bEv.damageReason, `The Rift Architect · Phase ${this.boss.phase}`);
        }

        // Gravity Anchor overload pedestals
        if (this.anchorCooldown <= 0 && this.boss.action !== "staggered" && this.boss.action !== "defeated") {
          for (let i = 0; i < bdw.anchorPositions.length; i++) {
            const ap = bdw.anchorPositions[i];
            const dAnchor = Math.hypot(this.player.pos.x - ap.x, this.player.pos.z - ap.z);
            if (dAnchor < 3.0) {
              nearbyInter = { id: `l4_anchor_${i}`, label: "Fire Gravity Anchor", kind: "level4_action" };
              if (input.interactPressed || dAnchor < 1.8) {
                this.anchorCooldown = 10.0;
                this.tetherBeamAge = 0;
                staggerArchitectBoss(this.boss, 4.2);
                sound.playGravityFlip(true);
                this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.48);
                this.seedArchitectPrisms(false);
                this.triggerPrismChain(this.boss.x, this.boss.z, 12.0, 9.0);
                this.spawnPopup(this.boss.x, 4.2, this.boss.z, "ANCHOR OVERLOAD!", "#38bdf8", true, 0.95);
              }
            }
          }
        }

        // Melee 3-hit combo + Prism chain triggers + Clone Blade Clashes
        if (input.attackPressed && this.attackCooldown <= 0) {
          const swing = advanceComboStep(this.combo);
          this.currentSwingStep = swing.swingStep;
          this.currentSwingColor = swing.isCounter ? "#fef08a" : swing.swingStep === 3 ? "#fde047" : swing.swingStep === 2 ? "#c084fc" : "#38bdf8";
          this.attackCooldown = swing.swingStep === 3 ? 0.44 : 0.32;
          this.attackVisualTimer = swing.swingStep === 3 ? 0.28 : 0.22;
          sound.playComboSlash(swing.swingStep);

          this.handleMeleeAgainstClones(this.boss.clones, swing);
          this.triggerPrismChain(this.player.pos.x, this.player.pos.z, swing.isFinisher ? 8.2 : 5.2, 8.8);

          const hit = strikeArchitectBoss(this.boss, this.player.pos.x, this.player.pos.z, 14);
          if (hit.dealt > 0) {
            const extra = Math.round(hit.dealt * (swing.dmgMult - 1));
            const total = hit.dealt + extra;
            if (extra > 0) this.boss.hp = Math.max(0, this.boss.hp - extra);
            registerComboHit(this.combo);
            this.hitstopTimer = hit.weakPoint || swing.isFinisher ? 0.068 : 0.032;
            this.shakeTrauma = Math.min(1, this.shakeTrauma + (hit.weakPoint ? 0.4 : 0.16));
            this.vfx.spawnHitBurst(this.boss.x, 2.1, this.boss.z, hit.weakPoint ? "#fde047" : "#38bdf8", {
              count: hit.weakPoint ? 15 : 8,
              speed: 6.2,
              ringScale: hit.weakPoint ? 4.8 : 2.8,
            });
            this.spawnPopup(
              this.boss.x,
              3.4,
              this.boss.z,
              swing.isCounter ? `COUNTER -${total}` : hit.weakPoint ? `CRIT -${total}` : `-${total}`,
              hit.weakPoint || swing.isCounter ? "#fde047" : "#f8fafc",
              hit.weakPoint || swing.isCounter,
            );
            if (this.boss.hp <= 0) this.celebrateArchitectDefeat();
          }
        }

        gravityPulseRecommended =
          this.chainOrbs.length >= 2 ||
          (this.pulseShield.cooldownSec <= 0 && (this.boss.shieldActive || this.boss.action === "windup_ring"));
      }

      heroMode = this.attackVisualTimer > 0 ? "point" : this.dodgeTimer > 0 ? "shock" : this.player.speedRatio > 0.1 ? "walk" : "stand";
      this._bossFocus.set(this.boss.x, 2.5, this.boss.z);
      this.updateCombatCam(rawDt, this._bossFocus);
      bdw.update(totalTime, {
        boss: this.boss,
        bossRiseK: 1,
        anchorReady: this.anchorCooldown <= 0,
        tetherBeamAge: this.tetherBeamAge,
        finaleBeamK: 0,
        pacified: false,
      });
    } else if (this.state === "WORLD_REBORN") {
      const bdw = this.setActiveZone("sanctum") as SanctumWorldBuild;
      hudMode = "cinematic";
      const k = Math.min(1, Math.max(0, (this.stateT - 0.8) / 4.2));
      activePreset = blendStylePresets(PRESET_SANCTUM, STYLE_PRESETS.day, k);
      dialogueSpeaker = "MindDoodlers";
      dialogueText = "The Rift closes in a pillar of golden light. The entire sky is whole again!";
      subtitle = "The Shattered Rift is mended — you conquered all 4 levels!";
      heroMode = this.stateT < 2.2 ? "point" : "stand";
      heroExpr = "smile";
      this.camPos.set(Math.sin(this.stateT * 0.5) * 10.5, 4.2 + k * 5.8, 13.8 - k * 2.0);
      this.camLook.set(0, 2.4 + k * 6.5, 0);
      bdw.update(totalTime, {
        boss: this.boss,
        bossRiseK: 1,
        anchorReady: true,
        tetherBeamAge: -1,
        finaleBeamK: k,
        pacified: true,
      });
      if (this.stateT >= 6.0) this.enterState("LEVEL4_COMPLETE");
    } else if (this.state === "LEVEL4_COMPLETE") {
      const bdw = this.setActiveZone("sanctum") as SanctumWorldBuild;
      hudMode = "complete";
      activePreset = STYLE_PRESETS.day;
      this.camPos.set(11.0 + Math.sin(totalTime * 0.22) * 3.0, 7.6, 8.8 + Math.cos(totalTime * 0.22) * 3.0);
      this.camLook.set(0, 3.8, 0);
      bdw.update(totalTime, {
        boss: this.boss,
        bossRiseK: 1,
        anchorReady: true,
        tetherBeamAge: -1,
        finaleBeamK: 1,
        pacified: true,
      });
    }

    // Apply camera + subtle impact shake
    const shakeAmp = this.shakeTrauma * this.shakeTrauma * 0.34;
    camera.position.set(
      this.camPos.x + Math.sin(totalTime * 52) * shakeAmp,
      this.camPos.y + Math.cos(totalTime * 59) * shakeAmp,
      this.camPos.z,
    );
    camera.lookAt(this.camLook);

    // Practical shader light accent
    if (this.state === "ARCHITECT_BOSS" && this.boss.coreExposed > 0.3) {
      STYLE_UNIFORMS.uCharAccentPos.value.set(this.boss.x, 2.5, this.boss.z + 1.1);
      STYLE_UNIFORMS.uCharAccentCol.value.set(this.boss.action === "staggered" ? "#fde047" : "#38bdf8");
      STYLE_UNIFORMS.uCharAccentIntensity.value = 1.45 * this.boss.coreExposed;
    } else {
      STYLE_UNIFORMS.uCharAccentIntensity.value = 0;
    }

    this.hero.update({
      pos: this.player.pos,
      yaw: this.player.yaw,
      visualRoll: this.player.visualRoll,
      gravDir: this.player.gravDir,
      camPos: camera.position,
      mode: heroMode,
      phase: this.player.walkPhase,
      expr: heroExpr,
      squash: this.player.squash,
      tilt: 0,
      timeSec: totalTime,
      grounded: this.player.grounded,
      hitFlash: this.heroHitFlash > 0 ? Math.min(1, this.heroHitFlash * 4.0) : 0,
    });

    if (this.pulseShield.activeSec > 0) {
      this.pulseWaveGroup.visible = true;
      const fadeEnd = this.pulseShield.activeSec < 0.5 ? 0.55 + Math.sin(totalTime * 32) * 0.35 : 1.0;
      this.pulseWaveGroup.position.set(this.player.pos.x, this.player.pos.y + 0.95, this.player.pos.z);
      this.pulseWaveGroup.rotation.y = totalTime * 1.5;
      this.pulseRingA.rotation.z = totalTime * 3.6;
      this.pulseRingB.rotation.z = -totalTime * 3.0;
      this.pulseCoreMat.opacity = 0.22 * fadeEnd;
      this.pulseRingMat.opacity = 0.86 * fadeEnd;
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
      1.08,
      this.currentSwingStep,
      this.currentSwingColor,
    );
    this.vfx.syncChainOrbs(this.chainOrbs, totalTime);

    const activeClonesCount =
      this.state === "SMASH_ARENA"
        ? this.smashClones.filter((c) => c.action !== "defeated").length
        : this.boss.clones.filter((c) => c.action !== "defeated").length;

    const l4Hud: Level4HudData = {
      state: this.state,
      hudMode,
      checkpoint: this.save.checkpoint,
      playerHp: this.playerHp,
      playerMaxHp: this.playerMaxHp,
      gravDir: this.player.gravDir,
      beaconsActivated: this.activatedBeacons.size,
      beaconsTotal: RIFT_BEACONS.length,
      smashWave: this.smashWave,
      smashWavesTotal: SMASH_TOTAL_WAVES,
      smashCrystalsLeft: this.chainOrbs.length,
      clonesActive: activeClonesCount,
      bossName,
      bossHp: this.boss.hp,
      bossMaxHp: this.boss.maxHp,
      bossPhase: this.boss.phase,
      bossStaggered: this.boss.action === "staggered" || this.boss.action === "exposed",
      bossShielded: this.boss.shieldActive,
      gravityPulseCooldown:
        this.pulseShield.activeSec > 0 ? 1 : Math.min(1, this.pulseShield.cooldownSec / GRAVITY_PULSE_COOLDOWN),
      gravityPulseCooldownSec: Math.max(0, this.pulseShield.cooldownSec),
      gravityPulseActive: this.pulseShield.activeSec > 0,
      gravityPulseActiveSec: Math.max(0, this.pulseShield.activeSec),
      gravityPulseRecommended,
      dodgeCooldown: Math.min(1, this.dodgeCooldown / 0.85),
      attackCooldown: Math.min(1, this.attackCooldown / 0.4),
      dialogueSpeaker,
      dialogueText,
      alertPrompt: this.alertPrompt,
      bossRetries: this.bossRetries,
      canSkipCinematic: hudMode === "cinematic",
      outOfHearts: this.outOfHearts,
      outReason: this.outReason,
      outLocationLabel: this.outLocationLabel,
      comboStreak: this.combo.streak,
      comboStep: this.combo.step,
      perfectDodgeActive: this.combo.counterWindowSec > 0,
      readyChainOrbs:
        this.state === "SMASH_ARENA" || this.state === "ARCHITECT_BOSS"
          ? countReadyChainOrbs(this.chainOrbs, this.player.pos.x, this.player.pos.z, 12.0)
          : 0,
      activeChainCount: this.combo.activeChainCount,
      popups: this.projectPopups(camera),
    };

    return {
      preset: activePreset,
      focusDist: camera.position.distanceTo(hudMode === "cinematic" ? this.camLook : this.player.pos),
      dofScale: hudMode === "cinematic" ? 0.85 : 0.25,
      hud: {
        activeLevel: 4,
        phase: this.state === "LEVEL4_COMPLETE" ? "complete" : hudMode === "cinematic" ? "cutscene" : "playing",
        objective,
        hint,
        nearbyInteractable: nearbyInter,
        gravDir: this.player.gravDir,
        orbsCollected: this.state === "SMASH_ARENA" ? this.smashWave : this.activatedBeacons.size,
        orbsTotal: this.state === "SMASH_ARENA" ? SMASH_TOTAL_WAVES : RIFT_BEACONS.length,
        checkpointToast: this.toastText,
        cutsceneSubtitle: subtitle,
        cutsceneProgress:
          this.state === "ARCHITECT_INTRO"
            ? Math.min(1, this.stateT / 4.4)
            : this.state === "WORLD_REBORN"
              ? Math.min(1, this.stateT / 6.0)
              : 0,
        elapsedSec: this.elapsedSec,
        gravityFlips: this.gravityFlips,
        fps: measuredFps,
        level2: null,
        level3: null,
        level4: l4Hud,
      },
    };
  }

  public dispose(): void {
    this.hero.dispose();
    this.vfx.dispose();
    this.zoneMgr.release((w) => {
      this.root.remove(w.root);
      w.dispose();
    });
    disposeObject3D(this.root);
  }
}

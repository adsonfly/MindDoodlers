/**
 * Level 3 — The Sleeping Giant Master Controller (`src/game/level3/Level03Controller.ts`).
 *
 * Uses MindDoodlers Performance Manager (`SceneLifecycleManager`) so only ONE sub-zone
 * (`courtyard`, `ascent`, or `belfry`) stays resident in VRAM at any time.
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
import { groundMode, walkTilt } from "../heroMotion";
import { CombatVfxPool, createSlashArcMesh, updateSlashArcMesh } from "../combatVfx";
import { GIANT_COLLISION_RADIUS, HERO_COLLISION_RADIUS } from "../level2/combatLogic";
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
  heartsFor,
  restartSameLevelWithoutAd,
} from "../progressStorage";
import type { BoxCollider, CombatPopupDto, HudSnapshot, InputState, PlayerState } from "../types";
import { buildAscentWorld, type AscentWorldBuild } from "./ascentWorld";
import { buildBelfryWorld, type BelfryWorldBuild } from "./belfryWorld";
import { buildCourtyardWorld, type CourtyardWorldBuild } from "./courtyardWorld";
import {
  ASCENT_PENDULUMS,
  ASCENT_TOTAL_HEIGHT,
  COURTYARD_RELAYS,
  GIANT_ARENA_RADIUS,
  GIANT_CENTER_Z,
  TOWER_GATE_POS,
  checkPendulumHitPlayer,
  createGiantBossState,
  getAscentTierForY,
  isGravityBridgeRestored,
  loadLevel3Save,
  saveLevel3Save,
  staggerGiantBoss,
  stepGiantBoss,
  strikeGiantBoss,
} from "./level3Logic";
import type { GiantBossState, Level3HudData, Level3HudMode, Level3SaveData, Level3State } from "./types";

export interface Level3StepResult {
  preset: StylePreset;
  hud: HudSnapshot;
  focusDist: number;
  dofScale: number;
}

type Level3ZoneKey = "courtyard" | "ascent" | "belfry";
type Level3ZoneWorld = CourtyardWorldBuild | AscentWorldBuild | BelfryWorldBuild;

const PRESET_COURTYARD = blendStylePresets(STYLE_PRESETS.golden, STYLE_PRESETS.cataclysm, 0.36);
const PRESET_ASCENT: StylePreset = {
  ...blendStylePresets(STYLE_PRESETS.chamber, STYLE_PRESETS.golden, 0.32),
  fogNear: 26,
  fogFar: 95,
  hemiIntensity: 1.35,
  sunIntensity: 1.35,
};
const PRESET_BELFRY_BOSS = blendStylePresets(STYLE_PRESETS.cataclysm, STYLE_PRESETS.chamber, 0.35);

export class Level03Controller {
  public readonly root = new THREE.Group();
  private readonly zoneMgr = new SceneLifecycleManager<Level3ZoneKey, Level3ZoneWorld>();
  private readonly onWorldBuilt?: () => void;

  private readonly hero: GameDoodleActor;
  private readonly heldCoreMesh: THREE.Mesh;
  private readonly pulseWaveGroup: THREE.Group;
  private readonly pulseRingA: THREE.Mesh;
  private readonly pulseRingB: THREE.Mesh;
  private readonly pulseRingMat: THREE.MeshBasicMaterial;
  private readonly pulseCoreMat: THREE.MeshBasicMaterial;
  private readonly heroSlash: THREE.Group;
  private readonly vfx: CombatVfxPool;
  private heroHitFlash = 0;
  private readonly giantCenter = { x: 0, z: GIANT_CENTER_Z };

  private state: Level3State = "TOWER_COURTYARD";
  private stateT = 0;
  private elapsedSec = 0;
  private save: Level3SaveData = loadLevel3Save();

  private readonly player: PlayerState;
  private playerHp = heartsFor(3);
  private readonly playerMaxHp = MAX_CHANCE_HEARTS;
  private invulnTimer = 0;
  private dodgeTimer = 0;
  private dodgeCooldown = 0;
  private dodgeDirX = 0;
  private dodgeDirZ = 1;
  private attackCooldown = 0;
  private attackVisualTimer = 0;
  private pulseShield: PulseShieldState = createPulseShieldState();
  private hasCore = true;
  private hitstopTimer = 0;
  private shakeTrauma = 0;

  // Courtyard state
  private readonly activatedRelays = new Set<string>();
  private courtyardShockTimer = 4.5;
  private courtyardShockRadius = -1;

  // Ascent state
  private ascentSimClock = 0;
  private ascentHitsTaken = 0;

  // Belfry Boss state
  private boss: GiantBossState = createGiantBossState();
  private bossRetries = 0;
  private anchorCooldown = 0;
  private tetherBeamAge = -1;

  // AdMob 3-heart chance modal state
  private outOfHearts = false;
  private outReason: string | null = null;
  private outLocationLabel: string | null = null;

  // Camera & HUD helpers
  private camYaw = 0;
  private camPitch = 0.28;
  private readonly camPos = new THREE.Vector3(0, 3.4, 15.2);
  private readonly camLook = new THREE.Vector3(0, 1.8, 0);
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
  private currentSwingColor = "#fde047";
  private toastText: string | null = null;
  private toastTimer = 0;
  private alertPrompt: string | null = null;

  constructor(opts?: { onWorldBuilt?: () => void }) {
    this.onWorldBuilt = opts?.onWorldBuilt;

    this.hero = new GameDoodleActor(HERO_OUTFIT, { scale: 1.0, seed: 7 });
    this.root.add(this.hero.group);

    this.heldCoreMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 1),
      new THREE.MeshLambertMaterial({
        color: "#7dd3fc",
        emissive: new THREE.Color("#0284c7"),
        emissiveIntensity: 2.0,
      }),
    );
    markNoInk(this.heldCoreMesh);
    this.root.add(this.heldCoreMesh);

    // Lightweight Glowing Protective Gravity Shield Sphere (zero heavy fragment shaders!)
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

    this.heroSlash = createSlashArcMesh(0.95, 2.25, "#fde047");
    this.vfx = new CombatVfxPool(32, 6, 10, 12);
    this.root.add(this.heroSlash, this.vfx.group);

    this.player = {
      pos: new THREE.Vector3(0, 0, 10.2),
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

    this.outOfHearts = this.playerHp === 0;
  }

  private setActiveZone(key: Level3ZoneKey): Level3ZoneWorld {
    const prevKey = this.zoneMgr.currentKey;
    const world = this.zoneMgr.activate(
      key,
      () => {
        const built =
          key === "courtyard"
            ? buildCourtyardWorld()
            : key === "ascent"
              ? buildAscentWorld()
              : buildBelfryWorld();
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
      activeZone: `level3_${this.zoneMgr.currentKey ?? "idle"}`,
      mountedObstacles: 0,
    };
  }

  public getState(): Level3State {
    return this.state;
  }

  public startFresh(): void {
    this.elapsedSec = 0;
    this.ascentHitsTaken = 0;
    this.bossRetries = 0;
    this.activatedRelays.clear();
    this.hasCore = true;
    this.outReason = null;
    this.outLocationLabel = null;
    this.playerHp = heartsFor(3);
    this.outOfHearts = this.playerHp === 0;
    this.pulseShield = createPulseShieldState();
    const cp = this.save.checkpoint;
    this.enterState(this.outOfHearts && cp === "CP3" ? "GIANT_BOSS" :
      this.outOfHearts && cp === "CP2" ? "CLOCKWORK_ASCENT" : "TOWER_COURTYARD");
  }

  public enterState(next: Level3State, opts?: { outOfHearts?: boolean }): void {
    this.state = next;
    this.stateT = 0;
    this.alertPrompt = null;
    this.hitstopTimer = 0;
    this.invulnTimer = 0.6;
    this.dodgeTimer = 0;
    this.attackVisualTimer = 0;
    this.heroHitFlash = 0;
    this.combo = createComboState();
    this.chainOrbs.length = 0;
    this.popups.length = 0;
    this.currentSwingStep = 1;
    this.currentSwingColor = "#fde047";
    this.player.vel.set(0, 0, 0);
    this.player.grounded = true;
    this.hero.group.visible = true;

    if (next === "TOWER_COURTYARD") {
      this.setActiveZone("courtyard");
      this.hasCore = true;
      this.player.pos.set(0, 0, 10.2);
      this.player.yaw = Math.PI;
      this.camYaw = 0;
      this.camPitch = 0.06;
      this.camPos.set(0, 2.5, 16.5);
      this.camLook.set(0, 5.2, -16.0);
      this.courtyardShockTimer = 4.2;
      this.courtyardShockRadius = -1;
      this.saveCheckpoint("CP1");
      this.showToast("Level 3 · The Clockwork Courtyard", 2.4);
    } else if (next === "CLOCKWORK_ASCENT") {
      this.setActiveZone("ascent");
      this.hasCore = true;
      this.ascentSimClock = 0;
      this.player.pos.set(0, 0, 4.6);
      this.player.yaw = Math.PI;
      this.camYaw = 0;
      this.camPitch = 0.16;
      this.camPos.set(0, 2.8, 9.8);
      this.camLook.set(0, 2.8, -2.0);
      this.saveCheckpoint("CP2");
      this.showToast("Checkpoint · Clockwork Ascent", 1.8);
    } else if (next === "GIANT_AWAKENING") {
      this.setActiveZone("belfry");
      this.hasCore = true;
      this.boss = createGiantBossState();
      this.player.pos.set(0, 0, 7.2);
      this.player.yaw = Math.PI;
      this.camPos.set(5.5, 3.2, 12.2);
      this.camLook.set(0, 3.6, GIANT_CENTER_Z);
      this.saveCheckpoint("CP3");
    } else if (next === "GIANT_BOSS") {
      this.setActiveZone("belfry");
      this.hasCore = true;
      this.boss = createGiantBossState();
      this.anchorCooldown = 0;
      this.tetherBeamAge = -1;
      this.player.pos.set(0, 0, 7.0);
      this.player.yaw = Math.PI;
      this.camYaw = 0;
      this.camPitch = 0.22;
      this.camPos.set(0, 3.8, 12.8);
      this.camLook.set(0, 3.0, GIANT_CENTER_Z);
      // Seed 3 spinning brass chain gears clearly between the Hero and the Sleeping Giant
      spawnChainOrbCluster(this.chainOrbs, "gear", -3.4, GIANT_CENTER_Z + 6.4, 1, 6, GIANT_ARENA_RADIUS - 0.6, GIANT_CENTER_Z, 0.2, true);
      spawnChainOrbCluster(this.chainOrbs, "gear", 3.4, GIANT_CENTER_Z + 6.4, 1, 6, GIANT_ARENA_RADIUS - 0.6, GIANT_CENTER_Z, 2.2, true);
      spawnChainOrbCluster(this.chainOrbs, "gear", 0, GIANT_CENTER_Z + 7.2, 1, 6, GIANT_ARENA_RADIUS - 0.6, GIANT_CENTER_Z, 4.1, true);
      this.saveCheckpoint("CP3");
      this.showToast("Boss Battle · The Sleeping Giant", 2.4);
    } else if (next === "FINALE_RESTORE") {
      this.setActiveZone("belfry");
      this.boss.action = "defeated";
      this.boss.hp = 0;
      this.hasCore = true;
      this.player.pos.set(0, 0, 7.8);
      this.player.yaw = 0;
      sound.playVictory();
    } else if (next === "LEVEL3_COMPLETE") {
      this.setActiveZone("belfry");
      this.boss.action = "defeated";
      this.boss.hp = 0;
      this.hasCore = false;
      this.save.worldRestored = true;
      if (this.save.bestTimeSec === null || this.elapsedSec < this.save.bestTimeSec) {
        this.save.bestTimeSec = Math.round(this.elapsedSec);
      }
      saveLevel3Save(this.save);
    }

    if (opts?.outOfHearts) {
      this.playerHp = 0;
      this.outOfHearts = true;
      this.outReason = next === "GIANT_BOSS" ? "Struck by the Sleeping Giant" : "Hit by a clockwork pendulum";
      this.outLocationLabel = next === "GIANT_BOSS" ? "Sky Belfry Arena" : "Clockwork Ascent";
    }
  }

  public skipCinematic(): void {
    if (this.state === "GIANT_AWAKENING") {
      this.enterState("GIANT_BOSS");
    } else if (this.state === "FINALE_RESTORE") {
      this.enterState("LEVEL3_COMPLETE");
    }
  }

  public respawnAtCheckpoint(): void {
    if (this.outOfHearts) return;
    this.outReason = null;
    this.outLocationLabel = null;
    if (this.state === "GIANT_BOSS") {
      this.bossRetries++;
      this.enterState("GIANT_BOSS");
    } else if (this.state === "CLOCKWORK_ASCENT") {
      this.enterState("CLOCKWORK_ASCENT");
    } else {
      this.enterState("TOWER_COURTYARD");
    }
  }

  public claimAdRevive(): void {
    if (!this.outOfHearts) return;
    claimRewardedAdHearts(undefined, 3);
    this.playerHp = this.playerMaxHp;
    this.outOfHearts = false;
    this.outReason = null;
    this.outLocationLabel = null;
    this.invulnTimer = 2.2;
    resetPulseShieldAfterAd(this.pulseShield);

    if (this.state === "CLOCKWORK_ASCENT") {
      // Place hero safely on the current tier deck instead of dropping back to bottom!
      const tier = getAscentTierForY(this.player.pos.y);
      if (tier === 3) this.player.pos.set(-5.2, 16.4, -0.4);
      else if (tier === 2) this.player.pos.set(-4.8, 8.4, 4.8);
      else this.player.pos.set(0, 0.2, 4.8);
      this.player.vel.set(0, 0, 0);
    } else if (this.state === "TOWER_COURTYARD" && this.player.pos.y < -1) {
      this.player.pos.set(0, 0.2, 4.0);
      this.player.vel.set(0, 0, 0);
    } else if (this.state === "GIANT_BOSS") {
      this.player.pos.set(0, 0.2, 8.6);
      this.player.vel.set(0, 0, 0);
    }
    sound.playVictory();
    this.showToast("+3 Hearts Restored! Keep Going!", 2.4);
  }

  public restartFromStartAfterDecliningAd(): void {
    restartSameLevelWithoutAd(3);
    this.startFresh();
  }

  private saveCheckpoint(cp: "CP1" | "CP2" | "CP3"): void {
    this.save.checkpoint = cp;
    saveLevel3Save(this.save);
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
      this._projV.set(p.wx, p.wy + (p.age / p.life) * 0.95, p.wz);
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

  private triggerGearChain(ox: number, oz: number, triggerRadius: number): number {
    const res = triggerChainDetonation(this.chainOrbs, ox, oz, triggerRadius, 7.2, 0.105);
    if (res.triggeredCount > 0) {
      this.combo.activeChainCount = Math.max(this.combo.activeChainCount, res.triggeredCount);
      this.combo.activeChainResetSec = 1.85;
      this.spawnPopup(
        ox,
        2.3,
        oz,
        res.triggeredCount >= 2 ? `GEAR CHAIN x${res.triggeredCount}!` : "OVERLOAD!",
        "#fbbf24",
        res.triggeredCount >= 2,
        0.92,
      );
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.24);
    }
    return res.triggeredCount;
  }

  private celebrateGiantDefeat(): void {
    this.boss.action = "defeated";
    this.boss.hp = 0;
    this.vfx.spawnHitBurst(0, 2.8, GIANT_CENTER_Z, "#fde047", { count: 24, speed: 8.2, ringScale: 8.5 });
    this.vfx.spawnHitBurst(-2.4, 2.2, GIANT_CENTER_Z + 1.2, "#38bdf8", { count: 16, speed: 6.8, ringScale: 6.4 });
    this.vfx.spawnHitBurst(2.4, 2.2, GIANT_CENTER_Z + 1.2, "#fbbf24", { count: 16, speed: 6.8, ringScale: 6.4 });
    this.enterState("FINALE_RESTORE");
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
    const res = consumeChanceHeart(this.playerHp, undefined, 3);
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
    this.camPitch = Math.max(0.08, Math.min(0.82, this.camPitch + input.camDeltaPitch));

    if (this.dodgeCooldown > 0) this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.attackVisualTimer > 0) this.attackVisualTimer = Math.max(0, this.attackVisualTimer - dt);

    if (input.dodgePressed && this.dodgeCooldown <= 0 && this.dodgeTimer <= 0) {
      this.dodgeTimer = 0.24;
      this.dodgeCooldown = 0.85;
      this.invulnTimer = Math.max(this.invulnTimer, 0.32);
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
      const dGiant = Math.hypot(this.player.pos.x, this.player.pos.z - GIANT_CENTER_Z);
      if (this.state === "GIANT_BOSS" && isPerfectDodgeWindow(this.boss.action, dGiant, 9.2)) {
        this.combo.counterWindowSec = 2.2;
        this.combo.timeSnapSec = 0.22;
        sound.playPerfectDodge();
        this.vfx.spawnAfterimage(this.player.pos.x, this.player.pos.y, this.player.pos.z, "#fde047", 1.15);
        this.spawnPopup(this.player.pos.x, this.player.pos.y + 2.1, this.player.pos.z, "TIME SNAP!", "#fde047", true, 0.9);
      } else {
        sound.playJump();
        if (this.state === "GIANT_BOSS") {
          this.vfx.spawnAfterimage(this.player.pos.x, this.player.pos.y, this.player.pos.z, "#94a3b8", 0.95);
        }
      }
    }

    if (this.dodgeTimer > 0) {
      this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
      this.player.pos.x += this.dodgeDirX * 12.5 * dt;
      this.player.pos.z += this.dodgeDirZ * 12.5 * dt;
      this.player.speedRatio = 1;
      resolveCircleVsAABBs(this.player.pos, this.player.pos.y, PHYS.height, HERO_COLLISION_RADIUS, colliders);
    } else {
      const wasGrounded = this.player.grounded;
      stepPlayerPhysics(this.player, input, this.camYaw, colliders, dt);
      if (wasGrounded && !this.player.grounded && this.player.vel.y > 0.5) sound.playJump();
    }

    // Soft circular arena constraint for Sky Belfry / Ascent shaft
    if (arenaRadiusLimit !== undefined) {
      clampToCircle(this.player.pos, arenaRadiusLimit);
    }
  }

  private updateThirdPersonCam(
    dt: number,
    colliders: BoxCollider[],
    dist = 6.8,
    height = 2.0,
    lookYOffset = 1.5,
    maxRadius?: number,
  ): void {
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
        if (this._desiredCamPos.y < this.player.pos.y + 0.65) {
          this._desiredCamPos.y = this.player.pos.y + 0.65;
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
    this._desiredCamPos.set(this.player.pos.x + nx * 8.2, Math.max(3.4, this.player.pos.y + 3.8), this.player.pos.z + nz * 8.2);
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
  ): Level3StepResult {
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
        if (this.popups[i].age >= this.popups[i].life) {
          this.popups.splice(i, 1);
        }
      }
      const boltImpacts = this.vfx.update(rawDt, 0, 2.8, GIANT_CENTER_Z);
      for (let i = 0; i < boltImpacts.length; i++) {
        const imp = boltImpacts[i];
        if (this.state === "GIANT_BOSS" && this.boss.action !== "defeated") {
          const weak = this.boss.action === "staggered" || this.boss.action === "arm_exposed";
          const bonus = weak ? imp.damage + 3 : imp.damage;
          this.boss.hp = Math.max(0, this.boss.hp - bonus);
          this.boss.hitFlashTimer = 0.18;
          registerComboHit(this.combo);
          this.vfx.spawnHitBurst(0, 2.8, GIANT_CENTER_Z, imp.chainIndex >= 2 ? "#fde047" : "#fbbf24", {
            count: 10,
            speed: 5.8,
            ringScale: 3.4,
          });
          this.spawnPopup(
            (Math.random() - 0.5) * 1.4,
            3.4 + (imp.chainIndex % 2) * 0.6,
            GIANT_CENTER_Z + 0.8,
            `-${bonus}`,
            imp.chainIndex >= 2 ? "#fde047" : "#fbbf24",
            imp.chainIndex >= 2,
            0.72,
          );
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.16);
          if (this.boss.hp <= 0) {
            this.celebrateGiantDefeat();
          }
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
      const timeScale = this.combo.timeSnapSec > 0 && this.state === "GIANT_BOSS" ? 0.38 : 1.0;
      simDt = rawDt * timeScale;
      this.stateT += simDt;
      if (this.state !== "LEVEL3_COMPLETE") this.elapsedSec += rawDt;
      if (simDt > 0 && this.state === "GIANT_BOSS") {
        const popped = stepChainOrbs(this.chainOrbs, simDt, GIANT_ARENA_RADIUS - 0.6, GIANT_CENTER_Z);
        for (let i = 0; i < popped.length; i++) {
          const p = popped[i];
          sound.playChainPop(p.chainIndex);
          this.vfx.spawnHitBurst(p.x, p.y, p.z, "#fbbf24", { count: 8, speed: 5.0, ringScale: 2.5 });
          this.vfx.spawnHomingBolt(p.x, p.y, p.z, p.chainIndex >= 2 ? "#fde047" : "#fbbf24", p.damage, p.chainIndex);
          this.combo.activeChainCount = Math.max(this.combo.activeChainCount, p.chainIndex + 1);
          this.combo.activeChainResetSec = 1.65;
        }
      }
    }

    if (this.invulnTimer > 0 && simDt > 0) this.invulnTimer = Math.max(0, this.invulnTimer - simDt);
    if (this.anchorCooldown > 0 && simDt > 0) this.anchorCooldown = Math.max(0, this.anchorCooldown - simDt);
    if (this.tetherBeamAge >= 0 && simDt > 0) {
      this.tetherBeamAge += simDt;
      if (this.tetherBeamAge > 3.8) this.tetherBeamAge = -1;
    }

    // Gravity Pulse Shield (3s active / 30s cooldown — slows ascent hazards & protects/staggers in boss fight!)
    if (simDt > 0) {
      stepPulseShield(this.pulseShield, simDt);
      if (
        input.gravityPulsePressed &&
        (this.state === "TOWER_COURTYARD" || this.state === "CLOCKWORK_ASCENT" || this.state === "GIANT_BOSS")
      ) {
        if (activatePulseShield(this.pulseShield)) {
          sound.playGravityFlip(true);
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.25);
          this.vfx.spawnHitBurst(this.player.pos.x, this.player.pos.y + 1.0, this.player.pos.z, "#38bdf8", {
            count: 12,
            speed: 6.2,
            ringScale: 4.8,
          });
          if (this.state === "GIANT_BOSS") {
            const distToGiant = Math.hypot(this.player.pos.x, this.player.pos.z - GIANT_CENTER_Z);
            if (distToGiant < 11.2 && this.boss.action !== "staggered" && this.boss.action !== "defeated") {
              staggerGiantBoss(this.boss, 4.4);
              this.tetherBeamAge = 0;
              this.vfx.spawnHitBurst(0, 2.8, GIANT_CENTER_Z, "#38bdf8", {
                count: 16,
                speed: 6.8,
                ringScale: 6.2,
              });
              spawnChainOrbCluster(this.chainOrbs, "gear", 0, GIANT_CENTER_Z + 4.4, 3, 7, GIANT_ARENA_RADIUS - 0.6, GIANT_CENTER_Z, this.stateT * 2.0);
              this.triggerGearChain(this.player.pos.x, this.player.pos.z, 10.5);
              this.spawnPopup(0, 3.8, GIANT_CENTER_Z, "OVERLOAD!", "#38bdf8", true, 0.95);
              this.showToast("Gravity Pulse Overloaded the Giant!", 1.8);
            } else {
              this.triggerGearChain(this.player.pos.x, this.player.pos.z, 9.5);
              this.showToast("Gravity Shield Active (3s)!", 1.4);
            }
          } else if (this.state === "CLOCKWORK_ASCENT") {
            this.showToast("Gravity Pulse: Clockwork Slowed & Shield Active!", 1.8);
          } else {
            this.showToast("Gravity Shield Active (3s)!", 1.4);
          }
        }
      }
    }

    let hudMode: Level3HudMode = "explore";
    let activePreset: StylePreset = PRESET_COURTYARD;
    let objective = "Activate Both Pendulum Relays";
    let hint: string | null = null;
    let nearbyInter: HudSnapshot["nearbyInteractable"] = null;
    let dialogueSpeaker: string | null = null;
    let dialogueText: string | null = null;
    let subtitle: string | null = null;
    let heroMode: BodyMode = "stand";
    let heroExpr = "neutral";
    let gravityPulseRecommended = false;
    let bossName: string | null = null;

    if (this.state === "TOWER_COURTYARD") {
      // =========================================================================
      // SCENE A — CLOCKWORK COURTYARD & FRACTURED GRAVITY BRIDGE
      // =========================================================================
      const cw = this.setActiveZone("courtyard") as CourtyardWorldBuild;
      hudMode = "explore";
      activePreset = PRESET_COURTYARD;
      const bridgeReady = isGravityBridgeRestored(this.activatedRelays);

      objective = !bridgeReady
        ? `Activate Pendulum Relays (${this.activatedRelays.size}/${COURTYARD_RELAYS.length})`
        : "Cross the Gravity Bridge into the Clock Tower";
      hint = !bridgeReady
        ? "Visit both glowing brass pedestals on the West & East flanks"
        : "Sprint across the restored sapphire bridge to the Clock Tower Gate";

      if (simDt > 0) {
        this.stepFreePlayer(simDt, input, cw.colliders);
        // Check courtyard chasm fall
        if (this.player.pos.y < -6.5) {
          this.applyPlayerDamage("Fell into the Cloud Chasm!", "Clockwork Courtyard");
          this.player.pos.set(0, 0.2, 4.0);
          this.player.vel.set(0, 0, 0);
        }

        // Check Pendulum Relays (auto-activate on close approach or E press)
        for (const r of COURTYARD_RELAYS) {
          if (this.activatedRelays.has(r.id)) continue;
          const d = Math.hypot(this.player.pos.x - r.x, this.player.pos.z - r.z);
          if (d < r.radius + 1.1) {
            nearbyInter = { id: r.id, label: r.label, kind: "level2_action" };
            if (d < r.radius * 0.82 || input.interactPressed) {
              this.activatedRelays.add(r.id);
              sound.playOrb();
              if (isGravityBridgeRestored(this.activatedRelays)) {
                sound.playGravityFlip(true);
                this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.35);
                this.showToast("Gravity Bridge Restored! Enter the Clock Tower!", 2.6);
              } else {
                this.showToast("Pendulum Relay Activated (1/2)!", 2.0);
              }
            }
          }
        }

        // Tower Gate transition once bridge is restored
        if (bridgeReady) {
          const dGate = Math.hypot(this.player.pos.x - TOWER_GATE_POS.x, this.player.pos.z - TOWER_GATE_POS.z);
          if (dGate < TOWER_GATE_POS.radius + 1.2) {
            nearbyInter = { id: "enter_tower", label: "Enter Clock Tower", kind: "level2_action" };
            if (dGate < TOWER_GATE_POS.radius * 0.78 || input.interactPressed) {
              sound.playGravityFlip(true);
              this.enterState("CLOCKWORK_ASCENT");
            }
          }
        }

        // Periodic ambient crimson shockwave ring across courtyard
        this.courtyardShockTimer -= simDt;
        if (this.courtyardShockTimer <= 0 && this.courtyardShockRadius < 0) {
          this.courtyardShockRadius = 1.0;
          this.courtyardShockTimer = 6.5;
        }
        if (this.courtyardShockRadius > 0) {
          this.courtyardShockRadius += 9.5 * simDt;
          if (this.courtyardShockRadius > 15.5) this.courtyardShockRadius = -1;
        }
      }

      heroMode = !this.player.grounded ? "shock" : groundMode(this.player.speedRatio);
      this.updateThirdPersonCam(rawDt, cw.colliders, 7.4, 1.8, 2.25);
      cw.update(totalTime, rawDt, {
        activatedRelays: this.activatedRelays,
        bridgeRestored: bridgeReady,
        towerShockRadius: this.courtyardShockRadius,
      });
    } else if (this.state === "CLOCKWORK_ASCENT") {
      // =========================================================================
      // SCENE B — 3-TIER CLOCKWORK TOWER VERTICAL ASCENT
      // =========================================================================
      const aw = this.setActiveZone("ascent") as AscentWorldBuild;
      hudMode = "ascent";
      activePreset = PRESET_ASCENT;
      const tier = getAscentTierForY(this.player.pos.y);
      objective = `Ascend the Clock Tower · Tier ${tier}/3`;
      hint = "Use glowing Gravity Lift Pads & Gravity Pulse (Q) to slow swinging pendulums";

      if (simDt > 0) {
        this.ascentSimClock += simDt * (this.pulseShield.activeSec > 0 ? 0.25 : 1.0);
        this.stepFreePlayer(simDt, input, aw.colliders, 10.6);

        // Gravity Lift Pad boost
        for (const pad of aw.liftPads) {
          const d = Math.hypot(this.player.pos.x - pad.x, this.player.pos.z - pad.z);
          if (d < pad.radius && Math.abs(this.player.pos.y - pad.y) < 0.9 && this.player.vel.y < 3.5) {
            this.player.vel.y = pad.boostVy;
            this.player.grounded = false;
            sound.playGravityFlip(true);
            this.showToast("Gravity Lift Boost!", 1.0);
          }
        }

        // Pendulum hazard collision checks (only check active tier!)
        let nearPendulum = false;
        for (const p of ASCENT_PENDULUMS) {
          if (Math.abs(p.sweepY - this.player.pos.y) > 4.5) continue;
          nearPendulum = true;
          if (checkPendulumHitPlayer(p, this.ascentSimClock, this.player.pos.x, this.player.pos.y, this.player.pos.z)) {
            this.ascentHitsTaken++;
            this.applyPlayerDamage("Struck by a Giant Pendulum!", `Clockwork Ascent · Tier ${tier}`);
          }
        }
        gravityPulseRecommended = nearPendulum && this.pulseShield.cooldownSec <= 0 && this.pulseShield.activeSec <= 0;

        // Fall safety net (drops 1 heart and resets onto current tier landing!)
        if (this.player.pos.y < -5.5) {
          this.ascentHitsTaken++;
          this.applyPlayerDamage("Fell down the Clockwork Shaft!", "Clockwork Ascent");
          this.player.pos.set(0, 0.4, 4.8);
          this.player.vel.set(0, 0, 0);
        }

        // Reach Belfry Summit Portal (y >= 23.0)
        const dPortal = this.player.pos.distanceTo(aw.summitPortalPos);
        if (dPortal < 3.4) {
          nearbyInter = { id: "enter_belfry", label: "Step onto Sky Belfry", kind: "level2_action" };
          if (dPortal < 2.2 || input.interactPressed) {
            sound.playVictory();
            this.enterState("GIANT_AWAKENING");
          }
        }
      }

      heroMode = !this.player.grounded ? "shock" : groundMode(this.player.speedRatio);
      this.updateThirdPersonCam(rawDt, aw.colliders, 6.3, 2.0, 1.8, 9.6);
      aw.update(totalTime, this.player.pos.y, this.pulseShield.activeSec > 0);
    } else if (this.state === "GIANT_AWAKENING") {
      // =========================================================================
      // SCENE C — 6.5s CINEMATIC INTRO: THE SLEEPING GIANT AWAKENS
      // =========================================================================
      const bw = this.setActiveZone("belfry") as BelfryWorldBuild;
      hudMode = "cinematic";
      activePreset = PRESET_BELFRY_BOSS;
      const riseK = Math.min(1, Math.max(0, (this.stateT - 0.8) / 3.8));
      const smoothRise = riseK * riseK * (3 - 2 * riseK);

      if (this.stateT < 3.2) {
        dialogueSpeaker = "Mysterious Voice";
        dialogueText = "The Ancient Machine was never meant to be silenced...";
        subtitle = '"The Ancient Machine was never meant to be silenced..."';
        heroMode = "shock";
        heroExpr = "gasp";
      } else {
        dialogueSpeaker = "The Sleeping Giant";
        dialogueText = "Intruders of the Broken World... Face the Clockwork Colossus!";
        subtitle = "The Sleeping Giant rises above the clouds! Use Gravity Anchors & Pulse to stagger it!";
        heroMode = "point";
        heroExpr = "curious";
      }

      const camK = Math.min(1, this.stateT / 6.2);
      this.camPos.set(5.5 * (1 - camK), 2.8 + camK * 3.8, 12.6 + camK * 1.8);
      this.camLook.set(0, 2.2 + smoothRise * 2.8, GIANT_CENTER_Z);

      bw.update(totalTime, rawDt, {
        boss: this.boss,
        bossRiseK: smoothRise,
        anchorReady: true,
        tetherBeamAge: -1,
        finaleBeamK: 0,
        pacified: false,
      });

      if (this.stateT >= 6.4) {
        this.enterState("GIANT_BOSS");
      }
    } else if (this.state === "GIANT_BOSS") {
      // =========================================================================
      // SCENE D — 3-PHASE EPIC BOSS BATTLE: THE SLEEPING GIANT
      // =========================================================================
      const bw = this.setActiveZone("belfry") as BelfryWorldBuild;
      hudMode = "combat";
      activePreset = PRESET_BELFRY_BOSS;
      bossName = "The Sleeping Giant";

      objective =
        this.boss.action === "staggered"
          ? "Strike the Exposed Sapphire Heart Core!"
          : this.boss.phase === 1
            ? "Phase 1 · Dodge Sweeps & Strike Exposed Wrist Crystal"
            : this.boss.phase === 2
              ? "Phase 2 · Trigger Gravity Anchors & Jump Shockwaves"
              : "Phase 3 · Final Overdrive — Shatter the Crimson Core!";

      if (simDt > 0) {
        this.stepFreePlayer(simDt, input, bw.colliders, GIANT_ARENA_RADIUS - 0.6);

        // Push player cleanly outside Giant's solid center plinth (2.88 + 0.48 = 3.36m)
        separateSolidActors(
          this.player.pos,
          HERO_COLLISION_RADIUS,
          this.giantCenter,
          GIANT_COLLISION_RADIUS,
          1.0,
          0.0,
        );
        resolveCircleVsAABBs(
          this.player.pos,
          this.player.pos.y,
          PHYS.height,
          HERO_COLLISION_RADIUS,
          bw.colliders,
        );
        clampToCircle(this.player.pos, GIANT_ARENA_RADIUS - 0.6);

        // Step Sleeping Giant AI
        const prevAction = this.boss.action;
        const bEvents = stepGiantBoss(
          this.boss,
          simDt,
          this.player.pos.x,
          this.player.pos.y,
          this.player.pos.z,
          this.invulnTimer > 0 || this.pulseShield.activeSec > 0,
        );
        if (prevAction !== "slam" && this.boss.action === "slam") {
          const slamX = Math.sin(this.boss.facingYaw) * 6.2;
          const slamZ = GIANT_CENTER_Z + Math.cos(this.boss.facingYaw) * 6.2;
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.55);
          this.vfx.spawnHitBurst(slamX, 0.25, slamZ, "#f97316", {
            count: 16,
            speed: 7.4,
            ringScale: 6.8,
          });
        }
        this.alertPrompt = bEvents.alertPrompt;
        if (bEvents.phaseChangedTo) {
          sound.playGravityFlip(false);
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.5);
          this.vfx.spawnHitBurst(0, 2.8, GIANT_CENTER_Z, "#ef4444", {
            count: 16,
            speed: 7.0,
            ringScale: 6.4,
          });
          this.showToast(`The Sleeping Giant enters Phase ${bEvents.phaseChangedTo}!`, 2.2);
        }
        if (bEvents.spawnWeightAt) {
          bw.spawnClockWeight(bEvents.spawnWeightAt.x, bEvents.spawnWeightAt.z);
        }
        if (bEvents.playerDamaged && bEvents.damageReason) {
          this.applyPlayerDamage(bEvents.damageReason, `The Sleeping Giant · Phase ${this.boss.phase}`);
        }

        // Falling Clock-Weight impact collision check
        for (const fw of bw.fallingWeights) {
          if (!fw.active || fw.age < 0.65) continue;
          const dWeight = Math.hypot(this.player.pos.x - fw.x, this.player.pos.z - fw.z);
          if (this.pulseShield.activeSec > 0 && fw.y < 2.3 && dWeight < 2.4) {
            fw.active = false;
            this.vfx.spawnHitBurst(fw.x, Math.max(0.4, fw.y), fw.z, "#94a3b8", {
              count: 10,
              speed: 5.4,
              ringScale: 3.0,
            });
            sound.playJump();
            continue;
          }
          if (fw.y < 1.85 && fw.y > 0.45 && dWeight < 1.45) {
            this.applyPlayerDamage("Crushed by a Falling Clock-Weight!", `The Sleeping Giant · Phase ${this.boss.phase}`);
          }
        }

        // Interactive Gravity Anchor Pillars (overload & stagger the Giant!)
        if (this.anchorCooldown <= 0 && this.boss.action !== "staggered" && this.boss.action !== "defeated") {
          for (let i = 0; i < bw.anchorPositions.length; i++) {
            const ap = bw.anchorPositions[i];
            const dAnchor = Math.hypot(this.player.pos.x - ap.x, this.player.pos.z - ap.z);
            if (dAnchor < 3.0) {
              nearbyInter = { id: `anchor_${i}`, label: "Fire Gravity Anchor", kind: "level2_action" };
              if (input.interactPressed || dAnchor < 1.75) {
                this.anchorCooldown = 11.0;
                this.tetherBeamAge = 0;
                staggerGiantBoss(this.boss, 4.8);
                sound.playGravityFlip(true);
                this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.45);
                this.vfx.spawnHitBurst(0, 2.8, GIANT_CENTER_Z, "#38bdf8", {
                  count: 16,
                  speed: 6.8,
                  ringScale: 6.2,
                });
                spawnChainOrbCluster(this.chainOrbs, "gear", 0, GIANT_CENTER_Z + 4.4, 3, 7, GIANT_ARENA_RADIUS - 0.6, GIANT_CENTER_Z, this.stateT * 1.7);
                this.triggerGearChain(0, GIANT_CENTER_Z + 4.2, 10.2);
                this.spawnPopup(0, 3.9, GIANT_CENTER_Z, "ANCHOR OVERLOAD!", "#38bdf8", true, 0.95);
                this.showToast("Gravity Anchor Overload! Core Exposed!", 2.0);
              }
            }
          }
        }

        // Player Melee Attack against The Sleeping Giant (3-hit combo + Counter Finisher + Gear Chain!)
        if (input.attackPressed && this.attackCooldown <= 0) {
          const swing = advanceComboStep(this.combo);
          this.currentSwingStep = swing.swingStep;
          this.currentSwingColor = swing.isCounter ? "#fef08a" : swing.swingStep === 3 ? "#fde047" : swing.swingStep === 2 ? "#fbbf24" : "#38bdf8";
          this.attackCooldown = swing.swingStep === 3 ? 0.44 : 0.34;
          this.attackVisualTimer = swing.swingStep === 3 ? 0.28 : 0.22;
          const dxG = 0 - this.player.pos.x;
          const dzG = GIANT_CENTER_Z - this.player.pos.z;
          const dG = Math.hypot(dxG, dzG);
          if (dG > 0.05 && dG < 7.8) {
            this.player.yaw = Math.atan2(dxG, dzG);
            if (dG > GIANT_COLLISION_RADIUS + HERO_COLLISION_RADIUS + 0.3) {
              const step = Math.min(swing.swingStep === 3 ? 0.5 : 0.36, dG - (GIANT_COLLISION_RADIUS + HERO_COLLISION_RADIUS));
              this.player.pos.x += (dxG / dG) * step;
              this.player.pos.z += (dzG / dG) * step;
              separateSolidActors(
                this.player.pos,
                HERO_COLLISION_RADIUS,
                this.giantCenter,
                GIANT_COLLISION_RADIUS,
                1.0,
                0.0,
              );
              resolveCircleVsAABBs(
                this.player.pos,
                this.player.pos.y,
                PHYS.height,
                HERO_COLLISION_RADIUS,
                bw.colliders,
              );
            }
          }
          sound.playComboSlash(swing.swingStep);
          if (swing.isFinisher || swing.isCounter) {
            this.triggerGearChain(this.player.pos.x, this.player.pos.z, 6.8);
          }
          const hit = strikeGiantBoss(this.boss, this.player.pos.x, this.player.pos.z, 12);
          if (hit.dealt > 0) {
            const extra = Math.round(hit.dealt * (swing.dmgMult - 1));
            const totalDealt = hit.dealt + extra;
            if (extra > 0) {
              this.boss.hp = Math.max(0, this.boss.hp - extra);
            }
            registerComboHit(this.combo);
            this.hitstopTimer = hit.weakPoint || swing.isFinisher ? 0.068 : 0.032;
            this.shakeTrauma = Math.min(1, this.shakeTrauma + (hit.weakPoint || swing.isFinisher ? 0.45 : 0.16));
            const mx = this.player.pos.x * 0.55;
            const mz = this.player.pos.z * 0.55 + GIANT_CENTER_Z * 0.45;
            this.vfx.spawnHitBurst(mx, 1.55, mz, hit.weakPoint || swing.isFinisher ? "#fde047" : "#fbbf24", {
              count: hit.weakPoint || swing.isFinisher ? 16 : 9,
              speed: hit.weakPoint || swing.isFinisher ? 6.5 : 4.5,
              ringScale: hit.weakPoint || swing.isFinisher ? 4.8 : 2.8,
            });
            this.spawnPopup(
              mx,
              2.6,
              mz,
              swing.isCounter ? `COUNTER -${totalDealt}` : hit.weakPoint ? `CRIT -${totalDealt}` : `-${totalDealt}`,
              hit.weakPoint || swing.isCounter || swing.isFinisher ? "#fde047" : "#f8fafc",
              hit.weakPoint || swing.isCounter || swing.isFinisher,
            );
            if (hit.weakPoint || swing.isFinisher) {
              spawnChainOrbCluster(
                this.chainOrbs,
                "gear",
                mx,
                mz,
                hit.weakPoint ? 2 : 1,
                6,
                GIANT_ARENA_RADIUS - 0.6,
                GIANT_CENTER_Z,
                this.stateT * 2.1,
              );
            }
            if (hit.weakPoint) this.showToast(`Core Critical! -${totalDealt}`, 0.9);
            if (this.boss.hp <= 0) {
              this.celebrateGiantDefeat();
            }
          }
        }

        gravityPulseRecommended =
          this.pulseShield.cooldownSec <= 0 &&
          this.pulseShield.activeSec <= 0 &&
          (this.boss.action === "windup_ring" || this.boss.action === "summon_weights");
      }

      heroMode = this.attackVisualTimer > 0 ? "point" : this.dodgeTimer > 0 ? "shock" : groundMode(this.player.speedRatio);
      this._bossFocus.set(0, 2.8, GIANT_CENTER_Z);
      this.updateCombatCam(rawDt, this._bossFocus);
      bw.update(totalTime, simDt, {
        boss: this.boss,
        bossRiseK: 1,
        anchorReady: this.anchorCooldown <= 0,
        tetherBeamAge: this.tetherBeamAge,
        finaleBeamK: 0,
        pacified: false,
      });
    } else if (this.state === "FINALE_RESTORE") {
      // =========================================================================
      // SCENE E — 7s WORLD RESTORED FINALE CINEMATIC
      // =========================================================================
      const bw = this.setActiveZone("belfry") as BelfryWorldBuild;
      hudMode = "cinematic";
      const restoreK = Math.min(1, Math.max(0, (this.stateT - 1.2) / 4.5));
      activePreset = blendStylePresets(PRESET_BELFRY_BOSS, STYLE_PRESETS.day, restoreK);
      this.hasCore = this.stateT < 1.8;
      this.player.pos.set(0, 0, 7.6);
      this.player.yaw = 0;
      heroMode = this.stateT < 2.2 ? "point" : "stand";
      heroExpr = "smile";

      if (this.stateT < 3.4) {
        dialogueSpeaker = "The Sleeping Giant";
        dialogueText = "Balance returns... The Gravity Stabilizer Core shines once more.";
        subtitle = '"Balance returns... The Gravity Stabilizer Core shines once more."';
      } else {
        dialogueSpeaker = "MindDoodlers";
        dialogueText = "A golden beam mends the cracked sky. The Broken World is whole again!";
        subtitle = "A golden beam mends the cracked sky. The Broken World is whole again!";
      }

      this.camPos.set(Math.sin(this.stateT * 0.45) * 9.5, 3.6 + restoreK * 6.5, 14.5 - restoreK * 2.5);
      this.camLook.set(0, 2.4 + restoreK * 7.0, 2.5);

      bw.update(totalTime, rawDt, {
        boss: this.boss,
        bossRiseK: 1,
        anchorReady: true,
        tetherBeamAge: -1,
        finaleBeamK: restoreK,
        pacified: true,
      });

      if (this.stateT >= 7.0) {
        this.enterState("LEVEL3_COMPLETE");
      }
    } else if (this.state === "LEVEL3_COMPLETE") {
      const bw = this.setActiveZone("belfry") as BelfryWorldBuild;
      hudMode = "complete";
      activePreset = STYLE_PRESETS.day;
      this.hasCore = false;
      this.camPos.set(10.5 + Math.sin(totalTime * 0.22) * 3.0, 7.2, 8.5 + Math.cos(totalTime * 0.22) * 3.0);
      this.camLook.set(0, 3.8, 2.0);
      bw.update(totalTime, rawDt, {
        boss: this.boss,
        bossRiseK: 1,
        anchorReady: true,
        tetherBeamAge: -1,
        finaleBeamK: 1,
        pacified: true,
      });
    }

    // ---- Apply Camera + Subtle Impact Trauma Shake ----
    const shakeAmp = this.shakeTrauma * this.shakeTrauma * 0.34;
    camera.position.set(
      this.camPos.x + Math.sin(totalTime * 52) * shakeAmp,
      this.camPos.y + Math.cos(totalTime * 59) * shakeAmp,
      this.camPos.z,
    );
    camera.lookAt(this.camLook);

    // ---- Practical Shader Accent Light ----
    if (this.state === "GIANT_BOSS" && this.boss.coreExposed > 0.35) {
      STYLE_UNIFORMS.uCharAccentPos.value.set(0, 3.4, GIANT_CENTER_Z + 1.5);
      STYLE_UNIFORMS.uCharAccentCol.value.set("#38bdf8");
      STYLE_UNIFORMS.uCharAccentIntensity.value = 1.35 * this.boss.coreExposed;
    } else if (this.hasCore) {
      STYLE_UNIFORMS.uCharAccentPos.value.set(this.player.pos.x, this.player.pos.y + 1.4, this.player.pos.z);
      STYLE_UNIFORMS.uCharAccentCol.value.set("#38bdf8");
      STYLE_UNIFORMS.uCharAccentIntensity.value = 0.85;
    } else {
      STYLE_UNIFORMS.uCharAccentIntensity.value = 0;
    }

    // ---- Update Hero 2D-in-3D Actor ----
    this.hero.update({
      pos: this.player.pos,
      yaw: this.player.yaw,
      visualRoll: 0,
      gravDir: -1,
      camPos: camera.position,
      mode: heroMode,
      phase: this.player.walkPhase,
      expr: heroExpr,
      squash: this.player.squash,
      tilt: heroMode === "walk" ? walkTilt(this.player.speedRatio) : 0,
      timeSec: totalTime,
      grounded: this.player.grounded,
      hitFlash: this.heroHitFlash > 0 ? Math.min(1, this.heroHitFlash * 4.0) : 0,
    });

    // Held Core visual anchored beside Hero's hand
    if (this.hasCore && this.hero.group.visible) {
      this.heldCoreMesh.visible = true;
      const fx = Math.sin(this.player.yaw);
      const fz = Math.cos(this.player.yaw);
      this.heldCoreMesh.position.set(
        this.player.pos.x + fx * 0.42,
        this.player.pos.y + 1.12,
        this.player.pos.z + fz * 0.42,
      );
      this.heldCoreMesh.rotation.y = totalTime * 3.0;
    } else {
      this.heldCoreMesh.visible = false;
    }

    // Gravity Pulse Protective Shield Sphere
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

    // Directional Crescent Slash Arc VFX (3-hit combo) + Floating Brass Gear Chain Orbs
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

    // ---- Build Level 3 HUD Snapshot ----
    const l3Hud: Level3HudData = {
      state: this.state,
      hudMode,
      checkpoint: this.save.checkpoint,
      playerHp: this.playerHp,
      playerMaxHp: this.playerMaxHp,
      relaysActivated: this.activatedRelays.size,
      relaysTotal: COURTYARD_RELAYS.length,
      ascentTier: getAscentTierForY(this.player.pos.y),
      ascentProgress: Math.max(0, Math.min(1, this.player.pos.y / ASCENT_TOTAL_HEIGHT)),
      bossName,
      bossHp: this.boss.hp,
      bossMaxHp: this.boss.maxHp,
      bossPhase: this.boss.phase,
      bossStaggered: this.boss.action === "staggered" || this.boss.action === "arm_exposed",
      gravityPulseCooldown:
        this.pulseShield.activeSec > 0 ? 1 : Math.min(1, this.pulseShield.cooldownSec / GRAVITY_PULSE_COOLDOWN),
      gravityPulseCooldownSec: Math.max(0, this.pulseShield.cooldownSec),
      gravityPulseActive: this.pulseShield.activeSec > 0,
      gravityPulseActiveSec: Math.max(0, this.pulseShield.activeSec),
      gravityPulseRecommended,
      dodgeCooldown: Math.min(1, this.dodgeCooldown / 0.85),
      attackCooldown: Math.min(1, this.attackCooldown / 0.4),
      hasCore: this.hasCore,
      dialogueSpeaker,
      dialogueText,
      alertPrompt: this.alertPrompt,
      ascentHitsTaken: this.ascentHitsTaken,
      bossRetries: this.bossRetries,
      canSkipCinematic: hudMode === "cinematic",
      outOfHearts: this.outOfHearts,
      outReason: this.outReason,
      outLocationLabel: this.outLocationLabel,
      comboStreak: this.combo.streak,
      comboStep: this.combo.step,
      perfectDodgeActive: this.combo.counterWindowSec > 0,
      readyChainOrbs:
        this.state === "GIANT_BOSS"
          ? countReadyChainOrbs(this.chainOrbs, this.player.pos.x, this.player.pos.z, 9.6)
          : 0,
      activeChainCount: this.combo.activeChainCount,
      popups: this.projectPopups(camera),
    };

    return {
      preset: activePreset,
      focusDist: camera.position.distanceTo(hudMode === "cinematic" ? this.camLook : this.player.pos),
      dofScale: hudMode === "cinematic" ? 0.85 : 0.25,
      hud: {
        activeLevel: 3,
        phase: this.state === "LEVEL3_COMPLETE" ? "complete" : hudMode === "cinematic" ? "cutscene" : "playing",
        objective,
        hint,
        nearbyInteractable: nearbyInter,
        gravDir: -1,
        orbsCollected: this.activatedRelays.size,
        orbsTotal: COURTYARD_RELAYS.length,
        checkpointToast: this.toastText,
        cutsceneSubtitle: subtitle,
        cutsceneProgress:
          this.state === "GIANT_AWAKENING"
            ? Math.min(1, this.stateT / 6.4)
            : this.state === "FINALE_RESTORE"
              ? Math.min(1, this.stateT / 7.0)
              : 0,
        elapsedSec: this.elapsedSec,
        gravityFlips: 0,
        fps: measuredFps,
        level2: null,
        level3: l3Hud,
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

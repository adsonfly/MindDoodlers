import { createHorizon } from "./chapterArt";
/**
 * Real-Time 3D Game Renderer, 70s VO Opening Cutscene, Camera & Physics Loop (`src/game/GameCanvas.tsx`).
 */
import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { applyGraphicsProfileToKit, clearPbrNoiseCache } from "../engine/pbr_kit";
import { PerfAuditTracker } from "../engine/performanceManager";
import { StylePostPipeline } from "../engine/post_pipeline";
import { clearStylizedTextureCache } from "../engine/stylized_kit";
import {
  FramePacer,
  STYLE_PRESETS,
  STYLE_UNIFORMS,
  ThermalResolutionGovernor,
  applyStylePresetToUniforms,
  blendStylePresets,
  markNoInk,
  resolveGraphicsProfile,
  type GraphicsProfile,
  type GraphicsQuality,
  type StylePreset,
} from "../engine/style_core";
import type { BodyMode } from "../engine/toon";
import { sound } from "./audio";
import { GameDoodleActor, HERO_OUTFIT, SHADOW_OUTFIT, applyGraphicsProfileToActors, setCharacterAtlasHooks } from "./character";
import { groundMode, walkTilt } from "./heroMotion";
import { buildLevel1, type Level1SceneRefs } from "./level1";
import { Level1Camera } from "./level1Camera";
import { Level02Controller } from "./level2/Level02Controller";
import type { Level2State } from "./level2/types";
import { Level03Controller } from "./level3/Level03Controller";
import type { Level3State } from "./level3/types";
import { Level04Controller } from "./level4/Level04Controller";
import { Level05Controller } from "./level5/Level05Controller";
import { Level06Controller } from "./level6/Level06Controller";
import { Level07Controller } from "./level7/Level07Controller";
import { Level08Controller } from "./level8/Level08Controller";
import type { Level4State } from "./level4/types";
import { buildOpeningStoryWorld, type OpeningStoryRefs } from "./openingStoryWorld";
import { PHYS, reverseGravity, respawnAtCheckpoint, stepPlayerPhysics } from "./physics";
import { claimRewardedAdHearts, consumeChanceHeart, detectRealMobile, heartsFor, outOfHearts, restartSameLevelWithoutAd } from "./progressStorage";
import type { ActiveLevel, GamePhase, HudSnapshot, InputState, PlayerState } from "./types";

interface GameCanvasProps {
  activeLevel: ActiveLevel;
  phase: GamePhase;
  paused: boolean;
  fpsCap: 30 | 60;
  graphicsQuality: GraphicsQuality;
  onRenderSize: (size: string) => void;
  touchInputRef: React.MutableRefObject<InputState>;
  resetSignal: number;
  startOpeningSignal: number;
  startLevel2Signal: number;
  level2JumpRequest: { state: Level2State; zone?: number; seq: number } | null;
  startLevel3Signal: number;
  level3JumpRequest: { state: Level3State; seq: number } | null;
  startLevel4Signal: number;
  level5Request: {restart:boolean} | null;
  level6Request: {restart:boolean} | null;
  level7Request: {restart:boolean} | null;
  level8Request: {restart:boolean} | null;
  level4JumpRequest: { state: Level4State; biome?: number; seq: number } | null;
  skipCutsceneSignal: number;
  respawnSignal: number;
  reviveAdSignal: number;
  declineAdRestartSignal: number;
  onPhaseChange: (p: GamePhase) => void;
  onActiveLevelChange: (lvl: ActiveLevel) => void;
  onTogglePause: () => void;
  onHudUpdate: (hud: HudSnapshot) => void;
}

const OPENING_DURATION = 70.0;
const CUTSCENE_DURATION = 10.0;

const OPENING_SUBTITLES: [number, number, string][] = [
  [0.0, 5.2, "There was once a world where everything lived in perfect balance."],
  [5.2, 11.4, "The rivers flowed, the forests breathed, and gravity held everything in its place."],
  [11.4, 21.0, "But beneath this peaceful world, something ancient was hiding... a machine."],
  [21.0, 25.0, "For centuries, it remained silent. Until one night..."],
  [25.0, 31.8, "The sky cracked open. Mountains trembled. Rivers rose into the air."],
  [31.8, 36.8, "Pieces of the world started floating toward the clouds."],
  [36.8, 44.6, "From the darkness, a mysterious shadow tried to stop something... nobody knew what."],
  [44.6, 54.8, "Far away, a little doodle woke to a strange blue light that seemed to know his name."],
  [54.8, 65.5, "He didn't know touching this flower could break the world... or that the greatest danger might be himself."],
  [65.5, 70.0, "The Broken World. Your journey begins now."],
];

/** Skip React HUD re-renders when no visible HUD field changed (eliminates 15Hz reconciliation jitter). */
function hasHudChanged(prev: HudSnapshot | null, next: HudSnapshot): boolean {
  if (!prev) return true;
  if (
    prev.activeLevel !== next.activeLevel ||
    prev.hearts !== next.hearts ||
    !!next.level7 ||
    !!next.level8 ||
    !!next.level6?.duel ||
    prev.level6?.movie !== next.level6?.movie ||
    prev.level6?.stage !== next.level6?.stage ||
    prev.level6?.ready !== next.level6?.ready ||
    prev.level6?.flash !== next.level6?.flash ||
    prev.level6?.fade !== next.level6?.fade ||
    prev.level6?.gust !== next.level6?.gust ||
    prev.level6?.hearts !== next.level6?.hearts ||
    prev.level6?.danger !== next.level6?.danger ||
    prev.level6?.secret !== next.level6?.secret ||
    prev.level5?.movie !== next.level5?.movie ||
    prev.level5?.step !== next.level5?.step ||
    prev.level5?.distance !== next.level5?.distance ||
    prev.level5?.ready !== next.level5?.ready ||
    prev.level5?.jump !== next.level5?.jump ||
    prev.level5?.fade !== next.level5?.fade ||
    prev.phase !== next.phase ||
    prev.objective !== next.objective ||
    prev.hint !== next.hint ||
    prev.nearbyInteractable?.id !== next.nearbyInteractable?.id ||
    prev.nearbyInteractable?.label !== next.nearbyInteractable?.label ||
    prev.gravDir !== next.gravDir ||
    prev.orbsCollected !== next.orbsCollected ||
    prev.checkpointToast !== next.checkpointToast ||
    prev.cutsceneSubtitle !== next.cutsceneSubtitle ||
    Math.round((prev.openingTitleAlpha ?? 0) * 20) !== Math.round((next.openingTitleAlpha ?? 0) * 20) ||
    prev.gravityFlips !== next.gravityFlips
  ) {
    return true;
  }
  if (next.phase === "complete" && Math.floor(prev.elapsedSec) !== Math.floor(next.elapsedSec)) {
    return true;
  }
  // Do not miss a short counter window or leave an expired combat popup on screen.
  const before = prev.level2 ?? prev.level3 ?? prev.level4;
  const after = next.level2 ?? next.level3 ?? next.level4;
  if (before?.comboStep !== after?.comboStep || before?.comboStreak !== after?.comboStreak ||
      before?.perfectDodgeActive !== after?.perfectDodgeActive || before?.readyChainOrbs !== after?.readyChainOrbs ||
      before?.activeChainCount !== after?.activeChainCount || before?.popups?.length || after?.popups?.length) return true;
  const a = prev.level2;
  const b = next.level2;
  if (Boolean(a) !== Boolean(b)) return true;
  if (a && b) {
    return (
      a.state !== b.state ||
      a.hudMode !== b.hudMode ||
      a.playerHp !== b.playerHp ||
      a.playerMaxHp !== b.playerMaxHp ||
      a.chaseObstacleIndex !== b.chaseObstacleIndex ||
      Math.round(a.chaseProgress * 100) !== Math.round(b.chaseProgress * 100) ||
      a.chaseSpeed !== b.chaseSpeed ||
      a.checkpoint !== b.checkpoint ||
      a.isDucking !== b.isDucking ||
      a.enemyName !== b.enemyName ||
      Math.round(a.enemyHp) !== Math.round(b.enemyHp) ||
      a.enemyMaxHp !== b.enemyMaxHp ||
      a.enemyPhase !== b.enemyPhase ||
      a.enemyStaggered !== b.enemyStaggered ||
      a.gravityPulseActive !== b.gravityPulseActive ||
      Math.ceil(a.gravityPulseActiveSec) !== Math.ceil(b.gravityPulseActiveSec) ||
      Math.ceil(a.gravityPulseCooldownSec) !== Math.ceil(b.gravityPulseCooldownSec) ||
      a.gravityPulseRecommended !== b.gravityPulseRecommended ||
      Math.round(a.dodgeCooldown * 10) !== Math.round(b.dodgeCooldown * 10) ||
      a.hasCore !== b.hasCore ||
      a.dialogueSpeaker !== b.dialogueSpeaker ||
      a.dialogueText !== b.dialogueText ||
      a.alertPrompt !== b.alertPrompt ||
      a.outOfHearts !== b.outOfHearts ||
      a.outReason !== b.outReason ||
      a.outLocationLabel !== b.outLocationLabel
    );
  }
  const a3 = prev.level3;
  const b3 = next.level3;
  if (Boolean(a3) !== Boolean(b3)) return true;
  if (a3 && b3) {
    return (
      a3.state !== b3.state ||
      a3.hudMode !== b3.hudMode ||
      a3.playerHp !== b3.playerHp ||
      a3.playerMaxHp !== b3.playerMaxHp ||
      a3.relaysActivated !== b3.relaysActivated ||
      a3.ascentTier !== b3.ascentTier ||
      Math.round(a3.ascentProgress * 100) !== Math.round(b3.ascentProgress * 100) ||
      a3.checkpoint !== b3.checkpoint ||
      a3.bossName !== b3.bossName ||
      Math.round(a3.bossHp) !== Math.round(b3.bossHp) ||
      a3.bossMaxHp !== b3.bossMaxHp ||
      a3.bossPhase !== b3.bossPhase ||
      a3.bossStaggered !== b3.bossStaggered ||
      a3.gravityPulseActive !== b3.gravityPulseActive ||
      Math.ceil(a3.gravityPulseActiveSec) !== Math.ceil(b3.gravityPulseActiveSec) ||
      Math.ceil(a3.gravityPulseCooldownSec) !== Math.ceil(b3.gravityPulseCooldownSec) ||
      a3.gravityPulseRecommended !== b3.gravityPulseRecommended ||
      Math.round(a3.dodgeCooldown * 10) !== Math.round(b3.dodgeCooldown * 10) ||
      a3.hasCore !== b3.hasCore ||
      a3.dialogueSpeaker !== b3.dialogueSpeaker ||
      a3.dialogueText !== b3.dialogueText ||
      a3.alertPrompt !== b3.alertPrompt ||
      a3.outOfHearts !== b3.outOfHearts ||
      a3.outReason !== b3.outReason ||
      a3.outLocationLabel !== b3.outLocationLabel
    );
  }
  const a4 = prev.level4;
  const b4 = next.level4;
  if (Boolean(a4) !== Boolean(b4)) return true;
  if (a4 && b4) {
    return (
      a4.state !== b4.state ||
      Math.floor((prev.cutsceneProgress??0)*100)!==Math.floor((next.cutsceneProgress??0)*100) ||
      a4.hudMode !== b4.hudMode ||
      a4.playerHp !== b4.playerHp ||
      a4.playerMaxHp !== b4.playerMaxHp ||
      a4.gravDir !== b4.gravDir ||
      a4.beaconsActivated !== b4.beaconsActivated ||
      a4.biomeIndex !== b4.biomeIndex ||
      Math.floor(a4.chaseTimeSec) !== Math.floor(b4.chaseTimeSec) ||
      a4.shardsCollected !== b4.shardsCollected ||
      Math.round(a4.giantGapM * 2) !== Math.round(b4.giantGapM * 2) ||
      a4.pendingTurnDir !== b4.pendingTurnDir ||
      a4.popups?.at(-1)?.id !== b4.popups?.at(-1)?.id ||
      a4.trapPromptActive !== b4.trapPromptActive ||
      a4.trapStage !== b4.trapStage ||
      a4.powerupActive !== b4.powerupActive ||
      a4.ogrePortraitUrl !== b4.ogrePortraitUrl ||
      a4.altarSealBroken !== b4.altarSealBroken ||
      a4.altarDiamondPlaced !== b4.altarDiamondPlaced ||
      a4.smashWave !== b4.smashWave ||
      a4.smashCrystalsLeft !== b4.smashCrystalsLeft ||
      a4.clonesActive !== b4.clonesActive ||
      a4.checkpoint !== b4.checkpoint ||
      a4.bossName !== b4.bossName ||
      Math.round(a4.bossHp) !== Math.round(b4.bossHp) ||
      a4.bossPhase !== b4.bossPhase ||
      a4.bossStaggered !== b4.bossStaggered ||
      a4.bossShielded !== b4.bossShielded ||
      a4.gravityPulseActive !== b4.gravityPulseActive ||
      Math.ceil(a4.gravityPulseActiveSec) !== Math.ceil(b4.gravityPulseActiveSec) ||
      Math.ceil(a4.gravityPulseCooldownSec) !== Math.ceil(b4.gravityPulseCooldownSec) ||
      a4.gravityPulseRecommended !== b4.gravityPulseRecommended ||
      Math.round(a4.dodgeCooldown * 10) !== Math.round(b4.dodgeCooldown * 10) ||
      a4.comboStreak !== b4.comboStreak ||
      a4.comboStep !== b4.comboStep ||
      a4.perfectDodgeActive !== b4.perfectDodgeActive ||
      a4.readyChainOrbs !== b4.readyChainOrbs ||
      a4.activeChainCount !== b4.activeChainCount ||
      (a4.popups?.length ?? 0) !== (b4.popups?.length ?? 0) ||
      a4.dialogueSpeaker !== b4.dialogueSpeaker ||
      a4.dialogueText !== b4.dialogueText ||
      a4.alertPrompt !== b4.alertPrompt ||
      a4.outOfHearts !== b4.outOfHearts ||
      a4.outReason !== b4.outReason ||
      a4.outLocationLabel !== b4.outLocationLabel
    );
  }
  return false;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  activeLevel,
  phase,
  paused,
  fpsCap,
  graphicsQuality,
  onRenderSize,
  touchInputRef,
  resetSignal,
  startOpeningSignal,
  startLevel2Signal,
  level2JumpRequest,
  startLevel3Signal,
  level3JumpRequest,
  startLevel4Signal,
  level5Request,
  level6Request,
  level7Request,
  level8Request,
  level4JumpRequest,
  skipCutsceneSignal,
  respawnSignal,
  reviveAdSignal,
  declineAdRestartSignal,
  onPhaseChange,
  onActiveLevelChange,
  onTogglePause,
  onHudUpdate,
}) => {
  // Wake the renderer on a menu action, not continuously behind an opaque screen.
  const wake = useRef<(() => void) | null>(null);
  useEffect(() => { wake.current?.(); }, [phase, paused, activeLevel, reviveAdSignal, declineAdRestartSignal]);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeLevelRef = useRef<ActiveLevel>(activeLevel);
  const phaseRef = useRef<GamePhase>(phase);
  const pausedRef = useRef<boolean>(paused);
  const fpsCapRef = useRef<30 | 60>(fpsCap);
  const graphicsQualityRef = useRef<GraphicsQuality>(graphicsQuality);
  const onPhaseChangeRef = useRef(onPhaseChange);
  const onActiveLevelChangeRef = useRef(onActiveLevelChange);
  const onTogglePauseRef = useRef(onTogglePause);
  const onHudUpdateRef = useRef(onHudUpdate);
  activeLevelRef.current = activeLevel;
  phaseRef.current = phase;
  pausedRef.current = paused;
  fpsCapRef.current = fpsCap;
  graphicsQualityRef.current = graphicsQuality;
  onPhaseChangeRef.current = onPhaseChange;
  onActiveLevelChangeRef.current = onActiveLevelChange;
  onTogglePauseRef.current = onTogglePause;
  onHudUpdateRef.current = onHudUpdate;

  const actionsRef = useRef<{
    resetGame: () => void;
    startOpening: () => void;
    startLevel2: () => void;
    jumpLevel2: (st: Level2State, zone?: number) => void;
    startLevel3: () => void;
    jumpLevel3: (st: Level3State) => void;
    startLevel4: () => void;
    startLevel5: (restart:boolean) => void;
    startLevel6: (restart:boolean) => void;
    startLevel7: (restart:boolean) => void;
    startLevel8: (restart:boolean) => void;
    jumpLevel4: (st: Level4State, biome?: number) => void;
    skipCutscene: () => void;
    respawn: () => void;
    reviveWithAd: () => void;
    declineAdRestart: () => void;
    applyGraphicsQuality: (q: GraphicsQuality) => void;
  } | null>(null);

  useEffect(() => {
    actionsRef.current?.applyGraphicsQuality(graphicsQuality);
  }, [graphicsQuality]);

  useEffect(() => {
    if (resetSignal > 0) actionsRef.current?.resetGame();
  }, [resetSignal]);

  useEffect(() => {
    if (startOpeningSignal > 0) actionsRef.current?.startOpening();
  }, [startOpeningSignal]);

  useEffect(() => {
    if (startLevel2Signal > 0) actionsRef.current?.startLevel2();
  }, [startLevel2Signal]);

  useEffect(() => {
    if (level2JumpRequest && level2JumpRequest.seq > 0) {
      actionsRef.current?.jumpLevel2(level2JumpRequest.state, level2JumpRequest.zone);
    }
  }, [level2JumpRequest]);

  useEffect(() => {
    if (startLevel3Signal > 0) actionsRef.current?.startLevel3();
  }, [startLevel3Signal]);

  useEffect(() => {
    if (level3JumpRequest && level3JumpRequest.seq > 0) {
      actionsRef.current?.jumpLevel3(level3JumpRequest.state);
    }
  }, [level3JumpRequest]);

  useEffect(() => {
    if (startLevel4Signal > 0) actionsRef.current?.startLevel4();
  }, [startLevel4Signal]);

  useEffect(() => {
    if (level5Request) actionsRef.current?.startLevel5(level5Request.restart);
  }, [level5Request]);
  useEffect(() => {
    if (level6Request) actionsRef.current?.startLevel6(level6Request.restart);
  }, [level6Request]);
  useEffect(() => {
    if (level7Request) actionsRef.current?.startLevel7(level7Request.restart);
  }, [level7Request]);
  useEffect(() => {
    if (level8Request) actionsRef.current?.startLevel8(level8Request.restart);
  }, [level8Request]);

  useEffect(() => {
    if (level4JumpRequest && level4JumpRequest.seq > 0) {
      actionsRef.current?.jumpLevel4(level4JumpRequest.state, level4JumpRequest.biome);
    }
  }, [level4JumpRequest]);

  useEffect(() => {
    if (skipCutsceneSignal > 0) actionsRef.current?.skipCutscene();
  }, [skipCutsceneSignal]);

  useEffect(() => {
    if (respawnSignal > 0) actionsRef.current?.respawn();
  }, [respawnSignal]);

  useEffect(() => {
    if (reviveAdSignal > 0) actionsRef.current?.reviveWithAd();
  }, [reviveAdSignal]);

  useEffect(() => {
    if (declineAdRestartSignal > 0) actionsRef.current?.declineAdRestart();
  }, [declineAdRestartSignal]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // ---- 1. WebGLRenderer (mobile-thermal + preview-smooth tuned) ----
    const isMobile = detectRealMobile();
    const isSoftwareGl = (() => {
      const probeCanvas = document.createElement("canvas");
      const gl = probeCanvas.getContext("webgl2");
      if (!gl) return true;
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) ?? "");
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();
    const profileFor = (quality: GraphicsQuality) => resolveGraphicsProfile({
      quality, isMobile, isSoftwareGl,
      devicePixelRatio: window.devicePixelRatio || 1,
      viewportWidth: container.clientWidth,
      viewportHeight: container.clientHeight,
    });
    const initialProfile = profileFor(graphicsQualityRef.current);
    applyGraphicsProfileToKit(initialProfile);
    applyGraphicsProfileToActors(initialProfile);
    let basePixelRatio = initialProfile.pixelRatio;
    const governorFor = (quality: GraphicsQuality) => new ThermalResolutionGovernor({
      targetFps: fpsCapRef.current,
      minScale: !isMobile || quality === "low" ? 0.65 : quality === "medium" ? 0.8 : 2 / 3,
    });
    let thermalGov = governorFor(initialProfile.quality);
    const perfAudit = new PerfAuditTracker(180);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isMobile && !isSoftwareGl && initialProfile.quality === "high",
      powerPreference: "high-performance",
      stencil: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const sizeCanvas = (ratio: number) => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      renderer.setDrawingBufferSize(w, h, ratio);
      const gl = renderer.getContext();
      onRenderSize(`${gl.drawingBufferWidth} × ${gl.drawingBufferHeight}`);
    };
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    sizeCanvas(basePixelRatio);
    renderer.shadowMap.enabled = initialProfile.shadows;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = initialProfile.directRender ? 1.12 : 1.05;
    renderer.domElement.dataset.testid = "game-canvas";
    container.appendChild(renderer.domElement);
    setCharacterAtlasHooks({
      initTexture: (tex) => renderer.initTexture(tex),
      uploadTile: (srcTex, dstTex, dstX, dstY) => {
        renderer.copyTextureToTexture(srcTex, dstTex, null, new THREE.Vector2(dstX, dstY));
      },
      maxTextureSize: renderer.capabilities.maxTextureSize || 2048,
    });
    (window as unknown as Record<string, unknown>).__renderStats = () => ({
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      pixelRatio: renderer.getPixelRatio(),
    });
    (window as unknown as Record<string, unknown>).__perfAudit = () => {
      const l2Metrics = level2Ctrl ? level2Ctrl.getPerfMetrics() : null;
      const l3Metrics = level3Ctrl ? level3Ctrl.getPerfMetrics() : null;
      return perfAudit.snapshot({
        targetFps: fpsCapRef.current,
        quality: graphicsQualityRef.current,
        pixelRatio: renderer.getPixelRatio(),
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        mountedObstacles: l2Metrics?.mountedObstacles ?? l3Metrics?.mountedObstacles ?? 0,
      });
    };

    const postPipeline = new StylePostPipeline(
      renderer,
      container.clientWidth,
      Math.max(1, container.clientHeight),
      initialProfile.tier,
      initialProfile.postScale,
    );

    // Resize before drawing. Changing canvas dimensions after a render clears
    // the frame, and stale offscreen targets would upscale a lower-res scene.
    const adaptResolution = (dtMs: number) => {
      if (isSoftwareGl) return;
      thermalGov.setTargetFps(fpsCapRef.current);
      const scale = thermalGov.sampleFrame(dtMs);
      if (scale === null) return;
      sizeCanvas(basePixelRatio * scale);
      postPipeline.resize(container.clientWidth, container.clientHeight);
    };

    const scene = new THREE.Scene();
    let envRT: THREE.WebGLRenderTarget | null = null;
    const syncSceneEnvironment = (p: GraphicsProfile) => {
      const needsEnv = !(isMobile && p.quality === "low") && p.envIntensity > 0;
      if (needsEnv && !envRT) {
        const pmrem = new THREE.PMREMGenerator(renderer);
        envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
        pmrem.dispose();
      }
      scene.environment = needsEnv && envRT ? envRT.texture : null;
      scene.environmentIntensity = needsEnv ? p.envIntensity : 0;
    };
    syncSceneEnvironment(initialProfile);

    const dayPreset = STYLE_PRESETS.day;
    applyStylePresetToUniforms(dayPreset);

    const fog = new THREE.Fog(dayPreset.fogCol, dayPreset.fogNear, dayPreset.fogFar);
    const storyFog = new THREE.FogExp2(0xcce6f7, 0.011);
    const undergroundBg = new THREE.Color("#141016");
    scene.fog = fog;

    const skyMat = createHorizon();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(280, 20, 12), skyMat);
    markNoInk(sky);
    scene.add(sky);

    const hemi = new THREE.HemisphereLight(dayPreset.hemiSky, dayPreset.hemiGround, dayPreset.hemiIntensity);
    const sun = new THREE.DirectionalLight(dayPreset.sunCol, dayPreset.sunIntensity);
    sun.castShadow = initialProfile.shadows;
    sun.shadow.mapSize.set(initialProfile.shadowMapSize, initialProfile.shadowMapSize);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 75;
    sun.shadow.camera.left = -22;
    sun.shadow.camera.right = 22;
    sun.shadow.camera.top = 22;
    sun.shadow.camera.bottom = -22;
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.032;
    sun.shadow.radius = 2.1;
    // A cool light from behind separates the player and props from the sky.
    // Parenting it to the hemisphere light also disables it for the story rig.
    const backLight = new THREE.DirectionalLight(dayPreset.rimCol, .68);
    backLight.position.set(-6, 4, -8);
    hemi.add(backLight);
    scene.add(hemi, sun, sun.target);

    const camera = new THREE.PerspectiveCamera(48, container.clientWidth / Math.max(1, container.clientHeight), 0.2, 400);

    // Live Graphics Quality switcher (reconfigures pixelRatio, shadows, post targets, and character VRAM on the fly!)
    const applyGraphicsQuality = (q: GraphicsQuality, forceActorReset = false) => {
      const p = profileFor(q);
      applyGraphicsProfileToKit(p);
      applyGraphicsProfileToActors(p, forceActorReset);
      basePixelRatio = p.pixelRatio;
      thermalGov = governorFor(q);
      frozenRendered = false;
      sizeCanvas(basePixelRatio);
      renderer.shadowMap.enabled = p.shadows;
      sun.castShadow = p.shadows;
      if (sun.shadow.mapSize.width !== p.shadowMapSize) {
        sun.shadow.mapSize.set(p.shadowMapSize, p.shadowMapSize);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
      }
      renderer.toneMappingExposure = p.directRender ? 1.12 : 1.05;
      syncSceneEnvironment(p);
      postPipeline.setTier(p.tier, container.clientWidth, Math.max(1, container.clientHeight), p.postScale);
    };

    // ---- 2. Lazy Level 1, Level 2 & Opening Story World (only active chapter stays resident in VRAM!) ----
    let level: Level1SceneRefs | null = null;
    const ensureLevel1 = (): Level1SceneRefs => {
      if (!level) {
        level = buildLevel1();
        scene.add(level.root);
        if (!isSoftwareGl) renderer.compile(scene, camera);
      }
      return level;
    };
    const releaseLevel1 = () => {
      if (level) {
        scene.remove(level.root);
        level.dispose();
        level = null;
      }
    };

    let storyWorld: OpeningStoryRefs | null = null;
    const ensureStoryWorld = (): OpeningStoryRefs => {
      if (!storyWorld) {
        storyWorld = buildOpeningStoryWorld();
        storyWorld.root.visible = false;
        scene.add(storyWorld.root);
        if (!isSoftwareGl) renderer.compile(scene, camera);
      }
      return storyWorld;
    };
    const releaseStoryWorld = () => {
      if (storyWorld) {
        scene.remove(storyWorld.root);
        storyWorld.dispose();
        storyWorld = null;
      }
    };

    let level2Ctrl: Level02Controller | null = null;
    const ensureLevel2 = (): Level02Controller => {
      if (!level2Ctrl) {
        level2Ctrl = new Level02Controller({
          onWorldBuilt: () => {
            if (!isSoftwareGl) renderer.compile(scene, camera);
          },
        });
        level2Ctrl.root.visible = false;
        scene.add(level2Ctrl.root);
        if (!isSoftwareGl) renderer.compile(scene, camera);
      }
      return level2Ctrl;
    };
    const releaseLevel2 = () => {
      if (level2Ctrl) {
        scene.remove(level2Ctrl.root);
        level2Ctrl.dispose();
        level2Ctrl = null;
      }
    };

    let level3Ctrl: Level03Controller | null = null;
    const ensureLevel3 = (): Level03Controller => {
      if (!level3Ctrl) {
        level3Ctrl = new Level03Controller({
          onWorldBuilt: () => {
            if (!isSoftwareGl) renderer.compile(scene, camera);
          },
        });
        level3Ctrl.root.visible = false;
        scene.add(level3Ctrl.root);
        if (!isSoftwareGl) renderer.compile(scene, camera);
      }
      return level3Ctrl;
    };
    const releaseLevel3 = () => {
      if (level3Ctrl) {
        scene.remove(level3Ctrl.root);
        level3Ctrl.dispose();
        level3Ctrl = null;
      }
    };

    let level5Ctrl: Level05Controller | null = null;
    const releaseLevel5 = () => {
      if (!level5Ctrl) return;
      scene.remove(level5Ctrl.root);
      level5Ctrl.dispose();
      level5Ctrl = null;
    };
    const ensureLevel5 = (restart=false) => {
      if (!level5Ctrl) {
        level5Ctrl = new Level05Controller(restart,container);
        scene.add(level5Ctrl.root);
      }
      return level5Ctrl;
    };
    let level6Ctrl: Level06Controller | null = null;
    const releaseLevel6 = () => {
      if (!level6Ctrl) return;
      scene.remove(level6Ctrl.root);
      level6Ctrl.dispose();
      level6Ctrl = null;
    };
    const ensureLevel6 = (restart=false) => {
      if (!level6Ctrl) {
        level6Ctrl = new Level06Controller(restart,container);
        scene.add(level6Ctrl.root);
      }
      return level6Ctrl;
    };
    let level7Ctrl: Level07Controller | null = null;
    const releaseLevel7 = () => {
      if (!level7Ctrl) return;
      scene.remove(level7Ctrl.root);
      level7Ctrl.dispose();
      level7Ctrl = null;
    };
    const ensureLevel7 = (restart=false) => {
      if (!level7Ctrl) {
        level7Ctrl = new Level07Controller(restart);
        scene.add(level7Ctrl.root);
      }
      return level7Ctrl;
    };

    let level8Ctrl: Level08Controller | null = null;
    const releaseLevel8 = () => {
      if (!level8Ctrl) return;
      scene.remove(level8Ctrl.root);
      level8Ctrl.dispose();
      level8Ctrl = null;
    };
    const ensureLevel8 = (restart=false) => {
      if (!level8Ctrl) {
        level8Ctrl = new Level08Controller(restart);
        scene.add(level8Ctrl.root);
      }
      return level8Ctrl;
    };

    let level4Ctrl: Level04Controller | null = null;
    const ensureLevel4 = (): Level04Controller => {
      if (!level4Ctrl) {
        level4Ctrl = new Level04Controller({
          onWorldBuilt: () => {
            if (!isSoftwareGl) renderer.compile(scene, camera);
          },
        });
        level4Ctrl.root.visible = false;
        scene.add(level4Ctrl.root);
        if (!isSoftwareGl) renderer.compile(scene, camera);
      }
      return level4Ctrl;
    };
    const releaseLevel4 = () => {
      if (level4Ctrl) {
        scene.remove(level4Ctrl.root);
        level4Ctrl.dispose();
        level4Ctrl = null;
      }
    };

    const hero = new GameDoodleActor(HERO_OUTFIT, { scale: 1.0, seed: 7 });
    scene.add(hero.group);

    const shadowWatcher = new GameDoodleActor(SHADOW_OUTFIT, { scale: 1.02, seed: 19, isNpc: true });
    shadowWatcher.group.visible = false;
    scene.add(shadowWatcher.group);

    // Honor URL deep-links (?level=2|3|4, ?level2At=..., ?level3At=..., ?level4At=RIFT_ISLES|SMASH_ARENA|ARCHITECT_INTRO|ARCHITECT_BOSS|WORLD_REBORN|LEVEL4_COMPLETE)
    const qs = new URLSearchParams(window.location.search);
    const level2AtParam = qs.get("level2At") as Level2State | null;
    const level2ZoneParam = qs.get("zone") ? Number(qs.get("zone")) : undefined;
    const level2SeekT = qs.get("t") !== null ? Number(qs.get("t")) : undefined;
    const level2NearWell = qs.get("nearWell") === "1";
    const level2OutOfHearts = qs.get("outOfHearts") === "1";
    const level3AtParam = qs.get("level3At") as Level3State | null;
    const level4AtParam = qs.get("level4At") as Level4State | null;
    const level4BiomeParam = qs.get("level4Biome") !== null ? Number(qs.get("level4Biome")) : undefined;
    const bootLevel4 = qs.get("level") === "4" || Boolean(level4AtParam);
    const bootLevel3 = !bootLevel4 && (qs.get("level") === "3" || Boolean(level3AtParam));
    const bootLevel2 = !bootLevel4 && !bootLevel3 && (qs.get("level") === "2" || Boolean(level2AtParam));
    if (qs.get("level")==="8") {
      ensureLevel8();
      hero.group.visible=false;
    } else if (qs.get("level")==="7") {
      ensureLevel7();
      hero.group.visible=false;
    } else if (qs.get("level")==="6") {
      ensureLevel6();
      hero.group.visible=false;
    } else if (qs.get("level")==="5") {
      ensureLevel5();
      hero.group.visible=false;
    } else if (bootLevel4) {
      const l4 = ensureLevel4();
      l4.root.visible = true;
      hero.group.visible = false;
      if (level4AtParam) {
        l4.enterState(level4AtParam, { outOfHearts: level2OutOfHearts, biome: level4BiomeParam });
      } else {
        l4.startFresh();
      }
    } else if (bootLevel3) {
      const l3 = ensureLevel3();
      l3.root.visible = true;
      hero.group.visible = false;
      if (level3AtParam) {
        l3.enterState(level3AtParam, { outOfHearts: level2OutOfHearts });
      } else {
        l3.startFresh();
      }
    } else if (bootLevel2) {
      const l2 = ensureLevel2();
      l2.root.visible = true;
      hero.group.visible = false;
      if (level2AtParam) {
        l2.enterState(level2AtParam, {
          zone: level2ZoneParam,
          seekT: Number.isFinite(level2SeekT) ? level2SeekT : undefined,
          nearWell: level2NearWell,
          outOfHearts: level2OutOfHearts,
        });
      } else {
        l2.startFresh();
      }
    } else if (phaseRef.current !== "title") {
      ensureLevel1();
    }

    // Opening Voiceover Audio Player (lazy-loaded so idle memory stays low on mobile)
    const voAudio = new Audio("/audio/opening_vo.mp3");
    voAudio.preload = "none";

    // ---- 3. Game State ----
    const player: PlayerState = {
      pos: new THREE.Vector3(0, 0, 12.2),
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
      checkpointId: "cp_spawn",
    };

    let camYaw = 0;
    let camPitch = 0.3;
    const camPos = new THREE.Vector3(0, 3.2, 17.2);
    const camLook = new THREE.Vector3(0, 1.2, 12.2);

    let elapsedSec = 0;
    let gravityFlips = 0;
    let pulseAge = -1;
    let launchGuideTimer = 0;
    let openingT = 0;
    const storyAtParam = new URLSearchParams(window.location.search).get("storyAt");
    const lockedStoryAt = storyAtParam !== null && Number.isFinite(Number(storyAtParam)) ? Number(storyAtParam) : null;
    const playAtParam = new URLSearchParams(window.location.search).get("playAt");
    if (playAtParam === "flower") {
      player.pos.set(-1.3, 0, 4.1);
      camPos.set(-1.3, 2.8, 9.2);
    } else if (playAtParam === "inverted") {
      player.pos.set(0, 6.2, 0.2);
      player.gravDir = 1;
      player.visualRoll = Math.PI;
      camPos.set(0, 4.8, 5.6);
    } else if (playAtParam === "tower") {
      player.pos.set(0, 0, -12.1);
      camPos.set(0, 2.8, -7.0);
    }
    let forestHearts = heartsFor(1);
    let cutsceneT = 0;
    let toastText: string | null = null;
    let toastTimer = 0;

    const showToast = (txt: string, sec = 2.0) => {
      toastText = txt;
      toastTimer = sec;
    };

    const resetWorldEntities = () => {
      forestHearts = heartsFor(1);
      player.pos.set(0, 0, 12.2);
      player.vel.set(0, 0, 0);
      player.yaw = Math.PI;
      player.gravDir = -1;
      player.visualRoll = 0;
      player.grounded = true;
      player.expr = "neutral";
      player.exprTimer = player.walkPhase = player.speedRatio = player.jumpBufferTimer = player.squash = 0;
      player.coyoteTimer = PHYS.coyoteTime;
      camPos.set(0, 3, 17.2);
      camLook.set(0, 1.2, 12.2);
      player.checkpointId = "cp_spawn";
      camYaw = 0;
      camPitch = 0.3;
      elapsedSec = 0;
      gravityFlips = 0;
      pulseAge = -1;
      launchGuideTimer = 0;
      cutsceneT = 0;
      toastText = null;
      shadowWatcher.group.visible = false;
      if (level) {
        level.orbs.forEach((o) => (o.collected = false));
        level.interactables.forEach((it) => (it.activated = false));
      }
    };

    let invertedMoodBlend = 0;
    let activePreset: StylePreset = STYLE_PRESETS.day;
    let lastAppliedPreset: StylePreset | null = STYLE_PRESETS.day;
    let lastMoodBlend = 0;
    let lastForestPreset = STYLE_PRESETS.day;
    let frozenRendered = false;

    const applyPresetToScene = (p: StylePreset) => {
      activePreset = p;
      if (p === lastAppliedPreset) return;
      lastAppliedPreset = p;
      applyStylePresetToUniforms(p);
      for (let i = 0; i < 5; i++) {
        (skyMat.uniforms[`c${i}`].value as THREE.Color).set(p.skyStops[i]);
      }
      fog.color.set(p.fogCol);
      fog.near = p.fogNear;
      fog.far = p.fogFar;
      hemi.color.set(p.hemiSky);
      hemi.groundColor.set(p.hemiGround);
      hemi.intensity = p.hemiIntensity;
      backLight.color.set(p.rimCol);
      backLight.intensity = .38 + p.rimStrength * 1.35;
      sun.color.set(p.sunCol);
      sun.intensity = p.sunIntensity;
    };

    const applyGameplayMood = (invBlend: number) => {
      const k = Math.max(0, Math.min(1, invBlend));
      if (lastForestPreset === activePreset && Math.abs(k - lastMoodBlend) < 0.004) return;
      lastMoodBlend = k;
      const p =
        k <= 0.005
          ? STYLE_PRESETS.day
          : k >= 0.995
            ? STYLE_PRESETS.inverted
            : blendStylePresets(STYLE_PRESETS.day, STYLE_PRESETS.inverted, k);
      lastForestPreset = p;
      applyPresetToScene(p);
    };

    const setDayMood = (blend: number) => applyGameplayMood(blend);

    const stopVo = () => {
      voAudio.pause();
      voAudio.currentTime = 0;
    };

    const restoreGameplayAtmosphere = () => {
      sky.visible = true;
      hemi.visible = true;
      sun.visible = true;
      scene.fog = fog;
      scene.background = null;
      if (Math.abs(camera.fov - 48) > 0.05) {
        camera.fov = 48;
        camera.updateProjectionMatrix();
      }
    };

    const resetGame = () => {
      stopVo();
      releaseLevel2();
      releaseLevel3();
      releaseLevel4();
      releaseStoryWorld();
      const lv = ensureLevel1();
      lv.root.visible = true;
      hero.group.visible = true;
      restoreGameplayAtmosphere();
      setDayMood(0);
      resetWorldEntities();
      activeLevelRef.current = 1;
      onActiveLevelChangeRef.current(1);
      onPhaseChangeRef.current("playing");
    };

    const startOpening = () => {
      releaseLevel2();
      releaseLevel3();
      releaseLevel4();
      const sw = ensureStoryWorld();
      const lv = ensureLevel1();
      sw.root.visible = true;
      lv.root.visible = false;
      if (!isSoftwareGl) renderer.compile(scene, camera);
      resetWorldEntities();
      activeLevelRef.current = 1;
      onActiveLevelChangeRef.current(1);
      openingT = 0.001;
      voAudio.currentTime = 0;
      voAudio.muted = sound.isMuted();
      void voAudio.play().catch(() => undefined);
      onPhaseChangeRef.current("opening");
    };

    const startLevel2 = () => {
      stopVo();
      releaseStoryWorld();
      releaseLevel1();
      releaseLevel3();
      releaseLevel4();
      hero.group.visible = false;
      shadowWatcher.group.visible = false;
      restoreGameplayAtmosphere();
      const l2 = ensureLevel2();
      l2.root.visible = true;
      l2.startFresh();
      if (!isSoftwareGl) renderer.compile(scene, camera);
      activeLevelRef.current = 2;
      onActiveLevelChangeRef.current(2);
      onPhaseChangeRef.current("playing");
    };

    const jumpLevel2 = (st: Level2State, zone?: number) => {
      stopVo();
      releaseStoryWorld();
      releaseLevel1();
      releaseLevel3();
      releaseLevel4();
      hero.group.visible = false;
      shadowWatcher.group.visible = false;
      restoreGameplayAtmosphere();
      const l2 = ensureLevel2();
      l2.root.visible = true;
      l2.enterState(st, { zone });
      if (!isSoftwareGl) renderer.compile(scene, camera);
      activeLevelRef.current = 2;
      onActiveLevelChangeRef.current(2);
      onPhaseChangeRef.current(st === "LEVEL2_COMPLETE" ? "complete" : "playing");
    };

    const startLevel3 = () => {
      stopVo();
      releaseStoryWorld();
      releaseLevel1();
      releaseLevel2();
      releaseLevel4();
      hero.group.visible = false;
      shadowWatcher.group.visible = false;
      restoreGameplayAtmosphere();
      const l3 = ensureLevel3();
      l3.root.visible = true;
      l3.startFresh();
      if (!isSoftwareGl) renderer.compile(scene, camera);
      activeLevelRef.current = 3;
      onActiveLevelChangeRef.current(3);
      onPhaseChangeRef.current("playing");
    };

    const jumpLevel3 = (st: Level3State) => {
      stopVo();
      releaseStoryWorld();
      releaseLevel1();
      releaseLevel2();
      releaseLevel4();
      hero.group.visible = false;
      shadowWatcher.group.visible = false;
      restoreGameplayAtmosphere();
      const l3 = ensureLevel3();
      l3.root.visible = true;
      l3.enterState(st);
      if (!isSoftwareGl) renderer.compile(scene, camera);
      activeLevelRef.current = 3;
      onActiveLevelChangeRef.current(3);
      onPhaseChangeRef.current(
        st === "LEVEL3_COMPLETE"
          ? "complete"
          : st === "GIANT_AWAKENING" || st === "FINALE_RESTORE"
            ? "cutscene"
            : "playing",
      );
    };

    const startLevel5 = (restart:boolean) => {
      stopVo();
      releaseStoryWorld();
      releaseLevel1();
      releaseLevel2();
      releaseLevel3();
      releaseLevel4();
      releaseLevel5();
      hero.group.visible=false;
      shadowWatcher.group.visible=false;
      restoreGameplayAtmosphere();
      const l5=ensureLevel5(restart);
      activeLevelRef.current=5;
      onActiveLevelChangeRef.current(5);
      onPhaseChangeRef.current(l5.run.movie ? "cutscene" : "playing");
    };
    const startLevel6 = (restart:boolean) => {
      stopVo();
      releaseStoryWorld();
      releaseLevel1();
      releaseLevel2();
      releaseLevel3();
      releaseLevel4();
      releaseLevel6();
      hero.group.visible=false;
      shadowWatcher.group.visible=false;
      restoreGameplayAtmosphere();
      const l6=ensureLevel6(restart);
      activeLevelRef.current=6;
      onActiveLevelChangeRef.current(6);
      onPhaseChangeRef.current(l6.flight.movie ? "cutscene" : "playing");
    };
    const startLevel7 = (restart:boolean) => {
      stopVo();
      releaseStoryWorld();
      releaseLevel1();
      releaseLevel2();
      releaseLevel3();
      releaseLevel4();
      releaseLevel5();
      releaseLevel6();
      releaseLevel7();
      hero.group.visible=false;
      shadowWatcher.group.visible=false;
      restoreGameplayAtmosphere();
      const l7=ensureLevel7(restart);
      activeLevelRef.current=7;
      onActiveLevelChangeRef.current(7);
      onPhaseChangeRef.current(l7.run.movie ? "cutscene" : "playing");
    };

    const startLevel8 = (restart:boolean) => {
      stopVo();
      releaseStoryWorld();
      releaseLevel1();
      releaseLevel2();
      releaseLevel3();
      releaseLevel4();
      releaseLevel5();
      releaseLevel6();
      releaseLevel7();
      releaseLevel8();
      hero.group.visible=false;
      shadowWatcher.group.visible=false;
      restoreGameplayAtmosphere();
      const l8=ensureLevel8(restart);
      activeLevelRef.current=8;
      onActiveLevelChangeRef.current(8);
      onPhaseChangeRef.current(l8.run.movie ? "cutscene" : "playing");
    };

    const startLevel4 = () => {
      stopVo();
      releaseStoryWorld();
      releaseLevel1();
      releaseLevel2();
      releaseLevel3();
      hero.group.visible = false;
      shadowWatcher.group.visible = false;
      restoreGameplayAtmosphere();
      const l4 = ensureLevel4();
      l4.root.visible = true;
      l4.startFresh();
      if (!isSoftwareGl) renderer.compile(scene, camera);
      activeLevelRef.current = 4;
      onActiveLevelChangeRef.current(4);
      onPhaseChangeRef.current("playing");
    };

    const jumpLevel4 = (st: Level4State, biome?: number) => {
      stopVo();
      releaseStoryWorld();
      releaseLevel1();
      releaseLevel2();
      releaseLevel3();
      hero.group.visible = false;
      shadowWatcher.group.visible = false;
      restoreGameplayAtmosphere();
      const l4 = ensureLevel4();
      l4.root.visible = true;
      l4.enterState(st, { biome });
      if (!isSoftwareGl) renderer.compile(scene, camera);
      activeLevelRef.current = 4;
      onActiveLevelChangeRef.current(4);
      onPhaseChangeRef.current(
        st === "LEVEL4_COMPLETE"
          ? "complete"
          : st === "CAVE_HEIST" || st === "WORLD_REBORN"
            ? "cutscene"
            : "playing",
      );
    };

    const triggerRespawn = () => {
      if (activeLevelRef.current===5 && level5Ctrl) {
        level5Ctrl.respawnAtCheckpoint();
        return;
      }
      if (activeLevelRef.current===6 && level6Ctrl) {
        level6Ctrl.respawnAtCheckpoint();
        return;
      }
      if (activeLevelRef.current===7 && level7Ctrl) {
        level7Ctrl.respawnAtCheckpoint();
        return;
      }
      if (activeLevelRef.current===8 && level8Ctrl) {
        level8Ctrl.respawnAtCheckpoint();
        return;
      }
      if (activeLevelRef.current === 4 && level4Ctrl) {
        level4Ctrl.respawnAtCheckpoint();
        sound.playCheckpoint();
        return;
      }
      if (activeLevelRef.current === 3 && level3Ctrl) {
        level3Ctrl.respawnAtCheckpoint();
        sound.playCheckpoint();
        return;
      }
      if (activeLevelRef.current === 2 && level2Ctrl) {
        level2Ctrl.respawnAtLatestCheckpoint();
        sound.playCheckpoint();
        return;
      }
      const lv = ensureLevel1();
      const cp = lv.checkpoints.find((c) => c.id === player.checkpointId) ?? lv.checkpoints[0];
      respawnAtCheckpoint(player, cp);
      launchGuideTimer = 0;
      camYaw = 0;
      camPitch = .3;
      camPos.copy(player.pos).add(new THREE.Vector3(0, 3, 5));
      camLook.copy(player.pos).y += 1.2;
      sound.playCheckpoint();
      showToast(`Checkpoint: ${cp.label}`, 1.6);
    };

    const skipCutscene = () => {
      if (activeLevelRef.current===5 && level5Ctrl) {
        level5Ctrl.skipCinematic();
        return;
      }
      if (activeLevelRef.current===6 && level6Ctrl) {
        level6Ctrl.skipCinematic();
        return;
      }
      if (activeLevelRef.current===7 && level7Ctrl) {
        level7Ctrl.skipCinematic();
        return;
      }
      if (activeLevelRef.current===8 && level8Ctrl) {
        level8Ctrl.skipCinematic();
        return;
      }
      if (activeLevelRef.current === 4 && level4Ctrl) {
        level4Ctrl.skipCinematic();
        return;
      }
      if (activeLevelRef.current === 3 && level3Ctrl) {
        level3Ctrl.skipCinematic();
        return;
      }
      if (activeLevelRef.current === 2 && level2Ctrl) {
        level2Ctrl.skipActiveCinematic();
        return;
      }
      if (phaseRef.current === "opening") {
        stopVo();
        releaseStoryWorld();
        const lv = ensureLevel1();
        lv.root.visible = true;
        restoreGameplayAtmosphere();
        setDayMood(0);
        openingT = 0;
        player.pos.set(0, 0, 12.2);
        player.yaw = Math.PI;
        camYaw = 0;
        camPitch = 0.3;
        camPos.set(0, 3.0, 17.2);
        camLook.set(0, 1.2, 12.2);
        shadowWatcher.group.visible = false;
        onPhaseChangeRef.current("playing");
      } else if (phaseRef.current === "cutscene") {
        cutsceneT = CUTSCENE_DURATION;
        shadowWatcher.group.visible = false;
        onPhaseChangeRef.current("complete");
      }
    };

    const clearAllTouchInput = () => {
      const ti = touchInputRef.current;
      ti.runnerSwipe = undefined;
      ti.runnerSteer = undefined;
      ti.moveX = 0;
      ti.moveY = 0;
      ti.sprint = false;
      ti.jumpPressed = false;
      ti.interactPressed = false;
      ti.duckPressed = false;
      ti.duckHeld = false;
      ti.attackHeld = false;
      ti.attackPressed = false;
      ti.dodgePressed = false;
      ti.gravityPulsePressed = false;
      ti.camDeltaYaw = 0;
      ti.camDeltaPitch = 0;
    };

    const reviveWithAd = () => {
      if (!outOfHearts(lastHudSent)) return;
      clearAllTouchInput();
      lastHudSent = null;
      if (activeLevelRef.current === 1) {
        forestHearts = heartsFor(1, claimRewardedAdHearts(undefined, 1));
        sound.playCheckpoint();
        return;
      }
      if (activeLevelRef.current === 5) return level5Ctrl?.run.revive();
      if (activeLevelRef.current === 6) return level6Ctrl?.flight.revive();
      if (activeLevelRef.current === 7) return level7Ctrl?.run.revive();
      if (activeLevelRef.current === 8) return level8Ctrl?.run.revive();
      if (activeLevelRef.current === 4 && level4Ctrl) {
        level4Ctrl.claimAdRevive();
        return;
      }
      if (activeLevelRef.current === 3 && level3Ctrl) {
        level3Ctrl.claimAdRevive();
        return;
      }
      if (activeLevelRef.current === 2 && level2Ctrl) {
        level2Ctrl.reviveWithAdHearts();
      }
    };

    const declineAdRestart = () => {
      if (!outOfHearts(lastHudSent)) return;
      clearAllTouchInput();
      lastHudSent = null;
      const level = activeLevelRef.current;
      if (level === 1 || level === 5 || level === 6 || level === 7 || level === 8) {
        restartSameLevelWithoutAd(level);
        if (level === 1) return resetGame();
        if (level === 5) return startLevel5(true);
        if (level === 7) return startLevel7(true);
        if (level === 8) return startLevel8(true);
        return startLevel6(true);
      }
      if (activeLevelRef.current === 4 && level4Ctrl) {
        level4Ctrl.restartFromStartAfterDecliningAd();
        onPhaseChangeRef.current("playing");
        return;
      }
      if (activeLevelRef.current === 3 && level3Ctrl) {
        level3Ctrl.restartFromStartAfterDecliningAd();
        onPhaseChangeRef.current("playing");
        return;
      }
      if (activeLevelRef.current === 2 && level2Ctrl) {
        level2Ctrl.declineAdAndRestartLevel();
        onPhaseChangeRef.current("playing");
      }
    };

    actionsRef.current = {
      resetGame,
      startOpening,
      startLevel2,
      jumpLevel2,
      startLevel3,
      jumpLevel3,
      startLevel4,
      startLevel5,
      startLevel6,
      startLevel7,
      startLevel8,
      jumpLevel4,
      skipCutscene,
      respawn: triggerRespawn,
      reviveWithAd,
      declineAdRestart,
      applyGraphicsQuality,
    };

    // ---- 4. Desktop Keyboard & Mouse Drag Input ----
    const keys = new Set<string>();
    let dragActive = false;
    let prevPointerX = 0;
    let prevPointerY = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || phaseRef.current !== "playing") return;
      if (outOfHearts(lastHudSent)) return;
      if (e.code === "Escape" || e.code === "KeyP") {
        onTogglePauseRef.current();
        return;
      }
      if (pausedRef.current || e.target instanceof HTMLInputElement) return;
      if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
      keys.add(e.code);
      if (e.code === "KeyE" || e.code === "KeyF") {
        touchInputRef.current.interactPressed = true;
      }
      if (e.code === "KeyQ") {
        touchInputRef.current.gravityPulsePressed = true;
      }
      if (e.code === "KeyJ" || e.code === "KeyX") {
        touchInputRef.current.attackPressed = true;
      }
      if (e.code === "KeyK" || e.code === "ShiftLeft" || e.code === "ShiftRight") {
        if (activeLevelRef.current >= 2) touchInputRef.current.dodgePressed = true;
      }
      if (e.code === "KeyS" || e.code === "ArrowDown" || e.code === "KeyC") {
        touchInputRef.current.duckPressed = true;
      }
      if (e.code === "Space") {
        touchInputRef.current.jumpPressed = true;
      }
      if (e.code === "KeyR" && phaseRef.current === "playing") {
        triggerRespawn();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };
    const onWindowBlur = () => {
      keys.clear();
      clearAllTouchInput();
      dragActive = false;
    };
    const onMouseDown = (e: MouseEvent) => {
      if (pausedRef.current) return;
      dragActive = true;
      prevPointerX = e.clientX;
      prevPointerY = e.clientY;
    };
    const onMouseMove = (e: MouseEvent) => {
      if (!dragActive) return;
      const dx = e.clientX - prevPointerX;
      const dy = e.clientY - prevPointerY;
      prevPointerX = e.clientX;
      prevPointerY = e.clientY;
      touchInputRef.current.camDeltaYaw -= dx * 0.0055;
      touchInputRef.current.camDeltaPitch += dy * 0.004;
    };
    const onMouseUp = () => {
      dragActive = false;
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onWindowBlur);
    const dom = renderer.domElement;
    dom.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);

    const onResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      basePixelRatio = profileFor(graphicsQualityRef.current).pixelRatio;
      sizeCanvas(basePixelRatio * thermalGov.getScale());
      postPipeline.resize(w, h);
      frozenRendered = false;
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    // ---- 5. Main Loop ----
    let rafId = 0;
    let timeoutId = 0;
    let disposed = false;
    const framePacer = new FramePacer();
    let pacedFpsCap: 30 | 60 = fpsCapRef.current;
    let hudTimer = 0;
    let lastHudSent: HudSnapshot | null = null;
    let fpsCounter = 0;
    let fpsAcc = 0;
    let measuredFps = 60;
    let totalTime = 0;

    const level1Camera = new Level1Camera();
    const shadowWatcherPos = new THREE.Vector3(3.4, 0, -17.6);
    const mergedInput: InputState = {
      moveX: 0,
      moveY: 0,
      sprint: false,
      jumpPressed: false,
      interactPressed: false,
      duckPressed: false,
      duckHeld: false,
      attackPressed: false,
      dodgePressed: false,
      gravityPulsePressed: false,
      camDeltaYaw: 0,
      camDeltaPitch: 0,
    };

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = typeof gl.fenceSync === "function" ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          timeoutId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timeoutId = window.setTimeout(cb, 80);
        }
      };
      timeoutId = window.setTimeout(poll, 5);
    };

    const scheduleNext = () => {
      if (disposed) return;
      if (isSoftwareGl) {
        afterDraw(() => tick(performance.now()));
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    const getObjective = (): { objective: string; hint: string | null } => {
      if (player.pos.z < -6.5 && player.gravDir < 0) {
        return {
          objective: "Approach the Ancient Tower",
          hint: "Step onto the glowing rune circle ahead",
        };
      }
      if (player.gravDir > 0) {
        return {
          objective: "Cross Upside Down",
          hint: "Jump across the ceiling slabs to the Golden Crystal",
        };
      }
      if (player.pos.z < 6.2) {
        return {
          objective: "Stand on the Blue Circle Sign",
          hint: "Step onto the circle mark by the Blue Flower & tap Reverse Gravity",
        };
      }
      return {
        objective: "Go to the Blue Circle Sign",
        hint: "Follow the path to the circle mark beside the Blue Flower",
      };
    };

    let contextLost = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
      applyGraphicsQuality(graphicsQualityRef.current, true);
      if (!document.hidden && !disposed) {
        framePacer.reset();
        scheduleNext();
      }
    };
    dom.addEventListener("webglcontextlost", onContextLost);
    dom.addEventListener("webglcontextrestored", onContextRestored);

    let sleeping = false;
    let resumeNarration = false;
    wake.current = () => {
      if (!sleeping || disposed || document.hidden || contextLost) return;
      sleeping = false;
      framePacer.reset();
      rafId = requestAnimationFrame(tick);
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        onWindowBlur();
        resumeNarration = phaseRef.current === "opening" && !voAudio.paused;
        if (resumeNarration) voAudio.pause();
        return;
      }
      if (resumeNarration && phaseRef.current === "opening") void voAudio.play().catch(() => undefined);
      resumeNarration = false;
      sleeping = false;
      if (!document.hidden && !disposed && !contextLost) {
        framePacer.reset();
        cancelAnimationFrame(rafId);
        clearTimeout(timeoutId);
        scheduleNext();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const tick = (now: number) => {
      if (disposed || contextLost) return;
      if (document.hidden) {
        // Truly sleep when app is backgrounded on phone (0% GPU/CPU thermal draw!)
        return;
      }

      const curPhase = phaseRef.current;
      if (curPhase === "title" || pausedRef.current || outOfHearts(lastHudSent) ||
          (curPhase === "complete" && lastHudSent?.phase === "complete" &&
            lastHudSent.activeLevel === activeLevelRef.current)) {
        onWindowBlur();
        if (curPhase === "title") {
          releaseStoryWorld();
          releaseLevel1();
          releaseLevel2();
          releaseLevel3();
          releaseLevel4();
          releaseLevel5();
          releaseLevel6();
          releaseLevel7();
          releaseLevel8();
          lastHudSent = null;
          perfAudit.recordLocation("title", "title");
        } else {
          level6Ctrl?.pauseMusic();
        }
        sleeping = true;
        return;
      }

      // Deterministic deadline pacing: locked 60 FPS on 60Hz/90Hz/120Hz phones without jitter-halving
      if (fpsCapRef.current !== pacedFpsCap) {
        pacedFpsCap = fpsCapRef.current;
        framePacer.reset();
      }
      const pace = framePacer.shouldRender(now, pacedFpsCap, isSoftwareGl);
      if (!pace.render) {
        scheduleNext();
        return;
      }
      const rawDtMs = pace.dtMs;

      const dt = Math.min(rawDtMs / 1000, 0.05);
      totalTime += dt;
      fpsCounter++;
      fpsAcc += rawDtMs / 1000;
      if (fpsAcc >= 0.5) {
        measuredFps = Math.round(fpsCounter / fpsAcc);
        fpsCounter = 0;
        fpsAcc = 0;
      }

      if (pulseAge >= 0) {
        pulseAge += dt;
        if (pulseAge > 0.85) pulseAge = -1;
      }
      if (toastTimer > 0) {
        toastTimer = Math.max(0, toastTimer - dt);
        if (toastTimer === 0) toastText = null;
      }

      skyMat.uniforms.chapter.value = activeLevelRef.current;

      // Keep VO audio mute synced with global SoundEngine
      voAudio.muted = sound.isMuted();

      const ti = touchInputRef.current;
      let kx = 0;
      let ky = 0;
      if (keys.has("KeyA") || keys.has("ArrowLeft")) kx -= 1;
      if (keys.has("KeyD") || keys.has("ArrowRight")) kx += 1;
      if (keys.has("KeyW") || keys.has("ArrowUp")) ky += 1;
      if (keys.has("KeyS") || keys.has("ArrowDown")) ky -= 1;
      const kLen = Math.hypot(kx, ky);
      if (kLen > 1) {
        kx /= kLen;
        ky /= kLen;
      }

      mergedInput.runnerSteer = ti.runnerSteer;
      mergedInput.runnerSwipe = ti.runnerSwipe;
      mergedInput.runnerHold = ti.runnerHold;
      ti.runnerSwipe = undefined;
      mergedInput.moveX = Math.abs(ti.moveX) > 0.04 ? ti.moveX : kx;
      mergedInput.moveY = Math.abs(ti.moveY) > 0.04 ? ti.moveY : ky;
      mergedInput.sprint = ti.sprint || keys.has("ShiftLeft") || keys.has("ShiftRight");
      mergedInput.jumpPressed = ti.jumpPressed || keys.has("Space");
      mergedInput.interactPressed = ti.interactPressed;
      mergedInput.duckPressed = Boolean(ti.duckPressed);
      mergedInput.duckHeld = Boolean(ti.duckHeld) || keys.has("KeyS") || keys.has("ArrowDown") || keys.has("KeyC");
      mergedInput.attackPressed = Boolean(ti.attackPressed);
      mergedInput.attackHeld = Boolean(ti.attackHeld || keys.has("KeyJ") || keys.has("KeyX"));
      mergedInput.dodgePressed = Boolean(ti.dodgePressed);
      mergedInput.gravityPulsePressed = Boolean(ti.gravityPulsePressed);
      mergedInput.camDeltaYaw = ti.camDeltaYaw;
      mergedInput.camDeltaPitch = ti.camDeltaPitch;
      ti.camDeltaYaw = 0;
      ti.camDeltaPitch = 0;
      ti.interactPressed = false;
      ti.jumpPressed = false;
      ti.duckPressed = false;
      ti.attackPressed = false;
      ti.dodgePressed = false;
      ti.gravityPulsePressed = false;
      STYLE_UNIFORMS.uWindTime.value = totalTime;

      const gateActive = activeLevelRef.current === 5;
      const belowActive = activeLevelRef.current === 8;
      if (!belowActive) releaseLevel8();
      const millActive = activeLevelRef.current === 7;
      if (!millActive) releaseLevel7();
      const cloudActive = activeLevelRef.current === 6;
      if (!cloudActive) releaseLevel6();
      if (!gateActive) releaseLevel5();
      if (belowActive || millActive || cloudActive || gateActive || (activeLevelRef.current === 4)) {
        if (belowActive || millActive || gateActive || cloudActive) releaseLevel4();
        const l4 = belowActive || millActive || gateActive || cloudActive ? null : ensureLevel4();
        if (l4) l4.root.visible = true;
        releaseLevel1();
        releaseLevel2();
        releaseLevel3();
        releaseStoryWorld();
        hero.group.visible = false;
        shadowWatcher.group.visible = false;
        sky.visible = true;
        hemi.visible = true;
        sun.visible = true;
        scene.fog = fog;
        scene.background = null;

        const out = l4 ? l4.step(dt, totalTime, mergedInput, camera, pausedRef.current, measuredFps)
          : belowActive ? ensureLevel8().step(pausedRef.current ? 0 : dt, mergedInput, camera, measuredFps)
          : millActive ? ensureLevel7().step(pausedRef.current ? 0 : dt, mergedInput, camera, measuredFps)
          : cloudActive ? ensureLevel6().step(pausedRef.current ? 0 : dt, mergedInput, camera, measuredFps)
          : ensureLevel5().step(pausedRef.current ? 0 : dt, mergedInput, camera, measuredFps);
        sky.visible = !belowActive && !millActive && !cloudActive && !gateActive && out.hud.level4?.state !== "OZ_CHASE" && out.hud.level4?.state !== "TRAP_ESCAPE";
        applyPresetToScene(out.preset);
        sun.target.position.copy(camera.position);
        sun.position.set(
          camera.position.x + STYLE_UNIFORMS.uSunDir.value.x * 28,
          camera.position.y + STYLE_UNIFORMS.uSunDir.value.y * 28,
          camera.position.z + STYLE_UNIFORMS.uSunDir.value.z * 28,
        );
        sky.position.copy(camera.position);

        if (out.hud.phase !== phaseRef.current) {
          phaseRef.current = out.hud.phase;
          onPhaseChangeRef.current(out.hud.phase);
        }

        const isFrozen = pausedRef.current || outOfHearts(out.hud);
        if (!isFrozen) adaptResolution(rawDtMs);
        if (!isFrozen || !frozenRendered) {
          postPipeline.render(scene, camera, {
            preset: out.preset,
            focusDist: out.focusDist,
            dofScale: out.dofScale,
          });
          frozenRendered = isFrozen;
        }
        if (l4) perfAudit.recordLocation("level4", l4.getPerfMetrics().activeZone);
        else if(out.hud.level7) perfAudit.recordLocation("level7", out.hud.level7.stage);
        else if(out.hud.level8) perfAudit.recordLocation("level8", out.hud.level8.stage);
        else if(out.hud.level6) perfAudit.recordLocation("level6", out.hud.level6.stage);
        else perfAudit.recordLocation("level5", out.hud.level5!.stage);
        if (!isFrozen) {
          perfAudit.recordFrame(rawDtMs);
        }

        hudTimer += dt;
        const urgentL4Flip =
          lastHudSent?.hearts !== out.hud.hearts ||
          lastHudSent?.level8?.stage !== out.hud.level8?.stage ||
          lastHudSent?.level8?.action !== out.hud.level8?.action ||
          lastHudSent?.level8?.movie !== out.hud.level8?.movie ||
          lastHudSent?.level7?.stage !== out.hud.level7?.stage ||
          lastHudSent?.level7?.action !== out.hud.level7?.action ||
          lastHudSent?.level7?.danger !== out.hud.level7?.danger ||
          lastHudSent?.level7?.movie !== out.hud.level7?.movie ||
          lastHudSent?.level6?.hearts !== out.hud.level6?.hearts ||
          lastHudSent?.level6?.duel?.urgent !== out.hud.level6?.duel?.urgent ||
          lastHudSent?.level6?.duel?.counter !== out.hud.level6?.duel?.counter ||
          lastHudSent?.level6?.movie !== out.hud.level6?.movie ||
          lastHudSent?.level6?.stage !== out.hud.level6?.stage ||
          lastHudSent?.level6?.ready !== out.hud.level6?.ready ||
          lastHudSent?.level6?.flash !== out.hud.level6?.flash ||
          lastHudSent?.level6?.fade !== out.hud.level6?.fade ||
          lastHudSent?.level6?.danger !== out.hud.level6?.danger ||
          lastHudSent?.level5?.movie !== out.hud.level5?.movie ||
          lastHudSent?.level5?.fade !== out.hud.level5?.fade ||
          lastHudSent?.level5?.stage !== out.hud.level5?.stage ||
          lastHudSent?.level5?.jump !== out.hud.level5?.jump ||
          lastHudSent?.level5?.ready !== out.hud.level5?.ready ||
          lastHudSent?.level4?.gravityPulseActive !== out.hud.level4?.gravityPulseActive ||
          lastHudSent?.level4?.outOfHearts !== out.hud.level4?.outOfHearts ||
          lastHudSent?.level4?.playerHp !== out.hud.level4?.playerHp ||
          lastHudSent?.level4?.state !== out.hud.level4?.state ||
          lastHudSent?.level4?.smashWave !== out.hud.level4?.smashWave ||
          lastHudSent?.level4?.activeChainCount !== out.hud.level4?.activeChainCount;
        if (hudTimer >= 0.08 || urgentL4Flip || isSoftwareGl) {
          hudTimer = 0;
          if (hasHudChanged(lastHudSent, out.hud)) {
            lastHudSent = out.hud;
            onHudUpdateRef.current(out.hud);
          }
        }
        scheduleNext();
        return;
      }

      // ---- LEVEL 3 ACTIVE BRANCH ----
      if (activeLevelRef.current === 3) {
        const l3 = ensureLevel3();
        l3.root.visible = true;
        releaseLevel1();
        releaseLevel2();
        releaseLevel4();
        releaseStoryWorld();
        hero.group.visible = false;
        shadowWatcher.group.visible = false;
        sky.visible = true;
        hemi.visible = true;
        sun.visible = true;
        scene.fog = fog;
        scene.background = null;

        const out = l3.step(dt, totalTime, mergedInput, camera, pausedRef.current, measuredFps);
        applyPresetToScene(out.preset);
        const isTowerInterior = out.hud.level3?.state === "CLOCKWORK_ASCENT";
        sky.visible = !isTowerInterior;
        if (isTowerInterior) {
          undergroundBg.set(out.preset.skyStops[4] ?? out.preset.fogCol).multiplyScalar(0.32);
          scene.background = undergroundBg;
        } else {
          scene.background = null;
        }
        sun.target.position.copy(camera.position);
        sun.position.set(
          camera.position.x + STYLE_UNIFORMS.uSunDir.value.x * 28,
          camera.position.y + STYLE_UNIFORMS.uSunDir.value.y * 28,
          camera.position.z + STYLE_UNIFORMS.uSunDir.value.z * 28,
        );
        if (!isTowerInterior) sky.position.copy(camera.position);

        if (out.hud.phase !== phaseRef.current) {
          phaseRef.current = out.hud.phase;
          onPhaseChangeRef.current(out.hud.phase);
        }

        const isFrozen = pausedRef.current || Boolean(out.hud.level3?.outOfHearts);
        if (!isFrozen) adaptResolution(rawDtMs);
        if (!isFrozen || !frozenRendered) {
          postPipeline.render(scene, camera, {
            preset: out.preset,
            focusDist: out.focusDist,
            dofScale: out.dofScale,
          });
          frozenRendered = isFrozen;
        }
        const l3Perf = l3.getPerfMetrics();
        perfAudit.recordLocation("level3", l3Perf.activeZone);
        if (!isFrozen) {
          perfAudit.recordFrame(rawDtMs);
        }

        hudTimer += dt;
        const urgentL3Flip =
          lastHudSent?.phase !== out.hud.phase ||
          lastHudSent?.level3?.gravityPulseActive !== out.hud.level3?.gravityPulseActive ||
          lastHudSent?.level3?.outOfHearts !== out.hud.level3?.outOfHearts ||
          lastHudSent?.level3?.playerHp !== out.hud.level3?.playerHp ||
          lastHudSent?.level3?.state !== out.hud.level3?.state;
        if (hudTimer >= 0.08 || urgentL3Flip || isSoftwareGl) {
          hudTimer = 0;
          if (hasHudChanged(lastHudSent, out.hud)) {
            lastHudSent = out.hud;
            onHudUpdateRef.current(out.hud);
          }
        }
        scheduleNext();
        return;
      }

      // ---- LEVEL 2 ACTIVE BRANCH ----
      if (activeLevelRef.current === 2) {
        const l2 = ensureLevel2();
        l2.root.visible = true;
        releaseLevel1();
        releaseLevel3();
        releaseLevel4();
        releaseStoryWorld();
        hero.group.visible = false;
        shadowWatcher.group.visible = false;
        sky.visible = true;
        hemi.visible = true;
        sun.visible = true;
        scene.fog = fog;
        scene.background = null;

        const out = l2.update(dt, totalTime, mergedInput, camera, measuredFps, pausedRef.current);
        applyPresetToScene(out.preset);
        const isUnderground = out.hud.level2?.hudMode === "chase" || out.hud.level2?.hudMode === "combat";
        sky.visible = !isUnderground;
        if (isUnderground) {
          undergroundBg.set(out.preset.skyStops[4] ?? out.preset.fogCol).multiplyScalar(0.28);
          scene.background = undergroundBg;
        } else {
          scene.background = null;
        }
        sun.target.position.copy(camera.position);
        sun.position.set(
          camera.position.x + STYLE_UNIFORMS.uSunDir.value.x * 28,
          camera.position.y + STYLE_UNIFORMS.uSunDir.value.y * 28,
          camera.position.z + STYLE_UNIFORMS.uSunDir.value.z * 28,
        );
        if (!isUnderground) sky.position.copy(camera.position);

        if (out.hud.phase !== phaseRef.current && out.hud.phase !== "title") {
          phaseRef.current = out.hud.phase;
          onPhaseChangeRef.current(out.hud.phase);
        }

        const isFrozen = pausedRef.current || Boolean(out.hud.level2?.outOfHearts);
        if (!isFrozen) adaptResolution(rawDtMs);
        if (!isFrozen || !frozenRendered) {
          postPipeline.render(scene, camera, {
            preset: out.preset,
            focusDist: out.focusDist,
            dofScale: out.dofScale,
          });
          frozenRendered = isFrozen;
        }
        const l2Perf = l2.getPerfMetrics();
        perfAudit.recordLocation("level2", l2Perf.activeZone);
        if (!isFrozen) {
          perfAudit.recordFrame(rawDtMs);
        }

        hudTimer += dt;
        const urgentActionFlip =
          lastHudSent?.phase !== out.hud.phase ||
          lastHudSent?.level2?.isDucking !== out.hud.level2?.isDucking ||
          lastHudSent?.level2?.gravityPulseActive !== out.hud.level2?.gravityPulseActive ||
          lastHudSent?.level2?.outOfHearts !== out.hud.level2?.outOfHearts ||
          lastHudSent?.level2?.playerHp !== out.hud.level2?.playerHp;
        if (hudTimer >= 0.08 || urgentActionFlip || isSoftwareGl) {
          hudTimer = 0;
          if (hasHudChanged(lastHudSent, out.hud)) {
            lastHudSent = out.hud;
            onHudUpdateRef.current(out.hud);
          }
        }
        scheduleNext();
        return;
      }

      releaseLevel2();
      releaseLevel3();
      releaseLevel4();
      const lv = ensureLevel1();

      let nearbyInter: HudSnapshot["nearbyInteractable"] = null;
      let subtitle: string | null = null;
      let openingAnomaly = 0;
      let openingTitleAlpha = 0;
      let heroMode: BodyMode = "stand";
      let heroExpr = player.expr;

      if (curPhase === "opening") {
        // Sync to VO audio time if playing, otherwise smooth wall-clock fallback
        if (lockedStoryAt !== null) {
          openingT = lockedStoryAt;
          hudTimer = 1; // ensure subtitle renders immediately on first frame
        } else if (!voAudio.paused && voAudio.currentTime > 0) {
          openingT = Math.max(openingT, voAudio.currentTime);
        } else {
          openingT += dt;
        }

        // Subtitle lookup
        for (const [t0, t1, line] of OPENING_SUBTITLES) {
          if (openingT >= t0 && openingT < t1) {
            subtitle = line;
            break;
          }
        }

        // Acts 1..6 (0..66s) use upgraded openingStoryWorld's own sky/lights/fog/cameraShot
        const showDedicatedStory = openingT < 66.0;
        const activeStory = showDedicatedStory ? ensureStoryWorld() : null;
        if (activeStory) activeStory.root.visible = true;
        else releaseStoryWorld();
        lv.root.visible = !showDedicatedStory;

        if (showDedicatedStory && activeStory) {
          sky.visible = false;
          hemi.visible = false;
          sun.visible = false;

          const atmo = activeStory.atmosphere(openingT);
          activePreset = atmo.preset;
          applyStylePresetToUniforms(activePreset);
          storyFog.color.copy(atmo.fogColor);
          storyFog.density = atmo.fogDensity;
          scene.fog = storyFog;
          scene.background = atmo.fogColor;

          const shot = activeStory.cameraShot(openingT);
          camPos.copy(shot.position);
          camLook.copy(shot.target);
          if (Math.abs(camera.fov - shot.fov) > 0.05) {
            camera.fov = shot.fov;
            camera.updateProjectionMatrix();
          }

          activeStory.update(openingT, camPos);
          camera.position.copy(camPos);
          camera.lookAt(camLook);
        } else {
          // Act 7 (66..70s): Title reveal + smooth ease into Level 1 spawn
          const t = Math.min(1, (openingT - 66.0) / 4.0);
          const smoothT = t * t * (3 - 2 * t);
          sky.visible = true;
          hemi.visible = true;
          sun.visible = true;
          scene.fog = fog;
          scene.background = null;
          setDayMood(0);

          const nextFov = 36 + (48 - 36) * smoothT;
          if (Math.abs(camera.fov - nextFov) > 0.05) {
            camera.fov = nextFov;
            camera.updateProjectionMatrix();
          }

          openingTitleAlpha = Math.sin(Math.min(1, t * 1.15) * Math.PI);
          player.pos.set(0, 0, 12.2);
          player.yaw = Math.PI;
          heroMode = "stand";
          heroExpr = "neutral";
          camPos.set(0, 4.4 - smoothT * 1.3, 19.0 - smoothT * 1.8);
          camLook.set(0, 1.2, 12.2 - smoothT * 2.0);
          camera.position.copy(camPos);
          camera.lookAt(camLook);
        }

        if (openingT >= OPENING_DURATION) {
          stopVo();
          releaseStoryWorld();
          lv.root.visible = true;
          restoreGameplayAtmosphere();
          setDayMood(0);
          resetWorldEntities();
          onPhaseChangeRef.current("playing");
        }
      } else if (curPhase === "playing" && forestHearts > 0) {
        releaseStoryWorld();
        lv.root.visible = true;
        restoreGameplayAtmosphere();
        const targetInv = player.gravDir > 0 ? 1 : 0;
        invertedMoodBlend += (targetInv - invertedMoodBlend) * Math.min(1, dt * 4.0);
        applyGameplayMood(invertedMoodBlend);
        elapsedSec += dt;

        camYaw += mergedInput.camDeltaYaw;
        camPitch = Math.max(-0.22, Math.min(1.0, camPitch + mergedInput.camDeltaPitch));

        // During guided gravity launch, steer smoothly into the safe slab target so player always attaches cleanly
        if (launchGuideTimer > 0) {
          launchGuideTimer = Math.max(0, launchGuideTimer - dt);
          mergedInput.moveX = 0;
          mergedInput.moveY = 0;
          mergedInput.jumpPressed = false;
          const targetX = player.gravDir > 0 ? -1.4 : 0.0;
          const targetZ = player.gravDir > 0 ? 3.6 : -9.6;
          player.vel.x = (targetX - player.pos.x) * 5.2;
          player.vel.z = (targetZ - player.pos.z) * 5.2;
          if (player.grounded) launchGuideTimer = 0;
        }

        const { fellOut } = stepPlayerPhysics(
          player,
          mergedInput,
          camYaw,
          lv.colliders,
          dt,
          () => sound.playLand(),
          () => sound.playJump(),
        );

        if (player.grounded && groundMode(player.speedRatio) === "walk") {
          sound.playStep(player.speedRatio > 0.65);
        }

        if (fellOut) {
          forestHearts = consumeChanceHeart(forestHearts, undefined, 1).heartsRemaining;
          triggerRespawn();
          sound.playHurt();
        }

        // Checkpoints
        if (player.pos.z < 5.8 && player.checkpointId === "cp_spawn") {
          player.checkpointId = "cp_flower";
          sound.playCheckpoint();
        }
        if (player.pos.z < -7.5 && player.gravDir < 0 && player.checkpointId !== "cp_canyon") {
          player.checkpointId = "cp_canyon";
          sound.playCheckpoint();
          showToast("Checkpoint Reached");
        }

        // Memory Orbs
        for (const orb of lv.orbs) {
          if (orb.collected) continue;
          const dist = Math.hypot(
            player.pos.x - orb.pos[0],
            player.pos.y + player.gravDir * -0.7 - orb.pos[1],
            player.pos.z - orb.pos[2],
          );
          if (dist < 1.25) {
            orb.collected = true;
            sound.playOrb();
            player.expr = "smile";
            player.exprTimer = 1.2;
            showToast("Memory Orb Found!", 1.5);
          }
        }

        // Interactable lookup
        let bestDist = Infinity;
        for (const it of lv.interactables) {
          if (it.requiredGrav && it.requiredGrav !== "any" && it.requiredGrav !== player.gravDir) continue;
          const charMidY = player.pos.y + (player.gravDir < 0 ? 0.8 : -0.8);
          const d = Math.hypot(player.pos.x - it.pos[0], charMidY - it.pos[1], player.pos.z - it.pos[2]);
          if (d <= it.radius && d < bestDist) {
            bestDist = d;
            nearbyInter = { id: it.id, label: it.label, kind: it.kind };
          }
        }

        if (mergedInput.interactPressed && nearbyInter) {
          if (nearbyInter.kind === "gravity_flower") {
            reverseGravity(player, 1, 5.2);
            player.vel.x = (-1.4 - player.pos.x) * 4.5;
            player.vel.z = (3.6 - player.pos.z) * 4.5;
            launchGuideTimer = 0.72;
            player.grounded = false;
            player.expr = "shock";
            player.exprTimer = 1.1;
            gravityFlips++;
            pulseAge = 0;
            sound.playGravityFlip(true);
            showToast("Gravity Reversed!", 1.6);
          } else if (nearbyInter.kind === "restore_crystal") {
            reverseGravity(player, -1, 2.6);
            launchGuideTimer = 0.45;
            player.grounded = false;
            player.expr = "curious";
            player.exprTimer = 1.0;
            gravityFlips++;
            sound.playGravityFlip(false);
            showToast("Gravity Restored!", 1.6);
          } else if (nearbyInter.kind === "tower_rune") {
            cutsceneT = 0.01;
            player.vel.set(0, 0, 0);
            player.pos.set(0, 0, -12.6);
            player.yaw = Math.PI;
            sound.playTowerCutscene();
            onPhaseChangeRef.current("cutscene");
          }
        }

        level1Camera.follow(camPos, camLook, player, camYaw, camPitch, launchGuideTimer > 0, lv.cameraColliders, dt);
        camera.position.copy(camPos);
        camera.lookAt(camLook);

        heroMode = !player.grounded ? "shock" : groundMode(player.speedRatio);
      } else if (curPhase === "cutscene") {
        setDayMood(0);
        cutsceneT += dt;
        heroMode = "point";
        heroExpr = "gasp";
        if (cutsceneT < 2.0) {
          const t = cutsceneT / 2.0;
          subtitle = "The tower responds to your touch...";
          camPos.set(Math.sin(t * 0.7) * 4.5, 1.8 + t * 1.4, -9.2 - t * 1.0);
          camLook.set(0, 1.8, -17.5);
        } else if (cutsceneT < 4.0) {
          const t = (cutsceneT - 2.0) / 2.0;
          subtitle = "Dormant forest flowers awaken one by one.";
          camPos.set(3.2 - t * 2.2, 3.2 + t * 1.6, -10.2 - t * 1.5);
          camLook.set(0, 2.5 + t * 2.2, -18.0);
        } else if (cutsceneT < 6.0) {
          const t = (cutsceneT - 4.0) / 2.0;
          subtitle = "An ancient machine wakes beneath the roots!";
          const shake = Math.sin(cutsceneT * 36) * 0.06 * (1 - t * 0.4);
          camPos.set(1.0 + shake, 4.8 + t * 1.2 + shake, -11.7);
          camLook.set(0, 4.5 + t * 3.0, -18.8);
        } else if (cutsceneT < 8.0) {
          const t = (cutsceneT - 6.0) / 2.0;
          subtitle = "A hidden staircase opens beneath the tower...";
          camPos.set(2.4 * (1 - t), 3.4 - t * 0.6, -10.6 - t * 1.4);
          camLook.set(0, 0.2 - t * 0.6, -14.8);
        } else {
          const t = Math.min(1, (cutsceneT - 8.0) / 2.0);
          subtitle = '"You are not fixing the world... you are unlocking it."';
          shadowWatcher.group.visible = true;
          shadowWatcher.update({
            pos: shadowWatcherPos,
            yaw: -0.6,
            visualRoll: 0,
            gravDir: -1,
            camPos,
            mode: "point",
            phase: 0,
            expr: "scowl",
            squash: 0,
            timeSec: totalTime,
            grounded: true,
          });
          camPos.set(1.8 - t * 1.6, 2.6 - t * 0.7, -12.0 - t * 1.2);
          camLook.set(t * 1.1, 0.8, -16.5);
        }
        camera.position.copy(camPos);
        camera.lookAt(camLook);

        if (cutsceneT >= CUTSCENE_DURATION) {
          shadowWatcher.group.visible = false;
          onPhaseChangeRef.current("complete");
        }
      }

      // Sync sun direction with active StylePreset so cast shadows and two-tone cel ramp align!
      const sunCenter = curPhase === "opening" ? camLook : player.pos;
      sun.target.position.set(sunCenter.x, sunCenter.y, sunCenter.z);
      sun.position.set(
        sunCenter.x + STYLE_UNIFORMS.uSunDir.value.x * 26,
        sunCenter.y + STYLE_UNIFORMS.uSunDir.value.y * 26,
        sunCenter.z + STYLE_UNIFORMS.uSunDir.value.z * 26,
      );
      sky.position.copy(camera.position);

      lv.update(totalTime, player.gravDir, pulseAge, curPhase === "cutscene" ? cutsceneT : 0, openingAnomaly);

      // Practical accent glow on Hero when close to the Glowing Blue Flower or Ancient Tower!
      if (curPhase !== "opening" || openingT >= 66.0) {
        const dFlower = Math.hypot(player.pos.x + 2.6, player.pos.z - 4.0);
        const dTower = Math.hypot(player.pos.x, player.pos.z + 16.5);
        if (dFlower < 5.5) {
          STYLE_UNIFORMS.uCharAccentPos.value.set(-2.6, 1.0, 4.0);
          STYLE_UNIFORMS.uCharAccentCol.value.set("#5ce1ff");
          STYLE_UNIFORMS.uCharAccentIntensity.value = Math.max(0, 1 - dFlower / 5.5) * 1.15;
        } else if (dTower < 7.0) {
          STYLE_UNIFORMS.uCharAccentPos.value.set(0, 3.4, -17.0);
          STYLE_UNIFORMS.uCharAccentCol.value.set("#5ce1ff");
          STYLE_UNIFORMS.uCharAccentIntensity.value = Math.max(0, 1 - dTower / 7.0) * (curPhase === "cutscene" ? 1.85 : 1.05);
        } else {
          STYLE_UNIFORMS.uCharAccentIntensity.value = 0.0;
        }
      }

      // Hide Level-1 hero during dedicated story acts 1..6 (storyWorld renders its own cast)
      hero.group.visible = curPhase !== "opening" || openingT >= 66.0;
      if (hero.group.visible) {
        hero.update({
          pos: player.pos,
          yaw: player.yaw,
          visualRoll: player.visualRoll,
          gravDir: player.gravDir,
          camPos: camera.position,
          mode: heroMode,
          phase: player.walkPhase,
          expr: heroExpr,
          squash: player.squash,
          tilt: walkTilt(player.speedRatio),
          timeSec: totalTime,
          grounded: player.grounded,
          fogColor: fog.color,
          fogNear: fog.near,
          fogFar: fog.far,
        });
        // The forest's visual path sits on top of the rock collider. Seat
        // the boots and contact shadow on the finish without moving physics.
        if (curPhase === "playing" && player.grounded && player.gravDir < 0 && player.pos.y >= -.16 && player.pos.y < .045) {
          const onPad = Math.hypot(player.pos.x + 1.4, player.pos.z - 3.6) <= 1.12;
          hero.group.position.y += (onPad ? .135 : .045) - player.pos.y;
        }
      }

      const focusDist =
        curPhase === "opening" || curPhase === "cutscene"
          ? camera.position.distanceTo(camLook)
          : camera.position.distanceTo(player.pos);
      const dofScale = curPhase === "opening" || curPhase === "cutscene" ? 1 : .32;
      adaptResolution(rawDtMs);
      postPipeline.render(scene, camera, { preset: activePreset, focusDist, dofScale });
      frozenRendered = false;
      perfAudit.recordLocation(curPhase === "opening" && openingT < 66 ? "story" : "level1",
        curPhase === "opening" ? "opening_story" : "forest");
      perfAudit.recordFrame(rawDtMs);

      hudTimer += dt;
      const hearts = curPhase === "opening" ? undefined : forestHearts;
      if (lastHudSent?.phase !== curPhase || lastHudSent?.hearts !== hearts || hudTimer >= 0.1 || isSoftwareGl) {
        hudTimer = 0;
        const { objective, hint } = getObjective();
        let orbsCollectedCount = 0;
        for (let oi = 0; oi < lv.orbs.length; oi++) {
          if (lv.orbs[oi].collected) orbsCollectedCount++;
        }
        const nextHud: HudSnapshot = {
          activeLevel: 1,
          hearts,
          phase: curPhase,
          objective,
          hint,
          nearbyInteractable: nearbyInter,
          gravDir: player.gravDir,
          orbsCollected: orbsCollectedCount,
          orbsTotal: lv.orbs.length,
          checkpointToast: toastText,
          cutsceneSubtitle: subtitle,
          cutsceneProgress:
            curPhase === "opening"
              ? Math.min(1, openingT / OPENING_DURATION)
              : curPhase === "cutscene"
                ? Math.min(1, cutsceneT / CUTSCENE_DURATION)
                : 0,
          openingTitleAlpha,
          elapsedSec,
          gravityFlips,
          fps: measuredFps,
          level2: null,
          level3: null,
          level4: null,
        };
        if (hasHudChanged(lastHudSent, nextHud)) {
          lastHudSent = nextHud;
          onHudUpdateRef.current(nextHud);
        }
      }

      scheduleNext();
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      wake.current = null;
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timeoutId);
      stopVo();
      ro.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onWindowBlur);
      dom.removeEventListener("mousedown", onMouseDown);
      dom.removeEventListener("webglcontextlost", onContextLost);
      dom.removeEventListener("webglcontextrestored", onContextRestored);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      setCharacterAtlasHooks(null);
      hero.dispose();
      shadowWatcher.dispose();
      releaseStoryWorld();
      releaseLevel1();
      releaseLevel2();
      releaseLevel3();
      releaseLevel4();
      releaseLevel5();
      releaseLevel6();
      releaseLevel8();
      releaseLevel7();
      clearStylizedTextureCache();
      clearPbrNoiseCache();
      sky.geometry.dispose();
      skyMat.dispose();
      postPipeline.dispose();
      envRT?.dispose();
      renderer.dispose();
      if (dom.parentNode === container) container.removeChild(dom);
    };
  }, [touchInputRef]);

  return <div ref={containerRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />;
};

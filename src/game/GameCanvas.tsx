/**
 * Real-Time 3D Game Renderer, 70s VO Opening Cutscene, Camera & Physics Loop (`src/game/GameCanvas.tsx`).
 */
import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { PBR_LIGHTS } from "../engine/pbr_lights";
import type { BodyMode } from "../engine/toon";
import { sound } from "./audio";
import { GameDoodleActor, HERO_OUTFIT, SHADOW_OUTFIT } from "./character";
import { buildLevel1 } from "./level1";
import { buildOpeningStoryWorld } from "./openingStoryWorld";
import { PHYS, respawnAtCheckpoint, stepPlayerPhysics } from "./physics";
import type { GamePhase, HudSnapshot, InputState, PlayerState } from "./types";

interface GameCanvasProps {
  phase: GamePhase;
  fpsCap: 30 | 60;
  touchInputRef: React.MutableRefObject<InputState>;
  resetSignal: number;
  startOpeningSignal: number;
  skipCutsceneSignal: number;
  respawnSignal: number;
  onPhaseChange: (p: GamePhase) => void;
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

export const GameCanvas: React.FC<GameCanvasProps> = ({
  phase,
  fpsCap,
  touchInputRef,
  resetSignal,
  startOpeningSignal,
  skipCutsceneSignal,
  respawnSignal,
  onPhaseChange,
  onHudUpdate,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const phaseRef = useRef<GamePhase>(phase);
  const fpsCapRef = useRef<30 | 60>(fpsCap);
  phaseRef.current = phase;
  fpsCapRef.current = fpsCap;

  const actionsRef = useRef<{
    resetGame: () => void;
    startOpening: () => void;
    skipCutscene: () => void;
    respawn: () => void;
  } | null>(null);

  useEffect(() => {
    if (resetSignal > 0) actionsRef.current?.resetGame();
  }, [resetSignal]);

  useEffect(() => {
    if (startOpeningSignal > 0) actionsRef.current?.startOpening();
  }, [startOpeningSignal]);

  useEffect(() => {
    if (skipCutsceneSignal > 0) actionsRef.current?.skipCutscene();
  }, [skipCutsceneSignal]);

  useEffect(() => {
    if (respawnSignal > 0) actionsRef.current?.respawn();
  }, [respawnSignal]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // ---- 1. WebGLRenderer (mobile-thermal tuned) ----
    const isMobile = window.innerWidth < 1024 || "ontouchstart" in window || navigator.maxTouchPoints > 0;
    const renderer = new THREE.WebGLRenderer({
      antialias: !isMobile,
      powerPreference: isMobile ? "default" : "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.15 : 1.5));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = isMobile ? 0.25 : PBR_LIGHTS.day.envI;
    pmrem.dispose();

    const fog = new THREE.Fog(PBR_LIGHTS.day.fog, 28, 175);
    const storyFog = new THREE.FogExp2(0xcfe6f2, 0.012);
    scene.fog = fog;

    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        c0: { value: new THREE.Color("#c8dcf2") },
        c1: { value: new THREE.Color("#9ec1ea") },
        c2: { value: new THREE.Color("#6c9fe0") },
        c3: { value: new THREE.Color("#4d85d2") },
        c4: { value: new THREE.Color("#356fc2") },
      },
      vertexShader:
        "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; varying vec3 vP;
        void main(){
          float el = clamp(normalize(vP).y, 0.0, 1.0);
          vec3 c = mix(c0, c1, smoothstep(0.0, 0.08, el));
          c = mix(c, c2, smoothstep(0.08, 0.22, el));
          c = mix(c, c3, smoothstep(0.22, 0.48, el));
          c = mix(c, c4, smoothstep(0.48, 0.9, el));
          gl_FragColor = vec4(c, 1.0);
        }`,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(280, 24, 16), skyMat);
    scene.add(sky);

    const hemi = new THREE.HemisphereLight(PBR_LIGHTS.day.sky, PBR_LIGHTS.day.ground, PBR_LIGHTS.day.hemiI);
    const sun = new THREE.DirectionalLight(PBR_LIGHTS.day.sunCol, PBR_LIGHTS.day.sunI);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 75;
    sun.shadow.camera.left = -22;
    sun.shadow.camera.right = 22;
    sun.shadow.camera.top = 22;
    sun.shadow.camera.bottom = -22;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    scene.add(hemi, sun, sun.target);

    const camera = new THREE.PerspectiveCamera(48, container.clientWidth / Math.max(1, container.clientHeight), 0.2, 400);

    // ---- 2. Level 1, Dedicated Story World & Actors ----
    const level = buildLevel1();
    scene.add(level.root);

    const storyWorld = buildOpeningStoryWorld();
    storyWorld.root.visible = false;
    scene.add(storyWorld.root);

    const hero = new GameDoodleActor(HERO_OUTFIT, { scale: 1.0, seed: 7 });
    scene.add(hero.group);

    const shadowWatcher = new GameDoodleActor(SHADOW_OUTFIT, { scale: 1.02, seed: 19 });
    shadowWatcher.group.visible = false;
    scene.add(shadowWatcher.group);

    // Opening Voiceover Audio Player
    const voAudio = new Audio("./audio/opening_vo.mp3");
    voAudio.preload = "auto";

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
    let cutsceneT = 0;
    let toastText: string | null = null;
    let toastTimer = 0;

    const showToast = (txt: string, sec = 2.0) => {
      toastText = txt;
      toastTimer = sec;
    };

    const resetWorldEntities = () => {
      player.pos.set(0, 0, 12.2);
      player.vel.set(0, 0, 0);
      player.yaw = Math.PI;
      player.gravDir = -1;
      player.visualRoll = 0;
      player.grounded = true;
      player.expr = "neutral";
      player.exprTimer = 0;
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
      level.orbs.forEach((o) => (o.collected = false));
      level.interactables.forEach((it) => (it.activated = false));
    };

    const setDayMood = (twilightBlend: number) => {
      const d = PBR_LIGHTS.day;
      const t = PBR_LIGHTS.twilight;
      const k = Math.max(0, Math.min(1, twilightBlend));
      const cA = new THREE.Color();
      const cB = new THREE.Color();
      for (let i = 0; i < 5; i++) {
        cA.set(d.skyStops[i]);
        cB.set(t.skyStops[i]);
        cA.lerp(cB, k);
        (skyMat.uniforms[`c${i}`].value as THREE.Color).copy(cA);
      }
      fog.color.set(d.fog).lerp(new THREE.Color(t.fog), k);
      hemi.intensity = THREE.MathUtils.lerp(d.hemiI, t.hemiI, k);
      sun.intensity = THREE.MathUtils.lerp(d.sunI, t.sunI * 0.65, k);
    };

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
      storyWorld.root.visible = false;
      level.root.visible = true;
      restoreGameplayAtmosphere();
      setDayMood(0);
      resetWorldEntities();
      onPhaseChange("playing");
    };

    const startOpening = () => {
      resetWorldEntities();
      openingT = 0.001;
      voAudio.currentTime = 0;
      voAudio.muted = sound.isMuted();
      void voAudio.play().catch(() => undefined);
      onPhaseChange("opening");
    };

    const triggerRespawn = () => {
      const cp = level.checkpoints.find((c) => c.id === player.checkpointId) ?? level.checkpoints[0];
      respawnAtCheckpoint(player, cp);
      sound.playCheckpoint();
      showToast(`Checkpoint: ${cp.label}`, 1.6);
    };

    const skipCutscene = () => {
      if (phaseRef.current === "opening") {
        stopVo();
        storyWorld.root.visible = false;
        level.root.visible = true;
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
        onPhaseChange("playing");
      } else if (phaseRef.current === "cutscene") {
        cutsceneT = CUTSCENE_DURATION;
        shadowWatcher.group.visible = false;
        onPhaseChange("complete");
      }
    };

    actionsRef.current = { resetGame, startOpening, skipCutscene, respawn: triggerRespawn };

    // ---- 4. Desktop Keyboard & Mouse Drag Input ----
    const keys = new Set<string>();
    let dragActive = false;
    let prevPointerX = 0;
    let prevPointerY = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      keys.add(e.code);
      if (e.code === "KeyE" || e.code === "KeyF") {
        touchInputRef.current.interactPressed = true;
      }
      if (e.code === "KeyR" && phaseRef.current === "playing") {
        triggerRespawn();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };
    const onMouseDown = (e: MouseEvent) => {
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
    const dom = renderer.domElement;
    dom.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    // ---- 5. Main Loop ----
    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;
    let fpsCounter = 0;
    let fpsAcc = 0;
    let measuredFps = 60;
    let totalTime = 0;

    const raycaster = new THREE.Raycaster();
    const rayDir = new THREE.Vector3();
    const desiredCamPos = new THREE.Vector3();
    const desiredCamLook = new THREE.Vector3();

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

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (document.hidden) return;

      const minStepMs = fpsCapRef.current === 30 ? 32 : 0;
      const rawDtMs = now - lastTime;
      if (rawDtMs < minStepMs) return;
      lastTime = now;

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

      const curPhase = phaseRef.current;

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

      const mergedInput: InputState = {
        moveX: Math.abs(ti.moveX) > 0.04 ? ti.moveX : kx,
        moveY: Math.abs(ti.moveY) > 0.04 ? ti.moveY : ky,
        sprint: ti.sprint || keys.has("ShiftLeft") || keys.has("ShiftRight"),
        jumpPressed: ti.jumpPressed || keys.has("Space"),
        interactPressed: ti.interactPressed,
        camDeltaYaw: ti.camDeltaYaw,
        camDeltaPitch: ti.camDeltaPitch,
      };
      ti.camDeltaYaw = 0;
      ti.camDeltaPitch = 0;
      ti.interactPressed = false;
      ti.jumpPressed = false;

      let nearbyInter: HudSnapshot["nearbyInteractable"] = null;
      let subtitle: string | null = null;
      let openingAnomaly = 0;
      let openingTitleAlpha = 0;
      let heroMode: BodyMode = "stand";
      let heroExpr = player.expr;

      if (curPhase === "title") {
        storyWorld.root.visible = false;
        level.root.visible = true;
        restoreGameplayAtmosphere();
        setDayMood(0);
        const ang = totalTime * 0.2;
        camPos.set(Math.sin(ang) * 9.5, 4.4, 8.0 + Math.cos(ang) * 5.0);
        camLook.set(0, 1.4, 2.0);
        camera.position.copy(camPos);
        camera.lookAt(camLook);
      } else if (curPhase === "opening") {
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
        storyWorld.root.visible = showDedicatedStory;
        level.root.visible = !showDedicatedStory;

        if (showDedicatedStory) {
          sky.visible = false;
          hemi.visible = false;
          sun.visible = false;

          const atmo = storyWorld.atmosphere(openingT);
          storyFog.color.copy(atmo.fogColor);
          storyFog.density = atmo.fogDensity;
          scene.fog = storyFog;
          scene.background = atmo.fogColor;

          const shot = storyWorld.cameraShot(openingT);
          camPos.copy(shot.position);
          camLook.copy(shot.target);
          if (Math.abs(camera.fov - shot.fov) > 0.05) {
            camera.fov = shot.fov;
            camera.updateProjectionMatrix();
          }

          storyWorld.update(openingT, camPos);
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
          storyWorld.root.visible = false;
          level.root.visible = true;
          restoreGameplayAtmosphere();
          setDayMood(0);
          resetWorldEntities();
          onPhaseChange("playing");
        }
      } else if (curPhase === "playing") {
        storyWorld.root.visible = false;
        level.root.visible = true;
        restoreGameplayAtmosphere();
        setDayMood(0);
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
          level.colliders,
          dt,
          () => sound.playLand(),
          () => sound.playJump(),
        );

        if (player.grounded && player.speedRatio > 0.12) {
          sound.playStep(player.speedRatio > 0.65);
        }

        if (fellOut) {
          triggerRespawn();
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
        for (const orb of level.orbs) {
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
        for (const it of level.interactables) {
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
            player.gravDir = 1;
            player.vel.y = 5.2;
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
            player.gravDir = -1;
            player.vel.y = -2.6;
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
            onPhaseChange("cutscene");
          }
        }

        // Smooth Third-Person Camera (fixes gravity-flip framing & eliminates foliage/flower clipping!)
        const dist = player.gravDir > 0 ? 5.6 : 5.1;
        const focusY = player.pos.y + (player.gravDir < 0 ? 1.15 : -0.95);
        desiredCamLook.set(player.pos.x, focusY, player.pos.z);

        // When upside down, keep camera slightly below the upside-down character looking slightly upward along the ceiling path!
        const effPitch = player.gravDir < 0 ? camPitch : -Math.max(0.06, Math.min(0.32, camPitch * 0.55));
        const horiz = Math.cos(effPitch) * dist;
        desiredCamPos.set(
          desiredCamLook.x + Math.sin(camYaw) * horiz,
          desiredCamLook.y + Math.sin(effPitch) * dist + (player.gravDir < 0 ? 0.55 : -0.35),
          desiredCamLook.z + Math.cos(camYaw) * horiz,
        );

        // Raycast ONLY against solid terrain/stone slabs (never foliage or flowers!)
        rayDir.copy(desiredCamPos).sub(desiredCamLook);
        const fullDist = rayDir.length() || 1;
        rayDir.divideScalar(fullDist);
        raycaster.set(desiredCamLook, rayDir);
        const hits = raycaster.intersectObjects(level.camBlockers, false);
        if (hits.length > 0 && hits[0].distance < fullDist - 0.35 && hits[0].distance > 1.5) {
          desiredCamPos.copy(desiredCamLook).addScaledVector(rayDir, hits[0].distance - 0.35);
        }

        camPos.lerp(desiredCamPos, Math.min(1, 9.5 * dt));
        camLook.lerp(desiredCamLook, Math.min(1, 12 * dt));
        camera.position.copy(camPos);
        camera.lookAt(camLook);

        heroMode = !player.grounded ? "shock" : player.speedRatio > 0.12 ? "walk" : "stand";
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
            pos: new THREE.Vector3(3.4, 0, -17.6),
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
          onPhaseChange("complete");
        }
      }

      // Follow shadow frustum near camera focus
      const sunCenter = curPhase === "opening" ? camLook : player.pos;
      sun.target.position.set(sunCenter.x, sunCenter.y, sunCenter.z);
      sun.position.set(sunCenter.x + 14, sunCenter.y + 22, sunCenter.z + 10);
      sky.position.copy(camera.position);

      level.update(totalTime, player.gravDir, pulseAge, curPhase === "cutscene" ? cutsceneT : 0, openingAnomaly);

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
          tilt: player.speedRatio * 6,
          timeSec: totalTime,
          grounded: player.grounded,
        });
      }

      renderer.render(scene, camera);

      hudTimer += dt;
      if (hudTimer >= 0.066) {
        hudTimer = 0;
        const { objective, hint } = getObjective();
        onHudUpdate({
          phase: curPhase,
          objective,
          hint,
          nearbyInteractable: nearbyInter,
          gravDir: player.gravDir,
          orbsCollected: level.orbs.filter((o) => o.collected).length,
          orbsTotal: level.orbs.length,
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
        });
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      stopVo();
      ro.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      dom.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      hero.dispose();
      shadowWatcher.dispose();
      storyWorld.dispose();
      envRT.dispose();
      renderer.dispose();
      if (dom.parentNode === container) container.removeChild(dom);
    };
  }, [onHudUpdate, onPhaseChange, touchInputRef]);

  return <div ref={containerRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />;
};

/**
 * Root React Component for MindDoodlers: The Broken World (`src/game/App.tsx`).
 * Connects Level 1 and Level 2 — The Underground Pursuit with unified state & URL test hooks.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { loadFpsCap, saveFpsCap } from "../engine/performanceManager";
import type { GraphicsQuality } from "../engine/style_core";
import { initializeAdMob } from "./admob";
import { AdMobReviveModal } from "./AdMobReviveModal";
import { GameCanvas } from "./GameCanvas";
import { applyPendingOtaUpdate, subscribeOtaReady, type PendingOtaInfo } from "./otaUpdater";
import type { Level2State } from "./level2/types";
import type { Level3State } from "./level3/types";
import { normalizeLevel4State, type Level4State } from "./level4/types";
import { readGate } from "./level5/gateLogic";
import { loadLevel4Save } from "./level4/level4Logic";
import {
  detectRealMobile,
  loadGraphicsQuality,
  loadPlayerProgress,
  saveGraphicsQuality,
  setPersistedCurrentLevel,
} from "./progressStorage";
import { TouchHud } from "./TouchHud";
import type { ActiveLevel, GamePhase, HudSnapshot, InputState } from "./types";

const INITIAL_HUD: HudSnapshot = {
  activeLevel: 1,
  phase: "title",
  objective: "Explore the Forest",
  hint: null,
  nearbyInteractable: null,
  gravDir: -1,
  orbsCollected: 0,
  orbsTotal: 3,
  checkpointToast: null,
  cutsceneSubtitle: null,
  cutsceneProgress: 0,
  openingTitleAlpha: 0,
  elapsedSec: 0,
  gravityFlips: 0,
  fps: 60,
  level2: null,
  level3: null,
  level4: null,
};

export const App: React.FC = () => {
  const qs = new URLSearchParams(window.location.search);
  const initialStoryAt = (() => {
    const v = qs.get("storyAt");
    const n = v !== null ? Number(v) : NaN;
    return Number.isFinite(n) ? n : null;
  })();
  const initialPlayAt = qs.get("playAt");
  const initialAutostart = qs.get("autostart") === "1";
  const initialLevel2At = qs.get("level2At") as Level2State | null;
  const initialLevel3At = qs.get("level3At") as Level3State | null;
  const initialLevel4At = qs.get("level4At") ? normalizeLevel4State(qs.get("level4At")) : null;
  const bootLevel6 = qs.get("level") === "6";
  const bootLevel5 = qs.get("level") === "5";
  const bootLevel4 = qs.get("level") === "4" || Boolean(initialLevel4At);
  const bootLevel3 = !bootLevel4 && (qs.get("level") === "3" || Boolean(initialLevel3At));
  const bootLevel2 = !bootLevel4 && !bootLevel3 && (qs.get("level") === "2" || Boolean(initialLevel2At));
  const savedProgress = loadPlayerProgress();
  const explicitLevel1Query = Boolean(initialStoryAt !== null || initialPlayAt || qs.get("level") === "1");
  const initialActiveLevel: ActiveLevel = bootLevel6 ? 6 : bootLevel5 ? 5 : bootLevel4
    ? 4
    : bootLevel3
      ? 3
      : bootLevel2
        ? 2
        : explicitLevel1Query
          ? 1
          : savedProgress.currentLevel;

  const isMobile = detectRealMobile();

  const initialBootPhase: GamePhase = bootLevel6 || bootLevel5 ? "cutscene" : bootLevel4
    ? initialLevel4At === "LEVEL4_COMPLETE"
      ? "complete"
      : initialLevel4At === "CAVE_HEIST" || initialLevel4At === "WORLD_REBORN"
        ? "cutscene"
        : "playing"
    : bootLevel3
      ? initialLevel3At === "LEVEL3_COMPLETE"
        ? "complete"
        : initialLevel3At === "GIANT_AWAKENING" || initialLevel3At === "FINALE_RESTORE"
          ? "cutscene"
          : "playing"
      : bootLevel2
        ? initialLevel2At === "LEVEL2_COMPLETE"
          ? "complete"
          : "playing"
        : initialStoryAt !== null
          ? "opening"
          : initialPlayAt || initialAutostart
            ? "playing"
            : "title";

  const [activeLevel, setActiveLevel] = useState<ActiveLevel>(initialActiveLevel);
  const [savedLevel, setSavedLevel] = useState<ActiveLevel>(() =>
    savedProgress.currentLevel===6 || readGate()?.stage==="complete" ? 6 :
    loadLevel4Save().sagaCompleted ? 5 : savedProgress.currentLevel);
  const [phase, setPhase] = useState<GamePhase>(initialBootPhase);
  const [paused, setPaused] = useState(false);
  const [fpsCap, setFpsCap] = useState<30 | 60>(() => loadFpsCap(isMobile));
  const [renderSize, setRenderSize] = useState("");
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(() => {
    const qParam = qs.get("quality");
    if (qParam === "low" || qParam === "medium" || qParam === "high") return qParam;
    return loadGraphicsQuality(isMobile);
  });
  const [hud, setHud] = useState<HudSnapshot>({
    ...INITIAL_HUD,
    activeLevel: initialActiveLevel,
    phase: initialBootPhase,
  });
  const [resetSignal, setResetSignal] = useState(0);
  const [startOpeningSignal, setStartOpeningSignal] = useState(0);
  const [startLevel2Signal, setStartLevel2Signal] = useState(0);
  const [level2JumpRequest, setLevel2JumpRequest] = useState<{ state: Level2State; zone?: number; seq: number } | null>(null);
  const [startLevel3Signal, setStartLevel3Signal] = useState(0);
  const [level3JumpRequest, setLevel3JumpRequest] = useState<{ state: Level3State; seq: number } | null>(null);
  const [startLevel4Signal, setStartLevel4Signal] = useState(0);
  const [level6Request, setLevel6Request] = useState<{restart:boolean} | null>(null);
  const [level5Request, setLevel5Request] = useState<{restart:boolean} | null>(null);
  const [level4JumpRequest, setLevel4JumpRequest] = useState<{ state: Level4State; biome?: number; seq: number } | null>(null);
  const [skipCutsceneSignal, setSkipCutsceneSignal] = useState(0);
  const [respawnSignal, setRespawnSignal] = useState(0);
  const [reviveAdSignal, setReviveAdSignal] = useState(0);
  const [declineAdRestartSignal, setDeclineAdRestartSignal] = useState(0);
  const [otaReady, setOtaReady] = useState<PendingOtaInfo | null>(null);

  useEffect(() => subscribeOtaReady(setOtaReady), []);

  useEffect(() => {
    if (otaReady && phase === "title") {
      void applyPendingOtaUpdate();
    }
  }, [otaReady, phase]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void initializeAdMob();
    }, 1500);
    return () => window.clearTimeout(timer);
  }, []);

  const touchInputRef = useRef<InputState>({
    moveX: 0,
    moveY: 0,
    sprint: false,
    jumpPressed: false,
    interactPressed: false,
    duckHeld: false,
    attackPressed: false,
    dodgePressed: false,
    gravityPulsePressed: false,
    camDeltaYaw: 0,
    camDeltaPitch: 0,
  });

  // Sync game state to document.body.dataset.state for accessible/testable shell state
  useEffect(() => {
    const outOfHearts = Boolean(hud.level2?.outOfHearts || hud.level3?.outOfHearts || hud.level4?.outOfHearts);
    const bodyState = outOfHearts
      ? "out_of_hearts"
      : paused
        ? "paused"
        : phase === "title"
          ? "title"
          : phase === "complete"
            ? "gameover"
            : "playing";
    document.body.dataset.state = bodyState;
    document.body.dataset.level = String(activeLevel);
    document.body.dataset.quality = graphicsQuality;
  }, [phase, paused, activeLevel, hud.level2?.outOfHearts, hud.level3?.outOfHearts, hud.level4?.outOfHearts, graphicsQuality]);

  const handlePhaseChange = useCallback((next: GamePhase) => {
    setPhase(next);
    if (next !== "playing") setPaused(false);
    if (next === "complete") {
      const level=loadPlayerProgress().currentLevel;
      setSavedLevel(level===6 || readGate()?.stage==="complete" ? setPersistedCurrentLevel(6).currentLevel :
        loadLevel4Save().sagaCompleted ? 5 : level);
    }
  }, []);

  const handleActiveLevelChange = useCallback((lvl: ActiveLevel) => {
    setActiveLevel(lvl);
    if (lvl >= 2) {
      const updated = setPersistedCurrentLevel(lvl);
      setSavedLevel(updated.currentLevel);
    }
  }, []);

  const handleHudUpdate = useCallback((snap: HudSnapshot) => {
    setHud(snap);
  }, []);

  const requestLandscape = () => {
    const docEl = document.documentElement;
    if (docEl.requestFullscreen && isMobile) {
      docEl.requestFullscreen().catch(() => undefined);
    }
    const scr = window.screen as Screen & { orientation?: { lock?: (o: string) => Promise<void> } };
    if (scr.orientation?.lock) {
      scr.orientation.lock("landscape").catch(() => undefined);
    }
  };

  return (
    <div
      data-phase={phase}
      data-level={activeLevel}
      style={{ position: "relative", width: "100vw", height: "100vh", overflow: "hidden", background: "#0d1322" }}
    >
      <GameCanvas
        activeLevel={activeLevel}
        phase={phase}
        paused={paused}
        fpsCap={fpsCap}
        graphicsQuality={graphicsQuality}
        onRenderSize={setRenderSize}
        touchInputRef={touchInputRef}
        resetSignal={resetSignal}
        startOpeningSignal={startOpeningSignal}
        startLevel2Signal={startLevel2Signal}
        level2JumpRequest={level2JumpRequest}
        startLevel3Signal={startLevel3Signal}
        level3JumpRequest={level3JumpRequest}
        startLevel4Signal={startLevel4Signal}
        level5Request={level5Request}
        level6Request={level6Request}
        level4JumpRequest={level4JumpRequest}
        skipCutsceneSignal={skipCutsceneSignal}
        respawnSignal={respawnSignal}
        reviveAdSignal={reviveAdSignal}
        declineAdRestartSignal={declineAdRestartSignal}
        onPhaseChange={handlePhaseChange}
        onActiveLevelChange={handleActiveLevelChange}
        onTogglePause={() => setPaused((p) => !p)}
        onHudUpdate={handleHudUpdate}
      />
      <TouchHud
        hud={hud}
        savedLevel={savedLevel}
        paused={paused}
        fpsCap={fpsCap}
        graphicsQuality={graphicsQuality}
        renderSize={renderSize}
        isMobile={isMobile}
        touchInputRef={touchInputRef}
        onStartStory={() => {
          requestLandscape();
          setPaused(false);
          setStartOpeningSignal((s) => s + 1);
        }}
        onStartDirect={() => {
          requestLandscape();
          setPaused(false);
          setResetSignal((s) => s + 1);
        }}
        onStartLevel2={() => {
          requestLandscape();
          setPaused(false);
          const updated = setPersistedCurrentLevel(2);
          setSavedLevel(updated.currentLevel);
          setStartLevel2Signal((s) => s + 1);
        }}
        onJumpLevel2={(st, zone) => {
          requestLandscape();
          setPaused(false);
          const updated = setPersistedCurrentLevel(2);
          setSavedLevel(updated.currentLevel);
          setLevel2JumpRequest((prev) => ({ state: st, zone, seq: (prev?.seq ?? 0) + 1 }));
        }}
        onStartLevel3={() => {
          requestLandscape();
          setPaused(false);
          const updated = setPersistedCurrentLevel(3);
          setSavedLevel(updated.currentLevel);
          setStartLevel3Signal((s) => s + 1);
        }}
        onJumpLevel3={(st) => {
          requestLandscape();
          setPaused(false);
          const updated = setPersistedCurrentLevel(3);
          setSavedLevel(updated.currentLevel);
          setLevel3JumpRequest((prev) => ({ state: st, seq: (prev?.seq ?? 0) + 1 }));
        }}
        onStartLevel6={(restart=false) => {
          requestLandscape();
          setPaused(false);
          setSavedLevel(setPersistedCurrentLevel(6).currentLevel);
          setLevel6Request({restart});
        }}
        onStartLevel5={(restart=false) => {
          requestLandscape();
          setPaused(false);
          setSavedLevel(setPersistedCurrentLevel(5).currentLevel);
          setLevel5Request({restart});
        }}
        onStartLevel4={() => {
          requestLandscape();
          setPaused(false);
          const updated = setPersistedCurrentLevel(4, { level3Completed: true });
          setSavedLevel(updated.currentLevel);
          setStartLevel4Signal((s) => s + 1);
        }}
        onJumpLevel4={(st, biome) => {
          if (st !== "OZ_CHASE" && st !== "TRAP_ESCAPE") requestLandscape();
          setPaused(false);
          const updated = setPersistedCurrentLevel(4);
          setSavedLevel(updated.currentLevel);
          setLevel4JumpRequest((prev) => ({ state: st, biome, seq: (prev?.seq ?? 0) + 1 }));
        }}
        onReplay={() => {
          setPaused(false);
          setResetSignal((s) => s + 1);
        }}
        onSkipCutscene={() => setSkipCutsceneSignal((s) => s + 1)}
        onRespawn={() => setRespawnSignal((s) => s + 1)}
        onTogglePause={() => setPaused((p) => !p)}
        onToggleFps={() =>
          setFpsCap((c) => {
            const next: 30 | 60 = c === 60 ? 30 : 60;
            saveFpsCap(next);
            return next;
          })
        }
        onSelectGraphicsQuality={(value) => {
          saveGraphicsQuality(value);
          setGraphicsQuality(value);
        }}
        onReturnTitle={() => {
          setPaused(false);
          setPhase("title");
        }}
      />
      {hud.activeLevel === 2 && hud.level2?.outOfHearts && phase !== "title" && (
        <AdMobReviveModal
          levelNumber={2}
          outReason={hud.level2.outReason}
          outLocationLabel={hud.level2.outLocationLabel}
          onClaimRevive={() => {
            setPaused(false);
            setHud((prev) =>
              prev.level2
                ? { ...prev, level2: { ...prev.level2, outOfHearts: false, playerHp: 3 } }
                : prev,
            );
            setReviveAdSignal((s) => s + 1);
          }}
          onDeclineAndRestart={() => {
            setPaused(false);
            setHud((prev) =>
              prev.level2
                ? { ...prev, level2: { ...prev.level2, outOfHearts: false, playerHp: 3 } }
                : prev,
            );
            setDeclineAdRestartSignal((s) => s + 1);
          }}
        />
      )}
      {hud.activeLevel === 3 && hud.level3?.outOfHearts && phase !== "title" && (
        <AdMobReviveModal
          levelNumber={3}
          outReason={hud.level3.outReason}
          outLocationLabel={hud.level3.outLocationLabel}
          onClaimRevive={() => {
            setPaused(false);
            setHud((prev) =>
              prev.level3
                ? { ...prev, level3: { ...prev.level3, outOfHearts: false, playerHp: 3 } }
                : prev,
            );
            setReviveAdSignal((s) => s + 1);
          }}
          onDeclineAndRestart={() => {
            setPaused(false);
            setHud((prev) =>
              prev.level3
                ? { ...prev, level3: { ...prev.level3, outOfHearts: false, playerHp: 3 } }
                : prev,
            );
            setDeclineAdRestartSignal((s) => s + 1);
          }}
        />
      )}
      {hud.activeLevel === 4 && hud.level4?.outOfHearts && phase !== "title" && (
        <AdMobReviveModal
          levelNumber={4}
          outReason={hud.level4.outReason}
          outLocationLabel={hud.level4.outLocationLabel}
          onClaimRevive={() => {
            setPaused(false);
            setHud((prev) =>
              prev.level4
                ? { ...prev, level4: { ...prev.level4, outOfHearts: false, playerHp: 3 } }
                : prev,
            );
            setReviveAdSignal((s) => s + 1);
          }}
          onDeclineAndRestart={() => {
            setPaused(false);
            setHud((prev) =>
              prev.level4
                ? { ...prev, level4: { ...prev.level4, outOfHearts: false, playerHp: 3 } }
                : prev,
            );
            setDeclineAdRestartSignal((s) => s + 1);
          }}
        />
      )}
      {otaReady && (paused || phase === "complete") && (
        <button
          type="button"
          onClick={() => void applyPendingOtaUpdate()}
          style={{
            position: "absolute",
            top: 14,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 90,
            padding: "8px 16px",
            borderRadius: 999,
            border: "1px solid rgba(125, 211, 252, 0.7)",
            background: "rgba(15, 23, 42, 0.92)",
            color: "#e0f2fe",
            fontWeight: 700,
            fontSize: 13,
            boxShadow: "0 6px 20px rgba(0,0,0,0.45)",
            cursor: "pointer",
          }}
        >
          Update v{otaReady.version} ready · Tap to apply
        </button>
      )}
    </div>
  );
};

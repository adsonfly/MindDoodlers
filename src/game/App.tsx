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
import type { Level2State } from "./level2/types";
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
  const bootLevel2 = qs.get("level") === "2" || Boolean(initialLevel2At);
  const savedProgress = loadPlayerProgress();
  const explicitLevel1Query = Boolean(initialStoryAt !== null || initialPlayAt || qs.get("level") === "1");
  const initialActiveLevel: ActiveLevel = bootLevel2 ? 2 : explicitLevel1Query ? 1 : savedProgress.currentLevel;

  const isMobile = detectRealMobile();

  const [activeLevel, setActiveLevel] = useState<ActiveLevel>(initialActiveLevel);
  const [savedLevel, setSavedLevel] = useState<ActiveLevel>(savedProgress.currentLevel);
  const [phase, setPhase] = useState<GamePhase>(
    bootLevel2
      ? initialLevel2At === "LEVEL2_COMPLETE"
        ? "complete"
        : "playing"
      : initialStoryAt !== null
        ? "opening"
        : initialPlayAt || initialAutostart
          ? "playing"
          : "title",
  );
  const [paused, setPaused] = useState(false);
  const [fpsCap, setFpsCap] = useState<30 | 60>(() => loadFpsCap(isMobile));
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(() => {
    const qParam = qs.get("quality");
    if (qParam === "low" || qParam === "medium" || qParam === "high") return qParam;
    return loadGraphicsQuality(isMobile);
  });
  const [hud, setHud] = useState<HudSnapshot>({
    ...INITIAL_HUD,
    activeLevel: initialActiveLevel,
    phase: bootLevel2 ? (initialLevel2At === "LEVEL2_COMPLETE" ? "complete" : "playing") : "title",
  });
  const [resetSignal, setResetSignal] = useState(0);
  const [startOpeningSignal, setStartOpeningSignal] = useState(0);
  const [startLevel2Signal, setStartLevel2Signal] = useState(0);
  const [level2JumpRequest, setLevel2JumpRequest] = useState<{ state: Level2State; zone?: number; seq: number } | null>(null);
  const [skipCutsceneSignal, setSkipCutsceneSignal] = useState(0);
  const [respawnSignal, setRespawnSignal] = useState(0);
  const [reviveAdSignal, setReviveAdSignal] = useState(0);
  const [declineAdRestartSignal, setDeclineAdRestartSignal] = useState(0);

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
    const bodyState = hud.level2?.outOfHearts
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
  }, [phase, paused, activeLevel, hud.level2?.outOfHearts, graphicsQuality]);

  const handlePhaseChange = useCallback((next: GamePhase) => {
    setPhase(next);
    if (next !== "playing") setPaused(false);
    if (next === "complete") {
      setSavedLevel(loadPlayerProgress().currentLevel);
    }
  }, []);

  const handleActiveLevelChange = useCallback((lvl: ActiveLevel) => {
    setActiveLevel(lvl);
    if (lvl === 2) {
      const updated = setPersistedCurrentLevel(2);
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
        touchInputRef={touchInputRef}
        resetSignal={resetSignal}
        startOpeningSignal={startOpeningSignal}
        startLevel2Signal={startLevel2Signal}
        level2JumpRequest={level2JumpRequest}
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
        onCycleGraphicsQuality={() =>
          setGraphicsQuality((cur) => {
            const next: GraphicsQuality = cur === "low" ? "medium" : cur === "medium" ? "high" : "low";
            saveGraphicsQuality(next);
            return next;
          })
        }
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
    </div>
  );
};

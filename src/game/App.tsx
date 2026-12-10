/**
 * Root React Component for MindDoodlers: The Broken World (`src/game/App.tsx`).
 */
import React, { useCallback, useRef, useState } from "react";
import { GameCanvas } from "./GameCanvas";
import { TouchHud } from "./TouchHud";
import type { GamePhase, HudSnapshot, InputState } from "./types";

const INITIAL_HUD: HudSnapshot = {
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
};

export const App: React.FC = () => {
  const initialStoryAt = (() => {
    const v = new URLSearchParams(window.location.search).get("storyAt");
    const n = v !== null ? Number(v) : NaN;
    return Number.isFinite(n) ? n : null;
  })();
  const initialPlayAt = new URLSearchParams(window.location.search).get("playAt");
  const initialAutostart = new URLSearchParams(window.location.search).get("autostart") === "1";

  const isMobile =
    typeof window !== "undefined" &&
    (window.innerWidth < 1024 || "ontouchstart" in window || navigator.maxTouchPoints > 0);

  const [phase, setPhase] = useState<GamePhase>(
    initialStoryAt !== null ? "opening" : initialPlayAt || initialAutostart ? "playing" : "title",
  );
  const [fpsCap, setFpsCap] = useState<30 | 60>(isMobile ? 30 : 60);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [resetSignal, setResetSignal] = useState(0);
  const [startOpeningSignal, setStartOpeningSignal] = useState(0);
  const [skipCutsceneSignal, setSkipCutsceneSignal] = useState(0);
  const [respawnSignal, setRespawnSignal] = useState(0);

  const touchInputRef = useRef<InputState>({
    moveX: 0,
    moveY: 0,
    sprint: false,
    jumpPressed: false,
    interactPressed: false,
    camDeltaYaw: 0,
    camDeltaPitch: 0,
  });

  const handlePhaseChange = useCallback((next: GamePhase) => {
    setPhase(next);
  }, []);

  const handleHudUpdate = useCallback((snap: HudSnapshot) => {
    setHud(snap);
  }, []);

  const requestLandscape = () => {
    const docEl = document.documentElement;
    if (docEl.requestFullscreen && window.innerWidth < 1024) {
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
      style={{ position: "relative", width: "100vw", height: "100vh", overflow: "hidden", background: "#0d1322" }}
    >
      <GameCanvas
        phase={phase}
        fpsCap={fpsCap}
        touchInputRef={touchInputRef}
        resetSignal={resetSignal}
        startOpeningSignal={startOpeningSignal}
        skipCutsceneSignal={skipCutsceneSignal}
        respawnSignal={respawnSignal}
        onPhaseChange={handlePhaseChange}
        onHudUpdate={handleHudUpdate}
      />
      <TouchHud
        hud={hud}
        fpsCap={fpsCap}
        touchInputRef={touchInputRef}
        onStartStory={() => {
          requestLandscape();
          setStartOpeningSignal((s) => s + 1);
        }}
        onStartDirect={() => {
          requestLandscape();
          setResetSignal((s) => s + 1);
        }}
        onReplay={() => setResetSignal((s) => s + 1)}
        onSkipCutscene={() => setSkipCutsceneSignal((s) => s + 1)}
        onRespawn={() => setRespawnSignal((s) => s + 1)}
        onToggleFps={() => setFpsCap((c) => (c === 60 ? 30 : 60))}
      />
    </div>
  );
};

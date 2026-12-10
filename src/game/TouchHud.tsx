/**
 * Clean, Uncluttered Android Multi-Touch Landscape HUD & Story Overlays (`src/game/TouchHud.tsx`).
 */
import React, { useRef, useState } from "react";
import { sound } from "./audio";
import type { HudSnapshot, InputState } from "./types";

interface TouchHudProps {
  hud: HudSnapshot;
  fpsCap: 30 | 60;
  touchInputRef: React.MutableRefObject<InputState>;
  onStartStory: () => void;
  onStartDirect: () => void;
  onReplay: () => void;
  onSkipCutscene: () => void;
  onRespawn: () => void;
  onToggleFps: () => void;
}

const JOY_RADIUS = 56;

export const TouchHud: React.FC<TouchHudProps> = ({
  hud,
  fpsCap,
  touchInputRef,
  onStartStory,
  onStartDirect,
  onReplay,
  onSkipCutscene,
  onRespawn,
  onToggleFps,
}) => {
  const [muted, setMuted] = useState(sound.isMuted());
  const [menuOpen, setMenuOpen] = useState(false);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number; active: boolean; sprint: boolean }>({
    x: 0,
    y: 0,
    active: false,
    sprint: false,
  });

  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const camPointerId = useRef<number | null>(null);
  const camPrev = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const toggleMute = () => {
    const next = !muted;
    sound.setMuted(next);
    setMuted(next);
  };

  const onJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== null) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    joyPointerId.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    joyOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(e.clientX, e.clientY);
  };

  const updateJoy = (px: number, py: number) => {
    const dx = px - joyOrigin.current.x;
    const dy = py - joyOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(JOY_RADIUS, dist);
    const ang = Math.atan2(dy, dx);
    const kx = Math.cos(ang) * clamped;
    const ky = Math.sin(ang) * clamped;
    const normX = kx / JOY_RADIUS;
    const normY = -ky / JOY_RADIUS;
    const sprint = clamped / JOY_RADIUS > 0.78;
    touchInputRef.current.moveX = normX;
    touchInputRef.current.moveY = normY;
    touchInputRef.current.sprint = sprint;
    setJoyKnob({ x: kx, y: ky, active: true, sprint });
  };

  const onJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerId.current) return;
    e.stopPropagation();
    updateJoy(e.clientX, e.clientY);
  };

  const onJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerId.current) return;
    e.stopPropagation();
    joyPointerId.current = null;
    touchInputRef.current.moveX = 0;
    touchInputRef.current.moveY = 0;
    touchInputRef.current.sprint = false;
    setJoyKnob({ x: 0, y: 0, active: false, sprint: false });
  };

  const onCamDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (camPointerId.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    camPointerId.current = e.pointerId;
    camPrev.current = { x: e.clientX, y: e.clientY };
  };

  const onCamMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== camPointerId.current) return;
    const dx = e.clientX - camPrev.current.x;
    const dy = e.clientY - camPrev.current.y;
    camPrev.current = { x: e.clientX, y: e.clientY };
    touchInputRef.current.camDeltaYaw -= dx * 0.0065;
    touchInputRef.current.camDeltaPitch += dy * 0.005;
  };

  const onCamUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== camPointerId.current) return;
    camPointerId.current = null;
  };

  const formatTime = (sec: number) => {
    const s = Math.floor(sec);
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem.toString().padStart(2, "0")}`;
  };

  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }}>
      {/* TITLE SCREEN */}
      {hud.phase === "title" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "auto",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            background: "linear-gradient(180deg, rgba(10,16,32,0.48) 0%, rgba(10,16,32,0.82) 100%)",
            padding: 24,
            textAlign: "center",
            color: "#f8fafc",
          }}
        >
          <div
            style={{
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: 3,
              color: "#38bdf8",
              textTransform: "uppercase",
              marginBottom: 8,
            }}
          >
            MindDoodlers · Season 1
          </div>
          <h1
            style={{
              margin: 0,
              fontSize: "clamp(28px, 5vw, 52px)",
              fontWeight: 900,
              letterSpacing: -0.5,
              textShadow: "0 4px 20px rgba(0,0,0,0.6)",
            }}
          >
            The Broken World
          </h1>
          <p
            style={{
              margin: "10px 0 24px",
              maxWidth: 500,
              fontSize: "clamp(13px, 2vw, 16px)",
              color: "#cbd5e1",
              lineHeight: 1.45,
            }}
          >
            Level 1 — <strong>The Glowing Flower</strong>. Discover why gravity is breaking,
            uncover the ancient machine, and survive what lies beyond the tower.
          </p>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "center" }}>
            <button
              onClick={() => {
                sound.unlock();
                onStartStory();
              }}
              style={{
                background: "linear-gradient(135deg, #0ea5e9, #2563eb)",
                color: "#ffffff",
                border: "2px solid rgba(255,255,255,0.4)",
                borderRadius: 999,
                padding: "14px 36px",
                fontSize: 17,
                fontWeight: 800,
                cursor: "pointer",
                boxShadow: "0 10px 30px rgba(14,165,233,0.45)",
              }}
            >
              ▶ START STORY
            </button>
            <button
              onClick={() => {
                sound.unlock();
                onStartDirect();
              }}
              style={{
                background: "rgba(15, 23, 42, 0.72)",
                color: "#e2e8f0",
                border: "1.5px solid rgba(255,255,255,0.28)",
                borderRadius: 999,
                padding: "14px 24px",
                fontSize: 15,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Play Level 1 Directly
            </button>
          </div>
        </div>
      )}

      {/* OPENING STORY & ENDING CUTSCENE OVERLAY */}
      {(hud.phase === "opening" || hud.phase === "cutscene") && (
        <>
          <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "10%", background: "#05070e" }} />
          <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "14%", background: "#05070e" }} />

          {/* Title Card Reveal at end of 70s opening */}
          {hud.phase === "opening" && (hud.openingTitleAlpha ?? 0) > 0.04 && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                opacity: hud.openingTitleAlpha,
                textAlign: "center",
                pointerEvents: "none",
              }}
            >
              <div style={{ fontSize: 14, fontWeight: 900, letterSpacing: 4, color: "#7dd3fc", textShadow: "0 2px 12px rgba(0,0,0,0.9)" }}>
                MINDDOODLERS
              </div>
              <div
                style={{
                  fontSize: "clamp(32px, 6vw, 58px)",
                  fontWeight: 900,
                  color: "#ffffff",
                  textShadow: "0 6px 32px rgba(0,0,0,0.85)",
                }}
              >
                THE BROKEN WORLD
              </div>
            </div>
          )}

          <button
            onClick={onSkipCutscene}
            style={{
              ...pillBtnStyle,
              position: "absolute",
              top: "max(14px, env(safe-area-inset-top))",
              right: "max(18px, env(safe-area-inset-right))",
              pointerEvents: "auto",
              padding: "8px 16px",
              fontSize: 13,
            }}
          >
            {hud.phase === "opening" ? "Skip Story ⏭" : "Skip ⏭"}
          </button>

          {hud.cutsceneSubtitle && (
            <div
              style={{
                position: "absolute",
                bottom: 18,
                left: "50%",
                transform: "translateX(-50%)",
                color: "#f8fafc",
                fontSize: "clamp(14px, 2.2vw, 19px)",
                fontWeight: 700,
                textAlign: "center",
                textShadow: "0 2px 10px rgba(0,0,0,0.9)",
                maxWidth: "84%",
              }}
            >
              {hud.cutsceneSubtitle}
            </div>
          )}
        </>
      )}

      {/* CLEAN PLAYING HUD (NO DEBUG CLUTTER) */}
      {hud.phase === "playing" && (
        <>
          <div
            onPointerDown={onCamDown}
            onPointerMove={onCamMove}
            onPointerUp={onCamUp}
            onPointerCancel={onCamUp}
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              width: "58%",
              height: "100%",
              pointerEvents: "auto",
              touchAction: "none",
            }}
          />

          {/* Top Bar with Safe-Area Clearance */}
          <div
            style={{
              position: "absolute",
              top: "max(14px, env(safe-area-inset-top))",
              left: "max(16px, env(safe-area-inset-left))",
              right: "max(16px, env(safe-area-inset-right))",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <div
                style={{
                  background: "rgba(15, 23, 42, 0.65)",
                  backdropFilter: "blur(6px)",
                  border: "1px solid rgba(255,255,255,0.16)",
                  borderRadius: 12,
                  padding: "6px 12px",
                  color: "#f8fafc",
                  fontSize: 13,
                  fontWeight: 800,
                }}
              >
                {hud.objective}
              </div>

              <div
                style={{
                  background: hud.gravDir > 0 ? "rgba(14, 165, 233, 0.88)" : "rgba(15, 23, 42, 0.65)",
                  border: "1px solid rgba(255,255,255,0.2)",
                  borderRadius: 12,
                  padding: "6px 10px",
                  color: "#fff",
                  fontSize: 12,
                  fontWeight: 800,
                }}
              >
                {hud.gravDir > 0 ? "↑ INVERTED" : "↓ NORMAL"}
              </div>

              <div
                style={{
                  background: "rgba(15, 23, 42, 0.65)",
                  border: "1px solid rgba(250, 204, 21, 0.4)",
                  borderRadius: 12,
                  padding: "6px 10px",
                  color: "#fde047",
                  fontSize: 12,
                  fontWeight: 800,
                }}
              >
                ✦ {hud.orbsCollected}/{hud.orbsTotal}
              </div>
            </div>

            <button
              onClick={() => setMenuOpen((o) => !o)}
              style={{ ...pillBtnStyle, pointerEvents: "auto", padding: "7px 12px" }}
              title="Menu & Settings"
            >
              ⚙ Menu
            </button>
          </div>

          {/* Toast Pill */}
          {hud.checkpointToast && (
            <div
              style={{
                position: "absolute",
                top: 64,
                left: "50%",
                transform: "translateX(-50%)",
                background: "rgba(14, 165, 233, 0.92)",
                color: "#fff",
                padding: "6px 16px",
                borderRadius: 999,
                fontSize: 13,
                fontWeight: 800,
                boxShadow: "0 6px 20px rgba(0,0,0,0.35)",
              }}
            >
              {hud.checkpointToast}
            </div>
          )}

          {/* Clean Hint (Hidden when Interact button is visible so they never overlap) */}
          {hud.hint && !hud.nearbyInteractable && (
            <div
              style={{
                position: "absolute",
                bottom: 18,
                left: "50%",
                transform: "translateX(-50%)",
                background: "rgba(15, 23, 42, 0.62)",
                color: "#e2e8f0",
                padding: "6px 14px",
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 600,
                textAlign: "center",
                maxWidth: "44%",
              }}
            >
              {hud.hint}
            </div>
          )}

          {/* LEFT VIRTUAL JOYSTICK */}
          <div
            onPointerDown={onJoyDown}
            onPointerMove={onJoyMove}
            onPointerUp={onJoyUp}
            onPointerCancel={onJoyUp}
            style={{
              position: "absolute",
              left: "max(24px, env(safe-area-inset-left))",
              bottom: 22,
              width: 124,
              height: 124,
              borderRadius: "50%",
              background: "rgba(15, 23, 42, 0.34)",
              border: joyKnob.sprint ? "2.5px solid #38bdf8" : "2px solid rgba(255,255,255,0.28)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              pointerEvents: "auto",
              touchAction: "none",
            }}
          >
            <div
              style={{
                width: 50,
                height: 50,
                borderRadius: "50%",
                background: joyKnob.active
                  ? joyKnob.sprint
                    ? "rgba(56, 189, 248, 0.92)"
                    : "rgba(255, 255, 255, 0.88)"
                  : "rgba(255, 255, 255, 0.65)",
                boxShadow: "0 4px 12px rgba(0,0,0,0.35)",
                transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
              }}
            />
          </div>

          {/* RIGHT ACTION BUTTONS */}
          <div
            style={{
              position: "absolute",
              right: "max(24px, env(safe-area-inset-right))",
              bottom: 24,
              display: "flex",
              alignItems: "flex-end",
              gap: 14,
              pointerEvents: "auto",
            }}
          >
            {hud.nearbyInteractable && (
              <button
                onPointerDown={(e) => {
                  e.stopPropagation();
                  sound.unlock();
                  touchInputRef.current.interactPressed = true;
                }}
                style={{
                  background: "linear-gradient(135deg, #22d3ee, #0284c7)",
                  color: "#fff",
                  border: "2px solid #ffffff",
                  borderRadius: 999,
                  padding: "13px 18px",
                  fontSize: 14,
                  fontWeight: 900,
                  cursor: "pointer",
                  boxShadow: "0 0 24px rgba(34, 211, 238, 0.75)",
                }}
              >
                ✦ {hud.nearbyInteractable.label}
              </button>
            )}

            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                sound.unlock();
                touchInputRef.current.jumpPressed = true;
              }}
              style={{
                width: 80,
                height: 80,
                borderRadius: "50%",
                background: "rgba(255, 255, 255, 0.22)",
                border: "2.5px solid rgba(255, 255, 255, 0.72)",
                color: "#ffffff",
                fontSize: 14,
                fontWeight: 900,
                cursor: "pointer",
                backdropFilter: "blur(4px)",
                boxShadow: "0 6px 18px rgba(0,0,0,0.35)",
              }}
            >
              JUMP
            </button>
          </div>

          {/* PAUSE / SETTINGS DRAWER */}
          {menuOpen && (
            <div
              onClick={() => setMenuOpen(false)}
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "auto",
                background: "rgba(7, 11, 22, 0.72)",
                backdropFilter: "blur(6px)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  background: "#0f172a",
                  border: "1px solid rgba(255,255,255,0.2)",
                  borderRadius: 18,
                  padding: 22,
                  width: 300,
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  color: "#f8fafc",
                }}
              >
                <div style={{ fontSize: 16, fontWeight: 900, textAlign: "center", marginBottom: 4 }}>
                  Game Menu
                </div>
                <button
                  onClick={() => {
                    onRespawn();
                    setMenuOpen(false);
                  }}
                  style={menuBtnStyle}
                >
                  ↺ Respawn at Checkpoint
                </button>
                <button onClick={onToggleFps} style={menuBtnStyle}>
                  ⚡ Performance: {fpsCap} FPS ({hud.fps} live)
                </button>
                <button onClick={toggleMute} style={menuBtnStyle}>
                  {muted ? "🔇 Audio: Muted" : "🔊 Audio: On"}
                </button>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    onStartStory();
                  }}
                  style={menuBtnStyle}
                >
                  🎬 Replay Opening Story
                </button>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    onReplay();
                  }}
                  style={menuBtnStyle}
                >
                  ⟳ Restart Level 1
                </button>
                <button
                  onClick={() => setMenuOpen(false)}
                  style={{ ...menuBtnStyle, background: "#0284c7", borderColor: "#38bdf8" }}
                >
                  Resume
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* LEVEL COMPLETE OVERLAY */}
      {hud.phase === "complete" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "auto",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(9, 13, 24, 0.85)",
            backdropFilter: "blur(8px)",
            color: "#f8fafc",
            textAlign: "center",
            padding: 24,
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 800, color: "#38bdf8", letterSpacing: 2.5 }}>
            CHAPTER 1 COMPLETE
          </div>
          <h2 style={{ margin: "6px 0 8px", fontSize: "clamp(26px, 4.5vw, 44px)", fontWeight: 900 }}>
            The Glowing Flower Solved!
          </h2>
          <p style={{ margin: "0 0 20px", maxWidth: 480, color: "#cbd5e1", fontSize: 15, lineHeight: 1.45 }}>
            The hidden staircase beneath the Ancient Tower is open—and someone is watching from the shadows.
            <br />
            <strong>Next: Level 2 — The Upside-Down Trail</strong>
          </p>
          <div style={{ display: "flex", gap: 14, marginBottom: 24, flexWrap: "wrap", justifyContent: "center" }}>
            <div style={statCardStyle}>
              <div style={{ fontSize: 11, color: "#94a3b8" }}>TIME</div>
              <div style={{ fontSize: 20, fontWeight: 900 }}>{formatTime(hud.elapsedSec)}</div>
            </div>
            <div style={statCardStyle}>
              <div style={{ fontSize: 11, color: "#94a3b8" }}>MEMORY ORBS</div>
              <div style={{ fontSize: 20, fontWeight: 900, color: "#fde047" }}>
                {hud.orbsCollected}/{hud.orbsTotal}
              </div>
            </div>
            <div style={statCardStyle}>
              <div style={{ fontSize: 11, color: "#94a3b8" }}>GRAVITY FLIPS</div>
              <div style={{ fontSize: 20, fontWeight: 900, color: "#38bdf8" }}>{hud.gravityFlips}</div>
            </div>
          </div>
          <button
            onClick={() => {
              sound.unlock();
              onReplay();
            }}
            style={{
              background: "linear-gradient(135deg, #0ea5e9, #2563eb)",
              color: "#fff",
              border: "2px solid rgba(255,255,255,0.35)",
              borderRadius: 999,
              padding: "13px 34px",
              fontSize: 16,
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            Replay Level 1
          </button>
        </div>
      )}
    </div>
  );
};

const pillBtnStyle: React.CSSProperties = {
  background: "rgba(15, 23, 42, 0.72)",
  color: "#f8fafc",
  border: "1px solid rgba(255,255,255,0.22)",
  borderRadius: 10,
  padding: "7px 11px",
  fontSize: 12,
  fontWeight: 700,
  cursor: "pointer",
};

const menuBtnStyle: React.CSSProperties = {
  background: "rgba(30, 41, 59, 0.9)",
  color: "#f8fafc",
  border: "1px solid rgba(255,255,255,0.16)",
  borderRadius: 10,
  padding: "10px 14px",
  fontSize: 13,
  fontWeight: 700,
  cursor: "pointer",
  textAlign: "center",
};

const statCardStyle: React.CSSProperties = {
  background: "rgba(30, 41, 59, 0.85)",
  border: "1px solid rgba(255,255,255,0.16)",
  borderRadius: 12,
  padding: "10px 18px",
  minWidth: 110,
};

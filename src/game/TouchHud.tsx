/** Landscape controls, world map, action prompts and chapter results. */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { getPresetDisplayName } from "../engine/performanceManager";
import type { GraphicsQuality } from "../engine/style_core";
import { sound } from "./audio";
import type { Level2State } from "./level2/types";
import type { Level3State } from "./level3/types";
import { formatChaseClock } from "./level4/level4Logic";
import type { Level4State } from "./level4/types";
import type { ActiveLevel, HudSnapshot, InputState } from "./types";
import { WorldMap } from "./WorldMap";
import { steps } from "./level5/guide";
import "./adventure.css";
import { ArmourBar, DuelControls } from "./level6/DuelHud";
import { RunnerHud } from "./level4/RunnerHud";

interface TouchHudProps {
  hud: HudSnapshot;
  savedLevel?: ActiveLevel;
  paused: boolean;
  fpsCap: 30 | 60;
  graphicsQuality: GraphicsQuality;
  renderSize: string;
  isMobile: boolean;
  touchInputRef: React.MutableRefObject<InputState>;
  onStartStory: () => void;
  onStartDirect: () => void;
  onStartLevel2: () => void;
  onJumpLevel2: (st: Level2State, zone?: number) => void;
  onStartLevel3: () => void;
  onJumpLevel3: (st: Level3State) => void;
  onStartLevel4: () => void;
  onStartLevel6: (restart?:boolean) => void;
  onStartLevel5: (restart?:boolean) => void;
  onJumpLevel4: (st: Level4State, biome?: number) => void;
  onReplay: () => void;
  onSkipCutscene: () => void;
  onRespawn: () => void;
  onTogglePause: () => void;
  onToggleFps: () => void;
  onSelectGraphicsQuality: (quality: GraphicsQuality) => void;
  onReturnTitle: () => void;
}

const JOY_RADIUS = 56;

const HeartPip: React.FC<{ filled: boolean }> = React.memo(({ filled }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
      fill={filled ? "#ef4444" : "rgba(30, 41, 59, 0.72)"}
      stroke="#1e1424"
      strokeWidth="2.2"
    />
    {filled && <circle cx="8.5" cy="7.5" r="1.6" fill="#fecaca" />}
  </svg>
));

function missionText(hud: HudSnapshot): string {
  const {level2: town, level3: tower, level4: rift} = hud;
  if (hud.activeLevel === 1) {
    if (hud.gravDir > 0) return "↑ Cross upside down";
    return hud.objective.includes("Tower") ? "Wake the tower" : "Cross the canyon";
  }
  if (town?.state === "TOWN_EXPLORE") return "Inspect the glowing Core";
  if (town?.state === "SLIDE_CHASE") return town.chaseZoneLabel ?? "Follow the thief";
  if (town?.state === "BOSS_COMBAT") return ["Dodge slams • Hit armor", "Avoid falling stones", "Use the gravity device"][town.enemyPhase-1] ?? hud.objective;
  if (tower?.state === "TOWER_COURTYARD") return tower.relaysActivated < tower.relaysTotal ? "Light the relays" : "Cross the bridge";
  if (tower?.state === "CLOCKWORK_ASCENT") return "Climb the tower";
  if (tower?.state === "GIANT_BOSS") return tower.bossStaggered ? "Strike the exposed core" :
    ["Hit the glowing wrist", "Use gravity anchors", "Shatter the red core"][tower.bossPhase-1] ?? hud.objective;
  if (rift?.state === "CAVE_HEIST") return "Steal the Sacred Diamond";
  if (rift?.state === "OZ_CHASE") return `${rift.biomeName} · ◆ ${rift.shardsCollected}`;
  if (rift?.state === "TRAP_ESCAPE") return rift.trapStage === "fall" || rift.trapStage === "done" ? "The Giant fell!" : "Spring the trap!";
  if (rift?.state === "ALTAR_FINALE") return rift.altarSealBroken ? "Place the Diamond in the Altar" : "Shatter the Crystal Seal";
  if (rift?.state === "WORLD_REBORN") return "The World is Restored!";
  return hud.objective;
}

function missionHint(hud: HudSnapshot) {
  if (hud.nearbyInteractable || !hud.hint) return null;
  if (hud.activeLevel>=5) return hud.hint;
  if (hud.activeLevel === 1) return hud.gravDir > 0 ? "Jump toward the gold flower" :
    hud.objective.includes("Tower") ? "Stand on the glowing rune" : "Find the blue flower";
  if (hud.level4?.state === "OZ_CHASE") {
    if (hud.level4.pendingTurnDir) return hud.level4.pendingTurnDir === "left" ? "◀ TURN LEFT!" : "TURN RIGHT! ▶";
    return hud.hint;
  }
  if (hud.level4?.state === "TRAP_ESCAPE" || hud.level4?.state === "ALTAR_FINALE") return hud.hint;
  if (hud.level3?.state === "CLOCKWORK_ASCENT") return "Pulse slows pendulums";
  if (hud.level3?.state === "TOWER_COURTYARD") return hud.level3.relaysActivated < 2 ? "Visit both gold rings" : null;
  if (hud.level2?.state === "TOWN_EXPLORE") return null;
  if (hud.level2?.hudMode === "explore") return hud.hint;
  return null;
}

function Mission({ hud }: {hud: HudSnapshot}) {
  if (hud.activeLevel===6 && hud.level6) {
    if(hud.level6.duel)return <ArmourBar fight={hud.level6.duel} hearts={hud.level6.hearts}/>;
    const {stage,ready,hearts,danger,flying,secret}=hud.level6;
    const area=stage==="soar"?"Sky passage":stage==="wire"?"Silent mill":"Hanging garden";
    return <div className="gate-mission sky-mission" data-testid="sky-objective" data-storm={danger}>
      <div>
        <small>{danger?"Lightning":ready?"In reach":area}</small>
        <strong>{hud.objective}</strong>
      </div>
      <div className="sky-score">
        {flying && <span aria-label={hearts+" kite hearts"}>{"♥".repeat(hearts)}{"♡".repeat(3-hearts)}</span>}
        <b>♦ {hud.orbsCollected}{secret?" ★":""}</b>
      </div>
    </div>;
  }
  if (hud.activeLevel===5 && hud.level5) {
    const {step,distance,ready,jump}=hud.level5;
    return <div className="gate-mission" data-testid="gate-objective">
      <span className="gate-number" key={step}>{step}</span>
      <div>
        <small>STEP {step} / {steps}<b>{ready?"In reach":jump?"Jump now":distance+" m"}</b></small>
        <strong>{hud.objective}</strong>
      </div>
    </div>;
  }
  const {level2: l2, level3: l3, level4: l4} = hud;
  const stats = l2 ?? l3 ?? l4;
  const progress = l2?.hudMode === "chase" ?
    {label: `Obstacle ${l2.chaseObstacleIndex}/${l2.chaseObstaclesTotal}`, value:l2.chaseProgress, right:l2.chaseSpeed+" m/s"} :
    l3?.hudMode === "ascent" ? {label:"Tier "+l3.ascentTier+"/3", value:l3.ascentProgress, right:l3.checkpoint} :
    l4?.state === "OZ_CHASE" ? {
      label: `Biome ${l4.biomeIndex + 1}/5 · ${l4.biomeName}`,
      value: l4.chaseProgress ?? 0,
      right: `${formatChaseClock(l4.chaseTimeSec)} / ${formatChaseClock(l4.chaseDurationSec)}`,
    } : null;
  return (
    <div className={stats?.hudMode === "combat" ? "mission battle" : "mission"}>
      {stats && <div className="plaque health" aria-label={`Health ${stats.playerHp} of ${stats.playerMaxHp}`} data-hearts={stats.playerHp}>
        {Array.from({length: stats.playerMaxHp}, (_,i) => <HeartPip key={i} filled={i<stats.playerHp}/>)}
        {(l2?.hasCore || l3?.hasCore) && <span className="gold">◆ Core</span>}
        {l4?.carryingDiamond && <span style={{ color: "#67e8f9", fontWeight: 900, fontSize: 12 }}>◆ Diamond</span>}
      </div>}
      <div className="plaque goal" title={hud.objective}>
        {missionText(hud)}
        {hud.activeLevel === 1 && <span className="orbs" aria-label={`Orbs ${hud.orbsCollected} of ${hud.orbsTotal}`}>
          <i/>{hud.orbsCollected}/{hud.orbsTotal}
        </span>}
        {l3?.state === "TOWER_COURTYARD" && <span className="gold">{l3.relaysActivated}/{l3.relaysTotal}</span>}
      </div>
      {progress && <div className="plaque progress">
        <div><span>{progress.label}</span><span>{progress.right}</span><span className="gold">{Math.round(progress.value*100)}%</span></div>
        <i><b style={{width: Math.round(progress.value*100)+"%"}}/></i>
      </div>}
    </div>
  );
}

export const TouchHud: React.FC<TouchHudProps> = React.memo(({
  hud,
  savedLevel = 1,
  paused,
  fpsCap,
  graphicsQuality,
  renderSize,
  isMobile,
  touchInputRef,
  onStartStory,
  onStartDirect,
  onStartLevel2,
  onJumpLevel2,
  onStartLevel3,
  onJumpLevel3,
  onStartLevel4,
  onStartLevel5,
  onStartLevel6,
  onJumpLevel4,
  onReplay,
  onSkipCutscene,
  onRespawn,
  onTogglePause,
  onToggleFps,
  onSelectGraphicsQuality,
  onReturnTitle,
}) => {
  const [muted, setMuted] = useState(sound.isMuted());
  const [skyVolume, setSkyVolume] = useState(sound.skyVolume);

  const joyPadRef = useRef<HTMLDivElement | null>(null);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);
  const joyVisualRef = useRef<{ active: boolean; sprint: boolean }>({ active: false, sprint: false });
  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const camPointerId = useRef<number | null>(null);
  const camPrev = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const l2 = hud.activeLevel === 2 ? hud.level2 : null;
  const l3 = hud.activeLevel === 3 ? hud.level3 : null;
  const l4 = hud.activeLevel === 4 ? hud.level4 : null;
  const isCinematic = hud.phase === "opening" || hud.phase === "cutscene";
  const isOutOfHearts = Boolean(l2?.outOfHearts || l3?.outOfHearts || l4?.outOfHearts);
  const controlsVisible = hud.phase === "playing" && !isOutOfHearts && !paused;
  const runner = l4?.state === "OZ_CHASE" || l4?.state === "TRAP_ESCAPE";
  const [sensitivity, setSensitivity] = useState(1);

  const syncJoyDom = useCallback((kx: number, ky: number, active: boolean, sprint: boolean) => {
    const knob = joyKnobRef.current;
    if (knob) {
      knob.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;
      if (joyVisualRef.current.active !== active) {
        knob.style.background = active ? "#38bdf8" : "rgba(255, 255, 255, 0.78)";
      }
    }
    const pad = joyPadRef.current;
    if (pad) {
      if (joyVisualRef.current.active !== active) {
        pad.dataset.active = active ? "true" : "false";
      }
      if (joyVisualRef.current.sprint !== sprint) {
        pad.style.border = sprint ? "2.5px solid #38bdf8" : "2px solid rgba(255,255,255,0.38)";
      }
    }
    joyVisualRef.current.active = active;
    joyVisualRef.current.sprint = sprint;
  }, []);

  const resetJoy = useCallback(() => {
    joyPointerId.current = null;
    touchInputRef.current.moveX = 0;
    touchInputRef.current.moveY = 0;
    touchInputRef.current.sprint = false;
    syncJoyDom(0, 0, false, false);
  }, [syncJoyDom, touchInputRef]);

  const resetAllTouchControls = useCallback(() => {
    resetJoy();
    camPointerId.current = null;
    touchInputRef.current.attackHeld = false;
    touchInputRef.current.duckHeld = false;
  }, [resetJoy, touchInputRef]);

  // CRITICAL FOR MOBILE: Whenever HUD hides (cutscenes, pause, AdMob modal)
  // or chapter state changes or browser loses focus, immediately release joystick & camera pointers
  // so movement can NEVER stick in one direction!
  useEffect(() => {
    if (!controlsVisible) {
      resetAllTouchControls();
    }
  }, [controlsVisible, l2?.state, l3?.state, l4?.state, resetAllTouchControls]);

  const updateJoy = useCallback(
    (px: number, py: number) => {
      const dx = px - joyOrigin.current.x;
      const dy = py - joyOrigin.current.y;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(JOY_RADIUS, dist);
      const ang = Math.atan2(dy, dx);
      const kx = dist > 1 ? Math.cos(ang) * clamped : 0;
      const ky = dist > 1 ? Math.sin(ang) * clamped : 0;
      const normX = kx / JOY_RADIUS;
      const normY = -ky / JOY_RADIUS;
      const sprint = clamped / JOY_RADIUS > 0.78;
      touchInputRef.current.moveX = normX;
      touchInputRef.current.moveY = normY;
      touchInputRef.current.sprint = sprint;
      syncJoyDom(kx, ky, true, sprint);
    },
    [syncJoyDom, touchInputRef],
  );

  useEffect(() => {
    const onWinMove = (e: PointerEvent) => {
      if (joyPointerId.current !== null && e.pointerId === joyPointerId.current) {
        updateJoy(e.clientX, e.clientY);
      }
    };
    const onWinUp = (e: PointerEvent) => {
      if (joyPointerId.current !== null && e.pointerId === joyPointerId.current) {
        resetJoy();
      }
      if (camPointerId.current !== null && e.pointerId === camPointerId.current) {
        camPointerId.current = null;
      }
    };
    const onBlurOrHide = () => {
      resetAllTouchControls();
    };
    const onVisChange = () => {
      if (document.hidden) resetAllTouchControls();
    };
    window.addEventListener("pointermove", onWinMove);
    window.addEventListener("pointerup", onWinUp);
    window.addEventListener("pointercancel", onWinUp);
    window.addEventListener("blur", onBlurOrHide);
    document.addEventListener("visibilitychange", onVisChange);
    return () => {
      window.removeEventListener("pointermove", onWinMove);
      window.removeEventListener("pointerup", onWinUp);
      window.removeEventListener("pointercancel", onWinUp);
      window.removeEventListener("blur", onBlurOrHide);
      document.removeEventListener("visibilitychange", onVisChange);
      resetAllTouchControls();
    };
  }, [resetAllTouchControls, resetJoy, updateJoy]);

  const toggleMute = () => {
    const next = !muted;
    sound.setMuted(next);
    if (!next) sound.unlock();
    setMuted(next);
  };

  const onJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    sound.unlock();
    // Always allow fresh touch capture on mobile (never stay locked by a stale pointerId!)
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Some WebViews throw if pointer capture is unavailable; pointer move still works
    }
    joyPointerId.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    joyOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(e.clientX, e.clientY);
  };

  const onJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerId.current) return;
    e.preventDefault();
    e.stopPropagation();
    updateJoy(e.clientX, e.clientY);
  };

  const onJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== null && e.pointerId !== joyPointerId.current) return;
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
    resetJoy();
  };

  const onCamDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors
    }
    camPointerId.current = e.pointerId;
    camPrev.current = { x: e.clientX, y: e.clientY };
  };

  const onCamMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== camPointerId.current) return;
    e.preventDefault();
    const dx = e.clientX - camPrev.current.x;
    const dy = e.clientY - camPrev.current.y;
    camPrev.current = { x: e.clientX, y: e.clientY };
    touchInputRef.current.camDeltaYaw -= dx * 0.0065;
    touchInputRef.current.camDeltaPitch += dy * 0.005;
  };

  const onCamUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (camPointerId.current !== null && e.pointerId !== camPointerId.current) return;
    camPointerId.current = null;
  };

  const formatTime = (sec: number) => {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem.toString().padStart(2, "0")}`;
  };

  const hint = missionHint(hud);
  const isFlip = hud.nearbyInteractable?.kind === "gravity_flower" || hud.nearbyInteractable?.kind === "restore_crystal";
  const combat = (l2 ?? l3 ?? l4)?.hudMode === "combat";
  return (
    <div className="adventure" style={{position:"absolute",inset:0,pointerEvents:"none",overflow:"hidden"}}>
      {hud.phase === "title" && (
        <WorldMap savedLevel={savedLevel} play={[onStartDirect, onStartLevel2, onStartLevel3, onStartLevel4, () => onStartLevel5(), () => onStartLevel6()]}
          story={onStartStory} muted={muted} toggleMute={toggleMute} />
      )}
      {/* ================= CINEMATIC OVERLAY (LEVEL 1 & LEVEL 2) ================= */}
      {runner && l4 && <RunnerHud data={l4} input={touchInputRef} paused={paused}
        pause={onTogglePause} sensitivity={sensitivity} hint={hud.hint} />}
      {(l4?.state === "TRAP_ESCAPE" || l4?.state === "ALTAR_FINALE") && <div
        aria-hidden="true" style={{position: "absolute", inset: 0, pointerEvents: "none", zIndex: 8,
          background: "#fff1ce", opacity: l4.state === "TRAP_ESCAPE" ? hud.cutsceneProgress : 1 - hud.cutsceneProgress,
          transition: "opacity 80ms linear"}} />}
      {hud.level6 && !!(hud.level6.fade || hud.level6.flash) && <div className="sky-flash"
        style={{opacity:hud.level6.fade||hud.level6.flash,background:hud.level6.fade?"#ecfaff":undefined}}/>}
      {!!hud.level5?.fade && <div style={{position:"absolute",inset:0,zIndex:8,background:"#e6f6ff",opacity:hud.level5.fade}}/>}
      {isCinematic && !runner && (
        <>
          {l4?.state==="CAVE_HEIST" && <div style={{
            position:"absolute",inset:0,background:"radial-gradient(ellipse at center, transparent 46%, #10091f8c 100%)",
          }}/>}
          {l4?.state==="CAVE_HEIST" && hud.cutsceneProgress>.927 && <div style={{
            position:"absolute", inset:0, background:"#fff5d8",opacity:Math.min(1,(hud.cutsceneProgress-.927)*21),
          }}/>}
          <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "9%", background: "#05070e" }} />
          <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "14%", background: "#05070e" }} />

          {hud.level5?.movie==="ride" && hud.cutsceneProgress<.27 &&
            <div onPointerDown={onCamDown} onPointerMove={onCamMove} onPointerUp={onCamUp}
              onPointerCancel={onCamUp} onLostPointerCapture={()=>{camPointerId.current=null;}}
              style={{position:"absolute",inset:"10% 0 14% 44%",pointerEvents:"auto",touchAction:"none"}} />}
          {hud.level6?.movie==="departure" && !!hud.openingTitleAlpha && <div className="gate-title"
            style={{opacity:hud.openingTitleAlpha,transform:"translateY("+((1-hud.openingTitleAlpha)*9)+"px)"}}>
            <small>CHAPTER SIX · THE SHATTERED SKY</small>Above the Clouds
          </div>}
          {hud.level5?.movie==="opening" && !!hud.openingTitleAlpha && <div className="gate-title"
            style={{opacity:hud.openingTitleAlpha,transform:"translateY("+((1-hud.openingTitleAlpha)*9)+"px)"}}>
            <small>CHAPTER FIVE</small>The Forbidden Gate
          </div>}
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
              <div style={{ fontSize: 14, fontWeight: 900, letterSpacing: 4, color: "#7dd3fc" }}>MINDDOODLERS</div>
              <div style={{ fontSize: "clamp(32px, 6vw, 58px)", fontWeight: 900, color: "#ffffff" }}>
                THE BROKEN WORLD
              </div>
            </div>
          )}

          <button
            onClick={onSkipCutscene}
            style={{
              ...hudBtnStyle,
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

          {(l2?.dialogueText || l3?.dialogueText || l4?.dialogueText || hud.cutsceneSubtitle) && (
            <div
              style={{
                position: "absolute",
                bottom: 16,
                left: "50%",
                transform: "translateX(-50%)",
                color: "#f8fafc",
                fontSize: "clamp(14px, 2.1vw, 19px)",
                fontWeight: 700,
                textAlign: "center",
                textShadow: "0 2px 10px rgba(0,0,0,0.95)",
                maxWidth: "84%",
              }}
            >
              {(l2?.dialogueSpeaker || l3?.dialogueSpeaker || l4?.dialogueSpeaker || hud.level5?.speaker || hud.level6?.speaker) && (
                <div style={{ fontSize: 12, fontWeight: 800, color: "#38bdf8", letterSpacing: 1.4, marginBottom: 2 }}>
                  {(l2?.dialogueSpeaker ?? l3?.dialogueSpeaker ?? l4?.dialogueSpeaker ?? hud.level5?.speaker ?? hud.level6?.speaker ?? "").toUpperCase()}
                </div>
              )}
              <div>{l2?.dialogueText ?? l3?.dialogueText ?? l4?.dialogueText ?? hud.cutsceneSubtitle}</div>
            </div>
          )}
        </>
      )}

      {/* ================= PLAYING HUD (LEVEL 1, LEVEL 2 & LEVEL 3) ================= */}
      {hud.phase === "playing" && !runner && !isOutOfHearts && (
        <>
          {/* Right-side Touch Camera Drag Pad (Explore, Ascent & Combat modes) */}
          {!hud.level6?.flying && (!l2 || l2.hudMode !== "chase") && (
            <div
              onPointerDown={onCamDown}
              onPointerMove={onCamMove}
              onPointerUp={onCamUp}
              onPointerCancel={onCamUp}
              onLostPointerCapture={() => {
                camPointerId.current = null;
              }}
              style={{
                position: "absolute",
                top: 0,
                right: 0,
                width: "56%",
                height: "100%",
                pointerEvents: "auto",
                touchAction: "none",
              }}
            />
          )}

          {/* TOP BAR */}
          <div
            style={{
              position: "absolute",
              top: "max(12px, env(safe-area-inset-top))",
              left: "max(16px, env(safe-area-inset-left))",
              right: "max(16px, env(safe-area-inset-right))",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: 12,
            }}
          >
            {/* Top-Left Cluster: Vitality + Objective */}
            <Mission hud={hud} />

            {/* Top-Center: Boss / Thief Health Bar (Level 2, 3 & 4) */}
            {((l2 && l2.hudMode === "combat" && l2.enemyName) ||
              (l3 && l3.hudMode === "combat" && l3.bossName) ||
              (l4 && l4.hudMode === "chase" && l4.bossName)) && (() => {
              const name = l2 ? l2.enemyName! : l3 ? l3.bossName! : l4!.bossName!;
              const hp = l2 ? l2.enemyHp : l3 ? l3.bossHp : l4!.bossHp;
              const maxHp = l2 ? l2.enemyMaxHp : l3 ? l3.bossMaxHp : l4!.bossMaxHp;
              const phaseNum = l2 ? l2.enemyPhase : l3 ? l3.bossPhase : l4!.bossPhase;
              const staggered = l2 ? l2.enemyStaggered : l3 ? l3.bossStaggered : l4!.bossStaggered;
              const streak = (l2 ? l2.comboStreak : l3 ? l3.comboStreak : l4?.comboStreak) ?? 0;
              const activeChain = (l2 ? l2.activeChainCount : l3 ? l3.activeChainCount : l4?.activeChainCount) ?? 0;
              return (
                <div className="enemy-life">
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "baseline",
                      marginBottom: 5,
                      color: "#f8fafc",
                    }}
                  >
                    <span style={{ fontSize: 14, fontWeight: 900 }}>{name}</span>
                    <span style={{ fontSize: 11, fontWeight: 800, color: staggered ? "#38bdf8" : "#fbbf24" }}>
                      {staggered
                        ? "CORE EXPOSED"
                        : maxHp > 10
                          ? `P${phaseNum} · ${Math.round(hp)}/${maxHp}`
                          : `${hp}/${maxHp} Hits`}
                    </span>
                  </div>
                  <div style={{ height: 10, background: "#1e293b", borderRadius: 5, overflow: "hidden", border: "1px solid #0f172a" }}>
                    <div
                      style={{
                        width: `${Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100))}%`,
                        height: "100%",
                        background: staggered ? "#38bdf8" : "#ef4444",
                        transition: "width 120ms ease-out",
                      }}
                    />
                  </div>
                  {(streak >= 2 || activeChain >= 2) && (
                    <div
                      style={{
                        position: "absolute",
                        left: "50%",
                        bottom: -24,
                        transform: "translateX(-50%)",
                        display: "flex",
                        gap: 8,
                        whiteSpace: "nowrap",
                        pointerEvents: "none",
                      }}
                    >
                      {streak >= 2 && (
                        <span
                          style={{
                            background: "rgba(18, 22, 36, 0.92)",
                            border: "1.5px solid #fde047",
                            color: "#fde047",
                            fontSize: 11,
                            fontWeight: 900,
                            padding: "2px 8px",
                            borderRadius: 6,
                            letterSpacing: 0.6,
                            boxShadow: "0 2px 10px rgba(0,0,0,0.45)",
                          }}
                        >
                          {streak}x COMBO
                        </span>
                      )}
                      {activeChain >= 2 && (
                        <span
                          style={{
                            background: "#0284c7",
                            border: "1.5px solid #e0f2fe",
                            color: "#ffffff",
                            fontSize: 11,
                            fontWeight: 900,
                            padding: "2px 8px",
                            borderRadius: 6,
                            letterSpacing: 0.6,
                            boxShadow: "0 2px 12px rgba(56,189,248,0.65)",
                          }}
                        >
                          CHAIN x{activeChain}!
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Top-Right: Pause Button */}
            <button
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              className="pause-key" aria-label="Pause Menu" title="Pause Menu"
            />
          </div>

          {/* Floating 3D-Projected Combat Pop Numbers (CLASH!, CHAIN x4!, CRIT -28, TIME SNAP!) */}
          {(l2?.popups?.length || l3?.popups?.length || l4?.popups?.length) ? (
            <div style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }}>
              {(l2?.popups ?? l3?.popups ?? l4?.popups ?? []).map((p) => {
                const popScale = p.ageRatio < 0.18 ? 0.72 + (p.ageRatio / 0.18) * 0.56 : 1.28 - (p.ageRatio - 0.18) * 0.34;
                const opacity = p.ageRatio > 0.65 ? Math.max(0, 1 - (p.ageRatio - 0.65) / 0.35) : 1;
                return (
                  <div
                    key={p.id}
                    style={{
                      position: "absolute",
                      left: `${p.xPct}%`,
                      top: `${p.yPct}%`,
                      transform: `translate(-50%, -50%) scale(${popScale.toFixed(2)})`,
                      opacity,
                      color: p.color,
                      fontSize: p.big ? 21 : 15,
                      fontWeight: 900,
                      letterSpacing: 0.7,
                      whiteSpace: "nowrap",
                      textShadow:
                        "-2px -2px 0 #181020, 2px -2px 0 #181020, -2px 2px 0 #181020, 2px 2px 0 #181020, 0 4px 12px rgba(0,0,0,0.65)",
                    }}
                  >
                    {p.text}
                  </div>
                );
              })}
            </div>
          ) : null}

          {/* Center-Top Alert Prompt (Telegraphs: DUCK!, GRAVITY PULSE!, SHOCKWAVE RING!) */}
          {(l2?.alertPrompt || l3?.alertPrompt || l4?.alertPrompt) && (() => {
            const alertText = l2?.alertPrompt ?? l3?.alertPrompt ?? l4?.alertPrompt;
            const inCombat = l2?.hudMode === "combat" || l3?.hudMode === "combat" || l4?.hudMode === "combat";
            const inL4Banner = l4?.hudMode === "smash" || l4?.hudMode === "explore";
            const pulseRec = Boolean(l2?.gravityPulseRecommended || l3?.gravityPulseRecommended || l4?.gravityPulseRecommended);
            return (
              <div
                style={{
                  position: "absolute",
                  top: inCombat ? "max(82px, 15vh)" : inL4Banner ? "max(76px, 13vh)" : "max(70px, 12vh)",
                  left: "50%",
                  transform: "translateX(-50%)",
                  background: pulseRec ? "#0284c7" : "#b91c1c",
                  border: "2px solid #ffffff",
                  color: "#ffffff",
                  padding: "6px 18px",
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 900,
                  letterSpacing: 0.8,
                  textAlign: "center", maxWidth: "54vw", width: "max-content",
                  boxShadow: "0 6px 20px rgba(0,0,0,0.45)",
                }}
              >
                {alertText}
              </div>
            );
          })()}

          {/* Checkpoint / Event Toast */}
          {hud.checkpointToast && !l2?.alertPrompt && !l3?.alertPrompt && !l4?.alertPrompt &&
            !/^(Final Boss|Boss Battle|Level [234] ·|Act 1 ·|Wave [123] ·|Checkpoint CP)/.test(hud.checkpointToast) && (
              <div className="notice" style={{top: combat ? "max(85px,16vh)" : "max(72px,13vh)"}}>
                {hud.checkpointToast}
              </div>
          )}
          {hint && !combat && !hud.level6?.duel && <div className="tip">{hint}</div>}

          {/* LEFT VIRTUAL JOYSTICK (360° Free-Move in Explore, Hole Chase & Combat) */}
          <div
            className="stick"
            ref={joyPadRef}
            onPointerDown={onJoyDown}
            onPointerMove={onJoyMove}
            onPointerUp={onJoyUp}
            onPointerCancel={onJoyUp}
            onLostPointerCapture={resetJoy}
            aria-label="Movement Joystick"
            data-active="false"
            style={{
              position: "absolute",
              left: "max(24px, env(safe-area-inset-left))",
              bottom: 22,
              width: 128,
              height: 128,
              borderRadius: "50%",
              background: "rgba(18, 22, 36, 0.48)",
              border: "2px solid rgba(255,255,255,0.38)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              pointerEvents: "auto",
              touchAction: "none",
              userSelect: "none",
            }}
          >
            <span style={{ position: "absolute", top: 6, fontSize: 10, color: "rgba(255,255,255,0.42)", pointerEvents: "none" }}>▲</span>
            <span style={{ position: "absolute", bottom: 6, fontSize: 10, color: "rgba(255,255,255,0.42)", pointerEvents: "none" }}>▼</span>
            <span style={{ position: "absolute", left: 8, fontSize: 10, color: "rgba(255,255,255,0.42)", pointerEvents: "none" }}>◀</span>
            <span style={{ position: "absolute", right: 8, fontSize: 10, color: "rgba(255,255,255,0.42)", pointerEvents: "none" }}>▶</span>
            <div
              ref={joyKnobRef}
              style={{
                width: 48,
                height: 48,
                borderRadius: "50%",
                background: "rgba(255, 255, 255, 0.78)",
                border: "2px solid #1e1424",
                transform: "translate3d(0px, 0px, 0)",
                willChange: "transform",
                pointerEvents: "none",
              }}
            />
          </div>

          {/* RIGHT ACTION BUTTONS (Mode-Adaptive: Explore / Chase / Combat) */}
          {hud.level6?.duel ? <DuelControls fight={hud.level6.duel} danger={hud.level6.danger}
            input={touchInputRef.current} hint={hint}/> : <div
            className={"actions" + (combat || l4?.hudMode === "smash" ? " crowded" : "")}
            style={{
              position: "absolute",
              right: "max(24px, env(safe-area-inset-right))",
              bottom: 22,
              display: "flex",
              alignItems: "flex-end",
              gap: 12,
              pointerEvents: "auto",
            }}
          >
            {/* Contextual Interact Button */}
            {hud.nearbyInteractable && (
              <button
                type="button"
                aria-label={hud.nearbyInteractable.label}
                className={isFlip ? "interact" : "interact long"} data-guide={hud.level5?.ready || hud.level6?.ready}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  sound.unlock();
                  touchInputRef.current.interactPressed = true;
                }}
                style={{
                  background: "#0284c7",
                  color: "#ffffff",
                  border: "2.5px solid #ffffff",
                  borderRadius: 12,
                  padding: "13px 18px",
                  fontSize: 14,
                  fontWeight: 900,
                  cursor: "pointer",
                  touchAction: "none",
                  userSelect: "none",
                  boxShadow: "0 6px 20px rgba(2, 132, 199, 0.65)",
                }}
              >
                {isFlip ? <>
                  <svg viewBox="0 0 24 24" aria-hidden="true" style={{ transform: hud.gravDir > 0 ? "rotate(180deg)" : undefined }}>
                    <path fill="currentColor" d="M12 1 1 13h7v10h8V13h7Z"/>
                  </svg>FLIP
                </> : hud.nearbyInteractable.label}
              </button>
            )}

            {/* Gravity Pulse / Flip / Detonate Button (Levels 2, 3 & 4) */}
            {((l2 && (l2.hudMode === "chase" || l2.hudMode === "combat")) ||
              (l3 && (l3.hudMode === "explore" || l3.hudMode === "ascent" || l3.hudMode === "combat")) ||
              (l4 && !l4.altarSealBroken && (l4.hudMode === "explore" || l4.hudMode === "chase" || l4.hudMode === "smash"))) && (() => {
              const pData = l2 ?? l3 ?? l4!;
              const isRiftFlip = false;
              const isSmashMode = Boolean(l4 && (l4.state === "OZ_CHASE" || l4.state === "ALTAR_FINALE"));
              const readyOrbs = pData.readyChainOrbs ?? 0;
              const pulseLocked = l4?.state === "ALTAR_FINALE" ? readyOrbs === 0 :
                isSmashMode && readyOrbs > 0 ? false : pData.gravityPulseActive || pData.gravityPulseCooldown > 0;
              const chainReady = !pulseLocked && !isRiftFlip && readyOrbs > 0;
              return (
                <button
                  type="button"
                  aria-label="Gravity Pulse"
                  data-testid="pulse-btn"
                  data-active={pData.gravityPulseActive ? "true" : "false"}
                  disabled={pulseLocked}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (pulseLocked) return;
                    sound.unlock();
                    touchInputRef.current.gravityPulsePressed = true;
                  }}
                  style={{
                    ...circleBtnStyle,
                    width: 72,
                    height: 72,
                    touchAction: "none",
                    userSelect: "none",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    lineHeight: 1.15,
                    cursor: pulseLocked ? "not-allowed" : "pointer",
                    opacity: pulseLocked && !pData.gravityPulseActive ? 0.58 : 1,
                    background: pData.gravityPulseActive
                      ? "#22d3ee"
                      : pData.gravityPulseCooldown > 0
                        ? "rgba(30, 41, 59, 0.72)"
                        : pData.gravityPulseRecommended || chainReady
                          ? "#0284c7"
                          : "rgba(14, 116, 144, 0.92)",
                    color: pData.gravityPulseActive ? "#082f49" : "#ffffff",
                    borderColor: pData.gravityPulseActive
                      ? "#ffffff"
                      : pData.gravityPulseCooldown > 0
                        ? "rgba(148, 163, 184, 0.45)"
                        : chainReady
                          ? "#fde047"
                          : pData.gravityPulseRecommended
                            ? "#7dd3fc"
                            : "rgba(255,255,255,0.75)",
                    boxShadow: pData.gravityPulseActive
                      ? "0 0 24px rgba(34, 211, 238, 0.95)"
                      : pData.gravityPulseCooldown > 0
                        ? "none"
                        : chainReady
                          ? "0 0 20px rgba(56, 189, 248, 0.95)"
                          : pData.gravityPulseRecommended
                            ? "0 0 18px rgba(56, 189, 248, 0.75)"
                            : "0 4px 12px rgba(0, 0, 0, 0.35)",
                    transform: pData.gravityPulseActive ? "scale(0.95)" : "scale(1)",
                    fontSize: 11,
                  }}
                >
                  {isRiftFlip ? (
                    <>
                      <span>FLIP</span>
                      <span style={{ fontSize: 10, fontWeight: 900, color: "#fde047" }}>{hud.gravDir > 0 ? "↓ DOWN" : "↑ UP"}</span>
                    </>
                  ) : chainReady ? (
                    <>
                      <span>PULSE</span>
                      <span style={{ fontSize: 11, fontWeight: 900, color: "#fffaba" }}>CHAIN</span>
                    </>
                  ) : pData.gravityPulseActive ? (
                    <>
                      <span>SHIELD</span>
                      <span style={{ fontSize: 14, fontWeight: 900 }}>{Math.ceil(pData.gravityPulseActiveSec)}s</span>
                    </>
                  ) : pData.gravityPulseCooldown > 0 ? (
                    <>
                      <span style={{ fontSize: 9, opacity: 0.85 }}>PULSE</span>
                      <span style={{ fontSize: 14, fontWeight: 900 }}>{Math.ceil(pData.gravityPulseCooldownSec)}s</span>
                    </>
                  ) : (
                    "PULSE"
                  )}
                </button>
              );
            })()}

            {/* Duck Button (Chase mode) — tap triggers full 0.85s slide-crouch, hold stays crouched! */}
            {l2 && l2.hudMode === "chase" && (
              <button
                type="button"
                aria-label="Duck"
                data-active={l2.isDucking ? "true" : "false"}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  sound.unlock();
                  touchInputRef.current.duckPressed = true;
                  touchInputRef.current.duckHeld = true;
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  touchInputRef.current.duckHeld = false;
                }}
                onPointerCancel={() => {
                  touchInputRef.current.duckHeld = false;
                }}
                onPointerLeave={() => {
                  touchInputRef.current.duckHeld = false;
                }}
                style={{
                  ...circleBtnStyle,
                  width: 74,
                  height: 74,
                  touchAction: "none",
                  userSelect: "none",
                  background: l2.isDucking ? "#d97706" : "rgba(18, 22, 36, 0.78)",
                  borderColor: l2.isDucking ? "#fef08a" : "rgba(255,255,255,0.58)",
                  boxShadow: l2.isDucking ? "0 0 18px rgba(245, 158, 11, 0.85)" : "0 4px 12px rgba(0, 0, 0, 0.35)",
                  transform: l2.isDucking ? "scale(0.93)" : "scale(1)",
                  fontSize: l2.isDucking ? 11 : 12,
                }}
              >
                {l2.isDucking ? "DUCKING" : "DUCK"}
              </button>
            )}

            {/* Dodge & Attack Buttons (Combat & Smash modes — Levels 2, 3 & 4) */}
            {(l2?.hudMode === "combat" || l3?.hudMode === "combat" || l4?.hudMode === "combat" || l4?.hudMode === "smash") && (() => {
              const dodgeCd = l2 ? l2.dodgeCooldown : l3 ? l3.dodgeCooldown : l4!.dodgeCooldown;
              const comboStep = (l2 ? l2.comboStep : l3 ? l3.comboStep : l4?.comboStep) ?? 1;
              const counterReady = Boolean(l2 ? l2.perfectDodgeActive : l3 ? l3.perfectDodgeActive : l4?.perfectDodgeActive);
              const isFinisherReady = comboStep === 3;
              return (
                <>
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      sound.unlock();
                      touchInputRef.current.dodgePressed = true;
                    }}
                    style={{
                      ...circleBtnStyle,
                      width: 68,
                      height: 68,
                      touchAction: "none",
                      userSelect: "none",
                      background: dodgeCd > 0 ? "rgba(30, 41, 59, 0.52)" : "rgba(30, 64, 175, 0.82)",
                      fontSize: 12,
                    }}
                  >
                    DODGE
                  </button>
                  <button
                    type="button"
                    data-testid="attack-btn"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      sound.unlock();
                      touchInputRef.current.attackPressed = true;
                    }}
                    style={{
                      ...circleBtnStyle,
                      width: 82,
                      height: 82,
                      touchAction: "none",
                      userSelect: "none",
                      background: counterReady ? "#f59e0b" : isFinisherReady ? "#b91c1c" : "#dc2626",
                      borderColor: counterReady || isFinisherReady ? "#fde047" : "#fecaca",
                      boxShadow: counterReady
                        ? "0 0 22px rgba(253, 224, 71, 0.95)"
                        : isFinisherReady
                          ? "0 0 18px rgba(250, 204, 21, 0.72)"
                          : "0 4px 12px rgba(0, 0, 0, 0.35)",
                      color: counterReady ? "#1e1424" : "#ffffff",
                      fontSize: counterReady || isFinisherReady ? 12 : 14,
                    }}
                  >
                    {counterReady ? "COUNTER!" : isFinisherReady ? "FINISH!" : "ATTACK"}
                  </button>
                </>
              );
            })()}

            {/* Primary Jump Button */}
            <button
              type="button" className="jump" data-guide={hud.level5?.jump || (hud.level6?.danger && !hud.level6.gust)} data-gust={hud.level6?.flying}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                sound.unlock();
                touchInputRef.current.jumpPressed = true;
              }}
              style={{
                ...circleBtnStyle,
                width: l2?.hudMode === "combat" || l3?.hudMode === "combat" || l4?.hudMode === "combat" || l4?.hudMode === "smash" ? 66 : 80,
                height: l2?.hudMode === "combat" || l3?.hudMode === "combat" || l4?.hudMode === "combat" || l4?.hudMode === "smash" ? 66 : 80,
                touchAction: "none",
                userSelect: "none",
              }}
            >
              {hud.level6?.flying ? (hud.level6.gust ? hud.level6.gust.toFixed(1)+"s" : "GUST") : "JUMP"}
            </button>
          </div>}
        </>
      )}

      {/* ================= PAUSE & CHAPTER MENU MODAL ================= */}
      {paused && hud.phase === "playing" && (
        <div
          onClick={onTogglePause}
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "auto",
            background: "rgba(7, 11, 22, 0.82)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            className="pause-sheet"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#121726",
              border: "2px solid #2d364d",
              borderRadius: 16,
              padding: "16px 18px",
              width: "min(330px, 90vw)",
              maxHeight: "90vh",
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 7,
              color: "#f8fafc",
            }}
          >
            <div style={{ fontSize: 17, fontWeight: 900, textAlign: "center", marginBottom: 4 }}>
              {hud.activeLevel === 6 ? "Above the Clouds · Paused" : hud.activeLevel === 5 ? "The Forbidden Gate · Paused" : hud.activeLevel === 4
                ? "Level 4 · Paused"
                : hud.activeLevel === 3
                  ? "Level 3 · Paused"
                  : hud.activeLevel === 2
                    ? "Level 2 · Paused"
                    : "Level 1 · Paused"}
            </div>
            <div className="key-guide">
              {hud.level6?.duel ? "WASD to fly · Hold J to fire · K to roll · Q to shield · E for Ultimate" : hud.level6?.flying ? "A / D to steer · W / S to climb or dive · Space for Gust" : "WASD to move · Space to jump · E to interact"}
              {hud.activeLevel > 1 && hud.activeLevel < 5 && <><br/>Q for Pulse · J to attack · K to dodge · C to duck</>}
            </div>
            <button onClick={onTogglePause} style={{ ...menuBtnStyle, background: "#0284c7", borderColor: "#38bdf8" }}>
              Resume
            </button>
            <div className="graphics-picker" role="group" aria-label="Graphics">
              <div>Graphics <output aria-label="Render resolution">{renderSize}</output></div>
              {(["low", "medium", "high"] as const).map((q, i) => (
                <button key={q} type="button" aria-pressed={graphicsQuality === q}
                  onClick={() => onSelectGraphicsQuality(q)}
                  title={isMobile ? ["Battery saver", "720p target", "1080p target"][i] : getPresetDisplayName(q)}>
                  {isMobile ? ["Low", "HD", "Full HD"][i] : ["Low", "Balanced", "High"][i]}
                </button>
              ))}
            </div>
            <button
              onClick={() => {
                onRespawn();
                onTogglePause();
              }}
              style={menuBtnStyle}
            >
              Respawn at Checkpoint
            </button>
            {hud.activeLevel >= 5 ? null : hud.activeLevel === 4 ? (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                {runner && <label style={{color: "white", display:"flex", gap:12, alignItems:"center",gridColumn:"1 / -1",padding:8}}>Tilt sensitivity
                  <input aria-label="Tilt sensitivity" type="range" min={0.55} max={1.8} step={0.05}
                    value={sensitivity} onChange={e=>setSensitivity(Number(e.target.value))}/>
                </label>}
                <button
                  onClick={() => {
                    onJumpLevel4("CAVE_HEIST");
                  }}
                  style={smallMenuBtnStyle}
                >
                  Cave Heist
                </button>
                <button
                  onClick={() => {
                    onJumpLevel4("OZ_CHASE", 0);
                  }}
                  style={smallMenuBtnStyle}
                >
                  Enchanted Forest
                </button>
                <button
                  onClick={() => {
                    onJumpLevel4("OZ_CHASE", 1);
                  }}
                  style={smallMenuBtnStyle}
                >
                  Emerald Highlands
                </button>
                <button
                  onClick={() => {
                    onJumpLevel4("OZ_CHASE", 2);
                  }}
                  style={smallMenuBtnStyle}
                >
                  Forgotten Kingdom
                </button>
                <button
                  onClick={() => {
                    onJumpLevel4("OZ_CHASE", 3);
                  }}
                  style={smallMenuBtnStyle}
                >
                  Sky Kingdom
                </button>
                <button
                  onClick={() => {
                    onJumpLevel4("OZ_CHASE", 4);
                  }}
                  style={smallMenuBtnStyle}
                >
                  Trapbridge
                </button>
                <button
                  onClick={() => {
                    onJumpLevel4("TRAP_ESCAPE");
                  }}
                  style={smallMenuBtnStyle}
                >
                  Trap Scene
                </button>
                <button
                  onClick={() => {
                    onJumpLevel4("ALTAR_FINALE");
                  }}
                  style={smallMenuBtnStyle}
                >
                  Altar Finale
                </button>
              </div>
            ) : hud.activeLevel === 3 ? (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                <button
                  onClick={() => {
                    onJumpLevel3("TOWER_COURTYARD");
                    onTogglePause();
                  }}
                  style={smallMenuBtnStyle}
                >
                  Courtyard
                </button>
                <button
                  onClick={() => {
                    onJumpLevel3("CLOCKWORK_ASCENT");
                    onTogglePause();
                  }}
                  style={smallMenuBtnStyle}
                >
                  Clockwork Ascent
                </button>
                <button
                  onClick={() => {
                    onJumpLevel3("GIANT_AWAKENING");
                    onTogglePause();
                  }}
                  style={smallMenuBtnStyle}
                >
                  Awakening
                </button>
                <button
                  onClick={() => {
                    onJumpLevel3("GIANT_BOSS");
                    onTogglePause();
                  }}
                  style={smallMenuBtnStyle}
                >
                  Sleeping Giant
                </button>
                <button
                  onClick={() => {
                    onTogglePause();
                    onStartLevel4();
                  }}
                  style={{ ...smallMenuBtnStyle, gridColumn: "1 / -1", background: "#6d28d9", borderColor: "#c4b5fd" }}
                >
                  Switch to Level 4: The Stolen Diamond
                </button>
              </div>
            ) : hud.activeLevel === 2 ? (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                  <button
                    onClick={() => {
                      onJumpLevel2("TOWN_EXPLORE");
                      onTogglePause();
                    }}
                    style={smallMenuBtnStyle}
                  >
                    Town Square
                  </button>
                  <button
                    onClick={() => {
                      onJumpLevel2("SLIDE_CHASE", 1);
                      onTogglePause();
                    }}
                    style={smallMenuBtnStyle}
                  >
                    Tunnel Chase
                  </button>
                  <button
                    onClick={() => {
                      onJumpLevel2("THIEF_COMBAT");
                      onTogglePause();
                    }}
                    style={smallMenuBtnStyle}
                  >
                    Thief Fight
                  </button>
                  <button
                    onClick={() => {
                      onJumpLevel2("BOSS_COMBAT");
                      onTogglePause();
                    }}
                    style={smallMenuBtnStyle}
                  >
                    Guardian Boss
                  </button>
                </div>
                <button
                  onClick={() => {
                    onTogglePause();
                    onStartLevel3();
                  }}
                  style={menuBtnStyle}
                >
                  Switch to Level 3: The Sleeping Giant
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    onTogglePause();
                    onStartLevel2();
                  }}
                  style={menuBtnStyle}
                >
                  Switch to Level 2: Underground Pursuit
                </button>
                <button
                  onClick={() => {
                    onTogglePause();
                    onStartLevel3();
                  }}
                  style={menuBtnStyle}
                >
                  Switch to Level 3: The Sleeping Giant
                </button>
              </>
            )}
            <button onClick={onToggleFps} style={menuBtnStyle}>
              Frame Cap: {fpsCap} FPS
            </button>
            {hud.activeLevel === 6 && (
              <label style={{ display: "flex", alignItems: "center", gap: 10, padding: "4px 8px", fontSize: 14 }}>
                Music
                <input type="range" min="0" max="100" step="1" aria-label="Level 6 music volume"
                  style={{ flex: 1, minWidth: 0, height: 30, accentColor: "#faca64" }}
                  value={skyVolume} onChange={event => {
                    sound.skyVolume = event.currentTarget.valueAsNumber;
                    setSkyVolume(sound.skyVolume);
                  }} />
                <span style={{ minWidth: 40, textAlign: "right" }}>{skyVolume ? skyVolume + "%" : "Off"}</span>
              </label>
            )}
            <button onClick={toggleMute} style={menuBtnStyle}>
              {muted ? "Audio: Muted" : "Audio: On"}
            </button>
            <button
              onClick={() => {
                onTogglePause();
                if (hud.activeLevel === 6) onStartLevel6(true);
                else if (hud.activeLevel === 5) onStartLevel5(true);
                else if (hud.activeLevel === 4) onStartLevel4();
                else if (hud.activeLevel === 3) onStartLevel3();
                else if (hud.activeLevel === 2) onStartLevel2();
                else onReplay();
              }}
              style={menuBtnStyle}
            >
              Restart Level {hud.activeLevel}
            </button>
            <button
              onClick={() => {
                onTogglePause();
                onReturnTitle();
              }}
              style={menuBtnStyle}
            >
              Title Screen
            </button>
          </div>
        </div>
      )}

      {/* ================= LEVEL COMPLETE OVERLAY (LEVEL 1, LEVEL 2 & LEVEL 3) ================= */}
      {hud.phase === "complete" && (
        <div
          className="results"
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "auto",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(9, 13, 24, 0.88)",
            color: "#f8fafc",
            textAlign: "center",
            padding: 24,
          }}
        >
          {hud.activeLevel === 6 && hud.level6 ? (
            <section className="gate-results">
              <small>CHAPTER SIX COMPLETE</small>
              <h2>Above the Clouds</h2>
              <p>Raven was protecting the islands. Now you need each other to save them.</p>
              <div className="gate-stats">
                <b>{formatTime(hud.elapsedSec)}<small>TIME</small></b>
                <b>{hud.orbsCollected} / {hud.orbsTotal}<small>WIND RINGS</small></b>
                <b>{hud.level6.secret?1:0} / 1<small>SECRET</small></b>
              </div>
              <p>Next in the story · The Broken Windmill</p>
              <div><button data-testid="replay-level6" onClick={()=>onStartLevel6(true)}>Replay Level 6</button>
                <button onClick={onReturnTitle}>World map</button></div>
            </section>
          ) : hud.activeLevel === 5 && hud.level5 ? (
            <section className="gate-results">
              <small>CHAPTER FIVE COMPLETE</small>
              <h2>The child is safe.</h2>
              <p>The sanctuary glows below. Above the clouds, the last windmill falls silent.</p>
              <div className="gate-stats">
                <b>{formatTime(hud.elapsedSec)}<small>TIME</small></b>
                <b>{hud.level5.falls}<small>FALLS</small></b>
                <b>{hud.orbsCollected} / 1<small>SECRET</small></b>
              </div>
              <div><button data-testid="continue-level6-btn" onClick={()=>onStartLevel6()}>Above the Clouds →</button>
                <button data-testid="replay-level5" onClick={()=>onStartLevel5(true)}>Replay Level 5</button>
                <button onClick={onReturnTitle}>World map</button></div>
            </section>
          ) : hud.activeLevel === 4 && l4 ? (
            <>
              <div style={{ fontSize: 12, fontWeight: 800, color: "#c4b5fd", letterSpacing: 2.5 }}>
                LEVEL 4 COMPLETE · THE STOLEN DIAMOND
              </div>
              <h2 style={{ margin: "6px 0 8px", fontSize: "clamp(26px, 4.5vw, 44px)", fontWeight: 900 }}>
                The diamond is home!
              </h2>
              <p style={{ margin: "0 0 20px", maxWidth: 540, color: "#cbd5e1", fontSize: 15, lineHeight: 1.5 }}>
                {l4.stumbleCount > 0 ? "The sanctuary shines again. Can you escape without a stumble?"
                  : l4.shardsCollected > 0 ? "No stumbles! Can you collect more shards on your next run?"
                  : "The seal is broken and the sanctuary shines again."}
              </p>
              <div style={{ display: "flex", gap: 14, marginBottom: 24, flexWrap: "wrap", justifyContent: "center" }}>
                <div style={statCardStyle}>
                  <div style={{ fontSize: 11, color: "#94a3b8" }}>CLEAR TIME</div>
                  <div style={{ fontSize: 20, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>
                    {formatTime(hud.elapsedSec)}
                  </div>
                </div>
                <div style={statCardStyle}>
                  <div style={{ fontSize: 11, color: "#94a3b8" }}>SHARDS</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: "#38bdf8", fontVariantNumeric: "tabular-nums" }}>
                    {l4.shardsCollected}
                  </div>
                </div>
                <div style={statCardStyle}>
                  <div style={{ fontSize: 11, color: "#94a3b8" }}>STUMBLES</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: "#fde047", fontVariantNumeric: "tabular-nums" }}>
                    {l4.stumbleCount}
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "center" }}>
                <button data-testid="continue-level5-btn" style={menuBtnStyle}
                  onClick={() => {sound.unlock();onStartLevel5();}}>Continue to The Forbidden Gate →</button>
                <button
                  data-start="true"
                  onClick={() => {
                    sound.unlock();
                    onStartLevel4();
                  }}
                  style={{
                    background: "#6d28d9",
                    color: "#fff",
                    border: "2px solid #c4b5fd",
                    borderRadius: 12,
                    padding: "13px 28px",
                    fontSize: 15,
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  Replay Level 4
                </button>
                <button
                  onClick={onReturnTitle}
                  style={{
                    background: "rgba(30, 41, 59, 0.9)",
                    color: "#f1f5f9",
                    border: "1.5px solid rgba(255,255,255,0.28)",
                    borderRadius: 12,
                    padding: "13px 24px",
                    fontSize: 15,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Title Screen
                </button>
              </div>
            </>
          ) : hud.activeLevel === 3 && l3 ? (
            <>
              <div style={{ fontSize: 12, fontWeight: 800, color: "#38bdf8", letterSpacing: 2.5 }}>
                LEVEL 3 COMPLETE · CHAPTER FINALE
              </div>
              <h2 style={{ margin: "6px 0 8px", fontSize: "clamp(26px, 4.5vw, 44px)", fontWeight: 900 }}>
                The Sleeping Giant Pacified!
              </h2>
              <p style={{ margin: "0 0 20px", maxWidth: 520, color: "#cbd5e1", fontSize: 15, lineHeight: 1.5 }}>
                The Gravity Stabilizer Core shines atop the Grand Clock Pedestal. Beyond the healed clouds opens the sky-portal to{" "}
                <strong style={{ color: "#c4b5fd" }}>Level 4: The Stolen Diamond</strong>.
              </p>
              <div style={{ display: "flex", gap: 14, marginBottom: 24, flexWrap: "wrap", justifyContent: "center" }}>
                <div style={statCardStyle}>
                  <div style={{ fontSize: 11, color: "#94a3b8" }}>CLEAR TIME</div>
                  <div style={{ fontSize: 20, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>
                    {formatTime(hud.elapsedSec)}
                  </div>
                </div>
                <div style={statCardStyle}>
                  <div style={{ fontSize: 11, color: "#94a3b8" }}>ASCENT HITS</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: "#38bdf8", fontVariantNumeric: "tabular-nums" }}>
                    {l3.ascentHitsTaken}
                  </div>
                </div>
                <div style={statCardStyle}>
                  <div style={{ fontSize: 11, color: "#94a3b8" }}>BOSS RETRIES</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: "#fde047", fontVariantNumeric: "tabular-nums" }}>
                    {l3.bossRetries}
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "center" }}>
                <button
                  data-start="true"
                  data-testid="continue-level4-btn"
                  onClick={() => {
                    sound.unlock();
                    onStartLevel4();
                  }}
                  style={{
                    background: "#6d28d9",
                    color: "#fff",
                    border: "2px solid #c4b5fd",
                    borderRadius: 12,
                    padding: "13px 28px",
                    fontSize: 16,
                    fontWeight: 800,
                    cursor: "pointer",
                    boxShadow: "0 8px 24px rgba(109, 40, 217, 0.45)",
                  }}
                >
                  Continue to Level 4: The Stolen Diamond →
                </button>
                <button
                  onClick={() => {
                    sound.unlock();
                    onStartLevel3();
                  }}
                  style={{
                    background: "#0284c7",
                    color: "#fff",
                    border: "2px solid #7dd3fc",
                    borderRadius: 12,
                    padding: "13px 22px",
                    fontSize: 15,
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  Replay Level 3
                </button>
                <button
                  onClick={onReturnTitle}
                  style={{
                    background: "rgba(30, 41, 59, 0.9)",
                    color: "#f1f5f9",
                    border: "1.5px solid rgba(255,255,255,0.28)",
                    borderRadius: 12,
                    padding: "13px 24px",
                    fontSize: 15,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Title Screen
                </button>
              </div>
            </>
          ) : hud.activeLevel === 2 && l2 ? (
            <>
              <div style={{ fontSize: 12, fontWeight: 800, color: "#f87171", letterSpacing: 2.5 }}>
                LEVEL 2 COMPLETE
              </div>
              <h2 style={{ margin: "6px 0 8px", fontSize: "clamp(26px, 4.5vw, 44px)", fontWeight: 900 }}>
                The Underground Pursuit Cleared!
              </h2>
              <p style={{ margin: "0 0 20px", maxWidth: 500, color: "#cbd5e1", fontSize: 15, lineHeight: 1.5 }}>
                The Gravity Stabilizer Core is safe in your hands—but the distant Clock Tower is glowing crimson red.
                <br />
                <strong style={{ color: "#fca5a5" }}>Next: Level 3 — The Sleeping Giant</strong>
              </p>
              <div style={{ display: "flex", gap: 14, marginBottom: 24, flexWrap: "wrap", justifyContent: "center" }}>
                <div style={statCardStyle}>
                  <div style={{ fontSize: 11, color: "#94a3b8" }}>CLEAR TIME</div>
                  <div style={{ fontSize: 20, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>
                    {formatTime(hud.elapsedSec)}
                  </div>
                </div>
                <div style={statCardStyle}>
                  <div style={{ fontSize: 11, color: "#94a3b8" }}>CHASE HITS</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: "#38bdf8", fontVariantNumeric: "tabular-nums" }}>
                    {l2.chaseHitsTaken}
                  </div>
                </div>
                <div style={statCardStyle}>
                  <div style={{ fontSize: 11, color: "#94a3b8" }}>BOSS RETRIES</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: "#fde047", fontVariantNumeric: "tabular-nums" }}>
                    {l2.bossRetries}
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "center" }}>
                <button
                  data-start="true"
                  data-testid="continue-level3-btn"
                  onClick={() => {
                    sound.unlock();
                    onStartLevel3();
                  }}
                  style={{
                    background: "#dc2626",
                    color: "#fff",
                    border: "2px solid #fca5a5",
                    borderRadius: 12,
                    padding: "13px 28px",
                    fontSize: 16,
                    fontWeight: 800,
                    cursor: "pointer",
                    boxShadow: "0 8px 24px rgba(220, 38, 38, 0.42)",
                  }}
                >
                  Continue to Level 3: The Sleeping Giant →
                </button>
                <button
                  onClick={() => {
                    sound.unlock();
                    onStartLevel2();
                  }}
                  style={{
                    background: "rgba(30, 41, 59, 0.9)",
                    color: "#f1f5f9",
                    border: "1.5px solid rgba(255,255,255,0.28)",
                    borderRadius: 12,
                    padding: "13px 22px",
                    fontSize: 15,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Replay Level 2
                </button>
                <button
                  onClick={onReturnTitle}
                  style={{
                    background: "rgba(30, 41, 59, 0.78)",
                    color: "#cbd5e1",
                    border: "1.5px solid rgba(255,255,255,0.22)",
                    borderRadius: 12,
                    padding: "13px 20px",
                    fontSize: 14,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Title Screen
                </button>
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: 12, fontWeight: 800, color: "#38bdf8", letterSpacing: 2.5 }}>
                LEVEL 1 COMPLETE
              </div>
              <h2 style={{ margin: "6px 0 8px", fontSize: "clamp(26px, 4.5vw, 44px)", fontWeight: 900 }}>
                The Glowing Flower Solved!
              </h2>
              <p style={{ margin: "0 0 20px", maxWidth: 480, color: "#cbd5e1", fontSize: 15, lineHeight: 1.45 }}>
                The Ancient Tower is awake—but its Gravity Stabilizer Core lies in the town beyond the gates.
                <br />
                <strong style={{ color: "#f8fafc" }}>Next: Level 2 — The Underground Pursuit</strong>
              </p>
              <div style={{ display: "flex", gap: 14, marginBottom: 24, flexWrap: "wrap", justifyContent: "center" }}>
                <div style={statCardStyle}>
                  <div style={{ fontSize: 11, color: "#94a3b8" }}>TIME</div>
                  <div style={{ fontSize: 20, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>
                    {formatTime(hud.elapsedSec)}
                  </div>
                </div>
                <div style={statCardStyle}>
                  <div style={{ fontSize: 11, color: "#94a3b8" }}>MEMORY ORBS</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: "#fde047", fontVariantNumeric: "tabular-nums" }}>
                    {hud.orbsCollected}/{hud.orbsTotal}
                  </div>
                </div>
                <div style={statCardStyle}>
                  <div style={{ fontSize: 11, color: "#94a3b8" }}>GRAVITY FLIPS</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: "#38bdf8", fontVariantNumeric: "tabular-nums" }}>
                    {hud.gravityFlips}
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "center" }}>
                <button
                  data-start="true"
                  onClick={() => {
                    sound.unlock();
                    onStartLevel2();
                  }}
                  style={{
                    background: "#0284c7",
                    color: "#fff",
                    border: "2px solid #7dd3fc",
                    borderRadius: 12,
                    padding: "13px 30px",
                    fontSize: 16,
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  Continue to Level 2 →
                </button>
                <button
                  onClick={() => {
                    sound.unlock();
                    onReplay();
                  }}
                  style={{
                    background: "rgba(30, 41, 59, 0.9)",
                    color: "#f1f5f9",
                    border: "1.5px solid rgba(255,255,255,0.28)",
                    borderRadius: 12,
                    padding: "13px 24px",
                    fontSize: 15,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Replay Level 1
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
});

const hudBtnStyle: React.CSSProperties = {
  background: "rgba(18, 22, 36, 0.84)",
  color: "#f8fafc",
  border: "2px solid #241726",
  borderRadius: 10,
  padding: "7px 12px",
  fontSize: 12,
  fontWeight: 800,
  cursor: "pointer",
};

const circleBtnStyle: React.CSSProperties = {
  width: 78,
  height: 78,
  borderRadius: "50%",
  background: "rgba(18, 22, 36, 0.72)",
  border: "2.5px solid rgba(255, 255, 255, 0.75)",
  color: "#ffffff",
  fontSize: 13,
  fontWeight: 900,
  cursor: "pointer",
  boxShadow: "0 6px 18px rgba(0,0,0,0.4)",
};

const menuBtnStyle: React.CSSProperties = {
  background: "rgba(30, 41, 59, 0.92)",
  color: "#f8fafc",
  border: "1px solid rgba(255,255,255,0.16)",
  borderRadius: 10,
  padding: "10px 14px",
  fontSize: 13,
  fontWeight: 700,
  cursor: "pointer",
  textAlign: "center",
};

const smallMenuBtnStyle: React.CSSProperties = {
  background: "rgba(30, 41, 59, 0.92)",
  color: "#e2e8f0",
  border: "1px solid rgba(56, 189, 248, 0.28)",
  borderRadius: 8,
  padding: "8px 8px",
  fontSize: 12,
  fontWeight: 700,
  cursor: "pointer",
  textAlign: "center",
};

const statCardStyle: React.CSSProperties = {
  background: "rgba(30, 41, 59, 0.88)",
  border: "1px solid rgba(255,255,255,0.16)",
  borderRadius: 12,
  padding: "10px 18px",
  minWidth: 112,
};

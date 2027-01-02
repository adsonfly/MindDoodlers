/** Landscape controls, world map, action prompts and chapter results. */
import { BelowMission, BelowControls } from "./level8/BelowHud";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChapterResults, PauseMenu } from "./ChapterMenu";
import type { GraphicsQuality } from "../engine/style_core";
import { sound } from "./audio";
import type { Level2State } from "./level2/types";
import type { Level3State } from "./level3/types";
import { formatChaseClock } from "./level4/level4Logic";
import type { Level4State } from "./level4/types";
import type { ActiveLevel, HudSnapshot, InputState } from "./types";
import { WorldMap } from "./WorldMap";
import { MAX_CHANCE_HEARTS, outOfHearts } from "./progressStorage";
import { steps } from "./level5/guide";
import "./adventure.css";
import { MillControls, MillMission } from "./level7/MillHud";
import { ArmourBar, DuelControls } from "./level6/DuelHud";
import { RunnerHud } from "./level4/RunnerHud";

export interface TouchHudProps {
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
  onStartLevel8: (restart?:boolean) => void;
  onStartLevel7: (restart?:boolean) => void;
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
    if (hud.gravDir > 0) return "Cross the ceiling";
    return hud.objective.includes("Tower") ? "Wake the tower" : "Reach the blue flower";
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
  if (hud.activeLevel === 1) return hud.gravDir > 0 ? "Jump toward the gold crystal" :
    hud.objective.includes("Tower") ? "Stand on the glowing rune" : "Step onto the blue circle";
  if (hud.level4?.state === "OZ_CHASE") {
    if (hud.level4.pendingTurnDir) return hud.level4.pendingTurnDir === "left" ? "◀ TURN LEFT!" : "TURN RIGHT! ▶";
    return hud.hint;
  }
  if (hud.level4?.state === "TRAP_ESCAPE" || hud.level4?.state === "ALTAR_FINALE") return hud.hint;
  if (hud.level3?.state === "CLOCKWORK_ASCENT") return "Pulse slows pendulums";
  if (hud.level3?.state === "TOWER_COURTYARD") return hud.level3.relaysActivated < 2 ? "Visit both gold rings" : null;
  if (hud.level2?.state === "TOWN_EXPLORE") return "Follow the path to the town square";
  if (hud.level2?.hudMode === "explore") return hud.hint;
  return null;
}

function Mission({ hud }: {hud: HudSnapshot}) {
  if (hud.level8) return <BelowMission data={hud.level8} hearts={hud.hearts??0}/>;
  if (hud.level7) return <MillMission data={hud.level7} hearts={hud.hearts??0}/>;
  if (hud.activeLevel===6 && hud.level6) {
    if(hud.level6.duel)return <ArmourBar fight={hud.level6.duel} hearts={hud.level6.hearts}/>;
    const {stage,ready,hearts,danger,secret}=hud.level6;
    const area=stage==="soar"?"Sky passage":stage==="wire"?"Silent mill":"Hanging garden";
    return <div className="gate-mission sky-mission" data-testid="sky-objective" data-storm={danger}>
      <div>
        <small>{danger?"Lightning":ready?"In reach":area}</small>
        <strong>{hud.objective}</strong>
      </div>
      <div className="sky-score">
        <span data-hearts={hearts} aria-label={hearts+" hearts"}>{"♥".repeat(hearts)}{"♡".repeat(MAX_CHANCE_HEARTS-hearts)}</span>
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
      <span className="gate-life" data-hearts={hud.hearts} aria-label={hud.hearts+" hearts"}>
        {"♥".repeat(hud.hearts ?? 0)}{"♡".repeat(MAX_CHANCE_HEARTS-(hud.hearts ?? 0))}
      </span>
    </div>;
  }
  const {level2: l2, level3: l3, level4: l4} = hud;
  const stats = l2 ?? l3 ?? l4 ?? (hud.hearts !== undefined ? { playerHp: hud.hearts, playerMaxHp: MAX_CHANCE_HEARTS, hudMode: "explore" } : null);
  const progress = l2?.hudMode === "chase" ?
    {label: `Obstacle ${l2.chaseObstacleIndex}/${l2.chaseObstaclesTotal}`, value:l2.chaseProgress, right:l2.chaseSpeed+" m/s"} :
    l3?.hudMode === "ascent" ? {label:"Tier "+l3.ascentTier+"/3", value:l3.ascentProgress, right:"Clockwork"} :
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
  onStartLevel7, onStartLevel8,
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
  const isCinematic = !outOfHearts(hud) && (hud.phase === "opening" || hud.phase === "cutscene");
  const isOutOfHearts = outOfHearts(hud);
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
    const input = touchInputRef.current;
    input.attackHeld = input.duckHeld = input.duckPressed = input.attackPressed = false;
    input.dodgePressed = input.gravityPulsePressed = input.jumpPressed = input.interactPressed = false;
    input.camDeltaYaw = input.camDeltaPitch = 0;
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

  const chapterActions = { hud, onStartLevel2, onStartLevel3, onStartLevel4,
    onStartLevel5, onStartLevel6, onStartLevel7, onStartLevel8, onReplay, onReturnTitle };
  const hint = missionHint(hud);
  const isFlip = hud.nearbyInteractable?.kind === "gravity_flower" || hud.nearbyInteractable?.kind === "restore_crystal";
  const combat = (l2 ?? l3 ?? l4)?.hudMode === "combat";
  return (
    <div className="adventure" style={{position:"absolute",inset:0,pointerEvents:"none",overflow:"hidden"}}>
      {hud.phase === "title" && (
        <WorldMap savedLevel={savedLevel} play={[onStartDirect, onStartLevel2, onStartLevel3, onStartLevel4, () => onStartLevel5(), () => onStartLevel6(), () => onStartLevel7(), () => onStartLevel8()]}
          story={onStartStory} settings={{ isMobile, renderSize, fpsCap, graphicsQuality, onSelectGraphicsQuality,
            onToggleFps, sensitivity, setSensitivity, muted, toggleMute }} />
      )}
      {/* ================= CINEMATIC OVERLAY (LEVEL 1 & LEVEL 2) ================= */}
      {runner && l4 && <RunnerHud data={l4} input={touchInputRef} paused={paused}
        pause={onTogglePause} sensitivity={sensitivity} hint={hud.hint} />}
      {(l4?.state === "TRAP_ESCAPE" || l4?.state === "ALTAR_FINALE") && <div
        aria-hidden="true" style={{position: "absolute", inset: 0, pointerEvents: "none", zIndex: 8,
          background: "#fff1ce", opacity: l4.state === "TRAP_ESCAPE" ? hud.cutsceneProgress : 1 - hud.cutsceneProgress,
          transition: "opacity 80ms linear"}} />}
      {hud.level8 && !!(hud.level8.fade || hud.level8.flash) && <div className="sky-flash"
        style={{opacity:hud.level8.fade||hud.level8.flash,background:hud.level8.fade?"#070a1a":"#c8faff"}}/>}
      {hud.level7 && !!(hud.level7.fade || hud.level7.flash) && <div className="sky-flash"
        style={{opacity:hud.level7.fade||hud.level7.flash,background:hud.level7.fade?"#070a1a":"#fff6d4"}}/>}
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
          {hud.level8 && !!hud.openingTitleAlpha && <div className={hud.level8.movie==="reflection"?"gate-title below-teaser":"gate-title sun-intro"} style={{opacity:hud.openingTitleAlpha}}>
            {hud.level8.movie==="reflection" ? <><small>CHAPTER NINE</small>The Dark Reflection</>
              : <><small>CHAPTER EIGHT · THE WIND KINGDOM</small>The Curse of the Sun Kingdom</>}
          </div>}
          {hud.level7 && !!hud.openingTitleAlpha && <div className="gate-title" style={{opacity:hud.openingTitleAlpha}}>
            <small>CHAPTER SEVEN · THE WIND KINGDOM</small>The Broken Windmill
          </div>}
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
              minHeight: 44,
              fontSize: 14,
            }}
          >
            {hud.phase === "opening" ? "Skip Story ⏭" : "Skip ⏭"}
          </button>

          {(l2?.dialogueText || l3?.dialogueText || l4?.dialogueText || hud.cutsceneSubtitle) && (
            <div
              style={{
                position: "absolute",
                zIndex: hud.level8 ? 9 : undefined,
                width: hud.level8 ? "82%" : undefined,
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
              {(l2?.dialogueSpeaker || l3?.dialogueSpeaker || l4?.dialogueSpeaker || hud.level5?.speaker || hud.level6?.speaker || hud.level7?.speaker || hud.level8?.speaker) && (
                <div style={{ fontSize: 12, fontWeight: 800, color: "#38bdf8", letterSpacing: 1.4, marginBottom: 2 }}>
                  {(l2?.dialogueSpeaker ?? l3?.dialogueSpeaker ?? l4?.dialogueSpeaker ?? hud.level5?.speaker ?? hud.level6?.speaker ?? hud.level7?.speaker ?? hud.level8?.speaker ?? "").toUpperCase()}
                </div>
              )}
              <div>{l2?.dialogueText ?? l3?.dialogueText ?? l4?.dialogueText ?? hud.cutsceneSubtitle}</div>
            </div>
          )}
        </>
      )}

      {/* ================= PLAYING HUD (LEVEL 1, LEVEL 2 & LEVEL 3) ================= */}
      {controlsVisible && !runner && (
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
          {hint && !combat && !hud.level8 && !hud.level7 && !hud.level6?.duel && <div className="tip">{hint}</div>}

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
          {hud.level8 ? <BelowControls data={hud.level8} input={touchInputRef.current} hint={hud.hint}/>
            : hud.level7 ? <MillControls data={hud.level7} input={touchInputRef.current} hint={hud.hint}/>
            : hud.level6?.duel ? <DuelControls fight={hud.level6.duel} danger={hud.level6.danger}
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

      {paused && hud.phase === "playing" && (
        <PauseMenu {...chapterActions} {...{onRespawn, onTogglePause, onToggleFps, onSelectGraphicsQuality,
          onJumpLevel2, onJumpLevel3, onJumpLevel4, graphicsQuality, renderSize, fpsCap, isMobile,
          sensitivity, setSensitivity, muted, toggleMute}} objective={missionText(hud)} />
      )}
      {hud.phase === "complete" && <ChapterResults {...chapterActions}/>}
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

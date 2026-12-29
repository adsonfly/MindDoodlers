import React, { useLayoutEffect, useRef, useState } from "react";
import type { InputState } from "../types";
import type { Level4HudData } from "./types";
import { setRunnerMode, watchTilt } from "./runnerMotion";
import { BIOME_COUNT, BIOME_DURATION_SEC, formatChaseClock } from "./level4Logic";
import { sound } from "../audio";
import "./runner.css";

export function RunnerHud({ data, input, paused, pause, sensitivity, hint }: {
  data: Level4HudData; input: React.MutableRefObject<InputState>; paused: boolean;
  pause: () => void; sensitivity: number; hint: string | null;
}) {
  const trap = data.state === "TRAP_ESCAPE";
  const [tilting, setTilting] = useState(false);
  const [holding, setHolding] = useState(true);
  const [hidden, setHidden] = useState(document.hidden);
  const active = !hidden && !paused && !data.outOfHearts;
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  useLayoutEffect(() => {
    const change = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", change);
    return () => {
      document.removeEventListener("visibilitychange", change);
      setRunnerMode(false, false);
    };
  }, []);
  useLayoutEffect(() => {
    setRunnerMode(true, active && !trap);
    start.current = null;
    input.current.runnerSwipe = undefined;
    setTilting(false);
    if (active && !trap) return watchTilt(input.current, sensitivity, setTilting);
  }, [active, trap, sensitivity, input]);
  useLayoutEffect(() => {
    const state = input.current;
    state.runnerHold = true;
    setHolding(true);
    const since = performance.now();
    const id = window.setInterval(() => {
      const elapsed = performance.now() - since;
      if (!active || elapsed < 1000 || (innerWidth > innerHeight && elapsed < 2200)) return;
      clearInterval(id);
      state.runnerHold = false;
      setHolding(false);
    }, 50);
    return () => { clearInterval(id); state.runnerHold = false; };
  }, [active, input]);
  const readSwipe = (e: React.PointerEvent) => {
    const p = start.current;
    if (!p || p.id !== e.pointerId || holding || !active) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < Math.max(22, Math.min(38, innerWidth * .07))) return;
    start.current = null;
    input.current.runnerSwipe = Math.abs(dx) > Math.abs(dy)
      ? dx > 0 ? "right" : "left" : dy > 0 ? "down" : "up";
  };
  if (!active) return null;
  const warning = data.pendingTurnDir;
  const early = data.chaseTimeSec % BIOME_DURATION_SEC < 1.9;
  const remaining = Math.ceil(Math.max(0, data.chaseDurationSec-data.chaseTimeSec));
  const steeringHint = data.chaseTimeSec < 2.4 ? (tilting ? "Tilt to steer" : "Swipe left or right to steer") : null;
  const note = data.popups?.at(-1);
  const prompt = holding ? (innerWidth > innerHeight ? "Turn your phone upright" : "Get ready")
    : trap ? (data.trapPromptActive ? "Swipe across the rope" : "")
    : warning ? warning === "left" ? "‹  Swipe left" : "Swipe right  ›"
    : hint || steeringHint;
  return <div className="run4" onPointerDown={e => {
    if (!e.isPrimary || holding) return;
    sound.unlock();
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  }} onPointerMove={readSwipe} onPointerUp={e => {readSwipe(e); start.current = null;}}
     onPointerCancel={() => {start.current = null;}}>
    {!trap && <>
      <div className="run4-bar">
        <div className="run4-score"><span>◆</span> {data.shardsCollected}</div>
        <div className="run4-meter">
          <div key={data.playerHp} className="run4-hearts" aria-label={data.playerHp+" hearts left"}>{"♥".repeat(data.playerHp)}<span>{"♥".repeat(Math.max(0,data.playerMaxHp-data.playerHp))}</span></div>
          <div className="run4-track" role="progressbar" aria-label="Chase" aria-valuenow={Math.round(data.chaseProgress*100)}>
            {Array.from({length:BIOME_COUNT},(_,i)=><span key={i}>
              <i style={{transform:"scaleX("+Math.min(1,Math.max(0,data.chaseProgress*BIOME_COUNT-i))+")"}}/>
            </span>)}
          </div>
          <time className={remaining<=5?"run4-time last":"run4-time"}>{formatChaseClock(remaining)}</time>
        </div>
        <button type="button" onPointerDown={e=>e.stopPropagation()} aria-label="Pause" onClick={pause}>Ⅱ</button>
      </div>
      {early && !holding && <div key={data.biomeIndex} className="run4-chapter">{data.biomeName}</div>}
      {note && (!early || note.text.includes("♥") || note.text.includes("SAVED")) &&
        <div key={"note"+note.id} className="run4-note" style={{color:note.color}}>{note.text}</div>}
      {data.powerupActive && <div className="run4-power">{data.powerupActive} · {Math.ceil(data.powerupTimeLeft)}s</div>}
      {data.giantGapM < 4 && data.biomeIndex !== 3 && <div className="run4-danger" />}
    </>}
    {prompt && <div className={"run4-prompt" + (warning || trap ? " urgent" : "")}>{prompt}</div>}
  </div>;
}

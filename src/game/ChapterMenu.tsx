import React, { useState } from "react";
import { sound } from "./audio";
import { chapter, chapters, controls, formatTime, islandFor, results } from "./chapters";
import { allFeathers, collected, feathers } from "./level7/feathers";
import type { MillHud } from "./level7/mill";
import { getPresetDisplayName } from "../engine/performanceManager";
import type { TouchHudProps } from "./TouchHud";
import type { HudSnapshot } from "./types";
import "./chapterMenu.css";

type MenuProps = Pick<TouchHudProps, "hud" | "onStartLevel2" | "onStartLevel3" | "onStartLevel4" |
  "onStartLevel5" | "onStartLevel6" | "onStartLevel7" | "onStartLevel8" | "onReplay" | "onReturnTitle">;
type PauseProps = MenuProps & Pick<TouchHudProps, "isMobile" | "renderSize" | "fpsCap" |
  "graphicsQuality" | "onSelectGraphicsQuality" | "onToggleFps" | "onTogglePause" |
  "onRespawn" | "onJumpLevel2" | "onJumpLevel3" | "onJumpLevel4"> & {
    sensitivity: number;
    setSensitivity: (n: number) => void;
    muted: boolean;
    toggleMute: () => void;
    objective: string;
  };

function replay(p: MenuProps) {
  switch (p.hud.activeLevel) {
    case 1: return p.onReplay();
    case 2: return p.onStartLevel2();
    case 3: return p.onStartLevel3();
    case 4: return p.onStartLevel4();
    case 5: return p.onStartLevel5(true);
    case 6: return p.onStartLevel6(true);
    case 8: return p.onStartLevel8(true);
    case 7: return p.onStartLevel7(true);
  }
}

function sceneChoices(p: PauseProps): [string, () => void][] {
  switch (p.hud.activeLevel) {
    case 1: return [["Underground Pursuit", p.onStartLevel2], ["The Sleeping Giant", p.onStartLevel3]];
    case 2: return [
      ["Town Square", () => p.onJumpLevel2("TOWN_EXPLORE")],
      ["Tunnel Chase", () => p.onJumpLevel2("SLIDE_CHASE", 1)],
      ["Thief Fight", () => p.onJumpLevel2("THIEF_COMBAT")],
      ["Guardian Boss", () => p.onJumpLevel2("BOSS_COMBAT")],
      ["The Sleeping Giant", p.onStartLevel3],
    ];
    case 3: return [
      ["Courtyard", () => p.onJumpLevel3("TOWER_COURTYARD")],
      ["Clockwork Ascent", () => p.onJumpLevel3("CLOCKWORK_ASCENT")],
      ["Awakening", () => p.onJumpLevel3("GIANT_AWAKENING")],
      ["Sleeping Giant", () => p.onJumpLevel3("GIANT_BOSS")],
      ["The Stolen Diamond", p.onStartLevel4],
    ];
    case 4: return [
      ["Cave Heist", () => p.onJumpLevel4("CAVE_HEIST")],
      ["Enchanted Forest", () => p.onJumpLevel4("OZ_CHASE", 0)],
      ["Emerald Highlands", () => p.onJumpLevel4("OZ_CHASE", 1)],
      ["Forgotten Kingdom", () => p.onJumpLevel4("OZ_CHASE", 2)],
      ["Sky Kingdom", () => p.onJumpLevel4("OZ_CHASE", 3)],
      ["Trapbridge", () => p.onJumpLevel4("OZ_CHASE", 4)],
      ["Trap Scene", () => p.onJumpLevel4("TRAP_ESCAPE")],
      ["Altar Finale", () => p.onJumpLevel4("ALTAR_FINALE")],
    ];
    default: return [];
  }
}

export type SettingsProps = Pick<PauseProps, "isMobile" | "renderSize" | "fpsCap" | "graphicsQuality" |
  "onSelectGraphicsQuality" | "onToggleFps" | "sensitivity" | "setSensitivity" | "muted" | "toggleMute">;

export function Settings(p: SettingsProps & { hud?: HudSnapshot }) {
  const [volume, setVolume] = useState(sound.skyVolume);
  return <div className="book-settings">
    <div className="book-line">Graphics <output aria-label="Render resolution">{p.renderSize}</output></div>
    <div role="group" aria-label="Graphics" className="book-row">
      {(["low", "medium", "high"] as const).map((q, i) =>
        <button key={q} aria-pressed={p.graphicsQuality === q} onClick={() => p.onSelectGraphicsQuality(q)}
          title={p.isMobile ? ["Battery saver", "720p target", "1080p target"][i] : getPresetDisplayName(q)}>
          {p.isMobile ? ["Low", "HD", "Full HD"][i] : ["Low", "Balanced", "High"][i]}
        </button>)}
    </div>
    <div className="book-row">
      <button onClick={p.onToggleFps} aria-label={"Frame cap " + p.fpsCap + " FPS"}>{p.fpsCap} FPS</button>
      <button aria-pressed={!p.muted} onClick={p.toggleMute}>{p.muted ? "Sound off" : "Sound on"}</button>
    </div>
    {(!p.hud || p.hud.activeLevel === 6) && <label className="book-line">Music
      <input aria-label="Level 6 music volume" type="range" min={0} max={100} value={volume}
        onChange={e => { sound.skyVolume = e.currentTarget.valueAsNumber; setVolume(sound.skyVolume); }} />
      <output>{volume}%</output>
    </label>}
    {(!p.hud || p.hud.activeLevel === 4) && <label className="book-line">Tilt sensitivity
      <input aria-label="Tilt sensitivity" type="range" min={.55} max={1.8} step={.05}
        value={p.sensitivity} onChange={e => p.setSensitivity(e.currentTarget.valueAsNumber)} />
      <output>{Math.round(100 * p.sensitivity)}%</output>
    </label>}
  </div>;
}

export function PauseMenu(p: PauseProps) {
  const [tab, choose] = useState("Game");
  const level = p.hud.activeLevel;
  const current = chapter(level);
  const choices = sceneChoices(p);
  const tabs = choices.length ? ["Game", "Settings", "Scenes"] : ["Game", "Settings"];
  return <div className="chapter-shade" onClick={e => { if (e.target === e.currentTarget) p.onTogglePause(); }}>
    <section role="dialog" aria-modal="true" aria-label="Game paused" className="book pause-sheet">
      <div className="book-cover" style={islandFor(level - 1).thumbnail}>
        <div className="book-kicker">Level {level} &nbsp; / &nbsp; Paused</div>
        <h2>{current.name}</h2>
        <p>{p.objective}</p>
        <button className="book-gold" onClick={p.onTogglePause}>
          <svg aria-hidden="true" viewBox="0 0 16 16" width="15" height="15"><path fill="currentColor" d="M2 1Q2 0 4 1L15 7Q16 8 15 9L4 15Q2 16 2 15Z"/></svg>
          Resume
        </button>
        <button onClick={p.onReturnTitle}>Lobby</button>
      </div>
      <div className="book-page">
        <div className="book-row book-tabs" role="group" aria-label="Pause options">
          {tabs.map(t => <button key={t} aria-pressed={tab === t} onClick={() => choose(t)}>{t}</button>)}
        </div>
        {tab === "Game" ? <>
          <p className="book-help">{controls(p.hud, p.isMobile)}</p>
          {p.hud.level7&&<MillChallenges data={p.hud.level7}/>}
          <button onClick={() => {p.onRespawn(); p.onTogglePause();}}>Respawn at checkpoint</button>
          <button onClick={() => replay(p)}>Restart Level {level}</button>
        </> : tab === "Settings" ? <Settings {...p}/> :
          <div className="book-scenes">{choices.map(([label, go]) =>
            <button key={label} onClick={go}>{label}</button>)}</div>}
      </div>
    </section>
  </div>;
}

function MillChallenges({data}:{data:MillHud}){
  const {mask,best,flawless}=data.record;
  const areas=[["bridge","Bridge"],["works","Gears"],["gravity","Gravity"],["rescue","Rescue"],["core","Core"]] as const;
  return <div className="mill-goals">
    <strong>{mask===allFeathers?"Gold wing trails unlocked":"Find all nine feathers for gold wing trails"}</strong>
    <div>{areas.map(([room,label])=>{
      const total=feathers.filter(f=>f.room===room).length,n=collected(mask,room);
      return <span key={room} data-cleared={n===total}>{label} <b>{n}/{total}</b></span>;
    })}</div>
    <small>{best?"Best "+formatTime(best)+" · ":""}{flawless?"★ Flawless clear":"Bonus star · Finish without losing a heart"}</small>
  </div>;
}

function Crest() {
  return <svg className="book-crest" viewBox="0 0 188 66" aria-hidden="true">
    <defs>
      <linearGradient id="metal" x2="0" y2="1">
        <stop stopColor="#fff6b0"/><stop offset=".55" stopColor="#ffce49"/><stop offset="1" stopColor="#ef8122"/>
      </linearGradient>
      <path id="wing" d="M72 25 10 14Q14 25 29 28L23 30Q29 38 43 38L38 42Q50 49 63 45L72 39Z"/>
    </defs>
    <g fill="url(#metal)" stroke="#fff5b6" strokeWidth="1.6" strokeLinejoin="round">
      <use href="#wing"/><use href="#wing" transform="translate(188) scale(-1 1)"/>
      <path d="m94 3 9 18 21 3-15 15 4 21-19-10-19 10 4-21-15-15 21-3Z" strokeWidth="3"/>
    </g>
    <path fill="#fff9cb" d="m94 8 0 24-23-6 16-2Z"/>
    <path fill="#ffec98" d="m42 2 3 6 6 3-6 2-3 7-2-7-7-2 7-3Zm104 0 3 6 6 3-6 2-3 7-2-7-7-2 7-3Z"/>
  </svg>;
}

export function ChapterResults(p: MenuProps) {
  const { hud } = p;
  const level = hud.activeLevel;
  const current = chapter(level);
  const next = chapters.at(level);
  const advance = [p.onStartLevel2, p.onStartLevel3, p.onStartLevel4, () => p.onStartLevel5(), () => p.onStartLevel6(), () => p.onStartLevel7(), () => p.onStartLevel8()][level - 1];
  return <div className="chapter-shade victory-shade">
    <section role="dialog" aria-label={"Level " + level + " complete"} className="book victory">
      <Crest/>
      <div className="book-kicker">Level {level} complete</div>
      <h2>{current.name}</h2>
      <p>{current.ending}</p>
      <dl>{results(hud).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {hud.level7&&<div className="mill-awards">
        <span data-earned="true">★ Mill restored</span>
        <span data-earned={!hud.level7.falls}>{hud.level7.falls?"☆ No hearts lost":"★ Flawless"}</span>
        <span data-earned={hud.level7.record.mask===allFeathers}>{hud.level7.record.mask===allFeathers?"★ Gold trails":"☆ All feathers"}</span>
      </div>}
      {next ? <button className="book-gold" data-testid={"continue-level" + next.id + "-btn"}
        onClick={() => {sound.unlock(); advance();}}>Continue to {next.name} →</button>
        : <strong className="book-next">Next in the story · The Dark Reflection</strong>}
      <div className="book-row">
        <button data-testid={"replay-level" + level} onClick={() => replay(p)}>Replay Level {level}</button>
        <button className={!next ? "book-gold" : undefined} onClick={p.onReturnTitle}>Lobby</button>
      </div>
    </section>
  </div>;
}

import React, { useEffect, useRef, useState } from "react";
import type { ActiveLevel } from "./types";
import { sound } from "./audio";
import { chapters, islandFor, mapWorlds, worldSize } from "./chapters";
import { heartsFor, isCleared, loadPlayerProgress } from "./progressStorage";
import { readGate } from "./level5/gateLogic";
import { readMill } from "./level7/mill";
import { readSky } from "./level6/skyLogic";
import { loadLevel4Save } from "./level4/level4Logic";
import { Settings, type SettingsProps } from "./ChapterMenu";
import { AtlasIcon, GemHearts, ToolIcon, Wordmark } from "./LobbyArt";
import { DoodlePin, LobbyDoodle } from "./LobbyDoodle";
import { LobbyMusic } from "./lobbyMusic";
import { activeVersionLabel } from "./otaUpdater";
import "./lobby.css";

interface MapProps {
  savedLevel: ActiveLevel;
  play: Array<() => void>;
  story: () => void;
  settings: SettingsProps;
}

type Panel = "home" | "map" | "settings" | "hearts";
const pad = (n: number) => String(n).padStart(2, "0");

function savedChapters() {
  const saved = loadPlayerProgress();
  saved.level4Completed ||= loadLevel4Save().sagaCompleted;
  saved.level5Completed ||= readGate()?.stage === "complete";
  saved.level7Completed ||= readMill()?.stage === "complete";
  saved.level6Completed ||= readSky()?.stage === "complete";
  return saved;
}

function motes() {
  return <div className="sun-motes" aria-hidden="true">{Array.from({length:24}, (_,i) =>
    <i key={i} style={{ left:(7 + i*37%87)+"%", bottom:(10+i*29%51)+"%",
      animationDelay: -i*.79+"s", animationDuration:(4 + i%5)+"s" }}/>)}</div>;
}

function ActiveVersion() {
  const [label, setLabel] = useState<string | null>(null);
  useEffect(() => {
    let mounted = true;
    void activeVersionLabel().then(value => { if (mounted) setLabel(value); });
    return () => { mounted = false; };
  }, []);
  return label ? <small className="lobby-version">{label}</small> : null;
}

export function WorldMap({ savedLevel, play, story, settings }: MapProps) {
  const [progress] = useState(savedChapters);
  const [selected, choose] = useState(savedLevel);
  const [panel, show] = useState<Panel>("home");
  const [page, setPage] = useState(islandFor(selected-1).world);
  const focus = useRef<HTMLButtonElement>(null);
  const prior = useRef<Panel>("home");
  const picker = useRef<HTMLButtonElement>(null);
  const gear = useRef<HTMLButtonElement>(null);
  const life = useRef<HTMLButtonElement>(null);
  const current = chapters[selected - 1];
  const hearts = heartsFor(selected, progress);
  const world = mapWorlds[page];
  const lobbyMusic = useRef<LobbyMusic|null>(null);
  const spread = chapters.slice(page * worldSize, (page + 1) * worldSize);
  const cleared = spread.filter(c => isCleared(progress,c.id)).length;
  const start = () => { sound.unlock(); void lobbyMusic.current?.play(); play[selected - 1](); };
  const cycle = (direction: number) => {
    choose(id => chapters[(id - 1 + direction + chapters.length) % chapters.length].id);
  };
  const open = (target:Panel) => () => {
    prior.current = target;
    sound.unlock();
    if (target === "map") setPage(islandFor(selected - 1).world);
    show(target);
  };
  useEffect(() => {
    lobbyMusic.current = new LobbyMusic();
    return () => { lobbyMusic.current?.dispose(); lobbyMusic.current = null; };
  }, []);
  useEffect(() => {
    lobbyMusic.current?.sync();
  }, [settings.muted]);
  useEffect(() => {
    if (panel === "home" && prior.current !== "home") {
      const target = prior.current === "settings" ? gear : prior.current === "hearts" ? life : picker;
      target.current?.focus({preventScroll:true});
      prior.current = "home";
    } else focus.current?.focus({preventScroll:true});
    const onKey = (e:KeyboardEvent) => {
      if (e.key === "Escape") show("home");
      if (panel !== "home" || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        cycle(e.key === "ArrowRight" ? 1 : -1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel]);

  return <section className="doodle-lobby" data-screen={panel} aria-label="MindDoodlers · The Broken World">
    <div className="lobby-scene" aria-hidden="true">
      <div className="lobby-landscape">
        <img src="/art/lobby.webp" width="1672" height="941" alt="" draggable={false}/>
        <i className="flower-light"/>
        <LobbyDoodle active={panel==="home"}/>
      </div>
    </div>
    {panel === "home" && <>
      {motes()}
      <Wordmark/>
      <div className="lobby-tools">
        <button ref={life} className="lobby-health" aria-label={hearts+" of 3 hearts · How hearts work"} onClick={open("hearts")}><GemHearts value={hearts}/></button>
        <button className="round-tool" aria-label={settings.muted?"Unmute":"Mute"} onClick={settings.toggleMute}><ToolIcon name={settings.muted?"mute":"sound"}/></button>
        <button ref={gear} className="round-tool" aria-label="Settings" onClick={open("settings")}><ToolIcon name="settings"/></button>
      </div>
      <div className="launch-dock">
        <div className="chapter-picker">
          <button aria-label="Previous level" onClick={()=>cycle(-1)}>‹</button>
          <button ref={picker} className="lobby-chapter" aria-label="Choose a level" onClick={open("map")}>
            <span className="island-mini" style={islandFor(selected-1).thumbnail}/>
            <span aria-live="polite" key={selected}><small>Level {pad(selected)}{isCleared(progress,selected)?"  ✓":""}</small>
              <strong>{current.name}</strong></span>
          </button>
          <button aria-label="Next level" onClick={()=>cycle(1)}>›</button>
        </div>
        <button className="launch-game" data-start="true" aria-label={"Play Level "+selected} onClick={start}>
          <span>Start</span><svg aria-hidden="true" viewBox="0 0 40 32"><path d="M0 1h12l11 15-11 15H0l11-15ZM17 1h12l11 15-11 15H17l11-15Z"/></svg>
        </button>
      </div>
      <nav className="lobby-nav" aria-label="Adventure">
        <button onClick={()=>{sound.unlock();story();}} aria-label="Watch opening story"><AtlasIcon book/><span>Story</span></button>
        <button onClick={open("map")} aria-label="World map"><AtlasIcon/><span>World map</span></button>
      </nav>
    </>}
    {panel==="map" && <div className="island-screen" aria-label="World map">
      <header className="atlas-head">
        <button ref={focus} className="round-tool" aria-label="Back to lobby" onClick={()=>show("home")}><ToolIcon name="back"/></button>
        <h2>World map</h2>
        <span className="atlas-progress"><b>★</b> {cleared} / {spread.length} cleared</span>
      </header>
      <div className="atlas-area">
        <div className="island-chart" style={{backgroundImage:"url("+world.art+")"}}>
          {page===1 && <svg viewBox="0 0 1000 560" preserveAspectRatio="none" aria-hidden="true">
            <path d="M377 202C540 154 433 412 623 364"/>
          </svg>}
          {page===0 && <svg viewBox="0 0 1000 560" preserveAspectRatio="none" aria-hidden="true">
            <path d="M290 415Q333 457 385 414M618 408Q655 445 707 406M949 394Q1013 280 944 165M707 140Q664 102 620 139M380 153Q346 112 292 144"/>
          </svg>}
          {spread.map(({id,name})=>{
            const {x,y,thumbnail} = islandFor(id-1);
            const won = isCleared(progress,id);
            return <button key={id} data-testid={"play-level"+id+"-btn"} className="island-stop"
              style={{left:x+"%",top:y+"%"}} aria-pressed={id===selected}
              aria-label={"Select Level "+id+" · "+name+(won?" · Completed":"")}
              onClick={()=>{ sound.unlock(); sound.playCheckpoint(); choose(id); show("home"); }}>
              <i className="island-mini" style={thumbnail}/>
              {id===selected && <DoodlePin/>}
              <span><b>{pad(id)}</b>{name}{won && <em aria-label="Completed">✓</em>}</span>
            </button>;
          })}
        </div>
      </div>
      <footer className="atlas-footer">
        {page>0 && <button onClick={()=>setPage(page-1)}>‹ Previous world</button>}
        <span>World {pad(page+1)} <i>◆</i> {world.name}</span>
        {page+1<mapWorlds.length ? <button onClick={()=>setPage(page+1)}>Next world ›</button> : <small>More worlds coming soon</small>}
      </footer>
    </div>}
    {(panel==="settings" || panel==="hearts") && <div className="chapter-shade" onClick={e=>{if(e.target===e.currentTarget)show("home");}}>
      <section className="book lobby-sheet" role="dialog" aria-modal="true" aria-label={panel==="settings"?"Settings":"How hearts work"}>
        <header><h2>{panel==="settings"?"Settings":"Level "+pad(selected)+" hearts"}</h2>
          {panel==="settings" && <ActiveVersion/>}
          <button ref={focus} className="round-tool" aria-label="Close" onClick={()=>show("home")}><ToolIcon name="close"/></button>
        </header>
        {panel==="settings" ? <Settings {...settings}/> : <>
          <GemHearts value={hearts}/>
          <p>You have {hearts} of 3 hearts in {current.name}. Each level keeps its own hearts, even when you leave.</p>
          <p>At zero, watch a rewarded ad in the app to continue, or restart the level from the beginning with three hearts.</p>
          <button className="book-gold" onClick={()=>show("home")}>Got it</button>
        </>}
      </section>
    </div>}
  </section>;
}

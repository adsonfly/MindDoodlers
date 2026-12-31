import React, { useState } from "react";
import type { ActiveLevel } from "./types";
import { sound } from "./audio";

import { chapters as regions } from "./chapters";
import { isCleared, loadPlayerProgress } from "./progressStorage";
import { readGate } from "./level5/gateLogic";
import { readSky } from "./level6/skyLogic";
import { loadLevel4Save } from "./level4/level4Logic";

interface MapProps {
  savedLevel: ActiveLevel;
  play: Array<() => void>;
  story: () => void;
  muted: boolean;
  toggleMute: () => void;
}

export function WorldMap({ savedLevel, play, story, muted, toggleMute }: MapProps) {
  const [selected, choose] = useState<ActiveLevel>(savedLevel);
  const current = regions[selected - 1];
  const [progress] = useState(() => {
    const saved = loadPlayerProgress();
    // Recognize endings recorded before the shared progress file tracked levels 4–6.
    saved.level4Completed ||= loadLevel4Save().sagaCompleted;
    saved.level5Completed ||= readGate()?.stage === "complete";
    saved.level6Completed ||= readSky()?.stage === "complete";
    return saved;
  });
  return (
    <section className="world-map" aria-label="MindDoodlers – The Broken World">
      <div className="map-land">
        <img src="/art/map.webp" alt="MindDoodlers – The Broken World" draggable={false} />
        <svg className="gate-route" viewBox="0 0 880 412" preserveAspectRatio="none" aria-hidden="true">
          <path d="M774 82 C710 88 643 9 563 66 Q488 103 422 74" fill="none" stroke="#fff6bb"
            strokeWidth="3.4" strokeDasharray="3 8" strokeLinecap="round" />
        </svg>
        {regions.map(({id, name, x, y}) => (
          <button className="map-pin" key={id} data-testid={`play-level${id}-btn`}
            style={{left:x+"%",top:y+"%"}} aria-pressed={id===selected}
            aria-label={`Select Level ${id} · ${name}${isCleared(progress, id) ? " · Completed" : ""}`} title={name}
            onClick={() => { sound.unlock(); choose(id); }}>
            <span>{id}{isCleared(progress, id) && <i className="seal" aria-hidden="true">
              <svg viewBox="0 0 16 16"><path d="M2 8l4 4 8-9"/></svg>
            </i>}</span>
          </button>
        ))}
      </div>
      <button className="sound-toggle" aria-label={muted ? "Unmute" : "Mute"} aria-pressed={muted}
        onClick={toggleMute}>
        <svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true">
          <path fill="currentColor" d="M2 9h4l6-5v16l-6-5H2z"/>
          <path fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"
            d={muted ? "M16 9l6 6m0-6l-6 6" : "M16 8q4 4 0 8m3-11q7 7 0 14"}/>
        </svg>
      </button>
      <div className="map-start">
        <strong aria-live="polite">{current.name}</strong>
        <button data-start="true" aria-label={`Play Level ${selected}`}
          onClick={() => { sound.unlock(); play[selected - 1](); }}>
          Play <svg width=".68em" height=".78em" viewBox="0 0 24 26" aria-hidden="true"><path fill="currentColor" d="M2 4Q2 0 6 2L21 11Q24 13 21 15L6 24Q2 26 2 22Z"/></svg>
        </button>
      </div>
      <button className="story-btn" aria-label="Watch Opening Story" onClick={() => { sound.unlock(); story(); }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14"/>
        </svg>
        Story
      </button>
    </section>
  );
}

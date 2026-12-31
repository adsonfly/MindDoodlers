import React from "react";

// Hand-lettered so the title and illustrated controls work offline on Android too.
export function Wordmark() {
  return <svg viewBox="0 0 452 107" className="lobby-logo" role="img" aria-label="MindDoodlers · The Broken World">
    <defs>
      <path id="title-ink" d="M26 66 37 18 51 57 74 14 76 65
        M94 36 90 64 M97 18l.1-.2
        M110 36 107 64Q132 6 133 50L132 63
        M164 39C146 21 133 72 153 63Q163 60 167 41L173 11 165 64
        M194 16 190 64C230 68 245 9 191 16
        M252 32C231 29 224 67 245 64C263 63 268 33 252 32
        M288 32C267 31 262 67 282 64C300 62 303 31 288 32
        M327 39C308 22 295 71 315 64Q326 61 329 40L334 13 326 64
        M354 12 345 58Q344 66 350 64
        M366 51Q391 48 384 36C374 22 350 60 372 64Q379 66 385 60
        M402 34 397 64Q402 36 415 35
        M443 34C429 27 417 43 431 48C451 55 424 72 416 61"/>
    </defs>
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <use href="#title-ink" stroke="#0f1525" strokeWidth="19"/>
      <use href="#title-ink" stroke="#ffce66" strokeWidth="11.5" transform="translate(0 2)"/>
      <use href="#title-ink" stroke="#fffbdf" strokeWidth="11"/>
      <path d="M9 19l10 10M5 40l9 3M16 5l6 10M426 16l7-10M440 20l8-4M50 92h43m266 0h43" stroke="#ffd276" strokeWidth="4"/>
    </g>
    <text x="226" y="99" textAnchor="middle" textLength="245" lengthAdjust="spacing" fill="#ffde83" fontSize="19" fontWeight="900">THE BROKEN WORLD</text>
  </svg>;
}

export function GemHearts({ value }: {value: number}) {
  return <span className="gem-hearts" aria-label={value + " of 3 hearts"} data-hearts={value}>
    {[0,1,2].map(i=><svg key={i} viewBox="0 0 36 34" aria-hidden="true">
      <path d="M18 31 4 17C-3 6 10-3 18 6 26-3 39 6 32 17Z" stroke="#481c39" strokeWidth="3" fill={i<value?"#cc244a":"#132642"}/>
      {i<value?<><path fill="#ff5366" d="M18 26 5 14Q1 3 13 4L18 9 23 4Q35 3 31 14Z"/>
        <path d="m18 26 1-13 12 1Z" fill="#f7294e"/><path d="m5 14 14-1-6-9-6 2Z" fill="#ff8291"/>
        <path d="m7 10 3-3m14 0 2 0" stroke="#fffce0" strokeWidth="3" strokeLinecap="round"/></>:
      <path d="M18 30 5 17C-2 6 10-2 18 7 26-2 38 6 31 17Z" stroke="#8ca3b9" strokeWidth="2" fill="none"/>}
    </svg>)}
  </span>;
}

export function AtlasIcon({book=false}:{book?:boolean}){
  return <svg className="atlas-icon" viewBox="0 0 88 72" aria-hidden="true" strokeLinejoin="round" strokeLinecap="round">
    {book ? <g transform="rotate(-8 44 36)">
      <path d="m14 17 45-9 15 9v44L29 69 14 60Z" fill="#7f3f36" stroke="#0d1b33" strokeWidth="5"/>
      <path d="m17 54 43-8 11 7v5l-42 8-12-8Z" fill="#fff5cf" stroke="#cc893e" strokeWidth="2"/>
      <path d="M14 17 59 7l13 8v38L28 61l-14-8Z" fill="#205889" stroke="#ffda7a" strokeWidth="3"/>
      <path d="M14 17 28 25v36l-14-8Z" fill="#183e68" stroke="#ffce6a" strokeWidth="3"/>
      <path d="m28 25 44-10M14 27l14 8m-14 8 14 8" fill="none" stroke="#fbce68" strokeWidth="3"/>
      <path d="m49 26 5 9 9 2-9 6-5 11-5-9-9-3 9-6Z" fill="#ffe071"/>
      <path d="m49 34 4 5-4 7-4-5Z" fill="#71fffc"/><path d="M57 57v12l4-4 4 2V55" fill="#ef5741"/>
    </g> : <g transform="rotate(6 44 36)">
      <path d="M6 20 30 9l25 9 21-8 7 42-25 12-26-8L6 68Z" fill="#ffe6a1" stroke="#101d38" strokeWidth="5"/>
      <path d="M6 20 30 9l25 9 21-8 7 42-25 12-26-8L6 68Z" fill="#ffdf8d" stroke="#fff5c1" strokeWidth="2.5"/>
      <path d="m10 24 18-8 1 35-19 10Zm48-1 15-7 5 33-17 8Z" fill="#7ac998"/>
      <path d="m30 10 25 9 3 44-26-7Z" fill="#dea353"/>
      <path d="m12 55 6-14 12-6 14 6 16-9 16-1" fill="none" stroke="#60cfe8" strokeWidth="6"/>
      <path d="M18 45Q21 24 36 41T60 35" strokeDasharray="3 5" stroke="#543336" fill="none" strokeWidth="3"/>
      <path d="M59 41Q46 29 46 18a13 13 0 1 1 26 0q0 9-13 23Z" fill="#fc5643" stroke="#922c2b" strokeWidth="3"/>
      <circle cx="59" cy="18" r="6" fill="#fff5ce"/>
    </g>}
  </svg>;
}

export function ToolIcon({name}:{name:"back"|"sound"|"mute"|"settings"|"close"}) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name==="back"?<path d="M21 12H4m8-8-8 8 8 8"/>:name==="close"?<path d="m6 6 12 12M6 18 18 6"/>:
      name==="settings"?<><path d="m10 2-.7 2.5-2.1 1.2-2.6-.5-2 3.7 1.9 1.8v2.6l-1.9 1.8 2 3.7 2.6-.5 2.1 1.2L10 22h4l.7-2.5 2.1-1.2 2.6.5 2-3.7-1.9-1.8v-2.6l1.9-1.8-2-3.7-2.6.5-2.1-1.2L14 2Z"/><circle cx="12" cy="12" r="3.3"/></>:
        <><path fill="currentColor" d="M2 9h4l6-5v16l-6-5H2z"/><path d={name==="mute"?"M16 9l6 6m0-6-6 6":"M16 8q4 4 0 8m3-11q7 7 0 14"}/></>}
  </svg>;
}

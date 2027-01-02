import React from "react";
import {sound} from "../audio";
import type {InputState} from "../types";
import type {SunHud} from "./run";
import {arena,titles} from "./route";
import "./below.css";

export function BelowMission({data:d,hearts}:{data:SunHud;hearts:number}){
  return <>
    <div className="gate-mission sky-mission below-mission" data-boss={!!d.max}>
      <div><small>{d.count}</small><strong>{titles[d.stage]}</strong></div>
      <div className="sky-score">
        <span aria-label={hearts+" hearts"}>{"♥".repeat(hearts)}{"♡".repeat(3-hearts)}</span>
        <div className="sun-guard" aria-label={d.guard+" shield points"}>{[1,2,3,4].map(i=><i key={i} data-full={i<=d.guard}/>)}</div>
      </div>
    </div>
    {arena(d.stage)&&<svg className="sun-radar" viewBox="0 0 100 100" aria-label="Enemy positions">
      <circle cx="50" cy="50" r="47" fill="#0b2133d9" stroke="#f2bb6a" strokeWidth="2"/>
      <circle cx="50" cy="50" r="26" fill="none" stroke="#e0f4ff45"/>
      <path d="M50 50 18 17 Q50 -10 82 17Z" fill="#76f5f531"/>
      {d.radar.map((m,j)=><circle key={j} cx={m.x} cy={m.y} r={m.king?6:4} fill={m.wind?"#fff":m.king?"#ffd465":"#ff5953"} stroke={m.wind?"#ff4429":"#401730"} strokeWidth={m.wind?3:1}/>)}
      <path d="M50 40 57 58 50 55 43 58Z" fill="#83ffff" stroke="#002635"/>
    </svg>}
    {!!d.max&&<div className="raven-armour below-boss">
      <div><b>Immortal Pharaoh</b><small>{d.lit?"Exposed":Math.ceil(d.hp)+" HP"}</small></div>
      <div role="meter" aria-label="Pharaoh" aria-valuemin={0} aria-valuemax={d.max} aria-valuenow={d.hp}>
        <i style={{width:d.hp/d.max*100+"%",background:d.lit?"#6befff":"linear-gradient(#ffdb83,#f44639)"}}/>
      </div>
    </div>}
  </>;
}
const icons={
  Space:"M12 21V3M4 11l8-8 8 8",E:"M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z",
  K:"M4 12a8 8 0 1 0 4-7M2 5v7h7",J:"M4 20L20 4l-1 6L9 20M4 14l6 6M17 3l4 4",
  Q:"M12 14L3 6l3 10 6 4 6-4 3-10-9 8Z",
};
type Key=keyof typeof icons;
export function BelowControls({data:d,input,hint}:{data:SunHud;input:InputState;hint:string|null}){
  const battle=arena(d.stage),ready=d.energy>=100;
  const skills:[Key,string,string,boolean,number?][]=[
    ["Space","Jump",battle?"ultimate":"fire",!!hint?.startsWith("Jump")],
    ["Q",battle?"Raven":"Scout","ward",battle&&!d.call,d.call],
  ];
  if(battle){
    skills.push(["J",d.charge>.26?"Charge":"Strike","fire",d.lit],["K","Roll","roll",d.danger,d.roll],
      ["E",ready?"Eclipse":Math.floor(d.energy)+"%","eclipse",ready]);
  }else if(d.action)skills.push(["E",d.action,"ultimate",true]);
  const release=()=>{input.attackHeld=false;};
  return <>
    {d.range>=0&&!battle&&<div className="sun-guide" data-battle={battle}>
      <svg viewBox="0 0 32 32" style={{transform:"rotate("+d.aim+"rad)"}}><path d="M16 2 28 28 16 22 4 28Z"/></svg>
      {d.range} m
    </div>}
    {hint&&<div className="duel-message below-hint" data-battle={battle} data-warn={d.danger} data-clash={d.ultimate||ready}>
      {d.combo>1&&!d.danger&&!ready&&battle?"Combo ×"+d.combo+" · "+Math.floor(d.energy)+"% Eclipse":hint}{d.charge>0&&<i style={{width:100*d.charge+"%"}}/>}
    </div>}
    <div className="duel-powers below-actions">
      {skills.map(([key,label,slot,on,wait=0])=>{
        const blocked=d.ultimate||wait>0||slot==="eclipse"&&!ready;
        return <button key={key} type="button" data-skill={slot} aria-label={label} data-highlight={!blocked&&on}
          aria-disabled={blocked} onPointerDown={e=>{
            e.preventDefault();e.stopPropagation();if(blocked)return;sound.unlock();
            if(key==="Space")input.jumpPressed=true;
            if(key==="E")input.interactPressed=true;
            if(key==="K")input.dodgePressed=true;
            if(key==="Q")input.gravityPulsePressed=true;
            if(key==="J"){
              e.currentTarget.setPointerCapture(e.pointerId);input.attackHeld=input.attackPressed=true;
            }
          }} onPointerUp={key==="J"?release:undefined} onPointerCancel={key==="J"?release:undefined}
          onLostPointerCapture={key==="J"?release:undefined}>
          <span>{wait?<b>{wait.toFixed(1)}s</b>:<svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={icons[key]}/></svg>}{label}</span><kbd>{key}</kbd>
        </button>;
      })}
    </div>
  </>;
}

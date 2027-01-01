import React from "react";
import { sound } from "../audio";
import type { InputState } from "../types";
import type { BelowHud } from "./run";
import { arena,rush,titles } from "./route";
import "./below.css";

export function BelowMission({data:d,hearts}:{data:BelowHud;hearts:number}){
  return <>
    <div className="gate-mission sky-mission below-mission" data-storm={d.danger}>
      <div><small>{d.count}</small><strong>{titles[d.stage]}</strong>
        {rush(d.stage)&&<div className="below-track"><i style={{width:100*d.progress+"%"}}/></div>}
      </div>
      <div className="sky-score">
        <span aria-label={hearts+" hearts"}>{"♥".repeat(hearts)}{"♡".repeat(3-hearts)}</span>
        {d.shift>=0&&<div className="below-track" data-lit={d.climbing} aria-label="Shadow energy" role="meter"
          aria-valuenow={Math.floor(100*d.shift)} aria-valuemin={0} aria-valuemax={100}>
          <i style={{width:100*d.shift+"%"}}/></div>}
      </div>
    </div>
    {arena(d.stage)&&<div className="raven-armour below-boss" data-final={!d.hp}>
      <div><b>Eclipse Warden</b><small>{d.hp?d.lit?"Exposed":d.hp+" seals":"Unite!"}</small></div>
      <div role="meter" aria-label="Warden seals remaining" aria-valuemin={0} aria-valuemax={6} aria-valuenow={d.hp}>
        <i style={{width:d.hp/6*100+"%",background:d.lit?"#6befff":"linear-gradient(#ffba94,#ff4887)"}}/>
      </div>
    </div>}
  </>;
}
const icons={
  Space:"M12 21V3M4 11l8-8 8 8",E:"M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z",
  K:"M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z",J:"M15 2 4 13h7l-3 9 12-13h-7Z",
  Q:"M5 14V2M1 6l4-4 4 4M19 10v12m-4-4 4 4 4-4",
};
type Key=keyof typeof icons;
export function BelowControls({data:d,input,hint}:{data:BelowHud;input:InputState;hint:string|null}){
  const boss=arena(d.stage),finish=boss&&!d.hp;
  const skills:[Key,string,string,boolean,number?][]=[];
  if(finish)skills.push(["E","Unite","fire",true]);
  else if(d.stage!=="fall"){
    if(boss)skills.push(["J","Strike","fire",d.lit]);
    skills.push(["Space","Jump",boss?"ultimate":"fire",!!hint?.startsWith("Jump")]);
    if(d.shift>=0)skills.push(["K",d.climbing?"Return":"Shift","roll",!d.climbing&&(d.danger||!!hint?.startsWith("Shift"))]);
    if(d.power)skills.push(["Q",d.power,"ward",!d.wait&&(!d.lit||!boss),d.wait]);
    if(d.action)skills.push(["E",d.action,"ultimate",true]);
  }
  return <>
    {hint&&<div className="duel-message below-hint" data-warn={d.danger} data-clash={finish||d.lit&&!d.danger}>
      {hint}{d.meter>0&&<i style={{width:100*d.meter+"%"}}/>}
    </div>}
    <div className="duel-powers below-actions">
      {skills.map(([key,label,slot,on,wait=0])=>{
        const blocked=wait>0||key==="K"&&!d.climbing&&d.shift<=.25;
        return <button key={key} type="button" data-skill={slot} aria-label={label} data-highlight={!blocked&&on}
          aria-disabled={blocked} onPointerDown={e=>{
            e.preventDefault();e.stopPropagation();if(blocked)return;sound.unlock();
            if(key==="Space")input.jumpPressed=true;
            if(key==="E")input.interactPressed=true;
            if(key==="K")input.dodgePressed=true;
            if(key==="Q")input.gravityPulsePressed=true;
            if(key==="J")input.attackPressed=true;
          }}>
          <span>{wait?<b>{wait.toFixed(1)}s</b>:<svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={icons[label==="Raven"?"J":key]}/></svg>}{label}</span>
          <kbd>{key}</kbd>
        </button>;
      })}
    </div>
  </>;
}

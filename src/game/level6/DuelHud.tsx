import React, {useRef} from "react";
import type {InputState} from "../types";
import {sound} from "../audio";
import {armour, canBlock, lives, phases, type DuelHud} from "./duel";
import "./duel.css";

export function ArmourBar({fight,hearts}:{fight:DuelHud;hearts:number}){
  return <>
    <div className="kite-vitals">
      <span>DOODLE</span>
      <b aria-label={hearts+" hearts left"}>{"♥".repeat(hearts)}<i>{"♡".repeat(lives-hearts)}</i></b>
      <div className="mill-distance">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M10 12 8 22h8l-2-10m-2-2L5 3m7 7 7-7m-7 7 7 7m-7-7-7 7"/>
          <path d="m4 4 4 4m10-6-4 4m6 10-4-4M6 18l4-4" strokeWidth="3"/>
        </svg>
        Mill {fight.millDistance} m
      </div>
    </div>
    <div className="raven-armour" data-final={fight.counter}>
      <div><b>Storm Raven</b><small>{phases[fight.phase]}</small></div>
      <div role="meter" aria-label="Raven armour" aria-valuemin={0} aria-valuemax={armour} aria-valuenow={fight.hp}>
        <i style={{width:(fight.hp/armour*100)+"%"}}/>
      </div>
    </div>
  </>;
}
const bindings=[
  ["fire","Fire","J","M14 1 4 13h6L8 23l12-14h-7z"],
  ["roll","Roll","K","M19 8a8 8 0 1 0 .2 8M19 3v6h-6M5 12h8l-3-3m3 3-3 3"],
  ["ward","Shield","Q","M12 2 3 6v5c0 5 5 9 9 11 4-2 9-6 9-11V6zM12 7v9"],
  ["ultimate","Ultimate","E","M12 1l3 8 8 3-8 3-3 8-3-8-8-3 8-3z"],
] as const;

export function DuelControls({fight,input,danger,hint}:{
  fight:DuelHud;input:InputState;danger:boolean;hint:string|null;
}){
  const fire=useRef<number|null>(null);
  function release(e:React.PointerEvent){
    if(e.pointerId===fire.current){input.attackHeld=false;fire.current=null;}
  }
  const blockable=canBlock(fight.threat);
  const warn=danger && fight.urgent && !fight.rolling && !(blockable&&fight.guarded);
  const highlight=fight.counter?"ultimate":warn?(blockable&&!fight.shield?"ward":"roll"):
    fight.charge>=100?"ultimate":!fight.firing&&!fight.threat?"fire":"";
  return <>
    {hint && <div className="duel-message" data-warn={danger} data-clash={fight.counter}>
      {hint}
      {fight.threat && <i style={{width:(100-fight.warning)+"%"}}/>}
    </div>}
    <div className="duel-powers">
      {bindings.map(([id,label,key,path])=>{
        const remaining=id==="ward"?fight.shield:id==="roll"?fight.roll:0;
        const locked=id==="ultimate"?fight.charge<100:remaining>0 || fight.counter;
        return <button type="button" key={id} aria-label={label} data-skill={id} data-highlight={highlight===id}
          data-active={id==="fire"?fight.firing:id==="ward"?fight.guarded:id==="roll"?fight.rolling:false}
          aria-disabled={locked}
          style={id==="ultimate"?{background:"conic-gradient(#ffe180 "+fight.charge+"%,#453353 0)"}:undefined}
          onPointerDown={e=>{
            e.preventDefault();e.stopPropagation();if(locked)return;
            sound.unlock();
            if(id==="fire"){
              fire.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);
              input.attackPressed=true;input.attackHeld=true;
            }else if(id==="roll")input.dodgePressed=true;
            else if(id==="ward")input.gravityPulsePressed=true;
            else input.interactPressed=true;
          }}
          onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
          <span>
            {remaining>0?<b>{remaining.toFixed(1)}s</b>:
              <svg aria-hidden="true" viewBox="0 0 24 24"><path d={path}/></svg>}
            {label}
          </span>
          <kbd>{key}</kbd>
        </button>;
      })}
    </div>
  </>;
}

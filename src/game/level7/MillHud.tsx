import React, { useRef } from "react";
import { sound } from "../audio";
import type { InputState } from "../types";
import { armour } from "./guardian";
import type { MillHud } from "./mill";
import { titles } from "./route";
import { allFeathers, collected, feathers } from "./feathers";
import "./mill.css";

function GoldFeather(){
  return <svg className="gold-feather" aria-hidden="true" viewBox="0 0 24 24">
    <path fill="#ffbe35" stroke="#ffe59b" d="M5 17Q3 5 21 2l-1 7-5 2 4 .2-3 4-5 1 2 1.7Q9 20 5 17Z"/>
    <path stroke="#fff4bc" strokeLinecap="round" strokeWidth="2" d="M3 21 17 6"/>
  </svg>;
}

export function MillMission({data,hearts}:{data:MillHud;hearts:number}){
  const boss=data.stage==="guardian";
  return <>
    <div className="gate-mission sky-mission mill-mission" data-testid="mill-objective" data-storm={data.danger} data-boss={boss}>
      <div><small>{data.count||"Storm Raven"}</small><strong>{boss?"Wind Core":titles[data.stage]}</strong></div>
      <div className="sky-score">
        <span data-hearts={hearts} aria-label={hearts+" hearts"}>{"♥".repeat(hearts)}{"♡".repeat(3-hearts)}</span>
        {!boss&&<b className="plume-count" aria-label={collected(data.record.mask)+" golden feathers"}>
          <GoldFeather/>{collected(data.record.mask)}/{feathers.length}
        </b>}
      </div>
    </div>
    {boss&&<div className="raven-armour" data-final={!data.hp}>
      <div><b>Iron Guardian</b><small>{!data.hp?"Unite!":data.exposed?"Exposed":Math.ceil(data.hp/12)+" rings"}</small></div>
      <div role="meter" aria-label="Guardian armour" aria-valuemin={0} aria-valuemax={armour} aria-valuenow={data.hp}>
        <i style={{width:data.hp/armour*100+"%",background:"linear-gradient(#ffec88,#eb782d 60%,#be3241)"}}/>
      </div>
      {!!data.exposed&&<div className="mill-exposure"><i style={{width:100*data.exposed+"%"}}/></div>}
    </div>}
  </>;
}
type Skill = [string,string,string,string,number?];
const jump:Skill=["fire","Jump","Space","M12 21V3M4 11l8-8 8 8"];
const fire:Skill=["fire","Fire","J","M14 1 4 13h6L8 23l12-14h-7z"];
const shield="M12 2 3 6v5c0 5 5 9 9 11 4-2 9-6 9-11V6zM12 7v9";
export function MillControls({data,input,hint}:{data:MillHud;input:InputState;hint:string|null}){
  const boss=data.stage==="guardian",finish=boss&&!data.hp;
  const held=useRef<number|null>(null);
  function release(e:React.PointerEvent){
    if(e.pointerId===held.current){input.attackHeld=false;held.current=null;}
  }
  const skills:Skill[]=finish||data.gliding?[]:[boss?fire:jump];
  if(boss&&!finish)skills.push(["roll","Shield","K",shield,data.shield],["ultimate","Jump","Space",jump[3]]);
  if(data.power)skills.push(["ward",data.power,"Q",data.power==="Shield"?shield:data.power==="Thunder"?fire[3]:
    "M3 9h15a3 3 0 1 0-3-3M2 13h12a4 4 0 1 1-4 4M18 13h3",boss?data.thunder:0]);
  if(data.action)skills.push([finish?"fire":"roll",data.action,"E","M12 1l3 8 8 3-8 3-3 8-3-8-8-3 8-3z"]);
  return <>
    {data.pickup&&<div className="mill-catch" role="status"><GoldFeather/>
      {data.record.mask===allFeathers?"Gold wing trails unlocked!":"Golden feather  ·  "+collected(data.record.mask)+" / "+feathers.length}
    </div>}
    {hint&&<div className="duel-message" data-warn={data.danger} data-clash={finish||data.perfect||data.counterReady}>
      {hint}{data.warning>0&&<i style={{width:data.warning*100+"%"}}/>}
    </div>}
    <div className="duel-powers">
      {skills.map(([slot,label,key,path,wait=0])=>
        <button key={key} type="button" aria-label={label} data-skill={slot} aria-disabled={wait>0}
          data-counter={key==="K"&&data.counterReady}
          data-highlight={!wait&&(key==="E"||key==="K"&&data.danger||key==="J"&&!!data.exposed||
            key==="Q"&&(boss?!data.exposed&&!data.danger:data.danger||label==="Boost"))}
          onPointerDown={e=>{
            e.preventDefault();e.stopPropagation();if(wait)return;sound.unlock();
            if(key==="Space")input.jumpPressed=true;
            if(key==="J"){
              held.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);
              input.attackPressed=true;input.attackHeld=true;
            }
            if(key==="Q")input.gravityPulsePressed=true;
            if(key==="K")input.dodgePressed=true;
            if(key==="E")input.interactPressed=true;
          }} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
          <span>{wait?<b>{wait.toFixed(1)}s</b>:<svg aria-hidden="true" viewBox="0 0 24 24"><path d={path}/></svg>}{label}</span>
          <kbd>{key}</kbd>
        </button>)}
    </div>
  </>;
}

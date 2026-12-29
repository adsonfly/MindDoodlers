import type { BoxCollider } from "../types";
import type { StorageLike } from "../progressStorage";

export const HEIGHT = 6.4;
export const SAVE_KEY = "minddoodlers_forbidden_gate_1";
export const STAGES = ["lookout", "flower", "cross", "refuge", "bend", "gold", "ladder", "winch", "lift", "complete"] as const;
export type Stage = typeof STAGES[number];
export type Movie = "opening" | "rescue" | "release" | "ride";
export const lengths: Record<Movie,number> = { opening:16, rescue:7.5, release:5.5, ride:15 };
export interface Progress {
  stage: Stage;
  turns: number;
  rails: number;
  clue: boolean;
  falls: number;
  seconds: number;
}
export const fresh = (): Progress => ({stage:"lookout",turns:0,rails:0,clue:false,falls:0,seconds:0});
export function readGate(storage?:StorageLike): Progress | null {
  try {
    const data = JSON.parse((storage ?? localStorage).getItem(SAVE_KEY) ?? "null");
    if (!data || !STAGES.includes(data.stage)) return null;
    const index = STAGES.indexOf(data.stage);
    const numeric = (n: unknown) => typeof n==="number" && Number.isFinite(n) && n>0 ? n : 0;
    return {
      stage:data.stage,
      turns:index>=4 ? 2 : index===3 && data.turns===1 ? 1 : 0,
      rails:index>=8 ? 3 : index===7 && (data.rails===1 || data.rails===2) ? data.rails : 0,
      clue:data.clue===true, falls: Math.floor(numeric(data.falls)), seconds:numeric(data.seconds),
    };
  } catch { return null; }
}
export function writeGate(state: Progress, storage?: StorageLike) {
  try { (storage ?? localStorage).setItem(SAVE_KEY, JSON.stringify(state)); } catch { /* Private webview */ }
}

// Only authored, flat landing zones are persisted. Never save a player mid-flip.
export const landings: Record<Stage,readonly [number,number,-1|1]> = {
  lookout:[0,16,-1], flower:[-1.6,9.4,-1], cross:[0,6,1], refuge:[0,-12,1],
  bend:[.3,-13.5,1], gold:[0,-30.8,1], ladder:[0,-32,-1],
  winch:[-3,-38,-1], lift:[0,-46,-1], complete:[0,-50,-1],
};
export interface Span { id:string; x:number; width:number; back:number; front:number }
export const pads: Span[] = [
  {id:"takeoff",x:0,width:7,back:3,front:8.9},
  {id:"refuge",x:0,width:9,back:-16,front:-10},
  {id:"landing",x:0,width:7,back:-35,front:-29},
];
// Each row drives the visible stitched tile AND its physics. The second
// path has a short jump between the paired brass takeoff marks.
export const roads: Span[][] = [
  [{id:"sun",x:0,width:3.5,back:-10,front:3}],
  [{id:"east",x:1.55,width:4.6,back:-20.8,front:-16},
   {id:"jump",x:2.25,width:3.8,back:-25.7,front:-22},
   {id:"west",x:1.15,width:4.6,back:-29,front:-25.7}],
];
export function box(id:string,x:number,z:number,width:number,depth:number,minY:number,maxY:number,
  kind: BoxCollider["kind"]="ground"): BoxCollider {
  return {id,minX:x-width/2,maxX:x+width/2,minZ:z-depth/2,maxZ:z+depth/2,minY,maxY,kind,active:true};
}
export function overhead(s:Span) {
  return box(s.id,s.x,(s.back+s.front)/2,s.width,s.front-s.back,HEIGHT,HEIGHT+.68,"overhead");
}
export function onTop(p:{x:number;z:number}, s:Span) {
  return p.z<=s.front && p.z>=s.back && Math.abs(p.x-s.x)<=s.width/2;
}
export const targets = {
  mirror:[-3.25,10.8], blue:[0,6], prism:[-2.45,-13], gold:[0,-32.35],
  ladder:[-5.8,-38.8], clue:[7.4,-35.7], west:[-6.6,-45.7], east:[6.6,-45.7], ride:[0,-50],
} as const;
export type Goal = keyof typeof targets;
export function goalFor(s:Progress):Goal {
  switch (s.stage) {
    case "lookout":return "mirror";
    case "flower":return "blue";
    case "cross":case "refuge":return "prism";
    case "bend":case "gold":return "gold";
    case "ladder":return "ladder";
    case "winch":return s.rails===1 ? "east":"west";
    default:return "ride";
  }
}
export function near(pos:{x:number;z:number},target:Goal,r=2.34) {
  const [x,z]=targets[target];
  return Math.hypot(pos.x-x,pos.z-z)<r;
}
export function canUse(s:Progress,p:{x:number;z:number}):Goal | null {
  if (s.stage==="refuge" && !onTop(p,pads[1])) return null;
  if (s.stage==="cross" || s.stage==="bend" || s.stage==="complete") return null;
  if (s.stage==="gold" && !onTop(p,pads[2])) return null;
  if (["ladder","winch","lift"].includes(s.stage) && !s.clue && near(p,"clue")) return "clue";
  if (s.stage==="winch" && !(s.rails&2) && near(p,"east")) return "east";
  const g=goalFor(s);
  return near(p,g,g==="blue" || g==="gold" ? 1.83 : 2.34) ? g : null;
}

export const actions: Record<Goal,string> = {
  mirror:"Turn", blue:"Flip", prism:"Turn", gold:"Flip", ladder:"Lower",
  west:"Turn",east:"Turn",clue:"Inspect",ride:"Ride",
};
export function objective(s: Progress):string {
  switch(s.stage){
    case "lookout":return "Turn the sun mirror";
    case "flower":return "Reach the blue flower";
    case "cross":return "Cross the shadow bridge";
    case "refuge":return "Align the mirror  ·  "+s.turns+"/2";
    case "bend":return "Jump the break in the path";
    case "gold":return "Use the gold flower";
    case "ladder":return "Lower the rescue ladder";
    case "winch":return "Align the lift rails  ·  "+(s.rails?1:0)+"/2";
    case "lift":return "Board the cable lift";
    case "complete":return "The Forbidden Gate";
  }
}

import type { StorageLike } from "../progressStorage";
import { boosts, ceiling, saws, type Room } from "./route";

export interface Feather {
  room:Room;
  x:number;
  y:number;
  s:number;
}

// The array order is also the saved collection order. A missed ring never
// changes a landing or locks the player out of a later encounter.
export const feathers:Feather[]=[
  ...boosts.map(([edge,pad],i):Feather=>({
    room:"bridge",x:i===1?-2.55:2.55,y:4.09,s:(edge+pad)/2,
  })),
  {room:"works",x:-2.35,y:2.32,s:saws[0]},
  {room:"works",x:2.35,y:2.32,s:saws[3]},
  {room:"gravity",x:3.26,y:ceiling-1,s:13.5},
  {room:"gravity",x:-3.26,y:1,s:26.4},
  {room:"rescue",x:-6.6,y:1,s:16.8},
  {room:"core",x:7.1,y:1,s:17.6},
];
export const allFeathers=(1<<feathers.length)-1;
export const recordKey="minddoodlers_windmill_rewards_1";
export const hasFeather=(mask:number,i:number)=>Boolean(mask&(1<<i));
export function collected(mask:number,room?:Room){
  return feathers.reduce((n,f,i)=>n+Number((!room||f.room===room)&&hasFeather(mask,i)),0);
}
export interface MillRecord { mask:number; best:number; flawless:boolean }
export function readRecord(storage?:StorageLike):MillRecord{
  try{
    const p=JSON.parse(storage?.getItem(recordKey)??"null");
    if(p)return {
      mask:Number.isInteger(p.mask)&&p.mask>=0&&p.mask<=allFeathers?p.mask:0,
      best:Number.isFinite(p.best)&&p.best>0?p.best:0,
      flawless:p.flawless===true,
    };
  }catch{/* A damaged reward save must not discard a playable checkpoint. */}
  return {mask:0,best:0,flawless:false};
}

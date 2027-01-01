import { box } from "../level5/gateLogic";

export const rooms = ["bridge","works","gravity","rescue","core","guardian","complete"] as const;
export type Room = typeof rooms[number];
export const titles: Record<Room,string> = {
  bridge:"The collapsing bridge", works:"The gearworks", gravity:"The inversion chamber",
  rescue:"Free Storm Raven", core:"Restore the Wind Core", guardian:"Iron Guardian", complete:"The mill turns again",
};
export const films = { landing:18, inside:5, inversion:5, snare:8, freed:6, awaken:9, dawn:27 };
export type Film = keyof typeof films;
export const movies: Record<Room, Film|null> = {
  bridge:"landing", works:"inside", gravity:"inversion", rescue:"snare", core:"freed", guardian:"awaken", complete:null,
};
export const ceiling = 7;
export const exits = {bridge:99,works:116,gravity:62,rescue:24,core:23,guardian:19,complete:0};
export const boosts = [[22,32],[53,64],[80,92]];
export const impacts = [10,39,68];
export const brakes = [[-3,31],[3,68],[-3,106]];
export const locks = [[-3,11],[3,24],[-3,37],[3,50]];
export const chains = [[-5,10],[5,10],[0,6]];
// The input travels north from the entry hall. Each prism points to the next.
// Direction indices rotate clockwise: north, east, south, west.
export const circuit = [[0,4],[5,4],[5,12],[-5,12],[-5,18],[0,18]];
export const target = [1,0,3,0,1,0];
export const initial = [0,2,0,3,3,1];
export const direction = ["↑","→","↓","←"];
export const connected = (turns:number[]) => {
  const broken = target.findIndex((n,i)=>turns[i]!==n);
  return broken===-1?target.length:broken;
};
export const presses = [10,20,46,56,78,94];
export const pendulums = [5,25,41,61,73,89,111];
export const saws = [15,36,51,83,99];
export const pressPhase = (t:number,i:number) => (t*(.26+.016*i)+.41*i)%1;
export const pressHeight = (u:number) => Math.max(0,Math.min(1,Math.max(.67-u,u-.87)*11));
export const swing = (t:number,i:number) => Math.sin(t*(1.38+.085*i)+i*1.8)*.68;
export const chainPhase = (t:number,i:number) => (t*(.36+.05*i)+i*.3)%1;
export const freeWindow = (t:number,i:number) => Math.abs(chainPhase(t,i)-.5)<.2;
export const beamX = (t:number,i:number) => Math.sin(t*1.46+i*2)*3.65;
export const bladeS = [6,18,31,44,56];

export function layout(room:Room){
  const deck=(x:number,w:number,l:number,h:number,top=false,id="floor") =>
    box(id,x,-(l+h)/2,w,h-l,top?ceiling:-.64,top?ceiling+.64:0,top?"overhead":"ground");
  if(room==="bridge"){
    const parts=[deck(0,9,-5,5)];
    for(const [start,end] of [[5,22],[30,53],[62,80],[90,96]]){
      for(let s=start;s<end;s++){
        const solid=s<start+5||s>=end-4;
        const x=solid?0:1.35*Math.sin((s-start-5)*Math.PI/(end-start-9))*(start===30?-1:1);
        parts.push(deck(x,solid?5.3:3.6,s,s+1,false,solid?"landing":"plank"+s));
      }
    }
    parts.push(deck(0,11,96,104));
    return parts;
  }
  if(room==="gravity")return [deck(0,11,-5,8),deck(0,11,3,21,true),deck(0,11,16,34),
    deck(0,11,29,47,true),deck(0,11,42,67)];
  if(room==="works")return [deck(0,10,-5,exits.works+3)];
  return [deck(0,20,-5,exits[room]+5)];
}

import type { BoxCollider } from "../types";
import { box } from "../level5/gateLogic";

export const stages=["fall","city","watch","maze","thief","hunt","night","eclipse","complete"] as const;
export type Stage=typeof stages[number];
export const titles:Record<Stage,string>={
  fall:"The Endless Fall",city:"The Forgotten City",watch:"The Watching Eye",maze:"The Shadow Labyrinth",
  thief:"The Thief Returns",hunt:"The Hunt",night:"The Darkness",eclipse:"The Eclipse",complete:"The Dark Reflection",
};
export const lengths={awakening:26,arrival:14,search:10,inversion:10,confession:30,pursuit:14,
  blackout:11,fracture:13,reflection:32};
export type Film=keyof typeof lengths;
export const intro:Record<Stage,Film|null>={fall:"awakening",city:"arrival",watch:"search",maze:"inversion",
  thief:"confession",hunt:"pursuit",night:"blackout",eclipse:"fracture",complete:null};
export const height=8;
export type Point=readonly [number,number];
// The four memories also teach the order of the prison locks.
export const memories:Point[]=[[-6,15],[6,42],[-7,73],[5,106]];
export const lore=[
  "The flower gave Doodle a shadow of his own.",
  "The Diamond bound the Warden to this city.",
  "The Gate kept the people of both kingdoms apart.",
  "The mill sends its wind through the prison locks.",
];
export const symbols=["Flower","Diamond","Gate","Mill"];
export const locks:Point[]=[[6,15],[-6,6],[-6,15],[6,6]];
export const bells:Point[]=[[-5,19],[5,43],[-5,67],[5,91],[-5,115]];
export const seals:Point[]=[[5,16],[-5,37],[6,58],[-5,79],[-6,100],[5,121]];
export const stations:Partial<Record<Stage,Point[]>>={city:memories,watch:bells,maze:seals,thief:locks};
export const ends={fall:432,city:123,watch:132,maze:137,thief:24,hunt:324,night:16,eclipse:16,complete:0};
export const gaps=[29,60,93];
export const gates=[22,45,65,88,109];
// A staggered corridor: each wall leaves a passage on the side of the next seal.
export const partitions:Point[]=seals.map(([x,s])=>[-Math.sign(x)*4,s-4]);
export const rails:Point[]=[[7.25,48],[-7.25,90]];
export const radius=2.15;
export const flight=[-4,0,4,0,-4,4, 0,4,-4,0,4,0, -4,4,0,-4,0,4];
export const hurdle=["left","jump","right","shift","left","jump","right","shift","jump",
  "left","shift","right","jump","left","shift","right","left","jump"] as const;
export const rush=(stage:Stage)=>stage==="fall"||stage==="hunt";
export const spacing=(stage:Stage)=>stage==="fall"?24:18;
export const arena=(stage:Stage)=>stage==="night"||stage==="eclipse";
export const ceiling=(stage:Stage)=>stage==="maze"||stage==="eclipse";
export const targets=[-5,5,-5,5,5,-5];
export const gaze=(time:number)=>Math.sin(time*.75)*7.45;
export const birdLane=(s:number)=>Math.sin((s-15)*Math.PI/24)*4.8;
export const covers:Point[]=bells.slice(0,-1).map(([x,s])=>[-x*.45,s+11]);
export const bridges=[31,79,103];
export const water=[27,55,85];
export const rotating=(t:number,k:number)=>6.75*Math.sin(t*1.25+k*2.5);
export function surfaces(stage:Stage){
  const length=ends[stage]+12;
  const floor:BoxCollider[]=[box("plaza",0,6-length/2,22,length,-.75,0)];
  if(ceiling(stage))floor.push(box("inverted",0,6-length/2,22,length,height,height+.75,"overhead"));
  if(stage==="watch")covers.forEach(([x,s],i)=>floor.push(box("shelter"+i,x,-s,4.48,.47,0,3.35,"wall")));
  if(stage==="maze")partitions.forEach(([x,s],i)=>floor.push(box("wall"+i,x,-s,12,.8,0,height,"wall")));
  return floor;
}

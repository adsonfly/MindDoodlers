import type { BoxCollider } from "../types";

export const stages=["mirrors","script","tomb","army","duel","storm","crown","complete"] as const;
export type Stage=typeof stages[number];
export const titles:Record<Stage,string>={
  mirrors:"The Sun Mirrors",script:"The Forgotten Language",tomb:"The Sacred Tomb",
  army:"Rise of the Buried",duel:"The Golden Guardian",storm:"The Sandstorm",
  crown:"The Curse of the Sun",complete:"The Sun Kingdom",
};
export const lengths={awakening:31,inscription:10,confession:15,rising:21,pharaoh:14,tempest:9,fracture:11,reflection:34};
export type Film=keyof typeof lengths;
export const intro:Partial<Record<Stage,Film>>={mirrors:"awakening",script:"inscription",army:"rising",
  duel:"pharaoh",storm:"tempest",crown:"fracture",complete:"reflection"};
export const arena=(s:Stage)=>s==="army"||boss(s);
export const boss=(s:Stage)=>s==="duel"||s==="storm"||s==="crown";
export const centre=-35;
export type Point=readonly [number,number];
export const start:Point=[0,51], gate:Point=[0,-20], tablet:Point=[-28,-9];
export const mirrors:Point[]=[[-14,34],[26,24],[-28,5]];
export const heights=[0,3.6,0];
export const idols:Point[]=[[-35,-2],[-28,-2],[-21,-2]];
export const dials:Point[]=[[22,-6],[27,-6],[32,-6]];
export const glyphs=["Sun","Wing","Eye","Moon"];
export const order=[1,0,2];
export const code=[2,3,1];
export const inscription="A wing carried the sun. The Eye awoke.";
export const tombClue="The Eye watched the moon swallow a wing.";
export const secrets:Point[]=[[-37,42],[40,35],[27,22],[-40,10],[40,-12],[12,8]];
export const relicText=[
  "The wind stopped on the day the king vanished.",
  "Six bells called the people to the palace.",
  "He wore no crown. He wore your face.",
  "The sun was still shining when the city went silent.",
  "A red shadow slipped past the guards.",
  "The king hid the last name inside his heart.",
];
// The rendered city and physical streets use the same footprints.
export const buildings=[
  [-29,32,15,10,9],[-13,17,10,11,7],[13,18,10,12,10],[39,15,9,12,8],
  [16,42,12,9,6],[-31,52,13,9,7],[-42,24,6,8,5],[39,49,10,10,9],
  [-43,-5,6,9,8],[41,0,9,8,6],[-12,-10,8,9,6],[12,-10,8,9,7],
  [32,-25,12,10,7],[-32,-25,12,10,6],
];
export const roof=[26,24,10,9,3.6];
export const steps=Array.from({length:6},(_,k)=>[26,36-k*1.5,4,1.5,(k+1)*.6]);
export const pillars:Point[]=[[-36,-6],[-20,-6],[19,-8],[35,-8]];
export const palms:Point[]=[[-7,42],[7,42],[-6,26],[6,26],[-6,15],[6,15],
  [-19,26],[36,26],[18,32],[-35,12],[32,7],[-14,-1],[14,-1],
  [-7,-15],[7,-15],[-23,43],[29,43],[-39,39],[-43,-15],[43,-15]];
export const stalls:Point[]=[[-13,46],[-22,46],[13,32],[30,13],[-25,13],[21,6]];
export const graves:Point[]=Array.from({length:52},(_,j)=>{
  const theta=j/26*Math.PI*2+.13*(j%3),r=j<26?18.4:21.6;
  return [Math.sin(theta)*r,centre-Math.cos(theta)*r] as const;
}).filter(([x,z])=>Math.abs(x)>5||z<centre);
function box(id:string,[x,z,w,d,h]:number[]):BoxCollider{
  return {id,minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,minY:-1,maxY:h,kind:"ground"};
}
export const ground=box("sand",[0,0,125,130,0]);
export const cityFloor=[ground,...[...buildings,roof,...steps,[-28,-12,20,2,8],[27,-12,20,2,9],
  [0,21,7,7,.88],...palms.map(([x,z])=>[x,z,.54,.54,6]),...pillars.map(([x,z])=>[x,z,1.15,1.15,6]),
  ...stalls.map(([x,z])=>[x,z,5,2.8,2.9])].map((p,i)=>box("city"+i,p))];
export const distance=(x:number,z:number,p:Point)=>Math.hypot(x-p[0],z-p[1]);
export type EnemyKind="wrapped"|"hunter"|"archer"|"guardian"|"priest"|"giant"|"pharaoh";
export const waves:EnemyKind[][]=[
  ["wrapped","wrapped","hunter","wrapped","hunter","wrapped"],
  ["hunter","archer","wrapped","guardian","hunter","archer","guardian","wrapped"],
  ["guardian","priest","hunter","wrapped","archer","giant","guardian","hunter","priest","wrapped"],
  ["giant","archer","guardian","priest","hunter","guardian","giant","hunter","archer","guardian","wrapped","giant"],
];
export const bossHealth={duel:34,storm:40,crown:45};

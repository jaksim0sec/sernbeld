// The host side of action/front.hpp: who takes part, and the rows it returns.
// Everything a fighter is comes from the same record as in a small fight.
import {behaviour} from './behaviours.mjs';
import {physique} from './grades.mjs';
const WIDTH=28,names='x y z fx fz vx vz id time stage age awayX awayZ side lift hp hpMax dodge post flung foe flingX climb flingZ hold strain quiet released'.split(' ');
export const POSTS=['march','face','flee','rest','away','gone'];
const blow='source target stage move damage x y z'.split(' ');
export function createBattle(m,{skills}){
 let count=0;
 const add=(side,x,z,spec,outside=false)=>{
  const frame=physique(spec),mind=behaviour(spec),w=mind.wits,scale=spec.scale??frame.scale;
  const i=m._muster(side,frame.grade.rank,spec.health,spec.basePower,spec.speed,.33*scale,frame.size,frame.brace,w.poise,w.evade,w.courage>0?-.12:.25,x,z,+outside);
  if(i<0)throw Error('The field is full');
  // Each opening step stands for its pattern; what it costs or brings beyond
  // the blow is a matter for the arena.
  for(const p of mind.patterns){
   const f=skills.find(f=>f.id===p.steps[0].fragment);
   if(f&&p.health[0]<=0)m._armed(i,f.key,p.weight,p.near,p.far*scale);
  }
  count=m._battleCount(0);return i;
 };
 const row=(p,i)=>{const o={};for(let k=0;k<WIDTH;k++)o[names[k]]=m.HEAPF64[p/8+i*WIDTH+k];return o;};
 return {add,
  open:({seed,x,z,ax,az,ground})=>{count=0;return !!m._battle(seed>>>0,x,z,ax,az,ground);},
  face:(i,fx,fz)=>m._battleFace(i,fx,fz),
  step:()=>m._battleStep(),
  rows(){const p=m._battleRows();return Array.from({length:count},(_,i)=>row(p,i));},
  stirred:(self,near,range)=>Array.from({length:m._battleStir(self,near,range)},(_,k)=>m._battleStirred(k)),
  away:i=>m._battleAway(i),back:(i,{vx=0,vz=0,strain=0,age=0}={})=>m._battleBack(i,vx,vz,strain,age),
  mirror:(i,s,power=0)=>m._battleMirror(i,s.x,s.y,s.z,s.fx,s.fz,s.hp,s.stage,s.id,power),
  blows(){const out=Array.from({length:m._battleCount(1)},(_,k)=>Object.fromEntries(blow.map((n,f)=>[n,m._battleBlow(k,f)])));m._battleClear();return out;},
  get over(){return m._battleCount(2);},standing:side=>m._battleStanding(side),
  end(){m._battleEnd();count=0;},get count(){return count;},
  save:()=>Array.from({length:m._battleSaveSize()},(_,k)=>m._battleSaveValue(k)),
  load(data){m._battleLoadBegin();for(const v of data)m._battleLoadValue(v);if(!m._battleLoadEnd())throw Error('Invalid battle');count=m._battleCount(0);}};
}

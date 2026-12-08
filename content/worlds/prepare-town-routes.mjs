// Compile the original daily entries through the original NavGrid algorithm.
// All routes are static, conservative, and generated from the same authored
// collision faces packed into the shared scene. Runtime never teleports a
// resident to an unreachable next destination.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const game=readFileSync(new URL('../../src/gameplay/gameplay.part.js',import.meta.url),'utf8');
const begin=game.indexOf('var NavGrid = class'),end=game.indexOf('var NAMED =',begin);
assert(begin>=0&&end>begin);
const mm=v=>Math.round(v*1000);
export function compileTownSchedules({region,targets,faces,origin,end:limit,ground}){
 const groups=new Map();
 for(const [id,,,...p] of faces){
  if(!groups.has(id))groups.set(id,[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]);
  const b=groups.get(id);for(let i=0;i<9;i++){const k=i%3;b[k]=Math.min(b[k],p[i]/1000);b[k+3]=Math.max(b[k+3],p[i]/1000);}
 }
 const bins=new Map(),cell=4;
 for(const b of groups.values())for(let x=Math.floor((b[0]-.6)/cell);x<=Math.floor((b[3]+.6)/cell);x++)for(let z=Math.floor((b[2]-.6)/cell);z<=Math.floor((b[5]+.6)/cell);z++){
  const k=x+':'+z;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(b);
 }
 const occupied=(x,z,y,r)=>x<origin[0]+r||z<origin[1]+r||x>limit[0]-r||z>limit[1]-r||(bins.get(Math.floor(x/cell)+':'+Math.floor(z/cell))??[]).some(b=>b[1]<y+1.72&&b[4]>y+.03&&Math.hypot(Math.max(b[0]-x,0,x-b[3]),Math.max(b[2]-z,0,z-b[5]))<r);
 const nav=new (new Function('groundAt','heightfieldTriangle','waterLevel','occupiedAt',game.slice(begin,end)+';return NavGrid;')(ground,ground,()=>0,occupied))(...origin,...limit,2,true);
 // NavGrid constructor takes x0,z0,x1,z1. It already checks every path
 // segment at half-metre spacing. Use conservative closed-source bounds;
 // thin open mesh obstacles cannot be silently ignored.
 const schedules=[];
 for(const target of targets.filter(t=>t.kind===4)){
  const n=region.residents.find(n=>n.id===target.identity),events=[],choices=new Map();
  for(const [hour,place,action] of n.day){
   const key=place==='home'?n.homePlace:place,raw=region.places[key];
   assert(raw,'Missing source schedule place '+n.id+':'+key);
   if(!choices.has(key)){
    const candidates=[raw,...(region.townV14.approachCandidates[key]??[])],unique=new Map();
    for(const q of candidates){const p=nav.outdoorPoint(...q);if(p)unique.set(mm(p.x)+':'+mm(p.z),p);}
    const points=[...unique.values()];assert(points.length,'No walkable schedule destination '+n.id+':'+key);choices.set(key,points);
   }
   events.push({minute:Math.round(hour*60),mode:action==='hide'?0:action==='work'?2:1,point:choices.get(key)[0],key});
  }
  const connected=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)<.001||!!nav.path(a.x,a.z,b.x,b.z);
  const cycle=()=>events.every((e,i)=>connected(events[(i+events.length-1)%events.length].point,e.point));
  // Preserve the original first valid frontage if its full day connects.
  // If expanded authored obstacles disconnect it, choose another actual
  // source candidate in the same connected outdoor route network.
  if(!cycle()){
   const [rootKey,rootChoices]=choices.entries().next().value;let chosen=null;
   for(const root of rootChoices.slice(0,16)){
    const set=new Map([[rootKey,root]]);
    for(const [key,points] of choices){
     if(key===rootKey)continue;
     const p=points.slice(0,32).find(p=>connected(root,p)&&connected(p,root));
     if(!p)break;set.set(key,p);
    }
    if(set.size===choices.size){for(const e of events)e.point=set.get(e.key);if(cycle()){chosen=set;break;}}
   }
   assert(chosen,'No connected original daily schedule cycle '+n.id);
   console.log('Resolved alternate original source approach',n.id);
  }
  for(let i=0;i<events.length;i++){
   const a=events[(i+events.length-1)%events.length].point,b=events[i].point;
   let route=[a];
   if(Math.hypot(a.x-b.x,a.z-b.z)>.001){
    const path=nav.path(a.x,a.z,b.x,b.z);assert(path,'Unreachable authored daily route '+n.id+' '+events[i].key);
    route.push(...path.map(q=>nav.outdoorPoint(...q)));
   }
   const pts=[];for(const p of route){assert(p);const q=[mm(p.x),mm(p.y),mm(p.z)];if(!pts.length||q[0]!==pts.at(-1)[0]||q[2]!==pts.at(-1)[2])pts.push(q);}
   events[i].route=pts;
  }
  for(const e of events)delete e.point;
  schedules.push({id:target.id,identity:n.id,events});
 }
 console.log('PASS source resident daily routes',JSON.stringify(schedules.map(s=>({id:s.identity,events:s.events.length,points:s.events.reduce((n,e)=>n+e.route.length,0)}))));
 return schedules;
}

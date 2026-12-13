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
// Source colliders are boxes, cylinders and extruded profiles. Their
// projected convex footprint is conservative but does not fill the empty
// corner of a rotated box's axis-aligned bounds.
function hull(points){
 const p=[...new Map(points.map(q=>[q.join(':'),q])).values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 if(p.length<3)return p;
 const chain=a=>{const h=[];for(const q of a){while(h.length>=2&&cross(h.at(-2),h.at(-1),q)<=0)h.pop();h.push(q);}return h;};
 return chain(p).slice(0,-1).concat(chain(p.slice().reverse()).slice(0,-1));
}
function diskHits(poly,x,z,r){
 let inside=poly.length>2,min=Infinity;
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz;
  const u=l?Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/l)):0;
  min=Math.min(min,Math.hypot(x-a[0]-dx*u,z-a[1]-dz*u));
  if(dx*(z-a[1])-dz*(x-a[0])<0)inside=false;
 }return inside||min<r;
}
export function compileTownSchedules({region,targets,faces,origin,end:limit,ground}){
 const groups=new Map();
 for(const [id,,,...p] of faces){
  if(!groups.has(id))groups.set(id,{b:[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity],points:[]});
  const g=groups.get(id),b=g.b;for(let i=0;i<9;i++){const k=i%3;b[k]=Math.min(b[k],p[i]/1000);b[k+3]=Math.max(b[k+3],p[i]/1000);}
  for(let i=0;i<9;i+=3)g.points.push([p[i]/1000,p[i+2]/1000]);
 }
 const bins=new Map(),cell=4;
 for(const g of groups.values()){g.poly=hull(g.points);delete g.points;const b=g.b;for(let x=Math.floor((b[0]-.6)/cell);x<=Math.floor((b[3]+.6)/cell);x++)for(let z=Math.floor((b[2]-.6)/cell);z<=Math.floor((b[5]+.6)/cell);z++){
  const k=x+':'+z;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(g);
 }}
 const occupied=(x,z,y,r)=>x<origin[0]+r||z<origin[1]+r||x>limit[0]-r||z>limit[1]-r||(bins.get(Math.floor(x/cell)+':'+Math.floor(z/cell))??[]).some(({b,poly})=>b[1]<y+1.72&&b[4]>y+.03&&Math.hypot(Math.max(b[0]-x,0,x-b[3]),Math.max(b[2]-z,0,z-b[5]))<r&&diskHits(poly,x,z,r));
 const nav=new (new Function('groundAt','heightfieldTriangle','waterLevel','occupiedAt',game.slice(begin,end)+';return NavGrid;')(ground,ground,()=>0,occupied))(...origin,...limit,2,true);
 // NavGrid constructor takes x0,z0,x1,z1. It already checks every path
 // segment at half-metre spacing. Use conservative closed-source bounds;
 // thin open mesh obstacles cannot be silently ignored.
 const schedules=[];
 const paths=new Map();
 const pathBetween=(a,b)=>{const k=[mm(a.x),mm(a.z),mm(b.x),mm(b.z)].join(':');if(!paths.has(k))paths.set(k,nav.path(a.x,a.z,b.x,b.z));return paths.get(k);};
 const connected=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)<.001||!!pathBetween(a,b);
 const resolvedWork=new Map();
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

  const cycle=()=>events.every((e,i)=>connected(events[(i+events.length-1)%events.length].point,e.point));
  // Preserve the original first valid frontage if its full day connects.
  // If expanded authored obstacles disconnect it, choose another actual
  // source candidate in the same connected outdoor route network.
  if(!cycle()){
   const [rootKey,rootChoices]=choices.entries().next().value;let chosen=null;
   for(const root of rootChoices.slice(0,48)){
    const set=new Map([[rootKey,root]]);
    for(const [key,points] of choices){
     if(key===rootKey)continue;
     const p=points.slice(0,96).find(p=>connected(root,p)&&connected(p,root));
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
    const path=pathBetween(a,b);assert(path,'Unreachable authored daily route '+n.id+' '+events[i].key);
    route.push(...path.map(q=>nav.outdoorPoint(...q)));
   }
   assert(route.every(Boolean));for(let k=1;k<route.length;k++)assert(nav.outdoorSegment(route[k-1],route[k]),'Invalid original route segment '+n.id);
   const pts=[];for(const p of route){assert(p);const q=[mm(p.x),mm(p.y),mm(p.z)];if(!pts.length||q[0]!==pts.at(-1)[0]||q[2]!==pts.at(-1)[2])pts.push(q);}
   events[i].route=pts;
  }
  // The legacy clock compresses one game minute into one real second.
  // A long patrol can exceed the nominal window between activities.
  // Preserve the original intended minute as metadata, and advance only
  // the departure needed to fit the actual route at 2.25 m/s. Work
  // backwards so a previous leg is never silently truncated.
  for(const e of events){
   e.sourceMinute=e.minute;
   e.distanceMm=e.route.slice(1).reduce((sum,p,k)=>sum+Math.round(Math.hypot(p[0]-e.route[k][0],p[2]-e.route[k][2])),0);
  }
  for(let i=events.length-1;i>=0;i--){
   const e=events[i],next=events[i+1]?.minute??1440;
   const duration=Math.max(1,Math.ceil(e.distanceMm/2250));
   e.minute=Math.min(e.sourceMinute,next-duration);
   assert(e.minute>=0&&(i!==0||e.minute===0),'Original day cannot fit continuous travel '+n.id+' '+e.key);
   if(e.minute!==e.sourceMinute)console.log('Adjusted source departure for continuous walking',JSON.stringify({id:n.id,key:e.key,nominal:e.sourceMinute,departure:e.minute,distanceMm:e.distanceMm,next}));
  }
  for(let i=0;i<events.length;i++){
   const e=events[i],next=events[i+1]?.minute??1440;
   assert(e.distanceMm<=(next-e.minute)*2250&&next>e.minute,'Route exceeds exact travel budget '+n.id);
  }
  const work=events.find(e=>e.key===target.approachKey)?.point;assert(work);
  resolvedWork.set(target.building,work);target.position=[mm(work.x),mm(work.y),mm(work.z)];
  for(const e of events)delete e.point;
  schedules.push({id:target.id,identity:n.id,events});
 }
 // Validate the static facility approach independently of the moving NPC.
 for(const t of targets.filter(t=>t.kind===2)){
  const key=t.approachKey,raw=region.places[key],work=resolvedWork.get(t.building);
  const candidates=[[t.position[0]/1000,t.position[2]/1000],raw,...(region.townV14.approachCandidates[key]??[])];
  const valid=candidates.map(q=>nav.outdoorPoint(...q)).filter(Boolean).filter(p=>!work||connected(p,work));
  const p=valid.find(p=>!work||Math.hypot(p.x-work.x,p.z-work.z)>=1.25)??valid[0];assert(p,'No reachable facility approach '+t.identity);
  t.position=[mm(p.x),mm(p.y),mm(p.z)];
 }
 console.log('PASS source resident daily routes',JSON.stringify(schedules.map(s=>({id:s.identity,events:s.events.length,points:s.events.reduce((n,e)=>n+e.route.length,0)}))));
 // Original alchemist supply trip from its own work anchor to a distinct
 // authored market pickup slot. Reuse the original nav/collision oracle.
 const worker=schedules.find(s=>s.identity==='starter-alchemy-01'),vendor=schedules.find(s=>s.identity==='starter-vendor-01');
 const a=worker.events.find(e=>e.mode===2).route.at(-1),b=vendor.events.find(e=>e.mode===2).route.at(-1);
 const start={x:a[0]/1000,y:a[1]/1000,z:a[2]/1000};
 const candidates=['craft_market_1','craft_market','craft_market_2','craft_market_3'].flatMap(key=>region.townV14.approachCandidates[key]??[]).map(p=>nav.outdoorPoint(...p)).filter(Boolean);
 let craftRoute=null;
 for(const q of candidates){
  const dist=Math.hypot(q.x-b[0]/1000,q.z-b[2]/1000);if(dist<1.2||dist>3.9)continue;
  const p=pathBetween(start,q);if(!p)continue;
  const route=[start,...p.map(v=>nav.outdoorPoint(...v))];if(!route.every(Boolean)||route.some((v,i)=>i&&(!nav.outdoorSegment(route[i-1],v)||!nav.outdoorSegment(v,route[i-1]))))continue;
  const points=[];for(const v of route){const t=[mm(v.x),mm(v.y),mm(v.z)];if(!points.length||t[0]!==points.at(-1)[0]||t[2]!==points.at(-1)[2])points.push(t);}
  const length=points.slice(1).reduce((n,p,i)=>n+Math.round(Math.hypot(p[0]-points[i][0],p[2]-points[i][2])),0);
  if(points.length>1&&Math.hypot(points.at(-1)[0]-b[0],points.at(-1)[2]-b[2])<=4000&&length*2<2250*540){craftRoute=points;break;}
 }
 assert(craftRoute,'No valid original alchemist market supply route');
 schedules.craftRoute=craftRoute;
 // Compile every additional trip through the existing outdoor path oracle.
 // All endpoints come from the authored source approach candidates.
 const workPoint=id=>{
  const s=schedules.find(s=>s.identity===id);assert(s,id);
  return s.events.find(e=>e.mode===2).route.at(-1);
 };
 const compileTrip=(actor,keys,destination,min,max,peerSegment=false)=>{
  const a=workPoint(actor),start={x:a[0]/1000,y:a[1]/1000,z:a[2]/1000};
  for(const key of keys){
   const points=region.townV14.approachCandidates[key]??[];
   for(const q of points.map(p=>nav.outdoorPoint(...p)).filter(Boolean)){
    const dist=Math.hypot(q.x-destination[0]/1000,q.z-destination[2]/1000);
    if(dist<min||dist>max)continue;
    if(peerSegment){
     const peer={x:destination[0]/1000,y:destination[1]/1000,z:destination[2]/1000};
     if(!nav.outdoorSegment(q,peer)||!nav.outdoorSegment(peer,q))continue;
    }
    const path=pathBetween(start,q);if(!path)continue;
    const route=[start,...path.map(v=>nav.outdoorPoint(...v))];
    if(!route.every(Boolean)||route.some((v,i)=>i&&(!nav.outdoorSegment(route[i-1],v)||!nav.outdoorSegment(v,route[i-1]))))continue;
    const pts=[];for(const v of route){const t=[mm(v.x),mm(v.y),mm(v.z)];if(!pts.length||t[0]!==pts.at(-1)[0]||t[2]!==pts.at(-1)[2])pts.push(t);}
    const len=pts.slice(1).reduce((n,p,i)=>n+Math.round(Math.hypot(p[0]-pts[i][0],p[2]-pts[i][2])),0);
    if(pts.length>1&&len<=810000&&Math.hypot(pts.at(-1)[0]-destination[0],pts.at(-1)[2]-destination[2])<=max*1000)return pts;
   }
  }
  throw Error('No authored economy route: '+actor+' → '+keys.join(','));
 };
 const market=['craft_market','craft_market_1','craft_market_2','craft_market_3'];
 const farmer='starter-farmer-01',cook='starter-cook-01',merchant='starter-vendor-01';
 const trip={};
 for(const id of ['starter-worker-workshop-07','starter-worker-stall-04'])trip[id]=compileTrip(id,market,workPoint(merchant),1.2,3.9);
 for(const n of region.gatherables.filter(n=>n.type==='wave_cap_mushroom')){
  trip[n.id]=compileTrip(farmer,['gather_'+n.id],[mm(n.x),mm(ground(n.x,n.z)),mm(n.z)],.4,2.5);
 }
 const herbalist='starter-herbalist-01',carrier='starter-worker-farm-05';
 for(const n of region.gatherables.filter(n=>n.type==='roadside_mugwort')){
  trip[n.id]=compileTrip(herbalist,['gather_'+n.id],[mm(n.x),mm(ground(n.x,n.z)),mm(n.z)],.4,2.5);
 }
 // Keep the original pickup/drop approaches and validate every segment.
 trip.herbPickup=compileTrip(carrier,['supply_pickup'],workPoint(herbalist),1,3.9);
 trip.herbDrop=compileTrip(carrier,['supply_market'],workPoint(merchant),1,3.9);
 trip.farmDelivery=compileTrip(farmer,['farm_kitchen'],workPoint(cook),1,3.9);
 trip.cookPurchase=compileTrip(cook,['kitchen_farm'],workPoint(farmer),1,3.9);
 trip.cookWork=[workPoint(cook)];
 // Joint carpentry uses the original named helper anchor, with a real
 // connected approach and an unobstructed last handoff segment.
 const assistant='starter-worker-workshop-03',carpenter='starter-carpenter-01';
 const hours=id=>{
  const day=region.residents.find(n=>n.id===id).day;
  const index=day.findIndex(e=>e[2]==='work');
  assert(index>=0&&day[index+1]);return [Math.round(day[index][0]*60),Math.round(day[index+1][0]*60)];
 };
 schedules.sourceJoint={assistant:targets.find(t=>t.identity===assistant).id,carpenter:targets.find(t=>t.identity===carpenter).id,
  assistantHours:hours(assistant),carpenterHours:hours(carpenter),route:compileTrip(assistant,['assist_carpenter'],workPoint(carpenter),1.2,3.9,true)};
 schedules.economyRoutes=trip;
 console.log('PASS additional source economy routes',Object.fromEntries(Object.entries(trip).map(([k,v])=>[k,v.length])));
 return schedules;
}

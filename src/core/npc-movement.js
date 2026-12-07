// Logical movement depends only on a verified route and the existing game clock.
const point=p=>p&&typeof p==='object'&&[p.x,p.y,p.z].every(Number.isFinite);
const tick=v=>Number.isSafeInteger(v)&&v>=0;
const copy=v=>JSON.parse(JSON.stringify(v));
const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
const fail=reason=>({ok:false,reason});
// World metres per real second; CLOCK_RATE=60 makes one logical minute one real second.
export const RESIDENT_WALK_SPEED=2.25;
export function residentWalkSpeed(scale){return RESIDENT_WALK_SPEED*(scale&&scale<.8?1.25:1);}
export function gameClockTick({day,hour}={}){
 if(!Number.isSafeInteger(day)||day<1||!Number.isFinite(hour)||hour<0||hour>=24)return null;
 const t=(day-1)*1440+Math.floor(hour*60);
 return tick(t)?t:null;
}
export function buildLogicalRoute({regionId,from,to,metersPerTick,findPath,validateSegment}={}){
 if(typeof regionId!=='string'||!regionId||!point(from)||!point(to)||!Number.isFinite(metersPerTick)||metersPerTick<=0||typeof findPath!=='function'||typeof validateSegment!=='function')return fail('invalid');
 let path;try{path=findPath(copy(from),copy(to),regionId)}catch{return fail('unreachable')}
 if(!Array.isArray(path)||path.length>4096||!path.every(point))return fail('unreachable');
 if(distance(from,to)>1e-6&&(!path.length||distance(path[path.length-1],to)>1e-6))return fail('unreachable');
 const points=[copy(from)];
 for(const p of path)if(distance(points[points.length-1],p)>1e-6)points.push(copy(p));
 if(distance(points[points.length-1],to)>1e-6)return fail('unreachable');
 let length=0;
 try{for(let i=1;i<points.length;i++){if(validateSegment(copy(points[i-1]),copy(points[i]),regionId)!==true)return fail('unreachable');length+=distance(points[i-1],points[i])}}catch{return fail('unreachable')}
 const duration=Math.max(1,Math.ceil(length/metersPerTick));
 if(!tick(duration)||!Number.isFinite(length))return fail('invalid');
 return {ok:true,route:{regionId,points,metersPerTick,length,duration}};
}
export function validLogicalRoute(route){
 if(!route||typeof route.regionId!=='string'||!route.regionId||!Array.isArray(route.points)||!route.points.length||route.points.length>4097||!route.points.every(point)||!Number.isFinite(route.metersPerTick)||route.metersPerTick<=0)return false;
 const length=route.points.slice(1).reduce((n,p,i)=>n+distance(route.points[i],p),0);
 return Number.isFinite(length)&&Math.abs(length-route.length)<1e-6&&tick(route.duration)&&route.duration===Math.max(1,Math.ceil(length/route.metersPerTick));
}
export function positionOnRoute(route,elapsed){
 if(!tick(elapsed))return null;
 return sampleLogicalRoute(route,elapsed);
}
// Compile a private immutable snapshot once per presentation route. Public input
// validation remains strict; mutable caller objects never become trusted caches.
export function compileLogicalRoute(route){
 if(!validLogicalRoute(route))return null;
 const points=route.points.map(p=>({x:p.x,y:p.y,z:p.z})),speed=route.metersPerTick;
 const cumulative=[0],bounds={minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity};
 for(let i=0;i<points.length;i++){
  const p=points[i];bounds.minX=Math.min(bounds.minX,p.x);bounds.maxX=Math.max(bounds.maxX,p.x);
  bounds.minZ=Math.min(bounds.minZ,p.z);bounds.maxZ=Math.max(bounds.maxZ,p.z);
  if(i)cumulative.push(cumulative[i-1]+distance(points[i-1],p));
 }
 const length=cumulative[cumulative.length-1];
 function sample(elapsed){
  if(!Number.isFinite(elapsed)||elapsed<0)return null;
  const s=Math.min(length,elapsed*speed);
  if(s>=length)return {...points[points.length-1]};
  let lo=1,hi=cumulative.length-1;
  while(lo<hi){const mid=(lo+hi)>>>1;if(cumulative[mid]<=s)lo=mid+1;else hi=mid;}
  const a=points[lo-1],b=points[lo],t=(s-cumulative[lo-1])/(cumulative[lo]-cumulative[lo-1]);
  return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t};
 }
 return {sample,bounds:Object.freeze(bounds)};
}
export function sampleLogicalRoute(route,elapsed){return compileLogicalRoute(route)?.sample(elapsed)??null}

// A conservative route envelope avoids predicting an actor's next decision.
// A new scheduler snapshot or observer displacement invalidates the active set.
export function createResidentSimulationSet(actors,{managed,boundsFor,protectedActor=()=>false,padding=24,observerMargin=12}){
 let previous=null,active=actors.slice(),rebuilds=0;
 const shift=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
 const intersects=(b,p,r)=>Math.hypot(Math.max(0,b.minX-p.x,p.x-b.maxX),Math.max(0,b.minZ-p.z,p.z-b.maxZ))<=r;
 function refresh({player,camera,range,revision,teleportId}){
  if(previous&&previous.revision===revision&&previous.teleportId===teleportId&&previous.range===range&&shift(player,previous.player)<observerMargin&&shift(camera,previous.camera)<observerMargin)return {active,entered:[],exited:[]};
  const old=new Set(active),next=[],entered=[],exited=[];
  for(const actor of actors){
   const b=managed(actor)&&!protectedActor(actor)?boundsFor(actor):null;
   const awake=!b||![b.minX,b.maxX,b.minZ,b.maxZ].every(Number.isFinite)||intersects(b,player,range+padding)||intersects(b,camera,range+padding);
   if(awake){next.push(actor);if(!old.has(actor)||!previous)entered.push(actor);}
   else if(old.has(actor)||!previous)exited.push(actor);
  }
  previous={player:{x:player.x,z:player.z},camera:{x:camera.x,z:camera.z},range,revision,teleportId};
  active=next;rebuilds++;return {active,entered,exited};
 }
 return {refresh,invalidate(){previous=null;},stats:()=>({total:actors.length,active:active.length,sleeping:actors.length-active.length,rebuilds})};
}
export function samePosition(a,b){return point(a)&&point(b)&&distance(a,b)<1e-6}
// NavGrid returns [x,z] waypoints; require caller-provided terrain and collision validation.
export function createNavGridRouteAdapter({nav,ground,validateSegment,cacheLimit=512}){
 // Cache the measured horizontal path, not collision authority. Re-evaluate
 // terrain and every segment on reuse, and retry navigation if it is stale.
 const paths=new Map();
 function build(regionId,from,to,metersPerTick,path){
  return buildLogicalRoute({regionId,from,to,metersPerTick,validateSegment,findPath(a,b){
   if(!Array.isArray(path))return null;
   let y=a.y;
   return path.map(([x,z],i)=>{y=i===path.length-1?b.y:ground(x,z,y);return {x,y,z}});
  }});
 }
 return ({regionId,from,to,metersPerTick})=>{
  if(!point(from)||!point(to)||!Number.isFinite(metersPerTick)||metersPerTick<=0)return fail('invalid');
  const key=JSON.stringify([regionId,from.x,from.z,to.x,to.z]);
  if(paths.has(key)){
   const cached=paths.get(key),result=build(regionId,from,to,metersPerTick,cached);
   paths.delete(key);
   if(result.ok){paths.set(key,cached);return result;}
  }
  let path;try{path=nav.path(from.x,from.z,to.x,to.z)}catch{return fail('unreachable')}
  const result=build(regionId,from,to,metersPerTick,path);
  if(result.ok&&cacheLimit>0){paths.set(key,path.map(p=>p.slice()));while(paths.size>cacheLimit)paths.delete(paths.keys().next().value);}
  return result;
 };
}

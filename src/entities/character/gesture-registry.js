import {createReferenceSampler,findReferenceMotions} from './claude-motion-reference.js';

const ROOT=new URL('../../../assets/motions/claude-v1/',import.meta.url);
const FILES=['combat.json','stances.json','social.json','carry.json','life.json','reactions.json','overlays.json','eastern.json'];
const CATEGORIES=new Set(['combat','stance','social','carry','life','reaction','emotion','food']);
const CHANNELS=['hip','yaw','pel','wst','chest','neck','head','lf','rf','kp','lh','rh','lp','rp','g','hs','l2','fs'];
const clamp=x=>Math.min(1,Math.max(0,x));
const lerp=(a,b,w)=>a+(b-a)*w;
const mix=(a,b,w)=>a.map((v,i)=>lerp(v,b[i],w));
let pending,residentPending,residentCargoPending;
const groupReads=new WeakMap();
function readGestureGroup(fetchImpl,name){
 let cache=groupReads.get(fetchImpl);if(!cache){cache=new Map();groupReads.set(fetchImpl,cache);}
 if(!cache.has(name))cache.set(name,Promise.resolve().then(async()=>{const r=await fetchImpl(new URL(name,ROOT));if(!r.ok)throw Error('Gesture data HTTP '+r.status+': '+name);return r.json();}).catch(e=>{cache.delete(name);throw e;}));
 return cache.get(name);
}
function freeze(value){
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){for(const v of Object.values(value))freeze(v);Object.freeze(value);}
 return value;
}
// Additive source overlays retain independent hand weights and nullable targets.
// They never mutate the underlying full-body sample.
export function sampleGestureOverlay(base,record,time){
 if(record.format!=='additive-targets-v1')throw Error('Not an overlay');
 if(!Number.isFinite(time))throw Error('Invalid overlay time');
 const t=record.loop?((time%record.duration)+record.duration)%record.duration:Math.max(0,Math.min(record.duration,time));
 const keys=record.keys;let i=0;while(i<keys.length-2&&keys[i+1].t<=t)i++;
 const a=keys[i],b=keys[i+1],u=clamp((t-a.t)/(b.t-a.t)),w=u*u*(3-2*u),out={...base};
 for(const k of ['chest','neck','head','hip'])out[k]=base[k].map((v,j)=>v+lerp(a[k][j],b[k][j],w));
 for(const [h,p,weight,gi] of [['lh','lp','lw',0],['rh','rp','rw',1]]){
  const va=a[h]||b[h],vb=b[h]||a[h],hw=lerp(a[weight],b[weight],w);
  if(!va||!vb||hw<=.001)continue;
  out[h]=mix(base[h],mix(va,vb,w),hw);
  const pole=a[p]||b[p];if(pole)out[p]=mix(base[p],pole,hw);
  if(a.g?.[gi]!=null){if(out.g===base.g)out.g=base.g.slice();out.g[gi]=lerp(base.g[gi],a.g[gi],hw);}
 }
 return out;
}
// Composite gestures are recipes over existing immutable clip IDs, never new
// skill permissions, player displacement or NPC scheduling.
const SEQUENCES=freeze([
 {id:'sequence.carry',title:'상자 들기 → 운반 → 내려놓기',steps:[['claude.carry.pick'],['claude.carry.walkBox',3],['claude.carry.put']]},
 {id:'sequence.read',title:'앉기 → 독서 → 일어서기',steps:[['claude.life.sit'],['claude.life.read',1],['claude.life.stand']]},
 {id:'sequence.rest',title:'앉기 → 졸기 → 일어서기',steps:[['claude.life.sit'],['claude.life.doze',1],['claude.life.stand']]},
 {id:'sequence.hammer',title:'작업 준비 → 망치 작업 → 종료',steps:[['claude.life.toHammer'],['claude.life.hammer',2],['claude.life.fromHammer']]},
 {id:'sequence.mine',title:'채광 준비 → 채광 → 종료',steps:[['claude.life.toMine'],['claude.life.mine',1],['claude.life.fromMine']]},
 {id:'sequence.social',title:'대기 → 대화 → 반응 → 대기',steps:[['claude.social.idle',1],['claude.social.talk1'],['claude.social.chuckle'],['claude.social.talk2'],['claude.social.idle',1]]}
]);
export function gestureSequences(library){
 return SEQUENCES.filter(s=>s.steps.every(([id])=>!!library.get(id))).map(s=>({
  id:s.id,title:s.title,steps:s.steps.map(([id,cycles=1])=>{
   const r=library.get(id);return {id,duration:r.duration*cycles};
  })
 }));
}
export function createGestureRegistry(records){
 const map=new Map();
 for(const r of records){
  if(typeof r.id!=='string'||map.has(r.id)||!CATEGORIES.has(r.category)||!Array.isArray(r.fieldTags)||!Array.isArray(r.weaponTypes)||!Number.isFinite(r.duration)||r.duration<=0||!Array.isArray(r.keys)||r.keys.length<2)throw Error('Invalid gesture: '+r.id);
  if(r.format!=='full-body-targets-v1'&&r.format!=='additive-targets-v1')throw Error('Unknown gesture format: '+r.id);
  if(r.keys.some((k,i)=>!Number.isFinite(k.t)||k.t<0||k.t>r.duration+1e-6||(i>0&&k.t<=r.keys[i-1].t)))throw Error('Invalid gesture key times: '+r.id);
  if(r.format==='full-body-targets-v1'&&CHANNELS.some(k=>!r.keys.some(key=>Array.isArray(key[k]))))throw Error('Missing gesture target: '+r.id);
  map.set(r.id,freeze(r));
 }
 const list=Object.freeze([...map.values()]);
 return Object.freeze({
  get:id=>map.get(id)??null,
  list:filters=>findReferenceMotions(list,filters),
  sample(id,options={}){
   const r=map.get(id);if(!r)throw Error('Unknown gesture: '+id);
   if(r.format==='full-body-targets-v1')return createReferenceSampler(r,options);
   const base=map.get(options.baseId??'claude.life.idle');
   if(base?.format!=='full-body-targets-v1')throw Error('Overlay needs a full-body base');
   const sample=createReferenceSampler(base,options);
   return t=>sampleGestureOverlay(sample(t),r,t);
  }
 });
}
export function loadGestureRegistry(fetchImpl=fetch){
 return pending??=(async()=>{
  const read=name=>readGestureGroup(fetchImpl,name);
  const manifest=await read('manifest.json');
  if(manifest.version!==1||JSON.stringify(manifest.groups)!==JSON.stringify(FILES))throw Error('Unsupported gesture manifest');
  const groups=await Promise.all(FILES.map(read)),records=groups.flat();
  if(records.length!==Object.values(manifest.counts).reduce((a,b)=>a+b,0))throw Error('Incomplete gesture library');
  return createGestureRegistry(records);
 })().catch(e=>{pending=null;throw e;});
}

export function loadResidentGestureRegistry(fetchImpl=fetch){
 return residentPending??=(async()=>{
  const [manifest,life,social]=await Promise.all(['manifest.json','life.json','social.json'].map(name=>readGestureGroup(fetchImpl,name)));
  if(manifest.version!==1||life.length!==manifest.counts.life||social.length!==manifest.counts.social)throw Error('Incomplete resident gesture library');
  return createGestureRegistry([...life,...social]);
 })().catch(e=>{residentPending=null;throw e;});
}

// Cargo is loaded on demand only by actual carriers.
export function loadResidentCargoRegistry(fetchImpl=fetch){
 return residentCargoPending??=(async()=>{
  const [manifest,carry]=await Promise.all(['manifest.json','carry.json'].map(name=>readGestureGroup(fetchImpl,name)));
  if(manifest.version!==1||carry.length!==manifest.counts.carry)throw Error('Incomplete resident cargo library');
  return createGestureRegistry(carry);
 })().catch(e=>{residentCargoPending=null;throw e;});
}

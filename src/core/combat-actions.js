import {skillFragments, fragmentMotionMatches, fragmentStaminaCost} from './skill-fragments.js';
// Provisional lab action fixtures. Visual reference mana is not gameplay mana.
import {MANA_NATURES as NATURE_IDS,defaultManaNature} from './mana-natures.js';
export const MANA_NATURES=NATURE_IDS;
export function impactNature(mana,nature){return mana>0?(MANA_NATURES.includes(nature)?nature:'focus'):null;}
export function labActionPolicy(record){
 const fragment=skillFragments.getByMotion(record?.id);
 return fragment?.handlerId==='authored-combat' && fragmentMotionMatches(fragment,record)
   ? {basePower:fragment.basePower,mana:0} : null;
}
// Contact policies describe the move, independently of the mana palette.
const wideMelee={'greatsword.gsweep':.15,'greatsword.gspin':-1};
const splash=new Set(['greatsword.gslam','wand.thunder','wand.nova','wand.bloomcast','bow.rain']);
const targetedGround=new Set(['wand.thunder','wand.bloomcast','bow.rain']);
// Shared receipt-backed contact adapter: fragments supply data, resolver owns damage.
export function createAuthoredContactHandler({resolver,sourceId,authority,abilityId,onBegin=()=>{},onAim}){
 let casts=new WeakMap();
 const handle=({kind,record,origin,forward,castToken,from,to,radius,receipt,actionId})=>{
  if(!castToken||typeof castToken!=='object')return null;
  const active=casts.get(castToken);
  const fragment=skillFragments.get(kind==='begin'?actionId:active?.fragmentId);
  if(!fragmentMotionMatches(fragment,record)||fragment.handlerId!=='authored-combat')return null;
  if(kind==='begin'){
   if(!receipt||active)return null;
   const current=authority(fragment,kind);
   if(!current||current.key==null)return null;
   const multiple=splash.has(fragment.id)||Object.hasOwn(wideMelee,fragment.id)||fragment.id==='bow.pierce';
   const cast=resolver.begin({sourceId,basePower:current.basePower,skillId:fragment.id,receipt,multiple,abilityId});
   if(!cast)return null;
   const stage={cast,fragmentId:fragment.id,reach:current.reach};
   casts.set(castToken,stage);
   onBegin(cast);
   if(!origin||!forward)return true;
   const ranged=fragment.contactKinds.includes('segment')||targetedGround.has(fragment.id);
   const range=fragment.id==='wand.thunder'?4.2:fragment.id==='wand.bloomcast'?4.8:fragment.id==='bow.rain'?6:ranged?8:current.reach+.35;
   const assisted=resolver.aim(sourceId,origin,forward,{range,angle:ranged?15:20});
   stage.aimPoint=assisted?.point;
   const aim={point:assisted?.point,feet:assisted?.feet,forward,place:point=>{
    const lifted={...point,y:point.y+.8};
    const clipped=resolver.placement({...origin,y:point.y+.8},lifted);
    return {...clipped,y:point.y};
   }};
   if(onAim){
    const {id}=fragment,m=cast.mana>0?Math.min(3,.5+cast.mana/25):0;
    const direction=assisted?{x:assisted.point.x-origin.x,z:assisted.point.z-origin.z}:forward;
    const areas={
     'wand.nova':[.1,1.6+1.4*m],
     'wand.thunder':[2.6+.3*m,1.2+m],
     'wand.bloomcast':[3+.4*m,2.3*(.8+.3*m)],
     'bow.rain':[3.6+.4*m,1+.4*m],
     'greatsword.gslam':[current.reach,1.4+.9*m]
    };
    const area=areas[id];
    if(area&&(m>0||id==='bow.rain')){
     const feet={x:origin.x,y:origin.y-.9,z:origin.z};
     const target=targetedGround.has(id)&&assisted?.feet;
     const end=aim.place(target||{x:feet.x+forward.x*area[0],y:feet.y,z:feet.z+forward.z*area[0]});
     onAim({shape:'area',end,radius:area[1],direction});
    }else if(fragment.contactKinds.includes('segment')){
     const end=resolver.placement(origin,assisted?.point??{x:origin.x+forward.x*range,y:origin.y+forward.y*range,z:origin.z+forward.z*range});
     onAim({shape:'line',origin,end});
    }else onAim({shape:'arc',direction,radius:current.reach,angle:Math.acos(wideMelee[id]??.4)});
   }
   return aim;
  }
  if(!active)return null;
  if(kind==='release')return resolver.release(active.cast);
  if(!fragment.contactKinds.includes(kind))return null;
  if(kind==='segment')return resolver.segment(active.cast,from,to,radius,{pierce:fragment.id==='bow.pierce'});
  if(kind==='area')return resolver.area(active.cast,origin,radius);
  if(kind==='melee'&&origin&&forward){
   if(fragment.id==='greatsword.gslam'&&active.cast.mana>0)return false;
   if(active.aimPoint)forward={x:active.aimPoint.x-origin.x,z:active.aimPoint.z-origin.z};
   const minDot=wideMelee[fragment.id]??.4;
   return resolver.area(active.cast,{x:origin.x,y:origin.y+.85,z:origin.z},active.reach,{forward,minDot}).length>0;
  }
  return null;
 };
 handle.reset=()=>{casts=new WeakMap();};
 return handle;
}
export function executeThrustStage({resolver,sourceId,receipt,basePower,origin,forward,reach}){
 if(!receipt||!Number.isFinite(reach)||reach<=0||!origin||!forward||![origin.x,origin.y,origin.z,forward.x,forward.y,forward.z].every(Number.isFinite))return null;
 const n=Math.hypot(forward.x,forward.y,forward.z);if(n<1e-9)return null;
 const cast=resolver.begin({sourceId,basePower,receipt,skillId:'custom.thrust'});if(!cast)return null;
 const target=resolver.aim(sourceId,origin,forward,{range:reach+.25,angle:20})?.point;
 const direction=target?{x:target.x-origin.x,y:target.y-origin.y,z:target.z-origin.z}:forward;
 const distance=target?Math.hypot(direction.x,direction.y,direction.z):n;
 const to={x:origin.x+direction.x/distance*reach,y:origin.y+direction.y/distance*reach,z:origin.z+direction.z/distance*reach};
 return {cast,impact:resolver.segment(cast,origin,to,.12)};
}

// Approval-gated policies. No live defaults for gain, status or non-attack mana.
const eventKinds=new Set(['hit','defense','support','music','food','crisis']);
export function createMomentumLedger({stats,policy=null}){
 const seen=new Set();
 return {accept(event){
  if(!event||typeof event.id!=='string'||!event.id||seen.has(event.id)||event.successful!==true||!eventKinds.has(event.kind)||typeof policy!=='function')return 0;
  seen.add(event.id);const amount=policy(event,stats.snapshot());if(!Number.isFinite(amount)||amount<=0)return 0;
  return stats.addMomentum(amount);
 },clear(){seen.clear();}};
}
export function createStatusEffectLedger({policies={}}={}){
 let now=0;const active=new Map(),seen=new Set();
 const read=()=>[...active.values()].map(e=>({...e}));
 return {read,apply(event,context){
  if(!event||typeof event.id!=='string'||!event.id||seen.has(event.id)||typeof event.sourceId!=='string'||!event.sourceId||typeof event.type!=='string'||!Object.hasOwn(policies,event.type))return null;
  const policy=policies[event.type];if(typeof policy!=='function')return null;seen.add(event.id);const decision=policy(event,context);
  if(!decision||!Number.isFinite(decision.duration)||decision.duration<=0||!['refresh','replace','stack'].includes(decision.mode))return null;
  const base=JSON.stringify([event.type,event.sourceId]),key=decision.mode==='stack'?JSON.stringify([base,event.id]):base;
  const old=active.get(key),effect=decision.mode==='refresh'&&old?{...old,expiresAt:now+decision.duration}:{id:key,type:event.type,sourceId:event.sourceId,appliedAt:now,expiresAt:now+decision.duration};
  active.set(key,effect);return {...effect};
 },tick(dt){if(!Number.isFinite(dt)||dt<0)throw new RangeError('Invalid effect delta');now+=dt;const expired=[];for(const [key,e] of active)if(e.expiresAt<=now){active.delete(key);expired.push({...e});}return expired;},
 cancel(id){return active.delete(id);},cancelSource(sourceId){let n=0;for(const [key,e] of active)if(e.sourceId===sourceId){active.delete(key);n++;}return n;},
 clear(){active.clear();seen.clear();now=0;}};
}

export function createLabActionPlan(record,{mana=0,repeat=1,speed=1,power=1,distribution='even',nature,fragmentId}={}){
 const fragment=skillFragments.getByMotion(record?.id);
 // The current lab contact adapter supports the registered default fragment per
 // motion. Reject other IDs instead of silently paying for a different action.
 if(fragmentId!==undefined&&fragment?.id!==fragmentId)return null;
 const policy=labActionPolicy(record);
 if(!policy||!Number.isFinite(record.duration)||record.duration<=0||
 !Number.isSafeInteger(mana)||mana<0||!Number.isInteger(repeat)||repeat<1||repeat>3||
 ![.75,1,1.25].includes(speed)||![.75,1,1.25].includes(power)||!['even','last'].includes(distribution)||(nature!==undefined&&!MANA_NATURES.includes(nature)))return null;
 const duration=record.duration/speed,steps=Array.from({length:repeat},(_,i)=>({at:i*duration,action:fragment.id,power,speed,nature:nature??defaultManaNature(record.id),mana:distribution==='last'?(i===repeat-1?mana:0):Math.floor(mana/repeat)+(i<mana%repeat?1:0)}));
 if(steps.some(s=>s.mana<(fragment.minManaPerStep??0)))return null;
 return {duration:duration*repeat,steps,cost:{mana,stamina:fragmentStaminaCost(fragment,repeat,speed,power)}};
}

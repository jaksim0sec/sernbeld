import {skillFragments, fragmentMotionMatches, fragmentStaminaCost, playerMotionDuration, basicFragmentForWeapon} from './skill-fragments.js';
// Provisional lab action fixtures. Visual reference mana is not gameplay mana.
import {MANA_NATURES as NATURE_IDS,defaultManaNature} from './mana-natures.js';
import {TARGETING,approachDistance} from './combat-control.js';
export const MANA_NATURES=NATURE_IDS;
export const motionContactWindow=(record,previous,current,impactTime=0)=>record.referencePhases?.find(([start,end,_label,active])=>
 active===1&&impactTime<=end&&current>=Math.max(start,impactTime)&&previous<end);
export const motionContactActive=(record,previous,current,impactTime=0)=>!!motionContactWindow(record,previous,current,impactTime);
export function impactNature(mana,nature){return mana>0?(MANA_NATURES.includes(nature)?nature:'focus'):null;}
export function labActionPolicy(record,fragment=skillFragments.getByMotion(record?.id)){
 return fragment?.handlerId==='authored-combat' && fragmentMotionMatches(fragment,record)
   ? {basePower:fragment.basePower,mana:0} : null;
}
// Contact policies describe the move, independently of the mana palette.
const wideMelee={'greatsword.gsweep':.15,'greatsword.gspin':-1};
const splash=new Set(['greatsword.gslam','wand.thunder','wand.nova','wand.bloomcast','bow.rain']);
const targetedGround=new Set(['wand.thunder','wand.bloomcast','bow.rain']);
// A single action owns its direction. Between actions follow fresh input or
// carry the last resolved heading, without searching for a new target.
export function createPlayerSkillAim(player){
 // Camera assistance is presentation, not an intentional re-aim.
 const manualYaw=()=>player.yaw-(player.combatOrbitYaw??0);
 let yaw=player.yaw,pitch=player.pitch,viewYaw=manualYaw(),viewPitch=pitch,turn=player.skillAimTurn??0,started=false;
 return {
  take(){
   const nextTurn=player.skillAimTurn??0;
   const looked=started&&(Math.abs(manualYaw()-viewYaw)>1e-8||player.pitch!==viewPitch);
   const steered=started&&nextTurn!==turn;
   // Between stages a held direction redirects the next stage (and may pick
   // a new target there); otherwise the previous heading carries over.
   const held=started&&!looked?player.combatIntent?.()??null:null;
   if(looked){yaw=player.yaw;pitch=player.pitch;}
   else if(held)yaw=Math.atan2(-held.x,-held.z);
   else if(steered)yaw+=nextTurn-turn;
   const assist=!started||looked||!!held;
   if(started){viewYaw=manualYaw();viewPitch=player.pitch;turn=nextTurn;}
   started=true;
   // A third-person orbit looks down at the character; the neutral orbit
   // pitch is a level aim, not a downward one.
   const aimPitch=Math.max(-1.2,Math.min(1.2,pitch+(player.viewPitchBias??0)));
   const cp=Math.cos(aimPitch);
   const intent=assist?player.combatIntent?.()??null:null;
   return {yaw,pitch:aimPitch,assist,intent,forward:{x:-Math.sin(yaw)*cp,y:Math.sin(aimPitch),z:-Math.cos(yaw)*cp}};
  },
  commit(direction){
   const length=Math.hypot(direction.x,direction.z);
   if(length>1e-5){yaw=Math.atan2(-direction.x,-direction.z);player.faceToward?.(yaw);}
   pitch=Math.atan2(direction.y,length);
  }
 };
}
// Shared receipt-backed contact adapter: fragments supply data, resolver owns damage.
export function createAuthoredContactHandler({resolver,sourceId,authority,abilityId,groundAt,onEffect=()=>{},onBegin=()=>{},onApproach=()=>{}}){
 let casts=new WeakMap();
 const handle=({kind,record,origin,forward,castToken,from,to,radius,receipt,actionId,assist=true,intent=null,lockedTarget=null,elapsed,blade,previousBlade})=>{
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
   const stage={cast,fragmentId:fragment.id,reach:current.reach,contactHeight:current.contactHeight??.85};
   const ritual=fragment.effect==='reanimate';
   if(!origin||!forward){
    if(ritual)return null;
    casts.set(castToken,stage);
    onBegin(cast);
    return true;
   }
   const ranged=ritual||fragment.contactKinds.includes('segment')||targetedGround.has(fragment.id);
   const range=fragment.id==='wand.thunder'?4.2:fragment.id==='wand.bloomcast'?4.8:fragment.id==='bow.rain'?6:ranged?8:current.reach+.35;
   const melee=!ranged;
   const want=intent??{x:forward.x,z:forward.z};
   const assisted=ritual
    ? resolver.corpses(sourceId,origin,{range:4.8,forward:lockedTarget?null:forward}).find(c=>!lockedTarget||c.id===lockedTarget.id)
    : lockedTarget??(!assist?null:resolver.acquire?
    resolver.acquire(sourceId,origin,{intent:want,range:melee?current.reach+TARGETING.meleeMagnet:Math.max(range,TARGETING.rangedRange),halfAngle:melee?TARGETING.meleeHalfAngle:TARGETING.rangedHalfAngle}):
    resolver.aim(sourceId,origin,forward,{range,angle:ranged?15:20}));
   // Both the pose and hit geometry use the heading chosen at commitment.
   const direction=assisted?{x:assisted.point.x-origin.x,y:assisted.point.y-origin.y,z:assisted.point.z-origin.z}:forward;
   if(assisted&&melee&&Number.isFinite(assisted.distance)){
    // The authored forward step already closes part of the gap.
    const glide=approachDistance(assisted.distance,current.reach)-Math.max(0,record.referenceEnd?.[1]??0);
    const flat=Math.hypot(direction.x,direction.z);
    if(glide>0&&flat>1e-6)onApproach({x:direction.x/flat*glide,z:direction.z/flat*glide,targetId:assisted.id});
   }
   stage.forward=direction;
   if(ritual&&!resolver.claimReassembly(cast,assisted?.id))return null;
   stage.corpseId=ritual?assisted.id:null;
   casts.set(castToken,stage);
   onBegin(cast);
   const aim={ritual,point:assisted?.point,feet:assisted?.feet,forward:direction,place:point=>{
    const feet=origin.y-stage.contactHeight;
    const intendedFloor=groundAt?.(point.x,point.z,feet);
    const height=(Number.isFinite(intendedFloor)?intendedFloor:point.y)+.8;
    const clipped=resolver.placement({...origin,y:height},{...point,y:height});
    const floor=groundAt?.(clipped.x,clipped.z,feet);
    return {...clipped,y:Number.isFinite(floor)?floor+.025:point.y};
   }};
   return aim;
  }
  if(!active)return null;
  if(kind==='ritual-end'){
   if(active.corpseId)resolver.endReassembly(active.cast,active.corpseId);
   return null;
  }
  if(kind==='ritual-progress')return resolver.channelReassembly(active.cast,active.corpseId,elapsed);
  if(kind==='release')return !active.corpseId&&resolver.release(active.cast);
  if(!fragment.contactKinds.includes(kind))return null;
  if(kind==='segment')return resolver.segment(active.cast,from,to,radius,{pierce:fragment.id==='bow.pierce'});
  if(kind==='area'){
   if(fragment.effect==='reanimate')return resolver.reanimate(active.cast,active.corpseId,origin);
   if(fragment.fieldTag==='magic')onEffect({cast:active.cast,origin,radius,fieldTag:fragment.fieldTag});
   return resolver.area(active.cast,origin,radius);
  }
  if(kind==='melee'&&origin&&forward){
   if(fragment.id==='greatsword.gslam'&&active.cast.mana>0)return false;
   if(blade){
    // Sweep the actual cutting edge between rendered samples. Subdivide by
    // travelled distance to hold contact at coarse frame rates.
    const prior=previousBlade??blade;
    const steps=Math.max(1,Math.ceil(Math.max(prior.base.distanceTo(blade.base),prior.tip.distanceTo(blade.tip))/.085));
    for(let i=0;i<=steps;i++){
     const base=prior.base.clone().lerp(blade.base,i/steps);
     const tip=prior.tip.clone().lerp(blade.tip,i/steps);
     const handLine={x:origin.x,y:origin.y+active.contactHeight,z:origin.z};
     const visible=resolver.placement(handLine,base);
     if(Math.hypot(visible.x-base.x,visible.y-base.y,visible.z-base.z)>.1)continue;
     const impact=resolver.segment(active.cast,base,tip,.075);
     if(impact?.hit)return true;
    }
    return false;
   }
   forward=active.forward??forward;
   const minDot=wideMelee[fragment.id]??.4;
   return resolver.area(active.cast,{x:origin.x,y:origin.y+active.contactHeight,z:origin.z},active.reach,{forward,minDot}).length>0;
  }
  return null;
 };
 handle.reset=()=>{casts=new WeakMap();};
 return handle;
}
export function prepareThrustStage({resolver,sourceId,receipt,basePower,origin,forward,reach,assist=true,intent=null,onApproach=()=>{}}){
 if(!receipt||!Number.isFinite(reach)||reach<=0||!origin||!forward||![origin.x,origin.y,origin.z,forward.x,forward.y,forward.z].every(Number.isFinite))return null;
 const n=Math.hypot(forward.x,forward.y,forward.z);if(n<1e-9)return null;
 const cast=resolver.begin({sourceId,basePower,receipt,skillId:'custom.thrust'});if(!cast)return null;
 const acquired=!assist?null:resolver.acquire?
  resolver.acquire(sourceId,origin,{intent:intent??{x:forward.x,z:forward.z},range:reach+TARGETING.meleeMagnet,halfAngle:TARGETING.meleeHalfAngle}):
  resolver.aim(sourceId,origin,forward,{range:reach+.25,angle:20});
 const target=acquired?.point??null;
 if(acquired&&Number.isFinite(acquired.distance)){
  const glide=approachDistance(acquired.distance,reach),dx=target.x-origin.x,dz=target.z-origin.z,flat=Math.hypot(dx,dz);
  if(glide>0&&flat>1e-6)onApproach({x:dx/flat*glide,z:dz/flat*glide,targetId:acquired.id});
 }
 const direction=target?{x:target.x-origin.x,y:target.y-origin.y,z:target.z-origin.z}:forward;
 const distance=target?Math.hypot(direction.x,direction.y,direction.z):n;
 const offset={x:direction.x/distance*reach,y:direction.y/distance*reach,z:direction.z/distance*reach};
 let result=null;
 return {direction,release(from=origin){
  return result??={cast,direction,impact:resolver.segment(cast,from,{x:from.x+offset.x,y:from.y+offset.y,z:from.z+offset.z},.12)};
 }};
}
export function executeThrustStage(options){
 return prepareThrustStage(options)?.release()??null;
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

export function createLabActionPlan(record,{mana=0,repeat=1,speed=1,power=1,distribution='even',nature,fragmentId,playerCast=false,basic=false}={}){
 const fragment=fragmentId===undefined?skillFragments.getByMotion(record?.id):skillFragments.get(fragmentId);
 if(!fragmentMotionMatches(fragment,record))return null;
 const policy=labActionPolicy(record,fragment);
 if(!policy||!Number.isFinite(record.duration)||record.duration<=0||
 !Number.isSafeInteger(mana)||mana<0||!Number.isInteger(repeat)||repeat<1||repeat>3||
 ![.75,1,1.25].includes(speed)||![.75,1,1.25].includes(power)||!['even','last'].includes(distribution)||(nature!==undefined&&!MANA_NATURES.includes(nature)))return null;
 const duration=(playerCast?playerMotionDuration(record):record.duration)/speed,steps=Array.from({length:repeat},(_,i)=>({at:i*duration,action:fragment.id,power,speed,nature:nature??defaultManaNature(record.id),mana:distribution==='last'?(i===repeat-1?mana:0):Math.floor(mana/repeat)+(i<mana%repeat?1:0)}));
 const ordinary=basic&&mana===0&&fragment.id===basicFragmentForWeapon(fragment.weaponTypes[0]);
 if(!ordinary&&steps.some(s=>s.mana<(fragment.minManaPerStep??0)))return null;
 return {duration:duration*repeat,steps,cost:{mana,stamina:ordinary?0:fragmentStaminaCost(fragment,repeat,speed,power)}};
}

// Shared combat authority. Rendering, save and movement belong to adapters.
import {createEntityStats} from './entity-stats.js';
import {attackPower,damageResult,resolveDamage,identityDamage} from './combat-numbers.js';
import {claimPaidStage} from './skill-runner.js';
import {impactNature} from './combat-actions.js';
import {REASSEMBLY_CHANNEL} from './skill-fragments.js';
import {selectCombatTarget} from './combat-control.js';
const valid=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const delta=(a,b)=>({x:b.x-a.x,y:b.y-a.y,z:b.z-a.z});
const length=v=>Math.hypot(v.x,v.y,v.z);
const at=(a,d,t)=>({x:a.x+d.x*t,y:a.y+d.y*t,z:a.z+d.z*t});
const center=b=>({x:b.x,y:b.y+b.height*.52,z:b.z});
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
function radialEntry(offset,d,radius){
 const a=dot(d,d),b=dot(offset,d),c=dot(offset,offset)-radius*radius;
 if(c<=0)return 0;
 if(a<1e-12)return null;
 const discriminant=b*b-a*c;
 if(discriminant<0)return null;
 const t=(-b-Math.sqrt(discriminant))/a;
 return t>=0&&t<=1?t:null;
}
const validBody=b=>valid(b)&&Number.isFinite(b.radius)&&b.radius>0&&Number.isFinite(b.height)&&b.height>0;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
function capsule(body){
 const {x,y,z,height}=body,radius=Math.min(body.radius,height*.5);
 return {x,z,radius,low:y+radius,high:y+height-radius};
}
function capsuleEntry(from,d,box,padding){
 const {x,z,low,high}=box,radius=box.radius+padding;
 const side=radialEntry({x:from.x-x,y:0,z:from.z-z},{x:d.x,y:0,z:d.z},radius);
 let first=null;
 if(side!==null){
  const y=from.y+d.y*side;
  if(y>=low&&y<=high)first=side;
 }
 for(const y of low===high?[low]:[low,high]){
  const t=radialEntry(delta({x,y,z},from),d,radius);
  if(t!==null&&(first===null||t<first))first=t;
 }
 return first;
}
// Use the widest slice of the capsule inside the attack's vertical bounds.
function areaContact(origin,radius,vertical,box,forward,minDot){
 const dx=box.x-origin.x,dz=box.z-origin.z,distance=Math.hypot(dx,dz);
 if(distance>radius+box.radius)return null;
 if(forward&&distance>1e-6){
  const f=Math.hypot(forward.x,forward.z);
  if(f<1e-6||(dx*forward.x+dz*forward.z)/(distance*f)<minDot)return null;
 }
 const axisY=clamp(origin.y,box.low,box.high);
 const y=clamp(axisY,origin.y-vertical,origin.y+vertical);
 const gap=axisY-y,radialGap=Math.max(0,distance-radius);
 if(gap*gap+radialGap*radialGap>box.radius*box.radius+1e-10)return null;
 const slice=Math.sqrt(Math.max(0,box.radius*box.radius-gap*gap));
 const t=distance>slice?(distance-slice)/distance:0;
 return {x:origin.x+dx*t,y,z:origin.z+dz*t};
}
// Compatibility adapter: all HP reads and mutations use the shared entity authority.
export function createCombatHealth({max=100,hp=max,onChange=()=>{},stats}={}){
 if(!stats&&(!Number.isFinite(max)||max<=0))throw new TypeError('Invalid HP');
 const authority=stats??createEntityStats({current:{health:Number.isFinite(hp)?hp:max},profile:{maxOverrides:{health:max},delays:{health:null}}});
 const health=()=>authority.current('health');
 return {stats:authority,get max(){return authority.maximum('health');},health,alive:()=>health()>0,
  receive(hit){const before=health();if(before<=0||!Number.isFinite(hit.damage)||hit.damage<=0)return false;
   const result=hit.hpBefore===before&&hit.hpMax===authority.maximum('health')&&hit.damage===Math.min(hit.damageBeforeHpClamp,before)?hit:damageResult({damage:hit.damageBeforeHpClamp??hit.damage,hpBefore:before,hpMax:authority.maximum('health')});
   const applied=authority.applyHealth(-result.damage);const value=health();if(applied>=0)return false;
   onChange(value,before,{...hit,...result,damage:-applied,hp:value,hpAfter:value,defeated:value===0});return true;},
  reset(){authority.resetHealth();const value=health();onChange(value,value,null);}
 };
}
export function createCombatResolver({registry,worldRay=(_o,_d,d)=>d,onHit=()=>{},onBlock=()=>{},onReanimate=()=>{},damagePolicy=identityDamage,attackPowerScale=()=>1}){
 const issued=new WeakSet(),rituals=new Map();let serial=0;
 function begin({sourceId,damage,basePower=damage,mana=0,skillId='basic',stageId=0,receipt,multiple=false,abilityId=skillId}){
  const e=registry.get(sourceId),a=registry.getCapability(sourceId,'combat');
  if(!e||!a?.alive())return null;
  const authority=registry.getCapability(sourceId,'stats')??a.stats;
  let paid=null;if(receipt){paid=claimPaidStage(receipt,authority);if(!paid||mana!==0||(paid.action==='thrust'?skillId!=='custom.thrust':paid.action!==skillId))return null;mana=paid.mana;stageId=paid.stageId;basePower*=paid.power;}
  else if(mana!==0)return null;
  const stats=authority?.snapshot();
  let ap;try{ap=attackPower({basePower,mana,intellect:stats?.attributes.intellect??10,momentum:stats?.current.momentum??0})*attackPowerScale(sourceId);if(!Number.isFinite(ap)||ap<0)return null;}catch{return null;}
  if(ap<=0)return null;
  const cast={castId:++serial,paidCastId:paid?.castId??null,stageId,sourceId,region:e.region,attackPower:ap,mana,nature:impactNature(mana,paid?.nature),skillId,abilityId,seen:new Set(),source:e,team:a.team,release:paid?.release,singleTarget:!!paid&&!multiple};issued.add(cast);return cast;
 }
 const live=c=>!!c&&issued.has(c)&&registry.get(c.sourceId)===c.source;
 function* hostiles({sourceId,region,team}){
  for(const entity of registry.list({region,capability:'combat'})){
   if(entity.id===sourceId)continue;
   const a=registry.getCapability(entity.id,'combat');
   if((team==null||a.team!==team)&&a.alive())yield {id:entity.id,a};
  }
 }
 function* opponents(c){
  for(const target of hostiles(c)){
   const b=target.a.body?.();
   if(validBody(b))yield {...target,b};
  }
 }
 function* targets(c){
  if(c.singleTarget&&c.seen.size)return;
  for(const target of hostiles(c)){
   if(c.seen.has(target.id))continue;
   // Movement and aim keep their own bounds. A combat adapter may supply
   // one or more world-space capsules for contact instead.
   const bodies=target.a.hurtboxes?target.a.hurtboxes():[target.a.body?.()];
   if(Array.isArray(bodies))yield {...target,bodies};
  }
 }
 function apply(c,t,p,origin){
  if(c.seen.has(t.id)||!t.a.alive()||(c.singleTarget&&c.seen.size))return null;
  // A target inside its dodge window is not marked as seen: the same contact
  // may still land if it lasts beyond the window.
  if(t.a.evading?.()===true)return null;
  const before=t.a.health(),stats=(registry.getCapability(t.id,'stats')??t.a.stats)?.snapshot();
  const hpMax=stats?.max.health??t.a.max??before;
  const localPolicy=t.a.damagePolicy;
  const resolved=resolveDamage({attackPower:c.attackPower,target:{id:t.id,hp:before,hpMax,stats},damagePolicy:ctx=>{
   const base=damagePolicy(ctx);
   return localPolicy?localPolicy(ctx,base,c,origin):base;
  }});
  const result=damageResult({damage:resolved.damage,hpBefore:before,hpMax});
  const event={castId:c.castId,paidCastId:c.paidCastId,stageId:c.stageId,sourceId:c.sourceId,targetId:t.id,skillId:c.skillId,abilityId:c.abilityId,attackPower:c.attackPower,mana:c.mana,nature:c.nature,absorbed:resolved.absorbed,critical:resolved.critical,...result,point:{...p},origin:{...origin},effects:[]};
  c.seen.add(t.id);
  if(!result.damage){onBlock(event);return event;}
  if(t.a.receive(event)===false){c.seen.delete(t.id);return null;}
  const hp=t.a.health();if(!(hp<before))return null;
  if(Math.abs(hp-result.hpAfter)>1e-9)throw new Error('Combat receiver violated committed HP result');
  onHit(event);return event;
 }
 function wall(a,d,n){return Math.max(0,Math.min(n,worldRay(a,{x:d.x/n,y:d.y/n,z:d.z/n},n)));}
 function release(c){return live(c)&&(c.release?.()??true);}
 function segment(c,from,to,radius=0,{pierce=false}={}){
  if(!live(c)||!valid(from)||!valid(to)||!Number.isFinite(radius)||radius<0)return null;
  const d=delta(from,to),n=length(d);if(n<1e-7||!release(c))return null;
  const w=wall(from,d,n),contacts=[];
  for(const t of targets(c)){
   let first=null;
   for(const b of t.bodies){
    if(!validBody(b))continue;
    const k=capsuleEntry(from,d,capsule(b),radius);
    if(k!==null&&k*n<=w+1e-7&&(first===null||k<first))first=k;
   }
   if(first!==null)contacts.push({...t,k:first});
  }
  for(const target of contacts.sort((a,b)=>a.k-b.k)){
   const p=at(from,d,target.k),hit=apply(c,target,p,from);
   if(hit&&!pierce)return hit.damage?{point:p,hit}:{point:p,blocked:true};
  }
  return w<n-1e-5?{point:at(from,d,w/n),blocked:true}:null;
 }
 function area(c,origin,radius,{forward=null,minDot=-1,vertical=1.1}={}){
  if(!live(c)||!valid(origin)||!Number.isFinite(radius)||radius<=0||
     !Number.isFinite(vertical)||vertical<0||!release(c))return [];
  const hits=[],contacts=c.singleTarget?[]:null;
  for(const t of targets(c)){
   let nearest=null,distance=Infinity;
   for(const b of t.bodies){
    if(!validBody(b))continue;
    const p=areaContact(origin,radius,vertical,capsule(b),forward,minDot);
    if(!p)continue;
    const d=delta(origin,p),n=length(d);
    if(n>1e-6&&wall(origin,d,n)<n-.04)continue;
    if(contacts){
     if(n<distance){nearest=p;distance=n;}
    }else{
     const hit=apply(c,t,p,origin);
     if(hit?.damage)hits.push(hit);
     break;
    }
   }
   if(nearest)contacts.push({target:t,point:nearest,distance});
  }
  // A single-target arc should meet the closest eligible body first,
  // just like a segment. Registry creation order is unrelated to contact.
  if(contacts)for(const {target,point} of contacts.sort((a,b)=>a.distance-b.distance)){
   const hit=apply(c,target,point,origin);
   if(!hit)continue;
   if(hit.damage)hits.push(hit);
   break;
  }
  return hits;
 }
 // A small, three-dimensional cone around the player's view. Geometry still
 // resolves from the actual muzzle/contact, and never follows a moving target.
 function aim(sourceId,origin,forward,{range=8,angle=13}={}){
  const source=registry.get(sourceId),cap=registry.getCapability(sourceId,'combat');
  if(!source||!cap?.alive()||!valid(origin)||!valid(forward)||length(forward)<1e-6)return null;
  const threshold=Math.cos(angle*Math.PI/180),f=length(forward);
  let best=null;
  for(const {id,b} of opponents({sourceId,region:source.region,team:cap.team})){
   const point=center(b),d=delta(origin,point),n=length(d);
   if(n<.05||n>range)continue;
   const alignment=dot(d,forward)/(n*f);
   if(alignment<threshold||wall(origin,d,n)<n-.04)continue;
   const score=(1-alignment)*8+n/range*.15;
   if(!best||score<best.score)best={id,point,feet:{x:b.x,y:b.y,z:b.z},score};
  }
  return best;
 }
 // Player-facing target choice: horizontal intent cone, distance and the
 // previous target. Line of sight still uses the world ray.
 const lastTarget=new Map();
 function acquire(sourceId,origin,{intent,range=8,halfAngle=60,closeRange,prefer=true}={}){
  const source=registry.get(sourceId),cap=registry.getCapability(sourceId,'combat');
  if(!source||!cap?.alive()||!valid(origin))return null;
  const candidates=[];
  for(const {id,b} of opponents({sourceId,region:source.region,team:cap.team})){
   const point=center(b),d=delta(origin,point),n=length(d);
   if(n>range+b.radius+3)continue;
   if(n>.05&&wall(origin,d,n)<n-.04-b.radius)continue;
   candidates.push({id,x:b.x,y:b.y,z:b.z,height:b.height,radius:b.radius});
  }
  const best=selectCombatTarget({candidates,origin,intent,range,halfAngle,closeRange,preferId:prefer?lastTarget.get(sourceId)??null:null});
  if(best)lastTarget.set(sourceId,best.id);
  return best;
 }
 // Living hostile bodies near a point, for camera framing and engagement.
 function nearby(sourceId,origin,radius=14){
  const source=registry.get(sourceId),cap=registry.getCapability(sourceId,'combat');
  if(!source||!cap||!valid(origin))return [];
  return [...opponents({sourceId,region:source.region,team:cap.team})].flatMap(({id,b})=>{
   const dx=b.x-origin.x,dz=b.z-origin.z,d=Math.hypot(dx,dz);
   return d<=radius&&Math.abs(b.y-origin.y)<4?[{id,x:b.x,y:b.y,z:b.z,distance:d,height:b.height}]:[];
  }).sort((a,b)=>a.distance-b.distance);
 }
 function corpses(sourceId,origin,{range=4.8,forward=null,cast=null}={}){
  const source=registry.get(sourceId),cap=registry.getCapability(sourceId,'combat');
  if(!source||!cap?.alive()||cap.team==null||!valid(origin))return [];
  const results=[];
  for(const e of registry.list({region:source.region,capability:'combat'})){
   const other=registry.getCapability(e.id,'combat');
   if(other.alive()||!other.canReanimate?.(cap.team,sourceId))continue;
   const claim=rituals.get(e.id);
   if(claim&&claim.cast!==cast)continue;
   const b=other.body();if(!validBody(b))continue;
   const feet={x:b.x,y:b.y,z:b.z},point={...feet,y:feet.y+.20};
   const d=delta(origin,point),flat=Math.hypot(d.x,d.z),dist=length(d);
   if(flat>range||Math.abs(d.y)>2||dist>.05&&wall(origin,d,dist)<dist-.06)continue;
   if(forward&&flat>.1&&d.x*forward.x+d.z*forward.z<.45*flat*Math.hypot(forward.x,forward.z))continue;
   results.push({id:e.id,feet,point,distance:flat});
  }
  return results.sort((a,b)=>a.distance-b.distance||a.id.localeCompare(b.id));
 }
 function claimReassembly(cast,id){
  if(!id||!live(cast)||cast.skillId!=='wand.reassemble'||cast.paidCastId===null||
     cast.team==null||rituals.has(id))return false;
  const target=registry.getCapability(id,'combat');
  if(!target?.canReanimate?.(cast.team,cast.sourceId))return false;
  rituals.set(id,{cast,target,elapsed:0});
  return true;
 }
 function endReassembly(cast,id){
  const claim=rituals.get(id);
  if(claim?.cast!==cast)return;
  rituals.delete(id);
  claim.target.reassemblyPose?.(null);
 }
 function channelReassembly(cast,id,elapsed){
  const claim=rituals.get(id);
  if(claim?.cast!==cast||!Number.isFinite(elapsed)||elapsed<claim.elapsed||!live(cast))return null;
  const source=registry.getCapability(cast.sourceId,'combat');
  if(!source?.alive()||source.team!==cast.team)return null;
  const body=source.body();
  const candidate=corpses(cast.sourceId,{...body,y:body.y+body.height*.57},{cast}).find(c=>c.id===id);
  if(!candidate||registry.getCapability(id,'combat')!==claim.target)return null;
  claim.elapsed=elapsed;
  claim.target.reassemblyPose?.(Math.max(0,Math.min(1,(elapsed-.46)/(REASSEMBLY_CHANNEL-.46))));
  return candidate;
 }
 function reanimate(cast,id,origin){
  const claim=rituals.get(id);
  if(claim?.cast!==cast||claim.elapsed<REASSEMBLY_CHANNEL||cast.seen.size||!valid(origin))return false;
  const candidate=channelReassembly(cast,id,claim.elapsed);
  if(!candidate||Math.hypot(candidate.feet.x-origin.x,candidate.feet.z-origin.z)>.18||!release(cast))return false;
  if(!claim.target.reanimate(cast.team,cast.sourceId))return false;
  rituals.delete(id);
  cast.seen.add(id);
  onReanimate({sourceId:cast.sourceId,targetId:id,team:cast.team,point:candidate.feet,castId:cast.castId});
  return true;
 }
 const preferred=sourceId=>lastTarget.get(sourceId)??null;
 function placement(from,to){
  const d=delta(from,to),n=length(d);
  return n<1e-6?{...to}:at(from,d,Math.min(1,Math.max(0,wall(from,d,n)-.06)/n));
 }
 return {begin,release,segment,area,aim,acquire,nearby,preferred,placement,corpses,claimReassembly,channelReassembly,endReassembly,reanimate};
}
// Apply after normal pose evaluation; no root or camera writes.
export function applyCombatReaction(actor,hit,age){
 if(!actor?.B||!hit||!Number.isFinite(age)||age<0||age>=.65)return;
 const heavy=hit.reaction==='heavy'||hit.reaction==='blast'||hit.reaction==='fatal';
 // Fast recoil, followed by a controlled recovery. Evaluate after the base pose.
 const w=Math.min(1,(age+.012)/.065)*Math.exp(-age*(heavy?4:6))*(heavy?1.35:1);
 const p=actor.group.position,y=actor.group.rotation.y,dx=hit.origin.x-p.x,dz=hit.origin.z-p.z,n=Math.hypot(dx,dz)||1;
 const side=(dx*Math.cos(y)-dz*Math.sin(y))/n,front=(dx*Math.sin(y)+dz*Math.cos(y))/n;
 actor.B.pelvis?.rotateX(-front*.12*w);actor.B.pelvis?.rotateZ(side*.09*w);
 actor.B.waist?.rotateX(-front*.16*w);actor.B.waist?.rotateZ(side*.11*w);
 actor.B.ribcage?.rotateX(-front*.34*w);actor.B.ribcage?.rotateZ(side*.28*w);
 actor.B.head?.rotateX(-front*.19*w);actor.B.head?.rotateZ(side*.16*w);
 for(const [name,sign] of [['left',1],['right',-1]]){
  const arm=actor.B['upper_arm_'+name],forearm=actor.B['forearm_'+name];
  arm?.rotateX(-(.26+.22*front)*w);arm?.rotateZ(sign*(.18+.10*side*sign)*w);
  forearm?.rotateX(-.24*w);
 }
 // Keep feet under movement authority; never translate the rig root here.
 actor.group.updateWorldMatrix(true,true);
}

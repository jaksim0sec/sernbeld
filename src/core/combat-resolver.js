// Shared combat authority. Rendering, save and movement belong to adapters.
import {createEntityStats} from './entity-stats.js';
import {attackPower,damageResult,resolveDamage,identityDamage} from './combat-numbers.js';
import {claimPaidStage} from './skill-runner.js';
import {impactNature} from './combat-actions.js';
import {selectCombatTarget} from './combat-control.js';
const valid=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const delta=(a,b)=>({x:b.x-a.x,y:b.y-a.y,z:b.z-a.z});
const length=v=>Math.hypot(v.x,v.y,v.z);
const at=(a,d,t)=>({x:a.x+d.x*t,y:a.y+d.y*t,z:a.z+d.z*t});
const center=b=>({x:b.x,y:b.y+b.height*.52,z:b.z});
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
function sphere(from,d,c,r){
 const o=delta(c,from),A=dot(d,d),B=dot(o,d),C=dot(o,o)-r*r;
 if(C<=0)return 0;if(A<1e-12)return null;
 const q=B*B-A*C;if(q<0)return null;const t=(-B-Math.sqrt(q))/A;return t>=0&&t<=1?t:null;
}
// Compatibility adapter: all HP reads and mutations use the shared entity authority.
export function createCombatHealth({max=100,hp=max,onChange=()=>{},stats}={}){
 if(!stats&&(!Number.isFinite(max)||max<=0))throw new TypeError('Invalid HP');
 const authority=stats??createEntityStats({current:{health:Number.isFinite(hp)?hp:max},profile:{maxOverrides:{health:max},delays:{health:null}}});
 const health=()=>authority.snapshot().current.health;
 return {stats:authority,get max(){return authority.snapshot().max.health;},health,alive:()=>health()>0,
  receive(hit){const before=health();if(before<=0||!Number.isFinite(hit.damage)||hit.damage<=0)return false;
   const result=hit.hpBefore===before&&hit.hpMax===authority.maximum('health')&&hit.damage===Math.min(hit.damageBeforeHpClamp,before)?hit:damageResult({damage:hit.damageBeforeHpClamp??hit.damage,hpBefore:before,hpMax:authority.maximum('health')});
   const applied=authority.applyHealth(-result.damage);const value=health();if(applied>=0)return false;
   onChange(value,before,{...hit,...result,damage:-applied,hp:value,hpAfter:value,defeated:value===0});return true;},
  reset(){authority.resetHealth();const value=health();onChange(value,value,null);}
 };
}
export function createCombatResolver({registry,worldRay=(_o,_d,d)=>d,onHit=()=>{},onBlock=()=>{},damagePolicy=identityDamage}){
 const issued=new WeakSet();let serial=0;
 function begin({sourceId,damage,basePower=damage,mana=0,skillId='basic',stageId=0,receipt,multiple=false,abilityId=skillId}){
  const e=registry.get(sourceId),a=registry.getCapability(sourceId,'combat');
  if(!e||!a?.alive())return null;
  const authority=registry.getCapability(sourceId,'stats')??a.stats;
  let paid=null;if(receipt){paid=claimPaidStage(receipt,authority);if(!paid||mana!==0||(paid.action==='thrust'?skillId!=='custom.thrust':paid.action!==skillId))return null;mana=paid.mana;stageId=paid.stageId;basePower*=paid.power;}
  else if(mana!==0)return null;
  const stats=authority?.snapshot();
  let ap;try{ap=attackPower({basePower,mana,intellect:stats?.attributes.intellect??10,momentum:stats?.current.momentum??0});}catch{return null;}
  if(ap<=0)return null;
  const cast={castId:++serial,paidCastId:paid?.castId??null,stageId,sourceId,region:e.region,attackPower:ap,mana,nature:impactNature(mana,paid?.nature),skillId,abilityId,seen:new Set(),source:e,team:a.team,release:paid?.release,singleTarget:!!paid&&!multiple};issued.add(cast);return cast;
 }
 const live=c=>!!c&&issued.has(c)&&registry.get(c.sourceId)===c.source;
 const opponents=c=>registry.list({region:c.region,capability:'combat'}).flatMap(e=>{
  if(e.id===c.sourceId)return [];
  const a=registry.getCapability(e.id,'combat'),b=a.body();
  return (c.team==null||a.team!==c.team)&&a.alive()&&valid(b)&&Number.isFinite(b.radius)&&b.radius>0&&Number.isFinite(b.height)&&b.height>0?[{id:e.id,a,b}]:[];
 });
 const targets=c=>c.singleTarget&&c.seen.size?[]:opponents(c).filter(t=>!c.seen.has(t.id));
 function apply(c,t,p,origin){
  if(c.seen.has(t.id)||!t.a.alive()||(c.singleTarget&&c.seen.size))return null;
  // A target inside its dodge window is not marked as seen: the same contact
  // may still land if it lasts beyond the window.
  if(t.a.evading?.()===true)return null;
  const before=t.a.health(),stats=(registry.getCapability(t.id,'stats')??t.a.stats)?.snapshot();
  const hpMax=stats?.max.health??t.a.max??before;
  const resolved=resolveDamage({attackPower:c.attackPower,target:{id:t.id,hp:before,hpMax,stats},damagePolicy});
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
   const b=t.b,low=Math.min(b.radius,b.height*.5),high=b.height-low,count=Math.max(1,Math.ceil((high-low)/Math.max(.1,b.radius)));
   let first=null;
   for(let i=0;i<=count;i++){const k=sphere(from,d,{x:b.x,y:b.y+low+(high-low)*i/count,z:b.z},b.radius+radius);
    if(k!==null&&k*n<=w+1e-7&&(first===null||k<first))first=k;}
   if(first!==null)contacts.push({...t,k:first});
  }
  for(const target of contacts.sort((a,b)=>a.k-b.k)){
   const p=at(from,d,target.k),hit=apply(c,target,p,from);
   if(hit&&!pierce)return hit.damage?{point:p,hit}:{point:p,blocked:true};
  }
  return w<n-1e-5?{point:at(from,d,w/n),blocked:true}:null;
 }
 function area(c,origin,radius,{forward=null,minDot=-1,vertical=1.1}={}){
  if(!live(c)||!valid(origin)||!Number.isFinite(radius)||radius<=0)return [];
  const hits=[];
  if(!release(c))return hits;
  for(const t of targets(c)){const p=center(t.b),d=delta(origin,p),h=Math.hypot(d.x,d.z),n=length(d);
   if(h>radius+t.b.radius||Math.abs(d.y)>vertical)continue;
   if(forward&&h>1e-6){const f=Math.hypot(forward.x,forward.z);if(f<1e-6||(d.x*forward.x+d.z*forward.z)/(h*f)<minDot)continue;}
   if(n>1e-6&&wall(origin,d,n)<n-.04)continue;
   const hit=apply(c,t,p,origin);if(hit?.damage)hits.push(hit);
  }return hits;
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
  return opponents({sourceId,region:source.region,team:cap.team}).flatMap(({id,b})=>{
   const dx=b.x-origin.x,dz=b.z-origin.z,d=Math.hypot(dx,dz);
   return d<=radius&&Math.abs(b.y-origin.y)<4?[{id,x:b.x,y:b.y,z:b.z,distance:d,height:b.height}]:[];
  }).sort((a,b)=>a.distance-b.distance);
 }
 const preferred=sourceId=>lastTarget.get(sourceId)??null;
 function placement(from,to){
  const d=delta(from,to),n=length(d);
  return n<1e-6?{...to}:at(from,d,Math.min(1,Math.max(0,wall(from,d,n)-.06)/n));
 }
 return {begin,release,segment,area,aim,acquire,nearby,preferred,placement};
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

import {createAuthoredContactHandler,createLabActionPlan} from '../../core/combat-actions.js';
import {createCombatHealth} from '../../core/combat-resolver.js';
import {createEntityStats} from '../../core/entity-stats.js';
import {skillFragments} from '../../core/skill-fragments.js';
import {createResourceActionRunner} from '../../core/skill-runner.js';
import {createGestureProps} from './gesture-props.js';
import {applyGestureTargets,gestureRigMetrics,captureGesturePose,blendGesturePose} from './gesture-retarget.js';
import {advanceTurn,combatTurn,nearestTurn} from './presentation-turn.js';
import {advanceCombatReaction,poseCombatReaction,startCombatReaction} from './combat-reaction.js';

export const labOpponents=Object.freeze([
 Object.freeze({id:'motion-lab:rust-warden',name:'녹슨 파수꾼',title:'지반 파쇄',abilityId:'rust-warden.earthbreak',gender:'male',x:12.2,z:7.7,
  fragment:'greatsword.gslam',mana:10,nature:'burst',basePower:16,reach:2.1,attackRange:1.75,standby:2.5,strafe:1,speed:1.85,health:78,cooldown:1.0,opening:.7}),
 Object.freeze({id:'motion-lab:storm-weaver',name:'잔뢰술사',title:'잔뢰 낙인',abilityId:'storm-weaver.thunderbrand',gender:'female',x:13.7,z:9.2,
  fragment:'wand.thunder',mana:10,nature:'conduction',basePower:10,reach:1.5,attackRange:4.1,standby:3.6,strafe:-1,speed:1.4,health:62,cooldown:1.65,opening:1.7})
]);

const reactionStrength={hit:1,heavy:2,blast:3,fatal:4};
const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
export function createLabCombatant({T,regionId='motion-lab',profile,actor,registry,motions,resolver,solveFoot,ground,canMove,canSee,onWindup,escape}){
 const home={x:profile.x,z:profile.z,yaw:-Math.PI/2};
 const fragment=skillFragments.get(profile.fragment),weapon=fragment.weaponTypes[0];
 const record=motions.get(fragment.motionId),stance=motions.get('claude.stance.'+weapon);
 const metrics=gestureRigMetrics(T,actor),sample=motions.sample(record.id,metrics),sampleStance=motions.sample(stance.id,metrics);
 const melee=fragment.contactKinds.includes('melee');
 const activePhases=record.referencePhases.filter(phase=>phase[3]===1);
 const firstThreat=activePhases[0]?.[0]??0,lastThreat=activePhases.at(-1)?.[1]??record.duration;
 const phase=()=>!active?null:active.time<firstThreat?'windup':active.time<lastThreat?'release':'recovery';
 const plan=createLabActionPlan(record,{mana:profile.mana,nature:profile.nature});
 const p=actor.group.position;
 const stats=createEntityStats({profile:{maxOverrides:{health:profile.health,mana:40},delays:{mana:.4,stamina:.6,health:null},rates:{mana:12,stamina:18}}});
 const health=createCombatHealth({stats,onChange:(_hp,_before,hit)=>{
  if(!hit)return;
  // HP has already changed. Keep an equal or stronger reaction progressing
  // so a stream of hits cannot repeatedly reset its recovery or displacement.
  if(reaction&&reactionStrength[hit.reaction]<=reactionStrength[reaction.hit.reaction])return;
  turnSpent=true;
  reactionTurn.angle=yaw;reactionTurn.velocity=0;
  reaction=startCombatReaction(hit,p,yaw,weapon);interrupt();
 }});
 const combat={...health,team:'opponents',body:()=>({x:p.x,y:p.y,z:p.z,radius:.33,height:1.65}),alive:()=>enabled&&health.alive()};
 const contact=createAuthoredContactHandler({resolver,sourceId:profile.id,abilityId:profile.abilityId,groundAt:ground,authority:()=>({key:profile.fragment,basePower:profile.basePower,reach:profile.reach})});
 let gear,enabled=false,cooldown=0,age=0,active=null,reaction=null,turnSpent=false;
 const reactionTurn={angle:home.yaw,velocity:0};
 let yaw=home.yaw,visibleSpeed=0,mode='idle',detour=profile.strafe,sideStep=0,moveHeading=null;
 const runner=createResourceActionRunner({stats,onStep(step,_i,receipt){
  const castToken={},forward={x:Math.sin(yaw),y:0,z:Math.cos(yaw)};
  const aim=contact({kind:'begin',record,castToken,receipt,actionId:step.action,origin:{x:p.x,y:p.y+.85,z:p.z},forward});
  if(!aim)return;
  gear.begin(record,{aim,hostile:escape,mana:.5+step.mana/25,nature:step.nature,onCombatQuery:query=>contact({...query,record,castToken})});
  active={time:0,from:captureGesturePose(actor)};moveHeading=null;turnSpent=true;cooldown=profile.cooldown;
  onWindup?.(p,firstThreat,melee,profile.standby+profile.attackRange);
 }});
 function interrupt(){
  if(active)gear.finish();
  active=null;runner.cancel();cooldown=Math.max(cooldown,.4);
 }
 function move(dx,dz,blockedByActors=false){
  const x=p.x+dx,z=p.z+dz,y=ground(x,z,p.y);
  if(!Number.isFinite(y)||Math.abs(y-p.y)>.28||!canMove(p,{x,y,z},combat.body()))return false;
  if(blockedByActors&&registry.list({region:regionId,capability:'combat'}).some(entity=>{
   if(entity.id===profile.id)return false;
   const cap=registry.getCapability(entity.id,'combat');
   if(!cap.alive())return false;
   const body=cap.body(),radius=body.radius+combat.body().radius+.14;
   return Math.abs(body.y-y)<.8&&
    Math.hypot(body.x-x,body.z-z)<Math.min(radius,Math.hypot(body.x-p.x,body.z-p.z));
  }))return false;
  p.set(x,y,z);return true;
 }
 function steer(dx,dz,dt,maxSpeed=profile.speed){
  const distance=Math.hypot(dx,dz);
  if(distance<.035)return 0;
  const desired=Math.atan2(dx,dz),step=Math.min(distance,maxSpeed*dt);
  const heading=moveHeading===null?desired:moveHeading+wrap(desired-moveHeading)*(1-Math.exp(-11*dt));
  // Keep the last successful detour side so a blocked straight path does not oscillate.
  for(const offset of [0,detour*.58,-detour*.58,detour*1.18,-detour*1.18,detour*1.64]){
   if(!move(Math.sin(heading+offset)*step,Math.cos(heading+offset)*step,true))continue;
   if(offset)detour=Math.sign(offset);
   moveHeading=wrap(heading+offset);sideStep=Math.sin(moveHeading-yaw);
   return step/dt;
  }
  return 0;
 }
 function turn(heading,dt){
  const delta=wrap(heading-yaw),limit=3.4*dt;
  const step=Math.max(-limit,Math.min(limit,delta*(1-Math.exp(-10*dt))));
  yaw=wrap(yaw+step);
  return step/dt;
 }
 function canEngage(target){
  if(Math.abs(target.y-p.y)>=1.2||!canSee(p,target))return false;
  if(!melee)return true;
  // Sight across a ledge is possible even when the melee attack cannot reach
  // the same supporting ground. Ranged opponents can retain that sightline.
  const distance=Math.hypot(target.x-p.x,target.z-p.z);
  if(distance>profile.attackRange)return Math.abs(target.y-p.y)<.7;
  let y=p.y;
  for(let i=1;i<=3;i++){
   const x=p.x+(target.x-p.x)*i/3,z=p.z+(target.z-p.z)*i/3;
   const next=ground(x,z,y);
   if(!Number.isFinite(next)||Math.abs(next-y)>.34)return false;
   y=next;
  }
  return Math.abs(target.y-y)<.62;
 }
 function attackReady(target){
  return combat.alive()&&!reaction&&!active&&cooldown<=0&&stats.current('mana')>=plan.cost.mana&&
   stats.current('stamina')>=plan.cost.stamina&&
   Math.hypot(target.x-p.x,target.z-p.z)<=profile.attackRange+1.15&&canEngage(target);
 }
 function canStartAttack(target){
  const dx=target.x-p.x,dz=target.z-p.z,distance=Math.hypot(dx,dz);
  return distance<=profile.attackRange&&distance>=combat.body().radius&&
   Math.abs(wrap(Math.atan2(dx,dz)-yaw))<.28&&attackReady(target);
 }
 function update(dt,t,target,hasTurn=false,mayStart=hasTurn){
  if(!enabled||dt<=0)return;
  cooldown=Math.max(0,cooldown-dt);age+=dt;
  stats.tick(dt,{manaActive:!!active,staminaActive:!!active});
  let speed=0,turnRate=0,gazeYaw=0;sideStep=0;
  if(reaction)reaction=advanceCombatReaction(reaction,dt,move);
  if(!reaction&&health.alive()){
   if(!target){
    if(active&&phase()==='windup')interrupt();
    const dx=home.x-p.x,dz=home.z-p.z,distance=Math.hypot(dx,dz);
    mode=active?'recovering':distance>.12?'returning':'idle';
    if(!active){
     turnRate=turn(mode==='returning'?Math.atan2(dx,dz):home.yaw,dt);
     if(mode==='returning')speed=steer(dx,dz,dt);
    }
   }else if(active)mode=phase()==='recovery'?'recovering':'casting';
   else{
    const dx=target.x-p.x,dz=target.z-p.z,distance=Math.hypot(dx,dz);
    const heading=distance>.03?Math.atan2(dx,dz):yaw;
    turnRate=turn(heading,dt);gazeYaw=wrap(heading-yaw);
    const clear=canEngage(target),reach=profile.attackRange,press=hasTurn||target.recovering;
    if(mayStart&&hasTurn&&distance<=reach&&distance>=combat.body().radius&&Math.abs(gazeYaw)<.28&&
       clear&&cooldown<=0&&runner.start(plan).ok){
     runner.advance(0);mode='casting';
    }else if(distance>(press?reach*.9:profile.standby+.2)||!clear&&distance>reach){
     mode='pursuit';speed=steer(dx,dz,dt,profile.pursuitSpeed??profile.speed);
    }else{
     mode='guard';
     const radius=press?reach*.85:profile.standby;
     const radial=Math.max(-.8,Math.min(.65,(distance-radius)*1.3));
     const tangent=clear&&press?0:detour*.8;
     speed=steer(Math.sin(heading)*radial+Math.cos(heading)*tangent,
                 Math.cos(heading)*radial-Math.sin(heading)*tangent,dt);
    }
   }
  }else if(reaction)mode=health.alive()?'staggered':reaction.settled?'down':'falling';
  if(speed===0)moveHeading=null;
  visibleSpeed+=(speed-visibleSpeed)*(1-Math.exp(-12*dt));
  actor.speed=visibleSpeed;
  if(reaction?.settled){gear.setVisible(false);gear.idle(dt);return;}
  if(reaction){
   advanceTurn(reactionTurn,nearestTurn(reactionTurn.angle,reaction.yaw),dt,combatTurn);
   yaw=reactionTurn.angle;
  }
  actor.group.rotation.y=yaw;
  actor.animate(dt,t,{turnRate,gazeYaw,sideStep});
  if(poseCombatReaction(T,actor,reaction,solveFoot,{groundSurface:ground})){gear.idle(dt);return;}
  if(!active){
   // Keep the live gait or pivot underneath the authored weapon grip.
   applyGestureTargets(T,actor,sampleStance(age),stance,solveFoot,{locomotion:mode==='guard'?.93:1});
   gear.idle(dt);return;
  }
  const delta=gear.advance(dt),time=Math.min(record.duration,active.time+delta);
  active.time=time;
  const gait=captureGesturePose(actor);
  applyGestureTargets(T,actor,sample(time),record,solveFoot);
  blendGesturePose(actor,active.from,Math.max(0,1-time/.16));
  blendGesturePose(actor,gait,Math.max(0,1-(record.duration-time)/.18));
  actor.group.updateWorldMatrix(true,true);gear.update(time,dt);
  if(time>=record.duration){gear.finish();runner.advance(record.duration);active=null;}
 }
 return {
  profile,actor,combat,stats,update,attackReady,canStartAttack,
  beginTurn(){turnSpent=false;},
  get turnSpent(){return turnSpent;},get mode(){return mode;},
  get reaction(){return reaction;},get phase(){return phase();},get casting(){return active&&phase()!=='recovery'?profile.title:null;},
  start(){
   if(enabled)this.leave();
   p.set(home.x,ground(home.x,home.z),home.z);
   actor.group.rotation.y=yaw=home.yaw;actor.group.visible=enabled=true;age=visibleSpeed=0;moveHeading=null;mode='idle';reaction=null;turnSpent=false;stats.reset();cooldown=profile.opening;
   gear=createGestureProps(T,actor,stance,{persistent:true,quality:1,getGround:point=>ground(point.x,point.z,point.y)});gear.setVisible(true);
  },
  leave(){interrupt();contact.reset();gear?.dispose();gear=null;enabled=actor.group.visible=false;reaction=null;}
 };
}

import {createAuthoredContactHandler,createLabActionPlan,motionContactActive} from '../../core/combat-actions.js';
import {createCombatHealth} from '../../core/combat-resolver.js';
import {createEntityStats} from '../../core/entity-stats.js';
import {skillFragments} from '../../core/skill-fragments.js';
import {createResourceActionRunner} from '../../core/skill-runner.js';
import {mountWeapon} from './avatar-motion.js';
import {createGestureProps} from './gesture-props.js';
import {applyGestureTargets,gestureRigMetrics,captureGesturePose,blendGesturePose} from './gesture-retarget.js';
import {advanceTurn,combatTurn,nearestTurn} from './presentation-turn.js';
import {advanceCombatReaction,canReplaceCombatReaction,poseCombatReaction,startCombatReaction} from './combat-reaction.js';
import {createWeaponDissolve} from './weapon-dissolve.js';

export const labOpponents=Object.freeze([
 Object.freeze({id:'motion-lab:rust-warden',name:'녹슨 파수꾼',title:'지반 파쇄',abilityId:'rust-warden.earthbreak',gender:'male',x:12.2,z:7.7,
  fragment:'greatsword.gslam',mana:10,nature:'burst',basePower:16,reach:2.1,attackRange:1.75,standby:2.5,strafe:1,speed:1.85,health:78,cooldown:1.0,opening:.7}),
 Object.freeze({id:'motion-lab:storm-weaver',name:'잔뢰술사',title:'잔뢰 낙인',abilityId:'storm-weaver.thunderbrand',gender:'female',x:13.7,z:9.2,
  fragment:'wand.thunder',mana:10,nature:'conduction',basePower:10,reach:1.5,attackRange:4.1,standby:3.6,strafe:-1,speed:1.4,health:62,cooldown:1.65,opening:1.7})
]);

const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
export function createLabCombatant({T,regionId='motion-lab',profile,actor,registry,motions,resolver,solveFoot,ground,canMove,canSee,onWindup,onAsh,onDefeat,escape,makeEquipment,resolveEquipment,tracksEquipment=false,combatPolicy,canRestore=()=>true}){
 const home={x:profile.x,z:profile.z,yaw:profile.yaw??-Math.PI/2};
 const fragment=skillFragments.get(profile.fragment??'wand.bolt'),weapon=fragment.weaponTypes[0];
 const stance=motions.get('claude.stance.'+weapon),metrics=gestureRigMetrics(T,actor);
 const sampleStance=motions.sample(stance.id,metrics);
 function action(id,mana,nature){
  const f=skillFragments.get(id),record=motions.get(f.motionId);
  const phases=record.referencePhases.filter(p=>p[3]===1);
  return {id,record,sample:motions.sample(record.id,metrics),melee:f.contactKinds.includes('melee'),
   first:id==='wand.reassemble'?.66:phases[0]?.[0]??0,last:id==='wand.reassemble'?.67:phases.at(-1)?.[1]??record.duration,
   plan:createLabActionPlan(record,{mana,nature,fragmentId:id})};
 }
 const attack=action(fragment.id,profile.mana??0,profile.nature);
 const restore=profile.restoration?action('wand.reassemble',10,'circulation'):null;
 const actionFor=target=>target?.corpse?restore:attack;
 const phase=()=>!active?null:active.time<active.action.first?'windup':active.time<active.action.last?'release':'recovery';
 const p=actor.group.position;
 const stats=createEntityStats({profile:{maxOverrides:{health:profile.health,mana:40},delays:{mana:.4,stamina:.6,health:null},rates:{mana:12,stamina:18}}});
 const health=createCombatHealth({stats,onChange:(_hp,_before,hit)=>{
  if(!hit)return;
  // HP has already changed. Keep an equal or stronger reaction progressing
  // so a stream of hits cannot repeatedly reset its recovery or displacement.
  if(!canReplaceCombatReaction(reaction,hit))return;
  turnSpent=true;
  reactionTurn.angle=yaw;reactionTurn.velocity=0;
  reaction=startCombatReaction(hit,p,yaw,weapon);interrupt();
  if(hit.defeated)fallen=0;
 }});
 const radius=profile.radius??.33,height=profile.height??1.65,contactHeight=profile.contactHeight??.85;
 const originalTeam=profile.team??'opponents';
 let team=originalTeam,raised=0,fallen=0,rising=null,waiting=false,savedDeath=null,savedAllyPosition=null;
 const combat={...health,get team(){return team},body:()=>({x:p.x,y:p.y,z:p.z,radius,height}),
  alive:()=>enabled&&!waiting&&health.alive(),evading:()=>!!rising,damagePolicy:combatPolicy};
 if(profile.recoverable)Object.assign(combat,{
  canReanimate:(side,sourceId)=>enabled&&!health.alive()&&reaction?.settled&&raised===0&&
   (side===originalTeam||side==='player')&&canRestore(side,sourceId),
  reanimate:(side,sourceId)=>combat.canReanimate(side,sourceId)&&reactivate(side,{amount:side==='player'?.72:.55})
 });
 const contact=createAuthoredContactHandler({resolver,sourceId:profile.id,abilityId:profile.abilityId,groundAt:ground,
  authority:f=>{
   const equipped=resolveEquipment?.(equipmentId);
   return {key:equipmentId??f.id,basePower:(equipped?.dmg??profile.basePower)*(profile.powerFactor??1),reach:profile.reach??equipped?.reach,contactHeight};
  }});
 let gear,equipment,equipmentId=tracksEquipment?null:profile.equipment,enabled=false,cooldown=0,age=0,active=null,reaction=null,turnSpent=false,pending=null;
 const dissolve=onAsh?createWeaponDissolve(T,actor.group):null;
 let ashTime=0,rewardSettled=false;
 const ashDuration=.85;
 const reactionTurn={angle:home.yaw,velocity:0};
 let patrol=null,yaw=home.yaw,visibleSpeed=0,mode='idle',detour=profile.strafe??1,sideStep=0,moveHeading=null;
 const runner=createResourceActionRunner({stats,onStep(step,_i,receipt){
  const {action,target}=pending,{record}=action;
  const castToken={},forward={x:Math.sin(yaw),y:0,z:Math.cos(yaw)};
  const b=target&&target.id&&!target.corpse?registry.getCapability(target.id,'combat')?.body():null;
  const lockedTarget=target&&target.corpse?target:b?{id:target.id,point:{...b,y:b.y+b.height*.52},feet:b}:null;
  const aim=contact({kind:'begin',record,castToken,receipt,actionId:step.action,origin:{x:p.x,y:p.y+contactHeight,z:p.z},forward,lockedTarget,assist:!target?.id});
  if(!aim){runner.cancel();return;}
  gear.begin(record,{aim,hostile:escape,mana:.5+step.mana/25,nature:step.nature,onCombatQuery:query=>contact({...query,record,castToken})});
  if(equipment)gear.setVisible(false);
  active={time:0,action,castToken,forward,from:captureGesturePose(actor)};moveHeading=null;turnSpent=true;cooldown=profile.cooldown;
  if(!target?.corpse)onWindup?.(p,action.first,action.melee,profile.standby+profile.attackRange);
 }});
 function reactivate(side=team,{repeat=false,amount=.55}={}){
  if(!enabled||health.alive()||(!repeat&&raised))return false;
  const from=captureGesturePose(actor);
  interrupt();contact.reset();team=side;raised+=repeat?0:1;fallen=0;savedDeath=null;
  ashTime=0;rewardSettled=false;dissolve?.set(1);
  reaction=null;waiting=false;stats.reviveHealth(stats.maximum('health')*amount);
  rising={from,age:0};cooldown=.82;
  if(equipment)equipment.visible=true;
  return true;
 }
 function interrupt(){
  if(active)gear.finish();
  active=null;runner.cancel();cooldown=Math.max(cooldown,.4);
 }
 function move(dx,dz,blockers=[]){
  const x=p.x+dx,z=p.z+dz,y=ground(x,z,p.y);
  if(!Number.isFinite(y)||Math.abs(y-p.y)>.28)return false;
  for(const body of blockers){
   if(Math.abs(body.y-y)>=.8)continue;
   const limit=radius+body.radius+.14;
   if((body.x-x)**2+(body.z-z)**2<Math.min(limit*limit,body.distance2))return false;
  }
  if(!canMove(p,{x,y,z},combat.body()))return false;
  p.set(x,y,z);return true;
 }
 function steer(dx,dz,dt,maxSpeed=profile.speed){
  const distance=Math.hypot(dx,dz);
  if(distance<.035)return 0;
  const desired=Math.atan2(dx,dz),step=Math.min(distance,maxSpeed*dt);
  const heading=moveHeading===null?desired:moveHeading+wrap(desired-moveHeading)*(1-Math.exp(-11*dt));
  const blockers=[];
  for(const {id,capabilities} of registry.list({region:regionId,capability:'combat'})){
   const cap=capabilities.combat;
   if(id===profile.id||!cap.alive())continue;
   const body=cap.body(),distance2=(body.x-p.x)**2+(body.z-p.z)**2;
   if(distance2<=(radius+body.radius+.14+step)**2)blockers.push({...body,distance2});
  }
  // Keep the last successful detour side so a blocked straight path does not oscillate.
  for(const offset of [0,detour*.58,-detour*.58,detour*1.18,-detour*1.18,detour*1.64]){
   if(!move(Math.sin(heading+offset)*step,Math.cos(heading+offset)*step,blockers))continue;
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
  if(!actionFor(target)?.melee)return true;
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
 const rangeFor=target=>target?.corpse?4.65:profile.attackRange;
 function attackReady(target,clear){
  const plan=actionFor(target)?.plan;
  return !!plan&&(!tracksEquipment||equipmentId!==null)&&!profile.passive&&combat.alive()&&!reaction&&!rising&&!active&&cooldown<=0&&
   stats.current('mana')>=plan.cost.mana&&stats.current('stamina')>=plan.cost.stamina&&
   Math.hypot(target.x-p.x,target.z-p.z)<=rangeFor(target)+1.15&&(clear??canEngage(target));
 }
 function canStartAttack(target,clear){
  if(!target)return false;
  const dx=target.x-p.x,dz=target.z-p.z,distance=Math.hypot(dx,dz);
  return distance<=rangeFor(target)&&(target.corpse||distance>=radius)&&
   (distance<.04||Math.abs(wrap(Math.atan2(dx,dz)-yaw))<.28)&&attackReady(target,clear);
 }
 function supportTarget(target){
  if(!restore||(tracksEquipment&&!equipmentId)||!combat.alive()||active||stats.current('mana')<restore.plan.cost.mana)return target;
  const corpse=resolver.corpses(profile.id,{x:p.x,y:p.y+contactHeight,z:p.z}).find(c=>registry.getCapability(c.id,'combat')?.team===team&&registry.get(c.id)?.ref.squad===actor.squad);
  return corpse?{...corpse.feet,id:corpse.id,corpse:true}:target;
 }
 function update(dt,t,target,hasTurn=false,mayStart=hasTurn){
  if(!enabled||dt<=0)return;
  cooldown=Math.max(0,cooldown-dt);age+=dt;if(!health.alive())fallen+=dt;
  stats.tick(dt,{manaActive:!!active,staminaActive:!!active});
  let speed=0,turnRate=0,gazeYaw=0;sideStep=0;
  if(reaction)reaction=advanceCombatReaction(reaction,dt,move);
  if(!reaction&&health.alive()&&!rising&&!waiting){
   if(!target||profile.passive){
    if(active&&phase()==='windup')interrupt();
    const destination=patrol??home;
    const dx=destination.x-p.x,dz=destination.z-p.z,distance=Math.hypot(dx,dz);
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
    const clear=canEngage(target),reach=rangeFor(target),press=hasTurn||target.recovering;
    const standOff=press?reach*.85:profile.standby;
    if(mayStart&&hasTurn&&canStartAttack(target,clear)){
     pending={action:actionFor(target),target};
     if(runner.start(pending.action.plan).ok)runner.advance(0);
     pending=null;mode='casting';
    }else if(distance>(press?reach*.9:profile.standby+.2)){
     // Limit the pursuit step to the remaining gap to the desired stand-off.
     const fraction=(distance-standOff)/distance;
     mode='pursuit';speed=steer(dx*fraction,dz*fraction,dt,profile.pursuitSpeed??profile.speed);
    }else{
     mode='guard';
     const radial=Math.max(-.8,Math.min(.65,(distance-standOff)*1.3));
     const tangent=clear&&press?0:detour*.8;
     speed=steer(Math.sin(heading)*radial+Math.cos(heading)*tangent,
                 Math.cos(heading)*radial-Math.sin(heading)*tangent,dt);
    }
   }
  }else if(reaction)mode=health.alive()?'staggered':reaction.settled?'down':'falling';
  else if(rising)mode='rising';else if(waiting)mode='dormant';
  if(speed===0)moveHeading=null;
  visibleSpeed+=(speed-visibleSpeed)*(1-Math.exp(-12*dt));
  actor.speed=visibleSpeed;
  if(reaction?.settled){
   gear.setVisible(false);gear.idle(dt);
   if(dissolve&&ashTime<ashDuration){
    if(!ashTime)onAsh(actor);
    ashTime=Math.min(ashDuration,ashTime+dt);
    dissolve.set(1-ashTime/ashDuration);
   }
   if(!rewardSettled)rewardSettled=onDefeat?.(api)!==false;
   return;
  }
  if(reaction){
   advanceTurn(reactionTurn,nearestTurn(reactionTurn.angle,reaction.yaw),dt,combatTurn);
   yaw=reactionTurn.angle;
  }
  actor.group.rotation.y=yaw;
  actor.animate(dt,t,{turnRate,gazeYaw,sideStep});
  if(waiting){
   actor.pose({pelvis:[-88,0,12],waist:[25,12],head:[-28,0,14],thigh_left:[50],thigh_right:[65],shin_left:[80],shin_right:[71],upper_arm_left:[-34],upper_arm_right:[-42]});
   if(actor.supportPoints){
    const point=new T.Vector3();
    actor.group.updateMatrixWorld(true);
    const low=Math.min(...actor.supportPoints().map(([mesh,v])=>point.copy(v).applyMatrix4(mesh.matrixWorld).y));
    actor.B.pelvis.position.y+=p.y-low+.02;
   }
   gear.idle(dt);return;
  }
  if(poseCombatReaction(T,actor,reaction,solveFoot,{groundSurface:ground})){gear.idle(dt);return;}
  if(!active){
   // Keep the live gait or pivot underneath the authored weapon grip.
   if(!tracksEquipment||equipmentId)applyGestureTargets(T,actor,sampleStance(age),stance,solveFoot,{locomotion:mode==='guard'?.93:1});
   if(rising){
    rising.age+=dt;const u=Math.min(1,rising.age/.82);
    blendGesturePose(actor,rising.from,1-u*u*(3-2*u));
    if(u===1)rising=null;
   }
   if(profile.passive&&actor.restStance&&!rising)actor.restStance();
   actor.setAllegiance?.(team);
   gear.idle(dt);return;
  }
  const {record,sample}=active.action;
  const previous=active.time,time=Math.min(record.duration,previous+gear.advance(dt));
  active.time=time;
  const gait=captureGesturePose(actor);
  const frame=sample(time);
  applyGestureTargets(T,actor,actor.shapeAttack?.(frame,active.action,time)??frame,record,solveFoot);
  blendGesturePose(actor,active.from,Math.max(0,1-time/.16));
  blendGesturePose(actor,gait,Math.max(0,1-(record.duration-time)/.18));
  actor.group.updateWorldMatrix(true,true);gear.update(time,dt);
  if(active.action.melee&&motionContactActive(record,previous,time,gear.impactTime))contact({kind:'melee',record,castToken:active.castToken,origin:p,forward:active.forward});
  if(time>=record.duration){gear.finish();runner.advance(record.duration);active=null;}
 }
 const api={
  profile,actor,combat,stats,update,attackReady,canStartAttack,supportTarget,reactivate,
  beginTurn(){turnSpent=false;},
  setPatrol(point){patrol=point;},
  get turnSpent(){return turnSpent;},get mode(){return mode;},
  get reaction(){return reaction;},get phase(){return phase();},get casting(){return active&&phase()!=='recovery'?(active.action.id==='wand.reassemble'?'유골 재조립':profile.title??profile.name):null;},
  get fallen(){return fallen;},get raised(){return raised;},get equipment(){return equipment;},get equipmentId(){return equipmentId;},
  canEquip(def){return def?.model===weapon&&def.preferredSlot===(weapon==='bow'?'left':'right');},
  setDormant(value){
   if(waiting===value||!health.alive()||reaction)return;
   waiting=value;interrupt();
   if(!value){rising={from:captureGesturePose(actor),age:0};cooldown=.86;}
   if(equipment)equipment.visible=!value;
  },
  getState(){
   const pose={x:p.x,y:p.y,z:p.z,yaw};
   return {hp:health.health(),team,raised,death:health.alive()?null:{...pose,ashed:ashTime>0},
    ...(team==='player'&&health.alive()&&{allyPosition:pose})};
  },
  setState(state){
   if(!state||!Number.isFinite(state.hp))return;
   team=state.team==='player'?'player':originalTeam;
   savedAllyPosition=team==='player'?state.allyPosition:null;
   raised=state.raised===1?1:0;savedDeath=state.death;
   stats.reset();stats.applyHealth(Math.max(0,state.hp)-stats.maximum('health'));
   if(enabled){placeSavedAlly();placeSavedDeath();}
  },
  setEquipment(id){
   if(id===equipmentId)return;
   interrupt();unmountEquipment();equipmentId=id;if(enabled)mountEquipment();
   if(equipment)equipment.visible=!waiting;
  },
  resume(){this.start(true);},
  start(preserve=false){
   if(enabled)this.leave();
   p.set(home.x,ground(home.x,home.z),home.z);
   actor.group.rotation.y=yaw=home.yaw;actor.group.visible=enabled=true;age=visibleSpeed=ashTime=0;rewardSettled=false;moveHeading=null;mode='idle';reaction=null;turnSpent=false;waiting=false;rising=null;
   if(!preserve){stats.reset();team=originalTeam;raised=fallen=0;savedDeath=savedAllyPosition=null;}
   cooldown=profile.opening??0;
   mountEquipment();
   gear=createGestureProps(T,actor,stance,{persistent:true,quality:1,actualWeapon:makeEquipment?()=>equipment:undefined,getGround:point=>ground(point.x,point.z,point.y)});gear.setVisible(!tracksEquipment&&!equipment);
   placeSavedAlly();placeSavedDeath();
  },
  leave(){
   interrupt();contact.reset();gear?.dispose();gear=null;dissolve?.dispose();enabled=actor.group.visible=false;reaction=null;
   unmountEquipment();
  }
 };
 function unmountEquipment(){
  if(equipment){equipment.removeFromParent();equipment.geometry.dispose();equipment=null;}
 }
 function mountEquipment(){
  equipment=equipmentId?makeEquipment?.(equipmentId):null;
  if(!equipment)return;
  const hand=weapon==='bow'?'left':'right';
  actor.B['hand_'+hand].add(mountWeapon(T,actor,hand,equipment));
 }
 function placeSavedAlly(){
  if(!health.alive()||!savedAllyPosition||![savedAllyPosition.x,savedAllyPosition.y,savedAllyPosition.z,savedAllyPosition.yaw].every(Number.isFinite))return;
  p.set(savedAllyPosition.x,savedAllyPosition.y,savedAllyPosition.z);
  actor.group.rotation.y=yaw=savedAllyPosition.yaw;
 }
 function placeSavedDeath(){
  if(health.alive())return;
  if(savedDeath&&[savedDeath.x,savedDeath.y,savedDeath.z,savedDeath.yaw].every(Number.isFinite)){
   p.set(savedDeath.x,savedDeath.y,savedDeath.z);
   actor.group.rotation.y=yaw=savedDeath.yaw;
  }
  reaction=startCombatReaction({reaction:'fatal',origin:{x:p.x,y:p.y,z:p.z}},p,yaw,weapon);
  reaction.age=reaction.maxAge;mode='down';
  actor.animate(0,0);
  poseCombatReaction(T,actor,reaction,solveFoot,{groundSurface:ground});
  if(dissolve&&savedDeath?.ashed){ashTime=ashDuration;dissolve.set(0);}
 }
 return api;
}

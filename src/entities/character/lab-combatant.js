import {createAuthoredContactHandler,createLabActionPlan} from '../../core/combat-actions.js';
import {createCombatHealth} from '../../core/combat-resolver.js';
import {createEntityStats} from '../../core/entity-stats.js';
import {skillFragments} from '../../core/skill-fragments.js';
import {createResourceActionRunner} from '../../core/skill-runner.js';
import {createGestureProps} from './gesture-props.js';
import {applyGestureTargets,gestureRigMetrics} from './gesture-retarget.js';
import {advanceCombatReaction,poseCombatReaction,startCombatReaction} from './combat-reaction.js';

export const labOpponents=Object.freeze([
 Object.freeze({id:'motion-lab:rust-warden',name:'녹슨 파수꾼',title:'지반 파쇄',abilityId:'rust-warden.earthbreak',gender:'male',x:12.2,z:7.7,
  fragment:'greatsword.gslam',mana:10,nature:'burst',basePower:16,reach:2.1,attackRange:1.75,speed:1.85,health:78,cooldown:1.0,opening:.7}),
 Object.freeze({id:'motion-lab:storm-weaver',name:'잔뢰술사',title:'잔뢰 낙인',abilityId:'storm-weaver.thunderbrand',gender:'female',x:13.7,z:9.2,
  fragment:'wand.thunder',mana:10,nature:'conduction',basePower:10,reach:1.5,attackRange:4.1,speed:1.4,health:62,cooldown:1.65,opening:1.7})
]);

export function createLabCombatant({T,profile,actor,registry,motions,resolver,solveFoot,neutralRoom,ground,canOccupy}){
 const fragment=skillFragments.get(profile.fragment),weapon=fragment.weaponTypes[0];
 const record=motions.get(fragment.motionId),stance=motions.get('claude.stance.'+weapon);
 const metrics=gestureRigMetrics(T,actor),sample=motions.sample(record.id,metrics),sampleStance=motions.sample(stance.id,metrics);
 const plan=createLabActionPlan(record,{mana:profile.mana,nature:profile.nature});
 const p=actor.group.position;
 const stats=createEntityStats({profile:{maxOverrides:{health:profile.health,mana:40},delays:{mana:.4,stamina:.6,health:null},rates:{mana:12,stamina:18}}});
 const health=createCombatHealth({stats,onChange:(_hp,_before,hit)=>{
  if(!hit)return;
  reaction=startCombatReaction(hit,p,actor.group.rotation.y,weapon);interrupt();
 }});
 const combat={...health,team:'opponents',body:()=>({x:p.x,y:p.y,z:p.z,radius:.33,height:1.65}),alive:()=>enabled&&health.alive()};
 const contact=createAuthoredContactHandler({resolver,sourceId:profile.id,abilityId:profile.abilityId,authority:()=>({key:profile.fragment,basePower:profile.basePower,reach:profile.reach})});
 let gear,enabled=false,cooldown=0,age=0,active=null,reaction=null;
 const runner=createResourceActionRunner({stats,onStep(step,_i,receipt){
  const castToken={},yaw=actor.group.rotation.y,forward={x:Math.sin(yaw),y:0,z:Math.cos(yaw)};
  const aim=contact({kind:'begin',record,castToken,receipt,actionId:step.action,origin:{x:p.x,y:p.y+.85,z:p.z},forward});
  if(!aim)return;
  gear.begin(record,{aim,mana:.5+step.mana/25,nature:step.nature,onCombatQuery:query=>contact({...query,record,castToken})});
  active={time:0};cooldown=profile.cooldown;
 }});
 function interrupt(){
  if(active)gear.finish();
  active=null;runner.cancel();cooldown=Math.max(cooldown,.4);
 }
 function move(dx,dz,blockedByActors=false){
  const x=p.x+dx,z=p.z+dz,y=ground(x,z);
  if(!neutralRoom(x,z)||Math.abs(y-p.y)>.25||!canOccupy(p,{x,y,z}))return false;
  if(blockedByActors&&registry.list({region:'motion-lab',capability:'combat'}).some(entity=>{
   const cap=registry.getCapability(entity.id,'combat'),body=cap.body();
   return entity.id!==profile.id&&cap.alive()&&Math.abs(body.y-y)<.8&&Math.hypot(body.x-x,body.z-z)<body.radius+.37;
  }))return false;
  p.set(x,y,z);return true;
 }
 function update(dt,t,target){
  if(!enabled)return;
  cooldown=Math.max(0,cooldown-dt);age+=dt;
  stats.tick(dt,{manaActive:!!active,staminaActive:!!active});
  let speed=0;
  if(reaction)reaction=advanceCombatReaction(reaction,dt,move);
  if(!reaction&&!active&&health.alive()&&target&&neutralRoom(target.x,target.z)){
   const dx=target.x-p.x,dz=target.z-p.z,distance=Math.hypot(dx,dz);
   actor.group.rotation.y=Math.atan2(dx,dz);
   if(distance>profile.attackRange&&distance>.001){
    speed=profile.speed;
    if(!move(dx/distance*speed*dt,dz/distance*speed*dt,true))speed=0;
   }else if(!cooldown&&Math.abs(target.y-p.y)<1.2&&canOccupy(p,target)&&runner.start(plan).ok){
    runner.advance(0);
   }
  }
  actor.speed=speed;actor.animate(dt,t);
  if(poseCombatReaction(T,actor,reaction,solveFoot)){gear.idle(dt);return;}
  if(!active){
   if(speed===0)applyGestureTargets(T,actor,sampleStance(age),stance,solveFoot);
   gear.idle(dt);return;
  }
  const delta=gear.advance(dt),time=Math.min(record.duration,active.time+delta);
  active.time=time;
  applyGestureTargets(T,actor,sample(time),record,solveFoot);
  actor.group.updateWorldMatrix(true,true);gear.update(time,dt);
  if(time>=record.duration){gear.finish();runner.advance(record.duration);active=null;}
 }
 return {
  profile,actor,combat,stats,update,get reaction(){return reaction;},get casting(){return active?profile.title:null;},
  start(){
   if(enabled)this.leave();
   p.set(profile.x,ground(profile.x,profile.z),profile.z);
   actor.group.rotation.y=-Math.PI/2;actor.group.visible=enabled=true;age=0;reaction=null;stats.reset();cooldown=profile.opening;
   gear=createGestureProps(T,actor,stance,{persistent:true,quality:1});gear.setVisible(true);
  },
  leave(){interrupt();contact.reset();gear?.dispose();gear=null;enabled=actor.group.visible=false;reaction=null;}
 };
}

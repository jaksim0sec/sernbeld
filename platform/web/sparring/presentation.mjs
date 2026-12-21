import {byKey,records,rootCurve,hz,natures} from './session.mjs';
import {createGestureRegistry} from '../../../src/entities/character/gesture-registry.js';
import {createGestureProps} from '../../../src/entities/character/gesture-props.js';
import {poseAuthoredGesture} from '../../../src/entities/character/gesture-lab.js';
import {startCombatReaction,poseCombatReaction} from '../../../src/entities/character/combat-reaction.js';
import {applyGestureTargets,captureGesturePose} from '../../../src/entities/character/gesture-retarget.js';
import {maktwoAttackPose,maktwoAttackSpec} from '../../../src/entities/character/attack-pose.js';
import {motionRecoveryStart} from '../../../src/core/skill-fragments.js';

const motions=createGestureRegistry([...records.values()]);
export function thrustPose(s,w,hand='right'){
 const move=byKey[s.id];
 if(!move||move.record)return null;
 const customVisual=move.id==='thrust',dur=customVisual?.36:1.15/2.2,spec=maktwoAttackSpec(w,dur);
 const t=customVisual?Math.max(0,s.time-move.release+spec.windup+spec.swing*.35):s.time;
 return maktwoAttackPose({customVisual,hand,spec,dur,t,aimYaw:Math.atan2(-s.fx,-s.fz)});
}
export function createCombatView(T,actor,solveFoot,camera,floor){
 let gear,key,cast,reaction,stance,previous,clock=0;
 function clear(){gear?.dispose();gear=cast=reaction=stance=key=previous=null;}
 function draw(s,dt,w,actual=null,walking=false){
  const g=actor.group,move=byKey[s.id],record=move?.record;
  const identity=actual??w;
  if(identity!==key){
   clear();key=identity;
   const r=motions.get('claude.stance.'+w);
   stance={record:r,sample:motions.sample(r.id)};
   gear=createGestureProps(T,actor,r,{quality:2,mana:1,persistent:true,getOrigin:()=>g.position,
    getGround:p=>floor(p.x,p.z,p.y),getCamera:()=>camera,...(actual?{actualWeapon:()=>actual}:{})});
  }
  clock+=dt;
  if(!actual&&!thrustPose(s,w)&&!s.stage)applyGestureTargets(T,actor,stance.sample(clock),stance.record,solveFoot,{upperBodyOnly:walking});
  const start=record&&(!cast||cast.record!==record||s.time<cast.elapsed||cast.remaining!==s.remaining);
  if(cast&&(!record||start)){gear.finish();cast=null;}
  if(start){
   const [x,z]=record.referenceEnd,curve=rootCurve(record);
   cast={record,curve,root:curve.length?{x,z}:null,sampler:motions.sample(record.id),elapsed:0,
    remaining:s.remaining,from:previous??captureGesturePose(actor),paid:true,speed:1,
    fade:Math.min(.22,move.active[0][0]*.8)||.22,recovery:motionRecoveryStart(record)};
   const ground=floor(s.tx,s.tz,g.position.y)??g.position.y;
   gear.begin(record,{mana:s.paid?Math.min(3,.5+s.paid/25):0,neutral:!s.paid,nature:natures[s.nature],quality:s.paid?2:0,
    aim:{forward:{x:s.fx,y:0,z:s.fz},feet:{x:s.tx,y:ground,z:s.tz},place:p=>({...p,y:(floor(p.x,p.z,g.position.y)??p.y)+.025})}});
  }
  if(cast){
   cast.elapsed=s.time;
   if(cast.root)cast.root.progress=cast.curve[Math.min(cast.curve.length-1,Math.round(s.time*hz))];
   poseAuthoredGesture(T,actor,cast,solveFoot,captureGesturePose(actor),s.time,record.duration,s.remaining>1);
   g.updateMatrixWorld(true);gear.update(s.time,dt);
  }else gear.idle(dt);
  if(actual&&gear.weapon)gear.weapon.visible=false;
  const type=['','hit','heavy','blast','fatal'][s.stage]||(s.stun?'stun':'');
  if(type){
   if(!reaction||reaction.hit.reaction!==type||s.age<reaction.age){
    reaction=startCombatReaction({reaction:type,origin:{x:s.x-s.awayX,z:s.z-s.awayZ}},s,Math.atan2(s.fx,s.fz),w,motions);
    reaction.from=previous;
   }
   reaction.age=s.stun&&!s.stage?reaction.age+dt:s.age;
   g.rotation.y=reaction.yaw;
   poseCombatReaction(T,actor,reaction,solveFoot,{groundSurface:floor});
  }else reaction=null;
  previous=captureGesturePose(actor);
 }
 return {draw,clear};
}

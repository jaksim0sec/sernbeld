import {loadGestureRegistry} from './gesture-registry.js';
import {applyGestureTargets,blendGesturePose,captureGesturePose,gestureRigMetrics} from './gesture-retarget.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
let registry;
export async function loadCombatReactions(){
 return registry=await loadGestureRegistry();
}

export function startCombatReaction(hit,position,yaw,weapon='none'){
 const {reaction}=hit;
 if(!reaction)return null;
 const dx=hit.origin.x-position.x,dz=hit.origin.z-position.z;
 const distance=Math.hypot(dx,dz),sourceYaw=distance>.001?Math.atan2(dx,dz):yaw;
 const launch=reaction==='blast'||reaction==='fatal';
 const type=launch?'blast':reaction;
 const front=Math.cos(sourceYaw-yaw),side=Math.sin(sourceYaw-yaw);
 const direction=launch?'front':Math.abs(front)>=Math.abs(side)?front>=0?'front':'back':side>=0?'left':'right';
 const prefix='claude.reaction.'+type+'.'+direction+'.';
 const record=registry?.get(prefix+weapon)??registry?.get(prefix+'none');
 const fatal=reaction==='fatal';
 const maxAge=fatal?(record?.referencePhases?.find(p=>p[2]==='Down')?.[1]??1.5):(record?.duration??.65);
 return {hit,record,fatal,age:0,maxAge,yaw:launch?sourceYaw:yaw,dx:-Math.sin(sourceYaw),dz:-Math.cos(sourceYaw),
  shove:launch?1.62:reaction==='heavy'?.32:0,shoveTime:launch?.74:.5,lock:launch?maxAge:reaction==='heavy'?.5:.16};
}

export const reactionLocked=reaction=>!!reaction&&(reaction.fatal||reaction.age<reaction.lock);

export function advanceCombatReaction(reaction,dt,move){
 if(!reaction)return null;
 const age=Math.min(reaction.maxAge,reaction.age+dt);
 const progress=t=>smooth(t/reaction.shoveTime);
 const step=reaction.shove*(progress(age)-progress(reaction.age));
 if(step>0)move?.(reaction.dx*step,reaction.dz*step);
 reaction.age=age;
 return age<reaction.maxAge||reaction.fatal?reaction:null;
}

export function poseCombatReaction(T,actor,reaction,solveFoot,{first=false}={}){
 if(!reaction?.record)return false;
 const {record,age,maxAge,fatal,shove,yaw}=reaction;
 if(reaction.actor!==actor){
  reaction.actor=actor;
  reaction.sample=registry.sample(record.id,gestureRigMetrics(T,actor));
  reaction.from=captureGesturePose(actor);
 }
 const base=captureGesturePose(actor);
 if(!first)actor.group.rotation.y=yaw;
 const frame=reaction.sample(age);
 if(shove){
  // Horizontal travel belongs to swept world movement. Retain the clip's
  // airborne height, limb targets, landing and get-up.
  const x=frame.hip[0],z=frame.hip[2];
  for(const key of ['hip','lf','rf']){frame[key][0]-=x;frame[key][2]-=z;}
 }
 applyGestureTargets(T,actor,frame,record,solveFoot);
 blendGesturePose(actor,reaction.from,1-smooth(age/.06));
 if(!fatal)blendGesturePose(actor,base,smooth((age-(maxAge-.18))/.18));
 actor.group.updateWorldMatrix(true,true);
 return true;
}

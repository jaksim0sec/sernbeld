import {loadGestureRegistry} from './gesture-registry.js';
import {applyGestureTargets,blendGesturePose,captureGesturePose,gestureRigMetrics} from './gesture-retarget.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
let registry;
export async function loadCombatReactions(){
 return registry=await loadGestureRegistry();
}

export function startCombatReaction(hit,position,yaw,weapon='none',motions=registry){
 const {reaction}=hit;
 if(!reaction)return null;
 const dx=hit.origin.x-position.x,dz=hit.origin.z-position.z;
 const distance=Math.hypot(dx,dz),sourceYaw=distance>.001?Math.atan2(dx,dz):yaw;
 const launch=reaction==='blast'||reaction==='fatal';
 const type=launch?'blast':reaction;
 const front=Math.cos(sourceYaw-yaw),side=Math.sin(sourceYaw-yaw);
 const direction=launch?'front':Math.abs(front)>=Math.abs(side)?front>=0?'front':'back':side>=0?'left':'right';
 const prefix='claude.reaction.'+type+'.'+direction+'.';
 const record=motions?.get(prefix+weapon)??motions?.get(prefix+'none');
 const fatal=reaction==='fatal';
 const down=record?.referencePhases?.find(p=>p[2]==='Down');
 const landingAge=down?.[0]??.62,downEnd=down?.[1]??1.5;
 const maxAge=fatal?downEnd:(record?.duration??.65);
 return {motions,hit,record,fatal,launch,landingAge,downEnd,settled:false,age:0,maxAge,yaw:launch?sourceYaw:yaw,dx:-Math.sin(sourceYaw),dz:-Math.cos(sourceYaw),
  shove:launch?1.62:reaction==='heavy'?.32:0,shoveTime:launch?.74:.5,lock:launch?maxAge:reaction==='heavy'?.5:.16};
}

export const interruptsPlayerCast=hit=>hit?.reaction==='blast'||hit?.reaction==='fatal';
export const reactionLocked=reaction=>!!reaction&&(reaction.fatal||reaction.age<reaction.lock);
const reactionStrength={hit:1,heavy:2,blast:3,fatal:4};
export const canReplaceCombatReaction=(current,hit)=>!current||reactionStrength[hit.reaction]>reactionStrength[current.hit.reaction];

export function advanceCombatReaction(reaction,dt,move,{grounded=true}={}){
 if(!reaction)return null;
 reaction.grounded=grounded;
 const ageLimit=reaction.launch&&!grounded?reaction.landingAge:reaction.maxAge;
 const age=Math.max(reaction.age,Math.min(ageLimit,reaction.age+dt));
 const progress=t=>smooth(t/reaction.shoveTime);
 const step=reaction.shove*(progress(age)-progress(reaction.age));
 if(step>0)move?.(reaction.dx*step,reaction.dz*step);
 reaction.age=age;
 return age<reaction.maxAge||reaction.fatal?reaction:null;
}

function restOnSurface(T,actor,groundSurface,clearance){
 const {mesh,group}=actor,point=new T.Vector3(),floors=new Map();
 group.updateMatrixWorld(true);
 const base=group.position.y;
 let correction=-Infinity;
 // Use the actual skinned body so female and male rigs, head and shoulder
 // thickness, and body proportions all agree with the contact pose.
 function* samples(){
  if(actor.supportPoints){
   for(const [part,p] of actor.supportPoints())yield point.copy(p).applyMatrix4(part.matrixWorld);
   return;
  }
  const count=mesh.geometry.attributes.position.count,step=Math.max(1,Math.floor(count/650));
  for(let i=0;i<count;i+=step)yield mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
 }
 for(const point of samples()){
  let floor=base;
  if(groundSurface){
   const key=Math.round(point.x*5)+','+Math.round(point.z*5);
   if(!floors.has(key))floors.set(key,groundSurface(point.x,point.z,base));
   const surface=floors.get(key);
   if(Number.isFinite(surface)&&surface>=base-.35&&surface<=base+.3)floor=surface;
  }
  correction=Math.max(correction,floor-point.y);
 }
 return Number.isFinite(correction)?correction+clearance:0;
}

function poseLaunch(T,actor,reaction,frame,groundSurface){
 const {age,landingAge,downEnd}=reaction;
 const p=clamp((age-.065)/(landingAge-.065));
 const landed=smooth((age-landingAge)/.25);
 const bounce=.045*Math.sin(Math.PI*landed);
 const fold=(1-landed)*Math.sin(Math.PI*p);
 // The airborne and downed legs are FK under the same pelvis. Standing
 // foot-target IK would pull the ankles back toward the lowered hip.
 actor.pose({
  waist:[-3],ribcage:[-4],neck:[3],head:[-4,-3],
  upper_arm_left:[-12+43*fold,20],upper_arm_right:[-9+39*fold,25],
  forearm_left:[5+36*fold],forearm_right:[8+39*fold],
  thigh_left:[9+18*fold,5],thigh_right:[15+15*fold,10],
  shin_left:[10+31*fold],shin_right:[21+27*fold],
  foot_left:[-2],foot_right:[3]
 });
 const pelvis=actor.B.pelvis,scale=actor.units*actor.group.scale.y;
 pelvis.position.copy(actor.rest.pelvis);
 pelvis.quaternion.setFromEuler(new T.Euler(
  Math.max(-Math.PI/2,Math.min(.12,frame.pel[0]*Math.PI/180)),0,.035*smooth(p),'YXZ'));
 blendGesturePose(actor,reaction.from,1-smooth(age/.09));
 const clearance=(reaction.grounded===false?0:.32*Math.sin(p*Math.PI))+bounce+.008;
 const support=restOnSurface(T,actor,groundSurface,clearance);
 pelvis.position.y+=support/scale*smooth(age/.09);
 actor.group.updateMatrixWorld(true);
 if(age>=Math.min(downEnd,landingAge+.3))reaction.downPose=captureGesturePose(actor);
}

export function poseCombatReaction(T,actor,reaction,solveFoot,{groundSurface}={}){
 if(!reaction?.record)return false;
 const {record,age,maxAge,fatal,shove,launch,downEnd}=reaction;
 if(reaction.actor!==actor){
  reaction.actor=actor;reaction.downPose=null;
  reaction.sample=(reaction.motions??registry).sample(record.id,gestureRigMetrics(T,actor));
  if(reaction.from?.actor!==actor)reaction.from=captureGesturePose(actor);
 }
 if(launch&&age<=downEnd){
  if(reaction.downPose)blendGesturePose(actor,reaction.downPose,1);
  else poseLaunch(T,actor,reaction,reaction.sample(age),groundSurface);
  if(fatal&&age>=maxAge)reaction.settled=true;
  actor.group.updateMatrixWorld(true);
  return true;
 }
 const base=captureGesturePose(actor),frame=reaction.sample(age);
 if(shove){
  // Horizontal travel belongs to swept movement, not the visual hips.
  const x=frame.hip[0],z=frame.hip[2];
  for(const key of ['hip','lf','rf']){frame[key][0]-=x;frame[key][2]-=z;}
 }
 applyGestureTargets(T,actor,frame,record,solveFoot);
 if(launch)blendGesturePose(actor,reaction.downPose,1-smooth((age-downEnd)/.47));
 else blendGesturePose(actor,reaction.from,1-smooth(age/.06));
 if(!fatal)blendGesturePose(actor,base,smooth((age-(maxAge-.18))/.18));
 actor.group.updateMatrixWorld(true);
 return true;
}

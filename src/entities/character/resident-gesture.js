// NPC visual projection of the existing scheduler and actual world affordance.
// No lab stage, FX, camera, collision, inventory or scheduler ownership.
import {loadResidentGestureRegistry} from './gesture-registry.js';
import {applyGestureTargets,captureGesturePose,blendGesturePose} from './gesture-retarget.js';
import {mountWeapon} from './avatar-motion.js';
import {solveGroundHinge,groundLegDistance} from './studio-integration.js';
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
export function selectResidentGesture({activity,social,contact,speed=0,time=0,seed=0}){
 if(!activity||activity.travel||speed>.15)return null;
 if(social==='speaker')return {id:seed<.5?'claude.social.talk1':'claude.social.talk2',time,kind:'social'};
 if(social==='listener')return {id:seed<.5?'claude.social.clasp':'claude.social.crossed',time,kind:'social'};
 if(activity.phase!=='running')return null;
 if(activity.kind==='work'&&contact?.kind==='work'&&contact.slot==='anvil'){
  const elapsed=Math.max(0,activity.elapsed??0),remaining=activity.remaining??Infinity;
  if(elapsed<.7)return {id:'claude.life.toHammer',time:elapsed,kind:'hammer'};
  if(remaining<.6)return {id:'claude.life.fromHammer',time:.6-remaining,kind:'hammer'};
  return {id:'claude.life.hammer',time:Math.max(0,elapsed-.7),kind:'hammer'};
 }
 if(activity.kind==='rest')return {id:seed<.5?'claude.social.clasp':'claude.social.idle',time,kind:'rest'};
 // No fake hammer/carry/reading for unsupported occupations or missing props.
 return null;
}
function workTools(T,actor){
 if(!T.BoxGeometry||!T.CylinderGeometry)return null;
 const iron=new T.MeshStandardMaterial({color:0x50525a,roughness:.74,metalness:.3}),wood=new T.MeshStandardMaterial({color:0x8a6040,roughness:.9}),dark=new T.MeshStandardMaterial({color:0x34343a,roughness:.84});
 const hammer=new T.Group(),bar=new T.Group(),geometries=[];
 const part=(parent,geometry,material,x,y,z)=>{geometries.push(geometry);const mesh=new T.Mesh(geometry,material);mesh.position.set(x,y,z);parent.add(mesh);return mesh;};
 part(hammer,new T.CylinderGeometry(.011,.013,.34,8),wood,0,.1,0);
 part(hammer,new T.BoxGeometry(.05,.05,.13),iron,0,.27,0);
 const face=part(hammer,new T.BoxGeometry(.055,.055,.02),dark,0,.27,.065);
 part(bar,new T.CylinderGeometry(.008,.008,.42,6),dark,0,.16,0);
 part(bar,new T.BoxGeometry(.03,.14,.014),iron,0,.4,0);
 for(const [side,obj] of [['right',hammer],['left',bar]]){obj.name='resident-smith-'+side;obj.userData.handleY=0;mountWeapon(T,actor,side,obj);actor.B['hand_'+side].add(obj);obj.visible=false;}
 return {face,show(v){hammer.visible=bar.visible=v;},dispose(){hammer.removeFromParent();bar.removeFromParent();for(const g of geometries)g.dispose();iron.dispose();wood.dispose();dark.dispose();}};
}
function footSolver(T,actor,side,target,rotation,pole){
 const hip=actor.B['thigh_'+side],knee=actor.B['shin_'+side],foot=actor.B['foot_'+side];
 const joint=actor.data.bones.find(b=>b.id==='shin_'+side);
 if(!hip||!knee||!foot||joint?.axes?.length!==1)return;
 const scale=actor.units*actor.group.scale.x,upper=knee.position.clone().multiplyScalar(scale),lower=foot.position.clone().multiplyScalar(scale);
 const dir=target.clone().sub(hip.getWorldPosition(new T.Vector3())),len=dir.length();
 if(len<1e-7)return;dir.multiplyScalar(1/len);
 const p=pole.clone().addScaledVector(dir,-pole.dot(dir));if(p.lengthSq()<1e-8)return;p.normalize();
 const axis=joint.axes[0],d=groundLegDistance(upper.length(),lower.length(),len,Math.max(Math.abs(axis.min),Math.abs(axis.max)));
 const result=solveGroundHinge(T,upper,lower,axis,d,knee.quaternion,dir,p);
 if(!result)return;
 hip.quaternion.copy(hip.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(result.hip));
 knee.quaternion.copy(result.knee);
 foot.quaternion.copy(foot.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(rotation));
}
export function createResidentGestureDriver(T,actor){
 let library=null,loading=null,retryAt=0,active=null,age=0,lastPose=null,fade=0,tools=null;
 const samplers=new Map();
 function suspend(){tools?.show(false);active=null;lastPose=null;fade=0;actor.residentGestureStatus=null;}
 function update(dt,t,enabled){
  const input=actor.residentActivity;
  if(!enabled||!input){suspend();return;}
  const social=actor.residentSocial?.mode??'idle',seed=actor.residentSocial?.seed??0;
  const contact=actor.residentWorkContact;
  const selection=selectResidentGesture({activity:input,social,contact,speed:actor.speed,time:t,seed});
  if(!selection){
   tools?.show(false);actor.residentGestureStatus=null;
   if(lastPose&&fade>0){fade=Math.max(0,fade-dt/.2);blendGesturePose(actor,lastPose,smooth(fade));}
   if(!fade){active=null;lastPose=null;}
   return;
  }
  if(!library){
   if(!loading&&t>=retryAt){loading=loadResidentGestureRegistry().then(v=>{library=v;}).catch(()=>{retryAt=t+10;}).finally(()=>{loading=null;});}
   return;
  }
  const record=library.get(selection.id);if(!record){suspend();return;}
  if(active!==selection.id){active=selection.id;age=0;}else age+=dt;
  if(selection.kind==='hammer'&&!tools){tools=workTools(T,actor);if(!tools){suspend();return;}}
  let sample=samplers.get(record.id);if(!sample){sample=library.sample(record.id);samplers.set(record.id,sample);}
  const base=captureGesturePose(actor),root=actor.group.position.clone();
  const motionTime=selection.kind==='hammer'?selection.time:age%(record.duration+.25);
  applyGestureTargets(T,actor,sample(motionTime),record,(...args)=>footSolver(T,...args),{upperBodyOnly:selection.kind!=='hammer'});
  fade=Math.min(1,fade+dt/.22);
  blendGesturePose(actor,base,1-smooth(fade));
  actor.group.updateWorldMatrix(true,true);
  tools?.show(selection.kind==='hammer');
  const tip=selection.kind==='hammer'&&tools?tools.face.getWorldPosition(new T.Vector3()):null;
  actor.residentGestureStatus={clip:record.id,kind:selection.kind,jobId:input.jobId,contactId:selection.kind==='hammer'?contact.id:null,rootDrift:root.distanceTo(actor.group.position),toolVisible:selection.kind==='hammer',tip:tip?.toArray()??null};
  lastPose=captureGesturePose(actor);
 }
 return {update,suspend,dispose(){suspend();tools?.dispose();tools=null;}};
}

// NPC visual projection of the existing scheduler and actual world affordance.
// No lab stage, FX, camera, collision, inventory or scheduler ownership.
import {loadResidentGestureRegistry,loadResidentCargoRegistry} from './gesture-registry.js';
import {applyGestureTargets,captureGesturePose,blendGesturePose,gestureRigMetrics,gesturePalmFrame} from './gesture-retarget.js';
import {mountWeapon} from './avatar-motion.js';
import {solveGroundHinge,groundLegDistance} from './studio-integration.js';
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
export function selectResidentGesture({activity,social,contact,speed=0,time=0,seed=0}){
 if(!activity)return null;
 // The runtime's live ownership projection is the only cargo authority.
 if(activity.travel)return activity.phase==='running'&&['roadside_mugwort','wave_cap_mushroom'].includes(activity.cargo)&&activity.jobId
  ?{id:'claude.carry.walkBox',time,kind:'cargo'}:null;
 if(speed>.15)return null;
 if(social==='speaker')return {id:seed<.5?'claude.social.talk1':'claude.social.talk2',time,kind:'social'};
 if(social==='listener')return {id:seed<.5?'claude.social.clasp':'claude.social.crossed',time,kind:'social'};
 if(activity.phase!=='running')return null;
 if(activity.kind==='work'&&contact?.kind==='work'&&contact.slot==='anvil'){
  const elapsed=Math.max(0,activity.elapsed??0),remaining=activity.remaining??Infinity;
  if(elapsed<.7)return {id:'claude.life.toHammer',time:elapsed,kind:'hammer'};
  if(remaining<.6)return {id:'claude.life.fromHammer',time:.6-remaining,kind:'hammer'};
  return {id:'claude.life.hammer',time:Math.max(0,elapsed-.7),kind:'hammer'};
 }
 if(activity.kind==='rest'&&contact?.kind==='seat'){
  const elapsed=Math.max(0,activity.elapsed??0),remaining=activity.remaining??Infinity;
  if(elapsed<1.5)return {id:'claude.life.sit',time:elapsed,kind:'seat'};
  if(remaining<1.3)return {id:'claude.life.stand',time:1.3-remaining,kind:'seat'};
  return {id:contact.reading?'claude.life.read':'claude.life.seatIdle',time:elapsed-1.5,kind:'seat'};
 }
 if(activity.kind==='rest')return {id:seed<.5?'claude.social.clasp':'claude.social.idle',time,kind:'rest'};
 // No fake hammer/carry/reading for unsupported occupations or missing props.
 return null;
}
// Logical minutes select job phases; repeated source motion plays in real seconds.
// The logical phase is only a deterministic starting offset when materializing.
export function residentClipTime(record,selection,age,phaseOffset=0){
 if(record.loop)return phaseOffset+Math.max(0,age);
 if(selection.kind==='hammer'||selection.kind==='seat')return selection.time;
 return Math.max(0,age)%(record.duration+.25);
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
// The book is a presentation prop, not an inventory item. The stool already
// exists in the world; no second chair or collider is spawned.
function readingBook(T,actor){
 if(!T.BoxGeometry)return null;
 const group=new T.Group(),cover=new T.MeshStandardMaterial({color:0x6b2f3a,roughness:.9}),paper=new T.MeshStandardMaterial({color:0xe6d6b3,roughness:1});
 const geos=[];
 for(const side of [-1,1]){
  const half=new T.Group();half.rotation.y=-side*.22;
  for(const [w,h,d,mat,x,z] of [[.12,.17,.008,cover,side*.062,-.004],[.112,.16,.012,paper,side*.062,.006]]){
   const geom=new T.BoxGeometry(w,h,d);geos.push(geom);const mesh=new T.Mesh(geom,mat);mesh.position.set(x,0,z);half.add(mesh);
  }
  group.add(half);
 }
 actor.group.add(group);group.name='resident-reading-book';group.visible=false;
 return {update(){
  const l=gesturePalmFrame(T,actor,'left'),r=gesturePalmFrame(T,actor,'right');
  const mid=l.position.clone().add(r.position).multiplyScalar(.5);
  const n=new T.Vector3(0,Math.sin(.95),-Math.cos(.95)),right=new T.Vector3(1,0,0),up=new T.Vector3().crossVectors(n,right).normalize();
  group.position.copy(actor.group.worldToLocal(mid)).addScaledVector(n,.02);
  group.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right.negate(),up.negate(),n));group.visible=true;
 },hide(){group.visible=false;},dispose(){group.removeFromParent();for(const g of geos)g.dispose();cover.dispose();paper.dispose();}};
}
// Presentation only: no collider, inventory record or lab stage.
function cargoCrate(T,actor){
 if(!T.BoxGeometry)return null;
 const group=new T.Group(),wood=new T.MeshStandardMaterial({color:0x9f8055,roughness:.94}),edge=new T.MeshStandardMaterial({color:0x695137,roughness:.96});
 const geos=[];
 const part=(w,h,d,mat,x,y,z)=>{const geo=new T.BoxGeometry(w,h,d);geos.push(geo);const mesh=new T.Mesh(geo,mat);mesh.position.set(x,y,z);group.add(mesh);};
 part(.48,.28,.32,wood,0,0,0);
 for(const x of [-.215,.215])for(const z of [-.15,.15])part(.045,.29,.025,edge,x,0,z);
 for(const y of [-.115,.115])for(const z of [-.163,.163])part(.48,.038,.018,edge,0,y,z);
 actor.group.add(group);group.name='resident-owned-cargo';group.visible=false;
 return {update(){
  const left=actor.group.worldToLocal(gesturePalmFrame(T,actor,'left').position),right=actor.group.worldToLocal(gesturePalmFrame(T,actor,'right').position);
  const axis=left.clone().sub(right),width=axis.length();
  if(!Number.isFinite(width)||width<.28||width>.66||Math.abs(axis.x)<.12||Math.abs(axis.y)>.14){group.visible=false;return false;}
  if(axis.x<0)axis.negate();
  axis.y=0;axis.normalize();
  const up=new T.Vector3(0,1,0),forward=new T.Vector3().crossVectors(axis,up).normalize();
  group.position.copy(left).lerp(right,.5);
  group.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(axis,up,forward));
  group.scale.x=width/.48;group.visible=true;return true;
 },hide(){group.visible=false;},dispose(){group.removeFromParent();for(const g of geos)g.dispose();wood.dispose();edge.dispose();}};
}
export function createResidentGestureDriver(T,actor){
 let active=null,startedAt=0,phaseOffset=0,lastPose=null,fade=0,tools=null,book=null,crate=null;
 const libraries={life:{value:null,pending:null,retryAt:0},cargo:{value:null,pending:null,retryAt:0}};
 const samplers=new Map();
 function suspend(){tools?.show(false);book?.hide();crate?.hide();active=null;lastPose=null;fade=0;actor.residentGestureStatus=null;}
 function update(dt,t,enabled){
  const input=actor.residentActivity;
  if(!enabled||!input){suspend();return;}
  const social=actor.residentSocial?.mode??'idle',seed=actor.residentSocial?.seed??0;
  const contact=actor.residentWorkContact;
  const selection=selectResidentGesture({activity:input,social,contact,speed:actor.speed,time:t,seed});
  if(selection?.kind!=='cargo'){
   crate?.hide();
   if(active?.startsWith('claude.carry.'))suspend();
  }
  if(!selection){
   // A full-body seated/working pose must never bleed into live gait.
   if(input.travel||actor.speed>.15){suspend();return;}
   tools?.show(false);book?.hide();actor.residentGestureStatus=null;
   if(lastPose&&fade>0){fade=Math.max(0,fade-dt/.2);blendGesturePose(actor,lastPose,smooth(fade));}
   if(!fade){active=null;lastPose=null;}
   return;
  }
  const carrying=selection.kind==='cargo',slot=libraries[carrying?'cargo':'life'];
  if(!slot.value){
   suspend();
   if(!slot.pending&&t>=slot.retryAt){slot.pending=(carrying?loadResidentCargoRegistry():loadResidentGestureRegistry()).then(v=>{slot.value=v;}).catch(()=>{slot.retryAt=t+10;}).finally(()=>{slot.pending=null;});}
   return;
  }
  const library=slot.value,record=library.get(selection.id);if(!record){suspend();return;}
  const activation=[selection.id,input.jobId??'',contact?.id??'',social].join('|');
  if(active!==activation){
   active=activation;startedAt=t;
   phaseOffset=record.loop&&(selection.kind==='hammer'||selection.kind==='seat')?Math.max(0,selection.time):0;
  }
  const age=Math.max(0,t-startedAt);
  if(selection.kind==='hammer'&&!tools){tools=workTools(T,actor);if(!tools){suspend();return;}}
  const seated=selection.kind==='seat',scale=actor.group.scale.x,seatHeight=seated?(contact.contact[1]-actor.group.position.y)/scale:null;
  // Reject unsupported seat heights or an approach offset too large for the
  // measured rig. The safe standing base remains authoritative on failure.
  const seatDistance=seated?Math.hypot(contact.contact[0]-actor.group.position.x,contact.contact[2]-actor.group.position.z)/scale:0;
  if(seated&&(!Number.isFinite(seatHeight)||seatHeight<.30||seatHeight>.66||seatDistance<.3||seatDistance>.92)){suspend();return;}
  const key=seated?record.id+'@'+contact.id+':'+seatHeight.toFixed(3):record.id;
  let sample=samplers.get(key);
  if(!sample){sample=library.sample(record.id,seated?{...gestureRigMetrics(T,actor),seatHeight}:{});samplers.set(key,sample);}
  const base=captureGesturePose(actor),root=actor.group.position.clone();
  const motionTime=residentClipTime(record,selection,age,phaseOffset);
  const channels=sample(motionTime);
  if(seated){
   // The chair's top is fixed world geometry. Translate the seated pelvis and
   // both foot targets relative to the validated standing approach, not root.
   const weight=clamp(-channels.hip[2]/.23),shift=(seatDistance-.23)*weight;
   channels.hip[2]-=shift;channels.lf[2]-=shift;channels.rf[2]-=shift;
  }
  applyGestureTargets(T,actor,channels,record,(...args)=>footSolver(T,...args),{upperBodyOnly:selection.kind!=='hammer'&&!seated});
  fade=Math.min(1,fade+dt/.22);
  blendGesturePose(actor,base,1-smooth(fade));
  actor.group.updateWorldMatrix(true,true);
  tools?.show(selection.kind==='hammer');
  if(record.id==='claude.life.read'){book??=readingBook(T,actor);book?.update();}else book?.hide();
  const tip=selection.kind==='hammer'&&tools?tools.face.getWorldPosition(new T.Vector3()):null;
  let cargoVisible=false;
  if(carrying){crate??=cargoCrate(T,actor);cargoVisible=crate?.update()??false;}else crate?.hide();
  actor.residentGestureStatus={clip:record.id,kind:selection.kind,cargoVisible,jobId:input.jobId,contactId:selection.kind==='hammer'||seated?contact.id:null,rootDrift:root.distanceTo(actor.group.position),toolVisible:selection.kind==='hammer',bookVisible:record.id==='claude.life.read'&&!!book,tip:tip?.toArray()??null,seatHip:seated?actor.B.pelvis.getWorldPosition(new T.Vector3()).toArray():null};
  lastPose=captureGesturePose(actor);
 }
 return {update,suspend,dispose(){suspend();tools?.dispose();book?.dispose();crate?.dispose();tools=book=crate=null;}};
}

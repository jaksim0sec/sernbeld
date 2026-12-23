import {equipmentModels} from './render/equipment.mjs';
// Reuse the approved browser presentation modules, not a new model or
// invented motion driver. C++ remains the only position/gameplay authority.
import {loadStudioSource,loadStudioLod} from './src/entities/character/studio-source.js';
import {createStudioGeometry} from './src/entities/character/studio-geometry.js';
import {createStudioModel} from './src/entities/character/studio-model.js';
import {normalizeStudioCharacter} from './src/entities/character/appearance.js';
import {createStandingPose} from './src/entities/character/standing-pose.js';
import {prepareUniform,wearUniform} from './src/entities/character/clothing/registry.js';
import {traversalBase,mantleVisualY} from './traversal-pose.mjs';
import {createSourcePose} from './source-pose.mjs';
import {animatePlayer,poseSurfaceHand,fitSurfaceHandReach,mountWeapon,armTargets,poseGrip} from './src/entities/character/avatar-motion.js';
import {createTrainingPresentation} from './src/entities/character/training-weapons.js';
import {createWeaponDefinitions,weaponAssets} from './src/entities/character/eastern-arms.js';
import {createWorn,slung} from './src/entities/character/worn-arms.js';
import {createSerneldItems,serneldWeaponAssets} from './src/core/serneld-content.js';
import {createCarryPresentation,applyWeaponCarry} from './src/entities/character/weapon-carry.js';
import {createWeaponDissolve} from './src/entities/character/weapon-dissolve.js';

// Geometry is the original calibration carrier; only the approved GLB child
// may be displayed. Ownership and explicit fixture metadata come from C++.
async function openPlayerEquipment(T,actor,host,{Loader,checked}){
 const models=equipmentModels(T);
 const defs={...createWeaponDefinitions(),...createSerneldItems()};
 const load=async url=>new Promise((resolve,reject)=>checked(url).then(r=>r.arrayBuffer()).then(bytes=>new Loader().parse(bytes,'',resolve,reject),reject));
 const training=createTrainingPresentation(T,load,weaponAssets),serneld=createTrainingPresentation(T,load,serneldWeaponAssets);
 const material=new T.MeshBasicMaterial({visible:false});
 const slots=new Map();let key=null,generation=0,draws=0,changes=0,activeDraws=0,activeChanges=0,error=null,pending=Promise.resolve(),disposed=false;
 const remove=entry=>{entry.worn?.dispose();entry.dissolve?.dispose?.();entry.root.removeFromParent();entry.root.geometry.dispose();};
 let loan=null;
 const sync=()=>{
  if(disposed)return pending;
  const rows=loan?[[defs[loan].preferredSlot==='left'?2:1,0,loan,false]]:host.playerEquipment(),next=JSON.stringify(rows);
  if(next===key)return pending;
  key=next;const epoch=++generation;
  for(const entry of slots.values())remove(entry);slots.clear();
  pending=Promise.all(rows.map(async ([slot,record,id,fixture])=>{
   const side=slot===1?'right':'left',def=defs[id],model=def?.model;
   if(!def||!models[model]||!def.asset)throw Error('Unregistered equipped visual '+id);
   const root=new T.Mesh(models[model](),material);
   root.userData.handleY=({sword:-.08,dagger:-.055,greatsword:-.14,bow:0,wand:-.065,hwando:0,jochong:0})[model]??.06;
   root.castShadow=true;
   (serneldWeaponAssets[id]?serneld:training)(root,{...def,id});
   if(!await root.userData.assetReady){root.geometry.dispose();throw Error('Approved equipped GLB unavailable '+id);}
   if(disposed||epoch!==generation){root.geometry.dispose();return;}
   mountWeapon(T,actor,side,root);actor.B['hand_'+side].add(root);
   // What is worn on the body travels with the weapon, from the first frame.
   const worn=slung(model)?await createWorn(T,actor,model,root,load):null;root.userData.worn=worn;
   if(disposed||epoch!==generation){worn?.dispose();root.removeFromParent();root.geometry.dispose();return;}
   const entry={root,worn,id,record,fixture,model,carry:createCarryPresentation(),dissolve:createWeaponDissolve(T,root),active:false};
   root.traverse(o=>{if(o===root||!o.isMesh)return;let last=null;o.onAfterRender=()=>{
    draws++;if(entry.active)activeDraws++;
    const m=o.matrixWorld.elements;
    if(last&&m.some((v,i)=>Math.abs(v-last[i])>1e-6)){changes++;if(entry.active)activeChanges++;}
    last=Array.from(m);
   };});
   slots.set(side,entry);
  })).catch(e=>{if(epoch===generation)error=e;});
  return pending;
 };
 await sync();if(error)throw error;
 const pivot=id=>new T.Vector3(...actor.data.bones.find(b=>b.id===id).pivot).multiplyScalar(actor.units/1428).add(actor.model.position);
 const chest=pivot('upper_arm_left').add(pivot('upper_arm_right')).multiplyScalar(.5);
 return {sync,loan:id=>{loan=id;return sync();},weapon:()=>slots.get('right')??slots.get('left'),flags:()=>Object.fromEntries([...slots].map(([side])=>[side,true])),
  get ids(){return [...slots.values()].map(e=>e.id).sort().join(',');},get draws(){return draws;},get changes(){return changes;},get records(){return [...slots.values()].map(e=>e.record).join(',');},get activeDraws(){return activeDraws;},get activeChanges(){return activeChanges;},get error(){return error;},
  update(state,dt,swing){
   if(error)throw error;
   const speed=Math.hypot(state[5],state[7]),activity=state[12]?'climb':state[10]?'swim':state[11]?'both_hands':null;
   for(const [side,e] of slots){
    e.active=!!swing&&!activity;
    if(e.worn){e.worn.rest();e.worn.ramrod(false);continue;}
    mountWeapon(T,actor,side,e.root); // a fight may have turned it in the hand
    const f=e.carry.update(dt,activity,speed,7.5);e.dissolve.set(f.visible);
    if(activity)continue;
    if(!swing)applyWeaponCarry(T,actor,e.model,f,{side,spine:side==='right'||!slots.has('right')});
    else{
     actor.group.updateMatrixWorld(true);
     const target=armTargets(T,side,swing,{armed:true,first:false,phase:actor.phase,moving:Math.min(1,speed/2)}),m=actor.group.matrixWorld;
     poseGrip(T,actor,side,target.grip.add(chest).applyMatrix4(m),target.blade.transformDirection(m),target.inward.transformDirection(m),target.pole.transformDirection(m));
    }
   }
  },
  dispose(){disposed=true;generation++;for(const e of slots.values())remove(e);slots.clear();material.dispose();}
 };
}
let geometryFactory;
export async function openStudioPreview(T,scene,host,{profile,scale=1,resident=false,reachTrial=true,equipment=null,seed=0,uniform=null}={}){
 if(!geometryFactory)geometryFactory=Promise.all([loadStudioSource(),loadStudioLod()]).then(([source,lod])=>{if(lod)source.lod=lod;return createStudioGeometry(source);});
 const actor=createStudioModel(T,await geometryFactory,profile??normalizeStudioCharacter(),{clothing:true,scale,lod:resident?2:1});
 if(actor.bones.length!==47||!actor.clothing.getEquipped('top')||!actor.clothing.getEquipped('pants')){actor.dispose();throw Error('Original clothed Studio rig unavailable');}
 if(uniform){try{await prepareUniform(uniform);wearUniform(actor,uniform);}catch(error){console.warn('Uniform unavailable',error);}}
 actor.setLOD(resident?2:1);scene.add(actor.group);
 actor.group.updateMatrixWorld(true);
 const equipped=equipment?await openPlayerEquipment(T,actor,host,equipment):null;
 const soles=['left','right'].map(side=>Math.max(.035,Math.min(.16,actor.B['foot_'+side].getWorldPosition(new T.Vector3()).y-actor.group.position.y)));
 let yaw=0,previous=null,contactCount=0;
 const up=new T.Vector3(0,1,0);
 function limb(a,b,c,target,pole,weight){const args=[a,b,c].flatMap(x=>x.getWorldPosition(new T.Vector3()).toArray());const q=host.limb([...args,...target.toArray(),...pole.toArray(),weight]);if(!q)return;contactCount++;
  for(const [bone,k] of [[a,0],[b,4]]){const world=bone.getWorldQuaternion(new T.Quaternion()).premultiply(new T.Quaternion().fromArray(q,k));bone.quaternion.copy(bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(world));bone.updateWorldMatrix(false,true);}
 }
 function traversal(p,dt){const f=host.contacts();if(!f[0])return;const n=new T.Vector3(f[2],0,f[3]),across=new T.Vector3(f[3],0,-f[2]);yaw=Math.atan2(-n.x,-n.z);actor.group.rotation.y=yaw;
  const t=f[1],mantle=f[0]===1;if(mantle)actor.group.position.y=mantleVisualY(f[32],f[33],t);
  traversalBase(actor,t,mantle);
  actor.group.updateMatrixWorld(true);
  const hold=i=>({point:new T.Vector3().fromArray(f,4+i*7),normal:new T.Vector3().fromArray(f,7+i*7),weight:f[10+i*7]});
  const hands=[];for(const [i,side] of ['left','right'].entries()){const h=hold(i),sign=i===0?-1:1;if(!h.weight)continue;const fingers=mantle?n.clone().negate():up.clone().addScaledVector(h.normal,-h.normal.y).normalize();const palm=h.point.clone().addScaledVector(h.normal,.018);const pole=across.clone().multiplyScalar(sign*.65).addScaledVector(n,.27).addScaledVector(up,-.71);hands.push({side,hand:h,handWeight:h.weight,palm,fingers,pole});}
  actor.group.position.add(fitSurfaceHandReach(T,actor,hands,n));actor.group.updateMatrixWorld(true);
  for(const h of hands){actor.grip(h.side,.08);poseSurfaceHand(T,actor,h.side,h.palm,h.hand.normal,h.fingers,h.pole,h.handWeight,undefined,dt);contactCount++;}
  for(const [i,side] of ['left','right'].entries()){const h=hold(i+2);if(!h.weight)continue;const fingers=h.normal.y>.9?n.clone().negate():up.clone().addScaledVector(h.normal,-h.normal.y).normalize();const ankle=h.point.clone().addScaledVector(h.normal,h.normal.y>.9?soles[i]:.115).addScaledVector(fingers,-.026);const hip=actor.B['thigh_'+side],knee=actor.B['shin_'+side],foot=actor.B['foot_'+side],pole=n.clone().negate().addScaledVector(up,.46);limb(hip,knee,foot,ankle,pole,h.weight);
   const orient=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3().crossVectors(h.normal,fingers).normalize(),h.normal,fingers));foot.quaternion.slerp(foot.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(orient),h.weight);foot.updateWorldMatrix(false,true);}
 }
 const player={pos:new T.Vector3(),vel:{x:0,y:0,z:0},onGround:true,swimming:false,pitch:0,yaw:0,keyboardSteering:false,slide:null,stepRise:0};
 const sourcePose=createSourcePose(T,actor,host,player,{reachTrial});let diagnostics={},speaking=false;
 const standing=createStandingPose(T,actor,sourcePose.solveFoot,resident?{seed}:{habit:['claude.life.idle','claude.life.idle']});
 return {actor,equipped,solveFoot:sourcePose.solveFoot,standing,speak(on){speaking=on;},get contactCount(){return contactCount;},get diagnostics(){return diagnostics;},reset(){previous=null;sourcePose.reset();equipped?.sync();},update(state,dt,swing=null,face=null,previousSim=null,alpha=1){
   contactCount=0;
   const speed=Math.hypot(state[5],state[7]);dt=Math.max(0,Math.min(.05,dt));
   if(speed>.12){const target=Math.atan2(state[5],state[7]);yaw+=Math.atan2(Math.sin(target-yaw),Math.cos(target-yaw))*(1-Math.exp(-12*dt));}
   if(face!==null)yaw=face;
   player.vel.x=state[5];player.vel.y=state[6];player.vel.z=state[7];player.onGround=!!state[8];player.swimming=!!state[10];
   player.yaw=yaw-Math.PI;player.slide=state[11]?{ux:0,uz:0,k:0}:null;
   player.stepRise=previous&&player.onGround?Math.max(0,state[1]-previous[1]):0;
   const animate=gaitSpeed=>{
    const motion=animatePlayer(actor,dt,state[3]/60,player,swing,equipped?.flags()??{}, {runSpeed:7.5,gaitSpeed});
    standing.update(dt,!swing&&!!state[8]&&!state[10]&&!state[11]&&!state[12]&&speed<.15&&gaitSpeed<.3,speaking);
    return motion;
   };
   // Legacy action rows remain readable; new surface actions use the
   // original full pose and real support queries, not the old flat proxy.
   if(state[12]?host.poseAction():!resident){
    diagnostics=sourcePose.update(state,previousSim,alpha,dt,yaw,animate);yaw=diagnostics.yaw;contactCount=diagnostics.contacts;
   }else{
    actor.group.position.set(state[0],state[1],state[2]);actor.group.rotation.set(0,yaw,0);
    animate(speed);if(state[12])traversal(state,dt);
   }
   if(equipped){equipped.sync();equipped.update(state,dt,swing);}
   if(actor.bones.some(b=>!b.quaternion.toArray().every(Number.isFinite)))throw Error('Nonfinite Studio joint pose');
   previous=state;
   return actor.B.thigh_left.quaternion.x;
 }};
}

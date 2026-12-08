// Reuse the approved browser presentation modules, not a new model or
// invented motion driver. C++ remains the only position/gameplay authority.
import {loadStudioSource,loadStudioLod} from './src/entities/character/studio-source.js';
import {createStudioGeometry} from './src/entities/character/studio-geometry.js';
import {createStudioModel} from './src/entities/character/studio-model.js';
import {normalizeStudioCharacter} from './src/entities/character/appearance.js';
import {animatePlayer,poseSurfaceHand,fitSurfaceHandReach} from './src/entities/character/avatar-motion.js';
export async function openStudioPreview(T,scene,host){
 const [source,lod]=await Promise.all([loadStudioSource(),loadStudioLod()]);
 if(lod)source.lod=lod;
 const actor=createStudioModel(T,createStudioGeometry(source),normalizeStudioCharacter(),{clothing:true});
 if(actor.bones.length!==47||!actor.clothing.getEquipped('top')||!actor.clothing.getEquipped('pants')){actor.dispose();throw Error('Original clothed Studio rig unavailable');}
 actor.setLOD(1);scene.add(actor.group);
 let yaw=0,previous=null;
 const up=new T.Vector3(0,1,0);
 const ease=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);};
 function limb(a,b,c,target,pole,weight){const args=[a,b,c].flatMap(x=>x.getWorldPosition(new T.Vector3()).toArray());const q=host.limb([...args,...target.toArray(),...pole.toArray(),weight]);if(!q)return;
  for(const [bone,k] of [[a,0],[b,4]]){const world=bone.getWorldQuaternion(new T.Quaternion()).premultiply(new T.Quaternion().fromArray(q,k));bone.quaternion.copy(bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(world));bone.updateWorldMatrix(false,true);}
 }
 function traversal(p,dt){const f=host.contacts();if(!f[0])return;const n=new T.Vector3(f[2],0,f[3]),across=new T.Vector3(f[3],0,-f[2]);yaw=Math.atan2(-n.x,-n.z);actor.group.rotation.y=yaw;
  const t=f[1],mantle=f[0]===1,settle=ease(.77,1,t),pull=ease(.24,.66,t),curl=mantle?ease(.3,.68,t)*(1-settle):0,crouch=mantle?.82*pull*(1-settle):0;
  actor.pose({waist:[-(mantle?9+41*crouch:4),0],ribcage:[-(mantle?10*crouch:3),0],neck:[6],thigh_left:[mantle?14+curl*84:28,2],shin_left:[mantle?13+curl*84:43],thigh_right:[mantle?10+curl*66:32,2],shin_right:[mantle?13+curl*78:48],upper_arm_left:[42,8],forearm_left:[36,0],upper_arm_right:[42,8],forearm_right:[36,0]});
  actor.group.updateMatrixWorld(true);
  const hold=i=>({point:new T.Vector3().fromArray(f,4+i*7),normal:new T.Vector3().fromArray(f,7+i*7),weight:f[10+i*7]});
  const hands=[];for(const [i,side] of ['left','right'].entries()){const h=hold(i),sign=i===0?-1:1;if(!h.weight)continue;const fingers=mantle?n.clone().negate():up.clone().addScaledVector(h.normal,-h.normal.y).normalize();const palm=h.point.clone().addScaledVector(h.normal,.018);const pole=across.clone().multiplyScalar(sign*.65).addScaledVector(n,.27).addScaledVector(up,-.71);hands.push({side,hand:h,handWeight:h.weight,palm,fingers,pole});}
  actor.group.position.add(fitSurfaceHandReach(T,actor,hands,n));actor.group.updateMatrixWorld(true);
  for(const h of hands){actor.grip(h.side,.08);poseSurfaceHand(T,actor,h.side,h.palm,h.hand.normal,h.fingers,h.pole,h.handWeight,null,dt);}
  for(const [i,side] of ['left','right'].entries()){const h=hold(i+2);if(!h.weight)continue;const fingers=h.normal.y>.9?n.clone().negate():up.clone().addScaledVector(h.normal,-h.normal.y).normalize();const ankle=h.point.clone().addScaledVector(h.normal,.115).addScaledVector(fingers,-.026);const hip=actor.B['thigh_'+side],knee=actor.B['shin_'+side],foot=actor.B['foot_'+side],pole=n.clone().negate().addScaledVector(up,.46);limb(hip,knee,foot,ankle,pole,h.weight);
   const orient=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3().crossVectors(h.normal,fingers).normalize(),h.normal,fingers));foot.quaternion.slerp(foot.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(orient),h.weight);foot.updateWorldMatrix(false,true);}
 }
 const player={vel:{x:0,y:0,z:0},onGround:true,swimming:false,pitch:0,yaw:0,keyboardSteering:false,slide:null,stepRise:0};
 return {actor,update(state,dt){
   const speed=Math.hypot(state[5],state[7]);dt=Math.max(0,Math.min(.05,dt));
   if(speed>.12){const target=Math.atan2(state[5],state[7]);yaw+=Math.atan2(Math.sin(target-yaw),Math.cos(target-yaw))*(1-Math.exp(-12*dt));}
   actor.group.position.set(state[0],state[1],state[2]);actor.group.rotation.y=yaw;
   player.vel.x=state[5];player.vel.y=state[6];player.vel.z=state[7];player.onGround=!!state[8];player.swimming=!!state[10];
   player.yaw=yaw-Math.PI;player.slide=state[11]?{ux:0,uz:0,k:0}:null;
   player.stepRise=previous&&player.onGround?Math.max(0,state[1]-previous[1]):0;
   // Legacy locomotion pose only. Mantle-specific hand/foot contacts and IK
   // need the shared traversal-anchor bridge and are deliberately not faked.
   animatePlayer(actor,dt,state[3]/60,player,null,{}, {runSpeed:7.5,gaitSpeed:speed});
   if(state[12])traversal(state,dt);
   previous=state;
   return actor.B.thigh_left.quaternion.x;
 }};
}

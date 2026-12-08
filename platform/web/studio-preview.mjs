// Reuse the approved browser presentation modules, not a new model or
// invented motion driver. C++ remains the only position/gameplay authority.
import {loadStudioSource,loadStudioLod} from './src/entities/character/studio-source.js';
import {createStudioGeometry} from './src/entities/character/studio-geometry.js';
import {createStudioModel} from './src/entities/character/studio-model.js';
import {normalizeStudioCharacter} from './src/entities/character/appearance.js';
import {animatePlayer} from './src/entities/character/avatar-motion.js';
export async function openStudioPreview(T,scene){
 const [source,lod]=await Promise.all([loadStudioSource(),loadStudioLod()]);
 if(lod)source.lod=lod;
 const actor=createStudioModel(T,createStudioGeometry(source),normalizeStudioCharacter(),{clothing:true});
 if(actor.bones.length!==47||!actor.clothing.getEquipped('top')||!actor.clothing.getEquipped('pants')){actor.dispose();throw Error('Original clothed Studio rig unavailable');}
 actor.setLOD(1);scene.add(actor.group);
 let yaw=0,previous=null;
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
   previous=state;
   return actor.B.thigh_left.quaternion.x;
 }};
}

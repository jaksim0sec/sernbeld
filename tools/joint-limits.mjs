// The angles a pose asks of every joint, in degrees, and how far a body goes.
// Shared by the motion builder, which fits the arms to it, and by the tests.
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {characterFiles} from './character-files.mjs';
// The web host is packed beside src/; here it finds it one level up.
const ROOT=new URL('../',import.meta.url).href;
registerHooks({resolve(id,context,next){return next(context.parentURL?.startsWith(ROOT+'platform/web/')&&/^\.\/(src|generated)\//.test(id)?new URL(id,ROOT).href:id,context);}});
const {createStudioGeometry}=await import('../src/entities/character/studio-geometry.js'),{createStudioModel}=await import('../src/entities/character/studio-model.js');
const {loadStudioSource}=await import('../src/entities/character/studio-source.js'),{normalizeStudioCharacter}=await import('../src/entities/character/appearance.js');
const {createSourcePose}=await import('../platform/web/source-pose.mjs');
export const T=new Function(readFileSync(new URL('../src/vendor/three-gltf.part.js',import.meta.url),'utf8')+';return three_module_exports;')();
// The rig's own ranges (studio-v1.json, axes), and for what it has no axis for
// the usual human range: turning the upper arm and the hip, the shoulder's reach.
export const LIMITS=Object.freeze({wristFlex:[-50,65],wristDev:[-30,34],wristTwist:[-50,50],foreTwist:[-50,50],elbow:[0,135],armTwist:[-80,80],armBack:[-90,45],armAcross:[-90,48],armUp:[-90,72],
 hipTwist:[-42,42],hipOut:[-20,55],hipFwd:[-45,112],knee:[0,135],kneeTwist:[-15,15],footTwist:[-28,28],footFlex:[-48,45],neckTwist:[-72,72],trunkTwist:[-46,46]});
const DEG=180/Math.PI;
export async function createBodies(){
 const files=new Map(characterFiles()),before=globalThis.fetch;
 globalThis.fetch=async input=>{const p=new URL(input).pathname,bytes=files.get(p.slice(p.indexOf('/assets/')+1));return bytes?new Response(bytes):new Response('missing '+p,{status:404});};
 try{
  const factory=createStudioGeometry(await loadStudioSource());
  return ['female','male'].map(body=>{
   const actor=createStudioModel(T,factory,normalizeStudioCharacter({body}),{clothing:false});actor.group.updateMatrixWorld(true);
   const player={pos:actor.group.position,vel:new T.Vector3(),onGround:true,swimming:false,pitch:0,yaw:0,keyboardSteering:false,slide:null,stepRise:0};
   return {body,actor,solveFoot:createSourcePose(T,actor,{floor:()=>0},player).solveFoot,joints:measure(actor),within:trunk(actor)};
  });
 }finally{globalThis.fetch=before;}
}
// How far an arm runs through the trunk: 0 beside it, 1 at its middle.
function trunk(actor){
 const B=actor.B,low=new T.Vector3(),up=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),p=new T.Vector3(),q=new T.Quaternion();
 return side=>{
  B.pelvis.getWorldPosition(low);B.neck.getWorldPosition(up).sub(low);const n=up.lengthSq();B.ribcage.getWorldQuaternion(q).invert();
  B['forearm_'+side].getWorldPosition(a);B['hand_'+side].getWorldPosition(b);let c=0;
  for(const k of [0,.35,.7,1]){p.copy(a).lerp(b,k).sub(low);const u=p.dot(up)/n;if(u<-.05||u>1.02)continue;p.addScaledVector(up,-u).applyQuaternion(q);c+=Math.max(0,1-Math.hypot(p.x/.145,p.z/.105));}
  return c;
 };
}
export const ARM=Object.freeze({left:['upper_arm_left','forearm_left','hand_left'],right:['upper_arm_right','forearm_right','hand_right']});
export const turned=(p,q)=>2*Math.acos(Math.min(1,Math.abs(p.dot(q))))*DEG;
function measure(actor){
 const axis=(id,k)=>new T.Vector3(...actor.data.bones.find(b=>b.id===id).axes[k].d).normalize(),B=actor.B,Y=new T.Vector3(0,1,0);
 const sides=['left','right'].map(s=>({s,k:s==='left'?'L':'R',out:s==='left'?1:-1,upper:B['forearm_'+s].position.clone().normalize(),lower:B['hand_'+s].position.clone().normalize(),thigh:B['shin_'+s].position.clone().normalize(),shin:B['foot_'+s].position.clone().normalize(),
  flex:axis('hand_'+s,0),dev:axis('hand_'+s,1),foot:axis('foot_'+s,0)}));
 const p=new T.Quaternion(),tw=new T.Quaternion(),sw=new T.Quaternion(),v=new T.Vector3(),d=new T.Vector3();
 // Turn about the bone, and what is left as a rotation vector.
 const split=(q,a)=>{p.copy(q);if(p.w<0)p.set(-p.x,-p.y,-p.z,-p.w);const c=a.x*p.x+a.y*p.y+a.z*p.z;tw.set(a.x*c,a.y*c,a.z*c,p.w).normalize();sw.copy(p).multiply(tw.conjugate());const n=Math.hypot(sw.x,sw.y,sw.z);v.set(sw.x,sw.y,sw.z).multiplyScalar(n>1e-9?2*Math.atan2(n,Math.abs(sw.w))/n*DEG*Math.sign(sw.w||1):0);return 2*Math.atan2(c,p.w)*DEG;};
 const asin=x=>Math.asin(Math.max(-1,Math.min(1,x)))*DEG;
 return (parts='all')=>{
  const o={};
  for(const q of sides){const {s,k,out}=q;
   if(parts!=='legs'){
    o['wristTwist'+k]=split(B['hand_'+s].quaternion,q.lower);o['wristFlex'+k]=v.dot(q.flex);o['wristDev'+k]=v.dot(q.dev);
    o['foreTwist'+k]=split(B['forearm_'+s].quaternion,q.lower);o['elbow'+k]=v.length();
    o['armTwist'+k]=split(B['upper_arm_'+s].quaternion,q.upper);d.copy(q.upper).applyQuaternion(B['upper_arm_'+s].quaternion);o['armBack'+k]=asin(-d.z);o['armAcross'+k]=asin(-d.x*out);o['armUp'+k]=asin(d.y);
   }
   if(parts!=='arms'){
    o['hipTwist'+k]=split(B['thigh_'+s].quaternion,q.thigh);d.copy(q.thigh).applyQuaternion(B['thigh_'+s].quaternion);o['hipOut'+k]=asin(d.x*out);o['hipFwd'+k]=Math.atan2(d.z,-d.y)*DEG;
    o['kneeTwist'+k]=split(B['shin_'+s].quaternion,q.shin);o['knee'+k]=v.length();o['footTwist'+k]=split(B['foot_'+s].quaternion,q.shin);o['footFlex'+k]=v.dot(q.foot);
   }
  }
  if(parts==='all'){o.neckTwist=split(B.head.quaternion,Y)+split(B.neck.quaternion,Y);o.trunkTwist=split(B.ribcage.quaternion,Y)+split(B.waist.quaternion,Y);}
  return o;
 };
}
export const over=(name,value)=>{const l=LIMITS[name.replace(/[LR]$/,'')];return l?Math.max(0,l[0]-value,value-l[1]):0;};

// Claude sernbeld-weapon-carry-v1: drawn idle/walk/run poses and activity policy.
// Presentation only. Never write root, pelvis, legs, movement or camera.
import {gripFrame,solveArmChain} from './avatar-motion.js';
const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const mix=(a,b,t)=>a+(b-a)*t;
const hand=(h,p,c=null)=>({h,p,c});
const DATA={
 sword:{side:'right',poses:[
 hand([-.24,.04,.22,-.2865,-.3746,.8818,-.1158,.9272,.3563],[-.5,-.55,-.7],[2,-4,0]),
 hand([-.25,-.05,.12,-.1162,-.7431,.659,-.129,.6691,.7319],[-.4,-.5,-.8],[1,0,0]),
 hand([-.24,-.03,0,-.1154,-.5592,-.821,-.0778,.829,-.5538],[-.5,-.6,-.6],[3,0,0])]},
 greatsword:{side:'right',secondary:-.155,poses:[
 hand([-.12,.05,.28,-.133,-.6428,.7544,-.1116,.766,.633],[-.6,-.6,-.4],[3,-6,0]),
 hand([-.14,0,.25,-.0857,-.788,.6097,-.1097,.6157,.7803],[-.6,-.6,-.4],[2,-3,0]),
 hand([-.2,.24,.16,-.1869,.4384,-.8792,.0911,.8988,.4288],[-.7,-.7,.1],[4,-4,0])]},
 bow:{side:'left',poses:[
 hand([.25,.02,.13,.0289,.9903,.1361,.2059,-.1392,.9686],[.6,-.7,-.3],[1,3,0]),
 hand([.24,-.06,.08,.0537,.9511,.3043,.1651,-.309,.9366],[.5,-.6,-.6]),
 hand([.24,-.04,.02,.092,.848,-.5219,.1473,-.5299,-.8352],[.5,-.6,-.6],[3,0,0])]},
 wand:{side:'right',poses:[
 hand([-.24,.03,.17,-.0145,.9903,.1384,-.1035,-.1392,.9848],[-.4,-.8,-.4]),
 hand([-.24,-.02,.14,-.0239,.9397,.3412,-.0655,-.342,.9374],[-.4,-.8,-.4]),
 hand([-.23,-.02,.06,-.0429,.788,-.6142,-.055,-.6157,-.7861],[-.4,-.8,-.4],[3,0,0])]}
};
export const hasCarryPose=type=>Object.hasOwn(DATA,type);
export const carryActivity=p=>p.renderTraversal||p.traversal?'climb':p.swimming?'swim':p.mode!=='walk'?'both_hands':null;
export function createCarryPresentation(){
 let activity=null,delay=0,visible=1,weight=1,speed=0;
 return {update(dt,next,velocity=0,runSpeed=5){
  dt=Math.max(0,Math.min(.12,dt));
  if(next!==activity){delay=next?0:.25;activity=next;}
  const goal=velocity<=2?velocity/2:1+clamp((velocity-2)/Math.max(.1,runSpeed-2));
  speed+=(goal-speed)*(1-Math.exp(-dt*12));
  const old=visible;
  if(activity){visible=Math.max(0,visible-dt/.34);weight=0;}
  else {const elapsed=Math.max(0,dt-delay);delay=Math.max(0,delay-dt);
   visible=Math.min(1,visible+elapsed/.38);weight=Math.min(1,weight+elapsed/.32);}
  return {visible,weight:activity?0:weight*smooth(visible/.6),speed,activity,
   event:old===1&&visible<1?'hide':old===0&&visible>0?'reveal':null};
 },get ready(){return !activity&&visible>=.999&&weight>=.999;}};
}
const SOURCE_SHOULDER=[0,(430.9066-114.5298)*1.68/1430,(9.685-21.5222)*1.68/1430];
const SOURCE_ARM=(190.3+174.5)*1.68/1430,metrics=new WeakMap();
function getMetrics(T,actor){
 let result=metrics.get(actor);if(result)return result;
 const pivot=id=>new T.Vector3(...actor.data.bones.find(b=>b.id===id).pivot).multiplyScalar(actor.units/1428);
 const left=pivot('upper_arm_left'),right=pivot('upper_arm_right');
 result={shoulder:left.clone().add(right).multiplyScalar(.5).sub(pivot('pelvis')),
  scale:(left.distanceTo(pivot('forearm_left'))+pivot('forearm_left').distanceTo(pivot('hand_left')))/SOURCE_ARM};
 metrics.set(actor,result);return result;
}
const blendArray=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
function weaponRotation(T,a,b){
 const y=a.clone().normalize(),z=b.clone().addScaledVector(y,-b.dot(y));
 if(z.lengthSq()<1e-8){z.set(Math.abs(y.z)<.9?0:1,0,Math.abs(y.z)<.9?1:0);z.addScaledVector(y,-z.dot(y));}
 z.normalize();return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3().crossVectors(y,z),y,z));
}
export function applyWeaponCarry(T,actor,type,f,{side=DATA[type]?.side,spine=true}={}){
 const d=DATA[type];if(!d||!f.weight||f.activity||!side)return;
 const s=Math.max(0,Math.min(2,f.speed)),i=s<1?0:1,t=s-i,A=d.poses[i],B=d.poses[i+1];
 const h=blendArray(A.h,B.h,t),pole=blendArray(A.p,B.p,t),m=getMetrics(T,actor);
 const v=x=>new T.Vector3(...x),q=actor.group.getWorldQuaternion(new T.Quaternion()),hip=actor.B.pelvis.getWorldPosition(v([0,0,0]));
 const mirror=side!==d.side?-1:1;
 if(mirror<0){h[0]*=-1;h[3]*=-1;h[6]*=-1;pole[0]*=-1;}
 const position=v(h.slice(0,3)).sub(v(SOURCE_SHOULDER)).multiplyScalar(m.scale).add(m.shoulder)
  .multiplyScalar(actor.group.scale.x).applyQuaternion(q).add(hip);
 const orientation=weaponRotation(T,v(h.slice(3,6)).applyQuaternion(q),v(h.slice(6,9)).applyQuaternion(q));
 if(spine){
  const c=blendArray(A.c??[0,0,0],B.c??[0,0,0],t),r=Math.PI/180*f.weight;
  actor.B.ribcage.quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(c[0]*r,c[1]*r*mirror,c[2]*r*mirror,'YXZ')));
  if(type==='sword')actor.B.head.quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(0,2*(1-Math.min(1,s))*r*mirror,0,'YXZ')));
 }
 actor.group.updateWorldMatrix(true,true);
 function solve(side,p,w,worldPole){
  if(w<=0)return;
  const rig=gripFrame(T,actor,side),bone=actor.B['hand_'+side],upper=actor.B['upper_arm_'+side],lower=actor.B['forearm_'+side];
  const handQ=orientation.clone().multiply(rig.mount.clone().invert());
  const target=p.clone().sub(rig.grip.clone().multiplyScalar(actor.units*actor.group.scale.x).applyQuaternion(handQ));
  const current=bone.getWorldPosition(v([0,0,0])),currentQ=bone.getWorldQuaternion(new T.Quaternion());
  const basePole=lower.getWorldPosition(v([0,0,0])).sub(upper.getWorldPosition(v([0,0,0]))).normalize();
  solveArmChain(T,actor,side,current.lerp(target,w),currentQ.slerp(handQ,w),basePole.lerp(worldPole,w).normalize());
  actor.grip(side,mix(.15,.9,w),w>.5);
 }
 solve(side,position,f.weight,v(pole).applyQuaternion(q));
 if(d.secondary!==undefined&&side==='right'&&s<2){
  const rig=gripFrame(T,actor,side),bone=actor.B.hand_right;
  const p=bone.localToWorld(rig.grip.clone()),axis=v([0,1,0]).applyQuaternion(bone.getWorldQuaternion(new T.Quaternion()).multiply(rig.mount));
  p.addScaledVector(axis,d.secondary);
  solve('left',p,f.weight*Math.min(1,2-s),v([.6,-.7,-.2]).applyQuaternion(q));
 }
 actor.group.updateWorldMatrix(true,true);
}

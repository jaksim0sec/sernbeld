import {gripFrame,solveArmChain} from './avatar-motion.js';

// Studio-v1 adapter for the supplied *visual* target poses. All distances are
// actor-local metres; only bones are written. Player position, hit logic,
// inventory, collision, camera and NPC simulation remain outside this module.
const DEG=Math.PI/180, clamp=x=>Math.max(0,Math.min(1,x));
const SOURCE_SHOULDER=[0,(430.9066-114.5298)*1.68/1430,(9.685-21.5222)*1.68/1430];
const SOURCE_ARM=(190.3+174.5)*1.68/1430;
const SIDES=['left','right'];
const SPINE=[['waist','wst'],['ribcage','chest'],['neck','neck'],['head','head']];
const cache=new WeakMap();
const euler=(T,p,y,r)=>new T.Quaternion().setFromEuler(new T.Euler(p*DEG,y*DEG,r*DEG,'YXZ'));
function info(T,actor){
 let m=cache.get(actor);if(m)return m;
 if(actor.rigMetrics){
  m={...actor.rigMetrics,armK:actor.rigMetrics.armLength/SOURCE_ARM};
  cache.set(actor,m);return m;
 }
 const pivot=id=>{
  const b=actor.data.bones.find(b=>b.id===id);if(!b)throw Error('Missing studio joint '+id);
  return new T.Vector3(...b.pivot).multiplyScalar(actor.units/1428);
 };
 const hip=pivot('pelvis'),shoulder=pivot('upper_arm_left').add(pivot('upper_arm_right')).multiplyScalar(.5).sub(hip);
 const armLen=pivot('upper_arm_left').distanceTo(pivot('forearm_left'))+pivot('forearm_left').distanceTo(pivot('hand_left'));
 const hands={};
 for(const side of SIDES){
  const wrist=pivot('hand_'+side),mid=pivot('middle_'+side+'_0'),index=pivot('index_'+side+'_0'),pinky=pivot('pinky_'+side+'_0');
  const h=mid.clone().sub(wrist),hl=h.length();h.normalize();
  const k=index.sub(pinky);k.addScaledVector(h,-k.dot(h)).normalize();
  const pn=new T.Vector3().crossVectors(h,k).multiplyScalar(side==='left'?1:-1).normalize();
  const g=k.clone(),e=h.clone().addScaledVector(g,-h.dot(g)).normalize();
  hands[side]={h,pn,g,e,palm:h.clone().multiplyScalar(hl*.55).addScaledVector(pn,hl*.18),grip:gripFrame(T,actor,side).grip.clone().multiplyScalar(actor.units)};
 }
 m={restHipY:hip.y+actor.model.position.y,ankles:Object.fromEntries(SIDES.map(s=>[s,pivot('foot_'+s).y+actor.model.position.y])),
  shoulder,chestRest:pivot('ribcage').sub(hip),armK:armLen/SOURCE_ARM,hands};
 cache.set(actor,m);return m;
}
export const gestureRigMetrics=(T,actor)=>({restHipY:info(T,actor).restHipY});
// Final bone-space palm basis, shared by the lab's held-object presentation.
export function gesturePalmFrame(T,actor,side){
 const hd=info(T,actor).hands[side],hand=actor.B['hand_'+side],q=hand.getWorldQuaternion(new T.Quaternion());
 return {position:hand.localToWorld(hd.palm.clone().divideScalar(actor.units)),normal:hd.pn.clone().applyQuaternion(q),forward:hd.h.clone().applyQuaternion(q)};
}
function frame(T,a,b){
 const x=a.clone();if(x.lengthSq()<1e-8)x.set(0,0,1);x.normalize();
 const y=b.clone().addScaledVector(x,-b.dot(x));
 if(y.lengthSq()<1e-8){y.set(Math.abs(x.y)<.85?0:1,Math.abs(x.y)<.85?1:0,0);y.addScaledVector(x,-y.dot(x));}
 y.normalize();return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,new T.Vector3().crossVectors(x,y)));
}
// slack: how the hand lies on the handle, as a rotation vector in degrees in the
// handle's own frame. A fist can close round a grip askew or turned; without
// that every direction of a blade would have to come out of the wrist.
function orientation(T,hd,a,b,mode,slack=null){
 const q=frame(T,a,b);
 if(slack){const v=new T.Vector3(...slack),n=v.length();if(n>1e-6)q.multiply(new T.Quaternion().setFromAxisAngle(v.divideScalar(n),n*DEG));}
 return q.multiply(frame(T,mode==='grip'?hd.g:hd.h,mode==='grip'?hd.e:hd.pn).invert());
}
// heldTurn: the weapon's rotation in the right hand while it lies askew there.
export function captureGesturePose(actor){
 return {actor,pelvis:actor.B.pelvis.position.clone(),rotations:actor.bones.map(b=>b.quaternion.clone()),turn:actor.heldTurn?.clone()??null};
}
export function blendGesturePose(actor,from,weight){
 if(!from||from.actor!==actor)return;
 const w=clamp(weight);
 actor.B.pelvis.position.lerp(from.pelvis,w);
 actor.bones.forEach((b,i)=>b.quaternion.slerp(from.rotations[i],w));
 if(actor.heldTurn&&from.turn)actor.heldTurn.slerp(from.turn,w);
}
// An object placed by a motion itself, in the same space as the hands.
export function gestureObjectFrame(T,actor,ch,weight=1,key='wp'){
 const m=info(T,actor),h=ch[key],g=actor.group;if(!h)return null;
 const bodyQ=g.getWorldQuaternion(new T.Quaternion()).multiply(euler(T,0,ch.yaw[0],0)),v=a=>new T.Vector3(...a);
 const position=v(h.slice(0,3)).sub(v(SOURCE_SHOULDER)).multiplyScalar(m.armK).add(m.shoulder).applyQuaternion(bodyQ).add(actor.B.pelvis.getWorldPosition(new T.Vector3()));
 const y=v(h.slice(3,6)).applyQuaternion(bodyQ).normalize(),z=v(h.slice(6,9)).applyQuaternion(bodyQ);z.addScaledVector(y,-z.dot(y)).normalize();
 return {position,weight,quaternion:new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(z,y,new T.Vector3().crossVectors(z,y)))};
}
// Reuse the game's actual arm solver and the caller's constrained foot solver.
// Source yaw belongs to the visual pelvis; it never turns the player.
export function applyGestureTargets(T,actor,ch,record,solveFoot,{locomotion=0,upperBodyOnly=false}={}){
 const m=info(T,actor),v=a=>new T.Vector3(...a),g=actor.group;
 const gait=locomotion>0?captureGesturePose(actor):null;
 const toWorld=p=>g.localToWorld(p),gq=g.getWorldQuaternion(new T.Quaternion());
 const yawQ=upperBodyOnly?new T.Quaternion():euler(T,0,ch.yaw[0],0),pelQ=yawQ.clone().multiply(euler(T,...ch.pel));
 const pelvis=actor.B.pelvis;
 if(!upperBodyOnly){pelvis.position.copy(actor.rest.pelvis).addScaledVector(v(ch.hip),(m.bodyScale??1)/actor.units);pelvis.quaternion.copy(pelQ);}
 for(const [joint,channel] of SPINE)actor.B[joint].quaternion.copy(euler(T,...ch[channel]));
 const bodyScale=m.bodyScale??1;
 const hipLocal=new T.Vector3(ch.hip[0]*bodyScale,m.restHipY+ch.hip[1]*bodyScale,ch.hip[2]*bodyScale);
 const hipW=pelvis.getWorldPosition(new T.Vector3());
 const chest=actor.B.ribcage,chestW=chest.getWorldPosition(new T.Vector3()),chestQ=chest.getWorldQuaternion(new T.Quaternion());
 const bodyQ=gq.clone().multiply(yawQ);
 const fs=clamp(ch.fs?.[0]??0);
 if(!upperBodyOnly&&locomotion<1)for(const [i,side] of SIDES.entries()){
  const f=ch[i===0?'lf':'rf'],local=new T.Vector3(f[0]*bodyScale,m.ankles[side]+f[1]*bodyScale,f[2]*bodyScale);
  const fq=euler(T,f[4],f[3],f[5]);
  if(fs>0){
   const relative=local.clone().sub(hipLocal).applyQuaternion(pelQ).add(hipLocal);
   local.lerp(relative,fs);fq.slerp(pelQ.clone().multiply(fq),fs);
  }
  const q=gq.clone().multiply(fq),a=(ch.kp?.[i]??8)*(i===0?1:-1)*DEG;
  const pole=new T.Vector3(Math.sin(a),.25,Math.cos(a)).applyQuaternion(q).normalize();
  solveFoot(actor,side,toWorld(local),q,pole,{lift:f[1],follow:fs});
 }
 // Preserve the original stance's chest-space hand targets while blending
 // the body back to the live gait. Solve the held arms after the body blend,
 // so the hand-mounted weapon does not inherit a bare-hand walk orientation.
 let carryQ=null,carryChest=null;
 if(gait){
  blendGesturePose(actor,gait,locomotion);
  g.updateWorldMatrix(true,true);
  carryChest=chest.getWorldPosition(new T.Vector3());
  carryQ=chest.getWorldQuaternion(new T.Quaternion()).multiply(chestQ.clone().invert());
 }
 const hands=[];
 for(const [i,side] of SIDES.entries()){
  const h=ch[i===0?'lh':'rh'],hd=m.hands[side],mode=record.handModes?.[i]??'palm';
  const local=v(h.slice(0,3)).sub(v(SOURCE_SHOULDER)).multiplyScalar(m.armK).add(m.shoulder);
  const p=local.clone().applyQuaternion(bodyQ).add(hipW),a=v(h.slice(3,6)).applyQuaternion(bodyQ),b=v(h.slice(6,9)).applyQuaternion(bodyQ);
  const hs=clamp(ch.hs?.[i]??0);
  if(hs>0){
   p.lerp(local.clone().sub(m.chestRest).applyQuaternion(chestQ).add(chestW),hs);
   const rel=chestQ.clone().multiply(bodyQ.clone().invert());
   a.lerp(a.clone().applyQuaternion(rel),hs);b.lerp(b.clone().applyQuaternion(rel),hs);
  }
  const pole=v(ch[i===0?'lp':'rp']).applyQuaternion(bodyQ).normalize();
  if(carryQ){p.sub(chestW).applyQuaternion(carryQ).add(carryChest);a.applyQuaternion(carryQ);b.applyQuaternion(carryQ);pole.applyQuaternion(carryQ);}
  a.normalize();b.normalize();
  const q=orientation(T,hd,a,b,mode,ch[i===0?'gl':'gr']),offset=(mode==='grip'?hd.grip:hd.palm).clone().multiplyScalar(g.scale.x).applyQuaternion(q);
  hands.push({side,hd,mode,p,a,b,q,slack:ch[i===0?'gl':'gr'],wrist:p.clone().sub(offset),pole});
 }
 const secondary=clamp(ch.l2?.[0]??0);
 // The second hand follows the actually reachable primary grip.
 const solve=(h,i)=>{
  solveArmChain(T,actor,h.side,h.wrist,h.q,h.pole);
  actor.grip(h.side,clamp(ch.g?.[i]??.15),h.mode==='grip'||i===0&&secondary>.5);
 };
 const l=hands[0],r=hands[1];solve(r,1);
 if(secondary>0){
  const right=actor.B.hand_right,actualQ=right.getWorldQuaternion(new T.Quaternion());
  // The handle itself, however the first hand lies on it.
  const a=r.slack?r.a.clone():r.hd.g.clone().applyQuaternion(actualQ),b=r.slack?r.b.clone().addScaledVector(r.a,-r.b.dot(r.a)).normalize():r.hd.e.clone().applyQuaternion(actualQ);
  const primary=right.localToWorld(r.hd.grip.clone().divideScalar(actor.units));
  // A long arm is not held along its handle: secondaryGrip places the second
  // hand, and turns it, in the first one's own frame.
  const other=record.secondaryGrip,c=new T.Vector3().crossVectors(a,b),there=p=>new T.Vector3().addScaledVector(a,p[0]).addScaledVector(b,p[1]).addScaledVector(c,p[2]);
  const q=other?orientation(T,l.hd,there(other.a),there(other.b),'grip',l.slack):orientation(T,l.hd,a,b,'grip',l.slack);
  const p=other?primary.add(there(other.at)):primary.addScaledVector(a,record.secondaryGripOffset??-.1);
  const wrist=p.sub(l.hd.grip.clone().multiplyScalar(g.scale.x).applyQuaternion(q));
  l.wrist.lerp(wrist,secondary);l.q.slerp(q,secondary);
 }
 solve(l,0);
 if(r.slack||actor.heldTurn){
  const y=r.a,x=r.b.clone().addScaledVector(y,-r.b.dot(y)).normalize(),hand=actor.B.hand_right.getWorldQuaternion(new T.Quaternion()).invert();
  (actor.heldTurn??=new T.Quaternion());
  if(r.slack)actor.heldTurn.copy(hand.multiply(new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,new T.Vector3().crossVectors(x,y)))));
  else actor.heldTurn.copy(gripFrame(T,actor,'right').mount);
 }
 // Only unoccupied arms regain their natural gait swing. For two-handed
 // weapons keep both solved grips, including the secondary hand constraint.
 if(gait)for(const h of hands){
  if(h.mode==='grip'||(h.side==='left'&&secondary>0))continue;
  const arm=actor.B['upper_arm_'+h.side];
  arm.traverse(b=>{const i=actor.bones.indexOf(b);if(i>=0)b.quaternion.slerp(gait.rotations[i],locomotion);});
 }
 g.updateWorldMatrix(true,true);
}

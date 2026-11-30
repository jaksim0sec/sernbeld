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
function orientation(T,hd,a,b,mode){
 return frame(T,a,b).multiply(frame(T,mode==='grip'?hd.g:hd.h,mode==='grip'?hd.e:hd.pn).invert());
}
// Source grip +Y is pinky-to-index, +Z is wrist-to-knuckles, not palm normal.
export function gestureGripOrientation(T,actor,side,a,b){return orientation(T,info(T,actor).hands[side],a,b,'grip');}
export function gestureGripDirections(T,actor,side,handQ){
 const {g,e}=info(T,actor).hands[side];return {a:g.clone().applyQuaternion(handQ),b:e.clone().applyQuaternion(handQ)};
}
export function captureGesturePose(actor){
 return {actor,pelvis:actor.B.pelvis.position.clone(),rotations:actor.bones.map(b=>b.quaternion.clone())};
}
export function blendGesturePose(actor,from,weight){
 if(!from||from.actor!==actor)return;
 const w=clamp(weight);
 actor.B.pelvis.position.lerp(from.pelvis,w);
 actor.bones.forEach((b,i)=>b.quaternion.slerp(from.rotations[i],w));
}
// Reuse the game's actual arm solver and the caller's constrained foot solver.
// Source yaw belongs to the visual pelvis; it never turns the player.
export function applyGestureTargets(T,actor,ch,record,solveFoot,{locomotion=0}={}){
 const m=info(T,actor),v=a=>new T.Vector3(...a),g=actor.group;
 const gait=locomotion>0?captureGesturePose(actor):null;
 const toWorld=p=>g.localToWorld(p),gq=g.getWorldQuaternion(new T.Quaternion());
 const yawQ=euler(T,0,ch.yaw[0],0),pelQ=yawQ.clone().multiply(euler(T,...ch.pel));
 const pelvis=actor.B.pelvis;
 pelvis.position.copy(actor.rest.pelvis).addScaledVector(v(ch.hip),1/actor.units);
 pelvis.quaternion.copy(pelQ);
 for(const [joint,channel] of SPINE)actor.B[joint].quaternion.copy(euler(T,...ch[channel]));
 const hipLocal=new T.Vector3(ch.hip[0],m.restHipY+ch.hip[1],ch.hip[2]);
 const hipW=pelvis.getWorldPosition(new T.Vector3());
 const chest=actor.B.ribcage,chestW=chest.getWorldPosition(new T.Vector3()),chestQ=chest.getWorldQuaternion(new T.Quaternion());
 const bodyQ=gq.clone().multiply(yawQ);
 const fs=clamp(ch.fs?.[0]??0);
 if(locomotion<1)for(const [i,side] of SIDES.entries()){
  const f=ch[i===0?'lf':'rf'],local=new T.Vector3(f[0],m.ankles[side]+f[1],f[2]);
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
  const q=orientation(T,hd,a,b,mode),offset=(mode==='grip'?hd.grip:hd.palm).clone().multiplyScalar(g.scale.x).applyQuaternion(q);
  hands.push({side,hd,mode,p,a,b,q,wrist:p.clone().sub(offset),pole});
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
  const a=r.hd.g.clone().applyQuaternion(actualQ),b=r.hd.e.clone().applyQuaternion(actualQ);
  const primary=right.localToWorld(r.hd.grip.clone().divideScalar(actor.units));
  const q=orientation(T,l.hd,a,b,'grip');
  const p=primary.addScaledVector(a,record.secondaryGripOffset??-.1);
  const wrist=p.sub(l.hd.grip.clone().multiplyScalar(g.scale.x).applyQuaternion(q));
  l.wrist.lerp(wrist,secondary);l.q.slerp(q,secondary);
 }
 solve(l,0);
 // Only unoccupied arms regain their natural gait swing. For two-handed
 // weapons keep both solved grips, including the secondary hand constraint.
 if(gait)for(const h of hands){
  if(h.mode==='grip'||(h.side==='left'&&secondary>0))continue;
  const arm=actor.B['upper_arm_'+h.side];
  arm.traverse(b=>{const i=actor.bones.indexOf(b);if(i>=0)b.quaternion.slerp(gait.rotations[i],locomotion);});
 }
 g.updateWorldMatrix(true,true);
}

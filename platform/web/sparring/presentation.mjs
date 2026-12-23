import {byKey,records,rootCurve,hz,natures} from './session.mjs';
import {createGestureRegistry} from '../../../src/entities/character/gesture-registry.js';
import {createGestureProps} from '../../../src/entities/character/gesture-props.js';
import {poseAuthoredGesture} from '../../../src/entities/character/gesture-lab.js';
import {startCombatReaction,poseCombatReaction} from '../../../src/entities/character/combat-reaction.js';
import {applyGestureTargets,captureGesturePose,blendGesturePose,gestureObjectFrame} from '../../../src/entities/character/gesture-retarget.js';
import {turnWeapon} from '../../../src/entities/character/worn-arms.js';
import {createTumble} from './tumble.mjs';
import {guardPose,guarded} from './guards.mjs';
import {maktwoAttackPose,maktwoAttackSpec} from '../../../src/entities/character/attack-pose.js';
import {motionRecoveryStart} from '../../../src/core/skill-fragments.js';

// A sword that lives in its scabbard and a gun that has to be loaded: which of
// their stances shows follows from the fight. cues are heard, seconds into a clip.
const QUIET=.7;
const cues={'claude.combat.hdraw':[[.12,'unsheathe']],'claude.combat.hpass':[[.26,'unsheathe']],'claude.combat.hflash':[[.3,'sheathe'],[.68,'unsheathe'],[1.72,'sheathe']],'claude.stance.hwando-sheathe':[[1.27,'sheathe']],
 'claude.stance.jochong-load':[[.8,'pour'],[1.27,'ram'],[1.57,'ram'],[2.2,'breath']],'claude.combat.jfire':[[.35,'match']],'claude.combat.jkneel':[[.79,'match']],'claude.combat.jscatter':[[.27,'match']],'claude.combat.jpowder':[[.77,'match']]};
// While these seconds of a technique last, the blade belongs to the scabbard.
const homes={'claude.combat.hdraw':[0,.2],'claude.combat.hpass':[0,.33],'claude.combat.hflash':[.04,.7,1.3,9]};
const smoothly=u=>{const x=Math.max(0,Math.min(1,u));return x*x*(3-2*x);};
const motions=createGestureRegistry([...records.values()]);
export function thrustPose(s,w,hand='right'){
 const move=byKey[s.id];
 if(!move||move.record)return null;
 const customVisual=move.id==='thrust',dur=customVisual?.36:1.15/2.2,spec=maktwoAttackSpec(w,dur);
 const t=customVisual?Math.max(0,s.time-move.release+spec.windup+spec.swing*.35):s.time;
 return maktwoAttackPose({customVisual,hand,spec,dur,t,aimYaw:Math.atan2(-s.fx,-s.fz)});
}
// intercept stops a drawn projectile where the authority would stop it. touch
// tells when a thrown body strikes the ground, how fast and where.
export function createCombatView(T,actor,plantFoot,camera,floor,{intercept=()=>null,touch=()=>{},cue=()=>{},lights=null}={}){
 let gear,key,cast,reaction,stance,previous,clock=0,ready=0,shake=1,aloft=0,tail=null,tumble=null,struck=null,flung,stride=0,at=null,raise=0,grip=0,bared=false,quiet=0,homing=0,loading=0,heard=null,extra={};
 const plane={y:0,x:0,z:0,dx:0,dz:0},under=(x,z)=>plane.y+(x-plane.x)*plane.dx+(z-plane.z)*plane.dz;
 function clear(){gear?.dispose();gear=cast=reaction=stance=key=previous=tail=tumble=null;flung=undefined;ready=raise=grip=homing=loading=0;bared=false;heard=null;if(actor.face&&actor.face.expression!=='기본')actor.face.express('기본');}
 // Off the ground the legs gather under the body instead of standing on air.
 const back=new T.Vector3();
 function solveFoot(a,side,target,...rest){
  if(aloft>0){
   back.set(0,0,-1).transformDirection(actor.group.matrixWorld);
   target.addScaledVector(back,aloft*(side==='left'?.2:.06));target.y+=aloft*(side==='left'?.26:.12);
  }
  return plantFoot(a,side,target,...rest);
 }
 // The guard is authored on a flat floor.
 function level(a,side,target,...rest){
  const y=actor.group.position.y,h=floor(target.x,target.z,y);if(Number.isFinite(h)&&Math.abs(h-y)<.4)target.y+=h-y;
  return solveFoot(a,side,target,...rest);
 }
 // A thrown body flies by its own momentum, then gathers itself and rises with
 // the authored motion from where it came to lie.
 const masses=[.75,1,2.6,5];
 // The pose it was struck in gives way to the flight.
 function fly(){
  tumble.write();if(!struck)return;
  const u=Math.min(1,struck.age/.11);if(u>=1||!struck.from){struck=null;return;}
  const y=actor.B.pelvis.position.y;blendGesturePose(actor,struck.from,(1-u)*(1-u));actor.B.pelvis.position.y=y;actor.group.updateMatrixWorld(true);
 }
 function thrown(s,dt){
  const g=actor.group,h=(x,z)=>floor(x,z,s.y)??s.y,fatal=reaction.fatal;
  Object.assign(plane,{y:h(s.x,s.z),x:s.x,z:s.z,dx:(h(s.x+.5,s.z)-h(s.x-.5,s.z)),dz:(h(s.x,s.z+.5)-h(s.x,s.z-.5))});
  if(s.flung!==flung){
   if(!tumble){tumble=createTumble(T,actor,under,{impact:touch,mass:masses[s.size]??1});struck={from:previous,age:0};}
   tumble.strike([s.vx,s.vy,s.vz],{heading:reaction.yaw,height:s.lift});
  }
  // Frozen at the contact, the body still stands where the arena has it.
  const flow=s.hold>0?0:dt;tumble.step(flow,[s.x,s.y,s.z],s.lift,[s.vx,s.vy,s.vz],s.lift>0);if(struck)struck.age+=flow;
  const gather=reaction.downEnd-.42;
  if(fatal||s.age<gather||s.lift>0||tumble.flying){fly();return;}
  if(reaction.lie===undefined){reaction.lie=tumble.yaw;reaction.downPose=null;}
  if(s.age<=reaction.downEnd){
   fly();g.rotation.y=reaction.lie;const from=captureGesturePose(actor),age=reaction.age,u=(s.age-gather)/.42;
   reaction.age=reaction.downEnd;poseCombatReaction(T,actor,reaction,solveFoot,{groundSurface:floor});reaction.age=age;
   blendGesturePose(actor,from,1-u*u*(3-2*u));actor.group.updateMatrixWorld(true);return;
  }
  const u=Math.min(1,(s.age-reaction.downEnd)/Math.max(.1,reaction.maxAge-reaction.downEnd-.15)),to=Math.atan2(s.fx,s.fz)-reaction.lie;
  g.rotation.y=reaction.lie+Math.atan2(Math.sin(to),Math.cos(to))*u*u*(3-2*u);
  poseCombatReaction(T,actor,reaction,solveFoot,{groundSurface:floor});
 }
 // No arm turns faster than an arm can, whatever follows on whatever: degrees a
 // second at a joint. A strike may be twice as quick as a return.
 const limbs=['upper_arm_left','forearm_left','hand_left','upper_arm_right','forearm_right','hand_right'].map(k=>actor.bones.indexOf(actor.B[k]));
 function haste(dt,most){
  if(!previous||!(dt>0))return;const room=most*Math.min(dt,.05)*Math.PI/180;
  for(const i of limbs){const q=actor.bones[i].quaternion,p=previous.rotations[i],a=2*Math.acos(Math.min(1,Math.abs(q.dot(p))));if(a>room)q.copy(rate.copy(p).slerp(q,room/a));}
  actor.group.updateMatrixWorld(true);
 }
 const rate=new T.Quaternion();
 // What the fight does to the face. Small and readable, never theatrical.
 function feel(s,guard){
  const face=actor.face;if(!face)return;
  const mood=s.hp<=0?'기절':s.stage>=3?(s.lift>0||s.age<.5?'놀람':'슬픔'):s.stage?'당황':s.surge>0?'뿌듯':s.id?(s.act===2||s.paid>0||s.tempo===2?'외침':'화남'):s.answer>0?'뿌듯':guard?'의심':'기본';
  if(face.expression!==mood)face.express(mood);
 }
 // What sounds between the last frame of a clip and this one.
 function hear(id,t){
  const from=heard?.id===id&&heard.t<=t?heard.t:-1;for(const [when,name] of cues[id]??[])if(when>from&&when<=t&&(from>=0||t-when<.1))cue(name,actor.group.position);
  heard={id,t};
 }
 function draw(s,dt,w,{actual=null,walking=false,guard=false,rest=!actual}={}){
  const g=actor.group,move=byKey[s.id],record=move?.record;
  const identity=actual??w;
  if(identity!==key){
   clear();key=identity;
   const r=motions.get('claude.stance.'+w);
   stance={record:r,sample:motions.sample(r.id)};
   extra=Object.fromEntries(['drawn','sheathe','load','guard'].flatMap(k=>{const q=motions.get('claude.stance.'+w+'-'+k);return q?[[k,{sample:motions.sample(q.id),id:q.id,duration:q.duration}]]:[];}));
   gear=createGestureProps(T,actor,r,{quality:2,mana:1,persistent:true,getOrigin:()=>g.position,
    getGround:p=>floor(p.x,p.z,p.y),getCamera:()=>camera,lights,...(actual?{actualWeapon:()=>actual}:{})});
  }
  clock+=dt;
  const worn=actual?.userData.worn,busy=!!(s.id||s.shield>0),load=s.load??1;
  if(extra.drawn){
   // Drawn by the first blow; back in the scabbard once it has been quiet.
   if(busy){bared=true;quiet=homing=0;}else if(bared&&!s.stage){quiet+=dt;if(quiet>QUIET){homing+=dt;hear(extra.sheathe.id,homing);if(homing>=extra.sheathe.duration){bared=false;homing=0;}}}
   if(s.hp<=0)homing=0;else guard||=bared;
  }
  if(extra.load&&load<1&&s.hp>0)guard=true;
  const homely=()=>{const h=cast&&homes[cast.record.id];return cast?!!h&&(s.time>=h[0]&&s.time<h[1]||s.time>h[2]):!bared||homing>.5;};
  aloft=Math.min(1,(s.lift||0)*2);
  if(s.lift>0){g.position.y+=s.lift;g.updateMatrixWorld(true);}
  // A guard goes up in a moment and comes down slowly.
  loading+=((extra.load&&load<1&&!busy&&!s.stage&&stride<.5?1:0)-loading)*(1-Math.exp(-(busy?30:11)*dt));if(loading<.004)loading=0;
  if(loading>.5&&!busy)hear(extra.load.id,load*extra.load.duration);
  let placed=null,rod=false;
  const shield=guarded(w)&&!s.stage&&!s.id&&(s.shield>0||s.jolt>0)?1:0;
  raise+=(shield-raise)*(1-Math.exp(-(shield?34:9)*dt));if(s.id||s.stage)raise=0;
  ready+=((guard&&s.stage<3?1:0)-ready)*(1-Math.exp(-8*dt));if(raise>ready)ready=raise;
  if(at&&dt>0){const v=Math.hypot(g.position.x-at[0],g.position.z-at[1])/dt;stride+=((v>.25?1:0)-stride)*(1-Math.exp(-12*dt));}
  at=[g.position.x,g.position.z];
  if(rest&&!thrustPose(s,w)&&!s.stage)applyGestureTargets(T,actor,stance.sample(clock),stance.record,solveFoot,{upperBodyOnly:walking});
  // An action, like a blow that is not a fall, ends in the guard and not in
  // hanging arms: the guard is there underneath before the action lets go.
  else if(ready>.02&&!thrustPose(s,w)&&s.stage<3&&(!record||s.remaining<=1&&s.time>record.duration-.5)){
   // Keep the live gait underneath the authored weapon guard. Poses are mixed as
   // poses: half way between two targets of a hand is no pose at all.
   const gait=captureGesturePose(actor),opt={locomotion:.93*stride*(1-.6*raise)};
   const show=ch=>{blendGesturePose(actor,gait,1);g.updateMatrixWorld(true);applyGestureTargets(T,actor,ch,stance.record,level,opt);};
   const mix=(ch,u)=>{if(u<.002)return;const from=u<.998?captureGesturePose(actor):null;show(ch);if(from)blendGesturePose(actor,from,1-u);};
   const held=(extra.drawn&&bared?extra.drawn:stance).sample(clock),load_=loading>0?extra.load.sample(load*extra.load.duration):null;
   show(held);
   if(homing>0)mix(extra.sheathe.sample(homing),smoothly(homing/.16));
   if(load_){mix(load_,smoothly(loading));rod=loading>.8&&load_.rod[0]>.5;}
   if(raise>.01)mix(guardPose(held,w,1,Math.min(1,(s.jolt||0)/.24),extra.guard?.sample(0)),smoothly(raise));
   blendGesturePose(actor,gait,1-ready);
   if(load_?.gw[0]>0){g.updateMatrixWorld(true);placed=gestureObjectFrame(T,actor,load_,load_.gw[0]*loading);}
  }
  const start=record&&(!cast||cast.record!==record||s.time<cast.elapsed||cast.remaining!==s.remaining);
  // An action given up midway eases into whatever follows.
  if(cast&&!record&&!s.stage)tail={from:previous,age:0};
  if(cast&&(!record||start)){gear.finish();cast=null;}
  if(start)tail=null;
  if(start){
   const [x,z]=record.referenceEnd,curve=rootCurve(record);
   cast={record,curve,root:curve.length?{x,z}:null,sampler:motions.sample(record.id),elapsed:0,
    remaining:s.remaining,from:previous??captureGesturePose(actor),paid:true,speed:1,
    fade:Math.min(.22,move.active[0][0]*.8)||.22,recovery:motionRecoveryStart(record)};
   const ground=floor(s.tx,s.tz,g.position.y)??g.position.y,locked=s.target>=0;
   gear.begin(record,{mana:s.paid?Math.min(3,.5+s.paid/25):0,neutral:!s.paid,nature:natures[s.nature],quality:s.paid?2:w==='jochong'?1:0, // powder burns without mana
    hostile:s.mode>=0?{radius:.35,speed:2.6}:null,
    onCombatQuery:q=>q.kind==='segment'?intercept(q.from,q.to,s.team,move):true,
    aim:{forward:{x:s.fx,y:0,z:s.fz},...(locked?{point:{x:s.tx,y:s.ty+.9,z:s.tz}}:{}),feet:{x:s.tx,y:ground,z:s.tz},place:p=>({...p,y:(floor(p.x,p.z,g.position.y)??p.y)+.025})}});
  }
  if(cast){
   cast.elapsed=s.time;hear(record.id,s.time);if(record.id==='claude.combat.hflash'&&s.time>1.72)bared=false;
   if(cast.root)cast.root.progress=cast.curve[Math.min(cast.curve.length-1,Math.round(s.time*hz))];
   poseAuthoredGesture(T,actor,cast,solveFoot,captureGesturePose(actor),s.time,record.duration,s.remaining>1);
   haste(dt,2000);
   // The effects start from the weapon where it is now.
   g.updateMatrixWorld(true);worn?.hold(Math.max(grip,.98),0,null,homely());gear.update(s.time,dt);
  }else{
   if(tail&&!s.stage){tail.age+=dt;const u=Math.min(1,tail.age/.2);blendGesturePose(actor,tail.from,(1-u)*(1-u)*(1+2*u));if(u>=1)tail=null;}
   gear.idle(dt);
  }
  if(actual&&gear.weapon)gear.weapon.visible=false;
  const type=['','hit','heavy','blast','fatal'][s.stage]||(s.stun?'stun':'');
  if(type){
   if(!reaction||reaction.hit.reaction!==type||s.age<reaction.age){
    reaction=startCombatReaction({reaction:type,origin:{x:s.x-s.awayX,z:s.z-s.awayZ}},s,Math.atan2(s.fx,s.fz),w,motions);
    reaction.from=previous;
   }
   reaction.age=s.stun&&!s.stage?reaction.age+dt:s.age;
   g.rotation.y=reaction.yaw;
   if(!reaction.launch)tumble=null;
   if(reaction.launch&&s.flung&&(tumble||(s.flung!==flung&&s.age<.2&&previous)))thrown(s,dt);
   else{
   if(reaction.launch&&reaction.age>reaction.downEnd&&!reaction.downPose){
    // Joined on the ground (revival or restore): establish that pose first.
    const age=reaction.age;reaction.age=reaction.downEnd;
    poseCombatReaction(T,actor,reaction,solveFoot,{groundSurface:floor});reaction.age=age;
   }
   poseCombatReaction(T,actor,reaction,solveFoot,{groundSurface:floor});
   }
  }else reaction=tumble=null;
  if(!cast&&s.stage<3&&!thrustPose(s,w)&&(ready>.02||type))haste(dt,1150);
  if(worn){
   const want=cast||raise>.01||ready>.25||s.stage&&grip>.5&&(bared||!extra.drawn)?1:0;
   grip+=(want-grip)*(1-Math.exp(-(cast?45:want?13:9)*dt));if(Math.abs(want-grip)<.004)grip=want;
   worn.hold(grip*grip*(3-2*grip),dt,placed,homely());worn.ramrod(rod);
  }
  // Any other weapon turns in the fist as the motion says.
  else if(actual&&actual.parent===actor.B.hand_right&&actor.heldTurn&&!thrustPose(s,w)&&(record||type||ready>.02||rest))turnWeapon(T,actor,actual,actor.heldTurn);
  flung=s.flung;feel(s,guard);
  previous=captureGesturePose(actor);
  // The struck body trembles while contact is frozen. Drawn root only.
  if(s.hold>0&&(s.stage||s.jolt>0)){
   shake=-shake;const n=shake*Math.min(.022,s.hold*.4);
   g.position.x+=s.awayZ*n;g.position.z-=s.awayX*n;g.updateMatrixWorld(true);
  }
 }
 // Both ends of the held blade in the world, for its wake.
 const handle=new T.Vector3(),tip=new T.Vector3();
 function edge(mesh,from=.25){
  const box=mesh?.geometry?.boundingBox;if(!box)return null;
  mesh.updateWorldMatrix(true,false);const low=mesh.userData.handleY??box.min.y;
  if(mesh.userData.weaponTipLocal)tip.copy(mesh.userData.weaponTipLocal);else tip.set(0,box.max.y,0);
  handle.set(0,low,0).lerp(tip,from).applyMatrix4(mesh.matrixWorld);tip.applyMatrix4(mesh.matrixWorld);
  return [handle.x,handle.y,handle.z,tip.x,tip.y,tip.z];
 }
 return {draw,clear,edge,get weaponVisible(){return !!gear?.weapon?.visible;}};
}

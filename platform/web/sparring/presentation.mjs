import {byKey,records,rootCurve,hz,natures} from './session.mjs';
import {createGestureRegistry} from '../../../src/entities/character/gesture-registry.js';
import {createGestureProps} from '../../../src/entities/character/gesture-props.js';
import {poseAuthoredGesture} from '../../../src/entities/character/gesture-lab.js';
import {startCombatReaction,poseCombatReaction} from '../../../src/entities/character/combat-reaction.js';
import {applyGestureTargets,captureGesturePose,blendGesturePose} from '../../../src/entities/character/gesture-retarget.js';
import {createTumble} from './tumble.mjs';
import {guardPose,guarded} from './guards.mjs';
import {maktwoAttackPose,maktwoAttackSpec} from '../../../src/entities/character/attack-pose.js';
import {motionRecoveryStart} from '../../../src/core/skill-fragments.js';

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
export function createCombatView(T,actor,plantFoot,camera,floor,{intercept=()=>null,touch=()=>{},lights=null}={}){
 let gear,key,cast,reaction,stance,previous,clock=0,ready=0,shake=1,aloft=0,tail=null,tumble=null,struck=null,flung,stride=0,at=null,raise=0;
 const plane={y:0,x:0,z:0,dx:0,dz:0},under=(x,z)=>plane.y+(x-plane.x)*plane.dx+(z-plane.z)*plane.dz;
 function clear(){gear?.dispose();gear=cast=reaction=stance=key=previous=tail=tumble=null;flung=undefined;ready=raise=0;if(actor.face&&actor.face.expression!=='기본')actor.face.express('기본');}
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
 // What the fight does to the face. Small and readable, never theatrical.
 function feel(s,guard){
  const face=actor.face;if(!face)return;
  const mood=s.hp<=0?'기절':s.stage>=3?(s.lift>0||s.age<.5?'놀람':'슬픔'):s.stage?'당황':s.surge>0?'뿌듯':s.id?(s.act===2||s.paid>0||s.tempo===2?'외침':'화남'):s.answer>0?'뿌듯':guard?'의심':'기본';
  if(face.expression!==mood)face.express(mood);
 }
 function draw(s,dt,w,{actual=null,walking=false,guard=false,rest=!actual}={}){
  const g=actor.group,move=byKey[s.id],record=move?.record;
  const identity=actual??w;
  if(identity!==key){
   clear();key=identity;
   const r=motions.get('claude.stance.'+w);
   stance={record:r,sample:motions.sample(r.id)};
   gear=createGestureProps(T,actor,r,{quality:2,mana:1,persistent:true,getOrigin:()=>g.position,
    getGround:p=>floor(p.x,p.z,p.y),getCamera:()=>camera,lights,...(actual?{actualWeapon:()=>actual}:{})});
  }
  clock+=dt;
  aloft=Math.min(1,(s.lift||0)*2);
  if(s.lift>0){g.position.y+=s.lift;g.updateMatrixWorld(true);}
  // A guard goes up in a moment and comes down slowly.
  const shield=guarded(w)&&!s.stage&&!s.id&&(s.shield>0||s.jolt>0)?1:0;
  raise+=(shield-raise)*(1-Math.exp(-(shield?34:9)*dt));if(s.id||s.stage)raise=0;
  ready+=((guard&&!s.stage?1:0)-ready)*(1-Math.exp(-8*dt));if(raise>ready)ready=raise;
  if(at&&dt>0){const v=Math.hypot(g.position.x-at[0],g.position.z-at[1])/dt;stride+=((v>.25?1:0)-stride)*(1-Math.exp(-12*dt));}
  at=[g.position.x,g.position.z];
  if(rest&&!thrustPose(s,w)&&!s.stage)applyGestureTargets(T,actor,stance.sample(clock),stance.record,solveFoot,{upperBodyOnly:walking});
  else if(ready>.02&&!record&&!thrustPose(s,w)&&!s.stage){
   // Keep the live gait underneath the authored weapon guard.
   const gait=captureGesturePose(actor);
   // Standing, the whole authored guard shows; on the move only its arms.
   const held=stance.sample(clock);
   applyGestureTargets(T,actor,raise>.01?guardPose(held,w,raise,Math.min(1,(s.jolt||0)/.24)):held,stance.record,level,{locomotion:.93*stride*(1-.6*raise)});
   blendGesturePose(actor,gait,1-ready);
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
   gear.begin(record,{mana:s.paid?Math.min(3,.5+s.paid/25):0,neutral:!s.paid,nature:natures[s.nature],quality:s.paid?2:0,
    hostile:s.mode>=0?{radius:.35,speed:2.6}:null,
    onCombatQuery:q=>q.kind==='segment'?intercept(q.from,q.to,s.team,move):true,
    aim:{forward:{x:s.fx,y:0,z:s.fz},...(locked?{point:{x:s.tx,y:s.ty+.9,z:s.tz}}:{}),feet:{x:s.tx,y:ground,z:s.tz},place:p=>({...p,y:(floor(p.x,p.z,g.position.y)??p.y)+.025})}});
  }
  if(cast){
   cast.elapsed=s.time;
   if(cast.root)cast.root.progress=cast.curve[Math.min(cast.curve.length-1,Math.round(s.time*hz))];
   poseAuthoredGesture(T,actor,cast,solveFoot,captureGesturePose(actor),s.time,record.duration,s.remaining>1);
   g.updateMatrixWorld(true);gear.update(s.time,dt);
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

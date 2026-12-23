// Source-preserving presentation adapter from main b5c3c274.
// The copied closure functions below are the original Studio runtime's
// body/foot/hand/leg paths. Only the host/action decoding and diagnostics
// are new. Physics and camera authority remain outside this adapter.
import {sampleBodySupport,bodySupportCorrection,smoothLocomotionHeight,transitionBodyHeight,groundFootCorrection,anticipateFootStep,footTreadSupport,continueFootTreadTarget,footSoleOffsets,groundIKWeight,groundLegDistance,gaitSupportWeight,groundGaitTarget,hingeSignedAngle,solveGroundHinge} from './src/entities/character/studio-integration.js';
import {pivotFootTarget} from './src/entities/character/schoolyard-motion.js';
import {poseSurfaceHand,fitSurfaceHandReach,guideSurfacePole,surfaceHandTarget,clampArmReach} from './src/entities/character/avatar-motion.js';
const clamp01=x=>Math.max(0,Math.min(1,x));
const phase=(from,to,t)=>{const u=clamp01((t-from)/(to-from));return u*u*(3-2*u);};
const traversalEase=phase;
// Keep the source swing interval but spread velocity through its middle.
// The anchored limb and authoritative traversal clock remain unchanged.
const swingPhase=(from,to,t)=>{
 const u=clamp01((t-from)/(to-from)),edge=.25;
 const dist=x=>x*x*(1-x/3); // integrated quadratic velocity ramp
 if(u<edge)return edge*dist(u/edge)/(1-edge*2/3);
 if(u>1-edge)return 1-edge*dist((1-u)/edge)/(1-edge*2/3);
 return (u-edge/3)/(1-edge*2/3);
};
function traversalEntryBody(action,target,t,out) {
  const {from,entryVia}=action;
  if(!entryVia)return out.copy(from).lerp(target,t);
  const a=from.distanceTo(entryVia),b=entryVia.distanceTo(target),split=a/(a+b);
  return t<split?out.copy(from).lerp(entryVia,traversalEase(0,split,t)):
    out.copy(entryVia).lerp(target,traversalEase(split,1,t));
}

function traversalBody(action,t,out) {
  const {from,to,kind,approach}=action;
  if(kind==="crest"){
    out.copy(from).lerp(to,traversalEase(action.liftFirst?.53:.31,1,t));
    const over=action.over??to.y+.06;
    out.y=from.y+(over-from.y)*traversalEase(0,action.liftFirst?.51:.67,t)-(over-to.y)*traversalEase(action.liftFirst?.91:.75,1,t);
    return out;
  }
  if(kind==="mantle") {
    if(t<.25){
      // Drop clear of an overhang's underside first, then swing out.
      traversalEntryBody(action,approach,traversalEase(approach.y<from.y?.06:0,.25,t),out);
      out.y=from.y+(approach.y-from.y)*traversalEase(0,.10,t);
      return out;
    }
    const lift=traversalEase(.25,.63,t),cross=traversalEase(.63,.92,t),settle=traversalEase(.92,1,t);
    const over=action.over??to.y+.045;
    out.copy(approach).lerp(to,cross);
    out.y=approach.y+(over-approach.y)*lift+(to.y-over)*settle;
    return out;
  }
  if(kind==="latch"&&action.entryVia)return traversalEntryBody(action,to,t,out);
  return out.copy(from).lerp(to,kind==="climb"?traversalEase(.26,1,t):traversalEase(0,1,t));
}

export function decodePoseAction(T,v){
 if(!v)return null;
 if(v.length!==82||v.some(x=>!Number.isFinite(x)))throw Error('Invalid raw traversal pose snapshot');
 const kind=['','mantle','latch','climb','crest'][v[0]];
 if(!kind||v[72]<=0)throw Error('Invalid traversal action kind/duration');
 const vec=i=>new T.Vector3().fromArray(v,i);
 const hold=(i,lip=false)=>v[i+6]?{point:vec(i),normal:vec(i+3),lip}:null;
 const hands=[hold(15,kind==='mantle'),hold(22,kind==='mantle')],feet=[hold(29),hold(36)];
 const prevHands=[hold(43),hold(50)],prevFeet=[hold(57),hold(64)];
 const previous=prevHands.some(Boolean)||prevFeet.some(Boolean)?{hands:prevHands,feet:prevFeet,tilt:v[5]}:null;
 // In the source, a climb owns oldHand/oldFoot, not previous action.
 const moving=v[6],action={kind,surface:{nx:v[2],nz:v[3],meshId:v[8]?v[71]:null},from:vec(9),to:vec(12),tilt:v[4],oldTilt:v[5],moving,pull:!!v[7],duration:v[72],liftFirst:!!v[73],over:v[74],approach:vec(75),entryVia:v[81]?vec(78):null,
 hands,feet,previous:kind==='mantle'||kind==='crest'?previous:null,oldHand:prevHands[moving],oldFoot:prevFeet[1-moving],t:v[1]};
 action.key=JSON.stringify([v[0],v[71],...v.slice(9,15),moving]);
 return action;
}
// Bounded contact correction: visual rig only, never authority.
// The 25 mm target retains margin below the existing 30 mm gate. The
// original 8 cm trial regressed arm continuity; reject infeasible offsets.
export function trialContactTranslation(T,constraints,previous,dt){
 const radius=.04,margin=.025,offset=new T.Vector3(),zero=new T.Vector3();
 const wrists=constraints.filter(c=>c.wrist);
 if(!wrists.length)return offset;
 const violation=(c,p)=>Math.max(0,c.delta.clone().sub(p).length()-c.reach);
 const maxError=p=>Math.max(0,...wrists.map(c=>violation(c,p)));
 const base=maxError(offset);
 if(base<=margin)return zero;
 // Do not perturb a pose that cannot reach the target within the small budget.
 if(base>radius+margin)return zero;
 const balls=constraints.map(c=>({...c,limit:c.wrist?Math.max(c.reach-margin,c.delta.length()-(base-margin)):Math.max(c.reach,c.delta.length())}));
 for(let pass=0;pass<24;pass++)for(const c of balls){
   const d=c.delta.clone().sub(offset),l=d.length();
   if(l>c.limit)offset.addScaledVector(d,1-c.limit/l);
   offset.clampLength(0,radius);
 }
 const candidate=previous.clone().add(offset.clone().sub(previous).clampLength(0,dt*3.6));
 if(maxError(candidate)>=base-1e-6||constraints.some(c=>violation(c,candidate)>violation(c,zero)+1e-5))return zero;
 return candidate;
}
export function createSourcePose(T,actor,host,player,{reachTrial=true}={}){
 const groundSurface=(x,z,y)=>host.floor(x,z,y+.48);
 const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
 const upAxis=new T.Vector3(0,1,0);
 let anchors=null,bodyYaw=0,gaitSpeed=0,bodyY=null,bodyRootY=null,bodyGrounded=false,bodyVelocity=0,visualY=null;
 let lastTraversal=null,traversalTurnFrom=0,poseBlend=null,surfaceMotion=null,legLean=0,legDrop=0,legLeanFrom=0,legDropFrom=0;
 const priorPoseRoot=new T.Vector3(),blendRoot=new T.Vector3(),reachOffset=new T.Vector3(),reachDelta=new T.Vector3(),displacement=new T.Vector3();
 let initialized=false;const contactTrialOffset=new T.Vector3();let trialMaxShift=0;
  function bodyAnchors(){
  if(anchors)return anchors;
  const pivot=id=>new T.Vector3(...actor.data.bones.find(b=>b.id===id).pivot).multiplyScalar(actor.units/1428).add(actor.model.position);
  const chest=pivot('upper_arm_left').add(pivot('upper_arm_right')).multiplyScalar(.5);
  return anchors={chest,eye:chest.clone().add(new T.Vector3(0,.19,.06)),headRest:pivot('head'),
   ankleRest:Math.min(pivot('foot_left').y,pivot('foot_right').y),
   soleOffsets:Object.fromEntries(['left','right'].map(side=>{const rest=footSoleOffsets(T,actor,side);return [side,{rest,world:rest.map(()=>new T.Vector3())}];})),
   legAxes:Object.fromEntries(actor.data.bones.filter(b=>/^(shin|foot)_(left|right)$/.test(b.id)).map(({id,axes:[spec]})=>[id,{...spec,axis:new T.Vector3(...spec.d).normalize()}])),
   kneeFlex:Object.fromEntries(['left','right'].map(side=>[side,actor.data.bones.find(b=>b.id==='shin_'+side)?.axes[0]?.max]))};
 }

  function blendTraversalBoundary(dt,root){
  if(!poseBlend)return;
  poseBlend.elapsed+=dt;
  const weight=1-phase(0,poseBlend.duration,poseBlend.elapsed);
  if(!weight){poseBlend=null;return;}
  actor.group.position.lerp(blendRoot.copy(root).add(poseBlend.offset),weight);
  if(poseBlend.rotation)actor.group.quaternion.slerp(poseBlend.rotation,weight);
  actor.B.pelvis.position.lerp(poseBlend.pelvis,weight);
  for(const [bone,rotation] of poseBlend.joints)bone.quaternion.slerp(rotation,weight);
  actor.group.updateWorldMatrix(true,false);
 }

  const footV=new T.Vector3(),hipV=new T.Vector3(),kneeV=new T.Vector3(),goalV=new T.Vector3(),dirV=new T.Vector3(),poleV=new T.Vector3(),newKnee=new T.Vector3(),oldDir=new T.Vector3(),newDir=new T.Vector3(),qA=new T.Quaternion(),qB=new T.Quaternion(),qParent=new T.Quaternion(),footWorldQ=new T.Quaternion();
 let turnFeet={},gaitFeet={},treadFeet={};
 const turnNeutral=new T.Vector3(),groundForward=new T.Vector3();
 const authoredHipQ=new T.Quaternion(),authoredKneeQ=new T.Quaternion();
 const hingeScratch={axis:new T.Vector3(),cross:new T.Vector3(),lowerBent:new T.Vector3(),sourceDir:new T.Vector3(),sourcePole:new T.Vector3(),sourceZ:new T.Vector3(),targetZ:new T.Vector3(),matrix:new T.Matrix4(),hip:new T.Quaternion(),knee:new T.Quaternion(),srcQ:new T.Quaternion()};
 const hingeUpper=new T.Vector3(),hingeLower=new T.Vector3();

  function fitFeet(a,root,ankleRest,dt,motion){
  const sole=ankleRest*a.group.scale.y;
  const pivot=motion?.pivotWeight??0;
  if(pivot<.005)turnFeet={};else {gaitFeet={};treadFeet={};}
  for(const side of ['left','right']){
   const hip=a.B['thigh_'+side],knee=a.B['shin_'+side],foot=a.B['foot_'+side];
   if(!hip||!knee||!foot)continue;
   foot.getWorldPosition(footV);
   if(pivot>=.005){
    const rest=a.data.bones.find(b=>b.id==='foot_'+side)?.pivot;
    if(rest){
     turnNeutral.set(...rest).multiplyScalar(a.units/1428).add(a.model.position);
     a.group.localToWorld(turnNeutral);
     const step=pivotFootTarget(turnFeet[side],side,motion.pivotPhase,footV,turnNeutral,pivot);
     const surface=groundSurface(step.x,step.z,player.pos.y);
     if(Number.isFinite(surface)&&Math.abs(surface-player.pos.y)<=.5){
      turnFeet[side]=step.state;
      goalV.set(step.x,footV.y+(surface+sole-footV.y)*pivot+step.lift,step.z);
      solveFoot(a,side,goalV,foot.getWorldQuaternion(footWorldQ));
      continue;
     }
     delete turnFeet[side];
    }
   }
   const useGait=pivot<.005&&!player.slide&&gaitSpeed>.15;
   const contact=useGait?groundGaitTarget(gaitFeet[side],side,a.phase,gaitSpeed,footV,sole,player.pos.y,groundSurface,dt):null;
   if(contact?.state)gaitFeet[side]=contact.state;else delete gaitFeet[side];
   const x=contact?.x??footV.x,z=contact?.z??footV.z;
   const surface=groundSurface(x,z,player.pos.y);
   if(!Number.isFinite(surface)||Math.abs(surface-player.pos.y)>.5){delete treadFeet[side];continue;}
   const delta=surface+sole-footV.y;
   // Swing feet retain lift, except for penetration correction. A supported
   // ankle may follow a bounded world-space anchor, rather than sliding.
   const blend=useGait?clamp01((gaitSpeed-.15)/.5):0;
   const stance=1-blend+blend*gaitSupportWeight(a.phase,side);
   let vertical=groundFootCorrection(delta,stance);
   // A swing ankle must start climbing before its sample crosses a riser.
   // Keep exact tread collision and the existing stance/leg reach policy.
   if(useGait){
    const ahead=anticipateFootStep(x,z,surface,player.pos.y,player.vel.x,player.vel.z,groundSurface,contact?.weight??0);
    if(ahead>surface)vertical=Math.max(vertical,Math.min(.27,ahead+sole-footV.y));
   }
   foot.getWorldQuaternion(footWorldQ);
   // A tread can intersect a toe or heel while the ankle still samples the
   // lower tread. Use actual rest-sole offsets, including foot pitch.
   // Also handle stopping on the boundary (no velocity required for exact
   // footprint clearance). Ordinary flat/continuous surfaces are untouched.
   if(!player.slide&&pivot<.005&&a.distanceLevel!==2){ // toes on a tread are not told apart from afar
    const samples=bodyAnchors().soleOffsets[side],scale=a.units*a.group.scale.x;
    for(let i=0;i<samples.rest.length;i++)samples.world[i].copy(samples.rest[i]).multiplyScalar(scale).applyQuaternion(footWorldQ);
    const edgeGuard=player.pos.y-surface>.06||Number.isFinite(treadFeet[side]);
    const tread=footTreadSupport(x,z,surface,player.pos.y,player.vel.x,player.vel.z,samples.world,groundSurface,contact?.weight??0,edgeGuard);
     const target=continueFootTreadTarget(treadFeet[side],tread,footV.y+vertical,dt);
     if(target!==null){
      vertical=Math.max(vertical,Math.min(.48,target-footV.y));
      treadFeet[side]=footV.y+vertical;
     }else delete treadFeet[side];
    }else delete treadFeet[side];
   const weight=groundIKWeight(vertical,Math.hypot(x-footV.x,z-footV.z));
   if(!weight)continue;
   goalV.set(x,footV.y+vertical,z);
   solveFoot(a,side,goalV,footWorldQ,null,bodyAnchors().kneeFlex[side]??135,weight);
  }
 }
 function limitLegHinge(bone,spec,motion=null,dt=0){
  const q=bone.quaternion,angle=wrap(hingeSignedAngle(q,spec.axis));
  const minimum=spec.min*Math.PI/180,maximum=spec.max*Math.PI/180;
  let target=Math.max(minimum,Math.min(maximum,angle));
  if(motion){
   // The nearest signed twist can wrap at 180 degrees. Track the applied
   // ankle flexion so the foot cannot jump between the two hinge stops.
   const prior=motion.ankle??target,delta=target-prior;
   target=motion.ankle=prior+Math.max(-8*dt,Math.min(8*dt,delta));
  }
  q.setFromAxisAngle(spec.axis,target);
 }
 function solveFoot(a,side,target,rotation,preferredPole=null,groundFlex=null,weight=1,legMotion=null,dt=0,minFlex=0){
  const hip=a.B['thigh_'+side],knee=a.B['shin_'+side],foot=a.B['foot_'+side];
  const scale=a.units*a.group.scale.x;
  hip.getWorldPosition(hipV);knee.getWorldPosition(kneeV);foot.getWorldPosition(footV);
  dirV.copy(target).sub(hipV);
  const l1=knee.position.length()*scale,l2=foot.position.length()*scale;
  const d=groundFlex===null?Math.min(l1+l2-.001,Math.max(Math.abs(l1-l2)+.005,dirV.length())):groundLegDistance(l1,l2,dirV.length(),groundFlex);
  if(dirV.lengthSq()<1e-8)return;
  dirV.normalize();
  if(preferredPole)poleV.copy(preferredPole);
  else poleV.copy(kneeV).sub(hipV);
  poleV.addScaledVector(dirV,-poleV.dot(dirV));
  if(groundFlex!==null&&!preferredPole){
   // The projected authored knee can become singular or cross the ankle line
   // as the target moves backward. Keep the bend in the anatomical forward
   // hemisphere; retain authored lateral bias when it is well conditioned.
   groundForward.set(0,0,1).transformDirection(a.group.matrixWorld);
   groundForward.addScaledVector(dirV,-groundForward.dot(dirV));
   if(groundForward.lengthSq()>1e-7){
    groundForward.normalize();
    const forward=poleV.dot(groundForward),blend=clamp01(forward/.045);
    if(blend>0)poleV.normalize();else poleV.copy(groundForward);
    poleV.lerp(groundForward,1-blend);
   }
  }
  if(poleV.lengthSq()<1e-7){poleV.set(0,0,1).transformDirection(a.group.matrixWorld);poleV.addScaledVector(dirV,-poleV.dot(dirV));}
  if(poleV.lengthSq()<1e-7)return;
  poleV.normalize();
  if(groundFlex!==null){
   const joint=a.data?.bones.find(b=>b.id==='shin_'+side);
   if(joint?.axes.length===1){
    hingeUpper.copy(knee.position).multiplyScalar(scale);hingeLower.copy(foot.position).multiplyScalar(scale);
    const min=Math.max(minFlex,legMotion?10:0);
    const spec=min?{...joint.axes[0],min:Math.max(min,joint.axes[0].min)}:joint.axes[0];
    if(legMotion)guideSurfacePole(T,poleV,dirV,legMotion,dt);
    const solution=solveGroundHinge(T,hingeUpper,hingeLower,spec,d,knee.quaternion,dirV,poleV,hingeScratch);
    if(!solution)return;
    hip.parent.getWorldQuaternion(qParent);
    hip.quaternion.slerp(qParent.invert().multiply(solution.hip),weight);
    knee.quaternion.slerp(solution.knee,weight);
    foot.parent.getWorldQuaternion(qParent);
    foot.quaternion.copy(qParent.invert().multiply(rotation));
    return;
   }
  }
  const along=(d*d+l1*l1-l2*l2)/(2*d);
  newKnee.copy(hipV).addScaledVector(dirV,along).addScaledVector(poleV,Math.sqrt(Math.max(0,l1*l1-along*along)));
  goalV.copy(hipV).addScaledVector(dirV,d);
  if(weight<1){authoredHipQ.copy(hip.quaternion);authoredKneeQ.copy(knee.quaternion);}
  oldDir.copy(kneeV).sub(hipV).normalize();newDir.copy(newKnee).sub(hipV).normalize();
  hip.getWorldQuaternion(qA);qA.premultiply(qB.setFromUnitVectors(oldDir,newDir));
  hip.parent.getWorldQuaternion(qParent);hip.quaternion.copy(qParent.invert().multiply(qA));
  knee.getWorldPosition(kneeV);foot.getWorldPosition(footV);
  oldDir.copy(footV).sub(kneeV).normalize();newDir.copy(goalV).sub(kneeV).normalize();
  knee.getWorldQuaternion(qA);qA.premultiply(qB.setFromUnitVectors(oldDir,newDir));
  knee.parent.getWorldQuaternion(qParent);knee.quaternion.copy(qParent.invert().multiply(qA));
  if(weight<1){
   // Blend both solved local joints against the same pre-IK authored pose.
   // Recompute the foot's local rotation afterwards to keep its world orientation.
   hip.quaternion.slerp(authoredHipQ,1-weight);
   knee.quaternion.slerp(authoredKneeQ,1-weight);
  }
  foot.parent.getWorldQuaternion(qParent);foot.quaternion.copy(qParent.invert().multiply(rotation));
 }


  const traversalYaw=new T.Quaternion(),traversalLean=new T.Quaternion(),xAxis=new T.Vector3(1,0,0);
 const surfaceBasis=new T.Matrix4();
 function fitMantleSoles(action,floor,guarded=false){
  const {nx,nz}=action.surface,out=new T.Vector3(nx,0,nz),across=new T.Vector3(nz,0,-nx);
  const edge=action.hands.every(h=>h.lip&&h.normal.y>.999)?action.hands[0].point:null;
  const {soleOffsets,legAxes,kneeFlex}=bodyAnchors(),sample=new T.Vector3(),pole=new T.Vector3();
  for(const side of ['left','right']){
   const foot=actor.B['foot_'+side],ankle=foot.getWorldPosition(new T.Vector3());
   const hip=actor.B['thigh_'+side].getWorldPosition(new T.Vector3());
   const rotation=foot.getWorldQuaternion(new T.Quaternion());
   for(let attempt=0;attempt<2;attempt++){
    let lift=0,away=0;
    for(const rest of soleOffsets[side].rest){
     foot.localToWorld(sample.copy(rest));
     lift=Math.max(lift,floor+.006-sample.y);
     if(edge){
      const depth=(edge.x-sample.x)*nx+(edge.z-sample.z)*nz;
      away=Math.max(away,depth*phase(0,.09,edge.y-sample.y));
     }
    }
    foot.getWorldPosition(ankle);
    const tooHigh=guarded&&ankle.y>hip.y-.14;
    if(Math.max(lift,away)<.002&&!tooHigh)break;
    ankle.addScaledVector(out,away);
    ankle.y+=lift;
    // The post-blend sole pass must not undo the transfer's hip-relative
    // bound, even when a sole sample requests more vertical clearance.
    if(guarded)ankle.y=Math.min(ankle.y,hip.y-.14);
    pole.subVectors(ankle,hip).crossVectors(across,pole);
    const flex=guarded?Math.max(0,hingeSignedAngle(actor.B['shin_'+side].quaternion,legAxes['shin_'+side].axis)*180/Math.PI):0;
    solveFoot(actor,side,ankle,rotation,pole,kneeFlex[side],1,null,0,flex);
    limitLegHinge(foot,legAxes['foot_'+side]);
   }
  }
 }
 // Pitch about the shoulders to make room for a forward knee bend.
 // The foot holds and collision root stay fixed.
 function fitTraversalLegs(limbs,across,t,dt){
  const scale=actor.units*actor.group.scale.x;
  const supports=limbs.filter(limb=>limb.foot&&limb.footWeight>0).map(({side,foot,footWeight})=>{
   const bone=actor.B['thigh_'+side],shin=actor.B['shin_'+side],ankle=actor.B['foot_'+side];
   const toes=upAxis.clone().addScaledVector(foot.normal,-foot.normal.y).normalize();
   return {foot,footWeight,hip:bone.getWorldPosition(new T.Vector3()),
    ankle:foot.point.clone().addScaledVector(foot.normal,.115).addScaledVector(toes,-.026),
    upper:shin.position.length()*scale,lower:ankle.position.length()*scale};
  });

  const shoulders=actor.B.upper_arm_left.getWorldPosition(new T.Vector3())
   .lerp(actor.B.upper_arm_right.getWorldPosition(new T.Vector3()),.5);
  const hip=new T.Vector3(),dir=new T.Vector3(),pole=new T.Vector3();
  let drop=0;
  const hingeClear=angle=>{
   const pitch=traversalLean.setFromAxisAngle(across,-angle);
   const rotatedHip=rest=>hip.copy(rest).sub(shoulders).applyQuaternion(pitch).add(shoulders);
   // A long planted leg can limit the shoulder pivot. Lower the body by
   // the small amount needed to keep that ankle within anatomical reach.
   drop=0;
   if(angle>0)for(const {hip:rest,ankle,upper,lower,footWeight} of supports){
    const p=rotatedHip(rest),reach=upper+lower+.004;
    const dx=p.x-ankle.x,dz=p.z-ankle.z;
    const yReach=Math.sqrt(Math.max(0,reach*reach-dx*dx-dz*dz));
    drop=Math.max(drop,Math.min(.095,p.y-ankle.y-yReach)*footWeight);
   }
   return supports.every(({foot,footWeight,hip:rest,ankle,upper,lower})=>{
    const p=rotatedHip(rest);p.y-=drop;
    dir.subVectors(ankle,p);
    const distance=Math.max(.001,Math.min(upper+lower-.001,dir.length()));
    dir.normalize();
    pole.crossVectors(across,dir).normalize();
    const along=(distance*distance+upper*upper-lower*lower)/(2*distance);
    const bend=Math.sqrt(Math.max(0,upper*upper-along*along));
    const knee=p.addScaledVector(dir,along).addScaledVector(pole,bend);
    // Ease in clearance as the incoming foot finishes acquiring its hold.
    return knee.sub(foot.surfacePoint??foot.point).dot(foot.normal)>=.035*footWeight-.12*(1-footWeight);
   });
  };
  let lean=0;
  if(!hingeClear(0)){
   let hi=.36;
   for(let i=0;i<7;i++){
    const middle=(lean+hi)*.5;
    if(hingeClear(middle))hi=middle;else lean=middle;
   }
   lean=hi;
   hingeClear(lean);
  }
  const blend=phase(0,.16,t);
  const track=(value,start,target,rate)=>{
   const delta=start+(target-start)*blend-value,limit=rate*dt;
   return value+Math.max(-limit,Math.min(limit,delta));
  };
  legLean=track(legLean,legLeanFrom,lean,3.5);
  legDrop=track(legDrop,legDropFrom,drop,.85);
  if(!legLean&&!legDrop)return;
  const pitch=traversalLean.setFromAxisAngle(across,-legLean);
  actor.group.position.sub(shoulders).applyQuaternion(pitch).add(shoulders).y-=legDrop;
  actor.group.quaternion.premultiply(pitch);
  actor.group.updateWorldMatrix(true,false);
 }
 function poseTraversal(action,t,root,dt,startFloor,guardedFloor=null){
  const {kind,surface,previous}=action;
  const outward=new T.Vector3(surface.nx,0,surface.nz),uphill=outward.clone().negate();
  const across=new T.Vector3(surface.nz,0,-surface.nx);
  const mantle=kind==='mantle',crest=kind==='crest';
  const rise=action.to.y-action.from.y;
  const lowStep=startFloor!==null&&rise<=1.10;
  const guardedStep=guardedFloor!==null;
  const treadRise=action.to.y-(guardedFloor??startFloor);
  const shoulderStep=guardedStep&&treadRise>=1.28;
  const waistStep=(lowStep||guardedStep)&&treadRise>=.80&&treadRise<=.90;
  const slopedMantle=lowStep&&!waistStep&&surface.meshId&&action.hands.some(hold=>hold.normal.y<.995);
  const settle=phase(.77,1,t),reach=phase(0,.25,t),pull=phase(.24,.66,t);
  const step=phase(.26,1,t),lift=kind==='latch'?phase(0,1,t):step;
  let lean=action.tilt*lift+(action.oldTilt??previous?.tilt??(kind==='latch'?0:action.tilt))*(1-lift);
  let crouch=0;
  actor.group.position.copy(root);
  if(mantle){
   // The standing collision volume goes over the edge first. The rig stays
   // tucked underneath it until the knees and hips have crossed the lip.
   const low=clamp01((1.31-rise)/.85);
   const down=action.from.y-(lowStep?.37:.57)*low*reach;
   const tuck=Math.max(down,action.to.y-.81);
   const raised=Math.max(tuck,action.to.y-.56);
   const folded=down+(tuck-down)*pull+(raised-tuck)*phase(.57,.76,t);
   actor.group.position.y=folded+(action.to.y-folded)*settle;
   lean=(previous?.tilt??0)*(1-reach);
   crouch=Math.max(low*reach,.82*pull)*(1-settle);
  }else if(crest){
   lean=(previous?.tilt??0)*(1-phase(.14,.84,t));
   crouch=.30*Math.sin(t*Math.PI);
  }
  actor.group.quaternion.copy(traversalYaw.setFromAxisAngle(upAxis,bodyYaw)).multiply(traversalLean.setFromAxisAngle(xAxis,lean));
  actor.B.pelvis.position.copy(actor.rest.pelvis);
  actor._combatStance=null;
  const curl=mantle?phase(.3,.68,t)*(1-settle)*(lowStep?.38:1):0;
  const climbing=!(mantle||crest),turn=climbing&&action.moving!==undefined?(action.moving===0?-1:1)*Math.sin(t*Math.PI):0;
  const transfer=climbing?0:previous?phase(0,.24,t):1;
  const authored=(from,to)=>from+(to-from)*transfer;
  actor.pose({
   waist:[-authored(4,mantle?9+41*crouch:4),turn*5],ribcage:[-authored(3,mantle?10*crouch:3),turn*8],
   neck:[authored(6,mantle?crouch*16:6)],head:[0,authored(7,mantle?crouch*10:7)],
   thigh_left:[authored(28,14+curl*84),2],shin_left:[authored(43,13+curl*84)],
   thigh_right:[authored(32,10+curl*66),2],shin_right:[authored(48,13+curl*78)],
   upper_arm_left:[authored(42,mantle?22+22*pull:42),8],forearm_left:[36,0],
   upper_arm_right:[authored(42,mantle?17+22*pull:42),8],forearm_right:[36,0]
  });
  actor.group.updateWorldMatrix(true,false);
  const swing=(from,to,progress,clearance)=>{
   const normal=from.normal.clone().lerp(to.normal,progress).normalize();
   const surfacePoint=from.point.clone().lerp(to.point,progress);
   const point=surfacePoint.clone().addScaledVector(normal,Math.sin(progress*Math.PI)*clearance);
   return {point,surfacePoint,normal,lip:(from.lip?1-progress:0)+(to.lip?progress:0)};
  };
  const sole=bodyAnchors().ankleRest*actor.group.scale.y;
  const limbs=[];
  const legAcross=xAxis.clone().applyQuaternion(traversalYaw).negate();
  // Across is opposite the actor's local +X when facing into the surface.
  // Local +X is anatomical left: negative across belongs to the left limbs.
  for(const [i,side] of ['left','right'].entries()){
   const sign=i===0?-1:1;
   let hand=action.hands?.[i]??previous?.hands[i],handWeight=1;
   let foot=action.feet?.[i]??previous?.feet[i],footWeight=1;
   if(kind==='latch'){
    handWeight=phase(i*.04,.83+i*.13,t);
    footWeight=phase(.04+i*.05,.88+i*.10,t);
   }else if(kind==='climb'){
    if(i===action.moving)hand=swing(action.oldHand,hand,swingPhase(.035,.55,t),.13);
    else foot=swing(action.oldFoot,foot,phase(.36,.94,t),.14);
   }else if(mantle){
    if(previous)hand=swing(previous.hands[i],hand,reach,.07);
    else handWeight=phase(i*.04,.21+i*.04,t);
    handWeight*=1-phase(.59+i*.038,.79+i*.052,t);
    footWeight=action.pull?1-phase(.02+i*.03,.14+i*.03,t):1-phase(.15+i*.12,.58+i*.12,t);
   }else if(crest){
    handWeight=1-phase(.15+i*.11,.58+i*.11,t);
    footWeight=1-phase(.10+i*.12,.49+i*.12,t);
   }
   let fingers,palm,pole;
   if(hand){
    const lip=Number(hand.lip??0);
    fingers=upAxis.clone().addScaledVector(hand.normal,-hand.normal.y).normalize().lerp(uphill,lip).normalize();
    palm=hand.point.clone().addScaledVector(hand.normal,.018+.011*lip).addScaledVector(uphill,.014*lip);
    // The released limb lifts away before merging back to the arm swing.
    if(mantle&&t>.59)palm.addScaledVector(upAxis,phase(.60,.82,t)*.12);
    pole=across.clone().multiplyScalar(sign*.65).addScaledVector(outward,.27).addScaledVector(upAxis,-.71);
   }
   limbs.push({i,side,sign,hand,foot,handWeight,footWeight,fingers,palm,pole});
  }
  // Every contact stage uses the same torso fit, including the first frame
  // of a pull-up while the previous holds still carry the body.
  reachDelta.copy(fitSurfaceHandReach(T,actor,limbs,outward)).sub(reachOffset);
  reachOffset.add(reachDelta.clampLength(0,3.6*dt));
  actor.group.position.add(reachOffset);
  actor.group.updateWorldMatrix(true,false);
  fitTraversalLegs(limbs,legAcross,t,dt);
  if(reachTrial&&kind==='climb'){
   const scale=actor.units*actor.group.scale.x,constraints=[];
   for(const h of limbs){
    const {i,side,hand,foot,palm,fingers}=h;
    if(hand&&(i!==action.moving||t>=.56)){
     const delta=surfaceHandTarget(T,actor,side,palm,hand.normal,fingers).wrist.sub(actor.B['upper_arm_'+side].getWorldPosition(new T.Vector3()));
     const l1=actor.B['forearm_'+side].position.length()*scale,l2=actor.B['hand_'+side].position.length()*scale;
     constraints.push({wrist:true,delta,reach:clampArmReach(l1,l2,Infinity)});
    }
    if(foot&&h.footWeight>=.99){
     const toes=upAxis.clone().addScaledVector(foot.normal,-foot.normal.y).normalize();
     const delta=foot.point.clone().addScaledVector(foot.normal,.115).addScaledVector(toes,-.026).sub(actor.B['thigh_'+side].getWorldPosition(new T.Vector3()));
     constraints.push({wrist:false,delta,reach:(actor.B['shin_'+side].position.length()+actor.B['foot_'+side].position.length())*scale-.001});
    }
   }
   contactTrialOffset.copy(trialContactTranslation(T,constraints,contactTrialOffset,dt));
   trialMaxShift=Math.max(trialMaxShift,contactTrialOffset.length());actor.group.position.add(contactTrialOffset);actor.group.updateWorldMatrix(true,false);
  }else contactTrialOffset.set(0,0,0);
  for(const {i,side,sign,hand,foot,handWeight,footWeight,fingers,palm,pole} of limbs){
   if(hand){
    actor.grip(side,.055+.095*Number(hand.lip??0));
    poseSurfaceHand(T,actor,side,palm,hand.normal,fingers,pole,handWeight,surfaceMotion[side].arm,dt);
   }else actor.grip(side,.08);
   const footBone=actor.B['foot_'+side];
   const kneePole=uphill.clone().addScaledVector(across,sign*.045).addScaledVector(upAxis,.46);
   if(foot&&footWeight>0){
    const normal=foot.normal,fingers=upAxis.clone().addScaledVector(normal,-normal.y).normalize();
    const ankle=foot.point.clone().addScaledVector(normal,.115).addScaledVector(fingers,-.026);
    const rotation=new T.Quaternion().setFromRotationMatrix(surfaceBasis.makeBasis(
     new T.Vector3().crossVectors(normal,fingers),normal,fingers));
    const target=footBone.getWorldPosition(new T.Vector3()).lerp(ankle,footWeight);
    const hip=actor.B['thigh_'+side].getWorldPosition(new T.Vector3());
    // The body's interpolated heading supplies one sagittal bend plane.
    // Keep flexion on the forward side of the thigh throughout contact.
    kneePole.crossVectors(legAcross,target.clone().sub(hip));
    solveFoot(actor,side,target,footBone.getWorldQuaternion(new T.Quaternion()).slerp(rotation,footWeight),
     kneePole,bodyAnchors().kneeFlex[side],footWeight,surfaceMotion[side].leg,dt);
   }
   if(lowStep||guardedStep){
    // Push off the lower tread, then lift each sole before crossing the lip.
    const footFloor=guardedFloor??startFloor;
    const start=action.from.clone().addScaledVector(across,sign*.105).addScaledVector(outward,i===0?.065:.12);
    start.y=(groundSurface?.(start.x,start.z,footFloor)??footFloor)+sole;
    const target=action.to.clone().addScaledVector(across,sign*.105).addScaledVector(uphill,i===0?.125:-.055);
    target.y=(groundSurface?.(target.x,target.z,action.to.y)??action.to.y)+sole;
    const lift=shoulderStep?phase(.38+i*.09,.76+i*.04,t):(waistStep||guardedStep)?phase(.46+i*.09,.76+i*.04,t):
     slopedMantle?phase(.29+i*.12,.69+i*.10,t):phase(.32+i*.12,.60+i*.13,t);
    let cross=shoulderStep?phase(.75+i*.06,.94+i*.05,t):(waistStep||guardedStep)?phase(.79+i*.04,.94+i*.05,t):
     slopedMantle?phase(.69+i*.09,.92+i*.06,t):phase(.58+i*.13,.82+i*.12,t);
    const lower=shoulderStep?phase(.88+i*.045,.97+i*.03,t):(waistStep||guardedStep)?phase(.87+i*.055,.96+i*.04,t):
     slopedMantle?phase(.80+i*.08,.94+i*.055,t):phase(.73+i*.12,.91+i*.08,t);
    const over=Math.max(start.y,target.y)+.13;
    const hip=actor.B['thigh_'+side].getWorldPosition(new T.Vector3());
    // Do not transfer across the lip before the hip permits a foot target
    // above the tread without an inverted thigh.
    if(guardedStep)cross*=phase(target.y+.14,target.y+.24,hip.y);
    const ankle=start.lerp(target,cross);
    ankle.y+=lift*(over-ankle.y)*(1-lower);
    // Keep the lifting ankle below the hip so the thigh cannot follow
    // it around the hip while the torso is still below the ledge.
    if(guardedStep||waistStep)ankle.y=Math.min(ankle.y,hip.y-.14);
    else if(slopedMantle)ankle.y=Math.min(ankle.y,hip.y-.07);
    const leg=ankle.clone().sub(hip);
    kneePole.crossVectors(across,leg);
    // A straight leg during lift is a singular reach: a small change
    // in ankle distance creates a disproportionately large knee rotation.
    const flex=guardedStep?24*phase(.03,.25,lift)*(1-lower):0;
    solveFoot(actor,side,ankle,traversalYaw,kneePole,bodyAnchors().kneeFlex[side],1,null,0,flex);
   }else if(mantle||crest){
    const plant=phase(.64+i*.10,.86+i*.105,t);
    if(plant>0){
     const target=action.to.clone().addScaledVector(across,sign*.125).addScaledVector(uphill,i===0?.125:-.055);
     target.y=(groundSurface?.(target.x,target.z,action.to.y)??action.to.y)+sole;
     const lift=Math.sin(plant*Math.PI)*.13;
     // Lift the free ankle before the body finishes crossing the lip.
     // Applying the arc to the target before interpolation attenuates the
     // early lift by plant a second time, dragging the foot along the face.
     if(!mantle)target.y+=lift;
     const blend=footBone.getWorldPosition(new T.Vector3()).lerp(target,plant);
     if(mantle)blend.y+=lift;
     solveFoot(actor,side,blend,footBone.getWorldQuaternion(new T.Quaternion()).slerp(traversalYaw,plant),
      kneePole,bodyAnchors().kneeFlex[side],phase(0,.55,plant),surfaceMotion[side].leg,dt);
    }
   }
  }
  return limbs;
 }

 function reset(){
  initialized=false;contactTrialOffset.set(0,0,0);trialMaxShift=0;lastTraversal=null;poseBlend=null;bodyY=bodyRootY=visualY=null;bodyGrounded=false;bodyVelocity=0;gaitSpeed=0;turnFeet={};gaitFeet={};treadFeet={};
 }
 function update(state,previous,alpha,dt,yaw,animate){
  const root=new T.Vector3(...state.slice(0,3)),action=decodePoseAction(T,state[12]?host.poseAction():null);
  const grounded=!!state[8]&&!state[10],speed=Math.hypot(state[5],state[7]);
  player.pos.set(...state.slice(0,3));
  // Original Player.advance presentation only: use previous simulation
  // sample and residual fixed-step time. Clamp against exact support.
  if(action){
   action.t=clamp01(action.t-(1-alpha)/(60*action.duration));
   traversalBody(action,action.t,root);visualY=root.y;
  }else{
   if(previous&&previous[3]<=state[3]&&state[3]-previous[3]<=1)root.set(...previous.slice(0,3)).lerp(new T.Vector3(...state.slice(0,3)),alpha);
   if(grounded){const target=root.y,old=visualY??target;visualY=Math.max(target-.13,Math.min(target+.13,target+(old-target)*Math.exp(-dt*23)));root.y=visualY;}
   else visualY=root.y;
   const floor=host.floor(root.x,root.z,Math.max(previous?.[1]??state[1],state[1])+.002);
   if(Number.isFinite(floor))root.y=Math.max(root.y,floor);
   visualY=root.y;
  }
  if(initialized&&Boolean(action)!==Boolean(lastTraversal)){
   poseBlend={offset:actor.group.position.clone().sub(priorPoseRoot),rotation:action?actor.group.quaternion.clone():null,pelvis:actor.B.pelvis.position.clone(),joints:Object.values(actor.B).map(bone=>[bone,bone.quaternion.clone()]),duration:action?(action.kind==='mantle'?.19:.20):.26,elapsed:0};
  }
  const bodyReset=!initialized;initialized=true;priorPoseRoot.copy(root);
  let contacts=0,wristGap=0,plantedHands=0;
  if(action){
   const yaw=Math.atan2(-action.surface.nx,-action.surface.nz);
   if(!lastTraversal){surfaceMotion={left:{arm:{},leg:{}},right:{arm:{},leg:{}}};reachOffset.set(0,0,0);contactTrialOffset.set(0,0,0);legLean=legDrop=0;}
   if(action.key!==lastTraversal?.key){traversalTurnFrom=lastTraversal?bodyYaw:yaw;legLeanFrom=legLean;legDropFrom=legDrop;}
   bodyYaw=yaw+wrap(traversalTurnFrom-yaw)*(1-phase(0,.44,action.t));
   lastTraversal=action;gaitSpeed=0;bodyY=null;bodyGrounded=false;bodyVelocity=0;turnFeet={};gaitFeet={};treadFeet={};
   const floor=action.kind==='mantle'&&!action.previous&&!action.pull?groundSurface(action.from.x,action.from.z,action.from.y):undefined;
   const tread=Number.isFinite(floor)&&Math.abs(floor-action.from.y)<.12?floor:null;
   const guardedFloor=Number.isFinite(floor)&&action.from.y-floor>=-.12&&action.from.y-floor<=.65&&action.to.y-floor>=.55&&action.to.y-floor<=1.48&&action.hands?.length===2&&action.hands.every(h=>h.lip&&h.normal.y>.995)?floor:null;
   const limbs=poseTraversal(action,action.t,root,dt,tread,guardedFloor);
   blendTraversalBoundary(dt,root);
   for(const side of ['left','right']){
    limitLegHinge(actor.B['shin_'+side],bodyAnchors().legAxes['shin_'+side]);
    limitLegHinge(actor.B['foot_'+side],bodyAnchors().legAxes['foot_'+side],surfaceMotion[side].leg,dt);
   }
   if(tread!==null||guardedFloor!==null)fitMantleSoles(action,tread??guardedFloor,guardedFloor!==null);
   actor.group.updateWorldMatrix(true,false);
   for(const h of limbs){
    if(h.hand&&h.handWeight>0)contacts++;
    if(h.foot&&h.footWeight>0)contacts++;
    if(h.hand&&h.handWeight>=.99){const target=surfaceHandTarget(T,actor,h.side,h.palm,h.hand.normal,h.fingers).wrist;wristGap=Math.max(wristGap,actor.B['hand_'+h.side].getWorldPosition(new T.Vector3()).distanceTo(target));plantedHands++;}
   }
  }else{
   lastTraversal=null;bodyYaw=yaw;actor.group.rotation.set(0,yaw,0);
   const support=grounded?sampleBodySupport(root,state[1],state[5],state[7],groundSurface):{y:root.y,stepped:false};
   gaitSpeed+=(speed-gaitSpeed)*(1-Math.exp(-dt*12));
   actor.group.position.copy(root);actor.group.position.y=support.y;
   const motion=animate(gaitSpeed);
   let desired=0;
   if(grounded&&!actor._combatStance){
    const errors=[],gaitBlend=!player.slide&&(motion?.pivotWeight??0)<.005?clamp01((gaitSpeed-.15)/.5):0;
    for(const side of ['left','right']){
     const foot=actor.B['foot_'+side].getWorldPosition(displacement),surface=groundSurface(foot.x,foot.z,state[1]);
     if(Number.isFinite(surface)&&Math.abs(surface-state[1])<=.5){const weight=1-gaitBlend+gaitBlend*gaitSupportWeight(actor.phase,side);if(weight>0)errors.push((surface+bodyAnchors().ankleRest*actor.group.scale.y-foot.y)*weight);}
    }
    desired=bodySupportCorrection(errors,support.stepped);
   }
   if(grounded&&bodyGrounded&&!bodyReset&&Number.isFinite(bodyY)){
    const smooth=smoothLocomotionHeight(bodyY,bodyVelocity,support.y+desired,dt,gaitSpeed);bodyY=smooth.y;bodyVelocity=smooth.velocity;
   }else{bodyY=transitionBodyHeight(bodyY,bodyRootY,root.y,support.y+desired,dt,grounded,bodyGrounded,speed,bodyReset);bodyVelocity=0;}
   bodyRootY=root.y;bodyGrounded=grounded;actor.group.position.y=bodyY;
   if(grounded&&!actor._combatStance)fitFeet(actor,actor.group.position,bodyAnchors().ankleRest,dt,motion);else{turnFeet={};gaitFeet={};treadFeet={};}
   blendTraversalBoundary(dt,root);
  }
  actor.group.updateWorldMatrix(true,false);
  return {yaw:bodyYaw,contacts,wristGap,plantedHands,trialMaxShift,visualY:actor.group.position.y,renderY:root.y,tilt:action?.tilt??0,kind:action?.kind??''};
 }
 return {update,reset,solveFoot};
}

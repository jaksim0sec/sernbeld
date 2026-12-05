import {advanceTurn,combatTurn,locomotionTurn,nearestTurn,turnDuration,turnFrameTime,viewTilt} from './presentation-turn.js';
import {captureGesturePose} from './gesture-retarget.js';
import {interruptsPlayerCast,poseCombatReaction} from './combat-reaction.js';
import {applyCombatReaction} from '../../core/combat-resolver.js';
import {normalizeStudioCharacter} from './appearance.js';
import {pivotFootTarget} from './schoolyard-motion.js';
import {createWeaponDissolve} from './weapon-dissolve.js';
import {createCarryPresentation,carryActivity,applyWeaponCarry,applyFirstPersonCarry} from './weapon-carry.js';
import {animatePlayer,armTargets,mountWeapon,poseGrip,poseSurfaceHand,fitSurfaceHandReach,guideSurfacePole} from './avatar-motion.js';
const ONE_HANDED_WEAPONS=new Set(['apprentice_dagger','training_sword','woodcutter_axe']);
const clamp01=x=>Math.max(0,Math.min(1,x));
const phase=(from,to,t)=>{
 const fraction=clamp01((t-from)/(to-from));
 return fraction*fraction*(3-2*fraction);
};

// Build a continuous-ish support profile across the moving body's footprint.
// Exact treads remain the collision/foot-IK surface. Only the avatar root
// samples this profile; a deck edge or high wall must not lift the body.
export function sampleBodySupport(position,feetY,vx,vz,groundSurface){
 const raw=position.y,speed=Math.hypot(vx,vz);
 if(!groundSurface||speed<.12)return {y:raw,stepped:false};
 const center=groundSurface(position.x,position.z,feetY);
 if(!Number.isFinite(center)||Math.abs(center-raw)>.12)return {y:raw,stepped:false};
 const reach=.24*clamp01(speed/.65),dx=vx/speed,dz=vz/speed;
 let sum=center,lo=center,hi=center,valid=1;
 for(const fraction of [-1,-.5,.5,1]){
  const h=groundSurface(position.x+dx*reach*fraction,position.z+dz*reach*fraction,feetY);
  if(!Number.isFinite(h)||Math.abs(h-center)>.48)continue;
  sum+=h;lo=Math.min(lo,h);hi=Math.max(hi,h);valid++;
 }
 // Ignore steep drops/obstacles rather than averaging across unrelated levels.
 if(valid!==5||hi-lo>.48)return {y:raw,stepped:false};
 return {y:raw+(sum/valid-center),stepped:hi-lo>.08};
}
// A high swing foot does not authorize raising the whole torso. On staggered
// supports only a small shared correction is allowed; each leg handles its
// own remaining error in IK. On level ground retain the existing compensation.
export function bodySupportCorrection(errors,stepped){
 if(!errors.length)return 0;
 const hi=Math.max(...errors),lo=Math.min(...errors);
 const mixed=stepped||hi-lo>.12;
 const desired=mixed?Math.max(-.08,Math.min(.06,(hi+lo)*.5)):hi;
 return Math.max(-.16,Math.min(.18,desired));
}
// The root receives one final height target, including support compensation.
// Never clamp to the new target in a single frame: that reintroduces snapping.
export function smoothBodyHeight(previous,target,dt,grounded,speed=0){
 if(!grounded||!Number.isFinite(previous))return target;
 dt=Math.max(0,dt);
 const rate=12+Math.min(7.5,Math.max(0,speed))*2;
 const maxDelta=Math.max(2.4,speed*.8+.6)*dt;
 const delta=(target-previous)*(1-Math.exp(-dt*rate));
 return previous+Math.max(-maxDelta,Math.min(maxDelta,delta));
}

// Presentation-only critically damped body height, retaining vertical velocity.
export function smoothLocomotionHeight(previous,velocity,target,dt,speed){
 if(!Number.isFinite(previous))return {y:target,velocity:0};
 dt=Math.max(0,dt);if(!dt)return {y:previous,velocity};
 const rate=19+Math.min(7.5,Math.max(0,speed))*.7,decay=Math.exp(-rate*dt);
 const error=previous-target,term=velocity+rate*error;
 const next=target+(error+term*dt)*decay,v=(velocity-rate*term*dt)*decay;
 const limit=Math.max(2.4,speed*.8+.6),delta=Math.max(-limit*dt,Math.min(limit*dt,next-previous));
 return {y:previous+delta,velocity:Math.max(-limit,Math.min(limit,v))};
}
// Filter inherited yaw/roll oscillation in the body frame, preserving turns.
export function runHeadFilter(previous,yaw,roll,speed,runSpeed,dt){
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 const weight=clamp01((speed-2.6)/Math.max(.5,runSpeed-2.6));
 const alpha=1-Math.exp(-Math.max(0,dt)*5);
 const fy=previous?wrap(previous.yaw+wrap(yaw-previous.yaw)*alpha):yaw;
 const fr=previous?previous.roll+(roll-previous.roll)*alpha:roll;
 return {state:{yaw:fy,roll:fr},yaw:wrap(yaw+wrap(fy-yaw)*weight*.85),roll:roll+(fr-roll)*weight*.85};
}

// Preserve the actual airborne root trajectory: decay only the previous visual
// offset, not the world height. Ground entry starts from the previous offset
// relative to the current physical root, so landing cannot snap to IK height.
export function transitionBodyHeight(previous,previousRoot,root,target,dt,grounded,wasGrounded,speed,reset=false){
 if(reset||!Number.isFinite(previous)||!Number.isFinite(previousRoot))return grounded?target:root;
 if(grounded&&wasGrounded)return smoothBodyHeight(previous,target,dt,true,speed);
 const offset=previous-previousRoot;
 const carried=root+offset;
 if(grounded)return smoothBodyHeight(carried,target,dt,true,speed);
 return root+offset*Math.exp(-Math.max(0,dt)*12);
}

// Ground IK releases a lifted ankle continuously, rather than dropping a
// 90 mm correction in one frame when the authored foot crosses a threshold.
export function groundFootCorrection(delta,stance){
 if(delta>=0)return Math.min(.27,delta);
 if(stance<=0||delta<=-.135)return 0;
 const t=clamp01((-delta-.045)/.09);
 return Math.max(-.09,delta)*stance*(1-t*t*(3-2*t));
}
// Anticipate a reachable upward tread along the movement direction.
// The exact support still owns contact and penetration prevention. Only
// the visual ankle target is raised before the discontinuity is crossed.
export function anticipateFootStep(x,z,surface,feetY,vx,vz,groundSurface,lock=0){
 const speed=Math.hypot(vx,vz);
 if(speed<.15||!Number.isFinite(surface)||!groundSurface)return surface;
 const reach=.30*clamp01(speed/.65),dx=vx/speed,dz=vz/speed;
 const at=d=>groundSurface(x+dx*d,z+dz*d,feetY);
 const valid=h=>Number.isFinite(h)&&Math.abs(h-feetY)<=.5;
 const end=at(reach);
 if(!valid(end)||end-surface<.06||end-surface>.48)return surface;
 // Locate the first actual rise, not a smoothed terrain normal. A gentle
 // continuous slope has no finite jump across the final narrow bracket.
 let lo=0,hi=reach,lower=surface,upper=end;
 for(let i=0;i<6;i++){
  const mid=(lo+hi)*.5,h=at(mid);
  if(!valid(h))return surface;
  if(h>=surface+.06){hi=mid;upper=h;}else{lo=mid;lower=h;}
 }
 const rise=upper-lower;
 if(rise<.06||rise>.48)return surface;
 const t=clamp01(1-hi/reach),ease=t*t*(3-2*t);
 // Keep a planted foot longer than a swinging one, converging to the
 // real upper support at the edge for both. Never lower the exact floor.
 return surface+Math.max(0,upper-surface)*ease*(1-clamp01(lock)*(1-ease));
}

// A support point on the toe/heel may meet the next tread well before the
// ankle does. Detect discrete height changes without changing slope policy.
export function isFootTreadEdge(x,z,h,px,pz,ph,feetY,surfaceAt){
 if(!Number.isFinite(h)||!Number.isFinite(ph)||Math.abs(ph-h)<.06||Math.abs(ph-h)>.48)return false;
 let lo=0,hi=1,lower=h,upper=ph;
 const rising=ph>h,threshold=(h+ph)*.5;
 for(let i=0;i<7;i++){
  const m=(lo+hi)*.5,v=surfaceAt(x+(px-x)*m,z+(pz-z)*m,feetY);
  if(!Number.isFinite(v)||Math.abs(v-feetY)>.5)return false;
  if(rising?v>=threshold:v<=threshold){hi=m;upper=v;}else{lo=m;lower=v;}
 }
 return Math.abs(upper-lower)>=.06&&Math.abs(upper-lower)<=.48;
}
// Each offset is relative to the ankle in world coordinates, in its actual
// authored orientation. Preserve the rigid foot orientation and query its
// footprint, including anticipation from the leading sole, not its pivot.
export function footTreadSupport(x,z,surface,feetY,vx,vz,offsets,groundSurface,lock=0,edgeGuard=false){
 let active=false,target=-Infinity,exact=-Infinity;
 for(const p of offsets){
  const px=x+p.x,pz=z+p.z,h=groundSurface(px,pz,feetY);
  if(!Number.isFinite(h)||Math.abs(h-feetY)>.5||Math.abs(h-surface)>.48)continue;
  let ahead=anticipateFootStep(px,pz,h,feetY,vx,vz,groundSurface,lock);
  // The authored foot can still shift or rotate after root velocity stops.
  // On a known split-height stance, anticipate outward sole crossings
  // geometrically rather than relying on root velocity or anchor release.
  const radial=Math.hypot(p.x,p.z);
  if(edgeGuard&&radial>.025){
   const guardSpeed=.26; // .12m spatial reach in anticipateFootStep
   ahead=Math.max(ahead,anticipateFootStep(px,pz,h,feetY,p.x/radial*guardSpeed,p.z/radial*guardSpeed,groundSurface,0));
  }
  if(ahead>h+1e-8||isFootTreadEdge(x,z,surface,px,pz,h,feetY,groundSurface))active=true;
  exact=Math.max(exact,h-p.y);
  target=Math.max(target,Math.max(h,ahead)-p.y);
 }
 return Number.isFinite(exact)?{active,exact,target}:null;
}
export function footTreadTarget(...args){
 const support=footTreadSupport(...args);
 return support?.active?support.target:null;
}
// Preserve visual tread support through stopping and the last footprint crossing.
// Exact rising clearance always wins; only surplus height is released gradually.
export function continueFootTreadTarget(previous,support,baseY,dt){
 if(!support||(!support.active&&!Number.isFinite(previous)))return null;
 const desired=Math.max(baseY,support.active?support.target:support.exact);
 const carried=Number.isFinite(previous)?previous-1.2*Math.max(0,dt):desired;
 const y=Math.max(desired,carried);
 return !support.active&&y<=baseY+1e-6?null:y;
}
// Representative real rest-sole vertices. Cache in bodyAnchors (once per
// avatar); no posed mesh traversal or allocation of vectors per frame.
export function footSoleOffsets(T,actor,side){
 const g=actor.mesh.geometry,p=g.attributes.position,j=g.attributes.skinIndex,w=g.attributes.skinWeight;
 const bones=actor.data.bones,root='foot_'+side,pivot=bones.find(b=>b.id===root)?.pivot;
 if(!pivot||!p||!j||!w)return [];
 const names=new Map(bones.map(b=>[b.id,b]));
 const ids=new Set(bones.flatMap((b,i)=>{for(let n=b;n;n=names.get(n.parent))if(n.id===root)return [i];return [];}));
 const candidates=[];let low=Infinity;
 for(let i=0;i<actor.bodyVertexCount;i++){
  let weight=0;for(const k of ['X','Y','Z','W'])if(ids.has(j['get'+k](i)))weight+=w['get'+k](i);
  if(weight<.5)continue;
  const y=p.getY(i);low=Math.min(low,y);candidates.push(i);
 }
 const sole=candidates.filter(i=>(p.getY(i)-low)*actor.units<=.025);
 if(!sole.length)return [];
 const pick=fn=>sole.reduce((best,i)=>fn(i)<fn(best)?i:best,sole[0]);
 const centerX=(p.getX(pick(i=>p.getX(i)))+p.getX(pick(i=>-p.getX(i))))*.5;
 const centerZ=(p.getZ(pick(i=>p.getZ(i)))+p.getZ(pick(i=>-p.getZ(i))))*.5;
 const selected=new Set([pick(i=>p.getZ(i)),pick(i=>-p.getZ(i)),pick(i=>p.getX(i)),pick(i=>-p.getX(i)),pick(i=>(p.getX(i)-centerX)**2+(p.getZ(i)-centerZ)**2),pick(i=>p.getY(i))]);
 return [...selected].map(i=>new T.Vector3(p.getX(i)-pivot[0]/1428,p.getY(i)-pivot[1]/1428,p.getZ(i)-pivot[2]/1428));
}

// Fade ground IK from the authored pose for small target changes. A hard
// invocation threshold otherwise applies the full knee pole repair to even a
// millimetre-sized correction. Upward anti-penetration has a shorter fade.
export function groundIKWeight(vertical,horizontal){
 const magnitude=Math.hypot(vertical,horizontal);
 const full=vertical>0?.012:.035;
 const t=clamp01((magnitude-.002)/(full-.002));
 return t*t*(3-2*t);
}
// Solve the declared single-axis knee, including non-collinear rest offsets.
// d² = |u|²+|v|²+2(C+A cos(angle)+B sin(angle)). Select the reachable
// solution nearest the authored flexion, rather than adding arbitrary twist.
export function hingeReachAngle(A,B,C,lengthSq,distance,min,max,authored){
 const clamp=x=>Math.max(min,Math.min(max,x));
 const wanted=(distance*distance-lengthSq)*.5-C;
 const radius=Math.hypot(A,B),center=Math.atan2(B,A);
 if(radius<1e-12)return clamp(authored);
 const spread=Math.acos(Math.max(-1,Math.min(1,wanted/radius)));
 let best=clamp(authored),error=Infinity;
 const consider=angle=>{
  if(angle<min-1e-9||angle>max+1e-9)return;
  angle=clamp(angle);
  const e=Math.abs(A*Math.cos(angle)+B*Math.sin(angle)-wanted);
  if(e<error-1e-10||(Math.abs(e-error)<=1e-10&&Math.abs(angle-authored)<Math.abs(best-authored))){best=angle;error=e;}
 };
 consider(min);consider(max);
 for(let k=-2;k<=2;k++){const base=center+k*2*Math.PI;consider(base+spread);consider(base-spread);consider(base);consider(base+Math.PI);}
 return best;
}
export function hingeSignedAngle(q,axis){
 return 2*Math.atan2(q.x*axis.x+q.y*axis.y+q.z*axis.z,q.w);
}
// The hip supplies the plane orientation; the knee only supplies flexion.
// Mapping the rest triangle's orthonormal basis to the target plane keeps
// the exact ankle reach without any off-axis local knee rotation.
export function solveGroundHinge(T,upper,lower,axisSpec,distance,authored,dir,pole,scratch=null){
 const w=scratch??{axis:new T.Vector3(),cross:new T.Vector3(),lowerBent:new T.Vector3(),sourceDir:new T.Vector3(),sourcePole:new T.Vector3(),sourceZ:new T.Vector3(),targetZ:new T.Vector3(),matrix:new T.Matrix4(),hip:new T.Quaternion(),knee:new T.Quaternion(),srcQ:new T.Quaternion()};
 const axis=w.axis.fromArray(axisSpec.d).normalize(),u=upper,v=lower;
 const C=u.dot(axis)*v.dot(axis),A=u.dot(v)-C,B=u.dot(w.cross.crossVectors(axis,v));
 const min=axisSpec.min*Math.PI/180,max=axisSpec.max*Math.PI/180;
 const angle=hingeReachAngle(A,B,C,u.lengthSq()+v.lengthSq(),distance,min,max,hingeSignedAngle(authored,axis));
 w.knee.setFromAxisAngle(axis,angle);
 w.lowerBent.copy(v).applyQuaternion(w.knee);
 w.sourceDir.copy(u).add(w.lowerBent);
 const reach=w.sourceDir.length();
 if(reach<1e-8)return null;
 w.sourceDir.multiplyScalar(1/reach);
 w.sourcePole.copy(u).addScaledVector(w.sourceDir,-u.dot(w.sourceDir));
 if(w.sourcePole.lengthSq()<1e-12){
  w.sourcePole.crossVectors(w.sourceDir,axis).multiplyScalar(angle<0?-1:1);
  if(w.sourcePole.lengthSq()<1e-12)return null;
 }
 w.sourcePole.normalize();
 w.sourceZ.crossVectors(w.sourcePole,w.sourceDir).normalize();
 w.targetZ.crossVectors(pole,dir).normalize();
 w.srcQ.setFromRotationMatrix(w.matrix.makeBasis(w.sourcePole,w.sourceDir,w.sourceZ));
 w.hip.setFromRotationMatrix(w.matrix.makeBasis(pole,dir,w.targetZ)).multiply(w.srcQ.invert());
 return {hip:w.hip,knee:w.knee,angle,reach};
}

// The rig's authored maximum knee flexion bounds the reachable ankle sphere.
export function groundLegDistance(l1,l2,distance,maxFlex){
 const max=l1+l2-.001;
 const flex=Math.max(0,Math.min(179,Number.isFinite(maxFlex)?maxFlex:135))*Math.PI/180;
 const min=Math.max(Math.abs(l1-l2)+.005,Math.sqrt(Math.max(0,l1*l1+l2*l2+2*l1*l2*Math.cos(flex))));
 return Math.min(max,Math.max(Math.min(max,min),distance));
}

// The procedural driver bends the swing knee while cos(phase+offset)>0.
// Author a conservative support window inside the opposite half-cycle.
// Reverse playback traverses the same support window in the opposite direction.
export function gaitSupportWeight(phase,side){
 return clamp01((-Math.cos(phase+(side==='right'?Math.PI:0))-.12)/.5);
}
// World-space ankle anchor, owned only by presentation. A vanished support,
// unreachable target or changed height invalidates this stance until swing.
export function groundGaitTarget(previous,side,phase,speed,foot,sole,feetY,surfaceAt,dt=Infinity){
 const intent=gaitSupportWeight(phase,side),blend=clamp01((speed-.15)/.5);
 const free=state=>({state,weight:0,x:foot.x,z:foot.z});
 if(!intent||!blend)return free(null);
 const valid=y=>Number.isFinite(y)&&Math.abs(y-feetY)<=.5;
 const height=surfaceAt(foot.x,foot.z,feetY);
 if(!valid(height))return free({blocked:true});
 let state=previous;
 if(!state&&Math.abs(height+sole-foot.y)<=.10)state={x:foot.x,z:foot.z,y:height,age:0};
 if(!state||state.blocked)return free(state);
 const anchorY=surfaceAt(state.x,state.z,feetY),distance=Math.hypot(state.x-foot.x,state.z-foot.z);
 if(!valid(anchorY)||Math.abs(anchorY-state.y)>.04||Math.abs(anchorY-height)>.24||distance>=.32)return free({blocked:true});
 const age=Math.min(.09,(state.age??.09)+Math.max(0,dt));
 state={...state,age};
 const acquisition=clamp01(age/.09),release=(1-clamp01((Math.abs(anchorY-state.y)-.02)/.02))*(1-clamp01((Math.abs(anchorY-height)-.12)/.12));
 const weight=intent*blend*acquisition*acquisition*(3-2*acquisition)*release*(1-clamp01((distance-.16)/.16))*(1-clamp01((Math.abs(height+sole-foot.y)-.10)/.12));
 return {state,weight,x:foot.x+(state.x-foot.x)*weight,z:foot.z+(state.z-foot.z)*weight};
}

// Presentation-only camera math. No physics or animated bone writes.
export function smoothCameraHeight(previous,target,dt,grounded){
 if(!Number.isFinite(previous))return target;
 const next=target+(previous-target)*Math.exp(-Math.max(0,dt)*(grounded?8:14));
 return Math.max(target-.42,Math.min(target+.42,next));
}
// Neutral third-person view shared by world and lab spawns.
export const THIRD_PERSON_DEFAULT_PITCH=-.40;
export function initialViewPitch(third,mode,firstPitch=0){
 return third&&mode==='walk'?THIRD_PERSON_DEFAULT_PITCH:firstPitch;
}
export function transitionViewPitch(pitch,third,next,mode){
 if(third===next||mode!=='walk')return pitch;
 return Math.max(-1.53,Math.min(1.53,pitch+(next?THIRD_PERSON_DEFAULT_PITCH:-THIRD_PERSON_DEFAULT_PITCH)));
}
export function solveThirdBoom({feet,bodyFeet=feet,aimY,yaw,pitch,near,fov,aspect,height,previous,reset,dt,worldRay,shoulder=0,requireRecoveryClearance=false,desiredBoom=3.1,pivotHeight=1.43}){
 const desired=Number.isFinite(desiredBoom)&&desiredBoom>1?desiredBoom:3.1, margin=.075, minBoom=.85;
 const sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
 const direction={x:sy*cp,y:-sp,z:cy*cp};
 const right={x:cy,y:0,z:-sy},up={x:sy*sp,y:cp,z:cy*sp};
 // One shared third-person framing height for initial cuts and continuous follow;
 // the caller may raise it (combat, water).
 const pivot={x:feet.x,y:feet.y+pivotHeight,z:feet.z};
 const target={x:feet.x,y:aimY+pivotHeight,z:feet.z};
 const h=Math.tan(fov*Math.PI/360)*near+.025,w=h*Math.max(.5,aspect);
 const point=(length,x=0,y=0)=>({
  x:target.x+direction.x*length+right.x*(x+shoulder)+up.x*y,
  y:target.y+direction.y*length+up.y*y,
  z:target.z+direction.z*length+right.z*(x+shoulder)+up.z*y
 });
 const corners=[[-w,-h],[-w,h],[w,-h],[w,h]];
 const clearRay=end=>{
  if(!worldRay)return true;
  const x=end.x-pivot.x,y=end.y-pivot.y,z=end.z-pivot.z,d=Math.hypot(x,y,z);
  return d<1e-6||worldRay(pivot,{x:x/d,y:y/d,z:z/d},d+margin)>=d+margin-.001;
 };
 const clearWorld=length=>clearRay(point(length))&&corners.every(([x,y])=>clearRay(point(length-near,x,y)));
 // Both the camera and its actual near plane must stay outside the player's
 // conservative torso/head/limb envelope, even at steep pitch.
 const outside=p=>p.y<bodyFeet.y-.18||p.y>bodyFeet.y+height+.22||Math.hypot(p.x-bodyFeet.x,p.z-bodyFeet.z)>=.50;
 const clearBody=length=>outside(point(length))&&outside(point(length-near))&&corners.every(([x,y])=>outside(point(length-near,x,y)));
 let minimum=minBoom;
 while(minimum<desired&&!clearBody(minimum))minimum+=.15;
 if(minimum>desired||!clearBody(minimum))return {fallback:true,boom:0};
 let room=desired;
 if(!clearWorld(desired)){
  if(!clearWorld(minimum))return {fallback:true,boom:0};
  let lo=minimum,hi=desired;
  for(let i=0;i<6;i++){const mid=(lo+hi)*.5;if(clearWorld(mid))lo=mid;else hi=mid;}
  room=lo;
 }
 // Recovery starts outside the body, not at the compressed (inside-body) boom.
 // A little extra clearance prevents flickering at the mode threshold.
 if((requireRecoveryClearance||!reset&&previous===0)&&room<minimum+.15)return {fallback:true,boom:0};
 // Keep the last safe distance through tiny changes in sampled clearance.
 // A loss of clearance still compresses on the same frame.
 const hold=!reset&&room<desired&&previous>=minimum&&previous<=room&&room-previous<.045;
 let boom=hold?previous:reset?room:Math.min(room,room+(Math.max(minimum,previous)-room)*Math.exp(-Math.max(0,dt)*8));
 // The room candidate was already world-checked above. In open space this
 // keeps the normal frame at five rays instead of checking it three times.
 if(boom!==room&&(!clearBody(boom)||!clearWorld(boom)))boom=room;
 if(!clearBody(boom))return {fallback:true,boom:0};
 return {fallback:false,boom,position:point(boom)};
}

// Try collision-checked views around the traversal surface instead of hiding
// the avatar immediately. Retain the previous safe orbit during recovery.
export function solveTraversalCamera({surface,previousView,...base}){
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 const outward=Math.atan2(surface.nx,surface.nz);
 const pitch=Math.max(-.70,Math.min(.70,base.pitch));
 const follow=1-Math.exp(-Math.max(0,base.dt)*10);
 const previous=base.reset?null:previousView;
 const yaw=previous?previous.yaw+wrap(base.yaw-previous.yaw)*follow:base.yaw;
 const preferredPitch=previous?previous.pitch+(pitch-previous.pitch)*follow:pitch;
 const requireRecoveryClearance=!base.reset&&base.previous===0;
 const candidates=[[yaw,preferredPitch]];
 if(previous)candidates.push([previous.yaw,previous.pitch]);
 for(const a of [outward,outward+Math.PI/3,outward-Math.PI/3,outward+Math.PI/2,outward-Math.PI/2,base.yaw+Math.PI/2,base.yaw-Math.PI/2]){
  candidates.push([a,pitch],[a,0]);
 }
 let best=null;
 for(const [a,p] of candidates){
  const result=solveThirdBoom({...base,yaw:a,pitch:p,reset:true,requireRecoveryClearance});
  if(result.fallback)continue;
  const view={...result,yaw:a,pitch:p};
  if(!best||view.boom>best.boom)best=view;
  if(view.boom>=1.65){best=view;break;}
 }
 if(!best)return {fallback:true,boom:0,yaw:base.yaw,pitch:base.pitch};
 const eased=solveThirdBoom({...base,yaw:best.yaw,pitch:best.pitch});
 return {...eased,yaw:best.yaw,pitch:best.pitch};
}

export function createCharacterRuntime({T,scene,camera,player,Save,getEquipped,makeCharacter,makeWeapon,attackPose,worldRay,groundSurface,view,height,runSpeed=5,initialQuality,onLabContact,worldEquipment=null,onExternalComplete,onExternalInterrupt,externalActive,nextExternalAction,combatShoulder=()=>0}){
 let profile=normalizeStudioCharacter(Save.data.character??{}),actor=makeCharacter(profile);
 scene.add(actor.group);actor.group.name='SERNBELD Player';
 let third=Save.data.settings.view==='third',open=false,frame=null,first=false;
 let weapons={right:null,left:null},equipped={},carryStates={},boom=3.1,cut=-1,lastMode=null,traversalView=null,cameraHandoff=null;
 let gestureLab=null,traversalAimAge=0,eyeExitAge=null,boomRecovery=null;
 const bodyTurn={angle:player.yaw+Math.PI,velocity:0},bodyPitch={angle:0,velocity:0},bodyRoll={angle:0,velocity:0};
 let bodyYaw=bodyTurn.angle,rotationAuthority=null,turnOwner=null,committedTurn=0,bodyCut=null,bodyY=null,bodyRootY=null,bodyGrounded=false,gaitSpeed=0,slideWeight=0,lastSlide=null,bodyVelocity=0,runHeadState=null;
 const dialog=document.createElement('dialog');dialog.id='character-chooser';
 dialog.style.cssText='position:fixed;inset:0;border:0;padding:0;margin:0;width:100vw;max-width:none;height:100dvh;max-height:none;background:#181818;z-index:1000;';
 dialog.innerHTML='<iframe title="내 캐릭터 만들기" style="display:block;border:0;width:100%;height:100%"></iframe>';
 document.body.append(dialog);
 dialog.addEventListener('cancel',e=>{e.preventDefault();if(!first)closeChooser();});
 function sendProfile(){frame?.contentWindow.postMessage({type:'sernbeld:edit-character',character:profile,first},location.origin);}
 function openChooser(required=false){
  first=required;open=true;
  document.exitPointerLock?.();
  if(!frame){frame=dialog.querySelector('iframe');frame.src=new URL('./studio.html',import.meta.url).href;}
  if(!dialog.open)dialog.showModal();sendProfile();
 }
 function closeChooser(){open=false;dialog.close();}
 addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==frame?.contentWindow)return;
  if(e.data?.type==='sernbeld:studio-ready')sendProfile();
  if(e.data?.type==='sernbeld:cancel-character'&&open&&!first)closeChooser();
  if(e.data?.type==='sernbeld:apply-character'){
   try{setProfile(e.data.character);Save.data.characterCreated=true;Save.write();first=false;closeChooser();}
   catch(err){console.error('Character apply',err);}
  }
 });
 function syncHat(){
  const record=getEquipped('hat'),id=record&&record.wear<100&&record.definitionId==='baker_boy_cap'?'hat.baker-boy-cap':null;
  if(!actor.clothing||actor.clothing.getEquipped('hat')===id)return;
  if(id)actor.clothing.equip(id);else actor.clothing.unequip('hat');
 }
 function attachWeapons(){
  syncHat();
  for(const side of ['right','left']){
   const record=getEquipped(side),id=record&&record.wear<100?record.definitionId:null;if(equipped[side]===id)continue;
   weapons[side]?.removeFromParent();weapons[side]?.geometry.dispose();weapons[side]=null;equipped[side]=id;delete carryStates[side];
   if(!id)continue;
   const item=makeWeapon(id);if(!item)continue;
   item.geometry.computeBoundingBox();
   item.userData.len=Math.max(.15,item.geometry.boundingBox.max.y);
   mountWeapon(T,actor,side,item);
   item.frustumCulled=false;item.castShadow=true;
   actor.B['hand_'+side].add(item);weapons[side]=item;carryStates[side]=createCarryPresentation();carryStates[side].dissolve=createWeaponDissolve(T,item);
  }
 }
 function setProfile(raw){
  const next=normalizeStudioCharacter(raw),replacement=makeCharacter(next);
  for(const weapon of Object.values(weapons)){weapon?.removeFromParent();weapon?.geometry.dispose();}
  actor.dispose();actor=replacement;profile=next;actor.group.name='SERNBELD Player';scene.add(actor.group);
  anchors=null;headCut=null;bodyCut=null;lastHeadMode=null;headRoll=0;headMotion.set(0,0,0);weapons={right:null,left:null};equipped={};carryStates={};attachWeapons();Save.data.character=profile;Save.write();
 }
 function setThird(value, {persist=true}={}){
  const next=Boolean(value);
  player.pitch=transitionViewPitch(player.pitch,third,next,player.mode);
  third=next;headCut=null;lastHeadMode=null;headRoll=0;lastMode=null;
  cameraHandoff=traversalView=null;
  if(persist){Save.data.settings.view=third?'third':'first';Save.write();}
 }
 // Body-frame anchors (metres, actor group space): the shoulder midpoint and the
 // first-person eye point a little above and in front of it.
 let anchors=null;
 let cameraY=null,cameraCut=null,headPitch=0,headYaw=0;
 // Head-follow is a camera offset, never a player-world transform. This keeps
 // the existing step-up, stairs, camera wall avoidance and attack recoil.
 const headMotion=new T.Vector3(),headTarget=new T.Vector3(),headEye=new T.Vector3(),neutralEye=new T.Vector3();
 const yawQ=new T.Quaternion(),headQ=new T.Quaternion(),localHeadQ=new T.Quaternion(),headViewQ=new T.Quaternion();
 const inverseRoot=new T.Quaternion(),bodyRotation=new T.Quaternion(),rootEuler=new T.Euler(0,0,0,'YXZ');
 const headViewEuler=new T.Euler(0,0,0,'YXZ');
 const runHeadEuler=new T.Euler(0,0,0,'YXZ'),runHeadLocal=new T.Quaternion(),runHeadParent=new T.Quaternion(),runHeadGroup=new T.Quaternion();
 const eyeBasis=new T.Vector3(0,.065,.038),tmpUp=new T.Vector3();
 let headCut=null,lastHeadMode=null,headRoll=0;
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
 const flipY=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI);
 const upAxis=new T.Vector3(0,1,0),displacement=new T.Vector3();
 const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
 const _grip=new T.Vector3(),_blade=new T.Vector3(),_inward=new T.Vector3(),_pole=new T.Vector3();
 let poseActor=null,poseTeleport=null,lastTraversal=null,traversalTurnFrom=0,poseBlend=null,wasFirst=false;
 const priorPoseRoot=new T.Vector3(),blendRoot=new T.Vector3();
 let surfaceMotion=null,legLean=0,legDrop=0,legLeanFrom=0,legDropFrom=0;
 const reachOffset=new T.Vector3(),reachDelta=new T.Vector3();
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
 function renderedYaw(){
  return poseActor===actor&&poseTeleport===player.teleportId?bodyTurn.angle:(player.heading??player.yaw)+Math.PI;
 }
 const orbitPoseQ=new T.Quaternion();
 function renderedCombatViewYaw(){
  if(poseActor!==actor||poseTeleport!==player.teleportId||!actor.B.pelvis)return null;
  // The source rig faces +Z. Project the fully blended pelvis forward in
  // world space and convert to the orbit's -Z convention.
  const q=actor.B.pelvis.getWorldQuaternion(orbitPoseQ);
  const x=2*(q.x*q.z+q.w*q.y),z=1-2*(q.x*q.x+q.y*q.y);
  return Math.hypot(x,z)>.1?Math.atan2(-x,-z):null;
 }
 function combatTurnDuration(yaw,pitch){
  const state=poseActor===actor&&poseTeleport===player.teleportId
   ?bodyTurn:{angle:renderedYaw(),velocity:0};
  const yawTime=turnDuration(state,nearestTurn(state.angle,yaw),combatTurn);
  return !third&&Number.isFinite(pitch)?Math.max(yawTime,turnDuration(bodyPitch,pitch,viewTilt)):yawTime;
 }
 function applyBodyRotation(pitch,roll,dt,reset){
  if(reset){
   bodyPitch.angle=pitch;bodyPitch.velocity=0;bodyRoll.angle=roll;bodyRoll.velocity=0;
  }else{
   advanceTurn(bodyPitch,pitch,dt,viewTilt);
   advanceTurn(bodyRoll,roll,dt,viewTilt);
  }
  rootEuler.set(bodyPitch.angle,bodyYaw-Math.PI,bodyRoll.angle,'YXZ');
  actor.group.quaternion.copy(bodyRotation.setFromEuler(rootEuler).multiply(flipY));
 }
 function prepareFrame(dt,combat){
  gestureLab?.prepareFrame(dt,combat);
 }
 function update(dt,t,combat,prepared=false){
  if(!prepared)prepareFrame(dt,combat);
  attachWeapons();
  const reaction=combat?.reaction;
  if(reaction&&poseActor===actor&&poseTeleport===player.teleportId&&!reaction.from)
   reaction.from=captureGesturePose(actor);
  const walking=player.mode==='walk',traversal=player.renderTraversal;
  const firstPerson=!third&&walking&&!combat?.reaction?.launch;
  const activity=carryActivity(player),carryFrames={};
  for(const side of ['right','left'])if(weapons[side]){
   const f=carryFrames[side]=carryStates[side].update(dt,activity,Math.hypot(player.vel.x,player.vel.z),runSpeed);
   // The actual instance owns the transition, not the hidden reference prop.
   carryStates[side].dissolve.set(!activity&&combat.swing?1:f.visible);
  }
  actor.group.visible=walking;actor.setFirst(firstPerson);actor.setShadow(!firstPerson);
  if(!walking){gestureLab?.updateTraversal(dt,combat);poseActor=null;poseBlend=null;lastTraversal=null;bodyCut=null;bodyY=null;bodyGrounded=false;bodyVelocity=0;runHeadState=null;cameraCut=null;turnFeet={};gaitFeet={};treadFeet={};return;}
  const pose=attackPose(combat.swing),renderPos=player.renderPos??player.pos;
  const action=traversal?.action??null,poseReset=poseActor!==actor||poseTeleport!==player.teleportId;
  if(poseReset){lastTraversal=null;poseBlend=null;eyeExitAge=null;}
  else if(Boolean(action)!==Boolean(lastTraversal)){
   poseBlend=firstPerson||wasFirst?null:{
    offset:actor.group.position.clone().sub(priorPoseRoot),rotation:action?actor.group.quaternion.clone():null,
    pelvis:actor.B.pelvis.position.clone(),joints:Object.values(actor.B).map(bone=>[bone,bone.quaternion.clone()]),
    duration:action?(action.kind==='mantle'?.19:.20):.26,elapsed:0
   };
  }
  poseActor=actor;poseTeleport=player.teleportId;priorPoseRoot.copy(renderPos);wasFirst=firstPerson;
  const cameraReset=cameraCut!==player.teleportId;
  cameraY=smoothCameraHeight(cameraReset?null:cameraY,renderPos.y,dt,player.onGround&&!player.swimming);
  cameraCut=player.teleportId;
  const aimYaw=player.yaw+Math.PI;
  const steeringYaw=player.keyboardSteering&&!player.swimming&&!player.slide&&Number.isFinite(player.facingYaw)?player.facingYaw+Math.PI:aimYaw;
  if(traversal){
   const yaw=Math.atan2(-action.surface.nx,-action.surface.nz);
   if(!lastTraversal){
    surfaceMotion={left:{arm:{},leg:{}},right:{arm:{},leg:{}}};
    reachOffset.set(0,0,0);
    legLean=legDrop=0;
   }
   if(action!==lastTraversal){
    traversalTurnFrom=lastTraversal?bodyYaw:yaw;
    legLeanFrom=legLean;
    legDropFrom=legDrop;
   }
   bodyYaw=yaw+wrap(traversalTurnFrom-yaw)*(1-phase(0,.44,traversal.t));
   lastTraversal=action;
   gaitSpeed=0;bodyY=null;bodyGrounded=false;bodyVelocity=0;runHeadState=null;turnFeet={};gaitFeet={};treadFeet={};
   const floor=action.kind==='mantle'&&!action.previous&&!action.pull?
    groundSurface?.(action.from.x,action.from.z,action.from.y):undefined;
   const tread=Number.isFinite(floor)&&Math.abs(floor-action.from.y)<.12?floor:null;
   // Direct mid-height flat lips share the same leg-transfer failure.
   // Classify from actual lower support even on a short airborne entry.
   const guardedFloor=Number.isFinite(floor)&&action.from.y-floor>=-.12&&action.from.y-floor<=.65&&
    action.to.y-floor>=.55&&action.to.y-floor<=1.48&&
    action.hands?.length===2&&action.hands.every(h=>h.lip&&h.normal.y>.995)?floor:null;
   poseTraversal(action,traversal.t,renderPos,dt,tread,guardedFloor);
   blendTraversalBoundary(dt,renderPos);
   rotationAuthority='traversal';turnOwner=null;
   // Seed the exit from the blended root actually shown, including its tilt.
   rootEuler.setFromQuaternion(inverseRoot.copy(actor.group.quaternion).multiply(flipY),'YXZ');
   const previousYaw=bodyTurn.angle;
   bodyTurn.angle=poseReset?rootEuler.y+Math.PI:nearestTurn(previousYaw,rootEuler.y+Math.PI);
   bodyTurn.velocity=poseReset||!dt?0:Math.max(-locomotionTurn.speed,Math.min(locomotionTurn.speed,(bodyTurn.angle-previousYaw)/dt));
   bodyPitch.angle=rootEuler.x;bodyPitch.velocity=0;
   bodyRoll.angle=rootEuler.z;bodyRoll.velocity=0;
   bodyCut=player.teleportId;
   for(const side of ['left','right']){
    limitLegHinge(actor.B['shin_'+side],bodyAnchors().legAxes['shin_'+side]);
    limitLegHinge(actor.B['foot_'+side],bodyAnchors().legAxes['foot_'+side],surfaceMotion[side].leg,dt);
   }
   if(tread!==null||guardedFloor!==null)fitMantleSoles(action,tread??guardedFloor,guardedFloor!==null);
    // Keep the collision-aware eye camera and world-space hand contact IK.
    if(firstPerson){headCut=null;lastHeadMode=null;headMotion.set(0,0,0);headPitch=headYaw=headRoll=0;}
   gestureLab?.updateTraversal(dt,combat);
   return;
  }
  if(lastTraversal)eyeExitAge=0;
  lastTraversal=null;
  const bodyReset=bodyCut!==player.teleportId;
  if(bodyReset){bodyTurn.angle=firstPerson?aimYaw:steeringYaw;bodyTurn.velocity=0;turnOwner=null;bodyCut=player.teleportId;gaitSpeed=0;bodyVelocity=0;runHeadState=null;actor._combatStance=null;turnFeet={};gaitFeet={};treadFeet={};}
  const grounded=!firstPerson&&player.onGround&&!player.swimming;
  const speed=Math.hypot(player.vel.x,player.vel.z);
  const support=grounded?sampleBodySupport(renderPos,player.pos.y,player.vel.x,player.vel.z,groundSurface):{y:renderPos.y,stepped:false};
  const castLocked=combat?.castLocked===true;
  if(castLocked)gaitSpeed=0;
  else gaitSpeed+=(speed-gaitSpeed)*(1-Math.exp(-dt*12));
  const authoredYaw=gestureLab?.castYaw;
  const swingYaw=Number.isFinite(combat.swing?.aimYaw)?combat.swing.aimYaw+Math.PI:null;
  const useReaction=reaction&&(!castLocked&&!combat.swing||interruptsPlayerCast(reaction.hit));
  const reactionYaw=useReaction&&!firstPerson&&reaction.record?reaction.yaw:null;
  const headingYaw=Number.isFinite(player.heading)?player.heading+Math.PI:bodyTurn.angle;
  const committedYaw=reactionYaw??authoredYaw??swingYaw;
  const locomotionYaw=player.keyboardSteering&&!player.swimming&&!player.slide?steeringYaw:
   speed>.12?(player.moveHeading??Math.atan2(player.vel.x,player.vel.z)):headingYaw;
  const target=committedYaw??(castLocked?bodyTurn.angle:firstPerson?aimYaw:locomotionYaw);
  rotationAuthority=reactionYaw!=null?'reaction':authoredYaw!=null?'authored':swingYaw!=null?'swing':
   castLocked?'action-handoff':firstPerson?'first-person':'locomotion';
  // A committed action owns one arc even at the antipode. New locomotion
  // requests choose the shortest arc from the exact previous presentation.
  if(committedYaw==null)turnOwner=null;
  else if(turnOwner!==rotationAuthority||wrap(committedTurn-committedYaw)**2>1e-12){
   turnOwner=rotationAuthority;committedTurn=nearestTurn(bodyTurn.angle,committedYaw);
  }
  const previousYaw=bodyTurn.angle,turnDt=turnFrameTime(dt);
  advanceTurn(bodyTurn,turnOwner?committedTurn:nearestTurn(previousYaw,target),turnDt,
   committedYaw!=null||firstPerson?combatTurn:locomotionTurn);
  bodyYaw=bodyTurn.angle;
  const turnStep=bodyYaw-previousYaw,turnRate=bodyTurn.velocity;
  if(!firstPerson){
   actor.group.position.copy(renderPos);actor.group.position.y=support.y;
   applyBodyRotation(0,0,turnDt,bodyReset);
  }
  const motion=animatePlayer(actor,dt,t,player,pose,activity?{}:equipped,{
   first:firstPerson,runSpeed,turnRate:castLocked?0:firstPerson?null:turnRate,turnStep:castLocked?0:turnStep,gaitSpeed,
   gazeYaw:firstPerson?0:wrap(aimYaw-bodyYaw)
  });
  const {chest,eye,headRest,ankleRest}=bodyAnchors();
  if(firstPerson){
   bodyY=null;bodyGrounded=false;bodyVelocity=0;runHeadState=null;turnFeet={};gaitFeet={};treadFeet={};
   // Keep the eye anchor independent of the actor's floor-clamped render Y.
   if(eyeExitAge!==null)eyeExitAge+=dt;
   const eyeWeight=eyeExitAge===null?1:phase(0,.22,eyeExitAge);
   if(eyeWeight===1)eyeExitAge=null;
   const yOffset=(cameraY-renderPos.y)*eyeWeight;
   if(Math.abs(yOffset)>1e-6){
    const dir=new T.Vector3(0,Math.sign(yOffset),0),distance=Math.abs(yOffset);
    const safe=worldRay?Math.max(0,Math.min(distance,worldRay(camera.position,dir,distance+.075)-.075)):distance;
    camera.position.addScaledVector(dir,safe);
   }
   // First evaluate the skeleton in world/player space, BEFORE camera-locking the
   // first-person arms. Otherwise the head follows the camera and cannot drive it.
   yawQ.setFromAxisAngle(upAxis,aimYaw);
   actor.B.head.getWorldPosition(headTarget);
   actor.group.worldToLocal(headTarget).sub(headRest).multiply(actor.group.scale).applyQuaternion(yawQ);
   inverseRoot.copy(actor.group.quaternion).invert();
   actor.B.head.getWorldQuaternion(headQ).premultiply(inverseRoot).premultiply(yawQ);
   // Imported schoolyard eye-frame model: eye is offset from the animated head
   // in head-local coordinates, not glued to the weapon or pelvis.
   headEye.copy(eyeBasis).applyQuaternion(headQ);
   neutralEye.copy(eyeBasis).applyQuaternion(yawQ);
   headTarget.add(headEye).sub(neutralEye);
   headTarget.clampLength(0,.08);
   const changed=headCut!==player.teleportId||lastHeadMode!==player.mode;
   lastHeadMode=player.mode;
   headCut=player.teleportId;
   if(changed){headMotion.set(0,0,0);headPitch=headYaw=headRoll=0;}
   else headMotion.lerp(headTarget,1-Math.exp(-dt*9));
   // Keep collision-aware base camera and its attack recoil. Apply only the
   // skeleton-relative head offset, clipped by the same world-ray provider.
   displacement.copy(headMotion).multiplyScalar(.55);
   const distance=displacement.length();
   if(distance>1e-6){
    const dir=displacement.divideScalar(distance);
    const safe=worldRay?Math.max(0,Math.min(distance,worldRay(camera.position,dir,distance+.07)-.07)):distance;
    camera.position.addScaledVector(dir,safe);
   }
   // The reference uses the animated head transform for BOTH eye position and
   // gaze. Preserve player aim authority and the game's existing camera recoil:
   // anatomical limits must not prevent looking up/down or aiming a weapon.
   const recoilPitch=camera.rotation.x-player.pitch;
   const recoilYaw=Math.atan2(Math.sin(camera.rotation.y-player.yaw),Math.cos(camera.rotation.y-player.yaw));
   const originalRoll=camera.rotation.z;
   headViewQ.copy(headQ).multiply(flipY);
   headViewEuler.setFromQuaternion(headViewQ,'YXZ');
   const headYawOffset=Math.atan2(Math.sin(headViewEuler.y-player.yaw),Math.cos(headViewEuler.y-player.yaw));
   const headPitchOffset=headViewEuler.x-player.pitch;
   localHeadQ.copy(yawQ).invert().multiply(headQ);
   tmpUp.set(0,1,0).applyQuaternion(localHeadQ);
   const angularRoll=Math.atan2(tmpUp.x,tmpUp.y);
   const roll=Math.max(-.03,Math.min(.03,angularRoll*.3));
   const headAlpha=1-Math.exp(-dt*9);
   headRoll+=(roll-headRoll)*headAlpha;
   headPitch+=(Math.max(-.045,Math.min(.045,headPitchOffset))-headPitch)*headAlpha;
   headYaw+=(Math.max(-.04,Math.min(.04,headYawOffset))-headYaw)*headAlpha;
   camera.rotation.set(
    Math.max(-1.55,Math.min(1.55,player.pitch+recoilPitch+headPitch)),
    player.yaw+recoilYaw+headYaw,
    originalRoll+headRoll,'YXZ'
   );
   // Camera-locked arms: the skinned model follows the final, head-aware view.
   camera.updateMatrixWorld(true);
   const castPitch=authoredYaw!=null?gestureLab.castPitch:combat.swing?.aimPitch;
   applyBodyRotation(castPitch??camera.rotation.x,castPitch==null?camera.rotation.z:0,turnDt,bodyReset);
   actor.group.position.copy(camera.position).sub(displacement.copy(eye).applyQuaternion(actor.group.quaternion));
  }else{
   headCut=null;lastHeadMode=null;headRoll=0;
   actor.group.position.copy(renderPos);actor.group.position.y=support.y;
   let desired=0;
   if(grounded&&!actor._combatStance){
    const errors=[];
    const gaitBlend=!player.slide&&(motion?.pivotWeight??0)<.005?clamp01((gaitSpeed-.15)/.5):0;
    for(const side of ['left','right']){
     const foot=actor.B['foot_'+side].getWorldPosition(displacement);
     const surface=groundSurface?.(foot.x,foot.z,player.pos.y)??renderPos.y;
     if(Number.isFinite(surface)&&Math.abs(surface-player.pos.y)<=.5){
      const weight=1-gaitBlend+gaitBlend*gaitSupportWeight(actor.phase,side);
      if(weight>0)errors.push((surface+ankleRest*actor.group.scale.y-foot.y)*weight);
     }
    }
    desired=bodySupportCorrection(errors,support.stepped);
   }
   if(grounded&&bodyGrounded&&!bodyReset&&Number.isFinite(bodyY)){
    const smooth=smoothLocomotionHeight(bodyY,bodyVelocity,support.y+desired,dt,gaitSpeed);
    bodyY=smooth.y;bodyVelocity=smooth.velocity;
   }else{
    bodyY=transitionBodyHeight(bodyY,bodyRootY,renderPos.y,support.y+desired,dt,grounded,bodyGrounded,speed,bodyReset);
    bodyVelocity=0;
   }
   bodyRootY=renderPos.y;bodyGrounded=grounded;
   actor.group.position.y=bodyY;
   if(grounded&&!actor._combatStance&&groundSurface)fitFeet(actor,actor.group.position,ankleRest,dt,motion);
    else {turnFeet={};gaitFeet={};treadFeet={};}
  }
  // Sliding down a steep face: crouched, feet planted on the slope, arms
  // out for balance. Eased in and out over the regular airborne pose.
  if(player.slide)lastSlide=player.slide;
  slideWeight+=((player.slide&&!player.swimming&&!firstPerson?1:0)-slideWeight)*(1-Math.exp(-dt*10));
  if(slideWeight>.01&&!firstPerson&&lastSlide)poseSlide(renderPos,ankleRest,slideWeight);
  actor.group.updateWorldMatrix(true,false);
  if(grounded&&!player.slide&&!combat.swing&&!actor._combatStance){
   const head=actor.B.head;
   actor.group.getWorldQuaternion(runHeadGroup);
   head.getWorldQuaternion(runHeadLocal).premultiply(runHeadParent.copy(runHeadGroup).invert());
   runHeadEuler.setFromQuaternion(runHeadLocal,'YXZ');
   const stabilized=runHeadFilter(runHeadState,runHeadEuler.y,runHeadEuler.z,gaitSpeed,runSpeed,dt);
   runHeadState=stabilized.state;
   if(gaitSpeed>2.6){
    runHeadEuler.y=stabilized.yaw;runHeadEuler.z=stabilized.roll;
    runHeadLocal.setFromEuler(runHeadEuler).premultiply(runHeadGroup);
    head.parent.getWorldQuaternion(runHeadParent);
    head.quaternion.copy(runHeadParent.invert().multiply(runHeadLocal));
    head.updateWorldMatrix(false,true);
   }
  }else runHeadState=null;
  const moving=clamp01(speed/2),base=firstPerson?eye:chest,m=actor.group.matrixWorld;
  for(const side of ['right','left']){
   const weapon=weapons[side];
   if(activity)continue;
   const carry=carryFrames[side];
   if(!combat.swing&&!player.slide&&ONE_HANDED_WEAPONS.has(equipped[side])&&carry&&!actor._schoolyardMotion?.active){
    if(firstPerson&&carry.weight>0){
     const aspect=camera.aspect||1;
     applyFirstPersonCarry(T,actor,side,aspect,carry.weight);
     if(worldRay){
      weapon.localToWorld(_grip.set(0,weapon.userData.handleY,0));
      _blade.set(0,1,0).transformDirection(weapon.matrixWorld);
      const reach=weapon.userData.len-weapon.userData.handleY,room=worldRay(_grip,_blade,reach);
      if(room<reach)applyFirstPersonCarry(T,actor,side,aspect,carry.weight,clamp01((reach-room)/.25));
     }
    }else if(!firstPerson)applyWeaponCarry(T,actor,'sword',carry,{side,spine:side==='right'||!weapons.right});
    continue;
   }
   const target=armTargets(T,side,pose,{armed:Boolean(weapon),first:firstPerson,aspect:camera.aspect||1,phase:actor.phase,moving});
   if(actor._schoolyardMotion?.active?.startsWith('fantasyAttack')||(!weapon&&!target.show))continue;
   _grip.copy(target.grip).add(base).applyMatrix4(m);
   _blade.copy(target.blade).transformDirection(m);
   _inward.copy(target.inward).transformDirection(m);
   _pole.copy(target.pole).transformDirection(m);
   if(weapon&&firstPerson&&worldRay){
    // Pull the weapon back instead of pushing the blade through walls.
    const reach=weapon.userData.len+.08,room=worldRay(_grip,_blade,reach);
    if(room<reach)_grip.addScaledVector(_blade,-(reach-room));
   }
   poseGrip(T,actor,side,_grip,_blade,_inward,_pole);
  }
  blendTraversalBoundary(dt,renderPos);
  gestureLab?.update(dt,combat,motion);
  if(useReaction&&
   !poseCombatReaction(T,actor,reaction,solveCombatFoot,{groundSurface})){
   applyCombatReaction(actor,reaction.hit,reaction.age);
  }
 }
 // Ground-adaptive two-segment leg pose. This is presentation only; it
 // never writes player position/velocity. Preserve the swing phase and lift
 // a foot only when its sole would intersect the actual support surface.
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
   if(!player.slide&&pivot<.005){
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

 function solveCombatFoot(a,side,target,rotation,pole){solveFoot(a,side,target,rotation,pole,135);}

 const SLIDE_POSE={
  waist:[-12,0],ribcage:[-6,10],neck:[-4,0],head:[0,0],
  thigh_left:[50,12],shin_left:[74],thigh_right:[42,10],shin_right:[64],
  upper_arm_left:[22,52],forearm_left:[32,0],upper_arm_right:[30,44],forearm_right:[40,0]
 };
 const slideSaved=[];
 function poseSlide(root,ankleRest,weight){
  const bones=actor.bones;
  for(let i=0;i<bones.length;i++)(slideSaved[i]??=new T.Quaternion()).copy(bones[i].quaternion);
  actor.pose(SLIDE_POSE);
  for(let i=0;i<bones.length;i++)bones[i].quaternion.copy(slideSaved[i].slerp(bones[i].quaternion,weight));
  for(const side of ['left','right'])actor.grip(side,.25);
  const scale=actor.units*actor.group.scale.y;
  actor.B.pelvis.position.y-=.24*weight/scale;
  actor.group.updateWorldMatrix(true,false);
  // Feet along the slope's contour so both soles meet the face.
  const left=new T.Vector3(1,0,0).applyQuaternion(actor.group.quaternion);
  const down=new T.Vector3(-lastSlide.ux,0,-lastSlide.uz);
  const k=lastSlide.k,normal=new T.Vector3(-lastSlide.ux*k,1,-lastSlide.uz*k).normalize();
  const toes=down.clone().setY(-k).normalize();
  const rotation=new T.Quaternion().setFromRotationMatrix(surfaceBasis.makeBasis(new T.Vector3().crossVectors(normal,toes),normal,toes));
  const sole=ankleRest*actor.group.scale.y;
  for(const [side,sign,lead] of [['left',1,.07],['right',-1,-.05]]){
   const target=root.clone().addScaledVector(left,sign*.15).addScaledVector(down,lead);
   const ground=groundSurface?.(target.x,target.z,root.y+.6)??root.y;
   target.y=ground+sole;
   const foot=actor.B['foot_'+side];
   const pole=down.clone().multiplyScalar(.7).addScaledVector(left,sign*.25).addScaledVector(upAxis,.2);
   solveFoot(actor,side,foot.getWorldPosition(new T.Vector3()).lerp(target,weight),
    foot.getWorldQuaternion(new T.Quaternion()).slerp(rotation,weight),pole);
  }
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
    if(i===action.moving)hand=swing(action.oldHand,hand,phase(.035,.55,t),.13);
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
     target.y+=Math.sin(plant*Math.PI)*.13;
     const blend=footBone.getWorldPosition(new T.Vector3()).lerp(target,plant);
     solveFoot(actor,side,blend,footBone.getWorldQuaternion(new T.Quaternion()).slerp(traversalYaw,plant),
      kneePole,bodyAnchors().kneeFlex[side],phase(0,.55,plant),surfaceMotion[side].leg,dt);
    }
   }
  }
 }
 const trail=[];
 function updateTrail(combat){
  for(const h of Object.values(view.hands))h.g.visible=false;
  if(player.traversal||(third&&!actor.group.visible)){trail.length=0;view.trailMesh.visible=false;return;}
  const swing=combat.swing,pose=attackPose(swing),weapon=swing&&weapons[swing.hand];
  const striking=weapon&&pose.travel>0&&pose.travel<1&&pose.weight>.45;
  if(striking){
   const len=view.hands[swing.hand].len;
   weapon.updateWorldMatrix(true,false);camera.updateMatrixWorld(true);
   const tip=camera.worldToLocal(weapon.localToWorld(new T.Vector3(0,len,0)));
   const mid=camera.worldToLocal(weapon.localToWorld(new T.Vector3(0,len*.48,0)));
   trail.unshift([tip,mid]);if(trail.length>view.trailN)trail.pop();
  }else if(trail.length)trail.splice(0,Math.min(3,trail.length));
  else return;
  const g=view.trailMesh.geometry,p=g.attributes.position,a=g.attributes.aA;
  for(let i=0;i<view.trailN;i++){
   const entry=trail[Math.min(i,trail.length-1)],alpha=i<trail.length?1-i/view.trailN:0;
   if(entry){p.setXYZ(i*2,...entry[0].toArray());p.setXYZ(i*2+1,...entry[1].toArray());}
   a.setX(i*2,alpha);a.setX(i*2+1,alpha*.2);
  }
  p.needsUpdate=a.needsUpdate=true;view.trailMesh.visible=trail.length>1;
 }
 function applyThirdCamera(dt,rig){
  if(!third||player.mode!=='walk')return;
  const yaw=rig.yaw,pitch=rig.pitch,feet=player.renderPos??player.pos;
  const traversal=player.renderTraversal,mode=traversal?'traversal':player.mode;
  const reset=cut!==player.teleportId||lastMode===null;
  if(reset)boomRecovery=null;
  if(reset||traversal)cameraHandoff=null;
  else if(lastMode==='traversal'&&traversalView)cameraHandoff={...traversalView,elapsed:0};
  const base={feet,aimY:(cameraY??feet.y)+(rig.thirdDip??0),yaw,pitch,near:camera.near??.2,
   fov:camera.fov??65,aspect:camera.aspect||1,height,previous:boom,reset,dt,worldRay,
   desiredBoom:rig.view?.boom??3.1,pivotHeight:rig.view?.pivot??1.43};
  base.bodyFeet=actor.group.position;
  let result;
  if(traversal){
   // The ordinary follow pivot and the traversal framing have different
   // vertical offsets. Ease that offset in while collision still owns the boom.
   traversalAimAge=reset||lastMode!=='traversal'?0:traversalAimAge+dt;
   base.aimY+=(actor.group.position.y-.28-base.aimY)*phase(0,.22,traversalAimAge);
   result=solveTraversalCamera({...base,surface:traversal.action.surface,previousView:traversalView});
  }else if(cameraHandoff){
   cameraHandoff.elapsed+=dt;
   const t=phase(0,.38,cameraHandoff.elapsed),from=cameraHandoff;
   base.yaw=from.yaw+wrap(yaw-from.yaw)*t;
   base.pitch=from.pitch+(pitch-from.pitch)*t;
   base.aimY=from.aimY+(base.aimY-from.aimY)*t;
   result={...solveThirdBoom({...base,shoulder:combatShoulder()*t}),yaw:base.yaw,pitch:base.pitch};
   if(result.fallback){
    const alternate=solveThirdBoom({...base,yaw:from.yaw,pitch:from.pitch});
    if(!alternate.fallback)result={...alternate,yaw:from.yaw,pitch:from.pitch};
   }
   if(t===1&&(result.fallback||result.yaw===base.yaw))cameraHandoff=null;
  }else{
   const shoulder=combatShoulder();
   result=solveThirdBoom({...base,shoulder});
   if(result.fallback&&shoulder)result=solveThirdBoom(base);
  }
  traversalView=traversal&&!result.fallback?{yaw:result.yaw,pitch:result.pitch,aimY:base.aimY}:null;
  if(!reset&&boom===0&&!result.fallback)boomRecovery=0;
  boom=result.boom;cut=player.teleportId;lastMode=mode;
  let recoveryWeight=1;
  if(result.fallback){
   // No collision-free third-person view outside the body. Keep the base
   // eye camera from CameraRig for this frame and suppress the world avatar.
   // Never force the boom through the wall or persist a view-mode change.
   actor.group.visible=false;boomRecovery=null;
   const offset=(cameraY??feet.y)-feet.y;
   if(Math.abs(offset)>1e-6){
    const dir=new T.Vector3(0,Math.sign(offset),0),distance=Math.abs(offset);
    const safe=worldRay?Math.max(0,Math.min(distance,worldRay(camera.position,dir,distance+.075)-.075)):distance;
    camera.position.addScaledVector(dir,safe);
   }
  }else{
   if(boomRecovery!==null){
    boomRecovery+=Math.min(dt,.05);
    recoveryWeight=phase(0,.32,boomRecovery);
    if(recoveryWeight===1)boomRecovery=null;
   }
   if(recoveryWeight===1)camera.position.set(result.position.x,result.position.y,result.position.z);
   else {
    // The eye anchor and full boom are collision-checked. Check the actual
    // path between those anchors too, since the view pivot can be offset.
    displacement.set(result.position.x,result.position.y,result.position.z).sub(camera.position);
    const distance=displacement.length();
    if(distance>1e-6){
     displacement.divideScalar(distance);
     const clear=worldRay?Math.max(0,worldRay(camera.position,displacement,distance+.075)-.075):distance;
     camera.position.addScaledVector(displacement,Math.min(clear,distance*recoveryWeight));
    }
   }
   actor.group.visible=recoveryWeight===1||camera.position.y>base.bodyFeet.y+height+.22||camera.position.y<base.bodyFeet.y-.18||Math.hypot(camera.position.x-base.bodyFeet.x,camera.position.z-base.bodyFeet.z)>=.65;
  }
  const viewYaw=result.fallback?yaw:result.yaw??yaw;
  const viewPitch=result.fallback?pitch:result.pitch??pitch;
  camera.rotation.set(pitch+(viewPitch-pitch)*recoveryWeight,yaw+wrap(viewYaw-yaw)*recoveryWeight,0,'YXZ');
 }

 attachWeapons();
 // Load the shared clip player lazily in production. Developer UI and its
 // disposable loadout remain exclusive to the motion test world.
 let gestureInit=null;
 function initGestures(){return gestureInit??=(import('./gesture-lab.js').then(({createGestureLab})=>{
   gestureLab=createGestureLab({T,getActor:()=>actor,getPlayer:()=>player,setThird,getThird:()=>third,getWeapons:()=>weapons,makeWeapon,onLabContact,worldEquipment,initialQuality,worldGripReady:()=>carryStates[worldEquipment?.()?.side??'right']?.ready===true,onExternalComplete,onExternalInterrupt,externalActive,nextExternalAction,groundSurface,
    combatTurnDuration,moveRoot:(dx,dz)=>player.displaceCombat(dx,dz),
    isFlat:()=>{
     if(!groundSurface)return true;
     const p=player.pos;
     return [[0,0],[.4,0],[-.4,0],[0,.4],[0,-.4]].every(([x,z])=>{
      const h=groundSurface(p.x+x,p.z+z,p.y);
      return Number.isFinite(h)&&Math.abs(h-p.y)<=.08;
     });
    },
    solveFoot:(a,side,target,rotation,pole,contact)=>{
     // Preview-only support correction using measured, rotated sole samples.
     // Preserve deliberate foot lifts; never modify player or collision state.
     const offsets=bodyAnchors().soleOffsets[side].rest;
     const scale=a.units*a.group.scale.x;let floor=-Infinity;
     for(const rest of offsets){
      const v=rest.clone().multiplyScalar(scale).applyQuaternion(rotation);
      const h=groundSurface?.(target.x+v.x,target.z+v.z,player.pos.y)??player.pos.y;
      if(Number.isFinite(h)&&Math.abs(h-player.pos.y)<=.12)floor=Math.max(floor,h-v.y);
     }
     if(Number.isFinite(floor)){
      if(contact?.lift<=.018&&contact?.follow<.15&&target.y-floor<.06)target.y=floor;
      else target.y=Math.max(target.y,floor);
     }
     solveFoot(a,side,target,rotation,pole,bodyAnchors().kneeFlex[side]??135);
    }});
   if(!worldEquipment)gestureLab.attach();
   return gestureLab;
  }).catch(error=>{gestureInit=null;throw error;}));}
 if(new URLSearchParams(globalThis.location?.search).get('motionLab')==='1')initGestures().catch(error=>console.error('Gesture lab initialization',error));
 return {prepareFrame,update,updateTrail,applyThirdCamera,renderedYaw,renderedCombatViewYaw,combatTurnDuration,get rotationAuthority(){return rotationAuthority;},setThird,setProfile,openChooser,closeChooser,solveCombatFoot,
  loadAuthored:()=>initGestures().then(g=>g.load()),authoredContext:()=>gestureLab?.context(),prepareAuthored:intent=>gestureLab?.prepareExternal(intent)===true,playAuthored:(step,index,receipt)=>gestureLab?.playExternal(step,index,receipt)===true,stopAuthored:()=>gestureLab?.stop(),get authoredActive(){return !!gestureLab?.active;},
  get gestureLab(){return gestureLab;},
  get mode(){return third?'third':'first';},get isOpen(){return open;},get profile(){return profile;},
  get actor(){return actor;},get bodyRoot(){return actor.group;},get handWeapons(){return weapons;}};
}

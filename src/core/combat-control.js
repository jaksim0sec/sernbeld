// Player-side combat control: target choice, camera assistance and dodge timing.
// Pure functions only. Physics, collision, damage and animation stay with their
// existing owners; these helpers only decide directions, rates and windows.

const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const finite=(...v)=>v.every(Number.isFinite);

// Horizontal heading convention shared with Player.yaw: forward = (-sin, -cos).
export const yawToward=(dx,dz)=>Math.atan2(-dx,-dz);
export const headingVector=yaw=>({x:-Math.sin(yaw),z:-Math.cos(yaw)});

// Melee magnetism and ranged lock ranges. Reach is the weapon's real contact
// reach; the extra distance is covered by a short approach glide, never by a
// longer hitbox.
export const TARGETING=Object.freeze({
 meleeMagnet:3.2,      // metres beyond reach that a melee attack will glide to
 meleeHalfAngle:75,    // degrees each side of the intent direction
 rangedRange:14,
 rangedHalfAngle:38,
 closeRange:2.0,       // any direction: an enemy this close is always eligible
 stickyBonus:.35,      // score bonus for the previous target
 verticalLimit:2.4
});

// candidates: [{id, x, y, z (feet), height, radius}] already filtered to living,
// hostile, same-region bodies with line of sight.
// intent: horizontal unit-ish vector of what the player wants (stick, else view).
export function selectCombatTarget({candidates,origin,intent,range,halfAngle,closeRange=TARGETING.closeRange,preferId=null}){
 if(!origin||!finite(origin.x,origin.y,origin.z)||!Array.isArray(candidates))return null;
 const il=intent?Math.hypot(intent.x,intent.z):0;
 const ix=il>1e-6?intent.x/il:0,iz=il>1e-6?intent.z/il:0;
 const cosLimit=Math.cos(halfAngle*Math.PI/180);
 let best=null;
 for(const c of candidates){
  if(!c||!finite(c.x,c.y,c.z))continue;
  const dx=c.x-origin.x,dz=c.z-origin.z,dy=c.y+(c.height??1.7)*.52-origin.y;
  const flat=Math.max(0,Math.hypot(dx,dz)-(c.radius??0));
  if(flat>range||Math.abs(dy)>TARGETING.verticalLimit)continue;
  const n=Math.hypot(dx,dz);
  const alignment=n>1e-6&&il>1e-6?(dx*ix+dz*iz)/n:1;
  const close=flat<=closeRange;
  if(!close&&alignment<cosLimit)continue;
  // Lower is better: mostly direction, then distance. Very close enemies win
  // over a slightly better aligned far one.
  let score=(1-alignment)*1.4+flat/Math.max(range,1e-6);
  if(close)score-=.25*(1-flat/closeRange);
  if(preferId!=null&&c.id===preferId)score-=TARGETING.stickyBonus;
  if(!best||score<best.score)best={id:c.id,score,distance:flat,point:{x:c.x,y:c.y+(c.height??1.7)*.52,z:c.z},feet:{x:c.x,y:c.y,z:c.z},radius:c.radius??0};
 }
 return best;
}

// Distance the attacker should glide so its real reach lands on the target.
export function approachDistance(distance,reach,{magnet=TARGETING.meleeMagnet}={}){
 if(!finite(distance,reach)||reach<=0)return 0;
 const wanted=distance-reach*.78;
 return wanted<=.05?0:Math.min(wanted,magnet);
}

// Camera yaw rate that lets the view settle behind a moving character.
// Sideways motion turns the orbit at once; motion toward the camera turns it
// slowly, so a short step back keeps the view while a sustained retreat
// recenters it. Returns radians per second (signed).
export function followYawRate(cameraYaw,moveYaw,speed,{maxRate=1.2,backRate=1.0,fullSpeed=3}={}){
 if(!finite(cameraYaw,moveYaw,speed)||speed<.35)return 0;
 const error=wrap(moveYaw-cameraYaw);
 const lateral=Math.sin(error),toward=Math.cos(error);
 const weight=Math.min(1,speed/fullSpeed);
 const side=lateral*maxRate*weight*(toward>=0?1:Math.max(0,1+toward/.35));
 const back=toward<-.2?(Math.abs(lateral)<.05?1:Math.sign(lateral))*backRate*weight*Math.min(1,(-toward-.2)/.4):0;
 return side+back;
}

// Keeps a combat target inside the horizontal view without hard lock-on.
// Inside the comfort cone the camera is left alone; outside it the view
// eases toward the target. Returns radians per second (signed).
export function framingYawRate(cameraYaw,targetYaw,{comfort=28*Math.PI/180,maxRate=2.2}={}){
 if(!finite(cameraYaw,targetYaw))return 0;
 const error=wrap(targetYaw-cameraYaw),gap=Math.abs(error);
 if(gap<=comfort)return 0;
 const excess=gap-comfort;
 return Math.sign(error)*Math.min(maxRate,excess*3.2);
}

// One dodge: a fast start easing to rest. Speed integrates exactly to distance.
export const DODGE=Object.freeze({distance:3.4,duration:.32,evade:.24,stamina:14,buffer:.3,cooldown:.12});
export function dodgeSpeed(t,{distance=DODGE.distance,duration=DODGE.duration}={}){
 if(!(t>=0)||t>=duration)return 0;
 const u=t/duration;
 return 2*distance/duration*(1-u);
}

// Third-person framing per state. Boom/pivot/fov blend continuously.
export const VIEW=Object.freeze({
 explore:{boom:3.1,pivot:1.43,fov:0},
 combat:{boom:4.7,pivot:1.92,fov:5},
 swim:{boom:3.5,pivot:1.62,fov:0}
});
export function blendView(combat,swim){
 const c=Math.max(0,Math.min(1,combat||0)),s=Math.max(0,Math.min(1,swim||0));
 const e=VIEW.explore,k=VIEW.combat,w=VIEW.swim;
 const mix=(key)=>e[key]+(k[key]-e[key])*c+(w[key]-e[key])*s*(1-c);
 return {boom:mix('boom'),pivot:mix('pivot'),fov:mix('fov')};
}

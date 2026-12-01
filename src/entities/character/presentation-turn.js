// The keyboard steers at 2.4 rad/s. Locomotion has room to catch up to a
// direction change, while combat can plant a half-turn in 458 ms from rest.
// Both use a braking phase so interrupting or retargeting preserves velocity.
export const locomotionTurn={speed:2*Math.PI,acceleration:16*Math.PI};
export const combatTurn={speed:3*Math.PI,acceleration:24*Math.PI};
export const viewTilt=locomotionTurn;

// At 20 Hz and above, use the whole frame. A stalled frame must not ask
// the next visible pose to catch up by more than one 20 Hz turn step.
export const turnFrameTime=dt=>Math.min(dt,1/20);

export const wrapTurn=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
export const nearestTurn=(angle,target)=>angle+wrapTurn(target-angle);

function turnPlan(state,target,{speed,acceleration}){
 const displacement=target-state.angle,velocity=state.velocity;
 const stop=velocity*Math.abs(velocity)/(2*acceleration);
 const direction=Math.sign(displacement-stop)||Math.sign(velocity)||1;
 const distance=displacement*direction,initial=velocity*direction;
 const peak=Math.min(speed,Math.sqrt(Math.max(0,distance*acceleration+initial*initial/2)));
 const toPeak=Math.abs(peak-initial)/acceleration;
 const rampDistance=(initial+peak)*toPeak/2+peak*peak/(2*acceleration);
 const cruise=peak>0?Math.max(0,(distance-rampDistance)/peak):0;
 return {direction,peak,toPeak,cruise,brake:peak/acceleration};
}

export function turnDuration(state,target,limits){
 const {toPeak,cruise,brake}=turnPlan(state,target,limits);
 return toPeak+cruise+brake;
}

// Integrate complete acceleration/cruise/brake segments, even when a long
// frame spans several of them. A new target replans from the same state.
export function advanceTurn(state,target,dt,limits){
 if(dt<=0||state.angle===target&&state.velocity===0)return;
 const {direction,peak,toPeak,cruise,brake}=turnPlan(state,target,limits);
 if(dt>=toPeak+cruise+brake){
  state.angle=target;state.velocity=0;return;
 }
 let speed=state.velocity*direction;
 for(const [duration,next] of [[toPeak,peak],[cruise,peak],[brake,0]]){
  if(dt<=0)break;
  if(duration<=0)continue;
  const time=Math.min(dt,duration);
  const velocity=time===duration?next:speed+(next-speed)*(time/duration);
  state.angle+=direction*(speed+velocity)*time/2;
  speed=velocity;dt-=time;
 }
 state.velocity=speed*direction;
}

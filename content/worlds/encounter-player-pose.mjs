// The diagnostic thrust reaches contact at frame 18 of a 33-frame clip.
function ease(value){
 const t=Math.max(0,Math.min(1,value));
 return t*t*t*(t*(6*t-15)+10);
}
export function sourceThrustPoseFactory(){
 const duration=.36,scale=duration/.84,wind=.27*scale,swing=.25*scale;
 const strike=wind+swing*.35,phase=18/33;
 return progress=>{
  const t=progress<phase?strike*progress/phase:strike+(duration-strike)*(progress-phase)/(1-phase);
  const charge=ease(t/wind),travel=ease((t-wind)/swing);
  const settle=1-ease((t-(wind+swing))/(duration-(wind+swing)));
  return {side:1,weight:charge*settle,arc:0,pull:(t<wind?charge:1-ease(travel/.43))*settle,
   extension:Math.sin(Math.PI*travel)*settle,recoil:0,travel,yaw:0,pitch:0};
 };
}

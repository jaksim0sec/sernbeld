// Adapter for the original procedural pose, not an authority rule.
export function sourceThrustPoseFactory(game){
 const a=game.indexOf('function maktwoAttackSpec('),b=game.indexOf('function maktwoWorldRay(',a);
 if(a<0||b<=a)throw Error('Missing original attack pose source');
 return new Function('clamp2','return (()=>{'+game.slice(a,b)+';return (progress)=>{const dur=.36,spec=maktwoAttackSpec(null,dur),strike=spec.windup+spec.swing*.35,phase=18/33,t=progress<phase?strike*progress/phase:strike+(dur-strike)*(progress-phase)/(1-phase);return maktwoAttackPose({customVisual:true,hand:"right",t,dur,spec,contact:null});};})()')((x,l,h)=>Math.max(l,Math.min(h,x)));
}

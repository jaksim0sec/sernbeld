// Presentation extraction from the original studio-integration poseTraversal.
// A committed body remains authoritative; only the visual rig is tucked.
export const ease=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);};
export function mantleVisualY(from,to,t){
 const reach=ease(0,.25,t),pull=ease(.24,.66,t),settle=ease(.77,1,t),rise=to-from;
 const low=Math.max(0,Math.min(1,(1.31-rise)/.85)),down=from-(rise<=1.10?.37:.57)*low*reach;
 const tuck=Math.max(down,to-.81),raised=Math.max(tuck,to-.56),folded=down+(tuck-down)*pull+(raised-tuck)*ease(.57,.76,t);
 return folded+(to-folded)*settle;
}
export function traversalBase(actor,t,mantle){
 const settle=ease(.77,1,t),pull=ease(.24,.66,t),curl=mantle?ease(.3,.68,t)*(1-settle):0,crouch=mantle?.82*pull*(1-settle):0;
 actor.B.pelvis.position.copy(actor.rest.pelvis);
 actor.pose({waist:[-(mantle?9+41*crouch:4),0],ribcage:[-(mantle?10*crouch:3),0],neck:[6],thigh_left:[mantle?14+curl*84:28,2],shin_left:[mantle?13+curl*84:43],thigh_right:[mantle?10+curl*66:32,2],shin_right:[mantle?13+curl*78:48],upper_arm_left:[42,8],forearm_left:[36,0],upper_arm_right:[42,8],forearm_right:[36,0]});
 for(const side of ['left','right'])actor.grip(side,.08);
}

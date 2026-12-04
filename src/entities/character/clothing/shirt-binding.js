import {acquireGarmentBinding} from './garment-binding.js';

// The shirt's authored rig supplies semantic constraints; no clothing-specific
// branching is needed inside the generic binder. Other garments can supply
// different groups (e.g. thighs/shins, feet, head) and rigid zones.
const torso=['pelvis','waist','ribcage','neck'];
const chain=side=>['upper_arm_'+side,'forearm_'+side];
const sides=['right','left'];
function smoothstep(lo,hi,x){
 const t=Math.min(1,Math.max(0,(x-lo)/(hi-lo)));
 return t*t*(3-2*t);
}
const armGroups=sides.map(side=>[...chain(side),'hand_'+side,...['thumb','index','middle','ring','pinky'].flatMap(f=>[0,1,2,3].map(i=>f+'_'+side+'_'+i))]);
function channels(asset,i){const k=i*4;return {side:asset.influence[k+2],shoulder:asset.influence[k]/255,kind:asset.influence[k+3]};}
export const SHIRT_BINDING_POLICY=Object.freeze({
 bakeId:'shirt-v1',
 bakeRevision:2,
 regions:armGroups,
 limbs:sides.map(side=>({parent:'upper_arm_'+side,joint:'forearm_'+side,tip:'hand_'+side})),
 limbRegion(i,asset){const c=channels(asset,i);return c.kind===1?c.side:-1;},
 guide(i,asset){const c=channels(asset,i);return {region:c.side,amount:c.kind<2?c.shoulder:0};},
 constrain(i,asset,weights,bones){
  const c=channels(asset,i),side=c.side?'left':'right',upper=bones.get('upper_arm_'+side);
  const ids=torso.map(n=>bones.get(n)).filter(v=>v!==undefined);
  // Keep torso/collar/button weights on the torso chain. The sleeve attaches
  // to this shoulder. The shared limb binder resolves its elbow and cuff.
  const tw=ids.map(id=>Math.max(0,weights[id])),sum=tw.reduce((a,b)=>a+b,0);
  const arm=c.kind<2?c.shoulder:0;
  weights.fill(0);
  for(let k=0;k<ids.length;k++)weights[ids[k]]=sum>1e-8?(1-arm)*tw[k]/sum:0;
  if(sum<=1e-8)weights[bones.get('ribcage')]=1-arm;
  weights[upper]=arm;
 },
 fit(i,asset){return channels(asset,i).kind<2;},
 renderRest(rest,asset,actor){
  if(actor.profile.body!=='female')return rest;
  // The upper panel sits inside the female shoulder surface. Raise the panel
  // through its neckline and taper the adjustment into the existing sleeve fit.
  const fitted=rest.slice();
  for(let i=0;i<asset.meta.shirtVertices;i++){
   const j=i*3,x=asset.position[j],y=asset.position[j+1],z=asset.position[j+2];
   const amount=smoothstep(1.34,1.45,y)*(1-smoothstep(.14,.24,Math.abs(x)));
   fitted[j+1]+=.019*amount;
   fitted[j+2]+=.009*amount*Math.max(-1,Math.min(1,(z-.026)/.045));
  }
  return fitted;
 },
 // Unfitted authored collar surfaces are authoritative over historical baked rest positions.
 restoreAuthoredRest(i,asset){return channels(asset,i).kind===2;},
 smoothing:10,
 gradientLimit:12,
 poseLinearBlend:0.25,
 maxInfluences:8,
 attributes:asset=>[['aRest',asset.position,3,false],['aColor',asset.color,3,true],['aDetail',asset.detail,4,false],['aInfluence',asset.influence,4,false]],
 parts:[
  {id:'top',accept:(a,b,c,asset)=>[a,b,c].every(i=>asset.influence[i*4+3]!==2),coverageAllowed(i,p,ref,actor){
   // Neck, head and facial features remain intact even when a nearby collar
   // overlaps the neck in reference space. Only the torso/arms may be masked.
   const neck=actor.data.bones.find(b=>b.id==='neck').pivot[1]/1428;
   return p[i*3+1]<neck*ref.frame.elements[0]+ref.frame.elements[13]-.012;
  },coverage:(a,b,c,asset)=>Math.max(a,b,c)<asset.meta.shirtVertices,firstPersonCoverage:(a,b,c,asset)=>Math.max(a,b,c)<asset.meta.shirtVertices&&[a,b,c].every(i=>asset.influence[i*4+3]===1||asset.influence[i*4]>=128)},
  {id:'collar',accept:(a,b,c,asset)=>[a,b,c].every(i=>asset.influence[i*4+3]===2)}
 ]
});
export function acquireShirtBinding(T,actor,asset,fullIndex){return acquireGarmentBinding(T,actor,asset,SHIRT_BINDING_POLICY,fullIndex);}

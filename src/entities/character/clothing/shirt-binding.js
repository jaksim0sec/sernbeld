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
 renderRest(rest,asset,actor,ref){
  if(actor.profile.body!=='female')return rest;
  const fitted=rest.slice(),collarStart=asset.meta.shirtVertices;
  const collarEnd=collarStart+asset.meta.collarVertices;
  const elbowAxes=sides.map((_,side)=>{
   const shoulder=ref.pivots[side*2],elbow=ref.pivots[side*2+1];
   const dx=elbow[0]-shoulder[0],dy=elbow[1]-shoulder[1],length=Math.hypot(dx,dy);
   return {elbow,ax:dx/length,ay:dy/length};
  });
  for(let i=0;i<asset.meta.vertices;i++){
   if(i>=collarStart&&i<collarEnd)continue;
   const j=i*3,x=asset.position[j],y=asset.position[j+1],z=asset.position[j+2];
   const shoulder=smoothstep(1.34,1.45,y)*(1-smoothstep(.13,.23,Math.abs(x)));
   const lift=smoothstep(1.31,1.45,y)*(1-smoothstep(.13,.25,Math.abs(x)));
   // Reduce the discontinuity where independently fitted torso and sleeve meet.
   const retainShape=.5*shoulder*smoothstep(.065,.135,Math.abs(x));
   fitted[j]+=(x-rest[j])*retainShape;
   fitted[j+1]+=(y-rest[j+1])*retainShape;
   fitted[j+2]+=(z-rest[j+2])*retainShape;
   fitted[j+1]+=.019*lift;
   fitted[j+2]+=.009*lift*Math.max(-1,Math.min(1,(z-.026)/.045));

   // Run the shirt shoulder lift into the upper sleeve, and give the back
   // of the elbow room through the full transition between its two bones.
   if(asset.influence[i*4+3]!==1)continue;
   const {elbow,ax,ay}=elbowAxes[asset.influence[i*4+2]];
   const dx=rest[j]-elbow[0],dy=rest[j+1]-elbow[1],dz=rest[j+2]-elbow[2];
   const axial=dx*ax+dy*ay,across=dx*ay-dy*ax;
   const radius=Math.hypot(across,dz);
   if(radius>1e-5){
    const rear=.5-.5*dz/radius;
    const clearance=(1-smoothstep(.020,.105,Math.abs(axial)))*(.003+.006*rear);
    fitted[j]+=clearance*across*ay/radius;
    fitted[j+1]-=clearance*across*ax/radius;
    fitted[j+2]+=clearance*dz/radius;
   }
  }
  // The refitted band ends above and inside the authored shirt opening.
  // Flare its base into the opening so the front fold and rear join meet it.
  const top=rest[collarStart*3+1];
  let front=-Infinity,back=Infinity;
  for(let i=collarStart;i<collarEnd;i++){
   const j=i*3;
   if(Math.abs(rest[j+1]-top)>.0001)continue;
   front=Math.max(front,rest[j+2]);
   back=Math.min(back,rest[j+2]);
  }
  const centerZ=(front+back)/2;
  for(let i=collarStart;i<collarEnd;i++){
   const j=i*3,x=rest[j],y=rest[j+1],z=rest[j+2]-centerZ;
   const radius=Math.hypot(x,z);
   if(radius<1e-5)continue;
   const forward=z/radius;
   const base=smoothstep(.008,.031,top-y);
   const flare=(.021+.002*Math.max(0,forward))*base;
   fitted[j]+=flare*x/radius;
   fitted[j+1]-=(.004+.008*Math.abs(forward))*base;
   fitted[j+2]+=flare*z/radius;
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

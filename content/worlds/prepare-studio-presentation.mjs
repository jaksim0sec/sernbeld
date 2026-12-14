// Build-time adapter of the canonical Studio, not a second character authoring source.
// Export original indexed geometry, coverage, palette influences and sampled
// bone transforms; Android performs actual GPU skinning, not vertex-frame playback.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {loadStudioSource,loadStudioLod} from '../../src/entities/character/studio-source.js';
import {createStudioGeometry} from '../../src/entities/character/studio-geometry.js';
import {createStudioModel} from '../../src/entities/character/studio-model.js';
import {normalizeStudioCharacter,resolveNpcAppearance} from '../../src/entities/character/appearance.js';
import {traversalBase} from '../../platform/web/traversal-pose.mjs';
import {animatePlayer,strideLength,gripFrame,mountWeapon,armTargets,poseGrip} from '../../src/entities/character/avatar-motion.js';
import {createTrainingDefinitions,createTrainingPresentation} from '../../src/entities/character/training-weapons.js';
import {createCarryPresentation,applyWeaponCarry} from '../../src/entities/character/weapon-carry.js';
import {createSchoolyardMotion,pivotFootTarget} from '../../src/entities/character/schoolyard-motion.js';
import {sourceThrustPoseFactory} from './encounter-player-pose.mjs';
const root=new URL('../../',import.meta.url),out=new URL('native/shared-runtime/build/authority-content/lab/',root);
globalThis.fetch=async input=>{
 const url=new URL(input);if(url.protocol!=='file:')throw Error('Unexpected exporter request '+url);
 url.search='';try{return new Response(readFileSync(url));}catch(e){return new Response(String(e),{status:404});}
};
const {T,Loader}=new Function(readFileSync(new URL('src/vendor/three-gltf.part.js',root),'utf8')+';return {T:three_module_exports,Loader:GLTFLoader};')();
const [source,lod]=await Promise.all([loadStudioSource(),loadStudioLod()]);
assert(source.garmentBakes&&lod,'Canonical garment/LOD sidecars required');source.lod=lod;
const factory=createStudioGeometry(source);
const thrust=sourceThrustPoseFactory(readFileSync(new URL('src/gameplay/gameplay.part.js',root),'utf8'));
const exportActor=(profile,actorScale,dir,filename,identity=null,equipped=false)=>{
const actor=createStudioModel(T,factory,profile,{clothing:true,scale:actorScale});
assert.equal(actor.bones.length,47);assert(actor.clothing.getEquipped('top')&&actor.clothing.getEquipped('pants'));
actor.setLOD(identity?2:1);actor.group.updateMatrixWorld(true);
const parents=actor.bones.map(b=>actor.bones.indexOf(b.parent));
const bindInv=actor.mesh.bindMatrix.clone().invert();
const rest=actor.skeleton.boneInverses.flatMap(m=>{const p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3();bindInv.clone().multiply(m.clone().invert()).decompose(p,q,s);return [...p.toArray(),...q.toArray()];});
const chains=['left','right'].flatMap(side=>['upper_arm_','forearm_','hand_'].map(k=>actor.bones.indexOf(actor.B[k+side]))).concat(['left','right'].flatMap(side=>['thigh_','shin_','foot_'].map(k=>actor.bones.indexOf(actor.B[k+side]))));
assert(chains.every(i=>i>=0));
const handFrames=['left','right'].flatMap(side=>{const f=gripFrame(T,actor,side);return [...f.grip.clone().multiplyScalar(actor.units*actor.group.scale.x).toArray(),...f.frameInv.toArray()];});
const soles=['left','right'].map(side=>actor.B['foot_'+side].getWorldPosition(new T.Vector3()).y);
// Preserve the source pose's actual local axes, ordered bone identities and
// finger flexion metadata. No independent rig definition is authored.
const poseNames=['waist','ribcage','neck','head','thigh_left','shin_left','thigh_right','shin_right','upper_arm_left','forearm_left','upper_arm_right','forearm_right'];
const poseBones=poseNames.map(name=>actor.bones.indexOf(actor.B[name]));assert(poseBones.every(i=>i>=0));
// Extract the existing sole selector verbatim, not a new proxy footprint.
const studioSource=readFileSync(new URL('src/entities/character/studio-integration.js',root),'utf8');
const soleAt=studioSource.indexOf('function footSoleOffsets(');
assert(soleAt>=0);
const sourceSole=new Function(studioSource.slice(soleAt,studioSource.indexOf('\n}',soleAt)+2)+'\nreturn footSoleOffsets;')();
const soleOffsets=['left','right'].map(side=>sourceSole(T,actor,side).map(v=>v.multiplyScalar(actor.units*actorScale).toArray()));
assert(soleOffsets.every(a=>a.length>0&&a.length<=6));
const poseAxes=actor.data.bones.map(b=>b.axes.map(a=>a.d));assert.equal(poseAxes.length,47);
const gripBones=actor.data.hands.flatMap(h=>h.fingers.flatMap(f=>f.joints.map((id,i)=>{
 const b=actor.data.bones.find(b=>b.id===id);return [actor.bones.indexOf(actor.B[id]),h.id.endsWith('_right')?1:0,f.flex[i],b.axes[0].min,b.axes[0].max];
})));assert(gripBones.every(x=>x[0]>=0));
const objects=[];actor.group.traverse(o=>{if(o.isMesh&&o.visible)objects.push(o);});
const v=new T.Vector3(),q=new T.Quaternion(),scale=new T.Vector3(),tmp=new T.Matrix4(),inverse=new T.Matrix4();
const meshes=objects.map(o=>{
 const g=o.geometry,a=g.attributes,binding=o.userData.garmentBinding,body=o===actor.mesh;
 assert(body||binding||o===actor.hair?.mesh,'Unexpected presentation mesh '+o.name);
 assert(g.index&&a.position&&a.normal);
 const mode=body?0:binding?1:2,blend=binding?.poseLinearBlend??0,palette=body?47:binding?binding.boneIds.length:1;
 const model=o.matrixWorld.clone(),vertex=[],indices=Array.from(g.index.array);
 const skin=o.material.uniforms.uSkinLight?.value,solid=o.material.uniforms.uColor?.value??o.material.uniforms.uHair?.value;
 // Compact LOD vertices instead of uploading the full source vertex buffer.
 const remap=new Map(),ix=[];
 for(const i of indices){
  if(!remap.has(i)){
   remap.set(i,remap.size);
   const color=body?(a.aSkin.getX(i)>.5?skin:new T.Color().fromBufferAttribute(a.color,i)):
      a.aColor?new T.Color().fromBufferAttribute(a.aColor,i):solid??new T.Color(0xffffff);
   const cover=body?a.aClothCover.getX(i):a.aLayerCover&&o.material.uniforms.uLayerCover?.value>.5?a.aLayerCover.getX(i):0;
   const j=body?a.skinIndex:binding?a.aJoint:null,w=body?a.skinWeight:binding?a.aWeight:null;
   const extraJ=a.aJointExtra,extraW=a.aWeightExtra;
   const ids=[],weights=[];
   for(let k=0;k<8;k++){
    const joint=k<4?j:extraJ,weight=k<4?w:extraW,kk=k%4;
    ids.push(joint?joint.array[i*4+kk]:0);
    weights.push(weight?weight.array[i*4+kk]/(weight.normalized?255:1):k===0&&!j?1:0);
   }
   assert(ids.every(id=>id>=0&&id<palette));
   vertex.push(a.position.getX(i),a.position.getY(i),a.position.getZ(i),color.r,color.g,color.b,cover,...ids,...weights);
  }
  ix.push(remap.get(i));
 }
 assert(vertex.every(Number.isFinite));assert(ix.length%3===0);
 model.decompose(v,q,scale);assert(Math.abs(scale.x-scale.y)<1e-6&&Math.abs(scale.x-scale.z)<1e-6);
 // Body and garments retain their authored local coordinate system; model
 // transform is static. Hair is a rigid mesh attached to the head.
 const base=mode===2?new T.Matrix4():model;
 const boneMap=body?Array.from({length:47},(_,i)=>i):binding?binding.boneIds:[actor.bones.indexOf(actor.B.head)];
 return {o,body,binding,mode,blend,palette,vertex,ix,base,restWorld:model,boneMap,frames:[]};
});
assert(meshes.some(m=>m.body)&&meshes.filter(m=>m.binding).length>=3);
function dq(matrix){
 matrix.decompose(v,q,scale);q.normalize();
 assert(Math.abs(scale.x-1)<1e-4&&Math.abs(scale.y-1)<1e-4&&Math.abs(scale.z-1)<1e-4,'non-rigid skin matrix');
 return [q.x,q.y,q.z,q.w,.5*(v.x*q.w+v.y*q.z-v.z*q.y),.5*(-v.x*q.z+v.y*q.w+v.z*q.x),.5*(v.x*q.y-v.y*q.x+v.z*q.w),-.5*(v.x*q.x+v.y*q.y+v.z*q.z)];
}
function capture(m){
 const o=m.o;
 if(m.body){
   actor.skeleton.update();
   const inv=o.matrixWorld.clone().invert();
   return actor.bones.flatMap((b,i)=>dq(tmp.copy(inv).multiply(b.matrixWorld).multiply(actor.skeleton.boneInverses[i]).multiply(o.bindMatrix)));
 }
 if(m.binding){
   o.userData.updateGarmentPose();
   const {uGarmentReal,uGarmentDual}=o.material.uniforms;
   return uGarmentReal.value.flatMap((r,i)=>[...r.toArray(),...uGarmentDual.value[i].toArray()]);
 }
 // Hair has constant authored scale; use the rest world matrix as base and
 // apply the bone delta in that frame.
 return dq(tmp.copy(m.restWorld).invert().multiply(o.matrixWorld));
}
for(const m of meshes)if(m.mode===2)m.base=m.restWorld;
// Garments are baked in the original attention reference, not the body bind
// pose. Capture the constant rest-to-garment-reference transform once.
actor.pose({});actor.group.updateMatrixWorld(true);
for(const m of meshes)m.reference=capture(m);
// Independent source-base FK oracle, generated from the approved Web
// expression itself, before any runtime hand/foot reach fitting.
if(!identity&&!equipped){
 const src=readFileSync(new URL('platform/web/source-pose.mjs',root),'utf8');
 const phase=src.slice(src.indexOf('const clamp01='),src.indexOf('const traversalEase='));
 const pose=src.slice(src.indexOf(' function poseTraversal('));
 const body=pose.slice(pose.indexOf('  const settle='),pose.indexOf('  actor.group.quaternion.copy'));
 const expr=pose.slice(pose.indexOf('  const curl='),pose.indexOf('  actor.group.updateWorldMatrix'));
 const base=new Function('actor','action','t','startFloor',phase+'\nconst {kind,previous}=action,mantle=kind==="mantle",crest=kind==="crest",rise=action.to.y-action.from.y,lowStep=startFloor!==null&&rise<=1.10,root=actor.group.position;\n'+body+'\n'+expr);
 const fixtures=[];
 for(const kind of [1,2,3,4])for(const t of [0,.21,.5,.84,1]){
  const raw=Array(82).fill(0);raw[0]=kind;raw[1]=t;raw[2]=-1;raw[6]=kind%2;raw[12]=.9;raw[13]=.85;raw[72]=1;raw[74]=.92;
  for(let i=0;i<4;i++){
   raw[15+7*i]=.55;raw[16+7*i]=1.4-i*.25;raw[18+7*i]=kind===1?0:-1;raw[19+7*i]=kind===1?1:0;raw[21+7*i]=1;
   if(kind!==2){raw[43+7*i]=.55;raw[44+7*i]=1-i*.25;raw[46+7*i]=-1;raw[49+7*i]=1;}
  }
  if(kind===1&&t<=.5)raw.fill(0,43,71);
  const previous=kind!==2&&raw[49]!==0&&kind!==3?{tilt:0}:null,low=kind===1&&!previous;
  actor.group.position.set(0,0,0);actor.group.quaternion.identity();
  base(actor,{kind:['','mantle','latch','climb','crest'][kind],from:{y:0},to:{y:.85},moving:raw[6],tilt:0,oldTilt:0,previous},t,low?0:null);
  // Lip blending on mantle has the same original reach phase.
  const u=Math.max(0,Math.min(1,t/.25)),lip=kind===1?(previous?u*u*(3-2*u):1):0;
  for(const side of ['left','right'])actor.grip(side,.055+.095*lip);
  actor.group.position.set(0,0,0);actor.group.quaternion.identity();actor.group.updateMatrixWorld(true);
  const expected=meshes.map(m=>capture(m));
  fixtures.push({raw,floor:low?0:null,expected});
 }
 actor.pose({});actor.group.position.set(0,0,0);actor.group.quaternion.identity();actor.group.updateMatrixWorld(true);
 // Independent source constrained-knee oracle on actual authored limb vectors.
 const sourceFn=(source,name)=>{const i=source.indexOf('function '+name+'(');assert(i>=0);return source.slice(i,source.indexOf('\n}',i)+2);};
 const solver=new Function('T', ['hingeReachAngle','groundLegDistance','hingeSignedAngle','solveGroundHinge'].map(n=>sourceFn(studioSource,n)).join('\n')+'\nreturn {groundLegDistance,solveGroundHinge};')(T);
 const armSource=readFileSync(new URL('src/entities/character/avatar-motion.js',root),'utf8');
 const reachFn=new Function('const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));\n'+sourceFn(armSource,'fitSurfaceReachOffset')+'\nreturn fitSurfaceReachOffset;')();
 const hinges=[];
 for(const side of ['left','right']){
  const upper=actor.B['shin_'+side].position.clone().multiplyScalar(actor.units*actorScale);
  const lower=actor.B['foot_'+side].position.clone().multiplyScalar(actor.units*actorScale);
  const spec=actor.data.bones.find(b=>b.id==='shin_'+side).axes[0];
  const axis=new T.Vector3(...spec.d).normalize();
  for(const length of [.08,.25,.42,.62,.79,1.1])for(const flex of [0,24]){
   const authored=new T.Quaternion().setFromAxisAngle(axis,.7);
   const dir=new T.Vector3(.12,-.87,.36).normalize(),pole=new T.Vector3(0,0,1).addScaledVector(dir,-dir.z).normalize();
   const d=solver.groundLegDistance(upper.length(),lower.length(),length,spec.max);
   const lo=Math.max(flex,spec.min);
   const solved=solver.solveGroundHinge(T,upper,lower,{...spec,min:lo},d,authored,dir,pole);assert(solved);
   const ankle=upper.clone().add(lower.clone().applyQuaternion(solved.knee)).applyQuaternion(solved.hip);
   hinges.push({upper:upper.toArray(),lower:lower.toArray(),axis:axis.toArray(),lo,hi:spec.max,length,authored:authored.toArray(),dir:dir.toArray(),pole:pole.toArray(),angle:solved.angle,reach:solved.reach,hip:solved.hip.toArray(),knee:solved.knee.toArray(),ankle:ankle.toArray()});
  }
 }
 const reaches=[];
 for(const x of [-.18,-.02,.14])for(const y of [.21,.55,.86])for(const w of [0,.35,1]){
  const holds=[{x,y,lateral:.05,min:.22,max:.57,weight:w},{x:x+.035,y:y-.08,lateral:.08,min:.22,max:.57,weight:1}];
  reaches.push({holds,expected:reachFn(holds)});
 }
 const solveArm=new Function('T','const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));\n'+['armRig','frameQuat','alignFrames','twistAbout','clampArmReach','guideSurfacePole','solveArmChain'].map(n=>sourceFn(armSource,n)).join('\n')+'\nreturn solveArmChain;')(T);
 const arms=[];
 for(const [sideIndex,side] of ['left','right'].entries()){
  actor._armRig=null;const motion={};
  const u=actor.B['upper_arm_'+side],l=actor.B['forearm_'+side],h=actor.B['hand_'+side];
  const spec=actor.data.bones.find(b=>b.id==='forearm_'+side).axes[1];
  const upper=l.position.clone().multiplyScalar(actor.units*actorScale),lower=h.position.clone().multiplyScalar(actor.units*actorScale);
  for(let i=0;i<48;i++){
   actor.pose({waist:[-7,8*Math.sin(i*.13)],ribcage:[-3,6]});
   actor.group.position.set(0,0,0);actor.group.rotation.set(.08*Math.sin(i*.2),.7*Math.sin(i*.11),0);actor.group.updateMatrixWorld(true,false);
   const rotation=actor.group.quaternion.clone(),inv=rotation.clone().invert();
   const shoulder=u.getWorldPosition(new T.Vector3());
   const sign=sideIndex===0?-1:1;
   const target=shoulder.clone().add(new T.Vector3(sign*(.08+.07*Math.sin(i*.27)),.25+.35*Math.cos(i*.16),.35+.14*Math.sin(i*.11)).applyQuaternion(rotation));
   const hand=new T.Quaternion().setFromAxisAngle(new T.Vector3(.1,.95,.2).normalize(),i*.21).premultiply(rotation);
   const pole=new T.Vector3(sign*.65,-.71,.27+.18*Math.sin(i*.31)).applyQuaternion(rotation);
   const parent=u.parent.getWorldQuaternion(new T.Quaternion()).premultiply(inv);
   const dt=[1/60,1/120,.033][i%3];
   const solved=solveArm(T,actor,side,target,hand,pole,{surfaceMotion:motion,dt});
   actor.group.updateMatrixWorld(true,false);
   arms.push({side:sideIndex,dt,shoulder:shoulder.clone().applyQuaternion(inv).toArray(),target:target.clone().applyQuaternion(inv).toArray(),hand:hand.clone().premultiply(inv).toArray(),pole:pole.clone().applyQuaternion(inv).toArray(),parent:parent.toArray(),rotation:rotation.toArray(),upper:upper.toArray(),lower:lower.toArray(),min:spec.min,max:spec.max,expected:[u.quaternion.toArray(),l.quaternion.toArray(),h.quaternion.toArray()],elbow:solved.elbow.clone().applyQuaternion(inv).toArray(),wrist:solved.wrist.clone().applyQuaternion(inv).toArray(),twist:motion.twist,rawTwist:motion.rawTwist});
  }
 }
 actor._armRig=null;actor.pose({});actor.group.position.set(0,0,0);actor.group.quaternion.identity();actor.group.updateMatrixWorld(true,false);
 actor.phase=0;
 const pivotMotion=createSchoolyardMotion(actor),turns=[],feet=[null,null];
 const player={vel:{x:0,y:0,z:0},onGround:true,swimming:false,pitch:0,yaw:0,keyboardSteering:true,slide:null,stepRise:0};
 for(let i=0;i<160;i++){
  const dt=[1/60,1/120,.033][i%3],turn=i<40?3:i<80?-2.5:i<120?.7:0,speed=i>=32&&i<42?.9:.08;
  const enabled=i<145;player.keyboardSteering=enabled;
  const pose=pivotMotion.update(dt,i*dt,player,null,{turnRate:turn,gaitSpeed:speed,runSpeed:7.5});
  const inputs=[];
  for(const [sideIndex,side] of ['left','right'].entries()){
   const current={x:(sideIndex===0?-.12:.12)+.04*Math.sin(i*.08),z:.08*Math.cos(i*.1)},neutral={x:current.x+.06*Math.sin(i*.15),z:current.z+.05};
   if(pose.pivotWeight<.005){feet[sideIndex]=null;inputs.push(null);continue;}
   const out=pivotFootTarget(feet[sideIndex],side,pose.pivotPhase,current,neutral,pose.pivotWeight);feet[sideIndex]=out.state;
   inputs.push({current:[current.x,0,current.z],neutral:[neutral.x,0,neutral.z],expected:[out.x,out.z,out.lift]});
  }
  turns.push({dt,turn,speed,enabled,weight:pose.pivotWeight,phase:pose.pivotPhase,feet:inputs});
 }
 actor.pose({});actor.group.position.set(0,0,0);actor.group.quaternion.identity();actor.group.updateMatrixWorld(true,false);
 writeFileSync(new URL('studio-pose-reference.json',dir),JSON.stringify({fixtures,hinges,reaches,arms,turns}));
}
const clips=[
 {speed:0,ground:true,swim:false,slide:false,duration:2.4},
 {speed:2.6,ground:true,swim:false,slide:false,duration:strideLength(2.6)/2.6},
 {speed:7.5,ground:true,swim:false,slide:false,duration:strideLength(7.5)/7.5},
 {speed:2.6,ground:false,swim:true,slide:false,duration:2*Math.PI/(2.2+1.25)},
 {speed:2.6,ground:false,swim:false,slide:false,duration:.58},
 {speed:4,ground:false,swim:false,slide:true,duration:.9},
 {speed:0,ground:false,swim:false,slide:false,duration:.46,traversal:2},
 {speed:0,ground:false,swim:false,slide:false,duration:1.2,traversal:1},
 ...(!identity?[{speed:0,ground:true,swim:false,slide:false,duration:.55,thrust:true}]:[])
];
const count=32,dt=1/60;
for(const clip of clips){
 actor._schoolyardMotion=null;actor.phase=0;
 const player={vel:{x:0,y:clip.ground||clip.swim?0:-1,z:clip.speed},onGround:clip.ground,swimming:clip.swim,pitch:0,yaw:0,keyboardSteering:false,slide:clip.slide?{ux:0,uz:-1,k:2}:null,stepRise:0};
 const carry=createCarryPresentation();
 const pivot=id=>new T.Vector3(...actor.data.bones.find(b=>b.id===id).pivot).multiplyScalar(actor.units/1428).add(actor.model.position);
 const chest=pivot('upper_arm_left').add(pivot('upper_arm_right')).multiplyScalar(.5);
 const animate=(step,time,swing)=>{
  animatePlayer(actor,step,time,player,swing,equipped?{right:true}:{},{runSpeed:7.5,gaitSpeed:clip.speed});
  if(!equipped||clip.swim||clip.slide||clip.traversal)return;
  const frame=carry.update(step,null,clip.speed,7.5);
  if(!swing)applyWeaponCarry(T,actor,'sword',frame,{side:'right',spine:true});
  else {
   actor.group.updateMatrixWorld(true);
   const m=actor.group.matrixWorld;
   for(const side of ['right','left']){
    const armed=side==='right',target=armTargets(T,side,swing,{armed,first:false,phase:actor.phase,moving:Math.min(1,clip.speed/2)});
    if(!armed&&!target.show)continue;
    poseGrip(T,actor,side,target.grip.add(chest).applyMatrix4(m),target.blade.transformDirection(m),target.inward.transformDirection(m),target.pole.transformDirection(m));
   }
  }
 };
 for(let i=0;i<120;i++)animate(dt,i*dt,null);
 actor.phase=0;
 for(let i=0;i<count;i++){
  const step=clip.duration/count;
  if(clip.traversal)traversalBase(actor,i/(count-1),clip.traversal===1);
  else animate(step,2+i*step,clip.thrust?thrust(i/(count-1)):null);
  actor.group.updateMatrixWorld(true);
  for(const m of meshes){const values=capture(m);assert.equal(values.length,m.palette*8);assert(values.every(Number.isFinite));m.frames.push(...values);}
 }
}
const chunks=[],u=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);chunks.push(b);},floats=values=>{const b=Buffer.alloc(values.length*4);values.forEach((x,i)=>b.writeFloatLE(x,i*4));chunks.push(b);};
chunks.push(Buffer.from('SBAV6\0\0\0'));u(meshes.length);u(clips.length);u(count);u(47);floats(clips.map(c=>c.duration));
for(const p of parents)u(p+1);floats(rest);for(const i of chains)u(i);floats(handFrames);floats(soles);
for(const i of poseBones)u(i);
for(const axes of poseAxes){u(axes.length);for(const axis of axes)floats(axis);}
for(const b of actor.data.bones)for(const a of b.axes)floats([a.min,a.max]);
for(const samples of soleOffsets){u(samples.length);for(const sample of samples)floats(sample);}
u(gripBones.length);for(const [id,side,flex,min,max] of gripBones){u(id);u(side);floats([flex,min,max]);}
for(const m of meshes){
 u(m.mode);u(m.palette);u(m.vertex.length/23);u(m.ix.length);floats([m.blend]);floats(m.base.elements);for(const i of m.boneMap)u(i);floats(m.reference);
 floats(m.vertex);const ix=Buffer.alloc(m.ix.length*4);m.ix.forEach((x,i)=>ix.writeUInt32LE(x,i*4));chunks.push(ix);floats(m.frames);
}
const bytes=Buffer.concat(chunks);mkdirSync(dir,{recursive:true});writeFileSync(new URL(filename+'.bin',dir),bytes);
const hash=x=>createHash('sha256').update(x).digest('hex');
writeFileSync(new URL(filename+'.json',dir),JSON.stringify({identity,profile,source:'studio-v1',body:actor.profile.body,bones:47,sourceSha256:hash(readFileSync(new URL('assets/models/characters/studio-v1.json.gz',root))),sha256:hash(bytes),meshes:meshes.map(m=>({name:m.o.name,vertices:m.vertex.length/23,triangles:m.ix.length/3,palette:m.palette,mode:m.mode})),clips:clips.map(c=>({speed:c.speed,ground:c.ground,swim:c.swim,slide:c.slide,duration:c.duration})),samples:count},null,2));
console.log('PASS exported original clothed Studio presentation',meshes.length,'meshes',bytes.length,'bytes, 47 bones');
actor.dispose();return hash(bytes);
};
exportActor(normalizeStudioCharacter(),1,out,'studio-preview');
const equippedDir=new URL('../encounter-pose-live-equipped/',out);
exportActor(normalizeStudioCharacter(),1,equippedDir,'studio-equipped-preview',null,true);
// Export the actual approved GLB in the source hand's coordinate frame. The
// existing Android diagnostic shader consumes source base colours, not textures.
async function exportEquippedSword(){
 const actor=createStudioModel(T,factory,normalizeStudioCharacter(),{clothing:true,scale:1});
 const game=readFileSync(new URL('src/gameplay/gameplay.part.js',root),'utf8');
 const a=game.indexOf('var COL = { steel:'),b=game.indexOf('const worldAssetMaterials=',a);
 assert(a>=0&&b>a);
 const names=['BufferAttribute','BufferGeometry','Matrix4','Vector3','Quaternion','Euler','CylinderGeometry','ConeGeometry','BoxGeometry','SphereGeometry'];
 const models=new Function(...names,game.slice(a,b)+';return MODELS;')(...names.map(n=>T[n]));
 const def={...createTrainingDefinitions().training_sword,id:'training_sword'};
 const asset=new URL('assets/models/weapons/'+def.asset,root),raw=readFileSync(asset);
 const load=async url=>{
  assert.equal(new URL(url).href,asset.href);
  // Match the existing skeletal exporter: preserve geometry and base colour
  // while dropping texture-dependent material features in the headless loader.
  const len=raw.readUInt32LE(12),doc=JSON.parse(raw.subarray(20,20+len).toString()),bin=raw.subarray(20+len+8);
  for(const m of doc.materials??[]){
   for(const k of Object.keys(m))if(/Texture$/.test(k))delete m[k];
   for(const k of Object.keys(m.pbrMetallicRoughness??{}))if(/Texture$/.test(k))delete m.pbrMetallicRoughness[k];
   delete m.extensions;
  }
  delete doc.images;delete doc.textures;delete doc.samplers;
  const omit=k=>!k.startsWith('KHR_texture')&&!k.startsWith('KHR_materials');
  if(doc.extensionsRequired)doc.extensionsRequired=doc.extensionsRequired.filter(omit);
  if(doc.extensionsUsed)doc.extensionsUsed=doc.extensionsUsed.filter(omit);
  let j=Buffer.from(JSON.stringify(doc));j=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]);
  const h=Buffer.alloc(20),bh=Buffer.alloc(8);h.writeUInt32LE(0x46546c67);h.writeUInt32LE(2,4);h.writeUInt32LE(20+j.length+8+bin.length,8);h.writeUInt32LE(j.length,12);h.writeUInt32LE(0x4e4f534a,16);bh.writeUInt32LE(bin.length);bh.writeUInt32LE(0x004e4942,4);
  const glb=Buffer.concat([h,j,bh,bin]);return new Promise((resolve,reject)=>new Loader().parse(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength),'',resolve,reject));
 };
 const weapon=new T.Mesh(models.sword(),new T.MeshBasicMaterial({visible:false}));weapon.userData.handleY=-.08;
 createTrainingPresentation(T,load)(weapon,def);assert(await weapon.userData.assetReady,'Approved sword GLB unavailable');
 const hand=actor.B.hand_right;hand.add(mountWeapon(T,actor,'right',weapon));actor.group.updateMatrixWorld(true);
 const inv=hand.matrixWorld.clone().invert(),scale=hand.getWorldScale(new T.Vector3()).x,vertices=[];
 const v=new T.Vector3(),matrix=new T.Matrix4();
 let meshes=0;
 weapon.traverse(o=>{
  if(o===weapon||!o.isMesh)return;
  meshes++;const p=o.geometry.attributes.position,c=o.geometry.attributes.color,ix=o.geometry.index;
  const color=o.material.color??new T.Color(0xffffff);matrix.copy(inv).multiply(o.matrixWorld);
  const n=ix?ix.count:p.count;assert(n%3===0);
  for(let j=0;j<n;j++){const i=ix?ix.getX(j):j;v.fromBufferAttribute(p,i).applyMatrix4(matrix).multiplyScalar(scale);
   vertices.push(v.x,v.y,v.z,color.r*(c?c.getX(i):1),color.g*(c?c.getY(i):1),color.b*(c?c.getZ(i):1));}
 });
 assert(meshes>0&&vertices.length>0&&vertices.every(Number.isFinite));
 const bytes=Buffer.alloc(12+vertices.length*4);bytes.write('SBEQGEO1');bytes.writeUInt32LE(vertices.length/6,8);vertices.forEach((x,i)=>bytes.writeFloatLE(x,12+i*4));
 writeFileSync(new URL('training-sword-hand.bin',equippedDir),bytes);
 writeFileSync(new URL('training-sword-hand.json',equippedDir),JSON.stringify({definition:def.id,source:def.asset,sourceSha256:createHash('sha256').update(raw).digest('hex'),sha256:createHash('sha256').update(bytes).digest('hex'),meshes,vertices:vertices.length/6,coordinate:'source-right-hand-metres',materials:'source-base-colour'},null,2));
 console.log('PASS original training sword source hand geometry',meshes,vertices.length/6);
 weapon.removeFromParent();weapon.geometry.dispose();actor.dispose();
}
await exportEquippedSword();
const townDir=new URL('../town/',out),data=JSON.parse(readFileSync(new URL('scene.json',townDir),'utf8'));
const assets=[];
for(const t of data.targets.filter(t=>t.kind===4)){
 const def=data.residents.find(n=>n.id===t.identity);assert(def);
 const appearance=resolveNpcAppearance(def.appearanceTitle?{...def,title:def.appearanceTitle}:def);
 const sha256=exportActor(appearance.character,def.scale??1,townDir,'resident-'+t.id,t.identity);
 assets.push({id:t.id,identity:t.identity,body:appearance.gender,sha256});
}
assert.equal(new Set(assets.map(a=>a.sha256)).size,assets.length);
writeFileSync(new URL('resident-assets.json',townDir),JSON.stringify(assets));
console.log('PASS distinct source resident profiles',JSON.stringify(assets));

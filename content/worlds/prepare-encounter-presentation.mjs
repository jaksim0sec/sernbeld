import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createSkeletonRig} from '../../src/entities/character/skeleton-rig.js';
import {createReferenceSampler} from '../../src/entities/character/claude-motion-reference.js';
import {applyGestureTargets,captureGesturePose,blendGesturePose} from '../../src/entities/character/gesture-retarget.js';
import {groundLegDistance,solveGroundHinge} from '../../src/entities/character/studio-integration.js';
import {mountWeapon,guideSurfacePole,gaitPhaseStep} from '../../src/entities/character/avatar-motion.js';
import {serneldWeaponAssets} from '../../src/core/serneld-content.js';
import {createTrainingDefinitions} from '../../src/entities/character/training-weapons.js';
import {motionContactWindow} from '../../src/core/combat-actions.js';
import {createCombatResolver,createCombatHealth} from '../../src/core/combat-resolver.js';
const root=new URL('../../',import.meta.url),out=new URL('native/shared-runtime/build/authority-content/encounter/',root);
const read=p=>readFileSync(new URL(p,root)),hash=b=>createHash('sha256').update(b).digest('hex');
const {T,Loader}=new Function(read('src/vendor/three-gltf.part.js').toString()+';return {T:three_module_exports,Loader:GLTFLoader};')();
const source='assets/models/skeleton/skeleton_low_field.glb',weapon='assets/models/weapons/skeleton_soldier_sword.glb';
const motionSource='assets/motions/claude-v1/combat.json',sourceMotion=JSON.parse(read(motionSource)).find(m=>m.id==='claude.combat.slash');
const meta=JSON.parse(readFileSync(new URL('scene.json',out)));
assert.equal(meta.encounter.motion,sourceMotion.id);
assert.equal(meta.encounter.enemyAsset,'skeleton_soldier_sword');
// Node export retains source geometry, hierarchy and base colors.
// Source texture and shader parity is outside this preview gate.
async function model(path){
 const raw=read(path),len=raw.readUInt32LE(12),doc=JSON.parse(raw.subarray(20,20+len).toString()),bin=raw.subarray(20+len+8);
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
 const glb=Buffer.concat([h,j,bh,bin]);return (await new Promise((resolve,reject)=>new Loader().parse(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength),'',resolve,reject))).scene;
}
const actor=createSkeletonRig(T,await model(source),{height:meta.encounter.height/1000});
const sword=await model(weapon),gear=serneldWeaponAssets.skeleton_soldier_sword,holder=new T.Group();
sword.position.fromArray(gear.grip).multiplyScalar(-gear.scale);sword.scale.setScalar(gear.scale);holder.add(sword);holder.userData.handleY=0;
actor.B.hand_right.add(mountWeapon(T,actor,'right',holder));
const meshes=[];actor.group.traverse(o=>{if(o.isMesh&&o.visible)meshes.push(o);});assert(meshes.length>5&&meshes.length<=128);
const frames=24,clipCount=3;
const entries=meshes.map(o=>{
 const a=o.geometry.attributes.position,c=o.geometry.attributes.color,ix=o.geometry.index;
 const vertices=[],indices=ix?Array.from(ix.array):Array.from({length:a.count},(_,i)=>i);
 assert(indices.length%3===0&&indices.length<=900000);
 const col=o.material.color??new T.Color(0xffffff);
 for(const i of indices)vertices.push(a.getX(i),a.getY(i),a.getZ(i),col.r*(c?c.getX(i):1),col.g*(c?c.getY(i):1),col.b*(c?c.getZ(i):1));
 assert(vertices.every(Number.isFinite));
 return {o,vertices,matrices:[]};
});
const sample=createReferenceSampler(sourceMotion,{restHipY:actor.rigMetrics.restHipY});
for(let clip=0;clip<clipCount;clip++){
 actor.speed=clip===1?meta.encounter.speed/1000:0;
 for(let i=0;i<90;i++)actor.animate(1/60,i/60);
 for(let i=0;i<frames;i++){
  const t=i/(frames-1)*(clip===2?sourceMotion.duration:1);
  actor.animate(1/frames,t);
  if(clip===2){
   const frame=actor.shapeAttack(sample(t),{first:sourceMotion.referencePhases.find(p=>p[3]===1)[0],melee:true,id:'sword.slash'},t);
   applyGestureTargets(T,actor,frame,sourceMotion,()=>{},{upperBodyOnly:true});
  }
  actor.group.updateMatrixWorld(true);
  for(const e of entries){assert(e.o.matrixWorld.elements.every(Number.isFinite));e.matrices.push(...e.o.matrixWorld.elements);}
 }
}
const chunks=[Buffer.from('SBENEMY1')],u=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);chunks.push(b);},floats=a=>{const b=Buffer.alloc(a.length*4);a.forEach((v,i)=>b.writeFloatLE(v,i*4));chunks.push(b);};
u(entries.length);u(frames);u(clipCount);
for(const e of entries){u(e.vertices.length/6);floats(e.vertices);floats(e.matrices);}
const bytes=Buffer.concat(chunks);writeFileSync(new URL('enemy.bin',out),bytes);
writeFileSync(new URL('enemy.json',out),JSON.stringify({source,weapon,motion:sourceMotion.id,sourceHashes:[hash(read(source)),hash(read(weapon)),hash(read(motionSource))],meshes:entries.length,frames,clips:['idle','walk','slash-upper-body'],sha256:hash(bytes)}));
console.log('PASS source skeletal rigid-mesh pose export',entries.length,frames,bytes.length);

 // Bounded authored-pose trial. Keep the historical scene identity and
 // presentation export unchanged; only the new scene opts into sampled contact.
 // These are actual mounted source rig points, not a guessed area or reach.
 const poseActor=createSkeletonRig(T,await model(source),{height:meta.encounter.height/1000});
 const poseSword=await model(weapon),poseHolder=new T.Group();
 poseSword.position.fromArray(gear.grip).multiplyScalar(-gear.scale);
 poseSword.scale.setScalar(gear.scale);poseHolder.add(poseSword);poseHolder.userData.handleY=0;
 poseActor.B.hand_right.add(mountWeapon(T,poseActor,'right',poseHolder));
 const tipLocal=new T.Vector3(...gear.tipPoint).multiplyScalar(gear.scale).add(poseSword.position);
 const baseLocal=new T.Vector3(0,poseHolder.userData.handleY,0).lerp(tipLocal,.19);
 const poseSampler=createReferenceSampler(sourceMotion,{restHipY:poseActor.rigMetrics.restHipY});
 const cut=sourceMotion.referencePhases.find(p=>p[3]===1),start=Math.ceil(cut[0]*60),end=Math.ceil(cut[1]*60);
 for(let i=0;i<90;i++)poseActor.animate(1/60,i/60);
 const edgeRows=[],poseMeshes=[];
 poseActor.group.traverse(o=>{if(o.isMesh&&o.visible)poseMeshes.push(o);});
 assert.equal(poseMeshes.length,entries.length);
 const poseFrames=Math.ceil(sourceMotion.duration*60)+1;
 const poseMatrices=poseMeshes.map(()=>[]);
 for(let i=0;i<poseFrames;i++){
  const t=Math.min(sourceMotion.duration,i/60);
  poseActor.animate(1/60,t);
  applyGestureTargets(T,poseActor,poseActor.shapeAttack(poseSampler(t),{first:cut[0],melee:true,id:'sword.slash'},t),sourceMotion,()=>{},{upperBodyOnly:true});
  poseActor.group.updateMatrixWorld(true);
  const edge=[poseHolder.localToWorld(baseLocal.clone()),poseHolder.localToWorld(tipLocal.clone())];
  // Integer micrometres are the committed source-data representation.
  const row=edge.flatMap(p=>[p.x,p.y,p.z].map(x=>Math.round(x*1e6)));
  assert(row.every(Number.isSafeInteger));if(i<=end)edgeRows.push(row);
  poseMeshes.forEach((o,j)=>{assert(o.matrixWorld.elements.every(Number.isFinite));poseMatrices[j].push(...o.matrixWorld.elements);});
 }
 assert(edgeRows.some(r=>r.some((v,i)=>v!==edgeRows[0][i])));
 const poseMeta={...meta,sourcePoseContact:{profile:'source-upper-body-rig-v1',start,end,edgeRows,sourceHashes:[hash(read(source)),hash(read(weapon)),hash(read(motionSource))]}};
 delete poseMeta.identity;
 const poseIdentity=hash(JSON.stringify(poseMeta)),poseOut=new URL('../encounter-pose/',out);mkdirSync(poseOut,{recursive:true});
 const legacyScene=readFileSync(new URL('scene.txt',out),'utf8');
 const poseScene=legacyScene.replace(meta.identity,poseIdentity)+'SBPOSECONTACT1 '+edgeRows.length+'\n'+edgeRows.map(r=>r.join(' ')).join('\n')+'\n';
 writeFileSync(new URL('scene.txt',poseOut),poseScene);
 writeFileSync(new URL('scene.json',poseOut),JSON.stringify({...poseMeta,identity:poseIdentity},null,2));
 writeFileSync(new URL('world.glb',poseOut),readFileSync(new URL('world.glb',out)));
 // Draw the exact same sampled pose used by authority, not a second
 // independently phased approximation. Keep historical idle/walk assets.
 const poseChunks=[Buffer.from('SBENEMY1')],pu=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);poseChunks.push(b);},pf=a=>{const b=Buffer.alloc(a.length*4);a.forEach((v,i)=>b.writeFloatLE(v,i*4));poseChunks.push(b);};
 pu(entries.length);pu(poseFrames);pu(clipCount);
 entries.forEach((e,j)=>{
  pu(e.vertices.length/6);pf(e.vertices);
  const mats=[];
  for(let clip=0;clip<2;clip++)for(let i=0;i<poseFrames;i++){
   const k=Math.round(i/(poseFrames-1)*(frames-1));
   mats.push(...e.matrices.slice((clip*frames+k)*16,(clip*frames+k+1)*16));
  }
  mats.push(...poseMatrices[j]);pf(mats);
 });
 const poseBytes=Buffer.concat(poseChunks);
 writeFileSync(new URL('enemy.bin',poseOut),poseBytes);
 writeFileSync(new URL('enemy.json',poseOut),JSON.stringify({source,weapon,motion:sourceMotion.id,frames:poseFrames,clips:['idle','walk','slash-upper-body-60hz'],sha256:hash(poseBytes),sceneIdentity:poseIdentity}));
 console.log('PASS shared source pose presentation clock',poseFrames);
 // Independent original resolver over the exported source pose at several
 // fixed actor-relative target locations, using the original active window.
 const origin={x:0,y:0,z:0},vec=(x,y,z)=>({x,y,z});
 const oracle=[];
 for(const [x,z] of [[0,0],[.3,.4],[-.3,.4],[0,.8],[.6,0],[-.6,0],[0,2]]){
  const entities=[{id:1,region:'fixture'},{id:2,region:'fixture'}];
  const caps=new Map([[1,{...createCombatHealth(),team:'a'}],[2,{...createCombatHealth(),team:'b',hurtboxes:()=>[{x,y:0,z,height:1.72,radius:.35}]}]]);
  const registry={get:id=>entities.find(e=>e.id===id),list:()=>entities,getCapability:(id,key)=>key==='combat'?caps.get(id):key==='stats'?caps.get(id)?.stats:undefined};
  const resolver=createCombatResolver({registry}),cast=resolver.begin({sourceId:1,damage:1});assert(cast);
  let first=0;
  for(let i=start;i<=end&&!first;i++){
   const window=motionContactWindow(sourceMotion,(i-1)/60,i/60,0);assert(window);
   const prev=edgeRows[i-1].map(v=>v/1e6),curr=edgeRows[i].map(v=>v/1e6);
   const lo=Math.max(0,window[0]*60-(i-1)),hi=Math.min(1,window[1]*60-(i-1));
   const lerp=(a,b,t)=>a+(b-a)*t,from=prev.map((v,j)=>lerp(v,curr[j],lo)),to=prev.map((v,j)=>lerp(v,curr[j],hi));
   const n=Math.max(1,Math.ceil(Math.max(Math.hypot(...to.slice(0,3).map((v,j)=>v-from[j])),Math.hypot(...to.slice(3).map((v,j)=>v-from[j+3])))/.085));
   for(let k=0;k<=n;k++){
    const p=from.map((v,j)=>lerp(v,to[j],k/n));
    if(resolver.segment(cast,vec(...p.slice(0,3)),vec(...p.slice(3)),.075)?.hit){first=i;break;}
   }
  }
  oracle.push([x,z,first]);
 }
 assert(oracle.some(r=>r[2]>0)&&oracle.some(r=>!r[2]));
 writeFileSync(new URL('pose-oracle.txt',poseOut),oracle.length+'\n'+oracle.map(r=>r.join(' ')).join('\n')+'\n');
 console.log('PASS source mounted rig coordinate export and actual resolver oracle',edgeRows.length,oracle.length);

 // Full-body source field clip. Retain the historical upper-body scene
 // and its saves. This reference track starts from a fixed guard stance
 // on level support; it is not a replacement for live terrain-dependent IK.
 const studioSource='src/entities/character/studio-integration.js',labSource='src/entities/character/lab-combatant.js',stanceSource='assets/motions/claude-v1/stances.json';
 const studio=read(studioSource).toString(),labCode=read(labSource).toString();
 const section=(s,a,b)=>{const first=s.indexOf(a),last=s.indexOf(b,first+1);assert(first>=0&&last>first);return s.slice(first,last);};
 // Reuse the actual source combat-foot closure, including its scratch
 // declarations and ground-flex policy, without editing the source runtime.
 const scratch=section(studio,' const footV=new T.Vector3()',' function fitFeet(');
 const footCode=section(studio,' function solveFoot(',' const SLIDE_POSE=');
 const sourceFoot=new Function('T','groundLegDistance','solveGroundHinge','guideSurfacePole','clamp01',scratch+footCode+';return solveCombatFoot;')(T,groundLegDistance,solveGroundHinge,guideSurfacePole,x=>Math.max(0,Math.min(1,x)));
 const stance=JSON.parse(read(stanceSource)).find(m=>m.id==='claude.stance.sword');assert(stance);
 const fullActor=createSkeletonRig(T,await model(source),{height:meta.encounter.height/1000});
 const fullSword=await model(weapon),fullHolder=new T.Group();
 fullSword.position.fromArray(gear.grip).multiplyScalar(-gear.scale);fullSword.scale.setScalar(gear.scale);fullHolder.add(fullSword);fullHolder.userData.handleY=0;
 fullActor.B.hand_right.add(mountWeapon(T,fullActor,'right',fullHolder));
 const fullTip=new T.Vector3(...gear.tipPoint).multiplyScalar(gear.scale).add(fullSword.position),fullBase=new T.Vector3(0,fullHolder.userData.handleY,0).lerp(fullTip,.19);
 const fullSample=createReferenceSampler(sourceMotion,{restHipY:fullActor.rigMetrics.restHipY}),sampleStance=createReferenceSampler(stance,{restHipY:fullActor.rigMetrics.restHipY});
 const fullMeshes=[];fullActor.group.traverse(o=>{if(o.isMesh&&o.visible)fullMeshes.push(o);});assert.equal(fullMeshes.length,entries.length);
 let rootX=0,rootZ=0,footCalls=0;
 const solveFoot=(...args)=>{footCalls++;sourceFoot(...args);};
 // Export requested displacement; actual world acceptance stays in Session.
 const stepAction=new Function('move','nearbyBlockers','yaw',section(labCode,' function stepAction(',' function applyRecoveryStance(')+';return stepAction;')((dx,dz)=>{rootX+=dx;rootZ+=dz;return true;},()=>[],0);
 const recovery=new Function('T','actor','sampleStance','stance','solveFoot','captureGesturePose','blendGesturePose','applyGestureTargets','age',section(labCode,' function applyRecoveryStance(',' function edgeAt(')+';return applyRecoveryStance;');
 for(let i=0;i<90;i++)fullActor.animate(1/60,i/60);
 fullActor.animate(1/60,0);
 applyGestureTargets(T,fullActor,sampleStance(0),stance,solveFoot,{locomotion:.93});
 const active={from:captureGesturePose(fullActor),travel:0,action:{record:sourceMotion,rootStart:fullSample(0,0).hip,first:cut[0],melee:true,id:'sword.slash'}};
 const fullEdges=[],fullRoot=[],fullMatrices=fullMeshes.map(()=>[]);
 const supportRows=[],supportOracle=[];
 // Match skeleton-rig.supportFeet's exact mesh-parent and sole-vertex
 // admission, then evaluate the original function with independently
 // prescribed floor heights. Retain the *pre-correction* ankle XZ and
 // sole minima, since a translated post-pose cannot recover these inputs.
 const footSoles=[];
 for(const side of ['left','right']){
  const ankle=fullActor.B['foot_'+side],vertices=[];
  fullActor.model.traverse(mesh=>{
   if(!mesh.isMesh||mesh.parent!==ankle)return;
   mesh.geometry.computeBoundingBox();
   const p=mesh.geometry.attributes.position,box=mesh.geometry.boundingBox;
   for(let j=0;j<p.count;j++){
    const v=new T.Vector3().fromBufferAttribute(p,j);
    if(v.y<box.min.y+.012)vertices.push([mesh,v]);
   }
  });
  assert(vertices.length>0);footSoles.push({ankle,vertices});
 }
 const pelvis=fullActor.B.pelvis;
 for(const mesh of fullMeshes){
  let node=mesh;while(node&&node!==pelvis)node=node.parent;
  assert.equal(node,pelvis,'support correction must translate every rendered part');
 }
 const supportSample=()=>{
  fullActor.group.updateWorldMatrix(true,true);
  const m=pelvis.parent.matrixWorld.elements;
  assert(Math.abs(m[4])<1e-9&&Math.abs(m[6])<1e-9&&m[5]>0);
  const rows=footSoles.flatMap(({ankle,vertices})=>{
   const p=ankle.getWorldPosition(new T.Vector3());
   const low=Math.min(...vertices.map(([mesh,v])=>v.clone().applyMatrix4(mesh.matrixWorld).y));
   return [p.x,p.z,low];
  });
  const raw=[...rows,m[5]],row=raw.map(v=>Math.round(v*1e6));
  const initial=pelvis.position.clone();
  const sampleFloors=(left,right)=>{
   let index=0;
   fullActor.supportFeet(()=>[left,right][index++]);
   assert.equal(index,2);
   const shift=(pelvis.position.y-initial.y)*m[5];
   pelvis.position.copy(initial);
   fullActor.group.updateWorldMatrix(true,true);
   return shift;
  };
  const flat=sampleFloors(0,0);
  for(const [left,right] of [[0,0],[.04,-.03],[-.08,.09],[.24,.24],[-.28,-.28]]){
   supportOracle.push([...row,left,right,sampleFloors(left,right)-flat]);
  }
  return row;
 };
 for(let i=0;i<poseFrames;i++){
  const t=Math.min(sourceMotion.duration,i/60);
  if(i){
   fullActor.animate(1/60,t);
   const gait=captureGesturePose(fullActor),frame=fullSample(t);
   stepAction(frame,active);
   applyGestureTargets(T,fullActor,fullActor.shapeAttack(frame,active.action,t),sourceMotion,solveFoot);
   const smooth=u=>(u=Math.max(0,Math.min(1,u)),u*u*(3-2*u));
   blendGesturePose(fullActor,active.from,1-smooth(t/.12));
   recovery(T,fullActor,sampleStance,stance,solveFoot,captureGesturePose,blendGesturePose,applyGestureTargets,t)(gait,active,t);
   supportRows.push(supportSample());
   fullActor.supportFeet(()=>0);
  }
  if(!i)supportRows.push([0,0,0,0,0,0,0]);
  fullActor.group.updateWorldMatrix(true,true);
  const row=[fullHolder.localToWorld(fullBase.clone()),fullHolder.localToWorld(fullTip.clone())].flatMap(p=>[p.x,p.y,p.z].map(x=>Math.round(x*1e6)));
  assert(row.every(Number.isSafeInteger));if(i<=end)fullEdges.push(row);
  fullRoot.push([Math.round(rootX*1e6),Math.round(rootZ*1e6)]);
  fullMeshes.forEach((o,j)=>{assert(o.matrixWorld.elements.every(Number.isFinite));fullMatrices[j].push(...o.matrixWorld.elements);});
 }
 assert(footCalls>=2*(poseFrames-1));assert(fullRoot.some(r=>r[0]||r[1]));assert(fullEdges.some((r,i)=>r.some((v,j)=>v!==edgeRows[i][j])));
 const fullMeta={...meta,sourcePoseContact:{profile:'source-field-full-body-flat-v1',start,end,edgeRows:fullEdges,rootRows:fullRoot,sourceHashes:[source,weapon,motionSource,stanceSource,studioSource,labSource].map(p=>hash(read(p)))}};
 delete fullMeta.identity;
 const previousFullIdentity=hash(JSON.stringify(fullMeta)),fullOut=new URL('../encounter-pose-full/',out);mkdirSync(fullOut,{recursive:true});
 // Execute the source clock closures under multiple live input histories.
 // Stub only visual sinks; the original turn, speed and animate arithmetic
 // runs unchanged. This is a clock oracle, not a new baked entry pose.
 const rigCode=read('src/entities/character/skeleton-rig.js').toString();
 const wrapCode=labCode.match(/const wrap=angle=>[^;]+;/)?.[0];
 const speedCode=labCode.match(/visibleSpeed\+=\(speed-visibleSpeed\)\*\(1-Math\.exp\(-12\*dt\)\);/)?.[0];
 assert(wrapCode&&speedCode);
 const turnCode=section(labCode,' function turn(',' function canEngage(');
 const animateCode=section(rigCode,'  animate(dt,t,{gazeYaw=0}={}){','  dispose(){');
 const sourceClock=new Function('gaitPhaseStep',
   'let phase=0,moving=0,look=0,ribLook=0,yaw=-Math.PI/2,visibleSpeed=0;'+wrapCode+turnCode+
   'const actor={speed:0,grip(){}};const sides=["left","right"],clearReassembly=()=>{},pose=()=>{},supportFeet=()=>{};const methods={'+animateCode+'};'+
   'return (speed,heading,turning,t)=>{const dt=1/60;let gazeYaw=0;if(turning){turn(heading,dt);gazeYaw=wrap(heading-yaw);}'+speedCode+
   'actor.speed=visibleSpeed;methods.animate(dt,t,{gazeYaw});return [visibleSpeed,moving,phase,look,ribLook,yaw];};');
 const histories=[[],[],[],[]];
 for(let k=0;k<histories.length;k++){
  const tick=sourceClock(gaitPhaseStep);
  for(let i=0;i<180;i++){
   const speed=k===0?0:k===1?(i<80?1.55:0):k===2?(i%60<35?2.4:.3):(i<30?4.5:i<95?1.1:0);
   const heading=k===0?-.4:k===1?1.7:k===2?(i<90?2.3:-2):(i<65?-.8:1.2);
   const turning=i<140,guard=turning&&speed<.5;
   histories[k].push([speed,heading,+turning,+guard,...tick(speed,heading,turning,(i+1)/60)]);
  }
 }
 assert(new Set(histories.map(rows=>rows.at(-1)[6])).size===histories.length);
 writeFileSync(new URL('gait-oracle.txt',fullOut),histories.length+'\n'+histories.map(rows=>rows.length+'\n'+rows.map(row=>row.join(' ')).join('\n')).join('\n')+'\n');
 console.log('PASS original live gait/turn clock oracle',histories.reduce((n,rows)=>n+rows.length,0));
 // Independent, source-executed dynamic admission oracle. These rows are
 // expected observations for future native pose evaluation, never runtime
 // entry samples. Keep the original input history alongside every result.
 const liveClock=new Function(wrapCode+turnCode+
   'let yaw=-Math.PI/2,visibleSpeed=0;return (speed,heading,turning)=>{const dt=1/60;let gazeYaw=0;if(turning){turn(heading,dt);gazeYaw=wrap(heading-yaw);}'+speedCode+
   'return {yaw,gazeYaw,visibleSpeed};};');
 const liveTemplate=await model(source),liveWeapon=await model(weapon),liveHistories=[];
 let liveBones;
 for(let k=0;k<4;k++){
  const actor=createSkeletonRig(T,liveTemplate,{height:meta.encounter.height/1000});
  const sword=liveWeapon.clone(true),holder=new T.Group();
  sword.position.fromArray(gear.grip).multiplyScalar(-gear.scale);sword.scale.setScalar(gear.scale);holder.add(sword);holder.userData.handleY=0;
  actor.B.hand_right.add(mountWeapon(T,actor,'right',holder));
  const tip=new T.Vector3(...gear.tipPoint).multiplyScalar(gear.scale).add(sword.position);
  const base=new T.Vector3(0,holder.userData.handleY,0).lerp(tip,.19);
  const stanceSampler=createReferenceSampler(stance,{restHipY:actor.rigMetrics.restHipY});
  const actionSampler=createReferenceSampler(sourceMotion,{restHipY:actor.rigMetrics.restHipY});
  const clock=liveClock(),gradient=k===3?[.12,-.08]:[0,0],ground=(x,z)=>gradient[0]*x+gradient[1]*z;
  const move=(dx,dz)=>{actor.group.position.x+=dx;actor.group.position.z+=dz;actor.group.position.y=ground(actor.group.position.x,actor.group.position.z);return true;};
  const renderMeshes=[];actor.group.traverse(o=>{if(o.isMesh&&o.visible)renderMeshes.push(o);});
  assert.equal(renderMeshes.length,fullMeshes.length);
  renderMeshes.forEach((o,j)=>assert.equal(o.name,fullMeshes[j].name));
  const state=()=>{
   actor.group.updateWorldMatrix(true,true);
   const pose=captureGesturePose(actor);
   const inverse=actor.group.matrixWorld.clone().invert();
   const matrices=renderMeshes.flatMap(o=>inverse.clone().multiply(o.matrixWorld).elements);
   assert(matrices.every(Number.isFinite));
   const row={matrices,pelvis:pose.pelvis.toArray(),rotations:pose.rotations.map(q=>q.toArray()),
    edge:[base,tip].flatMap(p=>actor.group.worldToLocal(holder.localToWorld(p.clone())).toArray()),
    position:actor.group.position.toArray(),yaw:actor.group.rotation.y};
   assert([...row.pelvis,...row.rotations.flat(),...row.edge,...row.position,row.yaw].every(Number.isFinite));
   return row;
  };
  liveBones=Object.keys(actor.B);assert.equal(liveBones.length,21);
  const inputs=[];
  for(let i=0;i<180;i++){
   const speed=k===0?0:k===1?(i<150?1.55:0):k===2?(i%60<35?2.4:.3):(i<30?4.5:i<175?1.1:0);
   const heading=k===0?-.4:k===1?1.7:k===2?(i<90?2.3:-2):(i<65?-.8:1.2),guard=speed<.5;
   const {yaw,gazeYaw,visibleSpeed}=clock(speed,heading,true),t=(i+1)/60;
   inputs.push([speed,heading,+guard]);
   if(speed)move(Math.sin(heading)*speed/60,Math.cos(heading)*speed/60);
   actor.speed=visibleSpeed;actor.group.rotation.y=yaw;actor.animate(1/60,t,{gazeYaw});
   applyGestureTargets(T,actor,stanceSampler(t),stance,sourceFoot,{locomotion:guard?.93:1});
  }
  const entry=state(),cast={from:captureGesturePose(actor),travel:0,action:{record:sourceMotion,rootStart:actionSampler(0,0).hip,first:cut[0],melee:true,id:'sword.slash'}};
  const advanceRoot=new Function('move','nearbyBlockers','yaw',section(labCode,' function stepAction(',' function applyRecoveryStance(')+';return stepAction;')(move,()=>[],actor.group.rotation.y);
  const frames=[];
  for(let i=1;i<poseFrames;i++){
   const t=Math.min(sourceMotion.duration,i/60),age=(180+i)/60,{visibleSpeed}=clock(0,0,false);
   actor.speed=visibleSpeed;actor.animate(1/60,age,{gazeYaw:0});
   const gait=captureGesturePose(actor),frame=actionSampler(t);
   advanceRoot(frame,cast);applyGestureTargets(T,actor,actor.shapeAttack(frame,cast.action,t),sourceMotion,sourceFoot);
   const u=Math.max(0,Math.min(1,t/.12));blendGesturePose(actor,cast.from,1-u*u*(3-2*u));
   recovery(T,actor,stanceSampler,stance,sourceFoot,captureGesturePose,blendGesturePose,applyGestureTargets,age)(gait,cast,t);
   // First record the untouched original source response.
   const raw=captureGesturePose(actor);
   actor.supportFeet(ground);const original=state(),originalPose=captureGesturePose(actor);
   // Independent reference for the additional per-foot refinement. Use the
   // original JS foot solver, preserving authored lift and ankle orientation.
   blendGesturePose(actor,raw,1);
   actor.supportFeet(()=>actor.group.position.y);actor.group.updateMatrixWorld(true);
   const feet=['left','right'].map(side=>{
    const foot=actor.B['foot_'+side],target=foot.getWorldPosition(new T.Vector3()),rotation=foot.getWorldQuaternion(new T.Quaternion());
    target.y+=ground(target.x,target.z)-actor.group.position.y;return {side,target,rotation};
   });
   blendGesturePose(actor,originalPose,1);actor.group.updateMatrixWorld(true);
   for(const {side,target,rotation} of feet){
    const foot=actor.B['foot_'+side];
    if(Math.abs(target.y-foot.getWorldPosition(new T.Vector3()).y)<1e-7)continue;
    const pole=actor.B['shin_'+side].getWorldPosition(new T.Vector3()).sub(actor.B['thigh_'+side].getWorldPosition(new T.Vector3()));
    sourceFoot(actor,side,target,rotation,pole);
   }
   const adapted=state();original.terrainMatrices=adapted.matrices;
   blendGesturePose(actor,originalPose,1);frames.push(original);
  }
  liveHistories.push({inputs,gradient,entry,frames});
 }
 const edgeDifference=(a,b)=>Math.max(Math.hypot(...a.edge.slice(0,3).map((v,i)=>v-b.edge[i])),Math.hypot(...a.edge.slice(3).map((v,i)=>v-b.edge[i+3])));
 assert(Math.max(...liveHistories.slice(1).map(h=>edgeDifference(liveHistories[0].entry,h.entry)))>.01);
 assert(Math.max(...liveHistories.slice(1).map(h=>edgeDifference(liveHistories[0].frames[0],h.frames[0])))>.01);
 assert(liveHistories.every(h=>h.frames.length===poseFrames-1));
 writeFileSync(new URL('live-pose-oracle.json',fullOut),JSON.stringify({version:1,fixture:'controlled source steering inputs, not full source AI',height:meta.encounter.height/1000,sourceHashes:[source,weapon,motionSource,stanceSource,studioSource,labSource].map(p=>hash(read(p))),bones:liveBones,dt:1/60,histories:liveHistories}));
 console.log('PASS original dynamic admission pose and mounted coordinates / controlled gait histories',liveHistories.length,poseFrames-1);
 // Export only immutable source rig/target inputs. Dynamic expected poses
 // remain in a separate test oracle and never feed the evaluator.
 const modelActor=createSkeletonRig(T,liveTemplate,{height:meta.encounter.height/1000});
 const modelHolder=new T.Group();modelHolder.userData.handleY=0;
 modelActor.B.hand_right.add(mountWeapon(T,modelActor,'right',modelHolder));
 const modelTip=new T.Vector3(...gear.tipPoint).multiplyScalar(gear.scale).add(new T.Vector3(...gear.grip).multiplyScalar(-gear.scale));
 const modelBase=new T.Vector3(0,0,0).lerp(modelTip,.19);
 modelActor.group.updateMatrixWorld(true);
 const modelBones=modelActor.bones,metrics=modelActor.rigMetrics;
 const rows=['SBPOSEMODEL1 '+modelBones.length];
 for(const b of modelBones){
  const parent=modelBones.indexOf(b.parent);
  assert(parent<0||parent<modelBones.indexOf(b));
  rows.push([parent,...b.position.toArray(),...b.quaternion.toArray()].join(' '));
 }
 rows.push([metrics.bodyScale,metrics.restHipY,metrics.armLength,...metrics.shoulder.toArray(),...metrics.chestRest.toArray(),metrics.ankles.left,metrics.ankles.right].join(' '));
 for(const side of ['left','right']){
  const h=metrics.hands[side];rows.push(['h','pn','g','e','grip','palm'].flatMap(k=>h[k].toArray()).join(' '));
 }
 const curves=JSON.parse(modelActor.B.pelvis.userData.grip);
 for(const side of ['left','right'])for(const key of ['fingers','thumb']){
  const curve=curves[modelActor.B[key+'_'+side].name];rows.push(String(curve.times.length));
  curve.times.forEach((t,i)=>rows.push([t,...curve.q[i]].join(' ')));
 }
 for(const side of ['left','right']){
  const foot=modelActor.B['foot_'+side],points=[];
  modelActor.model.traverse(mesh=>{
   if(!mesh.isMesh||mesh.parent!==foot)return;
   mesh.geometry.computeBoundingBox();const a=mesh.geometry.attributes.position,box=mesh.geometry.boundingBox;
   for(let i=0;i<a.count;i++){const p=new T.Vector3().fromBufferAttribute(a,i);if(p.y<box.min.y+.012)points.push(p.applyMatrix4(mesh.matrix).toArray());}
  });
  assert(points.length);rows.push(String(points.length),...points.map(p=>p.join(' ')));
 }
 for(const p of [modelBase,modelTip])rows.push(modelActor.B.hand_right.worldToLocal(modelHolder.localToWorld(p.clone())).toArray().join(' '));
 const channels=['hip','yaw','pel','wst','chest','neck','head','lf','rf','kp','rh','lh','rp','lp','g','hs','l2','fs'];
 for(const clip of [stance,sourceMotion]){
  assert.deepEqual(clip.handModes,['palm','grip']);assert.equal(clip.secondaryGripOffset,-.1);
  rows.push([clip.duration,+!!clip.loop].join(' '));
  for(const ch of channels){
   const keys=clip.keys.filter(k=>Object.hasOwn(k,ch));assert(keys.length);
   rows.push([keys[0][ch].length,keys.length].join(' '));
   for(const k of keys){const e=['s','io','o','o3','o5','i','i3','h'].indexOf(k.e||'s');assert(e>=0);rows.push([k.t,e,...k[ch]].join(' '));}
  }
 }
 writeFileSync(new URL('live-pose-model.txt',fullOut),rows.join('\n')+'\n');
 const oracleRows=[String(liveHistories.length)];
 const serializePose=p=>[...p.pelvis,...p.rotations.flat(),...p.edge,...p.position,p.yaw].join(' ');
 for(const h of liveHistories){
  oracleRows.push([h.inputs.length,h.frames.length,...h.gradient].join(' '),...h.inputs.map(x=>x.join(' ')),serializePose(h.entry),...h.frames.map(serializePose));
 }
 writeFileSync(new URL('live-pose-oracle.txt',fullOut),oracleRows.join('\n')+'\n');
 // Expected render matrices are test-only; neither runtime consumes them.
 const renderRows=[fullMeshes.length+' '+liveHistories.length];
 for(const h of liveHistories){
  renderRows.push(h.entry.matrices.join(' '));
  for(const f of h.frames)renderRows.push(f.matrices.join(' '),f.terrainMatrices.join(' '));
 }
 writeFileSync(new URL('live-pose-render-oracle.txt',fullOut),renderRows.join('\n')+'\n');
 assert(liveHistories[3].frames.some(f=>f.matrices.some((v,i)=>Math.abs(v-f.terrainMatrices[i])>1e-4)),'slope must actually change render transforms');


 const previousFullScene=legacyScene.replace(meta.identity,previousFullIdentity)+'SBPOSECONTACT2 '+fullEdges.length+'\n'+fullEdges.map(r=>r.join(' ')).join('\n')+'\n'+fullRoot.length+'\n'+fullRoot.map(r=>r.join(' ')).join('\n')+'\n';
 // Keep the old identity reconstructible for a canonical save migration.
 fullMeta.sourcePoseSupport={profile:'source-sole-minimum-v1',previousFullIdentity,supportRows};
 const fullIdentity=hash(JSON.stringify(fullMeta));
 const fullScene=previousFullScene.replace(previousFullIdentity,fullIdentity)+'SBPOSESUPPORT1 '+previousFullIdentity+' '+supportRows.length+'\n'+supportRows.map(r=>r.join(' ')).join('\n')+'\n';
 writeFileSync(new URL('scene-legacy.txt',fullOut),previousFullScene);
 writeFileSync(new URL('scene.txt',fullOut),fullScene);
 writeFileSync(new URL('support-oracle.txt',fullOut),supportOracle.length+'\n'+supportOracle.map(r=>r.join(' ')).join('\n')+'\n');
 assert.equal(supportRows.length,poseFrames);assert.equal(supportOracle.length,(poseFrames-1)*5);
 console.log('PASS original source supportFeet floor-response oracle',supportOracle.length);
 writeFileSync(new URL('scene.json',fullOut),JSON.stringify({...fullMeta,identity:fullIdentity},null,2));
 writeFileSync(new URL('world.glb',fullOut),readFileSync(new URL('world.glb',out)));
 const fullChunks=[Buffer.from('SBENEMY1')],fu=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);fullChunks.push(b);},ff=a=>{const b=Buffer.alloc(a.length*4);a.forEach((v,i)=>b.writeFloatLE(v,i*4));fullChunks.push(b);};
 fu(entries.length);fu(poseFrames);fu(clipCount);
 entries.forEach((e,j)=>{
  fu(e.vertices.length/6);ff(e.vertices);
  const mats=[];
  for(let clip=0;clip<2;clip++)for(let i=0;i<poseFrames;i++){
   const k=Math.round(i/(poseFrames-1)*(frames-1));
   mats.push(...e.matrices.slice((clip*frames+k)*16,(clip*frames+k+1)*16));
  }
  mats.push(...fullMatrices[j]);ff(mats);
 });
 const fullBytes=Buffer.concat(fullChunks);
 writeFileSync(new URL('enemy.bin',fullOut),fullBytes);
 writeFileSync(new URL('enemy.json',fullOut),JSON.stringify({source,weapon,motion:sourceMotion.id,frames:poseFrames,clips:['idle','walk','slash-full-body-60hz'],sha256:hash(fullBytes),sceneIdentity:fullIdentity}));
 fullActor.group.updateMatrixWorld(true);
 const bindings=fullMeshes.map(mesh=>{
  let joint=mesh;while(joint&&!fullActor.bones.includes(joint))joint=joint.parent;
  assert(joint);const matrix=joint.matrixWorld.clone().invert().multiply(mesh.matrixWorld).elements;
  assert(matrix.every(Number.isFinite));return [fullActor.bones.indexOf(joint),...matrix];
 });
 const liveOut=new URL('../encounter-pose-live/',out);mkdirSync(liveOut,{recursive:true});
 const liveMetaV1={...fullMeta,sourceLivePose:{profile:'source-rigid-live-v1',previous:fullIdentity,modelSha256:hash(rows.join('\n')+'\n'),bindings}};
 const liveV1Identity=hash(JSON.stringify(liveMetaV1));
 const liveMeta={...liveMetaV1,sourceLivePose:{...liveMetaV1.sourceLivePose,terrainProfile:'authored-relative-per-foot-v1',previousLiveIdentity:liveV1Identity,legacySampledIdentity:previousFullIdentity}};
 const liveIdentity=hash(JSON.stringify(liveMeta));
 const bindingRows=bindings.map(r=>r.join(' ')).join('\n')+'\n'+rows.join('\n')+'\n';
 const liveV1Scene=fullScene.replace(fullIdentity,liveV1Identity).replace(previousFullIdentity,fullIdentity)+'SBPOSELIVE1 '+bindings.length+'\n'+bindingRows;
 const liveScene=fullScene.replace(fullIdentity,liveIdentity).replace(previousFullIdentity,fullIdentity)+'SBPOSELIVE2 '+previousFullIdentity+' '+liveV1Identity+' '+bindings.length+'\n'+bindingRows;
 writeFileSync(new URL('scene-live-v1.txt',liveOut),liveV1Scene);
 writeFileSync(new URL('scene.txt',liveOut),liveScene);
 writeFileSync(new URL('scene.json',liveOut),JSON.stringify({...liveMeta,identity:liveIdentity},null,2));
 writeFileSync(new URL('world.glb',liveOut),readFileSync(new URL('world.glb',fullOut)));
 writeFileSync(new URL('enemy.bin',liveOut),fullBytes);
 writeFileSync(new URL('enemy.json',liveOut),JSON.stringify({source,weapon,frames:poseFrames,sha256:hash(fullBytes),sceneIdentity:liveIdentity,liveParts:bindings.length}));
 // Separate opt-in training evaluation. The source item is registered by
 // Session's trusted fixture initializer and saved as actual ledger state.
 const def=createTrainingDefinitions().training_sword,sourceEquipment={definition:'training_sword',asset:def.asset,assetSha256:hash(read('assets/models/weapons/'+def.asset)),scope:'isolated-training-evaluation'};
 const equippedMeta={...liveMeta,sourceFixtureEquipment:sourceEquipment,acceptsUnarmedPredecessors:false};
 const equippedIdentity=hash(JSON.stringify(equippedMeta)),equippedOut=new URL('../encounter-pose-live-equipped/',out);
 mkdirSync(equippedOut,{recursive:true});
 assert(liveScene.includes('\nSBPOSEMODEL1 '));
 const equippedScene=liveScene.replace(liveIdentity,equippedIdentity).replace('\nSBPOSEMODEL1 ','\nSBPOSEGEAR1 training_sword\nSBPOSEMODEL1 ');
 writeFileSync(new URL('scene.txt',equippedOut),equippedScene);
 writeFileSync(new URL('scene.json',equippedOut),JSON.stringify({...equippedMeta,identity:equippedIdentity},null,2));
 writeFileSync(new URL('world.glb',equippedOut),readFileSync(new URL('world.glb',liveOut)));
 writeFileSync(new URL('enemy.bin',equippedOut),fullBytes);
 writeFileSync(new URL('enemy.json',equippedOut),JSON.stringify({source,weapon,frames:poseFrames,sha256:hash(fullBytes),sceneIdentity:equippedIdentity,liveParts:bindings.length}));
 const fullOracle=[];
 for(const [x,z] of [[0,0],[.3,.4],[-.3,.4],[0,.8],[.6,0],[-.6,0],[0,2]]){
  const entities=[{id:1,region:'fixture'},{id:2,region:'fixture'}];
  const caps=new Map([[1,{...createCombatHealth(),team:'a'}],[2,{...createCombatHealth(),team:'b',hurtboxes:()=>[{x,y:0,z,height:1.72,radius:.35}]}]]);
  const registry={get:id=>entities.find(e=>e.id===id),list:()=>entities,getCapability:(id,key)=>key==='combat'?caps.get(id):key==='stats'?caps.get(id)?.stats:undefined};
  const resolver=createCombatResolver({registry}),cast=resolver.begin({sourceId:1,damage:1});assert(cast);
  const worldRow=i=>fullEdges[i].map((v,j)=>v/1e6+(j%3===0?Math.round(fullRoot[i][0]/1000)/1000:j%3===2?Math.round(fullRoot[i][1]/1000)/1000:0));
  let first=0;
  for(let i=start;i<=end&&!first;i++){
   const window=motionContactWindow(sourceMotion,(i-1)/60,i/60,0);assert(window);
   const prev=worldRow(i-1),curr=worldRow(i);
   const lo=Math.max(0,window[0]*60-(i-1)),hi=Math.min(1,window[1]*60-(i-1));
   const lerp=(a,b,t)=>a+(b-a)*t,from=prev.map((v,j)=>lerp(v,curr[j],lo)),to=prev.map((v,j)=>lerp(v,curr[j],hi));
   const n=Math.max(1,Math.ceil(Math.max(Math.hypot(...to.slice(0,3).map((v,j)=>v-from[j])),Math.hypot(...to.slice(3).map((v,j)=>v-from[j+3])))/.085));
   for(let k=0;k<=n;k++){
    const p=from.map((v,j)=>lerp(v,to[j],k/n));
    if(resolver.segment(cast,vec(...p.slice(0,3)),vec(...p.slice(3)),.075)?.hit){first=i;break;}
   }
  }
  fullOracle.push([x,z,first]);
 }
 assert(fullOracle.some(r=>r[2]>0)&&fullOracle.some(r=>!r[2]));
 writeFileSync(new URL('pose-oracle.txt',fullOut),fullOracle.length+'\n'+fullOracle.map(r=>r.join(' ')).join('\n')+'\n');
 console.log('PASS source field full-body pose / original foot solver / requested root path',poseFrames,footCalls,fullRoot.at(-1));

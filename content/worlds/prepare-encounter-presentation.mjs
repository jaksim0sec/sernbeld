import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createSkeletonRig} from '../../src/entities/character/skeleton-rig.js';
import {createReferenceSampler} from '../../src/entities/character/claude-motion-reference.js';
import {applyGestureTargets} from '../../src/entities/character/gesture-retarget.js';
import {mountWeapon} from '../../src/entities/character/avatar-motion.js';
import {serneldWeaponAssets} from '../../src/core/serneld-content.js';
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

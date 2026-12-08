import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createSkeletonRig} from '../../src/entities/character/skeleton-rig.js';
import {createReferenceSampler} from '../../src/entities/character/claude-motion-reference.js';
import {applyGestureTargets} from '../../src/entities/character/gesture-retarget.js';
import {mountWeapon} from '../../src/entities/character/avatar-motion.js';
import {serneldWeaponAssets} from '../../src/core/serneld-content.js';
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

// Run the existing town authoring generator, not a translated building kit.
// Geometry-only export intentionally omits raster texture work; all RNG
// calls in paint routines still execute, preserving source generation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TOWN_V14_LAYOUT} from '../../src/world/town-v14.js';
import {surfacePolicy} from '../../src/core/world-placement.js';
import {AUTHORED_BUILDINGS,loadAuthoredArchitecture,loadArchitecturePigments,pigmentWithStructure,prepareArchitectureScene} from '../../src/world/architecture-assets.js';
import {createArchitectureKit} from '../../src/world/architecture-kit.js';
const root=new URL('../../',import.meta.url);
const source=readFileSync(new URL('src/world/town-v14.js',root),'utf8');
const T=new Function(readFileSync(new URL('src/vendor/three-gltf.part.js',root),'utf8')+';return three_module_exports;')();
// The approved V10 is embedded independently. No fallback duplicate smithy.
const selected=new Set(TOWN_V14_LAYOUT.buildings.filter(b=>b.id!=='smithy_01').map(b=>b.id));
const gradient={addColorStop(){}};
const ctx=new Proxy({createLinearGradient:()=>gradient,createRadialGradient:()=>gradient},{get(o,k){return k in o?o[k]:(()=>{});}});
const document={createElement(tag){assert.equal(tag,'canvas');return {width:1,height:1,getContext:()=>ctx};}};
let code=source.replace(/^import .*\n/gm,'').replace(/\bexport (?=(?:async )?function |const )/g,'');
const from='for(const b of L.buildings){const key=Math.floor(b.x/72)';
assert(code.includes(from));code=code.replace(from,'for(const b of L.buildings.filter(b=>selected.has(b.id))){const key=Math.floor(b.x/72)');
// Retain original streets, plaza/fountain and fields. The outer road tails
// can extend beyond the bounded town; crop those render-only triangles.
// Keep the authored color for untextured paving, not a white canvas proxy.
code=code.replace('const paveM=new THREE.MeshStandardMaterial({map:TX.pave','const paveM=new THREE.MeshStandardMaterial({color:"#c1b49b",map:TX.pave');
code=code.replace('rng=mulberry32(99);','sourceChunk="public";rng=mulberry32(99);');
// Original town batches are already partitioned by 72m source layout cells.
const flush='function flush(){for(const [key,list] of Object.entries(BATCH))';
assert(code.includes(flush));code=code.replace(flush,'let sourceChunk="shared";function flush(){for(const [key,list] of Object.entries(BATCH))');
const loop='let done=0;for(const bs of chunks.values()){';assert(code.includes(loop));code=code.replace(loop,'let done=0;for(const [chunkKey,bs] of chunks){sourceChunk=chunkKey;');
const add='root.add(ms)}BATCH={}}';assert(code.includes(add));code=code.replace(add,'ms.userData.sourceChunk=sourceChunk;root.add(ms)}BATCH={}}');
const generator=new Function('surfacePolicy','AUTHORED_BUILDINGS','loadAuthoredArchitecture','loadArchitecturePigments','pigmentWithStructure','prepareArchitectureScene','createArchitectureKit','document','selected',code+'\nreturn createTownV14Visuals;')(surfacePolicy,AUTHORED_BUILDINGS,loadAuthoredArchitecture,loadArchitecturePigments,pigmentWithStructure,prepareArchitectureScene,createArchitectureKit,document,selected);
export async function townGeometry(ground,origin,limit){
 const visual=await generator(T,ground);visual.root.updateMatrixWorld(true);
 const meshes=[];let publicIndex=0;
 const inside=(x,z)=>x>=origin[0]&&x<=limit[0]&&z>=origin[1]&&z<=limit[1];
 visual.root.traverse(o=>{
  if(!o.isMesh)return;
  const g=o.geometry.clone();g.applyMatrix4(o.matrixWorld);
  const p=g.attributes.position,n=g.attributes.normal,c=g.attributes.color;
  const color=o.material.color??new T.Color(1,1,1);let positions=new Float32Array(p.array),normals=new Float32Array(n.array),colors=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){colors[i*3]=Math.max(0,Math.min(1,color.r*(c?c.getX(i):1)));colors[i*3+1]=Math.max(0,Math.min(1,color.g*(c?c.getY(i):1)));colors[i*3+2]=Math.max(0,Math.min(1,color.b*(c?c.getZ(i):1)));}
  let indices=g.index?new Uint32Array(g.index.array):Uint32Array.from({length:p.count},(_,i)=>i);
  const group=o.userData.sourceChunk??'public',isPublic=group==='public';
  if(isPublic){
   const keep=[];
   for(let i=0;i<indices.length;i+=3){const a=indices[i],b=indices[i+1],c=indices[i+2];if([a,b,c].every(k=>inside(positions[k*3],positions[k*3+2])))keep.push(a,b,c);}
   const used=new Map(),ps=[],ns=[],cs=[];indices=Uint32Array.from(keep,i=>{if(!used.has(i)){used.set(i,used.size);for(let k=0;k<3;k++){ps.push(positions[i*3+k]);ns.push(normals[i*3+k]);cs.push(colors[i*3+k]);}}return used.get(i);});
   positions=Float32Array.from(ps);normals=Float32Array.from(ns);colors=Float32Array.from(cs);
  }else for(let i=0;i<positions.length;i+=3)assert(inside(positions[i],positions[i+2]),'Building outside town region '+group);
  if(indices.length)meshes.push({positions,normals,colors,indices,chunk:isPublic?'public-'+publicIndex++:group});g.dispose();
 });
 const colliders=visual.collisions.map(s=>{
  const shape=s.shape;let g;
  if(shape.type==='box')g=new T.BoxGeometry(...shape.size);
  else if(shape.type==='cylinder')g=new T.CylinderGeometry(shape.radius,shape.radius,shape.height,32);
  else if(shape.type==='profile'){
   const p=[],ix=[],w=shape.width/2;
   for(const [x,y] of shape.sections)p.push(x,y,-w,x,y,w,x,-.25,-w,x,-.25,w);
   for(let i=0;i<shape.sections.length-1;i++){const a=i*4,b=a+4;ix.push(a,a+1,b,b,a+1,b+1,a,b,a+2,b,b+2,a+2,a+1,a+3,b+1,b+1,a+3,b+3,a+2,b+2,a+3,b+2,b+3,a+3);}
   const n=(shape.sections.length-1)*4;ix.push(0,2,1,1,2,3,n,n+1,n+2,n+1,n+3,n+2);
   g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);
  }else throw Error('Unsupported town collider '+shape.type);
  const o=new T.Mesh(g);o.position.set(...s.transform.position);o.rotation.set(...s.transform.rotation);o.scale.set(...s.transform.scale);o.updateMatrixWorld(true);g.applyMatrix4(o.matrixWorld);
  const p=g.attributes.position,ix=g.index,triangles=[];
  for(let i=0;i<p.count;i++)assert(inside(p.getX(i),p.getZ(i)),'Authored collision outside region '+s.id);
  for(let i=0;i<(ix?.count??p.count);i+=3){const a=[];for(let k=0;k<3;k++){const j=ix?ix.getX(i+k):i+k;a.push([p.getX(j),p.getY(j),p.getZ(j)]);}triangles.push(a);}
  g.dispose();return {id:s.id,policy:s.policy,triangles,contact:s.contactAnchor??null};
 });
 visual.dispose();assert(meshes.length&&colliders.length);
 console.log('Source town geometry',selected.size,'plots',meshes.length,'batches',colliders.length,'colliders');
 return {meshes,colliders,plots:[...selected]};
}

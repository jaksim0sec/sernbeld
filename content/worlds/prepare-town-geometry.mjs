// Run the existing town authoring generator, not a translated building kit.
// Geometry-only export intentionally omits raster texture work; all RNG
// calls in paint routines still execute, preserving source generation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {surfacePolicy} from '../../src/core/world-placement.js';
import {AUTHORED_BUILDINGS,loadAuthoredArchitecture,loadArchitecturePigments,pigmentWithStructure,prepareArchitectureScene} from '../../src/world/architecture-assets.js';
import {createArchitectureKit} from '../../src/world/architecture-kit.js';
const root=new URL('../../',import.meta.url);
const source=readFileSync(new URL('src/world/town-v14.js',root),'utf8');
const T=new Function(readFileSync(new URL('src/vendor/three-gltf.part.js',root),'utf8')+';return three_module_exports;')();
const selected=new Set(['guild_01','inn_01','store_01','house_m_01','house_m_02','house_m_03','house_s_10','herbalist_01','tailor_01','arcane_01','workshop_01','restaurant_01','guard_01','house_s_02','house_s_17','house_m_18','house_m_14']);
const gradient={addColorStop(){}};
const ctx=new Proxy({createLinearGradient:()=>gradient,createRadialGradient:()=>gradient},{get(o,k){return k in o?o[k]:(()=>{});}});
const document={createElement(tag){assert.equal(tag,'canvas');return {width:1,height:1,getContext:()=>ctx};}};
let code=source.replace(/^import .*\n/gm,'').replace(/\bexport (?=(?:async )?function |const )/g,'');
const from='for(const b of L.buildings){const key=Math.floor(b.x/72)';
assert(code.includes(from));code=code.replace(from,'for(const b of L.buildings.filter(b=>selected.has(b.id))){const key=Math.floor(b.x/72)');
// Roads/field surfaces are already in the production terrain tile; don't
// append meshes outside this bounded corridor. Preserve the original plaza.
const roads=code.indexOf('rng=mulberry32(99);',code.indexOf('const chunks=new Map()'));
const fields=code.indexOf('flush();\nconst stats=',roads);
assert(roads>=0&&fields>roads);code=code.slice(0,roads)+code.slice(fields);
// Original town batches are already partitioned by 72m source layout cells.
const flush='function flush(){for(const [key,list] of Object.entries(BATCH))';
assert(code.includes(flush));code=code.replace(flush,'let sourceChunk="shared";function flush(){for(const [key,list] of Object.entries(BATCH))');
const loop='let done=0;for(const bs of chunks.values()){';assert(code.includes(loop));code=code.replace(loop,'let done=0;for(const [chunkKey,bs] of chunks){sourceChunk=chunkKey;');
const add='root.add(ms)}BATCH={}}';assert(code.includes(add));code=code.replace(add,'ms.userData.sourceChunk=sourceChunk;root.add(ms)}BATCH={}}');
const generator=new Function('surfacePolicy','AUTHORED_BUILDINGS','loadAuthoredArchitecture','loadArchitecturePigments','pigmentWithStructure','prepareArchitectureScene','createArchitectureKit','document','selected',code+'\nreturn createTownV14Visuals;')(surfacePolicy,AUTHORED_BUILDINGS,loadAuthoredArchitecture,loadArchitecturePigments,pigmentWithStructure,prepareArchitectureScene,createArchitectureKit,document,selected);
export async function townGeometry(ground){
 const visual=await generator(T,ground);visual.root.updateMatrixWorld(true);
 const meshes=[];
 visual.root.traverse(o=>{
  if(!o.isMesh)return;
  const g=o.geometry.clone();g.applyMatrix4(o.matrixWorld);
  const p=g.attributes.position,n=g.attributes.normal,c=g.attributes.color;
  const color=o.material.color??new T.Color(1,1,1),positions=new Float32Array(p.array),normals=new Float32Array(n.array),colors=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){colors[i*3]=Math.max(0,Math.min(1,color.r*(c?c.getX(i):1)));colors[i*3+1]=Math.max(0,Math.min(1,color.g*(c?c.getY(i):1)));colors[i*3+2]=Math.max(0,Math.min(1,color.b*(c?c.getZ(i):1)));}
  const indices=g.index?new Uint32Array(g.index.array):Uint32Array.from({length:p.count},(_,i)=>i);
  meshes.push({positions,normals,colors,indices,chunk:o.userData.sourceChunk??'shared'});g.dispose();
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
  for(let i=0;i<(ix?.count??p.count);i+=3){const a=[];for(let k=0;k<3;k++){const j=ix?ix.getX(i+k):i+k;a.push([p.getX(j),p.getY(j),p.getZ(j)]);}triangles.push(a);}
  g.dispose();return {id:s.id,policy:s.policy,triangles,contact:s.contactAnchor??null};
 });
 visual.dispose();assert(meshes.length&&colliders.length);
 console.log('Source town geometry',selected.size,'plots',meshes.length,'batches',colliders.length,'colliders');
 return {meshes,colliders,plots:[...selected]};
}

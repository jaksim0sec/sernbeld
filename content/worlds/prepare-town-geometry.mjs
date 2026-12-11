// Run the existing town authoring generator, not a translated building kit.
// Geometry-only export intentionally omits raster texture work; all RNG
// calls in paint routines still execute, preserving source generation.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {writeTownChunks} from './prepare-town-chunks.mjs';
import {TOWN_V14_LAYOUT} from '../../src/world/town-v14.js';
import {surfacePolicy} from '../../src/core/world-placement.js';
import {AUTHORED_BUILDINGS,loadAuthoredArchitecture,loadArchitecturePigments,pigmentWithStructure,prepareArchitectureScene} from '../../src/world/architecture-assets.js';
import {createArchitectureKit,ARCHITECTURE_KIT_SPECS} from '../../src/world/architecture-kit.js';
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
const add='root.add(ms)}BATCH={}}';assert(code.includes(add));code=code.replace(add,'ms.userData.sourceChunk=sourceChunk;ms.userData.sourceMaterial=key;root.add(ms)}BATCH={}}');
 // Capture the exact tint normalization used with the approved pigment maps
 // without changing the legacy geometry-only export or consuming extra RNG.
 const nominals=Object.fromEntries([...source.matchAll(/attach\('([^']+)','[^']+',(?:true|false),'(#[0-9a-fA-F]{6})'/g)].map(m=>[m[1],m[2]]));
 assert(Object.keys(nominals).length>=6);
 const inject=(a,b)=>{assert(code.includes(a),a);code=code.replace(a,b);};
 inject('let uv=keep?null:new Float32Array(cnt*2);',`const painted=_c.clone(),nominal=${JSON.stringify(nominals)}[key];if(nominal&&tint!==undefined&&typeof tint!=='number'){const c=new THREE.Color(nominal);painted.setRGB(Math.min(3,painted.r/Math.max(.06,c.r)),Math.min(3,painted.g/Math.max(.06,c.g)),Math.min(3,painted.b/Math.max(.06,c.b)));}const pc=new Float32Array(cnt*3);let uv=keep?null:new Float32Array(cnt*2);`);
 inject('cl[i*3+2]=_c.b*ao*1.01}', 'cl[i*3+2]=_c.b*ao*1.01;pc[i*3]=painted.r*ao;pc[i*3+1]=painted.g*ao;pc[i*3+2]=painted.b*ao*1.01}');
 inject("g.setAttribute('color',new THREE.BufferAttribute(cl,3));(BATCH[key]", "g.setAttribute('color',new THREE.BufferAttribute(cl,3));g.setAttribute('paintColor',new THREE.BufferAttribute(pc,3));(BATCH[key]");
 inject('color=new Float32Array(nv*3),idx=', 'color=new Float32Array(nv*3),paintColor=new Float32Array(nv*3),idx=');
 inject('color.set(g.attributes.color.array,v*3);','color.set(g.attributes.color.array,v*3);paintColor.set((g.attributes.paintColor??g.attributes.color).array,v*3);');
 inject("['color',color,3]])g.setAttribute", "['color',color,3],['paintColor',paintColor,3]])g.setAttribute");
 inject("const STREETS=[];","paveM.userData.sourceMaterial='pave';dirtM.userData.sourceMaterial='dirt';const STREETS=[];");
 inject("const ms=new THREE.Mesh(g,s.kind==='dirt'?dirtM:paveM);ms.receiveShadow=true;root.add(ms)","const ms=new THREE.Mesh(g,s.kind==='dirt'?dirtM:paveM);ms.userData.sourceStreet=k;ms.receiveShadow=true;root.add(ms)");
 inject('return {root,collisions,stats,update(', 'return {root,collisions,stats,sourceLightSources:lightSources,update(');
const generatorFor=createKit=>new Function('surfacePolicy','AUTHORED_BUILDINGS','loadAuthoredArchitecture','loadArchitecturePigments','pigmentWithStructure','prepareArchitectureScene','createArchitectureKit','document','selected',code+'\nreturn createTownV14Visuals;')(surfacePolicy,AUTHORED_BUILDINGS,loadAuthoredArchitecture,loadArchitecturePigments,pigmentWithStructure,prepareArchitectureScene,createKit,document,selected);
const generator=generatorFor(createArchitectureKit);
// Independently execute the original authored smithy builder, with an empty
// GLTF scene because the real V10 GLB is already embedded. Capture only the
// original terrain-dependent stone geometry; do not change existing exports.
export async function smithyGrounding(ground,building,townIdentity,expected){
 const end=code.indexOf('const chunks=new Map();for(const b of L.buildings.filter(');
 assert(end>0,'Original source building loop');
 const isolated=code.slice(0,end)+`
  const b=L.buildings.find(b=>b.id==='smithy_01');activeId=b.id;
  rng=mulberry32(([...b.id].reduce((a,c)=>a*31+c.charCodeAt(0),7))>>>0);
  sourceChunk='smithy-grounding';
  buildAuthored(b,b.rot*PI/180,{scene:new THREE.Group()},AUTHORED_BUILDINGS[b.id]);flush();
  return {root,collisions};
 }\nreturn createTownV14Visuals;`;
 const create=new Function('surfacePolicy','AUTHORED_BUILDINGS','loadAuthoredArchitecture','loadArchitecturePigments','pigmentWithStructure','prepareArchitectureScene','createArchitectureKit','document','selected',isolated)(surfacePolicy,AUTHORED_BUILDINGS,loadAuthoredArchitecture,loadArchitecturePigments,pigmentWithStructure,prepareArchitectureScene,createArchitectureKit,document,selected);
 const v=await create(T,ground);v.root.updateMatrixWorld(true);
 const rows=v.collisions.filter(c=>c.id==='v14-smithy_01-foundation-underfill'||c.id.startsWith('v14-smithy_01-asset-approach-'));
 assert.equal(rows.length,expected.length);
 for(let i=0;i<rows.length;i++){
  const r=rows[i],e=expected[i];assert.equal(r.id,e.id);assert(r.shape.size.every((x,j)=>Math.abs(x-e.size[j])<1e-8),'Smithy grounding dimensions '+r.id);
  assert(r.transform.position.every((x,j)=>Math.abs(x-e.position[j])<1e-8),'Smithy grounding world transform '+r.id);
  assert(Math.abs(Math.sin(r.transform.rotation[1]-building.yaw))<1e-8&&Math.cos(r.transform.rotation[1]-building.yaw)>.99999999,'Smithy grounding yaw');
 }
 const meshes=[];
 v.root.traverse(o=>{
  if(!o.isMesh)return;assert.equal(o.userData.sourceMaterial,'stone');
  const g=o.geometry.clone();g.applyMatrix4(o.matrixWorld);
  const p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv,c=g.attributes.paintColor;
  assert(p&&n&&u&&c&&g.index&&p.count===n.count&&p.count===u.count&&p.count===c.count);
  meshes.push({material:'stone',positions:Array.from(p.array),normals:Array.from(n.array),uv:Array.from(u.array),colors:Array.from(c.array),indices:Array.from(g.index.array),castShadow:o.castShadow,receiveShadow:o.receiveShadow});g.dispose();o.geometry.dispose();
 });
 assert.equal(meshes.reduce((n,m)=>n+m.indices.length/3,0),expected.length*12);
 const result={version:1,townIdentity,building,sourceSha256:createHash('sha256').update(source).digest('hex'),boxes:expected.length,meshes};
 console.log('PASS original smithy foundation/approach visual export against existing authority boxes',JSON.stringify({boxes:expected.length,triangles:expected.length*12,townIdentity}));
 return result;
}
async function generateTown(ground,origin,limit,create=generator){
 const visual=await create(T,ground);visual.root.updateMatrixWorld(true);
 const meshes=[],roadTails=[],roadCoverage=[];let publicIndex=0;
 const inside=(x,z)=>x>=origin[0]&&x<=limit[0]&&z>=origin[1]&&z<=limit[1];
 visual.root.traverse(o=>{
  if(!o.isMesh)return;
  const g=o.geometry.clone();g.applyMatrix4(o.matrixWorld);
  const p=g.attributes.position,n=g.attributes.normal,c=g.attributes.color;
  const color=o.material.color??new T.Color(1,1,1);let positions=new Float32Array(p.array),normals=new Float32Array(n.array),colors=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++){colors[i*3]=Math.max(0,Math.min(1,color.r*(c?c.getX(i):1)));colors[i*3+1]=Math.max(0,Math.min(1,color.g*(c?c.getY(i):1)));colors[i*3+2]=Math.max(0,Math.min(1,color.b*(c?c.getZ(i):1)));}
  const sourceMaterial=o.userData.sourceMaterial??o.material.userData.sourceMaterial??'field';
  let uv=g.attributes.uv?new Float32Array(g.attributes.uv.array):new Float32Array(p.count*2);
  let painted=new Float32Array(p.count*3);const pc=g.attributes.paintColor??c;
  for(let i=0;i<p.count;i++){painted[i*3]=pc?pc.getX(i):1;painted[i*3+1]=pc?pc.getY(i):1;painted[i*3+2]=pc?pc.getZ(i):1;}
  let indices=g.index?new Uint32Array(g.index.array):Uint32Array.from({length:p.count},(_,i)=>i);
  const group=o.userData.sourceChunk??'public',isPublic=group==='public';
  if(isPublic){
   // Partition the original street triangle stream, without altering the
   // existing bounded-town crop or re-sampling the source road spline.
   if(o.userData.sourceStreet){
    const source=o.userData.sourceStreet,groups=new Map();let bounded=0,tail=0,outside=0;
    for(let i=0;i<indices.length;i+=3){const tri=[indices[i],indices[i+1],indices[i+2]];
     if(tri.every(k=>inside(positions[k*3],positions[k*3+2]))){bounded++;continue;}
     if(!tri.every(k=>Math.abs(positions[k*3])<=1280&&Math.abs(positions[k*3+2])<=1280)){outside++;continue;}
     const x=tri.reduce((n,k)=>n+positions[k*3],0)/3,z=tri.reduce((n,k)=>n+positions[k*3+2],0)/3,key=Math.floor(x/72)+','+Math.floor(z/72);
     const list=groups.get(key)??[];list.push(...tri);groups.set(key,list);tail++;
    }
    for(const [key,list] of groups){const map=new Map(),ps=[],ns=[],cs=[],us=[],pcs=[];
     const ix=Uint32Array.from(list,i=>{if(!map.has(i)){map.set(i,map.size);for(let k=0;k<3;k++){ps.push(positions[i*3+k]);ns.push(normals[i*3+k]);cs.push(colors[i*3+k]);pcs.push(painted[i*3+k]);}us.push(uv[i*2],uv[i*2+1]);}return map.get(i);});
     // Every retained attribute is copied from the exact original vertex.
     for(let i=0;i<ix.length;i++)for(let k=0;k<3;k++)assert.equal(ps[ix[i]*3+k],positions[list[i]*3+k]);
     roadTails.push({positions:Float32Array.from(ps),normals:Float32Array.from(ns),colors:Float32Array.from(cs),indices:ix,uv:Float32Array.from(us),painted:Float32Array.from(pcs),sourceMaterial,castShadow:o.castShadow,receiveShadow:o.receiveShadow,chunk:'roadtail-'+key});
    }
    assert.equal(bounded+tail+outside,indices.length/3);roadCoverage.push({source,bounded,tail,outside,total:indices.length/3});
   }
   const keep=[];
   for(let i=0;i<indices.length;i+=3){const a=indices[i],b=indices[i+1],c=indices[i+2];if([a,b,c].every(k=>inside(positions[k*3],positions[k*3+2])))keep.push(a,b,c);}
   const used=new Map(),ps=[],ns=[],cs=[],us=[],pcs=[];indices=Uint32Array.from(keep,i=>{if(!used.has(i)){used.set(i,used.size);for(let k=0;k<3;k++){ps.push(positions[i*3+k]);ns.push(normals[i*3+k]);cs.push(colors[i*3+k]);pcs.push(painted[i*3+k]);}us.push(uv[i*2],uv[i*2+1]);}return used.get(i);});
   positions=Float32Array.from(ps);normals=Float32Array.from(ns);colors=Float32Array.from(cs);uv=Float32Array.from(us);painted=Float32Array.from(pcs);
  }else for(let i=0;i<positions.length;i+=3)assert(inside(positions[i],positions[i+2]),'Building outside town region '+group);
  if(indices.length)meshes.push({positions,normals,colors,indices,uv,painted,sourceMaterial,castShadow:o.castShadow,receiveShadow:o.receiveShadow,chunk:isPublic?'public-'+publicIndex++:group});g.dispose();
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
  g.dispose();return {id:s.id,policy:s.policy,triangles,contact:s.contactAnchor??null,...(shape.type==='box'?{box:{size:shape.size,position:s.transform.position,rotation:s.transform.rotation,scale:s.transform.scale}}:{})};
 });
 const lights=visual.sourceLightSources.map(l=>({position:l.position.toArray(),color:l.color.toArray(),intensity:l.intensity,range:l.range,nightOnly:l.nightOnly}));
 visual.dispose();assert(meshes.length&&colliders.length);
 console.log('Source town geometry',selected.size,'plots',meshes.length,'batches',colliders.length,'colliders');
 return {meshes,colliders,plots:[...selected],lights,roadTails,roadCoverage,kitUsage:{...visual.stats.architectureKit}};
}

const hash=x=>createHash('sha256').update(x).digest('hex');
// Geometry-only source decoder, matching the existing architecture-kit oracle.
// A texture placeholder identifies a real glTF texture slot for batching; it
// is never published as a material or counted as decoded texture evidence.
function sourceKit(raw){
 const n=raw.readUInt32LE(12),j=JSON.parse(raw.subarray(20,20+n).toString('utf8')),bin=28+n;
 assert.equal(raw.readUInt32LE(0),0x46546c67);assert.equal(raw.readUInt32LE(bin-4),0x004e4942);
 assert.equal(j.buffers.length,1);
 const names=new Set(Object.values(ARCHITECTURE_KIT_SPECS).flatMap(s=>s.parts.map(p=>p.name)));
 const source=new T.Group();
 const attr=i=>{
  const a=j.accessors[i],v=j.bufferViews[a.bufferView],w={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
  assert(!a.sparse&&(!v.byteStride||v.byteStride===w*4));assert([5126,5125].includes(a.componentType));
  const start=raw.byteOffset+bin+(v.byteOffset||0)+(a.byteOffset||0),A=a.componentType===5126?Float32Array:Uint32Array;
  return new T.BufferAttribute(new A(raw.buffer,start,a.count*w),w,a.normalized??false);
 };
 const tex=new Map(),texture=i=>{if(i===undefined)return null;if(!tex.has(i))tex.set(i,new T.Texture());return tex.get(i)};
 const mats=j.materials.map((m,i)=>{
  const p=m.pbrMetallicRoughness||{},c=p.baseColorFactor||[1,1,1,1];
  const common={color:new T.Color(c[0],c[1],c[2]),map:texture(p.baseColorTexture?.index),transparent:m.alphaMode==='BLEND',alphaTest:m.alphaMode==='MASK'?(m.alphaCutoff??.5):0,opacity:c[3],side:m.doubleSided?T.DoubleSide:T.FrontSide};
  const mat=m.extensions?.KHR_materials_unlit?new T.MeshBasicMaterial(common):new T.MeshStandardMaterial({...common,aoMap:texture(m.occlusionTexture?.index),aoMapIntensity:m.occlusionTexture?.strength??1,roughnessMap:texture(p.metallicRoughnessTexture?.index),metalnessMap:texture(p.metallicRoughnessTexture?.index),roughness:p.roughnessFactor??1,metalness:p.metallicFactor??1,emissive:new T.Color(...(m.emissiveFactor??[0,0,0])),emissiveMap:texture(m.emissiveTexture?.index),emissiveIntensity:m.extensions?.KHR_materials_emissive_strength?.emissiveStrength??1});
  mat.userData.gltfMaterialIndex=i;return mat;
 });
 // Match the source node hierarchy and transforms, not just local positions.
 const nodes=j.nodes.map(node=>{
  if(!names.has(node.name))return new T.Group();
  assert.equal(j.meshes[node.mesh].primitives.length,1,node.name);
  const p=j.meshes[node.mesh].primitives[0],g=new T.BufferGeometry();
  assert.equal(p.mode??4,4);assert(!j.materials[p.material].normalTexture,node.name);
  for(const [src,dst] of Object.entries({POSITION:'position',NORMAL:'normal',TEXCOORD_0:'uv',COLOR_0:'color'}))if(p.attributes[src]!==undefined)g.setAttribute(dst,attr(p.attributes[src]));
  g.setIndex(attr(p.indices));const mesh=new T.Mesh(g,mats[p.material]);mesh.name=node.name;return mesh;
 });
 for(const [i,n] of j.nodes.entries()){
  const o=nodes[i];if(n.matrix){o.matrix.fromArray(n.matrix);o.matrixAutoUpdate=false;}else{if(n.translation)o.position.fromArray(n.translation);if(n.rotation)o.quaternion.fromArray(n.rotation);if(n.scale)o.scale.fromArray(n.scale);}
  for(const k of n.children??[])o.add(nodes[k]);
 }
 for(const k of j.scenes[j.scene??0].nodes)source.add(nodes[k]);
 const kit=createArchitectureKit(T,{scene:source});
 const expected={barrel:632,crate:288,workbench:660,windowFrame:352,lantern:220};
 assert.equal(kit.assets.size,5);
 for(const [id,count] of Object.entries(expected)){
  const asset=kit.assets.get(id);assert(asset,id);assert.equal(asset.triangles,count,id);
  assert.equal(asset.parts.reduce((n,p)=>n+p.geometry.attributes.position.count/3,0),count);
  for(const {geometry:g} of asset.parts)for(const attr of ['position','normal','uv','color'])assert(g.attributes[attr].array.every(Number.isFinite),id+' '+attr);
 }
 const recipes=Object.fromEntries([...kit.materials].map(([key,m])=>{
  assert(Number.isInteger(m.userData.gltfMaterialIndex));return [key,{gltfMaterialIndex:m.userData.gltfMaterialIndex,transparent:m.transparent,depthWrite:m.depthWrite,vertexColors:m.vertexColors}];
 }));
 return {kit,recipes,expected,dispose(){source.traverse(o=>o.geometry?.dispose());for(const m of mats)m.dispose();for(const t of tex.values())t.dispose();}};
}
// Re-index only the repeated source-kit vertices, preserving every Float32
// attribute bit and the original triangle sequence (including UV seams).
function compactKitBatch(m){
 const attrs=[['positions',3],['normals',3],['colors',3],['uv',2],['painted',3]],n=m.positions.length/3;
 const src=attrs.map(([k,w])=>{assert.equal(m[k].length,n*w);return new Uint32Array(m[k].buffer,m[k].byteOffset,m[k].length);});
 const dest=attrs.map(([,w])=>new Uint32Array(n*w)),seen=new Map(),remap=new Uint32Array(n);let count=0;
 for(let i=0;i<n;i++){
  let key='';
  for(let a=0;a<attrs.length;a++){const w=attrs[a][1];for(let j=0;j<w;j++)key+=src[a][i*w+j].toString(16)+',';}
  let index=seen.get(key);
  if(index===undefined){
   index=count++;seen.set(key,index);
   for(let a=0;a<attrs.length;a++){const w=attrs[a][1];dest[a].set(src[a].subarray(i*w,(i+1)*w),index*w);}
  }
  remap[i]=index;
 }
 const indices=Uint32Array.from(m.indices,i=>{assert(i<n);return remap[i];});
 // Independently compare every indexed corner and all retained attributes.
 for(let i=0;i<indices.length;i++)for(let a=0;a<attrs.length;a++){
  const w=attrs[a][1],old=m.indices[i]*w,next=indices[i]*w;
  for(let j=0;j<w;j++)assert.equal(dest[a][next+j],src[a][old+j],'kit corner attribute changed');
 }
 const out={...m,indices};for(let a=0;a<attrs.length;a++){const [k,w]=attrs[a];out[k]=new Float32Array(dest[a].slice(0,count*w).buffer);}
 return out;
}
export async function townGeometry(ground,origin,limit){
 const baseline=await generateTown(ground,origin,limit);
 if(!process.argv.includes('--kit-candidate'))return baseline;
 const out=new URL('native/shared-runtime/build/authority-content/town-kit/',root);
 const raw=readFileSync(new URL('native/shared-runtime/build/authority-content/blacksmith.glb',root));
 const sourceManifest=JSON.parse(readFileSync(new URL('assets/models/buildings/blacksmith-v10/manifest.json',root),'utf8'));
 assert.equal(raw.length,sourceManifest.byteLength);assert.equal(hash(raw),sourceManifest.sha256);
 const {kit,recipes,expected,dispose}=sourceKit(raw);
 try{
  const candidate=await generateTown(ground,origin,limit,generatorFor(()=>kit));
  const colliderDigest=x=>hash(JSON.stringify(x.colliders)),baselineCollision=colliderDigest(baseline),candidateCollision=colliderDigest(candidate);
  assert.equal(candidateCollision,baselineCollision,'V10 kit changes registered collision/contact geometry');
  assert.deepEqual(candidate.plots,baseline.plots);assert.deepEqual(candidate.roadCoverage,baseline.roadCoverage);
  const digestMesh=m=>[m.chunk,m.sourceMaterial,...['positions','normals','colors','indices','uv','painted'].map(k=>hash(Buffer.from(m[k].buffer,m[k].byteOffset,m[k].byteLength)))];
  assert.deepEqual(candidate.roadTails.map(digestMesh),baseline.roadTails.map(digestMesh),'V10 kit changes road geometry');
  const triangles={};
  for(const m of candidate.meshes)if(Object.hasOwn(recipes,m.sourceMaterial))triangles[m.sourceMaterial]=(triangles[m.sourceMaterial]??0)+m.indices.length/3;
  for(const [id,count] of Object.entries(expected))assert(candidate.kitUsage[id]>0,'Missing placed original kit '+id);
  assert.equal(Object.values(triangles).reduce((n,v)=>n+v,0),Object.entries(expected).reduce((n,[id,count])=>n+count*candidate.kitUsage[id],0),'Placed kit triangle counts mismatch');
  const kitBatches=candidate.meshes.filter(m=>Object.hasOwn(recipes,m.sourceMaterial));
  const bytes=m=>m.positions.byteLength+m.normals.byteLength+m.colors.byteLength+m.indices.byteLength+m.uv.byteLength+m.painted.byteLength;
  const before=kitBatches.reduce((n,m)=>n+bytes(m),0),beforeVertices=kitBatches.reduce((n,m)=>n+m.positions.length/3,0);
  const compacted=candidate.meshes.map(m=>Object.hasOwn(recipes,m.sourceMaterial)?compactKitBatch(m):m);
  const optimized=compacted.filter(m=>Object.hasOwn(recipes,m.sourceMaterial)),after=optimized.reduce((n,m)=>n+bytes(m),0),afterVertices=optimized.reduce((n,m)=>n+m.positions.length/3,0);
  assert(after<before&&afterVertices<beforeVertices,'No exact source kit compaction');
  const compaction={before,after,beforeVertices,afterVertices};
  console.log('PASS bit-exact V10 kit corner compaction',JSON.stringify(compaction));
  const chunks=writeTownChunks(compacted,out);
  const manifest={version:1,sourceSha256:sourceManifest.sha256,visualOnly:true,collisionSha256:baselineCollision,usage:candidate.kitUsage,templateTriangles:expected,placedTriangles:triangles,compaction,materials:recipes,chunks,lights:candidate.lights};
  writeFileSync(new URL('manifest.json',out),JSON.stringify(manifest));
  writeFileSync(new URL('lights.json',out),JSON.stringify(candidate.lights));
  console.log('PASS original V10 kit candidate placement and unchanged collision/contact digest',JSON.stringify({usage:candidate.kitUsage,triangles,chunks:chunks.length,collisionSha256:baselineCollision}));
 }finally{dispose();}
 // Deliberately return the approved baseline. The candidate is not an active
 // runtime input until real material binding and WebGL gates are verified.
 return baseline;
}

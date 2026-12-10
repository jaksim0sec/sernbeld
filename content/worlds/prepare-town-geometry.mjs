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
const generator=new Function('surfacePolicy','AUTHORED_BUILDINGS','loadAuthoredArchitecture','loadArchitecturePigments','pigmentWithStructure','prepareArchitectureScene','createArchitectureKit','document','selected',code+'\nreturn createTownV14Visuals;')(surfacePolicy,AUTHORED_BUILDINGS,loadAuthoredArchitecture,loadArchitecturePigments,pigmentWithStructure,prepareArchitectureScene,createArchitectureKit,document,selected);
export async function townGeometry(ground,origin,limit){
 const visual=await generator(T,ground);visual.root.updateMatrixWorld(true);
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
  g.dispose();return {id:s.id,policy:s.policy,triangles,contact:s.contactAnchor??null};
 });
 const lights=visual.sourceLightSources.map(l=>({position:l.position.toArray(),color:l.color.toArray(),intensity:l.intensity,range:l.range,nightOnly:l.nightOnly}));
 visual.dispose();assert(meshes.length&&colliders.length);
 console.log('Source town geometry',selected.size,'plots',meshes.length,'batches',colliders.length,'colliders');
 return {meshes,colliders,plots:[...selected],lights,roadTails,roadCoverage};
}

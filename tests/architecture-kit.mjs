import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createArchitectureKit,ARCHITECTURE_KIT_SPECS} from '../src/world/architecture-kit.js';
// Real approved GLB geometry, actual vendored Three. Material texture objects
// are placeholders: image decode, GPU shading and draw ordering need browser coverage.
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
const dir='assets/models/buildings/blacksmith-v10/';
const manifest=JSON.parse(read(dir+'manifest.json'));
const raw=Buffer.concat(manifest.parts.map(p=>read(dir+p.file)));
assert.equal(raw.length,manifest.byteLength);
assert.equal(createHash('sha256').update(raw).digest('hex'),manifest.sha256);
assert.equal(raw.readUInt32LE(0),0x46546c67);
const n=raw.readUInt32LE(12),j=JSON.parse(raw.subarray(20,20+n).toString('utf8')),bin=28+n;
const T=new Function(read('src/vendor/three-gltf.part.js').toString('utf8')+'\nreturn three_module_exports;')();
const source=new T.Group(),names=new Set(Object.values(ARCHITECTURE_KIT_SPECS).flatMap(s=>s.parts.map(p=>p.name)));
const attr=i=>{
 const a=j.accessors[i],v=j.bufferViews[a.bufferView],w={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
 assert(!v.byteStride||v.byteStride===w*4);assert([5126,5125].includes(a.componentType));
 const start=raw.byteOffset+bin+(v.byteOffset||0)+(a.byteOffset||0);
 const A=a.componentType===5126?Float32Array:Uint32Array;
 return new T.BufferAttribute(new A(raw.buffer,start,a.count*w),w,a.normalized??false);
};
const tex=new Map(),texture=i=>{if(i===undefined)return null;if(!tex.has(i))tex.set(i,new T.Texture());return tex.get(i)};
const mats=j.materials.map(m=>{
 const p=m.pbrMetallicRoughness||{},c=p.baseColorFactor||[1,1,1,1];
 const common={color:new T.Color(c[0],c[1],c[2]),map:texture(p.baseColorTexture?.index),transparent:m.alphaMode==='BLEND',opacity:c[3],side:m.doubleSided?T.DoubleSide:T.FrontSide};
 return m.extensions?.KHR_materials_unlit?new T.MeshBasicMaterial(common):new T.MeshStandardMaterial({...common,aoMap:texture(m.occlusionTexture?.index),aoMapIntensity:m.occlusionTexture?.strength??1,roughnessMap:texture(p.metallicRoughnessTexture?.index),metalnessMap:texture(p.metallicRoughnessTexture?.index),roughness:p.roughnessFactor??1,metalness:p.metallicFactor??1,emissive:new T.Color(...(m.emissiveFactor??[0,0,0]))});
});
for(const node of j.nodes){
 if(!names.has(node.name))continue;
 const p=j.meshes[node.mesh].primitives[0],g=new T.BufferGeometry();
 for(const [src,dst] of Object.entries({POSITION:'position',NORMAL:'normal',TEXCOORD_0:'uv',COLOR_0:'color'}))if(p.attributes[src]!==undefined)g.setAttribute(dst,attr(p.attributes[src]));
 g.setIndex(attr(p.indices));const m=new T.Mesh(g,mats[p.material]);m.name=node.name;if(node.translation)m.position.fromArray(node.translation);source.add(m);
}
const kit=createArchitectureKit(T,{scene:source});
const expected={barrel:632,crate:288,workbench:660,windowFrame:352,lantern:220};
assert.equal(kit.assets.size,5);
for(const [id,count] of Object.entries(expected)){
 const a=kit.assets.get(id);assert(a,id);assert.equal(a.triangles,count,id);
 assert.equal(a.parts.reduce((n,p)=>n+p.geometry.attributes.position.count/3,0),count);
 const box=new T.Box3();
 for(const {key,geometry:g} of a.parts){
  assert(kit.materials.has(key));for(const attr of ['position','normal','uv','color'])assert(g.attributes[attr].array.every(Number.isFinite),id+' '+attr);
  g.computeBoundingBox();box.union(g.boundingBox);
 }
 const s=box.getSize(new T.Vector3()),c=box.getCenter(new T.Vector3());
 for(const x of s.toArray())assert(Math.abs(x-1)<1e-5,id+' normalized dimensions');
 assert(Math.abs(c.x)<1e-5&&Math.abs(c.z)<1e-5&&Math.abs(box.min.y)<1e-5,id+' bottom center');
}
for(const m of kit.materials.values())if(m.transparent)assert.equal(m.depthWrite,false);
kit.dispose();console.log('PASS V10 original GLB integrity, 5 exact mesh crops, 2,152 triangles, finite normalized attributes and transparent depth policy; texture decode/WebGL not tested');

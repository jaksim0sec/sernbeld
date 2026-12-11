// Restore the original source town's material recipes and canonical V10
// pigments on the registered geometry, without replacing its authority.
import {loadArchitecturePigments,pigmentWithStructure} from './src/world/architecture-assets.js';
function cut(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i);if(i<0||j<=i)throw Error('Town material source boundary '+a);return s.slice(i,j);}
export async function openTownSurfaces(T,content,checked,renderer,extraContent=[],kit=null){
 const [source,index,pigment,lights]=await Promise.all([
  checked(new URL('./src/world/town-v14.js',import.meta.url)).then(r=>r.text()),
  checked(new URL('surfaces.json',content)).then(r=>r.json()),
  loadArchitecturePigments(T,Math.min(4,renderer.capabilities.getMaxAnisotropy())),
  checked(new URL('lights.json',content)).then(r=>r.json())
 ]);
 if(index.version!==1)throw Error('Unknown town surface index');
 const anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
 const {MT,TX,retainedTextures}=new Function('THREE','anisotropy','pigment','pigmentWithStructure',
  cut(source,'function mulberry32(a)','const kit=createArchitectureKit')+
  '\nconst kit={materials:new Map()};\n'+cut(source,'const MT=Object.fromEntries(kit.materials)','/* ---------- batching ---------- */')+
  '\nreturn {MT,TX,retainedTextures};'
 )(T,anisotropy,pigment,pigmentWithStructure);
 // These are the original street/field materials outside the source batch.
 MT.pave=new T.MeshStandardMaterial({map:TX.pave,roughness:.95,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
 MT.dirt=new T.MeshStandardMaterial({color:'#c9b088',roughness:1,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
 MT.field=new T.MeshStandardMaterial({vertexColors:true,roughness:1,polygonOffset:true,polygonOffsetFactor:-1});
 MT.glass.emissive.set('#e3a45d');MT.lamp.emissive.set('#ffb55b');
 // Candidate material recipes reference the unmodified original GLB indices,
 // not the placeholder textures used by the offline geometry exporter.
 let kitTextures=0,kitApplied=0,kitDraws=0;
 const kitKeys=new Set();
 if(kit){
  const parser=kit.sourceModel.parser,recipes=Object.entries(kit.recipes);
  if(!recipes.length)throw Error('Empty original V10 material recipe');
  for(const [key,r] of recipes){
   if(!/^v10-kit-\d+$/.test(key)||Object.hasOwn(MT,key)||!Number.isInteger(r.gltfMaterialIndex)||r.gltfMaterialIndex<0||!parser.json.materials[r.gltfMaterialIndex])throw Error('Invalid source V10 material '+key);
   const source=await parser.getDependency('material',r.gltfMaterialIndex);
   if(source.transparent!==r.transparent||r.vertexColors!==true)throw Error('Original V10 material mode mismatch '+key);
   const m=source.clone();m.color?.setRGB(1,1,1);m.vertexColors=true;m.depthWrite=r.depthWrite;
   for(const t of [m.map,m.aoMap,m.roughnessMap,m.metalnessMap,m.emissiveMap])if(t){if(!t.image)throw Error('Unloaded source V10 texture '+key);kitTextures++;}
   MT[key]=m;kitKeys.add(key);
  }
 }
 const rows=new Map(index.chunks.map(x=>[x.id,{...x,base:content,extra:false}])),attached=new Set();
 for(const base of extraContent){const extra=await checked(new URL('surfaces.json',base)).then(r=>r.json());if(extra.version!==1)throw Error('Unknown road surface index');for(const x of extra.chunks){if(rows.has(x.id))throw Error('Duplicate road surface '+x.id);rows.set(x.id,{...x,base,extra:true});}}
 let nightGain=0,applied=0,appliedExtra=0,disposed=false,grounding=null,groundingDraws=0;
 let groundingMeshes=0;
 async function mountSmithyGrounding(scene,assets,meta,camera){
  const g=await checked(new URL('smithy-grounding.json',assets)).then(r=>r.json());
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source))),b=>b.toString(16).padStart(2,'0')).join('');
  if(g.version!==1||g.townIdentity!==(meta.sourceTownIdentity??meta.identity)||g.sourceSha256!==digest||JSON.stringify(g.building)!==JSON.stringify(meta.building)||!Number.isInteger(g.boxes)||g.boxes<0||g.boxes>11||!Array.isArray(g.meshes))throw Error('Smithy grounding registration');
  if(g.meshes.reduce((n,m)=>n+m.indices.length/3,0)!==g.boxes*12)throw Error('Smithy grounding triangle count');
  grounding=new T.Group();grounding.name='original-smithy-grounding';
  for(const r of g.meshes){
   const n=r.positions.length/3;
   if(r.material!=='stone'||!Number.isInteger(n)||n<3||r.normals.length!==n*3||r.colors.length!==n*3||r.uv.length!==n*2||!r.indices.every(i=>Number.isInteger(i)&&i>=0&&i<n)||![r.positions,r.normals,r.colors,r.uv].every(a=>a.every(Number.isFinite)))throw Error('Smithy grounding geometry');
   const geo=new T.BufferGeometry();
   for(const [name,a,width] of [['position',r.positions,3],['normal',r.normals,3],['uv',r.uv,2],['color',r.colors,3]])geo.setAttribute(name,new T.Float32BufferAttribute(a,width));
   geo.setIndex(r.indices);geo.computeBoundingSphere();
   const mesh=new T.Mesh(geo,MT.stone);mesh.castShadow=r.castShadow;mesh.receiveShadow=r.receiveShadow;mesh.matrixAutoUpdate=false;
   mesh.onBeforeRender=(_r,_s,c)=>{if(c===camera)groundingDraws++;};grounding.add(mesh);groundingMeshes++;
  }
  // The extra entry treads use the same source stone surface and their
  // exact authority dimensions. Original geometry is never displaced.
  for(const b of meta.walkBoxes?.added??[]){
   const geo=new T.BoxGeometry(b.hx*2,b.top-b.bottom,b.hz*2);
   const colors=new Float32Array(geo.attributes.position.count*3).fill(1);
   geo.setAttribute('color',new T.BufferAttribute(colors,3));
   const mesh=new T.Mesh(geo,MT.stone);mesh.position.set(b.x,(b.bottom+b.top)/2,b.z);mesh.rotation.y=Math.atan2(b.s,b.c);
   mesh.castShadow=true;mesh.receiveShadow=true;mesh.updateMatrix();mesh.matrixAutoUpdate=false;
   mesh.name=b.id;grounding.add(mesh);
  }
  scene.add(grounding);
 }
 function emission(material,key){if(key==='glass'||key==='lamp')material.emissiveIntensity=nightGain;}
 async function apply(model,chunk){
  const entry=rows.get(chunk.id);
  if(!entry||entry.rows.length!==chunk.meshes)throw Error('Town surface registration '+chunk.id);
  const data=await checked(new URL(entry.file,entry.base)).then(r=>r.arrayBuffer());
  const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
  if(data.byteLength!==entry.bytes||sha!==entry.sha256)throw Error('Town surface integrity '+chunk.id);
  if(disposed)return;
  const nodes=new Map();model.scene.traverse(o=>{if(o.isMesh)nodes.set(model.parser.associations.get(o)?.nodes,o);});
  if(nodes.size!==entry.rows.length)throw Error('Town surface mesh association '+chunk.id);
  const old=new Set(),materials=new Map();
  for(let i=0;i<entry.rows.length;i++){
   const r=entry.rows[i],mesh=nodes.get(i),template=MT[r.material];
   if(!mesh||!template||mesh.geometry.attributes.position.count!==r.count||r.offset<0||r.offset+r.count*20>data.byteLength)throw Error('Town surface row '+chunk.id+'/'+i);
   mesh.geometry.setAttribute('uv',new T.BufferAttribute(new Float32Array(data,r.offset,r.count*2),2));
   mesh.geometry.setAttribute('color',new T.BufferAttribute(new Float32Array(data,r.offset+r.count*8,r.count*3),3));
   if(!materials.has(r.material)){
    const mat=template.clone();mat.userData.sourceTownMaterial=r.material;emission(mat,r.material);materials.set(r.material,mat);
    attached.add(mat);mat.addEventListener('dispose',()=>attached.delete(mat));
   }
   for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material])old.add(m);
   mesh.material=materials.get(r.material);mesh.castShadow=r.castShadow;mesh.receiveShadow=r.receiveShadow;
   if(kitKeys.has(r.material)){kitApplied++;mesh.onBeforeRender=(_r,_s,c)=>{if(c===kit.camera)kitDraws++;};}
  }
  for(const m of old)m.dispose();if(entry.extra)appliedExtra++;else applied++;
 }
 return {apply,lights,mountSmithyGrounding,get groundingMeshes(){return groundingMeshes;},get groundingDraws(){return groundingDraws;},get kitMaterials(){return kitKeys.size;},get kitTextures(){return kitTextures;},get kitApplied(){return kitApplied;},get kitDraws(){return kitDraws;},get applied(){return applied;},get appliedExtra(){return appliedExtra;},get materialCount(){return Object.keys(MT).length;},update(gain){nightGain=gain;for(const m of attached)emission(m,m.userData.sourceTownMaterial);},dispose(){disposed=true;if(grounding){grounding.removeFromParent();grounding.traverse(o=>o.geometry?.dispose());grounding=null;}for(const m of attached)m.dispose();for(const m of Object.values(MT))m.dispose();for(const t of new Set([...retainedTextures,...Object.values(pigment)]))t.dispose();}};
}

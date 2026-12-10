// Restore the original source town's material recipes and canonical V10
// pigments on the registered geometry, without replacing its authority.
import {loadArchitecturePigments,pigmentWithStructure} from './src/world/architecture-assets.js';
function cut(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i);if(i<0||j<=i)throw Error('Town material source boundary '+a);return s.slice(i,j);}
export async function openTownSurfaces(T,content,checked,renderer,extraContent=[]){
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
 const rows=new Map(index.chunks.map(x=>[x.id,{...x,base:content,extra:false}])),attached=new Set();
 for(const base of extraContent){const extra=await checked(new URL('surfaces.json',base)).then(r=>r.json());if(extra.version!==1)throw Error('Unknown road surface index');for(const x of extra.chunks){if(rows.has(x.id))throw Error('Duplicate road surface '+x.id);rows.set(x.id,{...x,base,extra:true});}}
 let nightGain=0,applied=0,appliedExtra=0,disposed=false;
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
  }
  for(const m of old)m.dispose();if(entry.extra)appliedExtra++;else applied++;
 }
 return {apply,lights,get applied(){return applied;},get appliedExtra(){return appliedExtra;},get materialCount(){return Object.keys(MT).length;},update(gain){nightGain=gain;for(const m of attached)emission(m,m.userData.sourceTownMaterial);},dispose(){disposed=true;for(const m of attached)m.dispose();for(const m of Object.values(MT))m.dispose();for(const t of new Set([...retainedTextures,...Object.values(pigment)]))t.dispose();}};
}

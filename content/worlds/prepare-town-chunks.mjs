// Build independent render-only GLBs from the exact original town batches.
// The authority keeps every collision face regardless of render residency.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const hash=b=>createHash('sha256').update(b).digest('hex');
export function writeTownChunks(meshes,out,allowSingle=false){
 const groups=new Map();
 for(const m of meshes){if(!groups.has(m.chunk))groups.set(m.chunk,[]);groups.get(m.chunk).push(m);}
 const bounded=new Map();for(const [key,parts] of groups){let seq=0,size=0,list=[];for(const m of parts){const bytes=m.positions.byteLength+m.normals.byteLength+m.colors.byteLength+m.indices.byteLength;assert(bytes<24*1024*1024,'single source batch too large '+key);if(list.length&&size+bytes>24*1024*1024){bounded.set(key+'-'+seq++,list);list=[];size=0;}list.push(m);size+=bytes;}if(list.length)bounded.set(key+'-'+seq,list);}
 const manifest=[],surfaces=[];
 mkdirSync(new URL('chunks/',out),{recursive:true});mkdirSync(new URL('surfaces/',out),{recursive:true});
 for(const [key,parts] of bounded){
  const id='plot-'+key.replace(/-/g,'m').replace(',','_');assert(/^[a-z0-9_-]+$/.test(id));
  const doc={asset:{version:'2.0',generator:'SERNBELD original town geometry adapter'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[{name:'original town vertex colors',pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:1},doubleSided:true}],accessors:[],bufferViews:[],buffers:[{byteLength:0}]};
  const blocks=[];let offset=0,triangles=0;
  const bounds=[Infinity,Infinity,-Infinity,-Infinity];
  function attr(a,type,componentType=5126,target=34962){
   const bytes=Buffer.from(a.buffer,a.byteOffset,a.byteLength),view=doc.bufferViews.length;
   doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.length,target});blocks.push(bytes);offset+=bytes.length;
   const n=type==='VEC3'?3:1,d={bufferView:view,componentType,count:a.length/n,type};
   if(type==='VEC3'&&target===34962){
    d.min=[Infinity,Infinity,Infinity];d.max=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<a.length;i++){const k=i%3;d.min[k]=Math.min(d.min[k],a[i]);d.max[k]=Math.max(d.max[k],a[i]);}
   }
   doc.accessors.push(d);return doc.accessors.length-1;
  }
  for(const p of parts){
   for(let i=0;i<p.positions.length;i+=3){const x=p.positions[i],z=p.positions[i+2];bounds[0]=Math.min(bounds[0],x);bounds[1]=Math.min(bounds[1],z);bounds[2]=Math.max(bounds[2],x);bounds[3]=Math.max(bounds[3],z);}
   assert(p.indices.length%3===0);triangles+=p.indices.length/3;
   doc.scenes[0].nodes.push(doc.nodes.length);doc.nodes.push({mesh:doc.meshes.length});
   doc.meshes.push({primitives:[{attributes:{POSITION:attr(p.positions,'VEC3'),NORMAL:attr(p.normals,'VEC3'),COLOR_0:attr(p.colors,'VEC3')},indices:attr(p.indices,'SCALAR',5125,34963),material:0,mode:4}]});
  }
  doc.buffers[0].byteLength=offset;
  let json=Buffer.from(JSON.stringify(doc));json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
  const header=Buffer.alloc(12),jh=Buffer.alloc(8),bh=Buffer.alloc(8);
  header.writeUInt32LE(0x46546c67);header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+offset,8);
  jh.writeUInt32LE(json.length);jh.writeUInt32LE(0x4e4f534a,4);bh.writeUInt32LE(offset);bh.writeUInt32LE(0x004e4942,4);
  const glb=Buffer.concat([header,jh,json,bh,...blocks]);assert(glb.length<32*1024*1024&&triangles<1000000);
  const file='chunks/'+id+'.glb';writeFileSync(new URL(file,out),glb);
  manifest.push({id,file,bounds,triangles,meshes:parts.length,bytes:glb.length,sha256:hash(glb)});
  // Independent appearance sidecar; preserve the legacy GLB bytes and the
  // C++ scene's render-chunk digest, collision and save identity.
  const surfaceRows=[],surfaceBlocks=[];let surfaceOffset=0;
  for(const p of parts){
   const n=p.positions.length/3;assert.equal(p.uv.length,n*2);assert.equal(p.painted.length,n*3);
   const a=Buffer.from(p.uv.buffer,p.uv.byteOffset,p.uv.byteLength),b=Buffer.from(p.painted.buffer,p.painted.byteOffset,p.painted.byteLength);
   surfaceRows.push({count:n,offset:surfaceOffset,material:p.sourceMaterial,castShadow:p.castShadow,receiveShadow:p.receiveShadow});
   surfaceBlocks.push(a,b);surfaceOffset+=a.length+b.length;
  }
  const surface=Buffer.concat(surfaceBlocks),surfaceFile='surfaces/'+id+'.bin';
  writeFileSync(new URL(surfaceFile,out),surface);
  surfaces.push({id,file:surfaceFile,bytes:surface.length,sha256:hash(surface),rows:surfaceRows});

 }
 assert(manifest.length>(allowSingle?0:1));writeFileSync(new URL('chunks.json',out),JSON.stringify(manifest));writeFileSync(new URL('surfaces.json',out),JSON.stringify({version:1,chunks:surfaces}));
 console.log('PASS original town chunk export',JSON.stringify({chunks:manifest.length,meshes:manifest.reduce((n,c)=>n+c.meshes,0),triangles:manifest.reduce((n,c)=>n+c.triangles,0),bytes:manifest.reduce((n,c)=>n+c.bytes,0)}));
 return manifest;
}

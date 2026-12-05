// Preserve the original packed source; decode only when a hat is requested.
const root=new URL('../../../../assets/models/clothing/baker-boy-cap-v1/',import.meta.url);
let pending;
async function hash(text){
 const bytes=new TextEncoder().encode(text),header=new TextEncoder().encode('blob '+bytes.length+'\0');
 const all=new Uint8Array(header.length+bytes.length);all.set(header);all.set(bytes,header.length);
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',all)),b=>b.toString(16).padStart(2,'0')).join('');
}
async function unpack(part){
 const packed=Uint8Array.from(atob(part.data),c=>c.charCodeAt(0));
 const data=await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 const n=part.n,count=part.count;
 if(!Number.isInteger(n)||n<=0||n>65535||!Number.isInteger(count)||count%3||data.byteLength!==n*36+count*2)throw Error('Invalid hat part: '+part.name);
 const position=new Float32Array(data,0,n*3),normal=new Float32Array(data,n*12,n*3),uv=new Float32Array(data,n*24,n*2),ao=new Float32Array(data,n*32,n),index=new Uint16Array(data,n*36,count);
 if([position,normal,uv,ao].some(a=>a.some(x=>!Number.isFinite(x)))||index.some(i=>i>=n))throw Error('Invalid hat geometry: '+part.name);
 for(let i=0;i<position.length;i+=3){
  const y=position[i+1],sy=y>.48?.945:1;
  position[i]=-position[i];position[i+1]=y-Math.max(0,y-.48)*.055-.4;position[i+2]=.048-position[i+2];
  const x=-normal[i],ny=normal[i+1]/sy,z=-normal[i+2],l=Math.hypot(x,ny,z)||1;
  normal[i]=x/l;normal[i+1]=ny/l;normal[i+2]=z/l;
 }
 return {name:part.name,mat:part.mat,n,position,normal,uv,ao,index};
}
export function loadBakerBoyCap(fetchImpl=fetch){
 return pending??=(async()=>{
  async function read(path){const r=await fetchImpl(new URL(path,root));if(!r.ok)throw Error('Hat asset '+path+' HTTP '+r.status);return r.text();}
  const manifest=JSON.parse(await read('manifest.json'));
  if(manifest.version!==1||manifest.id!=='hat.baker-boy-cap'||manifest.parts.length!==5)throw Error('Invalid hat manifest');
  const encoded=await Promise.all(manifest.parts.map(async({path,length,sha},i)=>{
   if(path!=='runtime.0'+i+'.part')throw Error('Invalid hat part path');
   const content=await read(path);if(content.length!==length||await hash(content)!==sha)throw Error('Hat integrity mismatch: '+path);return content;
  }));
  const data=JSON.parse(encoded.join(''));
  if(data.version!==1||data.parts.length!==24)throw Error('Invalid hat asset');
  const parts=await Promise.all(data.parts.map(unpack));
  if(parts.reduce((s,p)=>s+p.n,0)!==manifest.vertices||parts.reduce((s,p)=>s+p.index.length/3,0)!==manifest.triangles)throw Error('Hat topology mismatch');
  return {parts,textures:data.textures,manifest};
 })().catch(e=>{pending=null;throw e;});
}

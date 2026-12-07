// Shared architecture asset transport, materials and placement data. No asset-specific shader.
const ASSET_ROOT=new URL('../../assets/models/buildings/',import.meta.url);
const PIGMENT_ROOT=new URL('../../assets/textures/architecture/broken-color-v1/',import.meta.url);
export const ARCHITECTURE_PIGMENT_FAMILIES=Object.freeze(['wood','stone','plaster','tile','cloth','iron','brass','glass']);
export const AUTHORED_BUILDINGS=Object.freeze({smithy_01:{asset:'blacksmith-v10',offsetZ:1,
 // Proxies in original model metres. Floor/support, sides/back, front piers and props.
 // Window apertures are not passageways; the whole central front bay stays open.
 boxes:[
 ['floor',[0,.158,0],[8.8,.316,6.3]],['step',[0,.075,3.36],[8.8,.15,.48]],
 ['back',[0,1.84,-2.84],[8.4,3.05,.36]],
 ['left',[-4.23,1.84,0],[.30,3.05,5.76]],['right',[4.23,1.84,0],[.30,3.05,5.76]],
 ['front-left',[-3.79,1.84,2.84],[1.06,3.05,.30]],['front-right',[3.79,1.84,2.84],[1.06,3.05,.30]],
 ['pier-left',[-3.12,1.91,2.88],[.35,3.28,.39]],['pier-right',[3.12,1.91,2.88],[.35,3.28,.39]],
 ['header',[0,3.43,2.89],[8.76,.36,.38]],
 ['forge',[2.02,.825,-1.62],[2.26,1.05,1.86]],
 ['forge-upper',[2.02,1.99,-2.24],[2.14,1.43,.42]],
 ['anvil',[.25,.86,.88],[1.02,1.08,.88],'anvil'],
 ['rear-bench',[-2.48,.75,-2.02],[2.48,.87,.91]],['side-bench',[-3.42,.75,.15],[.82,.87,2.10]],
 ['grinder',[2.47,.995,2.07],[.80,1.35,.98]],
 ['barrel-a',[3.55,.70,1.67],[.76,.78,.76]],['barrel-b',[3.75,.60,2.52],[.60,.59,.60]],
 ['barrel-c',[-1.65,.66,-2.08],[.65,.70,.65]],
 ['crate',[-3.26,.36,3.76],[1.43,.72,.68]],['trough',[3.47,.34,3.72],[1.15,.68,.76]],
 ['chimney',[2.02,6.48,-1.75],[1.1,1.3,1.1]]
 ],
 // Heights sampled from actual V10 roof shell; approximation, not render triangle collision.
 roofs:[
 {at:[0,3.6,0],yaw:Math.PI/2,width:9.4,sections:[[-3.47,.14],[-3.04,.25],[-2.6,.46],[-2.17,.73],[-1.74,1.04],[-1.3,1.37],[-.87,1.70],[-.43,2.02],[0,2.33],[.43,2.02],[.87,1.70],[1.3,1.37],[1.74,1.04],[2.17,.73],[2.6,.46],[3.04,.25],[3.47,.14]]},
 {at:[-.60,3.55,1.82],yaw:0,width:3.83,sections:[[-2.59,.12],[-2.22,.30],[-1.85,.64],[-1.48,1.06],[-1.11,1.52],[-.74,1.97],[-.37,2.39],[0,2.83],[.37,2.39],[.74,1.97],[1.11,1.52],[1.48,1.06],[1.85,.64],[2.22,.30],[2.59,.12]]}
 ]
}});
export async function readSplitArchitectureGLB(manifest,url,fetcher=fetch){
 if(!Number.isSafeInteger(manifest.byteLength)||manifest.byteLength<20||!Array.isArray(manifest.parts)||!manifest.parts.length)throw Error('Invalid architecture manifest');
 const total=manifest.parts.reduce((sum,p)=>sum+p.bytes,0);
 if(total!==manifest.byteLength||manifest.parts.some(p=>!/^model\.\d{2}\.part$/.test(p.file)||!Number.isSafeInteger(p.bytes)||p.bytes<=0))throw Error('Invalid architecture parts');
 const result=new Uint8Array(total), offsets=[];let cursor=0;
 for(const p of manifest.parts){offsets.push(cursor);cursor+=p.bytes}
 let next=0;
 const worker=async()=>{while(next<manifest.parts.length){const i=next++,p=manifest.parts[i],r=await fetcher(new URL(p.file,url));if(!r.ok)throw Error('Architecture part '+p.file+' HTTP '+r.status);const bytes=new Uint8Array(await r.arrayBuffer());if(bytes.length!==p.bytes)throw Error('Architecture part length '+p.file);result.set(bytes,offsets[i]);}};
 await Promise.all(Array.from({length:3},worker));
 const h=new DataView(result.buffer);
 if(h.getUint32(0,true)!==0x46546c67||h.getUint32(4,true)!==2||h.getUint32(8,true)!==total)throw Error('Invalid architecture GLB header');
 if(globalThis.crypto?.subtle&&manifest.sha256){const digest=await crypto.subtle.digest('SHA-256',result);const hex=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');if(hex!==manifest.sha256)throw Error('Architecture GLB integrity mismatch')}
 return result.buffer;
}
export async function loadAuthoredArchitecture(GLTFLoader,id){
 if(typeof GLTFLoader!=='function')return null;
 const url=new URL(id+'/manifest.json',ASSET_ROOT),r=await fetch(url);
 if(!r.ok)throw Error('Architecture manifest HTTP '+r.status);
 const manifest=await r.json(),data=await readSplitArchitectureGLB(manifest,url);
 const loader=new GLTFLoader();
 return new Promise((resolve,reject)=>loader.parse(data,new URL('.',url).href,resolve,reject));
}
export async function loadArchitecturePigments(T,anisotropy=4){
 const loader=new T.TextureLoader(),maps={},settled=await Promise.allSettled(ARCHITECTURE_PIGMENT_FAMILIES.map(async k=>{
  const t=await loader.loadAsync(new URL(k+'.png',PIGMENT_ROOT).href);
  t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=Math.min(4,anisotropy);maps[k]=t;
 }));
 if(settled.some(x=>x.status==='rejected')){Object.values(maps).forEach(t=>t.dispose());throw Error('Shared architecture pigment load failed')}
 return maps;
}
// Keep joint/board geometry encoded in the old kit; replace its surface paint.
// Only neutral structural luminance is composited, not the previous color palette.
export function pigmentWithStructure(T,structure,pigment,anisotropy=4){
 const c=document.createElement('canvas');c.width=structure.image.width;c.height=structure.image.height;
 const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(structure.image,0,0,c.width,c.height);const mask=g.getImageData(0,0,c.width,c.height).data;
 g.drawImage(pigment.image,0,0,c.width,c.height);const image=g.getImageData(0,0,c.width,c.height),a=image.data;
 for(let i=0;i<a.length;i+=4){const l=(.299*mask[i]+.587*mask[i+1]+.114*mask[i+2])/255;const gain=Math.min(1.06,Math.max(.27,(l-.10)/.82));for(let k=0;k<3;k++)a[i+k]=Math.round(Math.min(255,a[i+k]*gain));}
 g.putImageData(image,0,0);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=Math.min(4,anisotropy);return t;
}
export function prepareArchitectureScene(T,gltf,root,matrix,lights,mixers){
 const model=gltf.scene;model.matrix.copy(matrix);model.matrixAutoUpdate=false;root.add(model);root.updateWorldMatrix(true,true);
 const detached=[];
 model.traverse(o=>{
  if(o.isPointLight){lights.push({position:o.getWorldPosition(new T.Vector3()),color:o.color.clone(),intensity:o.intensity,range:o.distance||10,nightOnly:false});detached.push(o);}
  if(o.isMesh){const ms=Array.isArray(o.material)?o.material:[o.material];const transparent=ms.some(m=>m.transparent);o.castShadow=!transparent;o.receiveShadow=!transparent;for(const m of ms)if(m.transparent)m.depthWrite=false;}
 });
 detached.forEach(o=>o.removeFromParent());
 if(gltf.animations?.length){const mixer=new T.AnimationMixer(model);for(const clip of gltf.animations)mixer.clipAction(clip).play();mixers.push(mixer);}
 return model;
}

// Body data and gameplay clothing have separate lifetimes. The character
// editor needs only the body, not the two sets of runtime garment sidecars.
import {loadShirtRuntime} from './clothing/shirt-source.js';
import {loadPants} from './clothing/pants-source.js';
import {applySharedFit} from './clothing/shared-fit.js';
import {applySharedBody,decodeSharedBody,sharedLod} from './shared-body.js';
let bodyPending,pending,bakePending;
const readGzip=async(path,what)=>{
 const r=await fetch(new URL('../../../assets/models/'+path,import.meta.url));
 if(!r.ok)throw Error(what+' ('+r.status+')');
 return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json();
};
// studio-v1 supplies topology, weights, face and parts; the shared body its shape.
export function loadStudioBody(){
 const missing='캐릭터 데이터를 불러오지 못했어';
 return bodyPending??=Promise.all([readGzip('characters/studio-v1.json.gz',missing),readGzip('characters/shared-body-v1.json.gz',missing).then(decodeSharedBody)])
  .then(([source,shared])=>applySharedBody(source,shared)).catch(error=>{bodyPending=null;throw error;});
}
export function loadGarmentBakes(fetchImpl=fetch){
 return bakePending??=fetchImpl(new URL('../../../assets/models/clothing/runtime-bindings-v1.json.gz',import.meta.url)).then(async r=>{
  if(!r.ok)throw Error('Garment binding HTTP '+r.status);
  const data=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json();
  if(data.version!==2||!data.bodies?.female||!data.layers?.female)throw Error('Invalid garment bindings');
  return data;
 }).catch(error=>{console.warn('Prebaked clothing unavailable; shared runtime fallback',error);bakePending=null;return null;});
}
export function loadStudioSource(){
 // One authored set of clothes; the other bodies wear it fitted to their shape.
 return pending??=Promise.all([loadStudioBody(),loadShirtRuntime('female'),loadPants('female'),loadGarmentBakes(),readGzip('clothing/shared-fit-v1.json.gz','옷 데이터를 불러오지 못했어')]).then(([body,shirt,pants,bakes,fit])=>{
  if(!bakes)throw Error('옷 데이터를 불러오지 못했어');
  const clothes=applySharedFit({defaultShirts:{female:shirt},defaultPants:{female:pants},garmentBakes:{female:bakes.bodies.female},garmentLayers:{female:bakes.layers.female}},fit);
  const source={...body};
  for(const [key,value] of Object.entries({sharedFace:body.faceLibrary,...clothes}))Object.defineProperty(source,key,{value,configurable:true});
  return source;
 }).catch(error=>{pending=null;throw error;});
}
// Optional reduced triangle lists for the game runtime (tools/optimize-characters.mjs).
// The creator keeps the full mesh; a missing sidecar falls back to runtime clustering.
let pendingLod;
export function loadStudioLod(){
 return pendingLod??=fetch(new URL('../../../assets/models/characters/studio-v1.lod.json.gz',import.meta.url)).then(async r=>{
  if(!r.ok)return null;
  const lod=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json();
  return lod?.version===1?sharedLod(lod):null;
 }).catch(()=>null);
}

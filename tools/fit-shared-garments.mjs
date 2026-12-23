// Carries the authored garments over to every other shape of the shared body.
// Run after changing BODY_SHAPE, the shared body asset or a garment:
//   node tools/fit-shared-garments.mjs [--check]
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
import {createStudioGeometry} from '../src/entities/character/studio-geometry.js';
import {createStudioModel} from '../src/entities/character/studio-model.js';
import {normalizeStudioCharacter} from '../src/entities/character/appearance.js';
import {applySharedBody,decodeSharedBody,BODY_SHAPE,PRESET} from '../src/entities/character/shared-body.js';
import {loadShirtRuntime} from '../src/entities/character/clothing/shirt-source.js';
import {loadPants} from '../src/entities/character/clothing/pants-source.js';
import {blend,referenceSkin,surface} from '../src/entities/character/clothing/garment-binding.js';
import {SHARED_FIT_SCALE} from '../src/entities/character/clothing/shared-fit.js';
const T=new Function(readFileSync('src/vendor/three-gltf.part.js','utf8')+';return three_module_exports;')();
const gz=path=>JSON.parse(gunzipSync(readFileSync(path))),BASE='female',TARGET='assets/models/clothing/shared-fit-v1.json.gz',CLEAR=.0022;
const source=gz('assets/models/characters/studio-v1.json.gz');source.lod=gz('assets/models/characters/studio-v1.lod.json.gz');
const bakes=gz('assets/models/clothing/runtime-bindings-v1.json.gz'),local=async url=>new Response(readFileSync(url));
const parts=await decodeSharedBody(gz('assets/models/characters/shared-body-v1.json.gz')),shared=applySharedBody(source,parts);
// The body the clothes were authored on: the shared one with every value at rest.
const authored=applySharedBody(source,parts,{[BASE]:{...PRESET[BASE],bust:1}});
Object.assign(authored,{defaultShirts:{[BASE]:await loadShirtRuntime(BASE,local)},defaultPants:{[BASE]:await loadPants(BASE,local)},garmentBakes:bakes.bodies,garmentLayers:bakes.layers});
const factory=createStudioGeometry(shared),origin=createStudioGeometry(authored);
function pose(body,clothing,factory){
 const actor=createStudioModel(T,factory,normalizeStudioCharacter({body}),{clothing}),{matrices}=referenceSkin(T,actor),a=actor.mesh.geometry.attributes,n=actor.bodyVertexCount;
 const p=new Float32Array(n*3),N=new Float32Array(n*3),m=new T.Matrix4(),v=new T.Vector3(),w=Float32Array.from(a.skinWeight.array.subarray(0,n*4),x=>x/255);
 for(let i=0;i<n;i++){blend(m,matrices,a.skinIndex.array,w,i*4);v.fromArray(a.position.array,i*3).applyMatrix4(m).toArray(p,i*3);v.fromArray(a.normal.array,i*3).transformDirection(m).toArray(N,i*3);}
 // Hands hang beside the hips: trousers and the shirt's body must not follow them.
 const lower=actor.bones.map(b=>/forearm|hand|thumb|index|middle|ring|pinky|little/.test(b.name)),arm=Uint8Array.from({length:n},(_,i)=>[0,1,2,3].reduce((s,k)=>s+(lower[a.skinIndex.array[i*4+k]]?w[i*4+k]:0),0)>.5);
 const palm=actor.bones.map(b=>/hand|thumb|index|middle|ring|pinky|little/.test(b.name)),hand=Uint8Array.from({length:n},(_,i)=>[0,1,2,3].some(k=>palm[a.skinIndex.array[i*4+k]]&&w[i*4+k]>.02));
 const index=actor.mesh.geometry.index.array,trunk=surface(p,N,index,(a,b,c)=>a<n&&b<n&&c<n&&!arm[a]&&!arm[b]&&!arm[c]),all=surface(p,N,index,(a,b,c)=>a<n&&b<n&&c<n);
 return {actor,p,N,n,arm,hand,trunk,all};
}
// Vertices split by UV or material seams move together.
function graph(position,index){
 const lookup=new Map(),id=new Int32Array(position.length/3);
 for(let i=0;i<id.length;i++){const k=[0,1,2].map(j=>Math.round(position[i*3+j]*1e5)).join();if(!lookup.has(k))lookup.set(k,lookup.size);id[i]=lookup.get(k);}
 const near=Array.from({length:lookup.size},()=>new Set());
 for(let i=0;i<index.length;i+=3)for(const [a,b] of [[0,1],[1,2],[2,0]]){const u=id[index[i+a]],v=id[index[i+b]];if(u!==v){near[u].add(v);near[v].add(u);}}
 return {id,near:near.map(s=>[...s])};
}
function relax({id,near},field,passes,keep){
 const n=near.length,sum=new Float64Array(n*3),count=new Uint32Array(n);
 for(let i=0;i<id.length;i++){count[id[i]]++;for(let k=0;k<3;k++)sum[id[i]*3+k]+=field[i*3+k];}
 let a=Float64Array.from(sum,(v,i)=>v/count[i/3|0]);const base=a.slice();
 for(let q=0;q<passes;q++){const b=a.slice();for(let u=0;u<n;u++){if(!near[u].length)continue;for(let k=0;k<3;k++){let s=0;for(const v of near[u])s+=a[v*3+k];b[u*3+k]=keep*base[u*3+k]+(1-keep)*(.4*a[u*3+k]+.6*s/near[u].length);}}a=b;}
 for(let i=0;i<id.length;i++)for(let k=0;k<3;k++)field[i*3+k]=a[id[i]*3+k];
}
const normals=(p,index)=>{const g=new T.BufferGeometry();g.setIndex(new T.BufferAttribute(index,1));g.setAttribute('position',new T.BufferAttribute(p,3));g.computeVertexNormals();return g.attributes.normal.array;};
const enc=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64'),bodies={};
const from=pose(BASE,true,origin),bindings={};
// Skin that is inside a garment wherever the body bends, by where it lies on the
// authored body (metres above the sole). Neck opening, hems and hands stay out.
const skinAt=i=>[Math.abs(from.p[i*3]),from.p[i*3+1]],within={
 'pants-v1':i=>{const y=skinAt(i)[1];return !from.arm[i]&&y>.2&&y<1;},
 'shirt-v1':i=>{const [x,y]=skinAt(i);return !from.hand[i]&&(from.arm[i]?y>1.03:y>1.14&&y<(x>.06?1.445:1.385));}
};
from.actor.model.traverse(m=>{if(m.userData.garmentBinding)bindings[m.name.includes('pants')?'pants-v1':'shirt-v1']=m.userData.garmentBinding;});
// The waistband belongs under the shirt: where it lies on or above the shirt's
// surface it is drawn in. The hem itself is left alone.
function tuck(pants,shirt,g,b){
 const index=b['shirt-v1'].parts.get('top').index.array,kind=b['shirt-v1'].geometry.attributes.aInfluence.array,panel=i=>kind[i*4+3]===0&&kind[i*4]<48,cloth=surface(shirt.position,shirt.normal,index,(a,b,c)=>panel(a)&&panel(b)&&panel(c),null,true),n=pants.position.length/3,p=pants.position,N=pants.normal;let moved=0;
 for(let round=0;round<5;round++){
  const fix=new Float32Array(n*3);let any=0;
  for(let i=0;i<n;i++){
   const j=i*3;if(b['pants-v1'].rest[j+1]<1.05)continue;
   const h=cloth.nearest(p[j],p[j+1],p[j+2],N[j],N[j+1],N[j+2],.03);if(!h||h.alignment<.3||cloth.nearEdge(h,.0015))continue;
   const gap=(p[j]-h.x)*h.nx+(p[j+1]-h.y)*h.ny+(p[j+2]-h.z)*h.nz;if(gap<-.0045)continue;
   any++;const d=-(gap+.0055);fix[j]=h.nx*d;fix[j+2]=h.nz*d;
  }
  if(!any)break;moved=Math.max(moved,any);relax(g,fix,2,.7);for(let i=0;i<fix.length;i++)p[i]+=fix[i];
 }
 return moved;
}
for(const body of Object.keys(BODY_SHAPE)){
 const to=pose(body,false,factory),fitted={},graphs={};bodies[body]={};
 if(to.n!==from.n)throw Error('Shared topology expected');
 for(const [id,b] of Object.entries(bindings)){
  const old=b.rest,n=old.length/3,move=new Float32Array(n*3),index=b.geometry.index.array,g=graphs[id]=graph(b.geometry.attributes.position.array,index),N0=b.geometry.attributes.normal.array;
  const kinds=id==='shirt-v1'?b.geometry.attributes.aInfluence.array:null,near=(actor,i)=>kinds&&(kinds[i*4+3]===1||kinds[i*4]>=48)?actor.all:actor.trunk;
  const position=fitted[id]={position:old.slice(),normal:N0.slice()};
  for(let i=0;i<n;i++){
   const j=i*3,at=[old[j],old[j+1],old[j+2],N0[j],N0[j+1],N0[j+2]],skin=near(from,i),h=skin.nearest(...at,.045)||skin.nearest(...at,.14)||skin.nearest(...at,.3);if(!h)throw Error('No skin under '+id+' '+i);
   for(let k=0;k<3;k++)move[j+k]=(to.p[h.a*3+k]-from.p[h.a*3+k])*h.u+(to.p[h.b*3+k]-from.p[h.b*3+k])*h.v+(to.p[h.c*3+k]-from.p[h.c*3+k])*h.w;
  }
  relax(g,move,24,.04);
  const p=position.position;for(let i=0;i<p.length;i++)p[i]+=move[i];let pushed=0,deepest=0;
  // Cloth that hung from a fuller chest settles towards the flatter one.
  if(id==='shirt-v1'&&BODY_SHAPE[body].bust<1){
   const kind=b.geometry.attributes.aInfluence.array,settle=new Float32Array(n*3),loose=1-.7*(1-BODY_SHAPE[body].bust);
   for(let i=0;i<n;i++){
    const j=i*3;if(kind[i*4+3]===2||kind[i*4+3]===1||p[j+2]<.02)continue;const h=near(to,i).nearest(p[j],p[j+1],p[j+2],N0[j],N0[j+1],N0[j+2],.1);if(!h||h.alignment<.2)continue;
    const gap=(p[j]-h.x)*h.nx+(p[j+1]-h.y)*h.ny+(p[j+2]-h.z)*h.nz,calm=Math.min(1,Math.max(0,(1.40-p[j+1])/.06))*Math.min(1,(p[j+2]-.02)/.03),d=gap>.007?-(gap-.007)*(1-loose)*calm:0;settle[j]=h.nx*d;settle[j+1]=h.ny*d*.3;settle[j+2]=h.nz*d;
   }
   relax(g,settle,30,.02);for(let i=0;i<p.length;i++)p[i]+=settle[i];
  }
  for(let round=0;round<4;round++){
   const fix=new Float32Array(n*3);let any=0;
   for(let i=0;i<n;i++){
    const j=i*3,h=near(to,i).nearest(p[j],p[j+1],p[j+2],N0[j],N0[j+1],N0[j+2],.03);if(!h||h.alignment<.2)continue;
    const gap=(p[j]-h.x)*h.nx+(p[j+1]-h.y)*h.ny+(p[j+2]-h.z)*h.nz;if(gap>=CLEAR||gap<-.028)continue;
    if(!round)deepest=Math.min(deepest,gap);any++;fix[j]=h.nx*(CLEAR-gap);fix[j+1]=h.ny*(CLEAR-gap);fix[j+2]=h.nz*(CLEAR-gap);
   }
   if(!round)pushed=any;if(!any)break;relax(g,fix,3,.45);for(let i=0;i<fix.length;i++)p[i]+=fix[i]*1.15;
  }
  console.log(body,id,n,'moved up to',(1000*Math.max(...Array.from({length:n},(_,i)=>Math.hypot(move[i*3],move[i*3+1],move[i*3+2])))).toFixed(1)+' mm, cleared',pushed,'deepest',(deepest*1000).toFixed(1)+' mm');
 }
 console.log(body,'waistband drawn in',tuck(fitted['pants-v1'],fitted['shirt-v1'],graphs['pants-v1'],bindings));
 for(const [id,{position}] of Object.entries(fitted)){
  // Whatever lies inside the garment is never drawn, so no pose can show it.
  const hidden=enc(Uint8Array.from({length:to.n},(_,i)=>bindings[id].masks.get(id==='pants-v1'?'main':'top')[i]||within[id](i)?255:0));
  const b=bindings[id],index=b.geometry.index.array,N0=b.geometry.attributes.normal.array,a=normals(b.rest,index),c=normals(position,index),normal=new Int8Array(position.length),u=new T.Vector3(),v=new T.Vector3(),q=new T.Quaternion(),r=new T.Vector3();
  for(let j=0;j<normal.length;j+=3){u.fromArray(a,j);v.fromArray(c,j);r.fromArray(N0,j);if(u.lengthSq()>.5&&v.lengthSq()>.5)r.applyQuaternion(q.setFromUnitVectors(u,v));for(let k=0;k<3;k++)normal[j+k]=Math.round(127*r.getComponent(k));}
  bodies[body][id]={hidden,position:enc(Int16Array.from(position,v=>Math.round(v/SHARED_FIT_SCALE))),normal:enc(normal)};
 }
}
const json=JSON.stringify({version:1,base:BASE,shapes:BODY_SHAPE,bodies});
if(process.argv.includes('--check')){
 const now=JSON.parse(gunzipSync(readFileSync(TARGET)));if(JSON.stringify(now.shapes)!==JSON.stringify(BODY_SHAPE))throw Error(TARGET+' was fitted to other body values. Run node tools/fit-shared-garments.mjs');
 let worst=0;for(const [body,g] of Object.entries(bodies))for(const id in g){if(g[id].hidden!==now.bodies[body][id].hidden)throw Error(TARGET+' has another hidden skin. Run node tools/fit-shared-garments.mjs');if(!g[id].position)continue;const r=t=>new Int16Array(Uint8Array.from(Buffer.from(t,'base64')).buffer),x=r(g[id].position),y=r(now.bodies[body][id].position);for(let i=0;i<x.length;i++)worst=Math.max(worst,Math.abs(x[i]-y[i]));}
 if(worst>4)throw Error(TARGET+' is stale. Run node tools/fit-shared-garments.mjs');console.log('PASS shared garment fit');
}else{const out=gzipSync(json,{level:9});writeFileSync(TARGET,out);console.log(TARGET,out.length,'bytes');}

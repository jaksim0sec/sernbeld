import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {meshData,meshHeight,clipFar} from '../../platform/web/outer-terrain.mjs';
const root=new URL('../../native/shared-runtime/build/authority-content/',import.meta.url),read=p=>readFileSync(new URL(p,root)),json=p=>JSON.parse(read(p)),hash=b=>createHash('sha256').update(b).digest('hex');
const raw=read('region/outer-render.json'),m=JSON.parse(raw),dataRaw=read('region/outer-render.f32'),meta=json('region/outer-scene.json'),r=meta.outer.render;
assert.equal(hash(raw),r.manifestSha256);assert.equal(hash(dataRaw),r.sha256);assert.equal(dataRaw.length,r.bytes);assert.equal(m.sourceSha256,meta.outer.sourceSha256);assert.equal(m.tiles.length,420);
const data=Float32Array.from({length:dataRaw.length/4},(_,i)=>dataRaw.readFloatLE(i*4)),edges=new Map(),near=new Map();let offset=0,totalArea=0;
for(const t of m.tiles){
 const [x0,z0,x1,z1]=t.bounds;assert(x0>=-m.extent&&x1<=m.extent&&z0>=-m.extent&&z1<=m.extent&&x0<x1&&z0<z1);
 assert(!(x0>=-1280&&x1<=1280&&z0>=-1280&&z1<=1280));
 assert.equal(t.offset,offset);assert.equal(t.normalOffset,offset+(t.resolution+1)**2);
 const h=data.subarray(t.offset,t.normalOffset),a=meshData(t,h,t.detail),b=meshData(t,h,4);near.set(t.id,a);
 for(const g of [a,b]){
  let area=0;for(let i=0;i<g.indices.length;i+=3){const [p,q,s]=[g.indices[i],g.indices[i+1],g.indices[i+2]].map(k=>k*3),v=g.positions,cross=(v[q+2]-v[p+2])*(v[s]-v[p])-(v[q]-v[p])*(v[s+2]-v[p+2]);assert(cross>0);area+=cross/2;}
  assert(Math.abs(area-(x1-x0)*(z1-z0))<.01);if(g===a)totalArea+=area;
 }
 assert.equal(a.edges.length,b.edges.length);
 for(let i=0;i<a.edges.length;i++){
  const va=Array.from(a.positions.subarray(a.edges[i]*3,a.edges[i]*3+3)),vb=Array.from(b.positions.subarray(b.edges[i]*3,b.edges[i]*3+3)),normal=Array.from(data.subarray(t.normalOffset+i*3,t.normalOffset+i*3+3));assert.deepEqual(va,vb);assert(Math.abs(Math.hypot(...normal)-1)<1e-5);
  const key=va[0]+','+va[2];if(edges.has(key))assert.deepEqual([va[1],...normal],edges.get(key));else edges.set(key,[va[1],...normal]);
 }
 offset=t.normalOffset+a.edges.length*3;
}
assert(Math.abs(totalArea-4*(m.extent**2-1280**2))<.5);assert.equal(offset,m.seamOffset);assert.equal(offset+m.seamFloats,data.length);
for(let i=offset;i<data.length;i+=3)assert.equal(Math.max(Math.abs(data[i]),Math.abs(data[i+2])),1280);
const far=read('world-presentation/far-ring.bin'),nv=far.readUInt32LE(8),ni=far.readUInt32LE(12),p=Float32Array.from({length:nv*3},(_,i)=>far.readFloatLE(16+i*4)),idx=Uint32Array.from({length:ni},(_,i)=>far.readUInt32LE(16+nv*24+i*4));
assert.equal(clipFar(p,idx,m.extent).length/3,m.farTriangles);
const probes=read('region/outer-source-reference.txt').toString().trim().split('\n').map(s=>s.split(' ').map(Number));let maxAll=0,maxLand=0,maxShallow=0;
for(const [x,z,y] of probes){const t=m.tiles.find(t=>x>=t.bounds[0]&&x<=t.bounds[2]&&z>=t.bounds[1]&&z<=t.bounds[3]);assert(t);const h=meshHeight(near.get(t.id),t,t.detail,x,z);assert(h!==null);const e=Math.abs(h-y);maxAll=Math.max(maxAll,e);if(y>=0)maxLand=Math.max(maxLand,e);if(y<0&&y>=-1.4)maxShallow=Math.max(maxShallow,e);}
assert.equal(probes.length,m.diagnostics.probes);for(const [key,value] of Object.entries({maxAll,maxLand,maxShallow}))assert(Math.abs(value-m.diagnostics[key])<1e-5,key);
// Replay the actual disjoint and prior-failure sample coordinates against
// the packaged mesh rather than accepting exporter summary metrics alone.
function replay(samples){
 assert(Array.isArray(samples)&&samples.length>0);let land=0,shallow=0,landCount=0,shallowCount=0;
 for(const [x,z,y] of samples){
  assert(Number.isFinite(x)&&Number.isFinite(z)&&Number.isFinite(y)&&y>=-1.4);
  const t=m.tiles.find(t=>x>=t.bounds[0]&&x<=t.bounds[2]&&z>=t.bounds[1]&&z<=t.bounds[3]);assert(t);
  const h=meshHeight(near.get(t.id),t,t.detail,x,z);assert(h!==null);
  const e=Math.abs(h-y);if(y>=0){land=Math.max(land,e);landCount++;}else{shallow=Math.max(shallow,e);shallowCount++;}
 }return {land,shallow,landCount,shallowCount};
}
const fresh=replay(m.holdoutProbes),regression=replay(m.regressionProbes);
assert(fresh.landCount>0&&fresh.shallowCount>0);
assert.equal(fresh.landCount,m.diagnostics.holdoutLandCount);assert.equal(fresh.shallowCount,m.diagnostics.holdoutShallowCount);
assert.equal(fresh.landCount+fresh.shallowCount,m.diagnostics.holdoutCount);
assert(Math.abs(fresh.land-m.diagnostics.holdoutLandMax)<1e-5);assert(Math.abs(fresh.shallow-m.diagnostics.holdoutShallowMax)<1e-5);
const oldKeys=new Set(m.regressionProbes.map(([x,z])=>x+','+z));assert(m.holdoutProbes.every(([x,z])=>!oldKeys.has(x+','+z)));
assert(m.regressionProbes.some(([x,z])=>Math.hypot(x-1341.0586500295003,z-349.71666666666664)<1e-6),'Prior failed holdout must remain a regression probe');
console.log('OUTER_ALIGNMENT_REPLAY',JSON.stringify({fresh,regression}));
console.log('PASS outer visual registration, triangle coverage, shared edges, source-oracle replay',JSON.stringify({tiles:m.tiles.length,edges:edges.size,area:totalArea,diagnostics:m.diagnostics}));
const land=Math.max(maxLand,fresh.land,regression.land),shallow=Math.max(maxShallow,fresh.shallow,regression.shallow);
assert(land<=.10&&shallow<=.05,'Outer visual alignment candidate gate (not user-approved): land '+land+' m, shallow '+shallow+' m');
console.log('PASS outer visual alignment candidate gate',JSON.stringify({land,shallow}));

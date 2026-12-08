import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import {packTree,createQuery} from './adapter.mjs';
const root=new URL('../../',import.meta.url);
const source=readFileSync(new URL('src/core/world-collision-runtime.js',root),'utf8');
const a=source.indexOf(' function triangleFace('),b=source.indexOf(' // Only exactly welded',a);
assert(a>=0&&b>a,'Production fixture extraction changed');
const {triangleFace,buildFaceTree,visitFaces}=new Function(source.slice(a,b)+';return {triangleFace,buildFaceTree,visitFaces}')();
let seed=123456789;
const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const bounds=(x,y,z,w,h,d)=>({min:[x,y,z],max:[x+w,y+h,z+d]});
const collect=(fn,q)=>{const out=[];fn(q,f=>out.push(f.featureId));return out;};
const timed=(fn,queries)=>{
  const times=[];let checksum=0;
  for(let r=0;r<35;r++){
    const t=performance.now();
    for(const q of queries)fn(q,()=>checksum++);
    if(r>=5)times.push(performance.now()-t);
  }
  times.sort((a,b)=>a-b);return {p50:times[15],p95:times[28],checksum};
};
const t=performance.now();
const {default:factory}=await import('./build/query.mjs');
const wasm=await factory();
console.log('WASM init ms',performance.now()-t,'binary bytes',statSync(new URL('./build/query.wasm',import.meta.url)).size);
for(const size of [64,1024,8192]){
  const triangles=[];
  for(let i=0;i<size;i++){
    const x=(rnd()-.5)*100,y=rnd()*8,z=(rnd()-.5)*100;
    triangles.push(triangleFace([[x,y,z],[x+1,y+.1,z],[x,y,z+1]],String(i)));
  }
  // Exactly coincident geometry tests stable order, boundary tangency and closed AABBs.
  triangles.push(triangleFace(triangles[0].vertices,'duplicate'));
  const tree=buildFaceTree(triangles),start=performance.now(),packed=packTree(tree);
  const adapter=createQuery(tree,visitFaces,wasm),fallback=createQuery(tree,visitFaces);
  assert.equal(adapter.backend,'wasm');
  const queries=[bounds(-100,-100,-100,200,200,200),bounds(500,500,500,1,1,1),
    {min:triangles[0].bounds.max,max:triangles[0].bounds.max}];
  for(let i=0;i<500;i++)queries.push(bounds((rnd()-.5)*110,rnd()*8,(rnd()-.5)*110,2,2,2));
  // Same flattened representation as C++ to separate layout benefits from language.
// This is a benchmark control only, not an additional gameplay implementation.
  const flatVisit=(q,visit)=>{
    const b=[...q.min,...q.max],n=packed.nodes;
    for(let i=0;i<n.length/8;){
      const k=i*8;
      if(!(n[k]<=b[3]&&n[k+3]>=b[0]&&n[k+1]<=b[4]&&n[k+4]>=b[1]&&n[k+2]<=b[5]&&n[k+5]>=b[2])){i=n[k+6];continue;}
      if(n[k+7]>=0)visit(packed.faces[n[k+7]]);
      i++;
    }
  };
  const expected=queries.map(q=>collect(fallback.visit,q));
  queries.forEach((q,i)=>{assert.deepEqual(collect(adapter.visit,q),expected[i]);assert.deepEqual(collect(flatVisit,q),expected[i]);});
  const nativeInput=[packed.nodes.length/8,queries.length,packed.faces.length,
    ...packed.nodes,...queries.flatMap(q=>[...q.min,...q.max])].join(' ');
  const native=spawnSync(new URL('./build/native/query_native',import.meta.url).pathname,[],{input:nativeInput,encoding:'utf8',maxBuffer:16*1024*1024});
  assert.equal(native.status,0,native.stderr||String(native.error));
  const actual=native.stdout.trim().split('\n').map(line=>{
    const [count,...ids]=line.split(' ').map(Number);assert.equal(count,ids.length);
    return ids.map(id=>packed.faces[id].featureId);
  });
  assert.deepEqual(actual,expected);
  const setupMs=performance.now()-start;
  const js=timed(fallback.visit,queries),flatJs=timed(flatVisit,queries),w=timed(adapter.visit,queries);
  assert.equal(js.checksum,w.checksum);assert.equal(js.checksum,flatJs.checksum);
  console.log(JSON.stringify({faces:triangles.length,queries:queries.length,setupAndParityMs:setupMs,treeBytes:packed.nodes.byteLength,
    outputCapacityBytes:packed.faces.length*4,js,flatJs,w,native:native.stderr.trim()}));
  adapter.dispose();assert.throws(()=>adapter.visit(queries[0],()=>{}),/disposed/);
}
console.log('PASS: native and WASM ordered candidate parity with actual production BVH; synthetic inputs only');

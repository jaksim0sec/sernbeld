import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import {openSlice} from './web-host.mjs';
const dir=new URL('./build/content/',import.meta.url);
const read=p=>readFileSync(new URL(p,dir));
const script=read('movement.js').toString(),scene=read('scene.json').toString(),glb=read('blacksmith.glb');
const input=[];
const go=(x,z,n,run=false,jump=false)=>{for(let i=0;i<n;i++)input.push([x,z,run,jump&&i===0]);};
// Enter the original open bay from +Z, meet the anvil, turn, jump, sprint.
go(0,1,135);go(-1,0,75);go(0,-1,100,true);go(1,0,45,false,true);go(0,0,70);
const ref=new Function(script+';return {reset:sbReset,step:sbStep}')();ref.reset(JSON.parse(scene));
const directSamples=[];const rows=input.map(i=>{const t=performance.now(),s=ref.step(...i);directSamples.push(performance.now()-t);return s;});
assert(rows.some(s=>s[2]<3),'did not enter smithy');
assert(rows.some(s=>s[1]>.316),'jump/step was not exercised');
const wasm=await openSlice(script,scene,glb);
assert(wasm.vertices>1000,'original triangles not consumed');
const samples=[];for(let i=0;i<input.length;i++){const t=performance.now();const w=wasm.step(...input[i]);samples.push(performance.now()-t);compare(w,rows[i],i);}
function compare(a,b,i){assert.equal(a.length,9);for(let k=0;k<9;k++)assert(Math.abs(a[k]-b[k])<1e-6,'tick '+i+' field '+k+' '+a[k]+' vs '+b[k]);}
const native=spawnSync(new URL('./build/native/slice_native',import.meta.url).pathname,[dir.pathname],{input:input.map(i=>i.map(Number).join(' ')).join('\n')+'\n',encoding:'utf8',maxBuffer:4*1024*1024});
assert.equal(native.status,0,native.stderr||String(native.error));
const nr=native.stdout.trim().split('\n').map(s=>s.split(' ').map(Number));assert.equal(nr.length,rows.length);nr.forEach((s,i)=>compare(s,rows[i],i));
samples.sort((a,b)=>a-b);directSamples.sort((a,b)=>a-b);
console.log(JSON.stringify({ticks:rows.length,vertices:wasm.vertices,wasmBytes:statSync(new URL('./build/wasm/slice.wasm',import.meta.url)).size,assetBytes:glb.length,sourceBytes:Buffer.byteLength(script),initMs:wasm.initMs,heapBytes:wasm.heapBytes(),directJsStepP50:directSamples[Math.floor(directSamples.length*.5)],directJsStepP95:directSamples[Math.floor(directSamples.length*.95)],wasmStepP50:samples[Math.floor(samples.length*.5)],wasmStepP95:samples[Math.floor(samples.length*.95)],native:native.stderr.trim()}));
wasm.close();console.log('PASS browser-engine JS vs embedded QuickJS WASM vs native: original movement and V10 box-proxy scene (not production bridge/renderer parity)');

// Same-machine comparison of two unpacked actual CI Web preview artifacts.
// This measures authority host input and physics, not WebGL frame rate.
// Usage: node tests/shared-runtime/packed-input-performance.mjs BASELINE_DIR CANDIDATE_DIR
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
assert.equal(process.argv.length,4,'usage: node packed-input-performance.mjs BASELINE_DIR CANDIDATE_DIR');
const dirs=process.argv.slice(2).map(p=>resolve(p));
const libs=await Promise.all(dirs.map(async d=>({factory:(await import(pathToFileURL(d+'/generated/authority_preview.mjs'))).default,open:(await import(pathToFileURL(d+'/host.mjs'))).openAuthority})));
const cases=[{mode:'lab',name:'ledge',steps:[[180,1,0,false],[210,0,-1,false],[90,0,0,false]]},{mode:'lab',name:'stairs',steps:[[277,-1,0,false],[340,0,-1,false],[60,0,0,false]]},{mode:'lab',name:'curve-climb',spawn:[30.8,.45],steps:[[500,1,0,false],[60,0,0,false]],required:'climb'},{mode:'lab',name:'direct-rock',spawn:[31,4],steps:[[240,-1,0,false],[60,0,0,false]],required:'climb'},{mode:'lab',name:'water',steps:[[476,-1,0,true],[120,0,0,false]]},{mode:'lab',name:'rock',steps:[[360,1,0,true],[140,0,1,false],[90,0,0,false]]},{mode:'starter',name:'starter',steps:[[360,1,0,false],[150,0,-1,false],[220,-1,0,true],[60,0,0,false]]},{mode:'town',name:'town',steps:[[960,1,0,false],[480,0,-1,true],[240,-1,0,false],[60,0,0,false]]}];
const stats=a=>{a.sort((x,y)=>x-y);let p=f=>a[Math.floor((a.length-1)*f)];return {median:p(.5),p95:p(.95),p99:p(.99),max:a.at(-1),mean:a.reduce((n,x)=>n+x,0)/a.length};};
for(const c of cases){
 const data=dirs.map(d=>[readFileSync(d+'/generated/'+c.mode+'/scene.txt','utf8'),readFileSync(d+'/generated/'+c.mode+'/world.glb')]);
 assert.equal(data[0][0],data[1][0]);assert(data[0][1].equals(data[1][1]));
 // Relocate the test spawn only; keep actual authored geometry unchanged.
 if(c.spawn){
  const meta=JSON.parse(readFileSync(dirs[1]+'/generated/lab/scene.json')),spawn=1+meta.boxes.length+3+meta.water.length;
  for(const d of data){
   const lines=d[0].trimEnd().split('\n');assert.equal(lines[spawn].split(' ').length,3);
   lines[spawn]=[...c.spawn.map(x=>Math.round(x*1000)),meta.patches.length].join(' ');
   d[0]=lines.join('\n')+'\n';
  }
 }
 const hs=await Promise.all(libs.map((l,i)=>l.open(l.factory,...data[i],{secret:[91,0]})));
 try{
 const saves=hs.map(h=>h.save()),starts=hs.map(h=>h.state());assert.deepEqual(starts[0],starts[1]);
 const moves=c.steps.flatMap(([n,x,z,run])=>Array.from({length:n},()=>[x,z,run]));
 const yawCases=[0,Math.PI/2,-Math.PI/4,Math.PI,0];
 const all=[[],[]],batch=[[],[]];let expected,expectedSave,states;
 for(let rep=-1;rep<5;rep++){
  for(const i of (rep%2===0?[0,1]:[1,0])){
   const h=hs[i];assert(h.restore(saves[i]));assert.deepEqual(h.state(),starts[i]);
   const hash=createHash('sha256'),times=[],counts={ground:0,swim:0,slide:0,mantle:0,climb:0};const buf=Buffer.alloc(104);let p;
   for(const [k,[x,z,run]] of moves.entries()){
    // Preserve the world-space route while exercising the deployed mapper.
    const yaw=yawCases[Math.floor(k/120)%yawCases.length],sy=Math.sin(yaw),cy=Math.cos(yaw);
    const right=cy*x+sy*z,forward=-sy*x+cy*z;
    const t=performance.now();
    if(i){const [dx,dz]=h.viewDirection(yaw,right,forward);p=h.step(dx,-dz,run);}else p=h.step(x,z,run);
    times.push((performance.now()-t)*1000);
    for(let j=0;j<13;j++)buf.writeDoubleLE(p[j],j*8);hash.update(buf);
    counts.ground+=p[8];counts.swim+=p[10];counts.slide+=p[11];counts.mantle+=+(p[12]===1);counts.climb+=+(p[12]===2);
   }
   const digest=hash.digest('hex'),finalSave=h.save();
   if(!expected){expected=digest;expectedSave=finalSave;states=counts;}
   assert.equal(digest,expected,c.name+' '+i+' '+rep+' state hash diverged');
   assert.equal(finalSave,expectedSave,c.name+' '+i+' '+rep+' final canonical save diverged');
   if(rep>=0){all[i].push(...times);batch[i].push(stats(times).mean);}
  }
 }
 if(c.required)assert(states[c.required]>0,c.name+' did not exercise '+c.required);
 const record={name:c.name,mode:c.mode,faces:JSON.parse(readFileSync(dirs[1]+'/generated/'+c.mode+'/scene.json')).faces.length,ticks:moves.length,rounds:5,states,hash:expected,old:stats(all[0]),current:stats(all[1]),batchMeans:batch};
 console.log('PACKED_INPUT_PERF '+JSON.stringify(record));
 }finally{hs.forEach(h=>h.close());}
}
console.log('PASS packed input routes and canonical save equality');

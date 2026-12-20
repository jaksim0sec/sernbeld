import {sceneHeader} from '../../content/worlds/scene-header.mjs';
// Exercise the actual original traversal scheduler at its unmodified 384
// query limit. A dense registered boundary is not a synthetic cache API:
// each entry must search real triangles, reject missing footholds, and
// eventually select the final valid low ledge. No motion or pose changes
// are introduced during the direct planner attempt so exact memo reuse
// can be distinguished from repeated fresh searches.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createOriginalWorld} from './original-world.mjs';
const dump={terrain:{x:-20000,z:-20000,cell:20000,nx:3,nz:3,heights:Array(9).fill(0)},boxes:[],patches:[],water:[],faces:[]};
const tri=(source,a,b,c)=>dump.faces.push([source,1,1,...a,...b,...c]);
for(let id=1;id<=7;id++){
 tri(id,[550,0,4000],[550,0,8000],[550,800,4000]);
 tri(id,[550,800,4000],[550,0,8000],[550,800,8000]);
}
tri(7,[550,800,4000],[550,800,8000],[3200,800,4000]);
tri(7,[3200,800,4000],[550,800,8000],[3200,800,8000]);
const w=createOriginalWorld(dump,{authoredTraversal:true}),{env}=w;
assert.equal(env.TRAVERSE_QUERY_LIMIT,384);
const p=w.player(.12,null,6);
const signature=a=>a&&({kind:a.kind,source:a.surface.meshId,to:a.to.toArray(),hands:a.hands.map(h=>h.point.toArray())});
const direct=env.traversalStart(p,1,0,true);
assert(direct&&direct.kind==='mantle'&&direct.surface.meshId==='mesh:7','late eligible ledge must be reachable in the unrestricted original planner');
const start=p.pos.toArray(),trace=[];
let action=null;
for(let i=0;i<32&&!action;i++){
 p.simTime=(i+1)/60;
 const before=p.traversalSearchStats?.queries??0;
 action=env.traversalAttempt(p,'auto',1,0,null,()=>env.traversalStart(p,1,0,true));
 const stats=p.traversalSearchStats;
 trace.push({tick:i+1,queries:stats.queries-before,pending:!!p.traversalSearch?.pending,hits:stats.hits});
 assert(stats.queries-before<=384,'source exceeded its query budget');
 assert.deepEqual(p.pos.toArray(),start,'planning moved the player before commitment');
 if(!action)assert(p.traversalSearch?.pending,'dense eligible planner must defer, not discard the valid later offer');
}
assert(action&&trace.length>1,'default query budget did not exercise a resumed acceptance');
assert.deepEqual(signature(action),signature(direct),'resumed planner selected different action/anchors');
assert(p.traversalSearchStats.deferred>0&&p.traversalSearchStats.hits>0);
assert.equal(p.traversalSearch,null,'accepted work remained cached');
const changed=w.player(.12,null,6);
changed.simTime=1/60;
assert.equal(env.traversalAttempt(changed,'auto',1,0,null,()=>env.traversalStart(changed,1,0,true)),null);
const pending=changed.traversalSearch;assert(pending?.pending);
changed.simTime=2/60;
assert.equal(env.traversalAttempt(changed,'auto',-1,0,null,()=>env.traversalStart(changed,-1,0,true)),null);
assert.notEqual(changed.traversalSearch,pending,'direction change reused pending evidence');
assert(!changed.traversalSearch?.pending&&changed.traversalSearch?.failedUntil>changed.simTime);
const prior=changed.traversalSearchStats.queries,skips=changed.traversalSearchStats.failedSkips;
changed.simTime=3/60;
assert.equal(env.traversalAttempt(changed,'auto',-1,0,null,()=>env.traversalStart(changed,-1,0,true)),null);
assert.equal(changed.traversalSearchStats.queries,prior);
assert.equal(changed.traversalSearchStats.failedSkips,skips+1);
console.log('SOURCE_TRAVERSAL_BUDGET_RESULT '+JSON.stringify({limit:env.TRAVERSE_QUERY_LIMIT,trace,action:signature(action),stats:p.traversalSearchStats,directionInvalidation:true,failureCooldown:true}));

// Separate integrated baseline: do not imply the current unbounded C++
// implementation passed the source scheduler gate. Keep the diagnostic
// reproducible and turn on its strict acceptance gate with the actual port.
const probe=process.argv[2];
if(probe){
 const dir=mkdtempSync(join(tmpdir(),'sb-budget-'));
 try{
  const scene=join(dir,'scene.txt');
  writeFileSync(scene,[sceneHeader('b'.repeat(64),64,0),'-20000 -20000 20000 3 3','0 0 0 0 0 0 0 0 0','0','120 6000 0 0',String(dump.faces.length),...dump.faces.map(f=>f.join(' '))].join('\n')+'\n');
  const p=w.player(.12,null,6),start=p.pos.toArray(),n=180;
  const moves=Array.from({length:n},(_,i)=>[i<150?1:0,0,0,0]);
  const cpp=JSON.parse(execFileSync(probe,[scene],{input:'V '+start.join(' ')+' '+(+p.onGround)+' '+n+' '+moves.map(m=>m.join(' ')).join(' ')+'\n',encoding:'utf8',maxBuffer:128*1024*1024}));
  assert.equal(cpp.length,n);
  assert(cpp.every(t=>t.search.queries<=384&&t.search.memo<=4096),'C++ exceeded budget or memo cap');
  const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
  const actionKind=a=>({mantle:1,latch:2,climb:3,crest:4}[a.kind]);
  let first=null,firstJS=null,firstCPP=null,maxRoot=0;
  const deferrals=[];
  for(const [i,m] of moves.entries()){
   const before=p.traversalSearchStats?.deferred??0;
   p.advance(1/60,w.input(m[0],m[1],false,false),[]);
   const a=p.traversal,b=cpp[i].action,root=p.pos.toArray(),err=distance(root,cpp[i].root);
   const js=a?.surface.meshId?{kind:actionKind(a),source:Number(a.surface.meshId.split(':')[1]),to:a.to.toArray(),holds:[...(a.hands??[]),...(a.feet??[])].map(h=>h?h.point.toArray():null)}:null;
   if(js&&firstJS===null)firstJS=i;
   if(b&&firstCPP===null)firstCPP=i;
   if((p.traversalSearchStats?.deferred??0)>before)deferrals.push({tick:i,root,pending:!!p.traversalSearch?.pending});
   maxRoot=Math.max(maxRoot,err);
   const same=(!js&&!b)||(js&&b&&js.kind===b.kind&&js.source===b.source&&distance(js.to,b.to)<=.002&&js.holds.every((h,k)=>!h||(b.holds[k]&&distance(h,b.holds[k])<=.002)));
   if(!first&&(!same||err>.002||+p.onGround!==cpp[i].ground))first={tick:i,err,js,cpp:b,rootJS:root,rootCPP:cpp[i].root,groundJS:+p.onGround,groundCPP:cpp[i].ground};
  }
  const result={firstJS,firstCPP,deferrals,sourceStats:p.traversalSearchStats,cppSearch:cpp.slice(0,12).map((t,i)=>({tick:i,...t.search})),maxRoot,first,gate:first?'OPEN_MISMATCH':'MATCH'};
  console.log('TRAVERSAL_BUDGET_INTEGRATED_BASELINE '+JSON.stringify(result));
  assert(deferrals.length>0,'integrated fixture did not exercise original deferral');
  assert(!first&&firstJS!==null,'integrated budget parity incomplete');
  assert.equal(cpp.filter((t,i)=>t.search.pending).length,deferrals.length,'deferred tick count differs from source');
  assert(cpp.some(t=>t.search.hits>0),'C++ did not reuse search evidence');
 }finally{rmSync(dir,{recursive:true,force:true});}
}

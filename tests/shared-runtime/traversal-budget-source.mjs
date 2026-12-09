// Exercise the actual original traversal scheduler at its unmodified 384
// query limit. A dense registered boundary is not a synthetic cache API:
// each entry must search real triangles, reject missing footholds, and
// eventually select the final valid low ledge. No motion or pose changes
// are introduced during the direct planner attempt so exact memo reuse
// can be distinguished from repeated fresh searches.
import assert from 'node:assert/strict';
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

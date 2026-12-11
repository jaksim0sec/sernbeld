// Reproduce the user-reported approach failure against the actual packaged v5.
// Default is a required acceptance check; --diagnose records observed paths
// without blessing failure. Never infer production stair success from render.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {openAuthority} from '../../platform/web/host.mjs';
import factory from '../../native/shared-runtime/build/authority-wasm/authority_preview.mjs';
const root=resolve(process.env.SB_PACKED_ROOT??'native/shared-runtime/build/authority-preview-web/generated');
const read=p=>readFileSync(resolve(root,p)),scene=read('region-outer/scene.txt').toString(),meta=JSON.parse(read('region-outer/scene.json')),glb=read('town/world.glb');
const [bx,by,bz]=meta.building.position,yaw=meta.building.yaw,dx=Math.sin(yaw),dz=Math.cos(yaw),cx=Math.cos(yaw);
const localZ=p=>(p[0]-bx)*dx+(p[2]-bz)*dz;
const open=s=>openAuthority(factory,s,glb,{secret:[91,0]});
const results=[];
const oldRows=scene.split('\n'),wi=oldRows.findIndex(r=>r.startsWith('SBWALKBOX1 '));
assert(wi>0);const [,oldId,count]=oldRows[wi].split(' ');assert.equal(oldId,meta.walkBoxes.previousIdentity);
oldRows.splice(wi,1+Number(count));oldRows[0]=oldRows[0].replace(meta.identity,oldId);
const previousScene=oldRows.join('\n');
const previous=await open(previousScene);let previousSave;
try{for(let i=0;i<30;i++)previous.step(1,0);for(let i=0;i<90;i++)previous.step(0,0);previousSave=previous.save();}finally{previous.close();}
const migrated=await open(scene);
try{assert(migrated.restore(previousSave));assert.equal(migrated.save(),previousSave.replace(oldId,meta.identity));assert(migrated.restore(migrated.save()));}finally{migrated.close();}
console.log('PASS explicit v5 predecessor canonical migration');
for(const lateral of [0,-.8,.8]){
 const x=bx+dx*8+cx*lateral,z=bz+dz*8-dx*lateral,rows=scene.split('\n');
 rows[4+meta.water.length]=[Math.round(x*1000),Math.round(z*1000),0,1].join(' ');
 const h=await open(rows.join('\n'));let start,end,fixture,trace=[];
 try{
  for(let i=0;i<120;i++)h.step(0,0);
  // A committed real move is necessary for canonical delta restore.
  for(let i=0;i<6;i++)h.step(-dx*.2,dz*.2);
  for(let i=0;i<120;i++)h.step(0,0);
  start=h.state();assert(start[8]&&!start[10]);fixture=h.save();
 }finally{h.close();}
 const canonical=await open(scene);
 try{
  assert(canonical.restore(fixture));assert.deepEqual(canonical.state(),start);assert.equal(canonical.save(),fixture);
  let arrived=false;
  for(let i=0;i<180;i++){
   end=canonical.step(-dx,dz);if(i%10===0)trace.push([i,localZ(end),end[1],end[8],end[12]]);
   if(localZ(end)<3.1&&end[1]>=by+.25&&end[8]&&!end[10]&&!end[12]){arrived=true;break;}
  }
  let descended=false;
  if(arrived){const checkpoint=canonical.save(),p=canonical.state();assert(canonical.restore(checkpoint));assert.deepEqual(canonical.state(),p);assert.equal(canonical.save(),checkpoint);
   for(let i=0;i<180;i++){end=canonical.step(dx,-dz);if(localZ(end)>7.7&&end[8]&&!end[10]&&!end[12]){descended=true;break;}}
  }
  results.push({lateral,arrived,descended,start,end,localZ:localZ(end),trace});
 }finally{canonical.close();}
}
console.log('SMITHY_APPROACH_TRAVERSAL',JSON.stringify(results));
// All authored stair runs: use the exact immutable packaged scene and
// canonical, verified test saves. Avoid reparsing the full region 336 times.
// The fixture changes only initial position, never the solver or geometry.
const runs=[],boxes=new Map(meta.walkBoxes.boxes.map(b=>[b.id,b])),props=(meta.walkBoxes.approachProps??[]).map(id=>boxes.get(id));
assert(props.length>0&&props.every(Boolean),'Missing source approach props');
const [ox,oz,cell,nx,nz]=scene.split('\n',3)[1].split(' ').map(Number),heights=Int32Array.from(scene.split('\n',3)[2].split(' '),Number);
assert.equal(heights.length,nx*nz);
const round=v=>v<0?-Math.round(-v):Math.round(v);
function terrain(x,z){const u=(x*1000-ox)/cell,v=(z*1000-oz)/cell,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=j*nx+i;return (a+b<=1?heights[k]+a*(heights[k+1]-heights[k])+b*(heights[k+nx]-heights[k]):heights[k+nx+1]+(1-a)*(heights[k+nx]-heights[k+nx+1])+(1-b)*(heights[k+1]-heights[k+nx+1]))/1000;}
const diskGap=(b,x,z)=>{const dx=x-b.x,dz=z-b.z;return Math.hypot(Math.max(0,Math.abs(dx*b.c-dz*b.s)-b.hx),Math.max(0,Math.abs(dx*b.s+dz*b.c)-b.hz));};
const overlapping=(x,y,z)=>props.filter(b=>diskGap(b,x,z)<.348&&b.top>y+.002&&b.bottom<y+1.718).map(b=>b.id);
const h=await open(scene);
try{
 for(let i=0;i<6;i++)h.step(.2,0);for(let i=0;i<120;i++)h.step(0,0);
 const template=h.save().split('\n');assert.equal(template[1],'1');assert.equal(template[3],'0');assert(template[7].startsWith('SBMOTION1 '));
 function fixture(x,z){
  x=round(x*1000)/1000;z=round(z*1000)/1000;const y=terrain(x,z),pos=[x,y,z].map(v=>round(v*1e6));
  const rows=template.slice(),e=rows[2].split(' '),m=rows[4].split(' ');
  e.splice(5,3,...pos.map(v=>String(round(v/1000))));rows[2]=e.join(' ');
  m.splice(0,3,...pos.map(String));m[8]='0';rows[4]=m.join(' ');rows.splice(7,1);
  const save=rows.join('\n');assert(h.restore(save));assert.equal(h.save(),save);
  for(let i=0;i<120;i++)h.step(0,0);const p=h.state();assert(p[8]&&!p[10]&&!p[11]&&!p[12]&&Math.hypot(p[0]-x,p[2]-z)<.02,'Invalid grounded test fixture');
  return p;
 }
 for(const run of meta.walkBoxes.runs.filter(r=>r.id!=='smithy_01-asset-approach')){
  const top=boxes.get(run.steps[0]),entry=boxes.get(run.entry);assert(top&&entry);
  const u=entry.s,v=entry.c,side=[v,-u],used=new Set(),startDistance=entry.hz+.85;
  const spawn=lane=>[round((entry.x+u*startDistance+side[0]*entry.hx*lane)*1000)/1000,round((entry.z+v*startDistance+side[1]*entry.hx*lane)*1000)/1000];
  for(const requestedLane of [0,-.25,.25]){
   let lane=requestedLane,[x,z]=spawn(lane),obstacles=overlapping(x,terrain(x,z),z);
   // An authored stool occupies the restaurant's center test spawn. It is
   // not legal to initialize the player's body inside solid furniture.
   // Choose a distinct unobstructed lane in the same physical staircase;
   // keep the route count and actual ascent/descent requirements unchanged.
   if(obstacles.length){
    const alternative=[-.4,.4,-.5,.5].find(q=>!used.has(q)&&Math.abs(q*entry.hx)<top.hx&&(()=>{const [X,Z]=spawn(q);return overlapping(X,terrain(X,Z),Z).length===0;})());
    assert(alternative!==undefined,'No legal alternate stair spawn '+run.id+' '+obstacles.join(','));
    lane=alternative;[x,z]=spawn(lane);
   }
   assert(!used.has(lane));used.add(lane);
   const a=fixture(x,z);let b=a,up=false,down=false,ordinary=true;
   const forward=(p,t)=>(p[0]-t.x)*u+(p[2]-t.z)*v;
   const tick=(x,z)=>{const p=h.step(x,z);ordinary&&=!p[10]&&!p[11]&&!p[12];return p;};
   for(let i=0;i<240;i++){
    b=tick(-u,v);
    // Real top-tread depth and original disk-support footprint, not an
    // arbitrary .12m center cutoff or a different elevated prop.
    if(Math.abs(forward(b,top))<=top.hz+.002&&diskGap(top,b[0],b[2])<.348&&Math.abs(b[1]-top.top)<=.01&&b[8]&&ordinary){up=true;break;}
   }
   const summit=b;
   if(up){
    const checkpoint=h.save();assert(h.restore(checkpoint));assert.deepEqual(h.state(),summit);assert.equal(h.save(),checkpoint);
    for(let i=0;i<240;i++){b=tick(u,-v);if(forward(b,entry)>=startDistance-.15&&b[1]<=entry.top+.002&&b[8]&&ordinary){down=true;break;}}
   }
   runs.push({run:run.id,requestedLane,lane,obstacles,up,down,ordinary,start:a,summit,end:b});
  }
 }
}finally{h.close();}
console.log('AUTHORED_STAIR_RUNS',JSON.stringify({runs:meta.walkBoxes.runs.length-1,lanes:runs.length,passed:runs.filter(r=>r.up&&r.down&&r.ordinary).length,adjusted:runs.filter(r=>r.requestedLane!==r.lane),failed:runs.filter(r=>!r.up||!r.down||!r.ordinary)}));
assert.equal(runs.length,(meta.walkBoxes.runs.length-1)*3);
if(!process.argv.includes('--diagnose'))assert(runs.every(r=>r.up&&r.down&&r.ordinary),'All source stair runs must support ordinary ascent and descent');
if(!process.argv.includes('--diagnose'))assert(results.every(r=>r.arrived&&r.descended),'All three actual smithy approach lanes must reach the upper entrance by ordinary walking, without jump or climb');

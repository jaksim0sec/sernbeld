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
const baseScene=readFileSync(resolve(root,'../../authority-content/region/outer-scene.txt'),'utf8');
assert(scene.startsWith(baseScene.replace('SBSCENE16 '+meta.regionIdentity,'SBSCENE16 '+meta.identity).replace(' outer 1 1 0 0\n',' outer 1 1 1 0\n')));
const oldRows=baseScene.split('\n'),wi=oldRows.findIndex(r=>r.startsWith('SBWALKBOX1 '));
assert(wi>0);const [,oldId,count]=oldRows[wi].split(' ');assert.equal(oldId,meta.walkBoxes.previousIdentity);
oldRows.splice(wi,1+Number(count));oldRows[0]=oldRows[0].replace(meta.regionIdentity,oldId);
const previousScene=oldRows.join('\n');
const previous=await open(previousScene);let previousSave;
try{for(let i=0;i<30;i++)previous.step(1,0);for(let i=0;i<90;i++)previous.step(0,0);previousSave=previous.save();}finally{previous.close();}
const migrated=await open(baseScene);
try{assert(migrated.restore(previousSave));assert.equal(migrated.save(),previousSave.replace(oldId,meta.regionIdentity));assert(migrated.restore(migrated.save()));}finally{migrated.close();}
console.log('PASS explicit v5 predecessor canonical migration');
// Actual active analytic traversal saves from the predecessor's original
// west-gate pillar. Preserve the action and feature identifiers, not just
// the serialized player position.
const hp=oldRows.findIndex(r=>r.startsWith('SBHPRIM1 '));
const [source,kind,px,pz,hx,hz,pc,ps]=oldRows[hp+1].split(' ').map(Number);
assert.equal(source,800000);assert.equal(kind,0);
for(const sign of [-1,1]){
 const x=px+sign*ps*(hz+1),z=pz+sign*pc*(hz+1),rows=oldRows.slice();
 rows[4+meta.water.length]=[Math.round(x*1000),Math.round(z*1000),0,1].join(' ');
 const h=await open(rows.join('\n'));let saved;
 try{
  for(let i=0;i<120;i++)h.step(0,0);
  for(let i=0;i<180;i++){h.step(-sign*ps,sign*pc,false,i===24);if(h.poseAction()?.[0]){saved=h.save();break;}}
  assert(saved?.includes('SBTRAVERSE1'),'No actual predecessor active action');
 }finally{h.close();}
 const a=await open(previousScene),b=await open(baseScene),world=await open(scene);
 try{
  assert(a.restore(saved));assert.equal(a.save(),saved);assert(b.restore(saved));assert.equal(b.save(),saved.replace(oldId,meta.regionIdentity));
  assert(world.restore(saved));assert.deepEqual(world.state(),a.state());assert.deepEqual(world.poseAction(),a.poseAction());
  assert(world.restore(world.save()));assert(world.encounter());
  assert.deepEqual(a.state(),b.state());assert.deepEqual(a.poseAction(),b.poseAction());
  assert(a.poseAction()[71]>=1073741824,'Original analytic feature must be active');
  for(let i=0;i<120;i++){assert.deepEqual(a.step(-sign*ps,sign*pc),b.step(-sign*ps,sign*pc));assert.deepEqual(a.poseAction(),b.poseAction());assert.deepEqual(world.step(-sign*ps,sign*pc),a.state());assert.deepEqual(world.poseAction(),a.poseAction());}
  console.log('PASS predecessor actual active traversal migration and 120-tick replay',JSON.stringify({source,sign}));
 }finally{a.close();b.close();world.close();}
}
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
// All authored runs, three distinct physically legal approaches each.
// Record every rejected candidate. Return to actual exterior ground, not
// merely a lower numerical Y or an arbitrary point on a neighboring stair.
const runs=[],boxes=new Map(meta.walkBoxes.boxes.map(b=>[b.id,b])),solids=[...boxes.values()];
assert(meta.walkBoxes.approachProps.length===12&&meta.walkBoxes.approachProps.every(id=>boxes.has(id)));
const [ox,oz,cell,nx,nz]=scene.split('\n',3)[1].split(' ').map(Number),heights=Int32Array.from(scene.split('\n',3)[2].split(' '),Number);
assert.equal(heights.length,nx*nz);
const round=v=>v<0?-Math.round(-v):Math.round(v);
function terrain(x,z){const u=(x*1000-ox)/cell,v=(z*1000-oz)/cell,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=j*nx+i;return (a+b<=1?heights[k]+a*(heights[k+1]-heights[k])+b*(heights[k+nx]-heights[k]):heights[k+nx+1]+(1-a)*(heights[k+nx]-heights[k+nx+1])+(1-b)*(heights[k+nx]-heights[k+nx+1]))/1000;}
const diskGap=(b,x,z)=>{const dx=x-b.x,dz=z-b.z;return Math.hypot(Math.max(0,Math.abs(dx*b.c-dz*b.s)-b.hx),Math.max(0,Math.abs(dx*b.s+dz*b.c)-b.hz));};
const overlapping=(x,y,z)=>solids.filter(b=>diskGap(b,x,z)<.348&&b.top>y+.002&&b.bottom<y+1.718).map(b=>b.id);
const h=await open(scene);
try{
 for(let i=0;i<6;i++)h.step(.2,0);for(let i=0;i<120;i++)h.step(0,0);
 const template=h.save().split('\n');assert.equal(template[1],'1');assert.equal(template[3],'0');assert(template[7].startsWith('SBMOTION1 '));
 function fixture(x,z){
  x=round(x*1000)/1000;z=round(z*1000)/1000;
  const ground=terrain(x,z),y=ground+.04,pos=[x,y,z].map(v=>round(v*1e6));
  // Never initialize a body below its supporting terrain due to micro
  // rounding; settle normally from above, without artificial movement.
  if(overlapping(x,y,z).length)return null;
  const rows=template.slice(),e=rows[2].split(' '),m=rows[4].split(' ');
  e.splice(5,3,...pos.map(v=>String(round(v/1000))));rows[2]=e.join(' ');
  m.splice(0,3,...pos.map(String));m[8]='0';rows[4]=m.join(' ');rows.splice(7,1);
  const save=rows.join('\n');assert(h.restore(save));assert.equal(h.save(),save);
  for(let i=0;i<120;i++)h.step(0,0);const p=h.state();
  return p[8]&&!p[10]&&!p[11]&&!p[12]&&!h.poseAction()&&Math.hypot(p[0]-x,p[2]-z)<.02&&Math.abs(p[1]-ground)<.015&&!overlapping(p[0],p[1],p[2]).length?p:null;
 }
 for(const run of meta.walkBoxes.runs.filter(r=>r.id!=='smithy_01-asset-approach')){
  const top=boxes.get(run.steps[0]),entry=boxes.get(run.entry);assert(top&&entry);
  const u=entry.s,v=entry.c,used=new Set();
  for(const requestedLane of [0,-.25,.25]){
   const lanes=[...new Set([requestedLane,-.4,.4,-.5,.5,-.6,.6,-.7,.7,-.8,.8,-.9,.9,-1,1,-.25,0,.25])];
   let accepted=null;const rejected=[];
   candidates:for(const distance of [.85,1.05,1.25,1.45,.65,.45])for(const lane of lanes){
    if(used.has(lane)||Math.abs(lane*entry.hx)>top.hx+.348)continue;
    const d=entry.hz+distance,x=entry.x+u*d+v*entry.hx*lane,z=entry.z+v*d-u*entry.hx*lane,a=fixture(x,z);
    if(!a){rejected.push({lane,distance,reason:'invalid grounded start'});continue;}
    let b=a,up=false,down=false,ordinary=true;
    const step=(x,z)=>{const p=h.step(x,z);ordinary&&=!p[10]&&!p[11]&&!p[12]&&!h.poseAction();return p;};
    for(let i=0;i<240;i++){
     b=step(-u,v);if(!ordinary)break;
     if(Math.abs((b[0]-top.x)*u+(b[2]-top.z)*v)<=top.hz+.002&&diskGap(top,b[0],b[2])<.348&&Math.abs(b[1]-top.top)<=.01&&b[8]){up=true;break;}
    }
    const summit=b;
    if(up){
     const checkpoint=h.save();assert(h.restore(checkpoint));assert.deepEqual(h.state(),summit);assert.equal(h.save(),checkpoint);
     // Reverse toward the exact legal starting point. Correct lateral
     // displacement from real contact rather than blindly walking into
     // another authored building or an opposing staircase.
     for(let i=0;i<240;i++){
      const dx=a[0]-b[0],dz=a[2]-b[2],len=Math.max(.05,Math.hypot(dx,dz));b=step(dx/len,-dz/len);
      if(!ordinary)break;
      if(Math.hypot(b[0]-a[0],b[2]-a[2])<.16&&b[8]&&Math.abs(b[1]-terrain(b[0],b[2]))<.015&&!overlapping(b[0],b[1],b[2]).length){down=true;break;}
     }
    }
    if(up&&down&&ordinary){used.add(lane);accepted={lane,distance,start:a,summit,end:b};break candidates;}
    rejected.push({lane,distance,reason:!ordinary?'nonwalking':!up?'ascent':'descent',end:b});
   }
   runs.push({run:run.id,requestedLane,accepted,rejected});
  }
 }
}finally{h.close();}
console.log('AUTHORED_STAIR_RUNS',JSON.stringify({runs:meta.walkBoxes.runs.length-1,lanes:runs.length,passed:runs.filter(r=>r.accepted).length,adjusted:runs.filter(r=>r.rejected.length),failed:runs.filter(r=>!r.accepted)}));
assert.equal(runs.length,336);
if(!process.argv.includes('--diagnose'))assert(runs.every(r=>r.accepted),'All 336 additional authored stair approaches must support ordinary ascent and descent');
if(!process.argv.includes('--diagnose'))assert(results.every(r=>r.arrived&&r.descended),'All three actual smithy approach lanes must reach the upper entrance by ordinary walking, without jump or climb');

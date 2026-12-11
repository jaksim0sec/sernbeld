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
if(!process.argv.includes('--diagnose'))assert(results.every(r=>r.arrived&&r.descended),'All three actual smithy approach lanes must reach the upper entrance by ordinary walking, without jump or climb');

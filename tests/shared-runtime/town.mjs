import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import factory from '../../native/shared-runtime/build/authority-wasm/authority_preview.mjs';
import {openAuthority} from '../../platform/web/host.mjs';
const dir=new URL('../../native/shared-runtime/build/authority-content/town/',import.meta.url),read=p=>readFileSync(new URL(p,dir));
const data=JSON.parse(read('scene.json')),room=JSON.parse(read('interior.json'));assert(room.nodeIndices.length>0);assert.equal(data.catalog.length,121);assert.equal(data.residents.length,35);assert.equal(data.targets.filter(t=>t.kind===4).length,35);assert.equal(new Set(data.targets.map(t=>t.identity)).size,data.targets.length);assert.equal(data.version,12);assert(data.renderedPlots.length===121&&data.renderChunks.length>7);assert.deepEqual(new Set(data.renderedPlots),new Set(data.catalog.map(b=>b.id)));assert(data.nx>128&&data.heights.length===data.nx*data.nz);assert(data.nx*data.nz<=65536);assert.equal(data.schedules.length,35);
for(const id of ['starter-herbalist-01','starter-tailor-01','starter-cook-01']){const t=data.targets.find(t=>t.identity===id);assert(t);const s=data.schedules.find(s=>s.id===t.id);assert(s&&s.events.length>=4&&s.events.some(e=>e.mode===2)&&s.events.some(e=>e.mode===0));}
// Exact original route length and departure budget match the native parser.
for(const s of data.schedules){
 assert.equal(s.events[0].minute,0);
 for(const [i,e] of s.events.entries()){
  const length=e.route.slice(1).reduce((sum,p,k)=>sum+Math.round(Math.hypot(p[0]-e.route[k][0],p[2]-e.route[k][2])),0);
  const next=s.events[i+1]?.minute??1440;
  assert.equal(e.distanceMm,length);assert(e.minute<=e.sourceMinute&&e.minute>=0&&next>e.minute);
  assert(length<=(next-e.minute)*2250,JSON.stringify({id:s.identity,e,next,length}));
  assert(e.minute===Math.min(e.sourceMinute,next-Math.max(1,Math.ceil(length/2250))),'Only minimal early departure allowed');
 }
}
const host=await openAuthority(factory,read('scene.txt').toString(),read('world.glb'),{secret:[91,0]});
try{
 assert.equal(host.interact(data.targets[0].id),null,'remote interaction rejected');
 assert.equal(host.interact(99999),null,'unknown target rejected');assert.equal(host.targets().length,data.targets.length);
 const start=host.state(),save=host.save();assert.equal(host.interior(room),0);
 assert(host.chunk([start[0]-1,start[2]-1,start[0]+1,start[2]+1]));assert(!host.chunk([start[0]+200,start[2]+200,start[0]+210,start[2]+210]));
 assert.equal(host.save(),save,'render residency must not affect logical state');
 for(const chunk of data.renderChunks){assert(chunk.bytes<=32*1024*1024&&chunk.triangles>0);const b=read(chunk.file);assert.equal(b.length,chunk.bytes);}
 assert(data.faces.length>1000,'full source collision data missing');for(let i=0;i<120;i++)host.step(1,0);
 assert(host.state()[0]>start[0]+2);assert(host.restore(save));assert.deepEqual(host.state(),start);
 // The actual authored points are exercised through the same scene
 // authority from a content-derived spawn (not a debug teleport command).
 for(const t of data.targets){
   const row=host.targets().find(r=>r.id===t.id);if(!row.visible)continue;
   const lines=read('scene.txt').toString().split('\n');
   const spawnLine=4+data.water.length; // header/grid/heights/water count + water rows
   assert.equal(lines[spawnLine].trim().split(/\s+/).length,4);
   lines[spawnLine]=[Math.round(row.position[0]*1000),Math.round(row.position[2]*1000),0,1].join(' ');
   const at=await openAuthority(factory,lines.join('\n'),read('world.glb'),{secret:[91,0]});
   try{const before=at.save();assert(at.nearby()>0);const result=at.interact(t.id);assert(result?.includes(t.name)&&result.includes(t.line),JSON.stringify({t,result}));assert.equal(at.save(),before,'read-only dialogue must not mutate save');}finally{at.close();}
 }
 // Restore to the original 20:00 schedule boundary by editing the clock
 // of an otherwise canonical empty-town test save; no runtime debug API.
 const late=save.replace(/^(SBSAVE6 \S+ \d+ \d+) \d+ /,'$1 '+(12*60*60)+' ');
 assert(host.restore(late));const first=host.targets();
 const guild=first.find(t=>t.id===data.targets.find(t=>t.identity==='starter-guild-01').id);
 assert(guild.mode===3||guild.mode===1);
 for(let i=0;i<600;i++)host.step(0,0);
 const after=host.targets().find(t=>t.id===guild.id);
 assert(Math.hypot(after.position[0]-guild.position[0],after.position[2]-guild.position[2])>.1||after.mode!==guild.mode);
 const later=host.save(),snapshot=host.targets();assert(host.restore(later));assert.deepEqual(host.targets(),snapshot);
 console.log('PASS original resident schedule transition and deterministic restore',JSON.stringify({guild,after}));
 // Read-only interior query uses actual rotated smithy room, independent
 // of mesh upload and unchanged collision geometry.
 const lines=read('scene.txt').toString().split('\n'),spawnLine=4+data.water.length;
 const [cx,cy,cz]=room.position;
 lines[spawnLine]=[Math.round(cx*1000),Math.round(cz*1000),0,1].join(' ');
 const inside=await openAuthority(factory,lines.join('\n'),read('world.glb'),{secret:[91,0]});
 try{const before=inside.save();assert(inside.interior(room)>0);assert.equal(inside.save(),before);}finally{inside.close();}
 // Regression: moved player from a content-derived test spawn must survive
 // loading into the unmodified scene, not only the same test session.
 const smith=host.targets().find(t=>t.id===data.targets.find(t=>t.identity==='starter-smith-01').id);
 const ss=read('scene.txt').toString().split('\n');
 ss[spawnLine]=[Math.round(smith.position[0]*1000),Math.round(smith.position[2]*1000),0,1].join(' ');
 const relocated=await openAuthority(factory,ss.join('\n'),read('world.glb'),{secret:[91,0]});
 try{relocated.step(.3,0);for(let i=0;i<60;i++)relocated.step(0,0);const saved=relocated.save();
 assert(host.restore(saved));assert.deepEqual(host.state(),relocated.state());}finally{relocated.close();}
 console.log('PASS original V10 interior residency query, detail nodes',room.nodeIndices.length);
 console.log('PASS complete town catalog and 35 original resident daily schedules, movement, range-checked dialogue and save');
}finally{host.close();}

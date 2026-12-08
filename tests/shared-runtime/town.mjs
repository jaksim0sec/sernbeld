import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import factory from '../../native/shared-runtime/build/authority-wasm/authority_preview.mjs';
import {openAuthority} from '../../platform/web/host.mjs';
const dir=new URL('../../native/shared-runtime/build/authority-content/town/',import.meta.url),read=p=>readFileSync(new URL(p,dir));
const data=JSON.parse(read('scene.json'));assert.equal(data.catalog.length,121);assert.equal(data.residents.length,35);assert.equal(data.targets.length,8);
const host=await openAuthority(factory,read('scene.txt').toString(),read('world.glb'),{secret:[91,0]});
try{
 assert.equal(host.interact(data.targets[0].id),null,'remote interaction rejected');
 assert.equal(host.interact(99999),null,'unknown target rejected');assert.equal(host.targets().length,8);
 const start=host.state(),save=host.save();for(let i=0;i<120;i++)host.step(1,0);
 assert(host.state()[0]>start[0]+2);assert(host.restore(save));assert.deepEqual(host.state(),start);
 // The actual authored points are exercised through the same scene
 // authority from a content-derived spawn (not a debug teleport command).
 for(const t of data.targets){
   const lines=read('scene.txt').toString().split('\n');
   const spawnLine=4+data.water.length; // header/grid/heights/water count + water rows
   assert.equal(lines[spawnLine].trim().split(/\s+/).length,4);
   lines[spawnLine]=[t.position[0],t.position[2],0,1].join(' ');
   const at=await openAuthority(factory,lines.join('\n'),read('world.glb'),{secret:[91,0]});
   try{const before=at.save();assert.equal(at.nearby(),t.id);const result=at.interact(t.id);assert(result?.includes(t.name)&&result.includes(t.line),JSON.stringify({t,result}));assert.equal(at.save(),before,'read-only dialogue must not mutate save');}finally{at.close();}
 }
 console.log('PASS original town catalog, four facilities/residents, movement, range-checked dialogue and save');
}finally{host.close();}

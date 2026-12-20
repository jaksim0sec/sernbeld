// Use the catalog generated for the native Ledger test in an unassisted WASM session.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import factory from '../../native/shared-runtime/build/authority-wasm/authority_preview.mjs';
import {openAuthority} from '../../platform/web/host.mjs';
const build='native/shared-runtime/build/';
const text=readFileSync(build+'authority-native/catalog.txt','utf8');
const glb=readFileSync(build+'authority-content/town/world.glb');
const {targets}=JSON.parse(readFileSync(build+'authority-content/town/scene.json'));
const catalog=JSON.parse(readFileSync('content/worlds/economy.json'));
const workshop=catalog.plans.find(plan=>plan.kind===0&&plan.peer===catalog.roles.vendor);
const actor=targets.find(target=>target.identity===workshop.actor).id;
const session=await openAuthority(factory,text,glb,{seed:[42,0],secret:[91,0]});
try{
 let restored=false,output;
 for(let tick=0;tick<86400&&!output;tick+=60){
  for(let n=0;n<60;n++)session.step(0,0);
  const {jobs,lots}=session.economy();
  if(!restored&&jobs.some(job=>job[0]===actor)){
   const checkpoint=session.save();
   assert(session.restore(checkpoint));
   assert.equal(session.save(),checkpoint);
   restored=true;
  }
  output=lots.find(lot=>lot[1]===actor&&lot[2]===8);
 }
 assert(restored&&output,'New recipe must run via the resident scheduler');
 assert.equal(output[5],17);
 assert(session.restore(session.save()));
 assert(session.economy().lots.some(lot=>lot[1]===actor&&lot[2]===8));
 console.log('PASS autonomous catalog recipe and mid-job WASM restore',output);
}finally{session.close();}

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import factory from '../../native/shared-runtime/build/authority-wasm/authority_preview.mjs';
import {openAuthority} from '../../platform/web/host.mjs';
const dir=new URL('../../native/shared-runtime/build/authority-content/',import.meta.url);
const scene=readFileSync(new URL('scene.txt',dir),'utf8'),glb=readFileSync(new URL('blacksmith.glb',dir));
// Count real module snapshot/clock calls; the host must not own simulation time.
let module,stateReads=0,tickReads=0;
const host=await openAuthority(async()=>{
  module=await factory();
  // Emscripten lazily replaces exported wrappers on first use. Observe
  // calls through a separate facade instead of mutating those exports.
  return new Proxy({}, {get(_,key){
    if(key==='_sb_state')return (...args)=>{stateReads++;return module[key](...args);};
    if(key==='_sb_command_tick')return (...args)=>{tickReads++;return module[key](...args);};
    return module[key];
  }});
},scene,glb,{secret:[91,0]});
{
 const initial=host.save(),first=host.state(),reads=stateReads,ticks=tickReads;
 assert.equal(host.interact(0),null);assert.equal(stateReads,reads);assert.equal(tickReads,ticks+1);
 const next=host.step(0,0);
 assert.equal(stateReads,reads+1);assert.equal(tickReads,ticks+2);
 assert.equal(next[3],1);assert.equal(first[3],0,'prior presentation snapshot must remain detached');
 const after=host.save();
 assert.equal(module._sb_step(1,0,0,0,0),0,'explicit stale commands must still be rejected');
 assert.equal(host.save(),after);
 assert(host.restore(initial));assert.deepEqual(host.state(),first);
 assert.equal(host.step(0,0)[3],1,'command tick must be read after restore, never cached');
 assert(host.restore(initial));assert.equal(host.save(),initial);
 // A canonical legacy checkpoint at the local ABI boundary. Preserve the
 // previous live state on rejection and admit the largest allowed tick.
 const rows=initial.split('\n'),header=rows[0].split(' ');
 assert.equal(header[0],'SBSAVE5');
 const legacy=rows.slice(0,3+Number(rows[1])+Number(rows[2+Number(rows[1])]));
 header[0]='SBSAVE1';
 const atTick=t=>[header.map((v,i)=>i===4?String(t):v).join(' '),...legacy.slice(1)].join('\n')+'\n';
 assert(host.restore(atTick(0xfffffffe)));assert.equal(host.state()[3],0xfffffffe);
 const boundary=host.save();
 assert(!host.restore(atTick(0xffffffff)));assert.equal(host.save(),boundary);
 assert(!host.restore(atTick(0x100000000)));assert.equal(host.save(),boundary);
 assert(host.restore(initial));assert.equal(host.save(),initial);
 console.log('PASS authoritative command clock and atomic bounded restore');
}
assert.deepEqual(host.state(),[0,0,6,0,0,0,0,0,1,100,0,0,0]);
assert.equal(host.gatherState(),null);
// Evaluate the pinned original source's actual input transform independently.
const source=readFileSync(new URL('../../src/gameplay/gameplay.part.js',import.meta.url),'utf8');
const original=source.match(/const sy=Math.sin\(movementYaw\),cy=Math.cos\(movementYaw\);\s*const dx=([^,;]+),dz=([^;]+);/);
assert(original,'Original movement transform missing');
const transform=new Function('movementYaw','mv','const sy=Math.sin(movementYaw),cy=Math.cos(movementYaw);return ['+original[1]+','+original[2]+'];');
let comparisons=0;
for(const yaw of [0,.56,Math.PI/4,Math.PI/2,Math.PI,-Math.PI/2,-2.9,7*Math.PI]){
 for(const x of [-1,-.43,0,.43,1])for(const y of [-1,-.27,0,.27,1]){
  const len=Math.max(1,Math.hypot(x,y)),expected=transform(yaw,{x:x/len,y:y/len});
  const actual=host.viewDirection(yaw,x,y);
  assert(Math.hypot(actual[0]-expected[0],actual[1]-expected[1])<1e-12,JSON.stringify({yaw,x,y,actual,expected}));
  assert(Math.hypot(...actual)<=1+1e-12);comparisons++;
 }
}
assert.throws(()=>host.viewDirection(NaN,1,0));
assert.throws(()=>host.viewDirection(0,3,0));
const beforeInput=host.save();
host.viewDirection(1,.4,.8);assert.equal(host.save(),beforeInput,'View mapping changed save');
for(let i=0;i<24;i++){const [x,z]=host.viewDirection(-Math.PI/2,0,1);host.step(x,-z);}
assert(host.state()[0]>.65&&Math.abs(host.state()[2]-6)<1e-6,'rotated forward must move right in world space');
assert(host.restore(beforeInput));assert.deepEqual(host.state(),[0,0,6,0,0,0,0,0,1,100,0,0,0]);
console.log('PASS source view mapping',comparisons,'vectors; rotated actual authority movement; unchanged save');
for(let i=0;i<150;i++)host.step(0,1);
const p=host.state();assert(p[2]<3&&p[2]>=1.62);assert(Math.abs(p[1]-.316)<1e-6);
const save=host.save();host.step(-1,0);assert.notDeepEqual(host.state(),p);
assert(host.restore(save));assert.deepEqual(host.state(),p);assert(!host.restore(save+'junk'));
assert.throws(()=>host.step(2,0));assert.deepEqual(host.state(),p);
assert.deepEqual(host.playerEquipment(),[]);assert.equal(host.save(),save,'Equipment view changed save');
host.close();assert.throws(()=>host.state());assert.equal(module._sb_command_tick(),-1);assert.throws(()=>host.step(0,0));
console.log('PASS WASM preview command/state/save bridge');

 // Existing explicit compatibility equipment is not an owned durable record.
 {
  const content=new URL('encounter-wand/',dir),asset=readFileSync(new URL('world.glb',content)),text=readFileSync(new URL('scene.txt',content),'utf8');
  const trial=await openAuthority(factory,text,asset,{secret:[91,0]}),saved=trial.save();
  assert.deepEqual(trial.playerEquipment(),[[1,0,'training_wand',true]]);
  assert.equal(trial.save(),saved);assert(trial.restore(saved));
  assert.deepEqual(trial.playerEquipment(),[[1,0,'training_wand',true]]);trial.close();
  console.log('PASS read-only explicit wand fixture equipment and save preservation');
 }
 {
  const content=new URL('encounter-pose-live-equipped/',dir),asset=readFileSync(new URL('world.glb',content)),text=readFileSync(new URL('scene.txt',content),'utf8');
  const trial=await openAuthority(factory,text,asset,{secret:[91,0]});
  const rows=trial.playerEquipment(),saved=trial.save();assert.equal(rows.length,1);
  assert.equal(rows[0][0],1);assert(rows[0][1]>0);assert.equal(rows[0][2],'training_sword');assert.equal(rows[0][3],false);
  assert(saved.includes('SBWEAPONS1 '));assert(trial.restore(saved));assert.equal(trial.save(),saved);assert.deepEqual(trial.playerEquipment(),rows);
  trial.close();console.log('PASS actual WASM equipped live pose source-owned record and canonical reload');
 }
 // Exercise the same sb_open memory stream used by the real browser and JNI.
 // A native ifstream-only scene test did not catch the missing seek contract.
 let sampledCheckpoint=null;
 for(const mode of ['encounter-pose','encounter-pose-full','encounter-pose-live']){
  const content=new URL(mode+'/',dir),asset=readFileSync(new URL('world.glb',content)),text=readFileSync(new URL('scene.txt',content),'utf8');
  const trial=await openAuthority(factory,text,asset,{secret:[91,0]});
  assert.equal(trial.encounterRoster().length,1);
  assert.deepEqual(trial.playerEquipment(),[],'Unarmed pose fixture must not invent equipment');
  assert.equal(trial.encounterPoseSupport(),0);
  if(mode==='encounter-pose-live'){const matrices=trial.encounterLivePose();assert(matrices?.[0]>5&&matrices.every(Number.isFinite));}
  for(let i=0;i<1200&&trial.encounter()[9]<0;i++){
   const p=trial.state(),e=trial.encounter(),dx=e[5]-p[0],dz=p[2]-e[7],len=Math.hypot(dx,dz);
   trial.step(len>1.1?dx/len:0,len>1.1?dz/len:0);
  }
  assert(trial.encounter()[9]>=0,'actual pose action admission '+mode);
  for(let i=0;i<12;i++)trial.step(0,0);
  assert(trial.encounter()[9]>=0);
  const checkpoint=trial.save(),support=trial.encounterPoseSupport(),heading=trial.encounterPoseHeading();
  assert(Number.isFinite(support)&&Math.abs(support)<=.185&&heading?.length===2);
  if(mode==='encounter-pose')assert.equal(support,0);
  const run=()=>{const rows=[];for(let i=0;i<32;i++){trial.step(0,0);rows.push([trial.save(),trial.encounterPoseSupport(),trial.encounterLivePose()]);}return rows;};
  const matrices=trial.encounterLivePose();if(mode==='encounter-pose-live')assert(matrices?.[0]>5&&matrices.every(Number.isFinite));
  const expected=run();assert(trial.restore(checkpoint));assert.deepEqual(trial.encounterLivePose(),matrices);assert.equal(trial.save(),checkpoint);
  assert.equal(trial.encounterPoseSupport(),support);assert.deepEqual(trial.encounterPoseHeading(),heading);assert.deepEqual(run(),expected);
  if(mode==='encounter-pose-full'){
   const meta=JSON.parse(readFileSync(new URL('scene.json',content),'utf8'));
   const previous=meta.sourcePoseSupport.previousFullIdentity;
   const old=checkpoint.replace(meta.identity,previous);
   assert.notEqual(old,checkpoint);assert(trial.restore(old));assert.equal(trial.save(),checkpoint);sampledCheckpoint=checkpoint;
  }
  if(mode==='encounter-pose-live'){
   assert(sampledCheckpoint&&trial.restore(sampledCheckpoint));assert.equal(trial.encounterLivePose(),null,'historical active action must keep legacy render path');
   const migrated=trial.save();assert(trial.restore(migrated));assert.equal(trial.save(),migrated);assert.equal(trial.encounterLivePose(),null);
   assert(trial.restore(checkpoint));assert.deepEqual(trial.encounterLivePose(),matrices);
  }
  trial.close();
  console.log('PASS actual WASM memory scene open / source pose checkpoint / support getter',mode);
 }

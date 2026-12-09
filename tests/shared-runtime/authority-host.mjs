import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import factory from '../../native/shared-runtime/build/authority-wasm/authority_preview.mjs';
import {openAuthority} from '../../platform/web/host.mjs';
const dir=new URL('../../native/shared-runtime/build/authority-content/',import.meta.url);
const scene=readFileSync(new URL('scene.txt',dir),'utf8'),glb=readFileSync(new URL('blacksmith.glb',dir));
const host=await openAuthority(factory,scene,glb,{secret:[91,0]});
assert.deepEqual(host.state(),[0,0,6,0,0,0,0,0,1,100,0,0,0]);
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
host.close();assert.throws(()=>host.state());
console.log('PASS WASM preview command/state/save bridge');

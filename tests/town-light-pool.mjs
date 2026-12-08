import assert from 'node:assert/strict';
import {createTownLightPool} from '../src/world/town-v14.js';
const point=(x,z=0)=>({x,z,distanceToSquared(b){return (this.x-b.x)**2+(this.z-b.z)**2}});
const lamp=(x,z=0,range=10,nightOnly=true)=>({position:point(x,z),range,nightOnly});
const a=lamp(0),b=lamp(5),c=lamp(10),d=lamp(15),e=lamp(20),f=lamp(25);
const all=[a,b,c,d,e,f],pool=createTownLightPool(4);
let now=0,prior=[];
function frame(x,night=1,candidates=all){
 now+=.05;
 const slots=pool.update(candidates,point(x),now,.05,night);
 assert.equal(slots.length,4);
 for(let i=0;i<slots.length;i++){
  const s=slots[i],p=prior[i];
  assert.ok(s.gain>=0&&s.gain<=1);
  if(p&&p.source===s.source)assert.ok(Math.abs(s.gain-p.gain)<=.05/.55+1e-8);
  // New source is never installed into a slot that was brightly lit.
  if(p&&p.source!==s.source)assert.ok(p.gain<=.05/.55+1e-8);
 }
 assert.equal(new Set(slots.filter(s=>s.source).map(s=>s.source)).size,slots.filter(s=>s.source).length);
 prior=slots.map(s=>({...s}));
 return slots;
}
for(let i=0;i<25;i++)frame(7);
const initial=prior.map(s=>s.source);
for(let i=0;i<40;i++)frame(10+(i%2?.1:-.1));
assert.deepEqual(prior.map(s=>s.source),initial);
for(let i=0;i<100;i++)frame(10+i*.2);
for(let i=0;i<25;i++)frame(30);
assert.ok(prior.some(s=>s.source===f&&s.gain>.95));
for(let i=0;i<40;i++)frame(100);
assert.ok(prior.every(s=>!s.source&&s.gain===0));
pool.reset();prior=[];
for(let i=0;i<30;i++)frame(30,0);
assert.ok(prior.every(s=>!s.source));
const forge=lamp(30,0,8,false);
for(let i=0;i<25;i++)frame(30,0,[forge]);
assert.ok(prior.some(s=>s.source===forge&&s.gain>.95));
pool.update([forge],null,now,.05,0);
assert.ok(pool.update([],null,now,.05,0).every(s=>!s.source&&s.gain===0));
console.log('PASS stable town light pool: retention, smooth replacement, fixed capacity, distance fade, day and region reset');

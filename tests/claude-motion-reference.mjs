import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createReferenceSampler,findReferenceMotions} from '../src/entities/character/claude-motion-reference.js';
const base=new URL('../assets/motions/claude-v1/',import.meta.url);
const read=name=>JSON.parse(readFileSync(new URL(name,base),'utf8'));
const manifest=read('manifest.json'), records=manifest.groups.flatMap(read);
assert.equal(records.length,124);
assert.equal(new Set(records.map(r=>r.id)).size,124);
assert.equal(findReferenceMotions(records,{category:'combat',fieldTag:'magic',weaponType:'wand'}).length,7);
assert.equal(findReferenceMotions(records,{category:'combat',fieldTag:'physical',weaponType:'wand'}).length,0);
for(const r of records){
 if(r.format==='additive-targets-v1'){assert.throws(()=>createReferenceSampler(r));continue;}
 const sample=createReferenceSampler(r,{restHipY:0});
 for(let i=0;i<=40;i++){
  const t=r.duration*i/40,a=sample(t),b=sample(t);
  assert.deepEqual(a,b);
  for(const key of Object.keys(a)){assert.notEqual(a[key],b[key]);assert.ok(a[key].every(Number.isFinite));}
 }
 if(r.seatHipWeight){assert.throws(()=>createReferenceSampler(r));const changed=createReferenceSampler(r,{restHipY:1});for(let i=0;i<r.keys.length;i++){const t=r.keys[i].t;if(r.loop&&t===r.duration)continue;assert.ok(Math.abs(changed(t,0).hip[1]-sample(t,0).hip[1]+r.seatHipWeight[i])<1e-8);}}
}
console.log('PASS: 124 source records; field/equipment filters; finite independent samples and seat adaptation');

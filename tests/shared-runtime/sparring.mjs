import assert from 'node:assert/strict';
import {createSession,skills,preset,hz} from '../../platform/web/sparring/session.mjs';
const d=await createSession(),s=d.state,cmd=d.command;
const equip=(f,slots=[preset(f)])=>cmd('equip',0,f.weapon,slots);
const fire=()=>cmd('action',0,2);
const rows=[[100,100,10,1],[100,100,15,2],[100,100,35,3],[100,8,10,4],[500,500,35,1],[100,50,12,2],[100,30,25,3],[500,30,25,1]];
for(const [m,h,v,k] of rows)assert.equal(d.classify(m,h,v),k);
assert.equal(skills.length,17);
for(const f of skills){
 d.reset();
 for(const [manaPerRepeat,repeat,ok] of [[f.minMana-1,1,0],[f.maxMana+1,1,0],[f.minMana,f.maxRepeat+1,0],[f.maxMana,1,+(f.maxMana<=60)],[f.minMana,f.maxRepeat,1]]){
  assert.equal(equip(f,[{...preset(f),manaPerRepeat,repeat}]),ok,f.id);
 }
 assert.equal(fire(),0);
 const paid=s(0).mp;assert.equal(fire(),2);assert.equal(s(0).mp,paid);
 d.step(3);const mid=d.save();let count=0;
 for(let n=0;n<600&&s(0).id;n++){
  d.step();const a=s(0);
  if(a.hits!==count){assert(f.active.some(([l,r])=>a.time+1e-9>=l&&a.time<r),f.id);count=a.hits;}
 }
 assert.equal(count,f.maxRepeat,f.id);
 const end=[s(0),s(1)],ticks=d.time;
 d.restore(mid);d.step(ticks-d.time);assert.deepEqual([s(0),s(1)],end);
 d.reset();equip(f);cmd('block',0,true);fire();d.step(180);
 assert.equal(s(0).hits,0);assert.equal(s(0).releases,1);
 console.log('PASS',f.id,count);
}
const get=id=>skills.find(f=>f.id===id);
const bolt=get('wand.bolt'),bloom=get('wand.bloomcast');
const pair=[{...preset(bolt),repeat:2},preset(bloom)];
d.reset();assert.equal(equip(bolt,pair),1);assert.equal(equip(bolt,[{...pair[0],manaPerRepeat:8},pair[1]]),0);
fire();d.step(2);cmd('stun',0,.1);assert.equal(s(0).mp,100);assert.equal(s(0).cursor,0);
d.step(7);fire();d.step(20);cmd('stun',0,.1);assert.equal(s(0).cursor,1);assert.equal(s(0).mp,94);
d.step(72);assert.equal(s(0).mp,94);cmd('action',0,1);d.step(72);assert(Math.abs(s(0).mp-100)<1e-7);
assert.equal(s(0).cursor,1);
d.reset();equip(bolt,pair);fire();d.step(150);assert.equal(s(0).releases,2);assert.equal(s(0).cursor,1);fire();d.step(90);assert.equal(s(0).cursor,0);
d.reset();cmd('action',0,3);assert.equal(s(0).sp,86);d.step(20);assert(Math.abs(s(0).z-2.4)<1e-8);
const larger=await createSession({intellect:30});
assert(larger.command('equip',0,'wand',[{...pair[0],manaPerRepeat:12,repeat:3},{...pair[1],manaPerRepeat:60}]));
assert.equal(larger.state(0).mp,200);
for(const [x,z,k] of [[0,-1,0],[0,1,1],[1,0,2],[-1,0,3]]){
 d.reset();cmd('steer',1,x,z);d.step();cmd('steer',1,0,0);equip(get('sword.slash'));fire();d.step(14);
 assert.equal(s(1).side,k);
}
console.log('PASS Q x8, directions, budgets, interruption, dodge, regen, cursor, replay');
// Spend the full pool in two loadouts. A basic must be available at zero.
d.reset();cmd('block',0,true);
for(const cost of [50,50]){
 assert.equal(equip(bloom,[{...preset(bloom),manaPerRepeat:cost}]),1);
 assert.equal(fire(),0);
 while(s(0).id)d.step();
}
assert.equal(s(0).mp,0);assert.equal(fire(),4);assert.equal(cmd('action',0,1),0);
d.step(72);assert.equal(s(0).mp,0);
d.step(576);assert(Math.abs(s(0).mp-48)<1e-6);
// Keep the target within the radial attack for both sides of the iframe boundary.
const nova=get('wand.nova');
for(const [ticks,hits] of [[14,0],[15,1]]){
 d.reset();equip(nova);fire();
 d.step(Math.ceil(nova.release*hz)-ticks);
 cmd('action',1,3);d.step(ticks);
 assert.equal(s(0).hits,hits);
}
console.log('PASS zero-MP basic, regeneration at 10.8 seconds and dodge boundary');
// A movement correction must be applied before contact and replay identically.
d.reset();equip(bolt);assert.equal(cmd('action',0,1),0);
assert.equal(s(0).id,bolt.key);
const advanceWorld=()=>d.worldStep((a,b)=>[a.x,a.z,b.x,b.z,true]);
for(let i=0;i<90;i++)advanceWorld();
assert.equal(s(0).hits,0);
const recording=d.save(),final=[s(0),s(1)];d.restore(recording);
assert.deepEqual([s(0),s(1)],final);
console.log('PASS zero-cost wand bolt, world obstruction and reconciliation');

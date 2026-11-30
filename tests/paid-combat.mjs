import assert from 'node:assert/strict';
import {createEntityStats} from '../src/core/entity-stats.js';
import {createEntityRegistry} from '../src/core/entity-registry.js';
import {createCombatHealth,createCombatResolver} from '../src/core/combat-resolver.js';
import {createResourceSkillRunner,createSkillRunner} from '../src/core/skill-runner.js';
import {executeThrustStage,labActionPolicy} from '../src/core/combat-actions.js';
import {attackPower} from '../src/core/combat-numbers.js';
const registry=createEntityRegistry(),events=[];
function actor(id,z){const stats=createEntityStats(),h=createCombatHealth({stats});registry.register({id,kind:'test',region:'test',ref:{},capabilities:{stats,combat:{...h,body:()=>({x:0,y:0,z,radius:.3,height:1.7})}}});return stats;}
const a=actor('a',0),b=actor('b',1),c=actor('c',2);
const resolver=createCombatResolver({registry,onHit:e=>events.push(e)});
let oldReceipt;
const runner=createResourceSkillRunner({stats:a,mastery:()=>({physicalControl:3}),onStep(step,index,receipt){
 oldReceipt=receipt;const result=executeThrustStage({resolver,sourceId:'a',receipt,basePower:10,origin:{x:0,y:.85,z:0},forward:{x:0,y:0,z:1},reach:3});
 assert(result?.impact?.hit);assert.equal(resolver.begin({sourceId:'a',basePower:10,receipt}),null);
 assert.equal(resolver.area(result.cast,{x:0,y:.85,z:2},5).length,0);
 assert.equal(step.speed,1.25);
}});
const config={discipline:'physical',baseAction:'thrust',repeat:2,speed:1.25,power:1.25,manaInjection:7,energyDistribution:'even'};
assert.equal(resolver.begin({sourceId:'a',basePower:10,mana:7}),null);
assert.equal(runner.start(config).ok,true);assert.equal(a.current('mana'),93);
runner.advance(10);assert.equal(events.length,2);assert.deepEqual(events.map(e=>e.mana),[4,3]);assert.deepEqual(events.map(e=>e.stageId),[0,1]);assert.equal(events[0].paidCastId,events[1].paidCastId);assert.equal(events[0].attackPower,attackPower({basePower:12.5,mana:4,intellect:10,momentum:0}));assert.equal(c.current('health'),100);assert.equal(resolver.begin({sourceId:'a',basePower:10,receipt:oldReceipt}),null);
assert.equal(labActionPolicy({id:'claude.combat.bolt',category:'combat',fieldTags:['magic']}),null);
assert.equal(labActionPolicy({id:'claude.combat.gsweep',category:'combat',fieldTags:['physical']}).basePower,24);
assert.throws(()=>createSkillRunner({spend:()=>true,onStep:()=>{}}).start({duration:1,cost:{mana:0,stamina:0},steps:[{at:0,action:'thrust',power:1,mana:1}]}),/Invalid/);
console.log('PASS: paid stage, single target, mana conservation, intensity, speed, unsupported magic gate');

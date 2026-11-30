import assert from 'node:assert/strict';
import {createLabActionPlan} from '../src/core/combat-actions.js';
import {createResourceActionRunner} from '../src/core/skill-runner.js';
import {createEntityStats} from '../src/core/entity-stats.js';
import {createCombatResolver,createCombatHealth} from '../src/core/combat-resolver.js';
import {createEntityRegistry} from '../src/core/entity-registry.js';
const record={id:'claude.combat.gsweep',category:'combat',weaponTypes:['greatsword'],fieldTags:['physical'],duration:1.25};
const plan=createLabActionPlan(record,{mana:10,repeat:3,speed:1.25,power:1});
assert.deepEqual(plan.steps.map(s=>s.mana),[4,3,3]);assert.deepEqual(plan.steps.map(s=>s.at),[0,1,2]);assert.equal(plan.duration,3);
assert.equal(createLabActionPlan({...record,fieldTags:['magic']}),null);
const stats=createEntityStats(),registry=createEntityRegistry(),hits=[];
for(const [id,x,st] of [['a',0,stats],['b',1,createEntityStats()]]){
 const h=createCombatHealth({stats:st});registry.register({id,kind:'test',region:'r',ref:{},capabilities:{stats:st,combat:{...h,body:()=>({x,y:0,z:0,radius:.3,height:1.7})}}});
}
const resolver=createCombatResolver({registry,onHit:e=>hits.push(e)});
const runner=createResourceActionRunner({stats,onStep(step,index,receipt){
 const cast=resolver.begin({sourceId:'a',basePower:24,skillId:step.action,receipt});assert(cast);assert.equal(cast.stageId,index);assert.equal(resolver.begin({sourceId:'a',basePower:24,skillId:step.action,receipt}),null);
 resolver.area(cast,{x:0,y:.85,z:0},2);
}});
assert.equal(runner.start(plan).ok,true);assert.equal(stats.current('mana'),90);runner.advance(0);runner.advance(1);runner.advance(1);runner.advance(1);assert.equal(hits.length,3);assert.deepEqual(hits.map(e=>e.mana),[4,3,3]);assert.equal(runner.isActive(),false);
console.log('lab authored action plan PASS');

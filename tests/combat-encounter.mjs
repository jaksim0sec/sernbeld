import assert from 'node:assert/strict';
import {createCombatEncounter} from '../src/core/combat-encounter.js';

const agents=Array.from({length:10},(_,id)=>({
 profile:{id:String(id)},alive:true,ready:true,castingAt:0,turnSpent:false,
 combat:{alive:()=>agents[id].alive},
 attackReady:()=>agents[id].alive&&agents[id].ready,
 beginTurn(){this.turnSpent=false;},
 get casting(){return this.castingAt>0;}
}));
const encounter=createCombatEncounter({contains:(p,margin=0)=>Math.abs(p.x)<=5+margin});
const target={x:0};
const turns=[];
for(let i=0;i<700;i++){
 const {owner}=encounter.step(.05,target,agents);
 if(owner&&!owner.turnSpent){turns.push(owner.profile.id);owner.turnSpent=true;owner.castingAt=.35;}
 assert(agents.filter(agent=>agent.casting).length<=1);
 for(const agent of agents)agent.castingAt=Math.max(0,agent.castingAt-.05);
}
assert.deepEqual(turns.slice(0,20),[...agents,...agents].map(a=>a.profile.id));
assert(turns.length<60,'a larger group must not overlap its attacks');

for(const agent of agents)agent.castingAt=0;
encounter.reset();
assert(encounter.step(.05,target,agents).target);
assert(encounter.step(.05,{x:6},agents).target,'brief crossing of entry boundary lost aggro');
assert(encounter.step(.5,{x:8},agents).target,'exit grace ended early');
assert(encounter.step(.35,{x:8},agents).target===null,'sustained exit did not disengage');
assert(!encounter.step(.1,{x:6},agents).target,'return into the buffer alone should not re-engage');
assert(encounter.step(.1,target,agents).target,'re-entry did not re-engage');
encounter.reset();
const leaseHolder=encounter.step(.01,target,agents).owner;
leaseHolder.alive=false;
let replacement;
for(let i=0;i<60;i++){replacement=encounter.step(.05,target,agents).owner;if(replacement)break;}
assert(replacement&&replacement!==leaseHolder);
encounter.reset();
const stalled=encounter.step(.01,target,agents).owner;
for(let i=0;i<100;i++){replacement=encounter.step(.05,target,agents).owner;if(replacement&&replacement!==stalled)break;}
assert(replacement&&replacement!==stalled);
assert.equal(encounter.step(.01,null,agents).owner,null);
console.log('PASS: ten-agent attack rotation, shared concurrency limit, leash grace, re-entry, defeat and stalled slot release');

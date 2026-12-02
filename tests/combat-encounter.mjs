import assert from 'node:assert/strict';
import {createCombatEncounter} from '../src/core/combat-encounter.js';

function makeAgents(count=10){
 return Array.from({length:count},(_,id)=>{
  const agent={profile:{id:String(id)},alive:true,ready:true,inRange:true,castingAt:0,turnSpent:false,
   combat:{alive:()=>agent.alive},
   attackReady:()=>agent.alive&&agent.ready&&!agent.casting,
   canStartAttack:()=>agent.alive&&agent.ready&&agent.inRange&&!agent.casting&&!agent.turnSpent,
   beginTurn(){this.turnSpent=false;},
   get casting(){return this.castingAt>0;}
  };
  return agent;
 });
}
const target={x:0};
const create=()=>createCombatEncounter({contains:(p,margin=0)=>Math.abs(p.x)<=5+margin});
for(const [maxConcurrent,startGap] of [[1,.45],[2,.45],[3,.36]]){
 const agents=makeAgents(),encounter=create(),starts=[];
 let peak=0;
 for(let frame=0;frame<1200;frame++){
  const {owners,starter}=encounter.step(.05,target,agents,{maxConcurrent,startGap});
  assert(owners.size<=maxConcurrent);
  if(starter){
   assert(owners.has(starter));assert(!starter.casting);
   starts.push({id:starter.profile.id,frame});starter.turnSpent=true;starter.castingAt=1.35;
  }
  const active=agents.filter(agent=>agent.casting).length;
  peak=Math.max(peak,active);assert(active<=maxConcurrent);
  for(const agent of agents)agent.castingAt=Math.max(0,agent.castingAt-.05);
 }
 assert.equal(peak,maxConcurrent);
 assert.deepEqual(starts.slice(0,20).map(s=>s.id),[...agents,...agents].map(a=>a.profile.id));
 for(let i=1;i<starts.length;i++)assert((starts[i].frame-starts[i-1].frame)*.05>=startGap-1e-8);
 assert(starts.length>20);
}
const agents=makeAgents(),encounter=create();
assert(encounter.step(.05,target,agents).target);
assert(encounter.step(.05,{x:6},agents).target,'brief boundary crossing lost aggro');
assert(encounter.step(.5,{x:8},agents).target,'exit grace ended early');
assert.equal(encounter.step(.35,{x:8},agents).target,null);
assert.equal(encounter.step(.1,{x:6},agents).target,null);
assert(encounter.step(.1,target,agents).target);
encounter.reset();
const holder=encounter.step(.01,target,agents).starter;
holder.alive=false;
let replacement;
for(let i=0;i<60;i++){replacement=encounter.step(.05,target,agents).starter;if(replacement)break;}
assert(replacement&&replacement!==holder);
encounter.reset();
const stalled=makeAgents(3);
stalled[0].inRange=false;stalled[1].inRange=false;
let result=encounter.step(.01,target,stalled);
assert(result.owners.has(stalled[0])&&!result.starter);
for(let i=0;i<100;i++){result=encounter.step(.05,target,stalled);if(result.starter)break;}
assert.equal(result.starter,stalled[2],'stalled approach reservation must expire');
assert.equal(encounter.step(.01,null,stalled).owners.size,0);
assert.equal(encounter.step(.01,null,stalled).starter,null);
console.log('PASS: bounded 1/2/3-agent overlap, staggered starts, fair rotation, leash, defeat and stalled slot release');

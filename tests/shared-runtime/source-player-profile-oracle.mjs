// Original live player profile and source equipment/payment evidence.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createPlayerStats,checkpointPlayerStats} from '../../src/core/entity-stats.js';
import {createResourceSkillRunner,claimPaidStage} from '../../src/core/skill-runner.js';
import {createItemRuntime,extendItemDefinitions} from '../../src/core/shared-items.js';
import {createTrainingDefinitions} from '../../src/entities/character/training-weapons.js';
import {attackPower} from '../../src/core/combat-numbers.js';
import {prepareThrustStage} from '../../src/core/combat-actions.js';
import {createCombatResolver,createCombatHealth} from '../../src/core/combat-resolver.js';
const pinned={
 'core/entity-stats.js':'3d0ce6e88d6fcb122318f783fd82c61c896bb520',
 'core/skill-runner.js':'5dc3de91409d0de1df4ce24a5f7ce5c92c4bd311',
 'core/skill-engine.js':'00d9f5c831de60290b9ae2270d77a38a0c52f31c',
 'core/skill-fragments.js':'829201e224a68478e14f6b3cd2dbb565ebdc2d78',
 'core/mana-natures.js':'223d87c0b652fbe60b766f7713346fffdd0aadb9',
 'core/shared-items.js':'24baaf43dfc0f2ab9cb91d9e4deaed84a1238f67',
 'core/combat-actions.js':'119acbbf09a1dc191bc5a05dc1e1d6eab65381f8',
 'core/combat-resolver.js':'2195215f979f19985846dfc151be3c29ee94f6cb',
 'core/combat-numbers.js':'b97de9a390eb1d92a5834604d552fc515e07b6d3',
 'entities/character/training-weapons.js':'a1c0295e9c591307f1a7ab56a210711612f7d340'
};
for(const [path,sha] of Object.entries(pinned)){
 const b=readFileSync(new URL('../../src/'+path,import.meta.url));
 assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),sha,'source baseline changed: '+path);
}
const q=x=>Math.round(x*120);
const profileCases=[
 {attributes:{vitality:20,recovery:15,intellect:20,willpower:15,luck:7},maxOverrides:{},mastery:{physicalControl:2,magicControl:1},momentum:10,repeat:3,speed:1.25,mana:110},
 {attributes:{vitality:12.5,recovery:7.25,intellect:10.5,willpower:6.25,luck:0},maxOverrides:{health:150,mana:112.5,stamina:80},mastery:{physicalControl:1,magicControl:0},momentum:25,repeat:1,speed:1,mana:7},
 {attributes:{vitality:10,recovery:10,intellect:10,willpower:10,luck:10},maxOverrides:{},mastery:{physicalControl:0,magicControl:0},momentum:10,repeat:1,speed:1,mana:7}
];
const lines=[String(profileCases.length)];
for(const x of profileCases){
 const stats=createPlayerStats({stats:{v:1,attributes:x.attributes,maxOverrides:x.maxOverrides,current:{health:100,mana:100,stamina:100,momentum:0},wait:{}}});
 const tick=(active=false)=>{stats.tick(1/60,{only:'mana',manaActive:active});stats.tick(1/60,{only:'health'});stats.tick(1/60,{only:'stamina'});};
 const state=()=>{const c=stats.snapshot().current;return [q(c.health),q(c.mana),q(c.stamina),q(c.momentum)];};
 const max=stats.snapshot().max;
 lines.push([...Object.values(x.attributes).map(q),...['health','mana','stamina'].map(k=>q(x.maxOverrides[k]??0)),x.mastery.physicalControl,x.mastery.magicControl,q(max.health),q(max.mana),q(max.stamina),q(x.momentum),x.mana,x.repeat,x.speed*4,600,480].join(' '));
 for(let i=1;i<=600;++i){tick();lines.push([i,...state()].join(' '));}
 stats.addMomentum(x.momentum);
 const events=[],runner=createResourceSkillRunner({stats,mastery:()=>x.mastery,onStep(step,i,receipt){
  const paid=claimPaidStage(receipt,stats);assert(paid);assert(!claimPaidStage(receipt,stats));
  assert(paid.release());assert(paid.release());events.push([i,step.mana]);
 },onRelease(){}});
 const config={discipline:'physical',baseAction:'thrust',repeat:x.repeat,speed:x.speed,power:1,manaInjection:x.mana,energyDistribution:'even'};
 assert(runner.start(config).ok);assert(!runner.start(config).ok);
 stats.applyHealth(-10);lines.push(state().join(' '));
 for(let i=1;i<=480;++i){const was=runner.hasManaCost();runner.advance(1/60);tick(was||runner.hasManaCost());lines.push([i,+runner.isActive(),...state()].join(' '));}
 const save={};checkpointPlayerStats(save,stats);assert.deepEqual(createPlayerStats(save).exportState(),stats.exportState());
 assert.equal(events.reduce((sum,x)=>sum+x[1],0),x.mana);assert.equal(stats.current('momentum'),x.momentum);
}
// Export exact owned instance values and source equip outcomes for the shared Session.
const defs=extendItemDefinitions(createTrainingDefinitions()),save={data:{},write:()=>true};
let items=createItemRuntime(save,()=>defs);items.initialize();items.registerActor('npc:smith');
const foreign=items.createFor('npc:smith','training_wand')[0];
assert(!items.equip(items.player,foreign.id,'right').ok);assert(!items.equipSingleDefinition('training_wand').ok);
items.add('training_wand',2);items.add('training_bow');
const [a,b]=items.holdingsFor(items.player).filter(x=>x.record.definitionId==='training_wand').map(x=>x.record.id);
const bow=items.holdingsFor(items.player).find(x=>x.record.definitionId==='training_bow').record.id;
const rec=save.data.itemEconomy.records.find(r=>r.id===a);rec.stats.dmg=7.25;rec.stats.reach=1.85;rec.wear=99;
save.data.itemEconomy.records.find(r=>r.id===b).wear=100;
items=createItemRuntime(save,()=>defs);items.initialize();
assert(!items.equip(items.player,b,'right').ok);assert(items.equip(items.player,bow,'left').ok);
assert(items.equipSingleDefinition('training_wand').ok);assert(!items.equipped('left'));
const actual=items.equipped('right');assert.equal(actual.id,a);assert.equal(actual.stats.dmg,7.25);assert.equal(actual.stats.reach,1.85);assert.equal(actual.wear,99);
items=createItemRuntime({data:JSON.parse(JSON.stringify(save.data)),write:()=>true},()=>defs);items.initialize();assert.deepEqual(items.equipped('right'),actual);
// Numeric comparison uses the real equipped instance's fractional base.
// Also checked independently against the actual shared numeric layer.
const cases=[[actual.stats.dmg*1.25,7,20,10],[4*.75,4,10.5,25],[6.125*1.25,37,20,10],[5,0,0,0]];
lines.push(String(cases.length));
for(const [base,mana,intellect,momentum] of cases)lines.push([base*120,q(mana),intellect,q(momentum),q(attackPower({basePower:base,mana,intellect,momentum}))].join(' '));
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-player-profile-vectors.txt',import.meta.url),lines.join('\n')+'\n');
console.log('PASS source live player profiles, 3240 ticks and paid stage receipt checks; source-only durable equipment cases');

// The actual source resolver distinguishes a valid miss from a stage
// that never acquired release authority (zero reach / zero power).
const gearRows=[foreign.id,a,b,bow].map((id,i)=>{
 const entry=items.holdingsFor(i===0?'npc:smith':items.player).find(h=>h.record.id===id).record;
 return [entry.definitionId,q(entry.stats.dmg),Math.round(entry.stats.rate*1000),Math.round(entry.stats.reach*1000),entry.wear,entry.quality,entry.level,['low','normal','high','rare','heroic','legendary'].indexOf(entry.grade)].join(' ');
});
const gearVectors=[...gearRows];
for(const [reach,power] of [[actual.stats.reach,actual.stats.dmg],[0,actual.stats.dmg],[actual.stats.reach,0]]){
 const stats=createPlayerStats({}), source={id:'player',region:'test'}, other={id:'enemy',region:'test'};
 const health=createCombatHealth({max:100}), sourceCap={alive:()=>true,team:'player',stats},enemyCap={...health,team:'enemy',body:()=>({x:-.65,y:0,z:0,height:1.098,radius:.23})};
 let includeEnemy=false;
 const registry={get:id=>id==='player'?source:other,getCapability:(id,key)=>key==='stats'?(id==='player'?stats:health.stats):(id==='player'?sourceCap:enemyCap),list:()=>includeEnemy?[source,other]:[source]};
 const resolver=createCombatResolver({registry}), releases=[];
 const runner=createResourceSkillRunner({stats,mastery:()=>({physicalControl:1}),onRelease:(step,i)=>releases.push(i),onStep:(step,i,receipt)=>{
  prepareThrustStage({resolver,sourceId:'player',receipt,basePower:power,origin:{x:0,y:1.32,z:0},forward:{x:1,y:0,z:0},reach,assist:false})?.release();
 }});
 assert(runner.start({discipline:'physical',baseAction:'thrust',repeat:2,speed:1,power:1,manaInjection:7,energyDistribution:'even'}).ok);
 for(let i=0;i<18;i++)runner.advance(1/60);
 assert.equal(releases.length,reach>0&&power>0?1:0);
 assert(runner.cancel());
 gearVectors.push([Math.round(reach*1000),q(power),releases.length,q(stats.current('mana'))].join(' '));
 if(reach>0&&power>0){
  includeEnemy=true;
  const hitRunner=createResourceSkillRunner({stats,onStep:(step,i,receipt)=>{
   prepareThrustStage({resolver,sourceId:'player',receipt,basePower:power,origin:{x:0,y:1.32,z:0},forward:{x:-.5,y:-Math.sqrt(.75),z:0},reach,assist:false})?.release();
  }});
  assert(hitRunner.start({discipline:'physical',baseAction:'thrust',repeat:1,speed:1,power:1,manaInjection:4,energyDistribution:'even'}).ok);
  for(let i=0;i<18;i++)hitRunner.advance(1/60);
  assert(health.health()<100);gearVectors.push(String(q(100-health.health())));
 }
}
// Original owned-item allocations. Use a fresh source save with the same
// unique records as the numeric vectors, including one worn-out duplicate.
{
 const root={data:structuredClone(save.data),write:()=>true};
 const reload=()=>{root.data=structuredClone(root.data);const rt=createItemRuntime(root,()=>defs);rt.initialize();return rt};
 let rt=reload();
 assert(rt.unequipDefinition('training_wand').ok);
 const actorId=rt.player;
 const plan=id=>rt.planSupply({actorId,selector:{definitionId:id,maximumWear:99},quantity:1}).allocations[0];
 const wandPlan=plan('training_wand'),bowPlan=plan('training_bow');
 assert.equal(wandPlan.recordId,a);assert.equal(bowPlan.recordId,bow);
 const ids=[null,a,bow],rows=[];
 function step(command,result,expected){
  assert.equal(result.ok,expected,command);
  const hand=slot=>ids.indexOf(rt.equipped(slot)?.id??null);
  rows.push([command,+result.ok,hand('right'),hand('left')].join(' '));
 }
 const reserve=(key,end,mask,expected)=>step('R '+key+' '+end+' '+mask,
  rt.reserve({operationId:key,actorId,expiresAt:end,allocations:[wandPlan,bowPlan].filter((_,i)=>mask&(1<<i))}),expected);
 const equip=(ok)=>step('E',rt.equip(actorId,a,'right'),ok);
 const single=ok=>step('S',rt.equipSingleDefinition('training_wand'),ok);
 const expire=(tick,limit,count)=>{
  const r=rt.releaseExpiredReservations(tick,limit);assert.equal(r.released.length,count);
  step('X '+tick+' '+limit+' '+count,r,true);
 };
 reserve('order.a',1,1,true);reserve('order.a',1,1,true);
 reserve('order.a',2,1,false);reserve('order.b',1,3,false);
 rt=reload();equip(false);single(false);
 step('B',rt.equip(actorId,bow,'left'),true);
 reserve('order.b',1,2,false);
 expire(1,32,0);single(false);expire(2,32,1);single(true);
 step('U',rt.unequipDefinition('training_wand'),true);
 reserve('order.b',3,3,true);rt=reload();equip(false);
 step('B',rt.equip(actorId,bow,'left'),false);
 for(let i=0;i<2;i++)step('L order.b',rt.release('order.b'),true);
 reserve('order.z',3,2,true);reserve('order.a',3,1,true);
 expire(4,1,1);equip(true);step('B',rt.equip(actorId,bow,'left'),false);
 expire(4,1,1);step('B',rt.equip(actorId,bow,'left'),true);single(true);
 gearVectors.push(rows.length,...rows);
 console.log('PASS source owned reservations',rows.length,'steps',rows.slice(4,6));
}
// Paid composite at an exact decimal tie. Capture real releases and
// cancellation after the second step, before the final 4 MP can release.
{
 const stats=createPlayerStats({}),source={id:'player',region:'test'};
 const cap={alive:()=>true,team:'player',stats};
 const resolver=createCombatResolver({registry:{get:()=>source,getCapability:(id,key)=>key==='stats'?stats:cap,list:()=>[source]}});
 const releases=[];
 const runner=createResourceSkillRunner({stats,onRelease:step=>releases.push(step.mana),onStep:(step,i,receipt)=>{
  prepareThrustStage({resolver,sourceId:'player',receipt,basePower:actual.stats.dmg,origin:{x:0,y:1.32,z:0},forward:{x:1,y:0,z:0},reach:actual.stats.reach,assist:false})?.release();
 }});
 const actions=[32,44,24].map((share,slot)=>({action:'thrust',share,slot,repeat:1,speed:1,power:1}));
 assert(runner.start({discipline:'physical',manaInjection:15,actions}).ok);
 for(let i=0;i<51;i++)runner.advance(1/60);
 assert.deepEqual(releases,[5,6]);assert(runner.cancel());assert.equal(stats.current('mana'),89);
 gearVectors.push([...releases,q(stats.current('mana'))].join(' '));
}
// The living-world starter smith posts one of each training definition.
// Replay real unique-record purchases, including stale and duplicate requests.
{
 const smith='npc:starter-smith-01';
 const root={data:{money:16},write:()=>true};
 let rt=createItemRuntime(root,()=>defs);rt.initialize();rt.seedMerchant(smith,'smith');
 const offers=rt.merchantOffers(smith).filter(o=>o.definitionId.startsWith('training_'));
 assert.equal(offers.length,4);
 const rows=offers.map(o=>{
  assert.equal(o.stockRecordIds.length,1);assert.equal(o.customerSellPrice,null);
  const r=rt.holdingsFor(smith).find(h=>h.record.id===o.stockRecordIds[0]).record;
  assert.equal(r.grade,'low');
  return [r.definitionId,o.customerBuyPrice,q(r.stats.dmg),Math.round(r.stats.rate*1000),Math.round(r.stats.reach*1000),r.quality,r.level,r.wear].join(' ');
 });
 const events=[];
 function buy(i,key,price=offers[i].customerBuyPrice){
  const id=offers[i].stockRecordIds[0],before=rt.holdingsFor(smith).find(h=>h.record.id===id)?.record;
  const result=rt.trade({requestId:key,actorId:rt.player,counterpartyId:smith,action:'buy',itemRecordId:id,quantity:1,expectedUnitPrice:price});
  if(result.ok){
   assert.equal(result.recordId,id);
   if(before)assert.deepEqual(rt.holdingsFor(rt.player).find(h=>h.record.id===id).record,before);
  }
  events.push([i,key,price,+result.ok,rt.balance(),rt.balance(smith)].join(' '));
 }
 buy(0,'wrong',4);buy(0,'first');buy(0,'first');buy(1,'first');buy(0,'sold');
 root.data=structuredClone(root.data);rt=createItemRuntime(root,()=>defs);rt.initialize();rt.seedMerchant(smith,'smith');
 buy(0,'first');buy(1,'second');buy(2,'third');buy(3,'fourth');
 assert.equal(rt.balance(),0);assert.equal(rt.balance(smith),116);
 assert(!rt.sellDefinition(smith,'training_wand').ok);
 const fresh=createItemRuntime({data:{money:2},write:()=>true},()=>defs);
 fresh.initialize();fresh.seedMerchant(smith,'smith');
 assert(!fresh.buyDefinition(smith,'training_sword').ok&&fresh.balance()===2);
 gearVectors.push(...rows,events.length,...events);
 console.log('PASS source starter smith unique offers / purchase receipts / no restock');
}
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-weapon-vectors.txt',import.meta.url),gearVectors.join('\n')+'\n');
console.log('PASS source durable weapon instances / owned equipment / real resolver miss and skipped release');

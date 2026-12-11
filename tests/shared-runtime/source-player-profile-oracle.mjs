// Original live player profile and source equipment/payment evidence.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createPlayerStats,checkpointPlayerStats} from '../../src/core/entity-stats.js';
import {createResourceSkillRunner,claimPaidStage} from '../../src/core/skill-runner.js';
import {createItemRuntime,extendItemDefinitions} from '../../src/core/shared-items.js';
import {createTrainingDefinitions} from '../../src/entities/character/training-weapons.js';
import {attackPower} from '../../src/core/combat-numbers.js';
const pinned={
 'core/entity-stats.js':'3d0ce6e88d6fcb122318f783fd82c61c896bb520',
 'core/skill-runner.js':'5dc3de91409d0de1df4ce24a5f7ce5c92c4bd311',
 'core/skill-engine.js':'00d9f5c831de60290b9ae2270d77a38a0c52f31c',
 'core/skill-fragments.js':'ac31f6e5602ab69e38f7a11c8a559d1a6a72d6e4',
 'core/mana-natures.js':'223d87c0b652fbe60b766f7713346fffdd0aadb9',
 'core/shared-items.js':'24baaf43dfc0f2ab9cb91d9e4deaed84a1238f67',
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
// Source-only gear cases: current C++ ledger has no unique durable record
// path yet. Do not claim Native/WASM equipment parity from these assertions.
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
// It verifies the numeric layer, not a nonexistent shared gear transaction.
const cases=[[actual.stats.dmg*1.25,7,20,10],[4*.75,4,10.5,25],[6.125*1.25,37,20,10],[5,0,0,0]];
lines.push(String(cases.length));
for(const [base,mana,intellect,momentum] of cases)lines.push([base*120,q(mana),intellect,q(momentum),q(attackPower({basePower:base,mana,intellect,momentum}))].join(' '));
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-player-profile-vectors.txt',import.meta.url),lines.join('\n')+'\n');
console.log('PASS source live player profiles, 3240 ticks and paid stage receipt checks; source-only durable equipment cases');

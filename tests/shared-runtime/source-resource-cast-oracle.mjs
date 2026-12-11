// Direct source oracle: inherited files must remain identical to the adopted main baseline.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createPlayerStats,skillActorFromStats} from '../../src/core/entity-stats.js';
import {compileSkill} from '../../src/core/skill-engine.js';
import {createResourceSkillRunner,claimPaidStage} from '../../src/core/skill-runner.js';
const pinned={
 'entity-stats':'3d0ce6e88d6fcb122318f783fd82c61c896bb520',
 'skill-runner':'5dc3de91409d0de1df4ce24a5f7ce5c92c4bd311',
 'skill-engine':'00d9f5c831de60290b9ae2270d77a38a0c52f31c',
 'skill-fragments':'ac31f6e5602ab69e38f7a11c8a559d1a6a72d6e4',
 'mana-natures':'223d87c0b652fbe60b766f7713346fffdd0aadb9',
 'shared-items':'24baaf43dfc0f2ab9cb91d9e4deaed84a1238f67'
};
for(const [name,sha] of Object.entries(pinned)){
 const bytes=readFileSync(new URL('../../src/core/'+name+'.js',import.meta.url));
 assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),sha,'source baseline changed: '+name);
}
const lines=[];
for(const [mana,pre,cancel] of [[7,0,0],[0,7,0],[7,0,20]]){
 const stats=createPlayerStats({});
 if(pre)assert(stats.spend({mana:pre}));
 const events=[];
 const runner=createResourceSkillRunner({stats,onStep(step,i,receipt){
  const paid=claimPaidStage(receipt,stats);assert(paid);assert(paid.release());events.push(step.mana);
 },onRelease(){}});
 const config={discipline:'physical',manaInjection:mana,actions:[
  {action:'thrust',share:50,repeat:1,speed:1,power:.75,slot:0},
  {action:'thrust',share:50,repeat:1,speed:.75,power:1.25,slot:1}
 ]};
 const plan=compileSkill(config,skillActorFromStats(stats));assert.equal(Math.round(plan.duration*60),77);assert.equal(plan.cost.stamina,12);
 assert(runner.start(config).ok);assert(!runner.start(config).ok);
 lines.push([mana,pre,cancel,160].join(' '));
 for(let tick=1;tick<=160;++tick){
  const was=runner.hasManaCost();runner.advance(1/60);
  if(tick===cancel)assert(runner.cancel());
  const active=was||runner.hasManaCost();
  stats.tick(1/60,{only:'mana',manaActive:active});
  const state=stats.exportState();
  lines.push([tick,+active,+runner.isActive(),Math.round(stats.current('mana')*120),Math.round(state.wait.mana*60)].join(' '));
 }
 assert.deepEqual(events,cancel?[4]:mana?[4,3]:[0,0]);
}
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-resource-cast-vectors.txt',import.meta.url),'3\n'+lines.join('\n')+'\n');
console.log('PASS original JS paid/free/cancelled resource traces (480 ticks)');

// Execute the original Combat.update adapter and paid runner. Movement is
// isolated here; the actual shared Session must enter water independently.
const pinnedText=(path,sha)=>{
 const bytes=readFileSync(new URL('../../'+path,import.meta.url));
 assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),sha,'source baseline changed: '+path);
 return bytes.toString('utf8');
};
const gameplay=pinnedText('src/gameplay/gameplay.part.js','c6ec0cc95b2a69e04acb079e612b96a8b9e61037');
const reaction=pinnedText('src/entities/character/combat-reaction.js','4f81dd638bbbe3b979d80be7510c3d7f8877def5');
const start=gameplay.indexOf('var Combat = class {'),end=gameplay.indexOf('\nvar hud = new Hud();',start);
assert(start>=0&&end>start);
const interrupts=reaction.match(/^export const interruptsPlayerCast=.*$/m)[0].replace('export ','');
const Combat=new Function(interrupts+'\n'+gameplay.slice(start,end)+'\nreturn Combat;')();
const transitions=[];
for(const [name,transition] of [['swim',{swimming:true}],['slide',{slide:{}}],['traversal',{traversal:{}}]]){
 for(const cancelTick of [1,20]){
  const stats=createPlayerStats({}),combat=Object.create(Combat.prototype);
  Object.assign(combat,{stats,player:{mode:'walk',swimming:false,traversal:null,slide:null},lab:true,downed:false,swing:null,queued:false,reaction:null,authoredCast:false,approach:null,inputEpoch:0});
  const events=[];
  combat.skillRunner=createResourceSkillRunner({stats,onStep(step,i,receipt){const p=claimPaidStage(receipt,stats);assert(p);assert(p.release());events.push(step.mana);},onRelease(){}});
  const cfg={discipline:'physical',manaInjection:7,actions:[
   {action:'thrust',share:50,repeat:1,speed:1,power:.75,slot:0},
   {action:'thrust',share:50,repeat:1,speed:.75,power:1.25,slot:1}
  ]};
  assert(combat.skillRunner.start(cfg).ok);assert(combat.canAct());
  const lines=[];
  for(let i=1;i<=160;i++){
   if(i===cancelTick)Object.assign(combat.player,transition);
   const was=combat.manaCasting;combat.update(1/60);combat.advanceMana(1/60,was);
   if(i>=cancelTick)assert(!combat.skillRunner.isActive());
   lines.push([i,+combat.skillRunner.isActive(),Math.round(stats.current('mana')*120),Math.round(stats.exportState().wait.mana*60)].join(' '));
  }
  assert.deepEqual(events,cancelTick===1?[]:[4]);
  if(name==='swim'&&cancelTick===1)transitions.push(...lines);
 }
}
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-movement-cancel-vectors.txt',import.meta.url),'160\n'+transitions.join('\n')+'\n');
console.log('PASS original Combat.update movement cancellation (six timelines, 960 ticks)');

// Ordinary airborne walk is not an invalid casting posture in the source.
// This is a source runner/adapter and capsule oracle, not a renderer oracle.
const numbers=pinnedText('src/core/combat-numbers.js','b97de9a390eb1d92a5834604d552fc515e07b6d3');
const resolver=pinnedText('src/core/combat-resolver.js','2195215f979f19985846dfc151be3c29ee94f6cb');
const {capsule,capsuleEntry}=new Function(resolver.slice(resolver.indexOf('const valid='),resolver.indexOf('// Compatibility adapter:'))+'\nreturn {capsule,capsuleEntry};')();
const attackPower=new Function(numbers.replace(/^export /gm,'')+'\nreturn attackPower;')();
const airStats=createPlayerStats({}),airCombat=Object.create(Combat.prototype);
Object.assign(airCombat,{stats:airStats,player:{mode:'walk',onGround:false,swimming:false,traversal:null,slide:null},lab:true,downed:false,swing:null,queued:false,reaction:null,authoredCast:false,approach:null,inputEpoch:0});
const airEvents=[];
airCombat.skillRunner=createResourceSkillRunner({stats:airStats,onStep(step,i,receipt){const p=claimPaidStage(receipt,airStats);assert(p);assert(p.release());airEvents.push(step.mana);},onRelease(){}});
const airConfig={discipline:'physical',manaInjection:7,actions:[
 {action:'thrust',share:50,repeat:1,speed:1,power:.75,slot:0},
 {action:'thrust',share:50,repeat:1,speed:.75,power:1.25,slot:1}
]};
assert(airCombat.canAct());assert(airCombat.skillRunner.start(airConfig).ok);
const airLines=[];
for(let i=1;i<=160;i++){
 const was=airCombat.manaCasting;airCombat.update(1/60);airCombat.advanceMana(1/60,was);
 airLines.push([i,+airCombat.skillRunner.isActive(),Math.round(airStats.current('mana')*120)].join(' '));
}
assert.deepEqual(airEvents,[4,3]);
// Original terrain, exact source spawn and a test-only nearby grounded actor.
// Baseline unmodified ordinary jump roots at release ticks 18 and 19.
for(const y of [37.7344,37.7244]){
 assert.notEqual(capsuleEntry({x:-468,y:y+1.32,z:390},{x:-.7,y:-Math.sqrt(.75)*1.4,z:0},
  capsule({x:-468.65,y:36.827,z:390,height:1.098,radius:.23}),.12),null);
}
const firstDamage=Math.round(attackPower({basePower:4*.75,mana:4})*120);
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-air-cast-vectors.txt',import.meta.url),
 '160 '+firstDamage+'\n'+airLines.join('\n')+'\n');
console.log('PASS original airborne cast eligibility, paid runner and first release capsule/numeric oracle');

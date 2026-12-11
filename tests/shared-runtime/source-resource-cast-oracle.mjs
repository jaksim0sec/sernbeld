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

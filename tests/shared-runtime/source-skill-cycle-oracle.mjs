// SHARED-001/T5.1: execute the pinned original skill cycle with the original
// paid runner, player stats and real thrust resolver. The shared Session reads
// the exported vectors in tests/shared-runtime/authority.cpp; this file never
// derives expectations from the C++ target.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createPlayerStats} from '../../src/core/entity-stats.js';
import {createResourceSkillRunner} from '../../src/core/skill-runner.js';
import {createSkillCycle,cycleCapacity,slotSkillConfig} from '../../src/core/skill-cycle.js';
import {prepareThrustStage} from '../../src/core/combat-actions.js';
import {createCombatResolver,createCombatHealth} from '../../src/core/combat-resolver.js';

// Immutable migration baseline b5c3c2740337985613d1a1f490de09863a95a808.
const pinned={
 'core/skill-cycle.js':'3843743f0b83722dcfef7c9e5135adbd34f41513',
 'core/skill-runner.js':'5dc3de91409d0de1df4ce24a5f7ce5c92c4bd311',
 'core/entity-stats.js':'3d0ce6e88d6fcb122318f783fd82c61c896bb520',
 'core/skill-fragments.js':'ac31f6e5602ab69e38f7a11c8a559d1a6a72d6e4',
 'core/skill-engine.js':'00d9f5c831de60290b9ae2270d77a38a0c52f31c',
 'core/mana-natures.js':'223d87c0b652fbe60b766f7713346fffdd0aadb9',
 'core/combat-actions.js':'119acbbf09a1dc191bc5a05dc1e1d6eab65381f8',
 'core/combat-resolver.js':'2195215f979f19985846dfc151be3c29ee94f6cb'
};
for(const [path,sha] of Object.entries(pinned)){
 const b=readFileSync(new URL('../../src/'+path,import.meta.url));
 assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),sha,'source baseline changed: '+path);
}
const q=x=>Math.round(x*120);
const fragmentId={thrust:1,'wand.nova':2,'wand.thunder':3};
const slotRow=s=>[fragmentId[s.fragmentId],s.manaPerRepeat,s.repeat,0].join(' ');

// Same live adapter as Combat.startSkill + castCycle: the cycle installs the
// release callback; the runner owns payment, release receipts and refunds.
function session({reach=1.85,power=7.25,attributes={},maxOverrides={},physicalControl=1}={}){
 const stats=createPlayerStats({stats:{v:1,attributes:{vitality:10,recovery:10,intellect:10,willpower:10,luck:10,...attributes},maxOverrides,current:{health:100,mana:100,stamina:100,momentum:0},wait:{}}});
 const mastery=()=>({physicalControl,magicControl:0});
 const source={id:'player',region:'test'};
 const sourceCap={alive:()=>true,team:'player',stats};
 const registry={get:()=>source,getCapability:(id,key)=>key==='stats'?stats:sourceCap,list:()=>[source]};
 const resolver=createCombatResolver({registry});
 const live={runner:null,releases:0};
 const start=(config,options={})=>{
  const runner=createResourceSkillRunner({stats,mastery,onStep:(step,i,receipt)=>{
   prepareThrustStage({resolver,sourceId:'player',receipt,basePower:power,origin:{x:0,y:1.32,z:0},forward:{x:1,y:0,z:0},reach,assist:false})?.release();
  },onRelease:options.onRelease?(step,i)=>{live.releases++;options.onRelease(step,i);}:undefined});
  const result=runner.start(config);if(result.ok)live.runner=runner;return result;
 };
 const cycle=createSkillCycle({stats,mastery,start,isBusy:()=>!!live.runner?.isActive()});
 // Original gameplay frame: capture mana activity before and after advance.
 const tick=()=>{
  const was=!!live.runner?.hasManaCost();live.runner?.advance(1/60);
  stats.tick(1/60,{only:'mana',manaActive:was||!!live.runner?.hasManaCost()});
 };
 return {stats,cycle,live,tick,start,row:()=>[q(stats.current('mana')),cycle.state().cursor,+!!live.runner?.isActive()].join(' ')};
}
const lines=[];
const slots=[{fragmentId:'thrust',manaPerRepeat:4,repeat:2},{fragmentId:'thrust',manaPerRepeat:6,repeat:1}];
assert.equal(cycleCapacity(10),60);assert.equal(cycleCapacity(12.5),65);
assert.deepEqual(slotSkillConfig(slots[0]),{discipline:'physical',baseAction:'thrust',repeat:2,speed:1,power:1,manaInjection:8,energyDistribution:'even'});

// 1) Valid misses release: cursor advances at the first committed release,
// released mana is not refunded, three casts walk 0 -> 1 -> 0.
// 2) Zero reach and 3) zero power never release: the completed cycle slot is
// refunded in full and the cursor stays on the same slot.
const timelines=[[1850,7.25],[0,7.25],[1850,0]];
lines.push(String(timelines.length),String(slots.length),...slots.map(slotRow));
for(const [reachMm,power] of timelines){
 const s=session({reach:reachMm/1000,power});
 assert(s.cycle.equip({discipline:'physical',slots}).ok);
 lines.push([reachMm,q(power),3,150].join(' '));
 for(let cast=0;cast<3;cast++){
  const before=s.cycle.state().cursor;
  assert(s.cycle.cast().ok,'cycle cast '+cast);
  assert(!s.cycle.cast().ok&&!s.cycle.equip({discipline:'physical',slots}).ok&&!s.cycle.reset(),'busy cycle');
  lines.push(String(before));
  for(let i=1;i<=150;i++){s.tick();lines.push(s.row());}
  assert(!s.live.runner.isActive());
 }
 assert.equal(s.live.releases>0,reachMm>0&&power>0);
}

// 4) Ordinary custom cast (no release callback) keeps the unreleased payment.
{
 const s=session({reach:0});
 assert(s.start(slotSkillConfig(slots[0])).ok);
 for(let i=1;i<=150;i++)s.tick();
 lines.push(String(q(s.stats.current('mana'))));
}

// 5) Cancellation after the first release (death/movement cancel path):
// the cursor has already advanced; only unreleased stages are refunded.
{
 const s=session();
 assert(s.cycle.equip({discipline:'physical',slots}).ok&&s.cycle.cast().ok);
 for(let i=1;i<=20;i++)s.tick();
 assert.equal(s.live.releases,1);assert(s.live.runner.cancel());
 lines.push(s.row());
}

// 6) Live validation and cast admission, each with the original outcome.
// A mana override of exactly 30 is the source legacy-save sentinel and is
// removed by createCyclePlayerStats; 32 exercises the real maximum check.
const validation=[
 // [label, profile, slots, equip ok]
 ['capacity',{physicalControl:2},[{fragmentId:'thrust',manaPerRepeat:12,repeat:3},{fragmentId:'thrust',manaPerRepeat:12,repeat:2},{fragmentId:'thrust',manaPerRepeat:4,repeat:1}]],
 ['capacity-intellect',{physicalControl:2,attributes:{intellect:12.5}},[{fragmentId:'thrust',manaPerRepeat:12,repeat:3},{fragmentId:'thrust',manaPerRepeat:12,repeat:2},{fragmentId:'thrust',manaPerRepeat:4,repeat:1}]],
 ['mastery-repeat',{physicalControl:1},[{fragmentId:'thrust',manaPerRepeat:4,repeat:3}]],
 ['mana-high',{},[{fragmentId:'thrust',manaPerRepeat:13,repeat:1}]],
 ['mana-low',{},[{fragmentId:'thrust',manaPerRepeat:3,repeat:1}]],
 ['max-mana',{physicalControl:2,maxOverrides:{mana:32}},[{fragmentId:'thrust',manaPerRepeat:12,repeat:3}]],
 ['max-mana-fits',{physicalControl:2,maxOverrides:{mana:36}},[{fragmentId:'thrust',manaPerRepeat:12,repeat:3}]],
 ['nova-no-wand',{},[{fragmentId:'wand.nova',manaPerRepeat:40,repeat:1}]]
];
lines.push(String(validation.length));
for(const [label,profile,cycleSlots] of validation){
 const s=session(profile);
 const ok=s.cycle.equip({discipline:'physical',slots:cycleSlots}).ok;
 lines.push([label,profile.physicalControl??1,q(profile.attributes?.intellect??10),q(profile.maxOverrides?.mana??0),+ok,cycleSlots.length,...cycleSlots.map(slotRow)].join(' '));
}
// Insufficient current mana rejects the cast without changing the cursor;
// exactly the slot cost is accepted. Fresh sessions keep the MP clock equal.
for(const [spent,expected] of [[93,false],[92,true]]){
 const s=session();
 assert(s.cycle.equip({discipline:'physical',slots}).ok&&s.stats.spend({mana:spent}));
 assert.equal(s.cycle.cast().ok,expected);assert.equal(s.cycle.state().cursor,0);
 lines.push([spent,+expected].join(' '));
}
mkdirSync(new URL('../../native/shared-runtime/build/authority-content/',import.meta.url),{recursive:true});
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-skill-cycle-vectors.txt',import.meta.url),lines.join('\n')+'\n');
console.log('PASS source skill cycle / release-advanced cursor / callback completion refund / live validation');

// SHARED-001/T5.1: execute the pinned original skill cycle exactly as the
// production game wires it: SkillLibrary bound to the world equipment key,
// Combat.cycleFor/equipCycle/castCycle and worldEquipment taken verbatim from
// the pinned gameplay source, the original paid runner, player stats, item
// runtime and real thrust resolver. The shared Session reads the exported
// vectors in tests/shared-runtime/authority.cpp; nothing here is derived from
// the C++ target.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createPlayerStats} from '../../src/core/entity-stats.js';
import {createResourceSkillRunner} from '../../src/core/skill-runner.js';
import {MANA_NATURES} from "../../src/core/mana-natures.js";
import {createSkillCycle,cycleCapacity,slotSkillConfig,cycleActorFromStats,previewLegacyCycle} from '../../src/core/skill-cycle.js';
import {createSkillLibrary} from '../../src/core/skill-library.js';
import {createItemRuntime,extendItemDefinitions} from '../../src/core/shared-items.js';
import {createTrainingDefinitions} from '../../src/entities/character/training-weapons.js';
import {prepareThrustStage} from '../../src/core/combat-actions.js';
import {createCombatResolver} from '../../src/core/combat-resolver.js';

// Immutable migration baseline b5c3c2740337985613d1a1f490de09863a95a808.
const pinned={
 'core/skill-cycle.js':'3843743f0b83722dcfef7c9e5135adbd34f41513',
 'core/skill-library.js':'cda07611eeece6e71d080a375a33e00b0773ed83',
 'core/skill-runner.js':'5dc3de91409d0de1df4ce24a5f7ce5c92c4bd311',
 'core/entity-stats.js':'3d0ce6e88d6fcb122318f783fd82c61c896bb520',
 'core/skill-fragments.js':'ac31f6e5602ab69e38f7a11c8a559d1a6a72d6e4',
 'core/skill-engine.js':'00d9f5c831de60290b9ae2270d77a38a0c52f31c',
 'core/mana-natures.js':'223d87c0b652fbe60b766f7713346fffdd0aadb9',
 'core/shared-items.js':'24baaf43dfc0f2ab9cb91d9e4deaed84a1238f67',
 'core/combat-actions.js':'119acbbf09a1dc191bc5a05dc1e1d6eab65381f8',
 'core/combat-resolver.js':'2195215f979f19985846dfc151be3c29ee94f6cb',
 'entities/character/training-weapons.js':'a1c0295e9c591307f1a7ab56a210711612f7d340',
 'gameplay/gameplay.part.js':'c6ec0cc95b2a69e04acb079e612b96a8b9e61037'
};
for(const [path,sha] of Object.entries(pinned)){
 const b=readFileSync(new URL('../../src/'+path,import.meta.url));
 assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),sha,'source baseline changed: '+path);
}
// Verbatim original glue: Combat cycle methods and the production equipment key.
const gameplay=readFileSync(new URL('../../src/gameplay/gameplay.part.js',import.meta.url),'utf8');
const between=(from,to)=>{const a=gameplay.indexOf(from),b=gameplay.indexOf(to,a);assert(a>=0&&b>a&&gameplay.indexOf(from,a+1)<0);return gameplay.slice(a,b);};
const CombatCycle=eval('(class{'+between('  cycleFor(library){','  prepareBasicMotion(){')+'})');
const worldEquipmentSource=between('  const worldEquipment=()=>{','  SkillLibrary.bindEquipmentContext(');
// eslint-disable-next-line no-unused-vars
const bindWorldEquipment=(Inventory,ITEMS)=>eval(worldEquipmentSource+';worldEquipment');

const q=x=>Math.round(x*120);
const fragmentId={thrust:1,'wand.nova':2,'wand.thunder':3};
const slotRow=s=>[fragmentId[s.fragmentId],s.manaPerRepeat,s.repeat,0].join(' ');
const grades=['low','normal','high','rare','heroic','legendary'];
const loadout=['training_wand','training_wand','training_sword','training_bow'];

function world({wand={},attributes={},maxOverrides={},physicalControl=1}={}){
 const ITEMS=extendItemDefinitions(createTrainingDefinitions()),save={data:{},write:()=>true};
 let Inventory=createItemRuntime(save,()=>ITEMS);Inventory.initialize();
 for(const id of loadout)Inventory.add(id);
 const ids=save.data.itemEconomy.records.map(r=>r.id);
 Object.assign(save.data.itemEconomy.records[0].stats,wand);
 Inventory=createItemRuntime(save,()=>ITEMS);Inventory.initialize();
 const records=ids.map(id=>Inventory.holdingsFor(Inventory.player).find(h=>h.record.id===id).record);
 const worldEquipment=bindWorldEquipment(Inventory,ITEMS);
 const library=createSkillLibrary(save);
 library.bindEquipmentContext(()=>{const e=worldEquipment();return e?{weaponType:e.type,equipmentKey:e.key}:null;});
 const stats=createPlayerStats({stats:{v:1,attributes:{vitality:10,recovery:10,intellect:10,willpower:10,luck:10,...attributes},maxOverrides,current:{health:100,mana:100,stamina:100,momentum:0},wait:{}}});
 const source={id:'player',region:'test'},sourceCap={alive:()=>true,team:'player',stats};
 const resolver=createCombatResolver({registry:{get:()=>source,getCapability:(id,key)=>key==='stats'?stats:sourceCap,list:()=>[source]}});
 const live={runner:null,releases:0};
 const combat=new CombatCycle();
 Object.assign(combat,{stats,mastery:()=>({physicalControl,magicControl:0}),authoredRuntime:{authoredContext:()=>{const e=worldEquipment();return e?{weaponType:e.type,equipmentKey:e.key}:undefined;}}});
 Object.defineProperty(combat,'inputBusy',{get:()=>!!live.runner?.isActive()});
 // Combat.startSkill thrust executor: equipped hand instance damage/reach.
 combat.startSkill=(config,options={})=>{
  const w=(Inventory.equipped('right')??Inventory.equipped('left')).stats;
  const runner=createResourceSkillRunner({stats,mastery:combat.mastery,onStep:(step,i,receipt)=>{
   prepareThrustStage({resolver,sourceId:'player',receipt,basePower:w.dmg,origin:{x:0,y:1.32,z:0},forward:{x:1,y:0,z:0},reach:w.reach,assist:false})?.release();
  },onRelease:options.onRelease?(step,i)=>{live.releases++;options.onRelease(step,i);}:undefined});
  const result=runner.start(config);if(result.ok)live.runner=runner;return result;
 };
 let entries=0;
 const bind=slots=>{
  if(slots===null)return combat.equipCycle(library,null).ok;
  // Skill workbench: persist the draft under the current weapon, then engrave.
  const id='cycle'+(++entries);
  try{library.put({id,name:id,discipline:'physical',version:3,config:{discipline:'physical',slots}});}catch{return false;}
  return combat.equipCycle(library,id).ok;
 };
 const loadedIndex=()=>{const s=combat.cycleEntry;return s?ids.indexOf(JSON.parse(s)[0]):-1;};
 // Original frame: mana activity around advance, then the HUD cycle poll.
 const tick=()=>{
  const was=!!live.runner?.hasManaCost();live.runner?.advance(1/60);
  stats.tick(1/60,{only:'mana',manaActive:was||!!live.runner?.hasManaCost()});
  combat.cycleFor(library);
 };
 const row=()=>[q(stats.current('mana')),combat.cycle?.state().cursor??0,+!!live.runner?.isActive(),loadedIndex()].join(' ');
 const equip=(i,side)=>Inventory.equip(Inventory.player,ids[i],side===1?'right':'left').ok;
 return {stats,Inventory,ids,records,combat,library,live,tick,row,bind,equip,cast:()=>combat.castCycle(library).ok,
  unequip:i=>Inventory.unequipDefinition(loadout[i]).ok};
}
const lines=[];
const slots=[{fragmentId:'thrust',manaPerRepeat:4,repeat:2},{fragmentId:'thrust',manaPerRepeat:6,repeat:1}];
const single=[{fragmentId:'thrust',manaPerRepeat:5,repeat:1}];
assert.equal(cycleCapacity(10),60);assert.equal(cycleCapacity(12.5),65);
assert.deepEqual(slotSkillConfig(slots[0]),{discipline:'physical',baseAction:'thrust',repeat:2,speed:1,power:1,manaInjection:8,energyDistribution:'even'});
{
 const w=world();
 lines.push(String(w.records.length),...w.records.map(r=>[r.definitionId,q(r.stats.dmg),Math.round(r.stats.rate*1000),Math.round(r.stats.reach*1000),r.wear,r.quality,r.level,grades.indexOf(r.grade)].join(' ')));
}
lines.push(String(slots.length),...slots.map(slotRow),String(single.length),...single.map(slotRow));

// A) Valid misses release: the cursor advances at the first committed
// release, released mana is not refunded, three casts walk 0 -> 1 -> 0.
// Zero reach / zero power never release: the completed cycle slot is
// refunded in full and the cursor stays on the same slot.
const timelines=[[1.85,7.25],[0,7.25],[1.85,0]];
lines.push(String(timelines.length));
for(const [reach,dmg] of timelines){
 const w=world({wand:{reach,dmg}});
 assert(!w.cast()&&!w.bind(slots),'no equipment key');
 assert(w.equip(0,1)&&w.bind(slots));
 lines.push([Math.round(reach*1000),q(dmg),3,150].join(' '),w.row());
 for(let cast=0;cast<3;cast++){
  assert(w.cast(),'cycle cast '+cast);
  assert(!w.cast()&&!w.combat.equipCycle(w.library,null).ok&&!w.combat.cycle.reset(),'busy cycle');
  lines.push(w.row());
  for(let i=1;i<=150;i++){w.tick();lines.push(w.row());}
  assert(!w.live.runner.isActive());
 }
 assert.equal(w.live.releases>0,reach>0&&dmg>0);
}

// B) Per-equipment bindings and Combat.cycleFor reloads.
{
 const w=world({wand:{reach:1.85,dmg:7.25}});
 const ops=[];
 const op=(text,result)=>{ops.push(text+' '+(+result));ops.push(w.row());};
 const ticks=n=>{ops.push('T '+n);for(let i=0;i<n;i++){w.tick();ops.push(w.row());}};
 op('E 0 1',w.equip(0,1));op('B 2',w.bind(slots));
 op('C',w.cast());ticks(150);                 // cursor 1 on wand A
 op('E 2 1',w.equip(2,1));ticks(2);           // unbound sword: nothing loaded
 op('C',w.cast());
 op('B 1',w.bind(single));op('C',w.cast());ticks(150);
 op('E 0 1',w.equip(0,1));ticks(2);           // back to wand A: reload, cursor 0
 op('C',w.cast());ticks(30);
 op('E 1 1',w.equip(1,1));ticks(150);         // busy: reload waits for completion
 op('E 3 2',w.equip(3,2));op('E 0 1',w.equip(0,1));ticks(2); // two hands: no key
 op('U 3',w.unequip(3));ticks(2);              // wand A alone again
 op('E 0 2',w.equip(0,2));ticks(2);            // wrong hand: no key
 op('E 0 1',w.equip(0,1));ticks(2);
 op('B 0',w.bind(null));ticks(2);op('C',w.cast());
 op('U 0',w.unequip(0));op('B 0',w.bind(null));op('B 2',w.bind(slots));
 lines.push(String(ops.filter(x=>/^[A-Z]/.test(x)).length),...ops);
}

// C) Ordinary custom cast (no release callback) keeps the unreleased payment.
{
 const w=world({wand:{reach:0}});
 assert(w.equip(0,1)&&w.combat.startSkill(slotSkillConfig(slots[0])).ok);
 for(let i=1;i<=150;i++)w.tick();
 lines.push(String(q(w.stats.current('mana'))));
}
// D) Cancellation after the first release (death/movement cancel path).
{
 const w=world({wand:{reach:1.85,dmg:7.25}});
 assert(w.equip(0,1)&&w.bind(slots)&&w.cast());
 for(let i=1;i<=20;i++)w.tick();
 assert.equal(w.live.releases,1);assert(w.live.runner.cancel());
 lines.push(w.row());
}
// E) Live validation through the library and cycle. Weapon index 2 is the
// sword: a wand fragment is incompatible with it and cannot be stored.
// A max-MP override of exactly 30 is the source legacy-save sentinel removed by
// createCyclePlayerStats; 32 exercises the real maximum check.
const validation=[
 ['unsigned-max-mastery',0,{physicalControl:4294967295},[{fragmentId:'thrust',manaPerRepeat:4,repeat:3}]],
 ['capacity',0,{physicalControl:2},[{fragmentId:'thrust',manaPerRepeat:12,repeat:3},{fragmentId:'thrust',manaPerRepeat:12,repeat:2},{fragmentId:'thrust',manaPerRepeat:4,repeat:1}]],
 ['capacity-intellect',0,{physicalControl:2,attributes:{intellect:12.5}},[{fragmentId:'thrust',manaPerRepeat:12,repeat:3},{fragmentId:'thrust',manaPerRepeat:12,repeat:2},{fragmentId:'thrust',manaPerRepeat:4,repeat:1}]],
 ['mastery-repeat',0,{physicalControl:1},[{fragmentId:'thrust',manaPerRepeat:4,repeat:3}]],
 ['mana-high',0,{},[{fragmentId:'thrust',manaPerRepeat:13,repeat:1}]],
 ['mana-low',0,{},[{fragmentId:'thrust',manaPerRepeat:3,repeat:1}]],
 ['max-mana',0,{physicalControl:2,maxOverrides:{mana:32}},[{fragmentId:'thrust',manaPerRepeat:12,repeat:3}]],
 ['max-mana-fits',0,{physicalControl:2,maxOverrides:{mana:36}},[{fragmentId:'thrust',manaPerRepeat:12,repeat:3}]],
 ['nova-sword',2,{},[{fragmentId:'wand.nova',manaPerRepeat:40,repeat:1}]],
 ['thrust-sword',2,{},[{fragmentId:'thrust',manaPerRepeat:4,repeat:1}]],
 ['thrust-bow-left',3,{},[{fragmentId:'thrust',manaPerRepeat:4,repeat:1}]]
];
lines.push(String(validation.length));
for(const [label,weapon,profile,cycleSlots] of validation){
 const w=world(profile);
 assert(w.equip(weapon,loadout[weapon]==='training_bow'?2:1));
 const ok=w.bind(cycleSlots);
 lines.push([label,weapon,profile.physicalControl??1,q(profile.attributes?.intellect??10),q(profile.maxOverrides?.mana??0),+ok,cycleSlots.length,...cycleSlots.map(slotRow)].join(' '));
}
// F) Insufficient current mana rejects the cast without changing the cursor.
for(const [spent,expected] of [[93,false],[92,true]]){
 const w=world();
 assert(w.equip(0,1)&&w.bind(slots)&&w.stats.spend({mana:spent}));
 assert.equal(w.cast(),expected);assert.equal(w.combat.cycle.state().cursor,0);
 lines.push([spent,+expected].join(' '));
}
mkdirSync(new URL('../../native/shared-runtime/build/authority-content/',import.meta.url),{recursive:true});
// G) Workbench legacy import. Preserve fractional drafts as total/repeat,
// including warnings. Opening a record never implicitly binds or spends.
{
 const v1={discipline:'physical',baseAction:'thrust',manaInjection:12,repeat:2,speed:1,power:1,energyDistribution:'even',manaNature:'erosion'};
 const multi={discipline:'physical',manaInjection:15,actions:[32,44,24].map((share,slot)=>({action:'thrust',share,slot,repeat:1,speed:1,power:1}))};
 const tests=[
  ...MANA_NATURES.map(manaNature=>[{...v1,manaNature}]),[{...v1,manaInjection:13}],[{...v1,energyDistribution:'last'}],
  [{...v1,speed:1.25}],[{...v1,power:.75}],[{...v1,manaInjection:0}],
  [v1,0,0],[multi],[{...multi,actions:multi.actions.map(a=>({...a,share:20}))}],
  [{...multi,actions:multi.actions.map(a=>({...a,repeat:2,power:.75}))}],
  ...['wand.nova','wand.thunder'].flatMap(baseAction=>[0,2].map(weapon=>[{...v1,baseAction,repeat:1,manaInjection:40},weapon])),
  [{...v1,baseAction:'wand.nova',repeat:1,manaInjection:0}],
  [{...v1,baseAction:'wand.nova',repeat:1,manaInjection:40},0,1,32],
  [{...multi,manaInjection:72,actions:[{action:'wand.nova',share:55,slot:0,repeat:1,speed:1,power:1},{action:'wand.thunder',share:45,slot:1,repeat:1,speed:1,power:1}]}]
 ];
 lines.push(String(tests.length));
 const motions=JSON.parse(readFileSync(new URL('../../assets/motions/claude-v1/combat.json',import.meta.url),'utf8'));
 for(const [cfg,weapon=0,control=1,max=0] of tests){
  const w=world({physicalControl:control,maxOverrides:max?{mana:max}:{}});
  assert(w.equip(weapon,1));
  const context={...w.combat.authoredRuntime.authoredContext(),motionRegistry:new Map(motions.map(m=>[m.id,m])),canExecute:()=>true};
  const v=previewLegacyCycle(cfg,cycleActorFromStats(w.stats,w.combat.mastery()),context);
  const actions=cfg.actions??[{...cfg,action:cfg.baseAction,share:100,slot:0}];
  const fields=[weapon,control,max,cfg.manaInjection,+(cfg.energyDistribution==='last'),actions.length];
  for(const a of actions)fields.push(fragmentId[a.action],a.share,a.repeat,a.speed*4,a.power*4,a.slot,MANA_NATURES.indexOf(a.manaNature)+1);
  fields.push(+!!v.config,+v.ok);
  for(const [i,s] of (v.config?.slots??[]).entries()){
   const warned=text=>+v.errors.some(e=>e.startsWith('slot '+(i+1)+': '+text));
   fields.push(fragmentId[s.fragmentId],Math.round(s.manaPerRepeat*s.repeat),s.repeat,MANA_NATURES.indexOf(s.manaNature)+1,
    warned('uneven legacy'),warned('last-only'),warned('speed/power'));
  }
  lines.push(fields.join(' '));
 }
}
// H) Persistent v3 entries. The workbench saves edited drafts under a
// fresh ID. A shared library ID can be engraved on multiple records.
{
 const w=world(),rows=[];
 const put=(id,name,config)=>{
  try{w.library.put({id,name,version:3,discipline:'physical',config:{discipline:'physical',slots:config}});return true;}
  catch{return false;}
 };
 const sample=(op,ok)=>{
  w.combat.cycleFor(w.library);
  const e=w.library.equippedCycle();
  rows.push([op,+ok,w.library.list().length,e?.id??'-',e?.config.slots[0].manaPerRepeat??0,
    w.combat.cycle.state().cursor].join(' '));
 };
 assert(w.equip(0,1));
 sample('bad',put('__proto__','bad',slots));
 sample('blank',put('x','　',slots));
 sample('long',put('x','🌊'.repeat(33),slots));
 sample('put',put('z','물결 🌊',slots));
 sample('bind',w.combat.equipCycle(w.library,'z').ok);
 assert(w.cast());for(let i=0;i<150;++i)w.tick();
 sample('repeat',put('z','물결 🌊',slots));
 sample('copy',put('a','두 번째',single));
 sample('other',w.equip(1,1));
 sample('share',w.combat.equipCycle(w.library,'z').ok);
 sample('sword',w.equip(2,1));
 sample('incompatible',w.combat.equipCycle(w.library,'z').ok);
 sample('back',w.equip(0,1));
 sample('delete',w.library.remove('z'));
 sample('check',w.equip(1,1));
 sample('missing',w.combat.equipCycle(w.library,'z').ok);
 sample('replace',w.combat.equipCycle(w.library,'a').ok);
 sample('unbind',w.combat.equipCycle(w.library,null).ok);
 sample('last',w.library.remove('a'));
 lines.push(String(rows.length),...rows);
}
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-skill-cycle-vectors.txt',import.meta.url),lines.join('\n')+'\n');
console.log('PASS source skill cycle / equipment-bound reload / release-advanced cursor / callback completion refund / live validation');

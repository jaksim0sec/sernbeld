import assert from 'node:assert/strict';
import {createTrainingDefinitions,trainingWeaponForType} from '../src/entities/character/training-weapons.js';
import {DODGE,dodgeSpeed,followYawRate,framingYawRate,yawToward,TARGETING,approachDistance} from '../src/core/combat-control.js';
import {readFileSync} from 'node:fs';
import {createCombatResolver,createCombatHealth} from '../src/core/combat-resolver.js';
import {createEntityRegistry} from '../src/core/entity-registry.js';
import {createAuthoredContactHandler,prepareThrustStage,createPlayerSkillAim} from '../src/core/combat-actions.js';
import {validateSkill} from '../src/core/skill-engine.js';
import {createPlayerStats,createCyclePlayerStats,checkpointPlayerStats,skillActorFromStats} from '../src/core/entity-stats.js';
import {createResourceSkillRunner,claimPaidStage} from '../src/core/skill-runner.js';
import {createSkillCycle,cycleActorFromStats,validateCycle,previewLegacyCycle} from '../src/core/skill-cycle.js';
import {createSkillLibrary} from '../src/core/skill-library.js';
import {basicFragmentForWeapon,cycleFragmentProfile,skillFragments,productionSkillFragment} from '../src/core/skill-fragments.js';
const slot=(fragmentId,manaPerRepeat,repeat=1)=>({fragmentId,manaPerRepeat,repeat});
const circuit=(...slots)=>({discipline:'physical',slots});
const context={weaponType:'wand',motionRegistry:{get:id=>({id,category:'combat',weaponTypes:['wand'],fieldTags:['magic'],duration:1})},canExecute:()=>true};
const mastery=()=>({physicalControl:3}),stats=createCyclePlayerStats(),actor=()=>cycleActorFromStats(stats,mastery());
const low=circuit(slot('wand.bolt',6,2),slot('wand.bloomcast',48));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,String(a)+' != '+String(b));
assert.deepEqual(validateCycle(low,actor(),context),{ok:true,errors:[],used:60,capacity:60});
for(const f of skillFragments.list())assert.ok(cycleFragmentProfile(f.id).minMana>0);
assert.equal(basicFragmentForWeapon('wand'),'wand.bolt');assert.equal(basicFragmentForWeapon('bow'),'bow.shot');
for(const cfg of [circuit(slot('wand.bolt',8,2),slot('wand.bloomcast',48)),circuit(slot('wand.bloomcast',48,2)),circuit(slot('wand.bolt',0)),circuit(slot('wand.bolt',21))])assert.equal(validateCycle(cfg,actor(),context).ok,false);
for(const [extra,ok] of [[{tempo:'quick'},true],[{tempo:'gathered',focused:true},true],[{tempo:'fast'},false],[{focused:1},false]])assert.equal(validateCycle(circuit({...slot('wand.bolt',8,2),...extra}),actor(),context).ok,ok);
assert.equal(validateCycle(low,{...actor(),physicalControl:0},context).ok,false);
assert.equal(validateCycle(low,{...actor(),mana:0},context).ok,true);
assert.equal(validateCycle(low,{...actor(),maxMana:30},context).ok,false);
assert.equal(validateCycle(low,actor(),{...context,weaponType:'sword'}).ok,false);
const legacy={discipline:'physical',baseAction:'wand.bolt',repeat:2,speed:1,power:1,manaInjection:12,energyDistribution:'even'};
assert.equal(previewLegacyCycle(legacy,actor(),context).ok,true);
assert.equal(previewLegacyCycle({...legacy,manaInjection:13},actor(),context).ok,false);
assert.equal(previewLegacyCycle({...legacy,energyDistribution:'last'},actor(),context).ok,false);
const save={data:{customSkills:[{id:'legacy',name:'old',discipline:'physical',version:1,config:legacy}]},write(){}},lib=createSkillLibrary(save);
const entry={id:'cycle',name:'cycle',discipline:'physical',version:3,config:low};
lib.put(entry);assert.equal(lib.equipCycle('cycle'),true);assert.equal(lib.equipCycle('legacy'),false);
assert.throws(()=>lib.put({...entry,id:'legacy'}),/Invalid/);
assert.deepEqual(createSkillLibrary({data:JSON.parse(JSON.stringify(save.data))}).equippedCycle(),entry);assert.equal(lib.get('legacy').version,1);
// Instance bindings migrate a legacy global cycle once, then stay isolated.
{
 const source={data:{customSkills:[entry],equippedSkillCycle:entry.id},write(){return true;}};
 const scoped=createSkillLibrary(source);
 let gear={weaponType:'sword',equipmentKey:'sword-A'};
 scoped.bindEquipmentContext(()=>gear);
 assert.equal(scoped.equippedCycle(),null);assert.equal(scoped.canEquipCycle(entry.id),false);
 gear={weaponType:'wand',equipmentKey:'wand-A'};
 assert.equal(scoped.equippedCycle()?.id,entry.id);
 assert.deepEqual(source.data.equippedSkillCycles,{'wand-A':entry.id});
 gear={weaponType:'wand',equipmentKey:'wand-B'};
 assert.equal(scoped.equippedCycle(),null);
 assert.equal(scoped.equipCycle(entry.id),true);
 const modified=scoped.put({...entry,id:'modified',config:circuit(slot('wand.bolt',8))});
 assert.equal(modified.weaponType,'wand');assert.equal(scoped.equipCycle(modified.id),true);
 gear={weaponType:'wand',equipmentKey:'wand-A'};
 assert.deepEqual(scoped.equippedCycle(),entry);
 const reopened=createSkillLibrary({data:JSON.parse(JSON.stringify(source.data))});
 reopened.bindEquipmentContext(()=>gear);
 assert.equal(reopened.equippedCycle()?.id,entry.id);
 gear={weaponType:'wand',equipmentKey:'wand-B'};
 assert.equal(reopened.equippedCycle()?.id,modified.id);
 assert.equal(reopened.equipCycle(null),true);assert.equal(reopened.equippedCycle(),null);
 gear={weaponType:'wand',equipmentKey:'wand-A'};
 assert.equal(reopened.equippedCycle()?.id,entry.id);
 gear={weaponType:'wand',equipmentKey:'wand-B'};
 assert.equal(reopened.equipCycle(entry.id),true);assert.equal(reopened.remove(entry.id),true);
 assert.equal(reopened.equippedCycle(),null);
 gear={weaponType:'wand',equipmentKey:'wand-A'};assert.equal(reopened.equippedCycle(),null);
 gear=null;assert.equal(reopened.canEquipCycle(modified.id),false);assert.equal(reopened.equippedCycle(),null);
}
let live,stages=[],releases=[];
const cycle=createSkillCycle({stats,mastery,context:()=>context,isBusy:()=>!!live?.isActive(),start:(config,options)=>{
 live=createResourceSkillRunner({stats,mastery,context:()=>context,...options,onStep:(step,index,receipt)=>{stages.push(claimPaidStage(receipt,stats));}});
 return live.start(config);
}});
assert.equal(cycle.equip(low).ok,true);assert.equal(cycle.cast().ok,true);near(stats.current('mana'),88);
assert.equal(cycle.state().cursor,0);assert.equal(cycle.cast().ok,false);assert.equal(cycle.equip(low).ok,false);
live.advance(0);assert.equal(cycle.state().cursor,0);assert.equal(live.cancel(),true);near(stats.current('mana'),100);
assert.equal(cycle.state().cursor,0);assert.equal(cycle.cast({onRelease:(_step,i)=>releases.push(i)}).ok,true);
live.advance(0);const first=stages.at(-1);assert.equal(first.mana,6);assert.equal(first.release(),true);assert.equal(first.release(),true);
assert.equal(cycle.state().cursor,1);assert.deepEqual(releases,[0]);assert.equal(live.cancel(),true);near(stats.current('mana'),94);
assert.equal(cycle.cast().ok,true);live.advance(0);const big=stages.at(-1);assert.equal(big.mana,48);big.release();
assert.equal(cycle.state().cursor,0);live.advance(1);near(stats.current('mana'),46);
stats.spend({mana:46});assert.equal(cycle.cast().ok,false);assert.equal(cycle.state().cursor,0);
stats.tick(10,{only:'mana',manaActive:true});near(stats.current('mana'),0);
stats.tick(1.2,{only:'mana'});near(stats.current('mana'),0);stats.tick(2.4,{only:'mana'});near(stats.current('mana'),12);
assert.equal(cycle.cast().ok,true);live.cancel();
stats.setAttributes({recovery:30});stats.tick(1.2,{only:'mana'});const before=stats.current('mana');stats.tick(1,{only:'mana'});near(stats.current('mana')-before,10);
const old={hp:77,vitals:{mana:20,maxMana:30},customSkills:[entry]},migrated=createCyclePlayerStats(old);
near(migrated.current('mana'),100*20/30);near(migrated.maximum('mana'),100);
checkpointPlayerStats(old,migrated);assert.deepEqual(createCyclePlayerStats(JSON.parse(JSON.stringify(old))).exportState(),migrated.exportState());
assert.equal(createCyclePlayerStats({vitals:{mana:7,maxMana:40}}).maximum('mana'),40);
assert.equal(createCyclePlayerStats(undefined,{lab:true}).current('mana'),100);
assert.equal(lib.remove('cycle'),true);assert.equal(lib.equippedCycle(),null);
console.log('PASS: cycle capacity, per-action profile, migration, storage, one-slot payment, release, refund, recovery and cursor');

{
 const stats=createPlayerStats(),receipts=[];
 const runner=createResourceSkillRunner({stats,mastery,context:()=>context,onRelease:()=>assert.fail('unexpected release'),onStep:(_s,_i,r)=>receipts.push(claimPaidStage(r,stats))});
 assert.equal(runner.start({...legacy,repeat:1,manaInjection:6}).ok,true);
 runner.advance(2);assert.equal(stats.current('mana'),100);
 assert.equal(receipts[0].release(),false);
}
// Exact production Combat class with controlled animation clock and actual
// registered contact/resolver adapters; browser pose/UI is a separate gate.
{
 const game=readFileSync(new URL('../src/gameplay/gameplay.part.js',import.meta.url),'utf8');
 const slice=(a,b)=>{const i=game.indexOf(a),j=game.indexOf(b,i);assert(i>=0&&j>i);return game.slice(i,j);};
 const FISTS={dmg:10,rate:1,reach:2.1,model:null};
 const ITEMS=createTrainingDefinitions();
 for(const lab of [false,true]){
  let type='sword',pending=null,offset=1,events=[];
  const bindings={createResourceSkillRunner,createSkillCycle,skillActorFromStats,validateSkill,productionSkillFragment,basicFragmentForWeapon,prepareThrustStage,createPlayerSkillAim,
   Save:{data:{mastery:{physicalControl:3}}},Inventory:{equipped:hand=>hand===ITEMS[trainingWeaponForType[type]].preferredSlot?{definitionId:trainingWeaponForType[type],wear:0}:null},ITEMS,FISTS,PLAYER:{height:1.7},
   clamp2:(x,a,b)=>Math.max(a,Math.min(b,x)),maktwoWorldRay:(_o,_d,n)=>n,Wallet:{get:()=>0},interruptsPlayerCast:()=>false,turnFrameTime:dt=>dt,explainSkillError:x=>x,TARGETING,approachDistance};
  const Combat=new Function(...Object.keys(bindings),slice('function maktwoAttackSpec','function maktwoAttackPose')+slice('var Combat = class','var hud = new Hud()')+'return Combat;')(...Object.values(bindings));
  const stats=createPlayerStats(undefined,{lab}),player={stats,mode:'walk',pos:{x:0,y:0,z:0},yaw:0,pitch:0,stamina:100};
  const combat=new Combat({player,rig:{dipV:0},ui:{hurt(){}},view:{setWeapon(){}},lab,mastery});
  const registry=createEntityRegistry(),target=createCombatHealth({max:1000});
  registry.register({id:'player',kind:'player',region:'test',ref:player,capabilities:{stats,combat:{alive:()=>true,health:()=>combat.hp,receive:()=>false,body:()=>({x:0,y:0,z:0,height:1.7,radius:.3})}}});
  registry.register({id:'target',kind:'target',region:'test',ref:target,capabilities:{combat:{...target,body:()=>({x:0,y:0,z:-offset,height:1.7,radius:.3})}}});
  combat.resolver=createCombatResolver({registry,onHit:e=>events.push(e)});
  const contact=createAuthoredContactHandler({resolver:combat.resolver,sourceId:'player',authority:()=>({key:type,basePower:ITEMS[trainingWeaponForType[type]].dmg,reach:ITEMS[trainingWeaponForType[type]].reach})});
  const motionRegistry={get:id=>({id,category:'combat',weaponTypes:[type],fieldTags:[type==='wand'?'magic':'physical'],duration:1})};
  const origin={x:0,y:0,z:0},forward={x:0,y:0,z:-1};
  combat.authoredRuntime={authoredContext:()=>({weaponType:type,equipmentKey:type,motionRegistry,canExecute:()=>true}),prepareAuthored:()=>true,
   playAuthored:(step,index,receipt)=>{
    const record=motionRegistry.get(skillFragments.get(step.action).motionId),castToken={};
    if(!contact({kind:'begin',record,castToken,receipt,actionId:step.action,origin:{...origin,y:.9},forward,assist:false}))return false;
    pending={step,index,record,castToken};return true;
   },get authoredActive(){return !!pending},stopAuthored:()=>{pending=null;}};
  const release=()=>contact({kind:'melee',record:pending.record,castToken:pending.castToken,origin,forward});
  const finish=()=>{const index=pending.index;pending=null;assert.equal(combat.skillRunner.completeStage(index,1),true);combat.update(0);};
  const library=createSkillLibrary({data:{},write(){}});
  const config=circuit(slot('sword.slash',4,2),slot('sword.backhand',6));
  library.put({id:'test',name:'test',version:3,discipline:'physical',config});
  assert.equal(combat.equipCycle(library,'test').ok,true);
  assert.equal(combat.castCycle(library).ok,true);near(stats.current('mana'),92);
  assert.equal(combat.cycleFor(library).state().cursor,0);
  assert.equal(combat.castCycle(library).ok,false);
  combat.update(0);assert.equal(pending.step.mana,4);
  assert.equal(combat.cycleFor(library).state().cursor,0);
  assert.equal(release(),true);assert.equal(events[0].mana,4);assert(target.health()<1000);
  assert.equal(combat.cycleFor(library).state().cursor,1);
  combat.cancelSkill('interrupt');combat.authoredRuntime.stopAuthored();near(stats.current('mana'),96);
  assert.equal(combat.castCycle(library).ok,true);combat.update(0);assert.equal(pending.step.action,'sword.backhand');
  offset=10;assert.equal(release(),false);assert.equal(events.length,1);
  assert.equal(combat.cycleFor(library).state().cursor,0);
  finish();assert.equal(combat.castLocked,false);near(stats.current('mana'),90);
  assert.equal(stats.spend({mana:90,stamina:stats.current('stamina')}),true);
  assert.equal(combat.castCycle(library).ok,false);
  assert.equal(combat.attack().ok,true);assert.equal(combat.manaCasting,false);combat.update(0);
  offset=1;assert.equal(pending.step.action,'sword.slash');assert.equal(pending.step.mana,0);
  assert.equal(release(),true);assert.equal(events.at(-1).nature,null);assert.equal(events.at(-1).mana,0);
  near(stats.current('stamina'),0);combat.advanceMana(1.2);near(stats.current('mana'),0);
  combat.advanceMana(1);near(stats.current('mana'),5);
  assert.equal(combat.cycleFor(library).state().cursor,0);finish();
  type='wand';assert.equal(combat.castCycle(library).ok,false);
  combat.authoredRuntime.gestureLab={active:'diagnostic',paidActive:true};
  assert.equal(combat.attack().ok,false);assert.equal(combat.swing,null);
  assert.equal(combat.startSkill({discipline:'physical',baseAction:'thrust',repeat:1,speed:1,power:1,manaInjection:4,energyDistribution:'even'}).ok,false);near(stats.current('mana'),5);
  combat.authoredRuntime.gestureLab=null;
  for(const [weapon,fragment] of Object.entries({wand:'wand.bolt',greatsword:'greatsword.gsweep',bow:'bow.shot',sword:'sword.slash'})){
   type=weapon;const before=stats.current('mana'),hp=target.health(),count=events.length;
   assert.equal(combat.attack().ok,true,weapon);assert.equal(combat.manaCasting,false);combat.update(0);
   assert.equal(pending.step.action,fragment);assert.equal(pending.step.mana,0);near(stats.current('mana'),before);
   if(weapon==='bow'||weapon==='wand'){
    contact({kind:'release',record:pending.record,castToken:pending.castToken});
    assert.ok(contact({kind:'segment',record:pending.record,castToken:pending.castToken,from:{x:0,y:.9,z:0},to:{x:0,y:.9,z:-2},radius:.1}));
   }else assert.equal(release(),true);
   assert.equal(events.length,count+1);assert.equal(events.at(-1).mana,0);assert.equal(events.at(-1).nature,null);assert.ok(target.health()<hp);finish();
  }
 }
 console.log('PASS: actual shared Combat cycle, receipt-backed hits and misses, refund, wrap, zero-mana authored basic, regen, weapon incompatibility');
}

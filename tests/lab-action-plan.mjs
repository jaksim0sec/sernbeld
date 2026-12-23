import assert from 'node:assert/strict';
import {createLabActionPlan} from '../src/core/combat-actions.js';
import {createResourceActionRunner} from '../src/core/skill-runner.js';
import {createEntityStats} from '../src/core/entity-stats.js';
import {createCombatResolver,createCombatHealth} from '../src/core/combat-resolver.js';
import {createEntityRegistry} from '../src/core/entity-registry.js';
const record={id:'claude.combat.gsweep',category:'combat',weaponTypes:['greatsword'],fieldTags:['physical'],duration:1.25};
const plan=createLabActionPlan(record,{mana:10,repeat:3,speed:1.25,power:1});
assert.deepEqual(plan.steps.map(s=>s.action),['greatsword.gsweep','greatsword.gsweep','greatsword.gsweep']);assert.deepEqual(plan.steps.map(s=>s.mana),[4,3,3]);assert.deepEqual(plan.steps.map(s=>s.at),[0,1,2]);assert.equal(plan.duration,3);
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

import {readFileSync} from 'node:fs';
import {skillFragments,createSkillFragmentRegistry,validateSkillFragmentMotionBindings,productionSkillFragment,effectResources,skillFragmentIcon} from '../src/core/skill-fragments.js';
import {labActionPolicy,createAuthoredContactHandler} from '../src/core/combat-actions.js';

const read=f=>JSON.parse(readFileSync(new URL('../assets/motions/claude-v1/'+f,import.meta.url),'utf8'));
const authored=[...read('combat.json'),...read('eastern.json').filter(m=>m.category==='combat')];
const motionLookup=new Map(authored.map(m=>[m.id,m]));
assert.equal(skillFragments.list().filter(f=>f.timing.mode==='motion').length+effectResources.list().length,authored.length);
assert.equal(effectResources.list().length,2);
assert.equal(new Set([...skillFragments.list(),...effectResources.list()].map(f=>skillFragmentIcon(f.id))).size,32);
for(const f of skillFragments.list())assert(skillFragmentIcon(f.id).includes('data-skill-icon="'+f.id+'"'));
assert.equal(validateSkillFragmentMotionBindings(skillFragments,motionLookup),true);
assert.equal(skillFragments.list().filter(f=>f.handlerId==='authored-combat').length,29);
assert.equal(skillFragments.list().filter(f=>f.availability==='production'&&f.timing.mode==='motion').length,29);
assert.equal(skillFragments.list().filter(f=>f.availability==='preview').length,0);
for(const clip of authored){
 const fragment=skillFragments.getByMotion(clip.id);
 if(!fragment){const effect=effectResources.getByMotion(clip.id);assert(effect);assert.equal(skillFragments.get(effect.legacyId),null);assert.equal(productionSkillFragment(effect.id),null);assert.equal(createLabActionPlan(clip),null);assert.equal(effectResources.resolve(effect.legacyId),effect);continue;}
 assert.equal(fragment.motionId,clip.id);
 assert.equal(fragment.fxId,clip.id);
 assert.deepEqual(fragment.weaponTypes,clip.weaponTypes);
 assert.equal(Object.isFrozen(fragment.weaponTypes),true);
 assert.equal(productionSkillFragment(fragment.id),null);
 if(fragment.effect==='reanimate'){
  assert.equal(createLabActionPlan(clip,{mana:7}),null);
  assert.equal(createLabActionPlan(clip,{mana:10}).duration,3.95);
  continue;
 }
 const compiled=createLabActionPlan(clip,{mana:7,repeat:2,speed:1.25});
 if(fragment.handlerId==='authored-combat'){
  assert.equal(compiled.steps[0].action,fragment.id);
  assert.equal(compiled.duration,2*clip.duration/1.25);
  assert.equal(compiled.steps.reduce((sum,s)=>sum+s.mana,0),7);
 }else assert.equal(compiled,null);
}
const sweep=skillFragments.getByMotion('claude.combat.gsweep');
assert.equal(skillFragments.get(sweep.id),sweep);
assert.equal(labActionPolicy({...record,id:'unregistered.combat.gsweep'}),null);
assert.equal(labActionPolicy({...record,weaponTypes:['bow']}),null);
assert.equal(labActionPolicy({...record,category:'life'}),null);
assert.equal(createLabActionPlan(record,{fragmentId:'sword.slash'}),null);
assert.equal(createLabActionPlan(record,{fragmentId:'unknown'}),null);
assert.equal(createLabActionPlan(record,{fragmentId:'greatsword.gsweep'}).steps[0].action,'greatsword.gsweep');
assert.equal(skillFragments.resolve('greatsword.gsweep'),sweep);
assert.equal(skillFragments.resolve('claude.combat.gsweep'),null);
assert.equal(skillFragments.resolve('claude.combat.gsweep',{allowLegacyMotion:true}),sweep);
assert.equal(skillFragments.resolve('missing',{allowLegacyMotion:true}),null);
assert.throws(()=>createSkillFragmentRegistry([sweep,sweep]),/Invalid skill fragment/);
assert.throws(()=>createSkillFragmentRegistry([sweep,{...sweep,id:'test.alias'}]),/Duplicate legacy motion alias/);
assert.throws(()=>createSkillFragmentRegistry([{...sweep,handlerId:'unknown'}]),/Invalid skill fragment/);
assert.throws(()=>validateSkillFragmentMotionBindings(createSkillFragmentRegistry([{...sweep,motionId:'missing.motion',fxId:'missing.motion'}]),motionLookup),/Missing or incompatible motion/);
const reusable=createSkillFragmentRegistry([sweep,{...sweep,id:'test.specialized',legacyMotionAlias:false,unlock:{type:'specialized',specializationId:'greatsword'}}]);
assert.equal(validateSkillFragmentMotionBindings(reusable,motionLookup),true);
assert.equal(reusable.get('test.specialized').motionId,sweep.motionId);
assert.equal(reusable.getByMotion(sweep.motionId).id,sweep.id);
assert.equal(productionSkillFragment('thrust').proceduralMotionId,'legacy.thrust');
console.log('skill fragment registration and all authored motion bindings PASS');

// Grade is shared metadata, not execution authority or a cost modifier.
assert.equal(skillFragments.get('greatsword.gspin').grade,'high');
assert.throws(()=>createSkillFragmentRegistry([{...sweep,grade:'bogus'}]),/Invalid fragment grade/);
const oldGradeRecord={...sweep};delete oldGradeRecord.grade;
assert.equal(createSkillFragmentRegistry([oldGradeRecord]).get(sweep.id).grade,'normal');

// Exercise every authored fragment through the same saved composition, paid runner and contact adapter.
import {createResourceSkillRunner} from '../src/core/skill-runner.js';
import {createSkillLibrary} from '../src/core/skill-library.js';
for(const fragment of skillFragments.list().filter(f=>f.timing.mode==='motion'&&!f.effect)){
 const motion=motionLookup.get(fragment.motionId),st=createEntityStats(),target=createEntityStats(),entities=createEntityRegistry(),events=[];
 for(const [id,z,s] of [['player',0,st],['target',1,target]]){const h=createCombatHealth({stats:s});entities.register({id,kind:'test',region:'test',ref:{},capabilities:{stats:s,combat:{...h,body:()=>({x:0,y:0,z,radius:.3,height:1.7})}}});}
 const resolver=createCombatResolver({registry:entities,onHit:e=>events.push(e)});
 const handler=createAuthoredContactHandler({resolver,sourceId:'player',authority:()=>({key:'equipment',basePower:fragment.basePower,reach:2})});
 const context={weaponType:fragment.weaponTypes[0],motionRegistry:motionLookup,canExecute:()=>true};
 const config={discipline:'physical',manaInjection:10,actions:[{action:fragment.id,share:100,repeat:1,speed:1,power:1}]};
 const save={data:{}};createSkillLibrary(save).put({id:'fixture',name:fragment.name,discipline:'physical',version:2,config});
 const runner=createResourceSkillRunner({stats:st,context:()=>context,onStep(step,i,receipt){const castToken={},base={record:motion,castToken};assert.equal(handler({...base,kind:'begin',actionId:step.action,receipt}),true);assert.equal(handler({...base,kind:'begin',actionId:step.action,receipt}),null);
  const kind=['greatsword.gslam','bow.rain'].includes(fragment.id)?'area':fragment.contactKinds[0];const query={...base,kind,origin:{x:0,y:kind==='area'?.85:0,z:kind==='area'?1:0},forward:{x:0,y:0,z:1},from:{x:0,y:.85,z:0},to:{x:0,y:.85,z:2},radius:.12};if(kind==='area')query.radius=2;handler(query);handler(query);
 }});
 assert.equal(runner.start(createSkillLibrary(save).get('fixture').config).ok,true);runner.advance(0);runner.advance(motion.duration);assert.equal(events.length,1);assert.equal(events[0].skillId,fragment.id);assert.equal(st.current('mana'),90);assert(target.current('health')<target.maximum('health'));
}

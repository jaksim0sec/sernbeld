import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {manaNatureProfiles,getManaNature,defaultManaNature,resolveManaNature,tintMagicColor} from '../src/core/mana-natures.js';
import {skillImpactStyle,skillFragments,effectResources} from '../src/core/skill-fragments.js';
import {compileSkill,validateSkill} from '../src/core/skill-engine.js';
import {createSkillLibrary} from '../src/core/skill-library.js';
import {createLabActionPlan,executeThrustStage} from '../src/core/combat-actions.js';
import {createResourceSkillRunner,createResourceActionRunner} from '../src/core/skill-runner.js';
import {createEntityStats} from '../src/core/entity-stats.js';
import {createEntityRegistry} from '../src/core/entity-registry.js';
import {createCombatResolver,createCombatHealth} from '../src/core/combat-resolver.js';

const motions=JSON.parse(readFileSync(new URL('../assets/motions/claude-v1/combat.json',import.meta.url),'utf8'));
assert.equal(manaNatureProfiles.length,6);
assert.deepEqual(manaNatureProfiles.map(p=>p.color),['#65C9D8','#FF9950','#B88CFF','#FFD27A','#6FE3A8','#E44959']);
for(const record of motions){
 const baseline=resolveManaNature({mana:10,motionId:record.id});
 const fragment=skillFragments.getByMotion(record.id)??effectResources.getByMotion(record.id);assert.equal(skillImpactStyle(record.id),fragment.impactStyle);assert.equal(skillImpactStyle(fragment.id),fragment.impactStyle);
 assert.equal(baseline.natureId,defaultManaNature(record.id));
 for(const profile of manaNatureProfiles){
  const v=resolveManaNature({mana:10,motionId:record.id,natureId:profile.id});
  assert.equal(v.natureId,profile.id);
  assert.equal(tintMagicColor(v.visualStyle.sourcePrimary,v.visualStyle),profile.color.toLowerCase());
  assert.equal(tintMagicColor('#ffffff',v.visualStyle),'#ffffff');
  assert.equal(tintMagicColor('#808080',v.visualStyle),'#808080');
  assert.equal(resolveManaNature({mana:0,motionId:record.id,natureId:profile.id}).visualStyle,null);
 }
}
assert.equal(skillImpactStyle('custom.thrust'),'focus');
assert.equal(getManaNature('unknown'),null);
assert.throws(()=>resolveManaNature({mana:1,natureId:'unknown'}),/Invalid/);
assert.throws(()=>resolveManaNature({mana:-1}),/Invalid/);
const config={discipline:'physical',baseAction:'thrust',repeat:2,speed:1,power:1,manaInjection:7,energyDistribution:'even'};
const actor={stamina:100,mana:100,maxMana:100,physicalControl:3,magicControl:0};
const legacy=compileSkill(config,actor);
for(const nature of manaNatureProfiles){
 const c={...config,manaNature:nature.id},plan=compileSkill(c,actor);
 assert.deepEqual({...plan,steps:plan.steps.map(({nature,...step})=>step)},legacy);
 assert.deepEqual(plan.steps.map(s=>s.nature),[nature.id,nature.id]);
 const composite={discipline:'physical',manaInjection:7,actions:[{action:'thrust',share:50,repeat:1,speed:1,power:1,manaNature:nature.id},{action:'thrust',share:50,repeat:1,speed:1,power:1,manaNature:'focus'}]};
 const cp=compileSkill(composite,actor);assert.deepEqual(cp.steps.map(s=>s.nature),[nature.id,'focus']);assert.deepEqual(cp.steps.map(s=>s.mana),[4,3]);
 const save={data:{}};const store=createSkillLibrary(save);
 store.put({id:'new',name:'Test',discipline:'physical',version:2,config:composite});
 assert.deepEqual(createSkillLibrary({data:JSON.parse(JSON.stringify(save.data))}).get('new').config,composite);
}
assert.equal(validateSkill({...config,manaNature:'invalid'},actor).ok,false);
assert.equal(validateSkill({discipline:'physical',manaInjection:0,actions:[{action:'thrust',share:100,repeat:1,speed:1,power:1,manaNature:null}]},actor).ok,false);
for(const motion of motions){
 const repeat=skillFragments.getByMotion(motion.id)?.effect==='reanimate'?1:2;
 const plans=manaNatureProfiles.map(n=>createLabActionPlan(motion,{mana:10,repeat,nature:n.id}));
 if(skillFragments.getByMotion(motion.id)){
  const base=plans[0];
  for(const plan of plans)assert.deepEqual({...plan,steps:plan.steps.map(({nature,...s})=>s)},{...base,steps:base.steps.map(({nature,...s})=>s)});
 }else assert(plans.every(p=>p===null));
}
function resolveHit(nature, mana, authored){
 const registry=createEntityRegistry(),events=[],stats=createEntityStats();
 for(const [id,z,st] of [['a',0,stats],['b',1,createEntityStats()]]){
  const hp=createCombatHealth({stats:st});registry.register({id,kind:'test',region:'test',ref:{},capabilities:{stats:st,combat:{...hp,body:()=>({x:0,y:0,z,radius:.3,height:1.7})}}});
 }
 const resolver=createCombatResolver({registry,onHit:e=>events.push(e)});
 const onStep=(step,index,receipt)=>{
  if(authored){const cast=resolver.begin({sourceId:'a',basePower:14,receipt,skillId:step.action});assert(cast);resolver.area(cast,{x:0,y:.85,z:0},2);}
  else assert(executeThrustStage({resolver,sourceId:'a',receipt,basePower:14,origin:{x:0,y:.85,z:0},forward:{x:0,y:0,z:1},reach:2})?.impact?.hit);
 };
 const runner=authored?createResourceActionRunner({stats,onStep}):createResourceSkillRunner({stats,mastery:()=>({physicalControl:3}),onStep});
 const input=authored?createLabActionPlan(motions.find(m=>m.id==='claude.combat.slash'),{mana,nature}):{...config,repeat:1,manaInjection:mana,manaNature:nature};
 assert.equal(runner.start(input).ok,true);runner.advance(10);
 assert.equal(events.length,1);assert.equal(events[0].nature,mana?nature:null);assert.equal(stats.current('mana'),100-mana);
 assert.deepEqual(events[0].effects,[]);
 return events[0].damage;
}
for(const authored of [true,false]){
 const damage=resolveHit('focus',10,authored);
 for(const n of manaNatureProfiles)assert.equal(resolveHit(n.id,10,authored),damage);
 assert.equal(resolveHit('erosion',0,authored),14);
}
console.log('PASS: six palettes, all 18 motion IDs, save/compile, actual paid contact, mana-zero and no implicit gameplay effects');

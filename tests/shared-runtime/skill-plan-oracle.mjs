import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {compileSkill,validateSkill} from '../../src/core/skill-engine.js';
import {skillFragments} from '../../src/core/skill-fragments.js';
const out=new URL('../../native/shared-runtime/build/authority-content/skill-plan-vectors.txt',import.meta.url);
const f=skillFragments.get('thrust');assert.deepEqual(f.timing,{mode:'procedural',start:.3,interval:.45,recovery:.25});assert.equal(f.staminaBase,8);
const cases=[],actor=(control=0,stamina=100,mana=100)=>({physicalControl:control,magicControl:0,stamina,mana,maxMana:100});
const block=(share,repeat,speed,power,slot=0)=>({action:'thrust',share,repeat,speed,power,slot});
function add(a,mana,blocks,last=false,legacy=false){
 const config=legacy?{discipline:'physical',baseAction:'thrust',repeat:blocks[0].repeat,speed:blocks[0].speed,power:blocks[0].power,manaInjection:mana,energyDistribution:last?'last':'even'}:{discipline:'physical',manaInjection:mana,actions:blocks};
 const v=validateSkill(config,a),plan=v.ok?compileSkill(config,a):null;
 const header=[a.stamina,a.mana,a.maxMana,a.physicalControl,mana,+last,blocks.length,+v.ok];
 const input=blocks.flatMap(b=>[b.action==='thrust'?1:999,b.share,b.repeat,b.speed*4,b.power*4,b.slot,0]);
 const tick=t=>Math.ceil(t*60-1e-9);
 const expected=plan?[tick(plan.duration),plan.cost.stamina,plan.cost.mana,plan.steps.length,...plan.steps.flatMap(s=>[tick(s.at),1,s.power*4,blocks[s.actionIndex??0].speed*4,s.mana,0,s.actionIndex??0])]:[];
 cases.push([...header,...input,...expected].join(' '));
}
for(const control of [0,1,2])for(const repeat of [1,2,3])for(const speed of [.75,1,1.25])for(const power of [.75,1,1.25]){
 add(actor(control),7,[block(100,repeat,speed,power)],false,true);
 add(actor(control),7,[block(100,repeat,speed,power)],true,true);
}
for(const shares of [[33,33,34],[0,50,50],[20,30,50],[100,0,0],[1,2,97]])for(const mana of [0,1,7,99])add(actor(2),mana,shares.map((share,i)=>block(share,i+1,[.75,1,1.25][i],[1.25,1,.75][i],i)));
add(actor(0),4,[block(50,1,1,1,0),block(50,1,1,1,1)]);
add(actor(0,1),4,[block(100,1,1,1)]);
add(actor(0,100,3),4,[block(100,1,1,1)]);
add(actor(0),4,[block(99,1,1,1)]);
add(actor(0),4,[block(50,1,1,1,0),block(50,1,1,1,0)]);
add(actor(0),4,[{...block(100,1,1,1),action:'sword.slash'}]);
writeFileSync(out,cases.length+'\n'+cases.join('\n')+'\n');
console.log('PASS generated',cases.length,'original skill compiler conformance cases');

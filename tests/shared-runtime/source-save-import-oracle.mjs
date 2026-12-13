import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createPlayerStats} from '../../src/core/entity-stats.js';
import {migrateTrialWeaponSave,quarantineWorldTestWeapons} from '../../src/entities/character/training-weapons.js';
const pinned={'core/entity-stats.js':'3d0ce6e88d6fcb122318f783fd82c61c896bb520','entities/character/training-weapons.js':'a1c0295e9c591307f1a7ab56a210711612f7d340'};
for(const [path,sha] of Object.entries(pinned)){
 const b=readFileSync(new URL('../../src/'+path,import.meta.url));
 assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),sha,'source baseline changed: '+path);
}
// Source-only expectations. Not a shared Session import or a Native/WASM pass.
const eq=(actual,expected,label)=>{if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error(label+': '+JSON.stringify(actual));};
const values=s=>{const x=createPlayerStats(s).exportState();return [x.current.health,x.current.mana,x.current.stamina,x.maxOverrides.mana??null];};
eq(values({hp:42,vitals:{mana:15,maxMana:30,stamina:25}}),[42,50,100,null],'legacy 30 sentinel');
eq(values({hp:42,vitals:{mana:15,maxMana:30,stamina:25},stats:{v:1,attributes:{intellect:20},current:{mana:15,stamina:25},maxOverrides:{mana:30}}}),[42,75,25,null],'stats v1 precedence');
eq(values({hp:42,vitals:{mana:18,maxMana:60,stamina:25}}),[42,18,100,60],'non-sentinel override');
eq(values({hp:42,vitals:{mana:0,maxMana:30,stamina:0}}),[42,0,100,null],'zero mana');
const def={training_wand:{baseStats:{power:5},initialGrade:'low'}};
const ids=['plain','receipt','batch','allocation','output','reservation','stock','worn','upgraded','old'];
const mk=(id,extra={})=>({id,definitionId:'training_wand',recordType:'unique',usageType:'long_use',level:1,grade:'low',quality:50,wear:0,traits:[],stats:{power:5},...extra});
const d={combatDemoSwordGranted:true,itemEconomy:{
 records:ids.map(id=>mk(id,id==='worn'?{wear:1}:id==='upgraded'?{level:2}:id==='old'?{definitionId:'trial_wand',stats:{power:99},grade:'high'}:{})),
 holdings:ids.map(id=>({itemRecordId:id,ownerId:'player:local',location:{kind:'inventory'}})),
 transactions:[{result:{recordId:'receipt',recordIds:['batch'],allocations:[{recordId:'allocation'}],outputs:[{recordIds:['output']}]}}],
 reservations:[{allocations:[{recordId:'reservation'}]}],
 offers:[{merchantId:'smith',definitionId:'trial_wand',stockRecordIds:['old']},{merchantId:'smith',definitionId:'training_wand',stockRecordIds:['stock']}]
}};
eq(migrateTrialWeaponSave(d,def),true,'trial migration');
eq(d.itemEconomy.offers,[{merchantId:'smith',definitionId:'training_wand',stockRecordIds:['old','stock']}],'offer merge');
const old=d.itemEconomy.records.find(r=>r.id==='old');
eq([old.definitionId,old.stats,old.grade],['training_wand',{power:5},'low'],'retired long_use stats/grade reset');
eq(quarantineWorldTestWeapons(d,def),true,'quarantine');
eq(d.itemEconomy.records.map(r=>r.id),ids.slice(1),'protected and modified records');
eq(d.itemEconomy.holdings.map(h=>h.itemRecordId),ids.slice(1),'holdings');
eq(d.itemEconomy.quarantine,[{kind:'retired-world-test-weapon',original:mk('plain'),holding:{itemRecordId:'plain',ownerId:'player:local',location:{kind:'inventory'}}}],'recoverable quarantine');
const snapshot=JSON.stringify(d);
eq(quarantineWorldTestWeapons(d,def),false,'idempotence');
eq(JSON.stringify(d),snapshot,'repeat unchanged');
const legacy={inv:{trial_wand:2,training_wand:1},uniqueItems:[{id:'same',itemId:'trial_wand',wear:8}],equip:{right:'trial_wand'}};
eq(migrateTrialWeaponSave(legacy,def),true,'legacy inventory migration');
eq(legacy,{inv:{training_wand:3},uniqueItems:[{id:'same',itemId:'training_wand',wear:8}],equip:{right:'training_wand'}},'legacy ownership and identity');
console.log('PASS original JSON save migration expectations (source only)');

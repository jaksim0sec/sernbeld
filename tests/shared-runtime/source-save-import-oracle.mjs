import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createPlayerStats} from '../../src/core/entity-stats.js';
import {migrateTrialWeaponSave,quarantineWorldTestWeapons,createTrainingDefinitions} from '../../src/entities/character/training-weapons.js';
import {createItemRuntime,extendItemDefinitions} from '../../src/core/shared-items.js';
import {gameClockTick} from '../../src/core/npc-movement.js';
const pinned={'core/npc-movement.js':'b557d85dbcc5c2feeeefd5e6fede507c4428882d','core/shared-items.js':'24baaf43dfc0f2ab9cb91d9e4deaed84a1238f67','core/entity-stats.js':'3d0ce6e88d6fcb122318f783fd82c61c896bb520','entities/character/training-weapons.js':'a1c0295e9c591307f1a7ab56a210711612f7d340'};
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

{
// Produce actual player acquisition/equip state using the original item runtime,
// then pass original JSON (not a manually translated weapon vector) to Session.
const defs=extendItemDefinitions(createTrainingDefinitions()),root={data:{money:2},write:()=>true};
let rt=createItemRuntime(root,()=>defs);rt.initialize();
const [first,second]=rt.createFor(rt.player,'training_wand',2,67),[bow]=rt.createFor(rt.player,'training_bow',1);
assert.equal(first.id,'item:1');assert.equal(second.id,'item:2');assert.equal(bow.id,'item:3');
assert(rt.equip(rt.player,first.id,'right').ok);assert(rt.equip(rt.player,bow.id,'left').ok);
Object.assign(root.data.itemEconomy.records.find(x=>x.id===first.id),{stats:{dmg:7.25,rate:1.125,reach:1.85},wear:99,grade:'high',level:3});
root.data.itemEconomy.records.find(x=>x.id===second.id).wear=100;
rt=createItemRuntime(root,()=>defs);rt.initialize();
assert.equal(rt.equipped('right').id,first.id);assert.equal(rt.equipped('left').id,bow.id);
const snapshot={v:1,hp:42,vitals:{mana:15,maxMana:30},itemEconomy:rt.snapshot()};
const retired=structuredClone(snapshot);retired.itemEconomy.records[0].definitionId='trial_wand';
const migrated=structuredClone(retired);assert(migrateTrialWeaponSave(migrated,defs));
createItemRuntime({data:migrated,write:()=>true},()=>defs).initialize();
assert.deepEqual(migrated.itemEconomy.records[0],{...snapshot.itemEconomy.records[0],stats:{dmg:5,rate:1.4,reach:1.7},grade:'low'});
// Explicitly unsupported components must reject without changing the Session.
const withReceipt=structuredClone(snapshot);withReceipt.itemEconomy.transactions=[{request:{requestId:'trade.a'},result:{ok:true,recordId:'item:1'}}];
const withQuarantine=structuredClone(snapshot);withQuarantine.itemEconomy.quarantine=[{kind:'retired-world-test-weapon',original:structuredClone(snapshot.itemEconomy.records[0]),holding:structuredClone(snapshot.itemEconomy.holdings[0])}];
const withDemo=structuredClone(snapshot);withDemo.combatDemoSwordGranted='invalid';
const withMoney=structuredClone(snapshot);withMoney.itemEconomy.wallets[0].balance=3;
const badAlias=structuredClone(snapshot);badAlias.itemEconomy.records[0].id='Invalid ID';badAlias.itemEconomy.holdings[0].itemRecordId='Invalid ID';
const withTraits=structuredClone(snapshot);withTraits.itemEconomy.records[0].traits=['legacy'];
const withReserve=structuredClone(snapshot);withReserve.itemEconomy.reservations=[{id:'order.a',actorId:'player:local',expiresAt:30,allocations:[{recordId:'item:2',source:'owned',quantity:1}]}];
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-weapon-import-json.txt',import.meta.url),[snapshot,retired,withReceipt,withQuarantine,withDemo,withMoney,badAlias,withTraits,withReserve].map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log('PASS original acquired/equipped durable JSON source fixtures');
}

{
// Actual original starter smith receipt/stock snapshot, including an
// acquired player item before smith seeding (nontrivial record IDs).
const defs=extendItemDefinitions(createTrainingDefinitions()),root={data:{money:16},write:()=>true};
let rt=createItemRuntime(root,()=>defs);rt.initialize();
const [prior]=rt.createFor(rt.player,'training_bow',1,73);
assert.equal(prior.id,'item:1');assert(rt.equip(rt.player,prior.id,'left').ok);
const smith='npc:starter-smith-01';assert(rt.seedMerchant(smith,'smith'));
const offers=rt.merchantOffers(smith);
const buy=(definition,key)=>{
 const offer=offers.find(o=>o.definitionId===definition);
 return {requestId:key,actorId:rt.player,counterpartyId:smith,action:'buy',itemRecordId:offer.stockRecordIds[0],quantity:1,expectedUnitPrice:offer.customerBuyPrice};
};
const sword=buy('training_sword','purchase.sword'),wand=buy('training_wand','purchase.wand');
assert.equal(sword.itemRecordId,'item:2');assert.equal(wand.itemRecordId,'item:5');
assert(rt.trade(sword).ok);assert(rt.trade(wand).ok);assert(rt.equip(rt.player,wand.itemRecordId,'right').ok);
const snapshot={v:1,hp:42,vitals:{mana:15,maxMana:30},itemEconomy:rt.snapshot()};
assert.equal(rt.balance(),9);assert.equal(rt.balance(smith),107);
root.data=structuredClone(root.data);rt=createItemRuntime(root,()=>defs);rt.initialize();
assert(rt.trade(sword).ok);assert(rt.trade(wand).ok);assert.deepEqual(rt.snapshot(),snapshot.itemEconomy);
assert(rt.seedMerchant(smith,'smith'));assert.deepEqual(rt.snapshot(),snapshot.itemEconomy);
const badTotal=structuredClone(snapshot);badTotal.itemEconomy.transactions[0].result.total=4;
const badStock=structuredClone(snapshot);badStock.itemEconomy.offers.find(o=>o.definitionId==='training_wand').stockRecordIds=['item:5'];
const badWallet=structuredClone(snapshot);badWallet.itemEconomy.wallets.find(w=>w.ownerId===rt.player).balance=10;
const badReceipt=structuredClone(snapshot);badReceipt.itemEconomy.transactions[1].request.requestId=sword.requestId;
const modifiedSold=structuredClone(snapshot);
Object.assign(modifiedSold.itemEconomy.records.find(r=>r.id===wand.itemRecordId),{
 wear:99,level:4,grade:'rare',quality:82,stats:{dmg:8.25,rate:1.125,reach:1.85}
});
const changedRoot={data:structuredClone(modifiedSold),write:()=>true};
const changed=createItemRuntime(changedRoot,()=>defs);changed.initialize();
assert(changed.trade(wand).ok);assert(changed.trade(sword).ok);
assert.deepEqual(changed.snapshot(),modifiedSold.itemEconomy);
assert.equal(changed.equipped('right').wear,99);
assert.equal(changed.balance(),9);assert.equal(changed.balance(smith),107);
const badUnsold=structuredClone(snapshot);badUnsold.itemEconomy.records.find(r=>r.id==='item:3').wear=3;
const missingOffer=structuredClone(snapshot);missingOffer.itemEconomy.offers.pop();
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-smith-import-json.txt',import.meta.url),[snapshot,modifiedSold,badTotal,badStock,badWallet,badReceipt,badUnsold,missingOffer].map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log('PASS original starter smith JSON receipts and idempotent replay fixtures');
}

{
// Actual original migration preserves nonnumeric legacy IDs and authored order.
const defs=extendItemDefinitions(createTrainingDefinitions()),root={data:{v:1,hp:42,money:2,uniqueItems:[
 {id:'legacy:alpha',itemId:'training_wand',state:{}},
 {id:'item:1',itemId:'training_wand',state:{}},
 {id:'legacy:beta',itemId:'training_bow',state:{}}
],nextItemSerial:1},write:()=>true};
let rt=createItemRuntime(root,()=>defs);rt.initialize();
assert.deepEqual(rt.snapshot().records.map(r=>r.id),['legacy:alpha','item:1','legacy:beta']);
assert.equal(rt.snapshot().nextSerial,1);
assert(rt.equipSingleDefinition('training_wand').ok);assert.equal(rt.equipped('right').id,'legacy:alpha');
assert(rt.unequipDefinition('training_wand').ok);
const snapshot=structuredClone(root.data);
assert.equal(rt.createFor(rt.player,'training_bow',1)[0].id,'item:2');
const reversed=structuredClone(snapshot);reversed.itemEconomy.records.reverse();
const check={data:structuredClone(reversed),write:()=>true};rt=createItemRuntime(check,()=>defs);rt.initialize();
assert(rt.equipSingleDefinition('training_wand').ok);assert.equal(rt.equipped('right').id,'item:1');
const duplicate=structuredClone(snapshot);duplicate.itemEconomy.records[1].id='legacy:alpha';
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-weapon-identities-json.txt',import.meta.url),[snapshot,reversed,duplicate].map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log('PASS original legacy item ID / record order / serial allocation fixtures');
}

{
// Exact original game-clock reservation semantics, including an already
// expired lock that remains present until explicit release.
const defs=extendItemDefinitions(createTrainingDefinitions()),root={data:{v:1,hp:42,money:2,clock:{day:2,hour:8+0.5/60}},write:()=>true};
let rt=createItemRuntime(root,()=>defs);rt.initialize();
for(const name of ['training_sword','training_wand','training_bow'])rt.createFor(rt.player,name,1);
const now=gameClockTick(root.data.clock);assert.equal(now,1920);
for(const [definition,operationId,expiresAt] of [['training_sword','order.past',now-1],['training_wand','order.now',now],['training_bow','order.next',now+1]]){
 const p=rt.planSupply({actorId:rt.player,selector:{definitionId:definition},quantity:1});
 assert(p.ok);assert(rt.reserve({actorId:rt.player,operationId,expiresAt,allocations:p.allocations}).ok);
}
const snapshot=structuredClone(root.data);
root.data=structuredClone(snapshot);rt=createItemRuntime(root,()=>defs);rt.initialize();
assert(!rt.equipSingleDefinition('training_wand').ok);
assert.deepEqual(rt.releaseExpiredReservations(now).released,['order.past']);
assert.deepEqual(rt.releaseExpiredReservations(now).released,[]);
assert.deepEqual(rt.releaseExpiredReservations(now+1).released,['order.now']);
assert.deepEqual(rt.releaseExpiredReservations(now+2).released,['order.next']);
const wrongId=structuredClone(snapshot);wrongId.itemEconomy.reservations[0].allocations[0].recordId='item:99';
const badClock=structuredClone(snapshot);badClock.clock.hour=24;
const duplicate=structuredClone(snapshot);duplicate.itemEconomy.reservations.push(structuredClone(duplicate.itemEconomy.reservations[0]));
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-reservation-clock-json.txt',import.meta.url),[snapshot,wrongId,badClock,duplicate].map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log('PASS original logical clock owned reservation expiry fixtures');
}

{
// Original demo cleanup archives the complete record and holding, without
// removing upgraded or reserved instances or replaying grants.
const defs=extendItemDefinitions(createTrainingDefinitions()),root={data:{v:1,hp:42,money:2,clock:{day:1,hour:8},inv:{unknown_item:1}},write:()=>true};
let rt=createItemRuntime(root,()=>defs);rt.initialize();
for(const definition of ['training_wand','training_wand','training_bow','training_wand','training_sword'])rt.createFor(rt.player,definition,1);
root.data.itemEconomy.records[1].wear=2;
rt=createItemRuntime(root,()=>defs);rt.initialize();
const p=rt.planSupply({actorId:rt.player,selector:{definitionId:'training_bow'},quantity:1});
assert(p.ok);assert(rt.reserve({operationId:'demo.lock',actorId:rt.player,allocations:p.allocations,expiresAt:481}).ok);
assert(rt.equip(rt.player,'item:5','right').ok);
const pending=structuredClone(root.data);
pending.combatDemoSwordGranted=true;pending.itemEconomy.records[3].definitionId='trial_wand';pending.itemEconomy.records[3].grade='rare';pending.itemEconomy.records[3].stats.dmg=99;
const cleaned=structuredClone(pending);
assert(migrateTrialWeaponSave(cleaned,defs));assert(quarantineWorldTestWeapons(cleaned,defs));
assert.deepEqual(cleaned.itemEconomy.records.map(r=>r.id),['item:2','item:3']);
assert.deepEqual(cleaned.itemEconomy.quarantine.map(q=>q.original?.id??q.id),['unknown_item','item:1','item:4','item:5']);
assert.equal(cleaned.itemEconomy.quarantine[2].original.definitionId,'training_wand');
assert.equal(cleaned.itemEconomy.quarantine[2].original.stats.dmg,5);
assert.equal(cleaned.itemEconomy.quarantine[3].holding.location.slotId,'right');
assert(!quarantineWorldTestWeapons(cleaned,defs));
rt=createItemRuntime({data:structuredClone(cleaned),write:()=>true},()=>defs);rt.initialize();
assert(!rt.equipped('right'));assert.equal(rt.snapshot().nextSerial,6);
const all={data:{v:1,hp:42,money:2,clock:{day:1,hour:8},combatVisualDemoEquipped:true},write:()=>true};
rt=createItemRuntime(all,()=>defs);rt.initialize();rt.createFor(rt.player,'training_sword',1);
const allCleaned=structuredClone(all.data);assert(quarantineWorldTestWeapons(allCleaned,defs));assert.equal(allCleaned.itemEconomy.records.length,0);
const bad=structuredClone(cleaned);bad.itemEconomy.quarantine[1].holding.itemRecordId='item:99';
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-quarantine-json.txt',import.meta.url),[pending,cleaned,allCleaned,bad].map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log('PASS original demo quarantine / archived record and holding / idempotent reload fixtures');
}

{
// Actual original lot creation, distinct storage/stock records, full and
// partial trades. Keep the generated fixture's catalog to the live town item.
const all=extendItemDefinitions(createTrainingDefinitions()),defs={roadside_mugwort:all.roadside_mugwort,training_wand:all.training_wand};
const root={data:{v:1,hp:42,money:16},write:()=>true},vendor='npc:starter-vendor-01';
let rt=createItemRuntime(root,()=>defs);rt.initialize();assert(rt.seedMerchant(vendor,'vendor'));
const first=rt.createFor(rt.player,'roadside_mugwort',2,67)[0];assert.equal(first.id,'item:1');
root.data.itemEconomy.holdings.find(h=>h.itemRecordId===first.id).location.kind='storage';
rt=createItemRuntime(root,()=>defs);rt.initialize();
const second=rt.createFor(rt.player,'roadside_mugwort',3,67)[0];assert.equal(second.id,'item:2');
const stock=rt.createFor(vendor,'roadside_mugwort',4,67)[0];assert.equal(stock.id,'item:3');
root.data.itemEconomy.offers[0].stockRecordIds=[stock.id];
rt=createItemRuntime(root,()=>defs);rt.initialize();
const unexposed=rt.createFor(vendor,'roadside_mugwort',2,67)[0];assert.equal(unexposed.id,'item:4');
assert.equal(rt.createFor(rt.player,'training_wand',1)[0].id,'item:5');
const snapshot=structuredClone(root.data);
const trade=(id,action,quantity,price,key)=>rt.trade({requestId:key,actorId:rt.player,counterpartyId:vendor,action,itemRecordId:id,quantity,expectedUnitPrice:price});
assert(!trade('item:4','buy',1,4,'trade.unexposed').ok);
assert.equal(trade('item:1','sell',2,2,'trade.full').recordId,'item:3');
assert.equal(trade('item:3','buy',1,4,'trade.split').recordId,'item:2');
assert.equal(rt.snapshot().nextSerial,7);
assert.equal(rt.balance(),16);assert.equal(rt.balance(vendor),100);
assert.deepEqual(rt.snapshot().records.map(r=>[r.id,r.quantity??0]),[['item:2',4],['item:3',5],['item:4',2],['item:5',0]]);
const invalidStock=structuredClone(snapshot);invalidStock.itemEconomy.offers[0].stockRecordIds.push('item:2');
const invalidOwner=structuredClone(snapshot);invalidOwner.itemEconomy.owners[1].id='npc:unknown';
const invalidWallet=structuredClone(snapshot);invalidWallet.itemEconomy.wallets[1].balance=101;
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-lot-import-json.txt',import.meta.url),[snapshot,invalidStock,invalidOwner,invalidWallet].map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log('PASS original mixed lot identity / holding / stock exposure / full and partial trade fixtures');
assert.equal(rt.createFor(rt.player,'roadside_mugwort',1,81)[0].id,'item:7');
assert.equal(trade('item:7','sell',1,2,'trade.retained').recordId,'item:7');
const history=structuredClone(root.data);
assert.equal(history.itemEconomy.nextSerial,8);assert.equal(rt.balance(),18);assert.equal(rt.balance(vendor),98);
root.data=structuredClone(history);rt=createItemRuntime(root,()=>defs);rt.initialize();
assert.equal(trade('item:1','sell',2,2,'trade.full').recordId,'item:3');
assert.equal(trade('item:3','buy',1,4,'trade.split').recordId,'item:2');
assert(!trade('item:1','sell',1,2,'trade.full').ok);
assert.deepEqual(rt.snapshot(),history.itemEconomy);
assert.equal(trade('item:7','buy',1,4,'trade.return').recordId,'item:7');
assert.equal(rt.snapshot().nextSerial,8);assert.equal(rt.balance(),14);
const wrongTotal=structuredClone(history);wrongTotal.itemEconomy.transactions[0].result.total=5;
const wrongWallet=structuredClone(history);wrongWallet.itemEconomy.wallets[0].balance=19;
const duplicateReceipt=structuredClone(history);duplicateReceipt.itemEconomy.transactions[1].request.requestId='trade.full';
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-lot-receipt-json.txt',import.meta.url),[history,wrongTotal,wrongWallet,duplicateReceipt].map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log('PASS original lot receipt reference / vanished input / exact retry / wallet replay fixtures');
}

{
// Actual original partial owned and market lot reservations. A locked
// source lot is not a merge target, even if only part of it is reserved.
const all=extendItemDefinitions({}),defs={roadside_mugwort:all.roadside_mugwort},vendor='npc:starter-vendor-01';
const root={data:{v:1,hp:42,money:16,clock:{day:1,hour:8}},write:()=>true};
let rt=createItemRuntime(root,()=>defs);rt.initialize();assert(rt.seedMerchant(vendor,'vendor'));
assert.equal(rt.createFor(rt.player,'roadside_mugwort',4,67)[0].id,'item:1');
assert.equal(rt.createFor(vendor,'roadside_mugwort',5,67)[0].id,'item:2');
root.data.itemEconomy.records[0].id='legacy:mugwort';
root.data.itemEconomy.holdings[0].itemRecordId='legacy:mugwort';
root.data.itemEconomy.offers[0].stockRecordIds=['item:2'];
rt=createItemRuntime(root,()=>defs);rt.initialize();
const owned=rt.planSupply({actorId:rt.player,selector:{definitionId:'roadside_mugwort'},quantity:2,sourceKinds:['owned']});
assert(owned.ok);assert(rt.reserve({operationId:'lot.owned',actorId:rt.player,allocations:owned.allocations,expiresAt:480}).ok);
assert.equal(rt.createFor(rt.player,'roadside_mugwort',2,67)[0].id,'item:3');
const market=rt.planSupply({actorId:rt.player,selector:{definitionId:'roadside_mugwort'},quantity:3,sourceKinds:['market'],constraints:{accessibleMerchantIds:[vendor]}});
assert(market.ok);assert(rt.registerMarketPolicy('fixture.market',()=>true).ok);
assert(rt.reserve({operationId:'lot.market',actorId:rt.player,policyId:'fixture.market',allocations:market.allocations,expiresAt:481,tick:480}).ok);
const snapshot=structuredClone(root.data);
root.data=structuredClone(snapshot);rt=createItemRuntime(root,()=>defs);rt.initialize();
const buy=(quantity,requestId)=>rt.trade({requestId,actorId:rt.player,counterpartyId:vendor,action:'buy',itemRecordId:'item:2',quantity,expectedUnitPrice:4});
assert(!buy(3,'lot.blocked').ok);
assert.equal(buy(2,'lot.free').recordId,'item:3');
assert.deepEqual(rt.snapshot().records.map(r=>[r.id,r.quantity]),[['legacy:mugwort',4],['item:2',3],['item:3',4]]);
assert.equal(rt.snapshot().nextSerial,5);
assert.deepEqual(rt.releaseExpiredReservations(480).released,[]);
assert.deepEqual(rt.releaseExpiredReservations(481).released,['lot.owned']);
assert.deepEqual(rt.releaseExpiredReservations(482).released,['lot.market']);
const over=structuredClone(snapshot);over.itemEconomy.reservations[1].allocations[0].quantity=6;
const conflict=structuredClone(snapshot);conflict.itemEconomy.reservations[1].id='lot.owned';
const wrongOwner=structuredClone(snapshot);wrongOwner.itemEconomy.reservations[1].allocations[0].merchantId='player:local';
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-lot-reservation-json.txt',import.meta.url),[snapshot,over,conflict,wrongOwner].map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log('PASS original partial lot locks / market stock exclusion / merge prevention / expiry fixtures');
}

{
// Original runtime executes the reserved allocations only after rechecking
// the registered policy. Mixed owned lots/unique items preserve identities.
const all=extendItemDefinitions(createTrainingDefinitions()),defs={roadside_mugwort:all.roadside_mugwort,training_wand:all.training_wand};
const vendor='npc:starter-vendor-01',root={data:{v:1,hp:42,money:16,clock:{day:1,hour:8}},write:()=>true};
let rt=createItemRuntime(root,()=>defs);rt.initialize();assert(rt.seedMerchant(vendor,'vendor'));
assert.equal(rt.createFor(rt.player,'roadside_mugwort',4,67)[0].id,'item:1');
assert.equal(rt.createFor(rt.player,'training_wand',1)[0].id,'item:2');
assert.equal(rt.createFor(vendor,'roadside_mugwort',5,67)[0].id,'item:3');
root.data.itemEconomy.offers[0].stockRecordIds=['item:3'];
rt=createItemRuntime(root,()=>defs);rt.initialize();
const owned=[...rt.planSupply({actorId:rt.player,selector:{definitionId:'roadside_mugwort'},quantity:2}).allocations,
 ...rt.planSupply({actorId:rt.player,selector:{definitionId:'training_wand'},quantity:1}).allocations];
assert(rt.reserve({operationId:'mix.lock',actorId:rt.player,allocations:owned,expiresAt:480}).ok);
const market=rt.planSupply({actorId:rt.player,selector:{definitionId:'roadside_mugwort'},quantity:2,sourceKinds:['market'],constraints:{accessibleMerchantIds:[vendor]}}).allocations;
assert(rt.registerMarketPolicy('fixture.purchase',()=>true).ok);
assert(rt.reserve({operationId:'market.lock',actorId:rt.player,allocations:market,policyId:'fixture.purchase',expiresAt:480,tick:480}).ok);
const snapshot=structuredClone(root.data);
let allowed=false;
rt=createItemRuntime(root,()=>defs);rt.initialize();
assert(rt.registerTransferPolicy('fixture.transfer',()=>allowed).ok);
assert(rt.registerMarketPolicy('fixture.purchase',()=>allowed).ok);
const transfer={operationId:'mix.commit',kind:'transfer',actorId:rt.player,payload:{recipientId:vendor,policyId:'fixture.transfer',reservationId:'mix.lock',tick:480,allocations:owned}};
const purchase={operationId:'market.commit',kind:'purchase',actorId:rt.player,payload:{policyId:'fixture.purchase',reservationId:'market.lock',tick:480,allocations:market}};
assert(!rt.commitOperation(transfer).ok);assert.deepEqual(rt.snapshot(),snapshot.itemEconomy);
assert(!rt.commitOperation(purchase).ok);assert.deepEqual(rt.snapshot(),snapshot.itemEconomy);
allowed=true;
assert(!rt.equip(rt.player,'item:2','right').ok);
const transferred=rt.commitOperation(transfer);assert(transferred.ok);assert.deepEqual(transferred.allocations,[{recordId:'item:4',quantity:2},{recordId:'item:2',quantity:1}]);
const bought=rt.commitOperation(purchase);assert(bought.ok);assert.equal(bought.total,8);assert.deepEqual(bought.allocations,[{recordId:'item:1',quantity:2}]);
assert.equal(rt.snapshot().nextSerial,6);assert.equal(rt.balance(),8);assert.equal(rt.balance(vendor),108);
assert.deepEqual(rt.snapshot().records.map(r=>[r.id,r.quantity??0]),[['item:1',4],['item:2',0],['item:3',3],['item:4',2]]);
const after=structuredClone(root.data);
allowed=false;assert.deepEqual(rt.commitOperation(transfer),transferred);assert.deepEqual(rt.commitOperation(purchase),bought);
assert(!rt.commitOperation({...purchase,payload:{...purchase.payload,tick:481}}).ok);assert.deepEqual(rt.snapshot(),after.itemEconomy);
const invalid=structuredClone(snapshot);invalid.itemEconomy.reservations[0].allocations[1].quantity=2;
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-reserved-operation-json.txt',import.meta.url),[snapshot,invalid].map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log('PASS original mixed reservation transfer / guarded purchase / exact operation retry fixtures');
}

{
// Real source compaction retains per-recipe production counts and exact
// recent receipts, even after the consumed input record disappears.
const all=extendItemDefinitions({}),defs={roadside_mugwort:all.roadside_mugwort,starter_dried_mugwort:all.starter_dried_mugwort};
const actor='npc:starter-alchemy-01',recipe='starter:craft:starter_dried_mugwort';
const root={data:{v:1,hp:42,money:2,clock:{day:1,hour:8}},write:()=>true};
let rt=createItemRuntime(root,()=>defs);rt.initialize();assert(rt.registerActor(actor,'npc',4));
assert.equal(rt.createFor(actor,'roadside_mugwort',201,67)[0].id,'item:1');
assert(rt.registerRecipe(recipe,{inputs:[{definitionId:'roadside_mugwort',quantity:1}],outputs:[{definitionId:'starter_dried_mugwort',quantity:1}],qualityPolicy:x=>x[0].record.quality,validate:()=>true}).ok);
for(let i=0;i<201;i++){
 const allocations=rt.planSupply({actorId:actor,selector:{definitionId:'roadside_mugwort'},quantity:1}).allocations;
 assert(rt.commitOperation({operationId:'produce:'+i,actorId:actor,kind:'produce',payload:{recipeId:recipe,tick:480,seed:i,allocations,inputBindings:allocations.map(a=>({inputIndex:0,recordId:a.recordId,quantity:1}))}}).ok);
}
const history=structuredClone(root.data);
assert.equal(history.itemEconomy.receiptSummary.pruned,81);assert.equal(history.itemEconomy.receiptSummary.produced[actor][recipe],81);
assert.equal(history.itemEconomy.transactions.length,120);assert.equal(history.itemEconomy.transactions[0].request.requestId,'produce:81');
assert.equal(history.itemEconomy.records.length,1);assert.equal(history.itemEconomy.records[0].quantity,201);assert.equal(history.itemEconomy.nextSerial,203);
rt=createItemRuntime({data:structuredClone(history),write:()=>true},()=>defs);rt.initialize();
const replay=history.itemEconomy.transactions[0];assert.deepEqual(rt.commitOperation(replay.request),replay.result);
assert.deepEqual(rt.snapshot(),history.itemEconomy);
const badCount=structuredClone(history);badCount.itemEconomy.receiptSummary.produced[actor][recipe]=82;
const badRecipe=structuredClone(history);badRecipe.itemEconomy.receiptSummary.produced[actor]={'starter:unknown':81};
const badReceipt=structuredClone(history);badReceipt.itemEconomy.transactions[0].result.outputs[0].quality=66;
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-production-history-json.txt',import.meta.url),[history,badCount,badRecipe,badReceipt].map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log('PASS original NPC production history / receipt compaction / vanished inputs fixtures');
}

{
// Real NPC purchase followed by production: the bought lot is consumed,
// but its exact original transaction and wallet deltas remain replayable.
const all=extendItemDefinitions({}),defs={roadside_mugwort:all.roadside_mugwort,starter_dried_mugwort:all.starter_dried_mugwort};
const vendor='npc:starter-vendor-01',actor='npc:starter-alchemy-01',recipe='starter:craft:starter_dried_mugwort';
const root={data:{v:1,hp:42,money:2,clock:{day:1,hour:8}},write:()=>true};
let rt=createItemRuntime(root,()=>defs);rt.initialize();assert(rt.seedMerchant(vendor,'vendor'));assert(rt.registerActor(actor,'npc',4));
assert.equal(rt.createFor(rt.player,'roadside_mugwort',2,67)[0].id,'item:1');
assert.equal(rt.trade({requestId:'player.sale',actorId:rt.player,counterpartyId:vendor,action:'sell',itemRecordId:'item:1',quantity:1,expectedUnitPrice:2}).recordId,'item:2');
const market=rt.planSupply({actorId:actor,selector:{definitionId:'roadside_mugwort'},quantity:1,sourceKinds:['market'],constraints:{accessibleMerchantIds:[vendor]}}).allocations;
assert(rt.registerMarketPolicy('starter:occupation_purchase',()=>true).ok);
assert(rt.reserve({operationId:'npc.lock',actorId:actor,allocations:market,policyId:'starter:occupation_purchase',expiresAt:480,tick:480}).ok);
const purchase={operationId:'npc.purchase',actorId:actor,kind:'purchase',payload:{policyId:'starter:occupation_purchase',reservationId:'npc.lock',tick:480,allocations:market}};
assert.deepEqual(rt.commitOperation(purchase).allocations,[{recordId:'item:2',quantity:1}]);
assert(rt.registerRecipe(recipe,{inputs:[{definitionId:'roadside_mugwort',quantity:1}],outputs:[{definitionId:'starter_dried_mugwort',quantity:1}],qualityPolicy:x=>x[0].record.quality,validate:()=>true}).ok);
const owned=rt.planSupply({actorId:actor,selector:{definitionId:'roadside_mugwort'},quantity:1}).allocations;
assert(rt.commitOperation({operationId:'npc.produce',actorId:actor,kind:'produce',payload:{recipeId:recipe,tick:480,seed:1,allocations:owned,inputBindings:owned.map(a=>({inputIndex:0,recordId:a.recordId,quantity:1}))}}).ok);
const history=structuredClone(root.data);
assert.equal(rt.balance(),4);assert.equal(rt.balance(vendor),102);assert.equal(rt.balance(actor),0);
assert.deepEqual(history.itemEconomy.records.map(r=>r.id),['item:1','item:3']);
rt=createItemRuntime({data:structuredClone(history),write:()=>true},()=>defs);rt.initialize();
assert.deepEqual(rt.commitOperation(purchase),history.itemEconomy.transactions[1].result);assert.deepEqual(rt.snapshot(),history.itemEconomy);
const wrongWallet=structuredClone(history);wrongWallet.itemEconomy.wallets.find(w=>w.ownerId===actor).balance=1;
const wrongPrice=structuredClone(history);wrongPrice.itemEconomy.transactions[1].request.payload.allocations[0].unitPrice=5;
const processed=history.itemEconomy.offers.find(o=>o.definitionId==='starter_dried_mugwort');
assert.equal(processed.customerBuyPrice,6);assert.equal(processed.customerSellPrice,3);
assert.deepEqual(processed.stockRecordIds,[]);
const badOffer=structuredClone(history);badOffer.itemEconomy.offers.find(o=>o.definitionId==='starter_dried_mugwort').customerBuyPrice=7;
const foodOffer=structuredClone(history);foodOffer.itemEconomy.offers.push({merchantId:vendor,definitionId:'starter_mushroom_stew',customerBuyPrice:8,customerSellPrice:4,stockRecordIds:[]});
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-npc-receipt-json.txt',import.meta.url),[history,wrongWallet,wrongPrice,badOffer,foodOffer].map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log('PASS original interleaved NPC purchase / production / wallet history fixtures');
}

{
// Mixed compaction crosses receipt kinds: 201 source productions followed
// by 81 alternating player trades. The oldest 81 remaining productions
// must be folded into the same per-recipe summary, in source order.
const all=extendItemDefinitions({}),defs={roadside_mugwort:all.roadside_mugwort,starter_dried_mugwort:all.starter_dried_mugwort};
const actor='npc:starter-alchemy-01',vendor='npc:starter-vendor-01',recipe='starter:craft:starter_dried_mugwort';
const root={data:{v:1,hp:42,money:500,clock:{day:1,hour:8}},write:()=>true};
let rt=createItemRuntime(root,()=>defs);rt.initialize();assert(rt.registerActor(actor,'npc',4));assert(rt.seedMerchant(vendor,'vendor'));
assert.equal(rt.createFor(actor,'roadside_mugwort',201,67)[0].id,'item:1');
assert(rt.registerRecipe(recipe,{inputs:[{definitionId:'roadside_mugwort',quantity:1}],outputs:[{definitionId:'starter_dried_mugwort',quantity:1}],qualityPolicy:x=>x[0].record.quality,validate:()=>true}).ok);
for(let i=0;i<201;i++){
 const allocations=rt.planSupply({actorId:actor,selector:{definitionId:'roadside_mugwort'},quantity:1}).allocations;
 assert(rt.commitOperation({operationId:'mix.produce:'+i,actorId:actor,kind:'produce',payload:{recipeId:recipe,tick:480,seed:i,allocations,inputBindings:allocations.map(a=>({inputIndex:0,recordId:a.recordId,quantity:1}))}}).ok);
}
const playerLot=rt.createFor(rt.player,'roadside_mugwort',1,80)[0].id;assert.equal(playerLot,'item:203');
const initial=structuredClone(root.data);
for(let i=0;i<81;i++){
 const buy=i%2===1;
 const result=rt.trade({requestId:'mix.trade:'+i,actorId:rt.player,counterpartyId:vendor,action:buy?'buy':'sell',itemRecordId:playerLot,quantity:1,expectedUnitPrice:buy?4:2});
 assert(result.ok);assert.equal(result.recordId,playerLot);
}
const after=rt.snapshot();assert.equal(after.receiptSummary.pruned,162);assert.equal(after.receiptSummary.produced[actor][recipe],162);
assert.equal(after.transactions.length,120);assert.equal(after.transactions[0].request.requestId,'mix.produce:162');
assert.equal(after.transactions[39].request.requestId,'mix.trade:0');assert.equal(after.transactions[119].request.requestId,'mix.trade:80');
assert.equal(rt.balance(),422);assert.equal(rt.balance(vendor),178);assert.equal(after.nextSerial,204);
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-mixed-compaction-json.txt',import.meta.url),JSON.stringify(initial)+'\n');
console.log('PASS original cross-kind receipt compaction / retained production count / chronological keys fixtures');
}

{
// Original reserved production settlement: policy denial leaves the lock,
// a successful retry consumes once, and a consumed input remains replayable.
const all=extendItemDefinitions({}),defs={roadside_mugwort:all.roadside_mugwort,starter_dried_mugwort:all.starter_dried_mugwort};
const actor='npc:starter-alchemy-01',recipe='starter:craft:starter_dried_mugwort';
const root={data:{v:1,hp:42,money:2,clock:{day:1,hour:8}},write:()=>true};
let rt=createItemRuntime(root,()=>defs);rt.initialize();assert(rt.registerActor(actor,'npc',4));
assert.equal(rt.createFor(actor,'roadside_mugwort',1,73)[0].id,'item:1');
const allocations=rt.planSupply({actorId:actor,selector:{definitionId:'roadside_mugwort'},quantity:1}).allocations;
assert(rt.reserve({operationId:'produce.lock',actorId:actor,allocations,expiresAt:480}).ok);
const snapshot=structuredClone(root.data);
let allowed=false;
rt=createItemRuntime(root,()=>defs);rt.initialize();
assert(rt.registerRecipe(recipe,{inputs:[{definitionId:'roadside_mugwort',quantity:1}],outputs:[{definitionId:'starter_dried_mugwort',quantity:1}],qualityPolicy:x=>x[0].record.quality,validate:()=>allowed}).ok);
const cmd={operationId:'produce.commit',actorId:actor,kind:'produce',payload:{recipeId:recipe,tick:480,seed:17,reservationId:'produce.lock',allocations,inputBindings:allocations.map(a=>({inputIndex:0,recordId:a.recordId,quantity:1}))}};
assert(!rt.commitOperation(cmd).ok);assert.deepEqual(rt.snapshot(),snapshot.itemEconomy);
allowed=true;const result=rt.commitOperation(cmd);assert(result.ok);
assert.deepEqual(result.outputs,[{definitionId:'starter_dried_mugwort',quantity:1,quality:73,recordIds:['item:2']}]);
assert.deepEqual(rt.snapshot().records.map(r=>[r.id,r.quantity]),[['item:2',1]]);
const after=rt.snapshot();allowed=false;assert.deepEqual(rt.commitOperation(cmd),result);
assert(!rt.commitOperation({...cmd,payload:{...cmd.payload,seed:18}}).ok);assert.deepEqual(rt.snapshot(),after);
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-reserved-produce-json.txt',import.meta.url),JSON.stringify(snapshot)+'\n');
console.log('PASS original reserved recipe execution / quality / exact retry fixtures');
}

{
// Source acquisition timestamps outlive individual records and use a
// monotonic wall-clock high-water mark, not the logical game minute.
const all=extendItemDefinitions({}),defs={roadside_mugwort:all.roadside_mugwort,wave_cap_mushroom:all.wave_cap_mushroom};
const root={data:{v:1,hp:42,money:2,clock:{day:2,hour:13.5+0.5/60},itemAcquiredAt:{'retired:material':8000000000000000}},write:()=>true};
const rt=createItemRuntime(root,()=>defs);rt.initialize();
assert.equal(rt.createFor(rt.player,'roadside_mugwort',1,50)[0].id,'item:1');
assert.equal(rt.createFor(rt.player,'wave_cap_mushroom',1,50)[0].id,'item:2');
assert.equal(gameClockTick(root.data.clock),2250);
assert.deepEqual(root.data.itemAcquiredAt,{'retired:material':8000000000000000,roadside_mugwort:8000000000000001,wave_cap_mushroom:8000000000000002});
const valid=structuredClone(root.data),badTime=structuredClone(valid),badClock=structuredClone(valid);
badTime.itemAcquiredAt.roadside_mugwort=1.25;badClock.clock.day=0;
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-clock-acquired-json.txt',import.meta.url),[valid,badTime,badClock].map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log('PASS original logical clock / acquired timestamp high-water metadata fixtures');
}


{
// Mixed live receipt history: initial silver is insufficient for the
// weapon, but the preceding lot sale pays for it. Preserve chronology.
const all=extendItemDefinitions(createTrainingDefinitions()),defs={roadside_mugwort:all.roadside_mugwort};
for(const id of ['training_sword','training_greatsword','training_bow','training_wand'])defs[id]=all[id];
const vendor='npc:starter-vendor-01',smith='npc:starter-smith-01';
const root={data:{v:1,hp:42,money:2},write:()=>true};
let rt=createItemRuntime(root,()=>defs);rt.initialize();assert(rt.seedMerchant(vendor,'vendor'));assert(rt.seedMerchant(smith,'smith'));
const lot=rt.createFor(rt.player,'roadside_mugwort',3,67)[0];assert.equal(lot.id,'item:5');
const sell=(key)=>rt.trade({requestId:key,actorId:rt.player,counterpartyId:vendor,action:'sell',itemRecordId:lot.id,quantity:1,expectedUnitPrice:2});
assert(sell('mixed.sale.1').ok);assert.equal(rt.balance(),4);
const buy=(definition,key)=>{const o=rt.merchantOffers(smith).find(x=>x.definitionId===definition);return {requestId:key,actorId:rt.player,counterpartyId:smith,action:'buy',itemRecordId:o.stockRecordIds[0],quantity:1,expectedUnitPrice:o.customerBuyPrice}};
const purchase=buy('training_wand','mixed.weapon');const bought=rt.trade(purchase);assert(bought.ok);assert.equal(rt.balance(),0);
assert(sell('mixed.sale.2').ok);assert.equal(rt.balance(),2);
assert(sell('mixed.sale.3').ok);assert.equal(rt.balance(),4);
assert(rt.equip(rt.player,bought.recordId,'left').ok);
const snapshot=structuredClone(root.data);
assert.equal(rt.balance(vendor),94);assert.equal(rt.balance(smith),104);
assert.equal(snapshot.itemEconomy.transactions.length,4);
assert.deepEqual(snapshot.itemEconomy.transactions.map(t=>t.request.requestId),['mixed.sale.1','mixed.weapon','mixed.sale.2','mixed.sale.3']);
rt=createItemRuntime({data:structuredClone(snapshot),write:()=>true},()=>defs);rt.initialize();assert.deepEqual(rt.trade(purchase),bought);
const later=buy('training_sword','mixed.weapon.2');assert(rt.trade(later).ok);assert.equal(rt.balance(),1);assert.equal(rt.balance(smith),107);
const wrongOrder=structuredClone(snapshot);[wrongOrder.itemEconomy.transactions[0],wrongOrder.itemEconomy.transactions[1]]=[wrongOrder.itemEconomy.transactions[1],wrongOrder.itemEconomy.transactions[0]];
const wrongWallet=structuredClone(snapshot);wrongWallet.itemEconomy.wallets.find(w=>w.ownerId===vendor).balance=95;
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-mixed-smith-json.txt',import.meta.url),[snapshot,wrongOrder,wrongWallet].map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log('PASS original mixed equipment and lot receipts / sale-funded purchase chronology');
}


{
// Actual compacted source mixed smith / ordinary trade history. A sold
// weapon survives after its purchase key has aged out of the live window.
const all=extendItemDefinitions(createTrainingDefinitions()),defs={roadside_mugwort:all.roadside_mugwort};
for(const id of ['training_sword','training_greatsword','training_bow','training_wand'])defs[id]=all[id];
const vendor='npc:starter-vendor-01',smith='npc:starter-smith-01';
const root={data:{v:1,hp:42,money:500},write:()=>true};
const rt=createItemRuntime(root,()=>defs);rt.initialize();assert(rt.seedMerchant(vendor,'vendor'));assert(rt.seedMerchant(smith,'smith'));
const lot=rt.createFor(rt.player,'roadside_mugwort',1,67)[0];assert.equal(lot.id,'item:5');
assert(rt.trade({requestId:'prune.sale',actorId:rt.player,counterpartyId:vendor,action:'sell',itemRecordId:lot.id,quantity:1,expectedUnitPrice:2}).ok);
const offer=rt.merchantOffers(smith).find(o=>o.definitionId==='training_wand');
const purchase={requestId:'prune.weapon',actorId:rt.player,counterpartyId:smith,action:'buy',itemRecordId:offer.stockRecordIds[0],quantity:1,expectedUnitPrice:4};
assert(rt.trade(purchase).ok);
const initial=structuredClone(root.data);
for(let i=0;i<199;i++)assert((i%2===0?rt.buyDefinition(vendor,'roadside_mugwort'):rt.sellDefinition(vendor,'roadside_mugwort')).ok);
const final=structuredClone(root.data);
assert.equal(final.itemEconomy.receiptSummary.pruned,81);assert.equal(final.itemEconomy.transactions.length,120);
assert.equal(final.itemEconomy.transactions[0].request.requestId,'trade:6:81');
assert.equal(final.itemEconomy.transactions.at(-1).request.requestId,'trade:6:200');
assert.equal(rt.balance(),296);assert.equal(rt.balance(vendor),300);assert.equal(rt.balance(smith),104);
assert(!rt.trade(purchase).ok); // no live idempotency receipt
const sword=rt.merchantOffers(smith).find(o=>o.definitionId==='training_sword');
assert(rt.trade({...purchase,itemRecordId:sword.stockRecordIds[0],expectedUnitPrice:3}).ok);
assert.equal(rt.balance(),293);assert.equal(rt.balance(smith),107);
const bad=structuredClone(final);bad.itemEconomy.wallets.find(w=>w.ownerId===vendor).balance++;
const ambiguous={data:structuredClone(final),write:()=>true};const ar=createItemRuntime(ambiguous,()=>defs);ar.initialize();
ar.createFor(ar.player,'training_wand',1,50);
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-pruned-smith-json.txt',import.meta.url),[initial,final,bad,ambiguous.data].map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log('PASS original mixed smith receipt pruning / stock ownership / expired key reuse');
}


{
// Date.now is a wall-clock metadata input, not a simulation tick. The
// original acquires only on quantity gain; selling and failed buys do not stamp.
const all=extendItemDefinitions({}),defs={roadside_mugwort:all.roadside_mugwort};
const vendor='npc:starter-vendor-01',root={data:{v:1,hp:42,money:16,itemAcquiredAt:{'retired:material':8000000000000000}},write:()=>true};
const now=Date.now;Date.now=()=>1700000000000;
try{
 const rt=createItemRuntime(root,()=>defs);rt.initialize();assert(rt.seedMerchant(vendor,'vendor'));
 const id=rt.createFor(rt.player,'roadside_mugwort',1,67)[0].id;
 assert(rt.sellDefinition(vendor,'roadside_mugwort').ok);
 const initial=structuredClone(root.data);
 assert.equal(initial.itemAcquiredAt.roadside_mugwort,8000000000000001);
 assert(rt.buyDefinition(vendor,'roadside_mugwort').ok);
 assert.equal(root.data.itemAcquiredAt.roadside_mugwort,8000000000000002);
 assert(rt.sellDefinition(vendor,'roadside_mugwort').ok);
 assert.equal(root.data.itemAcquiredAt.roadside_mugwort,8000000000000002);
 Date.now=()=>8000000000000100;
 assert(rt.buyDefinition(vendor,'roadside_mugwort').ok);
 assert.equal(root.data.itemAcquiredAt.roadside_mugwort,8000000000000100);
 assert(!rt.buyDefinition(vendor,'roadside_mugwort').ok);
 assert.equal(root.data.itemAcquiredAt.roadside_mugwort,8000000000000100);
 writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-live-acquired-json.txt',import.meta.url),JSON.stringify(initial)+'\n');
 console.log('PASS original live acquisition / gain only / wall time and high-water mark');
}finally{Date.now=now}
}


{
// A valid general durable-offer checkpoint, not a new authored world offer.
const all=extendItemDefinitions(createTrainingDefinitions()),defs={roadside_mugwort:all.roadside_mugwort};
for(const id of ['training_sword','training_greatsword','training_bow','training_wand'])defs[id]=all[id];
const vendor='npc:starter-vendor-01',smith='npc:starter-smith-01';
const root={data:{v:1,hp:42,money:16,clock:{day:1,hour:8}},write:()=>true};
let rt=createItemRuntime(root,()=>defs);rt.initialize();assert(rt.seedMerchant(vendor,'vendor'));assert(rt.seedMerchant(smith,'smith'));
root.data.itemEconomy.offers.push({merchantId:vendor,definitionId:'training_wand',customerBuyPrice:7,customerSellPrice:3,minimumQuality:30,stockRecordIds:[]});
const id=rt.merchantOffers(smith).find(o=>o.definitionId==='training_wand').stockRecordIds[0];
const buy={requestId:'durable.first',actorId:rt.player,counterpartyId:smith,action:'buy',itemRecordId:id,quantity:1,expectedUnitPrice:4};
assert(rt.trade(buy).ok);
let w=root.data.itemEconomy.records.find(r=>r.id===id);w.wear=17;w.quality=82;w.level=3;w.grade='rare';w.stats={dmg:8.25,rate:1.125,reach:1.85};
const initial=structuredClone(root.data),sell={requestId:'durable.resale',actorId:rt.player,counterpartyId:vendor,action:'sell',itemRecordId:id,quantity:1,expectedUnitPrice:3};
assert(rt.equip(rt.player,id,'left').ok);assert(!rt.trade(sell).ok);assert(rt.unequipDefinition('training_wand').ok);
assert(rt.trade(sell).ok);assert.equal(rt.balance(),15);assert.equal(rt.balance(vendor),97);
assert.equal(root.data.itemEconomy.holdings.find(h=>h.itemRecordId===id).ownerId,vendor);
assert.deepEqual(rt.merchantOffers(vendor).find(o=>o.definitionId==='training_wand').stockRecordIds,[id]);
const sold=structuredClone(root.data);
const direct={requestId:'durable.rebuy',actorId:rt.player,counterpartyId:vendor,action:'buy',itemRecordId:id,quantity:1,expectedUnitPrice:7};
assert(rt.trade(direct).ok);assert.equal(rt.balance(),8);
assert.deepEqual(root.data.itemEconomy.records.find(r=>r.id===id),w);
const rebought=structuredClone(root.data);
root.data=structuredClone(sold);rt=createItemRuntime(root,()=>defs);rt.initialize();
assert(rt.registerMarketPolicy('fixture:durable_market',()=>true).ok);
const a=rt.planSupply({actorId:rt.player,selector:{definitionId:'training_wand'},quantity:1,sourceKinds:['market'],constraints:{accessibleMerchantIds:[vendor]}}).allocations;
assert.equal(a[0].recordId,id);
assert(rt.reserve({operationId:'durable.lock',actorId:rt.player,allocations:a,expiresAt:480,policyId:'fixture:durable_market',tick:480}).ok);
const locked=structuredClone(root.data);assert(!rt.trade(direct).ok);
const q={operationId:'durable.reserved',actorId:rt.player,kind:'purchase',payload:{policyId:'fixture:durable_market',allocations:a,reservationId:'durable.lock',tick:480}};
assert(rt.commitOperation(q).ok);assert.equal(rt.balance(),8);
const settled=structuredClone(root.data);
assert.equal(settled.itemEconomy.records.find(r=>r.id===id).wear,17);
const bad=structuredClone(sold);bad.itemEconomy.offers.find(o=>o.merchantId===vendor&&o.definitionId==='training_wand').stockRecordIds=['item:1'];
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-durable-market-json.txt',import.meta.url),[initial,sold,rebought,locked,settled,bad].map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log('PASS original general durable market / modified instance resale / reserved repurchase');
}

// Uses actual source scheduler + authored handlers over the generated town anchors.
await import('./source-scheduler-oracle.mjs');

import {createTrainingDefinitions,migrateTrialWeaponSave} from '../src/entities/character/training-weapons.js';
import {createItemRuntime,extendItemDefinitions,gradeRegistry,getGrade,itemDefinitionGrade} from '../src/core/shared-items.js';
function runTests(createItemRuntime,extendItemDefinitions){
 let n=0;const assert=(c,m)=>{if(!c)throw Error(m)};const eq=(a,b,m)=>assert(JSON.stringify(a)===JSON.stringify(b),m);
 const items=extendItemDefinitions({flower:{kind:'material',rarity:'common',name:'flower',value:2},sword:{kind:'weapon',rarity:'common',name:'sword',value:15,price:15,dmg:14,rate:1.6,reach:2.1}});
 const save={data:{v:1,inv:{flower:3,sword:2,unknown:9},money:20,equip:{right:'sword'},uniqueItems:[{id:'unique:9',itemId:'sword',state:{name:'old'}},{id:'unique:10',itemId:'flower',state:{note:'keepsake'}}]},write(){return true}};
 const s=createItemRuntime(save,()=>items);s.initialize();assert(s.count('flower')===3&&s.count('sword')===3&&s.balance()===20,'migration');assert(s.equipped('right').definitionId==='sword','equip migration');assert(!('inv' in save.data)&&s.snapshot().quarantine[0].original===9,'no duplicate inventory and unknown preservation');assert(s.holdingsFor(s.player).some(x=>x.record.legacyState?.note==='keepsake'),'keepsake preservation');n++;
 const before=s.snapshot();s.initialize();eq(s.snapshot(),before,'idempotent migration');n++;
 s.add('flower',2,90);s.add('flower',1,90);assert(s.holdingsFor(s.player).filter(x=>x.record.definitionId==='flower'&&x.record.recordType==='lot').length===2,'quality merging');n++;
 s.seedMerchant('npc:vendor','vendor');s.seedMerchant('npc:smith','smith');const result=s.sellDefinition('npc:vendor','flower');assert(result.ok&&s.count('flower')===5&&s.balance()===22&&s.balance('npc:vendor')===98,'sell');n++;
 const tx=s.snapshot().transactions[0],snap=s.snapshot();eq(s.trade(tx.request),tx.result,'replay');eq(s.snapshot(),snap,'no duplicate trade');assert(!s.trade({...tx.request,quantity:2}).ok,'collision');n++;
 const buy=s.buyDefinition('npc:smith','sword');assert(buy.ok&&s.count('sword')===4&&s.balance()===7&&s.balance('npc:smith')===115,'buy');assert(!s.buyDefinition('npc:smith','sword').ok,'finite stock');n++;
 assert(!s.equip('npc:smith',buy.recordId,'left').ok,'ownership');assert(s.equip(s.player,buy.recordId,'left').ok,'equip');assert(s.equipped('left').id===buy.recordId,'specific ID');n++;
 s.add('roadside_mugwort',3,85);assert(s.findDefinitions({requiredTags:['purpose.medicine']}).length===2,'tag lookup');assert(s.findAvailable({actorId:s.player,requiredTags:['purpose.medicine'],minimumQuality:80,quantity:3}).length===1,'quality lookup');n++;
 const restored=createItemRuntime({data:JSON.parse(JSON.stringify(save.data))},()=>items);eq(restored.snapshot(),s.snapshot(),'restore');n++;
 const initial=s.snapshot();save.write=()=>false;assert(!s.sellDefinition('npc:vendor','flower').ok,'write failure');eq(s.snapshot(),initial,'rollback');n++;
 const npc='npc:customer';save.write=()=>true;s.registerActor(npc,'npc',20);const offer=s.merchantOffers('npc:vendor').find(o=>o.definitionId==='flower');const res=s.trade({requestId:'npc:purchase:1',actorId:npc,counterpartyId:'npc:vendor',action:'buy',itemRecordId:offer.stockRecordIds[0],quantity:1,expectedUnitPrice:4});assert(res.ok&&s.balance(npc)===16&&s.count('flower',npc)===1,'NPC uses common trade');n++;
 const harvested=s.gather('herb:1','roadside_mugwort',2,73,1000,100);assert(harvested.ok,'gather');const gathered=s.snapshot();assert(!s.gather('herb:1','roadside_mugwort',2,73,1050,100).ok,'duplicate harvest');eq(gathered,s.snapshot(),'harvest unchanged');save.write=()=>false;assert(!s.gather('herb:2','roadside_mugwort',1,55,1200,100).ok,'failed harvest');assert(!save.data.picked['herb:2'],'harvest rollback');n++;
 return n;
}
console.log('PASS shared item runtime: '+runTests(createItemRuntime,extendItemDefinitions)+' scenarios');

function runSupplyTests(){
 const assert=(condition,message)=>{if(!condition)throw Error(message)};
 const defs=extendItemDefinitions({flower:{kind:'material',rarity:'common',name:'flower',value:2}});
 const save={data:{v:1,npcStates:{a:{lineI:7}},regionEntities:{old:true}},write(){return true}};
 const events=[];const s=createItemRuntime(save,()=>defs,{emit:(...args)=>events.push(args)});
 s.initialize();s.registerActor('npc:a','npc',20);s.seedMerchant('npc:vendor','vendor');
 s.add('flower',2,40);s.add('flower',2,70);s.add('flower',1,80);
 const plan=s.planSupply({actorId:s.player,selector:{definitionId:'flower',minQuality:60},quantity:3});
 assert(plan.ok&&plan.allocations.length===2&&plan.allocations.reduce((n,a)=>n+a.quantity,0)===3,'multi-lot supply');
 assert(!s.planSupply({actorId:s.player,selector:{definitionId:'flower',minQuality:60},quantity:4}).ok,'quality shortage');
 const reservation={operationId:'lock:1',actorId:s.player,allocations:plan.allocations,expiresAt:20};
 assert(s.reserve(reservation).ok&&s.reserve(reservation).ok,'reservation idempotency');
 assert(!s.reserve({...reservation,expiresAt:21}).ok,'reservation conflict');
 assert(!s.take('flower',3),'reserved quantity protected from take');
 const sale={requestId:'sale:1',actorId:s.player,counterpartyId:'npc:vendor',action:'sell',itemRecordId:plan.allocations[0].recordId,quantity:1,expectedUnitPrice:2};
 assert(s.trade(sale).reason==='reserved','reserved quantity protected from trade');
 s.add('flower',1,70);
 assert(s.holdingsFor(s.player).filter(x=>x.record.quality===70).length===2,'reserved identity preserved from merge');
 const reloaded=createItemRuntime({data:JSON.parse(JSON.stringify(save.data)),write(){return true}},()=>defs);
 assert(!reloaded.trade(sale).ok,'reservation survives reload');
 assert(s.release('lock:1').ok&&s.trade(sale).ok,'release permits trade');
 const before=JSON.stringify(save.data),count=events.length;
 save.write=()=>{save.data.npcStates.a.lineI=999;save.data.regionEntities.new=true;save.data.newRoot=1;return false};
 assert(s.sellDefinition('npc:vendor','flower').reason==='save_failed','failed save');
 assert(JSON.stringify(save.data)===before&&events.length===count,'rollback all save roots and notifications');
 save.write=()=>{save.data.npcStates.a.lineI=100;throw Error('storage')};
 assert(s.gather('herb:2','flower',1,40,1000,100).reason==='save_failed','failed gather');
 assert(JSON.stringify(save.data)===before&&events.length===count,'gather rollback all roots');
 save.write=()=>true;
 const market=s.planSupply({actorId:'npc:a',selector:{definitionId:'flower'},quantity:1,sourceKinds:['market'],constraints:{accessibleMerchantIds:['npc:vendor']}});
 assert(market.ok&&market.allocations[0].source==='market','market planning');
 assert(!s.planSupply({actorId:'npc:a',selector:{definitionId:'flower'},quantity:1,sourceKinds:['market']}).ok,'market access explicit');
 return 14;
}
console.log('PASS shared item supply and rollback: '+runSupplyTests()+' checks');

function runTransferOperationTests(){
 const assert=(v,m)=>{if(!v)throw Error(m)};
 const defs=extendItemDefinitions({flower:{kind:'material',rarity:'common',name:'flower',value:2},sword:{kind:'weapon',rarity:'common',name:'sword',value:15,price:15,dmg:14,rate:1.6,reach:2.1}});
 const save={data:{v:1,money:15,npcStates:{a:{lineI:1}}},write(){return true}};
 const events=[];const s=createItemRuntime(save,()=>defs,{emit:(...a)=>events.push(a)});
 s.initialize();s.registerActor('npc:a','npc',7);
 s.add('flower',2,40);s.add('flower',3,70);s.add('sword',1,91);
 const plan=s.planSupply({actorId:s.player,selector:{definitionId:'flower'},quantity:4});
 const cmd={operationId:'operation:1',kind:'transfer',actorId:s.player,payload:{recipientId:'npc:a',allocations:plan.allocations,policyId:'test:give',tick:1}};
 assert(s.commitOperation(cmd).reason==='unsupported','unregistered policy rejected');
 assert(s.registerTransferPolicy('test:give',(q,data)=>q.payload.recipientId==='npc:a'&&data.npcStates.a.lineI===1).ok,'register policy');
 const before=JSON.stringify(save.data),notices=events.length;
 assert(s.canExecute(cmd).ok&&JSON.stringify(save.data)===before&&events.length===notices,'canExecute pure');
 save.write=()=>{save.data.npcStates.a.lineI=99;return false};
 assert(s.commitOperation(cmd).reason==='save_failed'&&JSON.stringify(save.data)===before&&events.length===notices,'transfer rollback');
 save.write=()=>true;
 assert(s.reserve({operationId:'hold:1',actorId:s.player,allocations:plan.allocations,expiresAt:5}).ok,'reserve multi-lot');
 assert(s.commitOperation(cmd).reason==='reserved','direct transfer cannot bypass reservation');
 const reserved={...cmd,payload:{...cmd.payload,reservationId:'hold:1'}};
 assert(s.commitOperation({...reserved,payload:{...reserved.payload,tick:6}}).reason==='stale','expired reservation rejected');
 const result=s.commitOperation(reserved);
 assert(result.ok&&s.count('flower')===1&&s.count('flower','npc:a')===4&&s.balance()===15&&s.balance('npc:a')===7,'multi-lot transfer and money conservation');
 assert(s.snapshot().reservations.length===0,'reservation released on commit');
 assert(s.holdingsFor('npc:a').filter(x=>x.record.definitionId==='flower').map(x=>x.record.quality).sort().join(',')==='40,70','quality preserved');
 const snap=JSON.stringify(save.data),noticeAfter=events.length;
 assert(JSON.stringify(s.commitOperation(reserved))===JSON.stringify(result)&&JSON.stringify(save.data)===snap&&events.length===noticeAfter,'replay no effects');
 assert(s.commitOperation({...reserved,payload:{...reserved.payload,tick:2}}).reason==='request_id_conflict','operation conflict');
 const restored=createItemRuntime({data:JSON.parse(snap),write(){throw Error('must not write')}},()=>defs);
 assert(JSON.stringify(restored.commitOperation(reserved))===JSON.stringify(result),'replay across reload without policy or write');
 const sword=s.holdingsFor(s.player).find(x=>x.record.definitionId==='sword').record;
 const swordPlan=s.planSupply({actorId:s.player,selector:{definitionId:'sword'},quantity:1});
 const swordResult=s.commitOperation({...cmd,operationId:'operation:2',payload:{...cmd.payload,allocations:swordPlan.allocations}});
 assert(swordResult.ok&&JSON.stringify(s.holdingsFor('npc:a').find(x=>x.record.id===sword.id).record)===JSON.stringify(sword),'unique identity and attributes preserved');
 return 14;
}
console.log('PASS shared item transfer operations: '+runTransferOperationTests()+' checks');

function runProductionTests(){
 const a=(v,m)=>{if(!v)throw Error(m)};
 const defs=extendItemDefinitions({flower:{kind:'material',rarity:'common',name:'flower',value:2},food:{kind:'material',rarity:'common',name:'food',value:4,category:'food'}});
 const save={data:{v:1,npcStates:{a:{needs:{hunger:80},lineI:2}}},write(){return true}};
 const events=[],s=createItemRuntime(save,()=>defs,{emit:(...args)=>events.push(args)}),actorId='npc:a';
 s.initialize();s.registerActor(actorId);s.createFor(actorId,'flower',2,40);s.createFor(actorId,'flower',2,80);
 const plan=s.planSupply({actorId,selector:{definitionId:'flower'},quantity:3});
 const allocations=plan.allocations;
 const bindings=[{inputIndex:0,recordId:allocations[0].recordId,quantity:2},{inputIndex:1,recordId:allocations[1].recordId,quantity:1}];
 const prod={operationId:'make:1',actorId,kind:'produce',payload:{recipeId:'test:recipe',allocations,inputBindings:bindings,seed:5,tick:2}};
 a(s.commitOperation(prod).reason==='unsupported','no recipe, no production');
 a(!s.registerRecipe('test:invalid',{inputs:[{definitionId:'flower',quantity:0}],outputs:[{definitionId:'food',quantity:1}],qualityPolicy:()=>80,validate:()=>true}).ok,'invalid recipe registration');
 a(s.registerRecipe('test:recipe',{inputs:[{definitionId:'flower',quantity:2},{definitionId:'flower',quantity:1,minQuality:70}],outputs:[{definitionId:'food',quantity:1}],qualityPolicy:()=>60,validate:(_q,d)=>d.npcStates.a.lineI===2}).ok,'recipe registration');
 a(s.commitOperation({...prod,payload:{...prod.payload,inputBindings:[...bindings,{...bindings[0]}]}}).reason==='input_mismatch','duplicate input rejected');
 a(s.commitOperation({...prod,payload:{...prod.payload,inputBindings:[{...bindings[0],inputIndex:1},{...bindings[1],inputIndex:0}]}}).reason==='input_mismatch','wrong ingredient quality rejected');
 a(s.reserve({operationId:'make:hold',actorId,allocations,expiresAt:4}).ok,'reserve ingredients');
 const reserved={...prod,payload:{...prod.payload,reservationId:'make:hold'}};
 const before=JSON.stringify(save.data),n=events.length;
 a(s.canExecute(reserved).ok&&JSON.stringify(save.data)===before,'pure production check');
 save.write=()=>{save.data.npcStates.a.lineI=99;throw Error('failed')};
 a(s.commitOperation(reserved).reason==='save_failed'&&JSON.stringify(save.data)===before&&events.length===n,'production atomic rollback');
 save.write=()=>true;
 const receipt=s.commitOperation(reserved);
 a(receipt.ok&&s.count('flower',actorId)===1&&s.count('food',actorId)===1&&s.snapshot().reservations.length===0,'production atomically completes');
 a(s.holdingsFor(actorId).find(x=>x.record.definitionId==='food').record.quality===60,'quality policy');
 const after=JSON.stringify(save.data);
 a(JSON.stringify(s.commitOperation(reserved))===JSON.stringify(receipt)&&JSON.stringify(save.data)===after,'production idempotent');
 const foodPlan=s.planSupply({actorId,selector:{definitionId:'food'},quantity:1});
 const meal={operationId:'meal:1',actorId,kind:'consume',payload:{policyId:'test:meal',allocations:foodPlan.allocations}};
 a(s.commitOperation(meal).reason==='unsupported','no consumption effect without policy');
 a(s.registerConsumptionPolicy('test:meal',{input:{definitionId:'food',quantity:1},effect:{needId:'hunger',delta:-35,min:0,max:100},validate:()=>true}).ok,'consumption registration');
 const mealBefore=JSON.stringify(save.data),mealEvents=events.length;
 save.write=()=>false;
 a(s.commitOperation(meal).reason==='save_failed'&&JSON.stringify(save.data)===mealBefore&&events.length===mealEvents,'food and need rollback together');
 save.write=()=>true;
 const mealResult=s.commitOperation(meal);
 a(mealResult.ok&&s.count('food',actorId)===0&&save.data.npcStates.a.needs.hunger===45&&save.data.npcStates.a.lineI===2,'real consumption and need effect');
 const restored=createItemRuntime({data:JSON.parse(JSON.stringify(save.data)),write(){throw Error('replay must not save')}},()=>defs);
 a(JSON.stringify(restored.commitOperation(meal))===JSON.stringify(mealResult),'consumption replay after reload');
 return 16;
}
console.log('PASS shared item production and consumption: '+runProductionTests()+' checks');

function runMarketTests(){
 const a=(v,m)=>{if(!v)throw Error(m)};
 const defs=extendItemDefinitions({flower:{kind:'material',rarity:'common',name:'flower',value:2}});
 const save={data:{v:1,money:30},write(){return true}};
 const s=createItemRuntime(save,()=>defs);
 s.initialize();s.seedMerchant('npc:vendor','vendor');s.registerActor('npc:buyer','npc',30);s.registerActor('npc:other','npc',30);
 for(const quality of [40,80]){
  s.add('flower',2,quality);const r=s.holdingsFor(s.player).find(x=>x.record.definitionId==='flower'&&x.record.quality===quality).record;
  a(s.trade({requestId:'stock:'+quality,actorId:s.player,counterpartyId:'npc:vendor',action:'sell',itemRecordId:r.id,quantity:2,expectedUnitPrice:2}).ok,'stock setup');
 }
 let open=true;
 a(s.registerMarketPolicy('test:market',q=>open&&q.payload.allocations.every(a=>a.merchantId==='npc:vendor')).ok,'market policy');
 const actorId='npc:buyer',plan=s.planSupply({actorId,selector:{definitionId:'flower'},sourceKinds:['market'],constraints:{accessibleMerchantIds:['npc:vendor']},quantity:3});
 a(plan.ok&&plan.allocations.length===2,'multi-lot market plan');
 const cmd={operationId:'buy:multi',actorId,kind:'purchase',payload:{allocations:plan.allocations,policyId:'test:market',tick:5}};
 const lock={operationId:'market:hold',actorId,allocations:plan.allocations,expiresAt:6,policyId:'test:market',tick:4};
 a(s.reserve(lock).ok,'market reservation');
 const other={requestId:'other:buy',actorId:'npc:other',counterpartyId:'npc:vendor',action:'buy',itemRecordId:plan.allocations[0].recordId,quantity:1,expectedUnitPrice:4};
 a(s.trade(other).reason==='reserved','existing trade respects market reservation');
 const reserved={...cmd,payload:{...cmd.payload,reservationId:'market:hold'}};
 open=false;a(s.commitOperation(reserved).reason==='unreachable','access revalidated at completion');
 open=true;
 const before=JSON.stringify(save.data);
 save.write=()=>false;a(s.commitOperation(reserved).reason==='save_failed'&&JSON.stringify(save.data)===before,'market failure rollback');save.write=()=>true;
 const merchantBefore=s.balance('npc:vendor'),receipt=s.commitOperation(reserved);
 a(receipt.ok&&receipt.total===12&&s.balance(actorId)===18&&s.balance('npc:vendor')===merchantBefore+12&&s.count('flower',actorId)===3&&s.count('flower','npc:vendor')===1,'market atomic transfer and money');
 a(s.snapshot().reservations.length===0,'market lock consumed');
 a(JSON.stringify(s.commitOperation(reserved))===JSON.stringify(receipt),'market replay');
 const remainder=s.planSupply({actorId:'npc:other',selector:{definitionId:'flower'},sourceKinds:['market'],constraints:{accessibleMerchantIds:['npc:vendor']},quantity:1});
 a(s.reserve({...lock,operationId:'market:expire',actorId:'npc:other',allocations:remainder.allocations,expiresAt:7}).ok,'second reservation');
 a(s.releaseExpiredReservations(7).released.length===0&&s.releaseExpiredReservations(8).released[0]==='market:expire','bounded logical expiry');
 a(s.commitOperation({...cmd,operationId:'buy:other',actorId:'npc:other',payload:{...cmd.payload,allocations:remainder.allocations,tick:8}}).ok,'unlocked stock purchase');
 return 14;
}
console.log('PASS shared item market purchases: '+runMarketTests()+' checks');

function runGatherOfferTests(){
 const a=(v,m)=>{if(!v)throw Error(m)};
 const defs=extendItemDefinitions({flower:{kind:'material',rarity:'common',name:'flower',value:2}});
 const save={data:{v:1,money:50},write(){return true}};
 const s=createItemRuntime(save,()=>defs),actorId='npc:picker';
 s.initialize();s.registerActor(actorId);s.registerActor('npc:buyer','npc',20);
 const gather={operationId:'gather:1',kind:'gather',actorId,payload:{sourceId:'test:source',nodeId:'node:1',now:1000,seed:1}};
 a(s.commitOperation(gather).reason==='unsupported','no unregistered gather');
 a(s.registerGatherSource('test:source',q=>q.payload.nodeId==='node:1'?{definitionId:'flower',quantity:2,quality:75,respawnMs:100}:null).ok,'register source');
 a(s.commitOperation({...gather,payload:{...gather.payload,nodeId:'node:missing'}}).reason==='unreachable','no phantom node');
 const before=JSON.stringify(save.data);save.write=()=>false;
 a(s.commitOperation(gather).reason==='save_failed'&&JSON.stringify(save.data)===before,'gather rollback');
 save.write=()=>true;
 const receipt=s.commitOperation(gather);
 a(receipt.ok&&s.count('flower',actorId)===2&&save.data.picked['node:1']===1000,'NPC harvest actual stock');
 a(!s.gather('node:1','flower',1,50,1050,100).ok,'player cannot harvest same node');
 a(JSON.stringify(s.commitOperation(gather))===JSON.stringify(receipt),'gather replay');
 const next={...gather,operationId:'gather:2',payload:{...gather.payload,now:1200}};
 a(s.gather('node:1','flower',1,50,1200,100).ok&&s.commitOperation(next).reason==='unavailable','player harvest blocks NPC');
 const rid=receipt.recordIds[0];
 const offer={operationId:'offer:1',kind:'offerUpdate',actorId,payload:{policyId:'test:offer',definitionId:'flower',customerBuyPrice:4,customerSellPrice:2,minimumQuality:50,stockRecordIds:[rid],expected:null}};
 a(s.commitOperation(offer).reason==='unsupported','offer policy needed');
 a(s.registerOfferPolicy('test:offer',()=>true).ok,'register offer policy');
 a(s.commitOperation({...offer,payload:{...offer.payload,stockRecordIds:['missing:1']}}).reason==='unavailable','no virtual stock');
 a(s.commitOperation(offer).ok&&s.merchantOffers(actorId).length===1,'actual stock offer');
 a(s.commitOperation({...offer,operationId:'offer:2'}).reason==='stale','offer expected state');
 s.registerMarketPolicy('test:market',()=>true);
 const allocations=s.planSupply({actorId:'npc:buyer',selector:{definitionId:'flower'},sourceKinds:['market'],constraints:{accessibleMerchantIds:[actorId]},quantity:1}).allocations;
 a(s.reserve({operationId:'lock:offer',actorId:'npc:buyer',allocations,expiresAt:5,tick:1,policyId:'test:market'}).ok,'lock offer');
 const current=s.merchantOffers(actorId)[0],update={...offer,operationId:'offer:3',payload:{...offer.payload,expected:current,stockRecordIds:[]}};
 a(s.commitOperation(update).reason==='reserved','cannot remove reserved offer');
 a(s.release('lock:offer').ok&&s.commitOperation(update).ok,'offer change after release');
 return 16;
}
console.log('PASS shared item gather and offer operations: '+runGatherOfferTests()+' checks');

const palette=['#777780','#D7D4CA','#80B29B','#7BADD5','#B39AD9','#D6A05B'];
if(JSON.stringify(gradeRegistry.map(g=>g.color))!==JSON.stringify(palette))throw Error('shared grade palette mismatch');
if(gradeRegistry.map(g=>g.id).join(',')!=='low,normal,high,rare,heroic,legendary')throw Error('grade IDs changed');
for(const [legacy,id] of Object.entries({common:'normal',uncommon:'high',rare:'rare',epic:'heroic',legendary:'legendary',low:'low'})){
 if(itemDefinitionGrade(legacy)!==getGrade(id))throw Error('legacy mapping mismatch '+legacy);
}
if(getGrade('unknown')!==null||itemDefinitionGrade('unknown')!==null||!Object.isFrozen(getGrade('high')))throw Error('invalid grade contract');
console.log('PASS shared grade palette and legacy mapping');

function looseEquipmentTest(){
 const assert=(condition,message)=>{if(!condition)throw Error(message)};
 const defs=extendItemDefinitions({sword:{kind:'weapon',name:'Sword',rarity:'common',value:15,dmg:14,rate:1.6,reach:2}});
 const save={data:{},write:()=>true};
 const items=createItemRuntime(save,()=>defs);
 const owner='creature:first',second='creature:second',regionId='test-region',point={x:3,y:12,z:-4};
 const input={actorId:owner,slot:'right',regionId,point};
 const {record}=items.seedEquipment(owner,'sword','right');
 assert(items.seedEquipment(owner,'sword','right').record.id===record.id,'repeat initial seed');
 assert(items.seedEquipment(second,null,'right').ok,'legacy owner marked without weapon');
 assert(!items.seedEquipment(second,'sword','right').record,'legacy claim never recreates equipment');
 save.write=()=>false;
 assert(!items.dropEquipped(input).ok&&items.equipped('right',owner).id===record.id,'drop rollback');
 save.write=()=>true;
 assert(items.dropEquipped(input).recordId===record.id,'same record dropped');
 assert(!items.dropEquipped(input).ok&&!items.seedEquipment(owner,'sword','right').record,'no duplication during revival');
 const reload=createItemRuntime({data:JSON.parse(JSON.stringify(save.data)),write:()=>true},()=>defs);
 assert(reload.nearbyDrops(regionId,point,1)[0]?.recordId===record.id,'drop survives reload');
 assert(!reload.collectDrop({recordId:record.id,point,regionId:'other-region'}).ok,'wrong region denied');
 assert(!reload.collectDrop({recordId:record.id,regionId,point:{...point,y:point.y+3}}).ok,'distance checked in all axes');
 assert(!reload.collectDrop({recordId:record.id,regionId,point,accept:()=>false}).ok,'incompatible pickup denied');
 assert(reload.collectDrop({actorId:second,recordId:record.id,regionId,point,slot:'right'}).record.id===record.id,'scavenger claims the same instance');
 assert(!reload.collectDrop({recordId:record.id,regionId,point}).ok,'competing claimant cannot duplicate item');
 assert(reload.equipped('right',second).id===record.id&&reload.snapshot().records.length===1,'single persistent owner and record');
 assert(reload.dropEquipped({...input,actorId:second}).ok,'second actor drops the same record');
 assert(reload.collectDrop({recordId:record.id,regionId,point}).record.id===record.id,'player claims actual dropped instance');
}
looseEquipmentTest();
console.log('PASS shared loose equipment: seed, migration, region, distance, rollback, contention and reload');

{
 const save={data:{},write:()=>false};
 const defs=extendItemDefinitions({fragment:{kind:'material',name:'Fragment',rarity:'common',value:1}});
 const items=createItemRuntime(save,()=>defs);
 const reward={receipt:'defeat:unit:1',items:[['fragment',2]],regionId:'field',point:{x:4,y:1,z:5}};
 const {regionId,point}=reward;
 if(items.dropWorldReward(reward).ok||items.nearbyDrops(regionId,point,1).length)throw Error('Failed reward save leaked loot');
 save.write=()=>true;
 const dropped=items.dropWorldReward(reward);
 if(!dropped.ok||items.count('fragment')||items.dropWorldReward(reward).ok)throw Error('Defeat reward was not committed exactly once as world loot');
 const reload=createItemRuntime({data:JSON.parse(JSON.stringify(save.data)),write:()=>true},()=>defs);
 const [drop]=reload.nearbyDrops(regionId,point,1);
 if(drop?.recordId!==dropped.recordIds[0]||drop.quantity!==2||!reload.collectDrop({...drop,regionId}).ok||
    reload.count('fragment')!==2||reload.collectDrop({...drop,regionId}).ok||reload.dropWorldReward(reward).ok)throw Error('Defeat reward pickup or reload deduplication failed');
 console.log('PASS defeat reward: world record, reload, rollback and single collection');
}

// Retired apprentice sword: both legacy and canonical saves retain ownership and equipped instance.
{
 const defs=extendItemDefinitions(createTrainingDefinitions());
 const check=(v,m)=>{if(!v)throw Error(m)};
 const legacy={data:{inv:{apprentice_sword:1,training_sword:1},equip:{right:'apprentice_sword'},uniqueItems:[{id:'unique:old-sword',itemId:'apprentice_sword'}]},write(){return true}};
 check(migrateTrialWeaponSave(legacy.data,defs),'legacy migration');const runtime=createItemRuntime(legacy,()=>defs);runtime.initialize();
 check(runtime.count('training_sword')===3&&runtime.equipped('right').definitionId==='training_sword','legacy ownership and slot');
 const prior=runtime.equipped('right').id,record=legacy.data.itemEconomy.records.find(r=>r.id===prior);record.definitionId='apprentice_sword';record.stats.dmg=14;record.grade='normal';
 check(migrateTrialWeaponSave(legacy.data,defs),'canonical migration');runtime.initialize();
 check(runtime.equipped('right').id===prior&&runtime.equipped('right').stats.dmg===defs.training_sword.dmg&&runtime.equipped('right').grade==='low','identity and formal stats');
 check(!migrateTrialWeaponSave(legacy.data,defs),'idempotent');
 console.log('PASS retired apprentice sword migration');
}

// Player currency observers follow the committed balance, not NPC wallet mutations or rollback.
{
 const events=[],defs=extendItemDefinitions({flower:{kind:'material',rarity:'common',name:'flower',value:2}});
 const save={data:{v:1,money:20,inv:{flower:2}},write:()=>true};
 const s=createItemRuntime(save,()=>defs,{emit:(...args)=>events.push(args)});
 s.initialize();s.credit(3);s.spend(4);s.spend(100);s.seedMerchant('npc:vendor','vendor');
 if(!s.sellDefinition('npc:vendor','flower').ok)throw Error('wallet sale failed');
 save.write=()=>false;s.sellDefinition('npc:vendor','flower');
 const balances=events.filter(x=>x[0]==='wallet.changed').map(x=>x[1].balance);
 if(JSON.stringify(balances)!=='[23,19,21]'||s.balance()!==21)throw Error('wallet events must reflect successful player balance changes only: '+JSON.stringify(balances));
 console.log('PASS player wallet update notifications');
}

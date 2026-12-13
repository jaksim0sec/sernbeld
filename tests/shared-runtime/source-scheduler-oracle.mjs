import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createNpcScheduler} from '../../src/core/npc-scheduler.js';
import {createStarterLivingContent,STARTER_CRAFT_JOBS} from '../../src/core/world-layout.js';
import {createItemRuntime,extendItemDefinitions} from '../../src/core/shared-items.js';
import {gameClockTick} from '../../src/core/npc-movement.js';
const town=JSON.parse(readFileSync(new URL('../../native/shared-runtime/build/authority-content/town/scene.json',import.meta.url),'utf8'));
const region='sernbeld-starter',worker='starter-alchemy-01',vendor='starter-vendor-01';
const actor=id=>'npc:'+id;
const content=createStarterLivingContent(region,{managedResidents:true,logistics:true});
const craft=STARTER_CRAFT_JOBS.find(c=>c.id===worker);
assert.equal(craft.place,'alchemy');assert.equal(craft.slot,1);
const point=mm=>({x:mm[0]/1000,y:mm[1]/1000,z:mm[2]/1000});
const work=point(town.economy.route[0]),pickup=point(town.economy.route.at(-1));
const market=point(town.targets.find(t=>t.identity===vendor).position);
const adapters={positionFor:({npcId,placeId})=>npcId===worker&&placeId==='alchemy'?work:npcId===worker&&placeId==='craft_market_1'?pickup:npcId===vendor&&placeId==='market'?market:null,
 metersPerTick:2.25,canHandoff:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>=1&&Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<=4};
const all=extendItemDefinitions({}),defs={roadside_mugwort:all.roadside_mugwort,starter_dried_mugwort:all.starter_dried_mugwort};
const handlers=content.bindHandlers(adapters);
const at=gameClockTick({day:2,hour:9});
const makeRegistry=selection=>{
 const profiles=content.definitions.profiles.filter(p=>selection[p.id]);
 const roles=new Map(profiles.map(p=>[p.roleId,{...content.definitions.roles.find(r=>r.id===p.roleId),actionIds:selection[p.id]===true?content.definitions.roles.find(r=>r.id===p.roleId).actionIds:[selection[p.id]]}]));
 return {list:type=>type==='profiles'?profiles:content.definitions[type]??[],get(type,id){return type==='roles'?roles.get(id):type==='profiles'?profiles.find(p=>p.id===id):content.definitions[type]?.find(p=>p.id===id)}};
};
const make=()=>{
 const root={data:{v:1,hp:42,money:2,clock:{day:2,hour:9},livingWorldRegionId:region,npcStates:{},
   livingWorld:{version:1,worldTick:at,nextSerial:1,seed:17,scheduler:[],events:[],requests:[],operationReceipts:[],regionSignals:{[region]:{serneld_road_safe:0,serneld_raid:0}}}},write:()=>true};
 const items=createItemRuntime(root,()=>defs);items.initialize();return {root,items};
};
const npc=(p)=>({region,logicalPosition:p,needs:{starter_duty:55,starter_fatigue:15},needUpdatedAt:at,relationships:{}});
const scheduler=(root,selection)=>createNpcScheduler({save:root,registry:makeRegistry(selection),getDefinitions:()=>defs,handlers,configureItems:i=>content.configureItems(i,adapters)});
const cases=[];
{
 const {root,items}=make();assert(items.registerActor(actor(worker),'npc',4));
 root.data.npcStates[worker]=npc(work);assert.equal(items.createFor(actor(worker),'roadside_mugwort',1,73)[0].id,'item:1');
 const s=scheduler(root,{[worker]:'starter_craft_produce'});assert(s.advanceTo(at).ok);
 const running=root.data.livingWorld.scheduler[0];assert.equal(running.actionId,'starter_craft_produce');assert.equal(running.id,'npcjob:2');assert.equal(running.dueTick,at+12);
 const checkpoint=structuredClone(root.data);assert(s.advanceTo(at+11).ok);assert.equal(items.count('starter_dried_mugwort',actor(worker)),0);
 assert(s.advanceTo(at+12).ok);const after=root.data;
 assert.equal(items.count('starter_dried_mugwort',actor(worker)),1);assert.equal(after.itemEconomy.records[0].id,'item:2');assert.equal(after.itemEconomy.records[0].quality,73);
 assert.equal(after.livingWorld.scheduler[0].id,'npcjob:3');assert.equal(after.livingWorld.scheduler[0].status,'decision');assert.equal(after.livingWorld.scheduler[0].dueTick,at+13);
 assert(after.npcStates[worker].lastActionResult.ok);
 const wrong=structuredClone(checkpoint);wrong.livingWorld.scheduler[0].plan.command.payload.allocations[0].quantity=2;
 const unsupported=structuredClone(checkpoint);unsupported.livingWorld.events=[{id:'event:1'}];
 cases.push(checkpoint,wrong,unsupported);
}
{
 const {root,items}=make();assert(items.seedMerchant(actor(vendor),'vendor'));assert(items.registerActor(actor(worker),'npc',4));
 const stock=items.createFor(actor(vendor),'roadside_mugwort',1,67)[0];assert.equal(stock.id,'item:1');
 root.data.itemEconomy.offers.find(o=>o.definitionId==='roadside_mugwort').stockRecordIds=[stock.id];
 root.data.npcStates[vendor]=npc(market);
 assert(scheduler(root,{[vendor]:'starter_work_trade'}).advanceTo(at).ok);
 const peer=root.data.livingWorld.scheduler[0];assert.equal(peer.actionId,'starter_work_trade');assert.equal(peer.dueTick,at+25);
 root.data.npcStates[worker]=npc(pickup);
 const s=scheduler(root,{[vendor]:'starter_work_trade',[worker]:'starter_craft_supply'});assert(s.advanceTo(at).ok);
 const running=root.data.livingWorld.scheduler.find(j=>j.npcId===worker);assert.equal(running.actionId,'starter_craft_supply');assert.equal(running.id,'npcjob:4');assert.equal(running.dueTick,at+1);
 const checkpoint=structuredClone(root.data);assert(s.advanceTo(at+1).ok);
 assert.equal(items.balance(actor(worker)),0);assert.equal(items.balance(actor(vendor)),104);
 assert.equal(items.count('roadside_mugwort',actor(worker)),1);assert.equal(root.data.itemEconomy.records[0].id,'item:1');
 assert.equal(root.data.npcStates[worker].relationships[vendor].affinity,1);
 assert.equal(root.data.npcStates[vendor].relationships[worker].affinity,1);
 assert.equal(root.data.npcStates[worker].relationships[vendor].affinityTicks.starter_cooperation,at+1);
 assert.equal(root.data.livingWorld.scheduler.find(j=>j.npcId===worker).id,'npcjob:5');
 cases.push(checkpoint);
}
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-scheduler-json.txt',import.meta.url),cases.map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log('PASS original authored stationary production and market scheduler checkpoint execution');

{
// Actual full authored role selects the owned production action. Pause
// releases its allocation; resume runs the authored plan again.
const {root,items}=make();assert(items.registerActor(actor(worker),'npc',4));
root.data.npcStates[worker]=npc(work);items.createFor(actor(worker),'roadside_mugwort',1,73);
root.data.livingWorld.scheduler=[{id:'npcjob:1',npcId:worker,dueTick:at+1,status:'decision'}];
root.data.livingWorld.nextSerial=2;
const initial=structuredClone(root.data);
const s=scheduler(root,{[worker]:true});assert(s.advanceTo(at+1).ok);
let j=root.data.livingWorld.scheduler[0];assert.equal(j.actionId,'starter_craft_produce');assert.equal(j.id,'npcjob:2');
const expected=j.plan.command.payload.allocations[0].expected;
assert(s.advanceTo(at+4).ok);assert(s.pause(worker,j.id).ok);assert.equal(items.snapshot().reservations.length,0);
root.data.clock.hour=9+4/60;
const paused=structuredClone(root.data);assert.equal(paused.livingWorld.scheduler[0].remainingTicks,9);
assert(s.advanceTo(at+6).ok);assert(s.resume(worker,j.id).resumed);
j=root.data.livingWorld.scheduler[0];assert.equal(j.dueTick,at+15);assert.equal(j.plan.command.payload.seed,at+6);
assert.equal(j.plan.command.payload.allocations[0].expected,expected);
assert(s.advanceTo(at+15).ok);assert.equal(items.count('starter_dried_mugwort',actor(worker)),1);
assert.equal(root.data.livingWorld.scheduler[0].id,'npcjob:3');
const {root:other,items:otherItems}=make();assert(otherItems.seedMerchant(actor(vendor),'vendor'));
other.data.npcStates[vendor]=npc(market);
const v=scheduler(other,{[vendor]:true});assert(v.advanceTo(at).ok);
assert.equal(other.data.livingWorld.scheduler[0].actionId,'starter_work_trade');
const vendorInitial=structuredClone(other.data);
assert(v.advanceTo(at+25).ok);assert.equal(other.data.npcStates[vendor].needs.starter_duty,30.25);
assert.equal(other.data.npcStates[vendor].needs.starter_fatigue,29.25);
assert(v.advanceTo(at+26).ok);assert.equal(other.data.livingWorld.scheduler[0].actionId,'starter_work_trade');
assert.equal(other.data.livingWorld.scheduler[0].id,'npcjob:4');
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-scheduler-continuation-json.txt',import.meta.url),[initial,paused,vendorInitial].map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log('PASS original full authored role production decision / pause and resume / vendor work continuation');
}

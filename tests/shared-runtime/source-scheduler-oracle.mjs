import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createNpcScheduler} from '../../src/core/npc-scheduler.js';
import {createLivingWorldState} from '../../src/core/living-world-state.js';
import {createTrainingDefinitions} from '../../src/entities/character/training-weapons.js';
import {createStarterLivingContent,STARTER_CRAFT_JOBS} from '../../src/core/world-layout.js';
import {createItemRuntime,extendItemDefinitions} from '../../src/core/shared-items.js';
import {gameClockTick,buildLogicalRoute,positionOnRoute} from '../../src/core/npc-movement.js';
const town=JSON.parse(readFileSync(new URL('../../native/shared-runtime/build/authority-content/town/scene.json',import.meta.url),'utf8'));
const region='sernbeld-starter',worker='starter-alchemy-01',vendor='starter-vendor-01';
const actor=id=>'npc:'+id;
const content=createStarterLivingContent(region,{managedResidents:true,logistics:true});
const craft=STARTER_CRAFT_JOBS.find(c=>c.id===worker);
assert.equal(craft.place,'alchemy');assert.equal(craft.slot,1);
const point=mm=>({x:mm[0]/1000,y:mm[1]/1000,z:mm[2]/1000});
const work=point(town.economy.route[0]),pickup=point(town.economy.route.at(-1));
const market=point(town.targets.find(t=>t.identity===vendor).position);
const returnPath=town.economy.route.slice().reverse().map(point);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
function suffix(from){
 for(let i=0;i+1<returnPath.length;i++){
  const a=returnPath[i],b=returnPath[i+1],len=distance(a,b);
  if(len<=1e-6)continue;
  const t=['x','y','z'].reduce((s,k)=>s+(from[k]-a[k])*(b[k]-a[k])/(len*len),0);
  if(t < -1e-8||t>1+1e-8)continue;
  const projected=Object.fromEntries(['x','y','z'].map(k=>[k,a[k]+(b[k]-a[k])*Math.max(0,Math.min(1,t))]));
  if(distance(projected,from)>=1e-6)continue;
  const out=[from];for(const p of returnPath.slice(i+1))if(distance(p,out.at(-1))>1e-6)out.push(p);
  return out;
 }
 return [];
}
const adapters={positionFor:({npcId,placeId})=>npcId===worker&&placeId==='alchemy'?work:npcId===worker&&placeId==='craft_market_1'?pickup:npcId===vendor&&placeId==='market'?market:null,
 routeFor:({npcId,from,placeId,metersPerTick})=>{
  const path=npcId===worker&&placeId==='alchemy'?suffix(from):[];
  return path.length>1?buildLogicalRoute({regionId:region,from,to:work,metersPerTick,findPath:()=>path.slice(1),validateSegment:()=>true}):{ok:false};
 },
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
const scheduler=(root,selection)=>createNpcScheduler({save:root,registry:makeRegistry(selection),getDefinitions:()=>defs,handlers,validateRoute:route=>{const path=suffix(route.points[0]);return path.length===route.points.length&&path.every((p,i)=>distance(p,route.points[i])<1e-6)},configureItems:i=>content.configureItems(i,adapters)});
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

{
 const {root,items}=make();assert(items.registerActor(actor(worker),'npc',4));
 items.createFor(actor(worker),'roadside_mugwort',1,73);
 root.data.npcStates[worker]=npc(pickup);
 root.data.livingWorld.scheduler=[{id:'npcjob:1',npcId:worker,dueTick:at+1,status:'decision'}];root.data.livingWorld.nextSerial=2;
 const s=scheduler(root,{[worker]:true});assert(s.advanceTo(at+1).ok);
 const running=root.data.livingWorld.scheduler[0];assert.equal(running.actionId,'starter_travel');assert.equal(running.plan.placeId,'alchemy');
 assert(running.plan.route.duration>2);
 root.data.clock.hour=9+1/60;const started=structuredClone(root.data);
 assert(s.advanceTo(at+2).ok);const moved=s.logicalPosition(worker);
 assert(distance(moved,positionOnRoute(running.plan.route,1))<1e-8);
 assert(s.pause(worker,running.id).ok);root.data.clock.hour=9+2/60;const paused=structuredClone(root.data);
 assert.equal(paused.livingWorld.scheduler[0].remainingTicks,running.plan.route.duration-1);
 assert(s.advanceTo(at+3).ok);assert(distance(s.logicalPosition(worker),moved)<1e-8);
 assert(s.resume(worker,running.id).resumed);
 const resumed=root.data.livingWorld.scheduler[0];assert.equal(resumed.startTick,at+3);
 assert(s.advanceTo(resumed.dueTick).ok);assert(distance(s.logicalPosition(worker),work)<1e-8);
 assert.equal(root.data.livingWorld.scheduler[0].id,'npcjob:3');assert.equal(root.data.npcStates[worker].lastActionResult.ok,true);
 const bad=structuredClone(started);bad.livingWorld.scheduler[0].plan.route.points[1].x+=.1;
 writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-scheduler-travel-json.txt',import.meta.url),[started,paused,bad].map(x=>JSON.stringify(x)).join('\n')+'\n');
 console.log('PASS original authored return route / moving pause and replan / arrival');
}

{
 const {root,items}=make();assert(items.registerActor(actor(worker),'npc',4));
 root.data.npcStates[worker]=npc(work);items.createFor(actor(worker),'roadside_mugwort',1,73);
 const s=scheduler(root,{[worker]:true});assert(s.advanceTo(at).ok);
 const running=root.data.livingWorld.scheduler[0];assert.equal(running.actionId,'starter_craft_produce');
 assert(s.advanceTo(at+2).ok);assert(s.pause(worker,running.id).ok);
 // The owned output makes the original recipe ineligible on re-plan.
 items.createFor(actor(worker),'starter_dried_mugwort',1,73);
 root.data.clock.hour=9+2/60;
 const checkpoint=structuredClone(root.data);
 const result=s.resume(worker,running.id);
 assert.deepEqual(result,{ok:true,resumed:false,reason:'unavailable'});
 const n=root.data.npcStates[worker],j=root.data.livingWorld.scheduler[0];
 assert.deepEqual(n.lastActionResult,{id:running.id,actionId:running.actionId,tick:at+2,ok:false,reason:'unavailable'});
 assert.equal(n.actionBackoff[running.actionId],at+7);assert.equal(j.status,'decision');
 assert.equal(j.id,'npcjob:3');assert.equal(j.dueTick,at+3);
 assert.equal(items.snapshot().reservations.length,0);
 writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-scheduler-failed-resume-json.txt',import.meta.url),JSON.stringify(checkpoint)+'\n');
 console.log('PASS original unavailable resume / exact failure / action backoff / next decision');
}

{
// Source merchant restocking, then alchemist production and sale listing.
// Preserve exact prior shape (including absent minimumQuality), stock order,
// and a no-silver operation receipt after subsequent ordinary trade.
const {root,items}=make();assert(items.seedMerchant(actor(vendor),'vendor'));assert(items.registerActor(actor(worker),'npc',4));
items.createFor(actor(vendor),'roadside_mugwort',1,67);
items.createFor(actor(vendor),'roadside_mugwort',1,73);
root.data.npcStates[vendor]=npc(market);
const v=scheduler(root,{[vendor]:true});assert(v.advanceTo(at).ok);
let j=root.data.livingWorld.scheduler[0];
assert.equal(j.actionId,'starter_restock_mugwort');assert.equal(j.id,'npcjob:2');assert.equal(j.dueTick,at+2);
assert.equal(Object.hasOwn(j.plan.command.payload.expected,'minimumQuality'),false);
const pending=structuredClone(root.data);
assert(v.advanceTo(at+2).ok);
const receipt=root.data.itemEconomy.transactions[0];assert.equal(receipt.request.kind,'offerUpdate');
assert.deepEqual(receipt.result.offer.stockRecordIds,['item:1','item:2']);assert.equal(receipt.result.offer.minimumQuality,0);
root.data.clock.hour=9+2/60;
const listed=structuredClone(root.data);
const {root:craftRoot,items:craftItems}=make();assert(craftItems.registerActor(actor(worker),'npc',4));
craftItems.createFor(actor(worker),'roadside_mugwort',1,73);craftRoot.data.npcStates[worker]=npc(work);
const s=scheduler(craftRoot,{[worker]:true});assert(s.advanceTo(at).ok);
assert(s.advanceTo(at+12).ok);assert(s.advanceTo(at+13).ok);
j=craftRoot.data.livingWorld.scheduler[0];assert.equal(j.actionId,'starter_goods_list');assert.equal(j.id,'npcjob:4');
assert.equal(j.plan.command.payload.expected,null);assert.equal(j.plan.command.payload.customerBuyPrice,craft.price);
craftRoot.data.clock.hour=9+13/60;const craftPending=structuredClone(craftRoot.data);
assert(s.advanceTo(at+14).ok);assert.deepEqual(craftRoot.data.itemEconomy.transactions.map(t=>t.request.kind),['produce','offerUpdate']);
assert.equal(craftItems.merchantOffers(actor(worker))[0].stockRecordIds[0],'item:2');
craftRoot.data.clock.hour=9+14/60;const craftListed=structuredClone(craftRoot.data);
const bad=structuredClone(craftListed);bad.itemEconomy.transactions[1].result.offer.stockRecordIds=['item:99'];
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-scheduler-offer-json.txt',import.meta.url),[pending,listed,craftPending,craftListed,bad].map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log('PASS original authored restock and produced goods offerUpdate / exact prior and receipt');
}

{
 const source=readFileSync(new URL('../../src/gameplay/gameplay.part.js',import.meta.url),'utf8');
 const begin=source.indexOf('var ITEMS = {'),end=source.indexOf('\n};',begin);
 const base=new Function('createTrainingDefinitions','createSerneldItems',source.slice(begin,end+3)+';return ITEMS;')(createTrainingDefinitions,()=>({}));
 const complete=extendItemDefinitions(base);
 const catalogue=Object.fromEntries(Object.entries(complete).filter(([id,d])=>(d.kind==='material'&&d.rarity==='common')||id.startsWith('training_')||id==='starter_mushroom_stew'));
 const selection=Object.fromEntries(content.definitions.profiles.map(p=>[p.id,true]));
 const registry=makeRegistry(selection);assert.equal(registry.list('profiles').length,35);
 const root={data:{v:1,hp:42,money:2,clock:{day:2,hour:9},livingWorldRegionId:region},write:()=>true};
 const rt=createItemRuntime(root,()=>catalogue);rt.initialize();
 assert(rt.seedMerchant(actor(vendor),'vendor'));assert(rt.seedMerchant(actor('starter-smith-01'),'smith'));
 for(const capital of content.workingCapital)assert(rt.seedWorkingCapital(capital));
 assert(createLivingWorldState(root,registry,()=>catalogue).initialize({worldTick:at,seed:17}).ok);
 for(const p of registry.list('profiles')){
  const target=town.targets.find(t=>t.identity===p.id);
  assert(target);root.data.npcStates[p.id].logicalPosition=p.id===worker?work:point(target.position);
 }
 assert.equal(rt.snapshot().owners.length,36);assert.equal(rt.balance(actor('starter-worker-shop-04')),10);
 assert.equal(rt.balance(actor('starter-worker-workshop-03')),2);
 assert.equal(rt.balance(actor('starter-carpenter-01')),0);
 assert.equal(rt.balance(actor('starter-worker-stall-04')),8);
 assert.equal(rt.merchantOffers(actor(vendor)).length,29);
 // The two omitted legacy smith weapon offers are not part of this
 // checkpoint; full source initialization still needs their mapping.
 const cpp=readFileSync(new URL('../../game/items/source_starter_catalog.hpp',import.meta.url),'utf8');
 const ids=JSON.parse('['+cpp.match(/source_starter_names\[\]=\{([^}]+)\}/)[1]+']');
 const values=JSON.parse('['+cpp.match(/source_starter_values\[\]=\{([^}]+)\}/)[1]+']');
 for(const o of rt.merchantOffers(actor(vendor)))assert.equal(values[ids.indexOf(o.definitionId)]*2,o.customerBuyPrice);
 for(const p of registry.list('profiles')){
  const expected=content.workingCapital.find(w=>w.actorId===actor(p.id));
  if(expected){
   const row=cpp.match(new RegExp('if\\(identity=="'+p.id+'"\\)return (\\d+);'));
   assert(row);assert.equal(Number(row[1]),rt.balance(actor(p.id)));
  }
 }
 rt.createFor(actor(worker),'roadside_mugwort',1,73);
 rt.createFor(actor('starter-worker-workshop-03'),'sunpetal',1,55);
 const s=createNpcScheduler({save:root,registry,getDefinitions:()=>catalogue,handlers,validateRoute:()=>false,configureItems:i=>content.configureItems(i,adapters)});
 const progress=s.advanceTo(at,1);assert(progress.ok);assert.equal(progress.processed,1);
 assert.equal(root.data.livingWorld.scheduler.length,35);
 assert.equal(root.data.livingWorld.scheduler.find(j=>j.npcId===worker).actionId,'starter_craft_produce');
 assert.equal(root.data.livingWorld.scheduler.filter(j=>j.status==='decision').length,34);
 const good=structuredClone(root.data),bad=structuredClone(good),invalidActor=structuredClone(good);
 bad.itemEconomy.wallets.find(w=>w.ownerId===actor('starter-worker-shop-04')).balance++;
 invalidActor.itemEconomy.owners.find(o=>o.id===actor('starter-carpenter-01')).id='npc:unknown-resident';
 invalidActor.itemEconomy.wallets.find(o=>o.ownerId===actor('starter-carpenter-01')).ownerId='npc:unknown-resident';
 writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-scheduler-roster-json.txt',import.meta.url),[good,bad,invalidActor].map(x=>JSON.stringify(x)).join('\n')+'\n');
 console.log('PASS original 35-resident initialization / working capital / 29 common material quotes / pending scheduler queue');
}

{
 const carpenter='starter-carpenter-01',assistant='starter-worker-workshop-03';
 const route=town.sourceJoint.route.map(point),bench=point(town.targets.find(t=>t.identity===carpenter).position),assist=route.at(-1);
 assert.equal(town.sourceJoint.assistant,town.targets.find(t=>t.identity===assistant).id);
 assert(distance(bench,assist)>=1&&distance(bench,assist)<=4);
 const jointAdapters={...adapters,positionFor:({npcId,placeId})=>npcId===carpenter&&placeId==='carpenter'?bench:npcId===assistant&&placeId==='assist_carpenter'?assist:npcId===assistant&&placeId==='work_workshop_03'?route[0]:null,
  routeFor:({npcId,from,placeId,metersPerTick})=>npcId===assistant&&placeId==='assist_carpenter'&&distance(from,route[0])<1e-6?buildLogicalRoute({regionId:region,from,to:assist,metersPerTick,findPath:()=>route.slice(1),validateSegment:()=>true}):{ok:false}};
 const registry=makeRegistry({[carpenter]:true,[assistant]:true});
 const sched=root=>createNpcScheduler({save:root,registry,getDefinitions:()=>defs,handlers:content.bindHandlers(jointAdapters),validateRoute:()=>true,configureItems:i=>content.configureItems(i,jointAdapters)});
 const {root,items}=make();
 assert(items.registerActor(actor(carpenter),'npc',0));assert(items.registerActor(actor(assistant),'npc',2));
 root.data.npcStates[carpenter]=npc(bench);root.data.npcStates[assistant]=npc(assist);
 const s=sched(root);assert(s.advanceTo(at,1).ok);
 assert.equal(root.data.livingWorld.scheduler.find(j=>j.npcId===carpenter).actionId,'starter_work_craft');
 assert.equal(root.data.livingWorld.scheduler.find(j=>j.npcId===assistant).status,'decision');
 const decision=structuredClone(root.data);
 assert(s.advanceTo(at).ok);
 const helper=root.data.livingWorld.scheduler.find(j=>j.npcId===assistant),peer=root.data.livingWorld.scheduler.find(j=>j.npcId===carpenter);
 assert.equal(helper.actionId,'starter_joint_carpentry');assert.equal(helper.dueTick,at+8);
 assert.deepEqual(helper.plan.peerWork,{npcId:carpenter,jobId:peer.id});
 const pending=structuredClone(root.data);
 assert(s.advanceTo(at+8).ok);
 const success=structuredClone(root.data);success.clock.hour=9+8/60;
 const n=success.npcStates;
 assert(Math.abs(n[assistant].needs.starter_duty-(55+8*.13-20))<1e-9);
 assert(Math.abs(n[assistant].needs.starter_fatigue-(15+8*.09+8))<1e-9);
 assert(Math.abs(n[carpenter].needs.starter_duty-(55+8*.13-12))<1e-9);
 assert.equal(n[assistant].relationships[carpenter].affinity,1);assert.equal(n[carpenter].relationships[assistant].affinity,1);
 assert.equal(success.livingWorld.scheduler.find(j=>j.npcId===carpenter).id,peer.id);
 root.data=structuredClone(pending);const interrupted=sched(root);
 assert(interrupted.advanceTo(at+1).ok);assert(interrupted.pause(carpenter,peer.id).ok);
 assert(interrupted.advanceTo(at+8).ok);assert.equal(root.data.npcStates[assistant].lastActionResult.reason,'unavailable');
 assert.deepEqual(root.data.npcStates[assistant].relationships,{});
 const failed=structuredClone(root.data);failed.clock.hour=9+8/60;
 writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-scheduler-joint-json.txt',import.meta.url),[decision,pending,success,failed].map(x=>JSON.stringify(x)).join('\n')+'\n');
 console.log('PASS original joint carpenter / peer job overlap / both needs and cooldown / interrupted peer');
}

{
 const {root,items}=make();
 assert(items.seedMerchant(actor(vendor),'vendor'));assert(items.registerActor(actor(worker),'npc',4));
 const stock=items.createFor(actor(vendor),'roadside_mugwort',1,67)[0];
 root.data.itemEconomy.offers.find(o=>o.definitionId==='roadside_mugwort').stockRecordIds=[stock.id];
 root.data.npcStates[vendor]=npc(market);
 assert(scheduler(root,{[vendor]:'starter_work_trade'}).advanceTo(at).ok);
 root.data.npcStates[worker]=npc(pickup);
 root.data.livingWorld.scheduler.push({id:'npcjob:3',npcId:worker,dueTick:at+1,status:'decision'});root.data.livingWorld.nextSerial=4;
 const initial=structuredClone(root.data);
 const s=scheduler(root,{[vendor]:'starter_work_trade',[worker]:true});
 assert(s.advanceTo(at+1).ok);const j=root.data.livingWorld.scheduler.find(x=>x.npcId===worker);
 assert.equal(j.actionId,'starter_craft_supply');assert.equal(j.id,'npcjob:4');
 assert(s.advanceTo(at+2).ok);assert.equal(items.balance(actor(worker)),0);assert.equal(items.count('roadside_mugwort',actor(worker)),1);
 const {root:out,items:outItems}=make();assert(outItems.seedMerchant(actor(vendor),'vendor'));assert(outItems.registerActor(actor(worker),'npc',4));
 const offered=outItems.createFor(actor(vendor),'roadside_mugwort',1,67)[0];
 out.data.itemEconomy.offers.find(o=>o.definitionId==='roadside_mugwort').stockRecordIds=[offered.id];
 out.data.npcStates[worker]=npc(work);
 out.data.livingWorld.scheduler=[{id:'npcjob:1',npcId:worker,dueTick:at+1,status:'decision'}];out.data.livingWorld.nextSerial=2;
 const outboundInitial=structuredClone(out.data),forward=town.economy.route.map(point);
 const outgoingAdapters={...adapters,routeFor:({npcId,from,placeId,metersPerTick})=>npcId===worker&&placeId==='craft_market_1'?buildLogicalRoute({regionId:region,from,to:pickup,metersPerTick,findPath:()=>forward.slice(1),validateSegment:()=>true}):{ok:false}};
 const outgoing=createNpcScheduler({save:out,registry:makeRegistry({[worker]:true}),getDefinitions:()=>defs,handlers:content.bindHandlers(outgoingAdapters),validateRoute:()=>true,configureItems:i=>content.configureItems(i,outgoingAdapters)});
 assert(outgoing.advanceTo(at+1).ok);
 const trip=out.data.livingWorld.scheduler[0];assert.equal(trip.actionId,'starter_travel');assert.equal(trip.plan.placeId,'craft_market_1');assert(trip.plan.route.duration>2);
 out.data.clock.hour=9+1/60;
 writeFileSync(new URL('../../native/shared-runtime/build/authority-content/source-scheduler-market-decision-json.txt',import.meta.url),[initial,outboundInitial,out.data].map(x=>JSON.stringify(x)).join('\n')+'\n');
 console.log('PASS original market purchase admission and outbound corridor decision');
}

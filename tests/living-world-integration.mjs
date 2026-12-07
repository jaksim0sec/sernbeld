import {createLivingWorldRegistry} from '../src/core/living-world-registry.js';
import {createLivingWorldState} from '../src/core/living-world-state.js';
import {createNpcScheduler} from '../src/core/npc-scheduler.js';
import {createNpcRequests} from '../src/core/npc-requests.js';
import {createItemRuntime,extendItemDefinitions} from '../src/core/shared-items.js';

let checks=0;
const a=(ok,msg)=>{if(!ok)throw Error(msg);checks++};
const copy=v=>JSON.parse(JSON.stringify(v));
const defs=extendItemDefinitions({food:{kind:'material',name:'fixture',value:2}});
const registry=createLivingWorldRegistry({regions:['kael'],handlers:['rest']});
a(registry.registerDefinitions({
 needs:[{id:'hunger',min:0,max:100,initial:0,perTick:10,threshold:30}],
 actions:[{id:'rest',handlerId:'rest',duration:2,interruptPolicy:'pauseable',needWeights:{hunger:1}}],
 roles:[{id:'worker',actionIds:['rest'],needWeights:{hunger:1}}],
 profiles:[{id:'a',regionId:'kael',roleId:'worker',tags:['worker']}],
 requestPolicies:[{id:'food',needKey:'hunger',tags:['worker'],selector:{definitionId:'food'},quantity:1,minimumQuality:60,reward:2,ttlTicks:4,needDelta:-100,label:'fixture'}]
}).ok,'register');
const initial={data:{v:1,money:0},write:()=>true};
a(createLivingWorldState(initial,registry,()=>defs).initialize().ok,'initialize');
initial.data.itemEconomy.wallets.find(w=>w.ownerId==='npc:a').balance=20;
createItemRuntime(initial,()=>defs).createFor('player:local','food',1,70);
function make(data){
 const save={data:copy(data),write:()=>true};
 const requests=createNpcRequests(registry);
 const scheduler=createNpcScheduler({save,registry,getDefinitions:()=>defs,requests,handlers:{rest:{plan({npc}){return npc.needs.hunger>=60?{ok:true,plan:{needEffects:{hunger:-100}}}:{ok:false,reason:'not_needed'}}}}});
 return {save,scheduler,items:createItemRuntime(save,()=>defs)};
}
const whole=make(initial.data),frame=make(initial.data),split=make(initial.data);
a(whole.scheduler.advanceTo(24,1000).ok,'single catchup');
for(let t=0;t<=24;t++)a(frame.scheduler.advanceTo(t,100).ok,'frame '+t);
let result,steps=0;
do{result=split.scheduler.advanceTo(24,1);a(result.ok&&result.processed<=1,'bounded slice');if(++steps>100)throw Error('nontermination')}while(result.pending);
a(JSON.stringify(whole.save.data)===JSON.stringify(frame.save.data),'frame independent requests and jobs');
a(JSON.stringify(whole.save.data)===JSON.stringify(split.save.data),'budget independent requests and jobs');
a(whole.save.data.livingWorld.requests.some(r=>r.createdAt===3),'threshold observed at logical tick not frame end');
const player=make(initial.data);
a(player.scheduler.advanceTo(3,100).ok,'first episode');
const accept=player.scheduler.requestChoices('a')[0];a(accept&&player.scheduler.executeRequest('a',accept).ok,'accept actual request');
const submit=player.scheduler.requestChoices('a').find(c=>c.id==='living.request.submit');a(!!submit,'qualified actual lot');
const before=copy(player.save.data);player.save.write=()=>false;
a(!player.scheduler.executeRequest('a',submit).ok&&JSON.stringify(player.save.data)===JSON.stringify(before),'outer transaction rollback');
const reload=make(before);
a(reload.scheduler.executeRequest('a',submit).ok&&reload.items.balance()===2,'player resolves after reload');
a(reload.scheduler.executeRequest('a',submit).replayed&&reload.items.balance()===2,'reward once');
const self=make(before);
a(self.scheduler.advanceTo(10,100).ok,'unobserved NPC continues');
a(!self.scheduler.executeRequest('a',submit).ok&&self.items.balance()===0,'stale player loses race to NPC or expiry');
console.log('PASS living world integration: '+checks+' checks (request, scheduler, ledger, rollback, reload and clock partition)');

import {createLivingWorldRuntime} from '../src/core/living-world-runtime.js';
const residents=[{id:'a',role:'worker',position:{x:0,y:0,z:0}},{id:'b',role:'worker',position:{x:1,y:0,z:0}}];
const content={definitions:{
 needs:[{id:'hunger',min:0,max:100,initial:80,perTick:0,threshold:60}],
 actions:[{id:'eat',handlerId:'eat',duration:3,interruptPolicy:'pauseable',needWeights:{hunger:2}}],
 roles:[{id:'worker',actionIds:['eat'],needWeights:{hunger:1}}],
 profiles:[{id:'a',regionId:'kael',roleId:'worker',tags:['worker','source']},{id:'b',regionId:'kael',roleId:null,tags:['worker','target']}],
 eventTypes:[{id:'shortage',regionIds:['kael'],evaluateHandlerId:'shortage',propagationHandlerId:'share',minIntensity:0,maxIntensity:100,factKeys:['amount']}],
 relationPolicies:[{id:'help',min:-10,max:10,delta:2,cooldownTicks:1}],
 requestPolicies:[{id:'food',needKey:'hunger',tags:['source'],selector:{definitionId:'food'},quantity:1,minimumQuality:60,reward:2,ttlTicks:20,needDelta:-100,label:'fixture',relationPolicyId:'help'}],
 participationActions:[{id:'share',kind:'share',sourceSlot:'source',targetSlot:'target',factKeys:['amount'],label:'Share',reply:'Amount {amount}',relationPolicyId:'help'}],
 conversationTemplates:[{id:'talk',topic:'supply',regionIds:['kael'],slots:[{id:'source',tags:['source']},{id:'target',tags:['target']}],eventTypeId:'shortage',factRefs:[{key:'amount',slotId:'source',factKey:'amount'}],turns:[{slotId:'source',text:'Amount {amount}',duration:20}],participationIds:['share']}]
},handlers:{eat:{plan({actorId,npc,items}){if(npc.needs.hunger<60)return {ok:false,reason:'not_needed'};const p=items.planSupply({actorId,selector:{definitionId:'food'},quantity:1});return p.ok?{ok:true,plan:{reserve:true,command:{kind:'consume',payload:{policyId:'fixture:meal',allocations:p.allocations}}}}:p}}},
 configureItems(items){items.registerConsumptionPolicy('fixture:meal',{input:{definitionId:'food',quantity:1},effect:{needId:'hunger',delta:-100,min:0,max:100},validate:()=>true})},
 societyHandlers:{shortage:({data})=>data.npcStates.a.needs.hunger>=60?[{key:'food',intensity:80,affectedNpcIds:['a'],subjectRefs:['food'],facts:{amount:1},observations:{a:['amount']}}]:[],share:()=>1}};
function world(data={v:1,money:0},tick=0){
 const save={data:copy(data),write:()=>true},clock={day:1,hour:(tick+.01)/60};
 const rt=createLivingWorldRuntime({save,getDefinitions:()=>defs,regionId:'kael',clock,residents,content,conversationPair:()=>true,participationReach:()=>true});
 a(rt.ok,'registered runtime');
 return {save,rt,clock,items:createItemRuntime(save,()=>defs),advance(t,speaker=null){clock.hour=(t+.01)/60;return rt.update(speaker)},observe(now,x,active=true){return rt.updateConversations({active,player:{x,y:0,z:0},now,npcs:residents.map(n=>({id:n.id,...n.position,stationary:true}))})}};
}
const w=world();w.save.data.itemEconomy.wallets.find(v=>v.ownerId==='npc:a').balance=10;
w.items.createFor('npc:a','food',1,70);w.items.createFor('player:local','food',1,80);
const initialWorld=copy(w.save.data);
a(w.advance(0).ok&&w.save.data.npcStates.a.currentAction.actionId==='eat','need chooses actual consumption');
a(w.rt.knownEvents('a').length===1&&!w.rt.knownEvents('b').length,'actual event and private knowledge');
a(w.observe(0,12)[0]?.text==='···','mid distance placeholder');
a(w.observe(1,0)[0]?.text==='Amount 1','near materializes known fact');
a(w.rt.beginTalk('a'),'player joins real managed group');
const share=w.rt.participationChoices('a')[0];
a(share&&w.rt.executeParticipation('a',share).ok&&w.rt.knownEvents('b').length===1,'explicit group information transfer');
a(w.save.data.npcStates.b.relationships.player.affinity===2,'target relation');
a(w.rt.executeRequest('a',w.rt.requestChoices('a')[0]).ok,'player accepts actual need');
const delivery=w.rt.requestChoices('a').find(c=>c.id==='living.request.submit');
a(delivery&&w.rt.executeRequest('a',delivery).ok&&w.items.balance()===2,'actual supply and reward');
a(w.advance(5).ok&&w.save.data.livingWorld.events[0].state==='resolved','supply resolves actual event');
a(w.observe(6,0,false).length===0&&!w.rt.groupFor('a'),'region inactive clears group');
const restored=world(w.save.data,5);
a(restored.items.balance()===2&&restored.save.data.npcStates.b.relationships.player.affinity===2,'reload ledger and social state');
const autonomous=world(initialWorld);
a(autonomous.advance(0).ok,'unobserved action starts');
const acceptance=autonomous.rt.requestChoices('a')[0];a(autonomous.rt.executeRequest('a',acceptance).ok,'accept while NPC solves');
const late=autonomous.rt.requestChoices('a').find(c=>c.id==='living.request.submit');
a(autonomous.advance(3).ok&&autonomous.save.data.livingWorld.events[0].state==='resolved','NPC consumes own supply and resolves');
a(!autonomous.rt.executeRequest('a',late).ok&&autonomous.items.balance()===0,'stale competing submission cannot pay');
console.log('PASS full living-world integration: '+checks+' cumulative checks (actual event, supply, group, relationship, autonomous race and reload)');

// Production regression, not fixture injection.
import './kael-living-content.mjs';

import {selectResidentGesture,residentClipTime} from '../src/entities/character/resident-gesture.js';
import {loadResidentCargoRegistry} from '../src/entities/character/gesture-registry.js';
 // NPC-004/T4: cargo presentation is derived only from live running owned cargo.
 {
  const job={jobId:'courier-job',phase:'running',travel:true,cargo:'roadside_mugwort'};
  const selected=selectResidentGesture({activity:job,speed:2,time:1});
  a(selected?.id==='claude.carry.walkBox'&&selected.kind==='cargo','T4 live courier cargo chooses existing walkBox');
  a(selectResidentGesture({activity:{...job,cargo:'wave_cap_mushroom'},speed:2,time:1})?.id==='claude.carry.walkBox','T4 real kitchen ingredient uses existing transport clip');
  for(const patch of [{cargo:null},{cargo:'unknown'},{phase:'paused'},{travel:false},{jobId:null}]){
   a(selectResidentGesture({activity:{...job,...patch},speed:2})===null,'T4 no cargo presentation for '+JSON.stringify(patch));
  }
  a(selectResidentGesture({activity:job,speed:0})?.kind==='cargo','T4 cargo survives a running route waiting for a render frame');
  a(residentClipTime({loop:true,duration:1.3},selected,.5,0)===.5,'T4 cargo clock is real time');
  const {readFile}=await import('node:fs/promises');
  const requests=[];
  const fakeFetch=async url=>{requests.push(url.pathname.split('/').at(-1));return {ok:true,json:async()=>JSON.parse(await readFile(url,'utf8'))}};
  const lib=await loadResidentCargoRegistry(fakeFetch);
  a(lib.get(selected.id)?.handModes.join(',')==='palm,palm','T4 existing two-palm carry source registered');
  a((await loadResidentCargoRegistry(fakeFetch))===lib&&requests.length===2&&requests.includes('carry.json')&&!requests.includes('life.json'),'T4 cargo registry shared and loaded independently');
  const sample=lib.sample(selected.id)(.5);
  a(sample.lh.every(Number.isFinite)&&sample.rh.every(Number.isFinite),'T4 carry sample finite');
  console.log('PASS NPC-004/T4 cargo eligibility, isolated asset cache and source sample');
 }

import {createStarterRegion,createStarterLivingContent,STARTER_PRODUCTION_PLACES} from '../src/core/world-layout.js';
import {buildLogicalRoute} from '../src/core/npc-movement.js';
// Actual authored scheduler and shared ledger, with controlled route/harvest
// adapters. This is not a production terrain or browser route gate.
function runStarterDispatch(jump=1,reload=false){
 const region=createStarterRegion({roads:[],landmarks:[],waypoints:[],teleports:[]}),supplier='starter-herbalist-01',carrier='starter-worker-farm-05',merchant='starter-vendor-01',item='roadside_mugwort',point=x=>({x,y:0,z:0});
 const spots={herbalist:point(0),supply_pickup:point(2),market:point(12),supply_market:point(14),northTrade:point(20),supply_north:point(22),work_farm_05:point(30),...Object.fromEntries(region.gatherables.map((n,i)=>['gather_'+n.id,point(-3-i*2)]))};
 const pos=(id,place)=>{const n=region.residents.find(n=>n.id===id),q=region.places[place==='home'?n.homePlace:place];return spots[place]??(q&&{x:q[0]*.01,y:0,z:q[1]*.01})};
 const residents=region.residents.map(n=>({...n,position:pos(n.id,n.id===supplier?'herbalist':n.id===carrier?'work_farm_05':n.id===merchant?'market':'home')}));
 const save={data:{v:1,money:50,picked:{}},write:()=>true},clock={day:1,hour:9},defs=extendItemDefinitions({}),items=createItemRuntime(save,()=>defs);
 const opts={save,getDefinitions:()=>defs,regionId:region.id,clock,residents,places:Object.keys(region.places),content:createStarterLivingContent(region.id,{managedResidents:true,logistics:true}),
  positionFor:({npcId,placeId})=>pos(npcId,placeId),
  routeFor:({npcId,from,placeId,metersPerTick})=>{const to=pos(npcId,placeId);return to?buildLogicalRoute({regionId:region.id,from,to,metersPerTick,findPath:()=>[to],validateSegment:()=>true}):{ok:false}},
  validateRoute:()=>true,conversationPair:()=>true,
  configureItems(i){i.registerGatherSource(region.id+':gather',(q,d)=>q.actorId==='npc:'+supplier&&region.gatherables.some(n=>n.id===q.payload.nodeId)&&Math.abs(d.npcStates[supplier].logicalPosition.x-spots['gather_'+q.payload.nodeId].x)<.02?{definitionId:item,quantity:2,quality:70,respawnMs:600000}:null)}};
 let rt=createLivingWorldRuntime(opts);
 a(rt.ok&&residents.every(n=>rt.managed(n.id)),'T4 all authored residents active');
 let pickup=null,delivery=null,loaded=false,restarted=false,saleAt=null;
 const count=id=>items.count(item,'npc:'+id),money=()=>items.balance()+[supplier,carrier,merchant].reduce((n,id)=>n+items.balance('npc:'+id),0),initial=money();
 for(let t=540;t<=640;t+=jump){
  clock.hour=(t+.01)/60;
  let r;for(let n=0;n<100;n++){r=rt.update();if(!r.ok||!r.pending)break;}
  if(!r.ok||r.pending)throw Error('T4 scheduler drain: '+JSON.stringify(r));
  if(count(carrier)>0){pickup??=t;loaded||=rt.activity(carrier)?.cargo===item;
   if(reload&&!restarted){save.data=JSON.parse(JSON.stringify(save.data));rt=createLivingWorldRuntime(opts);a(rt.ok,'T4 real cargo survives reload');restarted=true;}}
  if(count(merchant)>0)delivery??=t;
  if(items.merchantOffers('npc:'+merchant).some(o=>o.definitionId===item&&o.stockRecordIds.length)){saleAt=t;break;}
 }
 a(pickup!==null&&delivery!==null&&saleAt!==null&&saleAt<=600,'T4 bounded scheduled supply chain '+JSON.stringify({pickup,delivery,saleAt}));
 a(loaded&&(!reload||restarted),'T4 cargo presentation authority and requested reload exercised');
 a(count(supplier)===0&&count(carrier)===0&&count(merchant)===2,'T4 no duplicate or stranded supply');
 a(save.data.npcStates[supplier].relationships[carrier]?.affinity===1&&save.data.npcStates[carrier].relationships[supplier]?.affinity===1&&save.data.npcStates[merchant].relationships[carrier]?.affinity===1,'T5 actual successful handoffs establish persistent mutual peer cooperation');
 a(items.buyDefinition('npc:'+merchant,item).ok&&items.count(item)===1&&count(merchant)===1&&money()===initial,'T4 actual retail with silver conservation');
 return {pickup,delivery,saleAt};
}
const dispatch=runStarterDispatch(),dispatchReload=runStarterDispatch(1,true),dispatchJump=runStarterDispatch(5);
a(JSON.stringify(dispatch)===JSON.stringify(dispatchReload),'T4 mid-cargo reload preserves dispatch timeline');
console.log('PASS NPC-004/T4 actual scheduler dispatch, retail, reload and clock sampling',dispatch,dispatchJump);

 // NPC-004/T4: player sale and a reserved NPC shipment compete for the same
 // replenishment target. Physical endpoint adapters are controlled fixtures.
 {
 const regionId='sernbeld-starter',supplier='starter-herbalist-01',carrier='starter-worker-farm-05',merchant='starter-vendor-01',item='roadside_mugwort',actor=id=>'npc:'+id;
 const point=x=>({x,y:0,z:0}),spots={herbalist:point(0),supply_pickup:point(2),market:point(12),supply_market:point(14),work_farm_05:point(30)};
 const save={data:{v:1,money:50,livingWorld:{worldTick:540,regionSignals:{[regionId]:{}},scheduler:[]},npcStates:{}},write:()=>true};
 for(const [id,place] of [[supplier,'herbalist'],[carrier,'supply_market'],[merchant,'market']])save.data.npcStates[id]={region:regionId,logicalPosition:spots[place]};
 const defs=extendItemDefinitions({}),items=createItemRuntime(save,()=>defs);
 items.initialize();items.seedMerchant(actor(merchant),'vendor');items.registerActor(actor(supplier));items.registerActor(actor(carrier));
 items.createFor(actor(carrier),item,2,70);items.createFor(items.player,item,2,70);
 const content=createStarterLivingContent(regionId,{managedResidents:true,logistics:true});
 const adapters={positionFor:({placeId})=>spots[placeId],routeFor:({placeId,from})=>({ok:true,route:{length:Math.abs(from.x-spots[placeId].x)}}),metersPerTick:2.25,canHandoff:()=>true};
 content.configureItems(items,adapters);
 const handler=content.bindHandlers(adapters).starter_cargo_handoff,read={...items,resident:id=>save.data.npcStates[id],pickedAt:()=>null};
 const plan=()=>handler.plan({npcId:carrier,actorId:actor(carrier),npc:save.data.npcStates[carrier],at:540,items:read,context:{regionSignals:{}}});
 const owned=id=>items.count(item,actor(id)),money=()=>items.balance()+items.balance(actor(merchant))+items.balance(actor(carrier))+items.balance(actor(supplier)),sum=money();
 const command=(p,id)=>({operationId:id,kind:'transfer',actorId:actor(carrier),payload:{...p.plan.command.payload,tick:540}});
 const full=plan();a(full.ok,'T4 empty store receives a batch');
 const c=command(full,'race:full');a(items.reserve({operationId:c.operationId,actorId:c.actorId,allocations:c.payload.allocations,expiresAt:542,tick:540,policyId:c.payload.policyId}).ok,'T4 reserve outgoing cargo');
 a(items.sellDefinition(actor(merchant),item).ok&&owned(merchant)===1,'T4 player sells during reserved shipment');
 const before=JSON.stringify(save.data),stale={...c,payload:{...c.payload,reservationId:c.operationId,tick:541}};
 a(!items.commitOperation(stale).ok&&JSON.stringify(save.data)===before,'T4 oversize delivery denied atomically after concurrent sale');
 a(items.release(c.operationId).ok,'T4 stale reservation released');
 const partial=plan();a(partial.ok&&partial.plan.command.payload.allocations.reduce((n,v)=>n+v.quantity,0)===1,'T4 replan only remaining capacity');
 a(items.commitOperation(command(partial,'race:partial')).ok&&owned(merchant)===2&&owned(carrier)===1,'T4 partial delivery leaves remaining cargo owned');
 a(!plan().ok,'T4 full destination cannot receive');
 a(items.buyDefinition(actor(merchant),item).ok&&owned(merchant)===1,'T4 player purchase frees space');
 const next=plan();a(next.ok&&items.commitOperation(command(next,'race:last')).ok&&owned(carrier)===0&&owned(merchant)===2,'T4 remainder delivered when space available');
 a(items.count(item)+owned(carrier)+owned(merchant)+owned(supplier)===4&&money()===sum,'T4 no item or silver duplication under contention');
 console.log('PASS NPC-004/T4 concurrent player sale and reserved NPC supply (11 checks)');
 }

// NPC-004/T4: provisional kitchen procurement and actual consumption, controlled endpoints.

{
const region=createStarterRegion({roads:[],landmarks:[],waypoints:[],teleports:[]});
const id=region.id,cook='starter-cook-01',vendor='starter-vendor-01',food='wave_cap_mushroom',owner='npc:'+vendor,customer='npc:'+cook,need='starter_kitchen_supply';
const content=createStarterLivingContent(id,{managedResidents:true,logistics:true});
const spots={market:{x:0,y:0,z:0},kitchen_market:{x:2,y:0,z:0},restaurant:{x:10,y:0,z:0}};
const save={data:{v:1,money:50,livingWorld:{worldTick:540,regionSignals:{[id]:{}},scheduler:[]},npcStates:{[vendor]:{region:id,logicalPosition:spots.market},[cook]:{region:id,logicalPosition:spots.kitchen_market,needs:{[need]:60}}}},write:()=>true};
const defs=extendItemDefinitions({}),items=createItemRuntime(save,()=>defs);items.initialize();items.seedMerchant(owner,'vendor');items.registerActor(customer);items.createFor(items.player,food,2,70);
let blocked=false;const adapters={positionFor:({placeId})=>spots[placeId],routeFor:({from,placeId})=>({ok:true,route:{length:Math.abs(from.x-spots[placeId].x)}}),metersPerTick:2.25,canHandoff:()=>!blocked};
content.configureItems(items,adapters);
const handlers=content.bindHandlers(adapters),read={...items,resident:n=>save.data.npcStates[n],pickedAt:()=>null};
const input=n=>({npcId:n,actorId:'npc:'+n,npc:save.data.npcStates[n],items:read,at:540,context:{regionSignals:{}}});
const plan=()=>handlers.starter_kitchen_provision.plan(input(vendor));
const prep=()=>handlers.starter_kitchen_prepare.plan(input(cook));
const cmd=(n,p,id)=>({operationId:id,actorId:'npc:'+n,kind:p.plan.command.kind,payload:{...p.plan.command.payload,tick:540}});
const total=()=>items.balance()+items.balance(owner)+items.balance(customer),silver=total();
a(!plan().ok,'no stock, no provision');a(items.sellDefinition(owner,food).ok,'player sells real ingredient');a(items.sellDefinition(owner,food).ok,'second real ingredient');
a(plan().ok,'real ingredient provision');let c=cmd(vendor,plan(),'kitchen:dispatch');
blocked=true;a(!items.canExecute(c).ok,'blocked provision');blocked=false;
a(items.reserve({operationId:c.operationId,actorId:c.actorId,allocations:c.payload.allocations,expiresAt:542,tick:540,policyId:c.payload.policyId}).ok,'reserve real ingredient');
a(items.commitOperation({...c,payload:{...c.payload,reservationId:c.operationId}}).ok&&items.count(food,customer)===1,'actual transfer');
a(!plan().ok,'no duplicate provision');a(!prep().ok,'not at kitchen');
save.data.npcStates[cook].logicalPosition=spots.restaurant;
a(prep().ok,'actual prepare');const use=cmd(cook,prep(),'kitchen:use'),before=JSON.stringify(save.data);
save.write=()=>false;a(!items.commitOperation(use).ok&&JSON.stringify(save.data)===before,'rollback');save.write=()=>true;
a(items.commitOperation(use).ok&&items.count(food,customer)===0&&items.count('starter_mushroom_stew',customer)===1,'real ingredient transformed to meal');
a(!prep().ok&&items.count(food,owner)===1&&total()===silver,'no fake goods or silver');
const menu=handlers.starter_kitchen_menu.plan(input(cook));a(menu.ok,'actual meal stock exposed');
a(items.commitOperation(cmd(cook,menu,'kitchen:menu')).ok,'register menu');
const preSale=total();a(items.buyDefinition(customer,'starter_mushroom_stew').ok&&items.count('starter_mushroom_stew')===1&&total()===preSale,'meal sold with conserved silver');
a(!items.buyDefinition(customer,'starter_mushroom_stew').ok,'sold out meal cannot be sold twice');
a(region.places.kitchen_market&&region.places.kitchen_north,'registered distinct pickup locations');
}

console.log('PASS NPC-004/T4 kitchen supply and preparation policy');

 // Actual scheduler kitchen chain; no manual handler invocation or state
 // teleport after initialization. Routes and initial ingredient are fixtures.
 {
 const region=createStarterRegion({roads:[],landmarks:[],waypoints:[],teleports:[]}),vendor='starter-vendor-01',cook='starter-cook-01',food='wave_cap_mushroom',need='starter_kitchen_supply',point=x=>({x,y:0,z:0}),spots={market:point(0),kitchen_market:point(2),restaurant:point(10)};
 const pos=(id,place)=>{const n=region.residents.find(n=>n.id===id),q=region.places[place==='home'?n.homePlace:place];return spots[place]??(q&&{x:q[0]*.01,y:0,z:q[1]*.01})};
 const residents=region.residents.map(n=>({...n,position:pos(n.id,n.id===vendor?'market':n.id===cook?'restaurant':'home')}));
 const save={data:{v:1,money:50,picked:{}},write:()=>true},clock={day:1,hour:9},defs=extendItemDefinitions({}),items=createItemRuntime(save,()=>defs);
 const opts={save,getDefinitions:()=>defs,regionId:region.id,clock,residents,places:Object.keys(region.places),content:createStarterLivingContent(region.id,{managedResidents:true,logistics:true}),
 positionFor:({npcId,placeId})=>pos(npcId,placeId),routeFor:({npcId,from,placeId,metersPerTick})=>{const to=pos(npcId,placeId);return to?buildLogicalRoute({regionId:region.id,from,to,metersPerTick,findPath:()=>[to],validateSegment:()=>true}):{ok:false}},validateRoute:()=>true,conversationPair:()=>true};
 let rt=createLivingWorldRuntime(opts);a(rt.ok&&residents.every(n=>rt.managed(n.id)),'T4 kitchen actual runtime registered');
 items.createFor(items.player,food,2,70);a(items.sellDefinition('npc:'+vendor,food).ok&&items.sellDefinition('npc:'+vendor,food).ok,'T4 real retail ingredient stock');
 const money=()=>items.balance()+items.balance('npc:'+vendor)+items.balance('npc:'+cook),funds=money();
 let got=null,done=null,reloaded=false;
 for(let t=540;t<=650;t++){
  clock.hour=(t+.01)/60;let r;for(let n=0;n<100;n++){r=rt.update();if(!r.ok||!r.pending)break;}
  if(!r.ok||r.pending)throw Error('T4 kitchen scheduler '+JSON.stringify(r));
  if(items.count(food,'npc:'+cook)>0&&got===null){
   got=t;save.data=JSON.parse(JSON.stringify(save.data));rt=createLivingWorldRuntime(opts);a(rt.ok,'T4 kitchen cargo reload');reloaded=true;
  }
  if(items.merchantOffers('npc:'+cook).some(o=>o.definitionId==='starter_mushroom_stew'&&o.stockRecordIds.length)){done=t;break;}
 }
 a(got!==null&&done!==null&&done<=650&&reloaded,'T4 kitchen actual scheduler completion');
 a(items.count(food,'npc:'+vendor)===1&&items.count(food,'npc:'+cook)===0&&items.count('starter_mushroom_stew','npc:'+cook)===1&&money()===funds,'T4 ingredient transformation and silver conservation');
 a(items.buyDefinition('npc:'+cook,'starter_mushroom_stew').ok&&items.count('starter_mushroom_stew')===1&&money()===funds,'T4 restaurant retail');
 // Revenue from the first real sale finances the next market purchase.
 const walletAfterSale=items.balance('npc:'+cook),vendorAfterSale=items.balance('npc:'+vendor);
 let second=null;
 for(let tick=done+1;tick<=710;tick++){
  clock.hour=(tick+.01)/60;let r;for(let n=0;n<100;n++){r=rt.update();if(!r.ok||!r.pending)break;}
  if(!r.ok||r.pending)throw Error('T4 second kitchen scheduler '+JSON.stringify(r));
  if(items.merchantOffers('npc:'+cook).some(o=>o.definitionId==='starter_mushroom_stew'&&o.stockRecordIds.length)){second=tick;break;}
 }
 a(second!==null&&items.balance('npc:'+cook)===walletAfterSale-8&&items.balance('npc:'+vendor)===vendorAfterSale+8&&money()===funds,'T4 second meal funded by actual prior service revenue');
 a(items.count(food,'npc:'+vendor)===0&&items.count(food,'npc:'+cook)===0&&items.count('starter_mushroom_stew','npc:'+cook)===1,'T4 paid procurement transformed second and last ingredient');
 a(save.data.npcStates[cook].relationships[vendor]?.affinity>=1&&save.data.npcStates[vendor].relationships[cook]?.affinity>=1,'T5 kitchen trade records mutual peer cooperation');
 a(items.buyDefinition('npc:'+cook,'starter_mushroom_stew').ok&&items.count('starter_mushroom_stew')===2&&money()===funds,'T4 second real sale, no duplicated output or silver');
 console.log('PASS NPC-004/T4 actual kitchen scheduler with reload and paid second cycle',{got,done,second});
 }


import {createWorldSociety} from '../src/core/world-society.js';
import {createTopicResolver} from '../src/core/npc-topic.js';
import {createNpcParticipation} from '../src/core/npc-participation.js';
// NPC-004/T5 real authored content and policy execution. Controlled positions.
{
 const region=createStarterRegion({roads:[],landmarks:[],waypoints:[],teleports:[]}),regionId=region.id;
 const merchant='starter-vendor-01',guard='starter-guard-01',peer='starter-worker-shop-01',far='starter-worker-shop-02';
 const content=createStarterLivingContent(regionId,{managedResidents:true,logistics:true});
 const registry=createLivingWorldRegistry({regions:[regionId],places:Object.keys(region.places),handlers:Object.keys(content.bindHandlers({})),societyHandlers:Object.keys(content.societyHandlers)});
 const registered=registry.registerDefinitions(content.definitions);a(registered.ok,'T5 valid actual authored graphs '+JSON.stringify(registered.errors??[]));
 const society=createWorldSociety(registry,content.societyHandlers),topics=createTopicResolver(registry),defs=extendItemDefinitions({});
 const save={data:{v:1,money:20,livingWorld:{version:1,worldTick:540,nextSerial:100,seed:0,scheduler:[],events:[],operationReceipts:[],requests:[],regionSignals:{}},npcStates:{}},write:()=>true};
 const point=x=>({x,y:0,z:0}),job=(id,place,x)=>{
  const jobId='job:'+id;save.data.npcStates[id]={region:regionId,logicalPosition:point(x),currentAction:{id:jobId},relationships:{player:{affinity:0}}};
  save.data.livingWorld.scheduler.push({id:jobId,npcId:id,status:'running',plan:{placeId:place}});
 };
 for(const n of region.residents)job(n.id,n.id===merchant?'market':n.id===guard?'guard_gate':'work_shop_01',n.id===merchant?0:n.id===peer?2:n.id===guard?30:100);
 const items=createItemRuntime(save,()=>defs);items.initialize();items.seedMerchant('npc:'+merchant,'vendor');
 const topicIds=id=>topics.resolve({npcId:id,regionId,role:region.residents.find(n=>n.id===id).dialogueRole,tags:registry.get('profiles',id).tags,knownEvents:society.knownEvents(save.data,id),now:save.data.livingWorld.worldTick,lastTopicTicks:{}}).topics.map(t=>t.topicId);
 a(region.residents.every(n=>topicIds(n.id).includes('starter.personal.'+n.id)),'T5 35 named graph topics resolvable');
 a(society.evaluateDraft(save.data,items,540).ok,'T5 actual shortage event evaluated');
 const e=save.data.livingWorld.events.find(e=>e.typeId==='starter_stock_shortage');
 a(e?.facts.missing===2&&society.knownEvents(save.data,merchant).length===1,'T5 real stock and direct observation');
 a(!society.knownEvents(save.data,peer).length&&!topicIds(peer).includes('starter.topic.starter_stock_shortage'),'T5 unobserved neighbour cannot discuss fact');
 a(topicIds(merchant).includes('starter.topic.starter_stock_shortage'),'T5 owner can discuss known shortage');
 const share={operationId:'share:far',eventId:e.id,fromId:merchant,toId:far,revision:e.revision,keys:['missing']};
 a(!society.shareDraft(save.data,share).ok,'T5 remote sharing denied');
 const group={id:'group:test',regionId,anchorId:merchant,npcIds:[merchant,peer],materialized:{templateId:'starter.group.starter_stock_shortage',binding:{source:merchant,target:peer},eventId:e.id,revision:e.revision}};
 const participation=createNpcParticipation(registry,society,createNpcRequests(registry));
 const choice=participation.choices(save.data,items,group)[0];
 a(choice?.id==='living.group.share','T5 actual group share choice');
 a(participation.execute(save.data,items,group,choice).ok&&topicIds(peer).includes('starter.topic.starter_stock_shortage')&&save.data.npcStates[peer].relationships.player.affinity===1,'T5 information and relation change from explicit participation');
 a(!participation.execute(save.data,items,group,choice).ok,'T5 repeated choice cannot farm affinity');
 // Same source confidence, distance and event; only an actual peer relation
 // changes how much weight the recipient assigns to the information.
 const guardFn=content.societyHandlers.starterShare,request={fromId:merchant,toId:peer};
 a(guardFn({data:save.data,request,source:{confidence:1}})===.85,'T5 baseline sharing confidence');
 save.data.npcStates[merchant].relationships[peer]={affinity:1};
 a(guardFn({data:save.data,request,source:{confidence:1}})===.95,'T5 peer cooperation is consumed by information confidence');
 items.createFor('npc:'+merchant,'roadside_mugwort',2,70);
 save.data.livingWorld.worldTick=545;a(society.evaluateDraft(save.data,items,545).ok&&e.state==='resolved'&&!topicIds(peer).includes('starter.topic.starter_stock_shortage'),'T5 real restock resolves event and hides stale topic');
 save.data.livingWorld.worldTick=1260;a(society.evaluateDraft(save.data,items,1260).ok,'T5 night signal event evaluation');
 a(topicIds(guard).includes('starter.topic.starter_night_warning')&&!topicIds(peer).includes('starter.topic.starter_night_warning'),'T5 guard-only warning observation');
 save.data.livingWorld.worldTick=1440;a(society.evaluateDraft(save.data,items,1440).ok&&!topicIds(guard).includes('starter.topic.starter_night_warning'),'T5 day resolves night warning');
 console.log('PASS NPC-004/T5 real event, 35 named topics, explicit group information, affinity and resolution');
}


 // T5 production registry + actual group bridge; controlled routes and
 // positions. No fabricated group/hold state is injected.
 {
 const region=createStarterRegion({roads:[],landmarks:[],waypoints:[],teleports:[]}),vendor='starter-vendor-01',peer='starter-worker-shop-01',point=x=>({x,y:0,z:0}),spots={market:point(0),work_shop_01:point(2)};
 const pos=(id,place)=>{const n=region.residents.find(n=>n.id===id),q=region.places[place==='home'?n.homePlace:place];return spots[place]??(q&&{x:q[0]+1000,y:0,z:q[1]+1000})};
 const residents=region.residents.map(n=>({...n,position:pos(n.id,n.id===vendor?'market':n.id===peer?'work_shop_01':'home')}));
 const save={data:{v:1,money:50,picked:{}},write:()=>true},clock={day:1,hour:9},defs=extendItemDefinitions({}),items=createItemRuntime(save,()=>defs);
 const opts={save,getDefinitions:()=>defs,regionId:region.id,clock,residents,places:Object.keys(region.places),content:createStarterLivingContent(region.id,{managedResidents:true,logistics:true}),positionFor:({npcId,placeId})=>pos(npcId,placeId),routeFor:({npcId,from,placeId,metersPerTick})=>{const to=pos(npcId,placeId);return to?buildLogicalRoute({regionId:region.id,from,to,metersPerTick,findPath:()=>[to],validateSegment:()=>true}):{ok:false}},validateRoute:()=>true,conversationPair:()=>true,participationReach:()=>true};
 const rt=createLivingWorldRuntime(opts);a(rt.ok,'T5 real town runtime');
 const drain=t=>{clock.day=Math.floor(t/1440)+1;clock.hour=(t%1440+.01)/60;let r;for(let n=0;n<2000;n++){r=rt.update();if(!r.ok||!r.pending)break;}if(!r.ok||r.pending)throw Error('T5 group scheduler '+JSON.stringify(r));};
 drain(545);
 a(rt.knownEvents(vendor).some(e=>e.typeId==='starter_stock_shortage')&&!rt.knownEvents(peer).length,'T5 actual scheduler observes privately');
 const obs=(now,active=true)=>rt.updateConversations({active,player:point(0),now,npcs:[vendor,peer].map(id=>({id,...rt.position(id),stationary:true}))});
 const view=obs(1);
 a(view.some(g=>g.templateId==='starter.group.starter_stock_shortage'&&g.npcIds.includes(vendor)&&g.npcIds.includes(peer))&&[vendor,peer].every(id=>rt.activity(id).phase==='paused'),'T5 actual group materializes and holds real jobs');
 a(rt.beginTalk(vendor),'T5 join actual group');
 const choice=rt.participationChoices(vendor).find(c=>c.id==='living.group.share');
 a(choice&&rt.executeParticipation(vendor,choice).ok&&rt.knownEvents(peer).length===1&&save.data.npcStates[peer].relationships.player.affinity===1,'T5 actual group share and player affinity');
 a(!rt.executeParticipation(vendor,choice).ok,'T5 duplicate participation denied');
 obs(2,false);
 a(!rt.groupFor(vendor)&&[vendor,peer].every(id=>rt.activity(id).phase==='running'),'T5 release resumes both jobs');
 items.createFor('npc:'+vendor,'roadside_mugwort',2,70);drain(550);
 a(!rt.knownEvents(peer).length,'T5 actual scheduler resolves event after restock');
 console.log('PASS NPC-004/T5 actual group formation, hold, join, information, affinity, resume and resolution');
 }


 // Existing production Society service selection/execution, with controlled
 // activity snapshots and non-DOM UI stubs.
 {
 const {readFile}=await import('node:fs/promises');
 const {runNpcAction}=await import('../src/core/npc-dialogue.js');
 const part=await readFile(new URL('../src/gameplay/gameplay.part.js',import.meta.url),'utf8');
 const defs=extendItemDefinitions({fixture_sword:{name:'Fixture',kind:'weapon',rarity:'common',value:8,price:8,dmg:1,rate:1,reach:1}});
 const save={data:{v:1,money:50},write:()=>true},items=createItemRuntime(save,()=>defs),cook={id:'starter-cook-01',role:'folk'},vendor={id:'starter-vendor-01',role:'vendor'},guild={id:'starter-guild-01',role:'guild'},inn={id:'starter-inn-01',role:'inn'},smith={id:'starter-smith-01',role:'smith'},meal='starter_mushroom_stew';
 items.initialize();items.seedMerchant('npc:'+vendor.id,'vendor');items.seedMerchant('npc:'+smith.id,'smith');items.registerActor('npc:'+cook.id);items.createFor('npc:'+cook.id,meal,1,70);items.registerOfferPolicy('fixture:meal',()=>true);
 const lot=items.holdingsFor('npc:'+cook.id)[0].record.id;
 a(items.commitOperation({operationId:'fixture:meal',kind:'offerUpdate',actorId:'npc:'+cook.id,payload:{policyId:'fixture:meal',definitionId:meal,customerBuyPrice:8,customerSellPrice:null,stockRecordIds:[lot],minimumQuality:0,expected:null,tick:540}}).ok,'T4 service fixture real stock');
 const herb={id:'starter-herbalist-01',role:'folk'},mugwort='roadside_mugwort';
 items.registerActor('npc:'+herb.id);items.createFor('npc:'+herb.id,mugwort,1,70);
 const herbLot=items.holdingsFor('npc:'+herb.id)[0].record.id;
 a(items.commitOperation({operationId:'fixture:herb-retail',kind:'offerUpdate',actorId:'npc:'+herb.id,payload:{policyId:'fixture:meal',definitionId:mugwort,customerBuyPrice:4,customerSellPrice:null,stockRecordIds:[herbLot],minimumQuality:0,expected:null,tick:540}}).ok,'T4 herbalist owned retail lot');
 const activities=new Map(),open=(id,place,phase='running',kind='work',travel=false)=>activities.set(id,{placeId:place,phase,kind,travel});
 const folk={living:{managed:id=>activities.has(id),activity:id=>activities.get(id),requestChoices:()=>[],participationChoices:()=>[]},list:[]};
 const Society=new Function('Inventory','ITEMS','Guild','INN_PRICE','Save','runNpcAction','STARTER_PRODUCTION_PLACES',part.slice(part.indexOf('var Society = class'),part.indexOf('var COL ='))+'\nreturn Society;')(items,defs,{state:{registered:false},readyList:()=>[]},3,save,runNpcAction,STARTER_PRODUCTION_PLACES);
 const soc=new Society({ui:{say(){}},clock:{day:1,hour:9},folk,region:{places:{}}});soc.canInteract=()=>true;
 open(cook.id,'restaurant','paused');const choice=soc.choices(cook).find(c=>c.id==='shop.buy');a(choice?.itemId===meal,'T4 restaurant actual service sale listed');
 open(cook.id,'kitchen_market');a(!soc.choices(cook).length&&!soc.executeChoice(cook,choice).ok&&items.count(meal,'npc:'+cook.id)===1,'T4 away from service stale denied');
 open(cook.id,'restaurant','paused');a(soc.executeChoice(cook,choice).ok&&items.count(meal)===1&&items.balance()===42&&items.balance('npc:'+cook.id)===8,'T4 real sale through production Society');
 a(!soc.executeChoice(cook,choice).ok,'T4 stale sold out choice denied');
 open(guild.id,'guild');a(soc.choices(guild).some(c=>c.id==='guild.register'),'T4 guild open');
 open(guild.id,'home','running','rest');a(!soc.choices(guild).length,'T4 guild closed');
 open(inn.id,'inn');a(soc.choices(inn).some(c=>c.id==='inn.sleep'),'T4 inn open');open(inn.id,'inn','running','rest');a(!soc.choices(inn).length,'T4 inn off-duty');
 open(vendor.id,'market','running','travel',true);a(!soc.choices(vendor).length,'T4 travel not open');
 open(smith.id,'workshop');a(soc.choices(smith).some(c=>c.id==='shop.buy'&&c.itemId==='fixture_sword'),'T4 smith existing stock service');
 open(herb.id,'herbalist');a(!soc.choices(herb).some(c=>c.id==='shop.buy'),'T4 central supply shortage suppresses surplus retail');
 items.createFor('npc:'+vendor.id,mugwort,2,70);
 const herbChoice=soc.choices(herb).find(c=>c.id==='shop.buy');a(herbChoice?.itemId===mugwort,'T4 surplus herbalist shop opens with sufficient central stock');
 open(herb.id,'home','running','rest');a(!soc.executeChoice(herb,herbChoice).ok,'T4 herbalist stale away choice rejected');
 open(herb.id,'herbalist');a(soc.executeChoice(herb,herbChoice).ok&&items.count(mugwort)===1&&items.count(mugwort,'npc:'+herb.id)===0&&items.balance('npc:'+herb.id)===4,'T4 actual surplus sale');
 console.log('PASS NPC-004/T4 actual Society service choices, stale rejection, restaurant and herbalist sales');
 }

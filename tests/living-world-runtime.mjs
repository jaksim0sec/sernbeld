import {createLivingWorldRuntime} from '../src/core/living-world-runtime.js';
import {createItemRuntime,extendItemDefinitions} from '../src/core/shared-items.js';
import {buildLogicalRoute,RESIDENT_WALK_SPEED} from '../src/core/npc-movement.js';
let checks=0;const a=(v,m)=>{if(!v)throw Error(m);checks++};
const defs=extendItemDefinitions({flower:{kind:'material',rarity:'common',name:'flower',value:2},sword:{kind:'weapon',rarity:'common',name:'sword',value:15,price:15,dmg:14,rate:1.6,reach:2.1}});
const residents=[{id:'smith',role:'smith',position:{x:0,y:0,z:0}},{id:'a',position:{x:0,y:0,z:0}}];
const clock={day:1,hour:8};
let writes=0;const save={data:{v:1,money:7,npcStates:{a:{lineI:5}}},write(){writes++;return true}};
const opts={save,getDefinitions:()=>defs,regionId:'kael',clock,residents,places:['home']};
const empty=createLivingWorldRuntime(opts),items=createItemRuntime(save,()=>defs);
a(empty.ok&&!empty.managed('a')&&items.balance('npc:smith')===100&&items.count('sword','npc:smith')===1,'startup merchant registration');
a(items.balance('npc:a')===0&&save.data.npcStates.a.lineI===5,'legacy state preserved');
const snapshot=JSON.stringify(save.data);a(empty.update().ok&&JSON.stringify(save.data)===snapshot&&writes===1,'empty engine no per-frame save');
a(createLivingWorldRuntime(opts).ok&&JSON.stringify(save.data)===snapshot,'no duplicate seeding');
const policy={definitions:{actions:[{id:'walk',handlerId:'move',duration:1,interruptPolicy:'pauseable',needWeights:{},placeId:'home'}],roles:[{id:'worker',actionIds:['walk'],needWeights:{}}],profiles:[{id:'a',regionId:'kael',roleId:'worker',tags:[]}]},handlers:{}};
let plannedPace;
const rt=createLivingWorldRuntime({...opts,content:policy,routeFor({from,metersPerTick}){plannedPace=metersPerTick;const to={x:3,y:0,z:0};return buildLogicalRoute({regionId:'kael',from,to,metersPerTick,findPath:()=>[to],validateSegment:()=>true})},validateRoute:()=>true});
a(rt.ok&&rt.managed('a')&&!rt.managed('smith'),'selective ownership');
a(rt.update().ok&&save.data.npcStates.a.currentAction.actionId==='walk','clock starts job');
a(plannedPace===RESIDENT_WALK_SPEED,'new managed routes use shared default pace');
a(rt.beginTalk('a')&&save.data.npcStates.a.currentAction.paused,'talk pauses');
a(rt.canTalk('a')&&!rt.beginTalk('a'),'active dialogue remains reachable without duplicate pause');
clock.hour=8+3.1/60;a(rt.update('a').ok&&rt.position('a').x===0,'pause remains while talking');
a(rt.update(null).ok&&!save.data.npcStates.a.currentAction.paused,'closing talk resumes');
clock.hour=8+7.1/60;a(rt.update().ok&&rt.position('a').x===3,'arrival via game clock');
const future={data:{...JSON.parse(snapshot),livingWorld:{...JSON.parse(snapshot).livingWorld,version:99}},write(){throw Error('unexpected write')}};
const original=JSON.stringify(future.data);a(!createLivingWorldRuntime({...opts,save:future}).ok&&JSON.stringify(future.data)===original,'future version untouched');
console.log('PASS living-world runtime bridge: '+checks+' checks');

const groupResidents=[{id:'a',role:'worker',position:{x:0,y:0,z:0}},{id:'b',role:'worker',position:{x:1,y:0,z:0}}];
let reach=true;
const groupSave={data:{v:1,money:0},write:()=>true};
const groupRuntime=createLivingWorldRuntime({save:groupSave,getDefinitions:()=>defs,regionId:'kael',clock:{day:1,hour:8},residents:groupResidents,
 content:{definitions:{participationActions:[{id:'chat',kind:'reply',label:'Chat',reply:'Hi'}],conversationTemplates:[{id:'talk',topic:'talk',regionIds:['kael'],slots:[{id:'a',tags:['worker']},{id:'b',tags:['worker']}],turns:[{slotId:'a',text:'Hello',duration:5}],participationIds:['chat']}]}},
 conversationPair:()=>true,participationReach:()=>reach});
const groupLines=groupRuntime.updateConversations({active:true,player:{x:0,y:0,z:1},now:0,npcs:groupResidents.map(n=>({id:n.id,...n.position,stationary:true}))});
a(groupRuntime.ok&&groupLines.length===1&&groupRuntime.beginTalk('a'),'join group via runtime');
const groupChoices=groupRuntime.participationChoices('a');
a(groupChoices.length===1&&groupRuntime.executeParticipation('a',groupChoices[0]).text==='Hi','group reply via runtime');
groupRuntime.update('a');a(!!groupRuntime.groupFor('a'),'joined hold survives open dialogue');
reach=false;
a(!groupRuntime.participationChoices('a').length&&!groupRuntime.executeParticipation('a',groupChoices[0]).ok,'stale group reach rejects execution');
groupRuntime.update('a');a(!groupRuntime.groupFor('a'),'invalid group released');
console.log('PASS group participation runtime integration: 5 checks');

 // NPC-004/T2: authored residents and actual registry/utility/scheduler.
 // The scaled fixture is deliberately not a production-world route gate.
import {createStarterRegion,createStarterLivingContent,stageStarterGatherClock,starterGatherNow} from '../src/core/world-layout.js';
const pilotRegion=createStarterRegion({roads:[],landmarks:[],waypoints:[],teleports:[]});
const pilotContent=createStarterLivingContent(pilotRegion.id,{managedResidents:true});
const pilotPoint=(n,place)=>{const p=pilotRegion.places[place==='home'?n.homePlace:place];return p&&{x:p[0]*.01,y:0,z:p[1]*.01}};
const pilotCast=pilotRegion.residents.map(n=>({...n,position:pilotPoint(n,['starter-worker-shop-01','starter-worker-shop-02'].includes(n.id)?n.day[1][1]:'home')}));
const pilotSave={data:{v:1,money:7,npcStates:{'starter-worker-shop-01':{lineI:5}}},write:()=>true};
const pilotClock={day:1,hour:9};
let blockedId='starter-worker-farm-05';
const pilotOpts={save:pilotSave,getDefinitions:()=>defs,regionId:pilotRegion.id,clock:pilotClock,residents:pilotCast,places:Object.keys(pilotRegion.places),content:pilotContent,
 routeFor({npcId,from,placeId,metersPerTick}){
  const n=pilotCast.find(n=>n.id===npcId),to=pilotPoint(n,placeId);
  if(npcId===blockedId||!to)return {ok:false,reason:'unreachable'};
  return buildLogicalRoute({regionId:pilotRegion.id,from,to,metersPerTick,findPath:()=>[to],validateSegment:()=>true});
 },validateRoute:()=>true};
let pilot=createLivingWorldRuntime(pilotOpts);
a(pilot.ok&&pilotContent.definitions.profiles.length===35&&pilotCast.every(n=>pilot.managed(n.id)),'NPC-004: all 35 authored profiles managed in pilot');
a(pilotSave.data.npcStates['starter-worker-shop-01'].lineI===5,'NPC-004: existing dialogue memory preserved');
for(const id of ['starter-worker-shop-01','starter-worker-shop-02'])Object.assign(pilotSave.data.npcStates[id].needs,{starter_duty:50,starter_fatigue:70});
function drainPilot(){for(let i=0;i<500;i++){const r=pilot.update();a(r.ok,'NPC-004: scheduler tick '+JSON.stringify(r));if(!r.pending)return}throw Error('pilot backlog');}
drainPilot();
const ps=id=>pilotSave.data.npcStates[id];
a(ps('starter-worker-shop-01').currentAction.actionId==='starter_work_trade','NPC-004: responsibility changes decision');
a(ps('starter-worker-shop-02').currentAction.actionId==='starter_rest','NPC-004: recovery preference changes decision at same needs/time');
a(!ps(blockedId).currentAction&&JSON.stringify(pilot.position(blockedId))===JSON.stringify(pilotCast.find(n=>n.id===blockedId).position),'NPC-004: blocked route cannot invent work or movement');
blockedId=null;pilotClock.hour=9+35.1/60;drainPilot();
a(pilotSave.data.livingWorld.scheduler.length===35&&new Set(pilotSave.data.livingWorld.scheduler.map(j=>j.npcId)).size===35,'NPC-004: single job authority for every resident');
a(ps('starter-worker-shop-01').needs.starter_duty<50&&ps('starter-worker-shop-02').needs.starter_fatigue<70,'NPC-004: completed job affects needs');
const priorSerial=pilotSave.data.livingWorld.nextSerial,priorState=JSON.stringify(pilotSave.data);
pilot=createLivingWorldRuntime(pilotOpts);
a(pilot.ok&&pilotSave.data.livingWorld.nextSerial===priorSerial&&JSON.stringify(pilotSave.data)===priorState,'NPC-004: reload is idempotent');
pilotClock.hour=10.1;const beforeFailure=JSON.stringify(pilotSave.data);pilotSave.write=()=>false;
a(!pilot.update().ok&&JSON.stringify(pilotSave.data)===beforeFailure,'NPC-004: failed save rolls back jobs and needs');
pilotSave.write=()=>true;drainPilot();
console.log('PASS NPC-004/T2 managed pilot: authored profiles, utility contrast, route rejection, reload and rollback (fixture geometry)');


// Direct lifecycle gate: wait for a running stationary job, not a valid decision gap.
const worker='starter-worker-shop-01';
let work=null;
for(let i=0;i<40;i++){
 const tick=pilotSave.data.livingWorld.worldTick+1;
 pilotClock.day=1+Math.floor(tick/1440);pilotClock.hour=(tick%1440+.01)/60;
 drainPilot();const current=pilot.activity(worker);
 if(current?.phase==='running'&&!current.travel){work=current;break}
}
a(work?.jobId&&work.placeId,'NPC-004: authoritative action projection');
const readonly=pilot.activity(worker);readonly.placeId='forged';
a(pilot.activity(worker).placeId===work.placeId,'NPC-004: projection is read-only');
blockedId=worker;pilotClock.hour=(work.dueTick+.01)/60;drainPilot();
a(ps(worker).lastActionResult?.ok===false,'NPC-004: blocked stationary completion does not earn credit');
blockedId=null;
console.log('PASS NPC-004/T2 short stationary completion/authority regression');

import {selectResidentGesture,residentClipTime} from '../src/entities/character/resident-gesture.js';
const job={phase:'running',kind:'work',jobId:'test',elapsed:2,remaining:20},contact={kind:'work',slot:'anvil'};
a(selectResidentGesture({activity:job,contact}).id==='claude.life.hammer','NPC-004/T3 real work contact selects hammer');
a(selectResidentGesture({activity:{...job,elapsed:0},contact}).id==='claude.life.toHammer','NPC-004/T3 entry stage');
a(selectResidentGesture({activity:{...job,remaining:.2},contact}).id==='claude.life.fromHammer','NPC-004/T3 exit stage');
a(selectResidentGesture({activity:job})===null,'NPC-004/T3 absent contact cannot create hammer work');
a(selectResidentGesture({activity:{...job,travel:true},contact})===null,'NPC-004/T3 travel keeps gait authority');
a(selectResidentGesture({activity:{...job,phase:'paused'},social:'speaker',contact}).kind==='social','NPC-004/T3 actual dialogue overrides work pose');
console.log('PASS NPC-004/T3 resident motion eligibility and phase selection');

const sit={phase:'running',kind:'rest',jobId:'seat',elapsed:0,remaining:20},seat={kind:'seat',reading:true};
a(selectResidentGesture({activity:sit,contact:seat}).id==='claude.life.sit','NPC-004/T3 seat entry');
a(selectResidentGesture({activity:{...sit,elapsed:5},contact:seat}).id==='claude.life.read','NPC-004/T3 actual assigned seat reading');
a(selectResidentGesture({activity:{...sit,elapsed:19,remaining:.4},contact:seat}).id==='claude.life.stand','NPC-004/T3 seat exit');
a(selectResidentGesture({activity:{...sit,elapsed:5}}).kind==='rest','NPC-004/T3 no seat means standing fallback');
console.log('PASS NPC-004/T3 seat phase and absent-slot controls');

// Logical time advances eligibility only; a held/accelerated clock must not
// slow down or accelerate the repeated authored motion.
const hammerLoop={loop:true,duration:5};
a(residentClipTime(hammerLoop,{kind:'hammer',time:100},.5,2)===2.5,'NPC-004/T3 loop uses real seconds, not changing game minutes');
a(residentClipTime(hammerLoop,{kind:'hammer',time:0},1.5,2)===3.5,'NPC-004/T3 real loop catches up after skipped render frames');
a(residentClipTime({loop:false,duration:.7},{kind:'hammer',time:.4},5)===.4,'NPC-004/T3 transition retains job phase');
console.log('PASS NPC-004/T3 real-time loop projection controls');


 // NPC-004/T4: actual authored content and shared-item operations, controlled work endpoint.
 {
  const vendor='starter-vendor-01',owner='npc:'+vendor,item='roadside_mugwort',action='starter_restock_mugwort',regionId='sernbeld';
  const point={x:1,y:0,z:2},npc={region:regionId,logicalPosition:point};
  const content=createStarterLivingContent(regionId,{managedResidents:true});
  const save={data:{v:1,money:50,npcStates:{[vendor]:npc},livingWorld:{regionSignals:{[regionId]:{}}}},write:()=>true};
  let blocked=false;
  const adapters={positionFor:({npcId,placeId})=>!blocked&&npcId===vendor&&placeId==='market'?point:null,metersPerTick:RESIDENT_WALK_SPEED};
  const items=createItemRuntime(save,()=>defs);items.initialize();items.seedMerchant(owner,'vendor');
  const offer=()=>items.merchantOffers(owner).find(o=>o.definitionId===item);
  const total=()=>items.balance()+items.balance(owner);
  const money=total(),price=offer().customerBuyPrice;
  items.createFor(items.player,item,2,70);
  // Real requestComplete ledger operation, fixture authorization of the existing delivery.
  items.registerRequestPolicy('test:delivery',q=>q.actorId===items.player&&q.payload.recipientId===owner&&q.payload.reward===6);
  const supply=items.planSupply({actorId:items.player,selector:{definitionId:item,minimumQuality:40},quantity:2});
  a(supply.ok&&items.commitOperation({operationId:'test:delivery',kind:'requestComplete',actorId:items.player,payload:{policyId:'test:delivery',recipientId:owner,allocations:supply.allocations,reward:6,tick:540}}).ok,'T4 actual ledger delivery');
  a(items.count(item,owner)===2&&items.count(item)===0&&total()===money&&offer().stockRecordIds.length===0,'T4 delivery conserved stock and silver; starts off shelf');
  const handler=content.bindHandlers(adapters)[action];
  a(!!handler,'T4 missing restock handler');
  content.configureItems(items,adapters);
  const input={npcId:vendor,actorId:owner,npc,at:540,items,context:{regionSignals:{}}};
  a(content.definitions.roles.find(r=>r.id==='starter_trade').actionIds.includes(action),'T4 action registered on existing trade role');
  a(!handler.plan({...input,npcId:'starter-worker-shop-01'}).ok&&!handler.plan({...input,at:120}).ok,'T4 wrong actor and off-duty denied');
  const planned=handler.plan(input);a(planned.ok&&planned.plan.command.kind==='offerUpdate','T4 eligible real offer command');
  const cmd={operationId:'test:restock',actorId:owner,kind:planned.plan.command.kind,payload:{...planned.plan.command.payload,tick:542}};
  a(!items.canExecute({...cmd,payload:{...cmd.payload,customerBuyPrice:price+1}}).ok,'T4 cannot change existing price');
  blocked=true;a(!handler.canComplete({npcId:vendor,npc,plan:planned.plan})&&!items.canExecute(cmd).ok,'T4 blocked work denied by handler and ledger policy');blocked=false;
  a(handler.canComplete({npcId:vendor,npc,plan:planned.plan})&&items.canExecute(cmd).ok,'T4 reachable work validates');
  const before=JSON.stringify(save.data);save.write=()=>false;
  a(!items.commitOperation(cmd).ok&&JSON.stringify(save.data)===before,'T4 failed write rolls back stock exposure');
  save.write=()=>true;
  a(items.commitOperation(cmd).ok&&offer().stockRecordIds.length===1&&offer().customerBuyPrice===price&&items.count(item,owner)===2&&total()===money,'T4 real stock published without fabrication');
  a(!handler.plan(input).ok&&!items.canExecute({...cmd,operationId:'test:stale'}).ok,'T4 no repeat job or stale quote');
  const reloaded=createItemRuntime(save,()=>defs);reloaded.initialize();
  a(reloaded.buyDefinition(owner,item).ok&&items.count(item,owner)===1&&items.count(item)===1&&total()===money,'T4 purchase after reload conserves stock and silver');
  console.log('PASS NPC-004/T4 authored restock/ledger delivery, rejection, rollback, purchase and reload (fixture endpoint)');
 }


 // NPC-004/T4: real ledger, actual authored logistics policies; controlled terrain and gather adapter.
 {
  const regionId='sernbeld-starter',supplier='starter-herbalist-01',carrier='starter-worker-farm-05',merchant='starter-vendor-01',item='roadside_mugwort',node='starter-mugwort-0';
  const aid=id=>'npc:'+id,point=x=>({x,y:0,z:0}),spots={herbalist:point(0),supply_pickup:point(2),market:point(12),supply_market:point(14),northTrade:point(20),supply_north:point(22),['gather_'+node]:point(-3),work_farm_05:point(30)};
  const clock=stageStarterGatherClock({picked:{[node]:999900,'herb:1':123}},540,1000000);
  a(clock.picked[node]===starterGatherNow(540)-100&&clock.picked['herb:1']===123&&stageStarterGatherClock(clock,541,1001000)===clock,'T4 shared logical cooldown migration preserves unexpired pickup and other nodes');
  const region=createStarterRegion({roads:[],landmarks:[],waypoints:[],teleports:[]});
  a(['supply_pickup','supply_market','supply_north','gather_'+node].every(k=>region.places[k]&&region.townV14.approachCandidates[k]?.length),'T4 registered real authored logistics approach candidates');
  const content=createStarterLivingContent(regionId,{managedResidents:true,logistics:true});
  const save={data:{v:1,money:50,picked:{},livingWorld:{worldTick:540,regionSignals:{[regionId]:{}},scheduler:[]},npcStates:{}},write:()=>true};
  for(const [id,k] of [[supplier,'herbalist'],[carrier,'work_farm_05'],[merchant,'market']])save.data.npcStates[id]={region:regionId,logicalPosition:spots[k]};
  const state=id=>save.data.npcStates[id],move=(id,k)=>{state(id).logicalPosition=spots[k]};
  let blocked=false;
  const adapters={positionFor:({placeId})=>spots[placeId]??null,routeFor({from,placeId,metersPerTick}){const to=spots[placeId];return to?buildLogicalRoute({regionId,from,to,metersPerTick,findPath:()=>[to],validateSegment:()=>!blocked}):{ok:false}},metersPerTick:RESIDENT_WALK_SPEED,canHandoff:()=>!blocked};
  const items=createItemRuntime(save,()=>defs);items.initialize();items.seedMerchant(aid(merchant),'vendor');items.registerActor(aid(supplier));items.registerActor(aid(carrier));
  const count=id=>items.count(item,aid(id)),all=()=>count(supplier)+count(carrier)+count(merchant)+items.count(item),money=()=>items.balance()+[supplier,carrier,merchant].reduce((sum,id)=>sum+items.balance(aid(id)),0),totalMoney=money();
  const read={...items,resident:id=>save.data.livingWorld.scheduler.some(j=>j.npcId===id&&j.plan?.route)?null:state(id),pickedAt:id=>save.data.picked[id]??null};
  content.configureItems(items,adapters);
  items.registerGatherSource(regionId+':gather',(q,data)=>q.actorId===aid(supplier)&&q.payload.nodeId===node&&data.npcStates[supplier].logicalPosition.x===-3?{definitionId:item,quantity:2,quality:70,respawnMs:600000}:null);
  const handlers=content.bindHandlers(adapters);
  const plan=(id,action,at=540)=>handlers[action].plan({npcId:id,actorId:aid(id),npc:state(id),at,items:read,context:{regionSignals:{}}});
  const route=(id,at)=>plan(id,'starter_travel',at);
  const cmd=(id,job,p,at=540)=>({operationId:job,actorId:aid(id),kind:p.plan.command.kind,payload:{...p.plan.command.payload,tick:at}});
  a(!plan(carrier,'starter_cargo_handoff').ok&&route(carrier).ok===false,'T4 no invented cargo or idle transport trip');
  const outgoing=route(supplier);a(outgoing.ok&&outgoing.plan.placeId==='gather_'+node&&outgoing.plan.route.length===3,'T4 supplier navigates to real node');
  move(supplier,'gather_'+node);
  const harvest=plan(supplier,'starter_harvest_mugwort'),gather=cmd(supplier,'test:harvest',harvest);
  a(harvest.ok&&gather.payload.nodeId===node&&items.commitOperation(gather).ok&&count(supplier)===2&&all()===2,'T4 physical node operation creates only its yielded lot');
  a(!items.gather(node,item,1,50,starterGatherNow(541),600000).ok,'T4 player and NPC share the harvested node cooldown');
  a(route(supplier).plan.placeId==='herbalist'&&route(carrier).plan.placeId==='supply_pickup','T4 loaded supplier returns and carrier routes to pickup');
  move(supplier,'herbalist');move(carrier,'supply_pickup');
  const pickup=plan(supplier,'starter_cargo_handoff');
  a(pickup.ok&&pickup.plan.reserve===true,'T4 pickup requires actual reserved owned lot');
  const pick=cmd(supplier,'test:pickup',pickup);
  const reservation=items.reserve({operationId:pick.operationId,actorId:pick.actorId,allocations:pick.payload.allocations,expiresAt:542,tick:540,policyId:pick.payload.policyId});
  a(reservation.ok,'T4 reserves pickup stock');
  const reserved={...pick,payload:{...pick.payload,reservationId:pick.operationId,tick:541}};
  blocked=true;a(!items.canExecute(reserved).ok,'T4 obstruction rejects reserved handoff');blocked=false;
  save.data.livingWorld.scheduler=[{npcId:carrier,plan:{route:{}}}];a(!items.canExecute(reserved).ok,'T4 moving recipient cannot receive');save.data.livingWorld.scheduler=[];
  const before=JSON.stringify(save.data);save.write=()=>false;a(!items.commitOperation(reserved).ok&&JSON.stringify(save.data)===before,'T4 failed pickup restores reservation and ownership');save.write=()=>true;
  a(items.commitOperation(reserved).ok&&count(supplier)===0&&count(carrier)===2&&all()===2,'T4 courier obtains actual cargo');
  const trip=route(carrier);a(trip.ok&&trip.plan.placeId==='supply_market'&&trip.plan.cargo===item,'T4 real owned cargo drives delivery route');
  move(carrier,'supply_market');
  const delivery=plan(carrier,'starter_cargo_handoff');
  a(delivery.ok&&delivery.plan.reserve,'T4 delivery at actual paired market anchors');
  const drop=cmd(carrier,'test:drop',delivery);
  a(items.reserve({operationId:drop.operationId,actorId:drop.actorId,allocations:drop.payload.allocations,expiresAt:542,tick:540,policyId:drop.payload.policyId}).ok,'T4 reserves delivery cargo');
  a(!items.canExecute({...drop,payload:{...drop.payload,reservationId:drop.operationId,tick:1200}}).ok,'T4 closed businesses cannot accept delivery');
  a(items.commitOperation({...drop,payload:{...drop.payload,reservationId:drop.operationId,tick:541}}).ok&&count(carrier)===0&&count(merchant)===2&&all()===2,'T4 actual delivery changes ledger owner');
  const restock=plan(merchant,'starter_restock_mugwort');
  a(restock.ok&&items.commitOperation(cmd(merchant,'test:publish',restock)).ok&&items.buyDefinition(aid(merchant),item).ok&&all()===2&&money()===totalMoney,'T4 retail sale conserves all goods and silver');
  a(!plan(carrier,'starter_cargo_handoff').ok,'T4 no fabricated repeat delivery');
  console.log('PASS NPC-004/T4 shared-clock and supplier/courier/shop policy controls (controlled terrain)');
 }

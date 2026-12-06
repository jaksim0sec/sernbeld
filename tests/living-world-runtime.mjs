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
import {createStarterRegion,createStarterLivingContent} from '../src/core/world-layout.js';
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

 // Recheck a stationary job's site at completion, and observe a full day
 // through the real scheduler. No work credit for a newly blocked site.
pilotClock.hour=10.2;drainPilot();
const worker='starter-worker-shop-01';
const work=pilot.activity(worker);
a(work&&work.jobId&&work.placeId,'NPC-004: authoritative action projection');
const readonly=pilot.activity(worker);readonly.placeId='forged';
a(pilot.activity(worker).placeId===work.placeId,'NPC-004: projection is read-only');
blockedId=worker;
const until=pilot.activity(worker).dueTick;
if(Number.isSafeInteger(until)){
 pilotClock.hour=(until+.01)/60;drainPilot();
 a(ps(worker).lastActionResult?.ok===false,'NPC-004: blocked stationary completion does not earn credit');
}
blockedId=null;
const startTick=pilotSave.data.livingWorld.worldTick;
const samples=[],allKinds=new Set(),completed=new Set();
for(let tick=startTick+60;tick<=startTick+1440;tick+=60){
 pilotClock.day=1+Math.floor(tick/1440);pilotClock.hour=(tick%1440+.01)/60;
 const t0=performance.now();drainPilot();samples.push(performance.now()-t0);
 for(const n of pilotCast){
  const status=pilot.activity(n.id),p=pilot.position(n.id);
  a(status&&p&&[p.x,p.y,p.z].every(Number.isFinite),'NPC-004: daily safe finite logical position');
  allKinds.add(status.kind);
  if(ps(n.id).lastActionResult?.ok)completed.add(n.id);
 }
 a(pilotSave.data.livingWorld.scheduler.length===35&&new Set(pilotSave.data.livingWorld.scheduler.map(j=>j.npcId)).size===35,'NPC-004: no daily duplicate authority');
}
a(completed.size===35&&allKinds.has('work')&&allKinds.has('rest'),'NPC-004: full day work/rest coverage');
console.log('NPC-004/T2 fixture 24h '+JSON.stringify({completed:completed.size,kinds:[...allKinds],maxHourlyDrainMs:Math.max(...samples)}));

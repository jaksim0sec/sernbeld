import {createTopicResolver,graphGroupTopic} from './npc-topic.js';
import {createLivingWorldRegistry} from './living-world-registry.js';
import {createLivingWorldState} from './living-world-state.js';
import {createNpcScheduler} from './npc-scheduler.js';
import {createItemRuntime} from './shared-items.js';
import {gameClockTick,RESIDENT_WALK_SPEED} from './npc-movement.js';
import {createWorldSociety} from './world-society.js';
import {createConversationBridge} from './npc-conversation.js';
import {createNpcRequests} from './npc-requests.js';
import {createNpcParticipation} from './npc-participation.js';
const copy=v=>JSON.parse(JSON.stringify(v));
const fail=reason=>({ok:false,reason});
const point=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
export function createLivingWorldRuntime({save,getDefinitions,regionId,residents,clock,places=[],content={},routeFor,positionFor,validateRoute,conversationPair=()=>false,prepareConversation=null,participationReach=()=>false,configureItems=()=>{},onCommit=()=>{},budget=32}){
 const known=new Map(residents.map(n=>[n.id,n]));
 if(known.size!==residents.length)return fail('duplicate_resident');
 let boundHandlers={};
 try{boundHandlers=content.bindHandlers?.({routeFor,positionFor,metersPerTick:RESIDENT_WALK_SPEED,canHandoff:conversationPair})??{}}catch{return fail('invalid_handlers')}
 const handlers={move:{plan({npcId,npc,action}){
  if(!point(npc.logicalPosition)||!action.placeId||typeof routeFor!=='function')return fail('unreachable');
  const r=routeFor({npcId,from:npc.logicalPosition,placeId:action.placeId,metersPerTick:action.metersPerTick??RESIDENT_WALK_SPEED});
  return r?.ok?{ok:true,plan:{route:r.route}}:fail(r?.reason??'unreachable');
 }},...(content.handlers??{}),...boundHandlers};
 const registry=createLivingWorldRegistry({handlers:Object.keys(handlers),regions:[regionId],places,societyHandlers:Object.keys(content.societyHandlers??{}),dialogueHandlers:content.dialogueHandlers??[],dialogueActions:content.dialogueActions??[],dialogueQuests:content.dialogueQuests??[]});
 const defs=content.definitions??{},overrides=new Map((defs.profiles??[]).map(p=>[p.id,p]));
 if(overrides.size!==(defs.profiles??[]).length||[...overrides.keys()].some(id=>!known.has(id)))return fail('invalid_profile');
 const registered=registry.registerDefinitions({...defs,profiles:residents.map(n=>overrides.get(n.id)??{id:n.id,regionId,roleId:null,tags:n.role?[n.role]:[]})});
 if(!registered.ok)return registered;
 const topics=createTopicResolver(registry);
 const society=createWorldSociety(registry,content.societyHandlers??{});
 const requests=createNpcRequests(registry);
 const participation=createNpcParticipation(registry,society,requests);
 const managed=new Set(registry.list('profiles').filter(p=>registry.get('roles',p.roleId)?.actionIds.length).map(p=>p.id));
 const initialTick=gameClockTick(clock);if(initialTick===null)return fail('invalid_clock');
 const before=copy(save.data),staged={data:copy(save.data),write:()=>true};
 const initialState=createLivingWorldState(staged,registry,getDefinitions);
 const pre=initialState.status();if(!pre.ok)return pre;
 try{
  const items=createItemRuntime(staged,getDefinitions);items.initialize();
  for(const n of residents)if(n.role==='smith'||n.role==='vendor')items.seedMerchant('npc:'+n.id,n.role);
  // After merchants exist: their posted prices define each worker's one-time starting capital.
  for(const w of content.workingCapital??[])if(residents.some(n=>'npc:'+n.id===w.actorId))items.seedWorkingCapital(w);
  const result=initialState.initialize({worldTick:initialTick});if(!result.ok)return result;
  for(const id of managed){const n=staged.data.npcStates[id],initial=known.get(id).position;
   if(!n.logicalPosition){if(!point(initial))return fail('missing_initial_position');n.logicalPosition=copy(initial)}
  }
  if(!society.valid(staged.data)||!requests.valid(staged.data))return fail('invalid_society');
  if(staged.data.livingWorld.worldTick>initialTick)return fail('clock_behind');
  if(!managed.size&&!society.enabled()&&!requests.enabled()&&!staged.data.livingWorld.scheduler.length)staged.data.livingWorld.worldTick=initialTick;
 }catch{return fail('invalid_save')}
 const root=save.data,install=value=>{for(const k of Object.keys(root))delete root[k];Object.assign(root,value);save.data=root};
 if(JSON.stringify(staged.data)!==JSON.stringify(before)){
  try{install(staged.data);if(typeof save.write!=='function'||save.write()===false)throw Error('save failed')}
  catch{install(before);return fail('save_failed')}
 }
 const scheduler=createNpcScheduler({save,registry,getDefinitions,handlers,validateRoute,society,requests,participation,
  configureItems(items){configureItems(items);content.configureItems?.(items,{positionFor,routeFor,metersPerTick:RESIDENT_WALK_SPEED,canHandoff:conversationPair})},onCommit});
 let lastTarget=null,pending=0,lastResult={ok:true,processed:0,pending:0},held=null;
 const conversation=createConversationBridge({registry,scheduler,readState:()=>save.data,managed:id=>managed.has(id),knownEvents:id=>society.knownEvents(save.data,id),canPair:conversationPair,prepareGroup:prepareConversation,settled:()=>lastResult.ok&&!pending,playerHeld:id=>held?.id===id});
 function reachableGroup(group){
  try{return !!group&&participation.valid(save.data,group)&&participationReach(group)===true}catch{return false}
 }
 function participationContext(id){const group=conversation.joinedFor(id);return reachableGroup(group)?group:null}
 function update(activeSpeaker=null){
  conversation.retry();
  const anchor=conversation.joinedAnchor();
  if(anchor!==null&&(activeSpeaker!==anchor||!participationContext(anchor)))conversation.leaveJoined();
  if(held&&held.id!==activeSpeaker){
   const r=scheduler.resume(held.id,held.job);
   if(!r.ok&&r.reason!=='stale')return r;
   held=null;
  }
  if(!managed.size&&!society.enabled()&&!requests.enabled())return lastResult;
  const target=gameClockTick(clock);
  if(target===null)return fail('invalid_clock');
  if(lastTarget===target&&!pending)return lastResult;
  const r=scheduler.advanceTo(target,budget);lastResult=r;
  if(r.ok){lastTarget=target;pending=r.pending}
  return r;
 }
 function canTalk(id){
  if(!managed.has(id))return true;
  const a=save.data.npcStates?.[id]?.currentAction;
  const starterTravel=a?.kind==='starter_travel';
  const starterHome=a?.kind==='starter_rest'&&save.data.livingWorld.scheduler.some(j=>j.id===a.id&&j.plan.placeId==='home');
  return lastResult.ok&&!pending&&!starterTravel&&!starterHome&&!!a&&a.interruptPolicy==='pauseable'&&(!a.paused||held?.id===id&&held.job===a.id||conversation.groupHeld(id)===a.id);
 }
 function beginTalk(id){
  if(!canTalk(id))return false;
  if(!held&&reachableGroup(conversation.participationFor(id))&&conversation.join(id))return true;
  if(!managed.has(id)){conversation.leaveNpc(id);return true}
  const a=save.data.npcStates?.[id]?.currentAction;
  if(!a||held)return false;
  const claimed=conversation.claim(id);
  if(claimed===a.id){held={id,job:a.id};return true}
  const r=scheduler.pause(id,a.id);if(!r.ok)return false;
  held={id,job:a.id};return true;
 }
 for(const job of scheduler.snapshot()??[])if(job.status==='paused'){
  const r=scheduler.resume(job.npcId,job.id);if(!r.ok)return r;
 }
 function topicContext(id,context={}){
  const n=known.get(id),profile=registry.get('profiles',id),state=save.data.npcStates?.[id];
  if(!n||!profile)return null;
  return {...context,npcId:id,regionId,role:n.dialogueRole??n.role??profile.roleId,tags:[...new Set([...(profile.tags??[]),...(n.dialogueRole?[n.dialogueRole]:[])])],met:!!save.data.met?.[id],affinity:state?.relationships?.player?.affinity??0,knownEvents:lastResult.ok&&!pending?society.knownEvents(save.data,id):[],now:gameClockTick(clock)??0};
 }
 return {ok:true,managed:id=>managed.has(id),update,canTalk,beginTalk,topicContext,
  regionSignal:id=>save.data.livingWorld.regionSignals[regionId]?.[id],
  resolveTopics:(id,context={},options={})=>{const x=topicContext(id,context);if(!x)return {topics:[],services:[]};
   const result=topics.resolve(x,options),group=participationContext(id),graph=graphGroupTopic(registry,group,npcId=>society.knownEvents(save.data,npcId),x);
   if(graph&&(!options.onlyTemplateId||options.onlyTemplateId===graph.template.id)&&(options.ignoreCooldown||!graph.template.cooldown||!Object.hasOwn(x.lastTopicTicks??{},graph.template.id)||x.now-x.lastTopicTicks[graph.template.id]>=graph.template.cooldown))result.topics.push(graph);
   return result;},
  position:id=>managed.has(id)?scheduler.logicalPosition(id):null,
  presentationBounds:id=>managed.has(id)?scheduler.presentationBounds(id):null,
  presentationRevision:scheduler.presentationRevision,
  presentationPosition(id){
   if(!managed.has(id))return null;
   const raw=(clock.day-1)*1440+clock.hour*60,tick=save.data.livingWorld.worldTick;
   return scheduler.presentationPosition(id,lastResult.ok&&!pending&&Math.floor(raw)===tick?raw-tick:0);
  },
  // Read-only projection of the existing job authority. No visual or duplicate save state.
  activity(id){
   if(!managed.has(id))return null;
   const n=save.data.npcStates?.[id],a=n?.currentAction;
   const candidate=a&&scheduler.presentationJob(id),j=candidate?.id===a?.id?candidate:null;
   if(!j)return {jobId:null,phase:'decision',kind:'idle',placeId:null,travel:false};
   const tick=save.data.livingWorld.worldTick,raw=(clock.day-1)*1440+clock.hour*60;
   const fraction=lastResult.ok&&!pending&&Math.floor(raw)===tick?raw-tick:0;
   const remaining=j.status==='paused'?j.remainingTicks:Math.max(0,j.dueTick-tick-fraction);
   const duration=j.plan.route?.duration??registry.get('actions',j.actionId)?.duration??0;
   const cargo=j.plan.route&&j.status==='running'&&j.plan.cargo&&save.data.itemEconomy?.holdings.some(h=>h.ownerId==='npc:'+id&&h.location?.holderId===h.ownerId&&['inventory','storage'].includes(h.location.kind)&&save.data.itemEconomy.records.some(r=>r.id===h.itemRecordId&&r.definitionId===j.plan.cargo&&r.quantity>0))?j.plan.cargo:null;
   return {jobId:j.id,actionId:j.actionId,phase:j.status,kind:j.plan.activity??a.kind,placeId:j.plan.placeId??null,travel:!!j.plan.route,startTick:j.startTick,dueTick:j.dueTick,elapsed:Math.max(0,duration-remaining),remaining,...(cargo?{cargo}: {})};
  },
  conversationsEnabled:conversation.enabled,groupFor:conversation.groupFor,leaveGroup:conversation.leaveNpc,clearGroups:conversation.clear,
  updateConversations:args=>conversation.update({...args,regionId,npcs:(args.npcs??[]).map(n=>({...n,role:known.get(n.id)?.dialogueRole??known.get(n.id)?.role??registry.get('profiles',n.id)?.roleId}))}),
  requestChoices:id=>lastResult.ok&&!pending?scheduler.requestChoices(id):[],
  executeRequest:(id,choice)=>lastResult.ok&&!pending&&canTalk(id)?scheduler.executeRequest(id,choice):fail('stale'),
  participationChoices:id=>{const group=participationContext(id);return group?scheduler.participationChoices(group):[]},
  executeParticipation:(id,choice)=>{const group=participationContext(id);return group?scheduler.executeParticipation(group,choice):fail('stale')},
  participationTurn:id=>participationContext(id)?.currentTurn??null,
  participationLine:id=>participationContext(id)?.currentTurn?.text??null,
  knownEvents:(id,options)=>society.knownEvents(save.data,id,options),
  shareKnowledge:command=>lastResult.ok&&!pending?scheduler.shareKnowledge(command):fail('stale'),
  snapshot:()=>({state:copy(save.data.livingWorld),managed:[...managed],lastResult:copy(lastResult),conversations:conversation.snapshot()})};
}

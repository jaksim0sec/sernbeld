import {createItemRuntime,hasProduced} from './shared-items.js';
import {applyNpcRelation} from './npc-participation.js';
import {createNpcBehavior,projectNeeds} from './npc-behavior.js';
import {validLogicalRoute,positionOnRoute,compileLogicalRoute,samePosition,gameClockTick} from './npc-movement.js';
const copy=v=>JSON.parse(JSON.stringify(v));
const tick=v=>Number.isSafeInteger(v)&&v>=0;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const order=(a,b)=>(a.status==='paused'?1:0)-(b.status==='paused'?1:0)||(a.dueTick??0)-(b.dueTick??0)||cmp(a.id,b.id);
const fail=reason=>({ok:false,reason});
const sum=(a,b)=>{const n=a+b;if(!tick(n))throw Error('tick overflow');return n};
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const kinds=['consume','produce','purchase','transfer','gather','offerUpdate'];
// All economic mutations run against an isolated copy through the existing shared-item runtime.
// A slice persists exactly once; a failed outer write discards jobs, needs, locks and receipts together.
export function createNpcScheduler({save,registry,getDefinitions,handlers={},configureItems=()=>{},onCommit=()=>{},validateRoute=()=>false,society=null,requests=null,quests=null,participation=null,retryTicks=5}){
 if(!tick(retryTicks)||retryTicks<1)throw Error('invalid retryTicks');
 const map=new Map(Object.entries(handlers));
 const behavior=createNpcBehavior(registry,map);
 let busy=false;
 function valid(data){
  const w=data?.livingWorld;
  if(!object(w)||w.version!==1||!tick(w.worldTick)||!tick(w.nextSerial)||w.nextSerial<1||!tick(w.seed)||!Array.isArray(w.scheduler))return false;
  if(society?.enabled()&&!society.valid(data))return false;
  if(requests?.enabled()&&!requests.valid(data))return false;
  if(quests&&!quests.valid(data))return false;
  const actors=new Set(),jobIds=new Set();
  for(const j of w.scheduler){
   if(!object(j)||typeof j.id!=='string'||!registry.get('profiles',j.npcId)||!Object.hasOwn(data.npcStates??{},j.npcId)||(j.status!=='paused'&&(!tick(j.dueTick)||j.dueTick<w.worldTick))||actors.has(j.npcId)||jobIds.has(j.id)||!['decision','running','paused'].includes(j.status))return false;
   if(j.status==='running'||j.status==='paused'){
    const a=data.npcStates[j.npcId].currentAction;
    if(!a||a.id!==j.id||a.actionId!==j.actionId||!tick(j.startTick)||!object(j.plan))return false;
    if(j.status==='running'&&(j.startTick>j.dueTick||a.paused===true))return false;
    if(j.status==='paused'&&(!tick(j.remainingTicks)||j.remainingTicks<1||!tick(j.pausedAt)||j.pausedAt>w.worldTick||a.paused!==true||j.dueTick!==null))return false;
   }
   actors.add(j.npcId);jobIds.add(j.id);
  }
  return true;
 }
 function transact(work){
  if(busy)return fail('busy');
  if(!valid(save.data))return fail('invalid_scheduler');
  busy=true;
  const root=save.data,notifications=[];
  const install=value=>{for(const k of Object.keys(root))delete root[k];Object.assign(root,value);save.data=root};
  try{
   // Receipts are append-only and never edited in place, so the draft shares their (immutable) objects through a
   // copied array instead of re-serialising ~100 KB of history every slice. Everything else is deep-copied as before.
   const ledger=root.itemEconomy,shared=Array.isArray(ledger?.transactions)?ledger.transactions:null;
   let before;
   if(shared){ledger.transactions=[];try{before=JSON.stringify(root)}finally{ledger.transactions=shared}}else before=JSON.stringify(root);
   const draft=JSON.parse(before);
   if(shared)draft.itemEconomy.transactions=shared.slice();
   const restore=()=>{const v=JSON.parse(before);if(shared)v.itemEconomy.transactions=shared;return v};
   const items=createItemRuntime({data:draft,write:()=>true},getDefinitions,{emit:(type,detail)=>notifications.push({type,detail})});
   configureItems(items);items.initialize();
   const result=work(draft,items,notifications);
   if(!result.ok)return result;
   if(!valid(draft))return fail('invalid_scheduler');
   const unchanged=(()=>{
    if(!shared)return JSON.stringify(draft)===before;
    const d=draft.itemEconomy.transactions;
    if(!Array.isArray(d)||d.length!==shared.length||d.some((t,i)=>t!==shared[i]))return false;
    draft.itemEconomy.transactions=[];try{return JSON.stringify(draft)===before}finally{draft.itemEconomy.transactions=d}
   })();
   if(unchanged)return result;
   try{install(draft);if(typeof save.write!=='function'||save.write()===false)throw Error('save failed')}
   catch{install(restore());return fail('save_failed')}
   try{onCommit(copy(notifications))}catch(error){console.error('[NPC scheduler notification]',error)}
   return result;
  }catch{return fail('invalid_scheduler')}finally{busy=false}
 }
 function allocate(w){if(!tick(w.nextSerial)||w.nextSerial>=Number.MAX_SAFE_INTEGER)throw Error('serial overflow');return 'npcjob:'+w.nextSerial++}
 function updateNeeds(n,at){n.needs=projectNeeds(n,registry,at);n.needUpdatedAt=at}
 function decision(w,npcId,dueTick){w.scheduler.push({id:allocate(w),npcId,dueTick,status:'decision'})}
 function seedActors(d){
  const w=d.livingWorld,active=new Set(w.scheduler.map(j=>j.npcId));
  for(const p of registry.list('profiles').sort((a,b)=>cmp(a.id,b.id))){
   if(!registry.get('roles',p.roleId)?.actionIds.length||active.has(p.id))continue;
   const n=d.npcStates?.[p.id];if(!n||n.currentAction)throw Error('NPC state not initialized');
   decision(w,p.id,w.worldTick);
  }
 }
 const readItems=(items,d)=>({planSupply:q=>items.planSupply(q),holdingsFor:a=>items.holdingsFor(a),balance:a=>items.balance(a),merchantOffers:a=>items.merchantOffers(a),
  pickedAt:id=>d.picked?.[id]??null,
  produced:(id,recipeId)=>hasProduced(d.itemEconomy,'npc:'+id,recipeId),
  knownEvents:id=>society?.knownEvents(d,id)??[],
  // Read-only: the place another resident's current job targets or occupies, including while it is walking there.
  // Lets policies avoid sending several residents to one single-occupant anchor.
  destination(id){return d.livingWorld.scheduler.find(j=>j.npcId===id&&j.status!=='decision')?.plan?.placeId??null},
  resident(id){
   const n=d.npcStates?.[id],j=d.livingWorld.scheduler.find(j=>j.npcId===id);
   if(!n||j?.plan?.route)return null;
   return {region:n.region,logicalPosition:copy(n.logicalPosition??null),jobId:j?.id??null,phase:j?.status??null,activity:j?.plan?.activity??null,placeId:j?.plan?.placeId??null,dueTick:j?.dueTick??null};
  }
 });
 function cleanPlan(raw){
  if(!object(raw))return null;
  let p;try{p=JSON.parse(JSON.stringify(raw,(_k,v)=>{if(typeof v==='function'||typeof v==='undefined'||typeof v==='bigint'||typeof v==='number'&&!Number.isFinite(v))throw Error('invalid plan');return v}))}catch{return null}
  if(p.command&&(!kinds.includes(p.command.kind)||!object(p.command.payload)))return null;
  if(p.needEffects!==undefined&&(!object(p.needEffects)||Object.values(p.needEffects).some(v=>typeof v!=='number'||!Number.isFinite(v))))return null;
  if(p.command&&p.needEffects&&Object.keys(p.needEffects).length)return null; // economic effects belong to the shared operation
  if(p.route!==undefined&&(!validLogicalRoute(p.route)||p.command||p.reserve||p.needEffects&&Object.keys(p.needEffects).length))return null;
  if(p.peerWork!==undefined&&(!object(p.peerWork)||Object.keys(p.peerWork).length!==2||typeof p.peerWork.npcId!=='string'||typeof p.peerWork.jobId!=='string'||p.route||p.command||p.reserve))return null;
  if(p.knowledgeShare!==undefined){
   const k=p.knowledgeShare;
   if(!object(k)||Object.keys(k).length!==5||typeof k.eventId!=='string'||typeof k.fromId!=='string'||typeof k.sourceJobId!=='string'||!tick(k.revision)||!Array.isArray(k.keys)||!k.keys.length||k.keys.some(x=>typeof x!=='string')||p.route||p.command||p.reserve||p.peerWork||p.needEffects&&Object.keys(p.needEffects).length)return null;
  }
  if(p.reserve!==undefined&&typeof p.reserve!=='boolean')return null;
  if(p.reserve&&(!p.command||!Array.isArray(p.command.payload.allocations)||!['consume','produce','purchase','transfer'].includes(p.command.kind)))return null;
  return p;
 }
 function routeAllowed(n,route,npcId,at){
  if(!validLogicalRoute(route)||!samePosition(n.logicalPosition,route.points[0])||route.regionId!==n.region)return false;
  try{return validateRoute(copy(route),{npcId,at})===true}catch{return false}
 }
 function storeTravelPosition(n,j,at){
  if(j.plan.route&&j.status==='running'){
   const p=positionOnRoute(j.plan.route,at-j.startTick);if(!p)throw Error('invalid route');
   n.logicalPosition=p;
  }
 }
 function backoff(n,actionId,at){if(actionId)(n.actionBackoff??={})[actionId]=sum(at,retryTicks)}
 function start(d,items,j,n){
  const w=d.livingWorld,at=j.dueTick;
  const candidates=behavior.evaluate({npcId:j.npcId,npc:n,at,items:readItems(items,d),context:{worldTick:at,regionSignals:w.regionSignals[n.region]??{}}});
  for(const c of candidates){
   if(!c.eligible)continue;
   const action=registry.get('actions',c.actionId),plan=cleanPlan(c.plan);
   if(!plan){backoff(n,c.actionId,at);continue}
   if(plan.route&&!routeAllowed(n,plan.route,j.npcId,at)){backoff(n,c.actionId,at);continue}
   const due=sum(at,plan.route?.duration??action.duration),id=allocate(w);
   if(plan.command){
    const cmd={operationId:id,actorId:'npc:'+j.npcId,kind:plan.command.kind,payload:{...plan.command.payload,tick:at}};
    if(!items.canExecute(cmd).ok){backoff(n,c.actionId,at);continue}
    if(plan.reserve){
     const reservation=items.reserve({operationId:id,actorId:cmd.actorId,allocations:cmd.payload.allocations,expiresAt:due,policyId:cmd.payload.policyId,tick:at});
     if(!reservation.ok){backoff(n,c.actionId,at);continue}
    }
   }
   const job={id,npcId:j.npcId,status:'running',actionId:c.actionId,startTick:at,dueTick:due,plan};
   w.scheduler.push(job);n.currentAction={id,actionId:c.actionId,kind:action.handlerId,startTick:at,dueTick:due,interruptPolicy:action.interruptPolicy};
   return;
  }
  decision(w,j.npcId,sum(at,retryTicks));
 }
 function complete(d,items,j,n){
  const w=d.livingWorld,at=j.dueTick,action=registry.get('actions',j.actionId),handler=map.get(action?.handlerId);
  let result=handler?{ok:true}:fail('unsupported');
  if(result.ok&&typeof handler.canComplete==='function'){
   try{if(handler.canComplete({npcId:j.npcId,npc:copy(n),plan:copy(j.plan),at,items:readItems(items,d),context:{worldTick:at,regionSignals:copy(w.regionSignals[n.region]??{})}})!==true)result=fail('unavailable')}catch{result=fail('handler_error')}
  }
  if(result.ok&&j.plan.route){
   if(!routeAllowed(n,j.plan.route,j.npcId,at))result=fail('unreachable');
   else storeTravelPosition(n,j,at);
  }
  if(result.ok&&j.plan.command){
   const {kind,payload}=j.plan.command;
   result=items.commitOperation({operationId:j.id,actorId:'npc:'+j.npcId,kind,payload:{...payload,tick:at,...(j.plan.reserve?{reservationId:j.id}:{})}});
   // A registered handler may attach mutual cooperation to a successful
   // real transaction. It shares the scheduler draft/write rollback boundary.
   if(result.ok&&handler.peerRelationPolicyId&&['transfer','purchase'].includes(kind)){
    if(result.operationId!==j.id||result.kind!==kind)throw Error('invalid peer operation');
    const peers=kind==='transfer'?[payload.recipientId]:[...new Set(payload.allocations.map(a=>a.merchantId))];
    for(const peer of peers){
     if(typeof peer!=='string'||!peer.startsWith('npc:'))throw Error('invalid peer actor');
     const id=peer.slice(4),policy=handler.peerRelationPolicyId;
     if(!applyNpcRelation(d,registry,j.npcId,policy,id).ok||!applyNpcRelation(d,registry,id,policy,j.npcId).ok)throw Error('invalid peer relation');
    }
   }
  }
  // Registered information work uses the same authoritative event and receipt
  // boundary as explicit player-mediated sharing. No renderer or dialogue trigger.
  if(result.ok&&j.plan.knowledgeShare){
   const k=j.plan.knowledgeShare,source=w.scheduler.find(x=>x.npcId===k.fromId&&x.id===k.sourceJobId);
   if(!society?.enabled()||!handler.knowledgeRelationPolicyId||typeof handler.canComplete!=='function'||source?.status!=='running'||source.plan.route||k.fromId===j.npcId||j.plan.command||j.plan.route||j.plan.peerWork||Object.keys(j.plan.needEffects??{}).length)result=fail('source_unavailable');
   else {
    const known=society.knownEvents(d,j.npcId).find(e=>e.id===k.eventId&&e.revision===k.revision);
    if(known&&k.keys.every(key=>Object.hasOwn(known.facts,key)))result=fail('already_known');
    else {
     // The queue has popped this job, but it still owns the current action
     // through completion. Expose that exact job only to the existing guard.
     w.scheduler.push(j);
     try{result=society.shareDraft(d,{operationId:j.id,eventId:k.eventId,revision:k.revision,fromId:k.fromId,toId:j.npcId,keys:k.keys});}
     finally{w.scheduler.pop();}
     if(result.ok&&!applyNpcRelation(d,registry,j.npcId,handler.knowledgeRelationPolicyId,k.fromId).ok)throw Error('invalid information relation');
    }
   }
  }
  // Joint work is a completed, overlapping logical job, not a dialogue or
  // proximity reward. The peer keeps their existing job and position authority.
  let peer=null;
  if(result.ok&&j.plan.peerWork){
   const p=j.plan.peerWork,pj=w.scheduler.find(x=>x.npcId===p.npcId&&x.id===p.jobId);
   peer=d.npcStates?.[p.npcId];
   if(!handler.peerRelationPolicyId||typeof handler.canComplete!=='function'||!object(handler.peerNeedEffects)||p.npcId===j.npcId||!registry.get('profiles',p.npcId)||peer?.region!==n.region||peer.currentAction?.id!==p.jobId||pj?.status!=='running'||pj.plan.route||pj.plan.activity!=='work')result=fail('peer_unavailable');
   if(result.ok)for(const [key,delta] of Object.entries(handler.peerNeedEffects)){
    if(!registry.get('needs',key)||!Object.hasOwn(peer.needs,key)||!Number.isFinite(delta)){result=fail('invalid_peer_effect');break}
   }
  }
  if(result.ok&&!j.plan.command){
   for(const [key,delta] of Object.entries(j.plan.needEffects??{})){
    const rule=registry.get('needs',key);
    if(!rule||!Object.hasOwn(n.needs,key)){result=fail('invalid_need_effect');break}
   }
   if(result.ok)for(const [key,delta] of Object.entries(j.plan.needEffects??{})){
    const rule=registry.get('needs',key);n.needs[key]=clamp(n.needs[key]+delta,rule.min,rule.max);
   }
   if(result.ok&&peer){
    updateNeeds(peer,at);
    for(const [key,delta] of Object.entries(handler.peerNeedEffects)){
     const rule=registry.get('needs',key);peer.needs[key]=clamp(peer.needs[key]+delta,rule.min,rule.max);
    }
    if(!applyNpcRelation(d,registry,j.npcId,handler.peerRelationPolicyId,j.plan.peerWork.npcId).ok||!applyNpcRelation(d,registry,j.plan.peerWork.npcId,handler.peerRelationPolicyId,j.npcId).ok)throw Error('invalid peer relation');
   }
  }
  if(j.plan.reserve&&!result.ok&&!items.release(j.id).ok)throw Error('release failed');
  delete n.currentAction;
  n.lastActionResult={id:j.id,actionId:j.actionId,tick:at,ok:!!result.ok,...(!result.ok?{reason:result.reason??'failed'}:{})};
  if(!result.ok)backoff(n,j.actionId,at);
  decision(w,j.npcId,sum(at,1));
 }
 function advanceTo(target,budget=32){
  if(!tick(target)||!tick(budget)||budget<1||target<(save.data?.livingWorld?.worldTick??0))return fail('invalid_tick');
  return transact((d,items,notifications)=>{
   const w=d.livingWorld;seedActors(d);let processed=0;
   w.scheduler.sort(order);
   while(processed<budget){
    const j=w.scheduler[0];
    const jobDue=j&&j.status!=='paused'?j.dueTick:Infinity, socialDue=society?.nextDue(w)??Infinity, requestDue=requests?.nextDue(w)??Infinity;
    if(Math.min(jobDue,socialDue,requestDue)>target)break;
    if(socialDue<=jobDue&&socialDue<=requestDue){
     w.worldTick=socialDue;
     const r=society.periodicDraft(d,items,socialDue);if(!r.ok)return r;
     for(const detail of r.changes)notifications.push({type:'world.event.changed',detail});
     processed++;continue;
    }
    if(requestDue<jobDue){
     w.worldTick=requestDue;const r=requests.periodicDraft(d,items,requestDue);if(!r.ok)return r;
     processed++;continue;
    }
    w.scheduler.shift();w.worldTick=j.dueTick;
    const n=d.npcStates[j.npcId];updateNeeds(n,j.dueTick);
    if(j.status==='decision')start(d,items,j,n);else {
     complete(d,items,j,n);
     if(society?.enabled()){
      const r=society.evaluateDraft(d,items,w.worldTick);if(!r.ok)return r;
      for(const detail of r.changes)notifications.push({type:'world.event.changed',detail});
     }
    }
    // start/complete append exactly one next job. Reinsert it into the sorted queue.
    const next=w.scheduler.pop();let lo=0,hi=w.scheduler.length;
    while(lo<hi){const mid=(lo+hi)>>>1;if(order(w.scheduler[mid],next)<=0)lo=mid+1;else hi=mid}
    w.scheduler.splice(lo,0,next);
    processed++;
   }
   const socialDue=society?.nextDue(w)??Infinity, requestDue=requests?.nextDue(w)??Infinity;
   const pending=w.scheduler.filter(j=>j.status!=='paused'&&j.dueTick<=target).length+Number(socialDue<=target)+Number(requestDue<=target);
   if(!pending)w.worldTick=target;
   quests?.sweep(d,w.worldTick);
   const first=w.scheduler[0],nextDue=Math.min(first&&first.status!=='paused'?first.dueTick:Infinity,socialDue,requestDue);
   const settledThrough=pending?Math.max(0,Math.min(w.worldTick,nextDue-1)):target;
   return {ok:true,processed,pending,settledThrough,worldTick:w.worldTick};
  });
 }
 function cancel(npcId,actionInstanceId){
  return transact((d,items)=>{
   const w=d.livingWorld,n=d.npcStates?.[npcId],j=w.scheduler.find(j=>j.npcId===npcId&&j.id===actionInstanceId&&['running','paused'].includes(j.status));
   if(!n||!j)return fail('stale');
   if(n.currentAction?.interruptPolicy==='atomic')return fail('not_interruptible');
   if(j.plan.reserve&&j.status!=='paused'&&!items.release(j.id).ok)return fail('release_failed');
   w.scheduler=w.scheduler.filter(x=>x.id!==j.id);
   updateNeeds(n,w.worldTick);if(j.status==='running'&&j.plan.route&&routeAllowed(n,j.plan.route,npcId,w.worldTick))storeTravelPosition(n,j,w.worldTick);delete n.currentAction;
   n.lastActionResult={id:j.id,actionId:j.actionId,tick:w.worldTick,ok:false,reason:'cancelled'};
   backoff(n,j.actionId,w.worldTick);decision(w,npcId,sum(w.worldTick,1));
   return {ok:true};
  });
 }
 // Pause releases reservations instead of holding scarce stock indefinitely.
 // Resume replans the exact action and reacquires resources; failure schedules a fresh decision.
 function pause(npcId,actionInstanceId){
  return transact((d,items)=>{
   const w=d.livingWorld,n=d.npcStates?.[npcId],j=w.scheduler.find(x=>x.npcId===npcId&&x.id===actionInstanceId&&x.status==='running');
   if(!n||!j)return fail('stale');
   if(n.currentAction?.interruptPolicy!=='pauseable')return fail('not_interruptible');
   if(j.dueTick<=w.worldTick)return fail('due');
   if(j.plan.reserve&&!items.release(j.id).ok)return fail('release_failed');
   updateNeeds(n,w.worldTick);
   if(j.plan.route){if(!routeAllowed(n,j.plan.route,npcId,w.worldTick))return fail('unreachable');storeTravelPosition(n,j,w.worldTick)}
   j.remainingTicks=j.dueTick-w.worldTick;j.pausedAt=w.worldTick;j.dueTick=null;j.status='paused';
   n.currentAction={...n.currentAction,dueTick:null,paused:true};
   return {ok:true,remainingTicks:j.remainingTicks};
  });
 }
 function resume(npcId,actionInstanceId){
  return transact((d,items)=>{
   const w=d.livingWorld,n=d.npcStates?.[npcId],j=w.scheduler.find(x=>x.npcId===npcId&&x.id===actionInstanceId&&x.status==='paused');
   if(!n||!j)return fail('stale');
   const at=w.worldTick;updateNeeds(n,at);
   const candidate=behavior.evaluate({npcId,npc:n,at,items:readItems(items,d),context:{worldTick:at,resuming:true,regionSignals:w.regionSignals[n.region]??{}}}).find(c=>c.actionId===j.actionId&&c.eligible);
   const plan=candidate&&cleanPlan(candidate.plan),due=sum(at,plan?.route?.duration??j.remainingTicks);
   let reason=plan?null:'unavailable';
   if(plan?.route&&!routeAllowed(n,plan.route,npcId,at))reason='unreachable';
   if(plan?.command){
    const cmd={operationId:j.id,actorId:'npc:'+npcId,kind:plan.command.kind,payload:{...plan.command.payload,tick:at}};
    const validation=items.canExecute(cmd);
    if(!validation.ok)reason=validation.reason;
    else if(plan.reserve){
     const r=items.reserve({operationId:j.id,actorId:cmd.actorId,allocations:cmd.payload.allocations,expiresAt:due,policyId:cmd.payload.policyId,tick:at});
     if(!r.ok)reason=r.reason;
    }
   }
   if(reason){
    w.scheduler=w.scheduler.filter(x=>x.id!==j.id);delete n.currentAction;
    n.lastActionResult={id:j.id,actionId:j.actionId,tick:at,ok:false,reason};
    backoff(n,j.actionId,at);decision(w,npcId,sum(at,1));
    return {ok:true,resumed:false,reason};
   }
   j.plan=plan;j.dueTick=due;j.status='running';if(plan.route)j.startTick=at;delete j.remainingTicks;delete j.pausedAt;
   n.currentAction={...n.currentAction,startTick:j.startTick,dueTick:due,paused:false};
   return {ok:true,resumed:true,dueTick:due};
  });
 }
 function logicalPosition(npcId){
  if(!valid(save.data))return null;
  const n=save.data.npcStates?.[npcId],w=save.data.livingWorld;
  if(!n)return null;
  const j=w.scheduler.find(x=>x.npcId===npcId&&x.status==='running'&&x.plan.route);
  if(j&&routeAllowed(n,j.plan.route,npcId,w.worldTick))return positionOnRoute(j.plan.route,w.worldTick-j.startTick);
  return n.logicalPosition?copy(n.logicalPosition):null;
 }
 // Fractional position is visual only. Authority still advances in whole ticks.
 const presentationChecks=new Map(),compiledRoutes=new WeakMap();
 let indexedJobs=null,jobIndex=new Map();
 function presentationRevision(){return save.data.livingWorld?.scheduler??null}
 function presentationJob(npcId){
  const jobs=presentationRevision();
  if(jobs!==indexedJobs){indexedJobs=jobs;jobIndex=new Map((jobs??[]).map(j=>[j.npcId,j]));}
  return jobIndex.get(npcId);
 }
 function compiled(route){
  if(!compiledRoutes.has(route))compiledRoutes.set(route,compileLogicalRoute(route));
  return compiledRoutes.get(route);
 }
 function presentationBounds(npcId){
  const n=save.data.npcStates?.[npcId],j=presentationJob(npcId),p=n?.logicalPosition;
  if(!p||![p.x,p.z].every(Number.isFinite))return null;
  const b=j?.status==='running'&&j.plan?.route?compiled(j.plan.route)?.bounds:null;
  return {minX:Math.min(p.x,b?.minX??p.x),maxX:Math.max(p.x,b?.maxX??p.x),minZ:Math.min(p.z,b?.minZ??p.z),maxZ:Math.max(p.z,b?.maxZ??p.z)};
 }
 function presentationPosition(npcId,fraction=0){
  const w=save.data.livingWorld,n=save.data.npcStates?.[npcId];
  if(!n||!w)return null;
  const j=presentationJob(npcId);
  if(j?.status==='running'&&j.plan.route){
   let c=presentationChecks.get(npcId);
   if(!c||c.route!==j.plan.route||c.tick!==w.worldTick){
    c={route:j.plan.route,tick:w.worldTick,ok:routeAllowed(n,j.plan.route,npcId,w.worldTick)};
    presentationChecks.set(npcId,c);
   }
   if(c.ok)return compiled(j.plan.route)?.sample(Math.max(0,w.worldTick-j.startTick+Math.max(0,Math.min(1,fraction))))??null;
  }else presentationChecks.delete(npcId);
  return n.logicalPosition?copy(n.logicalPosition):null;
 }
 function advanceClock(clock,budget=32){const target=gameClockTick(clock);return target===null?fail('invalid_tick'):advanceTo(target,budget)}
 function shareKnowledge(command){
  if(!society?.enabled())return fail('unsupported');
  return transact((d,items,notifications)=>{
   const r=society.shareDraft(d,command);return r;
  });
 }
 function requestChoices(npcId){if(!requests?.enabled()||!valid(save.data))return [];const draft=copy(save.data),items=createItemRuntime({data:draft},getDefinitions);return requests.choices(draft,items,npcId)}
 function executeRequest(npcId,choice){return requests?.enabled()?transact((d,items)=>requests.execute(d,items,npcId,choice)):fail('unsupported')}
 const questCommand=run=>quests?transact((d,items)=>{const r=run(d,items);quests.sweep(d,d.livingWorld.worldTick);return r}):fail('unsupported');
 function offerCredit(q){return questCommand(d=>quests.offer(d,q))}
 function acceptCredit(q){return questCommand((d,items)=>quests.accept(d,items,q))}
 function repayCredit(q){return questCommand((d,items)=>quests.repay(d,items,q))}
 function questStatus(giverId){return quests&&valid(save.data)?quests.status(save.data,giverId):[]}
 function participationChoices(group){if(!participation||!valid(save.data))return [];const draft=copy(save.data),items=createItemRuntime({data:draft},getDefinitions);return participation.choices(draft,items,group)}
 function executeParticipation(group,choice){return participation?transact((d,items)=>participation.execute(d,items,group,choice)):fail('unsupported')}
 return {advanceTo,advanceClock,logicalPosition,presentationPosition,presentationJob,presentationBounds,presentationRevision,cancel,pause,resume,shareKnowledge,requestChoices,executeRequest,offerCredit,acceptCredit,repayCredit,questStatus,participationChoices,executeParticipation,snapshot:()=>valid(save.data)?copy(save.data.livingWorld.scheduler):null};
}

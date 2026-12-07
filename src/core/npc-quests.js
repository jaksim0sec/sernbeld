// Quest foundation. `livingWorld.quests` is a small kind-tagged store that shares the scheduler transaction and the
// shared item ledger; it is NOT the guild notice board (Save.data.requests/board) and NOT livingWorld.requests, which
// are need-gated NPC deliveries. The first kind is `credit` (외상): a lender advances silver to the player, who repays
// it, in instalments if needed, before the due tick. Content and dialogue wiring are intentionally not part of this
// module; it is lender-agnostic and only returns plain records.
const fail=reason=>({ok:false,reason});
const safe=n=>Number.isSafeInteger(n)&&n>=0;
const STATES=['offered','active','repaid','defaulted','expired'];
export const CREDIT_POLICY='quest:credit';
export function createNpcQuests({registry}){
 const list=data=>data?.livingWorld?.quests??[];
 const lender=q=>'npc:'+q.giverId;
 function valid(data){
  const w=data?.livingWorld;
  if(!w)return true;
  if(w.quests===undefined)return true;
  if(!Array.isArray(w.quests))return false;
  const ids=new Set();
  for(const q of w.quests){
   const d=q?.data;
   if(!q||typeof q.id!=='string'||ids.has(q.id)||q.kind!=='credit'||typeof q.giverId!=='string'||!registry.get('profiles',q.giverId)||!STATES.includes(q.state)||!safe(q.createdAt)||!safe(q.dueAt)||q.dueAt<=q.createdAt||!safe(q.revision)||q.revision<1)return false;
   if(!d||!Number.isSafeInteger(d.principal)||d.principal<1||!safe(d.outstanding)||d.outstanding>d.principal||!Number.isSafeInteger(d.termTicks)||d.termTicks<1)return false;
   if(q.state==='repaid'&&d.outstanding!==0||q.state==='active'&&d.outstanding===0||(q.state==='offered'||q.state==='expired')&&d.outstanding!==d.principal)return false;
   ids.add(q.id);
  }
  return true;
 }
 // A giver that holds a defaulted credit refuses to lend again; no items are ever seized.
 const refuses=(data,giverId)=>list(data).some(q=>q.giverId===giverId&&q.state==='defaulted');
 // Expiry/default share one pass; also called after every operation so correctness never depends on a timer firing.
 function sweep(data,at){
  let changed=false;
  for(const q of list(data)){
   if(q.state==='offered'&&at>=q.dueAt){q.state='expired';q.revision++;changed=true}
   else if(q.state==='active'&&at>=q.dueAt&&q.data.outstanding>0){q.state='defaulted';q.revision++;changed=true}
  }
  return changed;
 }
 function offer(data,{giverId,principal,offerTtlTicks,termTicks}){
  const w=data.livingWorld,at=w.worldTick;
  if(!valid(data))return fail('invalid_quests');
  if(!registry.get('profiles',giverId)||!Number.isSafeInteger(principal)||principal<1||!Number.isSafeInteger(offerTtlTicks)||offerTtlTicks<1||!Number.isSafeInteger(termTicks)||termTicks<1)return fail('invalid');
  sweep(data,at);
  if(refuses(data,giverId))return fail('refused');
  if(list(data).some(q=>q.giverId===giverId&&(q.state==='offered'||q.state==='active')))return fail('open_credit');
  if(!safe(w.nextSerial+1)||!safe(at+offerTtlTicks))return fail('serial_overflow');
  const quest={id:'quest:'+w.nextSerial++,kind:'credit',giverId,state:'offered',createdAt:at,dueAt:at+offerTtlTicks,revision:1,data:{principal,outstanding:principal,termTicks}};
  (w.quests??=[]).push(quest);
  return {ok:true,quest:JSON.parse(JSON.stringify(quest))};
 }
 const find=(data,id)=>list(data).find(q=>q.id===id);
 // The policy is self-contained: it re-reads the quest from the live save and checks state, revision and amount
 // itself, so a replayed request is rejected by the quest's compare-and-set even after its receipt was pruned.
 const policy=(items)=>(r,root)=>{
  const cur=find(root,r.questId);
  if(!cur||cur.revision!==r.revision||!Number.isSafeInteger(r.amount))return false;
  return r.fromId===items.player
   ?cur.state==='active'&&r.amount<=cur.data.outstanding&&r.toId===lender(cur)
   :cur.state==='offered'&&r.amount===cur.data.principal&&r.fromId===lender(cur)&&r.toId===items.player&&!refuses(root,cur.giverId);
 };
 const own=new WeakSet();
 function registerPolicy(items){const r=items.registerSilverPolicy(CREDIT_POLICY,policy(items));if(r.ok)own.add(items);return r}
 function settle(data,items,q,fromId,toId,amount,requestId){
  // Fail closed unless this module's own policy is the one registered under the id on this runtime.
  if(!own.has(items)&&!registerPolicy(items).ok)return fail('policy_conflict');
  return items.settleSilver({requestId,policyId:CREDIT_POLICY,fromId,toId,amount,questId:q.id,revision:q.revision,tick:data.livingWorld.worldTick});
 }
 function accept(data,items,{questId,revision,requestId}){
  if(!valid(data))return fail('invalid_quests');
  const at=data.livingWorld.worldTick;sweep(data,at);
  const q=find(data,questId);
  if(!q||q.revision!==revision||q.state!=='offered')return fail('stale');
  if(refuses(data,q.giverId))return fail('refused');
  if(items.balance(lender(q))<q.data.principal)return fail('lender_unavailable');
  const r=settle(data,items,q,lender(q),items.player,q.data.principal,requestId);
  if(!r.ok)return r;
  q.state='active';q.dueAt=at+q.data.termTicks;q.revision++;
  return {ok:true,quest:JSON.parse(JSON.stringify(q))};
 }
 function repay(data,items,{questId,revision,amount,requestId}){
  if(!valid(data)||!Number.isSafeInteger(amount)||amount<1)return fail(valid(data)?'invalid':'invalid_quests');
  const at=data.livingWorld.worldTick;sweep(data,at);
  const q=find(data,questId);
  if(!q||q.revision!==revision||q.state!=='active')return fail('stale');
  const pay=Math.min(amount,q.data.outstanding,items.balance(items.player));
  if(pay<1)return fail('funds');
  const r=settle(data,items,q,items.player,lender(q),pay,requestId);
  if(!r.ok)return r;
  q.data.outstanding-=pay;q.revision++;
  if(q.data.outstanding===0)q.state='repaid';
  return {ok:true,paid:pay,quest:JSON.parse(JSON.stringify(q))};
 }
 const status=(data,giverId)=>list(data).filter(q=>!giverId||q.giverId===giverId).map(q=>JSON.parse(JSON.stringify(q)));
 return {valid,sweep,offer,accept,repay,status,refuses,registerPolicy};
}

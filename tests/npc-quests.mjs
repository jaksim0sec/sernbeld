import {createLivingWorldRegistry} from '../src/core/living-world-registry.js';
import {createLivingWorldState} from '../src/core/living-world-state.js';
import {createItemRuntime,extendItemDefinitions} from '../src/core/shared-items.js';
import {createNpcScheduler} from '../src/core/npc-scheduler.js';
import {createNpcQuests} from '../src/core/npc-quests.js';
let checks=0;const a=(v,m)=>{if(!v)throw Error(m);checks++};
const defs=extendItemDefinitions({food:{kind:'material',rarity:'common',name:'food',value:2}});
const registry=createLivingWorldRegistry({regions:['kael']});
a(registry.registerDefinitions({profiles:[{id:'a',regionId:'kael',roleId:null,tags:[]},{id:'b',regionId:'kael',roleId:null,tags:[]}]}).ok,'register');
const quests=createNpcQuests({registry});
const wal=(save,id)=>save.data.itemEconomy.wallets.find(w=>w.ownerId===id);
const total=save=>save.data.itemEconomy.wallets.reduce((n,w)=>n+w.balance,0);
function make(data,{lender=50}={}){
 const save={data,write(){return true}};
 if(!data.livingWorld){
  a(createLivingWorldState(save,registry,()=>defs).initialize().ok,'init');
  const items=createItemRuntime(save,()=>defs);items.createFor('npc:a','food',1,70);items.createFor('npc:b','food',1,70);
  wal(save,'npc:a').balance=lender;
 }
 return {save,s:createNpcScheduler({save,registry,getDefinitions:()=>defs,quests}),items:createItemRuntime(save,()=>defs)};
}
const offer={giverId:'a',principal:10,offerTtlTicks:100,termTicks:200};
const at=(x,t)=>x.s.advanceTo(t).ok;

// Legacy: no quest field at all loads and schedules.
{const legacy=make({v:1,money:5});delete legacy.save.data.livingWorld.quests;a(at(legacy,1)&&legacy.s.questStatus().length===0&&legacy.save.data.livingWorld.quests===undefined,'legacy save without quests loads as empty')}

// Accept and repay conserve silver exactly; instalments and overpay clamp.
{
 const x=make({v:1,money:5}),all=total(x.save);
 a(x.s.offerCredit(offer).ok,'offer');a(x.s.offerCredit(offer).reason==='open_credit','one open credit per giver');
 const q=x.s.questStatus('a')[0];
 a(x.s.acceptCredit({questId:q.id,revision:q.revision,requestId:'q:1'}).ok&&x.items.balance()===15&&wal(x.save,'npc:a').balance===40&&total(x.save)===all,'accept moves principal lender->player, conserved');
 const act=x.s.questStatus('a')[0];a(act.state==='active'&&act.dueAt===0+200&&act.revision===2,'active with due tick');
 let r=x.s.repayCredit({questId:q.id,revision:2,amount:4,requestId:'q:2'});
 a(r.ok&&r.paid===4&&x.s.questStatus('a')[0].data.outstanding===6&&total(x.save)===all,'partial repay');
 r=x.s.repayCredit({questId:q.id,revision:3,amount:999,requestId:'q:3'});
 a(r.ok&&r.paid===6&&x.s.questStatus('a')[0].state==='repaid'&&x.items.balance()===5&&wal(x.save,'npc:a').balance===50&&total(x.save)===all,'overpay clamps to outstanding and closes the quest');
 a(x.s.repayCredit({questId:q.id,revision:4,amount:1,requestId:'q:4'}).reason==='stale','repaid quest takes no more silver');
}
// A poor player repays only what the wallet holds and never goes negative.
{
 const x=make({v:1,money:0}),q0=x.s.offerCredit(offer).quest;a(x.s.acceptCredit({questId:q0.id,revision:1,requestId:'p:1'}).ok,'accept');
 x.items.spend(7);a(x.items.balance()===3,'spent');
 const r=x.s.repayCredit({questId:q0.id,revision:2,amount:10,requestId:'p:2'});
 a(r.ok&&r.paid===3&&x.items.balance()===0&&x.s.questStatus('a')[0].data.outstanding===7,'repay limited by wallet');
 a(x.s.repayCredit({questId:q0.id,revision:3,amount:5,requestId:'p:3'}).reason==='funds'&&x.items.balance()===0,'empty wallet repays nothing');
}
// Replay safety: same requestId, stale revision, and replay after the receipt was pruned.
{
 const x=make({v:1,money:5}),q=x.s.offerCredit(offer).quest;
 a(x.s.acceptCredit({questId:q.id,revision:1,requestId:'r:1'}).ok,'accept');
 const bal=x.items.balance(),dbl=x.s.acceptCredit({questId:q.id,revision:1,requestId:'r:1b'});
 a(dbl.reason==='stale'&&x.items.balance()===bal,'double accept with a new request id is stale');
 a(x.s.repayCredit({questId:q.id,revision:2,amount:3,requestId:'r:2'}).ok,'repay once');
 const after=x.items.balance(),econ=JSON.stringify(x.save.data.itemEconomy.wallets);
 // Force receipt pruning, then replay both operations verbatim.
 const e=x.save.data.itemEconomy;for(let i=0;i<260;i++)e.transactions.push({request:{requestId:'fill:'+i,kind:'test'},result:{ok:true}});
 a(x.items.createFor('npc:b','food',1,70).ok!==false&&!x.save.data.itemEconomy.transactions.some(t=>t.request.requestId==='r:1'),'receipts pruned past the limit');
 const before=JSON.stringify(x.save.data.itemEconomy.wallets);
 a(x.s.acceptCredit({questId:q.id,revision:1,requestId:'r:1'}).reason==='stale','pruned accept replay is rejected by the quest revision');
 a(x.s.repayCredit({questId:q.id,revision:2,amount:3,requestId:'r:2'}).reason==='stale'&&x.items.balance()===after&&JSON.stringify(x.save.data.itemEconomy.wallets)===before,'pruned repay replay never charges twice');
 // Same id while the receipt still exists replays the stored result.
 const y=make({v:1,money:5}),q2=y.s.offerCredit(offer).quest,first=y.s.acceptCredit({questId:q2.id,revision:1,requestId:'s:1'}),again=y.s.acceptCredit({questId:q2.id,revision:1,requestId:'s:1'});
 a(first.ok&&y.items.balance()===15&&(again.ok||again.reason==='stale'),'replay with a live receipt cannot pay twice');a(y.items.balance()===15,'balance unchanged by replay');
}
// The ledger policy, not only the module, rejects forged settlements.
{
 const x=make({v:1,money:5}),q=x.s.offerCredit(offer).quest;
 a(x.s.acceptCredit({questId:q.id,revision:1,requestId:'f:0'}).ok,'accept');
 a(quests.registerPolicy(x.items).ok,'module policy registers on a ledger runtime');
 const forged=x.items.settleSilver({requestId:'f:1',policyId:'quest:credit',fromId:'npc:a',toId:x.items.player,amount:40,questId:q.id,revision:2});
 a(!forged.ok&&x.items.balance()===15,'forged settlement is rejected by the registered policy');
 a(x.items.settleSilver({requestId:'f:2',policyId:'none',fromId:'npc:a',toId:x.items.player,amount:1}).reason==='unsupported','unknown policy');
 a(x.items.settleSilver({requestId:'f:3',policyId:'quest:credit',fromId:x.items.player,toId:'npc:a',amount:999}).reason==='funds','wallet sufficiency enforced by the ledger');
}
// A foreign policy already registered under the credit id makes accept fail closed instead of skipping the checks.
{
 const x=make({v:1,money:5}),q=x.s.offerCredit(offer).quest,items=createItemRuntime({data:x.save.data,write:()=>true},()=>defs);
 items.registerSilverPolicy('quest:credit',()=>true);
 a(quests.accept(x.save.data,items,{questId:q.id,revision:1,requestId:'c:1'}).reason==='policy_conflict'&&x.items.balance()===5,'foreign policy under the credit id fails closed');
}
// Lender with no silver: clean refusal, nothing changes.
{
 const x=make({v:1,money:5},{lender:4}),q=x.s.offerCredit(offer).quest,snap=JSON.stringify(x.save.data);
 a(x.s.acceptCredit({questId:q.id,revision:1,requestId:'l:1'}).reason==='lender_unavailable'&&JSON.stringify(x.save.data)===snap,'lender without silver cannot lend and nothing changes');
}
// Expiry, default and refusal after default; an expired offer cannot be accepted.
{
 const x=make({v:1,money:5}),q=x.s.offerCredit(offer).quest;
 a(at(x,150)&&x.s.questStatus('a')[0].state==='expired','unaccepted offer expires');
 a(x.s.acceptCredit({questId:q.id,revision:2,requestId:'e:1'}).reason==='stale'&&x.items.balance()===5,'expired offer cannot be accepted');
 const y=make({v:1,money:5}),q2=y.s.offerCredit(offer).quest;a(y.s.acceptCredit({questId:q2.id,revision:1,requestId:'d:1'}).ok,'accept');
 a(at(y,199)&&y.s.questStatus('a')[0].state==='active','still active before due');
 a(at(y,205)&&y.s.questStatus('a')[0].state==='defaulted','unpaid credit defaults after due');
 a(y.s.repayCredit({questId:q2.id,revision:3,amount:2,requestId:'d:2'}).reason==='stale','defaulted credit is closed');
 a(y.s.offerCredit(offer).reason==='refused'&&y.s.offerCredit({...offer,giverId:'b'}).ok,'defaulting refuses further credit from that lender only');
 a(y.items.count('food','npc:a')===1&&y.items.count('food')===0,'default seizes no items');
}
// Atomic with the ledger: a failed write rolls the quest and the silver back together.
{
 const x=make({v:1,money:5}),q=x.s.offerCredit(offer).quest,snap=JSON.stringify(x.save.data);
 x.save.write=()=>{x.save.data.extra=1;return false};
 a(x.s.acceptCredit({questId:q.id,revision:1,requestId:'w:1'}).reason==='save_failed'&&JSON.stringify(x.save.data)===snap,'failed write rolls back quest and ledger atomically');
 x.save.write=()=>true;a(x.s.acceptCredit({questId:q.id,revision:1,requestId:'w:1'}).ok,'retry after rollback succeeds exactly once');
 a(x.items.balance()===15,'one advance only');
}
// Reload mid-loan.
{
 const x=make({v:1,money:5}),q=x.s.offerCredit(offer).quest;x.s.acceptCredit({questId:q.id,revision:1,requestId:'m:1'});
 const y=make(JSON.parse(JSON.stringify(x.save.data)));
 a(y.s.questStatus('a')[0].state==='active'&&y.s.repayCredit({questId:q.id,revision:2,amount:10,requestId:'m:2'}).ok&&y.s.questStatus('a')[0].state==='repaid','reload mid-loan then repay');
 const bad=JSON.parse(JSON.stringify(x.save.data));bad.livingWorld.quests[0].data.outstanding=99;
 a(!make(bad).s.advanceTo(5).ok,'corrupt quest record rejects the slice');
}
console.log('PASS NPC quest foundation (credit): '+checks+' checks');

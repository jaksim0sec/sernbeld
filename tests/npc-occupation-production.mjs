// NPC-004/T4 occupation economy: every authored craft worker runs the real scheduler/ledger chain
// merchant stock -> pickup -> produce -> own shop listing -> player purchase. Geometry is a controlled
// fixture (positions only); ownership, silver, recipes and offers all go through the shared item runtime.
import {createLivingWorldRuntime} from '../src/core/living-world-runtime.js';
import {createItemRuntime,extendItemDefinitions,hasProduced} from '../src/core/shared-items.js';
import {buildLogicalRoute} from '../src/core/npc-movement.js';
import {createStarterRegion,createStarterLivingContent,STARTER_CRAFT_JOBS,STARTER_PRODUCTION_PLACES,STARTER_GOODS_NAMES,STARTER_INPUT_NAMES} from '../src/core/world-layout.js';
import {readFile} from 'node:fs/promises';

let checks=0;
const a=(ok,msg)=>{if(!ok)throw Error(msg);checks++};
const merchant='starter-vendor-01',actor=id=>'npc:'+id;
// Base materials that the real game defines in gameplay ITEMS; all are common, so vendors stock offers for them.
const baseMaterials=()=>Object.fromEntries(['wool','river_pebble','field_herb','wind_blossom','sunpetal'].map(id=>[id,{name:id,value:1,kind:'material',rarity:'common'}]));
const defs0=extendItemDefinitions(baseMaterials());

// Table integrity: unique outputs, defined items, real workplaces and non-colliding slots.
a(STARTER_CRAFT_JOBS.length>=18,'18+ producing workers');
a(new Set(STARTER_CRAFT_JOBS.map(c=>c.output)).size===STARTER_CRAFT_JOBS.length,'one recipe output per worker');
for(const c of STARTER_CRAFT_JOBS){
 a(defs0[c.input]&&defs0[c.output],'defined input/output '+c.id);
 a(defs0[c.output].value<c.price&&defs0[c.input].rarity==='common','priced above base value, common input '+c.output);
 // Workers rebuy input from the vendor at 2x value; selling below that deadlocks the chain after the first cycle.
 a(c.price>defs0[c.input].value*2,'sale price covers input repurchase '+c.id);
 a(STARTER_PRODUCTION_PLACES[c.id]===c.place,'shop place exported '+c.id);
}
const region0=createStarterRegion({roads:[],landmarks:[],waypoints:[],teleports:[]});
const ids=new Set(region0.residents.map(n=>n.id));
for(const c of STARTER_CRAFT_JOBS){
 a(ids.has(c.id)&&region0.places[c.place],'worker and workplace exist '+c.id);
 for(const base of ['craft_market','craft_north'])a(region0.places[c.slot?base+'_'+c.slot:base],'pickup slot registered '+base+c.slot);
}

function run({supply,until=2160,reload=false}){
 const region=createStarterRegion({roads:[],landmarks:[],waypoints:[],teleports:[]}),point=(x,z=0)=>({x,y:0,z});
 const spots={market:point(12)};
 STARTER_CRAFT_JOBS.forEach((c,i)=>{spots[c.place]=point(100+i*7,50);});
 for(const c of STARTER_CRAFT_JOBS){
  spots['craft_market'+(c.slot?'_'+c.slot:'')]=point(12+1.5+c.slot*.5,1);
 }
 const pos=(id,place)=>{const n=region.residents.find(n=>n.id===id),q=region.places[place==='home'?n.homePlace:place];return spots[place]??(q&&{x:q[0]*.01+300,y:0,z:q[1]*.01})};
 const jobById=new Map(STARTER_CRAFT_JOBS.map(c=>[c.id,c]));
 const residents=region.residents.map(n=>({...n,position:pos(n.id,jobById.has(n.id)?jobById.get(n.id).place:n.id===merchant?'market':'home')}));
 const save={data:{v:1,money:50,picked:{}},write:()=>true},clock={day:1,hour:9},defs=extendItemDefinitions(baseMaterials()),items=createItemRuntime(save,()=>defs);
 const opts={save,getDefinitions:()=>defs,regionId:region.id,clock,residents,places:Object.keys(region.places),content:createStarterLivingContent(region.id,{managedResidents:true,logistics:true}),
  positionFor:({npcId,placeId})=>pos(npcId,placeId),
  routeFor:({npcId,from,placeId,metersPerTick})=>{const to=pos(npcId,placeId);return to?buildLogicalRoute({regionId:region.id,from,to,metersPerTick,findPath:()=>[to],validateSegment:()=>true}):{ok:false}},
  validateRoute:()=>true,conversationPair:()=>true,configureItems(){}};
 let rt=createLivingWorldRuntime(opts);
 a(rt.ok&&residents.every(n=>rt.managed(n.id)),'35 managed residents');
 const drain=t=>{clock.hour=((t%1440)+.01)/60;clock.day=1+Math.floor(t/1440);let r;for(let n=0;n<200;n++){r=rt.update();if(!r.ok||!r.pending)break}if(!r.ok||r.pending)throw Error('drain '+t+JSON.stringify(r))};
 drain(540);
 // The player is the outside supplier: sell real lots to the merchant, who now owns them.
 const inputs=[...new Set(STARTER_CRAFT_JOBS.map(c=>c.input))];
 if(supply)for(const input of inputs){
  items.createFor(items.player,input,STARTER_CRAFT_JOBS.filter(c=>c.input===input).length,70);
  for(let k=0;k<STARTER_CRAFT_JOBS.filter(c=>c.input===input).length;k++)a(items.sellDefinition(actor(merchant),input).ok,'player sells '+input);
 }
 const merchantAfterSupply=items.balance(actor(merchant));
 const produced=(id,recipe)=>save.data.itemEconomy.transactions.some(t=>t.request?.kind==='produce'&&t.request.actorId===actor(id)&&t.request.payload?.recipeId===recipe&&t.result?.ok);
 const actors=[items.player,...region.residents.map(n=>actor(n.id))];
 const money=()=>actors.reduce((n,id)=>n+items.balance(id),0),initial=money();
 const listedAt=new Map(),producedAt=new Map();
 let restarted=false,maxStacked=0;
 for(let t=541;t<=until;t++){
  drain(t);
  const spots=new Map();
  for(const c of STARTER_CRAFT_JOBS){if(save.data.livingWorld.scheduler.find(j=>j.npcId===c.id)?.plan?.route)continue;const p=save.data.npcStates[c.id].logicalPosition,k=p.x.toFixed(2)+','+p.z.toFixed(2);spots.set(k,(spots.get(k)??0)+1);maxStacked=Math.max(maxStacked,spots.get(k));}
  for(const c of STARTER_CRAFT_JOBS){
   if(!producedAt.has(c.id)&&produced(c.id,'starter:craft:'+c.output))producedAt.set(c.id,t);
   if(!listedAt.has(c.id)&&items.merchantOffers(actor(c.id)).some(o=>o.definitionId===c.output&&o.stockRecordIds.length))listedAt.set(c.id,t);
  }
  if(reload&&!restarted&&producedAt.size>=3){save.data=JSON.parse(JSON.stringify(save.data));rt=createLivingWorldRuntime(opts);a(rt.ok,'reload');restarted=true}
  if(supply&&listedAt.size===STARTER_CRAFT_JOBS.length)break;
 }
 return {region,items,save,money,initial,listedAt,producedAt,restarted,produced,maxStacked,merchantAfterSupply,reboot:()=>createLivingWorldRuntime(opts)};
}

// Counterfactual: with no materials in the town ledger nobody can invent output.
const empty=run({supply:false,until:700});
a(empty.listedAt.size===0&&empty.producedAt.size===0,'no input -> no production or listing');
a(empty.money()===empty.initial,'no silver created without work');

// Working capital replaces the old merchant-funded grant: one-time, price-exact, idempotent, legacy-safe.
{
 const fresh=run({supply:false,until:540}),f=fresh.items,snapshot=JSON.stringify(fresh.save.data);
 for(const c of STARTER_CRAFT_JOBS){
  const posted=f.merchantOffers(actor(merchant)).find(o=>o.definitionId===c.input)?.customerBuyPrice;
  a(Number.isSafeInteger(posted)&&f.balance(actor(c.id))===posted,'seed equals the merchant posted price for '+c.id+' ('+posted+')');
 }
 a(f.balance(actor(merchant))===100,'merchant keeps its own silver; nothing is granted from it');
 a(fresh.reboot().ok&&JSON.stringify(fresh.save.data)===snapshot,'a second boot never seeds again');
 const wallets=id=>fresh.save.data.itemEconomy.wallets.find(w=>w.ownerId===actor(id)),ids=[STARTER_CRAFT_JOBS[0],STARTER_CRAFT_JOBS[1]];
 const price=c=>f.merchantOffers(actor(merchant)).find(o=>o.definitionId===c.input).customerBuyPrice;
 wallets(ids[0].id).balance=0;wallets(ids[1].id).balance=0;
 a(f.createFor(actor(ids[1].id),ids[1].input,1,70).ok!==false,'legacy worker already holding its input');
 a(fresh.reboot().ok,'legacy reboot');
 a(f.balance(actor(ids[0].id))===price(ids[0]),'legacy worker that never started is seeded');
 a(f.balance(actor(ids[1].id))===0,'legacy worker holding an input gets no seed');
 const before=wallets(ids[0].id).balance;wallets(ids[0].id).balance=1;fresh.reboot();
 a(f.balance(actor(ids[0].id))===price(ids[0])&&before===price(ids[0]),'partial wallet is topped up to the posted price, not more');
}

// Positive: all workers go through the real chain.
const full=run({supply:true});
const missing=STARTER_CRAFT_JOBS.filter(c=>!full.listedAt.has(c.id)).map(c=>c.id);
a(missing.length===0,'every craft worker produced and listed real stock; missing '+missing.join(','));
const latest=Math.max(...full.listedAt.values());
a(full.maxStacked===1,'no two stationary workers share one pickup slot (max '+full.maxStacked+')');
a(latest<=2160,"every worker completes a first cycle by noon of day 2 (one visitor per pickup slot) "+latest);
const {items,produced}=full;
let bought=0;
for(const c of STARTER_CRAFT_JOBS){
 const before=items.count(c.output);
 const r=items.buyDefinition(actor(c.id),c.output);
 if(r.ok){bought++;a(items.count(c.output)===before+1,'player owns bought '+c.output)}
 else a(items.balance()<c.price,'only silver can stop purchase '+c.output);
}
a(bought>=3,'player can buy goods from workshop owners (silver permitting) '+bought);
a(full.money()===full.initial,'silver conserved across all residents and the player');
{
 const paid=STARTER_CRAFT_JOBS.reduce((n,c)=>n+items.merchantOffers(actor(merchant)).find(o=>o.definitionId===c.input).customerBuyPrice,0);
 a(items.balance(actor(merchant))>=full.merchantAfterSupply+paid,'merchant recovers every first input at its posted price (no subsidy loss) '+items.balance(actor(merchant))+' >= '+(full.merchantAfterSupply+paid));
}
for(const c of STARTER_CRAFT_JOBS){
 a(items.count(c.input,actor(c.id))===0,'input consumed by '+c.id);
 a(produced(c.id,'starter:craft:'+c.output),'recorded production '+c.id);
}
// Deterministic across a reload in the middle of production.
const reloaded=run({supply:true,reload:true});
a(reloaded.restarted&&reloaded.listedAt.size===STARTER_CRAFT_JOBS.length,'reload keeps chains running');

// Dialogue names must equal the authoritative item definitions, and every producing resident explains the real chain.
for(const c of STARTER_CRAFT_JOBS){a(STARTER_GOODS_NAMES[c.output]===defs0[c.output].name,'goods name matches definition '+c.output);a(STARTER_INPUT_NAMES[c.input],'input name '+c.input);}
const content=createStarterLivingContent(region0.id,{managedResidents:true,logistics:true});
const graphs=new Map(content.definitions.conversationTemplates.filter(t=>t.source==='named').map(t=>[t.eligibility.npcIds[0],t]));
a(graphs.size===35,'35 named graphs');
for(const id of [...STARTER_CRAFT_JOBS.map(c=>c.id),'starter-farmer-01']){
 const g=graphs.get(id),node=n=>g.nodes.find(x=>x.id===n);
 a(node('choice').choices.some(c=>c.id==='ask_goods'&&c.nextNode==='goods')&&node('goods')&&node('supply'),'goods/supply branches '+id);
 a(node('goods').pages[0].length>10&&node('supply').pages[0].length>10,'branch text '+id);
}
a(!graphs.get('starter-guard-01').nodes.some(n=>n.id==='goods'),'non-producing resident has no invented goods branch');

// The player-visible shop: Society lists each worker's own offers only at that worker's real workplace.
{
 const src=await readFile(new URL('../src/gameplay/gameplay.part.js',import.meta.url),'utf8');
 const save={data:{v:1,money:50},write:()=>true},defs=extendItemDefinitions(baseMaterials()),items=createItemRuntime(save,()=>defs);
 items.initialize();items.seedMerchant(actor(merchant),'vendor');items.registerOfferPolicy('starter:occupation_offer',()=>true);
 const c=STARTER_CRAFT_JOBS.find(x=>x.id==='starter-worker-stall-03'),worker=actor(c.id);
 items.registerActor(worker);items.createFor(worker,c.output,1,70);
 const lot=items.holdingsFor(worker)[0].record.id;
 a(items.commitOperation({operationId:'fixture:stall-offer',kind:'offerUpdate',actorId:worker,payload:{policyId:'starter:occupation_offer',definitionId:c.output,customerBuyPrice:c.price,customerSellPrice:null,stockRecordIds:[lot],minimumQuality:0,expected:null,tick:540}}).ok,'real offer committed through the ledger');
 const activities=new Map(),open=(id,place,phase='running')=>activities.set(id,{placeId:place,phase,kind:'work',travel:false});
 const folk={living:{managed:id=>activities.has(id),activity:id=>activities.get(id),requestChoices:()=>[],participationChoices:()=>[]},list:[]};
 const Society=new Function('Inventory','ITEMS','Guild','INN_PRICE','Save','runNpcAction','STARTER_PRODUCTION_PLACES',src.slice(src.indexOf('var Society = class'),src.indexOf('var COL ='))+'\nreturn Society;')(items,defs,{state:{registered:false},readyList:()=>[]},3,save,()=>({}),STARTER_PRODUCTION_PLACES);
 const soc=new Society({ui:{say(){}},clock:{day:1,hour:9},folk,region:{places:{}}});
 const def={id:c.id,role:'folk'};
 open(c.id,c.place);
 a(items.merchantOffers(worker).some(o=>o.definitionId===c.output&&o.stockRecordIds.length),'stall has listed stock');
 a(soc.choices(def).some(x=>x.id==='shop.buy'&&x.itemId===c.output),'open stall sells its own product');
 open(c.id,'home');a(!soc.choices(def).some(x=>x.id==='shop.buy'),'closed away from workplace');
 a(!soc.choices({id:'starter-guard-01',role:'folk'}).some(x=>x.id==='shop.buy'),'non-producing resident offers no shop');
}

// Item ledger retention: receipts are bounded, produce history survives pruning, and player trades never collide.
{
 const save={data:{v:1,money:0},write:()=>true},defs=extendItemDefinitions(baseMaterials()),items=createItemRuntime(save,()=>defs);
 items.initialize();items.seedMerchant('npc:ledger-merchant','vendor');
 const e=save.data.itemEconomy;
 for(let i=0;i<260;i++)e.transactions.push({request:{requestId:'fixture:'+i,kind:'produce',actorId:'npc:fixture-maker',payload:{recipeId:'fixture:recipe'}},result:{ok:true}});
 a(!hasProduced(e,'npc:fixture-maker','fixture:other')&&hasProduced(e,'npc:fixture-maker','fixture:recipe'),'history visible before pruning');
 items.add('wool',1);
 a(save.data.itemEconomy.transactions.length<=120,'receipts pruned to the keep window '+save.data.itemEconomy.transactions.length);
 a(hasProduced(save.data.itemEconomy,'npc:fixture-maker','fixture:recipe')&&save.data.itemEconomy.receiptSummary.pruned>=140,'produce history folded into the summary');
 a(!hasProduced(save.data.itemEconomy,'npc:fixture-maker','fixture:other')&&!hasProduced(save.data.itemEconomy,'npc:nobody','fixture:recipe'),'summary does not invent history');
 for(let i=0;i<260;i++){
  items.createFor(items.player,'wool',1,70);
  a(items.sellDefinition('npc:ledger-merchant','wool').ok,'trade ids stay unique across pruning (sell '+i+')');
  save.data.itemEconomy.wallets.find(w=>w.ownerId==='player:local').balance+=10;
  a(items.buyDefinition('npc:ledger-merchant','wool').ok,'trade ids stay unique across pruning (buy '+i+')');
 }
 a(save.data.itemEconomy.transactions.length<=200,'receipts stay bounded under sustained trading');
 const recent=save.data.itemEconomy.transactions.at(-1);
 a(JSON.stringify(createItemRuntime(save,()=>defs).snapshot().transactions.at(-1))===JSON.stringify(recent),'recent receipts are retained for idempotent replay');
}
console.log('PASS NPC-004/T4 occupation economy: '+checks+' checks, '+STARTER_CRAFT_JOBS.length+' workers listed by tick '+latest+', player purchases '+bought);

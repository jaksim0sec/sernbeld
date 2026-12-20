import assert from 'node:assert/strict';

export function compileEconomy(config,targets,schedules,resources){
 const {items,primary,playerSilver,vendorSilver,batch}=config;
 const ids=new Map(items.map(({id},i)=>[id,i+1]));
 assert.equal(ids.size,items.length,'Duplicate item');
 assert(items.length>0&&items.length<=255,'Invalid catalog size');
 for(const {id,value} of items){
  assert(typeof id==='string'&&id.length&&!/\s/.test(id),'Invalid item ID');
  assert(Number.isInteger(value)&&value>0&&value<=1000,`Invalid value for ${id}`);
 }
 const item=id=>{assert(ids.has(id),`Unknown item ${id}`);return ids.get(id);};
 const actor=id=>{const target=targets.find(t=>t.identity===id&&t.kind===4);assert(target,`Unknown resident ${id}`);return target.id;};
 const roles=Object.fromEntries(Object.entries(config.roles).map(([key,id])=>[key,actor(id)]));
 const recipeRows=items.flatMap(({recipe,place},i)=> {
  if(!recipe)return [];
  assert(place&&!/\s/.test(recipe+place));
  return [[i+1,recipe,place]];
 });
 const outputs=new Set(recipeRows.map(([output])=>output));
 for(const id of [primary.output,...config.plans.filter(p=>p.kind===0||p.kind===3).map(p=>p.output)])
  assert(outputs.has(item(id)),`Missing recipe for ${id}`);
 const nodes=resources.map(({identity,type,position},i)=>{
  const index=item(type),yieldData=items[index-1].harvest;
  assert(yieldData,`Missing harvest rule for ${type}`);
  return {id:20001+i,identity,item:index,position,...yieldData};
 });
 const plans=config.plans.flatMap(rule=>{
  const output=item(rule.output);
  const stops=rule.kind===1?nodes.filter(n=>n.item===output):[null];
  assert(stops.length,'Missing harvest node');
  return stops.map(stop=>{
   const route=schedules.economyRoutes[stop?.identity??rule.route];
   assert(route?.length,`Missing route ${rule.route}`);
   return {actor:actor(rule.actor),peer:rule.peer?actor(rule.peer):0,node:stop?.id??0,kind:rule.kind,
    input:rule.input?item(rule.input):0,output,price:rule.price??0,capital:rule.capital??0,
    productPrice:rule.productPrice??0,workTicks:rule.workTicks,route};
  });
 });
 const policy=config.scheduler;
 const names=["safe", "blocked", "market", "pickup", "assistant", "partner", "travel", "purchase", "purchase_policy", "cooperate", "produce", "restock_policy", "offer_policy", "restock", "list_goods", "rest", "craft", "trade", "supply_need", "vendor_need", "memorial", "cook_action"];
 const bindings=names.map(k=>policy[k]);
 assert(bindings.every(v=>typeof v==='string'&&/^[a-zA-Z0-9_:-]{1,128}$/.test(v)),'Invalid scheduler binding');
 assert.equal(new Set(bindings).size,bindings.length,'Ambiguous scheduler binding');
 assert(policy.hours.length===5&&policy.hours.every(m=>Number.isInteger(m)&&m>=0&&m<=1440));
 const {needs,utility}=policy;
 const rates=[needs.duty,needs.fatigue,needs.supply,utility.base,utility.trade,utility.craft,utility.rest];
 assert(rates.every(r=>Number.isFinite(r)&&r>=0&&r<=100),'Invalid scheduler rate');
 const scheduler=[roles.cook,primary.input,...bindings,...policy.hours,...rates];
 return {...roles,scheduler,items,recipeRows,playerSilver,vendorSilver,batch,workerSilver:items[item(primary.input)-1].value*2,
  primaryInput:item(primary.input),primaryOutput:item(primary.output),primaryTicks:primary.workTicks,
  productPrice:primary.productPrice,nodes,route:schedules.craftRoute,plans};
}

export function serializeEconomy(e){
 return [
  ['SBECONOMY1',e.vendor,e.worker,e.smith,e.playerSilver,e.vendorSilver,e.workerSilver,e.batch,
   e.primaryInput,e.primaryOutput,e.primaryTicks,e.productPrice,e.items.length].join(' '),
  ...e.items.map(i=>[i.value,Number(!!i.vendor)].join(' ')),
  String(e.nodes.length),...e.nodes.map(n=>[n.id,n.item,...n.position,n.min,n.max,n.respawn].join(' ')),
  String(e.route.length),...e.route.map(p=>p.join(' ')),String(e.plans.length),
  ...e.plans.flatMap(p=>[[p.actor,p.peer,p.node,p.kind,p.input,p.output,p.price,p.capital,p.productPrice,p.workTicks,p.route.length].join(' '),...p.route.map(q=>q.join(' '))]),
  'SBRECIPE1 '+e.recipeRows.length,...e.recipeRows.map(r=>r.join(' ')),
  ['SBSCHEDULE1',...e.scheduler].join(' ')
 ];
}

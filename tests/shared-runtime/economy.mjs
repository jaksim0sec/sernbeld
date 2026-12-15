import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import factory from '../../native/shared-runtime/build/authority-wasm/authority_preview.mjs';
import {openAuthority} from '../../platform/web/host.mjs';
import {relocateEconomy} from './economy-fixture.mjs';
import {extendItemDefinitions} from '../../src/core/shared-items.js';
import {STARTER_CRAFT_JOBS} from '../../src/core/world-layout.js';
const dir=new URL('../../native/shared-runtime/build/authority-content/town/',import.meta.url);
const scene=readFileSync(new URL('scene.txt',dir),'utf8'),glb=readFileSync(new URL('world.glb',dir)),meta=JSON.parse(readFileSync(new URL('scene.json',dir),'utf8'));
const cfg=meta.economy,defs=extendItemDefinitions({}),recipe=STARTER_CRAFT_JOBS.find(x=>x.id==='starter-alchemy-01');
assert.equal(meta.version,12);assert.equal(cfg.productPrice,recipe.price);assert.deepEqual(cfg.items.slice(0,3).map(x=>x.id),[recipe.input,'wave_cap_mushroom',recipe.output]);
assert.equal(cfg.nodes.length,5);
for(const n of cfg.nodes){const item=defs[cfg.items[n.item-1].id];assert.equal(n.min,item.yieldMin);assert.equal(n.max,item.yieldMax);assert.equal(n.respawn,n.item===1?36000:54000);}
const open=s=>openAuthority(factory,s,glb,{seed:[42,0],secret:[91,0]});
const host=await open(scene);
const checkGatherView=h=>{
 const save=h.save(),full=h.economy(),small=h.gatherState();
 assert.deepEqual(small,{revision:full.revision,gather:full.gather,nodes:full.nodes});
 assert.equal(h.save(),save,'Read models must not mutate the committed ledger or scheduler');
 return small;
};
const lot=(owner,item)=>host.economy().lots.find(r=>r[1]===owner&&r[2]===item);
const count=item=>host.economy().lots.filter(r=>r[2]===item).reduce((n,r)=>n+r[4],0);
// Both source mugwort recipes consume one unit and preserve its quality.
// Check the material balance across every owner and both outputs, rather
// than requiring that concurrent workers leave all other inputs untouched.
const mugwortByQuality=()=>{const totals=Array(101).fill(0);for(const r of host.economy().lots)if([1,3,4].includes(r[2]))totals[r[3]]+=r[4];return totals;};
const tick=()=>host.state()[3];
const step=n=>{for(let i=0;i<n;i++)host.step(0,0);};
const trade=(op,npc,r,qty,price)=>host.economyCommand(host.economy().revision,op,npc,r[0],qty,price);
try{
 checkGatherView(host);
 assert.equal(host.economy().silver,cfg.playerSilver);
 assert.equal(host.economy().lots.length,0);assert.deepEqual(host.economy().knowledge,[]);
 let harvestCount=0;
 const original=host.save();assert(!host.economyCommand(0,1,99999));assert.equal(host.save(),original);
 for(const n of cfg.nodes.filter(x=>x.item===1)){
  await relocateEconomy(open,scene,meta,host,n.position,h=>h.economy().gather===n.id);
  const before=checkGatherView(host),oldCount=count(1);
  assert(host.economyCommand(before.revision,1,n.id));
  const gained=count(1)-oldCount;assert(gained>=n.min&&gained<=n.max);
  assert.deepEqual(host.economy().knowledge,[[1,++harvestCount,n.min,n.max,n.respawn]]);
  assert.equal(checkGatherView(host).nodes.find(x=>x[0]===n.id)[5],0);
  const harvested=host.save();
  assert(!host.economyCommand(before.revision,1,n.id),'stale command must not commit');
  assert(!host.economyCommand(host.economy().revision,1,n.id),'depleted node cannot gather');
  assert.equal(host.save(),harvested);assert(host.restore(harvested));assert.equal(host.save(),harvested);
  checkGatherView(host);
  assert.deepEqual(host.economy().knowledge,[[1,harvestCount,n.min,n.max,n.respawn]]);
 }
 const total=count(1);assert(total>=3);
 const vendor=host.targets().find(x=>x.id===cfg.vendor);
 await relocateEconomy(open,scene,meta,host,vendor.position.map(v=>Math.round(v*1000)),h=>!!h.interact(cfg.vendor));
 const invalid=host.save(),first=lot(1,1);
 assert.equal(host.economy().vendorReach,1);assert(host.economy().offers.some(o=>o[0]===cfg.vendor&&o[4]===1));
 assert(!trade(3,cfg.vendor,first,1,999));assert(!trade(3,cfg.vendor,first,first[4]+1,2));assert.equal(host.save(),invalid);
 for(const row of host.economy().lots.filter(r=>r[1]===1&&r[2]===1))assert(trade(3,cfg.vendor,row,row[4],cfg.items[0].value));
 assert.equal(host.economy().silver,cfg.playerSilver+total*cfg.items[0].value);assert.equal(count(1),total);
 const sold=host.save(),stock=lot(cfg.vendor,1),materialBefore=mugwortByQuality();assert(stock);
 assert(trade(2,cfg.vendor,stock,1,cfg.items[0].value*2));assert.equal(count(1),total);assert(host.restore(sold));
 // Actual source-derived NPC travels to the merchant, spends its own
 // capital, walks home and turns exactly one input into the authored item.
 let elapsed=0;while(!host.economy().job&&elapsed<18000){step(60);elapsed+=60;}
 assert(host.economy().job,'Alchemist did not start a source supply trip');
 const started=host.targets().find(r=>r.id===cfg.worker);
 step(120);const walking=host.targets().find(r=>r.id===cfg.worker);
 assert.equal(walking.mode,3);assert(Math.hypot(walking.position[0]-started.position[0],walking.position[2]-started.position[2])>1);
 const mid=host.save();step(120);const continuation=host.save();assert(host.restore(mid));step(120);assert.equal(host.save(),continuation);
 let ticks=0;while(host.economy().job&&ticks<43200){step(60);ticks+=60;}
 assert(!host.economy().job,'Supply trip did not finish');const product=lot(cfg.worker,3);assert(product,'No finished product');
 assert(materialBefore[product[3]]>0);assert.equal(product[4],1);
 assert.deepEqual(mugwortByQuality(),materialBefore,'Concurrent source recipes must conserve every input quality');
 assert.equal(count(1)+count(3)+count(4),total);
 const worker=host.targets().find(x=>x.id===cfg.worker);
 assert.equal(worker.mode,2);
 await relocateEconomy(open,scene,meta,host,worker.position.map(v=>Math.round(v*1000)),h=>!!h.interact(cfg.worker));
 assert.equal(host.economy().workerReach,1);assert(host.economy().offers.some(o=>o[0]===cfg.worker&&o[4]===1));
 const beforeBuy=host.economy().silver;assert(trade(2,cfg.worker,product,1,cfg.productPrice));
 assert.equal(host.economy().silver,beforeBuy-cfg.productPrice);assert(lot(1,3));assert(!lot(cfg.worker,3));
 const committed=host.save(),lines=committed.split('\n'),at=lines.findIndex(x=>x.startsWith('SBLEDGER2 '));lines[at+2]='1 999999';
 assert(!host.restore(lines.join('\n')),'Currency conservation must reject malformed save');assert.equal(host.save(),committed);
 assert(host.restore(committed));assert.equal(host.save(),committed);checkGatherView(host);
 console.log('PASS original harvest / finite vendor inventory / physical alchemist production / customer purchase / mid-trip deterministic restore',JSON.stringify({harvested:total,quality:product[3],tripTicks:ticks,clock:tick(),silver:host.economy().silver}));
 // A fresh unassisted world must yield a real farm crop and cooked meal
 // with the original one-time free delivery, then permit a paid sale.
 const auto=await open(scene);
 try{
  const before=auto.economy();assert.equal(before.lots.length,0);
  let farmQuality=null,meal=null,steps=0,walking=false,delivered=false;
  const deliveredQuality=new Set(),harvestQuality=new Set(),cargoQuality=new Set(),marketQuality=new Set();
  let restoredCargo=false,restocked=false,herbProduct=false;
  while(steps<172800&&(!meal||!restocked||!herbProduct)){
   for(let i=0;i<60;i++)auto.step(0,0);steps+=60;
   const e=auto.economy(),farm=e.lots.find(r=>r[1]===cfg.farmer&&r[2]===2),food=e.lots.find(r=>r[1]===cfg.cook&&r[2]===2);
   if(farm)farmQuality=farm[3];if(food){delivered=true;deliveredQuality.add(food[3]);}
   for(const r of e.lots.filter(r=>r[2]===1)){
    if(r[1]===cfg.herbalist)harvestQuality.add(r[3]);
    if(r[1]===cfg.carrier){assert(harvestQuality.has(r[3]));cargoQuality.add(r[3]);}
    if(r[1]===cfg.vendor){assert(cargoQuality.has(r[3]));marketQuality.add(r[3]);restocked=true;}
   }
   assert(e.lots.filter(r=>r[1]===cfg.carrier&&r[2]===1).reduce((n,r)=>n+r[4],0)<=2);
   if(!restoredCargo&&cargoQuality.size&&e.jobs.some(j=>j[0]===cfg.carrier)){
    const state=auto.save();assert(auto.restore(state));assert.equal(auto.save(),state);restoredCargo=true;
   }
   herbProduct||=e.lots.some(r=>[3,4].includes(r[2])&&marketQuality.has(r[3]));
   if(e.jobs.some(j=>j[0]===cfg.farmer)&&auto.targets().find(t=>t.id===cfg.farmer).mode===3)walking=true;
   meal=e.lots.find(r=>r[1]===cfg.cook&&r[2]===6);
  }
  assert(walking&&delivered&&meal,'Autonomous farmer/cook chain incomplete');assert(deliveredQuality.has(meal[3]));
  assert(harvestQuality.size&&cargoQuality.size&&restocked&&herbProduct&&restoredCargo,'Autonomous herbalist/carrier/market/production chain incomplete');
  assert.equal(auto.economy().silver,cfg.playerSilver,'No player-funded or minted silver');
  assert.deepEqual(auto.economy().knowledge,[],'Autonomous NPC work must not award player mastery');
  const save=auto.save();assert(auto.restore(save));assert.equal(auto.save(),save);
  console.log('PASS autonomous authored farm/cook and herbalist/carrier/market/craft chains',JSON.stringify({ticks:steps,mealQuality:meal[3],marketQualities:[...marketQuality]}));
 }finally{auto.close();}
}finally{host.close();}

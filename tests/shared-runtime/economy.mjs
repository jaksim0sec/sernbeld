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
assert.equal(meta.version,11);assert.equal(cfg.productPrice,recipe.price);assert.deepEqual(cfg.items.map(x=>x.id),[recipe.input,'wave_cap_mushroom',recipe.output]);
assert.equal(cfg.nodes.length,5);
for(const n of cfg.nodes){const item=defs[cfg.items[n.item-1].id];assert.equal(n.min,item.yieldMin);assert.equal(n.max,item.yieldMax);assert.equal(n.respawn,n.item===1?36000:54000);}
const open=s=>openAuthority(factory,s,glb,{seed:[42,0],secret:[91,0]});
const host=await open(scene);
const lot=(owner,item)=>host.economy().lots.find(r=>r[1]===owner&&r[2]===item);
const count=item=>host.economy().lots.filter(r=>r[2]===item).reduce((n,r)=>n+r[4],0);
const tick=()=>host.state()[3];
const step=n=>{for(let i=0;i<n;i++)host.step(0,0);};
const trade=(op,npc,r,qty,price)=>host.economyCommand(host.economy().revision,op,npc,r[0],qty,price);
try{
 assert.equal(host.economy().silver,cfg.playerSilver);
 assert.equal(host.economy().lots.length,0);
 const original=host.save();assert(!host.economyCommand(0,1,99999));assert.equal(host.save(),original);
 for(const n of cfg.nodes.filter(x=>x.item===1)){
  await relocateEconomy(open,scene,meta,host,n.position,h=>h.economy().gather===n.id);
  const before=host.economy(),oldCount=count(1);
  assert(host.economyCommand(before.revision,1,n.id));
  const gained=count(1)-oldCount;assert(gained>=n.min&&gained<=n.max);
  assert.equal(host.economy().nodes.find(x=>x[0]===n.id)[5],0);
  const harvested=host.save();
  assert(!host.economyCommand(before.revision,1,n.id),'stale command must not commit');
  assert(!host.economyCommand(host.economy().revision,1,n.id),'depleted node cannot gather');
  assert.equal(host.save(),harvested);assert(host.restore(harvested));assert.equal(host.save(),harvested);
 }
 const total=count(1);assert(total>=3);
 const vendor=host.targets().find(x=>x.id===cfg.vendor);
 await relocateEconomy(open,scene,meta,host,vendor.position.map(v=>Math.round(v*1000)),h=>!!h.interact(cfg.vendor));
 const invalid=host.save(),first=lot(1,1);
 assert(!trade(3,cfg.vendor,first,1,999));assert(!trade(3,cfg.vendor,first,first[4]+1,2));assert.equal(host.save(),invalid);
 for(const row of host.economy().lots.filter(r=>r[1]===1&&r[2]===1))assert(trade(3,cfg.vendor,row,row[4],cfg.items[0].value));
 assert.equal(host.economy().silver,cfg.playerSilver+total*cfg.items[0].value);assert.equal(count(1),total);
 const sold=host.save(),stock=lot(cfg.vendor,1);assert(stock);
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
 assert.equal(product[3],stock[3]);assert.equal(product[4],1);assert.equal(count(1),total-1);
 const worker=host.targets().find(x=>x.id===cfg.worker);
 assert.equal(worker.mode,2);
 await relocateEconomy(open,scene,meta,host,worker.position.map(v=>Math.round(v*1000)),h=>!!h.interact(cfg.worker));
 const beforeBuy=host.economy().silver;assert(trade(2,cfg.worker,product,1,cfg.productPrice));
 assert.equal(host.economy().silver,beforeBuy-cfg.productPrice);assert(lot(1,3));assert(!lot(cfg.worker,3));
 const committed=host.save(),lines=committed.split('\n'),at=lines.findIndex(x=>x.startsWith('SBLEDGER1 '));lines[at+2]='1 999999';
 assert(!host.restore(lines.join('\n')),'Currency conservation must reject malformed save');assert.equal(host.save(),committed);
 assert(host.restore(committed));assert.equal(host.save(),committed);
 console.log('PASS original harvest / finite vendor inventory / physical alchemist production / customer purchase / mid-trip deterministic restore',JSON.stringify({harvested:total,quality:product[3],tripTicks:ticks,clock:tick(),silver:host.economy().silver}));
}finally{host.close();}

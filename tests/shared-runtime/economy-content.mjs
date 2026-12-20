// Recompile the actual town with an extra workshop output, using only catalog changes.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {compileEconomy,serializeEconomy} from '../../content/worlds/economy.mjs';
const root='native/shared-runtime/build/authority-content/town/';
const catalog=JSON.parse(readFileSync('content/worlds/economy.json'));
const {targets,economy:e}=JSON.parse(readFileSync(root+'scene.json'));
const scene=readFileSync(root+'scene.txt','utf8');
const start=scene.indexOf('SBECONOMY1 '),end=scene.indexOf('SBJOINT1 ',start);
assert(start>0&&end>start);
const resources=e.nodes.map(n=>({...n,type:e.items[n.item-1].id}));
const schedules={craftRoute:e.route,economyRoutes:{}};
for(const plan of e.plans){
 const rule=catalog.plans.find(r=>r.kind===plan.kind&&targets.find(t=>t.identity===r.actor).id===plan.actor&&r.output===e.items[plan.output-1].id);
 schedules.economyRoutes[plan.node?resources.find(n=>n.id===plan.node).identity:rule.route]=plan.route;
}
const compile=()=>serializeEconomy(compileEconomy(catalog,targets,schedules,resources)).join('\n')+'\n';
assert.equal(compile(),scene.slice(start,end));
const workshop=catalog.plans.find(r=>r.kind===0&&r.peer===catalog.roles.vendor);
catalog.scheduler.hours=[420,1000,1100,540,600];
catalog.scheduler.pickup='weaving_market';
catalog.scheduler.utility.trade=1.75;
catalog.items.push({id:'test_fiber',name:'Fiber',value:1,vendor:true});
catalog.items.push({id:'test_binding',name:'Binding',value:9,recipe:'workshop:binding',place:'weaving'});
catalog.plans.unshift({...workshop,output:'test_binding',productPrice:17});
writeFileSync(process.argv[2],scene.slice(0,start)+compile()+scene.slice(end));
delete catalog.items.at(-1).recipe;
assert.throws(compile,/Missing recipe/);
catalog.items.push(catalog.items.at(-1));
assert.throws(compile,/Duplicate item/);

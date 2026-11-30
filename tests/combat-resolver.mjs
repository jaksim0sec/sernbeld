import assert from 'node:assert/strict';
import {createEntityRegistry} from '../src/core/entity-registry.js';
import {createCombatHealth,createCombatResolver} from '../src/core/combat-resolver.js';
const registry=createEntityRegistry(),hits=[];
function actor(id,x,region='lab'){const hp=createCombatHealth();registry.register({id,kind:'test',region,ref:hp,capabilities:{combat:{...hp,body:()=>({x,y:0,z:0,radius:.3,height:1.65})}}});return hp;}
const a=actor('player',0),b=actor('target',2),c=actor('other',1,'other');
let wall=Infinity;
const resolver=createCombatResolver({registry,worldRay:(_o,_d,d)=>Math.min(d,wall),onHit:h=>hits.push(h)});
const from={x:0,y:.85,z:0},to={x:4,y:.85,z:0};
const attack=resolver.begin({sourceId:'player',damage:24});
wall=.5;assert.equal(resolver.segment(attack,from,to).blocked,true);assert.equal(b.health(),100);
wall=Infinity;assert.equal(resolver.segment(attack,from,to).hit.damage,24);assert.equal(b.health(),76);assert.equal(resolver.segment(attack,from,to),null);
assert.equal(c.health(),100);assert.equal(a.health(),100);
const counter=resolver.begin({sourceId:'target',damage:10});assert.equal(resolver.area(counter,{x:2,y:.85,z:0},2,{forward:{x:-1,z:0},minDot:.5}).length,1);assert.equal(a.health(),90);
const lethal=resolver.begin({sourceId:'player',damage:500});assert.equal(resolver.segment(lethal,from,to).hit.damage,76);assert.equal(b.health(),0);assert.equal(resolver.begin({sourceId:'target',damage:10}),null);
assert.equal(hits.length,3);b.reset();assert.equal(b.health(),100);registry.remove('player');assert.equal(resolver.segment(lethal,from,to),null);
assert.equal(resolver.begin({sourceId:'target',damage:NaN}),null);
console.log('PASS: reciprocal combat, wall, cast deduplication, HP clamp, defeat, region isolation and reset');

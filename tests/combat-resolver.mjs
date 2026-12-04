import assert from 'node:assert/strict';
import {createEntityRegistry} from '../src/core/entity-registry.js';
import {createCombatHealth,createCombatResolver,applyCombatReaction} from '../src/core/combat-resolver.js';
import {createAuthoredContactHandler} from '../src/core/combat-actions.js';
import {createResourceActionRunner} from '../src/core/skill-runner.js';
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
const changes=[];const health=createCombatHealth({max:20,onChange:(hp,before,hit)=>changes.push({hp,before,hit})});
assert(health.receive({damage:50}));assert.deepEqual(changes[0],{hp:0,before:20,hit:{damage:20,damageBeforeHpClamp:50,hpBefore:20,hpAfter:0,hpMax:20,hp:0,reaction:'fatal',defeated:true}});
assert.equal(health.receive({damage:1}),false);assert.equal(changes.length,1);
const calls=[];const joints=['pelvis','waist','ribcage','head','upper_arm_left','upper_arm_right','forearm_left','forearm_right'];
const rig={B:Object.fromEntries(joints.map(n=>[n,{rotateX:v=>calls.push([n,v]),rotateZ:v=>calls.push([n,v])}])),group:{position:{x:0,z:0},rotation:{y:0},updateWorldMatrix(){}}};
applyCombatReaction(rig,{origin:{x:0,z:1},reaction:'heavy'},.08);
for(const joint of joints)assert(calls.some(([n,v])=>n===joint&&Number.isFinite(v)&&Math.abs(v)>0),joint);
calls.length=0;applyCombatReaction(rig,{origin:{x:0,z:1},reaction:'heavy'},.7);assert.equal(calls.length,0);
console.log('PASS: reciprocal combat, wall, cast deduplication, HP clamp, defeat, region isolation, reset and reaction joint coverage');

assert.deepEqual(hits.map(h=>h.reaction),['heavy','hit','fatal']);
assert.equal(hits[2].damageBeforeHpClamp,500);assert.equal(hits[2].hpAfter,0);
assert.equal(resolver.begin({sourceId:'target',basePower:10,mana:5}),null);
const blocks=[];const blocked=createCombatResolver({registry,damagePolicy:()=>({damage:0,absorbed:10}),onBlock:e=>blocks.push(e),onHit:()=>{throw Error('No HP loss')}});
actor('new-player',0);const shieldCast=blocked.begin({sourceId:'new-player',basePower:10});assert.equal(blocked.segment(shieldCast,from,to).blocked,true);assert.equal(b.health(),100);assert.equal(blocks.length,1);assert.equal(blocked.segment(shieldCast,from,to),null);

// Existing CI entry point also exercises the independent STAT-001 suites.
import './combat-numbers.mjs';
import './paid-combat.mjs';
import './paid-combat-runtime.mjs';

import './lab-action-plan.mjs';

import './mana-natures.mjs';

// The aim cone uses visible enemy bodies. Piercing reaches all targets before
// the wall and an overlapping secondary area cannot damage a target twice.
const lanes=createEntityRegistry();
function laneActor(id,team,x,z,region='arena'){
 const hp=createCombatHealth();
 lanes.register({id,kind:'test',region,ref:hp,capabilities:{combat:{...hp,team,body:()=>({x,y:0,z,radius:.3,height:1.65})}}});
 return hp;
}
laneActor('archer','blue',0,0);
const ally=laneActor('ally','blue',0,1),near=laneActor('near','red',.12,2);
const far=laneActor('far','red',.12,4),behindWall=laneActor('behind-wall','red',0,6);
laneActor('side','red',2,0);laneActor('behind','red',0,-2);laneActor('out-of-region','red',0,1,'other');
const line=createCombatResolver({registry:lanes,worldRay:(o,d,n)=>d.z>0?Math.min(n,(5-o.z)/d.z):n});
const eye={x:0,y:.85,z:0},forward={x:0,y:0,z:1};
assert.equal(line.aim('archer',eye,forward).id,'near');
assert.equal(line.aim('archer',eye,{x:0,y:0,z:.1},{range:1.5}),null);
assert.equal(line.aim('archer',eye,{x:.42,y:0,z:1}),null);
const arrow=line.begin({sourceId:'archer',damage:20});
assert(line.segment(arrow,eye,{x:0,y:.85,z:10},.06,{pierce:true}).blocked);
assert.equal(near.health(),80);assert.equal(far.health(),80);assert.equal(ally.health(),100);assert.equal(behindWall.health(),100);
assert.equal(line.area(arrow,{x:0,y:.85,z:3},2).length,0);
near.receive({damage:100});far.receive({damage:100});
assert.equal(line.aim('archer',eye,forward),null);
console.log('PASS: bounded assist, ally and region exclusion, line-of-sight, piercing and stage deduplication');

// Crossing the originally assisted point must never flip the hit behind the
// player. A ground cast can acquire an airborne actor but resolves to terrain.
const areas=[],placements=[];
const binding=createAuthoredContactHandler({sourceId:'player',groundAt:()=>0,
 authority:()=>({key:'equipped',basePower:14,reach:2}),
 resolver:{begin:()=>({mana:5}),aim:()=>({point:{x:.1,y:1.85,z:2},feet:{x:.1,y:1,z:2}}),
  placement:(start,end)=>{placements.push({start,end});return end;},
  area:(_cast,origin,radius,opts)=>{areas.push({origin,radius,opts});return [];}}});
const castToken={},slash={id:'claude.combat.slash',category:'combat',duration:1,weaponTypes:['sword'],fieldTags:['physical']};
const accepted=binding({kind:'begin',record:slash,castToken,receipt:{},actionId:'sword.slash',origin:eye,forward});
assert.deepEqual(accepted.forward,{x:.1,y:1,z:2});
binding({kind:'melee',record:slash,castToken,origin:{x:0,y:0,z:2.2},forward:{x:0,y:0,z:-1}});
assert.deepEqual(areas[0].opts.forward,accepted.forward);
const placed=accepted.place({x:.1,y:1.03,z:2});
assert.equal(placed.y,.025);
assert.equal(placements[0].end.y,.8);
console.log('PASS: a committed melee heading survives a lunge beyond its assist point; targeted placement uses the ground');

import './combat-encounter.mjs';

// Shot grazing the side of a capsule midway between the old sample spheres.
const volumes = createEntityRegistry();
function volumeActor(id, team, body, hurtboxes) {
 const hp = createCombatHealth();
 volumes.register({id, kind:'test', region:'arena', ref:hp, capabilities:{
  combat:{...hp, team, body:()=>body, hurtboxes}
 }});
 return hp;
}
const shooter = volumeActor('shooter', 'blue', {x:0,y:0,z:0,radius:.3,height:1.65});
const capsule = volumeActor('capsule', 'red', {x:2,y:0,z:0,radius:.3,height:1.6});
const volumeResolver = createCombatResolver({registry:volumes});
const graze = volumeResolver.begin({sourceId:'shooter',damage:10});
assert.equal(volumeResolver.segment(graze,{x:0,y:.425,z:.29},{x:4,y:.425,z:.29})?.hit?.targetId,'capsule');
assert.equal(capsule.health(),90);

// The cylinder overlaps the tall target below its center. The compound
// target has two overlapping lobes at the edge and no rig or aiming body.
const large = volumeActor('large','red',{x:.7,y:.65,z:0,radius:.4,height:3});
const compound = volumeActor('compound','red',undefined,()=>[
 {x:1.18,y:.1,z:0,radius:.3,height:.6},
 {x:1.2,y:.1,z:.08,radius:.3,height:.6}
]);
const low = volumeActor('low','red',{x:.4,y:0,z:-.4,radius:.2,height:.4});
const above = volumeActor('above','red',{x:.4,y:.9,z:-.4,radius:.2,height:.4});
const tangentMiss = volumeActor('tangent-miss','red',{x:1.18,y:.76,z:0,radius:.3,height:.6});
const blast = volumeResolver.begin({sourceId:'shooter',damage:20});
const ground = {x:0,y:.4,z:0};
assert.deepEqual(volumeResolver.area(blast,ground,1,{vertical:.4}).map(hit=>hit.targetId),['large','compound','low']);
assert.equal(large.health(),80);
assert.equal(compound.health(),80);
assert.equal(low.health(),80);
assert.equal(above.health(),100);
assert.equal(tangentMiss.health(),100);
assert.equal(volumeResolver.area(blast,ground,1,{vertical:.4}).length,0);
const otherBlast = volumeResolver.begin({sourceId:'compound',damage:10});
assert.deepEqual(volumeResolver.area(otherBlast,ground,1,{vertical:.4}).map(hit=>hit.targetId),['shooter']);
assert.equal(shooter.health(),90);
const occluded = createCombatResolver({registry:volumes,worldRay:(origin,direction,distance)=>
 direction.x>0?Math.min(distance,(.8-origin.x)/direction.x):distance
});
const behindCover = occluded.begin({sourceId:'shooter',damage:10});
assert.deepEqual(occluded.area(behindCover,ground,1,{vertical:.4}).map(hit=>hit.targetId),['large','low']);
assert.equal(compound.health(),80);
console.log('PASS: swept capsule grazing, vertical overlap, compound edge contacts and deduplication, wall rejection, independent casts and rig-free opponents');

// A farther body registered before the nearer one must not steal a
// single-target contact, even when both volumes overlap the melee arc.
const ordering=createEntityRegistry();
function orderedActor(id,z,team){
 const hp=createCombatHealth();
 ordering.register({id,kind:'test',region:'ordering',ref:hp,capabilities:{
  combat:{...hp,team,body:()=>({x:0,y:0,z,radius:.3,height:1.65})}
 }});
 return hp;
}
const striker=orderedActor('striker',0,'blue');
const farFirst=orderedActor('far-first',2,'red'),nearLast=orderedActor('near-last',1,'red');
const orderedResolver=createCombatResolver({registry:ordering});
const single=createResourceActionRunner({stats:striker.stats,onStep(_step,_index,receipt){
 const cast=orderedResolver.begin({sourceId:'striker',receipt,skillId:'sword.slash',basePower:10});
 assert.deepEqual(orderedResolver.area(cast,eye,2,{forward,minDot:.4}).map(hit=>hit.targetId),['near-last']);
 assert.deepEqual(orderedResolver.area(cast,eye,2,{forward,minDot:.4}),[]);
}});
assert(single.start({duration:1,cost:{mana:0,stamina:0},steps:[{at:0,action:'sword.slash',power:1,speed:1,mana:0}]}).ok);
single.advance(0);
assert.equal(nearLast.health(),90);assert.equal(farFirst.health(),100);
console.log('PASS: paid single-target area contact is ordered by surface distance');

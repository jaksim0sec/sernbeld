#!/usr/bin/env node
// Player combat control: target choice, approach, camera assistance, dodge timing.
import assert from 'node:assert/strict';
import {selectCombatTarget,approachDistance,followYawRate,framingYawRate,dodgeSpeed,DODGE,TARGETING,yawToward,headingVector,blendView,VIEW} from '../src/core/combat-control.js';
import {createEntityRegistry} from '../src/core/entity-registry.js';
import {createCombatResolver,createCombatHealth} from '../src/core/combat-resolver.js';

const near=(a,b,e=1e-6)=>assert(Math.abs(a-b)<=e,a+' != '+b);
const origin={x:0,y:.9,z:0},forward={x:0,z:-1};
const body=(id,x,z,y=0)=>({id,x,y,z,height:1.7,radius:.35});

// Direction: an enemy 60 degrees off the view is eligible for melee, one behind is not.
{
 const side=body('side',Math.sin(Math.PI/3)*3,-Math.cos(Math.PI/3)*3),back=body('back',0,4);
 const pick=selectCombatTarget({candidates:[side,back],origin,intent:forward,range:5,halfAngle:TARGETING.meleeHalfAngle});
 assert.equal(pick.id,'side');
 assert.equal(selectCombatTarget({candidates:[back],origin,intent:forward,range:5,halfAngle:75}),null);
}
// Close range: an enemy right behind is still chosen; the stick intent wins over the view.
{
 const behind=body('behind',0,1.2),left=body('left',-3,0),right=body('right',3,0);
 assert.equal(selectCombatTarget({candidates:[behind],origin,intent:forward,range:5,halfAngle:75}).id,'behind');
 assert.equal(selectCombatTarget({candidates:[left,right],origin,intent:{x:1,z:0},range:5,halfAngle:75}).id,'right');
 assert.equal(selectCombatTarget({candidates:[left,right],origin,intent:{x:-1,z:0},range:5,halfAngle:75}).id,'left');
}
// Height does not matter for alignment (third-person view looks down); range and vertical limit do.
{
 const ahead=body('ahead',0,-3);
 assert.equal(selectCombatTarget({candidates:[ahead],origin,intent:forward,range:5,halfAngle:20}).id,'ahead');
 assert.equal(selectCombatTarget({candidates:[body('far',0,-9)],origin,intent:forward,range:5,halfAngle:75}),null);
 assert.equal(selectCombatTarget({candidates:[body('high',0,-3,4)],origin,intent:forward,range:5,halfAngle:75}),null);
}
// Sticky: a previous target wins a near tie.
{
 const a=body('a',-.4,-3),b=body('b',.4,-3);
 assert.equal(selectCombatTarget({candidates:[a,b],origin,intent:forward,range:5,halfAngle:75,preferId:'b'}).id,'b');
 assert.equal(selectCombatTarget({candidates:[a,b],origin,intent:forward,range:5,halfAngle:75,preferId:'a'}).id,'a');
}
// Approach covers only the gap beyond the real reach, bounded by the magnet.
near(approachDistance(1.2,1.65),0);
near(approachDistance(3,1.65),3-1.65*.78);
near(approachDistance(20,1.65),TARGETING.meleeMagnet);
assert.equal(approachDistance(NaN,1),0);

// Camera follow: sideways motion turns the orbit; straight ahead never does.
{
 const cam=0,right=yawToward(1,0),toward=yawToward(0,1);
 assert(followYawRate(cam,right,5)<0,'turns toward the right of a camera facing -z');
 near(followYawRate(cam,yawToward(0,-1),5),0);
 // Toward the camera: only the slow recentering rate, never the sideways rate.
 assert(Math.abs(followYawRate(cam,toward,5))>0&&Math.abs(followYawRate(cam,toward,5))<=1+1e-9);
 near(followYawRate(cam,right,.1),0);
 assert(Math.abs(followYawRate(cam,right,5))<=1.2+1e-9);
}
// Framing: nothing inside the comfort cone, bounded easing outside it.
{
 near(framingYawRate(0,.2),0);
 assert(framingYawRate(0,1.5)>0&&framingYawRate(0,1.5)<=2.2+1e-9);
 assert(framingYawRate(0,-1.5)<0);
 const v=headingVector(yawToward(3,-4));near(v.x,.6);near(v.z,-.8);
}
// Dodge speed integrates exactly to its distance and ends at rest.
{
 let d=0;const h=1/600;for(let t=0;t<DODGE.duration;t+=h)d+=dodgeSpeed(t+h/2)*h;
 near(d,DODGE.distance,1e-3);
 assert.equal(dodgeSpeed(DODGE.duration),0);assert.equal(dodgeSpeed(-1),0);
 assert(DODGE.evade<DODGE.duration);
}
// Views: explore keeps the previous third-person framing; combat is wider and higher.
{
 const e=blendView(0,0),c=blendView(1,0),w=blendView(0,1);
 near(e.boom,3.1);near(e.pivot,1.43);near(e.fov,0);
 near(c.boom,VIEW.combat.boom);assert(c.pivot>e.pivot&&c.fov>0);
 near(w.boom,VIEW.swim.boom);near(blendView(1,1).boom,VIEW.combat.boom);
}
// Resolver integration: acquire uses horizontal intent, respects teams, walls and dodge windows.
{
 const registry=createEntityRegistry();let wallAt=Infinity,evading=false;
 const resolver=createCombatResolver({registry,worldRay:(o,d,n)=>Math.min(n,wallAt)});
 const health=()=>createCombatHealth({max:50});
 const mk=(id,team,b,extra={})=>{const h=health();registry.register({id,kind:'test',region:'r',ref:{},capabilities:{combat:{team,body:()=>b,alive:h.alive,health:h.health,receive:h.receive,...extra}}});return h;};
 mk('player','player',{x:0,y:0,z:0,radius:.35,height:1.7},{evading:()=>evading});
 mk('ally','player',{x:0,y:0,z:-1.6,radius:.35,height:1.7});
 mk('foe','enemy',{x:2.5,y:0,z:-2.5,radius:.4,height:1.7});
 const pick=resolver.acquire('player',{x:0,y:.9,z:0},{intent:{x:0,z:-1},range:5,halfAngle:75});
 assert.equal(pick.id,'foe');assert.equal(resolver.preferred('player'),'foe');
 assert.deepEqual(resolver.nearby('player',{x:0,y:0,z:0},10).map(e=>e.id),['foe']);
 wallAt=1;assert.equal(resolver.acquire('player',{x:0,y:.9,z:0},{intent:{x:0,z:-1},range:5,halfAngle:75}),null);wallAt=Infinity;
 // An enemy contact on a dodging player does nothing and can land after the window.
 const cast=resolver.begin({sourceId:'foe',damage:10});
 evading=true;assert.deepEqual(resolver.area(cast,{x:0,y:.9,z:0},1),[]);
 evading=false;assert.deepEqual(resolver.area(cast,{x:0,y:.9,z:0},1).map(h=>h.targetId),['player']);
}
console.log('PASS: horizontal target choice, close range, stick intent, sticky target, approach, camera follow and framing, dodge profile, view blend, resolver acquire, nearby and evade window');

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createEntityStats} from '../src/core/entity-stats.js';
import {createEntityRegistry} from '../src/core/entity-registry.js';
import {createCombatHealth,createCombatResolver} from '../src/core/combat-resolver.js';
import {createResourceSkillRunner} from '../src/core/skill-runner.js';
import {executeThrustStage,createPlayerSkillAim} from '../src/core/combat-actions.js';
import {interruptsPlayerCast} from '../src/entities/character/combat-reaction.js';
const game=readFileSync(new URL('../src/gameplay/gameplay.part.js',import.meta.url),'utf8');
const slice=(a,b)=>{const i=game.indexOf(a),j=game.indexOf(b,i);assert(i>=0&&j>i);return game.slice(i,j);};
const FISTS={dmg:10,rate:1,reach:2.1,model:null};
const Combat=new Function('createResourceSkillRunner','executeThrustStage','createPlayerSkillAim','Save','Inventory','ITEMS','FISTS','PLAYER','clamp2','maktwoWorldRay','Wallet','interruptsPlayerCast',slice('function maktwoAttackSpec','function maktwoAttackPose')+slice('var Combat = class','var hud = new Hud()')+'return Combat;')(createResourceSkillRunner,executeThrustStage,createPlayerSkillAim,{data:{mastery:{physicalControl:3},settings:{view:'third'}}},{equipped:()=>null},{},FISTS,{height:1.7},(x,a,b)=>Math.max(a,Math.min(b,x)),(_o,_d,n)=>n,{get:()=>0},interruptsPlayerCast);
function fixture(){const stats=createEntityStats(),registry=createEntityRegistry(),events=[],player={stats,mode:'walk',pos:{x:0,y:0,z:0},yaw:0,pitch:0,stamina:100};
const combat=new Combat({player,rig:{dipV:0},ui:{hurt(){}},view:{setWeapon(){}}});
const target=createCombatHealth();
registry.register({id:'player',kind:'player',region:'lab',ref:player,capabilities:{stats,combat:{alive:()=>true,health:()=>combat.hp,receive:e=>combat.hurt(e.damage,e),body:()=>({x:0,y:0,z:0,height:1.7,radius:.3})}}});
registry.register({id:'target',kind:'target',region:'lab',ref:target,capabilities:{combat:{...target,body:()=>({x:0,y:0,z:-1.3,height:1.7,radius:.3})}}});
combat.resolver=createCombatResolver({registry,onHit:e=>events.push(e)});return {combat,stats,events,target,player};}
const config={discipline:'physical',baseAction:'thrust',repeat:2,speed:1.25,power:1.25,manaInjection:7,energyDistribution:'even'};
for(const dt of [1/60,.12,2]){const f=fixture();assert.equal(f.combat.startSkill(config).ok,true);assert.equal(f.stats.current('mana'),93);assert.equal(f.combat.startSkill(config).ok,false);
for(let t=0;t<3;t+=dt)f.combat.update(dt);
assert.equal(f.events.length,2);assert.deepEqual(f.events.map(e=>e.mana),[4,3]);assert.equal(f.target.health(),100-f.events.reduce((sum,e)=>sum+e.damage,0));assert.equal(f.stats.current('mana'),93);}
const f=fixture();assert.equal(f.combat.startSkill(config).ok,true);f.combat.update(.3);f.player.swimming=true;f.combat.update(1);assert.equal(f.events.length,1);assert.equal(f.stats.current('mana'),96);
const rejected=fixture();assert.equal(rejected.combat.startSkill({...config,manaInjection:101}).ok,false);assert.equal(rejected.stats.current('mana'),100);assert.equal(rejected.events.length,0);
console.log('PASS: actual Kael Combat class: paid stages, frame partition, no duplicate visual hit, cancellation and insufficient mana');

const authoredRecord={id:'claude.combat.slash',category:'combat',weaponTypes:['sword'],fieldTags:['physical'],duration:1.2};
const authority={weaponType:'sword',motionRegistry:{get:id=>id===authoredRecord.id?authoredRecord:null},canExecute:()=>true};
const boundedStats=createEntityStats(),stages=[];
const bounded=createResourceSkillRunner({stats:boundedStats,mastery:()=>({physicalControl:2}),context:()=>authority,onStep:(s,i)=>stages.push([s.action,i,s.mana])});
const combo={discipline:'physical',baseAction:'sword.slash',repeat:2,speed:1,power:1,manaInjection:7,energyDistribution:'even'};
assert.equal(bounded.start(combo).ok,true);
bounded.advance(10,true);assert.deepEqual(stages,[['sword.slash',0,4]]);
bounded.advance(1.2,true);assert.deepEqual(stages,[['sword.slash',0,4],['sword.slash',1,3]]);
bounded.advance(1.2,true);assert.equal(bounded.isActive(),false);assert.equal(boundedStats.current('mana'),93);
const denied=createResourceSkillRunner({stats:boundedStats,mastery:()=>({physicalControl:2}),context:()=>({...authority,weaponType:'bow'}),onStep:()=>{throw Error('invalid callback');}});
assert.equal(denied.start(combo).ok,false);assert.equal(boundedStats.current('mana'),93);

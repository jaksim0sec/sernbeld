import assert from 'node:assert/strict';
import {DODGE,dodgeSpeed,followYawRate,framingYawRate,yawToward,TARGETING,approachDistance} from '../src/core/combat-control.js';
import {readFileSync} from 'node:fs';
import {createEntityStats} from '../src/core/entity-stats.js';
import {createEntityRegistry} from '../src/core/entity-registry.js';
import {createCombatHealth,createCombatResolver} from '../src/core/combat-resolver.js';
import {createResourceSkillRunner} from '../src/core/skill-runner.js';
import {prepareThrustStage,createPlayerSkillAim} from '../src/core/combat-actions.js';
import {advanceTurn,combatTurn,nearestTurn,turnDuration,turnFrameTime} from '../src/entities/character/presentation-turn.js';
import {interruptsPlayerCast} from '../src/entities/character/combat-reaction.js';
import {PLAYER_RECOVERY_RATE,motionRecoveryStart,playerMotionDuration} from '../src/core/skill-fragments.js';
const game=readFileSync(new URL('../src/gameplay/gameplay.part.js',import.meta.url),'utf8');
const slice=(a,b)=>{const i=game.indexOf(a),j=game.indexOf(b,i);assert(i>=0&&j>i);return game.slice(i,j);};
const FISTS={dmg:10,rate:1,reach:2.1,model:null};
const Combat=new Function('TARGETING','approachDistance','createResourceSkillRunner','prepareThrustStage','createPlayerSkillAim','Save','Inventory','ITEMS','FISTS','PLAYER','clamp2','maktwoWorldRay','Wallet','interruptsPlayerCast','turnFrameTime',slice('function maktwoAttackSpec','function maktwoAttackPose')+slice('var Combat = class','var hud = new Hud()')+'return Combat;')(TARGETING,approachDistance,createResourceSkillRunner,prepareThrustStage,createPlayerSkillAim,{data:{mastery:{physicalControl:3},settings:{view:'third'}}},{equipped:()=>null},{},FISTS,{height:1.7},(x,a,b)=>Math.max(a,Math.min(b,x)),(_o,_d,n)=>n,{get:()=>0},interruptsPlayerCast,turnFrameTime);
function fixture(options={}){const stats=createEntityStats(),registry=createEntityRegistry(),events=[],player={stats,mode:'walk',pos:{x:0,y:0,z:0},yaw:0,pitch:0,stamina:100};
const combat=new Combat({player,rig:{dipV:0},ui:{hurt(){}},view:{setWeapon(){}},...options});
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

for(const dt of [1/20,1/30,1/60,1/120,.094]){
 const attempts=[fixture(),fixture({lab:true,thrustProfile:{basePower:FISTS.dmg,reach:FISTS.reach,height:1.52}})];
 const results=attempts.map(({combat,stats,target,events,player})=>{
  const stages=[];
  assert(combat.startSkill(config,{onStage:(_step,index,result)=>stages.push({index,direction:result.direction})}).ok);
  combat.update(dt);player.yaw=.62;
  for(let t=0;t<2;t+=dt)combat.update(dt);
  return {mana:stats.current('mana'),stamina:stats.current('stamina'),hp:target.health(),stages,
   completed:!combat.skillRunner.isActive(),hits:events.map(event=>[event.stageId,event.damage,event.mana])};
 });
 assert.deepEqual(results[0],results[1]);
 assert(results[0].completed&&results[0].stages.length===2);
}
console.log('PASS: equivalent world/lab cast direction, receipts, damage and completion at four rates and a long frame');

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

// Exercise the production pose clock and fade with actual authored records.
const gestureSource=readFileSync(new URL('../src/entities/character/gesture-lab.js',import.meta.url),'utf8');
const clockStart=gestureSource.indexOf(' function motionDelta('),clockEnd=gestureSource.indexOf(' function prepareRootMotion(',clockStart);
assert(clockStart>=0&&clockEnd>clockStart);
const {motionDelta,motionExitFade}=new Function('PLAYER_RECOVERY_RATE','turnFrameTime','getPlayer',gestureSource.slice(clockStart,clockEnd)+'return {motionDelta,motionExitFade};')(PLAYER_RECOVERY_RATE,turnFrameTime,()=>({}));
const authoredClips=JSON.parse(readFileSync(new URL('../assets/motions/claude-v1/combat.json',import.meta.url),'utf8'));
assert.equal(PLAYER_RECOVERY_RATE,1.25);
for(const record of authoredClips)for(const speed of [.75,1,1.25]){
 const recovery=motionRecoveryStart(record),duration=record.duration,expected=playerMotionDuration(record)/speed;
 const state={paid:true,recovery,speed,elapsed:0};
 const fade=motionExitFade(state,duration);
 if(recovery<duration){
  assert(fade<=duration-recovery+1e-9);
  assert(Math.abs(fade/(speed*PLAYER_RECOVERY_RATE)-Math.min(.18,(duration-recovery)/(speed*PLAYER_RECOVERY_RATE)))<1e-9);
  assert(expected>=(recovery+(duration-recovery)/2)/speed&&expected<=duration/speed+1e-9);
 }else assert.equal(fade,.18);
 for(const dt of [1/120,1/60,1/30,1/20,.12]){
  state.elapsed=0;let seconds=0;
  while(state.elapsed+1e-9<duration){state.elapsed+=motionDelta(state,dt);seconds+=dt;assert(seconds<=duration/speed+dt+1e-9);}
  assert(seconds+1e-9>=expected&&seconds<=expected+dt+1e-9,record.id);
 }
}
console.log('PASS: authored player recovery clock, blend duration, and planned duration agree at 60/30/20 FPS and 120 ms steps');


// A stationary target has the same trajectory when frame partitions differ.
const initial={angle:Math.PI-.05,velocity:1.9},target=nearestTurn(initial.angle,-Math.PI+.2);
const duration=turnDuration(initial,target,combatTurn);
assert(duration>.06&&duration<.2&&target>Math.PI);
for(const elapsed of [duration/3,duration*.9,duration,duration+.05]){
 const whole={...initial};advanceTurn(whole,target,elapsed,combatTurn);
 for(const count of [2,7,19]){
  const state={...initial};
  for(let i=0;i<count;i++)advanceTurn(state,target,elapsed/count,combatTurn);
  assert(Math.abs(state.angle-whole.angle)<1e-9&&Math.abs(state.velocity-whole.velocity)<1e-9);
 }
}
const reversing={angle:0,velocity:combatTurn.speed};
advanceTurn(reversing,-1,1/60,combatTurn);
assert(reversing.angle>0&&reversing.velocity>0,'A retarget must brake before reversing');
assert(Math.abs(reversing.velocity-combatTurn.speed)<=combatTurn.acceleration/60+1e-9);
assert.equal(turnFrameTime(.094),.05);
console.log('PASS: presentation turn is frame-partition invariant, wraps the short way, and brakes before reversal');

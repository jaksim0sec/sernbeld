import assert from 'node:assert/strict';
import {createSession,skills,preset,hz} from '../../platform/web/sparring/session.mjs';
const d=await createSession(),s=d.state,cmd=d.command;
const equip=(f,slots=[preset(f)])=>cmd('equip',0,f.weapon,slots);
const fire=()=>cmd('action',0,2);
const rows=[[100,100,10,1],[100,100,15,2],[100,100,35,3],[100,8,10,4],[500,500,35,1],[100,50,12,2],[100,30,25,3],[500,30,25,1]];
for(const [m,h,v,k] of rows)assert.equal(d.classify(m,h,v),k);
assert.equal(skills.length,17);
for(const f of skills){
 d.reset();
 for(const [manaPerRepeat,repeat,ok] of [[f.minMana-1,1,0],[f.maxMana+1,1,0],[f.minMana,f.maxRepeat+1,0],[f.maxMana,1,+(f.maxMana<=60)],[f.minMana,f.maxRepeat,1]]){
  assert.equal(equip(f,[{...preset(f),manaPerRepeat,repeat}]),ok,f.id);
 }
 assert.equal(fire(),0);
 const paid=s(0).mp;assert.equal(fire(),2);assert.equal(s(0).mp,paid);
 d.step(3);const mid=d.save();let count=0;
 for(let n=0;n<600&&s(0).id;n++){
  d.step();const a=s(0);
  if(a.hits!==count){assert(f.active.some(([l,r])=>a.time+1e-9>=l&&a.time<r),f.id);count=a.hits;}
 }
 assert.equal(count,f.maxRepeat,f.id);
 const end=[s(0),s(1)],ticks=d.time;
 d.restore(mid);d.step(ticks-d.time);assert.deepEqual([s(0),s(1)],end);
 d.reset();equip(f);cmd('block',0,true);fire();d.step(180);
 assert.equal(s(0).hits,0);assert.equal(s(0).releases,1);
 console.log('PASS',f.id,count);
}
const get=id=>skills.find(f=>f.id===id);
const bolt=get('wand.bolt'),bloom=get('wand.bloomcast');
const pair=[{...preset(bolt),repeat:2},preset(bloom)];
d.reset();assert.equal(equip(bolt,pair),1);assert.equal(equip(bolt,[{...pair[0],manaPerRepeat:8},pair[1]]),0);
fire();d.step(2);cmd('stun',0,.1);assert.equal(s(0).mp,100);assert.equal(s(0).cursor,0);
d.step(7);fire();d.step(20);cmd('stun',0,.1);assert.equal(s(0).cursor,1);assert.equal(s(0).mp,94);
d.step(72);assert.equal(s(0).mp,94);cmd('action',0,1);d.step(72);assert(Math.abs(s(0).mp-100)<1e-7);
assert.equal(s(0).cursor,1);
d.reset();equip(bolt,pair);fire();d.step(150);assert.equal(s(0).releases,2);assert.equal(s(0).cursor,1);fire();d.step(90);assert.equal(s(0).cursor,0);
d.reset();cmd('action',0,3);assert.equal(s(0).sp,86);d.step(20);assert(Math.abs(s(0).z-2.4)<1e-8);
const larger=await createSession({intellect:30});
assert(larger.command('equip',0,'wand',[{...pair[0],manaPerRepeat:12,repeat:3},{...pair[1],manaPerRepeat:60}]));
assert.equal(larger.state(0).mp,200);
for(const [x,z,k] of [[0,-1,0],[0,1,1],[1,0,2],[-1,0,3]]){
 d.reset();cmd('steer',1,x,z);d.step();cmd('steer',1,0,0);equip(get('sword.slash'));fire();d.step(14);
 assert.equal(s(1).side,k);
}
console.log('PASS Q x8, directions, budgets, interruption, dodge, regen, cursor, replay');
// Spend the full pool in two loadouts. A basic must be available at zero.
d.reset();cmd('block',0,true);
for(const cost of [50,50]){
 assert.equal(equip(bloom,[{...preset(bloom),manaPerRepeat:cost}]),1);
 assert.equal(fire(),0);
 while(s(0).id)d.step();
}
assert.equal(s(0).mp,0);assert.equal(fire(),4);assert.equal(cmd('action',0,1),0);
d.step(72);assert.equal(s(0).mp,0);
d.step(576);assert(Math.abs(s(0).mp-48)<1e-6);
// Keep the target within the radial attack for both sides of the iframe boundary.
const nova=get('wand.nova');
for(const [ticks,hits] of [[14,0],[15,1]]){
 d.reset();equip(nova);fire();
 d.step(Math.ceil(nova.release*hz)-ticks);
 cmd('action',1,3);d.step(ticks);
 assert.equal(s(0).hits,hits);
}
console.log('PASS zero-MP basic, regeneration at 10.8 seconds and dodge boundary');
// World corrections apply before contact; a wall stops the visible bolt.
const still={move:(_i,q)=>[q.x,q.y,q.z]};
for(const [clear,hits] of [[1,1],[.5,0]]){
 d.reset();equip(bolt);assert.equal(cmd('action',0,1),0);
 assert.equal(s(0).id,bolt.key);
 for(let i=0;i<90;i++)d.worldStep({...still,obstruct:()=>clear});
 assert.equal(s(0).hits,hits);
}
// Contact waits for the projectile and for the falling volley.
for(const [id,separation,from,to] of [['wand.bolt',5,.62,.8],['bow.shot',10,.55,.8],['bow.rain',5,1.15,1.2],['wand.bloomcast',4,.62,.68]]){
 const f=get(id),far=await createSession({separation});let at=null;
 far.command('equip',0,f.weapon,[preset(f)]);far.command('action',0,2);
 for(let i=0;i<120&&at===null;i++){far.step();if(far.state(0).hits)at=(i+1)/hz;}
 assert(at>=from&&at<=to,id+' contact at '+at);
}
// The snapshot is exact in flight and does not grow with play time.
{
 const far=await createSession({separation:5}),f=get('wand.bolt');
 far.command('equip',0,'wand',[preset(f)]);far.command('action',0,2);far.step(22);assert.equal(far.projectiles,1);
 const mid=far.save();far.step(80);const end=far.save();
 far.restore(mid);assert.equal(far.save(),mid);far.step(80);assert.equal(far.save(),end);
 far.step(36000);assert(far.save().length<end.length*1.2,'Save grows with time');
 const broken=JSON.parse(mid);broken.state[3]=9e9;
 assert.throws(()=>far.restore(JSON.stringify(broken)));
}
console.log('PASS projectile and volley timing, obstruction, bounded exact snapshot');

// Autonomous opponents: approach, bounded turns, telegraph, damage, return.
const open=(over={})=>({weapon:'greatsword',x:-4,y:0,z:5,health:78,standby:2.5,strafe:1,speed:1.85,rest:1,opening:.7,power:16,reach:2.1,
 attacks:[{fragment:'greatsword.gslam',mana:10,nature:'burst',range:1.75}],...over});
const world=(a,n,play=()=>{})=>{for(let i=0;i<n;i++){play(i);a.worldStep({move:(_k,q)=>[q.x,q.y,q.z]});}};
{
 const a=await createSession({solo:true});
 const group=a.territory({x0:-14,z0:-14,x1:14,z1:14});
 const one=a.enlist({group,...open()}),two=a.enlist({group,...open({x:4,z:6,weapon:'wand',health:62,standby:3.6,strafe:-1,speed:1.4,rest:1.65,opening:1.7,power:10,reach:1.5,
  attacks:[{fragment:'wand.thunder',mana:10,nature:'conduction',range:4.1}]})});
 let least=Infinity,rows=[];
 world(a,540,()=>{
  rows.push(...a.hits());const s=[one,two].map(i=>a.state(i)),p=a.state(0);
  for(const q of s)least=Math.min(least,Math.hypot(q.x-p.x,q.z-p.z));
 });
 assert(a.engaged(group)&&rows.some(h=>h.source===one)&&rows.some(h=>h.source===two),'Both opponents must fight');
 assert(rows.every(h=>h.target===0)&&a.state(0).hp<100,'Friendly fire');
 assert(least>.6,'Bodies overlap '+least);
 const mid=a.save();world(a,300);const end=a.save();a.restore(mid);world(a,300);assert.equal(a.save(),end);
 // A defeated player ends the engagement and everyone walks home.
 a.restore(mid);world(a,2400);assert.equal(a.state(0).hp,0);
 for(const [i,x,z] of [[one,-4,5],[two,4,6]]){const q=a.state(i);assert(Math.hypot(q.x-x,q.z-z)<.3,'Opponent did not return');}
}
{
 // The ground warning leaves time to dodge out; standing still is hit.
 for(const evade of [false,true]){
  const a=await createSession({solo:true}),group=a.territory({x0:-50,z0:-50,x1:50,z1:50});
  const i=a.enlist({group,...open({x:0,z:1.6,fz:-1})});let acted=false,begun=false,over=false;
  for(let k=0;k<240&&!over;k++){
   const q=a.state(i);begun||=!!q.id;over=begun&&q.time>.7;
   if(evade&&q.id&&q.time>.3&&!acted){a.command('steer',0,0,-1);assert.equal(a.command('action',0,3),0);acted=true;}
   world(a,1);
  }
  const rows=a.hits();assert(over);
  assert.deepEqual(rows.map(h=>h.reaction),evade?[]:['heavy']);
 }
}
{
 // Wide weapons strike every body in reach once; single-target ones the nearest.
 for(const [id,count] of [['greatsword.gsweep',2],['sword.slash',1],['bow.pierce',2],['bow.shot',1]]){
  const f=get(id),a=await createSession({solo:true}),group=a.territory({x0:100,z0:100,x1:101,z1:101});
  a.command('anchor',0,0,0,0,1);
  const line=id.startsWith('bow');
  a.enlist({group,...open(line?{x:0,z:2.5}:{x:.5,z:1.2})});a.enlist({group,...open(line?{x:0,z:4.5}:{x:-.5,z:1.3})});
  assert.equal(a.command('equip',0,f.weapon,[preset(f)]),1);assert.equal(a.command('action',0,2),0);
  world(a,90);const rows=a.hits();
  assert.equal(rows.length,count,id);assert.equal(new Set(rows.map(h=>h.target)).size,count,id);
 }
 // Occluded bodies are neither chosen nor struck.
 const f=get('sword.slash'),a=await createSession({solo:true}),group=a.territory({x0:100,z0:100,x1:101,z1:101});
 a.command('anchor',0,0,0,0,1);const i=a.enlist({group,...open({x:0,z:1.4})});
 a.command('equip',0,'sword',[preset(f)]);a.command('occlude',0,i,true);a.command('action',0,2);
 assert.equal(a.state(0).target,-1);world(a,60);assert.equal(a.hits().length,0);
 // Defeat, ground recovery and removal.
 a.command('occlude',0,i,false);a.command('wounded',i,5);world(a,30);a.command('action',0,1);world(a,40);
 assert.equal(a.hits()[0].reaction,'fatal');assert.equal(a.state(i).hp,0);
 a.command('revive',i,true);assert.equal(a.state(i).stage,3);world(a,120);assert.equal(a.state(i).stage,0);assert.equal(a.state(i).hp,78);
 a.command('dismiss',i);assert.equal(a.state(i).present,0);world(a,10);
}
console.log('PASS autonomous opponents, turns, spacing, telegraph, multi-target, occlusion, defeat and recovery');

// Contact freeze: both bodies stop for the same ticks, the world does not.
{
 const still={move:(_i,q)=>[q.x,q.y,q.z]};
 const a=await createSession({solo:true}),group=a.territory({x0:100,z0:100,x1:101,z1:101}),f=get('greatsword.gslam');
 a.command('anchor',0,0,0,0,1);const i=a.enlist({group,...open({x:0,z:1.5,health:500})}),far=a.enlist({group:a.territory({x0:-50,z0:-50,x1:50,z1:50}),...open({x:30,z:0})});
 assert.equal(a.command('equip',0,'greatsword',[preset(f)]),1);assert.equal(a.command('action',0,2),0);
 let rows=[];while(!rows.length&&a.time<120){a.worldStep(still);rows=a.hits();}
 const s=a.state(0),b=a.state(i),x=a.state(far).x;assert(s.hold>.08&&s.hold===b.hold,'Shared freeze '+s.hold);
 const ticks=Math.round(s.hold*hz);for(let k=1;k<ticks;k++)a.worldStep(still);
 assert.equal(a.state(0).time,s.time);assert.equal(a.state(i).age,0);assert.equal(a.state(i).z,b.z);
 assert.notEqual(a.state(far).x,x);
 for(let k=0;k<4;k++)a.worldStep(still);
 assert(a.state(0).time>s.time&&a.state(i).age>0);
}
// Perfect dodge: late enough only, once per dodge, AP bonus, decay and loss.
{
 const still={move:(_i,q)=>[q.x,q.y,q.z]};
 const duel=async lead=>{
  const a=await createSession({solo:true}),group=a.territory({x0:-50,z0:-50,x1:50,z1:50});
  const i=a.enlist({group,...open({x:0,z:1.6,fz:-1,rest:60})});
  for(let k=0;k<400&&!a.state(i).id;k++)a.worldStep(still);
  const start=a.time,probe=a.save();let contact=null;
  for(let k=0;k<240&&contact===null;k++){a.worldStep(still);if(a.hits().length)contact=a.time;}
  a.restore(probe);while(a.time<contact-lead)a.worldStep(still);
  assert(contact-start>30);a.command('steer',0,0,-1);assert.equal(a.command('action',0,3),0);
  for(let k=0;k<30;k++)a.worldStep(still);
  return {a,rows:a.hits()};
 };
 for(const [lead,reactions,momentum] of [[2,['evade'],50],[8,['evade'],50],[13,[],0],[30,[],0]]){
  const {a,rows}=await duel(lead);
  assert.deepEqual(rows.map(h=>h.reaction),reactions,'lead '+lead);assert.equal(a.state(0).hp,100);assert.equal(a.state(0).momentum,momentum);
 }
 const {a}=await duel(4),target=a.enlist({group:0,...open({x:a.state(0).x,z:a.state(0).z+1.3,health:500,rest:60,opening:60})});
 a.command('dismiss',1);const saved=a.save();a.restore(saved);assert.equal(a.save(),saved);
 a.command('equip',0,'sword',[preset(get('sword.slash'))]);a.command('steer',0,0,1);for(let k=0;k<30;k++)a.worldStep(still);
 a.command('action',0,1);for(let k=0;k<40;k++)a.worldStep(still);
 assert(Math.abs(a.hits()[0].damage-14*(1+50/400))<1e-9,'AP momentum');
 a.command('dismiss',target);for(let k=0;k<200;k++)a.worldStep(still);assert.equal(a.state(0).momentum,50);
 for(let k=0;k<460;k++)a.worldStep(still);assert.equal(a.state(0).momentum,0);
}
console.log('PASS contact freeze, perfect dodge window, momentum attack power, decay and snapshot');

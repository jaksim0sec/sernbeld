import assert from 'node:assert/strict';
import {createSession,skills,preset,hz,byKey,MODES,records} from '../../platform/web/sparring/session.mjs';
import {createReferenceSampler} from '../../src/entities/character/claude-motion-reference.js';
import {styles} from '../../platform/web/sparring/styles.mjs';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createTumble} from '../../platform/web/sparring/tumble.mjs';
import {physique} from '../../platform/web/sparring/grades.mjs';
import {createStudioGeometry} from '../../src/entities/character/studio-geometry.js';
import {createStudioModel} from '../../src/entities/character/studio-model.js';
import {normalizeStudioCharacter} from '../../src/entities/character/appearance.js';
import {applySharedBody,decodeSharedBody} from '../../src/entities/character/shared-body.js';
import {createBystanders,remarkText} from '../../platform/web/sparring/bystanders.mjs';
const d=await createSession(),s=d.state,cmd=d.command;
const equip=(f,slots=[preset(f)])=>cmd('equip',0,f.weapon,slots);
const fire=()=>cmd('action',0,2);
const rows=[[100,100,10,1],[100,100,15,2],[100,100,35,3],[100,8,10,4],[500,500,35,1],[100,50,12,2],[100,30,25,3],[500,30,25,1]];
for(const [m,h,v,k] of rows)assert.equal(d.classify(m,h,v),k);
assert.equal(skills.length,29);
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
 patterns:[{far:1.75,steps:[{fragment:'greatsword.gslam',mana:10,nature:'burst'}]}],...over});
const world=(a,n,play=()=>{})=>{for(let i=0;i<n;i++){play(i);a.worldStep({move:(_k,q)=>[q.x,q.y,q.z]});}};
{
 const a=await createSession({solo:true});
 const group=a.territory({x0:-14,z0:-14,x1:14,z1:14});
 const one=a.enlist({group,...open()}),two=a.enlist({group,...open({x:4,z:6,weapon:'wand',health:62,standby:3.6,strafe:-1,speed:1.4,rest:1.65,opening:1.7,power:10,reach:1.5,
  patterns:[{far:4.1,steps:[{fragment:'wand.thunder',mana:10,nature:'conduction'}]}]})});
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

// Mana natures: one action each, shared from the mana paid, only when paid.
{
 const cast=async(id,nature,bodies,{mana,n=110,...over}={})=>{
  const f=get(id),a=await createSession({solo:true}),group=a.territory({x0:100,z0:100,x1:101,z1:101});
  a.command('anchor',0,0,0,0,1);
  const ids=bodies.map(([x,z])=>a.enlist({group,...open({x,z,health:500,...over})}));
  assert.equal(a.command('equip',0,f.weapon,[{...preset(f),manaPerRepeat:mana??f.minMana,manaNature:nature}]),1);
  a.command('action',0,mana===0?1:2);
  const rows=[];world(a,n,()=>rows.push(...a.hits()));rows.push(...a.hits());
  return {a,ids,rows};
 };
 const row=[[0,1.3],[0,3.6],[0,6]],sum=rows=>rows.reduce((n,h)=>n+h.damage,0);
 const plain=await cast('sword.slash','focus',row),alone=await cast('sword.slash','conduction',row.slice(0,1));
 assert.equal(plain.rows.length,1);assert.equal(plain.a.state(0).momentum,8);
 assert.equal(alone.rows[0].damage,plain.rows[0].damage,'A nature must not multiply output');
 const chain=await cast('sword.slash','conduction',row);
 assert.deepEqual(chain.rows.map(h=>[h.target,h.link]),[[chain.ids[0],'none'],[chain.ids[1],'chain'],[chain.ids[2],'chain']]);
 assert(chain.rows[0].damage<plain.rows[0].damage&&chain.rows[2].damage<chain.rows[1].damage);
 // The blow itself lands once; only the mana part travels.
 assert(sum(chain.rows)<plain.rows[0].damage*1.15,'Spread output '+sum(chain.rows)+' of '+plain.rows[0].damage);
 const wave=await cast('sword.slash','burst',[[0,1.3],[.9,2],[-.9,2],[0,6]]);
 assert.deepEqual(wave.rows.map(h=>h.link),['none','wave','wave']);assert.equal(wave.rows[1].damage,wave.rows[2].damage);
 for(const r of [chain,wave,plain])for(const i of r.ids)assert.equal(r.a.state(i).stun,0);
 const bind=await cast('sword.slash','anchor',row.slice(0,1),{n:12});
 assert(bind.a.state(bind.ids[0]).bind>.6);const at=bind.a.state(bind.ids[0]).z;
 world(bind.a,24);assert(Math.abs(bind.a.state(bind.ids[0]).z-at)<.01,'Bound feet moved');
 world(bind.a,60);assert.equal(bind.a.state(bind.ids[0]).bind,0);
 const flow=await cast('sword.slash','circulation',row.slice(0,1),{n:14});
 flow.a.command('wounded',0,50);world(flow.a,180);
 assert(flow.a.state(0).hp>53&&flow.a.state(0).hp<57,'Renewal '+flow.a.state(0).hp);
 const wear=await cast('sword.slash','erosion',row.slice(0,1),{n:14});
 assert(wear.a.state(wear.ids[0]).wear>2.5&&wear.a.state(wear.ids[0]).stun===0);
 const kept=wear.a.save();wear.a.restore(kept);assert.equal(wear.a.save(),kept);
 for(const nature of ['conduction','burst','anchor','erosion','circulation']){
  const free=await cast('sword.slash',nature,row,{mana:0,n:40}).catch(()=>null);
  if(free){assert.equal(free.rows.length,1);const q=free.a.state(free.ids[0]);assert(!q.bind&&!q.wear&&!free.a.state(0).flow);}
 }
}
console.log('PASS six natures: one action each, shared mana, no stun, bounded duration, snapshot');

// Judgement is data: the same body with other wits behaves otherwise.
{
 const field={x0:-50,z0:-50,x1:50,z1:50},still={move:(_i,q)=>[q.x,q.y,q.z]};
 const dodges=async wits=>{
  let n=0;
  for(let k=0;k<12;k++){
   const a=await createSession({solo:true,seed:k+1}),group=a.territory(field);a.command('anchor',0,0,0,0,1);
   const i=a.enlist({group,...open({x:(k%3-1)*.4,z:3.3+(k%4)*.15,fz:-1,health:500,rest:60,opening:60,wits})});
   world(a,20+k);a.command('equip',0,'wand',[preset(get('wand.thunder'))]);a.command('action',0,2);
   let dodged=false;world(a,70,()=>dodged||=a.state(i).dodge>0);n+=dodged;
  }
  return n;
 };
 const dull=await dodges('mindless'),sharp=await dodges({evade:1,reaction:.15});
 assert.equal(dull,0);assert(sharp>=10,'Dodged '+sharp);
 const some=await dodges({evade:.5,reaction:.15});assert(some>0&&some<12,'Half-wits '+some);
 const a=await createSession({solo:true}),group=a.territory(field);
 // An ally's fall makes the other step back; low health makes it run, once.
 const [one,two]=[-1.2,1.2].map(x=>a.enlist({group,...open({x,z:2.4,opening:60,rest:60,wits:{regroup:2,courage:.3}})}));
 world(a,60);a.command('wounded',one,1);a.command('equip',0,'greatsword',[preset(get('greatsword.gspin'))]);
 const from=()=>Math.hypot(a.state(two).x-a.state(0).x,a.state(two).z-a.state(0).z);
 a.command('wounded',two,70);
 a.command('dismiss',one);const three=a.enlist({group,...open({x:0,z:1.2,health:1,opening:60})});a.command('action',0,1);world(a,50);
 assert.equal(a.state(three).hp,0);const near=from();let back=0;world(a,110,()=>{if(MODES[a.state(two).mode]==='regrouping')back=Math.max(back,from());});assert(back>near+.45,'No retreat '+near+' '+back);
 world(a,240);a.command('wounded',two,15);world(a,30);assert.equal(MODES[a.state(two).mode],'fleeing');
 let farthest=0;world(a,300,()=>farthest=Math.max(farthest,from()));assert(farthest>5);world(a,300);assert.notEqual(MODES[a.state(two).mode],'fleeing');
}
{
 // A boss written only as data: an opening rush once, a string, a phase.
 const a=await createSession({solo:true,health:5000}),group=a.territory({x0:-50,z0:-50,x1:50,z1:50});
 const boss=a.enlist({group,...open({x:0,z:4,fz:-1,health:600,mana:200,rest:.6,opening:.2,wits:'boss',patterns:[
  {far:3,once:true,steps:[{fragment:'greatsword.gspin',mana:10,tell:1.5}]},
  {far:1.9,steps:[{fragment:'greatsword.gsweep'},{fragment:'greatsword.gsweep',gap:.1},{fragment:'greatsword.gslam',mana:10,gap:.3}]},
  {far:1.8,health:[0,.5],once:true,steps:[{fragment:'greatsword.gslam',mana:12,tell:2},{fragment:'greatsword.gslam',mana:12,gap:.2,turn:false}]}]})});
 const log=[];let last='';
 const watch=n=>world(a,n,()=>{const q=a.state(boss),key=q.id?a.state(boss).releases+q.id*1e6:'';if(q.id&&q.time<.02&&q.time!==last)log.push(byKey[q.id].id.split('.')[1]);last=q.time;});
 watch(900);assert.deepEqual(log.slice(0,7),['gspin','gsweep','gsweep','gslam','gsweep','gsweep','gslam']);
 // The phase comes next, exactly once, and the ordinary string resumes.
 a.command('wounded',boss,250);const before=log.length;watch(900);const late=log.slice(before).join(' ');
 assert.match(late,/^((gsweep )?gsweep )?(gslam )?gslam gslam gsweep gsweep gslam/,'Phase pattern '+late);
 // Light and heavy reactions do not interrupt it.
 assert.equal(a.state(boss).stage,0);
}
{
 // Unspoken turns: five bodies, budget two; starts are spaced and everyone gets one.
 const a=await createSession({solo:true,health:9000}),group=a.territory({x0:-50,z0:-50,x1:50,z1:50},2);
 const ids=Array.from({length:5},(_,k)=>a.enlist({group,...open({x:(k-2)*1.1,z:4,opening:.1,rest:.8,strafe:k%2?1:-1,patterns:[{far:1.9,steps:[{fragment:'greatsword.gsweep'}]}]})}));
 const turns=new Map(ids.map(i=>[i,0])),starts=[],busy=new Map();let most=0;
 world(a,1800,k=>{
  let n=0;for(const i of ids){const q=a.state(i),on=!!q.id&&q.time<byKey[q.id].end;if(on&&!busy.get(i)){turns.set(i,turns.get(i)+1);starts.push(k);}busy.set(i,on);n+=on;}
  most=Math.max(most,n);
 });
 assert(most<=2,'Simultaneous '+most);assert(Math.min(...turns.values())>=2,'Turns '+[...turns.values()]);
 assert(Math.min(...starts.slice(1).map((k,i)=>k-starts[i]))>=26,'Starts too close');
 // Those waiting stand around, not in a queue.
 const p=a.state(0),angles=ids.map(i=>Math.atan2(a.state(i).x-p.x,a.state(i).z-p.z)).sort((x,y)=>x-y);
 assert(angles.at(-1)-angles[0]>1.8,'Bunched '+angles.map(x=>x.toFixed(2)));
 // An ally on the player's side draws attention and fights by the same rules.
 const side=a.territory({x0:-1e6,z0:-1e6,x1:1e6,z1:1e6},1),ally=a.enlist({team:0,group:side,...open({x:0,z:-2,health:3000,opening:.1,weapon:'sword',wits:'veteran',patterns:[{far:1.6,steps:[{fragment:'sword.slash'}]}]})});
 a.hits();const rows=[];world(a,1500,()=>rows.push(...a.hits()));
 assert(rows.some(h=>h.source===ally&&ids.includes(h.target))&&rows.some(h=>h.target===ally));
 assert(rows.every(h=>(h.source===0||h.source===ally)!==(h.target===0||h.target===ally)),'Friendly fire');
 const saved=a.save();world(a,200);const end=a.save();a.restore(saved);world(a,200);assert.equal(a.save(),end);
}
console.log('PASS wits, dodging, retreat, flight, data-only boss phases, shared turns and allies');

// Residents near a fight: room, return, a guard's help and what is told later.
{
 const residents=[{id:1,name:'가',title:'상인',line:'어서 오세요.'},{id:2,name:'나',title:'목수',line:'나무는 서두르면 갈라져.'},{id:3,name:'다',title:'경비병',line:'표지판을 잘 봐.'},{id:4,name:'라',title:'농부',line:'땅은 정직해.'}];
 const at={1:[3,0,0],2:[0,0,30],3:[60,0,0],4:[2,8,0]};
 const host={targets:()=>residents.map(r=>({id:r.id,kind:4,position:at[r.id],visible:true})),floor:()=>0,
  walker(x,y,z){return {walk(dx,dz,speed){const nx=x+dx*speed/60,nz=z+dz*speed/60;if(!(Math.abs(nx-12.5)<.5&&Math.abs(nz)<1)){x=nx;z=nz;}return [x,y,z,0,0,0,0,0,1,100,0,0,0];},close(){}};}};
 const make=()=>createBystanders({host,residents,ray:()=>1}),you=[0,0,0],fight=[{x:0,y:0,z:0,kind:'fight'}],spar=[{x:0,y:0,z:0,kind:'spar'}];
 const away=b=>Math.hypot(b.x,b.z);
 {
  const p=make();for(let k=0;k<360;k++)p.step(1/60,you,fight);
  assert(away(p.overlay(1))>=14,'Too close '+away(p.overlay(1)));assert.equal(p.overlay(2),null);assert.equal(p.overlay(4),null,'Upstairs');
  assert.deepEqual(p.watchers({x:0,z:0}),[1]);assert.equal(p.near([14,0,0],9),0,'Talk during a fight');
  let joined=false;for(let k=0;k<900&&!joined;k++){p.step(1/60,you,fight);joined=!!p.joining;}
  assert(joined,'The guard never arrived');p.joined();assert(p.overlay(3).hidden);
  p.report({place:'외곽',minute:600,result:'won',seen:[1],helped:3});p.released({x:4,y:0,z:0});
  const kept=JSON.stringify(p.save()),copy=make();copy.restore(JSON.parse(kept));assert.equal(JSON.stringify(copy.save()),kept);
  for(let k=0;k<120;k++)p.step(1/60,you,[]);
  assert.equal(p.near([4,0,0]),3);assert.match(p.remark(3,602),/둘이라/);assert.equal(p.remark(3,602),null,'Told twice');
  assert.match(p.remark(1,610),/아까 싸우는 거 봤어요/);
  assert.equal(p.remark(2,610),null);assert.match(p.remark(2,1500)??'어제 외곽',/어제 외곽/);
  for(let k=0;k<3600;k++)p.step(1/60,you,[]);
  for(const r of residents)assert.equal(p.overlay(r.id),null,'Not home '+r.id);
 }
 {
  // Late: the noise is over before the guard arrives.
  const p=make();for(let k=0;k<120;k++)p.step(1/60,you,fight);
  p.report({place:'외곽',minute:600,result:'won',seen:[],helped:0});
  let seen=false;for(let k=0;k<900&&!seen;k++){p.step(1/60,you,[]);seen=p.near(you,3)===3&&!p.overlay(3).vx;}
  assert(seen);assert.match(p.remark(3,612),/벌써 끝났군/);
 }
 {
  const p=make();for(let k=0;k<600;k++)p.step(1/60,you,spar);
  const d=away(p.overlay(1));assert(d>=5.3&&d<7,'Sparring distance '+d);assert.equal(p.joining,null);
 }
 assert.match(remarkText(residents[0],{minute:100,place:'외곽',result:'lost'},5000),/^얼마 전 외곽에서 쓰러졌다면서요/);
}
console.log('PASS residents make room and return, guards help or come late, talk is remembered once');

// Flow: the string, taking over, tosses and pursuit, answers, full momentum.
{
 const make=async(weapon,foes=[],slots)=>{
  const a=await createSession({solo:true,flow:true}),group=a.territory({x0:100,z0:100,x1:101,z1:101});a.command('anchor',0,0,0,0,1);
  const ids=foes.map(q=>a.enlist({group,...open({x:0,z:1.3,health:400,...q})}));
  if(weapon)assert.equal(a.command('equip',0,weapon,slots??[preset(skills.find(f=>f.weapon===weapon&&f.record))]),1);
  else a.command('unarmed',0);
  return {a,ids,log:[],hits:[]};
 };
 // Mashing plays the whole string, without a gap and without skipping.
 for(const weapon of ['sword','greatsword','bow','wand','hwando',null]){
  const r=await make(weapon,[{z:weapon==='bow'||weapon==='wand'?3:1.3}]),{a}=r;let casts=-1,idle=0,start=0;
  const n=styles[weapon??'none'].string.length;
  for(let k=0;r.log.length<n+1&&k<900;k++){
   if(k%7===0)a.command('action',0,1);
   world(a,1);const q=a.state(0),key=q.link+':'+q.id;
   if(q.id&&key!==casts){casts=key;r.log.push(byKey[q.id].id);if(r.log.length===1)start=k;}
   if(r.log.length&&!q.id)idle++;
   r.hits.push(...a.hits());r.end=k-start;
  }
  assert.deepEqual(r.log.slice(0,n),styles[weapon??'none'].string.map(b=>b.move),String(weapon));assert.equal(idle,0,'Gap in '+weapon);
  assert(r.hits.length>=n-1,weapon+' hits '+r.hits.length);assert(r.end/60<3.2,weapon+' string '+r.end/60);
  // The last blow staggers a grown body; none of them takes it off its feet.
  assert(r.hits.some(h=>h.reaction==='heavy'),'No stagger '+weapon);assert.equal(a.state(r.ids[0]).flung,0,'Thrown by a blade');
  console.log('string',weapon??'none',(r.end/60).toFixed(2)+'s',r.hits.map(h=>h.damage.toFixed(0)).join(' '),'momentum',a.state(0).momentum.toFixed(0));
 }
 {
  // One tap is one blow; the string remembers its place for a moment, also through a dodge and a technique.
  const {a}=await make('sword',[{}]);a.command('action',0,1);world(a,60);assert.equal(a.state(0).id,0);assert.equal(a.state(0).releases,1);
  a.command('action',0,3);world(a,24);a.command('action',0,1);assert.equal(byKey[a.state(0).id].id,'sword.backhand');
  world(a,24);a.command('action',0,2);world(a,20);assert.equal(a.state(0).act,2);
  for(let k=0;k<60&&byKey[a.state(0).id]?.id!=='sword.slash'||a.state(0).act===2;k++){a.command('action',0,1);world(a,1);}
  assert.equal(a.state(0).act,1);world(a,200);a.command('action',0,1);assert.equal(a.state(0).link,1,'The string starts over after a rest');
  // A dodge interrupts a swing at once, a paid technique only after its blow.
  world(a,200);a.command('action',0,1);world(a,3);assert.equal(a.command('action',0,3),0);world(a,60);
  a.command('action',0,2);world(a,3);assert.equal(a.command('action',0,3),6);
 }
 {
  // Small bodies go up and stay up while they are hit; a grown one never
  // leaves the ground for a blade, and a large one for nothing.
  const loft=async (size,grade)=>{
   const {a,ids:[i]}=await make('sword',[{size,grade,scale:1}]);let top=0,mine=0,air=0;
   for(let k=0;k<420;k++){if(k%6===0)a.command('action',0,1);world(a,1);const q=a.state(i);top=Math.max(top,q.lift);mine=Math.max(mine,a.state(0).lift);air+=q.lift>0;}
   const saved=a.save();world(a,40);const end=a.save();a.restore(saved);world(a,40);assert.equal(a.save(),end);
   world(a,400);assert.equal(a.state(i).lift,0);assert.equal(a.state(0).lift,0);return {top,mine,air};
  };
  const light=await loft('small','low'),grown=await loft('human','low'),heavy=await loft('large','low');
  assert.equal(grown.air,0);assert(light.top>.5&&light.top<1.8&&light.air<300,'Height '+light.top);assert(light.mine>.3,'No pursuit '+light.mine);assert(light.air>60);
  assert.equal(heavy.top,0);console.log('toss',light);
 }
 {
  // Reactions follow the share of a body's own health. A large one topples in
  // place once its share is spent, a huge one only loses its balance.
  const bout=async (size,grade,health,over={})=>{
   const {a,ids:[i]}=await make('greatsword',[{size,grade,health,scale:1,...over}]),start=a.state(i).x**2+a.state(i).z**2,rows=[];let top=0,taken=0,last=a.state(i),carried=0;
   for(let k=0;k<2400&&a.state(i).hp>0;k++){
    if(k%6===0)a.command('action',0,1);world(a,1);const q=a.state(i);top=Math.max(top,q.lift);
    if(q.flung>last.flung){const me=a.state(0);assert((q.x-me.x)*q.awayX+(q.z-me.z)*q.awayZ>0,'Fell towards the blow');}
    if(q.hp<last.hp&&last.stage<3){taken+=last.hp-q.hp;if(q.flung>last.flung){rows.push([q.stage,taken/q.hpMax]);taken=0;}}
    if(q.flung&&q.stage===3)carried=Math.max(carried,Math.hypot(q.vx,q.vz));
    if(size==='huge'&&q.hp>0)assert(q.stage<3,'A huge body fell alive');last=q;
   }
   for(let k=0;k<40;k++){world(a,1);top=Math.max(top,a.state(i).lift);}
   assert.equal(a.state(i).hp,0,size);return {rows,top,carried,start};
  };
  const large=await bout('large','rare',600),huge=await bout('huge','legendary',600),small=await bout('small','low',60),grown=await bout('human','low',60);
  assert.equal(large.top,0);assert(large.carried<2,'Carried off '+large.carried);
  assert(large.rows.filter(r=>r[0]===3).length>=1);for(const [stage,share] of large.rows)if(stage===3)assert(share>.3&&share<.65,'Fell after '+share);
  assert.equal(huge.top,0);assert.equal(huge.rows.at(-1)[0],4);assert(small.top>.1);assert.equal(grown.top,0);
  assert.throws(()=>physique({size:'tiny'}),/Unknown size/);assert(physique({size:'large',grade:'low'}).brace>0);assert.equal(physique({size:'large',grade:'rare'}).label,'희귀 · 대형');
  console.log('falls',large.rows.map(r=>r[1].toFixed(2)).join(' '));
 }
 {
  // A thrown body keeps moving in the air at the speed it was given, skids, and
  // knocks over whoever stands behind it. Harder is farther.
  const flight=async mana=>{
   const f=get('greatsword.gspin'),{a,ids:[i,k]}=await make('greatsword',[{health:110},{x:.1,z:2.6,health:200}],[{...preset(f),manaPerRepeat:mana,repeat:1,manaNature:'burst'}]);
   const start=a.state(i).z,air=[];let bowled=false,most=0;a.command('action',0,2);
   for(let n=0;n<260;n++){world(a,1);const s=a.state(i);if(s.lift>.05&&!s.hold)air.push(Math.hypot(s.vx,s.vz));most=Math.max(most,s.z-start);bowled||=a.state(k).stage>=2;}
   assert.equal(a.state(i).vz,0);return {air,most,bowled};
  };
  const strong=await flight(get('greatsword.gspin').maxMana);
  assert(strong.air.length>12&&strong.most>1&&strong.most<4.5,'Flight '+strong.most);assert(strong.bowled,'Nobody was knocked over');
  const free=async mana=>{const f=get('greatsword.gspin'),{a,ids:[i]}=await make('greatsword',[{health:110}],[{...preset(f),manaPerRepeat:mana,repeat:1,manaNature:'burst'}]);const from=a.state(i).z;let last=null;a.command('action',0,2);
   for(let n=0;n<260;n++){world(a,1);const s=a.state(i);if(last&&s.flung===last.flung&&last.lift>.05&&s.lift>.05&&!s.hold&&!last.hold)assert(Math.hypot(s.x-last.x,s.z-last.z)*60>.85*Math.hypot(last.vx,last.vz),'Stopped in the air');last=s;}
   return a.state(i).z-from;};
  const near=await free(get('greatsword.gspin').minMana),wide=await free(get('greatsword.gspin').maxMana);assert(wide>near+.25&&wide<4.5,'Reach '+near+' '+wide);
  console.log('thrown',near.toFixed(1)+' m',wide.toFixed(1)+' m');
 }
 {
  // The drawn body: no joint leaves its own range, nothing sinks into the
  // ground, and it comes to rest within a moment of landing instead of shaking.
  const root=new URL('../../',import.meta.url),read=p=>readFileSync(new URL(p,root)),gz=p=>JSON.parse(gunzipSync(read(p)));
  const T=new Function(read('src/vendor/three-gltf.part.js')+';return three_module_exports;')(),source=gz('assets/models/characters/studio-v1.json.gz');source.lod=gz('assets/models/characters/studio-v1.lod.json.gz');
  const factory=createStudioGeometry(applySharedBody(source,await decodeSharedBody(gz('assets/models/characters/shared-body-v1.json.gz')))),parts=['pelvis','ribcage','head','hand_left','hand_right','forearm_left','forearm_right','shin_left','shin_right','foot_left','foot_right'];
  for(const body of ['female','male'])for(const [along,up,slope,scale,mass] of [[1.6,6.6,0,1,1],[6,4.5,.12,1,1],[8,3.4,-.2,1,1],[1.6,0,0,1.28,2.6],[1.6,0,.15,1.28,2.6]]){
   const actor=createStudioModel(T,factory,normalizeStudioCharacter({body}),{clothing:false,scale});actor.group.updateMatrixWorld(true);
   let hits=0;const ground=(_x,z)=>z*slope,t=createTumble(T,actor,ground,{impact:()=>hits++,random:()=>.4,mass}),at=new T.Vector3();let z=0,lift=up?.02:0,climb=up,speed=along,still=0,before=null,top=0;t.strike([0,up,along],{heading:Math.PI,height:lift});
   for(let n=0;n<150;n++){
    climb-=18/60;lift=Math.max(0,lift+climb/60);if(!lift)climb=0;z+=speed/60;if(!lift)speed=Math.max(0,speed-9/60);
    t.step(1/60,[0,z*slope,z],lift,[0,climb,speed],lift>0);t.write();assert(t.within(),'A joint left its range');top=Math.max(top,t.pitch);
    const now=parts.map(k=>actor.B[k].getWorldPosition(at).toArray());
    if(t.landed){assert(now.every(p=>p.every(Number.isFinite)&&p[1]>ground(0,p[2])-.03),'Under the ground');if(t.landed>.75&&before)still=Math.max(still,...now.map((p,i)=>Math.hypot(p[0]-before[i][0],p[1]-z*slope-before[i][1],p[2]-z-before[i][2])*60));}
    before=now.map(p=>[p[0],p[1]-z*slope,p[2]-z]);
   }
   assert(hits>0&&t.landed>.8&&top>=90,'Never landed');assert(still<.08,'Still moving at '+still.toFixed(2)+' m/s');actor.dispose();
  }
 }
 {
  // A swing begun into an incoming one throws it back; standing still does not.
  const clash=async active=>{
   const a=await createSession({solo:true,flow:true}),group=a.territory({x0:-50,z0:-50,x1:50,z1:50});a.command('anchor',0,0,0,0,1);
   const i=a.enlist({group,...open({x:0,z:1.4,fz:-1,health:400,opening:.2,rest:9,power:20,patterns:[{far:1.9,steps:[{fragment:'greatsword.gsweep'}]}]})});
   a.command('equip',0,'greatsword',[preset(get('greatsword.gsweep'))]);
   const rows=[];let done=false;
   world(a,240,()=>{const q=a.state(i);if(active&&!done&&q.id&&byKey[q.id].release-q.time<.12){a.command('action',0,1);done=true;}rows.push(...a.hits());});
   return {a,i,rows};
  };
  const plain=await clash(false),met=await clash(true);
  {
   // Mashing continues the string but throws nothing back.
   const a=await createSession({solo:true,flow:true}),group=a.territory({x0:-50,z0:-50,x1:50,z1:50});a.command('anchor',0,0,0,0,1);
   a.enlist({group,...open({x:0,z:1.4,fz:-1,health:4000,opening:.2,rest:.4,power:5,size:'huge',grade:'legendary',scale:1,wits:{poise:3},patterns:[{far:1.9,steps:[{fragment:'greatsword.gsweep'}]}]})});
   a.command('equip',0,'greatsword',[preset(get('greatsword.gsweep'))]);let back=0,taken=0,k=0;a.command('action',0,1);
   world(a,900,()=>{if(++k%4===0&&a.state(0).id)a.command('action',0,1);for(const h of a.hits()){back+=h.link==='parry';taken+=h.target===0&&h.damage>0;}});
   assert(back<=1&&taken>3,'Mashing parried '+back+', took '+taken);
  }
  assert(plain.a.state(0).hp<100);assert.equal(met.a.state(0).hp,100);
  const p=met.rows.find(h=>h.link==='parry');assert(p&&p.source===0&&p.damage===0);assert(met.a.state(0).momentum>=20);
  // Projectiles return to their sender.
  const a=await createSession({solo:true,flow:true}),group=a.territory({x0:-50,z0:-50,x1:50,z1:50});a.command('anchor',0,0,0,0,1);
  const i=a.enlist({group,...open({x:0,z:4.5,fz:-1,health:400,opening:.2,rest:9,weapon:'bow',patterns:[{far:8,steps:[{fragment:'bow.shot'}]}]})});
  a.command('equip',0,'sword',[preset(get('sword.slash'))]);const rows=[];
  world(a,240,()=>{if(a.projectiles&&!a.state(0).id&&!rows.length)a.command('action',0,1);rows.push(...a.hits());});
  assert(rows.some(h=>h.link==='reflect'));assert(rows.some(h=>h.source===0&&h.target===i&&h.damage>0));assert.equal(a.state(0).hp,100);
 }
 {
  // A perfect dodge slows only the others and turns the next tap into an answer.
  const {a,ids:[i]}=await make('sword',[{z:3}]);
  a.command('wounded',0,60);const base=a.save(),q=JSON.parse(base);assert.equal(q.version,10);
  const b=await createSession({solo:true,flow:true}),group=b.territory({x0:-50,z0:-50,x1:50,z1:50});b.command('anchor',0,0,0,0,1);
  const j=b.enlist({group,...open({x:0,z:1.4,fz:-1,health:400,opening:.2,rest:2,power:20,patterns:[{far:1.9,steps:[{fragment:'greatsword.gsweep'}]}]})});
  b.command('equip',0,'sword',[preset(get('sword.slash'))]);let dodged=false,answer=null;
  world(b,200,()=>{
   const e=b.state(j),s=b.state(0);
   if(!dodged&&e.id&&byKey[e.id].release-e.time<.05){b.command('steer',0,1,0);b.command('action',0,3);b.command('steer',0,0,0);dodged=true;}
   if(s.answer>0&&!s.dodge&&!answer){b.command('action',0,1);answer=byKey[b.state(0).id]?.id;}
  });
  assert.equal(answer,'sword.dash');assert.equal(b.state(0).hp,100);
  // Dodging past the attacker still answers the attacker.
  const c=await createSession({solo:true,flow:true}),area=c.territory({x0:-50,z0:-50,x1:50,z1:50});c.command('anchor',0,0,0,0,1);
  const k=c.enlist({group:area,...open({x:0,z:1.4,fz:-1,health:400,opening:.2,rest:2,power:20,patterns:[{far:1.9,steps:[{fragment:'greatsword.gsweep'}]}]})});
  c.command('equip',0,'sword',[preset(get('sword.slash'))]);let through=false,struck=0;
  world(c,200,()=>{
   const e=c.state(k),s=c.state(0);
   if(!through&&e.id&&byKey[e.id].release-e.time<.05){c.command('action',0,3);through=true;}
   if(s.answer>0&&!s.dodge)c.command('action',0,1);
   struck+=c.hits().filter(h=>h.source===0&&h.damage>0).length;
  });
  assert(through&&struck>0,'The answer missed');
 }
 {
  // Full momentum starts by itself, holds five seconds, cows the lesser and is then spent.
  const a=await createSession({solo:true,flow:true}),group=a.territory({x0:-50,z0:-50,x1:50,z1:50},3);a.command('anchor',0,0,0,0,1);
  const small=a.enlist({group,...open({x:1.2,z:1.4,fz:-1,health:900,opening:90})}),great=a.enlist({group,...open({x:-1.2,z:1.4,fz:-1,health:3000,opening:90,wits:'boss'})});
  a.command('equip',0,'sword',[preset(get('sword.slash'))]);let on=0,most=0,k=0;
  for(;k<2400&&!on;k++){if(k%6===0)a.command('action',0,1);world(a,1);on=a.state(0).surge;}
  assert(k<2000,"Momentum "+a.state(0).momentum+" hp "+a.state(0).hp+" hits "+a.state(0).hits);assert(a.state(small).stage>=2);assert.equal(a.state(great).stage,0);
  const kept=a.save();a.restore(kept);assert.equal(a.save(),kept);
  let ticks=0;for(;a.state(0).surge>0&&ticks<900;ticks++){world(a,1);most=Math.max(most,Math.hypot(a.state(small).x,a.state(small).z));}
  assert(Math.abs(ticks-300)<=12,'Surge '+ticks);assert.equal(a.state(0).momentum,0);assert(most>2.4,'Not cowed '+most);
  console.log('full momentum after',(k/60).toFixed(1)+'s of string');
 }
 {
  // The user's rhythm. Totals never change; a gathered blow is not interrupted.
  const run=async(over,repeat=1,f='sword.slash')=>{
   const x=get(f),{a}=await make('sword',[{health:900}],[{...preset(x),manaPerRepeat:8,repeat,...over}]);a.command('action',0,2);const mp=a.state(0).mp;let end=0;const hits=[];
   for(let k=0;k<400;k++){world(a,1);hits.push(...a.hits());if(!end&&!a.state(0).id)end=k;}
   return {end,hits,mp};
  };
  const steady=await run({}),quick=await run({tempo:'quick'}),gathered=await run({tempo:'gathered'});
  assert(quick.end<steady.end*.8&&gathered.end>steady.end+20);assert(quick.hits[0].damage<steady.hits[0].damage&&gathered.hits[0].damage>steady.hits[0].damage*1.4);
  assert.equal(gathered.hits[0].reaction,'heavy');
  const even=await run({},3),last=await run({focused:true},3);
  assert.equal(even.mp,last.mp);assert.deepEqual(even.hits.map(h=>h.paid),[8,8,8]);assert.deepEqual(last.hits.map(h=>h.paid),[4,4,16]);
  const {a}=await make('sword',[],[{...preset(get('sword.slash')),manaPerRepeat:8,repeat:3,focused:true}]);
  a.command('action',0,2);assert.equal(a.state(0).mp,76);world(a,3);a.command('stun',0,.1);assert.equal(a.state(0).mp,100);
  a.command('anchor',0,0,0,0,1);world(a,30);a.command('action',0,2);world(a,14);assert.equal(a.state(0).releases,1);a.command('stun',0,.1);assert.equal(a.state(0).mp,96);
 }
 {
  // A dive waits for the ground, then lands its blow.
  const {a}=await make('greatsword',[{}]);a.command('grounded',0,false);assert.equal(a.command('action',0,5),0);world(a,60);assert.equal(a.state(0).releases,0);
  a.command('grounded',0,true);world(a,14);assert.equal(a.state(0).releases,1);
  const b=(await make('bow')).a;b.command('grounded',0,false);assert.equal(b.command('action',0,5),3);
 }
 {
  // Only an explosion throws a grown body, and hardly above the waist.
  const blow=async (weapon,id,mana,nature)=>{
   const {a,ids:[i]}=await make(weapon,[{health:70}],[{...preset(get(id)),manaPerRepeat:mana,repeat:1,...(nature?{manaNature:nature}:{})}]);const from=a.state(i);let top=0;a.command('action',0,2);
   world(a,200,()=>top=Math.max(top,a.state(i).lift));const q=a.state(i);return {top,far:Math.hypot(q.x-from.x,q.z-from.z),flung:q.flung};
  };
  for(const [w,id,mana] of [['sword','sword.cleave',30],['sword','sword.dash',32],['greatsword','greatsword.gspin',35],['bow','bow.pierce',28]]){const r=await blow(w,id,mana,'focus');assert.equal(r.top,0,id);assert(r.far<1.7,id+' '+r.far);}
  for(const [w,id,mana,nature] of [['wand','wand.nova',45],['greatsword','greatsword.gslam',45],['sword','sword.cleave',24,'burst']]){const r=await blow(w,id,mana,nature);assert(r.flung&&r.top>.12&&r.top<1.1,id+' '+r.top);assert(r.far<4.5,id+' '+r.far);}
 }
 {
  // The weapon in the way: light blows are caught, wear the guard down and tear
  // it open; explosions go through; nobody guards its back.
  const wits={guard:1,stance:1,riposte:0,nerve:0},face=async (foe,slots,weapon='sword')=>{const r=await make(weapon,[{fz:-1,rest:60,opening:60,wits,...foe}],slots);const g=r.a.territory({x0:-50,z0:-50,x1:50,z1:50});r.a.command('dismiss',r.ids[0]);r.i=r.a.enlist({group:g,...open({x:0,z:1.3,fz:-1,health:400,rest:60,opening:60,wits,...foe})});world(r.a,20);return r;};
  const {a,i}=await face({});const rows=[];let least=9;
  world(a,240,k=>{if(k%6===0)a.command('action',0,1);rows.push(...a.hits());});
  const links=rows.filter(h=>h.target===i).map(h=>h.link),first=links.indexOf('shatter');
  assert(links.filter(l=>l==='block').length>=2&&first>1&&first<8,'Guard '+links);
  assert(rows.filter(h=>h.link==='block').every(h=>h.damage<3));assert(rows.find(h=>h.link==='shatter').reaction==='heavy');
  const kept=a.save();world(a,90);const end=a.save();a.restore(kept);world(a,90);assert.equal(a.save(),end);
  const nova=await face({},[{...preset(get('wand.nova'))}],'wand'),through=[];nova.a.command('action',0,2);world(nova.a,80,()=>through.push(...nova.a.hits()));
  assert(through.some(h=>h.target===nova.i&&h.damage>10&&h.link==='none'),'An explosion was parried');
  // Without the trait nothing is caught, and a mindless body still falls to a string.
  const plain=await face({wits:'mindless'}),free=[];world(plain.a,120,k=>{if(k%6===0)plain.a.command('action',0,1);free.push(...plain.a.hits());});assert(free.every(h=>h.link==='none'));
  // Answers and breaking away: whoever only hammers is hit back.
  const back=async (w,style)=>{let hurt=0,away=0;for(let s=1;s<=6;s++){const a=await createSession({solo:true,flow:true,seed:s*31}),g=a.territory({x0:-50,z0:-50,x1:50,z1:50});a.command('anchor',0,0,0,0,1);a.command('equip',0,'sword',[preset(get('sword.slash'))]);
    const i=a.enlist({group:g,...open({x:0,z:1.4,fz:-1,health:260,weapon:'sword',power:9,reach:1.4,rest:1,opening:.4,wits:w,patterns:[{far:1.5,steps:[{fragment:'sword.slash',tell:1.2}]}]})});world(a,480,k=>{if(k%8===0)a.command('action',0,1);away+=a.state(i).dodge>0;});hurt+=100-a.state(0).hp;}return {hurt,away};};
  const keen=await back('soldier');assert(keen.hurt>60&&keen.hurt<400,'Hammering costs '+keen.hurt);assert(keen.away>0,'Never breaks away');
  console.log('guard',links.slice(0,8).join(' '),'hammering costs',(keen.hurt/6).toFixed(0),'of 100');
 }
 {
  // A fight is followed beyond its ground while it is close, and then let go.
  const a=await createSession({solo:true,flow:true}),g=a.territory({x0:-6,z0:-6,x1:6,z1:6},2,20);a.command('anchor',0,0,4,0,1);
  const i=a.enlist({group:g,...open({x:0,z:0,health:400,opening:60})});let x=4;
  a.worldStep({move:(k,q)=>k?[q.x,0,q.z]:[0,0,x]});world(a,30);
  for(let n=0;n<480;n++){x+=1.6/60;a.worldStep({move:(k,q)=>k?[q.x,0,q.z]:[0,0,x]});}
  assert(x>16&&a.engaged(g)&&a.state(i).z>9,'Let go at the line '+a.state(i).z);
  for(let n=0;n<360;n++){x+=9/60;a.worldStep({move:(k,q)=>k?[q.x,0,q.z]:[0,0,x]});}
  assert(!a.engaged(g));for(let n=0;n<1500;n++)a.worldStep({move:(k,q)=>k?[q.x,0,q.z]:[0,0,x]});assert(Math.hypot(a.state(i).x,a.state(i).z)<.5,'Not home');
 }
 {
  // One shot, then loading: by itself, slower on the move, a step lost to a hit.
  const {a}=await make('jochong',[{z:6}]),load=()=>a.state(0).load,shoot=()=>{assert.equal(a.command('action',0,1),0);world(a,60);assert(load()<.35);};
  shoot();assert.equal(a.hits().filter(h=>h.stage).length,1,'The ball missed');
  while(a.state(0).id)world(a,1);assert.equal(a.command('action',0,1),7,'Fired without loading');assert(!a.state(0).id);
  const wait=(x=0)=>{let n=0;while(load()<1&&n<900){a.command('steer',0,x,0);world(a,1);n++;}return n/60;};
  const still=wait();shoot();while(a.state(0).id)world(a,1);const moving=wait(1);assert(still>1.8&&still<2.7&&moving>still*1.6,still+' '+moving);
  a.command('steer',0,0,0);shoot();while(a.state(0).id)world(a,1);while(load()<.9)world(a,1);
  const kept=a.save();a.restore(kept);assert(load()>=.9&&load()<1);
 }
 {
  // Close up and empty, the butt answers; a technique needs no ball.
  const {a}=await make('jochong',[{z:1.3}],[preset(get('jochong.jscatter'))]);a.command('action',0,1);while(a.state(0).id)world(a,1);a.hits();
  assert.equal(a.command('action',0,1),0);assert.equal(byKey[a.state(0).id].id,'jochong.jbash');world(a,24);assert(a.hits().some(h=>h.skill.id==='jochong.jbash'));
  while(a.state(0).id)world(a,1);assert.equal(a.command('action',0,2),0);assert.equal(byKey[a.state(0).id].id,'jochong.jscatter');
 }
 {
  // A raised blade stops a blade, not a ball. An opponent has to load as well.
  for(const [weapon,through] of [['sword',false],['jochong',true]]){
   const {a,ids:[i]}=await make(weapon,[{z:weapon==='sword'?1.3:3,weapon:'hwando',fz:-1,health:400,opening:60,rest:60,wits:{guard:1,stance:9,reaction:.05},patterns:[{far:1.6,steps:[{fragment:'hwando.hdraw'}]}]}]);
   world(a,30);let block=0,full=0;for(let k=0;k<200;k++){if(k%40===0)a.command('action',0,1);world(a,1);for(const h of a.hits())if(h.target===i){block+=h.link==='block';full+=h.link==='none'&&h.damage>0;}}
   if(through)assert(full>0&&!block,'Parried a ball');else assert(block>0,'Never guarded');
  }
  const a=await createSession({solo:true,flow:true}),g=a.territory({x0:-30,z0:-30,x1:30,z1:30});a.command('anchor',0,0,0,0,1);a.command('vital',0,{healthRate:900,healthWait:0});
  const i=a.enlist({group:g,weapon:'jochong',x:0,y:0,z:7,fz:-1,health:80,speed:2,rest:.2,standby:6,power:8,wits:{},patterns:[{near:2,far:10,steps:[{fragment:'jochong.jfire',tell:1.5}]}]});
  const at=[];let n=0;for(let k=0;k<60*14;k++){world(a,1);const q=a.state(i);if(q.releases>n){n=q.releases;at.push(k/60);}}
  assert(at.length>=2&&at.slice(1).every((t,k)=>t-at[k]>2.6),'Shots '+at);
 }
 // What belongs to the scabbard starts and ends in it.
 for(const [id,t] of [['claude.combat.hdraw',0],['claude.combat.hpass',0],['claude.stance.hwando-sheathe',1.45],['claude.combat.hflash',.5],['claude.combat.hflash',2.3]]){
  const r=records.get(id),sheathed=records.get('claude.stance.hwando').keys[0].rh,rh=createReferenceSampler(r)(t).rh;
  // The scabbard slides a little in the belt to meet the hand; it does not turn to it.
  assert(Math.hypot(...rh.slice(0,3).map((v,k)=>v-sheathed[k]))<.05&&Math.hypot(...rh.slice(3,6).map((v,k)=>v-sheathed[k+3]))<.12,id+' leaves the scabbard at '+t+' '+rh.map((v,k)=>(v-sheathed[k]).toFixed(3)));
 }
}
console.log('PASS strings, early presses, taking over, tosses, pursuit, parry, reflection, answers, full momentum, own rhythm, dive, guard, explosions, leash, shots and loading, scabbard');

await import('./battle.mjs');
await import('./eastern-arms.mjs');

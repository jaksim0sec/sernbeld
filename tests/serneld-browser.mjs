import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {completeCharacterCreation} from './character-start.mjs';

const port=8897,url='http://127.0.0.1:'+port+'/',output=process.env.SERNELD_CAPTURE_DIR;
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<100;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(resolve=>setTimeout(resolve,60));}
 browser=await chromium.launch({headless:true,executablePath:process.env.SERNELD_CHROMIUM,
  args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:960,height:540},isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(url);
 await page.waitForFunction(()=>!!window.__dev?.serneld,undefined,{timeout:120000});
 await completeCharacterCreation(page);
 for(let i=0;i<6&&await page.locator('#intro').isVisible();i++)await page.locator('#intro').tap();
 await page.locator('#intro').waitFor({state:'hidden'});
 if(output)await mkdir(output,{recursive:true});
 const start=await page.evaluate(async()=>{
  const d=__dev;d.renderer.setAnimationLoop(null);d.graphics.set('low');
  document.getElementById('toast').classList.remove('show');
  window.serneldFixture={
   d,unit:id=>d.serneld.units.get('serneld:'+id),r:d.combat.resolver,
   move(x,z,yaw=0){d.player.teleport(x,z,yaw,0,12);},
   run(seconds,dt=1/30){
    const pos=d.player.pos;
    for(let t=0;t<seconds;t+=dt){d.serneld.update(dt,t,{id:'player',x:pos.x,y:pos.y,z:pos.z});d.combat.update(dt);}
   },
   hit(id,power=250){
    const b=this.unit(id).combat.body(),c=this.r.begin({sourceId:'player',damage:power});
    return this.r.segment(c,{x:b.x-.6,y:b.y+.65,z:b.z},{x:b.x+.6,y:b.y+.65,z:b.z},.01)?.hit??null;
   },
   interact(x,z,pattern){
    this.move(x,z);d.explore.update();
    const c=d.explore.candidate;if(!c||!pattern.test(c.label))return {label:c?.label??null,pos:d.player.pos.toArray()};
    d.explore.interact();return true;
   },
   frame(){d.frame(performance.now()+100);}
  };
  const f=window.serneldFixture;
  d.clock.hour=13;d.clock.apply();f.move(12,-30);f.run(.15);
  const dormant=f.unit('scout-a').mode;
  f.move(11,-32.2,0);f.run(.13);const waking=f.unit('scout-a').mode;
  d.clock.hour=20;d.clock.apply();f.move(11,-33.65);
  const hp=d.combat.hp,events=[];
  const off=d.events.on('combat.hit',event=>events.push(event));
  f.run(2.35);off();
  const scoutHit=events.some(e=>e.sourceId==='serneld:scout-a'&&e.targetId==='player');
  f.move(13,-29.8);f.frame();
  const assets=await Promise.all(d.entities.list({kind:'skeleton'}).map(async e=>{
   const a=[...d.serneld.units.values()].find(a=>a.profile.id===e.id);
   return [e.id,await a.equipment.userData.assetReady,a.combat.body().y];
  }));
  const scout=f.unit('scout-a'),startZ=scout.combat.body().z;
  f.move(0,4);d.clock.hour=22;f.run(2.8);
  const marched=scout.combat.body().z>startZ+1;
  d.clock.hour=20;
  f.move(13,-29.8);f.frame();
  return {dormant,waking,damage:hp-d.combat.hp,scoutHit,marched,assets,units:d.serneld.units.size};
 });
 assert.equal(start.dormant,'dormant');assert.equal(start.waking,'rising');
 assert(start.scoutHit&&start.damage>0&&start.marched,JSON.stringify(start));
 assert.equal(start.units,9);
 assert(start.assets.every(([,ready,y])=>ready&&Math.abs(y-12)<.025),JSON.stringify(start.assets));
 if(output)await page.screenshot({path:output+'/field.png'});
 console.log('PASS live field ambush, night patrol and reference weapon loads',JSON.stringify(start));

 const trials=await page.evaluate(async()=>{
  const f=window.serneldFixture,{d}=f;
  d.player.stats.reset();
  // Focus the front scout and play a real player spell using a registered item.
  f.unit('scout-a').start();f.move(11,-32.4,0);f.hit('scout-a');f.run(1.65);
  const victim=f.unit('scout-a'),dead=!victim.combat.alive();
  const b=victim.combat.body();
  f.move(b.x,b.z+2.0);
  for(const side of ['left','right']){const e=d.inventory.equipped(side);if(e)d.combat.unequip(e.definitionId);}
  const book='skeleton_king_open_grimoire';
  d.inventory.add(book,1);const equip=d.inventory.equipDefinition(book,'right');
  await d.skills.loadAuthored();
  let elapsed=performance.now();
  for(let i=0;i<5;i++)d.frame(elapsed+=32);
  const result=d.skills.start({discipline:'physical',manaInjection:10,
   actions:[{action:'wand.reassemble',share:100,repeat:1,speed:1,power:1,manaNature:'circulation'}]});
  const events=[];
  const off1=d.events.on('combat.reanimate',event=>events.push(event));
  const off2=d.events.on('combat.hit',event=>events.push(event));
  for(let i=0;i<55;i++){const dt=1/30;d.combat.update(dt);d.avatars.update(dt,i*dt,d.combat);}
  const raised=victim.combat.team;
  const enemies=[f.unit('scout-b'),f.unit('scout-c')];
  // Start the reciprocal fixture near the archer, outside the swordsman's
  // opening range, and withdraw the player so both sides must pick entities.
  const archer=enemies[1].combat.body();
  victim.actor.group.position.set(archer.x+.98,archer.y,archer.z-.15);
  f.move(13,-20);
  const trace=[];
  for(let i=0;i<6;i++){
   f.run(1);
   trace.push([victim,...enemies].map(a=>({id:a.profile.id,mode:a.mode,b:a.combat.body(),hp:a.combat.health(),near:f.r.nearby(a.profile.id,a.combat.body(),10).map(x=>[x.id,x.distance]),ready:a.attackReady(enemies[0].combat.body())})));
  }
  off1();off2();
  const fight=events.some(e=>e.sourceId?.startsWith('serneld:')&&e.targetId?.startsWith('serneld:'));
  const allyAttack=events.some(e=>e.sourceId===victim.profile.id&&e.targetId?.startsWith('serneld:'));
  return {dead,equip,result,raised,fight,allyAttack,trace,events:events.map(e=>[e.sourceId,e.targetId,e.damage??e.team]),assetState:d.avatars.equipment?.right?.userData.assetState,otherHp:enemies.map(e=>e.combat.health())};
 });
 assert(trials.dead&&trials.equip.ok&&trials.result.ok&&trials.raised==='player'&&trials.fight&&trials.allyAttack,JSON.stringify(trials));
 console.log('PASS paid grimoire cast and autonomous entity-to-entity combat',JSON.stringify(trials.events));

 const cave=await page.evaluate(()=>{
  const f=window.serneldFixture,{d}=f;
  const book=f.interact(15,-42.7,/율법/);d.ui.closeSpeech();
  const bracket=f.interact(48.55,-35.8,/북쪽 마력 화로/);
  const guarded=f.hit('warden')===null;
  const second=f.interact(48.55,-30.35,/남쪽 마력 화로/);
  const defeat=f.hit('warden');
  f.run(1.6);
  const remains=f.unit('warden').combat.body();
  const loot=f.interact(remains.x-.85,remains.z,/침묵의 문지기의 유류품/);
  const recovered=d.inventory.count('serneld_core')===2&&d.inventory.count('serneld_banner')===1;
  const journal=f.interact(48,-33.4,/찢어진 수기/);d.ui.closeSpeech();
  const throne=f.interact(56.1,-35.65,/왕좌의 기록/);d.ui.closeSpeech();
  f.move(45,-33,-Math.PI/2);f.frame();
  return {book,journal,throne,bracket,second,guarded,loot,recovered,defeat:!!defeat?.defeated,gate:d.serneld.state.wardenDefeated};
 });
 assert(Object.values(cave).every(v=>v===true),JSON.stringify(cave));
 if(output)await page.screenshot({path:output+'/cave.png'});
 console.log('PASS cave traversal prompts, all three records, ward immunity and dual braziers',JSON.stringify(cave));

 if(output){
  await page.evaluate(()=>{
   const f=window.serneldFixture,{d}=f;
   f.interact(59,-33,/지하 성소/);f.move(-145,-34,Math.PI/2);
   f.run(.12);f.frame();
  });
  await page.screenshot({path:output+'/sanctuary-linked.png'});
  await page.evaluate(()=>{const f=window.serneldFixture;f.interact(-138,-34,/동굴로 돌아가기/);});
 }
 const finale=await page.evaluate(async()=>{
  const f=window.serneldFixture,{d}=f;
  d.player.stats.reset();
  const entered=f.interact(59,-33,/지하 성소/);
  const phase1={inside:d.serneld.inside,scope:d.entities.get('player')?.region,kingBlocked:f.hit('king')===null};
  const guard=f.unit('guard'),king=f.unit('king');
  const first=f.hit('guard',500);
  f.move(-140,-34,Math.PI/2);f.run(3.12);const revived=guard.combat.alive();
  f.frame();
  const b=king.combat.body();f.move(b.x+4.3,b.z,Math.PI/2);
  const spell=d.skills.start({discipline:'physical',manaInjection:16,actions:[{action:'wand.bloomcast',share:100,repeat:1,speed:1,power:1,manaNature:'conduction'}]});
  const until=performance.now();
  for(let i=0;i<70;i++){d.combat.update(1/30);d.avatars.update(1/30,(until+i*33)/1000,d.combat);}
  const shield=d.serneld.state.sealBroken;
  const kingHit=f.hit('king');
  const linkedOff=d.serneld.state.kingDown;
  f.run(.9);
  const finisher=f.hit('guard');
  f.run(3.25);
  const stayedDown=!guard.combat.alive();
  f.move(-140,-34,Math.PI/2);f.frame();
  return {entered,phase1,guardReduction:first?.absorbed,revived,spell,shield,kingDown:!!kingHit?.defeated,linkedOff,
   guardDown:!!finisher?.defeated,stayedDown,epilogue:d.serneld.state.isKingDefeated,
   recordCount:d.serneld.state.books.length,trade:d.folk.list.find(n=>n.def.role==='vendor').def.day.some(day=>day[1]==='northTrade')};
 });
 assert.equal(finale.entered,true,JSON.stringify(finale));
 assert.deepEqual(finale.phase1,{inside:true,scope:'serneld-sanctuary',kingBlocked:true});
 assert(finale.guardReduction>0&&finale.revived&&finale.spell.ok&&finale.shield&&finale.kingDown&&finale.linkedOff&&finale.guardDown&&finale.stayedDown&&finale.epilogue&&finale.trade&&finale.recordCount===3,JSON.stringify(finale));
 if(output)await page.screenshot({path:output+'/sanctuary.png'});
 console.log('PASS isolated sanctuary, linked phase, magic circuit seal, final duel and trade schedule',JSON.stringify(finale));

 const exit=await page.evaluate(()=>{
  const f=window.serneldFixture,{d}=f;
  const left=f.interact(-138.1,-34,/동굴로 돌아가기/);
  return {left,inside:d.serneld.inside,scope:d.entities.get('player')?.region,
   chamber:d.entities.get('serneld:king')};
 });
 assert.deepEqual(exit,{left:true,inside:false,scope:'sernbeld-starter',chamber:null});
 await page.reload();
 await page.waitForFunction(()=>!!window.__dev?.serneld,undefined,{timeout:120000});
 assert(await page.evaluate(()=>__dev.serneld.state.isKingDefeated&&__dev.serneld.state.wardenDefeated&&!__dev.serneld.inside&&!__dev.entities.get('serneld:king')));
 assert.deepEqual(errors,[]);
 console.log('PASS sanctuary exit and saved post-liberation world reload');
}finally{await browser?.close();server.kill();}

import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {completeCharacterCreation} from './character-start.mjs';

const port=Number(process.env.SERNELD_PORT??8897),url='http://127.0.0.1:'+port+'/',output=process.env.SERNELD_CAPTURE_DIR;
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<100;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(resolve=>setTimeout(resolve,60));}
 browser=await chromium.launch({headless:true,executablePath:process.env.SERNELD_CHROMIUM,
  args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:960,height:540},isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',m=>{if(m.type()==='error'&&/THREE.WebGLProgram|Shader Error/.test(m.text()))errors.push(m.text());});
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
   hit(id,power=250,flank=false){
    const a=this.unit(id),b=a.combat.body(),c=this.r.begin({sourceId:'player',damage:power});
    const yaw=a.actor.group.rotation.y+(flank?Math.PI:0),x=Math.sin(yaw)*.75,z=Math.cos(yaw)*.75;
    return this.r.segment(c,{x:b.x+x,y:b.y+.65,z:b.z+z},{x:b.x-x,y:b.y+.65,z:b.z-z},.01)?.hit??null;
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
   const ready=await a.equipment.userData.assetReady;
   let bones=0,convertedBones=0,parts=0,convertedParts=0;
   a.actor.group.traverse(o=>{if(o.isMesh&&o.material?.name==='Bone vertex color'){
    bones++;if(o.material.userData.worldAssetMaterial)convertedBones++;
   }});
   a.equipment.traverse(o=>{if(o.isMesh&&(o!==a.equipment||a.profile.body==='warden')){
    for(const m of [o.material].flat()){parts++;if(m.userData.worldAssetMaterial||a.profile.body==='warden'&&m.vertexColors)convertedParts++;}
   }});
   return [e.id,ready,a.combat.body().y,bones,convertedBones,parts,convertedParts];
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
 assert.equal(start.units,13);
 assert(start.assets.every(([,ready,y,b,c,p,q])=>ready&&Math.abs(y-12)<.025&&b>0&&b===c&&p>0&&p===q),JSON.stringify(start.assets));
 if(output)await page.screenshot({path:output+'/field.png'});
 console.log('PASS live field ambush, night patrol and reference weapon loads',JSON.stringify(start));

 const habitat=await page.evaluate(async()=>{
  const {serneldHabitats,habitatStations}=await import('/src/core/serneld-layout.js');
  const f=window.serneldFixture,{d}=f;
  const distance=(body,spot)=>Math.hypot(body.x-spot.x,body.z-spot.z);
  // Leave room to observe the work cycle before entering the local threat radius.
  f.move(-19,-27);d.clock.hour=9;f.run(12);
  const visits=serneldHabitats.flatMap(site=>{
   const work=habitatStations(site);
   return [...d.serneld.units.values()].filter(a=>a.profile.squad===site.id).map(a=>({
    id:a.profile.id,duty:a.actor.habitatDuty,idle:a.mode==='idle',atStation:!!work[a.actor.habitatDuty]&&distance(a.combat.body(),work[a.actor.habitatDuty])<.19
   }));
  });
  const west=f.unit('west-shrine-a'),home=west.combat.body();
  f.move(home.x,home.z+1.85);f.run(.7);
  const interrupted=west.mode==='pursuit'||west.mode==='guard'||!!west.casting;
  f.move(-19,-27);d.clock.hour=15;f.run(12);
  const rest=habitatStations(serneldHabitats[1]).rest;
  const changed=west.actor.habitatDuty==='rest'&&west.mode==='idle'&&distance(west.combat.body(),rest)<.19;
  d.clock.hour=20;d.clock.apply();
  return {visits,interrupted,changed};
 });
 assert.equal(habitat.visits.length,7);
 assert(habitat.visits.every(v=>v.idle&&v.atStation)&&habitat.interrupted&&habitat.changed,JSON.stringify(habitat));
 console.log('PASS seven residents walk to habitat stations, respond to intrusion and resume the next shift');

 const trials=await page.evaluate(async()=>{
  const f=window.serneldFixture,{d}=f;
  d.player.stats.reset();
  // Focus the front scout and play a real player spell using a registered item.
  const victim=f.unit('scout-a'),owner='creature:'+victim.profile.id;
  victim.start();f.move(11,-32.4,0);
  const weapon=d.inventory.equipped('right',owner),before=victim.combat.body();
  f.hit('scout-a');f.run(1.65);
  const dead=!victim.combat.alive();
  const loose=d.inventory.nearbyDrops(d.region.id,before,2).find(drop=>drop.recordId===weapon.id);
  const unarmed=loose&&victim.equipmentId===null&&!d.inventory.equipped('right',owner);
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
  // Let the unarmed ally recover the same sword record before testing offense.
  victim.actor.group.position.set(loose.point.x+.6,loose.point.y,loose.point.z);
  f.move(13,-20);f.run(1.25);
  const rearmed=d.inventory.equipped('right',owner)?.id===weapon.id&&victim.equipmentId===weapon.definitionId;
  const enemies=[f.unit('camp-c')];
  const mage=enemies[0];mage.start();
  // Leave combat to AI once the two entities are in melee range. The ally
  // belongs to the outer patrol and must acquire a target from another squad.
  mage.actor.group.position.set(27,12,-34);
  victim.actor.group.position.set(27,12,-32.8);
  f.move(27,-22);
  const trace=[];
  for(let i=0;i<5;i++){
   f.run(1);
   trace.push([victim,mage].map(a=>({id:a.profile.id,mode:a.mode,hp:a.combat.health()})));
  }
  off1();off2();
  const fight=events.some(e=>e.sourceId?.startsWith('serneld:')&&e.targetId?.startsWith('serneld:'));
  const allyAttack=events.some(e=>e.sourceId===victim.profile.id&&e.targetId?.startsWith('serneld:'));
  return {dead,unarmed,rearmed,equip,result,raised,fight,allyAttack,trace,events:events.map(e=>[e.sourceId,e.targetId,e.damage??e.team]),assetState:d.avatars.equipment?.right?.userData.assetState,otherHp:enemies.map(e=>e.combat.health())};
 });
 assert(trials.dead&&trials.unarmed&&trials.rearmed&&trials.equip.ok&&trials.result.ok&&trials.raised==='player'&&trials.fight&&trials.allyAttack,JSON.stringify(trials));
 console.log('PASS paid grimoire cast, same-record scavenging and autonomous entity combat',JSON.stringify(trials.events));

 const cave=await page.evaluate(()=>{
  const f=window.serneldFixture,{d}=f;
  const book=f.interact(15,-42.7,/율법/);d.ui.closeSpeech();
  const gateRay=()=>d.placements.ray({x:56.7,y:13.36,z:-33},{x:1,y:0,z:0},2.5);
  const gateBlocks=gateRay()<2.4;
  const bracket=f.interact(48.55,-35.8,/북쪽 마력 화로/);
  const guarded=f.hit('warden')===null&&f.hit('warden',1,true)?.damage>0;
  const second=f.interact(48.55,-30.35,/남쪽 마력 화로/);
  const defeat=f.hit('warden');
  f.run(1.6);
  const remains=f.unit('warden').combat.body();
  let loot=f.interact(remains.x-.85,remains.z,/침묵의 문지기의 유류품/);
  if(loot?.label==='세르넬드 보수검'){
   f.interact(remains.x-.85,remains.z,/세르넬드 보수검/);
   loot=f.interact(remains.x-.85,remains.z,/침묵의 문지기의 유류품/);
  }
  const recovered=d.inventory.count('serneld_core')===2&&d.inventory.count('serneld_banner')===1;
  const journal=f.interact(48,-33.4,/찢어진 수기/);d.ui.closeSpeech();
  const throne=f.interact(56.1,-35.65,/왕좌의 기록/);d.ui.closeSpeech();
  f.move(45,-33,-Math.PI/2);f.frame();
  return {book,journal,throne,bracket,second,guarded,loot,recovered,gateBlocks,gateClears:gateRay()>=2.49,defeat:!!defeat?.defeated,gate:d.serneld.state.wardenDefeated};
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
  const phase1={inside:d.serneld.inside,scope:d.entities.get('player')?.region,collision:d.collision.stats().regionId,
   floor:d.collision.probe(-140,-34,12).hit?.point[1],kingBlocked:f.hit('king')===null};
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
  const vendor=d.folk.list.find(n=>n.def.role==='vendor');
  d.clock.hour+=.2;for(let i=0;i<10;i++)f.frame();
  return {entered,phase1,guardReduction:first?.absorbed,revived,spell,shield,kingDown:!!kingHit?.defeated,linkedOff,
   guardDown:!!finisher?.defeated,stayedDown,epilogue:d.serneld.state.isKingDefeated,
   recordCount:d.serneld.state.books.length,trade:d.folk.entry(vendor.def,12)[1]==='northTrade'};
 });
 assert.equal(finale.entered,true,JSON.stringify(finale));
 assert.deepEqual(finale.phase1,{inside:true,scope:'serneld-sanctuary',collision:'serneld-sanctuary',floor:12,kingBlocked:true});
 assert(finale.guardReduction>0&&finale.revived&&finale.spell.ok&&finale.shield&&finale.kingDown&&finale.linkedOff&&finale.guardDown&&finale.stayedDown&&finale.epilogue&&finale.trade&&finale.recordCount===3,JSON.stringify(finale));
 if(output)await page.screenshot({path:output+'/sanctuary.png'});
 console.log('PASS isolated sanctuary, linked phase, magic circuit seal, final duel and trade schedule',JSON.stringify(finale));

 const exit=await page.evaluate(()=>{
  const f=window.serneldFixture,{d}=f;
  const left=f.interact(-138.1,-34,/동굴로 돌아가기/);
  return {left,inside:d.serneld.inside,scope:d.entities.get('player')?.region,collision:d.collision.stats().regionId,
   chamber:d.entities.get('serneld:king')};
 });
 assert.deepEqual(exit,{left:true,inside:false,scope:'sernbeld-starter',collision:'sernbeld-starter',chamber:null});
 await page.reload();
 await page.waitForFunction(()=>!!window.__dev?.serneld,undefined,{timeout:120000});
 assert(await page.evaluate(()=>__dev.serneld.state.isKingDefeated&&__dev.serneld.state.wardenDefeated&&!__dev.serneld.inside&&!__dev.entities.get('serneld:king')));
 console.log('PASS sanctuary exit and saved post-liberation world reload');

 const savedRoom=await page.evaluate(()=>{
  const d=__dev;
  return {...d.Save.data,pos:[-140,12,-34],serneld:{...d.serneld.state,inSanctuary:true}};
 });
 const storageKey=await page.evaluate(()=>Object.keys(localStorage).find(k=>{
  try{return JSON.parse(localStorage.getItem(k))?.serneld?.isKingDefeated===true;}catch{return false;}
 }));
 assert(storageKey);
 assert.deepEqual(errors,[]);
 await page.close();
 const blocked=await browser.newPage({viewport:{width:960,height:540},serviceWorkers:'block'});
 blocked.on('pageerror',error=>console.error('Missing-rig recovery page error:',error.message));
 await blocked.addInitScript(({storageKey,savedRoom})=>localStorage.setItem(storageKey,JSON.stringify(savedRoom)),{storageKey,savedRoom});
 let blockedRig=false;
 await blocked.route('**/skeleton_guard.glb',route=>{
  blockedRig=true;return route.fulfill({status:404,body:'missing rig fixture'});
 });
 await blocked.goto(url);
 await blocked.waitForFunction(()=>window.__dev&&__dev.serneldLoad!=='loading',undefined,{timeout:120000});
 assert.equal(await blocked.evaluate(()=>__dev.serneldLoad),'failed');
 assert(blockedRig);
 assert(await blocked.evaluate(()=>{
  const d=__dev;return d.player.pos.x>53&&d.player.pos.x<55&&d.entities.get('player')?.region==='sernbeld-starter'&&
   d.Save.data.serneld.isKingDefeated&&!d.Save.data.serneld.inSanctuary&&d.region.id==='sernbeld-starter'&&
   d.entities.list({kind:'resident'}).length>0;
 }));
 await blocked.close();
 console.log('PASS optional rig 404 leaves the starter world playable and safely recovers a chamber save');
}finally{await browser?.close();server.kill();}

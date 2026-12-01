import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {chromium} from 'playwright';

const port=8809,home='http://127.0.0.1:'+port+'/?motionLab=1';
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<100;i++){try{if((await fetch(home)).ok)break;}catch{}await new Promise(resolve=>setTimeout(resolve,50));}
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',msg=>{if(msg.type()==='error'&&/Gesture|Combat reaction|Shader Error/.test(msg.text()))errors.push(msg.text());});
 async function boot(){
  await page.goto(home);
  await page.waitForFunction(()=>window.__dev?.avatars?.gestureLab,{}, {timeout:120000});
  await page.evaluate(()=>{
   const d=window.__dev;d.renderer.setAnimationLoop(null);
   let now=performance.now();d.frame(now);
   const render=d.renderer.render.bind(d.renderer);
   d.renderer.render=()=>{};
   window.stepLab=n=>{for(let i=0;i<n;i++)d.frame(now+=1000/60);};
   window.renderLab=()=>render(d.scene,d.camera);
  });
 }
 const step=n=>page.evaluate(n=>window.stepLab(n),n);
 const status=page.locator('#motionLabCombatStatus'),cast=page.locator('#motionLabCustomCast');
 const combatButton=page.locator('#motionLabFight'),source=page.locator('#motionLabSkillSource');
 const read=()=>page.evaluate(()=>{
  const d=window.__dev;
  return {hp:d.playerHealth.health(),reaction:d.combat.reaction?.record?.id,mp:d.player.stats.current('mana'),sp:d.player.stamina,
   opponents:d.opponents.map(e=>({name:e.profile.name,hp:e.combat.health(),mp:e.stats.current('mana'),casting:e.casting,reaction:e.reaction?.record?.id,age:e.reaction?.age})),stages:d.statReport().stages};
 });
 await boot();
 // A light hit during a paid combo must leave subsequent stages scheduled.
 const liveCombo=await page.evaluate(async()=>{
  const d=window.__dev,l=d.avatars.gestureLab;
  d.reset(true);await l.load();l.equipWeapon('sword');window.stepLab(45);
  const plan={discipline:'physical',manaInjection:6,actions:[
   {action:'sword.slash',share:50,repeat:1,speed:1.25,power:1},
   {action:'thrust',share:0,repeat:1,speed:1,power:1},
   {action:'sword.backhand',share:50,repeat:2,speed:.75,power:1}]};
  const result=d.skills.start(plan);
  window.stepLab(10);
  const incoming=d.combatResolver.begin({sourceId:'motion-lab:person',damage:10});
  d.combatResolver.area(incoming,{x:6,y:.85,z:-4},2);
  window.stepLab(270);
  const report=d.statReport(),hp=d.playerHealth.health(),mp=d.player.stats.current('mana');
  d.reset(true);d.skills.start(plan);window.stepLab(10);
  const heavy=d.combatResolver.begin({sourceId:'motion-lab:person',damage:24});
  d.combatResolver.area(heavy,{x:6,y:.85,z:-4},2);
  window.stepLab(270);
  return {result,report,hp,mp,interrupted:d.statReport()};
 });
 assert(liveCombo.result.ok&&liveCombo.hp===90,JSON.stringify(liveCombo));
 assert.deepEqual(liveCombo.report.stages.map(s=>[s.action,s.mana]),[['sword.slash',3],['thrust',0],['sword.backhand',2],['sword.backhand',1]],JSON.stringify(liveCombo));
 assert.equal(liveCombo.report.progress.state,'finished');
 assert.equal(liveCombo.interrupted.progress.state,'interrupted');
 assert.equal(liveCombo.interrupted.stages.length,1);
 const normalSave=await page.evaluate(()=>localStorage.getItem('sernbeld.save.v1'));
 await page.locator('[data-gesture-quick="wand"]').click();
 await page.locator('[data-skill-fragment-id="wand.bloomcast"]').click();
 const build=page.getByRole('button',{name:'내 스킬 만들기 또는 편집'});
 await build.tap();
 const name=page.getByLabel('스킬 이름');
 await name.fill('개화 연계');
 await page.locator('#motionLabAddBlock').tap();
 await page.locator('[data-lab-block="1"] [data-block-field="action"]').selectOption('wand.bolt');
 await page.locator('#statLabMana').selectOption('20');
 await page.locator('[data-lab-block="0"] [data-block-field="share"]').fill('95');
 mkdirSync('test-results',{recursive:true});
 await page.evaluate(()=>window.renderLab());
 await page.screenshot({path:'test-results/lab-skill-composer.png'});
 for(const viewport of [{width:780,height:360},{width:390,height:844}]){
  await page.setViewportSize(viewport);
  await page.locator('[data-lab-block="1"] [data-block-field="power"]').scrollIntoViewIfNeeded();
  const rect=await cast.boundingBox();
  assert(rect&&rect.y>=0&&rect.y+rect.height<=viewport.height,'cast control outside the viewport');
 }

 const save=page.getByRole('button',{name:'제작 기술 저장'});
 await page.locator('[data-gesture-quick="sword"]').tap();await step(40);
 await page.locator('[data-lab-block="1"] [data-block-field="action"]').selectOption('sword.slash');
 assert(await save.isDisabled());
 await page.getByText('한 스킬에는 같은 무기로 쓸 수 있는 행동을 골라 줘',{exact:false}).waitFor();
 await page.locator('[data-gesture-quick="wand"]').tap();await step(40);
 await page.locator('[data-lab-block="1"] [data-block-field="action"]').selectOption('wand.bolt');
 assert.equal(await cast.textContent(),'조합 시험');
 await cast.tap();await step(180);
 assert.deepEqual((await read()).stages.map(stage=>stage.action),['wand.bloomcast','wand.bolt']);
 await build.tap();
 assert.equal(await name.inputValue(),'개화 연계');
 await save.tap();
 assert.equal(await source.inputValue(),'saved');
 assert.equal(await cast.textContent(),'내 스킬 시전');
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('sernbeld.motionLab.skill.v2')));
 assert.equal(saved.name,'개화 연계');
 assert.deepEqual(saved.config.actions.map(action=>[action.action,action.share]),[['wand.bloomcast',95],['wand.bolt',5]]);
 await combatButton.click();await step(1);
 await cast.tap();
 await step(44);
 let snapshot=await read();
 assert.equal(snapshot.mp,80,JSON.stringify(snapshot));
 assert(snapshot.sp<100,JSON.stringify(snapshot));
 assert.equal(snapshot.stages[0]?.targets,2,JSON.stringify(snapshot));
 assert(snapshot.opponents.every(e=>e.reaction?.includes('.blast.')),JSON.stringify(snapshot));
 assert(snapshot.opponents.every(e=>e.hp<(e.name.includes('파수꾼')?78:62)));
 assert.equal(snapshot.hp,100,JSON.stringify(snapshot));
 assert((await status.textContent()).includes('녹슨 파수꾼'));
 await page.evaluate(()=>window.renderLab());
 await page.screenshot({path:'test-results/lab-encounter-splash.png'});

 // Leave the distinct opponents enough time to telegraph and land their own skills.
 await combatButton.click();await step(1);
 await page.evaluate(()=>window.__dev.player.teleport(11,7.8,-Math.PI/2,0));
 let seen=new Set(),playerClips=new Set(),lost=false;
 for(let i=0;i<24;i++){
  await step(30);snapshot=await read();
  for(const e of snapshot.opponents)if(e.casting)seen.add(e.casting);
  if(snapshot.reaction)playerClips.add(snapshot.reaction);
  if(snapshot.hp===0){lost=true;break;}
 }
 assert(seen.has('지반 파쇄')&&seen.has('잔뢰 낙인'),JSON.stringify([...seen]));
 assert(playerClips.size>0&&lost,JSON.stringify({snapshot,playerClips:[...playerClips]}));
 await step(120);
 assert.equal((await read()).hp,0,'Defeat must persist until the arena is restarted');
 assert((await status.textContent()).includes('패배'));

 await boot();
 assert.equal(await source.inputValue(),'saved');
 assert(await cast.isDisabled());
 await page.getByRole('button',{name:'저장 스킬 무기 장착'}).tap();
 await build.tap();
 assert.equal(await name.inputValue(),'개화 연계');
 assert.equal(await page.locator('[data-lab-block]').count(),2);
 await page.getByRole('button',{name:'제작 기술 저장'}).tap();
 await combatButton.click();await step(1);
 await page.keyboard.press('j');await step(130);
 const reloaded=await read();
 assert.equal(reloaded.stages[0]?.targets,2,'Saved skill failed after reloading the lab');
 assert.deepEqual(reloaded.stages.map(s=>[s.action,s.mana]),[['wand.bloomcast',19],['wand.bolt',1]]);
 assert.equal(reloaded.mp,80);
 // Isolate the victory and persistent death branches at low HP, then finish
 // them with the normal saved cast so HP, clip and UI still share the event.
 await combatButton.click();await step(1);
 await page.evaluate(()=>{for(const e of window.__dev.opponents)e.stats.applyHealth(15-e.combat.health());});
 await cast.tap();await step(60);
 assert((await status.textContent()).includes('승리'),JSON.stringify(await read()));
 await step(120);
 assert((await read()).opponents.every(e=>e.hp===0&&e.reaction?.includes('.blast.')&&e.age===1.5));
 assert.equal(await page.evaluate(()=>localStorage.getItem('sernbeld.save.v1')),normalSave,'Lab altered the normal world save');
 assert.deepEqual(errors,[]);
 console.log('PASS: mixed four-stage combo through light hit, heavy interruption, named two-action UI save and reload, keyboard/mobile casting and encounter');
}finally{await browser?.close();server.kill();}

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
 const normalSave=await page.evaluate(()=>localStorage.getItem('sernbeld.save.v1'));
 await page.locator('[data-gesture-quick="wand"]').click();
 await page.locator('[data-skill-fragment-id="wand.bloomcast"]').click();
 await source.selectOption('blocks');
 await page.locator('#statLabMana').selectOption('20');
 await page.getByRole('button',{name:'제작 기술 저장'}).click();
 assert(await page.evaluate(()=>JSON.parse(localStorage.getItem('sernbeld.motionLab.skill.v2')).config.actions[0].action==='wand.bloomcast'));
 await source.selectOption('saved');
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
 mkdirSync('test-results',{recursive:true});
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
 await page.locator('[data-gesture-quick="wand"]').click();
 await source.selectOption('saved');await combatButton.click();await step(1);
 await cast.tap();await step(55);
 assert.equal((await read()).stages[0]?.targets,2,'Saved skill failed after reloading the lab');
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
 console.log('PASS: mobile fight controls, paid saved combo, two-target blast, authored reactions, opponent casts, persistent defeat, reload and save isolation');
}finally{await browser?.close();server.kill();}

#!/usr/bin/env node
// Independent UI regression; does not bypass the full integration gate.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import {completeCharacterCreation} from './character-start.mjs';
const port=8799,url='http://127.0.0.1:'+port;
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try {
 let ready=false;
 for(let i=0;i<80;i++){try{if((await fetch(url+'/index.html')).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,120));}
 assert(ready,'HTTP server not ready');
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const context=await browser.newContext({viewport:{width:780,height:360},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(url+'/index.html',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>!!window.__dev,{timeout:180000});
 await completeCharacterCreation(page);
 await page.evaluate(()=>{window.__dev.renderer.setAnimationLoop(null);window.__dev.frame()});
 for(let i=0;i<6&&await page.locator('#intro').isVisible();i++)await page.locator('#intro').click();
 await mkdir('test-results/ui-seed',{recursive:true});
 const checkIcons=async selectors=>{
  const values=await page.evaluate(selectors=>selectors.map(sel=>{
   const b=document.querySelector(sel),s=b?.querySelector('svg'),use=s?.querySelector('use'),c=s&&getComputedStyle(s);
   return {sel,visible:!!b&&b.getBoundingClientRect().width>0&&getComputedStyle(b).visibility==='visible',view:s?.getAttribute('viewBox'),href:use?.getAttribute('href'),stroke:c?.strokeWidth,cap:c?.strokeLinecap,join:c?.strokeLinejoin,fill:c?.fill,box:s?{w:s.getBoundingClientRect().width,h:s.getBoundingClientRect().height}:null};
  }),selectors);
  for(const v of values){assert(v.visible,v.sel+' invisible');assert.equal(v.view,'0 0 24 24',v.sel);assert(v.href?.includes('ui-icons.svg#'),v.sel);if(v.href?.includes('#hud-')){assert.equal(v.fill,'rgb(250, 250, 250)',v.sel);}else{assert.equal(parseFloat(v.stroke),1.8,v.sel);assert.equal(v.cap,'round',v.sel);assert.equal(v.join,'round',v.sel);assert.equal(v.fill,'none',v.sel);}assert(v.box.w>0&&v.box.h>0,v.sel);}
  const valid=await page.evaluate(async refs=>{const xml=new DOMParser().parseFromString(await (await fetch('./assets/ui-icons.svg')).text(),'image/svg+xml');return refs.every(ref=>xml.getElementById(ref.split('#')[1]));},values.map(v=>v.href));
  assert(valid,'missing SVG symbol');
 };
 for(const [width,height] of [[780,360],[390,740]]){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>window.__dev.frame());
  await checkIcons(['#tpBtn','#skillsBtn','#atk','#jump','#sprint','#skillSatellite']);
  if(await page.locator('#bagBtn').isVisible())await checkIcons(['#bagBtn']);
  const combatButtons=await page.evaluate(()=>['atk','skillSatellite','sprint','jump'].map(id=>{const e=document.getElementById(id),r=e.getBoundingClientRect();return {id,x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};}));
  assert(combatButtons.every(b=>b.hit&&b.x-b.w/2>=0&&b.y-b.h/2>=0&&b.x+b.w/2<=width+1&&b.y+b.h/2<=height+1),'combat HUD hit regions or safe bounds');
  for(let i=0;i<combatButtons.length;i++)for(let j=i+1;j<combatButtons.length;j++){const a=combatButtons[i],b=combatButtons[j];assert(Math.hypot(a.x-b.x,a.y-b.y)>=(a.w+b.w)/2-1,'combat HUD buttons overlap');}
  await page.screenshot({path:'test-results/ui-seed/hud-'+width+'.png'});
  await page.locator('#tpBtn').click();
  await page.locator('#travel').waitFor({state:'visible'});
  await checkIcons(['.system-menu-exit']);
  await page.screenshot({path:'test-results/ui-seed/menu-'+width+'.png'});
  await page.locator('.system-menu-exit').click();
  await page.locator('#travel').waitFor({state:'hidden'});
  await page.keyboard.press('i');await page.evaluate(()=>window.__dev.frame());
  await page.locator('#bag').waitFor({state:'visible'});
  const bagFrame=await page.locator('#bag .slot').first().evaluate(n=>{const c=getComputedStyle(n);return {radius:c.borderRadius,aspect:c.aspectRatio,border:c.borderTopWidth};});
  await page.screenshot({path:'test-results/ui-seed/bag-'+width+'.png'});
  await page.locator('#bag .close').click();
  await page.locator('#bag').waitFor({state:'hidden'});
  await page.locator('#skillsBtn').click();
  await page.locator('#skillWorkbench').waitFor({state:'visible'});
  assert.equal(await page.locator('#skillStage').getAttribute('data-editor-mode'),'idle');
  assert(await page.locator('#skillOptions').isHidden(),'editor must start with only the orbit');
  assert(await page.locator('#skillClose svg path').count(),'back chevron missing');
  assert.equal(await page.locator('.skill-slot.is-empty svg').count(),0,'empty slots should have no plus icon');
  const existing=page.locator('.skill-slot:not(.is-empty)').first();
  while(await existing.count()){await existing.click();await page.locator('.skill-mini-remove').click();}
  await page.locator('.skill-slot.is-empty').first().click();
  await page.locator('#skillOptions').waitFor({state:'visible'});
  assert.equal(await page.locator('.skill-slot:not(.is-empty)').count(),0,'opening picker must not insert automatically');
  const skillFrame=await page.locator('.skill-palette-face').first().evaluate(n=>{const c=getComputedStyle(n);return {radius:c.borderRadius,aspect:c.aspectRatio,border:c.borderTopWidth};});
  assert.deepEqual(skillFrame,bagFrame,'bag and skill display frame contract');
  await page.getByLabel('기술 분류',{exact:true}).selectOption('all');
  assert(await page.locator('.skill-palette-tile:disabled').count()>0,'unavailable skills must be distinguished');
  await page.getByLabel('기술 분류',{exact:true}).selectOption('compatible');
  assert.equal(await page.locator('.skill-palette-tile:disabled').count(),0);
  assert.equal(await page.locator('.skill-palette-tile[data-fragment-id="thrust"]').count(),0,'retired test fragment must not be offered');
  await page.screenshot({path:'test-results/ui-seed/palette-'+width+'.png'});
  await page.locator('.skill-palette-tile[data-fragment-id="sword.slash"]').click();
  assert.equal(await page.locator('#skillStage').getAttribute('data-editor-mode'),'slot');
  assert(await page.locator('#skillSlotDone').isVisible()&&await page.locator('.skill-mini-remove').isVisible(),'slot footer missing');
  assert(await page.locator('#skillEquip').isHidden()&&await page.locator('#skillPreview').isHidden(),'core actions leaked into slot editor');
  // Filled slots represent registered game content, not the shared UI control symbol.
  const fragmentIcon=await page.evaluate(async()=>{
    const {skillFragmentIcon}=await import('./src/core/skill-fragments.js');
    const selected=document.querySelector('.skill-slot.is-selected:not(.is-empty)');
    const svg=selected?.querySelector('svg[data-skill-icon]');
    const id=svg?.dataset.skillIcon, path=svg?.querySelector('path');
    const expected=new DOMParser().parseFromString(skillFragmentIcon('sword.slash'),'image/svg+xml').documentElement;
    const b=svg?.getBoundingClientRect(), style=path&&getComputedStyle(path);
    return {id,view:svg?.getAttribute('viewBox'),d:path?.getAttribute('d'),expectedD:expected.querySelector('path')?.getAttribute('d'),
      width:b?.width,height:b?.height,cap:style?.strokeLinecap,join:style?.strokeLinejoin,fill:style?.fill,stroke:style?.stroke,
      center:document.querySelector('.skill-mini-center svg[data-skill-icon]')?.dataset.skillIcon};
  });
  assert.equal(fragmentIcon.id,'sword.slash','new action should use the registered slash icon');
  assert.equal(fragmentIcon.center,fragmentIcon.id,'slot and inspector icon mismatch');
  assert.equal(fragmentIcon.view,'0 0 24 24');
  assert(fragmentIcon.d&&fragmentIcon.d===fragmentIcon.expectedD,'registered glyph mismatch');
  assert(fragmentIcon.width>0&&fragmentIcon.height>0,'fragment icon not rendered');
  assert.equal(fragmentIcon.cap,'round');assert.equal(fragmentIcon.join,'round');
  assert.equal(fragmentIcon.fill,'none');assert(fragmentIcon.stroke&&fragmentIcon.stroke!=='none','fragment stroke missing');
  const glass=await page.locator('.skill-slot.is-selected .skill-slot-face').evaluate(el=>{
    const m=el.querySelector('.skill-slot-mana'),s=getComputedStyle(el),n=getComputedStyle(m),r=el.getBoundingClientRect(),mr=m.getBoundingClientRect();
    return {mana:m.textContent,background:s.backgroundImage,ink:s.color,weight:Number(n.fontWeight),opacity:Number(n.opacity),glow:n.textShadow,contained:mr.left>=r.left-1&&mr.right<=r.right+1,oldPill:!!el.parentElement.querySelector('.skill-slot-share')};
  });
  assert.equal(glass.mana,'4');assert(glass.background.includes('radial-gradient'));
  assert.equal(glass.ink,'rgb(228, 252, 255)');assert(glass.weight>=850&&glass.opacity>0&&glass.opacity<.5&&glass.glow!=='none'&&glass.contained&&!glass.oldPill);
  const toolbarBounds=await page.evaluate(()=>{
    const r=s=>document.querySelector(s).getBoundingClientRect();
    const tools=r('.skill-tools'),stage=r('#skillStage'),library=r('.skill-cycle-library'),close=r('#skillClose'),circle=r('#skillMain'),sheet=r('#skillOptions');
    const intersects=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
    const controls=[...document.querySelectorAll('.skill-tools .skill-tool:not([hidden])')].map(n=>n.getBoundingClientRect());
    const slot=document.querySelector('.skill-slot.is-selected'),slotRect=slot.getBoundingClientRect();
    const hit=document.elementFromPoint(slotRect.x+slotRect.width/2,slotRect.y+slotRect.height/2);
    return {inside:tools.top>=stage.top&&tools.right<=stage.right+1&&tools.bottom<=stage.bottom+1,overlap:intersects(tools,library)||intersects(tools,close)||intersects(tools,circle),withinSheet:tools.top>=sheet.top&&tools.bottom<=sheet.bottom+1&&tools.left>=sheet.left&&tools.right<=sheet.right+1,compact:tools.height<=Math.max(...controls.map(c=>c.height))+12,controlsInside:controls.every(c=>c.left>=tools.left-1&&c.right<=tools.right+1),slotReachable:slot.contains(hit),glass:getComputedStyle(document.querySelector('.skill-tools')).backgroundImage};
  });
  assert(toolbarBounds.inside&&!toolbarBounds.overlap,'toolbar overlaps exit, library, orbit or sheet');
  assert(toolbarBounds.compact&&toolbarBounds.controlsInside&&toolbarBounds.withinSheet,'context actions must stay inside the editor footer');
  assert(toolbarBounds.slotReachable,'selected slot is obscured by another UI layer');
  assert.equal(toolbarBounds.glass,'none','context actions must not use a redundant glass toolbar');
  if(height>width){
    const rects=await page.evaluate(()=>{const rect=s=>{const r=document.querySelector(s).getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right};};return {sheet:rect('#skillOptions'),circle:rect('#skillMain'),stage:rect('#skillStage'),tools:rect('.skill-tools')};});
    assert(Math.abs(rects.sheet.bottom-rects.stage.bottom)<2,'portrait inspector must be bottom anchored');
    assert(rects.circle.bottom<=rects.sheet.top+2,'sheet covers the orbit');
    assert(rects.tools.top>=rects.sheet.top,'footer outside sheet');
  }
  await page.locator('#skillSlotDone').click();
  await page.locator('#skillOptions').waitFor({state:'hidden'});
  assert.equal(await page.locator('.skill-slot:not(.is-empty)').count(),1,'closing panel changed the draft');
  await page.locator('.skill-slot:not(.is-empty)').first().click();
  await page.locator('#skillOptions').waitFor({state:'visible'});
  assert((await page.locator('#skillManaRing').evaluate(el=>el.style.getPropertyValue('--skill-mana-gradient'))).includes('conic-gradient'));
  await page.screenshot({path:'test-results/ui-seed/spell-'+width+'.png'});
  await page.locator('#skillCore').click();
  assert.equal(await page.locator('#skillStage').getAttribute('data-editor-mode'),'core');
  await checkIcons(['#skillPreview']);
  assert(await page.locator('#skillEquip').isVisible()&&await page.locator('#skillSlotDone').isHidden(),'wrong core footer');
  assert.equal(await page.locator('.skill-core-rune').count(),30,'capacity ring missing');
  assert(await page.locator('.skill-core-rune.is-lit').count()>0,'capacity runes not lit');
  await page.locator('#skillEquip').click();
  await page.locator('#skillWorkbench').waitFor({state:'hidden'});
  await page.locator('#skillsBtn').click();
  await page.locator('#skillWorkbench').waitFor({state:'visible'});
  assert(await page.locator('.skill-slot:not(.is-empty)').count()>0,'saved action missing');
  await page.locator('#skillClose').click();
  console.log('PASS UI SEED '+width+'x'+height+': HUD/menu/spell icon contract, selected contrast, mana orbit, save and reopen');
 }
 // Real editor, two slots, explicit save/equip and actual HUD casts.
 await page.locator('#skillsBtn').click();
 await page.locator('#skillWorkbench').waitFor({state:'visible'});
 await page.locator('.skill-slot.is-empty:not([disabled])').first().click();
 const tile=page.locator('.skill-palette-tile[data-fragment-id="sword.slash"]');
 await tile.waitFor({state:'visible'});
 const empty=page.locator('.skill-slot.is-empty:not([disabled])').first();
 await empty.scrollIntoViewIfNeeded();
 const bounds=await tile.boundingBox(),drop=await empty.boundingBox();
 await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
 await page.mouse.down();await page.mouse.move(drop.x+drop.width/2,drop.y+drop.height/2,{steps:12});await page.mouse.up();
 assert.equal(await page.locator('.skill-slot:not(.is-empty)').count(),2,'drag insert did not add one slot');
 await page.getByLabel('회당 마나',{exact:true}).fill('6');
 await page.getByLabel('회당 마나',{exact:true}).press('Tab');
 const dragSlot=async(from,to)=>{const a=await page.locator('[data-slot="'+from+'"]').boundingBox(),b=await page.locator('[data-slot="'+to+'"]').boundingBox();await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:12});await page.mouse.up();};
 await dragSlot(1,0);assert.match(await page.locator('[data-slot="0"]').getAttribute('aria-label'),/6 MP/);
 await dragSlot(0,1);assert.match(await page.locator('[data-slot="1"]').getAttribute('aria-label'),/6 MP/);
 await page.locator('#skillCore').click();
 await page.locator('#skillEquip').click();
 await page.locator('#skillWorkbench').waitFor({state:'hidden'});
 const saved=await page.evaluate(()=>__dev.skills.library.equippedCycle());
 assert.equal(saved.version,3);assert.deepEqual(saved.config.slots.map(s=>s.manaPerRepeat),[4,6]);
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>!!window.__dev,{}, {timeout:180000});
 await page.evaluate(()=>{const d=__dev;d.renderer.setAnimationLoop(null);d.renderer.render=()=>{};let now=performance.now();d.frame(now);window.cycleStep=n=>{for(let i=0;i<n;i++)d.frame(now+=1000/60);};d.player.stats.reset();});
 assert.deepEqual(await page.evaluate(()=>__dev.skills.library.equippedCycle()),saved);
 const state=()=>page.evaluate(()=>({cursor:__dev.skills.cycleState().cursor,mp:__dev.player.stats.current('mana'),busy:__dev.combat.castLocked||!!__dev.combat.swing}));
 const initial=await state();assert.equal(initial.cursor,0);
 await page.locator('#skillSatellite').tap();await page.evaluate(()=>cycleStep(1));
 const started=await state();assert.equal(initial.mp-started.mp,4,'tap must reserve only current slot');
 await page.evaluate(()=>cycleStep(90));assert.equal((await state()).cursor,1);
 await page.locator('#skillSatellite').tap();await page.evaluate(()=>cycleStep(1));
 const second=await state();assert(second.busy,'second slot did not start');
 await page.evaluate(()=>cycleStep(90));assert.equal((await state()).cursor,0);
 await page.evaluate(()=>{const p=__dev.player.stats;p.spend({mana:p.current('mana')});});
 await page.locator('#skillSatellite').tap();await page.evaluate(()=>cycleStep(1));
 assert.equal((await state()).cursor,0);assert.equal((await state()).busy,false);
 await page.keyboard.press('j');await page.evaluate(()=>cycleStep(120));
 assert.equal((await state()).cursor,0);assert((await state()).mp>0,'mana must recover while basic attack is available');
 console.log('PASS V3 actual editor, save, equip, reload, one-tap payment, wrap, empty-MP rejection and recovery');
 // Open the real lab with the actual world record; attack input and persistence.
 await page.goto(url+'/?motionLab=1',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>!!window.__dev?.avatars?.gestureLab,{}, {timeout:180000});
 // Normal-world pagehide legitimately checkpoints state before the lab starts.
 const worldSave=await page.evaluate(()=>localStorage.getItem('sernbeld.save.v1'));
 await page.evaluate(()=>{const d=__dev;d.renderer.setAnimationLoop(null);d.renderer.render=()=>{};let now=performance.now();d.frame(now);window.cycleStep=n=>{for(let i=0;i<n;i++)d.frame(now+=1000/60);};});
 await page.evaluate(async id=>{const d=__dev,l=d.avatars.gestureLab;await l.load();if(!l.equipWeapon('sword'))throw Error('formal lab sword not equipped');if(!d.skills.equipCycle(id))throw Error('imported circuit not equippable on formal lab sword');},saved.id);
 assert.deepEqual(await page.evaluate(()=>__dev.skills.library.equippedCycle()),saved,'world circuit not imported into lab');
 await page.locator('#skillsBtn').click();
 await page.locator('#skillWorkbench').waitFor({state:'visible'});
 await page.locator('#skillClose').click();
 await page.locator('#skillWorkbench').waitFor({state:'hidden'});
 await page.evaluate(()=>{__dev.reset(true);cycleStep(1);});
 const baseline=await state();
 await page.locator('#skillSatellite').tap();
 await page.evaluate(()=>{__dev.reset(true);cycleStep(1);});
 assert.deepEqual(await state(),baseline,'pending tap survived lab reset');
 await page.locator('#skillSatellite').tap();await page.evaluate(()=>cycleStep(1));
 assert.equal(baseline.mp-(await state()).mp,4,'lab did not debit the same first slot');
 for(let i=0;i<4;i++)await page.locator('#skillSatellite').tap();
 assert.equal((await state()).cursor,0);
 await page.evaluate(()=>cycleStep(90));
 assert.equal((await state()).cursor,1,'extra taps advanced the circuit again');
 // Delete through the real UI, then reload: world import must not resurrect it.
 await page.locator('#skillsBtn').click();
 await page.locator('#skillWorkbench').waitFor({state:'visible'});
 await page.locator('.skill-weapon-pill').click();
 page.once('dialog',d=>d.accept());
 await page.locator('.skill-record-menu button',{hasText:'저장한 마법진 삭제'}).click();
 assert.equal(await page.evaluate(id=>__dev.skills.library.get(id),saved.id),null);
 await page.locator('#skillClose').click();
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>!!window.__dev?.avatars?.gestureLab,{}, {timeout:180000});
 assert.equal(await page.evaluate(id=>__dev.skills.library.get(id),saved.id),null,'deleted imported cycle resurrected');
 assert.equal(await page.evaluate(()=>__dev.skills.library.equippedCycle()),null);
 assert.equal(await page.evaluate(()=>localStorage.getItem('sernbeld.save.v1')),worldSave,'lab wrote into world storage');
 console.log('PASS V3 lab: actual UI, stale input cancellation, rapid-tap rejection, independent deletion/reload');
 assert.deepEqual(errors,[],'page errors');
 await context.close();
} finally {if(browser)await browser.close();server.kill();}

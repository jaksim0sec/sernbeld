import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import {completeCharacterCreation} from './character-start.mjs';
import {runPlacementParity,comparePlacementParity} from './fixtures/world-placement-parity.mjs';

const port=8831,home='http://127.0.0.1:'+port+'/',key='sernbeld.save.v1';
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try{
  let ready=false;
  for(let i=0;i<100;i++){try{if((await fetch(home)).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}
  assert(ready,'HTTP server did not start');
  browser=await chromium.launch({headless:true,args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  for(const legacy of [false,true]){
    const context=await browser.newContext({viewport:{width:780,height:360},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    const page=await context.newPage(),errors=[],retiredRequests=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('request',r=>{if(/kael-cutstone|living-world-content\.js/.test(r.url()))retiredRequests.push(r.url());});
    const old={v:1,pos:[455,78,-480],yaw:1,waypoints:['카엘 항구'],picked:{'herb:1':12},money:17,inv:{wind_blossom:3},guild:{registered:true,merit:2,done:4},requests:[{id:'old',tpl:'herb_monastery',title:'old quest',item:'field_herb',qty:3,reward:2,risk:1}],regionEntities:{sernbeld:{'resident:sernbeld:0':{lineI:2}}},intro:true};
    if(legacy)await page.addInitScript(({key,old})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(old));},{key,old});
    await page.goto(home,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>!!window.__dev,undefined,{timeout:180000});
    const start=await page.evaluate(key=>{
      const d=window.__dev,s=JSON.parse(localStorage.getItem(key));
      d.renderer.setAnimationLoop(null);
      return {id:d.region.id,layout:s.worldLayoutId,pos:d.player.pos.toArray(),saved:s,
        terrain:d.collision.stats().counts.terrain,stairs:d.stairs.length,residents:d.folk.list.length,
        kael:!!d.scene.getObjectByName('kael'),regionActive:d.regions.isActive(d.region.id),
        floor:d.playerTerrain(d.player.pos.x,d.player.pos.z),contacts:d.playerContacts(d.player.pos.x,d.player.pos.z,d.player.pos.y).length,
        money:d.inventory.balance(),flowers:d.inventory.count('wind_blossom'),living:d.livingWorld.status?.reason};
    },key);
    assert.equal(start.id,'sernbeld-starter');
    assert.equal(start.layout,'starter-v1');
    assert.deepEqual(start.pos,[0,12,0]);
    assert.deepEqual(start.saved.pos,[0,12,0]);
    assert.equal(start.terrain,1);
    assert.equal(start.stairs+start.residents+start.contacts,0);
    assert(!start.kael&&start.regionActive);
    assert.equal(start.floor,12);
    assert.equal(start.living,'retired_region_content_dormant');
    if(legacy){
      assert.equal(start.money,17);
      assert.equal(start.flowers,3);
      assert.deepEqual(start.saved.retiredKaelLocation.pos,old.pos);
      assert.deepEqual(start.saved.retiredKaelLocation.waypoints,old.waypoints);
      assert.deepEqual(start.saved.retiredKaelLocation.picked,old.picked);
      assert.deepEqual(start.saved.requests,old.requests);
      assert.deepEqual(start.saved.guild,old.guild);
      assert.deepEqual(start.saved.regionEntities.sernbeld,old.regionEntities.sernbeld);
    }
    await completeCharacterCreation(page);
    for(let i=0;i<6&&await page.locator('#intro').isVisible();i++)await page.locator('#intro').click();
    const worldParity=!legacy?await page.evaluate(({source})=>Function('return ('+source+')')()(window.__dev,[0,12,-37]),{source:runPlacementParity.toString()}):null;
    await page.evaluate(()=>{
      const d=window.__dev;
      d.player.teleport(10,8,0);d.frame();
      if(d.ui.travel.hidden)d.ui.toggleTravel();
      const click=label=>{const b=[...d.ui.travel.querySelectorAll('button')].find(b=>b.textContent.trim()===label);if(!b)throw Error('Missing menu '+label);b.click();};
      click('플레이 설정');click('개발자 모드');click('모션 테스트 공간');
    });
    await page.waitForURL('**/*motionLab=1');
    await page.waitForFunction(()=>window.__dev?.motionLab===true,undefined,{timeout:180000});
    if(worldParity){const labParity=await page.evaluate(({source})=>{window.__dev.renderer.setAnimationLoop(null);return Function('return ('+source+')')()(window.__dev,[0,0,-37]);},{source:runPlacementParity.toString()});console.log('PASS actual Chromium world/lab placement parity '+JSON.stringify(comparePlacementParity(worldParity,labParity)));}
    const lab=await page.evaluate(key=>{
      const d=window.__dev,saved=localStorage.getItem(key);
      d.renderer.setAnimationLoop(null);d.reset();d.frame();
      if(d.ui.travel.hidden)d.ui.toggleTravel();
      const unchanged=saved===localStorage.getItem(key);
      const b=[...d.ui.travel.querySelectorAll('button')].find(b=>b.textContent.trim()==='실제 월드로 돌아가기');
      if(!b)throw Error('Missing real world return');
      const pos=JSON.parse(saved).pos;
      b.click();
      return {unchanged,pos};
    },key);
    assert(lab.unchanged);
    assert.deepEqual(lab.pos,[10,12,8]);
    await page.waitForURL(url=>!url.searchParams.has('motionLab'));
    await page.waitForFunction(()=>window.__dev?.region?.layoutId==='starter-v1',undefined,{timeout:180000});
    const after=await page.evaluate(key=>({pos:window.__dev.player.pos.toArray(),saved:JSON.parse(localStorage.getItem(key))}),key);
    assert.deepEqual(after.pos,lab.pos);
    assert.deepEqual(after.saved.retiredKaelLocation,start.saved.retiredKaelLocation);
    assert.deepEqual(retiredRequests,[],'Production boot requested retired content');
    assert.deepEqual(errors,[]);
    await context.close();
  }
  console.log('PASS starter real browser: fresh and legacy saves, valid spawn, no Kael registrations/assets, motion lab isolation and return');
}finally{await browser?.close();server.kill();}

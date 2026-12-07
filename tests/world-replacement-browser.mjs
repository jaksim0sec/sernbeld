import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import {completeCharacterCreation} from './character-start.mjs';
import {runPlacementParity,comparePlacementParity} from './fixtures/world-placement-parity.mjs';
import {STARTER_CRAFT_JOBS} from '../src/core/world-layout.js';

const port=8831,home='http://127.0.0.1:'+port+'/',key='sernbeld.save.v1';
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try{
  let ready=false;
  for(let i=0;i<100;i++){try{if((await fetch(home)).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}
  assert(ready,'HTTP server did not start');
  browser=await chromium.launch({headless:true,executablePath:process.env.SERNELD_CHROMIUM,args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  for(const legacy of [false,true]){
    const context=await browser.newContext({viewport:{width:780,height:360},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    const page=await context.newPage(),errors=[],retiredRequests=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('request',r=>{if(/kael-cutstone|living-world-content\.js/.test(r.url()))retiredRequests.push(r.url());});
    const old={v:1,pos:[455,78,-480],yaw:1,waypoints:['카엘 항구','북쪽 고원'],picked:{'herb:1':12},money:17,inv:{wind_blossom:3},guild:{registered:true,merit:2,done:4},requests:[{id:'old',tpl:'herb_monastery',title:'old quest',item:'field_herb',qty:3,reward:2,risk:1}],regionEntities:{sernbeld:{'resident:sernbeld:0':{lineI:2}}},intro:true,livingWorld:{version:1,worldTick:1,nextSerial:40,seed:2,scheduler:[],events:[],requests:[{id:'request:39',npcId:'vendor0',policyId:'kael_mugwort_supply_delivery'}],operationReceipts:[],regionSignals:{}}};
    if(legacy)await page.addInitScript(({key,old})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(old));},{key,old});
    await page.goto(home,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>!!window.__dev,undefined,{timeout:180000});
    const start=await page.evaluate(key=>{
      const d=window.__dev,s=JSON.parse(localStorage.getItem(key));
      d.renderer.setAnimationLoop(null);
      return {id:d.region.id,layout:s.worldLayoutId,pos:d.player.pos.toArray(),saved:s,
        terrain:d.collision.stats().counts.terrain,stairs:d.stairs.length,residents:d.folk.list.length,
        kael:!!d.scene.getObjectByName('kael'),coast:d.region.coast.length,river:d.World.rivers.length,roads:d.World.roads.length,mapWaypoints:d.fullMap.region.waypoints.map(w=>w.name),regionActive:d.regions.isActive(d.region.id),
        // Three locations with sizeable authored changes, on heightfield nodes.
        landscape:[[-600,-500],[425,850],[905,-605]].map(([x,z])=>{
          const y=d.playerTerrain(x,z);
          return {y,support:d.collision.probe(x,z,y).hit?.point[1]};
        }),
        floor:d.playerTerrain(d.player.pos.x,d.player.pos.z),contacts:d.playerContacts(d.player.pos.x,d.player.pos.z,d.player.pos.y).length,
        money:d.inventory.balance(),flowers:d.inventory.count('wind_blossom'),living:d.livingWorld.snapshot?.()?.state??null,opponents:d.worldOpponents.map(e=>({id:e.profile.id,alive:e.combat.alive(),registered:d.entities.get(e.profile.id)?.region===d.region.id})),
        placements:d.region.placements.filter(p=>p.physics==='solid').map(p=>({id:p.id,active:d.placements.get(p.id)?.effectiveActive===true})),
        routeAudit:d.folk.list.flatMap(n=>{
          const schedules=[n.def.day,...(n.def.dayVariants??[]).map(v=>v.day)];
          const homeEntry=[0,'home','hide'],edges=new Map();
          const key=e=>e[1]==='home'?n.def.homePlace:e[1];
          const add=(from,to)=>edges.set(key(from)+'>'+key(to),[from,to]);
          for(const day of schedules)for(let i=0;i<day.length;i++){
            add(homeEntry,day[i]);add(day[i],homeEntry);
            add(day[i],day[(i+1)%day.length]);
          }
          return [...edges.values()].map(([from,to])=>{
            const a=key(from),b=key(to),source=d.folk.spot(n,from),target=d.folk.spot(n,to);
            const result={id:n.def.id,from:a,to:b,source,target,ok:false};
            if(d.folk.unresolvedPlaces.has(a)||d.folk.unresolvedPlaces.has(b))return {...result,reason:'unresolved_anchor'};
            const p=d.folk.activityPoint(...source),q=d.folk.activityPoint(...target);
            if(!p||!q)return {...result,reason:!p?'invalid_origin':'invalid_destination'};
            const path=d.folk.validActivityPath(p,[target])?[target]:d.folk.nav.path(p.x,p.z,q.x,q.z);
            if(!path?.length)return {...result,reason:'no_path'};
            const last=path.at(-1);
            if(Math.hypot(last[0]-q.x,last[1]-q.z)>.02)return {...result,reason:'wrong_endpoint'};
            if(!d.folk.validActivityPath(p,path))return {...result,reason:'blocked_segment'};
            return {...result,ok:true};
          });
        }),
        contactAudit:d.region.placements.filter(p=>p.contactAnchor).map(p=>{
          const a=p.contactAnchor,building=d.region.townV14.buildings.find(b=>b.id===a.buildingId);
          const worker=d.folk.list.find(n=>n.def.workplaceId===a.buildingId);
          const workEntry=worker?.def.day.find(e=>e[2]==='work'||e[2]==='stand');
          const source=workEntry?d.folk.spot(worker,workEntry):d.region.places.plaza;
          const origin=d.folk.activityPoint(...source);
          const result={id:a.id,prop:p.id,kind:a.kind,building:a.buildingId,worker:worker?.def.id??null,ok:false};
          if(!building||!d.placements.get(p.id)?.effectiveActive||a.placementId!==p.id)return {...result,reason:'unregistered_prop'};
          const [x,y,z]=p.transform.position;
          if(Math.hypot(x-a.contact[0],z-a.contact[2])>1e-6||Math.abs(y+p.shape.size[1]/2-a.contact[1])>1e-6)return {...result,reason:'contact_transform_mismatch'};
          if(!origin)return {...result,reason:'invalid_origin'};
          for(const candidate of a.approaches){
            const [cx,cy,cz]=candidate.position,target=d.folk.activityPoint(cx,cz);
            if(!target||Math.abs(cy-target.y)>.7)continue;
            const path=d.folk.validActivityPath(origin,[[cx,cz]])?[[cx,cz]]:d.folk.nav.path(origin.x,origin.z,cx,cz);
            if(path?.length&&Math.hypot(path.at(-1)[0]-cx,path.at(-1)[1]-cz)<.02&&d.folk.validActivityPath(origin,path))return {...result,ok:true,approach:[cx,cz]};
          }
          return {...result,reason:'no_safe_approach'};
        }),
        contactExpected:d.region.townV14.buildings.reduce((sum,b)=>sum+({smithy:1,workshop:1,stall:1,inn:4,restaurant:6}[b.type]??0),0),
        merchants:d.folk.list.filter(n=>['vendor','smith'].includes(n.def.role)).map(n=>({id:n.def.id,offers:d.inventory.merchantOffers('npc:'+n.def.id).length,finite:[n.x,n.y,n.z].every(Number.isFinite),clear:!d.playerContacts(n.x,n.z,n.y).length}))};
    },key);
    assert.equal(start.id,'sernbeld-starter');
    assert.equal(start.layout,'starter-v1');
    assert(Math.abs(start.pos[0]+836.6761902332485)<.001&&Math.abs(start.pos[2]-521.7157287525381)<.001&&start.pos[1]>0);
    assert.deepEqual(start.saved.pos,start.pos);
    assert.equal(start.terrain,1);
    assert.equal(start.stairs+start.contacts,0);
    assert.equal(start.residents,35);
    const failedRoutes=start.routeAudit.filter(r=>!r.ok);
    console.log('NPC-004/T1 route audit '+JSON.stringify({legacy,residents:new Set(start.routeAudit.map(r=>r.id)).size,edges:start.routeAudit.length,failed:failedRoutes}));
    assert.equal(new Set(start.routeAudit.map(r=>r.id)).size,35);
    const failedContacts=start.contactAudit.filter(a=>!a.ok);
    console.log('NPC-004/T1 contact audit '+JSON.stringify({legacy,expected:start.contactExpected,registered:start.contactAudit.length,failed:failedContacts}));
    assert.equal(start.contactAudit.length,start.contactExpected);
    assert.equal(new Set(start.contactAudit.map(a=>a.id)).size,start.contactExpected);
    assert.deepEqual(failedRoutes,[],'Unreachable resident anchors: '+JSON.stringify(failedRoutes));
    assert.deepEqual(failedContacts,[],'Unreachable prop contacts: '+JSON.stringify(failedContacts));
    // NPC-004/T4: every occupation worker's merchant pickup slot must be a resolved, walkable, handoff-range anchor.
    const pickupAudit=await page.evaluate(jobs=>{
      const d=window.__dev,out=[],merchant=d.folk.list.find(n=>n.def.id==='starter-vendor-01');
      const spot=(n,place)=>d.folk.spot(n,[0,place,'work']);
      const edge=(n,from,to)=>{
        const r={id:n.def.id,from,to,ok:false};
        if(d.folk.unresolvedPlaces.has(from)||d.folk.unresolvedPlaces.has(to))return {...r,reason:'unresolved_anchor'};
        const s=spot(n,from),t=spot(n,to),p=d.folk.activityPoint(...s),q=d.folk.activityPoint(...t);
        if(!p||!q)return {...r,reason:'invalid_endpoint'};
        const path=d.folk.validActivityPath(p,[t])?[t]:d.folk.nav.path(p.x,p.z,q.x,q.z);
        if(!path?.length)return {...r,reason:'no_path'};
        if(Math.hypot(path.at(-1)[0]-q.x,path.at(-1)[1]-q.z)>.02)return {...r,reason:'wrong_endpoint'};
        if(!d.folk.validActivityPath(p,path))return {...r,reason:'blocked_segment'};
        return {...r,ok:true};
      };
      for(const c of jobs){
        const n=d.folk.list.find(x=>x.def.id===c.id);
        if(!n){out.push({id:c.id,ok:false,reason:'missing_resident'});continue;}
        for(const [shop,base] of [['market','craft_market'],['northTrade','craft_north']]){
          const slot=c.slot?base+'_'+c.slot:base;
          out.push(edge(n,c.place,slot),edge(n,slot,c.place));
          // Merchant must be 1-4 m from the slot with a clear segment, as the handoff guard requires.
          const m=d.folk.activityPoint(...spot(merchant,shop)),q=d.folk.activityPoint(...spot(n,slot));
          const dist=m&&q?Math.hypot(m.x-q.x,m.y-q.y,m.z-q.z):NaN;
          out.push({id:c.id,from:shop,to:slot,dist,ok:dist>=1&&dist<=4&&d.folk.validActivityPath(m,[spot(n,slot)]),reason:'handoff_range'});
        }
      }
      // Existing handoff pairs (herb supply, kitchen provisioning, farm delivery, joint carpentry): same 1-4 m, clear-segment rule.
      const pair=(aId,aPlace,bId,bPlace)=>{
        const A=d.folk.list.find(n=>n.def.id===aId),B=d.folk.list.find(n=>n.def.id===bId);
        const r={id:aId+'>'+bId,from:aPlace,to:bPlace,ok:false};
        if(!A||!B)return {...r,reason:'missing_resident'};
        if(d.folk.unresolvedPlaces.has(aPlace)||d.folk.unresolvedPlaces.has(bPlace))return {...r,reason:'unresolved_anchor'};
        const sa=spot(A,aPlace),sb=spot(B,bPlace),p=d.folk.activityPoint(...sa),q=d.folk.activityPoint(...sb);
        const dist=p&&q?Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z):NaN;
        return {...r,dist,ok:dist>=1&&dist<=4&&d.folk.validActivityPath(p,[sb]),reason:'handoff_range'};
      };
      for(const [aId,aPlace,bId,bPlace] of [
        ['starter-herbalist-01','herbalist','starter-worker-farm-05','supply_pickup'],
        ['starter-worker-farm-05','supply_market','starter-vendor-01','market'],
        ['starter-worker-farm-05','supply_north','starter-vendor-01','northTrade'],
        ['starter-cook-01','kitchen_market','starter-vendor-01','market'],
        ['starter-cook-01','kitchen_north','starter-vendor-01','northTrade'],
        ['starter-cook-01','kitchen_farm','starter-farmer-01','farm'],
        ['starter-farmer-01','farm_kitchen','starter-cook-01','restaurant'],
        ['starter-worker-workshop-03','assist_carpenter','starter-carpenter-01','carpenter']
      ])out.push(pair(aId,aPlace,bId,bPlace));
      return out;
    },STARTER_CRAFT_JOBS);
    const failedPickups=pickupAudit.filter(r=>!r.ok);
    console.log('NPC-004/T4 pickup audit '+JSON.stringify({legacy,workers:new Set(pickupAudit.map(r=>r.id)).size,checks:pickupAudit.length,failed:failedPickups}));
    assert.deepEqual(failedPickups,[],'Unreachable occupation pickup anchors: '+JSON.stringify(failedPickups));
    // Direct production checks. No long-running artificial day simulation.
    const lifecycle=await page.evaluate(()=>{
      const d=window.__dev,folk=d.folk,r=folk.living;
      if(!r?.ok)throw Error('Managed starter runtime unavailable');
      const snap=r.snapshot(),before=folk.list.map(n=>[n.def.id,n.x,n.y,n.z]);
      folk.settle(d.clock.hour);
      const unchanged=JSON.stringify(before)===JSON.stringify(folk.list.map(n=>[n.def.id,n.x,n.y,n.z]));
      folk.update(.016,performance.now()/1000,d.clock.hour,d.player,d.camera.position,d.camera);
      const failures=folk.list.flatMap(n=>{
        const p=r.position(n.def.id),job=r.activity(n.def.id);
        return !p||!job||!folk.activityPoint(p.x,p.z,p.y)||d.playerContacts(p.x,p.z,p.y).length||n.path?[n.def.id]:[];
      });
      return {managed:snap.managed.length,jobs:snap.state.scheduler.length,unique:new Set(snap.state.scheduler.map(j=>j.npcId)).size,unchanged,failures,contact:folk.workContacts.workshop?.id??null,seat:folk.workContacts['rest_starter-cook-01']?.id??null};
    });
    console.log('NPC-004/T2 live authority '+JSON.stringify({legacy,...lifecycle}));
    assert.equal(lifecycle.managed,35);assert.equal(lifecycle.jobs,35);assert.equal(lifecycle.unique,35);
    assert(lifecycle.unchanged);assert.deepEqual(lifecycle.failures,[]);
    // Source clip selection is verified separately in the Node gate; the
    // real prop must be selected before the actor can play the hammer sequence.
    assert.equal(lifecycle.contact,'smithy_01:anvil');
    assert(lifecycle.seat?.startsWith('restaurant_01:seat-'),'Missing actual cook rest seat');
    assert(start.placements.length>40);assert(start.placements.some(p=>p.id==='v14-guild_01-roof'));assert(start.placements.every(p=>p.active));
    assert.deepEqual(start.merchants.map(m=>m.id),['starter-vendor-01','starter-smith-01']);
    assert(start.merchants.every(m=>m.offers>0&&m.finite&&m.clear));
    assert(!start.kael&&start.regionActive);
    assert(start.coast>40&&start.river===1&&start.roads>0);
    assert(start.mapWaypoints.includes('북쪽 고원')&&!start.mapWaypoints.includes('카엘 항구'));
    assert(Math.abs(start.floor-start.pos[1])<.1);
    const sculptedHeights=[68.5204,300.1625,81.1931];
    for(const [i,{y,support}] of start.landscape.entries()){
      assert(Math.abs(y-sculptedHeights[i])<.02,JSON.stringify(start.landscape));
      assert(Math.abs(y-support)<.02,JSON.stringify(start.landscape));
    }
    assert(start.living&&start.living.version===1);
    assert.equal(start.saved.livingWorldRegionId,'sernbeld-starter');
    assert.equal(start.opponents.length,2);assert(start.opponents.every(e=>e.alive&&e.registered));
    if(legacy){
      assert.equal(start.money,17);
      assert.equal(start.flowers,3);
      assert.deepEqual(start.saved.retiredKaelLocation.pos,old.pos);
      assert.deepEqual(start.saved.retiredKaelLocation.waypoints,old.waypoints);
      assert.deepEqual(start.saved.retiredKaelLocation.picked,old.picked);
      assert.deepEqual(start.saved.requests,old.requests);
      assert.deepEqual(start.saved.guild,old.guild);
      assert.deepEqual(start.saved.regionEntities.sernbeld,old.regionEntities.sernbeld);
      assert.deepEqual(start.saved.retiredKaelLivingWorld,old.livingWorld);
      assert(start.living.nextSerial>=old.livingWorld.nextSerial);
    }
    await completeCharacterCreation(page);
    for(let i=0;i<6&&await page.locator('#intro').isVisible();i++)await page.locator('#intro').click();
    const map=await page.evaluate(()=>{
      const {fullMap,player}=window.__dev;
      fullMap.open();
      const hasTerrain=!!fullMap.raster;
      const discovered=fullMap.discovered().map(w=>w.name);
      if(discovered.includes('북쪽 고원')){
        fullMap.selectWaypoint(fullMap.discovered().find(w=>w.name==='북쪽 고원'));
        document.getElementById('mapTravelBtn').click();
      }
      fullMap.close();
      return {hasTerrain,discovered,x:player.pos.x,z:player.pos.z};
    });
    assert(map.hasTerrain);
    if(legacy){
      assert.deepEqual(map.discovered,['북쪽 고원']);
      assert(map.x===203&&map.z===-777,JSON.stringify(map));
    }
    const services=await page.evaluate(()=>{
      const d=window.__dev,n=d.folk.list.find(n=>n.def.role==='vendor'),choices=()=>d.society.choices(n.def);
      d.player.teleport(n.x+1.5,n.z,Math.PI/2);d.frame(performance.now()+50);
      const accept=choices().find(c=>c.id==='living.request.accept');
      if(!accept)throw Error('Missing starter delivery');
      const balance=d.inventory.balance();
      if(!d.society.executeChoice(n.def,accept).ok)throw Error('Starter delivery acceptance failed');
      d.ui.closeSpeech();
      d.inventory.add('roadside_mugwort',2,60);
      const submit=choices().find(c=>c.id==='living.request.submit');
      if(!submit||!d.society.executeChoice(n.def,submit).ok)throw Error('Starter delivery submission failed');
      d.ui.closeSpeech();
      d.inventory.add('roadside_mugwort',1,60);
      const sell=choices().find(c=>c.id==='shop.sell'&&c.itemId==='roadside_mugwort');
      if(!sell||!d.society.executeChoice(n.def,sell).ok)throw Error('Starter merchant sale failed');
      d.ui.closeSpeech();
      return {delta:d.inventory.balance()-balance,count:d.inventory.count('roadside_mugwort'),request:d.livingWorld.snapshot().state.requests.find(q=>q.npcId===n.def.id)};
    });
    assert(services.delta>6&&services.count===0&&services.request?.state==='fulfilled');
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
    assert.deepEqual(after.saved.retiredKaelLivingWorld,start.saved.retiredKaelLivingWorld);
    assert(after.saved.livingWorld.requests.some(q=>q.id===services.request.id&&q.state==='fulfilled'));
    assert.deepEqual(retiredRequests,[],'Production boot requested retired content');
    assert.deepEqual(errors,[]);
    await context.close();
  }
  console.log('PASS starter real browser: fresh and legacy saves, valid spawn, no Kael registrations/assets, motion lab isolation and return');
}finally{await browser?.close();server.kill();}

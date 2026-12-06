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
    // Actual settlement across a time skip, including hidden home positions.
    // This only inspects the same production actors and restores their
    // presentation state before the existing service/region lifecycle E2E.
    const lifecycle=await page.evaluate(()=>{
      const d=window.__dev,folk=d.folk,queue=[...folk.queue];
      const before=folk.list.map(n=>({...n}));
      try{
        return [3,9,13,21,23].map(hour=>{
          folk.settle(hour);
          const failures=folk.list.flatMap(n=>{
            const p=folk.activityPoint(n.x,n.z,n.y),target=folk.spot(n,n.entry);
            const reasons=[];
            if(!p||Math.abs(p.y-n.y)>.08)reasons.push('invalid_ground');
            if(n.routeFailure)reasons.push(n.routeFailure);
            if(Math.hypot(n.x-target[0],n.z-target[1])>.03)reasons.push('wrong_anchor');
            if(d.playerContacts(n.x,n.z,n.y).length)reasons.push('player_body_overlap');
            if(n.hidden!==(n.entry[1]==='home'))reasons.push('wrong_visibility');
            return reasons.length?[{id:n.def.id,reasons}]:[];
          });
          return {hour,residents:folk.list.length,failures};
        });
      }finally{folk.list.forEach((n,i)=>Object.assign(n,before[i]));folk.queue=queue;}
    });
    console.log('NPC-004/T1 settle audit '+JSON.stringify({legacy,lifecycle}));
    assert(lifecycle.every(r=>r.residents===35&&!r.failures.length),'Unsafe resident time-skip settlement: '+JSON.stringify(lifecycle));
    // Test the existing managed scheduler on the actual registered starter
    // terrain and resident anchors. Clone the live save; never install the
    // pilot into the player's persistent world until its direct gates pass.
    if(!legacy){
      const result=await page.evaluate(async ()=>{
        const d=window.__dev,folk=d.folk,region=d.region;
        const [{createLivingWorldRuntime},{createStarterLivingContent},{buildLogicalRoute}]=await Promise.all([
          import(new URL('src/core/living-world-runtime.js',location.href)),import(new URL('src/core/world-layout.js',location.href)),import(new URL('src/core/npc-movement.js',location.href))
        ]);
        const before=JSON.stringify(d.Save.data);
        const save={data:JSON.parse(before),write:()=>true};
        const clock={day:1,hour:3};
        const tick=save.data.livingWorld.worldTick;
        clock.day=1+Math.floor(tick/1440);clock.hour=(tick%1440+.01)/60;
        const defs=Object.fromEntries(d.inventory.findDefinitions().map(v=>[v.id,v]));
        const residents=folk.list.map(n=>({...n.def,position:{x:n.x,y:n.y,z:n.z}}));
        const byId=new Map(folk.list.map(n=>[n.def.id,n]));
        const positionFor=({npcId,placeId})=>{
          const n=byId.get(npcId),key=placeId==='home'?n?.def.homePlace:placeId;
          const p=placeId==='home'?n?.home:region.places[placeId];
          return p&&!folk.unresolvedPlaces.has(key)?folk.activityPoint(...p):null;
        };
        let calls=0,routeFailures=0;
        const validateSegment=(a,b)=>folk.activitySegment(a,b);
        const opts={save,clock,getDefinitions:()=>defs,regionId:region.id,residents,places:Object.keys(region.places),
          content:createStarterLivingContent(region.id,{managedResidents:true}),positionFor,
          routeFor({npcId,from,placeId,metersPerTick}){
            calls++;const to=positionFor({npcId,placeId});
            if(!to){routeFailures++;return {ok:false,reason:'unreachable'};}
            const r=buildLogicalRoute({regionId:region.id,from,to,metersPerTick,validateSegment,findPath(a,b){
              if(validateSegment(a,b))return [b];
              const path=folk.nav.path(a.x,a.z,b.x,b.z);
              if(!path?.length)return null;
              let prev=a.y;
              const points=[];
              for(const [x,z] of path){const p=folk.activityPoint(x,z,prev);if(!p)return null;points.push(p);prev=p.y;}
              return points;
            }});
            if(!r.ok)routeFailures++;
            return r;
          },
          validateRoute:route=>route.regionId===region.id&&route.points.every((p,i)=>i===0?!!folk.activityPoint(p.x,p.z,p.y):validateSegment(route.points[i-1],p))
        };
        const runtime=createLivingWorldRuntime(opts);
        if(!runtime.ok)throw Error('T2 live geometry init '+JSON.stringify(runtime));
        const maxSlices=500,errors=[],completed=new Set(),moved=new Set(),kinds=new Set(),timings=[];
        let prevPositions=new Map(residents.map(n=>[n.id,n.position]));
        for(let t=tick;t<=tick+1440;t+=60){
          clock.day=1+Math.floor(t/1440);clock.hour=(t%1440+.01)/60;
          let settled=false;
          for(let i=0;i<maxSlices;i++){
            const start=performance.now(),r=runtime.update();timings.push(performance.now()-start);
            if(!r.ok)throw Error('T2 scheduler '+JSON.stringify(r));
            if(!r.pending){settled=true;break;}
          }
          if(!settled)throw Error('T2 hourly backlog');
          const jobs=save.data.livingWorld.scheduler;
          if(jobs.length!==35||new Set(jobs.map(j=>j.npcId)).size!==35)errors.push({t,reason:'duplicate_or_missing_job'});
          for(const n of residents){
            const p=runtime.position(n.id),status=runtime.activity(n.id);
            if(!p||!status){errors.push({t,id:n.id,reason:'missing_state'});continue;}
            const ground=folk.activityPoint(p.x,p.z,p.y);
            if(!ground||Math.abs(ground.y-p.y)>.6)errors.push({t,id:n.id,reason:'unsafe_position'});
            const old=prevPositions.get(n.id);
            if(Math.hypot(old.x-p.x,old.y-p.y,old.z-p.z)>.05)moved.add(n.id);
            prevPositions.set(n.id,p);kinds.add(status.kind);
            if(save.data.npcStates[n.id].lastActionResult?.ok)completed.add(n.id);
            if(status.phase==='running'&&!status.travel&&['work','rest'].includes(status.kind)){
              const target=positionFor({npcId:n.id,placeId:status.placeId});
              if(!target||Math.hypot(target.x-p.x,target.y-p.y,target.z-p.z)>.03)errors.push({t,id:n.id,reason:'work_without_arrival'});
            }
          }
        }
        timings.sort((a,b)=>a-b);
        return {managed:runtime.snapshot().managed.length,completed:completed.size,moved:moved.size,kinds:[...kinds],routeCalls:calls,routeFailures,errors,unchanged:before===JSON.stringify(d.Save.data),p95SliceMs:timings[Math.floor((timings.length-1)*.95)],maxSliceMs:timings.at(-1)};
      });
      console.log('NPC-004/T2 actual-world 24h '+JSON.stringify(result));
      assert.equal(result.managed,35);assert.equal(result.completed,35);
      assert(result.moved>=25&&result.kinds.includes('work')&&result.kinds.includes('rest'));
      assert.deepEqual(result.errors,[]);assert(result.unchanged,'Pilot changed live save');
    }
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

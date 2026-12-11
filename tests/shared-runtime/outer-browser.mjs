import assert from 'node:assert/strict';
import {readFileSync,createReadStream,statSync} from 'node:fs';
import {createServer} from 'node:http';
import {resolve,sep} from 'node:path';
import {createRequire} from 'node:module';
import {openAuthority} from '../../platform/web/host.mjs';
import factory from '../../native/shared-runtime/build/authority-wasm/authority_preview.mjs';
const require=createRequire(resolve(process.env.SB_BROWSER_PREFIX,'package.json')),{chromium}=require('playwright');
const root=resolve('native/shared-runtime/build/authority-preview-web'),build=resolve('native/shared-runtime/build');
const read=p=>readFileSync(resolve(root,'generated',p)),scene=read('region-outer/scene.txt').toString(),meta=JSON.parse(read('region-outer/scene.json')),glb=read('town/world.glb'),open=s=>openAuthority(factory,s,glb,{secret:[91,0]});
const server=createServer((req,res)=>{try{const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=resolve(root,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(root+sep)||!statSync(file).isFile())throw Error('not found');const type=file.endsWith('.mjs')||file.endsWith('.js')?'text/javascript':file.endsWith('.html')?'text/html':file.endsWith('.wasm')?'application/wasm':file.endsWith('.json')?'application/json':'application/octet-stream';res.writeHead(200,{'Content-Type':type});createReadStream(file).pipe(res);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser,page,status,state,phase='authority fixtures';const errors=[];
try{
 const base=await open(scene);let shoreZ,home,homePos;
 try{for(let z=-1000;z<=1000;z+=20)if([1278,1282,1290].every(x=>base.floor(x,z,1000)<-5&&base.water(x,z)===0)){shoreZ=z;break;}assert(shoreZ!==undefined);
  for(let i=0;i<12;i++)base.step(1,0);for(let i=0;i<90;i++)base.step(0,0);home=base.save();homePos=base.state();
 }finally{base.close();}
 const lines=scene.split('\n');lines[4+meta.water.length]=[1279500,shoreZ*1000,0,1].join(' ');
 const probe=await open(lines.join('\n'));let shore,shorePos;
 try{for(let i=0;i<180;i++)probe.step(0,0);probe.step(.2,0);for(let i=0;i<90;i++)probe.step(0,0);shorePos=probe.state();assert(shorePos[0]<1280&&shorePos[10]===1);shore=probe.save();}finally{probe.close();}
 const verify=await open(scene);try{assert(verify.restore(shore));assert.deepEqual(verify.state(),shorePos);assert.equal(verify.save(),shore);}finally{verify.close();}
 const keys=[['region','v2'],['region-highland','v3'],['region-roof','v4']],old={};for(const [dir,v] of keys){const h=await open(read(dir+'/scene.txt'));try{h.step(1,0);old['sernbeld.authority.preview.v1.region.'+v]=h.save();}finally{h.close();}}
 browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});page=await browser.newPage({viewport:{width:900,height:540},hasTouch:true,isMobile:true,deviceScaleFactor:1});
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/THREE.WebGLProgram|Shader Error|VALIDATE_STATUS|GL_INVALID_OPERATION/.test(m.text()))errors.push(m.text());});
 status=page.locator('#status');state=()=>status.evaluate(e=>Object.fromEntries(Object.entries(e.dataset).map(([k,v])=>[k,['message','ready'].includes(k)?v:Number(v)])));const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:120000});
 const url='http://127.0.0.1:'+server.address().port+'/?scene=region',key='sernbeld.authority.preview.v1.region.v5';
 const ready=async()=>{await wait(()=>['true','false'].includes(document.querySelector('#status').dataset.ready));assert.equal(await status.getAttribute('data-ready'),'true',await status.textContent());};
 const load=async save=>{await page.evaluate(({key,save})=>localStorage.setItem(key,save),{key,save});await page.locator('#load').click();};
 phase='initial load';await page.goto(url);await ready();await page.evaluate(old=>Object.entries(old).forEach(([k,v])=>localStorage.setItem(k,v)),old);
 await wait(()=>{const d=document.querySelector('#status').dataset;return +d.sourceKitApplied>0&&+d.sourceKitDraws>0&&+d.chunks>0;});
 const start=await state();assert.equal(start.outerTiles,meta.outer.render.tiles);assert.equal(start.outerSeamTriangles,meta.outer.render.diagnostics.seamTriangles);assert.equal(start.sourceFarTriangles,meta.outer.render.farTriangles);assert.equal(start.outerNear,0);assert.equal(start.highlandParts,393);assert.equal(start.sourceKitMaterials,6);const grounding=JSON.parse(read('town/smithy-grounding.json'));assert.equal(start.smithyGroundingMeshes,grounding.meshes.length);assert(grounding.boxes>0,'Original terrain-dependent smithy grounding must not be empty');assert.equal(start.regionCoveredTiles,64);assert(start.regionTiles>0&&start.regionCoarseTiles>0&&start.regionCached>=start.regionTiles+start.regionCoarseTiles);
 phase='coast restore';await load(shore);await wait(({x,z})=>{const d=document.querySelector('#status').dataset;return d.message==='Restored'&&Math.hypot(+d.x-x,+d.z-z)<.2&&+d.swim===1&&+d.outerNear>0;},{x:shorePos[0],z:shorePos[2]});
 phase='coast crossing';await page.bringToFront();await page.keyboard.down('d');try{await wait(()=>{const d=document.querySelector('#status').dataset;return +d.x>1280.25&&+d.swim===1&&+d.outerNearDraws>0;});}finally{await page.keyboard.up('d');}
 await page.locator('#save').click();await wait(()=>document.querySelector('#status').dataset.message==='Saved');const crossed=await state(),saved=await page.evaluate(key=>localStorage.getItem(key),key);assert(saved.startsWith('SBSAVE8 '));
 await page.screenshot({path:resolve(build,'authority-region-outer.png'),timeout:90000});
 phase='coast eviction';await load(home);await wait(({x,z,e})=>{const d=document.querySelector('#status').dataset;return d.message==='Restored'&&Math.hypot(+d.x-x,+d.z-z)<.2&&+d.outerNear===0&&+d.outerEvictions>e;},{x:homePos[0],z:homePos[2],e:crossed.outerEvictions});
 const evicted=await state();phase='coast reload';await load(saved);await wait(({x,z,n})=>{const d=document.querySelector('#status').dataset;return d.message==='Restored'&&+d.x>1280&&Math.abs(+d.z-z)<.2&&+d.outerNearDraws>0&&+d.outerLoads>n;},{x:crossed.x,z:crossed.z,n:evicted.outerLoads});
 const reloaded=await state();
 // Measure a real playable high-detail land position, not just the coast.
 const terrain=JSON.parse(read('region-outer/outer-render.json'));
 const dense=terrain.tiles.filter(t=>t.detail>=256);assert(dense.length>0);
 const probes=terrain.holdoutProbes.filter(([x,z,y])=>y>=0&&Math.abs(x)<=1499&&Math.abs(z)<=1499&&dense.some(t=>x>=t.bounds[0]&&x<=t.bounds[2]&&z>=t.bounds[1]&&z<=t.bounds[3]));
 assert(probes.length>0,'No playable high-detail land probe');
 const cost=([x,z])=>terrain.tiles.filter(t=>Math.hypot(Math.max(0,t.bounds[0]-x,x-t.bounds[2]),Math.max(0,t.bounds[1]-z,z-t.bounds[3]))<110).reduce((n,t)=>n+2*t.detail*t.detail,0);
 // Select a maximum-residency point on stable land using actual authority
 // floor samples. The previous first maximum was a steep coast that slid
 // 0.867 m into water during the 240-tick stationary check.
 const rankingHost=await open(scene);let ranked;
 try{ranked=probes.map(q=>{const [x,z,y]=q,hs=[[-.4,0],[.4,0],[0,-.4],[0,.4]].map(([dx,dz])=>rankingHost.floor(x+dx,z+dz,y+10));
  return {q,cost:cost(q),slope:hs.every(Number.isFinite)?Math.max(...hs.map(h=>Math.abs(h-y))):Infinity};}).sort((a,b)=>b.cost-a.cost||a.slope-b.slope);}
 finally{rankingHost.close();}
 const [hotX,hotZ]=ranked[0].q;assert(Number.isFinite(ranked[0].slope));
 const hotLines=scene.split('\n');hotLines[4+meta.water.length]=[Math.round(hotX*1000),Math.round(hotZ*1000),0,1].join(' ');
 phase='dense authority fixture';
 const hotHost=await open(hotLines.join('\n'));let hotSave,hotPos;
 try{
  for(let i=0;i<120;i++)hotHost.step(0,0);
  // A modified spawn is only a fixture, not the canonical initial entity.
  // Commit a real small movement so the delta save contains the player row.
  // Do not relax the restore parser or fabricate a serialized entity.
  for(let i=0;i<6;i++)hotHost.step(.2,0);
  for(let i=0;i<240;i++)hotHost.step(0,0);
  hotSave=hotHost.save();hotPos=hotHost.state();
  assert(Math.hypot(hotPos[0]-hotX,hotPos[2]-hotZ)<.5&&hotPos[8]&&!hotPos[10]&&hotPos[4]>0,'Dense land spawn must remain grounded with a committed entity revision: '+JSON.stringify(hotPos));
 }finally{hotHost.close();}
 const hotVerify=await open(scene);
 try{
  assert(hotVerify.restore(hotSave),'Dense fixture must restore in canonical scene before browser load');
  assert.deepEqual(hotVerify.state(),hotPos);assert.equal(hotVerify.save(),hotSave);
  for(let i=0;i<240;i++)hotVerify.step(0,0);
  const p=hotVerify.state();assert(Math.hypot(p[0]-hotPos[0],p[2]-hotPos[2])<.001&&p[8]&&!p[10],'Canonical dense save must remain grounded');
 }finally{hotVerify.close();}
 console.log('PASS dense canonical save and stationary replay',JSON.stringify({hotX,hotZ,hotPos,estimatedNearTriangles:cost([hotX,hotZ])}));
 phase='dense baseline eviction';await load(home);await wait(()=>+document.querySelector('#status').dataset.outerNear===0);
 phase='dense browser restore';await load(hotSave);
 await wait(({x,z})=>{const d=document.querySelector('#status').dataset;return d.message==='Restored'&&Math.hypot(+d.x-x,+d.z-z)<.5&&+d.ground===1&&+d.swim===0;},{x:hotPos[0],z:hotPos[2]});
 const restoredDense=await state();console.log('DENSE_BROWSER_RESTORE',JSON.stringify(restoredDense));
 phase='dense browser draw';await wait(()=>{const d=document.querySelector('#status').dataset;return +d.outerNear>0&&+d.outerNearDraws>0;});
 const hot=await state();assert(hot.outerTriangles>=cost([hotPos[0],hotPos[2]])&&hot.outerTriangles>crossed.outerTriangles,'High-detail residency was not exercised');
 phase='dense frame sampling';
 const frameMs=await page.evaluate(()=>new Promise(resolve=>{const values=[];let last;function tick(now){if(last!==undefined)values.push(now-last);last=now;if(values.length===12)resolve(values);else requestAnimationFrame(tick);}requestAnimationFrame(tick);}));
 assert(frameMs.every(t=>Number.isFinite(t)&&t>0));
 console.log('OUTER_DENSE_BROWSER_COST',JSON.stringify({hotX,hotZ,estimatedNearTriangles:cost([hotX,hotZ]),hot,frameMs,packedBytes:terrain.bytes}));
 phase='dense final eviction';await load(home);await wait(()=>+document.querySelector('#status').dataset.outerNear===0);const afterHot=await state();assert(afterHot.outerEvictions>hot.outerEvictions);
 // Preserve the original local river underwater uniform in the promoted scene.
 phase='river shader fixture';const riverAuthority=await open(scene);let riverPoint;
 try{
  riverPoint=meta.riverPaths.flatMap(r=>r.pts).find(([x,z])=>{
   const y=riverAuthority.water(x,z),g=riverAuthority.floor(x,z,1000);
   return y!==null&&y>0&&y-g>1.6&&Math.abs(x)<1279&&Math.abs(z)<1279&&[[-3,0],[3,0],[0,-3],[0,3]].every(([dx,dz])=>riverAuthority.water(x+dx,z+dz)>0);
  });assert(riverPoint,'No deep positive source river');
  const [rx,rz]=riverPoint,riverY=riverAuthority.water(rx,rz),riverRows=scene.split('\n');
  riverRows[4+meta.water.length]=[Math.round(rx*1000),Math.round(rz*1000),0,1].join(' ');
  const swimmer=await open(riverRows.join('\n'));let riverSave,riverPos;
  try{for(let i=0;i<180;i++)swimmer.step(0,0);riverPos=swimmer.state();assert(riverPos[10]);riverSave=swimmer.save();}finally{swimmer.close();}
  assert(riverAuthority.restore(riverSave));assert.deepEqual(riverAuthority.state(),riverPos);assert.equal(riverAuthority.save(),riverSave);
  phase='default river restore';await load(riverSave);await wait(({x,z})=>{const d=document.querySelector('#status').dataset;return d.message==='Restored'&&Math.hypot(+d.x-x,+d.z-z)<.2&&+d.swim===1;},{x:riverPos[0],z:riverPos[2]});
  phase='river underwater look';await page.mouse.move(850,300);await page.mouse.down();try{await page.mouse.move(850,100,{steps:3});}finally{await page.mouse.up();}
  await wait(y=>{const d=document.querySelector('#status').dataset;return +d.cameraY<y-.2&&+d.swim===1;},riverY);
  const submerged=await state(),water=riverAuthority.water(submerged.cameraX,submerged.cameraZ);
  assert(water!==null&&water>0&&submerged.cameraY<water);
  assert(Math.abs(submerged.underwaterSurface-water)<1e-6,'Local river surface must drive original underwater shader');
  console.log('PASS promoted region local river underwater uniform',JSON.stringify({water,cameraY:submerged.cameraY,shaderSurface:submerged.underwaterSurface}));
 }finally{riverAuthority.close();}
 // The explicit outer route remains a compatible alias; the baseline
 // visual kit is a rollback only, not a different authority/save identity.
 phase='outer alias baseline rollback';
 await page.evaluate(({key,saved})=>localStorage.setItem(key,saved),{key,saved});
 await page.goto(url.replace('?scene=region','?scene=region-outer&kit=baseline'));await ready();
 const alias=await state();assert.equal(alias.outerTiles,start.outerTiles);assert.equal(alias.sourceKitMaterials,0);
 await page.locator('#load').click();
 await wait(({x,z})=>{const d=document.querySelector('#status').dataset;return d.message==='Restored'&&Math.hypot(+d.x-x,+d.z-z)<.2&&+d.swim===1&&+d.outerNearDraws>0;},{x:crossed.x,z:crossed.z});
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),saved);
 assert.deepEqual(await page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),Object.keys(old)),old);assert.equal(errors.length,0,errors.join('\n'));
 console.log('PASS default region v5 and explicit outer baseline alias share save; legacy v2/v3/v4 preserved');
 console.log('PASS actual packaged outer crossing, original shader draw, LOD eviction/reload, independent saves and source kit',JSON.stringify({start,crossed,evicted,reloaded}));
 // All product smoke and preservation gates above use a single page.
 // Compare only after closing that renderer, and use a fresh browser process
 // per profile: no concurrent SwiftShader or background rAF workload.
 await browser.close();browser=null;page=null;status=null;
 const profiles={},townProfiles={};
 const b=meta.building,[bx,by,bz]=b.position,dx=Math.sin(b.yaw),dz=Math.cos(b.yaw),smithyRows=scene.split('\n');
 smithyRows[4+meta.water.length]=[Math.round((bx+dx*8)*1000),Math.round((bz+dz*8)*1000),0,1].join(' ');
 const sh=await open(smithyRows.join('\n'));let smithySave,smithyPos;
 try{for(let i=0;i<120;i++)sh.step(0,0);for(let i=0;i<6;i++)sh.step(-dx*.2,dz*.2);for(let i=0;i<120;i++)sh.step(0,0);smithySave=sh.save();smithyPos=sh.state();assert(smithyPos[8]&&!smithyPos[10]);}finally{sh.close();}
 const sv=await open(scene);try{assert(sv.restore(smithySave));assert.deepEqual(sv.state(),smithyPos);}finally{sv.close();}
 const sample=()=>page.evaluate(()=>new Promise(resolve=>{const frameMs=[],triangles=[],dpr=[],poses=[],innerTriangles=[],outerSubmitted=[],townSubmitted=[],townDraws=[],parts=[],resident=[];let last;function next(t){const d=document.querySelector('#status').dataset;if(last!==undefined){frameMs.push(t-last);triangles.push(+d.renderTriangles);dpr.push(+d.pixelRatio);poses.push([+d.x,+d.y,+d.z,+d.yaw,+d.outerTriangles,+d.regionCoveredTiles]);innerTriangles.push(+d.regionTriangles);outerSubmitted.push(+d.outerSubmittedTriangles);townSubmitted.push(+d.townSubmittedTriangles);townDraws.push(+d.townSubmittedDraws);parts.push(+d.townSplitParts);resident.push([+d.chunks,+d.chunkResidentBytes]);}last=t;if(frameMs.length===12)resolve({frameMs,triangles,dpr,poses,innerTriangles,outerSubmitted,townSubmitted,townDraws,parts,resident});else requestAnimationFrame(next);}requestAnimationFrame(next);}));
 for(const [name,query] of [['baseline','&lod=baseline&dpr=baseline&outerCull=baseline&townCull=baseline'],['source','&dpr=baseline&outerCull=baseline&townCull=baseline'],['partition','&dpr=baseline']]){
  phase='matched inner LOD '+name+' launch';
  browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  page=await browser.newPage({viewport:{width:900,height:540},hasTouch:true,isMobile:true,deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/THREE.WebGLProgram|Shader Error|VALIDATE_STATUS|GL_INVALID_OPERATION/.test(m.text()))errors.push(m.text());});
  status=page.locator('#status');state=()=>status.evaluate(e=>Object.fromEntries(Object.entries(e.dataset).map(([k,v])=>[k,['message','ready'].includes(k)?v:Number(v)])));
  await page.bringToFront();await page.goto(url+query);
  phase='matched inner LOD '+name+' ready';
  await page.waitForFunction(()=>['true','false'].includes(document.querySelector('#status')?.dataset.ready),null,{timeout:120000,polling:250});
  assert.equal(await status.getAttribute('data-ready'),'true',await status.textContent());
  console.log('MATCHED_BROWSER_LOD_READY',name,JSON.stringify(await state()));
  phase='matched inner LOD '+name+' restore';
  await page.evaluate(({key,save})=>{localStorage.setItem(key,save);document.querySelector('#load').click();},{key,save:hotSave});
  await page.waitForFunction(p=>{const d=document.querySelector('#status').dataset;return d.message==='Restored'&&Math.hypot(+d.x-p[0],+d.z-p[2])<.1&&+d.ground===1&&+d.outerNearDraws>0&&+d.chunks===0;},hotPos,{timeout:120000,polling:250});
  phase='matched inner LOD '+name+' sampling';
  profiles[name]=await sample();
  console.log('MATCHED_BROWSER_LOD_PROFILE',name,JSON.stringify(profiles[name]));
  if(name!=='baseline'){
   phase='matched town '+name+' restore and residency';
   await page.evaluate(({key,save})=>{localStorage.setItem(key,save);document.querySelector('#load').click();},{key,save:smithySave});
   await page.waitForFunction(p=>{const d=document.querySelector('#status').dataset;return d.message==='Restored'&&Math.hypot(+d.x-p[0],+d.z-p[2])<.1&&+d.ground===1&&+d.chunks>0&&+d.chunks===+d.chunkWanted&&+d.townSubmittedTriangles>0;},smithyPos,{timeout:240000,polling:250});
   townProfiles[name]=await sample();console.log('MATCHED_BROWSER_TOWN_PROFILE',name,JSON.stringify(townProfiles[name]));
  }
  await browser.close();browser=null;page=null;status=null;
 }
 for(const v of Object.values(profiles)){assert(v.dpr.every(x=>x===1));assert(v.poses.every(p=>Math.hypot(p[0]-hotPos[0],p[2]-hotPos[2])<.1&&p[3]===0&&p[4]===hot.outerTriangles&&p[5]===64));assert(v.frameMs.every(x=>Number.isFinite(x)&&x>0));assert(v.triangles.every(x=>Number.isFinite(x)&&x>0));}
 assert.equal(errors.length,0,errors.join('\n'));
 assert(profiles.partition.outerSubmitted.every((n,i)=>n<profiles.source.outerSubmitted[i]&&n>0),'Dense exact culling must reduce submitted geometry');
 const baseTown=townProfiles.source,splitTown=townProfiles.partition;
 for(const q of [baseTown,splitTown]){assert(q.dpr.every(x=>x===1));assert(q.poses.every(p=>Math.hypot(p[0]-smithyPos[0],p[2]-smithyPos[2])<.1&&p[3]===0&&p[5]===64));assert(q.resident.every(r=>r[0]===baseTown.resident[0][0]&&r[1]===baseTown.resident[0][1]));}
 assert(baseTown.parts.every(x=>x===0)&&splitTown.parts.every(x=>x>0));
 assert(splitTown.townSubmitted.every((n,i)=>n>0&&n<baseTown.townSubmitted[i]),'Exact town culling must reduce submitted geometry');
 console.log('MATCHED_BROWSER_LOD_COST',JSON.stringify(profiles));
 console.log('MATCHED_BROWSER_TOWN_COST',JSON.stringify(townProfiles));
}catch(e){console.error('OUTER_BROWSER_GATE_FAIL',phase,e);if(page&&status&&state)try{console.error('OUTER_BROWSER_STATE',JSON.stringify({phase,current:await state(),text:await status.textContent({timeout:5000}),errors}));}catch(diagnostic){console.error('OUTER_BROWSER_STATE_UNAVAILABLE',String(diagnostic));}throw e;}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}

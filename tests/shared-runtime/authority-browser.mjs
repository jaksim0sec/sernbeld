import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {createReadStream,statSync,readFileSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const require=createRequire(resolve(process.env.SB_BROWSER_PREFIX,'package.json'));
const {chromium}=require('playwright');
const root=fileURLToPath(new URL('../../native/shared-runtime/build/authority-preview-web/',import.meta.url));
const mime={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.wasm':'application/wasm','.json':'application/json','.txt':'text/plain','.glb':'model/gltf-binary'};
const server=createServer((req,res)=>{
  try{
    let pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    if(!file.startsWith(resolve(root)+sep)||!statSync(file).isFile())throw Error('missing');
    res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});
    createReadStream(file).pipe(res);
  }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
  const launch={headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']},errors=[],regionFailures=[];
  const observe=page=>{
page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log('browser '+m.type()+': '+m.text());if(m.type()==='error'&&/THREE.WebGLProgram|Shader Error|VALIDATE_STATUS|GL_INVALID_OPERATION/.test(m.text()))errors.push(m.text());});
  page.on('response',r=>{if(r.status()>=400)console.log('HTTP '+r.status()+' '+r.url());});
  };
  const readState=status=>status.evaluate(e=>Object.fromEntries(Object.entries(e.dataset).map(([k,v])=>[k,k==='message'||k==='ready'?v:Number(v)])));
  // Separate browser processes: the candidate's cold GL context, shader
  // compilation and unfinished streaming cannot affect the region smoke.
  const kitBrowser=await chromium.launch(launch);
  try{
    const page=await kitBrowser.newPage({viewport:{width:900,height:540},hasTouch:true,isMobile:true,deviceScaleFactor:1});
    observe(page);
    const status=page.locator('#status'),state=()=>readState(status),wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:30000});
   const kitMeta=JSON.parse(readFileSync(resolve(root,'generated/town-kit/manifest.json'),'utf8'));
   await page.goto('http://127.0.0.1:'+server.address().port+'/?scene=town');
   await page.waitForFunction(()=>['true','false'].includes(document.querySelector('#status').dataset.ready),{},{timeout:120000});
   assert.equal(await status.getAttribute('data-ready'),'true',await status.textContent());
   const k=await state();assert.equal(k.sourceKitMaterials,Object.keys(kitMeta.materials).length);assert.equal(k.chunkTotal,kitMeta.chunks.length);assert(k.sourceKitTextures>0);
   await wait(()=>+document.querySelector('#status').dataset.sourceKitApplied>0);
   for(let i=0;i<5&&!(await state()).sourceKitDraws;i++){
    await page.mouse.move(320,260);await page.mouse.down();await page.mouse.move(582,260,{steps:6});await page.mouse.up();
    const tick=(await state()).tick;await wait(t=>+document.querySelector('#status').dataset.tick>t+12,tick);
   }
   const rendered=await state();assert(rendered.sourceKitDraws>0&&rendered.chunks>0,'original V10 kit was not drawn');assert.equal(errors.length,0,errors.join('\n'));
   await page.screenshot({path:resolve(root,'../authority-town-kit.png'),timeout:90000});console.log('PASS Chromium original V10 kit material binding and draw',JSON.stringify(rendered));
  }catch(e){console.error('V10_KIT_GATE_FAIL',e);regionFailures.push('kit: '+e.message);}finally{await kitBrowser.close();}

  browser=await chromium.launch(launch);
  const context=await browser.newContext({viewport:{width:900,height:540},hasTouch:true,isMobile:true,deviceScaleFactor:1});
  const page=await context.newPage();observe(page);
  await page.goto('http://127.0.0.1:'+server.address().port);
  const status=page.locator('#status');
  await page.waitForFunction(()=>document.querySelector('#status').dataset.ready==='true',{},{timeout:60000});
  const state=()=>readState(status);
  const wait=async(fn,arg)=>page.waitForFunction(fn,arg,{timeout:30000});
 // Validate the new region independently of later encounter/rig routes.
  await page.goto('http://127.0.0.1:'+server.address().port+'/?scene=region-rock');
  await page.waitForFunction(()=>document.querySelector('#status').dataset.ready==='true',{},{timeout:120000});
  const full=await state();assert(full.regionTiles>0&&full.regionTiles<64&&full.regionCoarseTiles>0&&full.regionCoveredTiles===64&&full.sourceFarTriangles>0&&full.sourceRender===1&&full.sourceTextures===6&&full.riverMeshes>0&&full.sourceTrees>100&&full.sourceRocks===4695);
  await page.bringToFront();
  try{
   await page.waitForFunction(t=>+document.querySelector('#status').dataset.tick>t+12,full.tick,{timeout:90000});
   const before=await state();await page.keyboard.down('d');
   await page.waitForFunction(x=>+document.querySelector('#status').dataset.x>x+.4,before.x,{timeout:90000});
  }catch(e){console.error('REGION_MOVEMENT_GATE_FAIL',JSON.stringify({initial:full,current:await state(),text:await status.textContent(),errors}));throw e;}finally{await page.keyboard.up('d');}
  await page.locator('#save').click();await wait(()=>document.querySelector('#status').dataset.message==='Saved');
  const fullSave=await page.evaluate(()=>localStorage.getItem('sernbeld.authority.preview.v1.region.v2'));
  assert(fullSave?.startsWith('SBSAVE7 '));
  await page.locator('#load').click();await wait(()=>document.querySelector('#status').dataset.message==='Restored');
  await page.screenshot({path:resolve(root,'../authority-region.png'),timeout:90000});
  console.log('PASS Chromium full registered terrain tiles, original shaders, actual movement and save/load',JSON.stringify(await state()));
  const regionScene=readFileSync(resolve(root,'generated/region/scene.txt'),'utf8'),regionMeta=JSON.parse(readFileSync(resolve(root,'generated/region/scene.json'),'utf8'));
  assert.equal(regionMeta.nature.collidableRocks,3827);assert.equal(regionMeta.nature.deferredRocks,0);assert(regionScene.includes('\nSBROCK1 4 3827\n'));
  const sourceSamples=JSON.parse(readFileSync(resolve(root,'../authority-content/region/river-reference.json'),'utf8'));
  const waterPoint=sourceSamples.find(([x,z,y,g])=>y!==null&&y>0&&y-g>1.6&&Math.abs(x)<1279&&Math.abs(z)<1279);
  assert(waterPoint,'source river has no deep water test position');
  const [rx,rz,ry]=waterPoint,regionRows=regionScene.split('\n');
  regionRows[4+regionMeta.water.length]=[Math.round(rx*1000),Math.round(rz*1000),0,1].join(' ');
  const {openAuthority:openRegionAuthority}=await import('../../platform/web/host.mjs');
  const {default:regionFactory}=await import('../../native/shared-runtime/build/authority-wasm/authority_preview.mjs');
  const riverHost=await openRegionAuthority(regionFactory,regionRows.join('\n'),readFileSync(resolve(root,'generated/town/world.glb')),{secret:[91,0]});
  let riverSave;try{for(let i=0;i<180;i++)riverHost.step(0,0);assert.equal(riverHost.state()[10],1);riverSave=riverHost.save();}finally{riverHost.close();}
  await page.evaluate(save=>localStorage.setItem('sernbeld.authority.preview.v1.region.v2',save),riverSave);
  await page.locator('#load').click();
  await wait(({rx,rz})=>{const d=document.querySelector('#status').dataset;return d.message==='Restored'&&Math.hypot(+d.x-rx,+d.z-rz)<.05&&+d.swim===1&&+d.regionTiles>0&&+d.riverMeshes>0;},{rx,rz});
  await wait(t=>+document.querySelector('#status').dataset.tick>t+10,(await state()).tick);
  const river=await state();assert(Math.abs(river.y-(ry-1.32))<.08&&river.drawCalls>2&&river.sourceTrees===full.sourceTrees&&river.regionCoveredTiles===64&&river.sourceFarTriangles===full.sourceFarTriangles);
  await page.screenshot({path:resolve(root,'../authority-region-river.png'),timeout:90000});
  assert.equal(errors.length,0,errors.join('\n'));console.log('PASS Chromium loaded source river, swim surface, resident terrain and original shader',JSON.stringify(river));
  // Restore beside the source road tail, require streamed geometry and the
  // existing original town surface material adapter to apply its sidecar.
  const roadMeta=JSON.parse(readFileSync(resolve(root,'generated/region/roads/manifest.json'),'utf8'));
  const roadGLB=readFileSync(resolve(root,'generated/town/world.glb'));
  const roadRows=regionScene.split('\n'),roadHeights=Int32Array.from(roadRows[2].split(' '),Number),roadN=regionMeta.nx;
  const roadTerrain=(x,z)=>{const gx=(x+1280)/2.5,gz=(z+1280)/2.5,i=Math.floor(gx),j=Math.floor(gz),u=gx-i,v=gz-j,k=j*roadN+i;const [a,b,c,d]=[roadHeights[k],roadHeights[k+1],roadHeights[k+roadN],roadHeights[k+roadN+1]].map(v=>v/1000);return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);};
  // A synthetic relocated spawn is not an authored spawn. Saves are delta
  // snapshots: an unchanged player is omitted (revision zero), so cross-spawn
  // restore requires a real committed movement before saving.
  async function settledFixture(h,c,chunk){
   const origin=h.state();
   for(let i=0;i<12;i++)h.step(1,0);
   for(let i=0;i<90;i++)h.step(0,0);
   const a=h.state();for(let i=0;i<30;i++)h.step(0,0);const b=h.state();
   const fail=(reason)=>{console.log('REGION_FIXTURE_REJECT '+JSON.stringify({reason,x:c.x,z:c.z,chunk:chunk?.id,origin:origin.slice(0,4),settled:b.slice(0,4),ground:b[8],swim:b[10],slide:b[11]}));return null;};
   if(Math.hypot(b[0]-origin[0],b[2]-origin[2])<.01)return fail('no committed horizontal move');
   if(!b[8]||b[10]||b[11]||Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])>.002)return fail('not settled on ground');
   if(chunk&&!h.chunk(chunk.bounds,false))return fail('not resident');
   const save=h.save();const lines=save.split('\n');const player=lines.slice(2,2+Number(lines[1])).find(row=>row.startsWith('1 '));
   if(!player)return fail('no committed player delta');
   if(!h.restore(save))return fail('same-session restore rejected');
   assert.deepEqual(h.state(),b);assert.equal(h.save(),save);
   return {save,state:b};
  }
  try{
  const roadCandidates=[];
  for(const road of roadMeta.chunks){
   const cx=(road.bounds[0]+road.bounds[2])/2,cz=(road.bounds[1]+road.bounds[3])/2;
   for(const dx of [-6,0,6])for(const dz of [-6,0,6]){
    const x=cx+dx,z=cz+dz;if(Math.abs(x)>1277||Math.abs(z)>1277)continue;
    const y=roadTerrain(x,z),variation=Math.max(...[[1,0],[-1,0],[0,1],[0,-1]].map(([a,b])=>Math.abs(roadTerrain(x+a,z+b)-y)));
    if(y>3&&Number.isFinite(variation))roadCandidates.push({x,z,variation,road});
   }
  }
  roadCandidates.sort((a,b)=>a.variation-b.variation);
  let roadSave,roadSettled,roadTarget;
  // Sample the best positions across distinct chunks before retrying one chunk.
  const roadOrdered=roadMeta.chunks.flatMap(road=>roadCandidates.filter(c=>c.road===road).slice(0,1));
  for(const c of [...roadOrdered,...roadCandidates.filter(c=>!roadOrdered.includes(c))].slice(0,14)){
   roadRows[4+regionMeta.water.length]=[Math.round(c.x*1000),Math.round(c.z*1000),0,1].join(' ');
   const h=await openRegionAuthority(regionFactory,roadRows.join('\n'),roadGLB,{secret:[91,0]});
   try{
    const settled=await settledFixture(h,c,c.road);if(!settled)continue;
    const {save,state:s}=settled;
    const fresh=await openRegionAuthority(regionFactory,regionScene,roadGLB,{secret:[91,0]});
    try{if(!fresh.restore(save)){console.log('ROAD_CROSS_SPAWN_REJECT',c.road.id,s.slice(0,4));continue;}if(!fresh.chunk(c.road.bounds,false)){console.log('ROAD_CROSS_SPAWN_NOT_RESIDENT',c.road.id,s.slice(0,4));continue;}assert.deepEqual(fresh.state(),s);assert.equal(fresh.save(),save);}finally{fresh.close();}
    roadSave=save;roadSettled=s;roadTarget=c.road;break;
   }finally{h.close();}
  }
  assert(roadSettled,'no stable restorable road-tail position within authority residency');
  console.log('PASS road-tail cross-spawn authority restore and residency',{id:roadTarget.id,settled:roadSettled.slice(0,4),bounds:roadTarget.bounds});
  await page.evaluate(save=>localStorage.setItem('sernbeld.authority.preview.v1.region.v2',save),roadSave);await page.locator('#load').click();
  try{
   await wait(({x,z})=>{const d=document.querySelector('#status').dataset;return d.message==='Restored'&&Math.hypot(+d.x-x,+d.z-z)<.2;},{x:roadSettled[0],z:roadSettled[2]});
   await wait(()=>{const d=document.querySelector('#status').dataset;return +d.roadChunks>0&&+d.roadApplied>0;});
  }catch(e){console.error('Road restore/residency diagnostics',JSON.stringify(await state()),'expected',roadSettled,'errors',errors);throw e;}
  console.log('PASS Chromium restored source road-tail material and residency',JSON.stringify(await state()));
  }catch(e){console.error('ROAD_GATE_FAIL',e);regionFailures.push('road: '+e.message);}
  const roadSaveForCompatibility=await page.evaluate(()=>localStorage.getItem('sernbeld.authority.preview.v1.region.v2'));
  try{
  // Actual activated region render and save/reload at an authored ruin, not just
  // count the meshes while all of them are far outside the camera.
  const highlandScene=readFileSync(resolve(root,'generated/region-highland/scene.txt'),'utf8'),highlandMeta=JSON.parse(readFileSync(resolve(root,'generated/region-highland/scene.json'),'utf8'));
  assert.equal(highlandScene,readFileSync(resolve(root,'../authority-content/region/highland-scene.txt'),'utf8'));assert.equal(highlandMeta.baseIdentity,regionMeta.identity);
  const highlandParts=JSON.parse(readFileSync(resolve(root,'generated/region-highland/highland-parts.json'),'utf8'));
  const chosen=highlandParts.parts.filter(p=>p.site===highlandParts.sites[0]),xs=chosen.map(p=>p.transform.position[0]),zs=chosen.map(p=>p.transform.position[2]);
  const hx=(Math.min(...xs)+Math.max(...xs))/2,hz=(Math.min(...zs)+Math.max(...zs))/2;
  const highlandRows=highlandScene.split('\n'),hh=Int32Array.from(highlandRows[2].split(' '),Number),hn=highlandMeta.nx;
  const highlandTerrain=(x,z)=>{const gx=(x+1280)/2.5,gz=(z+1280)/2.5,i=Math.floor(gx),j=Math.floor(gz),u=gx-i,v=gz-j,k=j*hn+i;const [a,b,c,d]=[hh[k],hh[k+1],hh[k+hn],hh[k+hn+1]].map(v=>v/1000);return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);};
  const highlandRadius=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...zs)-Math.min(...zs))/2;
  const highlandCandidates=[];
  for(const d of [highlandRadius+18,highlandRadius+25,highlandRadius+32])for(let i=0;i<16;i++){
   const a=i*Math.PI/8,x=hx+Math.sin(a)*d,z=hz+Math.cos(a)*d;
   if(Math.abs(x)>1277||Math.abs(z)>1277)continue;
   const y=highlandTerrain(x,z),variation=Math.max(...[[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dz])=>Math.abs(highlandTerrain(x+dx,z+dz)-y)));
   if(y>3&&Number.isFinite(variation))highlandCandidates.push({x,z,variation});
  }
  highlandCandidates.sort((a,b)=>a.variation-b.variation);
  const highlandGLB=readFileSync(resolve(root,'generated/town/world.glb'));
  let highlandSave,highlandSettled;
  for(const c of highlandCandidates.slice(0,8)){
   highlandRows[4+highlandMeta.water.length]=[Math.round(c.x*1000),Math.round(c.z*1000),0,1].join(' ');
   const h=await openRegionAuthority(regionFactory,highlandRows.join('\n'),highlandGLB,{secret:[91,0]});
   try{
    const settled=await settledFixture(h,c);if(!settled)continue;
    const {save,state:s}=settled;
    const fresh=await openRegionAuthority(regionFactory,highlandScene,highlandGLB,{secret:[91,0]});
    try{if(!fresh.restore(save)){console.log('HIGHLAND_CROSS_SPAWN_REJECT',s.slice(0,4));continue;}assert.deepEqual(fresh.state(),s);assert.equal(fresh.save(),save);}finally{fresh.close();}
    highlandSave=save;highlandSettled=s;break;
   }finally{h.close();}
  }
  assert(highlandSettled,'no stable restorable original highland test position');console.log('PASS candidate authority cross-spawn restore before browser',{settled:highlandSettled.slice(0,4),site:highlandParts.sites[0]});
  await page.goto('http://127.0.0.1:'+server.address().port+'/?scene=region-highland');
  await page.waitForFunction(()=>document.querySelector('#status').dataset.ready==='true',{},{timeout:120000});
  const hstate=await state();assert.equal(hstate.highlandParts,highlandMeta.highland.parts);assert.equal(hstate.highlandMaterials,3);assert(hstate.highlandMeshes>0);
  await page.evaluate(save=>localStorage.setItem('sernbeld.authority.preview.v1.region.v3',save),highlandSave);
  await page.locator('#load').click();
  try{await wait(({x,z})=>{const d=document.querySelector('#status').dataset;return d.message==='Restored'&&Math.hypot(+d.x-x,+d.z-z)<.2;},{x:highlandSettled[0],z:highlandSettled[2]});}catch(e){console.error('Highland restore diagnostics',JSON.stringify(await state()),'expected',highlandSettled);throw e;}
  // The camera may face away initially. Rotate a full turn in four steps
  // using the real input, requiring a genuine draw of an original ruin.
  let visible=false;
  for(let i=0;i<5;i++){
   if((await state()).highlandDraws>0){visible=true;break;}
   await page.mouse.move(320,260);await page.mouse.down();await page.mouse.move(582,260,{steps:6});await page.mouse.up();
   const tick=(await state()).tick;await wait(t=>+document.querySelector('#status').dataset.tick>t+12,tick);
  }
  assert(visible,'source highland stonework never drawn');
  await page.screenshot({path:resolve(root,'../authority-region-highland.png'),timeout:90000});assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS Chromium original highland stonework draw, matching collision and save restore',JSON.stringify(await state()));
  }catch(e){console.error('HIGHLAND_GATE_FAIL',e);regionFailures.push('highland: '+e.message);}
  assert.equal(await page.evaluate(()=>localStorage.getItem('sernbeld.authority.preview.v1.region.v2')),roadSaveForCompatibility??fullSave,'Highland must not overwrite legacy save');
  await page.evaluate(save=>localStorage.setItem('sernbeld.authority.preview.v1.region.v2',save),fullSave);
  const previousHighlandSave=await page.evaluate(()=>localStorage.getItem('sernbeld.authority.preview.v1.region.v3'));
  try{
   const dir=resolve(root,'generated/region-roof'),roofScene=readFileSync(resolve(dir,'scene.txt'),'utf8'),roofMeta=JSON.parse(readFileSync(resolve(dir,'scene.json'),'utf8'));
   assert.equal(roofScene,readFileSync(resolve(root,'../authority-content/region/roof-scene.txt'),'utf8'));
   assert.equal(roofMeta.baseIdentity,JSON.parse(readFileSync(resolve(root,'generated/region-highland/scene.json'),'utf8')).identity);
   assert.equal(roofMeta.roof.sources.length,2);
   const h=await openRegionAuthority(regionFactory,roofScene,roadGLB,{secret:[91,0]});
   let saved,settled;
   try{const start=h.state();for(let i=0;i<12;i++)h.step(1,0);for(let i=0;i<90;i++)h.step(0,0);settled=h.state();assert(Math.hypot(settled[0]-start[0],settled[2]-start[2])>.01);saved=h.save();assert(h.restore(saved));assert.deepEqual(h.state(),settled);}finally{h.close();}
   await page.goto('http://127.0.0.1:'+server.address().port+'/?scene=region-roof');
   await page.waitForFunction(()=>['true','false'].includes(document.querySelector('#status').dataset.ready),{},{timeout:120000});assert.equal(await status.getAttribute('data-ready'),'true',await status.textContent());
   assert.equal((await state()).highlandParts,393);
   await page.evaluate(save=>localStorage.setItem('sernbeld.authority.preview.v1.region.v4',save),saved);
   await page.locator('#load').click();
   await page.waitForFunction(({x,z})=>{const d=document.querySelector('#status').dataset;return d.message==='Restored'&&Math.hypot(+d.x-x,+d.z-z)<.2;},{x:settled[0],z:settled[2]},{timeout:90000});
   assert.equal(await page.evaluate(()=>localStorage.getItem('sernbeld.authority.preview.v1.region.v3')),previousHighlandSave);
   assert.equal(await page.evaluate(()=>localStorage.getItem('sernbeld.authority.preview.v1.region.v2')),fullSave);
   console.log('PASS packaged closed-profile roof region and independent save keys',JSON.stringify(await state()));
  }catch(e){console.error('ROOF_REGION_GATE_FAIL',e);regionFailures.push('roof region: '+e.message);}
  await page.goto('http://127.0.0.1:'+server.address().port);
  await wait(()=>document.querySelector('#status').dataset.ready==='true');
 // The initial original yaw is zero. Rotate through real canvas pointer events,
 // then verify the actual command's displacement, not a synthetic DOM value.
 await page.mouse.move(320,260);await page.mouse.down();await page.mouse.move(582,260,{steps:6});await page.mouse.up();
 await wait(()=>Math.abs(+document.querySelector('#status').dataset.yaw+1.572)<.01);
 const rotated=await state();
 await page.keyboard.down('w');
 await wait(({x,z})=>{const d=document.querySelector('#status').dataset;return +d.x>x+.5&&Math.abs(+d.z-z)<.12;},rotated);
 await page.keyboard.up('w');
 await wait(t=>+document.querySelector('#status').dataset.tick>=t+60,(await state()).tick);
 const stickStart=await state(),inputTouch=await context.newCDPSession(page);
 await inputTouch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:220,y:260}]});
 await inputTouch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:260,y:260}]});
 await wait(({x,z})=>{const d=document.querySelector('#status').dataset;return +d.z>z+.4&&Math.abs(+d.x-x)<.12;},stickStart);
 await inputTouch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await wait(t=>+document.querySelector('#status').dataset.tick>=t+60,(await state()).tick);
 const released=await state();
 await wait(t=>+document.querySelector('#status').dataset.tick>=t+30,released.tick);
 const settled=await state();assert(Math.hypot(settled.x-released.x,settled.z-released.z)<.05,'touch release left movement active');
 await inputTouch.detach();
 console.log('PASS rotated WASD and original floating touch stick on real preview',JSON.stringify(settled));
 await page.reload();await wait(()=>document.querySelector('#status').dataset.ready==='true');
  let p=await state();assert(p.meshes>0&&p.drawCalls>2);
  await page.keyboard.down('s');
  await wait(z=>Number(document.querySelector('#status').dataset.z)>z+.6,p.z);
  await page.keyboard.up('s');
  await wait(t=>Number(document.querySelector('#status').dataset.tick)>=t+60,(await state()).tick);
  await page.locator('#save').tap();await wait(()=>document.querySelector('#status').dataset.message==='Saved');
  p=await state();
  const touch=await context.newCDPSession(page),b=await page.locator('[data-key="d"]').boundingBox();
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
  await wait(x=>Number(document.querySelector('#status').dataset.x)>x+.4,p.x);
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await wait(t=>Number(document.querySelector('#status').dataset.tick)>=t+60,(await state()).tick);
  await page.locator('#load').tap();await wait(()=>document.querySelector('#status').dataset.message==='Restored');
  const restored=await state();assert(Math.abs(restored.x-p.x)<.04&&Math.abs(restored.z-p.z)<.04,'save position not restored');
  await page.locator('#jump').tap();await wait(y=>Number(document.querySelector('#status').dataset.y)>y+.2,restored.y);
  await wait(()=>document.querySelector('#status').dataset.ground==='1');
  assert.equal(errors.length,0,errors.join('\n'));
  await page.screenshot({path:resolve(root,'../authority-browser.png'),timeout:90000});
  console.log('PASS real Chromium V10 mesh render, keyboard, held touch, jump, save/restore',JSON.stringify(await state()));
  await page.locator('#scene-switch').click();
  await page.waitForFunction(()=>['true','false'].includes(document.querySelector('#status').dataset.ready)&&location.search.includes('lab'),{},{timeout:90000});
  assert.equal(await status.getAttribute('data-ready'),'true',await status.textContent());
  const lab=await state();assert(lab.meshes>=20&&lab.drawCalls>2&&lab.rig===47&&lab.clothed===1);
  await page.keyboard.down('d');
  await wait(x=>Number(document.querySelector('#status').dataset.x)>x+1.6,lab.x);await page.keyboard.up('d');
  await page.keyboard.down('s');
  await wait(p=>Math.abs(Number(document.querySelector('#status').dataset.pose)-p)>.015,lab.pose);
  await wait(()=>Number(document.querySelector('#status').dataset.y)>.4);await page.keyboard.up('s');
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('#status').dataset.ready==='true',{},{timeout:90000});
  const mantleStart=await state();
  await page.keyboard.down('d');
  await wait(x=>Number(document.querySelector('#status').dataset.x)>x+7.6,mantleStart.x);
  await page.keyboard.up('d');
  await page.keyboard.down('s');
  await wait(()=>{const d=document.querySelector('#status').dataset;return d.mantle==='1'&&Number(d.ik)>=2;});
  await page.keyboard.up('s');
  console.log('PASS Chromium actual mantle and contact-driven rig',JSON.stringify(await state()));
  await page.screenshot({path:resolve(root,'../authority-motion-lab.png'),timeout:90000});
  await wait(()=>{const d=document.querySelector('#status').dataset;return d.mantle==='0'&&d.ground==='1'&&Math.abs(Number(d.y)-.85)<.025;});
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS Chromium authored lab, original clothed 47-bone character, gait and ledge traversal',JSON.stringify(await state()));
  await page.locator('#scene-switch').click();
  await page.waitForFunction(()=>location.search.includes('starter')&&['true','false'].includes(document.querySelector('#status').dataset.ready),{},{timeout:90000});
  assert.equal(await status.getAttribute('data-ready'),'true',await status.textContent());
  const starter=await state();assert(starter.x<-800&&starter.y>0&&starter.rig===47&&starter.drawCalls>2);assert.equal(starter.sourceRender,1);assert.equal(starter.sourceTextures,6);assert(Math.abs(starter.worldHour-(8+starter.tick/3600)%24)<1e-8);
  await page.keyboard.down('d');
  await wait(x=>Number(document.querySelector('#status').dataset.x)>x+.8,starter.x);
  await page.keyboard.up('d');
  await page.screenshot({path:resolve(root,'../authority-starter.png'),timeout:90000});
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS Chromium original starter terrain / V10 plot',JSON.stringify(await state()));
  await page.locator('#scene-switch').click();
  await page.waitForFunction(()=>location.search.includes('town')&&['true','false'].includes(document.querySelector('#status').dataset.ready),{},{timeout:90000});
  assert.equal(await status.getAttribute('data-ready'),'true',await status.textContent());
  const town=await state();assert(town.chunkTotal>1&&town.rig===47&&town.drawCalls>2);assert.equal(town.sourceRender,1);assert.equal(town.sourceTextures,6);assert(town.sourceTownMaterials>=12&&town.worldLightSources>4&&town.worldActiveLights<=4);
  await wait(()=>Number(document.querySelector('#status').dataset.chunks)>0);assert((await state()).sourceTownApplied>0);
  if(town.nearby===0)assert(await page.getByRole('button',{name:'Interact',exact:true}).isDisabled());
  await page.keyboard.down('d');
  await wait(x=>Number(document.querySelector('#status').dataset.x)>x+.8,town.x);
  await page.keyboard.up('d');
  await page.screenshot({path:resolve(root,'../authority-town.png'),timeout:90000});
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS Chromium original town corridor startup, movement and interaction range UI',JSON.stringify(await state()));
  // Generate a canonical save from the same authority and source resident
  // location. The actual browser must consume it through the normal Load UI.
  // No gameplay teleport API or test-only behavior in the shipped host.
  const [{openAuthority}, {default:factory}]=await Promise.all([import('../../platform/web/host.mjs'),import('../../native/shared-runtime/build/authority-wasm/authority_preview.mjs')]);
  const dir=resolve(root,'generated/town'),scene=readFileSync(resolve(dir,'scene.txt'),'utf8'),glb=readFileSync(resolve(dir,'world.glb'));
  const meta=JSON.parse(readFileSync(resolve(dir,'scene.json'),'utf8'));
  const base=await openAuthority(factory,scene,glb,{secret:[91,0]});
  const smith=meta.targets.find(t=>t.identity==='starter-smith-01');
  const available=base.targets().filter(t=>t.visible),row=available.find(t=>t.id===smith.id);base.close();assert(row.visible);
  let fixture;
  for(const [dx,dz] of [[0,0],[.8,0],[-.8,0],[0,.8],[0,-.8]]){
   const lines=scene.split('\n');lines[4+meta.water.length]=[Math.round((row.position[0]+dx)*1000),Math.round((row.position[2]+dz)*1000),0,1].join(' ');
   const probe=await openAuthority(factory,lines.join('\n'),glb,{secret:[91,0]});
   try{
    // A zero-revision spawn is not serialized as a changed entity. Move
    // through real authority and settle before saving a relocated player.
    probe.step(.3,0);for(let i=0;i<60;i++)probe.step(0,0);
    if(probe.nearby()===smith.id){fixture=probe.save();break;}
   }finally{probe.close();}
  }
  assert(fixture,'No source smith interaction fixture');
  const original=await openAuthority(factory,scene,glb,{secret:[91,0]});
  try{assert(original.restore(fixture),'Relocated fixture must restore against unmodified scene');assert.equal(original.nearby(),smith.id);}finally{original.close();}
  await page.evaluate(save=>localStorage.setItem('sernbeld.authority.preview.v1.town.v9',save),fixture);
  await page.getByRole('button',{name:'Load',exact:true}).click();
  try{await page.waitForFunction(id=>{const d=document.querySelector('#status').dataset;return d.ready==='true'&&Number(d.residents)>0&&Number(d.nearby)===id&&Number(d.interior)>0&&d.detailResident==='1'&&Number(d.chunks)>0;},smith.id,{timeout:90000});}
  catch(e){console.error('Near-resident runtime state',JSON.stringify(await state()),await status.textContent(),errors);throw e;}
  // Keep the baseline eviction fixture separate from the promoted kit.
  await page.goto('http://127.0.0.1:'+server.address().port+'/?scene=town&kit=baseline');
  await page.waitForFunction(()=>document.querySelector('#status').dataset.ready==='true',{},{timeout:120000});
  await page.evaluate(save=>localStorage.setItem('sernbeld.authority.preview.v1.town.v9',save),fixture);
  await page.locator('#load').click();
  // Exercise real render eviction/reload. Select an existing source
  // target far enough that at least one smith-side chunk becomes unwanted.
  const readIds=()=>status.evaluate(e=>(e.dataset.chunkIds||'').split(',').filter(Boolean));
  await page.waitForFunction(()=>{const d=document.querySelector('#status').dataset;return Number(d.chunks)>0&&d.chunks===d.chunkWanted;},{},{timeout:90000});
  const beforeIds=await readIds(),before=await state();
  const distance=(b,p)=>Math.hypot(Math.max(0,b[0]-p[0],p[0]-b[2]),Math.max(0,b[1]-p[2],p[2]-b[3]));
  const far=available.slice().sort((a,b)=>Math.hypot(b.position[0]-row.position[0],b.position[2]-row.position[2])-Math.hypot(a.position[0]-row.position[0],a.position[2]-row.position[2])).find(t=>beforeIds.some(id=>distance(meta.renderChunks.find(c=>c.id===id).bounds,t.position)>155));
  assert(far,'No authored far target for eviction test');
  const distantScene=scene.split('\n');distantScene[4+meta.water.length]=[Math.round(far.position[0]*1000),Math.round(far.position[2]*1000),0,1].join(' ');
  const distant=await openAuthority(factory,distantScene.join('\n'),glb,{secret:[91,0]});let farSave;
  try{distant.step(.3,0);for(let i=0;i<60;i++)distant.step(0,0);farSave=distant.save();}finally{distant.close();}
  const verify=await openAuthority(factory,scene,glb,{secret:[91,0]});try{assert(verify.restore(farSave));assert(Math.hypot(verify.state()[0]-row.position[0],verify.state()[2]-row.position[2])>145);}finally{verify.close();}
  const loadSave=async save=>{await page.evaluate(s=>localStorage.setItem('sernbeld.authority.preview.v1.town.v9',s),save);await page.getByRole('button',{name:'Load',exact:true}).click();};
  await loadSave(farSave);
  await page.waitForFunction(({x,z,evictions,gpuReleases})=>{const d=document.querySelector('#status').dataset;return Math.hypot(Number(d.x)-x,Number(d.z)-z)<1&&Number(d.chunkEvictions)>evictions&&Number(d.chunkGpuGeometryReleases)>gpuReleases&&d.chunks===d.chunkWanted;},{x:far.position[0],z:far.position[2],evictions:before.chunkEvictions,gpuReleases:before.chunkGpuGeometryReleases},{timeout:90000});
  const farIds=await readIds(),removed=beforeIds.filter(id=>!farIds.includes(id));assert(removed.length>0);
  const farState=await state();await loadSave(fixture);
  await page.waitForFunction(({id,removed,loads})=>{const d=document.querySelector('#status').dataset,ids=d.chunkIds.split(',');return Number(d.nearby)===id&&removed.some(r=>ids.includes(r))&&Number(d.chunkLoads)>loads&&d.chunks===d.chunkWanted;},{id:smith.id,removed,loads:farState.chunkLoads},{timeout:90000});
  console.log('PASS Chromium actual cross-region chunk eviction and reload',JSON.stringify({before:before.chunks,far:farState.chunks,reloaded:(await readIds()).filter(id=>removed.includes(id)),evictions:(await state()).chunkEvictions,gpuGeometryReleases:(await state()).chunkGpuGeometryReleases}));
  // Compare the baseline and kit with the same authored save/settled
  // location. SwiftShader wall-frame timing is diagnostic, not device FPS.
  const waitTownResident=()=>page.waitForFunction(()=>{const d=document.querySelector('#status').dataset;return d.ready==='true'&&d.message==='Restored'&&+d.chunks>0&&d.chunks===d.chunkWanted&&d.chunkResidentBytes===d.chunkWantedBytes;},{},{timeout:90000});
  const profileTown=async(manifest)=>{
   await waitTownResident();
   const ids=await readIds(),s=await state(),expected=manifest.filter(c=>ids.includes(c.id)).reduce((n,c)=>n+c.bytes,0);
   assert.equal(s.chunkResidentBytes,expected);assert(s.chunks<manifest.length&&expected<manifest.reduce((n,c)=>n+c.bytes,0));
   const frame=await page.evaluate(()=>new Promise(resolve=>{
    const times=[],draw=[],tri=[];let prev;
    function next(t){const d=document.querySelector('#status').dataset;if(prev!==undefined){times.push(t-prev);draw.push(+d.drawCalls);tri.push(+d.renderTriangles);}prev=t;
     if(times.length<24){requestAnimationFrame(next);return;}times.sort((a,b)=>a-b);resolve({samples:times.length,medianFrameMs:times[11],p95FrameMs:times[22],maxDrawCalls:Math.max(...draw),maxTriangles:Math.max(...tri)});}
    requestAnimationFrame(next);
   }));
   assert(frame.samples===24&&Number.isFinite(frame.p95FrameMs)&&frame.p95FrameMs>0&&frame.maxDrawCalls>0&&frame.maxTriangles>0);
   return {ids,metrics:{...frame,chunks:s.chunks,residentGLBBytes:expected,gpuGeometries:s.gpuGeometries,gpuTextures:s.gpuTextures,kitDraws:s.sourceKitDraws}};
  };
  try{
   await page.goto('http://127.0.0.1:'+server.address().port+'/?scene=town&kit=baseline');
   await page.waitForFunction(()=>document.querySelector('#status').dataset.ready==='true',{},{timeout:120000});
   await loadSave(fixture);
   const baseline=await profileTown(meta.renderChunks),kitMeta=JSON.parse(readFileSync(resolve(root,'generated/town-kit/manifest.json'),'utf8'));
   await page.goto('http://127.0.0.1:'+server.address().port+'/?scene=town');
   await page.waitForFunction(()=>['true','false'].includes(document.querySelector('#status').dataset.ready),{},{timeout:120000});
   assert.equal(await status.getAttribute('data-ready'),'true',await status.textContent());
   await loadSave(fixture);await waitTownResident();
   const near=await profileTown(kitMeta.chunks),nearState=await state();
   assert.equal(nearState.sourceKitMaterials,Object.keys(kitMeta.materials).length);assert(nearState.sourceKitTextures>0&&nearState.sourceKitApplied>0);
   await loadSave(farSave);await waitTownResident();
   await page.waitForFunction(({x,z,e,g})=>{const d=document.querySelector('#status').dataset;return Math.hypot(+d.x-x,+d.z-z)<1&&+d.chunkEvictions>e&&+d.chunkGpuGeometryReleases>g;},{x:far.position[0],z:far.position[2],e:nearState.chunkEvictions,g:nearState.chunkGpuGeometryReleases},{timeout:90000});
   const farKit=await profileTown(kitMeta.chunks),removedKit=near.ids.filter(id=>!farKit.ids.includes(id));assert(removedKit.length>0);
   const farKitState=await state();await loadSave(fixture);
   await page.waitForFunction(({id,removed,loads})=>{const d=document.querySelector('#status').dataset;return +d.nearby===id&&removed.some(r=>d.chunkIds.split(',').includes(r))&&+d.chunkLoads>loads&&d.chunks===d.chunkWanted;},{id:smith.id,removed:removedKit,loads:farKitState.chunkLoads},{timeout:90000});
   const reloaded=await profileTown(kitMeta.chunks);
   assert(reloaded.ids.some(id=>removedKit.includes(id)));assert.equal(errors.length,0,errors.join('\n'));
   console.log('PASS original V10 candidate residency / eviction / reload and comparative frame profile',JSON.stringify({baseline:baseline.metrics,candidate:near.metrics,far:farKit.metrics,reloaded:reloaded.metrics,evictions:(await state()).chunkEvictions,gpuGeometryReleases:(await state()).chunkGpuGeometryReleases}));
  }catch(e){console.error('V10_RESIDENCY_GATE_FAIL',e);regionFailures.push('kit residency: '+e.message);}
  // Run NPC/economy gates in the promoted default town route.
  await page.goto('http://127.0.0.1:'+server.address().port+'/?scene=town');
  await page.waitForFunction(()=>document.querySelector('#status').dataset.ready==='true',{},{timeout:120000});
  await loadSave(fixture);await page.waitForFunction(id=>{const d=document.querySelector('#status').dataset;return +d.nearby===id&&+d.interior>0&&+d.detailResident===1&&+d.residents>0;},smith.id,{timeout:90000});
  await page.getByRole('button',{name:'Interact · '+smith.name,exact:true}).click();
  assert((await page.locator('#town-dialogue').textContent()).includes(smith.line));
  console.log('PASS Chromium named resident rendering, source dialogue and actual interior detail upload',JSON.stringify(await state()));
  await page.screenshot({path:resolve(root,'../authority-town.png'),timeout:90000});
  // Actual gather button and inventory rendering against original source nodes.
  await page.locator('#town-dialogue').click();
  const {relocateEconomy}=await import('./economy-fixture.mjs');
  const open=s=>openAuthority(factory,s,glb,{seed:[42,0],secret:[91,0]});
  const testHost=await open(scene);let gatherSave;
  try{const n=meta.economy.nodes[0];gatherSave=await relocateEconomy(open,scene,meta,testHost,n.position,h=>h.economy().gather===n.id);}
  finally{testHost.close();}
  await loadSave(gatherSave);
  const gather=page.getByRole('button',{name:/^Gather · /});
  await gather.waitFor({timeout:30000});await gather.click();
  await page.waitForFunction(()=>document.querySelector('#status').dataset.message==='Gathered',{},{timeout:30000});
  await page.getByRole('button',{name:'Inventory / Trade',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#economy-panel').textContent.includes('길뚝쑥')&&document.querySelector('#economy-panel').textContent.includes('Field knowledge'),{},{timeout:30000});
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#status').dataset.message==='Saved',{},{timeout:30000});
  const inventorySave=await page.evaluate(()=>localStorage.getItem('sernbeld.authority.preview.v1.town.v9'));
  const inventoryHost=await open(scene);let marketSave;
  try{
   assert(inventoryHost.restore(inventorySave));assert.equal(inventoryHost.economy().knowledge[0][1],1);const v=inventoryHost.targets().find(t=>t.id===meta.economy.vendor);
   marketSave=await relocateEconomy(open,scene,meta,inventoryHost,v.position.map(n=>Math.round(n*1000)),h=>h.economy().vendorReach===1);
  }finally{inventoryHost.close();}
  await loadSave(marketSave);
  await page.getByRole('button',{name:'Sell 2 silver',exact:true}).first().click({timeout:30000});
  await page.waitForFunction(()=>document.querySelector('#status').dataset.message==='Trade complete',{},{timeout:30000});
  assert((await page.locator('#economy-panel').textContent()).includes('Silver 4'));
  console.log('PASS Chromium actual gather, inventory and source merchant sale');
  assert.equal(errors.length,0,errors.join('\n'));
  await page.goto('http://127.0.0.1:'+server.address().port+'/?scene=encounter');
  await page.waitForFunction(()=>['true','false'].includes(document.querySelector('#status').dataset.ready),{},{timeout:90000});
  assert.equal(await status.getAttribute('data-ready'),'true',await status.textContent());
  assert((await state()).enemyMeshes>5);
  for(let i=0;i<60;i++){
   const p=await state();if(p.canMana)break;
   const dx=p.enemyX-p.x,dz=p.enemyZ-p.z,key=Math.abs(dx)>Math.abs(dz)?(dx>0?'d':'a'):(dz>0?'s':'w');
   if(Math.hypot(dx,dz)>1.18){await page.keyboard.down(key);await page.waitForTimeout(160);await page.keyboard.up(key);}
   else await page.waitForTimeout(160);
  }
  await wait(()=>{const s=document.querySelector('#status').dataset;return +s.reaction>0&&+s.hp<100;});
  const hit=await state();assert(hit.reaction>0&&hit.hp<100);
  console.log('PASS Chromium actual incoming contact and authority reaction',JSON.stringify(hit));
  // Eligibility may change as a hit lands. Submit and save within one
  // browser task, using only the real enabled action control.
  await page.waitForFunction(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent==='Composite thrust');if(!b||b.disabled)return false;b.click();document.querySelector('#save').click();return true;},{},{timeout:30000});
  const mid=await page.evaluate(()=>localStorage.getItem('sernbeld.authority.preview.v1.encounter.v1'));
  assert(mid&&/SBENCOUNTER2 \d+ [1-9]\d* /.test(mid),'mid-composite save missing');
  await page.getByRole('button',{name:'Load',exact:true}).click();
  await wait(()=>document.querySelector('#status').dataset.message==='Restored');
  for(let i=0;i<20;i++){
   const p=await state();if(p.enemyHp===0)break;
   if(p.canMana)await page.getByRole('button',{name:'Mana thrust',exact:true}).click();
   else if(p.canAttack)await page.getByRole('button',{name:'Thrust',exact:true}).click();
   else if(p.playerPhase<0&&Math.hypot(p.enemyX-p.x,p.enemyZ-p.z)>1.3){
    const dx=p.enemyX-p.x,dz=p.enemyZ-p.z,key=Math.abs(dx)>Math.abs(dz)?(dx>0?'d':'a'):(dz>0?'s':'w');await page.keyboard.down(key);await page.waitForTimeout(120);await page.keyboard.up(key);
   }
   await page.waitForTimeout(650);
  }
  await wait(()=>Number(document.querySelector('#status').dataset.enemyHp)===0);
  await page.getByRole('button',{name:'Collect loot',exact:true}).click();
  await wait(()=>Number(document.querySelector('#status').dataset.loot)===2);
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await page.getByRole('button',{name:'Load',exact:true}).click();
  await wait(()=>document.querySelector('#status').dataset.message==='Restored'&&Number(document.querySelector('#status').dataset.loot)===2);
  await page.screenshot({path:resolve(root,'../authority-encounter.png'),timeout:90000});
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS Chromium actual source encounter, mid-action load, loot and restore');
  await page.goto('http://127.0.0.1:'+server.address().port+'/?scene=encounter-group');
  await page.waitForFunction(()=>['true','false'].includes(document.querySelector('#status').dataset.ready),{},{timeout:90000});
  assert.equal(await status.getAttribute('data-ready'),'true',await status.textContent());
  await wait(()=>Number(document.querySelector('#status').dataset.actorCount)===2);
  const groupStart=await state();assert.equal(groupStart.livingCount,2);
  await page.evaluate(()=>{document.querySelector('#aimed-combo').click();document.querySelector('#save').click();});
  const aimSave=await page.evaluate(()=>localStorage.getItem('sernbeld.authority.preview.v1.encounter-group.v1'));
  assert(aimSave?.includes('SBAIM1 '),'committed directional cast not saved');
  await page.getByRole('button',{name:'Load',exact:true}).click();
  await wait(()=>document.querySelector('#status').dataset.message==='Restored');
  await wait(()=>Number(document.querySelector('#status').dataset.aimActive)===0);
  console.log('PASS Chromium aimed combo control and canonical restore');
  await page.reload();await wait(()=>document.querySelector('#status').dataset.ready==='true');
  await wait(()=>Number(document.querySelector('#status').dataset.actorCount)===2);
  await page.evaluate(()=>{document.querySelector('#dodge').click();document.querySelector('#save').click();});
  const dodgeSave=await page.evaluate(()=>localStorage.getItem('sernbeld.authority.preview.v1.encounter-group.v1'));
  assert(dodgeSave?.includes('SBDODGE1 '),'queued dodge not saved');
  await wait(()=>Number(document.querySelector('#status').dataset.sp)<=87);
  await page.getByRole('button',{name:'Load',exact:true}).click();
  await wait(()=>document.querySelector('#status').dataset.message==='Restored'&&Number(document.querySelector('#status').dataset.sp)<=87);
  console.log('PASS Chromium actual dodge UI, resource and queued save replay');
  await page.reload();await wait(()=>document.querySelector('#status').dataset.ready==='true');
  await wait(()=>Number(document.querySelector('#status').dataset.actorCount)===2);
  for(let i=0;i<90;i++){
   const p=await state();if(p.loot===4)break;
   // Eligibility can change every simulation tick (movement inertia or an
   // approaching actor). Dispatch an enabled UI command from one snapshot,
   // never block on a button that was enabled in a previous frame.
   const acted=await page.evaluate(()=>{
    const s=document.querySelector('#status').dataset;
    const label=+s.canCollect?'Collect loot':+s.canAttack&&+s.mp>=40&&+s.sp>=10?'Focused thrust (40 MP)':+s.canMana?'Mana thrust':+s.canAttack?'Thrust':null;
    const b=label&&[...document.querySelectorAll('#actions button')].find(b=>b.textContent===label);
    if(!b||b.disabled)return false;b.click();return true;
   });
   if(!acted&&p.playerPhase<0){
    const dx=(p.pendingDrop?p.dropX:p.enemyX)-p.x,dz=(p.pendingDrop?p.dropZ:p.enemyZ)-p.z,key=Math.abs(dx)>Math.abs(dz)?(dx>0?'d':'a'):(dz>0?'s':'w');
    if(Math.hypot(dx,dz)>1.18){await page.keyboard.down(key);await page.waitForTimeout(120);await page.keyboard.up(key);}
   }
   await page.waitForTimeout(170);
  }
  assert.equal((await state()).loot,4,'group pickup loop: '+JSON.stringify(await state()));
  await wait(()=>Number(document.querySelector('#status').dataset.loot)===4&&Number(document.querySelector('#status').dataset.livingCount)===0);
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await page.getByRole('button',{name:'Load',exact:true}).click();
  await wait(()=>document.querySelector('#status').dataset.message==='Restored'&&Number(document.querySelector('#status').dataset.loot)===4);
  assert.equal(errors.length,0,errors.join('\n'));console.log('PASS Chromium actual original group / two rewards / restore');
  await page.goto('http://127.0.0.1:'+server.address().port+'/?scene=encounter-wand');
  await wait(()=>document.querySelector('#status').dataset.ready==='true');
  await wait(()=>Number(document.querySelector('#status').dataset.actorCount)===2);
  await wait(()=>document.querySelector('#status').dataset.playerEquipment==='training_wand'&&+document.querySelector('#status').dataset.playerEquipmentDraws>0);
  await page.keyboard.down('w');await page.waitForTimeout(250);await page.keyboard.up('w');
  await wait(()=>+document.querySelector('#status').dataset.playerEquipmentChanges>0);
  console.log('PASS Chromium actual equipped source GLB draw and moving hand matrices');
  for(const [id,label,tag] of [[2,'Nova (25 MP)','SBAIM4 '],[3,'Thunder (25 MP)','SBAIM3 ']]){
   for(let i=0;i<65;i++){
    const p=await state();if(p.canMana)break;
    const dx=p.enemyX-p.x,dz=p.enemyZ-p.z,key=Math.abs(dx)>Math.abs(dz)?(dx>0?'d':'a'):(dz>0?'s':'w');
    if(Math.hypot(dx,dz)>1.35){await page.keyboard.down(key);await page.waitForTimeout(150);await page.keyboard.up(key);}
    else await page.waitForTimeout(150);
   }
   await wait(()=>+document.querySelector('#status').dataset.canMana===1);
   const hp=(await state()).enemyTotalHp;
   await wait(label=>{const s=document.querySelector('#status').dataset;if(+s.canMana!==1)return false;
    const b=[...document.querySelectorAll('#actions button')].find(b=>b.textContent===label);
    if(!b||b.disabled)return false;b.click();document.querySelector('#save').click();return true;
   },label);
   const saved=await page.evaluate(()=>localStorage.getItem('sernbeld.authority.preview.v1.encounter-wand.v1'));
   assert(saved?.includes(tag)&&saved.includes('SBENCOUNTER2 '),'missing authored cast '+label);
   await page.getByRole('button',{name:'Load',exact:true}).click();
   await wait(()=>document.querySelector('#status').dataset.message==='Restored');
   await wait(hp=>+document.querySelector('#status').dataset.enemyTotalHp<hp,hp);
   await wait(()=>+document.querySelector('#status').dataset.aimActive===0);
   console.log('PASS Chromium equipped authored action and restore',id,label);
  }
  assert.equal(errors.length,0,errors.join('\n'));
  // Load the actual packaged pose scene through its independent save slot.
  await page.goto('http://127.0.0.1:'+server.address().port+'/?scene=encounter-pose');
  await page.waitForFunction(()=>['true','false'].includes(document.querySelector('#status').dataset.ready),{},{timeout:90000});
  assert.equal(await status.getAttribute('data-ready'),'true',await status.textContent());
  await wait(()=>+document.querySelector('#status').dataset.enemyMeshes>5);
  const poseMeta=JSON.parse(readFileSync(resolve(root,'generated/encounter-pose/scene.json'),'utf8'));
  await page.getByRole('button',{name:'Save',exact:true}).click();
  const poseSave=await page.evaluate(()=>localStorage.getItem('sernbeld.authority.preview.v1.encounter-pose.v1'));
  assert(poseSave?.startsWith('SBSAVE6 '+poseMeta.identity+' '),'pose scene save identity');
  await page.getByRole('button',{name:'Load',exact:true}).click();
  await wait(()=>document.querySelector('#status').dataset.message==='Restored');
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS Chromium source sampled pose scene / independent save restore');
  await page.goto('http://127.0.0.1:'+server.address().port+'/?scene=encounter-pose-full');
  await page.waitForFunction(()=>['true','false'].includes(document.querySelector('#status').dataset.ready),{},{timeout:90000});
  assert.equal(await status.getAttribute('data-ready'),'true',await status.textContent());
  await wait(()=>+document.querySelector('#status').dataset.enemyMeshes>5);
  const fullMeta=JSON.parse(readFileSync(resolve(root,'generated/encounter-pose-full/scene.json'),'utf8'));
  await page.getByRole('button',{name:'Save',exact:true}).click();
  const fullPoseSave=await page.evaluate(()=>localStorage.getItem('sernbeld.authority.preview.v1.encounter-pose-full.v1'));
  assert(fullPoseSave?.startsWith('SBSAVE6 '+fullMeta.identity+' '),'full-body scene save identity');
  assert(Number.isFinite((await state()).poseSupport),'actual support getter unavailable');
  await page.getByRole('button',{name:'Load',exact:true}).click();
  await wait(()=>document.querySelector('#status').dataset.message==='Restored');
  console.log('PASS Chromium source full-body pose scene / independent save restore');
  await page.goto('http://127.0.0.1:'+server.address().port+'/?scene=encounter-pose-live');
  await page.waitForFunction(()=>['true','false'].includes(document.querySelector('#status').dataset.ready),{},{timeout:90000});
  assert.equal(await status.getAttribute('data-ready'),'true',await status.textContent());
  await wait(()=>+document.querySelector('#status').dataset.livePoseParts>5&&document.querySelector('#status').dataset.livePoseParts===document.querySelector('#status').dataset.enemyMeshes);
  await page.getByRole('button',{name:'Save',exact:true}).click();
  const liveSave=await page.evaluate(()=>localStorage.getItem('sernbeld.authority.preview.v1.encounter-pose-live.v1'));
  const liveMeta=JSON.parse(readFileSync(resolve(root,'generated/encounter-pose-live/scene.json'),'utf8'));
  assert(liveSave?.startsWith('SBSAVE6 '+liveMeta.identity+' '));
  await page.getByRole('button',{name:'Load',exact:true}).click();
  await wait(()=>document.querySelector('#status').dataset.message==='Restored');
  assert.equal(errors.length,0,errors.join('\n'));
  // Exercise actual predecessor migration through ordinary Load/Save UI.
  const liveKey='sernbeld.authority.preview.v1.encounter-pose-live.v1';
  await page.evaluate(([key,save])=>localStorage.setItem(key,save),[liveKey,fullPoseSave]);
  await page.getByRole('button',{name:'Load',exact:true}).click();
  await wait(()=>document.querySelector('#status').dataset.message==='Restored');
  await page.getByRole('button',{name:'Save',exact:true}).click();
  const migrated=await page.evaluate(key=>localStorage.getItem(key),liveKey);
  assert(migrated?.startsWith('SBSAVE6 '+liveMeta.identity+' '));
  // Create a real admission checkpoint by accepted movement through the
  // production WASM authority, then load it into the real browser renderer.
  const liveDir=resolve(root,'generated/encounter-pose-live');
  const liveHost=await openAuthority(factory,readFileSync(resolve(liveDir,'scene.txt'),'utf8'),readFileSync(resolve(liveDir,'world.glb')),{secret:[91,0]});
  let activeSave,faceYaw;
  try{
   for(let i=0;i<1200&&liveHost.encounter()[9]<0;i++){
    const p=liveHost.state(),e=liveHost.encounter(),dx=e[5]-p[0],dz=p[2]-e[7],len=Math.hypot(dx,dz);
    liveHost.step(len>1.1?dx/len:0,len>1.1?dz/len:0);
   }
   assert(liveHost.encounter()[9]>=0&&liveHost.encounterLivePose());
   const p=liveHost.state(),e=liveHost.encounter();faceYaw=Math.atan2(p[0]-e[5],p[2]-e[7]);activeSave=liveHost.save();
  }finally{liveHost.close();}
  // Orient the actual camera using its pointer input before loading.
  let remaining=-faceYaw/.006;
  while(Math.abs(remaining)>.5){
   const dx=Math.max(-170,Math.min(170,remaining));
   await page.mouse.move(620,260);await page.mouse.down();await page.mouse.move(620+dx,260,{steps:3});await page.mouse.up();remaining-=dx;
  }
  await page.evaluate(([key,save])=>localStorage.setItem(key,save),[liveKey,activeSave]);
  await page.getByRole('button',{name:'Load',exact:true}).click();
  await wait(()=>{const d=document.querySelector('#status').dataset;return d.message==='Restored'&&+d.liveActionDraws>=2&&+d.liveActionChanges>=1;});
  const liveDraw=await state();assert(liveDraw.livePoseParts>5&&liveDraw.liveActionDraws>=2);
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS Chromium source live pose matrices / independent save restore');
  console.log('PASS Chromium actual active live pose draw / changing matrices / predecessor migration',JSON.stringify({draws:liveDraw.liveActionDraws,changes:liveDraw.liveActionChanges}));
  assert.equal(regionFailures.length,0,regionFailures.join('\n'));
}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}

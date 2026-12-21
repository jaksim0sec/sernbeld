// Real offline full-world user path, independent of HTTP preview and lab.
import {journey} from './region-journey.mjs';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {openAuthority} from '../../platform/web/host.mjs';
import factory from '../../native/shared-runtime/build/authority-wasm/authority_preview.mjs';
const require=createRequire(resolve(process.env.SB_BROWSER_PREFIX,'package.json')),{chromium}=require('playwright'),root=resolve('native/shared-runtime/build',process.argv.includes('--product-only')?'authority-product-web/generated':'authority-preview-web/generated'),build=resolve(root,'../..');
if(process.argv.includes('--product-only'))for(const p of ['../index.html','../preview-entry.mjs','../diagnostic-entry.mjs','lab','starter','region-highland','region-roof','encounter-pose-live-equipped','region-outer'])assert(!existsSync(resolve(root,p)),'Unexpected diagnostic package member '+p);
const read=p=>readFileSync(resolve(root,p)),scene=read('region-product/scene.txt').toString(),meta=JSON.parse(read('region-product/scene.json')),glb=read('town/world.glb'),grounding=JSON.parse(read('town/smithy-grounding.json')),open=s=>openAuthority(factory,s,glb,{secret:[91,0]});
const run=await open(scene);let admission;
try{admission=journey(run,meta,{combat:false});}finally{run.close();}
const [bx,by,bz]=meta.building.position,yaw=meta.building.yaw,canonical=await open(scene);let fixture,pos;
try{
 for(const distance of [8,10,12]){
  const x=bx+Math.sin(yaw)*distance,z=bz+Math.cos(yaw)*distance,rows=scene.split('\n');
  rows[4+meta.water.length]=[Math.round(x*1000),Math.round(z*1000),0,1].join(' ');
  const h=await open(rows.join('\n'));try{for(let i=0;i<120;i++)h.step(0,0);for(let i=0;i<6;i++)h.step(.2,0);for(let i=0;i<120;i++)h.step(0,0);const p=h.state();if(p[8]&&!p[10]&&Math.hypot(p[0]-x,p[2]-z)<.3){fixture=h.save();pos=p;break;}}finally{h.close();}
 }
 assert(fixture,'No grounded smithy exterior fixture');assert(canonical.restore(fixture));assert.deepEqual(canonical.state(),pos);assert.equal(canonical.save(),fixture);
 const direction=canonical.viewDirection(yaw,0,1);assert(Math.hypot(direction[0]+Math.sin(yaw),direction[1]+Math.cos(yaw))<1e-12,'Original forward basis must point up the stair');
}finally{canonical.close();}
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const context=await browser.newContext({viewport:{width:900,height:540},hasTouch:true,isMobile:true,deviceScaleFactor:1,offline:true}),page=await context.newPage(),network=[],errors=[];
 page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url());});
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/THREE.WebGLProgram|Shader Error|VALIDATE_STATUS|GL_INVALID_OPERATION/.test(m.text()))errors.push(m.text());});
 await page.goto(pathToFileURL(resolve(build,'authority-single-html/sernbeld-region-v5.html')).href+'?scene=lab&kit=baseline&render=base&lod=baseline');
 const status=page.locator('#status'),state=()=>status.evaluate(e=>Object.fromEntries(Object.entries(e.dataset).map(([k,v])=>[k,['ready','message'].includes(k)?v:Number(v)]))),wait=(f,a)=>page.waitForFunction(f,a,{timeout:120000});
 await wait(()=>['true','false'].includes(document.querySelector('#status').dataset.ready));assert.equal(await status.getAttribute('data-ready'),'true',await status.textContent());
 assert.equal(await page.locator('body').getAttribute('data-entry'),'region');assert.equal(await page.locator('body').getAttribute('data-scene'),'region');assert.equal(await page.locator('#scene-switch').count(),0);
 await wait(()=>+document.querySelector('#status').dataset.sourceKitApplied>0);
 // Real product map: source panel, terrain, arbitrary target, input isolation.
 await page.locator('#hudMapOpen').click();
 assert(await page.locator('#worldMap').isVisible());
 assert(await page.locator('#worldMapCanvas').evaluate(c=>c.width>100&&c.height>100));
 assert(!(await page.locator('#mapTravelBtn').isVisible()),'Unported travel must not be offered');
 const stage=await page.locator('#worldMapStage').boundingBox();
 assert(stage&&stage.width>100&&stage.height>100);
 await page.mouse.click(stage.x+stage.width/2,stage.y+stage.height/2);
 assert(await page.locator('#mapTargetBtn').isEnabled());
 await page.locator('#mapTargetBtn').click();
 assert.equal(await page.locator('#mapTargetBtn').textContent(),'표시 중');
 await page.locator('#mapClose').click();
 assert(!(await page.locator('#worldMap').isVisible()));
 await wait(()=>document.querySelector('#goal').textContent.includes('임시 표식'));
 await page.keyboard.press('m');assert(await page.locator('#worldMap').isVisible());
 await page.keyboard.press('Escape');assert(!(await page.locator('#worldMap').isVisible()));

 const start=await state();assert.equal(start.outerTiles,meta.outer.render.tiles);assert.equal(start.regionCoveredTiles,64);assert.equal(start.shadowResolution,512,'Original mobile medium shadow map resolution');assert(Math.abs(start.sourceTreeRange-68.8)<1e-8,'Original medium tree range');assert(start.sourceRockRange>0,'Source rock quality range');assert.equal(start.smithyGroundingMeshes,grounding.meshes.length);assert(grounding.boxes>0&&start.sourceKitMaterials===6&&start.rig===47);
 const key='sernbeld.authority.preview.v1.region.v6';
 await page.evaluate(({key,fixture})=>globalThis.__sbOfflineSave(key,fixture),{key,fixture});
 await page.locator('#tpBtn').click();await page.locator('#load').click();
 await wait(p=>{const d=document.querySelector('#status').dataset;return d.message==='Restored'&&+d.ground===1&&Math.hypot(+d.x-p[0],+d.z-p[2])<.2;},pos);
 for(let i=0;i<5&&!(await state()).smithyGroundingDraws;i++){await page.mouse.move(320,270);await page.mouse.down();await page.mouse.move(582,270,{steps:3});await page.mouse.up();const tick=(await state()).tick;await wait(t=>+document.querySelector('#status').dataset.tick>t+12,tick);}
 assert((await state()).smithyGroundingDraws>0,'Original smithy grounding was not drawn');
 // Real user-input path: aim the camera down the original staircase axis.
 const desired=yaw;
 // Keep pointer moves inside the canvas; the original camera subtracts
 // horizontal pointer delta times .006. Never use an off-screen endpoint.
 for(let i=0;i<4;i++){
  const currentYaw=(await state()).yaw,delta=Math.atan2(Math.sin(currentYaw-desired),Math.cos(currentYaw-desired));
  if(Math.abs(delta)<.01)break;
  const px=Math.max(-350,Math.min(350,delta/.006));
  await page.mouse.move(450,270);await page.mouse.down();try{await page.mouse.move(450+px,270,{steps:4});}finally{await page.mouse.up();}
  const expected=currentYaw-px*.006;
  await wait(a=>Math.abs(Math.atan2(Math.sin(+document.querySelector('#status').dataset.yaw-a),Math.cos(+document.querySelector('#status').dataset.yaw-a)))<.015,expected);
 }
 await wait(a=>Math.abs(Math.atan2(Math.sin(+document.querySelector('#status').dataset.yaw-a),Math.cos(+document.querySelector('#status').dataset.yaw-a)))<.015,desired);
 const axis={bx,bz,dx:Math.sin(yaw),dz:Math.cos(yaw),by};
 await page.keyboard.down('w');try{await page.waitForFunction(a=>{const d=document.querySelector('#status').dataset;return (+d.x-a.bx)*a.dx+(+d.z-a.bz)*a.dz<3.1&&+d.y>=a.by+.25&&+d.ground===1&&+d.swim===0&&+d.mantle===0;},axis,{timeout:240000});}finally{await page.keyboard.up('w');}
 const ascended=await state();
 await page.keyboard.down('s');try{await page.waitForFunction(a=>{const d=document.querySelector('#status').dataset;return (+d.x-a.bx)*a.dx+(+d.z-a.bz)*a.dz>7.7&&+d.ground===1&&+d.swim===0&&+d.mantle===0;},axis,{timeout:240000});}finally{await page.keyboard.up('s');}
 console.log('PASS actual offline smithy keyboard ascent and descent',JSON.stringify({ascended,descended:await state()}));
 await page.locator('#tpBtn').click();await page.locator('#save').click();await wait(()=>document.querySelector('#status').dataset.message==='Saved');const saved=await state();
 await page.locator('#tpBtn').click();await page.locator('#load').click();await wait(()=>document.querySelector('#status').dataset.message==='Restored');const restored=await state();assert(Math.hypot(saved.x-restored.x,saved.z-restored.z)<.15);
 await page.screenshot({path:resolve(build,'authority-single-region.png'),timeout:90000});
 await page.evaluate(({key,admission})=>globalThis.__sbOfflineSave(key,admission),{key,admission});
 await page.locator('#tpBtn').click();await page.locator('#load').click();
 // D5: product region has no combat encounter; the restored equip state must still draw the bought sword.
 await wait(()=>{const d=document.querySelector('#status').dataset;return d.playerEquipment==='training_sword'&&+d.playerEquipmentRecords>0&&!d.actorCount;});
 await page.screenshot({path:resolve(build,'authority-region-action.png'),timeout:90000});
 assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
 console.log('PASS offline file:// region v5, source shaders/kit/grounding actual draw, exact grid coverage, save/restore, zero HTTP requests',JSON.stringify(restored));
}finally{await browser.close();}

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
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
    if(!file.startsWith(resolve(root)+sep)||!statSync(file).isFile())throw Error('missing');
    res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});
    createReadStream(file).pipe(res);
  }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
  browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const context=await browser.newContext({viewport:{width:900,height:540},hasTouch:true,isMobile:true,deviceScaleFactor:1});
  const page=await context.newPage();const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.log('browser '+m.type()+': '+m.text());});
  page.on('response',r=>{if(r.status()>=400)console.log('HTTP '+r.status()+' '+r.url());});
  await page.goto('http://127.0.0.1:'+server.address().port);
  const status=page.locator('#status');
  await page.waitForFunction(()=>document.querySelector('#status').dataset.ready==='true',{},{timeout:60000});
  const state=()=>status.evaluate(e=>Object.fromEntries(Object.entries(e.dataset).map(([k,v])=>[k,k==='message'||k==='ready'?v:Number(v)])));
  const wait=async(fn,arg)=>page.waitForFunction(fn,arg,{timeout:30000});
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
  await page.screenshot({path:resolve(root,'../authority-browser.png')});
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
  await page.screenshot({path:resolve(root,'../authority-motion-lab.png')});
  await wait(()=>{const d=document.querySelector('#status').dataset;return d.mantle==='0'&&d.ground==='1'&&Math.abs(Number(d.y)-.85)<.025;});
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS Chromium authored lab, original clothed 47-bone character, gait and ledge traversal',JSON.stringify(await state()));
  await page.locator('#scene-switch').click();
  await page.waitForFunction(()=>location.search.includes('starter')&&['true','false'].includes(document.querySelector('#status').dataset.ready),{},{timeout:90000});
  assert.equal(await status.getAttribute('data-ready'),'true',await status.textContent());
  const starter=await state();assert(starter.x<-800&&starter.y>0&&starter.rig===47&&starter.drawCalls>2);
  await page.keyboard.down('d');
  await wait(x=>Number(document.querySelector('#status').dataset.x)>x+.8,starter.x);
  await page.keyboard.up('d');
  await page.screenshot({path:resolve(root,'../authority-starter.png')});
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS Chromium original starter terrain / V10 plot',JSON.stringify(await state()));
  await page.locator('#scene-switch').click();
  await page.waitForFunction(()=>location.search.includes('town')&&['true','false'].includes(document.querySelector('#status').dataset.ready),{},{timeout:90000});
  assert.equal(await status.getAttribute('data-ready'),'true',await status.textContent());
  const town=await state();assert(town.chunkTotal>1&&town.rig===47&&town.drawCalls>2);
  await wait(()=>Number(document.querySelector('#status').dataset.chunks)>0);
  if(town.nearby===0)assert(await page.getByRole('button',{name:'Interact',exact:true}).isDisabled());
  await page.keyboard.down('d');
  await wait(x=>Number(document.querySelector('#status').dataset.x)>x+.8,town.x);
  await page.keyboard.up('d');
  await page.screenshot({path:resolve(root,'../authority-town.png')});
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
  const row=base.targets().find(t=>t.id===smith.id);base.close();assert(row.visible);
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
  await page.evaluate(save=>localStorage.setItem('sernbeld.authority.preview.v1.town.v6',save),fixture);
  await page.getByRole('button',{name:'Load',exact:true}).click();
  try{await page.waitForFunction(id=>{const d=document.querySelector('#status').dataset;return d.ready==='true'&&Number(d.residents)>0&&Number(d.nearby)===id&&Number(d.interior)>0&&d.detailResident==='1'&&Number(d.chunks)>0;},smith.id,{timeout:90000});}
  catch(e){console.error('Near-resident runtime state',JSON.stringify(await state()),await status.textContent(),errors);throw e;}
  await page.getByRole('button',{name:'Interact · '+smith.name,exact:true}).click();
  assert((await page.locator('#town-dialogue').textContent()).includes(smith.line));
  console.log('PASS Chromium named resident rendering, source dialogue and actual interior detail upload',JSON.stringify(await state()));
  await page.screenshot({path:resolve(root,'../authority-town.png')});
  assert.equal(errors.length,0,errors.join('\n'));
}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}

import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {createReadStream,statSync} from 'node:fs';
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
}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}

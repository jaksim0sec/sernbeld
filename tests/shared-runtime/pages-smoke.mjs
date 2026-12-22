// The packed multi-file product, served the way GitHub Pages serves it: under
// the project subpath, with relative links only and nothing missing.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {resolve,sep,extname} from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(resolve(process.env.SB_BROWSER_PREFIX,'package.json'))('playwright');
const root=resolve(process.argv[2]??'native/shared-runtime/build/authority-product-web'),prefix='/sernbeld/';
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.wasm':'application/wasm','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.txt':'text/plain'};
let sent=0,count=0;
const server=createServer((req,res)=>{
 try{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(!path.startsWith(prefix))throw Error('Outside project base');
  const file=resolve(root,path.slice(prefix.length)||'index.html');
  if(!file.startsWith(root+sep)||!statSync(file).isFile())throw Error('Missing '+path);
  sent+=statSync(file).size;count++;
  res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});
  createReadStream(file).pipe(res);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.SB_CHROME||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:900,height:540}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&/THREE.WebGLProgram|Shader Error|VALIDATE_STATUS|GL_INVALID_OPERATION/.test(m.text()))errors.push(m.text());});
 page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))errors.push(r.status()+' '+r.url());});
 page.on('requestfailed',r=>errors.push(r.url()+' '+r.failure()?.errorText));
 await page.goto('http://127.0.0.1:'+server.address().port+prefix);
 const wait=(f,arg)=>page.waitForFunction(f,arg,{timeout:180000});
 await wait(()=>['true','false'].includes(document.querySelector('#status')?.dataset.ready));
 const status=page.locator('#status');
 assert.equal(await status.getAttribute('data-ready'),'true',await status.textContent());
 assert.equal(await page.locator('body').getAttribute('data-entry'),'region');
 await wait(()=>+document.querySelector('#status').dataset.sourceKitApplied>0);
 const tick=Number(await status.getAttribute('data-tick'));
 await wait(t=>+document.querySelector('#status').dataset.tick>t+12,tick);
 // The combat module is a separate download; one bout proves it arrived.
 await page.evaluate(()=>document.querySelector('[data-trial=sword]').click());
 await wait(()=>document.querySelector('#status').dataset.opponents==='1');
 assert.deepEqual(errors,[]);
 console.log(`PASS: multi-file region loads, simulates and fights from ${prefix} (${count} files, ${(sent/1e6).toFixed(1)} MB before compression)`);
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}

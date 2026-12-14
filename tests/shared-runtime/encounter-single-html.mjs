// Exact file:// artifact, actual source mesh submissions and accepted input.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const require=createRequire(resolve(process.env.SB_BROWSER_PREFIX,'package.json')),{chromium}=require('playwright');
const build=resolve('native/shared-runtime/build'),browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const context=await browser.newContext({viewport:{width:1000,height:720},deviceScaleFactor:1,offline:true}),page=await context.newPage(),network=[],errors=[];
 page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url());});
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/THREE.WebGLProgram|Shader Error|VALIDATE_STATUS|GL_INVALID_OPERATION/.test(m.text()))errors.push(m.text());});
 await page.goto(pathToFileURL(resolve(build,'authority-single-html/sernbeld-equipped-live-encounter.html')).href);
 const status=page.locator('#status'),state=()=>status.evaluate(e=>({...e.dataset})),wait=(f,arg)=>page.waitForFunction(f,arg,{timeout:120000});
 await wait(()=>['true','false'].includes(document.querySelector('#status').dataset.ready));
 assert.equal(await status.getAttribute('data-ready'),'true',await status.textContent());
 await wait(()=>{const d=document.querySelector('#status').dataset;return d.playerEquipment==='training_sword'&&+d.playerEquipmentRecords>0&&+d.playerEquipmentDraws>0&&+d.livePoseParts>5;});
 const start=await state();assert.equal(+start.rig,47);
 await page.screenshot({path:resolve(build,'authority-single-equipped-start.png'),timeout:90000});
 for(let i=0;i<100;i++){
  const p=await state();if(+p.canAttack)break;
  const dx=+p.enemyX-+p.x,dz=+p.enemyZ-+p.z,key=Math.abs(dx)>Math.abs(dz)?(dx>0?'d':'a'):(dz>0?'s':'w');
  if(Math.hypot(dx,dz)>1.6){await page.keyboard.down(key);try{await page.waitForTimeout(200);}finally{await page.keyboard.up(key);}}
  else await page.waitForTimeout(150);
 }
 await wait(()=>+document.querySelector('#status').dataset.canAttack===1);
 await wait(()=>{const d=document.querySelector('#status').dataset;if(+d.canAttack!==1)return false;
  const b=[...document.querySelectorAll('#actions button')].find(x=>x.textContent==='Thrust');
  if(!b||b.disabled)return false;b.click();return true;});
 await wait(()=>{const d=document.querySelector('#status').dataset;return +d.playerEquipmentActiveDraws>0&&+d.playerEquipmentActiveChanges>0;});
 await page.screenshot({path:resolve(build,'authority-single-equipped-action.png'),timeout:90000});
 await page.locator('#save').click();
 await wait(()=>document.querySelector('#status').dataset.message==='Saved');
 const key='sernbeld.authority.preview.v1.encounter-pose-live-equipped.v1',saved=await page.evaluate(k=>globalThis.__sbOfflineLoad(k),key);
 assert(saved?.includes('SBWEAPONS1 ')&&saved.includes('training_sword'));
 await page.locator('#load').click();await wait(()=>{const d=document.querySelector('#status').dataset;return d.message==='Restored'&&d.playerEquipment==='training_sword'&&+d.playerEquipmentRecords>0;});
 assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
 console.log('PASS exact offline equipped live encounter source mesh actual draw / active matrix change / real input / canonical equipment reload / zero HTTP',JSON.stringify(await state()));
}finally{await browser.close();}

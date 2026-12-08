import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const pwa=readFileSync('pwa.js','utf8'),sw=readFileSync('sw.js','utf8');
// Exercise the actual registration gate, including the first character dialog.
const callbacks=[],timers=[],observers=[];
let done=false,open=true,registered=0;
const loading={classList:{contains:()=>done}},chooser={get open(){return open;}};
const registration={active:null,addEventListener(){}};
const context={window:{isSecureContext:true,addEventListener(){},setInterval(){}},navigator:{onLine:true,serviceWorker:{register(){registered++;return Promise.resolve(registration);},addEventListener(){}}},document:{getElementById:id=>id==='loading'?loading:chooser,addEventListener(){}},MutationObserver:class{constructor(cb){this.cb=cb;observers.push(this);}observe(target){this.target=target;}disconnect(){this.target=null;}},setTimeout:fn=>timers.push(fn),console};
vm.runInNewContext(pwa,context);
assert.equal(registered,0);assert.equal(timers.length,0);
done=true;observers.find(o=>o.target===loading).cb();
assert.equal(registered,0);assert.equal(timers.length,0);
open=false;observers.find(o=>o.target===chooser).cb();
assert.equal(timers.length,1);timers.shift()();assert.equal(registered,1);
await Promise.resolve();await Promise.resolve();
// The worker cannot overwhelm the connection with all assets at once.
let install,active=0,maxActive=0,fetches=0,puts=0,wait;
const worker={registration:{scope:'https://example.test/sernbeld/'},location:{origin:'https://example.test'},addEventListener(type,cb){if(type==='install')install=cb;}};
vm.runInNewContext(sw,{self:worker,URL,caches:{open:async()=>({put:async()=>{puts++;active--;}})},fetch:async()=>{active++;fetches++;maxActive=Math.max(maxActive,active);await new Promise(r=>setTimeout(r,0));return {ok:true,type:'basic'};},Promise,Array});
install({waitUntil:p=>wait=p});await wait;
assert(fetches>40&&fetches===puts);assert(maxActive<=3);
console.log('PASS PWA starts after required creator closes; maximum '+maxActive+' precache downloads');

// A missing encounter model cannot reject the new application shell.
const written=new Set();
vm.runInNewContext(sw,{self:worker,URL,caches:{open:async()=>({put:async url=>written.add(url)})},
 fetch:async url=>url.endsWith('skeleton_guard.glb')?{ok:false,status:404}:{ok:true,type:'basic'}});
install({waitUntil:p=>wait=p});await wait;
assert([...written].some(url=>url.endsWith('/game.js')));
assert(![...written].some(url=>url.endsWith('skeleton_guard.glb')));
console.log('PASS PWA shell installs without optional encounter model');

// Update notification uses shared glass and preserves explicit activation/reload.
async function checkUpdateNotice(waiting){
 const nodes=[],events={},messages=[];let reloads=0,revision='v1',now=10000;
 const element=tag=>({tag,children:[],style:{},setAttribute(k,v){this[k]=v;},addEventListener(k,cb){this[k]=cb;},append(...children){this.children.push(...children);}});
 const reg={active:{},waiting:waiting?{postMessage:m=>messages.push(m.type)}:null,addEventListener(){},update:async()=>{}};
 const serviceWorker={controller:{},getRegistration:async()=>reg,addEventListener:(k,cb)=>events[k]=cb};
 vm.runInNewContext(pwa,{navigator:{serviceWorker,onLine:true},window:{isSecureContext:true,addEventListener:(k,cb)=>events[k]=cb,setInterval(){}},document:{createElement:element,body:{append:n=>nodes.push(n)},getElementById:()=>null,addEventListener(){}},location:{reload:()=>reloads++},setTimeout(){},Date:{now:()=>now},fetch:async()=>({ok:true,headers:{get:()=>revision}}),console});
 for(let i=0;i<12;i++)await Promise.resolve();
 if(!waiting){revision='v2';now+=6000;await events.focus();}
 assert.equal(nodes.length,1);
 const panel=nodes[0],button=panel.children[1];
 assert.equal(panel.className,'ui-hud-surface pwa-update-notice');
 assert.equal(button.className,'pwa-update-action');
 assert.equal(panel.style.cssText,undefined);
 assert.equal(button.style.cssText,undefined);
 assert.equal(reloads,0);
 events.controllerchange();assert.equal(reloads,0);
 button.click();
 if(waiting){assert.deepEqual(messages,['SKIP_WAITING']);assert.equal(button.disabled,true);assert.equal(button.textContent,'적용 중…');assert.equal(reloads,0);events.controllerchange();events.controllerchange();}
 assert.equal(reloads,1);
}
await checkUpdateNotice(true);
await checkUpdateNotice(false);
console.log('PASS PWA glass notice and explicit activation / revision reload');

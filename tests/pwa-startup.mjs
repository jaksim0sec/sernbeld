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

// Update identity: installed worker version, no per-file header false positives.
async function checkUpdateNotice(initial,targetVersion,currentVersion='sernbeld-pwa-337'){
 const nodes=[],events={},messages=[],timeouts=new Map();let reloads=0,now=10000,timerId=0,updates=0;
 const element=tag=>({tag,children:[],style:{},setAttribute(k,v){this[k]=v;},addEventListener(k,cb){this[k]=cb;},append(...children){this.children.push(...children);},remove(){const i=nodes.indexOf(this);if(i>=0)nodes.splice(i,1);}});
 class Channel{constructor(){this.port1={close(){}};this.port2={postMessage:data=>this.port1.onmessage?.({data})};}}
 const makeWorker=version=>({postMessage(m,ports){if(m.type==='GET_VERSION'){if(version)ports[0].postMessage({version});}else messages.push(m.type);}});
 const target=makeWorker(targetVersion),controller=makeWorker(currentVersion);
 const reg={active:controller,waiting:initial?target:null,addEventListener(k,cb){events[k]=cb;},update:async()=>{updates++;}};
 const serviceWorker={controller,getRegistration:async()=>reg,addEventListener:(k,cb)=>events[k]=cb};
 vm.runInNewContext(pwa,{navigator:{serviceWorker,onLine:true},window:{isSecureContext:true,addEventListener:(k,cb)=>events[k]=cb,setInterval(){}},document:{createElement:element,body:{append:n=>nodes.push(n)},getElementById:()=>null,addEventListener(){}},location:{reload:()=>reloads++},MessageChannel:Channel,setTimeout:(fn,ms)=>{timeouts.set(++timerId,{fn,ms});return timerId;},clearTimeout:id=>timeouts.delete(id),Date:{now:()=>now},fetch:()=>{throw Error('file HEAD detection must not run');},console});
 const settle=async()=>{for(let i=0;i<15;i++)await Promise.resolve();};
 await settle();
 if(!initial){assert.equal(nodes.length,0);now+=6000;await events.focus();await settle();assert.equal(nodes.length,0);reg.waiting=target;await events.updatefound();await settle();}
 for(const [id,t] of [...timeouts])if(t.ms===1200){timeouts.delete(id);t.fn();}
 await settle();
 if(currentVersion&&targetVersion===currentVersion){assert.equal(nodes.length,0);return;}
 assert.equal(nodes.length,1);
 const panel=nodes[0],button=panel.children[1];
 assert.equal(panel.className,'ui-hud-surface pwa-update-notice');
 assert.equal(button.className,'pwa-update-action');
 assert.equal(panel.children[0].textContent,targetVersion?(currentVersion?'새 버전 '+currentVersion.split('-').at(-1)+' → '+targetVersion.split('-').at(-1):'새 버전 · '+targetVersion.split('-').at(-1)):'업데이트 준비됨 · 버전 미확인');
 now+=6000;await events.focus();await events.updatefound();await settle();
 assert.equal(nodes.length,1);assert.equal(nodes[0],panel);assert.equal(reloads,0);
 // Other tabs can activate a worker without reloading this page.
 if(!initial){reg.waiting=null;events.controllerchange();await settle();assert.equal(nodes.length,0);assert.equal(reloads,0);return;}
 button.click();button.click();
 assert.deepEqual(messages,['SKIP_WAITING']);assert.equal(button.disabled,true);assert.equal(reloads,0);
 events.controllerchange();events.controllerchange();assert.equal(reloads,1);
}
await checkUpdateNotice(true,'sernbeld-pwa-338');
await checkUpdateNotice(false,'sernbeld-pwa-338');
await checkUpdateNotice(true,'sernbeld-pwa-337');
await checkUpdateNotice(true,null);
await checkUpdateNotice(true,'sernbeld-pwa-338',null);
console.log('PASS PWA versioned update notice: no file-header triggers, same-version suppression, legacy fallback, explicit activation once');

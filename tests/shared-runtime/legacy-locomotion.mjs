// Direct comparison to the repository's actual Player, not a duplicated JS formula.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import factory from '../../native/shared-runtime/build/authority-wasm/authority_preview.mjs';
import {openAuthority} from '../../platform/web/host.mjs';
const base=new URL('../../native/shared-runtime/',import.meta.url);
const read=p=>readFileSync(new URL(p,base));
const scene=read('build/authority-content/scene.txt').toString(),glb=read('build/authority-content/blacksmith.glb');
const legacyScene=JSON.parse(read('slice/build/content/scene.json'));
const legacy=new Function(read('slice/build/content/movement.js').toString()+';return {reset:sbReset,step:sbStep}')();
let maxPos=0,maxVel=0,maxStamina=0,ticks=0;
async function scenario(name,segments){
  const host=await openAuthority(factory,scene,glb,{secret:[91,0]});legacy.reset(legacyScene);
  try{
    for(const [x,z,run,n,jump] of segments)for(let i=0;i<n;i++){
      const a=host.step(x,z,run,!!jump&&i===0),b=legacy.step(x,z,run,!!jump&&i===0);
      const dp=Math.hypot(...[0,1,2].map(k=>a[k]-b[k]));
      const dv=Math.hypot(...[0,1,2].map(k=>a[k+5]-b[k+3]));
      const ds=Math.abs(a[9]-b[8]);maxPos=Math.max(maxPos,dp);maxVel=Math.max(maxVel,dv);maxStamina=Math.max(maxStamina,ds);ticks++;
      assert(dp<.012&&dv<.015&&ds<.43&&a[8]===b[6],name+' tick '+ticks+' pos '+dp+' vel '+dv+' stamina '+ds+' '+JSON.stringify({a,b}));
    }
  }finally{host.close();}
}
await scenario('walk diagonal / deceleration / jump',[[0,-1,false,90],[.6,-.8,false,90],[0,0,false,60],[0,-1,false,75,true],[0,0,false,60]]);
await scenario('sprint exhaustion / recovery',[[0,-1,true,600],[0,0,false,300]]);
// Approach through the original V10 open front, over the authored step/floor.
// Stop before anvil auto-mantle and full traversal (M2).
await scenario('V10 entrance',[[0,1,false,85],[0,0,false,30]]);
console.log(JSON.stringify({ticks,maxPos,maxVel,maxStamina,scope:'flat ground, V10 entrance, sprint/recovery, jump; not full traversal'}));

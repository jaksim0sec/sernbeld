import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import factory from '../../native/shared-runtime/build/authority-wasm/authority_preview.mjs';
import {openAuthority} from '../../platform/web/host.mjs';
const base=new URL('../../native/shared-runtime/',import.meta.url),read=p=>readFileSync(new URL(p,base));
const glb=read('build/authority-content/blacksmith.glb');
const legacy=new Function(read('slice/build/content/movement.js').toString()+';return {reset:sbReset,step:sbStep}')();
const grid=fn=>({x:-10,z:-10,cell:2,nx:16,nz:16,heights:Array.from({length:256},(_,i)=>fn(-10+(i%16)*2,-10+Math.floor(i/16)*2))});
const mm=x=>Math.round(x*1000);
function scene(terrain,water=[]){
  const lines=[['SBSCENE2',createHash('sha256').update(JSON.stringify({terrain,water})).digest('hex'),glb.length,0].join(' '),
   [mm(terrain.x),mm(terrain.z),mm(terrain.cell),terrain.nx,terrain.nz].join(' '),terrain.heights.map(mm).join(' '),String(water.length),...water.map(w=>w.map(mm).join(' '))];
  return lines.join('\n')+'\n';
}
async function compare(name,terrain,water,segments){
  const text=scene(terrain,water);
  const host=await openAuthority(factory,text,glb,{secret:[91,0]});
  const initial=host.state();
  legacy.reset({version:1,units:'m',up:'Y',start:initial.slice(0,3),boxes:[],terrain,water});
  let ticks=0,max=0;
  try{
    for(const [x,z,run,n,jump] of segments)for(let i=0;i<n;i++){
      const a=host.step(x,z,run,!!jump&&i===0),b=legacy.step(x,z,run,!!jump&&i===0);
      const d=Math.hypot(...a.slice(0,3).map((q,k)=>q-b[k]));max=Math.max(max,d);ticks++;
      assert(d<.02&&a[8]===b[6]&&a[10]===b[7],name+' tick '+ticks+' '+JSON.stringify({a,b,d}));
      if(ticks===120){const save=host.save();assert(host.restore(save));assert.deepEqual(host.state(),a);}
    }
    console.log('PASS',name,JSON.stringify({ticks,max,end:host.state()}));
  }finally{host.close();}
}
await compare('walkable triangle slope',grid(x=>x*.4),[],[[1,0,false,120],[0,0,false,60],[-1,0,false,90]]);
await compare('swim and boost',grid(()=>-3),[[-10,-10,20,20,0]],[[0,0,false,180],[1,0,false,90],[1,0,true,90],[0,0,false,120]]);
await compare('water boundary exit',grid(()=>-3),[[-10,-10,2,20,0]],[[0,0,false,180],[1,0,false,160],[0,0,false,90]]);
// Explicit v2 malformed content rejection: truncated height samples.
await assert.rejects(openAuthority(factory,scene(grid(()=>0)).slice(0,160),glb,{secret:[91,0]}));

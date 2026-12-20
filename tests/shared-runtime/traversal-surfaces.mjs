import {sceneHeader} from '../../content/worlds/scene-header.mjs';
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
function scene(terrain,water=[],boxes=[]){
  const lines=[sceneHeader(createHash('sha256').update(JSON.stringify({terrain,water,boxes})).digest('hex'),glb.length,boxes.length),
   ...boxes.map(([,c,s,climbable])=>[...c.map((x,i)=>mm(x-s[i]/2)),...c.map((x,i)=>mm(x+s[i]/2)),+climbable].join(' ')),
   [mm(terrain.x),mm(terrain.z),mm(terrain.cell),terrain.nx,terrain.nz].join(' '),terrain.heights.map(mm).join(' '),String(water.length),...water.map(w=>w.map(mm).join(' ')),'0 6000 0 0','0'];
  return lines.join('\n')+'\n';
}
async function compare(name,terrain,water,segments,boxes=[]){
  const text=scene(terrain,water,boxes);
  const host=await openAuthority(factory,text,glb,{secret:[91,0]});
  const initial=host.state();
  legacy.reset({version:1,units:'m',up:'Y',start:initial.slice(0,3),boxes,terrain,water});
  let ticks=0,max=0;
  try{
    for(const [x,z,run,n,jump] of segments)for(let i=0;i<n;i++){
      const a=host.step(x,z,run,!!jump&&i===0),b=legacy.step(x,z,run,!!jump&&i===0);
      const d=Math.hypot(...a.slice(0,3).map((q,k)=>q-b[k]));max=Math.max(max,d);ticks++;
      assert(d<.02&&a[8]===b[6]&&a[10]===b[7]&&a[11]===b[9],name+' tick '+ticks+' '+JSON.stringify({a,b,d}));
      if(ticks===120){const save=host.save();assert(host.restore(save));assert.deepEqual(host.state(),a);}
    }
    console.log('PASS',name,JSON.stringify({ticks,max,end:host.state()}));
  }finally{host.close();}
}
await compare('walkable triangle slope',grid(x=>x*.4),[],[[1,0,false,120],[0,0,false,60],[-1,0,false,90]]);
await compare('swim and boost',grid(()=>-3),[[-10,-10,20,20,0]],[[0,0,false,180],[1,0,false,90],[1,0,true,90],[0,0,false,120]]);
await compare('water boundary exit',grid(()=>-3),[[-10,-10,2,20,0]],[[0,0,false,180],[1,0,false,160],[0,0,false,90]]);
await compare('steep downhill slide',grid(x=>x*2),[],[[0,0,false,90]]);
// Compare the actual legacy mantle event and landing, not only a C++ self-test.
{
  const terrain=grid(()=>0),boxes=[['ledge',[1.15,.325,6],[1.2,.65,3],true]];
  const host=await openAuthority(factory,scene(terrain,[],boxes),glb,{secret:[91,0]});
  legacy.reset({version:1,units:'m',up:'Y',start:[0,0,6],boxes,terrain,water:[]});
  let enteredA=-1,enteredB=-1,landedA=-1,landedB=-1,max=0;
  try{
    for(let i=0;i<180;i++){
      const a=host.step(1,0),b=legacy.step(1,0,false,false);
      if(a[12]&&enteredA<0)enteredA=i;
      if(b[10]==='mantle'&&enteredB<0)enteredB=i;
      if(enteredA>=0&&a[8]&&Math.abs(a[1]-.65)<.002&&landedA<0)landedA=i;
      if(enteredB>=0&&b[6]&&Math.abs(b[1]-.65)<.002&&landedB<0)landedB=i;
      max=Math.max(max,Math.hypot(...a.slice(0,3).map((x,k)=>x-b[k])));
    }
    assert(enteredA>=0&&enteredB>=0&&landedA>=0&&landedB>=0,JSON.stringify({enteredA,enteredB,landedA,landedB}));
    assert(Math.abs(enteredA-enteredB)<=8&&Math.abs(landedA-landedB)<=8,JSON.stringify({enteredA,enteredB,landedA,landedB}));
    console.log('PASS primitive mantle legacy event comparison',JSON.stringify({enteredA,enteredB,landedA,landedB,maxPositionDifference:max}));
  }finally{host.close();}
}
// Explicit v2 malformed content rejection: truncated height samples.
await assert.rejects(openAuthority(factory,scene(grid(()=>0)).slice(0,160),glb,{secret:[91,0]}));

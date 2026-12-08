import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import factory from '../../native/shared-runtime/build/authority-wasm/authority_preview.mjs';
import {openAuthority} from '../../platform/web/host.mjs';
const dir=new URL('../../native/shared-runtime/build/authority-content/starter/',import.meta.url),read=p=>readFileSync(new URL(p,dir));
const data=JSON.parse(read('scene.json')),ref=JSON.parse(read('reference.json'));
const host=await openAuthority(factory,read('scene.txt').toString(),read('world.glb'),{secret:[91,0]});
try{
 let p=host.state();assert.equal(p[0],data.spawn[0]/1000);assert.equal(p[2],data.spawn[1]/1000);assert(Math.abs(p[1]-ref.reference[0][2])<.002);
 const start=p;
 let maxDifference=0;
 for(let i=0;i<120;i++){
  p=host.step(1,0);const q=ref.route[i];maxDifference=Math.max(maxDifference,Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]));
  assert.equal(p[8],q[3],JSON.stringify({i,p,q}));
 }
 assert(maxDifference<.003,'original Player route difference '+maxDifference);
 console.log('PASS original starter Player 120-tick route comparison',maxDifference);
 assert(Math.hypot(p[0]-start[0],p[2]-start[2])>2&&p[8]===1,JSON.stringify(p));
 // Independent triangle reference at the final state computed from the original
 // Float32 grid, not the rendered mesh or current C++ support result.
 const x=(p[0]*1000-data.origin[0])/data.cell,z=(p[2]*1000-data.origin[1])/data.cell,i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j,k=j*data.size+i;
 const [a,b,c,d]=[k,k+1,k+data.size,k+data.size+1].map(i=>data.heights[i]/1000);
 const h=u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
 assert(Math.abs(p[1]-h)<.002,JSON.stringify({p,h}));
 const save=host.save();assert(host.restore(save));assert.deepEqual(host.state(),p);
 console.log('PASS original starter production terrain spawn, walking and save',JSON.stringify(p));
}finally{host.close();}

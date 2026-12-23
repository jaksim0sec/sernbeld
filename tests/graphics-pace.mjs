// Late frames cost sharpness first, detail second; a pinned quality stays.
import assert from 'node:assert/strict';
import {openGraphicsPace} from '../platform/web/graphics-pace.mjs';
import {windNoise,windTable,meadowFlowers,grassSeeds,growPatch,GRASS_PRESETS} from '../platform/web/render/grass.mjs';
const presets={high:{dpr:2,floor:.85},medium:{dpr:1.25,floor:.75},low:{dpr:1,floor:.65}},store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
const open=(o={})=>openGraphicsPace({storage,key:'g',phone:true,preset:k=>presets[k],ratio:()=>3,...o}),run=(p,fps,s)=>{for(let t=0;t<s;t+=1/fps)p.update(1/fps);return p;};
let p=open(),levels=0;p.watch(()=>levels++);assert.equal(p.level,'medium');assert.equal(p.dpr,1.25);
run(p,60,20);assert.equal(p.dpr,1.25);assert.equal(p.level,'medium');
run(p,20,4);assert.equal(p.dpr,.75,'a very slow phone gets to the floor within four seconds');
run(p,20,30);assert.equal(p.level,'low');assert.equal(p.dpr,.65);assert.equal(levels,1);
run(p,60,60);assert.equal(p.level,'low');assert(p.dpr<1&&p.dpr>=.65,'a sharpness that was too slow is not tried again');
p.choose('high');assert.equal(p.level,'high');run(p,20,60);assert.equal(p.level,'high');assert.equal(p.dpr,.85);
assert.equal(open().choice,'high','kept');assert.equal(open({forced:'low'}).level,'low');assert.equal(open({phone:false,forced:null}).choice,'high');
store.set('g','nonsense');assert.equal(open({phone:false}).level,'high');
// The lattice and the patches built from it.
const t=windTable();for(const [x,y] of [[0,0],[5,9],[-3,-7],[255,-256]])assert(Math.abs(windNoise(x,y)-t[((y&511)*512+(x&511))*4]/255)<1e-9);
let n=0;for(let i=0;i<4000;i++){const v=windNoise(i*.37-700,i*.71-900);assert(v>=0&&v<=1);n+=v;}assert(Math.abs(n/4000-.5)<.03);
const flat={inside:()=>true,height:()=>4,cover:()=>1,zone:()=>1,slope:(x,z,o)=>(o[0]=0,o[1]=1,o[2]=0,o)};
for(const [name,q] of Object.entries(GRASS_PRESETS)){
 const grass=grassSeeds(q.tile,q.count,11),flowers=grassSeeds(q.tile,q.flowers,77);assert.equal(grass.reduce((s,a)=>s+a.length/4,0),q.count);
 for(const [seeds,flower] of [[grass[3],false],[flowers[3],true]]){const w=flower?13:10,out=new Float32Array(seeds.length/4*w),g=growPatch(flat,seeds,q.tile*5,-q.tile*3,flower,out);
  assert(g.count>0&&g.count<=seeds.length/4);if(!flower)assert.equal(g.count,seeds.length/4,name);
  for(let i=0;i<g.count;i++){if(i)assert(out[i*w+7]>=out[(i-1)*w+7],'longest lasting first');assert(out[i*w+7]<=1.0001);assert.equal(out[i*w+1],4);if(flower)assert(meadowFlowers(out[i*w],out[i*w+2])>0);}}
}
console.log('PASS graphics pace and meadow patches');

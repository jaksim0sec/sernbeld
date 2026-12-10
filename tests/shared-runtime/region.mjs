import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import factory from '../../native/shared-runtime/build/authority-wasm/authority_preview.mjs';
import {openAuthority} from '../../platform/web/host.mjs';
const base=new URL('../../native/shared-runtime/build/authority-content/',import.meta.url),read=p=>readFileSync(new URL(p,base));
const data=JSON.parse(read('region/scene.json')),town=JSON.parse(read('town/scene.json')),text=read('region/scene.txt').toString(),glb=read('town/world.glb'),rows=text.split('\n');
assert.equal(data.version,13);assert.equal(data.sourceTownIdentity,town.identity);assert.deepEqual(data.origin,[-1280000,-1280000]);
assert.equal(data.nx,1025);assert.equal(data.nz,1025);assert.equal(data.terrainSamples,1025*1025);
assert.equal(createHash('sha256').update(rows[2]).digest('hex'),data.terrainSha256);
const h=Int32Array.from(rows[2].split(' '),Number);assert.equal(h.length,1025*1025);
const tx=(town.origin[0]-data.origin[0])/2500,tz=(town.origin[1]-data.origin[1])/2500;
for(let z=0;z<town.nz;z++)for(let x=0;x<town.nx;x++)assert.equal(h[(tz+z)*1025+tx+x],town.heights[z*town.nx+x]);
const townRows=read('town/scene.txt').toString().split('\n'),spawnLine=4+data.water.length;
const riverIndex=rows.findIndex(s=>s.startsWith('SBRIVER1 '));assert(riverIndex>spawnLine);
assert.deepEqual([...rows.slice(spawnLine,riverIndex),''],townRows.slice(4+town.water.length),'town collider, resident and economy rows changed');
assert.equal(+rows[riverIndex].split(' ')[1],data.riverTriangles);assert.equal(rows.length-riverIndex-2,data.riverTriangles);
assert.equal(createHash('sha256').update(rows.slice(riverIndex+1,-1).join('\n')).digest('hex'),data.riverSha256);
const open=scene=>openAuthority(factory,scene,glb,{secret:[91,0]});
const old=await open(townRows.join('\n')),fresh=await open(text);
try{
 assert.equal(fresh.save().split(' ')[0],'SBSAVE7');assert.equal(old.save().split(' ')[0],'SBSAVE6');
 assert(!old.restore(fresh.save()));assert(!fresh.restore(old.save()));
 // The same millimetre grid is addressed from different integer origins.
 // Binary64 fractional interpolation can differ by a few ULPs; compare at
 // 1 nanometre (far stricter than the 2 mm movement acceptance gate), not
 // by rewriting the production solver to mimic the bounded origin.
 let maxDelta=0;
 for(let i=0;i<120;i++){
  const a=fresh.step(1,0),b=old.step(1,0);
  for(const k of [0,1,2,5,6,7]){const d=Math.abs(a[k]-b[k]);maxDelta=Math.max(maxDelta,d);assert(d<1e-9,'bounded motion drift '+i+' field '+k+': '+d);}
  for(const k of [3,4,8,9,10,11,12])assert.equal(a[k],b[k],'bounded motion state '+i+' field '+k);
 }
 const a=fresh.targets(),b=old.targets();assert.equal(a.length,b.length);
 for(let i=0;i<a.length;i++){const {position:pa,...ra}=a[i],{position:pb,...rb}=b[i];assert.deepEqual(ra,rb);for(let k=0;k<3;k++)assert(Math.abs(pa[k]-pb[k])<1e-9,'resident position drift');}
 console.log('PASS full grid vs bounded town continuous motion within 1 nm, exact discrete state',maxDelta);
}finally{old.close();fresh.close();}
for(const [x,z] of [[1120,0],[-1120,0],[0,1120],[0,-1120]]){
 const a=rows.slice();a[spawnLine]=[x*1000,z*1000,0,1].join(' ');
 const host=await open(a.join('\n'));
 try{
  const start=host.state(),k=((z+1280)/2.5)*1025+(x+1280)/2.5;
  assert.equal(start[0],x);assert.equal(start[2],z);assert(Math.abs(start[1]-h[k]/1000)<.001);
  for(let i=0;i<90;i++)host.step(1,0);
  const snapshot=host.state(),save=host.save();assert(Math.hypot(snapshot[0]-start[0],snapshot[2]-start[2])>.05,'extended-axis movement did not occur');assert(Math.max(Math.abs(snapshot[0]),Math.abs(snapshot[2]))>1000,'extended-axis state collapsed into legacy bound');assert(save.startsWith('SBSAVE7 '));assert(host.restore(save));assert.deepEqual(host.state(),snapshot);
  assert(!host.restore(save.replace(/^SBSAVE7/,'SBSAVE6')));assert.deepEqual(host.state(),snapshot);
  const other=await open(text);try{assert(other.restore(save));assert.deepEqual(other.state(),snapshot);for(let i=0;i<30;i++)assert.deepEqual(other.step(0,1),host.step(0,1));}finally{other.close();}
  console.log('PASS extended position and exact save/replay',x,z,snapshot.slice(0,3));
 }finally{host.close();}
}
const refs=JSON.parse(read('region/river-reference.json'));let wet=0,dry=0,swim=null,maxWaterDelta=0;
const waterHost=await open(text);
try{
 for(const [x,z,y,ground] of refs){
  const surface=y!==null&&y>0?y:0;if(Math.abs(surface-ground)<.01)continue;
  const actual=waterHost.water(x,z);
  if(surface>ground){assert(actual!==null);const delta=Math.abs(actual-surface);maxWaterDelta=Math.max(maxWaterDelta,delta);assert(delta<.003,'source river surface drift '+delta);if(surface>0){wet++;if(surface-ground>1.6&&!swim)swim=[x,z,surface];}}
  else{assert.equal(actual,null);dry++;}
 }
 assert(wet>100&&dry>0&&swim,'missing wet/dry/deep river source coverage');
}finally{waterHost.close();}
const swimRows=rows.slice();swimRows[spawnLine]=[Math.round(swim[0]*1000),Math.round(swim[1]*1000),0,1].join(' ');
const swimmer=await open(swimRows.join('\n'));
try{
 for(let i=0;i<180;i++)swimmer.step(0,0);
 const s=swimmer.state();assert.equal(s[10],1,'source river did not enter swimming mode');
 assert(Math.abs(s[1]-(swim[2]-1.32))<.05,'river float height');
 const save=swimmer.save();assert(swimmer.restore(save));assert.deepEqual(swimmer.state(),s);
}finally{swimmer.close();}
console.log('PASS actual source ribbon surface samples and swim/save replay',{wet,dry,maxWaterDelta,swim});
const legacyFull=await open([...rows.slice(0,riverIndex),''].join('\n'));
try{
 // Without SBRIVER1 the original sea remains: the selected deep channel
 // can itself be below sea level. Independently sample its registered
 // millimetre grid rather than assume that removing rivers means dry land.
 const gx=(swim[0]+1280)/2.5,gz=(swim[1]+1280)/2.5,ix=Math.floor(gx),iz=Math.floor(gz),u=gx-ix,v=gz-iz,k=iz*1025+ix;
 const [a,b,c,d]=[h[k],h[k+1],h[k+1025],h[k+1026]].map(x=>x/1000);
 const bottom=u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
 assert.equal(legacyFull.water(swim[0],swim[1]),bottom<0?0:null,'optional river extension leaked into grid-only scene');
}finally{legacyFull.close();}
const malformed=rows.slice();malformed[riverIndex]='SBRIVER1 20001';await assert.rejects(open(malformed.join('\n')),/Invalid authority content/);
const bad=rows.slice();bad[1]='-1280000 -1280000 2500 1026 1025';
await assert.rejects(open(bad.join('\n')),/Invalid authority content/);
await assert.rejects(open(text.replace(/^SBSCENE13/,'SBSCENE12')),/Invalid authority content/);
console.log('PASS full registered source grid, bounded compatibility and invalid scene/save gates');

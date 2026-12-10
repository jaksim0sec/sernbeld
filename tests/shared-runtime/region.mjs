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
const natureIndex=rows.findIndex(s=>s.startsWith('SBNATURE1 '));assert(natureIndex>riverIndex);
assert.equal(+rows[riverIndex].split(' ')[1],data.riverTriangles);assert.equal(natureIndex-riverIndex-1,data.riverTriangles);
assert.equal(createHash('sha256').update(rows.slice(riverIndex+1,natureIndex).join('\n')).digest('hex'),data.riverSha256);
const natureRaw=read('region/nature.json'),nature=JSON.parse(natureRaw),cylinders=rows.slice(natureIndex+1,-1).map(s=>s.split(' ').map(Number));
assert.equal(createHash('sha256').update(natureRaw).digest('hex'),data.nature.sha256);
assert.equal(createHash('sha256').update(rows.slice(natureIndex+1,-1).join('\n')).digest('hex'),data.nature.collisionSha256);
assert.equal(cylinders.length,data.nature.cylinders);assert.equal(+rows[natureIndex].split(' ')[1],cylinders.length);
assert.equal(nature.trees.length,data.nature.trees);assert(nature.rocks.every(r=>r.s<=.8));
for(const [i,t] of nature.trees.entries())assert.deepEqual(cylinders[i],[t.x,t.z,(t.kind===1?.26:.34)*t.s+.1,t.y-1,t.y+5].map(x=>Math.round(x*1000)));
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
// Exercise a real registered trunk well outside the old bounded town.
// Check original cylinder top/support and an actual moving body stopping
// at the circular boundary. Select flat terrain and isolated trees only.
const flat=(x,z)=>{const gx=(x+1280)/2.5,gz=(z+1280)/2.5,ix=Math.floor(gx),iz=Math.floor(gz),u=gx-ix,v=gz-iz,k=iz*1025+ix;
 const [a,b,c,d]=[h[k],h[k+1],h[k+1025],h[k+1026]].map(v=>v/1000);return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);};
const tree=cylinders.find(([xm,zm,rm,y0,y1],i)=>{
 if(i>=nature.trees.length)return false;const x=xm/1000,z=zm/1000,r=rm/1000,y=flat(x,z);
 return x>100&&x<900&&z>0&&z<900&&y>3&&Math.abs(flat(x-3,z)-y)<.12&&Math.abs(flat(x-1.5,z)-y)<.08&&cylinders.every((c,j)=>i===j||Math.hypot(c[0]/1000-x,c[1]/1000-z)>6);
});assert(tree,'missing isolated source tree test');
const [cx,cz,cr,cy0,cy1]=tree.map(v=>v/1000),treeRows=rows.slice();treeRows[spawnLine]=[Math.round((cx-3)*1000),Math.round(cz*1000),0,1].join(' ');
const walker=await open(treeRows.join('\n'));
try{
 assert(Math.abs(walker.floor(cx,cz,cy1+.01)-cy1)<.001);
 for(let i=0;i<180;i++)walker.step(1,0);
 const s=walker.state(),distance=Math.hypot(s[0]-cx,s[2]-cz);
 assert(s[0]<cx&&distance>=cr+.35-.012&&distance<cr+.45,'source trunk collision '+JSON.stringify({s,distance,cr}));
 const save=walker.save();assert(walker.restore(save));assert.deepEqual(walker.state(),s);
 console.log('PASS actual source trunk circular collision and support/save replay',{tree,distance,trees:nature.trees.length});
}finally{walker.close();}
const invalidNature=rows.slice();invalidNature[natureIndex]='SBNATURE1 30001';await assert.rejects(open(invalidNature.join('\n')),/Invalid authority content/);
const malformed=rows.slice();malformed[riverIndex]='SBRIVER1 20001';await assert.rejects(open(malformed.join('\n')),/Invalid authority content/);
const bad=rows.slice();bad[1]='-1280000 -1280000 2500 1026 1025';
await assert.rejects(open(bad.join('\n')),/Invalid authority content/);
await assert.rejects(open(text.replace(/^SBSCENE13/,'SBSCENE12')),/Invalid authority content/);
console.log('PASS full registered source grid, bounded compatibility and invalid scene/save gates');

// Candidate scene is deliberately not packed into the active Web route until
// direct collision and replay acceptance. Existing production scene untouched.
const rockScene=read('region/rock-scene.txt').toString(),rockRows=rockScene.split('\n'),rockMeta=JSON.parse(read('region/rock-scene.json')),rockData=JSON.parse(read('region/rock-collision.json'));
const ri=rockRows.findIndex(s=>s.startsWith('SBROCK1 '));assert(ri>natureIndex);
assert.deepEqual(rockRows.slice(1,ri),rows.slice(1,-1));
assert.equal(createHash('sha256').update(rockRows.slice(ri+1,-1).join('\n')).digest('hex'),rockMeta.rockSha256);
assert.equal(rockData.instances.length,data.nature.deferredRocks);
assert.equal(rockMeta.instances,rockData.instances.length);
const fullNatureRaw=read('region/rock-nature.json'),fullNature=JSON.parse(fullNatureRaw);
assert.equal(createHash('sha256').update(fullNatureRaw).digest('hex'),rockMeta.nature.sha256);
assert.equal(fullNature.rocks.length,rockMeta.nature.rocks);assert.equal(rockMeta.nature.deferredRocks,0);
for(const r of rockData.instances)assert.deepEqual(fullNature.rocks[r.sourceIndex],r.placement);
assert.deepEqual(fullNature.rocks.filter(r=>r.s<=.8),nature.rocks);assert.deepEqual(fullNature.trees,nature.trees);
assert.equal(createHash('sha256').update(data.identity+'\n'+rockMeta.rockSha256+'\n'+rockMeta.nature.sha256).digest('hex'),rockMeta.identity);
const original=await open(text),candidate=await open(rockScene);
try{
 assert(!candidate.restore(original.save()));assert(!original.restore(candidate.save()));
 let checked=0;
 for(const r of rockData.instances){
  const {x,y,z}=r.placement;if(x<100||x>950||z<0||z>950||y<3||cylinders.some(c=>Math.hypot(c[0]/1000-x,c[1]/1000-z)<c[2]/1000+2))continue;
  const p=rockData.prototypes[r.variant],m=r.matrix;
  let expected=-Infinity;
  for(let i=0;i<p.length;i+=9){
   const t=[0,3,6].map(j=>{const a=p[i+j],b=p[i+j+1],c=p[i+j+2];return [m[0]*a+m[4]*b+m[8]*c+m[12],m[1]*a+m[5]*b+m[9]*c+m[13],m[2]*a+m[6]*b+m[10]*c+m[14]];});
   const [a,b,c]=t,ux=b[0]-a[0],uz=b[2]-a[2],vx=c[0]-a[0],vz=c[2]-a[2],det=ux*vz-uz*vx;if(det>=-1e-9)continue;
   const dx=x-a[0],dz=z-a[2],u=(dx*vz-dz*vx)/det,v=(ux*dz-uz*dx)/det;
   if(u>=0&&v>=0&&u+v<=1)expected=Math.max(expected,a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]));
  }
  if(!Number.isFinite(expected)||expected<flat(x,z)+.3)continue;
  const actual=candidate.floor(x,z,expected+.0001);assert(actual!==null&&Math.abs(actual-expected)<.001,'original rock support '+JSON.stringify({expected,actual,x,z}));checked++;
  if(checked===24)break;
 }
 assert(checked>=12,'insufficient independent source rock support samples');
 for(let i=0;i<120;i++)candidate.step(1,0);const state=candidate.state(),save=candidate.save();assert(candidate.restore(save));assert.deepEqual(candidate.state(),state);
 console.log('PASS registered compact rock source support and exact save replay',{checked,instances:rockMeta.instances,triangles:rockMeta.triangles});
}finally{original.close();candidate.close();}
const invalidRock=rockRows.slice();invalidRock[ri]='SBROCK1 4 10001';await assert.rejects(open(invalidRock.join('\n')),/Invalid authority content/);

// Highland candidate is intentionally not the visible active region until
// all source analytic and mesh collision policies are available.
const highlandText=read('region/highland-scene.txt').toString(),highlandRows=highlandText.split('\n'),highlandMeta=JSON.parse(read('region/highland-scene.json')),highlandPartsRaw=read('region/highland-parts.json'),highlandParts=JSON.parse(highlandPartsRaw);
const hi=highlandRows.findIndex(s=>s.startsWith('SBHIGHLAND1 ')),hr=highlandRows.findIndex(s=>s.startsWith('SBROCK1 '));
assert(hi>0&&hr>hi);assert.deepEqual(highlandRows.slice(1,hi),rockRows.slice(1,ri));assert.deepEqual(highlandRows.slice(hr),rockRows.slice(ri));
assert.equal(createHash('sha256').update(highlandRows.slice(hi,hr).join('\n')).digest('hex'),highlandMeta.hash);
assert.equal(createHash('sha256').update(highlandPartsRaw).digest('hex'),highlandMeta.partsHash);
assert.equal(highlandMeta.highland.parts,highlandParts.parts.length);assert.equal(highlandMeta.nature.sha256,rockMeta.nature.sha256);assert.equal(highlandMeta.baseIdentity,rockMeta.identity);
assert.equal(highlandParts.parts.filter(p=>p.collision==='mesh').length,highlandMeta.meshCount);assert.equal(highlandParts.parts.filter(p=>p.collision==='analytic').length,highlandMeta.primitiveCount);
assert(highlandRows.some(s=>s.startsWith('SBHPRIM1 ')));
const ruinHost=await open(highlandText);
try{
 let checked=0;
 for(const [id,x,y,z] of JSON.parse(read('region/highland-support.json'))){
  const actual=ruinHost.floor(x,z,y+.000001);
  // A different overlapping source can win within the existing 2mm
  // support skin. Never accept missing or lower geometry.
  assert(actual!==null&&Math.abs(actual-y)<.0021,'source ruin mesh support '+JSON.stringify({id,x,y,z,actual}));
  checked++;
 }
 assert(checked>0);const save=ruinHost.save();assert(ruinHost.restore(save));assert.equal(ruinHost.save(),save);
 console.log('PASS exact source highland mesh authority support and save',{checked,sites:highlandMeta.sites.length,meshCount:highlandMeta.meshCount,faces:highlandMeta.faces,analytic:highlandMeta.primitiveCount});
}finally{ruinHost.close();}
const badHighland=highlandRows.slice();badHighland[hi]='SBHIGHLAND1 1001';await assert.rejects(open(badHighland.join('\n')),/Invalid authority content/);

// Exact original visual far ring. No collision outside the registered grid.
const farRaw=read('world-presentation/far-ring.bin'),farMeta=JSON.parse(read('world-presentation/manifest.json'));
assert.equal(farRaw.subarray(0,6).toString(),'SBFAR1');
assert.equal(createHash('sha256').update(farRaw).digest('hex'),farMeta.sources['far-ring.bin'].sha256);
const farVertices=farRaw.readUInt32LE(8),farIndices=farRaw.readUInt32LE(12);assert.equal(farVertices,farMeta.farRing.vertices);assert.equal(farIndices,farMeta.farRing.triangles*3);
assert.equal(farRaw.length,16+(farVertices*6+farIndices)*4);let farMax=0;
for(let i=0;i<farVertices;i++){const p=16+i*12;farMax=Math.max(farMax,Math.abs(farRaw.readFloatLE(p)),Math.abs(farRaw.readFloatLE(p+8)));}
assert.equal(farMax,farMeta.config.farHalf);
for(let i=0;i<farIndices;i++)assert(farRaw.readUInt32LE(16+farVertices*24+i*4)<farVertices);
assert.equal(farMeta.farRing.visualOnly,true);
console.log('PASS exact original visual far ring export',{vertices:farVertices,triangles:farIndices/3,extent:farMax});

// Source street tails complement, rather than replace, bounded-town GLBs.
const roadRaw=read('region/roads/manifest.json'),roadManifest=JSON.parse(roadRaw);
assert.equal(createHash('sha256').update(roadRaw).digest('hex'),rockMeta.roadTails.sha256);
assert.equal(roadManifest.visualOnly,true);assert.equal(roadManifest.chunks.length,rockMeta.roadTails.chunks);
assert.equal(roadManifest.chunks.reduce((n,r)=>n+r.triangles,0),rockMeta.roadTails.triangles);
assert.equal(roadManifest.coverage.reduce((n,r)=>n+r.tail,0),rockMeta.roadTails.triangles);
for(const r of roadManifest.coverage)assert.equal(r.bounded+r.tail+r.outside,r.total);
for(const chunk of roadManifest.chunks){const bytes=read('region/roads/'+chunk.file);assert.equal(bytes.length,chunk.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),chunk.sha256);assert(chunk.bounds.every(v=>Math.abs(v)<=1280));}
console.log('PASS exact original road-tail complementary geometry',{chunks:roadManifest.chunks.length,triangles:rockMeta.roadTails.triangles,sourceStreets:roadManifest.coverage.length});

 // Verify candidate outer samples as a distinct, hashed ring. Never treat
 // the procedural interpolation error or render-only far ring as zero.
 const outerRaw=read('region/outer-height.i32'),outerRef=JSON.parse(read('region/outer-reference.json')),om=outerRef.meta;
 assert.equal(om.candidateOnly,true);assert.equal(om.innerSha256,data.terrainSha256);
 assert.equal(om.outerCount,om.n*om.n-1025*1025);assert.equal(outerRaw.length,om.outerCount*4);
 assert.equal(createHash('sha256').update(outerRaw).digest('hex'),om.sha256);
 const outerGrid=new Int32Array(om.n*om.n);let byte=0;
 for(let j=0;j<om.n;j++)for(let i=0;i<om.n;i++){
  const inner=i>=om.margin&&j>=om.margin&&i<om.margin+1025&&j<om.margin+1025;
  outerGrid[j*om.n+i]=inner?h[(j-om.margin)*1025+i-om.margin]:outerRaw.readInt32LE(byte);
  if(!inner)byte+=4;
 }
 assert.equal(byte,outerRaw.length);
 const error=outerRef.probes.map(([i,j,u,v,y])=>{const k=j*om.n+i,a=outerGrid[k],b=outerGrid[k+1],c=outerGrid[k+om.n],d=outerGrid[k+om.n+1];return Math.abs((u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v))/1000-y);}).sort((a,b)=>a-b);
 assert.equal(error.length,om.probeCount);assert.equal(error.at(-1),om.maxErrorM);assert.equal(error[Math.floor((error.length-1)*.95)],om.p95ErrorM);
 console.log('PASS outer candidate integrity and interpolation error replay',JSON.stringify(om));
 const roofMeta=JSON.parse(read('region/roof-candidate.json')),roofText=read('region/roof-scene.txt').toString();
 assert.equal(roofMeta.baseIdentity,highlandMeta.identity);
 const roofHost=await open(roofText);
 try{const save=roofHost.save();assert(roofHost.restore(save));assert.equal(roofHost.save(),save);const legacy=await open(highlandText);try{assert(!legacy.restore(save));}finally{legacy.close();}}
 finally{roofHost.close();}
 console.log('PASS distinct source roof candidate scene/save identity');

 const exactOuter=read('region/outer-scene.txt').toString(),exactMeta=JSON.parse(read('region/outer-scene.json'));
 assert.equal(exactMeta.version,14);assert.equal(exactMeta.baseIdentity,roofMeta.identity);
 const sourceBody=exactOuter.slice(exactOuter.indexOf('SBOUTERSOURCE1\n'));
 assert.equal(createHash('sha256').update(sourceBody).digest('hex'),exactMeta.outer.sourceSha256);
 assert.equal(Buffer.byteLength(sourceBody),exactMeta.outer.sourceBytes);
 const exactHost=await open(exactOuter);
 try{
  const sourceProbes=read('region/outer-source-reference.txt').toString().trim().split('\n').map(row=>row.split(' ').map(Number));
  for(const [x,z,y] of sourceProbes){const got=exactHost.floor(x,z,1000);assert(got!==null&&Math.abs(got-y)<.0005,'exact outer WASM host floor '+JSON.stringify({x,z,y,got}));}
  const save=exactHost.save();assert(save.startsWith('SBSAVE8 '));assert(exactHost.restore(save));assert.equal(exactHost.save(),save);
  const previous=await open(roofText);try{assert(!previous.restore(save));assert(!exactHost.restore(previous.save()));}finally{previous.close();}
 }finally{exactHost.close();}
 const badOuter=exactOuter.slice(0,exactOuter.indexOf('SBOUTERSOURCE1\n'));
 await assert.rejects(open(badOuter),/Invalid authority content/);
 console.log('PASS exact procedural outer WASM host queries, versioned persistence and truncated source rejection');

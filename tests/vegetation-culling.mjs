import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const s=readFileSync(new URL('../src/gameplay/gameplay.part.js',import.meta.url),'utf8');
const part=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
const {grassWrappedSpans,grassSeedBuckets}=new Function(part('function grassWrappedSpans','var Grass=class')+'return {grassWrappedSpans,grassSeedBuckets};')();
const {vegetationQuadrant,impostorBounds}=new Function('const YOFF=-.4;'+part('function vegetationQuadrant','var Forest = class')+'return {vegetationQuadrant,impostorBounds};')();
const rng=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
for(const [tile,count] of [[54,60000],[72,150000],[92,320000],[60,9000]]){
 const r=rng(11),buckets=grassSeedBuckets(tile,count,rng(11)),original=new Map();
 for(let i=0;i<count;i++){const v=[Math.fround((r()-.5)*tile),Math.fround((r()-.5)*tile),Math.fround(r()),Math.fround(r())].join(',');original.set(v,(original.get(v)??0)+1)}
 let total=0;
 for(const b of buckets)for(let i=0;i<b.data.length;i+=4){
  const v=Array.from(b.data.subarray(i,i+4)).join(',');assert(original.get(v)>0);original.set(v,original.get(v)-1);total++;
  assert(b.data[i]>=b.x0&&b.data[i]<=b.x1&&b.data[i+1]>=b.z0&&b.data[i+1]<=b.z1);
 }
 assert.equal(total,count);assert([...original.values()].every(v=>v===0));
}
const r=rng(5);
for(let i=0;i<20000;i++){
 const tile=[54,60,72,92][i%4],lo=(r()-.5)*tile,hi=Math.min(tile*.5,lo+r()*tile*.25),center=(r()-.5)*6000;
 const spans=grassWrappedSpans(lo,hi,center,tile);
 for(const x of [lo,hi,lo+(hi-lo)*r()]){
  const wrapped=center+((x-center+.5*tile)%tile+tile)%tile-.5*tile;
  assert(spans.some(([a,b])=>wrapped>=a-1e-8&&wrapped<=b+1e-8),'wrap lost an instance');
 }
}
assert.deepEqual([vegetationQuadrant(-1,-1,0,0),vegetationQuadrant(1,-1,0,0),vegetationQuadrant(-1,1,0,0),vegetationQuadrant(1,1,0,0)],[0,1,2,3]);
assert.deepEqual(impostorBounds({x:10,y:3,z:20,s:2},{z:4,w:6}),[6,2.2,16,14,14.2,24]);
console.log('PASS: exact seed preservation, conservative torus wrapping, spatial quadrant and billboard bounds');

const {worldDensityFieldUniforms,worldDensityFieldGLSL}=new Function('Vector4','Vector2',part('function worldDensityFieldUniforms','function grassMaterial')+'return {worldDensityFieldUniforms,worldDensityFieldGLSL};')(
 class{constructor(...v){this.v=v}},class{constructor(...v){this.v=v}});
assert.deepEqual(worldDensityFieldUniforms(),{zones:[],profiles:[]});
const field={center:[-650,550],innerRadius:22,outerRadius:145,patchSize:6,threshold:.65};
const u=worldDensityFieldUniforms([field,{...field,center:[10,20]}]);
assert.deepEqual(u.zones.map(v=>v.v),[[-650,550,22,145],[10,20,22,145]]);
assert.deepEqual(u.profiles[0].v,[1/48,.65]);
assert.throws(()=>worldDensityFieldUniforms([{...field,outerRadius:22}]));
assert.throws(()=>worldDensityFieldUniforms([{...field,patchSize:0}]));
assert.match(worldDensityFieldGLSL(0),/return 1\./);
assert.match(worldDensityFieldGLSL(2),/uDensityZones\[2\]/);
assert.match(worldDensityFieldGLSL(2),/if\(d>=zone\.w\)continue/);
assert.match(worldDensityFieldGLSL(2),/coverage=min\(coverage,smoothstep/);
assert(s.indexOf('float zoneCoverage=worldDensityCoverage(xz)')<s.indexOf('float hg=textureLod(uHeight',s.indexOf('function grassMaterial')));
assert(s.includes('new Grass(scene,region.vegetationDensityFields??[])'));
assert(s.includes('grassMaterial(tile,flower,this.densityFields)'));
console.log('PASS: world density field configuration, overlap composition and grass/flower shader wiring');

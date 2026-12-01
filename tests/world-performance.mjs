import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/gameplay/gameplay.part.js',import.meta.url),'utf8');
const part=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const NavGrid=new Function('groundAt','waterLevel','occupiedAt',part('var NavGrid = class','var NAMED =')+'return NavGrid;')(()=>0,()=>0,()=>false);
const nav=new NavGrid(0,0,20,20,2);
const a=nav.path(1,1,17,17), b=nav.path(1.2,1.2,17.3,17.3);
assert(a && b);
assert.equal(nav.pathCache.size,1);
assert.deepEqual(b.at(-1),[17.3,17.3]);
a[0][0]=999;
assert.notEqual(nav.path(1,1,17,17)[0][0],999);
nav.invalidatePaths();assert.equal(nav.pathCache.size,0);
const Geo=new Function(part('var Geo = class','function townMaterial')+'return Geo;')();
Geo.prototype.mesh=function(){return this;};
const city=new Geo();
city.tri([0,0,0],[2,0,0],[0,0,2],[1,0,0],1);
city.tri([100,0,0],[102,0,0],[100,0,2],[0,1,0],2);
const chunks=city.meshChunks(null);
assert.equal(chunks.length,2);
for(const k of ['p','n','c','t'])assert.deepEqual(chunks.flatMap(v=>v[k]),city[k]);
const quality=new Function('IS_MOBILE','CFG',part('var GRAPHICS =','var WIND_HEAD =')+'return {GRAPHICS,graphicsKey};')(true,{dprMax:1.5});
assert.equal(quality.graphicsKey(null),'medium');
assert.equal(quality.graphicsKey('low'),'low');
for(const k of ['dpr','terrainSplit','trees','grass','rocks','npcRange','npcDetail'])assert(quality.GRAPHICS.low[k]<quality.GRAPHICS.high[k]);
for(const preset of [quality.GRAPHICS.medium,quality.GRAPHICS.low]){
 assert.equal(preset.shadowMs,0,'Character shadows must not hold an older pose');
 assert(preset.shadowScale<1,'Reduce shadow map size to offset the higher update rate');
}
const start=source.indexOf('function residentLOD('),end=source.indexOf('var Townsfolk',start);
const residentLOD=new Function('LOD0','LOD1',source.slice(start,end)+'return residentLOD;')(14,38);
for(const preset of Object.values(quality.GRAPHICS)){
 const detail=preset.npcDetail, near=14*detail, far=38*detail;
 assert.equal(residentLOD(near+.5,detail,0),0);
 assert.equal(residentLOD(near-.5,detail,1),1);
 assert.equal(residentLOD(near+1.1,detail,0),1);
 assert.equal(residentLOD(far-.5,detail,2),2);
 assert.equal(residentLOD(far-1.1,detail,2),1);
}
const {Townsfolk}=new Function('SHADOW','residentLOD',part('var Townsfolk = class','  // nearest person in front of the player within reach')+'};return {Townsfolk};')(12,residentLOD);
for(const preset of Object.values(quality.GRAPHICS)){
 const samples=[];
 const entry=[0,'plaza','idle'];
 const resident={def:{id:'performance-resident'},talkT:0,x:10,y:0,z:0,entry,poseOffset:0,ch:{
  group:{position:{set(){}},rotation:{}},setLOD(){},setShadow(){},animate(dt,t){samples.push(t);}
 }};
 const folk={entry:()=>entry,queue:[],list:[resident],quality:preset};
 for(let i=1;i<=60;i++){
  Townsfolk.prototype.update.call(folk,1/60,i/60,12,{pos:{x:0,z:0}},{x:0,y:0,z:0});
 }
 assert.equal(samples.length,60,'A nearby NPC pose updates on every rendered frame');
}
console.log('PASS: graphics presets, spatial geometry preservation, route cache and endpoint isolation');

// The vendored r180 render ID must advance before object projection, not
// between projection and shadows. Otherwise a shadow caster can retain the
// prior frame's bone texture while custom garment uniforms use current bones.
const vendor=readFileSync(new URL('../src/vendor/three-gltf.part.js',import.meta.url),'utf8');
function verifySkeletonFrames(engine){
 const start=engine.indexOf('function WebGLObjects('),end=engine.indexOf('var emptyTexture',start);
 const makeObjects=new Function(engine.slice(start,end)+'return WebGLObjects;')();
 const renderStart=engine.indexOf('this.render = function(scene, camera)');
 const render=engine.slice(renderStart,engine.indexOf('function projectObject(',renderStart));
 const positions=[
  ['increment',render.indexOf('this.info.render.frame++;')],
  ['project',render.indexOf('projectObject(scene, camera, 0, _this.sortObjects);')],
  ['shadow',render.indexOf('shadowMap.render(shadowsArray, scene, camera);')]
 ];
 assert(positions.every(([,i])=>i>=0),'Renderer stage anchors must be present');
 assert.equal(render.split('this.info.render.frame++;').length,2,'Exactly one frame increment per render');
 const stages=positions.sort((a,b)=>a[1]-b[1]).map(([stage])=>stage);
 const stale=[],extra=[];
 for(const interval of [0,1,2,3,5]){
  const info={render:{frame:0}};
  const objects=makeObjects({}, {get:(_,g)=>g,update(){}},{},info);
  let pose=-1,body=-1,updates=0;
  const skeleton={update(){body=pose;updates++;}};
  const mesh={geometry:{},isSkinnedMesh:true,skeleton};
  const shared={geometry:{},isSkinnedMesh:true,skeleton};
  for(let i=0;i<24;i++){
   pose=i;const priorUpdates=updates;
   for(const stage of stages){
    if(stage==='increment')info.render.frame++;
    if(stage==='project'||stage==='shadow'&&interval>0&&i%interval===0){
     objects.update(mesh);objects.update(shared);
    }
   }
   if(body!==pose)stale.push([interval,i,body]);
   if(updates-priorUpdates!==1)extra.push([interval,i,updates-priorUpdates]);
  }
 }
 assert.equal(stale.length,0,'Stale skeleton: '+JSON.stringify(stale));
 assert.equal(extra.length,0,'Skeleton must update only once per frame: '+JSON.stringify(extra));
 const xr=render.indexOf('projectObject(depthSensingMesh');
 assert(xr<0||render.indexOf('this.info.render.frame++;')<xr,'XR projection must use the current frame ID');
}
verifySkeletonFrames(vendor);
console.log('PASS: vendor skeleton cache remains current across intermittent shadow passes');

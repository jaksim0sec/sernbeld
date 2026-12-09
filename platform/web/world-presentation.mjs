// Reuse the source environment shaders verbatim on the registered C++ world.
// No new physics, independently advancing clock, or change to the approved lab.
import {PAINTERLY_GLSL,PAINTERLY_WATER_GLSL,PAINTERLY_PROFILES,createPainterlyEnvironment} from './src/render/materials/painterly-standard.js';
function cut(s,a,b){
 const i=s.indexOf(a),j=s.indexOf(b,i);if(i<0||j<=i)throw Error('Original rendering source boundary: '+a);return s.slice(i,j);
}
export async function openWorldPresentation(T,scene,renderer,camera,model,host,content,checked,sun,hemisphere){
 const base=new URL('../world-presentation/',content),src=new URL('./src/',import.meta.url);
 const [meta,region,source,game,world]=await Promise.all([
  checked(new URL('manifest.json',base)).then(r=>r.json()),
  checked(new URL('world/region.part.js',src)).then(r=>r.text()),
  checked(new URL('render/world-render.part.js',src)).then(r=>r.text()),
  checked(new URL('gameplay/gameplay.part.js',src)).then(r=>r.text()),
  checked(new URL('scene.json',content)).then(r=>r.json())
 ]);
 if(meta.version!==1||meta.region!==world.region||meta.config.cell!==world.cell/1000)throw Error('World presentation identity mismatch');
 const bytes=async file=>{
  const data=await checked(new URL(file,base)).then(r=>r.arrayBuffer()),expected=meta.sources[file];
  if(data.byteLength!==expected.bytes)throw Error('World presentation texture size '+file);
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
  if(hash!==expected.sha256)throw Error('World presentation texture digest '+file);
  return data;
 };
 const [hb,mb,bb]=await Promise.all(['height.u16','mask.rgba','bake.rgba'].map(bytes));
 const {gridN,bakeN}=meta;
 if(hb.byteLength!==gridN*gridN*2||mb.byteLength!==gridN*gridN*4||bb.byteLength!==bakeN*bakeN*4)throw Error('Invalid source texture dimensions');
 // Same source functions, texture generators, GLSL and phase table used in
 // the original game. The source is pinned to the checkout, not user input.
 const aliases='const {Vector3,Vector2,ShaderMaterial,UniformsUtils,UniformsLib,FrontSide,BackSide,DoubleSide,DataTexture,RGBAFormat,RepeatWrapping,LinearFilter,LinearMipmapLinearFilter,Mesh,SphereGeometry,PlaneGeometry,CanvasTexture}=T; const three_module_exports=T,CFG=meta.config,GRID_N=meta.gridN;';
 const api=new Function('T','meta','PAINTERLY_GLSL','PAINTERLY_WATER_GLSL','PAINTERLY_PROFILES','createPainterlyEnvironment',
  aliases+'\n'+cut(region,'function mulberry32(','var N3 = makePerlin(4242);')+'\nvar N3=makePerlin(4242);\n'+
  cut(source,'var shared =','var SPLIT =')+'\n'+cut(source,'var WATER_COMMON =','function makeRivers(')+'\n'+
  cut(game,'var CLOCK_RATE =','var NavGrid = class')+'\nreturn {shared,makeNoiseTexture,makeNatureNoiseTexture,makeStrokeTexture,makeTerrainMaterial,makeSky,makeOcean,GameClock};'
 )(T,meta,PAINTERLY_GLSL,PAINTERLY_WATER_GLSL,PAINTERLY_PROFILES,createPainterlyEnvironment);
 const {shared}=api;
 const texture=(data,size,format,type)=>{
  const t=new T.DataTexture(data,size,size,format,type);
  t.magFilter=t.minFilter=T.LinearFilter;t.flipY=false;t.needsUpdate=true;return t;
 };
 shared.uHeight.value=texture(new Uint16Array(hb),gridN,T.RedFormat,T.HalfFloatType);shared.uHeight.value.unpackAlignment=2;
 shared.uMask.value=texture(new Uint8Array(mb),gridN,T.RGBAFormat,T.UnsignedByteType);
 shared.uBake.value=texture(new Uint8Array(bb),bakeN,T.RGBAFormat,T.UnsignedByteType);
 shared.uNoise.value=api.makeNoiseTexture();shared.uNatureNoise.value=api.makeNatureNoiseTexture();shared.uStroke.value=api.makeStrokeTexture();
 const aniso=Math.min(4,renderer.capabilities.getMaxAnisotropy());
 for(const k of ['uNoise','uNatureNoise','uStroke'])shared[k].value.anisotropy=aniso;
 shared.uSunDir.value.fromArray(meta.sun).normalize();
 const terrain=model.scene.getObjectByName('original-grid-tile');
 if(!terrain?.isMesh)throw Error('Missing registered original terrain mesh');
 const oldTerrainMaterial=terrain.material;
 if(!terrain.geometry.index)throw Error('Original grid indices missing');
 // Correct the generated smooth normals (GLB originally carried no normals).
 terrain.geometry.computeVertexNormals();
 // Only terrain registered in the current authority tile is drawn. Stairs
 // belong to existing physical geometry; never clip a render-only passage.
 const terrainMaterial=api.makeTerrainMaterial({clipStairs:false});
 terrain.material=terrainMaterial;terrain.receiveShadow=true;terrain.castShadow=false;
 const sky=api.makeSky();sky.scale.setScalar(camera.far*.7/1e4);scene.add(sky);
 const ocean=api.makeOcean();
 const [x,z]=world.origin.map(v=>v/1000),nx=world.nx??world.size,nz=world.nz??world.size,cell=world.cell/1000;
 const w=(nx-1)*cell,d=(nz-1)*cell;
 ocean.scale.set(w,1,d);ocean.position.set(x+w/2,meta.config.seaLevel,z+d/2);scene.add(ocean);
 const mark=o=>o.traverse(n=>{if(n.isMesh&&n!==terrain){
  const mats=Array.isArray(n.material)?n.material:[n.material];
  const transparent=mats.some(m=>m.transparent);
  n.castShadow=!transparent;n.receiveShadow=!transparent;
  // Preserve the canonical GLB PBR, including glass/emission and maps.
  for(const m of mats)if(m.transparent)m.depthWrite=false;
 }});
 mark(model.scene);
 renderer.toneMapping=T.NoToneMapping;renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const mobile=matchMedia('(pointer:coarse)').matches||Math.min(innerWidth,innerHeight)<600;
 const E=mobile?74:100;
 sun.castShadow=true;sun.shadow.mapSize.setScalar(mobile?1024:2048);
 const sc=sun.shadow.camera;Object.assign(sc,{left:-E,right:E,top:E,bottom:-E,near:1,far:1050});sc.updateProjectionMatrix();
 sun.shadow.bias=-22e-5;sun.shadow.normalBias=mobile?.26:.16;scene.add(sun.target);
 hemisphere.color.setHex(0xffffff);hemisphere.groundColor.setHex(0x777777);
 const dir=shared.uSunDir.value,right=new T.Vector3().crossVectors(new T.Vector3(0,1,0),dir).normalize(),up=new T.Vector3().crossVectors(dir,right).normalize(),center=new T.Vector3();
 const clock=new api.GameClock(1,8);let lastShadow=-Infinity,lastTick=-1,lastChunk=-1,dirty=true;
 // Time is derived from the C++ schedule clock (60 ticks/minute). Restore
 // and pause therefore cannot make environment and NPC time diverge.
 function update(p,yaw,chunkCount){
  const tick=p[3];clock.hour=(8+tick/3600)%24;clock.day=1+Math.floor((8+tick/3600)/24);clock.apply();shared.uTime.value=tick/60;
  sky.position.copy(camera.position);
  sun.intensity=.15+.85*shared.uDay.value;
  shared.uUnderwaterSurface.value=camera.position.y<meta.config.seaLevel?meta.config.seaLevel:-1e6;
  if(tick<lastTick||chunkCount!==lastChunk)dirty=true;
  if(dirty||tick-lastShadow>=15){
   center.set(p[0]-Math.sin(yaw)*E*.55,p[1],p[2]-Math.cos(yaw)*E*.55);
   const texel=2*E/sun.shadow.mapSize.x;
   const a=Math.round(center.dot(right)/texel)*texel,b=Math.round(center.dot(up)/texel)*texel,c=center.dot(dir);
   sun.target.position.copy(right).multiplyScalar(a).addScaledVector(up,b).addScaledVector(dir,c);
   sun.position.copy(sun.target.position).addScaledVector(dir,700);sun.target.updateMatrixWorld();
   renderer.shadowMap.needsUpdate=true;lastShadow=tick;dirty=false;
  }
  lastChunk=chunkCount;lastTick=tick;
 }
 return {mark,update,get hour(){return clock.hour;},get day(){return shared.uDay.value;},get textures(){return 6;},dispose(){
  terrain.material=oldTerrainMaterial;terrainMaterial.dispose();sky.removeFromParent();sky.geometry.dispose();sky.material.dispose();
  ocean.removeFromParent();ocean.geometry.dispose();ocean.material.dispose();
  for(const k of ['uHeight','uMask','uBake','uNoise','uNatureNoise','uStroke'])shared[k].value.dispose();
  sun.shadow.map?.dispose();
 }};
}

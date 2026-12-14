// Reuse the source environment shaders verbatim on the registered C++ world.
// No new physics, independently advancing clock, or change to the approved lab.
import {openOuterTerrain,clipFar} from './outer-terrain.mjs';
import {createTownLightPool} from './src/world/town-v14.js';
import {PAINTERLY_GLSL,PAINTERLY_WATER_GLSL,PAINTERLY_PROFILES,createPainterlyEnvironment} from './src/render/materials/painterly-standard.js';
function cut(s,a,b){
 const i=s.indexOf(a),j=s.indexOf(b,i);if(i<0||j<=i)throw Error('Original rendering source boundary: '+a);return s.slice(i,j);
}
export async function openWorldPresentation(T,scene,renderer,camera,model,host,content,checked,sun,hemisphere,splitOuter=true){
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
 const aliases='const {Vector3,Vector2,ShaderMaterial,UniformsUtils,UniformsLib,FrontSide,BackSide,DoubleSide,DataTexture,RGBAFormat,RepeatWrapping,LinearFilter,LinearMipmapLinearFilter,Mesh,SphereGeometry,PlaneGeometry,CanvasTexture,Group,BufferGeometry,Float32BufferAttribute,SpriteMaterial,Sprite,Vector4,LinearMipmapNearestFilter,Matrix4,Quaternion,Euler,Color,Box3,Sphere,InstancedMesh,InstancedBufferGeometry,InstancedBufferAttribute,WebGLRenderTarget,Scene,OrthographicCamera,MeshDepthMaterial,RGBADepthPacking,Points,BufferAttribute,Frustum,IcosahedronGeometry,Matrix3,BoxGeometry,CylinderGeometry,LatheGeometry,Shape,ExtrudeGeometry}=T; const three_module_exports=T,CFG=meta.config,GRID_N=meta.gridN,CHUNK_CELLS=CFG.chunk/CFG.cell,World={rivers:meta.riverPaths??[],region:{id:meta.region}}; const IS_MOBILE=matchMedia("(pointer: coarse)").matches||Math.min(innerWidth,innerHeight)<600; const WorldCollision=null; const addCyl=()=>{}; const sample=(x,z)=>meta.greatTree?.y+.5;';
 const nature=world.nature?await (async()=>{const raw=await checked(new URL('nature.json',content)).then(r=>r.text());const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),v=>v.toString(16).padStart(2,'0')).join('');if(digest!==world.nature.sha256)throw Error('Nature digest mismatch');const v=JSON.parse(raw);if(v.trees.length!==world.nature.trees||v.rocks.length!==(world.nature.rocks??world.nature.decorativeRocks)||v.rocks.filter(r=>r.s>.8).length!==(world.nature.collidableRocks??0)||v.trees.length+Number(!!v.greatTree)!==world.nature.cylinders)throw Error('Nature registration count mismatch');return v;})():null;
 const highland=world.highland?await (async()=>{const raw=await checked(new URL('highland-parts.json',content)).then(r=>r.text());const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),v=>v.toString(16).padStart(2,'0')).join('');if(digest!==world.highland.partsHash)throw Error('Highland placement digest mismatch');const data=JSON.parse(raw);if(data.version!==1||data.parts.length!==world.highland.parts||data.meshCount!==world.highland.meshCount||data.primitiveCount!==world.highland.primitiveCount||data.visualTriangles!==world.highland.visualTriangles)throw Error('Highland placement registration mismatch');return data;})():null;
 const highlandCode=highland?cut(game,'function mesh(geo','function box(g,')+'\n'+cut(game,'function labProfileGeometry(','function curvedLabGeometry(')+'\n'+cut(game,'function worldPlacementGeometry(','function placeWorldSurface(')+'\n'+cut(game,'function combineWorldPlacementVisuals(','function mountWorldPlacements(')+'\nfunction makeHighlandMaterials(){'+cut(game,'const stonework=(tint,course)','for(const batch of highland)')+'return materials;}':'';
 const api=new Function('T','meta','PAINTERLY_GLSL','PAINTERLY_WATER_GLSL','PAINTERLY_PROFILES','createPainterlyEnvironment',
  aliases+'\n'+cut(region,'function mulberry32(','var N3 = makePerlin(4242);')+'\nvar N3=makePerlin(4242);\n'+
  cut(source,'var shared =','var SPLIT =')+'\n'+cut(source,'var SPLIT =','// The terrain cut needs a vertical boundary')+'\n'+cut(source,'var WATER_COMMON =','var CELL = 32;')+'\n'+
  cut(game,'var LEAF_CELL =','var RANGE2 = 90;')+'\n'+cut(game,'var CLOCK_RATE =','var NavGrid = class')+'\n'+highlandCode+'\nreturn {Forest,Rocks,Grass,makeLeafAtlas,buildGreatTree,shared,makeNoiseTexture,makeNatureNoiseTexture,makeStrokeTexture,makeTerrainMaterial,makeSky,makeOcean,makeRivers,GameClock,buildNodeGeometry,GRAPHICS,graphicsKey,createAdaptiveDpr,setNodeHeights:h=>{World.H=h;}'+(highland?',worldPlacementGeometry,combineWorldPlacementVisuals,makeHighlandMaterials':'')+'};'
 )(T,{...meta,riverPaths:world.riverPaths??[],greatTree:nature?.greatTree},PAINTERLY_GLSL,PAINTERLY_WATER_GLSL,PAINTERLY_PROFILES,createPainterlyEnvironment);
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
 let farRing=null,farTriangles=0,outer=null;
 if(world.version===13||world.version>=14){
  const b=await bytes('far-ring.bin'),v=new DataView(b),count=v.getUint32(8,true),indices=v.getUint32(12,true);
  if(new TextDecoder().decode(b.slice(0,6))!=='SBFAR1'||count!==meta.farRing.vertices||indices!==meta.farRing.triangles*3||b.byteLength!==16+(count*6+indices)*4)throw Error('Invalid source far-ring geometry');
  const pos=new Float32Array(count*3),normal=new Float32Array(count*3),idx=new Uint32Array(indices);let at=16;
  for(const a of [pos,normal])for(let i=0;i<a.length;i++,at+=4){a[i]=v.getFloat32(at,true);if(!Number.isFinite(a[i]))throw Error('Invalid far-ring vertex');}
  for(let i=0;i<idx.length;i++,at+=4){idx[i]=v.getUint32(at,true);if(idx[i]>=count)throw Error('Invalid far-ring index');}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(normal,3));const drawIndices=world.version>=14?clipFar(pos,idx,world.outer.render.extent):idx;
   if(world.version>=14&&drawIndices.length/3!==world.outer.render.farTriangles)throw Error('Outer far cut registration');
   g.setIndex(new T.BufferAttribute(drawIndices,1));g.computeBoundingSphere();
  farRing=new T.Mesh(g,terrainMaterial);farRing.name='original-far-ring';farRing.matrixAutoUpdate=false;scene.add(farRing);farTriangles=drawIndices.length/3;
  ocean.scale.set(40000,1,40000);ocean.position.set(0,meta.config.seaLevel,0);
 }
 if(world.version>=14)outer=await openOuterTerrain(T,scene,terrainMaterial,content,world,checked,camera,splitOuter);
 const rivers=world.riverPaths?.length?api.makeRivers():null;if(rivers)scene.add(rivers);
 let riverMeshCount=0;rivers?.traverse(o=>{if(o.isMesh)riverMeshCount++;});
 // Original instance/LOD classes, textures, grass coverage and materials.
 // The source addCyl hook is intentionally disabled here: collision has
 // already been registered in C++ from the same exported placement data.
 let forest=null,rocks=null,grass=null,landmark=null,leaf=null,natureGroup=null;
 if(nature){
  natureGroup=new T.Group();natureGroup.name='source-region-vegetation';scene.add(natureGroup);
  leaf=api.makeLeafAtlas();forest=new api.Forest(natureGroup,renderer,nature.trees,leaf);
  rocks=new api.Rocks(natureGroup,nature.rocks);grass=new api.Grass(natureGroup,nature.fields);
  if(nature.greatTree){landmark=api.buildGreatTree(nature.greatTree,leaf);natureGroup.add(landmark);}
 }
 // Recreate original source shapes and exact stonework shader; combine by
 // source site/material using the original world-space batching function.
 // Collision is solely the registered C++ scene, never this render adapter.
 let highlandRoot=null,highlandMaterials=null,highlandMeshes=0,highlandDraws=0;
 if(highland){
  highlandRoot=new T.Group();highlandRoot.name='source-highland';highlandMaterials=api.makeHighlandMaterials();
  const groups=new Map(),seen=new Set();let triangles=0;
  for(const spec of highland.parts){
   if(seen.has(spec.source)||!highlandMaterials[spec.material])throw Error('Invalid highland source '+spec.source);seen.add(spec.source);
   let root=groups.get(spec.site);if(!root){root=new T.Group();root.name='highland:'+spec.site;groups.set(spec.site,root);highlandRoot.add(root);}
   const geometry=api.worldPlacementGeometry(spec.shape),n=(geometry.index?.count??geometry.attributes.position.count)/3;
   if(n!==spec.renderTriangles)throw Error('Highland source topology mismatch '+spec.source);
   triangles+=n;const o=new T.Mesh(geometry,highlandMaterials[spec.material]);o.name=spec.name;
   o.position.fromArray(spec.transform.position);o.rotation.set(...spec.transform.rotation);o.scale.fromArray(spec.transform.scale);root.add(o);
  }
  highlandRoot.updateMatrixWorld(true);
  for(const root of groups.values()){
   const objects=root.children.slice(),visuals=[];api.combineWorldPlacementVisuals(root,objects,visuals);
   for(const o of objects)o.geometry.dispose();
   for(const o of visuals)o.onBeforeRender=(_r,_s,c)=>{if(c===camera)highlandDraws++;};
   highlandMeshes+=visuals.length;
  }
  if(groups.size!==highland.sites.length||triangles!==highland.visualTriangles)throw Error('Highland geometry count mismatch');
  scene.add(highlandRoot);
 }
 const mark=o=>o.traverse(n=>{if(n.isMesh&&n!==terrain){
  const mats=Array.isArray(n.material)?n.material:[n.material];
  const transparent=mats.some(m=>m.transparent);
  n.castShadow=!transparent;n.receiveShadow=!transparent;
  // Preserve the canonical GLB PBR, including glass/emission and maps.
  for(const m of mats)if(m.transparent)m.depthWrite=false;
 }});
 mark(model.scene);
 // The actual source V10 punctual lights and source facade window anchors
 // compete for the same four stable slots. No duplicate active GLB lights.
 const candidates=[],detached=[];
 model.scene.updateMatrixWorld(true);
 model.scene.traverse(o=>{if(o.isPointLight){candidates.push({position:o.getWorldPosition(new T.Vector3()),color:o.color.clone(),intensity:o.intensity,range:o.distance||10,nightOnly:false});detached.push(o);}});
 for(const o of detached)o.removeFromParent();
 const slots=Array.from({length:4},()=>{const l=new T.PointLight(0xffb563,0,10,2);scene.add(l);return l;});
 const lightPool=createTownLightPool(4);let lastLightTick=null,nightGain=null;
 let surfaces=null;
 function attachTown(surface){surfaces=surface;for(const l of surface.lights)candidates.push({...l,position:new T.Vector3().fromArray(l.position),color:new T.Color().fromArray(l.color)});}

 renderer.toneMapping=T.NoToneMapping;renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const mobile=matchMedia('(pointer:coarse)').matches||Math.min(innerWidth,innerHeight)<600;
 const E=mobile?74:100,baseShadowSize=mobile?1024:2048;
 sun.castShadow=true;sun.shadow.mapSize.setScalar(baseShadowSize);
 const sc=sun.shadow.camera;Object.assign(sc,{left:-E,right:E,top:E,bottom:-E,near:1,far:1050});sc.updateProjectionMatrix();
 sun.shadow.bias=-22e-5;sun.shadow.normalBias=mobile?.26:.16;scene.add(sun.target);
 hemisphere.color.setHex(0xdceaff);hemisphere.groundColor.setHex(0xc2aa91);
 const dir=shared.uSunDir.value,right=new T.Vector3().crossVectors(new T.Vector3(0,1,0),dir).normalize(),up=new T.Vector3().crossVectors(dir,right).normalize(),center=new T.Vector3();
 const clock=new api.GameClock(1,8);let lastShadow=-Infinity,lastTick=-1,lastChunk=-1,dirty=true;
 // Match the selected source graphics profile, not just its terrain/DPR.
 // No geometry/material/collision replacement. Keep the existing bounded
 // shadow refresh cadence; the original medium map is half-size per axis.
 function applyGraphics(q){
  forest?.setQuality(q);grass?.setQuality(q);rocks?.setQuality(q);
  const size=Math.max(256,Math.round(baseShadowSize*q.shadowScale));
  if(sun.shadow.mapSize.x!==size){sun.shadow.map?.dispose();sun.shadow.map=null;sun.shadow.mapSize.setScalar(size);}
  dirty=true;
 }
 // Time is derived from the C++ schedule clock (60 ticks/minute). Restore
 // and pause therefore cannot make environment and NPC time diverge.
 function update(p,yaw,chunkCount){
  highlandDraws=0;outer?.update(p);
  const tick=p[3];clock.hour=(8+tick/3600)%24;clock.day=1+Math.floor((8+tick/3600)/24);clock.apply();shared.uTime.value=tick/60;
  sky.position.copy(camera.position);
  sun.intensity=.15+.85*shared.uDay.value;hemisphere.intensity=.18+.67*shared.uDay.value;
  const dt=lastLightTick===null||tick<lastLightTick?0:Math.min(.1,(tick-lastLightTick)/60);if(lastLightTick!==null&&tick<lastLightTick){lightPool.reset();nightGain=null;}lastLightTick=tick;
  const night=clock.hour<6||clock.hour>=19,goal=night?1:0;
  nightGain=nightGain===null?goal:nightGain+Math.max(-dt/.8,Math.min(dt/.8,goal-nightGain));
  const selected=lightPool.update(candidates,camera.position,tick/60,dt,nightGain);
  for(let i=0;i<4;i++){
   const {source:p,gain}=selected[i],l=slots[i];
   if(p){const strength=gain*(p.nightOnly?nightGain:1);l.position.copy(p.position);l.color.copy(p.color);l.distance=p.range;l.intensity=p.intensity*strength;shared.uLamp.value[i].set(p.position.x,p.position.y,p.position.z,Math.min(1.2,p.intensity/18)*strength);}
   else{l.intensity=0;shared.uLamp.value[i].set(0,-1e4,0,0);}
  }
  surfaces?.update(nightGain);
  rivers?.userData.update(tick/60);
  forest?.update(camera.position);rocks?.update(camera.position);grass?.update(camera);landmark?.userData.setViewport(renderer.domElement.height,camera.projectionMatrix.elements[5]);
  // Both exact region scene versions use the local authoritative water surface.
  const water=(world.version===13||world.version>=14)?host.water(camera.position.x,camera.position.z):meta.config.seaLevel;
  shared.uUnderwaterSurface.value=water!==null&&camera.position.y<water?water:-1e6;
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
 return {mapMask:shared.uMask.value.image.data,mark,update,attachTown,outer,applyGraphics,get shadowResolution(){return sun.shadow.mapSize.x;},get treeRange(){return forest?.nearRange??0;},get rockRange(){return rocks?.range??0;},graphics(key){return api.GRAPHICS[api.graphicsKey(key)];},createAdaptiveDpr:api.createAdaptiveDpr,createCoarseNode(h){api.setNodeHeights(Float64Array.from(h,v=>v/1000));return (size,x,z)=>{const g=api.buildNodeGeometry(size,x,z);g.setIndex(g.index.clone());return g;};},get underwaterSurface(){return shared.uUnderwaterSurface.value;},get farTriangles(){return farTriangles;},get lights(){return slots.filter(l=>l.intensity>0).length;},get lightSources(){return candidates.length;},get hour(){return clock.hour;},get day(){return shared.uDay.value;},get textures(){return 6;},get riverMeshes(){return riverMeshCount;},get treeCount(){return nature?.trees.length??0;},get nearTrees(){return forest?.nearCount??0;},get rockCount(){return nature?.rocks.length??0;},get highlandParts(){return highland?.parts.length??0;},get highlandMeshes(){return highlandMeshes;},get highlandDraws(){return highlandDraws;},get highlandMaterials(){return highlandMaterials?Object.keys(highlandMaterials).length:0;},get grassBatches(){return grass?.meshes.filter(m=>m.visible).length??0;},dispose(){
  outer?.dispose();terrain.material=oldTerrainMaterial;terrainMaterial.dispose();sky.removeFromParent();sky.geometry.dispose();sky.material.dispose();
  ocean.removeFromParent();ocean.geometry.dispose();ocean.material.dispose();if(farRing){farRing.removeFromParent();farRing.geometry.dispose();}
  if(rivers){const materials=new Set(),textures=new Set();rivers.traverse(o=>{o.geometry?.dispose();if(o.material){materials.add(o.material);if(o.material.map)textures.add(o.material.map);}});for(const m of materials)m.dispose();for(const t of textures)t.dispose();rivers.removeFromParent();}
  if(highlandRoot){highlandRoot.traverse(o=>{o.geometry?.dispose();});for(const m of Object.values(highlandMaterials))m.dispose();highlandRoot.removeFromParent();}
  if(natureGroup){const gs=new Set(),ms=new Set();natureGroup.traverse(o=>{if(o.geometry)gs.add(o.geometry);if(o.material)ms.add(o.material);if(o.customDepthMaterial)ms.add(o.customDepthMaterial);});for(const g of gs)g.dispose();for(const m of ms)m.dispose();leaf?.dispose();forest?.bake.alb.dispose();forest?.bake.nrm.dispose();natureGroup.removeFromParent();}
  for(const k of ['uHeight','uMask','uBake','uNoise','uNatureNoise','uStroke'])shared[k].value.dispose();
  for(const l of slots)l.removeFromParent();lightPool.reset();sun.shadow.map?.dispose();
 }};
}

import {environment} from './render/environment.mjs';
import {applyMeadow,createMotes,createMeadowGrade,createPavingMask} from './render/meadow.mjs';
// Reuse the source environment shaders verbatim on the registered C++ world.
// No new physics, independently advancing clock, or change to the approved lab.
import {createGrass,grassGround,windTexture} from './render/grass.mjs';
import {createShadowCache} from './render/shadow-cache.mjs';
import {openOuterTerrain,clipFar} from './outer-terrain.mjs';
import {createTownLightPool} from './src/world/town-v14.js';
import {PAINTERLY_GLSL,PAINTERLY_WATER_GLSL,PAINTERLY_PROFILES,createPainterlyEnvironment} from './src/render/materials/painterly-standard.js';
// Phones: a soft shadow edge from four looks at the map instead of sixteen, on
// every lit pixel of every material.
export function lightShadowFilter(T){
 const c=T.ShaderChunk,head='#elif defined( SHADOWMAP_TYPE_PCF_SOFT )',a=c.shadowmap_pars_fragment.indexOf(head),b=c.shadowmap_pars_fragment.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )');
 if(a<0||b<a)return;
 c.shadowmap_pars_fragment=c.shadowmap_pars_fragment.slice(0,a)+head+`
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			vec2 uv = shadowCoord.xy * shadowMapSize - 0.5;
			vec2 f = fract( uv );
			uv = ( uv - f + 0.5 ) * texelSize;
			f = f * f * ( 3.0 - 2.0 * f );
			shadow = mix(
				mix( texture2DCompare( shadowMap, uv, shadowCoord.z ), texture2DCompare( shadowMap, uv + vec2( texelSize.x, 0.0 ), shadowCoord.z ), f.x ),
				mix( texture2DCompare( shadowMap, uv + vec2( 0.0, texelSize.y ), shadowCoord.z ), texture2DCompare( shadowMap, uv + texelSize, shadowCoord.z ), f.x ), f.y );
		`+c.shadowmap_pars_fragment.slice(b);
}
export async function openWorldPresentation(T,scene,renderer,camera,model,host,content,checked,sun,hemisphere,splitOuter=true){
 const base=new URL('../world-presentation/',content);
 const [meta,world]=await Promise.all([
  checked(new URL('manifest.json',base)).then(r=>r.json()),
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
 if(matchMedia('(pointer:coarse)').matches)lightShadowFilter(T);
 const [hb,mb,bb]=await Promise.all(['height.u16','mask.rgba','bake.rgba'].map(bytes));
 const {gridN,bakeN}=meta;
 if(hb.byteLength!==gridN*gridN*2||mb.byteLength!==gridN*gridN*4||bb.byteLength!==bakeN*bakeN*4)throw Error('Invalid source texture dimensions');
 const nature=world.nature?await (async()=>{const raw=await checked(new URL('nature.json',content)).then(r=>r.text());const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),v=>v.toString(16).padStart(2,'0')).join('');if(digest!==world.nature.sha256)throw Error('Nature digest mismatch');const v=JSON.parse(raw);if(v.trees.length!==world.nature.trees||v.rocks.length!==(world.nature.rocks??world.nature.decorativeRocks)||v.rocks.filter(r=>r.s>.8).length!==(world.nature.collidableRocks??0)||v.trees.length+Number(!!v.greatTree)!==world.nature.cylinders)throw Error('Nature registration count mismatch');return v;})():null;
 const highland=world.highland?await (async()=>{const raw=await checked(new URL('highland-parts.json',content)).then(r=>r.text());const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),v=>v.toString(16).padStart(2,'0')).join('');if(digest!==world.highland.partsHash)throw Error('Highland placement digest mismatch');const data=JSON.parse(raw);if(data.version!==1||data.parts.length!==world.highland.parts||data.meshCount!==world.highland.meshCount||data.primitiveCount!==world.highland.primitiveCount||data.visualTriangles!==world.highland.visualTriangles)throw Error('Highland placement registration mismatch');return data;})():null;
 const api=environment(T,{...meta,riverPaths:world.riverPaths??[],greatTree:nature?.greatTree},PAINTERLY_GLSL,PAINTERLY_WATER_GLSL,PAINTERLY_PROFILES,createPainterlyEnvironment);
 const {shared}=api;
 const texture=(data,size,format,type)=>{
  const t=new T.DataTexture(data,size,size,format,type);
  t.magFilter=t.minFilter=T.LinearFilter;t.flipY=false;t.needsUpdate=true;return t;
 };
 shared.uHeight.value=texture(new Uint16Array(hb),gridN,T.RedFormat,T.HalfFloatType);shared.uHeight.value.unpackAlignment=2;
 shared.uMask.value=texture(new Uint8Array(mb),gridN,T.RGBAFormat,T.UnsignedByteType);
 shared.uBake.value=texture(new Uint8Array(bb),bakeN,T.RGBAFormat,T.UnsignedByteType);
 shared.uNoise.value=api.makeNoiseTexture();shared.uNatureNoise.value=api.makeNatureNoiseTexture();shared.uWind.value=windTexture(T);shared.uStroke.value=api.makeStrokeTexture();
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
 // The ground is the dearest thing to shade, so it is drawn after whatever stands
 // on it, and the far ground after that. Only near ground has paving to give way to.
 const outerMaterial=api.makeTerrainMaterial({clipStairs:false,paved:false});
 terrain.material=terrainMaterial;terrain.renderOrder=2;terrain.receiveShadow=true;terrain.castShadow=false;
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
  farRing=new T.Mesh(g,outerMaterial);farRing.renderOrder=4;farRing.name='original-far-ring';farRing.matrixAutoUpdate=false;scene.add(farRing);farTriangles=drawIndices.length/3;
  ocean.scale.set(40000,1,40000);ocean.position.set(0,meta.config.seaLevel,0);
 }
 if(world.version>=14)outer=await openOuterTerrain(T,scene,outerMaterial,content,world,checked,camera,splitOuter);
 const rivers=world.riverPaths?.length?api.makeRivers():null;if(rivers)scene.add(rivers);
 let riverMeshCount=0;rivers?.traverse(o=>{if(o.isMesh)riverMeshCount++;});
 // Original instance/LOD classes, textures, grass coverage and materials.
 // The source addCyl hook is intentionally disabled here: collision has
 // already been registered in C++ from the same exported placement data.
 let forest=null,rocks=null,grass=null,landmark=null,leaf=null,natureGroup=null;
 if(nature){
  natureGroup=new T.Group();natureGroup.name='source-region-vegetation';scene.add(natureGroup);
  leaf=api.makeLeafAtlas();forest=new api.Forest(natureGroup,renderer,nature.trees,leaf);
  rocks=new api.Rocks(natureGroup,nature.rocks);grass=createGrass(T,natureGroup,shared,api.glsl,grassGround({height:shared.uHeight.value.image.data,mask:shared.uMask.value.image.data,noise:shared.uNatureNoise.value.image.data,gridN,cell:meta.config.cell,half:meta.config.half,fields:nature.fields}),api.GRAPHICS[api.phone?'medium':'high'],api.phone);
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
 const E=mobile?64:100,RECENTRE=mobile?10:16,baseShadowSize=mobile?1024:2048;
 sun.castShadow=true;sun.shadow.mapSize.setScalar(baseShadowSize);
 const sc=sun.shadow.camera;Object.assign(sc,{left:-E,right:E,top:E,bottom:-E,near:1,far:1050});sc.updateProjectionMatrix();
 sun.shadow.bias=-22e-5;sun.shadow.normalBias=mobile?.26:.16;scene.add(sun.target);const shadows=createShadowCache(renderer,scene,sun);
 const motes=createMotes(T,shared),grade=createMeadowGrade(T,renderer),paving=createPavingMask(T,renderer,scene,shared);scene.add(motes.points);
 // Standard materials (town, props, equipment) fade into the same haze; the
 // colour is mixed after conversion, so it is stored as displayed.
 const fog=new T.Fog(0xffffff,60,1500);scene.fog=fog;
 const linear=(c,rgb,k=1)=>c.setRGB(...rgb.map(v=>Math.pow(v*k,2.2)),T.LinearSRGBColorSpace);
 let palette=null;
 const dir=new T.Vector3(0,1,0),right=new T.Vector3(),up=new T.Vector3(),center=new T.Vector3(),key=new T.Vector3();
 // Shadows follow the light in small steps and never stretch past 3.2 times the height.
 const aimLight=v=>{key.fromArray(v);const flat=Math.hypot(key.x,key.z);key.y=Math.max(key.y,.28,flat/3.2);key.normalize();if(key.dot(dir)>.9992)return false;dir.copy(key);right.crossVectors(camera.up,dir).normalize();up.crossVectors(dir,right).normalize();return true;};
 const clock=new api.GameClock(1,8);let lastShadow=-Infinity,lastTick=-1,lastChunk=-1,dirty=true,lastStep=-Infinity,at=[Infinity,Infinity];
 // Match the selected source graphics profile, not just its terrain/DPR.
 // No geometry/material/collision replacement. Keep the existing bounded
 // shadow refresh cadence; the original medium map is half-size per axis.
 function applyGraphics(q){
  forest?.setQuality(q);grass?.setQuality(q);rocks?.setQuality(q);grade.lean(q.grass<.85);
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
  palette=applyMeadow(shared,clock.hour);grade.set(palette);shared.uFootY.value=p[1];if(aimLight(palette.key))dirty=true;
  linear(sun.color,palette.lit);sun.intensity=2.05;
  // The shade tint is made for grass; plaster and wood take a calmer one.
  const calm=palette.ambient.reduce((n,v,i)=>n+v*[.299,.587,.114][i],0),shade=palette.ambient.map(v=>v*.4+calm*.6);
  linear(hemisphere.color,shade,1.12);linear(hemisphere.groundColor,shade.map((v,i)=>v*[1.08,.98,.84][i]));hemisphere.intensity=2.7;
  fog.color.setRGB(...palette.fog,T.LinearSRGBColorSpace);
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
  forest?.update(camera.position);rocks?.update(camera.position);grass?.update(camera,p);landmark?.userData.setViewport(renderer.domElement.height,camera.projectionMatrix.elements[5]);
  paving.update(p,chunkCount);motes.update(p[1]-.1,renderer.domElement.height);
  // Both exact region scene versions use the local authoritative water surface.
  const water=(world.version===13||world.version>=14)?host.water(camera.position.x,camera.position.z):meta.config.seaLevel;
  shared.uUnderwaterSurface.value=water!==null&&camera.position.y<water?water:-1e6;
  if(tick<lastTick||chunkCount!==lastChunk)dirty=true;
  if(Math.hypot(p[0]-at[0],p[2]-at[1])>RECENTRE)dirty=true;
  // Now and then all of it anyway: trees change shape with distance, doors open.
  if(dirty||tick-lastShadow>=600){
   at=[p[0],p[2]];center.set(p[0],p[1],p[2]);
   const texel=2*E/sun.shadow.mapSize.x;
   const a=Math.round(center.dot(right)/texel)*texel,b=Math.round(center.dot(up)/texel)*texel,c=center.dot(dir);
   sun.target.position.copy(right).multiplyScalar(a).addScaledVector(up,b).addScaledVector(dir,c);
   sun.position.copy(sun.target.position).addScaledVector(dir,700);sun.target.updateMatrixWorld();
   shadows.refresh();lastShadow=lastStep=tick;dirty=false;
  }else if(tick-lastStep>=4){shadows.move();lastStep=tick;}
  lastChunk=chunkCount;lastTick=tick;
 }
 return {finish(){if(palette)grade.render(shared.uTime.value);},mapMask:shared.uMask.value.image.data,mark,update,attachTown,outer,applyGraphics,get shadowResolution(){return sun.shadow.mapSize.x;},get treeRange(){return forest?.nearRange??0;},get rockRange(){return rocks?.range??0;},graphics(key){return api.GRAPHICS[api.graphicsKey(key)];},phone:api.phone,createCoarseNode(h){api.setNodeHeights(Float64Array.from(h,v=>v/1000));return (size,x,z)=>{const g=api.buildNodeGeometry(size,x,z);g.setIndex(g.index.clone());return g;};},get underwaterSurface(){return shared.uUnderwaterSurface.value;},get farTriangles(){return farTriangles;},get lights(){return slots.filter(l=>l.intensity>0).length;},get lightSources(){return candidates.length;},get hour(){return clock.hour;},get day(){return shared.uDay.value;},get textures(){return 6;},get riverMeshes(){return riverMeshCount;},get treeCount(){return nature?.trees.length??0;},get nearTrees(){return forest?.nearCount??0;},get rockCount(){return nature?.rocks.length??0;},get highlandParts(){return highland?.parts.length??0;},get highlandMeshes(){return highlandMeshes;},get highlandDraws(){return highlandDraws;},get highlandMaterials(){return highlandMaterials?Object.keys(highlandMaterials).length:0;},get grassBatches(){return grass?.batches??0;},dispose(){
  motes.dispose();shadows.dispose();grade.dispose();paving.dispose();scene.fog=null;
  outer?.dispose();terrain.material=oldTerrainMaterial;terrainMaterial.dispose();outerMaterial.dispose();sky.removeFromParent();sky.geometry.dispose();sky.material.dispose();
  ocean.removeFromParent();ocean.geometry.dispose();ocean.material.dispose();if(farRing){farRing.removeFromParent();farRing.geometry.dispose();}
  if(rivers){const materials=new Set(),textures=new Set();rivers.traverse(o=>{o.geometry?.dispose();if(o.material){materials.add(o.material);if(o.material.map)textures.add(o.material.map);}});for(const m of materials)m.dispose();for(const t of textures)t.dispose();rivers.removeFromParent();}
  if(highlandRoot){highlandRoot.traverse(o=>{o.geometry?.dispose();});for(const m of Object.values(highlandMaterials))m.dispose();highlandRoot.removeFromParent();}
  if(natureGroup){const gs=new Set(),ms=new Set();natureGroup.traverse(o=>{if(o.geometry)gs.add(o.geometry);if(o.material)ms.add(o.material);if(o.customDepthMaterial)ms.add(o.customDepthMaterial);});for(const g of gs)g.dispose();for(const m of ms)m.dispose();leaf?.dispose();forest?.bake.alb.dispose();forest?.bake.nrm.dispose();natureGroup.removeFromParent();}
  for(const k of ['uHeight','uMask','uBake','uNoise','uNatureNoise','uWind','uStroke'])shared[k].value.dispose();
  for(const l of slots)l.removeFromParent();lightPool.reset();sun.shadow.map?.dispose();
 }};
}

import assert from 'node:assert/strict';
import {attentionRotations} from '../src/entities/character/attention-pose.js';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createStudioGeometry,assembleStudioAsset,controls,applyFeatureAdjustments} from '../src/entities/character/studio-geometry.js';
import {createStudioModel} from '../src/entities/character/studio-model.js';
import {studioHead} from '../src/entities/character/hair/geometry.js';
import {normalizeStudioCharacter,resolveNpcAppearance,facePresetValues,FACE_KEYS,normalizeFeatureAdjustments,resolveFeatureAdjustments,DEFAULT_FEATURE_ADJUSTMENTS} from '../src/entities/character/appearance.js';
import {calculateFemalePose} from '../src/entities/character/female-base.js';
import {animatePlayer,armTargets,solveArm,gripFrame,fitSurfaceReachOffset} from '../src/entities/character/avatar-motion.js';
import {createCharacterRuntime} from '../src/entities/character/studio-integration.js';
import {createItemRuntime,extendItemDefinitions} from '../src/core/shared-items.js';
import {createSchoolyardMotion} from '../src/entities/character/schoolyard-motion.js';

const uploadedDefault={"glasses":"none","moustache":"none","blush":"rose","body":"female","eye":"reference-basic","brow":"thin","mouth":"cat","skin":"porcelain","iris":"#775e64","values":[-0.153,0,0,-0.248,-0.575,0.012,-0.437,0.355,-0.456,-0.43,-0.411,0.164,-0.73,0,-0.184,0.418,-0.141,-0.334,-0.396,0.356,-0.987,-0.227,-0.554,-0.592,-0.698,-0.16,0.001,-0.116,-0.3,-0.511],"pose":{}};
assert.deepEqual(normalizeStudioCharacter(),uploadedDefault,'Default must match the exported artist profile');
assert.deepEqual(normalizeStudioCharacter({format:'SERNBELD-Character/1',character:uploadedDefault}),uploadedDefault);
assert.deepEqual(normalizeStudioCharacter({body:'male'}),{...uploadedDefault,body:'male',values:facePresetValues('slim','male')});
const originalSaved={...uploadedDefault,body:'male',brow:'soft',mouth:'smile',blush:'natural',iris:'#9e71a4',values:FACE_KEYS.map((_,i)=>i===0?-.16:0)};
assert.deepEqual(normalizeStudioCharacter(originalSaved),originalSaved,'Existing explicit profiles must not be rebased');
assert.deepEqual(facePresetValues('slim'),uploadedDefault.values);
const expectedOffsets={
 base:{headWidth:.16,eyeHeight:-.18,jawWidth:.28,chinWidth:.24,chinY:-.16},
 round:{headWidth:.34,eyeHeight:-.18,jawWidth:.46,chinWidth:.24,chinY:-.38,cheek:.24},
 angular:{headWidth:.16,eyeHeight:-.18,jawWidth:.60,chinWidth:.51,chinY:-.11,cheek:-.12}
};
for(const [id,offsets] of Object.entries(expectedOffsets)){
 const expected=FACE_KEYS.map((key,i)=>Math.round((uploadedDefault.values[i]+(offsets[key]??0))*1000)/1000);
 assert.deepEqual(facePresetValues(id),expected);
 assert.notDeepEqual(expected,uploadedDefault.values);
 assert(expected.every(v=>Math.abs(v)<=1));
}
const editable=facePresetValues();editable[0]=1;assert.deepEqual(facePresetValues(),uploadedDefault.values);
console.log('PASS uploaded canonical profile, relative presets and saved profile preservation');

const T=new Function(readFileSync('src/vendor/three-gltf.part.js','utf8')+';return three_module_exports;')();
const source=JSON.parse(gunzipSync(readFileSync('assets/models/characters/studio-v1.json.gz')));
const factory=createStudioGeometry(source);
assert.deepEqual(normalizeFeatureAdjustments({'brow:thin':{scaleX:.73,scaleY:1},'eye:fake':{scaleX:.8},nose:{offsetY:99}}),{'brow:thin':{scaleX:.73},nose:{offsetY:.07}});
const registeredCorrections={"eye:reference-closed":{"scaleX":0.884,"offsetX":-0.018,"offsetY":-0.014},"eye:reference-round":{"scaleY":0.827,"offsetY":-0.025},"eye:reference-slit":{"scaleX":0.999},"eye:reference-squint":{"scaleX":0.923,"offsetX":-0.012,"offsetY":-0.02},"mouth:cat":{"offsetY":-0.008},"mouth:frown":{"scaleY":0.968,"offsetY":-0.012},"mouth:grin":{"scaleX":1.12,"scaleY":0.781,"offsetY":-0.014},"mouth:parted":{"offsetY":-0.027},"mouth:small":{"offsetY":-0.018},"mouth:smirk":{"scaleX":0.97,"offsetY":-0.012},"mouth:surprised":{"scaleY":0.72,"offsetY":-0.018}};
assert.deepEqual(DEFAULT_FEATURE_ADJUSTMENTS,registeredCorrections);
assert.deepEqual(resolveFeatureAdjustments(),registeredCorrections);
assert.deepEqual(normalizeFeatureAdjustments(registeredCorrections),{});
assert.deepEqual(resolveFeatureAdjustments(registeredCorrections),registeredCorrections);
assert.deepEqual(normalizeFeatureAdjustments({'mouth:cat':{offsetY:0}}),{'mouth:cat':{offsetY:0}});
assert.deepEqual(resolveFeatureAdjustments({'mouth:cat':{offsetY:0}})['mouth:cat'],{offsetY:0});
assert.deepEqual(resolveFeatureAdjustments({'eye:reference-round':{offsetY:.02}})['eye:reference-round'],{scaleY:.827,offsetY:.02});
assert.deepEqual(normalizeStudioCharacter({...uploadedDefault,featureAdjustments:registeredCorrections}),uploadedDefault);
const adjustedProfile=normalizeStudioCharacter({...uploadedDefault,featureAdjustments:{'brow:thin':{scaleX:.75},'eye:reference-round':{offsetY:.02},nose:{offsetY:.005},'mouth:cat':{scaleX:.9}}});
assert.deepEqual(normalizeStudioCharacter(adjustedProfile),adjustedProfile);
for(const body of ['male','female']){
 const baseline={...uploadedDefault,body};
 const before=factory.build(baseline);
 const bodyBefore=before.body.worldPositions.slice();
 const parts=new Map(before.features.map(f=>[f.key,f.positions.slice()]));
 const result=factory.build({...adjustedProfile,body});
 assert.deepEqual(result.body.worldPositions,bodyBefore,'Part corrections must not alter facial mesh');
 for(const f of result.features){
  const old=parts.get(f.key),changed=['brow','mouth','nose'].includes(f.extra.feature);
  if(changed)assert(f.positions.some((v,i)=>Math.abs(v-old[i])>1e-7),'Correction did not affect '+f.key);
  else assert.deepEqual(f.positions,old,'Unexpected change to '+f.key);
  assert(f.positions.every(Number.isFinite)&&f.normals.every(Number.isFinite));
 }
 const reverted=factory.build(baseline);
 for(const f of reverted.features)assert.deepEqual(f.positions,parts.get(f.key),'Correction leaked to an unadjusted profile');
}
console.log('PASS per-variant feature correction isolation and legacy geometry restoration');

// Resolved assets are independent of the factory's mutable working buffers.
// Game actors must consume the exact same compiled positions/normals/weights.
for(const body of ['male','female']){
 const profile=normalizeStudioCharacter({...uploadedDefault,body,eye:'reference-round',glasses:'round'});
 const asset=assembleStudioAsset(factory.build(profile),factory.source.lod,profile);
 const original=asset.attributes.position.slice(),normal=asset.attributes.normal.slice();
 factory.build(normalizeStudioCharacter({...profile,values:profile.values.map((v,i)=>i===0?.7:v),eye:'reference-sharp'}));
 assert.deepEqual(asset.attributes.position,original);
 assert.deepEqual(asset.attributes.normal,normal);
 assert.equal(asset.rig.bones.length,47);
 assert.deepEqual(asset.morph.values,profile.values);
 const actor=createStudioModel(T,factory,profile,{clothing:false});
 for(const [key,values] of Object.entries(asset.attributes))assert.deepEqual(actor.mesh.geometry.attributes[key].array,values,'Compiled attribute mismatch: '+key);
 for(let i=0;i<3;i++){actor.setLOD(i);assert.deepEqual(actor.mesh.geometry.index.array,asset.indices[i]);}
 actor.setFirst(true);assert.deepEqual(actor.mesh.geometry.index.array,asset.firstIndex);
 actor.dispose();
}
console.log('PASS resolved body/face asset ownership and actual runtime buffers');
// The head/hat fit is lazy, but its input must be frozen when the actor is
// created. Interleave actual seeded residents before the first fit lookup.
for(const body of ['male','female']){
 const profile=normalizeStudioCharacter({...uploadedDefault,body});
 const expected=studioHead(factory.build(profile).body);
 const actor=createStudioModel(T,factory,profile,{clothing:false});
 const residents=['resident-head-a','resident-head-b'].map(id=>createStudioModel(T,factory,resolveNpcAppearance({id,gender:body}).character,{clothing:false}));
 const modified=createStudioModel(T,factory,normalizeStudioCharacter({...profile,values:profile.values.map((v,i)=>i===0?1:v)}),{clothing:false});
 assert.notDeepEqual(modified.asset.head.positions,actor.asset.head.positions,'Head profile fixture must differ');
 const fit=actor.getHeadFit();
 assert.deepEqual(fit.positions,expected.positions,'Late head fit must not use another actor’s morph');
 assert.deepEqual(fit.normals,expected.normals);
 assert.deepEqual(fit.indices,expected.indices);
 assert.deepEqual(fit.center,expected.center);
 const previousBuild=factory.build;let calls=0;
 factory.build=(...args)=>{calls++;return previousBuild(...args);};
 let twin;
 try{
  twin=createStudioModel(T,factory,profile,{clothing:false});
  assert.equal(calls,0,'A live cached profile must not invoke procedural generation');
  assert.equal(twin.asset,actor.asset);
  assert.equal(twin.getHeadFit(),fit);
 }finally{factory.build=previousBuild;twin?.dispose();}
 modified.dispose();residents.forEach(a=>a.dispose());actor.dispose();
}
console.log('PASS stable delayed head fit and generation-free live cache hits across residents');



// Check the actual male and female arm rigs against the fixed editor stance.
for(const body of ['male','female']){
 const bones=source.bodies[body].bones,rotations=attentionRotations(bones);
 const rotate=(m,[x,y,z])=>[m[0]*x+m[3]*y+m[6]*z,m[1]*x+m[4]*y+m[7]*z,m[2]*x+m[5]*y+m[8]*z];
 const delta=(a,b)=>a.map((v,i)=>v-b[i]);
 const unit=v=>v.map(x=>x/Math.hypot(...v));
 for(const side of ['left','right']){
  const upper=bones.find(b=>b.id==='upper_arm_'+side),fore=bones.find(b=>b.id==='forearm_'+side),hand=bones.find(b=>b.id==='hand_'+side);
  const elbow=unit(rotate(rotations[upper.id],delta(fore.pivot,upper.pivot)));
  const wrist=unit(rotate(rotations[upper.id],rotate(rotations[fore.id],delta(hand.pivot,fore.pivot))));
  assert(elbow[1]<-.99&&Math.abs(elbow[2])<1e-7,body+' '+side+' upper arm is not lowered');
  assert(wrist[1]<-.99999&&Math.abs(wrist[0])<1e-7&&Math.abs(wrist[2])<1e-7,body+' '+side+' forearm is not vertical');
 }
}
console.log('PASS fixed editor attention stance on both rigs');

for(const body of ['male','female'])for(const side of [1,-1]){
 const actor=createStudioModel(T,factory,normalizeStudioCharacter({body}));
 const motion=createSchoolyardMotion(actor),player={vel:new T.Vector3(),onGround:true,yaw:0,pitch:0};
 for(let i=0;i<40;i++)motion.update(1/60,i/60,player,null);
 const support=side===1?'left':'right',rear=side===1?'right':'left';
 const initialRear=actor.B['foot_'+rear].getWorldPosition(new T.Vector3());
 let anchor;
 for(let i=0;i<60;i++){
  const travel=i/59;
  actor.group.rotation.y=travel*.15;
  motion.update(1/60,i/60,player,{side,weight:1,pull:1-travel,extension:Math.sin(travel*Math.PI),arc:side*(2-3*travel),travel});
  const actual=actor.B['foot_'+support].getWorldPosition(new T.Vector3());
  anchor??=actual.clone();
  assert(actual.distanceTo(anchor)<.004,'Support foot drifted during torso rotation: '+actual.distanceTo(anchor));
 }
 const back=actor.B['foot_'+rear].getWorldPosition(new T.Vector3());
 assert(back.distanceTo(initialRear)>.005,'Rear foot did not adjust to transfer weight');
 actor.dispose();
}
for(const [eye,legacy] of [['reference-squint','smiling'],['reference-closed','closed']]){
 const profile=normalizeStudioCharacter({eye});
 assert.equal(profile.eye,eye);
 const features=factory.build(profile).features.filter(f=>f.extra.eyeStyle===eye);
 assert.equal(features.length,1,'Closed eye must use the new stroke mesh');
 const mesh=features[0];
 assert(!mesh.extra.iris,'Closed eyes must not respond to iris tint');
 const row=7,centre=48*row*3;
 const thickness=Math.abs(mesh.base[centre+1]-mesh.base[centre+6*3+1]);
 assert(thickness>.018&&thickness<.022,'The closed-eye stroke should match the weight of the other lids');
 assert.equal(normalizeStudioCharacter({eye:legacy}).eye,eye,'Legacy closed-eye ID must migrate');
 // Bypass normalization only for the original mesh comparison.
 const old=factory.build({...profile,eye:legacy}).features.find(f=>f.extra.eyeStyle===legacy);
 assert.notEqual(mesh.base.length,old.base.length,'New eyes must not reuse the old mesh');
}
for(const body of ['male','female']){
 const baseProfile=normalizeStudioCharacter({body,iris:'#9e71a4'});
 const originalFace=Buffer.from(factory.build(baseProfile).body.worldPositions.buffer).slice();
 const heights={};
 const layouts={};
 const originalBrows=factory.build(baseProfile).features.filter(f=>f.extra.feature==='brow').map(f=>f.positions.slice());
 for(const name of ['basic','slit','half','round','droop','sharp','flat','smile']){
  const eye='reference-'+name,profile=normalizeStudioCharacter({...baseProfile,eye});
  assert.equal(profile.eye,eye,'Reference eye ID must survive profile normalization');
  const {body:mesh,features}=factory.build(profile);
  assert.deepEqual(Buffer.from(mesh.worldPositions.buffer),originalFace,'An eye preset changed the base face');
  const eyes=features.filter(f=>f.extra.eyeStyle===eye);
  const lid=eyes.find(f=>f.extra.eyeLayer==='lid');
  const lidX=lid.base.filter((x,i)=>i%3===0&&x>0),lidY=lid.base.filter((_,i)=>i%3===1);
  layouts[name]={width:Math.max(...lidX)-Math.min(...lidX),gap:2*Math.min(...lidX),top:Math.max(...lidY)};
  const brows=features.filter(f=>f.extra.feature==='brow').map(f=>f.positions);
  assert.deepEqual(brows,originalBrows,'Changing an eye preset moved the selected eyebrows');
  const {start,columns,rows}=lid.previewStrips[1];
  const lidThickness=i=>lid.base[(start+i*rows+rows-1)*3+1]-lid.base[(start+i*rows)*3+1];
  const inkWidth=Math.max(...Array.from({length:columns},(_,i)=>lidThickness(i)));
  assert(inkWidth<layouts[name].width*.16,'The lid stroke is too heavy for the eye width');
  for(const end of [0,columns-1]){
   assert(Math.abs(lidThickness(end))<1e-6,'The lash should taper to a point at the corner');
  }
  const iris=eyes.find(f=>f.extra.iris);
  const crease=eyes.find(f=>f.extra.eyeLayer==='crease');
  if(name==='smile'){
   assert(!iris,'Smiling closed eyes have no iris');
   assert(crease?.extra.softInk,'Smiling eyes retain the faint fold above the closed stroke');
   assert(!eyes.some(f=>['sclera','highlight'].includes(f.extra.eyeLayer)),'Closed eyes exposed the aperture');
  }
  else {
   assert(iris?.indices.length>0,'Open eyes must have an iris');
   const highlight=eyes.find(f=>f.extra.eyeLayer==='highlight');
   assert(highlight?.indices.length>0&&!highlight.extra.iris,'Open eyes need an independent catchlight');
   const centreX=(mesh,sign)=>{
    const xs=mesh.base.filter((x,i)=>i%3===0&&Math.sign(x)===sign);
    return (Math.min(...xs)+Math.max(...xs))/2;
   };
   for(const sign of [-1,1])assert(centreX(highlight,sign)>centreX(iris,sign),'Both catchlights must face the same light');
   const highlightColor=highlight.colors.slice();
   assert(crease?.indices.length>0&&crease.extra.softInk&&!crease.extra.iris,'Open eyes need a separate skin-toned eyelid fold');
   const foldX=crease.base.filter((_,i)=>i%3===0);
   assert(foldX.some(x=>x<0)&&foldX.some(x=>x>0),'Eyelid folds must be bilateral');
   const positive=foldX.filter(x=>x>0);
   assert(Math.max(...positive)-Math.min(...positive)<layouts[name].width*.8,'Eyelid fold extends beyond its lid');
   const creaseColor=crease.colors.slice();
   factory.build({...profile,iris:'#f04040'});
   assert.deepEqual(highlight.colors,highlightColor,'Iris selection recoloured catchlight');
   assert.deepEqual(crease.colors,creaseColor,'Iris selection recoloured eyelid fold');
   factory.build(profile);
   const sclera=eyes.find(f=>f.extra.eyeLayer==='sclera');
   const ys=sclera.base.filter((_,i)=>i%3===1);
   heights[name]=Math.max(...ys)-Math.min(...ys);
   const eyeXs=sclera.base.filter((x,i)=>i%3===0&&x>0);
   const eyeSpan=Math.max(...eyeXs)-Math.min(...eyeXs);
   const irisXs=iris.base.filter((x,i)=>i%3===0&&x>0);
   assert(Math.min(...irisXs)-Math.min(...eyeXs)>eyeSpan*.04,'The iris reaches the inner corner');
   const {start:scleraStart,columns:scleraColumns,rows:scleraRows}=sclera.previewStrips[1];
   for(const end of [0,scleraColumns-1]){
    const k=(scleraStart+end*scleraRows)*3+1;
    assert(Math.abs(sclera.base[k]-sclera.base[k+(scleraRows-1)*3])<1e-6,'Exposed sclera at the corner');
   }
   const irisRight=iris.previewStrips[1],irisLeft=iris.previewStrips[0];
   for(let column=0;column<irisRight.columns;column++)for(let row=0;row<irisRight.rows;row++){
    const right=(irisRight.start+column*irisRight.rows+row)*3;
    const left=(irisLeft.start+column*irisLeft.rows+row)*3;
    assert(Math.abs(iris.base[right]+iris.base[left])<1e-6);
    assert(Math.abs(iris.base[right+1]-iris.base[left+1])<1e-6,'Iris occlusion differs across eyes');
   }
   if(name!=='slit')for(let i=Math.ceil(columns*.25);i<columns*.75;i++){
    assert(Math.abs(lidThickness(i)-lidThickness(i-1))<.0022,'The iris boundary broke the lash contour');
   }
  }
  assert(eyes.some(f=>f.extra.eyeLayer==='lid'),'Every reference eye needs an upper lid');
  assert(eyes.every(f=>f.positions.every(Number.isFinite)),'Eye surface projection must be finite');
  for(const f of eyes)for(let i=0;i<f.indices.length;i+=3){
   const [a,b,c]=Array.from(f.indices.subarray(i,i+3),v=>v*3),v=f.base;
   const winding=(v[b]-v[a])*(v[c+1]-v[a+1])-(v[b+1]-v[a+1])*(v[c]-v[a]);
   assert(winding>=-1e-9,'Eye triangle faces into the head');
  }
  if(iris){
   const mask=iris.irisTint,baseline=iris.colors.slice();
   assert(mask.some(v=>v===1),'Iris colour selection needs an active region');
   factory.build({...profile,iris:'#f04040'});
   for(let i=0;i<mask.length;i++){
    if(mask[i]===0)assert.deepEqual(iris.colors.subarray(i*3,i*3+3),baseline.subarray(i*3,i*3+3),'Iris selection recoloured lid or highlight');
   }
   const i=mask.findIndex(v=>v===1)*3;
   assert(iris.colors[i]>iris.colors[i+2],'Selected red iris did not become red');
  }
 }
 assert(heights.slit<heights.half&&heights.half<heights.basic&&heights.basic<heights.round);
 assert(layouts.round.width<layouts.basic.width&&layouts.basic.width<layouts.sharp.width,'Eye widths drifted from the sheet');
 assert(layouts.round.gap>layouts.basic.gap&&layouts.basic.gap>layouts.slit.gap,'Eye spacing drifted from the sheet');
 assert(layouts.round.top>layouts.basic.top&&layouts.basic.top>layouts.slit.top,'Eye heights drifted from the sheet');
 const custom=factory.build({...baseProfile,eye:'reference-smile',brow:'straight'}).features.filter(f=>f.extra.feature==='brow');
 assert.equal(custom.length,2);
 assert(custom.every(f=>f.extra.variant==='straight'),'A custom eyebrow selection was overridden');
}
{
 const player={mode:'walk',pos:new T.Vector3(),vel:new T.Vector3(),yaw:0,pitch:0,onGround:true,teleportId:1};
 globalThis.document={createElement:()=>({style:{},addEventListener(){},querySelector:()=>({})}),body:{append(){}}};
 globalThis.addEventListener=()=>{};
 const save={data:{settings:{view:'third'}},write(){return true;}};
 const definitions=extendItemDefinitions({sword:{kind:'weapon',name:'fixture',value:2,dmg:14,rate:1.6,reach:2.1}}),items=createItemRuntime(save,()=>definitions);
 items.initialize();
 const material=new T.MeshBasicMaterial();
 const runtime=createCharacterRuntime({
  T,scene:new T.Scene(),camera:new T.PerspectiveCamera(),player,
  Save:save,getEquipped:side=>items.equipped(side),makeWeapon:()=>new T.Mesh(new T.BoxGeometry(.04,.6,.04),material),
  makeCharacter:profile=>createStudioModel(T,factory,profile),attackPose:()=>null
 });
 const forward=()=>new T.Vector3(0,0,1).applyQuaternion(runtime.bodyRoot.quaternion);
 runtime.update(1/60,0,{});
 player.vel.set(2.6,0,0);
 runtime.update(1/60,1/60,{});
 assert(forward().x<.65,'Entering a side step must not snap the body');
 for(let i=2;i<=45;i++)runtime.update(1/60,i/60,{});
 assert(forward().x>.97,'Third-person body must turn to face lateral travel');
 player.vel.set(0,0,0);
 for(let i=46;i<=90;i++)runtime.update(1/60,i/60,{});
 assert(forward().x>.97,'Stopping must preserve facing');
 items.add('sword',1);assert(items.equipDefinition('sword','right').ok);
 runtime.update(0,2,{});const mounted=runtime.handWeapons.right;
 assert(mounted?.parent===runtime.actor.B.hand_right,'Canonical equipment must mount to the actual hand');
 assert(items.unequipDefinition('sword').ok);runtime.update(0,2,{});
 assert(!runtime.handWeapons.right&&!mounted.parent,'Unequip must remove the actual mesh');
 assert(items.equipDefinition('sword','left').ok);runtime.update(0,2,{});
 assert(runtime.handWeapons.left?.parent===runtime.actor.B.hand_left,'Re-equip must use the other hand');
 items.unequipDefinition('sword');runtime.update(0,2,{});material.dispose();
 runtime.actor.dispose();
 delete globalThis.document;
 delete globalThis.addEventListener;
}
{
 const pose={side:1,weight:1,pull:1,extension:0,recoil:0};
 const windup=armTargets(T,'right',{...pose,arc:2.16},{armed:true,first:false});
 const prepared=armTargets(T,'right',{...pose,arc:1.3},{armed:true,first:false});
 assert(windup.blade.angleTo(prepared.blade)>.25,'The outer part of the swing must not flatten at a fixed blade heading');
}
// Mantle grip regression: both real rigs, low/medium/high lips, rotated wall.
{
 const phase=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);};
 const offset=fitSurfaceReachOffset([{x:-.26,y:-.58,lateral:.03,min:.23,max:.53,weight:1},
  {x:-.26,y:-.58,lateral:.03,min:.23,max:.53,weight:1}]);
 assert(Math.hypot(-.26-offset.outward,-.58-offset.vertical,.03)<=.53001,'Reach correction failed for planted hands');
 globalThis.document={createElement:()=>({style:{},addEventListener(){},querySelector:()=>({})}),body:{append(){}}};
 globalThis.addEventListener=()=>{};
 try{
  for(const body of ['male','female']){
   const player={mode:'walk',pos:new T.Vector3(),renderPos:new T.Vector3(),vel:new T.Vector3(),yaw:0,pitch:0,onGround:false,teleportId:1};
   const runtime=createCharacterRuntime({T,scene:new T.Scene(),camera:new T.PerspectiveCamera(),player,
    Save:{data:{character:{body},settings:{view:'third'}},write(){}},getEquipped:()=>null,
    makeCharacter:profile=>createStudioModel(T,factory,profile,{clothing:false}),attackPose:()=>null,height:1.76});
   let maxError=0;
   for(const yaw of [0,.61])for(const height of [.50,1.08,1.70]){
    const outward=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw)),across=new T.Vector3(outward.z,0,-outward.x);
    const from=outward.clone().multiplyScalar(.41),approach=outward.clone().multiplyScalar(.34);
    const to=outward.clone().multiplyScalar(-.36);to.y=height;
    const hands=[-1,1].map(sign=>({point:across.clone().multiplyScalar(sign*.195).add(new T.Vector3(0,height,0)),normal:new T.Vector3(0,1,0),lip:true}));
    const action={kind:'mantle',surface:{nx:outward.x,nz:outward.z},from,approach,to,hands,tilt:0};
    // Each lip is a fresh action. Run the reach-in before measuring planted palms.
    player.teleportId++;
    for(let frame=0;frame<=59;frame++){
     const t=frame/100;
     player.renderPos.copy(approach).lerp(to,phase(.63,.92,t));
     player.renderPos.y=(height+.045)*phase(.25,.63,t);
     player.renderTraversal={action,t};
     runtime.update(1/60,t,{});
     if(frame<26)continue;
     for(const [i,side] of ['left','right'].entries()){
      const target=hands[i].point.clone().add(new T.Vector3(0,.029,0)).addScaledVector(outward,-.014);
      const actual=runtime.actor.B['hand_'+side].localToWorld(gripFrame(T,runtime.actor,side).grip.clone());
      const error=actual.distanceTo(target);
      maxError=Math.max(maxError,error);
      assert(error<.04,body+' '+side+' mantle lip '+height+' t='+t+' error='+error);
     }
    }
   }
   console.log('PASS mantle planted hand reach',body,maxError);
   runtime.actor.dispose();
  }
 }finally{delete globalThis.document;delete globalThis.addEventListener;}
}
// Steep-face slide and overhang pull-over on both real rigs.
{
 const phase=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);};
 globalThis.document={createElement:()=>({style:{},addEventListener(){},querySelector:()=>({})}),body:{append(){}}};
 globalThis.addEventListener=()=>{};
 try{
  for(const body of ['male','female']){
   const k=1.6,ground=(x,z)=>x*k;
   const player={mode:'walk',pos:new T.Vector3(1,k,0),renderPos:new T.Vector3(1,k,0),vel:new T.Vector3(-3,-3*k,0),yaw:0,pitch:0,onGround:false,teleportId:1,
    slide:{ux:1,uz:0,k},moveHeading:Math.atan2(-3,0)};
   const runtime=createCharacterRuntime({T,scene:new T.Scene(),camera:new T.PerspectiveCamera(),player,
    Save:{data:{character:{body},settings:{view:'third'}},write(){}},getEquipped:()=>null,
    makeCharacter:profile=>createStudioModel(T,factory,profile,{clothing:false}),attackPose:()=>null,height:1.76,
    groundSurface:(x,z)=>ground(x,z)});
   for(let i=0;i<60;i++)runtime.update(1/60,i/60,{});
   const actor=runtime.actor;
   const pivot=id=>new T.Vector3(...actor.data.bones.find(b=>b.id===id).pivot).multiplyScalar(actor.units/1428).add(actor.model.position);
   const ankleRest=Math.min(pivot('foot_left').y,pivot('foot_right').y)*actor.group.scale.y;
   let worst=0;
   for(const side of ['left','right']){
    const foot=actor.B['foot_'+side].getWorldPosition(new T.Vector3());
    worst=Math.max(worst,Math.abs(foot.y-ankleRest-ground(foot.x,foot.z)));
   }
   assert(worst<.05,body+' sliding sole off the slope by '+worst);
   const forward=new T.Vector3(0,0,1).applyQuaternion(actor.group.quaternion);
   assert(forward.x<-.9,body+' slide must face downhill');
   assert(actor.B.pelvis.position.y<actor.rest.pelvis.y,body+' slide is not crouched');
   console.log('PASS slide pose',body,worst.toFixed(4));
   // Pull-over: hang under a 0.7 m eave, palms on its edge, body swung out.
   player.slide=null;player.vel.set(0,0,0);
   const edgeY=2.05,outward=new T.Vector3(0,0,1),across=new T.Vector3(1,0,0);
   const wallHands=[-1,1].map(sign=>({point:new T.Vector3(sign*.195,1.45,0),normal:outward.clone()}));
   const previous={kind:'climb',hands:wallHands,feet:[-1,1].map(sign=>({point:new T.Vector3(sign*.155,.36,0),normal:outward.clone()})),tilt:0};
   const hands=[-1,1].map(sign=>({point:new T.Vector3(sign*.195,edgeY,.68),normal:new T.Vector3(0,1,0),lip:true}));
   const from=new T.Vector3(0,0,.368),approach=new T.Vector3(0,0,.7+.38),to=new T.Vector3(0,edgeY+.35,.315);
   const action={kind:'mantle',pull:true,surface:{nx:0,nz:1},from,approach,to,over:to.y+.05,hands,previous,tilt:0};
   let maxError=0;
   player.teleportId++;
   for(let frame=0;frame<=55;frame++){
    const t=frame/100;
    player.renderPos.copy(from).lerp(approach,phase(.06,.25,t));
    if(t>=.25){player.renderPos.copy(approach);player.renderPos.y=(action.over)*phase(.25,.63,t);}
    player.renderTraversal={action,t};
    runtime.update(1/60,t,{});
    if(t<.25)continue;
    for(const [i,side] of ['left','right'].entries()){
     const target=hands[i].point.clone().add(new T.Vector3(0,.029,0)).addScaledVector(outward,-.014);
     const actual=actor.B['hand_'+side].localToWorld(gripFrame(T,actor,side).grip.clone());
     maxError=Math.max(maxError,actual.distanceTo(target));
    }
   }
   assert(maxError<.05,body+' eave pull palms off the edge by '+maxError);
   console.log('PASS eave pull-over hand reach',body,maxError.toFixed(4));
   actor.dispose();
  }
 }finally{delete globalThis.document;delete globalThis.addEventListener;}
}
// LOD sidecar: progressive levels must shrink and stay a vertex subset of level 0.
{
 const lodSource={...source,lod:JSON.parse(gunzipSync(readFileSync('assets/models/characters/studio-v1.lod.json.gz')))};
 const lodFactory=createStudioGeometry(lodSource);
 for(const body of ['male','female']){
  for(const [i,part] of source.bodies[body].parts.entries()){
   if(!part.skin.some(id=>id.startsWith('thumb_')))continue;
   const near=Buffer.from(lodSource.lod.bodies[body].levels[0][i],'base64');
   assert(near.length/4>=part.count*.55,'Near-view finger geometry is oversimplified');
  }
  const actor=createStudioModel(T,lodFactory,normalizeStudioCharacter({body})),levels=actor.lodLevels;
  assert(levels[0]>levels[1]&&levels[1]>levels[2],'LOD levels must decrease: '+levels);
  assert(levels[0]<120000,'Near LOD must be far below the 190k source mesh: '+levels[0]);
  const n=actor.mesh.geometry.attributes.position.count;
  for(const l of [0,1,2]){actor.setLOD(l);for(const i of actor.mesh.geometry.index.array)assert(i<n);}
  actor.setFirst(true);assert(actor.mesh.geometry.index.count/3<levels[0]*.6);
  console.log('PASS studio LOD',body,JSON.stringify({levels,vertices:n}));actor.dispose();
  // Exact-profile NPCs may share vertex GPU buffers, but not geometry state,
  // skeletons, per-actor shader uniforms, or lifetime.
  const profile=normalizeStudioCharacter({body});
  const a=createStudioModel(T,lodFactory,profile),b=createStudioModel(T,lodFactory,normalizeStudioCharacter({...profile,pose:{head:[12,0]}}));
  const changed=createStudioModel(T,lodFactory,normalizeStudioCharacter({...profile,values:profile.values.map((v,i)=>i===0?.3:v)}));
  const ga=a.mesh.geometry,gb=b.mesh.geometry;
  assert.notStrictEqual(ga,gb,'Each instance needs independent LOD selection');
  assert.strictEqual(ga.attributes.position,gb.attributes.position,'Identical profiles must reuse vertex VBO');
  assert.notStrictEqual(ga.attributes.position,changed.mesh.geometry.attributes.position,'Different face controls cannot share buffers');
  assert.notStrictEqual(a.skeleton,b.skeleton,'Skeletons must stay independent');
  assert.notStrictEqual(a.mesh.material,b.mesh.material,'Uniform sets must stay independent');
  a.setLOD(2);assert.equal(a.mesh.geometry.index.count/3,levels[2]);
  assert.equal(b.mesh.geometry.index.count/3,levels[0],'A second NPC LOD was overwritten');
  a.pose({head:[15,0]});assert(b.B.head.quaternion.angleTo(new T.Quaternion())<1e-7,'One NPC posed another');
  let disposed=0;for(const g of [ga,gb])g.addEventListener('dispose',()=>disposed++);
  a.dispose();assert.equal(disposed,0,'Shared VBOs were disposed while a second NPC used them');
  b.dispose();assert.equal(disposed,2,'Shared VBOs must be released when the final NPC is gone');
  changed.dispose();
  console.log('PASS shared character geometry',body);
 }
}
for(const body of ['male','female']){
 const profile=normalizeStudioCharacter({body}),actor=createStudioModel(T,factory,profile),g=actor.mesh.geometry;
 assert.equal(actor.bones.length,47);assert.equal(actor.units>1,true);
 // Runtime GPU attributes must represent exactly the original studio skin data.
 assert(g.attributes.skinIndex.array instanceof Uint8Array,'47-bone indices must fit uint8');
 assert(g.attributes.skinWeight.array instanceof Uint8Array&&g.attributes.skinWeight.normalized,'Skin weights must use normalized uint8');
 assert(g.attributes.aSkin.array instanceof Uint8Array&&g.attributes.aSkin.normalized,'Skin mask must use normalized uint8');
 // A normalized Uint8 mask needs the encoded value 255 (not 1) for a
 // full-strength skin pixel. Otherwise the shader mixes almost entirely white.
 const skinMask=g.attributes.aSkin;
 assert(skinMask.array.some(v=>v===255),'All body skin lost its full-strength shader mask');
 assert(skinMask.array.every(v=>v===0||v===255),'Skin mask has unintended intermediate opacity');
 const skinVertex=skinMask.array.indexOf(255);
 assert.equal(skinMask.getX(skinVertex),1,'Skin mask must decode to exactly 1.0 in the shader');
 assert(g.attributes.aArm.array instanceof Uint8Array&&g.attributes.aArm.normalized,'First-person arm mask must use normalized uint8');
 assert(g.index.array instanceof Uint16Array||g.index.array instanceof Uint32Array,'Index buffer must be integer typed');
 const gpuBytes=Object.values(g.attributes).reduce((sum,a)=>sum+a.array.byteLength,0)+g.index.array.byteLength;
 const unpackedGpuBytes=g.attributes.position.count*68+g.index.count*4;
 assert(gpuBytes<unpackedGpuBytes,'Packed vertex buffers failed to reduce GPU bytes');
 const weight=g.attributes.skinWeight;
 for(let i=0;i<weight.count;i+=Math.max(1,Math.floor(weight.count/300))){
  const total=weight.getX(i)+weight.getY(i)+weight.getZ(i)+weight.getW(i);
  assert(Math.abs(total-1)<.01,'Packed skinning weights corrupted: '+total);
 }
 console.log('PASS packed character buffers',body,JSON.stringify({gpuBytes,unpackedGpuBytes,ratio:gpuBytes/unpackedGpuBytes}));
 assert(actor.mesh.userData.studioFeatures.some(f=>f.eyeStyle==='reference-basic'&&f.iris));
 const count=g.index.count;actor.setLOD(1);assert(g.index.count<count*.5,'Distance LOD must reduce actual triangles');actor.setLOD(0);
 actor.setFirst(true);
 assert(g.index.count>0&&g.index.count<count*.8,'First-person mode must cull hidden body triangles');
 actor.setFirst(false);assert.equal(g.index.count,count,'Third-person mode must restore full body geometry');
 // Grip regression: the rod axis belongs inside the curled fingers, NOT
 // beyond the knuckle line. Both hands must agree with the mirrored rig.
 for(const side of ['right','left']){
  const hand=actor.data.hands.find(h=>h.id==='hand_'+side),g=gripFrame(T,actor,side);
  const pivot=id=>new T.Vector3(...actor.data.bones.find(b=>b.id===id).pivot).multiplyScalar(1/1428);
  const wrist=pivot('hand_'+side),middle=pivot('middle_'+side+'_0');
  const forward=middle.clone().sub(wrist).normalize();
  const knuckle=pivot('index_'+side+'_0').add(middle).add(pivot('ring_'+side+'_0')).multiplyScalar(1/3).sub(wrist);
  const along=g.grip.dot(forward)-knuckle.dot(forward);
  assert(along<=1e-6,'Weapon grip centre is beyond the finger bases ('+side+'): '+along);
  // The thumb must oppose the shaft instead of flexing away from it.
  // Measured on the original 47-bone rig: the old thumb_2 gap was ~28 mm
  // from the shaft axis even after the longitudinal grip correction.
  actor.pose({});actor.grip(side,.82,true);actor.group.updateMatrixWorld(true);
  const gripOrigin=actor.B['hand_'+side].localToWorld(g.grip.clone());
  const bladeAxis=new T.Vector3(0,0,1).applyQuaternion(g.frame);
  const gripEnd=actor.B['hand_'+side].localToWorld(g.grip.clone().add(bladeAxis));
  const worldAxis=gripEnd.sub(gripOrigin).normalize();
  const thumbTipJoint=actor.B['thumb_'+side+'_2'].getWorldPosition(new T.Vector3());
  const thumbDistance=thumbTipJoint.sub(gripOrigin).cross(worldAxis).length();
  assert(thumbDistance>.011&&thumbDistance<.026,
   'Thumb does not oppose weapon shaft ('+side+'): '+thumbDistance);
  actor.pose({});
  actor.grip(side,1);
  for(const f of hand.fingers)for(const id of f.joints){
   const bone=actor.data.bones.find(b=>b.id===id),limit=bone.axes[0].max*Math.PI/180;
   const actual=actor.B[id].quaternion.angleTo(new T.Quaternion());
   assert(actual<=limit+1e-5,'Weapon grip overextends '+id+': '+actual+' > '+limit);
  }
 }
 const angles={head:[22,12],upper_arm_right:[65,20],forearm_right:[82,20],thigh_left:[20,0]};
 actor.pose(angles);actor.group.updateMatrixWorld(true);actor.skeleton.update();
 const transforms=calculateFemalePose(actor.data.bones,angles),pos=g.attributes.position,skin=g.attributes.skinIndex,weights=g.attributes.skinWeight;
 let maxError=0;
 for(let i=0;i<pos.count;i+=Math.max(1,Math.floor(pos.count/200))){
  const p=new T.Vector3().fromBufferAttribute(pos,i),expected=new T.Vector3();
  for(let j=0;j<4;j++){
   const tf=transforms.get(actor.bones[skin.array[i*4+j]].name),r=tf.rotation;
   expected.addScaledVector(new T.Vector3(r[0]*p.x+r[3]*p.y+r[6]*p.z+tf.offset[0],r[1]*p.x+r[4]*p.y+r[7]*p.z+tf.offset[1],r[2]*p.x+r[5]*p.y+r[8]*p.z+tf.offset[2]),[weights.getX(i),weights.getY(i),weights.getZ(i),weights.getW(i)][j]);
  }
  const actual=actor.mesh.applyBoneTransform(i,p.clone());maxError=Math.max(maxError,actual.distanceTo(expected));
 }
 assert(maxError<1e-5,'Studio and game skinning disagree: '+maxError);
 // Face controls must move real vertices. Invariant: body below the neck is unchanged.
 const plain=factory.build(profile).body.worldPositions.slice();
 const edited=factory.build(normalizeStudioCharacter({...profile,values:controls.map((_,i)=>i===0?.7:0)})).body.worldPositions.slice();
 let changed=0;
 for(let i=0;i<plain.length;i++)if(Math.abs(plain[i]-edited[i])>1e-7)changed++;
 assert(changed>300,'Face profile did not deform actual geometry');
 const neutral=new T.Vector3();actor.pose();actor.group.updateMatrixWorld(true);actor.B.hand_right.getWorldPosition(neutral);
 const target=neutral.clone().add(new T.Vector3(.03,.18,.15));
 solveArm(T,actor,'right',target,new T.Quaternion());actor.group.updateMatrixWorld(true);
 const error=actor.B.hand_right.getWorldPosition(new T.Vector3()).distanceTo(target);
 assert(error<.002,'Arm IK failed: '+error);
 animatePlayer(actor,1/60,1,{vel:new T.Vector3(0,0,2),onGround:true,pitch:.2},null,{right:'sword'});
 assert(actor.B.index_right_1.quaternion.angleTo(new T.Quaternion())>.8,'Fingers do not close around equipped grip');
 console.log('PASS studio native rig',JSON.stringify({body,vertices:pos.count,triangles:count/3,maxSkinError:maxError,changed,ikError:error}));
 actor.dispose();
}
const def={id:'bran',name:'브란',title:'항만 관리인'};
assert.deepEqual(resolveNpcAppearance(def),resolveNpcAppearance(def));
const oldEyes={neutral:'reference-basic',wide:'reference-round',narrow:'reference-slit',round:'reference-round',almond:'reference-flat',sleepy:'reference-half',sharp:'reference-sharp',droop:'reference-droop',closed:'reference-closed',smiling:'reference-squint'};
for(const body of ['male','female']){
 assert.equal(normalizeStudioCharacter({body}).eye,'reference-basic');
 assert.equal(normalizeStudioCharacter({body,eye:'invalid'}).eye,'reference-basic');
 for(const [oldEye,newEye] of Object.entries(oldEyes)){
  const prior={body,eye:oldEye,brow:'angled',iris:'#9e71a4',glasses:'round'};
  const migrated=normalizeStudioCharacter(prior);
  assert.equal(migrated.eye,newEye);
  assert.deepEqual(migrated,normalizeStudioCharacter({...prior,eye:newEye}));
  assert.deepEqual(migrated,normalizeStudioCharacter(migrated));
 }
}
const npcEyes=new Set();
for(let i=0;i<100;i++){
 const npc={id:'eye-regression-'+i,name:'주민',title:'주민'};
 const profile=resolveNpcAppearance(npc).character;
 npcEyes.add(profile.eye);
 assert(Object.values(oldEyes).slice(0,8).includes(profile.eye),'NPC selected legacy or closed eyes');
 assert.deepEqual(resolveNpcAppearance(npc).character,profile);
}
assert.equal(npcEyes.size,7,'NPC open-eye variety regressed');
console.log('PASS canonical eye defaults, legacy migration and seeded NPC variety');

// Exercise the actual humanoid rig on wall contacts at several inclinations
// and world yaws, using low and high footholds in the same climb cycle.
{
 globalThis.document={createElement:()=>({style:{},addEventListener(){},querySelector:()=>({})}),body:{append(){}}};
 globalThis.addEventListener=()=>{};
 try {
  for(const body of ['male','female']){
   const player={mode:'walk',pos:new T.Vector3(),renderPos:new T.Vector3(),vel:new T.Vector3(),yaw:0,pitch:0,onGround:false,teleportId:1};
   const runtime=createCharacterRuntime({T,scene:new T.Scene(),camera:new T.PerspectiveCamera(),player,
    Save:{data:{character:{body},settings:{view:'third'}},write(){}},getEquipped:()=>null,
    makeCharacter:profile=>createStudioModel(T,factory,profile,{clothing:false}),attackPose:()=>null,height:1.76});
   let sideBend=0,kneeDepth=0,ankleError=0,reverseBend=0;
   for(const yaw of [0,.71,1.56,2.8])for(const tilt of [0,.40])for(const heights of [[.15,.36],[.46,.52]]){
    const outward=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw));
    const across=new T.Vector3(outward.z,0,-outward.x);
    const normal=outward.clone().multiplyScalar(Math.cos(tilt)).setY(Math.sin(tilt));
    const hold=(side,y)=>({point:across.clone().multiplyScalar(side).addScaledVector(outward,-y*Math.tan(tilt)).setY(y),normal});
    const hands=[hold(-.195,1.46*Math.cos(tilt)),hold(.195,1.58*Math.cos(tilt))];
    const feet=heights.map((y,i)=>hold(i===0?-.11:.11,y*Math.cos(tilt)));
    const root=outward.clone().multiplyScalar(.368);
    const action={kind:'latch',surface:{nx:outward.x,nz:outward.z},from:root,to:root,hands,feet,tilt};
    player.renderPos.copy(root);
    player.teleportId++;
    for(let frame=0;frame<=30;frame++){
     player.renderTraversal={action,t:frame/30};
     runtime.update(1/60,frame/60,{});
    }
    for(const [i,side] of ['left','right'].entries()){
     const {B}=runtime.actor;
     const hip=B['thigh_'+side].getWorldPosition(new T.Vector3());
     const knee=B['shin_'+side].getWorldPosition(new T.Vector3());
     const ankle=B['foot_'+side].getWorldPosition(new T.Vector3());
     const line=ankle.clone().sub(hip).normalize();
     const bend=knee.clone().sub(hip);
     bend.addScaledVector(line,-bend.dot(line));
     sideBend=Math.max(sideBend,Math.abs(bend.dot(across)));
     const forward=new T.Vector3(0,0,1).applyQuaternion(runtime.actor.group.quaternion);
     forward.addScaledVector(line,-forward.dot(line)).normalize();
     reverseBend=Math.max(reverseBend,-bend.dot(forward));
     kneeDepth=Math.max(kneeDepth,-knee.clone().sub(feet[i].point).dot(normal));
     const up=new T.Vector3(0,1,0).addScaledVector(normal,-normal.y).normalize();
     const target=feet[i].point.clone().addScaledVector(normal,.115).addScaledVector(up,-.026);
     ankleError=Math.max(ankleError,ankle.distanceTo(target));
    }
   }
   assert(reverseBend<.015,body+' knee bent backward by '+reverseBend);
   assert(sideBend<.08,body+' knee splayed outside its sagittal plane');
   assert(kneeDepth<.01&&ankleError<.045,body+' knee/ankle left its surface envelope '+JSON.stringify({kneeDepth,ankleError}));
   console.log('PASS traversal planted leg alignment',body,{sideBend,reverseBend,kneeDepth,ankleError});
   runtime.actor.dispose();
  }
 }finally{delete globalThis.document;delete globalThis.addEventListener;}
}

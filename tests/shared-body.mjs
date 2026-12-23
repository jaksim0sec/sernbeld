// One shared body for everyone: same topology and bones, the fixed proportions,
// clothes that follow it, and a living face.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createStudioGeometry} from '../src/entities/character/studio-geometry.js';
import {createStudioModel} from '../src/entities/character/studio-model.js';
import {loadStudioSource,loadStudioLod} from '../src/entities/character/studio-source.js';
import {normalizeStudioCharacter,resolveNpcAppearance,facePresetValues,FACE_KEYS} from '../src/entities/character/appearance.js';
import {BODY_SHAPE,BODY_HEIGHT,PRESET,applySharedBody,decodeSharedBody,deform} from '../src/entities/character/shared-body.js';
import {EXPR} from '../src/entities/character/face/expression.js';
import {createStandingPose,HABITS} from '../src/entities/character/standing-pose.js';
import {loadResidentGestureRegistry} from '../src/entities/character/gesture-registry.js';
import {prepareUniform,wearUniform,wearDefaults} from '../src/entities/character/clothing/registry.js';
import {characterFiles} from '../tools/character-files.mjs';
const T=new Function(readFileSync(new URL('../src/vendor/three-gltf.part.js',import.meta.url),'utf8')+';return three_module_exports;')();
// Serve exactly what a web build ships.
const shipped=new Map(characterFiles());
globalThis.fetch=async input=>{const p=new URL(input).pathname,i=p.indexOf('/assets/');const bytes=shipped.get(p.slice(i+1));return bytes?new Response(bytes):new Response('missing '+p,{status:404});};
const [source,lod]=await Promise.all([loadStudioSource(),loadStudioLod()]);source.lod=lod;
const original=JSON.parse(gunzipSync(readFileSync(new URL('../assets/models/characters/studio-v1.json.gz',import.meta.url))));
const factory=createStudioGeometry(source);
for(const body of ['male','female']){
 const now=source.bodies[body],old=original.bodies[body];
 assert.deepEqual(now.bones.map(b=>[b.id,b.parent]),old.bones.map(b=>[b.id,b.parent]),body+' bone names, order and hierarchy');
 assert.equal(now.bones.length,47);
 assert(now.p.every(Number.isFinite)&&now.face.fitted.every(Number.isFinite));
 const actor=createStudioModel(T,factory,normalizeStudioCharacter({body}),{clothing:true});
 assert(actor.clothing.getEquipped('top')&&actor.clothing.getEquipped('pants'));
 for(const level of [0,1,2]){actor.setLOD(level);assert(actor.mesh.geometry.index.count>0);}
 assert(actor.mesh.geometry.attributes.position.array.every(Number.isFinite),body+' finite surface');
 // The face: every expression, gaze, blink and speech stays on a finite surface.
 let now_=1000;performance.now=()=>now_;
 const face=actor.face,camera=new T.PerspectiveCamera(),position=face.mesh.geometry.attributes.position;let frame=0,versions=0;
 actor.group.updateMatrixWorld(true);actor.B.head.getWorldPosition(camera.position);camera.position.z+=1;
 const run=n=>{for(let i=0;i<n;i++){now_+=1000/60;const v=position.version;face.tick(camera,++frame);versions+=position.version-v;}};
 const middle=()=>position.array.slice();
 run(2);const rest=middle();
 for(const name of Object.keys(EXPR)){
  face.express(name);run(60);assert.equal(face.expression,name);assert(position.array.every(Number.isFinite),name);
  if(name!=='기본'&&name!=='뿌듯')assert(position.array.some((v,i)=>Math.abs(v-rest[i])>1e-4),name+' shows');
 }
 face.express('기본');run(30);face.express('놀람',.5);run(10);assert.equal(face.expression,'놀람');run(60);assert.equal(face.expression,'기본','a passing expression returns');
 face.talk(true);run(20);const a=middle();run(20);assert(position.array.some((v,i)=>Math.abs(v-a[i])>1e-4),'speech moves the mouth');face.talk(false);run(60);
 // A smiling eye closes inside the opening it had, not above it.
 const lid=()=>{const s=face.state.L.s.p,n=face.state.L.s.n/2;let lo=9,hi=-9;for(let i=n;i<n*2;i++){lo=Math.min(lo,s[i*3+1]);hi=Math.max(hi,s[i*3+1]);}return [lo,hi];};
 face.express('기본');run(60);const open=lid();face.express('윙크');run(60);const shut=lid();
 assert((shut[0]+shut[1])/2<open[0]+(open[1]-open[0])*.72&&shut[0]>open[0],'winking eye sits in the middle '+[open,shut]);face.express('기본');run(60);
 // The head turns towards what the eyes are on, and back.
 actor.pose({});const aim=new T.Vector3(3,1.6,1.5),straight=actor.B.head.quaternion.clone();face.lookAt(aim);
 for(let i=0;i<90;i++){actor.pose({});actor.group.updateMatrixWorld(true);face.turn(1/60);}
 assert(actor.B.head.quaternion.angleTo(straight)>.3,'head follows');face.lookAt(null);
 for(let i=0;i<180;i++){actor.pose({});face.turn(1/60);}assert(actor.B.head.quaternion.angleTo(straight)<.02,'head returns');
 // Standing motions keep every joint finite and both feet near the floor.
 await loadResidentGestureRegistry();await 0;
 for(let seed=0;seed<HABITS.length;seed++){
  const standing=createStandingPose(T,actor,()=>{},{seed});await loadResidentGestureRegistry();await 0;
  for(let i=0;i<300;i++){actor.pose({});standing.update(1/60,true,i>200);assert(actor.bones.every(b=>b.quaternion.toArray().every(Number.isFinite)));}
  assert(standing.clip&&standing.weight===1);for(let i=0;i<30;i++){actor.pose({});standing.update(1/60,false);}assert.equal(standing.weight,0,'walking takes over');
 }
 actor.pose({});actor.group.updateMatrixWorld(true);
 // Far away nothing is recomputed.
 camera.position.z+=40;run(2);versions=0;run(300);assert.equal(versions,0,'distant faces cost nothing');
 assert.throws(()=>face.express('없는 표정'));
 // Hair can be changed on a living character and keeps full detail when asked to.
 for(const style of ['bob-01','bun-07','twins-08']){
  actor.setHair({version:1,style,front:'swept',flyaway:true,color:'#dcbeb9'},{near:true});actor.setLOD(2);
  const g=actor.hair.mesh.geometry;assert(g.index.count>9000&&g.attributes.position.array.every(Number.isFinite),style);
  assert.equal(actor.B.head.children.filter(o=>o.name.startsWith('studio-hair')).length,1);
 }
 // The officer's uniform replaces everything worn, hides the skin inside it and comes off again.
 const outfit=(await prepareUniform()).outfits[body],before=actor.clothing.snapshot(),scale=(await prepareUniform()).scale;
 assert(outfit.bones.every(name=>actor.B[name]),'uniform uses the shared bones');
 for(const [i,l] of outfit.levels.entries()){
  const bytes=t=>Buffer.from(t,'base64'),p=bytes(l.position),w=bytes(l.weight),x=bytes(l.index);
  assert.equal(p.length,l.vertices*6);assert.equal(w.length,l.vertices*4);
  for(let k=0;k<l.vertices;k++){assert.equal(w[k*4]+w[k*4+1]+w[k*4+2]+w[k*4+3],255);const y=p.readInt16LE(k*6+2)*scale;assert(y>-.03&&y<1.95,'uniform height '+y);}
  for(let k=0;k<x.length;k+=4)assert(x.readUInt32LE(k)<l.vertices);
  if(i)assert(l.vertices<outfit.levels[i-1].vertices*.6,'far uniform is lighter');
 }
 wearUniform(actor);assert.deepEqual(actor.clothing.snapshot(),{top:'uniform.officer-v1'});assert(actor.hat);
 for(const level of [0,1,2])actor.setLOD(level);
 wearDefaults(actor);assert.deepEqual(actor.clothing.snapshot(),before,'plain clothes return');assert.equal(actor.hat,null);
 actor.setHair(null);assert.equal(actor.hair,null);assert(!actor.B.head.children.some(o=>o.name.startsWith('studio-hair')));
 actor.dispose?.();
}
// Lengths move the body under a head that stays where it is.
{
 const n=createStudioModel(T,createStudioGeometry(applySharedBody(original,await decodeSharedBody(JSON.parse(gunzipSync(shipped.get('assets/models/characters/shared-body-v1.json.gz')))),{female:{...PRESET.female,bust:1}})),normalizeStudioCharacter({body:'female'}),{clothing:false}),bones=n.data.bones,rest=Float32Array.from(bones.flatMap(b=>b.pivot.map(v=>v/1428))),code=Uint8Array.from(bones,b=>/upper_arm|forearm/.test(b.id)?1:/hand|thumb|index|middle|ring|pinky|little/.test(b.id)?2:0),at=(q,id)=>q[bones.findIndex(b=>b.id===id)*3+1];
 const plain={...PRESET.female,bust:1},long=deform(rest,{...plain,leg:1.2},{code}),same=deform(rest,plain,{code});
 assert(rest.every((v,i)=>Math.abs(v-same[i])<1e-6),'1 changes nothing');assert(Math.abs(at(long,'head')-at(rest,'head'))<5e-4,'head stays');
 const leg=q=>at(q,'thigh_left')-at(q,'foot_left');assert(Math.abs(leg(long)/leg(rest)-1.2)<.03,'legs lengthen');assert(Math.abs(at(long,'hand_left')-at(rest,'hand_left'))<.004,'arms stay');
 n.dispose();
}
// Residents stay close to the approved face and rest with a shut mouth.
const slim={male:facePresetValues('slim','male'),female:facePresetValues()},tones={};
for(let i=0;i<400;i++){
 const {character:c}=resolveNpcAppearance({id:'n'+i,name:'주민'+i,title:'t'+i%7});
 tones[c.skin]=(tones[c.skin]??0)+1;
 c.values.forEach((v,k)=>assert(Math.abs(v-slim[c.body][k])<=.55,FACE_KEYS[k]+' '+v));
 assert(!['parted','frown','surprised','grin'].includes(c.mouth)&&!['worried','raised'].includes(c.brow));
}
assert((tones.porcelain+tones.peach)/400>.82&&((tones.tan??0)+(tones.deep??0))/400<.06,'mostly fair residents '+JSON.stringify(tones));
// Everybody shares the same clothes; only the shape differs.
assert.equal(BODY_SHAPE.male.bust,0);assert.equal(BODY_SHAPE.female.bust,1);
const fixed={male:{shoulder:1,torso:.93,depth:.99,waist:.85,neck:1.1,trap:.66,head:.87,sline:1.2,glute:0,hip:.77,arm:1.27,fore:1.32,hand:1.11,thigh:1.3,calf:1.31,nape:1.14,trunk:.94,leg:1.02,reach:1.22},female:{nape:1.03,trap:.13,thigh:.99,head:.91,trunk:.94,leg:1,shoulder:1}};
for(const [body,values] of Object.entries(fixed))for(const [k,v] of Object.entries(values))assert.equal(BODY_SHAPE[body][k],v,'user-fixed '+body+' '+k);
assert.deepEqual(BODY_HEIGHT,{female:1.76,male:1.84});
assert(![...shipped.keys()].some(p=>/\/male\/|pants_male/.test(p)),'no separate male clothes are shipped');
console.log('PASS shared body: 47 bones, both shapes, clothes, '+Object.keys(EXPR).length+' expressions, gaze, blink, speech, distance');

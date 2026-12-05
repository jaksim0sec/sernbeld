import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createStudioGeometry} from '../src/entities/character/studio-geometry.js';
import {createStudioModel} from '../src/entities/character/studio-model.js';
import {normalizeStudioCharacter} from '../src/entities/character/appearance.js';
import {getClothing,listClothing} from '../src/entities/character/clothing/registry.js';
import {loadBakerBoyCap} from '../src/entities/character/clothing/baker-boy-cap-source.js';
const allThree=new Function(readFileSync('src/vendor/three-gltf.part.js','utf8')+';return three_module_exports;')();
const declared=[...readFileSync('src/gameplay/gameplay.part.js','utf8').matchAll(/const characterTypes=\{([^}]+)\};/g)];
assert(declared.length>0,'Game character constructor declaration missing');
for(const match of declared)assert.equal(match[1],declared[0][1],'Game character constructors diverged');
const T=Object.fromEntries(declared[0][1].split(',').map(raw=>{
 const name=raw.trim();assert(Object.hasOwn(allThree,name),'Missing game Three export: '+name);return [name,allThree[name]];
}));
// Exercise the browser texture construction branch, without pretending to decode PNGs in Node.
globalThis.Image=class {async decode(){assert(this.src.startsWith('data:image/png;base64,'));}};
const read=p=>JSON.parse(gunzipSync(readFileSync(p)));
const source=read('assets/models/characters/studio-v1.json.gz');source.lod=read('assets/models/characters/studio-v1.lod.json.gz');
const factory=createStudioGeometry(source),id='hat.baker-boy-cap';
assert.equal(getClothing(id).slot,'hat');assert(listClothing('hat').some(x=>x.id===id));
const asset=await loadBakerBoyCap(async url=>new Response(readFileSync(url)));
assert.equal(asset.parts.length,24);assert.equal(asset.parts.reduce((s,p)=>s+p.index.length/3,0),83456);
for(const body of ['male','female']){
 const actor=createStudioModel(T,factory,normalizeStudioCharacter({body}),{clothing:false});
 try{
  const object=actor.clothing.equip(id);assert.equal(object.parent,actor.B.head);
  await object.userData.ready;assert.equal(object.children.length,2);for(const mesh of object.children){assert(mesh.material.isMeshStandardMaterial);assert(mesh.material.map?.isTexture&&mesh.material.normalMap?.isTexture);assert.equal(mesh.material.map.colorSpace,T.SRGBColorSpace);assert.equal(mesh.material.normalMap.colorSpace,T.NoColorSpace);}assert.equal(actor.clothing.getEquipped('hat'),id);
  const fit=object.userData.clothingDiagnostics;assert(fit.position.every(Number.isFinite)&&fit.scale.every(x=>x>0)&&Number.isFinite(fit.clearance));
  console.log('FIT',body,JSON.stringify(fit));
  const count=()=>object.children.reduce((s,m)=>s+m.geometry.index.count/3,0);
  assert.equal(count(),83456);actor.setLOD(1);const mid=count();assert(mid<=83456);actor.setLOD(2);assert(count()<=mid);
  actor.setLOD(0);assert.equal(count(),83456);assert.equal(actor.clothing.equip(id),object);
  actor.group.updateMatrixWorld(true);const before=object.getWorldQuaternion(new T.Quaternion());
  actor.B.head.rotation.y=.5;actor.group.updateMatrixWorld(true);assert(object.getWorldQuaternion(new T.Quaternion()).angleTo(before)>.1);
  actor.setFirst(true);assert.equal(object.visible,false);actor.setFirst(false);assert.equal(object.visible,true);
  assert(actor.clothing.unequip('hat'));assert(!object.parent);assert.equal(actor.clothing.getEquipped('hat'),null);
  if(actor.hair)assert.equal(actor.hair.mesh.material.uniforms.uHatCoverage.value.x,0);
  const replacement=actor.clothing.equip(id);actor.clothing.unequip('hat');await replacement.userData.ready;assert(!replacement.parent);assert.equal(replacement.children.length,0);
 }finally{actor.dispose();}
}
console.log('PASS baker-boy cap source, head attachment, LOD, visibility and removal');

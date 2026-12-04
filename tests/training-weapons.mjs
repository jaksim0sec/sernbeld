import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createTrainingDefinitions,trainingWeaponAssets,trainingWeaponIds,createTrainingPresentation} from '../src/entities/character/training-weapons.js';
import {createItemRuntime,extendItemDefinitions} from '../src/core/shared-items.js';
import {createWorldAssetMaterialAdapter} from '../src/render/gltf-world-material.js';
const manifest=JSON.parse(readFileSync(new URL('../docs/references/training-weapons/manifest.json',import.meta.url)));
const defs=extendItemDefinitions(createTrainingDefinitions());
assert.equal(trainingWeaponIds.length,4);
for(const id of trainingWeaponIds){
 const d=defs[id],f=trainingWeaponAssets[id].file,m=manifest[f],b=readFileSync(new URL('../'+m.intendedRepoPath,import.meta.url));
 assert.equal(b.length,m.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),m.sha256);
 assert.equal(b.readUInt32LE(0),0x46546c67);assert.equal(b.readUInt32LE(8),b.length);
 const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString('utf8'));
 assert.ok(j.meshes.length>0&&j.materials.every(x=>x.pbrMetallicRoughness.baseColorTexture));
 assert.equal(d.rarity,'low');assert.equal(d.initialGrade,'low');assert.ok(d.icon.svgPath&&d.asset===f);
}
const save={data:{},write:()=>true};
const base=extendItemDefinitions({old:{name:'old',kind:'weapon',rarity:'common',price:10,value:10,dmg:9,rate:1,reach:1}});
let rt=createItemRuntime(save,()=>base);rt.initialize();rt.seedMerchant('npc:smith','smith');
Object.assign(base,defs);
rt.seedMerchant('npc:smith','smith');rt.seedMerchant('npc:smith','smith');
assert.equal(rt.merchantOffers('npc:smith').length,5);
for(const id of trainingWeaponIds){rt.add(id,1);assert.ok(rt.equipDefinition(id,defs[id].preferredSlot).ok);assert.equal(rt.equipped(defs[id].preferredSlot).grade,'low');assert.ok(rt.unequipDefinition(id).ok)}
const geom=()=>{const events=new Map();return {boundingBox:{max:{y:.8}},computeBoundingBox(){},addEventListener(k,f){events.set(k,f)},removeEventListener(k){events.delete(k)},dispose(){events.get('dispose')?.()}}};
const root=()=>({geometry:geom(),userData:{handleY:-.08},material:{visible:true},castShadow:true,add(o){this.visual=o;o.parent=this}});
const visual=()=>({name:'',scale:{setScalar(s){this.value=s}},rotation:{},position:{set(...p){this.value=p}},traverse(f){f({isMesh:true})},removeFromParent(){if(this.parent)delete this.parent.visual}});
let loads=0;
const source={traverse(f){f({isMesh:true})},clone(){return visual()}};
const attach=createTrainingPresentation({MeshBasicMaterial:class{constructor(o){Object.assign(this,o)}}},async()=>{loads++;return {scene:source}});
assert.equal(await attach.preload({...defs.training_sword,asset:'unknown.glb'}),false);
const preload=attach.preload(defs.training_sword);
const a=attach(root(),defs.training_sword),b=attach(root(),defs.training_sword);b.geometry.dispose();
assert.equal(await preload,true);assert.equal(await a.userData.assetReady,true);assert.equal(await b.userData.assetReady,false);assert.equal(loads,1);
assert.ok(a.visual&&a.material.visible===false&&!b.visual);a.geometry.dispose();assert.ok(!a.visual);
let attempts=0;
const retry=createTrainingPresentation({MeshBasicMaterial:class{}},async()=>{
 if(++attempts===1)throw Error('Temporary asset failure');
 return {scene:source};
});
assert.equal(await retry.preload(defs.training_sword),false);
assert.equal(await retry(root(),defs.training_sword).userData.assetReady,true);
assert.equal(attempts,2);
console.log('PASS: approved GLB hashes, four low-grade definitions, shop/save/equip and async visual lifecycle');

// Opaque diffuse inputs, cache, geometry and texture identity, absent normals,
// two-sided surfaces and unsupported PBR fallback.
class MockColor {
 constructor(r=1,g=1,b=1){Object.assign(this,{r,g,b});}
 clone(){return new MockColor(this.r,this.g,this.b);}
 convertLinearToSRGB(){return this;}
 multiplyScalar(s){this.r*=s;this.g*=s;this.b*=s;return this;}
}
let builds=0;
const adapter=createWorldAssetMaterialAdapter({SRGBColorSpace:'srgb',DoubleSide:2,Color:MockColor},spec=>{
 builds++;return {spec,uniforms:spec.uniforms,userData:{}};
});
const tex={colorSpace:'srgb',channel:0,matrix:{},matrixAutoUpdate:true,updates:0,updateMatrix(){this.updates++;}};
const mat=(extra={})=>({isMeshStandardMaterial:true,opacity:1,metalness:0,color:new MockColor(),side:0,visible:true,...extra});
const mesh=(material,attributes={normal:{},uv:{}})=>({isMesh:true,material,geometry:{attributes,userData:{},normalBuilds:0,computeVertexNormals(){this.normalBuilds++;this.attributes.normal={};}}});
const textured=mat({map:tex}),aMesh=mesh(textured),bMesh=mesh(textured);
const boneMaterial=mat({vertexColors:true,side:2}),boneMesh=mesh(boneMaterial,{normal:{},color:{}});
const flatMesh=mesh(textured,{uv:{}}),unsupported=mat({normalMap:{}}),skip=mesh(unsupported);
const nodes=[aMesh,bMesh,boneMesh,flatMesh,skip],rootScene={traverse(fn){nodes.forEach(fn);}};
const geo=aMesh.geometry;
assert.equal(adapter.adapt(rootScene),rootScene);
assert.equal(aMesh.geometry,geo);assert.equal(aMesh.material,bMesh.material);
assert.equal(aMesh.material.uniforms.uAssetMap.value,tex);
assert.match(aMesh.material.spec.body,/assetDisplay/);
assert.match(boneMesh.material.spec.body,/vAssetColor/);
assert.match(boneMesh.material.spec.body,/gl_FrontFacing/);
assert.equal(boneMesh.material.spec.side,2);
assert.equal(flatMesh.geometry.normalBuilds,1);
assert.match(flatMesh.material.spec.body,/dFdx/);
assert.equal(skip.material,unsupported);assert.equal(builds,3);
const first=aMesh.material;
adapter.adapt(rootScene);
assert.equal(aMesh.material,first);assert.equal(builds,3);
assert.equal(flatMesh.geometry.normalBuilds,1);assert.equal(tex.updates,2);
assert.equal(adapter.solid(0x38485b),adapter.solid(0x38485b));assert.equal(builds,4);
const emissive=mesh(mat({emissive:new MockColor(.12,.38,.43),emissiveIntensity:1}));
adapter.adapt({traverse(fn){fn(emissive);}});
assert.match(emissive.material.spec.body,/extra\+=uAssetEmission/);
console.log('PASS: shared world shading, input variants, resource identity and one-time conversion');

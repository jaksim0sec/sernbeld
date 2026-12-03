import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createTrainingDefinitions,trainingWeaponAssets,trainingWeaponIds,createTrainingPresentation} from '../src/entities/character/training-weapons.js';
import {createItemRuntime,extendItemDefinitions} from '../src/core/shared-items.js';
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
const a=attach(root(),defs.training_sword),b=attach(root(),defs.training_sword);b.geometry.dispose();
assert.equal(await a.userData.assetReady,true);assert.equal(await b.userData.assetReady,false);assert.equal(loads,1);
assert.ok(a.visual&&a.material.visible===false&&!b.visual);a.geometry.dispose();assert.ok(!a.visual);
console.log('PASS: approved GLB hashes, four low-grade definitions, shop/save/equip and async visual lifecycle');

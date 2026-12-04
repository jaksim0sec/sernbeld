// Approved GLBs are immutable. Only their presentation transform belongs here.
const ASSETS=Object.freeze({
  training_sword:{file:'training_sword_v2.glb',grip:[0,.2495],tip:1.46},
  training_greatsword:{file:'training_greatsword_v3.glb',grip:[0,.336],tip:1.635},
  training_bow:{file:'training_bow_v3.glb',grip:[-.070,.801],tip:1.6081475,flip:true},
  training_wand:{file:'training_staff_v3.glb',grip:[-.005,.3735],tip:1.627987}
});
export const trainingWeaponIds=Object.freeze(Object.keys(ASSETS));
export const trainingWeaponAssets=ASSETS;
export const trainingWeaponForType=Object.freeze({sword:'training_sword',greatsword:'training_greatsword',bow:'training_bow',wand:'training_wand'});
const retiredTrialWeapons=Object.freeze({apprentice_sword:'training_sword',trial_greatsword:'training_greatsword',trial_bow:'training_bow',trial_wand:'training_wand'});
// Keep instance identity, equipment slots and ownership while replacing developer-only definitions.
export function migrateTrialWeaponSave(data,definitions){
 const mapped=id=>Object.hasOwn(retiredTrialWeapons,id)?retiredTrialWeapons[id]:id;
 let changed=false;
 const economy=data.itemEconomy;
 if(economy){
  for(const item of economy.records??[]){const next=mapped(item.definitionId);if(next===item.definitionId)continue;const def=definitions[next];changed=true;item.definitionId=next;if(item.usageType==='long_use'){item.stats={...def.baseStats};item.grade=def.initialGrade;}}
  if(Array.isArray(economy.offers)&&economy.offers.some(o=>mapped(o.definitionId)!==o.definitionId)){
   changed=true;const byKey=new Map();for(const offer of economy.offers){const next=mapped(offer.definitionId),key=offer.merchantId+':'+next,prior=byKey.get(key);if(!prior){byKey.set(key,{...offer,definitionId:next});continue;}const primary=next===offer.definitionId?{...offer}:prior;primary.stockRecordIds=[...new Set([...(prior.stockRecordIds??[]),...(offer.stockRecordIds??[])])];byKey.set(key,primary);}
   economy.offers=[...byKey.values()];
  }
 }else{
  for(const [from,to] of Object.entries(retiredTrialWeapons))if(Object.hasOwn(data.inv??{},from)){changed=true;data.inv[to]=(data.inv[to]??0)+data.inv[from];delete data.inv[from];}
  for(const item of data.uniqueItems??[]){const next=mapped(item.itemId);if(next!==item.itemId){changed=true;item.itemId=next;}}
  for(const slot of ['left','right'])if(data.equip?.[slot]){const next=mapped(data.equip[slot]);if(next!==data.equip[slot]){changed=true;data.equip[slot]=next;}}
 }
 return changed;
}
export function createTrainingDefinitions(){
 const specs={
  training_sword:['훈련용 목검','sword','right',3,6,1.6,2.1,'M5 21l5-5m-6-2 6 6m-2-6L18 3l3 1-1 4L11 17','목재와 천으로 만든 기초 검술 훈련용 장비.'],
  training_greatsword:['훈련용 대검','greatsword','right',5,10,1,2.2,'M4 21l5-5m-5-1 6 6m-2-7L16 3h5v5L11 18','넓은 목재 몸체와 천 손잡이를 가진 기초 훈련 장비.'],
  training_bow:['훈련용 활','bow','left',4,5,1.4,2.1,'M7 3Q20 8 13 12Q20 16 7 21M13 10v4','굽은 나무와 천으로 만든 입문용 훈련 장비.'],
  training_wand:['훈련용 마법봉','wand','right',4,5,1.4,1.7,'M6 21l9-14q-2-6 4-5 4 2 0 5-2 1-2-2M10 14l4 2','나뭇가지를 다듬고 천을 감은 기초 마력 훈련 장비.']
 };
 return Object.fromEntries(trainingWeaponIds.map(id=>{
  const [name,model,preferredSlot,price,dmg,rate,reach,svgPath,desc]=specs[id];
  return [id,{name,kind:'weapon',model,preferredSlot,price,value:price,rarity:'low',initialGrade:'low',seedOnExistingSmith:true,dmg,rate,reach,icon:{svgPath},desc,asset:ASSETS[id].file}];
 }));
}
// Root remains the legacy Mesh/geometry/handleY contract for grip and motion.
// The approved GLB is a separate visual child; shared GPU resources belong to
// the template cache, not to an individual equipped instance.
export function createTrainingPresentation(T,loadAsset,assets=ASSETS){
 const cache=new Map();
 const hidden=new T.MeshBasicMaterial({visible:false});
 function template(id,spec){
  if(!cache.has(id)){
   const p=Promise.resolve().then(()=>loadAsset(new URL('../../../assets/models/weapons/'+spec.file,import.meta.url).href)).then(gltf=>{
    if(!gltf?.scene)throw Error('Missing GLB scene: '+spec.file);
    let meshes=0;
    gltf.scene.traverse(o=>{if(o.isMesh)meshes++});
    if(!meshes)throw Error('Empty GLB scene: '+spec.file);
    return gltf.scene;
   });
   cache.set(id,p);
   p.catch(()=>{if(cache.get(id)===p)cache.delete(id)});
  }
  return cache.get(id);
 }
 function attach(root,def){
  const spec=assets[def?.id];
  if(!spec||def.asset!==spec.file)return root;
  root.geometry.computeBoundingBox();
  const handleY=root.userData.handleY;
  const scale=spec.scale??(root.geometry.boundingBox.max.y-handleY)/(spec.tip-spec.grip[1]);
  if(!Number.isFinite(scale)||scale<=0)throw Error('Invalid training presentation scale');
  let disposed=false,visual=null;
  root.userData.assetState='loading';
  const onDispose=()=>{disposed=true;if(visual)visual.removeFromParent();root.geometry.removeEventListener('dispose',onDispose)};
  root.geometry.addEventListener('dispose',onDispose);
  root.userData.assetReady=template(def.id,spec).then(source=>{
   if(disposed)return false;
   visual=source.clone(true);
   visual.name=(assets===ASSETS?'approved-training-visual:':'equipment-visual:')+def.id;
   visual.scale.setScalar(scale);
   if(spec.rotation){
    visual.rotation.set(...spec.rotation);
    visual.position.set(...spec.grip).applyQuaternion(visual.quaternion).multiplyScalar(-scale);
    visual.position.y+=handleY;
   }else{
    visual.rotation.y=spec.flip?Math.PI:0;
    visual.position.set(-spec.grip[0]*scale*(spec.flip?-1:1),handleY-spec.grip[1]*scale,-(spec.grip[2]??0)*scale);
   }
   visual.traverse(o=>{if(o.isMesh){o.castShadow=root.castShadow;o.receiveShadow=true}});
   root.add(visual);
   root.material=hidden;
   root.castShadow=false;
   if(spec.tipPoint)root.userData.weaponTipLocal=new T.Vector3(...spec.tipPoint).multiplyScalar(scale).applyQuaternion(visual.quaternion).add(visual.position);
   root.userData.assetState='ready';
   return true;
  }).catch(error=>{
   if(!disposed){root.userData.assetState='failed';console.error('Approved training asset load failed',spec.file,error)}
   return false;
  });
  return root;
 }
 attach.preload=def=>{
  const spec=assets[def?.id];
  return spec&&def.asset===spec.file?template(def.id,spec).then(()=>true,()=>false):Promise.resolve(false);
 };
 return attach;
}

// Old demo grants bypassed the economy's acquisition transactions. Quarantine
// only pristine player-owned training records lacking evidence of legitimate
// acquisition; preserve merchant stock, purchases, reservations and upgrades.
// Keep complete records/holdings recoverable rather than destroying old saves.
export function quarantineWorldTestWeapons(data,definitions){
 const economy=data.itemEconomy;
 if(!economy||data.worldTestWeaponsQuarantinedV1)return false;
 if(!data.combatDemoSwordGranted&&!data.combatVisualDemoEquipped)return false;
 const protectedIds=new Set();
 for(const t of economy.transactions??[]){
  const r=t.result??{};
  if(r.recordId)protectedIds.add(r.recordId);
  for(const id of r.recordIds??[])protectedIds.add(id);
  for(const a of r.allocations??[])protectedIds.add(a.recordId);
  for(const o of r.outputs??[])for(const id of o.recordIds??[])protectedIds.add(id);
 }
 for(const l of economy.reservations??[])for(const a of l.allocations??[])protectedIds.add(a.recordId);
 for(const o of economy.offers??[])for(const id of o.stockRecordIds??[])protectedIds.add(id);
 const holdings=new Map(economy.holdings.map(h=>[h.itemRecordId,h]));
 const removed=economy.records.filter(r=>{
  const h=holdings.get(r.id),def=definitions[r.definitionId];
  return trainingWeaponIds.includes(r.definitionId)&&h?.ownerId==='player:local'&&['inventory','equipped'].includes(h.location.kind)&&!protectedIds.has(r.id)&&
    r.recordType==='unique'&&r.level===1&&r.grade===def?.initialGrade&&r.quality===50&&r.wear===0&&!(r.traits?.length)&&
    Object.keys(def.baseStats??{}).every(k=>r.stats?.[k]===def.baseStats[k]);
 });
 const ids=new Set(removed.map(r=>r.id));
 economy.quarantine??=[];
 for(const r of removed)economy.quarantine.push({kind:'retired-world-test-weapon',original:r,holding:holdings.get(r.id)});
 economy.records=economy.records.filter(r=>!ids.has(r.id));
 economy.holdings=economy.holdings.filter(h=>!ids.has(h.itemRecordId));
 data.worldTestWeaponsQuarantinedV1=true;
 return true;
}

// The hwando and the jochong, with what is worn beside them. The models are
// built by tools/build-eastern-arms.mjs; their presentation belongs here.
import {trainingWeaponForType,trainingWeaponAssets,createTrainingDefinitions} from './training-weapons.js';
export const easternWeaponAssets=Object.freeze({
 hwando:{file:'hwando_v1.glb',grip:[0,0,0],scale:1,tipPoint:[-.036,.878,0]},
 jochong:{file:'jochong_v1.glb',grip:[0,0,0],scale:1,tipPoint:[.4377,.9531,0]}
});
export const wornAssets=Object.freeze({scabbard:'hwando_scabbard_v1.glb',pouch:'jochong_pouch_v1.glb',ramrod:'jochong_ramrod_v1.glb'});
const specs={
 hwando:['환도','hwando','right',5,1.5,2.1,'M4 21l4-4m-3-2 5 5M8 16Q15 11 20 3q-1 9-10 15','허리에 차는 외날 곡도. 뽑는 순간이 첫 칼이고, 두 손으로 이어 벤 뒤 칼집으로 돌아간다.'],
 jochong:['조총','jochong','right',5,.5,1.7,'M3 19l4-1L21 4m-12 9 2 2M4 15l3 3-2 3-2-1Zm9-6 2 1','화승으로 쏘는 긴 총. 한 발은 무겁지만 다시 재는 데 시간이 걸린다.']
};
export const createEasternDefinitions=()=>Object.fromEntries(Object.entries(specs).map(([id,[name,model,preferredSlot,dmg,rate,reach,svgPath,desc]])=>[id,
 {name,kind:'weapon',model,preferredSlot,price:dmg*3,value:dmg*3,rarity:'uncommon',initialGrade:'low',dmg,rate,reach,icon:{svgPath},desc,asset:easternWeaponAssets[id].file}]));
// Every weapon a fighter can carry, by kind. New kinds go last: a kind's place
// is its number in the combat authority.
export const weaponForType=Object.freeze({...trainingWeaponForType,hwando:'hwando',jochong:'jochong'});
export const weaponAssets=Object.freeze({...trainingWeaponAssets,...easternWeaponAssets});
export const createWeaponDefinitions=()=>({...createTrainingDefinitions(),...createEasternDefinitions()});

import {habitatPoint,serneldHabitats} from './serneld-layout.js';

export const serneldWeaponAssets=Object.freeze({
 skeleton_soldier_sword:{file:'skeleton_soldier_sword.glb',grip:[-.014,.155,0],scale:1,tipPoint:[0,.77,0]},
 skeleton_archer_bow:{file:'skeleton_archer_bow.glb',grip:[-.214,.466,0],scale:1.16,flip:true},
 skeleton_mage_staff:{file:'skeleton_mage_staff.glb',grip:[.005,.663,0],scale:.88,tipPoint:[0,1.02,0]},
 skeleton_king_open_grimoire:{file:'skeleton_king_open_grimoire.glb',grip:[0,.082,-.012],scale:1.2,tipPoint:[0,.22,.036],rotation:[-1.05,0,0]}
});
const equipment={
 skeleton_soldier_sword:['세르넬드 보수검','sword','right',9,1.48,1.52,'sword.backhand','M4 21l6-6m-3-3 6 6m-3-6L19 3l2 1-1 3-8 9','유골병이 재련해 쓰는 낡은 검.'],
 skeleton_archer_bow:['세르넬드 감은 활','bow','left',7,1.35,5.8,'bow.pierce','M7 3Q21 8 13 12Q21 16 7 21M7 3l6 9-6 9M3 12h18','끊어진 고리를 천으로 감아 수리한 활.'],
 skeleton_mage_staff:['청정석 지팡이','wand','right',7,1.3,4.8,'wand.bolt','M3 22l12-13m-2-4 5-3 3 4-2 5-6-1Z','불씨처럼 남은 마력을 모으는 지팡이.'],
 skeleton_king_open_grimoire:['보존의 마도서','wand','right',5,1.15,4.8,'wand.reassemble','M12 6Q8 3 3 5v14q5-2 9 1 4-3 9-1V5q-5-2-9 1Zm0 0v14M6 9h3m6 0h3','흩어진 것을 본래의 자리로 되돌리는 술식이 적혀 있다.']
};
const materials={
 serneld_bone:['유골 조각',2,'M7 17l10-10m-3-1 2-3 3 1 2 3-3 2m-9 5-3 2-2 3 3 2 3-2 1-2','제작과 연금에 쓰는 보존 골격의 파편.'],
 serneld_core:['보존 코어',9,'M12 2l7 6-2 10-5 4-5-4L5 8Zm0 0v20M5 8l7 4 7-4','마법진과 강화에 쓰이는 응축 마력.'],
 serneld_banner:['옛 문장의 깃발',14,'M6 22V3h13l-3 4 3 5H6m5-7v5m-2-2h4','세르넬드 문장이 남아 있는 기록 유물.']
};
export function createSerneldItems(){
 return {
  ...Object.fromEntries(Object.entries(equipment).map(([id,[name,model,preferredSlot,dmg,rate,reach,skillId,svgPath,desc]])=>
   [id,{name,model,preferredSlot,dmg,rate,reach,kind:'weapon',price:dmg*2,value:dmg*2,rarity:'uncommon',lootOnly:true,icon:{svgPath},desc,asset:serneldWeaponAssets[id].file,skillLinks:[{skillId}]}])),
  ...Object.fromEntries(Object.entries(materials).map(([id,[name,value,svgPath,desc]])=>[id,{name,value,kind:'material',rarity:'uncommon',category:'artifact',icon:{svgPath},desc}]))
 };
}

export const serneldArchive=Object.freeze({
 law:{title:'태고의 율법: 세르넬드',text:`별의 궤적조차 지금과 달랐던 아득한 태고, 세르넬드의 백성들은 마나의 맥박을 조율하며 완벽한 질서를 이룩했다.
그들의 가장 신성한 미덕은 ‘유지’였다. 부서진 것은 즉시 기워야 했고, 흩어진 것은 본래의 자리로 되돌려야 했다. 왕국의 병사들은 전장에서도 쓰러진 전우의 무구를 거두어 재련했으며, 백성들조차 밤마다 모닥불 곁에 모여 부서진 성벽의 돌조각을 맞추는 것을 숭고한 의식처럼 여겼다.`},
 journal:{title:'어느 비전 술사의 찢어진 수기',text:`마나의 맥박이 멎어가고 있다. 하늘을 지탱하던 술식이 붕괴한다. 국왕 폐하께서는 왕국 전체를 덮는 최후의 ‘영구 보존 마법진’을 기동하려 하신다.
하지만 술식의 결계가 미완성이다. ‘왕국을 영원히 파괴되지 않게 유지하라’는 맹세만 새겨졌을 뿐, 그 굴레를 거두어들이는 ‘해방의 진언’이 빠져 있다. 이대로 술식이 발동하면 썩어 문드러질 육체는 결함으로 간주되어 소거되고, 오직 마력을 품을 수 있는 가장 단단한 골격만이 남아 끝없는 보수를 반복하게 될 텐데—`},
 throne:{title:'침묵하는 왕좌의 기록',text:`세르넬드의 마지막 왕은 검을 들 줄 모르는 온화한 학자였다. 마나의 격류가 붕괴하던 밤, 왕은 폭주하는 보존 술식이 바깥세상까지 집어삼키는 것을 막기 위해 스스로 지하 성소의 심장부로 걸어 들어갔다.
왕은 자신의 왕관과 영혼을 술식의 제어장치에 묶어 족쇄로 삼았고, 그 곁을 지키던 가장 충직한 기사는 스스로 이름을 지운 채 석문과 왕좌 앞을 가로막았다. ‘왕국이 다시 숨 쉴 때까지, 그 누구도 왕좌의 평온을 깨뜨리지 못하리라.’`}
});

// Geometry metadata is shared by the rig adapter and combat body.
export const serneldBodies=Object.freeze({
 low:{file:'skeleton_guard.glb',height:1.36,radius:.25,contactHeight:.69},
 mid:{file:'skeleton_mid.glb',height:1.63,radius:.3,contactHeight:.76},
 high:{file:'skeleton_high.glb',height:1.957,radius:.36,contactHeight:.84},
 warden:{file:'skeleton_warden.glb',height:3.358,radius:.52,contactHeight:1.04},
 king:{file:'skeleton_king.glb',height:2.146,radius:.33,contactHeight:.8}
});

export const serneldProfiles=Object.freeze({
 SWORDSMAN:{tier:1,body:'low',name:'유골 검병',equipment:'skeleton_soldier_sword',fragment:'sword.backhand',health:31,attackRange:1.35,standby:2.2,speed:1.6,cooldown:.9,opening:.35,recoverable:true},
 ARCHER:{tier:1,body:'low',name:'유골 궁병',equipment:'skeleton_archer_bow',fragment:'bow.pierce',health:25,attackRange:5.5,standby:5.3,speed:1.45,cooldown:1.4,opening:1.25,recoverable:true},
 MAGE_COMMANDER:{tier:2,body:'mid',name:'유골 술사',equipment:'skeleton_mage_staff',fragment:'wand.bolt',mana:8,health:43,attackRange:5.7,standby:4.9,speed:1.25,cooldown:1.6,opening:1.15,restoration:true},
 HEAVY_INFANTRY:{tier:2,body:'mid',name:'유골 중갑병',equipment:'skeleton_soldier_sword',fragment:'sword.cleave',health:62,attackRange:1.48,standby:2.05,speed:1.25,cooldown:1.35,opening:.65,armor:'shield',recoverable:true},
 TOMB_WARDEN:{tier:4,powerFactor:1.32,body:'warden',name:'침묵의 문지기',equipment:'skeleton_soldier_sword',fragment:'sword.cleave',health:114,attackRange:1.9,standby:2.4,speed:1.34,cooldown:1.5,opening:.8,armor:'stone'},
 ROYAL_GUARD:{tier:3,powerFactor:1.48,body:'high',name:'잊혀진 왕좌의 파수꾼',equipment:'skeleton_soldier_sword',fragment:'sword.cleave',health:135,attackRange:1.75,standby:2.3,speed:1.5,cooldown:.95,opening:.5,armor:'royal'},
 SKELETON_KING:{tier:4,body:'king',name:'세르넬드의 마지막 왕',equipment:'skeleton_king_open_grimoire',health:16,passive:true}
});
export const serneldRaidHours=Object.freeze([21,24]);
const unit=(roleTag,id,x,z)=>({roleTag,id:'serneld:'+id,x,z});
export const serneldEncounters=[
 {id:'scouts',ambush:[6,19],raid:{hours:serneldRaidHours,destination:{x:10,z:-12}},bounds:{x0:4,x1:21,z0:-45,z1:-29},roles:[unit('SWORDSMAN','scout-a',11,-35),unit('SWORDSMAN','scout-b',14,-36.3),unit('ARCHER','scout-c',17,-39.8)]},
 {id:'camp',support:true,habitat:true,postLiberationBounds:{x0:25,x1:40,z0:-41,z1:-28},bounds:{x0:20,x1:46,z0:-45,z1:-24},roles:[{...unit('SWORDSMAN','camp-a',31.8,-33.2),postLiberationRecovery:true},unit('HEAVY_INFANTRY','camp-b',28.7,-32.6),unit('MAGE_COMMANDER','camp-c',31.92,-34.04)]},
 {id:'gate',yaw:-Math.PI/2,bounds:{x0:42,x1:63,z0:-39,z1:-27},roles:[unit('TOMB_WARDEN','warden',52,-33)]},
 ...serneldHabitats.slice(1).map(site=>{
  const at=(role,suffix,x,z)=>{const point=habitatPoint(site,x,z);return unit(role,site.id+'-'+suffix,point.x,point.z);};
  return {id:site.id,habitat:true,bounds:{x0:site.x-6,x1:site.x+6,z0:site.z-5,z1:site.z+6},
   roles:[at('SWORDSMAN','a',-.49,1.5),at(site.variant==='shrine'?'MAGE_COMMANDER':'ARCHER','b',1.02,.66)]};
 }),
 {id:'sanctuary',yaw:Math.PI/2,bounds:{x0:-167,x1:-137,z0:-45,z1:-24},roles:[unit('ROYAL_GUARD','guard',-148,-34),unit('SKELETON_KING','king',-157,-34)],sanctum:true}
];

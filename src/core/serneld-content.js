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

// Range is scaled from the equipped item's reach. Skills are selected by
// encounter geometry and rank, then by their own cooldown and resource cost.
export const serneldCombatActions=Object.freeze({
 sword:{slot:'right',keep:.83,actions:[
  {id:'sword.backhand',mana:6,minRank:0,range:.76,cooldown:2.5,condition:'pressured'},
  {id:'sword.slash',basic:true,range:.84}
 ]},
 bow:{slot:'left',keep:.73,actions:[
  {id:'bow.backstep',mana:10,minRank:1,range:.43,cooldown:3.2,condition:'pressured'},
  {id:'bow.pierce',mana:10,minRank:0,minDistance:2.8,range:1,cooldown:3.3},
  {id:'bow.shot',basic:true,range:.95}
 ]},
 wand:{slot:'right',keep:.72,actions:[
  {id:'wand.nova',mana:9,minRank:1,range:.48,nature:'burst',cooldown:3.6,condition:'pressured'},
  {id:'wand.thunder',mana:12,minRank:2,minDistance:2.3,range:.86,nature:'conduction',cooldown:4.4},
  {id:'wand.boltL',mana:7,minRank:0,minDistance:2.1,range:1,cooldown:2.9},
  {id:'wand.bolt',basic:true,range:.91}
 ]}
});

export const serneldProfiles=Object.freeze({
 SWORDSMAN:{name:'유골 검병',equipment:'skeleton_soldier_sword',fragment:'sword.backhand',health:31,attackRange:1.35,standby:2.2,speed:1.6,cooldown:.34,opening:.35,recoverable:true},
 ARCHER:{name:'유골 궁병',equipment:'skeleton_archer_bow',fragment:'bow.pierce',health:25,attackRange:5.5,standby:5.3,speed:1.45,cooldown:.48,opening:1.25,recoverable:true},
 MAGE:{name:'유골 술사',equipment:'skeleton_mage_staff',fragment:'wand.bolt',health:27,attackRange:4.5,standby:4.2,speed:1.35,cooldown:.52,opening:1.3,mana:8,recoverable:true,restoration:true},
});
export const serneldRaidHours=Object.freeze([21,24]);
const unit=(roleTag,id,x,z)=>({roleTag,id:'serneld:'+id,x,z});
export const serneldScouts=
 {id:'scouts',ambush:[6,19],raid:{hours:serneldRaidHours,destination:{x:10,z:-12}},bounds:{x0:4,x1:21,z0:-45,z1:-29},roles:[unit('SWORDSMAN','scout-a',11,-35),unit('SWORDSMAN','scout-b',14,-36.3),unit('ARCHER','scout-c',17,-39.8)]};

// Stable world squad identity; rank, combat role and faction are independent.
export const serneldFactions=Object.freeze({
 "collection": {
  "name": "유골 수집단",
  "rankMix": [
   [
    "low",
    "SWORDSMAN",
    4
   ],
   [
    "low",
    "ARCHER",
    2
   ],
   [
    "mid",
    "SWORDSMAN",
    1
   ],
   [
    "mid",
    "ARCHER",
    1
   ]
  ]
 },
 "restoration": {
  "name": "유적 복원단",
  "rankMix": [
   [
    "low",
    "SWORDSMAN",
    6
   ],
   [
    "low",
    "ARCHER",
    2
   ],
   [
    "mid",
    "SWORDSMAN",
    2
   ],
   [
    "mid",
    "ARCHER",
    1
   ],
   [
    "high",
    "SWORDSMAN",
    1
   ]
  ]
 },
 "defense": {
  "name": "잔존 수비대",
  "rankMix": [
   [
    "low",
    "SWORDSMAN",
    3
   ],
   [
    "low",
    "ARCHER",
    1
   ],
   [
    "mid",
    "SWORDSMAN",
    2
   ],
   [
    "mid",
    "ARCHER",
    2
   ],
   [
    "high",
    "SWORDSMAN",
    1
   ]
  ]
 },
 "law": {
  "name": "율법 보존단",
  "rankMix": [
   [
    "low",
    "SWORDSMAN",
    2
   ],
   [
    "mid",
    "SWORDSMAN",
    1
   ],
   [
    "mid",
    "ARCHER",
    1
   ],
   [
    "mid",
    "MAGE",
    2
   ],
   [
    "high",
    "MAGE",
    1
   ]
  ]
 },
 "royal": {
  "name": "왕실 잔존군",
  "rankMix": [
   [
    "low",
    "ARCHER",
    1
   ],
   [
    "mid",
    "SWORDSMAN",
    3
   ],
   [
    "mid",
    "ARCHER",
    1
   ],
   [
    "high",
    "SWORDSMAN",
    2
   ]
  ]
 }
});
export const serneldRanks=Object.freeze({
 "low": {
  "name": "하급",
  "height": 1.09816,
  "radius": 0.23,
  "healthFactor": 0.85,
  "powerFactor": 0.85
 },
 "mid": {
  "name": "중급",
  "height": 1.61454,
  "radius": 0.27,
  "healthFactor": 1.65,
  "powerFactor": 1.2
 },
 "high": {
  "name": "상급",
  "height": 2.1,
  "radius": 0.34,
  "healthFactor": 2.75,
  "powerFactor": 1.65
 }
});
export const serneldGroupSites=Object.freeze([
 {
  "id": "plateau-west",
  "faction": "collection",
  "zone": "ruins",
  "x": -250,
  "z": -690
 },
 {
  "id": "plateau-outer",
  "faction": "collection",
  "zone": "ruins",
  "x": 30,
  "z": -675
 },
 {
  "id": "plateau-plaza",
  "faction": "restoration",
  "zone": "ruins",
  "x": 300,
  "z": -650
 },
 {
  "id": "plateau-gallery",
  "faction": "defense",
  "zone": "ruins",
  "x": 400,
  "z": -750
 },
 {
  "id": "plateau-ridge",
  "faction": "restoration",
  "zone": "ruins",
  "x": 535,
  "z": -620
 },
 {
  "id": "plateau-east",
  "faction": "defense",
  "zone": "ruins",
  "x": 725,
  "z": -570
 },
 {
  "id": "plateau-sanctum",
  "faction": "royal",
  "zone": "ruins",
  "x": 900,
  "z": -550
 },
 {
  "id": "plateau-observatory",
  "faction": "law",
  "zone": "ruins",
  "x": 830,
  "z": -350
 },
 {
  "id": "west-ridge",
  "faction": "collection",
  "zone": "nature",
  "x": -950,
  "z": 100,
  "rankMix": [
   [
    "low",
    "SWORDSMAN",
    2
   ],
   [
    "low",
    "ARCHER",
    1
   ],
   [
    "mid",
    "SWORDSMAN",
    1
   ]
  ]
 },
 {
  "id": "aether-outskirts",
  "faction": "collection",
  "zone": "nature",
  "x": -660,
  "z": -490,
  "rankMix": [
   [
    "low",
    "SWORDSMAN",
    2
   ],
   [
    "low",
    "ARCHER",
    1
   ]
  ]
 },
 {
  "id": "central-valley",
  "faction": "defense",
  "zone": "nature",
  "x": -400,
  "z": -150,
  "rankMix": [
   [
    "low",
    "SWORDSMAN",
    2
   ],
   [
    "mid",
    "ARCHER",
    1
   ],
   [
    "mid",
    "SWORDSMAN",
    1
   ]
  ]
 },
 {
  "id": "east-ridge",
  "faction": "law",
  "zone": "nature",
  "x": 960,
  "z": -130,
  "rankMix": [
   [
    "low",
    "SWORDSMAN",
    2
   ],
   [
    "mid",
    "MAGE",
    1
   ]
  ]
 },
 {
  "id": "southwest-outskirts",
  "faction": "collection",
  "zone": "human-outskirts",
  "x": -480,
  "z": 390,
  "rankMix": [
   [
    "low",
    "SWORDSMAN",
    2
   ],
   [
    "low",
    "ARCHER",
    1
   ]
  ]
 },
 {
  "id": "south-foothills",
  "faction": "defense",
  "zone": "human-outskirts",
  "x": 220,
  "z": 480,
  "rankMix": [
   [
    "low",
    "SWORDSMAN",
    2
   ],
   [
    "mid",
    "SWORDSMAN",
    1
   ]
  ]
 }
]);
export function serneldRoster(site) {
 const faction=serneldFactions[site.faction],mix=site.rankMix??faction.rankMix;
 return mix.flatMap(([rank,roleTag,count])=>Array.from({length:count},(_,i)=>({
  id:'serneld:'+site.id+':'+rank+':'+roleTag.toLowerCase()+':'+(i+1),
  rank,roleTag,faction:site.faction,zone:site.zone
 })));
}
export function placeSerneldGroup(site,sample) {
 const roster=serneldRoster(site);
 // Search a bounded area around the proposed site. Reject partial groups, water,
 // steep/blocked cells and large height discontinuities rather than force placement.
 const centers=[[0,0]];
 for(const r of [12,24,36,48,60,72])for(let i=0;i<8;i++)centers.push([Math.cos(i*Math.PI/4)*r,Math.sin(i*Math.PI/4)*r]);
 const cols=Math.ceil(Math.sqrt(roster.length)),rows=Math.ceil(roster.length/cols);
 for(const [dx,dz] of centers){
  const cx=site.x+dx,cz=site.z+dz;
  const roles=roster.map((loc,i)=>{
   const x=cx+(i%cols-(cols-1)/2)*2.8+Math.sin(i*2.1)*.25;
   const z=cz+(Math.floor(i/cols)-(rows-1)/2)*2.8+Math.cos(i*2.1)*.25;
   const y=sample(x,z,serneldRanks[loc.rank].radius);
   return {...loc,x,z,y};
  });
  if(roles.some(p=>!Number.isFinite(p.y)))continue;
  let connected=true;
  for(let i=0;i<roles.length;i++)for(let j=i+1;j<roles.length;j++){
   const a=roles[i],b=roles[j],d=Math.hypot(a.x-b.x,a.z-b.z);
   if(d>3.5)continue;
   if(Math.abs(a.y-b.y)>.8){connected=false;break;}
   const y=sample((a.x+b.x)/2,(a.z+b.z)/2,.25);
   if(!Number.isFinite(y)||Math.abs(y-a.y)>.65||Math.abs(y-b.y)>.65){connected=false;break;}
  }
  if(!connected)continue;
  return {...site,x:cx,z:cz,roles,bounds:{x0:Math.min(...roles.map(p=>p.x))-12,x1:Math.max(...roles.map(p=>p.x))+12,z0:Math.min(...roles.map(p=>p.z))-12,z1:Math.max(...roles.map(p=>p.z))+12}};
 }
 return null;
}

/** Temporary developer navigation labels, not canonical world names. */
export const serneldInspectionNames=Object.freeze({
 'plateau-west':'고원 서쪽','plateau-outer':'고원 외곽','plateau-plaza':'고원 중앙',
 'plateau-gallery':'고원 북쪽','plateau-ridge':'고원 경계','plateau-east':'동쪽 고원',
 'plateau-sanctum':'동북 고원 안쪽','plateau-observatory':'동북 고원 남쪽',
 'west-ridge':'서부 능선','aether-outskirts':'에테르 외곽','central-valley':'중앙 골짜기',
 'east-ridge':'동부 능선','southwest-outskirts':'남서부 외곽','south-foothills':'남부 산기슭'
});
export function serneldInspectionLabel(site){
 return serneldInspectionNames[site.id]+' · '+serneldFactions[site.faction].name+' ('+serneldRoster(site).length+'기)';
}
/** A walkable observation point outside the squad, not an arbitrary warp into combat. */
export function serneldInspectionPoint(placement,sample,canSee=()=>true){
 if(!placement?.roles?.length)return null;
 for(const r of [12,16,20,26,32]){
  for(let i=0;i<16;i++){
   const a=i*Math.PI/8,x=placement.x+Math.cos(a)*r,z=placement.z+Math.sin(a)*r;
   const y=sample(x,z,.35);
   if(!Number.isFinite(y))continue;
   const targets=placement.roles.slice().sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z));
   if(Math.hypot(targets[0].x-x,targets[0].z-z)<8)continue;
   const target=targets.find(p=>Math.abs(p.y-y)<3.5&&canSee({x,y,z},p));
   if(target)return {x,y,z,lookAt:[target.x,target.z]};
  }
 }
 return null;
}

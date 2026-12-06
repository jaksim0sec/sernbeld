import {serneldRaidHours} from './serneld-content.js';
import {migrateKaelLocation} from './world-location-migration.js';

import {createTownV14Layout} from '../world/town-v14.js';
function starterResidents(){
  return [
    {id:'starter-vendor-01',name:'오르빈',title:'상인',role:'vendor',dialogueRole:'vendor',day:[[0,'market','stand'],[8,'market','work'],[19,'market','stand']],
     dayVariants:[
      {signal:'serneld_raid',minimum:1,day:[[0,'home','hide']]},
      {signal:'serneld_road_safe',minimum:1,day:[[0,'market','stand'],[8,'market','work'],[11,'northTrade','work'],[18,'market','work'],[21,'market','stand']]}
     ],lines:{first:'주변에서 찾은 재료를 가져오면 살펴볼게요.',day:['가져온 물건의 값을 확인해 보세요.'],night:['오늘도 필요한 물건을 살펴보세요.']}},
    {id:'starter-smith-01',name:'베른',title:'대장장이',role:'smith',dialogueRole:'smith',day:[[0,'workshop','stand'],[7,'workshop','work'],[20,'workshop','stand']],lines:{first:'장비가 필요하면 살펴보고 가세요.',day:['손에 맞는 장비가 중요하지.'],night:['필요한 장비가 있으면 말해요.']}}
  ];
}
// Stable existing resident IDs are retained for saves, offers and the item ledger.
const occupations=[
 ["guild","레아","길드 접수원","guild","guild","home_guild","guild_01","house_s_10",7,20,"정확하고 원칙적","처음이면 게시판부터 확인해 주세요. 무리한 의뢰는 권하지 않아요.","의뢰서의 누락된 항목을 확인하고 있어요.","기록을 마감하고 내일 준비를 해야겠네요."],
 ["inn","마렌","여관 주인","inn","inn","home_inn","inn_01","house_m_02",6,22,"붙임성 있고 생활력 강함","먼 길 오셨죠? 여관에서 쉬어 가세요.","손님들이 돌아올 때를 맞춰 방을 정리하고 있어요.","마지막 손님까지 챙기고 문을 닫아야죠."],
 ["herbalist","세라","약초상","folk","herbalist","home_herbalist","herbalist_01","house_s_02",7,17,"관찰력이 좋고 신중함","약초는 생김새가 비슷해도 쓰임이 전혀 달라요.","오늘 거둔 잎은 그늘에서 말리고 있어요.","이슬이 맺히기 전에 약초를 들여놔야겠어요."],
 ["tailor","이엘","재봉사","folk","tailor","home_tailor","tailor_01","house_s_17",9,18,"세심하고 미적 감각이 강함","천의 결부터 살펴보세요. 오래 입을 옷이라면 더 중요하죠.","산길에서 얻는 꽃으로 염색할 색을 연구하고 있어요.","오늘은 여기까지. 눈이 피곤하면 바느질이 삐뚤어져요."],
 ["carpenter","로안","목수","folk","carpenter","home_carpenter","workshop_01","house_m_09",6,17,"과묵하고 실용적","나무는 서두르면 갈라져. 제대로 말린 것을 써야지.","여관에서 부탁한 선반을 만들고 있어.","공구를 정리하고 돌아갈 참이야."],
 ["arcane","아렌","마법 연구자","folk","arcane","home_arcane","arcane_01","house_m_18",10,21,"호기심이 많고 몰입형","결정의 빛이 변하는 걸 본 적 있나요?","같은 결정이라도 채취한 장소에 따라 반응이 달라요.","아직 기록할 결과가 남았네요."],
 ["alchemy","노엘","연금술사","folk","alchemy","home_alchemy","alchemy_01","house_m_19",8,19,"꼼꼼하고 회의적","효과를 장담하기 전에 한 번 더 확인해야죠.","오늘의 재료는 다른 표본과 비교하고 있어요.","실험 기록은 반드시 당일에 정리해요."],
 ["guard","테오","경비병","folk","guard_gate","home_guard","guard_01","house_m_08",6,20,"책임감 있고 무뚝뚝함","마을 밖은 길을 잃기 쉬워. 표지판을 잘 봐.","정문과 산길을 번갈아 확인하고 있어.","순찰을 마치면 내일 교대 준비를 하지."],
 ["farmer","하란","농부","folk","farm","home_farmer","farm_01","farm_01",5,16,"꾸준하고 낙천적","땅은 정직해. 돌봐 주는 만큼 돌아오지.","해가 높아지기 전에 밭일을 끝내야 해.","오늘도 수고했어. 내일 비가 안 왔으면 좋겠네."],
 ["cook","리엔","요리사","folk","restaurant","home_restaurant","restaurant_01","house_m_14",8,21,"쾌활하고 바쁨","배고픈 얼굴이네. 오늘은 어떤 재료가 들어올까?","저녁 손님 몫까지 재료를 준비하고 있어.","주방을 정리하고 내일 메뉴를 생각해야지."],
 ["resident","유나","광장 관리인","folk","market_square","home_resident",null,"house_s_06",8,18,"사교적이고 정원 가꾸기를 좋아함","광장이 조금 더 따뜻해 보이면 좋겠어요.","꽃을 돌보고 시장 사람들과 인사하고 있어요.","오늘 광장도 무사히 하루를 보냈네요."]
];
function townResidents(){
 const [vendor,smith]=starterResidents();
 return [
 {...vendor,homePlace:'home',workplaceId:'store_01',homeBuildingId:'house_m_01',personality:'협상에 능하고 친절하지만 계산이 빠름',placeJitter:0},
 {...smith,homePlace:'home_smith',workplaceId:'smithy_01',homeBuildingId:'house_m_03',personality:'무뚝뚝하고 장인 정신이 강함',placeJitter:0},
 ...occupations.map(([id,name,title,role,place,homePlace,workplaceId,homeBuildingId,start,end,personality,first,day,night])=>({
 id:'starter-'+id+'-01',name,title,role,dialogueRole:role,homePlace,workplaceId,homeBuildingId,personality,placeJitter:0,
 day:id==='inn'?[[0,place,'stand'],[start,place,'work'],[end,place,'stand']]:[[0,'home','hide'],[start,place,id==='guild'||id==='guard'?'stand':'work'],...(id==='guard'?[[12,'guard_hill','stand'],[15,place,'stand']]:[]),[end,'rest','stand'],[Math.min(23,end+2),'home','hide']],
 lines:{first,day:[day],night:[night]}}))
 ];
}
export const STARTER_LAYOUT_ID = 'starter-v1';
export function createStarterRegion(terrain) {
  // The continent survives retirement of the Kael scene and its authored structures.
  const {sun,baseHeight,coast,tiers,beaches,rivers,flowers,islets,farIslands}=terrain;
  const roads=terrain.roads.filter(road=>!['field_windmill','north_gazebo','ne_shrine'].includes(road.id));
  const landmarks=terrain.landmarks.filter(landmark=>landmark.kind==='great_tree');
  const retainedWaypoints=terrain.waypoints.filter(waypoint=>waypoint.name!=='카엘 항구'&&waypoint.name!=='공중 회랑'&&waypoint.name!=='침묵의 수도원');
  const retainedTeleports=terrain.teleports.filter(point=>point.name==='에테르 들판'||point.name==='남쪽 해변'||point.name==='섬 전경');

  const townV14=createTownV14Layout();const spawn={x:townV14.spawn[0],z:townV14.spawn[1],lookAt:townV14.lookAt};
  return {
    id:'sernbeld-starter', layoutId:STARTER_LAYOUT_ID,
    name:'세른벨드', subtitle:'새로운 시작',
    sun,baseHeight,coast,tiers,beaches,rivers,roads,flowers,islets,farIslands,landmarks,
    pads:[{id:'starter_clearing',h:12,surface:'natural',preserveHeight:true,poly:[[-45,-45],[45,-45],[45,45],[-45,45]]}],
    // The clearing excludes trees/rocks and bounds the temporary navigation grid.
    navigationBounds:townV14.bounds,
    terraces:[],stairs:[],buildings:[],skylineBuildings:[],piers:[],
    townV14,placements:[],residents:townResidents(),
    gatherables:townV14.gatherables.map(n=>({id:n.id,type:'roadside_mugwort',x:n.position[0],z:n.position[1]})),
    encounter:{bounds:{x0:-14,x1:14,z0:-44,z1:-30},opponents:[{archetype:0,id:'starter:rust-warden',x:-7,z:-40},{archetype:1,id:'starter:storm-weaver',x:7,z:-40}]},
    places:townV14.places,
    waypoints:[{name:'시작 지점',x:townV14.waypoint[0],z:townV14.waypoint[1]},...retainedWaypoints],
    spawn,arrival:{...spawn,lookAt:[...spawn.lookAt]},
    teleports:[{name:'시작 지점',...spawn,lookAt:[...spawn.lookAt]},...retainedTeleports]
  };
}

// Stage the migration only after the actual collision geometry is installed.
// Neither the old save nor its progress is mutated on failure. The caller
// commits this returned value to the existing save object after validation.
export function stageWorldLocation(data,region,player,waterLevel,contacts) {
  const migrated=migrateKaelLocation(data,region.layoutId);
  const available=new Set(region.waypoints.map(waypoint=>waypoint.name));
  const previous=Array.isArray(migrated.retiredKaelLocation?.waypoints)?migrated.retiredKaelLocation.waypoints:[];
  const recovered=[...new Set([...(migrated.waypoints??[]),...previous.filter(name=>available.has(name))])];
  const revision=region.townV14?.revision,changed=revision&&data.starterTownRevision!==revision;
  const oldTown=changed&&Array.isArray(data.pos)&&Math.abs(data.pos[0])<=55&&Math.abs(data.pos[2])<=55;
  if(migrated===data&&!oldTown)return !changed&&recovered.length===(data.waypoints??[]).length?data:{...data,waypoints:recovered,...(revision?{starterTownRevision:revision}:{})};
  const {x,z,lookAt}=region.spawn;
  const yaw=Math.atan2(-(lookAt[0]-x),-(lookAt[1]-z));
  player.teleport(x,z,yaw,0);
  const p=player.pos;
  const surface=waterLevel(p.x,p.z,p.y);
  if(![p.x,p.y,p.z,surface].every(Number.isFinite)||
     Math.abs(p.x-x)>.001||Math.abs(p.z-z)>.001||
     !player.onGround||surface>=p.y||contacts(p.x,p.z,p.y).length)
    throw new Error('Replacement world spawn is not safe; legacy save was not migrated');
  return {...migrated,pos:[p.x,p.y,p.z],yaw,waypoints:recovered,...(revision?{starterTownRevision:revision}:{})};
}

// Preserve retired scheduler data and the serial high-water mark shared with the item ledger.
export function stageStarterLivingState(data,worldTick){
  const regionId='sernbeld-starter';
  if(data.livingWorldRegionId===regionId){
   const vendor=data.npcStates?.['starter-vendor-01'];
   if(vendor?.needs?.serneld_memorial!==0||data.livingWorld?.requests?.some(q=>q.policyId==='serneld_memorial_delivery'))return data;
   return {...data,npcStates:{...data.npcStates,'starter-vendor-01':{...vendor,needs:{...vendor.needs,serneld_memorial:100}}}};
  }
  if(data.livingWorldRegionId!==undefined||Object.hasOwn(data,'retiredKaelLivingWorld'))throw Error('Unexpected living-world region/archive');
  const old=data.livingWorld;
  if(!Number.isSafeInteger(worldTick)||worldTick<0)throw Error('Invalid starter clock');
  if(old!==undefined&&(!old||old.version!==1||!Number.isSafeInteger(old.nextSerial)||old.nextSerial<1||!Number.isSafeInteger(old.seed)||old.seed<0||!Number.isSafeInteger(old.worldTick)||old.worldTick<0||!['scheduler','events','requests','operationReceipts'].every(k=>Array.isArray(old[k]))||!old.regionSignals||typeof old.regionSignals!=='object'||Array.isArray(old.regionSignals)))throw Error('Invalid retired living-world state');
  return {...data,livingWorldRegionId:regionId,...(old===undefined?{}:{retiredKaelLivingWorld:JSON.parse(JSON.stringify(old))}),livingWorld:{version:1,worldTick,nextSerial:old?.nextSerial??1,seed:old?.seed??0,scheduler:[],events:[],requests:[],operationReceipts:[],regionSignals:{}}};
}

// Reuse the existing one-time delivery policy, not a new economy mechanic.
export function createStarterLivingContent(regionId){
  const need='starter_mugwort_supply',memorial='serneld_memorial';
  return {societyHandlers:{
    roadSafe:({data})=>Number(data.serneld?.isKingDefeated===true),
    nightRaid:({at,data})=>{
     const hour=(at%1440)/60,[start,end]=serneldRaidHours;
     return Number(!data.serneld?.isKingDefeated&&hour>=start&&hour<end);
    }
   },definitions:{
    regionSignalTypes:[
     {id:'serneld_road_safe',handlerId:'roadSafe',regionIds:[regionId],min:0,max:1},
     {id:'serneld_raid',handlerId:'nightRaid',regionIds:[regionId],min:0,max:1}
    ],
    needs:[{id:need,min:0,max:100,initial:80,perTick:0,threshold:60},{id:memorial,min:0,max:100,initial:100,perTick:0,threshold:60}],
    profiles:[{id:'starter-vendor-01',regionId,roleId:null,tags:['vendor',need,memorial],needWeights:{[need]:1,[memorial]:1}}],
    relationPolicies:[{id:'starter_delivery_trust',min:-20,max:20,delta:2,cooldownTicks:60}],
    requestPolicies:[{id:need+'_delivery',needKey:need,tags:[need],selector:{definitionId:'roadside_mugwort'},quantity:2,minimumQuality:40,reward:6,ttlTicks:10080,needDelta:-100,label:'길뚝쑥 납품',relationPolicyId:'starter_delivery_trust'},
     {id:memorial+'_delivery',needKey:memorial,requiredSignal:{id:'serneld_road_safe',minimum:1},tags:[memorial],selector:{definitionId:'serneld_banner'},quantity:1,minimumQuality:0,reward:20,ttlTicks:10080,needDelta:-100,label:'옛 문장 기록 기증',relationPolicyId:'starter_delivery_trust'}]
  }};
}

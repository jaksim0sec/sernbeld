import {serneldRaidHours} from './serneld-content.js';
import {migrateKaelLocation} from './world-location-migration.js';
import {hasProduced as ledgerHasProduced} from './shared-items.js';

import {createTownV14Layout,townV14BuildingAnchor,townV14BuildingCandidates} from '../world/town-v14.js';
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
// Residents of the remaining authored businesses. Existing Society contracts
// remain authoritative; occupation metadata alone does not grant services.
const additionalWorkers=[
 ['shop_01','다린','여행용품 상인','과묵하고 준비성이 좋음','여행에는 튼튼한 물건이 먼저야.','여행객의 짐과 진열품을 살피고 있어.'],
 ['shop_02','엘마','생활용품 상인','차분하고 정리정돈을 좋아함','작은 생활도구가 하루를 편하게 만들죠.','오래 쓰는 물건을 골라 진열해요.'],
 ['shop_03','루델','직물 상인','유쾌하고 색채에 밝음','오늘은 어떤 색을 찾고 있어?','새로 들어온 직물을 펼쳐 보고 있어.'],
 ['shop_04','미라','산길 잡화상','눈치가 빠르고 친화적','산으로 올라가기 전에 필요한 것을 확인해요.','산길에서 내려오는 손님을 기다리고 있어요.'],
 ['workshop_02','토린','수레 수리공','실용적이고 무뚝뚝함','바퀴가 흔들리면 축부터 보라고.','수레의 삐걱거리는 부분을 찾고 있어.'],
 ['workshop_03','벨라','가구 목공','상상력이 풍부하고 신중함','좋은 의자는 오래 앉아 봐야 알 수 있어요.','의자와 선반에 쓸 나무를 고르고 있어요.'],
 ['workshop_04','카일','건축 목수','꼼꼼하고 책임감 강함','비가 오기 전에 지붕을 점검해야지.','마을집의 낡은 들보를 살피고 있어.'],
 ['workshop_05','리사','나무 그릇 장인','온화하고 꾸준함','나뭇결마다 다른 무늬가 숨어 있답니다.','그릇의 가장자리를 다듬고 있어요.'],
 ['workshop_06','에단','도구 수리공','호기심이 많고 검소함','버리기 전에 고칠 수 있는지 봐야지.','망가진 손잡이를 새로 만들고 있어.'],
 ['workshop_07','마티','농기구 목수','성실하고 낙천적','밭일은 좋은 손잡이 하나로도 편해져.','농가에서 부탁한 도구를 살피고 있어.'],
 ['workshop_08','시아','나무 상자 제작자','정확하고 말이 빠름','상자는 모서리가 생명이에요.','시장에 보낼 상자를 준비하고 있어요.'],
 ['stall_01','니아','과일 노점상','명랑하고 사교적','시장에 온 걸 환영해요.','오늘 들어온 과일을 골라 놓고 있어요.'],
 ['stall_02','펠릭','채소 노점상','느긋하고 친절함','밭에서 막 온 채소가 가장 좋지.','농가에서 받은 채소를 정리하고 있어.'],
 ['stall_03','모린','꽃 노점상','감수성이 풍부하고 조용함','꽃마다 계절의 기억이 있죠.','광장에 어울릴 꽃을 고르고 있어요.'],
 ['stall_04','율렌','건조식품 노점상','알뜰하고 유쾌함','오래 보관할 물건을 찾는다면 잘 왔어.','습기가 차지 않도록 물건을 살펴.'],
 ['stall_05','레온','곡물 노점상','침착하고 꼼꼼함','곡물은 물기를 잘 피해야 해.','자루의 상태를 하나씩 확인하고 있어.'],
 ['stall_06','아미','직물 노점상','솔직하고 미적 감각이 좋음','이 천의 색은 햇빛에서 더 예뻐요.','손님들이 보기 쉽게 천을 정리해요.'],
 ['stall_07','소렌','생활 잡화 노점상','재치 있고 현실적임','없는 게 있으면 다음 장날 찾아봐.','작은 물건들을 분류하고 있어.'],
 ['farm_02','에린','채소 농부','성실하고 조용함','밭은 매일 조금씩 돌봐야 해요.','오늘은 어린 싹이 잘 자랐는지 보고 있어요.'],
 ['farm_03','브란','곡물 농부','근면하고 과묵함','날씨가 좋을 때 할 일을 해 둬야지.','곡물밭의 상태를 확인하는 중이야.'],
 ['farm_04','하나','과수 농부','온화하고 낙천적','나무마다 익는 때가 다르답니다.','가지를 살피며 열매를 기다리고 있어요.'],
 ['farm_05','라크','농산물 운송 담당','활동적이고 시간에 철저함','시장에 늦지 않게 출발해야 해.','수확물을 시장 쪽으로 보낼 준비를 해.']
];
function registerTownBuildings(town,residents){
 const byId=new Map(town.buildings.map(b=>[b.id,b]));
 const homes=new Set(residents.map(n=>n.homeBuildingId));
 town.approachCandidates={};
 // A locally clear frontage can be disconnected from the resident's schedule.
 town.requiredApproachLinks={home_restaurant:['restaurant','rest_starter-cook-01']};
 const place=(id,key,side=0)=>{if(!byId.has(id))throw Error('Unknown town building '+id);town.places[key]=townV14BuildingAnchor(id,side);town.approachCandidates[key]=townV14BuildingCandidates(id,side);return key};
 const original={market:['store_01',0],workshop:['smithy_01',0],northTrade:['shop_04',0],guild:['guild_01',-1.8],inn:['inn_01',2.1],restaurant:['restaurant_01',0],herbalist:['herbalist_01',0],tailor:['tailor_01',0],carpenter:['workshop_01',0],arcane:['arcane_01',0],alchemy:['alchemy_01',0],guard_gate:['guard_01',0],guard_hill:['guard_02',0],farm:['farm_01',0],upperPromenade:['guard_02',2],home:['house_m_01',0],home_smith:['house_m_03',0],home_guild:['house_s_10',0],home_inn:['house_m_02',0],home_herbalist:['house_s_02',0],home_tailor:['house_s_17',0],home_carpenter:['house_m_09',0],home_arcane:['house_m_18',0],home_alchemy:['house_m_19',0],home_farmer:['farm_01',1],home_restaurant:['house_m_14',0],home_resident:['house_s_06',0],home_guard:['house_m_08',0]};
 for(const [key,[id,side]] of Object.entries(original))place(id,key,side);
 for(const n of residents){if(!n.day.some(e=>e[1]==='rest')||!n.workplaceId)continue;const key='rest_'+n.id;place(n.workplaceId,key,2.4);n.day=n.day.map(e=>e[1]==='rest'?[e[0],key,e[2]]:e);}
 for(const [i,[workplaceId,name,title,personality,first,day]] of additionalWorkers.entries()){
   const homeBuildingId=workplaceId.startsWith('farm_')?workplaceId:'townhouse_'+String(i+1).padStart(2,'0');
   if(homes.has(homeBuildingId))throw Error('Duplicate assigned residence '+homeBuildingId);
   homes.add(homeBuildingId);
   const id='starter-worker-'+workplaceId.replace('_','-'),work=place(workplaceId,'work_'+workplaceId),homePlace=place(homeBuildingId,'home_'+homeBuildingId,homeBuildingId===workplaceId?2.4:0);
   const dawn=workplaceId.startsWith('farm_')?5:workplaceId.startsWith('shop_')?8:7;
   const end=workplaceId.startsWith('farm_')?17:workplaceId.startsWith('stall_')?18:19;
   residents.push({id,name,title,role:'folk',dialogueRole:'folk',personality,workplaceId,homeBuildingId,homePlace,placeJitter:0,day:[[0,'home','hide'],[dawn,work,'work'],[end,'home','hide']],lines:{first,day:[day],night:['오늘은 일을 마치고 집으로 돌아갑니다.']}});
 }
 // Distinct authored frontage/approach slots; no shared actor root or arbitrary teleport.
 for(const [key,id] of [['supply_pickup','herbalist_01'],['supply_market','store_01'],['supply_north','shop_04']])place(id,key,2.4);
 for(const [key,id] of [['kitchen_market','store_01'],['kitchen_north','shop_04']])place(id,key,-2.4);
 // A visiting craft worker uses a separate, validated workshop frontage.
 place('workshop_01','assist_carpenter',2.4);
 place('restaurant_01','farm_kitchen',-2.4);
 place('store_01','craft_market',-2.4);place('shop_04','craft_north',-2.4);place('farm_01','kitchen_farm',-2.4);
 for(const [k,side] of [[1,-3.6],[2,-1.2],[3,1.2]]){place('store_01','craft_market_'+k,side);place('shop_04','craft_north_'+k,side);}
 // Handoffs require both parties 1-4 m apart. Anchors are resolved one by one at boot (each must stay 1.2 m from the
 // previous), so a later slot can drift out of range. Restrict every handoff slot's candidates to a ring around the
 // partner's nominal anchor; the real-world pickup audit confirms the resolved result.
 for(const [key,center] of [['supply_pickup','herbalist_01'],['supply_market','store_01'],['supply_north','shop_04'],['kitchen_market','store_01'],['kitchen_north','shop_04'],['assist_carpenter','workshop_01'],['farm_kitchen','restaurant_01'],['kitchen_farm','farm_01'],['craft_market','store_01'],['craft_north','shop_04'],...[1,2,3].flatMap(k=>[['craft_market_'+k,'store_01'],['craft_north_'+k,'shop_04']])]){
  const c=townV14BuildingAnchor(center,0),ring=town.approachCandidates[key].filter(p=>{const d=Math.hypot(p[0]-c[0],p[1]-c[1]);return d>=1.4&&d<=3.6;});
  if(ring.length){town.approachCandidates[key]=ring;town.places[key]=ring[0];}
 }
 for(const n of town.gatherables){
  const key='gather_'+n.id,[x,z]=n.position,candidates=[];
  for(const r of [.65,1.25,1.85])for(let k=0;k<8;k++){const a=k*Math.PI/4;candidates.push([x+Math.cos(a)*r,z+Math.sin(a)*r]);}
  town.places[key]=candidates[0];town.approachCandidates[key]=candidates;
 }
 const purpose={guild:'모험가 등록·의뢰',inn:'숙박·휴식',restaurant:'식사 제공',store:'잡화 거래',tailor:'재봉·직물',townhouse:'상가형 주거',shop:'소매 상점',herbalist:'약초 수집·건조',alchemy:'연금술 연구',arcane:'마법 연구',smithy:'장비 거래·대장간',workshop:'목공·수리',guard:'경비·순찰',house_s:'개인 주택',house_m:'개인 주택',farm:'농업·농가',barn:'농산물·도구 보관',stall:'시장 노점'};
 const annex={'guard_02':'guard_01','barn_01':'farm_01','barn_02':'farm_01','barn_03':'farm_02','barn_04':'farm_03','barn_05':'farm_04','barn_06':'farm_05'};
 town.buildings=town.buildings.map(b=>{
   const workers=residents.filter(n=>n.workplaceId===(annex[b.id]??b.id));
   const occupants=residents.filter(n=>n.homeBuildingId===b.id);
   return {...b,purpose:workers.length&&['shop','workshop','stall'].includes(b.type)?workers[0].title:purpose[b.type],workerIds:workers.map(n=>n.id),residentIds:occupants.map(n=>n.id),annexOf:annex[b.id]??null,entryPolicy:['house_s','house_m','townhouse','barn','farm'].includes(b.type)?'private':'exterior-only',serviceStatus:['guild','inn','store','smithy'].includes(b.type)?'existing-service':['restaurant','herbalist'].includes(b.type)?'provisional-service':workers.length?'activity-only':'no-public-service',...(workers.length&&!['guild','inn','store','smithy','restaurant','herbalist'].includes(b.type)?{serviceReason:'No registered public transaction or production contract; resident activity only.'}:{})};
 });
 return residents;
}
// NPC-004/T4 occupation production table. Every row is one real worker: input bought from the central
// merchant ledger -> existing scheduler `produce` -> output listed at the worker's own shop/workshop/stall.
// Rows only register policies; no item, silver or recipe exists outside the shared ledger. `slot` selects a
// distinct merchant-frontage pickup anchor so simultaneous visitors do not share one point.
const craftRows=[
 ['starter-tailor-01','tailor','wool','starter_woven_cloth',6],
 ['starter-alchemy-01','alchemy','roadside_mugwort','starter_dried_mugwort',6],
 ['starter-worker-workshop-06','work_workshop_06','river_pebble','starter_polishing_stone',6],
 ['starter-worker-shop-01','work_shop_01','wool','starter_travel_blanket',7],
 ['starter-worker-shop-02','work_shop_02','round_clover','starter_clover_tea',4],
 ['starter-worker-shop-03','work_shop_03','seashell','starter_shell_buttons',6],
 ['starter-worker-shop-04','work_shop_04','salt_star_herb','starter_salt_sachet',12],
 ['starter-worker-workshop-02','work_workshop_02','river_pebble','starter_wheel_chock',5],
 ['starter-worker-workshop-03','work_workshop_03','sunpetal','starter_scent_cushion',7],
 ['starter-worker-workshop-05','work_workshop_05','seashell','starter_inlay_bowl',8],
 ['starter-worker-workshop-07','work_workshop_07','roadside_mugwort','starter_grip_wrap',8],
 ['starter-worker-workshop-08','work_workshop_08','wool','starter_packing_wool',5],
 ['starter-worker-stall-01','work_stall_01','sunpetal','starter_petal_preserve',5],
 ['starter-worker-stall-02','work_stall_02','field_herb','starter_herb_bundle',4],
 ['starter-worker-stall-03','work_stall_03','wind_blossom','starter_flower_posy',4],
 ['starter-worker-stall-04','work_stall_04','wave_cap_mushroom','starter_dried_wave_cap',10],
 ['starter-worker-stall-05','work_stall_05','round_clover','starter_fodder_cake',4],
 ['starter-worker-stall-06','work_stall_06','wind_blossom','starter_flower_dye',5]
];
export const STARTER_CRAFT_JOBS=Object.freeze(craftRows.map(([id,place,input,output,price],i)=>Object.freeze({id,place,input,output,price,slot:i%4})));
// Public-shop lookup for the Society: resident id -> the place where that resident's own offers are open.
export const STARTER_PRODUCTION_PLACES=Object.freeze({...Object.fromEntries(STARTER_CRAFT_JOBS.map(c=>[c.id,c.place])),'starter-farmer-01':'farm'});
// Display names used only by authored dialogue; the shared item definitions remain the authority (tests compare them).
export const STARTER_GOODS_NAMES=Object.freeze({starter_woven_cloth:'직조 천',starter_dried_mugwort:'말린 길뚝쑥',starter_polishing_stone:'연마석',starter_travel_blanket:'여행용 담요',starter_clover_tea:'토끼풀 차',starter_shell_buttons:'조개 단추',starter_salt_sachet:'소금별초 약주머니',starter_wheel_chock:'바퀴 쐐기돌',starter_scent_cushion:'향 방석',starter_inlay_bowl:'자개 그릇',starter_grip_wrap:'쑥 기름 손잡이 감개',starter_packing_wool:'포장솜',starter_petal_preserve:'꽃잎 절임',starter_herb_bundle:'약초 다발',starter_flower_posy:'꽃다발',starter_dried_wave_cap:'말린 물결갓버섯',starter_fodder_cake:'사료 덩이',starter_flower_dye:'꽃 염료'});
export const STARTER_INPUT_NAMES=Object.freeze({wool:'양털',river_pebble:'물결 조약돌',roadside_mugwort:'길뚝쑥',round_clover:'둥근토끼풀',seashell:'조개껍데기',salt_star_herb:'소금별초',sunpetal:'햇살꽃',field_herb:'들판 약초',wind_blossom:'바람꽃',wave_cap_mushroom:'물결갓버섯'});
const craftSlotKey=(base,c)=>c?.slot?base+'_'+c.slot:base;
export const STARTER_LAYOUT_ID = 'starter-v1';
export const STARTER_MUGWORT_RESPAWN_MS=600000;
export const isStarterMugwort=id=>/^starter-mugwort-[012]$/.test(id);
export const isStarterFarmCrop=id=>/^starter-farm-mushroom-[01]$/.test(id);
export const isStarterLogicalGather=id=>isStarterMugwort(id)||isStarterFarmCrop(id);
const FARM_RESPAWN_MS=900000;
const starterGatherEpoch=1000000000000;
// CLOCK_RATE=60: one logical minute equals one real second at normal speed.
export function starterGatherNow(tick){
 const now=starterGatherEpoch+tick*1000;
 if(!Number.isSafeInteger(tick)||tick<0||!Number.isSafeInteger(now))throw Error('Invalid starter gather tick');
 return now;
}
// Only the three authored garden nodes change clock domain. Preserve any
// remaining old real-time cooldown and every unrelated picked key.
export function stageStarterGatherClock(data,tick,wallNow){
 if(data.starterGatherClockV1===true)return data;
 if(!Number.isSafeInteger(wallNow)||wallNow<1)throw Error('Invalid gather migration time');
 const now=starterGatherNow(tick),picked={...data.picked};
 for(const id of Object.keys(picked))if(isStarterMugwort(id)){
  const t=picked[id];
  if(!Number.isSafeInteger(t)||t<1)continue;
  const elapsed=Math.max(0,wallNow-t);
  if(elapsed>STARTER_MUGWORT_RESPAWN_MS)delete picked[id];else picked[id]=now-elapsed;
 }
 return {...data,picked,starterGatherClockV1:true};
}
export function createStarterRegion(terrain) {
  // The continent survives retirement of the Kael scene and its authored structures.
  const {sun,baseHeight,coast,tiers,beaches,rivers,flowers,islets,farIslands}=terrain;
  const roads=terrain.roads.filter(road=>!['field_windmill','north_gazebo','ne_shrine'].includes(road.id));
  const landmarks=terrain.landmarks.filter(landmark=>landmark.kind==='great_tree');
  const retainedWaypoints=terrain.waypoints.filter(waypoint=>waypoint.name!=='카엘 항구'&&waypoint.name!=='공중 회랑'&&waypoint.name!=='침묵의 수도원');
  const retainedTeleports=terrain.teleports.filter(point=>point.name==='에테르 들판'||point.name==='남쪽 해변'||point.name==='섬 전경');

  const townV14=createTownV14Layout();const residents=registerTownBuildings(townV14,townResidents());const spawn={x:townV14.spawn[0],z:townV14.spawn[1],lookAt:townV14.lookAt};
  return {
    id:'sernbeld-starter', layoutId:STARTER_LAYOUT_ID,
    name:'세른벨드', subtitle:'새로운 시작',
    sun,baseHeight,coast,tiers,beaches,rivers,roads,flowers,islets,farIslands,landmarks,
    pads:[{id:'starter_clearing',h:12,surface:'natural',preserveHeight:true,poly:[[-45,-45],[45,-45],[45,45],[-45,45]]}],
    // The clearing excludes trees/rocks and bounds the temporary navigation grid.
    navigationBounds:townV14.bounds,
    terraces:[],stairs:[],buildings:[],skylineBuildings:[],piers:[],
    townV14,placements:[],residents,
    gatherables:townV14.gatherables.map(n=>({id:n.id,type:isStarterFarmCrop(n.id)?'wave_cap_mushroom':'roadside_mugwort',x:n.position[0],z:n.position[1]})),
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
export function createStarterLivingContent(regionId,{managedResidents=false,logistics=false}={}){
  const need='starter_mugwort_supply',memorial='serneld_memorial';
  const content={societyHandlers:{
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
  return managedResidents?withStarterManagedResidents(content,regionId,logistics):content;
}

 // Production enables managed residents explicitly; historical fixture callers retain the original policy.
 // Keep authored identity stable instead of assigning temperament by array order.
const starterTemperament={
 'starter-vendor-01':[1.35,.85], 'starter-smith-01':[1.45,.8],
 'starter-guild-01':[1.4,.95], 'starter-inn-01':[1.15,1.15],
 'starter-herbalist-01':[1.1,1.25], 'starter-tailor-01':[1.25,1.15],
 'starter-carpenter-01':[1.4,.85], 'starter-arcane-01':[1.55,.7],
 'starter-alchemy-01':[1.25,1.05], 'starter-guard-01':[1.5,.85],
 'starter-farmer-01':[1.3,1], 'starter-cook-01':[1.25,1.1],
 'starter-resident-01':[.85,1.3],
 'starter-worker-shop-01':[1.45,.75], 'starter-worker-shop-02':[.85,1.35],
 'starter-worker-shop-03':[1.1,1.15], 'starter-worker-shop-04':[1.25,1],
 'starter-worker-workshop-02':[1.4,.85], 'starter-worker-workshop-03':[1.05,1.3],
 'starter-worker-workshop-04':[1.5,.8], 'starter-worker-workshop-05':[1.1,1.2],
 'starter-worker-workshop-06':[1.25,1.05], 'starter-worker-workshop-07':[1.35,.95],
 'starter-worker-workshop-08':[1.45,.9], 'starter-worker-stall-01':[1.15,1.15],
 'starter-worker-stall-02':[.8,1.4], 'starter-worker-stall-03':[1,1.25],
 'starter-worker-stall-04':[1.2,1.05], 'starter-worker-stall-05':[1.4,.9],
 'starter-worker-stall-06':[1.1,1.2], 'starter-worker-stall-07':[1.25,1],
 'starter-worker-farm-02':[1.35,1], 'starter-worker-farm-03':[1.5,.85],
 'starter-worker-farm-04':[.95,1.35], 'starter-worker-farm-05':[1.45,.9]
};
function starterOccupation(n){
 const b=n.workplaceId??'';
 if(b==='farm_05')return 'transport';
 if(b.startsWith('farm_'))return 'farm';
 if(b.startsWith('shop_')||b.startsWith('stall_')||b==='store_01')return 'trade';
 if(b.startsWith('workshop_')||b.startsWith('smithy_')||b.startsWith('tailor_'))return 'craft';
 if(b.startsWith('arcane_')||b.startsWith('alchemy_')||b.startsWith('herbalist_'))return 'research';
 if(b.startsWith('guard_'))return 'guard';
 if(b.startsWith('guild_')||b.startsWith('inn_')||b.startsWith('restaurant_'))return 'service';
 return 'commons';
}
function withStarterManagedResidents(content,regionId,logistics){
 const town=createTownV14Layout(),residents=registerTownBuildings(town,townResidents());
 const byId=new Map(residents.map(n=>[n.id,n]));
 if(residents.length!==35||Object.keys(starterTemperament).length!==35||residents.some(n=>!starterTemperament[n.id]))throw Error('Starter temperament coverage mismatch');
 const oldProfiles=new Map(content.definitions.profiles.map(p=>[p.id,p]));
 const duty='starter_duty',fatigue='starter_fatigue';
 const groups=[...new Set(residents.map(starterOccupation))];
 const merchant='starter-vendor-01',owner='npc:'+merchant,item='roadside_mugwort',restock='starter_restock_mugwort',offerPolicy='starter:restock_mugwort';
 const supplier='starter-herbalist-01',carrier='starter-worker-farm-05',harvest='starter_harvest_mugwort',handoff='starter_cargo_handoff',wait='starter_cargo_wait',transferPolicy='starter:mugwort_handoff';
 const herbRetail='starter_herbalist_retail',herbOffer='starter:herbalist_retail',brief='starter_supply_brief';
 const cook='starter-cook-01',food='wave_cap_mushroom',kitchenNeed='starter_kitchen_supply',provision='starter_kitchen_provision',prepare='starter_kitchen_prepare',foodTransfer='starter:kitchen_provision',foodUse='starter:kitchen_prepare';
 const meal='starter_mushroom_stew',mealRecipe='starter:mushroom_stew',mealOffer='starter:kitchen_menu',menu='starter_kitchen_menu',mealPrice=8,procure='starter_kitchen_purchase',marketPolicy='starter:kitchen_purchase',cooperation='starter_cooperation';
 const farmer='starter-farmer-01',farmHarvest='starter_farm_harvest',farmDelivery='starter_farm_delivery',farmPolicy='starter:farm_provision',farmSite='farm_kitchen';
 const craftJobs=STARTER_CRAFT_JOBS,craftById=new Map(craftJobs.map(c=>[c.id,c]));
 const farmGoods={id:farmer,place:'farm',output:food,price:4};
 const goodsFor=id=>id===farmer?[farmGoods]:craftById.has(id)?[craftById.get(id)]:[];
 const productionIds=['starter_goods_list','starter_craft_produce','starter_craft_supply','starter_craft_bootstrap','starter_farm_paid'];
 const productOffer='starter:occupation_offer',craftMarket='starter:occupation_purchase',craftGrant='starter:occupation_first_supply',farmMarket='starter:farm_paid';
 const recipeId=c=>'starter:craft:'+c.output;
 const kitchenPlace=place=>place==='market'?'kitchen_market':place==='northTrade'?'kitchen_north':null;
 const carpenter='starter-carpenter-01',assistant='starter-worker-workshop-03',joint='starter_joint_carpentry',jointPlace='assist_carpenter',jointDuration=8;
 const actor=id=>'npc:'+id,work=(id,at,signals)=>scheduled(byId.get(id),at,signals)[2]==='work';
 const quantity=(items,id,definition=item)=>items.holdingsFor(actor(id)).filter(x=>x.record.definitionId===definition&&x.record.recordType==='lot'&&['inventory','storage'].includes(x.holding.location.kind)).reduce((n,x)=>n+x.record.quantity,0);
 const batch=2;
 const ownedCount=(data,id,definition)=>{const e=data.itemEconomy,owned=new Set(e.holdings.filter(h=>h.ownerId===actor(id)&&h.location?.holderId===h.ownerId&&['inventory','storage'].includes(h.location.kind)).map(h=>h.itemRecordId));return e.records.filter(r=>owned.has(r.id)&&r.definitionId===definition&&r.recordType==='lot').reduce((a,r)=>a+r.quantity,0)};
 const hasProduced=(data,id,recipe)=>ledgerHasProduced(data.itemEconomy,actor(id),recipe);
 const peerWorking=(data,id,place)=>{const n=data.npcStates?.[id],j=data.livingWorld?.scheduler?.find(j=>j.npcId===id&&j.id===n?.currentAction?.id);return j?.status==='running'&&!j.plan?.route&&j.plan?.activity==='work'&&j.plan?.placeId===place};
 // Stationary between or during jobs (not on a route). Requiring a running 'work' job here deadlocked: the merchant's
 // 26-tick cycle always landed on the visitor's decision tick, so the grant never fired.
 const standing=(data,id)=>{const j=data.livingWorld?.scheduler?.find(j=>j.npcId===id);return !!data.npcStates?.[id]?.logicalPosition&&!j?.plan?.route;};
 const craftSites=(id,at,signals)=>{const market=scheduled(byId.get(merchant),at,signals),c=craftById.get(id),to=market[1]==='market'?craftSlotKey('craft_market',c):market[1]==='northTrade'?craftSlotKey('craft_north',c):null;return to&&market[2]==='work'&&work(id,at,signals)?{from:market[1],to,recipient:id}:null};
 // A merchant pickup slot holds one visitor: wait at your own bench while another worker walks to or stands on it.
 // Occupied = another worker's job targets the slot, or another worker is standing on it between jobs (arrival tick).
 const slotTaken=(items,id,at,signals,adapters)=>{const s=craftSites(id,at,signals);return !!s&&craftJobs.some(o=>o.id!==id&&(items.destination?.(o.id)===s.to||endpoint(o.id,items.resident?.(o.id),s.to,adapters)));};
 const dropPlace=place=>place==='market'?'supply_market':place==='northTrade'?'supply_north':null;
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
 function endpoint(id,n,place,{positionFor,routeFor,metersPerTick}){
  const p=n?.logicalPosition;if(!p||!place)return false;
  if(positionFor){const to=positionFor({npcId:id,placeId:place});return !!to&&[to.x,to.y,to.z].every(Number.isFinite)&&dist(p,to)<=.02;}
  const r=routeFor?.({npcId:id,from:p,placeId:place,metersPerTick});return r?.ok===true&&Number.isFinite(r.route?.length)&&r.route.length<=.02;
 }
 function transferSites(id,at,signals){
  if(id===supplier&&work(supplier,at,signals)&&work(carrier,at,signals))return {from:'herbalist',to:'supply_pickup',recipient:carrier};
  const market=scheduled(byId.get(merchant),at,signals);
  if(id===carrier&&work(carrier,at,signals)&&market[2]==='work'&&dropPlace(market[1]))return {from:dropPlace(market[1]),to:market[1],recipient:merchant};
  return null;
 }
 function meets(id,own,other,sites,adapters){
  if(!sites||own?.region!==regionId||other?.region!==regionId||!endpoint(id,own,sites.from,adapters)||!endpoint(sites.recipient,other,sites.to,adapters))return false;
  const a=own.logicalPosition,b=other.logicalPosition,d=dist(a,b);
  return d>=1&&d<=4&&adapters.canHandoff?.(a,b)===true;
 }
 function jointPeer(input,{minRemaining=jointDuration,expectedJob=null}={}){
  const {npcId,npc,at,items}=input,p=items?.resident?.(carpenter);
  if(npcId!==assistant||!work(assistant,at,input.context?.regionSignals)||!work(carpenter,at,input.context?.regionSignals)||p?.region!==regionId||p.phase!=='running'||p.activity!=='work'||p.placeId!=='carpenter'||!p.jobId||expectedJob&&p.jobId!==expectedJob||!Number.isSafeInteger(p.dueTick)||p.dueTick<=at+minRemaining)return null;
  return p;
 }
 function farmRecipientReady(data){
  const n=data.npcStates?.[cook],j=data.livingWorld?.scheduler?.find(j=>j.npcId===cook&&j.id===n?.currentAction?.id);
  return j?.status==='running'&&!j.plan?.route&&j.plan?.activity==='work'&&j.plan?.placeId==='restaurant';
 }
 function farmSites(at,signals){return work(farmer,at,signals)&&work(cook,at,signals)?{from:farmSite,to:'restaurant',recipient:cook}:null;}
 function kitchenSites(at,signals){
  const market=scheduled(byId.get(merchant),at,signals),to=kitchenPlace(market[1]);
  return market[2]==='work'&&to&&work(cook,at,signals)?{from:market[1],to,recipient:cook}:null;
 }
 // Existing approved delivery and existing quoted prices only.
 function scheduled(n,at,signals={}){
  const day=n.dayVariants?.find(v=>(signals[v.signal]??0)>=v.minimum)?.day??n.day;
  let entry=day[0];for(const e of day)if(e[0]<=(at%1440)/60)entry=e;
  return entry;
 }
 function atWork(npc,placeId,{positionFor,routeFor,metersPerTick}){
  const from=npc?.logicalPosition;if(!from||!placeId)return false;
  if(positionFor){const p=positionFor({npcId:merchant,placeId});return !!p&&[p.x,p.y,p.z].every(Number.isFinite)&&Math.hypot(p.x-from.x,p.y-from.y,p.z-from.z)<=.02}
  const r=routeFor?.({npcId:merchant,from,placeId,metersPerTick});
  return r?.ok===true&&Number.isFinite(r.route?.length)&&r.route.length<=.02;
 }
 function configureItems(items,adapters={}){
  if(logistics)items.registerTransferPolicy(transferPolicy,(q,data)=>{
   const id=q.actorId.slice(4),p=q.payload,w=data.livingWorld;
   if(!Number.isSafeInteger(p.tick)||!w||!Array.isArray(p.allocations))return false;
   const sites=transferSites(id,p.tick,w.regionSignals?.[regionId]);
   if(!sites||p.recipientId!==actor(sites.recipient)||w.scheduler?.some(j=>j.npcId===sites.recipient&&j.plan?.route))return false;
   const total=p.allocations.reduce((n,a)=>n+a.quantity,0);
   if(!Number.isSafeInteger(total)||total<1||total>2||p.allocations.some(a=>data.itemEconomy.records.find(r=>r.id===a.recordId)?.definitionId!==item))return false;
   // Recheck destination capacity at commit, including concurrent player sales.
   const owned=new Set(data.itemEconomy.holdings.filter(h=>h.ownerId===p.recipientId&&h.location?.holderId===p.recipientId&&['inventory','storage'].includes(h.location.kind)).map(h=>h.itemRecordId));
   const current=data.itemEconomy.records.filter(r=>owned.has(r.id)&&r.definitionId===item&&r.recordType==='lot').reduce((n,r)=>n+r.quantity,0);
   if(current+total>batch||(id===supplier&&current>0))return false;
   if(id===supplier){
    const merchantLots=new Set(data.itemEconomy.holdings.filter(h=>h.ownerId===owner&&h.location?.holderId===owner&&['inventory','storage'].includes(h.location.kind)).map(h=>h.itemRecordId));
    if(data.itemEconomy.records.filter(r=>merchantLots.has(r.id)&&r.definitionId===item&&r.recordType==='lot').reduce((n,r)=>n+r.quantity,0)>=batch)return false;
   }
   return meets(id,data.npcStates?.[id],data.npcStates?.[sites.recipient],sites,adapters);
  });
  if(logistics){
   const localReady=(q,data,c)=>Number.isSafeInteger(q.payload.tick)&&q.actorId===actor(c.id)&&data.npcStates?.[c.id]?.region===regionId&&work(c.id,q.payload.tick,data.livingWorld?.regionSignals?.[regionId])&&endpoint(c.id,data.npcStates[c.id],c.place,adapters);
    items.registerOfferPolicy(productOffer,(q,data)=>{const p=q.payload,c=goodsFor(q.actorId.slice(4)).find(c=>c.output===p.definitionId);return !!c&&localReady(q,data,c)&&p.customerBuyPrice===c.price&&p.customerSellPrice===null&&p.minimumQuality===0&&p.stockRecordIds.length>0;});
    for(const c of craftJobs)items.registerRecipe(recipeId(c),{inputs:[{definitionId:c.input,quantity:1}],outputs:[{definitionId:c.output,quantity:1}],qualityPolicy:x=>x[0].record.quality,validate:(q,data)=>localReady(q,data,c)&&ownedCount(data,c.id,c.output)===0});
    items.registerTransferPolicy(craftGrant,(q,data)=>{const p=q.payload,id=p.recipientId?.slice(4),c=craftById.get(id),s=c&&craftSites(id,p.tick,data.livingWorld?.regionSignals?.[regionId]),e=data.itemEconomy;
     return !!c&&q.actorId===owner&&!!s&&!hasProduced(data,id,recipeId(c))&&ownedCount(data,id,c.input)===0&&ownedCount(data,id,c.output)===0&&p.allocations?.length===1&&p.allocations[0].quantity===1&&e.records.some(r=>r.id===p.allocations[0].recordId&&r.definitionId===c.input)&&e.offers.some(o=>o.merchantId===owner&&o.definitionId===c.input&&o.stockRecordIds.includes(p.allocations[0].recordId))&&standing(data,id)&&meets(merchant,data.npcStates[merchant],data.npcStates[id],s,adapters);
    });
    items.registerMarketPolicy(craftMarket,(q,data)=>{const c=craftById.get(q.actorId.slice(4)),p=q.payload,a=p.allocations?.[0],s=c&&craftSites(c.id,p.tick,data.livingWorld?.regionSignals?.[regionId]);return !!c&&!!s&&p.allocations?.length===1&&a.quantity===1&&a.merchantId===owner&&data.itemEconomy.records.some(r=>r.id===a.recordId&&r.definitionId===c.input)&&ownedCount(data,c.id,c.input)===0&&ownedCount(data,c.id,c.output)===0&&peerWorking(data,merchant,s.from)&&meets(c.id,data.npcStates[c.id],data.npcStates[merchant],{from:s.to,to:s.from,recipient:merchant},adapters);});
    items.registerMarketPolicy(farmMarket,(q,data)=>{const p=q.payload,a=p.allocations?.[0];return q.actorId===actor(cook)&&p.allocations?.length===1&&a.merchantId===actor(farmer)&&a.quantity===1&&data.itemEconomy.records.some(r=>r.id===a.recordId&&r.definitionId===food)&&ownedCount(data,cook,food)===0&&ownedCount(data,cook,meal)===0&&work(cook,p.tick,data.livingWorld?.regionSignals?.[regionId])&&work(farmer,p.tick,data.livingWorld?.regionSignals?.[regionId])&&peerWorking(data,farmer,'farm')&&meets(cook,data.npcStates[cook],data.npcStates[farmer],{from:'kitchen_farm',to:'farm',recipient:farmer},adapters);});
    items.registerOfferPolicy(herbOffer,(q,data)=>{
    const p=q.payload,e=data.itemEconomy,n=data.npcStates?.[supplier],at=p.tick;
    if(q.actorId!==actor(supplier)||p.definitionId!==item||!Number.isSafeInteger(at)||!e||n?.region!==regionId||!work(supplier,at,data.livingWorld?.regionSignals?.[regionId])||!endpoint(supplier,n,'herbalist',adapters))return false;
    const source=e.offers.find(o=>o.merchantId===owner&&o.definitionId===item);
    if(source?.customerBuyPrice==null||p.customerBuyPrice!==source.customerBuyPrice||p.customerSellPrice!==null||p.minimumQuality!==(source.minimumQuality??0))return false;
    const owned=new Set(e.holdings.filter(h=>h.ownerId===owner&&h.location?.holderId===owner&&['inventory','storage'].includes(h.location.kind)).map(h=>h.itemRecordId));
    const count=e.records.filter(r=>owned.has(r.id)&&r.definitionId===item&&r.recordType==='lot').reduce((sum,r)=>sum+r.quantity,0);
    return count>=batch&&p.stockRecordIds.length>0&&p.stockRecordIds.every(id=>e.records.some(r=>r.id===id&&r.definitionId===item&&r.recordType==='lot'&&r.quality>=p.minimumQuality));
   });
   items.registerTransferPolicy(farmPolicy,(q,data)=>{
    const p=q.payload,w=data.livingWorld,e=data.itemEconomy;
    if(q.actorId!==actor(farmer)||p.recipientId!==actor(cook)||!Number.isSafeInteger(p.tick)||!w||!e||p.allocations?.length!==1||p.allocations[0].quantity!==1)return false;
    const sites=farmSites(p.tick,w.regionSignals?.[regionId]);
    if(!sites||!farmRecipientReady(data)||!e.records.some(r=>r.id===p.allocations[0].recordId&&r.definitionId===food&&r.recordType==='lot'))return false;
    const owned=new Set(e.holdings.filter(h=>h.ownerId===actor(cook)&&h.location?.holderId===h.ownerId&&['inventory','storage'].includes(h.location.kind)).map(h=>h.itemRecordId));
    return !hasProduced(data,cook,mealRecipe)&&!e.records.some(r=>owned.has(r.id)&&[food,meal].includes(r.definitionId))&&meets(farmer,data.npcStates?.[farmer],data.npcStates?.[cook],sites,adapters);
   });
   items.registerTransferPolicy(foodTransfer,(q,data)=>{
    const p=q.payload,w=data.livingWorld;
    if(q.actorId!==owner||p.recipientId!==actor(cook)||!Number.isSafeInteger(p.tick)||!w||!Array.isArray(p.allocations)||p.allocations.length!==1||p.allocations[0].quantity!==1)return false;
    const sites=kitchenSites(p.tick,w.regionSignals?.[regionId]),recordId=p.allocations[0].recordId,e=data.itemEconomy;
    if(!sites||w.scheduler?.some(j=>j.npcId===cook&&j.plan?.route)||!e.records.some(r=>r.id===recordId&&r.definitionId===food&&r.recordType==='lot')||
       !e.offers.some(o=>o.merchantId===owner&&o.definitionId===food&&o.stockRecordIds.includes(recordId)))return false;
    const owned=new Set(e.holdings.filter(h=>h.ownerId===actor(cook)&&h.location?.holderId===h.ownerId&&['inventory','storage'].includes(h.location.kind)).map(h=>h.itemRecordId));
    // One provisional bootstrap ingredient; subsequent service revenue pays
    // the supplier through ordinary reserved market purchases.
    if(ledgerHasProduced(e,actor(cook),mealRecipe))return false;
    return !e.records.some(r=>owned.has(r.id)&&[food,meal].includes(r.definitionId))&&meets(merchant,data.npcStates?.[merchant],data.npcStates?.[cook],sites,adapters);
   });
   items.registerMarketPolicy(marketPolicy,(q,data)=>{
    const p=q.payload,w=data.livingWorld;
    if(q.actorId!==actor(cook)||!w||!Number.isSafeInteger(p.tick)||!Array.isArray(p.allocations)||p.allocations.length!==1)return false;
    const allocation=p.allocations[0],e=data.itemEconomy,sites=kitchenSites(p.tick,w.regionSignals?.[regionId]);
    if(!sites||allocation.merchantId!==owner||allocation.quantity!==1||!e.records.some(r=>r.id===allocation.recordId&&r.definitionId===food)||
      w.scheduler?.some(j=>j.npcId===merchant&&j.plan?.route))return false;
    const owned=new Set(e.holdings.filter(h=>h.ownerId===actor(cook)&&h.location?.holderId===h.ownerId&&['inventory','storage'].includes(h.location.kind)).map(h=>h.itemRecordId));
    if(e.records.some(r=>owned.has(r.id)&&[food,meal].includes(r.definitionId)))return false;
    return meets(cook,data.npcStates?.[cook],data.npcStates?.[merchant],{from:sites.to,to:sites.from,recipient:merchant},adapters);
   });
   // Retain the former consume policy for already-running legacy saves.
   const kitchenReady=(q,data)=>{
    const n=data.npcStates?.[cook],at=q.payload.tick;
    return q.actorId===actor(cook)&&Number.isSafeInteger(at)&&n?.region===regionId&&work(cook,at,data.livingWorld?.regionSignals?.[regionId])&&endpoint(cook,n,'restaurant',adapters);
   };
   items.registerRecipe(mealRecipe,{inputs:[{definitionId:food,quantity:1}],outputs:[{definitionId:meal,quantity:1}],
    qualityPolicy:inputs=>inputs[0].record.quality,validate(q,data){
     if(!kitchenReady(q,data))return false;
     const e=data.itemEconomy,owned=new Set(e.holdings.filter(h=>h.ownerId===actor(cook)&&h.location?.holderId===h.ownerId&&['inventory','storage'].includes(h.location.kind)).map(h=>h.itemRecordId));
     return !e.records.some(r=>owned.has(r.id)&&r.definitionId===meal);
    }});
   items.registerOfferPolicy(mealOffer,(q,data)=>{
    const p=q.payload,prior=p.expected;
    return kitchenReady(q,data)&&p.definitionId===meal&&p.customerBuyPrice===mealPrice&&p.customerSellPrice===null&&(p.minimumQuality??0)===0&&
     (!prior||prior.merchantId===actor(cook)&&prior.definitionId===meal&&prior.stockRecordIds.every(id=>p.stockRecordIds.includes(id)))&&p.stockRecordIds.length===1;
   });
   items.registerConsumptionPolicy(foodUse,{input:{definitionId:food,quantity:1},effect:{needId:kitchenNeed,delta:-100,min:0,max:100},validate(q,data){
    const n=data.npcStates?.[cook],at=q.payload.tick;
    return q.actorId===actor(cook)&&Number.isSafeInteger(at)&&n?.region===regionId&&work(cook,at,data.livingWorld?.regionSignals?.[regionId])&&n.needs?.[kitchenNeed]>=60&&endpoint(cook,n,'restaurant',adapters);
   }});
  }
  items.registerOfferPolicy(offerPolicy,(q,data)=>{
   const p=q.payload,prior=p.expected,n=data.npcStates?.[merchant];
   if(q.actorId!==owner||p.definitionId!==item||!prior||prior.merchantId!==owner||prior.definitionId!==item||prior.customerBuyPrice===null||
      p.customerBuyPrice!==prior.customerBuyPrice||p.customerSellPrice!==prior.customerSellPrice||p.minimumQuality!==(prior.minimumQuality??0)||
      !prior.stockRecordIds.every(id=>p.stockRecordIds.includes(id))||p.stockRecordIds.length<=prior.stockRecordIds.length||!Number.isSafeInteger(p.tick))return false;
   const e=scheduled(byId.get(merchant),p.tick,data.livingWorld?.regionSignals?.[regionId]);
   return n?.region===regionId&&e[2]==='work'&&['market','northTrade'].includes(e[1])&&atWork(n,e[1],adapters);
  });
 }
 // T5 uses the existing world-society registry and only locally observed facts.
 const guard='starter-guard-01',stockEvent='starter_stock_shortage',raidEvent='starter_night_warning',residentTag='starter_resident';
 const stationary=(data,id,places=null)=>{
  const n=data.npcStates?.[id],j=data.livingWorld?.scheduler?.find(j=>j.npcId===id&&j.id===n?.currentAction?.id);
  return n?.region===regionId&&n.logicalPosition&&[n.logicalPosition.x,n.logicalPosition.y,n.logicalPosition.z].every(Number.isFinite)&&j&&!j.plan?.route&&(!places||places.includes(j.plan.placeId))?n:null;
 };
 const inRegion=(data,ids)=>ids.filter(id=>data.npcStates?.[id]?.region===regionId);
 const societyHandlers={...content.societyHandlers,
  starterStock({data,items,at}){
   const count=quantity(items,merchant);
   if(count>=batch)return [];
   const affected=inRegion(data,[merchant,supplier,carrier]);
   const observers=stationary(data,merchant,['market','northTrade'])&&work(merchant,at,data.livingWorld?.regionSignals?.[regionId])?{[merchant]:['missing']}: {};
   return [{key:'mugwort',intensity:batch-count,affectedNpcIds:affected,subjectRefs:[item],facts:{missing:batch-count},observations:observers}];
  },
  starterRaid({data,at}){
   if(!content.societyHandlers.nightRaid({data,at}))return [];
   const affected=inRegion(data,[guard,merchant,carrier]),observations=stationary(data,guard,['guard_gate','guard_hill','rest_'+guard])?{[guard]:['warning']}: {};
   return [{key:'night',intensity:1,affectedNpcIds:affected,subjectRefs:['serneld_raid'],facts:{warning:'야간 통행 주의'},observations}];
  },
  starterShare({data,request,source}){
   const a=stationary(data,request.fromId),b=stationary(data,request.toId);
   const trust=a?.relationships?.[request.toId]?.affinity??0;
   return a&&b&&dist(a.logicalPosition,b.logicalPosition)<=4?Math.min(source.confidence,trust>=1?.95:.85):0;
  }
 };
 const eventTypes=[{id:stockEvent,regionIds:[regionId],evaluateHandlerId:'starterStock',propagationHandlerId:'starterShare',minIntensity:0,maxIntensity:2,factKeys:['missing']},{id:raidEvent,regionIds:[regionId],evaluateHandlerId:'starterRaid',propagationHandlerId:'starterShare',minIntensity:0,maxIntensity:1,factKeys:['warning']}];
 // Authored individual greetings become actual named graph topics (not synthetic biography).
 // Producing residents gain two more branches that only describe real, registered mechanics: what the
 // worker makes and which material they actually buy from the central merchant ledger.
 const talkFor=n=>{
  const c=craftById.get(n.id);
  if(c)return {make:STARTER_GOODS_NAMES[c.output]+', 이게 제가 만드는 물건이에요. 다 만들면 이곳 가게에 내놓아요.',need:STARTER_INPUT_NAMES[c.input]+', 이 재료가 필요해요. 오르빈 상점에 있으면 사 와서 작업하죠. 상점에 팔아 주는 분이 있으면 일이 이어져요.'};
  if(n.id===farmer)return {make:'물결갓버섯, 밭에서 직접 거둬요. 잘 자란 건 이곳에서 팔기도 하고 식당으로 보내기도 해요.',need:'따로 사 오는 건 없어요. 밭과 날씨가 재료죠.'};
  return null;
 };
 const named=residents.map(n=>{
  const talk=talkFor(n);
  return {id:'starter.named.'+n.id,version:1,source:'named',topicId:'starter.personal.'+n.id,label:n.title+' 이야기',priority:10,eligibility:{npcIds:[n.id],regionIds:[regionId],conditions:[]},slots:[{id:'npc',kind:'npc'},{id:'player',kind:'player'}],entryNode:'intro',memoryPolicy:'completion',cooldown:15,nodes:[
  {id:'intro',type:'speak',speakerSlot:'npc',pages:[n.lines.first],next:'choice'},
  {id:'choice',type:'choice',choices:[{id:'ask_work',label:'평소 어떤 일을 해요?',conditions:[],nextNode:'work'},...(talk?[{id:'ask_goods',label:'무엇을 만들어 파세요?',conditions:[],nextNode:'goods'},{id:'ask_supply',label:'필요한 재료가 있나요?',conditions:[],nextNode:'supply'}]:[]),{id:'leave',label:'다른 이야기로',conditions:[],nextNode:'end'}]},
  {id:'work',type:'speak',speakerSlot:'npc',pages:[n.lines.day[0]],next:'end'},
  ...(talk?[{id:'goods',type:'speak',speakerSlot:'npc',pages:[talk.make],next:'end'},{id:'supply',type:'speak',speakerSlot:'npc',pages:[talk.need],next:'end'}]:[]),
  {id:'end',type:'end',mode:'topicHub'}]};});
 const eventTopic=(type,key,label,line)=>({id:'starter.personal.'+type,version:1,source:'event',topicId:'starter.topic.'+type,label,priority:50,eligibility:{regionIds:[regionId],conditions:[]},slots:[{id:'npc',kind:'npc'},{id:'player',kind:'player'}],eventBinding:{typeId:type,factRefs:[{alias:key,slotId:'npc',factKey:key}]},entryNode:'intro',memoryPolicy:'completion',nodes:[{id:'intro',type:'speak',speakerSlot:'npc',pages:[line],next:'end'},{id:'end',type:'end',mode:'topicHub'}]});
 const eventGroup=(type,key,tag,line,reply)=>({id:'starter.group.'+type,topic:'starter.topic.'+type,regionIds:[regionId],slots:[{id:'source',tags:[tag]},{id:'target',tags:[residentTag]}],eventTypeId:type,factRefs:[{key,slotId:'source',factKey:key}],turns:[{slotId:'source',text:line,duration:5},{slotId:'target',text:reply,duration:4}],participationIds:['starter.share.'+type]});
 const roleGroup=(id,tags,lines)=>({id:'starter.group.'+id,topic:'starter.'+id,regionIds:[regionId],slots:tags.map((tag,i)=>({id:'p'+i,tags:['starter_'+tag]})),turns:lines.map((text,i)=>({slotId:'p'+i,text,duration:4}))});
 const ordinary=[
  ...[["craft_trade",["craft","trade"],["물건을 맡길 때 용도를 알려 주면 작업이 수월하죠.","손님에게도 용도에 맞는 물건인지 먼저 확인해야겠어요."]],["inn_kitchen",["identity_inn","identity_cook"],["손님이 쉬고 싶어 하는지, 식사가 필요한지 먼저 물어보는 게 좋겠어요.","준비된 메뉴가 있는지 확인하고 안내할게요."]],["farm_market",["farm","transport","trade"],["수확물은 상태를 살핀 다음 옮겨야 해요.","짐을 받기 전에 수량과 갈 길을 확인할게.","시장에 닿으면 재고부터 다시 살펴야죠."]],["road_care",["identity_guild","identity_guard"],["길을 떠나는 사람에게 어디로 가는지 확인해요.","경비 안내가 바뀌면 출발 전에 살펴보는 게 좋겠어."]],["community_supply",["farm","transport","trade","identity_cook"],["먹을 재료는 잘 살펴서 보내야죠.","받은 짐은 잃어버리지 않게 확인할게.","가격과 재고도 맞춰 봐야겠네요.","주방에 도착한 재료만 쓸 수 있으니까요."]]].map(([id,tags,lines])=>roleGroup(id,tags,lines)),
  {id:'starter.group.trade',topic:'starter.trade',regionIds:[regionId],slots:[{id:'a',tags:['starter_trade']},{id:'b',tags:['starter_transport']}],turns:[{slotId:'a',text:'시장에 짐이 들어오면 먼저 재고부터 확인해야죠.',duration:4},{slotId:'b',text:'통로가 비어 있으면 옮기기 편해요.',duration:4}]},
  ...[2,3,4].map(size=>({id:'starter.group.neighbours.'+size,topic:'starter.neighbours',regionIds:[regionId],slots:Array.from({length:size},(_,i)=>({id:'n'+i,tags:[residentTag]})),turns:['오늘도 각자 맡은 일이 있겠죠.','일이 끝나면 광장에서 쉬어도 좋겠어요.','길이 좁은 곳에선 서로 비켜 줘요.','그럼 나중에 또 봐요.'].slice(0,size).map((text,i)=>({slotId:'n'+i,text,duration:4}))}))
 ];
 const socialDefs={eventTypes,conversationTemplates:[...named,eventTopic(stockEvent,'missing','약초 재고','길뚝쑥이 {missing}개 부족해요.'),eventTopic(raidEvent,'warning','야간 통행','오늘의 경비 안내는 {warning}예요.'),eventGroup(stockEvent,'missing','starter_stock_witness','길뚝쑥이 {missing}개 부족하네요.','재고가 들어올 때 확인해 볼게요.'),eventGroup(raidEvent,'warning','starter_raid_witness','경비 안내: {warning}.','알려 줘서 고마워요.'),...ordinary],
  relationPolicies:[...content.definitions.relationPolicies,{id:'starter_information_help',min:-20,max:20,delta:1,cooldownTicks:60},{id:cooperation,min:0,max:20,delta:1,cooldownTicks:60}],
  participationActions:[{id:'starter.share.'+stockEvent,kind:'share',sourceSlot:'source',targetSlot:'target',factKeys:['missing'],label:'재고 부족 소식을 전달하기',reply:'길뚝쑥 {missing}개가 부족하군요.',relationPolicyId:'starter_information_help'},{id:'starter.share.'+raidEvent,kind:'share',sourceSlot:'source',targetSlot:'target',factKeys:['warning'],label:'야간 안내를 전달하기',reply:'{warning}, 기억해 둘게요.',relationPolicyId:'starter_information_help'}]};
 const action=(id,handlerId,duration,needWeights,baseScore=0)=>({id,handlerId,duration,needWeights,baseScore,interruptPolicy:'pauseable'});
 const definitions={...content.definitions,...(logistics?socialDefs:{}),
  needs:[...content.definitions.needs,
   {id:duty,min:0,max:100,initial:55,perTick:.13,threshold:65},
   {id:fatigue,min:0,max:100,initial:15,perTick:.09,threshold:65},...(logistics?[{id:kitchenNeed,min:0,max:100,initial:60,perTick:.08,threshold:60}]:[])],
  actions:[action('starter_travel','starter_travel',1,{},1000),
   action('starter_rest','starter_rest',20,{[fatigue]:100}),
   action(restock,restock,2,{},200),
   ...(logistics?[action(harvest,harvest,1,{},240),action(handoff,handoff,1,{},250),action(wait,wait,2,{},180),action(provision,provision,1,{},210),action(prepare,prepare,12,{},220),action(menu,menu,1,{},225),action(procure,procure,1,{},230),action(joint,joint,jointDuration,{[duty]:100},120),action(herbRetail,herbRetail,2,{},205),action(brief,brief,1,{},260),action(farmHarvest,farmHarvest,1,{},240),action(farmDelivery,farmDelivery,1,{},250),...productionIds.map((id,i)=>action(id,id,i===1?12:1,{},235-i))]:[]),
   ...groups.map(g=>action('starter_work_'+g,'starter_work',25,{[duty]:100},35))],
  roles:groups.map(g=>({id:'starter_'+g,actionIds:[...new Set(['starter_travel','starter_rest','starter_work_'+g,...(logistics?[...productionIds,wait]:[]),...(g==='trade'?[restock,...(logistics?[provision]:[])]:[]),...(logistics&&g==='service'?[prepare,menu,procure,wait]:[]),...(logistics&&g==='craft'?[joint]:[]),...(logistics&&g==='farm'?[farmHarvest,farmDelivery]:[]),...(logistics&&g==='research'?[harvest,handoff,wait,herbRetail]:logistics&&g==='transport'?[handoff,wait,brief]:[])])],needWeights:{[duty]:1,[fatigue]:1}})),
  profiles:residents.map(n=>{
   const prior=oldProfiles.get(n.id),group=starterOccupation(n),[responsibility,recovery]=starterTemperament[n.id];
   return {...prior,id:n.id,regionId,roleId:'starter_'+group,
    tags:[...new Set([...(prior?.tags??[]),n.role,'starter_'+group,...(logistics?[residentTag,...(['starter-inn-01','starter-cook-01','starter-guild-01','starter-guard-01'].includes(n.id)?['starter_identity_'+n.id.split('-')[1]]:[]),...(n.id===merchant?['starter_stock_witness']:n.id===guard?['starter_raid_witness']:[])]:[])])],
    name:n.name,personality:n.personality,occupation:n.title,
    needWeights:{...prior?.needWeights,[duty]:responsibility,[fatigue]:recovery,...(logistics&&n.id===cook?{[kitchenNeed]:1}:{})}};
  })
 };
 // The renderer is not consulted. Use the verified route adapter once per
 // decision location, without a straight-line fallback. Work is only
 // eligible after arrival; travel never applies work effects.
 function bindHandlers({routeFor,positionFor,metersPerTick,canHandoff}){
  const memo=new Map(),adapters={routeFor,positionFor,metersPerTick,canHandoff};
  function routeTo({npcId,npc,at,context},placeId,restOnly,logisticsKind=null){
   if(!npc.logicalPosition)return null;
   const from=npc.logicalPosition,key=JSON.stringify([at,placeId,from.x,from.y,from.z,!!context.resuming]);
   // A validated exact endpoint avoids a full A* request for every work/rest decision.
   if(positionFor){
    const p=positionFor({npcId,placeId});
    if(!p||![p.x,p.y,p.z].every(Number.isFinite))return null;
    if(Math.hypot(p.x-from.x,p.y-from.y,p.z-from.z)<=.02)return {placeId,restOnly,logisticsKind,arrived:true};
   }
   let record=memo.get(npcId);
   if(record?.key!==key||!record.route?.ok){
    const route=routeFor?.({npcId,from,placeId,metersPerTick});
    record={key,route};memo.set(npcId,record);
   }
   if(!record.route?.ok||!Number.isFinite(record.route.route?.length))return null;
   return {placeId,restOnly,logisticsKind,route:record.route.route,arrived:record.route.route.length<=.02};
  }
  function target(input){
   const {npcId,npc,at,context,items}=input,n=byId.get(npcId);
   if(!n||!npc.logicalPosition)return null;
   const signals=context.regionSignals,entry=scheduled(n,at,signals);
   if(logistics&&npcId===assistant&&entry[2]==='work'&&npc.needs?.[duty]>=40&&npc.needs?.[fatigue]<65){
    const last=npc.relationships?.[carpenter]?.affinityTicks?.[cooperation];
    const peer=jointPeer(input);
    if(peer&&(last===undefined||at-last>=60)&&endpoint(carpenter,peer,'carpenter',adapters)){
     const t=routeTo(input,jointPlace,false,'joint');
     if(t&&(t.arrived?meets(npcId,npc,peer,{from:jointPlace,to:'carpenter',recipient:carpenter},adapters):Number.isSafeInteger(t.route?.duration)&&at+t.route.duration+jointDuration+1<peer.dueTick))return t;
    }
   }
   if(logistics&&items?.pickedAt&&items?.resident&&entry[2]==='work'){
    if(npcId===farmer){
     const stock=quantity(items,farmer,food),sites=farmSites(at,signals),peer=items.resident?.(cook);
     if(stock>0&&!items.produced?.(cook,mealRecipe)&&sites&&quantity(items,cook,food)===0&&quantity(items,cook,meal)===0&&peer?.phase==='running'&&peer.activity==='work'&&endpoint(cook,peer,'restaurant',adapters)){
      const t=routeTo(input,farmSite,false,'farm_delivery');if(t)return t;
     }
     if(stock===0){for(const node of town.gatherables.filter(n=>isStarterFarmCrop(n.id))){
      const last=items.pickedAt(node.id),now=starterGatherNow(at);
      if(last!==null&&(!Number.isSafeInteger(last)||now-last<=FARM_RESPAWN_MS))continue;
      const t=routeTo(input,'gather_'+node.id,false,'farm_harvest');if(t)return {...t,nodeId:node.id};
     }}
    }
    const c=craftById.get(npcId);
    // Pickup slot busy: hold at the own bench with the short existing wait instead of committing to a 25-minute shift.
    if(c&&quantity(items,npcId,c.input)===0&&quantity(items,npcId,c.output)===0&&slotTaken(items,npcId,at,signals,adapters)&&items.merchantOffers(owner).some(o=>o.definitionId===c.input&&o.stockRecordIds.length)){const t=routeTo(input,c.place,false,'craft_queue');if(t)return t;}
    if(c&&quantity(items,npcId,c.input)===0&&quantity(items,npcId,c.output)===0&&!slotTaken(items,npcId,at,signals,adapters)){const s=craftSites(npcId,at,signals),offer=items.merchantOffers(owner).find(o=>o.definitionId===c.input&&o.stockRecordIds.length);if(s&&offer&&(!items.produced?.(npcId,recipeId(c))||items.balance(actor(npcId))>=offer.customerBuyPrice)){const t=routeTo(input,s.to,false,'craft_pickup');if(t)return t;}}
    if(npcId===cook&&npc.needs?.[kitchenNeed]>=60&&quantity(items,cook,food)===0&&quantity(items,cook,meal)===0&&items.balance(actor(cook))>=4&&work(farmer,at,signals)&&items.merchantOffers(actor(farmer)).some(o=>o.definitionId===food&&o.stockRecordIds.length)){const t=routeTo(input,'kitchen_farm',false,'farm_paid');if(t)return t;}
    if(npcId===cook&&npc.needs?.[kitchenNeed]>=60&&quantity(items,cook,food)===0&&quantity(items,cook,meal)===0){
     const sites=kitchenSites(at,signals);
     if(sites&&items.merchantOffers(owner).some(o=>o.definitionId===food&&o.stockRecordIds.length))return routeTo(input,sites.to,false,'kitchen_pickup');
    }
    if(npcId===supplier&&quantity(items,supplier)===0&&quantity(items,carrier)===0&&quantity(items,merchant)<2){
     const now=starterGatherNow(at);
     for(const node of town.gatherables.filter(n=>isStarterMugwort(n.id))){
      const last=items.pickedAt(node.id);
      if(last!==null&&(!Number.isSafeInteger(last)||now-last<=STARTER_MUGWORT_RESPAWN_MS))continue;
      const t=routeTo(input,'gather_'+node.id,false,'harvest');
      if(t)return {...t,nodeId:node.id};
     }
    }
    // Keep loaded suppliers available during overlapping dispatch shifts.
    if(npcId===supplier&&quantity(items,supplier)>0&&quantity(items,carrier)===0&&quantity(items,merchant)<batch&&work(carrier,at,signals))
     return routeTo(input,'herbalist',false,'dispatch');
    if(npcId===carrier){
     const market=scheduled(byId.get(merchant),at,signals);
     if(quantity(items,carrier)>0&&market[2]==='work'&&dropPlace(market[1])){
      // Keep unsold cargo in the existing owner's ledger; no forced delivery
      // or repeated market trips while the merchant already has sufficient stock.
      if(quantity(items,merchant)<batch)return routeTo(input,dropPlace(market[1]),false,'drop');
      return routeTo(input,entry[1],false,'dispatch');
     }
     if(quantity(items,carrier)===0&&quantity(items,supplier)>0&&quantity(items,merchant)<batch&&work(supplier,at,signals))return routeTo(input,'supply_pickup',false,'pickup');
     if(quantity(items,carrier)===0&&work(supplier,at,signals)&&market[2]==='work')return routeTo(input,entry[1],false,'dispatch');
    }
   }
   const placeId=entry[1],restOnly=placeId==='home'||placeId==='rest'||placeId.startsWith('rest_')||entry[2]==='hide'||(entry[2]==='stand'&&!['guild','guard_gate','guard_hill'].includes(placeId));
   return routeTo(input,placeId,restOnly);
  }
  const fail=reason=>({ok:false,reason});
  function canComplete({npcId,npc,plan}){
   if(!npc.logicalPosition||!plan.placeId)return false;
   const from=npc.logicalPosition;
   if(positionFor){
    const p=positionFor({npcId,placeId:plan.placeId});
    return !!p&&[p.x,p.y,p.z].every(Number.isFinite)&&Math.hypot(p.x-from.x,p.y-from.y,p.z-from.z)<=.02;
   }
   // Recheck actual location/obstruction, not a cached utility candidate.
   const r=routeFor?.({npcId,from,placeId:plan.placeId,metersPerTick});
   return r?.ok===true&&Number.isFinite(r.route?.length)&&r.route.length<=.02;
  }
   function supplyBrief(input,expected=null){
    const {npcId,npc,items,at}=input;
    if(npcId!==carrier||quantity(items,carrier)<=0||quantity(items,merchant)>=batch)return null;
    const sites=transferSites(carrier,at,input.context?.regionSignals),peer=items.resident?.(merchant);
    if(!sites||!peer||peer.phase!=='running'||peer.activity!=='work'||!peer.jobId||!Number.isSafeInteger(peer.dueTick)||peer.dueTick<=at+(expected?0:1)||!meets(carrier,npc,peer,sites,adapters))return null;
    const event=items.knownEvents?.(merchant).find(e=>e.typeId===stockEvent&&e.state==='active'&&Object.hasOwn(e.facts,'missing'));
    if(!event||expected&&(expected.eventId!==event.id||expected.revision!==event.revision||expected.sourceJobId!==peer.jobId))return null;
    if(items.knownEvents?.(carrier).some(e=>e.id===event.id&&e.revision===event.revision&&Object.hasOwn(e.facts,'missing')))return null;
    return {sites,event,peer};
   }
  return {
   [restock]:{canComplete,plan(input){
    if(input.npcId!==merchant)return fail('unsupported');
    const t=target(input);
    if(!t?.arrived||t.restOnly||!['market','northTrade'].includes(t.placeId))return fail('off_duty');
    const prior=input.items.merchantOffers(owner).find(o=>o.definitionId===item);
    if(!prior||prior.customerBuyPrice===null)return fail('unsupported');
    const extra=input.items.holdingsFor(owner).filter(({holding,record})=>record.definitionId===item&&record.recordType==='lot'&&record.quality>=(prior.minimumQuality??0)&&['inventory','storage'].includes(holding.location.kind)&&!prior.stockRecordIds.includes(record.id)).map(x=>x.record.id).sort();
    if(!extra.length)return fail('stock_current');
    return {ok:true,plan:{placeId:t.placeId,activity:'work',command:{kind:'offerUpdate',payload:{policyId:offerPolicy,definitionId:item,customerBuyPrice:prior.customerBuyPrice,customerSellPrice:prior.customerSellPrice,minimumQuality:prior.minimumQuality??0,stockRecordIds:[...prior.stockRecordIds,...extra],expected:prior}}}};
   }},
   ...(logistics?{
    [brief]:{
     knowledgeRelationPolicyId:'starter_information_help',
     canComplete(input){
      const k=input.plan.knowledgeShare;
      return k?.fromId===merchant&&k.keys?.length===1&&k.keys[0]==='missing'&&!!supplyBrief(input,k);
     },
     plan(input){
      const b=supplyBrief(input);
      return b?{ok:true,plan:{placeId:b.sites.from,activity:'work',knowledgeShare:{eventId:b.event.id,revision:b.event.revision,fromId:merchant,sourceJobId:b.peer.jobId,keys:['missing']}}}:fail('no_briefing');
     }
    },
    [herbRetail]:{canComplete,plan(input){
     if(input.npcId!==supplier||quantity(input.items,merchant)<batch)return fail('supply_priority');
     const t=target(input);
     if(!t?.arrived||t.restOnly||t.placeId!=='herbalist'||t.logisticsKind)return fail('off_duty');
     const source=input.items.merchantOffers(owner).find(o=>o.definitionId===item),prior=input.items.merchantOffers(actor(supplier)).find(o=>o.definitionId===item)??null;
     if(source?.customerBuyPrice==null)return fail('unsupported');
     const stock=input.items.holdingsFor(actor(supplier)).filter(({holding,record})=>record.definitionId===item&&record.recordType==='lot'&&record.quality>=(source.minimumQuality??0)&&['inventory','storage'].includes(holding.location.kind)).map(x=>x.record.id).sort();
     if(!stock.length||prior&&prior.customerBuyPrice===source.customerBuyPrice&&prior.minimumQuality===(source.minimumQuality??0)&&stock.length===prior.stockRecordIds.length&&stock.every(id=>prior.stockRecordIds.includes(id)))return fail('stock_current');
     return {ok:true,plan:{placeId:t.placeId,activity:'work',command:{kind:'offerUpdate',payload:{policyId:herbOffer,definitionId:item,customerBuyPrice:source.customerBuyPrice,customerSellPrice:null,minimumQuality:source.minimumQuality??0,stockRecordIds:stock,expected:prior}}}};
    }},
    [joint]:{
     peerRelationPolicyId:cooperation,peerNeedEffects:{[duty]:-12},
     canComplete(input){
      const p=jointPeer(input,{minRemaining:0,expectedJob:input.plan.peerWork?.jobId});
      return !!p&&input.plan.peerWork?.npcId===carpenter&&meets(input.npcId,input.npc,p,{from:jointPlace,to:'carpenter',recipient:carpenter},adapters);
     },
     plan(input){
      if(input.npcId!==assistant)return fail('unsupported');
      const t=target(input),p=jointPeer(input);
      if(!t?.arrived||t.logisticsKind!=='joint'||!p)return fail('partner_unavailable');
      return {ok:true,plan:{placeId:jointPlace,activity:'work',peerWork:{npcId:carpenter,jobId:p.jobId},needEffects:{[duty]:-20,[fatigue]:8}}};
     }
    },
    starter_goods_list:{canComplete,plan(input){const {npcId,items,at,context}=input;if(!work(npcId,at,context.regionSignals))return fail('off_duty');for(const c of goodsFor(npcId)){if(!endpoint(npcId,input.npc,c.place,adapters))continue;const stock=items.holdingsFor(actor(npcId)).filter(({holding,record})=>record.definitionId===c.output&&['inventory','storage'].includes(holding.location.kind)).map(x=>x.record.id).sort(),prior=items.merchantOffers(actor(npcId)).find(o=>o.definitionId===c.output)??null;if(!stock.length||prior&&prior.stockRecordIds.length===stock.length&&stock.every(id=>prior.stockRecordIds.includes(id)))continue;return {ok:true,plan:{placeId:c.place,activity:'work',command:{kind:'offerUpdate',payload:{policyId:productOffer,definitionId:c.output,customerBuyPrice:c.price,customerSellPrice:null,minimumQuality:0,stockRecordIds:stock,expected:prior}}}};}return fail('no_stock');}},
    starter_craft_produce:{canComplete,plan(input){const c=craftById.get(input.npcId);if(!c||!work(c.id,input.at,input.context.regionSignals)||!endpoint(c.id,input.npc,c.place,adapters)||quantity(input.items,c.id,c.output)>0)return fail('not_ready');const s=input.items.planSupply({actorId:actor(c.id),selector:{definitionId:c.input},quantity:1});if(!s.ok)return fail('no_input');return {ok:true,plan:{placeId:c.place,activity:'work',reserve:true,command:{kind:'produce',payload:{recipeId:recipeId(c),allocations:s.allocations,inputBindings:s.allocations.map(a=>({inputIndex:0,recordId:a.recordId,quantity:a.quantity})),seed:input.at}}}};}},
    starter_craft_supply:{canComplete,peerRelationPolicyId:cooperation,plan(input){const c=craftById.get(input.npcId);if(!c||quantity(input.items,c.id,c.input)||quantity(input.items,c.id,c.output))return fail('not_needed');const s=craftSites(c.id,input.at,input.context.regionSignals);if(!s||!meets(c.id,input.npc,input.items.resident(merchant),{from:s.to,to:s.from,recipient:merchant},adapters))return fail('market_unavailable');const a=input.items.planSupply({actorId:actor(c.id),selector:{definitionId:c.input},quantity:1,sourceKinds:['market'],constraints:{accessibleMerchantIds:[owner]}});return a.ok?{ok:true,plan:{placeId:s.to,activity:'work',reserve:true,command:{kind:'purchase',payload:{policyId:craftMarket,allocations:a.allocations}}}}:fail('no_funds');}},
    starter_craft_bootstrap:{canComplete,peerRelationPolicyId:cooperation,plan(input){if(input.npcId!==merchant)return fail('unsupported');for(const c of craftJobs){if(input.items.produced?.(c.id,recipeId(c))||quantity(input.items,c.id,c.input)||quantity(input.items,c.id,c.output))continue;const s=craftSites(c.id,input.at,input.context.regionSignals),p=input.items.resident(c.id);if(!s||!p||!meets(merchant,input.npc,p,s,adapters))continue;const offer=input.items.merchantOffers(owner).find(o=>o.definitionId===c.input&&o.stockRecordIds.length);if(!offer||input.items.balance(actor(c.id))>=offer.customerBuyPrice)continue;const a=input.items.planSupply({actorId:owner,selector:{definitionId:c.input},quantity:1});if(a.ok&&a.allocations.every(x=>offer.stockRecordIds.includes(x.recordId)))return {ok:true,plan:{placeId:s.from,activity:'work',reserve:true,command:{kind:'transfer',payload:{policyId:craftGrant,recipientId:actor(c.id),allocations:a.allocations}}}};}return fail('no_order');}},
    starter_farm_paid:{canComplete,peerRelationPolicyId:cooperation,plan(input){if(input.npcId!==cook||quantity(input.items,cook,food)||quantity(input.items,cook,meal)||!work(cook,input.at,input.context.regionSignals)||!work(farmer,input.at,input.context.regionSignals)||!meets(cook,input.npc,input.items.resident(farmer),{from:'kitchen_farm',to:'farm',recipient:farmer},adapters))return fail('farm_unavailable');const a=input.items.planSupply({actorId:actor(cook),selector:{definitionId:food},quantity:1,sourceKinds:['market'],constraints:{accessibleMerchantIds:[actor(farmer)]}});return a.ok?{ok:true,plan:{placeId:'kitchen_farm',activity:'work',reserve:true,command:{kind:'purchase',payload:{policyId:farmMarket,allocations:a.allocations}}}}:fail('no_funds');}},
    [farmHarvest]:{canComplete(input){return input.npcId===farmer&&work(farmer,input.at,input.context.regionSignals)&&isStarterFarmCrop(input.plan.command?.payload?.nodeId)&&quantity(input.items,farmer,food)===0&&canComplete(input);},plan(input){
     if(input.npcId!==farmer)return fail('unsupported');
     const t=target(input);if(!t?.arrived||t.logisticsKind!=='farm_harvest')return fail('not_at_crop');
     return {ok:true,plan:{placeId:t.placeId,activity:'work',command:{kind:'gather',payload:{sourceId:regionId+':gather',nodeId:t.nodeId,now:starterGatherNow(input.at),seed:(input.at*31+Number(t.nodeId.slice(-1))*997)>>>0}}}};
    }},
    [farmDelivery]:{peerRelationPolicyId:cooperation,canComplete(input){
     const sites=farmSites(input.at,input.context.regionSignals),peer=input.items.resident?.(cook);
     return input.npcId===farmer&&peer?.phase==='running'&&peer.activity==='work'&&peer.placeId==='restaurant'&&meets(farmer,input.npc,peer,sites,adapters)&&canComplete(input);
    },plan(input){
     if(input.npcId!==farmer||input.items.produced?.(cook,mealRecipe))return fail('unsupported');
     const sites=farmSites(input.at,input.context.regionSignals),peer=input.items.resident?.(cook);
     if(!sites||peer?.phase!=='running'||peer.activity!=='work'||peer.placeId!=='restaurant'||quantity(input.items,cook,food)>0||quantity(input.items,cook,meal)>0||!meets(farmer,input.npc,peer,sites,adapters))return fail('kitchen_unavailable');
     const supply=input.items.planSupply({actorId:actor(farmer),selector:{definitionId:food},quantity:1});
     if(!supply.ok)return fail('no_crop');
     return {ok:true,plan:{placeId:farmSite,activity:'work',reserve:true,command:{kind:'transfer',payload:{policyId:farmPolicy,recipientId:actor(cook),allocations:supply.allocations}}}};
    }},
    [harvest]:{canComplete,plan(input){
     if(input.npcId!==supplier)return fail('unsupported');
     const t=target(input);if(!t?.arrived||t.logisticsKind!=='harvest')return fail('not_at_node');
     const seed=(input.at*31+Number(t.nodeId.slice(-1))*997)>>>0;
     return {ok:true,plan:{placeId:t.placeId,activity:'work',command:{kind:'gather',payload:{sourceId:regionId+':gather',nodeId:t.nodeId,now:starterGatherNow(input.at),seed}}}};
    }},
    [handoff]:{canComplete,peerRelationPolicyId:cooperation,plan(input){
     const {npcId,npc,at,context,items}=input,sites=transferSites(npcId,at,context.regionSignals);
     if(!sites||!meets(npcId,npc,items.resident?.(sites.recipient),sites,adapters))return fail('handoff_unavailable');
     if(npcId===supplier&&(quantity(items,carrier)>0||quantity(items,merchant)>=batch))return fail('cargo_full');
     const capacity=batch-quantity(items,sites.recipient);
     if(capacity<=0)return fail('destination_full');
     const request={actorId:actor(npcId),selector:{definitionId:item},quantity:capacity};
     let supply=items.planSupply(request);if(!supply.ok&&capacity>1)supply=items.planSupply({...request,quantity:1});
     if(!supply.ok)return fail('no_cargo');
     return {ok:true,plan:{placeId:sites.from,activity:'work',reserve:true,command:{kind:'transfer',payload:{policyId:transferPolicy,recipientId:actor(sites.recipient),allocations:supply.allocations}}}};
    }},
    [provision]:{canComplete,peerRelationPolicyId:cooperation,plan(input){
     if(input.npcId!==merchant)return fail('unsupported');
     const sites=kitchenSites(input.at,input.context.regionSignals);
     if(!sites||quantity(input.items,cook,food)>0||quantity(input.items,cook,meal)>0||!meets(merchant,input.npc,input.items.resident?.(cook),sites,adapters))return fail('kitchen_unavailable');
     const stock=input.items.merchantOffers(owner).find(o=>o.definitionId===food);
     if(stock?.customerBuyPrice!=null&&input.items.balance(actor(cook))>=stock.customerBuyPrice)return fail('paid_procurement');
     const supply=input.items.planSupply({actorId:owner,selector:{definitionId:food},quantity:1});
     if(!supply.ok||!supply.allocations.every(a=>stock?.stockRecordIds.includes(a.recordId)))return fail('no_retail_ingredient');
     return {ok:true,plan:{placeId:sites.from,activity:'work',reserve:true,command:{kind:'transfer',payload:{policyId:foodTransfer,recipientId:actor(cook),allocations:supply.allocations}}}};
    }},
    [procure]:{canComplete,peerRelationPolicyId:cooperation,plan(input){
     if(input.npcId!==cook||quantity(input.items,cook,food)>0||quantity(input.items,cook,meal)>0)return fail('not_needed');
     const sites=kitchenSites(input.at,input.context.regionSignals);
     if(!sites||!meets(cook,input.npc,input.items.resident?.(merchant),{from:sites.to,to:sites.from,recipient:merchant},adapters))return fail('market_unavailable');
     const supply=input.items.planSupply({actorId:actor(cook),selector:{definitionId:food},quantity:1,sourceKinds:['market'],constraints:{accessibleMerchantIds:[owner]}});
     if(!supply.ok)return fail('no_affordable_ingredient');
     return {ok:true,plan:{placeId:sites.to,activity:'work',reserve:true,command:{kind:'purchase',payload:{policyId:marketPolicy,allocations:supply.allocations}}}};
    }},
    [prepare]:{canComplete,plan(input){
     if(input.npcId!==cook||quantity(input.items,cook,meal)>0||!work(cook,input.at,input.context.regionSignals))return fail('not_needed');
     const t=target(input);
     if(!t?.arrived||t.placeId!=='restaurant')return fail('not_at_kitchen');
     const supply=input.items.planSupply({actorId:actor(cook),selector:{definitionId:food},quantity:1});
     if(!supply.ok)return fail('no_ingredient');
     return {ok:true,plan:{placeId:t.placeId,activity:'work',reserve:true,command:{kind:'produce',payload:{recipeId:mealRecipe,allocations:supply.allocations,inputBindings:supply.allocations.map(a=>({inputIndex:0,recordId:a.recordId,quantity:a.quantity})),seed:input.at}}}};
    }},
    [menu]:{canComplete,plan(input){
     if(input.npcId!==cook||!work(cook,input.at,input.context.regionSignals))return fail('off_duty');
     const t=target(input);if(!t?.arrived||t.placeId!=='restaurant')return fail('not_at_kitchen');
     const prior=input.items.merchantOffers(actor(cook)).find(o=>o.definitionId===meal)??null;
     const stock=input.items.holdingsFor(actor(cook)).filter(({holding,record})=>record.definitionId===meal&&['inventory','storage'].includes(holding.location.kind)).map(x=>x.record.id);
     if(stock.length!==1||prior?.stockRecordIds.includes(stock[0]))return fail('stock_current');
     return {ok:true,plan:{placeId:t.placeId,activity:'work',command:{kind:'offerUpdate',payload:{policyId:mealOffer,definitionId:meal,customerBuyPrice:mealPrice,customerSellPrice:null,minimumQuality:0,stockRecordIds:stock,expected:prior}}}};
    }},
    [wait]:{canComplete,plan(input){
     if(input.npcId!==carrier&&input.npcId!==supplier&&input.npcId!==cook&&!craftById.has(input.npcId))return fail('unsupported');
     const t=target(input);
         // At the merchant counter: short turns, leave as soon as the input arrives instead of finishing a 25-minute shift.
     if(t?.arrived&&t.logisticsKind==='craft_pickup')return {ok:true,plan:{placeId:t.placeId,activity:'wait'}};
     return t?.arrived&&['pickup','drop','dispatch','kitchen_pickup','craft_queue'].includes(t.logisticsKind)?{ok:true,plan:{placeId:t.placeId,activity:'wait'}}:fail('not_waiting');
    }}
   }:{}),
   starter_travel:{plan(input){const t=target(input);return !t?fail('unreachable'):t.arrived?fail('arrived'):{ok:true,plan:{route:t.route,placeId:t.placeId,activity:'travel',...(logistics&&[carrier,supplier].includes(input.npcId)&&quantity(input.items,input.npcId)>0?{cargo:item}:logistics&&[cook,farmer].includes(input.npcId)&&quantity(input.items,input.npcId,food)>0?{cargo:food}:{})}}}},
   starter_work:{canComplete,plan(input){const t=target(input);return !t?fail('unreachable'):!t.arrived?fail('not_arrived'):t.restOnly||t.logisticsKind&&!['craft_pickup','farm_paid'].includes(t.logisticsKind)?fail('off_duty'):{ok:true,plan:{placeId:t.placeId,activity:'work',needEffects:{[duty]:-28,[fatigue]:12}}}}},
   starter_rest:{canComplete,plan(input){const t=target(input);return !t?fail('unreachable'):!t.arrived?fail('not_arrived'):{ok:true,plan:{placeId:t.placeId,activity:'rest',needEffects:{[fatigue]:-30}}}}}
  };
 }
 return {...content,definitions,bindHandlers,configureItems,...(logistics?{societyHandlers}:{})};
}

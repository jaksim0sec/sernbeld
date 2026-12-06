import {serneldRaidHours} from './serneld-content.js';
import {migrateKaelLocation} from './world-location-migration.js';

import {createTownV14Layout} from '../world/town-v14.js';
function starterResidents(){
  return [
    {id:'starter-vendor-01',name:'상인',title:'상인',role:'vendor',dialogueRole:'vendor',day:[[0,'market','stand'],[8,'market','work'],[19,'market','stand']],
     dayVariants:[
      {signal:'serneld_raid',minimum:1,day:[[0,'home','hide']]},
      {signal:'serneld_road_safe',minimum:1,day:[[0,'market','stand'],[8,'market','work'],[11,'northTrade','work'],[18,'market','work'],[21,'market','stand']]}
     ],lines:{first:'주변에서 찾은 재료를 가져오면 살펴볼게요.',day:['가져온 물건의 값을 확인해 보세요.'],night:['오늘도 필요한 물건을 살펴보세요.']}},
    {id:'starter-smith-01',name:'대장장이',title:'대장장이',role:'smith',dialogueRole:'smith',day:[[0,'workshop','stand'],[7,'workshop','work'],[20,'workshop','stand']],lines:{first:'장비가 필요하면 살펴보고 가세요.',day:['손에 맞는 장비가 중요하지.'],night:['필요한 장비가 있으면 말해요.']}}
  ];
}
function townResidents(){return [...starterResidents().map((d,i)=>({...d,homePlace:i?'home_smith':'home',placeJitter:0})),...[["guild","레아","길드 접수원","guild","guild","home_guild"],["inn","마렌","여관 주인","inn","inn","home_inn"],["herbalist","세라","약초상","folk","herbalist","home_herbalist"],["tailor","이엘","재봉사","folk","tailor","home_tailor"],["carpenter","로안","목수","folk","carpenter","home_carpenter"],["arcane","아렌","마법 연구자","folk","arcane","home_arcane"],["alchemy","노엘","연금술사","folk","alchemy","home_alchemy"],["guard","테오","경비병","folk","guard_gate","home_guard"],["farmer","하란","농부","folk","farm","home_farmer"],["cook","리엔","요리사","folk","restaurant","home_restaurant"],["resident","유나","주민","folk","market_square","home_resident"]].map(([id,name,title,role,place,homePlace])=>({id:'starter-'+id+'-01',name,title,role,dialogueRole:role,homePlace,placeJitter:0,day:role==='inn'?[[0,place,'stand']]:role==='guild'?[[0,'home','hide'],[7,place,'stand'],[20,'home','hide']]:[[0,'home','hide'],[7,place,'work'],[12,id==='guard'?'guard_hill':'plaza','stand'],[13,place,'work'],[19,'rest','stand'],[22,'home','hide']],lines:{first:title+' '+name+'입니다. 마을에 온 것을 환영해요.',day:['오늘은 '+title+' 일을 하고 있어요.'],night:['오늘도 수고 많았어요.']}}))]}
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

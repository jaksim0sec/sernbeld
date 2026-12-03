import {serneldRaidHours} from './serneld-content.js';
import {serneldPads} from './serneld-layout.js';
import {migrateKaelLocation} from './world-location-migration.js';

// Provisional starter fixtures; not approved town art.
import {surfacePolicy} from './world-placement.js';
const solid=(id,shape,position,rotation=[0,0,0],scale=[1,1,1],material='stone',policy=surfacePolicy())=>({id,shape,physics:'solid',transform:{position,rotation,scale},material,policy});
const box=(id,size,position,material='stone',rotation=[0,0,0])=>solid(id,{type:'box',size},position,rotation,[1,1,1],material);
function starterPlacements(){
  return [
    box('starter-trading-counter',[4,1.1,1.2],[-23,12.55,22],'wood'),
    box('starter-workbench',[3,1.0,1.3],[25,12.5,22],'wood',[0,.18,0]),
    box('starter-shelter-back',[7,2.8,.35],[-23,13.4,26],'wood'),
    ...[-26,-20].map((x,i)=>solid('starter-shelter-post-'+i,{type:'cylinder',radius:.18,height:2.8},[x,13.4,20],[0,0,0],[1,1,1],'wood')),
    box('starter-shelter-roof',[7.4,.25,7],[-23,14.925,23],'wood'),
    solid('starter-boulder',{type:'rock',seed:101},[32,12.65,-18],[.13,.65,.078],[3.68,3.2,3.2]),
    box('starter-ledge',[4,1.4,3],[27,12.7,-18])
  ];
}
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
export const STARTER_LAYOUT_ID = 'starter-v1';
export function createStarterRegion(terrain) {
  // The continent survives retirement of the Kael scene and its authored structures.
  const {sun,baseHeight,coast,tiers,beaches,rivers,flowers,islets,farIslands}=terrain;
  const roads=terrain.roads.filter(road=>!['field_windmill','north_gazebo','ne_shrine'].includes(road.id));
  const landmarks=terrain.landmarks.filter(landmark=>landmark.kind==='great_tree');
  const retainedWaypoints=terrain.waypoints.filter(waypoint=>waypoint.name!=='카엘 항구'&&waypoint.name!=='공중 회랑'&&waypoint.name!=='침묵의 수도원');
  const retainedTeleports=terrain.teleports.filter(point=>point.name==='에테르 들판'||point.name==='남쪽 해변'||point.name==='섬 전경');

  const spawn={x:0,z:0,lookAt:[0,-20]};
  return {
    id:'sernbeld-starter', layoutId:STARTER_LAYOUT_ID,
    name:'세른벨드', subtitle:'새로운 시작',
    sun,baseHeight,coast,tiers,beaches,rivers,roads,flowers,islets,farIslands,landmarks,
    pads:[{id:'starter_clearing',h:12,surface:'natural',poly:[[-45,-45],[45,-45],[45,45],[-45,45]]},...serneldPads],
    // The clearing excludes trees/rocks and bounds the temporary navigation grid.
    navigationBounds:{x0:-50,z0:-50,x1:50,z1:50},
    terraces:[],stairs:[],buildings:[],skylineBuildings:[],piers:[],
    placements:starterPlacements(),residents:starterResidents(),
    gatherables:[[-12,22],[-10,24],[-8,22]].map(([x,z],i)=>({id:'starter-mugwort-'+i,type:'roadside_mugwort',x,z})),
    encounter:{bounds:{x0:-14,x1:14,z0:-29,z1:-14},opponents:[{archetype:0,id:'starter:rust-warden',x:-4,z:-23},{archetype:1,id:'starter:storm-weaver',x:4,z:-24}]},
    places:{start:[0,0],plaza:[0,0],clearing:[18,12],rest:[-18,12],market:[-23,16],workshop:[25,16],northTrade:[12,7]},
    waypoints:[{name:'시작 지점',x:0,z:-15},...retainedWaypoints],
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
  if(migrated===data)return recovered.length===(data.waypoints??[]).length?data:{...data,waypoints:recovered};
  const {x,z,lookAt}=region.spawn;
  const yaw=Math.atan2(-(lookAt[0]-x),-(lookAt[1]-z));
  player.teleport(x,z,yaw,0);
  const p=player.pos;
  const surface=waterLevel(p.x,p.z,p.y);
  if(![p.x,p.y,p.z,surface].every(Number.isFinite)||
     Math.abs(p.x-x)>.001||Math.abs(p.z-z)>.001||
     !player.onGround||surface>=p.y||contacts(p.x,p.z,p.y).length)
    throw new Error('Replacement world spawn is not safe; legacy save was not migrated');
  return {...migrated,pos:[p.x,p.y,p.z],yaw,waypoints:recovered};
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

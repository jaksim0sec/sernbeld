import {createCombatEncounter} from './combat-encounter.js';
import {serneldArchive,serneldProfiles,serneldScouts,serneldRanks,serneldFactions,serneldGroupSites,placeSerneldGroup,serneldInspectionPoint} from './serneld-content.js';
import {serneldLawSite} from './serneld-layout.js';

const circle=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const inBounds=(bounds,p,m=0)=>p.x>=bounds.x0-m&&p.x<=bounds.x1+m&&p.z>=bounds.z0-m&&p.z<=bounds.z1+m;
const during=(hour,[start,end])=>hour>=start&&hour<end;

export function createSerneldRuntime({save,regionId,resolver,inventory,item,clock,player,ray,spawn,read,notify,attach,sampleGround}){
 const old=save.data.serneld;
 const days=old?.groupDays;
 save.data.serneld={...old,
  books:[...(Array.isArray(old?.books)?new Set(old.books.filter(id=>Object.hasOwn(serneldArchive,id))):[])],
  day:Number.isSafeInteger(old?.day)?old.day:clock.day,
  groupDays:Object.fromEntries(Object.entries(days&&typeof days==='object'&&!Array.isArray(days)?days:{}).filter(([id,day])=>serneldGroupSites.some(s=>s.id===id)&&Number.isSafeInteger(day)))};
 const state=save.data.serneld;
 const encounter=area=>createCombatEncounter({contains:(p,m)=>!area||inBounds(area,p,m),approachLimit:3.3});
 const alliedEncounter=encounter(),groups=new Map(),units=new Map(),agents=[],failedSites=new Set();
 let postApplied=false;
 const owner=a=>'creature:'+a.profile.id;
 const slot=a=>item(a.profile.equipment).preferredSlot;
 const dayFor=g=>g.legacy?state.day:state.groupDays[g.id]??clock.day;
 const setDay=(g,day)=>{if(g.legacy)state.day=day;else state.groupDays[g.id]=day;};
 function dropGear(a){
  if(!a.equipmentId||!inventory.dropEquipped({actorId:owner(a),slot:slot(a),regionId,point:a.combat.body()}).ok)return false;
  a.setEquipment(null);
  return true;
 }
 function addGroup(site,legacy=false){
  const bounds=site.bounds,raidBounds=legacy?{...bounds,z1:bounds.z1+20}:bounds;
  const group={...site,legacy,raidBounds,fieldEncounter:encounter(bounds),raidEncounter:legacy?encounter(raidBounds):null,agents:[]};
  const claims=Object.keys(save.data.worldItemClaims??{});
  const entries=site.roles.map((loc,i)=>{
   const role=serneldProfiles[loc.roleTag],gear=item(role.equipment),rank=legacy?null:serneldRanks[loc.rank];
   const a=spawn({...role,...loc,squad:site.id,
    ...(rank?{name:serneldFactions[loc.faction].name+' · '+rank.name+' '+role.name,
      health:Math.round(role.health*rank.healthFactor),powerFactor:rank.powerFactor,
      restoration:loc.faction==='law'&&loc.roleTag==='MAGE'}:{}),
    basePower:gear.dmg,reach:gear.model==='sword'?role.attackRange:gear.reach,
    radius:rank?.radius??.25,height:rank?.height??1.36,contactHeight:rank?rank.height*.5:.69,
    strafe:i%2?1:-1,yaw:0,abilityId:loc.roleTag.toLowerCase()},regionId);
   const id=a.profile.id;
   const legacyClaim=claims.some(claim=>claim===id||claim.startsWith(id+':'));
   const equipment=inventory.seedEquipment(owner(a),legacyClaim?null:a.profile.equipment,slot(a));
   a.setEquipment(equipment.record?.definitionId??null);a.start();
   units.set(id,a);agents.push(a);group.agents.push(a);
   return {id,kind:'skeleton',ref:a.actor,capabilities:{combat:a.combat,stats:a.stats},
    getState:a.getState,setState:a.setState,setActive:flag=>flag?a.resume():a.leave()};
  });
  groups.set(site.id,group);
  if(!legacy&&!Object.hasOwn(state.groupDays,site.id))setDay(group,clock.day);
  return entries;
 }
 const placements=new Map();
 function placementFor(site){
  if(!sampleGround)return null;
  if(placements.has(site.id))return placements.get(site.id);
  const placement=placeSerneldGroup(site,sampleGround);
  if(placement)placements.set(site.id,placement);
  return placement;
 }
 function activateSite(site){
  if(groups.has(site.id)||failedSites.has(site.id)||!sampleGround)return [];
  const placement=placementFor(site);
  if(!placement){failedSites.add(site.id);console.warn('[Serneld] No safe group placement:',site.id);return [];}
  return addGroup(placement);
 }
 function inspectionDestination(id){
  const site=serneldGroupSites.find(s=>s.id===id);
  if(!site||!sampleGround||!attach)return {ok:false,reason:'분대 정보 또는 지형을 불러오지 못했습니다.'};
  const placement=groups.get(id)??placementFor(site);
  if(!placement)return {ok:false,reason:'안전한 분대 배치 위치가 없습니다: '+id};
  const group=groups.get(id);
  const living=group?.agents.filter(a=>a.combat.alive()).map(a=>a.combat.body());
  const points=living?.length?living.filter(p=>circle(p,placement)<32):[];
  const actual=points.length?{...placement,roles:points}:placement;
  const destination=serneldInspectionPoint(actual,sampleGround,(from,p)=>visible(from,{...p,y:p.y+.65},.9,.25));
  if(!destination)return {ok:false,reason:'분대 주변의 안전한 관측 지점을 찾지 못했습니다: '+id};
  failedSites.delete(id);
  if(!groups.has(id)){
   const entries=activateSite(site);
   if(!entries.length)return {ok:false,reason:'분대를 생성하지 못했습니다: '+id};
   attach(entries);
  }
  return {ok:true,destination};
 }
 function ready(){
  const entries=addGroup(serneldScouts,true);
  // Restore previously recruited allies even when their home squad is distant.
  const saved=save.data.regionEntities?.[regionId]??{};
  for(const site of serneldGroupSites){
   const prefix='serneld:'+site.id+':';
   if(Object.entries(saved).some(([id,s])=>id.startsWith(prefix)&&s?.team==='player'&&s.hp>0))entries.push(...activateSite(site));
  }
  return entries;
 }
 function syncPost(){
  if(!state.isKingDefeated||postApplied)return;
  postApplied=true;
  for(const a of groups.get(serneldScouts.id)?.agents??[])if(a.combat.team!=='player')a.leave();
 }
 function onHit(hit){
  const unit=hit.defeated&&units.get(hit.targetId);
  if(unit&&!dropGear(unit))save.write();
 }
 function visible(origin,target,eye=.9,tolerance=.06){
  const from={x:origin.x,y:origin.y+eye,z:origin.z};
  const x=target.x-from.x,y=target.y-from.y,z=target.z-from.z;
  const distance=Math.hypot(x,y,z);
  return distance<.08||ray(from,{x:x/distance,y:y/distance,z:z/distance},distance)>=distance-tolerance;
 }
 const dropVisible=(origin,drop)=>visible(origin,{...drop.point,y:drop.point.y+.16});
 function candidate(p){
  const pos=p.pos,options=[];
  function offer(site,verb,label,act,kind='board',itemId){
   const d=circle(pos,site),y=site.y??12.55;
   if(d>2.1||Math.abs(y-(pos.y+.9))>1.3||!visible(pos,{...site,y},.9,.55))return;
   options.push({dist:d,kind,verb,label,act,itemId});
  }
  const book=serneldArchive.law;
  offer(serneldLawSite,'기록 읽기',book.title,()=>{
   const books=state.books;
   if(!books.includes('law')){books.push('law');save.write();}
   read(book);
  });
  for(const drop of inventory.nearbyDrops(regionId,pos,1.8)){
   if(!dropVisible(pos,drop))continue;
   options.push({dist:Math.hypot(circle(pos,drop.point),pos.y-drop.point.y),kind:'item',verb:'줍기',
    label:item(drop.definitionId).name,itemId:drop.definitionId,act:()=>{
     if(dropVisible(player.pos,drop)&&inventory.collectDrop({recordId:drop.recordId,regionId,point:player.pos,reach:1.8}).ok)notify(item(drop.definitionId).name);
    }});
  }
  for(const a of agents){
   if(a.mode!=='down'||a.combat.alive()||a.combat.team==='player')continue;
   const g=groups.get(a.profile.squad),receipt=a.profile.id+':'+dayFor(g);
   if(Object.hasOwn(save.data.worldItemClaims??{},receipt))continue;
   const body=a.combat.body();
   offer({...body,y:body.y+.35},'회수',a.profile.name+'의 유류품',()=>{
    if(!a.combat.alive()&&circle(player.pos,a.combat.body())<=2.1&&inventory.claimWorldReward(receipt,[['serneld_bone',2]]).ok)notify('유골 조각 ×2');
   },'item','serneld_bone');
  }
  return options.sort((a,b)=>a.dist-b.dist)[0]??null;
 }
 function followSpot(unit,followers,target){
  if(!target)return unit.combat.body();
  const rank=followers.indexOf(unit),side=(rank%2===0?1:-1)*1.3,back=2+Math.floor(rank/2)*1.1;
  return {x:target.x+Math.sin(player.yaw)*back+Math.cos(player.yaw)*side,
   z:target.z+Math.cos(player.yaw)*back-Math.sin(player.yaw)*side};
 }
 function update(dt,t,playerTarget){
  // Mount a squad once, only near its proposed site; keep stable save identities.
  if(attach)for(const site of serneldGroupSites){
   if(!groups.has(site.id)&&!failedSites.has(site.id)&&circle(player.pos,site)<145){
    const entries=activateSite(site);if(entries.length)attach(entries);
   }
  }
  syncPost();
  for(const g of groups.values()){
   if(clock.day>dayFor(g)&&!inBounds(g.bounds,player.pos,12)){
    setDay(g,clock.day);
    if(!g.legacy||!state.isKingDefeated)for(const a of g.agents)if(a.combat.team!=='player'&&a.stats.current('health')===0)a.start();
   }
  }
  const friendlies=agents.filter(a=>a.combat.team==='player');
  const followers=friendlies.filter(a=>a.combat.alive()),scavenging=new Set();
  function prepare(a,g,index,raiding,dayScout){
   const allied=a.combat.team==='player';
   if(!allied&&g.legacy&&state.isKingDefeated)return;
   if(a.mode==='down')dropGear(a);
   if(g.legacy)a.setDormant(dayScout&&!allied&&circle(player.pos,a.combat.body())>3.5&&a.mode!=='pursuit'&&a.mode!=='guard'&&!a.casting);
   if(!a.combat.alive()&&!allied&&a.raised===0&&a.fallen>=8)a.reactivate();
   if(!a.combat.alive())return;
   const body=a.combat.body();
   let route=allied?followSpot(a,followers,playerTarget):raiding?{x:g.raid.destination.x+index*2,z:g.raid.destination.z-index*1.2}:null;
   if(!a.equipmentId){
    const accept=def=>a.canEquip(def);
    const drop=inventory.nearbyDrops(regionId,body,7,accept).find(d=>(allied||inBounds(g.bounds,d.point))&&dropVisible(body,d));
    if(drop){
     const result=inventory.collectDrop({actorId:owner(a),recordId:drop.recordId,regionId,point:body,reach:1.12,slot:slot(a),accept});
     if(result.ok)a.setEquipment(result.record.definitionId);
     else{route=drop.point;scavenging.add(a);}
    }
   }
   a.setPatrol(route);
  }
  for(const a of friendlies)prepare(a,groups.get(a.profile.squad),0,false,false);
  for(const g of groups.values()){
   const hostiles=g.legacy&&state.isKingDefeated?[]:g.agents.filter(a=>a.combat.team!=='player');
   if(!hostiles.length)continue;
   const raiding=g.legacy&&during(clock.hour,g.raid.hours),dayScout=g.legacy&&during(clock.hour,g.ambush);
   const territory=raiding?g.raidBounds:g.bounds;
   // Do not tick far-away animation/AI; preserve in-progress reactions and allied encounters.
   if(!g.legacy&&!inBounds(territory,player.pos,65)&&!followers.some(a=>inBounds(territory,a.combat.body(),12))&&
      !hostiles.some(a=>a.casting||['falling','staggered','rising','pursuit','guard','returning'].includes(a.mode)||(!a.combat.alive()&&a.raised===0&&a.fallen<8)))continue;
   for(const [i,a] of g.agents.entries())if(a.combat.team!=='player')prepare(a,g,i,raiding,dayScout);
   const target=playerTarget&&inBounds(territory,playerTarget,2.5)?playerTarget:
    followers.map(a=>a.combat.body()).find(p=>inBounds(territory,p))??null;
   const flow=raiding?g.raidEncounter:g.fieldEncounter;
   const {targets,owners,starter}=flow.step(dt,target,hostiles,{maxConcurrent:2,startGap:.54,targetFor:a=>{
    if(!a.combat.alive()||scavenging.has(a))return null;
    const choices=resolver.nearby(a.profile.id,a.combat.body(),raiding?15:10).filter(x=>inBounds(territory,x,4));
    const chosen=choices.find(x=>x.id!=='player')??choices[0];
    return chosen?.id==='player'?{...chosen,recovering:playerTarget?.recovering}:chosen??null;
   }});
   for(const a of hostiles)a.update(dt,t,targets?.get(a)??null,owners.has(a),a===starter);
  }
  if(friendlies.length){
   const {targets,owners,starter}=alliedEncounter.step(dt,playerTarget??followers[0]?.combat.body(),friendlies,{
    maxConcurrent:1,startGap:.54,targetFor:a=>{
     if(!a.combat.alive()||!a.equipmentId||scavenging.has(a))return null;
     const body=a.combat.body();
     if(playerTarget&&circle(playerTarget,body)>12)return null;
     return resolver.nearby(a.profile.id,body,8)[0]??null;
    }
   });
   for(const a of friendlies)a.update(dt,t,targets?.get(a)??null,owners.has(a),a===starter);
  }
 }
 return {ready,get state(){return state;},onHit,candidate,update,units,groups,failedSites,placementFor,inspectionDestination,syncPost,
  contacts:()=>agents.filter(a=>a.combat.alive()&&a.actor.group.visible&&circle(player.pos,a.combat.body())<80).map(a=>a.combat.body())};
}

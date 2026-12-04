import {createCombatEncounter} from './combat-encounter.js';
import {serneldArchive,serneldProfiles,serneldScouts} from './serneld-content.js';
import {serneldLawSite} from './serneld-layout.js';

const circle=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const inBounds=(bounds,p,m=0)=>p.x>=bounds.x0-m&&p.x<=bounds.x1+m&&p.z>=bounds.z0-m&&p.z<=bounds.z1+m;
const during=(hour,[start,end])=>hour>=start&&hour<end;

export function createSerneldRuntime({save,regionId,resolver,inventory,item,clock,player,ray,spawn,read,notify}){
 const old=save.data.serneld;
 save.data.serneld={...old,
  books:[...(Array.isArray(old?.books)?new Set(old.books.filter(id=>Object.hasOwn(serneldArchive,id))):[])],
  day:Number.isSafeInteger(old?.day)?old.day:clock.day};
 const {ambush,raid,bounds,roles}=serneldScouts;
 const raidBounds={...bounds,z1:bounds.z1+20};
 const encounter=area=>createCombatEncounter({contains:(p,m)=>!area||inBounds(area,p,m),approachLimit:3.3});
 const fieldEncounter=encounter(bounds),raidEncounter=encounter(raidBounds),alliedEncounter=encounter();
 const agents=roles.map((loc,i)=>{
  const role=serneldProfiles[loc.roleTag],gear=item(role.equipment);
  return spawn({...role,...loc,squad:serneldScouts.id,basePower:gear.dmg,reach:gear.model==='sword'?role.attackRange:gear.reach,
   radius:.25,height:1.36,contactHeight:.69,strafe:i%2?1:-1,yaw:0,abilityId:loc.roleTag.toLowerCase()},regionId);
 });
 const units=new Map(agents.map(a=>[a.profile.id,a]));
 let postApplied=false;
 const owner=a=>'creature:'+a.profile.id;
 const slot=a=>item(a.profile.equipment).preferredSlot;
 function dropGear(a){
  if(!a.equipmentId||!inventory.dropEquipped({actorId:owner(a),slot:slot(a),regionId,point:a.combat.body()}).ok)return false;
  a.setEquipment(null);
  return true;
 }
 function ready(){
  const claims=Object.keys(save.data.worldItemClaims??{});
  return agents.map(a=>{
   const id=a.profile.id;
   const legacyClaim=claims.some(claim=>claim===id||claim.startsWith(id+':'));
   const gear=inventory.seedEquipment(owner(a),legacyClaim?null:a.profile.equipment,slot(a));
   a.setEquipment(gear.record?.definitionId??null);
   a.start();
   return {id,kind:'skeleton',ref:a.actor,capabilities:{combat:a.combat,stats:a.stats},
    getState:a.getState,setState:a.setState,setActive:flag=>flag?a.resume():a.leave()};
  });
 }
 function syncPost(){
  if(!save.data.serneld.isKingDefeated||postApplied)return;
  postApplied=true;
  for(const a of agents)if(a.combat.team!=='player')a.leave();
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
   const books=save.data.serneld.books;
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
   const receipt=a.profile.id+':'+save.data.serneld.day;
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
  const state=save.data.serneld;
  if(clock.day>state.day&&!inBounds(bounds,player.pos,12)){
   state.day=clock.day;
   if(!state.isKingDefeated)for(const a of agents)if(a.combat.team!=='player'&&a.stats.current('health')===0)a.start();
  }
  const friendlies=agents.filter(a=>a.combat.team==='player');
  const followers=friendlies.filter(a=>a.combat.alive());
  const hostiles=state.isKingDefeated?[]:agents.filter(a=>a.combat.team!=='player');
  const dayScout=during(clock.hour,ambush),raiding=!state.isKingDefeated&&during(clock.hour,raid.hours);
  const territory=raiding?raidBounds:bounds;
  const target=playerTarget&&inBounds(territory,playerTarget,2.5)?playerTarget:
   followers.map(a=>a.combat.body()).find(p=>inBounds(territory,p))??null;
  const scavenging=new Set();
  for(const [rank,a] of agents.entries()){
   const allied=a.combat.team==='player';
   if(!allied&&state.isKingDefeated)continue;
   if(a.mode==='down')dropGear(a);
   a.setDormant(dayScout&&!allied&&circle(player.pos,a.combat.body())>3.5&&a.mode!=='pursuit'&&a.mode!=='guard'&&!a.casting);
   if(!a.combat.alive()&&!allied&&a.raised===0&&a.fallen>=8)a.reactivate();
   if(!a.combat.alive())continue;
   const body=a.combat.body();
   let route=allied?followSpot(a,followers,playerTarget):raiding?{x:raid.destination.x+rank*2,z:raid.destination.z-rank*1.2}:null;
   if(!a.equipmentId){
    const accept=def=>a.canEquip(def);
    const drop=inventory.nearbyDrops(regionId,body,7,accept).find(d=>(allied||inBounds(bounds,d.point))&&dropVisible(body,d));
    if(drop){
     const result=inventory.collectDrop({actorId:owner(a),recordId:drop.recordId,regionId,point:body,reach:1.12,slot:slot(a),accept});
     if(result.ok)a.setEquipment(result.record.definitionId);
     else{route=drop.point;scavenging.add(a);}
    }
   }
   a.setPatrol(route);
  }
  if(hostiles.length){
   const flow=raiding?raidEncounter:fieldEncounter;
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
 return {ready,get state(){return save.data.serneld;},onHit,candidate,update,units,syncPost,contacts:()=>agents.filter(a=>a.combat.alive()&&a.actor.group.visible).map(a=>a.combat.body())};
}

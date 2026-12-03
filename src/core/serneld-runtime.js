import {createCombatEncounter} from './combat-encounter.js';
import {serneldArchive,serneldBodies,serneldEncounters,serneldProfiles} from './serneld-content.js';
import {skillFragments} from './skill-fragments.js';
import {caveReturn,habitatStations,sanctuaryArrival,sanctuaryId,serneldHabitats,storySites} from './serneld-layout.js';

const circle=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const inBounds=(bounds,p,m=0)=>p.x>=bounds.x0-m&&p.x<=bounds.x1+m&&p.z>=bounds.z0-m&&p.z<=bounds.z1+m;
const during=(hour,[start,end])=>hour>=start&&hour<end;
const duties=[
 ['masonry','sorting','mending'],
 ['mending','masonry','rest'],
 ['rest','mending','sorting'],
 ['sorting','rest','masonry']
];
const legacyWeaponReward=new Set(['SWORDSMAN','ARCHER','MAGE_COMMANDER','SKELETON_KING']);
const rewardFor=role=>({
 SWORDSMAN:[['serneld_bone',2]],
 ARCHER:[['serneld_bone',2]],
 MAGE_COMMANDER:[['serneld_core',1]],
 HEAVY_INFANTRY:[['serneld_bone',3],['serneld_core',1]],
 TOMB_WARDEN:[['serneld_core',2],['serneld_banner',1]],
 ROYAL_GUARD:[['serneld_core',3],['serneld_banner',1]]
})[role];

export function createSerneldRuntime({save,regionId,regions,resolver,inventory,item,clock,player,teleport,ray,spawn,read,notify,onGate,onScope,draw}){
 const old=save.data.serneld;
 save.data.serneld={wardenDefeated:old?.wardenDefeated===true,sealBroken:old?.sealBroken===true,
  kingDown:old?.kingDown===true,isKingDefeated:old?.isKingDefeated===true,
  inSanctuary:old?.inSanctuary===true,
  books:[...(Array.isArray(old?.books)?new Set(old.books.filter(id=>Object.hasOwn(serneldArchive,id))):[])],
  day:Number.isSafeInteger(old?.day)?old.day:clock.day};
 let inside=false,flames=0,wardenOpen=0,nearbyTick=0,postApplied=false,sealCastId=null;
 const units=new Map(),workTrips=new Map();
 const alliedEncounter=createCombatEncounter({contains:()=>true,approachLimit:3.3});
 const groups=serneldEncounters.map(spec=>{
  const scope=spec.sanctum?sanctuaryId:regionId;
  const encounter=()=>createCombatEncounter({contains:(p,margin)=>inBounds(spec.bounds,p,margin),approachLimit:3.3});
  const flow=encounter();
  const agents=spec.roles.map((loc,i)=>{
   const role=serneldProfiles[loc.roleTag],gear=item(role.equipment);
   const profile={...role,...loc,squad:spec.id,scope,habitat:spec.habitat,basePower:gear.dmg,reach:gear.model==='sword'?role.attackRange:gear.reach,
    ...serneldBodies[role.body],powerFactor:role.powerFactor??1+(role.tier-1)*.16,strafe:i%2?1:-1,
    yaw:spec.yaw??(spec.support?Math.atan2(storySites.hearth.x-loc.x,storySites.hearth.z-loc.z):0),abilityId:loc.roleTag.toLowerCase()};
   const unit=spawn(profile,scope,(ctx,base,cast,origin)=>{
    const state=save.data.serneld;
    const b=units.get(loc.id)?.combat.body(),actor=units.get(loc.id)?.actor;
    const directional=b&&Math.cos(actor.group.rotation.y-Math.atan2(origin.x-b.x,origin.z-b.z))>.25;
    const magical=skillFragments.get(cast.skillId)?.fieldTag==='magic';
    let rate=1;
    if(loc.roleTag==='TOMB_WARDEN'&&wardenOpen<=0&&directional)rate=0;
    if(loc.roleTag==='HEAVY_INFANTRY'&&directional&&!magical)rate=.15;
    const mage=spec.support&&[...units.values()].find(a=>a.profile.squad===spec.id&&a.profile.restoration);
    if(mage&&mage!==unit&&mage.combat.alive()&&mage.combat.team===unit.combat.team&&circle(b,mage.combat.body())<6)rate*=.82;
    if(loc.roleTag==='ROYAL_GUARD'&&!state.kingDown)rate=.38;
    if(loc.roleTag==='SKELETON_KING'&&(!state.sealBroken||cast.castId===sealCastId))rate=0;
    return rate===1?base:{damage:base.damage*rate,absorbed:(base.absorbed??0)+base.damage*(1-rate)};
   });
   units.set(loc.id,unit);return unit;
  });
  const site=spec.habitat&&serneldHabitats.find(site=>site.id===spec.id);
  return {...spec,flow,agents,scope,stations:site&&habitatStations(site)};
 });
 const king=units.get('serneld:king'),guard=units.get('serneld:guard'),warden=units.get('serneld:warden');
 function entry(unit){
  return {id:unit.profile.id,kind:'skeleton',ref:unit.actor,capabilities:{combat:unit.combat,stats:unit.stats},getState:unit.getState,setState:unit.setState,
   setActive:flag=>flag?unit.resume():unit.leave()};
 }
 function setInside(value){
  if(value===inside||!regions.isMounted(sanctuaryId)||value&&!save.data.serneld.wardenDefeated)return false;
  const from=inside?sanctuaryId:regionId,to=value?sanctuaryId:regionId;
  try {
   onScope(to);
   if(!regions.travel('player',from,to)){onScope(from);return false;}
  } catch(error){onScope(from);throw error;}
  inside=value;save.data.serneld.inSanctuary=value;
  for(const group of groups){group.flow.reset();group.raidFlow?.reset();}
  alliedEncounter.reset();
  if(!value)regions.suspend(sanctuaryId,{persist:false});
  return true;
 }
 function transition(value){
  if(!setInside(value))return false;
  teleport(value?sanctuaryArrival:caveReturn);
  save.data.pos=player.pos.toArray();save.data.yaw=player.yaw;save.write();
  return true;
 }
 const owner=a=>'creature:'+a.profile.id;
 const slot=a=>item(a.profile.equipment).preferredSlot;
 function dropGear(a){
  if(!a.equipmentId)return false;
  if(!inventory.dropEquipped({actorId:owner(a),slot:slot(a),regionId:a.profile.scope,point:a.combat.body()}).ok)return false;
  a.setEquipment(null);
  return true;
 }
 function ready(){
  const claims=Object.keys(save.data.worldItemClaims??{});
  for(const {agents,sanctum} of groups)for(const a of agents){
   const legacyClaim=legacyWeaponReward.has(a.profile.roleTag)&&claims.some(id=>id===a.profile.id||id.startsWith(a.profile.id+':'));
   const gear=inventory.seedEquipment(owner(a),legacyClaim?null:a.profile.equipment,slot(a));
   a.setEquipment(gear.record?.definitionId??null);
   if(!sanctum)a.start();
  }
  onGate(save.data.serneld.wardenDefeated);
  return {
   field:groups.filter(g=>!g.sanctum).flatMap(g=>g.agents.map(entry)),
   sanctuary:groups.find(g=>g.sanctum).agents.map(entry)
  };
 }
 function syncPost(){
  if(!save.data.serneld.isKingDefeated||postApplied)return;
  postApplied=true;
  for(const g of groups)if(g.raid)for(const a of g.agents)if(a.combat.team!=='player')a.leave();
 }
 function onHit(hit){
  if(!hit.defeated)return;
  const unit=units.get(hit.targetId);
  if(!unit)return;
  const state=save.data.serneld;
  if(hit.targetId===warden.profile.id&&!state.wardenDefeated){state.wardenDefeated=true;onGate(true);notify('석문이 열렸다.');}
  else if(hit.targetId===king.profile.id&&!state.kingDown){
   state.kingDown=true;
   // A Phase 1 fall still belongs to the linked phase. Resolve it before
   // opening the final duel if the king is struck during the reassembly timer.
   if(!guard.combat.alive())guard.reactivate(guard.combat.team,{repeat:true,amount:.65});
   notify('왕관의 결속이 끊어졌다.');
  }
  else if(hit.targetId===guard.profile.id&&!state.kingDown){notify('왕관의 마력이 파수꾼의 골격을 끌어당긴다.');}
  if(inside&&state.kingDown&&!guard.combat.alive()&&!state.isKingDefeated){
   state.isKingDefeated=true;syncPost();notify('해방의 진언이 완성됐다.');
  }
  if(unit===guard&&!state.kingDown||!dropGear(unit))save.write();
 }
 function onEffect({cast,origin,radius,fieldTag}){
  const state=save.data.serneld;
  if(cast.sourceId!=='player'||!cast.mana||fieldTag!=='magic'||!resolver.release(cast))return;
  if(inside&&!state.sealBroken&&circle(origin,storySites.seal)<Math.min(radius,2.25)&&Math.abs(origin.y-12.8)<1.7){
   sealCastId=cast.castId;state.sealBroken=true;notify('옥좌의 결계가 풀렸다. 왕을 직접 타격할 수 있다.');save.write();
  }else if(!inside&&['conduction','burst','erosion'].includes(cast.nature)&&circle(origin,warden.combat.body())<Math.min(radius+1,3.6)&&Math.abs(origin.y-warden.combat.body().y)<2){
   wardenOpen=Math.max(wardenOpen,9);notify('석판의 마력이 갈라졌다.');
  }
 }
 function light(flag){
  if(wardenOpen>0||save.data.serneld.wardenDefeated)return;
  flames|=flag;
  if(flames===3){wardenOpen=12;notify('두 화로가 석판의 마력을 흔든다.');}
 }
 const recipeId='serneld:repair-blade',requirements=[{definitionId:'serneld_bone',quantity:2},{definitionId:'serneld_core',quantity:1}];
 const workbenchClear=()=>!inside&&circle(player.pos,storySites.repair)<2&&
  groups.find(g=>g.support).agents.every(a=>!a.combat.alive()||a.combat.team==='player'||circle(player.pos,a.combat.body())>4.5);
 inventory.registerRecipe(recipeId,{inputs:requirements,outputs:[{definitionId:'skeleton_soldier_sword',quantity:1}],
  qualityPolicy:inputs=>Math.round(inputs.reduce((sum,input)=>sum+input.record.quality*input.quantity,0)/3),
  validate:({actorId})=>actorId===inventory.player&&workbenchClear()});
 function repair(){
  const allocations=[],inputBindings=[];
  for(const [inputIndex,selector] of requirements.entries()){
   const plan=inventory.planSupply({actorId:inventory.player,selector});
   if(!plan.ok){notify('유골 조각 2개와 보존 코어 1개가 필요하다.');return;}
   allocations.push(...plan.allocations);
   inputBindings.push(...plan.allocations.map(({recordId,quantity})=>({inputIndex,recordId,quantity})));
  }
  const operationId=recipeId+':'+inventory.snapshot().nextSerial;
  if(inventory.commitOperation({operationId,kind:'produce',actorId:inventory.player,payload:{recipeId,allocations,inputBindings}}).ok)
   notify('세르넬드 보수검을 만들었다.');
 }
 function visible(origin,target,eye=.9){
  const from={x:origin.x,y:origin.y+eye,z:origin.z};
  const x=target.x-from.x,y=target.y-from.y,z=target.z-from.z;
  const distance=Math.hypot(x,y,z);
  return distance<.08||ray(from,{x:x/distance,y:y/distance,z:z/distance},distance)>=distance-.06;
 }
 function dropVisible(origin,drop){
  return visible(origin,{...drop.point,y:drop.point.y+.16});
 }
 function candidate(p){
  const state=save.data.serneld;
  const pos=p.pos,options=[];
  function offer(site,verb,label,act,kind='board',itemId,range=2.1){
   const d=circle(pos,site),dy=(site.y??12.55)-(pos.y+.9);
   if(d>range||Math.abs(dy)>1.3)return;
   const total=Math.hypot(d,dy),direction={x:(site.x-pos.x)/total,y:dy/total,z:(site.z-pos.z)/total};
   if(total>.08&&ray({x:pos.x,y:pos.y+.9,z:pos.z},direction,total)<total-.55)return;
   options.push({dist:d,kind,verb,label,act,itemId});
  }
  if(inside){
   offer(storySites.exit,'나가기','동굴로 돌아가기',()=>transition(false));
   if(!state.sealBroken)offer(storySites.seal,'살펴보기','옥좌의 결계',()=>notify('옥좌 앞 문장에 지면 마법진을 발현해 결계를 풀 수 있다.'));
  }
  else{
   for(const [id,book] of Object.entries(serneldArchive))offer(storySites[id],'기록 읽기',book.title,()=>{
    const books=save.data.serneld.books;
    if(!books.includes(id)){books.push(id);save.write();}
    read(book);
   });
   if(workbenchClear())offer(storySites.repair,'제작','보수검 조립',repair);
   if(state.wardenDefeated)offer(storySites.portal,'진입','잊힌 왕의 지하 성소',()=>transition(true));
   if(!state.wardenDefeated&&!wardenOpen){
    if(!(flames&1))offer(storySites.leftBrazier,'점화','북쪽 마력 화로',()=>light(1));
    if(!(flames&2))offer(storySites.rightBrazier,'점화','남쪽 마력 화로',()=>light(2));
   }
  }
  const scope=inside?sanctuaryId:regionId;
  for(const drop of inventory.nearbyDrops(scope,pos,1.8)){
   if(!dropVisible(pos,drop))continue;
   options.push({dist:Math.hypot(circle(pos,drop.point),pos.y-drop.point.y),kind:'item',verb:'줍기',
    label:item(drop.definitionId).name,itemId:drop.definitionId,act:()=>{
     const currentScope=inside?sanctuaryId:regionId;
     if(dropVisible(player.pos,drop)&&inventory.collectDrop({recordId:drop.recordId,regionId:currentScope,point:player.pos,reach:1.8}).ok)notify(item(drop.definitionId).name);
    }});
  }
  for(const g of groups)if(inside===!!g.sanctum)for(const a of g.agents){
   if(a.mode!=='down'||a.combat.alive()||a===guard&&!state.kingDown||a.combat.team==='player')continue;
   const id=a.profile.id,receipt=id+(a.profile.tier<=2?':'+state.day:'');
   if(Object.hasOwn(save.data.worldItemClaims??{},receipt))continue;
   const items=rewardFor(a.profile.roleTag);
   if(!items)continue;
   const drop=items[0][0];
   offer({...a.combat.body(),y:a.combat.body().y+.35},'회수',a.profile.name+'의 유류품',()=>{
    if(!a.combat.alive()&&inside===!!g.sanctum&&circle(player.pos,a.combat.body())<=2.1&&inventory.claimWorldReward(receipt,items).ok)notify(items.map(([i,n])=>item(i).name+' ×'+n).join(' · '));
   },'item',drop);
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
  syncPost();
  if(wardenOpen>0&&!(wardenOpen=Math.max(0,wardenOpen-dt)))flames=0;
  if(clock.day>state.day&&!inside&&groups.filter(g=>!g.sanctum).every(g=>!inBounds(g.bounds,player.pos,12))){
   state.day=clock.day;
   for(const g of groups)for(const a of g.agents)if(a.profile.tier<=2&&a.combat.team!=='player'&&a.stats.current('health')===0&&!(state.isKingDefeated&&g.raid))a.start();
  }
  const activeGroups=groups.filter(g=>inside===!!g.sanctum&&regions.isActive(g.scope));
  const friendlies=activeGroups.flatMap(g=>g.agents.filter(a=>a.combat.team==='player'));
  const followers=friendlies.filter(a=>a.combat.alive());
  const scavenging=new Set();
  for(const g of activeGroups){
   const dayScout=g.ambush&&during(clock.hour,g.ambush);
   const raid=g.raid&&!state.isKingDefeated&&during(clock.hour,g.raid.hours);
   const activityBounds=state.isKingDefeated&&g.postLiberationBounds||g.bounds;
   const raidBounds={...activityBounds,z1:activityBounds.z1+20};
   const territory=raid?raidBounds:activityBounds;
   const target=playerTarget&&(inBounds(territory,playerTarget,2.5)||inside)?playerTarget:
    followers.map(a=>a.combat.body()).find(p=>inBounds(territory,p))??null;
   const actors=g.agents.filter(a=>!(state.isKingDefeated&&g.raid&&a.combat.team!=='player'));
   const shift=duties[Math.floor(clock.hour/6)%duties.length];
   for(const [rank,a] of actors.entries()){
    a.actor.habitatDuty=null;
    if(a.mode==='down'&&(a!==guard||state.kingDown))dropGear(a);
    if(g.ambush)a.setDormant(dayScout&&a.combat.team!=='player'&&circle(player.pos,a.combat.body())>3.5&&a.mode!=='pursuit'&&a.mode!=='guard'&&!a.casting);
    if(!a.combat.alive()&&a.fallen>=3&&a===guard&&!state.kingDown)a.reactivate(a.combat.team,{repeat:true,amount:1});
    const canSelf=a.profile.recoverable&&a.raised===0&&a.fallen>=(state.isKingDefeated?21:8);
    if(canSelf&&a.combat.team!=='player'&&(!state.isKingDefeated||a.profile.postLiberationRecovery))a.reactivate();
    if(!a.combat.alive())continue;
    const b=a.combat.body();
    const allied=a.combat.team==='player';
    let route=allied?followSpot(a,followers,playerTarget):raid?{x:g.raid.destination.x+rank*2,z:g.raid.destination.z-rank*1.2}:null;
    if(a.profile.tier<=2&&!a.equipmentId){
     const accept=def=>a.canEquip(def);
     const drop=inventory.nearbyDrops(g.scope,b,7,accept).find(d=>(allied||inBounds(activityBounds,d.point))&&dropVisible(b,d));
     if(drop){
      const result=inventory.collectDrop({actorId:owner(a),recordId:drop.recordId,regionId:g.scope,point:b,reach:1.12,slot:slot(a),accept});
      if(result.ok)a.setEquipment(result.record.definitionId);
      else{route=drop.point;scavenging.add(a);}
     }
    }
    if(!allied&&!route&&g.stations){
     const duty=shift[rank%shift.length];
     const station=g.stations[duty];
     if(inBounds(activityBounds,station)){
      let trip=workTrips.get(a);
      if(trip?.duty!==duty){
       const prior=trip&&g.stations[trip.duty];
       const leave=prior&&circle(b,prior)<.45?[prior.approach]:[];
       trip={duty,waypoints:[...leave,station.approach]};
       workTrips.set(a,trip);
      }
      while(trip.waypoints.length&&circle(b,trip.waypoints[0])<.18)trip.waypoints.shift();
      route=trip.waypoints[0]??station;
      if(route===station)a.actor.habitatDuty=duty;
     }
    }else if(g.stations)workTrips.delete(a);
    a.setPatrol(route);
   }
   const select=a=>{
    if(!a.combat.alive()||scavenging.has(a))return null;
    const b=a.combat.body();
    const choices=resolver.nearby(a.profile.id,b,inside?25:raid?15:10).filter(x=>inBounds(territory,x,4));
    const chosen=choices.find(x=>x.id!=='player')??choices.find(x=>!g.habitat||g.support||circle(b,x)<4.8||a.mode==='guard'||a.mode==='pursuit');
    const raw=chosen?{...chosen,...(chosen.id==='player'?{recovering:playerTarget?.recovering}:null)}:null;
    return state.isKingDefeated||!g.support?raw:a.supportTarget(raw);
   };
   const support=g.support&&!state.isKingDefeated&&actors.find(a=>a.profile.restoration);
   const rescue=support&&support.supportTarget(null);
   const anchor=target&&inBounds(territory,target,2.5)?target:
    rescue&&inBounds(territory,rescue)?rescue:null;
   const flow=raid?g.raidFlow??=(createCombatEncounter({contains:(p,m)=>inBounds(raidBounds,p,m)})):g.flow;
   const hostiles=actors.filter(a=>a.combat.team!=='player');
   const {targets,owners,starter}=flow.step(dt,anchor,hostiles,{maxConcurrent:g.maxConcurrent??2,startGap:.54,targetFor:select});
   for(const a of hostiles){
    const target=targets?.get(a)??null;
    if(target&&g.stations)workTrips.delete(a);
    a.update(dt,t,target,owners.has(a),a===starter);
   }
  }
  if(friendlies.length){
   const {targets,owners,starter}=alliedEncounter.step(dt,playerTarget??followers[0]?.combat.body(),friendlies,{
    maxConcurrent:1,startGap:.54,targetFor:a=>{
     if(!a.combat.alive()||!a.equipmentId||scavenging.has(a))return null;
     const b=a.combat.body();
     if(playerTarget&&circle(playerTarget,b)>12)return null;
     return resolver.nearby(a.profile.id,b,8)[0]??null;
    }
   });
   for(const a of friendlies)a.update(dt,t,targets?.get(a)??null,owners.has(a),a===starter);
  }
  if((nearbyTick+=dt)>.03){
   nearbyTick=0;
   draw(t,{state,inside,fieldNear:serneldHabitats.some(site=>circle(player.pos,site)<45)||circle(player.pos,storySites.portal)<31,
    lightMask:flames,wardenOpen,king,guard});
  }
 }
 return {ready,get state(){return save.data.serneld;},onHit,onEffect,candidate,update,units,transition,setInside,syncPost,get inside(){return inside;},contacts:()=>groups.filter(g=>inside===!!g.sanctum).flatMap(g=>g.agents).filter(a=>a.combat.alive()&&a.actor.group.visible).map(a=>a.combat.body())};
}

import {createCombatEncounter} from './combat-encounter.js';
import {serneldArchive,serneldEncounters,serneldProfiles} from './serneld-content.js';
import {caveReturn,sanctuaryArrival,sanctuaryId,storySites} from './serneld-layout.js';

const circle=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const inBounds=(bounds,p,m=0)=>p.x>=bounds.x0-m&&p.x<=bounds.x1+m&&p.z>=bounds.z0-m&&p.z<=bounds.z1+m;
const waitEquipment={sword:'training_sword',bow:'training_bow',wand:'training_wand'};
const rewardFor=role=>({
 SWORDSMAN:[['serneld_bone',2],['skeleton_soldier_sword',1]],
 ARCHER:[['serneld_bone',2],['skeleton_archer_bow',1]],
 MAGE_COMMANDER:[['serneld_core',1],['skeleton_mage_staff',1]],
 HEAVY_INFANTRY:[['serneld_bone',3],['serneld_core',1]],
 TOMB_WARDEN:[['serneld_core',2],['serneld_banner',1]],
 ROYAL_GUARD:[['serneld_core',3],['serneld_banner',1]],
 SKELETON_KING:[['skeleton_king_open_grimoire',1]]
})[role];

export function createSerneldRuntime({save,regionId,registry,regions,resolver,inventory,item,clock,player,teleport,ray,spawn,read,notify,onLiberated,onGate,draw}){
 const old=save.data.serneld;
 const state={wardenDefeated:old?.wardenDefeated===true,sealBroken:old?.sealBroken===true,
  kingDown:old?.kingDown===true,isKingDefeated:old?.isKingDefeated===true,
  inSanctuary:old?.inSanctuary===true,
  books:[...(Array.isArray(old?.books)?new Set(old.books.filter(id=>Object.hasOwn(serneldArchive,id))):[])],
  day:Number.isSafeInteger(old?.day)?old.day:clock.day};
 save.data.serneld=state;
 let inside=false,flames=0,wardenOpen=0,nearbyTick=0,postApplied=false,sealCastId=null;
 const units=new Map();
 const caveDefense={x0:25,x1:40,z0:-41,z1:-28};
 const groups=serneldEncounters.map((spec,index)=>{
  const scope=spec.sanctum?sanctuaryId:regionId;
  const encounter=()=>createCombatEncounter({contains:(p,margin)=>inBounds(spec.bounds,p,margin),approachLimit:3.3});
  const flow=encounter(),friendlyFlow=encounter();
  const agents=spec.roles.map((loc,i)=>{
   const role=serneldProfiles[loc.roleTag],gear=item(role.equipment),scale=role.scale??1;
   const profile={...role,...loc,squad:index,basePower:gear.dmg,reach:gear.model==='sword'?role.attackRange:gear.reach,
    radius:.25*scale,height:1.36*scale,contactHeight:.69*scale,powerFactor:1+(role.tier-1)*.16,strafe:i%2?1:-1,
    yaw:spec.sanctum?Math.PI/2:index===2?-Math.PI/2:index===1?Math.atan2(storySites.hearth.x-loc.x,storySites.hearth.z-loc.z):0,abilityId:loc.roleTag.toLowerCase()};
   const unit=spawn(profile,scope,(ctx,base,cast,origin)=>{
    const b=units.get(loc.id)?.combat.body(),actor=units.get(loc.id)?.actor;
    const directional=b&&Math.cos(actor.group.rotation.y-Math.atan2(origin.x-b.x,origin.z-b.z))>.25;
    const magical=cast.skillId.startsWith('wand.');
    let rate=1;
    if(loc.roleTag==='TOMB_WARDEN'&&wardenOpen<=0)rate=0;
    if(loc.roleTag==='HEAVY_INFANTRY'&&directional&&!magical)rate=.15;
    const mage=units.get('serneld:camp-c');
    if(index===1&&i!==2&&mage?.combat.alive()&&mage.combat.team===unit.combat.team&&circle(b,mage.combat.body())<6)rate*=.82;
    if(loc.roleTag==='ROYAL_GUARD'&&!state.kingDown)rate=.38;
    if(loc.roleTag==='SKELETON_KING'&&(!state.sealBroken||cast.castId===sealCastId))rate=0;
    return rate===1?base:{damage:base.damage*rate,absorbed:(base.absorbed??0)+base.damage*(1-rate)};
   });
   units.set(loc.id,unit);return unit;
  });
  return {...spec,flow,friendlyFlow,agents,scope};
 });
 const king=units.get('serneld:king'),guard=units.get('serneld:guard'),warden=units.get('serneld:warden');
 function entry(unit){
  return {id:unit.profile.id,kind:'skeleton',ref:unit.actor,capabilities:{combat:unit.combat,stats:unit.stats},getState:unit.getState,setState:unit.setState,
   setActive:flag=>flag?unit.resume():unit.leave()};
 }
 function setInside(value){
  if(value===inside||!regions.isMounted(sanctuaryId))return false;
  if(value&&!regions.isActive(sanctuaryId)&&!regions.resume(sanctuaryId))return false;
  if(!regions.transfer('player',inside?sanctuaryId:regionId,value?sanctuaryId:regionId))return false;
  inside=value;state.inSanctuary=value;
  for(const group of groups){group.flow.reset();group.friendlyFlow.reset();group.raidFlow?.reset();}
  if(!value)regions.suspend(sanctuaryId);
  return true;
 }
 function transition(value){
  if(!setInside(value))return false;
  teleport(value?sanctuaryArrival:caveReturn);
  save.data.pos=player.pos.toArray();save.data.yaw=player.yaw;save.write();
  return true;
 }
 function ready(){
  for(const {agents,sanctum} of groups)if(!sanctum)for(const a of agents)a.start();
  onGate(state.wardenDefeated);
  return {
   field:groups.filter(g=>!g.sanctum).flatMap(g=>g.agents.map(entry)),
   sanctuary:groups.find(g=>g.sanctum).agents.map(entry)
  };
 }
 function syncPost(){
  if(!state.isKingDefeated||postApplied)return;
  postApplied=true;
  onLiberated();
  for(const g of groups)for(const a of g.agents){
   if(a.profile.tier>2)continue;
   if(a.profile.squad===0){a.leave();continue;}
   a.setEquipment(waitEquipment[item(a.profile.equipment).model]);
  }
 }
 function onHit(hit){
  if(!hit.defeated)return;
  const unit=units.get(hit.targetId);if(unit?.profile.tier<=2)save.write();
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
   state.isKingDefeated=true;syncPost();notify('해방의 진언이 완성됐다.');save.write();
  }
 }
 function onEffect({cast,origin,radius,fieldTag}){
  if(cast.sourceId!=='player'||!cast.mana||fieldTag!=='magic'||!resolver.release(cast))return;
  if(inside&&!state.sealBroken&&circle(origin,storySites.seal)<Math.min(radius,2.25)&&Math.abs(origin.y-12.8)<1.7){
   sealCastId=cast.castId;state.sealBroken=true;notify('옥좌의 결계가 풀렸다. 왕을 직접 타격할 수 있다.');save.write();
  }else if(!inside&&['conduction','burst','erosion'].includes(cast.nature)&&circle(origin,warden.combat.body())<Math.min(radius+1,3.6)&&Math.abs(origin.y-warden.combat.body().y)<2){
   wardenOpen=Math.max(wardenOpen,9);notify('석판의 마력이 갈라졌다.');
  }
 }
 function light(flag){
  if(wardenOpen>0||state.wardenDefeated)return;
  flames|=flag;
  if(flames===3){wardenOpen=12;notify('두 화로가 석판의 마력을 흔든다.');}
 }
 const recipeId='serneld:repair-blade',requirements=[{definitionId:'serneld_bone',quantity:2},{definitionId:'serneld_core',quantity:1}];
 const workbenchClear=()=>!inside&&circle(player.pos,storySites.repair)<2&&
  groups[1].agents.every(a=>!a.combat.alive()||a.combat.team==='player'||circle(player.pos,a.combat.body())>4.5);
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
 function candidate(p){
  const pos=p.pos,options=[];
  function offer(site,verb,label,act,kind='board',itemId,range=2.1){
   const d=circle(pos,site),dy=12.55-(pos.y+.9);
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
    if(!state.books.includes(id)){state.books.push(id);save.write();}
    read(book);
   });
   if(workbenchClear())offer(storySites.repair,'제작','보수검 조립',repair);
   if(state.wardenDefeated)offer(storySites.portal,'진입','잊힌 왕의 지하 성소',()=>transition(true));
   if(!state.wardenDefeated&&!wardenOpen){
    if(!(flames&1))offer(storySites.leftBrazier,'점화','북쪽 마력 화로',()=>light(1));
    if(!(flames&2))offer(storySites.rightBrazier,'점화','남쪽 마력 화로',()=>light(2));
   }
  }
  for(const g of groups)if(inside===!!g.sanctum)for(const a of g.agents){
   if(a.mode!=='down'||a.combat.alive()||a===guard&&!state.kingDown||a.combat.team==='player')continue;
   const id=a.profile.id,receipt=id+(a.profile.tier<=2?':'+state.day:'');
   if(Object.hasOwn(save.data.worldItemClaims??{},receipt))continue;
   const items=rewardFor(a.profile.roleTag).map(([id,n])=>[id===a.profile.equipment?a.equipmentId:id,n]);
   const drop=items[0][0];
   offer(a.combat.body(),'회수',a.profile.name+'의 유류품',()=>{
    if(!a.combat.alive()&&inventory.claimWorldReward(receipt,items).ok)notify(items.map(([i,n])=>item(i).name+' ×'+n).join(' · '));
   },'item',drop);
  }
  return options.sort((a,b)=>a.dist-b.dist)[0]??null;
 }
 function update(dt,t,playerTarget){
  syncPost();
  if(wardenOpen>0&&!(wardenOpen=Math.max(0,wardenOpen-dt)))flames=0;
  if(clock.day>state.day&&!inside&&groups.filter(g=>!g.sanctum).every(g=>!inBounds(g.bounds,player.pos,12))){
   state.day=clock.day;
   for(const g of groups)for(const a of g.agents)if(a.profile.tier<=2&&a.combat.team!=='player'&&a.stats.current('health')===0&&!(state.isKingDefeated&&a.profile.squad===0)){a.start();if(!state.isKingDefeated)a.setEquipment(waitEquipment[item(a.profile.equipment).model]);}
  }
  for(const [index,g] of groups.entries()){
   if(inside!==!!g.sanctum||!regions.isActive(g.scope))continue;
   const dayScout=index===0&&clock.hour>=6&&clock.hour<19;
   const raid=index===0&&!state.isKingDefeated&&clock.hour>=21&&clock.hour<24;
   const activityBounds=state.isKingDefeated&&index===1?caveDefense:g.bounds;
   const raidBounds={...activityBounds,z1:activityBounds.z1+20};
   const territory=raid?raidBounds:activityBounds;
   const target=playerTarget&&(inBounds(territory,playerTarget,2.5)||inside)?playerTarget:
    g.agents.filter(a=>a.combat.alive()&&a.combat.team==='player').map(a=>a.combat.body())[0]??null;
   if(state.isKingDefeated&&index===0)continue;
   for(const [rank,a] of g.agents.entries()){
    if(index===0)a.setPatrol(raid?{x:10+rank*2,z:-12-rank*1.2}:null);
    if(index===0)a.setDormant(dayScout&&a.combat.team!=='player'&&circle(player.pos,a.combat.body())>3.5&&a.mode!=='pursuit'&&a.mode!=='guard'&&!a.casting);
    if(!a.combat.alive()&&a.fallen>=3&&a===guard&&!state.kingDown)a.reactivate(a.combat.team,{repeat:true,amount:1});
    const canSelf=a.profile.recoverable&&a.raised===0&&a.fallen>=(state.isKingDefeated?21:8);
    if(canSelf&&a.combat.team!=='player'&&(!state.isKingDefeated||a.profile.id==='serneld:camp-a'))a.reactivate();
   }
   const select=a=>{
    if(!a.combat.alive())return null;
    const b=a.combat.body();
    const choices=resolver.nearby(a.profile.id,b,inside?25:raid?15:10).filter(x=>inBounds(territory,x,4));
    const chosen=choices.find(x=>x.id!=='player')??choices[0];
    const raw=chosen?{...chosen,...(chosen.id==='player'?{recovering:playerTarget?.recovering}:null)}:null;
    return state.isKingDefeated||index!==1?raw:a.supportTarget(raw);
   };
   const anchor=target&&inBounds(territory,target,2.5)?target:null;
   const flow=raid?g.raidFlow??=(createCombatEncounter({contains:(p,m)=>inBounds(raidBounds,p,m)})):g.flow;
   const hostiles=g.agents.filter(a=>a.combat.team!=='player'),friendlies=g.agents.filter(a=>a.combat.team==='player');
   const engagements=[
    [hostiles,flow.step(dt,anchor,hostiles,{maxConcurrent:index===2?1:2,startGap:.54,targetFor:select})],
    [friendlies,g.friendlyFlow.step(dt,anchor,friendlies,{maxConcurrent:1,startGap:.54,targetFor:select})]
   ];
   for(const [agents,{targets,owners,starter}] of engagements)
    for(const a of agents)a.update(dt,t,targets?.get(a)??null,owners.has(a),a===starter);
  }
  if((nearbyTick+=dt)>.03){nearbyTick=0;draw(t,{state,inside,fieldNear:circle(player.pos,storySites.hearth)<42,lightMask:flames,wardenOpen,king,guard});}
 }
 return {ready,state,onHit,onEffect,candidate,update,units,transition,setInside,syncPost,get inside(){return inside;},contacts:()=>groups.filter(g=>inside===!!g.sanctum).flatMap(g=>g.agents).filter(a=>a.combat.alive()).map(a=>a.combat.body())};
}

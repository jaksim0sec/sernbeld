import {turnFrameTime} from './presentation-turn.js';
import {loadGestureRegistry,gestureSequences} from './gesture-registry.js';
import {gestureRigMetrics,applyGestureTargets,captureGesturePose,blendGesturePose} from './gesture-retarget.js';
import {createGestureProps} from './gesture-props.js';
import {createCarryPresentation,carryActivity,hasCarryPose,applyWeaponCarry} from './weapon-carry.js';
import {createItemRuntime,extendItemDefinitions} from '../../core/shared-items.js';
import {createTrainingDefinitions,trainingWeaponForType} from './training-weapons.js';
import {createSkillRunner,createResourceActionRunner} from '../../core/skill-runner.js';
import {createLabActionPlan,createPlayerSkillAim,labActionPolicy,motionContactActive} from '../../core/combat-actions.js';
import {validManaNature,defaultManaNature} from '../../core/mana-natures.js';
import {productionSkillFragment,skillFragments,fragmentMotionMatches,PLAYER_RECOVERY_RATE,motionRecoveryStart,playerMotionDuration,skillFragmentGrade,skillFragmentIcon,effectResources} from '../../core/skill-fragments.js';

const CATS=[['combat','전투'],['stance','기본 자세'],['reaction','상태 반응'],['social','대화'],['carry','운반'],['life','생활'],['emotion','감정'],['food','식사']];
const TYPES={none:'맨손',sword:'한손검',greatsword:'대검',spear:'장창',wand:'마법봉',bow:'활',hwando:'환도',jochong:'조총'};
const FIELDS={physical:'물리',magic:'마법',healing:'치유',defense:'방어'};
const LABELS={slash:'검 모션 1',backhand:'검 모션 2',cleave:'검 모션 3',dash:'이동 연출',gsweep:'대검 모션 1',gspin:'대검 회전',gslam:'대검 모션 3',bolt:'마력 발현',boltL:'마력 발현 2',thunder:'번개 연출',nova:'마력 확산',shot:'활 모션 1',pierce:'활 모션 2',backstep:'후퇴 연출',rain:'활 연출',bloomcast:'마력 개화',aegis:'보호 마법',mend:'치유 마법',
 idle:'대기',crossed:'팔짱',crossedM:'팔짱 2',clasp:'손 모으기',talk1:'대화 1',talk2:'대화 2',shake:'고개 젓기',glance:'흘깃 보기',chuckle:'작은 웃음',
 walkBox:'큰 짐 운반',walkEmpty:'빈손 걷기',walkParcel:'작은 짐 운반',pick:'짐 들기',put:'짐 내려놓기',turnBox:'짐 든 채 돌기',turnEmpty:'빈손으로 돌기',walk:'걷기',hammer:'망치 작업',toHammer:'작업 시작',fromHammer:'작업 종료',seatIdle:'착석 대기',sit:'앉기',stand:'일어서기',read:'독서',doze:'졸기',push:'밀기',mine:'채광',toMine:'채광 시작',fromMine:'채광 종료',
 surprise:'놀람',think:'생각',sigh:'한숨',laugh:'웃음',look:'둘러보기',tidy:'옷 정리',bento:'도시락',bread:'빵 먹기',drink:'마시기'};
const REACTIONS={hit:'가벼운 반응',heavy:'큰 반응',blast:'마법 충격',stun:'기절 상태'},DIRECTIONS={front:'정면',back:'뒤',left:'왼쪽',right:'오른쪽'};
const NEXT={'claude.life.sit':'claude.life.seatIdle','claude.life.toHammer':'claude.life.hammer','claude.life.toMine':'claude.life.mine'};
const HOLD_END=new Set(['claude.carry.pick']);
const smooth=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};
const label=r=>r.category==='reaction'?REACTIONS[r.reaction]+' · '+DIRECTIONS[r.direction]:LABELS[r.id.split('.').at(-1)]??r.label??r.id;
const text=(el,value)=>{el.textContent=value;return el;};
function element(tag,style='',value=''){const e=document.createElement(tag);e.style.cssText=style;if(value)e.textContent=value;return e;}
const buttonStyle='min-height:var(--seed-touch,2.75rem);border:0;border-radius:.75rem;padding:.65rem .8rem;background:var(--seed-surface-raised,#363636);color:var(--seed-white,#fafafa);font:650 .8rem system-ui;cursor:pointer;text-align:left;';
const selectStyle=buttonStyle+'width:100%;min-width:0;';
const RECOVERY_HURRY=3.5;
export function createGestureLab({T,getActor,getPlayer,setThird,getThird,getWeapons,makeWeapon,solveFoot,moveRoot,combatTurnDuration,groundSurface,isFlat=()=>true,onLabContact,worldEquipment=null,worldGripReady=()=>true,initialQuality=2,onExternalComplete,onExternalInterrupt,externalActive,nextExternalAction}){
 let registry=null,active=null,last=null,lastPose=null,button=null,dialog=null,list=null,category=null,field=null,weapon=null,info=null,loading=null,props=null,sequence=null,paused=false,rate=1,repeat=false,controls=null,tail=null,quality=initialQuality,mana=1;
 // The equipment ledger uses the game's actual item/slot contract, with a
 // disposable save. Reference weapons are not granted to the real inventory.
 const definitions=extendItemDefinitions(createTrainingDefinitions());
 const equipTypes=['none',...Object.keys(trainingWeaponForType)];
 const inventory=worldEquipment?null:createItemRuntime({data:{},write:()=>true},()=>definitions);
 if(inventory){inventory.initialize();for(const id of Object.values(trainingWeaponForType))inventory.add(id);}
 let castSerial=0;
 let externalIntent=null,equippedIntent=null,gear=null,gearActor=null,stance=null,carry=null,stanceClock=0,stanceMove=0,fragmentId=null,effectId=null,casts=0,equipSelect=null,quickWeapons=null,quickSkills=null,quickType=null;
 const equipped=()=>worldEquipment?worldEquipment()?.item??null:inventory.equipped('right')??inventory.equipped('left');
 const weaponType=()=>worldEquipment?worldEquipment()?.type??'none':definitions[equipped()?.definitionId]?.model??'none';
 const worldKey=()=>worldEquipment?.()?.key??null;let gearKey=null;
 const retiredGear=[];
 let effectTeleport=getPlayer().teleportId;
 const currentFragment=()=>skillFragments.get(fragmentId);
 const currentEffect=()=>effectResources.get(effectId);
 const currentSkill=()=>registry?.get((currentFragment()??currentEffect())?.motionId)??null;
 const fragmentForMotion=r=>{const f=skillFragments.getByMotion(r?.id);return fragmentMotionMatches(f,r)?f:null;};
 const effectForMotion=r=>effectResources.getByMotion(r?.id);
 const fragmentLabel=r=>fragmentForMotion(r)?.name??effectForMotion(r)?.name??label(r);
 const compatible=(r,k=weaponType())=>r?.category==='combat'&&r.weaponTypes.includes(k);
 const castAllowed=()=>{const p=getPlayer();return p.mode==='walk'&&!p.dodge&&!p.renderTraversal&&!p.traversal&&!p.swimming&&!p.slide;};
 function status(){return TYPES[weaponType()]+' · '+(currentFragment()?.name??(currentEffect()?'효과 참조 · '+currentEffect().name:'스킬 미장착'));}
 function refreshStatus(){
  if(button){button.textContent='라이브러리';button.title=status();}
  if(equipSelect)equipSelect.value=weaponType();
  const type=weaponType();
  for(const b of quickWeapons?.querySelectorAll('[data-gesture-quick]')??[])b.setAttribute('aria-pressed',String(b.dataset.gestureQuick===type));
  if(!quickSkills)return;
  if(quickType!==type){
   quickType=type;quickSkills.replaceChildren();
   const fragments=skillFragments.list().filter(f=>f.legacyMotionAlias&&f.weaponTypes.includes(type)&&fragmentMotionMatches(f,registry?.get(f.motionId)));
   for(const f of fragments){
    const b=element('button');b.innerHTML=skillFragmentIcon(f.id);b.append(document.createTextNode(f.name));b.type='button';b.dataset.gestureQuickSkill=f.motionId;b.dataset.skillFragmentId=f.id;const grade=skillFragmentGrade(f.id);b.style.setProperty('--rar',grade.color);b.dataset.grade=grade.id;b.title=grade.label;
    b.onclick=()=>equipSkill(f.id);quickSkills.append(b);
   }
   const effects=effectResources.list().filter(e=>e.weaponTypes.includes(type)&&registry?.get(e.motionId));
   for(const e of effects){const b=element('button');b.type='button';b.dataset.gestureQuickEffect=e.id;b.innerHTML=skillFragmentIcon(e.id);b.append(document.createTextNode(e.name+' · 효과'));b.title='효과 참조 · 자원 소비 없음';b.onclick=()=>selectEffect(e.id);quickSkills.append(b);}
   quickSkills.hidden=!fragments.length&&!effects.length;
  }
  for(const b of quickSkills.querySelectorAll('[data-gesture-quick-skill]'))b.setAttribute('aria-pressed',String(b.dataset.skillFragmentId===fragmentId));
  for(const b of quickSkills.querySelectorAll('[data-gesture-quick-effect]'))b.setAttribute('aria-pressed',String(b.dataset.gestureQuickEffect===effectId));
 }
 function retireGear(){
  if(!gear)return;
  gear.setVisible(false);
  if(gear.hasEffects())retiredGear.push(gear);else gear.dispose();
  gear=null;
 }
 function syncGear(force=false){
  const actor=getActor(),type=weaponType(),key=worldKey();if(!actor||!registry)return false;
  if(worldEquipment&&!force&&!active){
   if(gear&&(gearActor!==actor||gearKey!==key)){retireGear();stance=null;carry=null;gearActor=null;gearKey=null;}
   return true;
  }
  if(gearActor===actor&&gearKey===key&&(type==='none'?!gear:gear?.weapon?.userData.sourceWeapon===type))return true;
  if(active)stop();retireGear();stance=null;carry=null;gearActor=actor;gearKey=key;stanceClock=0;stanceMove=0;
  if(type==='none')return true;
  const record=registry.get('claude.stance.'+type);if(!record)throw Error('Missing equipped stance '+type);
  gear=createGestureProps(T,actor,record,{quality,mana,persistent:true,getOrigin:()=>getPlayer().renderPos,getGround:p=>groundSurface?.(p.x,p.z,p.y),...(worldEquipment?{actualWeapon:()=>getWeapons()[worldEquipment()?.side??'right']}:{presentationWeapon:()=>makeWeapon(equipped()?.definitionId)})});
  if(worldEquipment){gear.weapon.visible=false;return true;}
  stance={record,sampler:registry.sample(record.id,{...gestureRigMetrics(T,actor),seatHeight:.53})};
  carry=createCarryPresentation();
  return true;
 }
 function equipWeapon(type){
  if(worldEquipment||!registry||!equipTypes.includes(type)||!getActor())return false;
  if(weaponType()===type)return true;
  stop();const old=equipped();
  if(old&&!inventory.unequipDefinition(old.definitionId).ok)return false;
  if(type!=='none'&&!inventory.equipDefinition(trainingWeaponForType[type],definitions[trainingWeaponForType[type]].preferredSlot).ok)return false;
  if(!compatible(currentSkill(),type)){fragmentId=null;effectId=null;}
  try{syncGear();}catch(e){const item=equipped();if(item)inventory.unequipDefinition(item.definitionId);gear?.dispose();gear=null;stance=null;gearActor=null;fragmentId=null;effectId=null;refreshStatus();console.error('Gesture equipment',e);if(info)info.textContent='장착 실패: '+e.message;return false;}
  refreshStatus();return true;
 }
 function equipSkill(id){
  if(worldEquipment)return false;
  const f=skillFragments.resolve(id,{allowLegacyMotion:true}),r=registry?.get(f?.motionId);
  if(!f||fragmentForMotion(r)!==f||!compatible(r)||!f.weaponTypes.includes(weaponType())){if(info)info.textContent='먼저 호환 무기를 장착해 줘: '+(r?.weaponTypes.map(x=>TYPES[x]).join(', ')??'');return false;}
  if(active)stop();effectId=null;fragmentId=f.id;refreshStatus();if(dialog?.open)dialog.close();return true;
 }
 function selectEffect(id){
  if(worldEquipment)return false;
  const effect=effectResources.resolve(id),record=registry?.get(effect?.motionId);
  if(!effect||!compatible(record)||!effect.weaponTypes.includes(weaponType()))return false;
  if(active)stop();fragmentId=null;effectId=effect.id;refreshStatus();if(dialog?.open)dialog.close();return true;
 }
 const runner=createSkillRunner({spend:()=>true,onStep:step=>{if(!play(step.action,false,false,true,null,step.nature))runner.cancel();}});
 const paidRunner=createResourceActionRunner({stats:getPlayer().stats,onStep:(step,index,receipt)=>{const f=skillFragments.get(step.action);if(!f||f.id!==fragmentId||!play(f.motionId,false,false,true,{step,index,receipt}))paidRunner.cancel();}});
 function attack(options){
  if(worldEquipment)return false;
  const r=currentSkill();
  if(!validManaNature(options?.nature))return false;
  if(!compatible(r)||!castAllowed()||!gear||!carry?.ready||runner.isActive()||paidRunner.isActive()||active||dialog?.open)return false;
  if(options&&labActionPolicy(r)){
   const plan=createLabActionPlan(r,{...options,fragmentId,playerCast:true});if(!plan)return false;
   const result=paidRunner.start(plan);if(!result.ok)return false;
   equippedIntent=createPlayerSkillAim(getPlayer());
   paidRunner.advance(0);if(!active)return false;casts++;return true;
  }
  // Imported clips do not have production balance data yet: use the shared
  // execution runner with an explicitly zero-cost isolated test plan.
  const result=runner.start({duration:r.duration,cost:{stamina:0,mana:0},steps:[{at:0,action:r.id,power:1,mana:0,...(options?.nature===undefined?{}:{nature:options.nature})}]});
  if(!result.ok)return false;
  runner.advance(0);if(!runner.isActive())return false;casts++;return true;
 }
 function carryFrame(step,allowPose=true){
  const p=getPlayer(),actor=getActor();if(!carry||!gear||!actor)return false;
  const type=weaponType(),f=carry.update(step,carryActivity(p),Math.hypot(p.vel.x,p.vel.z));
  gear.setCarryVisibility(f.visible,f.event);
  if(!allowPose||f.activity||!f.weight)return true;
  if(hasCarryPose(type)){applyWeaponCarry(T,actor,type,f,{spine:getThird()});return true;}
  return false;
 }
 function updateTraversal(dt,combat){
  guard(combat);if(registry)syncGear();if(!active){carryFrame(dt,false);gear?.idle(dt);}
 }
 function idleStance(step,combat,motion){
  if(worldEquipment)return;
  const p=getPlayer(),actor=getActor();
  if(!stance||!gear||!actor)return;
  if(carryFrame(step,!combat?.swing&&!actor._schoolyardMotion?.active&&!p.slide))return;
  if(!getThird()||combat?.swing||actor._schoolyardMotion?.active)return;
  // Stationary previews still use allowed(); equipped gear must not lose its
  // grip when the player starts walking or follows uneven ground.
  if(p.mode!=='walk'||!p.onGround||p.renderTraversal||p.traversal||p.swimming||p.slide){stanceMove=1;return;}
  const speed=Math.hypot(p.vel.x,p.vel.z);
  const target=isFlat()?smooth((speed-.08)/.65):1;
  // Time-based easing: fade the stance's body/feet, not the weapon grip.
  stanceMove+=(target-stanceMove)*(1-Math.exp(-step*12));
  if(Math.abs(target-stanceMove)<.001)stanceMove=target;
  stanceClock+=step;
  applyGestureTargets(T,actor,stance.sampler(stanceClock),stance.record,solveFoot,{locomotion:Math.max(stanceMove,motion?.pivotWeight??0)});
 }
 function allowed(){
  const p=getPlayer();return p.mode==='walk'&&p.onGround&&!p.renderTraversal&&!p.traversal&&!p.swimming&&!p.slide&&Math.hypot(p.vel.x,p.vel.z)<=.18&&isFlat();
 }
 function syncControls(){
  if(!controls)return;
  controls.pause.disabled=!active||!!active.cast;controls.pause.textContent=paused?'계속':'일시정지';
  controls.repeat.setAttribute('aria-pressed',String(repeat));controls.repeat.textContent=repeat?'반복 켬':'반복 끔';
  controls.rate.value=String(rate);
 }
 function stop(immediate=true){
  const interrupted=!!active?.paid?.external;
  if(!immediate&&active&&!active.cast&&lastPose?.actor===active.actor){
   paused=false;active.release={from:lastPose,elapsed:0};if(button)button.textContent='제스처 · 종료 중';syncControls();return;
  }
  runner.cancel();paidRunner.cancel();active=null;sequence=null;paused=false;lastPose=null;
  if(props===gear)gear?.finish();else props?.dispose();props=null;tail?.dispose();tail=null;gear?.setVisible(true);
  if(worldEquipment&&gear?.weapon)gear.weapon.visible=false;
  if(interrupted)onExternalInterrupt?.();
  refreshStatus();syncControls();
 }
 function play(id,transition=false,keepSequence=false,cast=false,paid=null,previewNature){
  const record=registry?.get(id),actor=getActor();if(record?.category==='combat'&&!cast)return effectForMotion(record)?selectEffect(id):equipSkill(id);
  if(!record||!actor||!(cast?castAllowed():allowed())){if(info)info.textContent='평지에 멈춘 뒤 다시 선택해 줘.';return false;}
  if(!keepSequence)sequence=null;
  tail?.dispose();tail=null;
  if(!transition)paused=false;
  if(active&&active.actor!==actor)stop();
  if(cast&&(!compatible(record)||!gear||gear.actor!==actor))return false;
  if(!cast&&gear&&props===gear){runner.cancel();gear.finish();props=null;}
  const from=lastPose?.actor===actor?lastPose:captureGesturePose(actor);
  const sampler=registry.sample(id,{...gestureRigMetrics(T,actor),seatHeight:.53});
  actor._schoolyardMotion?.cancel();
  if(!cast&&!getThird())setThird(true,{persist:false});
  const firstContact=cast?record.referencePhases?.find(phase=>phase[3]===1)?.[0]:null;
  const lastContact=cast?record.referencePhases?.findLast(phase=>phase[3]===1)?.[1]:null;
  const fade=firstContact>0&&paid?Math.min(.22*paid.step.speed,firstContact*.8):transition?.18:.22;
  active={id,record,actor,sampler,elapsed:0,from,cast,paid,lastContact,recovery:paid?motionRecoveryStart(record):Infinity,speed:paid?.step.speed??1,teleportId:getPlayer().teleportId,fade};
  // Only explicitly authored combat translation belongs to the world root.
  // Keep anticipation, vertical motion and ordinary stationary previews local.
  const end=record.referenceEnd;
  if(!cast&&!transition&&!keepSequence)last={kind:'clip',id};
  try{
   if(cast){
    if(props&&props!==gear)props.dispose();
    props=gear;gear.setVisible(true);
    const castToken={};active.castToken=castToken;active.serial=++castSerial;
    const p=getPlayer(),intent=paid?.external?externalIntent:paid?equippedIntent:createPlayerSkillAim(p);
    const {yaw,forward,assist,intent:want}=intent.take();
    const accepted=onLabContact?.({kind:'begin',record,castToken,receipt:paid?.receipt,actionId:paid?.step.action??record.id,origin:{x:p.pos.x,y:p.pos.y+.9,z:p.pos.z},forward,assist,intent:want});
    if(paid&&!accepted){stop();return false;}
    const direction=accepted?.forward??forward;
    intent.commit(direction);
    active.yaw=direction&&Math.hypot(direction.x,direction.z)>1e-5?Math.atan2(direction.x,direction.z):yaw+Math.PI;
    active.pitch=Math.atan2(direction.y,Math.hypot(direction.x,direction.z));
    if(moveRoot&&end&&Math.hypot(end[0],end[1])>1e-5){
     const heading=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),active.yaw);
     active.root={x:end[0],z:end[1],progress:0,start:sampler(0,0).hip,heading};
    }
    // Start the wind-up immediately. Stretch only the anticipation when
    // the bounded turn needs longer. Root displacement shares this clock.
    const anticipation=active.root?Math.min(firstContact,record.referencePhases[0][1]):firstContact;
    const turnTime=combatTurnDuration?.(active.yaw,active.pitch)??0;
    if(anticipation>0&&turnTime>0){
     const end=Math.min(anticipation,turnTime*active.speed);
     active.anticipation={end,rate:end/turnTime};
    }
    const mp=paid?.step.mana,neutral=!!paid&&mp===0;
    if(!gear.begin(record,{aim:paid?accepted:null,quality:neutral?0:quality,mana:paid?mp===0?0:Math.min(3,.5+mp/25):mana,neutral,nature:paid?(paid.step.nature??defaultManaNature(record.id)):previewNature,onCombatQuery:query=>onLabContact?.({...query,record,castToken})}))throw Error('Incompatible equipped weapon');
   }
   else {gear?.setVisible(false);if(!props||!props.change(record)){props?.dispose();props=null;props=createGestureProps(T,actor,record,{quality,mana,getOrigin:()=>getPlayer().renderPos});}}
  }catch(error){console.error('Gesture props',error);stop();if(info)info.textContent='원본 소품/이펙트 생성 실패: '+error.message;return false;}
  if(worldEquipment&&gear?.weapon)gear.weapon.visible=false;
  if(button&&!cast)button.textContent=sequence?'제스처 · '+(sequence.index+1)+'/'+sequence.recipe.steps.length:'제스처 · 재생 중';
  syncControls();if(dialog?.open)dialog.close();return true;
 }
 function playSequence(id){
  const recipe=registry&&gestureSequences(registry).find(s=>s.id===id);
  if(!recipe||!allowed())return false;
  sequence={recipe,index:0};
  if(!play(recipe.steps[0].id,false,true)){sequence=null;return false;}
  last={kind:'sequence',id};return true;
 }
 function replayLast(){
  if(last?.kind==='sequence')return playSequence(last.id);
  if(last?.kind==='clip')return play(last.id);
  return false;
 }
 function guard(combat){
  if(!active)return;
  const p=getPlayer(),actor=getActor();
  if((active.paid?.external&&externalActive?.()===false)||(worldEquipment&&gearKey!==worldKey())||active.actor!==actor||active.teleportId!==p.teleportId||!(active.cast?castAllowed():allowed())||(!active.cast&&!getThird())||combat?.swing||actor._schoolyardMotion?.active)stop();
 }
 function motionDelta(action,dt){
  const windup=action.anticipation;
  const turnTime=windup?Math.max(0,(windup.end-action.elapsed)/windup.rate):0;
  const turning=Math.min(turnFrameTime(dt),turnTime);
  const afterTurn=turning===turnTime?dt-turning:0;
  const delta=turning*(windup?.rate??0)+afterTurn*action.speed*(getPlayer().devCastScale??1);
  const tail=delta+(PLAYER_RECOVERY_RATE-1)*Math.max(0,delta-Math.max(0,action.recovery-action.elapsed));
  // Player input during the final recovery plays the rest of it quickly.
  // The authored pose and the ordinary exit fade are unchanged.
  return action.hurry&&action.lastContact!=null&&action.elapsed>=action.lastContact?tail*RECOVERY_HURRY:tail;
 }
 function hurryRecovery(){
  if(!active?.cast||active.lastContact==null||active.elapsed<active.lastContact)return false;
  active.hurry=true;return true;
 }
 // Preserve a real-time .18 s blend at the end of paid recovery, without
 // fading into idle before the authored recovery starts. Other clips are unchanged.
 function prepareRootMotion(dt){
  const a=active,r=a?.root;if(!r||!castAllowed())return null;
  const step=Math.max(0,Math.min(.12,dt));
  // Advance once, using the same hit-stop clock as the visual pose.
  const delta=props?.advance(step)??step;a.preparedDelta=delta;
  const time=Math.min(a.elapsed+motionDelta(a,delta),a.record.duration),hip=a.sampler(time).hip;
  const progress=time>=a.record.duration?1:Math.max(r.progress,Math.min(1,((hip[0]-r.start[0])*r.x+(hip[2]-r.start[2])*r.z)/(r.x*r.x+r.z*r.z)));
  const d=progress-r.progress;r.progress=progress;
  if(d<=0)return null;
  return new T.Vector3(r.x*d,0,r.z*d).applyQuaternion(r.heading);
 }
 function prepareFrame(dt,combat){
  guard(combat);
  const teleport=getPlayer().teleportId;
  if(teleport!==effectTeleport){
   effectTeleport=teleport;
   for(const old of retiredGear)old.dispose();
   retiredGear.length=0;
   gear?.clearEffects();
  }
  for(let i=retiredGear.length-1;i>=0;i--)if(!retiredGear[i].tickTail(dt)){
   retiredGear[i].dispose();retiredGear.splice(i,1);
  }
  if(registry)syncGear();
  if(!active&&paidRunner.isActive())paidRunner.advance(Math.max(0,Math.min(.12,dt)),true);
  const root=prepareRootMotion(dt),approach=active?.cast?combat?.advanceApproach?.(dt,true):null;
  if(moveRoot&&(root||approach))moveRoot((root?.x??0)+(approach?.x??0),(root?.z??0)+(approach?.z??0));
 }
 function update(dt,combat,motion){
  if(!worldEquipment)attach();const step=Math.max(0,Math.min(.12,dt));
  if(!active){
   if(!combat?.swing&&lastPose?.actor===getActor()&&(paidRunner.isActive()||externalActive?.())){
    blendGesturePose(getActor(),lastPose,1);
    getActor().group.updateWorldMatrix(true,true);
    gear?.idle(step);
    return;
   }
   lastPose=null;
   if(tail&&(tail.actor!==getActor()||!allowed()||!tail.tickTail(step))){tail.dispose();tail=null;}
   idleStance(step,combat,motion);gear?.idle(step);if(worldEquipment&&gear?.weapon)gear.weapon.visible=false;return;}
  if(!active.cast)gear?.idle(step);
  const a=active,actor=a.actor;
  try{
   const step=Math.max(0,Math.min(.12,dt));
   if(!a.cast&&(paused||dialog?.open)){
    if(lastPose?.actor===actor){
     blendGesturePose(actor,lastPose,1);actor.group.updateWorldMatrix(true,true);
     for(const item of Object.values(getWeapons()))if(item)item.visible=false;
    }
    return;
   }
   if(a.release){
    a.release.elapsed+=step;const w=1-smooth(a.release.elapsed/.22);
    blendGesturePose(actor,a.release.from,w);actor.group.updateWorldMatrix(true,true);
    if(w>0){for(const item of Object.values(getWeapons()))if(item)item.visible=false;props?.update(Math.min(a.elapsed,a.record.duration));}
    else stop();return;
   }
   const previous=a.elapsed,elapsed=a.preparedDelta??(props?.advance(step)??step);const delta=a.cast?motionDelta(a,elapsed):elapsed*rate;a.preparedDelta=undefined;a.elapsed+=delta;if(a.cast){if(!a.paid)runner.advance(delta);idleStance(step,combat,motion);}
   const base=captureGesturePose(actor),stageDuration=sequence?sequence.recipe.steps[sequence.index].duration:a.record.loop?Infinity:a.record.duration;
   const time=Math.min(a.elapsed,stageDuration);
   const nextAction=a.paid?.external?nextExternalAction?.():paidRunner.nextAction();
   const chained=a.cast&&nextAction&&nextAction!=='thrust';
   // Carry the last non-neutral recovery pose into the next clip. Contacts,
   // hit stop and the root still use the actual authored clock.
   const next=sequence?sequence.recipe.steps[sequence.index+1]?.id:NEXT[a.id];
   const hold=!sequence&&HOLD_END.has(a.id);
   const repeatEnd=!a.cast&&repeat&&!next;
   if(!worldEquipment)for(const item of Object.values(getWeapons()))if(item)item.visible=false;
   poseAuthoredGesture(T,actor,a,solveFoot,base,time,stageDuration,chained,!next&&!hold&&!repeatEnd);
   actor.group.updateWorldMatrix(true,true);
   lastPose=captureGesturePose(actor);props?.update(time,step*(a.cast?1:rate));
   if(props?.ritualFailed){stop();return;}
   if(worldEquipment&&gear?.weapon)gear.weapon.visible=false;
   // One accepted lab contact per cast, only in an authored active phase.
   if(a.cast&&onLabContact&&motionContactActive(a.record,previous,time,props?.impactTime)){
    const p=getPlayer(),forward=new T.Vector3(0,0,1).applyQuaternion(actor.group.quaternion);
    if(skillFragments.getByMotion(a.record.id)?.contactKinds?.includes('melee'))onLabContact({kind:'melee',record:a.record,origin:p.pos,forward,castToken:a.castToken});
   }
   if(hold&&a.elapsed>=stageDuration){a.elapsed=stageDuration;return;}
   if(a.elapsed>=stageDuration){
    if(a.cast){if(!chained)gear.finish();if(worldEquipment&&gear.weapon)gear.weapon.visible=false;props=null;active=null;sequence=null;runner.cancel();refreshStatus();syncControls();const duration=playerMotionDuration(a.record)/a.speed;if(a.paid?.external)onExternalComplete?.(a.paid.index,duration);else if(a.paid&&paidRunner.isActive())paidRunner.completeStage(a.paid.index,duration);}
    else if(next){if(sequence)sequence.index++;if(!play(next,true,!!sequence))stop();}
    else if(repeat){if(!replayLast())stop();}
    else if(props&&a.record.category==='reaction'){props.finish();tail=props;props=null;active=null;sequence=null;lastPose=null;gear?.setVisible(true);refreshStatus();syncControls();}
    else stop();
   }
  }catch(error){console.error('Gesture preview',error);stop();if(info)info.textContent='재생 오류: '+error.message;}
 }
 function option(el,value,title){const o=document.createElement('option');o.value=value;o.textContent=title;el.append(o);}
 function render(){
  list.replaceChildren();if(!registry)return;
  const filters={category:category.value||undefined,fieldTag:field.value||undefined,weaponType:weapon.value||undefined};
  if(category.value==='sequence'){
   const recipes=gestureSequences(registry);info.textContent=recipes.length+'개 · 연속 동작을 한 번에 재생';
   for(const recipe of recipes){
    const b=element('button',buttonStyle,recipe.title);b.type='button';b.dataset.gestureSequence=recipe.id;
    b.append(element('span','display:block;color:#b8b8b8;font-size:.7rem;margin-top:.2rem;',recipe.steps.length+'단계 · '+recipe.steps.reduce((s,x)=>s+x.duration,0).toFixed(1)+'초'));
    b.onclick=()=>playSequence(recipe.id);list.append(b);
   }
   return;
  }
  const records=registry.list(filters);
  info.textContent=status()+' / '+records.length+'개 · 전투는 스킬 장착, 기타 동작은 재생';
  for(const r of records){
   const b=element('button',buttonStyle);b.type='button';b.dataset.gestureId=r.id;
   const title=element('span','display:block;font-weight:700;',label(r));
   const meta=[...r.fieldTags.map(x=>FIELDS[x]??x),...r.weaponTypes.map(x=>TYPES[x]??x),r.loop?'반복':r.duration.toFixed(1)+'초'];
   b.append(title,element('span','display:block;color:#b8b8b8;font-size:.7rem;margin-top:.2rem;',meta.join(' · ')));
   if(r.category==='combat'){const effect=effectForMotion(r);if(effect){b.dataset.effectResourceId=effect.id;b.setAttribute('aria-pressed',String(effectId===effect.id));title.textContent='효과 참조 · '+effect.name;b.insertAdjacentHTML('afterbegin',skillFragmentIcon(effect.id));}else{const f=fragmentForMotion(r);b.disabled=!f;b.dataset.skillFragmentId=f?.id??'';b.setAttribute('aria-pressed',String(!!f&&f.id===fragmentId));title.textContent=(f?.id===fragmentId?'장착됨 · ':'장착 · ')+fragmentLabel(r);if(f){const grade=skillFragmentGrade(f.id);b.dataset.grade=grade.id;b.style.setProperty('--rar',grade.color);b.style.boxShadow='inset 0 -2px 0 var(--rar)';title.title=grade.label;b.insertAdjacentHTML('afterbegin',skillFragmentIcon(f.id));}}}
   b.onclick=()=>play(r.id);list.append(b);
  }
  if(!records.length)list.append(element('p','color:#b8b8b8;','해당 조합의 참조 모션 없음'));
 }
 function makeDialog(){
  if(dialog)return;
  dialog=element('dialog','border:0;border-radius:1.2rem;background:#181818;color:#fafafa;width:min(36rem,calc(100vw - 1.5rem));max-height:85dvh;padding:1rem;box-sizing:border-box;overflow:hidden;');
  dialog.id='gestureLabPicker';dialog.setAttribute('aria-label','제스처 라이브러리');
  const top=element('div','display:flex;align-items:center;justify-content:space-between;gap:.5rem;');
  top.append(element('strong','font-size:1.35rem;font-weight:780;letter-spacing:-.045em;','제스처 라이브러리'));
  const close=element('button',buttonStyle,'닫기');close.onclick=()=>dialog.close();top.append(close);
  const filters=element('div','display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.4rem;margin:.8rem 0;');
  category=element('select',selectStyle);category.setAttribute('aria-label','행동 분류');option(category,'','전체 동작');option(category,'sequence','연속 동작');for(const [k,v] of CATS)option(category,k,v);
  field=element('select',selectStyle);field.setAttribute('aria-label','기술 분야');option(field,'','전체 분야');for(const [k,v] of Object.entries(FIELDS))option(field,k,v);
  weapon=element('select',selectStyle);weapon.setAttribute('aria-label','무기 유형');option(weapon,'','전체 무기');for(const [k,v] of Object.entries(TYPES))option(weapon,k,v);
  for(const el of [category,field,weapon]){el.onchange=()=>{field.disabled=weapon.disabled=category.value==='sequence';render();};filters.append(el);}
  const loadout=element('div','display:grid;grid-template-columns:1fr 1fr;gap:.4rem;margin:.4rem 0;');
  equipSelect=element('select',selectStyle);equipSelect.setAttribute('aria-label','실제 무기 장착');for(const k of equipTypes)option(equipSelect,k,k==='none'?TYPES[k]:definitions[trainingWeaponForType[k]].name);equipSelect.value=weaponType();
  equipSelect.onchange=()=>{equipWeapon(equipSelect.value);render();};
  const clearSkill=element('button',buttonStyle,'스킬 해제');clearSkill.onclick=()=>{stop();fragmentId=null;effectId=null;refreshStatus();render();};loadout.append(equipSelect,clearSkill);
  const actions=element('div','display:flex;gap:.4rem;');
  const replay=element('button',buttonStyle,'다시 재생'),end=element('button',buttonStyle,'재생 중지');
  replay.onclick=replayLast;end.onclick=()=>{stop(false);dialog.close();};actions.append(replay,end);
  const transport=element('div','display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.4rem;margin-top:.4rem;');
  const pause=element('button',buttonStyle,'일시정지'),loop=element('button',buttonStyle,'반복 끔'),speed=element('select',selectStyle);
  speed.setAttribute('aria-label','재생 속도');for(const n of [.5,1,1.5,2])option(speed,String(n),n+'×');
  pause.onclick=()=>{if(!active)return;paused=!paused;syncControls();dialog.close();};
  loop.onclick=()=>{repeat=!repeat;syncControls();};
  speed.onchange=()=>{rate=Number(speed.value);syncControls();};
  controls={pause,repeat:loop,rate:speed};transport.append(pause,loop,speed);syncControls();
  const visuals=element('div','display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.4rem;margin-top:.4rem;');
  const fx=element('select',selectStyle),power=element('select',selectStyle);fx.setAttribute('aria-label','이펙트 품질');power.setAttribute('aria-label','참조 마나');for(const [n,s] of [[2,'이펙트 원본'],[1,'이펙트 낮음'],[0,'이펙트 끔']])option(fx,String(n),s);for(const n of [.5,1,2,3])option(power,String(n),'참조 마나 '+n+'×');fx.value=String(quality);power.value=String(mana);fx.onchange=()=>{quality=Number(fx.value);};power.onchange=()=>{mana=Number(power.value);};visuals.append(fx,power);
  info=element('p','color:#b8b8b8;font-size:.75rem;margin:.65rem 0;','데이터 불러오는 중');
  list=element('div','display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.35rem;overflow:auto;max-height:49dvh;overscroll-behavior:contain;');
  dialog.append(top,loadout,filters,actions,transport,visuals,info,list);document.body.append(dialog);
  // Let keyup bubble to release inputs pressed before opening the selector.
  dialog.addEventListener('keydown',e=>e.stopPropagation());
 }
 async function open(){
  makeDialog();syncControls();document.exitPointerLock?.();if(!dialog.open)dialog.showModal();
  if(registry){render();return;}
  info.textContent='제스처 데이터 불러오는 중';
  try{registry=await (loading??=loadGestureRegistry());render();}
  catch(e){loading=null;info.textContent='로드 실패. 닫고 다시 열어 줘: '+e.message;}
 }
 function attach(){
  if(worldEquipment||button?.isConnected)return;
  const bar=document.getElementById('motionLabPreviews');if(!bar)return;
  for(const legacy of bar.querySelectorAll('[data-motion-preview]'))legacy.remove();
  quickWeapons=element('div');quickWeapons.className='motion-lab-quick-row';quickWeapons.setAttribute('role','group');quickWeapons.setAttribute('aria-label','무기 빠른 장착');
  quickSkills=element('div');quickSkills.className='motion-lab-quick-row';quickSkills.setAttribute('role','group');quickSkills.setAttribute('aria-label','호환 스킬 빠른 장착');quickType=null;
  button=element('button','','라이브러리');button.type='button';button.dataset.gestureLibrary='true';button.onclick=open;quickWeapons.append(button);
  for(const type of equipTypes){
   const b=element('button','',type==='none'?TYPES[type]:definitions[trainingWeaponForType[type]].name);b.type='button';b.dataset.gestureQuick=type;quickWeapons.append(b);
   b.onclick=async()=>{try{registry??=await (loading??=loadGestureRegistry());equipWeapon(type);refreshStatus();}catch(error){loading=null;console.error(error);}};
  }
  // Keep loadout ahead of numeric controls in the unified scrollable lab.
  bar.prepend(quickWeapons,quickSkills);
  refreshStatus();
  bar.addEventListener('click',e=>{if(e.target.closest('[data-motion-preview]'))stop();},true);
 }
 async function load(){registry??=await (loading??=loadGestureRegistry()).catch(error=>{loading=null;throw error;});return registry;}
 function context(){return {weaponType:weaponType(),weaponName:worldEquipment?worldEquipment()?.name:definitions[equipped()?.definitionId]?.name,equipmentKey:worldEquipment?worldKey():equipped()?.definitionId??null,motionRegistry:registry,canExecute:fragment=>!!registry&&(!worldEquipment||!!worldEquipment()&&!!getWeapons()[worldEquipment()?.side??'right'])&&fragment.weaponTypes.includes(weaponType())};}
 function prepareExternal(intent){if(!registry||!castAllowed()||active||paidRunner.isActive()||runner.isActive()||(worldEquipment?!worldEquipment()||!getWeapons()[worldEquipment()?.side??'right']||!worldGripReady():!carry?.ready))return false;try{if(!syncGear(true)||!gear)return false;externalIntent=intent??createPlayerSkillAim(getPlayer());return true;}catch(error){console.error('Authored combat preparation',error);return false;}}
 function playExternal(step,index,receipt){const fragment=productionSkillFragment(step.action,context());if(!fragment||fragment.timing.mode!=='motion'||active||!castAllowed()||!gear||!receipt||(worldEquipment&&gearKey!==worldKey()))return false;return play(fragment.motionId,false,false,true,{step,index,receipt,external:true});}
 return {prepareFrame,update,updateTraversal,stop,hurryRecovery,attach,attack,load,context,prepareExternal,playExternal,equipWeapon,equipSkill,selectEffect,playSequence,get equippedWeapon(){return equipped();},get equippedSkill(){return currentFragment()?.motionId??null;},get selectedEffectId(){return effectId;},get equippedFragmentId(){return fragmentId;},get selectedRecord(){return currentSkill();},get paidActive(){return paidRunner.isActive();},get paidManaActive(){return paidRunner.hasManaCost();},get nextPaidAction(){return paidRunner.nextAction();},get weaponObject(){return gear?.weapon??null;},get castCount(){return casts;},get active(){return active?.id??null;},
  get castFrame(){
   if(!active?.cast)return null;
   const {elapsed,serial,record}=active;
   const phase=record.referencePhases?.find(([from,to])=>elapsed>=from&&elapsed<to)?.[2];
   return {serial,elapsed,phase};
  },get castActive(){return active?.cast===true;},get castYaw(){return active?.yaw??null;},get castPitch(){return active?.pitch??null;},get recovering(){return active?.lastContact!=null&&active.elapsed>=active.lastContact;},get paused(){return paused;},get visuals(){return (props??tail??gear)?.stats()??null;},get sequence(){return sequence?{id:sequence.recipe.id,index:sequence.index}:null;}};
}

 function motionExitFade(action,duration){
  return action.paid&&action.recovery<duration?Math.min(duration-action.recovery,.18*action.speed*PLAYER_RECOVERY_RATE):.18;
 }

export function poseAuthoredGesture(T,actor,a,solveFoot,base,time,stageDuration,chained,exit=true){
   const handoff=chained&&(!a.root||a.root.progress>=1)?Math.min(.16,(stageDuration-a.recovery)*.35):0;
   const blendAt=stageDuration-2*handoff;
   const poseTime=handoff>0&&time>blendAt?time-handoff*((time-blendAt)/(2*handoff))**2:time;
   const sample=a.sampler(poseTime);
   if(a.root){
    // Remove the commanded displacement even if a wall clipped it: the
    // rejected movement must not reappear as a visual lunge through a wall.
    const x=a.root.x*a.root.progress,z=a.root.z*a.root.progress;
    for(const key of ['hip','lf','rf']){sample[key][0]-=x;sample[key][2]-=z;}
   }
   const record=a.record.format==='additive-targets-v1'?{...a.record,handModes:['palm','palm']}:a.record;
   // Only the preview owns the visual pose during playback.

   applyGestureTargets(T,actor,sample,record,solveFoot);
   blendGesturePose(actor,a.from,1-smooth(a.elapsed/a.fade));

   if(Number.isFinite(stageDuration)&&exit&&!chained){const fade=motionExitFade(a,stageDuration);blendGesturePose(actor,base,smooth((a.elapsed-(stageDuration-fade))/fade));}
}

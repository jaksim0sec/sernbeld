import {loadGestureRegistry,gestureSequences} from './gesture-registry.js';
import {gestureRigMetrics,applyGestureTargets,captureGesturePose,blendGesturePose} from './gesture-retarget.js';
import {createGestureProps} from './gesture-props.js';

const CATS=[['combat','전투'],['stance','기본 자세'],['reaction','상태 반응'],['social','대화'],['carry','운반'],['life','생활'],['emotion','감정'],['food','식사']];
const TYPES={none:'맨손',sword:'한손검',greatsword:'대검',spear:'장창',wand:'마법봉',bow:'활'};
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
export function createGestureLab({T,getActor,getPlayer,setThird,getThird,getWeapons,makeWeapon,solveFoot,isFlat=()=>true}){
 let registry=null,active=null,last=null,lastPose=null,button=null,dialog=null,list=null,category=null,field=null,weapon=null,info=null,loading=null,props=null,sequence=null,paused=false,rate=1,repeat=false,controls=null,tail=null,quality=2,mana=1;
 function allowed(){
  const p=getPlayer();return p.mode==='walk'&&p.onGround&&!p.renderTraversal&&!p.traversal&&!p.swimming&&!p.slide&&Math.hypot(p.vel.x,p.vel.z)<=.18&&isFlat();
 }
 function syncControls(){
  if(!controls)return;
  controls.pause.disabled=!active;controls.pause.textContent=paused?'계속':'일시정지';
  controls.repeat.setAttribute('aria-pressed',String(repeat));controls.repeat.textContent=repeat?'반복 켬':'반복 끔';
  controls.rate.value=String(rate);
 }
 function stop(immediate=true){
  if(!immediate&&active&&lastPose?.actor===active.actor){
   paused=false;active.release={from:lastPose,elapsed:0};if(button)button.textContent='제스처 · 종료 중';syncControls();return;
  }
  active=null;sequence=null;paused=false;lastPose=null;props?.dispose();props=null;tail?.dispose();tail=null;
  if(button)button.textContent='신규 모션 전체';syncControls();
 }
 function play(id,transition=false,keepSequence=false){
  const record=registry?.get(id),actor=getActor();if(!record||!actor||!allowed()){if(info)info.textContent='평지에 멈춘 뒤 다시 선택해 줘.';return false;}
  if(!keepSequence)sequence=null;
  tail?.dispose();tail=null;
  if(!transition)paused=false;
  if(active&&active.actor!==actor){props?.dispose();props=null;lastPose=null;}
  const from=lastPose?.actor===actor?lastPose:captureGesturePose(actor);
  const sampler=registry.sample(id,{...gestureRigMetrics(T,actor),seatHeight:.53});
  actor._schoolyardMotion?.cancel();
  if(!getThird())setThird(true,{persist:false});
  active={id,record,actor,sampler,elapsed:0,from,teleportId:getPlayer().teleportId,fade:transition?.18:.22};
  if(!transition&&!keepSequence)last={kind:'clip',id};
  try{
   if(!props||!props.change(record)){props?.dispose();props=null;props=createGestureProps(T,actor,record,{quality,mana});}
  }catch(error){console.error('Gesture props',error);stop();if(info)info.textContent='원본 소품/이펙트 생성 실패: '+error.message;return false;}
  if(button)button.textContent=sequence?'제스처 · '+(sequence.index+1)+'/'+sequence.recipe.steps.length:'제스처 · 재생 중';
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
  if(active.actor!==actor||active.teleportId!==p.teleportId||!allowed()||!getThird()||combat?.swing||actor._schoolyardMotion?.active)stop();
 }
 function update(dt,combat){
  attach();guard(combat);if(!active){if(tail&&(tail.actor!==getActor()||!allowed()||!tail.tickTail(Math.max(0,Math.min(.12,dt))))){tail.dispose();tail=null;}return;}
  const a=active,actor=a.actor;
  try{
   const step=Math.max(0,Math.min(.12,dt));
   if(paused||dialog?.open){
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
   a.elapsed+=(props?.advance(step)??step)*rate;
   const base=captureGesturePose(actor),stageDuration=sequence?sequence.recipe.steps[sequence.index].duration:a.record.loop?Infinity:a.record.duration;
   const time=Math.min(a.elapsed,stageDuration);
   const sample=a.sampler(time);
   const record=a.record.format==='additive-targets-v1'?{...a.record,handModes:['palm','palm']}:a.record;
   // Only the preview owns the visual pose during playback.
   for(const item of Object.values(getWeapons()))if(item)item.visible=false;
   applyGestureTargets(T,actor,sample,record,solveFoot);
   blendGesturePose(actor,a.from,1-smooth(a.elapsed/a.fade));
   const next=sequence?sequence.recipe.steps[sequence.index+1]?.id:NEXT[a.id];
   const hold=!sequence&&HOLD_END.has(a.id);
   const repeatEnd=repeat&&!next;
   if(Number.isFinite(stageDuration)&&!next&&!hold&&!repeatEnd)blendGesturePose(actor,base,smooth((a.elapsed-(stageDuration-.18))/.18));
   actor.group.updateWorldMatrix(true,true);
   lastPose=captureGesturePose(actor);props?.update(time,step*rate);
   if(hold&&a.elapsed>=stageDuration){a.elapsed=stageDuration;return;}
   if(a.elapsed>=stageDuration){
    if(next){if(sequence)sequence.index++;if(!play(next,true,!!sequence))stop();}
    else if(repeat){if(!replayLast())stop();}
    else if(props&&(a.record.category==='combat'||a.record.category==='reaction')){props.finish();tail=props;props=null;active=null;sequence=null;lastPose=null;if(button)button.textContent='신규 모션 전체';syncControls();}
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
  info.textContent=records.length+'개 · 누르면 바로 3인칭 재생 · 원본 소품/개별 이펙트';
  for(const r of records){
   const b=element('button',buttonStyle);b.type='button';b.dataset.gestureId=r.id;
   const title=element('span','display:block;font-weight:700;',label(r));
   const meta=[...r.fieldTags.map(x=>FIELDS[x]??x),...r.weaponTypes.map(x=>TYPES[x]??x),r.loop?'반복':r.duration.toFixed(1)+'초'];
   b.append(title,element('span','display:block;color:#b8b8b8;font-size:.7rem;margin-top:.2rem;',meta.join(' · ')));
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
  dialog.append(top,filters,actions,transport,visuals,info,list);document.body.append(dialog);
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
  if(button?.isConnected)return;
  const bar=document.getElementById('motionLabPreviews');if(!bar)return;
  for(const legacy of bar.querySelectorAll('[data-motion-preview]'))legacy.remove();
  button=element('button','','신규 모션 전체');button.type='button';button.dataset.gestureLibrary='true';button.onclick=open;bar.append(button);
  const direct=[['claude.combat.slash','한손검'],['claude.combat.gsweep','대검'],['claude.combat.bolt','마법'],['claude.combat.shot','활']];
  for(const [id,title] of direct){
   const b=element('button','',title);b.type='button';b.dataset.gestureQuick=id;bar.append(b);
   b.onclick=async()=>{try{registry??=await (loading??=loadGestureRegistry());play(id);}catch(error){loading=null;console.error(error);}};
  }
  bar.addEventListener('click',e=>{if(e.target.closest('[data-motion-preview]'))stop();},true);
 }
 return {guard,update,stop,attach,playSequence,get active(){return active?.id??null;},get paused(){return paused;},get visuals(){return (props??tail)?.stats()??null;},get sequence(){return sequence?{id:sequence.recipe.id,index:sequence.index}:null;}};
}

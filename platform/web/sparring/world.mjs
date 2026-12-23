import {createSession,skills,byKey,preset,records,weapons,MODES} from './session.mjs';
import {createCombatView,thrustPose} from './presentation.mjs';
import {encounters,sparringPartner,townGuard,crowd} from './encounters.mjs';
import {createBystanders} from './bystanders.mjs';
import {physique} from './grades.mjs';
import {createSurvey,shapes,foothold} from './ground.mjs';
import {createWar} from './war.mjs';
import {battles} from './battles.mjs';
import {createStatusView} from './statuses.mjs';
import {natureEffects} from './natures.mjs';
import {createCombatAudio} from '../../../render/combat-audio.mjs';
import {openCombatImpacts} from '../../../render/combat-impacts.mjs';
import {createFlourish} from '../../../render/flourish.mjs';
import {createSkillLibrary} from '../../../src/core/skill-library.js';
import {validateCycle} from '../../../src/core/skill-cycle.js';
import {createSkillWorkbench} from '../../../src/ui/skill-workbench.js';
import {createEntityHealthArcs} from '../../../src/ui/entity-health-arcs.js';
import {slung} from '../../../src/entities/character/worn-arms.js';
import {weaponForType,createWeaponDefinitions} from '../../../src/entities/character/eastern-arms.js';
import {createWeaponDissolve} from '../../../src/entities/character/weapon-dissolve.js';
import {normalizeStudioCharacter,residentHair} from '../../../src/entities/character/appearance.js';
import {dress,createReport,screenSize} from '../../../dom.mjs';
import {createGestureLights} from '../../../src/entities/character/gesture-props.js';
import {createRehearsal} from './rehearsal.mjs';

const found=new Map(),el=id=>{let n=found.get(id);if(!n?.isConnected)found.set(id,n=document.getElementById(id));return n;},defs=createWeaponDefinitions();
const LOAD=70,UNLOAD=110,ASH=.85,lockTime=[0,.16,.5,Infinity,Infinity];
const gameMinute=p=>480+p[3]/60,gameDay=p=>Math.floor(gameMinute(p)/1440);
export async function openWorldCombat({T,render:renderer,scene,camera,host,studio,openStudioPreview,equipment,releaseInput,aim,storage,saveKey,mark=()=>{},notify=()=>{},residents=[],profileOf=()=>null}){
 const d=await createSession({solo:true,flow:true,seed:Date.now()}),cmd=d.command,player=()=>d.state(0),gear=studio.equipped;
 // Original player profile: 4 HP/s, six seconds after the last hit.
 cmd('vital',0,{healthRate:4,healthWait:6});
 const floor=(x,z,y)=>host.floor(x,z,y+.48),impacts=openCombatImpacts(T,scene,camera),statuses=createStatusView(T,scene),flourish=createFlourish(T,scene,floor),soundKey=saveKey+'.sound';
 let quiet=false,graceAge=Infinity,punch=0,surging=false,watching=false,wary=false,held=0,dashing=false;try{quiet=storage.getItem(soundKey)==='off';}catch{}
 const report=createReport(el('status'),document.body.dataset.entry==='diagnostic'),ringAt=new T.Vector3();let ringFill=null;
 const audio=createCombatAudio(camera,{enabled:!quiet}),released=new Map();
 const ray=(a,b)=>{
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],n=Math.hypot(dx,dy,dz);
  return n<.01?1:Math.min(1,host.ray({x:a[0],y:a[1],z:a[2]},{x:dx/n,y:dy/n,z:dz/n},n)/n);
 };
 const people=createBystanders({host,residents,ray});
 const foes=new Map(),records_=new Map(),sites=new Map(),shown=[];
 function intercept(from,to,team,move){
  let best=ray([from.x,from.y,from.z],[to.x,to.y,to.z]),found=best<.999;
  if(!move.multiple)for(let i=0;i<d.count;i++){
   const s=d.state(i);if(!s.present||s.team===team||s.hp<=0||s.dodge>0)continue;
   const dx=to.x-from.x,dz=to.z-from.z,n=dx*dx+dz*dz,k=n?Math.max(0,Math.min(1,((s.x-from.x)*dx+(s.z-from.z)*dz)/n)):0;
   if(k<best&&Math.hypot(from.x+dx*k-s.x,from.z+dz*k-s.z)<=s.radius+move.radius&&Math.abs(from.y-s.y-.9)<1){best=k;found=true;}
  }
  return found?{point:{x:from.x+(to.x-from.x)*best,y:from.y+(to.y-from.y)*best,z:from.z+(to.z-from.z)*best}}:null;
 }
 // A body is heard and raises dust where and as hard as it really lands.
 const touch=(speed,[x,y,z])=>{
  flourish.dust(x,floor(x,z,y)??y-.1,z,Math.min(1.7,speed/4.6));
  audio.play('fall',{x,y,z},0,Math.min(1,speed/7));if(speed>6)punch=Math.max(punch,.35);
 };
 // One pair of lights for everybody's effects, there from the beginning.
 const flashes=createGestureLights(T,scene,2);
 const makeView=(v,level=floor)=>createCombatView(T,v.actor,v.solveFoot,camera,level,{intercept,lights:flashes,touch:level===floor?touch:()=>{},cue:(name,at)=>audio.play(name,at)});
 const view=makeView(studio);
 let loan=null,lentForWar=false,lent=null,activeKey='',lastWeapon='',pending=false,epoch=0,practice=[],practiceWait=0,falling=null,opening=false,generation=0,dirty=[];
 const data={data:{},write(){storage.setItem(saveKey+'.skills',JSON.stringify(this.data));}};
 try{data.data=JSON.parse(storage.getItem(saveKey+'.skills')||'{}');}catch{}
 const library=createSkillLibrary(data);
 const context=()=>{
  const item=gear.weapon(),w=item?.model;
  return {weaponType:w,weaponName:defs[item?.id]?.name??item?.id,equipmentKey:item?(loan?'loan:'+loan:'record:'+item.record):null,
   motionRegistry:records,canExecute:f=>!!item&&f.weaponTypes.includes(w)};
 };
 library.bindEquipmentContext(context);
 const actor=()=>({intellect:10,physicalControl:3,magicControl:3,stamina:host.state()[9],mana:player().mp,maxMana:100});
 const locked=s=>s.hp<=0||s.hold>0||s.stun>0||s.stage>0&&s.age<lockTime[s.stage];
 // A running action does not block the next one: the authority times it.
 function busy(){const s=player();return !!(pending||s.dodge||locked(s));}
 function sync(){
  const {weaponType:w,equipmentKey:key}=context(),current=library.equippedCycle();
  if(!weapons.includes(w)){
   if(activeKey==='unarmed')return true;
   if(!cmd('unarmed',0))return false;
   activeKey='unarmed';lastWeapon=null;return true;
  }
  const signature=JSON.stringify([key,current]);
  if(signature===activeKey)return true;
  const slots=current?.config.slots??[preset(skills.find(f=>f.weapon===w&&f.record))];
  if(!cmd('equip',0,w,slots))return false;
  activeKey=signature;lastWeapon=w;return true;
 }
 function cycleState(){
  const config=library.equippedCycle()?.config,cursor=player().cursor;
  return {config,cursor,current:config?.slots[cursor],next:config?.slots[(cursor+1)%config.slots.length],validation:config&&validateCycle(config,actor(),context())};
 }
 const menuOpen=()=>!el('worldMap').hidden||!el('travel').hidden||!el('bag').hidden||!el('speech').hidden;
 function canAct(air=false){
  const p=host.state();
  return !pending&&!falling&&player().hp>0&&(p[8]||air)&&!p[10]&&!p[11]&&!p[12]&&!menuOpen();
 }
 // Sight lines decide both target choice and melee contact.
 function observe(all=false){
  const p=host.state(),a=[p[0],p[1]+1,p[2]];
  for(const f of foes.values()){
   if(!all&&(d.time+f.seat*2)%6)continue;
   const s=d.state(f.seat);if(s.hp<=0)continue;
   // Whoever stands far from the player still has to see its own opponent.
   const close=Math.hypot(s.x-p[0],s.z-p[2])<=24,clear=close&&ray(a,[s.x,s.y+.95,s.z])>.97;
   if(close){cmd('occlude',0,f.seat,!clear);cmd('occlude',f.seat,0,!clear);}
   if(s.foe>0){
    const q=d.state(s.foe),open=ray([s.x,s.y+.95,s.z],[q.x,q.y+.95,q.z])>.97;
    cmd('occlude',f.seat,s.foe,!open);d.sees(f.seat,open&&Math.abs(s.y-q.y)<1.2+.45*Math.hypot(s.x-q.x,s.z-q.z));
   }else d.sees(f.seat,clear&&Math.abs(s.y-p[1])<1.2+.45*Math.hypot(s.x-p[0],s.z-p[2]));
  }
 }
 function action(k){
  const {[8]:standing}=host.state(),free=!player().id&&!busy(),air=k===1&&!standing;
  if(!canAct(air)||air&&!free||book.isOpen())return false;
  if(k!==3&&!sync()&&!player().id){el('tpBtn').click();return false;}
  const [x,,z]=aim(),p=host.state(),sp=p[9];
  cmd('anchor',0,p[0],p[2],x,z,p[1]);cmd('stamina',0,sp);observe(true);
  cmd('grounded',0,standing);const result=cmd('action',0,air?5:k===1&&dashing&&free?4:k),cost=sp-player().sp;
  if(cost>1e-6)host.payStamina(cost);
  return result===0||result===6;
 }
 const book=createSkillWorkbench({rhythm:true,describeNature:id=>natureEffects[id]?.text??'',fragments:skills,library,actor,context,cycleState,canOpen:()=>canAct()&&!player().id,canCast:()=>canAct(),isBusy:busy,
  enter:releaseInput,leave:releaseInput,inputStamp:()=>epoch,
  equipCycle(id){
   if(!library.equipCycle(id))return {ok:false,reason:'장비가 맞지 않아'};
   activeKey='';return {ok:sync()};
  },castCycle:()=>({ok:action(2),reason:'지금은 시전할 수 없어'})});
 const arcs=createEntityHealthArcs({root:el('labels'),ray:host.ray,view:screenSize,registry:{list(){
  return [...foes.values()].filter(f=>!f.gone&&!f.ally).map(f=>{
   const s=d.state(f.seat);
   return {id:f.id,ref:f.preview.actor,mark:f.mark,capabilities:{combat:{alive:()=>s.hp>0,body:()=>({x:s.x,y:s.y,z:s.z,height:1.75*f.frame.scale})},stats:{current:()=>s.hp,maximum:()=>s.hpMax}}};
  });
 }}});
 for(const type of ['pointerdown','keydown'])addEventListener(type,()=>{if(audio.enabled){impacts.enableSound();audio.unlock();}},{passive:true});

 // Opponents enter the authority only once their body can be drawn.
 async function openFoe(spec,site,group,stage=host){
  const frame=physique(spec),lesser=frame.grade.rank<2;let body=null;
  // The surface poses read the body's own grip on the ground.
  const own={...stage,contacts:()=>body?.host.contacts()??Array(34).fill(0),poseAction:()=>body?.host.poseAction()??null};
  const preview=await openStudioPreview(T,scene,own,{scale:frame.scale,...(spec.look??{profile:normalizeStudioCharacter({body:spec.gender,hair:residentHair(spec.gender,spec.id)}),uniform:spec.uniform??null}),equipment});
  await preview.equipped.loan(weaponForType[spec.weapon]);
  const f={id:spec.id,spec,site,preview,frame,mark:{color:lesser?'#fff':frame.color,label:frame.label,weight:2.1+.5*frame.size},view:makeView(preview),dissolve:createWeaponDissolve(T,preview.actor.group),group,get body(){return body;},stand(x,y,z){if(body)body.place(x,y,z);else body=host.walker(x,y,z,shapes[frame.size]);},ash:0,gone:false,windup:0,x:0,y:0,z:0};
  preview.actor.group.visible=false;rehearsal.order(preview.actor.group);
  return f;
 }
 function closeFoe(f){
  foes.delete(f.id);f.body?.close();if(f.seat!==undefined)statuses.forget(f.seat);f.view.clear();f.dissolve.dispose?.();f.preview.equipped.dispose();f.preview.actor.group.removeFromParent();f.preview.actor.dispose();
 }
 function place(f,x,y,z,fx,fz){
  const {spec}=f,w=defs[weaponForType[spec.weapon]];
  f.seat=d.enlist({group:f.group,team:f.ally?0:1,weapon:spec.weapon,x,y,z,fx,fz,health:spec.health,size:spec.size,grade:spec.grade,scale:spec.scale,standby:spec.standby,keep:spec.keep,strafe:spec.strafe,speed:spec.speed,rest:spec.cooldown,
   opening:spec.opening,power:spec.basePower??0,reach:spec.reach??w.reach,healthRate:f.ally&&!f.war?4:0,healthWait:f.ally&&!f.war?6:0,wits:spec.wits,patterns:spec.patterns});
  f.stand(x,y,z);Object.assign(f,{x,y,z});foes.set(f.id,f);
 }
 function ground(x,z,y){
  for(const top of [y+.48,y+3,y+12,400]){const v=host.floor(x,z,top);if(v!=null)return v;}
  return null;
 }
 async function manage(p){
  if(opening||pending)return;
  for(const site of encounters){
   const distance=Math.hypot(site.x-p[0],site.z-p[2]),state=sites.get(site.id);
   if(!state&&distance<LOAD){
    opening=true;const token=generation;
    try{
     const loaded=await Promise.all(site.opponents.map(spec=>openFoe(spec,site.id)));
     if(token!==generation){for(const f of loaded)closeFoe(f);return;}
     const group=d.territory({x0:site.x-site.half,z0:site.z-site.half,x1:site.x+site.half,z1:site.z+site.half},2,24);
     sites.set(site.id,{group});
     for(const f of loaded){
      const x=site.x+f.spec.dx,z=site.z+f.spec.dz,y=ground(x,z,host.state()[1]);
      f.group=group;place(f,x,y,z,0,1);
      const old=records_.get(f.id);if(old)cmd('wounded',f.seat,old.hp);
      if(old?.hp===0){f.ash=ASH;f.gone=true;}
     }
    }finally{opening=false;}
   }else if(state&&distance>UNLOAD){
    if(state.fight)conclude(site,state,p,false);
    for(const f of [...foes.values()].filter(f=>f.site===site.id)){remember(f);cmd('dismiss',f.seat);closeFoe(f);}
    d.disband(state.group);sites.delete(site.id);
   }
  }
 }
 function remember(f){records_.set(f.id,{hp:d.state(f.seat).hp,day:records_.get(f.id)?.day??null});}
 // A defeated group returns on a later day, never in front of the player.
 function renew(p){
  const day=gameDay(p);
  for(const site of encounters){
   const away=Math.max(Math.abs(p[0]-site.x),Math.abs(p[2]-site.z))>site.half+12;
   for(const spec of site.opponents){
    const old=records_.get(spec.id);if(!old||old.day==null||day<=old.day||!away)continue;
    records_.delete(spec.id);
    const f=foes.get(spec.id);if(!f)continue;
    const x=site.x+spec.dx,z=site.z+spec.dz,y=ground(x,z,f.y);
    cmd('revive',f.seat);cmd('anchor',f.seat,x,z,0,1,y);f.stand(x,y,z);restoreBody(f);
   }
  }
 }
 function restoreBody(f){f.ash=0;f.gone=false;f.dissolve.set(1);f.view.clear();}
 // A guard who reaches the fight becomes a body in the same arena.
 const guardSpec=id=>{const r=residents.find(r=>r.id===id);return r&&{...townGuard(r),look:{...profileOf(id),resident:false}};};
 let ally=null,called=false;
 async function join(g){
  if(called)return;called=true;const token=generation;
  try{
   const f=await openFoe(guardSpec(g.id),null);f.ally=true;
   if(token!==generation||people.joining?.id!==g.id){closeFoe(f);return;}
   f.group=d.territory({x0:-1e6,z0:-1e6,x1:1e6,z1:1e6},1);
   place(f,g.x,g.y,g.z,Math.sin(g.yaw??0),Math.cos(g.yaw??0));
   ally=f;people.joined();for(const s of sites.values())if(s.fight)s.fight.helped=g.id;
  }finally{called=false;}
 }
 function leave(){
  const f=ally,s=d.state(f.seat);ally=null;
  people.released({x:s.x,y:s.y,z:s.z});cmd('dismiss',f.seat);d.disband(f.group);closeFoe(f);
 }
 function conclude(site,state,p,won){
  const {seen,helped,lost}=state.fight;state.fight=null;
  if(won||lost||player().hp<=0)people.report({place:site.name,minute:gameMinute(p),result:won&&!lost?'won':'lost',seen:[...seen],helped});
 }
 // Everything residents may notice, and what will be told about it later.
 function witness(p,next){
  const danger=[],you={x:next[0],y:next[1],z:next[2]};let fighting=false;
  for(const site of encounters){
   const state=sites.get(site.id);if(!state)continue;
   const own=[...foes.values()].filter(f=>f.site===site.id),living=own.filter(f=>d.state(f.seat).hp>0);
   const on=living.length>0&&d.engaged(state.group);
   if(on){
    fighting=true;state.fight??={seen:new Set(),helped:0};
    danger.push({...you,kind:'fight'},...living.map(f=>({x:f.x,y:f.y,z:f.z,kind:'fight'})));
    if(d.time%30===0)for(const id of people.watchers(you))state.fight.seen.add(id);
    if(player().hp<=0)state.fight.lost=true;
   }else if(state.fight)conclude(site,state,p,!living.length);
  }
  if(war.on)for(const f of foes.values())if(f.war)danger.push({x:f.x,y:f.y,z:f.z,kind:'fight'});
  if(practice.length)danger.push({...you,kind:'spar'},...practice.map(f=>({x:f.x,y:f.y,z:f.z,kind:'spar'})));
  people.step(1/60,next,danger);
  if(people.joining&&!ally)join(people.joining).catch(e=>{notify('경비병 합류 실패');console.error(e);});
  if(ally){
   ally.rest=fighting?0:(ally.rest??0)+1/60;
   if(ally.rest>.6&&d.state(ally.seat).hp<=0)rise(ally);
   else if(ally.rest>1.6&&!d.state(ally.seat).stage)leave();
  }
 }
 // Contacts and techniques are drawn once out of sight before they are needed.
 const rehearsal=createRehearsal({T,render:renderer,scene,camera,actor:studio.actor,extra:[order=>{
  const before=new Set(scene.children),y=studio.actor.group.position.y-900;let n=0;
  for(const [skillId,mana] of [['sword.slash',0],['sword.dash',14],['greatsword.gslam',14],['wand.thunder',14]])for(const nature of ['focus','burst','anchor','circulation','erosion','conduction'])if(mana||!n)impacts.hit({quiet:n>1,damage:10,share:.2,mana,skillId,nature,point:{x:0,y,z:0},origin:{x:0,y,z:1},reaction:'heavy',castId:n++});
  for(const o of scene.children)if(!before.has(o)||/^combat-/.test(o.name))order(o);
 }]});
 for(const w of weapons)rehearsal.ask(w);
 const spread=[[0,1],[.6,.8],[-.6,.8],[1,0],[-1,0],[0,-1]];
 const partner=id=>id==='partner'?sparringPartner(loan,skills):crowd.find(o=>o.id===id);
 // w: weapon to borrow, null to stop, or 'crowd' to face several as you are.
 async function trial(w){
  const many=w==='crowd';
  if(pending||falling)return;
  pending=true;releaseInput();book.clearInput();epoch++;
  try{
   if(practice.length)d.disband(practice[0].group);
   for(const f of practice.splice(0)){cmd('dismiss',f.seat);closeFoe(f);}
   if(player().id)cmd('stun',0,1e-6);
   view.clear();activeKey='';
   if(!many){loan=w;await gear.loan(w?weaponForType[w]:null);}
   sync();
   await rehearsal.finish(many?null:w??undefined);
   if(w){
    const opened=await Promise.all((many?crowd:[sparringPartner(w,skills)]).map(o=>openFoe(o,null))),group=d.territory({x0:-1e6,z0:-1e6,x1:1e6,z1:1e6},many?2:1),taken=[],p=host.state(),[ax,,az]=aim(),n=Math.hypot(ax,az)||1,fx=ax/n,fz=az/n;
    for(const f of opened){
    let at=null;
    for(const [side,ahead] of spread){
     if(taken.includes(side+3*ahead))continue;
     const x=p[0]+3.4*(fx*ahead-fz*side),z=p[2]+3.4*(fz*ahead+fx*side),y=host.floor(x,z,p[1]+.8);
     if(y!=null&&Math.abs(y-p[1])<.8&&ray([p[0],p[1]+1,p[2]],[x,y+1,z])>.97){at=[x,y,z];taken.push(side+3*ahead);break;}
    }
    at??=[p[0]+2*fx,p[1],p[2]+2*fz];
    f.group=group;place(f,...at,p[0]-at[0],p[2]-at[2]);practice.push(f);
    }
   }
   el('travel').hidden=true;
  }finally{pending=false;}
 }
 const menu=el('travel').querySelector('.system-menu-body');
 const entry=(text,trialId,fn)=>{
  const b=document.createElement('button');b.type='button';b.className='system-menu-link';if(trialId)b.dataset.trial=trialId;
  b.textContent=text;b.onclick=fn;menu.append(b);
 };
 for(const w of [...weapons,null])entry(w?'대련 · '+defs[weaponForType[w]].name:'대련 종료 · 보유 장비로 복귀',w??'end',()=>trial(w));
 entry('대련 · 여럿과 한꺼번에','crowd',()=>trial('crowd'));
 // Where both sides have their reasons, the player says which one to join.
 for(const [id,b] of Object.entries(battles))for(const side of b.choice?[0,1]:[0]){
  const sides=side?[b.sides[1],b.sides[0]]:b.sides;
  entry('전장 · '+b.name+(b.choice?' · '+sides[0].name+' 편':'')+' ('+sides.map(s=>s.troops.reduce((n,t)=>n+t[1],0)).join(' 대 ')+')','battle-'+id+(side?'-'+side:''),()=>{
   if(war.on){war.end();notify('전장에서 물러났어');el('travel').hidden=true;return;}
   el('travel').hidden=true;war.start({...b,sides,seed:Date.now()>>>0},host.state(),aim()).catch(e=>console.error(e));
  });
 }
 for(const site of encounters)entry(site.name+' 교전지 · 지도에 표시',null,()=>{mark(site.name,site.x,site.z);el('travel').hidden=true;});
 entry('',null,e=>{
  audio.enabled=!audio.enabled;storage.setItem(soundKey,audio.enabled?'on':'off');
  e.currentTarget.textContent='전투 효과음 · '+(audio.enabled?'켜짐':'꺼짐');
 });
 menu.lastElementChild.textContent='전투 효과음 · '+(audio.enabled?'켜짐':'꺼짐');menu.lastElementChild.id='combatSound';
 // Momentum warms the attack button itself: no extra gauge, ring or number.
 const style=document.createElement('style');
 style.textContent=`#atk::before{content:"";position:absolute;inset:0;border-radius:50%;pointer-events:none;z-index:1;
  background:radial-gradient(circle at 50% 62%,rgba(255,214,150,.95),rgba(236,140,74,.72) 58%,rgba(206,96,52,.5));opacity:calc(var(--momentum,0)*.8);transition:opacity .35s ease-out}
  #atk.is-graced::before{animation:combat-graced .5s ease-out}@keyframes combat-graced{0%{opacity:1;filter:brightness(1.5)}}
  #atk.is-surging::before{opacity:.92;filter:brightness(1.12);animation:combat-surging 1.1s ease-in-out infinite}@keyframes combat-surging{50%{filter:brightness(1.4)}}
  #atk.is-loading::after{content:"";position:absolute;inset:0;z-index:2;border-radius:50%;pointer-events:none;background:conic-gradient(rgba(255,214,150,.95) calc(var(--load,0)*360deg),rgba(24,22,28,.42) 0);-webkit-mask:radial-gradient(closest-side,transparent calc(100% - 5px),#000 calc(100% - 4.5px));mask:radial-gradient(closest-side,transparent calc(100% - 5px),#000 calc(100% - 4.5px))}
  #combatSurge{position:fixed;inset:0;pointer-events:none;opacity:0;z-index:2;background:radial-gradient(ellipse at 50% 52%,transparent 56%,rgba(255,186,84,.2) 82%,rgba(246,140,48,.42))}
  .skill-nature-note{color:var(--seed-gray2);font-size:.73rem;line-height:1.35}
  @media(prefers-reduced-motion:reduce){#atk.is-graced::before,#atk.is-surging::before{animation:none}}`;
 document.head.append(style);
 addEventListener('keydown',e=>{
  if(e.code==='Escape'&&book.isOpen()){book.dismiss();return;}
  if(e.repeat||e.target.closest?.('input,select,textarea,[contenteditable]')||!canAct()||book.isOpen())return;
  if(e.code==='KeyK')book.requestCast();
 });
 const overlay=(cls,id)=>{const n=document.createElement('div');n.className=cls;n.id=id;document.body.append(n);return n;};
 const radiance=overlay('','combatSurge'),vignette=overlay('vignette','combatHurt'),fade=overlay('fade','combatFade');fade.style.pointerEvents='none';
 // Holding the attack keeps the string going at its own pace.
 el('atk').addEventListener('pointerdown',e=>{if(e.button===0)held=1;});
 for(const type of ['pointerup','pointercancel','blur'])addEventListener(type,()=>{held=0;});
 addEventListener('keydown',e=>{if(e.code==='KeyJ'&&!e.repeat&&!e.target.closest?.('input,select,textarea,[contenteditable]'))held=1;});
 addEventListener('keyup',e=>{if(e.code==='KeyJ')held=0;});
 function hurt(h,s){
  vignette.style.transition='none';vignette.style.opacity=String(Math.min(1,.35+h.damage/s.hpMax*3));
  void vignette.offsetWidth;vignette.style.transition='opacity .7s';vignette.style.opacity=String(s.hp/s.hpMax<.3?.35:0);
 }
 function present(rows){
  for(const h of rows){
   const body=d.state(h.target),frame=h.target?[...foes.values()].find(f=>f.seat===h.target)?.frame:null;
   const point={x:h.x,y:h.y,z:h.z};
   if(h.link==='block'){
    // Caught by the weapon: steel on steel, and hardly a number.
    audio.play('parry',point,{weapon:lastWeapon??'none',soft:true});flourish.clash(h.x,h.y,h.z,false);if(!h.target)hurt(h,player());continue;
   }
   if(h.link==='shatter'){
    audio.play('parry',point,{weapon:lastWeapon??'none'});audio.play('impact',point,{weapon:lastWeapon??'none',wood:false,magic:false,reaction:'heavy'});flourish.clash(h.x,h.y,h.z);flourish.dust(body.x,body.y,body.z,.8);if(!h.source)punch=1;
    impacts.hit({damage:h.damage,share:h.damage/body.hpMax,scale:Math.sqrt(frame?.scale??1),mana:0,skillId:h.skill.id,nature:h.nature,point,origin:{x:h.ox,y:h.oy,z:h.oz},reaction:'heavy',critical:true,castId:h.serial});continue;
   }
   if(h.link==='parry'||h.link==='reflect'){
    audio.play('parry',point,{weapon:lastWeapon??'none'});flourish.clash(h.x,h.y,h.z);if(!h.source||!h.target)punch=1;continue;
   }
   if(h.link!=='none')statuses.link(h);
   if(!h.stage){
    if(h.target)continue;
    audio.play('evade',point);graceAge=0;
    const b=el('atk');b.classList.remove('is-graced');void b.offsetWidth;b.classList.add('is-graced');continue;
   }
   const held=h.source?[...foes.values()].find(f=>f.seat===h.source)?.spec.weapon:lastWeapon??'none',id=h.source?'training_':gear.weapon()?.id??'';
   audio.play('impact',point,{weapon:held??'none',wood:id.startsWith('training_'),magic:h.paid>0&&h.skill.fieldTag==='magic'||held==='wand',reaction:h.reaction});
   const mine=!h.source&&player();
   if(mine&&mine.act===1&&!mine.link)punch=Math.max(punch,.75);
   // A tossed body is heard when it lands.
   if(h.stage>=3&&!body.lift&&body.size<2)audio.play('fall',point,.62);
   impacts.hit({damage:h.damage,share:h.damage/body.hpMax,scale:Math.sqrt(frame?.scale??1),mana:h.paid,skillId:h.skill.id,nature:h.nature,point:{x:h.x,y:h.y,z:h.z},origin:{x:h.ox,y:h.oy,z:h.oz},reaction:h.reaction,castId:h.serial});
   if(h.target===0)hurt(h,player());
   shown.push(h);if(shown.length>32)shown.shift();
  }
 }
 // What the fight wants of a body, handed to the ground: its own steps walk,
 // pull up or drop off as the place demands, a blow only pushes it.
 function travel(f,s){
  const b=f.body,dx=s.x-f.x,dz=s.z-f.z,n=Math.hypot(dx,dz);let row;
  if(f.hop){
   // Out of a gap it cannot walk out of: one jump to where there is footing.
   const h=f.hop,u=Math.min(1,(h.t+=1/60)/h.time),k=u*u*(3-2*u),at=[h.from[0]+(h.x-h.from[0])*k,h.from[1]+(h.y-h.from[1])*u+Math.sin(Math.PI*u)*h.up,h.from[2]+(h.z-h.from[2])*k];
   if(u<1&&!s.stage)return at;f.hop=null;b.place(h.x,h.y,h.z);return [h.x,h.y,h.z];
  }
  if(s.stage||s.stun||s.id||s.dodge>0){if(s.stage>1&&b.row[12])b.release();row=b.shove(dx,dz);}
  else{
   const goal=s.foe>=0?d.state(s.foe).y-f.y:0;
   row=n>1e-5?b.walk(dx/n,dz/n,n*60,goal):b.walk(0,0,0);
  }
  // No floor anywhere below: it has slipped under the ground. Put it back on top.
  if(!row[12]&&!row[10]&&(d.time+f.seat*3)%10===0&&host.floor(row[0],row[2],row[1]+.8)===null){
   const y=host.floor(row[0],row[2],400);if(y!==null){b.place(row[0],y,row[2]);row=[...row];row[1]=y;row[8]=1;}
  }
  if(!row[8]&&!s.lift&&!row[10]&&Math.hypot(row[0]-f.x,row[1]-f.y,row[2]-f.z)<.012)f.held=(f.held??0)+1;else f.held=0;
  if(f.held>40){
   f.held=0;const to=foothold(host,{x:row[0],y:row[1],z:row[2]},s.foe>=0?d.state(s.foe):null);
   if(to){b.release();f.hop={...to,from:[row[0],row[1],row[2]],t:0,time:.3+.1*to.r,up:.25+.12*to.r+Math.max(0,to.y-row[1])*.35};}
   else{const y=host.floor(row[0],row[2],row[1]+.8);if(y!==null)b.place(row[0],y,row[2]);}
  }
  const free=!!row[8]&&!row[12];if(free!==f.footed)cmd('grounded',f.seat,f.footed=free);
  return row;
 }
 // The ground around a fight is read once and kept while it is of use.
 const known=[];let reading=null;
 function claim(g){if(known.length>=7){d.forget();known.length=0;}const k=d.survey(g);if(k>=0)known.push(g);return k;}
 const war=createWar({T,scene,host,d:Object.assign(d,{claim}),cmd,camera,openFoe,closeFoe,place,drawFoe,makeView,foes,audio,impacts,flourish,notify,player,
  // Nobody goes to war with bare hands.
  async arm(w='sword'){await rehearsal.finish();if(weapons.includes(gear.weapon()?.model))return;loan=lent=w;lentForWar=true;await gear.loan(weaponForType[w]);activeKey='';sync();},
  disarm(){if(!lentForWar)return;lentForWar=false;if(loan===lent){loan=null;gear.loan(null).then(()=>{activeKey='';});}}});
 function readGround(){
  if(reading&&reading.read()){claim(reading);reading=null;}
  if(reading||d.time%20)return;
  for(const f of foes.values()){
   if(f.war)continue;
   const site=encounters.find(e=>e.id===f.site),x=site?.x??f.x,z=site?.z??f.z,half=(site?.half??8)+8;
   if(known.some(g=>g.covers(f.x,f.z,2)))continue;
   const y=ground(x,z,f.y);if(y===null)continue;
   reading=createSurvey(host,known.length&&site&&known.some(g=>g.covers(site.x,site.z,2))?{x:f.x,y:f.y,z:f.z,half:14}:{x,y,z,half});return;
  }
 }
 // A body cannot be walked through; motion along it stays free.
 function slide(p,x,z){
  for(const f of foes.values()){
   const s=d.state(f.seat);if(s.hp<=0||s.stage>=3&&s.size<2||Math.abs(s.y-p[1])>1.5)continue;
   const dx=s.x-p[0],dz=s.z-p[2],n=Math.hypot(dx,dz),into=n?(x*dx+z*dz)/n:0;
   if(n>1e-6&&n<.35+s.radius+.04+Math.hypot(p[5],p[7])*.05&&into>0){x-=dx/n*into;z-=dz/n*into;}
  }
  return [x,z];
 }
 function defeat(){
  if(practice.length){cmd('revive',0,true);for(const f of practice)if(d.state(f.seat).hp<=0)rise(f);notify('대련에서 졌어 · 다시 시작');return;}
  // Original defeat: fade, return to the starting point with full health.
  falling={age:0,moved:false};epoch++;releaseInput();fade.textContent='쓰러졌다…';fade.classList.add('on');
 }
 function rise(f){cmd('revive',f.seat,true);f.down=0;}
 function step(p,mx,mz,run,jump){
  const next=advance(p,mx,mz,run,jump);
  if(!pending&&!menuOpen()&&!book.isOpen())witness(p,next);
  return next;
 }
 function advance(p,mx,mz,run,jump){
  // Menus and the technique editor suspend combat, as in the original.
  book.update();
  if(pending)return p;
  if(menuOpen()||book.isOpen())return host.step(0,0);
  sync();
  readGround();
  if(d.time%30===0||!foes.size){manage(p).catch(e=>{notify('전투 준비 실패');console.error(e);});if(records_.size)renew(p);}
  const a=player(),sp=host.state()[9];
  if(falling){mx=mz=0;run=jump=false;}
  dashing=run&&!!p[8]&&Math.hypot(mx,mz)>.5;
  if(held&&++held>14&&held%5===0)action(1);
  war.step();
  if(!foes.size&&!war.on&&!a.id&&!a.dodge&&!a.stage&&!a.bind&&!a.flow&&!a.wear&&!a.buffer&&!a.delay&&!a.surge&&!a.momentum&&!a.linger&&!a.answer&&!d.projectiles&&a.sp>=100&&sp>=100&&a.mp>=a.mpMax&&a.hp>=a.hpMax)return host.step(mx,-mz,run,jump);
  cmd('stamina',0,sp);cmd('anchor',0,p[0],p[2],0,0,p[1]);cmd('steer',0,mx,mz);cmd('grounded',0,p[8]);
  const from=new Map([...foes.values()].map(f=>[f.seat,f]));
  let next;
  d.worldStep({
   move(i,s){
    if(i===0){
     if(sp-s.sp>1e-6)host.payStamina(sp-s.sp);
     const forced=a.id||s.id||a.dodge||s.dodge||locked(a)||locked(s);
     // A dive falls under the world's own gravity until it lands.
     next=a.act===5&&!p[8]?host.step(0,0):forced?host.motionStep(s.x-p[0],s.z-p[2]):a.bind>0?host.step(0,0):host.step(...slide(p,mx,mz).map((v,k)=>k?-v:v),run,jump);
     return next;
    }
    const f=from.get(i);if(!f)return [s.x,s.y,s.z];
    [f.x,f.y,f.z]=travel(f,s);return [f.x,f.y,f.z];
   },
   obstruct:ray,observe
  });
  dirty.push(...d.hits());
  const after=player();
  if(!falling&&after.hp<=0&&after.age>=1.45&&(!practice.length||(practiceWait+=1/60)>1)){practiceWait=0;defeat();}
  for(const f of foes.values()){
   const s=d.state(f.seat);
   if(s.hp<=0&&practice.includes(f)){f.down=(f.down??0)+1/60;if(f.down>3.4)rise(f);}
   else if(s.hp<=0&&f.site&&records_.get(f.id)?.hp!==0)records_.set(f.id,{hp:0,day:gameDay(p)});
  }
  return next;
 }
 const level=[0,0,0,0,0,0,0,0,1,100,0,0,0];
 const headOf=actor=>(actor.userHead??=new T.Vector3()).setFromMatrixPosition(actor.B.head.matrixWorld);
 // now: how a body stands that no seat in the arena holds.
 function drawFoe(f,p,dt,now=null){
  const s=now??d.state(f.seat),group=f.preview.actor.group,w=f.spec.weapon;
  if(f.gone){group.visible=false;return;}
  group.visible=true;f.preview.actor.setLOD(Math.hypot(s.x-camera.position.x,s.z-camera.position.z)<6?1:2);
  const k=dt>0?1/dt:0,still=s.id||s.stage||f.seen==null;
  const row=now||!f.body?level:f.body.row,held=!!row[12]||!!row[10];
  const vx=still?0:(s.x-f.seen[0])*k,vz=still?0:(s.z-f.seen[1])*k;
  f.vx=(f.vx??0)+(vx-(f.vx??0))*(1-Math.exp(-14*dt));f.vz=(f.vz??0)+(vz-(f.vz??0))*(1-Math.exp(-14*dt));f.seen=[s.x,s.z];
  const mode=MODES[s.mode];
  f.preview.update([s.x,s.y,s.z,p[3],0,still?0:f.vx,row[6],still?0:f.vz,still?1:row[8],100,still?0:row[10],still?0:row[11],still?0:row[12]],dt,thrustPose(s,w),Math.atan2(s.fx,s.fz));
  if(!held||still)f.view.draw(s,dt,w,{actual:f.preview.equipped.weapon()?.root,guard:!['idle','returning'].includes(mode)});
  f.preview.actor.face?.lookAt(!s.stage&&!['idle','returning'].includes(mode)?headOf(studio.actor):null);f.preview.actor.face?.turn(dt,s.stage||s.hp<=0?0:s.id?.35:1);
  const cast=s.id*8+s.remaining;
  if(s.id&&f.windup!==cast){const m=byKey[s.id];if(!f.ally&&!now)impacts.windup(group.position,m.release,!m.speed&&!m.targeted,16);}
  if(f.flung!==undefined&&s.flung>f.flung&&s.lift<.1){flourish.launch(s.x,s.y,s.z);audio.play('toss',group.position);}
  f.flung=s.flung;f.windup=s.id?cast:0;if(now)return;statuses.body(f.seat,s,group.position);
  if(s.hp<=0&&s.age>=1.45){
   if(!f.site)return;
   if(!f.ash)impacts.ash(f.preview.actor);
   f.ash=Math.min(ASH,f.ash+Math.max(dt,1e-6));f.dissolve.set(1-f.ash/ASH);
   if(f.ash>=ASH){f.gone=true;f.view.clear();}
  }
 }
 function render(p,dt){
  if(pending)return;
  rehearsal.tick(d.state(0).id||[...foes.values()].some(f=>!f.gone&&d.state(f.seat).mode>1)?1:4);
  const a=player(),item=gear.weapon(),w=item&&weapons.includes(item.model)?item.model:'none';
  if(!p[12]&&!p[10])view.draw(a,dt,w,{actual:item?.root,rest:false,guard:slung(w)&&wary});
  else view.clear();
  let facing=null,near=7;
  for(const f of foes.values()){if(f.ally)continue;const s=d.state(f.seat),r=Math.hypot(s.x-a.x,s.z-a.z);if(!f.gone&&s.hp>0&&r<near&&!['idle','returning'].includes(MODES[s.mode])){near=r;facing=f;}}
  // Whoever wears a weapon at the side lays a hand on it when it is near a fight.
  wary=slung(w)&&[...foes.values()].some(f=>{if(f.ally||f.gone)return false;const s=d.state(f.seat);return s.hp>0&&s.mode>1&&Math.hypot(s.x-a.x,s.z-a.z)<(w==='jochong'?18:9);});
  if(facing||watching)studio.actor.face?.lookAt(facing?headOf(facing.preview.actor):null);watching=!!facing;studio.actor.face?.turn(dt,a.stage||p[12]||p[10]?0:a.id?.35:1);
  const strong=a.surge>0,body=studio.actor.group.position,power=strong?Math.min(1,a.surge/.7):0;
  if(strong&&!surging){flourish.ignite(body.x,body.y,body.z);audio.play('surge',body);punch=1;}
  if(strong!==surging)el('atk').classList.toggle('is-surging',strong);
  surging=strong;dress(radiance,'opacity',(power*.9).toFixed(2));flourish.surge(dt,strong?body:null,power);
  {
   const m=byKey[a.id],swinging=m&&item?.root&&w!=='bow'&&w!=='none'&&!m.speed&&!/^jochong\.j[sp]/.test(m.id)&&a.time>m.release-.17&&a.time<m.end+.03;
   flourish.follow(swinging?view.edge(item.root):null,!swinging?0:strong?1:a.paid?0:a.link?.3:.5,strong?1:0);
   for(const at of d.turned())flourish.bolt(at);
  }
  statuses.body(0,a,studio.actor.group.position);
  for(const f of foes.values())drawFoe(f,p,dt);
  war.render(p,dt);
  statuses.update(dt);
  // A swing is heard when it is released, not when its wind-up starts.
  for(const [seat,w] of [[0,lastWeapon??'none'],...[...foes.values()].map(f=>[f.seat,f.spec.weapon])]){
   const s=d.state(seat),n=released.get(seat);released.set(seat,s.releases);
   if(n!==undefined&&s.releases>n){
    const shot=/^jochong\.j[fksp]/.test(byKey[s.id]?.id),mouth={x:s.x,y:s.y+1.1,z:s.z};
    if(shot)audio.play('shot',mouth,s.id&&byKey[s.id].id==='jochong.jfire'?.85:1);else audio.play('swing',mouth,w==='jochong'?'greatsword':w,s.paid>=12);
    if(shot&&!seat)punch=1;
    if(!seat&&s.act===5){flourish.dust(s.x+s.fx*.7,s.y,s.z+s.fz*.7,1.5);punch=1;}
   }
  }
  graceAge+=dt;punch=Math.max(0,punch-dt/.3);dress(el('atk'),'--momentum',(a.momentum/100).toFixed(2));
  {const loading=a.load<1&&w==='jochong';if(loading!==el('atk').classList.contains('is-loading'))el('atk').classList.toggle('is-loading',loading);if(loading)dress(el('atk'),'--load',a.load.toFixed(2));}
  present(dirty);dirty=[];impacts.update(dt);flourish.update(dt);
  if(falling){
   falling.age+=dt;
   if(!falling.moved&&falling.age>1){falling.moved=true;host.respawn();cmd('revive',0);view.clear();activeKey='';studio.reset();notify('쓰러져서 시작 지점으로 돌아왔어');}
   if(falling.age>1.5){fade.classList.remove('on');falling=null;}
  }
  book.refreshHud();
  const ring=el('staminaRing'),percent=p[9];
  const tired=percent<100&&!book.isOpen();
  if(tired!==ring.classList.contains('is-visible'))ring.classList.toggle('is-visible',tired);
  dress(ring,'aria-valuenow',String(Math.ceil(percent)));dress(ring,'aria-hidden',String(percent>=100));
  if(tired){
   dress(ringFill??=ring.querySelector('.stamina-fill'),'strokeDashoffset',(100-percent).toFixed(1));
   const anchor=ringAt.copy(studio.actor.group.position);anchor.y+=.95;anchor.project(camera);
   dress(ring,'transform','translate3d('+((anchor.x*.5+.5)*screenSize.width+48).toFixed(1)+'px,'+((.5-anchor.y*.5)*screenSize.height).toFixed(1)+'px,0) translate(-50%,-50%)');
  }
  if(!report.due(performance.now()))return;
  const hostile=[...foes.values()].filter(f=>!f.ally),living=hostile.filter(f=>d.state(f.seat).hp>0);
  const threat=living.map(f=>d.state(f.seat)).find(q=>q.id&&q.time<byKey[q.id].end);
  report.write({threat:threat?byKey[threat.id].id+' '+(byKey[threat.id].release-threat.time).toFixed(3):'',skill:byKey[a.id]?.id??'',hits:a.hits,mana:a.mp,health:a.hp,momentum:a.momentum,hold:a.hold,reaction:a.stage,weapon:item?.model??'',partnerHp:practice.length?d.state(practice[0].seat).hp:'',surge:a.surge?a.surge.toFixed(2):'',act:a.act,link:a.link,lift:a.lift,flights:String(hostile.reduce((n,f)=>n+d.state(f.seat).flung,0)),airborne:String(living.filter(f=>d.state(f.seat).lift>0).length),
   ally:ally?String(d.state(ally.seat).hp):'',guard:String(people.guard),war:war.on?JSON.stringify(war.state):'',status:['bind','flow','wear'].filter(k=>a[k]>0).join(' '),opponents:String(hostile.length),livingOpponents:String(living.length),lastHit:shown.length?JSON.stringify([shown.at(-1).source,shown.at(-1).target,shown.at(-1).skill.id,shown.at(-1).damage]):''});
 }
 // Camera framing reads the same authority state; it never feeds back.
 function focus(p){
  const a=player();
  return {acting:!!(a.id||a.dodge||a.stage),hp:a.hp,lift:a.lift,surge:a.surge>0,punch,pulse:Math.max(0,1-graceAge/.35),targets:[...foes.values()].filter(f=>!f.ally).flatMap(f=>{
   const s=d.state(f.seat),distance=Math.hypot(s.x-p[0],s.z-p[2]);
   return s.hp>0&&Math.abs(s.y-p[1])<4?[{x:s.x,y:s.y,z:s.z,distance,preferred:a.target===f.seat}]:[];
  }).sort((x,y)=>x.distance-y.distance)};
 }
 function snapshot(){
  for(const f of foes.values())if(f.site)remember(f);
  return {version:10,people:people.save(),loan,activeKey,lastWeapon,sites:[...sites].map(([id,s])=>[id,s.group]),state:d.save(),library:data.data,
   roster:[...foes.values()].filter(f=>!f.war).map(f=>({id:f.id,ally:f.ally?people.guard:0,site:f.site,seat:f.seat,group:f.group,ash:f.ash})),records:[...records_]};
 }
 async function restore(saved){
  generation++;while(opening)await new Promise(r=>setTimeout(r,20));
  pending=true;
  try{
   war.end();for(const f of [...foes.values()])closeFoe(f);
   practice=[];ally=null;held=0;surging=false;flourish.clear();el('atk').classList.remove('is-surging');statuses.clear();people.restore(null);falling=null;fade.classList.remove('on');sites.clear();records_.clear();dirty=[];shown.length=0;released.clear();graceAge=Infinity;view.clear();d.reset();cmd('vital',0,{healthRate:4,healthWait:6});activeKey='';
   if(saved?.library){data.data=saved.library;data.write();}
   // Older saves held an input recording; keep their techniques, start rested.
   if(saved?.version!==10){loan=null;await gear.loan(null);return;}
   loan=saved.loan;await gear.loan(loan?weaponForType[loan]:null);
   for(const [id,r] of saved.records)records_.set(id,r);
   const opened=[];
   for(const r of saved.roster){
    const spec=r.site?encounters.find(s=>s.id===r.site)?.opponents.find(o=>o.id===r.id):r.ally?guardSpec(r.ally):partner(r.id);
    if(!spec)throw Error('Unknown opponent '+r.id);
    const f=await openFoe(spec,r.site,r.group);Object.assign(f,{ally:!!r.ally,seat:r.seat,ash:r.ash,gone:r.ash>=ASH});opened.push(f);
   }
   d.restore(saved.state);
   // Those of a battle are not kept; their places are free again.
   {const kept=new Set([0,...opened.map(f=>f.seat)]);for(let i=1;i<d.count;i++)if(!kept.has(i)&&d.state(i).present)cmd('dismiss',i);}
   people.restore(saved.people);
   for(const f of opened){const s=d.state(f.seat);f.stand(s.x,s.y,s.z);Object.assign(f,{x:s.x,y:s.y,z:s.z});foes.set(f.id,f);if(f.ally)ally=f;else if(!f.site)practice.push(f);}
   for(const [id,group] of saved.sites)sites.set(id,{group});
   activeKey=saved.activeKey;lastWeapon=saved.lastWeapon;
  }finally{pending=false;epoch++;}
 }
 return {step,render,book,prepare:()=>rehearsal.finish(weapons.includes(gear.weapon()?.model)?gear.weapon().model:'sword'),overlay:people.overlay,near:people.near,remark:id=>people.remark(id,gameMinute(host.state())),action,player,snapshot,restore,focus,after:()=>arcs.update(camera,'region',!book.isOpen(),performance.now()),
  swing:()=>thrustPose(player(),lastWeapon),get face(){const s=player();return s.id||s.stage?Math.atan2(s.fx,s.fz):null;}};
}

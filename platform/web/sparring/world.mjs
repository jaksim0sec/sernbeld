import {createSession,skills,byKey,preset,records,weapons} from './session.mjs';
import {createCombatView,thrustPose} from './presentation.mjs';
import {createSkillLibrary} from '../../../src/core/skill-library.js';
import {validateCycle} from '../../../src/core/skill-cycle.js';
import {createSkillWorkbench} from '../../../src/ui/skill-workbench.js';
import {createEntityHealthArcs} from '../../../src/ui/entity-health-arcs.js';
import {trainingWeaponForType,createTrainingDefinitions} from '../../../src/entities/character/training-weapons.js';
import {normalizeStudioCharacter} from '../../../src/entities/character/appearance.js';

const el=id=>document.getElementById(id),defs=createTrainingDefinitions();
export async function openWorldCombat({T,scene,camera,host,studio,openStudioPreview,equipment,releaseInput,aim,storage,saveKey}){
 const d=await createSession(),cmd=d.command,player=()=>d.state(0),gear=studio.equipped;
 const floor=(x,z,y)=>host.floor(x,z,y+.48);
 const makeView=v=>createCombatView(T,v.actor,v.solveFoot,camera,floor);
 const view=makeView(studio);
 let partner=null,otherView,otherY,loan=null,activeKey='',lastWeapon='',pending=false,epoch=0;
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
 function busy(){const s=player();return !!(pending||s.id||s.dodge||s.hp<=0||s.stun||s.stage>=3);}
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
 function canAct(){
  const p=host.state();
  return !pending&&player().hp>0&&p[8]&&!p[10]&&!p[11]&&!p[12]&&el('worldMap').hidden&&el('travel').hidden&&el('bag').hidden&&el('speech').hidden;
 }
 function face(){
  const [x,,z]=aim(),p=host.state();
  cmd('anchor',0,p[0],p[2],x,z);
  if(!partner)cmd('anchor',1,p[0]+x*1000,p[2]+z*1000);
 }
 function action(k){
  if(!canAct()||book.isOpen())return false;
  if(k!==3&&!sync()){el('tpBtn').click();return false;}
  face();
  const sp=host.state()[9];cmd('stamina',0,sp);
  const result=cmd('action',0,k),cost=sp-player().sp;
  if(cost>1e-6)host.payStamina(cost);
  return result===0||result===6;
 }
 const book=createSkillWorkbench({fragments:skills,library,actor,context,cycleState,canOpen:canAct,canCast:canAct,isBusy:busy,
  enter:releaseInput,leave:releaseInput,inputStamp:()=>epoch,
  equipCycle(id){
   if(!library.equipCycle(id))return {ok:false,reason:'장비가 맞지 않아'};
   activeKey='';return {ok:sync()};
  },castCycle:()=>({ok:action(2),reason:'지금은 시전할 수 없어'})});
 const arcs=createEntityHealthArcs({root:el('labels'),ray:host.ray,registry:{list(){
  if(!partner)return [];
  const s=d.state(1);
  return [{id:'partner',ref:partner.actor,capabilities:{combat:{alive:()=>s.hp>0,body:()=>({x:s.x,y:otherY,z:s.z,height:1.75})},stats:{current:()=>s.hp,maximum:()=>100}}}];
 }}});
 async function attach(w){
  if(!partner){
   partner=await openStudioPreview(T,scene,host,{profile:normalizeStudioCharacter({body:'male'}),equipment});
   otherView=makeView(partner);
  }
  await partner.equipped.loan(trainingWeaponForType[w]);
 }
 async function trial(w){
  if(pending)return;
  pending=true;releaseInput();book.clearInput();epoch++;
  try{
   view.clear();otherView?.clear();d.reset();activeKey='';loan=w;
   await gear.loan(w?trainingWeaponForType[w]:null);sync();
   if(w){
    await attach(w);
    const p=host.state(),[x,,z]=aim(),len=Math.hypot(x,z)||1;
    const bx=p[0]+2*x/len,bz=p[2]+2*z/len;
    otherY=floor(bx,bz,p[1])??p[1];
    cmd('anchor',0,p[0],p[2],x,z);cmd('anchor',1,bx,bz,-x,-z);
    const f=skills.find(f=>f.weapon===w&&f.record);
    cmd('equip',1,w,[preset(f)]);
   }else if(partner){
    partner.equipped.dispose();partner.actor.group.removeFromParent();partner.actor.dispose();partner=otherView=null;
   }
   el('travel').hidden=true;
  }finally{pending=false;}
 }
 const menu=el('travel').querySelector('.system-menu-body');
 for(const w of [...weapons,null]){
  const b=document.createElement('button');b.type='button';b.className='system-menu-link';b.dataset.trial=w??'end';
  b.textContent=w?'대련 · '+defs[trainingWeaponForType[w]].name:'대련 종료 · 보유 장비로 복귀';
  b.onclick=()=>trial(w);menu.append(b);
 }
 const hint=document.createElement('p');hint.textContent='J 기본 공격 · K 마법진 · Shift 회피 · U/O/P 상대 공격 / 기술 / 회피';menu.append(hint);
 addEventListener('keydown',e=>{
  if(e.code==='Escape'&&book.isOpen()){book.dismiss();return;}
  if(e.repeat||e.target.closest?.('input,select,textarea,[contenteditable]')||!canAct()||book.isOpen())return;
  if(e.code==='KeyK')book.requestCast();
  const k=['KeyU','KeyO','KeyP'].indexOf(e.code)+1;
  if(k&&partner){
   const a=player(),b=d.state(1);cmd('anchor',1,b.x,b.z,a.x-b.x,a.z-b.z);cmd('action',1,k);
  }
 });
 function step(p,mx,mz,run,jump){
  if(pending)return p;
  sync();book.update();
  const a=player();
  if(!partner&&!a.id&&!a.dodge&&!a.stage&&!a.buffer&&!a.delay&&a.sp>=100&&a.mp>=100)return host.step(mx,-mz,run,jump);
  const b=d.state(1),sp=host.state()[9];
  if(Math.abs(a.sp-sp)>1e-6)cmd('stamina',0,sp);
  const forced=a.id||a.dodge||a.stage>=2||!a.hp;
  let next;
  d.worldStep((s,t)=>{
   if(sp-s.sp>1e-6)host.payStamina(sp-s.sp);
   next=forced?host.motionStep(s.x-a.x,s.z-a.z):host.step(mx,-mz,run,jump);
   let bx=t.x,bz=t.z;
   if(partner){
    const y=floor(bx,bz,otherY);
    if(y==null||Math.abs(y-otherY)>.48){bx=b.x;bz=b.z;}else otherY=y;
   }
   let obstructed=false;
   if(partner&&(s.id||t.id)){
    const dx=bx-next[0],dy=otherY-next[1],dz=bz-next[2],dist=Math.hypot(dx,dy,dz);
    obstructed=dist>.01&&host.ray({x:next[0],y:next[1]+.85,z:next[2]},{x:dx/dist,y:dy/dist,z:dz/dist},dist)<dist-.01;
   }
   return [next[0],next[2],bx,bz,obstructed];
  });
  return next;
 }
 function render(p,dt){
  if(pending)return;
  const a=player(),item=gear.weapon();
  if(item&&weapons.includes(item.model)&&!p[12]&&!p[10])view.draw(a,dt,item.model,item.root);
  else view.clear();
  if(partner){
   const b=d.state(1),w=d.kit(1).w;
   partner.update([b.x,otherY,b.z,p[3],0,0,0,0,1,1,0,0,0],dt,thrustPose(b,w),Math.atan2(b.fx,b.fz));
   otherView.draw(b,dt,w,partner.equipped.weapon()?.root);
  }
  book.refreshHud();
  const ring=el('staminaRing'),percent=p[9];
  ring.classList.toggle('is-visible',percent<100&&!book.isOpen());
  ring.setAttribute('aria-valuenow',Math.ceil(percent));ring.setAttribute('aria-hidden',String(percent>=100));
  ring.querySelector('.stamina-fill').style.strokeDashoffset=100-percent;
  const anchor=studio.actor.group.position.clone();anchor.y+=.95;anchor.project(camera);
  ring.style.transform='translate3d('+((anchor.x*.5+.5)*innerWidth+48)+'px,'+((.5-anchor.y*.5)*innerHeight)+'px,0) translate(-50%,-50%)';
  Object.assign(el('status').dataset,{skill:byKey[a.id]?.id??'',hits:a.hits,mana:a.mp,partnerHp:partner?d.state(1).hp:'',weapon:item?.model??''});
 }
 function snapshot(){return {loan,otherY,activeKey,lastWeapon,recording:d.save(),library:data.data};}
 async function restore(saved){
  await trial(saved?.loan??null);
  if(!saved)return;
  data.data=saved.library;data.write();d.restore(saved.recording);otherY=saved.otherY;activeKey=saved.activeKey;lastWeapon=saved.lastWeapon;
 }
 return {step,render,book,action,player,snapshot,restore,after:()=>arcs.update(camera,'region',!book.isOpen(),performance.now()),
  swing:()=>thrustPose(player(),lastWeapon),get face(){const s=player();return s.id||s.stage?Math.atan2(s.fx,s.fz):null;}};
}

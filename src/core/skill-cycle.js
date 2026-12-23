import {cycleFragmentProfile,storableSkillFragment,productionSkillFragment} from './skill-fragments.js';
import {validManaNature} from './mana-natures.js';
import {weightedMana,validateStoredSkill} from './skill-engine.js';
import {skillActorFromStats} from './entity-stats.js';

const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const only=(x,fields)=>Object.keys(x).every(k=>fields.includes(k));
const nonnegative=x=>Number.isFinite(x)&&x>=0;
const copy=x=>JSON.parse(JSON.stringify(x));
const FREE_ACTOR={stamina:Number.MAX_SAFE_INTEGER,mana:Number.MAX_SAFE_INTEGER,maxMana:Number.MAX_SAFE_INTEGER,physicalControl:3,magicControl:3};
export function cycleCapacity(intellect){
 const cap=Math.floor(40+2*intellect);
 return nonnegative(intellect)&&Number.isSafeInteger(cap)?cap:null;
}
export function cycleActorFromStats(stats,mastery){
 return {...skillActorFromStats(stats,mastery),intellect:stats.snapshot().attributes.intellect};
}
export const slotMana=slot=>slot.manaPerRepeat*slot.repeat;
function validate(config,actor,context,live){
 const errors=[];let used=0;
 const capacity=live?cycleCapacity(actor?.intellect):null;
 if(live&&(capacity===null||!nonnegative(actor?.maxMana)||!Number.isSafeInteger(actor?.physicalControl)||actor.physicalControl<0))errors.push('invalid actor');
 if(!record(config)||!only(config,['discipline','slots'])||config.discipline!=='physical'||!Array.isArray(config.slots)||!config.slots.length)
  return {ok:false,errors:[...errors,'invalid cycle'],used,capacity};
 for(const [i,s] of config.slots.entries()){
  const prefix='slot '+(i+1)+': ';
  if(!record(s)||!only(s,['fragmentId','manaPerRepeat','repeat','manaNature','tempo','focused'])){errors.push(prefix+'invalid slot');continue;}
  const policy=cycleFragmentProfile(s.fragmentId),fragment=live?productionSkillFragment(s.fragmentId,context):storableSkillFragment(s.fragmentId);
  if(!policy||!fragment){errors.push(prefix+'unsupported action');continue;}
  if(!Number.isSafeInteger(s.manaPerRepeat)||s.manaPerRepeat<policy.minMana||s.manaPerRepeat>policy.maxMana)errors.push(prefix+'invalid mana');
  if(!Number.isSafeInteger(s.repeat)||s.repeat<1||s.repeat>policy.maxRepeat)errors.push(prefix+'invalid repeat');
  if(s.tempo!==undefined&&!['steady','quick','gathered'].includes(s.tempo))errors.push(prefix+'invalid tempo');
  if(s.focused!==undefined&&typeof s.focused!=='boolean')errors.push(prefix+'invalid distribution');
  if(!validManaNature(s.manaNature))errors.push(prefix+'invalid mana nature');
  if(Number.isSafeInteger(s.manaPerRepeat)&&s.manaPerRepeat>0&&Number.isSafeInteger(s.repeat)&&s.repeat>0){
   const cost=slotMana(s);used+=cost;
   if(live&&cost>actor?.maxMana)errors.push(prefix+'mana exceeds maxMana');
  }
  if(live&&s.repeat>Math.min(3,1+actor?.physicalControl))errors.push(prefix+'insufficient physicalControl for repeat');
 }
 if(!Number.isSafeInteger(used))errors.push('invalid cycle cost');
 if(live&&capacity!==null&&used>capacity)errors.push('cycle capacity exceeded');
 return {ok:errors.length===0,errors,used,capacity};
}
export const validateStoredCycle=config=>validate(config,null,null,false);
export const validateCycle=(config,actor,context)=>validate(config,actor,context,true);
export function slotSkillConfig(slot){
 return {discipline:'physical',baseAction:slot.fragmentId,repeat:slot.repeat,speed:1,power:1,manaInjection:slotMana(slot),energyDistribution:'even',...(slot.manaNature===undefined?{}:{manaNature:slot.manaNature})};
}
export function previewLegacyCycle(config,actor,context){
 if(!validateStoredSkill(config,FREE_ACTOR).ok)return {ok:false,config:null,errors:['invalid legacy skill']};
 const actions=config.actions??[{action:config.baseAction,repeat:config.repeat,speed:config.speed,power:config.power,manaNature:config.manaNature,share:100}];
 const allocations=weightedMana(actions,config.manaInjection),errors=[];
 const slots=actions.map((a,i)=>{
  if(allocations[i]%a.repeat!==0)errors.push('slot '+(i+1)+': uneven legacy mana requires editing');
  if(!config.actions&&config.energyDistribution==='last'&&a.repeat>1&&allocations[i]>0)errors.push('slot '+(i+1)+': last-only mana requires editing');
  if(a.speed!==1||a.power!==1)errors.push('slot '+(i+1)+': speed/power reset requires confirmation');
  return {fragmentId:a.action,manaPerRepeat:allocations[i]/a.repeat,repeat:a.repeat,...(a.manaNature===undefined?{}:{manaNature:a.manaNature})};
 });
 const next={discipline:'physical',slots},result=validateCycle(next,actor,context);
 return {ok:result.ok&&!errors.length,config:next,errors:[...errors,...result.errors],used:result.used,capacity:result.capacity};
}
// Selection only: payment, timing, contact, refunds remain owned by paid runner.
export function createSkillCycle({stats,mastery=()=>({}),context=()=>undefined,start,isBusy=()=>false}){
 if(!stats||typeof start!=='function')throw TypeError('Cycle requires live execution');
 let config=null,cursor=0,epoch=0,starting=false;
 const validateNow=c=>validateCycle(c,cycleActorFromStats(stats,mastery()),context());
 const busy=()=>starting||isBusy();
 const state=()=>({config:config?copy(config):null,cursor,current:config?copy(config.slots[cursor]):null,next:config?copy(config.slots[(cursor+1)%config.slots.length]):null,validation:config?validateNow(config):null});
 function install(next,checkLive){
  if(busy())return {ok:false,reason:'busy'};
  if(next!==null){const v=checkLive?validateNow(next):validateStoredCycle(next);if(!v.ok)return {ok:false,reason:v.errors.join(', ')};}
  config=next===null?null:copy(next);cursor=0;epoch++;return {ok:true};
 }
 return {state,equip:next=>install(next,true),load:next=>install(next,false),
  reset(){if(busy())return false;cursor=0;epoch++;return true;},
  cast(options={}){
   if(busy())return {ok:false,reason:'busy'};
   if(!config)return {ok:false,reason:'no equipped cycle'};
   const v=validateNow(config);if(!v.ok)return {ok:false,reason:v.errors.join(', ')};
   const index=cursor,version=epoch,slot=config.slots[index];
   if(stats.current('mana')<slotMana(slot))return {ok:false,reason:'insufficient mana'};
   let advanced=false;starting=true;
   try{return start(slotSkillConfig(slot),{...options,onRelease:(step,stage)=>{
    if(!advanced&&version===epoch){advanced=true;cursor=(index+1)%config.slots.length;}
    options.onRelease?.(step,stage);
   }});}finally{starting=false;}
  }
 };
}

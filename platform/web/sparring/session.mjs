import boot from '../../../native/shared-runtime/build/sparring/duel.mjs';
import {skillFragments,cycleFragmentProfile,motionRecoveryStart,basicFragmentForWeapon} from '../../../src/core/skill-fragments.js';
import {TARGETING,DODGE} from '../../../src/core/combat-control.js';
import {MANA_NATURES} from '../../../src/core/mana-natures.js';
import {createTrainingDefinitions,trainingWeaponForType} from '../../../src/entities/character/training-weapons.js';
import attacks from '../../../assets/motions/claude-v1/combat.json' with {type:'json'};
import reactions from '../../../assets/motions/claude-v1/reactions.json' with {type:'json'};
import stances from '../../../assets/motions/claude-v1/stances.json' with {type:'json'};
export const records=new Map([...attacks,...reactions,...stances].map(m=>[m.id,m]));
export const weapons=Object.keys(trainingWeaponForType),natures=MANA_NATURES;
const defs=createTrainingDefinitions(),wp=w=>defs[trainingWeaponForType[w]];
// Contact geometry from combat-actions and gesture-props. One receipt per
// target per repetition, including multiple active phases of the same swing.
const shapes={
 'greatsword.gsweep':{dot:.15},'greatsword.gspin':{dot:-1},
 'greatsword.gslam':{shape:2,range:2.2,radius:1.4,growth:.9,release:.46},
 'bow.shot':{shape:1,release:.27},'bow.pierce':{shape:1,release:.45},
 'bow.backstep':{shape:1,release:.35},'bow.rain':{shape:2,range:6,radius:1,growth:.4,release:.39},
 'wand.bolt':{shape:1},'wand.boltL':{shape:1},
 'wand.thunder':{shape:2,range:4.2,radius:1.2,growth:1,release:.42},
 'wand.nova':{shape:3,radius:1.6,growth:1.4},
 'wand.bloomcast':{shape:2,range:4.8,radius:2.3*.8,growth:2.3*.3,release:.66}
};
export const skills=skillFragments.list().filter(f=>f.id!=='wand.reassemble').map((f,i)=>{
 const weapon=f.weaponTypes[0]??'sword',record=records.get(f.motionId);
 const active=record?.referencePhases.filter(p=>p[3])??[[f.timing.start,f.timing.interval]];
 return {...f,...cycleFragmentProfile(f.id),key:i+1,weapon,record,active,
  shape:0,range:8,radius:.35+.06,growth:0,dot:.4,release:active[0][0],...shapes[f.id]};
});
const staff={...skills[0],key:skills.length+1,id:'staff.basic',weapon:'wand',basePower:wp('wand').dmg};
export const byKey=[null,...skills,staff];
const basic=w=>w==='wand'?staff.key:skills.find(f=>f.id===basicFragmentForWeapon(w)).key;
export const preset=f=>({fragmentId:f.id,manaPerRepeat:f.minMana,repeat:1,manaNature:'focus'});
export const hz=60;
const fields='x z fx fz hp mp sp cursor id time stage side age hits releases dodge damage nature paid tx tz delay remaining weapon buffer awayX awayZ stun'.split(' ');
export async function createSession(config={}){
 const m=await boot(),c={intellect:10,recovery:10,control:3,health:100,stamina:100,separation:2,...config};
 const cos=d=>Math.cos(d*Math.PI/180);
 m._controls(1/hz,TARGETING.meleeMagnet,TARGETING.closeRange,cos(TARGETING.meleeHalfAngle),cos(TARGETING.rangedHalfAngle),TARGETING.rangedRange,DODGE.duration,DODGE.evade,DODGE.distance,DODGE.stamina,DODGE.buffer,DODGE.cooldown,2.6);
 const blast=records.get('claude.reaction.blast.front.sword');
 for(const [k,name] of ['hit','heavy','blast','blast'].entries()){
  const r=records.get('claude.reaction.'+name+'.front.sword');
  m._response(k+1,k===3?blast.referencePhases.find(p=>p[2]==='Down')[1]:r.duration,[.16,.5,r.duration,r.duration][k],[0,.32,1.62,1.62][k],k<2?.5:.74);
 }
 for(const f of byKey.slice(1)){
  const r=f.record,end=f.active.at(-1)[1],duration=r?.duration??end+f.timing.recovery;
  if(m._define(weapons.indexOf(f.weapon)+1,f.shape,f.minMana,f.maxMana,f.maxRepeat,f.basePower??wp(f.weapon).dmg,f.staminaBase,wp(f.weapon).reach,f.range,f.radius,f.growth,f.dot,duration,f.release,end,r?motionRecoveryStart(r):end,r?.referenceEnd[1]??0)!==f.key)throw Error('Invalid move catalog');
 }
 const state=i=>Object.fromEntries(fields.map((name,k)=>[name,m._value(i,k)]));
 let time=0,events=[],kits=[];
 function reset(){
  m._reset(c.intellect,c.recovery,c.control,c.health,c.stamina,c.separation);
  time=0;events=[];kits=[];
 }
 const methods={
  equip(i,w,slots){
   if(!weapons.includes(w)||!Array.isArray(slots)||!slots.length)return 0;
   m._clearSlots();
   for(const s of slots){
    const f=skills.find(f=>f.id===s.fragmentId);
    if(!f||!Number.isSafeInteger(s.manaPerRepeat)||!Number.isSafeInteger(s.repeat)||s.repeat>f.maxRepeat||s.repeat<1||s.manaPerRepeat<f.minMana||s.manaPerRepeat>f.maxMana||
      !m._slot(f.key,s.manaPerRepeat,s.repeat,natures.indexOf(s.manaNature??'focus')))return 0;
   }
   if(!m._equip(i,weapons.indexOf(w)+1,basic(w)))return 0;
   kits[i]={w,slots:structuredClone(slots)};return 1;
  },
  steer:(i,x,z)=>m._steer(i,x,z),action:(i,kind)=>m._action(i,kind),
  block:(i,b)=>m._barrier(+b),stun:(i,seconds)=>m._statusStun(i,seconds)
 };
 function command(op,...args){
  if(!Object.hasOwn(methods,op)||![0,1].includes(args[0]))throw Error('Invalid command');
  const result=methods[op](...args);
  if(op!=='equip'||result)events.push([time,op,...structuredClone(args)]);
  return result;
 }
 function step(n=1){while(n-->0){m._tick();time++;}}
 const save=()=>JSON.stringify({version:1,config:c,time,events});
 function replay(data){
  const s=JSON.parse(data);
  if(s.version!==1||JSON.stringify(s.config)!==JSON.stringify(c)||!Number.isSafeInteger(s.time)||s.time<0||!Array.isArray(s.events))throw Error('Incompatible recording');
  reset();
  for(const [t,op,...args] of s.events){
   if(!Number.isInteger(t)||t<time||t>s.time)throw Error('Bad tick');
   step(t-time);command(op,...args);
  }
  step(s.time-time);
 }
 reset();
 return {state,step,save,reset,command,classify:m._classify,kit:i=>kits[i],get time(){return time;},
  restore(data){const old=save();try{replay(data);}catch(e){replay(old);throw e;}}};
}

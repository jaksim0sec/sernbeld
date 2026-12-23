import {createReferenceSampler} from '../../../src/entities/character/claude-motion-reference.js';
import {defaultManaNature} from '../../../src/core/mana-natures.js';
import boot from '../../../native/shared-runtime/build/sparring/duel.mjs';
import {skillFragments,cycleFragmentProfile,motionRecoveryStart,basicFragmentForWeapon} from '../../../src/core/skill-fragments.js';
import {TARGETING,DODGE} from '../../../src/core/combat-control.js';
import {MANA_NATURES} from '../../../src/core/mana-natures.js';
import {natureEffects,EFFECTS} from './natures.mjs';
import {behaviour} from './behaviours.mjs';
import {physique} from './grades.mjs';
import {createBattle} from './battle.mjs';
import {styles,cancels,lifts,blasts,spends,tempoIndex} from './styles.mjs';
import {weaponForType,createWeaponDefinitions} from '../../../src/entities/character/eastern-arms.js';
import eastern from '../../../assets/motions/claude-v1/eastern.json' with {type:'json'};
import fitted from '../../../assets/motions/claude-v1/fitted.json' with {type:'json'};
import attacks from '../../../assets/motions/claude-v1/combat.json' with {type:'json'};
import reactions from '../../../assets/motions/claude-v1/reactions.json' with {type:'json'};
import stances from '../../../assets/motions/claude-v1/stances.json' with {type:'json'};
export const records=new Map([...attacks,...reactions,...stances,...eastern,...fitted].map(m=>[m.id,m]));
export const weapons=Object.keys(weaponForType),natures=MANA_NATURES;
const defs=createWeaponDefinitions(),wp=w=>defs[weaponForType[w]];
// Contact geometry and delivery from combat-actions and the authored effect
// timelines in gesture-props. Damage lands when the visible blade, projectile
// or falling volley does, never when the animation phase merely opens.
const arrow={shape:1,range:13,radius:.06},bolt={shape:1,release:.31,range:6,radius:.025,growth:.03,speed:8,speedInverse:3,life:.55,lifeMana:.1};
const instant={end:.02,multiple:true};
const ball={shape:1,range:16,radius:.09,speed:62,life:.4};
const shapes={
 'greatsword.gsweep':{dot:.15,multiple:true},'greatsword.gspin':{dot:-1,multiple:true},
 'greatsword.gslam':{shape:2,range:1.6,radius:1.4,growth:.9,release:.46,cue:.2,...instant},
 'bow.shot':{...arrow,release:.27,speed:24,speedMana:6,life:.55},'bow.pierce':{...arrow,release:.45,speed:40,life:.5,range:20,multiple:true},
 'bow.backstep':{...arrow,release:.35,speed:28,life:.55},
 'bow.rain':{shape:2,targeted:true,range:6,radius:1,growth:.4,release:.39,delay:.78,forward:3.6,forwardMana:.4,...instant},
 'wand.bolt':bolt,'wand.boltL':bolt,
 'hwando.hdraw':{dot:.1,multiple:true},'hwando.hturn':{dot:-1,multiple:true,reach:1.9},'hwando.hpass':{dot:.2,multiple:true,reach:1.7},
 'hwando.hflash':{shape:2,range:1.7,radius:1.9,growth:.35,release:.72,cue:.3,...instant},
 'jochong.jfire':{...ball,release:.44},'jochong.jkneel':{...ball,release:.88,range:24,life:.5,multiple:true},
 'jochong.jscatter':{dot:.72,multiple:true,reach:4.4},'jochong.jbash':{dot:.1,multiple:true,reach:1.5},'jochong.jheave':{reach:1.5},
 'jochong.jpowder':{shape:2,targeted:true,range:6.4,radius:1.5,growth:.45,release:.86,cue:.42,delay:.06,forward:4.2,forwardMana:.4,...instant},
 'wand.thunder':{shape:2,targeted:true,range:4.2,radius:1.2,growth:1,release:.42,cue:.04,forward:2.6,forwardMana:.3,...instant},
 'wand.nova':{shape:3,radius:1.6,growth:1.4,release:.41,...instant},
 'wand.bloomcast':{shape:2,targeted:true,range:4.8,radius:2.3*.8,growth:2.3*.3,release:.42,delay:.22,forward:3,forwardMana:.4,...instant}
};
// Contact freeze: authored c.stop values; effects without one use a near neighbour.
const stops={'basic.unarmed':.03,'sword.cleave':.07,'sword.dash':.05,'greatsword.gsweep':.05,'greatsword.gspin':.05,'greatsword.gslam':.08,
 'wand.bolt':.03,'wand.boltL':.03,'wand.thunder':.05,'wand.nova':.05,'wand.bloomcast':.06,'bow.shot':.03,'bow.pierce':.05,'bow.backstep':.03,'bow.rain':.04,
 'hwando.hdraw':.05,'hwando.hfold':.05,'hwando.hturn':.045,'hwando.hrooster':.075,'hwando.hpass':.07,'hwando.hflash':.09,'jochong.jfire':.05,'jochong.jbash':.05,'jochong.jheave':.06,'jochong.jkneel':.06,'jochong.jscatter':.06,'jochong.jpowder':.08};
const delivery={multiple:false,targeted:false,speed:0,speedMana:0,speedInverse:0,life:0,lifeMana:0,delay:0,cue:-1,forward:0,forwardMana:0};
export const skills=skillFragments.list().filter(f=>f.id!=='wand.reassemble').map((f,i)=>{
 const weapon=f.weaponTypes[0]??'sword',record=records.get(f.motionId),shape=shapes[f.id]??{};
 const phases=record?.referencePhases.filter(p=>p[3])??[[f.timing.start,f.timing.interval]];
 const at=shape.release??phases[0][0];
 const active=shape.speed?[[at,at+shape.life+(shape.lifeMana??0)]]:shape.end?[[at+(shape.delay??0),at+(shape.delay??0)+.05]]:phases;
 return {...f,...cycleFragmentProfile(f.id),key:i+1,weapon,record,active,
  shape:0,range:8,radius:0,growth:0,dot:.4,...delivery,...shape,release:at,end:shape.end?at+shape.end:phases.at(-1)[1]};
});
const fist={...skills[0],id:'basic.unarmed',key:skills.length+1,weapon:'none',basePower:4,reach:1.4,staminaBase:0,
 timing:{recovery:.18},release:.2,end:1.15/2.2-.18,active:[[.2,1.15/2.2-.18]]};
export const byKey=[null,...skills,fist];
const basic=w=>skills.find(f=>f.id===basicFragmentForWeapon(w)).key;
export const preset=f=>({fragmentId:f.id,manaPerRepeat:f.minMana,repeat:1,manaNature:defaultManaNature(f.motionId)});
export const hz=60;
export function rootCurve(r){
 const [x,z]=r.referenceEnd,den=x*x+z*z;
 if(den<1e-10)return [];
 const sample=createReferenceSampler(r),start=[...sample(0,0).hip],curve=[];
 let p=0;
 for(let i=0;i<=Math.ceil(r.duration*hz);i++){
  const hip=sample(i/hz).hip;
  p=i/hz>=r.duration?1:Math.max(p,Math.min(1,((hip[0]-start[0])*x+(hip[2]-start[2])*z)/den));
  curve.push(p);
 }
 return curve;
}
const fields='x z fx fz hp mp sp cursor id time stage side age hits releases dodge damage nature paid tx tz delay remaining weapon buffer awayX awayZ stun y hpMax team target present radius mode mpMax ty hold momentum bind flow wear foe combo lift act link surge lull answer tempo gather juggle rate linger flung vx vy vz size brace strain shield jolt stance open armour load'.split(' ');
export const MODES=['idle','returning','pursuit','guard','casting','recovering','staggered','down','fleeing','regrouping'];
const hitFields='source target stage damage x y z ox oy oz move paid nature serial link'.split(' ');
export const ACTS=[null,'swing','technique','evade','rush','plunge'];
export const REACTIONS=['evade','hit','heavy','blast','fatal'];
// seed varies opponents' choices between visits; the running value is saved.
export async function createSession({seed=1,...config}={}){
 const m=await boot(),c={intellect:10,recovery:10,control:3,health:100,stamina:100,separation:2,solo:false,flow:false,...config};
 const cos=d=>Math.cos(d*Math.PI/180);
 m._controls(1/hz,TARGETING.meleeMagnet,TARGETING.closeRange,cos(TARGETING.meleeHalfAngle),cos(TARGETING.rangedHalfAngle),TARGETING.rangedRange,DODGE.duration,DODGE.evade,DODGE.distance,DODGE.stamina,DODGE.buffer,DODGE.cooldown,2.6,TARGETING.stickyBonus,TARGETING.verticalLimit);
 const blast=records.get('claude.reaction.blast.front.sword');
 for(const [k,name] of ['hit','heavy','blast','blast'].entries()){
  const r=records.get('claude.reaction.'+name+'.front.sword');
  m._response(k+1,k===3?blast.referencePhases.find(p=>p[2]==='Down')[1]:r.duration,[.16,.5,r.duration,r.duration][k],[0,.32,1.62,1.62][k],k<2?.5:.74,[10,25,50,100][k]);
 }
 for(const f of byKey.slice(1)){
  const r=f.record,last=f.active.at(-1)[1],duration=r?.duration??last+f.timing.recovery;
  if(m._define(f.weaponTypes.length?weapons.indexOf(f.weapon)+1:0,f.shape,f.minMana,f.maxMana,f.maxRepeat,f.basePower??wp(f.weapon).dmg,f.staminaBase,f.reach??wp(f.weapon).reach,f.range,f.radius,f.growth,f.dot,duration,f.release,f.end,r?motionRecoveryStart(r):last,r?.referenceEnd[1]??0)!==f.key)throw Error('Invalid move catalog');
  m._deliver(f.key,+f.multiple,+f.targeted,f.speed,f.speedMana,f.speedInverse,f.life,f.lifeMana,f.delay,f.cue,f.forward,f.forwardMana,stops[f.id]??.035);
  const [lift,pop]=c.flow?lifts[f.id]??[0,0]:[0,0];
  m._flow(f.key,cancels[f.id]??(r?motionRecoveryStart(r):f.end),lift,pop);m._blast(f.key,blasts.has(f.id)?2:0);m._spend(f.key,spends[f.id]??0);
  if(r)for(const p of rootCurve(r))m._rootSample(f.key,p);
 }
 // flow: strings, taking over, tosses, parries and full momentum. Without it a
 // session measures single techniques, as the lab does.
 if(c.flow)for(const [w,s] of Object.entries(styles))for(const [kind,list] of [s.string,[s.counter],[s.rush],[s.plunge],s.spare??[]].entries())for(const b of list){
  if(b&&!m._style(weapons.indexOf(w)+1,kind,byKey.findIndex(f=>f?.id===b.move),b.power,b.rate,b.lift??0,b.pop??0,b.push??.5))throw Error('Invalid blow '+b.move);
 }
 natures.forEach((id,k)=>{
  const e=natureEffects[id];
  m._nature(k,EFFECTS.indexOf(e.effect),e.jumps??0,e.share??0,e.radius??0,e.radiusPerCharge??0,e.duration??0,e.durationPerCharge??0,e.amount??0);
 });
 const state=i=>Object.fromEntries(fields.map((name,k)=>[name,m._value(i,k)]));
 let time=0,kits=[];
 function reset(){
  m._reset(c.intellect,c.recovery,c.control);
  m._seed(seed>>>0);time=0;kits=[];
  for(const i of c.solo?[0]:[0,1])m._enlist(i,0,0,(i?1:-1)*c.separation/2,0,i?-1:1,.35,c.health,c.stamina);
 }
 const methods={
  equip(i,w,slots){
   if(!weapons.includes(w)||!Array.isArray(slots)||!slots.length)return 0;
   m._clearSlots();
   for(const s of slots){
    const f=skills.find(f=>f.id===s.fragmentId);
    if(!f||!Number.isSafeInteger(s.manaPerRepeat)||!Number.isSafeInteger(s.repeat)||s.repeat>f.maxRepeat||s.repeat<1||s.manaPerRepeat<f.minMana||s.manaPerRepeat>f.maxMana||
      !m._slot(f.key,s.manaPerRepeat,s.repeat,natures.indexOf(s.manaNature??defaultManaNature(f.motionId)),tempoIndex(s.tempo),+!!s.focused))return 0;
   }
   if(!m._equip(i,weapons.indexOf(w)+1,basic(w)))return 0;
   kits[i]={w,slots:structuredClone(slots)};return 1;
  },
  unarmed:i=>{if(!m._unarmed(i,fist.key))return 0;kits[i]=null;return 1;},
  stamina:(i,value)=>m._stamina(i,value),
  anchor:(i,x,z,fx=0,fz=0,y=0)=>m._anchor(i,x,y,z,fx,fz),
  steer:(i,x,z)=>m._steer(i,x,z),action:(i,kind)=>m._action(i,kind),
  grounded:(i,on)=>m._grounded(i,+on),
  block:(_i,b)=>m._barrier(+b),stun:(i,seconds)=>m._statusStun(i,seconds),
  occlude:(i,j,hidden)=>m._occlude(i,j,+hidden),revive:(i,rising=false)=>m._revive(i,+rising),wounded:(i,hp)=>m._wounded(i,hp),
  vital:(i,{mana=0,manaRate=0,manaWait=0,staminaRate=0,staminaWait=0,healthRate=0,healthWait=0})=>m._vital(i,mana,manaRate,manaWait,staminaRate,staminaWait,healthRate,healthWait),
  dismiss(i){m._dismiss(i);kits[i]=null;}
 };
 function command(op,i,...args){
  if(!Object.hasOwn(methods,op)||!Number.isInteger(i)||i<0||i>=m._count(0))throw Error('Invalid command');
  return methods[op](i,...args);
 }
 // Autonomous body. See behaviours.mjs; all timing and choice is authoritative.
 function enlist({group,team=1,weapon,x,y,z,fx=0,fz=1,health,radius=.33,standby,keep=.85,strafe=1,speed,rest,opening=0,power=0,reach=0,mana=40,healthRate=0,healthWait=0,size,grade,scale,wits,patterns}){
  const mind=behaviour({wits,patterns}),frame=physique({size,grade,scale}),i=m._enlist(team,x,y,z,fx,fz,radius*frame.scale,health,100);if(i<0)throw Error('Arena is full');
  m._vital(i,mana,12,.4,18,.6,healthRate,healthWait);
  m._command(i,group,standby,keep,strafe,speed,rest,opening,power,reach*frame.scale);
  const w=mind.wits;
  m._wits(i,w.reaction,w.evade,w.threat,w.courage,w.regroup,w.kite,w.poise,w.rank,+w.ordered);m._defence(i,w.guard,w.stance,w.riposte,w.nerve);m._physique(i,frame.size,frame.brace);
  for(const p of mind.patterns){
   const k=m._pattern(i,p.near,p.far,p.health[0],p.health[1],p.weight,p.rest,p.cost,+p.once);
   if(k<0)throw Error('Invalid pattern');
   for(const a of p.steps){
    const f=skills.find(f=>f.id===a.fragment);
    if(!f||!m._patternStep(i,k,f.key,a.mana,Math.max(0,natures.indexOf(a.nature??defaultManaNature(f.motionId))),a.tell,a.gap,+a.turn))throw Error('Invalid pattern step '+a.fragment);
   }
  }
  kits[i]={w:weapon,slots:[]};
  return i;
 }
 // leash: how far beyond the ground a fight is followed, in metres.
 const territory=({x0,z0,x1,z1},limit=2,leash=0)=>{const g=m._territory(x0,z0,x1,z1,limit);if(leash)m._leash(g,leash);return g;};
 function hits(){
  const rows=Array.from({length:m._count(2)},(_,k)=>Object.fromEntries(hitFields.map((name,f)=>[name,m._hit(k,f)])));
  m._clearHits();
  return rows.map(h=>({...h,reaction:REACTIONS[h.stage],skill:byKey[h.move],link:EFFECTS[h.link]??{7:'parry',8:'reflect',9:'block',10:'shatter'}[h.link],nature:h.paid?natures[h.nature]:null}));
 }
 function step(n=1){while(n-->0){m._tick();time++;}}
 // World collision resolves every body and projectile before contact.
 function worldStep({move,obstruct=()=>1,observe=()=>{}}){
  m._integrate();
  for(let i=0;i<m._count(0);i++){
   const s=state(i);if(!s.present)continue;
   m._settle(i,...move(i,s));
  }
  for(let k=0;k<m._count(1);k++)if(!m._shot(k,6)){
   const clear=obstruct([0,1,2].map(f=>m._shot(k,f)),[3,4,5].map(f=>m._shot(k,f)));
   if(clear<1)m._clip(k,Math.max(0,clear));
  }
  observe();
  m._resolveHits();time++;
 }
 // The exact state, not an input history: size does not grow with play time.
 const save=()=>JSON.stringify({version:10,config:c,time,kits,state:Array.from({length:m._saveSize()},(_,k)=>m._saveValue(k))});
 function restore(data){
  const s=JSON.parse(data);
  if(s.version!==10||JSON.stringify(s.config)!==JSON.stringify(c)||!Number.isSafeInteger(s.time)||s.time<0||!Array.isArray(s.kits)||!Array.isArray(s.state)||!s.state.every(Number.isFinite))throw Error('Incompatible combat state');
  m._loadBegin();for(const v of s.state)m._loadValue(v);
  if(!m._loadEnd())throw Error('Invalid combat state');
  m._clearHits();time=s.time;kits=s.kits;
 }
 const battle=createBattle(m,{skills,moves:byKey});
 reset();
 return {battle,state,step,worldStep,save,restore,reset,command,enlist,territory,hits,classify:m._classify,kit:i=>kits[i],
  // Ground read by ground.mjs; steering, detours and higher places come from it.
  survey(g){
   const k=m._survey(g.x0,g.z0,g.cell,g.n,g.n);if(k<0)return -1;
   for(let i=0;i<g.n*g.n;i++)m._surveyed(k,i,g.top[i],g.open[i],g.east[i],g.south[i]);
   return k;
  },
  forget:()=>m._forget(),standing:(x,z)=>m._standing(x,z),war:g=>m._war(g),
  resume:(i,{id=0,time=0,stage=0,age=0,awayX=0,awayZ=0,vx=0,vz=0,strain=0})=>m._resume(i,id,time,stage,age,awayX,awayZ,vx,vz,strain),
  sees:(i,clear)=>m._sees(i,+clear),engaged:g=>!!m._engaged(g),disband:g=>m._disband(g),
  turned:()=>Array.from({length:m._count(1)},(_,k)=>k).filter(k=>m._shot(k,9)).map(k=>[3,4,5].map(f=>m._shot(k,f))),
  get count(){return m._count(0);},get projectiles(){return m._count(1);},get time(){return time;}};
}

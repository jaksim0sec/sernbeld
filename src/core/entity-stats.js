// Shared resource authority. Defaults are a provisional balance profile, not live game tuning.
const ATTR=['vitality','recovery','intellect','willpower','luck'];
const STAT=['health','mana','stamina','momentum'];
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const nonnegative=x=>Number.isFinite(x)&&x>=0;
const positive=x=>nonnegative(x)&&x>0;
const check=(x,label)=>{if(!nonnegative(x))throw new TypeError('Invalid '+label);return x;};
const clamp=(x,max)=>Math.min(max,Math.max(0,x));
const fields=(keys,fn)=>Object.fromEntries(keys.map(k=>[k,fn(k)]));
const defaults={health:6,mana:null,stamina:null,momentum:null};
function maxima(a,overrides){
 const m={health:60+4*a.vitality,mana:50+5*a.intellect,stamina:60+2*a.vitality+2*a.willpower,momentum:100,...overrides};
 if(!STAT.every(k=>positive(m[k])))throw new TypeError('Invalid maximum');return m;
}
function normalizedAttributes(raw){return fields(ATTR,k=>nonnegative(raw?.[k])?raw[k]:10);}
function overridesFrom(raw){return Object.fromEntries(STAT.filter(k=>k!=='momentum'&&positive(raw?.[k])).map(k=>[k,raw[k]]));}
export function createEntityStats({attributes,current,profile={},saved,onChange=()=>{}}={}){
 if(saved?.v!==undefined&&saved.v!==1)throw new TypeError('Unsupported stats version');
 const maxOverrides={...overridesFrom(profile.maxOverrides),...overridesFrom(saved?.maxOverrides)};
 let a=normalizedAttributes(saved?.attributes??attributes),max;
 // Corrupt persisted attributes can overflow a derived maximum; recover to defaults.
 try{max=maxima(a,maxOverrides);}catch(error){if(!saved)throw error;a=normalizedAttributes();max=maxima(a,maxOverrides);}
 const manaBaseRate=profile.manaBaseRate??3;check(manaBaseRate,'mana base rate');
 const ratesOverride=profile.rates??{};for(const [k,v] of Object.entries(ratesOverride)){if(!STAT.includes(k)||!Number.isFinite(v)||(k==='momentum'?v>0:v<0))throw new TypeError('Invalid resource rate');}
 const delays=fields(STAT,k=>{const value=profile.delays?.[k]===undefined?defaults[k]:profile.delays[k];return value===null?null:check(value,k+' delay');});
 const raw=saved?.current??current;
 let values=fields(STAT,k=>Number.isFinite(raw?.[k])?clamp(raw[k],max[k]):k==='momentum'?0:max[k]);
 let wait=fields(STAT,k=>delays[k]===null?0:nonnegative(saved?.wait?.[k])?Math.min(delays[k],saved.wait[k]):0);
 const snapshot=()=>({attributes:{...a},current:{...values},max:{...max}});
 const exportState=()=>({v:1,attributes:{...a},current:{...values},maxOverrides:{...maxOverrides},wait:{...wait}});
 const notify=()=>onChange(snapshot());
 function restore(state){
  if(!object(state)||state.v!==1)throw new TypeError('Invalid stats state');
  const next=createEntityStats({profile,saved:state}).exportState();
  for(const k of Object.keys(maxOverrides))delete maxOverrides[k];Object.assign(maxOverrides,next.maxOverrides);
  a=next.attributes;max=maxima(a,maxOverrides);values=next.current;wait=next.wait;notify();
 }
 return {snapshot,exportState,restore,
  current(k){if(!STAT.includes(k))throw new TypeError('Unknown resource');return values[k];},maximum(k){if(!STAT.includes(k))throw new TypeError('Unknown resource');return max[k];},
  setStamina(value){check(value,'stamina');const before=values.stamina;values.stamina=clamp(value,max.stamina);if(before!==values.stamina)notify();},
  drainStamina(amount){check(amount,'stamina drain');const before=values.stamina;values.stamina=Math.max(0,before-amount);if(values.stamina<=1e-7)values.stamina=0;wait.stamina=delays.stamina??0;if(before!==values.stamina)notify();return before-values.stamina;},
  spend({mana=0,stamina=0}={}){check(mana,'mana cost');check(stamina,'stamina cost');if(values.health===0||mana>values.mana||stamina>values.stamina)return false;
   for(const [k,cost] of Object.entries({mana,stamina}))if(cost>0){values[k]-=cost;wait[k]=delays[k]??0;}
   if(mana||stamina)notify();return true;},
  restoreMana(amount){check(amount,'mana return');const before=values.mana;values.mana=clamp(before+amount,max.mana);if(before!==values.mana)notify();},
  applyHealth(delta){if(!Number.isFinite(delta))throw new TypeError('Invalid health delta');if(values.health===0)return 0;const before=values.health;values.health=clamp(before+delta,max.health);if(delta<0)wait.health=delays.health??0;if(before!==values.health)notify();return values.health-before;},
  addMomentum(amount){check(amount,'momentum gain');if(values.health===0)return 0;const before=values.momentum;values.momentum=clamp(before+amount,max.momentum);if(amount>0)wait.momentum=delays.momentum??0;if(before!==values.momentum)notify();return values.momentum-before;},
  setAttributes(patch){if(!object(patch))throw new TypeError('Invalid attributes');const next={...a};for(const [k,v] of Object.entries(patch)){if(!ATTR.includes(k))throw new TypeError('Unknown attribute '+k);next[k]=check(v,k);}const m=maxima(next,maxOverrides);a=next;max=m;values=fields(STAT,k=>clamp(values[k],max[k]));notify();},
  tick(dt,context={}){check(dt,'dt');if(values.health===0||dt===0)return;const fr=.5+a.recovery/20;const rates={health:2*fr,mana:manaBaseRate*fr,stamina:10*fr,momentum:-160/(10+a.willpower),...ratesOverride};let changed=false;
   for(const k of STAT){if(context.only!==undefined&&context.only!==k)continue;if(delays[k]===null)continue;if(context[k+'Active']===true){wait[k]=delays[k];continue;}const active=Math.max(0,dt-wait[k]);wait[k]=Math.max(0,wait[k]-dt);if(active===0)continue;const before=values[k];values[k]=clamp(before+rates[k]*active,max[k]);changed||=before!==values[k];}if(changed)notify();},
  resetHealth(){values.health=max.health;wait.health=0;notify();},
  reset(){values=fields(STAT,k=>k==='momentum'?0:max[k]);wait=fields(STAT,()=>0);notify();}
 };
}
// Keep unrelated save fields and old vitals until live adapters are migrated together.
export function migrateStatsSave(save,{profile={}}={}){
 if(!object(save))throw new TypeError('Invalid save');
 const legacy=save.vitals;
 const saved=save.stats??(object(legacy)?{current:legacy,maxOverrides:{mana:legacy.maxMana,stamina:legacy.maxStamina,health:legacy.maxHealth}}:undefined);
 return {...save,stats:createEntityStats({profile,saved}).exportState()};
}

// Preserve effective runtime balance. Legacy SP 30 was an unused skill placeholder.
export function createPlayerStats(save, {lab=false}={}){
 const legacy=save?.vitals??{};
 const profile={maxOverrides:{mana:positive(legacy.maxMana)?legacy.maxMana:30},delays:{health:lab?null:6,stamina:.8},rates:{health:4,stamina:25}};
 const current={health:lab?100:Number.isFinite(save?.hp)?save.hp:100,mana:lab?20:Number.isFinite(legacy.mana)?legacy.mana:20,stamina:100,momentum:0};
 const saved=!lab&&save?.stats?.v===1&&object(save.stats)?save.stats:undefined;
 return createEntityStats({profile,current,saved:saved?{...saved,current:{...current,...saved.current}}:undefined});
}
export function checkpointPlayerStats(save,stats){
 const state=stats.exportState(),snap=stats.snapshot();
 save.stats=state;save.hp=Math.round(snap.current.health);
 save.vitals={...save.vitals,stamina:snap.current.stamina,mana:snap.current.mana,maxMana:snap.max.mana};
 return save;
}
export function skillActorFromStats(stats,mastery={}){
 return {stamina:stats.current('stamina'),mana:stats.current('mana'),maxMana:stats.maximum('mana'),physicalControl:Number.isSafeInteger(mastery?.physicalControl)&&mastery.physicalControl>=0?mastery.physicalControl:0,magicControl:Number.isSafeInteger(mastery?.magicControl)&&mastery.magicControl>=0?mastery.magicControl:0};
}

// Shared cycle profile, opt-in until both live adapters use it.
export function createCyclePlayerStats(save,{lab=false}={}){
 const legacy=save?.vitals??{};
 const saved=!lab&&save?.stats?.v===1&&object(save.stats)?JSON.parse(JSON.stringify(save.stats)):undefined;
 const oldMaximum=saved?saved.maxOverrides?.mana:!lab?legacy.maxMana:undefined;
 const removeLegacy=oldMaximum===30;
 const profile={maxOverrides:positive(oldMaximum)&&!removeLegacy?{mana:oldMaximum}:{},delays:{health:lab?null:6,stamina:.8,mana:1.2},rates:{health:4,stamina:25},manaBaseRate:5};
 if(removeLegacy&&saved?.maxOverrides)delete saved.maxOverrides.mana;
 const oldMana=saved?.current?.mana??(!lab?legacy.mana:undefined);
 const current={health:lab?100:Number.isFinite(save?.hp)?save.hp:100,stamina:100,momentum:0};
 if(Number.isFinite(oldMana))current.mana=oldMana;
 const result=createEntityStats({profile,current,saved:saved?{...saved,current:{...current,...saved.current}}:undefined});
 if(removeLegacy&&Number.isFinite(oldMana)){const state=result.exportState();state.current.mana=clamp(oldMana,30)/30*result.maximum('mana');result.restore(state);}
 return result;
}

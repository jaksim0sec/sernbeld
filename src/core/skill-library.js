import {validateStoredSkill} from './skill-engine.js';
import {validateStoredCycle} from './skill-cycle.js';
import {skillFragments} from './skill-fragments.js';

// V1 physical configurations stay editable; v2 stores ordered action compositions.
// Unknown saved versions survive intact.
const FREE_ACTOR = Object.freeze({
  stamina: Number.MAX_SAFE_INTEGER, mana: Number.MAX_SAFE_INTEGER,
  maxMana: Number.MAX_SAFE_INTEGER, physicalControl: 3, magicControl: 3
});
const clone = value => JSON.parse(JSON.stringify(value));
const idValid = id => typeof id === 'string' && id.length > 0 && id.length <= 64 && id !== '__proto__';

export function createSkillLibrary(save, events) {
  if (!save || !save.data) throw new TypeError('Skill library requires save');
  const read = () => Array.isArray(save.data.customSkills) ? save.data.customSkills : [];
  const entryAt = id => read().findIndex(entry => entry && entry.id === id);
  let equipmentContext=null;
  const authority=()=>equipmentContext?.()??null;
  const equipmentKey=()=>{const key=authority()?.equipmentKey;return typeof key==='string'&&key.length&&key!=='__proto__'?key:null;};
  const cycleEntry=id=>read().find(e=>e?.id===id&&e.version===3&&validateStoredCycle(e.config).ok)??null;
  const compatible=(entry,type)=>!!entry&&typeof type==='string'&&(!entry.weaponType||entry.weaponType===type)&&entry.config.slots.every(s=>{const f=skillFragments.get(s.fragmentId);return !!f&&(!f.weaponTypes.length||f.weaponTypes.includes(type));});
  const bindings=()=>{const value=save.data.equippedSkillCycles;return value&&typeof value==='object'&&!Array.isArray(value)?value:null;};
  function equippedEntry(){
    if(!equipmentContext)return cycleEntry(save.data.equippedSkillCycle);
    const key=equipmentKey(),type=authority()?.weaponType;
    if(!key||!type)return null;
    const current=bindings();
    if(current)return Object.hasOwn(current,key)&&compatible(cycleEntry(current[key]),type)?cycleEntry(current[key]):null;
    // One-time migration: the old global record stays in the library, and is
    // attached only to the first compatible currently equipped item.
    const old=cycleEntry(save.data.equippedSkillCycle);
    if(!compatible(old,type))return null;
    save.data.equippedSkillCycles={[key]:old.id};save.write?.();return old;
  }
  return {
    bindEquipmentContext(provider){if(typeof provider!=='function')throw new TypeError('Equipment context required');equipmentContext=provider;},
    equipmentKey,
    canEquipCycle(id){if(id===null)return true;const entry=cycleEntry(id);return !!entry&&(!equipmentContext||(!!equipmentKey()&&compatible(entry,authority()?.weaponType)));},
    list() { return clone(read()); },
    get(id) { const match = read().find(entry => entry?.id === id); return match ? clone(match) : null; },
    put(entry) {
      if (!entry || !idValid(entry.id) || typeof entry.name !== 'string' ||
          !entry.name.trim() || entry.name.length > 64 || ![1,2,3].includes(entry.version) ||
          entry.discipline !== 'physical' || entry.config?.discipline !== entry.discipline ||
          !(entry.version===3?validateStoredCycle(entry.config):validateStoredSkill(entry.config, FREE_ACTOR)).ok ||
          (entry.version === 1 && Object.hasOwn(entry.config,'actions')) ||
          (entry.version === 2 && !Object.hasOwn(entry.config,'actions'))) {
        throw new TypeError('Invalid skill entry');
      }
      const index = entryAt(entry.id);
      if (index !== -1 && (![1,2,3].includes(read()[index].version)||(read()[index].version===3)!==(entry.version===3))) throw new TypeError('Invalid skill version');
      const weaponType=entry.version===3?(entry.weaponType??authority()?.weaponType):undefined;
      if(weaponType!==undefined&&!compatible({...entry,weaponType},weaponType))throw new TypeError('Invalid cycle weapon type');
      const record = clone({id: entry.id, name: entry.name, discipline: entry.discipline, version: entry.version, config: entry.config,...(weaponType===undefined?{}:{weaponType})});
      const entries = read().slice();
      if (index === -1) entries.push(record);
      else entries[index] = record;
      save.data.customSkills = entries;
      save.write?.();
      events?.emit('skill.saved', {id:record.id, discipline:record.discipline});
      return clone(record);
    },
    equippedCycle(){const e=equippedEntry();return e?clone(e):null;},
    equipCycle(id){
      const entry=id===null?null:cycleEntry(id);
      if(id!==null&&!entry)return false;
      if(equipmentContext){
        const key=equipmentKey(),type=authority()?.weaponType;
        if(!key)return id===null;
        if(entry&&!compatible(entry,type))return false;
        equippedEntry();const next={...bindings()};
        if(id===null)delete next[key];else next[key]=id;
        save.data.equippedSkillCycles=next;
      }
      // Keep the last explicit selection for legacy saves/lab import; the
      // instance mapping is authoritative whenever an equipment context exists.
      save.data.equippedSkillCycle=id;save.write?.();events?.emit('skill.equipped',equipmentContext?{id,equipmentKey:equipmentKey()}:{id});return true;
    },
    remove(id) {
      const index = entryAt(id);
      if (index < 0) return false;
      const record = read()[index];
      if (![1,2,3].includes(record.version)) throw new TypeError('Cannot remove unsupported skill version');
      save.data.customSkills = read().filter((_,i)=>i !== index);
      if(save.data.equippedSkillCycle===id)save.data.equippedSkillCycle=null;
      const current=bindings();if(current)save.data.equippedSkillCycles=Object.fromEntries(Object.entries(current).filter(([,value])=>value!==id));
      save.write?.();
      events?.emit('skill.removed',{id:record.id,discipline:record.discipline});
      return true;
    }
  };
}

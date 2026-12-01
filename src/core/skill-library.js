import {validateStoredSkill} from './skill-engine.js';
import {validateStoredCycle} from './skill-cycle.js';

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
  return {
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
      const record = clone({id: entry.id, name: entry.name, discipline: entry.discipline, version: entry.version, config: entry.config});
      const entries = read().slice();
      if (index === -1) entries.push(record);
      else entries[index] = record;
      save.data.customSkills = entries;
      save.write?.();
      events?.emit('skill.saved', {id:record.id, discipline:record.discipline});
      return clone(record);
    },
    equippedCycle(){const id=save.data.equippedSkillCycle;const e=read().find(e=>e?.id===id&&e.version===3);return e&&validateStoredCycle(e.config).ok?clone(e):null;},
    equipCycle(id){if(id!==null&&!read().some(e=>e?.id===id&&e.version===3&&validateStoredCycle(e.config).ok))return false;save.data.equippedSkillCycle=id;save.write?.();events?.emit('skill.equipped',{id});return true;},
    remove(id) {
      const index = entryAt(id);
      if (index < 0) return false;
      const record = read()[index];
      if (![1,2,3].includes(record.version)) throw new TypeError('Cannot remove unsupported skill version');
      save.data.customSkills = read().filter((_,i)=>i !== index);
      if(save.data.equippedSkillCycle===id)save.data.equippedSkillCycle=null;
      save.write?.();
      events?.emit('skill.removed',{id:record.id,discipline:record.discipline});
      return true;
    }
  };
}

import {getGrade} from './shared-items.js';
// Version 1: action fragments reference the existing motion registry; they do not
// copy keyframes or encode gameplay behavior in animation data. Authored lab
// powers are the existing provisional values, not production balance.
export const SKILL_FRAGMENT_SCHEMA_VERSION = 1;
const definitions = [
  {"id":"thrust","grade":"normal","name":"찌르기","weaponTypes":[],"motionId":null,"proceduralMotionId":"legacy.thrust","handlerId":"legacy.thrust","fxId":null,"availability":"production","unlock":{"type":"basic"},"timing":{"mode":"procedural","start":0.3,"interval":0.45,"recovery":0.25},"staminaBase":8,"legacyMotionAlias":false,"impactStyle":"focus"},
  {"id":"sword.slash","grade":"normal","name":"Cut","weaponTypes":["sword"],"motionId":"claude.combat.slash","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.slash","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":14,"legacyMotionAlias":true,"impactStyle":"focus"},
  {"id":"sword.backhand","grade":"high","name":"Backhand","weaponTypes":["sword"],"motionId":"claude.combat.backhand","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.backhand","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":14,"legacyMotionAlias":true,"impactStyle":"focus"},
  {"id":"sword.cleave","grade":"high","name":"Leaping Cleave","weaponTypes":["sword"],"motionId":"claude.combat.cleave","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.cleave","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":14,"legacyMotionAlias":true,"impactStyle":"focus"},
  {"id":"sword.dash","grade":"rare","name":"Dash Thrust","weaponTypes":["sword"],"motionId":"claude.combat.dash","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.dash","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":14,"legacyMotionAlias":true,"impactStyle":"focus"},
  {"id":"greatsword.gsweep","grade":"normal","name":"Ember Sweep","weaponTypes":["greatsword"],"motionId":"claude.combat.gsweep","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.gsweep","availability":"lab","unlock":{"type":"unassigned"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":24,"legacyMotionAlias":true,"impactStyle":"burst"},
  {"id":"greatsword.gspin","grade":"high","name":"Whirlwind","weaponTypes":["greatsword"],"motionId":"claude.combat.gspin","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.gspin","availability":"lab","unlock":{"type":"unassigned"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":24,"legacyMotionAlias":true,"impactStyle":"burst"},
  {"id":"greatsword.gslam","grade":"rare","name":"Meteor Smash","weaponTypes":["greatsword"],"motionId":"claude.combat.gslam","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.gslam","availability":"lab","unlock":{"type":"unassigned"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":24,"legacyMotionAlias":true,"impactStyle":"burst"},
  {"id":"wand.bolt","grade":"normal","name":"Arcane Bolt","weaponTypes":["wand"],"motionId":"claude.combat.bolt","proceduralMotionId":null,"handlerId":"reference-only","fxId":"claude.combat.bolt","availability":"preview","unlock":{"type":"unassigned"},"timing":{"mode":"motion"},"staminaBase":null,"basePower":null,"legacyMotionAlias":true,"impactStyle":"focus"},
  {"id":"wand.boltL","grade":"high","name":"Arcane Bolt (L)","weaponTypes":["wand"],"motionId":"claude.combat.boltL","proceduralMotionId":null,"handlerId":"reference-only","fxId":"claude.combat.boltL","availability":"preview","unlock":{"type":"unassigned"},"timing":{"mode":"motion"},"staminaBase":null,"basePower":null,"legacyMotionAlias":true,"impactStyle":"focus"},
  {"id":"wand.thunder","grade":"rare","name":"Thunder Call","weaponTypes":["wand"],"motionId":"claude.combat.thunder","proceduralMotionId":null,"handlerId":"reference-only","fxId":"claude.combat.thunder","availability":"preview","unlock":{"type":"unassigned"},"timing":{"mode":"motion"},"staminaBase":null,"basePower":null,"legacyMotionAlias":true,"impactStyle":"conduction"},
  {"id":"wand.nova","grade":"high","name":"Arcane Nova","weaponTypes":["wand"],"motionId":"claude.combat.nova","proceduralMotionId":null,"handlerId":"reference-only","fxId":"claude.combat.nova","availability":"preview","unlock":{"type":"unassigned"},"timing":{"mode":"motion"},"staminaBase":null,"basePower":null,"legacyMotionAlias":true,"impactStyle":"burst"},
  {"id":"bow.shot","grade":"normal","name":"Quick Shot","weaponTypes":["bow"],"motionId":"claude.combat.shot","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.shot","availability":"lab","unlock":{"type":"unassigned"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":12,"legacyMotionAlias":true,"impactStyle":"focus"},
  {"id":"bow.pierce","grade":"high","name":"Piercing Shot","weaponTypes":["bow"],"motionId":"claude.combat.pierce","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.pierce","availability":"lab","unlock":{"type":"unassigned"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":12,"legacyMotionAlias":true,"impactStyle":"focus"},
  {"id":"bow.backstep","grade":"high","name":"Backstep Shot","weaponTypes":["bow"],"motionId":"claude.combat.backstep","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.backstep","availability":"lab","unlock":{"type":"unassigned"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":12,"legacyMotionAlias":true,"impactStyle":"focus"},
  {"id":"bow.rain","grade":"rare","name":"Starfall Volley","weaponTypes":["bow"],"motionId":"claude.combat.rain","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.rain","availability":"lab","unlock":{"type":"unassigned"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":12,"legacyMotionAlias":true,"impactStyle":"focus"},
  {"id":"wand.bloomcast","grade":"rare","name":"Bloom Burst","weaponTypes":["wand"],"motionId":"claude.combat.bloomcast","proceduralMotionId":null,"handlerId":"reference-only","fxId":"claude.combat.bloomcast","availability":"preview","unlock":{"type":"unassigned"},"timing":{"mode":"motion"},"staminaBase":null,"basePower":null,"legacyMotionAlias":true,"impactStyle":"burst"},
  {"id":"wand.aegis","grade":"high","name":"Aegis","weaponTypes":["wand"],"motionId":"claude.combat.aegis","proceduralMotionId":null,"handlerId":"reference-only","fxId":"claude.combat.aegis","availability":"preview","unlock":{"type":"unassigned"},"timing":{"mode":"motion"},"staminaBase":null,"basePower":null,"legacyMotionAlias":true,"impactStyle":"anchor"},
  {"id":"wand.mend","grade":"high","name":"Mend","weaponTypes":["wand"],"motionId":"claude.combat.mend","proceduralMotionId":null,"handlerId":"reference-only","fxId":"claude.combat.mend","availability":"preview","unlock":{"type":"unassigned"},"timing":{"mode":"motion"},"staminaBase":null,"basePower":null,"legacyMotionAlias":true,"impactStyle":"circulation"}
];

const token = value => typeof value === 'string' && /^[a-zA-Z][a-zA-Z0-9._-]*$/.test(value);
const finiteNonnegative = value => Number.isFinite(value) && value >= 0;
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
};
const handlers = Object.freeze({
  'legacy.thrust': 'production',
  'authored-combat': ['lab','production'],
  'reference-only': 'preview'
});

// Multiple fragments may reuse a motion. Only the legacy lookup alias must be
// unique, so old clip-based lab selection has an unambiguous migration path.
export function createSkillFragmentRegistry(records) {
  const byId = new Map(), byMotionAlias = new Map();
  for (const raw of records) {
    if (!raw || !token(raw.id) || byId.has(raw.id) ||
        typeof raw.name !== 'string' || !raw.name.trim() ||
        !Array.isArray(raw.weaponTypes) || raw.weaponTypes.some(w => !token(w)) ||
        new Set(raw.weaponTypes).size !== raw.weaponTypes.length ||
        !Object.hasOwn(handlers, raw.handlerId) || ![].concat(handlers[raw.handlerId]).includes(raw.availability) ||
        !['basic','specialized','unassigned'].includes(raw.unlock?.type) ||
        (raw.unlock.type === 'specialized' && !token(raw.unlock.specializationId)) ||
        typeof raw.legacyMotionAlias !== 'boolean' || !['focus','burst','conduction','anchor','circulation','erosion'].includes(raw.impactStyle)) throw Error('Invalid skill fragment: '+raw?.id);
    if(!getGrade(raw.grade??'normal'))throw Error('Invalid fragment grade: '+raw.id);
    const authored = raw.timing?.mode === 'motion';
    if (authored) {
      if (!token(raw.motionId) || raw.proceduralMotionId !== null || raw.weaponTypes.length === 0 ||
          raw.fxId !== raw.motionId || raw.handlerId === 'legacy.thrust') throw Error('Invalid motion reference: '+raw.id);
    } else if (raw.timing?.mode !== 'procedural' || raw.motionId !== null ||
               raw.proceduralMotionId !== 'legacy.thrust' || raw.handlerId !== 'legacy.thrust' ||
               raw.fxId !== null || raw.legacyMotionAlias ||
               !finiteNonnegative(raw.timing.start) || !(raw.timing.interval > 0 && Number.isFinite(raw.timing.interval)) ||
               !finiteNonnegative(raw.timing.recovery)) throw Error('Invalid procedural timing: '+raw.id);
    if (raw.availability === 'preview' ? raw.staminaBase !== null || raw.basePower !== null :
        !finiteNonnegative(raw.staminaBase) || (raw.handlerId === 'authored-combat' && !finiteNonnegative(raw.basePower))) {
      throw Error('Invalid fragment cost: '+raw.id);
    }
    if (raw.legacyMotionAlias && byMotionAlias.has(raw.motionId)) throw Error('Duplicate legacy motion alias: '+raw.motionId);
    const record = freeze(JSON.parse(JSON.stringify({...raw,grade:raw.grade??'normal'})));
    byId.set(record.id, record);
    if (record.legacyMotionAlias) byMotionAlias.set(record.motionId, record);
  }
  return Object.freeze({
    get: id => byId.get(id) ?? null,
    // Canonical IDs are authoritative; legacy motion aliases require explicit opt-in.
    resolve: (id,{allowLegacyMotion=false}={}) => byId.get(id) ?? (allowLegacyMotion ? byMotionAlias.get(id) : null) ?? null,
    getByMotion: id => byMotionAlias.get(id) ?? null,
    list: () => [...byId.values()]
  });
}
export const skillFragments = createSkillFragmentRegistry(definitions);
export const skillFragmentGrade=id=>getGrade(skillFragments.get(id)?.grade);

export function fragmentMotionMatches(fragment, motion) {
  return !!fragment && fragment.timing.mode === 'motion' && motion?.id === fragment.motionId &&
    motion.category === 'combat' && Array.isArray(motion.weaponTypes) &&
    fragment.weaponTypes.every(w => motion.weaponTypes.includes(w)) &&
    Number.isFinite(motion.duration) && motion.duration > 0 &&
    (fragment.handlerId !== 'authored-combat' || motion.fieldTags?.includes('physical'));
}

export function validateSkillFragmentMotionBindings(registry, motionRegistry) {
  for (const fragment of registry.list()) {
    if (fragment.timing.mode === 'motion' && !fragmentMotionMatches(fragment, motionRegistry.get(fragment.motionId))) {
      throw Error('Missing or incompatible motion: '+fragment.motionId);
    }
  }
  return true;
}

// Storage can retain a registered playable action when unequipped. Live
// compilation additionally requires real equipment and executor authority.
export function storableSkillFragment(id) {
  const fragment=skillFragments.get(id);
  return fragment?.availability==='production'&&fragment.unlock.type==='basic'?fragment:null;
}
export function productionSkillFragment(id,context) {
  const fragment=storableSkillFragment(id);
  if(!fragment)return null;
  if(fragment.timing.mode==='procedural')return fragment;
  const motion=context?.motionRegistry?.get(fragment.motionId);
  if(!fragmentMotionMatches(fragment,motion)||!fragment.weaponTypes.includes(context?.weaponType)||
     context?.canExecute?.(fragment)!==true)return null;
  return {...fragment,timing:{mode:'motion',start:0,interval:motion.duration,recovery:motion.duration}};
}
export function fragmentStaminaCost(fragment, repeat, speed, power) {
  return Math.ceil(fragment.staminaBase * repeat * power * speed ** 2);
}

// Impact silhouette belongs to the action, not the chosen mana palette.
export function skillImpactStyle(id){
  const fragment=skillFragments.get(id==='custom.thrust'?'thrust':id)??skillFragments.getByMotion(id);
  return fragment?.impactStyle??'focus';
}

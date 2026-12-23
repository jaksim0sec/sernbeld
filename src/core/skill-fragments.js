import {getGrade} from './shared-items.js';
// Version 1: action fragments reference the existing motion registry; they do not
// copy keyframes or encode gameplay behavior in animation data. Authored lab
// powers are the existing provisional values, not production balance.
export const SKILL_FRAGMENT_SCHEMA_VERSION = 1;
export const REASSEMBLY_CHANNEL = 3.2;
const definitions = [
  {"id":"thrust","grade":"normal","name":"찌르기","weaponTypes":[],"motionId":null,"proceduralMotionId":"legacy.thrust","handlerId":"legacy.thrust","fxId":null,"availability":"production","unlock":{"type":"basic"},"timing":{"mode":"procedural","start":0.3,"interval":0.45,"recovery":0.25},"staminaBase":8,"legacyMotionAlias":false,"impactStyle":"focus","iconId":"thrust"},
  {"id":"sword.slash","grade":"normal","name":"베기","weaponTypes":["sword"],"motionId":"claude.combat.slash","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.slash","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":14,"legacyMotionAlias":true,"impactStyle":"focus","iconId":"sword.slash","fieldTag":"physical","contactKinds":["melee"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"sword.backhand","grade":"high","name":"역베기","weaponTypes":["sword"],"motionId":"claude.combat.backhand","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.backhand","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":14,"legacyMotionAlias":true,"impactStyle":"focus","iconId":"sword.backhand","fieldTag":"physical","contactKinds":["melee"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"sword.cleave","grade":"high","name":"도약 참격","weaponTypes":["sword"],"motionId":"claude.combat.cleave","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.cleave","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":14,"legacyMotionAlias":true,"impactStyle":"focus","iconId":"sword.cleave","fieldTag":"physical","contactKinds":["melee"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"sword.dash","grade":"rare","name":"돌진 찌르기","weaponTypes":["sword"],"motionId":"claude.combat.dash","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.dash","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":14,"legacyMotionAlias":true,"impactStyle":"focus","iconId":"sword.dash","fieldTag":"physical","contactKinds":["melee"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"greatsword.gsweep","grade":"normal","name":"휩쓸기","weaponTypes":["greatsword"],"motionId":"claude.combat.gsweep","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.gsweep","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":24,"legacyMotionAlias":true,"impactStyle":"burst","iconId":"greatsword.gsweep","fieldTag":"physical","contactKinds":["melee"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"greatsword.gspin","grade":"high","name":"회전 참격","weaponTypes":["greatsword"],"motionId":"claude.combat.gspin","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.gspin","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":24,"legacyMotionAlias":true,"impactStyle":"burst","iconId":"greatsword.gspin","fieldTag":"physical","contactKinds":["melee"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"greatsword.gslam","grade":"rare","name":"대지 강타","weaponTypes":["greatsword"],"motionId":"claude.combat.gslam","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.gslam","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":24,"legacyMotionAlias":true,"impactStyle":"burst","iconId":"greatsword.gslam","fieldTag":"physical","contactKinds":["melee","area"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"wand.bolt","grade":"normal","name":"마력탄","weaponTypes":["wand"],"motionId":"claude.combat.bolt","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.bolt","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":14,"legacyMotionAlias":true,"impactStyle":"focus","iconId":"wand.bolt","fieldTag":"magic","contactKinds":["segment"],"minManaPerStep":1,"balanceState":"provisional"},
  {"id":"wand.boltL","grade":"high","name":"응축 마력탄","weaponTypes":["wand"],"motionId":"claude.combat.boltL","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.boltL","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":14,"legacyMotionAlias":true,"impactStyle":"focus","iconId":"wand.boltL","fieldTag":"magic","contactKinds":["segment"],"minManaPerStep":1,"balanceState":"provisional"},
  {"id":"wand.thunder","grade":"rare","name":"낙뢰","weaponTypes":["wand"],"motionId":"claude.combat.thunder","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.thunder","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":14,"legacyMotionAlias":true,"impactStyle":"conduction","iconId":"wand.thunder","fieldTag":"magic","contactKinds":["area"],"minManaPerStep":1,"balanceState":"provisional"},
  {"id":"wand.nova","grade":"rare","name":"마력 폭발","weaponTypes":["wand"],"motionId":"claude.combat.nova","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.nova","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":14,"legacyMotionAlias":true,"impactStyle":"burst","iconId":"wand.nova","fieldTag":"magic","contactKinds":["area"],"minManaPerStep":1,"balanceState":"provisional"},
  {"id":"bow.shot","grade":"normal","name":"속사","weaponTypes":["bow"],"motionId":"claude.combat.shot","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.shot","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":12,"legacyMotionAlias":true,"impactStyle":"focus","iconId":"bow.shot","fieldTag":"physical","contactKinds":["segment","area"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"bow.pierce","grade":"high","name":"관통 사격","weaponTypes":["bow"],"motionId":"claude.combat.pierce","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.pierce","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":12,"legacyMotionAlias":true,"impactStyle":"focus","iconId":"bow.pierce","fieldTag":"physical","contactKinds":["segment","area"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"bow.backstep","grade":"high","name":"후퇴 사격","weaponTypes":["bow"],"motionId":"claude.combat.backstep","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.backstep","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":12,"legacyMotionAlias":true,"impactStyle":"focus","iconId":"bow.backstep","fieldTag":"physical","contactKinds":["segment","area"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"bow.rain","grade":"rare","name":"화살비","weaponTypes":["bow"],"motionId":"claude.combat.rain","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.rain","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":12,"legacyMotionAlias":true,"impactStyle":"focus","iconId":"bow.rain","fieldTag":"physical","contactKinds":["segment","area"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"wand.bloomcast","grade":"heroic","name":"마력 개화","weaponTypes":["wand"],"motionId":"claude.combat.bloomcast","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.bloomcast","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":14,"legacyMotionAlias":true,"impactStyle":"burst","iconId":"wand.bloomcast","fieldTag":"magic","contactKinds":["area"],"minManaPerStep":1,"balanceState":"provisional"},

  {"id":"wand.reassemble","grade":"rare","name":"유골 재조립","weaponTypes":["wand"],"motionId":"serneld.combat.reassemble","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"serneld.combat.reassemble","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":7,"basePower":1,"legacyMotionAlias":true,"impactStyle":"circulation","iconId":"wand.reassemble","fieldTag":"magic","contactKinds":["area"],"minManaPerStep":8,"balanceState":"provisional","effect":"reanimate"},
  {"id":"hwando.hdraw","grade":"normal","name":"발도","weaponTypes":["hwando"],"motionId":"claude.combat.hdraw","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.hdraw","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":15,"legacyMotionAlias":true,"impactStyle":"focus","iconId":"hwando.hdraw","fieldTag":"physical","contactKinds":["melee"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"hwando.hfold","grade":"high","name":"되베기","weaponTypes":["hwando"],"motionId":"claude.combat.hfold","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.hfold","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":15,"legacyMotionAlias":true,"impactStyle":"focus","iconId":"hwando.hfold","fieldTag":"physical","contactKinds":["melee"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"hwando.hturn","grade":"high","name":"회신 베기","weaponTypes":["hwando"],"motionId":"claude.combat.hturn","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.hturn","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":15,"legacyMotionAlias":true,"impactStyle":"focus","iconId":"hwando.hturn","fieldTag":"physical","contactKinds":["melee"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"hwando.hrooster","grade":"high","name":"금계독립","weaponTypes":["hwando"],"motionId":"claude.combat.hrooster","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.hrooster","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":15,"legacyMotionAlias":true,"impactStyle":"focus","iconId":"hwando.hrooster","fieldTag":"physical","contactKinds":["melee"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"hwando.hpass","grade":"rare","name":"발초심사","weaponTypes":["hwando"],"motionId":"claude.combat.hpass","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.hpass","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":15,"legacyMotionAlias":true,"impactStyle":"focus","iconId":"hwando.hpass","fieldTag":"physical","contactKinds":["melee"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"hwando.hflash","grade":"rare","name":"납도참","weaponTypes":["hwando"],"motionId":"claude.combat.hflash","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.hflash","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":15,"legacyMotionAlias":true,"impactStyle":"focus","iconId":"hwando.hflash","fieldTag":"physical","contactKinds":["melee","area"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"jochong.jfire","grade":"normal","name":"방포","weaponTypes":["jochong"],"motionId":"claude.combat.jfire","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.jfire","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":12,"legacyMotionAlias":true,"impactStyle":"focus","iconId":"jochong.jfire","fieldTag":"physical","contactKinds":["segment"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"jochong.jbash","grade":"normal","name":"총대치기","weaponTypes":["jochong"],"motionId":"claude.combat.jbash","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.jbash","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":12,"legacyMotionAlias":true,"impactStyle":"focus","iconId":"jochong.jbash","fieldTag":"physical","contactKinds":["melee"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"jochong.jheave","grade":"high","name":"총대 올려치기","weaponTypes":["jochong"],"motionId":"claude.combat.jheave","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.jheave","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":12,"legacyMotionAlias":true,"impactStyle":"focus","iconId":"jochong.jheave","fieldTag":"physical","contactKinds":["melee"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"jochong.jkneel","grade":"high","name":"앉아쏴","weaponTypes":["jochong"],"motionId":"claude.combat.jkneel","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.jkneel","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":12,"legacyMotionAlias":true,"impactStyle":"focus","iconId":"jochong.jkneel","fieldTag":"physical","contactKinds":["segment"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"jochong.jscatter","grade":"rare","name":"조란환","weaponTypes":["jochong"],"motionId":"claude.combat.jscatter","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.jscatter","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":12,"legacyMotionAlias":true,"impactStyle":"burst","iconId":"jochong.jscatter","fieldTag":"physical","contactKinds":["melee"],"minManaPerStep":0,"balanceState":"provisional"},
  {"id":"jochong.jpowder","grade":"rare","name":"화약통 폭파","weaponTypes":["jochong"],"motionId":"claude.combat.jpowder","proceduralMotionId":null,"handlerId":"authored-combat","fxId":"claude.combat.jpowder","availability":"production","unlock":{"type":"basic"},"timing":{"mode":"motion"},"staminaBase":8,"basePower":12,"legacyMotionAlias":true,"impactStyle":"burst","iconId":"jochong.jpowder","fieldTag":"physical","contactKinds":["area"],"minManaPerStep":0,"balanceState":"provisional"},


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
    if(raw.handlerId==='authored-combat'&&(!['physical','magic'].includes(raw.fieldTag)||!Array.isArray(raw.contactKinds)||!raw.contactKinds.length||raw.contactKinds.some(k=>!['melee','segment','area'].includes(k))||!Number.isSafeInteger(raw.minManaPerStep)||raw.minManaPerStep<0))throw Error('Invalid contact policy: '+raw.id);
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

// Visual resources, independent from equipable skills and gameplay effect policy.
const effectDefinitions = freeze([{"id":"fx.shield","legacyId":"wand.aegis","name":"보호막","weaponTypes":["wand"],"motionId":"claude.combat.aegis","fxId":"claude.combat.aegis","timing":{"mode":"motion"},"impactStyle":"anchor","iconId":"fx.shield"},{"id":"fx.heal","legacyId":"wand.mend","name":"회복","weaponTypes":["wand"],"motionId":"claude.combat.mend","fxId":"claude.combat.mend","timing":{"mode":"motion"},"impactStyle":"circulation","iconId":"fx.heal"}]);
export const effectResources = Object.freeze({
  list:()=>[...effectDefinitions],
  get:id=>effectDefinitions.find(e=>e.id===id)??null,
  getByMotion:id=>effectDefinitions.find(e=>e.motionId===id)??null,
  resolve:id=>effectDefinitions.find(e=>e.id===id||e.motionId===id||e.legacyId===id)??null
});
const fragmentGlyphs=Object.freeze({
 'hwando.hdraw':'M3 17l6-2M9 15Q17 13 21 5M8 12l3 5M4 21q9 0 15-6',
 'hwando.hfold':'M19 3Q17 12 8 17M9 14l3 4M8 17l-4 3M5 5q9-2 14 6m0-4v4h-4',
 'hwando.hturn':'M20 12a8 8 0 1 1-4-7m0-3v4h-4M12 12l9-3M10 9l3 5',
 'hwando.hrooster':'M12 8v7l-3 6M12 13l5 1-1 4M12 5a1.5 1.5 0 1 0 0-.1M9 10l3-1 3-6m-2 4 4 1',
 'hwando.hpass':'M2 19h7M3 15h5M8 17Q17 16 22 7M10 13l3 5M13 21h8',
 'hwando.hflash':'M4 4l16 13M20 4 4 17M3 11h18M9 21h6M12 2v5',
 'jochong.jfire':'M3 18l4-2 9-7M5 19l-2-1M9 12l2 3M18 8l3-2m-3 4h3m-6-5V2',
 'jochong.jbash':'M4 5l10 9 4 1 2 4-4 2-3-4L3 7M19 8l2-3m-6 3V4m7 7h-3',
 'jochong.jheave':'M9 21l3-11 4-5 3 2-3 6-4 8M6 13V4m-3 3 3-3 3 3',
 'jochong.jkneel':'M4 14l14-5M7 13l1 4h5l1 4M8 17l-4 4M9 9a1.5 1.5 0 1 0 0-.1M20 8l2-1m-2 4 2 1',
 'jochong.jscatter':'M3 13l7-1M4 16l2-3M12 11l9-6M12 12h10M12 13l9 6M15 7l1-1m0 11 1 1',
 'jochong.jpowder':'M8 10a5 5 0 1 0 6 0V7H8v3M11 7V4q0-2 3-2M18 9l3-2m-2 6h3m-4 4 3 2',
 'wand.reassemble':'M4 17v-4m-2 2 2-2 2 2M8 18a7 7 0 1 0-2-8m5 1 4 4m-1-6 2-1 1 2-2 2m-4 2-2 2 1 2 2-1',"thrust":"M7 17 17 7l4-4-2 7-10 9M5 15l4 4m-4 0 2 2M3 10l5-2M12 21l2-5","sword.slash":"M4 19C13 20 20 12 21 4M5 14l9-9 3-2-1 4-9 9M4 12l4 4","sword.backhand":"M20 19C11 20 4 12 3 4M19 14l-9-9-3-2 1 4 9 9M20 12l-4 4","sword.cleave":"M5 19 12 4l7 15M8 13l4-4 4 4M12 18v3","sword.dash":"M7 12h11l3-3-1 6H7m3-6v6M2 7h6M2 17h5","greatsword.gsweep":"M3 9C5 18 17 21 21 9M5 12l14-7M15 5h4v4","greatsword.gspin":"M18 5A8 8 0 1 0 20 15M18 2v5h-5M12 8v8m-4-4h8","greatsword.gslam":"M12 3v12m-4-4 4 4 4-4M3 20l4-4 5 4 5-4 4 4","wand.bolt":"M3 14h7M5 9h5M9 18h3M15 7l5 5-5 5-5-5Z","wand.boltL":"M2 12h4M12 4l8 8-8 8-8-8Z M12 8l4 4-4 4-4-4Z","wand.thunder":"M13 2 5 13h6l-1 9 9-13h-6l1-7Z","wand.nova":"M12 3v4m0 10v4M3 12h4m10 0h4M5 5l3 3m8 8 3 3M5 19l3-3m8-8 3-3M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0","bow.shot":"M4 12h17m-5-4 5 4-5 4M5 4q11 8 0 16l3-8Z","bow.pierce":"M3 12h18m-5-4 5 4-5 4M8 5v14M12 5v14","bow.backstep":"M10 7 5 12l5 5M5 12h8m4-6 4 6-4 6","bow.rain":"M5 3v13m-3-3 3 3 3-3M12 7v14m-3-3 3 3 3-3M19 3v13m-3-3 3 3 3-3","wand.bloomcast":"M12 12C2 12 4 3 9 6l3 6C12 2 21 4 18 9l-6 3C22 12 20 21 15 18l-3-6C12 22 3 20 6 15Z","fx.shield":"M12 3 20 6v6c0 4-4 7-8 9-4-2-8-5-8-9V6l8-3ZM9 12l2 2 4-4","fx.heal":"M12 6v12M6 12h12M4 7q-2 6 3 10m13-10q2 6-3 10"});
export function skillFragmentIcon(id) {
  const entry=skillFragments.get(id)??effectResources.get(id);
  const path=entry&&fragmentGlyphs[entry.iconId];
  return path?'<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" data-skill-icon="'+entry.iconId+'"><path d="'+path+'" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>':'';
}
export const skillFragmentGrade=id=>getGrade(skillFragments.get(id)?.grade);

export function fragmentMotionMatches(fragment, motion) {
  return !!fragment && fragment.timing.mode === 'motion' && motion?.id === fragment.motionId &&
    motion.category === 'combat' && Array.isArray(motion.weaponTypes) &&
    fragment.weaponTypes.every(w => motion.weaponTypes.includes(w)) &&
    Number.isFinite(motion.duration) && motion.duration > 0 &&
    (fragment.handlerId !== 'authored-combat' || motion.fieldTags?.includes(fragment.fieldTag));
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
// Keep the authored recovery recognizable without restoring the old inter-stage wait.
export const PLAYER_RECOVERY_RATE=1.25;
export function motionRecoveryStart(motion){
  const tail=motion.referencePhases?.at(-1);
  return tail?.[2]==='Recover'&&tail[3]!==1?tail[0]:motion.duration;
}
export function playerMotionDuration(motion){
  const start=motionRecoveryStart(motion);
  return start+(motion.duration-start)/PLAYER_RECOVERY_RATE;
}

export function productionSkillFragment(id,context) {
  const fragment=storableSkillFragment(id);
  if(!fragment)return null;
  if(fragment.timing.mode==='procedural')return fragment;
  const motion=context?.motionRegistry?.get(fragment.motionId);
  if(!fragmentMotionMatches(fragment,motion)||!fragment.weaponTypes.includes(context?.weaponType)||
     context?.canExecute?.(fragment)!==true)return null;
  const duration=playerMotionDuration(motion);
  return {...fragment,timing:{mode:'motion',start:0,interval:duration,recovery:duration}};
}
export function fragmentStaminaCost(fragment, repeat, speed, power) {
  return Math.ceil(fragment.staminaBase * repeat * power * speed ** 2);
}

// Impact silhouette belongs to the action, not the chosen mana palette.
export function skillImpactStyle(id){
  const fragment=skillFragments.get(id==='custom.thrust'?'thrust':id)??skillFragments.getByMotion(id)??effectResources.resolve(id);
  return fragment?.impactStyle??'focus';
}

// Provisional paid-cycle profile; separate from legacy and ordinary attacks.
const cycleProfiles=new Map([
 ['thrust',Object.freeze({minMana:4,maxMana:12,maxRepeat:3})],
 ['sword.slash',Object.freeze({minMana:4,maxMana:16,maxRepeat:3})],
 ['sword.backhand',Object.freeze({minMana:6,maxMana:20,maxRepeat:2})],
 ['sword.cleave',Object.freeze({minMana:12,maxMana:30,maxRepeat:1})],
 ['sword.dash',Object.freeze({minMana:14,maxMana:32,maxRepeat:1})],
 ['greatsword.gsweep',Object.freeze({minMana:6,maxMana:20,maxRepeat:2})],
 ['greatsword.gspin',Object.freeze({minMana:15,maxMana:35,maxRepeat:1})],
 ['greatsword.gslam',Object.freeze({minMana:38,maxMana:65,maxRepeat:1})],
 ['bow.shot',Object.freeze({minMana:4,maxMana:16,maxRepeat:3})],
 ['bow.pierce',Object.freeze({minMana:10,maxMana:28,maxRepeat:2})],
 ['bow.backstep',Object.freeze({minMana:10,maxMana:24,maxRepeat:1})],
 ['bow.rain',Object.freeze({minMana:38,maxMana:65,maxRepeat:1})],
 ['wand.reassemble',Object.freeze({minMana:8,maxMana:18,maxRepeat:1})],
 ['wand.bolt',Object.freeze({minMana:6,maxMana:20,maxRepeat:3})],
 ['wand.boltL',Object.freeze({minMana:14,maxMana:32,maxRepeat:1})],
 ['wand.thunder',Object.freeze({minMana:28,maxMana:55,maxRepeat:1})],
 ['wand.nova',Object.freeze({minMana:38,maxMana:65,maxRepeat:1})],
 ['wand.bloomcast',Object.freeze({minMana:48,maxMana:80,maxRepeat:1})],
 ['hwando.hdraw',Object.freeze({minMana:4,maxMana:16,maxRepeat:3})],
 ['hwando.hfold',Object.freeze({minMana:6,maxMana:20,maxRepeat:2})],
 ['hwando.hturn',Object.freeze({minMana:12,maxMana:30,maxRepeat:2})],
 ['hwando.hrooster',Object.freeze({minMana:12,maxMana:30,maxRepeat:1})],
 ['hwando.hpass',Object.freeze({minMana:14,maxMana:32,maxRepeat:1})],
 ['hwando.hflash',Object.freeze({minMana:34,maxMana:62,maxRepeat:1})],
 ['jochong.jfire',Object.freeze({minMana:8,maxMana:22,maxRepeat:2})],
 ['jochong.jbash',Object.freeze({minMana:4,maxMana:16,maxRepeat:2})],
 ['jochong.jheave',Object.freeze({minMana:8,maxMana:22,maxRepeat:1})],
 ['jochong.jkneel',Object.freeze({minMana:14,maxMana:36,maxRepeat:1})],
 ['jochong.jscatter',Object.freeze({minMana:16,maxMana:36,maxRepeat:1})],
 ['jochong.jpowder',Object.freeze({minMana:38,maxMana:65,maxRepeat:1})]
]);
export const cycleFragmentProfile=id=>cycleProfiles.get(id)??null;
const basicFragments=Object.freeze({sword:'sword.slash',greatsword:'greatsword.gsweep',bow:'bow.shot',wand:'wand.bolt',hwando:'hwando.hdraw',jochong:'jochong.jfire'});
export const basicFragmentForWeapon=type=>Object.hasOwn(basicFragments,type)?basicFragments[type]:null;
if(cycleProfiles.size!==skillFragments.list().length||skillFragments.list().some(f=>!cycleProfiles.has(f.id)))throw Error('Incomplete cycle profile');

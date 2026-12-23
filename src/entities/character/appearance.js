import { REFERENCE_EYES } from './reference-eyes.js';
import {normalizeHair} from './hair/catalog.js';

// Stable character appearance contracts shared by the studio import and NPC runtime.
// Do not infer a character's gender from their occupation: assigned cast metadata wins.
export const FACE_KEYS = Object.freeze([
 'headWidth','headHeight','skull','forehead','foreheadHeight','temple',
 'brow','socket','eyeHeight','eyeGap','eyeSpan','eyeTilt','under',
 'zygoma','cheek','cheekLift','bridge','bridgeW','tip','noseY','wing',
 'mouthY','mouthZ','mouthW','philtrum','jawWidth','jawY','chinY','chinZ','chinWidth'
]);
// Canonical artist-approved starting shape from SERNBELD_character-2.json.
export const DEFAULT_FACE_WEIGHTS=Object.freeze({
 headWidth:-.153,headHeight:0,skull:0,forehead:-.248,foreheadHeight:-.575,temple:.012,
 brow:-.437,socket:.355,eyeHeight:-.456,eyeGap:-.43,eyeSpan:-.411,eyeTilt:.164,under:-.73,
 zygoma:0,cheek:-.184,cheekLift:.418,bridge:-.141,bridgeW:-.334,tip:-.396,noseY:.356,wing:-.987,
 mouthY:-.227,mouthZ:-.554,mouthW:-.592,philtrum:-.698,jawWidth:-.16,jawY:.001,chinY:-.116,chinZ:-.3,chinWidth:-.511
});
// Preserve the former presets' differences from their former default, but
// apply those differences to the new canonical shape instead of zeroing it.
const FACE_PRESET_OFFSETS=Object.freeze({
 slim:{},
 base:{headWidth:.16,eyeHeight:-.18,jawWidth:.28,chinWidth:.24,chinY:-.16},
 round:{headWidth:.34,eyeHeight:-.18,jawWidth:.46,chinWidth:.24,chinY:-.38,cheek:.24},
 angular:{headWidth:.16,eyeHeight:-.18,jawWidth:.60,chinWidth:.51,chinY:-.11,cheek:-.12}
});
// Where men's faces start instead, and each body's own feature sizes (owner, 2026-12-23).
const BODY_FACE=Object.freeze({male:Object.freeze({headWidth:-.02,headHeight:.16,skull:.25,zygoma:.07,jawWidth:.08,jawY:.24,chinY:.33,chinWidth:-.24,mouthZ:-.04})});
export const BODY_FEATURES=Object.freeze({female:Object.freeze({eye:Object.freeze({scaleX:.98})}),male:Object.freeze({eye:Object.freeze({scaleX:.94,offsetX:-.004})})});
export function facePresetValues(id='slim',body='female'){
 const start=BODY_FACE[body]??{},offsets=Object.hasOwn(FACE_PRESET_OFFSETS,id)?FACE_PRESET_OFFSETS[id]:FACE_PRESET_OFFSETS.slim;
 return FACE_KEYS.map(key=>Math.max(-1,Math.min(1,Math.round(((start[key]??DEFAULT_FACE_WEIGHTS[key])+(offsets[key]??0))*1000)/1000)));
}
export const PALETTES = Object.freeze({
 porcelain:[0.988,0.888,0.838],peach:[0.988,0.847,0.769],
 ivory:[0.969,0.856,0.762],warm:[0.944,0.774,0.641],
 tan:[0.752,0.571,0.441],deep:[0.608,0.442,0.355]
});
// Legacy IDs are accepted at input boundaries, but profiles always use the new meshes.
const LEGACY_EYES=Object.freeze({
 neutral:'reference-basic',wide:'reference-round',narrow:'reference-slit',
 round:'reference-round',almond:'reference-flat',sleepy:'reference-half',
 sharp:'reference-sharp',droop:'reference-droop',closed:'reference-closed',
 smiling:'reference-squint'
});
export function normalizeEyeStyle(eye,fallback='reference-basic'){
 if(Object.hasOwn(REFERENCE_EYES,eye))return eye;
 return Object.hasOwn(LEGACY_EYES,eye)?LEGACY_EYES[eye]:fallback;
}
// Keep the original seeded eight-slot distribution and all subsequent RNG draws.
const NPC_EYES=Object.freeze(['neutral','wide','narrow','round','almond','sleepy','sharp','droop'].map(eye=>LEGACY_EYES[eye]));
const BROWS=['soft','straight','angled','thick','thin','worried','raised','short'];
const MOUTHS=['closed','smile','parted','frown','smirk','cat','small','surprised','grin'];
// Shared authored preset corrections from SERNBELD_character-3.json.
// No body, face morph, colour or selection data is registered here.
export const DEFAULT_FEATURE_ADJUSTMENTS=Object.freeze({
 "eye:reference-closed":Object.freeze({"scaleX":0.884,"offsetX":-0.018,"offsetY":-0.014}),
 "eye:reference-round":Object.freeze({"scaleY":0.827,"offsetY":-0.025}),
 "eye:reference-slit":Object.freeze({"scaleX":0.999}),
 "eye:reference-squint":Object.freeze({"scaleX":0.923,"offsetX":-0.012,"offsetY":-0.02}),
 "mouth:cat":Object.freeze({"offsetY":-0.008}),
 "mouth:frown":Object.freeze({"scaleY":0.968,"offsetY":-0.012}),
 "mouth:grin":Object.freeze({"scaleX":1.12,"scaleY":0.781,"offsetY":-0.014}),
 "mouth:parted":Object.freeze({"offsetY":-0.027}),
 "mouth:small":Object.freeze({"offsetY":-0.018}),
 "mouth:smirk":Object.freeze({"scaleX":0.97,"offsetY":-0.012}),
 "mouth:surprised":Object.freeze({"scaleY":0.72,"offsetY":-0.018})
});
// Profiles store only absolute overrides that differ from the registered defaults.
export const FEATURE_ADJUSTMENT_CONTROLS=Object.freeze([
 Object.freeze({key:'scaleX',label:'가로 크기',min:.6,max:1.4,initial:1}),
 Object.freeze({key:'scaleY',label:'세로 크기',min:.6,max:1.4,initial:1}),
 Object.freeze({key:'offsetX',label:'가로 위치 / 좌우 간격',min:-.06,max:.06,initial:0}),
 Object.freeze({key:'offsetY',label:'세로 위치',min:-.07,max:.07,initial:0}),
 Object.freeze({key:'offsetZ',label:'앞뒤 위치',min:-.012,max:.025,initial:0})
]);
export function featureAdjustmentKey(kind,variant){
 if(kind==='nose')return 'nose';
 if(kind==='eye'&&Object.hasOwn(REFERENCE_EYES,variant))return 'eye:'+variant;
 if(kind==='brow'&&BROWS.includes(variant))return 'brow:'+variant;
 if(kind==='mouth'&&MOUTHS.includes(variant))return 'mouth:'+variant;
 return null;
}
export function normalizeFeatureAdjustments(raw){
 const result={};
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return result;
 for(const key of Object.keys(raw).sort()){
  const [kind,variant]=key.split(':');
  if(featureAdjustmentKey(kind,variant)!==key)continue;
  const input=raw[key];if(!input||typeof input!=='object')continue;
  const entry={};
  for(const {key:k,min,max,initial} of FEATURE_ADJUSTMENT_CONTROLS){
   const baseline=DEFAULT_FEATURE_ADJUSTMENTS[key]?.[k]??initial;
   const v=Object.hasOwn(input,k)&&Number.isFinite(input[k])?Math.min(max,Math.max(min,input[k])):baseline;
   if(v!==baseline)entry[k]=v;
  }
  if(Object.keys(entry).length)result[key]=entry;
 }
 return result;
}

// Resolve once at rendering boundaries. Imported corrections equal to the
// registered baseline are not applied twice. Explicit identity values can
// still override a nonidentity baseline.
export function resolveFeatureAdjustments(raw){
 const result=Object.fromEntries(Object.entries(DEFAULT_FEATURE_ADJUSTMENTS).map(([key,value])=>[key,{...value}]));
 for(const [key,value] of Object.entries(normalizeFeatureAdjustments(raw)))result[key]={...result[key],...value};
 return result;
}
const GLASSES=['none','round','square','biground'];
const MUSTACHES=['none','classic','box','pencil'];
const BLUSHES=['none','natural','peach','rose'];
const NAMED=Object.freeze({
 bran:'male',sera:'female',goram:'male',miel:'female',tino:'male',iva:'female'
});
const RESIDENT_NAMES=Object.freeze({
 '오렌':'male','하나':'female','피트':'male','루사':'female','벨':'female',
 '마르코':'male','비비':'female','사샤':'female','토마':'male','에린':'female',
 '노아':'male','카이':'male','렌':'male','유리':'female','도린':'male',
 '페이':'female','실라':'female','보르':'male'
});
function hash(text) {
 let n=2166136261;
 for(let i=0;i<text.length;i++){n=Math.imul(n ^ text.charCodeAt(i),16777619);}
 return n>>>0;
}
function random32(seed){let n=seed>>>0;return ()=>{n=(n+0x6D2B79F5)|0;let t=Math.imul(n^(n>>>15),1|n);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296;};}
export function normalizeStudioCharacter(data={}) {
 const source=data?.character ?? data;
 if(!source || typeof source!=='object') throw new Error('Invalid character settings');
 const body=source.body==='male'?'male':'female';
 const values=Array.isArray(source.values)&&source.values.length===FACE_KEYS.length?
  source.values.map(v=>Number.isFinite(v)?Math.max(-1,Math.min(1,v)):0):
  facePresetValues('slim',body);
 const pick=(key,allowed,defaultValue)=>allowed.includes(source[key])?source[key]:defaultValue;
 const featureAdjustments=normalizeFeatureAdjustments(source.featureAdjustments),hair=normalizeHair(source.hair);
 return {
  body,eye:normalizeEyeStyle(source.eye),brow:pick('brow',BROWS,'thin'),
  mouth:pick('mouth',MOUTHS,'cat'),skin:pick('skin',Object.keys(PALETTES),'porcelain'),
  iris:/^#[0-9a-f]{6}$/i.test(source.iris||'')?source.iris:'#775e64',
  glasses:pick('glasses',GLASSES,'none'),
  moustache:pick('moustache',MUSTACHES,'none'),blush:pick('blush',BLUSHES,'rose'),
  values,pose:source.pose&&typeof source.pose==='object'?source.pose:{},
  ...(hair?{hair}:{}),
  ...(Object.keys(featureAdjustments).length?{featureAdjustments}:{})
 };
}
// How far a resident's face may leave the approved starting shape. Features sit
// on that shape; pulling all thirty values at random tore them out of place.
const NPC_FACE_RANGE=Object.freeze({
 headWidth:.10,headHeight:.10,skull:.10,forehead:.08,foreheadHeight:.10,temple:.08,
 brow:.08,socket:.06,eyeHeight:.10,eyeGap:.10,eyeSpan:.10,eyeTilt:.16,under:.06,
 zygoma:.10,cheek:.16,cheekLift:.14,bridge:.08,bridgeW:.08,tip:.08,noseY:.10,wing:.05,
 mouthY:.08,mouthZ:.05,mouthW:.12,philtrum:.06,jawWidth:.14,jawY:.12,chinY:.12,chinZ:.08,chinWidth:.14
});
const NPC_FACE_PRESETS=Object.freeze({female:['slim','slim','base','round'],male:['base','angular','slim','base']});
// Mostly fair, rosy skin; the yellower and darker tones are the exception.
const NPC_SKIN=Object.freeze([['porcelain',.45],['peach',.90],['ivory',.93],['warm',.975],['tan',.99],['deep',1]]);
// A resting face keeps its mouth shut and its brows down; the rest is expression.
const NPC_RESTING_MOUTH=Object.freeze({parted:'closed',frown:'closed'}),NPC_RESTING_BROW=Object.freeze({worried:'soft',raised:'thin'});
// Hair of the people of this place: black and dark browns, some grey. Drawn from its
// own dice, so nobody's face changed when hair was given out.
const NPC_HAIR=Object.freeze({male:['part-11','crop-12','part-11','crop-12'],female:['bob-01','bun-07','bob-01','bun-07','twins-08']});
const NPC_HAIR_COLOR=Object.freeze([['#302b2e',.42],['#3d3330',.68],['#54423a',.86],['#6d4a3f',.94],['#8b8787',1]]);
export function residentHair(gender,key){
 const rnd=random32(hash('hair|'+key)),styles=NPC_HAIR[gender]??NPC_HAIR.female,style=styles[Math.floor(rnd()*styles.length)],tone=rnd();
 return {version:1,style,front:rnd()<.5?'mirrored':'swept',flyaway:rnd()<.6,color:NPC_HAIR_COLOR.find(([,upTo])=>tone<upTo)[0]};
}
export function resolveNpcAppearance(def) {
 const id=String(def.id??''),name=String(def.name??''),title=String(def.title??'');
 const key=id+'|'+name+'|'+title;
 const seed=hash(key),rnd=random32(seed);
 const gender=def.gender==='male'||def.gender==='female'?def.gender:
  NAMED[id]??RESIDENT_NAMES[name]??(rnd()<.5?'female':'male');
 // Appearance is stable across sessions. Role/title influences the seed, never imposes a gender.
 const preset=facePresetValues(NPC_FACE_PRESETS[gender][(seed>>>9)%4],gender),slim=facePresetValues('slim',gender);
 const values=FACE_KEYS.map((key,i)=>Math.max(-1,Math.min(1,Math.round((slim[i]+(preset[i]-slim[i])*.6+(rnd()*2-1)*NPC_FACE_RANGE[key])*1000)/1000)));
 const tone=rnd(),skin=NPC_SKIN.find(([,upTo])=>tone<upTo)[0];
 const eyes=NPC_EYES[Math.floor(rnd()*NPC_EYES.length)],brow=BROWS[Math.floor(rnd()*BROWS.length)],mouth=MOUTHS[Math.floor(rnd()*6)];
 return {
  id,name,title,gender,
  character:normalizeStudioCharacter({
   body:gender,eye:eyes,brow:NPC_RESTING_BROW[brow]??brow,mouth:NPC_RESTING_MOUTH[mouth]??mouth,skin,
   iris:['#69554d','#9e71a4','#5d8571','#645f75'][Math.floor(rnd()*4)],
   glasses:rnd()<.13?GLASSES[1+Math.floor(rnd()*3)]:'none',
   moustache:gender==='male'&&rnd()<.08?'classic':'none', // a thin line reads as a second mouth

   blush:rnd()<.25?'natural':'none',values,pose:{},hair:def.hair??residentHair(gender,key)
  })
 };
}
export function npcHeadScale(profile) {
 const v=profile?.character?.values??[];
 const get=key=>v[FACE_KEYS.indexOf(key)]||0;
 return [1+.075*get('headWidth')+.04*get('jawWidth'),
         1+.055*get('headHeight')+.04*get('chinY'),
         1+.05*get('skull')+.03*get('tip')];
}

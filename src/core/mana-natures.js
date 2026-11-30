// Mana nature is a data palette, not a weapon class or gameplay effect.
const records = [
  {id:'focus',name:'집중',color:'#65C9D8'},
  {id:'burst',name:'격발',color:'#FF9950'},
  {id:'conduction',name:'전도',color:'#B88CFF'},
  {id:'anchor',name:'정착',color:'#FFD27A'},
  {id:'circulation',name:'순환',color:'#6FE3A8'},
  {id:'erosion',name:'침식',color:'#E44959'}
].map(Object.freeze);
export const MANA_NATURES=Object.freeze(records.map(r=>r.id));
export const manaNatureProfiles=Object.freeze(records);
export function getManaNature(id){return records.find(r=>r.id===id)??null;}
export function validManaNature(id){return id===undefined||getManaNature(id)!==null;}

// Source primary colors are authoring references, not a nature/weapon lock.
// The source motion and FX choreography remain unchanged.
const presets=Object.freeze({
 'claude.combat.slash':['focus','#8ff0e2'],'claude.combat.backhand':['focus','#8ff0e2'],
 'claude.combat.cleave':['focus','#8ff0e2'],'claude.combat.dash':['focus','#8ff0e2'],
 'claude.combat.gsweep':['burst','#ff9a4a'],'claude.combat.gspin':['burst','#ff9a4a'],
 'claude.combat.gslam':['burst','#ff9a4a'],'claude.combat.bolt':['focus','#7fd4ff'],
 'claude.combat.boltL':['focus','#7fd4ff'],'claude.combat.thunder':['conduction','#b88cff'],
 'claude.combat.nova':['burst','#c59bff'],'claude.combat.bloomcast':['burst','#ffd27a'],
 'claude.combat.aegis':['anchor','#ffbf5c'],'claude.combat.mend':['circulation','#6fe3a8'],
 'claude.combat.shot':['focus','#ffd36e'],'claude.combat.pierce':['focus','#bfe6ff'],
 'claude.combat.backstep':['focus','#9ff0b4'],'claude.combat.rain':['focus','#ffd36e']
});
export function defaultManaNature(motionId){return Object.hasOwn(presets,motionId)?presets[motionId][0]:'focus';}
export function resolveManaNature({natureId,mana,motionId}={}){
 if(!Number.isFinite(mana)||mana<0||!validManaNature(natureId))throw new RangeError('Invalid mana nature input');
 if(mana===0)return Object.freeze({active:false,natureId:null,visualStyle:null});
 const profile=getManaNature(natureId??defaultManaNature(motionId));
 return Object.freeze({active:true,natureId:profile.id,visualStyle:Object.freeze({
  primary:profile.color,sourcePrimary:Object.hasOwn(presets,motionId)?presets[motionId][1]:profile.color
 })});
}

// Transform only color values explicitly routed through the magical FX color
// adapter. Preserve neutral whites/grays and relative chroma/value gradients.
// No geometry, opacity, HDR multiplier, timing, or game state is modified.
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
const isHex=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x);
const clamp=x=>Math.min(1,Math.max(0,x));
const saturation=c=>{const max=Math.max(...c);return max===0?0:(max-Math.min(...c))/max;};
// Immutable per-cast palette objects are short-lived; memoize repeated particle colors.
const tintCache=new WeakMap();
export function tintMagicColor(source,palette){
 if(!palette||!isHex(source)||!isHex(palette.primary)||!isHex(palette.sourcePrimary))return source;
 let cache=tintCache.get(palette);if(!cache){cache=new Map();tintCache.set(palette,cache);}
 if(cache.has(source))return cache.get(source);
 const c=rgb(source),base=rgb(palette.sourcePrimary),target=rgb(palette.primary);
 const sat=saturation(c),bs=saturation(base),ts=saturation(target);
 if(sat<.015||bs<.015||ts<.015)return source;
 const value=Math.max(...c),bv=Math.max(...base),tv=Math.max(...target);
 const v=clamp(tv*value/bv),s=clamp(ts*sat/bs);
 const normalized=target.map(x=>(x-Math.min(...target))/(tv-Math.min(...target)));
 const out=normalized.map(x=>Math.round(255*v*(1-s+s*x)).toString(16).padStart(2,'0'));
 const result='#'+out.join('');if(Object.isFrozen(palette))cache.set(source,result);return result;
}

// Writes assets/motions/claude-v1/fitted.json: the fights of the sword, the
// greatsword, the wand, the bow and the spear, with arms and legs worked out for
// the joints of both bodies. The originals beside it stay as they were written;
// the game reads these in their place. Names build only those again.
import {readFileSync,writeFileSync,appendFileSync,existsSync} from 'node:fs';
import {createBodies} from './joint-limits.mjs';
import {fitAll} from './fit-motions.mjs';
import {guards} from '../platform/web/sparring/guards.mjs';
const base=new URL('../assets/motions/claude-v1/',import.meta.url),read=f=>JSON.parse(readFileSync(new URL(f,base),'utf8'));
const names=process.argv.slice(2).filter(a=>!a.startsWith('--')),to=process.argv.find(a=>a.startsWith('--to='))?.slice(5),file=new URL('fitted.json',base);
const arms=['sword','greatsword','wand','bow','spear'],stances=read('stances.json').filter(r=>arms.includes(r.weaponTypes[0]));
// A raised weapon is a stance of its own: what guards.mjs says, over the stance.
const wards=Object.entries(guards).map(([w,g])=>{const s=stances.find(r=>r.weaponTypes[0]===w),k={...s.keys[0],...g,t:0};return {...structuredClone(s),id:s.id+'-guard',duration:.4,loop:true,keys:[k,{...structuredClone(k),t:.4}]};});
const records=[...stances,...wards,...read('combat.json').filter(r=>arms.includes(r.weaponTypes[0])&&r.id.startsWith('claude.')),...read('reactions.json').filter(r=>arms.includes(r.weaponTypes[0]))];
// The bow's string hand was drawn into the shoulder itself and thrown back past
// it, nearer than an arm can fold. It anchors at the jaw and slips back a little.
for(const r of records)if(r.weaponTypes[0]==='bow'&&r.category==='combat')for(const k of r.keys)if(k.rh&&Math.hypot(k.rh[0]+.13,k.rh[1]-.372,k.rh[2])<.2){
 const up=r.id.endsWith('rain')&&k.t<.5?.06:0,loose=k.rh[3]<0,a=loose?[.92,.28+up*3,.2]:k.rh.slice(3,6),b=loose?[-.15,-.62,.76]:k.rh.slice(6,9);
 k.rh=[...(loose?[-.1,.54-up,.09]:[-.02,.52-up,.12]),...a,...b];k.rp=[-.95,-.05,-.3];if(loose)k.g=[k.g[0],.3];
}
const wanted=r=>!names.length||names.some(n=>n.startsWith('@')?n.slice(1).split('.').every((q,i)=>i?r.category===q:r.weaponTypes[0]===q):r.id.endsWith('.'+n)),old=new Map((names.length&&existsSync(file)?read('fitted.json'):[]).map(r=>[r.id,r]));
const round=v=>typeof v==='number'?Math.round(v*1e3)/1e3:Array.isArray(v)?v.map(round):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,q])=>[k,round(q)])):v;
const list=to?records.filter(wanted):records;
// A bow lies still in its fist, and the string hand goes where the string is.
const out=fitAll(list,await createBodies(),{options:r=>({coarse:r.category==='reaction',...r.weaponTypes[0]==='bow'?{rigid:'l',open:'r',elbow:28,strict:r.category==='combat'?[[r.referencePhases[0][0],r.referencePhases.find(p=>p[3])[0]]]:[]}:{}}),save:r=>to&&appendFileSync(to+'l',JSON.stringify(round(r))+'\n'),kept:r=>wanted(r)?null:old.get(r.id)??null});
writeFileSync(to??file,'[\n'+out.map(r=>JSON.stringify(round(r))).join(',\n')+'\n]\n');console.log(out.length+' motions');

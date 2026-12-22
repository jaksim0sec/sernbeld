// Placement only. Bodies, attacks and pacing come from the original human
// opponents; the site and its daily reset come from the original field data.
import {labOpponents} from '../../../src/entities/character/lab-combatant.js';
import {serneldGroupSites} from '../../../src/core/serneld-content.js';
const site=id=>serneldGroupSites.find(s=>s.id===id);
const [warden,weaver]=labOpponents;
const human=(source,id,dx,dz)=>Object.freeze({...source,id,dx,dz,weapon:source.fragment.split('.')[0],
 attacks:[{fragment:source.fragment,mana:source.mana,nature:source.nature,range:source.attackRange}]});
const outskirts=site('southwest-outskirts');
export const encounters=Object.freeze([
 {id:outskirts.id,name:'남서부 외곽',x:outskirts.x,z:outskirts.z,half:14,
  opponents:[human(warden,'outskirts:rust-warden',-4,-3),human(weaver,'outskirts:storm-weaver',4,-4)]}
]);
// Sparring partner: the weapon's basic attack, then each of its techniques.
export function sparringPartner(weapon,skills){
 const own=skills.filter(f=>f.weapon===weapon&&f.record),ranged=weapon==='bow'||weapon==='wand';
 const reach=f=>f.speed?6:f.targeted?f.range*.95:f.shape===3?f.radius+f.growth*.9:f.shape===2?1.75:(f.reach??1.4)+Math.max(0,f.record.referenceEnd[1])*.8;
 const [first,...rest]=own,attacks=[{fragment:first.id,mana:0,range:reach(first)}];
 for(const f of rest)attacks.push({fragment:f.id,mana:Math.min(40,f.minMana),range:reach(f)},{fragment:first.id,mana:0,range:reach(first)});
 return {id:'partner',name:'대련 상대',gender:'male',weapon,health:100,speed:1.85,strafe:1,cooldown:1,opening:1.4,standby:ranged?4.2:2.5,keep:ranged?.94:.85,attacks};
}

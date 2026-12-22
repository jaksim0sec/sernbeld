// Bodies, main attacks and pacing come from the original human opponents; the
// site and its daily reset from the original field data. Side attacks and wits
// are described with behaviours.mjs, as any later boss would be.
import {labOpponents} from '../../../src/entities/character/lab-combatant.js';
import {serneldGroupSites} from '../../../src/core/serneld-content.js';
import {single,wits} from './behaviours.mjs';
const site=id=>serneldGroupSites.find(s=>s.id===id);
const [warden,weaver]=labOpponents;
const human=(source,id,dx,dz,mind,side)=>Object.freeze({...source,id,dx,dz,weapon:source.fragment.split('.')[0],wits:mind,
 patterns:[{...single({...source,range:source.attackRange}),weight:3},...side]});
const outskirts=site('southwest-outskirts');
export const encounters=Object.freeze([
 {id:outskirts.id,name:'남서부 외곽',x:outskirts.x,z:outskirts.z,half:14,
  opponents:[
   // Heavy and stubborn; cornered, it sweeps before the slam and takes the whole turn.
   human(warden,'outskirts:rust-warden',-4,-3,{...wits.soldier,evade:.3,courage:0},[
    {far:1.9,weight:1.4,steps:[{fragment:'greatsword.gsweep',tell:1.25}]},
    {far:1.9,health:[0,.5],weight:2,rest:7,cost:2,steps:[{fragment:'greatsword.gsweep',tell:1.2},{fragment:'greatsword.gslam',mana:10,nature:'burst',gap:.25,tell:1.15}]}]),
   // Stays behind the warden; pushes away whoever comes close.
   human(weaver,'outskirts:storm-weaver',4,-4,'caster',[
    {near:1.6,far:5.4,weight:2,steps:[{fragment:'wand.bolt',tell:1.2}]},
    {far:1.5,weight:2.5,rest:6,steps:[{fragment:'wand.nova',mana:10,nature:'conduction',tell:1.5}]}])]}
]);
// A town guard who comes to help: plain sword work, no techniques of his own.
export function townGuard(resident){
 const at=(fragment,range,over={})=>({far:range,steps:[{fragment}],...over});
 return {id:'guard:'+resident.id,name:resident.name,weapon:'sword',health:140,speed:2.3,strafe:-1,cooldown:.9,opening:.35,standby:2.3,keep:.85,wits:'veteran',
  patterns:[at('sword.slash',1.45,{weight:2}),at('sword.backhand',1.45),{far:1.5,rest:5,steps:[{fragment:'sword.slash'},{fragment:'sword.backhand',gap:.08}]}]};
}
// Sparring partner: the weapon's basic attack, then each of its techniques.
export function sparringPartner(weapon,skills){
 const own=skills.filter(f=>f.weapon===weapon&&f.record),ranged=weapon==='bow'||weapon==='wand';
 const reach=f=>f.speed?6:f.targeted?f.range*.95:f.shape===3?f.radius+f.growth*.9:f.shape===2?1.75:(f.reach??1.4)+Math.max(0,f.record.referenceEnd[1])*.8;
 const [first,...rest]=own,basic=single({fragment:first.id,range:reach(first)}),patterns=[basic];
 for(const f of rest)patterns.push(single({fragment:f.id,mana:Math.min(40,f.minMana),range:reach(f)}),basic);
 return {id:'partner',name:'대련 상대',gender:'male',weapon,health:100,speed:1.85,strafe:1,cooldown:1,opening:1.4,standby:ranged?4.2:2.5,keep:ranged?.94:.85,wits:{ordered:true},patterns};
}

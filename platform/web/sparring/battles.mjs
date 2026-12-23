// Battles as data: two sides, and who is in them. A troop is an ordinary
// opponent record and a number, so anything that can fight alone can also
// march. The player joins the first side and counts like anyone else.
import {encounters} from './encounters.mjs';
import {wits} from './behaviours.mjs';
const [warden,weaver,follower,other]=encounters[0].opponents;
const guard=(id,gender,over)=>({id:'troop:'+id,name:'경비대원',gender,uniform:'officer-v1',weapon:'sword',health:98,size:'human',grade:'normal',basePower:10,speed:2.3,strafe:1,cooldown:1.2,opening:.4,standby:2.4,keep:.85,wits:{...wits.soldier,courage:0},
 patterns:[{far:1.45,weight:2,steps:[{fragment:'sword.slash',tell:1.15}]},{far:1.45,steps:[{fragment:'sword.backhand',tell:1.15}]},{far:1.5,rest:6,steps:[{fragment:'sword.slash'},{fragment:'sword.cleave',mana:10,gap:.12}]}],...over});
const swordsman=(id,gender,over)=>guard(id,gender,{weapon:'hwando',basePower:10.5,patterns:[{far:1.55,weight:2,steps:[{fragment:'hwando.hdraw',tell:1.2}]},{far:1.5,steps:[{fragment:'hwando.hfold',tell:1.2}]},{far:1.55,rest:6,steps:[{fragment:'hwando.hdraw',tell:1.15},{fragment:'hwando.hfold',gap:.12}]}],...over});
// Aims long enough to be seen, then has to load; close up the butt must do.
const gunner=(id,gender,over)=>guard(id,gender,{weapon:'jochong',health:70,basePower:11,speed:1.9,standby:6.4,keep:.92,wits:{...wits.caster,courage:0},patterns:[{near:2.2,far:10,weight:4,steps:[{fragment:'jochong.jfire',tell:2}]},{far:1.5,weight:2,rest:1.5,steps:[{fragment:'jochong.jbash',tell:1.2}]}],...over});
const troops={
 guard:guard('guard-m','male'),guardess:guard('guard-f','female',{strafe:-1}),
 archer:guard('archer','female',{name:'경비대 궁수',weapon:'bow',health:66,grade:'normal',basePower:9,speed:1.9,standby:5.4,keep:.92,wits:{...wits.caster,courage:0},patterns:[{near:2,far:7.5,weight:3,steps:[{fragment:'bow.shot',tell:1.3}]},{far:2.2,weight:2,rest:4,steps:[{fragment:'bow.backstep',tell:1.1}]}]}),
 captain:guard('captain','male',{name:'경비대장',weapon:'greatsword',health:190,grade:'high',basePower:16,speed:2.1,wits:{...wits.veteran,courage:0,poise:1},patterns:[{far:1.9,weight:2,steps:[{fragment:'greatsword.gsweep',tell:1.2}]},{far:1.9,steps:[{fragment:'greatsword.gspin',tell:1.2}]}]}),
 // The mainland: regulars in uniform against people in what they own. The same
 // two arms on both sides; the regulars have more guns, the people more bodies.
 officer:guard('officer','male',{name:'관군 지휘관',weapon:'hwando',health:170,grade:'high',basePower:15,speed:2.3,wits:{...wits.veteran,courage:0,poise:1},patterns:[{far:1.6,weight:2,steps:[{fragment:'hwando.hdraw',tell:1.15},{fragment:'hwando.hfold',gap:.1}]},{far:1.6,steps:[{fragment:'hwando.hrooster',tell:1.2}]},{near:1.6,far:2.9,weight:1.5,rest:6,steps:[{fragment:'hwando.hpass',tell:1.3}]}]}),
 rifleman:gunner('rifleman','male',{name:'관군 조총병'}),
 regular:swordsman('regular','male',{name:'관군 환도수'}),
 leader:guard('leader','female',{name:'민중 대표',uniform:null,weapon:'hwando',health:160,grade:'high',basePower:14,speed:2.4,strafe:-1,wits:{...wits.veteran,courage:0,poise:1},patterns:[{far:1.6,weight:2,steps:[{fragment:'hwando.hdraw',tell:1.15},{fragment:'hwando.hturn',gap:.1}]},{far:1.6,steps:[{fragment:'hwando.hfold',tell:1.15}]},{near:1.6,far:2.9,weight:1.5,rest:6,steps:[{fragment:'hwando.hpass',tell:1.3}]}]}),
 hunter:gunner('hunter','male',{name:'산포수',uniform:null}),
 townsman:swordsman('townsman','male',{name:'민중',uniform:null,health:86,basePower:9}),
 townswoman:swordsman('townswoman','female',{name:'민중',uniform:null,health:82,basePower:9,strafe:-1}),
 bowman:guard('bowman','female',{name:'민중 궁수',uniform:null,weapon:'bow',health:62,basePower:9,speed:1.9,standby:5.4,keep:.92,wits:{...wits.caster,courage:0},patterns:[{near:2,far:7.5,weight:3,steps:[{fragment:'bow.shot',tell:1.3}]},{far:2.2,weight:2,rest:4,steps:[{fragment:'bow.backstep',tell:1.1}]}]}),
 // In the ranks they are many, and each a little less than on its own.
 follower:{...follower,id:'troop:follower-m',health:78,basePower:8},other:{...other,id:'troop:follower-f',health:78,basePower:8},weaver:{...weaver,id:'troop:weaver',basePower:10},warden:{...warden,id:'troop:warden',basePower:16}
};
export const battles=Object.freeze({
 outskirts:{name:'외곽 전투',sides:[
  {name:'경비대',troops:[[troops.captain,1],[troops.guard,8],[troops.guardess,6],[troops.archer,4]]},
  {name:'추종자',troops:[[troops.warden,1],[troops.follower,11],[troops.other,9],[troops.weaver,5]]}]},
 great:{name:'대규모 전투',sides:[
  {name:'경비대',troops:[[troops.captain,2],[troops.guard,18],[troops.guardess,14],[troops.archer,8]]},
  {name:'추종자',troops:[[troops.warden,2],[troops.follower,24],[troops.other,21],[troops.weaver,10]]}]},
 // choice: the player picks the side. Here on the frontier everybody knows
 // everybody; this happens on the mainland. See docs/content/two-sides.md.
 mainland:{name:'본토',choice:true,arm:'hwando',sides:[
  {name:'관군',troops:[[troops.officer,1],[troops.regular,11],[troops.rifleman,8]]},
  {name:'민중',troops:[[troops.leader,1],[troops.townsman,8],[troops.townswoman,6],[troops.hunter,4],[troops.bowman,4]]}]}
});

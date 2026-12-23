// Battles as data: two sides, and who is in them. A troop is an ordinary
// opponent record and a number, so anything that can fight alone can also
// march. The player joins the first side and counts like anyone else.
import {encounters} from './encounters.mjs';
import {wits} from './behaviours.mjs';
const [warden,weaver,follower,other]=encounters[0].opponents;
const guard=(id,gender,over)=>({id:'troop:'+id,name:'경비대원',gender,uniform:'officer-v1',weapon:'sword',health:98,size:'human',grade:'normal',basePower:10,speed:2.3,strafe:1,cooldown:1.2,opening:.4,standby:2.4,keep:.85,wits:{...wits.soldier,courage:0},
 patterns:[{far:1.45,weight:2,steps:[{fragment:'sword.slash',tell:1.15}]},{far:1.45,steps:[{fragment:'sword.backhand',tell:1.15}]},{far:1.5,rest:6,steps:[{fragment:'sword.slash'},{fragment:'sword.cleave',mana:10,gap:.12}]}],...over});
const troops={
 guard:guard('guard-m','male'),guardess:guard('guard-f','female',{strafe:-1}),
 archer:guard('archer','female',{name:'경비대 궁수',weapon:'bow',health:66,grade:'normal',basePower:9,speed:1.9,standby:5.4,keep:.92,wits:{...wits.caster,courage:0},patterns:[{near:2,far:7.5,weight:3,steps:[{fragment:'bow.shot',tell:1.3}]},{far:2.2,weight:2,rest:4,steps:[{fragment:'bow.backstep',tell:1.1}]}]}),
 captain:guard('captain','male',{name:'경비대장',weapon:'greatsword',health:190,grade:'high',basePower:16,speed:2.1,wits:{...wits.veteran,courage:0,poise:1},patterns:[{far:1.9,weight:2,steps:[{fragment:'greatsword.gsweep',tell:1.2}]},{far:1.9,steps:[{fragment:'greatsword.gspin',tell:1.2}]}]}),
 // In the ranks they are many, and each a little less than on its own.
 follower:{...follower,id:'troop:follower-m',health:78,basePower:8},other:{...other,id:'troop:follower-f',health:78,basePower:8},weaver:{...weaver,id:'troop:weaver',basePower:10},warden:{...warden,id:'troop:warden',basePower:16}
};
export const battles=Object.freeze({
 outskirts:{name:'외곽 전투',sides:[
  {name:'경비대',troops:[[troops.captain,1],[troops.guard,8],[troops.guardess,6],[troops.archer,4]]},
  {name:'추종자',troops:[[troops.warden,1],[troops.follower,11],[troops.other,9],[troops.weaver,5]]}]},
 great:{name:'대규모 전투',sides:[
  {name:'경비대',troops:[[troops.captain,2],[troops.guard,18],[troops.guardess,14],[troops.archer,8]]},
  {name:'추종자',troops:[[troops.warden,2],[troops.follower,24],[troops.other,21],[troops.weaver,10]]}]}
});

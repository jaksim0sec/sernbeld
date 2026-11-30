// Provisional lab action fixtures. Visual reference mana is not gameplay mana.
const PHYSICAL=Object.freeze({slash:14,backhand:14,cleave:14,dash:14,gsweep:24,gspin:24,gslam:24,shot:12,pierce:12,backstep:12,rain:12});
export function labActionPolicy(record){
 const id=record?.id?.split('.').at(-1),basePower=Object.hasOwn(PHYSICAL,id)?PHYSICAL[id]:null;
 return basePower!==null&&record.category==='combat'&&record.fieldTags?.includes('physical')?{basePower,mana:0}:null;
}
export function executeThrustStage({resolver,sourceId,receipt,basePower,origin,forward,reach}){
 if(!receipt||!Number.isFinite(reach)||reach<=0||!origin||!forward||![origin.x,origin.y,origin.z,forward.x,forward.y,forward.z].every(Number.isFinite))return null;
 const n=Math.hypot(forward.x,forward.y,forward.z);if(n<1e-9)return null;
 const cast=resolver.begin({sourceId,basePower,receipt,skillId:'custom.thrust'});if(!cast)return null;
 const to={x:origin.x+forward.x/n*reach,y:origin.y+forward.y/n*reach,z:origin.z+forward.z/n*reach};
 return {cast,impact:resolver.segment(cast,origin,to,.12)};
}

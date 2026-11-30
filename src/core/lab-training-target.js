// Disposable motion-lab actor state, with a shared combat capability.
import {createCombatHealth} from './combat-resolver.js';
import {damageResult} from './combat-numbers.js';
export function createLabTrainingTarget({x=6,z=-4,ground=()=>0,clear=()=>true}={}){
 const home={x,z,y:ground(x,z)},s={...home,yaw:Math.atan2(-x,-z),hits:0,age:0,vx:0,vy:0,vz:0,lean:0};
 let strength=0,hit=null;const health=createCombatHealth();
 const combat={stats:health.stats,body:()=>({x:s.x,y:s.y,z:s.z,radius:.32,height:1.65}),health:health.health,alive:health.alive,receive(event){if(!Number.isFinite(event.damage)||event.damage<=0||!health.alive())return false;const result=event.hpBefore===health.health()&&event.hpMax===health.max?event:damageResult({damage:event.damageBeforeHpClamp??event.damage,hpBefore:health.health(),hpMax:health.max});if(!health.receive({...event,...result}))return false;hit={...event,...result};const dx=s.x-event.origin.x,dz=s.z-event.origin.z,d=Math.hypot(dx,dz)||1;strength=hit.reaction==='hit'?.45:hit.reaction==='heavy'?.75:1;s.vx=dx/d*4*strength;s.vz=dz/d*4*strength;s.vy=strength===1?3.1:strength===.75?2.6:.45;s.age=0;s.hits++;return true;}};
 function reset(){Object.assign(s,home,{yaw:Math.atan2(-x,-z),hits:0,age:0,vx:0,vy:0,vz:0,lean:0});strength=0;health.reset();hit=null;}
 function contact({record,origin,forward}){
  const type=record?.weaponTypes?.[0];
  if(record?.category!=='combat'||!record.fieldTags?.includes('physical')||!['sword','greatsword'].includes(type))return false;
  const dx=s.x-origin.x,dz=s.z-origin.z,dy=s.y-origin.y,d=Math.hypot(dx,dz),f=Math.hypot(forward.x,forward.z);
  // Lab-only coarse overlap proxy, deliberately not a production weapon collider.
  const reach=type==='greatsword'?2.2:1.65;
  if(!Number.isFinite(d)||!Number.isFinite(dy)||!Number.isFinite(f)||Math.abs(dy)>.95||d<.05||d>reach||f<.001||
     (dx*forward.x+dz*forward.z)/(d*f)<.4||!clear({x:origin.x,y:origin.y+1,z:origin.z},{x:s.x,y:s.y+1,z:s.z}))return false;
  return combat.receive({origin,damage:type==='greatsword'?24:14,reaction:type==='greatsword'?'heavy':'hit'});
 }
 function update(dt){
  let left=Math.max(0,Math.min(.12,dt));
  while(left>1e-8){
   const h=Math.min(left,1/60);left-=h;
   if(!strength)continue;
   s.age+=h;
   const nx=s.x+s.vx*h,nz=s.z+s.vz*h;
   if(Math.abs(nx-x)<=4&&Math.abs(nz-z)<=4&&clear({x:s.x,y:s.y+.75,z:s.z},{x:nx,y:s.y+.75,z:nz})){s.x=nx;s.z=nz;}
   else{s.vx=0;s.vz=0;}
   s.vx*=Math.exp(-h*4);s.vz*=Math.exp(-h*4);
   s.vy-=9.8*h;s.y+=s.vy*h;
   const floor=ground(s.x,s.z);if(s.y<=floor){s.y=floor;s.vy=0;}
   // A defeated target settles into a persistent downed pose, not idle.
   const fall=Math.min(1,s.age/.65),ease=fall*fall*(3-2*fall);
   s.lean=health.alive()?-strength*.46*Math.min(1,s.age/.08)*Math.exp(-s.age*3.8):-1.42*ease;
   if(s.age>=1.5&&s.y<=floor+1e-5){s.vx=s.vy=s.vz=0;if(health.alive())s.lean=0;strength=0;}
  }
 }
 return {state:s,stats:health.stats,reset,contact,update,combat,get hit(){return hit;}};
}

// Third-person camera assistance shared by walking, swimming and combat.
// Ported from MovementCameraFollow, createCombatCameraTarget and
// CameraRig.updateView. Presentation only: it never changes simulation state.
import {followYawRate,framingYawRate,yawToward,blendView} from '../../../src/core/combat-control.js';
export const ASSIST=Object.freeze({lookHold:1.4,retreatDelay:.7,framingMin:1.4,framingRange:13,engageRange:16,memory:6,fov:52});
export function createViewAssist(){
 let hold=0,back=0,wide=0,rise=0,angle=null,basis=null,quiet=Infinity,combat=0,swim=0,health=null;
 return {
  // Movement keeps one world basis while the orbit turns behind it.
  basis:yaw=>basis??yaw,
  reset(){hold=back=wide=rise=0;angle=basis=health=null;quiet=Infinity;},
  look(){hold=ASSIST.lookHold;},
  input(x,y,yaw){
   if(Math.hypot(x,y)<.18){angle=basis=null;return;}
   const next=Math.atan2(x,y),change=angle===null?Infinity:Math.abs(Math.atan2(Math.sin(next-angle),Math.cos(next-angle)));
   if(change>Math.PI/6||hold>=ASSIST.lookHold){angle=next;basis=yaw;}
   basis??=yaw;
  },
  // pulse: brief tightening after a perfect dodge.
  // Several opponents, full momentum and height open the composition; a
  // finisher or a thrown-back blow tightens it for a moment.
  // fight: {acting,hp,pulse,punch,surge,lift,targets:[{x,y,z,distance,preferred}]} or null.
  update(dt,p,yaw,fight){
   const frame=Math.min(.05,Math.max(0,dt)),hurt=fight&&health!==null&&fight.hp<health-1e-6;
   health=fight?.hp??null;hold=Math.max(0,hold-frame);
   quiet=fight&&(fight.acting||hurt)?0:quiet+frame;
   const near=fight&&quiet<=ASSIST.memory?fight.targets.filter(t=>t.distance<=ASSIST.engageRange):[],engaged=near.length>0;
   const target=near.find(t=>t.preferred&&t.distance<=ASSIST.framingRange)??near.find(t=>t.distance<=ASSIST.framingRange);
   const ease=k=>1-Math.exp(-frame*k);
   if(!fight?.acting||!combat){combat+=((engaged?1:0)-combat)*ease(engaged?2.6:1.2);swim+=((p[10]?1:0)-swim)*ease(3);}
   let rate=0;
   if(!hold&&!p[11]&&!p[12]){
    const speed=Math.hypot(p[5],p[7]);
    if(target){
     // Look between the opponents close by, mostly at the present one.
     let x=0,z=0;
     for(const t of near)if(t.distance<=ASSIST.framingRange){const k=(t===target?2.2:1)/(1+t.distance*.25);x+=(t.x-p[0])*k;z+=(t.z-p[2])*k;}
     const heading=Math.hypot(x,z)>.3?yawToward(x,z):yaw,off=Math.abs(Math.atan2(Math.sin(heading-yaw),Math.cos(heading-yaw)));
     // During a string only what has left the picture is brought back.
     if(target.distance>ASSIST.framingMin||near.length>1)rate=fight.acting?off>.7?framingYawRate(yaw,heading)*.5:0:framingYawRate(yaw,heading);
    }else if(angle!==null&&(p[8]||p[10])&&!fight?.acting){
     const heading=yawToward(p[5],p[7]);
     back=Math.cos(heading-yaw)<-.2&&speed>.35?back+frame:0;
     rate=followYawRate(yaw,heading,speed,{backRate:back>ASSIST.retreatDelay?1:0});
    }else back=0;
   }
   const crowd=near.filter(t=>t.distance<=9),far=Math.max(0,...crowd.map(t=>t.distance));
   const open=crowd.length>1?Math.min(1.5,(crowd.length-1)*.42+Math.max(0,far-4)*.14):0;
   wide+=((open+(fight?.surge?.55:0))-wide)*ease(1.8);rise+=((fight?.lift??0)-rise)*ease(6);
   const view=blendView(combat,swim);
   return {yaw:yaw+rate*frame,engaged,boom:Math.min(7.5,view.boom+wide),pivot:view.pivot+wide*.06+rise*.55,fov:ASSIST.fov+view.fov+(fight?.surge?1.5:0)*Math.min(1,wide)-3.2*(fight?.pulse??0)**2-1.8*(fight?.punch??0)**2};
  }
 };
}

import {SCHOOLYARD_REFERENCE_ABILITIES} from './schoolyard-reference-clips.js';
import {applyCombatStance} from './combat-stance.js';
// Motion driver retargeted from schoolyard_duel_v3_no_user_select.html.
// The reference's 47-joint channel convention is retained; world movement, collision,
// step-up, weapon contact, and combat damage remain owned by SERNBELD.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ease=t=>t*t*(3-2*t);
const rad=180/Math.PI;
// phase, shoulder flexion, shoulder abduction, elbow flexion (degrees)
const SWIM_STROKE=[
 [0,145,12,8],[.16,112,18,48],[.34,52,15,76],
 [.50,-23,9,12],[.65,5,52,88],[.82,100,44,65],[1,145,12,8]
];
const IDLE={pelvis:[0,0],waist:[0,0],ribcage:[0,0],neck:[0,0],head:[0,0],
 thigh_left:[8,4],thigh_right:[-5,4],shin_left:[12],shin_right:[17],
 upper_arm_left:[16,8],upper_arm_right:[16,8],forearm_left:[26,0],forearm_right:[26,0],
 foot_left:[0],foot_right:[0]};
// Load the ORIGINAL authored channels from the uploaded source instead of
// approximating them with arbitrary angles. Global displacement/spin stay in
// reference metadata; they never change SERNBELD's player physics.
const sourceNames={roundKick:'yareung',frontKick:'ap',palmChop:'chop',dropKick:'drop',specialRoundKick:'yeot'};
function convertChannelPose(p){
 const out={};
 for(const [key,degree] of Object.entries(p)){
  const match=/^(.+)\.(\d+)$/.exec(key);
  if(match)(out[match[1]]??=[])[Number(match[2])]=degree;
 }
 // Reference virtual channels are anatomical body controls, not root movement.
 if(Number.isFinite(p.ribTw))(out.ribcage??=[])[1]=p.ribTw;
 if(Number.isFinite(p.lean))(out.waist??=[])[0]=-p.lean;
 return out;
}
// Original stylized fantasy combat presentation only; these clips do not
// implement a hit, root movement, damage, contact or weapon-use simulation.
// Key poses use existing studio channels, with grounded leg IK left authoritative.
const FANTASY_ATTACK_DATA=[
 {
  "id": "fantasyAttackCrescent",
  "label": "초승달 · 검",
  "sword": true,
  "duration": 1.24,
  "keys": [
   [
    0.13,
    [
     -4,
     -10,
     -18,
     6,
     40,
     48,
     62,
     14,
     16,
     36
    ]
   ],
   [
    0.34,
    [
     -7,
     -14,
     -26,
     11,
     82,
     50,
     78,
     23,
     22,
     54
    ]
   ],
   [
    0.49,
    [
     5,
     12,
     24,
     -8,
     58,
     18,
     30,
     44,
     24,
     51
    ]
   ],
   [
    0.65,
    [
     8,
     9,
     17,
     -5,
     26,
     22,
     48,
     35,
     34,
     59
    ]
   ],
   [
    0.85,
    [
     0,
     2,
     5,
     0,
     17,
     12,
     33,
     18,
     14,
     31
    ]
   ]
  ]
 },
 {
  "id": "fantasyAttackStarlight",
  "label": "별빛 · 검",
  "sword": true,
  "duration": 1.42,
  "keys": [
   [
    0.12,
    [
     -5,
     4,
     8,
     -4,
     43,
     13,
     69,
     24,
     24,
     46
    ]
   ],
   [
    0.37,
    [
     -6,
     8,
     14,
     -8,
     132,
     21,
     57,
     30,
     42,
     65
    ]
   ],
   [
    0.53,
    [
     5,
     -8,
     -16,
     7,
     73,
     45,
     40,
     38,
     30,
     56
    ]
   ],
   [
    0.7,
    [
     8,
     -4,
     -10,
     4,
     34,
     27,
     55,
     25,
     24,
     44
    ]
   ],
   [
    0.86,
    [
     2,
     0,
     -2,
     0,
     19,
     12,
     31,
     15,
     12,
     28
    ]
   ]
  ]
 },
 {
  "id": "fantasyAttackRibbon",
  "label": "빛의 리본 · 검",
  "sword": true,
  "duration": 1.58,
  "keys": [
   [
    0.12,
    [
     1,
     -6,
     -10,
     3,
     48,
     36,
     68,
     31,
     24,
     52
    ]
   ],
   [
    0.31,
    [
     -4,
     -10,
     -18,
     6,
     94,
     58,
     59,
     47,
     43,
     48
    ]
   ],
   [
    0.46,
    [
     2,
     5,
     12,
     -5,
     56,
     24,
     32,
     66,
     50,
     57
    ]
   ],
   [
    0.63,
    [
     -3,
     -5,
     -8,
     4,
     91,
     42,
     62,
     38,
     39,
     65
    ]
   ],
   [
    0.76,
    [
     4,
     8,
     15,
     -5,
     38,
     30,
     47,
     29,
     25,
     47
    ]
   ],
   [
    0.89,
    [
     1,
     1,
     3,
     0,
     17,
     13,
     30,
     16,
     10,
     27
    ]
   ]
  ]
 },
 {
  "id": "fantasyAttackRune",
  "label": "룬 파동 · 맨손",
  "sword": false,
  "duration": 1.38,
  "keys": [
   [
    0.15,
    [
     -5,
     0,
     3,
     0,
     36,
     16,
     72,
     42,
     16,
     76
    ]
   ],
   [
    0.36,
    [
     -8,
     -3,
     -4,
     3,
     57,
     23,
     96,
     61,
     24,
     98
    ]
   ],
   [
    0.54,
    [
     3,
     0,
     2,
     -2,
     85,
     54,
     39,
     83,
     58,
     42
    ]
   ],
   [
    0.7,
    [
     6,
     0,
     0,
     -3,
     66,
     42,
     56,
     64,
     46,
     61
    ]
   ],
   [
    0.88,
    [
     1,
     0,
     0,
     0,
     19,
     11,
     30,
     18,
     12,
     31
    ]
   ]
  ]
 },
 {
  "id": "fantasyAttackNova",
  "label": "성운 · 맨손",
  "sword": false,
  "duration": 1.76,
  "keys": [
   [
    0.12,
    [
     -5,
     4,
     7,
     -3,
     44,
     20,
     75,
     35,
     23,
     68
    ]
   ],
   [
    0.3,
    [
     -7,
     7,
     12,
     -4,
     83,
     43,
     77,
     68,
     34,
     73
    ]
   ],
   [
    0.48,
    [
     -3,
     1,
     2,
     -1,
     125,
     38,
     59,
     119,
     42,
     63
    ]
   ],
   [
    0.6,
    [
     5,
     -3,
     -4,
     3,
     82,
     66,
     32,
     86,
     66,
     34
    ]
   ],
   [
    0.75,
    [
     7,
     -1,
     -2,
     1,
     44,
     52,
     53,
     48,
     55,
     55
    ]
   ],
   [
    0.89,
    [
     1,
     0,
     0,
     0,
     20,
     13,
     30,
     19,
     12,
     30
    ]
   ]
  ]
 }
];
export const FANTASY_ATTACK_PREVIEWS=Object.freeze(FANTASY_ATTACK_DATA.map(({id,label,sword})=>Object.freeze({id,label,sword})));
function fantasyPose(v){
 const [lean,hip,torso,look,rUp,rOut,rElbow,lUp,lOut,lElbow]=v;
 return {pelvis:[lean*.25,hip*.35],waist:[lean*.65,hip*.65],ribcage:[lean*.3,torso],neck:[-lean*.15,0],head:[look,-lean*.35],
 upper_arm_right:[rUp,rOut],forearm_right:[rElbow,0],upper_arm_left:[lUp,lOut],forearm_left:[lElbow,0]};
}
const fantasyClips=Object.fromEntries(FANTASY_ATTACK_DATA.map(({id,duration,keys})=>[id,Object.freeze({
 duration,source:'original fantasy presentation',original:true,
 channels:[{t:0,p:{}},...keys.map(([u,v])=>({t:u*duration,p:fantasyPose(v)})),{t:duration,p:{}}]
})]));
export const SCHOOLYARD_CLIPS=Object.freeze({...Object.fromEntries(Object.entries(sourceNames).map(([id,original])=>{
 const ability=SCHOOLYARD_REFERENCE_ABILITIES[original];
 return [id,Object.freeze({duration:ability.end,source:original,channels:ability.keys.map(key=>({t:key.t,p:convertChannelPose(key.p)}))})];
})),...fantasyClips});
function blendInto(target,clip,time,weight){
 const keys=clip.channels;if(!keys||!weight)return;
 const t=clamp(time,0,clip.duration);let i=0;
 while(i<keys.length-2&&keys[i+1].t<t)i++;
 const a=keys[i],b=keys[i+1],u=ease(clamp((t-a.t)/(b.t-a.t||1),0,1));
 const names=new Set([...Object.keys(a.p),...Object.keys(b.p)]);
 for(const name of names){
  // Include fingers and rare joints absent from the idle template.
  const dst=target[name]??(target[name]=Array(Math.max(a.p[name]?.length||0,b.p[name]?.length||0)).fill(0));
  const va=a.p[name]||IDLE[name]||[],vb=b.p[name]||IDLE[name]||[];
  for(let j=0;j<dst.length;j++)dst[j]+=((va[j]||0)*(1-u)+(vb[j]||0)*u-dst[j])*weight;
 }
}
export function sampleSchoolyardClip(name,time,weight=1){
 const clip=SCHOOLYARD_CLIPS[name];if(!clip)return null;
 const angles={};for(const [name,v] of Object.entries(IDLE))angles[name]=v.slice();
 blendInto(angles,clip.derivedFrom?SCHOOLYARD_CLIPS[clip.derivedFrom]:clip,time,clamp(weight,0,1));
 return angles;
}
// World-space support ankle stays planted while the other foot transfers.
export function pivotFootTarget(state,side,phase,current,neutral,weight){
 const p=(phase+(side==='right'?Math.PI:0))%(2*Math.PI);
 const swing=p<Math.PI,u=swing?p/Math.PI:0,blend=ease(u);
 if(!state)state={swing,from:{x:current.x,z:current.z},last:{x:current.x,z:current.z}};
 if(swing!==state.swing){state.from={...state.last};state.swing=swing;}
 const x=swing?state.from.x+(neutral.x-state.from.x)*blend:state.from.x;
 const z=swing?state.from.z+(neutral.z-state.from.z)*blend:state.from.z;
 state.last={x,z};
 return {state,x:current.x+(x-current.x)*weight,z:current.z+(z-current.z)*weight,
  lift:swing?.085*Math.sin(Math.PI*u)*weight:0};
}
export function createSchoolyardMotion(actor){
 const rig=actor.data.bones,angles={},vel={},targets={};
 for(const b of rig){angles[b.id]=new Float32Array(b.axes.length);vel[b.id]=new Float32Array(b.axes.length);targets[b.id]=new Float32Array(b.axes.length);}
 let prevGround=true,landing=0,airAge=0,turnFlex=0,prevYaw=null,clock=0,stepLift=0;
 let anim=null,pivotWeight=0,pivotPhase=0;
 const api={
  play(name){if(!SCHOOLYARD_CLIPS[name])return false;anim={name,time:0};return true;},
  cancel(){anim=null;},
  get active(){return anim?.name??null;},
  update(dt,t,player,swing,{first=false,runSpeed=5,turnRate=null,gazeYaw=0,sideStep=0,gaitSpeed=Math.hypot(player.vel.x,player.vel.z),residentSocial=null}={}){
   dt=clamp(dt,0,.12);clock+=dt;
   const speed=gaitSpeed;
   const walking=clamp(speed/1.15,0,1);
   const run=clamp((speed-2.6)/Math.max(.5,runSpeed-2.6),0,1);
   const moving=walking*(1-.05*run);
   const phase=actor.phase;
   const s=Math.sin(phase),c=Math.cos(phase);
   const grounded=!!player.onGround&&!player.swimming;
   const descent=ease(clamp((.7-(player.vel.y??0))/3.7,0,1));
   if(grounded&&!prevGround)landing=1;
   prevGround=grounded;
   landing=Math.max(0,landing-dt*3.6);
   airAge=grounded?0:airAge+dt;
   const yaw=Number.isFinite(player.yaw)?player.yaw:0;
   const turn=turnRate??(prevYaw===null?0:Math.atan2(Math.sin(yaw-prevYaw),Math.cos(yaw-prevYaw))/Math.max(dt,.001));
   prevYaw=yaw;
   turnFlex+=(clamp(Math.abs(turn)*.16,0,1)-turnFlex)*(1-Math.exp(-12*dt));
   const crouch=grounded?(5+7*moving+11*turnFlex+12*landing):0;
   const stepping=Math.max(moving,first?0:turnFlex*.38);
   // One step per 45 degrees of actual rendered body rotation.
   const pivotTarget=!first&&grounded&&player.keyboardSteering&&!player.slide&&!swing?.weight
    ?clamp((Math.abs(turn)-.12)/1.2,0,1)*(1-clamp((speed-.12)/.43,0,1)):0;
   if(pivotTarget>.01&&pivotWeight<.01)pivotPhase=turn<0?Math.PI:0;
   pivotWeight+=(pivotTarget-pivotWeight)*(1-Math.exp(-dt*16));
   if(pivotWeight<.005)pivotWeight=0;
   if(pivotTarget>.005)pivotPhase=(pivotPhase+Math.abs(turn)*4*dt)%(2*Math.PI);
   if(first||!grounded||player.slide||swing?.weight||!player.keyboardSteering||speed>=.55)pivotWeight=0;
   stepLift=Math.max(stepLift*Math.exp(-dt*10),grounded?clamp((player.stepRise||0)*2.5,0,1):0);
   for(const id in targets)targets[id].fill(0);
   const put=(id,...a)=>{const b=targets[id];if(b)for(let i=0;i<b.length;i++)b[i]=a[i]??0;};
   // Schoolyard V3 pelvis/lumbar/thoracic split, asymmetrical stride,
   // forearm counter-swing, planted-sole ankle counter-rotation.
   put('pelvis',-2*turnFlex,clamp(turn*1.2,-8,8));
   // Schoolyard V3 distributes gaze pitch along lumbar, thoracic, neck and
   // head joints (12/12/30/46%) so first-person view can follow the skull.
   const pitch=clamp((player.pitch||0)*rad,-75,75);
   put('waist',pitch*.12-crouch*.78-(first?4:11)*run,-clamp(turn*.65,-9,9));
   const gaze=clamp(gazeYaw*rad,-55,55);
   put('ribcage',pitch*.12-crouch*.25+Math.sin(t*1.7)*.8,-(6+4*run)*s*moving+clamp(turn*.9,-13,13)+gaze*.32);
   // The body leans, the eyes stay on the way ahead: neck and head take the lean back.
   const lean=first?0:crouch*1.03+11*run;
   put('neck',pitch*.30+(first?crouch*.16:lean*.34),0);
   put('head',-clamp(turn*.75,-12,12)+gaze*.68,pitch*.46+(first?crouch*.12:lean*.56));
   const swimDrive=player.swimming?ease(clamp(speed/1.7,0,1)):0;
   if(player.swimming){
    put('pelvis',-28*swimDrive,0);
    put('waist',-19*swimDrive,0);
    put('ribcage',-7*swimDrive,Math.sin(phase)*5*swimDrive);
    put('neck',19*swimDrive,0);
    put('head',gaze*.45,13*swimDrive);
   }
   for(const [side,o] of [['left',0],['right',Math.PI]]){
    const q=Math.sin(phase+o),push=Math.cos(phase+o);
    if(player.swimming){
     const p=((phase+o)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)/(2*Math.PI);
     // Each arm runs its own half-cycle offset: reach, catch, pull,
     // finish at the hip, then recover with a bent elbow outside the torso.
     const keys=SWIM_STROKE;
     let i=0;while(i<keys.length-2&&p>=keys[i+1][0])i++;
     const a=keys[i],b=keys[i+1],u=ease((p-a[0])/(b[0]-a[0]));
     const channel=j=>a[j]+(b[j]-a[j])*u;
     const idlePitch=35+7*q,idleSpread=24+8*push,idleElbow=42+8*q;
     put('thigh_'+side,q*(12+13*swimDrive)-9*swimDrive,3);
     put('shin_'+side,12+21*Math.max(0,push));
     put('foot_'+side,-12*swimDrive);
     put('upper_arm_'+side,idlePitch+(channel(1)-idlePitch)*swimDrive,
      idleSpread+(channel(2)-idleSpread)*swimDrive);
     put('forearm_'+side,idleElbow+(channel(3)-idleElbow)*swimDrive,0);
    }else if(!grounded){
     // Raise one knee on takeoff. On descent, reach down with that leg
     // while the trailing knee folds and the heel lifts behind the body.
     const lead=side==='left';
     put('thigh_'+side,lead?64-36*descent:-7-15*descent,3);
     put('shin_'+side,lead?68-50*descent:24+52*descent);
     put('foot_'+side,lead?5-12*descent:4-15*descent);
     put('upper_arm_'+side,22+7*airAge,8);put('forearm_'+side,48,0);
    }else{
     const hip=(27+23*run)*stepping*q+(side==='left'?1:-1)*2+crouch*.53;
     const knee=((40+38*run)*Math.max(push,0)+5)*stepping+crouch*.65;
     const lift=stepLift*Math.max(0,q);
     put('thigh_'+side,hip+lift*16,4);
     put('shin_'+side,knee+lift*22);
     // Shin rotates opposite the hip axis in the studio rig.
     put('foot_'+side,clamp(knee-hip,-35,30)*.65);
     if(sideStep){
      const blend=clamp(Math.abs(sideStep),0,1),leading=Math.sign(sideStep)===(side==='left'?1:-1);
      const spread=4+(leading?16:9)*(q*.5+.5)*stepping;
      put('thigh_'+side,hip*(1-.68*blend)+lift*16,4+(spread-4)*blend);
     }
     if(pivotWeight){
      const p=(pivotPhase+o)%(2*Math.PI),swingLift=p<Math.PI?Math.sin(p):0;
      const pivotHip=8+22*swingLift,pivotKnee=7+32*swingLift;
      put('thigh_'+side,(hip+lift*16)*(1-pivotWeight)+pivotHip*pivotWeight,4+5*swingLift*pivotWeight);
      put('shin_'+side,(knee+lift*22)*(1-pivotWeight)+pivotKnee*pivotWeight);
      put('foot_'+side,clamp(knee-hip,-35,30)*.65*(1-pivotWeight)+4*swingLift*pivotWeight);
     }
     if(first){
      put('upper_arm_'+side,-(23+22*run)*moving*q+6*turnFlex,6);
      put('forearm_'+side,18+14*moving+42*run+5*turnFlex,0);
     }else{
      // Arms hang beside the body and swing through it; the elbow folds on the
      // way forward and opens on the way back.
      const forward=-q*moving,ahead=.5+.5*forward;
      put('upper_arm_'+side,(24+20*run)*forward-(4+9*run)*moving+6*turnFlex,2+5*run);
      put('forearm_'+side,12+moving*(1-run)*(2+14*ahead)+run*(58+22*ahead)+5*turnFlex,0);
     }
    }
   }
   // Preserve the NPC conversation nod that the old studio animator had.
   // It is an overlay, not another locomotion implementation.
   if(!first&&residentSocial){
    const weight=grounded?1-walking:0,seed=residentSocial.seed||0,clock=t+seed*17,mode=residentSocial.mode;
    if(mode==="idle"){
     const cycle=clock%(7+seed*4),glance=Math.sin(Math.PI*clamp((cycle-1.2)/3.4,0,1))**2;
     const direction=Math.floor(clock/(7+seed*4))%2?1:-1;
     targets.head[0]+=direction*(19+seed*10)*glance*weight;
     targets.head[1]+=Math.sin(clock*1.4)*2.5*glance*weight;
     targets.ribcage[1]+=direction*4*glance*weight;
    }else if(mode==="speaker"){
     const period=2.7+seed,beat=clock%period,pulse=Math.sin(Math.PI*clamp((beat-.28)/1.45,0,1))**2*weight;
     const side=(Math.floor(clock/period)+Math.floor(seed*10))%2?"left":"right";
     targets["upper_arm_"+side][0]+=28*pulse;
     targets["upper_arm_"+side][1]+=11*pulse;
     targets["forearm_"+side][0]+=43*pulse;
     targets["forearm_"+side][1]+=9*pulse;
     targets.head[1]+=Math.sin(clock*4.5)*3*weight;
     targets.ribcage[1]+=(side==="left"?1:-1)*4*pulse;
    }else if(mode==="listener"){
     const beat=clock%(4.6+seed*2),nod=Math.sin(Math.PI*clamp((beat-.5)/.65,0,1))**2;
     targets.head[1]+=5*nod*weight;
    }
   }else if(!first&&actor.talk>0){targets.head[0]=0;targets.head[1]+=Math.sin(t*7)*3;}
   // Keep the existing sword IK and finger handling authoritative. The full
   // body drives anticipation/reaction; grip targets still solve at the wrists.
   if(swing?.weight){
    const {weight:w,pull,extension,arc,side}=swing;
    const twist=clamp(arc*21,-37,37)*w;
    targets.pelvis[1]-=twist*.26;
    targets.waist[1]-=twist*.30;
    targets.ribcage[1]-=twist*.44;
    const lead=side===1?'left':'right';
    targets['upper_arm_'+lead][0]+=(19*pull-15*extension)*w;
    targets['forearm_'+lead][0]+=(22*pull+11*extension)*w;
   }
   if(anim&&SCHOOLYARD_CLIPS[anim.name].original&&(!grounded||player.traversal||player.slide||speed>.18||swing?.weight))anim=null;
   if(anim){
    anim.time+=dt;
    const clip=SCHOOLYARD_CLIPS[anim.name],weight=ease(clamp(Math.min(anim.time/.12,(clip.duration-anim.time)/.17),0,1));
    const map={};for(const [id,a] of Object.entries(targets))map[id]=Array.from(a);
    blendInto(map,clip.derivedFrom?SCHOOLYARD_CLIPS[clip.derivedFrom]:clip,anim.time,weight);
    // Clip catalogs may contain finger joints absent from a simplified rig.
    for(const [id,a] of Object.entries(map)){
     const dst=targets[id];if(!dst)continue;
     for(let j=0;j<dst.length;j++)dst[j]=a[j]??0;
    }
    if(anim.time>=clip.duration)anim=null;
   }
   // Exact critically damped integration at a constant target over this sample.
   const stiffness=anim||swing?.weight?34:grounded?25:19,decay=Math.exp(-stiffness*dt);
   for(const b of rig){
    const a=angles[b.id],v=vel[b.id],tar=targets[b.id];
    for(let j=0;j<a.length;j++){
     const lo=b.axes[j].min,hi=b.axes[j].max,target=clamp(tar[j],lo,hi);
     const error=a[j]-target,term=v[j]+stiffness*error;
     v[j]=(v[j]-stiffness*term*dt)*decay;
     a[j]=clamp(target+(error+term*dt)*decay,lo,hi);
     if((a[j]===lo&&v[j]<0)||(a[j]===hi&&v[j]>0))v[j]=0;
    }
   }
   // No root-position writes here. In particular, keep SERNBELD step-up,
   // terrain sampling, climbing, swimming, and jump collision intact.
   actor.pose(angles);
   actor.B.pelvis.position.copy(actor.rest.pelvis);
   actor.B.pelvis.position.y-=grounded?(.013+.014*run)*moving*(1+Math.cos(phase*2))*.5:0;
   applyCombatStance(actor,swing,grounded,speed);
   return {bob:-.018*moving*Math.cos(2*phase),landing,grounded,first,pivotWeight,pivotPhase};
  }
 };
 return api;
}

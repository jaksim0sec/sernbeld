// Drawn weapon poses for the Studio rig, layered over locomotion.
const DEG=Math.PI/180;
const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const mix=(a,b,t)=>a+(b-a)*t;

// Degrees in joint order: shoulder lift, spread and roll; elbow bend and
// forearm roll; wrist flexion, deviation and roll. The handle stays mounted
// to the resulting hand. A world-space grip target can demand angles the arm
// cannot produce, even when the last joint in the chain is limited.
const DATA={
 sword:{side:'right',poses:[
  [-3,-3,28,32,26,-2,-1,4],
  [-2,-2,30,27,29,-2,-1,5],
  [-4,0,34,22,27,-3,-2,6]
 ],chest:[[2,-4],[1,0],[3,0]]},
 bow:{side:'left',poses:[
  [-13,-7,-25,65,-37,5,3,-3],
  [-12,-7,-26,54,-41,7,3,-1],
  [-14,-8,-29,51,-42,8,4,0]
 ],chest:[[1,3],[0,0],[3,0]]},
 wand:{side:'right',poses:[
  [-9,-8,24,59,37,9,4,2],
  [-11,-8,26,55,40,9,4,0],
  [-14,-8,27,51,40,8,4,0]
 ],chest:[[0,0],[0,0],[3,0]]},
 greatsword:{side:'right',chest:[[3,-6],[2,-3],[4,-4]]}
};

// These paired poses put the second palm 15.5 cm down the handle. Fit each
// body separately because its shoulder width and segment lengths differ.
const GREATSWORD={
 male:{right:[3.8,-10,.9,53.7,55,7.4,-4.3,22],left:[13.7,-10,20.5,23.3,-2.4,2.1,0,.2]},
 female:{right:[-2.1,-10,-6.5,63.3,55,8.8,-5.5,22],left:[10.8,-10,31.8,22.7,-20.2,9.7,2.8,1]}
};

// Camera-locked arms need the grip higher and farther forward. Narrow screens
// bring it toward the centre while keeping the wrist aligned with the forearm.
const FIRST_PERSON={
 male:{
  wide:[79,-30.7,64.3,72.1,-48.2,-11.8,-4.4,-1.3],
  narrow:[74.8,-32,49,65.2,-30,-16.7,-7.5,1.5],
  retracted:[52.5,-32,20.1,96,-9.4,-14.1,-6.4,2.5]
 },
 female:{
  wide:[85.9,1.8,26.5,12,1.3,-11.4,-5.4,2.9],
  narrow:[89,-7.9,29.3,12,7.1,-12.1,-6.1,3.6],
  retracted:[65.3,-32,34.5,74.6,-7,-9.5,-4,1.6]
 }
};

export const hasCarryPose=type=>Object.hasOwn(DATA,type);
export const carryActivity=p=>p.renderTraversal||p.traversal?'climb':p.swimming?'swim':p.mode!=='walk'?'both_hands':null;
export function createCarryPresentation(){
 let activity=null,delay=0,visible=1,weight=1,speed=0;
 return {update(dt,next,velocity=0,runSpeed=5){
  dt=Math.max(0,Math.min(.12,dt));
  if(next!==activity){delay=next?0:.25;activity=next;}
  const goal=velocity<=2?velocity/2:1+clamp((velocity-2)/Math.max(.1,runSpeed-2));
  speed+=(goal-speed)*(1-Math.exp(-dt*12));
  const old=visible;
  if(activity){visible=Math.max(0,visible-dt/.34);weight=0;}
  else {const elapsed=Math.max(0,dt-delay);delay=Math.max(0,delay-dt);
   visible=Math.min(1,visible+elapsed/.38);weight=Math.min(1,weight+elapsed/.32);}
  return {visible,weight:activity?0:weight*smooth(visible/.6),speed,activity,
   event:old===1&&visible<1?'hide':old===0&&visible>0?'reveal':null};
 },get ready(){return !activity&&visible>=.999&&weight>=.999;}};
}
const axesByActor=new WeakMap();
function armAxes(T,actor,side){
 let arms=axesByActor.get(actor);
 if(!arms){arms={};axesByActor.set(actor,arms);}
 if(!arms[side]){
  const axes=joint=>actor.data.bones.find(b=>b.id===joint+'_'+side).axes.map(a=>new T.Vector3(...a.d).normalize());
  arms[side]=[
   [...axes('upper_arm'),actor.B['forearm_'+side].position.clone().normalize()],
   axes('forearm'),axes('hand')
  ];
 }
 return arms[side];
}

function poseArm(T,actor,side,a,b,t,weight,mirrored=false){
 const axes=armAxes(T,actor,side),target=new T.Quaternion(),step=new T.Quaternion();
 let channel=0;
 for(const [index,joint] of ['upper_arm','forearm','hand'].entries()){
  target.identity();
  for(const axis of axes[index]){
   const sign=mirrored&&(channel===2||channel===4||channel===7)?-1:1;
   target.multiply(step.setFromAxisAngle(axis,mix(a[channel],b[channel],t)*sign*DEG));
   channel++;
  }
  actor.B[joint+'_'+side].quaternion.slerp(target,weight);
 }
 actor.grip(side,mix(.15,.9,weight),weight>.5);
}

export function applyFirstPersonCarry(T,actor,side,aspect,weight,retract=0){
 const pose=FIRST_PERSON[actor.profile.body]??FIRST_PERSON.male;
 const width=smooth((aspect-.5)/.8);
 const ready=pose.narrow.map((angle,i)=>mix(angle,pose.wide[i],width));
 poseArm(T,actor,side,ready,pose.retracted,retract,weight,side==='left');
}

export function applyWeaponCarry(T,actor,type,f,{side=DATA[type]?.side,spine=true}={}){
 const d=DATA[type];if(!d||!f.weight||f.activity||!side)return;
 const speed=Math.max(0,Math.min(2,f.speed)),i=speed<1?0:1,t=speed-i,mirrored=side!==d.side;
 if(spine){
  const a=d.chest[i],b=d.chest[i+1],r=DEG*f.weight,sign=mirrored?-1:1;
  actor.B.ribcage.quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(mix(a[0],b[0],t)*r,mix(a[1],b[1],t)*r*sign,0,'YXZ')));
  if(type==='sword')actor.B.head.quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(0,2*(1-Math.min(1,speed))*r*sign,0,'YXZ')));
 }
 if(type==='greatsword'){
  const pair=GREATSWORD[actor.profile.body]??GREATSWORD.male;
  poseArm(T,actor,side,pair.right,pair.right,0,f.weight,mirrored);
  // Keep both grips through walking, then let the support arm resume its gait.
  const support=f.weight*(1-smooth(speed-1));
  if(side==='right'&&support>0)poseArm(T,actor,'left',pair.left,pair.left,0,support);
 }else poseArm(T,actor,side,d.poses[i],d.poses[i+1],t,f.weight,mirrored);
}

import {gaitPhaseStep} from './avatar-motion.js';

const sides=['left','right'];
const degrees=Math.PI/180;
const asset=new URL('../../../assets/models/skeleton/skeleton_guard_ivory.glb',import.meta.url);
const rankAssets=Object.freeze({
 low:new URL('../../../assets/models/skeleton/skeleton_low_field.glb',import.meta.url),
 mid:new URL('../../../assets/models/skeleton/skeleton_mid_field.glb',import.meta.url),
 high:new URL('../../../assets/models/skeleton/skeleton_high_field.glb',import.meta.url)
});
export const loadSkeletonRig=(load,rank)=>load((rankAssets[rank]??asset).href).then(gltf=>gltf.scene);

export function createSkeletonRig(T,template,{height=1.36}={}){
 const group=new T.Group(),model=template.clone(true),B={};
 group.add(model);
 const joints={pelvis:'PelvisPivot',waist:'Waist',ribcage:'RibcagePivot',neck:'NeckPivot',head:'Head'};
 for(const side of sides){
  const suffix=side==='left'?'L':'R';
  for(const [key,joint] of Object.entries({upper_arm:'Shoulder',forearm:'Elbow',hand:'Wrist',thigh:'Hip',shin:'Knee',foot:'Ankle',fingers:'Fingers3',thumb:'Thumb'})){
   joints[key+'_'+side]=joint+'_'+suffix;
  }
 }
 for(const [key,name] of Object.entries(joints)){
  const joint=model.getObjectByName(name);
  if(!joint||joint.isMesh)throw Error('Missing skeleton pivot '+name);
  B[key]=joint;
 }
 const bones=Object.values(B),rest={pelvis:B.pelvis.position.clone()};
 const rotations=bones.map(b=>b.quaternion.clone());
 const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
 const pose=angles=>{
  B.pelvis.position.copy(rest.pelvis);
  for(const [i,b] of bones.entries())b.quaternion.copy(rotations[i]);
  for(const [key,[x=0,y=0,z=0]] of Object.entries(angles))B[key]?.rotation.set(x*degrees,y*degrees,z*degrees,'YXZ');
 };
 group.updateMatrixWorld(true);
 const at=joint=>joint.getWorldPosition(v());
 const hip=at(B.pelvis),chestRest=at(B.ribcage).sub(hip);
 const ankles={},hands={},armRig={};
 const shoulder=at(B.upper_arm_left).add(at(B.upper_arm_right)).multiplyScalar(.5).sub(hip);
 const son=B.forearm_left.position.length()+B.hand_left.position.length();
 const tracks=JSON.parse(B.pelvis.userData.grip);
 const gripCurves=Object.fromEntries(Object.entries(tracks).map(([name,track])=>[name,track.q.map(q=>new T.Quaternion(...q))]));
 for(const side of sides){
  const hand=B['hand_'+side],fingers=B['fingers_'+side],thumb=B['thumb_'+side];
  const h=fingers.position.clone().normalize();
  const g=fingers.position.clone().sub(thumb.position);
  g.addScaledVector(h,-g.dot(h)).normalize().negate();
  const e=h.clone(),gY=h.clone().negate(),gX=v().crossVectors(gY,g);
  const pn=gX.clone().multiplyScalar(side==='right'?1:-1);
  // The viewer's mirrored wrists have inward-facing palms.
  if(pn.x*(side==='right'?-1:1)<0){g.negate();gX.negate();pn.negate();}
  const grip=fingers.position.clone().addScaledVector(h,-.006).addScaledVector(pn,.010);
  const frame=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(gX,gY,g));
  const mount=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(h,g,gX.clone().negate()));
  hands[side]={h,pn,g,e,grip,palm:fingers.position.clone().multiplyScalar(.63).addScaledVector(pn,.006)};
  armRig[side]={frame,frameInv:frame.clone().invert(),grip,mount,palm:pn,
   upperRest:B['forearm_'+side].position.clone().normalize(),lowerRest:hand.position.clone().normalize(),twist:{min:-90,max:90}};
  ankles[side]=at(B['foot_'+side]).y;
 }
 const metrics={restHipY:hip.y,ankles,shoulder,chestRest,armLength:son,hands,bodyScale:height/1.68};
 // Small hull samples use the real bone meshes. They are shared in local space
 // via immutable geometry and only evaluated while posing a launch or rise.
 const supports=[],soles=[];
 model.traverse(mesh=>{
  if(!mesh.isMesh)return;
  mesh.geometry.computeBoundingBox();
  const position=mesh.geometry.attributes.position,box=mesh.geometry.boundingBox;
  const stride=Math.max(1,Math.floor(position.count/26));
  for(let i=0;i<position.count;i+=stride)supports.push([mesh,v().fromBufferAttribute(position,i)]);
  if(mesh.parent===B.foot_left||mesh.parent===B.foot_right){
   for(let i=0;i<position.count;i++){
    const point=v().fromBufferAttribute(position,i);
    if(point.y<box.min.y+.012)soles.push([mesh,point]);
   }
  }
 });
 // Existing rigid joints separate above the ash, line up from the spine
 // outward, then lock into a low, braced pose before the live rise.
 const assembly=[
  ['waist',.05,.34,0,.14,-.08,24],
  ['ribcage',.12,.48,0,.20,.11,-30],
  ['neck',.22,.59,0,.095,.03,18],
  ['head',.39,.78,0,.19,.08,-55],
  ...sides.flatMap((side,i)=>{
   const sign=i===0?1:-1;
   return [
    ['thigh_'+side,.12,.48,sign*.14,-.03,.09,sign*24],
    ['shin_'+side,.23,.61,sign*.12,0,.075,-sign*31],
    ['foot_'+side,.35,.77,sign*.11,.035,.095,sign*28],
    ['upper_arm_'+side,.22,.58,sign*.23,.06,.07,-sign*31],
    ['forearm_'+side,.33,.73,sign*.13,.02,.09,sign*44],
    ['hand_'+side,.46,.87,sign*.09,.05,.045,-sign*42]
   ];
  })
 ].map(([id,start,end,x,y,z,turn])=>({joint:B[id],at:B[id].position.clone(),start,end,
  offset:v(x,y,z).multiplyScalar(height/1.36),turn:turn*degrees}));
 let assemblyActive=false;
 function clearReassembly(){
  if(!assemblyActive)return;
  for(const part of assembly)part.joint.position.copy(part.at);
  assemblyActive=false;
 }
 function poseReassembly(progress){
  clearReassembly();
  const u=Math.max(0,Math.min(1,progress)),lift=u*u*(3-2*u);
  pose({
   pelvis:[15+26*(1-lift)],waist:[-8-12*lift],ribcage:[15-17*lift,-6*(1-lift)],
   neck:[9-15*lift],head:[22-30*lift],
   thigh_left:[-51-lift*8,0,5],thigh_right:[-36+12*lift,0,-6],
   shin_left:[79+8*lift],shin_right:[69-21*lift],foot_left:[-29],foot_right:[-23],
   upper_arm_left:[-24-16*lift,0,14-5*lift],upper_arm_right:[-20-8*lift,0,-16+8*lift],
   forearm_left:[-41+15*lift],forearm_right:[-34+16*lift]
  });
  B.pelvis.position.y-=height*(.31-.17*lift);
  for(const part of assembly){
   const time=Math.max(0,Math.min(1,(u-part.start)/(part.end-part.start)));
   const loose=1-time*time*(3-2*time);
   part.joint.position.addScaledVector(part.offset,loose);
   part.joint.rotateZ(part.turn*loose);
  }
  assemblyActive=true;
 }
 let phase=0,moving=0,look=0,ribLook=0;
 function supportFeet(ground){
  group.updateMatrixWorld(true);
  let low=Infinity;
  const point=v();
  const floors=new Map(sides.map(side=>{
   const ankle=B['foot_'+side],at=ankle.getWorldPosition(point);
   const floor=ground?.(at.x,at.z,group.position.y);
   return [ankle,Number.isFinite(floor)?floor:group.position.y];
  }));
  for(const [mesh,p] of soles)low=Math.min(low,point.copy(p).applyMatrix4(mesh.matrixWorld).y-floors.get(mesh.parent));
  if(Number.isFinite(low))B.pelvis.position.y+=Math.max(-.075,Math.min(.11,-low));
 }
 const actor={group,model,B,bones,rest,units:1,rigMetrics:metrics,_armRig:armRig,speed:0,pose,poseReassembly,clearReassembly,supportFeet,
  grip(side,amount){
   for(const joint of ['fingers','thumb']){
    const bone=B[joint+'_'+side],{times}=tracks[bone.name],q=gripCurves[bone.name];
    const time=1.25*amount;let index=0;
    while(index<times.length-2&&time>times[index+1])index++;
    bone.quaternion.copy(q[index]).slerp(q[index+1],Math.max(0,Math.min(1,(time-times[index])/(times[index+1]-times[index]))));
   }
  },
  supportPoints:()=>supports,
  shapeAttack(ch,action,time){
   const headLead=Math.sin(Math.PI*Math.min(1,time/Math.max(.1,action.first)));
   // Rigid torsos have fewer articulation points. Keep the committed look
   // towards the opponent and put the wind-up in the shoulder and rib cage.
   ch.head[1]*=action.melee?.66:.85;
   ch.head[1]+=headLead*(action.melee?-7:4);
   ch.chest[2]+=headLead*(action.melee?5:-2);
   if(action.melee){
    ch.kp[0]=Math.max(8,ch.kp[0]);ch.kp[1]=Math.max(8,ch.kp[1]);
    ch.hs[1]=Math.min(.36,ch.hs[1]);
   }
   if(action.id==='bow.pierce')ch.head[2]-=headLead*10;
   if(action.id==='wand.reassemble')ch.head[0]+=headLead*13;
   return ch;
  },
  animate(dt,t,{gazeYaw=0}={}){
   clearReassembly();
   moving+=(Math.min(1,actor.speed/1.55)-moving)*(1-Math.exp(-11*dt));
   phase=(phase+gaitPhaseStep(actor.speed,dt)*1.7)%(2*Math.PI);
   look+=(gazeYaw-look)*(1-Math.exp(-15*dt));ribLook+=(look-ribLook)*(1-Math.exp(-5*dt));
   const beat=Math.sin(phase),step=Math.cos(phase);
   const angles={
    waist:[3*moving,-5*beat*moving,(2+.6*Math.sin(t*2))*step*moving],
    ribcage:[-.9*Math.sin(t*2.3),ribLook*9+2*beat*moving],
    head:[-2+1.6*Math.sin(t*2.6),look*25+3*Math.sin(t*1.15),-3*step*moving]
   };
   for(const [i,side] of sides.entries()){
    const sign=i===0?1:-1,swing=beat*sign,lift=Math.max(0,step*sign);
    const knee=33*lift*moving,hip=-24*swing*moving-3*moving;
    angles['thigh_'+side]=[hip,0,sign*moving];
    angles['shin_'+side]=[knee];
    angles['foot_'+side]=[-(knee+hip)*.8];
    angles['upper_arm_'+side]=[-15*swing*moving,0,sign*3];
    angles['forearm_'+side]=[-8-12*moving];
   }
   pose(angles);
   for(const side of sides)actor.grip(side,.32);
   supportFeet();
  },
  dispose(){group.removeFromParent();}
 };
 return actor;
}

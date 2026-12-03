import {gaitPhaseStep,solveArmChain} from './avatar-motion.js';

const sides=['left','right'];
const degrees=Math.PI/180;
export const loadSkeletonRig=(load,file)=>load(new URL('../../../assets/models/skeleton/'+file,import.meta.url).href).then(gltf=>gltf.scene);

export function createSkeletonRig(T,template,height=1.36){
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
 // The approved GLB has shaded sockets. The preservation light sits inside each opening.
 const skull=B.head.getObjectByName('Head_surface').geometry;
 skull.computeBoundingBox();
 const headScale=skull.boundingBox.max.y/.395932;
 const eyes=new T.InstancedMesh(new T.SphereGeometry(1,12,8),new T.MeshBasicMaterial({color:0x71e5ff}),2);
 const eyeMatrix=new T.Matrix4(),eyeTurn=new T.Quaternion(),eyeScale=new T.Vector3(.035,.044,.019).multiplyScalar(headScale);
 for(const [i,x] of [-.142,.134].entries()){
  eyeTurn.setFromAxisAngle(new T.Vector3(0,1,0),x<0?-.28:.28);
  eyeMatrix.compose(new T.Vector3(x,.184,.185).multiplyScalar(headScale),eyeTurn,eyeScale);
  eyes.setMatrixAt(i,eyeMatrix);
 }
 eyes.name='serneld-preservation-eyes';B.head.add(eyes);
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
 const ankles={},feet={},hands={},armRig={};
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
  feet[side]=at(B['foot_'+side]);
  ankles[side]=feet[side].y;
 }
 const metrics={restHipY:hip.y,ankles,shoulder,chestRest,armLength:son,hands,bodyScale:height/1.68,...(height>1.4&&{feet})};
 // Small hull samples use the real bone meshes. They are shared in local space
 // via immutable geometry and only evaluated while posing a launch or rise.
 const supports=[],soles=[];
 model.traverse(mesh=>{
  if(!mesh.isMesh||mesh.isInstancedMesh)return;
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
 let phase=0,moving=0,look=0,ribLook=0;
 function groundFeet(){
  group.updateMatrixWorld(true);
  let low=Infinity;
  const point=v();
  for(const [mesh,p] of soles)low=Math.min(low,point.copy(p).applyMatrix4(mesh.matrixWorld).y);
  if(Number.isFinite(low))B.pelvis.position.y+=Math.max(-.05*metrics.bodyScale,Math.min(.09*metrics.bodyScale,group.position.y-low));
 }
 const actor={group,model,B,bones,rest,units:1,rigMetrics:metrics,_armRig:armRig,speed:0,pose,
  grip(side,amount){
   for(const joint of ['fingers','thumb']){
    const bone=B[joint+'_'+side],{times}=tracks[bone.name],q=gripCurves[bone.name];
    const time=1.25*amount;let index=0;
    while(index<times.length-2&&time>times[index+1])index++;
    bone.quaternion.copy(q[index]).slerp(q[index+1],Math.max(0,Math.min(1,(time-times[index])/(times[index+1]-times[index]))));
   }
  },
  supportPoints:()=>supports,
  campStance(t,activity){
   if(activity==='rest'){
    for(const [i,side] of sides.entries()){
     B['thigh_'+side].rotation.set(-.63,0,i===0?.35:-.35);
     B['shin_'+side].rotation.x=.77;
     B['foot_'+side].rotation.x=-.16;
    }
    B.ribcage.rotateX(.16);
    B.head.rotation.x=.21+Math.sin(t*1.7)*.06;
    groundFeet();
    return;
   }
   const phase=t%(activity==='sorting'?3.2:1.6)/(activity==='sorting'?3.2:1.6);
   const tap=Math.sin(phase*Math.PI)**2;
   B.ribcage.rotateX(activity==='masonry'?.13:.24);
   B.head.rotation.x=.245+tap*.09;
   for(const side of sides){
    const right=side==='right',sign=right?1:-1;
    const x=activity==='sorting'&&right?-.14+.34*tap:sign*.092;
    const y=activity==='masonry'?.86+(right?.2*tap:.024):.718+(right?.16*tap:.024);
    const z=activity==='masonry'?.31+(right?-.12*tap:0):.355-.08*tap;
    const target=group.localToWorld(v(x,y,z)),q=group.getWorldQuaternion(new T.Quaternion());
    const wrist=q.clone().multiply(new T.Quaternion().setFromEuler(new T.Euler(-1.15+(right?.47*tap:0),0,sign*.23)));
    solveArmChain(T,actor,side,target,wrist,v(sign,-.15,-.35).applyQuaternion(q));
    actor.grip(side,right?.72:.24);
   }
  },
  restStance(){
   for(const [i,side] of sides.entries()){
    B['thigh_'+side].rotation.set(-.96,0,i===0?.18:-.18);
    B['shin_'+side].rotation.x=.87;
    B['foot_'+side].rotation.x=.08;
   }
   B.head.rotation.x=.16;
   groundFeet();
  },
  shapeAttack(ch,action,time){
   const headLead=Math.sin(Math.PI*Math.min(1,time/Math.max(.1,action.first)));
   ch.head[1]+=headLead*(action.melee?-13:8);
   ch.chest[2]+=headLead*(action.melee?9:-3);
   if(action.id==='bow.pierce')ch.head[2]-=headLead*10;
   if(action.id==='wand.reassemble')ch.head[0]+=headLead*13;
   return ch;
  },
  animate(dt,t,{gazeYaw=0}={}){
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
   groundFeet();
  },
  dispose(){group.removeFromParent();}
 };
 return actor;
}

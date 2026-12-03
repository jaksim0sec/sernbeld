import {applyPainterlyCharacterFinish} from '../../../render/materials/painterly-standard.js';
// Reference-space dual-quaternion skinning driven by the final game bones.
export function garmentSkinningGLSL(count,slots=4,linearBlend=0){
 if(!Number.isInteger(count)||count<1||count>64||![4,8].includes(slots))throw Error('Invalid garment bone palette');
 if(!Number.isFinite(linearBlend)||linearBlend<0||linearBlend>1)throw Error('Invalid garment pose blend');
 return `
attribute vec4 aJoint,aWeight;
${slots===8?'attribute vec4 aJointExtra,aWeightExtra;':''}
uniform vec4 uGarmentReal[${count}],uGarmentDual[${count}];
vec4 garmentMul(vec4 a,vec4 b){return vec4(a.w*b.xyz+b.w*a.xyz+cross(a.xyz,b.xyz),a.w*b.w-dot(a.xyz,b.xyz));}
vec3 garmentRotate(vec4 q,vec3 p){return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);}
// The largest influence (first in the baked palette) is the local
// hemisphere reference. At the 180-degree ambiguity, continuously hand
// the ambiguous contribution to its affine transform rather than flipping
// the entire blended rotation. No extra palette or vertex buffers needed.
void garmentAccumulate(float joint,float w,vec4 anchor,inout vec4 q,inout vec4 d,inout float reliable,inout vec3 fallbackP,inout vec3 fallbackN){
 if(w<=0.)return;
 vec4 a=uGarmentReal[int(joint)],b=uGarmentDual[int(joint)];
 float alignment=dot(anchor,a);
 float confidence=smoothstep(0.,.2,abs(alignment)),stable=w*confidence;
 float signedWeight=alignment<0.?-stable:stable;
 q+=a*signedWeight;d+=b*signedWeight;reliable+=stable;
 if(confidence<1.){
  float remainder=w-stable;
  fallbackP+=remainder*(garmentRotate(a,position)+2.*garmentMul(b,vec4(-a.xyz,a.w)).xyz);
  fallbackN+=remainder*garmentRotate(a,normal);
 }
}
void garmentAccumulate4(vec4 j,vec4 w,vec4 anchor,inout vec4 q,inout vec4 d,inout float reliable,inout vec3 fallbackP,inout vec3 fallbackN){
 garmentAccumulate(j.x,w.x,anchor,q,d,reliable,fallbackP,fallbackN);
 garmentAccumulate(j.y,w.y,anchor,q,d,reliable,fallbackP,fallbackN);
 garmentAccumulate(j.z,w.z,anchor,q,d,reliable,fallbackP,fallbackN);
 garmentAccumulate(j.w,w.w,anchor,q,d,reliable,fallbackP,fallbackN);
}
${linearBlend>0?`uniform mat4 uGarmentLinear[${count}];
mat4 garmentLinear(vec4 j,vec4 w){return uGarmentLinear[int(j.x)]*w.x+uGarmentLinear[int(j.y)]*w.y+uGarmentLinear[int(j.z)]*w.z+uGarmentLinear[int(j.w)]*w.w;}`:''}
void garmentPose(out vec3 p,out vec3 n){
 vec4 anchor=uGarmentReal[int(aJoint.x)],q=vec4(0.),dual=vec4(0.);
 float reliable=0.;vec3 fallbackP=vec3(0.),fallbackN=vec3(0.);
 garmentAccumulate4(aJoint,aWeight,anchor,q,dual,reliable,fallbackP,fallbackN);
 ${slots===8?'if(aWeightExtra.x>0.)garmentAccumulate4(aJointExtra,aWeightExtra,anchor,q,dual,reliable,fallbackP,fallbackN);':''}
 float len=max(length(q),1.e-6);q/=len;dual/=len;dual-=q*dot(q,dual);
 p=reliable*(garmentRotate(q,position)+2.*garmentMul(dual,vec4(-q.xyz,q.w)).xyz)+fallbackP;
 vec3 blendedNormal=reliable*garmentRotate(q,normal)+fallbackN;
 n=length(blendedNormal)>1.e-6?normalize(blendedNormal):garmentRotate(anchor,normal);
 ${linearBlend>0?`mat4 linear=garmentLinear(aJoint,aWeight);
 ${slots===8?'if(aWeightExtra.x>0.)linear+=garmentLinear(aJointExtra,aWeightExtra);':''}
 p=mix(p,(linear*vec4(position,1.)).xyz,${linearBlend.toFixed(4)});
 n=normalize(mix(n,mat3(linear)*normal,${linearBlend.toFixed(4)}));`:''}
}
`;
}
const states=new WeakMap();
export function acquireGarmentPose(T,actor,binding){
 let map=states.get(actor);if(!map)states.set(actor,map=new Map());
 let state=map.get(binding);
 if(!state){
  const {boneIds,ref,slots}=binding,real=boneIds.map(()=>new T.Vector4(0,0,0,1)),dual=boneIds.map(()=>new T.Vector4(0,0,0,0));
  const palette=new Map(boneIds.map((id,i)=>[actor.bones[id],i]));
  const parents=boneIds.map(id=>{let p=actor.bones[id].parent;while(p?.isBone){if(palette.has(p))return palette.get(p);p=p.parent;}return -1;});
  const depth=i=>parents[i]<0?0:1+depth(parents[i]);
  const signOrder=boneIds.map((_,i)=>i).sort((a,b)=>depth(a)-depth(b));
  const m=new T.Matrix4(),inverse=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),scale=new T.Vector3(),r=new T.Quaternion(),d=new T.Quaternion(),conj=new T.Quaternion(),tmp=new T.Vector3();
  const linearBlend=binding.poseLinearBlend??0,linear=linearBlend?boneIds.map(()=>new T.Matrix4()):null,unitScale=new T.Vector3(1,1,1),linearPoint=new T.Vector3(),sample=new T.Vector3();
  const fallbackPoint=new T.Vector3();
  const uniforms={uGarmentReal:{value:real},uGarmentDual:{value:dual}};
  if(linear)uniforms.uGarmentLinear={value:linear};
  function update(){
   // The world matrices are final (including IK). Cancel the actor's world
   // translation/rotation/scale so all deltas remain in garment metres.
   inverse.copy(actor.model.matrixWorld).invert();inverse.premultiply(ref.frame);
   for(let i=0;i<boneIds.length;i++){
    const b=boneIds[i];m.multiplyMatrices(inverse,actor.bones[b].matrixWorld).multiply(ref.inverseBones[b]);
    m.decompose(p,q,scale);q.normalize();
    if(linear)linear[i].compose(p,q,unitScale);
    real[i].set(q.x,q.y,q.z,q.w);
    dual[i].set(.5*(p.x*q.w+p.y*q.z-p.z*q.y),.5*(-p.x*q.z+p.y*q.w+p.z*q.x),.5*(p.x*q.y-p.y*q.x+p.z*q.w),-.5*(p.x*q.x+p.y*q.y+p.z*q.z));
   }
   // Keep the palette coherent along the hierarchy. The vertex blend also
   // resolves local hemisphere disagreement and smoothly handles ambiguity.
   for(const i of signOrder){
    const parent=parents[i],negative=parent<0?real[i].w<0:real[i].dot(real[parent])<0;
    if(negative){real[i].multiplyScalar(-1);dual[i].multiplyScalar(-1);}
   }
  }
  // CPU counterpart of the exact shader, for objective deformation tests.
  // Caller updates matrices and pose once before sampling a frame.
  function deformVertex(i,out=new T.Vector3()){
   const j=i*slots,ids=binding.joints,w=binding.skinWeight;
   let rx=0,ry=0,rz=0,rw=0,dx=0,dy=0,dz=0,dw=0,reliable=0;
   const anchor=real[ids[j]];
   fallbackPoint.set(0,0,0);
   for(let k=0;k<slots;k++){
    const id=ids[j+k],a=real[id],b=dual[id],weight=w[j+k];
    if(!weight)continue;
    const alignment=anchor.dot(a),t=Math.min(1,Math.abs(alignment)/.2);
    const confidence=t*t*(3-2*t),stable=weight*confidence,signedWeight=alignment<0?-stable:stable;
    rx+=a.x*signedWeight;ry+=a.y*signedWeight;rz+=a.z*signedWeight;rw+=a.w*signedWeight;
    dx+=b.x*signedWeight;dy+=b.y*signedWeight;dz+=b.z*signedWeight;dw+=b.w*signedWeight;
    reliable+=stable;
    if(confidence<1){
     r.set(a.x,a.y,a.z,a.w);d.set(b.x,b.y,b.z,b.w).multiply(conj.copy(r).conjugate());
     sample.fromArray(binding.rest,i*3).applyQuaternion(r).add(tmp.set(d.x*2,d.y*2,d.z*2));
     fallbackPoint.addScaledVector(sample,weight-stable);
    }
   }
   const len=Math.max(1e-6,Math.hypot(rx,ry,rz,rw));
   rx/=len;ry/=len;rz/=len;rw/=len;dx/=len;dy/=len;dz/=len;dw/=len;
   const dot=rx*dx+ry*dy+rz*dz+rw*dw;
   r.set(rx,ry,rz,rw);d.set(dx-rx*dot,dy-ry*dot,dz-rz*dot,dw-rw*dot);
   conj.copy(r).conjugate();d.multiply(conj);
   out.fromArray(binding.rest,i*3).applyQuaternion(r).add(tmp.set(d.x*2,d.y*2,d.z*2)).multiplyScalar(reliable).add(fallbackPoint);
   if(linear){linearPoint.set(0,0,0);for(let k=0;k<slots;k++){const weight=w[j+k];if(weight>0)linearPoint.addScaledVector(sample.fromArray(binding.rest,i*3).applyMatrix4(linear[ids[j+k]]),weight);}out.lerp(linearPoint,linearBlend);}
   return out;
  }
  state={users:0,uniforms,update,deformVertex};map.set(binding,state);
 }
 state.users++;
 let released=false;
 return {...state,release(){if(released)return;released=true;if(--state.users===0)map.delete(binding);}};
}
export function createGarmentPart(T,actor,lease,id,materialFactory){
 const {shared}=lease,geometry=shared.parts.get(id);if(!geometry){lease.release();throw Error('Unknown garment part '+id);}
 const pose=acquireGarmentPose(T,actor,shared);
 let material,object;
 try{
  material=materialFactory(pose.uniforms,garmentSkinningGLSL(shared.boneIds.length,shared.slots,shared.poseLinearBlend??0));
  applyPainterlyCharacterFinish(T,material,actor.painterlyEnvironment,'cloth',{position:id==='main'?'p':'transformed',normal:'C',local:'vRest',strength:'.5'});
  object=new T.Mesh(geometry,material);
  // Transform from the shared garment reference frame into the actor's
  // actual model-local coordinates; face morphs do not require a new binding.
  const frame=shared.ref.frame.elements,units=frame[0];
  object.scale.setScalar(1/units);object.position.y=-frame[13]/units;
  object.frustumCulled=false;object.castShadow=false;object.receiveShadow=false;
 }catch(err){pose.release();lease.release();material?.dispose();throw err;}
 object.onBeforeRender=()=>{pose.update();material.uniformsNeedUpdate=true;};
 object.userData.updateGarmentPose=pose.update;
 object.userData.deformGarmentVertex=(i,out)=>pose.deformVertex(i,out).applyMatrix4(object.matrixWorld);
 object.userData.garmentBinding=shared;
 object.userData.clothingDiagnostics=shared.diagnostics;
 object.userData.referenceRest=shared.rest;
 let disposed=false;
 return {object,bodyCoverage:shared.masks.get(id),firstPersonCoverage:shared.firstMasks.get(id),setLOD(level){const levels=shared.partLods.get(id);const next=levels[Math.min(levels.length-1,Math.max(0,level|0))];if(object.geometry!==next)object.geometry=next;},dispose(){if(disposed)return;disposed=true;material.dispose();pose.release();lease.release();}};
}

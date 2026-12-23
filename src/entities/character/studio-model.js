import {CHARACTER_TONE_GLSL,characterToneUniforms} from '../../render/materials/painterly-standard.js';
import {gaitPhaseStep,gripFrame} from './avatar-motion.js';
import {createSchoolyardMotion} from './schoolyard-motion.js';
import {createResidentGestureDriver} from './resident-gesture.js';
import {createClothingController} from './clothing/registry.js';
import {attachStudioHair} from './hair/runtime.js';
import {fitStudioHead} from './hair/geometry.js';
import {attachStudioFace} from './face/runtime.js';
import {STUDIO_SKIN_TONE_GLSL,assembleStudioAsset} from './studio-geometry.js';
// Immutable geometry attributes can be shared by identical character profiles.
const geometryPools=new WeakMap();
// Native Three.js skinning of the supplied studio geometry. One material/draw per character.
export function createStudioModel(T, factory, profile, {scale=1,clothing=true,painterlyEnvironment=null,lod=0}={}){
 // Typed-array assembly. Level 0 owns the vertex buffer; levels 1-2 and the
 // first-person arm list reference a subset of the same vertices.
 const pool=geometryPools.get(factory)??new Map();
 geometryPools.set(factory,pool);
 // Pose is animation state, not geometry. Identical faces still share buffers.
 const geometryKey=JSON.stringify({...profile,pose:undefined,hair:undefined});
 let shared=pool.get(geometryKey),geometry,lodIndex,firstIndex,bodyVertexCount;
 // Full appearance equality is required: never share a modified face with another NPC.
 if(shared){
  geometry=new T.BufferGeometry();
  for(const [name,attribute] of Object.entries(shared.template.attributes))geometry.setAttribute(name,attribute);
  geometry.setIndex(shared.lodIndex[0]);
  geometry.boundingBox=shared.template.boundingBox.clone();
  lodIndex=shared.lodIndex;firstIndex=shared.firstIndex;bodyVertexCount=shared.bodyVertexCount;
  shared.geometries.add(geometry);shared.users++;
 }else{
 const asset=assembleStudioAsset(factory.build(profile),factory.source.lod,profile);
 geometry=new T.BufferGeometry();
 for(const [key,values] of Object.entries(asset.attributes)){
  const size=key==='skinWeight'||key==='skinIndex'?4:key==='aSkin'||key==='aArm'?1:3;
  geometry.setAttribute(key,new T.BufferAttribute(values,size,key==='skinWeight'||key==='aSkin'||key==='aArm'));
 }
 lodIndex=asset.indices.map(indices=>new T.BufferAttribute(indices,1));
 firstIndex=new T.BufferAttribute(asset.firstIndex,1);
 bodyVertexCount=asset.bodyVertexCount;
 geometry.setIndex(lodIndex[0]);geometry.computeBoundingBox();
 shared={asset,template:geometry,lodIndex,firstIndex,bodyVertexCount,users:1,geometries:new Set([geometry])};
 pool.set(geometryKey,shared);
 }
 const asset=shared.asset,{palette,blush,cheek,headOffset,headScale}=asset.material;
 const data=factory.source.bodies[profile.body],rig=asset.rig;
 // The fitted head is large and quick to make again, so it is only kept while in use.
 const getHeadFit=()=>{let fit=shared.headFit?.deref();if(!fit){fit=fitStudioHead(asset.head);shared.headFit=new WeakRef(fit);}return fit;};
 const group=new T.Group(),model=new T.Group();group.add(model);group.scale.setScalar(scale*(data.height??1.76)/1.76);
 group.name='SERNBELD Studio Character';group.userData.appearance=profile;
 const bones=rig.bones.map(b=>{const o=new T.Bone();o.name=b.id;return o;});
 const B=Object.fromEntries(bones.map(b=>[b.name,b]));
 rig.bones.forEach((b,i)=>{
  const parent=rig.bones.find(p=>p.id===b.parent);
  bones[i].position.fromArray(b.pivot.map((v,k)=>(v-(parent?.pivot[k]??0))/1428));
  (B[b.parent]??model).add(bones[i]);
 });
 let distanceLOD=0,firstPerson=false;
 function applyIndex(){
  const target=firstPerson?firstIndex:lodIndex[distanceLOD];
  if(geometry.index!==target)geometry.setIndex(target);
 }
 const height=geometry.boundingBox.max.y-geometry.boundingBox.min.y;
 const units=1.76/height;
 // Keep the model's original pivot coordinate system. Feet, not the pelvis, anchor the actor.
 model.scale.setScalar(units);model.position.y=-geometry.boundingBox.min.y*units;
 const vecColor=hex=>new T.Color(hex);
 const uniforms={...characterToneUniforms(T,painterlyEnvironment),uSkinLight:{value:vecColor(palette.light)},uSkinShadow:{value:vecColor(palette.shadow)},
  uHeadOffset:{value:new T.Vector3(...headOffset)},uHeadScale:{value:new T.Vector3(...headScale)},
  uCheekCenter:{value:new T.Vector3(...cheek)},uBlushColor:{value:vecColor(blush.color)},uBlushStrength:{value:blush.strength},
  uHeadForward:{value:new T.Vector3(0,0,1)},uFirst:{value:0},uClothCover:{value:0}};
 const material=new T.ShaderMaterial({uniforms,side:T.DoubleSide,vertexShader:`
 #include <common>
 #include <skinning_pars_vertex>
 attribute vec3 color;
 attribute float aSkin,aArm,aClothCover;
 varying vec3 vNormal,vWorldNormal,vLocal,vColor;
 varying float vSkin,vArm,vCovered,vHead;
 uniform vec3 uHeadOffset,uHeadScale;
 void main(){
  vHead=dot(skinWeight,step(abs(skinIndex-${bones.findIndex(b=>b.name==='head')}.),vec4(.5)));
  vec3 objectNormal=normal;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  vec3 transformed=position;
  #include <skinning_vertex>
  vNormal=normalize(normalMatrix*objectNormal);
  vWorldNormal=normalize(mat3(modelMatrix)*objectNormal);
  vLocal=(position-uHeadOffset)/uHeadScale;
  vColor=color;vSkin=aSkin;vArm=aArm;vCovered=aClothCover;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.);
 }`,fragmentShader:`
 varying vec3 vNormal,vWorldNormal,vLocal,vColor;
 varying float vSkin,vArm,vCovered,vHead;
 uniform vec3 uSkinLight,uSkinShadow,uHeadForward,uCheekCenter,uBlushColor;
 uniform float uBlushStrength,uFirst,uClothCover;
 ${STUDIO_SKIN_TONE_GLSL}
 ${CHARACTER_TONE_GLSL}
 uniform vec3 uCharacterLight;
 uniform float uCharacterTone;
 void main(){
  if(uFirst>.5&&vArm<.5)discard;
  if(uClothCover>.5&&vCovered>.999)discard;
  vec3 wn=normalize(vWorldNormal);
  float neckMask=smoothstep(.22,.31,vLocal.z)*(1.-smoothstep(.24,.36,abs(vLocal.x)))*smoothstep(-.66,-.58,vLocal.y)*(1.-smoothstep(.02,.14,vLocal.y));
  wn=normalize(mix(wn,uHeadForward,neckMask*.38));
  vec3 vn=normalize(mat3(viewMatrix)*wn);
  float tone=characterToneBand(dot(wn,normalize(uCharacterLight)),uCharacterTone);
  // Head and neck carry no cast shade: like the reference viewer it is lit from
  // beside the camera, so only the underside of the jaw and the far edge darken.
  float faceMask=smoothstep(-.98,-.80,vLocal.y)*vSkin*(1.-smoothstep(.5,.9,vArm));
  tone=mix(tone,smoothstep(-.23,-.17,dot(vn,normalize(vec3(.25,.62,.75)))),faceMask);
  // The jaw's shadow on the neck keeps the two apart.
  float underJaw=max(1.-smoothstep(.72,.90,vHead),(1.-smoothstep(-.12,-.05,vLocal.z))*(1.-smoothstep(-.47,-.43,vLocal.y)))*smoothstep(-.92,-.84,vLocal.y+.10*abs(vLocal.x));
  tone=min(tone,1.-underJaw*vSkin);
  vec3 skin=mix(uSkinShadow,uSkinLight,tone);
  float chin=smoothstep(.14,.30,vLocal.z)*(1.-smoothstep(.16,.34,abs(vLocal.x)))*smoothstep(.14,.26,-vLocal.y)*(1.-smoothstep(.30,.46,-vLocal.y));
  float bridge=smoothstep(.18,.30,vLocal.z)*(1.-smoothstep(.24,.42,abs(vLocal.x)))*smoothstep(.34,.46,-vLocal.y)*(1.-smoothstep(.52,.66,-vLocal.y));
  skin=mix(skin,uSkinShadow,.18*chin+.10*bridge);
  vec2 cheek=vec2((abs(vLocal.x)-abs(uCheekCenter.x))/.085,(vLocal.y-uCheekCenter.y)/.065);
  skin=mix(skin,uBlushColor,exp(-dot(cheek,cheek))*smoothstep(.20,.30,vLocal.z)*uBlushStrength);
  gl_FragColor=vec4(mix(vColor,skin,vSkin),1.);
  #include <colorspace_fragment>
 }`});
 const mesh=new T.SkinnedMesh(geometry,material);mesh.name='studio-body-and-face';
 model.add(mesh);model.updateMatrixWorld(true);
 const skeleton=new T.Skeleton(bones);
 mesh.bind(skeleton);mesh.frustumCulled=false;mesh.castShadow=true;mesh.receiveShadow=true;
 mesh.userData.studioFeatures=asset.features.map(f=>f.extra);mesh.userData.faceStrength=asset.morph.strength;
 mesh.onBeforeRender=(renderer,scene,camera)=>{uniforms.uHeadForward.value.set(0,0,1).transformDirection(B.head.matrixWorld);if(face&&!firstPerson)face.tick(camera,renderer.info.render.frame);};
 const face=factory.source.sharedFace?attachStudioFace(T,{B},factory.source.sharedFace,{profile,data,palette,strength:asset.morph.strength,setBlush:v=>{uniforms.uBlushStrength.value=Math.max(blush.strength,v*.75);}}):null;
 const rest=Object.fromEntries(bones.map(b=>[b.name,b.position.clone()]));
 // Rig axes never change. Allocate them once, not once per bone per animation frame.
 const axes=new Map(rig.bones.map(b=>[b.id,b.axes.map(a=>new T.Vector3(...a.d))]));
 const limits=new Map(rig.bones.map(b=>[b.id,b.axes.map(a=>[a.min,a.max])]));
 const handData=Object.fromEntries(rig.hands.map(h=>[h.id.split('_')[1],h]));
 const rotationStep=new T.Quaternion();
 function pose(angles={}){
  for(const b of rig.bones){
   const q=B[b.id].quaternion;q.identity();
   const rotations=angles[b.id],jointAxes=axes.get(b.id);
   if(!rotations)continue;
   for(let i=0;i<jointAxes.length;i++){
    const degrees=rotations[i]??0;
    if(degrees)q.multiply(rotationStep.setFromAxisAngle(jointAxes[i],degrees*Math.PI/180));
   }
  }
 }
 const thumbOpposition={};
 function grip(side,amount,onHandle=false){
  const hand=handData[side];
  // A closed fist and a cylindrical grasp are different poses. With a handle,
  // the fingers curve around its surface while the thumb must oppose the
  // handle, rather than following its original flexion axis away from it.
  for(const f of hand.fingers)f.joints.forEach((id,i)=>{
   const [min,max]=limits.get(id)[0],thumb=f.id.startsWith('thumb');
   const bend=(thumb&&onHandle) ? .15 : amount;
   const degrees=Math.max(min,Math.min(max,f.flex[i]*bend));
   B[id].quaternion.setFromAxisAngle(axes.get(id)[0],degrees*Math.PI/180);
   if(thumb&&i===0&&onHandle){
    // Anatomical opposition, mirrored in the original rest-pose hand frame.
    // Calibrated from the studio finger pivots: thumb_2 moves from 28 mm away
    // from the shaft to ~15.5 mm on either hand with a 15 mm radius handle.
    const opposing=thumbOpposition[side]??(thumbOpposition[side]=
     new T.Quaternion().setFromAxisAngle(gripFrame(T,api,side).palm,
      (side==='right'?-35:35)*Math.PI/180));
    B[id].quaternion.premultiply(opposing);
   }
  });
 }
 // Coverage is mutable per actor; never share it through the immutable body pool.
 const coverAttribute=new T.BufferAttribute(new Uint8Array(geometry.attributes.position.count),1,true);
 geometry.setAttribute('aClothCover',coverAttribute);
 let hairNear=false,hair=attachStudioHair(T,factory,getHeadFit,profile,B.head,lod);
 const api={painterlyEnvironment,hair,face,group,model,mesh,B,bones,skeleton,data,rest,units,profile,asset,bodyVertexCount,getHeadFit,garmentBakes:factory.source.garmentBakes?.[profile.body],garmentLayers:factory.source.garmentLayers?.[profile.body],shirtAsset:factory.source.defaultShirts?.[profile.body],pantsAsset:factory.source.defaultPants?.[profile.body],speed:0,talk:0,phase:0,pose,grip,
  setLOD(i){distanceLOD=Math.max(0,Math.min(2,i|0));applyIndex();if(face)face.skinLevel=distanceLOD;api.clothing.setLOD(distanceLOD);if(!hairNear)hair?.setLOD(distanceLOD);},
  get distanceLevel(){return distanceLOD;},
  get lodLevels(){return lodIndex.map(i=>i.count/3);},
  // Swaps the hair of a living character; everything else stays as it is.
  // near keeps the full hair whatever the body's detail, for the player.
  setHair(next,{near=false}={}){
   hair?.dispose();hairNear=near;hair=attachStudioHair(T,factory,getHeadFit,{...profile,hair:next??undefined},B.head,near?0:distanceLOD);api.hair=hair;
   if(hair){hair.setLOD(near?0:distanceLOD);hair.mesh.visible=!firstPerson;hair.mesh.castShadow=mesh.castShadow;if(api.hat)hair.setHatCoverage(api.hat);}
  },
  setShadow(on){mesh.castShadow=on;if(hair)hair.mesh.castShadow=on;},
  setClothingCoverage(mask){
   const a=coverAttribute.array;let changed=false,active=false;
   for(let i=0;i<a.length;i++){const value=mask?.[i]??0;if(value)active=true;if(a[i]!==value){a[i]=value;changed=true;}}
   if(changed)coverAttribute.needsUpdate=true;
   uniforms.uClothCover.value=active?1:0;
  },
  setFirst(first){firstPerson=Boolean(first);uniforms.uFirst.value=firstPerson?1:0;applyIndex();api.clothing.setFirstPerson(firstPerson);if(hair)hair.mesh.visible=!firstPerson;if(face)face.visible=!firstPerson;},
  animate(dt,t,{turnRate=null,gazeYaw=0,sideStep=0}={}){
   // NPCs use the same joint-limit/spring pipeline as the player.
   // Their existing simulation and navigation keep authority over position.
   const speed=Math.max(0,this.speed);
   this.phase+=gaitPhaseStep(speed,dt);
   if(!this._npcLocomotion)this._npcLocomotion={vel:{x:0,z:0},onGround:true,swimming:false,pitch:0,yaw:0};
   this._npcLocomotion.vel.x=speed;
   this._npcLocomotion.keyboardSteering=turnRate!==null;
   const motion=this._schoolyardMotion??(this._schoolyardMotion=createSchoolyardMotion(this));
   motion.update(dt,t,this._npcLocomotion,null,{runSpeed:5,turnRate,gazeYaw,sideStep,residentSocial:this.residentSocial??{mode:this.talk>0?"speaker":"idle",seed:0}});
   if(this.residentActivity||this._residentGesture){const driver=this._residentGesture??(this._residentGesture=createResidentGestureDriver(T,this));driver.update(dt,t,distanceLOD<2);}
   this.talk=Math.max(0,this.talk-dt);
  },
  dispose(){
   api._residentGesture?.dispose();hair?.dispose();face?.dispose();api.clothing.dispose();group.removeFromParent();material.dispose();skeleton.dispose();
   // WebGL deletes shared VBOs during geometry.dispose(). Defer disposal until
   // every instance referencing these attributes has been removed.
   if(--shared.users===0){
    for(const g of shared.geometries)g.dispose();
    shared.geometries.clear();
    pool.delete(geometryKey);
   }
  }
 };
 // All runtime actors share the same loaded male/female shirt assets.
 api.clothing=createClothingController(T,api,lodIndex[0]);
 if(clothing)api.clothing.equipDefaults();
 return api;
}

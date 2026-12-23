import {buildHairLevels} from './styles.js';
import {HAIR_TONE_GLSL,RIBBON_COLOR} from './material.js';

const pools=new WeakMap();

export function attachStudioHair(T,factory,getHeadFit,profile,bone){
 const hair=profile.hair;
 if(!hair)return null;
 const pool=pools.get(factory)??new Map();
 pools.set(factory,pool);
 const key=JSON.stringify([profile.body,profile.values,hair.style,hair.front,hair.flyaway]);
 let shared=pool.get(key);
 if(!shared){
  const meshes=buildHairLevels(getHeadFit(),hair);
  const levels=meshes.map(mesh=>{
   const geometry=new T.BufferGeometry();
   geometry.setAttribute('position',new T.BufferAttribute(mesh.positions,3));
   geometry.setAttribute('normal',new T.BufferAttribute(mesh.normals,3));
   geometry.setAttribute('aHairSurface',new T.BufferAttribute(mesh.surface,3));
   geometry.setAttribute('aHairFlow',new T.BufferAttribute(mesh.flow,4));
   geometry.setIndex(new T.BufferAttribute(mesh.indices,1));
   return geometry;
  });
  // Hair is modelled in metres. The parent bone uses the source rig units.
  shared={levels,users:0,scale:1/meshes[0].units};
  pool.set(key,shared);
 }
 shared.users++;
 const material=new T.ShaderMaterial({
  uniforms:{uHair:{value:new T.Color(hair.color)},uRibbon:{value:new T.Color(RIBBON_COLOR)},uHatCoverage:{value:new T.Vector4(0,0,0,0)},uHatRing:{value:new T.Vector3()}},
  vertexShader:`
   attribute vec3 aHairSurface;
   attribute vec4 aHairFlow;
   varying vec4 vHairFlow;
   varying vec3 vHairNormal,vHairSurface,vHairPosition;varying float vHatWide;
   uniform vec4 uHatCoverage;uniform vec3 uHatRing;
   void main(){
    vHairPosition=position;vHatWide=0.;vec3 lie=position;
    // Hair is pressed in under a hat band instead of standing out round it.
    // What is tied behind the head hangs free of the hat.
    if(uHatCoverage.x>.5&&uHatRing.x>0.){
     vec2 from=vec2(0.,uHatCoverage.w),out2=position.xz-from;float cut=uHatCoverage.y+uHatCoverage.z*(position.z-uHatCoverage.w);
     float wide=length(out2/vec2(uHatRing.x,out2.y>0.?uHatRing.y:uHatRing.z));
     vHatWide=wide;lie.xz=from+out2*mix(1.,min(1.,1./max(wide,1e-3)),smoothstep(cut-.030,cut-.002,position.y)*(1.-smoothstep(1.25,1.45,wide)));
    }
    vHairNormal=normalMatrix*normal;
    vHairSurface=aHairSurface;
    vHairFlow=vec4(normalMatrix*aHairFlow.xyz,aHairFlow.w);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(lie,1.);
   }`,
  fragmentShader:`
   #define HAIR_SCREEN_DERIVATIVES
   varying vec4 vHairFlow;
   varying vec3 vHairNormal,vHairSurface;
   uniform vec3 uHair,uRibbon;
   uniform vec4 uHatCoverage;
   varying vec3 vHairPosition;varying float vHatWide;
   ${HAIR_TONE_GLSL}
   void main(){
    if(uHatCoverage.x>.5&&vHatWide<1.35&&vHairPosition.y>uHatCoverage.y+uHatCoverage.z*(vHairPosition.z-uHatCoverage.w))discard;
    vec3 dye=mix(uHair,uRibbon,hairRibbon(vHairSurface.z));
    gl_FragColor=vec4(hairColor(dye,normalize(vHairNormal),vHairFlow.xyz,vHairSurface,vHairFlow.w),1.);
    #include <colorspace_fragment>
   }`
 });
 const mesh=new T.Mesh(shared.levels[0],material);
 mesh.name='studio-hair-'+hair.style;
 mesh.scale.setScalar(shared.scale);
 // Kept in the existing head space for any animation/IK owner of the rig.
 mesh.castShadow=true;
 bone.add(mesh);
 return {
  mesh,
  setHatCoverage(fit){material.uniforms.uHatCoverage.value.set(fit?1:0,fit?.y??0,fit?.slope??0,fit?.z??0);material.uniforms.uHatRing.value.fromArray(fit?.ring??[0,0,0]);},
  setLOD(lod){mesh.geometry=shared.levels[lod];},
  dispose(){
   mesh.removeFromParent();material.dispose();
   if(--shared.users===0){for(const level of shared.levels)level.dispose();pool.delete(key);}
  }
 };
}

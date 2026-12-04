import {createPainterlyEnvironment} from './materials/painterly-standard.js';
// Ordinary render targets use linear output in the vendored renderer. Canvas
// readback expects display-space bytes. Encode linear shaders exactly once.
export function createPreviewScene(T,root,world){
 const scene=new T.Scene(),U=value=>({value}),V=(...v)=>new T.Vector3(...v);
 const env=createPainterlyEnvironment(T,{
  uNoise:U(world.uNoise.value),uSunDir:U(V(-.3838,.7431,.5481).normalize()),
  uSunCol:U(V(1.06,1.05,1.03)),uShade:U(V(.62,.69,.79)),
  uWarm:U(.25),uDay:U(1),uTime:U(0),uHazeK:U(0),uFogDens:U(0),
  uHazeMul:U(0),uPLamp:U(0),uPGrade:U(0)
 },{hazeMultiplier:0});
 env.uCharacterLight=env.uSunDir;env.uBakeMode=U(0);
 const hemi=new T.HemisphereLight(0xeaf2ff,0x9c9080,1.8),key=new T.DirectionalLight(0xfff5e6,2.2);
 key.position.copy(env.uSunDir.value).multiplyScalar(5);scene.add(hemi,key,root);
 const originals=new Map(),variants=new Map();
 const encode='#include <colorspace_fragment>',display='gl_FragColor = sRGBTransferOETF(gl_FragColor);';
 function adapt(source){
  if(!source||source.visible===false)return source;if(variants.has(source))return variants.get(source);
  const material=source.clone();
  if(source.isShaderMaterial){
   // Three writes scene-specific light/shadow arrays into uniforms at render time.
   const cloned=material.uniforms;
   material.uniforms=Object.fromEntries(Object.entries(source.uniforms).map(([name,value])=>[name,env[name]??(Object.hasOwn(T.UniformsLib.lights,name)?cloned[name]:value)]));
   material.fragmentShader=source.fragmentShader.replace(encode,display);
  }else{
   material.onBeforeCompile=function(shader,renderer){source.onBeforeCompile.call(this,shader,renderer);shader.fragmentShader=shader.fragmentShader.replace(encode,display);};
   material.customProgramCacheKey=()=>source.customProgramCacheKey()+':preview-display-v1';
  }
  variants.set(source,material);return material;
 }
 root.traverse(mesh=>{if(!mesh.isMesh)return;const source=mesh.material;originals.set(mesh,source);mesh.material=Array.isArray(source)?source.map(adapt):adapt(source);});
 root.updateMatrixWorld(true);
 return {scene,dispose(){for(const [mesh,material] of originals)mesh.material=material;for(const material of variants.values())material.dispose();originals.clear();variants.clear();scene.remove(root,hemi,key);}};
}

// Per-instance carry dissolve for actual equipped meshes, including cached GLB children.
// Keep template materials and world uniforms intact.
export function createWeaponDissolve(T,root){
 const active=new Map(),amount={value:1},bounds={value:new T.Vector2(0,1)};
 const vh='uniform mat4 uCarryTransform; varying vec3 vCarryCoord;\n';
 const fh=`varying vec3 vCarryCoord; uniform float uCarryAmount; uniform vec2 uCarryBounds;
 float carryHash(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
 float carryNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(carryHash(i),carryHash(i+vec3(1,0,0)),f.x),mix(carryHash(i+vec3(0,1,0)),carryHash(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(carryHash(i+vec3(0,0,1)),carryHash(i+vec3(1,0,1)),f.x),mix(carryHash(i+vec3(0,1,1)),carryHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
 `;
 const clip=`float carryField=.75*clamp((vCarryCoord.y-uCarryBounds.x)/max(.001,uCarryBounds.y-uCarryBounds.x),0.,1.)+.25*carryNoise(vCarryCoord*38.);
 if(carryField>uCarryAmount)discard;
 float carryEdge=(1.-smoothstep(0.,.045,uCarryAmount-carryField))*step(uCarryAmount,.999);`;
 const edge='vec3(1.,.84,.48)*carryEdge*1.6';
 const supported=m=>m?.visible!==false&&(m?.isShaderMaterial?m.vertexShader.includes('#include <begin_vertex>')&&/void\s+main\s*\(\s*\)\s*\{/.test(m.fragmentShader):!!m?.isMaterial);
 function variant(source,transform){
  if(!supported(source))return source;
  const material=source.clone(),uniforms={uCarryTransform:{value:transform},uCarryAmount:amount,uCarryBounds:bounds};
  const vertex=s=>vh+s.replace('#include <begin_vertex>','#include <begin_vertex>\nvCarryCoord=(uCarryTransform*vec4(position,1.)).xyz;');
  if(source.isShaderMaterial){
   const cloned=material.uniforms;
   material.uniforms={...Object.fromEntries(Object.entries(source.uniforms).map(([name,value])=>[name,Object.hasOwn(T.UniformsLib.lights,name)?cloned[name]:value])),...uniforms};material.vertexShader=vertex(source.vertexShader);
   const fragment=fh+source.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/,'$&\n'+clip);
   const end=fragment.lastIndexOf('}');material.fragmentShader=fragment.slice(0,end)+'\ngl_FragColor.rgb=clamp(gl_FragColor.rgb+'+edge+',0.,1.);\n'+fragment.slice(end);
  }else{
   material.onBeforeCompile=function(shader,renderer){
    source.onBeforeCompile.call(this,shader,renderer);Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=vertex(shader.vertexShader);
    shader.fragmentShader=fh+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n'+clip).replace('#include <opaque_fragment>','outgoingLight+='+edge+';\n#include <opaque_fragment>');
   };
   material.customProgramCacheKey=()=>source.customProgramCacheKey()+':carry-dissolve-v1';
  }
  return material;
 }
 function release(mesh,e){
  if(mesh.material===e.replacement){mesh.material=e.original;mesh.castShadow=e.shadow;}
  for(const m of e.owned)m.dispose();active.delete(mesh);
 }
 function restore(){for(const [mesh,e] of active)release(mesh,e);}
 function set(value){
  value=Math.max(0,Math.min(1,value));amount.value=value;root.visible=value>.001;
  if(value<=.001||value>=.999){restore();return;}
  let changed=false;
  for(const [mesh,e] of active)if(mesh.material!==e.replacement||(mesh!==root&&!mesh.parent)){release(mesh,e);changed=true;}
  let matricesReady=false;
  root.traverse(mesh=>{
   if(!mesh.isMesh||!mesh.geometry||active.has(mesh))return;
   const original=mesh.material,list=Array.isArray(original)?original:[original];if(!list.some(supported))return;
   if(!matricesReady){root.updateWorldMatrix(true,true);matricesReady=true;}
   const transform=new T.Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld);
   const variants=list.map(m=>variant(m,transform)),owned=variants.filter((m,i)=>m!==list[i]);
   const replacement=Array.isArray(original)?variants:variants[0];
   active.set(mesh,{original,replacement,owned,shadow:mesh.castShadow,transform});mesh.material=replacement;mesh.castShadow=false;changed=true;
  });
  if(changed){const box=new T.Box3();for(const [mesh,e] of active){if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();if(mesh.geometry.boundingBox)box.union(mesh.geometry.boundingBox.clone().applyMatrix4(e.transform));}if(!box.isEmpty())bounds.value.set(box.min.y,box.max.y);}
 }
 function dispose(){restore();root.geometry?.removeEventListener('dispose',dispose);}
 root.geometry?.addEventListener('dispose',dispose);
 return {set,dispose};
}

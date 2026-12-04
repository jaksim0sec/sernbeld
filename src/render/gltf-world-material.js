import {characterToneDefines} from './materials/painterly-standard.js';
// Feed glTF diffuse inputs into the existing world toon/atmosphere shader.
// glTF colors are linear; makeLitMaterial expects display-space albedo.
// Convert once on template load and retain the original GLB and textures.
export function createWorldAssetMaterialAdapter(T,makeLitMaterial){
 const cache=new WeakMap(),solids=new Map();
 const linearToDisplay=`
 vec3 assetDisplay(vec3 c){
   c=max(c,vec3(0.));
   return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(vec3(.0031308),c));
 }`;
 const display=color=>color.clone().convertLinearToSRGB();
 function supported(m,g){
  return m?.isMeshStandardMaterial&&!m.isMeshPhysicalMaterial&&
   !m.transparent&&m.opacity===1&&!m.alphaTest&&m.metalness===0&&
   !m.normalMap&&!m.bumpMap&&!m.aoMap&&!m.roughnessMap&&!m.metalnessMap&&
   !m.emissiveMap&&!m.alphaMap&&!m.displacementMap&&!m.lightMap&&!m.envMap&&
   (!m.map||(g.attributes.uv&&(m.map.channel??0)===0&&m.map.colorSpace===T.SRGBColorSpace))&&
   (!m.vertexColors||!!g.attributes.color);
 }
 function convert(source,g,flat,profile){
  if(!supported(source,g))return source;
  const vertex=!!source.vertexColors,texture=source.map,variant=profile+":"+((vertex?1:0)|(flat?2:0));
  let variants=cache.get(source);
  if(!variants)cache.set(source,variants=new Map());
  if(variants.has(variant))return variants.get(variant);
  const dynamic=vertex||!!texture;
  const uniforms={uAssetBase:{value:dynamic?source.color:display(source.color)}};
  let head='uniform vec3 uAssetBase;',vhead='',vbody='',body='alb=uAssetBase;';
  if(dynamic)head+=linearToDisplay;
  if(vertex){
   vhead+='attribute vec3 color; varying vec3 vAssetColor;';
   vbody+='vAssetColor=color;';
   head+='varying vec3 vAssetColor;';
   body+='alb*=vAssetColor;';
  }
  if(texture){
   if(texture.matrixAutoUpdate)texture.updateMatrix();
   // UniformsUtils.merge clones non-null textures. Bind the original after
   // construction to keep the same GPU texture and sampler state.
   uniforms.uAssetMap={value:null};
   uniforms.uAssetUVTransform={value:texture.matrix};
   vhead+='uniform mat3 uAssetUVTransform; varying vec2 vAssetUV;';
   vbody+='vAssetUV=(uAssetUVTransform*vec3(uv,1.)).xy;';
   head+='uniform sampler2D uAssetMap; varying vec2 vAssetUV;';
   body+='alb*=texture2D(uAssetMap,vAssetUV).rgb;';
  }
  if(dynamic)body+='alb=assetDisplay(alb);';
  if(flat)body+='N=normalize(cross(dFdx(vWorld),dFdy(vWorld)));';
  else if(source.side===T.DoubleSide)body+='N*=gl_FrontFacing?1.:-1.;';
  if(source.emissive&&(source.emissive.r||source.emissive.g||source.emissive.b)&&source.emissiveIntensity>0){
   uniforms.uAssetEmission={value:display(source.emissive.clone().multiplyScalar(source.emissiveIntensity))};
   head+='uniform vec3 uAssetEmission;';body+='extra+=uAssetEmission;';
  }
  const material=makeLitMaterial({uniforms,head,vhead,vbody,body,side:source.side,surfaceProfile:profile,defines:characterToneDefines(profile)});
  if(texture)material.uniforms.uAssetMap.value=texture;
  material.name=source.name;
  material.visible=source.visible;
  material.shadowSide=source.shadowSide;
  material.userData.worldAssetMaterial=true;
  variants.set(variant,material);
  return material;
 }
 function adapt(root,profile="world"){
  root.traverse(mesh=>{
   if(!mesh.isMesh||!mesh.geometry)return;
   const g=mesh.geometry,materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
   if(!materials.some(m=>supported(m,g)))return;
   // Some authored equipment omits NORMAL. Build it once for the shadow
   // vertex path, preserving flat shading with geometric fragment normals.
   if(!g.attributes.normal){g.computeVertexNormals();g.userData.worldAssetGeneratedNormals=true;}
   const converted=materials.map(m=>convert(m,g,!!m?.flatShading||!!g.userData.worldAssetGeneratedNormals,profile));
   mesh.material=Array.isArray(mesh.material)?converted:converted[0];
  });
  return root;
 }
 function solid(hex){
  if(!solids.has(hex)){
   const material=makeLitMaterial({uniforms:{uAssetBase:{value:display(new T.Color(hex))}},
    head:'uniform vec3 uAssetBase;',body:'alb=uAssetBase;',surfaceProfile:'metal'});
   material.userData.worldAssetMaterial=true;
   solids.set(hex,material);
  }
  return solids.get(hex);
 }
 return {adapt,solid};
}

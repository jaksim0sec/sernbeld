import assert from 'node:assert/strict';
import {PAINTERLY_ID,PAINTERLY_PROFILES,createPainterlyEnvironment,createPainterlyMaterial,applyPainterlyCharacterFinish} from '../src/render/materials/painterly-standard.js';
class Vec {constructor(...v){this.v=v} normalize(){return this}}
class Material {constructor(v){Object.assign(this,v);this.userData={}}}
const T={Vector2:Vec,Vector3:Vec,Vector4:Vec,Matrix3:Vec,Color:Vec,ShaderMaterial:Material,FrontSide:0,SRGBColorSpace:'srgb',UniformsUtils:{merge:()=>({})},UniformsLib:{lights:{}}};
const sun={value:new Vec(0,1,0)},source={uSunDir:sun};const env=createPainterlyEnvironment(T,source);
assert.equal(env.uSunDir,sun);assert.equal(env.uHazeMul.value,5);assert.equal(env.uLamp.value.length,4);
for(const [kind,p] of Object.entries(PAINTERLY_PROFILES)){const m=createPainterlyMaterial(T,env,{profile:kind});assert.equal(m.userData.painterly.id,PAINTERLY_ID);assert.equal(m.uniforms.uSunDir,sun);assert.deepEqual(m.uniforms.uProfile.value.v,p.light);assert.equal(!!m.defines.PAINT_LOCAL,p.space==='local');assert.ok(m.vertexShader.includes('#include <skinning_vertex>'));assert.ok(m.fragmentShader.includes('paintDisplay(alb)'));assert.equal(m.toneMapped,false)}
assert.throws(()=>createPainterlyMaterial(T,env,{profile:'typo'}),RangeError);assert.throws(()=>createPainterlyMaterial(T,env,{map:{colorSpace:'linear'}}),TypeError);const map={colorSpace:'srgb',matrix:{},matrixAutoUpdate:true,updateMatrix(){this.updated=true}};const m=createPainterlyMaterial(T,env,{map,vertexColors:true});assert.equal(m.uniforms.uMap.value,map);assert.ok(map.updated);assert.ok(m.defines.PAINT_MAP);assert.equal(m.vertexColors,true);console.log('API contract: PASS (8 profiles, shared uniform identity, skinning declarations, colour and texture guards)');

// Human anime surfaces must not be re-lit or graded by the world finish.
for(const kind of ['skin','hair']){
 const m=new Material({uniforms:{authored:{value:1}},vertexShader:'void main(){gl_Position=vec4(1.);}',fragmentShader:'void main(){gl_FragColor=vec4(1.);\n#include <colorspace_fragment>\n}'});
 const before=JSON.stringify(m);
 assert.equal(applyPainterlyCharacterFinish(T,m,env,kind),m);
 assert.equal(JSON.stringify(m),before);
}
const cloth=new Material({uniforms:{},vertexShader:'void main(){gl_Position=vec4(1.);}',fragmentShader:'void main(){gl_FragColor=vec4(1.);\n#include <colorspace_fragment>\n}'});
applyPainterlyCharacterFinish(T,cloth,env,'cloth');
assert.equal(cloth.userData.painterly.profile,'cloth');
assert.equal(cloth.uniforms.uClothDay,env.uDay);
assert.equal(cloth.userData.painterly.brightnessOnly,true);
assert.ok(!cloth.fragmentShader.includes('paintAtmos'));
console.log('Protected human anime surfaces: PASS; cloth brightness-only finish');

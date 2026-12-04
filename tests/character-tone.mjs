import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CHARACTER_TONE_MODE,CHARACTER_TONE_GLSL,characterToneDefines,characterToneUniforms,applyPainterlyCharacterFinish} from '../src/render/materials/painterly-standard.js';
assert.equal(CHARACTER_TONE_MODE,2);
assert.deepEqual(characterToneDefines('bone'),{CHARACTER_TONE_MODE:2});
assert.deepEqual(characterToneDefines('creature'),{CHARACTER_TONE_MODE:2});
assert.deepEqual(characterToneDefines('world'),{});
assert.ok(CHARACTER_TONE_GLSL.includes('smoothstep(.065,.135,d)'));
assert.ok(CHARACTER_TONE_GLSL.includes('smoothstep(.465,.535,d)'));
assert.ok(CHARACTER_TONE_GLSL.includes('mix(.58,1.'));
const sun={value:{}};assert.equal(characterToneUniforms({}, {uSunDir:sun}).uCharacterLight,sun);
console.log('Character tone profile / shared direction: PASS');

 // Test the actual authored garment fragment templates and production finish composition.
 const T={Vector4:class {},Vector2:class {}};
 const checkFinish=(fragmentShader)=>{
  const material={uniforms:{},userData:{},vertexShader:'void main(){gl_Position=vec4(1.);}',fragmentShader};
  applyPainterlyCharacterFinish(T,material,{},'cloth');
  for(const name of ['characterToneBand','characterToneValue']){
   assert.equal(material.fragmentShader.split('float '+name+'(').length-1,1,name+' must be defined exactly once');
  }
  assert.ok(material.fragmentShader.includes('paintAtmos(paintLit'));
 };
 for(const file of ['shirt.js','pants.js']){
  const source=readFileSync(new URL('../src/entities/character/clothing/'+file,import.meta.url),'utf8');
  const fragment=source.match(/const fragment=`([\s\S]*?)`;/)?.[1];
  assert.ok(fragment,file+' authored fragment template missing');
  checkFinish(fragment.replace('${CHARACTER_TONE_GLSL}',CHARACTER_TONE_GLSL));
 }
 // Other authored surfaces may not already include the tone helper.
 checkFinish('void main(){gl_FragColor=vec4(1.);\n#include <colorspace_fragment>\n}');
 console.log('Garment/world finish GLSL composition: PASS (shirt, collar, pants, legacy surface)');

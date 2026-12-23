import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {HAIR_COLOR,HAIR_STYLES,normalizeHair} from '../src/entities/character/hair/catalog.js';
import {buildHairLevels} from '../src/entities/character/hair/styles.js';
import {SHORT_CUTS} from '../src/entities/character/hair/short.js';
import {studioHead} from '../src/entities/character/hair/geometry.js';
import {FACE_KEYS,normalizeStudioCharacter,resolveNpcAppearance} from '../src/entities/character/appearance.js';
import {createStudioGeometry} from '../src/entities/character/studio-geometry.js';
import {createStudioModel} from '../src/entities/character/studio-model.js';

const T=new Function(readFileSync('src/vendor/three-gltf.part.js','utf8')+';return three_module_exports;')();
const factory=createStudioGeometry(JSON.parse(gunzipSync(readFileSync('assets/models/characters/studio-v1.json.gz'))));
assert.equal(normalizeStudioCharacter({}).hair,undefined);
assert.equal(normalizeHair({version:1,style:'toString'}),undefined);
assert.equal(normalizeHair({version:2,style:'bob-01'}),undefined);
assert.deepEqual(normalizeHair({version:1,style:'bob-01',front:'unsupported',color:['#000000']}),
 {version:1,style:'bob-01',front:'swept',color:HAIR_COLOR,flyaway:true});
const resident=resolveNpcAppearance({id:'existing'}).character;
assert(normalizeHair(resident.hair),'residents have hair');assert.deepEqual(resolveNpcAppearance({id:'existing'}).character.hair,resident.hair);
for(let i=0;i<60;i++)for(const gender of ['male','female'])assert.equal(Object.hasOwn(SHORT_CUTS,resolveNpcAppearance({id:'h'+i,gender}).character.hair.style),gender==='male');
assert.equal(resolveNpcAppearance({id:'authored',hair:{version:1,style:'bun-07'}}).character.hair.style,'bun-07');

for(const body of ['female','male']){
 const legacy=normalizeStudioCharacter({body});
 const plain=createStudioModel(T,factory,legacy,{clothing:false});
 const fringeProfiles=new Set();
 const modified=new Set(['headHeight','headWidth','foreheadHeight','skull','temple']);
 const testValues=[legacy.values,...[-1,1].map(amount=>FACE_KEYS.map((k,i)=>modified.has(k)?amount:legacy.values[i]))];
 for(const style of Object.keys(HAIR_STYLES)){
  const hair=normalizeHair({version:1,style});
  for(const values of testValues){
   const profile={...legacy,values};
   const fitted=factory.build(profile).body;
   const original=fitted.worldPositions.slice();
   const levels=buildHairLevels(studioHead(fitted),hair);
   assert.deepEqual(fitted.worldPositions,original,'Hair cannot mutate the fitted head');
   for(const [lod,g] of levels.entries()){
    assert(g.positions.every(Number.isFinite));
    assert(g.normals.every(Number.isFinite));
    assert.equal(g.normals.length,g.positions.length);
    assert.equal(g.surface.length,g.positions.length);
    assert.equal(g.flow.length,g.positions.length/3*4);
    for(let i=0;i<g.flow.length;i+=4){
     assert(Math.abs(Math.hypot(g.flow[i],g.flow[i+1],g.flow[i+2])-1)<1e-5,'Unit fiber tangent');
     assert(g.flow[i+3]>.65&&g.flow[i+3]<1.1,'Valid contact shading');
    }
    assert(g.indices.every(v=>v<g.positions.length/3));
    assert(g.indices.length/3<=[6800,3400,1450][lod]);
    const short=Object.hasOwn(SHORT_CUTS,style);if(style!=='bob-01'&&!short)assert(g.surface.some((v,i)=>i%3===2&&v===1),'Ribbon dye must remain independent');
    // The cap center is emitted after its ring and shares the lock phase.
    const fringeTips=new Map();
    for(let i=0;i<g.surface.length;i+=3){
     if(g.surface[i]===1&&g.surface[i+1]===.5&&g.surface[i+2]>=5.5){
      fringeTips.set(g.surface[i+2],[g.positions[i],g.positions[i+1],g.positions[i+2]]);
     }
    }
    if(!short)assert.equal(fringeTips.size,3,'Each reference has two side locks and a central fringe panel');
    if(!short&&lod===0&&values===legacy.values)fringeProfiles.add(JSON.stringify([...fringeTips.values()]));
   }
  }
  const profile={...legacy,hair};
  const actor=createStudioModel(T,factory,profile,{clothing:false});
  const dyed=createStudioModel(T,factory,{...profile,hair:{...hair,color:'#703c57'}},{clothing:false});
  const hairMesh=actor.hair.mesh;
  assert.equal(hairMesh.parent,actor.B.head);
  assert.equal(actor.mesh.geometry.attributes.position,plain.mesh.geometry.attributes.position);
  assert.equal(actor.mesh.geometry.attributes.normal,plain.mesh.geometry.attributes.normal);
  assert.deepEqual(actor.skeleton.bones.map(b=>b.name),plain.skeleton.bones.map(b=>b.name));
  assert.equal(hairMesh.geometry,dyed.hair.mesh.geometry);
  assert.notEqual(hairMesh.material,dyed.hair.mesh.material);
  const near=hairMesh.geometry.index.count;
  actor.setLOD(2);
  assert(hairMesh.geometry.index.count<near);
  actor.setFirst(true);
  assert.equal(hairMesh.visible,false);
  actor.setFirst(false);
  assert.equal(hairMesh.visible,true);
  actor.group.rotation.y=1.3;
  actor.B.head.rotation.x=.31;
  actor.group.updateMatrixWorld(true);
  assert(hairMesh.getWorldPosition(new T.Vector3()).distanceTo(actor.B.head.getWorldPosition(new T.Vector3()))<1e-7);
  assert(hairMesh.getWorldQuaternion(new T.Quaternion()).angleTo(actor.B.head.getWorldQuaternion(new T.Quaternion()))<1e-7);
  actor.dispose();
  assert.equal(hairMesh.parent,null);
  assert(dyed.hair.mesh.geometry.index.count>0);
  dyed.dispose();
 }
 assert.equal(fringeProfiles.size,Object.keys(HAIR_STYLES).length-Object.keys(SHORT_CUTS).length,'Every style has its own fringe ends');
 plain.dispose();
}
console.log('PASS three reference hairstyles and two short cuts, both bodies and extreme head fits, preserved body, shared LOD, dye, attachment and legacy appearance');

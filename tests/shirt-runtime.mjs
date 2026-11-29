import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createStudioGeometry} from '../src/entities/character/studio-geometry.js';
import {createStudioModel} from '../src/entities/character/studio-model.js';
import {normalizeStudioCharacter} from '../src/entities/character/appearance.js';
import {attentionRotations} from '../src/entities/character/attention-pose.js';
import {loadDefaultShirts} from '../src/entities/character/clothing/shirt-source.js';
// Test with the exact constructor surface passed by boot(), not the full Three export.
const allThree=new Function(readFileSync('src/vendor/three-gltf.part.js','utf8')+';return three_module_exports;')();
const gameSource=readFileSync('src/gameplay/gameplay.part.js','utf8');
const declared=gameSource.match(/const characterTypes=\{([^}]+)\};/);
assert(declared,'Game character constructor declaration missing');
const T=Object.fromEntries(declared[1].split(',').map(raw=>{
 const name=raw.trim();
 assert(Object.hasOwn(allThree,name),'Missing game Three export: '+name);
 return [name,allThree[name]];
}));
const source=JSON.parse(gunzipSync(readFileSync('assets/models/characters/studio-v1.json.gz')));
source.lod=JSON.parse(gunzipSync(readFileSync('assets/models/characters/studio-v1.lod.json.gz')));
const factory=createStudioGeometry(source);
const shirts=await loadDefaultShirts(async url=>new Response(readFileSync(url)));
import {registerClothing} from '../src/entities/character/clothing/registry.js';
import {poseGrip} from '../src/entities/character/avatar-motion.js';
import {acquireGarmentBinding} from '../src/entities/character/clothing/garment-binding.js';
import {createGarmentPart,acquireGarmentPose} from '../src/entities/character/clothing/garment-pose.js';

// A hierarchy-aligned DQ changes hemisphere when a child passes 180°
// relative to its parent. The old 50/50 blend jumps ~2m for a 1m lever.
// Test actual CPU pose code, including an independent rigid anchor.
for(const slots of [4,8])for(const poseLinearBlend of [0,.25]){
 const model=new T.Group(),parent=new T.Bone(),child=new T.Bone();
 model.add(parent);parent.add(child);
 const joints=new Uint8Array(2*slots),skinWeight=new Float32Array(2*slots);
 joints[1]=1;joints[slots]=1;skinWeight[0]=skinWeight[1]=.5;skinWeight[slots]=1;
 const binding={boneIds:[0,1],slots,joints,skinWeight,rest:Float32Array.of(1,0,0,1,0,0),
  poseLinearBlend,ref:{frame:new T.Matrix4(),inverseBones:[new T.Matrix4(),new T.Matrix4()]}};
 const state=acquireGarmentPose(T,{model,bones:[parent,child]},binding);
 function sample(degrees){
  child.quaternion.setFromAxisAngle(new T.Vector3(0,0,1),degrees*Math.PI/180);
  model.updateMatrixWorld(true);state.update();
  const mixed=state.deformVertex(0),rigid=state.deformVertex(1);
  assert(rigid.distanceTo(new T.Vector3(1,0,0).applyQuaternion(child.quaternion))<1e-6,'rigid garment anchor drift');
  assert(mixed.toArray().every(Number.isFinite),'nonfinite blended garment');
  return mixed;
 }
 const rightAngle=sample(90),expected=(1-poseLinearBlend)*Math.SQRT1_2+poseLinearBlend*.5;
 assert(rightAngle.distanceTo(new T.Vector3(expected,expected,0))<1e-6,'ordinary DQ blend changed');
 const before=sample(179.9),after=sample(180.1);
 assert(before.distanceTo(after)<.005,'garment hemisphere crossing is discontinuous');
 assert(sample(180).length()<1e-6,'ambiguous mixed influence must use affine fallback');
 state.release();
}
console.log('PASS garment hemisphere crossing, ordinary DQ and rigid anchors (4/8 influences)');
// A separate garment with no shirt metadata must be able to use the same
// binder, pose shader and clothing registry, including independent coverage.
const vestAsset={position:Float32Array.of(-.02,1.26,.13,.02,1.26,.13,.02,1.30,.13,-.02,1.30,.13),normal:Float32Array.of(0,0,1,0,0,1,0,0,1,0,0,1),index:Uint16Array.of(0,1,2,0,2,3)};
const vestPolicy={constrain(i,a,w,bones){w.fill(0);w[bones.get('ribcage')]=1;return true;},fit:()=>false};
registerClothing({id:'test.vest',slot:'vest',name:'test',build(T,actor,fullIndex){
 const lease=acquireGarmentBinding(T,actor,vestAsset,vestPolicy,fullIndex);
 const instance=createGarmentPart(T,actor,lease,'main',(uniforms,skin)=>new T.ShaderMaterial({uniforms,vertexShader:skin+'void main(){vec3 p,n;garmentPose(p,n);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',fragmentShader:'void main(){gl_FragColor=vec4(1.);}'}));
 const bodyCoverage=new Uint8Array(actor.mesh.geometry.attributes.position.count);bodyCoverage[0]=255;
 return {...instance,bodyCoverage};
}});
const edgeList=(index,rest,accept=()=>true)=>{
 const seen=new Set(),out=[];
 for(let i=0;i<index.length;i+=3)for(let k=0;k<3;k++){
  let a=index[i+k],b=index[i+(k+1)%3];if(a>b)[a,b]=[b,a];
  const key=a*65536+b;if(seen.has(key)||!accept(a,b))continue;seen.add(key);
  const l=Math.hypot(rest[a*3]-rest[b*3],rest[a*3+1]-rest[b*3+1],rest[a*3+2]-rest[b*3+2]);if(l>.001)out.push([a,b,l]);
 }
 return out;
};
function strain(edges,points){
 const ratios=edges.map(([a,b,l])=>points[a].distanceTo(points[b])/l).sort((a,b)=>a-b);
 const maxExtension=edges.reduce((m,[a,b,l])=>Math.max(m,points[a].distanceTo(points[b])-l),0);
 return {count:ratios.length,p95:ratios[Math.floor((ratios.length-1)*.95)],p99:ratios[Math.floor((ratios.length-1)*.99)],max:ratios.at(-1),maxExtension};
}
for(const sex of ['male','female']){
 const profile=normalizeStudioCharacter({body:sex}),plain=createStudioModel(T,factory,profile);
 const position=plain.mesh.geometry.attributes.position.array.slice(),index=plain.mesh.geometry.index.array.slice();plain.dispose();
 source.defaultShirts=shirts;
 const actor=createStudioModel(T,factory,profile),npc=createStudioModel(T,factory,profile);
 assert.equal(actor.clothing.getEquipped('top'),'top.basic-shirt');assert.equal(npc.clothing.getEquipped('top'),'top.basic-shirt');
 assert.equal(actor.clothing.getEquipped('collar'),'collar.basic');assert.equal(npc.clothing.getEquipped('collar'),'collar.basic');
 assert.deepEqual(actor.mesh.geometry.attributes.position.array,position);assert.deepEqual(actor.mesh.geometry.index.array,index);
 const shirt=actor.clothing.equip('top.basic-shirt'),other=npc.clothing.equip('top.basic-shirt'),collar=actor.clothing.equip('collar.basic'),otherCollar=npc.clothing.equip('collar.basic');
 assert.equal(shirt.geometry,other.geometry);assert.equal(collar.geometry,otherCollar.geometry);assert.equal(shirt.geometry.attributes.position,collar.geometry.attributes.position);
 assert.equal(shirt.geometry.index.count+collar.geometry.index.count,shirts[sex].meta.triangles*3,'lost or duplicated garment faces');
 assert.equal(actor.mesh.material.uniforms.uClothCover.value,1);
 const coverage=actor.mesh.geometry.attributes.aClothCover.array,npcCoverage=npc.mesh.geometry.attributes.aClothCover.array;
 assert(coverage.some(v=>v===255)&&coverage.some(v=>v===0),'coverage must be selective');
 assert.notEqual(coverage,npcCoverage,'actor coverage must not be shared');
 const originalCoverage=coverage.slice();
 const vest=actor.clothing.equip('test.vest');assert.equal(vest.userData.garmentBinding.boneIds.length,1);assert.equal(coverage[0],255);assert.deepEqual(npcCoverage,originalCoverage);
 actor.clothing.unequip('vest');assert.deepEqual(coverage,originalCoverage);
 const att=attentionRotations(actor.data.bones);
 for(const [name,r] of Object.entries(att))actor.B[name].quaternion.setFromRotationMatrix(new T.Matrix4().fromArray([r[0],r[1],r[2],0,r[3],r[4],r[5],0,r[6],r[7],r[8],0,0,0,0,1]));
 const bind=shirt.userData.garmentBinding,g=shirt.geometry,rest=bind.rest,n=rest.length/3,asset=shirts[sex];
 assert.equal(bind,collar.userData.garmentBinding,'collar/top must share reference transforms');
 function points(){actor.group.updateMatrixWorld(true);shirt.userData.updateClothingPose();collar.userData.updateClothingPose();return Array.from({length:n},(_,i)=>shirt.userData.deformGarmentVertex(i));}
 const base=points();
 let maxError=0;
 for(let i=0;i<n;i++)maxError=Math.max(maxError,base[i].distanceTo(new T.Vector3().fromArray(rest,i*3)));
 assert(maxError<.0002,'attention pose reconstruction error '+maxError);
 const cuff=(i,side)=>asset.influence[i*4+3]===1&&asset.influence[i*4+2]===side&&asset.influence[i*4+1]>248;
 const cuffs=[0,1].map(side=>edgeList(g.index.array,rest,(a,b)=>cuff(a,side)&&cuff(b,side)));
 const shoulder= i=>asset.influence[i*4+3]<2&&asset.influence[i*4]>0&&asset.influence[i*4+1]<30;
 const shoulderEdges=edgeList(g.index.array,rest,(a,b)=>shoulder(a)||shoulder(b));
 const allEdges=edgeList(asset.index,rest);
 for(let i=0;i<n;i++){
  const k=i*bind.slots,w=bind.skinWeight.subarray(k,k+bind.slots);assert(Math.abs(w.reduce((a,b)=>a+b,0)-1)<1e-6);
  if(cuff(i,0)||cuff(i,1)){
   const side=cuff(i,0)?'right':'left';
   assert.equal(actor.bones[bind.actual[k]].name,'forearm_'+side);assert(w[0]>.99999,'cuff not rigid');
  }
 }
 const poses=[
  {upper_arm_right:[55,30],forearm_right:[90,0],ribcage:[15,10]},
  {upper_arm_left:[65,55],forearm_left:[110,0],waist:[-12,15]},
  {upper_arm_right:[-25,45],upper_arm_left:[45,20],forearm_right:[65,0],forearm_left:[100,0]},
  {upper_arm_right:[75,75],upper_arm_left:[75,75],forearm_right:[120,0],forearm_left:[120,0]}
 ];
 let finalPoints;
 for(const [sample,angles] of poses.entries()){
  actor.pose(angles);const p=points();finalPoints=p;
  for(const list of cuffs){const m=strain(list,p);assert(m.count>50&&m.max<1.001,'cuff stretched '+JSON.stringify(m));}
  const armpit=strain(shoulderEdges,p),whole=strain(allEdges,p);
  // Simultaneous 75-degree shoulder channels and 120-degree elbows are
  // an extreme stress pose, not the ordinary locomotion/IK envelope.
  // Keep the ordinary-motion bound strict and independently cap absolute
  // extension in the stress pose. Do not claim zero shoulder strain.
  const stress=sample===poses.length-1;
  assert(armpit.maxExtension<.045,'shoulder absolute extension '+JSON.stringify(armpit));
  if(stress){
   // This bounded extreme pose is a strict regression gate for both rigs.
   assert(armpit.p95<2.5&&armpit.p99<3.5&&whole.p99<3.5,'Extreme shoulder strain '+sex+' '+JSON.stringify({armpit,whole}));
  }else{
   assert(armpit.p95<2.2&&armpit.p99<3.5,'ordinary shoulder strain '+JSON.stringify(armpit));
   assert(whole.p99<3.5,'ordinary garment strain '+JSON.stringify(whole));
  }
  console.log('STRAIN '+sex+' '+JSON.stringify({armpit,whole}));
 }
 // Test the actual game wrist IK, including forearm twist.
 actor.pose({});actor.group.updateMatrixWorld(true);
 poseGrip(T,actor,'right',new T.Vector3(-.22,1.28,.38),new T.Vector3(.1,.8,.6).normalize(),new T.Vector3(1,0,0),new T.Vector3(-1,-.7,-.2));
 finalPoints=points();for(const list of cuffs)assert(strain(list,finalPoints).max<1.001,'IK cuff stretch');
 const ikStrain=strain(shoulderEdges,finalPoints);
 assert(ikStrain.p95<2.2&&ikStrain.p99<3.5&&ikStrain.maxExtension<.045,'actual IK shoulder strain '+JSON.stringify(ikStrain));
 console.log('IK STRAIN '+sex+' '+JSON.stringify(ikStrain));
 assert(finalPoints.some((p,i)=>cuff(i,0)&&p.distanceTo(base[i])>.10),'cuff is not following the actual game bones');
 actor.group.position.set(30,4,-20);actor.group.rotation.y=.8;actor.group.scale.setScalar(.8);
 const moved=points();
 for(let i=0;i<n;i+=19)assert(moved[i].distanceTo(finalPoints[i].clone().multiplyScalar(.8).applyAxisAngle(new T.Vector3(0,1,0),.8).add(actor.group.position))<.001,'garment world transform mismatch');
 actor.setFirst(true);assert(shirt.visible&&!collar.visible);assert.equal(shirt.material.uniforms.uFirst.value,1);
 actor.setFirst(false);assert(collar.visible);assert.equal(shirt.material.uniforms.uFirst.value,0);
 assert(actor.clothing.unequip('collar'));assert(actor.clothing.getEquipped('top'));assert.equal(actor.mesh.material.uniforms.uClothCover.value,1);
 const replacement=actor.clothing.equip('collar.basic');assert.equal(replacement.geometry,otherCollar.geometry);
 assert(actor.clothing.unequip('top'));assert.equal(actor.mesh.material.uniforms.uClothCover.value,0);assert.equal(actor.clothing.getEquipped('collar'),'collar.basic');
 assert.deepEqual(npcCoverage,originalCoverage);
 actor.dispose();assert.equal(other.geometry.attributes.position.count,asset.meta.vertices);npc.dispose();
 delete source.defaultShirts;
 console.log('PASS garment assembly, isolated layered coverage, rigid cuff, shoulder strain and actual IK '+sex);
}

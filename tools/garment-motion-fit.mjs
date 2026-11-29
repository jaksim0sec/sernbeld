// Offline, read-only candidate evaluation; no production write or tolerance relaxation.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const target='src/entities/character/clothing/pants.js';
const dir='test-results/garment-motion-fit';
const hash=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
const readGz=p=>JSON.parse(gunzipSync(readFileSync(p)));
async function probe(){
 const {createStudioGeometry}=await import('../src/entities/character/studio-geometry.js');
 const {createStudioModel}=await import('../src/entities/character/studio-model.js');
 const {normalizeStudioCharacter}=await import('../src/entities/character/appearance.js');
 const {attentionRotations}=await import('../src/entities/character/attention-pose.js');
 const {loadDefaultPants}=await import('../src/entities/character/clothing/pants-source.js');
 const {animatePlayer}=await import('../src/entities/character/avatar-motion.js');
 const T=new Function(readFileSync('src/vendor/three-gltf.part.js','utf8')+';return three_module_exports;')();
 const source=readGz('assets/models/characters/studio-v1.json.gz');
 source.lod=readGz('assets/models/characters/studio-v1.lod.json.gz');
 source.defaultPants=await loadDefaultPants(async url=>new Response(readFileSync(url)));
 // Both reference and candidate use the same uncached binding path.
 const factory=createStudioGeometry(source),rows={},preserved={};
 const v=new T.Vector3(),ray=new T.Ray(),hit=new T.Vector3(),direction=new T.Vector3();
 function section(points,indices,center,axis){
  const slices=[];
  for(let i=0;i<indices.length;i+=3){
   const a=points[indices[i]],b=points[indices[i+1]],c=points[indices[i+2]];
   if(!a||!b||!c)continue;
   const A=v.subVectors(a,center).dot(axis),B=v.subVectors(b,center).dot(axis),C=v.subVectors(c,center).dot(axis);
   if(Math.min(A,B,C)<=0&&Math.max(A,B,C)>=0)slices.push([a,b,c]);
  }
  return slices;
 }
 function outer(triangles,center){
  let radius=0;
  for(const tri of triangles){
   if(ray.intersectTriangle(...tri,false,hit)){
    const d=hit.distanceTo(center);
    if(d<.19)radius=Math.max(radius,d);
   }
  }
  return radius;
 }
 for(const sex of ['male','female']){
  const actor=createStudioModel(T,factory,normalizeStudioCharacter({body:sex}));
  const cloth=actor.clothing.equip('pants.basic-trousers'),b=cloth.userData.garmentBinding,g=actor.mesh.geometry,asset=actor.pantsAsset;
  const index=g.index.array,ci=cloth.geometry.index.array,ji=g.attributes.skinIndex.array,sw=g.attributes.skinWeight.array,skin=g.attributes.aSkin.array;
  const sign=Math.sign(actor.data.bones.find(b=>b.id==='thigh_left').pivot[0]-actor.data.bones.find(b=>b.id==='thigh_right').pivot[0])||1;
  preserved[sex]={rest:hash(b.rest),mask:hash(b.masks.get('main')),source:hash(asset.position),index:hash(ci)};
  const limbs=['left','right'].map(side=>{
   const ids=['thigh_','shin_'].map(prefix=>actor.bones.indexOf(actor.B[prefix+side]));
   const bodyIds=Array.from({length:actor.bodyVertexCount},(_,i)=>{
    let w=0;for(let k=i*4;k<i*4+4;k++)if(ids.includes(ji[k]))w+=sw[k];
    return skin[i]&&w>=128?i:-1;
   }).filter(i=>i>=0);
   const clothIds=Array.from({length:b.rest.length/3},(_,i)=>i).filter(i=>(asset.position[i*3]*sign>=0?'left':'right')===side&&asset.position[i*3+1]<asset.meta.crotch+.055);
   return {side,bodyIds,clothIds};
  });
  function measure(label){
   actor.group.updateMatrixWorld(true);cloth.userData.updateGarmentPose();
   for(const {side,bodyIds,clothIds} of limbs){
    const body=[],pants=[];
    for(const i of bodyIds)body[i]=actor.mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(actor.mesh.matrixWorld);
    for(const i of clothIds)pants[i]=cloth.userData.deformGarmentVertex(i);
    for(const [joint,tip] of [['thigh','shin'],['shin','foot']]){
     const start=actor.B[joint+'_'+side].getWorldPosition(new T.Vector3()),axis=actor.B[tip+'_'+side].getWorldPosition(new T.Vector3()).sub(start);
     const length=axis.length();axis.normalize();
     const x=new T.Vector3(Math.abs(axis.x)<.8?1:0,Math.abs(axis.x)<.8?0:1,0);
     x.addScaledVector(axis,-x.dot(axis)).normalize();const z=new T.Vector3().crossVectors(axis,x);
     for(const t of [.18,.35,.55,.75,.86]){
      const center=start.clone().addScaledVector(axis,t*length);
      const ss=section(body,index,center,axis),cs=section(pants,ci,center,axis);
      for(let k=0;k<24;k++){
       const angle=k*Math.PI/12;
       direction.copy(x).multiplyScalar(Math.cos(angle)).addScaledVector(z,Math.sin(angle));ray.set(center,direction);
       const s=outer(ss,center),c=outer(cs,center);
       if(s&&c)rows[[sex,label,side,joint,t,k].join('/')]=c-s;
      }
     }
    }
   }
  }
  const att=attentionRotations(actor.data.bones);
  for(const [name,r] of Object.entries(att))actor.B[name].quaternion.setFromRotationMatrix(new T.Matrix4().fromArray([r[0],r[1],r[2],0,r[3],r[4],r[5],0,r[6],r[7],r[8],0,0,0,0,1]));
  measure('attention');
  for(const [label,angles] of [
   ['knee-bend',{thigh_left:[64,3],shin_left:[90],thigh_right:[-7,3],shin_right:[24]}],
   ['deep-crouch',{thigh_left:[55,4],shin_left:[85],thigh_right:[55,4],shin_right:[85],waist:[-10,0]}],
   ['wide-step',{thigh_left:[55,22],shin_left:[75],thigh_right:[-15,22],shin_right:[15]}]
  ]){actor.pose(angles);measure(label);}
  const player={vel:{x:0,y:0,z:0},yaw:0,pitch:0,onGround:true,swimming:false};
  for(const [label,speed,grounded,swimming] of [['walk',2.6,true,false],['run',5,true,false],['air',3,false,false],['swim',1.7,false,true]]){
   player.vel.x=speed;player.onGround=grounded;player.swimming=swimming;
   for(let frame=0;frame<60;frame++){
    animatePlayer(actor,1/60,frame/60,player,null,{});
    if([20,30,40,50,59].includes(frame))measure(label+'-'+frame);
   }
  }
  actor.dispose();
 }
 assert(Object.keys(rows).length>1000,'Insufficient radial intersections');
 console.log('MOTION_FIT_JSON '+JSON.stringify({rows,preserved}));
}
function patch(source,amount){
 const a='   weights.fill(0);\n   weights[pelvis]=';
 const b='   if(y<=hem+.014){';
 assert(source.includes(a)&&source.includes(b),'Pants binding policy changed');
 return source.replace(a,'   const native=weights.slice();\n'+a).replace(b,
 '   // Retain native skin influences only within the existing anatomical support.\n'+
 '   let nativeTotal=0;for(let j=0;j<weights.length;j++)if(weights[j]>1e-8)nativeTotal+=native[j];\n'+
 '   if(nativeTotal>1e-8)for(let j=0;j<weights.length;j++)if(weights[j]>1e-8)weights[j]=weights[j]*'+(1-amount)+'+native[j]/nativeTotal*'+amount+';\n'+b);
}
function run(){
 mkdirSync(dir,{recursive:true});
 const original=readFileSync(target,'utf8');
 function sample(){
  const p=spawnSync(process.execPath,[process.argv[1],'--probe'],{encoding:'utf8',maxBuffer:64*1024*1024});
  if(p.status!==0)throw Error(p.stderr+'\n'+p.stdout);
  const line=p.stdout.split('\n').find(l=>l.startsWith('MOTION_FIT_JSON '));
  assert(line,'Missing probe evidence');
  return JSON.parse(line.slice('MOTION_FIT_JSON '.length));
 }
 const depth=g=>Math.max(0,-g-.002);
 const metrics=values=>({count:values.length,penetrating:values.filter(g=>g<-.002).length,worstMM:Math.max(0,...values.map(g=>-g*1000)),meanDepthMM:values.reduce((a,g)=>a+depth(g)*1000,0)/values.length});
 const baseline=sample(),report={baseline:metrics(Object.values(baseline.rows)),candidates:[]};
 writeFileSync(dir+'/baseline.json',JSON.stringify(baseline));
 let best=null;
 try{
  for(const amount of [.25,.5,.75]){
   const candidate=patch(original,amount);writeFileSync(target,candidate);
   const actual=sample();assert.deepEqual(actual.preserved,baseline.preserved,'Reference geometry or masks changed');
   writeFileSync(dir+'/candidate-'+amount+'.json',JSON.stringify(actual));
   const keys=Object.keys(baseline.rows),groups={};
   for(const key of keys)(groups[key.split('/').slice(0,4).join('/')]??=[]).push(key);
   // A candidate cannot win by making penetrated rays disappear, or by
   // sacrificing one body, action, side or joint to improve the average.
   const comparable=keys.every(k=>Number.isFinite(actual.rows[k]));
   const common=keys.filter(k=>Number.isFinite(actual.rows[k]));
   const prev=metrics(common.map(k=>baseline.rows[k])),next=metrics(common.map(k=>actual.rows[k]));
   const regressions=Object.entries(groups).flatMap(([group,ks])=>{
    const matched=ks.filter(k=>Number.isFinite(actual.rows[k]));
    if(matched.length!==ks.length)return [{group,missing:ks.length-matched.length}];
    const a=metrics(ks.map(k=>baseline.rows[k])),b=metrics(ks.map(k=>actual.rows[k]));
    return b.worstMM>a.worstMM+1||b.meanDepthMM>a.meanDepthMM+.25?[{group,baseline:a,candidate:b}]:[];
   });
   const eligible=comparable&&regressions.length===0&&prev.meanDepthMM>0&&next.meanDepthMM<=prev.meanDepthMM*.85&&next.penetrating<=prev.penetrating;
   report.candidates.push({amount,comparable,baseline:prev,candidate:next,regressions,eligible});
   if(eligible&&(!best||next.meanDepthMM<best.metric)){
    const check=spawnSync(process.execPath,['tests/pants-runtime.mjs'],{encoding:'utf8',maxBuffer:16*1024*1024});
    writeFileSync(dir+'/pants-runtime-'+amount+'.log',(check.stdout??'')+(check.stderr??''));
    report.candidates.at(-1).pantsRuntime=check.status===0?'PASS':'FAIL';
    if(check.status===0)best={amount,metric:next.meanDepthMM,candidate};
   }
  }
  if(best){
   writeFileSync(target,best.candidate);
   const diff=spawnSync('git',['diff','--',target],{encoding:'utf8'});
   assert.equal(diff.status,0);
   writeFileSync(dir+'/candidate.patch',diff.stdout);
   report.selected=best.amount;
  }else report.selected=null;
 }finally{writeFileSync(target,original);writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));}
}
if(process.argv.includes('--probe'))await probe();else run();

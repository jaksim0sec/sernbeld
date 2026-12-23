// Compare actual main Player + Studio runtime with the packed WASM host and rig.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createOriginalWorld} from './original-world.mjs';
import factory from '../../native/shared-runtime/build/authority-wasm/authority_preview.mjs';
import {openAuthority} from '../../platform/web/host.mjs';
import {openStudioPreview} from '../../native/shared-runtime/build/authority-preview-web/studio-preview.mjs';
import {decodePoseAction} from '../../native/shared-runtime/build/authority-preview-web/source-pose.mjs';
import {footSoleOffsets,createCharacterRuntime} from '../../src/entities/character/studio-integration.js';
import {createStudioModel} from '../../src/entities/character/studio-model.js';
import {createStudioGeometry} from '../../src/entities/character/studio-geometry.js';
import {loadStudioSource,loadStudioLod} from '../../src/entities/character/studio-source.js';
import {normalizeStudioCharacter} from '../../src/entities/character/appearance.js';
import {surfaceHandTarget} from '../../src/entities/character/avatar-motion.js';
const root=new URL('../../',import.meta.url),dir=new URL('native/shared-runtime/build/authority-content/lab/',root);
const read=p=>readFileSync(new URL(p,root),'utf8');
const T=new Function(read('src/vendor/three-gltf.part.js')+';return three_module_exports;')();
const {Vector3}=T;
globalThis.fetch=async input=>{const u=new URL(input);if(u.protocol!=='file:')throw Error('Unexpected request '+u);return new Response(readFileSync(u));};
globalThis.document={createElement:()=>({style:{},addEventListener(){},querySelector:()=>({})}),body:{append(){}}};
globalThis.addEventListener=()=>{};
const [source,lod]=await Promise.all([loadStudioSource(),loadStudioLod()]);
source.lod=lod;const geometry=createStudioGeometry(source);
const data=JSON.parse(readFileSync(new URL('scene.json',dir),'utf8')),glb=readFileSync(new URL('world.glb',dir)),scene=readFileSync(new URL('scene.txt',dir),'utf8');
const dump={...data,terrain:{x:-90000,z:-90000,cell:90000,nx:3,nz:3,heights:Array(9).fill(0)}};
const world=createOriginalWorld(dump,{authoredTraversal:true});
const game=read('src/gameplay/gameplay.part.js');
const cut=(a,b)=>{const i=game.indexOf(a),j=game.indexOf(b,i);assert(i>=0&&j>i,a);return game.slice(i,j);};
const ramp=new Function(cut('const ramps=[30,45,60]','const wall=')+'return ramps[2];')();
const rock=new Function(cut('const rock={','const rockObject=')+'return rock;')();
const ray=new Vector3(1,.123,.234),triangles=data.faces.filter(f=>f[0]===3).map(f=>{
 const a=new Vector3(...f.slice(3,6).map(x=>x/1000)),b=new Vector3(...f.slice(6,9).map(x=>x/1000)).sub(a),c=new Vector3(...f.slice(9,12).map(x=>x/1000)).sub(a),cross=ray.clone().cross(c);return {a,b,c,cross,den:b.dot(cross)};
});
function insideRock(point){let hits=0;for(const {a,b,c,cross,den} of triangles){if(Math.abs(den)<1e-10)continue;const delta=point.clone().sub(a),u=delta.dot(cross)/den;if(u<0||u>1)continue;const q=delta.cross(b),v=ray.dot(q)/den;if(v>=0&&u+v<=1&&c.dot(q)/den>1e-8)hits++;}return hits%2===1;}
const torso=['pelvis','waist','ribcage','neck','head','upper_arm_left','upper_arm_right'];
const stats=()=>({planted:0,lip:0,wristGap:0,ankleGap:0,lipGap:0,overlaps:0,backwardKick:0,maxRise:0,maxHeight:0,rawRise:0,landed:false,maxArmStep:0,soleOverlap:0,soleSamples:0});
const armNames=['upper_arm_left','forearm_left','upper_arm_right','forearm_right'];
const priorArms=new WeakMap(),soleCache=new WeakMap();
function measurePolish(actor,render,contacts,isRock){
 const arms=armNames.map(id=>actor.B[id].quaternion.clone()),prior=priorArms.get(actor);
 if(render&&prior?.active)contacts.maxArmStep=Math.max(contacts.maxArmStep,...arms.map((q,i)=>q.angleTo(prior.arms[i])));
 priorArms.set(actor,{arms,active:!!render});
 if(!isRock||render?.action.kind!=='mantle'||render.t<=.64)return;
 let offsets=soleCache.get(actor);
 if(!offsets){offsets=Object.fromEntries(['left','right'].map(side=>[side,footSoleOffsets(T,actor,side)]));soleCache.set(actor,offsets);}
 for(const side of ['left','right'])for(const offset of offsets[side]){
  contacts.soleSamples++;
  if(insideRock(actor.B['foot_'+side].localToWorld(offset.clone())))contacts.soleOverlap++;
 }
}
function measure(actor,render,contacts,isRock){
 measurePolish(actor,render,contacts,isRock);
 if(!render)return;
 const {action,t}=render,climbing=action.kind==='climb',mantling=action.kind==='mantle'&&t>=.25&&t<=.59;
 if(isRock){
  for(const joint of torso)if(insideRock(actor.B[joint].getWorldPosition(new Vector3())))contacts.overlaps++;
  if(action.kind==='mantle')for(const side of ['left','right']){const hip=actor.B['thigh_'+side].getWorldPosition(new Vector3()),ankle=actor.B['foot_'+side].getWorldPosition(new Vector3()).sub(hip);if(ankle.x*action.surface.nx+ankle.z*action.surface.nz>.08)contacts.backwardKick=Math.max(contacts.backwardKick,ankle.y);}
 }
 if(!climbing&&!mantling)return;
 for(const [i,side] of ['left','right'].entries()){
  const hand=action.hands[i],foot=action.feet?.[i];
  if(mantling||i!==action.moving||t>=.56){
   assert(hand,'missing committed hand');
   const finger=mantling?new Vector3(-action.surface.nx,0,-action.surface.nz):new Vector3(0,1,0).addScaledVector(hand.normal,-hand.normal.y).normalize();
   const palm=hand.point.clone().addScaledVector(hand.normal,mantling?.029:.018);if(mantling)palm.addScaledVector(finger,.014);
   const {wrist}=surfaceHandTarget(T,actor,side,palm,hand.normal,finger);
   const gap=wrist.distanceTo(actor.B['hand_'+side].getWorldPosition(new Vector3()));
   if(mantling){contacts.lip++;contacts.lipGap=Math.max(contacts.lipGap,gap);}else{contacts.planted++;contacts.wristGap=Math.max(contacts.wristGap,gap);}
  }
  if(climbing&&(i===action.moving||t>=.95)){
   assert(foot,'missing committed foot');
   const finger=new Vector3(0,1,0).addScaledVector(foot.normal,-foot.normal.y).normalize();
   const ankle=foot.point.clone().addScaledVector(foot.normal,.115).addScaledVector(finger,-.026);
   contacts.ankleGap=Math.max(contacts.ankleGap,ankle.distanceTo(actor.B['foot_'+side].getWorldPosition(new Vector3())));
  }
 }
}
const cases=[...[-1,1].map(side=>({name:'ramp-side-'+side,x:ramp.x+side*(ramp.width/2+.7),z:ramp.z-ramp.run*.6,side,top:6,n:930})),{name:'ramp-front',x:ramp.x,z:ramp.z+1.2,dx:0,dz:1,top:6,n:650},{name:'curve',x:30.8,z:.45,dx:1,dz:0,top:4.6,n:500},...Array.from({length:8},(_,i)=>{const a=(90-i*45)*Math.PI/180;return {name:'rock-'+i*45,x:rock.x+Math.sin(a)*5,z:rock.z+Math.cos(a)*5,dx:Math.round(-Math.sin(a)*1000)/1000,dz:Math.round(Math.cos(a)*1000)/1000,top:1.7,n:550,rock:true};}),{name:'stairs',x:-12,z:10.7,dx:0,dz:-1,top:2.64,n:340,stairs:true}];
const failures=[],polish=new Map(),reachTrial=!process.argv.includes('--reach-baseline');
const baseline=reachTrial&&process.env.SB_RIG_BASELINE?new Map(readFileSync(process.env.SB_RIG_BASELINE,'utf8').split('\n').filter(s=>s.startsWith('SOURCE_RIG_RESULT ')).map(s=>{const r=JSON.parse(s.slice('SOURCE_RIG_RESULT '.length));return [r.body+'/'+r.name,r];})):null;
if(baseline)assert.equal(baseline.size,26);
for(const body of ['male','female'])for(const c of cases){
 const p=world.player(Math.round(c.x*1000)/1000,null,Math.round(c.z*1000)/1000);
 const lines=scene.trimEnd().split('\n'),spawn=1+data.boxes.length+3+data.water.length;
 // SBSCENE16 spawn row: x z patchCount bounded (fixture.cpp terrain block).
 const spawnRow=lines[spawn].split(' ');
 assert.equal(spawnRow.length,4,'spawn row');
 assert.equal(+spawnRow[2],data.patches.length,'spawn row patch count');
 lines[spawn]=[Math.round(p.pos.x*1000),Math.round(p.pos.z*1000),data.patches.length,spawnRow[3]].join(' ');
 const host=await openAuthority(factory,lines.join('\n')+'\n',glb,{secret:[91,0]});
 const preview=await openStudioPreview(T,new T.Scene(),host,{profile:normalizeStudioCharacter({body}),reachTrial});
 const main=createCharacterRuntime({T,scene:new T.Scene(),camera:new T.PerspectiveCamera(),player:p,Save:{data:{character:{body},settings:{view:'third'}},write(){}},getEquipped:()=>null,makeCharacter:profile=>createStudioModel(T,geometry,profile,{clothing:true}),attackPose:()=>null,runSpeed:7.5,groundSurface:(x,z,y)=>{const h=world.env.playerFloor(x,z,y+.48,0);return Number.isFinite(h)?h:null;}});
 const authorityHash=createHash('sha256');const a=stats(),b=stats();let old=host.state(),prevAY=null,prevBY=null,prevRaw=old[1],first=null,latch=false,jumped=false;
 try{
  for(let i=0;i<c.n;i++){
   const lateral=c.side&&latch&&p.pos.z>=ramp.z-ramp.run-.32;
   const jump=!!(c.side&&!jumped&&!lateral&&p.traversal?.kind==='climb'&&p.pos.y>=ramp.height-1.53);
   jumped||=jump;
   const dx=c.side?(lateral?0:-c.side):c.dx,dz=c.side?(lateral?1:0):c.dz;
   p.advance(1/60,world.input(dx,dz,false,jump),[]);
   latch||=!!p.traversal;
   main.update(1/60,i/60,{});
   const now=host.step(dx,dz,false,jump);authorityHash.update(JSON.stringify(now));
   preview.update(now,1/60,null,null,old,0);
   const act=decodePoseAction(T,host.poseAction());
   if(act)act.t=Math.max(0,act.t-1/(60*act.duration));
   measure(main.actor,p.renderTraversal,a,c.rock);measure(preview.actor,act?{action:act,t:act.t}:null,b,c.rock);
   const ay=main.actor.group.position.y,by=preview.actor.group.position.y;
   a.maxHeight=Math.max(a.maxHeight,p.pos.y);b.maxHeight=Math.max(b.maxHeight,now[1]);
   if(prevAY!==null){a.maxRise=Math.max(a.maxRise,Math.abs(ay-prevAY));b.maxRise=Math.max(b.maxRise,Math.abs(by-prevBY));}
   b.rawRise=Math.max(b.rawRise,Math.abs(now[1]-prevRaw));prevAY=ay;prevBY=by;prevRaw=now[1];
   a.landed||=p.onGround&&p.pos.y>=c.top-.003;b.landed||=!!now[8]&&now[1]>=c.top-.003;
   const err=Math.hypot(...p.pos.toArray().map((x,k)=>x-now[k]));
   if(!first&&err>.002)first={tick:i,err,main:p.pos.toArray(),wasm:now.slice(0,3),mainAction:p.traversal?.kind,wasmAction:act?.kind};
   old=now;
   if(a.landed&&b.landed)break;
  }
  const row={body,name:c.name,main:a,wasm:b,first,jumped,trialMaxShift:preview.diagnostics.trialMaxShift??0,authorityHash:authorityHash.digest('hex')};
  console.log('SOURCE_RIG_RESULT '+JSON.stringify(row));
  // Preserve the historical main contact thresholds, and reject vacuous passes.
  const bad=!a.landed||!b.landed||first||(c.stairs?(b.rawRise<.20||b.maxRise>=b.rawRise*.65):c.side?(!b.planted||!b.lip||Math.max(b.wristGap,b.ankleGap,b.lipGap)>.03):c.rock?(b.overlaps||b.backwardKick>.12||c.name==='rock-0'&&(!b.planted||Math.max(b.wristGap,b.ankleGap)>.03)):false);
  if(bad)failures.push(row);
  assert(row.trialMaxShift<=(reachTrial?.04:0)+1e-8);
  if(baseline){const previousRow=baseline.get(body+'/'+c.name);assert.equal(row.authorityHash,previousRow.authorityHash,'Presentation changed authoritative route');const prior=previousRow.wasm;for(const key of ['wristGap','ankleGap','lipGap','overlaps','backwardKick','maxRise','maxArmStep','soleOverlap'])if(b[key]>prior[key]+1e-5)failures.push({trialRegression:key,before:prior[key],after:b[key],body,name:c.name});}
  // Compare the intentionally adjusted free-hand swing and unguarded
  // mantle arc to the independent source rig. Do not weaken existing gates.
  if(c.name==='curve'){
   // The game's own peak is 0.826 whatever the body; the source rig's varies with it.
   if(!(a.maxArmStep>0&&b.maxArmStep<Math.max(a.maxArmStep,.83)))failures.push({polish:'curve swing peak',...row});
  }
  if(c.rock&&a.soleSamples&&b.soleSamples){
   const v=polish.get(body)??{main:0,wasm:0,mainSamples:0,wasmSamples:0};
   v.main+=a.soleOverlap;v.wasm+=b.soleOverlap;v.mainSamples+=a.soleSamples;v.wasmSamples+=b.soleSamples;polish.set(body,v);
  }
 }finally{main.actor.dispose();preview.actor.dispose();host.close();}
}
for(const body of ['male','female']){
 const v=polish.get(body);
 console.log('SOURCE_RIG_POLISH '+JSON.stringify({body,...v}));
 if(!v||!v.mainSamples||!v.wasmSamples||v.wasm/v.wasmSamples>=v.main/v.mainSamples)failures.push({polish:'rock sole overlap fraction',body,...v});
}
if(!reachTrial){
 // Historical control must reproduce precisely the known inherited failure.
 // It is not a passing product result, and any new control failure is fatal.
 assert.equal(failures.length,1,JSON.stringify(failures));
 const f=failures[0];assert.equal(f.body,'female');assert.equal(f.name,'rock-0');
 assert(Math.abs(f.wasm.wristGap-.047391865082206795)<1e-6);
 assert(f.wasm.landed&&!f.first&&!f.wasm.overlaps&&f.wasm.ankleGap<=.03);
 console.log('EXPECTED_HISTORICAL_CONTROL_FAILURE wrist 47.392 mm; current product gate remains 30 mm');
}else assert.equal(failures.length,0,JSON.stringify(failures));
if(reachTrial)console.log('PASS original and packed source rig / ramp side top-out / boulder / actual stair root continuity');

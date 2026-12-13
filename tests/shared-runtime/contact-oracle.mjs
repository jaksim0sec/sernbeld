import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {selectCombatTarget,DODGE,dodgeSpeed,approachDistance} from '../../src/core/combat-control.js';
import {serneldRanks} from '../../src/core/serneld-content.js';
import {createCombatResolver,createCombatHealth} from '../../src/core/combat-resolver.js';
import {motionContactActive} from '../../src/core/combat-actions.js';
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const resolver=read('src/core/combat-resolver.js'),a=resolver.indexOf('const valid=p=>'),b=resolver.indexOf('// Compatibility adapter:',a);
assert(a>=0&&b>a);
const {capsule,capsuleEntry,areaContact}=new Function(resolver.slice(a,b)+';return {capsule,capsuleEntry,areaContact};')();
assert.equal(serneldRanks.low.radius,.23);
assert(/height:\s*1\.5,/.test(read('src/world/region.part.js'))&&/radius:\s*0\.35,/.test(read('src/world/region.part.js'))&&/body:\s*1\.72,/.test(read('src/world/region.part.js')));
const vec=(x,y,z)=>({x,y,z}),v=p=>[p.x,p.y,p.z],body=(id,x,y,z,height,radius)=>({id,x,y,z,height,radius}),bv=b=>[b.id,...v(b),b.height,b.radius];
const rows=[];
for(const b of [body(1,0,0,0,1.72,.35),body(2,0,.2,0,1.09816,.23),body(3,.2,-.1,-.3,.4,.35)]){
 for(const from of [vec(-2,.9,0),vec(0,2,0),vec(-2,1.65,0),vec(-2,.5,.6),vec(0,.2,0)])for(const d of [vec(4,0,0),vec(0,-3,0),vec(3,-1,-.5),vec(0,0,0)])for(const padding of [0,.12]){
  const k=capsuleEntry(from,d,capsule(b),padding);rows.push([1,...bv(b),...v(from),...v(d),padding,+(k!==null),...(k===null?[]:[k])]);
 }
 for(const origin of [vec(-1.2,.9,0),vec(-1.4,2,0),vec(.2,-.2,0),vec(0,.9,0)])for(const radius of [.1,1.4])for(const vertical of [0,.4,1.1])for(const direction of [null,vec(1,0,0),vec(-1,0,0)]){
  const minDot=.4,p=areaContact(origin,radius,vertical,capsule(b),direction,minDot);rows.push([2,...bv(b),...v(origin),radius,vertical,+(direction!==null),...v(direction??vec(0,0,0)),minDot,+(p!==null),...(p===null?[]:v(p))]);
 }
}
const candidates=[body(1,1.3,0,0,1.72,.35),body(2,2.1,0,1,1.1,.23),body(3,-1.1,0,0,1.72,.35),body(4,1,4,0,1.72,.35)];
for(const intent of [vec(0,0,0),vec(1,0,0),vec(-1,0,0),vec(0,0,1)])for(const preferId of [null,1,2,3])for(const range of [.5,1.4,4.6]){
 const origin=vec(0,1.32,0),r=selectCombatTarget({candidates,origin,intent,range,halfAngle:75,closeRange:2,preferId});
 rows.push([3,...v(origin),...v(intent),range,75,2,preferId??0,candidates.length,...candidates.flatMap(bv),r?.id??0,...(r?[r.score,r.distance,...v(r.point)]:[])]);
}
// Actual original resolver: multi-target areas preserve registry order and
// use the first visible hurtbox, not the nearest hurtbox of each entity.
const orderedBodies=[body(3,3,0,0,1.72,.35),body(2,2,0,0,1.72,.35),body(2,1.7,0,0,1.72,.35)];
for(const [bodies,wallLimit] of [
 [orderedBodies,10],
 [orderedBodies,1],
 [[body(3,4,0,0,1.72,.35),body(2,1,0,0,1.72,.35),body(3,1.5,0,0,1.72,.35)],2],
 [[body(3,2,0,0,1.72,0),body(2,1,0,0,1.72,.35),body(3,1.5,0,0,1.72,.35)],10],
]){
 const ids=[...new Set(bodies.map(b=>b.id))],entities=[{id:99,region:'fixture'},...ids.map(id=>({id,region:'fixture'}))];
 const caps=new Map(entities.map(e=>[e.id,{...createCombatHealth(),team:e.id===99?'player':'opponent',hurtboxes:()=>bodies.filter(b=>b.id===e.id)}]));
 const registry={get:id=>entities.find(e=>e.id===id),list:()=>entities,getCapability:(id,key)=>key==='combat'?caps.get(id):key==='stats'?caps.get(id)?.stats:undefined};
 const hits=[],source=createCombatResolver({registry,worldRay:(_o,_d,n)=>Math.min(n,wallLimit),onHit:h=>hits.push(h)});
 const origin=vec(0,.85,0),radius=4,vertical=1.1;
 const cast=source.begin({sourceId:99,damage:1,multiple:true});
 assert(cast);source.area(cast,origin,radius,{vertical});
 if(bodies===orderedBodies&&wallLimit===10){assert.deepEqual(hits.map(h=>h.targetId),[3,2]);assert(Math.abs(hits[1].point.x-1.65)<1e-8);}
 rows.push([4,...v(origin),radius,vertical,wallLimit,bodies.length,...bodies.flatMap(bv),hits.length,...hits.flatMap(h=>[h.targetId,...v(h.point)])]);
}
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/contact-vectors.txt',import.meta.url),rows.length+'\n'+rows.map(r=>r.join(' ')).join('\n')+'\n');
console.log('PASS generated',rows.length,'source contact and targeting vectors');

// Execute the original motion predicate and resolver across the actual
// authored slash window, with a missed first sample and an evading target.
const slash=JSON.parse(read('assets/motions/claude-v1/combat.json')).find(r=>r.id==='claude.combat.slash');
const cut=slash.referencePhases.find(p=>p[3]===1);
const ticks=Math.ceil(slash.duration*60),start=Math.ceil(cut[0]*60),end=Math.ceil(cut[1]*60);
const motionRows=[];
for(let i=1;i<=ticks;i++)motionRows.push([i,+motionContactActive(slash,(i-1)/60,i/60,0)]);
const sourceBody=body(2,1,0,0,1.72,.35),entities=[{id:1,region:'fixture'},{id:2,region:'fixture'}];
let evade=true,near=false;const sourceHealth=createCombatHealth(),targetHealth=createCombatHealth();
const caps=new Map([[1,{...sourceHealth,team:'a'}],[2,{...targetHealth,team:'b',hurtboxes:()=>near?[sourceBody]:[],evading:()=>evade}]]);
const registry={get:id=>entities.find(e=>e.id===id),list:()=>entities,getCapability:(id,key)=>key==='combat'?caps.get(id):key==='stats'?caps.get(id)?.stats:undefined};
const source=createCombatResolver({registry}),cast=source.begin({sourceId:1,damage:1});
assert(cast);const accepted=[];
for(const [i,active] of motionRows){
 near=i>start;evade=i<=start+1;
 const hits=active?source.area(cast,vec(0,.85,0),2):[];
 if(hits.length)accepted.push(i);
}
assert.deepEqual(accepted,[start+2]);
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/slash-window-vectors.txt',import.meta.url),[ticks,start,end,accepted[0],...motionRows.flat()].join(' ')+'\n');
console.log('PASS actual source slash motion window / missed and evaded samples / single contact');

const dodgeRows=[];
for(let i=0;i<Math.ceil(DODGE.duration*60);i++){
 const start=i/60,end=Math.min(DODGE.duration,(i+1)/60);
 dodgeRows.push([60*(end-start)*dodgeSpeed((start+end)/2),+(end<DODGE.evade&&end<DODGE.duration)]);
}
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/dodge-vectors.txt',import.meta.url),[DODGE.distance,DODGE.duration,DODGE.evade,DODGE.stamina,DODGE.buffer,DODGE.cooldown,dodgeRows.length].join(' ')+'\n'+dodgeRows.map(r=>r.join(' ')).join('\n')+'\n');
console.log('PASS original dodge profile and curve export',dodgeRows.length);

// Original authored reaction records, including source policy functions.
// Source module fallback durations are not used to replace the authored clips.
const reactionSource=await import('../../src/entities/character/combat-reaction.js');
const reactionRecords=JSON.parse(readFileSync(new URL('../../assets/motions/claude-v1/reactions.json',import.meta.url),'utf8'));
const reactRows=[];
for(const [i,name] of ['hit','heavy','blast','fatal'].entries()){
 const r=reactionSource.startCombatReaction({reaction:name,origin:{x:1,z:0}},{x:0,z:0},0);
 const records=reactionRecords.filter(x=>x.id.startsWith('claude.reaction.'+(name==='fatal'?'blast':name)+'.')&&x.id.endsWith('.none'));
 assert(records.length&&records.every(x=>x.duration===records[0].duration));
 const duration=name==='fatal'?records[0].referencePhases.find(p=>p[2]==='Down')[1]:records[0].duration;
 const lock=r.launch?duration:r.lock;
 r.maxAge=duration;r.lock=lock;
 const ticks=Math.ceil(duration*60),samples=[];
 for(let t=0;t<ticks;t++){
  const state={...r,age:Math.min(duration,t/60)};
  let delta=0;reactionSource.advanceCombatReaction(state,1/60,(x,z)=>delta+=Math.hypot(x,z),{grounded:true});
  samples.push(delta);
 }
 reactRows.push([i+1,ticks,Math.ceil(lock*60),+reactionSource.interruptsPlayerCast({reaction:name}),r.shove,...samples].join(' '));
}
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/reaction-vectors.txt',import.meta.url),reactRows.length+'\n'+reactRows.join('\n')+'\n');
console.log('PASS original reaction policy and authored clip timing export');

const approachRows=[];
for(const distance of [0,.1,.5,1.1,1.5,2,3,4.4,8])for(const reach of [.8,1.4,2.2]){
 const glide=approachDistance(distance,reach),duration=Math.max(.12,Math.min(.24,.1+glide*.045));
 approachRows.push([distance,reach,glide,duration]);
}
writeFileSync(new URL('../../native/shared-runtime/build/authority-content/approach-vectors.txt',import.meta.url),approachRows.length+'\n'+approachRows.map(r=>r.join(' ')).join('\n')+'\n');
console.log('PASS original approach distance policy vectors',approachRows.length);

import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {compileSkill,validateSkill} from '../../src/core/skill-engine.js';
import {skillFragments,playerMotionDuration,motionRecoveryStart} from '../../src/core/skill-fragments.js';
import {createReferenceSampler} from '../../src/entities/character/claude-motion-reference.js';
const out=new URL('../../native/shared-runtime/build/authority-content/skill-plan-vectors.txt',import.meta.url);
const f=skillFragments.get('thrust');assert.deepEqual(f.timing,{mode:'procedural',start:.3,interval:.45,recovery:.25});assert.equal(f.staminaBase,8);
const cases=[],actor=(control=0,stamina=100,mana=100)=>({physicalControl:control,magicControl:0,stamina,mana,maxMana:100});
const block=(share,repeat,speed,power,slot=0)=>({action:'thrust',share,repeat,speed,power,slot});
function add(a,mana,blocks,last=false,legacy=false){
 const config=legacy?{discipline:'physical',baseAction:'thrust',repeat:blocks[0].repeat,speed:blocks[0].speed,power:blocks[0].power,manaInjection:mana,energyDistribution:last?'last':'even'}:{discipline:'physical',manaInjection:mana,actions:blocks};
 const v=validateSkill(config,a),plan=v.ok?compileSkill(config,a):null;
 const header=[a.stamina,a.mana,a.maxMana,a.physicalControl,mana,+last,blocks.length,+v.ok];
 const input=blocks.flatMap(b=>[b.action==='thrust'?1:999,b.share,b.repeat,b.speed*4,b.power*4,b.slot,0]);
 const tick=t=>Math.ceil(t*60-1e-9);
 const expected=plan?[tick(plan.duration),plan.cost.stamina,plan.cost.mana,plan.steps.length,...plan.steps.flatMap(s=>[tick(s.at),1,s.power*4,blocks[s.actionIndex??0].speed*4,s.mana,0,s.actionIndex??0])]:[];
 cases.push([...header,...input,...expected].join(' '));
}
for(const control of [0,1,2])for(const repeat of [1,2,3])for(const speed of [.75,1,1.25])for(const power of [.75,1,1.25]){
 add(actor(control),7,[block(100,repeat,speed,power)],false,true);
 add(actor(control),7,[block(100,repeat,speed,power)],true,true);
}
for(const shares of [[33,33,34],[0,50,50],[20,30,50],[100,0,0],[1,2,97]])for(const mana of [0,1,7,99])add(actor(2),mana,shares.map((share,i)=>block(share,i+1,[.75,1,1.25][i],[1.25,1,.75][i],i)));
add(actor(0),4,[block(50,1,1,1,0),block(50,1,1,1,1)]);
add(actor(0,1),4,[block(100,1,1,1)]);
add(actor(0,100,3),4,[block(100,1,1,1)]);
add(actor(0),4,[block(99,1,1,1)]);
add(actor(0),4,[block(50,1,1,1,0),block(50,1,1,1,0)]);
add(actor(0),4,[{...block(100,1,1,1),action:'sword.slash'}]);
// Equal decimal remainders can have different JS priorities after division.
for(const shares of [[32,44,24],[24,32,44],[5,45,50],[15,55,30],[1,49,50],[5,85,10]])
 for(let mana=1;mana<=100;mana++)add(actor(),mana,shares.map((share,i)=>block(share,1,1,1,i)));
writeFileSync(out,cases.length+'\n'+cases.join('\n')+'\n');
console.log('PASS generated',cases.length,'original skill compiler conformance cases');

const records=JSON.parse(readFileSync(new URL('../../assets/motions/claude-v1/combat.json',import.meta.url),'utf8'));
const props=readFileSync(new URL('../../src/entities/character/gesture-props.js',import.meta.url),'utf8');
const nova=props.slice(props.indexOf("block('nova',"),props.indexOf("block('nova',")+3500);
assert(nova.includes("t: 0.41")&&nova.includes("radius:1.6+1.4*m")&&props.includes('thunderStrike=.42')&&props.includes('thunderCue=.04')&&props.includes('radius:1.2+m'));
const context={weaponType:'wand',motionRegistry:new Map(records.map(r=>[r.id,r])),canExecute:f=>['wand.nova','wand.thunder','thrust'].includes(f.id)};
const rows=[];
for(const action of ['wand.nova','wand.thunder'])for(const mana of [0,1,9,25,100])for(const speed of [.75,1]){
 const config={discipline:'physical',manaInjection:mana,actions:[{action,share:100,repeat:1,speed,power:1,slot:0}]};
 const validation=validateSkill(config,actor(),context);const id=action==='wand.nova'?2:3;
 const row=[id,mana,speed*4,+validation.ok];
 if(validation.ok){const p=compileSkill(config,actor(),context),release=id===2?.41:.42;
  assert.equal(p.steps[0].at,0);
  row.push(Math.ceil(p.duration*60-1e-9),Math.ceil(release/speed*60-1e-9),p.cost.stamina,p.cost.mana,Math.min(3,.5+mana/25));
 }
 rows.push(row.join(' '));
}
writeFileSync(new URL('authored-area-vectors.txt',out),rows.length+'\n'+rows.join('\n')+'\n');
console.log('PASS source authored area compiler / event vectors',rows.length);

// Execute the original authored warning callback (not a rewritten policy).
const thunder=props.slice(props.indexOf('const thunderCue='),props.indexOf("block('nova',"));
const cue=Number(thunder.match(/thunderCue=([.\d]+)/)[1]),strike=Number(thunder.match(/thunderStrike=([.\d]+)/)[1]);
const warning=thunder.match(/\{ t: thunderCue, fn: (c => \{[\s\S]*?\}) \},/);
assert(warning);
const callback=new Function('VIO','thunderCue','thunderStrike','return '+warning[1])('vio',cue,strike);
const events=[];const center={x:1,y:0,z:2};
const c={m:1.5,at:()=>center,groundTarget:p=>p,warnGround:(area,color,from,to)=>{events.push({area,from,to});return true;}};
callback(c);assert.equal(events.length,1);assert.equal(events[0].area.center,center);assert.equal(events[0].area.radius,2.7);assert.equal(events[0].from,cue);assert.equal(events[0].to,strike);
const cueRows=[];
for(const speed of [.75,1,1.25])for(const repeat of [1,2,3]){
 const config={discipline:'physical',manaInjection:25,actions:[{action:'wand.thunder',share:100,repeat,speed,power:1,slot:0}]};
 const p=compileSkill(config,actor(2),context);assert(p);
 cueRows.push([speed*4,repeat,p.steps.length,...p.steps.flatMap(s=>[Math.ceil((s.at+cue/speed)*60-1e-9),Math.ceil((s.at+strike/speed)*60-1e-9)])].join(' '));
}
writeFileSync(new URL('thunder-cue-vectors.txt',out),cueRows.length+'\n'+cueRows.join('\n')+'\n');
console.log('PASS actual source Thunder warning callback and cue/strike vectors',cueRows.length);

// Evaluate the original Nova area event and makeCtx.at with the original Three implementation.
const T=new Function(readFileSync(new URL('../../src/vendor/three-gltf.part.js',import.meta.url),'utf8')+';return three_module_exports;')();
const V=(x,y,z)=>new T.Vector3(x,y,z);
const eventStart=nova.indexOf('const m = c.m, f = c.at(0, 0.03, 0.1);');
const eventEnd=nova.indexOf('magicCircle(f, UP',eventStart);
assert(eventStart>=0&&eventEnd>eventStart);
const event=new Function('c','V','onCombatQuery',nova.slice(eventStart,eventEnd));
const atLine=props.split('\n').find(s=>s.trim().startsWith('at:(x,y,z)=>'));
assert(atLine);
const atFactory=new Function('V','worldEffects','actorHeading','actorOrigin','castGround','return ('+atLine.trim().slice(3,-1)+')');
const novaRows=[];
for(const [x,y,z,ground] of [[0,0,0,0],[3,4,-2,1],[-5,2,7,-1],[1.5,.75,-2.25,.25]])for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2,.37]){
 const heading=new T.Quaternion().setFromAxisAngle(V(0,1,0),yaw);
 const at=atFactory(V,true,heading,V(x,y,z),ground);
 let hit;event({m:1.5,at},V,q=>{hit=q;});
 assert(hit&&hit.kind==='area'&&Math.abs(hit.radius-3.7)<1e-9);
 const dir=V(0,0,1).applyQuaternion(heading);
 novaRows.push([x,y,z,ground,dir.x,dir.y,dir.z,hit.origin.x,hit.origin.y,hit.origin.z].join(' '));
}
writeFileSync(new URL('nova-anchor-vectors.txt',out),novaRows.length+'\n'+novaRows.join('\n')+'\n');
console.log('PASS actual source Nova event world anchors',novaRows.length);

const rootRows=[];
for(const [id,name] of [[2,'nova'],[3,'thunder']])for(const speed of [3,4,5]){
 const r=records.find(r=>r.id==='claude.combat.'+name),sample=createReferenceSampler(r),end=r.referenceEnd[1],start=sample(0,0).hip[2],recovery=motionRecoveryStart(r);
 const ticks=Math.ceil(playerMotionDuration(r)*240/speed-1e-9);let progress=0;
 for(let i=0;i<=ticks;i++){
  let t=i*speed/240;if(t>recovery)t=recovery+(t-recovery)*1.25;
  if(i)progress=t>=r.duration-1e-9?1:Math.max(progress,Math.min(1,(sample(t).hip[2]-start)/end));
  rootRows.push([id,i,speed,progress*end]);
 }
}
writeFileSync(new URL('authored-root-vectors.txt',out),rootRows.length+'\n'+rootRows.map(r=>r.join(' ')).join('\n')+'\n');
console.log('PASS original authored forward root vectors',rootRows.length);

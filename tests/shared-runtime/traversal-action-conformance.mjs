import {sceneHeader} from '../../content/worlds/scene-header.mjs';
// Actual Player versus integrated authority, including traversal rather
// than ending comparison at its activation. Original source and geometry
// are independent of the candidate implementation.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {writeFileSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createOriginalWorld} from './original-world.mjs';
const [probe,content]=process.argv.slice(2);
const scene=content+'/lab/scene.txt';
const query=cmd=>JSON.parse(execFileSync(probe,[scene],{input:cmd+'\n',encoding:'utf8',maxBuffer:128*1024*1024}));
const dump=query('dump'),w=createOriginalWorld(dump,{authoredTraversal:true});
const cases=[
 {name:'mesh-only mantle',x:32,z:10,dx:0,dz:-1,source:1},
 {name:'rock west',x:21,z:4,dx:1,dz:0,source:3},
 {name:'rock east',x:31,z:4,dx:-1,dz:0,source:3},
 {name:'rock south',x:26,z:9,dx:0,dz:1,source:3},
 {name:'rock north',x:26,z:-1,dx:0,dz:-1,source:3},
];
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const vec=p=>[p.x,p.y,p.z],kind=a=>({mantle:1,latch:2,climb:3,crest:4}[a.kind]);
let referenceRock=0,candidateRock=0,failures=0;
for(const c of cases){
 const p=w.player(c.x,null,c.z),start=vec(p.pos);
 // Keep a directed normal approach through entry/crest, then release input.
 const moves=Array.from({length:360},(_,i)=>[i<300?c.dx:0,i<300?c.dz:0,0,0]);
 const cpp=query(`V ${start.join(' ')} ${+p.onGround} ${moves.length} `+moves.map(a=>a.join(' ')).join(' '));
 let first=null,firstJS=null,firstCPP=null,maxRoot=0,steps=0,crest=0,maxAnchor=0,jsKinds=[],cppKinds=[];
 for(const [i,m] of moves.entries()){
  p.advance(1/60,w.input(m[0],m[1],false,false),[]);
  const a=p.traversal,js=a?.surface.meshId?{kind:kind(a),source:Number(a.surface.meshId.split(':')[1]),to:vec(a.to),holds:[...(a.hands??[]),...(a.feet??[])].map(h=>h?vec(h.point):null)}:null;
  const b=cpp[i].action,err=distance(vec(p.pos),cpp[i].root);
  if(js&&firstJS===null)firstJS=i;
  if(b&&firstCPP===null)firstCPP=i;
  if(js&&jsKinds.at(-1)!==js.kind)jsKinds.push(js.kind);
  if(b&&cppKinds.at(-1)!==b.kind)cppKinds.push(b.kind);
  maxRoot=Math.max(maxRoot,err);
  let same=(!js&&!b)||(js&&b&&js.kind===b.kind&&js.source===b.source&&distance(js.to,b.to)<=.002);
  if(js&&b&&js.kind===b.kind&&js.source===b.source){
    steps++;if(js.kind===4)crest++;
    for(let k=0;k<js.holds.length;k++){
      if(!js.holds[k])continue;
      const e=b.holds[k]?distance(js.holds[k],b.holds[k]):Infinity;
      maxAnchor=Math.max(maxAnchor,e);same&&=e<=.002;
    }
  }
  if(!first&&(!same||err>.002||+p.onGround!==cpp[i].ground))first={tick:i,err,js,cpp:b,rootJS:vec(p.pos),rootCPP:cpp[i].root,groundJS:+p.onGround,groundCPP:cpp[i].ground};
 }
 if(c.source===3){referenceRock+=jsKinds.includes(2);candidateRock+=cppKinds.includes(2);}
 if(first){failures++;console.log('TRAVERSAL_MISMATCH '+JSON.stringify({case:c.name,firstJS,firstCPP,maxRoot,maxAnchor,steps,crest,jsKinds,cppKinds,first}));}
 else console.log('PASS original full traversal '+JSON.stringify({case:c.name,firstJS,firstCPP,maxRoot,maxAnchor,steps,crest,jsKinds,cppKinds,sourceSearch:p.traversalSearchStats??null}));
 if(c.name==='mesh-only mantle'&&(!jsKinds.includes(1)||!cppKinds.includes(1)))failures++;
}
console.log('TRAVERSAL_ACTION_RESULT '+JSON.stringify({cases:cases.length,referenceRock,candidateRock,failures}));
assert(referenceRock>0,'no original automatic rock latch on selected cases');
assert(candidateRock>0,'no integrated automatic rock latch on selected cases');
assert.equal(failures,0,'full source traversal parity remains incomplete');

// Adjacent independently registered wall segments. Traverse sideways across
// the seam with a retained hand/foot, then explicitly release.
{
 const dir=mkdtempSync(join(tmpdir(),'sb-coplanar-')),file=join(dir,'scene.txt'),faces=[];
 for(const [id,z0,z1] of [[1,4,6.4],[2,6.4,9.6]]){
  const add=(a,b,c)=>faces.push([id,1,1,...a,...b,...c].map((x,i)=>i<3?x:Math.round(x*1000)));
  add([.55,0,z0],[.55,0,z1],[.55,6,z0]);add([.55,6,z0],[.55,0,z1],[.55,6,z1]);
  add([.55,6,z0],[.55,6,z1],[4.55,6,z0]);add([4.55,6,z0],[.55,6,z1],[4.55,6,z1]);
 }
 writeFileSync(file,[sceneHeader('d'.repeat(64),64,0),'-20000 -20000 20000 3 3','0 0 0 0 0 0 0 0 0','0','0 6000 0 0',String(faces.length),...faces.map(f=>f.join(' '))].join('\n')+'\n');
 const query=cmd=>JSON.parse(execFileSync(probe,[file],{input:cmd+'\n',encoding:'utf8',maxBuffer:128*1024*1024}));
 const world=createOriginalWorld(query('dump'),{authoredTraversal:true}),p=world.player(.12,null,5.6),start=vec(p.pos);
 const moves=Array.from({length:260},(_,i)=>i<18?[1,0,0,+(i===0)]:i<190?[0,-1,0,0]:i<220?[-1,0,0,0]:[0,0,0,0]);
 const cpp=query(`V ${start.join(' ')} ${+p.onGround} ${moves.length} `+moves.map(a=>a.join(' ')).join(' '));
 let first=null,maxRoot=0,jsSources=[],cppSources=[],jsRelease=false,cppRelease=false,jsCrossed=false,cppCrossed=false;
 for(const [i,m] of moves.entries()){
  p.advance(1/60,world.input(m[0],m[1],false,!!m[3]),[]);
  const a=p.traversal,js=a?.surface.meshId?{kind:kind(a),source:Number(a.surface.meshId.split(':')[1]),to:vec(a.to),holds:[...(a.hands??[]),...(a.feet??[])].map(h=>h?vec(h.point):null)}:null;
  const b=cpp[i].action,err=distance(vec(p.pos),cpp[i].root);maxRoot=Math.max(maxRoot,err);
  if(js&&jsSources.at(-1)!==js.source)jsSources.push(js.source);
  if(b&&cppSources.at(-1)!==b.source)cppSources.push(b.source);
  jsCrossed||=jsSources.includes(1)&&jsSources.includes(2);cppCrossed||=cppSources.includes(1)&&cppSources.includes(2);
  jsRelease||=i>=190&&jsCrossed&&!js;cppRelease||=i>=190&&cppCrossed&&!b;
  const same=(!js&&!b)||(js&&b&&js.kind===b.kind&&js.source===b.source&&distance(js.to,b.to)<=.002&&js.holds.every((h,j)=>!h||(b.holds[j]&&distance(h,b.holds[j])<=.002)));
  if(!first&&(!same||err>.002||+p.onGround!==cpp[i].ground))first={tick:i,err,js,cpp:b,rootJS:vec(p.pos),rootCPP:cpp[i].root,groundJS:+p.onGround,groundCPP:cpp[i].ground};
 }
 console.log('COPLANAR_ACTION_RESULT '+JSON.stringify({jsSources,cppSources,jsCrossed,cppCrossed,jsRelease,cppRelease,maxRoot,first,sourceSearch:p.traversalSearchStats??null}));
 assert(jsCrossed&&cppCrossed&&jsRelease&&cppRelease&&!first,'adjacent mesh source handoff/release parity incomplete');
}

// Preserve the former analytical heightfield case as an explicit independent
// regression fixture. The production motion lab uses actual closed profiles.
{
 const dir=mkdtempSync(join(tmpdir(),'sb-heightfield-')),file=join(dir,'scene.txt');
 writeFileSync(file,[sceneHeader('e'.repeat(64),64,0),'-20000 -20000 20000 3 3','0 0 0 0 0 0 0 0 0','0','6000 -14000 2 0','2500 -19464 9500 -16000 6000 0 1','2500 -23464 9500 -19464 6000 6000 1','0'].join('\n')+'\n');
 const query=cmd=>JSON.parse(execFileSync(probe,[file],{input:cmd+'\n',encoding:'utf8',maxBuffer:128*1024*1024}));
 const w=createOriginalWorld(query('dump'),{authoredTraversal:true});
 const p=w.player(6,null,-14),start=vec(p.pos);
 const moves=Array.from({length:660},(_,i)=>[0,i<540?1:0,0,0]);
 const cpp=query(`V ${start.join(' ')} ${+p.onGround} ${moves.length} `+moves.map(a=>a.join(' ')).join(' '));
 let first=null,maxRoot=0,jsKinds=[],cppKinds=[],firstJS=null,firstCPP=null;
 for(const [i,m] of moves.entries()){
  p.advance(1/60,w.input(m[0],m[1],false,false),[]);
  const a=p.traversal,js=a&&!a.surface.meshId&&!a.surface.box?{kind:kind(a),source:0,to:vec(a.to),holds:[...(a.hands??[]),...(a.feet??[])].map(h=>h?vec(h.point):null)}:null;
  const b=cpp[i].action,err=distance(vec(p.pos),cpp[i].root);maxRoot=Math.max(maxRoot,err);
  if(js){if(firstJS===null)firstJS=i;if(jsKinds.at(-1)!==js.kind)jsKinds.push(js.kind);}
  if(b){if(firstCPP===null)firstCPP=i;if(cppKinds.at(-1)!==b.kind)cppKinds.push(b.kind);}
  const same=(!js&&!b)||(js&&b&&js.kind===b.kind&&b.source===0&&distance(js.to,b.to)<=.002&&js.holds.every((h,j)=>!h||(b.holds[j]&&distance(h,b.holds[j])<=.002)));
  if(!first&&(!same||err>.002||+p.onGround!==cpp[i].ground))first={tick:i,err,js,cpp:b,rootJS:vec(p.pos),rootCPP:cpp[i].root,groundJS:+p.onGround,groundCPP:cpp[i].ground};
 }
 console.log('TERRAIN_ACTION_RESULT '+JSON.stringify({firstJS,firstCPP,jsKinds,cppKinds,maxRoot,first,sourceSearch:p.traversalSearchStats??null}));
 assert(jsKinds.includes(2)&&jsKinds.includes(3)&&cppKinds.includes(2)&&cppKinds.includes(3)&&!first,'authored terrain traversal parity incomplete');
}

// Keep one device command held after an automatic rock latch, then change
// the command and release it. Compare the source's actual sticky direction
// and full action state, not only the final displacement.
{
 const p=w.player(31,null,4),start=vec(p.pos);
 const moves=Array.from({length:260},(_,i)=>i<50?[-1,0,0,0]:i<190?[0,-1,0,0]:i<210?[0,0,0,0]:[1,0,0,0]);
 const cpp=query(`V ${start.join(' ')} ${+p.onGround} ${moves.length} `+moves.map(a=>a.join(' ')).join(' '));
 let first=null,jsHeld=0,cppHeld=0,maxRoot=0,curvedSteps=0,lastNormal=null;
 for(const [i,m] of moves.entries()){
  p.advance(1/60,w.input(m[0],m[1],false,false),[]);
  const a=p.traversal,js=a?.surface.meshId?{kind:kind(a),source:Number(a.surface.meshId.split(':')[1]),to:vec(a.to),holds:[...(a.hands??[]),...(a.feet??[])].map(h=>h?vec(h.point):null)}:null;
  const b=cpp[i].action,err=distance(vec(p.pos),cpp[i].root);maxRoot=Math.max(maxRoot,err);
  const dir=p.climbSide?.direction??0;
  if(dir)jsHeld++;if(cpp[i].lateral)cppHeld++;
  if(dir&&a){const normal=[a.surface.nx,a.surface.nz];if(lastNormal&&Math.hypot(normal[0]-lastNormal[0],normal[1]-lastNormal[1])>1e-5)curvedSteps++;lastNormal=normal;}
  const same=(!js&&!b)||(js&&b&&js.kind===b.kind&&js.source===b.source&&distance(js.to,b.to)<=.002&&js.holds.every((h,j)=>!h||(b.holds[j]&&distance(h,b.holds[j])<=.002)));
  if(!first&&(!same||err>.002||+p.onGround!==cpp[i].ground||dir!==cpp[i].lateral))first={tick:i,err,js,cpp:b,dir,nativeDir:cpp[i].lateral,rootJS:vec(p.pos),rootCPP:cpp[i].root};
 }
 console.log('LATERAL_ACTION_RESULT '+JSON.stringify({jsHeld,cppHeld,curvedSteps,maxRoot,first,sourceSearch:p.traversalSearchStats??null}));
 assert(jsHeld>0&&cppHeld>0&&!first,'original held-lateral traversal parity incomplete');
}

// Original axis-aligned primitive actions and a mixed mesh-to-box seam.
// The synthetic geometry is registered in both engines, with authored policy.
function fullSolidCase(name,boxes,faces,startPos,moves){
 const dir=mkdtempSync(join(tmpdir(),'sb-solid-')),file=join(dir,'scene.txt');
 writeFileSync(file,[sceneHeader('a'.repeat(64),64,boxes.length),...boxes.map(b=>b.join(' ')),'-20000 -20000 20000 3 3','0 0 0 0 0 0 0 0 0','0','0 6000 0 0',String(faces.length),...faces.map(f=>f.join(' '))].join('\n')+'\n');
 const query=cmd=>JSON.parse(execFileSync(probe,[file],{input:cmd+'\n',encoding:'utf8',maxBuffer:128*1024*1024}));
 const world=createOriginalWorld(query('dump'),{authoredTraversal:true}),p=world.player(...startPos),start=vec(p.pos);
 const cpp=query(`V ${start.join(' ')} ${+p.onGround} ${moves.length} `+moves.map(a=>a.join(' ')).join(' '));
 let first=null,maxRoot=0,jsSources=[],cppSources=[],jsKinds=[],cppKinds=[],pullTicks=0;
 for(const [i,m] of moves.entries()){
  p.advance(1/60,world.input(m[0],m[1],!!m[2],!!m[3]),[]);
  const a=p.traversal,b=cpp[i].action;
  let source=a?.surface.meshId?Number(a.surface.meshId.split(':')[1]):a?.surface.box?0x40000000+world.boxes.indexOf(a.surface.box)+1:0;
  if(a?.pull&&!source){const h=a.hands[0].point;const index=boxes.findIndex(q=>h.x>=q[0]/1000-1e-7&&h.x<=q[3]/1000+1e-7&&h.z>=q[2]/1000-1e-7&&h.z<=q[5]/1000+1e-7&&Math.abs(h.y-q[4]/1000)<1e-7);if(index>=0)source=0x40000000+index+1;}
  const js=a?{kind:kind(a),source,to:vec(a.to),holds:[...(a.hands??[]),...(a.feet??[])].map(h=>h?vec(h.point):null)}:null;
  if(a?.pull)pullTicks++;
  if(js&&jsSources.at(-1)!==js.source)jsSources.push(js.source);if(b&&cppSources.at(-1)!==b.source)cppSources.push(b.source);
  if(js&&jsKinds.at(-1)!==js.kind)jsKinds.push(js.kind);if(b&&cppKinds.at(-1)!==b.kind)cppKinds.push(b.kind);
  const err=distance(vec(p.pos),cpp[i].root);maxRoot=Math.max(maxRoot,err);
  const same=(!js&&!b)||(js&&b&&js.kind===b.kind&&js.source===b.source&&distance(js.to,b.to)<=.002&&js.holds.every((h,j)=>!h||(b.holds[j]&&distance(h,b.holds[j])<=.002)));
  if(!first&&(!same||err>.002||+p.onGround!==cpp[i].ground))first={tick:i,err,js,cpp:b,rootJS:vec(p.pos),rootCPP:cpp[i].root,groundJS:+p.onGround,groundCPP:cpp[i].ground};
 }
 const result={name,jsSources,cppSources,jsKinds,cppKinds,pullTicks,maxRoot,first};
 console.log('SOLID_ACTION_RESULT '+JSON.stringify({...result,sourceSearch:p.traversalSearchStats??null}));return result;
}
const fullMoves=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const primitive=fullSolidCase('primitive mantle',[[550,0,4500,1750,650,7500,1]],[],[0,null,6],fullMoves(180,i=>[i<120?1:0,0,0,0]));
const wall=fullSolidCase('primitive wall climb and crest',[[550,0,4500,4550,6000,7500,1]],[],[.12,null,6],fullMoves(660,i=>[i<600?1:0,0,0,+(i===0)]));
const meshFaces=[
 [1,1,1,550,0,4000,550,0,6400,550,6000,4000],
 [1,1,1,550,6000,4000,550,0,6400,550,6000,6400],
 [1,1,1,550,6000,4000,550,6000,6400,4550,6000,4000],
 [1,1,1,4550,6000,4000,550,6000,6400,4550,6000,6400]
];
const mixed=fullSolidCase('mixed mesh-box handoff',[[550,0,6400,4550,6000,9600,1]],meshFaces,[.12,null,5.6],fullMoves(260,i=>i<18?[1,0,0,+(i===0)]:i<190?[0,-1,0,0]:i<220?[-1,0,0,0]:[0,0,0,0]));
assert(primitive.jsKinds.includes(1)&&wall.jsKinds.includes(2)&&wall.jsKinds.includes(3)&&mixed.jsSources.includes(1)&&mixed.jsSources.includes(0x40000001),'insufficient original primitive/mixed coverage');
assert(!primitive.first&&!wall.first&&!mixed.first,'primitive and mixed traversal parity incomplete');

// Explicit grab from below an authored floating slab; no proxy wall.
// Its top is within the original 2.32 m reach and both palms have support.
const overhang=fullSolidCase('floating solid ledge pull',[[550,1800,4000,3200,2100,8000,0]],[],[.12,null,6],fullMoves(220,i=>[i<170?1:0,0,0,+(i===0)]));
assert(overhang.pullTicks>0&&!overhang.first,'original overhead ledge pull parity incomplete');

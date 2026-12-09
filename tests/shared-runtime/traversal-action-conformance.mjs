// Actual Player versus integrated authority, including traversal rather
// than ending comparison at its activation. Original source and geometry
// are independent of the candidate implementation.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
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
 else console.log('PASS original full traversal '+JSON.stringify({case:c.name,firstJS,firstCPP,maxRoot,maxAnchor,steps,crest,jsKinds,cppKinds}));
 if(c.name==='mesh-only mantle'&&(!jsKinds.includes(1)||!cppKinds.includes(1)))failures++;
}
console.log('TRAVERSAL_ACTION_RESULT '+JSON.stringify({cases:cases.length,referenceRock,candidateRock,failures}));
assert(referenceRock>0,'no original automatic rock latch on selected cases');
assert(candidateRock>0,'no integrated automatic rock latch on selected cases');
assert.equal(failures,0,'full source traversal parity remains incomplete');

// Conformance of the shared C++ collision contract against the ORIGINAL
// src/core/world-collision-runtime.js (and the original Player.candidate path)
// on identical authored geometry. Randomized but seeded; every mismatch fails.
// Usage: node tests/shared-runtime/world-collision-conformance.mjs <collision_probe> <content dir> [scene ...]
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createOriginalWorld} from './original-world.mjs';
import {writeCollisionScene} from './collision-scene.mjs';
import {tmpdir} from 'node:os';
const [probe,content,...names]=process.argv.slice(2);
assert(probe&&content,'usage: <collision_probe> <content dir> [scene ...]');
const scenes=names.length?names:['synthetic','lab','starter'];
let seed=Number(process.env.SB_SEED??0x5eed1234)>>>0||1;
const rand=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};
const between=(a,b)=>a+(b-a)*rand();
const run=(scene,lines)=>{
  const options={input:lines.join('\n')+'\n',maxBuffer:1<<28};
  const result=execFileSync(probe,[scene],options).toString();
  if(process.env.SB_BASELINE_PROBE){
    const baseline=execFileSync(process.env.SB_BASELINE_PROBE,[scene],options).toString();
    if(result!==baseline){
      const a=baseline.split('\n'),b=result.split('\n'),i=a.findIndex((v,j)=>v!==b[j]);
      throw Error('ordered native baseline mismatch '+scene+' command '+i+' '+lines[i]+'\nBASE '+a[i]+'\nCAND '+b[i]);
    }
    if(lines[0]!=='dump')console.log('PASS byte-exact ordered native baseline',scene,lines.length);
  }
  return result.trim().split('\n');
};
const close=(a,b,eps=1e-6)=>Math.abs(a-b)<=eps*Math.max(1,Math.abs(a),Math.abs(b));
const summary={};
for(const name of scenes){
  const scene=name==='synthetic'?writeCollisionScene(tmpdir()+'/sb-collision-conformance'):content+'/'+name+'/scene.txt';
  const dump=JSON.parse(run(scene,['dump'])[0]);
  const w=createOriginalWorld(dump),WC=w.WC,mm=v=>v/1000;
  const sourceId=k=>'mesh:'+dump.sources[k][0];
  const cppId=(kind,index)=>kind===1?'box:'+index:kind===2?'source:'+sourceId(index):'face:mesh:'+w.faceKey[index][0]+'/triangle:'+w.faceKey[index][1];
  const jsId=c=>{
    if(c.collider?.type==='box')return 'box:'+w.boxes.indexOf(c.collider);
    if(c.collider?.type==='triangleMesh')return 'source:'+c.collider.collisionId;
    return 'face:'+c.instanceId+'/'+c.featureId;
  };
  const parseList=line=>{const v=line.split(' ').map(Number),n=v[0],out=[];for(let i=0;i<n;i++){const o=1+i*6;out.push({nx:v[o],nz:v[o+1],depth:v[o+2],toi:v[o+3],id:cppId(v[o+4],v[o+5])});}return out;};
  // Anchors: every face centroid and box centre (authored geometry only).
  const anchors=[...dump.faces.map(f=>{const p=f.slice(3).map(mm);return {x:(p[0]+p[3]+p[6])/3,z:(p[2]+p[5]+p[8])/3,lo:Math.min(p[1],p[4],p[7]),hi:Math.max(p[1],p[4],p[7])};}),
    ...dump.boxes.map(([x0,y0,z0,x1,y1,z1])=>({x:mm(x0+x1)/2,z:mm(z0+z1)/2,lo:mm(y0),hi:mm(y1)}))];
  if(!anchors.length)continue;
  const queries=[];
  for(let i=0;i<Number(process.env.SB_QUERIES??4000);i++){
    const a=anchors[Math.floor(rand()*anchors.length)],x=a.x+between(-1.3,1.3),z=a.z+between(-1.3,1.3);
    const y=rand()<.25?Math.max(a.lo,w.terrain(x,z)):between(a.lo-1.6,a.hi+.3);
    const ang=rand()*Math.PI*2,len=rand()<.5?between(.005,.09):between(.09,.4);
    queries.push({x,z,y,dx:Math.cos(ang)*len,dz:Math.sin(ang)*len,from:rand()<.5,grounded:rand()<.6,floor:rand()<.8?y+between(-.05,.5):-Infinity,target:y-between(.001,.6),up:y+between(.001,.6)});
  }
  const lines=[];
  for(const q of queries){
    lines.push(`C ${q.x} ${q.z} ${q.y} ${q.x-q.dx} ${q.z-q.dz} ${+q.from}`);
    lines.push(`S ${q.x} ${q.z} ${q.y} ${q.dx} ${q.dz} ${+q.grounded} ${+Number.isFinite(q.floor)} ${Number.isFinite(q.floor)?q.floor:0}`);
    lines.push(`T ${q.x} ${q.z} ${q.y} ${q.dx} ${q.dz}`);
    lines.push(`D ${q.x} ${q.z} ${q.y} ${q.target}`);
    lines.push(`H ${q.x} ${q.z} ${q.y} ${q.up}`);
    lines.push(`L ${q.x} ${q.z} ${q.y}`);
  }
  const out=run(scene,lines);assert.equal(out.length,lines.length);
  const stats={contacts:0,sweeps:0,static:0,descent:0,ceiling:0,slope:0,nonEmpty:{contacts:0,sweeps:0,static:0,descent:0,ceiling:0,slope:0},interior:0};
  const fail=(kind,q,js,cpp)=>{throw Error(name+' '+kind+' mismatch at '+JSON.stringify(q)+'\nJS  '+JSON.stringify(js)+'\nC++ '+JSON.stringify(cpp));};
  // Multiset match: identity, normal, depth (and toi where consumed).
  const matches=(a,b,toi,depth=true)=>a.id===b.id&&close(a.nx,b.nx)&&close(a.nz,b.nz)&&(!depth||close(a.depth,b.depth,1e-5))&&(!toi||close(a.toi,b.toi,1e-5));
  const sameSet=(kind,q,js,cpp,toi=false,depth=true)=>{
    if(js.length!==cpp.length)fail(kind,q,js,cpp);
    const used=new Array(cpp.length).fill(false);
    for(const a of js){const k=cpp.findIndex((b,i)=>!used[i]&&matches(a,b,toi,depth));if(k<0)fail(kind,q,js,cpp);used[k]=true;}
  };
  queries.forEach((q,i)=>{
    const o=out.slice(i*6,i*6+6);
    // contacts (boxes + meshContacts with optional `from`)
    const js=WC.contacts(q.x,q.z,q.y,[],.35,null,1.72,q.from?{x:q.x-q.dx,z:q.z-q.dz}:null).map(c=>({nx:c.nx,nz:c.nz,depth:c.depth,toi:0,id:jsId(c)}));
    sameSet('contacts',q,js,parseList(o[0]));stats.contacts++;if(js.length)stats.nonEmpty.contacts++;if(js.some(c=>c.id.startsWith('source:')&&c.depth>.35+1e-9))stats.interior++;
    // surfaceBoundarySweep
    const sw=WC.surfaceBoundarySweep(q.x,q.z,q.y,q.dx,q.dz,.35,1.72,{grounded:q.grounded,floor:q.floor}).map(c=>({nx:c.nx,nz:c.nz,depth:c.depth??0,toi:c.toi,id:c.collider?.type==='triangleMesh'?'source:'+c.collider.collisionId:jsId(c)}));
    const cs=parseList(o[1]);
    // Equal-toi coplanar faces of one source are deduplicated by (source, normal)
    // in both; which triangle survives depends on tree order and is not consumed.
    const coarse=c=>({...c,id:c.id.startsWith('face:')?c.id.replace(/\/triangle:\d+$/,''):c.id});
    sw.splice(0,sw.length,...sw.map(coarse));cs.splice(0,cs.length,...cs.map(coarse));
    // depth is not consumed by tryMove for sweep hits; compare identity, normal and toi.
    sameSet('boundarySweep',q,sw,cs,true,false);
    stats.sweeps++;if(sw.length)stats.nonEmpty.sweeps++;
    // staticSweep (registered primitives)
    const st=WC.staticSweep(q.x,q.z,q.y,q.dx,q.dz,null,.35,1.72,[]).map(c=>({nx:c.nx,nz:c.nz,depth:c.depth,toi:c.toi,id:'box:'+w.boxes.indexOf(c.collider)}));
    sameSet('staticSweep',q,st,parseList(o[2]),true);stats.static++;if(st.length)stats.nonEmpty.static++;
    // meshDescent
    const d=WC.meshDescent(q.x,q.z,q.y,q.target,.35),dc=o[3].split(' ').map(Number);
    if(!!d!==!!dc[0]||(d&&!close(d.limitY,dc[1],1e-7)))fail('meshDescent',q,d?.limitY??null,dc);
    stats.descent++;if(d)stats.nonEmpty.descent++;
    // playerCeiling (no roof slabs in these scenes)
    const hit=WC.staticCeiling(q.x,q.z,q.y,q.up,null,.35,1.72),top=hit?Math.min(q.up,(hit.limitY??hit.point[1])-1.72-.002):q.up;
    if(!close(top,Number(o[4]),1e-7))fail('ceiling',q,top,Number(o[4]));
    stats.ceiling++;if(hit)stats.nonEmpty.ceiling++;
    // meshSlope
    const sl=WC.meshSlope(q.x,q.z,q.y,50*Math.PI/180),sc=o[5].split(' ').map(Number);
    const jsSlope=sl===undefined?[0]:sl===null?[1,1]:[1,0,sl.ux,sl.uz,sl.k];
    if(jsSlope[0]!==sc[0]||(sc[0]&&(jsSlope[1]!==sc[1]||(!sc[1]&&![2,3,4].every(k=>close(jsSlope[k],sc[k]))))))fail('meshSlope',q,jsSlope,sc);
    stats.slope++;if(sl!==undefined)stats.nonEmpty.slope++;
  });
  summary[name]=stats;
  console.log('PASS original WorldCollision query conformance',name,JSON.stringify(stats));
}

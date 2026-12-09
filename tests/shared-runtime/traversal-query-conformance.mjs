// Source conformance of the exact mesh traversal entry, signed hold ray
// and mantle-candidate queries; does not assert acceptance by the Player.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {createOriginalWorld} from './original-world.mjs';
import {writeCollisionScene} from './collision-scene.mjs';
const [probe,content]=process.argv.slice(2);
assert(probe&&content,'usage: <collision_probe> <content dir>');
let seed=0x5e12cafe;
const rand=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};
const run=(scene,commands)=>execFileSync(probe,[scene],{input:commands.join('\n')+'\n',encoding:'utf8',maxBuffer:128*1024*1024}).trim().split('\n').map(s=>JSON.parse(s));
const near=(a,b,eps=1e-6)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=eps*Math.max(1,Math.abs(a),Math.abs(b));
const vec=(a,b,eps=1e-6)=>a.length===b.length&&a.every((v,i)=>near(v,b[i],eps));
const point=(a,b)=>vec(a.point,b.point)&&vec(a.normal,b.normal);
const asPoint=p=>({point:[p.x,p.y,p.z],normal:p.normal});
let total={entries:0,entryHits:0,holds:0,holdHits:0,mantles:0};
let samples={full:0,lazy:0,positive:0};
for(const name of ['synthetic','lab','starter']){
 const scene=name==='synthetic'?writeCollisionScene(tmpdir()+'/sb-traversal-query'):content+'/'+name+'/scene.txt';
 const [dump]=run(scene,['dump']),w=createOriginalWorld(dump),WC=w.WC;
 const faces=dump.faces.map(([source,support,traverse,...raw])=>{
  const p=[raw.slice(0,3),raw.slice(3,6),raw.slice(6,9)].map(a=>a.map(v=>v/1000));
  const u=p[1].map((v,i)=>v-p[0][i]),v=p[2].map((v,i)=>v-p[0][i]);
  const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n);
  const normal=n.map(v=>v/l);
  return {source,support,traverse,p,normal};
 });
 const sides=faces.filter(f=>Math.hypot(f.normal[0],f.normal[2])>.25);
 const traversable=sides.filter(f=>f.support&&f.traverse);
 assert(sides.length&&traversable.length,name+' missing traversal geometry');
 const commands=[],checks=[],stats={entries:0,entryHits:0,holds:0,holdHits:0,mantles:0};
 const count=600;
 for(let i=0;i<count;i++){
  const pool=i%3===0?sides:traversable,f=pool[Math.floor(rand()*pool.length)];
  const [a,b,c]=f.p,u=rand(),v=rand()*(1-u),p=a.map((x,k)=>x+(b[k]-x)*u+(c[k]-x)*v);
  const hn=Math.hypot(f.normal[0],f.normal[2]),nx=f.normal[0]/hn,nz=f.normal[2]/hn;
  const angle=(rand()-.5)*.9,dx=-nx*Math.cos(angle)+nz*Math.sin(angle),dz=-nz*Math.cos(angle)-nx*Math.sin(angle);
  const dist=.3+rand()*.35,x=p[0]-dx*dist,z=p[2]-dz*dist,y=p[1]-.18-rand()*.5;
  const lo=-.65,hi=1.55,id='mesh:'+f.source,rec=WC.get(id);
  commands.push(`K ${f.source} ${x} ${z} ${p[1]} ${dx} ${dz} ${lo} ${hi}`);
  checks.push(native=>{
   const js=WC.meshClimbFace(id,rec.revision,x,z,p[1],dx,dz,lo,hi);
   stats.holds++;if(js)stats.holdHits++;
   assert((!js&&!native)||(js&&native&&point(js,native)&&near(js.along,native.along)&&near(js.grade,native.grade)),JSON.stringify({name,kind:'hold',i,source:f.source,x,z,y:p[1],dx,dz,js,native}));
  });
  const opt={radius:.35,height:1.72,reach:.19,alignment:i%2?.40:.65,step:i%2?.20:.486};
  commands.push(`E ${x} ${z} ${y} ${dx} ${dz} ${opt.radius} ${opt.height} ${opt.reach} ${opt.alignment} ${opt.step}`);
  checks.push(native=>{
   const js=WC.meshTraversalEntries(x,z,y,dx,dz,opt).map(e=>({source:Number(e.id.split(':')[1]),toi:e.toi,normal:e.normal,mantles:[...(e.mantles?.()??[])].map(p=>({nx:p.nx,nz:p.nz,over:p.over,stand:asPoint(p.stand),hands:p.hands.map(asPoint)}))}));
   stats.entries++;if(js.length)stats.entryHits++;stats.mantles+=js.reduce((n,e)=>n+e.mantles.length,0);
   const same=js.length===native.length&&js.every((a,j)=>{
    const b=native[j];
    return a.source===b.source&&near(a.toi,b.toi,1e-5)&&vec(a.normal,b.normal)&&a.mantles.length===b.mantles.length&&a.mantles.every((p,k)=>{
     const q=b.mantles[k];return near(p.nx,q.nx)&&near(p.nz,q.nz)&&near(p.over,q.over)&&point(p.stand,q.stand)&&p.hands.every((h,i)=>point(h,q.hands[i]));
    });
   });
   assert(same,JSON.stringify({name,kind:'entry',i,x,z,y,dx,dz,opt,js,native}));
  });
 }
 const lazyCommands=commands.filter(s=>s.startsWith('E ')).map(s=>'M '+s.slice(2));
 for(const r of run(scene,lazyCommands)){assert(r.equal&&r.lazy<=r.full,'lazy candidate changes first offer');samples.full+=r.full;samples.lazy+=r.lazy;samples.positive+=r.positive;}
 const out=run(scene,commands);assert.equal(out.length,checks.length);
 out.forEach((v,i)=>checks[i](v));
 for(const k of Object.keys(total))total[k]+=stats[k];
 console.log('PASS original traversal queries',name,JSON.stringify(stats));
}
assert(total.entryHits>0&&total.holdHits>0&&total.mantles>0,'insufficient positive traversal cases');
console.log('PASS original traversal query coverage',JSON.stringify(total));
assert(samples.positive>0&&samples.lazy<samples.full,'no measured lazy sampling reduction');
console.log('LAZY_MANTLE_RESULT '+JSON.stringify(samples));

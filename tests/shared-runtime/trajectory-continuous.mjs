// Counterfactual native precision experiment. The production gate stays at
// 2 mm. Use the same solver, geometry, input and spawn; selectively bypass
// the fixed-point tick boundary only inside the native diagnostic probe.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {createOriginalWorld} from './original-world.mjs';
import {writeCollisionScene} from './collision-scene.mjs';
import {trajectoryRoutes} from './trajectory-routes.mjs';
const [probe,content]=process.argv.slice(2);
assert(probe&&content,'usage: <collision_probe> <content dir>');
const modes=[0,1,2,3],tol=.002,h=1/60;
const labels=['fixed','raw-position','raw-velocity','raw-both'];
const stats=Object.fromEntries(labels.map(k=>[k,{routes:0,ticks:0,failures:0,maxError:0,worst:null,firstFailure:null,traversalStops:0}]));
const run=(scene,lines)=>execFileSync(probe,[scene],{input:lines.join('\n')+'\n',encoding:'utf8',maxBuffer:128*1024*1024}).trim().split('\n');
for(const initial of [0x51a7e,0x5eed1234,0x9e3779b9]){
 let seed=initial;const rand=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};
 for(const name of ['synthetic','lab','starter']){
  const scene=name==='synthetic'?writeCollisionScene(tmpdir()+'/sb-native-continuous'):content+'/'+name+'/scene.txt';
  const dump=JSON.parse(run(scene,['dump'])[0]),w=createOriginalWorld(dump),routes=trajectoryRoutes(dump,rand,60);
  const starts=routes.map(r=>w.player(r.sx,null,r.sz));
  const lines=modes.flatMap(mask=>routes.map((r,k)=>{const p=starts[k];return `U ${mask} ${p.pos.x} ${p.pos.y} ${p.pos.z} ${r.moves.length} `+r.moves.map(m=>m.join(' ')).join(' ');}));
  const out=run(scene,lines);assert.equal(out.length,lines.length);
  const sceneStats=Object.fromEntries(labels.map(k=>[k,{failures:0,ticks:0,maxError:0}]));
  for(const [k,r] of routes.entries()){
   const p=starts[k],baseline=[];
   for(const m of r.moves){
    p.advance(h,w.input(m[0],m[1],!!m[2],!!m[3]),[]);
    baseline.push([p.pos.x,p.pos.y,p.pos.z,p.vel.x,p.vel.y,p.vel.z,+p.onGround,+p.swimming,+!!p.slide,p.traversal?1:0]);
    if(p.traversal)break;
   }
   for(const mask of modes){
    const label=labels[mask],s=stats[label],ss=sceneStats[label],v=out[mask*routes.length+k].split(' ').map(Number);
    assert(v.length%10===0&&v.every(Number.isFinite),'invalid native trace');s.routes++;
    let first=null,routeMax=0;
    for(let i=0;i<baseline.length;i++){
     const a=baseline[i],b=v.slice(i*10,i*10+10);
     assert.equal(b.length,10,'native stopped without traversal marker');
     if(a[9]||b[9]){s.traversalStops++;break;}
     const err=Math.hypot(...a.slice(0,3).map((x,j)=>x-b[j]));
     s.ticks++;ss.ticks++;routeMax=Math.max(routeMax,err);ss.maxError=Math.max(ss.maxError,err);
     if(err>s.maxError){s.maxError=err;s.worst={seed:initial,scene:name,route:k,tick:i,error:err};}
     if(!first&&(err>tol||[6,7,8].some(j=>a[j]!==b[j]))){
       first={seed:initial,scene:name,route:k,tick:i,error:err,original:a,native:b};s.failures++;ss.failures++;s.firstFailure??=first;
     }
    }
    if(first)console.log('CONTINUOUS_FAILURE '+JSON.stringify({mode:label,maxError:routeMax,...first}));
   }
  }
  console.log('CONTINUOUS_SCENE '+JSON.stringify({seed:initial,scene:name,stats:sceneStats}));
 }
}
assert(labels.every(k=>stats[k].routes===540&&stats[k].ticks>0),'incomplete continuous experiment');
assert(stats.fixed.failures>=3,'fixed boundary baseline did not reproduce');
console.log('CONTINUOUS_RESULT '+JSON.stringify({tolerance:tol,passing:labels.filter(k=>!stats[k].failures),stats}));

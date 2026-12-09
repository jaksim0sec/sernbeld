// Trajectory conformance: the ORIGINAL Player (gameplay.part.js, extracted
// unmodified) with the ORIGINAL WorldCollision bridge versus the shared C++
// locomotion on identical geometry and inputs. Compared tick by tick until
// either side starts a traversal action (mantle/latch/climb), whose planner
// is reported separately and is not claimed here.
// Usage: node tests/shared-runtime/locomotion-conformance.mjs <collision_probe> <content dir> [scene ...]
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {createOriginalWorld} from './original-world.mjs';
import {writeCollisionScene} from './collision-scene.mjs';
const [probe,content,...names]=process.argv.slice(2);
assert(probe&&content,'usage: <collision_probe> <content dir> [scene ...]');
const scenes=names.length?names:['synthetic','lab','starter'];
const TOL=Number(process.env.SB_TOL??2e-3);
let seed=Number(process.env.SB_SEED??0x51a7e)>>>0||1;
const rand=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};
const run=(scene,lines)=>execFileSync(probe,[scene],{input:lines.join('\n')+'\n',maxBuffer:1<<28}).toString().trim().split('\n');
let failures=0;
for(const name of scenes){
  const scene=name==='synthetic'?writeCollisionScene(tmpdir()+'/sb-collision-conformance'):content+'/'+name+'/scene.txt';
  const dump=JSON.parse(run(scene,['dump'])[0]);const mm=v=>v/1000;
  const anchors=[...dump.faces.map(f=>{const p=f.slice(3).map(mm);return [(p[0]+p[3]+p[6])/3,(p[2]+p[5]+p[8])/3];}),...dump.boxes.map(b=>[mm(b[0]+b[3])/2,mm(b[2]+b[5])/2])];
  const routes=[];
  const count=Number(process.env.SB_ROUTES??60);
  for(let r=0;r<count;r++){
    const [ax,az]=anchors[Math.floor(rand()*anchors.length)];
    // Start 2.5-5 m away on open ground, push towards (and past) the geometry.
    let sx,sz,tries=0;
    do{const a=rand()*Math.PI*2,d=2.5+rand()*2.5;sx=ax+Math.cos(a)*d;sz=az+Math.sin(a)*d;tries++;}while(tries<20&&false);
    const dx=ax-sx,dz=az-sz,l=Math.hypot(dx,dz),moves=[];
    const skew=(rand()-.5)*1.2,run=rand()<.5,jumpAt=rand()<.25?Math.floor(rand()*90):-1;
    for(let i=0;i<150;i++){
      // World direction -> original input axes (yaw 0): x=dx, y=-dz.
      const turn=i>75?skew:skew*.3,c=Math.cos(turn),s=Math.sin(turn),wx=(dx*c-dz*s)/l,wz=(dx*s+dz*c)/l;
      // The shared Move contract carries integer 1/1000 stick units; feed both sides the same values.
      moves.push([Math.round(wx*1000)/1000,Math.round(-wz*1000)/1000,run?1:0,i===jumpAt?1:0]);
    }
    routes.push({sx,sz,moves});
  }
  const w=createOriginalWorld(dump);
  const lines=[],starts=[];
  for(const r of routes){
    const p=w.player(r.sx,null,r.sz);starts.push(p);
    lines.push(`R ${p.pos.x} ${p.pos.y} ${p.pos.z} ${r.moves.length} `+r.moves.map(m=>m.join(' ')).join(' '));
  }
  const out=run(scene,lines);
  let compared=0,ticks=0,maxErr=0,stopped=0,blocked=0;
  routes.forEach((r,k)=>{
    const p=starts[k],cpp=out[k].split(' ').map(Number);let wasBlocked=false;
    for(let i=0;i<r.moves.length;i++){
      const [x,y,run,jump]=r.moves[i];
      const before=[p.pos.x,p.pos.z];
      p.advance(1/60,w.input(x,y,!!run,!!jump),[]);
      const o=i*7,c=cpp.slice(o,o+7);
      if(p.traversal||c[6]){stopped++;break;}
      const err=Math.hypot(p.pos.x-c[0],p.pos.y-c[1],p.pos.z-c[2]);
      if(process.env.SB_TRACE===name+':'+k)console.log(i,[p.pos.x,p.pos.y,p.pos.z].map(v=>v.toFixed(6)).join(' '),'|',c.slice(0,3).map(v=>v.toFixed(6)).join(' '),'move',r.moves[i].map(v=>+v.toFixed(3)).join(' '),'vel',p.vel.x.toFixed(3),p.vel.z.toFixed(3));
      maxErr=Math.max(maxErr,err);ticks++;
      if(Math.hypot(p.pos.x-before[0],p.pos.z-before[1])<2.6/60*.5&&Math.hypot(x,y)>.5)wasBlocked=true;
      if(err>TOL||!!p.onGround!==!!c[3]||!!p.swimming!==!!c[4]||!!p.slide!==!!c[5]){
        failures++;
        console.log('MISMATCH',name,'route',k,'tick',i,'orig',[p.pos.x,p.pos.y,p.pos.z,+p.onGround,+p.swimming,+!!p.slide],'c++',c.slice(0,6),'err',err);
        break;
      }
    }
    if(wasBlocked)blocked++;compared++;
  });
  console.log((failures?'CHECK':'PASS')+' original Player trajectory conformance',name,JSON.stringify({routes:compared,ticks,blockedRoutes:blocked,traversalStops:stopped,maxPositionError:maxErr}));
}
if(failures)process.exitCode=1;

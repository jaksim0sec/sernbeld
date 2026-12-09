// Compare unchanged source Player against source-only fixed-point commits.
// No production state or tolerance change; only select candidates with evidence.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {createOriginalWorld} from './original-world.mjs';
import {writeCollisionScene} from './collision-scene.mjs';
import {trajectoryRoutes} from './trajectory-routes.mjs';
import {commit} from './trajectory-quantization.mjs';
const [probe,content]=process.argv.slice(2);
assert(probe&&content,'usage: <collision_probe> <content dir>');
const scales=[1e6,1e7,1e8,1e9,1e10,1e11,1e12],tol=.002,h=1/60;
const seeds=[0x51a7e,0x5eed1234,0x9e3779b9];
const target=(seed,name,k)=>(seed===0x51a7e&&name==='starter'&&k===43)||(seed===0x9e3779b9&&name==='synthetic'&&(k===31||k===35));
const stats=Object.fromEntries(scales.map(scale=>[scale,{routes:0,ticks:0,failures:0,maxError:0,worst:null,firstFailure:null,traversalEntryDifferences:0}]));
const step=(w,p,m)=>p.advance(h,w.input(m[0],m[1],!!m[2],!!m[3]),[]);
const state=p=>[p.pos.x,p.pos.y,p.pos.z,+p.onGround,+p.swimming,+!!p.slide];
const mode=p=>p.traversal?.kind??null;
for(const initial of seeds){
  let seed=initial;const rand=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};
  for(const name of ['synthetic','lab','starter']){
    const scene=name==='synthetic'?writeCollisionScene(tmpdir()+'/sb-precision-diagnostic'):content+'/'+name+'/scene.txt';
    const dump=JSON.parse(execFileSync(probe,[scene],{input:'dump\n',encoding:'utf8',maxBuffer:128*1024*1024}).trim());
    const routes=trajectoryRoutes(dump,rand,60),w=createOriginalWorld(dump);
    const sceneStats=Object.fromEntries(scales.map(s=>[s,{failures:0,maxError:0,ticks:0,traversalEntryDifferences:0}]));
    for(const [k,r] of routes.entries()){
      const a=w.player(r.sx,null,r.sz),baseline=[];
      for(const m of r.moves){step(w,a,m);baseline.push({state:state(a),mode:mode(a)});if(a.traversal)break;}
      for(const scale of scales){
        const p=w.player(r.sx,null,r.sz);commit(w,p,false,scale);
        const s=stats[scale],ss=sceneStats[scale];s.routes++;
        let routeMax=0,failed=false,modeDifference=false,first=null;
        for(let i=0;i<baseline.length;i++){
          const expected=baseline[i];step(w,p,r.moves[i]);commit(w,p,true,scale);
          const actualMode=mode(p);
          if(expected.mode||actualMode){
            modeDifference=expected.mode!==actualMode;
            if(modeDifference){s.traversalEntryDifferences++;ss.traversalEntryDifferences++;}
            break;
          }
          const actual=state(p),err=Math.hypot(...actual.slice(0,3).map((v,j)=>v-expected.state[j]));
          s.ticks++;ss.ticks++;routeMax=Math.max(routeMax,err);
          if(err>s.maxError){s.maxError=err;s.worst={seed:initial,scene:name,route:k,tick:i,error:err};}
          ss.maxError=Math.max(ss.maxError,err);
          if(!failed&&(err>tol||actual.slice(3).some((v,j)=>v!==expected.state[j+3]))){
            failed=true;s.failures++;ss.failures++;
            first={seed:initial,scene:name,route:k,tick:i,error:err,original:expected.state,quantized:actual};
            s.firstFailure??=first;
          }
        }
        if(target(initial,name,k))console.log('PRECISION_TARGET '+JSON.stringify({scale,seed:initial,scene:name,route:k,maxError:routeMax,firstFailure:first,modeDifference}));
      }
    }
    console.log('PRECISION_SCENE '+JSON.stringify({seed:initial,scene:name,stats:sceneStats}));
  }
}
assert(scales.every(scale=>stats[scale].routes===540&&stats[scale].ticks>0),'incomplete precision sweep');
assert(stats[1e6].failures>=3,'baseline quantization failures not reproduced');
console.log('PRECISION_RESULT '+JSON.stringify({tolerance:tol,passing:scales.filter(scale=>stats[scale].failures===0),stats}));

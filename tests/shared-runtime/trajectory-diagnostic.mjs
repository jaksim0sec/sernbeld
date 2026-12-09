// Independent A/B/C/D trajectories and one-tick replays from the complete
// committed D state. Diagnostic only; the existing 2 mm acceptance gate remains strict.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {createOriginalWorld} from './original-world.mjs';
import {writeCollisionScene} from './collision-scene.mjs';
import {trajectoryRoutes} from './trajectory-routes.mjs';

const [probe,content]=process.argv.slice(2);
assert(probe&&content,'usage: <collision_probe> <content dir>');
const tolerance=.002, h=1/60, quant=v=>Math.sign(v)*Math.round(Math.abs(v)*1e6)/1e6;
const qint=v=>Math.round(v);
const error=(a,b)=>Math.hypot(...a.slice(0,3).map((v,i)=>v-b[i]));
const velocityError=(a,b)=>Math.hypot(...a.slice(3,6).map((v,i)=>v-b[i+3]));
const flags=(a,b)=>[6,7,8,13].every(i=>a[i]===b[i]);
const snapshot=p=>[p.pos.x,p.pos.y,p.pos.z,p.vel.x,p.vel.y,p.vel.z,+p.onGround,+p.swimming,+!!p.slide,
  qint(p.stamina*120),qint(p.stats.exportState().wait.stamina*60),+p.exhausted,Math.max(0,qint((p.grabIntentUntil-p.simTime)*60)),p.traversal?(p.traversal.kind==='mantle'?1:2):0];
function commit(w,p,correct){
  if(p.traversal)return;
  const x=p.pos.x,y=quant(p.pos.y),z=p.pos.z,rx=quant(x),rz=quant(z);
  let cx=rx,cz=rz;
  const clear=(a,b)=>!w.env.playerContacts(a,b,y,[],.35,null,null).length;
  if(correct&&!clear(rx,rz)&&clear(x,z)){
    const fx=Math.floor(x*1e6),fz=Math.floor(z*1e6);
    for(const [a,b] of [[fx,fz],[fx+1,fz],[fx,fz+1],[fx+1,fz+1]])if(clear(a/1e6,b/1e6)){cx=a/1e6;cz=b/1e6;break;}
  }
  p.pos.set(cx,y,cz);p.vel.set(quant(p.vel.x),quant(p.vel.y),quant(p.vel.z));
}
function impose(w,p,s,t){
  p.pos.set(...s.slice(0,3));p.vel.set(...s.slice(3,6));p.onGround=!!s[6];p.swimming=!!s[7];
  p.slide=s[8]?w.env.playerSteepGround(p.pos.x,p.pos.z,p.pos.y):null;
  assert(!s[8]||p.slide,'cannot reconstruct original slide basis');
  const stats=p.stats.exportState();stats.current.stamina=s[9]/120;stats.wait.stamina=s[10]/60;p.stats.restore(stats);
  p.exhausted=!!s[11];p.simTime=t*h;p.grabIntentUntil=p.simTime+s[12]*h;
  p.traversal=null;p.resetInterpolation();
}
function execute(scene,commands){
  const out=spawnSync(probe,[scene],{input:commands.join('\n')+'\n',encoding:'utf8',maxBuffer:128*1024*1024});
  assert.equal(out.status,0,out.error?.message??out.stderr);
  return {rows:out.stdout.trim().split('\n'),events:out.stderr.split('\n').filter(s=>s.startsWith('SB_DIAG ')).map(s=>JSON.parse(s.slice(8)))};
}
const parse=s=>{const v=s.split(' ').map(Number);assert.equal(v.length,14);assert(v.every(Number.isFinite));return v;};
function key(w,dump,c,cpp,reason){
  if(!['boundary','overlap','static-sweep'].includes(reason))return 'policy';
  if(cpp){
    if(c.kind===1)return 'box:'+c.index;
    if(c.kind===2)return 'source:mesh:'+dump.sources[c.index][0];
    const k=w.faceKey[c.index];return k?'face:mesh:'+k[0]+'/triangle:'+k[1]:'unknown';
  }
  if(c.collider?.type==='box')return 'box:'+w.boxes.indexOf(c.collider);
  if(c.collider?.type==='triangleMesh')return 'source:'+c.collider.collisionId;
  return 'face:'+c.instanceId+'/'+c.featureId;
}
function normalize(w,dump,event,cpp){
  if(event.kind!=='candidate')return event;
  return {...event,contacts:event.contacts.map(c=>({id:key(w,dump,c,cpp,event.reason),nx:c.nx,nz:c.nz,depth:c.depth,toi:c.toi}))};
}
function firstDecision(a,b){
  for(let i=0;i<Math.max(a.length,b.length);i++){
    const x=a[i],y=b[i];
    if(!x||!y||x.kind!==y.kind)return {index:i,left:x??null,right:y??null};
    if(x.kind==='bisect'&&(x.lo!==y.lo||x.hi!==y.hi))return {index:i,left:x,right:y};
    if(x.kind==='candidate'){
      const reason=s=>s==='terrain-edge'?'terrain':s;
      const id=(c,r)=>r==='boundary'?c.id.replace(/\/triangle:\d+$/,'').replace(/^face:/,'source:'):c.id;
      if(reason(x.reason)!==reason(y.reason)||x.contacts.length!==y.contacts.length||
         x.contacts.some((c,j)=>{const d=y.contacts[j];return id(c,x.reason)!==id(d,y.reason)||Math.hypot(c.nx-d.nx,c.nz-d.nz)>1e-5;}))
        return {index:i,left:x,right:y};
    }
  }
  return null;
}
function step(w,p,move,variant,events,tick,dump){
  if(events){
    p.__candidateDiagnostic=e=>events.push(normalize(w,dump,{tick,kind:'candidate',...e},false));
    p.__bisectDiagnostic=(lo,hi)=>events.push({tick,kind:'bisect',lo,hi});
  }
  p.advance(h,w.input(move[0],move[1],!!move[2],!!move[3]),[]);
  const raw=snapshot(p);
  if(variant!=='A')commit(w,p,variant==='C');
  return {raw,state:snapshot(p)};
}
const targets=new Map([[0x51a7e,new Map([['starter',[43]]])],[0x9e3779b9,new Map([['synthetic',[31,35]]])]]);
for(const [initial,selection] of targets){
  let seed=initial;const rand=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};
  for(const name of ['synthetic','lab','starter']){
    const scene=name==='synthetic'?writeCollisionScene(tmpdir()+'/sb-trajectory-diagnostic'):content+'/'+name+'/scene.txt';
    const dump=JSON.parse(execute(scene,['dump']).rows[0]);
    const routes=trajectoryRoutes(dump,rand,60);
    if(!selection.has(name))continue;
    const original=createOriginalWorld(dump),w=createOriginalWorld(dump,{diagnostics:true});
    for(const k of selection.get(name)){
      const r=routes[k],a=original.player(r.sx,null,r.sz);
      const make=()=>w.player(r.sx,null,r.sz);
      const players={A:make(),B:make(),C:make()};
      for(const p of [players.B,players.C])commit(w,p,false);
      const native=execute(scene,[`F ${a.pos.x} ${a.pos.y} ${a.pos.z} ${r.moves.length} `+r.moves.map(m=>m.join(' ')).join(' ')]);
      const D=native.rows.map(parse);
      const eventsByTick=new Map();
      for(const e of native.events){if(e.kind==='commit')continue;const list=eventsByTick.get(e.tick)??[];list.push(normalize(w,dump,e,true));eventsByTick.set(e.tick,list);}
      const replay=execute(scene,D.slice(0,-1).map((s,i)=>'Q '+s.slice(0,13).join(' ')+' '+r.moves[i].join(' ')+' '+i)).rows.map(parse);
      assert.deepEqual(replay,D.slice(1),'native full-state single-tick replay differs from free run');
      const lock={A:make(),B:make(),C:make()},pairs=['AB','AC','AD','BC','BD','CD'];
      const max={},firstOver={},firstFreeDecision={},firstLockDecision={},firstLockState={};
      let firstMode=null,compared=0,corrected=0;
      for(let i=0;i<D.length-1;i++){
        const move=r.moves[i],d=D[i+1],de=eventsByTick.get(i)??[],free={},fe={},ls={},le={};
        // A executes the untouched source; traced A must be exactly identical.
        const unmodified=step(original,a,move,'A',null,i,dump).state;
        for(const v of ['A','B','C']){
          fe[v]=[];free[v]=step(w,players[v],move,v,fe[v],i,dump);
          impose(w,lock[v],D[i],i);le[v]=[];ls[v]=step(w,lock[v],move,v,le[v],i,dump);
        }
        assert.deepEqual(free.A.state,unmodified,'instrumentation changed A');
        if(free.C.state[0]!==quant(free.C.raw[0])||free.C.state[2]!==quant(free.C.raw[2]))corrected++;
        const states={A:free.A.state,B:free.B.state,C:free.C.state,D:d},ev={...fe,D:de};
        if(Object.values(states).some(s=>s[13])||Object.values(ls).some(s=>s.state[13])){
          firstMode={tick:i,free:Object.fromEntries(Object.entries(states).map(([v,s])=>[v,s[13]])),lock:Object.fromEntries(Object.entries(ls).map(([v,s])=>[v,s.state[13]]))};break;
        }
        for(const pair of pairs){
          const [x,y]=pair,err=error(states[x],states[y]);
          max[pair]=Math.max(max[pair]??0,err);
          if(!(pair in firstOver)&&(err>tolerance||!flags(states[x],states[y])))firstOver[pair]={tick:i,error:err,left:states[x],right:states[y]};
          if(!(pair in firstFreeDecision)){
            const decision=firstDecision(ev[x],ev[y]);if(decision)firstFreeDecision[pair]={tick:i,...decision};
          }
        }
        for(const v of ['A','B','C']){
          const decision=firstDecision(le[v],de),err=error(ls[v].state,d),ve=velocityError(ls[v].state,d);
          if(decision&&!(v in firstLockDecision))firstLockDecision[v]={tick:i,...decision};
          if(!(v in firstLockState)&&(err>2e-6||ve>2e-6||!flags(ls[v].state,d)))
            firstLockState[v]={tick:i,error:err,velocityError:ve,input:D[i],move,js:ls[v].state,native:d,decision};
        }
        // Keep exact first over-tolerance and lockstep evidence, including all
        // ordered candidates and bisection intervals around the failing tick.
        if(firstOver.AD?.tick===i||firstLockDecision.C?.tick===i)
          console.log('TRACE '+JSON.stringify({seed:initial,scene:name,route:k,tick:i,input:D[i],move,free:states,lock:ls,events:{free:ev,lock:le}}));
        compared++;
      }
      assert(compared>0,'no comparable trajectory ticks');
      console.log('DIAGNOSTIC '+JSON.stringify({seed:initial,scene:name,route:k,compared,corrected,max,firstOver,firstFreeDecision,firstLockDecision,firstLockState,firstMode}));
    }
  }
}

// Building interior residency and LOD; independent from physics, NPC and renderer.
// Levels: 0 facade, 1 mapping, 2 proxy, 3 full. All time values are seconds.
export function createBuildingInteriorManager(options={}) {
  const settings={interval:.2,far:45,farExit:55,near:20,nearExit:26,full:8,fullExit:12,prefetch:30,prefetchExit:36,cacheSeconds:60,maxCached:4,maxLoading:2,retrySeconds:5,...options};
  for(const [k,v] of Object.entries(settings)) if(!Number.isFinite(v)||v<0) throw new Error("Invalid interior setting: "+k);
  if(!(settings.full<=settings.fullExit&&settings.fullExit<settings.near&&settings.near<=settings.nearExit&&settings.nearExit<settings.far&&settings.far<=settings.farExit&&settings.prefetch<=settings.prefetchExit&&settings.maxLoading>=1&&Number.isInteger(settings.maxLoading)&&Number.isInteger(settings.maxCached))) throw new Error("Invalid interior thresholds");
  const records=new Map(); let disposed=false,lastEval=-Infinity,lastTime=-Infinity,inFlight=0,suspended=false;
  const finiteDistance=x=>Number.isFinite(x)&&x>=0?x:Infinity;
  function target(r,s){
    const d=finiteDistance(s.distance),door=finiteDistance(s.doorDistance),prev=r.target;
    if(s.inside||door<=(prev===3?settings.fullExit:settings.full))return 3;
    if(!s.visible)return 0;
    if(d<=(prev===3?settings.fullExit:settings.full))return 3;
    if(d<=(prev>=2?settings.nearExit:settings.near))return 2;
    if(d<=(prev>=1?settings.farExit:settings.far))return 1;
    return 0;
  }
  function change(r,mode){
    if(r.mode===mode)return;
    const previous=r.resources.get(r.mode);
    if(previous)previous.setActive(false);
    r.mode=mode;
    const next=r.resources.get(mode);
    if(next)next.setActive(true);
    r.spec.onMode?.(mode);
  }
  function choose(r){
    if(r.target===0)return 0;
    if(r.target>=3&&r.resources.has(3))return 3;
    if(r.target>=2&&r.resources.has(2))return 2;
    return r.spec.mapping===false?0:1;
  }
  function release(r,level){
    const resource=r.resources.get(level);
    if(!resource)return;
    r.resources.delete(level);r.lastUsed.delete(level);
    resource.dispose();
  }
  function start(r,level,now){
    const loader=level===3?r.spec.loadFull:r.spec.loadProxy;
    if(!loader||r.resources.has(level)||r.pending.has(level)||(r.retry.get(level)??-Infinity)>now||inFlight>=settings.maxLoading)return;
    const token={};r.pending.set(level,token);inFlight++;
    Promise.resolve().then(()=>loader()).then(resource=>{
      if(!resource||typeof resource.setActive!=="function"||typeof resource.dispose!=="function"){
        resource?.dispose?.();throw new Error("Interior loader must return setActive/dispose resource");
      }
      if(disposed||records.get(r.spec.id)!==r||r.pending.get(level)!==token){resource.dispose();return;}
      resource.setActive(false);r.resources.set(level,resource);r.lastUsed.set(level,lastTime);r.retry.delete(level);
      lastEval=-Infinity;
    }).catch(error=>{
      if(!disposed&&records.get(r.spec.id)===r){r.retry.set(level,lastTime+settings.retrySeconds);r.spec.onError?.(error,level);}
    }).finally(()=>{inFlight--;if(r.pending.get(level)===token)r.pending.delete(level);lastEval=-Infinity;});
  }
  function register(spec){
    if(disposed)throw new Error("Interior manager disposed");
    if(!spec||typeof spec.id!=="string"||!spec.id||typeof spec.sample!=="function"||typeof spec.loadFull!=="function"||records.has(spec.id))throw new Error("Invalid or duplicate interior registration");
    const r={spec,mode:0,target:0,warm:false,resources:new Map(),pending:new Map(),lastUsed:new Map(),retry:new Map(),sample:null};
    records.set(spec.id,r);lastEval=-Infinity;spec.onMode?.(0);
    return ()=>unregister(spec.id,r);
  }
  function unregister(id,expected){
    const r=records.get(id);if(!r||(expected&&r!==expected))return false;
    change(r,0);records.delete(id);for(const level of [...r.resources.keys()])release(r,level);return true;
  }
  function update(context,now,{force=false}={}){
    if(disposed)return;
    if(!Number.isFinite(now))throw new Error("Interior update time must be finite seconds");
    if(now<lastTime){force=true;for(const r of records.values()){r.retry.clear();for(const level of r.lastUsed.keys())r.lastUsed.set(level,now);}}
    const dt=Number.isFinite(lastTime)?Math.max(0,Math.min(.1,now-lastTime)):0;lastTime=now;
    if(suspended)return;
    if(force||now-lastEval>=settings.interval){
      lastEval=now;
      for(const r of records.values()){
        const s=r.spec.sample(context)??{};r.sample=s;r.target=target(r,s);
        const d=finiteDistance(s.doorDistance);
        r.warm=!!s.inside||r.target===3||d<=(r.warm?settings.prefetchExit:settings.prefetch)||finiteDistance(s.predictedDoorDistance)<=settings.prefetch;
        change(r,choose(r));
        if(r.resources.has(r.mode))r.lastUsed.set(r.mode,now);
        if(r.warm&&r.resources.has(3))r.lastUsed.set(3,now);
      }
      const candidates=[];
      for(const r of records.values()){
        if(r.warm)candidates.push({r,level:3,priority:r.sample.inside?0:r.target===3?1:3,d:finiteDistance(r.sample.doorDistance)});
        if(r.target>=2&&r.mode!==3&&r.spec.loadProxy)candidates.push({r,level:2,priority:2,d:finiteDistance(r.sample.distance)});
      }
      candidates.sort((a,b)=>a.priority-b.priority||a.d-b.d);
      for(const c of candidates)start(c.r,c.level,now);
      const idle=[];
      for(const r of records.values())for(const level of r.resources.keys()){
        if(r.mode===level||(level===3&&r.warm)||(level===2&&r.target>=2&&r.mode!==3))continue;
        const used=r.lastUsed.get(level)??now;
        if(now-used>=settings.cacheSeconds)release(r,level);else idle.push({r,level,used});
      }
      idle.sort((a,b)=>a.used-b.used);
      while(idle.length>settings.maxCached){const {r,level}=idle.shift();release(r,level);}
    }
    for(const r of records.values())r.resources.get(r.mode)?.update?.(dt,context);
  }
  function suspend(){
    if(disposed)return;suspended=true;
    for(const r of records.values()){r.target=0;r.warm=false;change(r,0);}
  }
  function resume(){if(!disposed){suspended=false;lastEval=-Infinity;}}
  function dispose(){if(disposed)return;disposed=true;for(const id of [...records.keys()])unregister(id);}
  function stats(){
    let cached=0,active=0;const modes=[0,0,0,0];
    for(const r of records.values()){modes[r.mode]++;cached+=r.resources.size;if(r.mode>=2)active++;}
    return {registered:records.size,modes,active,loaded:cached,loading:inFlight,suspended};
  }
  return {register,unregister,update,suspend,resume,dispose,stats};
}

export function sampleBuildingInterior({center,yaw=0,halfSize,doors=[]}, {camera,player,visible=true,predictedPlayer=null}){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const local=p=>{const x=p.x-center.x,z=p.z-center.z;return {x:x*c-z*s,y:p.y-center.y,z:x*s+z*c};};
  const distance=p=>Math.hypot(Math.max(0,Math.abs(p.x)-halfSize.x),Math.max(0,Math.abs(p.y)-halfSize.y),Math.max(0,Math.abs(p.z)-halfSize.z));
  const doorDistance=p=>doors.reduce((best,d)=>Math.min(best,Math.hypot(p.x-d.x,p.y-d.y,p.z-d.z)),Infinity);
  const p=local(player);
  return {distance:distance(local(camera)),doorDistance:doorDistance(p),predictedDoorDistance:predictedPlayer?doorDistance(local(predictedPlayer)):Infinity,inside:Math.abs(p.x)<halfSize.x&&Math.abs(p.y)<halfSize.y&&Math.abs(p.z)<halfSize.z,visible:!!visible};
}

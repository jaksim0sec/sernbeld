// Only one asynchronous load at once. Release GL and CPU geometry/material
// ownership on distance exit. Collision always belongs to C++.
export function createTownChunks(Loader,scene,host,content,manifest,renderer,prepare=null){
 const rows=manifest.map(c=>({...c,object:null,wanted:false}));let loading=false,disposed=false,request=null,failed='',loads=0,evictions=0,gpuGeometryReleases=0;
 const release=o=>{o.removeFromParent();const geos=new Set(),mats=new Set();o.traverse(n=>{if(n.isMesh){geos.add(n.geometry);for(const m of Array.isArray(n.material)?n.material:[n.material])mats.add(m);}});for(const g of geos)g.dispose();for(const m of mats)m.dispose();};
 return {
  get count(){return rows.filter(r=>r.object).length;},get total(){return rows.length;},get residentBytes(){return rows.reduce((n,r)=>n+(r.object?r.bytes:0),0);},get wantedBytes(){return rows.reduce((n,r)=>n+(r.wanted?r.bytes:0),0);},get error(){return failed;},get loads(){return loads;},get evictions(){return evictions;},get gpuGeometryReleases(){return gpuGeometryReleases;},get ids(){return rows.filter(r=>r.object).map(r=>r.id).join(',');},get wanted(){return rows.filter(r=>r.wanted).length;},
  update(p){
   if(disposed)return;
   for(const r of rows){r.wanted=host.chunk(r.bounds,!!r.object);if(!r.wanted&&r.object){const before=renderer.info.memory.geometries;release(r.object);gpuGeometryReleases+=Math.max(0,before-renderer.info.memory.geometries);r.object=null;evictions++;}}
   if(loading||failed)return;
   const dist=r=>Math.hypot(Math.max(0,r.bounds[0]-p[0],p[0]-r.bounds[2]),Math.max(0,r.bounds[1]-p[2],p[2]-r.bounds[3]));
   const next=rows.filter(r=>r.wanted&&!r.object).sort((a,b)=>dist(a)-dist(b))[0];if(!next)return;
   loading=true;const controller=new AbortController();request=controller;(async()=>{
    const response=await fetch(new URL(next.file,content),{signal:controller.signal});if(!response.ok)throw Error('Chunk HTTP '+response.status);
    const bytes=await response.arrayBuffer();if(bytes.byteLength!==next.bytes)throw Error('Chunk size '+next.id);
    const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    if(sha!==next.sha256)throw Error('Chunk digest '+next.id);
    const model=await new Promise((ok,no)=>new Loader().parse(bytes,'',ok,no));
    if(disposed||!next.wanted){release(model.scene);return;}
    try{await prepare?.(model,next);}catch(e){release(model.scene);throw e;}
    if(disposed||!next.wanted){release(model.scene);return;}
    next.object=model.scene;scene.add(next.object);loads++;
   })().catch(e=>{if(!disposed){failed=String(e);console.error(e);}}).finally(()=>{if(request===controller)request=null;loading=false;});
  },
  dispose(){disposed=true;request?.abort();for(const r of rows)if(r.object){release(r.object);r.object=null;}}
 };
}

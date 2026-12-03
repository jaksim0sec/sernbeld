// Runs against the live region's actual placement/physics APIs, not a
// duplicate physics implementation. Local coordinates are normalized only
// after each fixed-tick sample. Can be serialized into Playwright page.evaluate.
export function runPlacementParity(d,origin){
 const api=d.placements,profile={radius:.35,height:1.72};
 let checks=0;const check=(v,m)=>{checks++;if(!v)throw Error(m);};
 const [ox,oy,oz]=origin,at=(x,y,z)=>[ox+x,oy+y,oz+z],local=p=>[p[0]-ox,p[1]-oy,p[2]-oz];
 const policy=(climb="face",nav=true,camera=true)=>({id:"authored-solid",block:true,support:true,mantle:climb!=="none",climb,nav,camera,water:false,oneWay:false});
 const shape=(id,type,params,position,rotation=[0,0,0],scale=[1,1,1],p=policy())=>({id,physics:"solid",shape:{type,...params},transform:{position:at(...position),rotation,scale},policy:p});
 const box=(id,x,y,z,w,h,depth,rotation=0)=>shape(id,"box",{size:[w,h,depth]},[x,y,z],[0,rotation,0]);
 const vec=p=>({x:p[0],y:p[1],z:p[2]});
 const route=(start,frames,dx=1,dz=0,jump=false)=>{
  const p=api.createProbePlayer();
  p.teleport(ox+start[0],oz+start[2],0,0,oy+start[1]);
  let press=jump;
  const input={move:()=>({x:dx,y:-dz,mag:Math.hypot(dx,dz)}),run:()=>false,consumeJump:()=>{const j=press;press=false;return j;}};
  const samples=[],states=new Set();
  for(let i=0;i<frames;i++){
   p.advance(1/60,input,[]);
   const state=[p.onGround?"ground":"air",p.swimming?"swim":"dry",p.traversal?.kind??"none",p.slide?"slide":"none"];
   states.add(state.join("/"));
   check([p.pos.x,p.pos.y,p.pos.z,p.vel.x,p.vel.y,p.vel.z].every(Number.isFinite),"nonfinite player state");
   if(i%6===0||i===frames-1)samples.push({position:local(p.pos.toArray()),velocity:p.vel.toArray(),state});
  }
  return {samples,states:[...states],end:local(p.pos.toArray())};
 };
 const probe=(x,z,y=12)=>{
  const hit=api.support(at(x,y,z),profile,{maxRise:0});
  return hit?{position:local(hit.point),normal:hit.geometricNormal,shape:hit.instanceId.split(":").at(-1)}:null;
 };
 const cases=[];
 for(const angle of [30,45,60]){
  const h=3,run=h/Math.tan(angle*Math.PI/180);
  cases.push({name:"slope-"+angle,items:[shape("ramp","profile",{sections:[[0,0],[run,h],[run+3,h]],width:4},[0,0,0])],probes:[[run/2,0],[run+1,0]],start:[-1,0,0],frames:angle===60?480:200});
 }
 cases.push({name:"wall-90",items:[box("wall",1,2,0,2,4,4)],probes:[[1,0]],start:[-1.4,0,0],frames:420,jump:true});
 cases.push({name:"stairs",items:Array.from({length:7},(_,i)=>box("tread-"+i,i*.55+.275,(i+1)*.22/2,0,.55,(i+1)*.22,4)),probes:[[.275,0],[2.475,0]],start:[-1,0,0],frames:150});
 cases.push({name:"ledge-compound",items:[box("lower",1,.35,0,2,.7,4),box("upper",3,1,0,2,2,4),shape("post","cylinder",{radius:.45,height:3},[3,1.5,1.2]),{id:"decoration",physics:"decorative",shape:{type:"box",size:[1,1,1]},transform:{position:at(-2,1,2),rotation:[0,0,0],scale:[1,1,1]}}],probes:[[1,0],[3,0]],start:[-1,0,0],frames:300,jump:true});
 cases.push({name:"curve",items:[shape("curve","profile",{sections:[[0,0],[2,.5],[4,1.6],[6,4.6],[8,4.6]],width:4},[0,0,0])],probes:[[1,0],[3,0],[5,0]],start:[-1,0,0],frames:420});
 cases.push({name:"rock",items:[shape("rock","rock",{seed:101},[1,.65,0],[.13,.65,.078],[3.68,3.2,3.2])],probes:[[1,0],[1.5,0]],start:[-3.8,0,0],frames:300,jump:true});
 const water={id:"water",physics:"volume",shape:{type:"water",size:[10,6],depth:2.6},transform:{position:at(0,2.6,0),rotation:[0,0,0],scale:[1,1,1]}};
 cases.push({name:"water-entry-exit",items:[water,box("shelf",4,0.825,0,4,1.65,6)],probes:[[4,0]],start:[-3,0,0],frames:360,wet:true});
 const results=[];
 for(const c of cases){
  const batch=api.mount(c.items);
  try{
   const bounds=[];
   for(let i=0;i<batch.specs.length;i++){
    const s=batch.specs[i],o=batch.objects[i],entry=api.get(s.id);
    if(s.physics==="decorative"){check(!entry,"decorative object registered as collider");continue;}
    check(entry?.effectiveActive,"missing live registration: "+s.id);
    o.updateWorldMatrix(true,false);
    const a=o.geometry.attributes.position,m=o.matrixWorld.elements,lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(let k=0;k<a.count;k++){const x=a.getX(k),y=a.getY(k),z=a.getZ(k),v=[m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]];
      for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],v[j]);hi[j]=Math.max(hi[j],v[j]);}}
    const registered=entry.shapes[0].worldBounds;
    const vr=[local(lo),local(hi)],rr=[local(registered.min),local(registered.max)];
    for(let k=0;k<2;k++)for(let j=0;j<3;j++)if(!(s.physics==="volume"&&k===0&&j===1))check(Math.abs(vr[k][j]-rr[k][j])<.002,"render/physics bounds mismatch: "+s.id);
    bounds.push({id:s.id,visual:vr,registered:rr});
   }
   let duplicate=false;try{api.mount(c.items);}catch{duplicate=true;}check(duplicate,"duplicate placement accepted");
   const hits=c.probes.map(([x,z])=>probe(x,z));check(hits.every(Boolean),"support probe failed: "+c.name);
   const rays=c.probes.map(([x,z])=>api.ray(vec(at(x,12,z)),{x:0,y:-1,z:0},12));
   check(rays.every(r=>Number.isFinite(r)&&r>=0&&r<=12),"invalid ray result");
   const wet=c.wet?api.water(at(-3,1,0),profile):null;
   if(c.wet)check(wet&&Math.abs(wet.surfaceY-oy-2.6)<1e-6&&Math.abs(wet.bottomY-oy)<1e-6,"water volume depth mismatch");
   const motion=route(c.start,c.frames,1,0,c.jump);
   if(c.wet){check(motion.states.some(s=>s.includes("/swim/")),"water route never swam");}
   if(c.name==="slope-30"||c.name==="slope-45")check(motion.samples.some(s=>s.position[1]>=2.98&&s.state[0]==="ground"),"walkable slope not reached");
   if(c.name==="stairs")check(motion.samples.some(s=>s.position[1]>=1.5),"stair top not reached");
   api.suspend();
   try{check(!batch.root.visible,"suspended placement still visible");for(const s of batch.specs)if(s.physics!=="decorative")check(!api.get(s.id)?.effectiveActive,"suspended collider active");}
   finally{api.resume();}
   check(batch.root.visible,"resumed placement hidden");
   results.push({name:c.name,bounds,hits,rays,motion,water:wet?{surface:wet.surfaceY-oy,bottom:wet.bottomY-oy,depth:wet.depth}:null});
  }finally{batch.dispose();}
  for(const s of c.items)check(!api.get(s.id),"removed collider still registered");
  check(!batch.root.parent,"removed visuals still attached");
  const remounted=api.mount(c.items);check(remounted.objects.length===c.items.length,"re-register failed");remounted.dispose();
 }
 let invalid=false;try{api.mount([box("valid",0,1,0,1,1,1),box("invalid",0,0,0,-1,1,1)]);}catch{invalid=true;}
 check(invalid&&!api.get("valid")&&!api.get("invalid"),"invalid batch partially registered");
 return {checks,results};
}
export function comparePlacementParity(a,b,tolerance=.004){
 if(a.results.length!==b.results.length)throw Error("case count mismatch");
 let comparisons=0,maxError=0;
 function compare(x,y,path){
  comparisons++;
  if(typeof x==="number"&&typeof y==="number"){
   const err=Math.abs(x-y);maxError=Math.max(maxError,err);
   if(!Number.isFinite(err)||err>tolerance)throw Error("parity "+path+": "+x+" vs "+y);
  }else if(Array.isArray(x)&&Array.isArray(y)){
   if(x.length!==y.length)throw Error("parity array length "+path+": "+x.length+" vs "+y.length);
   x.forEach((v,i)=>compare(v,y[i],path+"["+i+"]"));
  }else if(x&&y&&typeof x==="object"&&typeof y==="object"){
   if(Object.keys(x).join()!==Object.keys(y).join())throw Error("parity keys "+path);
   for(const k of Object.keys(x))compare(x[k],y[k],path+"."+k);
  }else if(x!==y)throw Error("parity "+path+": "+x+" vs "+y);
 }
 compare(a.results,b.results,"cases");
 return {cases:a.results.length,checks:a.checks+b.checks,comparisons,maxError,tolerance};
}

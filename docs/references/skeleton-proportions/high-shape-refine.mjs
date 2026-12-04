// High rank local shape study, pass 2. Run from root. No gameplay modification.
import fs from 'node:fs';
// High rank local shape study. Run from root. No gameplay modification.

// Stage 1 only; run from repo root. No runtime assets modified.


// Experimental mid-rank body only; original guard and gameplay assets remain unchanged.

// Reproducible proportion prototypes, original rig unchanged.

function parse(bytes){const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),jl=d.getUint32(12,true);return {j:JSON.parse(String.fromCharCode(...bytes.slice(20,20+jl))),bin:bytes.slice(28+jl)}}
function pack(j,bin){let js=JSON.stringify(j);let l=(js.length+3)&~3;let o=new Uint8Array(28+l+bin.length),d=new DataView(o.buffer);[0x46546c67,2,o.length,l,0x4e4f534a].forEach((v,i)=>d.setUint32(4*i,v,true));o.fill(32,20,20+l);for(let i=0;i<js.length;i++)o[20+i]=js.charCodeAt(i);d.setUint32(20+l,bin.length,true);d.setUint32(24+l,0x004e4942,true);o.set(bin,28+l);return o}
function accessor(j,b,i){let a=j.accessors[i],v=j.bufferViews[a.bufferView],off=(v.byteOffset??0)+(a.byteOffset??0),n=a.count*(a.type==="VEC3"?3:1);if(a.componentType===5126)return new Float32Array(b.buffer,b.byteOffset+off,n);if(a.componentType===5123)return new Uint16Array(b.buffer,b.byteOffset+off,n);throw Error("Unexpected accessor")}
function surfaces(j,b){let out=[];function visit(i,origin){let node=j.nodes[i],t=add(origin,node.translation??[0,0,0]);if(node.mesh!==undefined)for(let p of j.meshes[node.mesh].primitives){let a=accessor(j,b,p.attributes.POSITION),n=accessor(j,b,p.attributes.NORMAL),c=accessor(j,b,p.attributes.COLOR_0),ind=accessor(j,b,p.indices);out.push({a,n,c,ind,t})}for(let k of node.children??[])visit(k,t)}for(let i of j.scenes[j.scene??0].nodes)visit(i,[0,0,0]);return out}
function bounds(j,b){let min=[Infinity,Infinity,Infinity],max=min.map(x=>-x);for(let {a,t} of surfaces(j,b))for(let i=0;i<a.length;i++) {let k=i%3,x=a[i]+t[k];min[k]=Math.min(min[k],x);max[k]=Math.max(max[k],x)}return {min,max,height:max[1]-min[1]}}
function transform(bytes,p){let {j,bin}=parse(bytes),orig=JSON.parse(JSON.stringify(j.nodes)),by=Object.fromEntries(j.nodes.map((n,i)=>[n.name,i]));if(j.nodes.some(n=>n.rotation||n.scale||n.matrix))throw Error("Unexpected source transforms");let count=0;function deform(node,fn){let m=j.nodes[by[node]].mesh;if(m===undefined)throw Error(node);for(let pr of j.meshes[m].primitives){let pa=j.accessors[pr.attributes.POSITION],a=accessor(j,bin,pr.attributes.POSITION),n=accessor(j,bin,pr.attributes.NORMAL);let lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);for(let i=0;i<a.length;i+=3){let v=Array.from(a.slice(i,i+3)),q=fn(v),eps=1e-5;let cols=[0,1,2].map(k=>{let a=v.slice(),b=v.slice();a[k]+=eps;b[k]-=eps;return scale(sub(fn(a),fn(b)),.5/eps)});let det=dot(cols[0],cross(cols[1],cols[2]));if(!(det>0.00001))throw Error("Nonpositive Jacobian "+node);let nn=norm(add(add(scale(cross(cols[1],cols[2]),n[i]),scale(cross(cols[2],cols[0]),n[i+1])),scale(cross(cols[0],cols[1]),n[i+2])));a.set(q,i);n.set(nn,i);for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],a[i+k]);hi[k]=Math.max(hi[k],a[i+k])}count++}pa.min=lo;pa.max=hi}}
function shift(node,f){j.nodes[by[node]].translation=f(orig[by[node]].translation)}
function linear(node,s){deform(node,v=>mul(v,s))}
function limb(root,child,L,T,J){let d=orig[by[child]].translation,len=Math.hypot(...d),u=norm(d);function f(v){let along=dot(v,u),x=along/len,t=Math.min(1,Math.max(0,(x-.18)/.64)),s=t*t*(3-2*t),bulge=Math.sin(Math.PI*t)**2;return add(scale(u,along+(L-1)*len*s),scale(sub(v,scale(u,along)),(J+(T-J)*bulge)))}deform(root+"_surface",f);shift(child,v=>scale(v,L))}
linear("PelvisPivot_surface",p.pelvis);shift("Waist",v=>mul(v,p.pelvis));shift("RibcagePivot",v=>mul(v,p.rib));linear("RibcagePivot_surface",p.rib);shift("NeckPivot",v=>mul(v,p.rib));linear("NeckPivot_surface",p.neck);shift("Head",v=>mul(v,p.neck));linear("Head_surface",p.head);
for(let s of ["L","R"]){shift("Hip_"+s,v=>mul(v,p.pelvis));shift("Shoulder_"+s,v=>mul(v,p.rib));limb("Hip_"+s,"Knee_"+s,p.thigh,p.legShaft,p.legJoint);limb("Knee_"+s,"Ankle_"+s,p.shin,p.legShaft,p.legJoint);limb("Shoulder_"+s,"Elbow_"+s,p.upperArm,p.armShaft,p.armJoint);limb("Elbow_"+s,"Wrist_"+s,p.forearm,p.armShaft,p.armJoint);linear("Ankle_"+s+"_surface",p.foot);linear("Palm_"+s,Array(3).fill(p.hand));for(let joint of ["Fingers3","Thumb"]){shift(joint+"_"+s,v=>scale(v,p.hand));linear(joint+"_"+s+".001",Array(3).fill(p.hand))}}
let b=bounds(j,bin);j.nodes[by.PelvisPivot].translation[1]-=b.min[1];j.asset.extras={...(j.asset.extras??{}),proportionPrototype:true,revision:'high-proportion-stage1',source:"skeleton_guard.glb",preset:p};return {j,bin,count,bounds:bounds(j,bin)}}
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),
add=(a,b)=>a.map((x,i)=>x+b[i]),
sub=(a,b)=>a.map((x,i)=>x-b[i]),
mul=(a,b)=>a.map((x,i)=>x*b[i]),
scale=(a,k)=>a.map(x=>x*k),
norm=a=>scale(a,1/(Math.hypot(...a)||1)),
cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];



function points(j){const pts={};function rec(i,t){const n=j.nodes[i];t=add(t,n.translation??[0,0,0]);pts[n.name]=t;for(const c of n.children??[])rec(c,t)}for(const i of j.scenes[j.scene??0].nodes)rec(i,[0,0,0]);return pts}
function measure(m){const {j,bin}=m,pts=points(j),bb=bounds(j,bin),node=j.nodes.find(n=>n.name==="Head_surface"),a=j.accessors[j.meshes[node.mesh].primitives[0].attributes.POSITION],h=bb.height, skull=a.max.map((v,k)=>v-a.min[k]);const avgY=(a,b)=>(pts[a][1]+pts[b][1])/2-bb.min[1];return {height:h,ground:bb.min[1],skull,heads:h/skull[1],shoulderSpan:(pts.Shoulder_R[0]-pts.Shoulder_L[0])/h,shoulderY:avgY("Shoulder_L","Shoulder_R")/h,hipY:avgY("Hip_L","Hip_R")/h,kneeY:avgY("Knee_L","Knee_R")/h,ankleY:avgY("Ankle_L","Ankle_R")/h}}
function uniform(bytes,k){const m=parse(bytes),{j,bin}=m;for(const n of j.nodes)if(n.translation)n.translation=scale(n.translation,k);const seen=new Set();for(const mesh of j.meshes)for(const pr of mesh.primitives){const i=pr.attributes.POSITION;if(seen.has(i))continue;seen.add(i);const a=accessor(j,bin,i),acc=j.accessors[i];for(let i=0;i<a.length;i++)a[i]*=k;for(let axis=0;axis<3;axis++){let lo=Infinity,hi=-Infinity;for(let i=axis;i<a.length;i+=3){lo=Math.min(lo,a[i]);hi=Math.max(hi,a[i])}acc.min[axis]=lo;acc.max[axis]=hi}}const root=j.nodes.find(n=>n.name==="PelvisPivot");root.translation[1]-=bounds(j,bin).min[1];j.asset.extras={...(j.asset.extras??{}),proportionPrototype:true,revision:"low-proportion-stage1",source:"skeleton_guard.glb",uniformScale:k};return m}
function highPreset(bytes,goal){const {j}=parse(bytes),by=Object.fromEntries(j.nodes.map(n=>[n.name,n])),tr=n=>by[n].translation,acc=n=>j.accessors[j.meshes[by[n].mesh].primitives[0].attributes.POSITION],avg=(a,b)=>(a+b)/2,H=goal.height,q=goal.normalized,head=acc("Head_surface"),headY=goal.headHeight/(head.max[1]-head.min[1]),headX=H*q.headWidth/(head.max[0]-head.min[0]),footY=H*q.ankleY/(-avg(acc("Ankle_L_surface").min[1],acc("Ankle_R_surface").min[1])),thigh=H*(q.hipY-q.kneeY)/(-avg(tr("Knee_L")[1],tr("Knee_R")[1])),shin=H*(q.kneeY-q.ankleY)/(-avg(tr("Ankle_L")[1],tr("Ankle_R")[1])),neckY=1.20,headPivotY=H-head.max[1]*headY,ry=(headPivotY-H*q.shoulderY-tr("Head")[1]*neckY)/(tr("NeckPivot")[1]-tr("Shoulder_L")[1]),py=(H*(q.shoulderY-q.hipY)-(tr("RibcagePivot")[1]+tr("Shoulder_L")[1])*ry)/(tr("Waist")[1]-avg(tr("Hip_L")[1],tr("Hip_R")[1])),rx=H*q.shoulderSpan/(tr("Shoulder_R")[0]-tr("Shoulder_L")[0]);return {thigh,shin,upperArm:2.05,forearm:2.0,legShaft:1,legJoint:1.28,armShaft:1,armJoint:1.27,pelvis:[1.48,py,1.22],rib:[rx,ry,1.40],neck:[1.15,neckY,1.1],head:[headX,headY,.64],hand:1.16,foot:[1.25,footY,1.26]}}
function preserved(src,m){if(JSON.stringify(src.j.nodes.map(n=>[n.name,n.children,n.mesh]))!==JSON.stringify(m.j.nodes.map(n=>[n.name,n.children,n.mesh])))throw Error("hierarchy changed");for(const mesh of src.j.meshes)for(const p of mesh.primitives)for(const id of [p.indices,p.attributes.COLOR_0]){const a=src.j.accessors[id],v=src.j.bufferViews[a.bufferView],off=(v.byteOffset??0)+(a.byteOffset??0),len=a.count*(a.type==="VEC3"?12:2);for(let i=off;i<off+len;i++)if(src.bin[i]!==m.bin[i])throw Error("color/index bytes changed")}}
function validate(src,low,mid,high,targets){const stats=[low,mid,high].map(measure);for(const m of [low,mid,high])preserved(src,m);for(let i=0;i<3;i++){const s=stats[i],t=targets[["low","mid","high"][i]];if(Math.abs(s.ground)>1e-6||Math.abs(s.height-t.height)>.005||Math.abs(s.heads-t.heads)>.05)throw Error("height/head/ground mismatch "+JSON.stringify(s))}for(const key of ["shoulderSpan","shoulderY","hipY","kneeY","ankleY"])if(Math.abs(stats[2][key]-targets.high.normalized[key])>.002)throw Error("high landmark mismatch "+key);if(Math.abs(stats[2].skull[0]/stats[2].height-targets.high.normalized.headWidth)>.002)throw Error("head width mismatch");return stats}


function shapeStudy(bytes,target,settings){
 const goal=JSON.parse(JSON.stringify(target));Object.assign(goal.normalized,{hipY:.49,kneeY:settings.knee,ankleY:.065,shoulderY:.78});
 const p=highPreset(bytes,goal);Object.assign(p,{upperArm:2.20,forearm:2.06,legJoint:1.07,legShaft:.89,armJoint:1.09,armShaft:.88,hand:1.10,foot:[.98,p.foot[1],1.28]});
 const m=transform(bytes,p),j=m.j;const original=parse(bytes);
 const lookup=Object.fromEntries(j.nodes.map(n=>[n.name,n]));
 const get=name=>{const pr=j.meshes[lookup[name].mesh].primitives[0];return {pr,a:accessor(j,m.bin,pr.attributes.POSITION),n:accessor(j,m.bin,pr.attributes.NORMAL),c:accessor(j,m.bin,pr.attributes.COLOR_0),ind:accessor(j,m.bin,pr.indices)}};
 const mesh=()=>({a:[],c:[],ind:[]});
 function copy(g,s,accept=()=>true,fn=v=>v){const map=new Map();function idx(i){if(map.has(i))return map.get(i);const k=g.a.length/3;g.a.push(...fn(Array.from(s.a.slice(i*3,i*3+3))));g.c.push(...s.c.slice(i*3,i*3+3));map.set(i,k);return k}for(let i=0;i<s.ind.length;i+=3){const tri=Array.from(s.ind.slice(i,i+3));if(tri.every(k=>accept(k,s)))g.ind.push(...tri.map(idx))}}
 function curve(a,b,c,d,t){return a.map((v,k)=>.5*((2*b[k])+(-v+c[k])*t+(2*v-5*b[k]+4*c[k]-d[k])*t*t+(-v+3*b[k]-3*c[k]+d[k])*t*t*t))}
 function sweep(g,control,radii,color,opts={}){
  const closed=opts.closed??false,N=opts.steps??(control.length-1)*5,S=opts.sides??12,start=g.a.length/3;
  function evalAt(u){const n=control.length,step=u*(closed?n:n-1),i=Math.floor(step),t=step-i,at=k=>closed?control[(k%n+n)%n]:control[Math.max(0,Math.min(n-1,k))];return curve(at(i-1),at(i),at(i+1),at(i+2),t)}
  function radius(u){const n=radii.length,step=u*(closed?n:n-1),i=Math.floor(step),t=step-i,at=k=>closed?radii[(k%n+n)%n]:radii[Math.max(0,Math.min(n-1,k))];return at(i).map((v,k)=>v+(at(i+1)[k]-v)*t)}
  for(let i=0;i<=(closed?N-1:N);i++){const u=i/N,c=evalAt(u),t=norm(sub(evalAt(closed?u+.0001:Math.min(1,u+.0001)),evalAt(closed?u-.0001:Math.max(0,u-.0001)))),ref=opts.ref??[0,1,0],side=norm(cross(t,Math.abs(dot(t,ref))>.98?[0,0,1]:ref)),up=norm(cross(side,t)),rad=radius(u);for(let k=0;k<S;k++){const a=k/S*Math.PI*2;g.a.push(...add(c,add(scale(side,Math.cos(a)*rad[0]),scale(up,Math.sin(a)*rad[1]))));g.c.push(...color.map((v,k)=>v*(.95+.05*Math.sin(a))))}}
  for(let i=0;i<(closed?N:N);i++)for(let k=0;k<S;k++){const a=start+i*S+k,b=start+i*S+(k+1)%S,c=start+((i+1)%(closed?N:N+1))*S+k,d=start+((i+1)%(closed?N:N+1))*S+(k+1)%S;g.ind.push(a,c,b,b,c,d)}
  if(!closed){for(let e of [0,N]){let i=g.a.length/3;g.a.push(...evalAt(e/N));g.c.push(...color);for(let k=0;k<S;k++){let a=start+e*S+k,b=start+e*S+(k+1)%S;g.ind.push(...(e===0?[i,a,b]:[i,b,a]))}}}
 }
 function append(name,g){const pr=j.meshes[lookup[name].mesh].primitives[0];if(g.a.length/3>=65536)throw Error("too many vertices");let normals=new Float64Array(g.a.length),volume=0;for(let i=0;i<g.ind.length;i+=3){const [a,b,c]=g.ind.slice(i,i+3).map(k=>k*3),va=g.a.slice(a,a+3),vb=g.a.slice(b,b+3),vc=g.a.slice(c,c+3),n=cross(sub(vb,va),sub(vc,va));for(let k of [a,b,c])for(let h=0;h<3;h++)normals[k+h]+=n[h]}for(let i=0;i<normals.length;i+=3)normals.set(norm(Array.from(normals.slice(i,i+3))),i);
  function addAccessor(arr,type,component){const data=new Uint8Array(arr.buffer,arr.byteOffset,arr.byteLength),off=(m.bin.length+3)&~3,bin=new Uint8Array((off+data.length+3)&~3);bin.set(m.bin);bin.set(data,off);m.bin=bin;const view=j.bufferViews.length;j.bufferViews.push({buffer:0,byteOffset:off,byteLength:data.length,target:type==="SCALAR"?34963:34962});const a={bufferView:view,componentType:component,count:arr.length/(type==="VEC3"?3:1),type};if(type==="VEC3"&&arr===pos){a.min=[0,1,2].map(k=>{let x=Infinity;for(let i=k;i<arr.length;i+=3)x=Math.min(x,arr[i]);return x});a.max=[0,1,2].map(k=>{let x=-Infinity;for(let i=k;i<arr.length;i+=3)x=Math.max(x,arr[i]);return x})}j.accessors.push(a);return j.accessors.length-1}
  const pos=Float32Array.from(g.a);pr.attributes.POSITION=addAccessor(pos,"VEC3",5126);pr.attributes.NORMAL=addAccessor(Float32Array.from(normals),"VEC3",5126);pr.attributes.COLOR_0=addAccessor(Float32Array.from(g.c),"VEC3",5126);pr.indices=addAccessor(Uint16Array.from(g.ind),"SCALAR",5123);j.buffers[0].byteLength=m.bin.length;
 }
 const bone=[.72,.49,.39],dark=[.32,.18,.14],rib=get("RibcagePivot_surface"),rg=mesh();
 // Keep vertebral components from original, replace welded rib shell with individually shaped ribs.
 // The spine is rebuilt as continuous geometry below; no clipped residual triangles.
 const widths=[.168,.195,.184,.155,.108].map(v=>v*settings.ribWidth);
 for(let k=0;k<5;k++){let y=.112-k*.052,w=widths[k],z=.128-k*.007,front=y-.044-k*.004;
  for(let sign of [-1,1]){
   const ctrl=[[sign*.035,y,-.071],[sign*w*.55,y+.004,-.071],[sign*w*.93,y-.012,-.027],[sign*w,y-.033,.040],[sign*w*.66,front-.012,.105],[sign*(k===4?.045:.012),front+.002,z]];
   const rr=[.012,.018,.019,.018,.014,.010].map(v=>[v*settings.ribThickness,v*.78*settings.ribThickness]);sweep(rg,ctrl,rr,bone,{steps:30,sides:12});
  }
 }
 // Clavicular arches and sternum, not a single giant rib block.
 for(const sign of [-1,1])sweep(rg,[[sign*.018,.122,.092],[sign*.085,.146,.073],[sign*.159,.140,.025],[sign*.218,.083,.007]],[[.017,.014],[.019,.015],[.018,.014],[.013,.012]],bone,{steps:18});
 sweep(rg,[[0,.123,.108],[0,.082,.137],[0,.025,.129],[0,-.041,.121],[0,-.105,.108]],[[.018,.027],[.021,.026],[.019,.022],[.016,.017],[.006,.009]],bone,{ref:[1,0,0],steps:25});
 // Vertebral column closes rear continuity.
 sweep(rg,[[0,-.235,-.035],[0,-.12,-.034],[0,-.02,-.041],[0,.09,-.04],[0,.181,-.031]],[[.024,.023],[.026,.025],[.027,.024],[.025,.023],[.023,.021]],dark,{ref:[1,0,0],steps:22});for(let i=0;i<7;i++){const y=-.20+i*.054;sweep(rg,[[0,y-.012,-.034],[0,y,-.036],[0,y+.013,-.037]],[[.023,.022],[.031,.028],[.023,.022]],bone.map(v=>v*.82),{ref:[1,0,0],steps:6,sides:10});}append("RibcagePivot_surface",rg);
 const pelvis=get("PelvisPivot_surface"),pg=mesh();copy(pg,pelvis,(i,s)=>s.a[i*3+1]>.154 && Math.abs(s.a[i*3])<.057);
 // Sacrum and paired iliac wings with genuine enclosed obturator openings.
 sweep(pg,[[0,.168,-.064],[0,.115,-.065],[0,.058,-.055],[0,.015,-.033]],[[.040,.032],[.064,.038],[.050,.031],[.022,.019]],bone,{ref:[1,0,0],steps:20});
 for(const sign of [-1,1]){
  const x=sign;const c=[[x*.099,.025,.009],[x*.123,.061,.037],[x*.084,.074,.046],[x*.040,.032,.047],[x*.052,-.018,.051],[x*.098,-.024,.016]];
  const rr=[[.021,.022],[.025,.021],[.020,.016],[.016,.014],[.015,.015],[.021,.017]];
  sweep(pg,c,rr,bone,{closed:true,steps:36,ref:[0,0,1],sides:12});
  // Flared iliac blade: wide, flattened, curved surface joins sacrum and acetabulum.
  sweep(pg,[[x*.042,.104,-.059],[x*.077,.128,-.046],[x*.122,.130,-.015],[x*.155,.116,.023],[x*.145,.080,.039],[x*.109,.040,.014]],[[.024,.019],[.044,.020],[.049,.022],[.042,.021],[.031,.023],[.024,.022]],bone,{steps:32,sides:16,ref:[0,0,1]});
  sweep(pg,[[x*.040,.027,.047],[x*.020,.008,.065],[0,.006,.067]],[[.016,.014],[.015,.014],[.011,.013]],bone,{steps:12,sides:10});
 }append("PelvisPivot_surface",pg);
 const h=get("Head_surface"),hg=mesh(),headAcc=j.accessors[h.pr.attributes.POSITION],min=headAcc.min[1],max=headAcc.max[1];
 copy(hg,h,()=>true,v=>{let [x,y,z]=v;const oldY=y;const w=Math.exp(-1*(((Math.abs(x)-.067)/.057)**2+((y-.124)/.069)**2))*Math.max(0,Math.min(1,(z-.035)/.06)); // reduce orbit neighborhood symmetrically
 const cx=Math.sign(x)*.067;x=cx+(x-cx)*(1-settings.orbit*w);y=.124+(y-.124)*(1-settings.orbit*w*.8);
 // Keep original cranial apex, reserve lower vertical space for articulated-looking jaw.
 const lower=.034; y=lower+(y-min)*(max-lower)/(max-min);
 const taper=Math.max(0,Math.min(1,(.13-oldY)/.13));x*=1-.10*taper;return [x,y,z]});
 const jawY=min+.017;
 sweep(hg,[[-.070,.085,-.004],[-.074,.043,.040],[-.049,jawY+.010,.083],[0,jawY,.101],[.049,jawY+.010,.083],[.074,.043,.040],[.070,.085,-.004]],[[.014,.018],[.015,.019],[.013,.013],[.014,.016],[.013,.013],[.015,.019],[.014,.018]],bone,{steps:36,sides:12});
 for(let k=-2;k<=2;k++){const x=k*.017,z=.103-.002*k*k;sweep(hg,[[x,jawY+.010,z],[x,jawY+.025,z],[x,jawY+.035,z]],[[.007,.007],[.008,.007],[.005,.005]],bone,{ref:[1,0,0],steps:6,sides:8})}
 sweep(hg,[[0,.067,-.035],[0,.040,-.029],[0,.005,-.012]],[[.028,.025],[.026,.023],[.020,.018]],bone,{ref:[1,0,0],steps:12,sides:12});
 // Normalize head envelope exactly to preserve head count; all local geometry shares the original Head pivot.
 let ymin=Infinity,ymax=-Infinity;for(let i=1;i<hg.a.length;i+=3){ymin=Math.min(ymin,hg.a[i]);ymax=Math.max(ymax,hg.a[i])}for(let i=1;i<hg.a.length;i+=3)hg.a[i]=min+(hg.a[i]-ymin)*(max-min)/(ymax-ymin);append("Head_surface",hg);
 // Distinct paired bones of forearm and lower leg; taper into existing joint surfaces.
 for(const side of ["L","R"]){const sign=side==="L"?-1:1;for(const [part,child,off,rad] of [["Knee","Ankle",[sign*.029,0,-.008],.010],["Elbow","Wrist",[sign*.010,0,.026],.010]]){const name=part+"_"+side+"_surface",sg=mesh(),origPart=get(name),d=lookup[child+"_"+side].translation;copy(sg,origPart);const ctrl=[scale(d,.09),add(scale(d,.26),scale(off,.8)),add(scale(d,.53),off),add(scale(d,.77),scale(off,.7)),scale(d,.94)];sweep(sg,ctrl,[[rad*.7,rad*.65],[rad,rad*.8],[rad*.82,rad*.68],[rad*.76,rad*.65],[rad*.65,rad*.6]],bone,{steps:24,sides:10});append(name,sg)}}
 // Recompute full envelope and keep floor anchored. Mesh part names/pivots remain unchanged.
 const bb=bounds(j,m.bin);lookup.PelvisPivot.translation[1]-=bb.min[1];j.asset.extras={...j.asset.extras,revision:"high-local-shape-pass2",settings,goal:goal.normalized};return m
}

function render(models){const W=840,H=760,pix=new Uint8Array(W*H*3),depth=new Float32Array(W*H);depth.fill(-Infinity);for(let i=0;i<W*H;i++){pix[i*3]=235;pix[i*3+1]=232;pix[i*3+2]=224}
function view(m,cx,y0,ang){const s=120,cs=Math.cos(ang),sn=Math.sin(ang);for(const {a,n,c,ind,t} of surfaces(m.j,m.bin)){let vs=[];for(let i=0;i<a.length;i+=3){let x=a[i]+t[0],y=a[i+1]+t[1],z=a[i+2]+t[2],nx=n[i]*cs-n[i+2]*sn,nz=n[i]*sn+n[i+2]*cs,shade=.69+.31*Math.max(0,-.35*nx+.8*n[i+1]+.55*nz);vs.push([cx+s*(x*cs-z*sn),y0-s*y,x*sn+z*cs,...[c[i],c[i+1],c[i+2]].map(q=>Math.min(255,Math.pow(Math.max(0,q*shade),1/2.2)*255))])}for(let k=0;k<ind.length;k+=3){let A=vs[ind[k]],B=vs[ind[k+1]],C=vs[ind[k+2]],ar=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);if(Math.abs(ar)<1e-7)continue;for(let y=Math.max(0,Math.floor(Math.min(A[1],B[1],C[1])));y<=Math.min(H-1,Math.ceil(Math.max(A[1],B[1],C[1])));y++)for(let x=Math.max(0,Math.floor(Math.min(A[0],B[0],C[0])));x<=Math.min(W-1,Math.ceil(Math.max(A[0],B[0],C[0])));x++){let u=((B[0]-x-.5)*(C[1]-y-.5)-(B[1]-y-.5)*(C[0]-x-.5))/ar,v=((C[0]-x-.5)*(A[1]-y-.5)-(C[1]-y-.5)*(A[0]-x-.5))/ar,w=1-u-v;if(u<0||v<0||w<0)continue;let q=y*W+x,z=u*A[2]+v*B[2]+w*C[2];if(z<=depth[q])continue;depth[q]=z;for(let j=0;j<3;j++)pix[q*3+j]=u*A[j+3]+v*B[j+3]+w*C[j+3]}}}}
for(let row=0;row<3;row++){let y=250+row*252;for(let x=8;x<W-8;x++){let i=(y*W+x)*3;pix[i]=pix[i+1]=pix[i+2]=170}for(let k=0;k<models.length;k++)view(models[k],W/models.length*(k+.5),y-2,[0,Math.PI/2,Math.PI/4][row])}
let raw=new Uint8Array(H*(1+W*3));for(let y=0;y<H;y++)raw.set(pix.subarray(y*W*3,(y+1)*W*3),y*(1+W*3)+1);const z=[120,1];let a=1,b=0;for(let i=0;i<raw.length;i+=65535){let len=Math.min(65535,raw.length-i);z.push(i+len===raw.length?1:0,len&255,len>>8,(~len)&255,((~len)>>8)&255);for(let k=i;k<i+len;k++){let x=raw[k];z.push(x);a=(a+x)%65521;b=(b+a)%65521}}z.push(b>>8,b&255,a>>8,a&255);let o=[137,80,78,71,13,10,26,10];const be=n=>[n>>>24,n>>>16&255,n>>>8&255,n&255];function chunk(type,data){o.push(...be(data.length));let crc=0xffffffff;for(let c of type){let v=c.charCodeAt(0);o.push(v);crc^=v;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}for(let v of data){o.push(v);crc^=v;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}o.push(...be((crc^0xffffffff)>>>0))}chunk("IHDR",[...be(W),...be(H),8,2,0,0,0]);chunk("IDAT",z);chunk("IEND",[]);return Uint8Array.from(o)}


const dir='docs/references/skeleton-proportions/';
const src=Uint8Array.from(fs.readFileSync('assets/models/skeleton/skeleton_guard.glb'));
const goal=JSON.parse(fs.readFileSync(dir+'body-targets.json','utf8')).high;
const settings={"knee":0.31,"ribWidth":1.025,"ribThickness":1.18,"orbit":0.36};
const result=shapeStudy(src,goal,settings);
fs.writeFileSync(dir+'skeleton_high_shape_pass2.glb',pack(result.j,result.bin));
fs.writeFileSync(dir+'high-shape-comparison.png',render(['skeleton_high_proportion.glb','skeleton_high_shape_pass1.glb'].map(x=>parse(Uint8Array.from(fs.readFileSync(dir+x)))).concat(result)));
console.log(measure(result));

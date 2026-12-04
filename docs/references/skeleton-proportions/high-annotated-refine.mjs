// User annotated local deformation, two passes from same unchanged source. Run from repo root.
import fs from 'node:fs';
// Local adjustment from the user annotated screenshot. Run from repository root.

// Existing high mesh only, revised after actual render review. Run from repository root.

// Existing high mesh only. No topology or new geometry. Run from repository root.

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
function limb(root,child,L,T,J){let d=orig[by[child]].translation,len=Math.hypot(...d),u=norm(d);function f(v){let along=dot(v,u),x=along/len,t=Math.min(1,Math.max(0,(x-.18)/.64)),s=t*t*(3-2*t),bulge=Math.sin(Math.PI*t)**2;return add(scale(u,along+(L-1)*len*s),scale(sub(v,scale(u,along)),J))}deform(root+"_surface",f);shift(child,v=>scale(v,L))}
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



function annotated(bytes,cfg){
 const src=parse(bytes),m=parse(bytes),j=m.j,by=Object.fromEntries(j.nodes.map(n=>[n.name,n])),old=points(j);
 const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
 let count=0,minDet=Infinity;
 function deform(name,fn,which=()=>1){const pr=j.meshes[by[name].mesh].primitives[0],a=accessor(j,m.bin,pr.attributes.POSITION),n=accessor(j,m.bin,pr.attributes.NORMAL),lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);for(let i=0;i<a.length;i+=3){const v=Array.from(a.slice(i,i+3)),k=which(i/3),map=x=>fn(x,k),q=map(v),e=1e-5,cols=[0,1,2].map(k=>{let l=v.slice(),h=v.slice();l[k]-=e;h[k]+=e;return scale(sub(map(h),map(l)),.5/e)}),det=dot(cols[0],cross(cols[1],cols[2]));if(!(det>1e-5))throw Error("invalid Jacobian "+name+" "+det);minDet=Math.min(minDet,det);const nn=norm(add(add(scale(cross(cols[1],cols[2]),n[i]),scale(cross(cols[2],cols[0]),n[i+1])),scale(cross(cols[0],cols[1]),n[i+2])));a.set(q,i);n.set(nn,i);for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],a[i+k]);hi[k]=Math.max(hi[k],a[i+k])}count++}const acc=j.accessors[pr.attributes.POSITION];acc.min=lo;acc.max=hi}
 function componentMask(name){const pr=j.meshes[by[name].mesh].primitives[0],a=accessor(j,m.bin,pr.attributes.POSITION),ind=accessor(j,m.bin,pr.indices),p=Array.from({length:a.length/3},(_,i)=>i);function root(i){while(p[i]!==i){p[i]=p[p[i]];i=p[i]}return i}function join(a,b){p[root(a)]=root(b)}const weld=new Map();for(let i=0;i<p.length;i++){const key=Array.from(a.slice(i*3,i*3+3)).map(x=>Math.round(x*1e5)).join(",");if(weld.has(key))join(i,weld.get(key));else weld.set(key,i)}for(let i=0;i<ind.length;i+=3){join(ind[i],ind[i+1]);join(ind[i],ind[i+2])}const sizes={};for(let i=0;i<p.length;i++){let k=root(i);sizes[k]=(sizes[k]??0)+1}const main=+Object.keys(sizes).sort((a,b)=>sizes[b]-sizes[a])[0];return i=>root(i)===main?1:0}
 const ribMask=componentMask("RibcagePivot_surface");
 // Red/blue: rise toward sternum while retaining lateral shoulder endpoints. Green: lower central rib edge, retain spine/pelvis pivots.
 deform("RibcagePivot_surface",([x,y,z],shell)=>{if(!shell)return [x,y,z];const center=1-smooth((Math.abs(x)-.035)/.160),upper=smooth((y-.028)/.10),lower=smooth((.035-y)/.115);return [x,y+cfg.arch*center*upper-cfg.lower*lower*(.70+.30*center),z]},ribMask);
 // Orange: flare the medial/proximal shaft without moving the hip or knee joint centers.
 for(const side of ["L","R"]){const sign=side==="L"?-1:1,d=sub(old["Knee_"+side],old["Hip_"+side]),u=norm(d),len=Math.hypot(...d);deform("Hip_"+side+"_surface",v=>{const along=dot(v,u),t=along/len,rad=sub(v,scale(u,along)),w=smooth(t/.13)*(1-smooth((t-.20)/.31));const medial=clamp(-sign*rad[0]/.055);return add(scale(u,along),add(scale(rad,1+cfg.flare*w),[-sign*cfg.medial*w*(.40+.60*medial),0,0]))});
 // Red foot: keep sole and toe structure; lower ankle and stretch the existing shin to the new pivot.
 const ankle=by["Ankle_"+side],a=ankle.translation.slice(),b=add(a,[0,-cfg.ankleDrop,0]),ua=norm(a),ub=norm(b),axis=cross(ua,ub),co=dot(ua,ub),L=Math.hypot(...b)/Math.hypot(...a);
 deform("Knee_"+side+"_surface",v=>{const along=dot(v,ua),q=add(scale(ua,along*L),sub(v,scale(ua,along)));return add(add(scale(q,co),cross(axis,q)),scale(axis,dot(axis,q)/(1+co)))});
 ankle.translation=b;const h=old["Ankle_"+side][1];deform("Ankle_"+side+"_surface",([x,y,z])=>{const front=smooth((z-.045)/.11);return [x*(1+cfg.toeWidth*front),y*((h-cfg.ankleDrop)/h),z]});
 }
 const bb=bounds(j,m.bin);by.PelvisPivot.translation[1]-=bb.min[1];j.asset.extras={...j.asset.extras,revision:"high-user-annotated-local-deformation-v2",annotated:cfg};
 preserved(src,m);if(JSON.stringify(src.j.meshes)!==JSON.stringify(j.meshes)||src.bin.length!==m.bin.length)throw Error("topology changed");
 const stats=measure(m);if(Math.abs(stats.height-1.9)>.001||Math.abs(stats.heads-7)>.01||Math.abs(stats.ground)>1e-6)throw Error("height/heads "+JSON.stringify(stats));
 return {m,stats,count,minDet}
}
function render(models){const W=1080,H=960,pix=new Uint8Array(W*H*3),depth=new Float32Array(W*H);depth.fill(-Infinity);for(let i=0;i<W*H;i++){pix[i*3]=235;pix[i*3+1]=232;pix[i*3+2]=224}
function view(m,cx,y0,ang){const s=158,cs=Math.cos(ang),sn=Math.sin(ang);for(const {a,n,c,ind,t} of surfaces(m.j,m.bin)){let vs=[];for(let i=0;i<a.length;i+=3){let x=a[i]+t[0],y=a[i+1]+t[1],z=a[i+2]+t[2],nx=n[i]*cs-n[i+2]*sn,nz=n[i]*sn+n[i+2]*cs,shade=.69+.31*Math.max(0,-.35*nx+.8*n[i+1]+.55*nz);vs.push([cx+s*(x*cs-z*sn),y0-s*y,x*sn+z*cs,...[c[i],c[i+1],c[i+2]].map(q=>Math.min(255,Math.pow(Math.max(0,q*shade),1/2.2)*255))])}for(let k=0;k<ind.length;k+=3){let A=vs[ind[k]],B=vs[ind[k+1]],C=vs[ind[k+2]],ar=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);if(Math.abs(ar)<1e-7)continue;for(let y=Math.max(0,Math.floor(Math.min(A[1],B[1],C[1])));y<=Math.min(H-1,Math.ceil(Math.max(A[1],B[1],C[1])));y++)for(let x=Math.max(0,Math.floor(Math.min(A[0],B[0],C[0])));x<=Math.min(W-1,Math.ceil(Math.max(A[0],B[0],C[0])));x++){let u=((B[0]-x-.5)*(C[1]-y-.5)-(B[1]-y-.5)*(C[0]-x-.5))/ar,v=((C[0]-x-.5)*(A[1]-y-.5)-(C[1]-y-.5)*(A[0]-x-.5))/ar,w=1-u-v;if(u<0||v<0||w<0)continue;let q=y*W+x,z=u*A[2]+v*B[2]+w*C[2];if(z<=depth[q])continue;depth[q]=z;for(let j=0;j<3;j++)pix[q*3+j]=u*A[j+3]+v*B[j+3]+w*C[j+3]}}}}
for(let row=0;row<3;row++){let y=313+row*320;for(let x=8;x<W-8;x++){let i=(y*W+x)*3;pix[i]=pix[i+1]=pix[i+2]=170}for(let k=0;k<models.length;k++)view(models[k],W/models.length*(k+.5),y-2,[0,Math.PI/2,Math.PI/4][row])}
let raw=new Uint8Array(H*(1+W*3));for(let y=0;y<H;y++)raw.set(pix.subarray(y*W*3,(y+1)*W*3),y*(1+W*3)+1);const z=[120,1];let a=1,b=0;for(let i=0;i<raw.length;i+=65535){let len=Math.min(65535,raw.length-i);z.push(i+len===raw.length?1:0,len&255,len>>8,(~len)&255,((~len)>>8)&255);for(let k=i;k<i+len;k++){let x=raw[k];z.push(x);a=(a+x)%65521;b=(b+a)%65521}}z.push(b>>8,b&255,a>>8,a&255);let o=[137,80,78,71,13,10,26,10];const be=n=>[n>>>24,n>>>16&255,n>>>8&255,n&255];function chunk(type,data){o.push(...be(data.length));let crc=0xffffffff;for(let c of type){let v=c.charCodeAt(0);o.push(v);crc^=v;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}for(let v of data){o.push(v);crc^=v;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}o.push(...be((crc^0xffffffff)>>>0))}chunk("IHDR",[...be(W),...be(H),8,2,0,0,0]);chunk("IDAT",z);chunk("IEND",[]);return Uint8Array.from(o)}




const dir='docs/references/skeleton-proportions/';
const bytes=Uint8Array.from(fs.readFileSync(dir+'skeleton_high_reference.glb'));
const result=annotated(bytes,{"arch":0.055,"lower":0.035,"flare":0.27,"medial":0.012,"ankleDrop":0.038,"toeWidth":0.1});
fs.writeFileSync(dir+'skeleton_high_annotated.glb',pack(result.m.j,result.m.bin));
fs.writeFileSync(dir+'high-annotated-comparison.png',render([parse(bytes),parse(Uint8Array.from(fs.readFileSync(dir+'skeleton_high_annotated_pass1.glb'))),result.m]));
console.log(result.stats,result.count,result.minDet);

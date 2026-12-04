import fs from 'node:fs';
// Rank refinement review. Existing geometry and local mesh identities retained.
function parse(bytes){const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),jl=d.getUint32(12,true);return {j:JSON.parse(String.fromCharCode(...bytes.slice(20,20+jl))),bin:bytes.slice(28+jl)}}
function pack(j,bin){let js=JSON.stringify(j);let l=(js.length+3)&~3;let o=new Uint8Array(28+l+bin.length),d=new DataView(o.buffer);[0x46546c67,2,o.length,l,0x4e4f534a].forEach((v,i)=>d.setUint32(4*i,v,true));o.fill(32,20,20+l);for(let i=0;i<js.length;i++)o[20+i]=js.charCodeAt(i);d.setUint32(20+l,bin.length,true);d.setUint32(24+l,0x004e4942,true);o.set(bin,28+l);return o}
function accessor(j,b,i){let a=j.accessors[i],v=j.bufferViews[a.bufferView],off=(v.byteOffset??0)+(a.byteOffset??0),n=a.count*(a.type==="VEC3"?3:1);if(a.componentType===5126)return new Float32Array(b.buffer,b.byteOffset+off,n);if(a.componentType===5123)return new Uint16Array(b.buffer,b.byteOffset+off,n);throw Error("Unexpected accessor")}
function surfaces(j,b){let out=[];function visit(i,origin){let node=j.nodes[i],t=add(origin,node.translation??[0,0,0]);if(node.mesh!==undefined)for(let p of j.meshes[node.mesh].primitives){let a=accessor(j,b,p.attributes.POSITION),n=accessor(j,b,p.attributes.NORMAL),c=accessor(j,b,p.attributes.COLOR_0),ind=accessor(j,b,p.indices);out.push({a,n,c,ind,t})}for(let k of node.children??[])visit(k,t)}for(let i of j.scenes[j.scene??0].nodes)visit(i,[0,0,0]);return out}
function bounds(j,b){let min=[Infinity,Infinity,Infinity],max=min.map(x=>-x);for(let {a,t} of surfaces(j,b))for(let i=0;i<a.length;i++) {let k=i%3,x=a[i]+t[k];min[k]=Math.min(min[k],x);max[k]=Math.max(max[k],x)}return {min,max,height:max[1]-min[1]}}
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),
add=(a,b)=>a.map((x,i)=>x+b[i]),
sub=(a,b)=>a.map((x,i)=>x-b[i]),
mul=(a,b)=>a.map((x,i)=>x*b[i]),
scale=(a,k)=>a.map(x=>x*k),
norm=a=>scale(a,1/(Math.hypot(...a)||1)),
cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];



function points(j){const pts={};function rec(i,t){const n=j.nodes[i];t=add(t,n.translation??[0,0,0]);pts[n.name]=t;for(const c of n.children??[])rec(c,t)}for(const i of j.scenes[j.scene??0].nodes)rec(i,[0,0,0]);return pts}
function measure(m){const {j,bin}=m,pts=points(j),bb=bounds(j,bin),node=j.nodes.find(n=>n.name==="Head_surface"),a=j.accessors[j.meshes[node.mesh].primitives[0].attributes.POSITION],h=bb.height, skull=a.max.map((v,k)=>v-a.min[k]);const avgY=(a,b)=>(pts[a][1]+pts[b][1])/2-bb.min[1];return {height:h,ground:bb.min[1],skull,heads:h/skull[1],shoulderSpan:(pts.Shoulder_R[0]-pts.Shoulder_L[0])/h,shoulderY:avgY("Shoulder_L","Shoulder_R")/h,hipY:avgY("Hip_L","Hip_R")/h,kneeY:avgY("Knee_L","Knee_R")/h,ankleY:avgY("Ankle_L","Ankle_R")/h}}
function preserved(src,m){if(JSON.stringify(src.j.nodes.map(n=>[n.name,n.children,n.mesh]))!==JSON.stringify(m.j.nodes.map(n=>[n.name,n.children,n.mesh])))throw Error("hierarchy changed");for(const mesh of src.j.meshes)for(const p of mesh.primitives)for(const id of [p.indices,p.attributes.COLOR_0]){const a=src.j.accessors[id],v=src.j.bufferViews[a.bufferView],off=(v.byteOffset??0)+(a.byteOffset??0),len=a.count*(a.type==="VEC3"?12:2);for(let i=off;i<off+len;i++)if(src.bin[i]!==m.bin[i])throw Error("color/index bytes changed")}}

function sculpt(bytes,cfg){
 const src=parse(bytes),m=parse(bytes),{j,bin}=m,by=Object.fromEntries(j.nodes.map(n=>[n.name,n])),old=points(j),pre=measure(src);
 if(j.nodes.some(n=>n.rotation||n.scale||n.matrix))throw Error("Unexpected transforms");
 const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x)},bell=(x,c,w)=>Math.exp(-Math.pow((x-c)/w,2));
 let minDet=Infinity,count=0;
 function deform(name,fn){const p=j.meshes[by[name].mesh].primitives[0],a=accessor(j,bin,p.attributes.POSITION),n=accessor(j,bin,p.attributes.NORMAL),lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);for(let i=0;i<a.length;i+=3){const v=Array.from(a.slice(i,i+3)),q=fn(v),e=1e-5,cols=[0,1,2].map(k=>{let l=v.slice(),h=v.slice();l[k]-=e;h[k]+=e;return scale(sub(fn(h),fn(l)),.5/e)}),det=dot(cols[0],cross(cols[1],cols[2]));if(!(det>1e-5))throw Error("invalid Jacobian "+name);minDet=Math.min(minDet,det);const nn=norm(add(add(scale(cross(cols[1],cols[2]),n[i]),scale(cross(cols[2],cols[0]),n[i+1])),scale(cross(cols[0],cols[1]),n[i+2])));a.set(q,i);n.set(nn,i);for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],a[i+k]);hi[k]=Math.max(hi[k],a[i+k])}count++}const acc=j.accessors[p.attributes.POSITION];acc.min=lo;acc.max=hi}

 // Preserve the crown and chin height and existing tooth silhouette; no new parts.
 deform("Head_surface",([x,y,z])=>{
  const t=clamp((y+.0073)/.2625),dome=smooth((t-.53)/.43),cheek=bell(t,.32,.20)*smooth((t-.10)/.15),front=smooth((z-.015)/.10),lateral=bell(Math.abs(x),.076,.04);
  return [x*(1-cfg.dome*dome+cfg.cheek*cheek),y-cfg.brow*front*lateral*bell(t,.57,.12)*smooth((t-.18)/.12)*(1-smooth((t-.8)/.15)),z*(1-cfg.back*dome*smooth(-z/.10))];
 });
 // Upper cage expansion with central-spine protection and lower taper.
 deform("RibcagePivot_surface",([x,y,z])=>{
  const outer=smooth(Math.abs(x)/.085),upper=smooth((y+.015)/.14),lower=1-smooth((y+.14)/.13);
  return [x*(1+outer*(cfg.ribUpper*upper-cfg.ribLower*lower)),y,z*(1+cfg.chestDepth*outer*upper)];
 });
 deform("PelvisPivot_surface",([x,y,z])=>{const top=smooth((y-.025)/.13),side=smooth(Math.abs(x)/.10);return [x*(1+cfg.pelvis*side*(2*top-1)),y,z*(1-.035*side*(1-top))]});
 function limb(name,d,b,sign,profile,curve){
  const L=Math.hypot(...d),N=Math.hypot(...b),u=norm(d),v=norm(b),axis=cross(u,v),co=dot(u,v);
  deform(name,p=>{const s=dot(p,u),t=clamp(s/L),shift=smooth((t-.12)/.76),r=sub(p,scale(u,s)),end=bell(t,.12,.15)+bell(t,.87,.14),middle=bell(t,.51,.26),f=1+profile[0]*end+profile[1]*middle,q=add(add(scale(u,s+(N-L)*shift),scale(r,f)),[sign*curve*Math.sin(Math.PI*t)**2,0,0]);return add(add(scale(q,co),cross(axis,q)),scale(axis,dot(axis,q)/(1+co)))});
 }
 for(const side of ["L","R"]){const sign=side==="L"?-1:1,S=by["Shoulder_"+side],E=by["Elbow_"+side],W=by["Wrist_"+side],K=by["Knee_"+side],A=by["Ankle_"+side];
  const d1=E.translation.slice(),d2=W.translation.slice();
  S.translation=add(S.translation,[sign*cfg.shoulder,.006,-.012]);
  const b1=add(d1,[-sign*cfg.armSplay,-cfg.armReach,.006]),b2=add(d2,[-sign*cfg.foreSplay,-cfg.armReach,.007]);
  limb("Shoulder_"+side+"_surface",d1,b1,sign,[cfg.joints,cfg.armMass],cfg.curve);
  limb("Elbow_"+side+"_surface",d2,b2,sign,[cfg.joints*.65,cfg.armMass*.85],cfg.curve*.60);
  E.translation=b1;W.translation=b2;
  limb("Hip_"+side+"_surface",K.translation,K.translation,sign,[cfg.joints*.60,cfg.legMass],cfg.curve);
  limb("Knee_"+side+"_surface",A.translation,A.translation,sign,[cfg.joints*.55,cfg.legMass*.65],-cfg.curve*.65);
 }
 const stats=measure(m),p=points(j);preserved(src,m);if(JSON.stringify(src.j.meshes)!==JSON.stringify(j.meshes)||src.bin.length!==bin.length)throw Error("topology changed");
 if(Math.abs(stats.height-pre.height)>1e-6||Math.abs(stats.heads-pre.heads)>1e-6||Math.abs(stats.ground)>1e-6)throw Error("height/heads/ground changed "+JSON.stringify(stats));
 for(const n of Object.keys(old))if(/^(PelvisPivot|Waist|RibcagePivot|NeckPivot|Head|Hip_[LR]|Knee_[LR]|Ankle_[LR])$/.test(n)&&Math.hypot(...sub(old[n],p[n]))>1e-9)throw Error("locked pivot changed "+n);
 for(const node of j.nodes)if(node.mesh!==undefined&&/^(Ankle_.*_surface|NeckPivot_surface|Palm_.*|Fingers3_.*|Thumb_.*)$/.test(node.name))for(const pr of j.meshes[node.mesh].primitives)for(const id of [pr.attributes.POSITION,pr.attributes.NORMAL]){const a=accessor(j,bin,id),b=accessor(src.j,src.bin,id);if(a.some((v,i)=>v!==b[i]))throw Error("locked mesh changed "+node.name)}
 let small=[0,0],vertices=0,triangles=0;for(const [k,model] of [src,m].entries())for(const {a,n,ind} of surfaces(model.j,model.bin)){if(a.some(x=>!Number.isFinite(x))||n.some(x=>!Number.isFinite(x)))throw Error("nonfinite");for(let i=0;i<n.length;i+=3)if(Math.abs(Math.hypot(...n.slice(i,i+3))-1)>.003)throw Error("nonunit normal");for(let i=0;i<ind.length;i+=3){const [u,v,w]=[ind[i],ind[i+1],ind[i+2]];if(Math.max(u,v,w)>=a.length/3)throw Error("bad index");if(Math.hypot(...cross(sub(Array.from(a.slice(v*3,v*3+3)),Array.from(a.slice(u*3,u*3+3))),sub(Array.from(a.slice(w*3,w*3+3)),Array.from(a.slice(u*3,u*3+3)))))<1e-10)small[k]++}if(k===1){vertices+=a.length/3;triangles+=ind.length/3}}
 if(small[1]>small[0])throw Error("new tiny faces");

 j.asset.extras={...j.asset.extras,revision:"high-rank-form-refinement",source:"skeleton_high_eight_head.glb",sculpt:cfg};
 return {m,stats,pre,count,minDet,vertices,triangles,small};
}
function render(models){const W=660,H=750,pix=new Uint8Array(W*H*3),depth=new Float32Array(W*H);depth.fill(-Infinity);for(let i=0;i<W*H;i++){pix[i*3]=235;pix[i*3+1]=232;pix[i*3+2]=224}
function view(m,cx,y0,ang){const s=110,cs=Math.cos(ang),sn=Math.sin(ang);for(const {a,n,c,ind,t} of surfaces(m.j,m.bin)){let vs=[];for(let i=0;i<a.length;i+=3){let x=a[i]+t[0],y=a[i+1]+t[1],z=a[i+2]+t[2],nx=n[i]*cs-n[i+2]*sn,nz=n[i]*sn+n[i+2]*cs,shade=.69+.31*Math.max(0,-.35*nx+.8*n[i+1]+.55*nz);vs.push([cx+s*(x*cs-z*sn),y0-s*y,x*sn+z*cs,...[c[i],c[i+1],c[i+2]].map(q=>Math.min(255,Math.pow(Math.max(0,q*shade),1/2.2)*255))])}for(let k=0;k<ind.length;k+=3){let A=vs[ind[k]],B=vs[ind[k+1]],C=vs[ind[k+2]],ar=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);if(Math.abs(ar)<1e-7)continue;for(let y=Math.max(0,Math.floor(Math.min(A[1],B[1],C[1])));y<=Math.min(H-1,Math.ceil(Math.max(A[1],B[1],C[1])));y++)for(let x=Math.max(0,Math.floor(Math.min(A[0],B[0],C[0])));x<=Math.min(W-1,Math.ceil(Math.max(A[0],B[0],C[0])));x++){let u=((B[0]-x-.5)*(C[1]-y-.5)-(B[1]-y-.5)*(C[0]-x-.5))/ar,v=((C[0]-x-.5)*(A[1]-y-.5)-(C[1]-y-.5)*(A[0]-x-.5))/ar,w=1-u-v;if(u<0||v<0||w<0)continue;let q=y*W+x,z=u*A[2]+v*B[2]+w*C[2];if(z<=depth[q])continue;depth[q]=z;for(let j=0;j<3;j++)pix[q*3+j]=u*A[j+3]+v*B[j+3]+w*C[j+3]}}}}
for(let row=0;row<3;row++){let y=243+row*250;for(let x=8;x<W-8;x++){let i=(y*W+x)*3;pix[i]=pix[i+1]=pix[i+2]=170}for(let k=0;k<models.length;k++)view(models[k],W/models.length*(k+.5),y-2,[0,Math.PI/2,Math.PI/4][row])}
let raw=new Uint8Array(H*(1+W*3));for(let y=0;y<H;y++)raw.set(pix.subarray(y*W*3,(y+1)*W*3),y*(1+W*3)+1);const z=[120,1];let a=1,b=0;for(let i=0;i<raw.length;i+=65535){let len=Math.min(65535,raw.length-i);z.push(i+len===raw.length?1:0,len&255,len>>8,(~len)&255,((~len)>>8)&255);for(let k=i;k<i+len;k++){let x=raw[k];z.push(x);a=(a+x)%65521;b=(b+a)%65521}}z.push(b>>8,b&255,a>>8,a&255);let o=[137,80,78,71,13,10,26,10];const be=n=>[n>>>24,n>>>16&255,n>>>8&255,n&255];function chunk(type,data){o.push(...be(data.length));let crc=0xffffffff;for(let c of type){let v=c.charCodeAt(0);o.push(v);crc^=v;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}for(let v of data){o.push(v);crc^=v;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}o.push(...be((crc^0xffffffff)>>>0))}chunk("IHDR",[...be(W),...be(H),8,2,0,0,0]);chunk("IDAT",z);chunk("IEND",[]);return Uint8Array.from(o)}






const dir='docs/references/skeleton-proportions/';
const read=n=>Uint8Array.from(fs.readFileSync(dir+n));
const bytes=read('skeleton_high_eight_head.glb');
const configs=[{"shoulder":0.025,"ribUpper":0.15,"ribLower":0.05,"chestDepth":0.04,"dome":0.025,"cheek":0.025,"back":0.015,"brow":0.003,"pelvis":0.04,"armSplay":0.02,"foreSplay":0.01,"armReach":0.01,"joints":0.07,"armMass":0.06,"legMass":0.045,"curve":0.0035},{"shoulder":0.028,"ribUpper":0.2,"ribLower":0.035,"chestDepth":0.065,"dome":0.035,"cheek":0.035,"back":0.025,"brow":0.004,"pelvis":0.045,"armSplay":0.022,"foreSplay":0.014,"armReach":0.016,"joints":0.075,"armMass":0.09,"legMass":0.065,"curve":0.0045}];
const results=configs.map(c=>sculpt(bytes,c));
for(const [i,r] of results.entries()){fs.writeFileSync(dir+(i?'skeleton_high_form.glb':'skeleton_high_form_pass1.glb'),pack(r.m.j,r.m.bin));const {m,...stats}=r;console.log(stats);}
fs.writeFileSync(dir+'high-form-comparison.png',render([parse(bytes),...results.map(r=>r.m)]));
fs.writeFileSync(dir+'high-form-tier-comparison.png',render([parse(read('skeleton_low_proportion.glb')),parse(read('skeleton_mid_proportion.glb')),results[1].m]));

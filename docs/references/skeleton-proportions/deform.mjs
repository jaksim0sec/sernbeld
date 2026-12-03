// Reproducible proportion prototypes, original rig unchanged.
import fs from 'node:fs';
function parse(bytes){const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),jl=d.getUint32(12,true);return {j:JSON.parse(String.fromCharCode(...bytes.slice(20,20+jl))),bin:bytes.slice(28+jl)}}
function pack(j,bin){let js=JSON.stringify(j);let l=(js.length+3)&~3;let o=new Uint8Array(28+l+bin.length),d=new DataView(o.buffer);[0x46546c67,2,o.length,l,0x4e4f534a].forEach((v,i)=>d.setUint32(4*i,v,true));o.fill(32,20,20+l);for(let i=0;i<js.length;i++)o[20+i]=js.charCodeAt(i);d.setUint32(20+l,bin.length,true);d.setUint32(24+l,0x004e4942,true);o.set(bin,28+l);return o}
function accessor(j,b,i){let a=j.accessors[i],v=j.bufferViews[a.bufferView],off=(v.byteOffset??0)+(a.byteOffset??0),n=a.count*(a.type==="VEC3"?3:1);if(a.componentType===5126)return new Float32Array(b.buffer,b.byteOffset+off,n);if(a.componentType===5123)return new Uint16Array(b.buffer,b.byteOffset+off,n);throw Error("Unexpected accessor")}
function surfaces(j,b){let out=[];function visit(i,origin){let node=j.nodes[i],t=add(origin,node.translation??[0,0,0]);if(node.mesh!==undefined)for(let p of j.meshes[node.mesh].primitives){let a=accessor(j,b,p.attributes.POSITION),n=accessor(j,b,p.attributes.NORMAL),c=accessor(j,b,p.attributes.COLOR_0),ind=accessor(j,b,p.indices);out.push({a,n,c,ind,t})}for(let k of node.children??[])visit(k,t)}for(let i of j.scenes[j.scene??0].nodes)visit(i,[0,0,0]);return out}
function bounds(j,b){let min=[Infinity,Infinity,Infinity],max=min.map(x=>-x);for(let {a,t} of surfaces(j,b))for(let i=0;i<a.length;i++) {let k=i%3,x=a[i]+t[k];min[k]=Math.min(min[k],x);max[k]=Math.max(max[k],x)}return {min,max,height:max[1]-min[1]}}
function transform(bytes,p){let {j,bin}=parse(bytes),orig=JSON.parse(JSON.stringify(j.nodes)),by=Object.fromEntries(j.nodes.map((n,i)=>[n.name,i]));if(j.nodes.some(n=>n.rotation||n.scale||n.matrix))throw Error("Unexpected source transforms");let count=0;function deform(node,fn){let m=j.nodes[by[node]].mesh;if(m===undefined)throw Error(node);for(let pr of j.meshes[m].primitives){let pa=j.accessors[pr.attributes.POSITION],a=accessor(j,bin,pr.attributes.POSITION),n=accessor(j,bin,pr.attributes.NORMAL);let lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);for(let i=0;i<a.length;i+=3){let v=Array.from(a.slice(i,i+3)),q=fn(v),eps=1e-5;let cols=[0,1,2].map(k=>{let a=v.slice(),b=v.slice();a[k]+=eps;b[k]-=eps;return scale(sub(fn(a),fn(b)),.5/eps)});let det=dot(cols[0],cross(cols[1],cols[2]));if(!(det>0.00001))throw Error("Nonpositive Jacobian "+node);let nn=norm(add(add(scale(cross(cols[1],cols[2]),n[i]),scale(cross(cols[2],cols[0]),n[i+1])),scale(cross(cols[0],cols[1]),n[i+2])));a.set(q,i);n.set(nn,i);for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],a[i+k]);hi[k]=Math.max(hi[k],a[i+k])}count++}pa.min=lo;pa.max=hi}}
function shift(node,f){j.nodes[by[node]].translation=f(orig[by[node]].translation)}
function linear(node,s){deform(node,v=>mul(v,s))}
function limb(root,child,L,T){let d=orig[by[child]].translation,len=Math.hypot(...d),u=norm(d);function f(v){let along=dot(v,u),x=along/len,t=Math.min(1,Math.max(0,(x-.18)/.64)),s=t*t*(3-2*t),bulge=Math.sin(Math.PI*t)**2;return add(scale(u,along+(L-1)*len*s),scale(sub(v,scale(u,along)),1+(T-1)*bulge))}deform(root+"_surface",f);shift(child,v=>scale(v,L))}
linear("PelvisPivot_surface",p.pelvis);shift("Waist",v=>mul(v,p.pelvis));shift("RibcagePivot",v=>mul(v,p.rib));linear("RibcagePivot_surface",p.rib);shift("NeckPivot",v=>mul(v,p.rib));linear("NeckPivot_surface",p.neck);shift("Head",v=>mul(v,p.neck));linear("Head_surface",[p.head,p.head,p.head]);
for(let s of ["L","R"]){shift("Hip_"+s,v=>mul(v,p.pelvis));shift("Shoulder_"+s,v=>mul(v,p.rib));limb("Hip_"+s,"Knee_"+s,p.leg,p.shaft);limb("Knee_"+s,"Ankle_"+s,p.leg,p.shaft);limb("Shoulder_"+s,"Elbow_"+s,p.arm,p.shaft);limb("Elbow_"+s,"Wrist_"+s,p.arm,p.shaft);linear("Ankle_"+s+"_surface",Array(3).fill(p.foot));linear("Palm_"+s,Array(3).fill(p.hand));for(let joint of ["Fingers3","Thumb"]){shift(joint+"_"+s,v=>scale(v,p.hand));linear(joint+"_"+s+".001",Array(3).fill(p.hand))}}
let b=bounds(j,bin);j.nodes[by.PelvisPivot].translation[1]-=b.min[1];j.asset.extras={...(j.asset.extras??{}),proportionPrototype:true,source:"skeleton_guard.glb",preset:p};return {j,bin,count,bounds:bounds(j,bin)}}
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),
add=(a,b)=>a.map((x,i)=>x+b[i]),
sub=(a,b)=>a.map((x,i)=>x-b[i]),
mul=(a,b)=>a.map((x,i)=>x*b[i]),
scale=(a,k)=>a.map(x=>x*k),
norm=a=>scale(a,1/(Math.hypot(...a)||1)),
cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const presets={
  king: {leg:2.26,arm:1.91,shaft:1.3,pelvis:[1.38,1.64,1.26],rib:[1.52,1.72,1.38],neck:[1.24,1.53,1.23],head:.88,hand:1.1,foot:1.21},
  warden: {leg:3.55,arm:3.24,shaft:1.92,pelvis:[2.7,2.43,2.27],rib:[3.14,2.81,2.84],neck:[1.68,1.83,1.66],head:1.39,hand:1.79,foot:2.04},
  "mid": {
    "leg": 1.4,
    "arm": 1.36,
    "shaft": 1.18,
    "pelvis": [
      1.22,
      1.3,
      1.14
    ],
    "rib": [
      1.34,
      1.26,
      1.19
    ],
    "neck": [
      1.08,
      1.13,
      1.08
    ],
    "head": 0.95,
    "hand": 1.05,
    "foot": 1.08
  },
  "high": {
    "leg": 1.88,
    "arm": 1.72,
    "shaft": 1.43,
    "pelvis": [
      1.43,
      1.55,
      1.28
    ],
    "rib": [
      1.68,
      1.54,
      1.42
    ],
    "neck": [
      1.24,
      1.32,
      1.24
    ],
    "head": 0.96,
    "hand": 1.13,
    "foot": 1.2
  }
};
const source=Uint8Array.from(fs.readFileSync(process.argv[2]??'assets/models/skeleton/skeleton_guard.glb'));
for(const [name,preset] of Object.entries(presets)){const model=transform(source,preset);fs.writeFileSync((process.argv[3]??'.')+'/skeleton_'+name+'.glb',pack(model.j,model.bin));console.log(name,model.bounds,model.count);}

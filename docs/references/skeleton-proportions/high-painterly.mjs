import fs from 'node:fs';
// Color-only independent high-rank studies; no geometry or runtime changes.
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
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
const srgb=x=>x<=.0031308?12.92*x:1.055*Math.pow(x,1/2.4)-.055;
const linear=x=>x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4);
function repaint(bytes,style){
 const src=parse(bytes),m=parse(bytes),{j,bin}=m;let changed=0,protectedDark=0,min=1,max=0,allowed=new Uint8Array(bin.length);
 const palette=style===1?[[.34,.31,.32],[.58,.53,.50],[.79,.74,.65],[.94,.91,.82],[.99,.97,.89]]:[[.30,.29,.32],[.53,.49,.49],[.76,.71,.64],[.94,.90,.80],[.99,.97,.88]];
 const stops=[.21,.40,.61,.78,.94];
 function ramp(t){for(let i=1;i<stops.length;i++)if(t<=stops[i])return mix(palette[i-1],palette[i],smooth(stops[i-1],stops[i],t));return palette[4]}
 for(const node of j.nodes){if(node.mesh===undefined)continue;
 for(const pr of j.meshes[node.mesh].primitives){
 const ai=pr.attributes.COLOR_0,acc=j.accessors[ai],bv=j.bufferViews[acc.bufferView],off=(bv.byteOffset??0)+(acc.byteOffset??0),a=accessor(j,bin,pr.attributes.POSITION),n=accessor(j,bin,pr.attributes.NORMAL),c=accessor(j,bin,ai),orig=accessor(src.j,src.bin,ai);
 if(acc.componentType!==5126||acc.type!=="VEC3"||bv.byteStride)throw Error("unsupported color format");
 allowed.fill(1,off,off+c.byteLength);
 for(let i=0;i<c.length;i+=3){
 const prev=Array.from(orig.slice(i,i+3)),display=prev.map(srgb),lum=.2126*display[0]+.7152*display[1]+.0722*display[2];
 // Retain eye cavities and original deep dark details exactly.
 if(lum<.27){protectedDark++;continue}
 const x=a[i],y=a[i+1],z=a[i+2],nx=n[i],ny=n[i+1],nz=n[i+2];
 // Broad, surface-locked plane accents rather than high-frequency noise.
 const head=node.name==="Head_surface",rib=node.name==="RibcagePivot_surface",neck=node.name==="NeckPivot_surface";
 const long=/^(Hip|Knee|Shoulder|Elbow)_[LR]_surface$/.test(node.name);
 let plane=0;
 if(head){plane=.025*smooth(.10,.21,y)*smooth(.15,.65,ny)-.035*smooth(.045,.105,Math.abs(x))*smooth(.005,.065,z)*(1-smooth(.09,.16,y));}
 else if(rib){plane=.025*smooth(.15,.75,nz)-.034*smooth(.15,.75,-ny);}
 else if(long){plane=.022*smooth(.18,.70,Math.abs(nx))-.023*smooth(.18,.7,-ny);}
 else if(!neck){plane=.018*smooth(.25,.75,ny)-.018*smooth(.25,.75,-ny);}
 const broad=(Math.sin(x*24+y*13+z*19)+.5*Math.sin(x*39-y*22+z*11))/1.5;
 const t=clamp(lum+plane+(style===2?.018:.009)*broad);
 let target=ramp(t);
 // Keep authored dark-to-light topology, blend a small part of original chroma.
 target=mix(target,display,style===1?.19:.09);
 const blend=smooth(.27,.38,lum);
 target=mix(display,target,blend);
 for(let k=0;k<3;k++){const q=linear(clamp(target[k]));if(!Number.isFinite(q))throw Error("color invalid");c[i+k]=q;min=Math.min(min,q);max=Math.max(max,q);}
 changed++;
 }
 }
 }
 if(JSON.stringify(j.nodes)!==JSON.stringify(src.j.nodes)||JSON.stringify(j.meshes)!==JSON.stringify(src.j.meshes)||bin.length!==src.bin.length)throw Error("geometry metadata changed");
 for(let i=0;i<bin.length;i++)if(!allowed[i]&&bin[i]!==src.bin[i])throw Error("non-color data modified");
 const pre=measure(src),stats=measure(m);if(JSON.stringify(pre)!==JSON.stringify(stats))throw Error("measure changed");
 for(const material of j.materials??[]){if(material.pbrMetallicRoughness){material.pbrMetallicRoughness.roughnessFactor=.97;material.pbrMetallicRoughness.metallicFactor=0;}}
 j.asset.extras={...j.asset.extras,revision:"bone-painterly-study-"+style,source:"skeleton_high_form.glb",colorSpace:"linear glTF; display-space palette converted once",style};
 return {m,changed,protectedDark,min,max,stats};
}
function render(models){const W=660,H=1050,pix=new Uint8Array(W*H*3),depth=new Float32Array(W*H);depth.fill(-Infinity);for(let i=0;i<W*H;i++){pix[i*3]=235;pix[i*3+1]=232;pix[i*3+2]=224}
function view(m,cx,y0,ang){const s=155,cs=Math.cos(ang),sn=Math.sin(ang);for(const {a,n,c,ind,t} of surfaces(m.j,m.bin)){let vs=[];for(let i=0;i<a.length;i+=3){let x=a[i]+t[0],y=a[i+1]+t[1],z=a[i+2]+t[2],nx=n[i]*cs-n[i+2]*sn,nz=n[i]*sn+n[i+2]*cs,shade=.69+.31*Math.max(0,-.35*nx+.8*n[i+1]+.55*nz);vs.push([cx+s*(x*cs-z*sn),y0-s*y,x*sn+z*cs,...[c[i],c[i+1],c[i+2]].map(q=>Math.min(255,Math.pow(Math.max(0,q*shade),1/2.2)*255))])}for(let k=0;k<ind.length;k+=3){let A=vs[ind[k]],B=vs[ind[k+1]],C=vs[ind[k+2]],ar=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);if(Math.abs(ar)<1e-7)continue;for(let y=Math.max(0,Math.floor(Math.min(A[1],B[1],C[1])));y<=Math.min(H-1,Math.ceil(Math.max(A[1],B[1],C[1])));y++)for(let x=Math.max(0,Math.floor(Math.min(A[0],B[0],C[0])));x<=Math.min(W-1,Math.ceil(Math.max(A[0],B[0],C[0])));x++){let u=((B[0]-x-.5)*(C[1]-y-.5)-(B[1]-y-.5)*(C[0]-x-.5))/ar,v=((C[0]-x-.5)*(A[1]-y-.5)-(C[1]-y-.5)*(A[0]-x-.5))/ar,w=1-u-v;if(u<0||v<0||w<0)continue;let q=y*W+x,z=u*A[2]+v*B[2]+w*C[2];if(z<=depth[q])continue;depth[q]=z;for(let j=0;j<3;j++)pix[q*3+j]=u*A[j+3]+v*B[j+3]+w*C[j+3]}}}}
for(let row=0;row<3;row++){let y=343+row*350;for(let x=8;x<W-8;x++){let i=(y*W+x)*3;pix[i]=pix[i+1]=pix[i+2]=170}for(let k=0;k<models.length;k++)view(models[k],W/models.length*(k+.5),y-2,[0,Math.PI/2,Math.PI/4][row])}
let raw=new Uint8Array(H*(1+W*3));for(let y=0;y<H;y++)raw.set(pix.subarray(y*W*3,(y+1)*W*3),y*(1+W*3)+1);const z=[120,1];let a=1,b=0;for(let i=0;i<raw.length;i+=65535){let len=Math.min(65535,raw.length-i);z.push(i+len===raw.length?1:0,len&255,len>>8,(~len)&255,((~len)>>8)&255);for(let k=i;k<i+len;k++){let x=raw[k];z.push(x);a=(a+x)%65521;b=(b+a)%65521}}z.push(b>>8,b&255,a>>8,a&255);let o=[137,80,78,71,13,10,26,10];const be=n=>[n>>>24,n>>>16&255,n>>>8&255,n&255];function chunk(type,data){o.push(...be(data.length));let crc=0xffffffff;for(let c of type){let v=c.charCodeAt(0);o.push(v);crc^=v;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}for(let v of data){o.push(v);crc^=v;for(let k=0;k<8;k++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}o.push(...be((crc^0xffffffff)>>>0))}chunk("IHDR",[...be(W),...be(H),8,2,0,0,0]);chunk("IDAT",z);chunk("IEND",[]);return Uint8Array.from(o)}









const dir='docs/references/skeleton-proportions/';const base=Uint8Array.from(fs.readFileSync(dir+'skeleton_high_form.glb'));const a=repaint(base,1),b=repaint(base,2);for(const [i,r] of [a,b].entries()){fs.writeFileSync(dir+'skeleton_high_painterly_'+(i+1)+'.glb',pack(r.m.j,r.m.bin));const {m,...stats}=r;console.log(stats);}fs.writeFileSync(dir+'high-painterly-comparison.png',render([parse(base),a.m,b.m]));

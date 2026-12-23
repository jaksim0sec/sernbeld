// Tailors the police officer's uniform for both bodies of the shared rig.
//   node tools/build-officer-uniform.mjs
// Tunic and sleeves are one surface, and so are both trouser legs: see
// tools/uniform/cloth-surface.mjs. Everything is cut in a relaxed stance with the
// arms a little away from the body, then carried back to the game's reference
// pose, so standing people wear exactly what was cut.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
import {createStudioGeometry} from '../src/entities/character/studio-geometry.js';
import {createStudioModel} from '../src/entities/character/studio-model.js';
import {normalizeStudioCharacter} from '../src/entities/character/appearance.js';
import {applySharedBody,decodeSharedBody,PRESET,BODY_SHAPE} from '../src/entities/character/shared-body.js';
import {bindToSkin,followSkin,referenceSurface} from '../src/entities/character/clothing/uniform-fit.js';
import {blend,referenceSkin} from '../src/entities/character/clothing/garment-binding.js';
import {lerp,clamp,ss,union,meet,curve,oval,gradient,settle,probe,weave,trim} from './uniform/cloth-surface.mjs';
const T=new Function(readFileSync('src/vendor/three-gltf.part.js','utf8')+';return three_module_exports;')();
const gz=p=>JSON.parse(gunzipSync(readFileSync(p))),OUT=process.env.OUT??'assets/models/clothing/officer-v1.json.gz';
// Colours by rank: inky navy first, near-black leather second, then small dark red,
// dull brass and a trace of ivory.
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const C={navy:hex('#25272c'),navyDeep:hex('#1b1c20'),seam:hex('#17181b'),red:hex('#8e2f31'),redDeep:hex('#5e2023'),brass:hex('#ac9566'),brassDeep:hex('#75633f'),belt:hex('#3a3230'),beltEdge:hex('#2a2423'),black:hex('#1f1e1f'),sole:hex('#161617'),white:hex('#d8d2c6'),hair:hex('#3a3230')};
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>add(a,b,-1),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l);};
const table=(rows,x)=>{if(x<=rows[0][0])return rows[0].slice(1);for(let i=1;i<rows.length;i++)if(x<=rows[i][0]){const t=(x-rows[i-1][0])/(rows[i][0]-rows[i-1][0]);return rows[i].slice(1).map((v,k)=>lerp(rows[i-1][k+1],v,t));}return rows.at(-1).slice(1);};

const source=gz('assets/models/characters/studio-v1.json.gz');source.lod=gz('assets/models/characters/studio-v1.lod.json.gz');
// Cut on the dress form, then let out or taken in to the proportions in the game.
const FORM={female:{...PRESET.female,bust:1},male:{...PRESET.male,bust:0}},parts=await decodeSharedBody(gz('assets/models/characters/shared-body-v1.json.gz'));
const factory=createStudioGeometry(applySharedBody(source,parts,FORM)),worn=createStudioGeometry(applySharedBody(source,parts));
function readBody(body){
 const actor=createStudioModel(T,factory,normalizeStudioCharacter({body}),{clothing:false}),{matrices}=referenceSkin(T,actor),g=actor.mesh.geometry,a=g.attributes,n=actor.bodyVertexCount;
 const m=new T.Matrix4(),v=new T.Vector3(),w=Float32Array.from(a.skinWeight.array.subarray(0,n*4),x=>x/255),p=[],names=actor.bones.map(b=>b.name),of=[];
 for(let i=0;i<n;i++){blend(m,matrices,a.skinIndex.array,w,i*4);p.push(v.fromArray(a.position.array,i*3).applyMatrix4(m).toArray());let b=0;for(let k=1;k<4;k++)if(w[i*4+k]>w[i*4+b])b=k;of.push(names[a.skinIndex.array[i*4+b]]);}
 const tris=[];for(let i=0;i<g.index.count;i+=3){const t=[0,1,2].map(k=>g.index.array[i+k]);if(t.every(x=>x<n&&a.aSkin.array[x]))tris.push(t);}
 const kind=n=>/upper_arm|forearm/.test(n)?'arm':/hand|thumb|index|middle|ring|pinky/.test(n)?'hand':/thigh|shin/.test(n)?'leg':/foot/.test(n)?'foot':/head/.test(n)?'head':/neck/.test(n)?'neck':'trunk';
 const parts=of.map(kind),pivot=Object.fromEntries(names.map((name,i)=>[name,v.setFromMatrixPosition(actor.bones[i].matrixWorld).toArray()]));
 const pick=f=>tris.filter(t=>t.every(i=>f(parts[i],p[i],of[i])));
 return {n,p,parts,of,names,pivot,pick,actor};
}
// Points where a horizontal plane cuts a set of triangles.
function slice(B,tris,y){
 const out=[];for(const t of tris)for(let k=0;k<3;k++){const a=B.p[t[k]],b=B.p[t[(k+1)%3]];if((a[1]<y)!==(b[1]<y)){const u=(y-a[1])/(b[1]-a[1]);out.push([lerp(a[0],b[0],u),lerp(a[2],b[2],u)]);}}return out;
}
function hull(pts){
 const s=pts.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]),half=q=>{const h=[];for(const p of q){while(h.length>1){const a=h.at(-2),b=h.at(-1);if((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])<=0)h.pop();else break;}h.push(p);}h.pop();return h;};
 return [...half(s),...half(s.slice().reverse())];
}
// Radius of a hull seen from c, direction angle from +z towards +x.
function reach(h,c,ang){
 const d=[Math.sin(ang),Math.cos(ang)];let r=0;for(let i=0;i<h.length;i++){const a=h[i],b=h[(i+1)%h.length],e=[b[0]-a[0],b[1]-a[1]],q=[a[0]-c[0],a[1]-c[1]],det=d[0]*e[1]-d[1]*e[0];if(Math.abs(det)<1e-12)continue;const t=(q[0]*e[1]-q[1]*e[0])/det,u=(q[0]*d[1]-q[1]*d[0])/det;if(t>0&&u>=-1e-6&&u<=1+1e-6)r=Math.max(r,t);}return r;
}
const smoothRing=(r,n)=>{for(let q=0;q<n;q++){const o=r.slice();for(let i=0;i<r.length;i++)r[i]=o[i]*.5+(o[(i+1)%r.length]+o[(i-1+r.length)%r.length])*.25;}return r;};

// One pattern piece: a grid of points with weights, open or closed around u.
class Piece{
 constructor(nu,nv,closed,at,weight){Object.assign(this,{nu,nv,closed});this.P=[];this.W=[];for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const u=i/nu,v=j/nv,p=at(u,v);this.P.push(p);}
  if(closed)for(let j=0;j<=nv;j++)this.P[j*(nu+1)+nu]=this.P[j*(nu+1)].slice();this.weigh=weight;}
 relax(n,k=.5,keep=()=>false){for(let q=0;q<n;q++){const o=this.P.map(p=>p.slice()),{nu,nv,closed}=this,at=(i,j)=>o[j*(nu+1)+(closed?(i+nu)%nu:clamp(i,0,nu))];for(let j=1;j<nv;j++)for(let i=0;i<nu+(closed?0:1);i++){if(keep(i/nu,j/nv))continue;const c=at(i,j),s=[at(i-1,j),at(i+1,j),at(i,j-1),at(i,j+1)];this.P[j*(nu+1)+i]=c.map((x,a)=>lerp(x,(s[0][a]+s[1][a]+s[2][a]+s[3][a])/4,k));}if(closed)for(let j=0;j<=nv;j++)this.P[j*(nu+1)+nu]=this.P[j*(nu+1)].slice();}return this;}
 sculpt(fn){const o=this.P.map((p,k)=>{const u=(k%(this.nu+1))/this.nu,v=((k/(this.nu+1))|0)/this.nv;return add(p,this.normal(u,v),fn(u,v));});this.P=o;return this;}
 bake(){this.W=this.P.map(p=>this.weigh(p));return this;}
 cell(u,v){const {nu,nv,closed}=this;if(closed)u=((u%1)+1)%1;u=clamp(u);v=clamp(v);const x=Math.min(nu-1,Math.floor(u*nu)),y=Math.min(nv-1,Math.floor(v*nv));return [x,y,u*nu-x,v*nv-y];}
 at(u,v){const [x,y,a,b]=this.cell(u,v),n=this.nu+1,g=(i,j)=>this.P[j*n+i];return [0,1,2].map(k=>lerp(lerp(g(x,y)[k],g(x+1,y)[k],a),lerp(g(x,y+1)[k],g(x+1,y+1)[k],a),b));}
 weights(u,v){const [x,y,a,b]=this.cell(u,v),n=this.nu+1;return mixW([[this.W[y*n+x],(1-a)*(1-b)],[this.W[y*n+x+1],a*(1-b)],[this.W[(y+1)*n+x],(1-a)*b],[this.W[(y+1)*n+x+1],a*b]]);}
 normal(u,v){const e=.004,f=.01,a=this.closed?sub(this.at(u+e,v),this.at(u-e,v)):sub(this.at(Math.min(1,u+e),v),this.at(Math.max(0,u-e),v)),b=sub(this.at(u,Math.min(1,v+f)),this.at(u,Math.max(0,v-f)));return unit(cross(a,b)).map(x=>x*(this.flip?-1:1));}
}
function mixW(list){const m=new Map();for(const [w,k] of list)if(k>0)for(const [b,x] of w)m.set(b,(m.get(b)??0)+x*k);const s=[...m].sort((a,b)=>b[1]-a[1]).slice(0,4),t=s.reduce((q,x)=>q+x[1],0)||1;return s.map(([b,x])=>[b,x/t]);}


class Mesh{
 constructor(){this.p=[];this.n=[];this.c=[];this.g=[];this.w=[];this.f=[];this.m=[];this.s=[];}
 v(p,n,c,w,gloss=0){this.p.push(p);this.n.push(n);this.m.push(Mesh.mask);this.s.push(Mesh.space);this.c.push(c);this.w.push(w);this.g.push(gloss);return this.p.length-1;}
 q(a,b,c,d,flip){flip?this.f.push(a,c,b,a,d,c):this.f.push(a,b,c,a,c,d);}
}
Mesh.mask=0;Mesh.space=1; // 1: cut in the stance, 0: already in the reference pose
const LEVELS=[1,2,4];
// Emits everything three times, thinner each time.
class Tailor{
 constructor(names){this.names=names;this.levels=LEVELS.map(()=>new Mesh());}
 sculpted(f,folds){return sculpt(f,folds);}
 each(f,upTo=2){this.levels.forEach((m,l)=>{if(l<=upTo)f(m,LEVELS[l],l);});}
 cloth(P,{color=C.navy,gloss=0,u0=0,u1=1,v0=0,v1=1,lift=0,rim=0,shade=null}={}){
  this.each((m,s)=>{
   const nu=Math.max(3,Math.round(P.nu*(u1-u0)/s)),nv=Math.max(1,Math.round(P.nv*(v1-v0)/s)),id=[];
   for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const u=lerp(u0,u1,i/nu),v=lerp(v0,v1,j/nv),n=P.normal(u,v),k=shade?shade(u,v):1;id.push(m.v(add(P.at(u,v),n,typeof lift==='function'?lift(u,v):lift),n,color.map(x=>x*k),P.weights(u,v),gloss));}
   for(let j=0;j<nv;j++)for(let i=0;i<nu;i++)m.q(id[j*(nu+1)+i],id[j*(nu+1)+i+1],id[(j+1)*(nu+1)+i+1],id[(j+1)*(nu+1)+i],P.flip);
   // Turned-in edge, so an opening shows cloth and not a paper cut.
   if(rim)for(const j of [0,nv]){const e=j?v1:v0;if(rim===1&&j||rim===2&&!j)continue;let last=null;for(let i=0;i<=nu;i++){const u=lerp(u0,u1,i/nu),n=P.normal(u,e),p=add(P.at(u,e),n,lift),back=e<.5?.05:-.05,inn=add(P.at(u,clamp(e+back)),n,lift-.006),w=P.weights(u,e),a=m.v(p,n,C.navyDeep,w),b=m.v(add(p,n,-.0035),n,C.navyDeep,w),c=m.v(inn,n.map(x=>-x),C.seam,w);if(last){m.q(last[0],a,b,last[1],!!j!==!P.flip);m.q(last[1],b,c,last[2],!!j!==!P.flip);}last=[a,b,c];}}
  });
 }
 // A strip along a path of (u,v) points on a piece.
 strip(P,path,width,color,{lift=.0007,gloss=0,upTo=1,step=.006,round=false}={}){
  const pts=[];for(let i=0;i<path.length-1;i++){const a=path[i],b=path[i+1],len=Math.hypot(...sub(P.at(...a),P.at(...b)))*1.1,n=Math.max(1,Math.ceil(len/step));for(let k=0;k<n+(i===path.length-2?1:0);k++)pts.push([lerp(a[0],b[0],k/n),lerp(a[1],b[1],k/n)]);}
  this.each((m,s,l)=>{const lie=lift+(P.flat?0:SAG[l]),use=pts.filter((_,i)=>i%Math.min(s,2)===0||i===pts.length-1),pos=use.map(q=>P.at(...q));let last=null;use.forEach((q,i)=>{const n=P.normal(...q),t=unit(sub(pos[Math.min(pos.length-1,i+1)],pos[Math.max(0,i-1)])),side=unit(cross(n,t)),p=add(pos[i],n,lie),w=P.weights(...q),ids=round?[-1,0,1].map(k=>m.v(add(add(p,side,k*width/2),n,k?0:width*.35),unit(add(n,side,k*.8)),color,w,gloss)):[-1,1].map(k=>m.v(add(p,side,k*width/2),n,color,w,gloss));if(last)for(let k=0;k<ids.length-1;k++)m.q(last[k],last[k+1],ids[k+1],ids[k],false);last=ids;});},upTo);
 }
 // Local frame of a point on a piece: x to the wearer's left, y up.
 frame(P,u,v){const n=P.normal(u,v),y=unit(sub([0,1,0],n.map(k=>k*n[1]))),x=cross(y,n);return {o:P.at(u,v),n,x,y,w:P.weights(u,v)};}
 dome(F,r,h,color,{gloss=1,ring=10,rows=3,at=[0,0],lift=0,squash=1,upTo=2,edge=null}={}){
  this.each((m,s,l)=>{const sag=SAG[l],R=Math.max(5,Math.round(ring/s)),V=Math.max(1,Math.round(rows/s)),pt=(a,k)=>{const e=k/V*Math.PI/2,c=Math.cos(e)*r,z=Math.sin(e)*h;return [add(add(add(F.o,F.x,at[0]+Math.sin(a)*c),F.y,at[1]+Math.cos(a)*c*squash),F.n,z+lift+sag),unit(add(add(F.n.map(x=>x*(Math.sin(e)+.15)),F.x,Math.sin(a)*Math.cos(e)),F.y,Math.cos(a)*Math.cos(e)))];};
   const id=[];for(let k=0;k<=V;k++)for(let i=0;i<R;i++){const [p,n]=pt(i/R*2*Math.PI,k);id.push(m.v(p,n,edge&&!k?edge:color,F.w,gloss));}for(let k=0;k<V;k++)for(let i=0;i<R;i++)m.q(id[k*R+i],id[k*R+(i+1)%R],id[(k+1)*R+(i+1)%R],id[(k+1)*R+i],true);},upTo);
 }
 button(P,u,v,r=.0072,upTo=1){const F=this.frame(P,u,v);this.dome(F,r,r*.62,C.brass,{edge:C.brassDeep,ring:14,rows:3,lift:.0040,upTo});}
 // Solid from an outline (local x,y) with a flat face and rounded shoulder.
 plate(F,outline,depth,color,{gloss=0,lift=0,bevel=.0015,upTo=2,bend=null,side=color}={}){
  this.each((m,s,l)=>{const cx=outline.reduce((s,p)=>s+p[0],0)/outline.length,cy=outline.reduce((s,p)=>s+p[1],0)/outline.length,put=(x,y,z)=>{if(bend)z+=bend(x,y);if(z)z+=SAG[l];return add(add(add(F.o,F.x,x),F.y,y),F.n,z+lift);},ins=(p,b)=>{const d=[p[0]-cx,p[1]-cy],l=Math.hypot(...d)||1;return [p[0]-d[0]/l*b,p[1]-d[1]/l*b];};
   const N=outline.length,rings=[[0,0,side],[0,depth-bevel,side],[bevel,depth,color]].map(([b,z,c],k)=>outline.map(p=>{const q=ins(p,b),d=unit(add(F.x.map(x=>x*(p[0]-cx)),F.y,p[1]-cy));return m.v(put(q[0],q[1],z),k===2?F.n:unit(add(d,F.n,k*.5)),c,F.w,gloss);}));
   for(let k=0;k<2;k++)for(let i=0;i<N;i++)m.q(rings[k][i],rings[k][(i+1)%N],rings[k+1][(i+1)%N],rings[k+1][i],false);
   const top=outline.map(p=>{const q=ins(p,bevel);return m.v(put(q[0],q[1],depth),F.n,color,F.w,gloss);}),mid=m.v(put(cx,cy,depth),F.n,color,F.w,gloss);for(let i=0;i<N;i++)m.f.push(top[i],top[(i+1)%N],mid);},upTo);
 }
}
const rounded=(w,h,r,n=4)=>{const o=[];for(const [sx,sy,a] of [[1,-1,-Math.PI/2],[1,1,0],[-1,1,Math.PI/2],[-1,-1,Math.PI]])for(let i=0;i<=n;i++){const t=a+i/n*Math.PI/2;o.push([sx*(w/2-r)+Math.cos(t)*r,sy*(h/2-r)+Math.sin(t)*r]);}return o;};
const flower=(r,n=8)=>{const o=[];for(let i=0;i<n*5;i++){const a=i/(n*5)*2*Math.PI,k=Math.abs(Math.sin(a*2.5+Math.PI/2));o.push([Math.sin(a)*r*(.62+.38*k**.55),Math.cos(a)*r*(.62+.38*k**.55)]);}return o.reverse();};

const CLAY=process.env.CLAY==='1';if(CLAY)for(const k of Object.keys(C))C[k]=hex('#8f949c');
// The stance a uniform is cut in: arms clear of the body, legs straight down.
// Vertices travel between it and the reference pose by the game's own skinning.
function stance(actor,lift){
 const ref=referenceSkin(T,actor),root=new T.Group(),copy=actor.bones.map(b=>{const c=new T.Bone();c.name=b.name;c.position.copy(actor.rest[b.name]);return c;}),by=new Map(copy.map(b=>[b.name,b]));
 for(const [name,deg] of [['upper_arm_left',lift],['upper_arm_right',-lift],['thigh_left',1.9],['thigh_right',-1.9],['foot_left',-1.9],['foot_right',1.9]])by.get(name).quaternion.setFromAxisAngle(new T.Vector3(0,0,1),deg*Math.PI/180);
 copy.forEach((b,i)=>{const p=actor.bones[i].parent;(p?.isBone?by.get(p.name):root).add(b);});root.updateMatrixWorld(true);
 const at={},turn=copy.map((b,i)=>{const m=ref.frame.clone().multiply(b.matrixWorld),p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3();at[b.name]=new T.Vector3().setFromMatrixPosition(m).toArray();m.multiply(ref.inverseBones[i]).decompose(p,q,s);q.normalize();if(q.w<0)q.set(-q.x,-q.y,-q.z,-q.w);
  return {q:[q.x,q.y,q.z,q.w],d:[.5*(p.x*q.w+p.y*q.z-p.z*q.y),.5*(-p.x*q.z+p.y*q.w+p.z*q.x),.5*(p.x*q.y-p.y*q.x+p.z*q.w),-.5*(p.x*q.x+p.y*q.y+p.z*q.z)]};});
 const spin=(q,v)=>{const a=cross(q,v).map((x,k)=>x+q[3]*v[k]),b=cross(q,a);return v.map((x,k)=>x+2*b[k]);};
 const mix=(bones,w)=>{let q=[0,0,0,0],d=[0,0,0,0];bones.forEach((b,i)=>{if(!w[i])return;for(let k=0;k<4;k++){q[k]+=turn[b].q[k]*w[i];d[k]+=turn[b].d[k]*w[i];}});const l=Math.hypot(...q);q=q.map(x=>x/l);d=d.map(x=>x/l);return [q,[0,1,2].map(k=>2*(q[3]*d[k]-d[3]*q[k]+cross(q,d)[k]))];};
 // Between the stance and the reference pose, for exactly the weights that ship.
 return {at,back(p,n,bones,w){const [q,t]=mix(bones,w),c=[-q[0],-q[1],-q[2],q[3]];return [spin(c,p.map((x,k)=>x-t[k])),spin(c,n)];},go(p,bones,w){const [q,t]=mix(bones,w);return add(spin(q,p),t);}};
}
const size0=female=>female?.036:.043;
const LOD=[.0095,.0155,.0235],SAG=[.0002,.0007,.0016];
// A fold is a line on the cloth in space: a low broad ridge with an equally soft
// hollow beside it, starting where the cloth is held and dying out along its way.
function sculpt(f,folds){
 if(!folds.length)return f;
 const L=folds.map(o=>{const e=sub(o.b,o.a);return {...o,e,l:dot(e,e),r:(o.w*4)**2};});
 return p=>{let h=0;for(const o of L){const q=sub(p,o.a),k=dot(q,o.e)/o.l;if(k<-.2||k>1.2)continue;const c=clamp(k),m=[0,1,2].map(i=>q[i]-o.e[i]*c),d=dot(m,m);if(d>o.r)continue;const x=dot(m,o.side)-(o.bend??0)*Math.sin(Math.PI*c),w=o.w*(1+.5*c),y=Math.sqrt(Math.max(0,d-dot(m,o.side)**2));h+=o.h*ss(-.15,.2,k)*(1-ss(.4,1.15,k))*Math.exp(-((y/(o.w*2.2))**2))*(Math.exp(-((x/w)**2))-.7*Math.exp(-(((x-1.5*w)/w)**2)));}return f(p)-h;};
}
Object.assign(Tailor.prototype,{
 // One continuous cloth, woven at every level of detail from the same volume.
 weave(f,lo,hi,{color,weights,shade=()=>1,mask=()=>0,keep=null,hem=0,passes=6,gloss=0,cells=LOD,shape=null}){
  this.levels.forEach((m,l)=>{
   let q=weave(f,lo,hi,cells[l],passes);if(keep)q=trim(q,keep);
   const w=q.p.map(weights),masks=q.p.map(mask),P=shape?q.p.map((p,i)=>shape.move(p,w[i])):q.p,n=q.p.map((p,i)=>shape?shape.normal(P[i],p,w[i]):gradient(f,p,.0025)),turnTo=(g,i)=>shape?unit(sub(shape.carry(add(q.p[i],g,.01),w[i]),shape.carry(q.p[i],w[i]))):g,ids=q.p.map((p,i)=>{Mesh.mask=masks[i];return m.v(P[i],n[i],color.map(x=>x*shade(P[i])),w[i],gloss);});for(const x of q.tri)m.f.push(...x.map(i=>ids[i]));
   // The raw edge is turned in: a thin fold of cloth, then its dark inside.
   if(keep&&hem)for(const [a,b] of q.rims){const v=[a,b].map(i=>{const g=turnTo(gradient(keep,q.p[i],.002),i),out=n[i];Mesh.mask=masks[i];return [m.v(P[i],unit(sub(out,g)),C.navyDeep,w[i]),m.v(add(P[i],out,-hem),unit(g.map(x=>-x)),C.navyDeep,w[i]),m.v(add(add(P[i],out,-hem*3),g,.02),out.map(x=>-x),C.seam,w[i])];});m.q(v[0][0],v[0][1],v[1][1],v[1][0]);m.q(v[0][1],v[0][2],v[1][2],v[1][1]);}
   Mesh.mask=0;});
 },
 // A flat strap with real edges lying on a surface: at(u) gives its middle line.
 tape(line,{height,thick,color,edge,gloss=0,closed=false,upTo=2,mask=0}){
  this.each((m,s,l)=>{const pts=line.filter((_,i)=>i%s===0||i===line.length-1&&!closed),R=pts.map(({p,n,up,w})=>{Mesh.mask=mask;const h=height/2,at=(y,z)=>add(add(p,up,y),n,z?z+SAG[l]:0);return [[-h,0,add(up.map(x=>-x),n,.2),edge],[-h,thick*.7,add(up.map(x=>-x*.8),n),edge],[-h+.0016,thick,n,color],[h-.0016,thick,n,color],[h,thick*.7,add(up.map(x=>x*.8),n),edge],[h,0,add(up,n,.2),edge]].map(([y,z,k,c])=>m.v(at(y,z),unit(k),c,w,gloss));});
   Mesh.mask=0;for(let i=0;i<R.length-(closed?0:1);i++){const a=R[i],b=R[(i+1)%R.length];for(let k=0;k<5;k++)m.q(a[k],b[k],b[k+1],a[k+1]);}},upTo);
 }
});
// Where this cloth has a reason to move: short pulls beside the armhole, a little
// fullness held by the belt, the inside of the elbow. Everything else stays flat.
const FOLDS=(body,{arms,BELT,HEM,PIT,torso})=>{
 const L=[],female=body==='female',z=(x,y,d)=>probe(torso,[x,y,.045],[0,0,d])[2],put=(x0,y0,x1,y1,d,w,h,turn=1,o={})=>{const a=[x0,y0,z(x0,y0,d)],b=[x1,y1,z(x1,y1,d)];L.push({a,b,w,h,side:unit([(y1-y0)*turn,-(x1-x0)*turn,0]),...o});},W=female?.80:1;
 for(const s of [-1,1]){const even=s>0?1:.75;
  put(s*.140*W,PIT+.020,s*.088*W,PIT-.060,1,.0110,.0026*even,s,{bend:.004});put(s*.146*W,PIT+.010,s*.105*W,PIT-.105,-1,.0130,.0030*even,-s,{bend:.005});
  put(s*.112*W,BELT+.018,s*.098*W,BELT+.120,1,.0110,.0024*even,s);put(s*.052*W,BELT+.018,s*.050*W,BELT+.075,1,.0100,.0014,-s);put(s*.100*W,BELT+.018,s*.088*W,BELT+.130,-1,.0120,.0026*even,-s);
  put(s*.118*W,BELT-.020,s*.140*W,HEM+.040,1,.0150,.0030,s);put(s*.085*W,BELT-.020,s*.104*W,HEM+.030,-1,.0160,.0034*even,-s);
 }
 for(const [side,a] of Object.entries(arms)){const on=(d,q)=>{const o=a.read(d),dir=add(o.x.map(v=>v*Math.sin(q)*a.s),o.z,Math.cos(q)),r=female?[.0375,.0425]:[.0450,.0515];return add(o.c,add(o.x.map(v=>v*Math.sin(q)*a.s*r[0]),o.z,Math.cos(q)*r[1]));},put=(d0,q0,d1,q1,w,h,turn=1)=>{const p=on(d0,q0),q=on(d1,q1),e=unit(sub(q,p)),o=a.read((d0+d1)/2),c=add(o.x.map(v=>v*Math.sin((q0+q1)/2)*a.s),o.z,Math.cos((q0+q1)/2));L.push({a:p,b:q,w,h,side:unit(cross(e,c)).map(x=>x*turn)});};
  // cloth hangs from the sleeve head and breaks once inside the elbow
  put(.055,2.2,.190,2.7,.0130,.0026);put(a.bend-.034,-.5,a.bend-.006,.75,.0095,.0030);put(a.bend+.024,-.6,a.bend+.004,.55,.0095,.0024,-1);put(a.bend+.050,2.5,a.bend+.120,2.0,.0120,.0020);}
 return L;
};
// A closed surface as the pattern pieces see it: u goes round, v goes along.
class Shell{
 constructor(f,at,weights){this.f=f;this.at=at;this.weights=(u,v)=>weights(this.at(u,v));}
 normal(u,v){return gradient(this.f,this.at(u,v));}
}
function dress(body,wear){
 Mesh.space=1;Mesh.mask=0;
 const B=readBody(body),female=body==='female',id=Object.fromEntries(B.names.map((n,i)=>[n,i])),R=B.pivot,S=stance(B.actor,10),Z=stance(B.actor,38),J=S.at,t=new Tailor(B.names);t.back=S.back;
 const one=b=>[[id[b],1]],W=(...pairs)=>mixW(pairs.map(([b,k])=>[one(b),Math.max(0,k)])),head=B.pick(k=>k==='head');
 const spine=y=>{const a=ss(J.waist[1]-.09,J.waist[1]+.06,y),b=ss(J.ribcage[1]-.09,J.ribcage[1]+.06,y);return W(['pelvis',1-a],['waist',a*(1-b)],['ribcage',a*b]);};
 const thighs=(p,k)=>{const s=ss(-.05,.05,p[0]);return mixW([[one('pelvis'),1-k],[one('thigh_left'),k*s],[one('thigh_right'),k*(1-s)]]);};
 const RAD=2*Math.PI,HEM=female?.900:.850,BELT=female?1.150:1.105,PIT=female?1.330:1.335,zc=.045;

 // ---- tunic: one volume from hem to collar, sleeves included ----
 // half width, depth in front, depth behind, squareness
 const cutT=curve(female?[[.86,.176,.103,.106,2.3],[.90,.170,.101,.1045,2.3],[.98,.155,.0975,.0990,2.3],[1.07,.134,.0930,.0870,2.3],[BELT-.004,.1175,.0880,.0740,2.3],[1.205,.1205,.0915,.0710,2.3],[1.275,.1285,.0985,.0755,2.25],[1.330,.1345,.1025,.0810,2.25],[1.385,.1375,.0910,.0845,2.25],[1.425,.1385,.0690,.0850,2.25],[1.460,.139,.0470,.0850,2.25],[1.50,.140,.0380,.0850,2.3]]
  :[[.81,.187,.126,.138,2.5],[.85,.183,.123,.134,2.5],[.95,.173,.115,.122,2.5],[1.03,.163,.109,.108,2.5],[BELT-.004,.1535,.1015,.0935,2.5],[1.165,.1570,.1060,.0905,2.5],[1.25,.1645,.1115,.0965,2.45],[1.32,.1705,.1110,.1025,2.4],[1.385,.1725,.0980,.1030,2.4],[1.43,.1735,.0790,.1010,2.4],[1.47,.174,.0600,.0990,2.45],[1.50,.174,.0510,.0980,2.5]]);
 const NECK=[0,.030],tipX=female?.146:.180,tipY=female?1.453:1.457,neckY=1.476;
 const roof=(x,z)=>{const u=clamp((Math.abs(x)-.052)/(tipX-.052),-1,1.6),h=z-.026;return lerp(neckY,tipY,Math.max(0,u)*.82+.18*Math.max(0,u)**2)-(h>0?4.6:3.6)*h*h;};
 const torso=p=>{const [a,df,db,n]=cutT(p[1]),z=p[2]-zc;return meet(oval(p[0],z,a,z>0?df:db,n),(p[1]-roof(p[0],p[2]))*.96,.036);};
 const sleeves=J=>{const arms={};for(const [side,s] of [['left',1],['right',-1]]){
  const A=J['upper_arm_'+side],E=J['forearm_'+side],H=J['hand_'+side],start=add(A,[s*(female?.012:.026),female?-.030:-.036,-.002]),elbow=add(E,[s*(female?.006:.008),0,-.002]),end=add(H,[s*.002,0,.002]);
  let axis=[];for(let i=0;i<=60;i++){const k=i/60*2;axis.push(k<1?start.map((v,c)=>lerp(v,elbow[c],k)):elbow.map((v,c)=>lerp(v,end[c],k-1)));}
  for(let q=0;q<60;q++)axis=axis.map((p,i)=>i&&i<60?p.map((v,c)=>v*.5+(axis[i-1][c]+axis[i+1][c])*.25):p);
  const far=[0];for(let i=1;i<=60;i++)far.push(far[i-1]+Math.hypot(...sub(axis[i],axis[i-1])));const len=far[60],bend=far[30];
  // across, and front to back: fuller over the shoulder, easing down to the cuff
  const size=curve(female?[[0,.0375,.0470],[.05,.0400,.0480],[.12,.0395,.0465],[bend,.0365,.0425],[bend+.10,.0355,.0405],[len,.0350,.0395]]:[[0,.0440,.0560],[.05,.0475,.0575],[.12,.0475,.0560],[bend,.0440,.0515],[bend+.10,.0425,.0490],[len,.0415,.0475]]);
  const frames=axis.map((_,i)=>{const g=unit(sub(axis[Math.min(60,i+1)],axis[Math.max(0,i-1)])),x=unit(sub([1,0,0],g.map(v=>v*g[0])));return {g,x,z:cross(x,g)};});
  const place=p=>{let b=0,d=9;for(let i=0;i<=60;i+=4){const e=(axis[i][0]-p[0])**2+(axis[i][1]-p[1])**2+(axis[i][2]-p[2])**2;if(e<d){d=e;b=i;}}let best=[9,0,0];for(let i=Math.max(0,b-4);i<Math.min(60,b+4);i++){const a=axis[i],e=sub(axis[i+1],a),q=sub(p,a),k=clamp(dot(q,e)/dot(e,e)),m=(q[0]-e[0]*k)**2+(q[1]-e[1]*k)**2+(q[2]-e[2]*k)**2;if(m<best[0])best=[m,i,k];}return best;};
  const read=(i,k)=>{const F=frames[i],G=frames[Math.min(60,i+1)],mixv=(a,b)=>unit(a.map((v,c)=>lerp(v,b[c],k)));return {c:axis[i].map((v,c)=>lerp(v,axis[Math.min(60,i+1)][c],k)),g:mixv(F.g,G.g),x:mixv(F.x,G.x),z:mixv(F.z,G.z),d:lerp(far[i],far[Math.min(60,i+1)],k)};};
  arms[side]={s,len,bend,read:d=>{let i=0;while(i<59&&far[i+1]<d)i++;return read(i,clamp((d-far[i])/(far[i+1]-far[i])));},along:p=>{const [,i,k]=place(p);return read(i,k).d;},
   f:p=>{if((p[0]-A[0]*.35)*s<0)return .3;const [m,i,k]=place(p);if(m>.0225)return Math.sqrt(m)-.055;const o=read(i,k),q=sub(p,o.c),[a,b]=size(o.d),X=Math.abs(dot(q,o.x))/a,Z=Math.abs(dot(q,o.z))/b,Y=o.d<1e-6?Math.max(0,-dot(q,o.g))/.040:0,over=o.d>len-1e-6?dot(q,o.g)-.022:-1,h=Math.sqrt(X*X+Z*Z+Y*Y);if(h<1e-4)return -a;const gx=X/(a*h),gz=Z/(b*h),gy=Y/(.040*h);return Math.max(over,(h-1)/Math.hypot(gx,gz,gy));}};
 }return arms;};
 const arms=sleeves(J),wide=sleeves(Z.at);
 // Which sleeve belongs to which panel is decided with the arms held out, where the
 // two part cleanly under the arm; the shape is then taken with the arms lowered.
 const near=y=>ss(PIT-.055,PIT+.020,y),sleeve=p=>p[0]>0?arms.left.f(p):arms.right.f(p),spread=p=>p[0]>0?wide.left.f(p):wide.right.f(p);
 const plain=p=>union(torso(p),sleeve(p),lerp(.004,.044,near(p[1]))),open=p=>union(torso(p),spread(p),.034);
 const tunic=t.sculpted(plain,FOLDS(body,{J,arms,BELT,HEM,PIT,torso}));
 const share=p=>ss(-.034,.034,torso(p)-spread(p));
 const tail=female?.10:.30,clothOpen=p=>{
  const k=share(p),trunk=p[1]<J.pelvis[1]+.06?(q=>mixW([[spine(p[1]),1-q*tail],[thighs(p,1),q*tail]]))(ss(1.02,.84,p[1])):spine(p[1]);if(k<.002)return trunk;
  const side=p[0]>0?'left':'right',a=wide[side],e=ss(a.bend-.05,a.bend+.05,a.along(p));return mixW([[trunk,1-k],[one('upper_arm_'+side),k*(1-e)],[one('forearm_'+side),k*e]]);
 };
 const carry=(from,to,p,w)=>to.go(from.back(p,[0,1,0],w.map(x=>x[0]),w.map(x=>x[1]))[0],w.map(x=>x[0]),w.map(x=>x[1]));
 // Weights of a point that is already on the finished coat.
 const clothW=p=>{const s0=torso(p)-sleeve(p)>0,side=p[0]>0?'left':'right';let w=s0?one('upper_arm_'+side):spine(p[1]);if(s0){const a=arms[side],e=ss(a.bend-.05,a.bend+.05,a.along(p));w=mixW([[one('upper_arm_'+side),1-e],[one('forearm_'+side),e]]);}for(let q=0;q<6;q++){const n=clothOpen(carry(S,Z,p,w));w=mixW([[w,.4],[n,.6]]);}return w;};
 // From the open stance onto the lowered shape. Under the arm, panel and sleeve
 // each keep to their own side and simply lie against each other.
 const lower=(p,w)=>{const q=carry(Z,S,p,w),k=share(p),u=settle(tunic,q,4),inside=ss(-.026,-.008,plain(q));if(inside>=1)return u;const a=settle(torso,q,4),b=settle(sleeve,q,4),v=a.map((x,c)=>lerp(x,b[c],ss(.15,.85,k)));return v.map((x,c)=>lerp(x,u[c],inside));};
 const armShare=p=>{const b=lerp(.006,.036,near(p[1]));return ss(-b,b,torso(p)-sleeve(p));};
 // quiet occlusion where cloth meets cloth, never a drawn fold
 const hush=p=>{const pit=Math.exp(-(((torso(p)-sleeve(p))/.016)**2))*ss(PIT+.03,PIT-.02,p[1]);return 1-.16*pit-.10*Math.exp(-(((p[1]-BELT)/.022)**2))*(1-armShare(p));};
 const cuffAt=p=>{const a=p[0]>0?wide.left:wide.right,o=a.read(a.len);return -dot(sub(p,o.c),o.g);};
 t.weave(open,[-.66,HEM-.03,-.16],[.66,1.52,.24],{color:C.navy,weights:clothOpen,shade:hush,mask:p=>share(p)<.5&&p[1]<1.12?128:0,passes:8,
  keep:p=>Math.min(p[1]-HEM,share(p)>.5?cuffAt(p):1),hem:.0028,shape:{move:lower,carry:(p,w)=>carry(Z,S,p,w),normal:(q,p,w)=>{const k=share(p),deep=plain(q)<-.010;return gradient(deep?(k>.5?sleeve:torso):tunic,q,.0025);}}});
 const trunk=t.sculpted(torso,FOLDS(body,{J,arms,BELT,HEM,PIT,torso})),jacket=new Shell(trunk,(u,v)=>{const y=lerp(HEM,1.47,v),a=u*RAD;return probe(trunk,[0,y,zc],[Math.sin(a),0,Math.cos(a)]);},clothW),jv=y=>(y-HEM)/(1.47-HEM);
 // where on the front a given sideways distance lies
 const xAt=(x,y)=>{let u=0;for(let q=0;q<10;q++)u+=(x-jacket.at(u,jv(y))[0])/(RAD*(female?.10:.115));return u;};
 {let gap=9;for(const a of Object.values(arms))for(let d=a.bend;d<a.len;d+=.02){const o=a.read(d);gap=Math.min(gap,torso(o.c)-size0(female));}console.log(body,'sleeve clears the coat by',(gap*1000).toFixed(0)+'mm');if(gap<.002)throw Error('Sleeve cut into the coat');}
 return {t,B,J,C,S,one,W,spine,female,arms,jacket,jv,xAt,tunic,trunk,torso,plain,clothW,HEM,BELT,PIT,zc,NECK,neckY,head,R,id,tipX,roof,open,wide,lower,clothOpen};
}
// Pressed trousers: both legs and the seat are one cloth. The front and back
// creases come from the oval of the leg being drawn to an edge there.
function trousers(K){
 const {t,B,J,one,W}=K,hipY=J.thigh_left[1],FOOT=.052,legs={};
 for(const [side,s] of [['left',1],['right',-1]]){
  const h=J['thigh_'+side],a=J['foot_'+side],top=[s*.0835,hipY,.030],low=[s*Math.max(.080,Math.abs(a[0])),0,a[2]-.001],across=curve([[0,.0605,.0790],[.12,.0605,.0760],[.45,.0635,.0735],[.62,.0685,.0800],[.74,.0755,.0905],[.86,.0820,.0930],[.95,.0760,.0860],[1.05,.0740,.0840]]);
  const mid=y=>{const k=clamp(y/hipY);return [lerp(low[0],top[0],k),lerp(low[2],top[2],k**.85)+.010*ss(.16,.04,y)];};
  legs[side]={s,mid,f:p=>{const [x,z]=mid(p[1]),[a,b]=across(p[1]),edge=lerp(1.72,2.1,ss(.70,.88,p[1])),X=p[0]-x,Z=p[2]-z;return oval(X,Z,a,b,edge);}};
 }
 const seat=curve([[.70,.150,.100,.104],[.85,.154,.100,.106],[.95,.150,.094,.098],[1.05,.138,.086,.086]]),hips=p=>{const [a,f,b]=seat(p[1]),z=p[2]-.040;return meet(meet(oval(p[0],z,a,z>0?f:b,2.3),.775-p[1],.10),p[1]-1.02,.02);};
 const both=p=>union(legs.left.f(p),legs.right.f(p),lerp(.002,.050,ss(.74,.82,p[1]))),plain=p=>union(both(p),hips(p),.05),f=t.sculpted(p=>meet(plain(p),p[1]-1.02,.01),TFOLDS(K,legs));
 const knee=J.shin_left[1],weights=p=>{const g=lerp(.012,.050,ss(.66,.82,p[1])),l=ss(-g,g,p[0]),k=ss(.93,.76,p[1]),q=ss(knee+.065,knee-.065,p[1]),o=[];for(const [side,v] of [['left',l],['right',1-l]])o.push([one('thigh_'+side),v*k*(1-q)],[one('shin_'+side),v*k*q]);return mixW([[one('pelvis'),1-k],...o]);};
 const cuff=p=>p[1]-(FOOT-.012)-.16*(p[2]-(J.foot_left[2]+.02))*ss(-.02,.08,p[2]);
 t.weave(f,[-.26,.02,-.14],[.26,1.0,.20],{cells:[.0095,.0120,.0150],color:C.navy,weights,keep:p=>Math.min(cuff(p),.945-p[1]),hem:.0028,passes:8,shade:p=>1-.30*ss(K.HEM-.07,K.HEM+.01,p[1])});
 const shells=Object.fromEntries(Object.entries(legs).map(([side,g])=>[side,new Shell(f,(u,v)=>{const y=lerp(.05,.98,v),[x,z]=g.mid(y),a=u*RAD2;return probe(f,[x,y,z],[g.s*Math.sin(a),0,Math.cos(a)],.2);},weights)]));
 return shells;
}
const RAD2=2*Math.PI;
const TFOLDS=(K,legs)=>{const L=[];for(const g of Object.values(legs)){const at=(y,q)=>{const [x,z]=g.mid(y),r=y<.2?[.060,.070]:y<.6?[.064,.075]:[.076,.092];return [x+g.s*Math.sin(q)*r[0],y,z+Math.cos(q)*r[1]];},put=(y0,q0,y1,q1,w,h,turn=1)=>{const a=at(y0,q0),b=at(y1,q1),e=unit(sub(b,a)),m=(q0+q1)/2;L.push({a,b,w,h,side:unit(cross(e,[g.s*Math.sin(m),0,Math.cos(m)])).map(x=>x*turn)});};
  // held at the crotch, slack behind the knee, resting on the shoe
  put(.800,-1.0,.700,-.35,.0120,.0030);put(.520,2.5,.490,3.6,.0120,.0028);put(.118,-.8,.100,.55,.0100,.0034);put(.150,3.7,.128,2.6,.0110,.0030,-1);}
 return L;};

// A line of points that already lie on the cloth, seen as a pattern piece.
class Path{
 constructor(points,wide=0){this.k=points;this.wide=wide;}
 pick(u){const n=this.k.length-1,x=clamp(u<0?u+1:u)*n,i=Math.min(n-1,Math.floor(x));return [this.k[i],this.k[i+1],x-i];}
 at(u,v=.5){const [a,b,t]=this.pick(u);return a.p.map((x,c)=>lerp(x,b.p[c],t)+(v-.5)*this.wide*lerp((a.up??[0,0,0])[c],(b.up??[0,0,0])[c],t));}
 normal(u){const [a,b,t]=this.pick(u);return unit(a.n.map((x,c)=>lerp(x,b.n[c],t)));}
 weights(u){const [a,b,t]=this.pick(u);return mixW([[a.w,1-t],[b.w,t]]);}
}
const run=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n)),flat=u=>[u,.5];
function finish(K,wear){
 const {t,B,J,one,W,spine,female,arms,jacket,jv,xAt,tunic,torso,plain,clothW,HEM,BELT,PIT,NECK,head,tipX,roof,open,wide,lower,clothOpen}=K,on=(p,up)=>({p,n:gradient(tunic,p),w:clothW(p),up});
 const line=(pts,w,c,o={})=>t.strip(new Path(pts),run(pts.length-1,flat),w,c,{step:1,...o});
 // ---- front edge, buttons, seams ----
 const lipY=roof(0,NECK[1]+.055)-.004,frontX=-.017,down=run(34,k=>{const y=lerp(HEM+.002,lipY,k);return on(jacket.at(xAt(frontX,y),jv(y)));});
 Mesh.mask=0;const coat=y=>y<1.12?128:0,masked=(pts,f)=>{const lo=pts.filter(o=>o.p[1]<1.13),hi=pts.filter(o=>o.p[1]>=1.115);if(lo.length>1){Mesh.mask=128;f(lo);Mesh.mask=0;}if(hi.length>1)f(hi);};
 masked(down,q=>line(q,.0040,C.red,{round:true,upTo:2,lift:.0004}));masked(down.map(o=>({...o,p:add(o.p,[-1,0,0],.0036)})),q=>line(q,.0014,C.seam,{upTo:1,lift:.0003}));
 for(const y of female?[1.390,1.330,1.270,1.210,1.080]:[1.395,1.325,1.255,1.185,1.035]){Mesh.mask=coat(y);t.dome(t.frame(jacket,xAt(.0085,y),jv(y)),.0080,.0034,C.brass,{edge:C.brassDeep,ring:14,rows:3,lift:.0012,upTo:2,gloss:.8});}
 Mesh.mask=0;
 const back=(u,a,b,n=22)=>run(n,k=>{const y=lerp(a,b,k);return on(jacket.at(typeof u==='function'?u(y):u,jv(y)));});
 masked(back(.5,HEM+.004,1.455,30),q=>line(q,.0011,C.seam,{upTo:1,lift:.0008}));Mesh.mask=128;line(back(.5,HEM+.003,BELT-.055,20),.0024,C.seam,{upTo:2,lift:.0011});Mesh.mask=0;
 // the seam that sets each sleeve in
 for(const side of ['left','right']){const a=wide[side],pts=[];for(let i=0;i<=44;i++){const q=i/44*RAD2,at=d=>{const o=a.read(d),dir=add(o.x.map(v=>v*Math.sin(q)),o.z,Math.cos(q));return probe(open,o.c,dir,.14);},g=d=>{const p=at(d);return torso(p)-a.f(p);};let lo=.002,hi=.11;if(g(lo)>0||g(hi)<0){pts.push(null);continue;}for(let r=0;r<16;r++){const m=(lo+hi)/2;g(m)>0?hi=m:lo=m;}const p=at(hi),w=clothOpen(p),v=lower(p,w);if(plain(v)<-.006){pts.push(null);continue;}pts.push({p:v,n:gradient(tunic,v),w});}
  let part=[];const flush=()=>{if(part.length>3)line(part,.0011,C.seam,{upTo:1,lift:.0002});part=[];};for(const o of pts)if(o&&(!part.length||Math.hypot(...sub(o.p,part.at(-1).p))<.03))part.push(o);else flush();flush();}
 // ---- pockets: cloth on cloth, told only by their edge ----
 const flap=(x,y,w,h,button)=>{const c=jacket.at(xAt(x,y),jv(y)),F={o:c,n:gradient(tunic,c),w:clothW(c)};F.y=unit(sub([0,1,0],F.n.map(k=>k*F.n[1])));F.x=cross(F.y,F.n);const fit=(a,b)=>settle(tunic,add(add(c,F.x,a),F.y,b),5);
  const edge=[[-w/2,h/2],[-w/2,-h*.28],[-w*.36,-h/2],[w*.36,-h/2],[w/2,-h*.28],[w/2,h/2],[-w/2,h/2]],pts=[];for(let i=0;i<edge.length-1;i++)for(let k=0;k<5;k++)pts.push(on(fit(lerp(edge[i][0],edge[i+1][0],k/5),lerp(edge[i][1],edge[i+1][1],k/5))));pts.push(pts[0]);
  line(pts,.0016,C.seam,{upTo:1,lift:.0005});if(button)t.dome({...F,o:fit(0,-h*.20)},.0045,.0022,C.brass,{edge:C.brassDeep,ring:10,rows:2,lift:.0008,upTo:0,gloss:.7});};
 if(!female)flap(.068,1.300,.068,.026,true);
 Mesh.mask=128;for(const s of [-1,1])flap(s*(female?.088:.104),BELT-.062,.056,.022,false);Mesh.mask=0;
 // ---- shoulder straps: thin cloth lying on the shoulder ----
 for(const s of [-1,1]){const w=female?.031:.037,x0=female?.064:.070,x1=tipX+(female?.005:.006),pts=run(14,k=>{const x=lerp(x0,x1,k),p=probe(p=>-tunic(p),[s*x,1.56,.026],[0,-1,0],.3);const o=on(p);const e=.004,q=probe(p=>-tunic(p),[s*(x+e),1.56,.026],[0,-1,0],.3),along=unit(sub(q,p));o.up=unit(cross(o.n,along));if(o.up[2]<0)o.up=o.up.map(v=>-v);return o;});
  t.tape(pts,{height:w,thick:.0026,color:C.red,edge:C.redDeep});const P=new Path(pts,w-.0024),rim=[...run(12,k=>[k,1]),[1,.75],[1,.5],[1,.25],...run(12,k=>[1-k,0]),[0,.25],[0,.5],[0,.75],[0,1]];t.strip(P,rim,.0024,C.brass,{round:true,upTo:2,lift:.0024,gloss:.6});
  {const F=t.frame(P,.60,.5);F.w=pts[8].w;t.plate(F,flower(female?.0088:.0102,8),.0016,C.brass,{gloss:.7,side:C.brassDeep,upTo:1,bevel:.0006,lift:.0024});}
  const F=t.frame(P,.10,.5);F.w=pts[1].w;t.dome(F,.0056,.0026,C.brass,{edge:C.brassDeep,ring:12,lift:.0028,upTo:1,gloss:.8});}
 // ---- stand collar: an oval of doubled cloth, hooked in front ----
 {const rx=female?.051:.0575,rz=female?.054:.0620,H=female?.037:.041,foot=a=>roof(Math.sin(a)*rx,NECK[1]+Math.cos(a)*rz)-.008,cw=W(['ribcage',.6],['neck',.4]),N=60,gap=.0045;
  const wall=(u,v,k=0)=>{const a=lerp(gap,1-gap,u)*RAD2,f=Math.max(0,Math.cos(a))**6,y=foot(a),lean=.0035*v;return [NECK[0]+Math.sin(a)*(rx+lean+k),y+(H+.006*(1-Math.cos(a))/2-.005*f)*v,NECK[1]+Math.cos(a)*(rz+lean+k)];};
  const collar=new Piece(N,6,false,(u,v)=>wall(u,v),()=>cw).bake(),inner=new Piece(N,3,false,(u,v)=>wall(u,v,-.0030),()=>cw).bake();
  t.cloth(collar,{});t.cloth(inner,{color:C.navyDeep});t.each((m,s)=>{let l=null;const n=Math.round(N/s);for(let i=0;i<=n;i++){const u=i/n,a=m.v(wall(u,1),[0,1,0],C.navy,cw),b=m.v(wall(u,1,-.0030),[0,1,0],C.navy,cw);if(l)m.q(l[0],a,b,l[1],true);l=[a,b];}});
  t.strip(collar,[[.004,.24],[.004,.97],...run(24,k=>[lerp(.02,.98,k),.972]),[.996,.97],[.996,.24]],.0026,C.red,{round:true,upTo:2,lift:.0004});
  for(const u of [.085,.915])t.plate(t.frame(collar,u,.58),flower(.0056,4),.0012,C.brass,{gloss:.7,side:C.brassDeep,upTo:0,bevel:.0006});
  const shirt=new Piece(40,1,false,(u,v)=>{const p=wall(lerp(.006,.994,u),1,-.0052);p[1]+=lerp(-.012,.0030,v);return p;},()=>cw).bake();t.cloth(shirt,{color:C.white});
  K.collarFront=wall(0,0);K.collarY=foot(0);}
 // ---- cuffs ----
 for(const side of ['left','right']){const a=arms[side],ring=(d,grow=0)=>run(36,k=>{const q=k*RAD2,o=a.read(d),dir=add(o.x.map(v=>v*Math.sin(q)),o.z,Math.cos(q)),p=probe(tunic,o.c,dir,.10);return on(p);});
  for(const back of [.034,.052])line(ring(a.len-back),.0080,C.red,{upTo:2,lift:.0007});line(ring(a.len-.004),.0012,C.seam,{upTo:0,lift:.0004});
  const o=a.read(a.len),cw=one('forearm_'+side),cuff=new Piece(28,1,true,(u,v)=>{const q=u*RAD2,r=female?.0305:.0365,rz=female?.0350:.0425;return add(add(add(o.c,o.x,Math.sin(q)*r),o.z,Math.cos(q)*rz),o.g,lerp(-.014,.0045,v));},()=>cw).bake();t.cloth(cuff,{color:C.white});}
 // ---- belt: one leather strap all the way round, under a cloth tab behind ----
 {const h=.033,bw=spine(BELT),band=run(96,k=>{const p=jacket.at(k,jv(BELT)),g=gradient(tunic,p);return {p,n:unit([g[0],0,g[2]]),up:[0,1,0],w:bw};}),P=new Path(band,h);
  t.tape(band.slice(0,-1),{height:h,thick:.0030,color:C.belt,edge:C.beltEdge,gloss:.35,closed:true});for(const v of [.10,.90])t.strip(P,run(72,k=>[k,v]),.0009,C.beltEdge,{upTo:0,lift:.0032});
  const tab=band.slice(41,56);t.tape(tab.map(o=>({...o,p:add(o.p,o.n,.0030)})),{height:h+.006,thick:.0026,color:C.navy,edge:C.navyDeep});for(const u of [.452,.548])t.dome({...t.frame(P,u,.5),o:add(P.at(u,.5),P.normal(u),.0058)},.0070,.0030,C.brass,{edge:C.brassDeep,ring:12,upTo:1,gloss:.8});
  const F=t.frame(P,0,.5);F.w=bw;F.o=add(F.o,F.n,.0028);const w=.043,hh=.041,b=.0036;for(const [x,y,a,c] of [[0,hh/2-b/2,w,b],[0,-hh/2+b/2,w,b],[w/2-b/2,0,b,hh],[-w/2+b/2,0,b,hh]])t.plate({...F,o:add(add(F.o,F.x,x),F.y,y)},rounded(a,c,.0014,2),.0034,C.brass,{gloss:.7,side:C.brassDeep,bevel:.0008});
  t.plate({...F,o:add(F.o,F.x,.006)},rounded(.026,.0026,.0010,2),.0034,C.brass,{gloss:.7,side:C.brassDeep,bevel:.0006,upTo:1});
  t.plate({...t.frame(P,.095,.5),w:bw},rounded(.010,h+.003,.002,2),.0050,C.belt,{gloss:.3,side:C.beltEdge,upTo:1});
  // Pouches are soft boxes of leather; the flap is a second skin cut to a curve.
  if(wear.pouches)for(const s of [-1,1]){const G=t.frame(P,s*.165,.5),n=unit([G.n[0],0,G.n[2]]),X=cross([0,1,0],n),o=add(add(G.o,n,.0165),[0,1,0],-.026),loc=p=>{const q=sub(p,o);return [dot(q,X),q[1],dot(q,n)];},bag=p=>{const [x,y,z]=loc(p),r=.011,dx=Math.abs(x)-(.0290-.02*(y+.043))+r,dy=Math.abs(y)-.044+r,dz=Math.abs(z-.0015*Math.cos(x*40))-.0145+r;return Math.hypot(Math.max(dx,0),Math.max(dy,0),Math.max(dz,0))+Math.min(0,Math.max(dx,dy,dz))-r;},lid=p=>bag(p)-.0024,lo=o.map((v,k)=>v-(k===1?.055:.045)),hi=o.map((v,k)=>v+(k===1?.055:.045));
   const cells=[.0062,.0105,.018],weights=()=>bw;t.weave(bag,lo,hi,{color:C.belt,weights,gloss:.3,cells,passes:4});
   const cutLid=p=>{const [x,y,z]=loc(p);return Math.min(y+.0035-7.5*x*x-(z<.006?.010*ss(.006,-.006,z):0),z+.0100);};t.weave(lid,lo,hi,{color:C.belt.map(v=>v*1.06),weights,gloss:.3,cells,passes:4,keep:cutLid,hem:.0022});
   const c=probe(lid,add(o,[0,1,0],.004),n,.05);t.dome({o:c,n,x:X,y:[0,1,0],w:bw},.0046,.0024,C.brass,{ring:10,edge:C.brassDeep,upTo:1,lift:.0004,gloss:.8});}
 }
 // ---- the women's small red knot, tied to the collar hook ----
 if(wear.cord){const cw=W(['ribcage',.75],['neck',.25]),z0=K.collarFront[2]+.005,y0=K.collarY+.010,face=(x,y)=>{const p=probe(tunic,[x,Math.min(y,lipY),K.zc],[0,0,1],.3);return Math.max(p[2]+.0032,y>lipY-.004?z0:0);},at=(x,y,k=0)=>[x,y0+y,face(x,y0+y)+k];
  const cord=(pts,r=.0019)=>t.each((m,s)=>{const N=pts.length,R=s>1?4:6;let last=null;pts.forEach((p,i)=>{const g=unit(sub(pts[Math.min(N-1,i+1)],pts[Math.max(0,i-1)])),a=unit(cross(g,[0,0,1])),b=cross(g,a),ids=[];for(let k=0;k<R;k++){const q=k/R*RAD2,d=add(a.map(x=>x*Math.cos(q)),b,Math.sin(q));ids.push(m.v(add(p,d,r),d,C.red,cw));}if(last)for(let k=0;k<R;k++)m.q(last[k],last[(k+1)%R],ids[(k+1)%R],ids[k],false);last=ids;});},1);
  for(const s of [-1,1]){cord(run(18,k=>{const a=k*RAD2;return at(s*.0112*(1-Math.cos(a)),-.0075*Math.sin(a)-.0050*(1-Math.cos(a)),.0025*Math.sin(a/2));}));cord(run(14,k=>at(s*(.0015+.0095*k**.8),-.003-(s<0?.056:.050)*k,.0006)));}
  t.dome({o:at(0,-.001,.0022),n:[0,0,1],x:[1,0,0],y:[0,1,0],w:cw},.0046,.0036,C.red,{gloss:0,ring:8,upTo:1});}
 if(wear.trousers){const legs=trousers(K);for(const side of ['left','right'])t.strip(legs[side],run(34,k=>[.25,lerp(.012,.90,k)]),.0100,C.red,{upTo:2,lift:.0007,step:.03});}
 // The rest is modelled on the feet and head in the reference pose.
 Mesh.space=0;let skirt=null;const leg=(side,s)=>B.pick((k,p,n)=>(k==='leg'||k==='foot'||k==='trunk')&&(n.includes(side)||(k==='trunk'&&p[1]<1.05&&p[0]*s>-.004)));{const J=K.R;
 if(wear.skirt){
  // Rest rings only; the runtime lets the legs carry it.
  const y0=.270,y1=.985,NV=22,NUs=160,pleats=[.062,.19,.31,.438,.562,.69,.81,.938];
  const fall=curve([[y0,.236,.214],[.45,.212,.186],[.65,.184,.151],[.80,.161,.119],[.90,.145,.094],[1,.130,.080]]),piece=new Piece(NUs,NV,true,(u,v)=>{const y=lerp(y0,y1,v),a=u*2*Math.PI,h=fall(y),r=1/Math.sqrt((Math.sin(a)/h[0])**2+(Math.cos(a)/h[1])**2);
    // Box pleats: flat panels that step under one another, opening towards the hem.
    let fold=0;for(const [q,p] of pleats.entries()){const x=(((u-p+1.5)%1)-.5)*2*Math.PI*r,w=lerp(.030,.010,ss(y0,.9,y));fold+=(x>0?Math.max(0,1-x/w)**1.4:Math.max(0,1+x/.004))*[1,.8,.9,1,1,.9,.8,1][q];}fold=Math.min(1,fold);const depth=lerp(.021,.002,ss(y0,.90,y));return [Math.sin(a)*(r-fold*depth),y,.040+Math.cos(a)*(r-fold*depth)];},p=>one('pelvis')).bake();
  Mesh.mask=255;t.cloth(piece,{shade:(u,v)=>{const y=lerp(y0,y1,v);let k=1-.34*ss(HEM-.075,HEM+.01,y);for(const p of pleats){const d=((u-p+1.5)%1)-.5;k*=1-.16*Math.exp(-((d/.006)**2))*(1-ss(.55,.92,v));}return k;}});
  for(const p of pleats)t.strip(piece,Array.from({length:21},(_,i)=>[p,.003+i/20*.93]),.0011,C.seam,{upTo:0,lift:.0004});Mesh.mask=0;
  skirt={bottom:y0,top:y1,centre:[0,.040]};
 }
 // ---- shoes ----
 for(const [side,s] of [['left',1],['right',-1]]){
  const foot=B.pick((k,p,n)=>n.includes(side)&&(k==='foot'||k==='leg')&&p[1]<.2),low=foot.flatMap(f=>f.map(i=>B.p[i])).filter(p=>p[1]<.05).map(p=>[s*p[0],p[2]]),H=hull(low),xs=H.map(p=>p[0]),zs=H.map(p=>p[1]),c=[(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...zs)+Math.max(...zs))/2],M=44,out=smoothRing(Array.from({length:M},(_,i)=>reach(H,c,i/M*2*Math.PI)),2).map(r=>r+.0055);
  const ank=[J['foot_'+side][0]*s,J['foot_'+side][2]-.006],topY=wear.boots?.118:.100,skinTop=(x,z)=>{let best=0;for(const f of foot){const [a,b,q]=f.map(i=>B.p[i]),d=(b[0]-a[0])*(q[2]-a[2])-(q[0]-a[0])*(b[2]-a[2]);if(Math.abs(d)<1e-12)continue;const X=x*s,u=((X-a[0])*(q[2]-a[2])-(q[0]-a[0])*(z-a[2]))/d,v=((b[0]-a[0])*(z-a[2])-(X-a[0])*(b[2]-a[2]))/d;if(u<0||v<0||u+v>1)continue;best=Math.max(best,a[1]+(b[1]-a[1])*u+(q[1]-a[1])*v);}return best;};
  const NV=16,shoe=new Piece(M,NV,true,(u,v)=>{const i=Math.round(u*M)%M,a=u*2*Math.PI,bx=c[0]+Math.sin(a)*out[i],bz=c[1]+Math.cos(a)*out[i],tx=ank[0]+Math.sin(a)*(wear.boots?.034:.035),tz=ank[1]+Math.cos(a)*(wear.boots?.040:.042);if(v<.26){const k=v/.26;return [s*(bx+Math.sin(a)*.002*Math.sin(k*Math.PI)),.006+.026*k,bz+Math.cos(a)*.002*Math.sin(k*Math.PI)];}
     const k=((v-.26)/.74),e=k**1.15,x=lerp(bx,tx,e),z=lerp(bz,tz,e),h=Math.min(topY,skinTop(x,z)+.0075),y=lerp(.032,topY,k**1.9);return [s*x,Math.max(k>.02?h:0,y*.55+.45*.032,lerp(.032,topY,k**3)),z];},p=>{const k=ss(.085,.125,p[1]);return W(['foot_'+side,1-k],['shin_'+side,k]);}).relax(5,.55,(u,v)=>v<.2||v>.95);
  shoe.flip=s<0;shoe.bake();t.cloth(shoe,{color:C.black,gloss:.35});
  t.strip(shoe,Array.from({length:25},(_,i)=>[lerp(-.125,.125,i/24),.30+.17*Math.cos(lerp(-1,1,i/24)*Math.PI/2)**.7]),.0014,C.sole,{upTo:0,lift:.0005});
  for(let i=0;i<4;i++)t.strip(shoe,[[-.045+.004*i,.60+i*.07],[.045-.004*i,.60+i*.07]],.0024,C.sole,{upTo:0,lift:.0012,round:true});
  const sole=new Piece(M,2,true,(u,v)=>{const i=Math.round(u*M)%M,a=u*2*Math.PI,r=out[i]+.0045;return [s*(c[0]+Math.sin(a)*r),-.006+v*.016,c[1]+Math.cos(a)*r];},()=>one('foot_'+side));sole.flip=s<0;sole.bake();t.cloth(sole,{color:C.sole,gloss:.1});
  t.each((m,st)=>{const n=M/st,ids=[];for(let i=0;i<n;i++)ids.push(m.v(sole.at(i/n,1),[0,1,0],C.sole,one('foot_'+side)));const mid=m.v([s*c[0],.010,c[1]],[0,1,0],C.sole,one('foot_'+side));for(let i=0;i<n;i++){const a=ids[i],b=ids[(i+1)%n];s<0?m.f.push(a,mid,b):m.f.push(a,b,mid);}});
  if(wear.boots){const tris=leg(side,s),by=.36,shaft=new Piece(28,14,true,(u,v)=>{const y=lerp(.080,by,v),q=slice(B,tris,Math.max(.12,y)).map(p=>[s*p[0],p[1]]),h=hull(q),cx=[(Math.min(...q.map(p=>p[0]))+Math.max(...q.map(p=>p[0])))/2,(Math.min(...q.map(p=>p[1]))+Math.max(...q.map(p=>p[1])))/2],a=u*2*Math.PI,r=Math.max(.047,reach(h,cx,a)+.007);return [s*(cx[0]+Math.sin(a)*r),y,cx[1]+Math.cos(a)*r];},p=>{const k=ss(.085,.14,p[1]);return W(['foot_'+side,1-k],['shin_'+side,k]);}).relax(3,.4);shaft.flip=s<0;shaft.bake();t.cloth(shaft,{color:C.black,gloss:.32});for(let i=0;i<5;i++)t.strip(shaft,[[-.05,.08+i*.085],[.05,.08+i*.085]],.0022,C.sole,{upTo:0,lift:.001,round:true});}
 }

 // ---- cap ----
 {const hp=one('head'),yb=1.668,hh=y=>hull(slice(B,head,y).filter(p=>Math.abs(p[0])<.12)),base=hh(yb),up=hh(1.705),c=[0,.032],M=72,rb=smoothRing(Array.from({length:M},(_,i)=>{const a=i/M*2*Math.PI;return Math.max(reach(base,c,a),reach(up,c,a))+.0075;}),6),bandH=.041,tilt=z=>.10*(z-c[1]);
  const ringAt=(u,k,y,dz=0)=>{const a=u*2*Math.PI,r=rb[Math.round(u*M)%M]*k,z=c[1]+Math.cos(a)*r+dz;return [Math.sin(a)*r,y+tilt(z),z];};
  const band=new Piece(M,4,true,(u,v)=>ringAt(u,1+.012*v,yb+bandH*v),()=>hp).bake();t.cloth(band,{rim:1,color:C.red});
  const all=v=>Array.from({length:M+1},(_,i)=>[i/M,v]);t.strip(band,all(.965),.0024,C.navyDeep,{round:true,upTo:2});
  // the crown: flares out of the band, highest over the badge
  const prof=[[0,1.010,0],[.16,1.060,.012],[.34,1.140,.027],[.46,1.190,.039],[.53,1.205,.0465],[.60,1.180,.0535],[.74,.95,.0630],[.88,.55,.0690],[1,.02,.0710]];
  const crown=new Piece(M,22,true,(u,v)=>{const [k,h]=table(prof,v),a=u*2*Math.PI,f=Math.cos(a)*Math.min(1,k),lift=(1+.16*f)*h;const p=ringAt(u,k,yb+bandH+lift*.98,-.004*v);p[1]+=.055*(p[2]-c[1])*ss(.2,.6,v);return p;},()=>hp).bake();
  t.cloth(crown,{});t.strip(crown,all(.535),.0028,C.red,{round:true,upTo:2});t.strip(crown,[[0,.02],[0,.5]],.0012,C.seam,{upTo:0});for(const u of [.25,.5,.75])t.strip(crown,[[u,.02],[u,.5]],.0011,C.seam,{upTo:0});
  // peak
  const sp=.205,peak=new Piece(28,8,false,(u,v)=>{const w=(u-.5)*2,q=w*sp,p=ringAt((q+1)%1,1.004,yb+.004),a=q*2*Math.PI,out=.052*Math.cos(w*Math.PI/2)**.62*v;const d=unit([Math.sin(a)*.55,0,Math.cos(a)+.35]);return [p[0]+d[0]*out,p[1]-out*.70-.012*v*v*Math.cos(w*Math.PI/2),p[2]+d[2]*out];},()=>hp);peak.P.forEach(()=>0);
  const raw=peak.P;peak.P=raw.map((_,k)=>{const i=k%29,j=(k/29)|0,w=(i/28-.5)*2,q=((w*sp)%1+1)%1,M2=M,f=q*M2,i0=Math.floor(f)%M2,r=lerp(rb[i0],rb[(i0+1)%M2],f-Math.floor(f))*1.004,a=q*2*Math.PI,v=j/8,z=c[1]+Math.cos(a)*r,o=.041*Math.cos(w*Math.PI/2)**.62*v,d=unit([Math.sin(a)*.5,0,Math.cos(a)+.35]);return [Math.sin(a)*r+d[0]*o,yb+.001+tilt(z)-o*.66-.008*v*v*Math.cos(w*Math.PI/2),z+d[2]*o];});peak.flip=true;peak.bake();
  t.cloth(peak,{color:C.black,gloss:.55,lift:.0009});peak.flip=false;t.cloth(peak,{color:C.sole,lift:.0009});peak.flip=true;
  t.strip(peak,Array.from({length:29},(_,i)=>[i/28,.985]),.0026,C.black.map(x=>x*.9),{round:true,gloss:.3,upTo:2,lift:.0004});
  // chin strap across the front, its slides and side buttons
  const strap=(v,w)=>Array.from({length:33},(_,i)=>[lerp(-.215,.215,i/32),v]);t.strip(band,strap(.24),.0095,C.black,{lift:.0022,gloss:.4,upTo:2});for(const e of [-1,1])t.strip(band,strap(.24+e*.10),.0014,C.sole,{lift:.0036,upTo:0});
  for(const u of [-.215,.215]){const F=t.frame(band,u,.24);F.o=add(F.o,F.n,.002);t.dome(F,.0060,.0034,C.brass,{edge:C.brassDeep,ring:12,upTo:2});}
  for(const u of [-.165,.165])t.plate(t.frame(band,u,.24),rounded(.007,.0125,.0016,2),.0036,C.black,{gloss:.6,side:C.sole,upTo:1});
  // the five-petalled badge
  const F=t.frame(band,0,.92);F.o=add(F.o,F.n,.0022);const R=.0180;for(let i=0;i<5;i++){const a=i/5*2*Math.PI,at=[Math.sin(a)*R*.56,Math.cos(a)*R*.56];t.dome(F,R*.44,.0030,C.brass,{at,ring:14,rows:4,edge:C.brassDeep,upTo:2,lift:.0005});}
  t.dome(F,R*.24,.0048,C.brass,{ring:10,rows:3,edge:C.brassDeep,upTo:1});for(let i=0;i<5;i++){const a=(i+.5)/5*2*Math.PI;t.plate({...F,o:add(add(F.o,F.x,Math.sin(a)*R*.40),F.y,Math.cos(a)*R*.40)},rounded(.0012,.0012,.0005,1),.0024,C.brassDeep,{upTo:0,bevel:.0002});}
  // cropped hair under the men's cap
  if(wear.crop){const centre=[0,1.655,.025],skull=B.pick((k,p)=>k==='head'&&Math.abs(p[0])<.0955),hit=d=>{let r=.09;for(const f of skull){const [a,b,q]=f.map(i=>sub(B.p[i],centre)),e1=sub(b,a),e2=sub(q,a),h=cross(d,e2),det=dot(e1,h);if(Math.abs(det)<1e-12)continue;const s=a.map(x=>-x),u=dot(s,h)/det;if(u<0||u>1)continue;const Q=cross(s,e1),v=dot(d,Q)/det;if(v<0||u+v>1)continue;const k=dot(e2,Q)/det;if(k>0)r=Math.max(r,k);}return r;};
   const line=table.bind(null,[[0,1.71],[.16,1.70],[.205,1.655],[.235,1.612],[.262,1.618],[.285,1.60],[.33,1.556],[.40,1.535],[.5,1.528]]);
   const hair=new Piece(48,14,true,(u,v)=>{const a=u*2*Math.PI,m=u>.5?1-u:u,yl=line(m)[0],top=1.745,e0=Math.atan2(top-centre[1],.05),e1=Math.atan2(yl-centre[1],.088),e=lerp(e1,e0,v),d=[Math.sin(a)*Math.cos(e),Math.sin(e),Math.cos(a)*Math.cos(e)],r=hit(d)+.0075+.004*Math.sin(Math.min(1,v*2.4)*Math.PI/2);return add(centre,d,r);},()=>hp).relax(3,.4).bake();
   t.cloth(hair,{color:C.hair,gloss:.12,shade:(u,v)=>.92+.08*Math.sin(u*150)});}
  if(wear.crop)wear.scalp=(x,y,z)=>{const a=Math.atan2(x,z-.025),m=Math.abs(a)/(2*Math.PI),yl=table([[0,1.71],[.16,1.70],[.205,1.655],[.235,1.612],[.262,1.618],[.285,1.60],[.33,1.556],[.40,1.535],[.5,1.528]],m)[0];return y>yl+.012;};
  // Hair ends just inside the band; the ring is how wide it may be there.
  const at=q=>rb[Math.round(q*M)%M]+.0025;wear.hat={y:yb+.002-J.head[1],slope:.10,z:c[1]-J.head[2],ring:[at(.25),at(0),at(.5)]};
 }

 }
 const hide=B.p.map((p,i)=>{const k=B.parts[i],y=p[1];if(i>=B.n)return 0;if(k==='foot'||k==='trunk')return 1;if(k==='leg')return !wear.skirt||y<.30||y>.36?1:0;if(k==='arm')return y>K.R.hand_left[1]+.018?1:0;if(k==='neck'&&y<1.486)return 1;return wear.scalp?.(...p)&&(k==='head'||k==='neck')?1:0;});
 return {hidden:enc(Uint8Array.from(hide,x=>x?255:0)),skirt,hat:wear.hat??null};
}

const enc=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64'),SCALE=16000,outfits={};
const PLAN={male:{pouches:true,trousers:true,crop:true},female:{cord:true,skirt:true,boots:true}};
for(const [body,wear] of Object.entries(PLAN)){
 const K=dress(body,wear),{t}=K,made=finish(K,wear),names=t.names,bones=[...new Set(t.levels.flatMap(m=>m.w.flatMap(w=>w.map(x=>x[0]))))].sort((a,b)=>a-b);
 const levels=t.levels.map(m=>{
  const n=m.p.length,J=new Uint8Array(n*4),W=new Uint8Array(n*4),P=new Int16Array(n*3),N=new Int8Array(n*3);
  m.w.forEach((w,i)=>{let left=255;w.forEach(([b,x],k)=>{const q=k===w.length-1?left:Math.min(left,Math.round(x*255));J[i*4+k]=bones.indexOf(b);W[i*4+k]=q;left-=q;});
   const [p,nn]=m.s[i]?K.S.back(m.p[i],unit(m.n[i]),[0,1,2,3].map(k=>bones[J[i*4+k]]),[0,1,2,3].map(k=>W[i*4+k]/255)):[m.p[i],unit(m.n[i])];
   if(![...p,...nn].every(Number.isFinite))throw Error('Non-finite uniform '+body);for(let k=0;k<3;k++){P[i*3+k]=Math.round(p[k]*SCALE);N[i*3+k]=Math.round(nn[k]*127);}});
  return {vertices:n,P,J,W,cut:enc(Int16Array.from({length:n},(_,i)=>P[i*3+1])),normal:enc(N),color:enc(Uint8Array.from(m.c.flatMap((c,i)=>[...c.map(x=>clamp(Math.round(x),0,255)),Math.round(m.g[i]*255)]))),joint:enc(J),weight:enc(W),index:enc(Uint32Array.from(m.f)),mask:enc(Uint8Array.from(m.m))};});
 // Fitting: every vertex goes with the skin it lay on.
 const form=K.B.actor,wearer=createStudioModel(T,worn,normalizeStudioCharacter({body}),{clothing:false}),from=referenceSurface(T,form),to=referenceSurface(T,wearer),scale=wearer.units/form.units,headScale=BODY_SHAPE[body].head/FORM[body].head;let shift=[0,0,0];
 for(const l of levels){const rest=Float32Array.from(l.P,v=>v/SCALE),mask=new Uint8Array(Buffer.from(l.mask,'base64')),bind=bindToSkin(form,from,{position:rest,joint:l.J,weight:l.W,skirt:mask},bones.map(b=>names[b]),48),q=followSkin(bind,rest,from,to,{scale,headScale},new Float32Array(rest.length));if(!q.every(Number.isFinite))throw Error('Non-finite fitting '+body);
  if(made.skirt){let n=0;shift=[0,0,0];for(let i=0;i<mask.length;i++)if(mask[i]>200){for(let k=0;k<3;k++)shift[k]+=q[i*3+k]-rest[i*3+k];n++;}shift=shift.map(v=>v/n);}
  l.position=enc(Int16Array.from(q,v=>Math.round(v*SCALE)));delete l.P;delete l.J;delete l.W;}
 if(made.skirt)made.skirt.centre=[made.skirt.centre[0]+shift[0],made.skirt.centre[1]+shift[2]];
 made.hat={y:made.hat.y*scale*headScale,slope:made.hat.slope,z:made.hat.z*scale*headScale,ring:made.hat.ring.map(v=>+(v*scale*headScale).toFixed(5))};made.girth=scale*(1+.6*(BODY_SHAPE[body].thigh/FORM[body].thigh-1));
 outfits[body]={bones:bones.map(b=>names[b]),levels,...made};
 console.log(body,t.levels.map(m=>m.p.length+'v/'+m.f.length/3+'t').join(' '),bones.length,'bones');
}
const buf=gzipSync(JSON.stringify({version:2,id:'officer-v1',scale:1/SCALE,outfits}),{level:9});writeFileSync(OUT,buf);console.log(OUT,buf.length);

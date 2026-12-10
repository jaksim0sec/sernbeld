import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {EDGE,meshData,meshHeight,clipFar} from '../../platform/web/outer-terrain.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
export function prepareOuterRender(d,far,inner,sourceSha256,oracle,out){
 const B=EDGE,N=Math.sqrt(far.positions.length/3);assert(Number.isInteger(N));
 const axis=Array.from({length:N},(_,i)=>far.positions[i*3]),extent=axis.find(v=>v>=1500);
 assert(extent>1500&&axis.includes(1280)&&axis.includes(-1280)&&axis.includes(-extent));
 const first=axis.indexOf(-extent),last=axis.indexOf(extent),tiles=[],parts=[];let offset=0;
 const innerH=(x,z)=>{
  const gx=Math.max(0,Math.min(1024,(x+1280)/2.5)),gz=Math.max(0,Math.min(1024,(z+1280)/2.5)),i=Math.min(1023,Math.floor(gx)),j=Math.min(1023,Math.floor(gz)),u=gx-i,v=gz-j,k=j*1025+i;
  const [a,b,c,e]=[inner[k],inner[k+1],inner[k+1025],inner[k+1026]].map(x=>x/1000);return u+v<=1?a+(b-a)*u+(c-a)*v:e+(c-e)*(1-u)+(b-e)*(1-v);
 };
 const atInner=(x,z)=>Math.max(Math.abs(x),Math.abs(z))===1280,atFar=(x,z)=>Math.max(Math.abs(x),Math.abs(z))===extent;
 // Preserve the one-sided limit of the original procedural fallback. The
 // stored grid remains untouched, and a vertical strip connects the two.
 const outerLimit=(x,z)=>{if(atInner(x,z)){const eps=1e-6;if(Math.abs(x)===1280)x+=Math.sign(x)*eps;if(Math.abs(z)===1280)z+=Math.sign(z)*eps;}return d.sample(x,z);};
 const source=(x,z)=>Math.max(Math.abs(x),Math.abs(z))<1280?innerH(x,z):outerLimit(x,z);
 const normal=(x,z)=>{const e=1.25,dx=source(x-e,z)-source(x+e,z),dz=source(x,z-e)-source(x,z+e),l=Math.hypot(dx,2*e,dz);return [dx/l,2*e/l,dz/l];};
 const farValue=(i,j,u,v,norm=false)=>{
  const arr=norm?far.normals:far.positions,a=(j*N+i)*3,b=a+3,c=a+N*3,e=c+3;
  const value=k=>u+v<=1?arr[a+k]+(arr[b+k]-arr[a+k])*u+(arr[c+k]-arr[a+k])*v:arr[e+k]+(arr[c+k]-arr[e+k])*(1-u)+(arr[b+k]-arr[e+k])*(1-v);
  if(!norm)return value(1);const n=[value(0),value(1),value(2)],l=Math.hypot(...n);return n.map(v=>v/l);
 };
 const points=new Map();for(const q of oracle){const [x,z]=q;let i=first,j=first;while(i<last-1&&x>=axis[i+1])i++;while(j<last-1&&z>=axis[j+1])j++;const k=i+','+j;if(!points.has(k))points.set(k,[]);points.get(k).push(q);}
 let maxLand=0,maxShallow=0,maxAll=0,maxSourceJump=0,maxSeamClosureError=0,maxCoarse=0,measured=0,refined=0,worst=null;const seams=new Map(),walls=[],fine=new Map(),holdouts=new Map(),regressions=new Map();let holdoutCount=0,holdoutLandMax=0,holdoutShallowMax=0,holdoutLandCount=0,holdoutShallowCount=0,holdoutWorst=null,extraFine=0,ultraFine=0;const holdoutProbes=[],regressionProbes=[];
 // Classify before emitting tiles so both sides choose identical edge
 // resolution. Only coastal tiles and their direct neighbors get denser data.
 for(let j=first;j<last;j++)for(let i=first;i<last;i++){
  const x0=axis[i],z0=axis[j],x1=axis[i+1],z1=axis[j+1];if(x0>=-1280&&x1<=1280&&z0>=-1280&&z1<=1280)continue;
  let coastal=(points.get(i+','+j)??[]).some(q=>q[2]>-4);
  for(let b=0;b<=32&&!coastal;b++)for(let a=0;a<=32;a++)if(source(x0+(x1-x0)*a/32,z0+(z1-z0)*b/32)>-4){coastal=true;break;}
  if(coastal){
   const key=i+','+j,bounds=[x0,z0,x1,z1],height=(a,b,R)=>{const x=x0+(x1-x0)*a/R,z=z0+(z1-z0)*b/R;return atFar(x,z)?farValue(i,j,a/R,b/R):source(x,z);};
   const check=[],holdout=[],regression=[];
   const make=(a,b,u,v,n)=>{const x=x0+(x1-x0)*(a+u)/n,z=z0+(z1-z0)*(b+v)/n;return [x,z,d.sample(x,z)];};
   // Previous independent probes become explicit regression/selection evidence.
   // New 64-stratum offsets are disjoint and never participate in selection.
   for(let b=0;b<48;b++)for(let a=0;a<48;a++){
    const t=make(a,b,.23,.37,48),r=make(a,b,.71,.83,48);
    if(t[2]>=-1.4)check.push(t);if(r[2]>=-1.4){check.push(r);regression.push(r);}
   }
   for(let b=0;b<64;b++)for(let a=0;a<64;a++){
    const h=make(a,b,.43,.19,64);if(h[2]>=-1.4)holdout.push(h);
   }
   holdouts.set(key,holdout);regressions.set(key,regression);
   const probes=[...check,...(points.get(key)??[]).filter(v=>v[2]>=-1.4)];
   // Escalate only locally where real source curvature defeats the current
   // triangulation. Do not use the new holdout to select the resolution.
   let selected=128;
   for(const R of [128,256]){
    const tile={bounds,resolution:R,edgeSteps:[R,R,R,R]},grid=new Float32Array((R+1)**2);
    for(let b=0;b<=R;b++)for(let a=0;a<=R;a++)grid[b*(R+1)+a]=height(a,b,R);
    const mesh=meshData(tile,grid,R);
    const difficult=probes.some(([x,z,y])=>{const h=meshHeight(mesh,tile,R,x,z);return h===null||Math.abs(h-y)>(y>=0?.08:.04);});
    if(!difficult)break;
    selected=R*2;
   }
   fine.set(key,selected);if(selected>=256)extraFine++;if(selected===512)ultraFine++;
  }
 }
 const wallTriangle=(a,b,c)=>{const d=Math.hypot(...a.map((v,k)=>v-b[k])),e=Math.hypot(...a.map((v,k)=>v-c[k]));if(d>1e-7&&e>1e-7)walls.push(...a,...b,...c,...c,...b,...a);};
 const wallSegment=(a,b)=>{const [x0,z0,h0,g0]=a,[x1,z1,h1,g1]=b,d0=h0-g0,d1=h1-g1;
  const A=[x0,g0,z0],B=[x1,g1,z1],C=[x0,h0,z0],D=[x1,h1,z1];
  if(Math.max(Math.abs(d0),Math.abs(d1))<1e-6)return;
  if(d0*d1<0){const t=d0/(d0-d1),P=A.map((v,k)=>v+(B[k]-v)*t);wallTriangle(A,C,P);wallTriangle(P,D,B);}
  else{if(Math.abs(d0)>1e-6)wallTriangle(A,C,B);if(Math.abs(d1)>1e-6)wallTriangle(B,C,D);}
 };
 for(let j=first;j<last;j++)for(let i=first;i<last;i++){
  const x0=axis[i],z0=axis[j],x1=axis[i+1],z1=axis[j+1];
  if(x0>=-1280&&x1<=1280&&z0>=-1280&&z1<=1280)continue;
  const coord=(a,b,R)=>[x0+(x1-x0)*a/R,z0+(z1-z0)*b/R];
  const height=(a,b,R)=>{const [x,z]=coord(a,b,R);return atFar(x,z)?farValue(i,j,a/R,b/R):source(x,z);};
  const detail=fine.get(i+','+j)??32,edgeSteps=[[i,j-1],[i+1,j],[i,j+1],[i-1,j]].map(([a,b])=>Math.max(detail,fine.get(a+','+b)??32)),R=Math.max(detail,...edgeSteps),grid=new Float32Array((R+1)**2);
  for(let b=0;b<=R;b++)for(let a=0;a<=R;a++){const h=height(a,b,R);assert(Number.isFinite(h));grid[b*(R+1)+a]=h;}
  const probe=points.get(i+','+j)??[];if(detail>32)refined++;
  const tile={id:i+','+j,bounds:[x0,z0,x1,z1],resolution:R,detail,edgeSteps,offset,normalOffset:offset+grid.length};
  const sides=[(q,B)=>[q,0],(q,B)=>[B,q],(q,B)=>[B-q,B],(q,B)=>[0,B-q]],normals=[];
  for(let side=0;side<4;side++){const B=edgeSteps[side],edge=[];for(let q=0;q<=B;q++){
   const [a,b]=sides[side](q,B),[x,z]=coord(a,b,B),y=grid[b*R/B*(R+1)+a*R/B],n=atFar(x,z)?farValue(i,j,a/B,b/B,true):normal(x,z);
   normals.push(...n);if(atInner(x,z)){const g=innerH(x,z);maxSourceJump=Math.max(maxSourceJump,Math.abs(y-g));maxSeamClosureError=Math.max(maxSeamClosureError,Math.abs(Math.fround(g)-g));edge.push([x,z,y,g]);}else edge.push(null);
   const key=Math.fround(x)+','+Math.fround(z),prev=seams.get(key);if(prev){assert.equal(y,prev[0],'outer shared edge height '+key);for(let k=0;k<3;k++)assert(Math.abs(n[k]-prev[k+1])<1e-6,'outer shared edge normal '+key);}else seams.set(key,[y,...n]);
  }for(let k=1;k<edge.length;k++)if(edge[k-1]&&edge[k])wallSegment(edge[k-1],edge[k]);}
  const near=meshData(tile,grid,detail),coarse=meshData(tile,grid,4);
  for(let k=0;k<near.edges.length;k++)for(let c=0;c<3;c++)assert.equal(near.positions[near.edges[k]*3+c],coarse.positions[coarse.edges[k]*3+c]);
  for(const [x,z,y] of probe){const h=meshHeight(near,tile,detail,x,z),hc=meshHeight(coarse,tile,4,x,z);assert(h!==null&&hc!==null,'outer mesh coverage '+tile.id+' '+x+','+z);const e=Math.abs(h-y);measured++;if(e>maxAll){maxAll=e;worst={x,z,expected:y,actual:h,tile:tile.id};}if(y>=0)maxLand=Math.max(maxLand,e);if(y>=-1.4&&y<0)maxShallow=Math.max(maxShallow,e);maxCoarse=Math.max(maxCoarse,Math.abs(hc-y));}
  for(const [x,z,y] of holdouts.get(tile.id)??[]){const h=meshHeight(near,tile,detail,x,z);assert(h!==null,'outer holdout coverage');const e=Math.abs(h-y);holdoutCount++;if(y>=0){holdoutLandCount++;if(e>holdoutLandMax){holdoutLandMax=e;holdoutWorst={x,z,expected:y,actual:h,tile:tile.id};}}else{holdoutShallowCount++;holdoutShallowMax=Math.max(holdoutShallowMax,e);}}
  for(const q of holdouts.get(tile.id)??[])holdoutProbes.push(q);for(const q of regressions.get(tile.id)??[])regressionProbes.push(q);
  const norm=Float32Array.from(normals);parts.push(Buffer.from(grid.buffer),Buffer.from(norm.buffer));tiles.push(tile);offset+=grid.length+norm.length;
 }
 assert.equal(measured,oracle.length);const wallData=Float32Array.from(walls);parts.push(Buffer.from(wallData.buffer));const bytes=Buffer.concat(parts),retained=clipFar(far.positions,far.indices,extent);
 const meta={version:2,sourceSha256,extent,edge:B,tiles,seamOffset:offset,seamFloats:wallData.length,bytes:bytes.length,sha256:hash(bytes),farTriangles:retained.length/3,holdoutProbes,regressionProbes,diagnostics:{probes:measured,refined,maxAll,maxLand,maxShallow,maxSourceJump,maxSeamClosureError,maxCoarse,worst,edgeVertices:seams.size,seamTriangles:wallData.length/9,extraFine,ultraFine,holdoutCount,holdoutLandCount,holdoutShallowCount,holdoutLandMax,holdoutShallowMax,holdoutWorst}};
 const raw=JSON.stringify(meta);writeFileSync(new URL('outer-render.json',out),raw);writeFileSync(new URL('outer-render.f32',out),bytes);
 console.log('OUTER_RENDER_SOURCE_LOD',JSON.stringify({...meta.diagnostics,tiles:tiles.length,extent,bytes:bytes.length,farTriangles:meta.farTriangles}));
 return {manifestSha256:hash(raw),sha256:meta.sha256,bytes:bytes.length,extent,tiles:tiles.length,farTriangles:meta.farTriangles,diagnostics:meta.diagnostics};
}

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
 const source=(x,z)=>Math.max(Math.abs(x),Math.abs(z))<=1280?innerH(x,z):d.sample(x,z);
 const normal=(x,z)=>{const e=1.25,dx=source(x-e,z)-source(x+e,z),dz=source(x,z-e)-source(x,z+e),l=Math.hypot(dx,2*e,dz);return [dx/l,2*e/l,dz/l];};
 const farValue=(i,j,u,v,norm=false)=>{
  const arr=norm?far.normals:far.positions,a=(j*N+i)*3,b=a+3,c=a+N*3,e=c+3;
  const value=k=>u+v<=1?arr[a+k]+(arr[b+k]-arr[a+k])*u+(arr[c+k]-arr[a+k])*v:arr[e+k]+(arr[c+k]-arr[e+k])*(1-u)+(arr[b+k]-arr[e+k])*(1-v);
  if(!norm)return value(1);const n=[value(0),value(1),value(2)],l=Math.hypot(...n);return n.map(v=>v/l);
 };
 const points=new Map();for(const q of oracle){const [x,z]=q;let i=first,j=first;while(i<last-1&&x>=axis[i+1])i++;while(j<last-1&&z>=axis[j+1])j++;const k=i+','+j;if(!points.has(k))points.set(k,[]);points.get(k).push(q);}
 let maxLand=0,maxShallow=0,maxAll=0,maxSeam=0,maxCoarse=0,measured=0,refined=0,worst=null;const seams=new Map();
 for(let j=first;j<last;j++)for(let i=first;i<last;i++){
  const x0=axis[i],z0=axis[j],x1=axis[i+1],z1=axis[j+1];
  if(x0>=-1280&&x1<=1280&&z0>=-1280&&z1<=1280)continue;
  const coord=(a,b,R)=>[x0+(x1-x0)*a/R,z0+(z1-z0)*b/R];
  const height=(a,b,R)=>{const [x,z]=coord(a,b,R);return atFar(x,z)?farValue(i,j,a/R,b/R):source(x,z);};
  let R=32,grid=new Float32Array((R+1)**2);const fill=()=>{for(let b=0;b<=R;b++)for(let a=0;a<=R;a++){const h=height(a,b,R);assert(Number.isFinite(h));grid[b*(R+1)+a]=h;}};
  fill();const probe=points.get(i+','+j)??[];
  if(grid.some(y=>y>-4)||probe.some(q=>q[2]>-4)){R=128;grid=new Float32Array((R+1)**2);fill();refined++;}
  const tile={id:i+','+j,bounds:[x0,z0,x1,z1],resolution:R,offset,normalOffset:offset+grid.length};
  const sides=[q=>[q,0],q=>[B,q],q=>[B-q,B],q=>[0,B-q]],normals=[];
  for(const side of sides)for(let q=0;q<=B;q++){
   const [a,b]=side(q),[x,z]=coord(a,b,B),y=grid[b*R/B*(R+1)+a*R/B],n=atFar(x,z)?farValue(i,j,a/B,b/B,true):normal(x,z);
   normals.push(...n);if(atInner(x,z))maxSeam=Math.max(maxSeam,Math.abs(y-innerH(x,z)));
   const key=Math.fround(x)+','+Math.fround(z),prev=seams.get(key);if(prev){assert.equal(y,prev[0],'outer shared edge height '+key);for(let k=0;k<3;k++)assert(Math.abs(n[k]-prev[k+1])<1e-6,'outer shared edge normal '+key);}else seams.set(key,[y,...n]);
  }
  const near=meshData(tile,grid,R),coarse=meshData(tile,grid,4);
  for(let k=0;k<near.edges.length;k++)for(let c=0;c<3;c++)assert.equal(near.positions[near.edges[k]*3+c],coarse.positions[coarse.edges[k]*3+c]);
  for(const [x,z,y] of probe){const h=meshHeight(near,tile,R,x,z),hc=meshHeight(coarse,tile,4,x,z);assert(h!==null&&hc!==null,'outer mesh coverage '+tile.id+' '+x+','+z);const e=Math.abs(h-y);measured++;if(e>maxAll){maxAll=e;worst={x,z,expected:y,actual:h,tile:tile.id};}if(y>=0)maxLand=Math.max(maxLand,e);if(y>=-1.4&&y<0)maxShallow=Math.max(maxShallow,e);maxCoarse=Math.max(maxCoarse,Math.abs(hc-y));}
  const norm=Float32Array.from(normals);parts.push(Buffer.from(grid.buffer),Buffer.from(norm.buffer));tiles.push(tile);offset+=grid.length+norm.length;
 }
 assert.equal(measured,oracle.length);const bytes=Buffer.concat(parts),retained=clipFar(far.positions,far.indices,extent);
 const meta={version:1,sourceSha256,extent,edge:B,tiles,bytes:bytes.length,sha256:hash(bytes),farTriangles:retained.length/3,diagnostics:{probes:measured,refined,maxAll,maxLand,maxShallow,maxSeam,maxCoarse,worst,edgeVertices:seams.size}};
 const raw=JSON.stringify(meta);writeFileSync(new URL('outer-render.json',out),raw);writeFileSync(new URL('outer-render.f32',out),bytes);
 console.log('OUTER_RENDER_SOURCE_LOD',JSON.stringify({...meta.diagnostics,tiles:tiles.length,extent,bytes:bytes.length,farTriangles:meta.farTriangles}));
 return {manifestSha256:hash(raw),sha256:meta.sha256,bytes:bytes.length,extent,tiles:tiles.length,farTriangles:meta.farTriangles,diagnostics:meta.diagnostics};
}

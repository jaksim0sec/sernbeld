// Cloth as one surface. A garment is described as a volume (a signed distance),
// so a body panel and the sleeve set into it are the same skin of cloth with one
// continuous curve through the armhole, not two shapes pushed into each other.
export const lerp=(a,b,t)=>a+(b-a)*t,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),ss=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
// Soft union and soft intersection; k is the width of the fillet.
export const union=(a,b,k)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k*.25;};
export const meet=(a,b,k)=>-union(-a,-b,k);
// Monotone cubic through measured rows, so a cut never shows where it was measured.
export function curve(rows){
 const n=rows.length,m=rows[0].length-1,x=rows.map(r=>r[0]),T=[];
 for(let c=1;c<=m;c++){const d=[],t=[];for(let i=0;i<n-1;i++)d.push((rows[i+1][c]-rows[i][c])/(x[i+1]-x[i]));t[0]=d[0];t[n-1]=d[n-2];for(let i=1;i<n-1;i++)t[i]=d[i-1]*d[i]<=0?0:2*d[i-1]*d[i]/(d[i-1]+d[i]);T.push(t);}
 return q=>{if(q<=x[0])return rows[0].slice(1);if(q>=x[n-1])return rows[n-1].slice(1);let i=0;while(q>x[i+1])i++;const h=x[i+1]-x[i],s=(q-x[i])/h,s2=s*s,s3=s2*s;return T.map((t,c)=>(2*s3-3*s2+1)*rows[i][c+1]+(s3-2*s2+s)*h*t[i]+(-2*s3+3*s2)*rows[i+1][c+1]+(s3-s2)*h*t[i+1]);};
}
// Distance to an oval of half width a, half depth b and squareness n.
export function oval(x,z,a,b,n){
 const X=Math.abs(x)/a,Z=Math.abs(z)/b;if(X+Z<1e-4)return -Math.min(a,b);
 const h=(X**n+Z**n)**(1/n),k=h**(1-n),gx=k*X**(n-1)/a,gz=k*Z**(n-1)/b;return (h-1)/Math.hypot(gx,gz);
}
export const gradient=(f,p,e=.0015)=>{const g=[0,1,2].map(k=>{const a=p.slice(),b=p.slice();a[k]+=e;b[k]-=e;return f(a)-f(b);}),l=Math.hypot(...g)||1;return g.map(x=>x/l);};
const slope=(f,p,e=.001)=>[0,1,2].map(k=>{const a=p.slice(),b=p.slice();a[k]+=e;b[k]-=e;return (f(a)-f(b))/(2*e);});
export function settle(f,p,steps=4){let q=p.slice();for(let i=0;i<steps;i++){const d=f(q),g=slope(f,q),l=g[0]*g[0]+g[1]*g[1]+g[2]*g[2]||1,s=clamp(d/l,-.02,.02);q=q.map((x,k)=>x-g[k]*s);}return q;}
// First point where a ray from inside leaves the cloth.
export function probe(f,o,d,far=.45){let a=0,b=0;for(b=.004;b<far;b+=.006){if(f([o[0]+d[0]*b,o[1]+d[1]*b,o[2]+d[2]*b])>0)break;a=b;}for(let i=0;i<22;i++){const m=(a+b)/2;f([o[0]+d[0]*m,o[1]+d[1]*m,o[2]+d[2]*m])>0?b=m:a=m;}return [0,1,2].map(k=>o[k]+d[k]*(a+b)/2);}
// Even quads over the surface of f inside a box, then slid along it until regular.
export function weave(f,lo,hi,cell,passes=6){
 const N=lo.map((v,k)=>Math.ceil((hi[k]-v)/cell)+1),[nx,ny,nz]=N,at=(i,j,k)=>(k*ny+j)*nx+i,D=new Float32Array(nx*ny*nz),p=[];
 for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)D[at(i,j,k)]=f([lo[0]+i*cell,lo[1]+j*cell,lo[2]+k*cell]);
 const id=new Int32Array(nx*ny*nz).fill(-1),E=[];for(let a=0;a<8;a++)for(const b of [1,2,4])if(!(a&b))E.push([a,a|b]);
 for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
  const v=[];let s=0;for(let c=0;c<8;c++){const d=D[at(i+(c&1),j+(c>>1&1),k+(c>>2))];v.push(d);if(d<0)s++;}if(!s||s===8)continue;
  let q=[0,0,0],n=0;for(const [a,b] of E)if((v[a]<0)!==(v[b]<0)){const t=v[a]/(v[a]-v[b]);for(let c=0;c<3;c++)q[c]+=lerp(a>>c&1,b>>c&1,t);n++;}
  id[at(i,j,k)]=p.length;p.push([lo[0]+(i+q[0]/n)*cell,lo[1]+(j+q[1]/n)*cell,lo[2]+(k+q[2]/n)*cell]);
 }
 const quads=[],step=[[1,0,0],[0,1,0],[0,0,1]];
 for(let k=1;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++)for(let a=0;a<3;a++){
  const [dx,dy,dz]=step[a],d0=D[at(i,j,k)],d1=D[at(i+dx,j+dy,k+dz)];if((d0<0)===(d1<0))continue;
  const u=step[(a+1)%3],w=step[(a+2)%3],g=(s,t)=>id[at(i-u[0]*s-w[0]*t,j-u[1]*s-w[1]*t,k-u[2]*s-w[2]*t)],q=[g(1,1),g(0,1),g(0,0),g(1,0)];if(q.includes(-1))continue;quads.push(d0<0?q:q.reverse());
 }
 const near=p.map(()=>new Set());for(const q of quads)for(let i=0;i<4;i++){near[q[i]].add(q[(i+1)%4]);near[q[i]].add(q[(i+3)%4]);}
 let P=p.map(q=>settle(f,q,3));
 for(let r=0;r<passes;r++)P=P.map((q,i)=>{const s=near[i],m=[0,0,0];for(const v of s)for(let c=0;c<3;c++)m[c]+=P[v][c];return settle(f,q.map((x,c)=>lerp(x,m[c]/(s.size||1),.55)),2);});
 const tri=[],far=(a,b)=>Math.hypot(P[a][0]-P[b][0],P[a][1]-P[b][1],P[a][2]-P[b][2]);
 for(const [a,b,c,d] of quads)far(a,c)<=far(b,d)?tri.push([a,b,c],[a,c,d]):tri.push([a,b,d],[b,c,d]);
 return {p:P,tri};
}
// Cuts the cloth where keep() turns negative; returns the raw edge for hemming.
export function trim({p,tri},keep){
 const P=p.map(q=>q.slice()),g=P.map(keep),cut=new Map(),out=[],rim=[],used=new Set();
 // Points almost on the line move onto it, so no slivers are left behind.
 const mid=(a,b)=>{const k=a<b?a+','+b:b+','+a;if(!cut.has(k)){const t=g[a]/(g[a]-g[b]);cut.set(k,P.length);P.push(P[a].map((x,c)=>lerp(x,P[b][c],t)));g.push(0);}return cut.get(k);};
 for(const t of tri){const s=t.map(i=>g[i]>=0),n=s.filter(Boolean).length;if(!n)continue;if(n===3){out.push(t);continue;}
  const r=n===1?s.indexOf(true):s.indexOf(false),[a,b,c]=[t[r],t[(r+1)%3],t[(r+2)%3]],x=mid(a,b),y=mid(a,c);if(n===1){out.push([a,x,y]);rim.push([x,y]);}else{out.push([x,b,c],[x,c,y]);rim.push([y,x]);}}
 const map=new Map(),q=[],i=v=>{if(!map.has(v)){map.set(v,q.length);q.push(P[v]);}return map.get(v);};
 return {p:q,tri:out.map(t=>t.map(i)),rims:rim.map(e=>e.map(i)),map:q,get out(){return q;}};
}

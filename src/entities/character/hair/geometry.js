// HAIR-11260710/T1. Pure head-local metre geometry; no runtime mutation.
function createHairKit(){
 const add=(a,b)=>a.map((x,i)=>x+b[i]), sub=(a,b)=>a.map((x,i)=>x-b[i]), mul=(a,s)=>a.map(x=>x*s), dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], length=a=>Math.hypot(...a);
 const norm=a=>{const l=length(a);if(!(l>1e-10))throw Error('zero vector');return mul(a,1/l);};
 const lerp=(a,b,t)=>a+(b-a)*t, rad=d=>d*Math.PI/180;
 const direction=(theta,phi)=>[Math.sin(rad(theta))*Math.sin(rad(phi)),Math.cos(rad(theta)),Math.sin(rad(theta))*Math.cos(rad(phi))];
 const validVec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
 function mesh(p,uv,ix,seams=[],root=[]){
  const n=new Float32Array(p.length);
  for(let i=0;i<ix.length;i+=3){const ids=ix.slice(i,i+3),a=p.slice(ids[0]*3,ids[0]*3+3),b=p.slice(ids[1]*3,ids[1]*3+3),c=p.slice(ids[2]*3,ids[2]*3+3),v=cross(sub(b,a),sub(c,a));if(length(v)<1e-12)throw Error('degenerate face '+i/3);for(const id of ids)for(let j=0;j<3;j++)n[id*3+j]+=v[j];}
  for(const [a,b] of seams)for(let j=0;j<3;j++){const s=n[a*3+j]+n[b*3+j];n[a*3+j]=n[b*3+j]=s;}
  for(let i=0;i<n.length;i+=3)n.set(norm(Array.from(n.subarray(i,i+3))),i);
  return {positions:Float32Array.from(p),normals:n,uv:Float32Array.from(uv),indices:Uint32Array.from(ix),rootMask:Uint8Array.from(root.length?root:Array(p.length/3).fill(0))};
 }
 // A flow vector follows the same column between neighbouring rings,
 // including the twist and changing width of the actual outer surface.
 function withRowFlow(g,start,rows,stride){
  const flow=new Float32Array(g.positions.length);
  function write(index,a,b){
   const delta=sub(g.positions.subarray(b*3,b*3+3),g.positions.subarray(a*3,a*3+3));
   const magnitude=length(delta);
   flow.set(magnitude>1e-8?mul(delta,1/magnitude):[0,-1,0],index*3);
  }
  const last=start+(rows-1)*stride;
  for(let row=0;row<rows;row++){
   const ring=start+row*stride,previous=Math.max(start,ring-stride),next=Math.min(last,ring+stride);
   for(let column=0;column<stride;column++)write(ring+column,previous+column,next+column);
  }
  const center=Math.floor(stride/4);
  for(let i=0;i<start;i++)flow.set(flow.subarray((start+center)*3,(start+center+1)*3),i*3);
  for(let i=last+stride;i<flow.length/3;i++){
   const source=last+(i-last-stride)%stride;
   flow.set(flow.subarray(source*3,source*3+3),i*3);
  }
  g.flow=flow;
  return g;
 }
 function cat(points,t){
  const u=t*(points.length-1),i=Math.min(points.length-2,Math.floor(u)),f=u-i,a=points[Math.max(0,i-1)],b=points[i],c=points[i+1],d=points[Math.min(points.length-1,i+2)];
  return b.map((x,k)=>.5*((2*x)+(-a[k]+c[k])*f+(2*a[k]-5*x+4*c[k]-d[k])*f*f+(-a[k]+3*x-3*c[k]+d[k])*f*f*f));
 }
 function profile(values,t){const u=t*(values.length-1),i=Math.min(values.length-2,Math.floor(u));return lerp(values[i],values[i+1],u-i);}
 function loft({controlPoints,widthProfile,depthProfile,twistProfile=[0,0],crossSection='lens',smoothProfile=false,tangentFlow=false,rootNormal,segments=24,sides=10}){
  if(!Array.isArray(controlPoints)||controlPoints.length<2||!controlPoints.every(validVec)||!validVec(rootNormal)||!Number.isInteger(segments)||segments<2||segments>128||!Number.isInteger(sides)||sides<6||sides>32||!['lens','ellipse'].includes(crossSection))throw Error('invalid loft');
  for(const vals of [widthProfile,depthProfile,twistProfile])if(!Array.isArray(vals)||vals.length<2||!vals.every(Number.isFinite))throw Error('invalid profile');
  if([...widthProfile,...depthProfile].some(x=>x<=0))throw Error('non-positive profile');
  const p=[],uv=[],ix=[],seams=[],root=[],stride=sides+1;let prev;
  function curve(values){
   if(!smoothProfile)return t=>profile(values,t);
   const points=values.map(value=>[value]);
   return t=>cat(points,t)[0];
  }
  const [widthCurve,depthCurve,twistCurve]=[widthProfile,depthProfile,twistProfile].map(curve);
  for(let i=0;i<=segments;i++){
   const t=i/segments,c=cat(controlPoints,t),tangent=norm(sub(cat(controlPoints,Math.min(1,t+.0001)),cat(controlPoints,Math.max(0,t-.0001))));
   let w=prev?sub(prev,mul(tangent,dot(prev,tangent))):cross(tangent,rootNormal);
   if(length(w)<1e-8)w=cross(tangent,Math.abs(tangent[0])<.8?[1,0,0]:[0,1,0]);
   w=norm(w);prev=w;const d=cross(w,tangent),angle=rad(twistCurve(t)),ww=add(mul(w,Math.cos(angle)),mul(d,Math.sin(angle))),dd=add(mul(d,Math.cos(angle)),mul(w,-Math.sin(angle)));
   const minimum=smoothProfile?1e-6:0;
   const width=Math.max(minimum,widthCurve(t))/2,depth=Math.max(minimum,depthCurve(t))/2;
   for(let j=0;j<=sides;j++){const a=2*Math.PI*(j%sides)/sides,cs=Math.cos(a),sn=Math.sin(a),shape=crossSection==='lens'?Math.sign(sn)*Math.abs(sn)**1.6:sn;
    p.push(...add(c,add(mul(ww,cs*width),mul(dd,shape*depth))));uv.push(j/sides,t);root.push(i===0?1:0);
   }seams.push([i*stride,i*stride+sides]);
   if(i)for(let j=0;j<sides;j++){const a=(i-1)*stride+j,b=i*stride+j;ix.push(a,b,a+1,a+1,b,b+1);}
  }
  for(const end of [0,1]){const center=p.length/3; p.push(...controlPoints[end?controlPoints.length-1:0]);uv.push(.5,end);root.push(end?0:1);const start=end?segments*stride:0;
   for(let j=0;j<sides;j++)if(end)ix.push(center,start+j+1,start+j);else ix.push(center,start+j,start+j+1);}
  const g=mesh(p,uv,ix,seams,root);
  return tangentFlow?withRowFlow(g,0,segments+1,stride):g;
 }
 function surface(positions,indices,center){
  if(!validVec(center))throw Error('invalid center');
  // Exact ray/triangle tests against a tree of boxes. A head has fifty thousand
  // triangles, so everything lies in flat arrays: origin at the ray origin, then
  // corner a and edges e, f of each triangle.
  const T=new Float64Array(indices.length*3),B=new Float64Array(indices.length*2),order=new Uint32Array(indices.length/3);let count=0;
  for(let k=0;k<indices.length;k+=3){
   const o=count*9;for(let c=0;c<3;c++){const a=positions[indices[k]*3+c];T[o+c]=a-center[c];T[o+3+c]=positions[indices[k+1]*3+c]-a;T[o+6+c]=positions[indices[k+2]*3+c]-a;}
   const [ex,ey,ez,fx,fy,fz]=[T[o+3],T[o+4],T[o+5],T[o+6],T[o+7],T[o+8]];if(Math.hypot(ey*fz-ez*fy,ez*fx-ex*fz,ex*fy-ey*fx)<=1e-12)continue;
   for(let c=0;c<3;c++){const a=T[o+c],b=a+T[o+3+c],d=a+T[o+6+c];B[count*6+c]=Math.min(a,b,d)-1e-8;B[count*6+3+c]=Math.max(a,b,d)+1e-8;}
   order[count]=count++;
  }
  if(!count)throw Error('empty scalp surface');
  function build(from,to){
   const box=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];for(let i=from;i<to;i++)for(let c=0;c<3;c++){const at=order[i]*6+c;if(B[at]<box[c])box[c]=B[at];if(B[at+3]>box[c+3])box[c+3]=B[at+3];}
   if(to-from<=8)return {box,from,to};
   let axis=0;for(let c=1;c<3;c++)if(box[c+3]-box[c]>box[axis+3]-box[axis])axis=c;
   // Split where the boxes' middles average out; halve the list if that fails.
   let sum=0;for(let i=from;i<to;i++)sum+=B[order[i]*6+axis]+B[order[i]*6+axis+3];const cut=sum/(to-from);
   let mid=from;for(let i=from;i<to;i++){const t=order[i];if(B[t*6+axis]+B[t*6+axis+3]<cut){order[i]=order[mid];order[mid++]=t;}}
   if(mid===from||mid===to)mid=(from+to)>>1;
   return {box,left:build(from,mid),right:build(mid,to)};
  }
  const tree=build(0,count),cache=new Map();
  function radius(dir){const d=norm(dir),key=d.join(',');if(cache.has(key))return cache.get(key);const [dx,dy,dz]=d;let max=0;
   function visit(node){let near=0,far=Infinity;const {box}=node;for(let k=0;k<3;k++){if(Math.abs(d[k])<1e-15){if(box[k]>0||box[k+3]<0)return;continue;}let a=box[k]/d[k],b=box[k+3]/d[k];if(a>b){const c=a;a=b;b=c;}if(a>near)near=a;if(b<far)far=b;if(far<near||far<max)return;}
    if(node.left){visit(node.left);visit(node.right);return;}
    for(let i=node.from;i<node.to;i++){const o=order[i]*9,ax=T[o],ay=T[o+1],az=T[o+2],ex=T[o+3],ey=T[o+4],ez=T[o+5],fx=T[o+6],fy=T[o+7],fz=T[o+8];
     const hx=dy*fz-dz*fy,hy=dz*fx-dx*fz,hz=dx*fy-dy*fx,det=ex*hx+ey*hy+ez*hz;if(Math.abs(det)<1e-12)continue;
     const u=-(ax*hx+ay*hy+az*hz)/det;if(u< -1e-7||u>1+1e-7)continue;
     const qx=-(ay*ez-az*ey),qy=-(az*ex-ax*ez),qz=-(ax*ey-ay*ex),v=(dx*qx+dy*qy+dz*qz)/det;if(v< -1e-7||u+v>1+1e-7)continue;
     const t=(fx*qx+fy*qy+fz*qz)/det;if(t>max)max=t;}
   }
   visit(tree);const result=max||null;if(cache.size<20000)cache.set(key,result);return result;
  }
  function anchor(theta,phi,clearance=0){const d=direction(theta,phi),r=radius(d);if(r===null)throw Error('scalp ray missed: '+theta+','+phi);return {position:add(center,mul(d,r+clearance)),normal:d,theta,phi,clearance};}
  return {positions,indices,center,radius,anchor};
 }
 // Capture only the fitted head surface, not the mutable generator body.
 function studioHeadSurface(body){
  const {data,worldPositions:p,indices:ix}=body;
  const pivot=data.bones.find(b=>b.id==='head')?.pivot?.map(v=>v/1428);if(!pivot)throw Error('missing head pivot');
  let lo=Infinity,hi=-Infinity,faceLo=Infinity,faceHi=-Infinity;for(let i=1;i<p.length;i+=3){lo=Math.min(lo,p[i]);hi=Math.max(hi,p[i]);if(i>=data.face.start*3){faceLo=Math.min(faceLo,p[i]);faceHi=Math.max(faceHi,p[i]);}}
  const units=1.76/(hi-lo),cut=faceLo;const positions=[],normals=[],indices=[],map=new Int32Array(p.length/3).fill(-1);
  function vertex(i){if(map[i]<0){map[i]=positions.length/3;positions.push((p[i*3]-pivot[0])*units,(p[i*3+1]-pivot[1])*units,(p[i*3+2]-pivot[2])*units);if(body.normals)normals.push(body.normals[i*3],body.normals[i*3+1],body.normals[i*3+2]);}return map[i];}
  for(let k=0;k<data.parts[0].count;k+=3){const a=ix[k],b=ix[k+1],c=ix[k+2],y=cut-1e-6;if(p[a*3+1]>=y&&p[b*3+1]>=y&&p[c*3+1]>=y)indices.push(vertex(a),vertex(b),vertex(c));}
  if(!positions.length)throw Error('no head triangles');
  const top=(faceHi-pivot[1])*units,bottom=(faceLo-pivot[1])*units;
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
  for(let i=0;i<positions.length;i+=3)if(positions[i+1]>=bottom+(top-bottom)*.55){x0=Math.min(x0,positions[i]);x1=Math.max(x1,positions[i]);z0=Math.min(z0,positions[i+2]);z1=Math.max(z1,positions[i+2]);}
  const center=[(x0+x1)/2,bottom+(top-bottom)*.58,(z0+z1)/2];
  return {positions:Float32Array.from(positions),indices:Uint32Array.from(indices),center,units,pivot,...(normals.length?{normals:Float32Array.from(normals)}:{})};
 }
 function fitStudioHead(head){return {...head,...surface(head.positions,head.indices,head.center)};}
 function studioHead(body){return fitStudioHead(studioHeadSurface(body));}
 // Front +Z, left/right +/-X, Y up; cap and parts use the same angular anchor convention.
 function hairline(phi){const c=Math.cos(rad(phi));return c>=0?lerp(83,60,c*c):lerp(83,112,c*c);}
 function scalpCap(fit,{rings=18,sides=48,clearance=.002,hem=hairline,offset=()=>clearance,shape=point=>point,rim=null,tangentFlow=false}={}){
  if(!Number.isInteger(rings)||rings<2||!Number.isInteger(sides)||sides<8||!Number.isFinite(clearance)||clearance<=0)throw Error('invalid cap resolution');
  const p=shape(fit.anchor(0,0,offset(0,0,0)).position,0,0),uv=[.5,0],ix=[],seams=[],root=[];
  for(let i=1;i<=rings;i++){const start=p.length/3;for(let j=0;j<=sides;j++){const phi=360*(j%sides)/sides;const t=i/rings,theta=hem(phi)*t;p.push(...shape(fit.anchor(theta,phi,offset(theta,phi,t)).position,phi,t));uv.push(j/sides,i/rings);}seams.push([start,start+sides]);for(let j=0;j<sides;j++){const a=start+j;if(i===1)ix.push(0,a,a+1);else{const b=a-sides-1;ix.push(b,a,b+1,b+1,a,a+1);}}}
  if(rim){
   const start=p.length/3,last=start-sides-1;
   for(let j=0;j<=sides;j++){
    const phi=360*(j%sides)/sides;
    p.push(...rim(hem(phi),phi));
    uv.push(j/sides,1);
    if(j<sides){const a=last+j,b=start+j;ix.push(a,b,a+1,a+1,b,b+1);}
   }
   seams.push([start,start+sides]);
  }
  const g=mesh(p,uv,ix,seams,root);
  return tangentFlow?withRowFlow(g,1,rings,sides+1):g;
 }
 // Continuous front root panel, not the full scalp cap. It ends at the
 // frontal hairline, leaving the unbuilt side/back deliberately bare.
 function frontFoundation(fit,{rings=18,sides=36}={}){
  const p=[...fit.anchor(0,0,.006).position],uv=[.5,0],ix=[];
  for(let i=1;i<=rings;i++){const t=i/rings,start=p.length/3;
   for(let j=0;j<=sides;j++){const u=j/sides,phi=-81+162*u,edge=Math.abs(u*2-1);
    const end=75+9*edge,theta=t*end,clearance=.006+.002*Math.sin(Math.PI*t)*(1-edge*.5);
    p.push(...fit.anchor(theta,phi,clearance).position);uv.push(u,t);
   }
   for(let j=0;j<sides;j++){const a=start+j;if(i===1)ix.push(0,a,a+1);else{const b=a-sides-1;ix.push(b,a,b+1,b+1,a,a+1);}}
  }return mesh(p,uv,ix);
 }
 // Side/rear underlayers with a deliberate ear recess and overlapping joins.
 function regionFoundations(fit,part){
  return (part.foundation??[]).map(keys=>{
   const sculpt=part.sculpt,rows=sculpt?28:20,cols=Math.max(12,Math.ceil((keys.at(-1)[0]-keys[0][0])/(sculpt?2:4))),p=[...fit.anchor(0,0,part.slot==='back'?.0025:.0035).position],uv=[.5,0],ix=[];
   function hem(phi){let i=1;while(i<keys.length-1&&phi>keys[i][0])i++;const a=keys[i-1],b=keys[i],u=(phi-a[0])/(b[0]-a[0]);return lerp(a[1],b[1],u*u*(3-2*u));}
   for(let i=1;i<=rows;i++){const t=i/rows,start=p.length/3;
    for(let j=0;j<=cols;j++){const u=j/cols,basePhi=lerp(keys[0][0],keys.at(-1)[0],u),smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
     const phi=basePhi+(sculpt?sculpt.flow*Math.sin(Math.PI*t)*Math.sin(Math.PI*u):0);
     const scallop=sculpt?sculpt.hemDetail*Math.sin(Math.PI*u)*(Math.sin(u*19+1.2)+.45*Math.sin(u*37+.7)):0;
     const theta=t*(hem(basePhi)+scallop),at=Math.min(theta,112);
     let clearance=(part.slot==='back'?.0025:.0035)+.002*Math.sin(Math.PI*t);
     if(sculpt){
      const blend=Math.min(1,Math.sin(Math.PI*u)*4);
      const relief=sculpt.grooves.reduce((sum,line)=>sum+line.depth*smooth((t-line.start)/.23)*Math.exp(-Math.pow((u-line.u-line.drift*(1-t))/.045,2)),0);
      clearance=lerp(clearance,profile(sculpt.profile,t)-relief,blend);
     }
     const a=fit.anchor(at,phi,clearance),q=a.position.slice();q[1]-=Math.max(0,theta-at)*Math.PI/180*fit.radius(direction(at,phi));p.push(...q);uv.push(u,t);}
    for(let j=0;j<cols;j++){const a=start+j;if(i===1)ix.push(0,a,a+1);else{const b=a-cols-1;ix.push(b,a,b+1,b+1,a,a+1);}}
   }return mesh(p,uv,ix);
  });
 }
 const slots=['front','middle','back','extra'];
 function validatePart(part){
  if(part?.version!==1||!/^hair-[a-z0-9-]+$/.test(part.id)||!slots.includes(part.slot)||!Array.isArray(part.bodies)||!part.bodies.length||!part.bodies.every(x=>['male','female'].includes(x))||typeof part.join!=='string'||!part.join||!Array.isArray(part.compatibility)||!part.compatibility.length||!part.compatibility.every(x=>typeof x==='string'&&x)||!Array.isArray(part.clumps)||!part.clumps.length||!part.material||!part.lod||!part.physics)throw Error('invalid hair part');
  for(const c of part.clumps){if(!Array.isArray(c.controlPoints)||c.controlPoints.length<2||!c.controlPoints.every(v=>validVec(v)&&v[0]>=0&&v[0]<=160&&v[2]>=0&&v[2]<=.2)||!c.rootAnchor||!Number.isFinite(c.rootAnchor.theta)||!Number.isFinite(c.rootAnchor.phi)||c.rootAnchor.theta!==c.controlPoints[0][0]||c.rootAnchor.phi!==c.controlPoints[0][1]||!Number.isInteger(c.grooves)||c.grooves<0)throw Error('invalid clump anchors');}
  return part;
 }
 function compatible(parts,body){try{if(!['male','female'].includes(body)||!parts.length)return false;parts.forEach(validatePart);return new Set(parts.map(p=>p.slot)).size===parts.length&&parts.every(p=>p.bodies.includes(body)&&p.join===parts[0].join)&&parts[0].compatibility.some(t=>parts.every(p=>p.compatibility.includes(t)));}catch{return false;}}
 function ribbon(fit,c,{segments=22,sides=8,tangentFlow=false,outerDetail=false}={}){
  const p=[],uv=[],ix=[],seams=[],root=[],stride=sides+1;
  // Allocate one more column to the exposed arc of a six-sided fringe lock.
  const arcs=outerDetail&&sides===6?[0,.125,.25,.375,.5,.75,1]:null;
  const widthKeys=outerDetail?c.angularWidth.map(value=>[value]):null;
  const depthKeys=outerDetail?c.depthProfile.map(value=>[value]):null;
  for(let i=0;i<=segments;i++){
   const t=i/segments,[theta,phi,clearance]=cat(c.controlPoints,t);
   const width=outerDetail?Math.max(.25,cat(widthKeys,t)[0]):profile(c.angularWidth,t);
   const depth=outerDetail?Math.max(.00025,cat(depthKeys,t)[0]):profile(c.depthProfile,t);
   for(let k=0;k<=sides;k++){
    const u=arcs?arcs[k]:k/sides;
    const a=k===sides?0:2*Math.PI*u,side=Math.cos(a),outer=Math.sin(a);
    const angle=phi+side*width/2, polar=Math.max(1,theta+side*c.sweep*Math.sin(Math.PI*t)-(c.tipCut??0)*Math.abs(side)*Math.max(0,(t-.7)/.3)**2);
    // Follow the actual skull through the crown; below the ear line extend the lock
    // from a measured surface anchor instead of projecting it onto the cheek/neck.
    const limit=c.surfaceLimit??112, at=Math.min(polar,limit), anchor=fit.anchor(at,angle,0);
    const extension=Math.max(0,polar-limit)*Math.PI/180*fit.radius(direction(at,angle));
    const point=add(anchor.position,mul(anchor.normal,clearance+outer*depth/2));
    point[1]-=extension;p.push(...point);uv.push(u,t);root.push(i===0?1:0);
   }
   seams.push([i*stride,i*stride+sides]);
   if(i)for(let k=0;k<sides;k++){const a=(i-1)*stride+k,b=i*stride+k;ix.push(a,b,a+1,a+1,b,b+1);}
  }
  for(const end of [0,1]){const start=end?segments*stride:0,center=p.length/3,avg=[0,0,0];for(let k=0;k<sides;k++)for(let a=0;a<3;a++)avg[a]+=p[(start+k)*3+a]/sides;p.push(...avg);uv.push(.5,end);root.push(end?0:1);for(let k=0;k<sides;k++)if(end)ix.push(center,start+k+1,start+k);else ix.push(center,start+k,start+k+1);}
  let result=mesh(p,uv,ix,seams,root);if(signedVolume(result)<0){for(let i=0;i<ix.length;i+=3)[ix[i+1],ix[i+2]]=[ix[i+2],ix[i+1]];result=mesh(p,uv,ix,seams,root);}
  return tangentFlow?withRowFlow(result,0,segments+1,stride):result;
 }
 // Project onto the visible +Z surface at a head-local XY coordinate.
 // Y bands keep each lookup local to the intersected scalp triangles.
 function frontDepth(positions,indices){
  const buckets=new Map(),band=y=>Math.floor(y/.012);
  for(let i=0;i<indices.length;i+=3){
   const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
   const x=positions[a],y=positions[a+1],z=positions[a+2];
   const bx=positions[b]-x,by=positions[b+1]-y,bz=positions[b+2]-z;
   const cx=positions[c]-x,cy=positions[c+1]-y,cz=positions[c+2]-z;
   const det=bx*cy-by*cx;
   if(Math.abs(det)<1e-10)continue;
   const triangle={x,y,z,bx,by,bz,cx,cy,cz,det};
   const first=band(Math.min(y,y+by,y+cy)),last=band(Math.max(y,y+by,y+cy));
   for(let bandId=first;bandId<=last;bandId++){
    if(!buckets.has(bandId))buckets.set(bandId,[]);
    buckets.get(bandId).push(triangle);
   }
  }
  return (x,y)=>{
   let front=-Infinity;
   for(const face of buckets.get(band(y))??[]){
    const dx=x-face.x,dy=y-face.y;
    const b=(dx*face.cy-dy*face.cx)/face.det;
    const c=(face.bx*dy-face.by*dx)/face.det;
    if(b>=0&&c>=0&&b+c<=1)front=Math.max(front,face.z+b*face.bz+c*face.cz);
   }
   return front;
  };
 }
 // A solid, cambered lock bounded by independent edge curves. Both
 // surfaces share the same cross-sections so the cut ends and roots are closed.
 function fringePanel(left,right,camber,{segments,sides,fitDepth}){
  const positions=[],uv=[],indices=[],seams=[],stride=sides+1;
  const crownKeys=camber.map(value=>[value]);
  for(let row=0;row<=segments;row++){
   const t=row/segments,a=cat(left,t),b=cat(right,t);
   const crown=Math.max(.00025,cat(crownKeys,t)[0]);
   const start=row*stride;
   for(let col=0;col<=sides;col++){
    const u=col/sides,angle=2*Math.PI*(col%sides)/sides;
    const across=(1-Math.cos(angle))/2,arc=Math.sin(angle);
    const p=a.map((value,k)=>lerp(value,b[k],across));
    p[2]=fitDepth(p[0],p[1],p[2],t)+arc*crown*(arc<0?.52:1);
    positions.push(...p);uv.push(u,t);
    if(row&&col){
     const next=start+col,prev=next-stride;
     indices.push(prev-1,next-1,prev,prev,next-1,next);
    }
   }
   seams.push([start,start+sides]);
  }
  for(const end of [0,1]){
   const a=left[end?left.length-1:0],b=right[end?right.length-1:0];
   const c=positions.length/3,start=end*segments*stride;
   const center=a.map((value,k)=>(value+b[k])/2);
   center[2]=fitDepth(...center,end);
   positions.push(...center);uv.push(.5,end);
   for(let col=0;col<sides;col++){
    if(end)indices.push(c,start+col+1,start+col);
    else indices.push(c,start+col,start+col+1);
   }
  }
  let result=mesh(positions,uv,indices,seams);
  if(signedVolume(result)<0){
   for(let i=0;i<indices.length;i+=3)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
   result=mesh(positions,uv,indices,seams);
  }
  return withRowFlow(result,0,segments+1,stride);
 }
 // Detail pass on the existing parent lock: carve its terminal envelope and
 // longitudinal relief in its own surface coordinates; do not add leaf meshes.
 function detailedRibbon(fit,c){
  const d=c.detail,rows=d.rows??32,cols=d.cols??28;
  const p=[],uv=[],ix=[],root=[],outer=[],inner=[];
  const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
  const sample=(keys,u)=>{let i=1;while(i<keys.length-1&&u>keys[i][0])i++;const a=keys[i-1],b=keys[i];return lerp(a[1],b[1],smooth((u-a[0])/(b[0]-a[0])));};
  function addVertex(u,q,side){
   const end=sample(d.hem,u),tail=smooth((q-d.start)/(1-d.start)),t=q-(1-end)*tail;
   const [theta,phi,clearance]=cat(c.controlPoints,t),width=profile(c.angularWidth,t),depth=profile(c.depthProfile,t);
   const angle=phi+u*width/2+sample(d.bend,u)*tail;
   const polar=Math.max(1,theta+u*c.sweep*Math.sin(Math.PI*t)-(c.tipCut??0)*Math.abs(u)*Math.max(0,(t-.7)/.3)**2);
   const limit=c.surfaceLimit??112,at=Math.min(polar,limit),anchor=fit.anchor(at,angle,0);
   const extension=Math.max(0,polar-limit)*Math.PI/180*fit.radius(direction(at,angle));
   const round=Math.sqrt(Math.max(0,1-u*u));
   let relief=0;
   if(side>0)for(const groove of d.grooves){
    const center=groove.u+groove.drift*(1-q),fade=smooth((q-groove.start)/.20);
    relief+=groove.depth*fade*Math.exp(-Math.pow((u-center)/groove.width,2))*round;
   }
   // Preserve the root volume and make the cut ends thinner, not blunt slabs.
   const thinning=1-.64*smooth((q-.80)/.20);
   const radial=clearance+side*round*depth/2*thinning-relief;
   const point=add(anchor.position,mul(anchor.normal,radial));point[1]-=extension;
   const id=p.length/3;p.push(...point);uv.push(side>0?Math.acos(u)/(2*Math.PI):1-Math.acos(u)/(2*Math.PI),t);root.push(q===0?1:0);return id;
  }
  for(let i=0;i<=rows;i++){
   const q=i/rows,a=[],b=[];
   for(let k=0;k<=cols;k++){const u=2*k/cols-1,id=addVertex(u,q,1);a.push(id);b.push(k===0||k===cols?id:addVertex(u,q,-1));}
   outer.push(a);inner.push(b);
   if(i)for(let k=0;k<cols;k++){
    const A=outer[i-1],B=a,C=inner[i-1],D=b;
    ix.push(A[k],B[k],A[k+1],A[k+1],B[k],B[k+1],C[k],C[k+1],D[k],C[k+1],D[k+1],D[k]);
   }
  }
  // Weld lateral edges and close root/end. At the corner one triangle collapses
  // topologically (shared index), so emit only three-distinct-index faces.
  function tri(a,b,c){if(a!==b&&b!==c&&a!==c)ix.push(a,b,c);}
  for(let k=0;k<cols;k++){
   const A=outer[0],B=inner[0],C=outer[rows],D=inner[rows];
   tri(A[k],A[k+1],B[k]);tri(A[k+1],B[k+1],B[k]);
   tri(C[k],D[k],C[k+1]);tri(C[k+1],D[k],D[k+1]);
  }
  let result=mesh(p,uv,ix,[],root);
  if(signedVolume(result)<0){for(let i=0;i<ix.length;i+=3)[ix[i+1],ix[i+2]]=[ix[i+2],ix[i+1]];result=mesh(p,uv,ix,[],root);}
  result.detail={rows,cols,trim:d.hem.map(([u,end])=>({u,end}))};return result;
 }
 // Front-outline authoring for the single companion, with real parent references.
 function edgeCompanion(fit,c,parent,neighbor){
  const rows=32,sides=12,stride=sides+1,p=[],uv=[],ix=[],seams=[],root=[];
  const yvals=Array.from(parent.positions).filter((_,i)=>i%3===1),hi=Math.max(...yvals),lo=Math.min(...yvals),h=hi-lo;
  const yStart=hi-h*c.edgeCompanion.start,yEnd=lo+h*c.edgeCompanion.end;
  function section(g,y){
   let min=Infinity,max=-Infinity;
   for(let k=0;k<g.indices.length;k+=3)for(let j=0;j<3;j++){
    const a=g.indices[k+j]*3,b=g.indices[k+(j+1)%3]*3,A=g.positions[a+1],B=g.positions[b+1];
    if((A<=y&&B>y)||(B<=y&&A>y)){const x=lerp(g.positions[a],g.positions[b],(y-A)/(B-A));min=Math.min(min,x);max=Math.max(max,x);}
   }if(!Number.isFinite(min))throw Error('edge reference missed');return [min,max];
  }
  const pr=section(parent,yStart),nr=section(neighbor,yStart);
  // Locate the root at the neighbor's inner boundary, within the parent.
  // This prevents a nominally correct curve starting too far under the left lock.
  const start=Math.min(pr[1]-.002,Math.max(pr[0]+.002,nr[1]-.002)),end=section(parent,yEnd)[0]-.003,spread=end-start;
  if(spread<.005)throw Error('edge reference inverted');
  const trace=c.edgeCompanion.leftTrace;
  const slope=i=>{if(i===0)return 0;if(i===trace.length-1)return (trace[i][1]-trace[i-1][1])/(trace[i][0]-trace[i-1][0]);const a=trace[i-1],b=trace[i],d=trace[i+1],m=(b[1]-a[1])/(b[0]-a[0]),n=(d[1]-b[1])/(d[0]-b[0]);return m*n<=0?0:2*m*n/(m+n);};
  function traced(t){let i=0;while(i<trace.length-2&&t>trace[i+1][0])i++;const a=trace[i],b=trace[i+1],dt=b[0]-a[0],u=(t-a[0])/dt;return (2*u*u*u-3*u*u+1)*a[1]+(u*u*u-2*u*u+u)*dt*slope(i)+(-2*u*u*u+3*u*u)*b[1]+(u*u*u-u*u)*dt*slope(i+1);}
  // Exact +Z surface intersection in the intended frontal XY plane. The
  // centerline or angular width cannot overwrite the two authored boundaries.
  function front(x,y){
   const pos=fit.positions,ind=fit.indices;let z=-Infinity;
   for(let i=0;i<ind.length;i+=3){
    const a=ind[i]*3,b=ind[i+1]*3,d=ind[i+2]*3,ax=pos[a],ay=pos[a+1],bx=pos[b]-ax,by=pos[b+1]-ay,cx=pos[d]-ax,cy=pos[d+1]-ay;
    const det=bx*cy-by*cx;if(Math.abs(det)<1e-12)continue;
    const u=((x-ax)*cy-(y-ay)*cx)/det,w=(bx*(y-ay)-by*(x-ax))/det;
    if(u>=-1e-7&&w>=-1e-7&&u+w<=1+1e-7)z=Math.max(z,pos[a+2]+u*(pos[b+2]-pos[a+2])+w*(pos[d+2]-pos[a+2]));
   }if(!Number.isFinite(z))throw Error('edge silhouette outside head');return z;
  }
  const bounds=[];
  for(let i=0;i<=rows;i++){
   const t=i/rows,y=lerp(yStart,yEnd,t),left=start+spread*traced(t),parentEdge=section(parent,y)[0];
   const grow=Math.min(1,t/.17),close=Math.min(1,(1-t)/.16),smooth=x=>x*x*(3-2*x);
   const desired=Math.max(.0012,parentEdge-left+.004);
   const width=.0012+(desired-.0012)*smooth(grow)*smooth(close);
   bounds.push({t,y,left,right:left+width});
   const clearance=profile([.006,.009,.013,.015,.014],t),depth=profile([.0012,.003,.0042,.003,.00045],t);
   for(let k=0;k<=sides;k++){const angle=2*Math.PI*(k%sides)/sides,u=(1+Math.cos(angle))/2,x=left+width*u;p.push(x,y,front(x,y)+clearance+Math.sin(angle)*depth/2);uv.push(k/sides,t);root.push(i===0?1:0);}
   seams.push([i*stride,i*stride+sides]);if(i)for(let k=0;k<sides;k++){const a=(i-1)*stride+k,b=i*stride+k;ix.push(a,b,a+1,a+1,b,b+1);}
  }
  for(const end of [0,1]){const start=end?rows*stride:0,id=p.length/3,avg=[0,0,0];for(let k=0;k<sides;k++)for(let j=0;j<3;j++)avg[j]+=p[(start+k)*3+j]/sides;p.push(...avg);uv.push(.5,end);root.push(end?0:1);for(let k=0;k<sides;k++)if(end)ix.push(id,start+k+1,start+k);else ix.push(id,start+k,start+k+1);}
  let result=mesh(p,uv,ix,seams,root);if(signedVolume(result)<0){for(let i=0;i<ix.length;i+=3)[ix[i+1],ix[i+2]]=[ix[i+2],ix[i+1]];result=mesh(p,uv,ix,seams,root);}
  result.edgeTrace=bounds;return result;
 }
 function makePart(fit,part){validatePart(part);const built=[];for(const c of part.clumps){if(c.edgeCompanion){const parent=built[part.clumps.findIndex(x=>x.role===c.edgeCompanion.parent)],neighbor=built[part.clumps.findIndex(x=>x.role===c.edgeCompanion.neighbor)];if(!parent||!neighbor)throw Error('missing edge references');built.push(edgeCompanion(fit,c,parent,neighbor));continue;}built.push((()=>{if(c.detail)return detailedRibbon(fit,c);if(c.angularWidth)return ribbon(fit,c);const a=fit.anchor(...c.controlPoints[0]);const points=c.controlPoints.map(v=>fit.anchor(...v).position);return loft({...c,controlPoints:points,rootNormal:a.normal});})());}return built;}
 function penetration(fit,g){let max=0,count=0,miss=0,eligible=0;for(let i=0;i<g.positions.length;i+=3){if(g.rootMask[i/3])continue;eligible++;const v=sub(Array.from(g.positions.slice(i,i+3)),fit.center),l=length(v),r=fit.radius(v);if(r===null){miss++;continue;}const depth=Math.max(0,r-l);if(depth>1e-6){count++;max=Math.max(max,depth);}}return {maxMetres:max,count,eligible,miss};}
 function signedVolume(g){let sum=0;for(let i=0;i<g.indices.length;i+=3){const a=Array.from(g.positions.slice(g.indices[i]*3,g.indices[i]*3+3)),b=Array.from(g.positions.slice(g.indices[i+1]*3,g.indices[i+1]*3+3)),c=Array.from(g.positions.slice(g.indices[i+2]*3,g.indices[i+2]*3+3));sum+=dot(a,cross(b,c))/6;}return sum;}
 return {frontDepth,fringePanel,loft,ribbon,surface,studioHead,studioHeadSurface,fitStudioHead,scalpCap,frontFoundation,regionFoundations,hairline,validatePart,compatible,makePart,penetration,signedVolume,direction};
}
export const {frontDepth,fringePanel,loft,ribbon,surface,studioHead,studioHeadSurface,fitStudioHead,scalpCap,frontFoundation,regionFoundations,hairline,validatePart,compatible,makePart,penetration,signedVolume,direction}=createHairKit();

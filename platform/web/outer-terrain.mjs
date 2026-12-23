// Source-sampled visual geometry. All LODs share invariant edge vertices.
import {partitionGeometry} from './triangle-partition.mjs';
export const EDGE=32;
export function meshData(tile,h,n){
 const R=tile.resolution,[x0,z0,x1,z1]=tile.bounds,w=n-1,edgeSteps=tile.edgeSteps??[EDGE,EDGE,EDGE,EDGE];
 if(R%n||edgeSteps.some(B=>![32,128,256,512].includes(B)||R%B)||n<4||n>512||h.length!==(R+1)**2)throw Error('Invalid outer LOD');
 const vertices=w*w+edgeSteps.reduce((sum,B)=>sum+B+1,0),indexCount=6*(n-2)**2+3*edgeSteps.reduce((sum,B)=>sum+B+n-2,0);
 const pos=new Float32Array(vertices*3),idx=new (vertices>65535?Uint32Array:Uint16Array)(indexCount),edges=[];
 let vertexCount=0,indexOffset=0;
 function vertex(i,j,d){const k=vertexCount++;pos[k*3]=x0+(x1-x0)*i/d;pos[k*3+1]=h[j*R/d*(R+1)+i*R/d];pos[k*3+2]=z0+(z1-z0)*j/d;return k;}
 function triangle(a,b,c){idx[indexOffset++]=a;idx[indexOffset++]=b;idx[indexOffset++]=c;}
 for(let j=1;j<n;j++)for(let i=1;i<n;i++)vertex(i,j,n);
 const inner=(i,j)=>(j-1)*w+i-1;
 for(let j=1;j<n-1;j++)for(let i=1;i<n-1;i++){const a=inner(i,j),b=a+w;triangle(a,b,a+1);triangle(a+1,b,b+1);}
 const stripStart=indexOffset;
 const sides=[(i,B)=>[i,0],(i,B)=>[B,i],(i,B)=>[B-i,B],(i,B)=>[0,B-i]];
 const ins=[i=>[i+1,1],i=>[n-1,i+1],i=>[n-1-i,n-1],i=>[1,n-1-i]];
 for(let s=0;s<4;s++){
  const B=edgeSteps[s];const out=Array.from({length:B+1},(_,i)=>{const k=vertex(...sides[s](i,B),B);edges.push(k);return k;});
  const inr=Array.from({length:w},(_,i)=>inner(...ins[s](i)));
  let i=0,j=0;
  while(i<B||j<w-1){if(j===w-1||(i<B&&(i+1)/B<=(j+2)/n))triangle(out[i],inr[j],out[++i]);else triangle(out[i],inr[j],inr[++j]);}
 }
 if(vertexCount!==vertices||indexOffset!==indexCount)throw Error('Outer LOD topology size');
 return {positions:pos,indices:idx,edges,stripStart};
}
export function meshHeight(mesh,tile,n,x,z){
 const [x0,z0,x1,z1]=tile.bounds,u=(x-x0)/(x1-x0)*n,v=(z-z0)/(z1-z0)*n,p=mesh.positions,idx=mesh.indices,w=n-1;
 if(u>=1&&u<n-1&&v>=1&&v<n-1){const i=Math.floor(u),j=Math.floor(v),k=(j-1)*w+i-1,a=p[k*3+1],b=p[(k+1)*3+1],c=p[(k+w)*3+1],d=p[(k+w+1)*3+1],s=u-i,t=v-j;return s+t<=1?a+(b-a)*s+(c-a)*t:d+(c-d)*(1-s)+(b-d)*(1-t);}
 for(let i=mesh.stripStart;i<idx.length;i+=3){const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3,dx=x-p[a],dz=z-p[a+2],bx=p[b]-p[a],bz=p[b+2]-p[a+2],cx=p[c]-p[a],cz=p[c+2]-p[a+2],det=bx*cz-bz*cx;if(!det)continue;const s=(dx*cz-dz*cx)/det,t=(bx*dz-bz*dx)/det;if(s>=-1e-5&&t>=-1e-5&&s+t<=1+1e-5)return p[a+1]+s*(p[b+1]-p[a+1])+t*(p[c+1]-p[a+1]);}
 return null;
}
export function clipFar(p,idx,extent){
 const out=[];for(let i=0;i<idx.length;i+=3){const a=idx[i],b=idx[i+1],c=idx[i+2];if([a,b,c].every(k=>Math.abs(p[k*3])<=extent&&Math.abs(p[k*3+2])<=extent))continue;out.push(a,b,c);}
 return Uint32Array.from(out);
}
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
export async function openOuterTerrain(T,scene,material,content,meta,checked,camera,splitDense=true){
 const [raw,buffer]=await Promise.all([checked(new URL('outer-render.json',content)).then(r=>r.text()),checked(new URL('outer-render.f32',content)).then(r=>r.arrayBuffer())]);
 const reg=meta.outer.render;
 if(await digest(new TextEncoder().encode(raw))!==reg.manifestSha256||buffer.byteLength!==reg.bytes||await digest(buffer)!==reg.sha256)throw Error('Outer render digest');
 const m=JSON.parse(raw),data=new Float32Array(buffer);let expected=0;
 if(m.version!==2||m.sourceSha256!==meta.outer.sourceSha256||m.extent!==reg.extent||m.tiles.length!==reg.tiles||m.edge!==EDGE)throw Error('Outer render registration');
 for(const t of m.tiles){const count=(t.resolution+1)**2;if(t.offset!==expected||![32,128,256,512].includes(t.resolution)||![32,128,256,512].includes(t.detail)||t.resolution%t.detail||t.edgeSteps.length!==4||t.edgeSteps.some(B=>![32,128,256,512].includes(B)||t.resolution%B)||t.normalOffset!==expected+count)throw Error('Outer render offset');expected+=count+t.edgeSteps.reduce((s,B)=>s+B+1,0)*3;}
 if(m.seamOffset!==expected||m.seamFloats%9||expected+m.seamFloats!==data.length)throw Error('Outer render length');
 const root=new T.Group();root.name='registered-procedural-outer-ring';scene.add(root);
 const near=new Map();let far=null,key='',loads=0,evictions=0,draws=0,nearDraws=0,nearSubmittedTriangles=0,triangles=0;
 function geometry(t,n){const a=meshData(t,data.subarray(t.offset,t.normalOffset),n),g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(a.positions,3));g.setIndex(new T.BufferAttribute(a.indices,1));g.computeVertexNormals();const ns=g.attributes.normal.array;for(let i=0;i<a.edges.length;i++)for(let c=0;c<3;c++)ns[a.edges[i]*3+c]=data[t.normalOffset+i*3+c];g.computeBoundingSphere();return g;}
 function mark(g,name,parent=root){const mesh=new T.Mesh(g,material);mesh.name=name;mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;mesh.renderOrder=3;mesh.onBeforeRender=(_r,_s,c)=>{if(c===camera){draws++;if(name.startsWith('outer:')){nearDraws++;nearSubmittedTriangles+=g.index.count/3;}}};parent.add(mesh);return mesh;}
 function detail(t){
  const g=geometry(t,t.detail),name='outer:'+t.id,total=g.index.count/3;
  let result;
  if(splitDense&&t.detail>=256){const [x,z,X,Z]=t.bounds,parts=partitionGeometry(T,g,(X-x)/4,(Z-z)/4,x,z);if(parts){result=new T.Group();result.name=name;root.add(result);for(let i=0;i<parts.length;i++)mark(parts[i],name+':'+i,result);g.dispose();}}
  result??=mark(g,name);result.userData.triangles=total;return result;
 }
 function remove(mesh){if(mesh){mesh.removeFromParent();mesh.traverse(o=>{if(o.isMesh)o.geometry.dispose();});}}
 // Original procedural fallback can have a discontinuous limit at the
 // stored-grid boundary. A two-sided seam strip joins the actual surfaces.
 let seam=null;if(m.seamFloats){const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(data.slice(m.seamOffset),3));g.computeVertexNormals();g.computeBoundingSphere();seam=mark(g,'outer-source-seam');}
 // Build immutable coarse vertex/normal storage once. Changing residency
 // only rewrites the complement index prefix; detailed tiles still own
 // separate buffers and are disposed when evicted.
 const coarseParts=[];let vertexCount=0,indexCount=0;
 for(const t of m.tiles){
  const g=geometry(t,4),p=g.attributes.position.array,n=g.attributes.normal.array,index=g.index.array;
  const global=Uint32Array.from(index,k=>k+vertexCount);
  coarseParts.push({id:t.id,p,n,index:global,offset:vertexCount*3});
  vertexCount+=p.length/3;indexCount+=index.length;g.dispose();
 }
 const positions=new Float32Array(vertexCount*3),normals=new Float32Array(vertexCount*3),indices=new Uint32Array(indexCount);
 for(const part of coarseParts){positions.set(part.p,part.offset);normals.set(part.n,part.offset);delete part.p;delete part.n;}
 const coarseGeometry=new T.BufferGeometry();coarseGeometry.setAttribute('position',new T.BufferAttribute(positions,3));coarseGeometry.setAttribute('normal',new T.BufferAttribute(normals,3));
 const coarseIndex=new T.BufferAttribute(indices,1);coarseIndex.setUsage(T.DynamicDrawUsage);coarseGeometry.setIndex(coarseIndex);coarseGeometry.computeBoundingSphere();coarseGeometry.setDrawRange(0,0);far=mark(coarseGeometry,'outer-coarse-batch');
 function update(p){
  draws=0;nearDraws=0;nearSubmittedTriangles=0;const dist=t=>Math.hypot(Math.max(0,t.bounds[0]-p[0],p[0]-t.bounds[2]),Math.max(0,t.bounds[1]-p[2],p[2]-t.bounds[3]));
  const want=new Set(m.tiles.filter(t=>dist(t)<(near.has(t.id)?150:110)).map(t=>t.id)),next=[...want].join(';');if(next===key&&triangles>0)return;key=next;
  for(const [id,mesh] of near)if(!want.has(id)){remove(mesh);near.delete(id);evictions++;}
  for(const t of m.tiles)if(want.has(t.id)&&!near.has(t.id)){near.set(t.id,detail(t));loads++;}
  let used=0;for(const part of coarseParts)if(!want.has(part.id)){indices.set(part.index,used);used+=part.index.length;}
  coarseGeometry.setDrawRange(0,used);coarseIndex.needsUpdate=true;
  triangles=used/3+m.seamFloats/9+[...near.values()].reduce((n,m)=>n+m.userData.triangles,0);
 }
 return {update,get draws(){return draws;},get nearDraws(){return nearDraws;},get nearSubmittedTriangles(){return nearSubmittedTriangles;},get seamTriangles(){return m.seamFloats/9;},get tiles(){return m.tiles.length;},get near(){return near.size;},get triangles(){return triangles;},get loads(){return loads;},get evictions(){return evictions;},dispose(){for(const mesh of near.values())remove(mesh);near.clear();remove(far);remove(seam);root.removeFromParent();}};
}

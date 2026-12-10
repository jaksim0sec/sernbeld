// Original highland authoring: preserve analytic primitive policies and use
// the exact source geometry/transforms for the authored mesh collision subset.
import assert from 'node:assert/strict';
import {normalizeWorldPlacements} from '../../src/core/world-placement.js';
export function prepareHighland(batches,regionId,read,game,ground){
 const cut=(a,b)=>{const i=game.indexOf(a),j=game.indexOf(b,i);assert(i>=0&&j>i,a);return game.slice(i,j);};
 const api=new Function(read('src/vendor/three-gltf.part.js')+'\n'+
 cut('function renderedCollisionTriangles(','function curvedLabGeometry(')+'\n'+
 cut('function worldPlacementGeometry(','function placeWorldSurface(')+'\nreturn {T:three_module_exports,worldPlacementGeometry,renderedCollisionTriangles};')();
 const {T}=api,rows=[],parts=[],checks=[],support=[];let meshCount=0,faces=0,visualTriangles=0,primitiveCount=0;
 for(const batch of batches){
  for(const spec of normalizeWorldPlacements(regionId,batch.parts)){
   const source=800000+parts.length,shape=spec.shape,transform=spec.transform;
   const geometry=api.worldPlacementGeometry(shape),object=new T.Object3D();
   object.position.set(...transform.position);object.rotation.set(...transform.rotation);object.scale.set(...transform.scale);object.updateMatrixWorld(true);
   const triangles=api.renderedCollisionTriangles(geometry,object.matrixWorld);
   assert(triangles.length>0);visualTriangles+=(geometry.index?.count??geometry.attributes.position.count)/3;
   const primitive=spec.physics==='solid'&&(shape.type==='box'||shape.type==='cylinder');
   const record={...spec,site:batch.site.id,source,renderTriangles:(geometry.index?.count??geometry.attributes.position.count)/3,collision:primitive?'analytic-pending':spec.physics==='solid'?'mesh':'none'};
   parts.push(record);
   if(primitive){primitiveCount++;geometry.dispose();continue;}
   if(spec.physics!=='solid'){geometry.dispose();continue;}
   assert(spec.policy.support&&spec.policy.climb==='face'&&spec.policy.mantle);
   const verts=[],indices=[],ids=new Map();
   for(const tri of triangles)for(const v of tri){
    const key=v.join(',');let id=ids.get(key);if(id===undefined){id=verts.length;ids.set(key,id);verts.push(v);}indices.push(id);
   }
   assert(verts.length<=20000&&triangles.length<=20000);
   // Verify indexed serialization exactly reconstructs the original source
   // world-space vertex stream, in original face order.
   for(let i=0;i<indices.length;i++)assert.deepEqual(verts[indices[i]],triangles[Math.floor(i/3)][i%3]);
   rows.push([source,verts.length,triangles.length].join(' '),...verts.map(v=>v.join(' ')),...Array.from({length:triangles.length},(_,i)=>indices.slice(i*3,i*3+3).join(' ')));
   checks.push([source,triangles.length,...triangles[0].flat()].join(' '));
   for(const tri of triangles){
    const [a,b,c]=tri,u=b.map((v,i)=>v-a[i]),v=c.map((q,i)=>q-a[i]),ny=u[2]*v[0]-u[0]*v[2];
    if(ny<=1e-8)continue;
    const p=a.map((q,i)=>(q+b[i]+c[i])/3);
    if(p[1]>ground(p[0],p[2])+.05){support.push([source,...p]);break;}
   }
   meshCount++;faces+=triangles.length;geometry.dispose();
  }
 }
 assert(parts.length&&meshCount&&primitiveCount&&support.length);
 return {parts,rows,checks,support,meshCount,faces,primitiveCount,visualTriangles,sites:batches.map(b=>b.site.id)};
}

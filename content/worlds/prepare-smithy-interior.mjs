// Derive conservative detail membership from the actual original GLB node
// transforms and accessor bounds. Do not modify the asset or its collision.
// The open frontage keeps floor, walls, roof, large props and exterior trim.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const T=new Function(readFileSync(new URL('../../src/vendor/three-gltf.part.js',import.meta.url),'utf8')+';return three_module_exports;')();
export function smithyInterior(doc,roots,position,yaw){
 const nodes=[],room={min:[-3.92,.32,-2.55],max:[3.92,3.28,2.60]};
 const visit=(i,parent)=>{
  const n=doc.nodes[i],matrix=new T.Matrix4();
  if(n.matrix)matrix.fromArray(n.matrix);
  else matrix.compose(new T.Vector3(...(n.translation??[0,0,0])),new T.Quaternion(...(n.rotation??[0,0,0,1])),new T.Vector3(...(n.scale??[1,1,1])));
  const world=parent.clone().multiply(matrix);
  if(n.mesh!==undefined&&!n.skin&&!n.children?.length){
   const bounds=new T.Box3();
   for(const p of doc.meshes[n.mesh].primitives){
    const a=doc.accessors[p.attributes.POSITION];assert(a?.min&&a?.max,'Missing original V10 mesh bounds');
    bounds.union(new T.Box3(new T.Vector3(...a.min),new T.Vector3(...a.max)).applyMatrix4(world));
   }
   const size=bounds.getSize(new T.Vector3()),lo=bounds.min.toArray(),hi=bounds.max.toArray();
   // Keep all architectural-scale components and any piece that crosses
   // the actual open bay. Only wholly contained smaller details qualify.
   if(lo.every((v,k)=>v>=room.min[k]-.005)&&hi.every((v,k)=>v<=room.max[k]+.005)&&size.x<3.1&&size.z<2.55&&size.y<2.6)nodes.push(i);
  }
  for(const child of n.children??[])visit(child,world);
 };
 for(const i of roots)visit(i,new T.Matrix4());
 const result={id:'smithy_01',nodeIndices:nodes,position:[position[0],position[1]+1.8,position[2]],yaw,halfSize:[4.15,1.5,2.8],enter:45,exit:55,retainSeconds:60};
 console.log('Original V10 interior detail nodes',JSON.stringify(nodes.map(i=>({id:i,name:doc.nodes[i].name}))));
 assert(nodes.length>0,'Original V10 has no independently bounded interior detail nodes; do not silently fake residency');
 return result;
}

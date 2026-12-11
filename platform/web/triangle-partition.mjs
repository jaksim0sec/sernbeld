// Exact spatial partition of indexed, static opaque triangles. Attributes are
// shared, no topology, position, UV, color or normal is changed. Each bound
// encloses all referenced vertices, including triangles crossing a cell edge.
export function partitionGeometry(T,g,spanX,spanZ=spanX,originX=0,originZ=0){
 const index=g.index,p=g.attributes.position;
 if(!index||!p||p.itemSize!==3||p.isInterleavedBufferAttribute||index.count%3||g.groups.length||Object.keys(g.morphAttributes).length||g.drawRange.start!==0||g.drawRange.count<index.count||!(spanX>0&&spanZ>0))return null;
 const a=index.array,v=p.array,cells=new Map(),key=i=>{
  const j=a[i]*3,k=a[i+1]*3,l=a[i+2]*3;
  return Math.floor(((v[j]+v[k]+v[l])/3-originX)/spanX)+':'+Math.floor(((v[j+2]+v[k+2]+v[l+2])/3-originZ)/spanZ);
 };
 for(let i=0;i<a.length;i+=3){const k=key(i);let r=cells.get(k);if(!r){r={count:0,used:0,box:new T.Box3()};cells.set(k,r);}r.count+=3;}
 if(cells.size<2)return null;
 for(const r of cells.values())r.index=new a.constructor(r.count);
 const point=new T.Vector3();
 for(let i=0;i<a.length;i+=3){const r=cells.get(key(i));for(let j=0;j<3;j++){const ix=a[i+j];r.index[r.used++]=ix;r.box.expandByPoint(point.fromArray(v,ix*3));}}
 return [...cells.values()].map(r=>{
  const q=new T.BufferGeometry();for(const [name,attr] of Object.entries(g.attributes))q.setAttribute(name,attr);
  q.setIndex(new T.BufferAttribute(r.index,1));q.boundingBox=r.box;q.boundingSphere=r.box.getBoundingSphere(new T.Sphere());return q;
 });
}
export function partitionTownMeshes(T,root){
 const eligible=[];root.traverse(m=>{if(m.isMesh&&!m.isSkinnedMesh&&!m.isInstancedMesh&&!Array.isArray(m.material)&&!m.material.transparent&&m.geometry.index?.count>=30000&&m.parent&&!m.children.length)eligible.push(m);});
 let split=0,parts=0;
 for(const m of eligible){
  const gs=partitionGeometry(T,m.geometry,36);if(!gs)continue;
  const parent=m.parent,group=new T.Group();group.name=m.name;group.position.copy(m.position);group.quaternion.copy(m.quaternion);group.scale.copy(m.scale);group.matrix.copy(m.matrix);group.matrixAutoUpdate=m.matrixAutoUpdate;group.visible=m.visible;
  for(const g of gs){const q=new T.Mesh(g,m.material);q.name=m.name;q.castShadow=m.castShadow;q.receiveShadow=m.receiveShadow;q.frustumCulled=m.frustumCulled;q.renderOrder=m.renderOrder;q.layers.mask=m.layers.mask;q.visible=m.visible;q.userData=m.userData;q.onBeforeRender=m.onBeforeRender;q.onAfterRender=m.onAfterRender;q.customDepthMaterial=m.customDepthMaterial;q.customDistanceMaterial=m.customDistanceMaterial;group.add(q);}
  parent.add(group);m.removeFromParent();m.geometry.dispose();split++;parts+=gs.length;
 }
 return {split,parts};
}

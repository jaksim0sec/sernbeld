// Small rigid pieces on the same joint or scenery module share one draw.
export function serneldMeshStyle(T){
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.84,metalness:0,side:T.DoubleSide});
 const part=(mesh,color,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>({mesh,color,position:new T.Vector3(x,y,z),rotation:new T.Euler(rx,ry,rz)});
 const box=(w,h,d,...args)=>part(new T.BoxGeometry(w,h,d),...args);
 const ball=(w,h,d,...args)=>part(new T.SphereGeometry(1,12,7).scale(w,h,d),...args);
 const tube=(top,bottom,h,...args)=>part(new T.CylinderGeometry(top,bottom,h,9),...args);
 function sheet(columns,rows,point){
  const positions=[],indices=[];
  for(let r=0;r<=rows;r++)for(let c=0;c<=columns;c++)positions.push(...point(c/columns,r/rows));
  for(let r=0;r<rows;r++)for(let c=0;c<columns;c++){
   const a=r*(columns+1)+c,b=a+columns+1;
   indices.push(a,a+1,b,a+1,b+1,b);
  }
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));mesh.setIndex(indices);mesh.computeVertexNormals();
  return mesh;
 }
 function profile(outline,depth,bevel=.012){
  const shape=new T.Shape(outline.map(([x,y])=>new T.Vector2(x,y)));
  return new T.ExtrudeGeometry(shape,{depth,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,bevelSegments:1,curveSegments:8});
 }
 function rod(a,b,r,color,endRadius=r){
  const start=new T.Vector3(...a),end=new T.Vector3(...b),delta=end.clone().sub(start);
  const piece=tube(endRadius,r,delta.length(),color,...start.lerp(end,.5).toArray());
  piece.rotation.setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize()));
  return piece;
 }
 function combine(pieces,mat=material){
  const positions=[],normals=[],colors=[],rotation=new T.Quaternion(),color=new T.Color(),point=new T.Vector3();
  for(const {mesh,color:tint,position,rotation:euler} of pieces){
   const {position:pos,normal}=mesh.attributes,index=mesh.index;
   rotation.setFromEuler(euler);color.set(tint);
   for(let i=0;i<(index?.count??pos.count);i++){
    const vertex=index?index.getX(i):i;
    point.fromBufferAttribute(pos,vertex).applyQuaternion(rotation).add(position);positions.push(point.x,point.y,point.z);
    point.fromBufferAttribute(normal,vertex).applyQuaternion(rotation);normals.push(point.x,point.y,point.z);
    colors.push(color.r,color.g,color.b);
   }
   mesh.dispose();
  }
  const geometry=new T.BufferGeometry();
  for(const [name,values] of [['position',positions],['normal',normals],['color',colors]])geometry.setAttribute(name,new T.Float32BufferAttribute(values,3));
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  const mesh=new T.Mesh(geometry,mat);mesh.receiveShadow=true;
  return mesh;
 }
 return {part,box,ball,tube,sheet,profile,rod,combine};
}

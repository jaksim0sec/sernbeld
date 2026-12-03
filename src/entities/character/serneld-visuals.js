import {serneldHabitats} from '../../core/serneld-layout.js';
import {createSerneldArchitecture} from './serneld-architecture.js';

// Presentation objects follow world state. Combat and encounter decisions never read these meshes.
export function createSerneldVisuals(T,scene,sites){
 const group=new T.Group(),room=new T.Group();scene.add(group,room);
 const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
 const at=(key,height)=>v(sites[key].x,12+height,sites[key].z);
 const material=(color,emissive=0)=>new T.MeshStandardMaterial({color,emissive,roughness:.83,metalness:.1});
 const fireMaterials=[material(0xfad48a,0xf6a32e),material(0xf39842,0xe26d24),material(0xec7433,0xa93e16)],blue=material(0x8effed,0x11766b);
 const sparks=[];
 function flameGeometry(width,height,bend){
  const positions=[],indices=[],segments=9,rings=7;
  for(let j=0;j<=rings;j++)for(let i=0;i<segments;i++){
   const y=j/rings,angle=i*2*Math.PI/segments,r=width*Math.max(.014,Math.sin(Math.PI*(.17+y*.83))**.91);
   positions.push(Math.cos(angle)*r+bend*y*y,height*y,Math.sin(angle)*r*.65);
   if(j<rings){const a=j*segments+i,b=j*segments+(i+1)%segments;indices.push(a,b,a+segments,b,b+segments,a+segments);}
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
 }
 const {gateDoor}=createSerneldArchitecture(T,group,room);
 function pavement(container,{x,z,columns,rows,palette}){
  const tile=new T.InstancedMesh(new T.BoxGeometry(2.05,.066,1.53),material(0xffffff,0x252b28),columns*rows);
  const matrix=new T.Matrix4();
  for(let c=0;c<columns;c++)for(let r=0;r<rows;r++){
   const i=c*rows+r,stagger=r%2===0?.16:0;
   matrix.makeTranslation(x+c*2.09+stagger,12-.012+r%2*.006,z+r*1.58);
   tile.setMatrixAt(i,matrix);tile.setColorAt(i,new T.Color(palette[(c*7+r*13)%palette.length]));
  }
  tile.receiveShadow=true;container.add(tile);
 }
 pavement(group,{x:38.7,z:-36.8,columns:11,rows:6,palette:[0x49514a,0x535950,0x5d6256,0x454e48]});
 pavement(room,{x:-164.68,z:-40.34,columns:13,rows:9,palette:[0x394d50,0x445556,0x3e5054,0x4c5c60]});
 const archMaterial=material(0x68716e,0x161e1d);
 function lintels(container,stations,radius,span){
  const blocks=new T.InstancedMesh(new T.BoxGeometry(.42,.46,span),archMaterial,stations.length*17);
  const transform=new T.Matrix4(),q=new T.Quaternion(),euler=new T.Euler(),size=v(1,1,1);
  for(const [j,x] of stations.entries())for(let i=0;i<17;i++){
   const angle=(i+.5)*Math.PI/17;
   q.setFromEuler(euler.set(-angle,0,0));
   transform.compose(v(x,13.34+radius*Math.sin(angle),-34+radius*Math.cos(angle)),q,size);
   blocks.setMatrixAt(j*17+i,transform);
   blocks.setColorAt(j*17+i,new T.Color(i===8?0xa6b4a8:i%2?0x848b84:0x999f95));
  }
  blocks.receiveShadow=true;container.add(blocks);
 }
 lintels(room,[-143,-149,-154],4.06,.72);
 const daisMotif=new T.Mesh(new T.RingGeometry(.96,1.03,48),new T.MeshBasicMaterial({color:0x649799}));
 daisMotif.rotation.x=-Math.PI/2;daisMotif.position.set(-157.6,12.167,-34);room.add(daisMotif);
 const thinTrim=new T.Mesh(new T.BoxGeometry(27,.12,.065),archMaterial);
 thinTrim.position.set(-151.5,12.36,-41.56);room.add(thinTrim);
 const oppositeTrim=thinTrim.clone();oppositeTrim.position.z=-26.44;room.add(oppositeTrim);
 const fill=new T.HemisphereLight(0xe3ddf5,0x55495f,1.34);room.add(fill);
 const warmFill=new T.HemisphereLight(0xd3c0a2,0x6e7563,.74);group.add(warmFill);
 for(const [key,tint,container,habitat] of [...serneldHabitats.map(site=>[site.id,0xf49152,group,site]),['leftBrazier',0xffae62,group],['rightBrazier',0xffae62,group],['portal',0x60d8cf,group],['seal',0x62d1ff,room],['exit',0x62d1ff,room]]){
  const marker=new T.Group(),flame=habitat||key.endsWith('Brazier');
  marker.position.copy(habitat?v(habitat.x,12.17,habitat.z):at(key,flame?.72:.1));container.add(marker);
  if(flame){
   for(let i=0;i<3;i++){
    const mesh=new T.Mesh(flameGeometry(.10+i*.028,.53-i*.089,(i-1)*.11),fireMaterials[i]);
    mesh.position.set(.11*Math.sin(i*2),.026,.095*Math.cos(i*2));mesh.rotation.y=i*2.23;
    marker.add(mesh);
   }
  }else{
   const glyph=new T.Mesh(new T.TorusGeometry(key==='portal'?.72:.61,.017,6,24),blue);
   glyph.rotation.x=-Math.PI/2;marker.add(glyph);
   const poly=new T.Mesh(new T.OctahedronGeometry(.14,0),blue);
   poly.position.y=.46;marker.add(poly);
  }
  const light=new T.PointLight(tint,flame?8:6,flame?5.5:6,2);
  light.position.y=.62;marker.add(light);sparks.push({key,marker,light,habitat});
 }
 for(const [x,z] of [[41,-36.8],[52,-37],[56,-29.2],[56,-36.8],[-145,-38.4],[-156,-39.8],[-156,-28.5]]){
  const inRoom=x<0,light=new T.PointLight(inRoom?0x76cbd8:0xedb57d,x>55?19:12,9,2);
  light.position.set(x,14,z);(inRoom?room:group).add(light);
 }
 const sceptre=new T.Group(),bronze=material(0x89784d,0x2a240e);
 const shaft=new T.Mesh(new T.CylinderGeometry(.035,.052,1.12,8),bronze);shaft.position.y=.56;sceptre.add(shaft);
 const socket=new T.Mesh(new T.TorusGeometry(.102,.022,6,16),bronze);socket.position.y=1.13;sceptre.add(socket);
 const gem=new T.Mesh(new T.OctahedronGeometry(.092,0),blue);gem.position.y=1.13;sceptre.add(gem);
 sceptre.position.set(-157.1,12.13,-33.05);sceptre.rotation.z=-.18;room.add(sceptre);
 const throneLight=new T.PointLight(0x8ee9e8,35,10,2);throneLight.position.set(-155.8,14.6,-34);room.add(throneLight);
 const motifMat=new T.MeshBasicMaterial({color:0x9be3e2,transparent:true,opacity:.55});
 const crest=new T.Group();
 for(const [radius,thickness] of [[.85,.023],[.66,.012],[.53,.015]]){
  const orbit=new T.Mesh(new T.TorusGeometry(radius,thickness,5,24),motifMat);
  orbit.rotation.x=-Math.PI/2;crest.add(orbit);
 }
 crest.position.copy(at('seal',.057));room.add(crest);
 const cord=new T.Mesh(new T.CylinderGeometry(.025,.015,1,6),new T.MeshBasicMaterial({color:0x7dfbe7,transparent:true,opacity:.9}));
 room.add(cord);
 const up=v(0,1),start=v(),end=v(),direction=v();
 function draw(t,{state,lightMask,inside,fieldNear,wardenOpen,king,guard}){
  room.visible=inside;group.visible=!inside&&fieldNear;
  gateDoor.visible=!state.wardenDefeated;
  for(const {key,marker,light,habitat} of sparks){
   if(habitat)marker.rotation.y=Math.sin(t*2.3)*.15;
   marker.visible=key==='portal'?state.wardenDefeated:key==='seal'?!state.sealBroken:
    key==='leftBrazier'?!!(lightMask&1):key==='rightBrazier'?!!(lightMask&2):true;
   marker.scale.y=1+.16*Math.sin(t*11+marker.position.x);
   light.intensity=marker.visible?(habitat?8:5)*(1+.12*Math.sin(t*8)):0;
   if(key.endsWith('Brazier')&&marker.visible)marker.scale.y*=wardenOpen?1.1:.88;
  }
  crest.visible=!state.sealBroken;
  gem.visible=!state.kingDown;
  cord.visible=inside&&!state.kingDown&&!!king&&!!guard;
  if(cord.visible){
   king.actor.B.head.getWorldPosition(start);
   guard.actor.B.ribcage.getWorldPosition(end);
   direction.copy(end).sub(start);cord.scale.y=Math.max(.01,direction.length());
   cord.position.copy(start).lerp(end,.5);cord.quaternion.setFromUnitVectors(up,direction.normalize());
  }
 }
 return {draw};
}

// Presentation objects follow world state. Combat and encounter decisions never read these meshes.
export function createSerneldVisuals(T,scene,sites){
 const group=new T.Group(),room=new T.Group();scene.add(group,room);
 const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
 const at=(key,height)=>v(sites[key].x,12+height,sites[key].z);
 const material=(color,emissive=0)=>new T.MeshStandardMaterial({color,emissive,roughness:.83,metalness:.1});
 const ember=material(0xe09241,0xcf4619),blue=material(0x8effed,0x11766b);
 const sparks=[];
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
 const fill=new T.HemisphereLight(0xb8e6e9,0x52616c,1.25);room.add(fill);
 const warmFill=new T.HemisphereLight(0xb5a083,0x6e7563,.57);group.add(warmFill);
 for(const [key,tint,container] of [['hearth',0xf49152,group],['leftBrazier',0xffae62,group],['rightBrazier',0xffae62,group],['portal',0x60d8cf,group],['seal',0x62d1ff,room],['exit',0x62d1ff,room]]){
  const marker=new T.Group(),flame=/Brazier|hearth/.test(key);
  marker.position.copy(at(key,key==='hearth'?.18:flame?.72:.1));container.add(marker);
  if(flame){
   for(let i=0;i<3;i++){
    const mesh=new T.Mesh(new T.ConeGeometry(.16+i*.036,.36+i*.058,5),ember);
    mesh.position.set(.15*Math.sin(i*2),.11+i*.07,.10*Math.cos(i*2));mesh.rotation.z=(1-i)*.21;
    marker.add(mesh);
   }
  }else{
   const glyph=new T.Mesh(new T.TorusGeometry(key==='portal'?.72:.61,.017,6,24),blue);
   glyph.rotation.x=-Math.PI/2;marker.add(glyph);
   const poly=new T.Mesh(new T.OctahedronGeometry(.14,0),blue);
   poly.position.y=.46;marker.add(poly);
  }
  const light=new T.PointLight(tint,flame?8:6,flame?5.5:6,2);
  light.position.y=.62;marker.add(light);sparks.push({key,marker,light});
 }
 for(const [x,z] of [[41,-36.8],[52,-37],[-145,-38.4],[-156,-39.8],[-156,-28.5]]){
  const inRoom=x<0,light=new T.PointLight(inRoom?0x76cbd8:0xedb57d,12,9,2);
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
  for(const {key,marker,light} of sparks){
   marker.visible=key==='portal'?state.wardenDefeated:key==='seal'?!state.sealBroken:
    key==='leftBrazier'?!!(lightMask&1):key==='rightBrazier'?!!(lightMask&2):true;
   marker.scale.y=1+.16*Math.sin(t*11+marker.position.x);
   light.intensity=marker.visible?(key==='hearth'?8:5)*(1+.12*Math.sin(t*8)):0;
   if(key.endsWith('Brazier')&&marker.visible)marker.scale.y*=wardenOpen?1.1:.88;
  }
  crest.visible=!state.sealBroken;
  gem.visible=!state.kingDown;
  cord.visible=inside&&!state.kingDown&&!!king&&!!guard;
  if(cord.visible){
   start.copy(king.actor.group.position).add(v(0,1.3,0));
   end.copy(guard.actor.group.position).add(v(0,guard.combat.alive()?.95:.22,0));
   direction.copy(end).sub(start);cord.scale.y=Math.max(.01,direction.length());
   cord.position.copy(start).lerp(end,.5);cord.quaternion.setFromUnitVectors(up,direction.normalize());
  }
 }
 return {draw};
}

export function addSerneldArmor(T,actor,profile,solid){
 if(!profile.armor&&profile.roleTag!=='SKELETON_KING')return;
 const baseColor=profile.armor==='royal'?0x38485b:0x4b514b,edgeColor=profile.armor==='stone'?0x879182:0xa28452;
 const base=solid?solid(baseColor):new T.MeshStandardMaterial({color:baseColor,roughness:.8,metalness:.3});
 const edge=solid?solid(edgeColor):new T.MeshStandardMaterial({color:edgeColor,roughness:.73,metalness:.25});
 function plate(width,length,depth){
  const s=new T.Shape();
  s.moveTo(-width*.52,length*.41);s.lineTo(-width*.36,length*.5);s.lineTo(width*.36,length*.5);
  s.lineTo(width*.52,length*.41);s.lineTo(width*.44,-length*.26);s.lineTo(0,-length*.5);s.lineTo(-width*.44,-length*.26);s.closePath();
  return new T.Mesh(new T.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelThickness:.012,bevelSize:.012,bevelSegments:1,steps:1}),[base,edge]);
 }
 if(profile.roleTag==='SKELETON_KING'){
  const crown=new T.Mesh(new T.CylinderGeometry(.178,.164,.038,10,1,true),edge);
  crown.position.y=.354;actor.B.head.add(crown);
  for(let i=0;i<7;i++){
   const spike=new T.Mesh(new T.ConeGeometry(.033,.078,4),edge),angle=i*2*Math.PI/7;
   spike.position.set(Math.sin(angle)*.166,.398,Math.cos(angle)*.166);actor.B.head.add(spike);
  }
  return;
 }
 const chest=plate(.34,.33,.022);chest.position.set(0,-.11,.113);chest.rotation.x=-.14;actor.B.ribcage.add(chest);
 for(const side of ['left','right']){
  const shoulder=plate(.132,.15,.017);shoulder.position.set(side==='left'?-.032:.032,-.049,.04);
  shoulder.rotation.z=(side==='left'?1:-1)*.60;actor.B['upper_arm_'+side].add(shoulder);
 }
 const shieldSides=profile.armor==='stone'?['left','right']:profile.armor==='shield'?['left']:[];
 for(const side of shieldSides){
  const shield=plate(profile.armor==='stone'?.32:.42,profile.armor==='stone'?.68:.65,.045);
  shield.position.set(side==='left'?-.06:.06,-.04,.055);
  shield.rotation.set(-.15,side==='left'?-.2:.2,side==='left'?.20:-.20);
  actor.B['forearm_'+side].add(shield);
 }
}

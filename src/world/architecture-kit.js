// Reusable meshes directly harvested from the approved V10 GLB.
// All crops are in original node-local metres; complete source triangles only.
const crop=(name,count,lo,hi,exclude=[])=>({name,count,lo,hi,exclude});
const whole=(name,count)=>({name,count});
const barrelBounds=[[3.12,.30,1.23],[3.98,1.13,2.11]];
const crateBounds=[[-4.02,0,3.30],[-2.49,.75,4.20]];
const benchBounds=[[-3.8,.30,-2.55],[-1.15,1.19,-1.45]];
const hinges=[1.598,2.268].flatMap(y=>[
 [[-4.414,y,-1.23],[-4.365,y+.084,-.873]],
 [[-4.414,y,.673],[-4.365,y+.084,1.03]]
]);
export const ARCHITECTURE_KIT_SPECS=Object.freeze({
 barrel:{parts:[['darkwood',56],['ironblack',128],['oak3',56],['oak0',56],['oak1',196],['oak2',140]].map(([n,c])=>crop(n,c,...barrelBounds))},
 crate:{parts:[['woodlight',72],['oak3',60],['oak0',36],['oak1',36],['oak2',84]].map(([n,c])=>crop(n,c,...crateBounds))},
 workbench:{parts:[
 crop('v7_wood',88,[-3.8,.83,-2.48],[-1.15,1.01,-1.55]),
 crop('v7_darkwood',44,[-3.8,.47,-2.43],[-1.15,.55,-1.60]),
 crop('v7_oak0',132,...benchBounds),crop('v7_oak1',88,...benchBounds),
 crop('v7_oak2',308,...benchBounds,[[[-1.711,1.172,-2.112],[-1.309,1.229,-1.689]]])
 ]},
 windowFrame:{yaw:Math.PI/2,parts:[
 crop('v7_oak1',176,[-4.44,1.38,-.885],[-4.20,2.60,.685],hinges),
 crop('v7_darkwood',132,[-4.39,1.46,-.48],[-4.32,2.52,.28]),
 crop('v7_woodlight',44,[-4.56,1.33,-.95],[-4.22,1.46,.75])
 ]},
 lantern:{parts:[
 crop('ironblack',112,[-4.30,1.95,2.97],[-3.75,2.88,3.5]),
 // Keep the real Lite panes and candle; skip the redundant opaque glowing pane.
 ...Array.from({length:4},(_,i)=>whole('lantern_1_pane_'+i,2)),
 whole('lantern_1_wax',48),whole('lantern_1_wick',48),
 whole('lantern_1_flame_0',2),whole('lantern_1_flame_1',2)
 ]}
});
const inside=(p,lo,hi)=>p.every((x,i)=>x>=lo[i]&&x<=hi[i]);
export function selectArchitectureTriangles(positions,index,spec){
 const out=[],n=index?index.count:positions.count;
 if(n%3)throw Error('Non-triangle kit source '+spec.name);
 for(let i=0;i<n;i+=3){
  const ids=[i,i+1,i+2].map(k=>index?index.getX(k):k);
  const p=ids.map(k=>[positions.getX(k),positions.getY(k),positions.getZ(k)]);
  if(spec.exclude?.some(([lo,hi])=>p.every(v=>inside(v,lo,hi))))continue;
  if(spec.lo){
   const hit=p.map(v=>inside(v,spec.lo,spec.hi));
   if(hit.some(Boolean)&&!hit.every(Boolean))throw Error('Kit crop cuts source triangle '+spec.name);
   if(!hit.every(Boolean))continue;
  }
  out.push(...ids);
 }
 if(out.length!==spec.count*3)throw Error('Kit source triangle count '+spec.name+': '+out.length/3+' != '+spec.count);
 return out;
}
// Merge material variants with identical PBR settings after baking only the
// original material base colour into the original vertex colour. UV/AO/alpha retained.
function materialSignature(m){
 return JSON.stringify([m.type,m.map?.uuid,m.aoMap?.uuid,m.aoMapIntensity,m.roughnessMap?.uuid,m.metalnessMap?.uuid,m.roughness,m.metalness,m.side,m.opacity,m.transparent,m.alphaTest,m.emissive?.getHex(),m.emissiveIntensity,m.emissiveMap?.uuid,m.depthWrite,m.depthTest,m.blending,m.toneMapped]);
}
export function createArchitectureKit(T,gltf){
 if(!gltf?.scene)return {assets:new Map(),materials:new Map(),dispose(){}};
 const assets=new Map(),materials=new Map(),signatures=new Map();
 gltf.scene.updateMatrixWorld(true);
 for(const [id,spec] of Object.entries(ARCHITECTURE_KIT_SPECS)){
  const parts=[],bounds=new T.Box3(),rotation=new T.Matrix4().makeRotationY(spec.yaw??0);
  try{
   for(const part of spec.parts){
    const mesh=gltf.scene.getObjectByName(part.name);
    if(!mesh?.isMesh||Array.isArray(mesh.material))throw Error('Missing single-mesh kit source '+part.name);
    const a=mesh.geometry.attributes,source=mesh.material;
    if(!a.position||!a.normal||!a.uv||source.normalMap||source.bumpMap||source.map?.channel>0||source.aoMap?.channel>0||source.roughnessMap?.channel>0||source.metalnessMap?.channel>0)throw Error('Unsupported kit surface '+part.name);
    const ids=selectArchitectureTriangles(a.position,mesh.geometry.index,part);
    const p=[],n=[],uv=[],color=[],c=source.color??new T.Color(1,1,1);
    for(const k of ids){
     p.push(a.position.getX(k),a.position.getY(k),a.position.getZ(k));
     n.push(a.normal.getX(k),a.normal.getY(k),a.normal.getZ(k));
     uv.push(a.uv.getX(k),a.uv.getY(k));
     color.push(c.r*(a.color?a.color.getX(k):1),c.g*(a.color?a.color.getY(k):1),c.b*(a.color?a.color.getZ(k):1));
    }
    const g=new T.BufferGeometry();
    for(const [key,arr,size] of [['position',p,3],['normal',n,3],['uv',uv,2],['color',color,3]])g.setAttribute(key,new T.Float32BufferAttribute(arr,size));
    g.applyMatrix4(mesh.matrixWorld);g.applyMatrix4(rotation);g.computeBoundingBox();bounds.union(g.boundingBox);
    const sig=materialSignature(source);let key=signatures.get(sig);
    if(!key){key='v10-kit-'+materials.size;const m=source.clone();m.color?.setRGB(1,1,1);m.vertexColors=true;if(m.transparent)m.depthWrite=false;m.userData.architectureKit=true;materials.set(key,m);signatures.set(sig,key)}
    parts.push({key,geometry:g});
   }
   const size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
   if(![size.x,size.y,size.z].every(x=>Number.isFinite(x)&&x>0))throw Error('Invalid kit dimensions '+id);
   for(const {geometry:g} of parts){g.translate(-center.x,-bounds.min.y,-center.z);g.scale(1/size.x,1/size.y,1/size.z)}
   assets.set(id,{parts,dimensions:size.toArray(),triangles:spec.parts.reduce((n,p)=>n+p.count,0)});
  }catch(error){for(const p of parts)p.geometry.dispose();console.warn('[Architecture kit fallback]',id,error)}
 }
 return {assets,materials,dispose({materials:disposeMaterials=true}={}){for(const a of assets.values())for(const p of a.parts)p.geometry.dispose();if(disposeMaterials)for(const m of materials.values())m.dispose()}};
}

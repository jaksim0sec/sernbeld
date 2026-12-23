// Arms that rest on the body instead of in the hand. A hwando stays in its
// scabbard at the left hip, a jochong hangs across the back; the hands are free
// to walk, talk and climb. Drawing moves the same weapon into the hand.
//   rest()              on the body; says nothing about where the blade is
//                       in the fight, which hold() may be told right after
//   hold(w,dt,placed)   w: 0 on the body .. 1 in the hand. placed: a frame of
//                       its own, and how far that holds (loading). mouth: the
//                       blade is meant for the scabbard, not merely near it
import {wornAssets} from './eastern-arms.js';
const DEG=Math.PI/180;
const dir=(yaw,pitch)=>[Math.sin(yaw*DEG)*Math.cos(pitch*DEG),Math.sin(pitch*DEG),Math.cos(yaw*DEG)*Math.cos(pitch*DEG)];
// at: metres from the joint, y: along the blade or barrel, z: edge or under side.
export const SCABBARD=Object.freeze({at:[.158,.03,.085],y:dir(166,-24),z:dir(76,8)});
const GUARD=.118,BLADE=.76,BOW=.036/BLADE**2;
// How far the blade is out once the scabbard has slid in the belt to meet the
// guard: the first few centimetres are taken up, then it goes back to its place.
const SLIDE=.085,drawn=d=>{if(d<=SLIDE)return 0;const t=Math.min(1,(d-SLIDE)/.24);return d-SLIDE*(1-t*t*(3-2*t));};
const SLUNG={at:[.17,-.235,-.155],y:dir(-116,52),z:dir(-8,0)};
const POUCH={at:[-.075,-.035,.15],y:[0,1,0],z:[-.1,0,1]};
const templates=new Map();
// Any weapon held in the right hand, lying askew in it as the motion asks: it
// turns about the grip. turn: its rotation in the hand.
export function turnWeapon(T,actor,item,turn){
 const g=item.userData.grip;if(!g)return;
 item.quaternion.copy(turn);item.position.copy(g).sub(new T.Vector3(0,item.userData.handleY/actor.units,0).applyQuaternion(turn));item.updateMatrixWorld(true);
}
export const slung=kind=>kind==='hwando'||kind==='jochong';
export async function createWorn(T,actor,kind,root,load){
 const model=async name=>{
  const url=new URL('../../../assets/models/weapons/'+wornAssets[name],import.meta.url).href;
  if(!templates.has(url)){const p=load(url).then(g=>g.scene);templates.set(url,p);p.catch(()=>templates.delete(url));}
  const o=(await templates.get(url)).clone(true);o.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;}});o.name='worn-'+name;return o;
 };
 const frame=({at,y,z},out=new T.Object3D())=>{
  const Y=new T.Vector3(...y).normalize(),Z=new T.Vector3(...z);Z.addScaledVector(Y,-Z.dot(Y)).normalize();
  out.position.set(...at).divideScalar(actor.units);out.scale.setScalar(1/actor.units);
  out.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(Z,Y,new T.Vector3().crossVectors(Z,Y)));return out;
 };
 const extras=[],put=(o,bone)=>{actor.B[bone].add(o);extras.push(o);return o;};
 const mount={p:root.position.clone(),q:root.quaternion.clone()};
 let sheath=null,rod=null,place;
 if(kind==='hwando'){
  sheath=put(frame(SCABBARD,await model('scabbard')),'pelvis');
  const Y=new T.Vector3(...SCABBARD.y).normalize();
  place=put(frame({...SCABBARD,at:SCABBARD.at.map((v,i)=>v-Y.getComponent(i)*GUARD)}),'pelvis');
 }else{
  place=put(frame(SLUNG),'ribcage');put(frame(POUCH,await model('pouch')),'pelvis');
  rod=await model('ramrod');rod.visible=false;rod.scale.setScalar(1/actor.units);rod.position.copy(root.userData.grip);rod.quaternion.copy(mount.q);actor.B.hand_right.add(rod);extras.push(rod);
 }
 const restP=sheath?.position.clone(),restQ=sheath?.quaternion.clone();
 const a=new T.Vector3(),b=new T.Vector3(),q=new T.Quaternion(),r=new T.Quaternion(),lean=new T.Quaternion(),inverse=new T.Matrix4(),y=new T.Vector3(),mouth=new T.Vector3();
 let near=1,shown=true;
 function hold(w,dt=1/60,placed=null,mouthOpen=true){
  const hand=root.parent;if(!hand)return;
  actor.group.updateMatrixWorld(true);
  // The weapon between its place on the body and its grip in the hand.
  if(w>=1&&!placed){root.position.copy(mount.p);root.quaternion.copy(actor.heldTurn??mount.q);}
  else{
   hand.localToWorld(a.copy(mount.p));hand.getWorldQuaternion(q).multiply(actor.heldTurn??mount.q);
   if(placed){a.lerp(placed.position,placed.weight);q.slerp(placed.quaternion,placed.weight);}
   place.getWorldPosition(b);place.getWorldQuaternion(r);
   b.lerp(a,w);r.slerp(q,w);
   inverse.copy(hand.matrixWorld).invert();root.position.copy(b.applyMatrix4(inverse));root.quaternion.copy(hand.getWorldQuaternion(q).invert().multiply(r));
  }
  root.updateWorldMatrix(true,true);
  if(sheath){
   // The scabbard turns to the blade while the blade is in it or at its mouth.
   sheath.position.copy(restP);sheath.quaternion.copy(restQ);sheath.updateWorldMatrix(true,false);
   sheath.getWorldPosition(mouth);sheath.getWorldQuaternion(r);root.getWorldQuaternion(q);
   y.set(0,1,0).applyQuaternion(q);const s=root.getWorldScale(b).x*GUARD;root.getWorldPosition(a).addScaledVector(y,s);
   const along=b.copy(mouth).sub(a).dot(y),off=b.addScaledVector(y,-along).length(),turn=y.dot(b.set(0,1,0).applyQuaternion(r));
   const within=mouthOpen&&along>-.12&&along<BLADE+.03&&off<.2&&turn>.45;
   if(dt>0)near+=((within?1:0)-near)*(1-Math.exp(-(within?40:14)*dt));else if(mouthOpen&&!within)near=0;
   if(near>.002){
    // Both are bent on the same curve, so a blade part way out fits a scabbard
    // that leans with it; without the lean the edge comes through the side.
    const d=drawn(Math.max(0,Math.min(BLADE,along)));
    if(within){a.addScaledVector(y,d).addScaledVector(b.set(0,0,1).applyQuaternion(q),-BOW*d*d);q.multiply(lean.setFromAxisAngle(b.set(1,0,0),-2*BOW*d));}
    else a.copy(mouth);
    mouth.lerp(a,near);r.slerp(q,within?near:near*.4);
    const pelvis=sheath.parent;pelvis.worldToLocal(sheath.position.copy(mouth));sheath.quaternion.copy(pelvis.getWorldQuaternion(q).invert().multiply(r));
   }
   sheath.updateWorldMatrix(false,true);
  }
 }
 // parts: what moves by itself, for whoever bakes the poses.
 return {hold,parts:[root,sheath].filter(Boolean),rest:()=>hold(0,0),ramrod(on){if(rod)rod.visible=on&&shown;},show(on){shown=on;for(const o of extras)if(o!==rod)o.visible=on;if(!on&&rod)rod.visible=false;},
  dispose(){for(const o of extras)o.removeFromParent();}};
}

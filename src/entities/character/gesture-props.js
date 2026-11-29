import {mountWeapon} from './avatar-motion.js';
import {gesturePalmFrame} from './gesture-retarget.js';

// All resources here are temporary visual-only lab props. No item definitions,
// inventory, collider, hit events, resource costs or world state are registered.
const WOOD=0x936942,DARK=0x5c402c,IRON=0x64717b,PAPER=0xefe4ce;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const CARRY=new Set(['walkBox','pick','put','turnBox']);
const SEATED=new Set(['sit','seatIdle','stand','read','doze']);
const HAMMER=new Set(['hammer','toHammer','fromHammer']);
const MINE=new Set(['mine','toMine','fromMine']);
const deg=Math.PI/180;
const v=(T,x=0,y=0,z=0)=>new T.Vector3(x,y,z);
function box(T,parent,w,h,d,color,x=0,y=0,z=0){
 // Baked face shading keeps these temporary props readable in the lab's
 // existing basic-material path, without adding a renderer dependency.
 const corners=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
 const faces=[[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[0,1,5,4],[3,7,6,2]],shade=[.72,.93,.78,.86,.63,1];
 const pos=[],col=[],base=new T.Color(color);
 for(let i=0;i<6;i++)for(const j of [0,1,2,0,2,3]){
  const p=corners[faces[i][j]];pos.push(p[0]*w/2,p[1]*h/2,p[2]*d/2);col.push(base.r*shade[i],base.g*shade[i],base.b*shade[i]);
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(new Float32Array(pos),3));geo.setAttribute('color',new T.BufferAttribute(new Float32Array(col),3));geo.computeVertexNormals();
 const mat=new T.MeshBasicMaterial({vertexColors:true}),mesh=new T.Mesh(geo,mat);
 mesh.userData.gestureOwnMaterial=true;mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
function group(T,parent){const g=new T.Group();if(parent)parent.add(g);return g;}
function dispose(root){
 root.removeFromParent();root.traverse(o=>{if(o.isMesh){o.geometry.dispose();if(o.userData.gestureOwnMaterial)o.material.dispose();}});
}
function crate(T,parent,w=.5,h=.42,d=.42){
 const g=group(T,parent);box(T,g,w,h,d,WOOD);
 for(const y of [-1,1])for(const z of [-1,1])box(T,g,w+.012,.035,.035,DARK,0,y*(h-.035)/2,z*(d-.035)/2);
 for(const x of [-1,1])for(const z of [-1,1])box(T,g,.035,h,.035,DARK,x*(w-.035)/2,0,z*(d-.035)/2);
 return g;
}
function chair(T,parent){
 const g=group(T,parent);g.position.z=-.23;
 box(T,g,.46,.05,.44,WOOD,0,.505,0);
 for(const x of [-.2,.2])for(const z of [-.19,.19])box(T,g,.045,.48,.045,DARK,x,.24,z);
 for(const x of [-.2,.2])box(T,g,.045,.47,.045,DARK,x,.745,-.2);
 for(const y of [.76,.94])box(T,g,.44,.065,.035,WOOD,0,y,-.2);
 return g;
}
function book(T,parent){
 const g=group(T,parent);
 for(const sign of [-1,1]){
  const half=group(T,g);half.rotation.y=-sign*.22;
  box(T,half,.12,.17,.008,0x6b2f3a,sign*.062,0,-.004);
  box(T,half,.112,.16,.012,PAPER,sign*.058,0,.006);
  for(let i=0;i<7;i++)box(T,half,.08,.002,.001,0x9c8b72,sign*.058,.055-i*.016,.013);
 }
 return g;
}
function gripProp(T,actor,side,build){
 const g=group(T);build(g);g.userData.handleY=0;mountWeapon(T,actor,side,g);actor.B['hand_'+side].add(g);return g;
}
function food(T,parent,kind){
 const g=group(T,parent);
 if(kind==='bread'){
  box(T,g,.13,.085,.095,0xc48b47);box(T,g,.115,.018,.083,0xe6c088,0,.043,0);
 }else if(kind==='mug'){
  box(T,g,.08,.1,.08,0x896545);box(T,g,.065,.008,.065,0x513a26,0,.051,0);
  box(T,g,.032,.012,.022,DARK,.053,.028,0);box(T,g,.012,.065,.022,DARK,.068,0,0);box(T,g,.032,.012,.022,DARK,.053,-.028,0);
 }else{
  box(T,g,.17,.045,.12,0x6b3a2a);box(T,g,.155,.02,.105,PAPER,0,.02,0);
  box(T,g,.07,.02,.075,0xc49455,-.035,.034,0);box(T,g,.052,.02,.075,0x76975a,.04,.034,0);
 }
 return g;
}
// Preview-only symbolic equipment meshes, not usable game items. The real
// sword is reused by the caller; these proxies are deliberately nonfunctional.
function symbol(T,parent,type){
 const g=group(T,parent);
 if(type==='wand'){
  box(T,g,.035,.36,.035,0x685381,0,.13,0);const gem=box(T,g,.09,.09,.09,0x91d6ed,0,.36,0);gem.rotation.z=Math.PI/4;
 }else if(type==='greatsword'){
  box(T,g,.16,.85,.065,0x9dabc5,0,.49,0);box(T,g,.28,.075,.12,0xc4b083,0,.055,0);
 }else if(type==='spear'){
  box(T,g,.035,.95,.035,0x7b668e,0,.22,0);const gem=box(T,g,.12,.15,.08,0x9fb6e0,0,.77,0);gem.rotation.z=Math.PI/4;
 }else if(type==='bow'){
  for(let i=0;i<9;i++){const a=-1.2+2.4*i/8;const piece=box(T,g,.038,.12,.05,0x9d794e,.19*(1-Math.cos(a)),.38*Math.sin(a),0);piece.rotation.z=-a*.55;}
 }
 return g;
}
// Batched, unlit preview glyphs: one mesh per layer rather than one per dash.
// All positions are local to the visual actor; no damage or hit logic.
function glyph(T,parent,color,radius,segments,coverage,width){
 const points=[];
 for(let i=0;i<segments;i++){
  const a=2*Math.PI*i/segments,b=a+coverage*2*Math.PI/segments;
  const inner=radius-width*.5,outer=radius+width*.5;
  const at=(r,t)=>[r*Math.cos(t),0,r*Math.sin(t)];
  const v0=at(inner,a),v1=at(inner,b),v2=at(outer,b),v3=at(outer,a);
  points.push(...v0,...v1,...v2,...v0,...v2,...v3);
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(new Float32Array(points),3));
 const mat=new T.MeshBasicMaterial({color,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide});
 const mesh=new T.Mesh(geo,mat);mesh.userData.gestureOwnMaterial=true;mesh.renderOrder=6;parent.add(mesh);return mesh;
}
function magicGlyph(T,parent,kind,color){
 const root=group(T,parent),outer=glyph(T,root,color,.48,64,.8,.012),inner=glyph(T,root,color,.36,12,.55,.018);
 const accents=glyph(T,root,0xe8efff,.42,8,.24,.035);
 const orbit=group(T,root),motes=[];
 const count=kind==='heal'?8:kind==='ward'?6:5;
 for(let i=0;i<count;i++){
  const o=box(T,orbit,.035,.035,.035,color);o.material.transparent=true;o.material.depthWrite=false;o.material.opacity=0;o.castShadow=false;o.receiveShadow=false;
  motes.push(o);
 }
 root.visible=false;
 return {root,show(time,u,at){
  root.visible=true;root.position.copy(at);
  const envelope=smooth(u/.2)*smooth((1-u)/.32);
  outer.material.opacity=.72*envelope;inner.material.opacity=.5*envelope;accents.material.opacity=.85*envelope;
  outer.rotation.y=time*1.3;inner.rotation.y=-time*1.8;accents.rotation.y=time*.45;
  const growth=kind==='heal'?.85+.7*smooth(u):kind==='ward'?1.25+.35*smooth(u):.45+.85*smooth(u);
  root.scale.setScalar(growth);
  root.rotation.set(kind==='arcane'?Math.PI/2:0,0,0);
  for(let i=0;i<motes.length;i++){
   const a=2*Math.PI*i/motes.length+time*1.8;
   const r=kind==='ward'?.48:kind==='heal'?.33+.12*u:.28+.2*u;
   const y=kind==='heal'?.12+u*.78:kind==='ward'?.12+.35*Math.sin(i*1.7+time):.08+.12*u;
   const o=motes[i];o.position.set(Math.cos(a)*r,y,Math.sin(a)*r);
   o.rotation.set(time*1.5,a,time*1.1);o.material.opacity=.8*envelope;
  }
 },hide(){root.visible=false;}};
}
function family(record){
 const id=record.id.split('.').at(-1),cat=record.category,type=record.weaponTypes[0];
 if(cat==='carry'&&CARRY.has(id))return 'crate';
 if(cat==='life'&&SEATED.has(id))return 'seat';
 if(cat==='life'&&HAMMER.has(id))return 'hammer';
 if(cat==='life'&&MINE.has(id))return 'mine';
 return record.id;
}
export function createGestureProps(T,actor,record,{makeWeapon}={}){
 let id=record.id.split('.').at(-1);
 const cat=record.category,type=record.weaponTypes[0],propFamily=family(record);
 const root=group(T,actor.group);root.name='gesture-preview-props';
 const attached=[];let held=null,seat=null,read=null,fx=null,fixture=null,parcel=null,meal=null,placed=null,fxKind=null;
 const localFrame=side=>{
  const f=gesturePalmFrame(T,actor,side);
  return {p:actor.group.worldToLocal(f.position),n:f.normal.transformDirection(new T.Matrix4().copy(actor.group.matrixWorld).invert()),forward:f.forward.transformDirection(new T.Matrix4().copy(actor.group.matrixWorld).invert())};
 };
 if(type==='sword'){
  const item=makeWeapon?.('apprentice_sword');if(item){mountWeapon(T,actor,'right',item);item.frustumCulled=false;item.castShadow=true;actor.B.hand_right.add(item);attached.push(item);}
 }else if(type&&type!=='none'){
  attached.push(gripProp(T,actor,type==='bow'?'left':'right',p=>symbol(T,p,type)));
 }
 if(cat==='carry'&&CARRY.has(id)){
  held=crate(T,root);fixture=crate(T,root,.72,.55,.62);fixture.position.set(0,.275,.5);fixture.visible=id==='pick'||id==='put';
  placed=v(T,0,.76,.5);held.position.copy(placed);
 }else if(cat==='carry'&&id==='walkParcel'){
  parcel=crate(T,root,.22,.13,.17);
 }
 if(cat==='life'&&SEATED.has(id)){seat=chair(T,root);read=book(T,root);read.visible=id==='read'||id==='doze';}
 if(cat==='life'&&HAMMER.has(id)){
  fixture=group(T,root);fixture.position.z=.63;box(T,fixture,.34,.60,.34,DARK,0,.30,0);box(T,fixture,.46,.12,.22,IRON,0,.66,0);
  attached.push(gripProp(T,actor,'right',p=>{box(T,p,.035,.3,.035,WOOD,0,.10,0);box(T,p,.08,.07,.15,IRON,0,.27,0);}));
  attached.push(gripProp(T,actor,'left',p=>box(T,p,.035,.25,.035,0xbc8659,0,.13,0)));
 }
 if(cat==='life'&&MINE.has(id)){
  fixture=group(T,root);fixture.position.set(0,.22,.75);const ore=box(T,fixture,.5,.4,.38,0x767983);ore.rotation.y=.27;box(T,fixture,.1,.1,.12,0x91bfd6,.11,.16,.08);
  // Abstract work-tool silhouette, visual context only.
  attached.push(gripProp(T,actor,'right',p=>{box(T,p,.035,.55,.035,WOOD,0,.1,0);box(T,p,.13,.08,.23,IRON,0,.35,0);}));
 }
 if(cat==='food')meal=food(T,root,record.prop??id);
 if(cat==='combat'&&record.fieldTags.includes('magic')){
  fxKind=record.fieldTags.includes('healing')?'heal':record.fieldTags.includes('defense')?'ward':'arcane';
  const c=fxKind==='heal'?0x8de6bc:fxKind==='ward'?0x9bd8fd:0xb7a9ff;
  fx=magicGlyph(T,root,fxKind,c);
 }
 let setDown=null,grabFrom=null;
 function change(next){
  if(family(next)!==propFamily)return false;
  const nextId=next.id.split('.').at(-1);
  if(held){
   if(nextId==='pick'){grabFrom=held.position.clone();setDown=null;}
   if(nextId==='put')setDown=null;
   if(fixture)fixture.visible=nextId==='pick'||nextId==='put';
  }
  record=next;id=nextId;
  if(read)read.visible=id==='read'||id==='doze';
  return true;
 }
 function update(time){
  if(!held&&!parcel&&!read?.visible&&!meal&&!fx)return;
  root.updateWorldMatrix(true,true);
  const l=localFrame('left'),r=localFrame('right'),mid=l.p.clone().lerp(r.p,.5);
  if(held){
   if(id==='pick'){const w=smooth((time-.8)/.15);held.position.copy(grabFrom??placed).lerp(mid,w);}
   else if(id==='put'){
    // Preserve the actual release point, rather than teleporting to a fixed
    // coordinate as soon as the placement phase ends.
    if(time<.95)held.position.copy(mid);
    else {if(!setDown){setDown=mid.clone();if(fixture){fixture.position.x=setDown.x;fixture.position.z=setDown.z;const h=Math.max(.08,setDown.y-.21);fixture.scale.y=h/.55;fixture.position.y=h*.5;}}held.position.copy(setDown);}
   }else held.position.copy(mid);
   // Follow the hand-to-hand axis, keeping the crate upright.
   if(id!=='pick'||time>.8){
    const axis=l.p.clone().sub(r.p);if(axis.x*axis.x+axis.z*axis.z>1e-5&&!(id==='put'&&time>=.95))held.rotation.y=Math.atan2(-axis.z,axis.x);
   }
  }
  if(parcel)parcel.position.copy(r.p).add(v(T,0,.075,0));
  if(read?.visible){
   const tilt=id==='doze'?1.3:.95,n=v(T,0,Math.sin(tilt),-Math.cos(tilt)),right=v(T,1,0,0),up=v(T).crossVectors(n,right).normalize();
   read.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right.negate(),up.negate(),n));read.position.copy(mid).addScaledVector(n,.02);
  }
  if(meal){
   if(id==='bento')meal.position.copy(l.p).addScaledVector(l.n,.03);
   else if(id==='bread')meal.position.copy(r.p).addScaledVector(r.n,.045).addScaledVector(r.forward,.03);
   else{
    meal.position.copy(r.p).addScaledVector(r.n,.05);const t=time%record.duration,k=t<.65?0:t<1?(t-.65)/.35:t<1.5?1:t<1.85?1-(t-1.5)/.35:0;
    meal.rotation.set(-60*deg*smooth(k),Math.PI/2,0);
   }
  }
  if(fx){
   const phase=record.referencePhases?.find(p=>p[3]&&time>=p[0]&&time<p[1]);
   if(phase){const u=clamp((time-phase[0])/(phase[1]-phase[0]));
    fx.show(time,u,fxKind==='ward'?v(T,0,.75,0):fxKind==='heal'?v(T,0,.08,0):r.p);
   }else fx.hide();
  }
 }
 return {update,change,dispose(){for(const g of attached)dispose(g);dispose(root);}};
}

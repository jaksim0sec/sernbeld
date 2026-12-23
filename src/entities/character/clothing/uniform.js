// A complete tailored outfit in one mesh: tunic, belt, trousers or skirt, shoes
// and cap. Cut per body by tools/build-officer-uniform.mjs, posed like every other
// garment. A skirt is carried by the legs in the vertex shader.
import {characterToneUniforms} from '../../../render/materials/painterly-standard.js';
import {referenceSkin} from './garment-binding.js';
import {createGarmentPart} from './garment-pose.js';
import {followSkin} from './uniform-fit.js';
const pending=new Map(),pools=new WeakMap();
export function loadUniform(id='officer-v1'){
 if(!pending.has(id))pending.set(id,fetch(new URL('../../../../assets/models/clothing/'+id+'.json.gz',import.meta.url)).then(async r=>{
  if(!r.ok)throw Error('Uniform HTTP '+r.status);
  const data=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json();if(data.version!==2||data.id!==id)throw Error('Unknown uniform');return data;
 }).catch(error=>{pending.delete(id);throw error;}));
 return pending.get(id);
}
const read=(text,Type)=>new Type(Uint8Array.from(atob(text),c=>c.charCodeAt(0)).buffer);
const decoded=new WeakMap();
// The outfit as it was cut, in metres. Shared by everybody who wears it.
export function uniformLevels(asset,body){
 let bodies=decoded.get(asset);if(!bodies)decoded.set(asset,bodies={});
 return bodies[body]??=asset.outfits[body].levels.map(l=>{
  const n=l.vertices,position=Float32Array.from(read(l.position,Int16Array),v=>v*asset.scale),skirt=read(l.mask,Uint8Array),index=read(l.index,Uint32Array);
  // aCut: the height at which a vertex was cut, whatever body it is on now.
  return {position,normal:Float32Array.from(read(l.normal,Int8Array),v=>v/127),color:read(l.color,Uint8Array),joint:read(l.joint,Uint8Array),weight:read(l.weight,Uint8Array),skirt,cut:Float32Array.from(read(l.cut,Int16Array),v=>v*asset.scale),index:n<65536?Uint16Array.from(index):index};
 });
}
let fitted=0;
function acquire(T,actor,asset){
 let pool=pools.get(T);if(!pool)pools.set(T,pool=new Map());
 const key=asset.id+':'+actor.profile.body+':'+(actor.uniformFit?'fit'+fitted++:actor.units);let entry=pool.get(key);
 if(!entry){
  const outfit=asset.outfits[actor.profile.body],boneIds=outfit.bones.map(name=>actor.bones.findIndex(b=>b.name===name));if(boneIds.includes(-1))throw Error('Uniform needs another rig');
  const levels=uniformLevels(asset,actor.profile.body).map(l=>{
   const g=new T.BufferGeometry();
   for(const [name,array,size,normalized] of [['position',actor.uniformFit?l.position.slice():l.position,3,false],['normal',l.normal,3,false],['aColor',l.color,4,true],['aJoint',l.joint,4,false],['aWeight',l.weight,4,true],['aSkirt',l.skirt,1,true],['aCut',l.cut,1,false]])g.setAttribute(name,new T.BufferAttribute(array,size,normalized));
   g.setIndex(new T.BufferAttribute(l.index,1));g.computeBoundingBox();g.computeBoundingSphere();return g;
  });
  const g=levels[0];
  entry={users:0,shared:{boneIds,slots:4,ref:referenceSkin(T,actor),rest:g.attributes.position.array,joints:g.attributes.aJoint.array,skinWeight:Float32Array.from(g.attributes.aWeight.array,v=>v/255),poseLinearBlend:0,geometry:g,parts:new Map([['uniform',g]]),partLods:new Map([['uniform',levels]]),masks:new Map([['uniform',read(outfit.hidden,Uint8Array)]]),firstMasks:new Map(),diagnostics:{id:asset.id}}};
  pool.set(key,entry);
 }
 entry.users++;let released=false;
 return {shared:entry.shared,release(){if(released)return;released=true;if(--entry.users===0){pool.delete(key);for(const g of entry.shared.partLods.get('uniform'))g.dispose();}}};
}
const vertex=skin=>`
${skin}
attribute vec4 aColor;attribute float aSkirt,aCut;
uniform vec3 uLeg[6],uSway;uniform vec4 uSkirt;uniform float uGirth,uBare,uUnder;
varying vec3 vNormal,vRest,vPos;varying vec4 vColor;
// Where a leg crosses the height y, and how thick it is there.
vec3 legAt(vec3 a,vec3 b,vec3 c,float y){
 float u=clamp((a.y-y)/max(.02,a.y-b.y),0.,1.),v=clamp((b.y-y)/max(.02,b.y-c.y),0.,1.);
 vec3 p=y>b.y?mix(a,b,u):mix(b,c,v);return vec3(p.x,mix(.074,.060,y>b.y?u:1.)*uGirth,p.z);
}
// How far out the cloth must be at height y to pass over a joint.
float tent(vec3 joint,float thick,vec2 centre,vec2 d,float y,float top,float own){
 float reach=dot(joint.xz-centre,d)+thick*uGirth;return y<joint.y?reach:mix(own,reach,clamp((top-y)/max(.05,top-joint.y),0.,1.));
}
void main(){
 vec3 transformed,objectNormal;garmentPose(transformed,objectNormal);
 if(aSkirt>.75){
  // The cloth hangs from the waist over knees, shins and ankles like a tent, and
  // what it spends on width it loses in length, so the hem rises with the stride.
  float low=clamp((uSkirt.y-aCut)/(uSkirt.y-uSkirt.x),0.,1.),top=max(uLeg[0].y,uLeg[3].y)+.03,fall=max(.001,top-transformed.y),y=transformed.y,radius=0.;
  vec2 rest=position.xz-uSkirt.zw,d=normalize(rest+vec2(1.e-5,0.)),axis=transformed.xz-rest,centre=mix(axis,(uLeg[1].xz+uLeg[4].xz)*.5,.45*low*low);
  float own=length(rest);
  for(int turn=0;turn<2;turn++){
   float need=0.;
   for(int k=0;k<2;k++){
    vec3 a=uLeg[k*3+1],c=uLeg[k*3+2];
    need=max(need,max(tent(a,.074,centre,d,y,top,own),max(tent(mix(a,c,.5),.066,centre,d,y,top,own),tent(c,.060,centre,d,y,top,own))));
   }
   float h=clamp(.5+.5*(need-own)/.04,0.,1.);radius=mix(own,need,h)+.04*h*(1.-h);
   float out1=min(radius-own,.92*fall);y=top-sqrt(max(fall*fall-out1*out1,.12*fall*fall));
  }
  float on=smoothstep(.16,.42,low);transformed.xz=mix(transformed.xz,centre+d*radius,on);if(fall>.002)transformed.y=mix(transformed.y,y,on);
 }
 bool coat=aSkirt>.25&&aSkirt<.75;
 if(coat&&aCut<1.08){
  // Coat tails are lifted by the thighs in the same way, from the belt down.
  float top=transformed.y+(1.08-aCut),fall=1.08-aCut,y=transformed.y,on=smoothstep(1.08,.97,aCut);
  vec2 centre=(uLeg[0].xz+uLeg[3].xz)*.5,d=transformed.xz-centre;float own=max(length(d),1.e-4),need=0.;d/=own;
  for(int k=0;k<2;k++){vec3 a=uLeg[k*3],b=uLeg[k*3+1];need=max(need,max(tent(mix(a,b,.30),.106*uUnder,centre,d,y,top,own),tent(mix(a,b,.62),.092*uUnder,centre,d,y,top,own)));}
  float h=clamp(.5+.5*(need-own)/.03,0.,1.),radius=mix(own,need,h)+.03*h*(1.-h),out1=min(radius-own,.9*fall);
  transformed.xz=centre+d*mix(own,radius,on);transformed.y=mix(transformed.y,top-sqrt(max(fall*fall-out1*out1,.15*fall*fall)),on);
 }
 // Loose cloth trails the body: skirt most, coat tails a little.
 float loose=aSkirt>.75?clamp((uSkirt.y-aCut)/(uSkirt.y-uSkirt.x),0.,1.):coat?.42*smoothstep(1.06,.84,aCut):0.;
 transformed+=uSway*loose*loose;
 vec4 mv=modelViewMatrix*vec4(transformed,1.);
 vNormal=normalMatrix*objectNormal;vPos=mv.xyz;vRest=position;vColor=aColor;gl_Position=projectionMatrix*mv;
 if(uBare>.5&&aCut>1.515)gl_Position=vec4(2.,2.,2.,1.);
}
`;
const fragment=`
uniform vec3 uCharacterLight;
varying vec3 vNormal,vRest,vPos;varying vec4 vColor;
void main(){
 vec3 V=normalize(-vPos),C=normalize(vNormal);if(dot(C,V)<0.)C=-C;
 vec3 L=normalize(mat3(viewMatrix)*uCharacterLight);float d=dot(C,L),gloss=vColor.a;
 vec3 base=pow(vColor.rgb,vec3(2.2));
 // Thick matt cloth: one calm step into shade and wide gentle turns either side of
 // it, so a rounded panel never breaks into black wedges.
 float lit=.72*smoothstep(-.10,.16,d)+.28*smoothstep(-.55,.75,d);
 vec3 cloth=mix(base*vec3(.50,.53,.60),base,lit)*(1.+.10*smoothstep(.55,.95,d));
 // A soft edge keeps dark cloth readable against dark ground.
 float edge=smoothstep(.60,1.,1.-abs(dot(C,V)));cloth+=base*edge*.26*(.5+.5*lit)*(1.-.5*gloss);
 // Leather and brass answer with a broad low sheen, not a sparkle.
 cloth+=(base*.55+.010)*smoothstep(.78,.98,dot(C,normalize(L+V)))*gloss*(.3+.7*lit);
 gl_FragColor=vec4(cloth,1.);
 #include <colorspace_fragment>
}
`;
export function buildUniform(T,actor,asset){
 const lease=acquire(T,actor,asset),outfit=asset.outfits[actor.profile.body],legs=Array.from({length:6},()=>new T.Vector3()),s=outfit.skirt,sway=new T.Vector3(),speed=new T.Vector3(),drag=new T.Vector3(),hip=new T.Vector3(),last=new T.Vector3();let time=0;
 const part=createGarmentPart(T,actor,lease,'uniform',(pose,skin)=>new T.ShaderMaterial({uniforms:{...pose,...characterToneUniforms(T,actor.painterlyEnvironment),uLeg:{value:legs},uSway:{value:sway},uGirth:{value:outfit.girth??1},uBare:{value:0},uUnder:{value:s?.80:1},uSkirt:{value:new T.Vector4(s?.bottom??0,s?.top??1,s?.centre[0]??0,s?.centre[1]??0)}},vertexShader:vertex(skin),fragmentShader:fragment,side:T.DoubleSide}));
 const {object}=part,update=object.onBeforeRender,inverse=new T.Matrix4(),bones=['thigh_left','shin_left','foot_left','thigh_right','shin_right','foot_right'].map(n=>actor.B[n]);object.name='clothing:'+asset.id;
 // A damped spring in the world, read back in the garment's own frame.
 function swing(){
  const now=performance.now()/1000,dt=now-time;hip.setFromMatrixPosition(actor.B.pelvis.matrixWorld);
  if(dt<=0)return;if(dt>.25||hip.distanceTo(last)>1.5){time=now;last.copy(hip);drag.set(0,0,0);speed.set(0,0,0);return;}
  const h=Math.min(dt,.05),want=last.sub(hip).multiplyScalar(.030/h);want.y=-want.y*.3;if(want.length()>.16)want.setLength(.16);
  speed.addScaledVector(want.sub(drag),h*95).multiplyScalar(Math.exp(-h*11));drag.addScaledVector(speed,h);time=now;last.copy(hip);
 }
 object.onBeforeRender=(...a)=>{swing();inverse.copy(object.matrixWorld).invert();sway.copy(drag).transformDirection(inverse).multiplyScalar(drag.length());bones.forEach((b,i)=>legs[i].setFromMatrixPosition(b.matrixWorld).applyMatrix4(inverse));update(...a);};
 // Moves the outfit onto the wearer's present proportions (tools only).
 function follow({from,to,binds,scale=1,headScale=1,girth=1}){
  const {shared}=lease,ref=referenceSkin(T,actor),levels=uniformLevels(asset,actor.profile.body),u=object.material.uniforms;
  shared.ref.frame.copy(ref.frame);ref.inverseBones.forEach((m,i)=>shared.ref.inverseBones[i].copy(m));
  const f=ref.frame.elements;object.scale.setScalar(1/f[0]);object.position.y=-f[13]/f[0];
  binds.forEach((bind,l)=>{if(!bind)return;const at=shared.partLods.get('uniform')[l].attributes.position;followSkin(bind,levels[l].position,from,to,{scale,headScale},at.array);at.needsUpdate=true;});
  if(s&&binds[1]){const at=shared.partLods.get('uniform')[1].attributes.position.array,{position:old,skirt}=levels[1];let x=0,z=0,n=0;for(let i=0;i<skirt.length;i++)if(skirt[i]>200){x+=at[i*3]-old[i*3];z+=at[i*3+2]-old[i*3+2];n++;}u.uSkirt.value.z=(s.centre[0]??0)+x/n;u.uSkirt.value.w=(s.centre[1]??0)+z/n;}
  u.uGirth.value=scale*girth*(outfit.girth??1);
 }
 object.userData.follow=follow;object.userData.bare=on=>{object.material.uniforms.uBare.value=on?1:0;};
 return {...part,hat:outfit.hat};
}

// Many bodies at once. A real opponent acts out each of its motions a single
// time; the poses go into a texture, its mesh into one light copy, and from
// then on everybody of that kind is one instanced draw. Only for those too far
// away to be told from the real thing.
import {CHARACTER_TONE_GLSL,characterToneUniforms} from '../../../src/render/materials/painterly-standard.js';
import {byKey} from './session.mjs';
// Two copies of the mesh: near enough to tell a face, and far.
const FPS=30,CELLS=[.037,.08],FAR=24;
const idle={fx:0,fz:1,hp:1,hpMax:1,id:0,time:0,remaining:0,stage:0,side:0,age:0,x:0,y:0,z:0,vx:0,vy:0,vz:0,awayX:0,awayZ:-1,lift:0,flung:0,size:1,hold:0,dodge:0,paid:0,nature:0,target:-1,tx:0,ty:0,tz:2,mode:0,team:1,stun:0,surge:0,act:0,tempo:0,answer:0};
const next=()=>new Promise(r=>setTimeout(r));
// Skin, cloth and hair as plain colours: from far away nothing else is left.
function paint(T,mesh){
 const u=mesh.material.uniforms,g=mesh.geometry,c=new T.Color(),name=mesh.name;
 if(name==='studio-body-and-face'){const skin=u.uSkinLight.value;return i=>g.attributes.aSkin.getX(i)>.5?skin:c.setRGB(g.attributes.color.getX(i),g.attributes.color.getY(i),g.attributes.color.getZ(i));}
 if(name==='studio-face')return i=>c.setRGB(g.attributes.color.getX(i),g.attributes.color.getY(i),g.attributes.color.getZ(i));
 if(g.attributes.aCut||g.attributes.aSkirt)return i=>c.setRGB(...[0,1,2].map(k=>g.attributes.aColor.getComponent(i,k)**2.2));
 if(g.attributes.aColor)return i=>c.setRGB(g.attributes.aColor.getX(i),g.attributes.aColor.getY(i),g.attributes.aColor.getZ(i));
 if(mesh.material.vertexColors&&g.attributes.color)return i=>c.setRGB(g.attributes.color.getX(i),g.attributes.color.getY(i),g.attributes.color.getZ(i));
 const one=u?.uColor?.value??u?.uHairBase?.value??u?.uBase?.value??Object.values(u??{}).find(v=>v?.value?.isColor)?.value??(mesh.material.map?new T.Color('#8b6038'):mesh.material.color)??new T.Color('#777');
 return ()=>one;
}
function merge(T,actor,CELL,arm){
 const close=CELL<.05;
 actor.pose({});actor.group.position.set(0,0,0);actor.group.rotation.set(0,0,0);actor.group.updateMatrixWorld(true);
 actor.heldTurn=undefined;arm?.userData.worn?.hold(1,0);actor.group.updateMatrixWorld(true);
 const back=actor.group.matrixWorld.clone().invert(),bones=[...actor.bones,...arm?arm.userData.worn?.parts??[arm]:[]],at=new T.Vector3(),n=new T.Vector3(),m=new T.Matrix4(),nm=new T.Matrix3();
 const body=actor.mesh,bp=body.geometry.attributes,skin=[];
 // Nearest skin tells cloth without joints of its own how to follow.
 const grid=new Map(),key=(x,y,z)=>Math.floor(x/.06)+','+Math.floor(y/.06)+','+Math.floor(z/.06);
 m.multiplyMatrices(back,body.matrixWorld);
 for(let i=0;i<bp.position.count;i++){
  at.fromBufferAttribute(bp.position,i).applyMatrix4(m);const w=[0,1,2,3].map(k=>[bp.skinIndex.getComponent(i,k),bp.skinWeight.getComponent(i,k)]).sort((a,b)=>b[1]-a[1]).slice(0,2);
  const p={x:at.x,y:at.y,z:at.z,w};skin.push(p);const k=key(at.x,at.y,at.z);(grid.get(k)??grid.set(k,[]).get(k)).push(p);
 }
 const follow=(x,y,z)=>{let best=null,least=1e9;for(let r=0,wide=0;r<5&&wide<2;r++,best&&wide++)for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++)for(let c=-r;c<=r;c++){if(Math.max(Math.abs(a),Math.abs(b),Math.abs(c))!==r)continue;for(const p of grid.get(key(x+a*.06,y+b*.06,z+c*.06))??[]){const d=(p.x-x)**2+(p.y-y)**2+(p.z-z)**2+(p.x*x<0?.02:0);if(d<least){least=d;best=p;}}}return best?.w??[[0,1],[0,0]];}; // a trouser leg follows its own leg
 const sleeve=b=>/upper_arm|forearm|hand/.test(bones[b].name),seen=new T.Vector3();
 const palette=(p,m,J,W)=>{
  const votes=new Map();
  for(let i=0;i<p.count;i+=3){if(W.getX(i)<.7)continue;seen.fromBufferAttribute(p,i).applyMatrix4(m);const b=follow(seen.x,seen.y,seen.z)[0][0],j=J.getX(i);let v=votes.get(j);if(!v)votes.set(j,v=new Map());v.set(b,(v.get(b)??0)+1);}
  return new Map([...votes].map(([j,v])=>[j,[...v].sort((a,b)=>b[1]-a[1])[0][0]]));
 };
 const cells=new Map(),out={position:[],normal:[],color:[],bone:[],weight:[]},index=[];
 const trousers=!(actor.profile.body==='female'&&actor.clothing?.getEquipped('top')?.startsWith('uniform.')),leg=v=>{const n=out.position[v*3+1]<.8?bones[out.bone[v*2]].name:'';return !/thigh|shin|foot/.test(n)?0:n.endsWith('left')?1:-1;};
 const worn=!!actor.clothing?.getEquipped('top')||!!actor.uniform;
 actor.group.traverseVisible(mesh=>{
  if(!mesh.isMesh||mesh.name==='studio-face'&&!close)return;const face=mesh.name==='studio-face';
  const g=mesh.geometry,p=g.attributes.position;if(!p||g.drawRange.count===0||g.attributes.aCol)return;
  const tone=paint(T,mesh),part=mesh===body?'b':mesh.name.startsWith('clothing')||g.attributes.aJoint?'c':mesh.id;
  let rigid=-1;if(part===mesh.id)for(let o=mesh.parent;o;o=o.parent){const k=bones.indexOf(o);if(k>=0){rigid=k;break;}}
  m.multiplyMatrices(back,mesh.matrixWorld);nm.getNormalMatrix(m);
  // Cloth that knows its joints keeps them: a sleeve hanging against the hip is
  // still a sleeve. Which bone its palette means is read off the skin beneath.
  const J=part==='c'&&g.attributes.aJoint,W=J&&g.attributes.aWeight,own=J?palette(p,m,J,W):null;
  const joints=i=>[0,1,2,3].map(k=>[own.get(J.getComponent(i,k)),W.getComponent(i,k)]).filter(q=>q[0]!==undefined&&q[1]>0).sort((a,b)=>b[1]-a[1]).slice(0,2);
  const map=new Int32Array(p.count).fill(-1),fine=face?.003:rigid>=actor.bones.length&&arm.userData.worn?.011:mesh.material.vertexColors&&part===mesh.id?CELL*.4:CELL; // thin things keep their shape
  const vertex=i=>{
   if(map[i]>=0)return map[i];
   at.fromBufferAttribute(p,i).applyMatrix4(m);if(face)at.z+=.006;
   let held=own?joints(i):null;if(held&&!held.length)held=null;
   const k=part+(held&&sleeve(held[0][0])?'s:':':')+Math.round(at.x/fine)+','+Math.round(at.y/fine)+','+Math.round(at.z/fine)+(at.y<.86?at.x>0?'l':'r':'');let v=cells.get(k);
   if(v===undefined){
    v=out.position.length/3;cells.set(k,v);
    if(g.attributes.normal)n.fromBufferAttribute(g.attributes.normal,i).applyMatrix3(nm).normalize();else n.set(0,face?.6:1,face?.8:0);
    const c=tone(i),w=rigid>=0?[[rigid,1],[0,0]]:part==='b'?skin[i].w:held?[held[0],held[1]??[0,0]]:follow(at.x,at.y,at.z),sum=w[0][1]+w[1][1]||1;
    out.position.push(at.x,at.y,at.z);out.normal.push(n.x,n.y,n.z);out.color.push(c.r,c.g,c.b);out.bone.push(w[0][0],w[1][0]);out.weight.push(w[0][1]/sum,w[1][1]/sum);
   }
   return map[i]=v;
  };
  // Skin under cloth is never seen.
  const cover=part==='b'&&worn?g.attributes.aClothCover:null,hidden=i=>cover&&cover.getX(i)>.95;
  const idx=g.index,count=idx?idx.count:p.count;
  for(let t=0;t<count;t+=3){
   const [a,b,c]=[0,1,2].map(k=>idx?idx.getX(t+k):t+k);if(hidden(a)&&hidden(b)&&hidden(c))continue;
   const x=vertex(a),y=vertex(b),z=vertex(c);if(x===y||y===z||z===x)continue;
   // Two trouser legs that touch at rest are not one piece of cloth.
   if(trousers&&part==='c'){const [s,t,u]=[x,y,z].map(leg);if(s*t<0||t*u<0||s*u<0)continue;}
   index.push(x,y,z);
  }
 });
 return {...out,index};
}
const VERTEX=`precision highp sampler2D;
 attribute vec3 aTint;attribute vec2 aBone,aWeight;attribute vec4 iAt,iPlay;attribute vec2 iSlope;
 uniform sampler2D uPoses;varying vec3 vColor,vN;varying float vFade;
 mat4 row(float r,float b){int x=int(b)*3,y=int(r);vec4 p=texelFetch(uPoses,ivec2(x,y),0),q=texelFetch(uPoses,ivec2(x+1,y),0),s=texelFetch(uPoses,ivec2(x+2,y),0);return transpose(mat4(p,q,s,vec4(0.,0.,0.,1.)));}
 mat4 pose(float b){mat4 a=row(iPlay.x,b);return iPlay.z>.01?a*(1.-iPlay.z)+row(iPlay.y,b)*iPlay.z:a;}
 void main(){
  mat4 skin=pose(aBone.x)*aWeight.x;if(aWeight.y>.01)skin+=pose(aBone.y)*aWeight.y;
  vec3 p=(skin*vec4(position,1.)).xyz,n=mat3(skin)*normal;float c=cos(iAt.w),s=sin(iAt.w);
  p=vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);
  // Feet and whoever lies there follow the slope; the head stays above them.
  p.y+=clamp(dot(p.xz,iSlope),-.4,.4)*(1.-smoothstep(.15,.95,p.y));p+=iAt.xyz;vN=vec3(n.x*c+n.z*s,n.y,n.z*c-n.x*s);
  vColor=aTint;vFade=iPlay.w;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`;
const FRAGMENT=`varying vec3 vColor,vN;varying float vFade;uniform vec3 uCharacterLight;uniform float uCharacterTone;
 ${CHARACTER_TONE_GLSL}
 void main(){
  if(vFade<.99&&fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453)>vFade)discard;
  float tone=characterToneBand(dot(normalize(gl_FrontFacing?vN:-vN),normalize(uCharacterLight)),uCharacterTone);
  gl_FragColor=vec4(vColor*mix(vec3(.66,.62,.70),vec3(1.),tone),1.);
  #include <colorspace_fragment>
 }`;
// rig: {preview, view, weapon, size, moves} of a real opponent on level ground.
export async function bakeKind(T,{preview,view,weapon,size,moves}){
 // A weapon that moves in the hand, and its scabbard, count as bones of their own.
 const {actor}=preview,arm=preview.equipped.weapon()?.root,bones=[...actor.bones,...arm?arm.userData.worn?.parts??[arm]:[]];actor.setLOD(2);
 const meshes=CELLS.map(c=>merge(T,actor,c,arm)),rest=bones.map(()=>new T.Matrix4()),rows=[],clips={},m=new T.Matrix4();
 actor.pose({});actor.group.updateMatrixWorld(true);actor.heldTurn=undefined;arm?.userData.worn?.hold(1,0);actor.group.updateMatrixWorld(true);
 // Seen from the feet: a bone's move from the resting body, scale included.
 bones.forEach((b,i)=>rest[i].copy(actor.group.matrixWorld).invert().multiply(b.matrixWorld).invert());
 let way=0;
 const shot=()=>{actor.group.updateMatrixWorld(true);const r=new Float32Array(bones.length*12);bones.forEach((b,i)=>{m.multiplyMatrices(b.matrixWorld,rest[i]);const e=m.elements;for(let k=0;k<3;k++)for(let c=0;c<4;c++)r[i*12+k*4+c]=e[c*4+k]-(c===3&&k===2?way:0);});return r;};
 let clock=0;
 const act=(s,v=0,dt=1/60)=>{clock+=dt;way+=v*dt;const q={...idle,size,...s,z:way,tz:way+(s.tz??2)};preview.update([0,0,way,clock*60,0,0,0,v,1,100,0,0,0],dt,null,Math.atan2(q.fx,q.fz));view.draw(q,dt,weapon,{actual:preview.equipped.weapon()?.root,guard:true});};
 const keep=(name,list,loop=false,seconds=list.length/FPS)=>{clips[name]={from:rows.length,count:list.length,loop,seconds};rows.push(...list);};
 for(let k=0;k<70;k++)act({});
 {const list=[];for(let k=0;k<120;k++){act({});if(k%5===0)list.push(shot());}keep('idle',[...list,...list.slice(1,-1).reverse()],true,4);}
 await next();
 for(const [name,speed] of [['walk',1.5],['run',4]]){
  for(let k=0;k<60;k++)act({},speed);
  const all=[];for(let k=0;k<100;k++){act({},speed);all.push(shot());}
  // One cycle: where the pose comes back to itself.
  let best=60,least=1e9;for(let k=22;k<96;k++){let e=0;for(const i of [0,13,26,39])for(let c=0;c<all[0].length;c+=7)e+=(all[k][c]-all[0][c])**2+(all[Math.min(99,k+2)][c]-all[2][c])**2;if(e<least*.98){least=e;best=k;}}
  const list=[];for(let k=0;k<20;k++)list.push(all[Math.round(k*best/20)]);keep(name,list,true,best/60);clips[name].stride=speed*best/60;
  await next();
 }
 for(let k=0;k<20;k++)act({});
 for(const id of moves){
  const f=byKey[id],length=f.record?.duration??f.active.at(-1)[1]+f.timing.recovery,list=[];
  for(let k=0;k<12;k++)act({});
  for(let t=0;t<length;t+=1/60){act({id,time:t,remaining:1,tz:Math.min(3,f.range??2)});if(Math.round(t*60)%2===0)list.push(shot());}
  keep('move'+id,list,false,length);await next();
 }
 for(const [name,stage,length] of [['hit',1,.6],['heavy',2,.95]]){
  for(let k=0;k<16;k++)act({});const list=[];
  for(let t=0;t<length;t+=1/60){act({stage,age:t});if(Math.round(t*60)%2===0)list.push(shot());}
  keep(name,list,false,length);
 }
 {
  // Thrown, or toppling: down, lying, and up again.
  for(const [name,big] of size>=2?[['topple',true]]:[['topple',true],['fly',false]]){
  for(let k=0;k<24;k++)act({});const list=[];let age=.04,lift=big?0:.02,climb=big?0:3.2;
  for(let t=0;t<3.7;t+=1/60){
   if(lift>0||climb>0){climb-=18/60;lift=Math.max(0,lift+climb/60);if(lift<=0){lift=climb=0;age=Math.max(age,.55);}age=Math.min(age+1/60,.36);if(!lift)age=.55;}else age+=1/60;
   if(age>=3.25)break;
   act({stage:3,age,flung:1,lift,vy:climb,vz:lift>0?-3:big&&t<.2?-1.8:0});if(Math.round(t*60)%2===0)list.push(shot());
  }
  keep(name,list,false);clips[name].land=big?.85:.356;await next();
  }
 }
 const h=rows.length,w=bones.length*3,data=new Uint16Array(w*h*4);
 rows.forEach((r,y)=>{for(let k=0;k<r.length;k++)data[y*w*4+k]=T.DataUtils.toHalfFloat(r[k]);});
 const poses=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType);poses.needsUpdate=true;
 const geometries=meshes.map(mesh=>{
  const g=new T.InstancedBufferGeometry();
  for(const [name,list,n] of [['position',mesh.position,3],['normal',mesh.normal,3],['aTint',mesh.color,3],['aBone',mesh.bone,2],['aWeight',mesh.weight,2]])g.setAttribute(name,new T.Float32BufferAttribute(list,n));
  g.setIndex(mesh.index);return g;
 });
 view.clear();
 return {geometries,poses,clips,size,triangles:meshes.map(m=>m.index.length/3),light:characterToneUniforms(T,actor.painterlyEnvironment)};
}
export function createCrowd(T,scene,kind,most=128){
 const material=new T.ShaderMaterial({uniforms:{uPoses:{value:kind.poses},...kind.light},vertexShader:VERTEX,fragmentShader:FRAGMENT,side:T.DoubleSide});
 const levels=kind.geometries.map(source=>{
  const g=source.clone(),at=new T.InstancedBufferAttribute(new Float32Array(most*4),4),play=new T.InstancedBufferAttribute(new Float32Array(most*4),4);
  for(const a of [at,play])a.setUsage(T.DynamicDrawUsage);
  g.setAttribute('iAt',at);g.setAttribute('iPlay',play);const slope=new T.InstancedBufferAttribute(new Float32Array(most*2),2).setUsage(T.DynamicDrawUsage);g.setAttribute('iSlope',slope);g.instanceCount=0;
  const mesh=new T.Mesh(g,material);mesh.name='battle-crowd';mesh.frustumCulled=false;scene.add(mesh);return {g,at,play,slope,mesh,n:0};
 });
 return {kind,begin(){for(const l of levels)l.n=0;},
  add(far,x,y,z,yaw,a,b,mix,fade,sx=0,sz=0){const l=levels[far>FAR?1:0];if(l.n>=most)return;l.at.setXYZW(l.n,x,y,z,yaw);l.slope.setXY(l.n,sx,sz);l.play.setXYZW(l.n++,a,b,mix,fade);},
  end(){for(const l of levels){l.g.instanceCount=l.n;l.mesh.visible=l.n>0;if(l.n)l.at.needsUpdate=l.play.needsUpdate=l.slope.needsUpdate=true;}},
  dispose(){for(const l of levels){l.mesh.removeFromParent();l.g.dispose();}kind.poses.dispose();material.dispose();}};
}
// Which frame of which motion shows this fighter now.
export function playhead(clips,f,memory){
 let clip,t;
 if(f.stage>=3||f.hp<=0){
  // Off the ground at any moment of it: a flight. Otherwise it goes down where it stands.
  if(f.lift>0)memory.flown=true;const flown=memory.flown&&clips.fly;clip=flown?clips.fly:clips.topple;
  t=f.lift>0&&flown?Math.min(memory.air+=memory.dt,clip.land-.03):f.hp<=0?Math.min(clip.land+Math.max(0,f.age-(flown?.55:.85)),clip.land+.8):flown?clip.land+Math.max(0,f.age-.55):f.age-.04;
  if(!flown&&f.hp<=0&&f.age<.85)t=Math.max(0,f.age-.04);
 }
 else{
  memory.air=0;memory.flown=false;
  if(f.stage){clip=clips[f.stage>1?'heavy':'hit'];t=f.age;}
  else if(f.id&&clips['move'+f.id]){clip=clips['move'+f.id];t=f.time;}
  else{
   const v=Math.hypot(f.vx,f.vz),along=(f.vx*f.fx+f.vz*f.fz)<-.2*v?-1:1;
   clip=v<.3&&!f.dodge?clips.idle:v>2.6||f.dodge?clips.run:clips.walk;
   if(clip===clips.idle)t=(memory.beat+=memory.dt);
   else{memory.step+=along*Math.max(v,f.dodge?3:0)*memory.dt/clip.stride;t=memory.step*clip.seconds;}
  }
 }
 const k=t/clip.seconds,frame=clip.loop?(k-Math.floor(k))*clip.count:Math.min(clip.count-1,Math.max(0,k*clip.count));
 return {clip,row:clip.from+Math.min(clip.count-1,Math.floor(frame))};
}

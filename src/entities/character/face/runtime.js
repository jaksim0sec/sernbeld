// The living face of a studio character: one extra mesh on the head bone.
// Blinks, looks around, speaks and changes expression by itself; games only say
// what the character feels or looks at. Work happens for faces close enough to
// be read, two per frame, whatever the number of characters.
import {createFaceState,EXPR,TUNE,EYE_COUNTS as N,full} from './expression.js';
import {buildFields,controls} from '../studio-geometry.js';
import {FACE_KEYS,DEFAULT_FACE_WEIGHTS,DEFAULT_FEATURE_ADJUSTMENTS,BODY_FEATURES,featureAdjustmentKey} from '../appearance.js';
// The reduced skin cuts corners and would cover the eyes and mouth. Features are
// drawn this much nearer along the line of sight, which does not move them on screen.
const LIFT=[.0008,.0025,.006];
const FRAME_LIMIT=1,LIVE=13,HEAD=[0,.362,.0138],HEIGHT=1428,UNIT=32*HEIGHT;
//            layer, sides, columns, rows, then column/row steps per detail level
const LAYERS=[['s',2,66,8,[1,3,9],[1,3,7]],['i',2,65,13,[1,4,8],[2,6,12]],['h',2,25,4,[1,4,8],[1,3,3]],['l',2,66,4,[1,3,8],[1,3,3]],['c',2,37,3,[1,4,12],[1,2,2]],['b',2,101,9,[2,5,10],[2,4,8]],
 ['o',1,101,9,[2,5,10],[2,4,8]],['v',1,101,9,[2,5,10],[4,8,8]],['t',1,101,2,[2,5,10],[1,1,1]],['w',1,101,2,[2,5,10],[1,1,1]]];
const steps=(n,by)=>{const o=[];for(let i=0;i<n-1;i+=by)o.push(i);o.push(n-1);return o;};
const START={};let COUNT=0;for(const [k,sides,c,r] of LAYERS){START[k]=COUNT;COUNT+=sides*c*r;}
const INDEX=[0,1,2].map(level=>{
 const o=[];
 for(const [k,sides,c,r,cs,rs] of LAYERS)for(let e=0;e<sides;e++){const C=steps(c,cs[level]),R=steps(r,rs[level]),at=(i,j)=>START[k]+e*c*r+i*r+j;
  for(let i=0;i<C.length-1;i++)for(let j=0;j<R.length-1;j++){const a=at(C[i],R[j]),b=at(C[i+1],R[j]),d=at(C[i],R[j+1]),f=at(C[i+1],R[j+1]);o.push(a,b,d,d,b,f);}}
 return Uint16Array.from(o);
});
const linear=hex=>[1,3,5].map(i=>{const v=parseInt(hex.slice(i,i+2),16)/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
// Face editing moves the features with the skin. Its fields are sampled once on
// a grid over the face; each character then only mixes them by its own values.
const NX=33,NY=41,X0=-.062,Y0=.318,DX=.124/(NX-1),DY=.155/(NY-1),grids=new WeakMap();
function warpFor(library,data,profile,strength){
 const {scale,anchors}=data.face,k=data.shape?.head??1,size=scale.map(v=>v/UNIT/k),offset=data.headOffset.map((v,i)=>HEAD[i]+(v/HEIGHT-HEAD[i])/k);
 let fields=grids.get(library);
 if(!fields){
  const p=new Float32Array(NX*NY*3);
  for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){const x=X0+i*DX,y=Y0+j*DY,z=y>.402?library.surf(x,y):library.surfM(x,y),o=(j*NX+i)*3;p[o]=(x-offset[0])/size[0];p[o+1]=(y-offset[1])/size[1];p[o+2]=(z-offset[2])/size[2];}
  grids.set(library,fields=buildFields(p,anchors));
 }
 const move=new Float32Array(NX*NY*3);let any=0;
 fields.forEach((field,q)=>{const a=(profile.values[q]*strength-DEFAULT_FACE_WEIGHTS[FACE_KEYS[q]])*controls[q].limit;if(Math.abs(a)<1e-6)return;any=1;for(let i=0;i<move.length;i++)move[i]+=field[i]*a*size[i%3];});
 return (p,o)=>{
  let x=p[o],y=p[o+1],z=p[o+2];
  if(any){const u=Math.min(NX-1.001,Math.max(0,(x-X0)/DX)),v=Math.min(NY-1.001,Math.max(0,(y-Y0)/DY)),i=u|0,j=v|0,a=u-i,b=v-j,g=(j*NX+i)*3,h=g+NX*3,m=k=>(move[g+k]*(1-a)+move[g+3+k]*a)*(1-b)+(move[h+k]*(1-a)+move[h+3+k]*a)*b;x+=m(0);y+=m(1);z+=m(2);}
  p[o]=HEAD[0]+(x-HEAD[0])*k;p[o+1]=HEAD[1]+(y-HEAD[1])*k;p[o+2]=HEAD[2]+(z-HEAD[2])*k;
 };
}
// A character's own size and place of eyes, brows and mouth, kept through every
// expression. Offsets use the profile's units; features slide over the skin.
const GROUPS=[['eye',['s','i','h','l','c'],2],['brow',['b'],2],['mouth',['o','v','t','w'],1]],SIZE={};for(const [k,sides,c,r] of LAYERS)SIZE[k]=c*r;
function placement(library,data,profile){
 const size=data.face.scale.map(v=>v/UNIT/(data.shape?.head??1)),jobs=[];
 for(const [kind,layers,sides] of GROUPS){
  const key=featureAdjustmentKey(kind,profile[kind]),own=profile.featureAdjustments?.[key]??{},usual=BODY_FEATURES[profile.body]?.[kind]??{};if(!Object.keys(own).length&&!Object.keys(usual).length)continue;
  const base=DEFAULT_FEATURE_ADJUSTMENTS[key]??{},by=k=>k in own?own[k]/(base[k]??1):usual[k]??1,off=k=>k in own?own[k]-(base[k]??0):usual[k]??0;
  jobs.push({layers,sides,sx:by('scaleX'),sy:by('scaleY'),ox:off('offsetX')*size[0],oy:off('offsetY')*size[1],oz:off('offsetZ')*size[2],centre:null});
 }
 return (p,below)=>{
  for(const j of jobs){
   if(!j.centre){j.centre=[];const first=j.layers[0],n=SIZE[first];for(let e=0;e<j.sides;e++){let x0=9,x1=-9,y0=9,y1=-9;for(let i=0;i<n;i++){const o=(START[first]+e*n+i)*3;x0=Math.min(x0,p[o]);x1=Math.max(x1,p[o]);y0=Math.min(y0,p[o+1]);y1=Math.max(y1,p[o+1]);}j.centre.push([(x0+x1)/2,(y0+y1)/2]);}}
   for(const k of j.layers)if(START[k]*3<below)for(let e=0;e<j.sides;e++){const [cx,cy]=j.centre[e],n=SIZE[k],side=j.sides===1?0:Math.sign(cx);
    for(let i=0;i<n;i++){const o=(START[k]+e*n+i)*3,x=p[o],y=p[o+1],X=cx+(x-cx)*j.sx+side*j.ox,Y=cy+(y-cy)*j.sy+j.oy;p[o]=X;p[o+1]=Y;p[o+2]+=library.surfM(X,Y)-library.surfM(x,y)+j.oz;}}
  }
 };
}
// Whoever has waited longest is redrawn first, so no face stays half blinked.
let frame=-1,spent=0,oldest=0,waiting=0;
export function attachStudioFace(T,actor,library,{profile,data,palette,strength,setBlush}){
 const skin=linear(palette.light),ink=linear('#8C6D64'),tint=linear(profile.iris).map((v,i)=>v/linear('#775e64')[i]);
 const state=createFaceState(library,{
  char:{eye:profile.eye.replace('reference-',''),brow:profile.brow,mouth:profile.mouth},
  iris:library.F.iris.map(c=>c.map((v,i)=>Math.min(1,v*tint[i]))),crease:skin.map((v,i)=>v*.78+ink[i]*.22)});
 const warp=warpFor(library,data,profile,strength),place=placement(library,data,profile),geometry=new T.BufferGeometry(),position=new T.BufferAttribute(new Float32Array(COUNT*3),3).setUsage(T.DynamicDrawUsage),color=new T.BufferAttribute(new Float32Array(COUNT*3),3).setUsage(T.DynamicDrawUsage);
 geometry.setAttribute('position',position);geometry.setAttribute('color',color);
 const levels=INDEX.map(a=>new T.BufferAttribute(a,1));geometry.setIndex(levels[2]);
 const material=new T.ShaderMaterial({side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,uniforms:{uLift:{value:LIFT[0]}},
  vertexShader:'attribute vec3 color;varying vec3 vColor;uniform float uLift;void main(){vColor=color;vec4 view=modelViewMatrix*vec4(position,1.);view.xyz*=1.-uLift/max(.05,length(view.xyz));gl_Position=projectionMatrix*view;}',
  fragmentShader:'varying vec3 vColor;void main(){gl_FragColor=vec4(vColor,1.);\n#include <colorspace_fragment>\n}'});
 const mesh=new T.Mesh(geometry,material);mesh.name='studio-face';mesh.frustumCulled=false;
 const pivot=data.bones.find(b=>b.id==='head').pivot;mesh.position.set(-pivot[0]/HEIGHT,-pivot[1]/HEIGHT,-pivot[2]/HEIGHT);actor.B.head.add(mesh);
 const EYES=START.c*3; // the first four layers
 function write(gx,gy,blink,eyesOnly){
  state.update(gx,gy,blink,eyesOnly);
  const n=eyesOnly?EYES:position.array.length;
  for(const [k] of LAYERS){if(START[k]*3>=n)break;position.array.set(state.L[k].p,START[k]*3);color.array.set(state.L[k].c,START[k]*3);}
  place(position.array,n);
  for(let o=0;o<n;o+=3)warp(position.array,o);
  // Eyes come first in the buffer: a glance or a blink sends that part alone.
  if(!eyesOnly){sent=frame;for(const a of [position,color])a.clearUpdateRanges();}
  else if(sent!==frame)for(const a of [position,color]){a.clearUpdateRanges();a.addUpdateRange(0,n);}
  position.needsUpdate=color.needsUpdate=true;
 }
 const rand=(a,b)=>a+Math.random()*(b-a);
 let last=0,mood='기본',until=Infinity,after='기본',talking=false,speech=0,target=null,gx=0,gy=0,tx=0,ty=0,look=0,blinkAt=0,blink=0,closing=-1,waited=0,dirty=false,whole=true,shown='';
 let sent=-1,drawn=0;
 write(0,0,0);
 const eye=new T.Vector3(),q=new T.Quaternion();
 function apply(name){if(name===shown||!EXPR[name])return;shown=name;state.express(full(EXPR[name]));dirty=true;}
 // The head follows what the eyes are on; the eyes only add the rest. Added once
 // to a finished pose, so motions keep their own head movement underneath.
 const neck=actor.B.neck,head=actor.B.head,bend=new T.Quaternion(),angle=new T.Euler(0,0,0,'YXZ'),RAD=Math.PI/180,held={yaw:0,pitch:0,h0:0,h1:0,n:0};
 function turn(dt,weight=1){
  let yaw=0,pitch=0;
  if(target&&weight){
   head.updateWorldMatrix(true,false);head.getWorldQuaternion(q).invert();
   const to=target.clone().sub(head.getWorldPosition(eye)).applyQuaternion(q),y=Math.atan2(to.x,to.z),p=Math.atan2(to.y,Math.hypot(to.x,to.z));
   if(Math.abs(y)<1.9){yaw=Math.max(-.95,Math.min(.95,y));pitch=Math.max(-.4,Math.min(.35,p));}
  }
  const k=1-Math.exp(-dt*6),e=EXPR[mood];
  held.yaw+=(yaw*weight-held.yaw)*k;held.pitch+=(pitch*weight-held.pitch)*k;
  for(const key of ['h0','h1','n'])held[key]+=((e[key]??0)*weight-held[key])*k;
  // Positive h1 lowers the head, as its control is named.
  const x=-held.pitch,y=held.yaw,tilt=held.n*RAD,nod=held.h1*1.5*RAD;
  if(Math.abs(x)+Math.abs(y)+Math.abs(tilt)+Math.abs(nod)+Math.abs(held.h0)<1e-4)return;
  neck.quaternion.multiply(bend.setFromEuler(angle.set(x*.35+nod*.3,y*.35,tilt)));
  head.quaternion.multiply(bend.setFromEuler(angle.set(x*.6+nod*.7,y*.6+held.h0*RAD,0)));
 }
 function tick(camera,number){
  const now=performance.now()/1000,dt=Math.min(.1,last?now-last:.016);
  mesh.getWorldPosition(eye);const far=camera?eye.distanceTo(camera.position):0,level=far<2.6?0:far<7?1:2;
  if(geometry.index!==levels[level])geometry.setIndex(levels[level]);
  if(far>LIVE&&shown===mood)return;
  if(number!==frame){frame=number;spent=0;oldest=waiting;waiting=0;}
  if(!last){look=now+rand(0,2);blinkAt=now+rand(.6,5);}
  last=now;
  if(now>until){mood=after;until=Infinity;}
  if(!talking)apply(mood);
  else if(now>speech){const m=['parted','small','parted','surprised','*','smile'];speech=now+rand(.08,.19);state.set({mouth:(v=>v==='*'?state.char.mouth:v)(m[Math.floor(Math.random()*m.length)])});state.Q.mw=.85;state.Q.mh=rand(.5,.85);shown='';dirty=true;}
  if(target){mesh.getWorldQuaternion(q).invert();eye.set(0,.0,0);const to=target.clone().sub(actor.B.head.getWorldPosition(eye)).applyQuaternion(q),yaw=Math.atan2(to.x,to.z),pitch=Math.atan2(to.y-.08,Math.hypot(to.x,to.z)),seen=Math.abs(yaw)<1.4;tx=seen?Math.max(-1,Math.min(1,yaw/.62)):0;ty=seen?Math.max(-.6,Math.min(.6,pitch/.5)):0;}
  else if(now>look){const away=Math.random()<.5;tx=away?rand(-.45,.45):0;ty=away?rand(-.25,.18):0;look=now+rand(.8,3.2);}
  if(now>blinkAt&&closing<0){closing=0;blinkAt=now+rand(2.2,5.4);}
  if(closing>=0){closing+=dt;const u=closing/.2;blink=u>=1?0:u<.4?u/.4:1-(u-.4)/.6;if(u>=1)closing=-1;dirty=true;}
  if(Math.abs(tx-gx)+Math.abs(ty-gy)>.004){const e=1-Math.exp(-dt*24);gx+=(tx-gx)*e;gy+=(ty-gy)*e;dirty=true;}
  if(state.step(dt))dirty=whole=true;
  // A face a few steps away is a few pixels wide; it need not move at full rate.
  if(!dirty||now-drawn<(far<2.6?0:far<5?.03:.08))return;
  if(spent>=FRAME_LIMIT||waited<oldest){waiting=Math.max(waiting,++waited);return;}
  dirty=false;waited=0;spent++;drawn=now;write(gx,gy,blink,!whole);whole=false;setBlush?.(state.P.blush);
 }
 return {mesh,state,tick,turn,
  // seconds: how long before returning to what the character felt before
  express(name,seconds=0){if(!EXPR[name])throw Error('Unknown expression '+name);if(seconds){if(until===Infinity)after=mood;until=performance.now()/1000+seconds;}else{until=Infinity;}mood=name;},
  get expression(){return mood;},
  talk(on){if(talking===!!on)return;talking=!!on;shown='';dirty=true;},
  lookAt(point){target=point;},
  // Which reduced skin lies underneath.
  set skinLevel(level){material.uniforms.uLift.value=LIFT[level]??LIFT[2];},
  set visible(on){mesh.visible=on;},
  dispose(){mesh.removeFromParent();geometry.dispose();material.dispose();}};
}

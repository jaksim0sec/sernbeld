// The shared body: one mesh and one 47-bone rig for everybody. A body is only a
// set of values. It is laid over the studio-v1 topology, so face editing, hair,
// clothing, LOD lists and every motion keep working on it unchanged.
// Bone rest positions go through the same shape function as the skin.
import {openFaceLibrary} from './face/expression.js';
const ss=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);},bell=(y,c,up,dn)=>{const t=(y-c)/(y>c?up:dn);return Math.exp(-t*t);};
const lut=(P,y)=>{if(y>=P[0][0])return P[0].slice(1);for(let i=1;i<P.length;i++)if(y>=P[i][0]){const a=P[i-1],b=P[i],t=(y-b[0])/(a[0]-b[0]);return b.slice(1).map((v,k)=>v+(a[k+1]-v)*t);}return P[P.length-1].slice(1);};
export const SHAPE={ // key: label, min, max, group
 leg:['다리 길이',.7,1.4,'길이'],trunk:['몸통 길이',.8,1.3,'길이'],reach:['팔 길이',.8,1.3,'길이'],nape:['목 길이',.4,2,'길이'],
 shoulder:['어깨 너비',.85,1.35,'상체'],torso:['몸통 너비',.85,1.35,'상체'],depth:['몸통 두께',.85,1.3,'상체'],waist:['허리 너비',.85,1.6,'상체'],
 neck:['목 굵기',.8,1.7,'상체'],trap:['승모',0,1.5,'상체'],head:['머리 크기',.85,1.1,'상체'],
 sline:['S라인',0,1.2,'골반'],glute:['엉덩이 볼륨',0,1.2,'골반'],hip:['골반 너비',.75,1.1,'골반'],
 arm:['위팔 두께',.8,1.6,'팔·다리'],fore:['아래팔 두께',.8,1.6,'팔·다리'],hand:['손 크기',.85,1.3,'팔·다리'],thigh:['허벅지 두께',.75,1.3,'팔·다리'],calf:['종아리 두께',.8,1.4,'팔·다리']};
const base=Object.fromEntries(Object.keys(SHAPE).map(k=>[k,k==='trap'?0:1]));
export const PRESET={female:{...base},male:{...base,shoulder:1.05,torso:1.01,depth:1.03,waist:1.32,neck:1,trap:.41,head:1.02,sline:1.15,glute:0,hip:.91,arm:1.27,fore:1.32,hand:1.04,thigh:1.3,calf:1.14}};
const ARM=[[.312,.0672,.0102],[.28,.0702,.0108],[.24,.0738,.0116],[.20,.0793,.0122],[.17,.0822,.0128],[.135,.0921,.0166],[.105,.0995,.0202],[.075,.1075,.0251],[.045,.1150,.0285]],
 MID=[[.33,.012],[.30,.013],[.25,.027],[.20,.034],[.16,.038],[.12,.032],[.09,.023],[.05,.016],[-.6,.016]],
 LEG=[[.03,.0455,.017],[-.16,.0325,.0145],[-.30,.0290,.006],[-.43,.0262,-.0045]];
const WR=[.1123,.0523,.0271],HP=[0,.362,.0138];
// Lengths. The head stays where it is and the body below it moves, so the face
// and hair never notice. Each part stretches between two heights with soft ends.
const over=(u,e)=>(u+Math.sqrt(u*u+e*e))/2,band=(y,a,b,e)=>over(b-y,e)-over(a-y,e);
const drop=(y,S)=>-(S.nape-1)*band(y,.312,.337,.004)-(S.trunk-1)*band(y,.075,.300,.012)-(S.leg-1)*band(y,-.415,.050,.012);
const SHOULDER=.2895,elongated=S=>S.leg!==1||S.trunk!==1||S.reach!==1||S.nape!==1;
// p: rest positions, w: arm weight 0..1 (optional), code: 1 forearm 2 hand 3 leg (optional), hd: head mask (optional or constant 1)
export function deform(p,S,{w,code,hd,all}={},out=new Float32Array(p.length)){
 const rib=S.torso-1,wst=S.waist-1,hp=S.hip-1,D=(S.shoulder-1)*.088+rib*.050+Math.max(0,S.arm-1)*.011,long=elongated(S),armDrop=long?drop(SHOULDER,S):0,top=lut(ARM,SHOULDER);
 for(let i=0,v=0;i<p.length;i+=3,v++){
  const x=p[i],y=p[i+1],z=p[i+2],sg=x<0?-1:1,X=Math.abs(x),c=code?code[v]:0,H=all?1:hd?hd[v]/255:0;let dx=0,dy=0,dz=0;
  if(H>.5){const k=S.head-1;dx=x*k;dy=(y-HP[1])*k;dz=(z-HP[2])*k;}
  else{
   const a=c===1||c===2?1:w?w[v]/255:0;let tx=0,ty=0,tz=0;
   if(a<1){
    const sh=ss(.268,.300,y),lat=ss(.175,.262,y)*(1-sh)*.62,kr=bell(y,.255,.06,.050)*(1-sh),kw=bell(y,.172,.050,.034),kh=y>.075?bell(y,.075,.060,1):ss(-.20,-.02,y);
    tx=X*(rib*kr+wst*kw+hp*kh)+D*ss(.008,.060,X)*sh+D*lat*ss(.0,.056,X);
    const km=ss(-.06,.06,y)*(1-ss(.285,.325,y)); // sagittal: thickness, S curve, glutes
    const m=lut(MID,y)[0];tz+=(z-m)*(S.depth-1)*ss(.03,.12,y)*(1-ss(.29,.33,y));
    tz-=(m-(.0165+.0045*ss(.05,.2,y)))*(1-S.sline)*km;
    if(z<.02&&y<.19&&y>-.13){ // press the glutes onto a rounded back section, not onto a plane
     const f0=-.0225+.0165*ss(.055,.175,y)+.003*ss(.0,-.08,y),r=Math.sqrt(Math.max(0,1-(X/.094)**2)),f=.018-(.018-f0)*Math.pow(r,.8),e=Math.max(0,f-z+.003),k=ss(.19,.13,y)*ss(-.13,-.07,y);tz+=(1-S.glute)*k*e*e/(e+.006);}
    if(y<.05){const [cx,cz]=lut(LEG,y),up=1-ss(-.07,.03,y),kn=ss(-.20,-.13,y),k=(S.thigh-1)*kn+(S.calf-1)*(1-kn)*ss(-.43,-.36,y),in_=X<cx?Math.min(1,.35+(X/cx)*.2):1;
     tx+=(X-cx)*k*up*in_;tz+=(z-cz)*k*up;}
    if(y>.300){const n=ss(.296,.340,y)*(1-ss(.354,.377,y)),r=1-ss(.022,.052,X);tx+=X*(S.neck-1)*n*r;tz+=(z-.0125)*(S.neck-1)*n*r;}
    if(S.trap&&y>.29){const q=((X-.031)/.020)**2+((y-.319)/.017)**2;if(q<4)ty+=.0085*S.trap*Math.exp(-q)*ss(.045,.015,z);}
   }
   if(long)ty+=drop(y,S);
   if(a>0){
    let ax,ay=0,az;
    if(c===2){const k=S.hand-1;ax=D+(X-WR[0])*k;ay=(y-WR[1])*k;az=(z-WR[2])*k;}
    else{const [cx,cz]=lut(ARM,Math.min(y,.2895)),u=ss(.125,.20,y),wr=ss(.050,.085,y),k=((S.arm-1)*u+(S.fore-1)*(1-u))*wr+(S.hand-1)*(1-wr);ax=D+(X-cx)*k;az=(z-cz)*k;if(y>.2895)ay=(y-.2895)*k*.55;}
    if(long){const h=c===2?WR[1]:Math.max(WR[1],Math.min(y,SHOULDER)),[cx,cz]=lut(ARM,h),q=S.reach-1;ax+=(cx-top[0])*q;ay+=(h-SHOULDER)*q+armDrop;az+=(cz-top[1])*q;}
    tx+=(ax-tx)*a;ty+=(ay-ty)*a;tz+=(az-tz)*a;
   }
   dx=sg*tx;dy=ty;dz=tz;
  }
  out[i]=x+dx;out[i+1]=y+dy;out[i+2]=z+dz;
 }
 return out;
}

// The proportions everybody has in the game, set by the owner on 2026-12-23, and
// how tall a body stands in metres. The rig itself is always 1.76 m; the actor's
// group carries the difference.
export const BODY_SHAPE=Object.freeze({
 female:{...PRESET.female,thigh:.99,head:.91,nape:1.03,trap:.13,trunk:.94,bust:1},
 male:{...PRESET.male,shoulder:1,torso:.93,neck:1.1,trap:.66,sline:1.2,head:.87,nape:1.14,trunk:.94,leg:1.02,reach:1.22,hand:1.11,calf:1.31,hip:.77,waist:.85,depth:.99,bust:0}});
export const BODY_HEIGHT=Object.freeze({female:1.76,male:1.84});
const UNIT=32*1428,HAND=/hand|thumb|index|middle|ring|pinky|little/;
async function unpack(text,Type){
 const bytes=Uint8Array.from(atob(text),c=>c.charCodeAt(0));
 return new Type(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
export async function decodeSharedBody(asset){
 if(asset?.version!==1)throw Error('Unknown shared body asset');
 const {torso,limbs,chest}=asset,get=async(o,types)=>Object.fromEntries(await Promise.all(Object.entries(types).map(async([k,Type])=>[k,await unpack(o[k],Type)])));
 const [t,l,c]=await Promise.all([get(torso,{p:Float32Array,p0:Float32Array,w:Uint8Array,h:Uint8Array,j:Uint8Array,g:Uint8Array}),get(limbs,{p:Float32Array,k:Uint8Array}),
  get(chest,{v:Uint32Array,d:Float32Array})]);
 return {torso:t,limbs:l,chest:c,face:await openFaceLibrary(asset.face,unpack)};
}
const local=(text,Type)=>new Type(Uint8Array.from(atob(text),c=>c.charCodeAt(0)).buffer);
// The asset stores each part's vertices in ascending source order.
function sourceOrder(data){
 const index=local(data.f,data.indexType==='Uint32Array'?Uint32Array:Uint16Array),order=[];
 for(const part of data.parts)order.push(...[...new Set(index.subarray(part.start,part.start+part.count))].sort((a,b)=>a-b));
 return {index,order};
}
function record(source,shared,shape,height){
 const old=source.bodies.female,{index,order}=sourceOrder(old),{torso,limbs,chest}=shared,nt=torso.p.length/3,nl=limbs.p.length/3;
 if(order.length!==nt+nl)throw Error('Shared body does not match the studio topology');
 const base=local(old.p,Int16Array),fitted=local(old.face.fitted,Float32Array),count=old.face.start+fitted.length/3;
 const position=new Float32Array(count*3);position.set(base);position.set(fitted,old.face.start*3);
 // Neutral-face torso in the asset's order: source surface + the redesign.
 const p=new Float32Array(nt*3),q=torso.p.slice();
 chest.v.forEach((v,i)=>{for(let k=0;k<3;k++)q[v*3+k]+=chest.d[i*3+k]*shape.bust;});
 const changed=new Uint8Array(count);
 for(let v=0;v<nt;v++)for(let k=0;k<3;k++){const d=q[v*3+k]-torso.p0[v*3+k];p[v*3+k]=position[order[v]*3+k]/UNIT+d;if(Math.abs(d)>1e-7)changed[order[v]]=1;}
 const same=Object.keys(SHAPE).every(k=>shape[k]===PRESET.female[k]);
 const body=deform(p,shape,{w:torso.w,hd:torso.h}),limb=deform(limbs.p,shape,{code:limbs.k});
 for(let v=0;v<nt;v++){for(let k=0;k<3;k++)position[order[v]*3+k]=body[v*3+k]*UNIT;if(!same&&torso.h[v]<128)changed[order[v]]=1;}
 for(let v=0;v<nl;v++){for(let k=0;k<3;k++)position[order[nt+v]*3+k]=limb[v*3+k]*UNIT;if(!same)changed[order[nt+v]]=1;}
 // Authored normals stay wherever the surface did.
 const normal=local(old.n,Int8Array).slice(),sum=new Float64Array(count*3),touch=changed.slice();
 for(let i=0;i<index.length;i+=3)if(changed[index[i]]||changed[index[i+1]]||changed[index[i+2]])for(let k=0;k<3;k++)touch[index[i+k]]=1;
 for(let i=0;i<index.length;i+=3){
  const [a,b,c]=[index[i]*3,index[i+1]*3,index[i+2]*3];if(!touch[a/3]&&!touch[b/3]&&!touch[c/3])continue;
  const u=[0,1,2].map(k=>position[b+k]-position[a+k]),v=[0,1,2].map(k=>position[c+k]-position[a+k]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  for(const o of [a,b,c])for(let k=0;k<3;k++)sum[o+k]+=n[k];
 }
 for(let i=0;i<count;i++)if(touch[i]){const o=i*3,l=Math.hypot(sum[o],sum[o+1],sum[o+2]);if(l)for(let k=0;k<3;k++)normal[o+k]=Math.round(127*sum[o+k]/l);}
 const codes=Uint8Array.from(old.bones,b=>/upper_arm|forearm/.test(b.id)?1:HAND.test(b.id)?2:0);
 const joints=deform(Float32Array.from(old.bones.flatMap(b=>b.pivot.map(v=>v/1428))),shape,{code:codes});
 // Eyes, brows, mouth and hair sit on the head, which only changes in size.
 const head=v=>v.map((x,k)=>HP[k]*1428+(x-HP[k]*1428)*shape.head);
 return {...old,p:position.subarray(0,base.length),n:normal,bones:old.bones.map((b,i)=>({...b,pivot:[0,1,2].map(k=>joints[i*3+k]*1428)})),
  headOffset:head(old.headOffset),face:{...old.face,fitted:position.slice(base.length),scale:old.face.scale.map(v=>v*shape.head)},shape,height};
}
// What deform() needs to know about each source vertex, for changing a shape live.
function shapeMasks(source,shared){
 const {order}=sourceOrder(source.bodies.female),{torso,limbs}=shared,n=1+order.reduce((a,b)=>Math.max(a,b),0),w=new Uint8Array(n),hd=new Uint8Array(n),code=new Uint8Array(n),nt=torso.p.length/3;
 order.forEach((v,i)=>{if(i<nt){w[v]=torso.w[i];hd[v]=torso.h[i];}else code[v]=limbs.k[i-nt];});
 return {w,hd,code};
}
// Returns a studio source whose bodies are the shared one.
export function applySharedBody(source,shared,shapes=BODY_SHAPE){
 const result=Object.defineProperties({},Object.getOwnPropertyDescriptors(source));
 result.bodies=Object.fromEntries(Object.entries(shapes).map(([id,shape])=>[id,record(source,shared,shape,shapes===BODY_SHAPE?BODY_HEIGHT[id]:1.76)]));
 Object.defineProperty(result,'faceLibrary',{value:shared.face});
 // One topology, one set of reduced lists.
 if(source.lod)result.lod=sharedLod(source.lod,shapes);
 Object.defineProperty(result,'shapeMasks',{get:()=>shapeMasks(source,shared)});
 return result;
}
export const sharedLod=(lod,shapes=BODY_SHAPE)=>({...lod,bodies:Object.fromEntries(Object.keys(shapes).map(id=>[id,lod.bodies.female]))});

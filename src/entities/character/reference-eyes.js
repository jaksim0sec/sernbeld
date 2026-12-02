import { EYE_CONTOUR_KNOTS, REFERENCE_EYE_CONTOURS } from './reference-eye-contours.js';

// Keep the preset IDs stable for the studio, saved characters and NPCs.
const shapes = [
 ['basic','기본형'],['slit','실눈'],['half','반실눈'],['round','둥근눈'],
 ['droop','처진눈'],['sharp','날카로운눈'],['flat','무표정형'],['smile','웃는눈'],
 ['squint','실눈 · 닫힘'],['closed','감은 눈']
];
export const REFERENCE_EYES = Object.freeze(Object.fromEntries(
 shapes.map(([id,label])=>['reference-'+id,label])
));

// Front-view fit from the reference crown and chin to the two stock rigs.
const crownY=.431,pixelX=.004,pixelY=.00386;
const legacyInner=.094,legacyWidth=.236;
const material={name:'Reference eye ink',extensions:{KHR_materials_unlit:{}}};
const rgb=hex=>[0,2,4].map(i=>{
 const n=parseInt(hex.slice(i,i+2),16)/255;
 return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;
});
const white=rgb('fff8f7'),scleraShadow=rgb('e9dadd');
const lash=rgb('482d3b'),irisShadow=rgb('4c3044'),irisLight=rgb('734962'),glint=rgb('fffafa');
// All regular open presets expose the same underlying iris profile. Only
// the upright iris of the round preset has its own silhouette.
const regularIris={centerY:176.5,rx:17.4,ry:23.3,power:2.65};
const roundIris={centerY:174.2,rx:17.4,ry:25.7,power:2.15};
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));

// Frontmost triangle on the same undeformed face used by the editor.
// Bin by x so generating the eight eye pairs doesn't scan the whole head.
export function depthSampler(positions,indices,minY=-.38,maxY=-.09,strict=true){
 const bin=x=>Math.floor(x*100);
 const buckets=new Map();
 for(let i=0;i<indices.length;i+=3){
  const [a,b,c]=[indices[i]*3,indices[i+1]*3,indices[i+2]*3];
  const x=positions[a],y=positions[a+1],z=positions[a+2];
  const dx=positions[b]-x,dy=positions[b+1]-y,ex=positions[c]-x,ey=positions[c+1]-y;
  if(Math.min(y,y+dy,y+ey)>maxY||Math.max(y,y+dy,y+ey)<minY)continue;
  const det=dx*ey-dy*ex;
  if(det<=1e-9)continue;
  const tri={x,y,z,dx,dy,ex,ey,det,dz:positions[b+2]-z,ez:positions[c+2]-z};
  for(let k=bin(Math.min(x,x+dx,x+ex));k<=bin(Math.max(x,x+dx,x+ex));k++){
   if(!buckets.has(k))buckets.set(k,[]);
   buckets.get(k).push(tri);
  }
 }
 return (x,y)=>{
  let z=-Infinity;
  for(const t of buckets.get(bin(x))??[]){
   const px=x-t.x,py=y-t.y;
   const u=(px*t.ey-py*t.ex)/t.det,v=(t.dx*py-t.dy*px)/t.det;
   if(u>=-1e-5&&v>=-1e-5&&u+v<=1.00001)z=Math.max(z,t.z+u*t.dz+v*t.ez);
  }
  if(strict&&!Number.isFinite(z))throw new Error('Eye contour lies outside the fitted face: '+x+', '+y);
  return z;
 };
}

function makeMesh(eyeStyle,eyeLayer,depth){
 const points=[],normals=[],colours=[],index=[],tints=[],previewStrips=[];
 return {
  strip(side,count,rows,offset,sample){
   const start=points.length/3;
   previewStrips.push({start,columns:count+1,rows:rows+1});
   for(let i=0;i<=count;i++)for(let j=0;j<=rows;j++){
    const [x,y,color,tint=0]=sample(i/count,1-j/rows);
    points.push(side*x,y,depth(side*x,y)+offset);
    normals.push(0,0,1);
    colours.push(...color);
    tints.push(tint);
    if(i&&j){
     const d=start+i*(rows+1)+j,b=d-rows-1,a=b-1,c=d-1;
     if(side===1)index.push(a,c,b,b,c,d);
     else index.push(a,b,c,b,d,c);
    }
   }
  },
  finish(){
   const base=Float32Array.from(points),baseNormals=Float32Array.from(normals),baseColors=Float32Array.from(colours);
   const count=base.length/3;
   const iris=eyeLayer==='iris';
   const extra={eyeStyle,eyeLayer,iris,referenceIris:iris,softInk:eyeLayer==='crease'};
   return {name:eyeStyle+' / '+eyeLayer,key:eyeStyle+':'+eyeLayer,extra,material,
    base,baseNormals,baseColors,colors:baseColors.slice(),previewStrips,fields:null,
    edited:base.slice(),localNormals:baseNormals.slice(),positions:new Float32Array(base.length),normals:new Float32Array(base.length),
    irisTint:Float32Array.from(tints),indices:Uint32Array.from(index),skin:false,jointIds:new Uint8Array(count*4),
    weights:Uint8Array.from({length:count*4},(_,i)=>i%4===0?255:0),skins:['head'],gpu:null};
  }
 };
}

// Monotone cubic spans give the silhouette continuous tangents and keep
// the redrawn anchors from overshooting at the corners and the arch.
function eyeCurve(values){
 const x=EYE_CONTOUR_KNOTS,last=x.length-1;
 const delta=x.slice(1).map((k,i)=>(values[i+1]-values[i])/(k-x[i]));
 const slope=values.map((_,i)=>{
  if(i===0)return delta[0];
  if(i===last)return delta[last-1];
  const a=delta[i-1],b=delta[i];
  return a*b>0?2*a*b/(a+b):0;
 });
 return t=>{
  let i=0;
  while(i<last-1&&t>x[i+1])i++;
  const span=x[i+1]-x[i],u=clamp((t-x[i])/span,0,1);
  const u2=u*u,u3=u2*u;
  return (2*u3-3*u2+1)*values[i]+(u3-2*u2+u)*span*slope[i]+
   (-2*u3+3*u2)*values[i+1]+(u3-u2)*span*slope[i+1];
 };
}

function eyeOpening(design){
 const upper=eyeCurve(design.upper);
 const lower=design.lower&&eyeCurve(design.lower);
 const weight=eyeCurve(design.lash);
 const width=design.width-1;
 return x=>{
  const t=x/width;
  const thickness=design.ink*weight(t);
  const cap=clamp(Math.min(x,width-x)/3.9,0,1);
  const radius=thickness*.5*Math.sqrt(cap*(2-cap));
  const center=upper(t)+thickness*.5*(.72+.28*cap);
  const top=center-radius,line=center+radius;
  if(!lower)return [top,line,line];
  const open=clamp(Math.min(x,width-x)/4.2,0,1);
  const bottom=line+Math.max(0,lower(t)-line)*open*open*(3-2*open);
  return [top,line,bottom];
 };
}

function ovalSpan(x,cx,cy,rx,ry,power=2){
 const remaining=Math.max(0,1-Math.abs((x-cx)/rx)**power);
 const h=ry*remaining**(1/power);
 return [cy-h,cy+h];
}

// Intersect the authored shape with the aperture in eye-local coordinates.
// A covered strip has no area. The iris centre, radius and colour gradient
// all stay in the original coordinates as the aperture changes.
function intersectSpan([top,bottom],[start,end]){
 const a=clamp(top,start,end);
 return [a,clamp(bottom,a,end)];
}

export function makeReferenceEyes(surface,triangles,legacyFeatures=[]){
 const depth=depthSampler(surface,triangles,-.40,-.06);
 const eyes=REFERENCE_EYE_CONTOURS.flatMap(measured=>{
  const style='reference-'+measured.id,closed=measured.id==='smile';
  const sclera=makeMesh(style,'sclera',depth),lid=makeMesh(style,'lid',depth);
  const iris=makeMesh(style,'iris',depth),highlight=makeMesh(style,'highlight',depth);
  const sourceWidth=measured.width-1;
  const inner=measured.gap*pixelX/2;
  const crease=makeMesh(style,'crease',depth);
  const opening=eyeOpening(measured);
  const point=(x,y,color,tint)=>[inner+(sourceWidth-x)*pixelX,crownY-(measured.fromCrown+y)*pixelY,color,tint];
  const edgeX=t=>sourceWidth*.5*(1+Math.cos(Math.PI*t));
  function aperture(x){
   const [top,line,bottom]=opening(x);
   // The pigment layers meet beneath the lash at a common boundary.
   return [Math.max(top,line-1.6),bottom];
  }
  const {centerY,rx,ry,power}=measured.id==='round'?roundIris:regularIris;
  const cx=measured.irisX,cy=centerY-measured.fromCrown;
  const hy=measured.glintY-measured.fromCrown,hr=measured.glintSize??2.65;
  const irisSpan=x=>intersectSpan(ovalSpan(x,cx,cy,rx,ry,power),aperture(x));
  for(const side of [-1,1]){
   lid.strip(side,sourceWidth,3,.015,(t,q)=>{
    const x=edgeX(t),[top,line]=opening(x);
    return point(x,top+(line-top)*q,lash);
   });
   crease.strip(side,36,2,.006,(u,q)=>{
    const x=sourceWidth*(.88-.76*u);
    const distance=closed?7.4:8.8;
    const y=opening(x)[0]-distance+(u-.5)*2.8;
    const thickness=(closed?.95:1.24)*Math.pow(Math.max(0,Math.sin(Math.PI*u)),.85);
    return point(x,y+(q-.5)*thickness,white);
   });
   if(closed)continue;
   sclera.strip(side,sourceWidth,7,.006,(t,q)=>{
    const x=edgeX(t),[start,bottom]=aperture(x);
    return point(x,start+(bottom-start)*q,mix(scleraShadow,white,Math.min(1,q*2.2)));
   });
   iris.strip(side,64,12,.010,(t,q)=>{
    const x=cx+rx*Math.cos(Math.PI*t),[a,b]=irisSpan(x),y=a+(b-a)*q;
    const light=clamp((y-cy+ry*.10)/(ry*.95),0,1);
    return point(x,y,mix(irisShadow,irisLight,light),1);
   });
   // Both reflections are on screen-right, and share the iris/aperture mask.
   const hx=cx-side*rx*.43;
   highlight.strip(side,24,3,.0125,(t,q)=>{
    const x=hx+hr*Math.cos(Math.PI*t);
    const [a,b]=intersectSpan(ovalSpan(x,hx,hy,hr,hr),irisSpan(x));
    return point(x,a+(b-a)*q,glint);
   });
  }
  return (closed?[lid,crease]:[sclera,iris,highlight,lid,crease]).map(mesh=>mesh.finish());
 });
 // Recover only the centre curve from the old closed-eye parts. Build a new
 // stroke with the width, depth and ink of the reference set.
 for(const [id,sourceStyle] of [['squint','smiling'],['closed','closed']]){
  const source=legacyFeatures.find(f=>f.extra.eyeStyle===sourceStyle&&f.base[0]>0);
  if(!source)continue;
  const centres=[];
  for(let i=0;i<=48;i++){
   const x=legacyInner+legacyWidth*i/48,ys=[];
   for(let j=0;j<source.base.length;j+=3)if(Math.abs(source.base[j]-x)<.0045)ys.push(source.base[j+1]);
   centres.push(ys.length?(Math.min(...ys)+Math.max(...ys))/2:NaN);
  }
  if(centres.some(v=>!Number.isFinite(v)))throw Error('Closed-eye centre curve is incomplete');
  const curve=centres.map((v,i)=>(centres[Math.max(0,i-1)]+2*v+centres[Math.min(48,i+1)])/4);
  const mesh=makeMesh('reference-'+id,'lid',depth),ink=rgb('583440');
  for(const side of [-1,1])mesh.strip(side,96,6,.012,(t,q)=>{
   const at=t*48,i=Math.min(47,Math.floor(at)),u=at-i;
   const centre=curve[i]*(1-u)+curve[i+1]*u;
   const edge=Math.min(1,t/.055,(1-t)/.055);
   const rounded=Math.sqrt(Math.max(0,1-(1-edge)**2));
   const thickness=.084*legacyWidth*rounded;
   return [.10+.256*t,centre+.016+(.5-q)*thickness,ink];
  });
  eyes.push(mesh.finish());
 }
 return eyes;
}

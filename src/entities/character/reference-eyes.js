import { REFERENCE_EYE_CONTOURS } from './reference-eye-contours.js';

// Contours in the existing face editor's coordinates. Heights use one eye
// width as the unit. Each pair is mirrored about the existing face centre.
const shapes = [
 ['basic','기본형'],['slit','실눈'],['half','반실눈'],['round','둥근눈'],
 ['droop','처진눈'],['sharp','날카로운눈'],['flat','무표정형'],['smile','웃는눈'],
 ['squint','실눈 · 닫힘'],['closed','감은 눈']
];
export const REFERENCE_EYES = Object.freeze(Object.fromEntries(
 shapes.map(([id,label])=>['reference-'+id,label])
));

const eyeRise=.016;
const width=.236, inner=.094, centreY=-.253+eyeRise;
const material={name:'Reference eye ink',extensions:{KHR_materials_unlit:{}}};
const rgb=hex=>[0,2,4].map(i=>{
 const n=parseInt(hex.slice(i,i+2),16)/255;
 return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;
});
const white=rgb('fff8f7'),scleraShadow=rgb('e9dadd');
const lash=rgb('482d3b'),irisShadow=rgb('4c3044'),irisLight=rgb('734962'),glint=rgb('fffafa');
// Iris centre and radii, then catchlight height and radius in source pixels.
// The iris sits behind the upper lash and inside the eye opening.
const irises={
 basic:[42.5,22,17.2,20,14.2,2.8],slit:[42.5,10,17.5,16,8.1,2.5],
 half:[45.5,11.5,17.2,17,10,2.6],round:[39.5,27.3,17.6,26,19.5,2.9],
 droop:[45,16,17.5,21,11.5,2.7],sharp:[45,22.1,17.4,20,16,2.8],
 flat:[43.5,19.2,17.5,21,11.7,2.8]
};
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
  if(strict&&!Number.isFinite(z))throw new Error('Eye contour lies outside the fitted face');
  return z;
 };
}

function makeMesh(eyeStyle,eyeLayer,depth){
 const points=[],normals=[],colours=[],index=[],tints=[];
 return {
  strip(side,count,rows,offset,sample){
   const start=points.length/3;
   for(let i=0;i<=count;i++)for(let j=0;j<=rows;j++){
    const [t,y,color,tint=0]=sample(i/count,1-j/rows);
    const x=side*(inner+width*t),v=centreY+width*y;
    points.push(x,v,depth(x,v)+offset);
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
    base,baseNormals,baseColors,colors:baseColors.slice(),fields:null,
    edited:base.slice(),localNormals:baseNormals.slice(),positions:new Float32Array(base.length),normals:new Float32Array(base.length),
    irisTint:Float32Array.from(tints),indices:Uint32Array.from(index),skin:false,jointIds:new Uint8Array(count*4),
    weights:Uint8Array.from({length:count*4},(_,i)=>i%4===0?255:0),skins:['head'],gpu:null};
  }
 };
}

// Smooth the sampled aperture before tracing its continuous silhouette.
function continuousEdge(values){
 const last=values.length-1;
 const weights=[1,8,28,56,70,56,28,8,1];
 const v=values.map((y,i)=>{
  if(!i||i===last)return y;
  return weights.reduce((sum,weight,k)=>sum+weight*values[clamp(i+k-4,0,last)],0)/256;
 });
 const delta=v.slice(1).map((y,i)=>y-v[i]);
 const slope=v.map((_,i)=>{
  if(!i)return delta[0];
  if(i===last)return delta[last-1];
  const a=delta[i-1],b=delta[i];
  return a*b>0?2*a*b/(a+b):0;
 });
 return x=>{
  const i=Math.min(last-1,Math.max(0,Math.floor(x))),t=x-i;
  const t2=t*t,t3=t2*t;
  // Monotone cubic interpolation prevents an overshoot beyond the eye.
  return Math.max(Math.min(v[i],v[i+1]),Math.min(Math.max(v[i],v[i+1]),
   (2*t3-3*t2+1)*v[i]+(t3-2*t2+t)*slope[i]+
   (-2*t3+3*t2)*v[i+1]+(t3-t2)*slope[i+1]));
 };
}

function eyeOpening(measured,closed){
 const [top,whiteEdge]=[0,2].map(k=>continuousEdge(measured.columns.map(c=>c[k])));
 const width=measured.width-1;
 return x=>{
  const upper=top(x),openingHeight=Math.max(0,whiteEdge(x)-upper);
  if(closed)return [upper,upper+openingHeight,upper+openingHeight];
  const t=x/width;
  const cap=clamp(Math.min(t,1-t)/.055,0,1);
  const edge=upper+openingHeight*Math.sqrt(cap*(2-cap));
  // The source ink includes the iris, so it jumps at both edges of the
  // iris. Trace a separate lash with a continuous thickness.
  const thickness=measured.id==='slit'?6.4:7.4+3.3*(1-t)**2;
  const line=Math.min(edge,upper+thickness);
  // The sclera and iris taper into the lash at both corners.
  const corner=clamp(Math.min(t/.15,(1-t)/.19),0,1);
  const lower=line+(edge-line)*corner*corner*(3-2*corner);
  return [upper,line,lower];
 };
}

function ellipseSpan(x,cx,cy,rx,ry){
 const h=ry*Math.sqrt(Math.max(0,1-((x-cx)/rx)**2));
 return [cy-h,cy+h];
}

export function makeReferenceEyes(surface,triangles,legacyFeatures=[]){
 const depth=depthSampler(surface,triangles);
 const eyes=REFERENCE_EYE_CONTOURS.flatMap(measured=>{
  const style='reference-'+measured.id,closed=measured.id==='smile';
  const sclera=makeMesh(style,'sclera',depth),lid=makeMesh(style,'lid',depth);
  const iris=makeMesh(style,'iris',depth),highlight=makeMesh(style,'highlight',depth);
  const sourceWidth=measured.width-1;
  const crease=makeMesh(style,'crease',depth);
  const opening=eyeOpening(measured,closed),point=(x,y,color,tint)=>[1-x/sourceWidth,(measured.topOffset-y)/sourceWidth,color,tint];
  // A short upper-lid fold on the inner half, separate from the eyebrow.
  const t0=.10,t1=.48;
  const topAt=t=>(measured.topOffset-opening((1-t)*sourceWidth)[0])/sourceWidth;
  const y0=topAt(t0)+.18,y1=topAt(t1)+.13;
  for(const side of [-1,1]){
   lid.strip(side,sourceWidth,2,.015,(t,q)=>{
    const x=(1-t)*sourceWidth,[top,line]=opening(x);
    return point(x,top+(line-top)*q,lash);
   });
   if(closed)continue;
   crease.strip(side,24,2,.006,(u,q)=>{
    const t=t0+(t1-t0)*u;
    const y=y0*(1-u)+y1*u+.038*4*u*(1-u);
    const thickness=.018*Math.pow(Math.max(0,Math.sin(Math.PI*u)),.7);
    return [t,y+(.5-q)*thickness,white];
   });
   sclera.strip(side,sourceWidth,6,.006,(t,q)=>{
    const x=(1-t)*sourceWidth,[top,line,bottom]=opening(x);
    const start=Math.max(top,line-1.5);
    return point(x,start+(bottom-start)*q,mix(scleraShadow,white,Math.min(1,q*1.6)));
   });
   const [cx,cy,rx,ry,hy,hr]=irises[measured.id];
   function irisSpan(x){
    const [top,line,bottom]=opening(x),[a,b]=ellipseSpan(x,cx,cy,rx,ry);
    const start=clamp(a,Math.max(top,line-1.5),bottom);
    return [start,clamp(b,start,bottom)];
   }
   iris.strip(side,48,10,.010,(t,q)=>{
    const x=cx+rx*Math.cos(Math.PI*t),[a,b]=irisSpan(x),y=a+(b-a)*q;
    const light=clamp((y-cy+ry*.22)/(ry*.9),0,1);
    return point(x,y,mix(irisShadow,irisLight,light),1);
   });
   // Both reflections are on screen-right of the iris in a front view.
   const hx=cx-side*rx*.42;
   highlight.strip(side,20,2,.0125,(t,q)=>{
    const x=hx+hr*Math.cos(Math.PI*t),[a,b]=irisSpan(x),[u,v]=ellipseSpan(x,hx,hy,hr,hr);
    return point(x,clamp(u+(v-u)*q,a,b),glint);
   });
  }
  return (closed?[lid]:[sclera,iris,highlight,lid,crease]).map(mesh=>mesh.finish());
 });
 // Recover only the centre curve from the old closed-eye parts. Build a new
 // stroke with the width, depth and ink of the reference set.
 for(const [id,sourceStyle] of [['squint','smiling'],['closed','closed']]){
  const source=legacyFeatures.find(f=>f.extra.eyeStyle===sourceStyle&&f.base[0]>0);
  if(!source)continue;
  const centres=[];
  for(let i=0;i<=48;i++){
   const x=inner+width*i/48,ys=[];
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
   const thickness=.13*rounded;
   return [t,(centre+eyeRise-centreY)/width+(.5-q)*thickness,ink];
  });
  eyes.push(mesh.finish());
 }
 return eyes;
}

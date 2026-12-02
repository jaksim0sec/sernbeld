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
// Iris centre and radii, then catchlight height and radius in source pixels.
// Allow a strip of sclera on the nose side so the iris stays clear of the
// tapering corner. The slit opening can still cover the lower iris.
const irises={
 basic:[38,21,16.5,18.6,14,2.7],slit:[39,10,16.5,16,9.5,1.6],
 half:[40,12,16.3,14.8,11.8,2.3],round:[35.5,26,17.2,25,18,2.8],
 droop:[39.5,16.5,16.2,18.5,11.8,2.6],sharp:[39.5,21,16.1,18.4,15.2,2.7],
 flat:[39,19.7,16.3,18.8,12.2,2.7]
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

function eyeOpening(design,closed){
 const upper=eyeCurve(design.upper),lower=eyeCurve(design.lower);
 const width=design.width-1,capWidth=4;
 function edges(x){
  const t=x/width,top=upper(t),edge=Math.max(top,lower(t));
  if(closed)return [top,edge,edge];
  // The dark stroke and the opening share their exact endpoints. The
  // visible white starts just beneath the lash and tapers near the corners.
  const thickness=design.id==='slit'?5.6:7+2.6*(1-t)**2;
  const rim=edge-top;
  const shoulder=Math.max(0,1-Math.abs(rim-thickness)/2);
  const line=top+Math.min(rim,thickness)-.5*shoulder*shoulder;
  return [top,line,edge];
 }
 const capThickness=[capWidth,width-capWidth].map(x=>{
  const [top,line]=edges(x);
  return (line-top)*.5;
 });
 return x=>{
  const [top,line,edge]=edges(x);
  if(closed)return [top,line,edge];
  const t=x/width;
  const corner=clamp(Math.min(t/.12,(1-t)/.14),0,1);
  const cap=clamp(Math.min(x,width-x)/capWidth,0,1);
  const round=Math.sqrt(cap*(2-cap));
  const center=(top+line)*.5;
  const half=(line-top)*.5;
  const capHalf=capThickness[x>width/2?1:0];
  const radius=round*(capHalf+(half-capHalf)*cap);
  const bottom=center+radius;
  return [center-radius,bottom,bottom+(edge-line)*corner*corner*(3-2*corner)];
 };
}

function ellipseSpan(x,cx,cy,rx,ry){
 const h=ry*Math.sqrt(Math.max(0,1-((x-cx)/rx)**2));
 return [cy-h,cy+h];
}

export function makeReferenceEyes(surface,triangles,legacyFeatures=[]){
 const depth=depthSampler(surface,triangles,-.40,-.06);
 const eyes=REFERENCE_EYE_CONTOURS.flatMap(measured=>{
  const style='reference-'+measured.id,closed=measured.id==='smile';
  const sclera=makeMesh(style,'sclera',depth),lid=makeMesh(style,'lid',depth);
  const iris=makeMesh(style,'iris',depth),highlight=makeMesh(style,'highlight',depth);
  const sourceWidth=measured.width-1,inner=measured.gap*pixelX/2;
  const crease=makeMesh(style,'crease',depth);
  const opening=eyeOpening(measured,closed);
  const point=(x,y,color,tint)=>[inner+(sourceWidth-x)*pixelX,crownY-(measured.fromCrown+y)*pixelY,color,tint];
  const edgeX=t=>sourceWidth*.5*(1+Math.cos(Math.PI*t));
  // A short upper-lid fold on the inner half, separate from the eyebrow.
  const x0=sourceWidth*.90,x1=sourceWidth*.54;
  const y0=opening(x0)[0]-9,y1=opening(x1)[0]-8;
  for(const side of [-1,1]){
   lid.strip(side,sourceWidth,2,.015,(t,q)=>{
    const x=edgeX(t),[top,line]=opening(x);
    return point(x,top+(line-top)*q,lash);
   });
   if(closed)continue;
   crease.strip(side,24,2,.006,(u,q)=>{
    const x=x0+(x1-x0)*u;
    const y=y0*(1-u)+y1*u-2.4*4*u*(1-u);
    const thickness=1.1*Math.pow(Math.max(0,Math.sin(Math.PI*u)),.7);
    return point(x,y+(q-.5)*thickness,white);
   });
   sclera.strip(side,sourceWidth,6,.006,(t,q)=>{
    const x=edgeX(t),[top,line,bottom]=opening(x);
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
   const thickness=.13*legacyWidth*rounded;
   return [.10+.256*t,centre+.016+(.5-q)*thickness,ink];
  });
  eyes.push(mesh.finish());
 }
 return eyes;
}

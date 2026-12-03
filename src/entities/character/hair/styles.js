import {loft,ribbon,scalpCap,studioHead} from './geometry.js';

const RAD=Math.PI/180;
const materials={hair:0,ribbon:1,bob:2,bun:3,twins:4,coil:5,fringe:6};
const clamp=(x,min=0,max=1)=>Math.max(min,Math.min(max,x));
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
function interpolate(keys,x){
 const end=keys.findIndex(([at])=>at>=x);
 if(end<=0)return keys[end===0?0:keys.length-1][1];
 const [a,lo]=keys[end-1],[b,hi]=keys[end],t=(x-a)/(b-a);
 return lo+(hi-lo)*t*t*(3-2*t);
}

// Authored in head-local millimetres. The loose lengths are measured from
// the crown, so changing the head frame leaves the facial mesh untouched.
// The fitted cap backs the overlaps. The exposed bangs drape from
// a common part as three leaves with individual curves and tapered ends.
const fringeBacking=[
 [0,73],[17,73],[33,76],[50,84],[65,93],[84,94]
];
const fringeLeaves=[
 {
  path:[[12,-8,13],[23,-17,19],[38,-29,22],[58,-38,23],[77,-43,22],[92,-48,19],[106,-62,16],[121,-72,15]],
  width:[2,35,59,64,57,43,25,.65],depth:[2,6,9,12,10,7,4,.48],sweep:8,tipCut:5,tint:.98
 },
 {
  path:[[11,-7,14],[23,-4,21],[40,-2,25],[58,-3,27],[76,-6,26],[91,-5,23],[104,2,21],[120,13,19]],
  width:[2,29,40,43,39,31,17,.62],depth:[2,6,9,12,11,8,5,.48],sweep:-5,tipCut:8,tint:1.025
 },
 {
  path:[[12,-5,12],[23,13,18],[39,26,22],[57,33,22],[74,40,21],[89,48,19],[102,58,16],[115,76,14]],
  width:[2,30,55,60,55,43,22,.65],depth:[2,6,9,12,10,7,5,.48],sweep:-9,tipCut:5,tint:1.005
 }
];
const featherLeft=[
 [[-69,169,73],[-89,140,81],[-101,114,77],[-112,88,61],[-133,83,48]],
 [12,26,23,10,.5],[7,12,10,5,.44],[6,14,22,28,39]
];
const featherRight=[
 [[68,170,78],[89,143,84],[103,120,82],[119,108,67],[139,116,47]],
 [13,31,29,15,.5],[8,14,12,7,.44],[1,11,22,29,39]
];
const flyaway=[
 [[1,234,47],[-5,252,54],[-24,267,72],[-51,269,94],[-77,257,114],[-89,239,125]],
 [4,12,16,13,6,.36],[3,4.1,4,3.4,2.3,.32],[12,-2,-11,-17,-22,-24]
];
const bobSide=[
 [[81,158,-4],[101,112,-2],[110,68,5],[109,25,13],[93,-10,37],[78,-23,47]],
 [13,40,54,50,28,.55],[10,19,23,16,8,.45],[0,8,14,18,24,29]
];
const looseLock=[
 [[72,176,57],[85,150,65],[93,111,69],[96,66,72],[91,24,76],[77,-12,82],[66,-32,85]],
 [12,30,39,36,27,15,.45],[6,12,14,12,9,5,.42],[4,7,6,2,-5,-8,-10]
];
const bobLayers=[
 {points:[[92,123,-28],[108,77,-21],[116,37,-13],[112,1,7],[94,-17,16]],w:[17,34,36,24,.5],n:[.94,0,-.34],shade:.92},
 {points:[[75,144,-60],[94,97,-63],[104,52,-56],[102,11,-39],[86,-19,-18]],w:[17,41,42,29,.5],n:[.65,0,-.75],shade:.96},
 {points:[[51,148,-81],[68,100,-92],[80,53,-87],[77,9,-67],[62,-28,-46]],w:[15,43,44,28,.46],n:[.44,0,-.9],shade:.985},
 {points:[[32,151,-91],[42,99,-106],[50,51,-103],[48,1,-82],[33,-37,-55]],w:[14,44,44,29,.46],n:[.26,0,-1],shade:.97},
 {points:[[11,150,-95],[19,99,-115],[22,50,-111],[23,-6,-87],[13,-40,-60]],w:[16,38,38,27,.46],n:[0,0,-1],shade:.94}
];
const tail=[
 [[98,167,-40],[119,153,-60],[138,126,-81],[143,80,-89],[138,34,-82],[134,-11,-72],[153,-54,-79],[164,-95,-91],[168,-126,-91],[149,-149,-76]],
 [17,29,51,62,54,35,51,66,38,.5],[15,24,38,42,32,23,29,40,23,.46],[4,9,18,23,27,35,43,48,55,65]
];
const tailOuter=[
 [[106,160,-44],[133,146,-62],[157,118,-88],[169,79,-99],[160,32,-99],[149,-14,-90],[165,-57,-93],[188,-94,-102],[182,-123,-106],[160,-140,-91]],
 [6,11,8,4,4,7,11,9,5,.4],[5,7,6,4,3.5,5,8,6,4,.34],[0,6,13,17,22,29,36,43,49,54]
];
const tailInner=[
 [[101,159,-26],[115,141,-38],[129,108,-54],[128,69,-58],[122,19,-55],[118,-20,-60],[130,-68,-68],[139,-109,-77],[151,-136,-81]],
 [8,25,28,22,11,7,9,6,.4],[7,15,18,13,7,5,6,4,.35],[0,-7,-15,-19,-8,6,19,30,37]
];

function buildParts(fit,hair,detail='full',lod=0){
 const top=fit.anchor(0,0).position[1];
 const yShift=top*1000-222.7;
 const width=fit.anchor(75,90).position[0]/.0894;
 const depth=(fit.anchor(85,0).position[2]-fit.anchor(85,180).position[2])/.2143;
 const bob=hair.style==='bob-01',bun=hair.style==='bun-07',twins=hair.style==='twins-08';
 const parts=[];
 const add=(slot,g,material='hair',tint=1,mirrored=false)=>parts.push({slot,g,material:materials[material],tint,mirrored});
 const full=detail==='full';
 const [rings,sides,segments,section]=lod===0?(twins?[12,76,14,8]:[15,80,16,8]):lod===1?[10,44,10,6]:twins?[5,22,7,6]:[6,30,7,6];
 const frontSign=hair.front==='mirrored'?-1:1;
 const signed=phi=>(phi>180?phi-360:phi)*frontSign;
 const hem=phi=>{
  const azimuth=Math.abs(signed(phi));
  const front=interpolate(fringeBacking,azimuth);
  const ear=interpolate(bob?
   [[78,95],[95,106],[124,135],[149,145],[180,148]]:
   [[78,95],[90,96],[111,111],[132,134],[156,142],[180,148]],azimuth);
  const blend=smooth((azimuth-73)/18);
  const scallop=bob?1.25*Math.cos(phi*RAD*12)+.95*Math.sin(phi*RAD*19):1.0*Math.cos(phi*RAD*16);
  return front*(1-blend)+ear*blend+scallop*smooth((azimuth-124)/54);
 };
 function relief(phi,t){
  const a=signed(phi),azimuth=Math.abs(a);
  const backField=(a*RAD*(bob?4:3)+(twins?-3:1.85)*t*Math.sin(a*RAD));
  const back=Math.exp(-((Math.sin(backField)/.24)**2));
  const mix=smooth((azimuth-70)/45);
  return Math.sin(Math.PI*t*.85)**1.3*back*mix;
 }
 const cap=scalpCap(fit,{rings,sides,hem,tangentFlow:true,
  rim:(theta,phi)=>fit.anchor(theta,phi,-.004).position,
  offset(theta,phi,t){
   const rear=smooth((Math.abs(signed(phi))-85)/88);
   const wedge=Math.sin(Math.PI*t*.88);
   return .007+.011*(1-t)+wedge*(.009+rear*(bob?.019:.009))-(full?.0022*relief(phi,t):0);
  },
  shape([x,y,z],phi,t){
   const azimuth=Math.abs(signed(phi));
   const rear=smooth((azimuth-106)/64),front=1-smooth((azimuth-35)/57);
   const edge=smooth((t-.64)/.36),part=(1-smooth(t/.72));
   // The crown part leans forward. Lower rows still use their original
   // anchors so the ear and lower hairline follow the fitted skull.
   return [x+.003*part*frontSign,y-(bob?.032:.006)*edge*rear,
    z+.019*part+.008*Math.sin(Math.PI*t)*front-(bob?.022:.004)*edge*rear];
  }
 });
 add('scalp',cap,full?(bob?'bob':bun?'bun':'twins'):'hair',1,frontSign<0);
 function lock(slot,def,{sign=1,normal=[0,0,1],tint=1,material='hair',samples=segments,crossSection='lens'}={}){
  const [points,w,d,twist=[0,0]]=def;
  const controlPoints=points.map(([x,y,z])=>[x*width*sign,y+yShift,z*depth].map(v=>v*.001));
  // A twist has opposite handedness across the mirror; its normal is a
  // direction, so the head frame's translation is irrelevant here.
  const g=loft({controlPoints,widthProfile:w.map(v=>v*.001*width),depthProfile:d.map(v=>v*.001*depth),
   rootNormal:[normal[0]*sign,normal[1],normal[2]],twistProfile:twist.map(v=>v*sign),smoothProfile:true,tangentFlow:true,crossSection,segments:samples,sides:section});
  add(slot,g,material,tint);
 }
 if(full)for(const leaf of fringeLeaves){
  const g=ribbon(fit,{
   controlPoints:leaf.path.map(([theta,phi,offset])=>[theta,phi*frontSign,offset*.001]),
   angularWidth:leaf.width,depthProfile:leaf.depth.map(value=>value*.001),
   sweep:leaf.sweep*frontSign,tipCut:leaf.tipCut,surfaceLimit:114
  },{segments:[16,9,4][lod],sides:lod===0?8:6,tangentFlow:true});
  add('front',g,'fringe',leaf.tint,frontSign<0);
 }
 if(bob){
  lock('front',featherLeft,{sign:frontSign,tint:.985,samples:segments-3});
  lock('front',featherRight,{sign:frontSign,tint:.995,samples:segments-3});
 }
 for(const sign of [-1,1]){
  if(bob){
   lock('middle',bobSide,{sign,normal:[.83,0,-.25],tint:.96,samples:segments-2});
   for(const {points,w,n,shade} of bobLayers.slice(0,lod===2?2:lod===1?4:5)){
    lock('back',[points,w,[9,19,19,12,.46],[0,4,10,15,21]],
     {sign,normal:n,tint:shade,samples:Math.max(3,segments-7)});
   }
   if(full&&lod===0&&sign===1)lock('back',[
    [[0,123,-101],[1,78,-111],[2,35,-105],[-1,-3,-80],[0,-39,-61]],
    [12,32,36,28,.56],[8,14,15,12,.44],[7,11,16,19,24]
   ],{sign,normal:[0,0,-1],tint:.96,samples:13});
   if(full&&lod===0)lock('extra',[
    [[91,143,-8],[113,102,4],[127,63,12],[126,28,21],[111,5,34],[101,3,42]],
    [3.4,6,5.5,4,2.2,.34],[3,4.8,4.3,3.7,2.1,.31]
   ],{sign,normal:[1,0,0],tint:.96,samples:13});
  }else{
   lock('middle',looseLock,{sign,normal:[.6,0,1],tint:.98,samples:segments-1});
   if(full&&lod===0)lock('extra',[
    [[86,132,57],[103,97,61],[107,64,61],[98,40,69],[91,35,76]],
    [3.3,6.8,5.8,3.9,.4],[3,5,4,3,.36],[4,8,10,16,21]
   ],{sign,normal:[.5,0,1],tint:.97,samples:11});
  }
 }
 if(bun){
  // The exposed half of the coil is one sculpted surface. Its roots
  // tuck into the back of the crown, and the recessed channels curl around it.
  const coilFit={anchor(theta,phi){
   const a=phi*RAD,r=theta*RAD;
   const around=a-.82*Math.sin(r),fold=(.5+.5*Math.cos(around*6))**1.4;
   const outer=smooth((theta-25)/42)*(1-smooth((theta-91)/43));
   const cross=Math.sin(r)*(1+(.042*fold-.026)*outer);
   const protrusion=Math.cos(r)+.12*(1-smooth((theta-21)/35))-.115*outer*(1-fold);
   const side=Math.sin(a),spread=side>0?98:67;
   return {position:[(15+spread*cross*side)*width*.001,(124+61*cross*Math.cos(a)+yShift)*.001,(-118-43*protrusion)*depth*.001]};
  }};
  const coil=scalpCap(coilFit,{tangentFlow:true,rings:lod===0?13:lod===1?9:6,sides:lod===0?40:lod===1?28:20,hem:()=>161});
  // Angular cap starts on +Y. Here its pole points towards -Z.
  add('tied',coil,'coil');
  for(const sign of [-1,1]){
   const ribbonX=x=>(19+4*(1-sign))*sign+x;
   if(full&&lod<2)lock('ribbon',[
    [[ribbonX(3),72,-145],[ribbonX(11),63,-149],[ribbonX(18),47,-144],[ribbonX(8),44,-138]],
    [6,18,21,8],[3.8,6.8,6.2,3.6],[0,11,18,29]
   ],{sign,normal:[0,0,-1],material:'ribbon',samples:Math.max(4,segments-7)});
   lock('ribbon',[
    [[ribbonX(2),73,-145],[ribbonX(5),42,-143],[ribbonX(8),9,-137],[ribbonX(sign>0?9:12),sign>0?-36:-29,sign>0?-136:-121]],
    [6,10,10,9],[2.8,3.2,3,2.1],[0,sign>0?21:-29,4,13]
   ],{sign,normal:[0,0,-1],material:'ribbon',samples:Math.max(5,segments-7)});
  }
 }
 if(twins)for(const sign of [-1,1]){
  lock('tied',tail,{sign,normal:[.22,0,1],samples:segments+(lod===0?6:4)});
  if(full){
   if(lod<2)lock('tied',tailOuter,{sign,normal:[.56,0,-1],tint:.96,samples:segments+1});
   if(lod<2)lock('tied',tailInner,{sign,normal:[.18,0,1],tint:1.012,samples:segments+1});
   lock('tied',[[[93,161,-35],[104,177,-38],[114,181,-44],[124,168,-49],[118,153,-52]],
    [10,29,32,27,5],[8,23,25,21,4],[0,6,13,21,28]],{sign,normal:[0,0,1]});
   lock('ribbon',[[[109,162,-34],[119,166,-34],[129,174,-39],[128,177,-45],[116,168,-41]],
    [6,16,21,14,4],[4,9,11,8,3],[9,16,29,47,67]],
    {sign,normal:[.4,0,1],material:'ribbon',samples:Math.max(5,segments-8)});
   if(lod<2)lock('ribbon',[[[108,168,-37],[112,163,-32],[114,155,-32],[116,152,-38]],
    [4,11,12,5],[3,8,7,4],[3,7,11,16]],
    {sign,normal:[.3,0,1],material:'ribbon',crossSection:'ellipse',samples:5});
   lock('ribbon',[[[111,163,-38],[122,156,-29],[131,147,-34],[127,136,-43],[115,153,-41]],
    [7,19,24,17,5],[5,8,10,7,3],[4,13,17,27]],{sign,normal:[.5,0,1],material:'ribbon',samples:Math.max(4,segments-9)});
   if(lod<2)lock('ribbon',[[[109,157,-35],[107,137,-35],[108,119,-39],[112,112,-42]],
    [9,8,7,3],[4,3,3,2],[0,8,15,19]],{sign,normal:[.5,0,1],material:'ribbon',samples:Math.max(4,segments-9)});
  }
 }
 if(full&&hair.flyaway)lock('extra',flyaway,{sign:frontSign,tint:1.01,normal:[0,0,1]});
 return parts;
}

function assembleHair(fit,hair,detail,lod){
 const parts=buildParts(fit,hair,detail,lod);
 const count=parts.reduce((n,{g})=>n+g.positions.length/3,0);
 const positions=new Float32Array(count*3),normals=new Float32Array(count*3),surface=new Float32Array(count*3);
 const flow=new Float32Array(count*4);
 const indices=new Uint16Array(parts.reduce((n,{g})=>n+g.indices.length,0));
 let vertex=0,index=0;
 for(const {slot,g,material,tint,mirrored} of parts){
  positions.set(g.positions,vertex*3);
  normals.set(g.normals,vertex*3);
  const rootStrength=slot==='tied'?.16:slot==='middle'||slot==='back'?.12:.075;
  for(let i=0;i<g.positions.length/3;i++){
   const u=g.uv[i*2],t=g.uv[i*2+1];
   const rootShade=material>=2&&material!==materials.fringe?1:1-rootStrength*(1-smooth(t/.36));
   const clumpEdge=material===0?.05*(1-Math.abs(Math.sin(2*Math.PI*u)))**2:0;
   const at=vertex+i,fiber=g.flow.subarray(i*3,i*3+3);
   surface.set([t,mirrored?1-u:u,material],at*3);
   flow.set([fiber[0],fiber[1],fiber[2],tint*rootShade*(1-clumpEdge)],at*4);
  }
  for(const id of g.indices)indices[index++]=vertex+id;
  vertex+=g.positions.length/3;
 }
 return {positions,normals,surface,flow,indices,pivot:fit.pivot,units:fit.units};
}


export function buildHair(body,hair,{detail='full',lod=0}={}){
 return assembleHair(studioHead(body),hair,detail,lod);
}

export function buildHairLevels(body,hair){
 const fit=studioHead(body);
 return [0,1,2].map(lod=>assembleHair(fit,hair,'full',lod));
}

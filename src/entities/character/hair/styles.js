import {frontDepth,fringePanel,loft,scalpCap,studioHead} from './geometry.js';
import {FRINGES} from './fringe.js';
import {SHORT_CUTS,shortParts} from './short.js';

const RAD=Math.PI/180;
const materials={matte:-1,hair:0,ribbon:1,bob:2,bun:3,twins:4,coil:5,fringe:6};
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
// The lower forehead arches are cut into the overlaps between the loose locks.
// Keep the cap above them so it can back the roots without filling those gaps.
const fringeBacking=[
 [0,69],[17,68],[33,72],[50,82],[65,92],[84,94]
];
const featherLeft=[
 [[-68,170,74],[-94,141,82],[-110,105,79],[-121,63,68],[-143,38,51]],
 [10,23,22,13,.5],[5,9,8,5,.44],[6,14,22,28,39]
];
const flyaway=[
 [[1,234,47],[-5,258,57],[-26,275,77],[-57,277,102],[-88,267,123],[-112,242,137]],
 [4,12,19,14,6,.36],[3,4.1,4,3.4,2.3,.32],[12,-2,-11,-17,-22,-24]
];
const bobSide=[
 [[81,158,-4],[103,112,-14],[118,68,-22],[118,22,2],[104,-13,29],[87,-30,46]],
 [13,37,47,45,23,.55],[10,19,23,16,8,.45],[0,8,14,18,24,29]
];
const looseLock=[
 [[72,176,57],[85,150,65],[93,111,69],[96,66,72],[91,24,76],[77,-12,82],[66,-32,85]],
 [12,30,39,36,27,15,.45],[6,12,14,12,9,5,.42],[4,7,6,2,-5,-8,-10]
];
const bobLayers=[
 {points:[[92,123,-28],[110,77,-21],[122,37,-13],[116,1,7],[97,-15,16]],w:[17,34,36,24,.5],n:[.94,0,-.34],shade:.92},
 {points:[[75,144,-60],[94,97,-63],[104,52,-56],[102,11,-39],[86,-19,-18]],w:[17,41,42,29,.5],n:[.65,0,-.75],shade:.96},
 {points:[[51,148,-81],[68,100,-92],[80,53,-87],[77,9,-67],[62,-28,-46]],w:[15,43,44,28,.46],n:[.44,0,-.9],shade:.985},
 {points:[[32,151,-91],[42,99,-106],[50,51,-103],[48,1,-82],[33,-37,-55]],w:[14,44,44,29,.46],n:[.26,0,-1],shade:.97},
 {points:[[11,150,-95],[19,99,-115],[22,50,-111],[23,-6,-87],[13,-40,-60]],w:[16,38,38,27,.46],n:[0,0,-1],shade:.94}
];
const tail=[
 [[90,172,-69],[121,156,-89],[145,124,-109],[155,79,-117],[149,35,-118],[145,-12,-112],[157,-55,-108],[169,-96,-108],[164,-130,-96],[136,-158,-61]],
 [15,31,58,70,63,47,57,76,35,.5],[15,29,46,59,57,45,54,54,37,.46],[4,9,13,17,20,24,25,31,37,45]
];
const tailOuter=[
 [[110,165,-88],[140,145,-110],[172,114,-139],[184,73,-147],[174,29,-146],[154,-15,-138],[177,-57,-135],[198,-94,-138],[188,-128,-125],[153,-149,-94]],
 [5,10,7,4,4,6,9,8,5,.4],[4,6,5,4,3.5,5,7,6,4,.34],[0,6,13,17,22,29,36,43,49,54]
];
const tailInner=[
 [[103,163,-81],[120,140,-86],[137,108,-94],[137,71,-96],[125,20,-88],[118,-23,-81],[131,-69,-84],[138,-111,-86],[137,-144,-79]],
 [8,24,26,22,11,7,9,6,.4],[7,14,15,12,7,5,6,4,.35],[0,-7,-15,-19,-8,6,19,30,37]
];

function buildParts(fit,hair,detail='full',lod=0){
 if(Object.hasOwn(SHORT_CUTS,hair.style))return shortParts(fit,hair,lod).map(p=>({mirrored:false,contact:0,glint:0,...p,material:materials[p.material]}));
 const top=fit.anchor(0,0).position[1];
 const yShift=top*1000-222.7;
 const width=fit.anchor(75,90).position[0]/.0894;
 const depth=(fit.anchor(85,0).position[2]-fit.anchor(85,180).position[2])/.2143;
 const bob=hair.style==='bob-01',bun=hair.style==='bun-07',twins=hair.style==='twins-08';
 const parts=[];
 const add=(slot,g,material='hair',tint=1,mirrored=false,contact=0,glint=0)=>parts.push({slot,g,material:materials[material],tint,mirrored,contact,glint});
 const full=detail==='full';
 const [rings,sides,segments,section]=lod===0?(twins?[10,72,14,8]:[13,76,16,8]):lod===1?[10,40,10,6]:twins?[5,20,7,6]:[6,30,7,6];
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
  const angle=a*RAD,rearDistance=Math.PI-Math.abs(angle);
  const bobSeam=Math.min(Math.abs(rearDistance-(.49+.27*Math.sin(Math.PI*t)-.27*t)),
   Math.abs(rearDistance-(.98+.16*Math.sin(Math.PI*t)-.16*t)));
  const backField=angle*3+(twins?-3:1.85)*t*Math.sin(angle);
  const back=Math.exp(-(((bob?bobSeam:Math.sin(backField))/(bob?.10:.24))**2));
  const mix=smooth((azimuth-70)/45);
  return Math.sin(Math.PI*t*.85)**1.3*back*mix;
 }
 function crownShape([x,y,z],phi,t){
  const azimuth=Math.abs(signed(phi));
  const rear=smooth((azimuth-106)/64),front=1-smooth((azimuth-35)/57);
  const edge=smooth((t-.64)/.36),part=(1-smooth(t/.72));
  // The crown part leans forward. The lower rows follow the fitted skull.
  return [x+.003*part*frontSign,y-(bob?.032:.006)*edge*rear,
   z+.019*part+.008*Math.sin(Math.PI*t)*front-(bob?.022:.004)*edge*rear];
 }
 const cap=scalpCap(fit,{rings,sides,hem,tangentFlow:true,
  rim:(theta,phi)=>fit.anchor(theta,phi,-.004).position,
  offset(theta,phi,t){
   const rear=smooth((Math.abs(signed(phi))-85)/88);
   const wedge=Math.sin(Math.PI*t*.88);
   const underFringe=(1-smooth((Math.abs(signed(phi))-48)/36))*smooth((theta-20)/24);
   return .007+.011*(1-t)+wedge*(.009+rear*(bob?.019:.009))
    -(full?(bob?.0045:.0022)*relief(phi,t)+.004*underFringe:0);
  },
  shape:crownShape
 });
 add('scalp',cap,full?(bob?'bob':bun?'bun':'twins'):'hair',1,frontSign<0);
 function lock(slot,def,{sign=1,normal=[0,0,1],tint=1,material='hair',samples=segments,sides=section,crossSection='lens'}={}){
  const [points,w,d,twist=[0,0]]=def;
  const controlPoints=points.map(([x,y,z])=>[x*width*sign,y+yShift,z*depth].map(v=>v*.001));
  // A twist has opposite handedness across the mirror; its normal is a
  // direction, so the head frame's translation is irrelevant here.
  const g=loft({controlPoints,widthProfile:w.map(v=>v*.001*width),depthProfile:d.map(v=>v*.001*depth),
   rootNormal:[normal[0]*sign,normal[1],normal[2]],twistProfile:twist.map(v=>v*sign),smoothProfile:true,tangentFlow:true,crossSection,segments:samples,sides});
  add(slot,g,material,tint);
 }
 if(full){
  const {landmark,scale,panels}=FRINGES[hair.style];
  const scalp=frontDepth(fit.positions,fit.indices),crown=frontDepth(cap.positions,cap.indices);
  function fitDepth(x,y,z,t){
   const surface=Math.max(scalp(x,y)+.004,crown(x,y)-.002+.004*smooth(t/.25),
    crown(x,y+.012)-.015);
   const blend=Math.max(0,.011-Math.abs(z-surface))/.011;
   return Math.max(z,surface)+.00275*blend*blend;
  }
  function point([x,y,z]){
   return [(x-landmark[0])*scale*width*frontSign,(landmark[1]-y)*scale+10.36+yShift,z*depth].map(v=>v*.001);
  }
  for(const [i,{edge,contact}] of panels.entries()){
   const left=edge.map(row=>point(row[0])),right=edge.map(row=>point(row[1]));
   const g=fringePanel(left,right,edge.map(row=>row[2]*.001*depth),
    {segments:[16,9,4][lod],sides:[10,6,6][lod],fitDepth});
   add('front',g,'fringe',i===2?1.008:1,frontSign<0,contact,(i-1)*.092);
  }
 }
 if(full&&lod===0){
  const leftWisp=bob
   ?[[-86,171,66],[-119,131,58],[-146,80,47],[-150,44,40],[-130,24,48]]
   :bun?[[-86,171,66],[-119,130,60],[-145,78,54],[-142,38,61],[-123,17,73]]
   :[[-74,161,77],[-98,122,72],[-116,74,62],[-111,38,70],[-101,29,79]];
  lock('front',[leftWisp,[2,4.7,4.9,3.1,.4],[2.3,3.1,3,1.6,.4]],
   {sign:frontSign,normal:[0,0,1],tint:.98,samples:8,sides:6});
  if(twins)lock('front',[
   [[83,160,68],[104,124,65],[117,83,57],[112,42,66],[104,28,80]],
   [2,4.3,4.6,3,.4],[2.4,3,2.8,1.6,.4]
  ],{sign:frontSign,normal:[0,0,1],tint:.98,samples:8,sides:6});
 }
 if(bob){
  lock('front',featherLeft,{sign:frontSign,tint:.985,samples:segments-3});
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
  // This continuous shell forms the overlapping outer turns of the bun.
  // The raised inner winding closes the center of the rosette.
  const coilFit={anchor(theta,phi){
   const a=phi*RAD,r=theta*RAD,turn=a-.68*Math.sin(r);
   const lobe=(.5+.5*Math.cos(turn*7))**1.45;
   const ring=smooth((theta-23)/36)*(1-smooth((theta-101)/40));
   const oval=Math.sin(r)*(1+ring*(.096*lobe-.028));
   const spread=Math.sin(a)>0?112:83;
   const rear=-115-40*Math.cos(r)-ring*(3+15*lobe);
   return {position:[(8+spread*oval*Math.sin(a))*width*.001,
    (121+73*oval*Math.cos(a)+yShift)*.001,rear*depth*.001]};
  }};
  const coil=scalpCap(coilFit,{tangentFlow:true,rings:[15,9,6][lod],sides:[48,28,20][lod],hem:()=>157});
  add('tied',coil,'coil');
  const centerWinding={anchor(theta,phi){
   const a=phi*RAD,r=theta*RAD,oval=Math.sin(r);
   const turn=a+.16*oval;
   return {position:[(7+46*oval*Math.sin(turn)+9*oval*Math.cos(turn))*width*.001,
    (126+58*oval*Math.cos(turn)+yShift)*.001,
    (-146-28*Math.cos(r)+2*oval*Math.sin(turn*2))*depth*.001]};
  }};
  const center=scalpCap(centerWinding,{tangentFlow:true,rings:[8,6,3][lod],sides:[18,14,8][lod],hem:()=>154});
  add('tied',center,'coil',1.014);
  for(const sign of [-1,1]){
   const ribbonX=x=>33+sign*4+x;
   if(full&&lod<2)lock('ribbon',[
    [[ribbonX(3),72,-145],[ribbonX(sign*12),63,-149],[ribbonX(sign*19),47,-144],[ribbonX(sign*9),44,-138]],
    [6,18,21,8],[3.8,6.8,6.2,3.6],[0,11,18,29]
   ],{normal:[0,0,-1],material:'ribbon',samples:Math.max(4,segments-7)});
   lock('ribbon',[
    [[ribbonX(2),73,-145],[ribbonX(5),42,-143],[ribbonX(8),9,-137],[ribbonX(sign>0?16:-3),sign>0?-52:-45,sign>0?-136:-121]],
    [6,10,10,9],[2.8,3.2,3,2.1],[0,sign>0?21:-29,4,13]
   ],{normal:[0,0,-1],material:'ribbon',samples:Math.max(5,segments-7)});
  }
 }
 if(twins)for(const sign of [-1,1]){
  lock('tied',tail,{sign,normal:[.22,0,1],samples:segments+(lod===0?6:4)});
  if(full){
   if(lod<2)lock('tied',tailOuter,{sign,normal:[.56,0,-1],tint:.96,samples:segments+1});
   if(lod<2)lock('tied',tailInner,{sign,normal:[.18,0,1],tint:1.012,samples:segments+1});
   lock('tied',[[[90,164,-59],[104,180,-76],[114,185,-83],[124,175,-90],[119,159,-92]],
    [10,26,29,25,5],[8,22,23,20,4],[0,6,13,21,28]],{sign,normal:[.65,0,1]});
   lock('ribbon',[[[109,165,-78],[119,171,-79],[129,177,-88],[127,180,-92],[115,171,-84]],
    [6,16,21,14,4],[4,9,11,8,3],[9,16,29,47,67]],
    {sign,normal:[.7,0,1],material:'ribbon',samples:Math.max(5,segments-8)});
   if(lod<2)lock('ribbon',[[[108,170,-80],[112,165,-77],[114,157,-77],[116,154,-84]],
    [4,11,12,5],[3,8,7,4],[3,7,11,16]],
    {sign,normal:[.65,0,1],material:'ribbon',crossSection:'ellipse',samples:5});
   lock('ribbon',[[[111,165,-80],[121,158,-75],[130,149,-82],[126,138,-90],[115,154,-88]],
    [7,19,24,17,5],[5,8,10,7,3],[4,13,19,27]],{sign,normal:[.79,0,1],material:'ribbon',samples:Math.max(4,segments-9)});
   if(lod<2)lock('ribbon',[[[109,159,-81],[107,140,-85],[108,123,-91],[112,116,-95]],
    [9,8,7,3],[4,3,3,2],[0,8,15,19]],{sign,normal:[.65,0,1],material:'ribbon',samples:Math.max(4,segments-9)});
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
 for(const {slot,g,material,tint,mirrored,contact,glint} of parts){
  positions.set(g.positions,vertex*3);
  normals.set(g.normals,vertex*3);
  const rootStrength=slot==='tied'?.16:slot==='middle'||slot==='back'?.12:.075;
  for(let i=0;i<g.positions.length/3;i++){
   const u=g.uv[i*2],t=g.uv[i*2+1];
   const rootShade=material>=2&&material!==materials.fringe?1:1-rootStrength*(1-smooth(t/.36));
   const clumpEdge=material===0?.05*(1-Math.abs(Math.sin(2*Math.PI*u)))**2:0;
   // Darken the tucked shoulder of each overlap, fading out before the tips.
   const tuck=Math.max(0,Math.cos(2*Math.PI*u)*contact*(mirrored?-1:1))
    *smooth((t-.23)/.24)*(1-smooth((t-.79)/.21));
   const at=vertex+i,fiber=g.flow.subarray(i*3,i*3+3);
   surface.set([t,mirrored?1-u:u,material+glint],at*3);
   flow.set([fiber[0],fiber[1],fiber[2],tint*rootShade*(1-clumpEdge-tuck)],at*4);
  }
  for(const id of g.indices)indices[index++]=vertex+id;
  vertex+=g.positions.length/3;
 }
 return {positions,normals,surface,flow,indices,pivot:fit.pivot,units:fit.units};
}


export function buildHair(body,hair,{detail='full',lod=0}={}){
 return assembleHair(studioHead(body),hair,detail,lod);
}

export const buildHairLevel=(fit,hair,lod)=>assembleHair(fit,hair,'full',lod);
export function buildHairLevels(fit,hair){
 return [0,1,2].map(lod=>assembleHair(fit,hair,'full',lod));
}

import {loft,scalpCap,studioHead} from './geometry.js';

const RAD=Math.PI/180;
const materials={hair:0,ribbon:1,bob:2,bun:3,twins:4};
function interpolate(keys,x){
 const end=keys.findIndex(([at])=>at>=x);
 if(end<=0)return keys[end===0?0:keys.length-1][1];
 const [a,lo]=keys[end-1],[b,hi]=keys[end],t=(x-a)/(b-a);
 return lo+(hi-lo)*t*t*(3-2*t);
}

// Authored in head-local millimetres. The loose lengths are measured from
// the crown, so changing the head frame leaves the facial mesh untouched.
const centerFringe=[
 [[-8,229,46],[-15,219,85],[-18,190,116],[-16,155,134],[-7,120,139],[18,91,130]],
 [8,42,53,51,30,.40],[5,12,15,14,9,.42],[0,-4,-7,-10,-17,-24]
];
const leftSweep=[
 [[-10,228,47],[-35,218,83],[-60,184,108],[-79,150,118],[-95,113,112],[-111,83,100],[-143,79,82]],
 [8,48,66,63,48,25,.42],[5,11,14,16,14,7,.43],[10,10,9,14,21,27,20]
];
const rightSweep=[
 [[-3,228,49],[22,220,85],[48,191,111],[72,154,125],[96,122,121],[115,105,101],[145,111,87]],
 [8,48,68,66,51,27,.42],[5,12,15,15,12,7,.43],[0,2,5,8,13,16,22]
];
const tiedLeft=[
 [[-10,228,46],[-37,216,84],[-61,185,108],[-78,148,116],[-92,113,110],[-95,78,83],[-84,55,77]],
 [8,44,65,61,48,25,.42],[5,11,14,15,14,9,.43],[10,10,9,14,19,24,20]
];
const tiedSweep=[
 [[-3,228,50],[21,220,86],[44,191,113],[65,153,124],[85,121,123],[99,101,106],[105,106,89]],
 [8,48,67,62,46,24,.42],[5,12,15,15,12,7,.43],[0,2,4,7,12,16,21]
];
const flyaway=[
 [[1,234,47],[-5,252,54],[-24,270,72],[-51,271,94],[-77,257,114],[-89,239,125]],
 [6,11,13,11,6,.45],[4,7,7,6,3.5,.45],[12,-2,-11,-17,-22,-24]
];
const behindEar=[
 [[86,172,-18],[98,125,-12],[112,76,-12],[117,28,-9],[112,-12,20],[87,-42,42]],
 [14,39,50,46,26,.6],[10,21,25,20,12,.55],[0,9,13,13,17,21]
];
const looseLock=[
 [[82,177,73],[95,151,85],[99,112,83],[96,69,73],[89,21,68],[75,-19,71],[61,-42,73]],
 [9,24,32,28,20,9,.55],[6,12,15,13,9,5,.55],[8,7,6,2,-5,-8,-10]
];
const bobHem=[
 [[43,153,-81],[64,104,-87],[79,62,-87],[84,27,-76],[80,-12,-58],[65,-41,-45]],
 [15,48,50,43,25,.6],[10,20,27,23,12,.55],[15,15,10,4,-5,-15]
];
const napeLayer=[
 [[6,152,-85],[15,118,-105],[20,78,-113],[22,30,-100],[17,-13,-73],[5,-43,-50]],
 [19,45,51,46,34,.75],[10,19,24,23,19,.6],[0,4,9,13,18]
];
const tail=[
 [[98,167,-40],[121,157,-58],[145,126,-78],[151,80,-87],[149,35,-79],[143,-18,-71],[160,-69,-80],[161,-111,-96],[144,-143,-91],[128,-154,-77]],
 [19,30,48,56,53,49,59,52,26,.65],[18,30,47,51,51,49,56,45,22,.6],[4,9,17,21,26,33,42,52,65,72]
];
const tailOuter=[
 [[108,162,-45],[135,141,-65],[163,107,-88],[174,60,-91],[162,20,-87],[167,-34,-86],[184,-83,-98],[178,-122,-104],[154,-140,-102]],
 [7,13,12,7,9,12,10,8,.42],[6,9,9,6,6,9,8,6,.42],[0,6,13,17,22,29,36,43,50]
];
const tailInner=[
 [[104,163,-27],[118,142,-44],[125,99,-55],[125,59,-53],[122,16,-50],[125,-34,-51],[138,-82,-63],[130,-115,-70],[134,-132,-77]],
 [10,21,24,22,18,19,20,13,.55],[7,15,17,15,12,13,12,8,.55],[0,-7,-15,-19,-8,6,19,30,37]
];

function buildParts(fit,hair,detail='full',lod=0){
 const top=fit.anchor(0,0).position[1];
 const yShift=top*1000-222.7;
 const width=fit.anchor(75,90).position[0]/.0894;
 const depth=(fit.anchor(85,0).position[2]-fit.anchor(85,180).position[2])/.2143;
 const bob=hair.style==='bob-01',bun=hair.style==='bun-07',twins=hair.style==='twins-08';
 const parts=[];
 const add=(slot,g,material='hair',tint=1)=>parts.push({slot,g,material:materials[material],tint});
 const full=detail==='full';
 const [rings,sides,segments,section]=lod===0?[18,48,15,8]:lod===1?[10,32,9,6]:[6,24,5,6];
 const hem=phi=>{
  const azimuth=Math.min(phi,360-phi);
  const lower=interpolate(bob?
   [[0,71],[13,73],[28,70],[47,76],[62,85],[84,95],[100,110],[124,131],[149,144],[180,149]]:
   [[0,71],[13,73],[28,70],[47,76],[62,84],[77,91],[88,88],[101,109],[124,134],[156,144],[180,148]],azimuth);
  const scallop=bob?2.8*Math.cos(phi*RAD*12)+1.9*Math.sin(phi*RAD*19):.8*Math.cos(phi*RAD*18);
  return lower+scallop*Math.max(0,(azimuth-112)/68);
 };
 function furrows(phi,t){
  const azimuth=Math.min(phi,360-phi);
  const mask=Math.max(0,Math.min(1,(azimuth-58)/43))*Math.sin(Math.PI*t*.84)**1.2;
  // Grazing relief follows the long fall of the bob. The tied crowns fan
  // toward the tie locations. The twin part meets at the rear centerline.
  const field=bob?phi*RAD*5+.95*t*Math.sin(phi*RAD):
   phi*RAD*3.5+(twins?-3.7:2.2)*t*Math.sin(phi*RAD);
  const crease=Math.exp(-((Math.abs(Math.sin(field))/.22)**2));
  const part=twins?Math.exp(-(((azimuth-180)/2.6)**2))*Math.sin(Math.PI*t*.86):0;
  return mask*crease+part*.55;
 }
 const smoothFit={...fit,anchor(theta,phi,offset){
  const anchor=fit.anchor(theta,phi,offset);
  if(!theta||lod>0)return anchor;
  // Average the surface area around each scalp sample without clipping
  // through the original head's small temple and crown irregularities.
  const shift=[
   fit.anchor(theta,phi-4,offset),fit.anchor(theta,phi+4,offset)
  ].reduce((sum,p)=>sum+Math.hypot(...p.position.map((v,i)=>v-fit.center[i])),0)/2;
  const radius=Math.hypot(...anchor.position.map((v,i)=>v-fit.center[i]));
  const delta=Math.max(-.002,(shift-radius)*.64);
  anchor.position=anchor.position.map((v,i)=>v+anchor.normal[i]*delta);
  return anchor;
 }};
 const cap=scalpCap(smoothFit,{rings,sides,hem,rim:(theta,phi)=>fit.anchor(theta,phi,-.004).position,offset(theta,phi,t){
  const rear=(1-Math.cos(phi*RAD))*.5;
  const crown=1-t*t*(.36-.13*rear);
  const spread=Math.sin(theta*RAD)**2;
  const offset=.010+crown*.008+spread*rear*(bob?.024:.011)-(full?.0028*furrows(phi,t):0);
  const rim=Math.max(0,(t-.78)/.22);
  const rimFade=bob?.33:.91;
  return offset*(1-rimFade*rim*rim);
 },shape([x,y,z],phi,t){
  const edge=Math.max(0,(t-.64)/.36)**2;
  const rear=Math.max(0,-Math.cos(phi*RAD));
  // Keep the extended nape outside the shaft of the neck.
  return [x,y-(bob?.055:.004)*edge*rear,z-(bob?.022:0)*edge*rear];
 }});
 add('scalp',cap,full?(bob?'bob':bun?'bun':'twins'):'hair');
 const frontSign=hair.front==='mirrored'?-1:1;
 function lock(slot,def,{sign=1,normal=[0,0,1],tint=1,material='hair',samples=segments}={}){
  const [points,w,d,twist=[0,0]]=def;
  const controlPoints=points.map(([x,y,z])=>[x*width*sign,y+yShift,z*depth].map(v=>v*.001));
  // A twist has opposite handedness across the mirror; its normal is a
  // direction, so the head frame's translation is irrelevant here.
  const g=loft({controlPoints,widthProfile:w.map(v=>v*.001*width),depthProfile:d.map(v=>v*.001*depth),
   rootNormal:[normal[0]*sign,normal[1],normal[2]],twistProfile:twist.map(v=>v*sign),segments:samples,sides:section});
  add(slot,g,material,tint);
 }
 if(full&&lod<2){
  lock('front',[
   [[-9,228,56],[-25,215,92],[-39,184,117],[-52,155,128],[-67,125,122],[-78,102,108]],
   [6,27,39,31,16,.45],[5,10,10,8,5,.43],[0,4,10,13,15,19]
  ],{sign:frontSign,tint:.995,samples:segments-2});
  lock('front',[
   [[1,228,56],[19,215,95],[33,183,122],[46,155,133],[56,135,131],[63,120,118]],
   [6,31,41,35,17,.45],[5,9,10,10,6,.43],[0,-5,-7,-5,0,5]
  ],{sign:frontSign,tint:1.005,samples:segments-2});
 }
 lock('front',bob?leftSweep:tiedLeft,{sign:frontSign,tint:.99});
 lock('front',bob?rightSweep:tiedSweep,{sign:frontSign});
 lock('front',centerFringe,{sign:frontSign,tint:1.018});
 for(const sign of [-1,1]){
  if(bob){
   lock('middle',behindEar,{sign,normal:[.82,0,-.22],tint:.94});
   lock('back',bobHem,{sign,normal:[.46,0,-1],tint:.94});
   if(lod<2)lock('back',napeLayer,{sign,normal:[0,0,-1],tint:.97});
   if(full&&lod<2)lock('back',[
    [[77,144,-41],[94,107,-56],[98,72,-54],[101,56,-45],[113,49,-34]],
    [11,33,40,26,.45],[7,15,17,13,.45],[0,8,14,20,26]
   ],{sign,normal:[.8,0,-.5],tint:.985,samples:segments-2});
  }else{
   lock('middle',looseLock,{sign,normal:[.33,0,1],tint:.96});
  }
 }
 if(bun){
  const bunOffset=27;
  lock('tied',[
   [[bunOffset,181,-90],[bunOffset-4,159,-113],[bunOffset,126,-123],[bunOffset+5,92,-116],[bunOffset+5,66,-97]],
   [12,103,153,114,9],[13,62,83,68,8],[2,9,15,23,30]
  ],{normal:[0,0,-1],tint:.98,samples:segments+4});
  if(full){
   const count=lod===2?3:lod===1?5:6;
   for(let i=0;i<count;i++){
    const a=i*2*Math.PI/count;
    const curl=(r,delta,z)=>[bunOffset+Math.cos(a+delta)*r,123+Math.sin(a+delta)*r,z];
    lock('tied',[[curl(42,-.54,-109),curl(53,-.29,-117),curl(59,.08,-128),curl(55,.49,-138),curl(39,.78,-147)],
     [8,28,36,30,3],[6,14,17,13,2.2],[11,16,22,28,35]],
     {normal:[0,0,-1],tint:i%2===0?1:.98,samples:Math.max(4,segments-5)});
   }
   lock('tied',[
    [[70,162,-96],[100,153,-107],[122,126,-116],[113,103,-121],[80,87,-128]],
    [8,32,46,33,.6],[6,22,28,22,.6],[22,25,21,9,0]
   ],{normal:[.5,0,-1],tint:1.01,samples:segments});
   lock('tied',[
    [[36,164,-124],[55,143,-142],[54,114,-152],[30,96,-148],[4,99,-138],[-12,116,-126]],
    [8,44,66,55,34,1],[6,20,24,23,14,1],[1,11,27,31,17,0]
   ],{normal:[0,0,-1],tint:1.025,samples:segments+2});
  }
  if(full)for(const sign of [-1,1]){
   if(lod<2)lock('ribbon',[[[5,73,-127],[13,57,-133],[16,38,-129],[5,46,-124]].map(([x,y,z])=>[x+bunOffset*sign,y,z]),
    [7,23,20,4],[5,7,6,3],[0,16,31,39]],{sign,normal:[0,0,-1],material:'ribbon',samples:Math.max(4,segments-4)});
   lock('ribbon',[[[3,69,-125],[8,40,-128],[5,9,-125],[9,-30,-117]].map(([x,y,z])=>[x+bunOffset*sign,y,z]),
    [8,11,12,8],[2.8,3.5,3.8,2.5],[9,17,21,13]],{sign,normal:[0,0,-1],material:'ribbon'});
  }
 }
 if(twins)for(const sign of [-1,1]){
  lock('tied',tail,{sign,normal:[.22,0,1],samples:segments+(lod===0?6:4)});
  if(full){
   if(lod<2)lock('tied',tailOuter,{sign,normal:[.56,0,-1],tint:.96,samples:segments+1});
   if(lod<2)lock('tied',tailInner,{sign,normal:[.18,0,1],tint:1.012,samples:segments+1});
   lock('tied',[[[93,161,-35],[104,177,-38],[114,181,-44],[124,168,-49],[118,153,-52]],
    [10,29,32,27,5],[8,23,25,21,4],[0,6,13,21,28]],{sign,normal:[0,0,1]});
   lock('ribbon',[[[108,163,-37],[120,161,-31],[134,168,-39],[133,179,-48]],
    [8,18,26,17],[5,8,11,6],[9,14,22,28]],{sign,normal:[.4,0,1],material:'ribbon',samples:Math.max(4,segments-9)});
   lock('ribbon',[[[109,162,-38],[121,151,-34],[130,139,-34],[128,133,-41]],
    [7,25,29,15],[5,7,6,3],[4,13,17,27]],{sign,normal:[.5,0,1],material:'ribbon',samples:Math.max(4,segments-9)});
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
 const indices=new Uint16Array(parts.reduce((n,{g})=>n+g.indices.length,0));
 let vertex=0,index=0;
 for(const {g,material,tint} of parts){
  positions.set(g.positions,vertex*3);
  normals.set(g.normals,vertex*3);
  for(let i=0;i<g.positions.length/3;i++){
   surface.set([g.uv[i*2+1],material>=2?g.uv[i*2]:tint,material],(vertex+i)*3);
  }
  for(const id of g.indices)indices[index++]=vertex+id;
  vertex+=g.positions.length/3;
 }
 return {positions,normals,surface,indices,pivot:fit.pivot,units:fit.units};
}


export function buildHair(body,hair,{detail='full',lod=0}={}){
 return assembleHair(studioHead(body),hair,detail,lod);
}

export function buildHairLevels(body,hair){
 const fit=studioHead(body);
 return [0,1,2].map(lod=>assembleHair(fit,hair,'full',lod));
}

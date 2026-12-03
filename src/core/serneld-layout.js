import {surfacePolicy} from './world-placement.js';

export const sanctuaryId='serneld-sanctuary';
export const sanctuaryArrival={x:-140,z:-34,lookAt:[-154,-34]};
export const caveReturn={x:53.8,z:-33,lookAt:[60,-33]};
export const serneldHabitats=[
 {id:'camp',x:30,z:-35,yaw:0,variant:'roadside'},
 {id:'west-shrine',x:-30,z:-31,yaw:.48,variant:'shrine'},
 {id:'edge-camp',x:-36,z:27,yaw:-.66,variant:'waystop'}
];
export function habitatPoint(site,x,z,heading=0){
 const c=Math.cos(site.yaw),s=Math.sin(site.yaw);
 return {x:site.x+x*c+z*s,z:site.z-x*s+z*c,yaw:site.yaw+heading};
}
export function habitatStations(site){
 const station=(x,z,heading)=>({...habitatPoint(site,x,z,heading),approach:habitatPoint(site,x,1.29,heading)});
 return {
  mending:station(.5,-1.56,Math.PI),
  sorting:station(2.71,.31,Math.PI),
  masonry:station(-2.24,-1.11,Math.PI),
  rest:station(-.95,.82,2.33)
 };
}
const camp=serneldHabitats[0];
export const storySites={
 law:{x:15,z:-44},journal:{x:48,z:-34.6},throne:{x:57.1,z:-35.7},
 hearth:{x:30,z:-35},leftBrazier:{x:49,z:-36.35},rightBrazier:{x:49,z:-29.65},
 portal:{x:59,z:-33},exit:{x:-138,z:-34},seal:{x:-154.8,z:-34},trade:{x:12,z:7},repair:habitatPoint(camp,.5,-2.02)
};
const transform=(position,rotation=[0,0,0],scale=[1,1,1])=>({position,rotation,scale});
export const serneldDais=[
 {radius:2.85,top:2.72,h:.13,offset:-.48},
 {radius:2.52,top:2.42,h:.125,offset:-.51},
 {radius:2.08,top:1.94,h:.12,offset:-.58},
 {radius:1.84,top:1.75,h:.086,offset:-.53}
];
export const serneldGate={x:58,z:-33,bottom:12,openingWidth:4.5,spring:2.7,rise:1.78};
const stoneWall=surfacePolicy({support:false,climb:'none'});
const box=(id,size,position,material='wall',physics='solid',rotation=[0,0,0])=>({id,shape:{type:'box',size},transform:transform(position,rotation),physics,material,...physics==='solid'&&{policy:stoneWall}});
const pillar=(id,[x,y,z],radius,height,material='trim')=>({id,shape:{type:'cylinder',radius,height},transform:transform([x,y,z]),physics:'solid',material,policy:stoneWall});
const boulder=(id,position,scale,seed)=>({id,shape:{type:'rock',seed},transform:transform(position,[0,.6,.12],scale),material:'rock',physics:'solid',policy:surfacePolicy()});
const siteBox=(id,key,size,y,material='trim')=>box(id,size,[storySites[key].x,y,storySites[key].z],material);
export const serneldPads=[
 {id:'serneld-cave-floor',h:12,surface:'natural',poly:[[22,-47],[74,-47],[74,-19],[22,-19]]},
 {id:'serneld-cave-pavement',h:12,surface:'stone',poly:[[37,-38.5],[63,-38.5],[63,-27.5],[37,-27.5]]},
 {id:'serneld-sanctuary-floor',h:12,surface:'stone',poly:[[-171,-49],[-134,-49],[-134,-19],[-171,-19]]}
];

export function createSerneldPlacements(){
 const field=[
  box('serneld-law-fragment',[1.05,.6,.26],[15,12.32,-44],'trim','solid',[0,.35,0]),
  box('serneld-shallow-crest',[2.5,.21,2],[17,12.105,-39.8],'floor','decorative',[0,-.2,0]),
  ...serneldHabitats.flatMap(site=>{
   const block=(id,w,h,d,x,y,z)=>{
    const point=habitatPoint(site,x,z);
    return {...box('serneld-'+site.id+'-'+id,[w,h,d],[point.x,12+y,point.z],'trim','solid',[0,site.yaw,0]),hiddenMesh:true};
   };
   return [
    block('workbench',1.19,.66,.59,.5,.33,-2.22),
    block('ruin-base',1.11,.97,.55,-2.28,.485,-1.83),
    block('ruin-pier',.64,1.62,.64,-3.38,.81,-2.61),
    block('salvage-rack',.96,.65,.5,2.71,.325,-.47),
    ...(site.variant==='shrine'?[block('shrine-remnant',3.42,.87,.56,-1.82,.435,-3.97)]:[]),
    ...[[-.42,-2.91],[2.08,-2.91],[-.47,-1.19],[2.12,-1.25]].map(([x,z],i)=>block('shelter-post-'+i,.14,2.1,.14,x,1.05,z))
   ];
  }),
  boulder('serneld-cave-mouth-north',[36,13.9,-39.4],[5.8,5.8,6],331),
  boulder('serneld-cave-mouth-south',[38,14.1,-26.9],[6.5,5.5,5.9],172),
  boulder('serneld-ridge-outer',[51,15.3,-41.5],[17,6,4.4],714),
  boulder('serneld-ridge-end',[65,15.2,-33],[4.8,7,9.9],281),
  box('serneld-cave-wall-north',[25,5.72,.9],[49.5,14.86,-38.2]),
  box('serneld-cave-wall-south',[25,5.72,.9],[49.5,14.86,-27.8]),
  box('serneld-cave-loft',[25,.62,11.3],[49.5,17.98,-33],'rock'),
  box('serneld-cave-end',[.7,5.72,11],[62.2,14.86,-33]),
  ...[39,45,55,61].flatMap((x,i)=>[
   pillar('serneld-rib-a-'+i,[x,14.15,-37.35],.39,4.3,'rock'),
   pillar('serneld-rib-b-'+i,[x,14.15,-28.65],.42,4.3,'rock')
  ]),
  siteBox('serneld-journal-desk','journal',[1.1,.7,.55],12.35,'wood'),
  siteBox('serneld-throne-stele','throne',[.55,1.36,.23],12.68),
  ...['leftBrazier','rightBrazier'].map((key,i)=>pillar('serneld-brazier-'+i,[storySites[key].x,12.4,storySites[key].z],.40,.80)),
  ...[-1,1].map(k=>({...box('serneld-gate-side-'+k,[.99,5.79,2.86],[serneldGate.x,14.895,serneldGate.z+k*3.68],'trim'),hiddenMesh:true})),
  {...box('serneld-gate-crown',[.99,1.25,4.53],[serneldGate.x,16.99,serneldGate.z],'trim'),hiddenMesh:true}
 ];
 const gate=[{...box('serneld-gate-door',[.54,3.5,serneldGate.openingWidth],[serneldGate.x,13.75,serneldGate.z],'wall'),hiddenMesh:true}];
 const sanctuary=[
  box('serneld-chamber-side-a',[29,5.8,.8],[-151.5,14.9,-42]),
  box('serneld-chamber-side-b',[29,5.8,.8],[-151.5,14.9,-26]),
  box('serneld-chamber-end-a',[.8,5.8,16],[-166,14.9,-34]),
  box('serneld-chamber-end-b',[.8,5.8,16],[-137,14.9,-34]),
  box('serneld-chamber-vault',[30,.8,17],[-151.5,17.8,-34]),
  ...serneldDais.map(({radius,h,offset},i)=>{
   const base=serneldDais.slice(0,i).reduce((sum,t)=>sum+t.h,12);
   return {...pillar('serneld-dais-'+i,[-157.5+offset,base+h*.5,-34],radius,h),policy:surfacePolicy({climb:'none'}),hiddenMesh:true};
  }),
  {...box('serneld-throne-back',[.48,3.52,1.66],[-158.18,13.76,-34],'trim'),hiddenMesh:true},
  {...box('serneld-throne-seat',[.92,.56,1.58],[-157.71,12.54,-34],'trim'),hiddenMesh:true},
  ...[-1,1].map(k=>({...box('serneld-throne-arm-'+k,[1.17,1.24,.35],[-157.63,12.61,-34+k*.88],'trim'),hiddenMesh:true})),
  ...[-143,-149,-154,-161].flatMap((x,i)=>[
   pillar('serneld-chamber-north-'+i,[x,14.8,-39.6],.42,5.6),
   pillar('serneld-chamber-south-'+i,[x,14.8,-28.4],.42,5.6)
  ])
 ];
 return {field,gate,sanctuary};
}

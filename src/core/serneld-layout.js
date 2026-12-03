import {surfacePolicy} from './world-placement.js';

export const sanctuaryId='serneld-sanctuary';
export const sanctuaryArrival={x:-140,z:-34,lookAt:[-154,-34]};
export const caveReturn={x:53.8,z:-33,lookAt:[60,-33]};
export const storySites={
 law:{x:15,z:-44},journal:{x:48,z:-34.6},throne:{x:57.1,z:-35.7},
 hearth:{x:30,z:-35},leftBrazier:{x:49,z:-36.35},rightBrazier:{x:49,z:-29.65},
 portal:{x:59,z:-33},exit:{x:-138,z:-34},seal:{x:-154.8,z:-34},trade:{x:12,z:7},repair:{x:30.5,z:-37.28}
};
const transform=(position,rotation=[0,0,0],scale=[1,1,1])=>({position,rotation,scale});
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
  box('serneld-camp-lee',[.45,1.1,2.6],[28.55,12.55,-35.7],'rock'),
  box('serneld-camp-bench',[2.6,.42,.48],[30.5,12.21,-38],'wood'),
  box('serneld-camp-banner-post',[.12,2.65,.12],[31.9,13.325,-35.9],'wood'),
  box('serneld-camp-banner',[.94,1.36,.064],[32.29,13.75,-35.9],'cloth','decorative'),
  ...Array.from({length:8},(_,i)=>{const a=i*Math.PI/4;return box('serneld-hearth-'+i,[.24,.16,.25],[30+.65*Math.cos(a),12.08,-35+.65*Math.sin(a)],'trim','decorative',[0,-a,0]);}),
  box('serneld-hearth-logs-a',[.17,.14,.87],[30,12.15,-35],'wood','decorative',[0,.9,0]),
  box('serneld-hearth-logs-b',[.17,.14,.78],[30,12.20,-35],'wood','decorative',[0,-.74,0]),
  boulder('serneld-cave-mouth-north',[36,13.9,-39.4],[5.8,5.8,6],331),
  boulder('serneld-cave-mouth-south',[38,14.1,-26.9],[6.5,5.5,5.9],172),
  boulder('serneld-ridge-outer',[51,15.3,-41.5],[17,6,4.4],714),
  boulder('serneld-ridge-end',[65,15.2,-33],[4.8,7,9.9],281),
  box('serneld-cave-wall-north',[25,4.7,.9],[49.5,14.35,-38.2]),
  box('serneld-cave-wall-south',[25,4.7,.9],[49.5,14.35,-27.8]),
  box('serneld-cave-loft',[25,.62,11.3],[49.5,16.5,-33],'rock'),
  box('serneld-cave-end',[.7,4.7,11],[62.2,14.35,-33]),
  ...[39,45,55,61].flatMap((x,i)=>[
   pillar('serneld-rib-a-'+i,[x,14.15,-37.35],.39,4.3,'rock'),
   pillar('serneld-rib-b-'+i,[x,14.15,-28.65],.42,4.3,'rock')
  ]),
  siteBox('serneld-journal-desk','journal',[1.1,.7,.55],12.35,'wood'),
  siteBox('serneld-throne-stele','throne',[.55,1.36,.23],12.68),
  ...['leftBrazier','rightBrazier'].map((key,i)=>pillar('serneld-brazier-'+i,[storySites[key].x,12.4,storySites[key].z],.40,.80)),
  box('serneld-gate-lintel',[.65,.75,5.6],[58,15.55,-33],'trim'),
  box('serneld-gate-side-a',[.7,3.4,3.25],[58,13.7,-36.52],'trim'),
  box('serneld-gate-side-b',[.7,3.4,3.25],[58,13.7,-29.48],'trim')
 ];
 const gate=[box('serneld-gate-door',[.56,3.5,3.83],[58,13.75,-33],'wall')];
 const sanctuary=[
  box('serneld-chamber-side-a',[29,5.8,.8],[-151.5,14.9,-42]),
  box('serneld-chamber-side-b',[29,5.8,.8],[-151.5,14.9,-26]),
  box('serneld-chamber-end-a',[.8,5.8,16],[-166,14.9,-34]),
  box('serneld-chamber-end-b',[.8,5.8,16],[-137,14.9,-34]),
  box('serneld-chamber-vault',[30,.8,17],[-151.5,17.8,-34]),
  box('serneld-throne-back',[.42,2.34,1.65],[-158,13.18,-34],'trim'),
  box('serneld-throne-seat',[.92,.52,1.58],[-157.55,12.26,-34],'trim'),
  box('serneld-dais',[4.2,.16,6.3],[-157.5,12.08,-34],'floor','decorative'),
  ...[-143,-149,-154,-161].flatMap((x,i)=>[
   pillar('serneld-chamber-north-'+i,[x,14.8,-39.6],.42,5.6),
   pillar('serneld-chamber-south-'+i,[x,14.8,-28.4],.42,5.6)
  ])
 ];
 return {field,gate,sanctuary};
}

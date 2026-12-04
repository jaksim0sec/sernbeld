import {surfacePolicy} from './world-placement.js';

export const serneldLawSite={x:15,z:-44};

const transform=(position,rotation=[0,0,0],scale=[1,1,1])=>({position,rotation,scale});
const stoneWall=surfacePolicy({support:false,climb:'none'});
const box=(id,size,position,material='wall',physics='solid',rotation=[0,0,0])=>({id,shape:{type:'box',size},transform:transform(position,rotation),physics,material,...physics==='solid'&&{policy:stoneWall}});
// The outdoor inscription and lookout stone belong to the scout encounter.
export const serneldFieldPlacements=[
  box('serneld-law-fragment',[1.05,.6,.26],[serneldLawSite.x,12.32,serneldLawSite.z],'trim','solid',[0,.35,0]),
  box('serneld-shallow-crest',[2.5,.21,2],[17,12.105,-39.8],'floor','decorative',[0,-.2,0])
];

// A retired interior save points at coordinates that now belong to ordinary terrain.
export function isRetiredSerneldInterior(position){
 if(!Array.isArray(position)||position.length!==3||!position.every(Number.isFinite))return false;
 const [x,,z]=position;
 return x>-166&&x<-137&&z>-42&&z<-26;
}

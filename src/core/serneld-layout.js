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

/* Reference: sernbeld_wind_temple_lab_v3.html.
 * Coordinates refer to the actual corrected highlands, not the lab's mesa.
 * Keep surface architecture independent of the retired dungeon and camps. */
export const highlandRuinSites=Object.freeze([
 ['west-gate',-266,-706,12,.22,'gate'],
 ['outer-remains',38,-659,10,.18,'fragments'],
 ['public-circle',348,-634,24,.15,'plaza'],
 ['north-gallery',400,-702,23,-.28,'gallery'],
 ['ridge-avenue',487,-620,20,.45,'avenue'],
 ['east-temple',717,-570,20,-.3,'rect'],
 ['great-circle',916,-542,34,.28,'great'],
 ['observatory',862,-366,12,-.3,'tholos']
].map(([id,x,z,r,yaw,kind])=>Object.freeze({id,x,z,r,yaw,kind})));

export function createHighlandRuins(height,water=()=>-Infinity){
 const batches=[],policy=surfacePolicy(),tau=Math.PI*2;
 for(const site of highlandRuinSites){
  const {id,x,z,r,yaw,kind}=site,c=Math.cos(yaw),s=Math.sin(yaw);
  const world=(u,v)=>[x+u*c+v*s,z-u*s+v*c],h=(u,v)=>height(...world(u,v));
  const pts=[];
  for(let u=-r;u<=r+.01;u+=r/4)for(let v=-r;v<=r+.01;v+=r/4)if(Math.hypot(u,v)<=r+.01)pts.push([u,v]);
  const hs=pts.map(([u,v])=>h(u,v));
  if(hs.some((y,i)=>!Number.isFinite(y)||y<2||water(...world(...pts[i]),y)>=y-.05))continue;
  if(kind!=='fragments'&&Math.max(...hs)-Math.min(...hs)>3.2)continue;
  const parts=[];let n=0;
  function put(shape,u,y,v,m='ruin-stone',rot=[0,0,0],physics='solid'){
   const [px,pz]=world(u,v);
   parts.push({id:'highland-'+id+'-'+String(++n).padStart(3,'0'),shape,physics,transform:{position:[px,y,pz],rotation:rot[0]===Math.PI/2?[Math.PI/2,0,rot[2]-yaw-rot[1]]:[rot[0],yaw+rot[1],rot[2]],scale:[1,1,1]},material:m,...(physics==='solid'?{policy}:{})});
  }
  const b=(u,y,v,w,ht,d,m='ruin-stone',a=0,physics='solid')=>put({type:'box',size:[w,ht,d]},u,y+ht/2,v,m,[0,a,0],physics);
  const cyl=(u,y,v,rr,ht,m='ruin-stone')=>put({type:'cylinder',radius:rr,height:ht},u,y+ht/2,v,m);
  const lathe=(u,y,v,profile,m='ruin-stone',flutes=0,segments=32,physics='solid')=>put({type:'lathe',profile,flutes,segments},u,y,v,m,[0,0,0],physics);
  const arc=(u,y,v,inner,outer,depth,start=0,length=Math.PI,rot=[0,0,0],m='ruin-stone')=>put({type:'arch',inner,outer,depth,start,length,segments:Math.max(8,Math.ceil(length*9))},u,y,v,m,rot);
  const onGround=(u,v,w,d,ht,a=0,m='ruin-stone')=>b(u,h(u,v)-.5,v,w,ht+.5,d,m,a);
  function col(u,v,g,k,shaft,intact){
   const rr=1.15*k,base=1.05*k;
   b(u,g,v,3*k,.35*k,3*k,'ruin-trim');
   lathe(u,g+.35*k,v,[[0,0],[rr*1.27,0],[rr*1.27,.15*k],[rr*1.1,.3*k],[rr*1.08,.7*k],[0,.7*k]],'ruin-trim',0,24);
   const sy=g+base;
   lathe(u,sy,v,[[0,0],[rr,0],[rr*.97,shaft*.22],[rr*.9,shaft*.72],[rr*.82,shaft],[0,shaft]],'ruin-stone',12,48);
   let top=sy+shaft;
   if(intact){
    lathe(u,top,v,[[0,0],[rr*.83,0],[rr*.9,.22*k],[rr*1.2,.52*k],[rr*1.29,.85*k],[0,.85*k]],'ruin-trim',0,24);
    top+=.85*k;b(u,top,v,3.2*k,.38*k,3.2*k,'ruin-trim');top+=.38*k;
   }
   return top;
  }
  // Sample perimeter and interior of each platform more closely than the
  // site survey; bury foundations to the lowest supporting ground.
  function ringFloor(radius){
   const heights=[h(0,0)];
   for(let k=1;k<=5;k++)for(let i=0;i<32;i++){const a=i*tau/32,d=(radius+1.2)*k/5;heights.push(h(Math.sin(a)*d,Math.cos(a)*d));}
   const level=Math.max(...heights)+.12,low=Math.min(...heights)-.65;
   cyl(0,low,0,radius+1.2,level-low,'ruin-floor');
   cyl(0,level,0,radius+.6,.28,'ruin-trim');
   cyl(0,level+.28,0,radius,.28,'ruin-floor');
   let a=0,best=-Infinity;
   for(let i=0;i<16;i++){const t=i*tau/16,y=h(Math.sin(t)*(radius+2.2),Math.cos(t)*(radius+2.2));if(y>best){a=t;best=y;}}
   const top=level+.56,steps=Math.max(1,Math.ceil((top-best)/.28));
   if(steps<=10)for(let i=0;i<steps;i++){const d=radius+1.25+(steps-i-.5)*.85,u=Math.sin(a)*d,v=Math.cos(a)*d,g=h(u,v),ty=best+(top-best)*(i+1)/steps;if(ty>g+.02)b(u,g-.28,v,4,ty-g+.28,.89,'ruin-trim',a);}
   return top;
  }
  function rectFloor(w,d){
   const a=[];for(let u=-w/2;u<=w/2+.01;u+=w/8)for(let v=-d/2;v<=d/2+.01;v+=d/8)a.push(h(u,v));
   const top=Math.max(...a)+.16,low=Math.min(...a)-.6;
   b(0,low,0,w,top-low,d,'ruin-floor');b(0,top,0,w-.7,.28,d-.7,'ruin-trim');
   const approach=h(0,d/2+1.3),steps=Math.max(1,Math.ceil((top+.28-approach)/.28));
   if(steps<=9)for(let i=0;i<steps;i++){const v=d/2+(steps-i-.5)*.8,g=h(0,v),ty=approach+(top+.28-approach)*(i+1)/steps;if(ty>g+.02)b(0,g-.25,v,5,ty-g+.25,.84,'ruin-trim');}
   return top+.28;
  }
  function remnants(u,v,a,k){
   if(k%3===0)col(u,v,h(u,v)-.25,.8,2.8+k*.17,false);
   else for(let j=-1;j<=1;j++){const d=j*2.2;onGround(u+d*Math.cos(a),v-d*Math.sin(a),2.18,1.3,1.5+(j===0?1.4:0)+(k%2)*.55,a);}
  }
  if(kind==='gate'){
   const spring=Math.max(h(-4.55,0),h(4.55,0))+5.9;
   for(const side of [-1,1]){const u=side*4.55,g=h(u,0);b(u,g-.6,0,2.1,spring-g+.6,2.8);b(u,spring-.45,0,2.5,.45,3.15,'ruin-trim');}
   arc(0,spring,0,3.5,5.3,2.5);b(0,spring+5.3,0,11.8,.58,3,'ruin-trim');
   remnants(-7,-7,.15,1);remnants(7,-6,-.2,2);
  }else if(kind==='fragments'){
   for(let i=0;i<5;i++){const a=i*tau/5;remnants(Math.cos(a)*r*.65,Math.sin(a)*r*.65,a,i);}
  }else if(kind==='avenue'){
   // Remnants of the column-lined processional street. Leave the middle open.
   for(let i=0;i<5;i++){const v=-14+i*7;
    for(const side of [-1,1])if(!(i===2&&side===1))col(side*5,v,h(side*5,v)-.3,.57,(i+side)%3===0?6.4:2.2+(i%3)*1.25,(i+side)%3===0);
    for(let j=-1;j<=1;j++)if((i+j+3)%4!==0){
     const u=j*2.4,gy=h(u,v);b(u,gy-.28,v,2.3,.38,5.4,'ruin-floor',.025*j);
    }
   }
  }else if(kind==='plaza'||kind==='great'){
   const great=kind==='great',radius=great?24:15.8,g=ringFloor(radius),cr=radius-3.2,count=great?16:12,tt=[];
   const full=great?new Set([0,1,2,5,6,7,10,11,14,15]):new Set([1,2,5,6,10]);
   for(let i=0;i<count;i++){const a=(i+.5)*tau/count,u=Math.sin(a)*cr,v=Math.cos(a)*cr,is=full.has(i);tt.push(col(u,v,g,great?1.15:.8,great?(is?13.8:3.2+(i%4)*2.3):(is?8.1:1.8+(i%3)*2),is));}
   // Use the true curved entablature of the reference, rather than chords.
   // XY arc rotates into XZ with its depth becoming vertical.
   for(let i=0;i<count;i++){const j=(i+1)%count;if(full.has(i)&&full.has(j)){
    const a=(i+.5)*tau/count,ht=great?1.65:1.1,w=great?2.8:1.8;
    arc(0,tt[i]+ht/2,0,cr-w/2,cr+w/2,ht,Math.PI/2-a-tau/count-.025,tau/count+.05,[Math.PI/2,0,0],'ruin-trim');
   }}
   if(great){
    for(let i=0;i<8;i++){const a=(i+.25)*tau/8;col(Math.sin(a)*12,Math.cos(a)*12,g,.62,i%3===0?7.5:2.5+i%3,i%3===0);}
    for(const [u,v,a] of [[-7,7,.5],[8,-6,-.5],[-9,-6,.8]])put({type:'lathe',profile:[[0,0],[.95,0],[.95,2.1],[0,2.1]],flutes:12,segments:32},u,g+.96,v,'ruin-stone',[Math.PI/2,a,0],'solid');
   }
  }else if(kind==='gallery'){
   const piers=[-20.5,-12.3,-4.1,4.1,12.3,20.5],spring=Math.max(...piers.map(u=>h(u,0)))+5.2;
   for(let i=0;i<piers.length;i++){const u=piers[i],g=h(u,0),top=i===5?g+2.7:spring;b(u,g-.6,0,1.65,top-g+.6,2.6);if(i!==5)b(u,top-.45,0,2,.45,3,'ruin-trim');}
   for(let i=0;i<4;i++)if(i!==2){const u=(piers[i]+piers[i+1])/2;arc(u,spring,0,3.28,4.1,2.5);b(u,spring+4.1,0,8.2,.65,3,'ruin-trim');}
   for(let i=0;i<8;i++)onGround(-20+i*5.5,5,4.5,3,.12,.04,'ruin-floor');
  }else if(kind==='rect'){
   const g=rectFloor(22,29),front=11.5,back=-11.5;let top=0;
   for(let i=0;i<6;i++){const u=-8.5+i*3.4;top=col(u,front,g,.72,8.7,true);if(i%2===0)col(u,back,g,.72,2.3+i*.5,false);}
   for(const side of [-1,1])for(let i=1;i<5;i++)if(!(side===1&&i===2))col(side*8.5,front-i*4.6,g,.72,2.7+(i%3)*1.5,false);
   b(0,top,front,20,1.3,2.7,'ruin-trim');
   put({type:'profile',width:2.2,sections:[[-10,0],[-8,.65],[0,4.1],[8,.65],[10,0]]},0,top+1.3,front);
   for(const side of [-1,1])for(let i=0;i<3;i++)b(side*4.5,g,-8+i*3.2,1.2,2.2+i*.6,3.1);
  }else if(kind==='tholos'){
   const g=ringFloor(8.6);let top=0;
   for(let i=0;i<10;i++){const a=i*tau/10;top=Math.max(top,col(Math.sin(a)*6.5,Math.cos(a)*6.5,g,.62,i===3?2.5:6.4,i!==3));}
   lathe(0,top,0,[[0,0],[7.5,0],[7.7,.3],[7.7,.7],[7.35,.95],[0,.95]],'ruin-trim',0,48);
   const dome=[[0,.9],[7.1,.9]];for(let i=0;i<=12;i++){const a=i*Math.PI/24;dome.push([Math.max(0,7.1*Math.cos(a)),.95+4.3*Math.sin(a)]);}dome.push([0,5.25]);
   lathe(0,top,0,dome,'ruin-stone',0,48);cyl(0,top+5.2,0,.8,.65,'ruin-trim');
  }
  batches.push({site,parts,exclusion:[x,z,kind==='fragments'?r*.8:r]});
 }
 return batches;
}

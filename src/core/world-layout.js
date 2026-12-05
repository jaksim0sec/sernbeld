import {serneldRaidHours} from './serneld-content.js';
import {migrateKaelLocation} from './world-location-migration.js';

// Starter town art candidate; approval tracked in WORLD-002.
import {surfacePolicy} from './world-placement.js';
const solid=(id,shape,position,rotation=[0,0,0],scale=[1,1,1],material='stone',policy=surfacePolicy())=>({id,shape,physics:'solid',transform:{position,rotation,scale},material,policy});
const box=(id,size,position,material='stone',rotation=[0,0,0])=>solid(id,{type:'box',size},position,rotation,[1,1,1],material);
// Original town design: a trade court below a terraced residential garden.
// Metres, Y-up. Structural shapes use the shared rendering/collision contract.
export function starterPlacements(){
 const out=[],P=Math.PI;
 const colors={ivory:'eddbb8',lime:'ddc4a0',ochre:'c5a16c',rose:'c4917e',sage:'a5b297',stone:'a69b89',base:'827e77',pale:'cbbda5',oak:'694a3b',beam:'89624c',deep:'423d39',roof:'995346',slate:'526a70',brown:'78655d',ridge:'b97454',glass:'60838a',glow:'e8b46f',iron:'4b5051',cloth:'ad6152',cream:'e3c99e',leaf:'658251',leaf2:'829657',leaf3:'a7ac71',grass:'939d6e',water:'72a5a8',flower:'d3a2a7'};
 let serial=0;
 function add(id,shape,position,k,rotation=[0,0,0],solid=false,scale=[1,1,1]){
  out.push({id:id||'town-detail-'+(++serial),shape,transform:{position,rotation,scale},material:'town:'+colors[k]+(k==='glow'?':glow':''),physics:solid?'solid':'decorative',...(solid?{policy:surfacePolicy()}: {})});
 }
 function box(id,x,y,z,w,h,d,k,solid=false,yaw=0){add(id,{type:'box',size:[w,h,d]},[x,y,z],k,[0,yaw,0],solid);}
 function cyl(id,x,y,z,r,h,k,solid=false){add(id,{type:'cylinder',radius:r,height:h},[x,y,z],k,[0,0,0],solid);}
 function paving(id,x,z,w,d,k){add(id,{type:'plane',size:[w,d]},[x,12.035,z],k);}
 // Civic court, branching lanes and market cross-street. The original
 // island, natural margins and spawn remain intact.
 paving('town-court',0,0,20,14,'pale');
 paving('town-south-street',0,18,9,22,'stone');
 paving('town-north-lane',0,-15,7,17,'stone');
 paving('town-market-west',-15,13,22,5.5,'pale');
 paving('town-market-east',15,13,22,5.5,'pale');
 paving('town-west-lane',-25,-1,4.8,25,'stone');
 paving('town-guild-forecourt',-12,-3,13,5,'pale');
 paving('town-west-court-link',-15,5,8,12,'stone');
 paving('town-east-court-link',11,3,5.5,10,'stone');
 paving('town-north-guild-link',-7,-13,4.5,14,'stone');
 paving('town-east-north-link',8,-15,6,12,'stone');
 paving('town-market-spur',15,18,5,8,'pale');
 paving('town-baker-lane',-11,25,4,12,'stone');
 for(let i=0;i<19;i++)for(const z of [-6.7,6.7])box(null,-9+i,12.046,z,.92,.015,.42,i%4?'stone':'base');
 for(let r=0;r<8;r++)for(let c=0;c<10;c++){
  const x=-9+c*1.88+(r%2?.35:0);if(Math.abs(x)>9.4)continue;
  box(null,x,12.049,-5.8+r*1.62,1.78,.017,1.5,(r*7+c*3)%11===0?'stone':'pale');
 }
 // Two independent ways to reach the upper promenade, not fake stairs.
 box('town-upper-terrace',26,13.2,-7,19,2.4,21,'stone',true);
 box('town-terrace-cap',26,14.39,-7,19.1,.025,21.1,'pale');
 add('town-carriage-ramp',{type:'profile',sections:[[0,0],[9.5,2.4]],width:4.4},[7,12,-5],'pale',[0,0,0],true);
 for(let i=0;i<16;i++){
  const h=(i+1)*.15;box('town-upper-step-'+i,28,12+h/2,11.25-i*.5,4.2,h,.5,'pale',true);
 }
 for(const z of [-16,-13,-10,-1,2]){
  box(null,16.43,12.8,z,.13,1.42,2.85,'base');box(null,16.34,13.65,z,.22,.22,2.85,'pale');
 }
 for(const [x,z,w,d] of [[16.65,-13,.35,8],[16.65,1.05,.35,4.7],[20.3,3.35,7.5,.35],[34,3.35,3,.35],[35.35,-7,.35,21]]){
  box('town-parapet-'+(++serial),x,14.76,z,w,.76,d,'stone',true);box(null,x,15.18,z,w+.15,.12,d+.15,'pale');
 }
 // Buildings use a common load-bearing grammar but distinct massing and
 // ground-floor programs; trade happens in open working bays.
 function building({id,x,z,y=12,w,d,h,yaw=0,wall='ivory',roof='roof',role='home',rise=2.4,wing=false}){
  const c=Math.cos(yaw),s=Math.sin(yaw),loc=(a,b,e)=>[x+a*c+e*s,y+b,z-a*s+e*c];
  const B=(a,b,e,W,H,D,k,solid=false,name=null,rz=0)=>add(name,{type:rz?'meshBox':'box',size:[W,H,D]},loc(a,b,e),k,[0,yaw,rz],solid);
  const F=(a,b,e,sections,width,k,solid=false,name=null)=>add(name,{type:'profile',sections,width},loc(a,b,e),k,[0,yaw,0],solid);
  const A=(a,b,e,r,k)=>add(null,{type:'arch',inner:r,outer:r+.13,depth:.19,start:0,length:P,segments:16},loc(a,b,e),k,[0,yaw,0]);
  const front=d/2,open=['shop','smith','guild','inn','baker','outfitter'].includes(role),lower=open?3:2.65,upper=h-lower;
  B(0,.12,0,w,.24,d,'base',true,id+'-foundation');
  if(open){
   B(0,lower/2+.25,-d*.24,w,lower-.25,d*.52,wall,true,id+'-rear');
   for(const a of [-w/2+.22,w/2-.22])B(a,lower/2+.25,d*.27,.44,lower-.25,d*.46,'stone',true,id+'-side-'+(a>0?'r':'l'));
   const posts=role==='guild'?[-w*.42,0,w*.42]:[-w*.42,w*.42];
   for(let i=0;i<posts.length;i++){const a=posts[i];B(a,1.61,front-.18,.37,2.75,.43,'oak',true,id+'-post-'+i);B(a,.45,front-.18,.56,.42,.57,'stone');B(a,2.91,front-.18,.55,.22,.57,'beam');}
   if(role==='guild')for(const a of [-w*.21,w*.21])A(a,.82,front-.02,w*.21-.26,'pale');
   else{
    B(0,2.83,front+.59,w+.25,.12,1.65,role==='smith'?'brown':'cloth');
    for(let i=0;i<8;i++)B((i-3.5)*(w+.15)/8,2.69,front+1.37,(w+.15)/8-.025,.19,.06,i%3?'cloth':'cream');
    for(const a of [-w*.42,w*.42])B(a,2.55,front+.73,.13,.68,.13,'oak');
   }
  }else{
   B(0,lower/2+.12,0,w,lower-.12,d,wall,true,id+'-ground');
   B(0,1.25,front+.025,1.25,2.15,.12,'deep');B(0,1.17,front+.10,1.08,2.02,.12,'oak');A(0,2.15,front+.1,.60,'pale');B(.37,1.08,front+.19,.08,.09,.07,'iron');
  }
  if(upper>.6){B(0,lower+upper/2,0,w+.3,upper,d+.25,wall,true,id+'-upper');B(0,lower+.08,0,w+.48,.23,d+.43,'oak');}
  B(0,h-.04,0,w+.56,.28,d+.48,'oak');
  for(const a of [-w/2+.12,w/2-.12])for(const e of [-front-.09,front+.09])B(a,h/2,e,.18,h-.55,.17,'beam');
  function window(a,b,e,W=.89,H=1.38){
   B(a,b,e,W+.2,H+.19,.15,'pale');B(a,b,e+.095,W,H,.1,'deep');B(a,b,e+.155,W-.19,H-.19,.035,(Math.round(x+z+a)*13)%3===0?'glow':'glass');B(a,b,e+.18,.07,H-.08,.07,'oak');B(a,b-.12,e+.18,W-.07,.065,.07,'oak');B(a,b-H/2-.06,e+.21,W+.29,.13,.37,'stone');
  }
  const cols=role==='guild'?4:w>8?3:2;
  for(let i=0;i<cols;i++){
   const a=(i-(cols-1)/2)*w/(cols+1);
   if(upper>1.65)window(a,lower+upper*.53,front+.18,role==='guild'?1.02:.84,Math.min(1.6,upper-.47));
   if(!open&&Math.abs(a)>.8)window(a,1.65,front+.13,.67,1.05);
   if(upper>1.65)B(a,lower+upper*.53,-front-.18,.93,1.3,.17,'glass');
  }
  for(const side of [-1,1])for(const e of [-d*.26,d*.23]){
   const b=upper>1.65?lower+upper*.53:1.8;B(side*(w/2+.19),b,e,.13,1.26,.96,'pale');B(side*(w/2+.26),b,e,.15,1.04,.76,'glass');B(side*(w/2+.32),b-.68,e,.20,.09,1.12,'stone');
  }
  // Flared roof profiles, contrasting gable infill and substantial eaves.
  const r=w/2+.55,peak=role==='inn'?r*.12:0,sections=[[-r,.12],[-r*.78,rise*.27],[-r*.38,rise*.74],[peak,rise],[r*.38,rise*.74],[r*.78,rise*.27],[r,.12]];
  F(0,h,0,sections,d+1.1,roof,true,id+'-roof');
  const g=w/2-.13,gable=[[-g,.08],[-g*.75,rise*.2],[-g*.36,rise*.62],[0,rise*.85],[g*.36,rise*.62],[g*.75,rise*.2],[g,.08]];
  for(const e of [-front-.57,front+.57]){
   F(0,h,e,gable,.075,wall);B(0,h+rise*.44,e+(e>0?.05:-.05),.13,rise*.77,.13,'beam');
   for(const a of [-1,1])B(a*g*.5,h+rise*.43,e,Math.hypot(g,rise*.78),.11,.12,'oak',false,null,a<0?Math.atan2(rise*.78,g):-Math.atan2(rise*.78,g));
  }
  B(peak,h+rise+.055,0,.23,.15,d+1.15,roof==='roof'?'ridge':roof);
  for(const e of [-front-.41,-d*.26,0,d*.26,front+.41])for(let i=1;i<sections.length;i++){
   const [a,b]=sections[i-1],[aa,bb]=sections[i];B((a+aa)/2,h+(b+bb)/2+.055,e,Math.hypot(aa-a,bb-b),.11,.10,roof==='roof'?'ridge':roof,false,null,Math.atan2(bb-b,aa-a));
  }
  if(role==='smith'||role==='home'&&wing){const a=w*.24,e=-d*.25,ch=rise+.85;B(a,h+ch/2,e,.87,ch,.83,'stone',true,id+'-chimney');B(a,h+ch-.02,e,1.08,.2,1.04,'base');}
  if(role==='guild'){
   B(0,h+rise+.35,-d*.22,2.65,4.2,2.65,'ivory',true,id+'-lantern-tower');
   for(const a of [-1,1])B(a*.64,h+rise+1.25,-d*.22+1.34,.72,1.48,.1,'deep');
   B(0,h+rise+2.44,-d*.22,3.03,.24,3.03,'oak');
   F(0,h+rise+2.57,-d*.22,[[-1.7,.1],[-1.38,.48],[-.7,1.48],[0,2.42],[.7,1.48],[1.38,.48],[1.7,.1]],3.4,'slate',true,id+'-lantern-roof');
   B(0,h+rise+5.13,-d*.22,.12,.5,.12,'iron');
   B(0,h+rise*.41,front+.63,.75,1.03,.10,'deep');
   B(0,h+rise*.41,front+.7,.49,.77,.06,'glow');
  }
  if(role==='home'&&wing){B(0,lower+.38,front+.62,w*.56,.18,1.25,'oak',true,id+'-balcony');B(0,lower+.92,front+1.18,w*.56,.12,.13,'beam');for(let i=0;i<6;i++)B((i-2.5)*w*.095,lower+.62,front+1.18,.09,.54,.11,'oak');}
  // Function is expressed in volume and usable frontage, not just signage.
  if(role==='inn'){
   // A projecting guest-room bay above a deeper covered porch.
   B(0,4.34,front+.47,w*.55,2.05,1.10,'ivory',true,id+'-guest-bay');
   B(0,3.34,front+.51,w*.59,.22,1.2,'oak');
   for(const a of [-w*.16,0,w*.16])window(a,4.5,front+1.07,.85,1.25);
   F(0,5.44,front+.55,[[-w*.34,.08],[-w*.22,.63],[0,1.85],[w*.22,.63],[w*.34,.08]],2.45,'roof',true,id+'-guest-gable');
   B(0,1.03,front-1.75,w*.67,.14,.74,'oak');
   for(const a of [-w*.25,w*.25])B(a,.55,front-1.75,.2,1,.2,'oak');
  }
  if(role==='baker'){
   B(-w*.28,1.2,front-1.1,1.46,1.9,1.45,'stone',true,id+'-oven');
   A(-w*.28,.95,front-.35,.45,'base');B(-w*.28,.84,front-.30,.75,.37,.08,'deep');
   B(-w*.28,h+1.15,-d*.11,.7,2.3,.7,'stone',true,id+'-flue');
   B(-w*.28,h+2.35,-d*.11,.88,.18,.88,'base');
  }
  if(role==='outfitter'){
   // Tall double-bay storefront with deep display recesses.
   for(const a of [-w*.26,w*.26]){
    B(a,1.62,front-1.8,w*.36,1.75,.12,'oak');
    for(let j=0;j<3;j++)B(a,.96+j*.48,front-1.62,w*.35,.10,.42,'beam');
   }
  }
  if(role==='home'){
   // Ground-floor stone courses and shutters give depth at walking height.
   B(0,.47,front+.055,w,.42,.16,'stone');
   for(const a of [-w*.24,w*.24]){
    B(a-.48,1.65,front+.17,.24,.98,.12,'beam');
    B(a+.48,1.65,front+.17,.24,.98,.12,'beam');
   }
   if(wing){
    const a=w*.22,e=front-.35;
    B(a,h-.17,e,2.05,.95,1.7,'ivory');
    F(a,h+.30,e,[[-1.24,.05],[-.76,.48],[0,1.34],[.76,.48],[1.24,.05]],2.08,'brown',false);
   }
  }
  if(['shop','baker','outfitter'].includes(role))for(let i=0;i<3;i++){const a=(i-1)*1.15;B(a,.76,front-1.15,.97,.76,.76,'oak');B(a,1.18,front-1.15,.84,.12,.65,i%2?'cream':'sage');}
  if(role==='smith'){B(w*.26,1.18,front-1.6,1.28,1.65,1.5,'base',true,id+'-forge');B(w*.26,1.32,front-.83,.76,.51,.08,'deep');B(w*.26,1.1,front-.78,.55,.20,.08,'glow');B(-w*.25,.72,front-1.15,.62,.65,.62,'oak');B(-w*.25,1.13,front-1.15,.92,.20,.36,'iron');}
 }
 // Deliberately authored positions, not a randomly spaced asset grid.
 for(const b of [
  {id:'town-guild',x:-12,z:-12,w:13,d:9,h:6.5,rise:3.4,role:'guild',wall:'ivory',roof:'slate'},
  {id:'town-inn',x:10,z:22,w:9,d:9,h:6.7,rise:2.9,yaw:P,role:'inn',wall:'ochre',roof:'brown'},
  {id:'town-market',x:-23,z:25,w:11,d:9,h:5.6,rise:2.8,yaw:P,role:'shop',wall:'lime',roof:'roof'},
  {id:'town-smithy',x:25,z:25,w:11,d:9,h:4.7,rise:2.3,yaw:P,role:'smith',wall:'stone',roof:'brown'},
  {id:'town-baker',x:-11,z:32,w:7.5,d:8,h:5.3,rise:2.45,yaw:P,role:'baker',wall:'rose',roof:'slate'},
  {id:'town-outfitter',x:-33,z:9,w:8,d:9,h:6.15,rise:2.7,yaw:P/2,role:'outfitter',wall:'sage',roof:'roof'},
  {id:'town-guild-annex',x:-21.7,z:-12,w:6.5,d:7.4,h:4.9,rise:2.2,role:'home',wall:'lime',roof:'slate'},
  {id:'town-court-west',x:-15.8,z:2,w:7.2,d:8.6,h:6.5,rise:2.8,yaw:P/2,role:'shop',wall:'ochre',roof:'brown'},
  {id:'town-court-east',x:14.9,z:7.8,w:6.8,d:7.2,h:5.8,rise:2.6,yaw:-P/2,role:'shop',wall:'rose',roof:'roof'},
  {id:'town-north-home',x:11.8,z:-15.3,w:7.2,d:7.5,h:5.8,rise:3.1,yaw:-P/2,wall:'ivory',roof:'slate',wing:true},
  {id:'town-west-home-a',x:-33,z:-4,w:8,d:9,h:5.9,rise:2.65,yaw:P/2,wall:'ivory',roof:'brown',wing:true},
  {id:'town-west-home-b',x:-32,z:-17,w:8,d:8,h:6.0,rise:2.5,yaw:P/2,wall:'ochre',roof:'roof'},
  {id:'town-west-home-c',x:-21,z:-22,w:8,d:8,h:5.1,rise:2.4,wall:'sage',roof:'slate'},
  {id:'town-upper-home-a',x:22,z:-12.7,y:14.4,w:7.8,d:7,h:5.6,rise:2.6,wall:'ivory',roof:'roof',wing:true},
  {id:'town-upper-home-b',x:31,z:-12.4,y:14.4,w:7.2,d:7,h:6.4,rise:2.7,wall:'rose',roof:'brown'},
  {id:'town-upper-home-c',x:31,z:-1.4,y:14.4,w:6.8,d:7,h:5.3,rise:2.35,yaw:-P/2,wall:'sage',roof:'slate',wing:true}
 ])building(b);
 box('starter-trading-counter',-23,12.79,21.7,4,1.1,1.2,'oak',true);
 box('starter-workbench',25,12.74,21.7,3,1,1.3,'oak',true);
 cyl('town-fountain-base',-6.7,12.16,2.2,2.13,.32,'stone',true);
 add('town-fountain-basin',{type:'lathe',profile:[[0,0],[1.86,0],[2.05,.15],[2.05,.48],[1.92,.60],[1.73,.60],[1.70,.27],[0,.27]],segments:32,flutes:0},[-6.7,12.28,2.2],'pale',[0,0,0],true);
 cyl(null,-6.7,12.57,2.2,1.72,.025,'water');
 add(null,{type:'lathe',profile:[[0,0],[.48,0],[.45,.16],[.20,.45],[.18,1.0],[.59,1.22],[.58,1.35],[0,1.35]],segments:24,flutes:8},[-6.7,12.45,2.2],'pale');
 function planter(x,z,y=12){
  box('town-planter-'+(++serial),x,y+.22,z,2.3,.44,.74,'stone',true);box(null,x,y+.46,z,2.13,.10,.60,'grass');
  for(let i=0;i<7;i++){const a=x-.86+i*.285;add(null,{type:'rock',seed:601+i},[a,y+.60,z],'leaf2',[0,i,0],false,[.23,.19,.28]);add(null,{type:'rock',seed:801+i},[a,y+.76,z+.04],'flower',[0,i,0],false,[.11,.11,.11]);}
 }
 for(const [x,z,y] of [[-9,-4,12],[8,5.6,12],[-18,15.8,12],[17.9,1.9,14.4],[24.6,1.8,14.4],[-30,15,12]])planter(x,z,y);
 function tree(x,z,y,seed){
  cyl('town-tree-'+seed,x,y+1.55,z,.21,3.1,'oak',true);
  for(let i=0;i<7;i++){const a=i*2.399,rr=i===0?0:1.15;add(null,{type:'rock',seed:seed*10+i},[x+Math.cos(a)*rr,y+3.5+(i%3)*.55,z+Math.sin(a)*rr],['leaf','leaf2','leaf3'][i%3],[.15,a,.1],false,[1.6,1.35,1.48]);}
 }
 for(const a of [[8.7,-8,12,1],[-11,8,12,2],[-29,0,12,3],[20,0,14.4,4],[-39,26,12,5],[37,20,12,6]])tree(...a);
 for(const [x,z,y] of [[-4,7,12],[5,7,12],[-4,-7,12],[5,-10,12],[-17,10,12],[18,10,12],[23,2.5,14.4],[29,-6,14.4],[-25,-10,12]]){
  cyl(null,x,y+1.24,z,.075,2.48,'iron');box(null,x,y+2.57,z,.38,.52,.38,'iron');box(null,x,y+2.57,z,.27,.35,.40,'glow');box(null,x,y+2.86,z,.48,.14,.48,'iron');
 }
 for(const [x,z] of [[-10,10],[-20,10],[10,9],[24,9]]){box(null,x,12.49,z,1.9,.16,.46,'oak');for(const a of [-.68,.68])box(null,x+a,12.22,z,.18,.44,.38,'stone');}
 return out;
}
function starterResidents(){
  return [
    {id:'starter-vendor-01',name:'상인',title:'상인',role:'vendor',dialogueRole:'vendor',day:[[0,'market','stand'],[8,'market','work'],[19,'market','stand']],
     dayVariants:[
      {signal:'serneld_raid',minimum:1,day:[[0,'home','hide']]},
      {signal:'serneld_road_safe',minimum:1,day:[[0,'market','stand'],[8,'market','work'],[11,'northTrade','work'],[18,'market','work'],[21,'market','stand']]}
     ],lines:{first:'주변에서 찾은 재료를 가져오면 살펴볼게요.',day:['가져온 물건의 값을 확인해 보세요.'],night:['오늘도 필요한 물건을 살펴보세요.']}},
    {id:'starter-smith-01',name:'대장장이',title:'대장장이',role:'smith',dialogueRole:'smith',day:[[0,'workshop','stand'],[7,'workshop','work'],[20,'workshop','stand']],lines:{first:'장비가 필요하면 살펴보고 가세요.',day:['손에 맞는 장비가 중요하지.'],night:['필요한 장비가 있으면 말해요.']}}
  ];
}
export const STARTER_LAYOUT_ID = 'starter-v1';
export function createStarterRegion(terrain) {
  // The continent survives retirement of the Kael scene and its authored structures.
  const {sun,baseHeight,coast,tiers,beaches,rivers,flowers,islets,farIslands}=terrain;
  const roads=terrain.roads.filter(road=>!['field_windmill','north_gazebo','ne_shrine'].includes(road.id));
  const landmarks=terrain.landmarks.filter(landmark=>landmark.kind==='great_tree');
  const retainedWaypoints=terrain.waypoints.filter(waypoint=>waypoint.name!=='카엘 항구'&&waypoint.name!=='공중 회랑'&&waypoint.name!=='침묵의 수도원');
  const retainedTeleports=terrain.teleports.filter(point=>point.name==='에테르 들판'||point.name==='남쪽 해변'||point.name==='섬 전경');

  const spawn={x:0,z:0,lookAt:[0,-20]};
  return {
    id:'sernbeld-starter', layoutId:STARTER_LAYOUT_ID,
    name:'세른벨드', subtitle:'새로운 시작',
    sun,baseHeight,coast,tiers,beaches,rivers,roads,flowers,islets,farIslands,landmarks,
    pads:[{id:'starter_clearing',h:12,surface:'natural',preserveHeight:true,poly:[[-45,-45],[45,-45],[45,45],[-45,45]]}],
    // The clearing excludes trees/rocks and bounds the temporary navigation grid.
    navigationBounds:{x0:-50,z0:-50,x1:50,z1:50},
    terraces:[],stairs:[],buildings:[],skylineBuildings:[],piers:[],
    placements:starterPlacements(),residents:starterResidents(),
    gatherables:[[-12,22],[-10,24],[-8,22]].map(([x,z],i)=>({id:'starter-mugwort-'+i,type:'roadside_mugwort',x,z})),
    encounter:{bounds:{x0:-14,x1:14,z0:-44,z1:-30},opponents:[{archetype:0,id:'starter:rust-warden',x:-7,z:-40},{archetype:1,id:'starter:storm-weaver',x:7,z:-40}]},
    places:{start:[0,0],plaza:[0,0],clearing:[18,12],rest:[-18,12],market:[-23,16],workshop:[25,16],northTrade:[12,7],guild:[-12,-5],upperPromenade:[24,-5],home:[-25,-4]},
    waypoints:[{name:'시작 지점',x:0,z:-15},...retainedWaypoints],
    spawn,arrival:{...spawn,lookAt:[...spawn.lookAt]},
    teleports:[{name:'시작 지점',...spawn,lookAt:[...spawn.lookAt]},...retainedTeleports]
  };
}

// Stage the migration only after the actual collision geometry is installed.
// Neither the old save nor its progress is mutated on failure. The caller
// commits this returned value to the existing save object after validation.
export function stageWorldLocation(data,region,player,waterLevel,contacts) {
  const migrated=migrateKaelLocation(data,region.layoutId);
  const available=new Set(region.waypoints.map(waypoint=>waypoint.name));
  const previous=Array.isArray(migrated.retiredKaelLocation?.waypoints)?migrated.retiredKaelLocation.waypoints:[];
  const recovered=[...new Set([...(migrated.waypoints??[]),...previous.filter(name=>available.has(name))])];
  if(migrated===data)return recovered.length===(data.waypoints??[]).length?data:{...data,waypoints:recovered};
  const {x,z,lookAt}=region.spawn;
  const yaw=Math.atan2(-(lookAt[0]-x),-(lookAt[1]-z));
  player.teleport(x,z,yaw,0);
  const p=player.pos;
  const surface=waterLevel(p.x,p.z,p.y);
  if(![p.x,p.y,p.z,surface].every(Number.isFinite)||
     Math.abs(p.x-x)>.001||Math.abs(p.z-z)>.001||
     !player.onGround||surface>=p.y||contacts(p.x,p.z,p.y).length)
    throw new Error('Replacement world spawn is not safe; legacy save was not migrated');
  return {...migrated,pos:[p.x,p.y,p.z],yaw,waypoints:recovered};
}

// Preserve retired scheduler data and the serial high-water mark shared with the item ledger.
export function stageStarterLivingState(data,worldTick){
  const regionId='sernbeld-starter';
  if(data.livingWorldRegionId===regionId){
   const vendor=data.npcStates?.['starter-vendor-01'];
   if(vendor?.needs?.serneld_memorial!==0||data.livingWorld?.requests?.some(q=>q.policyId==='serneld_memorial_delivery'))return data;
   return {...data,npcStates:{...data.npcStates,'starter-vendor-01':{...vendor,needs:{...vendor.needs,serneld_memorial:100}}}};
  }
  if(data.livingWorldRegionId!==undefined||Object.hasOwn(data,'retiredKaelLivingWorld'))throw Error('Unexpected living-world region/archive');
  const old=data.livingWorld;
  if(!Number.isSafeInteger(worldTick)||worldTick<0)throw Error('Invalid starter clock');
  if(old!==undefined&&(!old||old.version!==1||!Number.isSafeInteger(old.nextSerial)||old.nextSerial<1||!Number.isSafeInteger(old.seed)||old.seed<0||!Number.isSafeInteger(old.worldTick)||old.worldTick<0||!['scheduler','events','requests','operationReceipts'].every(k=>Array.isArray(old[k]))||!old.regionSignals||typeof old.regionSignals!=='object'||Array.isArray(old.regionSignals)))throw Error('Invalid retired living-world state');
  return {...data,livingWorldRegionId:regionId,...(old===undefined?{}:{retiredKaelLivingWorld:JSON.parse(JSON.stringify(old))}),livingWorld:{version:1,worldTick,nextSerial:old?.nextSerial??1,seed:old?.seed??0,scheduler:[],events:[],requests:[],operationReceipts:[],regionSignals:{}}};
}

// Reuse the existing one-time delivery policy, not a new economy mechanic.
export function createStarterLivingContent(regionId){
  const need='starter_mugwort_supply',memorial='serneld_memorial';
  return {societyHandlers:{
    roadSafe:({data})=>Number(data.serneld?.isKingDefeated===true),
    nightRaid:({at,data})=>{
     const hour=(at%1440)/60,[start,end]=serneldRaidHours;
     return Number(!data.serneld?.isKingDefeated&&hour>=start&&hour<end);
    }
   },definitions:{
    regionSignalTypes:[
     {id:'serneld_road_safe',handlerId:'roadSafe',regionIds:[regionId],min:0,max:1},
     {id:'serneld_raid',handlerId:'nightRaid',regionIds:[regionId],min:0,max:1}
    ],
    needs:[{id:need,min:0,max:100,initial:80,perTick:0,threshold:60},{id:memorial,min:0,max:100,initial:100,perTick:0,threshold:60}],
    profiles:[{id:'starter-vendor-01',regionId,roleId:null,tags:['vendor',need,memorial],needWeights:{[need]:1,[memorial]:1}}],
    relationPolicies:[{id:'starter_delivery_trust',min:-20,max:20,delta:2,cooldownTicks:60}],
    requestPolicies:[{id:need+'_delivery',needKey:need,tags:[need],selector:{definitionId:'roadside_mugwort'},quantity:2,minimumQuality:40,reward:6,ttlTicks:10080,needDelta:-100,label:'길뚝쑥 납품',relationPolicyId:'starter_delivery_trust'},
     {id:memorial+'_delivery',needKey:memorial,requiredSignal:{id:'serneld_road_safe',minimum:1},tags:[memorial],selector:{definitionId:'serneld_banner'},quantity:1,minimumQuality:0,reward:20,ttlTicks:10080,needDelta:-100,label:'옛 문장 기록 기증',relationPolicyId:'starter_delivery_trust'}]
  }};
}

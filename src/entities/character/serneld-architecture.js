import {serneldDais,serneldGate,serneldHabitats} from '../../core/serneld-layout.js';
import {serneldMeshStyle} from './serneld-meshes.js';

export function createSerneldArchitecture(T,field,room){
 const {part,box,ball,tube,rod,sheet,profile,combine}=serneldMeshStyle(T);
 const stone=[0xaba4a1,0x918d94,0xaea497,0xb2a79f,0x96929a],moss=[0x74734c,0x81834b,0x626947,0xa09863];
 const timber=0x70543a,end=0x816144,iron=0x484552,brass=0x9e8052,cream=0xdac4a0,red=0x9d4d49,purple=0x5a4966;
 const rubble=(w,h,d,color,x,y,z,rx=0,ry=0,rz=0)=>part(new T.IcosahedronGeometry(1,0).scale(w,h,d),color,x,y,z,rx,ry,rz);
 const plank=(w,h,d,c,...args)=>part(profile([[-w*.49,-h*.38],[-w*.43,-h*.5],[w*.49,-h*.48],[w*.5,h*.36],[w*.43,h*.5],[-w*.48,h*.46]],d,.014),c,...args);
 const stoneBlock=(w,h,d,i,x,y,z,rz=0)=>plank(w,h,d,stone[i%stone.length],x,y,z-d*.5,0,0,rz);
 function fireRing(x,z){
  const parts=[];
  for(let i=0;i<10;i++){
   const a=i*2*Math.PI/10,r=.39+.043*Math.sin(i*4);
   parts.push(rubble(.136,.103,.117,stone[i%5],x+Math.cos(a)*r,.083,z+Math.sin(a)*r,.09*i,a));
  }
  for(let i=0;i<4;i++){
   const a=i*2.36;
   parts.push(rod([x+Math.cos(a)*.27,.09,z+Math.sin(a)*.27],[x-Math.cos(a)*.18,.21,z-Math.sin(a)*.18],.049,i%2?end:timber,.041));
  }
  parts.push(ball(.324,.028,.318,0x4a3930,x,.023,z));
  return parts;
 }
 function banner(w,h,x,y,z,color){
  const panel=(u,v)=>[(u-.5)*w,-h*(v*(1-.115*Math.abs(Math.sin(u*13))-.08*Math.abs(u-.48))),Math.sin(u*17+v*.95)*v*.071];
  const motif=(a,b,c,d)=>part(sheet(4,4,(u,v)=>panel(a+(b-a)*u,c+(d-c)*v).map((p,i)=>i===2?p+.009:p)),cream,x,y,z);
  return [part(sheet(18,12,panel),color,x,y,z),
   rod([x-w*.63,y+.033,z],[x+w*.63,y+.033,z],.036,timber),
   motif(.45,.55,.19,.65),motif(.27,.73,.335,.42),motif(.16,.21,.055,.83),motif(.79,.84,.055,.83)];
 }
 function arch(radius,rise,spring,depth,x,z,count=14){
  const parts=[];
  for(let i=0;i<count;i++){
   const a=i*Math.PI/count+.014,b=(i+1)*Math.PI/count-.014,dr=i===Math.floor(count/2)?.41:.29;
   const ring=(v,outer)=>[Math.cos(v)*(radius+outer*dr),spring+Math.sin(v)*(rise+outer*.32)];
   const pts=[ring(a,0),ring((a+b)*.5,0),ring(b,0),ring(b,1),ring((a+b)*.5,1),ring(a,1)];
   parts.push(part(profile(pts,depth,.025),stone[(i*3)%stone.length],x,0,z-depth*.5));
  }
  return parts;
 }
 function camp(site){
  const parts=[],isShrine=site.variant==='shrine',lightweight=site.variant==='waystop';
  // The module uses the same local frame as its collision and actor activity targets.
  const ruinz=-2.63,ruinx=-2.53,radius=lightweight?.65:.83,spring=1.41;
  const piers=[ruinx-radius-.07,ruinx+radius+.07];
  for(const [side,x] of piers.entries()){
   const courses=lightweight&&side?3:5;
   parts.push(stoneBlock(.76,.24,.72,side,x,.13,ruinz),stoneBlock(.61,.18,.61,side+2,x,.31,ruinz));
   for(let i=0;i<courses;i++){
    parts.push(stoneBlock(.53+.045*Math.sin(i*7),.235,.59,i+side,x+.02*Math.sin(i*2),.5+i*.208,ruinz+.035*Math.sin(i),.02*Math.cos(i)));
    if(i%2===side)parts.push(ball(.103,.032,.08,moss[i%4],x+.155,.625+i*.207,ruinz+.29));
   }
  }
  const curve=arch(radius,radius+.055,spring,.57,ruinx,ruinz,11);
  parts.push(...(lightweight?curve.slice(4):curve));
  for(let i=0;i<9;i++){
   const x=-2.82+(i%3)*.387,y=.17+Math.floor(i/3)*.25;
   parts.push(stoneBlock(.45,.293,.57,i,x,y,-1.83+.021*Math.sin(i),.044*Math.sin(i*2)));
  }
  parts.push(stoneBlock(.68,.17,.55,0,-2.3,.926,-1.83),...banner(.61,1.12,-3.35,1.96,ruinz+.365,red));
  if(isShrine){
   for(let c=0;c<6;c++)for(let r=0;r<5-(c>2?c-2:0);r++)
    parts.push(stoneBlock(.6,.326,.56,c+r,-3.31+c*.57+(r%2)*.12,.175+r*.297,-3.97+.028*Math.cos(r*c)));
   parts.push(stoneBlock(.62,.67,.57,2,-4.3,.34,-3.16),stoneBlock(.78,.26,.72,1,-4.3,.75,-3.16),
    stoneBlock(.82,.29,.66,3,-4.23,.92,-3.21),...banner(.68,1.05,-1.22,1.76,-3.63,purple));
  }else if(lightweight){
   parts.push(plank(.86,.35,.37,timber,-2.83,.26,.32,0,.38),
    tube(.24,.215,.49,timber,-2.38,.24,.72,0,0,.22),tube(.243,.243,.044,iron,-2.42,.375,.72,0,0,.22));

  }
  const front=-1.22,back=-2.91,beam=2.12,west=-.46,east=2.11;
  for(const [x,z] of [[west,back],[east,back],[west,front],[east,front]]){
   const h=z===back?2.37:beam;
   parts.push(rod([x,.018,z],[x+.04*Math.sin(x),h,z+.021],.078,timber,.061));
   for(let i=0;i<3;i++)parts.push(tube(.09,.09,.024,cream,x,h-.13+i*.037,z,0,0,i*.09));
  }
  parts.push(
   rod([west-.23,beam-.035,front],[east+.23,beam+.017,front],.071,end),
   rod([west-.22,2.29,back],[east+.26,2.39,back],.077,timber),
   rod([west-.2,2.33,back-.15],[west-.08,beam+.035,front+.27],.047,timber),
   rod([east+.11,2.39,back-.18],[east+.05,beam+.028,front+.23],.053,timber),
   rod([west,.99,back],[west,1.93,front],.044,end),
   rod([east,1.04,back],[east,1.99,front],.044,end)
  );
  const roof=(u,v)=>{
   const torn=(.12*Math.abs(Math.sin(u*39))+.073*Math.sin(u*13))*v**9;
   return [-.68+u*3.04+.036*Math.sin(v*Math.PI),2.42+.105*u-.31*v-.176*Math.sin(v*Math.PI)+.075*Math.sin(u*Math.PI*5.5)*Math.sin(Math.PI*.9*v)-torn,
    -3.05+v*(2.17-.18*Math.abs(Math.sin(u*32))*v**7)];
  };
  parts.push(part(sheet(18,12,(u,v)=>roof(u*.67,v)),cream),part(sheet(12,12,(u,v)=>roof(.67+.33*u,v)),lightweight?0x837a6f:red));
  parts.push(part(sheet(22,2,(u,v)=>roof(u,.81+v*.026).map((p,i)=>i===1?p+.006:p)),0x9a7f67));
  for(const x of [.015,.989])for(const z of [-2.44,-1.99])parts.push(rod([x,.02,z],[x+.01,.65,z],.06,timber,.062));
  for(let i=0;i<4;i++)parts.push(plank(1.18,.071,.137,i===1?end:timber,.5,.624,-2.48+i*.158,.018*Math.sin(i)));
  parts.push(box(1.09,.105,.072,end,.5,.51,-1.96),box(.46,.044,.205,iron,.55,.699,-2.14,0,-.23),
   rod([.44,.72,-2.36],[.68,.73,-2.38],.027,stone[2]),
   rod([.69,.69,-2.32],[.851,.69,-2.30],.024,timber),
   box(.15,.046,.064,iron,.865,.704,-2.30,0,.19),
   tube(.068,.064,.031,end,.10,.679,-2.32),tube(.052,.044,.113,timber,.10,.736,-2.32));
  // Salvage crate, weapon rack, barrel, a small lantern and signs of repeated repairs.
  parts.push(box(.91,.55,.46,timber,2.71,.275,-.47),box(.95,.052,.49,end,2.71,.568,-.47));
  for(let i=0;i<6;i++)parts.push(box(.013,.474,.01,0x4f3f31,2.3+i*.164,.27,-.233));
  for(const z of [-.224,-.715])parts.push(box(.855,.059,.027,end,2.71,.173,z),box(.85,.059,.026,end,2.71,.452,z));
  parts.push(tube(.261,.218,.58,timber,2.54,.29,-2.55),tube(.224,.222,.042,iron,2.54,.115,-2.55),
   tube(.252,.251,.043,iron,2.54,.472,-2.55),tube(.259,.259,.045,end,2.54,.587,-2.55));
  for(let i=0;i<5;i++){
   const x=2.36+i*.162,a=i%2?.085:-.07;
   parts.push(rod([x,.42,-.49],[x+a,.92+(i%3)*.13,-.54],.018,timber),
    part(profile([[-.028,0],[.026,0],[0,.148]],.024,.005),iron,x+a,.91+(i%3)*.13,-.54,0,0,a));
  }
  parts.push(rod([-.28,2.12,-1.37],[-.28,1.78,-1.36],.014,iron),box(.219,.24,.18,iron,-.28,1.659,-1.36),
   box(.157,.166,.187,0xfac374,-.28,1.66,-1.36),box(.224,.047,.197,iron,-.28,1.561,-1.36),
   box(.222,.045,.198,iron,-.28,1.783,-1.36));
  for(let i=0;i<27;i++){
   const a=i*2.39,r=3.3+(i%4)*.28,x=Math.cos(a)*r,z=Math.sin(a)*r-.61;
   if(z>.9&&Math.abs(x)<1.7)continue;
   const w=.135+(i%4)*.065,h=.09+(i%5)*.045;
   parts.push(rubble(w,h,w*.87,stone[i%5],x,h*.53,z,i*.43,i*.71));
   if(i%3!==1)parts.push(rubble(w*.94,h*.59,w*.8,moss[i%4],x+.045,h*1.03,z,i*.34,i*.58));
  }
  for(let i=0;i<18;i++){
   const z=.35+i*.16,x=-.12+.32*Math.sin(i*6.2);
   parts.push(rubble(.115+i%4*.06,.036,.147,i%3?0xa99979:0xb4a98d,x,.014,z,.23,i));
  }
  parts.push(
   part(sheet(38,9,(u,v)=>{
    const a=u*2*Math.PI,r=(1+.055*Math.sin(a*7)+.074*Math.cos(a*3));
    return [Math.cos(a)*3.40*r*v,.016+.012*Math.sin(a*12+v*12)*v,-.57+Math.sin(a)*3.58*r*v];
   }),0xaf9168),
   part(sheet(12,8,(u,v)=>[.15*Math.sin(v*4)+(u-.5)*(1.21-.41*v),.019,1.64+v*2.7]),0xab9067),
   ...fireRing(0,0),stoneBlock(.64,.204,.46,0,-1.19,.105,.99)
  );
  for(let i=0;i<40;i++){
   const a=i*2.385,r=.84+(i%13)*.17,x=Math.cos(a)*r,z=-.53+Math.sin(a)*r;
   parts.push(rubble(.043+.033*(i%5),.025,.05,stone[i%5],x,.028,z,0,i*.63));
  }
  const root=combine(parts);root.castShadow=true;root.name='serneld-habitat:'+site.id;root.position.set(site.x,12,site.z);root.rotation.y=site.yaw;field.add(root);
 }
 for(const site of serneldHabitats)camp(site);

 const {x,z,bottom,openingWidth,spring,rise}=serneldGate,half=openingWidth*.5;
 const gateParts=[...arch(half,rise,spring,1.12,0,0,17)];
 for(const k of [-1,1]){
  gateParts.push(
   stoneBlock(1.04,.26,1.36,3,k*(half+.44),.14,0),
   stoneBlock(.92,.2,1.2,2,k*(half+.43),.37,0),
   stoneBlock(1.05,.24,1.26,2,k*(half+.43),spring-.025,0),
   ...banner(.72,1.76,k*(half+.82),3.83,.53,purple)
  );
  for(let i=0;i<7;i++){
   gateParts.push(stoneBlock(.81,.365,1.09,i,k*(half+.42),.64+i*.323,0),
    stoneBlock(1.86,.79,1.03,i+2,k*(half+1.82),.39+i*.80,-.019));
  }
  gateParts.push(stoneBlock(.452,1.22,.49,3,k*(half+.11),1.42,.572),
   stoneBlock(.55,.14,.58,2,k*(half+.11),2.014,.565),
   stoneBlock(.55,.14,.58,1,k*(half+.11),.802,.565));
 }
 for(let i=0;i<7;i++)gateParts.push(stoneBlock(.76,.49,.96,i,(i-3)*.75,5.099,0));
 gateParts.push(part(profile([[0,.43],[.267,0],[0,-.37],[-.267,0]],.107),brass,0,4.815,.572),
  part(new T.OctahedronGeometry(.146).scale(.78,1.22,.42),0x7bd2ca,0,4.82,.742));
 const gateFrame=combine(gateParts);gateFrame.position.set(x,bottom,z);gateFrame.rotation.y=-Math.PI/2;gateFrame.name='serneld-carved-gate';field.add(gateFrame);
 const doorParts=[];
 for(const k of [-1,1]){
  const outline=[[k*.027,0],[k*(half-.057),0],[k*(half-.057),spring],[k*half*.78,spring+rise*.615],
   [k*half*.56,spring+rise*.82],[k*half*.32,spring+rise*.94],[k*.027,spring+rise*.973]];
  doorParts.push(part(profile(outline,.32,.022),0x4c5058,0,0,-.096),
   part(profile(outline.map(([x,y])=>[x*.9+k*.063,y*.94+.13]),.047,.022),0x71727b,0,0,.239),
   box(.083,2.34,.045,brass,k*1.819,1.43,.306),box(1.85,.072,.047,brass,k*1.063,.334,.306));
  for(let i=0;i<3;i++)doorParts.push(box(1.59,.014,.03,0x53535b,k*1.12,.66+i*.84,.291,0,0,k*.035));
 }
 doorParts.push(part(profile([[0,.76],[.52,0],[0,-.77],[-.52,0]],.055,.031),iron,0,2.25,.313),
  part(profile([[0,.55],[.365,0],[0,-.55],[-.365,0]],.044,.029),brass,0,2.25,.392),
  part(profile([[0,.41],[.245,0],[0,-.41],[-.245,0]],.041,.018),0x557777,0,2.25,.451),
  box(.083,.63,.056,cream,0,2.25,.48),box(.47,.069,.057,cream,0,2.27,.48));
 const gateDoor=combine(doorParts);gateDoor.position.copy(gateFrame.position);gateDoor.rotation.copy(gateFrame.rotation);
 gateDoor.name='serneld-carved-door';field.add(gateDoor);

 let daisY=0;
 const dais=serneldDais.map(({radius,top,h,offset},i)=>{
  const y=daisY+h*.5;daisY+=h;
  return part(new T.CylinderGeometry(top,radius,h,24),[stone[1],stone[0],stone[2],purple][i],0,y,offset);
 });
 for(let i=0;i<12;i++){
  const a=i*Math.PI/6;dais.push(box(.27,.016,.064,brass,Math.cos(a)*1.61,.468,-.53+Math.sin(a)*1.61,0,-a,0));
 }
 const throneBack=[[-.81,.27],[-.82,2.22],[-.64,2.55],[-.51,2.78],[-.29,2.76],[0,3.17],[.29,2.76],[.51,2.78],[.64,2.55],[.82,2.22],[.81,.27]];
 dais.push(
  part(profile(throneBack,.29,.047),stone[1],0,.24,-.831),
  part(profile(throneBack.map(([a,b])=>[a*.83,b*.87]),.093,.029),iron,0,.32,-.505),
  part(profile(throneBack.map(([a,b])=>[a*.69,b*.76]),.052,.027),brass,0,.39,-.388),
  part(profile(throneBack.map(([a,b])=>[a*.61,b*.71]),.042,.024),purple,0,.43,-.316),
  plank(1.53,.39,1.08,stone[3],0,.61,-.71),
  part(profile([[-.65,-.062],[.64,-.062],[.58,.069],[-.58,.075]],.94,.032),purple,0,.856,-.641),
  part(profile([[0,.37],[.251,0],[0,-.339],[-.25,0]],.062,.013),brass,0,2.701,-.444),
  part(new T.OctahedronGeometry(.162).scale(.71,1.18,.64),0x70ced3,0,2.7,-.358)
 );
 for(const k of [-1,1]){
  dais.push(plank(.304,.74,1.13,stone[0],k*.82,.752,-.722),
   plank(.357,.135,1.13,stone[3],k*.82,1.166,-.702),
   plank(.21,.27,.18,brass,k*.82,.923,.389),
   part(profile([[-.225,.03],[-.21,2.51],[0,2.78],[.21,2.51],[.225,.03]],.21,.027),stone[2],k*.799,.41,-.873),
   ...banner(1.19,2.69,k*2.235,4.4,-2.65,purple));
 }
 const throne=combine(dais);throne.position.set(-157.5,12,-34);throne.rotation.y=Math.PI/2;
 throne.name='serneld-carved-throne';room.add(throne);
 return {gateDoor};
}

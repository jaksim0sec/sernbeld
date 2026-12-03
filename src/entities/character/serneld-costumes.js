import {serneldMeshStyle} from './serneld-meshes.js';

const palette={
 red:0x983e40,redEdge:0xc57660,shadowRed:0x613030,leather:0x564036,tan:0x8f634a,leatherEdge:0xaf8158,
 linen:0xc8b69a,purple:0x514063,lightPurple:0x796389,indigo:0x393247,gold:0xbd9a5e,
 oldGold:0x90744c,steel:0x817d81,darkSteel:0x47444e,steelEdge:0xb5aa9c,boneFur:0xd9cbbb,gem:0x43c8d9
};

export function createSerneldCostumes(T){
 const {part,box,ball,tube,sheet,profile,rod,combine}=serneldMeshStyle(T);
 const outfits=new Map();
 const {red,redEdge,shadowRed,leather,tan,leatherEdge,linen,purple,lightPurple,indigo,gold,oldGold,steel,darkSteel,steelEdge,boneFur,gem}=palette;
 const mantleShape=(width,length,depth,spread=1.35,slant=0)=>sheet(14,7,(u,v)=>{
  const a=u*2-1,fold=Math.cos(u*Math.PI*7),tear=.08*(.5+.5*Math.sin(u*47))+.11*Math.pow(Math.abs(a),2.6);
  return [a*width*(.7+v*spread)+v*slant,-v*(length-tear),-depth*(.9+.38*v)+depth*.43*a*a+fold*.027*v];
 });
 function tabard(width,length,z,color,edge){
  const panel=(u,v)=>[(u-.5)*width*(1+.18*v),-v*(length-.095*Math.abs(Math.sin(u*12))),z+.016*Math.cos(u*17)*v+.04*v*v];
  return [
   part(sheet(10,6,panel),color),
   ...[0,.96].map(offset=>part(sheet(2,6,(u,v)=>panel(offset+u*.04,v).map((p,i)=>i===2?p+.003:p)),edge)),
   box(width*.42,.023,.009,edge,0,-length*.31,z+.028),
   box(.024,length*.29,.009,edge,0,-length*.31,z+.028)
  ];
 }
 function pouch(w,h,d,x,y,z){
  return [ball(w*.5,h*.52,d*.55,tan,x,y,z),ball(w*.49,h*.21,d*.58,leather,x,y+h*.23,z+.01),
   box(w*.095,h*.72,.012,leatherEdge,x,y+h*.1,z+d*.53),ball(w*.09,w*.09,.012,oldGold,x,y,z+d*.59)];
 }
 function scarf(add){
  add('neck',[
   part(new T.TorusGeometry(.078,.037,7,16).rotateX(Math.PI/2).scale(1.5,1,1.26),shadowRed,0,-.011,0),
   part(new T.TorusGeometry(.077,.029,7,16).rotateX(Math.PI/2).scale(1.61,1,1.29),red,0,.018,.006,0,0,.14),
   ball(.058,.043,.045,red,.091,.006,.079)
  ]);
  // Two pieces trail from the knot and fold across the outside of the clavicle.
  add('ribcage',[
   part(mantleShape(.065,.36,.049,.32,.124),red,.151,.131,-.085,0,.45,.25),
   part(mantleShape(.039,.29,.038,.58,.095),shadowRed,.152,.128,-.098,0,.21,.02),
   part(profile([[-.064,.035],[.025,.087],[.091,.067],[.037,-.055],[-.076,-.098]],.006),red,.07,.071,.108,0,-.13,.16)
  ]);
 }
 function leathers(add,archer=false){
  add('ribcage',[
   rod([-.13,.083,.07],[.082,-.152,.092],.019,leatherEdge),rod([-.131,.083,.084],[.081,-.152,.103],.012,tan),
   box(.053,.041,.019,oldGold,-.035,-.016,.104,0,0,.51),
   box(.026,.020,.021,darkSteel,-.035,-.016,.107,0,0,.51),
   ...(archer?[rod([-.08,-.12,-.11],[.13,.29,-.125],.056,leather,.072),ball(.073,.045,.065,tan,.129,.28,-.125),
    ...[0,1,2,3].map(i=>rod([.074+i*.022,.22,-.14],[.116+i*.023,.415+i*.018,-.13],.007,linen)),
    ...[0,1,2,3].map(i=>part(profile([[-.012,0],[.011,.021],[.011,.082],[-.013,.05]],.004,.001),i%2?redEdge:linen,.116+i*.023,.36+i*.018,-.13))]:[])
  ]);
  add('pelvis',[
   part(new T.TorusGeometry(.12,.023,6,14).rotateX(Math.PI/2).scale(1.09,1,.67),leather,0,.023,-.018),
   box(.067,.039,.018,leatherEdge,0,.023,.066),...pouch(.109,.139,.063,archer?-.105:.118,-.008,.05),
   part(mantleShape(.12,.23,.05,.22),leather,0,.025,-.01)
  ]);
  for(const side of ['left','right']){
   const k=side==='left'?-1:1;
   add('shin_'+side,[tube(.06,.044,.074,tan,-k*.016,-.123,-.023),
    tube(.062,.06,.025,leather,-k*.016,-.096,-.023)]);
   add('forearm_'+side,[tube(.052,.041,.082,leather,k*.043,-.051,.006,0,0,-k*.6),
    tube(.054,.052,.022,leatherEdge,k*.033,-.032,.006,0,0,-k*.6)]);
  }
 }
 function hood(add){
  const hoodAt=(u,v)=>{
   const a=u*Math.PI*2,b=.9+v*(Math.PI-.9);
   return [Math.cos(a)*Math.sin(b)*.304,.192+Math.sin(a)*Math.sin(b)*.258-v*.017,.016+Math.cos(b)*.267];
  };
  add('head',[
   part(sheet(24,12,hoodAt),leather),
   part(sheet(24,3,(u,v)=>hoodAt(u,v*.11).map((c,i)=>i===2?c+.009:c)),linen),
   part(mantleShape(.092,.21,.094,.56,-.025),tan,.016,.1,-.112),
  ]);
  add('ribcage',[part(mantleShape(.15,.46,.085,.83,.08),indigo,0,.12,-.055)]);
 }
 function mage(add){
  const outline=[[-.31,-.024],[-.24,.036],[-.08,.061],[.11,.048],[.32,.014],[.30,-.046],[.12,-.058],[-.06,-.063],[-.25,-.058]];
  const hat=(u,v)=>{
   const a=u*2*Math.PI,r=.174*(1-v)**.94;
   return [Math.cos(a)*r+.19*v*v,.346+v*.264,Math.sin(a)*r-.095*v*v];
  };
  add('head',[
   part(sheet(24,4,(u,v)=>{
    const a=u*2*Math.PI;return [Math.cos(a)*(.15+.181*v),.338+.035*Math.sin(2*a)*v+.038*Math.cos(a),.015+Math.sin(a)*(.115+.154*v)];
   }),purple),
   part(sheet(18,10,hat),purple),
   part(sheet(18,3,(u,v)=>hat(u,v*.15+.02).map((c,i)=>i===1?c+.006:c*1.045)),oldGold),
   part(profile(outline,.014),indigo,0,.323,-.01,-Math.PI/2,0,-.09),
   ball(.026,.032,.015,gem,.053,.349,.176)
  ]);
  add('ribcage',[
   part(mantleShape(.19,.56,.11,.86,.14),purple,0,.14,-.048),
   part(mantleShape(.126,.32,.07,1.0,-.04),lightPurple,0,.146,-.05),
   rod([-.174,.10,.053],[.096,-.149,.133],.018,tan),
   ball(.048,.032,.02,gold,.081,.07,.125)
  ]);
  add('pelvis',[
   part(new T.TorusGeometry(.137,.027,6,16).rotateX(Math.PI/2).scale(1.11,1,.72),leather,0,.027,-.024),
   ...tabard(.193,.4,.103,purple,oldGold),...pouch(.101,.149,.074,-.145,-.043,.047),
   ...pouch(.075,.102,.064,.145,-.041,.041)
  ]);
  for(const side of ['left','right']){
   const k=side==='left'?-1:1;
   add('upper_arm_'+side,[
    part(mantleShape(.076,.25,.023,.62),purple,k*.045,.025,-.027,0,0,k*.28),
    tube(.062,.081,.071,indigo,k*.039,-.062,.011,0,0,k*-.62)
   ]);
  }
 }
 function armor(add,style){
  const warden=style==='stone',royal=style==='royal',s=warden?2.04:royal?1.23:1;
  const shell=royal?0x545969:steel,trim=warden?steelEdge:oldGold,cloth=warden?0x464053:royal?purple:shadowRed;
  const p=(pts,depth,...args)=>part(profile(pts.map(([x,y])=>[x*s,y*s]),depth*s,.012*s),...args);
  // A curved breastplate fits around the ribs with a raised sternum and lapped lower plates.
  const breast=(u,v)=>{
   const a=u*2-1,w=(warden?.24:.175)*(.88+.34*Math.sin(v*Math.PI)-.37*v)*s;
   return [a*w,((warden?.168:.11)-v*(warden?.355:.274)-.027*v*Math.abs(a))*s,
    ((warden?.193:.158)-.079*Math.abs(a)**1.7-.046*v)*s];
  };
  add('ribcage',[
   part(sheet(18,10,breast),shell),
   part(sheet(18,3,(u,v)=>breast(u,v*.11).map((x,i)=>i===2?x+.008:x)),trim),
   ...[0,1].map(i=>p([[-.115,.029],[.115,.029],[.103,-.008],[0,-.035],[-.103,-.008]],.023,darkSteel,0,(-.151-i*.041)*s,(.093-i*.008)*s)),
   p([[0,.063],[.027,.013],[0,-.041],[-.027,.013]],.012,trim,0,-.004*s,(warden?.184:.152)*s),
   ...(royal||warden?[part(mantleShape(.23*s,(warden?.75:.59)*s,.12*s,1.14,.06*s),cloth,0,.113*s,-.035*s)]:[])
  ]);
  add('pelvis',[
   part(new T.TorusGeometry(.142*s,.036*s,7,16).rotateX(Math.PI/2).scale(1.14,1,.77),darkSteel,0,.022*s,-.022*s),
   ...tabard(.20*s,(warden?.51:.48)*s,.116*s,cloth,trim),
   p([[-.046,.032],[.046,.032],[.041,-.024],[-.041,-.024]],.017,trim,0,.021*s,.109*s)
  ]);
  for(const side of ['left','right']){
   const k=side==='left'?-1:1;
   const shoulder=(u,v)=>{
    const a=(u-.5)*2;
    return [k*(.055+v*(warden?.18:.105)+.02*Math.cos(a*1.5))*s,
     ((warden?.143:.095)*(1-v**1.7)-.053*Math.abs(a)**1.65)*s,a*((warden?.155:.11)-.027*v)*s];
   };
   add('upper_arm_'+side,[
    part(sheet(12,7,shoulder),shell),
    part(sheet(12,2,(u,v)=>shoulder(u,.81+.19*v).map((n,i)=>i===1?n+.005:n)),trim),
    p([[-.063,.055],[.062,.069],[.074,-.025],[0,-.084],[-.067,-.036]],.026,darkSteel,k*.079*s,-.055*s,.02*s,0,k*.28,-k*.21),
    ball(.015*s,.015*s,.014*s,trim,k*.088*s,.013*s,.086*s),
    ...(warden?[p([[-.11,.06],[.122,.063],[.14,-.026],[.087,-.153],[-.085,-.124]],.053,shell,k*.129*s,-.032*s,.074*s,0,k*.29,-k*.29)]:[])
   ]);
   add('forearm_'+side,[
    tube(.065*s,.051*s,.097*s,darkSteel,k*.041*s,-.063*s,.01*s,0,0,-k*.64),
    p([[-.061,.057],[.035,.069],[.048,.031],[.029,-.058],[-.04,-.048]],.023,shell,k*.045*s,-.066*s,.052*s,0,k*.42,k*.52),
    ...(style==='shield'&&side==='left'?[
     p([[-.195,.23],[-.145,.275],[.153,.275],[.195,.21],[.159,-.112],[0,-.281],[-.158,-.111]],.045,trim,-.089,-.065,.128,0,-.24,.2),
     p([[-.159,.196],[-.121,.238],[.125,.235],[.161,.189],[.129,-.089],[0,-.231],[-.127,-.086]],.021,darkSteel,-.095,-.065,.168,0,-.24,.2),
     ball(.077,.077,.045,steel,-.095,-.037,.204)
    ]:[])
   ]);
   add('shin_'+side,[
    p([[-.061,.081],[.049,.088],[.065,.006],[.038,-.135],[0,-.158],[-.044,-.101]],.026,shell,-k*.022*s,-.059*s,.023*s,0,k*.23,k*.07),
    ball(.073*s,.053*s,.048*s,trim,0,.012*s,.04*s)
   ]);
   if(warden){
    add('foot_'+side,[
     box(.244,.093,.288,darkSteel,k*.027,-.14,.097),
     ball(.133,.083,.179,steel,k*.026,-.074,.09),
     box(.248,.035,.079,trim,k*.026,-.058,.218)
    ]);
    add('thigh_'+side,[p([[-.05,.075],[.065,.07],[.057,-.083],[.012,-.109],[-.057,-.078]],.025,shell,k*.041*s,-.15*s,.032*s)]);
   }
  }
  if(style==='shield'){
   add('head',[
    part(new T.SphereGeometry(1,18,8,0,Math.PI*2,0,1.51).scale(.276,.24,.227),darkSteel,0,.171,.01),
    part(new T.TorusGeometry(.25,.021,7,20).rotateX(Math.PI/2).scale(1.06,1,.86),steel,0,.179,.01)
   ]);
  }else{
   const head=warden?1.4:.96;
   add('head',[
    part(new T.SphereGeometry(1,18,8,0,Math.PI*2,0,1.54).scale(.281*head,.236*head,.23*head),shell,0,.181*head,.006),
    ...[-1,1].map(k=>p([[-.047,.095],[.02,.079],[.029,-.025],[-.036,-.073],[-.063,-.014]],.022,trim,k*.227*head,.147*head,.111*head,0,k*.58,k*.18)),
    p([[-.105,.005],[0,.148],[.105,.009],[.04,-.017],[0,-.045],[-.049,-.02]],.025,trim,0,(warden?.278:.245)*head,.215*head),
    ...(warden?[-1,1].map(k=>p([[-.043,-.09],[-.063,.057],[-.037,.139],[.031,.094],[.06,-.079]],.036,darkSteel,k*.285*head,.284*head,.031*head,0,k*.48,k*-.4)):[])
   ]);
  }
 }
 function king(add){
  const crown=(u,v,edge)=>{
   const a=u*Math.PI*2,point=Math.max(0,Math.cos(a*6))**3,r=.167+.032*v;
   return [Math.sin(a)*r,.289+v*(.041+.119*point)+edge,Math.cos(a)*r* .88+.018];
  };
  add('head',[
   part(sheet(60,6,(u,v)=>crown(u,v,0)),gold),
   part(sheet(48,3,(u,v)=>crown(u,v*.2,-.007).map((x,i)=>i===1?x:x*1.025)),oldGold),
   part(new T.OctahedronGeometry(.032).scale(.83,1.4,.63),gem,0,.361,.185)
  ]);
  add('ribcage',[
   part(mantleShape(.265,.96,.114,1.13,.045),purple,0,.203,-.028),
   part(mantleShape(.24,.51,.124,.96,-.051),lightPurple,0,.154,-.014),
   ...[-1,1].flatMap(k=>Array.from({length:5},(_,i)=>ball(.075,.043-i*.003,.07,i%2?linen:boneFur,k*(.045+i*.052),.164-i*.016,.06-i*.018,0,0,k*.22))),
   part(sheet(16,10,(u,v)=>{
    const a=u*2-1;return [a*(.194-.044*v),.14-.40*v,.178-.084*a*a+.029*v+.011*Math.cos(u*26)*v];
   }),purple),
   rod([-.204,.111,.107],[.141,.018,.196],.012,gold),
   ball(.045,.051,.027,oldGold,.141,.023,.171),
   ball(.022,.028,.027,gem,.142,.023,.191)
  ]);
  add('pelvis',[
   ...tabard(.316,.72,.159,indigo,gold),
   part(mantleShape(.221,.72,.107,1.12),lightPurple,0,.018,-.006),
   part(new T.TorusGeometry(.16,.031,7,16).rotateX(Math.PI/2).scale(1.1,1,.71),oldGold,0,.017,-.02)
  ]);
  for(const side of ['left','right']){
   const k=side==='left'?-1:1;
   add('upper_arm_'+side,[
    part(mantleShape(.12,.37,.087,.63),indigo,k*.019,.063,-.005,0,0,k*.24),
    tube(.078,.092,.169,purple,k*.061,-.066,.003,0,0,-k*.57)
   ]);
   add('forearm_'+side,[tube(.065,.073,.084,purple,k*.081,-.091,.013,0,0,-k*.71),
    tube(.074,.071,.017,gold,k*.104,-.12,.014,0,0,-k*.71)]);
  }
 }
 function dress(actor,role){
  let outfit=outfits.get(role.roleTag);
  if(!outfit){
   const pieces=new Map();
   const add=(joint,parts)=>pieces.set(joint,[...pieces.get(joint)??[],...parts]);
   if(role.roleTag==='SWORDSMAN'){leathers(add);scarf(add);}
   if(role.roleTag==='ARCHER'){leathers(add,true);hood(add);}
   if(role.roleTag==='MAGE_COMMANDER')mage(add);
   if(role.armor)armor(add,role.armor);
   if(role.body==='king')king(add);
   outfit=[...pieces].map(([joint,parts])=>{
    const mesh=combine(parts);mesh.name='serneld-costume:'+joint;
    return [joint,mesh];
   });
   outfits.set(role.roleTag,outfit);
  }
  const meshes=[];
  for(const [joint,template] of outfit){
   const mesh=template.clone();actor.B[joint].add(mesh);meshes.push(mesh);
  }
  return meshes;
 }
 function wardenPoleaxe(){
  const head=[[-.143,.147],[-.313,.224],[-.564,.118],[-.624,-.197],[-.448,-.16],[-.308,-.045],[-.104,-.09],
   [.14,-.07],[.305,-.128],[.407,.011],[.352,.174],[.198,.206],[.096,.133],[.009,.335],[-.075,.203]];
  const mesh=combine([
   tube(.035,.046,1.92,tan,0,.265,0),
   tube(.069,.061,.28,darkSteel,0,1.115,0),tube(.047,.057,.175,oldGold,0,-.628,0),
   tube(.053,.053,.24,leather,0,0,0),
   ...[-.107,-.066,-.025,.016,.057,.098].map(y=>tube(.055,.055,.015,leatherEdge,0,y,0,0,0,.14)),
   part(profile(head,.064,.019),steelEdge,0,1.224,-.045),
   part(profile(head.map(([x,y])=>[x*.86,y*.76]),.079,.012),darkSteel,0,1.229,-.052),
   part(profile([[0,.149],[.102,0],[0,-.145],[-.102,0]],.063),gold,0,1.225,-.045),
   part(new T.OctahedronGeometry(.057),gem,0,1.227,.061)
  ]);
  mesh.name='침묵의 문지기 장병기';mesh.userData.handleY=0;
  mesh.userData.weaponTipLocal=new T.Vector3(-.34,1.4,0);
  mesh.userData.assetReady=Promise.resolve(true);
  return mesh;
 }
 function addWorkTools(actor){
  const tools={
   mending:combine([tube(.016,.018,.165,tan,0,.073,0,0,0,.18),box(.095,.06,.057,darkSteel,-.022,.145,.01,0,0,.18)]),
   masonry:combine([tube(.014,.018,.165,leatherEdge,0,.074,0,0,0,.15),tube(.046,.046,.09,steel,-.015,.153,0,0,0,Math.PI*.55)]),
   sorting:combine([part(new T.IcosahedronGeometry(.071,0).scale(1,.62,.77),steelEdge,0,.016,.039)])
  };
  for(const tool of Object.values(tools)){
   tool.position.copy(actor._armRig.right.grip);
   tool.rotation.x=Math.PI/2;tool.visible=false;actor.B.hand_right.add(tool);
  }
  actor.showWorkTool=(duty,t)=>{
   for(const [id,tool] of Object.entries(tools))tool.visible=id===duty&&(id!=='sorting'||t%3.2>.38&&t%3.2<2.63);
  };
 }
 return {dress,wardenPoleaxe,addWorkTools};
}

// Writes assets/motions/claude-v1/eastern.json: how the hwando and the jochong
// are handled. Key poses only; the sampler and the solver do the rest.
//   node tools/build-eastern-motions.mjs
//
// Space of a pose, as in the other groups: metres, +x the body's left, +z ahead,
// hand heights from the hip joint. H(place, held direction, knuckles) for a hand
// that grips; ll 1 for a left hand that holds nothing and may lie as it likes;
// F(x, z, turn, lift, pitch) for a foot. yaw turns the whole body.
import {readFileSync,writeFileSync} from 'node:fs';
const DEG=Math.PI/180;
const D=(yaw,pitch=0)=>[Math.sin(yaw*DEG)*Math.cos(pitch*DEG),Math.sin(pitch*DEG),Math.cos(yaw*DEG)*Math.cos(pitch*DEG)];
const H=(p,a,b)=>[...p,...a,...b],F=(x,z,yaw=0,lift=0,pitch=0,roll=0)=>[x,lift,z,yaw,pitch,roll];
const mul=(a,k)=>a.map(v=>v*k),add=(...v)=>v[0].map((_,i)=>v.reduce((s,q)=>s+q[i],0)),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit=a=>mul(a,1/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const K=(t,e,...poses)=>Object.assign({t,e},...poses.map(p=>structuredClone(p)));
// A pose set down elsewhere: dz ahead, turned by whole turns.
const at=(p,dz,turn=0)=>{const q=structuredClone(p);q.hip[2]+=dz;q.yaw[0]+=turn;for(const f of ['lf','rf']){q[f][2]+=dz;q[f][3]+=turn;}return q;};
const records=[];
function clip(id,{weapon,category='combat',label,duration,keys,phases,end=0,loop=false,modes=['grip','grip'],grip2=-.098,extra={}}){
 for(const k of keys)for(const c of ['hip','yaw','pel','wst','chest','neck','head','lf','rf','kp','lh','rh','lp','rp','g','hs','l2','fs'])if(!Array.isArray(k[c]))throw Error(id+' at '+k.t+' lacks '+c);
 records.push({id:'claude.'+category+'.'+id,format:'full-body-targets-v1',duration,loop,handModes:modes,...(Array.isArray(grip2?.at)?{secondaryGrip:grip2}:{secondaryGripOffset:grip2}),
  referenceEnd:[0,end,0],referencePhases:phases,label,sourceClass:weapon,fieldTags:['physical'],weaponTypes:[weapon],category,...extra,keys});
}

// ================================================================== hwando
// Where the scabbard lies (worn-arms.js) and the hand on the hilt in it.
const SHEATH=D(166,-24),EDGE=D(76,8),MOUTH=[.158,.03,.085];
const hilt=(out=0)=>H(add(MOUTH,mul(SHEATH,-.118-out)),SHEATH,EDGE);
const cup=(back=0)=>H(add(MOUTH,mul(SHEATH,.035+back)),mul(SHEATH,-1),D(96,-34));
// At rest in the scabbard: low, right foot leading, the hand already there.
const SHEATHED={hip:[.01,-.15,0],yaw:[26],pel:[9,2,0],wst:[6,4,0],chest:[7,6,0],neck:[-4,-10,0],head:[-1,-24,0],
 rf:F(-.1,.27,2),lf:F(.15,-.25,50),kp:[14,12],rh:hilt(),lh:cup(),ll:[0],rp:[-.75,-.5,-.1],lp:[.85,-.35,-.6],g:[.8,.86],hs:[0,0],l2:[0],fs:[0]};
// Drawn: both hands high by the right cheek, the blade upright behind them.
const DRAWN={hip:[0,-.12,-.03],yaw:[-36],pel:[5,2,0],wst:[3,-3,0],chest:[1,-7,2],neck:[-2,14,0],head:[-3,30,0],
 lf:F(.09,.27,4),rf:F(-.13,-.27,-58),kp:[10,18],rh:H([-.13,.42,.2],D(-152,66),D(30,22)),lh:H([-.08,.33,.2],D(-152,66),D(-60,10)),ll:[0],
 rp:[-.95,-.25,-.1],lp:[.55,-.85,.1],g:[.9,.9],hs:[.1,.1],l2:[1],fs:[0]};
const S=o=>({...SHEATHED,...o}),W=o=>({...DRAWN,...o});
// The free hand draws the scabbard back while the blade goes forward.
const pulled=H([.2,.04,-.03],mul(D(162,-32),-1),D(100,-40));

// The free hand on its way from the scabbard to the end of the hilt.
const REACH={lh:H([.03,.27,.33],D(-55,55),D(-35,-30)),ll:[1],l2:[0],g:[.4,.9],lp:[.8,-.6,.1]};
// Between low on the left and the upright guard the blade comes round in front.
const RAISE={rh:H([-.04,.26,.42],D(6,52),D(20,-36)),rp:[-.9,-.4,.1]};
// Toward the scabbard the point comes round in front as well.
const ROUND={rh:H([-.03,.24,.44],D(92,14),D(8,-20)),rp:[-.8,-.6,.1]};
clip('hwando',{weapon:'hwando',category:'stance',label:'Hand on the hilt',duration:4.4,loop:true,phases:[[0,4.4,'Ready']],keys:[
 K(0,'io',SHEATHED),K(1.6,'io',S({hip:[.012,-.16,.004],chest:[9,7,0],head:[-2,-25,0]})),K(2.8,'io',S({hip:[.004,-.154,0],chest:[8,5,0],head:[-1,-22,0]})),K(4.4,'io',SHEATHED)]});
clip('hwando-drawn',{weapon:'hwando',category:'stance',label:'Upright guard',duration:3.8,loop:true,phases:[[0,3.8,'Ready']],keys:[
 K(0,'io',DRAWN),K(1.4,'io',W({hip:[.004,-.13,-.026],chest:[3,-6,2],head:[-4,29,0]})),K(2.5,'io',W({hip:[-.004,-.124,-.03],chest:[2,-8,2]})),K(3.8,'io',DRAWN)]});
// Both hands high, the point low across the left: a blow slides off along the blade.
{const GUARD=W({hip:[0,-.16,-.05],yaw:[-10],pel:[9,2,0],wst:[6,0,0],chest:[6,4,0],neck:[-4,0,0],head:[-2,8,0],lf:F(.1,.25,6),rf:F(-.13,-.27,-44),kp:[10,14],rh:H([-.14,.38,.36],D(66,-18),D(20,60)),lh:H([-.05,.35,.4],D(66,-18),D(20,60)),rp:[-.95,-.3,-.1],lp:[.6,-.8,.1]});
clip('hwando-guard',{weapon:'hwando',category:'stance',label:'Ward',duration:.4,loop:true,phases:[[0,.4,'Hold']],keys:[K(0,'io',GUARD),K(.4,'io',GUARD)]});}
// Shake the blade clean, find the mouth with the back of it, slide it home.
const SHAKE=W({hip:[0,-.1,0],yaw:[-10],chest:[4,-14,0],neck:[-3,4,0],head:[2,16,0],rh:H([-.42,.06,.24],D(-42,-34),D(-100,-30)),lh:cup(),l2:[0],rp:[-.7,-.3,-.7],lp:SHEATHED.lp,lf:F(.12,.1,20),rf:F(-.12,-.02,-22)});
const FIND=S({hip:[0,-.09,0],yaw:[16],chest:[8,4,0],neck:[4,-6,0],head:[12,8,0],lf:F(.13,-.14,36),rf:F(-.1,.13,0),rh:H(add(MOUTH,[-.03,.2,.62]),D(172,-10),D(82,6)),lh:cup(-.02),rp:[-.7,-.6,.2]});
clip('hwando-sheathe',{weapon:'hwando',category:'stance',label:'Return the blade',duration:1.45,phases:[[0,.3,'Shake'],[.3,.8,'Find'],[.8,1.45,'Home']],keys:[
 K(0,'io',DRAWN),K(.2,'o3',SHAKE),K(.36,'io',SHAKE),K(.58,'io',SHAKE,FIND,{hip:[0,-.09,0],yaw:[4],chest:[6,-4,0],head:[6,6,0]},ROUND),K(.8,'io',FIND),K(.92,'io',FIND,{rh:hilt(.56)}),
 K(1.22,'io',S({hip:[.004,-.11,0],yaw:[22],chest:[8,5,0],neck:[4,-8,0],head:[14,-6,0],lf:F(.14,-.2,44),rf:F(-.1,.2,0),rh:hilt(.07)})),K(1.3,'i',S({hip:[.004,-.115,0],head:[12,-10,0],rh:hilt()})),K(1.45,'io',SHEATHED)]});

// 1. The draw is the first cut: out of the scabbard, flat across from left to right.
clip('hdraw',{weapon:'hwando',label:'Drawing cut',duration:.86,end:.26,phases:[[0,.16,'Loosen'],[.16,.3,'Draw',1],[.3,.86,'Follow']],keys:[
 K(0,'io',SHEATHED),
 K(.1,'o',S({hip:[.02,-.2,.02],yaw:[40],chest:[12,14,0],neck:[-4,-16,0],head:[-6,-36,0],rf:F(-.1,.3,2,.05,-12),rh:hilt(.03)})),
 K(.165,'s',S({hip:[0,-.19,.16],yaw:[22],pel:[10,-2,0],wst:[7,-4,0],chest:[9,2,0],neck:[-4,-6,0],head:[-6,-18,0],rf:F(-.09,.6,-2),lf:F(.14,-.16,38,.03,24),rh:H([.0,.2,.46],D(112,-6),D(22,4)),lh:pulled})),
 K(.225,'s',S({hip:[-.01,-.19,.22],yaw:[-2],pel:[10,-6,0],wst:[6,-10,0],chest:[7,-12,2],neck:[-3,6,0],head:[-6,8,0],rf:F(-.09,.62,-4),lf:F(.14,-.12,28,.03,28),rh:H([-.24,.3,.44],D(8,4),D(-82,2)),lh:pulled,rp:[-.8,-.5,-.2]})),
 K(.31,'o3',S({hip:[-.02,-.2,.24],yaw:[-26],pel:[9,-8,2],wst:[4,-14,2],chest:[2,-24,5],neck:[-2,16,0],head:[-5,34,0],rf:F(-.09,.62,-6),lf:F(.13,-.1,14,.04,32),rh:H([-.5,.33,.18],D(-88,14),D(-164,4)),lh:pulled,rp:[-.6,-.7,-.5],kp:[16,14]})),
 K(.44,'io',S({hip:[-.02,-.19,.24],yaw:[-27],pel:[8,-8,2],wst:[4,-14,2],chest:[1,-25,5],neck:[-2,16,0],head:[-5,35,0],rf:F(-.09,.62,-6),lf:F(.13,-.1,14,.04,32),rh:H([-.5,.34,.15],D(-94,16),D(-170,4)),lh:pulled,rp:[-.6,-.7,-.5],kp:[16,14]})),
 K(.64,'io',at(W({hip:[0,-.13,-.03],yaw:[-34],rh:H([-.36,.4,.28],D(-84,50),D(-80,-40))}),.26),REACH,{lf:F(.11,.3,8,.06,10)}),K(.86,'io',at(DRAWN,.26))]});

// 2. Both hands: over the head and down across, right shoulder to left hip.
clip('hfold',{weapon:'hwando',label:'Folding cut',duration:.82,end:.3,phases:[[0,.18,'Raise'],[.18,.34,'Cut',1],[.34,.82,'Settle']],keys:[
 K(0,'io',DRAWN),
 K(.16,'io',W({hip:[-.02,-.07,.02],yaw:[-46],pel:[0,-4,0],wst:[-4,-8,2],chest:[-12,-16,5],neck:[2,18,0],head:[-2,44,0],lf:F(.1,.34,4,.07,-16),rh:H([-.16,.6,.02],D(-168,30),D(14,60)),rp:[-.95,.25,.1],lp:[.7,.3,.6]})),
 K(.25,'s',W({hip:[.01,-.15,.24],yaw:[-18],pel:[10,6,0],wst:[8,6,0],chest:[10,10,-4],neck:[-4,-2,0],head:[-6,6,0],lf:F(.11,.66,4),rf:F(-.14,-.16,-38,.03,24),rh:H([-.02,.3,.5],D(-6,24),D(28,-62)),rp:[-.9,-.3,-.1],lp:[.8,-.4,.2]})),
 K(.34,'o3',W({hip:[.03,-.21,.3],yaw:[4],pel:[14,14,0],wst:[10,12,-2],chest:[14,22,-7],neck:[-6,-10,0],head:[-6,-26,3],lf:F(.11,.66,4),rf:F(-.14,-.12,-26,.04,30),rh:H([.1,.05,.45],D(54,-42),D(96,-52)),rp:[-.7,-.6,.1],lp:[.9,-.2,-.2],kp:[10,16]})),
 K(.52,'io',W({hip:[.03,-.21,.3],yaw:[5],pel:[14,14,0],wst:[10,12,-2],chest:[14,23,-7],neck:[-6,-10,0],head:[-6,-27,3],lf:F(.11,.66,4),rf:F(-.14,-.12,-26,.04,30),rh:H([.11,.04,.44],D(58,-44),D(100,-52)),rp:[-.7,-.6,.1],lp:[.9,-.2,-.2],kp:[10,16]})),
 K(.67,'io',at(W({hip:[.01,-.15,-.02],yaw:[-18],chest:[5,4,0],head:[-4,12,0]}),.3),RAISE,{lf:F(.11,.5,4),rf:F(-.14,-.1,-30,.03,20)}),K(.82,'io',at(DRAWN,.3))]});

// 3. A full turn on the ball of the left foot, the blade level all the way round.
{const ARM={rh:H([-.42,.27,.24],D(-58,8),D(-148,2)),lh:H([.42,.2,.17],D(-20,60),D(50,-20)),ll:[1],l2:[0],g:[.3,.92],rp:[-.6,-.7,-.5],lp:[.7,-.6,-.3]};
const spin=(yaw,dz,o={})=>{
 // The feet lead with the pelvis: the left turns on the spot, the right swings round it.
 const a=yaw*DEG,c=Math.cos(a),q=Math.sin(a),off=(x,z)=>[x*c+z*q,z*c-x*q],l=off(.09,.03),r=off(-.1,-.09);
 return W({hip:[0,-.1,dz],yaw:[yaw],pel:[4,-4,0],wst:[2,-8,2],chest:[0,-14,5],neck:[-2,10,0],head:[-3,24,0],lf:F(l[0],dz+l[1],yaw+12,.02,8),rf:F(r[0],dz+r[1],yaw-14,.07,16),kp:[8,10],...ARM,...o});};
const LAND={hip:[-.01,-.19,.34],yaw:[-376],pel:[6,-4,0],lf:F(.12,.6,-362),rf:F(-.14,.08,-412),head:[-6,32,0],kp:[12,16]};
clip('hturn',{weapon:'hwando',label:'Turning cut',duration:1.12,end:.36,phases:[[0,.24,'Wind'],[.24,.66,'Turn',1],[.66,1.12,'Land']],keys:[
 K(0,'io',DRAWN),
 K(.2,'io',W({hip:[.01,-.19,.0],yaw:[4],pel:[10,6,0],wst:[8,12,0],chest:[8,20,-3],neck:[-2,-10,0],head:[-6,-22,0],rh:H([.12,.26,.38],D(104,6),D(14,0)),lh:H([.08,.26,.34],D(0),D(0,1)),lf:F(.11,.2,18),rf:F(-.14,-.2,-24),rp:[-.6,-.8,.1],lp:[.9,-.4,-.1],kp:[12,16]})),
 K(.28,'s',spin(-40,.06,{rh:H([-.2,.28,.46],D(-4,6),D(-94,2))})),...[-85,-130,-175,-220,-265,-310].map((y,i)=>K(.325+i*.047,'s',spin(y,.1+i*.036))),
 K(.64,'o',spin(-368,.33,LAND)),K(.76,'io',spin(-376,.36,{...LAND,hip:[-.01,-.19,.36],rh:H([-.46,.3,.16],D(-84,14),D(-172,2))})),
 K(.94,'io',at(W({hip:[0,-.14,-.02],yaw:[-28],rh:H([-.36,.4,.28],D(-84,50),D(-80,-40))}),.36,-360),REACH),K(1.12,'io',at(DRAWN,.36,-360))]});}

// 4. Geumgye-dongnip, the golden cock on one leg; then the whole body falls into the cut.
{const COCK=W({hip:[-.03,.0,-.05],yaw:[-52],pel:[-3,0,0],wst:[-3,-4,0],chest:[-7,-8,3],neck:[0,20,0],head:[-1,48,0],lf:F(.04,.13,-14,.5,28),rf:F(-.07,-.07,-62),kp:[-6,10],
 rh:H([-.15,.55,.13],D(-150,74),D(30,14)),lh:H([-.1,.45,.13],D(0),D(0,1)),rp:[-1,.15,.0],lp:[.55,-.75,.35]});
const FALL=W({hip:[.0,-.31,.62],yaw:[-12],pel:[20,2,0],wst:[14,2,0],chest:[12,2,0],neck:[-12,0,0],head:[-12,10,0],lf:F(.12,1.02,4),rf:F(-.15,.12,-22,.05,38),kp:[10,16],
 rh:H([-.02,-.02,.54],D(-2,-20),D(178,-70)),lh:H([.04,-.04,.45],D(0),D(0,1)),rp:[-.8,-.5,-.1],lp:[.8,-.5,-.1]});
clip('hrooster',{weapon:'hwando',label:'One leg, falling cut',duration:1.4,end:.62,phases:[[0,.46,'Stand'],[.46,.66,'Fall',1],[.66,1.4,'Rise']],keys:[
 K(0,'io',DRAWN),K(.24,'o',COCK),K(.44,'io',COCK,{hip:[-.03,.015,-.04],rh:H([-.15,.58,.08],D(-158,62),D(22,26))}),
 K(.52,'s',W({hip:[-.01,-.06,.3],yaw:[-34],pel:[6,0,0],wst:[2,0,0],chest:[-6,0,0],neck:[-4,8,0],head:[-6,28,0],lf:F(.1,.78,-2,.2,-10),rf:F(-.12,.0,-42,.01,18),rh:H([-.08,.6,.26],D(-170,72),D(8,18)),rp:[-.95,.1,.1],lp:[.8,-.1,.3]})),
 K(.6,'i',FALL),K(.8,'o',FALL,{hip:[0,-.33,.62],rh:H([-.02,-.05,.54],D(-2,-24),D(178,-66))}),K(1.08,'io',FALL,{hip:[0,-.24,.62],chest:[8,0,0],rh:H([-.04,.1,.5],D(-4,2),D(176,-88))}),K(1.4,'io',at(DRAWN,.62))]});}

// 5. Balcho-simsa, parting the grass to seek the snake: low, long, and past.
{const LOW=S({hip:[.0,-.27,-.08],yaw:[30],pel:[20,2,0],wst:[12,4,0],chest:[12,8,0],neck:[-12,-10,0],head:[-14,-28,0],rf:F(-.11,.3,2),lf:F(.17,-.42,42,.03,26),kp:[18,14],rh:hilt(.02)});
const OUT=S({hip:[.0,-.35,1.56],yaw:[-34],pel:[16,-6,4],wst:[8,-12,4],chest:[6,-30,8],neck:[-6,18,0],head:[-8,40,0],rf:F(-.1,2.06,-6),lf:F(.16,.96,6,.05,44),kp:[22,10],
 rh:H([-.5,.35,.17],D(-90,24),D(-166,4)),lh:H([.24,.02,-.06],mul(D(160,-34),-1),D(100,-40)),rp:[-.6,-.7,-.5]});
clip('hpass',{weapon:'hwando',label:'Low passing cut',duration:1.24,end:1.56,phases:[[0,.2,'Sink'],[.2,.3,'Glide'],[.3,.5,'Cut',1],[.5,1.24,'Stand']],keys:[
 K(0,'io',SHEATHED),K(.18,'o',LOW),
 K(.3,'i',S({hip:[.0,-.3,.72],yaw:[26],pel:[22,0,0],wst:[12,0,0],chest:[12,4,0],neck:[-12,-8,0],head:[-14,-22,0],rf:F(-.1,1.24,2,.12,-10),lf:F(.15,.2,28,.06,44),kp:[18,14],rh:H([.02,.12,.42],D(126,-10),D(36,4)),lh:pulled})),
 K(.38,'s',S({hip:[.0,-.33,1.2],yaw:[-6],pel:[20,-2,0],wst:[10,-8,0],chest:[8,-10,3],neck:[-10,6,0],head:[-10,10,0],rf:F(-.1,1.9,0),lf:F(.16,.7,14,.07,46),kp:[20,12],rh:H([-.22,.18,.48],D(0,2),D(-90,2)),lh:pulled})),
 K(.47,'o3',OUT),K(.68,'io',OUT,{hip:[0,-.355,1.57],rh:H([-.5,.36,.14],D(-95,26),D(-170,4))}),K(.97,'io',at(W({hip:[0,-.17,-.03],yaw:[-34],rh:H([-.36,.4,.28],D(-84,50),D(-80,-40))}),1.56),REACH),K(1.24,'io',at(DRAWN,1.56))]});}

// 6. The blade goes home first; the cut is only seen when it has already happened.
{const DEEP=S({hip:[.02,-.3,-.04],yaw:[44],pel:[20,4,0],wst:[12,8,0],chest:[14,12,0],neck:[2,-12,0],head:[8,-34,0],rf:F(-.1,.42,4),lf:F(.17,-.4,54,.03,20),kp:[20,14],rh:hilt()});
const BURST=S({hip:[-.02,-.2,.42],yaw:[-34],pel:[6,-8,4],wst:[2,-14,4],chest:[-6,-26,9],neck:[-4,20,0],head:[-8,44,0],rf:F(-.1,.86,-6),lf:F(.15,-.1,12,.05,40),kp:[18,12],rh:H([-.44,.66,.02],D(-112,46),D(-190,16)),lh:pulled,rp:[-.75,-.5,-.5]});
const HOME=S({hip:[.0,-.14,.42],yaw:[20],pel:[6,2,0],chest:[6,5,0],neck:[8,-8,0],head:[14,-8,0],rf:F(-.1,.62,0),lf:F(.14,.2,44),kp:[14,12]});
clip('hflash',{weapon:'hwando',label:'Cut of the closing scabbard',duration:2.3,end:.42,phases:[[0,.34,'Return'],[.34,.66,'Still'],[.66,.82,'Flash',1],[.82,1.72,'Close'],[1.72,2.3,'Click']],keys:[
 K(0,'io',DRAWN),K(.12,'io',S({hip:[0,-.14,-.02],yaw:[0],head:[0,2,0],lf:F(.13,.06,24,.03),rf:F(-.12,.0,-20,.03)}),ROUND),K(.23,'io',S({hip:[.01,-.2,-.02],yaw:[28],head:[2,-16,0],rh:hilt(.42)})),K(.36,'o',DEEP),K(.62,'io',DEEP,{hip:[.02,-.32,-.05],yaw:[48]}),
 K(.7,'i',S({hip:[.0,-.24,.3],yaw:[8],pel:[12,-2,0],wst:[8,-4,0],chest:[8,0,0],neck:[-4,0,0],head:[-6,-6,0],rf:F(-.1,.84,0,.03,-6),lf:F(.16,-.2,32,.04,30),kp:[18,12],rh:H([-.12,.3,.48],D(28,10),D(-62,6)),lh:pulled})),
 K(.77,'o3',BURST),K(.9,'io',BURST,{hip:[-.02,-.205,.42],rh:H([-.45,.66,-.02],D(-118,48),D(-196,16))}),
 K(1.05,'io',BURST,HOME,{hip:[-.01,-.17,.42],yaw:[-22],chest:[1,-20,4],neck:[-2,12,0],head:[-2,26,0],lf:F(.14,.02,20,.03,24),rh:H([-.32,.42,.36],D(-46,42),D(-120,10)),rp:[-.8,-.6,-.2]}),K(1.19,'io',HOME,{hip:[0,-.13,.42],yaw:[-2],chest:[4,-8,0],neck:[0,0,0],head:[4,8,0]},ROUND),K(1.34,'io',HOME,{hip:[0,-.12,.42],rh:H(add(MOUTH,[-.03,.2,.62]),D(172,-10),D(82,6)),neck:[2,-4,0],head:[10,2,0]}),K(1.42,'io',HOME,{rh:hilt(.56)}),
 K(1.64,'io',HOME,{rh:hilt(.05)}),K(1.7,'h',HOME,{rh:hilt(.05)}),K(1.73,'i',HOME,{hip:[0,-.15,.42],rh:hilt()}),K(1.95,'io',HOME,{hip:[0,-.15,.42],rh:hilt()}),K(2.3,'io',at(SHEATHED,.42))]});}

// ================================================================= jochong
// barrel: where it points; down: which way its under side looks. The grip meets
// the barrel at TILT, so the hand's own axes follow from these two.
const TILT=28*DEG,cs=Math.cos(TILT),sn=Math.sin(TILT);
const gun=(p,barrel,down=[0,-1,0])=>{const d=unit(barrel),n=unit(add(down,mul(d,-dot(down,d))));return H(p,add(mul(d,cs),mul(n,-sn)),add(mul(d,sn),mul(n,cs)));};
// The left hand from below, y metres along the barrel.
const fore=(y=.27,h=-.036)=>({at:[.035+y*cs+h*sn,-.03+y*sn-h*cs,0],a:[cs,sn,0],b:[.24*sn,-.24*cs,-.97]});
const GUN={weapon:'jochong',grip2:fore()};
const LH=H([.12,.3,.45],D(0),D(-90,20));
// Loaded: left foot ahead, the gun across the body with the muzzle low and out.
const READY={hip:[0,-.055,-.01],yaw:[-40],pel:[5,2,0],wst:[4,-2,0],chest:[4,-4,0],neck:[-2,12,0],head:[-3,34,0],lf:F(.08,.2,4),rf:F(-.1,-.19,-54),kp:[2,4],
 rh:gun([-.17,.13,.2],D(42,-14)),lh:LH,rp:[-.8,-.45,-.45],lp:[.55,-.85,.1],g:[.72,.86],hs:[0,0],l2:[1],fs:[0]};
// The butt lies on the cheek, not in the shoulder; both elbows hang wide.
const AIM={hip:[0,-.06,.01],yaw:[-52],pel:[3,2,0],wst:[2,2,0],chest:[2,2,3],neck:[12,18,-8],head:[13,32,-15],lf:F(.07,.25,-4),rf:F(-.1,-.22,-66),kp:[0,2],
 rh:gun([-.015,.375,.235],D(52,0)),lh:LH,rp:[-.85,-.75,-.1],lp:[.5,-.85,.1],g:[.72,.86],hs:[0,0],l2:[1],fs:[0]};
const R=o=>({...READY,...o}),A=o=>({...AIM,...o});
const KICK=A({hip:[-.01,-.055,-.05],pel:[-1,2,0],wst:[-3,2,0],chest:[-7,0,4],neck:[7,18,-6],head:[7,33,-10],rh:gun([-.045,.39,.185],D(51,9))});
clip('jochong',{...GUN,category:'stance',label:'Ready',duration:4.2,loop:true,phases:[[0,4.2,'Ready']],keys:[
 K(0,'io',READY),K(1.5,'io',R({hip:[.004,-.063,-.008],chest:[6,-3,0],head:[-4,32,0],rh:gun([-.17,.122,.2],D(42,-16))})),K(2.7,'io',R({hip:[-.003,-.058,-.01],chest:[5,-5,0],head:[-3,36,0]})),K(4.2,'io',READY)]});

// Loading. wp is the gun's own place: neither hand has it for good.
{// The butt on the ground beside the left foot, the muzzle before the chest.
const FOOT=[.17,-.66,.06],LEAN=D(-14,71),stand=()=>gun(FOOT,LEAN,D(166,0)),muzzle=y=>add(FOOT,mul(LEAN,.03+y));
const G={hip:[0,-.07,-.01],yaw:[-20],pel:[4,2,0],wst:[4,6,0],chest:[8,14,0],neck:[6,2,0],head:[14,8,0],lf:F(.13,.16,8),rf:F(-.13,-.12,-32),kp:[8,12],wp:stand(),gw:[1],rod:[0],
 lh:H(add(muzzle(.8),[.03,0,.0]),LEAN,D(-110,-6)),lp:[.8,-.5,-.1],rp:[-.8,-.5,-.3],g:[.7,.6],hs:[0,0],l2:[0],fs:[0]};
const belt=H([-.13,-.02,.24],D(20,-70),D(10,10)),mouth=H(add(muzzle(1.06),[-.04,.05,.02]),D(80,-50),D(-10,-30));
const ram=out=>H(add(muzzle(1.05),mul(LEAN,out)),mul(LEAN,-1),D(30,10));
clip('jochong-load',{...GUN,category:'stance',label:'Loading',duration:2.6,phases:[[0,.35,'Ground'],[.35,.95,'Powder and ball'],[.95,1.85,'Ram'],[1.85,2.6,'Prime']],keys:[
 K(0,'io',READY,{wp:READY.rh,gw:[0],rod:[0]}),
 K(.34,'io',READY,G,{rh:H([-.12,.16,.3],D(30,-20),D(-60,10))}),
 K(.52,'io',READY,G,{rh:belt,head:[22,-6,0],chest:[10,-6,0]}),
 K(.8,'io',READY,G,{rh:mouth,head:[8,14,0]}),K(.95,'io',READY,G,{rh:add(mouth,[0,.02,0,0,0,0,0,0,0]),head:[8,14,0]}),
 K(1.08,'io',READY,G,{rh:ram(.08),rod:[0]}),K(1.12,'io',READY,G,{rh:ram(.24),rod:[1],chest:[3,18,0],head:[-2,10,0]}),
 K(1.3,'i',READY,G,{hip:[0,-.12,0],rh:ram(.05),rod:[1],chest:[14,14,0],head:[14,8,0]}),K(1.44,'io',READY,G,{rh:ram(.22),rod:[1],chest:[4,18,0],head:[0,10,0]}),
 K(1.6,'i',READY,G,{hip:[0,-.13,0],rh:ram(.02),rod:[1],chest:[15,14,0],head:[15,8,0]}),K(1.76,'io',READY,G,{rh:ram(.2),rod:[1],chest:[5,14,0],head:[2,12,0]}),
 K(1.88,'io',READY,G,{rh:H([-.1,.14,.32],D(30,-20),D(-60,10)),rod:[0]}),
 // Up to the face: breathe on the match until it glows.
 K(2.12,'io',READY,{wp:gun([-.06,.3,.27],D(56,10)),gw:[1],rod:[0],yaw:[-34],rh:gun([-.06,.3,.27],D(56,10)),neck:[8,14,-6],head:[16,16,-10],lh:LH}),
 K(2.36,'io',READY,{wp:gun([-.06,.3,.27],D(56,10)),gw:[0],rod:[0],yaw:[-34],rh:gun([-.06,.31,.27],D(56,10)),neck:[10,14,-6],head:[19,16,-10],lh:LH}),
 K(2.6,'io',READY,{wp:READY.rh,gw:[0],rod:[0]})]});}

// Fire from the cheek: still, a flash in the pan, then the whole gun jumps.
clip('jfire',{...GUN,label:'Fire',duration:1.2,phases:[[0,.2,'Raise'],[.2,.42,'Still'],[.42,.6,'Fire',1],[.6,1.2,'Lower']],keys:[
 K(0,'io',READY),K(.2,'o',AIM),K(.42,'io',AIM,{hip:[0,-.064,.014]}),K(.49,'o3',KICK),K(.66,'io',KICK,{rh:gun([-.03,.38,.21],D(52,4))}),K(.82,'io',A({neck:[6,16,-4],head:[5,32,-6]})),K(1.2,'io',READY)]});
// Kneeling, the elbow on the knee.
{const KNEEL=A({hip:[-.02,-.54,-.02],yaw:[-46],pel:[4,2,0],wst:[5,4,0],chest:[8,4,3],lf:F(.1,.34,-2),rf:F(-.13,-.42,-34,.07,62),kp:[2,14],lp:[.25,-1,.25],rh:gun([-.015,.375,.24],D(46,0))});
clip('jkneel',{...GUN,label:'Kneeling shot',duration:1.8,phases:[[0,.34,'Kneel'],[.34,.86,'Still'],[.86,1.04,'Fire',1],[1.04,1.8,'Rise']],keys:[
 K(0,'io',READY),K(.34,'io',KNEEL),K(.86,'io',KNEEL,{hip:[-.02,-.545,-.016]}),K(.93,'o3',KNEEL,{hip:[-.03,-.53,-.08],chest:[-3,2,4],neck:[8,18,-6],head:[8,32,-10],rh:gun([-.045,.39,.19],D(45,9))}),K(1.14,'io',KNEEL,{rh:gun([-.03,.38,.215],D(46,4))}),K(1.3,'io',KNEEL,{neck:[2,16,-2],head:[0,30,-4]}),K(1.8,'io',READY)]});}
// Small shot from the hip, feet wide; it throws the shooter back.
{const HIPS=R({hip:[0,-.24,.04],yaw:[-46],pel:[10,2,0],wst:[8,4,0],chest:[8,4,0],neck:[-8,14,0],head:[-10,30,0],lf:F(.14,.44,0),rf:F(-.18,-.42,-70),kp:[14,20],rh:gun([-.2,.1,.14],D(46,2)),rp:[-.7,-.3,-.7]});
const back=(p,dz)=>at(p,dz);
clip('jscatter',{...GUN,label:'Small shot',duration:1.3,end:-.5,phases:[[0,.36,'Brace'],[.36,.5,'Fire',1],[.5,1.3,'Slide']],keys:[
 K(0,'io',READY),K(.22,'o',HIPS),K(.36,'io',HIPS,{hip:[0,-.26,.05]}),K(.44,'o3',back(HIPS,-.2),{pel:[-6,2,0],chest:[-10,2,2],head:[-2,34,0],rh:gun([-.23,.14,.06],D(45,15))}),
 K(.66,'o',back(HIPS,-.5),{pel:[2,2,0],chest:[-2,2,0],rh:gun([-.215,.115,.1],D(46,7))}),K(.86,'io',back(HIPS,-.5)),K(1.3,'io',at(READY,-.5))]});}
// Empty: the butt comes round, then up under the chin.
clip('jbash',{...GUN,label:'Butt stroke',duration:.78,end:.24,phases:[[0,.17,'Draw back'],[.17,.32,'Strike',1],[.32,.78,'Recover']],keys:[
 K(0,'io',READY),
 K(.15,'io',R({hip:[-.02,-.13,-.05],yaw:[-66],pel:[8,-4,0],wst:[4,-8,0],chest:[4,-16,0],neck:[-2,20,0],head:[-6,56,0],lf:F(.1,.26,2,.04,-10),rh:gun([-.32,.16,-.04],D(64,12)),rp:[-.6,-.1,-.9]})),
 K(.24,'s',R({hip:[.02,-.15,.16],yaw:[-2],pel:[10,6,0],wst:[6,8,0],chest:[8,12,-3],neck:[-4,-4,0],head:[-6,-4,0],lf:F(.11,.5,4),rf:F(-.14,-.08,-40,.03,24),rh:gun([-.06,.32,.46],D(104,26),D(10,-60)),lp:[.8,-.4,-.3],rp:[-.8,-.3,-.3]})),
 K(.32,'o3',R({hip:[.03,-.15,.22],yaw:[20],pel:[10,10,0],wst:[6,12,0],chest:[8,20,-5],neck:[-4,-12,0],head:[-6,-26,0],lf:F(.11,.5,4),rf:F(-.14,-.04,-36,.03,28),rh:gun([.1,.36,.42],D(142,24),D(50,-50)),lp:[.8,-.4,-.4],rp:[-.8,-.3,-.1]})),
 K(.46,'io',R({hip:[.03,-.15,.22],yaw:[21],pel:[10,10,0],wst:[6,12,0],chest:[8,20,-5],neck:[-4,-12,0],head:[-6,-27,0],lf:F(.11,.5,4),rf:F(-.14,-.04,-36,.03,28),rh:gun([.11,.35,.41],D(144,22),D(52,-50)),lp:[.8,-.4,-.4],rp:[-.8,-.3,-.1]})),
 K(.78,'io',at(READY,.24))]});
clip('jheave',{...GUN,label:'Rising butt',duration:.98,end:.4,phases:[[0,.24,'Sink'],[.24,.42,'Heave',1],[.42,.98,'Recover']],keys:[
 K(0,'io',READY),
 K(.2,'io',R({hip:[-.02,-.27,-.02],yaw:[-58],pel:[16,-4,0],wst:[10,-8,0],chest:[12,-14,0],neck:[-10,20,0],head:[-12,50,0],lf:F(.11,.3,4),rf:F(-.15,-.3,-66),kp:[14,20],rh:gun([-.3,.0,-.06],D(58,44),D(238,46)),rp:[-.6,-.1,-.9]})),
 K(.3,'s',R({hip:[.0,-.13,.22],yaw:[-14],pel:[6,2,0],wst:[2,4,0],chest:[2,6,0],neck:[-6,2,0],head:[-8,10,0],lf:F(.11,.62,4),rf:F(-.13,.04,-34,.08,30),rh:gun([-.12,.22,.46],D(96,68),D(276,22)),rp:[-.8,-.5,-.1],lp:[.7,-.6,.2]})),
 K(.4,'o3',R({hip:[.02,.0,.36],yaw:[12],pel:[-4,8,0],wst:[-6,8,0],chest:[-10,14,-3],neck:[-4,-6,0],head:[-6,-14,0],lf:F(.11,.62,4,0,10),rf:F(-.12,.36,-16,.16,30),kp:[8,10],rh:gun([-.04,.56,.38],D(158,34),D(-30,40)),rp:[-.9,-.2,.2],lp:[.8,-.2,.3]})),
 K(.58,'io',R({hip:[.02,-.08,.38],yaw:[8],pel:[0,6,0],wst:[-2,6,0],chest:[-4,10,-2],neck:[-4,-4,0],head:[-6,-10,0],lf:F(.11,.62,4),rf:F(-.12,.4,-20),kp:[8,10],rh:gun([-.08,.5,.38],D(150,38),D(-36,40)),rp:[-.9,-.2,.2],lp:[.8,-.2,.3]})),
 K(.98,'io',at(READY,.4))]});
// The flask goes first; the ball follows it.
{const toss=o=>R({l2:[0],lp:[.8,-.4,-.3],rh:gun([-.24,.12,.12],D(20,8)),...o});
clip('jpowder',{...GUN,label:'Powder flask',duration:1.7,phases:[[0,.36,'Throw'],[.36,.84,'Aim'],[.84,1,'Fire',1],[1,1.7,'Lower']],keys:[
 K(0,'io',READY),
 K(.2,'io',toss({hip:[-.01,-.14,-.08],yaw:[-10],chest:[-2,18,0],neck:[-2,-6,0],head:[-6,-8,0],lh:H([.34,.1,-.12],D(0,20),D(-90,30)),g:[.8,.86]})),
 K(.33,'s',toss({hip:[0,-.11,.06],yaw:[-34],pel:[8,-4,0],chest:[8,-10,0],neck:[-6,14,0],head:[-10,34,0],lh:H([.18,.5,.46],D(0,60),D(-40,20)),g:[.05,.86]})),
 K(.42,'o3',toss({hip:[0,-.1,.06],yaw:[-40],chest:[6,-12,0],neck:[-6,14,0],head:[-12,38,0],lh:H([.14,.46,.5],D(10,30),D(-40,10)),g:[.05,.86]})),
 K(.62,'io',AIM),K(.84,'io',AIM,{hip:[0,-.064,.014]}),K(.91,'o3',KICK),K(1.08,'io',KICK,{rh:gun([-.03,.38,.21],D(52,4))}),K(1.26,'io',A({neck:[6,16,-4],head:[5,32,-6]})),K(1.7,'io',READY)]});}

// Struck: the one-handed sword's own reactions, taken over for these arms.
for(const weapon of ['hwando','jochong'])for(const source of JSON.parse(readFileSync(new URL('../assets/motions/claude-v1/reactions.json',import.meta.url),'utf8')))if(source.weaponTypes[0]==='sword'&&source.id.endsWith('.sword')){
 const rec=structuredClone(source);rec.id=rec.id.replace(/sword$/,weapon);rec.sourceClass=weapon;rec.weaponTypes=[weapon];
 // The left hand is empty and open; it falls where it falls.
 for(const k of rec.keys)k.ll=[1];records.push(rec);
}
// Fitted to the joints of both bodies. --draft leaves the key poses as authored;
// a name builds that one again and keeps the rest of the file.
const round=v=>typeof v==='number'?Math.round(v*1e3)/1e3:Array.isArray(v)?v.map(round):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,q])=>[k,round(q)])):v;
const file=new URL('../assets/motions/claude-v1/eastern.json',import.meta.url),names=process.argv.slice(2).filter(a=>!a.startsWith('--')),draft=process.argv.includes('--draft');
const old=names.length?JSON.parse(readFileSync(file,'utf8')):[];let out=records;
if(!draft){
 const {createBodies}=await import('./joint-limits.mjs'),{fitAll}=await import('./fit-motions.mjs');
 // Seconds in which the blade runs in the scabbard, or the gun is being loaded.
 const strict={'claude.stance.hwando-sheathe':[[.9,9]],'claude.combat.hdraw':[[0,.13]],'claude.combat.hpass':[[0,.2]],'claude.combat.hflash':[[.1,.62],[1.55,9]],'claude.stance.hwando':[[0,9]],'claude.stance.jochong-load':[[0,9]]};
 out=fitAll(records,await createBodies(),{options:rec=>({coarse:rec.category==='reaction',level:/jochong$|j(fire|kneel|scatter|powder)$/.test(rec.id),strict:strict[rec.id]??[]}),
  kept:rec=>names.length&&!names.some(n=>rec.id.endsWith('.'+n)&&(n.includes('.')||!rec.id.includes('reaction')))&&old.find(r=>r.id===rec.id)||null});
}
const to=process.argv.find(a=>a.startsWith('--to='));writeFileSync(to?to.slice(5):file,'[\n'+out.map(r=>JSON.stringify(round(r))).join(',\n')+'\n]\n');
console.log(out.length+' motions');

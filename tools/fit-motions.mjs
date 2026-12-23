// Fits authored key poses to what the joints allow. The author says where the
// weapon goes; this finds how a body gets there: how each hand lies on the
// handle, where the elbows point, how the feet are set, and by how little the
// weapon has to give way. Both bodies are fitted at once.
//   legs   at the key poses: the feet's turn, the knees, the pelvis
//   arms   30 times a second, written as keys of the arm channels alone
// A pose within every range is not enough: two good poses can lie on opposite
// sides of a joint, and the arm then whips from one to the other between two
// frames. So what a frame costs includes how far each bone turns to the next.
import {createReferenceSampler} from '../src/entities/character/claude-motion-reference.js';
import {applyGestureTargets} from '../src/entities/character/gesture-retarget.js';
import {T,over,ARM,turned as between} from './joint-limits.mjs';
const DEG=Math.PI/180,FPS=30;
const sq=x=>x*x,flat=()=>{};
const V=a=>new T.Vector3(...a);
// Small steps along each parameter, halved when none of them helps.
function descend(cost,x,step,rounds){
 let best=cost(x);const h=step.slice();
 for(let r=0;r<rounds;r++){
  let moved=false;
  for(let i=0;i<x.length;i++)for(const s of [1,-1]){const was=x[i];x[i]=was+s*h[i];const c=cost(x);if(c<best-1e-9){best=c;moved=true;h[i]*=1.3;break;}x[i]=was;}
  if(!moved)for(let i=0;i<h.length;i++)h[i]*=.5;
  if(h.every((v,i)=>v<step[i]*.02))break;
 }
 return best;
}
const strain=o=>{let c=0;for(const k in o)c+=sq(over(k,o[k])/4);return c;};
// Room is kept before the very end of a range.
const ease=o=>{let c=0;for(const k in o)if(/^(wrist|fore)/.test(k))c+=sq(o[k]/55)*.25;else if(/^(armTwist|hipTwist)/.test(k))c+=sq(o[k]/90)*.25;return c;};

// The cheapest way through all frames at once. own[i][c]: what candidate c costs
// in frame i; step(c,d): what going from one to the other costs.
function path(own,count,step){
 const jump=new Float64Array(count*count);for(let c=0;c<count;c++)for(let d=0;d<count;d++)jump[c*count+d]=step(c,d);
 let sum=own[0].slice();const from=[];
 for(let i=1;i<own.length;i++){
  const next=new Float64Array(count),back=new Int32Array(count);
  for(let d=0;d<count;d++){let best=Infinity,at=0;for(let c=0;c<count;c++){const v=sum[c]+jump[c*count+d];if(v<best){best=v;at=c;}}next[d]=best+own[i][d];back[d]=at;}
  sum=next;from.push(back);
 }
 let at=sum.indexOf(Math.min(...sum));const out=[at];for(let i=from.length-1;i>=0;i--){at=from[i][at];out.unshift(at);}return out;
}
const range=(a,b,d)=>Array.from({length:Math.round((b-a)/d)+1},(_,i)=>a+i*d);
const count_=rec=>Math.max(1,Math.round(rec.duration*(rec.loop?5:FPS)));
export function fitLegs(rec,bodies){
 const sample=createReferenceSampler(rec),n=count_(rec),frames=Array.from({length:n+1},(_,f)=>({t:rec.duration*f/n,ch:sample(rec.duration*f/n)}));
 const unit=[45,30],turns=range(-75,75,15),knees=range(-30,30,15),grid=turns.flatMap(a=>knees.map(b=>[a,b]));
 for(const [side,foot,k] of [['L','lf',0],['R','rf',1]]){
  const write=(ch,f,x)=>{ch[foot]=f.ch[foot].slice();ch[foot][3]+=x[0];ch.kp=f.ch.kp.slice();ch.kp[k]+=x[1];};
  const cost=(i,x,list=bodies)=>{const f=frames[i],ch={...f.ch};write(ch,f,x);let c=sq(x[0]/unit[0])+sq(x[1]/unit[1]);
   for(const b of list){applyGestureTargets(T,b.actor,ch,rec,b.solveFoot);const o=b.joints('legs');for(const j in o)if(j.endsWith(side)){c+=sq(over(j,o[j])/3.5)*2/list.length;if(/^hipTwist/.test(j))c+=sq(o[j]/45)*.4;}}
   return c;};
  const own=frames.map((_,i)=>Float64Array.from(grid,x=>cost(i,x,[bodies[0]])));
  const way=path(own,grid.length,(c,d)=>(sq((grid[c][0]-grid[d][0])/14)+sq((grid[c][1]-grid[d][1])/14)));
  const xs=way.map(c=>grid[c].slice());
  for(let pass=0;pass<3;pass++)for(let i=0;i<=n;i++){const near=[xs[i-1],xs[i+1]].filter(Boolean);if(rec.loop&&(i===0||i===n))near.push(xs[i?1:n-1]);descend(x=>{let c=cost(i,x);for(const y of near)c+=sq((x[0]-y[0])/14)+sq((x[1]-y[1])/14);return c;},xs[i],[6,6],16);}
  if(rec.loop)xs[n]=xs[0].slice();
  frames.forEach((f,i)=>{f[foot]=null;const ch={};write(ch,f,xs[i]);f[foot]=ch[foot];(f.kp??=[0,0])[k]=ch.kp[k];});
 }
 merge(rec,frames.map(f=>({t:f.t,lf:f.lf,rf:f.rf,kp:f.kp})),['lf','rf','kp']);
}
// Frames written as keys of some channels alone, over what the author keyed.
function merge(rec,rows,names){
 const keys=new Map();
 for(const k of rec.keys){const body={...k};for(const c of names)delete body[c];keys.set(+k.t.toFixed(4),body);}
 for(const a of rows){const t=+a.t.toFixed(4),near=[...keys.keys()].find(q=>Math.abs(q-t)<.004),own=Object.fromEntries(names.map(c=>[c,a[c]]));
  if(near!==undefined)Object.assign(keys.get(near),own);else keys.set(t,{t,e:rec.loop?'io':'s',...own});}
 rec.keys=[...keys.entries()].sort((a,b)=>a[0]-b[0]).map(([,k])=>k);
}
const quat=(axis,deg)=>new T.Quaternion().setFromAxisAngle(axis,deg*DEG),X=new T.Vector3(1,0,0),Y=new T.Vector3(0,1,0),Z=new T.Vector3(0,0,1);
const vector=q=>{const p=q.clone();if(p.w<0)p.set(-p.x,-p.y,-p.z,-p.w);const n=Math.hypot(p.x,p.y,p.z);return n<1e-9?[0,0,0]:[p.x,p.y,p.z].map(v=>v/n*2*Math.atan2(n,p.w)/DEG);};
// The hand on the handle: roll about it, tilt across the palm, a little yaw.
const lie=(roll,tilt,side)=>quat(X,roll).multiply(quat(Z,-tilt)).multiply(quat(Y,side));
const slackOf=v=>{const n=Math.hypot(...v);return n<1e-6?new T.Quaternion():quat(V(v).divideScalar(n),n);};
const basis=(a,b)=>{const x=V(a).normalize(),y=V(b);y.addScaledVector(x,-y.dot(x)).normalize();return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,new T.Vector3().crossVectors(x,y)));};
const turned=(h,q)=>{const m=basis(h.slice(3,6),h.slice(6,9)).multiply(q);return [...h.slice(0,3),...X.clone().applyQuaternion(m).toArray(),...Y.clone().applyQuaternion(m).toArray()];};
// An elbow's pole turned about the line from shoulder to hand.
const swung=(pole,h,side,deg)=>V(pole).applyAxisAngle(V([h[0]-(side==='l'?.13:-.13),h[1]-.372,h[2]]).normalize(),deg*DEG).toArray();
const HAND={
 // step sizes and what a unit of each departure costs
 //        weapon: aim, aim, roll | on the handle: roll, tilt, side | place: x,y,z | elbow
 r:{step:[5,5,8,8,8,3,.012,.012,.012,14],unit:[11,11,30,38,32,10,.045,.045,.045,70]},
 l:{step:[8,8,8,8,8,3,.012,.012,.012,14],unit:[22,22,40,45,32,12,.035,.035,.035,70]}
};
// What a frame may differ from the next one: a thirtieth of a second.
const GAP=[14,14,20,30,18,10,.05,.05,.05,40];
const TILT=[-12,46],ROLL=125;
// Degrees that a bone may turn from one frame to the next at no cost, and how
// soon more than that is too much.
const FREE=22,STEEP=4.5,whip=(a,fine=1)=>a*fine>FREE?sq((a*fine-FREE)/STEEP)/fine:0;
const SIDE={r:'right',l:'left'};
// A rotation vector and the same one a full turn on are one pose, but what lies
// between two frames depends on which was written.
const near_=(v,to)=>{const n=Math.hypot(...v);if(!to||n<1e-6)return v;let best=v,d=Math.hypot(...v.map((q,i)=>q-to[i]));for(const k of [-360,360]){const w=v.map(q=>q*(1+k/n)),e=Math.hypot(...w.map((q,i)=>q-to[i]));if(e<d){d=e;best=w;}}return best;};
// level: a gun points where it is told and keeps its lock on top; the body gives way.
// strict: [from,to] in seconds where the weapon must be exactly where it is told.
// elbow: degrees that the elbow of an open hand may leave its place.
// open: a hand that holds no weapon; it has to be there, however it is turned.
// coarse: slow motions, thirty frames a second are enough.
// warm: the record holds a good answer already; only ease it.
// rigid: hands that hold without any play ('l' for a bow).
// from/to: fitted channels of the stance that the motion leaves and returns to.
export function fitArms(rec,bodies,{level=false,strict=[],warm=false,rigid='',open='',elbow=70,coarse=false,from=null,to=null}={}){
 const sample=createReferenceSampler(rec),frames=[],soft=rec.loop?.1:.35;let n=count_(rec),fine=1,both=false;
 for(let f=0;f<=n;f++){const t=rec.duration*f/n,ch=sample(t);frames.push({t,ch,r:Array(10).fill(0),l:Array(10).fill(0),q:{r:[],l:[]}});}
 // The edge leads while it cuts; between cuts the blade may lie as it likes.
 const cuts=(rec.category==='reaction'?[]:rec.referencePhases??[]).filter(p=>p[3]).map(p=>[p[0],p[0]+(p[1]-p[0])*.6]),cutting=t=>cuts.some(p=>t>=p[0]-.02&&t<=p[1]),exact=t=>strict.some(p=>t>=p[0]&&t<=p[1]),held=t=>rec.loop||t<.02||t>rec.duration-.02;
 const pose=(ch,f,side,x)=>{
  // Writes one hand of this frame's channels from its parameters.
  const h=f.ch[side+'h'],free=side==='l'&&f.ch.l2[0]<.999;
  const q=quat(Y,x[0]).multiply(quat(Z,x[1])).multiply(quat(X,x[2]));
  if(side==='r'||free){const m=turned(h,q);m[0]+=x[6];m[1]+=x[7];m[2]+=x[8];ch[side+'h']=m;}
  ch['g'+side]=vector(warm?slackOf(f.ch['g'+side]).multiply(lie(x[3],x[4],x[5])):lie(x[3],x[4],x[5]));ch[side+'p']=swung(f.ch[side+'p'],h,side,x[9]);
 };
 const shape=(b,ch,side)=>{applyGestureTargets(T,b.actor,ch,rec,flat);return ARM[SIDE[side]].map(k=>b.actor.B[k].quaternion.clone());};
 // The stances at both ends, as this side's bones have them.
 const rest={r:{},l:{}};for(const [k,ch] of [['from',from],['to',to]])if(ch)for(const side of ['r','l'])rest[side][k]=bodies.map(b=>shape(b,{...ch},side));
 // What each departure costs in this frame.
 const weights=(f,side)=>{
  const {unit}=HAND[side],second=side==='l'&&f.ch.l2[0]>=.999,partly=side==='l'&&!second&&f.ch.l2[0]>.001,loose=side==='l'&&(f.ch.ll?.[0]??0)>.5;
  const between_=!level&&!exact(f.t)&&!held(f.t)&&!cutting(f.t);
  return unit.map((u,k)=>{
   const aim=k<2,roll=k===2,place=k>5&&k<9;let w=1/sq(u);
   if(second&&(aim||roll||place))return 2500;
   if(rigid.includes(side)&&k>2&&k<6)return 2500;
   if(open.includes(side))return k===9?1/sq(elbow):aim||roll?w*.25:place&&exact(f.t)?6*w:w;
   if(side==='r'){
    if(level)return aim?40*w:roll?1/25:w;
    if(exact(f.t))return aim?6*w:roll?1/sq(25):place?6*w:w;
    if(roll)return 1/sq(held(f.t)?14:cutting(f.t)?30:90);
    if(between_)return aim?w/6:place?w/5:w;
   }else if(aim||roll||place)return partly?w*.15:loose&&!place?w*.06:between_?w/3:w;
   return w;});
 };
 const strainOf=(b,side)=>{
  const K=side==='r'?'R':'L',o=b.joints('arms');let c=sq(b.within(SIDE[side])*7);
  for(const k in o)if(k.endsWith(K)){c+=sq(over(k,o[k])/2)*2;if(/^(wrist|fore)/.test(k))c+=sq(o[k]/50)*.35;else if(/^armTwist/.test(k))c+=sq(o[k]/80)*.2;}
  return c;
 };
 const own=(i,side,list)=>{
  const f=frames[i],ch={...f.ch},w=weights(f,side);if(side==='l')pose(ch,f,'r',f.r);
  return x=>{
   pose(ch,f,side,x);let c=sq(Math.max(0,TILT[0]-x[4],x[4]-TILT[1])/3)+sq(Math.max(0,Math.abs(x[3])-ROLL)/4)+sq(Math.max(0,Math.abs(x[5])-14)/3);
   for(let k=0;k<x.length;k++)c+=sq(x[k])*w[k];
   const q=[];for(const b of list){q.push(shape(b,ch,side));c+=strainOf(b,side)/list.length;}
   own.q=q;return c;};
 };
 const drift=(x,y)=>{let c=0;for(let k=0;k<x.length;k++)c+=sq((x[k]-y[k])/GAP[k])*soft*fine;return c;};
 const swing=(p,q)=>{let c=0;for(let b=0;b<p.length;b++)for(let k=0;k<3;k++)c+=whip(between(p[b][k],q[b][k]),fine);return c/p.length;};
 const near=(i,side)=>{
  const at=[];if(i>0)at.push(frames[i-1]);if(i<n)at.push(frames[i+1]);if(rec.loop&&(i===0||i===n))at.push(frames[i?1:n-1]);return at.map(f=>[f[side],f.q[side]]);
 };
 const ends=(i,side)=>[i===0&&rest[side].from,i===n&&rest[side].to].filter(Boolean);
 // At an end the arm is the stance's own, to a few degrees.
 const meet=(q,list)=>{let c=0;for(const e of list)for(let b=0;b<q.length;b++)for(let k=0;k<3;k++)c+=sq(between(q[b][k],e[b][k])/7)/q.length;return c;};
 const grids=(side,loose)=>{
  if(warm)return [Array(10).fill(0)];
  if(open.includes(side))return [-60,0,60].flatMap(a=>range(-90,90,45).flatMap(b=>range(-120,120,60).flatMap(turn=>range(-60,60,20).map(pole=>[a,b,turn,0,8,0,0,0,0,pole]))));
  const free=side==='r'&&!rec.loop&&!level,rolls=rigid.includes(side)?[0]:range(-120,120,20),tilts=rigid.includes(side)?[0]:[-8,16,40];
  // A cut may stop short, or run on, when that spares the arms.
  return (loose&&free?[-32,0,32]:[0]).flatMap(cut=>(free?loose?range(-80,80,40):range(-120,120,40):[0]).flatMap(turn=>rolls.flatMap(roll=>tilts.flatMap(tilt=>range(-150,180,30).map(pole=>[0,cut,turn,roll,tilt,0,0,0,0,pole])))));};
 // The cheapest way through all frames at once. layers[i]: candidates {x:[..],c,q:[..]}
 // of frame i, x the parameters and q the bones of whichever sides are being chosen.
 const chain=layers=>{
  const size=layers[0][0].q.length*4,mats=layers.map(few=>{const m=new Float64Array(few.length*size);few.forEach((a,k)=>a.q.forEach((q,j)=>{m[k*size+j*4]=q.x;m[k*size+j*4+1]=q.y;m[k*size+j*4+2]=q.z;m[k*size+j*4+3]=q.w;}));return m;});
  let sum=layers[0].map(a=>a.c);const back=[];
  for(let i=1;i<layers.length;i++){
   const a=layers[i-1],b=layers[i],p=mats[i-1],q=mats[i],next=new Array(b.length),link=new Int32Array(b.length),order=[...sum.keys()].sort((x,y)=>sum[x]-sum[y]);
   for(let d=0;d<b.length;d++){
    let best=Infinity,at=0;
    for(const c of order){let v=sum[c];if(v>=best)break;
     for(let j=0;j<size&&v<best;j+=4){const e=Math.abs(p[c*size+j]*q[d*size+j]+p[c*size+j+1]*q[d*size+j+1]+p[c*size+j+2]*q[d*size+j+2]+p[c*size+j+3]*q[d*size+j+3]);if(e<.9816)v+=whip(2*Math.acos(Math.min(1,e))/DEG);}
     if(v>=best)continue;for(let k=0;k<b[d].x.length;k++)v+=drift(a[c].x[k],b[d].x[k]);
     if(v<best){best=v;at=c;}}
    next[d]=best+b[d].c;link[d]=at;
   }
   sum=next;back.push(link);
  }
  let at=sum.indexOf(Math.min(...sum));const way=[];for(let i=layers.length-1;i>=0;i--){way[i]=layers[i][at].x;if(i)at=back[i-1][at];}
  return way;
 };
 const listed=(i,side)=>{
  const cost=own(i,side,[bodies[0]]),end=ends(i,side),all=[];
  for(const x of grids(side,both&&!cutting(frames[i].t)&&!exact(frames[i].t)&&!held(frames[i].t))){const c=cost(x),q=own.q;all.push({x:[x],c:c+meet(q,end),q:q[0]});}
  return all.sort((a,b)=>a.c-b.c);
 };
 // Two hands on one handle are chosen together: the left can only go where the
 // right has put it.
 const layers=[];both=frames.some(f=>f.ch.l2[0]>=.999);
 if(both){
  for(let i=0;i<=n;i++){
   const kinds=new Map(),pairs=[];
   for(const a of listed(i,'r')){const [x]=a.x,key=x[1]+'/'+x[2]+'/'+Math.round(x[3]/40)+'/'+Math.round(x[9]/90);if(!kinds.has(key)&&kinds.size<80)kinds.set(key,a);}
   for(const a of kinds.values()){frames[i].r=a.x[0];for(const b of listed(i,'l').slice(0,10))pairs.push({x:[a.x[0],b.x[0]],c:a.c+b.c,q:[...a.q,...b.q]});}
   layers.push(pairs.sort((a,b)=>a.c-b.c).slice(0,600));
  }
  chain(layers).forEach(([r,l],i)=>{frames[i].r=r.slice();frames[i].l=l.slice();});
 }else for(const side of ['r','l'])chain(frames.map((_,i)=>listed(i,side).slice(0,420))).forEach(([x],i)=>{frames[i][side]=x.slice();});
 // What lies between two frames is seen as well: from here on sixty a second.
 if(!rec.loop&&!coarse){
  fine=2;const wide=frames.splice(0);wide.forEach((f,i)=>{if(i){const g=wide[i-1],t=(f.t+g.t)/2,mid=side=>f[side].map((v,k)=>(v+g[side][k])/2);frames.push({t,ch:sample(t),r:mid('r'),l:mid('l'),q:{r:[],l:[]}});}frames.push(f);});n=frames.length-1;
 }
 const settle=i=>{for(const side of ['r','l']){own(i,side,bodies)(frames[i][side]);frames[i].q[side]=own.q;}};
 for(let i=0;i<=n;i++)settle(i);
 for(let pass=0;pass<(coarse?5:10);pass++)for(let k=0;k<=n;k++){
  const i=pass%2?k:n-k,f=frames[i];
  for(const side of ['r','l']){
   const by=near(i,side),end=ends(i,side),cost=own(i,side,bodies),{step}=HAND[side],pulls=side==='r'&&f.ch.l2[0]>.5,byL=pulls?near(i,'l'):null,endL=pulls?ends(i,'l'):null;
   const full=x=>{
    let c=cost(x);const q=own.q;c+=meet(q,end);for(const [y,p] of by)c+=drift(x,y)+swing(q,p);
    // What this does to the hand that holds on.
    if(pulls){const was=f.r;f.r=x;c+=own(i,'l',bodies)(f.l);const ql=own.q;f.r=was;c+=meet(ql,endL);for(const [,p] of byL)c+=swing(ql,p);}
    return c;};
   descend(full,f[side],HAND[side].step.map(v=>v*(pass<4?1:.4)),pulls?9:14);settle(i);
  }
 }
 if(rec.loop)for(const side of ['r','l'])frames[n][side]=frames[0][side].slice();
 // The left hand is read a hundredth of a second late (LAG); its keys lie as much earlier.
 const right=[],left=[];let gr=null,gl=null;
 for(const f of frames){const ch={...f.ch};pose(ch,f,'r',f.r);pose(ch,f,'l',f.l);gr=near_(ch.gr,gr);gl=near_(ch.gl,gl);right.push({t:f.t,rh:ch.rh,rp:ch.rp,gr,gl});left.push({t:Math.max(0,f.t-(rec.loop||f.t===rec.duration?0:.01)),lh:ch.lh,lp:ch.lp});}
 merge(rec,right,['rh','rp','gr','gl']);merge(rec,left,['lh','lp']);
 return rec;
}
export function audit(rec,bodies,fps=60){
 const sample=createReferenceSampler(rec),worst={},fast={};let bad=0,all=0;
 for(const b of bodies){let last=null;for(let t=0;t<=rec.duration+1e-6;t+=1/fps){
  b.actor.pose({});applyGestureTargets(T,b.actor,sample(t),rec,b.solveFoot);const o=b.joints();let hit=0;
  for(const k in o){const e=over(k,o[k]);if(e>5)hit=1;if(e>5&&(!worst[k]||e>worst[k].over))worst[k]={over:e,value:o[k],t,body:b.body};}
  const q=[...ARM.left,...ARM.right].map(k=>[k,b.actor.B[k].quaternion.clone()]);
  if(last)q.forEach(([k,p],i)=>{const a=between(p,last[i][1])*fps/60;if(!(fast[k]?.a>a))fast[k]={a,t};});last=q;
  bad+=hit;all++;
 }}
 const whips=Object.entries(fast).sort((x,y)=>y[1].a-x[1].a);
 return {bad,all,worst,fast,peak:whips[0]};
}
// A two-handed hold that a motion only shifts about stays the hold of its stance;
// worked out anew it could come out another way each time.
function steady(rec,stance){
 const own=stance?.key.rh,keys=rec.keys.filter(k=>k.rh);if(!own||stance.key.l2?.[0]<1||!keys.length||rec.keys.some(k=>k.l2&&k.l2[0]<1))return false;
 if(keys.some(k=>Math.hypot(...k.rh.slice(3).map((v,i)=>v-own[i+3]))>.35))return false;
 const {rh,gr,gl,rp,lp,lh}=stance.ch;for(const k of keys){k.rh=[0,1,2].map(i=>rh[i]+k.rh[i]-own[i]).concat(rh.slice(3));Object.assign(k,{gr,gl,rp,lp,lh});}
 return true;
}
// Fits a set of motions, the stances first: a motion that starts or ends in the
// key pose of a stance starts or ends in that stance as fitted.
export function fitAll(records,bodies,{options=()=>({}),kept=()=>null,log=console.log,save=()=>{}}={}){
 const stances=[],same=(a,b)=>Math.hypot(...a.rh.map((v,i)=>v-b.rh[i]),...a.lh.map((v,i)=>v-b.lh[i]))<.03;
 const order=[...records].sort((a,b)=>(b.category==='stance'&&b.loop?1:0)-(a.category==='stance'&&a.loop?1:0)),done=new Map();
 for(const rec of order){
  const first=structuredClone(rec.keys[0]),last=structuredClone(rec.keys.at(-1)),kind=rec.weaponTypes[0],find=k=>k.rh&&k.lh?stances.find(s=>s.kind===kind&&same(s.key,k))?.ch??null:null;
  let out=kept(rec);
  if(!out){const start=Date.now();fitLegs(rec,bodies);const warm=rec.category==='reaction'&&steady(rec,stances.find(s=>s.kind===kind));fitArms(rec,bodies,{warm,from:rec.loop?null:find(first),to:rec.loop?null:find(last),...options(rec)});out=thin(rec);
   const a=audit(rec,bodies);log(rec.id.padEnd(34),(a.bad+'/'+a.all).padEnd(8),('peak '+a.peak[0]+' '+a.peak[1].a.toFixed(0)+'@'+a.peak[1].t.toFixed(2)).padEnd(34),Object.entries(a.worst).sort((x,y)=>y[1].over-x[1].over).slice(0,5).map(([k,v])=>k+' '+v.value.toFixed(0)+'@'+v.t.toFixed(2)).join('  '),((Date.now()-start)/1000).toFixed(0)+'s');save(out);}
  done.set(rec.id,out);if(rec.category==='stance'&&rec.loop)stances.push({kind,key:first,ch:createReferenceSampler(out)(0)});
 }
 return records.map(r=>done.get(r.id));
}
// Sixty keys a second say little where little happens: a row goes when the line
// between its neighbours already passes through it, in every channel.
const NEAR={rh:[.003,.012],lh:[.003,.012],rp:[.03,.03],lp:[.03,.03],gr:[.8,.8],gl:[.8,.8],lf:[.004,.8],rf:[.004,.8],kp:[.8,.8]};
export function thin(rec){
 if(rec.loop)return rec;
 for(const names of [['rh','rp','gr','gl'],['lh','lp'],['lf','rf','kp']]){
  const rows=rec.keys.filter(k=>names.every(c=>k[c]));if(rows.length<4)continue;const keep=[rows[0]];let from=0;
  const spans=(a,b)=>{for(let i=a+1;i<b;i++){const u=(rows[i].t-rows[a].t)/(rows[b].t-rows[a].t);for(const c of names)for(let j=0;j<rows[i][c].length;j++)if(Math.abs(rows[a][c][j]+(rows[b][c][j]-rows[a][c][j])*u-rows[i][c][j])>NEAR[c][j<3?0:1])return false;}return true;};
  for(let i=2;i<rows.length;i++)if(rows[i].t-rows[from].t>.2||!spans(from,i)){keep.push(rows[i-1]);from=i-1;}
  keep.push(rows.at(-1));const kept=new Set(keep);for(const row of rows)if(!kept.has(row))for(const c of names)delete row[c];
 }
 rec.keys=rec.keys.filter(k=>Object.keys(k).some(c=>c!=='t'&&c!=='e'&&c!=='ev')||k.ev);return rec;
}

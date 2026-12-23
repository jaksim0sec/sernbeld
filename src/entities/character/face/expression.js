// Expressions = targets for eyes (per side), brows, mouth, blush, gaze and head. Everything eases, nothing pops.
import {look,N} from './eyes.js';
export {N as EYE_COUNTS};
// A character owns its eye, brow and resting-mouth SHAPE. An expression only MOVES them, so any eye works with every expression.
export const CHAR={eye:'basic',brow:'thin',mouth:'cat'};
export const EXPR={ // mouth '*' = the character's own resting mouth. Kept subtle: the eye barely moves, brow and mouth carry it.
 '기본':{mouth:'*'},
 '미소':{mouth:'smile',lift:.08,blush:.1},
 '활짝':{mouth:'laugh',mw:.78,mh:.66,lift:.18,blush:.15,h1:-1},
 '하하':{mouth:'laugh',mw:.88,mh:.80,joy:.18,lift:.2,blush:.2,h1:-2,n:1},
 '윙크':{mouth:'smirk',mw:.9,joyD:1,lift:-.1,liftD:-.5,blush:.12,n:2},
 '뿌듯':{mouth:'*',lid:.08,lift:.18,h1:-2},
 '부끄':{mouth:'wavy',mw:.75,mh:.7,inner:.25,arch:-.1,blush:.45,gx:.3,gy:-.2,h0:-3,h1:2},
 '놀람':{mouth:'surprised',mw:.9,mh:.9,eh:1.03,small:.96,lift:.4},
 '당황':{mouth:'wavy',mw:.8,mh:.7,small:.97,lift:.15,inner:.22,arch:-.1,blush:.1,gx:-.2},
 '슬픔':{mouth:'frown',mw:.85,mh:.7,lid:.04,inner:.35,outer:-.1,arch:-.15,gy:-.2,h1:3},
 '울음':{mouth:'wail',mw:.8,mh:.7,lid:.12,inner:.42,outer:-.12,arch:-.2,blush:.2,gy:-.2,h1:2},
 '삐짐':{mouth:'pout',mw:.9,inner:-.22,arch:-.15,blush:.12,gx:-.35,h0:3},
 '화남':{mouth:'frown',mw:.85,mh:.65,lt:-.08,inner:-.42,outer:.08,arch:-.3,gap:-.1,h1:1},
 '외침':{mouth:'shout',mw:.8,mh:.75,lt:-.08,inner:-.45,outer:.12,arch:-.3,gap:-.1,h1:-1},
 '의심':{mouth:'closed',lid:.06,inner:-.1,liftD:.4,gx:.25,h0:-2,n:1},
 '졸림':{mouth:'small',lid:.25,lift:.05,h1:3,n:1},
 '기절':{mouth:'parted',mw:.65,mh:.55,lid:1,inner:.25,arch:-.1}};
// every number an expression can carry: [label, min, max, default, group]
export const TUNE={
 eh:['눈 크기',.75,1.25,1,'눈'],lid:['눈꺼풀 감기',0,1,0,'눈'],lidD:['감기 좌우 차이',-1,1,0,'눈'],joy:['웃는 눈',0,1,0,'눈'],joyD:['웃는 눈 좌우 차이',-1,1,0,'눈'],lt:['눈매 화남↔슬픔',-1,1,0,'눈'],small:['동공 크기',.6,1.2,1,'눈'],
 lift:['눈썹 높이',-1,1,0,'눈썹'],liftD:['높이 좌우 차이',-1,1,0,'눈썹'],inner:['안쪽 끝 높이',-1,1,0,'눈썹'],outer:['바깥 끝 높이',-1,1,0,'눈썹'],arch:['눈썹 곡선',-1,1,0,'눈썹'],gap:['눈썹 간격',-1,1,0,'눈썹'],
 mw:['입 너비',.5,1.6,1,'입'],mh:['입 벌림·굴곡',.3,1.8,1,'입'],mr:['입 기울기',-1,1,0,'입'],
 h0:['고개 돌리기',-30,30,0,'고개·볼'],h1:['고개 숙이기',-20,20,0,'고개·볼'],n:['고개 갸웃',-15,15,0,'고개·볼'],blush:['홍조',0,1,0,'고개·볼']};
export const full=x=>{const o={mouth:x.mouth,gx:x.gx??0,gy:x.gy??0};for(const k in TUNE)o[k]=x[k]??TUNE[k][3];return o;};
// Every eye, brow and mouth, decoded once and shared by all characters.
export async function openFaceLibrary(F,un){
 const f=async s=>un(s,Float32Array);
 const grid2=(G,Gz)=>(x,y)=>{const u=Math.min(G.nx-1.001,Math.max(0,(x-G.x)/G.d)),v=Math.min(G.ny-1.001,Math.max(0,(y-G.y)/G.d)),i=u|0,j=v|0,a=u-i,b=v-j,k=j*G.nx+i;return (Gz[k]*(1-a)+Gz[k+1]*a)*(1-b)+(Gz[k+G.nx]*(1-a)+Gz[k+G.nx+1]*a)*b;},surf=grid2(F.g,await f(F.g.z)),surfM=grid2(F.gm,await f(F.gm.z));
 const E={},B={},M={};for(const k in F.eyes){const v=F.eyes[k];E[k]={s:await f(v.s),l:await f(v.l),lc:await f(v.lc),c:await f(v.c),fit:v.fit,open:v.open};}
 for(const k in F.brows)B[k]={p:await f(F.brows[k].p),c:F.brows[k].c};for(const k in F.mouths)M[k]={o:await f(F.mouths[k].o),i:await f(F.mouths[k].i),t:F.mouths[k].t};
 // The mouth never moves: every shape is centred on one fixed point (the default mouth's centre). Only its shape and size change.
 const box=o=>{let a=9,b=-9,c=9,d=-9;for(let i=0;i<2727;i+=3){a=Math.min(a,o[i]);b=Math.max(b,o[i]);c=Math.min(c,o[i+1]);d=Math.max(d,o[i+1]);}return [(a+b)/2,(c+d)/2];},MY=box(M.cat.o)[1];
 for(const k in M){const [cx,cy]=box(M[k].o),dx=-cx,dy=MY-cy;for(const a of[M[k].o,M[k].i])for(let i=0;i<2727;i+=3){const x=a[i],y=a[i+1];a[i]=x+dx;a[i+1]=y+dy;a[i+2]+=surfM(x+dx,y+dy)-surfM(x,y);}}
 return {F,surf,surfM,E,B,M,sc:await f(F.sc)};
}
// One character's face: plain arrays, no renderer objects. L holds the layers
// (p positions, c linear colours) in head space of the shared body.
export function createFaceState({F,surf,surfM,E,B,M,sc},{char={...CHAR},iris=F.iris,crease=F.crease}={}){
 const fill=(n,c)=>{const a=new Float32Array(n*3);for(let i=0;i<n;i++)a.set(c,i*3);return a;},mk=(n,c)=>({n,p:new Float32Array(n*3),c});
 const two=new Float32Array(sc.length*2);two.set(sc);two.set(sc,sc.length);
 const L={s:mk(N.s*2,two),i:mk(N.i*2,fill(N.i*2,iris[1])),h:mk(N.h*2,fill(N.h*2,F.glint)),l:mk(N.l*2,E.basic.lc.slice()),c:mk(N.c*2,fill(N.c*2,crease)),b:mk(1818,fill(1818,F.brows.thin.c)),
  o:mk(909,fill(909,F.line)),v:mk(909,fill(909,[.155,.028,.036])),t:mk(202,fill(202,[.69,.185,.19])),w:mk(202,fill(202,[1,.93,.90]))};
 // current state eases toward target state
 const pick=(eye,brow,brow2,mouth)=>{const [r,l]=Array.isArray(eye)?eye:[eye,eye],S={s:new Float32Array(N.s*6),l:new Float32Array(N.l*6),lc:new Float32Array(N.l*6),c:new Float32Array(N.c*6)};[r,l].forEach((k,e)=>{for(const q of['s','l','lc','c']){const n=S[q].length/2;S[q].set(E[k][q].subarray(e*n,(e+1)*n),e*n);}});
  const b=B[brow].p.slice();if(brow2)b.set(B[brow2].p.subarray(909*3),909*3);return {...S,b,bc:B[brow].c,fit:[E[r].fit,E[l].fit],open:[E[r].open,E[l].open],mo:M[mouth].o,mi:M[mouth].i,mt:M[mouth].t};};
 const copy=T=>({s:T.s.slice(),l:T.l.slice(),lc:T.lc.slice(),c:T.c.slice(),b:T.b.slice(),bc:[...T.bc],fit:T.fit.map(a=>[...a]),open:[...T.open],mo:T.mo.slice(),mi:T.mi.slice(),mt:[...T.mt]});
 let T=pick(char.eye,char.brow,null,char.mouth),R=copy(T),P=Object.fromEntries(Object.entries(TUNE).map(([k,v])=>[k,v[3]])),Q={...P},sel={...char,brow2:null},settled=true;
 const ease=(a,b,k)=>{let d=0;for(let i=0;i<a.length;i++){const e=b[i]-a[i];if(Math.abs(e)>d)d=Math.abs(e);a[i]+=e*k;}return d;};
 const api={L,sel,P,Q,keys:{eye:F.eyes,brow:F.brows,mouth:F.mouths},
  set(o){Object.assign(sel,o);T=pick(sel.eye,sel.brow,sel.brow2,sel.mouth);settled=false;},
  char,express(o){const c=api.char;api.set({eye:c.eye,brow:c.brow,brow2:null,mouth:o.mouth==='*'?c.mouth:o.mouth});for(const k in TUNE)Q[k]=o[k];settled=false;},
  touch(){settled=false;},get busy(){return !settled;},
  step(dt,snap){if(settled)return false;const k=snap?1:1-Math.exp(-dt*17),km=snap?1:1-Math.exp(-dt*24),ks=snap?1:1-Math.exp(-dt*8);let d=0;for(const q of['s','l','c','b'])d=Math.max(d,ease(R[q],T[q],k));ease(R.lc,T.lc,k);ease(R.bc,T.bc,k);for(let e=0;e<2;e++){d=Math.max(d,ease(R.fit[e],T.fit[e],k)*.01);d=Math.max(d,ease(R.open,T.open,k)*.001);}d=Math.max(d,ease(R.mo,T.mo,km),ease(R.mi,T.mi,km));ease(R.mt,T.mt,km);
   for(const q in P){const e=Q[q]-P[q];d=Math.max(d,Math.abs(e)*(q==='h0'||q==='h1'||q==='n'?.0005:.002));P[q]+=e*(q==='h0'||q==='h1'||q==='n'?ks:k);}if(d<2e-5){R=copy(T);Object.assign(P,Q);settled=true;}return true;},
  // eyesOnly: brows, mouth and creases have not changed since the last call.
  update(gx,gy,blink,eyesOnly=false){
   const fit=R.fit.map(a=>{const b=[...a];b[2]*=P.small;b[3]*=P.small;b[7]*=.5+.5*P.small;b[8]*=.5+.5*P.small;return b;});
   const eye={s:R.s,l:R.l},cr=R.c.slice();if(Math.abs(P.eh-1)>1e-4){eye.s=R.s.slice();eye.l=R.l.slice();for(const [a,n] of[[eye.s,N.s],[eye.l,N.l],[cr,N.c]])for(let i=0;i<n*2;i++){const y0=R.fit[i<n?0:1][1]-.001;a[i*3+1]=y0+(a[i*3+1]-y0)*P.eh;}for(const q of fit){q[3]*=(1+P.eh)/2;q[2]*=1+(P.eh-1)*.35;}}
   const shut=d=>1-(1-blink)*(1-Math.min(1,Math.max(0,P.lid+d))),lids=[shut(Math.max(0,-P.lidD)),shut(Math.max(0,P.lidD))];
   look(eye,fit,R.open,gx,gy,lids,iris,{s:L.s.p,i:L.i.p,ic:L.i.c,h:L.h.p,l:L.l.p},[Math.min(1,P.joy+Math.max(0,-P.joyD)),Math.min(1,P.joy+Math.max(0,P.joyD))],P.lt);if(eyesOnly)return;
   L.l.c.set(R.lc);L.c.p.set(cr);
   // brows: lift, and raise/lower the inner end; the crease dips with a blink
   for(let e=0;e<2;e++){const o0=e*909*3,sd=e?1:-1,bm=c=>(R.b[o0+c*27+1]+R.b[o0+c*27+25])/2,xa=R.b[o0],xb=R.b[o0+2700],ya=bm(0),yb=bm(100);for(let i=0;i<909;i++){const o=o0+i*3,x=R.b[o],u=Math.min(1,Math.max(0,(Math.abs(x)-.0135)/.030)),dy=(P.lift+P.liftD*(e?.5:-.5))*.0052+P.inner*.0052*(1-u)**1.4+P.outer*.0045*u**1.4+(bm(i/9|0)-(ya+(yb-ya)*(x-xa)/(xb-xa)))*P.arch;L.b.p[o]=x-sd*Math.max(0,-P.inner)*.0016*(1-u)+sd*P.gap*.0035;L.b.p[o+1]=R.b[o+1]+dy;L.b.p[o+2]=surf(L.b.p[o],L.b.p[o+1])+.00075;for(let k=0;k<3;k++)L.b.c[o+k]=R.bc[k];}}
   // a lowered brow covers the crease: tuck the covered part under the skin
   for(let e=0;e<2;e++)for(let i=0;i<111;i++){const o=(e*111+i)*3,x=Math.abs(L.c.p[o]);let lo=1e9;for(let c=0;c<100;c++){const p=(e*909+c*9)*3,a=Math.abs(L.b.p[p]),b=Math.abs(L.b.p[p+27]);if(x>=Math.min(a,b)-.0006&&x<=Math.max(a,b)+.0006)lo=Math.min(lo,L.b.p[p+1],L.b.p[p+25]);}if(L.c.p[o+1]>lo-.0007)L.c.p[o+2]-=.0025;}
   let my0=1e9,my1=-1e9;for(let i=1;i<2727;i+=3){my0=Math.min(my0,R.mo[i]);my1=Math.max(my1,R.mo[i]);}const mc=(my0+my1)/2,ca=Math.cos(P.mr*.35),sa=Math.sin(P.mr*.35),same=P.mw===1&&P.mh===1&&!P.mr;
   const MI=new Float32Array(2727);for(const [src,dst] of[[R.mo,L.o.p],[R.mi,MI]]){dst.set(src);if(!same)for(let i=0;i<2727;i+=3){const x=src[i],y=src[i+1],a=x*P.mw,b=(y-mc)*P.mh,X=a*ca-b*sa,Y=a*sa+b*ca+mc;dst[i]=X;dst[i+1]=Y;dst[i+2]=src[i+2]+surfM(X,Y)-surfM(x,y);}}L.v.p.set(MI);for(let i=0;i<909;i++)L.v.p[i*3+2]+=.0002;
   // tongue and teeth are cut from the inner mouth, so they can never leave it
   const I=MI;let lo=1e9,hi=-1e9,xa=1e9,xb=-1e9;for(let c=0;c<101;c++){const t=I[c*27+1],b=I[c*27+25],x=I[c*27];lo=Math.min(lo,t,b);hi=Math.max(hi,t,b);xa=Math.min(xa,x);xb=Math.max(xb,x);}const H=hi-lo,W=(xb-xa)/2||1e-6,mx=(xa+xb)/2;
   for(let c=0;c<101;c++){const o=c*27,top=Math.max(I[o+1],I[o+25]),bot=Math.min(I[o+1],I[o+25]),zt=I[o+1]>I[o+25]?I[o+2]:I[o+26],zb=I[o+1]>I[o+25]?I[o+26]:I[o+2],z=y=>bot===top?zt:zb+(zt-zb)*(y-bot)/(top-bot),v=(I[o]-mx)/W,ty=Math.min(top,Math.max(bot,lo+H*.62*R.mt[0]*Math.max(0,1-(v/.74)**2)**.6)),wy=Math.max(bot,Math.min(top,top-H*R.mt[1]*(R.mt[1]>.9?1:.62)*Math.max(0,1-Math.abs(v)**5)));
    for(const [q,a,b] of[[L.t,bot,ty],[L.w,wy,top]]){const k=c*6;q.p[k]=q.p[k+3]=I[o];q.p[k+1]=b;q.p[k+4]=a;q.p[k+2]=z(b)+(q===L.t?.0005:.0007);q.p[k+5]=z(a)+(q===L.t?.0005:.0007);}}
  }};
 api.update(0,0,0);return api;
}

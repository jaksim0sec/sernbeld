// Eyes on fixed strip layouts, so every eye style morphs into every other. Per side: sclera 66x8, lid 66x4, crease 37x3.
// The iris is a full ellipse clipped to the current opening each frame; gaze slides it, blink closes the opening.
export const N={s:528,l:264,c:111,i:845,h:100};
const SINK=.42;
const cl=(v,a,b)=>Math.min(b,Math.max(a,v)),mix=(a,b,t)=>a+(b-a)*t;
export function look(R,fit,open,gx,gy,blink,iris,out,joy=[0,0],tilt=0){ // joy: closes into the smiling arch of the SAME eye; tilt: -angry (inner lid down) +sad (outer lid down)
 for(let e=0;e<2;e++){
  const S=R.s,b0=e*N.s*3,C=66,K=8,side=e?1:-1,X=c=>S[b0+c*K*3],B0=c=>S[b0+c*K*3+1],T0=c=>S[b0+(c*K+K-1)*3+1],[ex,ey,rx,ry,pw,g0,g1,g2,g3]=fit[e],bl=blink[e]*open[e],late=bl**3,jo=joy[e]*open[e],ti=tilt*open[e],dx=gx*.0054*open[e],dy=gy*.0040*open[e];
  const at=x=>{let a=0,b=C-1;if((x-X(0))*side<=0)return [0,0,0];if((x-X(b))*side>=0)return [b,b,0];while(b-a>1){const m=(a+b)>>1;if((x-X(m))*side>=0)a=m;else b=m;}return [a,b,(x-X(a))/(X(b)-X(a)||1)];};
  const x0=X(0),x1=X(C-1),t0=T0(0),t1=T0(C-1);
  // A smiling eye closes in the middle of the opening, not up at the lid.
  let high=0;for(let c=0;c<C;c++)high=Math.max(high,T0(c)-B0(c));const sink=high*SINK;
  const tq=(T,B,u)=>T-(T-B)*.60*Math.abs(ti)*(ti<0?(1-u)**.75:u**.75);let qm=1e9,qu=0; // lowest point of the tilted lid: the lid stays there up to the corner instead of springing back
  if(ti)for(let c=0;c<C;c++){const u=(X(c)-x0)/(x1-x0);if(ti<0?u>.5:u<.5)continue;const v=tq(T0(c),B0(c),u);if(v<qm){qm=v;qu=u;}}
  const ap=x=>{const [a,b,t]=at(x),B=mix(B0(a),B0(b),t),T=mix(T0(a),T0(b),t),u=cl((x-x0)/(x1-x0),0,1),end=mix(t0,t1,u),q0=tq(T,B,u),Q=ti&&(ti<0?u<qu:u>qu)?mix(q0,Math.min(q0,qm),Math.min(1,Math.abs(ti)*3)):q0;
   const c=Math.max(B,end-.0088*(4*u*(1-u))**.8),cj=end-sink+Math.max((T-end)*.62,.0052*(4*u*(1-u))**.85);let T1=mix(Q,Math.min(Q,c),bl);T1=mix(T1,jo>.5?mix(Math.min(T1,cj),cj,(jo-.5)*2):Math.min(T1,cj),jo);let B1=mix(mix(B,c,late),Math.min(cj,T1),jo**1.25);return [Math.min(B1,T1),T1,T,B];};
  const depth=(x,y)=>{const [a,b,t]=at(x),z=c=>{const o=b0+c*K*3,B=S[o+1],h=T0(c)-B,v=h>1e-7?cl((y-B)/h,0,1)*(K-1):0,i=Math.min(K-2,Math.floor(v));return mix(S[o+i*3+2],S[o+i*3+5],v-i);};return mix(z(a),z(b),t);};
  const span=(x,cx,cy,rx,ry,p)=>{const h=ry*Math.max(0,1-Math.abs((x-cx)/rx)**p)**(1/p);return [cy-h,cy+h];},inn=x=>(x-x0)*side>0&&(x-x1)*side<0;
  for(let c=0;c<C;c++){const o=b0+c*K*3,x=S[o],[B,T,t,b]=ap(x);for(let r=0;r<K;r++){const q=o+r*3,y=mix(B,T,(S[q+1]-b)/Math.max(1e-7,t-b));out.s[q]=x;out.s[q+1]=t-b<1e-6?S[q+1]:y;out.s[q+2]=bl||jo||ti?depth(x,y):S[q+2];}}
  const cx=side*ex+dx,cy=ey+dy;
  for(let c=0;c<65;c++){const x=cx-rx*Math.cos(Math.PI*c/64)*side,[B,T]=ap(x);let [a,b]=span(x,cx,cy,rx,ry,pw);a=cl(a,B,T);b=inn(x)?cl(b,a,T):a;for(let r=0;r<13;r++){const o=(e*N.i+c*13+r)*3,y=mix(a,b,r/12),l=cl((cy-y+ry*.10)/(ry*.95),0,1);out.i[o]=x;out.i[o+1]=y;out.i[o+2]=depth(x,y)+.0005;for(let k=0;k<3;k++)out.ic[o+k]=mix(iris[0][k],iris[1][k],l);}}
  const hx=side*ex+g0+dx*.8,hy=ey+g1+dy*.8;
  for(let c=0;c<25;c++){const x=hx-g2*Math.cos(Math.PI*c/24)*side,[B,T]=ap(x);let [p,q]=span(x,cx,cy,rx,ry,pw);p=cl(p,B,T);q=cl(q,p,T);let [a,b]=span(x,hx,hy,g2,g3,2);a=cl(a,p,q);b=inn(x)?cl(b,a,q):a;for(let r=0;r<4;r++){const o=(e*N.h+c*4+r)*3,y=mix(a,b,r/3);out.h[o]=x;out.h[o+1]=y;out.h[o+2]=depth(x,y)+.0009;}}
  const L=R.l,l0=e*N.l*3;for(let c=0;c<C;c++)for(let r=0;r<4;r++){const o=l0+(c*4+r)*3,x=L[o],[,T1,T]=ap(x),m=T1-T;out.l[o]=x;out.l[o+1]=L[o+1]+m;out.l[o+2]=L[o+2]+(m?depth(x,T1)-depth(x,T):0);}
 }
}

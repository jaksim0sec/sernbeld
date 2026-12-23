// A weapon held in the way. The authored stance stays underneath; only what
// differs is written here, in the same channels as assets/motions/claude-v1.
//   rh/lh  hand position from the shoulders, the held direction, the edge
// catch_   where the hands and the body give when a blow is caught
const unit=v=>{const n=Math.hypot(...v)||1;return v.map(x=>x/n);};
const hand=(p,a,b)=>[...p,...unit(a),...unit(b)];
export const guards={
 // Blade across the body from the right hip up past the left shoulder, the
 // free hand behind it.
 sword:{hip:[0,-.12,-.05],yaw:[-12],pel:[7,1,0],wst:[5,-2,0],chest:[5,-4,0],neck:[-3,4,0],head:[-2,8,0],kp:[10,18],
  rh:hand([-.19,.11,.35],[.72,.67,.18],[-.1,-.13,1]),lh:hand([.12,.39,.36],[-.35,.9,.25],[.1,-.2,.97]),rp:[-.8,-.55,-.2],lp:[.8,-.55,-.2],g:[.3,.95],hs:[.2,.25]},
 greatsword:{hip:[0,-.13,-.06],yaw:[-14],pel:[8,2,0],wst:[6,-2,0],chest:[6,-4,0],neck:[-4,3,0],head:[-3,12,0],kp:[12,20],
  rh:hand([-.18,.1,.36],[.72,.66,.2],[-.15,-.13,1]),rp:[-.8,-.5,-.3],lp:[.8,-.6,-.2],g:[.95,.95],hs:[.1,.2]}
};
const catch_={rh:[.02,.05,-.09],lh:[-.01,.03,-.08],hip:[0,-.03,-.07],chest:[-7,3,0],head:[5,0,0]};
const smooth=x=>x*x*(3-2*x);
// ch: the sampled stance. up: 0..1 how far the weapon is raised, jolt: 0..1.
// own: a guard fitted as a stance of its own, for weapons that have one.
export function guardPose(ch,weapon,up,jolt=0,own=null){
 const g=own??guards[weapon];if(!g||up<=0)return ch;
 const u=smooth(Math.min(1,up)),out={...ch};
 for(const k in g)out[k]=ch[k]?ch[k].map((v,i)=>v+((g[k][i]??v)-v)*u):g[k];
 if(jolt>0)for(const k in catch_)if(k!=='lh'||weapon==='sword')out[k]=out[k].map((v,i)=>v+(catch_[k][i]??0)*jolt*u);
 return out;
}
export const guarded=weapon=>weapon==='hwando'||Object.hasOwn(guards,weapon);

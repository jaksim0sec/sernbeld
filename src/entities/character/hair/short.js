import {loft,scalpCap} from './geometry.js';

// Short cuts for men. A lock is a path over the fitted skull: how far down from
// the crown (degrees), which way round (degrees, 0 = face, + = the wearer's left)
// and how high it stands off the skin (millimetres), then how far it hangs below.
// So a cut follows any head. Clean, dry hair is many small overlapping locks that
// lift at the root and end in short blunt points; few broad flat ones look wet.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
const keyed=(keys,x)=>{const i=keys.findIndex(([at])=>at>=x);if(i<=0)return keys[i===0?0:keys.length-1][1];const [a,lo]=keys[i-1],[b,hi]=keys[i];return lo+(hi-lo)*smooth((x-a)/(b-a));};
const mix=(a,b,t)=>a+(b-a)*t;
// The same small irregularities every time.
const dice=seed=>()=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^seed>>>15,1|seed);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296;};
// Root, belly, and a point that closes over the last quarter.
const WIDE=[.42,.80,.98,1,.90,.62,.03],THICK=[.55,.95,1,.95,.80,.50,.05];
// One row of locks side by side. `at(phi)` gives a lock's path from its place.
function row({slot='back',from,to,count,w,d=9,seed,path,tint=[.95,1.03],minor=0}){
 const roll=dice(seed),out=[];
 for(let i=0;i<count;i++){
  const phi=mix(from,to,count>1?i/(count-1):.5)+(roll()-.5)*5,j=[roll()-.5,roll()-.5,roll()-.5];
  out.push({slot,p:path(phi,j,i),w:w*(.86+.28*roll()),d:d*(.9+.2*roll()),tint:mix(tint[0],tint[1],roll()),twist:(roll()-.5)*26,minor:minor>0&&i%2===1,pair:minor>0});
 }
 return out;
}
// 1 at the side of the head, 0 in front and behind: hair lies flatter there.
const flank=f=>{const a=Math.abs(((f+180)%360+360)%360-180);return smooth((a-48)/28)*(1-smooth((a-104)/34));};
const PART={
 hem:[[0,60],[24,58],[34,57],[50,63],[70,80],[82,95],[94,86],[108,96],[122,120],[146,135],[180,137]],
 rise:[[0,18],[60,17],[90,15],[120,17],[180,16]],
 locks:[
  // nape, close to the skin
  ...row({from:112,to:248,count:7,w:30,d:7,seed:3,minor:.5,tint:[.90,.95],path:(f,[a,b])=>[[84,f,7],[104,f+a*5,9],[121,f+a*8,6],[136+b*6,f+a*10,3.5,8+b*8]]}),
  // round the back and over the ears
  ...row({from:86,to:274,count:9,w:34,d:10,seed:11,minor:.5,tint:[.94,1],path:(f,[a,b,c])=>{const back=smooth((Math.abs(180-f)-94)/-50);const o=1-.45*flank(f);return [[27,f-3,18],[44,f,18*o],[62,f+a*6,19*o],[82,f+a*9,17*o],[mix(93,112,back)+b*7,f+a*14,mix(7,13,back)+c*5]];}}),
  // crown
  ...row({from:70,to:290,count:8,w:36,d:13,seed:29,tint:[.98,1.04],minor:.5,path:(f,[a,b,c])=>{const o=1-.36*flank(f);return [[13,f*.6+72,21],[29,f-4,29*(o+.12)],[49,f+a*8,26*o],[69+b*9,f+a*15,20*o+c*4]];}}),
  // fringe: a full underlayer, then lighter locks thrown to one side
  ...row({slot:'front',from:-74,to:4,count:5,w:36,d:9,seed:41,tint:[.88,.94],minor:.5,path:(f,[a,b])=>{const o=1-.3*flank(f);return [[29,f*.5+12,18],[49,f+8,25*o],[69,f+1,20*o],[87,f-6,13*o],[105+b*8,f-11+a*5,8]];}}),
  ...row({slot:'front',from:-56,to:14,count:5,w:31,d:11,seed:57,tint:[1,1.1],path:(f,[a,b])=>[[22,f*.3+26,21],[38,f*.75+20,35],[60,f+4,33],[81,f-8,21],[102+b*13,f-17+a*8,10+a*5]]}),
  ...row({slot:'front',from:40,to:70,count:3,w:31,d:10,seed:63,tint:[.97,1.06],path:(f,[a,b])=>[[23,f*.6+14,20],[39,f,29],[60,f+5,24],[81,f+7,14],[100+b*10,f+6+a*6,7]]}),
  // in front of the ears
  ...[-1,1].map(s=>({slot:'middle',p:[[62,s*72,10],[80,s*77,11],[97,s*79,7],[114,s*79,2.5]],w:23,d:7,tint:.95,twist:0}))
 ],
 loose:[
  {slot:'extra',p:[[17,200,22],[24,228,31],[34,243,37]],w:16,d:6,tint:1.02,twist:0},
  {slot:'extra',p:[[15,150,21],[23,128,30],[32,118,34]],w:14,d:6,tint:1.05,twist:0},
  {slot:'extra',p:[[30,40,22],[46,24,37],[66,10,35],[86,-2,23],[100,-7,16]],w:10,d:5,tint:1.05,twist:0}
 ]
};
const CROP={
 hem:[[0,62],[26,61],[44,60],[58,66],[72,82],[84,95],[96,86],[108,96],[122,118],[146,132],[180,134]],
 rise:[[0,16],[50,14],[80,12],[110,15],[180,16]],
 locks:[
  ...row({from:112,to:248,count:7,w:29,d:5,seed:5,minor:.5,tint:[.89,.94],path:(f,[a,b])=>[[82,f,5],[102,f+a*4,6],[118,f+a*7,5],[132+b*6,f+a*9,2.5,4+b*5]]}),
  ...row({from:84,to:276,count:8,w:35,d:7,seed:13,minor:.5,tint:[.93,.98],path:(f,[a,b,c])=>{const back=smooth((Math.abs(180-f)-94)/-50);return [[28,f-3,16],[45,f,15-5*flank(f)],[62,f+a*5,15-7*flank(f)],[80,f+a*8,mix(8,13,back)],[mix(90,106,back)+b*6,f+a*12,mix(5,9,back)+c*3]];}}),
  ...row({from:72,to:288,count:7,w:36,d:12,seed:31,tint:[.97,1.03],minor:.5,path:(f,[a,b,c])=>{const o=1-.4*flank(f);return [[14,f*.6+72,19],[30,f-4,26*(o+.12)],[48,f+a*9,23*o],[65+b*9,f+a*16,17*o+c*4]];}}),
  // one side falls short of the brow, the other is thrown up and over
  ...row({slot:'front',from:-72,to:2,count:5,w:33,d:9,seed:41,tint:[.92,.98],minor:.5,path:(f,[a,b])=>[[30,f*.5+4,15],[50,f+5,20],[68,f,17],[84,f-4,12],[97+b*6,f-7+a*5,7]]}),
  ...row({slot:'front',from:-56,to:-2,count:4,w:29,d:10,seed:59,tint:[1,1.07],path:(f,[a,b])=>[[24,f*.4+18,18],[40,f*.8+12,29],[60,f+3,29],[78,f-7,20],[93+b*10,f-15+a*6,11]]}),
  ...row({slot:'front',from:16,to:66,count:4,w:34,d:10,seed:47,tint:[.93,.99],minor:.5,path:(f,[a,b])=>[[61-f*.06,f-6,3],[57,f-3,15],[47,f+3,23],[36+b*5,f+16+a*6,26],[28+b*5,f+40,23]]}),
  ...row({slot:'front',from:4,to:44,count:4,w:29,d:11,seed:73,tint:[1.01,1.08],path:(f,[a,b,c])=>[[60,f-6,4],[58,f-2,16],[49,f+6,25],[40+b*4,f+22+a*6,24],[39+b*7,f+44,18+c*3],[48+b*8,f+62,14+c*3]]}),
  ...[-1,1].map(s=>({slot:'middle',p:[[62,s*70,6],[80,s*76,7],[96,s*78,5],[112,s*79,1.8]],w:21,d:5,tint:.93,twist:0}))
 ],
 loose:[{slot:'extra',p:[[40,4,20],[56,3,31],[73,-1,29],[90,-7,19]],w:10,d:5,tint:1.06,twist:0},
  {slot:'extra',p:[[20,195,21],[27,222,29],[37,236,34]],w:15,d:6,tint:1.02,twist:0}]
};
export const SHORT_CUTS=Object.freeze({'part-11':PART,'crop-12':CROP});

export function shortParts(fit,hair,lod=0){
 const cut=SHORT_CUTS[hair.style],turn=hair.front==='mirrored'?-1:1,parts=[],side=phi=>Math.abs(phi>180?phi-360:phi);
 const cap=scalpCap(fit,{rings:[9,6,4][lod],sides:[32,24,14][lod],tangentFlow:true,
  hem:phi=>keyed(cut.hem,side(phi)),
  rim:(theta,phi)=>fit.anchor(theta,phi,-.004).position,
  offset:(theta,phi,t)=>.0022+[0,.0012,.0040][lod]+.001*keyed(cut.rise,side(phi))*Math.sin(Math.PI*(.5+.5*t))**.7});
 parts.push({slot:'scalp',g:cap,material:'matte',tint:.86});
 // Far away every other lock is left out and its neighbour is broader.
 const put=({slot,p,w,d,tint,twist,pair})=>{
  if(lod===2&&pair){w*=1.75;d*=1.25;}
  const at=p.map(([theta,phi,lift,hang=0])=>{const a=fit.anchor(theta,phi*turn,lift*.001);a.position[1]-=hang*.001;return a;});
  parts.push({slot,tint,material:'matte',g:loft({controlPoints:at.map(a=>a.position),widthProfile:WIDE.map(v=>v*w*.001),depthProfile:THICK.map(v=>v*d*.001),twistProfile:[0,twist*.4*turn,twist*turn],rootNormal:at[0].normal,smoothProfile:true,tangentFlow:true,segments:[8,5,3][lod],sides:[8,6,6][lod]})});
 };
 for(const lock of cut.locks)if(lod<2||!lock.minor)put(lock);
 if(lod===0&&hair.flyaway)for(const lock of cut.loose)put(lock);
 return parts;
}

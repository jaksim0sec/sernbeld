// Shared by the game, the creator, and the vertex colors baked into its GLB.
// Surface channels store flow progress, cross-strand UV, and material kind.
// Fractional fringe kinds carry a per-lock phase for the glint and fibers.
const HAIR_LIGHT = [-.42,.68,.61];
export const RIBBON_COLOR = '#475473';
export const HAIR_TONE_GLSL = `
float hairRibbon(float kind){return step(.5,kind)*(1.-step(1.5,kind));}
float strandLine(float distance){return 1.-smoothstep(.006,.023,abs(distance));}
float hairCrown(float t, float u, float kind){
 float a=(u>.5?u-1.:u)*6.2831853;
 float az=abs(a);
 float rear=smoothstep(1.18,2.03,az);
 float reach=smoothstep(.16,.29,t)*(1.-smoothstep(.91,1.,t));
 float left=a+(.38+.09*(1.-t))*t;
 float right=a-(.29+.1*(1.-t))*t;
 float edge=max(strandLine(left),strandLine(right));
 edge=max(edge,.63*strandLine(abs(a)-(.72+.42*t)));
 float distance=3.14159265-az;
 float leaf=sin(3.14159265*t);
 float bobSeam=min(abs(distance-(.49+.27*leaf-.27*t)),abs(distance-(.98+.16*leaf-.16*t)));
 float backField=0.;
 if(kind>2.5)backField=(t+(kind>3.5?1.18:.95)*pow(1.-az/3.14159265,1.5))*12.6;
 float back=kind<2.5?1.-smoothstep(.013,.067,bobSeam):1.-smoothstep(.035,.22,abs(sin(backField)));
 float part=step(3.5,kind)*strandLine(az-3.14159265);
 float line=mix(.23*edge,max(back,part),rear);
 float separation=mix(.16,.18,rear);
 float nape=smoothstep(.63,.94,t)*smoothstep(1.75,2.7,az);
 return 1.-reach*line*separation-.13*nape;
}
float hairCoil(float t,float u){
 float a=u*6.2831853;
 float front=smoothstep(.05,.18,t)*(1.-smoothstep(.34,.40,t));
 float rim=smoothstep(.28,.41,t)*(1.-smoothstep(.64,.81,t));
 float winding=a-.68*sin(t*2.81);
 float gap=1.-smoothstep(.035,.23,abs(cos(winding*3.5)));
 float fold=1.-smoothstep(.009,.028,abs(t-.34-.02*cos(winding*6.)));
 float center=1.-smoothstep(.025,.18,abs(sin(a*1.5+.18*t)));
 return 1.-.16*gap*rim-.075*fold-.13*center*front-.12*smoothstep(.60,.84,t);
}
// Strand bundles occupy a few pixels even at character-preview distance.
// Filter before the narrow bands become subpixel in the game.
float fiberWave(float phase){
 #ifdef HAIR_SCREEN_DERIVATIVES
  float coverage=1.-smoothstep(.24,.64,fwidth(phase));
 #else
  float coverage=.74;
 #endif
 float wave=.5+.5*cos(6.2831853*phase);
 return coverage*(pow(wave,3.)-.3125);
}
vec2 hairFiber(float t,float u,float kind,float facing,float toward,vec3 tangent,vec3 light){
 float a=u*6.2831853;
 float drift=.0065*sin(a*3.+.92*t)+.0033*sin(a*9.-1.9*t);
 if(kind>2.5&&kind<4.5){
  // Side and back strands wrap toward the ties as they leave the crown.
  float pulled=smoothstep(.72,1.88,abs(sin(.5*a))*3.14159);
  drift-=sin(a)*pulled*t*(kind>3.5?.125:.085);
 }else if(kind>=4.5&&kind<5.5){
  drift-=.12*sin(2.81*t);
 }
 float fringe=step(5.5,kind);
 float phase=(kind-6.)*fringe;
 // Narrow locks have their own UVs. Distort across and along the flow so
 // the strongest fibers fade into neighbouring bundles before the tips.
 float arc=u+drift+fringe*.018*sin(a*1.7+3.8*t+phase*17.)*sin(3.14159*t);
 float density=mix(mix(17.,43.,step(1.5,kind)),9.,fringe);
 float broad=fiberWave(density*arc+.24*sin(37.699112*arc)+.14*sin(69.11504*arc-.8*t)+phase*2.);
 float fine=fiberWave(density*2.*arc-.29*sin(56.548668*arc)+.22*t);
 float variation=.55+.45*(.5+.5*sin(106.81415*arc+.94*sin(a*6.)));
 float visible=smoothstep(.06,.26,t)*(1.-smoothstep(.79,1.,t));
 float bundles=smoothstep(-.72,.28,sin(a*2.7+2.2*t+phase*11.));
 float skull=step(1.5,kind)*(1.-step(4.5,kind));
 float fibers=mix((.028*broad+.019*fine)*(1.-.34*skull),
  (.025*broad+.014*fine)*(.4+.6*bundles),fringe)*variation*visible;
 vec3 halfVector=normalize(light+vec3(0.,0.,1.));
 float tangentLength=dot(tangent,tangent);
 float d=dot(tangent,halfVector)*inversesqrt(max(.0001,tangentLength));
 float aligned=pow(max(0.,1.-d*d),16.);
 float broadLobe=pow(max(0.,1.-d*d),4.);
 float illuminated=smoothstep(-.18,.62,facing)*smoothstep(-.04,.58,toward);
 float offset=(t-mix(.37,.47,fringe)-phase*.68-mix(.042,.049,fringe)*sin(a)-mix(.017,.022,fringe)*sin(a*5.))/mix(.15,.087,fringe);
 float brush=exp(-offset*offset);
 float secondary=(t-.68)/.20;
 float mainSheen=.100*aligned+.112*brush*broadLobe+.043*exp(-secondary*secondary)*broadLobe;
 float fringeSheen=.024*aligned+.158*brush*pow(max(0.,1.-d*d),8.)*(.42+.58*bundles);
 float sheen=illuminated*mix(mainSheen,fringeSheen,fringe);
 sheen*= (.72+.28*smoothstep(-.18,.26,broad+.48*fine))*smoothstep(.03,.19,t)*step(.0001,tangentLength);
 return vec2(fibers,sheen);
}
vec3 hairColor(vec3 dye,vec3 n,vec3 tangent,vec3 surface,float occlusion){
 float t=surface.x,u=surface.y,kind=surface.z;
 vec3 l=normalize(vec3(${HAIR_LIGHT.join(',')}));
 float facing=dot(n,l);
 if(hairRibbon(kind)>.5)return dye*occlusion*(.62+.38*smoothstep(-.14,.68,facing));
 float panels=1.;
 if(kind>=5.5){
  float roundness=abs(sin(u*6.2831853));
  panels=1.-.075*(1.-smoothstep(.12,.64,roundness))*smoothstep(.32,.66,t);
 }else if(kind>=4.5)panels=hairCoil(t,u);
 else if(kind>=1.5)panels=hairCrown(t,u,kind);
 vec2 fiber=hairFiber(t,u,kind,facing,n.z,tangent,l);
 // Short dry hair: next to no gloss, dark at the root and lighter where it thins.
 float matte=step(kind,-.5);fiber*=mix(vec2(1.),vec2(.45,.30),matte);
 panels*=mix(1.,(.80+.27*smoothstep(.05,.85,t))*(1.-.17*(1.-smoothstep(.05,.5,abs(sin(u*6.2831853))))),matte);
 float base=mix(.75,1.,smoothstep(-.16,.61,facing));
 vec3 shade=mix(vec3(.96,.91,1.),vec3(1.),max(0.,facing));
 vec3 gloss=mix(dye,sqrt(dye),.55)*vec3(1.,.96,.94);
 return dye*shade*(base*panels*occlusion*(.9+.1*smoothstep(.06,.63,t))+fiber.x)+gloss*fiber.y;
}`;

function smooth(lo,hi,value){
 const t=Math.max(0,Math.min(1,(value-lo)/(hi-lo)));
 return t*t*(3-2*t);
}
const strandLine=distance=>1-smooth(.006,.023,Math.abs(distance));
const mix=(a,b,t)=>a+(b-a)*t;

const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const normalized=a=>{const length=Math.hypot(...a)||1;return a.map(x=>x/length);};
const light=normalized(HAIR_LIGHT),half=normalized([light[0],light[1],light[2]+1]);

// GLB records an unlit vertex-color approximation, including the broad sheen.
// The narrow procedural fibers are rendered in WebGL at fragment resolution.
export function bakedHairColor(dye,n,tangent,[t,attribute,kind],occlusion){
 const facing=dot(n,light);
 if(kind===1)return dye.map(v=>v*(.62+.38*smooth(-.14,.68,facing))*occlusion);
 let panels=1;
 if(kind>=5.5){
  panels=1-.075*(1-smooth(.12,.64,Math.abs(Math.sin(attribute*2*Math.PI))))*smooth(.32,.66,t);
 }else if(kind>=4.5){
  const a=attribute*2*Math.PI,winding=a-.68*Math.sin(t*2.81);
  const front=smooth(.05,.18,t)*(1-smooth(.34,.40,t));
  const rim=smooth(.28,.41,t)*(1-smooth(.64,.81,t));
  const gap=1-smooth(.035,.23,Math.abs(Math.cos(winding*3.5)));
  const fold=1-smooth(.009,.028,Math.abs(t-.34-.02*Math.cos(winding*6)));
  const center=1-smooth(.025,.18,Math.abs(Math.sin(a*1.5+.18*t)));
  panels=1-.16*gap*rim-.075*fold-.13*center*front-.12*smooth(.60,.84,t);
 }else if(kind>=1.5){
  const a=(attribute>.5?attribute-1:attribute)*2*Math.PI,az=Math.abs(a);
  const rear=smooth(1.18,2.03,az),reach=smooth(.16,.29,t)*(1-smooth(.91,1,t));
  const edge=Math.max(strandLine(a+(.38+.09*(1-t))*t),strandLine(a-(.29+.10*(1-t))*t),.63*strandLine(az-(.72+.42*t)));
  const distance=Math.PI-az,leaf=Math.sin(Math.PI*t);
  const bobSeam=Math.min(Math.abs(distance-(.49+.27*leaf-.27*t)),Math.abs(distance-(.98+.16*leaf-.16*t)));
  const field=(t+(kind>3.5?1.18:.95)*(1-az/Math.PI)**1.5)*12.6;
  const back=kind<2.5?1-smooth(.013,.067,bobSeam):1-smooth(.035,.22,Math.abs(Math.sin(field)));
  const part=kind>=3.5?strandLine(az-Math.PI):0;
  const nape=smooth(.63,.94,t)*smooth(1.75,2.7,az);
  panels=1-reach*mix(.23*edge,Math.max(back,part),rear)*mix(.16,.18,rear)-.13*nape;
 }
 const alignment=Math.max(0,1-dot(tangent,half)**2);
 const illuminated=smooth(-.18,.62,facing)*smooth(-.04,.58,n[2]);
 const a=2*Math.PI*attribute;
 const fringe=kind>=5.5;
 const phase=fringe?kind-6:0;
 const brush=Math.exp(-(((t-(fringe?.47:.37)-phase*.68-(fringe?.049:.042)*Math.sin(a)-(fringe?.022:.017)*Math.sin(a*5))/(fringe?.087:.15))**2));
 const secondary=Math.exp(-(((t-.68)/.20)**2));
 const bundles=smooth(-.72,.28,Math.sin(a*2.7+2.2*t+phase*11));
 const sheen=illuminated*(fringe
  ?.024*alignment**16+.158*brush*alignment**8*(.42+.58*bundles)
  :.100*alignment**16+(.112*brush+.043*secondary)*alignment**4)*.86*smooth(.03,.19,t);
 const tone=(.75+.25*smooth(-.16,.61,facing))*panels*occlusion*(.9+.1*smooth(.06,.63,t));
 const shade=[.96,.91,1],gloss=[1,.96,.94];
 return dye.map((v,i)=>Math.min(1,v*mix(shade[i],1,Math.max(0,facing))*tone+mix(v,Math.sqrt(v),.55)*gloss[i]*sheen));
}

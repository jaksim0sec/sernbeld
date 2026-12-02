// Shared by the game, the creator, and the vertex colors baked into its GLB.
// The surface channels store flow progress, azimuth or clump tone, and kind.
export const RIBBON_COLOR = '#475473';
export const HAIR_TONE_GLSL = `
float hairRibbon(float kind){return step(.5,kind)*(1.-step(1.5,kind));}
float strandLine(float distance){return 1.-smoothstep(.008,.034,abs(distance));}
float hairCrown(float t, float u, float kind){
 float a=(u>.5?u-1.:u)*6.2831853;
 float az=abs(a);
 float rear=smoothstep(1.18,2.03,az);
 float reach=smoothstep(.16,.29,t)*(1.-smoothstep(.91,1.,t));
 float left=a+(.38+.09*(1.-t))*t;
 float right=a-(.29+.1*(1.-t))*t;
 float edge=max(strandLine(left),strandLine(right));
 edge=max(edge,.63*strandLine(abs(a)-(.72+.42*t)));
 float backField=a*4.+.82*t*sin(a);
 if(kind>2.5)backField=(t+(kind>3.5?1.18:.95)*pow(1.-az/3.14159265,1.5))*12.6;
 float back=1.-smoothstep(.035,.22,abs(sin(backField)));
 float part=step(3.5,kind)*strandLine(az-3.14159265);
 float line=mix(edge,max(back,part),rear);
 float separation=mix(.135,.15,rear);
 float nape=smoothstep(.63,.94,t)*smoothstep(1.75,2.7,az);
 float highlightOffset=(t-.45)/.12;
 float shine=exp(-highlightOffset*highlightOffset)*smoothstep(.7,.95,cos(a*15.))*(1.-rear);
 return 1.-reach*line*separation-.11*nape+.034*shine;
}
float hairCoil(float t,float u){
 float a=u*6.2831853;
 float front=smoothstep(.05,.18,t)*(1.-smoothstep(.34,.40,t));
 float rim=smoothstep(.28,.41,t)*(1.-smoothstep(.64,.81,t));
 float winding=a-.82*sin(t*2.81);
 float gap=1.-smoothstep(.04,.24,abs(sin(winding*3.)));
 float fold=1.-smoothstep(.009,.028,abs(t-.34-.02*cos(winding*6.)));
 float center=1.-smoothstep(.025,.18,abs(sin(a*1.5+.18*t)));
 return 1.-.16*gap*rim-.125*fold-.095*center*front-.16*smoothstep(.60,.84,t);
}
float hairTone(float facing, vec3 surface){
 float kind=surface.z;
 float tint=surface.y;
 if(kind>=4.5)tint=hairCoil(surface.x,surface.y);
 else if(kind>=1.5)tint=hairCrown(surface.x,surface.y,kind);
 float light=mix(.83,1.,smoothstep(-.03,.43,facing));
 float softSheen=.055*smoothstep(.63,.85,facing)*(1.-smoothstep(.92,1.02,facing));
 float lengths=mix(.94,1.,smoothstep(.04,.65,surface.x));
 float cloth=(.62+.38*smoothstep(-.14,.68,facing))*tint;
 return mix((light+softSheen)*lengths*tint,cloth,hairRibbon(kind));
}`;

function smooth(lo,hi,value){
 const t=Math.max(0,Math.min(1,(value-lo)/(hi-lo)));
 return t*t*(3-2*t);
}
const strandLine=distance=>1-smooth(.008,.034,Math.abs(distance));
const mix=(a,b,t)=>a+(b-a)*t;

export function bakedHairTone(facing,[t,attribute,kind]){
 let tint=attribute;
 if(kind>=4.5){
  const a=attribute*2*Math.PI,winding=a-.82*Math.sin(t*2.81);
  const front=smooth(.05,.18,t)*(1-smooth(.34,.40,t));
  const rim=smooth(.28,.41,t)*(1-smooth(.64,.81,t));
  const gap=1-smooth(.04,.24,Math.abs(Math.sin(winding*3.)));
  const fold=1-smooth(.009,.028,Math.abs(t-.34-.02*Math.cos(winding*6)));
  const center=1-smooth(.025,.18,Math.abs(Math.sin(a*1.5+.18*t)));
  tint=1-.16*gap*rim-.125*fold-.095*center*front-.16*smooth(.60,.84,t);
 }else if(kind>=1.5){
  const a=(attribute>.5?attribute-1:attribute)*2*Math.PI,az=Math.abs(a);
  const rear=smooth(1.18,2.03,az),reach=smooth(.16,.29,t)*(1-smooth(.91,1,t));
  const edge=Math.max(strandLine(a+(.38+.09*(1-t))*t),strandLine(a-(.29+.10*(1-t))*t),.63*strandLine(az-(.72+.42*t)));
  const field=kind>2.5?(t+(kind>3.5?1.18:.95)*(1-az/Math.PI)**1.5)*12.6:a*4+.82*t*Math.sin(a);
  const back=1-smooth(.035,.22,Math.abs(Math.sin(field)));
  const part=kind>=3.5?strandLine(az-Math.PI):0;
  const nape=smooth(.63,.94,t)*smooth(1.75,2.7,az);
  const shine=Math.exp(-(((t-.45)/.12)**2))*smooth(.7,.95,Math.cos(a*15))*(1-rear);
  tint=1-reach*mix(edge,Math.max(back,part),rear)*mix(.135,.15,rear)-.11*nape+.034*shine;
 }
 if(kind===1)return (.62+.38*smooth(-.14,.68,facing))*tint;
 const light=.83+.17*smooth(-.03,.43,facing);
 const sheen=.055*smooth(.63,.85,facing)*(1-smooth(.92,1.02,facing));
 return (light+sheen)*(.94+.06*smooth(.04,.65,t))*tint;
}

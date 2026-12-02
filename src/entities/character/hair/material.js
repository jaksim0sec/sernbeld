// Shared cel shading for the game, creator and its baked GLB colors.
// Surface packs root-to-tip progress, tint (scalp azimuth instead on the
// fitted cap), and the material/flow identifier.
export const RIBBON_COLOR = '#475473';
export const HAIR_TONE_GLSL = `
float hairRibbon(float kind){return step(.5,kind)*(1.-step(1.5,kind));}
float hairCrown(float t, float u, float kind){
 float angle=u*6.2831853;
 float towardSide=2.*abs(u-.5);
 float rear=1.-smoothstep(.35,.73,towardSide);
 float fade=smoothstep(.14,.37,t)*(1.-smoothstep(.93,1.,t));
 float field=angle*5.+.95*t*sin(angle);
 if(kind>2.5){
  float bend=pow(towardSide,1.45);
  field=(t+(kind>3.5?1.34:.93)*bend)*13.5;
 }
 float line=1.-smoothstep(.035,.29,abs(sin(field)));
 float part=(1.-smoothstep(.002,.015,towardSide))*step(3.5,kind);
 return 1.-fade*rear*(.13*line+.14*part);
}
float hairTone(float facing, vec3 surface){
 float tone = mix(.73, 1., smoothstep(.1,.28,facing));
 float highlight = smoothstep(.66,.83,facing)*(1.-smoothstep(.9,1.,facing));
 float tint=surface.z>=1.5?hairCrown(surface.x,surface.y,surface.z):surface.y;
 return (tone+.11*highlight)*mix(.91,1.,smoothstep(0.,.7,surface.x))*tint;
}`;

function smooth(lo,hi,value){
 const t=Math.max(0,Math.min(1,(value-lo)/(hi-lo)));
 return t*t*(3-2*t);
}
export function bakedHairTone(facing,[progress,attribute,kind]){
 let tint=attribute;
 if(kind>=2){
  const angle=attribute*2*Math.PI,towardSide=2*Math.abs(attribute-.5);
  const fade=smooth(.14,.37,progress)*(1-smooth(.93,1,progress));
  const rear=1-smooth(.35,.73,towardSide);
  const field=kind>2.5?(progress+(kind>3.5?1.34:.93)*towardSide**1.45)*13.5:
   angle*5+.95*progress*Math.sin(angle);
  const line=1-smooth(.035,.29,Math.abs(Math.sin(field)));
  const part=kind>3.5?1-smooth(.002,.015,towardSide):0;
  tint=1-fade*rear*(.13*line+.14*part);
 }
 return (.73+.27*smooth(.1,.28,facing)+.11*smooth(.66,.83,facing)*(1-smooth(.9,1,facing)))*
  (.91+.09*smooth(0,.7,progress))*tint;
}

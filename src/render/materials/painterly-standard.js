// Sernbeld Painterly Anime v1 — shared lighting, not a universal surface model.
// All RGB inputs/output in GLSL are display-space, matching the approved lab.
export const PAINTERLY_ID = 'painterly-anime-v1';
const profile = (light, atmos, space) => Object.freeze({light:Object.freeze(light),atmos:Object.freeze(atmos),space});
// World is the lab's full-strength reference. Character values are trial defaults.
// light: brush, violet shadow, warm boundary band, hemispheric fill.
// atmos: coloured haze, colour grade. Surface-specific effects remain external.
export const PAINTERLY_PROFILES = Object.freeze({
  world:profile([1,1,1,1],[1,1],'world'),
  skin:profile([0,.45,.35,.55],[1,.55],'local'),
  hair:profile([0,.65,.25,.55],[1,.75],'local'),
  bone:profile([.3,.85,.65,.85],[1,.85],'local'),
  cloth:profile([.35,.75,.55,.75],[1,.85],'local'),
  leather:profile([.35,.7,.5,.75],[1,.85],'local'),
  metal:profile([.05,.55,.35,.65],[1,.8],'local'),
  creature:profile([.2,.75,.55,.75],[1,.85],'local')
});
// Character tone core. The reviewed lab used edge .10, softness .035, shadow .58.
export const CHARACTER_TONE_MODE = 2;
export const CHARACTER_TONE_GLSL = `
float characterToneBand(float d,float mode){
 float a=smoothstep(.065,.135,d);
 if(mode<2.5)return a;
 float b=smoothstep(.465,.535,d);
 return .52*a+.48*b;
}
float characterToneValue(float d,float mode){return mix(.58,1.,characterToneBand(d,mode));}
`;
export function characterToneUniforms(T,environment){
 return {uCharacterLight:environment?.uSunDir??{value:new T.Vector3(-.3838,.7431,.5481).normalize()},uCharacterTone:{value:CHARACTER_TONE_MODE}};
}
export function characterToneDefines(profile){return profile==='bone'||profile==='creature'?{CHARACTER_TONE_MODE}:{};}

export const PAINTERLY_GLSL = `
${CHARACTER_TONE_GLSL}
uniform vec3 uSunDir,uSunCol,uShade,uSkyTint,uLampCol;
uniform float uTime,uWarm,uDay,uHazeK,uFogDens,uFogFall,uHazeMul,uUnderwaterSurface;
uniform float uPBrush,uPViolet,uPBand,uPHemi,uPHaze,uPGrade,uPLamp,uPWater;
uniform sampler2D uNoise;
uniform vec4 uLamp[4];
float paintLum(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec3 paintSat(vec3 c,float s){return mix(vec3(paintLum(c)),c,s);}
vec3 paintSky(vec3 d){
  float y=max(d.y,0.); float cosT=clamp(dot(d,uSunDir),-1.,1.);
  float ray=.75*(1.+cosT*cosT),g=.76,mie=(1.-g*g)/pow(max(.05,1.+g*g-2.*g*cosT),1.5);
  float optical=1./(.14+y*1.9);
  vec3 scatter=(1.-exp(-vec3(.24,.43,.9)*optical*.88))*ray;
  vec3 col=mix(vec3(.73,.87,.92),vec3(.15,.46,.79),pow(y,.55));
  col+=scatter*vec3(.034,.067,.115);
  col+=vec3(1.,.72,.38)*exp(-y*11.)*(.08+.15*uWarm)*.35;
  col+=mie*vec3(1.,.78,.50)*(.004+.008*uWarm)*exp(-y*.5);
  return col*uSkyTint;
}
vec3 paintGrade(vec3 c,float strength){
  float l=paintLum(c);
  vec3 old=mix(vec3(l),c,1.10)+vec3(0.,.008,.018)*(1.-smoothstep(0.,.45,l));
  vec3 next=mix(vec3(l),c,1.12)+vec3(-.010,0.,.030)*(1.-smoothstep(0.,.45,l));
  next+=vec3(.022,.012,-.012)*smoothstep(.55,.95,l);
  return mix(old,next,strength*uPGrade);
}
vec3 paintLampLight(vec3 wp,vec3 alb,vec3 N){
  vec3 col=vec3(0.);
  float night=(1.-smoothstep(.35,.95,uDay))*uPLamp;
  if(night>.001){
    float pool=0.; vec3 glass=vec3(0.);
    for(int i=0;i<4;i++){
      vec3 d=uLamp[i].xyz-wp; float dist=length(d);
      pool+=uLamp[i].w*(1.-smoothstep(1.2,11.,dist))/(1.+dist*dist*.16)*(dot(N,d/max(dist,1e-3))*.5+.5);
      vec3 q=abs(d); glass+=uLampCol*uLamp[i].w*step(max(q.x,q.z),.29)*step(q.y,.31);
    }
    float stepped=smoothstep(.16,.30,pool)*.55+smoothstep(.02,.24,pool)*.45;
    col+=alb*uLampCol*stepped*1.05*night+glass*1.6*night;
  }
  return col;
}
// wp is the actual world position; bp is stable surface space for moving actors.
vec3 paintLight(vec3 wp,vec3 bp,vec3 alb,vec3 N,float sh,float ao,float eN,vec4 p){
  float ndl=dot(N,uSunDir),diffuse=max(ndl,0.);
#ifdef CHARACTER_TONE_MODE
  // Same band and display-space dark value as the selected lab. Day/night and shadow stay shared.
  vec3 col=alb*mix(.58,1.,characterToneBand(ndl,float(CHARACTER_TONE_MODE))*sh)*mix(.38,1.,clamp(uDay,0.,1.))*mix(.66,1.,ao);
#else
  float brushWeight=p.x*uPBrush;
  float brush=.5;
  if(brushWeight>0.) brush=texture2D(uNoise,bp.xz*.11+bp.y*.07).a*.6+texture2D(uNoise,vec2(bp.x+bp.z,bp.y)*.33).b*.4;
  float e=ndl+eN+(brush-.5)*.26;
  float lit=mix(smoothstep(-.07+eN,.38+eN,ndl)*mix(.68,1.,diffuse),smoothstep(-.03,.10,e)*mix(.9,1.,diffuse),brushWeight)*sh;
  vec3 shadeOld=paintSat(alb*uShade,1.35);
  vec3 shadeNew=paintSat(alb*uShade,1.30);
  shadeNew=mix(shadeNew,shadeNew*vec3(.88,.86,1.10)+vec3(.010,0.,.028),.45+.30*paintLum(alb));
  vec3 col=mix(mix(shadeOld,shadeNew,p.y*uPViolet),alb*uSunCol,lit);
  float edge=mix(ndl+eN,e,brushWeight);
  float band=smoothstep(-.14,-.01,edge)*(1.-smoothstep(.02,.20,edge))*sh;
  col+=paintSat(alb,1.6)*vec3(.16,.06,-.02)*band*(.45+.55*uWarm)*(.4+.6*uDay)*p.z*uPBand;
  vec3 fillOld=alb*vec3(.035,.055,.075)*(.45+.55*max(N.y,0.));
  vec3 fillNew=alb*mix(vec3(.12,.10,.06)*uSunCol,uShade*vec3(.15,.18,.23),N.y*.5+.5)*.55;
  col+=mix(fillOld,fillNew,p.w*uPHemi); col*=mix(.66,1.,ao);
  col+=vec3(.10,.06,0.)*uWarm*lit*(1.-smoothstep(0.,.6,ndl))*.6;
#endif
  col+=paintLampLight(wp,alb,N);
  return col;
}
vec3 paintAtmos(vec3 col,vec3 wp,vec2 p){
  vec3 v=wp-cameraPosition; float actual=length(v),d=actual*uHazeMul; vec3 dir=v/max(actual,1e-3);
  float aerial=1.-exp(-d*uHazeK),a=uFogDens*exp(-uFogFall*max(cameraPosition.y,0.)),k=dir.y*uFogFall;
  float tt=abs(k)>1e-4?(1.-exp(-k*d))/k:d;
  float hf=1.-exp(-a*tt),f=clamp(1.-(1.-aerial)*(1.-hf),0.,1.);
  vec3 haze=paintSky(normalize(vec3(dir.x,max(dir.y,0.)*.22+.015,dir.z)));
  vec2 sunH=normalize(uSunDir.xz+vec2(1e-4)),dirH=normalize(dir.xz+vec2(1e-4));
  float sunward=pow(max(dot(dirH,sunH),0.),4.),weight=p.x*uPHaze;
  haze=mix(haze,haze*vec3(1.08,.97,.86)+vec3(.04,.025,0.),sunward*(.25+.75*uWarm)*uDay*weight);
  float l=paintLum(col);
  vec3 cool=mix(vec3(l),col,.75)*vec3(.88,.93,1.10)+vec3(0.,.01,.03);
  col=mix(mix(col,vec3(l),f*.06),mix(col,cool,smoothstep(.02,.35,f)*.55),weight);
  col=mix(col,haze,f);
  // Retain the game's underwater absorption independently of aerial scaling.
  if(cameraPosition.y<uUnderwaterSurface){
    float wet=dir.y>.001?min(actual,(uUnderwaterSurface-cameraPosition.y)/dir.y):actual;
    col=mix(col,col*vec3(.72,.91,.94),1.-exp(-max(0.,wet)*.22));
    col=mix(col,vec3(.12,.39,.43),1.-exp(-max(0.,wet)*.13));
  }
  return paintGrade(col,p.y);
}
// Convert linear glTF/Three albedo exactly once before display-space lighting.
vec3 paintDisplay(vec3 c){c=max(c,vec3(0.));return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(vec3(.0031308),c));}
`;
// Water optics remain a surface-specific extension of the common palette.
export const PAINTERLY_WATER_GLSL = `
vec3 paintWater(vec3 wp,float depth,vec3 shallow,vec3 deep,float waveScale,float flow,float sun){
  vec3 V=normalize(cameraPosition-wp); float dist=length(cameraPosition-wp);
  vec2 q=wp.xz*.038*waveScale;
  float n1=texture2D(uNoise,q+vec2(uTime*.018,uTime*.009)*flow).g;
  float n2=texture2D(uNoise,q*1.7-vec2(uTime*.014,-uTime*.007)*flow).b;
  vec2 ripples=vec2(dot(q,vec2(.83,.56)),dot(q,vec2(-.56,.83)));
  float r1=texture2D(uNoise,ripples*vec2(2.8,7.2)+vec2(-.04,.025)*uTime*flow).b;
  float r2=texture2D(uNoise,ripples*vec2(5.5,2.2)+vec2(.02,-.04)*uTime*flow).b;
  float near=1.-smoothstep(32.,275.,dist),amp=.23*(1.-smoothstep(160.,1200.,dist)*.78);
  vec2 wave=(vec2(n1,n2)-.5)*amp+(vec2(r1,r2)-.5)*near*.10;
  vec3 N=normalize(vec3(wave.x,1.,wave.y)); float fres=pow(1.-clamp(dot(N,V),0.,1.),4.5);
  fres=mix(fres,smoothstep(.05,.10,fres)*.35+smoothstep(.26,.34,fres)*.65,uPWater);
  vec3 R=reflect(-V,N);R.y=abs(R.y);
  vec3 body=mix(shallow,deep,smoothstep(0.,1.,depth))*mix(vec3(.67,.80,.9),vec3(1.04,1.01,.96),sun);
  body*=.93+.12*n1+.035*r2*near;
  vec3 col=mix(body,paintSky(R),.12+.73*fres);
  float glint=max(dot(reflect(-uSunDir,N),V),0.);
  float spec=pow(glint,170.)*.92+pow(glint,39.)*.085;
  float sparkle=smoothstep(.9962,.9976,glint)+smoothstep(.986,.991,glint)*smoothstep(.66,.72,r1)*(.3+.7*near);
  spec=mix(spec,sparkle*.85+pow(glint,39.)*.05,uPWater);
  float bands=fract(depth*3.+n1*.35);
  col+=body*.12*smoothstep(0.,.04,bands)*(1.-smoothstep(.04,.10,bands))*(1.-smoothstep(.55,1.,depth))*uPWater;
  return col+vec3(1.,.91,.75)*spec*sun*uDay;
}
vec3 paintWater(vec3 wp,float depth,vec3 shallow,vec3 deep,float waveScale,float flow){return paintWater(wp,depth,shallow,deep,waveScale,flow,1.);}
`;
// Reuse the live world's uniform objects; do not run a separate clock.
// The lab's haze multiplier of five is a scene-scale calibration, not a universal constant.
export function createPainterlyEnvironment(T,shared={}, {hazeMultiplier=5}={}){
  const V=(...v)=>new T.Vector3(...v),U=value=>({value});
  const defaults={uSunDir:V(-.45,.63,.63).normalize(),uSunCol:V(1.12,1.06,.92),uShade:V(.46,.66,.82),uSkyTint:V(1,1,1),uLampCol:V(1,.72,.42),uTime:0,uWarm:.72,uDay:1,uHazeK:36e-5,uFogDens:3e-4,uFogFall:85e-4,uHazeMul:hazeMultiplier,uUnderwaterSurface:-1e6,uNoise:null,uLamp:Array.from({length:4},()=>new T.Vector4(0,-1e4,0,0))};
  for(const key of ['uPBrush','uPViolet','uPBand','uPHemi','uPHaze','uPGrade','uPLamp','uPWater'])defaults[key]=1;
  return Object.fromEntries(Object.entries(defaults).map(([key,value])=>[key,shared[key]??U(value)]));
}
// Generic opaque diffuse surface (rigid or skinned). Faces, hair, metals,
// transparency and water may extend the core rather than lose their surface model.
export function createPainterlyMaterial(T,environment,{profile:kind='world',color=0xffffff,map=null,vertexColors=false,side=T.FrontSide}={}){
  const p=PAINTERLY_PROFILES[kind];if(!p)throw new RangeError('Unknown painterly profile: '+kind);
  if(map&&map.colorSpace!==T.SRGBColorSpace)throw new TypeError('Painterly base-color map must be sRGB');
  const uniforms=T.UniformsUtils.merge([T.UniformsLib.lights]);
  Object.assign(uniforms,environment,{uBase:{value:new T.Color(color)},uProfile:{value:new T.Vector4(...p.light)},uAtmos:{value:new T.Vector2(...p.atmos)},uMap:{value:map},uMapTransform:{value:map?.matrix??new T.Matrix3()}});
  if(map?.matrixAutoUpdate)map.updateMatrix();
  const mat=new T.ShaderMaterial({lights:true,side,vertexColors,uniforms,toneMapped:false,defines:{...characterToneDefines(kind),...(map?{PAINT_MAP:1}:{}),...(p.space==='local'?{PAINT_LOCAL:1}:{})},vertexShader:`
#include <common>
#include <shadowmap_pars_vertex>
#include <skinning_pars_vertex>
#include <morphtarget_pars_vertex>
varying vec3 vPaintWorld,vPaintNormal,vPaintLocal,vPaintColor;
#ifdef PAINT_MAP
uniform mat3 uMapTransform; varying vec2 vPaintUV;
#endif
void main(){
 #include <beginnormal_vertex>
 #include <morphnormal_vertex>
 #include <skinbase_vertex>
 #include <skinnormal_vertex>
 #include <defaultnormal_vertex>
 #include <begin_vertex>
 #include <morphtarget_vertex>
 #include <skinning_vertex>
 #include <project_vertex>
 #include <worldpos_vertex>
 #include <shadowmap_vertex>
 vec4 wp=vec4(transformed,1.);
 #ifdef USE_INSTANCING
 wp=instanceMatrix*wp;
 #endif
 vPaintWorld=(modelMatrix*wp).xyz;vPaintLocal=position;vPaintNormal=inverseTransformDirection(transformedNormal,viewMatrix);
 vPaintColor=vec3(1.);
 #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
 vPaintColor=color.rgb;
 #endif
 #ifdef PAINT_MAP
 vPaintUV=(uMapTransform*vec3(uv,1.)).xy;
 #endif
}`,fragmentShader:`
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${PAINTERLY_GLSL}
uniform vec3 uBase;uniform vec4 uProfile;uniform vec2 uAtmos;
varying vec3 vPaintWorld,vPaintNormal,vPaintLocal,vPaintColor;
#ifdef PAINT_MAP
uniform sampler2D uMap;varying vec2 vPaintUV;
#endif
void main(){
 vec3 n=normalize(vPaintNormal);if(!gl_FrontFacing)n=-n;
 vec3 alb=uBase*vPaintColor;
 #ifdef PAINT_MAP
 alb*=texture2D(uMap,vPaintUV).rgb;
 #endif
 vec3 bp=vPaintWorld;
 #ifdef PAINT_LOCAL
 bp=vPaintLocal;
 #endif
 vec3 col=paintLight(vPaintWorld,bp,paintDisplay(alb),n,getShadowMask(),1.,0.,uProfile);
 gl_FragColor=vec4(clamp(paintAtmos(col,vPaintWorld,uAtmos),0.,1.),1.);
}`});
  mat.userData.painterly={id:PAINTERLY_ID,profile:kind};return mat;
}

// Authored fabric and other eligible surfaces may share the world finish.
// Human skin/face and hair are protected anime surfaces; keep their original shader.
export function applyPainterlyCharacterFinish(T,material,environment,kind,{position='position',normal='vec3(0.,0.,1.)',local='vec3(0.)',strength='.65'}={}){
 if(!environment||kind==="skin"||kind==="hair")return material;
 // Authored cloth already computes its own diffuse tone, folds and surface details.
 // Keep its linear RGB and original output conversion; adapt only neutral intensity.
 if(kind==='cloth'){
  const output='#include <colorspace_fragment>';
  if(!material.fragmentShader.includes(output))throw Error('Unsupported authored cloth shader');
  material.uniforms.uClothDay=environment.uDay??{value:1};
  material.fragmentShader='uniform float uClothDay;\n'+material.fragmentShader.replace(output,`gl_FragColor.rgb *= mix(.60,1.,clamp(uClothDay,0.,1.));\n ${output}`);
  material.userData.painterly={id:PAINTERLY_ID,profile:kind,authoredSurface:true,brightnessOnly:true};
  material.needsUpdate=true;return material;
 }
 const profile=PAINTERLY_PROFILES[kind];if(!profile)throw new RangeError('Unknown painterly profile: '+kind);
 if(!material.vertexShader.includes('gl_Position=')||!material.fragmentShader.includes('#include <colorspace_fragment>'))throw Error('Unsupported authored surface shader');
 Object.assign(material.uniforms,environment,{uPaintSurface:{value:new T.Vector4(...profile.light)},uPaintAtmos:{value:new T.Vector2(...profile.atmos)}});
 material.vertexShader='varying vec3 vPainterlyWorld;\n'+material.vertexShader.replace('gl_Position=','vPainterlyWorld=(modelMatrix*vec4('+position+',1.)).xyz;gl_Position=');
 // Authored character shaders already provide the shared tone functions.
 // Compose the world finish without defining the same GLSL functions twice.
 const finishGLSL=material.fragmentShader.includes(CHARACTER_TONE_GLSL)?PAINTERLY_GLSL.replace(CHARACTER_TONE_GLSL,''):PAINTERLY_GLSL;
 material.fragmentShader='varying vec3 vPainterlyWorld;\nuniform vec4 uPaintSurface;uniform vec2 uPaintAtmos;\n'+finishGLSL+material.fragmentShader.replace('#include <colorspace_fragment>',`
 vec3 paintBase=paintDisplay(gl_FragColor.rgb);
 vec3 paintN=normalize(transpose(mat3(viewMatrix))*normalize(${normal}));
 vec3 paintSurface=paintLight(vPainterlyWorld,${local},paintBase,paintN,1.,1.,0.,uPaintSurface);
 float paintMix=clamp((${strength})+.20*(1.-uDay),0.,1.);
 vec3 paintLit=mix(paintBase*uSunCol,paintSurface,paintMix);
 gl_FragColor.rgb=clamp(paintAtmos(paintLit,vPainterlyWorld,uPaintAtmos),0.,1.);
 `);
 material.userData.painterly={id:PAINTERLY_ID,profile:kind,authoredSurface:true};material.needsUpdate=true;return material;
}

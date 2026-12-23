import {meadowUniforms} from './meadow.mjs';
export function environment(T,meta,PAINTERLY_GLSL,PAINTERLY_WATER_GLSL,PAINTERLY_PROFILES,createPainterlyEnvironment){
const {Vector3,Vector2,ShaderMaterial,UniformsUtils,UniformsLib,FrontSide,BackSide,DoubleSide,DataTexture,RGBAFormat,RepeatWrapping,LinearFilter,LinearMipmapLinearFilter,Mesh,SphereGeometry,PlaneGeometry,CanvasTexture,Group,BufferGeometry,Float32BufferAttribute,SpriteMaterial,Sprite,Vector4,LinearMipmapNearestFilter,Matrix4,Quaternion,Euler,Color,Box3,Sphere,InstancedMesh,InstancedBufferGeometry,InstancedBufferAttribute,WebGLRenderTarget,Scene,OrthographicCamera,MeshDepthMaterial,RGBADepthPacking,Points,BufferAttribute,Frustum,IcosahedronGeometry,Matrix3,BoxGeometry,CylinderGeometry,LatheGeometry,Shape,ExtrudeGeometry}=T; const three_module_exports=T,CFG=meta.config,GRID_N=meta.gridN,CHUNK_CELLS=CFG.chunk/CFG.cell,World={rivers:meta.riverPaths??[]}; const IS_MOBILE=matchMedia("(pointer: coarse)").matches||Math.min(innerWidth,innerHeight)<600;
function mulberry32(a) {
  return function() {
    a |= 0;
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function makePerlin(seed) {
  const r = mulberry32(seed), a = new Uint8Array(256), perm = new Uint8Array(512);
  for (let i = 0; i < 256; i++) a[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = r() * (i + 1) | 0;
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  for (let i = 0; i < 512; i++) perm[i] = a[i & 255];
  const gx = [1, -1, 1, -1, 1.41, -1.41, 0, 0], gy = [1, 1, -1, -1, 0, 0, 1.41, -1.41];
  return function(x, y, period) {
    let X = Math.floor(x), Y = Math.floor(y);
    const fx = x - X, fy = y - Y;
    let X1 = X + 1, Y1 = Y + 1;
    if (period) {
      X = (X % period + period) % period;
      Y = (Y % period + period) % period;
      X1 = (X1 % period + period) % period;
      Y1 = (Y1 % period + period) % period;
    }
    X &= 255;
    Y &= 255;
    X1 &= 255;
    Y1 &= 255;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const h00 = perm[perm[X] + Y] & 7, h10 = perm[perm[X1] + Y] & 7, h01 = perm[perm[X] + Y1] & 7, h11 = perm[perm[X1] + Y1] & 7;
    const n00 = gx[h00] * fx + gy[h00] * fy, n10 = gx[h10] * (fx - 1) + gy[h10] * fy;
    const n01 = gx[h01] * fx + gy[h01] * (fy - 1), n11 = gx[h11] * (fx - 1) + gy[h11] * (fy - 1);
    const a0 = n00 + u * (n10 - n00), a1 = n01 + u * (n11 - n01);
    return a0 + v * (a1 - a0);
  };
}
var N1 = makePerlin(1337);
var N2 = makePerlin(7331);

var N3=makePerlin(4242);
var shared = {
  uSunDir: { value: new Vector3(0, 1, 0) },
  uTime: { value: 0 },
  uWarm: { value: 0.72 },
  uHazeK: { value: 36e-5 },
  uUnderwaterSurface: { value: -1e6 },
  uFogDens: { value: 3e-4 },
  uFogFall: { value: 85e-4 },
  uNoise: { value: null },
  uStroke: { value: null },
  uNatureNoise: { value: null },
  uNatureFade: { value: new Vector2(14,22) },
  uSunCol: { value: new Vector3(1.12, 1.06, 0.92) },
  uShade: { value: new Vector3(0.46, 0.66, 0.82) },
  uHeight: { value: null },
  uMask: { value: null },
  uBake: { value: null },
  uBakeMode: { value: 0 },
  uSkyTint: { value: new Vector3(1, 1, 1) },
  // time of day (game/clock.js)
  uDay: { value: 1 }
  // 0 normal render, 1 albedo, 2 world normal (impostor baking)
};
Object.assign(shared,createPainterlyEnvironment(three_module_exports,shared),meadowUniforms(T),{uPaving:{value:null},uPavingArea:{value:new Vector3(1e6,1e6,1)}});
var GLSL_WORLD = (
  /* glsl */
  `
const float W_HALF = ${CFG.half.toFixed(1)};
const float W_CELL = ${CFG.cell.toFixed(2)};
const float W_N = ${GRID_N.toFixed(1)};
const float B_CELL = ${CFG.bakeCell.toFixed(1)};
const float B_N = ${(Math.round(CFG.half * 2 / CFG.bakeCell) + 1).toFixed(1)};
vec2 gridUV(vec2 p){ return ((p+W_HALF)/W_CELL+.5)/W_N; }
vec2 bakeUV(vec2 p){ return ((p+W_HALF)/B_CELL+.5)/B_N; }
float inWorld(vec2 p){ vec2 a=step(vec2(-W_HALF),p)*step(p,vec2(W_HALF)); return a.x*a.y; }
`
);
var GLSL_ATMOS = PAINTERLY_GLSL + `
vec3 skyBase(vec3 d){return paintSky(d);}
vec3 applyAtmos(vec3 col,vec3 wp){return paintAtmos(col,wp,vec2(1.));}
`;

var GLSL_NATURE_FIELD = `
uniform sampler2D uNatureNoise;uniform vec2 uNatureFade;
const vec2 NATURE_WD=vec2(.9439,.3304);
float natureGust(vec2 p){return textureLod(uNatureNoise,p*.0042-NATURE_WD*uTime*.026,0.).b;}
float natureWave(vec2 p,float g){return sin(dot(p,NATURE_WD)*.15-uTime*2.+g*6.)*.5+.5;}
// Windfield functions, with the reference's own hashes and constants. windNoise
// decides colours and placement; windGrain is its per-pixel texture.
uniform float uCloudShade;
float windHash(ivec2 c){uint h=uint(c.x)*374761393u+uint(c.y)*668265263u;h=(h^(h>>13u))*1274126177u;return float(h^(h>>16u))/4294967296.;}
float windNoise(vec2 p){vec2 i=floor(p),f=p-i;ivec2 c=ivec2(i);f=f*f*(3.-2.*f);return mix(mix(windHash(c),windHash(c+ivec2(1,0)),f.x),mix(windHash(c+ivec2(0,1)),windHash(c+ivec2(1,1)),f.x),f.y);}
float windRand(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float windGrain(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(windRand(i),windRand(i+vec2(1,0)),f.x),mix(windRand(i+vec2(0,1)),windRand(i+1.),f.x),f.y);}
float natureCloud(vec2 p){
 float far=smoothstep(120.,320.,distance(cameraPosition.xz,p));if(far>=1.)return mix(1.,.55,uCloudShade);
 float c=windGrain(p*.126+vec2(uTime*.026,0.))+.19*windGrain(p*.41)+.064*windGrain(p*2.)+.013;
 return mix(1.,mix(smoothstep(.42,.762,c+.08*sin(p.x*.76-p.y*.34)),.55,far),uCloudShade);
}
float meadowSoil(vec2 p){return windNoise(p*.38)*.69+.31*windNoise(p*1.14);}
vec3 natureGrass(vec2 p){
 float f=meadowSoil(p);
 vec3 c=mix(mix(vec3(.376,.638,.295),vec3(.483,.704,.273),smoothstep(.41,.45,f)),vec3(.619,.759,.277),smoothstep(.61,.65,f));
 // The large world only: slow drift between fields, none within one.
 float n=textureLod(uNatureNoise,p*.0021,0.).b;
 return c*mix(vec3(1.),vec3(.90,.97,1.02),1.-smoothstep(.30,.48,n));
}
float meadowPatch(vec2 p){return windNoise(p*.64)+.31*windNoise(p*2.3);}
float meadowFlowers(vec2 p){float k=meadowPatch(p);return k>.43?smoothstep(.41,.84,k):0.;}
vec3 meadowPetal(vec2 p,float r,float w){
 float m=windNoise(vec2(.29*p.x+31.,.31*p.y))+.087*r;
 vec3 c=m>.68?vec3(1.,.792,.137):m<.39?vec3(.522,.565,1.):vec3(1.,.976,.843);
 if(windNoise(p*.064)>.765)c=vec3(1.,.314,.196);
 return w<.13?vec3(1.,.996,.89):c;
}
`;
var GLSL_NATURE_LIGHT = `
uniform vec3 uZenith,uHorizon,uGlow,uAmbient,uLit,uFogTint,uDisc,uMoon,uKeyDir;uniform float uMist,uStars,uNightness,uFootY;
vec3 natureSun(){return uLit;}
vec3 natureShade(){return uAmbient;}
vec3 natureTop(){return uZenith;}
vec3 natureHorizon(){return uHorizon;}
vec3 natureSky(vec3 d){
 float h=max(d.y,0.),up=smoothstep(-.12,.04,uDisc.y),sp=max(dot(d,uDisc),0.);
 vec3 c=mix(uHorizon,uZenith,pow(smoothstep(-.03,.55,d.y),.55));
 c+=uGlow*(.1*pow(sp,3.)+.3*pow(sp,18.)+.9*pow(sp,260.))*up*(1.-.5*smoothstep(0.,.6,h));
 return c+uGlow*.32*pow(sp,1.6)*exp(-h*6.)*up*(1.-smoothstep(.35,.9,uDisc.y));
}
vec3 natureLight(vec3 alb,vec3 N,float sh){
 float lam=dot(N,uKeyDir),shade=.4+.6*clamp(lam,0.,1.),l=sh*smoothstep(-.1,.28,lam);
 vec3 a=alb*shade;
 return mix(a*uAmbient+uAmbient*.07,a*uLit+uGlow*.05,l);
}
vec3 natureAtmos(vec3 col,vec3 wp){
 vec3 v=wp-cameraPosition;float dist=length(v);vec3 d=v/max(dist,1e-3);
 // The reference ends at 90 m; its near mist is kept and the rest stretched.
 float mist=uMist*exp(-max(wp.y-uFootY+.3,0.)*.85)*smoothstep(3.,24.,dist)*.75*(1.-.7*smoothstep(40.,160.,dist));
 float f=clamp(1.-exp(-pow(dist*.00145,1.12)*(.45+.55*exp(-max(wp.y-cameraPosition.y,0.)*.006)))+mist,0.,1.);
 vec3 far=natureSky(normalize(vec3(d.x,max(d.y,0.)*.22+.015,d.z)));
 col=mix(col,mix(uFogTint,min(far,vec3(1.)),smoothstep(120.,1100.,dist)),f);
 if(cameraPosition.y<uUnderwaterSurface){
  float wet=d.y>.001?min(dist,(uUnderwaterSurface-cameraPosition.y)/d.y):dist;
  col=mix(col,col*vec3(.72,.91,.94),1.-exp(-max(0.,wet)*.22));
  col=mix(col,vec3(.12,.39,.43),1.-exp(-max(0.,wet)*.13));
 }
 return col;
}
`;
// Dedicated v3 noise; do not change the texture used by characters and equipment.
function makeNatureNoiseTexture(){
 const S=256,data=new Uint8Array(S*S*4);
 function hash(x,y,s){let h=Math.imul(x|0,374761393)^Math.imul(y|0,668265263)^Math.imul((s|0)+1,1442695041);h=Math.imul(h^(h>>>13),1274126177);h^=h>>>16;return(h>>>0)/4294967296;}
 function noise(x,y,s,P){
  let xi=Math.floor(x),yi=Math.floor(y);const xf=x-xi,yf=y-yi,u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);
  const x1=((xi+1)%P+P)%P,y1=((yi+1)%P+P)%P;xi=(xi%P+P)%P;yi=(yi%P+P)%P;
  const a=hash(xi,yi,s),b=hash(x1,yi,s),c=hash(xi,y1,s),d=hash(x1,y1,s);
  return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;
 }
 function fbm(x,y,P,oct,s){let sum=0,amp=.5,f=1,n=0;for(let i=0;i<oct;i++){sum+=amp*noise(x*f,y*f,s+i*31,P*f);n+=amp;amp*=.5;f*=2;}return sum/n;}
 for(let j=0;j<S;j++)for(let i=0;i<S;i++){const u=i/S,v=j/S,k=(j*S+i)*4;data[k]=fbm(u*8,v*8,8,5,1)*255;data[k+1]=fbm(u*32,v*32,32,3,2)*255;data[k+2]=fbm(u*4,v*4,4,4,3)*255;data[k+3]=hash(i,j,99)*255;}
 return repeatTex(new DataTexture(data,S,S,RGBAFormat));
}
var GLSL_GRASS = (
  /* glsl */
  `
vec3 grassColor(float nL, float nM, float st, float st2, float y){
  float g=nL*.62+nM*.24+st*.14;
  vec3 c=mix(vec3(.28,.60,.20),vec3(.44,.76,.22),smoothstep(.15,.70,g));
  c=mix(c,vec3(.70,.90,.28),smoothstep(.45,.95,g+st2*.16-.08)*.85);
  c=mix(c,c*vec3(.86,1.,1.08),smoothstep(.4,.7,nL)*.6);
  c+=(st2-.5)*vec3(.05,.06,.025);
  float dry=smoothstep(.60,.95,nM*.7+nL*.3+y*.0018)*.32;
  return mix(c,vec3(.82,.88,.38),dry);
}
float ign(vec2 fc){ return fract(52.9829189*fract(dot(fc,vec2(.06711056,.00583715)))); }   // interleaved gradient noise
`
);
var GLSL_TOON = (
  /* glsl */
  `
vec3 reliefNormal(vec3 n, vec3 p, float h){
  vec3 dx=dFdx(p), dy=dFdy(p);
  vec3 rx=cross(dy,n), ry=cross(n,dx);
  float det=dot(dx,rx);
  vec3 gradient=(dFdx(h)*rx+dFdy(h)*ry)*sign(det);
  return normalize(n*max(abs(det),1e-6)-gradient);
}
vec3 sat3(vec3 c,float s){ float l=dot(c,vec3(.299,.587,.114)); return mix(vec3(l),c,s); }
// soft anime terminator, cool saturated shade, sky fill, warm rim on the light edge
vec3 toonLightAt(vec3 wp,vec3 alb,vec3 N,float sh,float ao,float eN){return paintLight(wp,wp,alb,N,sh,ao,eN,vec4(1.));}
`
);
function makeLitMaterial({ uniforms = {}, head = "", body, vhead = "", vbody = "", defines = {}, side = FrontSide, bakeable = false, surfaceProfile = "world", nature = false }) {
  const profile=PAINTERLY_PROFILES[surfaceProfile];
  if(!profile)throw Error("Unknown painterly surface "+surfaceProfile);
  const glslVec=(n,values)=>`vec${n}(${values.map(v=>Number.isInteger(v)?v.toFixed(1):String(v)).join(",")})`;
  if (bakeable) defines = { ...defines, BAKEABLE: "" };
  const mat2 = new ShaderMaterial({
    lights: true,
    side,
    defines,
    uniforms: UniformsUtils.merge([UniformsLib.lights, uniforms]),
    vertexShader: (
      /* glsl */
      `
      #include <common>
      #include <shadowmap_pars_vertex>
      #include <skinning_pars_vertex>
      uniform float uTime;
      varying vec3 vWorld; varying vec3 vNrm; varying vec3 vObj;
      ${vhead}
      void main(){
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        ${vbody}
        #include <project_vertex>
        #include <worldpos_vertex>
        #include <shadowmap_vertex>
        vec4 wp=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wp=instanceMatrix*wp;
        #endif
        wp=modelMatrix*wp; vWorld=wp.xyz; vObj=position;
        vNrm=inverseTransformDirection(transformedNormal,viewMatrix);
      }`
    ),
    fragmentShader: (
      /* glsl */
      `
      #include <common>
      #include <packing>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      ${GLSL_WORLD}
      ${GLSL_ATMOS}
      ${nature ? GLSL_NATURE_FIELD+GLSL_NATURE_LIGHT : ""}
      ${GLSL_GRASS}
      ${GLSL_TOON}
      uniform float uBakeMode;
      ${head}
      varying vec3 vWorld; varying vec3 vNrm; varying vec3 vObj;
      void main(){
        vec3 N=normalize(vNrm); vec3 alb=vec3(.7); float ao=1., eN=0., shMul=1.; vec3 extra=vec3(0.);
        ${body}
        #ifdef BAKEABLE
          if(uBakeMode>.5){ gl_FragColor=uBakeMode<1.5?vec4(alb*mix(.62,1.,ao),1.):vec4(N*.5+.5,1.); return; }
        #endif
        vec3 col=${nature ? "natureLight(alb,N,min(getShadowMask(),shMul)*natureCloud(vWorld.xz))*mix(.66,1.,ao)+paintLampLight(vWorld,alb,N)" : `paintLight(vWorld,${profile.space==="local"?"vObj":"vWorld"},alb,N,min(getShadowMask(),shMul),ao,eN,${glslVec(4,profile.light)})`}+extra;
        col=${nature ? "natureAtmos(col,vWorld)" : `paintAtmos(col,vWorld,${glslVec(2,profile.atmos)})`};
        gl_FragColor=vec4(clamp(col,0.,1.),1.);
      }`
    )
  });
  bindShared(mat2);
  return mat2;
}
function bindShared(mat2) {
  for (const k in shared) mat2.uniforms[k] = shared[k];
  return mat2;
}
function makeNoiseTexture() {
  const S2 = 256, data = new Uint8Array(S2 * S2 * 4), chans = [[4, 5, N1], [8, 5, N2], [16, 4, N3], [32, 3, N1]];
  for (let c = 0; c < 4; c++) {
    const [base, oct, nz] = chans[c], vals = new Float32Array(S2 * S2);
    for (let y = 0; y < S2; y++) for (let x = 0; x < S2; x++) {
      let s = 0, a = 1, t = 0, p = base;
      for (let o = 0; o < oct; o++) {
        s += a * nz(x / S2 * p, y / S2 * p, p);
        t += a;
        a *= 0.5;
        p *= 2;
      }
      vals[y * S2 + x] = s / t;
    }
    const order = new Uint32Array(S2 * S2);
    for (let i = 0; i < S2 * S2; i++) order[i] = i;
    order.sort((a, b) => vals[a] - vals[b]);
    for (let r = 0; r < S2 * S2; r++) data[order[r] * 4 + c] = Math.round(255 * r / (S2 * S2 - 1));
  }
  return repeatTex(new DataTexture(data, S2, S2, RGBAFormat));
}
function strokeLayer(seed, baseAngle, spread, count) {
  const S2 = 512, cv = document.createElement("canvas");
  cv.width = cv.height = S2;
  const g = cv.getContext("2d");
  g.fillStyle = "rgb(128,128,128)";
  g.fillRect(0, 0, S2, S2);
  const r = mulberry32(seed);
  for (let k = 0; k < count; k++) {
    const x = r() * S2, y = r() * S2, len = 14 + r() * 52, wid = 3 + r() * 11, ang = baseAngle + (r() - 0.5) * spread, v = Math.round(40 + r() * 180);
    for (const ox of [-S2, 0, S2]) for (const oy of [-S2, 0, S2]) {
      const cx = x + ox, cy = y + oy;
      if (cx < -len || cx > S2 + len || cy < -len || cy > S2 + len) continue;
      g.setTransform(Math.cos(ang) * len, Math.sin(ang) * len, -Math.sin(ang) * wid, Math.cos(ang) * wid, cx, cy);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      gr.addColorStop(0, `rgba(${v},${v},${v},0.30)`);
      gr.addColorStop(0.55, `rgba(${v},${v},${v},0.18)`);
      gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.fillStyle = gr;
      g.fillRect(-1, -1, 2, 2);
    }
  }
  return g.getImageData(0, 0, S2, S2).data;
}
function makeStrokeTexture() {
  const S2 = 512, a = strokeLayer(11, -0.55, 0.9, 2400), b = strokeLayer(29, 0.35, 2.4, 2400), out2 = new Uint8Array(S2 * S2 * 4);
  for (let i = 0; i < S2 * S2; i++) {
    out2[i * 4] = a[i * 4];
    out2[i * 4 + 1] = b[i * 4];
    out2[i * 4 + 2] = a[i * 4] + b[i * 4] >> 1;
    out2[i * 4 + 3] = 255;
  }
  return repeatTex(new DataTexture(out2, S2, S2, RGBAFormat));
}
function repeatTex(t) {
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
function makeSoftSpriteTexture() {
  const S2 = 64, cv = document.createElement("canvas");
  cv.width = cv.height = S2;
  const g = cv.getContext("2d"), gr = g.createRadialGradient(S2 / 2, S2 / 2, 0, S2 / 2, S2 / 2, S2 / 2);
  gr.addColorStop(0, "rgba(255,255,255,0.9)");
  gr.addColorStop(0.5, "rgba(255,255,255,0.35)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, S2, S2);
  const t = new CanvasTexture(cv);
  return t;
}
function makeSky() {
  const mat2 = new ShaderMaterial({
    uniforms: { uCloud: { value: 0.52 } },
    vertexShader: (
      /* glsl */
      `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`
    ),
    fragmentShader: (
      /* glsl */
      `
      ${GLSL_ATMOS}
      ${GLSL_NATURE_FIELD}
      ${GLSL_NATURE_LIGHT}
      uniform float uCloud; varying vec3 vW;
      float starHash(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
      float fb(vec2 v){return windGrain(v)*.53+windGrain(v*2.1)*.26+windGrain(v*4.41)*.14+windGrain(v*9.2)*.07;}
      float fb3(vec2 v){return windGrain(v)*.58+windGrain(v*2.1)*.28+windGrain(v*4.41)*.14;}
      void main(){
        vec3 d=normalize(vW-cameraPosition),c=natureSky(d);
        float sd=dot(d,uDisc),sp=max(sd,0.),h=max(d.y,0.),up=smoothstep(-.12,.04,uDisc.y);
        if(uStars>.01&&d.y>0.){
          vec3 s=d*170.;float r=starHash(floor(s));
          c+=vec3(.86,.92,1.)*smoothstep(.994,1.,r)*smoothstep(.45,.05,length(fract(s)-.5))*(.55+.45*sin(uTime*(1.3+r*3.)+r*80.))*uStars*4.*smoothstep(0.,.1,h);
          float band=exp(-pow(dot(d,normalize(vec3(.62,.35,-.7))),2.)*14.),md=dot(d,uMoon);
          c+=vec3(.16,.15,.28)*uStars*band*fb3(d.xz*9.+d.y*3.)*smoothstep(0.,.25,h);
          c+=vec3(.95,.97,1.)*smoothstep(.99935,.99965,md)*(.82+.18*windGrain(d.xz*900.))*uStars*1.6;
          c+=vec3(.55,.62,.85)*(.25*pow(max(md,0.),90.)+.08*pow(max(md,0.),8.))*uStars;
        }
        vec2 uv=d.xz/(h+.085)*1.18+vec2(uTime*.0065,uTime*.0021);
        float warp=windGrain(uv*.55+vec2(uTime*.004,0.)),f=fb(uv+warp*.7);
        float dens=smoothstep(.52,.74,f)*smoothstep(.015,.15,h)*(1.-.45*uNightness);
        if(dens>.001){
          float lit=clamp(.66+(f-fb3(uv+warp*.7+uDisc.xz*.16))*5.,0.,1.),dusk=up*(1.-smoothstep(.06,.42,uDisc.y));
          vec3 cs=mix(mix(uZenith,uHorizon,.55)*.84,mix(uHorizon,uGlow,.35)*.9,dusk),cl=mix(vec3(1.03,1.02,1.),uGlow*1.18,.36+.42*dusk);
          cs=mix(cs,uZenith*1.35+uAmbient*.12,uNightness*.85);cl=mix(cl,vec3(.42,.47,.62),uNightness*.85);
          c=mix(c,mix(cs,cl,lit)+uGlow*pow(sp,7.)*(1.-smoothstep(.5,.8,f))*.55*up,dens*.94);
        }
        c+=uGlow*smoothstep(.99955,.99978,sd)*3.2*(1.-dens)*up;
        c=mix(c,uFogTint,1.-smoothstep(-.12,.02,d.y));
        gl_FragColor=vec4(clamp(c,0.,1.),1.);
      }`
    ),
    side: BackSide,
    depthWrite: false
  });
  bindShared(mat2);
  const m = new Mesh(new SphereGeometry(1e4, 40, 20), mat2);
  m.renderOrder = 10; // after the ground, so hidden sky is never shaded
  m.frustumCulled = false;
  return m;
}
function makeTerrainMaterial({clipStairs = true} = {}) {
  const stairClip=clipStairs ? STAIRS.map(s=>{
    const dx=s.b[0]-s.a[0],dz=s.b[1]-s.a[1],L=Math.hypot(dx,dz);
    const f=v=>Number(v).toFixed(6);
    const steps=Math.max(1,Math.ceil(Math.abs(s.y1-s.y0)/.3));
    // Keep the actual ground below a raised stair. Only remove terrain
    // that would protrude through the authored tread.
    return `{vec2 q=p-vec2(${f(s.a[0])},${f(s.a[1])});float u=dot(q,vec2(${f(dx/L)},${f(dz/L)}));float v=dot(q,vec2(${f(s.n[0])},${f(s.n[1])}));if(u>.002&&u<${f(L-.002)}&&v>${f(STAIR_MIN_V+.002)}&&v<${f(STAIR_MAX_V-.002)}){float k=min(${f(steps-1)},floor(u/${f(L)}*${f(steps)}));float tread=k<.5?${f(s.y0+.06)}:k>${f(steps-1.5)}?${f(s.y1+.06)}:${f(s.y0+.06)}+${f(s.y1-s.y0)}*(k+.5)/${f(steps)};if(vWorld.y>tread-.015)discard;}}`;
  }).join('\n') : '';
  return makeLitMaterial({
    nature: true,
    head: (
      /* glsl */
      `uniform sampler2D uStroke, uMask, uBake, uPaving; uniform vec3 uPavingArea;`
    ),
    body: (
      /* glsl */
      `
      vec2 p=vWorld.xz; float slope=1.-N.y;
      // Ground that would poke through paving laid over it. Only well inside the
      // paving, near and from above, where the paving itself fills the gap.
      vec2 paved=(p-uPavingArea.xy)*uPavingArea.z;vec3 above=cameraPosition-vWorld;
      if(max(abs(paved.x),abs(paved.y))<.49&&dot(above,above)<1600.&&above.y>.06*length(above)){
        vec2 q=vec2(paved.x,-paved.y)+.5;const float e=1.6/512.;
        if(min(min(textureLod(uPaving,q+vec2(e,0.),0.).r,textureLod(uPaving,q-vec2(e,0.),0.).r),min(textureLod(uPaving,q+vec2(0.,e),0.).r,textureLod(uPaving,q-vec2(0.,e),0.).r))>.95)discard;
      }
      ${stairClip}
      float nL=texture2D(uNoise,p*0.00055).r;
      float nM=texture2D(uNoise,p*0.0042+.37).g;
      float nS=texture2D(uNoise,p*0.031+.71).b;
      float st=texture2D(uStroke,p*0.011+vec2(nM*.35)).r;
      float st2=texture2D(uStroke,p*0.047+vec2(.3,.6)).g;

      float dist=distance(cameraPosition,vWorld),near=1.-smoothstep(15.,110.,dist);
      vec3 grass=natureGrass(p);
      float grain=windGrain(p*14.),fine=1.-smoothstep(25.,70.,dist);
      float surface=mix(1.,.88+.09*grain+.11*windGrain(p*3.)+.042*windGrain(p*43.),fine);
      grass*=surface;
      float micro=texture2D(uStroke,p*.23).b,micro2=texture2D(uNoise,p*.9).a;
      float iw=inWorld(p);
      vec4 mk=texture2D(uMask,gridUV(p))*iw,bk=texture2D(uBake,bakeUV(p));
      float rn=texture2D(uNatureNoise,p*.035).r;
      float rockMask=1.-smoothstep(.60,.69,N.y+(rn-.5)*.16);
      float density=(1.-clamp(max(max(mk.r*1.5,mk.g*1.4),mk.a*1.1),0.,1.))*(1.-rockMask)*smoothstep(.5,1.4,vWorld.y)*iw;
      // Continuous triplanar cliff texture; no height-quantized strata.
      vec3 tw=pow(abs(N),vec3(4.)); tw/=max(tw.x+tw.y+tw.z,1e-5);
      float sx=texture2D(uStroke,vec2(vWorld.z*.045,vWorld.y*.0085)).r;
      float sz=texture2D(uStroke,vec2(vWorld.x*.045,vWorld.y*.0085)).r;
      float rockStreak=sx*tw.x+sz*tw.z+st*tw.y;
      vec3 rock=mix(vec3(.47,.42,.34),vec3(.74,.67,.52),smoothstep(.28,.72,rockStreak));
      rock*=.92+.16*nS;
      float moss=(1.-smoothstep(.38,.62,slope))*smoothstep(.25,.6,nM+st*.3);
      rock=mix(rock,grass,moss*.85);
      alb=mix(grass,rock,rockMask);
      // Beyond the real flowers the same patches continue as specks, then as a tint.
      float bloom=dist>uNatureFade.x?meadowFlowers(p)*density:0.;
      if(bloom>.01&&dist<260.){
        vec2 cell=p*3.4,id=floor(cell);float on=step(windHash(ivec2(id)),bloom*.55);
        vec2 at=fract(cell)-.5-.3*(vec2(windHash(ivec2(id)+71),windHash(ivec2(id)+137))-.5);
        float speck=on*smoothstep(.34,.22,length(at)),away=smoothstep(uNatureFade.x,uNatureFade.y,dist);
        alb=mix(alb,meadowPetal(p,.5,1.),away*mix(speck*.8,bloom*.10,smoothstep(45.,110.,dist))*(1.-smoothstep(160.,260.,dist)));
      }
      // sand: beaches, river banks, shallows
      float sand=mk.g*(1.-rockMask*.7);
      vec3 sandC=vec3(.851,.788,.569)*(.92+.12*texture2D(uNatureNoise,p*.2).g);
      alb=mix(alb,sandC,sand);
      float pn=texture2D(uNatureNoise,p*.3).g;
      float road=smoothstep(.2,.7,mk.r+(pn-.5)*.3)*(1.-rockMask*.8);
      vec3 roadC=vec3(.878,.722,.443)*(.87+.1*windRand(floor(p*8.)))*surface;
      alb=mix(alb,roadC,road);
      // town ground: patches of cobble and packed earth (blockout-level)
      float pav=smoothstep(.5,.9,mk.a)*(1.-rockMask)*smoothstep(.35,.6,nS*.6+st2*.4);
      vec2 tile=fract(p*.55); float joint=step(.07,tile.x)*step(.07,tile.y);
      vec3 pavC=mix(vec3(.68,.65,.58),vec3(.80,.77,.70),texture2D(uNoise,floor(p*.55)*.031).a)*(.93+.07*joint);
      alb=mix(alb,pavC,pav*.8);
      // built terraces of Kael: dressed flagstones everywhere
      float town=step(.95,mk.a);
      vec2 fq=p*vec2(.62,.5);
      fq.x+=mod(floor(fq.y),2.)*.5;
      vec2 flagUv=fract(fq);
      float wornEdge=min(min(flagUv.x,1.-flagUv.x),min(flagUv.y,1.-flagUv.y))+(micro-.5)*.014;
      float jointAA=max(.008,fwidth(wornEdge));
      float slab=smoothstep(.022-jointAA,.048+jointAA,wornEdge);
      float flagTint=texture2D(uNoise,floor(fq)*.037).a;
      vec3 flagC=mix(vec3(.65,.61,.55),vec3(.83,.80,.73),flagTint);
      flagC*=mix(.68,1.,mix(1.,slab,near))*(.92+.13*micro+.055*micro2);
      alb=mix(alb,flagC,town);
      float relief=mix((micro-.5)*.017,(rockStreak-.5)*.07+(nS-.5)*.025,rockMask);
      relief=mix(relief,slab*.026+(micro2-.5)*.012,town);
      N=reliefNormal(N,vWorld,relief*near);

      ao=mix(1.,mix(bk.g,1.,smoothstep(.3,.7,slope)*.6),iw*.6);
      eN=0.;
      // Light through shallow sea water.
      float deep=${CFG.seaLevel.toFixed(2)}-vWorld.y;
      if(deep>0.){
        float c1=texture2D(uNatureNoise,p*.2+vec2(uTime*.044,uTime*.025)).r,c2=texture2D(uNatureNoise,p*.2825-vec2(uTime*.035,-uTime*.039)).r;
        extra=alb*uLit*pow(1.-abs(c1-c2),16.)*exp(-deep*.75)*shMul*.38*smoothstep(0.,.12,deep);
      }
    `
    )
  });
}

var SPLIT = 0.85;
var ROOT = CFG.half;
var indexAttr = null;
function nodeIndex() {
  if (indexAttr) return indexAttr;
  const V4 = CHUNK_CELLS + 3, idx = new Uint16Array((V4 - 1) * (V4 - 1) * 6);
  let o = 0;
  for (let j = 0; j < V4 - 1; j++) for (let i = 0; i < V4 - 1; i++) {
    const a = j * V4 + i, b = a + V4;
    idx[o++] = a;
    idx[o++] = b;
    idx[o++] = a + 1;
    idx[o++] = a + 1;
    idx[o++] = b;
    idx[o++] = b + 1;
  }
  return indexAttr = new BufferAttribute(idx, 1);
}
function buildNodeGeometry(size, x0, z0) {
  const s = Math.round(size / CFG.chunk), n = CHUNK_CELLS, V4 = n + 3, H = World.H, GN = GRID_N, C2 = CFG.cell;
  const GI0 = Math.round((x0 + CFG.half) / C2), GJ0 = Math.round((z0 + CFG.half) / C2);
  const pos = new Float32Array(V4 * V4 * 3), nor = new Float32Array(V4 * V4 * 3), skirt = 3 + 5 * s;
  for (let vj = 0; vj < V4; vj++) for (let vi = 0; vi < V4; vi++) {
    const gi = Math.min(n, Math.max(0, vi - 1)), gj = Math.min(n, Math.max(0, vj - 1));
    const GI = GI0 + gi * s, GJ = GJ0 + gj * s;
    const edge = vi === 0 || vj === 0 || vi === V4 - 1 || vj === V4 - 1, o = (vj * V4 + vi) * 3;
    pos[o] = -CFG.half + GI * C2;
    pos[o + 2] = -CFG.half + GJ * C2;
    pos[o + 1] = H[GJ * GN + GI] - (edge ? skirt : 0);
    const il = Math.max(0, GI - 1), ir = Math.min(GN - 1, GI + 1), jd = Math.max(0, GJ - 1), ju = Math.min(GN - 1, GJ + 1);
    const nx = (H[GJ * GN + il] - H[GJ * GN + ir]) / ((ir - il) * C2), nz = (H[jd * GN + GI] - H[ju * GN + GI]) / ((ju - jd) * C2);
    const inv = 1 / Math.hypot(nx, 1, nz);
    nor[o] = nx * inv;
    nor[o + 1] = inv;
    nor[o + 2] = nz * inv;
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(pos, 3));
  geo.setAttribute("normal", new BufferAttribute(nor, 3));
  geo.setIndex(nodeIndex());
  geo.computeBoundingBox();
  return geo;
}

var WATER_COMMON = (
  /* glsl */
  `
  ${GLSL_WORLD}
  ${GLSL_ATMOS}
  uniform sampler2D uHeight, uBake;
  float terrainH(vec2 p){ return inWorld(p)>.5 ? texture2D(uHeight,gridUV(p)).r : -60.; }
  float sunVis(vec2 p){ return 1.; } // the light moves; the old bake was for one fixed sun
  ${PAINTERLY_WATER_GLSL}
  vec3 waterSurface(vec3 wp,float depth,vec3 shallow,vec3 deep,float waveScale,float flow){return paintWater(wp,depth,shallow,deep,waveScale,flow,sunVis(wp.xz));}
`
);
function waterMaterial(fragment2, opts = {}) {
  const mat2 = new ShaderMaterial({
    uniforms: {},
    vertexShader: (
      /* glsl */
      `varying vec3 vW; varying vec2 vUv; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vUv=uv; gl_Position=projectionMatrix*viewMatrix*w; }`
    ),
    fragmentShader: fragment2,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    ...opts
  });
  return bindShared(mat2);
}
function makeOcean() {
  const mat2 = waterMaterial(
    /* glsl */
    `
    ${WATER_COMMON}
    ${GLSL_NATURE_FIELD}
    ${GLSL_NATURE_LIGHT}
    varying vec3 vW;
    void main(){
      float depth=vW.y-terrainH(vW.xz);
      if(depth<-.05)discard;
      vec3 V=normalize(cameraPosition-vW);
      vec2 q=vW.xz;
      vec2 n=texture2D(uNatureNoise,q*.035+NATURE_WD*uTime*.02).rg+texture2D(uNatureNoise,q*.06-NATURE_WD.yx*uTime*.017).gr-1.;
      vec3 N=normalize(vec3(n.x*.2,1.,n.y*.2));
      float fres=pow(1.-max(dot(V,N),0.),3.);
      vec3 R=reflect(-V,N);R.y=abs(R.y);
      float sh=sunVis(q);
      vec3 wc=mix(vec3(.36,.74,.70),vec3(.07,.34,.46),smoothstep(0.,5.,depth));
      wc*=mix(natureShade(),natureSun(),.8*sh);
      vec3 c=mix(wc,natureSky(R),.12+.66*fres);
      vec3 H=normalize(uKeyDir+V);
      c+=uLit*uGlow*(pow(max(dot(N,H),0.),420.)*2.2+pow(max(dot(N,H),0.),60.)*.05)*sh;
      float fn=texture2D(uNatureNoise,q*.22+uTime*.025).g;
      float foam=1.-smoothstep(.12,.5,depth+(fn-.5)*.35);
      foam=max(foam,(1.-smoothstep(0.,.08,abs(fract(depth*.9-uTime*.18+fn*.4)-.5)-.38))*(1.-smoothstep(.4,1.4,depth))*.6);
      c=mix(c,mix(natureShade(),natureSun(),.85*sh)*.98,foam*.85);
      float alpha=max(clamp(smoothstep(-.05,.9,depth)*.86+.14*fres,0.,1.),foam*.9);
      gl_FragColor=vec4(clamp(natureAtmos(c,vW),0.,1.),alpha);
    }`
  );
  const geo = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const m = new Mesh(geo, mat2);
  m.scale.set(4e4, 1, 4e4);
  m.position.y = CFG.seaLevel;
  m.frustumCulled = false;
  m.renderOrder = 1;
  m.userData.follow = false;
  return m;
}
function makeRivers() {
  const group = new Group(), mists = [], ribbons = [];
  const addRibbon=(run,width,mat)=>{const mesh=ribbon(run,width,mat);ribbons.push(mesh.geometry);group.add(mesh);};
  const ribbonMat = waterMaterial(
    /* glsl */
    `
    ${WATER_COMMON}
    ${GLSL_NATURE_FIELD}
    ${GLSL_NATURE_LIGHT}
    varying vec3 vW;
    void main(){
      float depth=vW.y-terrainH(vW.xz);
      if(depth<-0.02) discard;
      vec3 V=normalize(cameraPosition-vW);vec2 q=vW.xz;
      float r1=texture2D(uNatureNoise,q*.16+vec2(uTime*.03,uTime*.012)).r,r2=texture2D(uNatureNoise,q*.36-vec2(uTime*.022,-uTime*.037)).r,r3=texture2D(uNatureNoise,q*.9+vec2(uTime*.07,uTime*.055)).r;
      vec3 N=normalize(vec3((r1-.5)*.26+(r2-.5)*.16+(r3-.5)*.10,1.,(r2-r1)*.22+(r3-.5)*.10)),R=reflect(-V,N);R.y=abs(R.y);
      float fres=.02+.98*pow(1.-max(dot(N,V),0.),5.),sh=sunVis(q);
      vec3 col=mix(vec3(.36,.74,.70),vec3(.05,.33,.42),smoothstep(0.,2.3,depth))*mix(uAmbient,uLit,.75*sh);
      col=mix(col,natureSky(R),.08+min(fres*.8,.62));
      col+=uLit*uGlow*(pow(max(dot(R,uKeyDir),0.),400.)*2.2+pow(max(dot(R,uKeyDir),0.),60.)*.05)*sh;
      float n1=texture2D(uNoise,vW.xz*.05+vec2(uTime*.04,0.)).g;
      float foam=1.-smoothstep(0.,.32+n1*.28,depth);
      col=mix(col,mix(uAmbient,uLit,.7)*.95,foam*.6);
      float a=clamp(smoothstep(0.,.28,depth)*.86+foam*.2,0.,.94);
      col=natureAtmos(col,vW);
      gl_FragColor=vec4(clamp(col,0.,1.),a);
    }`
  );
  const fallMat = waterMaterial(
    /* glsl */
    `
    ${GLSL_ATMOS}
    ${GLSL_NATURE_FIELD}
    ${GLSL_NATURE_LIGHT}
    uniform sampler2D uStroke;
    varying vec3 vW; varying vec2 vUv;
    void main(){
      float s1=texture2D(uStroke,vec2(vUv.x*1.3,vUv.y*.9-uTime*1.25)).r;
      float s2=texture2D(uNoise,vec2(vUv.x*1.8,vUv.y*.5-uTime*.8)).g;
      float s3=texture2D(uNoise,vec2(vUv.x*4.,vUv.y*1.6-uTime*1.9)).b;
      float streak=s1*.5+s2*.3+s3*.2;
      vec3 col=mix(vec3(.50,.78,.86),vec3(.97,.99,1.),smoothstep(.38,.72,streak))*mix(uAmbient,uLit,.75);
      float edge=smoothstep(0.,.18,vUv.x)*smoothstep(1.,.82,vUv.x);
      col=natureAtmos(col,vW);
      gl_FragColor=vec4(clamp(col,0.,1.),edge*(.72+.28*s2));
    }`
  );
  const steep = (p, q) => (p[2] - q[2]) / Math.max(Math.hypot(q[0] - p[0], q[1] - p[1]), 0.1) > 0.25;
  for (const r of World.rivers) {
    const pts = r.pts;
    let run = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      if (!steep(pts[i], pts[i + 1])) {
        run.push(pts[i + 1]);
        continue;
      }
      let j = i;
      while (j < pts.length - 1 && steep(pts[j], pts[j + 1])) j++;
      if (run.length > 1) addRibbon(run, r.width, ribbonMat);
      group.add(fallSheet(pts[i], pts[j], r.width, fallMat));
      mists.push(...fallMist(pts[j], r.width, group));
      run = [pts[j]];
      i = j - 1;
    }
    if (run.length > 1) addRibbon(run, r.width, ribbonMat);
  }
  group.userData.waterSurfaceAt=createRiverWaterSampler(ribbons);
  group.userData.update = (t) => {
    for (const s of mists) {
      const k = (Math.sin(t * s.userData.f + s.userData.ph) + 1) * 0.5;
      s.material.opacity = 0.18 + 0.22 * k;
      const sc = s.userData.base * (0.85 + 0.3 * k);
      s.scale.set(sc, sc, 1);
    }
  };
  return group;
}
// Sample rendered ribbon triangles. Waterfall sheets are not swim surfaces.
function createRiverWaterSampler(geometries){
  const cellSize=24,cells=new Map(),key=(x,z)=>x+":"+z;
  for(const geometry of geometries){
    const p=geometry.getAttribute("position").array,idx=geometry.index.array;
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3;
      const ax=p[a],az=p[a+2],bx=p[b],bz=p[b+2],cx=p[c],cz=p[c+2];
      const det=(bx-ax)*(cz-az)-(bz-az)*(cx-ax);
      if(Math.abs(det)<1e-8)continue;
      const t=[ax,az,p[a+1],bx-ax,bz-az,p[b+1]-p[a+1],cx-ax,cz-az,p[c+1]-p[a+1],1/det];
      for(let x=Math.floor(Math.min(ax,bx,cx)/cellSize);x<=Math.floor(Math.max(ax,bx,cx)/cellSize);x++){
        for(let z=Math.floor(Math.min(az,bz,cz)/cellSize);z<=Math.floor(Math.max(az,bz,cz)/cellSize);z++){
          const k=key(x,z);let list=cells.get(k);if(!list)cells.set(k,list=[]);list.push(t);
        }
      }
    }
  }
  let lastX=NaN,lastZ=NaN,lastY=null;
  return (x,z)=>{
    if(x===lastX&&z===lastZ)return lastY;
    let y=null;
    for(const [ax,az,ay,bx,bz,by,cx,cz,cy,inv] of cells.get(key(Math.floor(x/cellSize),Math.floor(z/cellSize)))??[]){
      const dx=x-ax,dz=z-az,u=(dx*cz-dz*cx)*inv,v=(bx*dz-bz*dx)*inv;
      if(u>=-1e-7&&v>=-1e-7&&u+v<=1+1e-7){
        const height=ay+u*by+v*cy;
        y=y===null?height:Math.max(y,height);
      }
    }
    lastX=x;lastZ=z;lastY=y;return y;
  };
}
function ribbon(run, width, mat2) {
  const across = 8, pos = [], idx = [], lim = CFG.half - 40;
  const rows = run.filter((p) => Math.abs(p[0]) < lim && Math.abs(p[1]) < lim);
  for (let r = 0; r < rows.length; r++) {
    const a = rows[Math.max(0, r - 1)], b = rows[Math.min(rows.length - 1, r + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1];
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    const hw = width * 1.9;
    for (let c = 0; c <= across; c++) {
      const u = (c / across - 0.5) * 2 * hw;
      pos.push(rows[r][0] - tz * u, rows[r][2], rows[r][1] + tx * u);
    }
  }
  const W = across + 1;
  for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < across; c++) {
    const a = r * W + c, b = a + W;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const m = new Mesh(geo, mat2);
  m.renderOrder = 2;
  return m;
}
function fallSheet(p, q, width, mat2) {
  const steps = 16, across = 4, pos = [], uv = [], idx = [];
  let tx = q[0] - p[0], tz = q[1] - p[1];
  const tl = Math.hypot(tx, tz) || 1;
  tx /= tl;
  tz /= tl;
  const hw = width * 0.85, H = p[2] - q[2];
  for (let s = 0; s <= steps; s++) {
    const t = s / steps, e = t * t * 0.35 + t * 0.65;
    const x = p[0] + (q[0] - p[0]) * e, z = p[1] + (q[1] - p[1]) * e, y = p[2] - H * t;
    const w = hw * (1 + t * 0.35);
    for (let c = 0; c <= across; c++) {
      const u = (c / across - 0.5) * 2 * w;
      pos.push(x - tz * u, y, z + tx * u);
      uv.push(c / across, t * H / 14);
    }
  }
  const W = across + 1;
  for (let s = 0; s < steps; s++) for (let c = 0; c < across; c++) {
    const a = s * W + c, b = a + W;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const m = new Mesh(geo, mat2);
  m.renderOrder = 3;
  return m;
}
var mistTex = null;
function fallMist(q, width, group) {
  mistTex ?? (mistTex = makeSoftSpriteTexture());
  const out2 = [];
  for (let k = 0; k < 7; k++) {
    const mat2 = new SpriteMaterial({ map: mistTex, transparent: true, depthWrite: false, opacity: 0.3, color: 15924223 });
    const s = new Sprite(mat2);
    const a = k / 7 * Math.PI * 2;
    s.position.set(q[0] + Math.cos(a) * width * 0.9, q[2] + 2 + k % 3 * 2.5, q[1] + Math.sin(a) * width * 0.9);
    s.userData = { base: width * (1.6 + k % 3 * 0.5), f: 0.6 + k * 0.13, ph: k };
    s.renderOrder = 4;
    group.add(s);
    out2.push(s);
  }
  return out2;
}

var LEAF_CELL = { broad: [0, 0.5], needle: [0.5, 0.5], blossom: [0, 0], small: [0.5, 0] };
function leafShape(g, x, y, len, wid, ang, lum) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  const gr = g.createLinearGradient(0, -wid, 0, wid);
  gr.addColorStop(0, `rgb(${lum},${lum},${lum})`);
  gr.addColorStop(1, `rgb(${lum * 0.72 | 0},${lum * 0.72 | 0},${lum * 0.72 | 0})`);
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.45, -wid, len, 0);
  g.quadraticCurveTo(len * 0.45, wid, 0, 0);
  g.fill();
  g.restore();
}
function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")];
}
function makeLeafAtlas() {
  const S2 = 512, C2 = 256;
  const [cv, g] = canvas(S2, S2);
  const [pv, pg] = canvas(S2, S2);
  const r = mulberry32(5);
  const cell = (u0, v0) => [u0 * S2, (1 - v0 - 0.5) * S2];
  {
    const [ox, oy] = cell(...LEAF_CELL.broad);
    for (let k = 0; k < 95; k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 96, x = ox + C2 / 2 + Math.cos(a) * d, y = oy + C2 / 2 + Math.sin(a) * d;
      leafShape(g, x, y, 20 + r() * 18, 7 + r() * 6, a + (r() - 0.5) * 1.4, 150 + r() * 105 | 0);
    }
  }
  {
    const [ox, oy] = cell(...LEAF_CELL.small);
    for (let k = 0; k < 170; k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 100, x = ox + C2 / 2 + Math.cos(a) * d, y = oy + C2 / 2 + Math.sin(a) * d;
      leafShape(g, x, y, 13 + r() * 10, 5 + r() * 3, a + (r() - 0.5) * 1.6, 140 + r() * 115 | 0);
    }
  }
  {
    const [ox, oy] = cell(...LEAF_CELL.needle);
    g.lineCap = "round";
    for (let k = 0; k < 520; k++) {
      const t = r(), y = oy + C2 * (1 - t) - 4, half = (1 - t * 0.85) * 104, side = r() < 0.5 ? -1 : 1;
      const x0 = ox + C2 / 2 + (r() - 0.5) * 8, len = 16 + r() * half * 0.9;
      const lum = 120 + r() * 120 | 0;
      g.strokeStyle = `rgb(${lum},${lum},${lum})`;
      g.lineWidth = 2 + r() * 2.5;
      g.beginPath();
      g.moveTo(x0, y);
      g.lineTo(x0 + side * len, y - len * (0.25 + r() * 0.3));
      g.stroke();
    }
  }
  {
    const [ox, oy] = cell(...LEAF_CELL.blossom);
    for (let k = 0; k < 30; k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 96;
      leafShape(g, ox + C2 / 2 + Math.cos(a) * d, oy + C2 / 2 + Math.sin(a) * d, 18 + r() * 10, 6 + r() * 4, a, 110 + r() * 60 | 0);
    }
    for (let k = 0; k < 120; k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 100, x = ox + C2 / 2 + Math.cos(a) * d, y = oy + C2 / 2 + Math.sin(a) * d;
      const pr = 5 + r() * 5, lum = 200 + r() * 55 | 0, rot = r() * 6;
      for (const ctx of [g, pg]) {
        ctx.fillStyle = ctx === g ? `rgb(${lum},${lum},${lum})` : "#fff";
        for (let p = 0; p < 5; p++) {
          const pa = rot + p / 5 * Math.PI * 2;
          ctx.beginPath();
          ctx.ellipse(x + Math.cos(pa) * pr * 0.7, y + Math.sin(pa) * pr * 0.7, pr * 0.62, pr * 0.42, pa, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      g.fillStyle = "rgb(255,235,170)";
      g.beginPath();
      g.arc(x, y, pr * 0.25, 0, Math.PI * 2);
      g.fill();
    }
  }
  return toTexture(g, pg, S2, S2, true);
}
function makeGrassAtlas() {
  const W = 512, H = 256, [cv, g] = canvas(W, H), [pv, pg] = canvas(W, H), r = mulberry32(17);
  for (let cellI = 0; cellI < 2; cellI++) {
    const ox = cellI * 256;
    for (let k = 0; k < 26; k++) {
      const x = ox + 20 + r() * 216, h = (0.45 + r() * 0.55) * (H - 12), bend = (r() - 0.5) * 70, w = 5 + r() * 6;
      const lum = 150 + r() * 105 | 0;
      const gr = g.createLinearGradient(0, H, 0, H - h);
      gr.addColorStop(0, `rgb(${lum * 0.55 | 0},${lum * 0.55 | 0},${lum * 0.55 | 0})`);
      gr.addColorStop(1, `rgb(${lum},${lum},${lum})`);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(x - w / 2, H);
      g.quadraticCurveTo(x - w / 2 + bend * 0.4, H - h * 0.55, x + bend, H - h);
      g.quadraticCurveTo(x + w / 2 + bend * 0.4, H - h * 0.55, x + w / 2, H);
      g.closePath();
      g.fill();
      if (cellI === 1 && k % 4 === 0) {
        const fx = x + bend, fy = H - h, pr = 7 + r() * 5;
        for (const ctx of [g, pg]) {
          ctx.fillStyle = ctx === g ? "rgb(255,255,255)" : "#fff";
          for (let p = 0; p < 5; p++) {
            const pa = p / 5 * Math.PI * 2;
            ctx.beginPath();
            ctx.ellipse(fx + Math.cos(pa) * pr * 0.6, fy + Math.sin(pa) * pr * 0.6, pr * 0.55, pr * 0.38, pa, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        g.fillStyle = "rgb(255,230,150)";
        g.beginPath();
        g.arc(fx, fy, pr * 0.28, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  return toTexture(g, pg, W, H, false);
}
function toTexture(g, pg, W, H, mip) {
  const a = g.getImageData(0, 0, W, H).data, p = pg.getImageData(0, 0, W, H).data, out2 = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const si = ((H - 1 - y) * W + x) * 4, di = (y * W + x) * 4;
    out2[di] = a[si + 3] > 8 ? a[si] : 170;
    out2[di + 1] = p[si + 3];
    out2[di + 2] = 0;
    out2[di + 3] = a[si + 3];
  }
  const t = new DataTexture(out2, W, H, RGBAFormat);
  t.magFilter = LinearFilter;
  t.minFilter = mip ? LinearMipmapLinearFilter : LinearMipmapNearestFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
var V3 = Vector3;
var UP2 = new V3(0, 1, 0);
var Mesher = class {
  constructor() {
    this.p = [];
    this.n = [];
    this.uv = [];
    this.a = [];
    this.i = [];
  }
  get count() {
    return this.p.length / 3;
  }
  v(p, n, u, v, a = [1, 0, 0]) {
    this.p.push(p.x, p.y, p.z);
    this.n.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.a.push(a[0], a[1], a[2]);
    return this.count - 1;
  }
  tri(a, b, c) {
    this.i.push(a, b, c);
  }
  geometry() {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new Float32BufferAttribute(this.uv, 2));
    g.setAttribute("aLeaf", new Float32BufferAttribute(this.a, 3));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
};
function tube(m, P2, R, sides, flare = null) {
  let nrm = Math.abs(P2[1].clone().sub(P2[0]).normalize().y) < 0.95 ? new V3(0, 1, 0) : new V3(1, 0, 0);
  const rings = [];
  let vAcc = 0;
  for (let i = 0; i < P2.length; i++) {
    const T2 = (i < P2.length - 1 ? P2[i + 1].clone().sub(P2[i]) : P2[i].clone().sub(P2[i - 1])).normalize();
    nrm.sub(T2.clone().multiplyScalar(nrm.dot(T2))).normalize();
    const bin = new V3().crossVectors(T2, nrm);
    if (i > 0) vAcc += P2[i].distanceTo(P2[i - 1]);
    const ring2 = [];
    for (let s = 0; s <= sides; s++) {
      const a = s / sides * Math.PI * 2, dir = nrm.clone().multiplyScalar(Math.cos(a)).addScaledVector(bin, Math.sin(a));
      const r = R[i] * (flare ? flare(i, a) : 1);
      ring2.push(m.v(P2[i].clone().addScaledVector(dir, r), dir, s / sides, vAcc / (R[0] * 6.283), [0.85, 0, P2[i].y]));
    }
    rings.push(ring2);
  }
  for (let i = 0; i < rings.length - 1; i++) for (let s = 0; s < sides; s++) {
    const a = rings[i][s], b = rings[i][s + 1], c = rings[i + 1][s], d = rings[i + 1][s + 1];
    m.tri(a, b, c);
    m.tri(b, d, c);
  }
}
function branchPath(r, start, dir, len, n, upBias) {
  const pts = [start.clone()], d = dir.clone().normalize(), p = start.clone();
  for (let i = 1; i < n; i++) {
    d.addScaledVector(UP2, upBias).add(new V3((r() - 0.5) * 0.25, (r() - 0.5) * 0.1, (r() - 0.5) * 0.25)).normalize();
    p.addScaledVector(d, len / (n - 1));
    pts.push(p.clone());
  }
  return pts;
}
function cardBasis(n, ang) {
  const t1 = (Math.abs(n.y) < 0.95 ? new V3(0, 1, 0) : new V3(1, 0, 0)).cross(n).normalize();
  const t2 = new V3().crossVectors(n, t1);
  const c = Math.cos(ang), s = Math.sin(ang);
  return [t1.clone().multiplyScalar(c).addScaledVector(t2, s), t2.clone().multiplyScalar(c).addScaledVector(t1, -s)];
}
function foliage(m, r, clusters, cell, cardsPer, sizeK) {
  const C2 = new V3(), mn = new V3(1e9, 1e9, 1e9), mx = new V3(-1e9, -1e9, -1e9);
  for (const c of clusters) {
    C2.add(c.c);
    mn.min(c.c.clone().subScalar(c.r));
    mx.max(c.c.clone().addScalar(c.r));
  }
  C2.divideScalar(clusters.length);
  const Rad = mx.clone().sub(mn).multiplyScalar(0.5).max(new V3(0.5, 0.5, 0.5));
  C2.copy(mn).add(mx).multiplyScalar(0.5);
  for (const cl of clusters) {
    const tone = r();
    for (let k = 0; k < cardsPer; k++) {
      const u = new V3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize();
      const pos = cl.c.clone().addScaledVector(u, cl.r * (0.3 + 0.5 * r()));
      const outward = pos.clone().sub(C2).divide(Rad).normalize();
      const n = u.clone().multiplyScalar(0.6).addScaledVector(outward, 0.8).add(new V3(0, 0.25, 0)).normalize();
      const [t1, t2] = cardBasis(n, r() * Math.PI * 2), size = cl.r * sizeK * (0.85 + r() * 0.35);
      const ids = [];
      for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = pos.clone().addScaledVector(t1, cx * size / 2).addScaledVector(t2, cy * size / 2);
        const d = p.clone().sub(C2).divide(Rad), dl = Math.min(1.2, d.length());
        const N = d.clone().normalize().multiplyScalar(0.82).addScaledVector(n, 0.18).normalize();
        const ao = Math.min(1, 0.28 + 0.72 * dl) * (0.72 + 0.28 * Math.min(1, Math.max(0, d.y * 0.5 + 0.5)));
        ids.push(m.v(p, N, cell[0] + (cx + 1) * 0.25, cell[1] + (cy + 1) * 0.25, [ao, tone, p.y]));
      }
      m.tri(ids[0], ids[1], ids[2]);
      m.tri(ids[0], ids[2], ids[3]);
    }
  }
}
function generateBroadleaf(seed, P2) {
  const r = mulberry32(seed), bark = new Mesher(), leaf = new Mesher(), H = P2.H, r0 = P2.trunkR ?? H * 0.034;
  const top = new V3((r() - 0.5) * H * 0.08, H * P2.split, (r() - 0.5) * H * 0.08);
  const ctrl = new V3((r() - 0.5) * H * 0.12, H * P2.split * 0.5, (r() - 0.5) * H * 0.12);
  const trunk = [], tr = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5, a = new V3(0, -0.5, 0).lerp(ctrl, t), b = ctrl.clone().lerp(top, t);
    trunk.push(a.lerp(b, t));
    tr.push(r0 * (1 - t * 0.35));
  }
  tube(bark, trunk, tr, P2.sides ?? 7, (i, a) => i === 0 ? 1.5 + 0.22 * Math.sin(a * 5 + seed) : i === 1 ? 1.12 : 1);
  const clusters = [];
  for (let k = 0; k < P2.limbs; k++) {
    const a = k / P2.limbs * Math.PI * 2 + r() * 0.7;
    const dir = new V3(Math.cos(a) * P2.spread, 1, Math.sin(a) * P2.spread);
    const len = H * (0.36 + r() * 0.14);
    const pts = branchPath(r, top, dir, len, 5, P2.upBias ?? 0.22);
    tube(bark, pts, pts.map((_, i) => r0 * (0.62 - i * 0.11)), 5);
    clusters.push({ c: pts[4], r: P2.rc * (1 + r() * 0.3) }, { c: pts[2].clone().add(new V3(0, P2.rc * 0.4, 0)), r: P2.rc * 0.8 });
    for (let s = 0; s < P2.sub; s++) {
      const from = pts[2 + s], sa = a + (s ? 1 : -1) * (0.8 + r() * 0.5);
      const sp = branchPath(r, from, new V3(Math.cos(sa), 0.7, Math.sin(sa)), len * 0.5, 4, 0.25);
      tube(bark, sp, sp.map((_, i) => r0 * (0.3 - i * 0.07)), 4);
      clusters.push({ c: sp[3], r: P2.rc * (0.85 + r() * 0.25) });
    }
  }
  clusters.push({ c: top.clone().add(new V3(0, H * 0.3, 0)), r: P2.rc * 1.2 });
  foliage(leaf, r, clusters, LEAF_CELL[P2.cell], P2.cards, P2.sizeK ?? 1.3);
  return finish(bark, leaf);
}
function generateConifer(seed, P2) {
  const r = mulberry32(seed), bark = new Mesher(), leaf = new Mesher(), H = P2.H, lean = new V3((r() - 0.5) * 0.4, 0, (r() - 0.5) * 0.4);
  const axis = (y) => new V3(lean.x * y / H, y, lean.z * y / H);
  const trunk = [0, 0.3, 0.6, 0.85, 1.02].map((t) => axis(-0.4 + t * (H + 0.4)));
  tube(bark, trunk, trunk.map((_, i) => H * 0.024 * (1 - i * 0.2)), 6, (i, a) => i === 0 ? 1.35 + 0.15 * Math.sin(a * 4) : 1);
  for (let L = 0; L < P2.levels; L++) {
    const t = L / (P2.levels - 1), y = H * (0.2 + 0.74 * t), R = P2.Rmax * Math.pow(1 - t, 0.85) + 0.45;
    const count = Math.max(3, P2.per - Math.floor(t * 2.5));
    for (let c = 0; c < count * 1.5; c++) {
      const inner = c >= count;
      const ang = L * 2.39996 + (inner ? (c - count + 0.5) * 2 : c) / count * Math.PI * 2 + r() * 0.35, dir = new V3(Math.cos(ang), 0, Math.sin(ang));
      const perp = new V3(-dir.z, 0, dir.x), beta = (c % 2 ? 0.55 : -0.55) + (r() - 0.5) * 0.3;
      const lat = perp.clone().multiplyScalar(Math.cos(beta)).addScaledVector(UP2, Math.sin(beta));
      const Rk = inner ? R * 0.6 : R;
      const droop = inner ? -0.25 : 0.3 + 0.25 * r(), base = axis(y + (inner ? R * 0.15 : 0)), w = Rk * 1.2, rows = [];
      for (const s of [0, 0.5, 1]) {
        const ctr = base.clone().addScaledVector(dir, Rk * s).addScaledVector(UP2, Rk * (0.18 * s - droop * s * s));
        const N = dir.clone().multiplyScalar(0.9 + 0.3 * s).addScaledVector(UP2, 0.65).normalize();
        const ao = (0.35 + 0.6 * s) * (0.72 + 0.28 * t);
        rows.push([-1, 1].map((side) => leaf.v(
          ctr.clone().addScaledVector(lat, side * w / 2),
          N,
          LEAF_CELL.needle[0] + (side + 1) * 0.25,
          LEAF_CELL.needle[1] + s * 0.5,
          [ao, r(), ctr.y]
        )));
      }
      for (let k = 0; k < 2; k++) {
        const [a, b] = rows[k], [c2, d] = rows[k + 1];
        leaf.tri(a, b, d);
        leaf.tri(a, d, c2);
      }
    }
  }
  for (let k = 0; k < 2; k++) {
    const dir = new V3(Math.cos(k * Math.PI / 2), 0, Math.sin(k * Math.PI / 2)), base = axis(H * 0.88), hgt = H * 0.2;
    const ids = [];
    for (const [sx, sy] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      ids.push(leaf.v(
        base.clone().addScaledVector(dir, sx * 0.55).addScaledVector(UP2, sy * hgt),
        new V3(dir.z, 0.6, -dir.x).normalize(),
        LEAF_CELL.needle[0] + (sx + 1) * 0.25,
        LEAF_CELL.needle[1] + sy * 0.5,
        [0.95, r(), H]
      ));
    }
    leaf.tri(ids[0], ids[1], ids[2]);
    leaf.tri(ids[0], ids[2], ids[3]);
  }
  return finish(bark, leaf);
}
function generateGreatTree(seed) {
  const r = mulberry32(seed), bark = new Mesher(), leaf = new Mesher(), H = 34, r0 = 2.9;
  const trunk = [], tr = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, tw = t * 2.4;
    trunk.push(new V3(Math.sin(tw) * 0.9 * t, -0.6 + t * H * 0.38, Math.cos(tw) * 0.6 * t - 0.6 * t));
    tr.push(r0 * (1 - t * 0.38));
  }
  tube(bark, trunk, tr, 12, (i, a) => i === 0 ? 1.7 + 0.35 * Math.max(0, Math.sin(a * 6)) : i === 1 ? 1.25 + 0.15 * Math.sin(a * 6) : 1);
  for (let k = 0; k < 7; k++) {
    const a = k / 7 * Math.PI * 2 + r() * 0.4, d = new V3(Math.cos(a), 0, Math.sin(a));
    const pts = [0, 0.33, 0.66, 1].map((t) => d.clone().multiplyScalar(r0 * 0.7 + t * (5 + r() * 2)).add(new V3(0, 1.4 - t * 2.1 - t * t * 0.4, 0)));
    tube(bark, pts, [0.95, 0.7, 0.45, 0.22], 6);
  }
  const top = trunk[trunk.length - 1], clusters = [];
  for (let k = 0; k < 7; k++) {
    const a = k / 7 * Math.PI * 2 + r() * 0.5, len = H * (0.5 + r() * 0.12);
    const pts = branchPath(r, top, new V3(Math.cos(a) * 2, 0.85, Math.sin(a) * 2), len, 6, 0.08);
    tube(bark, pts, pts.map((_, i) => r0 * (0.55 - i * 0.085)), 7);
    for (const i of [2, 3, 4, 5]) clusters.push({ c: pts[i].clone().add(new V3(0, 2.2, 0)), r: 4.2 + r() * 1.4 });
    for (let s = 0; s < 2; s++) {
      const sa = a + (s ? 0.9 : -0.9), sp = branchPath(r, pts[3], new V3(Math.cos(sa), 0.5, Math.sin(sa)), len * 0.45, 4, 0.15);
      tube(bark, sp, sp.map((_, i) => r0 * (0.24 - i * 0.05)), 5);
      clusters.push({ c: sp[3].clone().add(new V3(0, 1.5, 0)), r: 3.8 + r() * 1.2 });
    }
  }
  for (let k = 0; k < 6; k++) clusters.push({ c: top.clone().add(new V3((r() - 0.5) * 12, 8 + r() * 4, (r() - 0.5) * 12)), r: 5 + r() * 1.5 });
  foliage(leaf, r, clusters, LEAF_CELL.blossom, 15, 1.35);
  return finish(bark, leaf);
}
function finish(bark, leaf) {
  const b = bark.geometry(), l = leaf.geometry();
  const box3 = l.boundingBox.clone().union(b.boundingBox);
  return { bark: b, leaves: l, height: box3.max.y, radius: Math.max(-box3.min.x, box3.max.x, -box3.min.z, box3.max.z) };
}
var VARIANTS = [
  { kind: "broad", seed: 11, P: { H: 8.5, split: 0.4, limbs: 3, spread: 1, sub: 1, rc: 2.5, cards: 11, cell: "broad", upBias: 0.3 }, leaf: [[0.26, 0.58, 0.16], [0.46, 0.78, 0.22]] },
  { kind: "broad", seed: 23, P: { H: 10, split: 0.36, limbs: 4, spread: 1.15, sub: 1, rc: 2.6, cards: 10, cell: "small", upBias: 0.3 }, leaf: [[0.32, 0.64, 0.18], [0.56, 0.84, 0.26]] },
  { kind: "broad", seed: 37, P: { H: 7, split: 0.42, limbs: 3, spread: 0.9, sub: 1, rc: 2.2, cards: 11, cell: "broad", upBias: 0.3 }, leaf: [[0.24, 0.54, 0.18], [0.4, 0.72, 0.22]] },
  { kind: "conifer", seed: 41, P: { H: 13, Rmax: 3.6, levels: 10, per: 7 }, leaf: [[0.1, 0.42, 0.3], [0.2, 0.56, 0.32]] },
  { kind: "conifer", seed: 53, P: { H: 16, Rmax: 4, levels: 11, per: 7 }, leaf: [[0.12, 0.45, 0.3], [0.22, 0.6, 0.33]] },
  { kind: "conifer", seed: 67, P: { H: 10.5, Rmax: 3.2, levels: 9, per: 6 }, leaf: [[0.14, 0.48, 0.28], [0.26, 0.62, 0.3]] }
];
function buildVariant(V4) {
  return V4.kind === "broad" ? generateBroadleaf(V4.seed, V4.P) : generateConifer(V4.seed, V4.P);
}
var Grid2D = class {
  constructor(items, cell) {
    this.cell = cell;
    this.map = /* @__PURE__ */ new Map();
    for (const it of items) {
      const k = this.key(Math.floor(it.x / cell), Math.floor(it.z / cell));
      let b = this.map.get(k);
      if (!b) this.map.set(k, b = []);
      b.push(it);
    }
  }
  key(i, j) {
    return i * 100003 + j;
  }
  query(x, z, r, cb) {
    const c = this.cell, r2 = r * r;
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++)
      for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) {
        const b = this.map.get(this.key(i, j));
        if (!b) continue;
        for (const it of b) if ((it.x - x) ** 2 + (it.z - z) ** 2 < r2) cb(it);
      }
  }
};
var NEAR = IS_MOBILE ? 80 : 115;
var FADE = 16;
// Graphics settings never alter interaction reach, collision, or game time.
var GRAPHICS = Object.freeze({
  high: Object.freeze({dpr:CFG.dprMax, floor:IS_MOBILE ? .85 : 1, terrainSplit:.85, terrainCache:140, trees:1, grass:1, rocks:1, npcRange:105, npcDetail:1, shadowScale:1, shadowMs:IS_MOBILE ? 32 : 0}),
  medium: Object.freeze({dpr:IS_MOBILE ? 1.25 : 1.5, floor:.75, terrainSplit:.76, terrainCache:120, trees:.86, grass:.85, rocks:.88, npcRange:100, npcDetail:.86, shadowScale:.5, shadowMs:0}),
  low: Object.freeze({dpr:1, floor:.65, terrainSplit:.65, terrainCache:100, trees:.70, grass:.70, rocks:.75, npcRange:85, npcDetail:.70, shadowScale:.25, shadowMs:0})
});
function graphicsKey(value) {
  return Object.hasOwn(GRAPHICS, value) ? value : IS_MOBILE ? "medium" : "high";
}
function createAdaptiveDpr(){
  let average=1/60,elapsed=0;
  return {
    reset(){average=1/60;elapsed=0;},
    update(dt,current,floor,cap){
      average+=(dt-average)*.05;
      elapsed+=dt;
      if(elapsed<=2)return current;
      elapsed=0;
      if(average>1/40)return Math.max(Math.min(floor,cap),current-.125);
      if(average<1/56)return Math.min(cap,current+.125);
      return current;
    }
  };
}
var WIND_HEAD = (
  /* glsl */
  `
  attribute vec3 aLeaf; varying vec3 vLeaf; varying vec2 vLUv; varying vec3 vITint; uniform float uWindAmp, uFlutter;`
);
var WIND_BODY = (
  /* glsl */
  `
  vLeaf=aLeaf; vLUv=uv;
  #ifdef USE_INSTANCING_COLOR
    vITint=instanceColor;
  #else
    vITint=vec3(1.);
  #endif
  vec3 wb=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;
  #ifdef USE_INSTANCING
    wb=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
  #endif
  float hk=clamp(aLeaf.z/14.,0.,1.6); hk*=hk;
  float sw=sin(uTime*1.1+wb.x*.07+wb.z*.05)*.6+sin(uTime*2.3+wb.x*.21)*.25;
  transformed.xz+=vec2(sw,sw*.6)*uWindAmp*hk;
  transformed+=objectNormal*sin(uTime*4.7+aLeaf.y*31.+wb.x*.3)*uFlutter*hk;
`
);
var FADE_GLSL = (
  /* glsl */
  `
  if(uBakeMode<.5 && ign(gl_FragCoord.xy)<smoothstep(uFade.x,uFade.y,distance(cameraPosition.xz,vWorld.xz))) discard;`
);
function makeBarkMaterial(tint, fade = [1e6, 1e6 + 1]) {
  return makeLitMaterial({
    nature: true,
    bakeable: true,
    uniforms: { uTint: { value: new Vector3(...tint) }, uFade: { value: new Vector2(...fade) }, uWindAmp: { value: 0.12 }, uFlutter: { value: 0 } },
    vhead: WIND_HEAD,
    vbody: WIND_BODY,
    head: (
      /* glsl */
      `uniform sampler2D uStroke; uniform vec3 uTint; uniform vec2 uFade; varying vec3 vLeaf; varying vec2 vLUv; varying vec3 vITint;`
    ),
    body: (
      /* glsl */
      `
      ${FADE_GLSL}
      float st=texture2D(uStroke,vec2(vObj.x+vObj.z,vObj.y*.22)*.7).r;
      float st2=texture2D(uStroke,vLUv*vec2(1.,3.)).g;
      alb=uTint*(.70+.45*st)*(.9+.2*st2); ao=.78; eN=(st-.5)*.2;
    `
    )
  });
}
function makeLeafMaterial(leafTex, tints, { fade = [1e6, 1e6 + 1], petal = null, wind = 0.16 } = {}) {
  return makeLitMaterial({
    nature: true,
    bakeable: true,
    side: DoubleSide,
    uniforms: {
      uLeafTex: { value: leafTex },
      uTint: { value: new Vector3(...tints[0]) },
      uTint2: { value: new Vector3(...tints[1]) },
      uPetal: { value: new Vector4(...petal ?? [0, 0, 0, 0]) },
      uFade: { value: new Vector2(...fade) },
      uWindAmp: { value: wind },
      uFlutter: { value: 0.05 }
    },
    vhead: WIND_HEAD,
    vbody: WIND_BODY,
    head: (
      /* glsl */
      `uniform sampler2D uLeafTex; uniform vec3 uTint, uTint2; uniform vec4 uPetal; uniform vec2 uFade; varying vec3 vLeaf; varying vec2 vLUv; varying vec3 vITint;`
    ),
    body: (
      /* glsl */
      `
      vec4 tx=texture2D(uLeafTex,vLUv); if(tx.a<.5) discard;
      ${FADE_GLSL}
      vec3 base=mix(uTint,uTint2,vLeaf.y)*vITint;
      base=mix(base,uPetal.rgb,tx.g*uPetal.a);
      alb=base*(.6+.55*tx.r);
      ao=vLeaf.x; eN=(tx.r-.5)*.35;
      vec3 V=normalize(cameraPosition-vWorld);
      extra=alb*uGlow*vec3(1.,.9,.45)*pow(max(dot(-V,uKeyDir),0.),3.)*.5*uDay*(1.-ao*.5);
    `
    )
  });
}
function leafDepthMaterial(leafTex) {
  return new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map: leafTex, alphaTest: 0.5 });
}
var COLS = 4;
var ROWS = 2;
var CW = 256;
var CH = 384;
var YOFF = -0.4;
function bakeImpostors(renderer, parts) {
  const W = COLS * CW, H = ROWS * CH;
  const make = () => {
    const rt = new WebGLRenderTarget(W, H);
    rt.texture.generateMipmaps = true;
    rt.texture.minFilter = LinearMipmapLinearFilter;
    rt.texture.magFilter = LinearFilter;
    return rt;
  };
  const alb = make(), nrm = make(), scene = new Scene(), cam = new OrthographicCamera();
  const prevColor = renderer.getClearColor(new Color()), prevAlpha = renderer.getClearAlpha(), prevAuto = renderer.autoClear;
  const cells = [];
  renderer.autoClear = false;
  for (const [rt, mode, clear] of [[alb, 1, 7313994], [nrm, 2, 8421631]]) {
    shared.uBakeMode.value = mode;
    rt.scissorTest = false;
    rt.viewport.set(0, 0, W, H);
    renderer.setRenderTarget(rt);
    renderer.setClearColor(clear, 0);
    renderer.clear();
    parts.forEach((p, i) => {
      const cx = i % COLS, cy = Math.floor(i / COLS), fw = Math.max(2 * p.radius, (p.height - YOFF) / 1.5) * 1.06, fh = fw * 1.5;
      rt.viewport.set(cx * CW, cy * CH, CW, CH);
      rt.scissor.set(cx * CW, cy * CH, CW, CH);
      rt.scissorTest = true;
      renderer.setRenderTarget(rt);
      cam.left = -fw / 2;
      cam.right = fw / 2;
      cam.bottom = YOFF;
      cam.top = YOFF + fh;
      cam.near = 0.1;
      cam.far = 200;
      cam.position.set(0, 0, 80);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      const a = new Mesh(p.bark, p.barkMat), b = new Mesh(p.leaves, p.leafMat);
      scene.add(a, b);
      renderer.render(scene, cam);
      scene.remove(a, b);
      cells[i] = new Vector4(cx / COLS, cy / ROWS, fw, fh);
    });
  }
  shared.uBakeMode.value = 0;
  renderer.setRenderTarget(null);
  renderer.setClearColor(prevColor, prevAlpha);
  renderer.autoClear = prevAuto;
  return { alb: alb.texture, nrm: nrm.texture, cells };
}
function impostorMaterial(bake) {
  const mat2 = new ShaderMaterial({
    uniforms: {
      uAlb: { value: bake.alb },
      uNrm: { value: bake.nrm },
      uCell: { value: bake.cells },
      uCellUV: { value: new Vector2(1 / COLS, 1 / ROWS) },
      uFade: { value: new Vector2(NEAR - FADE, NEAR) }
    },
    vertexShader: (
      /* glsl */
      `
      attribute vec4 iPos; attribute vec4 iData;
      uniform vec4 uCell[${VARIANTS.length}]; uniform vec2 uCellUV;
      varying vec2 vUv; varying vec3 vW, vRight, vToCam, vBase; varying float vHue, vD;
      void main(){
        vec4 c=uCell[int(iData.x+.5)];
        vec3 toCam=cameraPosition-iPos.xyz; toCam.y=0.; vD=length(toCam); toCam/=max(vD,1e-3);
        vec3 right=vec3(toCam.z,0.,-toCam.x);
        float s=iPos.w;
        vec3 wp=iPos.xyz+right*position.x*c.z*s+vec3(0.,(position.y*c.w+${YOFF.toFixed(2)})*s,0.);
        vUv=vec2(c.x+(position.x+.5)*uCellUV.x,c.y+position.y*uCellUV.y);
        vW=wp; vRight=right; vToCam=toCam; vBase=iPos.xyz; vHue=iData.y;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`
    ),
    fragmentShader: (
      /* glsl */
      `
      ${GLSL_WORLD}
      ${GLSL_ATMOS}
      ${GLSL_NATURE_FIELD}
      ${GLSL_NATURE_LIGHT}
      ${GLSL_GRASS}
      ${GLSL_TOON}
      uniform sampler2D uAlb, uNrm, uBake; uniform vec2 uFade;
      varying vec2 vUv; varying vec3 vW, vRight, vToCam, vBase; varying float vHue, vD;
      void main(){
        vec4 a=texture2D(uAlb,vUv); if(a.a<.45) discard;
        if(ign(gl_FragCoord.xy)>smoothstep(uFade.x,uFade.y,vD)) discard;
        vec3 n=texture2D(uNrm,vUv).xyz*2.-1.;
        vec3 N=normalize(vRight*n.x+vec3(0.,1.,0.)*n.y+vToCam*n.z);
        vec3 alb=a.rgb*mix(vec3(.92,1.,.95),vec3(1.06,1.,.9),vHue);
        vec3 col=natureLight(alb,N,natureCloud(vW.xz));
        col=natureAtmos(col,vW);
        gl_FragColor=vec4(clamp(col,0.,1.),1.);
      }`
    )
  });
  return bindShared(mat2);
}
var _m2 = new Matrix4();
var _q2 = new Quaternion();
var _p2 = new Vector3();
var _s2 = new Vector3();
var _c = new Color();
var UP3 = new Vector3(0, 1, 0);
// Render-only spatial batches: preserve selection order and physics IDs.
function vegetationQuadrant(x,z,cx,cz){return Number(x>=cx)+2*Number(z>=cz);}
function refreshVegetationBounds(mesh,pad=0){
  mesh.visible=mesh.count>0;
  if(mesh.visible){mesh.computeBoundingSphere();mesh.boundingSphere.radius+=pad;}
}
// A billboard turns about Y; its full swept volume is independent of the camera.
function impostorBounds(t,cell){
  const r=cell.z*t.s*.5;
  return [t.x-r,t.y+YOFF*t.s,t.z-r,t.x+r,t.y+(YOFF+cell.w)*t.s,t.z+r];
}
var Forest = class {
  constructor(scene, renderer, trees, leafTex) {
    this.trees = trees;
    this.grid = new Grid2D(trees, 64);
    const fade = [NEAR - FADE, NEAR];
    const barkTint = { broad: [0.46, 0.37, 0.31], conifer: [0.4, 0.32, 0.28] };
    this.parts = VARIANTS.map((V4) => {
      const g = buildVariant(V4);
      return { ...g, barkMat: makeBarkMaterial(barkTint[V4.kind], fade), leafMat: makeLeafMaterial(leafTex, V4.leaf, { fade, wind: V4.kind === "conifer" ? 0.1 : 0.16 }) };
    });
    this.bake = bakeImpostors(renderer, this.parts);
    const cap = IS_MOBILE ? 160 : 300, depth = leafDepthMaterial(leafTex);
    this.near = this.parts.map((p) => ({
      cap,slots:Array.from({length:4},()=>{
        const bark=new InstancedMesh(p.bark,p.barkMat,cap),leaves=new InstancedMesh(p.leaves,p.leafMat,cap);
        for(const m of [bark,leaves]){
          m.castShadow=m.receiveShadow=true;m.count=0;m.visible=false;
          scene.add(m);
        }
        leaves.customDepthMaterial=depth;
        leaves.setColorAt(0,_c.setRGB(1,1,1));
        return {bark,leaves};
      })
    }));
    const quad=new PlaneGeometry(1,1).translate(0,.5,0);
    this.impostorMat=impostorMaterial(this.bake);
    this.impostors=[];
    const chunks=new Map();
    for(const t of trees){
      const key=Math.floor(t.x/128)+":"+Math.floor(t.z/128);
      if(!chunks.has(key))chunks.set(key,[]);
      chunks.get(key).push(t);
    }
    for(const list of chunks.values()){
      const geo=new InstancedBufferGeometry().copy(quad);
      geo.instanceCount=list.length;
      const iPos=new Float32Array(list.length*4),iData=new Float32Array(list.length*4);
      const bounds=new Box3(),lo=new Vector3(),hi=new Vector3();
      list.forEach((t,i)=>{
        iPos.set([t.x,t.y,t.z,t.s],i*4);iData.set([t.v,t.hue,0,0],i*4);
        const b=impostorBounds(t,this.bake.cells[t.v]);
        bounds.expandByPoint(lo.set(b[0],b[1],b[2]));bounds.expandByPoint(hi.set(b[3],b[4],b[5]));
      });
      geo.setAttribute("iPos",new InstancedBufferAttribute(iPos,4));
      geo.setAttribute("iData",new InstancedBufferAttribute(iData,4));
      geo.boundingBox=bounds;geo.boundingSphere=bounds.getBoundingSphere(new Sphere());
      geo.boundingSphere.radius+=.1; // Float32 instance rounding.
      const mesh=new Mesh(geo,this.impostorMat);
      mesh.matrixAutoUpdate=false;
      scene.add(mesh);this.impostors.push(mesh);
    }
    quad.dispose();
    this.last = [Infinity, Infinity];
    this.nearRange = NEAR;
  }
  setQuality(q) {
    this.nearRange = NEAR * q.trees;
    const fade = [this.nearRange - FADE, this.nearRange];
    for (const p of this.parts) {
      p.barkMat.uniforms.uFade.value.set(...fade);
      p.leafMat.uniforms.uFade.value.set(...fade);
    }
    this.impostorMat.uniforms.uFade.value.set(...fade);
    this.last = [Infinity, Infinity];
  }
  update(cam) {
    if (Math.hypot(cam.x - this.last[0], cam.z - this.last[1]) < 10) return;
    this.last = [cam.x, cam.z];
    const totals=this.near.map(()=>0);
    for(const n of this.near)for(const slot of n.slots)slot.bark.count=slot.leaves.count=0;
    this.grid.query(cam.x,cam.z,this.nearRange+12,(t)=>{
      const n=this.near[t.v];
      if(totals[t.v]>=n.cap)return;
      totals[t.v]++;
      const slot=n.slots[vegetationQuadrant(t.x,t.z,cam.x,cam.z)],i=slot.bark.count++;
      slot.leaves.count++;
      _q2.setFromAxisAngle(UP3,t.rot);
      _m2.compose(_p2.set(t.x,t.y,t.z),_q2,_s2.set(t.s,t.s,t.s));
      slot.bark.setMatrixAt(i,_m2);slot.leaves.setMatrixAt(i,_m2);
      const k=.92+t.hue*.14;
      slot.leaves.setColorAt(i,_c.setRGB(k*(.97+t.hue*.05),k,k*(1.03-t.hue*.08)));
    });
    for(const n of this.near)for(const slot of n.slots){
      // Wind deforms the visible mesh after the CPU bounds are calculated.
      for(const m of [slot.bark,slot.leaves]){
        refreshVegetationBounds(m,2);
        if(m.visible)m.instanceMatrix.needsUpdate=true;
      }
      if(slot.leaves.visible&&slot.leaves.instanceColor)slot.leaves.instanceColor.needsUpdate=true;
    }
  }
  get nearCount(){
    return this.near.reduce((a,n)=>a+n.slots.reduce((b,slot)=>b+slot.bark.count,0),0);
  }
};
function buildGreatTree(L, leafTex) {
  const group = new Group(), g = generateGreatTree(2026), y = meta.greatTree.y;
  const bark = new Mesh(g.bark, makeBarkMaterial([0.62, 0.52, 0.46]));
  bark.material.uniforms.uWindAmp.value = 0.03;
  const leaves = new Mesh(g.leaves, makeLeafMaterial(leafTex, [[1, 0.74, 0.82], [0.96, 0.6, 0.74]], { petal: [1, 0.86, 0.93, 0.55], wind: 0.05 }));
  leaves.customDepthMaterial = leafDepthMaterial(leafTex);
  for (const m of [bark, leaves]) {
    m.position.set(L.x, y, L.z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }
  const N = 320, pos = new Float32Array(N * 3), seed = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 34;
    pos.set([L.x + Math.cos(a) * r, y, L.z + Math.sin(a) * r], i * 3);
    seed.set([Math.random() * 32 + 2, Math.random() * 6.28, 0.5 + Math.random(), Math.random()], i * 4);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(pos, 3));
  geo.setAttribute("aSeed", new BufferAttribute(seed, 4));
  const mat2 = bindShared(new ShaderMaterial({
    uniforms: { uScale: { value: 600 } },
    vertexShader: (
      /* glsl */
      `
      attribute vec4 aSeed; uniform float uTime, uScale; varying float vA; varying vec3 vW;
      void main(){
        float t=uTime*.55*aSeed.z+aSeed.w*30.;
        float h=mod(aSeed.x-t*1.4,34.);
        vec3 p=position+vec3(sin(t*.9+aSeed.y)*2.5,h,cos(t*.7+aSeed.y)*1.8);
        vW=p; vA=smoothstep(0.,2.,h)*smoothstep(34.,27.,h);
        vec4 mv=viewMatrix*vec4(p,1.);
        gl_PointSize=uScale*.16/max(-mv.z,.1);
        gl_Position=projectionMatrix*mv;
      }`
    ),
    fragmentShader: (
      /* glsl */
      `
      ${GLSL_ATMOS}
      varying float vA; varying vec3 vW;
      void main(){
        vec2 q=gl_PointCoord*2.-1.; float d=dot(q*vec2(1.,1.7),q*vec2(1.,1.7)); if(d>1.) discard;
        vec3 c=applyAtmos(vec3(1.,.80,.90)*(1.-d*.2),vW);
        gl_FragColor=vec4(c,vA*.9);
      }`
    ),
    transparent: true,
    depthWrite: false
  }));
  const petals = new Points(geo, mat2);
  petals.frustumCulled = false;
  group.add(petals);
  group.userData.setViewport = (h, proj11) => {
    mat2.uniforms.uScale.value = h * proj11 * 0.5;
  };
  return group;
}

// Static world-space vegetation coverage fields. Radial falloff changes
// patch occupancy, not blade height/density inside surviving patches.
// Overlapping fields intersect; outside every field coverage is 1.
function worldDensityFieldUniforms(fields=[]){
 const zones=[],profiles=[];
 for(const f of fields){
  const [x,z]=f.center??[];
  const inner=f.innerRadius,outer=f.outerRadius,size=f.patchSize,threshold=f.threshold;
  if(![x,z,inner,outer,size,threshold].every(Number.isFinite)||inner<0||outer<=inner||size<=0||threshold<0||threshold>1)throw Error('Invalid world density field');
  zones.push(new Vector4(x,z,inner,outer));
  profiles.push(new Vector2(1/(8*size),threshold));
 }
 return {zones,profiles};
}
function worldDensityFieldGLSL(count){
 if(!count)return 'float worldDensityCoverage(vec2 p){return 1.;}';
 return `
 uniform vec4 uDensityZones[${count}];
 uniform vec2 uDensityProfiles[${count}];
 float worldDensityCoverage(vec2 p){
  float coverage=1.;
  for(int i=0;i<${count};i++){
   vec4 zone=uDensityZones[i];vec2 profile=uDensityProfiles[i];
   float d=length(p-zone.xy);
   if(d>=zone.w)continue;
   float influence=1.-smoothstep(zone.z,zone.w,d);
   float cutoff=mix(-.06,profile.y,influence);
   vec2 q=(p-zone.xy)*profile.x;
   float noise=.78*textureLod(uNatureNoise,q+vec2(.17,.43),0.).r
              +.22*textureLod(uNatureNoise,q*.371+vec2(.69,.11),0.).g;
   coverage=min(coverage,smoothstep(cutoff-.035,cutoff+.035,noise));
  }
  return coverage;
 }`;
}
function grassMaterial(tile,flower=false,fields=[]){
 const {zones,profiles}=worldDensityFieldUniforms(fields);
 const mat=new ShaderMaterial({
  lights:true,side:DoubleSide,
  uniforms:UniformsUtils.merge([UniformsLib.lights,{uTile:{value:tile},uGrassCenter:{value:new Vector2()},uPlayer:{value:new Vector3(0,-1e4,0)},...(zones.length?{uDensityZones:{value:zones},uDensityProfiles:{value:profiles}}:{})}]),
  vertexShader:`
  #include <common>
  #include <shadowmap_pars_vertex>
  ${GLSL_WORLD}
  uniform float uTime,uTile;uniform vec2 uGrassCenter;uniform vec3 uPlayer;uniform sampler2D uHeight,uMask;
  ${GLSL_NATURE_FIELD}
  ${worldDensityFieldGLSL(zones.length)}
  attribute vec4 aInst;attribute float aRole;
  varying vec3 vWP,vN,vCol;varying vec2 vXZ;varying float vT;
  // Windfield meadow wind: two travelling breezes plus a soft push around the player.
  vec2 meadowBend(vec2 xz){
   float breeze=.42+.35*sin(dot(xz,vec2(1.6,.67))-uTime*2.25)+.2*sin(xz.x*2.8+xz.y*2.4-uTime*3.4);
   vec2 r=xz-uPlayer.xz;
   return (vec2(breeze,.24*sin(uTime+xz.x))+r*4.8*exp(-dot(r,r)*5.))*.42;
  }
  uniform sampler2D uPaving;uniform vec3 uPavingArea;
  void main(){
   vec2 c=uGrassCenter;
   vec2 xz=c+mod(aInst.xy-c+.5*uTile,uTile)-.5*uTile;
   float zoneCoverage=worldDensityCoverage(xz);
   if(zoneCoverage<=0.||aInst.w>zoneCoverage){gl_Position=vec4(2.,2.,2.,1.);return;}
   float hg=textureLod(uHeight,gridUV(xz),0.).r;
   float dist=length(vec3(xz.x,hg,xz.y)-cameraPosition);
   if(dist>=uNatureFade.y||inWorld(xz)<.5){gl_Position=vec4(2.,2.,2.,1.);return;}
   vec4 m=textureLod(uMask,gridUV(xz),0.);
   float cover=(1.-clamp(max(max(m.r*1.5,m.g*1.4),m.a*1.1),0.,1.))*smoothstep(.5,1.4,hg);
   vec2 road=(xz-uPavingArea.xy)*uPavingArea.z;
   if(max(abs(road.x),abs(road.y))<.498)cover*=1.-smoothstep(.15,.6,textureLod(uPaving,vec2(road.x,-road.y)+.5,0.).r);
   if(aInst.z>cover){gl_Position=vec4(2.,2.,2.,1.);return;}
   float hx0=textureLod(uHeight,gridUV(xz-vec2(W_CELL,0.)),0.).r,hx1=textureLod(uHeight,gridUV(xz+vec2(W_CELL,0.)),0.).r;
   float hz0=textureLod(uHeight,gridUV(xz-vec2(0.,W_CELL)),0.).r,hz1=textureLod(uHeight,gridUV(xz+vec2(0.,W_CELL)),0.).r;
   vec3 N=normalize(vec3(hx0-hx1,2.*W_CELL,hz0-hz1));
   float density=cover*smoothstep(.64,.76,N.y);
   float fadeH=1.-smoothstep(uNatureFade.x*.3,uNatureFade.y,dist);
   float keep=step(aInst.z,density*mix(1.,.4,smoothstep(uNatureFade.x,uNatureFade.y,dist)));
   vec3 p=vec3(xz.x,hg,xz.y);
   float t=position.y;
   ${flower ? `
   keep=step(aInst.z,meadowFlowers(xz)*density)*(1.-smoothstep(uNatureFade.y*.9,uNatureFade.y,dist));
   if(keep<=.001){gl_Position=vec4(2.,2.,2.,1.);return;}
   // Meadow flower: stem plus a tilted 5-petal disc with a gold centre.
   float soil=meadowSoil(xz),r1=fract(aInst.z*37.3+aInst.w*3.7),r2=aInst.w;
   float R1=fract(r1*7.3+r2*3.1),h=(.14+.27*fract(r2*53.1))*(.7+.53*soil),sh=(h+.07+.12*r2)*keep;
   float radius=(.099+.132*R1)*.47*keep;
   float turn=fract(r1*17.3+r2*5.1)*6.2831853,tilt=(fract(r2*23.7)-.5)*.74,uu=.08*fract(r1*11.7);
   vec3 petal=meadowPetal(xz,fract(r1*5.9),fract(r2*31.1));
   float lift=0.;
   if(aRole<1.5){
    p.x+=position.x*.011+aRole*uu;lift=aRole*sh;
    vCol=aRole<.5?vec3(.295,.52,.221):vec3(.514,.678,.286);
   }else{
    float c=cos(turn),sn=sin(turn);vec2 q=vec2(c*position.x-sn*position.z,sn*position.x+c*position.z)*radius;
    p.x+=uu+q.x;p.z+=q.y;lift=sh+radius*position.y+tilt*q.y+(dot(position,position)<1e-6?.013:0.);
    vCol=aRole<2.5?vec3(1.,.675,.094):petal*(aRole<3.5?.9:1.1);
   }
   p.y+=lift;
   float bw=aRole<.5?0.:sh;
   p.y-=bw*(1.-smoothstep(.5,1.9,dist));if(dist<.7){gl_Position=vec4(2.,2.,2.,1.);return;}
   p.xz+=meadowBend(xz)*bw;
   vec2 pr=xz-uPlayer.xz;p.y-=bw*.32*exp(-dot(pr,pr)*6.);
   t=aRole<.5?0.:1.;
   ` : `
   if(keep<.5||fadeH<=.001){gl_Position=vec4(2.,2.,2.,1.);return;}
   // Meadow tuft: three single-triangle blades. Template x=-1/+1 base, 0 tip; y=t; z=blade index.
   float soil=meadowSoil(xz),slope=sqrt(max(1./(N.y*N.y)-1.,0.));
   float h=(.14+.27*aInst.w)*(.7+.53*soil)*(1.-.4*smoothstep(.8,1.5,slope))*keep*smoothstep(0.,.3,density)*smoothstep(0.,.12,fadeH);
   float j=position.z-1.,bi=position.z;
   float rA=fract(aInst.w*13.7+aInst.z*7.1),rB=fract(aInst.w*29.3+bi*.37),rC=fract(aInst.z*41.9+bi*.61),rD=fract(aInst.z*17.3+bi*.29);
   float ang=rA*6.2831853;
   vec2 fd=vec2(cos(ang),sin(ang)),tc=normalize(cameraPosition.xz-xz+vec2(1e-3));
   fd=normalize(mix(fd,tc,.72)+vec2(1e-4));vec2 rt=vec2(-fd.y,fd.x);
   float sh=h*(.53+.58*rB),ww=.014+.026*rC,lean=.12*sin(xz.x*2.+xz.y)+.06;
   if(t<.5){p.xz+=rt*(j*.06+position.x*ww)+fd*step(0.,position.x)*.015;p.y-=.035;}
   else{
    p.xz+=rt*(j*.06+sh*(lean+.48*j))+fd*.11*rD;p.y+=sh;
    p.xz+=meadowBend(xz)*sh;
    vec2 pr=xz-uPlayer.xz;p.y-=sh*.32*exp(-dot(pr,pr)*6.);
    p.y-=sh*(1.-smoothstep(.36,1.6,dist));
   }
   vec3 tip=soil>.63?vec3(.835,.914,.455):soil>.43?vec3(.718,.898,.439):vec3(.522,.871,.439);
   vCol=t<.5?vec3(.295,.52,.221):tip*(.82+.29*rB);
   `}
   vWP=p;vXZ=xz;vN=N;vT=t;
   vec4 worldPosition=vec4(xz.x,hg+.25,xz.y,1.);
   vec3 transformedNormal=(viewMatrix*vec4(N,0.)).xyz;
   #include <shadowmap_vertex>
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  fragmentShader:`
  #include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  ${GLSL_WORLD}
  ${GLSL_ATMOS}
  ${GLSL_NATURE_FIELD}
  ${GLSL_NATURE_LIGHT}
  varying vec3 vWP,vN,vCol;varying vec2 vXZ;varying float vT;
  void main(){
   float sh=getShadowMask()*natureCloud(vWP.xz);
   ${flower ? `
   vec3 c=natureLight(vCol,normalize(vN),.09+.91*sh);
   ` : `
   float t=clamp(vT,0.,1.);
   vec3 c=natureLight(vCol,normalize(vN),sh);
   `}
   gl_FragColor=vec4(clamp(natureAtmos(c,vWP),0.,1.),1.);
  }`
 });
 return bindShared(mat);
}
// The reference's own density, 62 tufts and up to 14 flowers per square metre,
// around the player; the ground and specks carry on beyond.
var NATURE_GRASS_PRESETS=Object.freeze([
 {tile:34,count:42000,fade:[9,17],flowers:9000}, // low setting on a phone
 {tile:40,count:99500,fade:[11,20],flowers:22900},
 {tile:46,count:131600,fade:[13,23],flowers:30200},
 {tile:64,count:254700,fade:[19,32],flowers:58500}
]);
// A seed cell can cross the camera-relative torus seam. Return both wrapped
// intervals rather than culling the part that moved to the opposite edge.
function grassWrappedSpans(lo,hi,center,tile){
  lo-=.02;hi+=.02; // conservative Float32/mod rounding at boundaries
  const half=tile*.5,cut=center-half;
  const a=Math.floor((lo-cut)/tile),b=Math.floor((hi-cut)/tile);
  if(a===b)return [[lo-a*tile,hi-a*tile]];
  if(b===a+1)return [[lo-a*tile,cut+tile],[cut,hi-b*tile]];
  return [[cut,cut+tile]];
}
function grassSeedBuckets(tile,count,rand,divisions=5){
  const buckets=Array.from({length:divisions*divisions},()=>[]);
  // Exactly the original RNG stream, with the original Float32 seed values.
  for(let i=0;i<count;i++){
    const x=Math.fround((rand()-.5)*tile),z=Math.fround((rand()-.5)*tile),
      a=Math.fround(rand()),b=Math.fround(rand());
    const ix=Math.max(0,Math.min(divisions-1,Math.floor((x/tile+.5)*divisions)));
    const iz=Math.max(0,Math.min(divisions-1,Math.floor((z/tile+.5)*divisions)));
    buckets[iz*divisions+ix].push(x,z,a,b);
  }
  return buckets.filter(a=>a.length).map(a=>{
    let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
    for(let i=0;i<a.length;i+=4){x0=Math.min(x0,a[i]);x1=Math.max(x1,a[i]);z0=Math.min(z0,a[i+1]);z1=Math.max(z1,a[i+1]);}
    return {data:new Float32Array(a),x0,x1,z0,z1};
  });
}
var Grass=class{
 constructor(scene,fields=[]){
  this.densityFields=fields;
  this.scene=scene;this.meshes=[];this.materials=[];this.preset=null;this.forward=new Vector3();
  this.frustum=new Frustum();this.viewProjection=new Matrix4();this.bounds=new Box3();
  this.setQuality(GRAPHICS[IS_MOBILE?"medium":"high"]);
 }
 setQuality(q){
  const index=(IS_MOBILE?0:1)+(q.grass>=1?2:q.grass>=.85?1:0);
  const preset=NATURE_GRASS_PRESETS[index];if(this.preset===preset)return;
  for(const m of this.meshes){this.scene.remove(m);m.geometry.dispose();}
  for(const material of this.materials)material.dispose();
  this.meshes=[];this.materials=[];this.preset=preset;shared.uNatureFade.value.set(...preset.fade);
  for(const flower of [false,true]){
   const tile=preset.tile,count=flower?preset.flowers:preset.count;
   const P=[],R=[];
   if(flower){
    // Meadow flower template (non-indexed): stem, then per petal a gold inner triangle and a two-tone petal.
    P.push(-1,0,0,1,0,0,0,0,0);R.push(0,0,1);
    const ring=(a,f,lift)=>[f*Math.cos(a),f*lift,f*Math.sin(a)];
    for(let k=0;k<5;k++){
     const a=k*Math.PI*2/5,b=a+Math.PI*2/5,l=ring(a,.33,.14),mm=ring(b,.33,.14),e=ring(a+.12,1,.28),q=ring(b-.12,1,.28);
     P.push(0,0,0,...l,...mm);R.push(2,2,2);
     P.push(...l,...e,...q,...q,...mm,...l);R.push(3,4,4,4,3,3);
    }
   }else for(let j=0;j<3;j++){P.push(-1,0,j,1,0,j,0,1,j);R.push(0,0,1);}
   const material=grassMaterial(tile,flower,this.densityFields);this.materials.push(material);
   for(const bucket of grassSeedBuckets(tile,count,mulberry32(flower?77:11))){
    const geo=new InstancedBufferGeometry();
    geo.setAttribute("position",new Float32BufferAttribute(P,3));geo.setAttribute("aRole",new Float32BufferAttribute(R,1));
    geo.setAttribute("aInst",new InstancedBufferAttribute(bucket.data,4));geo.instanceCount=bucket.data.length/4;
    const m=new Mesh(geo,material);
    // Bounds depend on the toroidal wrap; cull explicitly using all wrapped
    // intervals and leave the original shader's exact per-blade masks intact.
    m.frustumCulled=false;m.receiveShadow=true;m.matrixAutoUpdate=false;
    m.userData.grassCell={x0:bucket.x0,x1:bucket.x1,z0:bucket.z0,z1:bucket.z1,tile,count:bucket.data.length/4};
    this.scene.add(m);this.meshes.push(m);
   }
  }
 }
 update(camera,player){
  if(player)for(const material of this.materials)material.uniforms.uPlayer.value.set(player[0],player[1],player[2]);
  camera.getWorldDirection(this.forward);
  this.frustum.setFromProjectionMatrix(this.viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const f=this.forward,len=Math.hypot(f.x,f.z)||1,tile=this.preset.tile,p=camera.position;
  const cx=p.x+f.x/len*tile*.15,cz=p.z+f.z/len*tile*.15,fade=this.preset.fade[1],pad=2;
  for(const material of this.materials)material.uniforms.uGrassCenter.value.set(cx,cz);
  for(const m of this.meshes){
    const cell=m.userData.grassCell;
    let visible=false,near=Infinity;
    for(const [x0,x1] of grassWrappedSpans(cell.x0,cell.x1,cx,cell.tile)){
      for(const [z0,z1] of grassWrappedSpans(cell.z0,cell.z1,cz,cell.tile)){
        const dx=Math.max(0,x0-p.x,p.x-x1),dz=Math.max(0,z0-p.z,p.z-z1);
        if(dx*dx+dz*dz>fade*fade)continue;
        // Any root accepted by the shader lies within fade metres in 3D.
        // Add conservative room for wind, height and billboard orientation.
        this.bounds.min.set(x0-pad,p.y-fade-pad,z0-pad);
        this.bounds.max.set(x1+pad,p.y+fade+pad,z1+pad);
        if(this.frustum.intersectsBox(this.bounds)){visible=true;near=Math.min(near,Math.sqrt(dx*dx+dz*dz));}
      }
    }
    m.visible=visible;
    // Seeds are in random order: a far cell draws only a share of them.
    const far=Math.max(0,Math.min(1,(near-this.preset.fade[0])/(fade-this.preset.fade[0])));
    if(visible)m.geometry.instanceCount=Math.ceil(m.userData.grassCell.count*(1-.6*far*far*(3-2*far)));
  }
 }
};
var RANGE = IS_MOBILE ? 140 : 200;
function rockGeometry(seed) {
  const r = mulberry32(seed), g = new IcosahedronGeometry(1, 1), p = g.attributes.position, v = new Vector3();
  const planes = Array.from({ length: 4 }, () => [new Vector3(r() * 2 - 1, r() * 1.4 - 0.2, r() * 2 - 1).normalize(), 0.55 + r() * 0.3]);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(1 + 0.22 * N1(v.x * 1.6 + seed, v.z * 1.6 + v.y) + 0.1 * N2(v.y * 3 + seed, v.x * 3));
    for (const [n, o] of planes) {
      const d = v.dot(n);
      if (d > o) v.addScaledVector(n, o - d);
    }
    if (v.y < -0.35) v.y = -0.35;
    v.y *= 0.62;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
function rockMaterial() {
  return makeLitMaterial({
    nature: true,
    head: (
      /* glsl */
      `uniform sampler2D uStroke;`
    ),
    body: (
      /* glsl */
      `
      float st=texture2D(uStroke,vObj.xz*.35+vObj.y*.21).r, nn=texture2D(uNoise,vObj.xy*.2+vObj.z*.13).b;
      alb=mix(vec3(.53,.52,.45),vec3(.74,.69,.55),smoothstep(.3,.7,st*.6+nn*.4));
      float moss=smoothstep(.45,.85,N.y)*smoothstep(.4,.7,nn+.2);
      alb=mix(alb,natureGrass(vWorld.xz),moss*.75);
      ao=.68+.32*smoothstep(-.3,.5,vObj.y); eN=(st-.5)*.2;
      if(ign(gl_FragCoord.xy)<smoothstep(${(RANGE - 25).toFixed(1)},${RANGE.toFixed(1)},distance(cameraPosition.xz,vWorld.xz))) discard;
    `
    )
  });
}
var _m32 = new Matrix4();
var _q3 = new Quaternion();
var _e = new Euler();
var _p3 = new Vector3();
var _s3 = new Vector3();
// Identical instance transform for displayed rock and Player geometry.
function rockInstanceMatrix(r,out=_m32){
  _q3.setFromEuler(_e.set(r.tilt,r.rot,r.tilt*.6));
  return out.compose(_p3.set(r.x,r.y,r.z),_q3,_s3.set(r.s*1.15,r.s,r.s));
}
var Rocks = class {
  constructor(scene, rocks) {
    this.grid = new Grid2D(rocks, 64);
    const mat2 = rockMaterial(), cap = IS_MOBILE ? 500 : 900;
    this.meshes=[0,1,2,3].map(k=>{
      const geometry=rockGeometry(101+k*17);
      geometry.computeBoundingBox();
      const slots=Array.from({length:4},()=>{
        const m=new InstancedMesh(geometry,mat2,cap);
        m.castShadow=m.receiveShadow=true;m.count=0;m.visible=false;
        scene.add(m);return m;
      });
      return {m:slots[0],slots,cap};
    });
    this.last = [Infinity, Infinity];
    this.range = RANGE;
  }
  setQuality(q) {
    this.range = RANGE * q.rocks;
    this.last = [Infinity, Infinity];
  }
  update(cam) {
    if (Math.hypot(cam.x - this.last[0], cam.z - this.last[1]) < 12) return;
    this.last = [cam.x, cam.z];
    const totals=this.meshes.map(()=>0);
    for(const o of this.meshes)for(const m of o.slots)m.count=0;
    this.grid.query(cam.x,cam.z,this.range,(r)=>{
      if(r.s<.6&&(r.x-cam.x)**2+(r.z-cam.z)**2>70*70)return;
      const o=this.meshes[r.v];
      if(totals[r.v]>=o.cap)return;
      totals[r.v]++;
      const m=o.slots[vegetationQuadrant(r.x,r.z,cam.x,cam.z)];
      m.setMatrixAt(m.count++,rockInstanceMatrix(r));
    });
    for(const o of this.meshes)for(const m of o.slots){
      refreshVegetationBounds(m,.1);
      if(m.visible)m.instanceMatrix.needsUpdate=true;
    }
  }
};

var CLOCK_RATE = 60;
var PHASES = [
  // hour, sun colour, shade, sky tint, warm, day
  [0, [0.34, 0.4, 0.6], [0.2, 0.27, 0.45], [0.16, 0.22, 0.4], 0.1, 0],
  [4.5, [0.34, 0.4, 0.6], [0.2, 0.27, 0.45], [0.16, 0.22, 0.4], 0.1, 0],
  [6, [1.08, 0.84, 0.7], [0.44, 0.52, 0.72], [0.82, 0.7, 0.72], 1, 0.7],
  [8, [1.1, 1.08, 1.02], [0.47, 0.67, 0.83], [0.99, 1.01, 1.03], 0.47, 1],
  [12, [1.11, 1.1, 1.05], [0.47, 0.68, 0.83], [0.99, 1.01, 1.03], 0.4, 1],
  [16, [1.1, 1.08, 1.02], [0.48, 0.66, 0.82], [0.99, 1, 1.02], 0.47, 1],
  [18.3, [1.15, 0.78, 0.55], [0.4, 0.4, 0.6], [0.92, 0.7, 0.62], 1, 0.75],
  [19.6, [0.7, 0.55, 0.62], [0.28, 0.3, 0.52], [0.45, 0.4, 0.58], 0.7, 0.3],
  [21, [0.34, 0.4, 0.6], [0.2, 0.27, 0.45], [0.16, 0.22, 0.4], 0.1, 0],
  [24, [0.34, 0.4, 0.6], [0.2, 0.27, 0.45], [0.16, 0.22, 0.4], 0.1, 0]
];
var lerp3 = (a, b, t, out2) => out2.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
var GameClock = class {
  constructor(day = 1, hour = 8) {
    this.day = day;
    this.hour = hour;
    this.paused = false;
  }
  update(dt) {
    if (this.paused) return;
    this.hour += dt / CLOCK_RATE;
    if (this.hour >= 24) {
      this.hour -= 24;
      this.day++;
    }
    this.apply();
  }
  apply() {
    let i = 0;
    while (PHASES[i + 1][0] <= this.hour) i++;
    const a = PHASES[i], b = PHASES[i + 1], t = (this.hour - a[0]) / (b[0] - a[0]);
    lerp3(a[1], b[1], t, shared.uSunCol.value);
    lerp3(a[2], b[2], t, shared.uShade.value);
    lerp3(a[3], b[3], t, shared.uSkyTint.value);
    shared.uWarm.value = a[4] + (b[4] - a[4]) * t;
    shared.uDay.value = a[5] + (b[5] - a[5]) * t;
  }
  get label() {
    const h = Math.floor(this.hour), m = Math.floor((this.hour - h) * 60);
    const part = h < 5 ? "\uC0C8\uBCBD" : h < 11 ? "\uC544\uCE68" : h < 14 ? "\uB0AE" : h < 18 ? "\uC624\uD6C4" : h < 21 ? "\uC800\uB141" : "\uBC24";
    return `${this.day}\uC77C\uCC28 ${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")} \xB7 ${part}`;
  }
};

function mesh(geo, m, x, y, z, yaw = 0) {
  const o = new Mesh(geo, m);
  o.position.set(x, y, z);
  o.rotation.y = yaw;
  o.castShadow = o.receiveShadow = true;
  return o;
}

function labProfileGeometry(sections,width){
  // Slope and landing share their vertices and outward winding.
  const half=width/2,positions=[],indices=[];
  for(const [x,y] of sections)positions.push(x,y,-half,x,y,half,x,-.25,-half,x,-.25,half);
  for(let i=0;i<sections.length-1;i++){
    const a=i*4,b=a+4;
    indices.push(a,a+1,b,b,a+1,b+1, // top
      a,b,a+2,b,b+2,a+2,           // north
      a+1,a+3,b+1,b+1,a+3,b+3,   // south
      a+2,b+2,a+3,b+2,b+3,a+3); // bottom
  }
  const n=(sections.length-1)*4;
  indices.push(0,2,1,1,2,3,n,n+1,n+2,n+1,n+3,n+2);
  const g=new BufferGeometry();g.setAttribute("position",new Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();return g;
}

function worldPlacementGeometry(s){
 let geometry;
 if(s.type==="box"||s.type==="meshBox")geometry=new BoxGeometry(...s.size);
 else if(s.type==="cylinder")geometry=new CylinderGeometry(s.radius,s.radius,s.height,32);
 else if(s.type==="profile")geometry=labProfileGeometry(s.sections,s.width);
 else if(s.type==="lathe"){
  geometry=new LatheGeometry(s.profile.map(p=>new Vector2(...p)),s.segments);
  if(s.flutes){const p=geometry.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),a=Math.atan2(x,z),k=1-.035*(1+Math.cos(a*s.flutes));p.setXYZ(i,x*k,p.getY(i),z*k);}geometry.computeVertexNormals();}
 }
 else if(s.type==="arch"){
  const shape=new Shape();
  for(let i=0;i<=s.segments;i++){const a=s.start+s.length*i/s.segments,x=Math.cos(a)*s.outer,y=Math.sin(a)*s.outer;i?shape.lineTo(x,y):shape.moveTo(x,y);}
  for(let i=s.segments;i>=0;i--){const a=s.start+s.length*i/s.segments;shape.lineTo(Math.cos(a)*s.inner,Math.sin(a)*s.inner);}
  shape.closePath();geometry=new ExtrudeGeometry(shape,{depth:s.depth,bevelEnabled:false,steps:1});geometry.translate(0,0,-s.depth/2);
 }
 else if(s.type==="rock")geometry=rockGeometry(s.seed);
 else geometry=new PlaneGeometry(...s.size);
 return geometry;
}

function combineWorldPlacementVisuals(root,objects,visuals){
 const groups=new Map();
 for(const o of objects){const list=groups.get(o.material)??[];list.push(o);groups.set(o.material,list);}
 for(const [material,list] of groups){
  let count=0;
  for(const o of list)count+=o.geometry.index?.count??o.geometry.attributes.position.count;
  const positions=new Float32Array(count*3),normals=new Float32Array(count*3);
  const vertex=new Vector3(),normal=new Vector3(),normalMatrix=new Matrix3();let offset=0;
  for(const o of list){
   const {position:p,normal:n}=o.geometry.attributes,index=o.geometry.index;
   normalMatrix.getNormalMatrix(o.matrixWorld);
   for(let i=0;i<(index?.count??p.count);i++){
    const k=index?index.getX(i):i;
    vertex.fromBufferAttribute(p,k).applyMatrix4(o.matrixWorld).toArray(positions,offset);
    normal.fromBufferAttribute(n,k).applyNormalMatrix(normalMatrix).toArray(normals,offset);offset+=3;
   }
  }
  const geo=new BufferGeometry();geo.setAttribute("position",new Float32BufferAttribute(positions,3));geo.setAttribute("normal",new Float32BufferAttribute(normals,3));geo.computeBoundingBox();geo.computeBoundingSphere();
  const o=mesh(geo,material,0,0,0);o.name="highland-stonework";root.add(o);visuals.push(o);
 }
 for(const o of objects)root.remove(o);
}

function makeHighlandMaterials(){const stonework=(tint,course)=>makeLitMaterial({nature:true,
      uniforms:{uRuinTint:{value:new Vector3(...tint)},uRuinCourse:{value:course}},
      head:'uniform vec3 uRuinTint; uniform float uRuinCourse;',
      body:`
        vec3 rp=vWorld; vec3 rn=abs(normalize(vNrm));
        float horizontal=smoothstep(.6,.9,rn.y);
        float row=mix(rp.y,rp.z,horizontal)/uRuinCourse;
        float along=mix(abs(rn.x)>abs(rn.z)?rp.z:rp.x,rp.x,horizontal);
        float ruinCell=along/(uRuinCourse*1.9)+mod(floor(row),2.)*.5;
        float variation=fract(sin(dot(vec2(floor(row),floor(ruinCell)),vec2(12.9898,78.233)))*43758.5453);
        float jointY=min(fract(row),1.-fract(row));
        float jointX=min(fract(ruinCell),1.-fract(ruinCell));
        float joint=1.-smoothstep(.012,.033,min(jointY,jointX*1.9));
        alb=uRuinTint*(.91+.14*variation)*(1.-.18*joint);
        eN=0.;
      `
    });
    const materials={'ruin-stone':stonework([.83,.79,.70],1.05),'ruin-trim':stonework([.91,.86,.77],.65),'ruin-floor':stonework([.72,.72,.61],.8)};
    return materials;}
return {Forest,Rocks,Grass,makeLeafAtlas,buildGreatTree,shared,makeNoiseTexture,makeNatureNoiseTexture,makeStrokeTexture,makeTerrainMaterial,makeSky,makeOcean,makeRivers,GameClock,buildNodeGeometry,GRAPHICS,graphicsKey,createAdaptiveDpr,setNodeHeights:h=>{World.H=h;},worldPlacementGeometry,combineWorldPlacementVisuals,makeHighlandMaterials};
}

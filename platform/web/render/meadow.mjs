// Windfield meadow look: one day palette shared by ground, plants, water, sky,
// fog, town lights and the final grade. Colours are display-space, as every
// world shader here writes them.
const rgb=v=>[(v>>16)/255,(v>>8&255)/255,(v&255)/255];
const sm=t=>t*t*(3-2*t),mix=(a,b,t)=>typeof a==='number'?a+(b-a)*t:a.map((v,i)=>v+(b[i]-v)*t);
const FIELDS=['zenith','horizon','glow','ambient','lit','fog','cloud','mist','stars','lift','saturation','bloom','exposure'];
// hour, zenith, horizon, sun glow, shade tint, lit tint, fog, cloud shadow, valley mist, stars, lift, saturation, bloom, exposure
const DAY=[
 [0,rgb(0x070d24),rgb(0x1d2a4f),rgb(0x7f95c8),[.16,.21,.36],[.34,.42,.66],rgb(0x1b2648),.15,.28,1,[.01,.015,.045],.84,.6,1],
 [4.6,rgb(0x0d1534),rgb(0x3a3c6a),rgb(0x9a8ab8),[.2,.22,.38],[.4,.42,.62],rgb(0x2e3158),.2,.5,.75,[.02,.015,.045],.9,.55,1],
 [6.2,rgb(0x5b84c4),rgb(0xffc6ae),rgb(0xffb27a),[.42,.44,.62],[1.02,.8,.66],rgb(0xf0cdbf),.5,.72,0,[.05,.03,.045],1,.65,1.03],
 [8.5,rgb(0x4f9be8),rgb(0xe2f2f2),rgb(0xfff0d2),[.4,.57,.68],[1.08,1.03,.93],rgb(0xd6ebe8),.9,.36,0,[.03,.05,.05],1.06,.45,1.04],
 [12.5,rgb(0x2f86e8),rgb(0xe9f7ff),rgb(0xfffaf0),[.395,.59,.69],[1.1,1.045,.93],rgb(0xcde6e8),1,.12,0,[.03,.05,.06],1.08,.46,1.06],
 [16,rgb(0x3a87dc),rgb(0xf6f0dc),rgb(0xffe6b8),[.41,.56,.66],[1.12,1,.85],rgb(0xdfe6dc),.95,.1,0,[.04,.045,.04],1.06,.46,1.04],
 [18.2,rgb(0x4c5ea8),rgb(0xff9a78),rgb(0xff8048),[.4,.33,.52],[1.18,.74,.52],rgb(0xe6a690),.7,.3,0,[.06,.03,.05],1.08,.7,1.02],
 [19.6,rgb(0x1e2558),rgb(0x9a5a7c),rgb(0xc05a74),[.25,.22,.42],[.55,.42,.6],rgb(0x5c4568),.3,.35,.4,[.04,.02,.05],.95,.62,1],
 [21,rgb(0x0a1130),rgb(0x24305a),rgb(0x8399cc),[.17,.22,.38],[.36,.44,.68],rgb(0x1f2a4e),.15,.26,1,[.01,.015,.045],.85,.6,1]
];
DAY.push([24,...DAY[0].slice(1)]);
export function meadowPalette(hour){
 const h=(hour%24+24)%24;let i=0;while(DAY[i+1][0]<=h)i++;
 const a=DAY[i],b=DAY[i+1],t=sm((h-a[0])/(b[0]-a[0]));
 return Object.fromEntries(FIELDS.map((k,n)=>[k,mix(a[n+1],b[n+1],t)]));
}
// Sun, moon and the light that wins between them, as in the reference: the sun
// stands low in the north, so looking north is looking into the light.
const unit=v=>{const n=Math.hypot(...v);return v.map(x=>x/n);};
export function meadowSky(hour){
 const a=(hour-6)/12*Math.PI,sun=unit([Math.cos(a)*.45,Math.sin(a)*1.1,-.85]),moon=unit([-Math.cos(a)*.5,-Math.sin(a)*.4,-.85]);
 const day=sm(Math.max(0,Math.min(1,(sun[1]+.1)/.17))),key=unit(mix(moon,sun,day));
 return {sun,moon,key,day};
}
export function meadowUniforms(T){
 const v=()=>({value:new T.Vector3()}),f=()=>({value:0});
 return {uZenith:v(),uHorizon:v(),uGlow:v(),uAmbient:v(),uLit:v(),uFogTint:v(),uDisc:v(),uMoon:v(),uKeyDir:v(),uFootY:f(),uCloudShade:f(),uMist:f(),uStars:f(),uNightness:f()};
}
export function applyMeadow(shared,hour){
 const p=meadowPalette(hour);
 for(const [k,u] of [['zenith','uZenith'],['horizon','uHorizon'],['glow','uGlow'],['ambient','uAmbient'],['lit','uLit'],['fog','uFogTint']])shared[u].value.fromArray(p[k]);
 const sky=meadowSky(hour);
 shared.uDisc.value.fromArray(sky.sun);shared.uMoon.value.fromArray(sky.moon);shared.uKeyDir.value.fromArray(sky.key);
 shared.uCloudShade.value=p.cloud;shared.uMist.value=p.mist;shared.uStars.value=p.stars;
 shared.uNightness.value=1-sky.day;p.key=sky.key;
 return p;
}
// Pollen by day, fireflies by night; a fixed cloud wrapped around the camera.
export function createMotes(T,uniforms,count=150){
 const pos=new Float32Array(count*3),seed=new Float32Array(count*3);let s=77;
 const R=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<count*3;i++){pos[i]=i%3===1?R()*1.4+.25:R()*32-16;seed[i]=R();}
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.BufferAttribute(pos,3));geometry.setAttribute('aSeed',new T.BufferAttribute(seed,3));
 const local={uGround:{value:0},uPixels:{value:1}};
 const material=new T.ShaderMaterial({uniforms:{...uniforms,...local},transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,
  vertexShader:`attribute vec3 aSeed;varying vec3 vSeed;varying float vFade;uniform float uTime,uGround,uPixels;
  void main(){
   vSeed=aSeed;float ph=aSeed.x*6.2832,sp=.35+aSeed.y*.5;vec3 p=position;
   p+=vec3(sin(uTime*sp*.7+ph)*1.1+sin(uTime*sp*1.37+ph*2.3)*.45,sin(uTime*sp*.93+ph*3.1)*.3,cos(uTime*sp*.61+ph)*1.1+sin(uTime*sp*1.13+ph*1.7)*.45);
   p.xz=cameraPosition.xz+mod(p.xz-cameraPosition.xz+16.,32.)-16.;p.y+=uGround;
   vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
   vFade=smoothstep(16.,9.,length(v.xyz))*smoothstep(.4,1.6,-v.z);
   gl_PointSize=clamp((.018+aSeed.z*.016)*7.*uPixels*projectionMatrix[1][1]*.5/max(.1,-v.z),1.,48.);
  }`,
  fragmentShader:`varying vec3 vSeed;varying float vFade;uniform float uTime,uNightness;
  void main(){
   vec2 q=gl_PointCoord*2.-1.;float r2=dot(q,q);if(r2>1.)discard;
   float blink=smoothstep(.25,1.,sin(uTime*(.9+vSeed.y*.7)+vSeed.x*41.))*smoothstep(-.6,.2,sin(uTime*.21+vSeed.z*19.));
   vec3 bug=vec3(.78,1.,.38)*(exp(-r2*55.)*2.6+exp(-r2*5.5)*(1.-r2)*.42)*blink*uNightness*step(.35,vSeed.z);
   vec3 pollen=vec3(1.,.97,.86)*exp(-r2*30.)*.32*(1.-uNightness)*step(vSeed.z,.3)*(.6+.4*sin(uTime*2.+vSeed.x*30.));
   gl_FragColor=vec4((bug+pollen)*vFade,1.);
  }`});
 const points=new T.Points(geometry,material);points.name='meadow-motes';points.frustumCulled=false;points.renderOrder=5;
 return {points,update(ground,pixels){local.uGround.value=ground;local.uPixels.value=pixels;},dispose(){points.removeFromParent();geometry.dispose();material.dispose();}};
}
// Bloom, soft edges and grade over the finished frame. The frame is copied from
// the canvas, so antialiasing and every material's own output stay as they are.
export function createMeadowGrade(T,renderer,strength=.65){
 const size=new T.Vector2();let frame=null,small=null,palette=meadowPalette(8);
 const uniforms={uFrame:{value:null},uSoft:{value:null},uSize:{value:size},uTime:{value:0},uDream:{value:strength},uBloom:{value:0},uSat:{value:1},uExpo:{value:1},uLift:{value:new T.Vector3()},uHaze:{value:new T.Vector3()}};
 const material=new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,toneMapped:false,
  vertexShader:'varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`uniform sampler2D uFrame,uSoft;uniform vec2 uSize;uniform float uTime,uDream,uBloom,uSat,uExpo;uniform vec3 uLift,uHaze;varying vec2 vUv;
  vec3 tap(vec2 uv){return textureLod(uFrame,clamp(uv,0.,1.),0.).rgb;}
  vec3 soft(vec2 uv,float lod){return textureLod(uSoft,clamp(uv,0.,1.),lod).rgb;}
  float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  void main(){
   vec2 d=vUv-.5,e=d*vec2(uSize.x/uSize.y,1.);float r2=dot(e,e),ca=.0022*uDream*(.25+r2*2.6);
   #ifdef LEAN
   vec3 col=tap(vUv);float veil=1.-smoothstep(.48,.70,min(col.r,min(col.g,col.b)));
   #else
   vec3 col=vec3(tap(vUv-d*ca).r,tap(vUv).g,tap(vUv+d*ca).b);
   float edge=uDream*clamp(smoothstep(.28,.52,abs(d.y))*.9+smoothstep(.2,.55,r2)*.6,0.,1.);
   if(edge>.02)col=mix(col,soft(vUv,0.),edge*.75);
   vec2 a=16./uSize,b=a*3.5;
   vec3 glow=(soft(vUv+a*.5,2.)+soft(vUv-a*.5,2.))*.25+(soft(vUv+b*vec2(.5,-.5),3.8)+soft(vUv-b*vec2(.5,-.5),3.8))*.25;
   // Surfaces that are already pale stay out of the veil: skin keeps its own colour.
   float veil=1.-smoothstep(.48,.70,min(col.r,min(col.g,col.b)));
   col+=max(glow-.5,0.)*2.4*uBloom*(.35+.65*uDream)*veil;
   col=mix(col,1.-(1.-col)*(1.-glow*.6),uDream*.22*veil);
   #endif
   col*=mix(1.,uExpo,veil);float l=dot(col,vec3(.299,.587,.114));col=mix(vec3(l),col,uSat);col+=uLift*(1.-col);
   float vig=smoothstep(.2,1.05,r2*1.5);col=mix(col,col*.8,vig*.5);col=mix(col,uHaze,vig*.22*uDream);
   col+=(hash(gl_FragCoord.xy+fract(uTime*7.3)*917.)-.5)*.04*uDream;
   // Roll off the last tenth instead of clipping, so pale skin keeps its shading.
   col=mix(col,.88+.12*(1.-exp(-(col-.88)/.12)),step(.88,col));
   gl_FragColor=vec4(col,1.);
  }`});
 // The glow and the soft edges come from a quarter-size copy: four filtered looks
 // cover its 4 x 4 pixels, and only that small picture needs a chain of mips.
 const shrink=new T.ShaderMaterial({uniforms:{uFrame:uniforms.uFrame,uSize:uniforms.uSize},depthTest:false,depthWrite:false,toneMapped:false,vertexShader:material.vertexShader,
  fragmentShader:'uniform sampler2D uFrame;uniform vec2 uSize;varying vec2 vUv;void main(){vec2 e=1./uSize;gl_FragColor=vec4((textureLod(uFrame,vUv-e,0.)+textureLod(uFrame,vUv+e,0.)+textureLod(uFrame,vUv+vec2(e.x,-e.y),0.)+textureLod(uFrame,vUv+vec2(-e.x,e.y),0.)).rgb*.25,1.);}'});
 const quad=new T.Mesh(new T.BufferGeometry(),material),scene=new T.Scene(),camera=new T.Camera();
 quad.geometry.setAttribute('position',new T.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));quad.frustumCulled=false;scene.add(quad);
 return {
  set(p){palette=p;},
  // The lowest setting keeps the colours and leaves out the glow.
  lean(on){if(on===!!material.defines?.LEAN)return;material.defines=on?{LEAN:1}:{};material.needsUpdate=true;},
  render(time){
   renderer.getDrawingBufferSize(size);
   if(frame?.image.width!==size.x||frame.image.height!==size.y){
    frame?.dispose();frame=new T.FramebufferTexture(size.x,size.y);frame.minFilter=frame.magFilter=T.LinearFilter;frame.generateMipmaps=false;uniforms.uFrame.value=frame;
    small?.dispose();small=new T.WebGLRenderTarget(Math.max(1,size.x>>2),Math.max(1,size.y>>2),{depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});uniforms.uSoft.value=small.texture;
   }
   renderer.copyFramebufferToTexture(frame);
   uniforms.uTime.value=time;uniforms.uBloom.value=palette.bloom;uniforms.uSat.value=1+(palette.saturation-1)*(.5+.5*strength);
   uniforms.uExpo.value=1+(palette.exposure-1)*strength;uniforms.uLift.value.fromArray(palette.lift).multiplyScalar(.4+strength);uniforms.uHaze.value.fromArray(palette.fog);
   // Keep the world's own draw counters readable after the extra pass.
   const auto=renderer.info.autoReset;renderer.info.autoReset=false;
   if(!material.defines?.LEAN){quad.material=shrink;renderer.setRenderTarget(small);renderer.render(scene,camera);renderer.setRenderTarget(null);}
   quad.material=material;renderer.render(scene,camera);renderer.info.autoReset=auto;
  },
  dispose(){frame?.dispose();small?.dispose();quad.geometry.dispose();material.dispose();shrink.dispose();}
 };
}
// Where paving or tilled soil covers the terrain, seen from above. Grass reads it.
export const PAVING_LAYER=5;
export function createPavingMask(T,renderer,scene,shared,span=128){
 const target=new T.WebGLRenderTarget(512,512,{depthBuffer:false}),camera=new T.OrthographicCamera(-span/2,span/2,span/2,-span/2,1,2000);
 const white=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide,fog:false,toneMapped:false}),clear=new T.Color();
 camera.layers.set(PAVING_LAYER);camera.rotation.set(-Math.PI/2,0,0);
 shared.uPaving.value=target.texture;let at=[Infinity,Infinity],count=-1;
 return {
  update(p,chunks){
   if(chunks===count&&Math.hypot(p[0]-at[0],p[2]-at[1])<24)return;
   count=chunks;at=[p[0],p[2]];
   camera.position.set(p[0],p[1]+900,p[2]);camera.updateMatrixWorld();shared.uPavingArea.value.set(p[0],p[2],1/span);
   const old={target:renderer.getRenderTarget(),alpha:renderer.getClearAlpha(),background:scene.background,override:scene.overrideMaterial,fog:scene.fog,shadow:renderer.shadowMap.needsUpdate};
   renderer.getClearColor(clear);scene.background=null;scene.fog=null;scene.overrideMaterial=white;renderer.shadowMap.needsUpdate=false;
   renderer.setClearColor(0,1);renderer.setRenderTarget(target);renderer.render(scene,camera);
   renderer.setRenderTarget(old.target);renderer.setClearColor(clear,old.alpha);renderer.shadowMap.needsUpdate=old.shadow;
   Object.assign(scene,{background:old.background,overrideMaterial:old.override,fog:old.fog});
  },
  dispose(){target.dispose();white.dispose();}
 };
}

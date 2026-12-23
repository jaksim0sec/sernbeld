// Light and dust around a fight: the overwhelming state, thrown-back blows,
// launches and landings. Presentation only. Every particle shares one draw
// call; the ground light and the blade's wake are drawn only while they show.
const LIMIT=320,WAKE=12,FINE=4,EDGE=(WAKE-1)*FINE+1,GOLD=[1,.73,.36],AMBER=[1,.5,.22],IVORY=[1,.95,.84],EARTH=[.66,.6,.48];
const rand=(a,b)=>a+Math.random()*(b-a);
export function createFlourish(T,scene,floor=()=>null){
 const geometry=new T.BufferGeometry(),position=new Float32Array(LIMIT*3),color=new Float32Array(LIMIT*4),look=new Float32Array(LIMIT*3);
 for(const [name,data,n] of [['position',position,3],['tint',color,4],['look',look,3]])geometry.setAttribute(name,new T.BufferAttribute(data,n).setUsage(T.DynamicDrawUsage));
 geometry.setDrawRange(0,0);
 // Premultiplied display colours. Light covers a little as well as adding, so gold stays gold
 // over bright grass; dust only covers.
 const blend={transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor};
 const material=new T.ShaderMaterial({...blend,uniforms:{height:{value:720}},
  vertexShader:`attribute vec4 tint;attribute vec3 look;varying vec4 vTint;varying vec2 vLook;uniform float height;
   // Wide glows stay behind the body they belong to.
   void main(){vTint=tint;vLook=look.yz;vec4 p=modelViewMatrix*vec4(position,1.);if(look.x>1.8)p.xyz*=1.+.55/max(1.,-p.z);gl_Position=projectionMatrix*p;gl_PointSize=min(512.,look.x*projectionMatrix[1][1]*height*.5/max(.1,-p.z));}`,
  // kinds: 0 soft light, 1 four-pointed glint, 2 dust, 3 rising lick of light
  fragmentShader:`varying vec4 vTint;varying vec2 vLook;
   void main(){vec2 q=gl_PointCoord*2.-1.;float r=length(q),a,kind=vLook.x;
    if(kind<.5)a=pow(max(0.,1.-r),2.);
    else if(kind<1.5){vec2 s=abs(q);a=pow(max(0.,1.-r),2.)*.55+max(0.,1.-s.x-s.y*9.)+max(0.,1.-s.y-s.x*9.);}
    else if(kind<2.5){float n=sin(q.x*5.+vLook.y)*sin(q.y*4.-vLook.y*1.7)*.18;a=smoothstep(1.,.25,r+n)*.8;}
    else{q.x+=sin(q.y*3.+vLook.y)*.16*(1.-q.y)*.5;float w=mix(.05,.34,smoothstep(-1.,.7,q.y));a=exp(-q.x*q.x/(w*w))*smoothstep(-1.,-.1,q.y)*smoothstep(1.,.45,q.y);}
    a*=vTint.a;if(a<.003)discard;
    gl_FragColor=vec4(vTint.rgb*a,kind>1.5&&kind<2.5?a:min(1.,a*.95));}`});
 const points=new T.Points(geometry,material);points.frustumCulled=false;points.renderOrder=13;points.visible=false;points.name='combat-flourish';
 const size=new T.Vector2();
 points.onBeforeRender=r=>{material.uniforms.height.value=r.getRenderTarget()?.height??r.getDrawingBufferSize(size).y;};
 const light=new T.Mesh(new T.PlaneGeometry(11,11).rotateX(-Math.PI/2),new T.ShaderMaterial({...blend,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
  uniforms:{glow:{value:0},wave:{value:2},time:{value:0}},
  vertexShader:`varying vec2 q;void main(){q=position.xz/5.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 q;uniform float glow,wave,time;
   void main(){float r=length(q),t=atan(q.y,q.x),n=.85+.15*sin(t*3.+time*1.7)*sin(t*5.-time*1.1);
    float near=exp(-r*r*26.)*glow*n,front=exp(-pow((r-wave)*(r<wave?3.2:9.),2.))*(1.-smoothstep(.25,1.,wave))*step(wave,1.);
    float a=near*.5+front*.42;a*=smoothstep(1.,.8,r);if(a<.004)discard;
    vec3 c=mix(vec3(1.,.74,.38),vec3(1.,.54,.26),smoothstep(.02,.5,r));gl_FragColor=vec4(c*a,a*.95);}`}));
 light.renderOrder=5;light.visible=false;
 // The blade's wake follows the real weapon's edge.
 const wakeAt=new Float32Array(EDGE*6),wakeAge=new Float32Array(EDGE*4),index=[];
 for(let i=0;i<EDGE-1;i++)index.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);
 const wake=new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({...blend,side:T.DoubleSide,uniforms:{gold:{value:0}},
  vertexShader:`attribute vec2 age;varying vec2 v;void main(){v=age;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 v;uniform float gold;
   void main(){float rim=pow(v.y,2.2),a=rim*v.x*v.x;vec3 c=mix(vec3(.93,.95,.92),mix(vec3(1.,.5,.18),vec3(1.,.8,.42),v.x*rim),gold);
    a*=mix(.75,.9,gold);float line=smoothstep(.88,1.,v.y)*v.x*v.x*v.x*gold*.7;gl_FragColor=vec4(c*a+vec3(1.,.8,.5)*line,a*.7);}`}));
 wake.geometry.setAttribute('position',new T.BufferAttribute(wakeAt,3).setUsage(T.DynamicDrawUsage));wake.geometry.setAttribute('age',new T.BufferAttribute(wakeAge,2).setUsage(T.DynamicDrawUsage));
 wake.geometry.setIndex(index);wake.frustumCulled=false;wake.renderOrder=12;wake.visible=false;
 scene.add(points,light,wake);
 const up=new T.Vector3(0,1,0),slope=new T.Vector3();
 let live=[],trail=[],clock=0,wave=2,glow=0,owed=0;
 const add=p=>{if(live.length<LIMIT)live.push({age:0,vx:0,vy:0,vz:0,drag:0,fall:0,grow:0,kind:0,seed:Math.random()*6.3,end:null,...p});};
 function sparks(x,y,z,n,speed,tint,life=.34){
  for(let i=0;i<n;i++){
   const a=rand(0,6.3),up=rand(-.2,1),v=speed*rand(.5,1);
   add({x,y,z,vx:Math.cos(a)*v,vy:up*v,vz:Math.sin(a)*v,drag:5,fall:5,life:life*rand(.6,1.2),size:rand(.05,.11),alpha:1,tint,end:AMBER});
  }
 }
 // Dust leaves the ground outwards and settles.
 function dust(x,y,z,amount=1){
  const n=Math.round(5+6*amount);
  for(let i=0;i<n;i++){
   const a=i*6.283/n+rand(-.3,.3),v=rand(1.1,1.9)*(.6+.5*amount);
   add({x:x+Math.cos(a)*.18,y:y+.1,z:z+Math.sin(a)*.18,vx:Math.cos(a)*v,vy:rand(.15,.5),vz:Math.sin(a)*v,drag:4.5,life:rand(.45,.75),size:rand(.28,.42)*(.7+.4*amount),grow:1.3,alpha:.3,tint:EARTH,kind:2});
  }
 }
 // A shot far off: a blink of fire, then the cloud that hangs where it was.
 function powder(x,y,z,fx,fz){
  add({x,y,z,life:.1,size:1.1,alpha:1,tint:GOLD});
  for(let i=0;i<5;i++)add({x:x+fx*i*.16,y,z:z+fz*i*.16,vx:fx*rand(.8,2.4)+rand(-.2,.2),vy:rand(-.05,.25),vz:fz*rand(.8,2.4)+rand(-.2,.2),drag:2.4,life:rand(1.1,2),size:rand(.35,.6),grow:1.5,alpha:.34,tint:[.86,.84,.8],kind:2});
 }
 // A blow thrown back: one glint and a few sparks at the crossing.
 function clash(x,y,z,strong=true){
  add({x,y,z,life:.2,size:strong?1.5:.9,grow:-.35,alpha:1,tint:IVORY,kind:1});add({x,y,z,life:.26,size:strong?1.5:.9,grow:.5,alpha:.4,tint:GOLD});
  sparks(x,y,z,strong?16:8,strong?5.2:3.2,IVORY);
 }
 function ignite(x,y,z){
  wave=.02;add({x,y:y+1,z,life:.4,size:4,grow:.5,alpha:.38,tint:GOLD});
  sparks(x,y+.9,z,26,5.5,GOLD,.6);dust(x,y,z,1.5);
 }
 // One lifted body's kick-off, gentle: it is the body that should be watched.
 function launch(x,y,z){dust(x,y,z,.7);for(let i=0;i<5;i++)add({x:x+rand(-.25,.25),y:y+rand(.1,.5),z:z+rand(-.25,.25),vy:rand(2,3.6),drag:3,life:rand(.25,.4),size:rand(.35,.6),alpha:.1,tint:IVORY,kind:3});}
 function bolt(at){
  add({x:at[0],y:at[1],z:at[2],life:.14,size:.75,grow:-.5,alpha:.6,tint:GOLD});add({x:at[0],y:at[1],z:at[2],life:.06,size:.5,alpha:1,tint:IVORY,kind:1});
 }
 // body: feet position. power 0..1 eases out during the last moment.
 function surge(dt,body,power){
  glow+=((body?power:0)-glow)*(1-Math.exp(-9*dt));if(glow<.004)glow=0;
  if(!body||!power)return;
  // Lie along the slope underfoot.
  const h=(x,z)=>floor(body.x+x,body.z+z,body.y)??body.y,r=1.6;
  light.position.set(body.x,body.y+.09,body.z);light.quaternion.setFromUnitVectors(up,slope.set(h(-r,0)-h(r,0),2*r,h(0,-r)-h(0,r)).normalize());
  add({x:body.x,y:body.y+1,z:body.z,life:1e-5,size:2.5,alpha:.42*power*(1+.12*Math.sin(clock*7)),tint:AMBER});
  owed+=dt*46*power;
  for(;owed>1;owed--){
   const a=rand(0,6.3),r=rand(.24,.5);
   if(Math.random()<.5)add({x:body.x+Math.cos(a)*r,y:body.y+rand(.1,.9),z:body.z+Math.sin(a)*r,vy:rand(.9,1.7),life:rand(.4,.75),size:rand(.5,.95),alpha:.3,tint:GOLD,end:AMBER,kind:3});
   else add({x:body.x+Math.cos(a)*r*2,y:body.y+rand(0,.8),z:body.z+Math.sin(a)*r*2,vx:rand(-.2,.2),vy:rand(.7,1.9),vz:rand(-.2,.2),life:rand(.7,1.3),size:rand(.035,.075),alpha:.95,tint:GOLD,end:AMBER});
  }
 }
 // strength 0 lets the wake die out; gold 0 is plain moving steel.
 function follow(edge,strength,gold){
  if(edge&&strength>0){trail.push({edge,at:clock,strength});if(trail.length>WAKE)trail.shift();}
  wake.material.uniforms.gold.value=gold;
 }
 function update(dt){
  clock+=dt;const life=.15;
  while(trail.length&&clock-trail[0].at>life)trail.shift();
  wake.visible=trail.length>1;
  if(wake.visible){
   // A few samples per swing; the curve between them is rebuilt.
   const n=(trail.length-1)*FINE+1,at=i=>trail[Math.max(0,Math.min(trail.length-1,i))];
   for(let j=0;j<n;j++){
    const i=Math.floor(j/FINE),u=j%FINE/FINE,a=at(i-1).edge,b=at(i).edge,c=at(i+1).edge,d=at(i+2).edge;
    for(let q=0;q<6;q++)wakeAt[j*6+q]=.5*(2*b[q]+(c[q]-a[q])*u+(2*a[q]-5*b[q]+4*c[q]-d[q])*u*u+(3*b[q]-a[q]-3*c[q]+d[q])*u*u*u);
    const k=(1-(clock-at(i).at-(at(i+1).at-at(i).at)*u)/life)*at(i).strength;wakeAge.set([k,0,k,1],j*4);
   }
   for(const n of ['position','age'])wake.geometry.attributes[n].needsUpdate=true;
   wake.geometry.setDrawRange(0,(trail.length-1)*FINE*6);
  }
  if(wave<1.2)wave+=dt*(1.05-wave*.55)*2.1;
  light.visible=glow>0||wave<1;Object.assign(light.material.uniforms.glow,{value:glow});light.material.uniforms.wave.value=wave;light.material.uniforms.time.value=clock;
  let n=0;
  for(const p of live){
   const u=p.age/p.life;
   if(u<=1){
    const fade=p.kind===2?(1-u)**1.3*Math.min(1,u*8+.3):p.kind===3?Math.sin(Math.PI*Math.min(1,u*.9+.1)):(1-u)**1.2,e=p.end??p.tint,s=Math.max(.02,p.size*(1+p.grow*(1-(1-u)**2)));
    position.set([p.x,p.y,p.z],n*3);color.set([p.tint[0]+(e[0]-p.tint[0])*u,p.tint[1]+(e[1]-p.tint[1])*u,p.tint[2]+(e[2]-p.tint[2])*u,p.life<1e-4?p.alpha:p.alpha*fade],n*4);look.set([s,p.kind,p.seed],n*3);n++;
   }
   const k=Math.exp(-p.drag*dt);p.vx*=k;p.vy=p.vy*k-p.fall*dt;p.vz*=k;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.age+=dt;
  }
  live=live.filter(p=>p.age<=p.life);
  points.visible=n>0;geometry.setDrawRange(0,n);
  if(n)for(const a of Object.values(geometry.attributes))a.needsUpdate=true;
 }
 function clear(){live=[];trail=[];glow=0;wave=2;for(const o of [points,light,wake])o.visible=false;}
 return {dust,powder,clash,ignite,launch,bolt,surge,follow,update,clear,get active(){return live.length+trail.length>0||light.visible;}};
}

// Meadow grass and flowers around the player. Everything about a tuft that does
// not change (is there one, how high is the ground, which way does it lean, how
// tall, what colour) is worked out once, when its patch of ground comes into
// range. The graphics chip then gets only the tufts that exist and has nothing
// left to look up but wind and shade.
//
// The seeds repeat every `tile` metres, exactly as before, so the meadow keeps
// its own look and a tuft stands in the same place each time you come back.
const HASH=512;
const windHash=(x,y)=>{let h=(Math.imul(x,374761393)+Math.imul(y,668265263))|0;h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;};
const fract=v=>v-Math.floor(v),clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,smooth=(a,b,v)=>{v=clamp((v-a)/(b-a));return v*v*(3-2*v);};
function windRand(x,y){let a=fract(x*.1031),b=fract(y*.1031),c=a;const d=a*(b+33.33)+b*(c+33.33)+c*(a+33.33);a+=d;b+=d;c+=d;return fract((a+b)*c);}
let table=null;
// One lattice of random values, read by the shaders as a texture and here as numbers.
export function windTable(){
 if(table)return table;table=new Uint8Array(HASH*HASH*4);
 for(let j=0;j<HASH;j++)for(let i=0;i<HASH;i++){const k=(j*HASH+i)*4,x=i<HASH/2?i:i-HASH,y=j<HASH/2?j:j-HASH;table[k]=Math.min(255,windHash(x,y)*256);table[k+1]=Math.min(255,windRand(i,j)*256);table[k+3]=255;}
 return table;
}
export function windTexture(T){const t=new T.DataTexture(windTable(),HASH,HASH,T.RGBAFormat);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=t.minFilter=T.LinearFilter;t.needsUpdate=true;return t;}
export function windNoise(x,y){
 const t=windTable(),i=Math.floor(x),j=Math.floor(y);let u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);
 const a=i&511,b=(i+1)&511,c=(j&511)*HASH,d=((j+1)&511)*HASH,p=t[(c+a)*4],q=t[(c+b)*4],r=t[(d+a)*4],s=t[(d+b)*4];
 return (p+(q-p)*u+(r-p)*v+(p-q-r+s)*u*v)/255;
}
export const meadowSoil=(x,y)=>windNoise(x*.38,y*.38)*.69+.31*windNoise(x*1.14,y*1.14);
export function meadowFlowers(x,y){const k=windNoise(x*.64,y*.64)+.31*windNoise(x*2.3,y*2.3);return k>.43?smooth(.41,.84,k):0;}
export function meadowPetal(x,y,r,w){
 const m=windNoise(.29*x+31,.31*y)+.087*r;
 if(w<.13)return [1,.996,.89];
 if(windNoise(x*.064,y*.064)>.765)return [1,.314,.196];
 return m>.68?[1,.792,.137]:m<.39?[.522,.565,1]:[1,.976,.843];
}
const mulberry=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
// Tufts per square metre are the reference's own near the eye. Farther out fewer,
// wider ones stand in for them: `thin` is [from, to, share that is left].
export const GRASS_PRESETS=Object.freeze({
 phoneLow:   {tile:28,count:30000,flowers:7000, fade:[8,14], thin:[3,9,.24], near:4},
 phone:      {tile:40,count:86000,flowers:20000,fade:[11,20],thin:[3.5,13,.22],near:6},
 phoneHigh:  {tile:46,count:121000,flowers:28000,fade:[13,23],thin:[5,17,.28],near:8},
 low:        {tile:40,count:99500,flowers:22900,fade:[11,20],thin:[6,18,.35],near:8},
 medium:     {tile:46,count:131600,flowers:30200,fade:[13,23],thin:[8,21,.4],near:10},
 high:       {tile:64,count:254700,flowers:58500,fade:[19,32],thin:[11,30,.4],near:14}
});
export function grassPreset(quality,phone){const level=quality>=1?2:quality>=.85?1:0;return GRASS_PRESETS[(phone?['phoneLow','phone','phoneHigh']:['low','medium','high'])[level]];}
const SPLIT=7;
// Seeds sorted into SPLIT x SPLIT patches; [x, z, a, b] each.
export function grassSeeds(tile,count,seed){
 const rand=mulberry(seed),out=Array.from({length:SPLIT*SPLIT},()=>[]);
 for(let i=0;i<count;i++){const x=(rand()-.5)*tile,z=(rand()-.5)*tile,a=rand(),b=rand();const u=Math.min(SPLIT-1,Math.floor((x/tile+.5)*SPLIT)),v=Math.min(SPLIT-1,Math.floor((z/tile+.5)*SPLIT));out[v*SPLIT+u].push(x,z,a,b);}
 return out.map(v=>Float32Array.from(v));
}
// The ground as the shaders see it, read on this side.
export function grassGround({height,mask,noise,gridN,cell,half,fields=[]}){
 const table=new Float32Array(65536);
 for(let i=0;i<65536;i++){const e=i>>10&31,m=i&1023,s=i&32768?-1:1;table[i]=s*(e?2**(e-15)*(1+m/1024):2**-14*(m/1024));}
 const grid=(x,z,read)=>{const u=clamp((x+half)/cell,0,gridN-1.001),v=clamp((z+half)/cell,0,gridN-1.001),i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j,k=j*gridN+i;return (read(k)*(1-f)+read(k+1)*f)*(1-g)+(read(k+gridN)*(1-f)+read(k+gridN+1)*f)*g;};
 const high=k=>table[height[k]],at=(x,z)=>grid(x,z,high);
 const covered=k=>{k*=4;return Math.max(mask[k]*1.5,mask[k+1]*1.4,mask[k+3]*1.1)/255;};
 const soft=(u,v,c)=>{const S=256;u=u*S-.5;v=v*S-.5;const i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j,r=(a,b)=>noise[((b&255)*S+(a&255))*4+c]/255;return (r(i,j)*(1-f)+r(i+1,j)*f)*(1-g)+(r(i,j+1)*(1-f)+r(i+1,j+1)*f)*g;};
 return {
  inside:(x,z)=>Math.abs(x)<=half&&Math.abs(z)<=half,height:at,
  slope(x,z,out){const a=at(x-cell,z)-at(x+cell,z),b=at(x,z-cell)-at(x,z+cell),y=2*cell,n=Math.hypot(a,y,b);out[0]=a/n;out[1]=y/n;out[2]=b/n;return out;},
  cover:(x,z,y)=>(1-clamp(grid(x,z,covered)))*smooth(.5,1.4,y),
  // Static coverage fields: they change where patches stand, not how dense they are.
  zone(x,z){let c=1;for(const f of fields){const d=Math.hypot(x-f.center[0],z-f.center[1]);if(d>=f.outerRadius)continue;
   const s=1/(8*f.patchSize),cut=-.06+(f.threshold+.06)*(1-smooth(f.innerRadius,f.outerRadius,d)),u=(x-f.center[0])*s,v=(z-f.center[1])*s;
   c=Math.min(c,smooth(cut-.035,cut+.035,.78*soft(u+.17,v+.43,0)+.22*soft(u*.371+.69,v*.371+.11,1)));}return c;}
 };
}
export const STRIDE={grass:10,flower:13};
// One patch: the tufts that really stand there, those that stay longest first.
export function growPatch(ground,seeds,dx,dz,flower,out){
 const rows=[],n=[0,0,0],stride=flower?13:10;let low=Infinity,high=-Infinity;
 for(let i=0;i<seeds.length;i+=4){
  const x=seeds[i]+dx,z=seeds[i+1]+dz,a=seeds[i+2],b=seeds[i+3];
  if(!ground.inside(x,z))continue;
  let share=1;if(flower){share=meadowFlowers(x,z);if(a>share)continue;}
  const y=ground.height(x,z);let d=ground.cover(x,z,y);if(a>d*share)continue;
  if(b>ground.zone(x,z))continue;
  ground.slope(x,z,n);d*=smooth(.64,.76,n[1]);if(d<=0||a>d*share)continue;
  const soil=meadowSoil(x,z),q=a/(d*share);let h;
  if(flower)h=(.14+.27*fract(b*53.1))*(.7+.53*soil)+.07+.12*b;
  else h=(.14+.27*b)*(.7+.53*soil)*(1-.4*smooth(.8,1.5,Math.sqrt(Math.max(1/(n[1]*n[1])-1,0))))*smooth(0,.3,d);
  rows.push([q,x,y,z,h,n[0],n[2],soil,a,b]);if(y<low)low=y;if(y>high)high=y;
 }
 rows.sort((a,b)=>a[0]-b[0]);
 rows.forEach((r,i)=>{const o=i*stride;out[o]=r[1];out[o+1]=r[2];out[o+2]=r[3];out[o+3]=r[4];out[o+4]=r[5];out[o+5]=r[6];out[o+6]=r[7];out[o+7]=r[0];out[o+8]=r[8];out[o+9]=r[9];
  if(flower){const r1=fract(r[8]*37.3+r[9]*3.7),c=meadowPetal(r[1],r[3],fract(r1*5.9),fract(r[9]*31.1));out[o+10]=c[0];out[o+11]=c[1];out[o+12]=c[2];}});
 return {count:rows.length,low,high};
}
const thinned=([from,to,left],d)=>1+(left-1)*smooth(from,to,d);

function material(T,shared,glsl,flower){
 const m=new T.ShaderMaterial({lights:true,side:T.DoubleSide,
  uniforms:T.UniformsUtils.merge([T.UniformsLib.lights,{uPlayer:{value:new T.Vector3(0,-1e4,0)},uThin:{value:new T.Vector3()}}]),
  vertexShader:`
  #include <common>
  #include <packing>
  #include <shadowmap_pars_vertex>
  #if defined(USE_SHADOWMAP)&&NUM_DIR_LIGHT_SHADOWS>0
  uniform sampler2D directionalShadowMap[NUM_DIR_LIGHT_SHADOWS];
  #endif
  uniform vec3 uPlayer,uThin,uPavingArea;uniform sampler2D uPaving;
  ${glsl.atmos}
  ${glsl.field}
  ${glsl.light}
  attribute float aRole;attribute vec4 aRoot,aLand;attribute vec2 aSeed;${flower?'attribute vec3 aPetal;':''}
  varying vec3 vCol;
  // Two travelling breezes plus a soft push around the player.
  vec2 meadowBend(vec2 xz){
   float breeze=.42+.35*sin(dot(xz,vec2(1.6,.67))-uTime*2.25)+.2*sin(xz.x*2.8+xz.y*2.4-uTime*3.4);
   vec2 r=xz-uPlayer.xz;
   return (vec2(breeze,.24*sin(uTime+xz.x))+r*4.8*exp(-dot(r,r)*5.))*.42;
  }
  // One look at the shadow map per vertex, at a slightly different spot for each
  // tuft, so the edge of a shadow falls between the blades.
  float rootShade(vec3 root){
   #if defined(USE_SHADOWMAP)&&NUM_DIR_LIGHT_SHADOWS>0
   vec4 c=directionalShadowMatrix[0]*vec4(root,1.);c.xyz/=c.w;c.z+=directionalLightShadows[0].shadowBias;
   if(c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z>1.)return 1.;
   return step(c.z,unpackRGBAToDepth(textureLod(directionalShadowMap[0],c.xy,0.)));
   #else
   return 1.;
   #endif
  }
  void main(){
   gl_Position=vec4(2.,2.,2.,1.);
   vec3 p=aRoot.xyz;vec2 xz=p.xz;float dist=distance(p,cameraPosition),left=1.;
   if(dist>=uNatureFade.y)return;
   vec2 road=(xz-uPavingArea.xy)*uPavingArea.z;
   if(max(abs(road.x),abs(road.y))<.498)left=1.-smoothstep(.15,.6,textureLod(uPaving,vec2(road.x,-road.y)+.5,0.).r);
   float share=mix(1.,uThin.z,smoothstep(uThin.x,uThin.y,dist)),size=smoothstep(0.,.1,1.-aLand.w/max(left*share,1e-3));
   if(size<=0.)return;
   vec3 N=vec3(aLand.x,sqrt(max(0.,1.-dot(aLand.xy,aLand.xy))),aLand.y);float soil=aLand.z;
   ${flower?`
   size*=1.-smoothstep(uNatureFade.y*.9,uNatureFade.y,dist);
   float r1=fract(aSeed.x*37.3+aSeed.y*3.7),r2=aSeed.y,sh=aRoot.w*size;
   float R1=fract(r1*7.3+r2*3.1),radius=(.099+.132*R1)*.47*size/sqrt(share);
   float turn=fract(r1*17.3+r2*5.1)*6.2831853,tilt=(fract(r2*23.7)-.5)*.74,uu=.08*fract(r1*11.7);
   float lift=0.;vec3 alb;
   if(aRole<1.5){
    p.x+=position.x*.011+aRole*uu;lift=aRole*sh;
    alb=aRole<.5?vec3(.295,.52,.221):vec3(.514,.678,.286);
   }else{
    float c=cos(turn),sn=sin(turn);vec2 q=vec2(c*position.x-sn*position.z,sn*position.x+c*position.z)*radius;
    p.x+=uu+q.x;p.z+=q.y;lift=sh+radius*position.y+tilt*q.y+(dot(position,position)<1e-6?.013:0.);
    alb=aRole<2.5?vec3(1.,.675,.094):aPetal*(aRole<3.5?.9:1.1);
   }
   p.y+=lift;
   float bw=aRole<.5?0.:sh;
   p.y-=bw*(1.-smoothstep(.5,1.9,dist));if(dist<.7)return;
   p.xz+=meadowBend(xz)*bw;
   vec2 pr=xz-uPlayer.xz;p.y-=bw*.32*exp(-dot(pr,pr)*6.);
   `:`
   // Meadow tuft: three single-triangle blades. x=-1/+1 base, 0 tip; y=t; z=blade.
   float t=position.y,h=aRoot.w*size*smoothstep(0.,.12,1.-smoothstep(uNatureFade.x*.3,uNatureFade.y,dist));
   float j=position.z-1.,bi=position.z,wide=min(1./sqrt(share),1.9);
   float rA=fract(aSeed.y*13.7+aSeed.x*7.1),rB=fract(aSeed.y*29.3+bi*.37),rC=fract(aSeed.x*41.9+bi*.61),rD=fract(aSeed.x*17.3+bi*.29);
   float ang=rA*6.2831853;
   vec2 fd=vec2(cos(ang),sin(ang)),tc=normalize(cameraPosition.xz-xz+vec2(1e-3));
   fd=normalize(mix(fd,tc,.72)+vec2(1e-4));vec2 rt=vec2(-fd.y,fd.x);
   float sh=h*(.53+.58*rB),ww=(.014+.026*rC)*wide,lean=.12*sin(xz.x*2.+xz.y)+.06;
   if(t<.5){p.xz+=rt*(j*.06*wide+position.x*ww)+fd*step(0.,position.x)*.015;p.y-=.035;}
   else{
    p.xz+=rt*(j*.06*wide+sh*(lean+.48*j))+fd*.11*rD;p.y+=sh;
    p.xz+=meadowBend(xz)*sh;
    vec2 pr=xz-uPlayer.xz;p.y-=sh*.32*exp(-dot(pr,pr)*6.);
    p.y-=sh*(1.-smoothstep(.36,1.6,dist));
   }
   vec3 tip=soil>.63?vec3(.835,.914,.455):soil>.43?vec3(.718,.898,.439):vec3(.522,.871,.439);
   vec3 alb=t<.5?vec3(.295,.52,.221):tip*(.82+.29*rB);
   `}
   float sh2=rootShade(aRoot.xyz+vec3(aSeed.x-.5,.6,aSeed.y-.5)*.42)*natureCloud(xz);
   // Light and air are straight-line functions of the colour, so they can be
   // settled at the corners and blended across the blade.
   vCol=clamp(natureAtmos(natureLight(alb,N,${flower?'.09+.91*sh2':'sh2'}),p),0.,1.);
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  fragmentShader:'varying vec3 vCol;void main(){gl_FragColor=vec4(vCol,1.);}'
 });
 for(const k in shared)m.uniforms[k]=shared[k];
 return m;
}
// Near flowers have a two-tone petal around a gold heart; far ones (second range
// of the index) are five plain petals, a few pixels wide.
function template(T,flower){
 const P=[],R=[],near=[],far=[],v=(x,y,z,r)=>{P.push(x,y,z);R.push(r);return R.length-1;};
 if(!flower){for(let j=0;j<3;j++)near.push(v(-1,0,j,0),v(1,0,j,0),v(0,1,j,1));far.push(...near);}
 else{
  const stem=[v(-1,0,0,0),v(1,0,0,0),v(0,0,0,1)],heart=v(0,0,0,2),ring=(a,f,lift)=>[f*Math.cos(a),f*lift,f*Math.sin(a)];
  near.push(...stem);far.push(...stem);const gold=[],pale=[];
  for(let k=0;k<5;k++){const a=k*Math.PI*2/5;gold.push(v(...ring(a,.33,.14),2));pale.push(v(...ring(a,.33,.14),3));}
  for(let k=0;k<5;k++){const a=k*Math.PI*2/5,b=a+Math.PI*2/5,m=(k+1)%5,e=v(...ring(a+.12,1,.28),4),q=v(...ring(b-.12,1,.28),4);
   near.push(heart,gold[k],gold[m],pale[k],e,q,q,pale[m],pale[k]);far.push(heart,e,q);}
 }
 return {position:new T.BufferAttribute(new Float32Array(P),3),role:new T.BufferAttribute(new Float32Array(R),1),index:new T.BufferAttribute(new Uint16Array([...near,...far]),1),near:near.length,far:far.length};
}
export function createGrass(T,parent,shared,glsl,ground,quality,phone){
 let preset=null,kinds=[],origin=null;const box=new T.Box3(),frustum=new T.Frustum(),matrix=new T.Matrix4();
 const clear=()=>{for(const k of kinds){for(const c of [...k.cells.values(),...k.spare]){parent.remove(c.mesh);c.mesh.geometry.dispose();}k.material.dispose();}kinds=[];};
 const api={
  get tufts(){let n=0;for(const k of kinds)for(const c of k.cells.values())if(c.mesh.visible)n+=c.mesh.geometry.instanceCount;return n;},
  get batches(){let n=0;for(const k of kinds)for(const c of k.cells.values())if(c.mesh.visible)n++;return n;},
  get preset(){return preset;},
  setQuality(q){
   const next=grassPreset(q.grass,phone);if(next===preset)return;clear();preset=next;origin=null;shared.uNatureFade.value.set(...preset.fade);
   for(const flower of [false,true]){const m=material(T,shared,glsl,flower);m.uniforms.uThin.value.set(...preset.thin);
    const seeds=grassSeeds(preset.tile,flower?preset.flowers:preset.count,flower?77:11);
    kinds.push({flower,material:m,seeds,room:Math.max(...seeds.map(s=>s.length/4)),shape:template(T,flower),stride:flower?13:10,cells:new Map(),spare:[]});}
  },
  update(camera,player){
   if(!preset)return;const p=camera.position,size=preset.tile/SPLIT,half=preset.tile/2,reach=preset.fade[1];
   if(player)for(const k of kinds)k.material.uniforms.uPlayer.value.set(player[0],player[1],player[2]);
   const gap=(i,v)=>{const a=i*size-half;return Math.max(0,a-v,v-a-size);},far=(I,J)=>Math.hypot(gap(I,p.x),gap(J,p.z));
   const jump=!origin||Math.hypot(p.x-origin[0],p.z-origin[1])>reach;origin=[p.x,p.z];
   for(const k of kinds){
    for(const [key,c] of k.cells)if(far(c.I,c.J)>reach+1.5){c.mesh.visible=false;k.cells.delete(key);k.spare.push(c);}
    // A new patch starts at the edge, where its grass has no height yet: one a
    // frame is plenty. After a jump all of them are needed at once.
    let budget=jump?Infinity:1;const want=[];
    for(let I=Math.floor((p.x-reach+half)/size);I<=Math.floor((p.x+reach+half)/size);I++)for(let J=Math.floor((p.z-reach+half)/size);J<=Math.floor((p.z+reach+half)/size);J++){const d=far(I,J);if(d<reach+1&&!k.cells.has(I+','+J))want.push([d,I,J]);}
    want.sort((a,b)=>a[0]-b[0]);
    for(const [d,I,J] of want){
     if(budget--<=0&&d>reach*.6)break;
     const c=k.spare.pop()??make(k),u=((I%SPLIT)+SPLIT)%SPLIT,v=((J%SPLIT)+SPLIT)%SPLIT;
     const g=growPatch(ground,k.seeds[v*SPLIT+u],Math.floor(I/SPLIT)*preset.tile,Math.floor(J/SPLIT)*preset.tile,k.flower,c.data.array);
     Object.assign(c,{I,J,...g});c.data.clearUpdateRanges();c.data.addUpdateRange(0,g.count*k.stride);c.data.needsUpdate=true;k.cells.set(I+','+J,c);
    }
   }
   frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
   for(const k of kinds)for(const c of k.cells.values()){
    let show=c.count>0;const flat=far(c.I,c.J),d=show?Math.hypot(flat,Math.max(0,c.low-p.y,p.y-c.high)):0;
    if(show){const x=c.I*size-half,z=c.J*size-half;box.min.set(x-.5,c.low-.2,z-.5);box.max.set(x+size+.5,c.high+.8,z+size+.5);show=d<reach&&frustum.intersectsBox(box);}
    c.mesh.visible=show;if(!show)continue;
    // Sorted by how long they last, so the ones a far patch has lost are its tail.
    const share=thinned(preset.thin,d),q=c.data.array,s=k.stride;let a=0,b=c.count;while(a<b){const m=a+b>>1;if(q[m*s+7]<share)a=m+1;else b=m;}
    const g=c.mesh.geometry;g.instanceCount=a;c.mesh.visible=a>0;
    if(d<preset.near)g.setDrawRange(0,k.shape.near);else g.setDrawRange(k.shape.near,k.shape.far);
   }
  },
  dispose:clear
 };
 function make(k){
  const g=new T.InstancedBufferGeometry(),data=new T.InstancedInterleavedBuffer(new Float32Array(k.room*k.stride),k.stride);data.setUsage(T.DynamicDrawUsage);
  g.setAttribute('position',k.shape.position);g.setAttribute('aRole',k.shape.role);g.setIndex(k.shape.index);
  g.setAttribute('aRoot',new T.InterleavedBufferAttribute(data,4,0));g.setAttribute('aLand',new T.InterleavedBufferAttribute(data,4,4));g.setAttribute('aSeed',new T.InterleavedBufferAttribute(data,2,8));
  if(k.flower)g.setAttribute('aPetal',new T.InterleavedBufferAttribute(data,3,10));
  const mesh=new T.Mesh(g,k.material);mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;mesh.renderOrder=1;mesh.userData.grassCell=true;mesh.name=k.flower?'meadow-flowers':'meadow-grass';
  mesh.raycast=()=>{};parent.add(mesh);return {mesh,data,I:0,J:0,count:0,low:0,high:0};
 }
 api.setQuality(quality);return api;
}

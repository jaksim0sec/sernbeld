// Builds the hwando, its scabbard, the jochong and a gunner's belt pouch as GLB.
// Colour is painted on the vertices, so each file is a few tens of kilobytes.
//   node tools/build-eastern-arms.mjs
// Written in metres with +y from the grip to the tip or muzzle and +z where the
// knuckles point: the cutting edge of the sword, the under side of the gun. In
// the file that side is +x, as in every other weapon.
import {writeFileSync} from 'node:fs';
const OUT=new URL('../assets/models/weapons/',import.meta.url);
const rgb=h=>[1,3,5].map(i=>{const c=parseInt(h.slice(i,i+2),16)/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;});
const sub=(a,b)=>a.map((v,i)=>v-b[i]),add=(a,b,k=1)=>a.map((v,i)=>v+b[i]*k),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const n=Math.hypot(...a)||1;return a.map(v=>v/n);};
let dice=7;const rnd=()=>(dice=dice*16807%2147483647)/2147483647;
function model(){
 const parts=new Map(); // material name -> triangles
 // Faces are {v:[a,b,c],c:colour|[3 colours]}; wear is a little uneven paint.
 function put(mat,tris){if(!parts.has(mat))parts.set(mat,[]);parts.get(mat).push(...tris);}
 // Rings joined into a skin. ring: list of points; colours by ring and point.
 function skin(mat,rings,colour,{close=true,caps=true}={}){
  const tris=[],c=(i,j)=>colour(i/(rings.length-1),j/rings[0].length,i,j);
  for(let i=0;i<rings.length-1;i++){const n=rings[i].length;for(let j=0;j<(close?n:n-1);j++){const k=(j+1)%n,a=rings[i][j],b=rings[i][k],d=rings[i+1][j],e=rings[i+1][k];
   tris.push({v:[a,d,b],c:[c(i,j),c(i+1,j),c(i,k)]},{v:[b,d,e],c:[c(i,k),c(i+1,j),c(i+1,k)]});}}
  if(caps)for(const [i,flip] of [[0,0],[rings.length-1,1]]){const r=rings[i],m=r.reduce((s,p)=>add(s,p),[0,0,0]).map(v=>v/r.length);
   for(let j=0;j<r.length;j++){const k=(j+1)%r.length,q=[c(i,j),c(i,k),c(i,j)];tris.push(flip?{v:[r[j],m,r[k]],c:q}:{v:[r[j],r[k],m],c:q});}}
  // Whichever way the rings were written, a closed skin faces outward. A strip
  // is seen from both sides.
  const turned=t=>({v:[t.v[0],t.v[2],t.v[1]],c:Array.isArray(t.c[0])?[t.c[0],t.c[2],t.c[1]]:t.c});
  if(!close||!caps)return put(mat,[...tris,...tris.map(turned)]);
  put(mat,tris.reduce((s,{v})=>s+dot(v[0],cross(v[1],v[2])),0)<0?tris.map(turned):tris);
 }
 // A tube of an oval section along a path.
 function tube(mat,path,size,colour,sides=10,up=[1,0,0]){
  const rings=path.map((p,i)=>{const d=unit(sub(path[Math.min(path.length-1,i+1)],path[Math.max(0,i-1)])),y=unit(cross(d,up)),x=cross(y,d),[a,b]=size(i/(path.length-1),i);
   return Array.from({length:sides},(_,j)=>{const t=j/sides*Math.PI*2;return add(add(p,x,Math.cos(t)*a),y,Math.sin(t)*b);});});
  skin(mat,rings,colour);
 }
 return {put,skin,tube,parts};
}
// Smooth where faces nearly agree, hard at real edges.
function normals(tris,crease=.72){
 const at=new Map(),key=p=>p.map(v=>Math.round(v*1e5)).join();
 for(const t of tris){t.n=cross(sub(t.v[1],t.v[0]),sub(t.v[2],t.v[0]));t.u=unit(t.n);for(const p of t.v){const k=key(p);if(!at.has(k))at.set(k,[]);at.get(k).push(t);}}
 for(const t of tris)t.vn=t.v.map(p=>unit(at.get(key(p)).reduce((s,o)=>dot(o.u,t.u)>crease?add(s,o.n):s,[0,0,0])));
}
function glb(name,{parts},looks){
 for(const list of parts.values())for(const t of list)t.v=t.v.map(([x,y,z])=>[z,y,-x]);
 const views=[],accessors=[],materials=[],primitives=[],bins=[];let offset=0;
 const store=(array,type,count,comp,target,extra={})=>{const b=Buffer.from(array.buffer,array.byteOffset,array.byteLength),pad=(4-b.length%4)%4;views.push({buffer:0,byteOffset:offset,byteLength:b.length,target});bins.push(b,Buffer.alloc(pad));offset+=b.length+pad;accessors.push({bufferView:views.length-1,componentType:comp,count,type,...extra});return accessors.length-1;};
 let faces=0;
 for(const [mat,list] of parts){
  const tris=list.filter(t=>Math.hypot(...cross(sub(t.v[1],t.v[0]),sub(t.v[2],t.v[0])))>1e-12);normals(tris);faces+=tris.length;
  const pos=[],nor=[],col=[],index=[],seen=new Map();
  for(const t of tris)for(let i=0;i<3;i++){
   const c=Array.isArray(t.c[0])?t.c[i]:t.c,row=[...t.v[i].map(v=>Math.round(v*1e5)),...t.vn[i].map(v=>Math.round(v*500)),...c.map(v=>Math.round(v*255))],k=row.join();
   if(!seen.has(k)){seen.set(k,seen.size);pos.push(...t.v[i]);nor.push(...t.vn[i]);col.push(...c.map(v=>Math.round(Math.max(0,Math.min(1,v))*65535)),65535);}
   index.push(seen.get(k));
  }
  const n=pos.length/3,min=[0,1,2].map(i=>Math.min(...pos.filter((_,k)=>k%3===i))),max=[0,1,2].map(i=>Math.max(...pos.filter((_,k)=>k%3===i))),r=v=>Math.fround(v);
  materials.push({name:mat,pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:looks[mat]??.85}});
  primitives.push({attributes:{POSITION:store(new Float32Array(pos),'VEC3',n,5126,34962,{min:min.map(r),max:max.map(r)}),NORMAL:store(new Float32Array(nor),'VEC3',n,5126,34962),COLOR_0:store(new Uint16Array(col),'VEC4',n,5123,34962,{normalized:true})},indices:store(new Uint16Array(index),'SCALAR',index.length,5123,34963),material:materials.length-1});
 }
 const json={asset:{version:'2.0',generator:'tools/build-eastern-arms.mjs'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,name}],meshes:[{name,primitives}],materials,accessors,bufferViews:views,buffers:[{byteLength:offset}]};
 let j=Buffer.from(JSON.stringify(json));j=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]);const bin=Buffer.concat(bins),head=Buffer.alloc(20),mid=Buffer.alloc(8);
 head.write('glTF',0);head.writeUInt32LE(2,4);head.writeUInt32LE(28+j.length+bin.length,8);head.writeUInt32LE(j.length,12);head.write('JSON',16);mid.writeUInt32LE(bin.length,0);mid.write('BIN\0',4);
 const file=Buffer.concat([head,j,mid,bin]);writeFileSync(new URL(name+'.glb',OUT),file);console.log(name,faces+' faces',(file.length/1024).toFixed(0)+' KB');
}
const paint=(base,k=.08)=>{const c=typeof base==='string'?rgb(base):base,s=1+(rnd()*2-1)*k;return c.map(v=>v*s);};
const mixed=(a,b,t)=>rgb(a).map((v,i)=>v+(rgb(b)[i]-v)*t);
const line=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n));
const BRASS='#c79a4b',BRASS_DARK='#8a6430',STEEL='#d9dfe6',STEEL_DARK='#8b95a2',LACQUER='#23191c',RED='#8d2a2c',CORD='#a8332f',WOOD='#7a4a2a',WOOD_DARK='#4d2c1a',IRON='#4a4d55';

// ---------------------------------------------------------------- hwando
const BLADE=.76,GUARD=.118,bow=y=>-.036*Math.max(0,(y-GUARD)/BLADE)**2;
{
 const m=model(),N=22;
 // Single edge, a ridge near the back, the point swept up to meet it.
 const rings=line(N,u=>{
  const y=GUARD+u*BLADE,z=bow(y),tip=Math.max(0,(u-.9)/.1),w=.0305-.006*u,edge=(w*.62)*(1-tip**1.7),back=-w*.38,t=.0042-.0012*u,k=1-tip*.96,ridge=back+w*.42;
  return [[0,y+.0,z+edge+back*0],[t*k,y,z+Math.min(edge,ridge)],[t*.72*k,y,z+back],[-t*.72*k,y,z+back],[-t*k,y,z+Math.min(edge,ridge)]];});
 m.skin('steel',rings,(u,v,i,j)=>paint(j===0?'#f2f6fa':j===1||j===4?mixed(STEEL,STEEL_DARK,.25+.25*u):STEEL_DARK,.05));
 // Groove along the ridge on both faces.
 for(const s of [1,-1])m.skin('steel',line(12,u=>{const y=GUARD+.03+u*BLADE*.62,z=bow(y)-.0035;return [[s*.0046,y,z-.0022],[s*.0046,y,z+.0022]];}),()=>paint('#5d6672',.05),{close:false,caps:false});
 m.tube('brass',[[0,GUARD-.004,0],[0,GUARD+.03,0]],()=>[.0075,.0205],()=>paint(BRASS),8);
 // Guard: a round plate with a raised rim and six openings suggested by dark inlay.
 const lobes=t=>.041*(1+.045*Math.cos(t*6));
 const plate=(y,k)=>Array.from({length:30},(_,j)=>{const t=j/30*Math.PI*2;return [Math.cos(t)*lobes(t)*k,y,Math.sin(t)*lobes(t)*k*1.06];});
 m.skin('brass',[plate(GUARD-.010,.92),plate(GUARD-.0095,1),plate(GUARD-.0035,1),plate(GUARD-.003,.92)],(u,v)=>paint(mixed(BRASS,BRASS_DARK,.25+.25*Math.cos(v*Math.PI*12)),.06));
 for(const y of [GUARD-.0024,GUARD-.0106])for(let k=0;k<6;k++){const t=k/6*Math.PI*2+.52,q=(r,d)=>[Math.cos(t+d)*r,y,Math.sin(t+d)*r],o=[q(.023,-.22),q(.033,-.2),q(.033,.2),q(.023,.22)],c=paint('#3a2a18',.05);m.put('brass',y<GUARD-.005?[{v:[o[0],o[1],o[2]],c},{v:[o[0],o[2],o[3]],c}]:[{v:[o[0],o[2],o[1]],c},{v:[o[0],o[3],o[2]],c}]);}
 // Grip wrapped with cord: the wrap shows as raised diamonds.
 m.tube('grip',line(26,u=>[0,-.128+u*.232,.004*Math.sin(u*Math.PI)]),(u,i)=>{const b=.0132+.0022*Math.cos(u*Math.PI*2)+(i%2?.0011:0);return [b*.84,b*1.1];},(u,v,i,j)=>paint((i+Math.round(j/2.5))%2?RED:'#4c1518',.1),12);
 m.tube('brass',[[0,-.146,0],[0,-.14,0],[0,-.128,0],[0,-.122,0]],(u,i)=>[[.0125,.016],[.0175,.022],[.0172,.0215],[.015,.019]][i],()=>paint(BRASS),12);
 m.tube('brass',[[0,.098,0],[0,.108,0]],()=>[.0168,.0208],()=>paint(BRASS),12);
 // Cord and tassel from the pommel, hanging behind the hand.
 const fall=line(8,u=>[.004*Math.sin(u*7),-.136-.075*u,-.018-.05*Math.sin(u*Math.PI*.55)]);
 m.tube('cord',fall,()=>[.0032,.0032],()=>paint(CORD),6);
 const e=fall.at(-1);m.tube('cord',line(6,u=>[e[0],e[1]+.006-.105*u,e[2]-.012*u]),u=>{const r=u<.12?.0085:u<.2?.006:.007+.0085*u;return [r,r];},(u,v,i,j)=>paint(j%2?CORD:'#6f1f1f',.12),10);
 glb('hwando_v1',m,{steel:.42,brass:.5,grip:.9,cord:.95});
}
// Scabbard: the origin is its mouth, +y runs toward the chape, with the blade.
{
 const m=model(),L=BLADE+.035,curve=y=>bow(GUARD+y)-0;
 m.tube('lacquer',line(20,u=>[0,u*L,curve(u*L)]),u=>{const k=u>.985?.7:1;return [(.0125-.002*u)*k,(.0235-.0045*u)*k];},(u,v,i,j)=>paint(mixed(LACQUER,'#4a2226',Math.max(0,Math.sin(v*Math.PI*2))*.55),.08),12);
 const band=(y,h,g=.0022)=>m.tube('brass',[[0,y,curve(y)],[0,y+h,curve(y+h)]],()=>[.0125-.002*y/L+g,.0235-.0045*y/L+g],()=>paint(BRASS),12);
 band(-.004,.022);band(.13,.014);band(.36,.014);band(L-.055,.058,.0016);
 // Hangers and their cords, up to the belt.
 for(const y of [.137,.367]){m.tube('brass',line(8,u=>{const t=u*Math.PI*2;return [.0,y+Math.sin(t)*.009,curve(y)-.034+Math.cos(t)*.009];}),()=>[.0022,.0022],()=>paint(BRASS_DARK),5);}
 m.tube('cord',line(10,u=>{const y=.137+.23*u;return [.002,y-.0,curve(y)-.044-.03*Math.sin(u*Math.PI)];}),()=>[.0042,.0042],()=>paint('#2f5168'),6);
 for(const [y,s] of [[.137,1],[.367,-1]])m.tube('cord',line(5,u=>[.003,y+.012*s*u,curve(y)-.044-.006*u]),u=>[.007-.002*u,.007-.002*u],()=>paint('#26455a'),7);
 glb('hwando_scabbard_v1',m,{lacquer:.38,brass:.5,cord:.95});
}
// --------------------------------------------------------------- jochong
// The hand closes round the small of a short stock that is laid to the cheek;
// the barrel leaves it at an angle. b(y,h): y along the barrel, h above it.
const TILT=28*Math.PI/180,PIVOT=[0,.035,-.03];
const b=(y,h=0,x=0)=>[x,PIVOT[1]+y*Math.cos(TILT)+h*Math.sin(TILT),PIVOT[2]+y*Math.sin(TILT)-h*Math.cos(TILT)];
{
 const m=model();
 // Barrel, octagonal, a swell at the muzzle.
 m.tube('iron',[.035,.05,.4,.9,.975,.985,1.03,1.032].map(y=>b(y,.018)),(u,i)=>{const r=[.0155,.0165,.0145,.013,.013,.0165,.0165,.012][i];return [r,r];},(u,v,i,j)=>paint(mixed(IRON,'#9aa0aa',Math.max(0,Math.sin(v*Math.PI*2+.8))*.5),.07),8);
 m.tube('dark',[b(1.0325,.018),b(1.0335,.018)],()=>[.0078,.0078],()=>rgb('#08080a'),8);
 // Stock: from the muzzle end down to the wrist and the hooked cheek piece.
 const spine=[[.93,-.004,.0135,.013],[.7,-.007,.0155,.0155],[.4,-.01,.0175,.0185],[.2,-.012,.0195,.022],[.08,-.012,.021,.025],[.02,-.016,.0195,.0245],[-.035,-.032,.0175,.0215],[-.08,-.058,.0175,.021],[-.12,-.088,.019,.0235],[-.15,-.118,.0205,.027],[-.168,-.146,.0175,.0235],[-.172,-.16,.009,.013]];
 m.tube('wood',spine.map(s=>b(s[0],s[1])),(u,i)=>[spine[i][2],spine[i][3]],(u,v,i,j)=>paint(mixed(WOOD,WOOD_DARK,.35+.35*Math.sin(j*2.1+i*1.3)),.12),12);
 for(const y of [.3,.52,.74])m.tube('brass',[b(y,.0045),b(y+.018,.0045)],()=>[.0205-.003*y,.0285-.006*y],()=>paint(BRASS),12);
 // Sights.
 for(const [y,h] of [[.985,.041],[.16,.041]]){const o=.004;m.skin('brass',[[b(y,.033,-o),b(y,.033,o),b(y+.012,.033,o),b(y+.012,.033,-o)],[b(y+.003,h,-o*.7),b(y+.003,h,o*.7),b(y+.009,h,o*.7),b(y+.009,h,-o*.7)]],()=>paint(BRASS));}
 // Lock on the right side (the bearer's right is -x): plate, pan and lid, the
 // serpentine with its glowing match, spring and guardless trigger.
 const X=-.021;
 m.skin('brass',[X+.004,X-.003].map(x=>[[-.05,-.028],[-.02,-.008],[.1,-.004],[.155,-.01],[.15,-.026],[.03,-.03],[-.03,-.044]].map(([y,h])=>b(y,h,x))),()=>paint(BRASS,.1));
 m.skin('brass',[X-.001,X-.021].map(x=>[[.05,.004],[.05,.017],[.082,.017],[.082,.004]].map(([y,h])=>b(y,h,x))),()=>paint(BRASS_DARK,.1));
 m.skin('brass',[X-.004,X-.02].map(x=>[[.044,.018],[.046,.023],[.088,.023],[.086,.018]].map(([y,h])=>b(y,h,x))),()=>paint(BRASS));
 m.tube('brass',[[-.012,-.018],[-.018,.012],[-.008,.04],[.014,.056],[.032,.052]].map(([y,h])=>b(y,h,X-.0085)),u=>[.0042,.0062-.002*u],()=>paint(BRASS),6);
 m.tube('match',[[.038,.044],[.034,.053],[.02,.062],[-.004,.064],[-.034,.05],[-.05,.018],[-.052,-.03],[-.045,-.075]].map(([y,h],i)=>b(y,h,X-.0085-.004*Math.sin(i))),()=>[.0036,.0036],()=>paint('#c8b48a',.14),6);
 m.tube('ember',[b(.038,.044,X-.0085),b(.0405,.0395,X-.0085)],()=>[.0042,.0042],()=>[1,.32,.06],6);
 m.tube('brass',[[.03,-.036],[.027,-.052],[.018,-.064]].map(([y,h])=>b(y,h)),()=>[.0028,.0035],()=>paint(BRASS_DARK),6);
 // Ramrod under the barrel, and a cord sling.
 m.tube('wood',[b(.42,-.033),b(1.0,-.022)],()=>[.0042,.0042],()=>paint('#a07a4c'),6);
 m.tube('cord',line(14,u=>b(.62-.72*u,-.028-.05*Math.sin(u*Math.PI)-.045*u,.012)),()=>[.0042,.0042],()=>paint('#7d3a2c',.12),6);
 glb('jochong_v1',m,{iron:.45,brass:.5,wood:.7,dark:1,match:.95,ember:.6,cord:.95});
}
// Ramrod in the hand while loading.
{
 const m=model();m.tube('wood',[[0,-.02,0],[0,.6,0]],()=>[.0045,.0045],()=>paint('#a07a4c'),6);m.tube('brass',[[0,.6,0],[0,.625,0]],()=>[.0065,.0065],()=>paint(BRASS),6);
 glb('jochong_ramrod_v1',m,{wood:.7,brass:.5});
}
// Gunner's belt: a turtle-shaped powder flask and a row of measured charges.
{
 const m=model();
 m.tube('leather',line(8,u=>[0,.055-u*.11,.004]),u=>{const r=.012+.042*Math.sin(Math.PI*(.08+.84*u))**.7;return [r,r*.55];},(u,v,i,j)=>paint((i+j)%2?'#5a3820':'#6e4728',.12),12);
 m.tube('brass',[[0,.052,.004],[0,.078,.004]],u=>[.009-.003*u,.009-.003*u],()=>paint(BRASS),8);
 for(let k=0;k<5;k++){const x=.07+k*.024;m.tube('bamboo',[[x,.034,.002],[x,.03,.002],[x,-.036,.002],[x,-.04,.002]],(u,i)=>i===0||i===3?[.0055,.0055]:[.0085,.0085],()=>paint(k%2?'#b9975a':'#a5834a',.1),7);}
 m.tube('cord',[[.045,.012,-.006],[.18,.012,-.006]],()=>[.004,.004],()=>paint('#3c2618'),6,[0,1,0]);
 glb('jochong_pouch_v1',m,{leather:.8,brass:.5,bamboo:.75,cord:.95});
}

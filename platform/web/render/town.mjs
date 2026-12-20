export function townMaterials(THREE,anisotropy,pigment,pigmentWithStructure){
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
let rng=mulberry32(12);const R=(a,b)=>a+(b-a)*rng(),pick=a=>a[Math.floor(rng()*a.length)],PI=Math.PI;
const sstep=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
const _e=new THREE.Euler(),_q=new THREE.Quaternion(),_p=new THREE.Vector3(),_s=new THREE.Vector3();
function M(x=0,y=0,z=0,ry=0,rx=0,rz=0,sx=1,sy=1,sz=1){_e.set(rx,ry,rz,'YXZ');_q.setFromEuler(_e);return new THREE.Matrix4().compose(_p.set(x,y,z),_q,_s.set(sx,sy,sz))}
const C=(m,...a)=>m.clone().multiply(M(...a)),I=new THREE.Matrix4();
const col=(h,j=0.03)=>new THREE.Color(h).multiplyScalar(1+R(-j,j));
function hexA(h,a){const n=parseInt(h.slice(1),16);return`rgba(${n>>16&255},${n>>8&255},${n&255},${a})`}

/* ---------- soft painted textures ---------- */
function tex(S,draw){const c=document.createElement('canvas');c.width=c.height=S;const g=c.getContext('2d');draw(g,S);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(4,anisotropy);return t}
function soft(g,S,n,cols,r0,r1,a0,a1){for(let i=0;i<n;i++){const x=rng()*S,y=rng()*S,r=R(r0,r1),c=pick(cols),a=R(a0,a1);for(const ox of[-S,0,S])for(const oy of[-S,0,S]){const X=x+ox,Y=y+oy;if(X+r<0||X-r>S||Y+r<0||Y-r>S)continue;const gr=g.createRadialGradient(X,Y,0,X,Y,r);gr.addColorStop(0,hexA(c,a));gr.addColorStop(1,hexA(c,0));g.fillStyle=gr;g.fillRect(X-r,Y-r,2*r,2*r)}}}
function texWH(W,Hh,draw){const c=document.createElement('canvas');c.width=W;c.height=Hh;const g=c.getContext('2d');draw(g,W,Hh);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(4,anisotropy);return t}
function strokes(g,S,n,cols,l0,l1,w0,w1,a0,a1,ang=null){for(let i=0;i<n;i++){const x=rng()*S,y=rng()*S,l=R(l0,l1),a=ang===null?R(0,PI*2):ang+R(-0.3,0.3);g.strokeStyle=hexA(pick(cols),R(a0,a1));g.lineWidth=R(w0,w1);g.lineCap='round';g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);g.stroke()}}
const TX={
 plaster:tex(512,(g,S)=>{g.fillStyle='#fbf3e3';g.fillRect(0,0,S,S);soft(g,S,70,['#ffffff','#f3e2c2','#efe6d8','#e8dcc4','#f6ecd8'],50,160,0.22,0.5);
   strokes(g,S,520,['#fffaf0','#e6d4b2','#f0e2c8'],10,36,4,9,0.05,0.12);soft(g,S,10,['#d9c7a6'],20,60,0.12,0.22);
   for(let i=0;i<5;i++){let x=rng()*S,y=rng()*S;g.strokeStyle='rgba(150,125,95,.18)';g.lineWidth=1.2;g.beginPath();g.moveTo(x,y);for(let k=0;k<4;k++){x+=R(-10,10);y+=R(6,14);g.lineTo(x,y)}g.stroke()}}),
 stone:tex(512,(g,S)=>{g.fillStyle='#8e877c';g.fillRect(0,0,S,S);const rows=5;let y=0;for(let r=0;r<rows;r++){const h=S/rows;let x=r%2?-70:0;while(x<S){const w=R(100,180);const c=pick(['#e3ddd2','#d8d1c4','#cfc8bb','#e8e2d6','#d2cdc4','#dcd3c1']);
   for(const ox of[0,-S]){const X=x+ox+4,Y=y+4,Wd=w-8,Hh=h-8;if(X>S||X+Wd<0)continue;g.fillStyle=c;g.beginPath();g.roundRect(X,Y,Wd,Hh,14);g.fill();const gr=g.createLinearGradient(X,Y,X+Wd*0.3,Y+Hh);gr.addColorStop(0,'rgba(255,255,255,.35)');gr.addColorStop(0.5,'rgba(255,255,255,0)');gr.addColorStop(1,'rgba(70,60,50,.22)');g.fillStyle=gr;g.fill()}x+=w}y+=h}
   soft(g,S,24,['#8fae74','#f6f0e6','#9a907e'],20,70,0.08,0.18)}),
 wood:tex(256,(g,S)=>{g.fillStyle='#ece2d6';g.fillRect(0,0,S,S);soft(g,S,16,['#f8f2ea','#d8c8b6'],30,80,0.3,0.5);for(let i=0;i<26;i++){let y=rng()*S;g.strokeStyle=hexA(pick(['#9c8670','#b8a28a','#fffaf2']),R(0.25,0.5));g.lineWidth=R(1.2,3);g.beginPath();g.moveTo(0,y);for(let x=0;x<=S;x+=24){y+=R(-1.6,1.6);g.lineTo(x,y)}g.stroke()}
   for(let i=0;i<3;i++){const x=rng()*S,y=rng()*S;g.strokeStyle='rgba(110,85,60,.45)';g.lineWidth=2;g.beginPath();g.ellipse(x,y,R(8,14),R(3,5),0,0,PI*2);g.stroke()}}),
 planks:tex(256,(g,S)=>{const bw=S/4;for(let i=0;i<4;i++){const v=R(-14,14);g.fillStyle=`rgb(${236+v},${226+v},${212+v})`;g.fillRect(i*bw,0,bw,S);for(let k=0;k<5;k++){let x=i*bw+R(6,bw-6);g.strokeStyle='rgba(140,115,90,.28)';g.lineWidth=R(1,2);g.beginPath();g.moveTo(x,0);for(let y=0;y<=S;y+=24){x+=R(-0.8,0.8);g.lineTo(x,y)}g.stroke()}g.fillStyle='rgba(90,65,45,.5)';g.fillRect(i*bw,0,3,S)}}),
 tile:texWH(512,128,(g,W,Hh)=>{g.fillStyle='#6a4a3a';g.fillRect(0,0,W,Hh);const n=8,w=W/n;for(let i=0;i<n;i++){const v=R(-0.12,0.12),hu=R(-6,6);const base=[248,246,244].map(c=>Math.round(c*(1+v)));
   const gr=g.createLinearGradient(0,0,0,Hh);gr.addColorStop(0,`rgb(${base[0]+hu},${base[1]},${base[2]-hu})`);gr.addColorStop(0.7,`rgb(${base[0]-18+hu},${base[1]-20},${base[2]-22-hu})`);gr.addColorStop(1,`rgb(${base[0]-55},${base[1]-60},${base[2]-62})`);
   g.fillStyle=gr;g.beginPath();g.moveTo(i*w+3,0);g.lineTo(i*w+w-3,0);g.lineTo(i*w+w-3,Hh-18);g.quadraticCurveTo(i*w+w/2,Hh+6,i*w+3,Hh-18);g.closePath();g.fill();
   g.fillStyle='rgba(255,255,255,.22)';g.fillRect(i*w+6,4,w*0.25,Hh*0.5)}}),
 pave:tex(512,(g,S)=>{g.fillStyle='#b9a283';g.fillRect(0,0,S,S);let y=0;while(y<S){const h=Math.min(R(44,58),S-y);let x=R(0,40);const x0=x;while(x<x0+S){const l=R(52,86),v=R(-12,12),wm=rng()<0.2?10:0;
   for(const ox of[0,-S]){const X=x+ox+4,Y=y+4;g.fillStyle=`rgb(${232+v+wm},${220+v},${196+v-wm})`;g.beginPath();g.roundRect(X,Y,l-8,h-8,14);g.fill();const gr=g.createLinearGradient(0,Y,0,Y+h);gr.addColorStop(0,'rgba(255,250,240,.35)');gr.addColorStop(1,'rgba(110,90,65,.22)');g.fillStyle=gr;g.fill()}x+=l}y+=h}
   soft(g,S,26,['#9a8a6e','#f6efe0','#a8b890'],40,120,0.08,0.16)}),
 grass:tex(512,(g,S)=>{g.fillStyle='#8fc06c';g.fillRect(0,0,S,S);soft(g,S,70,['#a4cf7e','#7fb35e','#b6da8e','#86ba64'],50,160,0.3,0.55);strokes(g,S,900,['#b0d888','#6fa652'],5,12,2,3,0.15,0.35,-PI/2)}),
 glass:tex(128,(g,S)=>{const gr=g.createLinearGradient(0,0,0,S);gr.addColorStop(0,'#e8f4f6');gr.addColorStop(0.55,'#a8c8d4');gr.addColorStop(1,'#7c9fb2');g.fillStyle=gr;g.fillRect(0,0,S,S);g.fillStyle='rgba(255,255,255,.4)';g.beginPath();g.moveTo(20,0);g.lineTo(46,0);g.lineTo(-10,S);g.lineTo(-36,S);g.fill()}),
};

const kit={materials:new Map()};
const MT=Object.fromEntries(kit.materials);
function mk(k,o,uv=1){const m=new THREE.MeshStandardMaterial(Object.assign({roughness:0.9,metalness:0,vertexColors:true},o));m.userData.uv=uv;MT[k]=m;return m}
mk('plaster',{map:TX.plaster},3);mk('stone',{map:TX.stone},2.2);mk('wood',{map:TX.wood,roughness:0.85},1.2);mk('planks',{map:TX.planks},1.4);mk('tile',{map:TX.tile,roughness:0.75},1);
mk('paint',{roughness:0.8});mk('leaf',{roughness:0.95});mk('iron',{color:'#4f555c',metalness:0.5,roughness:0.5});mk('brass',{color:'#d8b45a',metalness:0.6,roughness:0.35});
mk('glass',{map:TX.glass,roughness:0.2,emissive:'#000000'},1);mk('cloth',{side:THREE.DoubleSide,roughness:0.95});mk('smoke',{roughness:1});mk('lamp',{color:'#fff1d6',emissive:'#000000'});

// Shared pigment palette: authored tint remains variation, not a second base color.
// Existing solid false windows are still opaque facade backing; real glTF glass retains Lite.
const retainedTextures=new Set(Object.values(TX)),pigmentNominal={};
if(pigment){
 const attach=(key,family,structure,nominal,brightness=1)=>{
  const m=MT[key],old=m.map,source=pigment[family];if(!source)return;
  m.map=structure&&old?pigmentWithStructure(THREE,old,source,anisotropy):source;
  retainedTextures.add(m.map);m.color.setRGB(brightness,brightness,brightness);m.needsUpdate=true;
  if(nominal)pigmentNominal[key]=new THREE.Color(nominal);
 };
 attach('plaster','plaster',false,'#f6ead0',1);
 attach('stone','stone',true,'#e3ddd2',.93);
 attach('wood','wood',false,'#7d5a3e',.68);
 attach('planks','wood',true,'#b08a62',.85);
 attach('tile','tile',true,'#d87048',.90);
 attach('iron','iron',false,'#4f555c',.70);MT.iron.roughness=.68;
 attach('brass','brass',false,null,.85);MT.brass.color.set('#d8b45a');
 attach('cloth','cloth',false,null,1);
 attach('glass','glass',false,null,1);
}
// Fountain is water, not a window. Preserve the original water appearance.
MT.water=new THREE.MeshStandardMaterial({map:TX.glass,roughness:.2,vertexColors:true});MT.water.userData.uv=1;

return {MT,TX,retainedTextures};
}

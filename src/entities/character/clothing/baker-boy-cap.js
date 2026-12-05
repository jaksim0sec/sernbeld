import {loadBakerBoyCap} from './baker-boy-cap-source.js';

// Fit an authored rigid hat to the morph-aware scalp, in head-local metres.
export function fitBakerBoyCap(head,asset){
 const right=head.anchor(78,90).position,left=head.anchor(78,270).position,
 front=head.anchor(65,0).position,back=head.anchor(95,180).position,top=head.anchor(0,0).position[1];
 let sx=(Math.abs(right[0]-left[0])+.014)/1.86,sz=(front[2]-back[2]+.016)/1.87,sy=(sx+sz)*.5;
 if(![sx,sy,sz].every(x=>Number.isFinite(x)&&x>.02&&x<.3))throw Error('Invalid hat scalp dimensions');
 let x=(right[0]+left[0])*.5,z=(front[2]+back[2])*.5,y=top+.012-(1.2223-(1.2223-.48)*.055-.4)*sy;
 const inner=asset.parts.filter(p=>p.name==='Crown lining'||p.name==='Fitted headband'),center=head.center;
 let clearance=Infinity,expansion=1;
 for(let attempt=0;attempt<4;attempt++){
  let ratio=1;clearance=Infinity;
  for(const p of inner)for(let i=0;i<p.position.length;i+=63){
   const v=[x+p.position[i]*sx-center[0],y+p.position[i+1]*sy-center[1],z+p.position[i+2]*sz-center[2]];
   const l=Math.hypot(...v),r=l>1e-6?head.radius(v):null;
   if(r===null||!Number.isFinite(r))continue;
   clearance=Math.min(clearance,l-r);ratio=Math.max(ratio,(r+.002)/l);
  }
  if(clearance>=-.002||attempt===3)break;
  const k=Math.min(1.06,ratio);expansion*=k;sx*=k;sy*=k;sz*=k;
  x=center[0]+(x-center[0])*k;y=center[1]+(y-center[1])*k;z=center[2]+(z-center[2])*k;
 }
 if(!Number.isFinite(clearance))throw Error('Could not sample scalp clearance');
 return {position:[x,y,z],scale:[sx,sy,sz],clearance,expansion,coverage:{y:y-.035*sy,slope:.1125*sy/(.95*sz),z}};
}
function indexLevel(part,cell){
 if(!cell)return part.index;
 const {position:p,normal:n,uv,index}=part,groups=new Map(),map=new Uint32Array(part.n);
 for(let i=0;i<part.n;i++){
  const k=i*3,j=i*2,key=[Math.round(p[k]/cell),Math.round(p[k+1]/cell),Math.round(p[k+2]/cell),Math.round(n[k]*3),Math.round(n[k+1]*3),Math.round(n[k+2]*3),Math.round(uv[j]*24),Math.round(uv[j+1]*24)].join(',');
  if(!groups.has(key))groups.set(key,i);map[i]=groups.get(key);
 }
 const out=[];for(let i=0;i<index.length;i+=3){const a=map[index[i]],b=map[index[i+1]],c=map[index[i+2]];if(a!==b&&b!==c&&a!==c)out.push(a,b,c);}
 return out.length?out:part.index;
}
// Batch by material, preserving every authored vertex at LOD0. Shared CPU/GPU data.
function geometryLevels(T,parts){
 const count=parts.reduce((s,p)=>s+p.n,0),position=new Float32Array(count*3),normal=new Float32Array(count*3),uv=new Float32Array(count*2),color=new Float32Array(count*3);
 let offset=0;
 for(const p of parts){position.set(p.position,offset*3);normal.set(p.normal,offset*3);uv.set(p.uv,offset*2);for(let i=0;i<p.n;i++)color.fill(Math.max(.4,Math.min(1,p.ao[i])),(offset+i)*3,(offset+i+1)*3);offset+=p.n;}
 const attributes={position:new T.BufferAttribute(position,3),normal:new T.BufferAttribute(normal,3),uv:new T.BufferAttribute(uv,2),color:new T.BufferAttribute(color,3)};
 let previous;
 return [0,.025,.065].map(cell=>{
  const arrays=parts.map(p=>indexLevel(p,cell)),N=arrays.reduce((s,a)=>s+a.length,0),index=new Uint16Array(N);
  let base=0,k=0;arrays.forEach((a,i)=>{for(const j of a)index[k++]=base+j;base+=parts[i].n;});
  const g=new T.BufferGeometry();for(const [key,value] of Object.entries(attributes))g.setAttribute(key,value);
  g.setIndex(new T.BufferAttribute(previous&&previous.length<index.length?previous:index,1));previous=g.index.array;
  g.computeBoundingBox();g.computeBoundingSphere();return g;
 });
}
async function texture(T,b64,color){
 if(typeof Image==='undefined')return null;
 const image=new Image();image.src='data:image/png;base64,'+b64;await image.decode();
 const t=new T.Texture(image);t.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace;t.needsUpdate=true;return t;
}
const pools=new WeakMap();
async function acquire(T,asset){
 let pool=pools.get(T);
 if(!pool){
  pool={users:0,promise:null};pools.set(T,pool);
  pool.promise=(async()=>{
   const groups=[];
   try{
    for(const [key,tex] of Object.entries(asset.textures)){
     const entry={levels:geometryLevels(T,asset.parts.filter(p=>p.mat===key)),textures:[],material:null};groups.push(entry);
     const map=await texture(T,tex.color,true);if(map)entry.textures.push(map);
     const normalMap=await texture(T,tex.normal,false);if(normalMap)entry.textures.push(normalMap);
     entry.material=new T.MeshStandardMaterial({color:map?0xffffff:(key==='news'?0x716053:0x54463b),map,normalMap,vertexColors:true,roughness:.93,metalness:0,side:T.DoubleSide});
    }
    return groups;
   }catch(e){for(const g of groups){g.levels.forEach(x=>x.dispose());g.textures.forEach(x=>x.dispose());g.material?.dispose();}throw e;}
  })().catch(e=>{if(pools.get(T)===pool)pools.delete(T);throw e;});
 }
 pool.users++;
 try{
  const groups=await pool.promise;
  return {groups,release(){if(--pool.users===0){for(const g of groups){g.levels.forEach(x=>x.dispose());g.textures.forEach(x=>x.dispose());g.material.dispose();}if(pools.get(T)===pool)pools.delete(T);}}};
 }catch(e){pool.users--;throw e;}
}
export function buildBakerBoyCap(T,actor){
 const object=new T.Group();object.name='clothing:hat.baker-boy-cap';
 let disposed=false,lease=null,lod=0,meshes=[],coverage=null;
 const ready=(async()=>{
  const asset=await loadBakerBoyCap();if(disposed)return;
  const fit=fitBakerBoyCap(actor.getHeadFit(),asset),acquired=await acquire(T,asset);
  if(disposed){acquired.release();return;}
  lease=acquired;
  object.position.fromArray(fit.position.map(v=>v/actor.units));object.scale.fromArray(fit.scale.map(v=>v/actor.units));
  meshes=lease.groups.map(g=>{const m=new T.Mesh(g.levels[lod],g.material);m.castShadow=true;m.receiveShadow=true;object.add(m);return m;});
  object.userData.clothingDiagnostics=fit;coverage=fit.coverage;actor.hair?.setHatCoverage?.(coverage);
 })();
 ready.catch(e=>{object.userData.clothingError=e.message;console.warn('Hat load failed',e);});
 object.userData.ready=ready;
 return {object,parent:actor.B.head,setLOD(level){lod=Math.max(0,Math.min(2,level|0));if(lease)meshes.forEach((m,i)=>m.geometry=lease.groups[i].levels[lod]);},
 dispose(){if(disposed)return;disposed=true;if(coverage)actor.hair?.setHatCoverage?.(null);object.clear();lease?.release();lease=null;}};
}

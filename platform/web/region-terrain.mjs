// Presentation-only tiles from the exact registered millimetre height row.
// Keep collision and save independent of GPU residency. Never regenerate terrain.
export async function createRegionTerrain(T,model,sceneText,meta,far,createCoarseNode=null){
 const rows=sceneText.split('\n',3),header=rows[0].split(' '),grid=rows[1].split(' ').map(Number);
 const [ox,oz,mmCell,nx,nz]=grid;
 if(header[0]!==(meta.version===14?'SBSCENE14':'SBSCENE13')||header[1]!==meta.identity||nx!==1025||nz!==1025||mmCell!==2500||
    ox!==meta.origin[0]||oz!==meta.origin[1]||nx!==meta.nx||nz!==meta.nz)throw Error('Full grid identity mismatch');
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(rows[2]))),b=>b.toString(16).padStart(2,'0')).join('');
 if(digest!==meta.terrainSha256)throw Error('Full-grid terrain digest mismatch');
 const h=Int32Array.from(rows[2].split(' '),Number);
 if(h.length!==nx*nz)throw Error('Invalid region height count');
 const old=model.scene.getObjectByName('original-grid-tile');
 if(!old?.isMesh)throw Error('Missing source terrain material');
 old.visible=false;
 const group=new T.Group();group.name='registered-region-terrain';model.scene.add(group);
 const tiles=new Map(),coarse=new Map(),cells=128,side=cells+3,cell=mmCell/1000,x0=ox/1000,z0=oz/1000,span=cells*cell;
 const coarseGeometry=createCoarseNode?.(h);
 const height=(x,z)=>h[Math.max(0,Math.min(nz-1,z))*nx+Math.max(0,Math.min(nx-1,x))]/1000;
 function create(tx,tz){
  const p=new Float32Array(side*side*3),normal=new Float32Array(p.length),color=new Float32Array(p.length),indices=new Uint16Array((side-1)*(side-1)*6);
  let i=0,k=0;
  for(let z=0;z<side;z++)for(let x=0;x<side;x++,i+=3){
   const gx=tx*cells+Math.max(0,Math.min(cells,x-1)),gz=tz*cells+Math.max(0,Math.min(cells,z-1));
   const edge=x===0||z===0||x===side-1||z===side-1;
   p[i]=x0+gx*cell;p[i+1]=height(gx,gz)-(edge?8:0);p[i+2]=z0+gz*cell;
   const dx=(height(gx+1,gz)-height(gx-1,gz))/((gx===0||gx===nx-1)?cell:2*cell),
         dz=(height(gx,gz+1)-height(gx,gz-1))/((gz===0||gz===nz-1)?cell:2*cell),n=Math.hypot(dx,1,dz);
   normal[i]=-dx/n;normal[i+1]=1/n;normal[i+2]=-dz/n;
   color[i]=.26;color[i+1]=.37;color[i+2]=.19;
  }
  for(let z=0;z<side-1;z++)for(let x=0;x<side-1;x++){const a=z*side+x;indices[k++]=a;indices[k++]=a+side;indices[k++]=a+1;indices[k++]=a+1;indices[k++]=a+side;indices[k++]=a+side+1;}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(normal,3));g.setAttribute('color',new T.BufferAttribute(color,3));g.setIndex(new T.BufferAttribute(indices,1));g.computeBoundingSphere();
  const mesh=new T.Mesh(g,old.material);mesh.receiveShadow=true;group.add(mesh);return mesh;
 }
 let last='';
 function update(p){
  const reach=far+span*.25,minX=Math.max(0,Math.floor((p[0]-reach-x0)/span)),maxX=Math.min(7,Math.floor((p[0]+reach-x0)/span)),minZ=Math.max(0,Math.floor((p[2]-reach-z0)/span)),maxZ=Math.min(7,Math.floor((p[2]+reach-z0)/span));
  const key=[minX,maxX,minZ,maxZ].join(',');if(key===last)return;last=key;
  const want=new Set();
  for(let z=minZ;z<=maxZ;z++)for(let x=minX;x<=maxX;x++){const id=x+','+z;want.add(id);if(!tiles.has(id))tiles.set(id,create(x,z));}
  for(const [id,mesh] of tiles)if(!want.has(id)){mesh.removeFromParent();mesh.geometry.dispose();tiles.delete(id);}
  if(coarseGeometry){
   const wanted=new Set();
   const visit=(tx,tz,n)=>{
    const intersects=tx<=maxX&&tx+n-1>=minX&&tz<=maxZ&&tz+n-1>=minZ;
    if(intersects){if(n===1)return;const half=n/2;for(let z=0;z<2;z++)for(let x=0;x<2;x++)visit(tx+x*half,tz+z*half,half);return;}
    const id=[tx,tz,n].join(',');wanted.add(id);
    if(!coarse.has(id)){const g=coarseGeometry(n*span,x0+tx*span,z0+tz*span),m=new T.Mesh(g,old.material);m.receiveShadow=true;m.matrixAutoUpdate=false;group.add(m);coarse.set(id,m);}
   };
   for(let z=0;z<2;z++)for(let x=0;x<2;x++)visit(x*4,z*4,4);
   for(const [id,mesh] of coarse)if(!wanted.has(id)){mesh.removeFromParent();mesh.geometry.dispose();coarse.delete(id);}
  }
 }
 return {update,get count(){return tiles.size;},get coarseCount(){return coarse.size;},get coveredTiles(){return tiles.size+[...coarse.keys()].reduce((n,k)=>n+Number(k.split(',')[2])**2,0);},dispose(){for(const mesh of [...tiles.values(),...coarse.values()])mesh.geometry.dispose();tiles.clear();coarse.clear();group.removeFromParent();old.visible=true;}};
}

// Lets a tailored outfit follow a body whose proportions changed. The outfit was
// cut on one body; every cloth vertex remembers the skin nearest to it there and
// moves with that skin, keeping its own distance. Nothing is cut anew.
import {blend,referenceSkin} from './garment-binding.js';
const CELL=.04,ARM=/upper_arm|forearm|hand|thumb|index|middle|ring|pinky/,HEAD=/^(head|neck)$/;
const kind=name=>ARM.test(name)?(name.includes('left')?1:2):HEAD.test(name)?3:0;
// The skin in the outfit's reference pose, metres above the sole.
export function referenceSurface(T,actor,out=null){
 const {matrices}=referenceSkin(T,actor),a=actor.mesh.geometry.attributes,n=actor.bodyVertexCount,p=out??new Float32Array(n*3),q=a.position.array,j=a.skinIndex.array,w=a.skinWeight.array;
 for(let i=0;i<n;i++){
  let x=0,y=0,z=0;const o=i*3,px=q[o],py=q[o+1],pz=q[o+2];
  for(let k=i*4;k<i*4+4;k++){if(!w[k])continue;const e=matrices[j[k]].elements,s=w[k]/255;x+=s*(e[0]*px+e[4]*py+e[8]*pz+e[12]);y+=s*(e[1]*px+e[5]*py+e[9]*pz+e[13]);z+=s*(e[2]*px+e[6]*py+e[10]*pz+e[14]);}
  p[o]=x;p[o+1]=y;p[o+2]=z;
 }
 return p;
}
// cloth: {position (metres), joint, weight, skirt mask}; near: neighbours kept.
export function bindToSkin(actor,skin,cloth,bones,near=12){
 const a=actor.mesh.geometry.attributes,n=actor.bodyVertexCount,grids=[0,1,2,3].map(()=>new Map()),key=(x,y,z)=>(x+512)*1048576+(y+512)*1024+z+512,cell=v=>Math.floor(v/CELL);
 for(let i=0;i<n;i++){let b=0;for(let k=1;k<4;k++)if(a.skinWeight.array[i*4+k]>a.skinWeight.array[i*4+b])b=k;
  const g=grids[kind(actor.bones[a.skinIndex.array[i*4+b]].name)],q=key(cell(skin[i*3]),cell(skin[i*3+1]),cell(skin[i*3+2]));let list=g.get(q);if(!list)g.set(q,list=[]);list.push(i);}
 // A skirt answers to the height only, so its pleats and hem stay straight: six
 // points round the body at every second centimetre, in mirrored pairs.
 const rings=[],ring=y=>rings[y]??=(()=>{const at=[];for(const list of grids[0].values())for(const s of list)if(Math.abs(skin[s*3+1]-y*.02)<.014)at.push(s);const o=[];for(const [x,z] of [[.09,.08],[.12,.02],[.09,-.05]])for(const m of [1,-1]){let b=-1,d=9;for(const s of at){const e=(skin[s*3]-m*x)**2+(skin[s*3+2]-z)**2;if(e<d){d=e;b=s;}}o.push(b);}return o;})();
 const count=cloth.position.length/3,ids=new Uint16Array(count*near),weights=new Float32Array(count*near),part=bones.map(kind);
 for(let v=0;v<count;v++){
  let b=0;for(let k=1;k<4;k++)if(cloth.weight[v*4+k]>cloth.weight[v*4+b])b=k;
  const g=grids[part[cloth.joint[v*4+b]]],x=cloth.position[v*3],y=cloth.position[v*3+1],z=cloth.position[v*3+2],cx=cell(x),cy=cell(y),cz=cell(z),loose=cloth.skirt[v]>200;
  if(loose){const u=Math.max(4,y/.02),i=Math.floor(u),t=u-i;[...ring(i),...ring(i+1)].forEach((s,k)=>{ids[v*near+k]=Math.max(0,s);weights[v*near+k]=s<0?0:(k<6?1-t:t)/6;});continue;}
  let found=[];
  for(let r=1;r<9;r++){
   found=[];for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++)for(let k=-r;k<=r;k++){const list=g.get(key(cx+i,cy+j,cz+k));if(list)for(const s of list){const d=(skin[s*3]-x)**2+(skin[s*3+1]-y)**2+(skin[s*3+2]-z)**2;if(d<=(r*CELL)**2)found.push([d,s]);}}
   if(found.length>=near)break;
  }
  found.sort((p,q)=>p[0]-q[0]);
  const use=found.slice(0,near),s2=2*(part[cloth.joint[v*4+b]]===3?.03:near>12?.03:.016)**2;let sum=0;
  use.forEach((f,i)=>{if(!f)return;const w=Math.exp(-(f[0]-use[0][0])/s2);ids[v*near+i]=f[1];weights[v*near+i]=w;sum+=w;});
  if(!sum)throw Error('Cloth without skin');for(let i=0;i<near;i++)weights[v*near+i]/=sum;
 }
 const head=Uint8Array.from({length:count},(_,v)=>{let b=0;for(let k=1;k<4;k++)if(cloth.weight[v*4+k]>cloth.weight[v*4+b])b=k;return part[cloth.joint[v*4+b]]===3?1:0;});
 return {near,ids,weights,head};
}
// Sizes shrink or grow with the body's own scale; the rest follows the skin.
// Caps and hair also follow the size of the head.
export function followSkin({near,ids,weights,head},rest,from,to,{scale=1,headScale=1},out){
 for(let v=0,k=0;v<rest.length;v+=3){const size=head[v/3]?scale*headScale:scale;
  let ax=0,ay=0,az=0,bx=0,by=0,bz=0;
  for(let i=0;i<near;i++,k++){const w=weights[k];if(!w)continue;const s=ids[k]*3;ax+=w*from[s];ay+=w*from[s+1];az+=w*from[s+2];bx+=w*to[s];by+=w*to[s+1];bz+=w*to[s+2];}
  out[v]=bx+(rest[v]-ax)*size;out[v+1]=by+(rest[v+1]-ay)*size;out[v+2]=bz+(rest[v+2]-az)*size;
 }
 return out;
}

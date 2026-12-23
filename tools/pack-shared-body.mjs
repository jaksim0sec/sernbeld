// Reference model export (parts.json: torso, limbs, chest, face) -> the game's
// compact shared body. The chest becomes a displacement of the torso surface, so
// one mesh serves every body. Run fit-shared-garments.mjs afterwards.
//   node tools/pack-shared-body.mjs <parts.json>
import {readFileSync,writeFileSync} from 'node:fs';import {gunzipSync,gzipSync} from 'node:zlib';
if(!process.argv[2])throw Error('Usage: node tools/pack-shared-body.mjs <parts.json>');
const A=JSON.parse(readFileSync(process.argv[2])),un=(s,C)=>{const b=gunzipSync(Buffer.from(s,'base64'));return new C(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));};
const t=un(A.torso.p,Float32Array),f=un(A.torso.f,Uint32Array),n=t.length/3,disp=new Float32Array(n*3),head=un(A.torso.h,Uint8Array),arm=un(A.torso.w,Uint8Array);
for(const side of ['left','right']){
 const p=un(A[side].p,Float32Array),b=un(A[side].b,Float32Array),ix=un(A[side].f,Uint32Array),c=[0,0,0];for(let i=0;i<b.length;i++)c[i%3]+=b[i]/(b.length/3);c[2]-=.045;
 let hit=0;for(let v=0;v<n;v++){
  if(head[v]>127||arm[v]>200)continue;const d=[0,1,2].map(k=>t[v*3+k]-c[k]);if(d[2]<.004||Math.hypot(...d)>.13)continue;let best=0;
  for(let i=0;i<ix.length;i+=3){const [q,r,s]=[0,1,2].map(j=>[0,1,2].map(k=>p[ix[i+j]*3+k]-c[k])),e1=r.map((x,k)=>x-q[k]),e2=s.map((x,k)=>x-q[k]),h=[d[1]*e2[2]-d[2]*e2[1],d[2]*e2[0]-d[0]*e2[2],d[0]*e2[1]-d[1]*e2[0]],a=e1[0]*h[0]+e1[1]*h[1]+e1[2]*h[2];if(Math.abs(a)<1e-14)continue;const S=q.map(x=>-x),u=(S[0]*h[0]+S[1]*h[1]+S[2]*h[2])/a;if(u<-1e-4||u>1.0001)continue;const Q=[S[1]*e1[2]-S[2]*e1[1],S[2]*e1[0]-S[0]*e1[2],S[0]*e1[1]-S[1]*e1[0]],w=(d[0]*Q[0]+d[1]*Q[1]+d[2]*Q[2])/a;if(w<-1e-4||u+w>1.0001)continue;const T=(e2[0]*Q[0]+e2[1]*Q[1]+e2[2]*Q[2])/a;best=Math.max(best,T);}
  if(best>1){hit++;const m=(best-1);if(m*Math.hypot(...d)>Math.hypot(disp[v*3],disp[v*3+1],disp[v*3+2]))for(let k=0;k<3;k++)disp[v*3+k]=d[k]*m;}
 }if(!hit)throw Error('Chest '+side+' does not cover the torso');
}
// ease the rim: a few passes over the displacement only
const nb=Array.from({length:n},()=>new Set());for(let i=0;i<f.length;i+=3)for(let k=0;k<3;k++){nb[f[i+k]].add(f[i+(k+1)%3]);nb[f[i+k]].add(f[i+(k+2)%3]);}
const act=[];for(let v=0;v<n;v++)if([v,...nb[v]].some(q=>disp[q*3]||disp[q*3+1]||disp[q*3+2]))act.push(v);
for(let pass=0;pass<6;pass++){const o=disp.slice();for(const v of act)for(let k=0;k<3;k++){let s=0;for(const q of nb[v])s+=o[q*3+k];disp[v*3+k]=o[v*3+k]*.5+s/nb[v].size*.5;}}
const ids=[];for(let v=0;v<n;v++)if(Math.hypot(disp[v*3],disp[v*3+1],disp[v*3+2])>1e-5)ids.push(v);
const enc=a=>gzipSync(Buffer.from(a.buffer,a.byteOffset,a.byteLength),{level:9}).toString('base64');
const chest={v:enc(Uint32Array.from(ids)),d:enc(Float32Array.from(ids.flatMap(v=>[...disp.subarray(v*3,v*3+3)])))};
const {p,w,h,j,g}=A.torso,out={version:1,torso:{p,p0:A.orig.p,w,h,j,g},limbs:{p:A.rest.p,k:A.rest.k},chest,face:A.face};
const buf=gzipSync(JSON.stringify(out),{level:9});writeFileSync('assets/models/characters/shared-body-v1.json.gz',buf);console.log('Shared body',buf.length,'bytes,',ids.length,'chest vertices');

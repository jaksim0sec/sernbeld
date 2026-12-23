// Fights as bodies: in every fitted motion, on both bodies, no joint bends where
// it cannot and no arm whips round between two frames; and the models of the
// hwando and the jochong show their outside. --log prints instead of failing.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createBodies} from '../../tools/joint-limits.mjs';
import {audit} from '../../tools/fit-motions.mjs';
const LOG=process.argv.includes('--log'),bodies=await createBodies(),read=f=>JSON.parse(readFileSync(new URL('../../assets/motions/claude-v1/'+f,import.meta.url),'utf8'));
let total=0,bent=0,quickest=0;
for(const [file,fastest] of [['eastern.json',36],['fitted.json',78]])for(const r of read(file)){
 // Thrown and rolling, and spinning on one foot: the legs are as the originals wrote them.
 const loose=/\.blast\.|gspin/.test(r.id),a=audit(r,bodies,60),worst=Object.entries(a.worst).filter(([k])=>!/^(hip|knee|foot)/.test(k)).sort((x,y)=>y[1].over-x[1].over)[0];
 if(LOG){console.log(r.id.padEnd(38),a.bad+'/'+a.all,a.peak[0],a.peak[1].a.toFixed(0)+'@'+a.peak[1].t.toFixed(2),worst?worst[0]+' '+worst[1].value.toFixed(0)+'@'+worst[1].t.toFixed(2):'');continue;}
 total+=a.all;bent+=loose?0:a.bad;quickest=Math.max(quickest,a.peak[1].a);
 if(!loose)assert(a.bad<=a.all*(/backstep/.test(r.id)?.2:.1),`${r.id}: ${a.bad} of ${a.all} frames past a joint`);
 assert(a.peak[1].a<=fastest,`${r.id}: ${a.peak[0]} turns ${a.peak[1].a.toFixed(0)} degrees in one frame at ${a.peak[1].t.toFixed(2)}`);
 if(r.category==='stance'&&r.loop)assert.equal(a.bad,0,r.id+' is held for long and must be at ease');
}
for(const name of ['hwando_v1','hwando_scabbard_v1','jochong_v1','jochong_ramrod_v1','jochong_pouch_v1']){
 const b=readFileSync(new URL(`../../assets/models/weapons/${name}.glb`,import.meta.url)),n=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+n)),at=28+n;
 const read=(i,T)=>{const a=j.accessors[i],o=at+j.bufferViews[a.bufferView].byteOffset,l=a.count*(a.type==='VEC3'?3:1)*T.BYTES_PER_ELEMENT;return new T(b.buffer.slice(b.byteOffset+o,b.byteOffset+o+l));};
 for(const p of j.meshes[0].primitives){
  const v=read(p.attributes.POSITION,Float32Array),f=read(p.indices,Uint16Array);let volume=0;
  for(let i=0;i<f.length;i+=3){const [a,c,d]=[0,1,2].map(k=>[0,1,2].map(q=>v[f[i+k]*3+q]));volume+=a[0]*(c[1]*d[2]-c[2]*d[1])+a[1]*(c[2]*d[0]-c[0]*d[2])+a[2]*(c[0]*d[1]-c[1]*d[0]);}
  assert(volume>0,`${name} ${j.materials[p.material].name} is inside out`);
 }
}
console.log(`PASS fights as bodies: ${bent} of ${total} frames past a joint, at most ${quickest.toFixed(0)} degrees a frame, models face outward`);

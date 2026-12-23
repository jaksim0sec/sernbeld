// The rig the game draws: studio-v1 topology, weights and 47 bones with the shape
// of the shared body. Read-only extraction, no alternate skeleton.
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {applySharedBody,decodeSharedBody} from '../../src/entities/character/shared-body.js';
const root=new URL('../../',import.meta.url),out=new URL('native/shared-runtime/build/authority-rig/',root);
mkdirSync(out,{recursive:true});
const raw=readFileSync(new URL('assets/models/characters/studio-v1.json.gz',root));
const shape=readFileSync(new URL('assets/models/characters/shared-body-v1.json.gz',root));
const source=applySharedBody(JSON.parse(gunzipSync(raw)),await decodeSharedBody(JSON.parse(gunzipSync(shape)))),sha=createHash('sha256').update(raw).update(shape).digest('hex');
const T=new Function(readFileSync(new URL('src/vendor/three-gltf.part.js',root),'utf8')+';return three_module_exports;')();
const unpack=(s,Type)=>{if(ArrayBuffer.isView(s))return s;const a=Uint8Array.from(Buffer.from(s,'base64'));return new Type(a.buffer);};
for(const body of ['male','female']){
  const d=source.bodies[body],bones=d.bones;
  assert.equal(bones.length,47);
  const ids=new Map(bones.map((b,i)=>[b.id,i]));assert.equal(ids.size,47);
  const rig=[['SBRIG1',sha,body,bones.length].join(' ')];
  const nodes=bones.map(b=>{const o=new T.Bone();o.name=b.id;return o;});
  const model=new T.Group();
  bones.forEach((b,i)=>{
    const p=ids.get(b.parent)??-1;assert(b.pivot.length===3&&b.pivot.every(Number.isFinite));
    rig.push([b.id,p,...b.pivot.map(x=>x/1428)].join(' '));
    nodes[i].position.fromArray(b.pivot.map((x,k)=>(x-(p<0?0:bones[p].pivot[k]))/1428));
    (nodes[p]??model).add(nodes[i]);
  });
  model.updateMatrixWorld(true);
  const inverses=nodes.map(n=>n.matrixWorld.clone().invert());
  const local=nodes.map((n,i)=>{n.quaternion.setFromEuler(new T.Euler((i%5-2)*.09,(i%7-3)*.05,(i%3-1)*.08,'YXZ'));return n.quaternion.toArray();});
  model.updateMatrixWorld(true);
  const rows=nodes.map((n,i)=>[...local[i],...n.getWorldPosition(new T.Vector3()).toArray(),...n.getWorldQuaternion(new T.Quaternion()).toArray()].join(' '));
  const p=unpack(d.p,Int16Array),fit=unpack(d.face.fitted,Float32Array),idx=unpack(d.f,d.indexType==='Uint32Array'?Uint32Array:Uint16Array);
  const ji=unpack(d.wi,Uint8Array),ww=unpack(d.ww,Uint8Array),sample=[];
  for(const part of d.parts){
    const palette=part.skin.map(n=>ids.get(n)??0);
    for(let k=0;k<Math.min(8,part.count);k++){
      const v=idx[part.start+Math.floor(k*part.count/Math.min(8,part.count))];
      const rest=Array.from({length:3},(_,j)=>{
        const fitted=v*3+j-d.face.start*3;
        return (fitted>=0&&fitted<fit.length?fit[fitted]:p[v*3+j])/(32*1428);
      });
      const joints=Array.from(ji.slice(v*4,v*4+4),j=>palette[j]??0),weights=Array.from(ww.slice(v*4,v*4+4));
      assert(rest.every(Number.isFinite)&&joints.length===4&&weights.length===4);
      const pos=new T.Vector3(),r=new T.Vector3(...rest);
      for(let i=0;i<4;i++)pos.addScaledVector(r.clone().applyMatrix4(inverses[joints[i]]).applyMatrix4(nodes[joints[i]].matrixWorld),weights[i]/255);
      sample.push([...rest,...joints,...weights,...pos.toArray()].join(' '));
    }
  }
  assert(sample.length>20);
  writeFileSync(new URL(body+'.rig',out),rig.join('\n')+'\n');
  writeFileSync(new URL(body+'.oracle',out),[...rows,String(sample.length),...sample].join('\n')+'\n');
  console.log('Extracted',body,bones.length,'bones,',sample.length,'source skin samples, sha256',sha);
}

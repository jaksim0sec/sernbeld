// Independent geometry oracle: execute the original placement expressions
// and original indexed profile geometry, not the converted shared scene.
// Then drive the real original Player on that geometry and the native probe
// on its exported scene. Retain raw authored precision in the JS oracle.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createOriginalWorld} from './original-world.mjs';
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const source=read('src/gameplay/gameplay.part.js'),vendor=read('src/vendor/three-gltf.part.js');
const cut=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i);assert(i>=0&&j>i,a);return source.slice(i,j);};
const {T,labProfileGeometry,renderedCollisionTriangles}=new Function(vendor+'\n'+cut('function renderedCollisionTriangles(','function curvedLabGeometry(')+'\nreturn {T:three_module_exports,labProfileGeometry,renderedCollisionTriangles};')();
const original=new Map(),specs=[];
const place=(name,mat,shape,position,rotation=[0,0,0],scale=[1,1,1])=>{
 const o=new T.Mesh(labProfileGeometry(shape.sections,shape.width));
 o.position.set(...position);o.rotation.set(...rotation);o.scale.set(...scale);o.updateMatrixWorld(true);
 const id=name.includes('continuous')?2:4+specs.length;
 const triangles=renderedCollisionTriangles(o.geometry,o.matrixWorld);
 original.set(id,triangles);specs.push({id,name,position,shape,rotation});o.geometry.dispose();
 return o;
};
new Function('place','surfacePolicy','slopeMat',cut('const ramps=[30,45,60]','const wall=')+cut('const rampMeshes=[];','  solid("motion-lab-wall-90"'))(place,()=>({}),null);
new Function('place','surfacePolicy','slopeMat',cut('const curve=','const curveTriangles='))(place,()=>({}),null);
const [probe,content]=process.argv.slice(2),scene=content+'/lab/scene.txt';
const query=cmd=>JSON.parse(execFileSync(probe,[scene],{input:cmd+'\n',encoding:'utf8',maxBuffer:128*1024*1024}));
const dump=query('dump');
for(const [id,tris] of original){
 const raw=tris.map(t=>[id,1,1,...t.flat().map(x=>Math.round(x*1000))]);
 const expected=raw.filter(f=>{const a=f.slice(3,6),b=f.slice(6,9),c=f.slice(9,12),u=b.map((x,k)=>x-a[k]),v=c.map((x,k)=>x-a[k]);return Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])>=1;});
 assert.deepEqual(dump.faces.filter(f=>f[0]===id),expected,'source profile triangles/order differ for '+id);
}
assert.equal(dump.patches.length,2,'rendered ramp was also duplicated as terrain');
console.log('PASS original closed profile registration',JSON.stringify(specs.map(x=>({id:x.id,name:x.name,triangles:original.get(x.id).length}))));
const w=createOriginalWorld(dump,{authoredTraversal:true,originalMeshes:original});
const cases=[];
for(const spec of specs.filter(x=>x.id>=4)){
 const [x,,z]=spec.position,run=spec.shape.sections[1][0],half=spec.shape.width/2;
 // Both lateral approaches at mid-height: cannot cross a visible side at
 // ground level. Original geometric behavior, not a walk/climb label.
 for(const sign of [-1,1])cases.push({name:spec.name+' side '+sign,x:x+sign*(half+1.2),z:z-run*.65,dx:-sign,dz:0,n:150,hold:120,side:{axis:0,edge:x+sign*half,sign,top:3.9}});
 cases.push({name:spec.name+' uphill and stop',x,z:z+1.2,dx:0,dz:1,n:900,hold:Math.ceil((run+2.2)/2.6*60)+(spec.id===6?450:0),top:6});
}
for(const sign of [-1,1])cases.push({name:'continuous curve side '+sign,x:37,z:sign*4.2,dx:0,dz:sign,n:150,hold:120,side:{axis:2,edge:sign*3,sign,top:3.1}});
cases.push({name:'recording curve uphill and stop',x:30.8,z:.45,dx:1,dz:0,n:500,hold:330,top:4.6});
let failures=0;
for(const c of cases){
 const p=w.player(c.x,null,c.z),start=p.pos.toArray(),moves=Array.from({length:c.n},(_,i)=>[i<c.hold?c.dx:0,i<c.hold?c.dz:0,0,0]);
 const cpp=query('V '+start.join(' ')+' '+(+p.onGround)+' '+moves.length+' '+moves.map(m=>m.join(' ')).join(' '));
 let first=null,maxRoot=0,minSP=12000,jsTop=false,cppTop=false,jsCross=false,cppCross=false,jsMaxY=0,cppMaxY=0;
 const cross=(r)=>c.side&&r[1]<c.side.top-.02&&(r[c.side.axis]-c.side.edge)*c.side.sign<-.002;
 for(const [i,m] of moves.entries()){
  p.advance(1/60,w.input(m[0],m[1],false,false),[]);
  const root=p.pos.toArray(),b=cpp[i],err=Math.hypot(...root.map((x,k)=>x-b.root[k])),a=p.traversal;
  const jsKind=a?{mantle:1,latch:2,climb:3,crest:4}[a.kind]:0;
  jsCross||=!!cross(root);cppCross||=!!cross(b.root);
  jsMaxY=Math.max(jsMaxY,root[1]);cppMaxY=Math.max(cppMaxY,b.root[1]);minSP=Math.min(minSP,b.stamina);
  if(c.top){jsTop||=p.onGround&&Math.abs(root[1]-c.top)<.003;cppTop||=!!b.ground&&Math.abs(b.root[1]-c.top)<.003;}
  maxRoot=Math.max(maxRoot,err);
  if(!first&&(err>.002||+p.onGround!==b.ground||jsKind!==(b.action?.kind??0)))first={tick:i,err,jsRoot:root,cppRoot:b.root,jsKind,cppAction:b.action,jsGround:p.onGround,cppGround:b.ground,sp:b.stamina};
 }
 const result={name:c.name,first,maxRoot,jsCross,cppCross,jsTop,cppTop,jsMaxY,cppMaxY,minSP};
 console.log('AUTHORED_PROFILE_RESULT '+JSON.stringify(result));
 if(first||jsCross||cppCross||(jsTop&&!cppTop))failures++;
}
assert.equal(failures,0,'actual original profile movement differs; do not call the geometry fix full physics parity');

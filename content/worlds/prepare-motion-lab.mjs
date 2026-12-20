import {sceneHeader} from './scene-header.mjs';
// Derive render and collision coordinates from the actual legacy authoring.
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const root=new URL('../../',import.meta.url),out=new URL('native/shared-runtime/build/authority-content/lab/',root);
const src=readFileSync(new URL('src/gameplay/gameplay.part.js',root),'utf8'),region=readFileSync(new URL('src/world/region.part.js',root),'utf8');
const block=src.slice(src.indexOf('function createMotionLabFixtures(scene)'),src.indexOf('function explainSkillError'));
const a=block.indexOf('const pool='),b=block.indexOf('const dummy=');assert(a>=0&&b>a);
const player=region.slice(region.indexOf('var PLAYER ='),region.indexOf('var ring ='));
const {pool,stairs,ramps,wall,ledges}=new Function(player+block.slice(a,b)+';return {pool,stairs,ramps,wall,ledges};')();
const hash=x=>createHash('sha256').update(x).digest('hex'),mm=x=>Math.round(x*1000),m=x=>x/1000;
const boxes=[],patches=[],water=[],primitives=[],faces=[];
const colors={floor:[.17,.20,.23,1],slope:[.35,.43,.49,1],ledge:[.43,.35,.25,1],step:[.38,.43,.47,1],pool:[.10,.25,.31,1],water:[.03,.31,.45,.64]};
function quad(p,a,b,c,d){p.push(...a,...b,...c,...a,...c,...d);}
function primitive(name,color,positions){primitives.push({name,color,positions});}
function solid(name,x,z,w,d,h,y=0,climbable=true,color=colors.ledge){
 const q=[mm(x-w/2),mm(y),mm(z-d/2),mm(x+w/2),mm(y+h),mm(z+d/2),+climbable];boxes.push(q);
 const [x0,y0,z0,x1,y1,z1]=q.slice(0,6).map(m),p=[];
 const A=[x0,y0,z0],B=[x1,y0,z0],C=[x1,y0,z1],D=[x0,y0,z1],E=[x0,y1,z0],F=[x1,y1,z0],G=[x1,y1,z1],H=[x0,y1,z1];
 quad(p,E,H,G,F);quad(p,A,B,C,D);quad(p,A,E,F,B);quad(p,D,C,G,H);quad(p,A,D,H,E);quad(p,B,F,G,C);
 primitive(name,color,p);
}
function patch(name,x0,z0,x1,z1,h0,h1,axis,color,wallBase=null){
 const q=[mm(x0),mm(z0),mm(x1),mm(z1),mm(h0),mm(h1),axis];patches.push(q);
 const [a,b,c,d,e,f]=q.slice(0,6).map(m),A=[a,e,b],B=[c,axis?e:f,b],C=[c,f,d],D=[a,axis?f:e,d],p=[];
 quad(p,A,D,C,B);
 if(wallBase!==null)for(const [u,v] of [[A,B],[B,C],[C,D],[D,A]])if(u[1]!==wallBase||v[1]!==wallBase)quad(p,u,v,[v[0],wallBase,v[2]],[u[0],wallBase,u[2]]);
 primitive(name,color,p);
}
function plane(name,x0,z0,x1,z1,y,color){const p=[];quad(p,[x0,y,z0],[x0,y,z1],[x1,y,z1],[x1,y,z0]);primitive(name,color,p);}
const extent=90;
plane('floor-west',-extent,-extent,pool.minX,extent,0,colors.floor);
plane('floor-east',pool.maxX,-extent,extent,extent,0,colors.floor);
plane('floor-north',pool.minX,-extent,pool.maxX,pool.minZ,0,colors.floor);
plane('floor-south',pool.minX,pool.maxZ,pool.maxX,extent,0,colors.floor);
const end=pool.maxX-pool.entry;
patch('pool-bottom',pool.minX,pool.minZ,end,pool.maxZ,pool.bottom,pool.bottom,0,colors.pool);
patch('pool-entry',end,pool.minZ,pool.maxX,pool.maxZ,pool.bottom,0,0,colors.pool);
water.push([pool.minX,pool.minZ,pool.maxX,pool.maxZ,pool.surface].map(mm));
plane('pool-water',pool.minX,pool.minZ,pool.maxX,pool.maxZ,pool.surface,colors.water);
// The original ramps are closed profile meshes, not heightfield patches.
solid('wall-90',wall.x,wall.z,wall.width,wall.depth,wall.height,0,true,colors.slope);
for(let i=0;i<stairs.count;i++)solid('stair-'+i,stairs.x,stairs.z+(i+.5)*stairs.run,stairs.width,stairs.run,(i+1)*stairs.rise,0,true,colors.step);
solid('stair-landing',stairs.x,stairs.z+stairs.count*stairs.run+2,stairs.width,4,stairs.count*stairs.rise,0,true,colors.step);
for(const l of ledges)solid('ledge-'+l.id,l.x,l.z,l.width,l.depth,l.height);
const pa=block.indexOf('const poolClimbs='),pb=block.indexOf('for(const {x,z,top} of poolClimbs)');
assert(pa>=0&&pb>pa);
const poolClimbs=new Function('pool',block.slice(pa,pb)+';return poolClimbs;')(pool);
for(const {x,z,top} of poolClimbs)solid('pool-climb-'+top,x,z,4,2,top-pool.bottom,pool.bottom);
// Extract the original mesh-only box and the continuous profile. Use their
// rendered triangles verbatim for collision, without a primitive proxy.
const ma=block.indexOf('const mantle='),mb=block.indexOf('const target=',ma);
const ca=block.indexOf('const curve='),cb=block.indexOf('const curveTriangles=',ca);
assert(ma>=0&&mb>ma&&ca>=0&&cb>ca);
const extract=(code,key)=>new Function('place','surfacePolicy','ledgeMat','slopeMat',code+';return '+key+';')((name,mat,shape,position)=>({name,shape,position}),()=>({}),null,null);
const mantleObject=extract(block.slice(ma,mb),'mantleObject'),curveObject=extract(block.slice(ca,cb),'curveObject');
function addMesh(name,p,color,source){
 const clean=[];
 for(let i=0;i<p.length;i+=9){
  const q=p.slice(i,i+9).map(mm),a=q.slice(0,3),b=q.slice(3,6),c=q.slice(6,9);
  const u=b.map((x,k)=>x-a[k]),v=c.map((x,k)=>x-a[k]);
  if(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])<1)continue;
  faces.push([source,1,1,...q]);clean.push(...q.map(m));
 }
 primitive(name,color,clean);
}
{
 const {shape,position}=mantleObject,[w,h,d]=shape.size,[x,y,z]=position;
 solid(mantleObject.name,x,z,w,d,h,y-h/2,true);boxes.pop();
 const item=primitives.pop();addMesh(item.name,item.positions,item.color,1);
}
// Execute the exact authoring geometry functions, including the legacy
// Perlin-deformed rock and its nonuniform rotated world transform.
const vendor=readFileSync(new URL('src/vendor/three-gltf.part.js',root),'utf8');
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert(i>=0&&j>i,a);return s.slice(i,j);};
const noise=cut(region,'function mulberry32','function fbm');
const geometries=new Function(vendor+'\n'+noise+'\n'+cut(src,'function rockGeometry(','function rockMaterial(')+'\n'+cut(src,'function renderedCollisionTriangles(','function curvedLabGeometry(')+'\nreturn {T:three_module_exports,rockGeometry,labProfileGeometry,renderedCollisionTriangles};')();
const {T,rockGeometry,labProfileGeometry,renderedCollisionTriangles}=geometries;
function authoredMesh(name,geometry,position,rotation,scale,color,source){
 const o=new T.Mesh(geometry);o.position.set(...position);o.rotation.set(...rotation);o.scale.set(...scale);o.updateMatrixWorld(true);
 addMesh(name,renderedCollisionTriangles(geometry,o.matrixWorld).flat(2),color,source);
 geometry.dispose();
}
authoredMesh(curveObject.name,labProfileGeometry(curveObject.shape.sections,curveObject.shape.width),curveObject.position,[0,0,0],[1,1,1],colors.slope,2);
const rock=new Function(cut(block,'const rock=','const rockObject=')+'return rock;')();
authoredMesh('motion-lab-irregular-rock',rockGeometry(101+rock.v*17),[rock.x,rock.y,rock.z],[rock.tilt,rock.rot,rock.tilt*.6],[rock.s*1.15,rock.s,rock.s],colors.ledge,3);
assert(faces.filter(f=>f[0]===3).length>40);
// Execute the actual original placement expression with its authored
// transform. The same triangles own support, boundary, climb and rendering.
// No top-only terrain conversion or decorative-only wall faces.
const ra=block.indexOf('const rampMeshes=[];'),rb=block.indexOf('  solid("motion-lab-wall-90"',ra);
assert(ra>=0&&rb>ra,'Original ramp placement boundary');
let rampSource=4;
new Function('ramps','place','surfacePolicy','slopeMat',block.slice(ra,rb))(
 ramps,(name,mat,shape,position,rotation,scale)=>{
  assert.equal(shape.type,'profile');
  authoredMesh(name,labProfileGeometry(shape.sections,shape.width),position,rotation,scale,colors.slope,rampSource++);
  return {name};
 },()=>({}),null);
assert.equal(rampSource,7);
assert.equal(patches.length,2,'Only the actual pool heightfield belongs in patches');
const doc={asset:{version:'2.0',generator:'SERNBELD motion lab subset'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],accessors:[],bufferViews:[],buffers:[{byteLength:0}]};
const chunks=[];let offset=0;
function attribute(a){
 const buf=Buffer.alloc(a.length*4);a.forEach((x,i)=>buf.writeFloatLE(x,i*4));
 const id=doc.bufferViews.length;doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:buf.length,target:34962});chunks.push(buf);offset+=buf.length;
 const ac={bufferView:id,componentType:5126,count:a.length/3,type:'VEC3',min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};
 for(let i=0;i<a.length;i++){ac.min[i%3]=Math.min(ac.min[i%3],Math.fround(a[i]));ac.max[i%3]=Math.max(ac.max[i%3],Math.fround(a[i]));}
 doc.accessors.push(ac);return doc.accessors.length-1;
}
for(const item of primitives){
 const p=item.positions,n=[];
 for(let i=0;i<p.length;i+=9){
  const u=[p[i+3]-p[i],p[i+4]-p[i+1],p[i+5]-p[i+2]],v=[p[i+6]-p[i],p[i+7]-p[i+1],p[i+8]-p[i+2]];
  const a=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...a);
  for(let k=0;k<3;k++)n.push(...a.map(x=>l?x/l:0));
 }
 const material=doc.materials.length;
 doc.materials.push({name:item.name,pbrMetallicRoughness:{baseColorFactor:item.color,metallicFactor:0,roughnessFactor:1},doubleSided:true,...(item.color[3]<1?{alphaMode:'BLEND'}:{})});
 const mesh=doc.meshes.length;doc.meshes.push({name:item.name,primitives:[{attributes:{POSITION:attribute(p),NORMAL:attribute(n)},material,mode:4}]});doc.scenes[0].nodes.push(doc.nodes.length);doc.nodes.push({mesh,name:item.name});
}
doc.buffers[0].byteLength=offset;
let json=Buffer.from(JSON.stringify(doc));json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
const bin=Buffer.concat(chunks),header=Buffer.alloc(12),jh=Buffer.alloc(8),bh=Buffer.alloc(8);
header.writeUInt32LE(0x46546c67);header.writeUInt32LE(2,4);header.writeUInt32LE(12+8+json.length+8+bin.length,8);
jh.writeUInt32LE(json.length);jh.writeUInt32LE(0x4e4f534a,4);bh.writeUInt32LE(bin.length);bh.writeUInt32LE(0x004e4942,4);
const glb=Buffer.concat([header,jh,json,bh,bin]),data={version:6,source:'src/gameplay/gameplay.part.js#createMotionLabFixtures',sourceSha256:hash(block),glbSha256:hash(glb),spawn:[0,6000],boxes,patches,water,faces};
const id=hash(JSON.stringify(data));mkdirSync(out,{recursive:true});writeFileSync(new URL('world.glb',out),glb);
writeFileSync(new URL('scene.json',out),JSON.stringify({...data,identity:id,excluded:['training dummy','full production world']},null,2));
writeFileSync(new URL('scene.txt',out),[sceneHeader(id,glb.length,boxes.length),...boxes.map(b=>b.join(' ')),'-90000 -90000 90000 3 3','0 0 0 0 0 0 0 0 0',String(water.length),...water.map(w=>w.join(' ')),[...data.spawn,patches.length,0].join(' '),...patches.map(p=>p.join(' ')),String(faces.length),...faces.map(f=>f.join(' '))].join('\n')+'\n');
console.log('Source-derived motion lab',boxes.length,'boxes',patches.length,'patches',glb.length,'bytes',id);

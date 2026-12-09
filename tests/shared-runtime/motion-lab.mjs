import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import factory from '../../native/shared-runtime/build/authority-wasm/authority_preview.mjs';
import {openAuthority} from '../../platform/web/host.mjs';
const dir=new URL('../../native/shared-runtime/build/authority-content/lab/',import.meta.url),scene=readFileSync(new URL('scene.txt',dir),'utf8'),glb=readFileSync(new URL('world.glb',dir));
const data=JSON.parse(readFileSync(new URL('scene.json',dir),'utf8'));assert.equal(data.patches.length,2);for(const id of [4,5,6])assert(data.faces.filter(f=>f[0]===id).length>=20,'closed authored ramp mesh missing');assert.equal(data.water.length,1);assert(data.faces.length>12);assert(data.faces.filter(f=>f[0]===3).length>40,'original rock triangles missing');
const host=await openAuthority(factory,scene,glb,{secret:[91,0]});
try{
 let p=host.state();assert.deepEqual(p.slice(0,3),[0,0,6]);
 for(let i=0;i<49;i++)p=host.step(1,0);
 for(let i=0;i<180;i++){p=host.step(0,-1);if(p[1]>.4)break;}
 assert(p[1]>.4&&p[8]===1,JSON.stringify(p));
 const save=host.save();assert(host.restore(save));assert.deepEqual(host.state(),p);
 // Return north of the ledges, then travel west into the original pool.
 for(let i=0;i<60;i++)p=host.step(0,1);
 for(let i=0;i<380;i++){p=host.step(-1,0,true);if(p[10])break;}
 assert(p[10]===1,JSON.stringify(p));
 console.log('PASS integrated original motion-lab ledge and swimming',JSON.stringify(p));
}finally{host.close();}
// Mesh-only ledge: travel east from spawn, then approach its south face.
const meshHost=await openAuthority(factory,scene,glb,{secret:[91,0]});
try{
 let p;for(let i=0;i<60;i++)p=meshHost.step(0,-1);
 for(let i=0;i<60;i++)p=meshHost.step(0,0);
 for(let i=0;i<263;i++)p=meshHost.step(1,0,true);
 for(let i=0;i<60;i++)p=meshHost.step(0,0);
 const start=p.slice(0,3);
 let active=false,landed=false;
 for(let i=0;i<280;i++){p=meshHost.step(0,-1);active||=p[12]===1;landed||=active&&p[8]===1&&Math.abs(p[1]-1)<.002;}
 assert(start[0]>30.8&&start[0]<33.2&&active&&landed,JSON.stringify({start,p,active,landed}));
 console.log('PASS original mesh-only ledge mantle and landing',JSON.stringify(p));
}finally{meshHost.close();}

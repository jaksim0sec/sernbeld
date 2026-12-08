// Build experiment inputs FROM canonical repository sources. Never hand-port Player.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {AUTHORED_BUILDINGS} from '../../../src/world/architecture-assets.js';
const root=new URL('../../../',import.meta.url),out=new URL('./build/content/',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
mkdirSync(out,{recursive:true});
const dir='assets/models/buildings/blacksmith-v10/';
const manifest=JSON.parse(read(dir+'manifest.json'));
const glb=Buffer.concat(manifest.parts.map(p=>{const b=readFileSync(new URL(dir+p.file,root));assert.equal(b.length,p.bytes);return b;}));
assert.equal(glb.length,manifest.byteLength);assert.equal(createHash('sha256').update(glb).digest('hex'),manifest.sha256);
writeFileSync(new URL('blacksmith.glb',out),glb);
const scene={version:1,asset:manifest.id,sha256:manifest.sha256,bounds:manifest.bounds,units:'m',up:'Y',start:[0,0,6],boxes:AUTHORED_BUILDINGS.smithy_01.boxes,scope:'local model origin; flat ground; box proxies only'};
writeFileSync(new URL('scene.json',out),JSON.stringify(scene));
const fixture=read('tests/player-physics.mjs');
const a=fixture.indexOf('const game=read('),b=fixture.indexOf('clear();let p=player();');
assert(a>=0&&b>a,'legacy fixture boundaries changed');
const paths=['src/gameplay/gameplay.part.js','src/render/world-render.part.js','src/world/region.part.js','src/vendor/three-gltf.part.js'];
const sources=Object.fromEntries(paths.map(p=>[p,read(p)]));
// Isolate each actual pure ESM module so duplicate private names cannot collide.
function isolate(path,names){
 const src=read(path);assert(!/^import /m.test(src),'new module dependency: '+path);
 return 'const {'+names.join(',')+'}=(()=>{'+src.replace(/^export /gm,'')+'\nreturn {'+names.join(',')+'};})();\n';
}
const script='(()=>{\nconst assert=(ok,msg)=>{if(!ok)throw Error(msg||"fixture boundary");};\n'+
 isolate('src/core/combat-control.js',['DODGE','dodgeSpeed','followYawRate','framingYawRate','yawToward','TARGETING','approachDistance'])+
 isolate('src/core/entity-stats.js',['createPlayerStats'])+
 'const files='+JSON.stringify(sources)+';const read=p=>files[p];\n'+fixture.slice(a,b)+
 `let actor;
 globalThis.sbReset=function(scene){clear(); if(scene.version!==1||scene.units!=='m'||scene.up!=='Y')throw Error('scene contract');
  for(const [id,center,size] of scene.boxes){const [cx,cy,cz]=center,[w,h,d]=size;addBox({cx,cy,cz,hx:w/2,hy:h/2,hz:d/2,walk:true});}
  actor=player(scene.start[0],scene.start[2],scene.start[1]);return sbState();};
 globalThis.sbState=function(){return [actor.pos.x,actor.pos.y,actor.pos.z,actor.vel.x,actor.vel.y,actor.vel.z,+actor.onGround,+actor.swimming,actor.stamina];};
 globalThis.sbStep=function(x,z,run,jump){const i=input(x,z,run);i.jump=jump;tick(actor,i);return sbState();};
 })();`;
writeFileSync(new URL('movement.js',out),script);
const refs={};for(const p of [...paths,'tests/player-physics.mjs','src/core/combat-control.js','src/core/entity-stats.js','src/world/architecture-assets.js'])refs[p]=createHash('sha256').update(read(p)).digest('hex');
writeFileSync(new URL('provenance.json',out),JSON.stringify(refs,null,2));
console.log('Prepared original GLB',glb.length,'bytes,',scene.boxes.length,'authored collision proxies, script',Buffer.byteLength(script),'bytes');

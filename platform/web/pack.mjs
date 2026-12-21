import {stageRender} from './stage-render.mjs';
import {fileURLToPath} from 'node:url';
import {readdirSync,rmSync,mkdirSync,copyFileSync,cpSync,readFileSync,writeFileSync} from 'node:fs';
import {composeRegion} from '../../content/worlds/compose-region.mjs';
import {composeProductRegion} from '../../content/worlds/compose-product-region.mjs';
const root=new URL('../../',import.meta.url),build=new URL('native/shared-runtime/build/',root);
const productOnly=process.argv.includes('--product-only');
const out=new URL(productOnly?'authority-product-web/':'authority-preview-web/',build);
rmSync(out,{recursive:true,force:true});
mkdirSync(new URL('generated/',out),{recursive:true});
for(const f of ['game.html','region-hud.mjs','game-entry.mjs','preview.mjs','host.mjs','studio-preview.mjs','source-pose.mjs','traversal-pose.mjs','interior-preview.mjs','town-chunks.mjs','encounter-preview.mjs','world-presentation.mjs','town-surfaces.mjs','region-terrain.mjs','outer-terrain.mjs','triangle-partition.mjs'])copyFileSync(new URL(f,import.meta.url),new URL(f,out));
if(!productOnly)for(const f of ['index.html','preview-entry.mjs','diagnostic-entry.mjs'])copyFileSync(new URL(f,import.meta.url),new URL(f,out));
for(const f of ['authority_preview.mjs','authority_preview.wasm'])copyFileSync(new URL('authority-wasm/'+f,build),new URL('generated/'+f,out));
if(!productOnly){
for(const f of ['scene.txt','blacksmith.glb','scene.json'])copyFileSync(new URL('authority-content/'+f,build),new URL('generated/'+f,out));
for(const mode of ['lab','starter','town','encounter','encounter-group','encounter-wand','encounter-pose','encounter-pose-full','encounter-pose-live','encounter-pose-live-equipped']){mkdirSync(new URL('generated/'+mode+'/',out),{recursive:true});
for(const f of ['scene.txt','world.glb','scene.json'])copyFileSync(new URL('authority-content/'+mode+'/'+f,build),new URL('generated/'+mode+'/'+f,out));}
mkdirSync(new URL('generated/region/',out),{recursive:true});
// Activate the verified source-rock collision scene and matching visual list
// atomically. Retain the pre-rock generated files as regression fixtures.
for(const f of ['scene.txt','scene.json','nature.json'])copyFileSync(new URL('authority-content/region/rock-'+f,build),new URL('generated/region/'+f,out));
// Highland geometry and source stonework passed native/WASM and actual
// Chromium draw/cross-spawn restore. Publish a new region identity alongside
// the old rock-only bytes; both share the same immutable road/town assets.
mkdirSync(new URL('generated/region-highland/',out),{recursive:true});
for(const f of ['scene.txt','scene.json','parts.json'])copyFileSync(new URL('authority-content/region/highland-'+f,build),new URL('generated/region-highland/'+(f==='parts.json'?'highland-parts.json':f),out));
copyFileSync(new URL('authority-content/region/rock-nature.json',build),new URL('generated/region-highland/nature.json',out));
// The closed-profile roof candidate passed direct Native/WASM source
// support/underside/camera and save identity tests. Publish a distinct
// explicit legacy route, preserving the highland and roof saves.
mkdirSync(new URL('generated/region-roof/',out),{recursive:true});
for(const f of ['scene.txt','scene.json'])copyFileSync(new URL('authority-content/region/roof-'+f,build),new URL('generated/region-roof/'+f,out));
for(const [src,dst] of [['highland-parts.json','highland-parts.json'],['rock-nature.json','nature.json']])copyFileSync(new URL('authority-content/region/'+src,build),new URL('generated/region-roof/'+dst,out));
}else{
 mkdirSync(new URL('generated/town/',out),{recursive:true});
 copyFileSync(new URL('authority-content/town/world.glb',build),new URL('generated/town/world.glb',out));
}
// D5: the product region is the original outer region only (no combat
// encounter). The encounter-composed region-outer stays a diagnostic route.
for(const dir of productOnly?['region-product/']:['region-product/','region-outer/']){
 mkdirSync(new URL('generated/'+dir,out),{recursive:true});
 if(dir==='region-outer/')composeRegion(new URL('authority-content/',build),new URL('generated/'+dir,out));
 else composeProductRegion(new URL('authority-content/',build),new URL('generated/'+dir,out));
 for(const f of ['render.json','render.f32'])copyFileSync(new URL('authority-content/region/outer-'+f,build),new URL('generated/'+dir+'outer-'+f,out));
 for(const [src,dst] of [['highland-parts.json','highland-parts.json'],['rock-nature.json','nature.json']])copyFileSync(new URL('authority-content/region/'+src,build),new URL('generated/'+dir+dst,out));
}
cpSync(new URL('authority-content/region/roads/',build),new URL('generated/region/roads/',out),{recursive:true});
if(!productOnly)for(const mode of ['encounter','encounter-pose','encounter-pose-full','encounter-pose-live','encounter-pose-live-equipped'])for(const f of ['enemy.bin','enemy.json'])copyFileSync(new URL('authority-content/'+mode+'/'+f,build),new URL('generated/'+mode+'/'+f,out));
for(const f of ['interior.json','chunks.json','surfaces.json','lights.json','smithy-grounding.json'])copyFileSync(new URL('authority-content/town/'+f,build),new URL('generated/town/'+f,out));
cpSync(new URL('authority-content/town/chunks/',build),new URL('generated/town/chunks/',out),{recursive:true});
cpSync(new URL('authority-content/town/surfaces/',build),new URL('generated/town/surfaces/',out),{recursive:true});
// Verified original architecture material and residency route. Keep baseline
// town assets for explicit rollback and legacy region comparisons.
cpSync(new URL('authority-content/town-kit/',build),new URL('generated/town-kit/',out),{recursive:true});
cpSync(new URL('authority-content/world-presentation/',build),new URL('generated/world-presentation/',out),{recursive:true});
stageRender(fileURLToPath(root),fileURLToPath(out));
// Keep ES modules loadable by the preview's HTTP server; assets remain raw gzip bytes.
const copyAsset=p=>{const dest=new URL(p,out);mkdirSync(new URL('.',dest),{recursive:true});copyFileSync(new URL(p,root),dest);};
for(const p of ['assets/models/characters/studio-v1.json.gz','assets/models/characters/studio-v1.lod.json.gz','assets/models/clothing/runtime-bindings-v1.json.gz','assets/models/clothing/pants-v1/pants_male.json.gz','assets/models/clothing/pants-v1/pants_female.json.gz'])copyAsset(p);
for(const f of ['training_sword_v2.glb','training_greatsword_v3.glb','training_bow_v3.glb','training_staff_v3.glb','skeleton_soldier_sword.glb','skeleton_archer_bow.glb','skeleton_mage_staff.glb','skeleton_king_open_grimoire.glb'])copyAsset('assets/models/weapons/'+f);
for(const family of ['wood','stone','plaster','tile','cloth','iron','brass','glass'])copyAsset('assets/textures/architecture/broken-color-v1/'+family+'.png');
for(const body of ['male','female']){
 const base='assets/models/clothing/shirt-v1/'+body+'/';
 const manifest=JSON.parse(readFileSync(new URL(base+'runtime.json',root),'utf8'));
 copyAsset(base+'runtime.json');
 for(const file of manifest.parts){if(!/^runtime[.]\d+[.]part$/.test(file))throw Error('Invalid shirt part '+file);copyAsset(base+file);}
}
copyFileSync(new URL('content/worlds/encounter-player-pose.mjs',root),new URL('encounter-player-pose.mjs',out));
// Keep the original HUD materials and icon symbols available offline.
const source=p=>readFileSync(new URL(p,root),'utf8');

const page=source('index.html');
const fragment=(from,to)=>{
 const i=page.indexOf(from),j=page.indexOf(to,i+1);
 if(i<0||j<0)throw Error('Missing game markup '+from);
 return page.slice(i,j).replaceAll('./assets/ui-icons.svg#','#');
};
for(const f of ['combat','reactions','stances'])copyAsset('assets/motions/claude-v1/'+f+'.json');
const thumbnails=Object.fromEntries(readdirSync(new URL('assets/ui/items/',root)).filter(p=>p.endsWith('.webp')).map(p=>[p.slice(0,-5),'data:image/webp;base64,'+readFileSync(new URL('assets/ui/items/'+p,root)).toString('base64')]));
const controls=fragment('<svg class="stamina-ring"','<section class="world-map-screen"')+
 fragment('<button type="button" class="jump pill"','<div class="loading"')+
 fragment('<div class="labels"','<section class="panel" id="board"');
cpSync(new URL('sparring/',import.meta.url),new URL('platform/web/sparring/',out),{recursive:true});
const wasmDir=new URL('native/shared-runtime/build/sparring/',out);
mkdirSync(wasmDir,{recursive:true});
copyFileSync(new URL('sparring/duel.mjs',build),new URL('duel.mjs',wasmDir));
const styles=['seed','tokens','hud','menus-and-overlays','responsive','world-map','skill-workbench','main-menu','combat-hud'].map(name=>source('styles/'+name+'.css').replace('@import url("./seed.css");','')).join('\n');
const icons=source('assets/ui-icons.svg').replace('<svg ','<svg style="position:absolute;width:0;height:0" ');
const {map,worldMap}=JSON.parse(source('platform/web/map-layout.json'));
writeFileSync(new URL('generated/hud.json',out),JSON.stringify({styles,icons,map,worldMap,controls,thumbnails}));
if(!productOnly)copyFileSync(new URL('authority-content/encounter-pose-live/enemy.bin',build),new URL('generated/region-outer/enemy.bin',out));
console.log(productOnly?'Web product:':'Web preview:',out.pathname);

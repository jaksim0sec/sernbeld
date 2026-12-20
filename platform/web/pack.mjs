import {compilePresentation} from './compile-presentation.mjs';
import {rmSync,mkdirSync,copyFileSync,cpSync,readFileSync,writeFileSync} from 'node:fs';
import {composeRegion} from '../../content/worlds/compose-region.mjs';
import {composeProductRegion} from '../../content/worlds/compose-product-region.mjs';
const root=new URL('../../',import.meta.url),build=new URL('native/shared-runtime/build/',root);
const productOnly=process.argv.includes('--product-only');
const out=new URL(productOnly?'authority-product-web/':'authority-preview-web/',build);
if(productOnly)rmSync(out,{recursive:true,force:true});
mkdirSync(new URL('generated/',out),{recursive:true});
for(const f of ['game.html','game-entry.mjs','preview.mjs','host.mjs','studio-preview.mjs','source-pose.mjs','traversal-pose.mjs','interior-preview.mjs','town-chunks.mjs','encounter-preview.mjs','world-presentation.mjs','town-surfaces.mjs','region-terrain.mjs','outer-terrain.mjs','triangle-partition.mjs'])copyFileSync(new URL(f,import.meta.url),new URL(f,out));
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
copyFileSync(new URL('src/vendor/three-gltf.part.js',root),new URL('generated/three-gltf.part.js',out));
// Original browser renderer modules and only the required canonical assets.
// This is a presentation adapter, not a second authority or a new authoring source.
cpSync(new URL('src/',root),new URL('src/',out),{recursive:true,filter:path=>!productOnly||!path.endsWith('.part.js')});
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
writeFileSync(new URL('generated/presentation.mjs',out),compilePresentation(source));
const styles=['seed','tokens','hud','combat-hud','world-map'].map(name=>source('styles/'+name+'.css').replace('@import url("./seed.css");','')).join('\n');
const icons=source('assets/ui-icons.svg').replace('<svg ','<svg style="position:absolute;width:0;height:0" ');
const html=source('index.html'),start=html.indexOf('<canvas id="miniMap"'),end=html.indexOf('</button>',start);
const game=source('src/gameplay/gameplay.part.js'),a=game.indexOf('var Minimap = class {'),b=game.indexOf('var WorldMapPanel = class',a);
const c=game.indexOf('function motionLabURL(',b),ms=html.indexOf('<section class="world-map-screen"'),me=html.indexOf('</section>',ms)+10;
if(start<0||end<=start||a<0||b<=a||c<=b||ms<0||me<=ms)throw Error('Source map boundary');
const worldMap=html.slice(ms,me);
const map=html.slice(start,end).replaceAll('./assets/ui-icons.svg#','#');
writeFileSync(new URL('generated/hud.json',out),JSON.stringify({styles,icons,map,worldMap}));
writeFileSync(new URL('region-hud.mjs',out),source('platform/web/region-hud.mjs').replace('// SOURCE_MINIMAP',()=>game.slice(a,b)).replace('// SOURCE_WORLD_MAP',()=>game.slice(b,c)));
if(!productOnly)copyFileSync(new URL('authority-content/encounter-pose-live/enemy.bin',build),new URL('generated/region-outer/enemy.bin',out));
console.log(productOnly?'Web product:':'Web preview:',out.pathname);

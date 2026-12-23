// Last step before a multi-file site goes online. A static host sends models
// and raw arrays as they are, so they get a packed twin that the page asks for
// instead; and the page names what the first picture needs, so that everything
// is on its way at once rather than one thing after another. The page and the
// files stay usable without this step.
//   node platform/web/finish-site.mjs [site]
import {readFileSync,writeFileSync,readdirSync,statSync,existsSync} from 'node:fs';
import {resolve,relative,dirname,extname,sep,posix} from 'node:path';
import {gzipSync} from 'node:zlib';
const root=resolve(process.argv[2]??'native/shared-runtime/build/authority-product-web');
const RAW=new Set(['.glb','.f32','.u16','.rgba','.bin','.txt']),packed=[];let before=0,after=0;
(function walk(dir){for(const e of readdirSync(dir,{withFileTypes:true})){
 const file=resolve(dir,e.name);if(e.isDirectory()){walk(file);continue;}
 if(!RAW.has(extname(e.name)))continue;const raw=readFileSync(file);if(raw.length<32768)continue;
 const small=gzipSync(raw,{level:9});if(small.length>raw.length*.85)continue;
 writeFileSync(file+'.gz',small);packed.push(relative(root,file).split(sep).join('/'));before+=raw.length;after+=small.length;
}})(root);
// Modules reached from the entry, dynamic imports with a literal path included.
const modules=[],seen=new Set();
(function follow(path){
 if(seen.has(path)||!existsSync(resolve(root,path)))return;seen.add(path);modules.push(path);
 if(path.includes('generated/three-gltf')||path.endsWith('duel.mjs'))return;
 const text=readFileSync(resolve(root,path),'utf8');
 for(const m of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.{1,2}\/[^'"\n]+\.m?js)\1/g))follow(posix.normalize(posix.join(posix.dirname(path),m[2])));
})('game-entry.mjs');
const skip=/diagnostic|encounter-preview/;
// Large things on the way to the first picture, in the order they are used.
const first=['generated/region-product/scene.txt','generated/town/world.glb','generated/authority_preview.wasm','generated/region-product/scene.json',
 'generated/world-presentation/height.u16','generated/world-presentation/mask.rgba','generated/world-presentation/bake.rgba','generated/region-product/nature.json','generated/region-product/outer-render.f32',
 'assets/models/characters/studio-v1.json.gz','assets/models/characters/shared-body-v1.json.gz','assets/models/characters/studio-v1.lod.json.gz','assets/models/clothing/runtime-bindings-v1.json.gz','assets/models/clothing/shared-fit-v1.json.gz',
 'generated/town-kit/manifest.json','generated/town-kit/lights.json','generated/hud.json'].filter(p=>existsSync(resolve(root,p)));
const twins=new Set(packed),wanted=p=>twins.has(p)?p+'.gz':p;
// The bar moves while things arrive, before any module runs.
const count=`<script>(()=>{let n=0;globalThis.__arrived=()=>{const b=document.querySelector('#loading b');n++;if(b)b.style.width=Math.max(parseFloat(b.style.width)||3,3+25*n/${first.length})+'%';};})();</script>`;
const shim=`<script>(()=>{if(typeof DecompressionStream!=='function')return;const twins=new Set(${JSON.stringify(packed)}),base=new URL('.',location.href).href,ask=fetch.bind(globalThis);
globalThis.fetch=async(input,options)=>{const url=new URL(input?.url??input,location.href).href.split('?')[0];if(!url.startsWith(base)||!twins.has(url.slice(base.length)))return ask(input,options);
const r=await ask(url+'.gz',options);if(!r.ok)return ask(input,options);const h=new Headers(r.headers);h.delete('content-length');h.delete('content-encoding');return new Response(r.body.pipeThrough(new DecompressionStream('gzip')),{status:200,headers:h});};})();</script>`;
const links=[...first.map(p=>`<link rel="preload" as="fetch" crossorigin href="${wanted(p)}" onload="__arrived()">`),...modules.filter(p=>!skip.test(p)).map(p=>`<link rel="modulepreload" href="${p}">`)].join('\n');
for(const page of ['game.html','index.html']){
 const file=resolve(root,page);if(!existsSync(file))continue;const text=readFileSync(file,'utf8');
 if(text.includes('<!--site-->')||!text.includes('game-entry.mjs'))continue;
 writeFileSync(file,text.replace(/<title>/,()=>'<!--site-->'+count+shim+'\n'+links+'\n<title>'));
}
console.log(`Site: ${packed.length} files ${(before/1e6).toFixed(0)} > ${(after/1e6).toFixed(0)} MB, ${first.length} first files and ${modules.length} modules named, ${relative(process.cwd(),root)}`);

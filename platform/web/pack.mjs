import {mkdirSync,copyFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url),build=new URL('native/shared-runtime/build/',root);
const out=new URL('authority-preview-web/',build);
mkdirSync(new URL('generated/',out),{recursive:true});
for(const f of ['index.html','preview.mjs','host.mjs'])copyFileSync(new URL(f,import.meta.url),new URL(f,out));
for(const f of ['authority_preview.mjs','authority_preview.wasm'])copyFileSync(new URL('authority-wasm/'+f,build),new URL('generated/'+f,out));
for(const f of ['scene.txt','blacksmith.glb','scene.json'])copyFileSync(new URL('authority-content/'+f,build),new URL('generated/'+f,out));
copyFileSync(new URL('src/vendor/three-gltf.part.js',root),new URL('generated/three-gltf.part.js',out));
console.log('Web preview:',out.pathname);

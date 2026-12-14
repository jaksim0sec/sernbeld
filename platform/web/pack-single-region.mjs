// Offline evaluation transport for the exact CI-packed region or equipped live encounter.
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs';
import {resolve,relative,dirname,extname,sep} from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
const equipped=process.argv.includes('--equipped-encounter');
const root=resolve('native/shared-runtime/build/authority-preview-web'),out=resolve(root,'../authority-single-html');
const require=createRequire(resolve(process.env.SB_BROWSER_PREFIX,'package.json')),{build}=require('esbuild'),origin='https://sernbeld-offline.invalid/';
const sha=b=>createHash('sha256').update(b).digest('hex'),assets={};
const add=p=>{
 const raw=readFileSync(resolve(root,p)),gz=gzipSync(raw,{level:6}),compressed=gz.length<raw.length,bytes=compressed?gz:raw;
 if(compressed&&!gunzipSync(gz).equals(raw))throw Error('Offline compression roundtrip '+p);
 const mime={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.json':'application/json','.txt':'text/plain','.glb':'model/gltf-binary','.png':'image/png'};
 assets[p]=[+compressed,mime[extname(p)]??'application/octet-stream',bytes.toString('base64'),raw.length,sha(raw)];
};
function walk(p){for(const e of readdirSync(resolve(root,p),{withFileTypes:true})){const key=p+'/'+e.name;if(e.isDirectory())walk(key);else add(key);}}
if(equipped){
 for(const p of ['assets/models/characters','assets/models/clothing','assets/models/weapons','generated/encounter-pose-live-equipped'])walk(p);
 for(const p of ['generated/authority_preview.wasm','generated/three-gltf.part.js','src/gameplay/gameplay.part.js'])add(p);
}else{
 for(const p of ['assets','generated/region-outer','generated/region/roads','generated/town-kit','generated/world-presentation'])walk(p);
 for(const p of ['generated/authority_preview.wasm','generated/three-gltf.part.js','generated/hud.json','generated/town/interior.json','generated/town/world.glb','generated/town/smithy-grounding.json','src/gameplay/gameplay.part.js','src/render/world-render.part.js','src/world/region.part.js','src/world/town-v14.js'])add(p);
}
const result=await build({absWorkingDir:root,entryPoints:['preview.mjs'],bundle:true,write:false,format:'esm',platform:'browser',target:'es2022',external:['node:*','module','fs','path','url','crypto','worker_threads'],plugins:[{name:'offline-region-assets',setup(b){
 b.onLoad({filter:/\.(?:mjs|js)$/},args=>{
  const p=relative(root,args.path).split(sep).join('/');if(p.startsWith('../'))throw Error('External module '+args.path);
  let js=readFileSync(args.path,'utf8').replace(/\bimport\.meta\.url\b/g,JSON.stringify(origin+p));
  const replace=(a,v)=>{if(!js.includes(a))throw Error('Offline adapter boundary '+p+': '+a);js=js.replace(a,v);};
  if(p==='preview.mjs'){
   replace("mode=new URL(location.href).searchParams.get('scene')",equipped?"mode='encounter-pose-live-equipped'":"mode='region'");
   replace("const kitMode=new URL(location.href).searchParams.get('kit');","const kitMode='source';");
   const a="document.querySelector('#scene-switch').textContent=wand?",i=js.indexOf(a),end=js.indexOf(';',i);if(i<0||end<0)throw Error('Preview switch boundary');
   js=js.slice(0,i)+"document.querySelector('#scene-switch').textContent='Reset world';document.querySelector('#scene-switch').href='#';document.querySelector('#scene-switch').onclick=e=>{e.preventDefault();location.reload();};"+js.slice(end+1);
   replace('openAuthority(factory,s,g)','openAuthority(()=>factory({wasmBinary:globalThis.__sbOfflineWasm}),s,g)');
   replace("localStorage.setItem(saveKey,host.save())","globalThis.__sbOfflineSave(saveKey,host.save())");
   replace("localStorage.getItem(saveKey)","globalThis.__sbOfflineLoad(saveKey)");
  }
  if(p==='src/world/architecture-assets.js')replace("const t=await loader.loadAsync(new URL(k+'.png',PIGMENT_ROOT).href);","const blob=await (await fetch(new URL(k+'.png',PIGMENT_ROOT))).blob(),url=URL.createObjectURL(blob);let t;try{t=await loader.loadAsync(url);}finally{URL.revokeObjectURL(url);}");
  return {contents:js,loader:'js',resolveDir:dirname(args.path)};
 });
}}]});
const boot=async()=>{
 const status=document.querySelector('#status');
 try{
  const el=document.getElementById('sb-assets'),assets=JSON.parse(el.textContent);el.remove();
  const decode=async key=>{const row=assets[key];if(!row)throw Error('Missing embedded asset '+key);const [gz,,data,n]=row;let b;if(typeof Uint8Array.fromBase64==='function')b=Uint8Array.fromBase64(data);else{const s=atob(data);b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);}const stream=new Blob([b]).stream(),out=await new Response(gz?stream.pipeThrough(new DecompressionStream('gzip')):stream).arrayBuffer();if(out.byteLength!==n)throw Error('Embedded asset size '+key);return out;};
  const realFetch=globalThis.fetch.bind(globalThis);
  globalThis.fetch=async(input,options)=>{const u=new URL(typeof input==='string'||input instanceof URL?input:input.url,location.href);if(u.origin==='https://sernbeld-offline.invalid'){const key=decodeURIComponent(u.pathname.slice(1)),row=assets[key];if(!row)throw Error('Missing embedded asset '+key);if(options?.signal?.aborted)throw new DOMException('Aborted','AbortError');const b=await decode(key);if(options?.signal?.aborted)throw new DOMException('Aborted','AbortError');return new Response(b,{headers:{'Content-Type':row[1]}});}if(u.protocol==='blob:'||u.protocol==='data:')return realFetch(input,options);throw Error('External fetch forbidden: '+u.href);};
  const saves=new Map();globalThis.__sbOfflineSave=(key,value)=>{saves.set(key,value);try{localStorage.setItem(key,value);}catch{}};
  globalThis.__sbOfflineLoad=key=>{try{return saves.get(key)??localStorage.getItem(key);}catch{return saves.get(key);}};
  globalThis.__sbOfflineWasm=new Uint8Array(await decode('generated/authority_preview.wasm'));
  const js=document.getElementById('sb-region-module').textContent,url=URL.createObjectURL(new Blob([js],{type:'text/javascript'}));
  try{await import(url);}finally{URL.revokeObjectURL(url);}
 }catch(e){status.dataset.ready='false';status.textContent='Offline load failed: '+String(e);console.error(e);}
};
const marker='<script type="module" src="preview.mjs"></script>',html=readFileSync(resolve(root,'index.html'),'utf8');if(!html.includes(marker))throw Error('Packed HTML entry');
const revision=process.env.GITHUB_SHA??'local';if(!/^(?:[a-f0-9]{40}|local)$/.test(revision))throw Error('Revision');
const js=result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'),payload=JSON.stringify(assets).replace(/</g,'\\u003c');
const output=html.replace(marker,()=>'<script id="sb-assets" type="application/json">'+payload+'</script><script id="sb-region-module" type="text/plain">'+js+'</script><script>('+boot.toString()+')();</script>');
mkdirSync(out,{recursive:true});const file=resolve(out,equipped?'sernbeld-equipped-live-encounter.html':'sernbeld-region-v5.html');writeFileSync(file,output);
console.log(equipped?'PORTABLE_EQUIPPED_ENCOUNTER':'PORTABLE_REGION',JSON.stringify({revision,bytes:Buffer.byteLength(output),sha256:sha(output),assets:Object.keys(assets).length,wasmSha256:assets['generated/authority_preview.wasm'][4]}));

// A portable evaluation artifact, not a second simulation or a production host.
import {readFileSync,writeFileSync,mkdirSync,cpSync,copyFileSync,mkdtempSync,rmSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,relative,extname,sep,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const root=fileURLToPath(new URL('../../',import.meta.url)),build=resolve(root,'native/shared-runtime/build');
const require=createRequire(resolve(process.env.SB_BROWSER_PREFIX,'package.json'));
const {build:bundle}=require('esbuild');
const stage=mkdtempSync(resolve(tmpdir(),'sb-portable-lab-')),origin='https://sernbeld-offline.invalid/';
const source=resolve(root,'platform/web'),out=resolve(build,'authority-single-html');
const copy=(from,to)=>{mkdirSync(resolve(to,'..'),{recursive:true});copyFileSync(from,to);};
const asset=p=>copy(resolve(root,p),resolve(stage,p));
const sha=b=>createHash('sha256').update(b).digest('hex');
try{
 for(const f of ['preview.mjs','region-hud.mjs','host.mjs','studio-preview.mjs','source-pose.mjs','traversal-pose.mjs','interior-preview.mjs','town-chunks.mjs','encounter-preview.mjs','world-presentation.mjs','town-surfaces.mjs','region-terrain.mjs','outer-terrain.mjs','triangle-partition.mjs'])copy(resolve(source,f),resolve(stage,f));
 cpSync(resolve(root,'src'),resolve(stage,'src'),{recursive:true});
 copy(resolve(root,'content/worlds/encounter-player-pose.mjs'),resolve(stage,'encounter-player-pose.mjs'));
 for(const f of ['authority_preview.mjs','authority_preview.wasm'])copy(resolve(build,'authority-wasm',f),resolve(stage,'generated',f));
 copy(resolve(root,'src/vendor/three-gltf.part.js'),resolve(stage,'generated/three-gltf.part.js'));
 for(const f of ['scene.txt','world.glb','scene.json'])copy(resolve(build,'authority-content/lab',f),resolve(stage,'generated/lab',f));
 for(const p of ['assets/models/characters/studio-v1.json.gz','assets/models/characters/studio-v1.lod.json.gz','assets/models/clothing/runtime-bindings-v1.json.gz','assets/models/clothing/pants-v1/pants_male.json.gz','assets/models/clothing/pants-v1/pants_female.json.gz'])asset(p);
 for(const sex of ['male','female']){
  const base='assets/models/clothing/shirt-v1/'+sex+'/';
  const meta=JSON.parse(readFileSync(resolve(root,base,'runtime.json'),'utf8'));
  asset(base+'runtime.json');
  for(const f of meta.parts){if(!/^runtime[.]\d+[.]part$/.test(f))throw Error('Invalid shirt part '+f);asset(base+f);}
 }
 const list=[];
 function walk(dir){for(const e of readdirSync(dir,{withFileTypes:true})){const p=resolve(dir,e.name);if(e.isDirectory())walk(p);else list.push(p);}}
 walk(resolve(stage,'assets'));walk(resolve(stage,'generated'));
 const mime={'.wasm':'application/wasm','.js':'text/javascript','.txt':'text/plain','.glb':'model/gltf-binary','.json':'application/json'};
 const files={};
 for(const p of list.filter(p=>!p.endsWith('.mjs')).sort()){
  const key=relative(stage,p).split(sep).join('/'),b=readFileSync(p);
  files[key]={type:mime[extname(p)]||'application/octet-stream',data:b.toString('base64'),sha256:sha(b)};
 }
 const code=await bundle({absWorkingDir:stage,entryPoints:['preview.mjs'],bundle:true,write:false,format:'esm',platform:'browser',target:'es2022',external:['node:*','module','fs','path','url','crypto','worker_threads'],plugins:[{name:'portable-assets',setup(b){
  b.onLoad({filter:/\.(?:mjs|js)$/},args=>{
   const p=relative(stage,args.path).split(sep).join('/');
   if(p.startsWith('../'))throw Error('External module '+args.path);
   let js=readFileSync(args.path,'utf8');
   // Keep each module's original relative asset references after bundling.
   js=js.replace(/\bimport\.meta\.url\b/g,JSON.stringify(origin+p));
   if(p==='preview.mjs'){
    const from="mode=new URL(location.href).searchParams.get('scene')";
    if(!js.includes(from))throw Error('Preview scene selector changed');
    js=js.replace(from,"mode='lab'");
    const a="document.querySelector('#scene-switch').textContent=wand?";
    if(!js.includes(a))throw Error('Preview switch changed');
    const i=js.indexOf(a),end=js.indexOf(';',i);
    js=js.slice(0,i)+ "document.querySelector('#scene-switch').textContent='Reset lab';document.querySelector('#scene-switch').href='#';document.querySelector('#scene-switch').onclick=e=>{e.preventDefault();location.reload();};"+js.slice(end+1);
    // Explicit WASM bytes: file:// cannot load a sibling binary.
    if(!js.includes('openAuthority(factory,s,g)'))throw Error('WASM host entry changed');
    js=js.replace('openAuthority(factory,s,g)','openAuthority(()=>factory({wasmBinary:globalThis.__sbOfflineBytes("generated/authority_preview.wasm")}),s,g)');
    js=js.replace('marker.visible=!studio;', "marker.visible=!studio;const bodyToggle=document.createElement('button');bodyToggle.textContent='Body bounds';bodyToggle.onclick=()=>{bodyToggle.dataset.on=bodyToggle.dataset.on==='1'?'0':'1';};document.querySelector('#actions').append(bodyToggle);");
    js=js.replace('else marker.visible=!view[7];','marker.visible=!view[7]&&(!studio||bodyToggle.dataset.on==="1");');
    js=js.replace("localStorage.setItem(saveKey,host.save())","globalThis.__sbOfflineSave(saveKey,host.save())").replace("localStorage.getItem(saveKey)","globalThis.__sbOfflineLoad(saveKey)");
    js=js.replace("drawCalls:String(render.info.render.calls)","fps:String(1/Math.max(frameDt,.000001)),drawCalls:String(render.info.render.calls)");
    js=js.replace("+' | tick '+p[3]+' | '+message","+' | FPS '+Math.round(1/Math.max(frameDt,.000001))+' | tick '+p[3]+' | '+message");
   }
   return {contents:js,loader:'js',resolveDir:dirname(args.path)};
  });
 }}]});
 const assets=JSON.stringify(files).replace(/</g,'\\u003c');
 const boot=String.raw`
 const assets=JSON.parse(document.getElementById('sb-assets').textContent);
 const decode=key=>{const f=assets[key];if(!f)throw Error('Missing embedded asset '+key);const s=atob(f.data),b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);return b;};
 globalThis.__sbOfflineBytes=decode;
 const realFetch=globalThis.fetch.bind(globalThis);
 globalThis.fetch=async(input,options)=>{
  const u=new URL(typeof input==='string'||input instanceof URL?input:input.url,location.href);
  if(u.origin==='https://sernbeld-offline.invalid'){const key=decodeURIComponent(u.pathname.slice(1));const f=assets[key];if(!f)throw Error('Missing embedded asset '+key);return new Response(decode(key),{headers:{'Content-Type':f.type}});}
  if(u.protocol==='blob:'||u.protocol==='data:')return realFetch(input,options);
  throw Error('External fetch forbidden in portable preview: '+u.href);
 };
 const saves=new Map();
 globalThis.__sbOfflineSave=(key,value)=>{saves.set(key,value);try{localStorage.setItem(key,value);}catch{}};
 globalThis.__sbOfflineLoad=key=>{try{return saves.get(key)??localStorage.getItem(key);}catch{return saves.get(key);}};
 `;
 const revision=process.env.GITHUB_SHA||'local';
 if(!/^(?:[a-f0-9]{40}|local)$/.test(revision))throw Error('Invalid revision');
 let html=readFileSync(resolve(source,'index.html'),'utf8');
 const marker='<script type="module" src="preview.mjs"></script>';
 if(!html.includes(marker))throw Error('Preview HTML entry changed');
 const js=code.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
 html=html.replace(marker,()=>'<aside style="position:fixed;top:12px;right:12px;max-width:44%;background:#17221ddd;padding:8px;pointer-events:none">C++ / WASM · offline physics lab<br>Current preview controls; camera parity pending<br>Build '+revision.slice(0,12)+'</aside><script id="sb-assets" type="application/json">'+assets+'</script><script>'+boot+'</script><script type="module">'+js+'</script>');
 mkdirSync(out,{recursive:true});const path=resolve(out,'sernbeld-physics-lab.html');writeFileSync(path,html);
 console.log('PORTABLE_HTML',JSON.stringify({revision,bytes:Buffer.byteLength(html),sha256:sha(html),assets:Object.keys(files).length,wasmSha256:files['generated/authority_preview.wasm'].sha256}));
}finally{rmSync(stage,{recursive:true,force:true});}

import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,relative,dirname} from 'node:path';
import {createRequire} from 'node:module';
const {build}=createRequire(resolve(process.env.SB_BROWSER_PREFIX||'.','package.json'))('esbuild');
const read=p=>readFileSync(p,'utf8');
const root='platform/web/sparring/';
const bundle=await build({entryPoints:[root+'lab.mjs'],bundle:true,write:false,format:'esm',platform:'browser',target:'es2022',external:['node:*','fs','path','module','crypto','url'],plugins:[{name:'studio',setup(b){
 b.onResolve({filter:/^three$/},()=>({path:'three',namespace:'vendor'}));
 b.onLoad({filter:/.*/,namespace:'vendor'},()=>({contents:read('src/vendor/three-gltf.part.js')+'\nexport {three_module_exports as T};'}));
 b.onResolve({filter:/^\.\/src\//},a=>({path:resolve(a.path)}));
 b.onLoad({filter:/\.(?:js|mjs)$/},a=>({contents:read(a.path).replace(/\bimport\.meta\.url\b/g,JSON.stringify('https://offline.invalid/'+relative(process.cwd(),a.path))),resolveDir:dirname(a.path)}));
}}]});
const files={},add=p=>files[p]=readFileSync(p).toString('base64');
for(const p of ['characters/studio-v1.json.gz','characters/studio-v1.lod.json.gz','clothing/runtime-bindings-v1.json.gz'])add('assets/models/'+p);
for(const body of ['male','female']){
 add('assets/models/clothing/pants-v1/pants_'+body+'.json.gz');
 const base='assets/models/clothing/shirt-v1/'+body+'/';
 add(base+'runtime.json');
 for(const p of JSON.parse(read(base+'runtime.json')).parts)add(base+p);
}
writeFileSync('native/shared-runtime/build/sparring/sernbeld-sparring.html',read(root+'lab.html')+
`<script type=module>
const embedded=${JSON.stringify(files)},nativeFetch=window.fetch.bind(window);
window.fetch=async (url,options)=>{
 const u=new URL(url,location.href);
 if(['blob:','data:'].includes(u.protocol))return nativeFetch(url,options);
 const key=u.pathname.slice(1);
 if(!embedded[key])throw Error('Missing '+key);
 return new Response(Uint8Array.from(atob(embedded[key]),c=>c.charCodeAt(0)));
};
${bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')}</script>`);

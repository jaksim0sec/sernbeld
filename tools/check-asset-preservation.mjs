import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const asset=read('docs/core/ASSET_PRESERVATION.json'),docs=read('docs/core/TRACE_DOCUMENTS.json');
const git=(...args)=>{const r=spawnSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:32*1024*1024});if(r.status!==0)throw Error(r.stderr||String(r.error));return r.stdout;};
const tree=ref=>new Map(git('ls-tree','-r','-z',ref).split('\0').filter(Boolean).map(line=>{const i=line.indexOf('\t');const [mode,type,sha]=line.slice(0,i).split(' ');return [line.slice(i+1),{type,sha}];}));
const baseline=tree(asset.baseline),current=tree('HEAD');
const errors=[],paths=new Set(),dpaths=new Set();
if(asset.version!==1||docs.version!==1||asset.baseline!==docs.baseline)errors.push('invalid preservation schema or baseline');
const media=/\.(svg|png|jpe?g|webp|gif|glb|gltf|obj|fbx|bin|ktx2|woff2?|ttf|otf|ico|dds|hdr|exr|avif)(\.gz)?$/i,source=/^(src\/|styles\/|tools\/dev\/|docs\/references\/.*\.(mjs|json)$)/,tools=/^tools\/.*(?:bake|extract|asset|garment|character|ecology|texture|model|mesh|skeleton|rig|motion|icon|render|export|optimize|geometry|world|terrain|architecture|weapon|hair|shader|preview).*\.(mjs|js|py|html|json|css)$/i;
const roots=new Set(["game.js","index.html","styles.css","manifest.webmanifest","pwa.js","sw.js"]);
for(const f of asset.files){if(paths.has(f.path))errors.push('duplicate asset '+f.path);paths.add(f.path);if(baseline.get(f.path)?.sha!==f.blob)errors.push('wrong baseline asset '+f.path);if(current.get(f.currentPath)?.sha!==(f.currentBlob??f.blob))errors.push('missing/changed preserved original '+f.currentPath);}
for(const [path,b] of baseline)if(b.type==='blob'&&(path.startsWith('assets/')||media.test(path)||source.test(path)||roots.has(path)||tools.test(path))&&!paths.has(path))errors.push('missing baseline inventory '+path);
for(const f of asset.catalogs)if(baseline.get(f.path)?.sha!==f.blob||!current.has(f.path))errors.push('catalog reference missing '+f.path);
for(const [path,b] of baseline)if(b.type==='blob'&&/^docs\/catalog\/.*\.json$/.test(path)&&!asset.catalogs.some(x=>x.path===path))errors.push('catalog baseline omitted '+path);
for(const d of docs.documents){if(dpaths.has(d.path))errors.push('duplicate document '+d.path);dpaths.add(d.path);if(baseline.get(d.path)?.sha!==d.baselineBlob||!current.has(d.path))errors.push('missing document baseline/current '+d.path);}
for(const [path,b] of baseline)if(b.type==='blob'&&(path==='AGENTS.md'||path==='README.md'||path==='세른벨드_게임_컨셉_종합.md'||/^docs\/.*\.(md|json|csv)$/i.test(path))&&!dpaths.has(path))errors.push('document index omitted '+path);
if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}else console.log('PASS preservation: '+paths.size+' asset/source paths, '+asset.catalogs.length+' catalogs, '+dpaths.size+' indexed legacy documents. Exact committed Git blobs; no visual/decoded asset claim.');

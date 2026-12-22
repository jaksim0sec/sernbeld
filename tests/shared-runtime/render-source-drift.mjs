// Drift guard for presentation modules forked from the original game.
//
// platform/web/render/*.mjs were copied out of the original scripts so the web
// packers no longer slice source text at pack time. The copies and the
// original can now change independently. This test records, per copied
// top-level symbol, the hash of the ORIGINAL definition at fork time and fails
// when the original changes, so a change is either ported or consciously
// re-baselined. It never extracts code for runtime use.
//
//   node tests/shared-runtime/render-source-drift.mjs          # check (CI)
//   node tests/shared-runtime/render-source-drift.mjs --write  # re-baseline
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';

const root=new URL('../../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
const manifestPath='tests/shared-runtime/render-source-manifest.json';
const gameplay='src/gameplay/gameplay.part.js';
const sources={
 'combat-impacts.mjs':[gameplay],
 'environment.mjs':[gameplay,'src/world/region.part.js','src/render/world-render.part.js'],
 'equipment.mjs':[gameplay],
 'map.mjs':[gameplay],
 'town.mjs':['src/world/town-v14.js']
};
const modules=readdirSync(new URL('platform/web/render/',root)).filter(f=>f.endsWith('.mjs')).sort();

const DEF=/^(\s{0,2})(?:async\s+)?(?:function\s+([A-Za-z_$][\w$]*)\s*\(|(?:var|let|const|class)\s+([A-Za-z_$][\w$]*)\b)/;
const indentOf=l=>l.length-l.trimStart().length;
const sha=s=>createHash('sha256').update(s).digest('hex').slice(0,16);

function definitions(text,indent=0){
 const lines=text.split('\n'),out=new Map(),seen=new Map();
 for(let i=0;i<lines.length;i++){
  const m=DEF.exec(lines[i]);if(!m||m[1].length!==indent)continue;
  const name=m[2]??m[3];seen.set(name,(seen.get(name)??0)+1);
  const base=m[1].length;let j=i+1;
  // A definition ends where the next statement at the same or lower indent starts.
  while(j<lines.length){
   const l=lines[j];
   if(l.trim()&&indentOf(l)<=base&&!/^[\s]*[}\])]/.test(l))break;
   j++;
  }
  out.set(name,lines.slice(i,j).join('\n').trimEnd());
 }
 for(const [name,count] of seen)if(count>1)out.delete(name); // ambiguous
 return out;
}

const originals=new Map([...new Set(Object.values(sources).flat())].map(path=>[path,definitions(read(path))]));
const current={};
for(const mod of modules){
 if(!sources[mod])continue;
 const copy=definitions(read('platform/web/render/'+mod),mod==='map.mjs'?1:0),rows={};
 for(const [name,block] of copy){
  const matches=sources[mod].filter(path=>originals.get(path).has(name));
  const exact=matches.filter(path=>originals.get(path).get(name)===block);
  const path=matches.length===1?matches[0]:exact.length===1?exact[0]:null;
  if(!path||name.length<3)continue;
  const source=originals.get(path).get(name);
  rows[name]={source:path,sourceHash:sha(source),verbatim:source===block};
 }
 current[mod]=rows;
}

if(process.argv.includes('--write')){
 writeFileSync(new URL(manifestPath,root),JSON.stringify(current,null,1)+'\n');
 const n=Object.values(current).reduce((a,r)=>a+Object.keys(r).length,0);
 console.log(`WROTE ${manifestPath}: ${n} tracked symbols`);
 process.exit(0);
}

const recorded=JSON.parse(read(manifestPath)),changed=[],missing=[];
for(const [mod,rows] of Object.entries(recorded)){
 for(const [name,row] of Object.entries(rows)){
  const now=current[mod]?.[name];
  if(!now){missing.push(`${mod}:${name} (${row.source})`);continue;}
  if(now.source!==row.source||now.sourceHash!==row.sourceHash)changed.push(`${mod}:${name} <- ${row.source}`);
 }
}
const tracked=Object.values(recorded).reduce((a,r)=>a+Object.keys(r).length,0);
if(changed.length||missing.length){
 console.error('RENDER SOURCE DRIFT: the original changed after platform/web/render was forked.');
 for(const c of changed)console.error('  changed  '+c);
 for(const m of missing)console.error('  missing  '+m);
 console.error('Port the change into platform/web/render (or decide not to), then run with --write.');
 process.exit(1);
}
console.log(`PASS render fork has no unreviewed original drift (${tracked} symbols)`);

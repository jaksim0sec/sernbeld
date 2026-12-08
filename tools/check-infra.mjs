import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {resolve,dirname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkCatalog,checkTasks} from './infra-contract.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const exists=p=>existsSync(resolve(root,p));
const read=p=>JSON.parse(readFileSync(resolve(root,p),'utf8'));
const jsonFiles=dir=>readdirSync(resolve(root,dir)).filter(p=>p.endsWith('.json')).map(p=>dir+'/'+p);
const catalog=jsonFiles('docs/catalog').flatMap(p=>{const entries=read(p);if(!Array.isArray(entries))throw Error(p+' must be an array');return entries;});
const taskDirs=['docs/tasks/active','docs/tasks/archive'].filter(exists);
const taskFiles=taskDirs.flatMap(jsonFiles);
const tasks=taskFiles.map(read);
const policy=read('docs/core/TRACE_BRANCH.json');
const historical=policy.inheritedTasks;
const ids=new Set(tasks.map(t=>t.id));
if(policy.version!==1||policy.branch!=='sernbeld_main'||!/^[0-9a-f]{40}$/.test(policy.baseline)||!historical||Object.keys(historical).some(id=>!ids.has(id)||!['main','research/native-android-runtime'].includes(historical[id])))throw Error('invalid TRACE branch boundary');
const local=t=>!Object.hasOwn(historical,t.id);
const errors=[...checkCatalog(catalog,exists),...checkTasks(tasks,exists,local)];
// Preserve existing conflicts as evidence, not as claims in this independent branch.
const inheritedConflicts=checkTasks(tasks,exists,t=>!local(t)).filter(e=>e.startsWith('overlapping active scopes:'));
for(const error of inheritedConflicts)console.error('INHERITED MAIN SCOPE FAIL (not resolved): '+error);
const registry=read('docs/core/SYSTEM_REGISTRY.json');
const domains=new Set([...readFileSync(resolve(root,'docs/core/DEVELOPMENT_BASE.md'),'utf8').matchAll(/^\|\s*([A-F]\d\d)\s*\|/gm)].map(m=>m[1]));
if(domains.size!==34)errors.push('development scope must contain 34 domain IDs');
if(registry.version!==1||!Array.isArray(registry.systems))errors.push('invalid system registry');
else {const systems=new Set();for(const s of registry.systems){
 if(typeof s.id!=='string'||systems.has(s.id)||!domains.has(s.domain))errors.push('invalid system id/domain '+s.id);
 systems.add(s.id);
 if(typeof s.responsibility!=='string'||!Array.isArray(s.excludes)||!Array.isArray(s.scope)||!Array.isArray(s.dependencies)||!Array.isArray(s.runtimePaths)||!s.runtimePaths.length||!exists(s.canonicalSource)||s.runtimePaths.some(p=>!exists(p))||s.contracts.some(p=>!exists(p)))errors.push('invalid system source/contract '+s.id);
 if(!ids.has(s.trace.task))errors.push('unknown system task '+s.id);
 for(const c of s.checks??[])if(!['PASS','FAIL','PARTIAL','NOT RUN'].includes(c.result)||!c.evidence)errors.push('invalid system check '+s.id);
}for(const s of registry.systems)for(const id of s.dependencies)if(!systems.has(id))errors.push('unknown system dependency '+id);}
for(const p of taskFiles){const t=read(p);if(!p.endsWith('/'+t.id+'.json'))errors.push('task filename mismatch '+p);if(p.includes('/active/')&&t.status==='done'||p.includes('/archive/')&&t.status!=='done')errors.push('task directory/status mismatch '+p);}
const mdFiles=['AGENTS.md','docs/UI_UX_DESIGN_GUIDELINES.md',...['docs/core','docs/workflows','docs/contracts','docs/validation','docs/references','docs/knowledge','docs/tasks','docs/tasks/active','docs/tasks/templates'].flatMap(dir=>readdirSync(resolve(root,dir)).filter(p=>p.endsWith('.md')).map(p=>dir+'/'+p))];
for(const p of mdFiles){const body=readFileSync(resolve(root,p),'utf8');for(const match of body.matchAll(/\]\(([^\s)]+)\)/g)){const target=match[1].split(/[?#]/)[0];if(!target||/^[a-z][a-z0-9+.-]*:/i.test(target))continue;try{const path=resolve(root,dirname(p),decodeURIComponent(target));const rel=relative(root,path);if(rel==='..'||rel.startsWith('../')||!existsSync(path))errors.push(p+': unresolved link '+target);}catch{errors.push(p+': invalid link '+target);}}}
if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}else console.log('PASS sernbeld_main scope/registry (inherited conflict count '+inheritedConflicts.length+'); '+catalog.length+' catalog entries, '+tasks.length+' task records, '+mdFiles.length+' routed documents');

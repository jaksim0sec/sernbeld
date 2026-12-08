// Reuse the repository's actual isolated web fixture preamble, never a second JS solver.
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const source=readFileSync(resolve(root,'tests/player-physics.mjs'),'utf8');
const cut=source.indexOf('clear();let p=player();');
if(cut<0)throw Error('Reference fixture extraction boundary changed');
const imports=source.slice(0,cut).replaceAll("'../src/","'"+new URL('../../../src/',import.meta.url).href).replace("new URL('../'+p,import.meta.url)","new URL('../../../'+p,import.meta.url)");
const scenarios=`
const rows=['case,tick,x,y,z,vx,vy,vz,ground,swim,stamina'];
function record(name,p,i,k){rows.push([name,k,p.pos.x,p.pos.y,p.pos.z,p.vel.x,p.vel.y,p.vel.z,+p.onGround,+p.swimming,p.stamina].join(','))}
for(const name of ['walk','diagonal','jump','slope','stairs','swim','sprint','wall','low','ceiling','cylinder']){
 clear();
 if(name==='slope')terrain=x=>x*.4;
 if(name==='stairs')stairs=(x,z,m,exact)=>x>=0&&x<3&&Math.abs(z)<1?(exact?Math.floor(x/.5)*.25:Math.floor(x/.5)*.25+.1):null;
 if(name==='swim'){terrain=()=>-3;water=()=>0;}
 if(name==='wall')box(1,0,3,.3,10);
 if(name==='low')box(1.2,0,.35,1.2,3,0,false);
 if(name==='ceiling')box(0,0,2.1,4,4,1.95,false);
 if(name==='cylinder')addCyl({x:1,z:0,r:.5,bot:0,top:3,climbable:false});
 const p=player(name==='stairs'?-.2:0,0,name==='swim'?-3:null);
 const i=input(name==='ceiling'?0:1,['diagonal','wall'].includes(name)?1:0,name==='sprint');
 i.jump=['jump','ceiling'].includes(name);
 const n=name==='stairs'?65:name==='swim'?180:name==='wall'?50:60;
 for(let k=1;k<=n;k++){tick(p,i);record(name,p,i,k)}
}
const out=new URL('../build/reference.csv',import.meta.url);
const fs=await import('node:fs');fs.mkdirSync(new URL('../build/',import.meta.url),{recursive:true});fs.writeFileSync(out,rows.join('\\n')+'\\n');
`;
// Write beside exporter so import.meta.url remains stable, then execute and remove.
const temp=resolve(dirname(fileURLToPath(import.meta.url)),'.generated-reference.mjs');
writeFileSync(temp,imports+scenarios);
try { await import(new URL('./.generated-reference.mjs',import.meta.url)); }
finally { (await import('node:fs')).unlinkSync(temp); }

// The files every web build of the characters needs, as [path, bytes]. All bodies
// share one topology and one authored set of clothes, so the old male body and
// its garments are left out of the download. The originals stay in the repository.
import {readFileSync} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
import {resolve} from 'node:path';
export function characterFiles(root='.'){
 const raw=p=>readFileSync(resolve(root,p)),files=[],add=(p,bytes=raw(p))=>files.push([p,bytes]);
 const trim=(p,change)=>{const data=JSON.parse(gunzipSync(raw(p)));change(data);add(p,gzipSync(JSON.stringify(data),{level:9}));};
 trim('assets/models/characters/studio-v1.json.gz',d=>{delete d.bodies.male;});
 trim('assets/models/characters/studio-v1.lod.json.gz',d=>{delete d.bodies.male;});
 trim('assets/models/clothing/runtime-bindings-v1.json.gz',d=>{delete d.bodies.male;delete d.layers.male;});
 for(const p of ['clothing/officer-v1.json.gz','characters/shared-body-v1.json.gz','clothing/shared-fit-v1.json.gz','clothing/pants-v1/pants_female.json.gz'])add('assets/models/'+p);
 const shirt='assets/models/clothing/shirt-v1/female/',{parts}=JSON.parse(raw(shirt+'runtime.json'));
 add(shirt+'runtime.json');
 for(const f of parts){if(!/^runtime[.]\d+[.]part$/.test(f))throw Error('Invalid shirt part '+f);add(shirt+f);}
 // Standing and conversation motions.
 for(const f of ['manifest','life','social'])add('assets/motions/claude-v1/'+f+'.json');
 return files;
}

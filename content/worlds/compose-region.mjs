// A region owns terrain, spawn, economy and save ancestry. Import only
// the source actor and live rig, never the inspection arena or its grants.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
export function composeRegion(base,out){
 const read=p=>readFileSync(new URL(p,base),'utf8');
 const region=read('region/outer-scene.txt'),meta=JSON.parse(read('region/outer-scene.json'));
 const live=read('encounter-pose-live/scene.txt'),actor=JSON.parse(read('encounter-pose-live/scene.json'));
 const offset=live.indexOf('\nSBENCOUNTER1 ');
 assert(offset>=0&&region.startsWith('SBSCENE16 '+meta.identity+' '));
 const data=live.slice(offset+1);
 assert(data.includes('\nSBPOSELIVE2 ')&&!data.includes('SBPOSEGEAR1'));
 const identity=createHash('sha256').update(region).update(data).digest('hex');
 const scene=region.replace('SBSCENE16 '+meta.identity,'SBSCENE16 '+identity).replace(' outer 1 1 0 0\n',' outer 1 1 1 0\n')+
   '\nSBWORLD1 '+meta.identity+'\n'+data;
 assert(Buffer.byteLength(scene)<=16*1024*1024);
 writeFileSync(new URL('scene.txt',out),scene);
 writeFileSync(new URL('scene.json',out),JSON.stringify({...meta,version:15,identity,
   regionIdentity:meta.identity,encounter:actor.encounter}));
}

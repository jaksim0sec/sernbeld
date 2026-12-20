// Product region = original outer region only. It never reads diagnostic or
// encounter scenes (encounter-pose-live/*). The combat encounter stays in the
// diagnostic region-outer route produced by compose-region.mjs.
// usage (CLI): node content/worlds/compose-product-region.mjs <authority-content dir> <out dir>
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
export function composeProductRegion(base,out){
 const scene=readFileSync(new URL('region/outer-scene.txt',base),'utf8');
 const meta=JSON.parse(readFileSync(new URL('region/outer-scene.json',base),'utf8'));
 assert(scene.startsWith('SBSCENE14 '+meta.identity+' '),'outer region header/identity mismatch');
 assert(!scene.includes('\nSBENCOUNTER'),'product region must not contain an encounter');
 const {encounter,...productMeta}=meta;
 mkdirSync(out,{recursive:true});
 writeFileSync(new URL('scene.txt',out),scene);
 writeFileSync(new URL('scene.json',out),JSON.stringify({...productMeta,regionIdentity:meta.identity,product:true}));
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const [src,dst]=process.argv.slice(2);
 if(!src||!dst){console.error('usage: compose-product-region.mjs <authority-content> <out>');process.exit(2);}
 composeProductRegion(pathToFileURL(src.replace(/\/?$/,'/')),pathToFileURL(dst.replace(/\/?$/,'/')));
 console.log('PASS product region composed without encounter scenes');
}

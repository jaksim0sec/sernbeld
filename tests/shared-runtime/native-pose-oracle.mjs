// Optional desktop conformance of the native contact target adapter against
// the actual accepted Web source contact loop and real packed WASM actions.
// Usage: node tests/shared-runtime/native-pose-oracle.mjs UNPACKED_WEB_ARTIFACT
// Requires Node 22, kotlinc, javac, java. Does not render or assert full rig parity.
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
assert.equal(process.argv.length,3,'Provide unpacked Web preview artifact directory');
const root=resolve(process.argv[2]),repo=fileURLToPath(new URL('../../',import.meta.url));
const {openAuthority:open}=await import(pathToFileURL(join(root,'host.mjs')));
const {default:factory}=await import(pathToFileURL(join(root,'generated/authority_preview.mjs')));
const src=readFileSync(join(root,'source-pose.mjs'),'utf8');
const T=new Function(readFileSync(join(root,'src/vendor/three-gltf.part.js'),'utf8')+'\nreturn three_module_exports;')();
const defs=src.slice(src.indexOf('const clamp01='),src.indexOf('function traversalEntryBody('));
const decoder=src.slice(src.indexOf('export function decodePoseAction('),src.indexOf('export function createSourcePose(')).replace('export function ','function ');
const head=src.slice(src.indexOf(' function poseTraversal('));
const setup=head.slice(head.indexOf('  const {kind,surface,previous}'),head.indexOf('  let lean='));
let limb=head.slice(head.indexOf('  const swing='),head.indexOf('  // Every contact stage'));
limb=limb.replace(/  const sole=bodyAnchors\(\).*\n/,'').replace(/  const legAcross=.*\n/,'');
assert(defs.includes('swingPhase')&&decoder.includes('decodePoseAction')&&limb.includes('limbs.push'));
const oracle=new Function('T','raw',defs+decoder+'\nconst action=decodePoseAction(T,raw), t=action.t, startFloor=null,guardedFloor=null,upAxis=new T.Vector3(0,1,0);\n'+setup+limb+'\nreturn limbs;');
const wasm=readFileSync(join(root,'generated/authority_preview.wasm'));
const dir=join(root,'generated/lab'),meta=JSON.parse(readFileSync(join(dir,'scene.json'))),glb=readFileSync(join(dir,'world.glb')),scene=readFileSync(join(dir,'scene.txt'),'utf8');
const cases=[['ledge',null,[[180,1,0,false],[210,0,-1,false],[90,0,0,false]]],['stairs',null,[[277,-1,0,false],[340,0,-1,false],[60,0,0,false]]],['curve-climb',[30.8,.45],[[500,1,0,false],[60,0,0,false]]],['direct-rock',[31,4],[[240,-1,0,false],[60,0,0,false]]],['rock',null,[[360,1,0,true],[140,0,1,false],[90,0,0,false]]]];
const rows=[],types={};
for(const [name,spawn,steps] of cases){
 let s=scene;
 if(spawn){const l=s.trimEnd().split('\n'),at=1+meta.boxes.length+3+meta.water.length;l[at]=[...spawn.map(x=>Math.round(x*1000)),meta.patches.length].join(' ');s=l.join('\n')+'\n';}
 const h=await open(()=>factory({wasmBinary:wasm}),s,glb,{secret:[91,0]});let tick=0;
 try{
  for(const [n,x,z,run] of steps)for(let i=0;i<n;i++,tick++){
   h.step(x,z,run);const raw=h.poseAction();if(!raw)continue;
   const limbs=oracle(T,raw),row=[name,tick,...raw];
   for(const l of limbs)for(const [hold,w] of [[l.hand,l.handWeight],[l.foot,l.footWeight]]){
    if(!hold)row.push(0,0,0,0,0,0,0,0,0);else row.push(1,w,...hold.point.toArray(),...hold.normal.toArray(),Number(hold.lip??0));
   }
   rows.push(row.join(' '));types[raw[0]]=(types[raw[0]]||0)+1;
  }
 }finally{h.close();}
}
assert(rows.length>0&&[1,2,3,4].every(k=>types[k]>0),'Actual actions must exercise all four kinds');
const tmp=mkdtempSync(join(tmpdir(),'sb-native-pose-')),kotlin=join(repo,'platform/android/app/src/main/java/dev/sernbeld/authority');
try{
 writeFileSync(join(tmp,'snapshots.txt'),rows.join('\n')+'\n');
 writeFileSync(join(tmp,'Actual.java'),`package dev.sernbeld.authority;
import java.nio.file.*;
public class Actual {
 public static void main(String[] args) throws Exception {
  int count=0,contacts=0;double max=0;int[] order={0,2,1,3};
  for(String line:Files.readAllLines(Path.of("snapshots.txt"))){
   String[] a=line.split(" ");double[] raw=new double[82];for(int i=0;i<82;i++)raw[i]=Double.parseDouble(a[2+i]);
   NativeTraversalPose pose=NativeTraversalPose.Companion.decode(raw);
   for(int j=0;j<4;j++){
    int at=84+j*9;boolean exists=a[at].equals("1");NativeTraversalPose.Contact c=pose.contact(order[j]);
    if(exists!=(c!=null))throw new AssertionError("presence "+a[0]+" tick "+a[1]+" limb "+order[j]);
    if(!exists)continue;
    double[] p=c.getHold().getPoint(),n=c.getHold().getNormal();double[] actual={c.getWeight(),p[0],p[1],p[2],n[0],n[1],n[2],c.getHold().getLip()};
    for(int k=0;k<8;k++){double err=Math.abs(actual[k]-Double.parseDouble(a[at+1+k]));max=Math.max(max,err);if(!Double.isFinite(err)||err>1e-9)throw new AssertionError("source mismatch "+a[0]+" tick "+a[1]+" limb "+order[j]+" field "+k+" error "+err);}
    contacts++;
   }
   count++;
  }
  System.out.println("PASS exact extracted Web source contact schedule: "+count+" actual WASM action snapshots, "+contacts+" hold samples; max error "+max);
 }
}
`);
 execFileSync('kotlinc',[join(kotlin,'TraversalIK.kt'),join(kotlin,'NativeTraversalPose.kt'),'-include-runtime','-d','pose.jar'],{cwd:tmp,stdio:'inherit'});
 execFileSync('javac',['-cp','pose.jar','-d','.','Actual.java'],{cwd:tmp,stdio:'inherit'});
 execFileSync('java',['-cp','pose.jar'+(process.platform==='win32'?';':':')+'.','dev.sernbeld.authority.Actual'],{cwd:tmp,stdio:'inherit'});
 console.log('Action coverage',types);
}finally{rmSync(tmp,{recursive:true,force:true});}

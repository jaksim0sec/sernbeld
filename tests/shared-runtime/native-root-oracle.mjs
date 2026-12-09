// Compare the deployed Android render-only math to accepted Web source on
// actual authority routes. Node 22 + kotlinc + javac + java.
// Usage: node tests/shared-runtime/native-root-oracle.mjs UNPACKED_PACKED_WEB
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
assert.equal(process.argv.length,3);
const root=resolve(process.argv[2]),repo=fileURLToPath(new URL('../../',import.meta.url));
const {openAuthority:open}=await import(pathToFileURL(join(root,'host.mjs')));
const {default:factory}=await import(pathToFileURL(join(root,'generated/authority_preview.mjs')));
const src=readFileSync(join(root,'source-pose.mjs'),'utf8'),studio=readFileSync(join(root,'src/entities/character/studio-integration.js'),'utf8');
const T=new Function(readFileSync(join(root,'src/vendor/three-gltf.part.js'),'utf8')+'\nreturn three_module_exports;')();
const defs=src.slice(src.indexOf('const clamp01='),src.indexOf('export function createSourcePose(')).replace('export function decodePoseAction','function decodePoseAction');
const sourceUpdate=src.slice(src.indexOf(' function update(state'),src.indexOf('  if(initialized&&Boolean(action)')).replace(' function update(state,previous,alpha,dt,yaw,animate){','').replace('  player.pos.set(...state.slice(0,3));','');
const rootOracle=new Function('T','state','previous','alpha','dt','host','oldY',defs+'\nlet visualY=oldY;\n'+sourceUpdate+'\nreturn {root:root.toArray(),action};');
const fn=name=>{const i=studio.indexOf('function '+name+'(');assert(i>=0);return studio.slice(i,studio.indexOf('\n}',i)+2)};
const supportOracle=new Function('return (function(){const clamp01=x=>Math.max(0,Math.min(1,x));'+['sampleBodySupport','smoothBodyHeight','smoothLocomotionHeight','transitionBodyHeight','bodySupportCorrection'].map(fn).join('\n')+'\nreturn {sampleBodySupport,smoothLocomotionHeight,transitionBodyHeight,bodySupportCorrection};})()')();
const wasm=readFileSync(join(root,'generated/authority_preview.wasm'));
const cases=[{mode:'lab',name:'ledge',steps:[[180,1,0,false],[210,0,-1,false],[90,0,0,false]]},{mode:'lab',name:'stairs',steps:[[277,-1,0,false],[340,0,-1,false],[60,0,0,false]]},{mode:'lab',name:'curve-climb',spawn:[30.8,.45],steps:[[500,1,0,false],[60,0,0,false]]},{mode:'lab',name:'direct-rock',spawn:[31,4],steps:[[240,-1,0,false],[60,0,0,false]]},{mode:'lab',name:'water',steps:[[476,-1,0,true],[120,0,0,false]]},{mode:'starter',name:'starter',steps:[[360,1,0,false],[150,0,-1,false],[220,-1,0,true],[60,0,0,false]]}];
const rows=[],summary=[],dt=1/120;
for(const c of cases){
 const dir=join(root,'generated',c.mode),meta=JSON.parse(readFileSync(join(dir,'scene.json'))),glb=readFileSync(join(dir,'world.glb'));let s=readFileSync(join(dir,'scene.txt'),'utf8');
 if(c.spawn){const l=s.trimEnd().split('\n'),at=1+meta.boxes.length+3+meta.water.length;l[at]=[...c.spawn.map(x=>Math.round(x*1000)),meta.patches.length].join(' ');s=l.join('\n')+'\n';}
 const h=await open(()=>factory({wasmBinary:wasm}),s,glb,{secret:[91,0]});let prev=h.state(),oldY=null,bodyY=null,bodyRoot=null,vel=0,wasGround=false,gait=0,lastY=null,maxBodyDelta=0,maxRawDelta=0,stepped=0,actionCount=0,steps=0,initial=true;
 try{
 for(const [n,x,z,run] of c.steps)for(let i=0;i<n;i++){
  const p=h.step(x,z,run),raw=p[12]?h.poseAction():null;maxRawDelta=Math.max(maxRawDelta,Math.abs(p[1]-prev[1]));
  for(const alpha of [.5,1]){
   const queries=[];const floor=(x,z,max)=>{const y=h.floor(x,z,max);queries.push(x,z,max,Number.isFinite(y)?y:'-Infinity');return y};
   const a=rootOracle(T,p,prev,alpha,dt,{poseAction:()=>raw,floor},oldY),q=a.root;oldY=q[1];const ground=!!p[8]&&!p[10]&&!a.action,speed=Math.hypot(p[5],p[7]);let support={y:q[1],stepped:false},desired=0,expectedBody=NaN,lean=NaN;
   if(a.action){bodyY=bodyRoot=null;vel=0;wasGround=false;gait=0;lastY=null;actionCount++;const t=a.action.t,phase=(x,y)=>{const u=Math.max(0,Math.min(1,(t-x)/(y-x)));return u*u*(3-2*u)};const {kind,previous,oldTilt,tilt}=a.action;const lift=kind==='latch'?phase(0,1):phase(.26,1);lean=kind==='mantle'?(previous?.tilt??0)*(1-phase(0,.25)):kind==='crest'?(previous?.tilt??0)*(1-phase(.14,.84)):tilt*lift+oldTilt*(1-lift);
   }else{
    if(ground)support=supportOracle.sampleBodySupport({x:q[0],y:q[1],z:q[2]},p[1],p[5],p[7],(x,z,y)=>floor(x,z,y+.48));if(support.stepped)stepped++;
    // Same deterministic foot-error inputs for both scalar body solvers;
    // this does not assert posed-foot or full mesh parity.
    gait+=(speed-gait)*(1-Math.exp(-dt*12));const errors=[.04*Math.sin(p[3]*.1),.02*Math.cos(p[3]*.1)];desired=ground?supportOracle.bodySupportCorrection(errors,support.stepped):0;
    if(ground&&wasGround&&Number.isFinite(bodyY)){const b=supportOracle.smoothLocomotionHeight(bodyY,vel,support.y+desired,dt,gait);bodyY=b.y;vel=b.velocity;}else{bodyY=supportOracle.transitionBodyHeight(bodyY,bodyRoot,q[1],support.y+desired,dt,ground,wasGround,speed,initial);vel=0;}
    bodyRoot=q[1];wasGround=ground;expectedBody=bodyY;if(lastY!==null&&ground)maxBodyDelta=Math.max(maxBodyDelta,Math.abs(bodyY-lastY));lastY=bodyY;
   }
   rows.push([c.name,initial?1:0,alpha,dt,...p,...prev,raw?1:0,...(raw??Array(82).fill(0)),...q,support.y,support.stepped?1:0,desired,expectedBody,lean,queries.length/4,...queries].join(' '));initial=false;steps++;
  }prev=p;
 }summary.push({name:c.name,frames:steps,stepped,actionCount,maxBodyDelta,maxRawDelta,final:prev.slice(0,3)});
 }finally{h.close();}
}
assert(summary.find(x=>x.name==='stairs').final[1]>2.60);
assert(summary.some(x=>x.actionCount>0)&&summary.some(x=>x.stepped>0));
const tmp=mkdtempSync(join(tmpdir(),'sb-native-root-')),kotlin=join(repo,'platform/android/app/src/main/java/dev/sernbeld/authority');
try{
 writeFileSync(join(tmp,'root-rows.txt'),rows.join('\n')+'\n');
 writeFileSync(join(tmp,'RootCheck.java'),`package dev.sernbeld.authority;
import java.nio.file.*;
import java.util.*;
public class RootCheck {
 static double max=0;static int comparisons=0;
 static void near(double a,double b,String where){double e=Math.abs(a-b);if(!Double.isFinite(e)||e>1e-9)throw new AssertionError(where+" "+a+" != "+b);max=Math.max(max,e);comparisons++;}
 static double[] arr(String[] a,int off,int n){double[] r=new double[n];for(int i=0;i<n;i++)r[i]=Double.parseDouble(a[off+i]);return r;}
 public static void main(String[] args)throws Exception{
  NativeVisualRoot root=new NativeVisualRoot();int count=0,actions=0,queries=0,steps=0;
  for(String l:Files.readAllLines(Path.of("root-rows.txt"))){
   String[] a=l.split(" ");boolean init=a[1].equals("1");if(init)root.reset();double alpha=Double.parseDouble(a[2]),dt=Double.parseDouble(a[3]);double[] p=arr(a,4,13),prev=arr(a,17,13),raw=arr(a,31,82);boolean action=a[30].equals("1");double[] expect=arr(a,113,8);int n=Integer.parseInt(a[121]);int[] i={0};String where=a[0]+" tick "+p[3]+" frame "+alpha;
   kotlin.jvm.functions.Function3<Double,Double,Double,Double> floor=(x,z,h)->{if(i[0]>=n)throw new AssertionError("extra query "+where);int k=122+4*i[0]++;near(x,Double.parseDouble(a[k]),where+" floor x");near(z,Double.parseDouble(a[k+1]),where+" floor z");near(h,Double.parseDouble(a[k+2]),where+" floor h");return Double.parseDouble(a[k+3]);};
   NativeTraversalPose pose=action?NativeTraversalPose.Companion.decode(raw).atRender(alpha):null;
   double[] q=root.root(p,prev,alpha,dt,pose,floor);for(int k=0;k<3;k++)near(q[k],expect[k],where+" root "+k);
   if(action){root.resetBody();near(pose.lean(),expect[7],where+" lean");actions++;}
   else{boolean ground=p[8]!=0&&p[10]==0;double speed=Math.hypot(p[5],p[7]);NativeVisualRoot.Support s=ground?NativeVisualRoot.Companion.sample(q,p[1],p[5],p[7],floor):new NativeVisualRoot.Support(q[1],false);near(s.getY(),expect[3],where+" support");if(s.getStepped()!=(expect[4]!=0))throw new AssertionError("step classification "+where);if(s.getStepped())steps++;root.speed(speed,dt);double desired=ground?NativeVisualRoot.Companion.correction(Arrays.asList(.04*Math.sin(p[3]*.1),.02*Math.cos(p[3]*.1)),s.getStepped()):0;near(desired,expect[5],where+" correction");near(root.body(q[1],s.getY(),desired,dt,ground,speed),expect[6],where+" body");}
   if(i[0]!=n)throw new AssertionError("floor count "+where);queries+=n;count++;
  }System.out.println("PASS "+count+" actual WASM render samples; "+actions+" action samples; "+steps+" stepped support samples; "+queries+" actual floor queries; "+comparisons+" scalar comparisons; max error "+max);
 }
}`);
 execFileSync('kotlinc',['TraversalIK.kt','NativeTraversalPose.kt','NativeVisualRoot.kt'].map(f=>join(kotlin,f)).concat(['-include-runtime','-d','pose.jar']),{cwd:tmp,stdio:'inherit'});
 execFileSync('javac',['-cp','pose.jar','-d','.','RootCheck.java'],{cwd:tmp,stdio:'inherit'});
 execFileSync('java',['-cp','pose.jar'+(process.platform==='win32'?';':':')+'.','dev.sernbeld.authority.RootCheck'],{cwd:tmp,stdio:'inherit'});
 console.log(JSON.stringify(summary,null,2));
}finally{rmSync(tmp,{recursive:true,force:true});}

// Diagnostic selection and scene navigation never enter the product import graph.
import {startRuntime,regionProfile} from './preview.mjs';
export function diagnosticProfile(mode){
 if(mode==='region'||mode==='region-outer')return {...regionProfile,mode};
 const lab=mode==='lab',starter=mode==='starter',outerRegion=mode==='region'||mode==='region-outer',roofRegion=mode==='region-roof',highlandRegion=mode==='region-highland',region=outerRegion||roofRegion||highlandRegion||mode==='region-rock',town=mode==='town'||region,wand=mode==='encounter-wand',group=mode==='encounter-group'||wand,armedPose=mode==='encounter-pose-live-equipped',livePose=armedPose||mode==='encounter-pose-live',fullPose=mode==='encounter-pose-full'||livePose,pose=mode==='encounter-pose'||fullPose,isolated=mode==='encounter'||group||pose,encounter=outerRegion||isolated,world=lab||starter||town||encounter;
 const contentPath=wand?'encounter-wand/':group?'encounter-group/':pose?(armedPose?'encounter-pose-live-equipped/':livePose?'encounter-pose-live/':fullPose?'encounter-pose-full/':'encounter-pose/'):isolated?'encounter/':region?(outerRegion?'region-outer/':roofRegion?'region-roof/':highlandRegion?'region-highland/':'region/'):town?'town/':starter?'starter/':lab?'lab/':'./',label=wand?'Original equipped wand group':group?'Original skeletal group':pose?(armedPose?'Source equipped live pose evaluation':livePose?'Source live pose encounter':fullPose?'Source full-body pose encounter':'Source sampled pose encounter'):isolated?'Original skeletal encounter':region?'Original full terrain grid':town?'Original town corridor':starter?'Original starter terrain / V10 plot':lab?'Original motion-lab subset':'V10 original GLB',saveKey='sernbeld.authority.preview.v1'+(wand?'.encounter-wand.v1':group?'.encounter-group.v1':pose?(armedPose?'.encounter-pose-live-equipped.v1':livePose?'.encounter-pose-live.v1':fullPose?'.encounter-pose-full.v1':'.encounter-pose.v1'):isolated?'.encounter.v1':region?(outerRegion?'.region.v5':roofRegion?'.region.v4':highlandRegion?'.region.v3':'.region.v2'):town?'.town.v9':starter?'.starter':lab?'.lab':'');
 return {mode,starter,outerRegion,region,town,wand,livePose,fullPose,pose,isolated,encounter,world,contentPath,label,saveKey};
}
export function startDiagnostic({mode=null,query=new URLSearchParams(),resetLabel=null,wasmBytes=null,saveStore=null}={}){
 const profile=diagnosticProfile(mode);
 const {wand,livePose,fullPose,pose,isolated,region,town,starter}=profile;
 const armedPose=mode==='encounter-pose-live-equipped',group=mode==='encounter-group'||wand,lab=mode==='lab';
 // The navigation is diagnostic-only; preserve the old ordering including aliases.
 const configureEntry=()=>{
 document.querySelector('#scene-switch').href=wand?'?scene=v10':group?'?scene=encounter-wand':pose?(armedPose?'?scene=encounter-group':livePose?'?scene=encounter-pose-live-equipped':fullPose?'?scene=encounter-pose-live':'?scene=encounter-pose-full'):isolated?'?scene=encounter-pose':region?'?scene=encounter':town?'?scene=region':starter?'?scene=town':lab?'?scene=starter':'?scene=lab';document.querySelector('#scene-switch').textContent=wand?'Blacksmith':group?'Wand encounter':pose?(armedPose?'Combat group':livePose?'Equipped live pose':fullPose?'Live pose encounter':'Full-body pose encounter'):isolated?'Source pose encounter':region?'Combat encounter':town?'Full region':starter?'Town corridor':lab?'Starter terrain':'Motion lab';
 if(resetLabel){const link=document.querySelector('#scene-switch');link.textContent=resetLabel;link.href='#';link.onclick=e=>{e.preventDefault();location.reload();};}
 };
 return startRuntime({profile,query,diagnostic:true,configureEntry,wasmBytes,saveStore});
}

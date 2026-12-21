import {cpSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';

// Stage authored modules unchanged. Three and GLTFLoader share one vendor scope.
export function stageRender(root,out){
 const generated=resolve(out,'generated');
 mkdirSync(generated,{recursive:true});
 cpSync(resolve(root,'platform/web/render'),resolve(out,'render'),{recursive:true});
 cpSync(resolve(root,'src'),resolve(out,'src'),{recursive:true,filter:path=>!path.endsWith('.part.js')});
 const workbench=resolve(out,'src/ui/skill-workbench.js');
 writeFileSync(workbench,readFileSync(workbench,'utf8').replaceAll('./assets/ui-icons.svg#','#'));
 const three=readFileSync(resolve(root,'src/vendor/three-gltf.part.js'),'utf8');
 writeFileSync(resolve(generated,'three-gltf.mjs'),three+'\nexport {three_module_exports as T,GLTFLoader as Loader};\n');
 const digest=createHash('sha256').update(readFileSync(resolve(out,'src/world/town-v14.js'))).digest('hex');
 writeFileSync(resolve(generated,'town-registration.mjs'),'export const digest='+JSON.stringify(digest)+';\n');
}

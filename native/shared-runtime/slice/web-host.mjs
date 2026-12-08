import factory from './build/wasm/slice.mjs';
export async function openSlice(script,scene,glb){
 const wasm=await factory();const start=performance.now();
 const encoder=new TextEncoder(),arrays=[encoder.encode(script),encoder.encode(scene),new Uint8Array(glb)],ptrs=[];
 try{
  for(const a of arrays){const p=wasm._malloc(a.byteLength+1);if(!p)throw Error('allocation');ptrs.push(p);wasm.HEAPU8.set(a,p);wasm.HEAPU8[p+a.byteLength]=0;}
  if(!wasm._slice_init(...ptrs.flatMap((p,i)=>[p,arrays[i].byteLength])))throw Error(wasm.UTF8ToString(wasm._slice_error()));
 }catch(e){wasm._slice_close();throw e;}finally{for(const p of ptrs)wasm._free(p);}
 const state=()=>Array.from(wasm.HEAPF64.subarray(wasm._slice_state()/8,wasm._slice_state()/8+9));
 return {vertices:wasm._slice_vertex_count(),initMs:performance.now()-start,heapBytes:()=>wasm.HEAPU8.byteLength,state,
  step(x,z,run=false,jump=false){if(!wasm._slice_step(x,z,+run,+jump))throw Error(wasm.UTF8ToString(wasm._slice_error()));return state();},
  close(){wasm._slice_close();}};
}

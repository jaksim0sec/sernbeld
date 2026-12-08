// No production wiring. The legacy tree owns geometry and registration order.
// ABI: float64 records [minXYZ,maxXYZ,escapeIndex,faceIndex]; -1 = internal.
// Output indices refer to original face objects; no geometry crosses per query.
export function packTree(tree){
  const rows=[],faces=[];
  function add(node,face=-1){
    const index=rows.length/8;
    rows.push(...node.bounds.min,...node.bounds.max,0,face);
    return index;
  }
  function walk(node){
    const i=add(node);
    if(node.faces){
      for(const f of node.faces){
        const j=add(f,faces.length);faces.push(f);rows[j*8+6]=j+1;
      }
    }else{walk(node.left);walk(node.right);}
    rows[i*8+6]=rows.length/8;
  }
  walk(tree);
  return {nodes:new Float64Array(rows),faces};
}
export function createQuery(tree,reference,module=null){
  const fallback=(bounds,visit)=>reference(tree,bounds,visit);
  if(!module)return {backend:'js',visit:fallback,dispose(){}};
  const {nodes,faces}=packTree(tree),owned=[];
  const alloc=n=>{const p=module._malloc(n);if(!p)throw Error('allocation failed');owned.push(p);return p;};
  try{
    if(module._sb_runtime_version()!==1)throw Error('ABI mismatch');
    const np=alloc(nodes.byteLength),bp=alloc(48),op=alloc(Math.max(4,faces.length*4));
    module.HEAPF64.set(nodes,np/8);
    let disposed=false;
    return {backend:'wasm',visit(bounds,visit){
      if(disposed)throw Error('disposed query');
      const b=[...bounds.min,...bounds.max];
      // Legacy unbounded queries are not serialized into experimental batches.
      if(b.length!==6||!b.every(Number.isFinite))return fallback(bounds,visit);
      module.HEAPF64.set(b,bp/8);
      const n=module._sb_query(np,nodes.length/8,bp,op,faces.length);
      if(n<0)return fallback(bounds,visit);
      // Snapshot before callbacks: callbacks may re-enter the adapter.
      const ids=module.HEAP32.slice(op/4,op/4+n);
      for(const id of ids)visit(faces[id]);
    },dispose(){if(!disposed){disposed=true;for(const p of owned)module._free(p);}}};
  }catch(error){
    for(const p of owned)module._free(p);
    console.warn('Shared runtime unavailable:',error);
    return {backend:'js',visit:fallback,dispose(){}};
  }
}

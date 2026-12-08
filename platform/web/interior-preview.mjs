// Only owned detail geometries are released. Shared original materials,
// textures and structural meshes stay in the world. Physics is independent.
export function createInteriorPreview(T,model,room,host){
 const ids=new Set(room.nodeIndices),parts=[];
 model.scene.traverse(o=>{
  const idx=model.parser.associations.get(o)?.nodes;
  if(!ids.has(idx))return;
  const geometry=[];
  o.traverse(m=>{if(m.isMesh){m.geometry=m.geometry.clone();geometry.push(m.geometry);}});
  if(geometry.length)parts.push({o,parent:o.parent,geometry});
 });
 if(parts.length!==ids.size)throw Error('Original V10 detail node association mismatch '+parts.length+'/'+ids.size);
 for(const p of parts)p.o.removeFromParent();
 let active=false,loaded=false,lastUsed=0,mode=0;
 return {
  update(now){
   mode=host.interior(room,active);
   if(mode&&!active){for(const p of parts)p.parent.add(p.o);active=true;loaded=true;}
   else if(!mode&&active){for(const p of parts)p.o.removeFromParent();active=false;lastUsed=now;}
   if(active)lastUsed=now;
   else if(loaded&&now-lastUsed>=room.retainSeconds){for(const p of parts)for(const g of p.geometry)g.dispose();loaded=false;}
   return mode;
  },
  get active(){return active;},get loaded(){return loaded;},get count(){return parts.length;},
  dispose(){for(const p of parts){p.o.removeFromParent();for(const g of p.geometry)g.dispose();}active=false;loaded=false;}
 };
}

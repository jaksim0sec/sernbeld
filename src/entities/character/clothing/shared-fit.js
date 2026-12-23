// One set of clothes for every body. The shared body keeps the same vertices in
// every shape, so a garment moves exactly as the skin under it moved: weights,
// coverage, layers and reduced lists stay those of the authored garment.
// tools/fit-shared-garments.mjs bakes the moved surface; nothing is fitted at startup.
export const SHARED_FIT_SCALE=1/20000; // metres per unit
const ASSETS={'shirt-v1':'defaultShirts','pants-v1':'defaultPants'};
const read=(text,Type)=>new Type(Uint8Array.from(atob(text),c=>c.charCodeAt(0)).buffer);
export function applySharedFit(source,fits){
 if(fits?.version!==1)throw Error('Unknown shared garment fit');
 const {base}=fits,authored={...source};
 for(const [body,garments] of Object.entries(fits.bodies)){
  for(const [id,record] of Object.entries(garments)){
   const slot=ASSETS[id],asset=authored[slot]?.[base],bake=authored.garmentBakes?.[base]?.[id];
   if(!asset||!bake)throw Error('Shared garment source missing: '+id);
   const masks=record.hidden?{...bake.masks,[id==='pants-v1'?'main':'top']:read(record.hidden,Uint8Array)}:bake.masks;
   let fitted={...bake,masks};
   if(record.position){
    const position=Float32Array.from(read(record.position,Int16Array),v=>v*SHARED_FIT_SCALE),normal=Float32Array.from(read(record.normal,Int8Array),v=>v/127);
    if(position.length!==asset.position.length||normal.length!==position.length)throw Error('Shared garment fit is stale: '+id);
    source[slot]={...source[slot],[body]:Object.freeze({...asset,position,normal})};
    fitted={...fitted,rest:position,frame:null};
   }
   source.garmentBakes={...source.garmentBakes,[body]:{...source.garmentBakes[body],[id]:fitted}};
  }
  source.garmentLayers={...source.garmentLayers,[body]:source.garmentLayers[base]};
 }
 return source;
}

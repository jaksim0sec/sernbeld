// Bounds select coordinate limits. All populated grids carry spawn, patches and mesh.
export function sceneHeader(identity,bytes,boxes,{bounds='local',terrain=true,residents=false,integrated=false,diagnostic=false}={}){
 if(!/^[0-9a-f]{64}$/.test(identity)||!['local','region','outer'].includes(bounds)||
    (bounds!=='local'&&!residents)||(integrated&&bounds!=='outer')||(!terrain&&(residents||!boxes)))
  throw Error('Invalid scene header');
 return ['SBSCENE16',identity,bytes,boxes,bounds,+terrain,+residents,+integrated,+diagnostic].join(' ');
}

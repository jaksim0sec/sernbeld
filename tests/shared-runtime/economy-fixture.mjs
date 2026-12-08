import assert from 'node:assert/strict';
// Test-only source-location fixture. Commit movement through the real
// authority, then retain the current canonical economy and clock. There
// is no teleport API in the production runtime.
export async function relocateEconomy(open,scene,meta,current,position,predicate){
 const offsets=[[0,0],[.65,0],[-.65,0],[0,.65],[0,-.65],[1.25,0],[-1.25,0],[0,1.25],[0,-1.25],[1.2,1.2],[-1.2,1.2],[1.2,-1.2],[-1.2,-1.2]];
 const initial=current.save(),keep=initial.slice(initial.indexOf('SBLEDGER1 ')),clock=initial.split('\n')[0].split(' ')[4];
 assert(keep.startsWith('SBLEDGER1 '));
 for(const [dx,dz] of offsets){
  const lines=scene.split('\n');lines[4+meta.water.length]=[Math.round(position[0]+dx*1000),Math.round(position[2]+dz*1000),0,1].join(' ');
  const probe=await open(lines.join('\n'));let saved;
  try{
   probe.step(.3,0);for(let i=0;i<60;i++)probe.step(0,0);
   if(!probe.state()[8]||!probe.state()[4])continue;
   saved=probe.save();
  }finally{probe.close();}
  const body=saved.slice(0,saved.indexOf('SBLEDGER1 ')).split('\n'),h=body[0].split(' ');h[4]=clock;body[0]=h.join(' ');
  if(!current.restore(body.join('\n')+keep))continue;
  if(predicate(current))return current.save();
  assert(current.restore(initial));
 }
 assert(current.restore(initial));throw Error('No authored reachable fixture at '+position.join(','));
}

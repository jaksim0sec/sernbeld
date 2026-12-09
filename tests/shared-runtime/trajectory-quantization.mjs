// Test-only fixed-point boundary simulation of the native commit_position.
export const roundAt=(v,scale=1e6)=>Math.sign(v)*Math.round(Math.abs(v)*scale)/scale;
export function commit(w,p,correct,scale=1e6){
  const quant=v=>roundAt(v,scale);
  if(p.traversal)return;
  const x=p.pos.x,y=quant(p.pos.y),z=p.pos.z,rx=quant(x),rz=quant(z);
  let cx=rx,cz=rz;
  const clear=(a,b)=>!w.env.playerContacts(a,b,y,[],.35,null,null).length;
  if(correct&&!clear(rx,rz)&&clear(x,z)){
    const fx=Math.floor(x*scale),fz=Math.floor(z*scale);
    for(const [a,b] of [[fx,fz],[fx+1,fz],[fx,fz+1],[fx+1,fz+1]])if(clear(a/scale,b/scale)){cx=a/scale;cz=b/scale;break;}
  }
  p.pos.set(cx,y,cz);p.vel.set(quant(p.vel.x),quant(p.vel.y),quant(p.vel.z));
}

// The existing deterministic route sequence, shared by the acceptance and diagnostic drivers.
export function trajectoryRoutes(dump,rand,routeCount=60){
  const mm=v=>v/1000;
  const anchors=[...dump.faces.map(f=>{const p=f.slice(3).map(mm);return [(p[0]+p[3]+p[6])/3,(p[2]+p[5]+p[8])/3];}),...dump.boxes.map(b=>[mm(b[0]+b[3])/2,mm(b[2]+b[5])/2])];
  const routes=[];
  const count=routeCount;
  for(let r=0;r<count;r++){
    const [ax,az]=anchors[Math.floor(rand()*anchors.length)];
    // Start 2.5-5 m away on open ground, push towards (and past) the geometry.
    let sx,sz,tries=0;
    do{const a=rand()*Math.PI*2,d=2.5+rand()*2.5;sx=ax+Math.cos(a)*d;sz=az+Math.sin(a)*d;tries++;}while(tries<20&&false);
    const dx=ax-sx,dz=az-sz,l=Math.hypot(dx,dz),moves=[];
    const skew=(rand()-.5)*1.2,run=rand()<.5,jumpAt=rand()<.25?Math.floor(rand()*90):-1;
    for(let i=0;i<150;i++){
      // World direction -> original input axes (yaw 0): x=dx, y=-dz.
      const turn=i>75?skew:skew*.3,c=Math.cos(turn),s=Math.sin(turn),wx=(dx*c-dz*s)/l,wz=(dx*s+dz*c)/l;
      // The shared Move contract carries integer 1/1000 stick units; feed both sides the same values.
      moves.push([Math.round(wx*1000)/1000,Math.round(-wz*1000)/1000,run?1:0,i===jumpAt?1:0]);
    }
    routes.push({sx,sz,moves});
  }
  return routes;
}

// Reads the ground of one place once, so that steering never has to ask the
// scene again: standing room and what joins each cell to the next, a walk or a
// ledge. The work is spread over ticks.
const RADIUS=.33,HEIGHT=1.65,STEEP=1.15;
export function createSurvey(host,{x,z,y,half,cell=1,mantle=1.6,drop=3}){
 const n=Math.max(4,Math.round(half*2/cell)),x0=x-n*cell/2,z0=z-n*cell/2,size=n*n;
 const top=new Float64Array(size).fill(NaN),open=new Uint8Array(size),east=new Uint8Array(size),south=new Uint8Array(size);
 const at=i=>[x0+(i%n+.5)*cell,z0+(Math.floor(i/n)+.5)*cell],start=Math.floor(n/2)*n+Math.floor(n/2);
 // Outwards from the middle: each cell is looked for near its neighbour's
 // height, so a roof or a bridge above does not stand in for the ground.
 const queue=[start],seen=new Uint8Array(size);seen[start]=1;top[start]=y;let next=0,links=0;
 const room=(i)=>{
  const [px,pz]=at(i),water=host.water(px,pz);if(water!==null&&water-top[i]>.6)return 0;
  // Too steep to stand on is as good as closed.
  const by=(dx,dz)=>host.floor(px+dx,pz+dz,top[i]+.6)??top[i]+1;
  if(Math.hypot(by(.25,0)-by(-.25,0),by(0,.25)-by(0,-.25))>.5*STEEP)return 0;
  const q=host.moveActor(px,top[i],pz,.012,0,RADIUS,HEIGHT);return +(q[0]-px>.006);
 };
 function look(i){
  const [px,pz]=at(i),near=top[i],h=host.floor(px,pz,near+1.7)??host.floor(px,pz,400);
  if(h===null){top[i]=near;return;}
  top[i]=h;open[i]=room(i);
  const cx=i%n,cz=Math.floor(i/n);
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const ax=cx+dx,az=cz+dz,j=az*n+ax;if(ax<0||az<0||ax>=n||az>=n||seen[j])continue;seen[j]=1;top[j]=h;queue.push(j);}
 }
 function join(i,j){
  if(!open[i]||!open[j])return 0;
  const [ax,az]=at(i),[bx,bz]=at(j);let q=[ax,top[i],az];const parts=Math.ceil(cell/.25);
  for(let k=0;k<parts;k++)q=host.moveActor(q[0],q[1],q[2],(bx-ax)/parts,(bz-az)/parts,RADIUS,HEIGHT);
  if(Math.hypot(q[0]-bx,q[2]-bz)<.12&&Math.abs(q[1]-top[j])<.3)return 1;
  const gap=Math.abs(top[i]-top[j]),over=Math.max(top[i],top[j])+1.1;
  if(gap<.25||gap>Math.max(mantle,drop))return 0;
  return host.ray({x:ax,y:over,z:az},{x:(bx-ax)/cell,y:0,z:(bz-az)/cell},cell)>=cell-.02?2:0;
 }
 return {x0,z0,n,cell,top,open,east,south,
  covers:(px,pz,m=0)=>px>x0+m&&pz>z0+m&&px<x0+n*cell-m&&pz<z0+n*cell-m,
  // Returns true once everything has been read.
  read(budget=48){
   while(budget-->0){
    if(next<queue.length)look(queue[next++]);
    else if(links<size){const i=links++;if(i%n<n-1)east[i]=join(i,i+1);if(i<size-n)south[i]=join(i,i+n);}
    else return true;
   }
   return next>=queue.length&&links>=size;
  },
  // Share of the place one can stand on.
  get room(){let k=0;for(const v of open)k+=v;return k/size;}};
}
// The nearest place to stand for a body that is wedged between steep faces or
// hangs somewhere without getting on; towards `goal` if that is equally near.
export function foothold(host,{x,y,z},goal=null){
 let best=null,least=Infinity;
 for(const r of [.7,1.2,1.8,2.5,3.3])for(let k=0;k<12;k++){
  const a=k*Math.PI/6,px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r,h=host.floor(px,pz,y+1.9);
  if(h===null||Math.abs(h-y)>2.2)continue;
  const w=host.water(px,pz);if(w!==null&&w-h>.6)continue;
  const at=(dx,dz)=>host.floor(px+dx,pz+dz,h+.6)??h+1;
  if(Math.hypot(at(.25,0)-at(-.25,0),at(0,.25)-at(0,-.25))>.42)continue;
  if(host.moveActor(px,h,pz,.012,0,RADIUS,HEIGHT)[0]-px<.006)continue;
  const score=r+.4*Math.abs(h-y)+(goal?.25*Math.hypot(goal.x-px,goal.z-pz):0);if(score<least){least=score;best={x:px,y:h,z:pz,r};}
 }
 return best;
}
// One body on the shared movement solver, driven by where the fight wants it.
//   shape   small and ordinary bodies pull themselves up; the bigger ones not
export const shapes=Object.freeze([{mantle:1.3,climb:0},{mantle:1.6,climb:1.4},{mantle:1.1,climb:0},{mantle:0,climb:0}]);

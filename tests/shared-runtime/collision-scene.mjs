import {sceneHeader} from '../../content/worlds/scene-header.mjs';
// Synthetic conformance scene (test-only, not game content). Exercises the
// original WorldCollision branches the exported scenes do not reach: open
// support meshes with seams, block-only (non-support) faces, rotated closed
// solids, stacked boxes and narrow gaps. Geometry is integer millimetres.
import {writeFileSync,mkdirSync} from 'node:fs';
export function writeCollisionScene(dir){
  mkdirSync(dir,{recursive:true});
  const faces=[],mm=v=>Math.round(v*1000);
  const tri=(source,support,traverse,a,b,c)=>faces.push([source,support,traverse,...a,...b,...c].map((v,i)=>i<3?v:mm(v)));
  // Closed outward-wound solid from 8 corners (rotated box / wedge).
  const solid=(source,support,traverse,corners)=>{
    const c=[0,1,2].map(k=>corners.reduce((s,p)=>s+p[k],0)/8);
    for(const q of [[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]){
      let [a,b,d,e]=q.map(i=>corners[i]);
      const u=b.map((v,k)=>v-a[k]),v=d.map((v,k)=>v-a[k]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      const m=[0,1,2].map(k=>(a[k]+b[k]+d[k]+e[k])/4-c[k]);
      if(n[0]*m[0]+n[1]*m[1]+n[2]*m[2]<0)[a,b,d,e]=[e,d,b,a];
      tri(source,support,traverse,a,b,d);tri(source,support,traverse,a,d,e);
    }
  };
  const rotated=(cx,cz,hx,hz,y0,y1,yaw)=>{const c=Math.cos(yaw),s=Math.sin(yaw),p=(x,z,y)=>[cx+x*c+z*s,y,cz-x*s+z*c];
    return [p(-hx,-hz,y0),p(hx,-hz,y0),p(hx,hz,y0),p(-hx,hz,y0),p(-hx,-hz,y1),p(hx,-hz,y1),p(hx,hz,y1),p(-hx,hz,y1)];};
  solid(1,1,1,rotated(0,-6,1.2,.8,0,1.1,.52));          // rotated closed walkable block
  solid(2,1,0,rotated(5,-6,.6,.6,0,3.2,.21));           // tall closed pillar (support, no traversal)
  // Wedge: steep sloped top (closed, support) -> meshSlope slide branch.
  solid(3,1,1,[[-3,0,2],[-1,0,2],[-1,0,4],[-3,0,4],[-3,2.6,2],[-1,.1,2],[-1,.1,4],[-3,2.6,4]]);
  // Open curved walkable patch with seams (connectedWalkFace / reachableWalkFace).
  const H=(x,z)=>.35*Math.sin(x*.9)*Math.cos(z*.7)+.4;
  for(let i=0;i<8;i++)for(let j=0;j<8;j++){const x0=4+i*.5,z0=1+j*.5,x1=x0+.5,z1=z0+.5;
    const a=[x0,H(x0,z0),z0],b=[x1,H(x1,z0),z0],c=[x1,H(x1,z1),z1],d=[x0,H(x0,z1),z1];
    tri(4,1,1,a,d,c);tri(4,1,1,a,c,b);}
  // Block-only open faces: tilted slab overhead and a lean-to plank (meshDescent / ceiling / sweeps).
  tri(5,0,0,[-2,1.9,-2],[2,2.3,-2],[2,2.3,-.5]);tri(5,0,0,[-2,1.9,-2],[2,2.3,-.5],[-2,1.9,-.5]);
  tri(6,0,0,[8,0,-4],[8,0,-2],[9.5,1.6,-2]);tri(6,0,0,[8,0,-4],[9.5,1.6,-2],[9.5,1.6,-4]);
  tri(6,0,0,[-6,.8,-6],[-4,.8,-6],[-4,.6,-3]);           // low block-only shelf (descent target)
  // Authored boxes: pillar, low step, thin wall with a 0.68 m gap, stacked plinth.
  const boxes=[[3000,0,3000,4000,2500,4000,1],[-6000,0,1000,-4500,300,2500,1],[-8000,0,-1000,-7900,2000,3000,1],
    [-8000,0,3680,-7900,2000,6000,1],[10000,0,2000,12000,600,4000,1],[10500,600,2500,11500,2200,3500,1]];
  const lines=[sceneHeader('c'.repeat(64),64,boxes.length),...boxes.map(b=>b.join(' ')),
    '-20000 -20000 20000 3 3','0 0 0 0 0 0 0 0 0','1','12000 -12000 16000 -8000 1200',
    '0 6000 0 0',String(faces.length),...faces.map(f=>f.join(' '))];
  writeFileSync(dir+'/scene.txt',lines.join('\n')+'\n');
  return dir+'/scene.txt';
}

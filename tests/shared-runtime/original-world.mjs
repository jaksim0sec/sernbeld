// Original-runtime oracle: executes the ACTUAL repository Player class and the
// ACTUAL src/core/world-collision-runtime.js bridge (not a re-port) on scene
// geometry dumped from the shared C++ Scene. Used only by conformance tests.
import {readFileSync} from 'node:fs';
import {DODGE,dodgeSpeed,followYawRate,framingYawRate,yawToward} from '../../src/core/combat-control.js';
import {createPlayerStats} from '../../src/core/entity-stats.js';
import {createRuntimeCollisionBridge} from '../../src/core/world-collision-runtime.js';
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const part=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);if(i<0||j<=i)throw Error('original source boundary changed: '+a);return s.slice(i,j);};

export function createOriginalWorld(dump,{diagnostics=false,authoredTraversal=false,originalMeshes=new Map()}={}){
  const game=read('src/gameplay/gameplay.part.js'),render=read('src/render/world-render.part.js'),region=read('src/world/region.part.js');
  const T=new Function(read('src/vendor/three-gltf.part.js')+';return three_module_exports;')();
  const m=v=>v/1000;
  const t=dump.terrain;
  // Same terrain/patch semantics as the shared Scene (game/world/surfaces.cpp).
  const terrain=(x,z)=>{
    for(let i=dump.patches.length-1;i>=0;i--){const [minx,minz,maxx,maxz,h0,h1,axis]=dump.patches[i];
      if(x<m(minx)||x>=m(maxx)||z<m(minz)||z>=m(maxz))continue;
      const a=m(axis?minz:minx),b=m(axis?maxz:maxx),g=m(h1-h0)/(b-a);return m(h0)+((axis?z:x)-a)*g;}
    if(t.nx<2||t.nz<2)return 0;
    const cell=m(t.cell),gx=(x-m(t.x))/cell,gz=(z-m(t.z))/cell;
    if(gx<0||gz<0||gx>=t.nx-1||gz>=t.nz-1)return 0;
    const i=Math.floor(gx),j=Math.floor(gz),u=gx-i,v=gz-j,k=j*t.nx+i,H=t.heights;
    const a=m(H[k]),b=m(H[k+1]),c=m(H[k+t.nx]),d=m(H[k+t.nx+1]);
    return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
  };
  let playerSource=part(game,'var _n =','var CameraRig =');
  if(diagnostics){
    // Instrument the real extracted source, not a second implementation.
    const a=playerSource.indexOf('  candidate(dx,dz){'),b=playerSource.indexOf('  blocked(',a);
    if(a<0||b<0)throw Error('Player.candidate source boundary changed');
    let candidate=playerSource.slice(a,b);
    const anchor='let floor=playerFloor(x,z,limit,PLAYER.radius,this.solids);';
    if(!candidate.includes(anchor))throw Error('candidate floor anchor changed');
    candidate=candidate.replace(anchor,anchor+'\n    const record=(reason,result)=>{this.__candidateDiagnostic?.({reason,origin:[p.x,p.y,p.z],delta:[dx,dz],limit,terrain,floor,target:[result.x,result.y,result.z],contacts:result.contacts});return result;};');
    const reasons=['boundary','terrain','mesh-grade','ground-grade','rise','ceiling','overlap','static-sweep','clear'];
    let i=0;
    candidate=candidate.replace(/return (\{(?:contacts:|x,z,y,contacts:)[^;\n]+\});/g,(_,result)=>'return record('+JSON.stringify(reasons[i++])+','+result+');');
    if(i!==reasons.length)throw Error('unexpected Player.candidate return count '+i);
    playerSource=playerSource.slice(0,a)+candidate+playerSource.slice(b);
    const hit='const hit=this.candidate(mx*hi,mz*hi);';
    if(!playerSource.includes(hit))throw Error('Player.tryMove bisection anchor changed');
    playerSource=playerSource.replace(hit,'this.__bisectDiagnostic?.(lo,hi);'+hit);
  }
  const env=new Function('Vector3','Vector2','sample','stairSurface','waterLevel','normalAt','World','HALF','GRID_N','CFG','clamp2','createPlayerStats','DODGE','dodgeSpeed','followYawRate','framingYawRate','yawToward','neutralMove','createRuntimeCollisionBridge',
    part(region,'var PLAYER =','var ring =')+part(render,'var CELL =','function occupiedAt')+playerSource+
    'WorldCollision=createRuntimeCollisionBridge({query,inside,local,playerContact,roofInFoot,roofInOuter,roofSurfaceLocal,stairUV:()=>[-1,0,1],stairMinV:.02,stairMaxV:1});'+
    'return {Player,PLAYER,addBox,playerContacts,playerFloor,playerCeiling,playerSteepGround,WorldCollision,query,traversalAttempt,traversalStart,TRAVERSE_QUERY_LIMIT};'
  )(T.Vector3,T.Vector2,terrain,()=>null,()=>-100,(x,z,v)=>v.set(0,1,0),{},0,0,{cell:2.5,seaLevel:0},(x,a,b)=>Math.max(a,Math.min(b,x)),createPlayerStats,DODGE,dodgeSpeed,followYawRate,framingYawRate,yawToward,{x:0,y:0,mag:0},createRuntimeCollisionBridge);
  const WC=env.WorldCollision;
  // Register the ground as an exact analytical surface (as the original lab
  // and terrain registrations do) so groundSlope/playerSteepGround use the
  // geometric triangle normal rather than the unregistered fallback.
  const gradient=(x,z)=>{
    for(let i=dump.patches.length-1;i>=0;i--){const [minx,minz,maxx,maxz,h0,h1,axis]=dump.patches[i];
      if(x<m(minx)||x>=m(maxx)||z<m(minz)||z>=m(maxz))continue;const a=m(axis?minz:minx),b=m(axis?maxz:maxx),g=m(h1-h0)/(b-a);return [axis?0:g,axis?g:0,'patch:'+i];}
    if(t.nx<2||t.nz<2)return [0,0,'flat'];
    const cell=m(t.cell),gx=(x-m(t.x))/cell,gz=(z-m(t.z))/cell;
    if(gx<0||gz<0||gx>=t.nx-1||gz>=t.nz-1)return [0,0,'outside'];
    const i=Math.floor(gx),j=Math.floor(gz),u=gx-i,v=gz-j,k=j*t.nx+i,H=t.heights,a=m(H[k]),b=m(H[k+1]),c=m(H[k+t.nx]),d=m(H[k+t.nx+1]);
    return u+v<=1?[(b-a)/cell,(c-a)/cell,'tri:'+k+':0']:[(d-c)/cell,(d-b)/cell,'tri:'+k+':1'];
  };
  WC.analyticalGround({collisionId:'ground',bounds:{min:[-1e5,-1e4,-1e5],max:[1e5,1e4,1e5]},sample:(x,z)=>{
    const [gx,gz,featureId]=gradient(x,z),l=Math.hypot(gx,1,gz);return {point:[x,terrain(x,z),z],featureId,geometricNormal:[-gx/l,1/l,-gz/l]};}});
  const boxes=dump.boxes.map(([x0,y0,z0,x1,y1,z1,climbable])=>env.addBox({cx:m(x0+x1)/2,cy:m(y0+y1)/2,cz:m(z0+z1)/2,hx:m(x1-x0)/2,hy:m(y1-y0)/2,hz:m(z1-z0)/2,walk:true,...(authoredTraversal?{climbable:!!climbable}:{})}));
  // One original triangleMesh registration per authored source, faces in file order.
  const sources=new Map(),faceKey=[];
  dump.faces.forEach(([source,support,traverse,...p],i)=>{
    let s=sources.get(source);if(!s)sources.set(source,s={support:!!support,traverse:!!traverse,triangles:[]});
    faceKey[i]=[source,s.triangles.length];
    s.triangles.push([[m(p[0]),m(p[1]),m(p[2])],[m(p[3]),m(p[4]),m(p[5])],[m(p[6]),m(p[7]),m(p[8])]]);
  });
  for(const [id,s] of sources){const mantle=s.support&&s.traverse;WC.triangleMesh({collisionId:'mesh:'+id,triangles:originalMeshes.get(id)??s.triangles,support:s.support,mantle,climb:mantle});}
  for(const [x0,z0,x1,z1,surface] of dump.water)WC.water({contains:(x,z)=>x>=m(x0)&&x<m(x1)&&z>=m(z0)&&z<m(z1),surfaceAt:()=>m(surface),bottomAt:(x,z)=>terrain(x,z),
    bounds:{center:[m(x0+x1)/2,0,m(z0+z1)/2],half:[m(x1-x0)/2,1000,m(z1-z0)/2],min:[m(x0),-1000,m(z0)],max:[m(x1),1000,m(z1)]}});
  // Collider identity normalized to the C++ probe encoding.
  const identity=c=>{
    if(c?.type==='box')return ['box',boxes.indexOf(c)];
    if(c?.type==='triangleMesh')return ['source',c.collisionId];
    if(c?.featureId)return ['face',c.featureId];
    return ['unknown'];
  };
  return {env,WC,terrain,boxes,faceKey,identity,
    player(x,y,z){const p=new env.Player();p.teleport(x,z,0,0,y);return p;},
    input(x=0,y=0,run=false,jump=false){return {jump,move(){const n=Math.hypot(x,y);return {x:x/Math.max(1,n),y:y/Math.max(1,n),mag:Math.min(1,n)};},run:()=>run,consumeJump(){const v=this.jump;this.jump=false;return v;}};}
  };
}

// Walk from the unchanged spawn. Keep the same authority and movement inputs
// through gathering, the source outskirts actor, looting and return.
import assert from 'node:assert/strict';
export function journey(h,meta){
 const node=meta.economy.nodes[0],round=v=>v<0?-Math.round(-v):Math.round(v);
 function checkpoint(){
  const save=h.save();assert(h.restore(save));assert.equal(h.save(),save);
  return save;
 }
 function toward(target){
  const p=h.state(),x=target[0]-round(p[0]*1000),z=round(p[2]*1000)-target[2],n=Math.hypot(x,z);
  return [n,round(1000*x/(n||1))/1000,round(1000*z/(n||1))/1000];
 }
 function walk(target,radius){
  for(let i=0;i<9000;i++){
   const [n,x,z]=toward(target);
   if(n<radius)return;
   h.step(x,z,true,i%90===89);
  }
  assert.fail('Route blocked at '+h.state().slice(0,3));
 }
 assert.equal(h.state()[3],0);assert(h.encounter());
 walk(node.position,950);
 for(let i=0;i<60;i++)h.step(0,0,true);
 const e=h.economy();assert(e.gather);assert(h.economyCommand(e.revision,1,e.gather));checkpoint();
 walk(meta.encounter.position,12000);
 let admission;
 for(let i=0;i<1800;i++){
  const c=h.encounter();if(!c[3])break;
  const [n,x,z]=toward([round(c[5]*1000),0,round(c[7]*1000)]);
  if(c[11]){
   const first=!admission;if(first)admission=h.save();
   assert(h.encounterCommand(1));
   if(first)checkpoint();
  }
  h.step(n>1100?x:0,n>1100?z:0,true);
 }
 assert(admission);assert.equal(h.encounter()[3],0);checkpoint();
 assert(h.encounterCommand(2));assert(!h.encounterCommand(2));checkpoint();
 walk(node.position,1100);checkpoint();
 const lots=h.economy().lots.filter(l=>l[1]===1);
 assert(lots.some(l=>l[2]===node.item&&l[4]>0)&&lots.some(l=>l[2]===7&&l[4]===2));
 console.log('PASS one region: spawn, gather, live encounter, loot, return',h.state().slice(0,4));
 return admission;
}

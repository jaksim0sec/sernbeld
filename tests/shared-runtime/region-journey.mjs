// Walk from the unchanged spawn. Keep the same authority and movement inputs
// through gathering, the source outskirts actor, looting and return.
import assert from 'node:assert/strict';
export function journey(h,meta,{combat=true}={}){
 const node=meta.economy.nodes[0],round=v=>v<0?-Math.round(-v):Math.round(v);
 function checkpoint(){
  const save=h.save();assert(h.restore(save));assert.equal(h.save(),save);
  return save;
 }
 function toward(target){
  const p=h.state(),x=target[0]-round(p[0]*1000),z=round(p[2]*1000)-target[2],n=Math.hypot(x,z);
  return [n,round(1000*x/(n||1))/1000,round(1000*z/(n||1))/1000];
 }
 function walk(target,radius,arrived=()=>true){
  for(let i=0;i<9000;i++){
   const [n,x,z]=toward(target);
   if(n<radius&&arrived())return;
   h.step(x,z,true,i%90===89);
  }
  assert.fail('Route blocked at '+h.state().slice(0,3));
 }
 assert.equal(h.state()[3],0);assert(combat?h.encounter():!h.encounter());
 walk(node.position,3000,()=>h.economy().gather);

 const e=h.economy();assert(e.gather);assert(h.economyCommand(e.revision,1,e.gather));checkpoint();
 // Earn the missing silver and purchase from the actual scheduled smith.
 const vendor=meta.targets.find(t=>t.id===e.vendor),smith=meta.targets.find(t=>t.identity==='starter-smith-01');
 const transact=(...args)=>{assert(h.economyCommand(h.economy().revision,...args));checkpoint();};
 walk(vendor.position,3000,()=>h.economy().vendorReach);
 const herb=h.economy().lots.find(l=>l[1]===1&&l[2]===1);
 transact(3,vendor.id,herb[0],1,meta.economy.items[0].value);
 walk([-725000,0,544000],3000);
 walk([-758000,0,540000],3000);
 walk(smith.position,3000,()=>h.economy().smith===smith.id);
 transact(4,smith.id);
 const [record,,,price]=h.economy().equipment.find(row=>row[1]==='training_sword');
 assert(!h.economyCommand(h.economy().revision,5,smith.id,record,0,price-1));
 transact(5,smith.id,record,0,price);transact(6,0,record);
 assert.deepEqual(h.playerEquipment(),[[1,record,'training_sword',false]]);
 if(!combat){const save=checkpoint();console.log('PASS one product region: spawn, gather, sell, smith purchase, equip',h.state().slice(0,4));return save;}
 walk([-725000,0,544000],3000);
 walk(meta.economy.nodes[2].position,3000,()=>h.economy().gather);
 transact(1,h.economy().gather);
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

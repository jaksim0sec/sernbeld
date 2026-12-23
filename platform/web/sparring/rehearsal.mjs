// Every technique once, unseen, before anybody uses it. A new shader is built
// the moment it is first drawn, and on a phone that stops the picture for as
// long as a whole technique lasts. Here each effect runs through on hidden
// objects and its shaders are ordered ahead of time, a little per frame.
import {records,skills,byKey,natures} from './session.mjs';
import {createGestureProps} from '../../../src/entities/character/gesture-props.js';
const STEP=1/20;
export function createRehearsal({T,render,scene,camera,actor,extra=[]}){
 const seen=new Set(),held=new Set(),ready=new Set(),queue=[];let job=null,now=null;
 // Its flashes light nothing.
 const lights=[0,1].map(()=>({l:{position:new T.Vector3(),color:new T.Color(),distance:0,intensity:0},t:1,life:1,peak:0,shared:true,owner:null}));
 const key=m=>[m.type,m.side,m.transparent,m.blending,!!m.map,m.customProgramCacheKey?.()??'',m.vertexShader??'',m.fragmentShader??''].join('|');
 function order(root){
  let fresh=false;
  root.traverse(o=>{for(const m of [].concat(o.material??[])){const k=(o.isSkinnedMesh?'s':o.isInstancedMesh?'i':'')+key(m);if(!seen.has(k)){seen.add(k);fresh=true;}}});
  if(!fresh)return;render.compile(root,camera,scene);
  root.traverse(o=>{for(const m of [].concat(o.material??[]))m.userData.built=true;});
  // Held once more than its users do, a program outlives the last of them.
  for(const p of render.info.programs??[])if(!held.has(p)){held.add(p);p.usedTimes++;}
 }
 function* perform(weapon){
  const stance=records.get('claude.stance.'+weapon),blade=new T.Mesh(new T.BoxGeometry(.05,1,.02));blade.geometry.computeBoundingBox();
  const at=actor.group.position.clone().add(new T.Vector3(0,0,3));
  const gear=createGestureProps(T,actor,stance,{quality:2,mana:1,persistent:true,lights,actualWeapon:()=>blade,getOrigin:()=>actor.group.position,getGround:()=>actor.group.position.y,getCamera:()=>camera});
  try{
   gear.effects.visible=false;if(gear.weapon)gear.weapon.visible=false;yield;
   const list=weapon==='none'?[]:skills.filter(f=>f.weapon===weapon&&f.record);
   for(const [n,f] of list.entries())for(const paid of [true,false]){
    if(!gear.begin(f.record,{mana:paid?2.4:0,neutral:!paid,nature:natures[n%natures.length],quality:paid?2:0,hostile:null,onCombatQuery:q=>q.kind!=='segment',
     aim:{forward:{x:0,y:0,z:1},point:at.clone(),feet:at.clone(),place:p=>({...p})}}))continue;
    for(let t=0;t<=f.record.duration+(paid?.9:.2);t+=STEP){gear.update(Math.min(t,f.record.duration),STEP);if(gear.weapon)gear.weapon.visible=false;gear.effects.visible=false;order(gear.effects);yield;}
    gear.finish();yield;
   }
  }finally{gear.dispose();blade.geometry.dispose();blade.material.dispose();}
 }
 function* first(){for(const make of extra){make(order);yield;}}
 queue.push([null,first]);
 const ask=w=>{if(w&&!ready.has(w)&&now!==w&&!queue.some(q=>q[0]===w))queue.push([w,()=>perform(w)]);};
 function step(){
  if(!job){const next=queue.shift();if(!next)return false;now=next[0];job=next[1]();}
  try{if(job.next().done){ready.add(now);job=null;now=null;}}
  catch(error){console.warn('Rehearsal skipped',now,error);ready.add(now);job=null;now=null;}
  return !!(job||queue.length);
 }
 return {order,ask,get done(){return !job&&!queue.length;},
  // As much as fits; the rest waits for the next frame.
  tick(budget=3){if(!job&&!queue.length)return;const end=Date.now()+budget;while(step()&&Date.now()<end);},
  // All of one weapon now, without holding the page.
  async finish(w){if(w){ask(w);queue.sort((a,b)=>(b[0]===w||b[0]===null)-(a[0]===w||a[0]===null));}while((w?!ready.has(w):job||queue.length)){const end=Date.now()+12;while(step()&&Date.now()<end);await new Promise(r=>setTimeout(r));}}};
}

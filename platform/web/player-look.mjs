// The player's own hair and outfit: chosen in the menu, seen at once on the character
// beside it, kept per profile. Presentation only.
import {prepareUniform,wearUniform,wearDefaults} from './src/entities/character/clothing/registry.js';
import {HAIR_STYLES,HAIR_COLOR,normalizeHair} from './src/entities/character/hair/catalog.js';
const COLORS=[[HAIR_COLOR,'연분홍'],['#e3c48c','금발'],['#d5d8e2','은발'],['#a9775a','갈색'],['#6d4a3f','밤색'],['#3d383d','흑발'],['#a95a4c','적갈색'],['#5f6f95','남색']];
const DEFAULT={version:1,style:'bob-01',color:HAIR_COLOR};
export function openPlayerHair(storage,key){
 let hair=DEFAULT;
 try{const saved=storage.getItem(key);if(saved==='none')hair=null;else if(saved)hair=normalizeHair(JSON.parse(saved))??DEFAULT;}catch{}
 hair=hair&&normalizeHair(hair);let color=hair?.color??HAIR_COLOR,facing=false,outfit='plain';
 try{if(storage.getItem(key+'.outfit')==='officer')outfit='officer';}catch{}
 return {
  get value(){return hair;},
  // While choosing, the character turns to the viewer.
  get facing(){return facing;},
  // Asks for the outfit's file only when it is worn.
  async dress(actor){if(outfit==='officer'){await prepareUniform();if(outfit==='officer')wearUniform(actor);}else wearDefaults(actor);},
  mount(menu,actor,isOpen){
   const look=this;
   const box=document.createElement('section'),grid=document.createElement('div'),dyes=document.createElement('div'),clothes=document.createElement('div'),style=document.createElement('style');
   box.id='playerHair';box.setAttribute('aria-label','복장과 머리');grid.className='system-menu-grid';dyes.className='hair-dyes';clothes.className='system-menu-grid outfits';
   style.textContent=`#playerHair{display:grid;grid-template-columns:minmax(0,1fr);gap:.6rem}#playerHair .system-menu-grid{grid-template-columns:repeat(4,minmax(0,1fr))}
#playerHair .outfits{grid-template-columns:repeat(2,minmax(0,1fr))}#playerHair .system-menu-tile{min-height:3rem;padding:.4rem .1rem;font-size:.82rem}#playerHair [aria-pressed=true].system-menu-tile{background:var(--seed-white);color:#1a1a1a}
.hair-dyes{display:grid;grid-template-columns:repeat(8,minmax(0,1fr))}.hair-dyes button{min-width:0;height:2.75rem;padding:0;border:0;background:none;display:grid;place-items:center;cursor:pointer}
.hair-dyes i{width:1.7rem;height:1.7rem;border-radius:50%;background:var(--dye)}.hair-dyes [aria-pressed=true] i{box-shadow:0 0 0 .18rem #1a1a1a,0 0 0 .32rem var(--seed-white)}`;
   const mark=()=>{
    for(const b of clothes.children)b.setAttribute('aria-pressed',String(b.dataset.outfit===outfit));
    for(const b of grid.children)b.setAttribute('aria-pressed',String((hair?.style??'none')===b.dataset.hair));
    for(const b of dyes.children)b.setAttribute('aria-pressed',String(!!hair&&b.dataset.dye===color));
   };
   const wear=next=>{hair=next&&normalizeHair(next);actor.setHair(hair,{near:true});facing=true;try{storage.setItem(key,hair?JSON.stringify(hair):'none');}catch{}mark();};
   for(const [id,name] of [...Object.entries(HAIR_STYLES).map(([id,name])=>[id,name.replace(/^\d+ /,'').replace('레이어드 ','').replace('번헤어','번')]),['none','없음']]){
    const b=document.createElement('button');b.type='button';b.className='system-menu-tile';b.dataset.hair=id;b.textContent=name;
    b.onclick=()=>wear(id==='none'?null:{...(hair??DEFAULT),style:id,color});grid.append(b);
   }
   for(const [dye,name] of COLORS){
    const b=document.createElement('button');b.type='button';b.dataset.dye=dye;b.title=name;b.setAttribute('aria-label','머리색 '+name);b.style.setProperty('--dye',dye);b.append(document.createElement('i'));
    b.onclick=()=>{color=dye;wear({...(hair??DEFAULT),color});};dyes.append(b);
   }
   for(const [id,name] of [['plain','셔츠'],['officer','경관 제복']]){
    const b=document.createElement('button');b.type='button';b.className='system-menu-tile';b.dataset.outfit=id;b.textContent=name;
    b.onclick=()=>{outfit=id;facing=true;try{storage.setItem(key+'.outfit',id);}catch{}mark();look.dress(actor).catch(e=>console.warn('Outfit unavailable',e));};clothes.append(b);
   }
   document.head.append(style);box.append(clothes,grid,dyes);menu.prepend(box);mark();
   return {update(){if(facing&&!isOpen())facing=false;}};
  }
 };
}

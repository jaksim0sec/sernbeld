// Keeps the picture moving. The game starts at the quality meant for the device
// and gives up sharpness first, then detail, for as long as frames come late.
// The player can also pin a quality in the menu.
export const GRAPHICS_CHOICES=Object.freeze([['auto','자동'],['high','높음'],['medium','보통'],['low','낮음']].map(Object.freeze));
const ORDER=['low','medium','high'];
export function openGraphicsPace({storage,key,phone,preset,forced=null,ratio=()=>globalThis.devicePixelRatio||1}){
 let choice='auto';try{const v=storage.getItem(key);if(GRAPHICS_CHOICES.some(c=>c[0]===v))choice=v;}catch{}
 if(ORDER.includes(forced))choice=forced;
 const home=()=>choice==='auto'?phone?'medium':'high':choice;
 let level=home(),dpr=0,average=1/60,clock=0,late=0,ceiling=Infinity,rest=4,onLevel=()=>{};
 const cap=()=>Math.min(ratio(),preset(level).dpr),floor=()=>Math.min(cap(),preset(level).floor);
 const enter=(next,keep=false)=>{level=next;dpr=keep?Math.min(dpr,cap()):cap();ceiling=Infinity;late=clock=0;average=1/60;rest=2;onLevel(preset(level));};
 dpr=cap();
 return {
  get level(){return level;},get choice(){return choice;},get quality(){return preset(level);},get dpr(){return dpr;},
  watch(fn){onLevel=fn;},
  // Seconds since the last frame in, pixels per CSS pixel out.
  update(dt){
   if(rest>0){rest-=dt;return dpr=Math.min(dpr,cap());}
   average+=(dt-average)*.06;clock+=dt;const slow=average>1/42,step=average>1/26?.25:.125;
   if(clock<(average>1/26?.8:1.6))return dpr=Math.min(dpr,cap());
   const passed=clock;clock=0;
   if(slow&&dpr>floor()){ceiling=dpr-.0625;dpr=Math.max(floor(),dpr-step);late=0;}
   else if(slow&&choice==='auto'){late+=passed;const i=ORDER.indexOf(level);if(late>4&&i>0)enter(ORDER[i-1],true);}
   else{late=0;if(average<1/56&&dpr+.125<=Math.min(cap(),ceiling))dpr+=.125;}
   return dpr;
  },
  choose(next){if(!GRAPHICS_CHOICES.some(c=>c[0]===next))return;choice=next;try{storage.setItem(key,next);}catch{}enter(home());},
  mount(menu){
   const box=document.createElement('section'),style=document.createElement('style'),title=document.createElement('strong'),row=document.createElement('div');box.id='graphicsChoice';title.textContent='화질';row.setAttribute('role','radiogroup');row.setAttribute('aria-label','화질');
   style.textContent=`#graphicsChoice{display:grid;gap:.4rem;padding:.7rem 0}#graphicsChoice div{display:grid;grid-template-columns:repeat(4,1fr);gap:.35rem}#graphicsChoice button{min-height:2.75rem;border:1px solid rgba(255,255,255,.28);border-radius:.7rem;background:none;color:inherit;font:inherit;font-size:.86rem;cursor:pointer}#graphicsChoice button[aria-checked=true]{background:rgba(255,255,255,.9);color:#1c2622}`;
   const draw=()=>{for(const b of row.children)b.setAttribute('aria-checked',String(b.dataset.quality===choice));};
   for(const [id,label] of GRAPHICS_CHOICES){const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.quality=id;b.setAttribute('role','radio');b.onclick=()=>{this.choose(id);draw();};row.append(b);}
   box.append(title,row);draw();document.head.append(style);const above=menu.querySelector('#cameraTaste');above?above.after(box):menu.prepend(box);
  }
 };
}

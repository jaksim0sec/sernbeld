// How the player likes the follow camera: small steps round the authored frame,
// kept per profile. It only shifts what view.mjs asks for, so combat framing,
// swimming and collision keep working as they are.
export const CAMERA_TASTE=Object.freeze([
 Object.freeze({key:'pitch',label:'내려다보는 각도',min:-14,max:4,step:1,unit:'°',base:23}),
 Object.freeze({key:'fov',label:'화각',min:-14,max:4,step:1,unit:'°',base:52}),
 Object.freeze({key:'boom',label:'거리',min:-.5,max:1.2,step:.1,unit:'m',base:3.1}),
 Object.freeze({key:'pivot',label:'시선 높이',min:-.35,max:.15,step:.05,unit:'m',base:1.43})
]);
export const cleanTaste=raw=>Object.fromEntries(CAMERA_TASTE.map(({key,min,max})=>[key,Number.isFinite(raw?.[key])?Math.min(max,Math.max(min,raw[key])):0]));
export function openCameraTaste(storage,key){
 let value=cleanTaste();try{value=cleanTaste(JSON.parse(storage.getItem(key)));}catch{}
 const save=()=>{try{storage.setItem(key,JSON.stringify(value));}catch{}};
 return {
  get value(){return value;},
  // The authored frame of this moment, moved by the player's taste.
  frame:v=>({boom:Math.min(8,Math.max(1,v.boom+value.boom)),pivot:Math.min(3,Math.max(.5,+(v.pivot+value.pivot).toFixed(4))),fov:Math.min(90,Math.max(30,v.fov+value.fov))}),
  // Positive degrees look down more. Called back at once with the change in radians.
  mount(menu,onPitch){
   const box=document.createElement('section'),style=document.createElement('style');box.id='cameraTaste';box.setAttribute('aria-label','카메라');
   style.textContent=`#cameraTaste{display:grid;gap:.15rem;padding:.7rem 0}#cameraTaste header{display:flex;justify-content:space-between;align-items:center}#cameraTaste header button{min-height:2.75rem;padding:0 .8rem;border:0;background:none;color:inherit;font:inherit;opacity:.75;cursor:pointer}
#cameraTaste label{display:grid;grid-template-columns:1fr auto;align-items:center;font-size:.86rem}#cameraTaste input{grid-column:1/-1;width:100%;height:2.4rem;margin:0;accent-color:var(--seed-white,#fff);cursor:pointer}#cameraTaste output{font-variant-numeric:tabular-nums;opacity:.8}`;
   const head=document.createElement('header'),title=document.createElement('strong'),reset=document.createElement('button');title.textContent='카메라';reset.type='button';reset.textContent='처음 값';head.append(title,reset);box.append(head);
   const rows=CAMERA_TASTE.map(t=>{
    const label=document.createElement('label'),name=document.createElement('span'),out=document.createElement('output'),input=document.createElement('input');name.textContent=t.label;Object.assign(input,{type:'range',min:t.min,max:t.max,step:t.step});input.dataset.camera=t.key;label.append(name,out,input);box.append(label);
    const draw=()=>{input.value=value[t.key];out.textContent=(t.base+value[t.key]).toFixed(t.step<.1?2:t.step<1?1:0)+t.unit;};
    const set=v=>{const before=value[t.key];value={...value,[t.key]:v};if(t.key==='pitch')onPitch((v-before)*Math.PI/180);draw();save();};
    input.oninput=()=>set(+input.value);draw();return {set};
   });
   reset.onclick=()=>rows.forEach(r=>r.set(0));document.head.append(style);const above=menu.querySelector('#playerHair');above?above.after(box):menu.prepend(box);
  }
 };
}

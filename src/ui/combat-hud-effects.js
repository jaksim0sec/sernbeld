// Presentation-only pointer feedback. Do not capture, cancel or synthesize gameplay input.
const targets=['atk','jump','sprint','skillSatellite','skillsBtn','bagBtn','tpBtn'];
const pressed=new Map(),timers=new WeakMap();
export function replayHudClass(node,name,duration){
  let active=timers.get(node);if(!active){active=new Map();timers.set(node,active);}
  clearTimeout(active.get(name));
  node.classList.remove(name);
  // Restart only this local CSS animation; no gameplay delay or resource mutation.
  void node.offsetWidth;
  node.classList.add(name);
  active.set(name,setTimeout(()=>{node.classList.remove(name);active.delete(name);},duration));
}
function release(id){
  const button=pressed.get(id);if(!button)return;pressed.delete(id);
  if(![...pressed.values()].includes(button))button.classList.remove('hud-down');
}
function releaseAll(){for(const id of pressed.keys())release(id);}
for(const id of targets){
  const b=document.getElementById(id);if(!b)continue;
  b.addEventListener('pointerdown',e=>{
    if(e.button!==0||b.hidden||b.disabled)return;
    pressed.set(e.pointerId,b);b.classList.add('hud-down');
    if(id!=='skillSatellite')replayHudClass(b,'hud-flash',460);
  },{passive:true});
  b.addEventListener('lostpointercapture',e=>release(e.pointerId),{passive:true});
  b.addEventListener('click',e=>{if(e.detail===0&&id!=='skillSatellite'&&!b.disabled)replayHudClass(b,'hud-flash',460);});
}
for(const event of ['pointerup','pointercancel'])window.addEventListener(event,e=>release(e.pointerId),{capture:true,passive:true});
window.addEventListener('blur',releaseAll);
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseAll();});

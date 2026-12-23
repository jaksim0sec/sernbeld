// Houses, trees and rocks cast the same shadow frame after frame, so their part
// of the shadow map is drawn once and kept. Only what moves is drawn on top of a
// copy of it, which costs a handful of draws instead of a couple of hundred, and
// can therefore happen often enough for a walking shadow to look like walking.
export function createShadowCache(renderer,scene,light,moving=o=>o.name==='SERNBELD Studio Character'){
 const map=renderer.shadowMap,base=map.render,gl=renderer.getContext();let store=null,stale=true,only=false,passes=0;
 const frameOf=t=>renderer.properties.get(t).__webglFramebuffer;
 function copy(from,to){
  const s=renderer.state,{width:w,height:h}=to;
  s.bindFramebuffer(gl.READ_FRAMEBUFFER,frameOf(from));s.bindFramebuffer(gl.DRAW_FRAMEBUFFER,frameOf(to));
  gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST);
  s.bindFramebuffer(gl.READ_FRAMEBUFFER,null);
 }
 // Whole branches of the scene are switched off for the length of one pass.
 function pass(keep,args,clear){
  const hidden=[];for(const o of scene.children)if(o.visible&&moving(o)!==keep){o.visible=false;hidden.push(o);}
  const original=renderer.clear;if(clear)renderer.clear=clear;map.needsUpdate=true;
  try{base.apply(map,args);}finally{renderer.clear=original;for(const o of hidden)o.visible=true;}
 }
 map.render=function(...args){
  if(args[1]!==scene||!map.enabled||!map.needsUpdate||!args[0].includes(light))return base.apply(map,args);
  if(stale||!light.shadow.map||!store||store.width!==light.shadow.map.width){
   pass(false,args);const m=light.shadow.map;passes++;
   if(store?.width!==m.width||store.height!==m.height){store?.dispose();store=m.clone();renderer.initRenderTarget(store);}
   copy(m,store);stale=false;pass(true,args,()=>{});
  }else pass(true,args,()=>{const m=light.shadow.map,t=renderer.getRenderTarget();copy(store,m);renderer.state.bindFramebuffer(gl.FRAMEBUFFER,frameOf(t));});
 };
 return {
  // What stands still has changed, or the light has: draw all of it again.
  refresh(){stale=true;map.needsUpdate=true;},
  move(){map.needsUpdate=true;},get passes(){return passes;},
  dispose(){map.render=base;store?.dispose();}
 };
}

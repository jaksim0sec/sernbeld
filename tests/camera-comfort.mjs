import {initialViewPitch,transitionViewPitch,smoothCameraHeight,solveThirdBoom,solveTraversalCamera,sampleBodySupport,bodySupportCorrection,smoothBodyHeight} from '../src/entities/character/studio-integration.js';
import {DODGE,dodgeSpeed,followYawRate,framingYawRate,yawToward,TARGETING,approachDistance} from '../src/core/combat-control.js';
function regression(smoothCameraHeight,solveThirdBoom){
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 let y=0,max=0,raw=0;
 for(let i=0;i<120;i++){if(i%12===0)raw+=.18;const n=smoothCameraHeight(y,raw,1/60,true);max=Math.max(max,Math.abs(n-y));y=n;}
 check(max<.07,"stair camera still jumps: "+max);
 for(let i=0;i<120;i++)y=smoothCameraHeight(y,raw,1/60,true);
 check(Math.abs(y-raw)<.001,"camera never settles");
 check(smoothCameraHeight(null,50,1/60,true)===50,"teleport smearing");
 for(const fps of [30,60,120]){let a=0;for(let i=0;i<fps;i++)a=smoothCameraHeight(a,.4,1/fps,true);check(Math.abs(a-(.4-.4*Math.exp(-8)))<1e-8,"frame rate dependence");}
 const base={feet:{x:0,y:0,z:0},aimY:0,yaw:0,pitch:0,near:.2,fov:65,aspect:16/9,height:1.76,previous:3.1,reset:false,dt:1/60};
 const wall=z=>(o,d,limit)=>d.z>0?Math.max(0,Math.min(limit,(z-o.z)/d.z)):limit;
 const free=(_,__,limit)=>limit;
 let q=solveThirdBoom({...base,worldRay:free});check(!q.fallback&&Math.abs(q.boom-3.1)<1e-8,"open camera changed");
 q=solveThirdBoom({...base,worldRay:wall(1.6)});check(!q.fallback&&q.boom<1.6&&q.boom>=.85,"wall compression invalid");
 q=solveThirdBoom({...base,worldRay:wall(.35)});check(q.fallback&&q.boom===0,"camera entered body");
 q=solveThirdBoom({...base,previous:0,worldRay:free});check(!q.fallback&&q.boom>=.85&&q.boom<2,"recovery snaps or enters body");
 for(const pitch of [-1.5,-1,-.5,0,.5,1,1.5])for(const aspect of [.6,1.8,2.5]){
  q=solveThirdBoom({...base,pitch,aspect,previous:.1,worldRay:free});
  check(!q.fallback&&Number.isFinite(q.position.y),"steep pitch clearance failed");
  const p=q.position;check(p.y<-.18||p.y>1.98||Math.hypot(p.x,p.z)>=.5,"steep pitch enters body");
 }
 return {maxStairFrameDelta:max,rawStep:.18,checks:"stair, settle, teleport, 30/60/120fps, open boom, wall, fallback, recovery, 21 pitch/aspect cases"};
}
console.log('PASS camera comfort:',JSON.stringify(regression(smoothCameraHeight,solveThirdBoom)));

{
 const base={feet:{x:0,y:0,z:0},bodyFeet:{x:0,y:-.3,z:0},aimY:-.58,yaw:0,pitch:0,
  near:.2,fov:65,aspect:16/9,height:1.76,previous:3.1,reset:true,dt:1/60,surface:{nx:0,nz:-1}};
 const wall=(o,d,limit)=>d.z>0?Math.max(0,Math.min(limit,(.35-o.z)/d.z)):limit;
 const result=solveTraversalCamera({...base,worldRay:wall});
 if(result.fallback||result.position.z>=0||result.boom<1.65)throw Error('Traversal hid the avatar instead of selecting the open side');
 const corridor=(o,d,limit)=>Math.abs(d.z)<1e-9?limit:Math.max(0,Math.min(limit,((d.z>0?.55:-.55)-o.z)/d.z));
 const side=solveTraversalCamera({...base,worldRay:corridor});
 if(side.fallback||Math.abs(side.position.x)<1.6)throw Error('Traversal failed to find the lateral corridor');
 const free=(_,__,limit)=>limit;
 const recovered=solveTraversalCamera({...base,reset:false,previousView:result,worldRay:free});
 if(recovered.fallback||Math.abs(recovered.yaw-result.yaw)>.6)throw Error('Traversal camera snapped when clearance returned');
 console.log('PASS traversal camera: blocked orbit, lateral corridor, gradual recovery');
}

{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/gameplay/gameplay.part.js',import.meta.url),'utf8');
 const followSource=source.slice(source.indexOf('var MovementCameraFollow ='),source.indexOf('var CombatCameraFollow ='));
 const MovementCameraFollow=new Function('followYawRate','framingYawRate','yawToward',followSource+';return MovementCameraFollow;')(followYawRate,framingYawRate,yawToward);
 (function(MovementCameraFollow){
 const check=(ok,msg)=>{if(!ok)throw Error(msg);};
 const angle=(x)=>Math.atan2(Math.sin(x),Math.cos(x));
 function fixture(){
  const p={mode:"walk",yaw:0,teleportId:1,onGround:true,vel:{x:0,z:0}};
  const follow=new MovementCameraFollow();
  let x=0,y=1,looking=false;
  const input={move:()=>({x,y,mag:Math.hypot(x,y)}),isLooking:()=>looking};
  const step=(dt=1/60,manual=false,enabled=true)=>{
   follow.prepare(p,input,manual,enabled);
   const basis=p.moveBasisYaw??p.yaw;
   // Real walking speed (PLAYER.walk); the follow rate scales with speed.
   p.vel.x=(-Math.sin(basis)*y+Math.cos(basis)*x)*2.6;
   p.vel.z=(-Math.cos(basis)*y-Math.sin(basis)*x)*2.6;
   if(enabled)follow.update(dt,p);
  };
  return {p,follow,step,move:(a,b)=>{x=a;y=b;},look:v=>looking=v};
 }
 for(const fps of [30,60,120]){
  const f=fixture();f.step(1/fps);f.move(0,-1);
  let max=0;
  for(let i=0;i<fps*6;i++){
   const before=f.p.yaw;f.step(1/fps);max=Math.max(max,Math.abs(f.p.yaw-before));
   check(Math.abs(f.p.vel.x)<1e-8&&f.p.vel.z>2.599,"Auto camera bent the held movement vector");
  }
  check(Math.abs(angle(f.p.yaw-Math.PI))<.2,"Sustained retreat did not recenter at "+fps+" fps: "+f.p.yaw);
  check(max<=1.2/fps+1e-8,"Camera snapped during reversal");
  f.move(0,0);f.step();check(f.p.moveBasisYaw===null,"Movement basis not released at idle");
  f.move(0,1);f.step();check(f.p.vel.z>2.5,"New forward input does not follow recentered camera");
  const side=fixture();side.move(1,0);
  for(let i=0;i<fps*4;i++){const before=side.p.yaw;side.step(1/fps);check(Math.abs(side.p.yaw-before)<=1.2/fps+1e-8,"Strafe follow snapped");}
  check(side.p.yaw< -1.2&&side.p.yaw> -Math.PI/2-.05,"Strafe did not ease the orbit behind the travel direction: "+side.p.yaw);
  check(Math.abs(side.p.vel.x-2.6)<1e-8,"Strafe follow bent the held movement vector");
 }
 const quick=fixture();quick.move(0,-1);for(let i=0;i<24;i++)quick.step();
 check(quick.p.yaw===0,"A short step back spun the camera");
 const forward=fixture();forward.move(0,1);for(let i=0;i<120;i++)forward.step();
 check(forward.p.yaw===0,"Straight movement turned the camera");
 const manual=fixture();manual.move(1,0);manual.look(true);
 for(let i=0;i<90;i++)manual.step();
 check(manual.p.yaw===0,"Automatic rotation fought the held look gesture");
 manual.look(false);
 for(let i=0;i<70;i++)manual.step();
 check(manual.p.yaw===0,"Automatic rotation resumed immediately after a deliberate look");
 for(let i=0;i<120;i++)manual.step();
 check(manual.p.yaw<0,"Automatic rotation never resumed after the look hold");
 const disabled=fixture();disabled.move(0,-1);
 for(let i=0;i<90;i++)disabled.step(1/60,false,false);
 check(disabled.p.yaw===0&&disabled.p.moveBasisYaw===null,"First person or disabled mode modified camera");
 const cut=fixture();cut.move(0,-1);for(let i=0;i<20;i++)cut.step();
 cut.p.traversal={};cut.step();check(cut.p.moveBasisYaw===null,"Traversal retained walking basis");
 // Combat framing keeps a target in view without hard lock.
 const framed=fixture();framed.p.pos={x:0,z:0};framed.move(0,0);
 const target={x:6,z:0};
 for(let i=0;i<120;i++){framed.follow.prepare(framed.p,{move:()=>({x:0,y:0,mag:0}),isLooking:()=>false},false,true);framed.follow.update(1/60,framed.p,{target});}
 check(Math.abs(angle(framed.p.yaw-(-Math.PI/2)))<=28*Math.PI/180+.02,"Framing did not bring the target into view: "+framed.p.yaw);
 const inView=fixture();inView.p.pos={x:0,z:0};
 inView.follow.update(1/60,inView.p,{target:{x:1,z:-6}});check(inView.p.yaw===0,"Framing moved a target already in view");
 const lockedFrame=fixture();lockedFrame.p.pos={x:0,z:0};
 lockedFrame.follow.update(1/60,lockedFrame.p,{target,locked:true});check(lockedFrame.p.yaw===0,"Framing turned during a committed action");
 console.log('PASS movement camera: retreat recenter and strafe follow 30/60/120fps, held vector, short backstep, straight hold, manual drag and hold, disabled, traversal, combat framing');
 })(MovementCameraFollow);
}

{
 // Root height and leg-support correction must share one filter. Use the
 // authored stair profiles, not a synthetic animation or camera trajectory.
 const {readFileSync}=await import('node:fs');
 const terrain=readFileSync(new URL('../src/world/terrain-runtime.part.js',import.meta.url),'utf8');
 const exact=new Function('World',terrain.slice(terrain.indexOf('var WALL ='),terrain.indexOf('var P ='))+
  terrain.slice(terrain.indexOf('function stairUV('),terrain.indexOf('function stairHeight('))+
  'return {STAIRS,stairSurface,STAIR_MIN_V,STAIR_MAX_V}')({});
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 let cases=0,walkMax=0;
 for(const s of exact.STAIRS){
  const len=Math.hypot(s.b[0]-s.a[0],s.b[1]-s.a[1]),dx=(s.b[0]-s.a[0])/len,dz=(s.b[1]-s.a[1])/len;
  if(Math.abs(s.y1-s.y0)<.01)continue;
  const v=(exact.STAIR_MIN_V+exact.STAIR_MAX_V)/2;
  const coord=u=>({x:s.a[0]+dx*u+s.n[0]*v,z:s.a[1]+dz*u+s.n[1]*v});
  const ground=(x,z,y)=>{const h=exact.stairSurface(x,z,0,true);return h!==null&&h<=y+.482?h:null};
  for(const fps of [20,30,60,120])for(const speed of [2.6,7.5])for(const dir of [-1,1]){
   const dt=1/fps,initial=dir>0?.5:len-.5,limit=dir>0?len-.5:.5;
   let prev=null;
   for(let u=initial;dir*(limit-u)>0;u+=dir*speed*dt){
    const p=coord(u),raw=exact.stairSurface(p.x,p.z,0,true);p.y=raw;
    const support=sampleBodySupport(p,raw,dir*dx*speed,dir*dz*speed,ground);
    const a=coord(u+.22*dir),b=coord(u-.22*dir),h1=ground(a.x,a.z,raw)??raw,h2=ground(b.x,b.z,raw)??raw;
    const correction=bodySupportCorrection([h1-support.y-.04,h2-support.y],support.stepped);
    const y=smoothBodyHeight(prev,support.y+correction,dt,true,speed);
    check(Math.abs(y-raw)<.48,'body drifted beyond low-step range');
    if(prev!==null){
     check(Math.abs(y-prev)<=Math.max(2.4,speed*.8+.6)*dt+1e-8,'root height snapped');
     if(fps===60&&speed===2.6)walkMax=Math.max(walkMax,Math.abs(y-prev));
    }
    prev=y;
   }
   cases++;
  }
 }
 for(const fps of [20,30,60,120]){
  let y=0;
  for(let i=0;i<fps;i++)y=smoothBodyHeight(y,.3,1/fps,true,2.6);
  check(Math.abs(y-.3)<.001,'root failed to settle');
 }
 check(smoothBodyHeight(null,80,.05,true)===80,'teleport smeared');
 check(smoothBodyHeight(1,0,.05,false)===0,'airborne root lag');
 check(bodySupportCorrection([.3,0],true)<=.06,'one high foot raised the whole torso');
 const p={x:0,y:0,z:0};
 check(sampleBodySupport(p,0,2.6,0,(x)=>x>0?2:0).y===0,'wall contaminated body support');
 check(sampleBodySupport(p,0,2.6,0,(x)=>x>0?-2:0).y===0,'cliff contaminated body support');
 check(sampleBodySupport(p,0,0,0,()=>.3).y===0,'stationary support anticipated a step');
 check(walkMax<=.045,'60 FPS stair walk exceeded expected root rise');
 console.log('PASS body support:',cases,'authored stair profile cases; 60fps walking max',walkMax,'m/frame');
}

{
 const base={feet:{x:0,y:0,z:0},aimY:0,yaw:0,pitch:0,near:.2,fov:65,aspect:16/9,
  height:1.76,previous:0,reset:false,dt:1/60,surface:{nx:0,nz:-1}};
 const ball=radius=>(_o,_d,limit)=>Math.min(radius,limit);
 for(const fps of [30,60,120]){
  for(const radius of [.94,.96,.98,1,1.02,1.04,1.06]){
   const q=solveTraversalCamera({...base,dt:1/fps,worldRay:ball(radius)});
   if(!q.fallback||q.boom!==0)throw Error('Traversal bypassed recovery clearance: '+radius);
   const active=solveTraversalCamera({...base,dt:1/fps,previous:.9,worldRay:ball(radius)});
   if(active.fallback)throw Error('Existing safe camera unnecessarily hidden');
  }
  const q=solveTraversalCamera({...base,dt:1/fps,worldRay:ball(3.5)});
  if(q.fallback||q.boom<.85||q.boom>=2)throw Error('Traversal recovery snapped or entered body');
  const alternative=solveTraversalCamera({...base,dt:1/fps,worldRay:(_o,d,limit)=>d.z>.4?Math.min(1,limit):limit});
  if(alternative.fallback||alternative.position.z>.4)throw Error('Recoverable alternative orbit ignored');
 }
 console.log('PASS traversal fallback hysteresis: 48 cases at 30/60/120fps');
}

{
 const free=(_o,_d,limit)=>limit;
 const base={feet:{x:0,y:0,z:0},aimY:0,yaw:0,pitch:0,near:.2,fov:65,aspect:9/16,
  height:1.76,previous:3.1,dt:1/60};
 for(const reset of [true,false])for(const shoulder of [0,.25]){
  const origins=[];
  const q=solveThirdBoom({...base,reset,shoulder,worldRay:(o,d,l)=>{origins.push(o.y);return free(o,d,l);}});
  if(q.fallback||Math.abs(q.position.y-1.43)>1e-8||Math.abs(q.boom-3.1)>1e-8)
   throw Error('Third-person framing differs between initial and follow camera');
  if(!origins.length||origins.some(y=>Math.abs(y-1.43)>1e-8))throw Error('Collision pivot differs from framing height');
 }
 const raised=solveThirdBoom({...base,reset:false,feet:{x:0,y:2,z:0},aimY:1.8,worldRay:free});
 if(raised.fallback||Math.abs(raised.position.y-3.23)>1e-8)throw Error('Smoothed terrain follow lost shared height');
 console.log('PASS raised third-person framing: initial, follow, shoulder, smoothed height, collision origin');
}


{
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const p=initialViewPitch(true,'walk',-.10);
 check(p===-.40&&initialViewPitch(true,'walk')===p,'Third-person initial and combat-reset views disagree');
 check(initialViewPitch(false,'walk',-.10)===-.10&&initialViewPitch(true,'fly',-.22)===-.22,'First-person or fly pitch changed');
 check(Math.abs(transitionViewPitch(.12,false,true,'walk')+.28)<1e-10,'Third-person transition does not retain relative look');
 check(Math.abs(transitionViewPitch(transitionViewPitch(.12,false,true,'walk'),true,false,'walk')-.12)<1e-10,'View switch is not reversible');
 check(transitionViewPitch(-.4,true,true,'walk')===-.4&&transitionViewPitch(.4,false,true,'fly')===.4,'Repeated mode or fly switch moved aim');
 check(transitionViewPitch(-1.5,false,true,'walk')===-1.53,'View transition exceeded pitch limit');
 const base={feet:{x:0,y:0,z:0},aimY:0,yaw:0,near:.2,fov:65,aspect:709/1454,height:1.76,previous:3.1,reset:true,dt:1/60,worldRay:(_o,_d,l)=>l};
 // Perspective proxy for the supplied portrait reference: head position stays
 // nearly stable, feet move upward, actual camera rises, distance stays fixed.
 const project=(y,pitch)=>.5-(y-1.43)*Math.cos(pitch)/(2*Math.tan(65*Math.PI/360)*(3.1+(y-1.43)*Math.sin(pitch)));
 const old=solveThirdBoom({...base,pitch:-.10}),next=solveThirdBoom({...base,pitch:p});
 check(!next.fallback&&next.boom===old.boom&&next.position.y>old.position.y+.55,'Camera did not rise along the existing orbit');
 check(Math.abs(project(1.76,p)-project(1.76,-.10))<.02,'Head framing drifted');
 check(project(0,-.10)-project(0,p)>.025,'Feet did not rise toward reference');
 const follow=solveThirdBoom({...base,pitch:p,reset:false,yaw:1.2});
 check(!follow.fallback&&Math.abs(follow.position.y-next.position.y)<1e-9,'Automatic yaw follow changed framing');
 console.log('PASS third-person default view: initial, combat reset, reversible switch, first/fly preservation and portrait projection');
}

{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../src/gameplay/gameplay.part.js',import.meta.url),'utf8');
 const CombatCameraFollow=new Function(source.slice(source.indexOf('var CombatCameraFollow ='),source.indexOf('var CameraRig ='))+';return CombatCameraFollow;')();
 const check=(ok,msg)=>{if(!ok)throw Error(msg);};
 for(const fps of [20,30,60,120])for(const sign of [-1,1]){
  const f=new CombatCameraFollow(),p={yaw:0,teleportId:1};
  const step=(target,token=1,manual=false,enabled=true,dt=1/fps)=>f.update(dt,p,token,target,manual,enabled);
  step(sign*119*Math.PI/180);check(p.yaw===0,'119 degree skill moved camera');
  step(sign*120*Math.PI/180);check(sign*p.yaw>0,'120 degree skill did not start');
  for(let i=0;i<fps*2;i++){const previous=p.yaw;step(sign*120*Math.PI/180);check(Math.abs(p.yaw-previous)<=2.8/fps+1e-9,'camera snapped');}
  check(Math.abs(p.yaw-sign*100*Math.PI/180)<.02,'camera did not settle');
  const before=p.yaw;step(-sign*Math.PI/2,2,true);
  for(let i=0;i<fps;i++)step(-sign*Math.PI/2,2);
  check(p.yaw===before,'camera fought manual look after release');
  step(-sign*Math.PI/2,3,false,false);check(p.yaw===before,'disabled view rotated');
  p.yaw=sign*170*Math.PI/180;step(-sign*50*Math.PI/180,4);
  check(sign*p.yaw>170*Math.PI/180,'wrap took the long arc');
  const prior=p.yaw;step(-sign*50*Math.PI/180,4,false,true,.2);
  check(Math.abs(p.yaw-prior)<=.14+1e-9,'stall snapped camera');
  const cut=p.yaw;step(null,null);check(p.yaw===cut,'idle moved camera');
 }
 const f=new CombatCameraFollow(),p={yaw:0,teleportId:1};
 f.update(1/60,p,1,Math.PI,false,true);
 const first=p.yaw;f.update(1/60,p,1,Math.PI,true,true);
 check(p.yaw===first,'manual drag did not cancel an active turn');
 f.update(1/60,p,1,Math.PI,false,true);check(p.yaw===first,'cancelled turn resumed');
 console.log('PASS combat camera: threshold, shortest arc, rate, stalls, manual cancellation and disabled view');

 // Use the real frame integration, not only a fabricated committed target.
 const pipeline=source.slice(source.indexOf('function updatePlayerPresentation('),source.indexOf('var Combat = class'));
 const present=new Function('CombatCameraFollow','maktwoWorldRay','reactionLocked','maktwoAttackCamera',pipeline+';return updatePlayerPresentation;')(CombatCameraFollow,()=>0,()=>false,()=>{});
 const player={yaw:0,pitch:-.4,mode:'walk',teleportId:1};
 let visibleYaw=0,look=false;
 const lab={castFrame:{serial:1},castYaw:Math.PI};
 const avatars={mode:'third',gestureLab:lab,prepareFrame(){},update(){},renderedCombatViewYaw:()=>visibleYaw,applyThirdCamera(){},updateTrail(){}};
 const rig={update(){}},combat={swing:null},input={hasLookPointer:()=>look,keyboardSteering:false,groundMove:()=>({x:1,y:0,mag:1})};
 const tick=()=>present(1/60,0,player,combat,avatars,rig,()=>0,input,true);
 tick();visibleYaw=119*Math.PI/180;tick();tick();check(player.yaw===0,'sub-threshold visual pose moved orbit');
 visibleYaw=150*Math.PI/180;tick();tick();check(player.yaw>0,'authored pose rotation with unchanged aim did not move orbit');
 const moving=player.yaw;visibleYaw=-175*Math.PI/180;tick();tick();check(player.yaw>moving,'pose seam reversed orbit');
 look=true;tick();const stopped=player.yaw;look=false;tick();tick();check(player.yaw===stopped,'manual look did not cancel authored follow');
 lab.castFrame={serial:2};visibleYaw=0;tick();check(player.yaw===stopped,'new action used stale pose');
 lab.castFrame=null;tick();check(player.yaw===stopped,'idle orbit moved');
 console.log('PASS actual frame integration: visual yaw, unchanged aim, wrap, manual priority and action boundary');

}

{
 const {createPlayerSkillAim}=await import('../src/core/combat-actions.js');
 const p={yaw:.2,pitch:0};const aim=createPlayerSkillAim(p);aim.take();
 aim.commit({x:0,y:0,z:-1});
 p.yaw+=.7;p.combatOrbitYaw=.7;
 const carried=aim.take();if(Math.abs(carried.yaw)>1e-8||carried.assist)throw Error('Automatic orbit re-aimed next stage');
 p.yaw+=.3;const manual=aim.take();if(Math.abs(manual.yaw-p.yaw)>1e-8||!manual.assist)throw Error('Manual look lost next-stage re-aim');
 console.log('PASS automatic orbit is excluded from combo re-aim');
}

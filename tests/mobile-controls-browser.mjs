import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';

const port=process.env.SERNBELD_TEST_PORT??'8829';
const url='http://127.0.0.1:'+port+'/?motionLab=1';
const server=spawn('python3',['-m','http.server',port,'--bind','127.0.0.1','--directory',process.env.SERNBELD_TEST_ROOT??process.cwd()],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<100;i++){
  try{if((await fetch(url)).ok)break;}catch{}
  await new Promise(resolve=>setTimeout(resolve,50));
 }
 browser=await chromium.launch({args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 await page.goto(url);
 await page.waitForFunction(()=>Boolean(window.__dev?.avatars?.gestureLab),{},{timeout:120000});
 await page.evaluate(()=>{
  const d=__dev;d.renderer.setAnimationLoop(null);d.renderer.render=()=>{};
  let now=performance.now();d.frame(now);
  window.advanceControls=n=>{for(let i=0;i<n;i++)d.frame(now+=1000/60);};
  d.avatars.setThird(true,{persist:false});d.reset();window.advanceControls(2);
 });
 const recovery=await page.evaluate(()=>{
  const d=__dev,{player:p,avatars:a,fixtures:{wall}}=d;
  a.setThird(true,{persist:false});
  p.teleport(wall.x,wall.z+wall.depth/2+.355,Math.PI,0);
  window.advanceControls(4);
  const hidden=!a.bodyRoot.visible;
  const eye=d.camera.position.clone();
  p.yaw=0;
  window.advanceControls(1);
  const first=d.camera.position.distanceTo(eye);
  window.advanceControls(50);
  return {hidden,first,restored:a.bodyRoot.visible,distance:d.camera.position.distanceTo(eye)};
 });
 assert(recovery.hidden&&recovery.first<.16&&recovery.restored&&recovery.distance>2,JSON.stringify(recovery));

 await page.evaluate(()=>{__dev.reset();window.advanceControls(2);});
 const cdp=await page.context().newCDPSession(page);
 const send=async(type,touchPoints)=>{
  await cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await page.evaluate(()=>new Promise(requestAnimationFrame));
 };
 const button=async(id,selector)=>{
  const box=await page.locator(selector).boundingBox();
  assert(box,selector+' unavailable');
  return {id,x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height/2)};
 };
 const move={id:1,x:50,y:650},look={id:2,x:320,y:585},run=await button(3,'#sprint');
 const attack=await button(4,'#atk'),jump=await button(5,'#jump');
 const read=()=>page.evaluate(()=>{const {input:i,player:p}=__dev;return {stick:i.stick.y,look:i.lookX,attack:i.attackQueued,jump:i.jumpQueued,sprint:i.run(),running:p.running,yaw:p.yaw};});
 assert.deepEqual(await page.evaluate(points=>points.map(p=>document.elementFromPoint(p.x,p.y)?.id),[move,look]),['view','view']);
 await send('touchStart',[move]);
 await send('touchStart',[move,look]);
 await send('touchStart',[move,look,run]);
 await send('touchMove',[{...move,y:move.y+2},look,run]);
 assert((await read()).stick===0,'thumb jitter must stay in the dead zone');
 const shifted={...move,y:move.y-47},aimed={...look,x:look.x+20};
 await send('touchMove',[shifted,aimed,run]);
 await send('touchStart',[shifted,aimed,run,attack,jump]);
 const active=await read();
 assert(active.stick>.98&&Math.abs(active.look)>.01&&active.sprint&&active.attack&&active.jump,JSON.stringify(active));
 await page.evaluate(()=>{const {input}=__dev;input.consumeAttack();input.consumeJump();window.advanceControls(12);});
 assert((await read()).running,'holding sprint did not reach Player.running');
 await send('touchEnd',[run,attack,jump]); // lift the action fingers while retaining move and look
 const released=await read();
 assert(!released.sprint&&released.stick>.98,JSON.stringify(released));
 await send('touchMove',[{...shifted,y:move.y+48},aimed]);
 await page.evaluate(()=>window.advanceControls(20));
 const yaw=(await read()).yaw;
 await page.evaluate(()=>window.advanceControls(75));
 assert(Math.abs((await read()).yaw-yaw)<.01,'held reverse movement recentered the touch camera');
 await send('touchEnd',[]);
 await send('touchStart',[run]);
 assert((await read()).sprint);
 await send('touchCancel',[]);
 assert(!(await read()).sprint,'cancelling touch must release sprint');

 const mantle=await page.evaluate(()=>{
  const d=__dev,{player:p,avatars:a,input:i}=d,f=d.fixtures.mantle,g=a.gestureLab;
  g.equipWeapon('sword');
  const evidence=[];
  for(const third of [true,false]){
   a.setThird(third,{persist:false});p.teleport(f.x,f.z+1.56,0,0,0);
   i.keyboardSteering=false;i.stick.y=0;window.advanceControls(40);
   i.stick.y=1;i.jumpQueued=true;window.advanceControls(1);
   let traversed=false,stowed=false,recovered=false,previous=d.camera.position.clone(),maxStep=0,clearFrames=0;
   for(let n=0;n<120;n++){
    if(n===4)i.stick.y=0;
    window.advanceControls(1);
    traversed||=Boolean(p.renderTraversal);
    stowed||=Boolean(p.renderTraversal&&g.weaponObject&&!g.weaponObject.visible);
    if(traversed&&!p.renderTraversal){
     maxStep=Math.max(maxStep,d.camera.position.distanceTo(previous));clearFrames++;
     recovered||=Boolean(g.weaponObject?.visible);
     if(clearFrames>=24)break;
    }
    previous.copy(d.camera.position);
   }
   evidence.push({third,traversed,stowed,recovered,maxStep,clearFrames});
  }
  return evidence;
 });
 for(const route of mantle)assert(route.traversed&&route.stowed&&route.recovered&&route.clearFrames===24&&route.maxStep<.24,JSON.stringify(route));
 console.log('PASS mobile concurrent move/look/sprint/attack/jump and armed mantle camera '+JSON.stringify({mantle,recovery}));
}finally{await browser?.close();server.kill();}

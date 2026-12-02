import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import {PNG} from 'pngjs';

const origin='http://127.0.0.1:8806';
const server=spawn('python3',['-m','http.server','8806','--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<100;i++){
  try{if((await fetch(origin)).ok)break;}catch{}
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 browser=await chromium.launch({executablePath:process.env.SERNBELD_CHROMIUM,
  args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 await context.route('https://fonts.googleapis.com/**',route=>route.fulfill({contentType:'text/css',body:''}));
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
 await page.goto(origin,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>!!window.__dev&&!!document.querySelector('#character-chooser iframe')?.contentWindow.CharacterStudio,{timeout:180000});
 await page.evaluate(()=>__dev.renderer.setAnimationLoop(null));
 const frame=page.frameLocator('#character-chooser iframe');
 const snapshot=()=>page.evaluate(()=>document.querySelector('#character-chooser iframe').contentWindow.CharacterStudio.snapshot());
 const original=await snapshot();
 assert(!original.hair);
 await frame.getByRole('tab',{name:'헤어',exact:true}).click();
 for(const [name,style] of [['01 레이어드 단발','bob-01'],['07 번헤어','bun-07'],['08 트윈테일','twins-08']]){
  await frame.getByRole('button',{name,exact:true}).click();
  assert.equal((await snapshot()).hair.style,style);
 }
 // Render a distinctive hair dye to isolate the silhouette from skin and UI.
 const dye=frame.getByLabel('머리색',{exact:true});
 await dye.fill('#cf4077');
 for(const angle of ['front','side']){
  await page.evaluate(angle=>document.querySelector('#character-chooser iframe').contentWindow.CharacterStudio.setAngle(angle),angle);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const {data,width,height}=PNG.sync.read(await frame.locator('#viewport').screenshot());
  let minX=width,minY=height,maxX=0,maxY=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const i=(y*width+x)*4,[r,g,b]=[data[i],data[i+1],data[i+2]];
   if(r<120||g>100||b<70||r-g<60||b-g<22)continue;
   minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
  }
  assert(maxY-minY>100,`Missing ${angle} hairstyle preview`);
  assert(minX>5&&maxX<width-6&&minY>5&&maxY<height-9,`Cropped ${angle} hairstyle preview`);
 }
 await frame.getByRole('button',{name:'반대 가르마',exact:true}).click();
 await frame.getByRole('button',{name:'정수리 잔머리',exact:true}).click();
 await frame.getByLabel('머리색',{exact:true}).fill('#723f57');
 const hair={version:1,style:'twins-08',front:'mirrored',flyaway:false,color:'#723f57'};
 assert.deepEqual(await snapshot(),{...original,hair});
 const glb=await page.evaluate(()=>{
  const studio=document.querySelector('#character-chooser iframe').contentWindow.CharacterStudio;
  const bytes=studio.exportGLB();
  const length=new DataView(bytes.buffer).getUint32(12,true);
  const model=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+length)));
  const node=model.nodes.find(n=>n.name.startsWith('Hair · '));
  return {hair:model.extras.character.hair,skin:node?.skin,joints:!!model.meshes[node?.mesh]?.primitives[0].attributes.JOINTS_0};
 });
 assert.deepEqual(glb,{hair,skin:0,joints:true});
 await frame.getByRole('button',{name:'적용하기',exact:true}).click();
 await page.waitForFunction(()=>!__dev.avatars.isOpen);
 assert(await page.evaluate(()=>{
  const {actor}=__dev.avatars;
  return actor.hair?.mesh.parent===actor.B.head;
 }));
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>!!window.__dev,{timeout:180000});
 assert.deepEqual(await page.evaluate(()=>__dev.avatars.profile.hair),hair);
 assert.deepEqual(errors,[]);
 console.log('PASS mobile viewport hair controls, GLB skin, runtime attachment and save reload');
}finally{
 await browser?.close();
 server.kill();
}

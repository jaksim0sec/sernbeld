import {installKaelFixture} from './fixtures/kael-world.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const srv=spawn('python3',['-m','http.server','8797','--bind','127.0.0.1'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let browser;
const root='test-results/characters';await mkdir(root,{recursive:true});
try{
 for(let i=0;i<100;i++){try{if((await fetch('http://127.0.0.1:8797/')).ok)break;}catch{}await sleep(100);}
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const viewport of [{width:780,height:360},{width:390,height:844}]){
  const label=viewport.width>viewport.height?'landscape':'portrait';
  const context=await browser.newContext({viewport,isMobile:true,hasTouch:true,serviceWorkers:'block'});const page=await context.newPage(),errors=[];
  await context.route('https://fonts.googleapis.com/**', route => route.fulfill({contentType:'text/css',body:''}));
  page.on('pageerror',e=>{errors.push(String(e));console.log('PAGE ERROR',String(e));});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log('CONSOLE ERROR',m.text().slice(0,2500));}});
  try{
   await installKaelFixture(page);
 await page.goto('http://127.0.0.1:8797/',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>!!window.__dev,undefined,{timeout:180000});
   await page.waitForFunction(()=>!!document.querySelector('iframe')?.contentWindow?.CharacterStudio,undefined,{timeout:120000});
   assert(await page.locator('#character-chooser').evaluate(e=>e.open),'First launch did not open character creator');
   const iframe=page.frameLocator('#character-chooser iframe');
   const initial=await page.evaluate(()=>document.querySelector('iframe').contentWindow.CharacterStudio.snapshot());
   assert.deepEqual(initial,{"glasses":"none","moustache":"none","blush":"rose","body":"female","eye":"reference-basic","brow":"thin","mouth":"cat","skin":"porcelain","iris":"#775e64","values":[-0.153,0,0,-0.248,-0.575,0.012,-0.437,0.355,-0.456,-0.43,-0.411,0.164,-0.73,0,-0.184,0.418,-0.141,-0.334,-0.396,0.356,-0.987,-0.227,-0.554,-0.592,-0.698,-0.16,0.001,-0.116,-0.3,-0.511],"pose":{}},'New game must start from the uploaded profile');
   for(const id of ['base','round','angular']){
    await iframe.locator('[data-face-preset="'+id+'"]').click();
    const changed=await page.evaluate(()=>document.querySelector('iframe').contentWindow.CharacterStudio.snapshot());
    assert.notDeepEqual(changed.values,initial.values);
    assert.deepEqual({...changed,values:initial.values},initial,'Face preset must preserve other appearance choices');
    assert.equal(changed.values[20],initial.values[20],'Unaffected morph must stay anchored to the new baseline');
   }
   await iframe.locator('[data-face-preset="slim"]').click();
   assert.deepEqual(await page.evaluate(()=>document.querySelector('iframe').contentWindow.CharacterStudio.snapshot()),initial);

   await iframe.getByRole('button',{name:'여성',exact:true}).click();
   await iframe.getByRole('button',{name:'세부 조정',exact:true}).click();
   assert.equal(await iframe.getByRole('button',{name:'기본 설정',exact:true}).getAttribute('aria-pressed'),'true');
   await page.screenshot({path:`${root}/${label}-creator.png`});
   const developer=iframe.getByRole('button',{name:'개발자 모드',exact:true});
   assert.equal(await iframe.locator('[data-morph]').count(),0);
   await developer.click();
   assert.equal(await developer.getAttribute('aria-pressed'),'true');
   assert.equal(await iframe.locator('[data-morph]').count(),30);
   const snapshot=()=>page.evaluate(()=>document.querySelector('iframe').contentWindow.CharacterStudio.snapshot());
   const original=await snapshot();
   const head=iframe.locator('[data-morph="headWidth"] input[type=number]');
   await head.fill('0.237');await head.press('Tab');
   assert.equal((await snapshot()).values[0],.237);
   const gap=iframe.locator('[data-morph="eyeGap"] input[type=range]');
   await gap.press('ArrowRight');
   assert.notEqual((await snapshot()).values[9],original.values[9]);
   await iframe.getByRole('button',{name:'마지막 수정 되돌리기'}).click();
   assert.equal((await snapshot()).values[9],original.values[9]);
   assert.equal((await snapshot()).values[0],.237);
   const eyeSelect=iframe.getByLabel('눈 프리셋',{exact:true});
   const roundHeight=iframe.locator('[data-feature-control="eye:scaleY"] input[type=number]');
   await eyeSelect.selectOption('reference-round');
   assert.equal(await roundHeight.inputValue(),'0.827');
   await roundHeight.fill('1');await roundHeight.press('Tab');
   assert.equal((await snapshot()).featureAdjustments['eye:reference-round'].scaleY,1);
   await iframe.getByRole('button',{name:'눈 보정 초기화',exact:true}).click();
   assert.equal(await roundHeight.inputValue(),'0.827');
   await eyeSelect.selectOption('reference-basic');
   assert.equal(await roundHeight.inputValue(),'1');
   const browWidth=iframe.locator('[data-feature-control="brow:scaleX"] input[type=number]');
   await browWidth.fill('0.75');await browWidth.press('Tab');
   assert.equal((await snapshot()).featureAdjustments['brow:thin'].scaleX,.75);
   const browSelect=iframe.getByLabel('눈썹 프리셋',{exact:true});
   await browSelect.selectOption('soft');
   assert.equal(await browWidth.inputValue(),'1');
   await browSelect.selectOption('thin');
   assert.equal(await browWidth.inputValue(),'0.75');
   const eyeHeight=iframe.locator('[data-feature-control="eye:offsetY"] input[type=number]');
   await eyeHeight.fill('0.012');await eyeHeight.press('Tab');
   assert.equal((await snapshot()).featureAdjustments['eye:reference-basic'].offsetY,.012);
   const expected=await snapshot();
   const downloading=page.waitForEvent('download');
   await iframe.getByRole('button',{name:'JSON 내보내기',exact:true}).click();
   const downloaded=await downloading;
   assert.equal(downloaded.suggestedFilename(),'SERNBELD_character.json');
   const bytes=await readFile(await downloaded.path());
   assert.deepEqual(JSON.parse(bytes.toString()),{format:'SERNBELD-Character/1',character:expected});
   await head.fill('-0.113');await head.press('Tab');
   assert.equal((await snapshot()).values[0],-.113);
   await iframe.locator('#file-input').setInputFiles({name:'SERNBELD_character.json',mimeType:'application/json',buffer:bytes});
   await page.waitForFunction(()=>document.querySelector('iframe').contentWindow.CharacterStudio.snapshot().values[0]===.237);
   assert.deepEqual(await snapshot(),expected);
   await developer.click();
   assert.equal(await developer.getAttribute('aria-pressed'),'false');
   assert.equal(await iframe.getByRole('button',{name:'기본 설정',exact:true}).getAttribute('aria-pressed'),'true');
   assert.equal(await iframe.locator('[data-morph]').count(),0);
   // Verify the geometry pipeline agrees with the actual original editor, not just profile metadata.
   const comparison=await page.evaluate(()=>{
    const s=document.querySelector('iframe').contentWindow.CharacterStudio,d=__dev;
    s.setWeights(Array.from({length:30},(_,i)=>i===0?.22:i===14?.3:0));s.setStyle('eye','round');s.setStyle('glasses','round');
    const p=s.snapshot(),ref=s.getGeometry(),actual=d.studioFactory.build(p);let error=0,normalError=0;
    for(let i=0;i<ref.body.worldPositions.length;i++){error=Math.max(error,Math.abs(ref.body.worldPositions[i]-actual.body.worldPositions[i]));normalError=Math.max(normalError,Math.abs(ref.body.normals[i]-actual.body.normals[i]));}
    const featureError=ref.features.reduce((max,f,i)=>{
     if(f.key!==actual.features[i]?.key||f.indices.length!==actual.features[i].indices.length)return Infinity;
     for(let j=0;j<f.positions.length;j++){max=Math.max(max,Math.abs(f.positions[j]-actual.features[i].positions[j]));normalError=Math.max(normalError,Math.abs(f.normals[j]-actual.features[i].normals[j]));}return max;
    },0);
    return {error,featureError,normalError,features:actual.features.length,editorFeatures:ref.features.length,eye:p.eye};
   });
   assert(comparison.eye==='reference-round'&&comparison.error<1e-7&&comparison.featureError<1e-7&&comparison.normalError<1e-7&&comparison.features===comparison.editorFeatures,'Game geometry differs from original editor: '+JSON.stringify(comparison));
   await iframe.getByRole('button',{name:'적용하기',exact:true}).click();
   await page.waitForFunction(()=>!__dev.avatars.isOpen);
   for(let i=0;i<5&&await page.locator('#intro').isVisible();i++)await page.locator('#intro').click();
   const stats=await page.evaluate(async()=>{
    const d=__dev,a=d.avatars,T=d.characterTypes;d.renderer.setAnimationLoop(null);
    // Find genuine camera clearance: the previous fixed hillside compressed the boom
    // below one metre and hid the very hands/framing that these captures should verify.
    a.setThird(true);
    const places=Object.values(d.region.places).filter(p=>Array.isArray(p)&&p.length>=2);
    const candidates=places.flatMap(([x,z])=>[[x+8,z],[x-8,z],[x,z+8],[x,z-8]]);
    for(let x=-800;x<=800;x+=80)for(let z=-800;z<=800;z+=80)candidates.push([x,z]);
    let clear=false;
    for(const [x,z,yaw=0] of candidates){
     const ground=d.groundAt(x,z,400);
     if(ground<2||[[-4,0],[4,0],[0,-4],[0,4]].some(([dx,dz])=>Math.abs(d.groundAt(x+dx,z+dz,400)-ground)>.2))continue;
     if(d.collidersAt(x,z,4).some(o=>o.top>ground+.2&&o.bot<ground+2))continue;
     d.player.teleport(x,z,yaw,0);d.player.onGround=true;d.player.vel.set(0,0,0);
     d.rig.reset(d.player);d.rig.update(0,d.player);a.update(0,1,d.combat);a.applyThirdCamera(0,d.rig);
     if(d.camera.position.distanceTo(d.player.pos.clone().add(new T.Vector3(0,1.02,0)))>2.9){clear=true;break;}
    }
    if(!clear)throw Error('No unobstructed third-person capture location');
    d.frame();
    const projectedBody=[0,1.76].map(y=>d.player.pos.clone().add(new T.Vector3(0,y,0)).project(d.camera).toArray());
    const root=a.bodyRoot,before=d.camera.position.toArray(),q=d.camera.quaternion.toArray();
    const npc=d.folk.list.map(n=>{const ch=d.folk.ensureActor(n);return {id:n.def.id,gender:n.def.gender,body:ch.profile.body,vertices:ch.mesh.geometry.attributes.position.count,features:ch.mesh.userData.studioFeatures.length,eye:ch.profile.eye,eyeLayers:ch.mesh.userData.studioFeatures.filter(f=>f.eyeStyle===ch.profile.eye).map(f=>f.eyeLayer),legacyEye:ch.mesh.userData.studioFeatures.some(f=>f.eyeStyle&&!f.eyeStyle.startsWith('reference-')),faceParts:['nose','ear','brow','mouth'].every(part=>ch.mesh.userData.studioFeatures.some(f=>f.feature===part)),values:ch.profile.values};});
    await d.skills.loadAuthored();
    d.Save.data.mastery.physicalControl=3;
    if(!d.inventory.count('training_sword'))d.inventory.add('training_sword',1);
    d.combat.equip('training_sword','right');
    for(let i=0;i<60;i++)a.update(1/60,i/60,d.combat);
    const equipped=d.inventory.equipped('right');
    if(equipped?.definitionId!=='training_sword')throw Error('Sword fixture not equipped in canonical ledger');
    const grip=a.handWeapons.right;
    if(!grip)throw Error('Canonical equipped sword not mounted on character');
    const palm=grip.userData.grip;
    grip.updateMatrix();
    const handle=new T.Vector3(0,grip.userData.handleY,0).applyMatrix4(grip.matrix);
    const gripError=handle.distanceTo(palm)*a.actor.units;
    // Checking a transform-only handle point used to pass while the fingers
    // visibly missed the shaft. Sample the actual animated digit bones.
    function gripClearance(){
     a.actor.group.updateMatrixWorld(true);grip.updateWorldMatrix(true,false);
     const h=grip.userData.handleY;
     const centre=grip.localToWorld(new T.Vector3(0,h,0));
     const axis=grip.localToWorld(new T.Vector3(0,h+.3,0)).sub(centre).normalize();
     const radial=name=>a.actor.B[name].getWorldPosition(new T.Vector3()).sub(centre).cross(axis).length();
     return {thumb:radial('thumb_right_2'),middle:radial('middle_right_2')};
    }
    const thirdGripClearance=gripClearance();
    const tip=()=>grip.localToWorld(new T.Vector3(0,.7,0)).toArray();
    const idleTip=tip();const bladeRise=idleTip[1]-grip.localToWorld(new T.Vector3(0,grip.userData.handleY,0)).y;
    // Drive the actual authored motion through the same input and frame path as play.
    let clock=performance.now();
    const step=()=>d.frame(clock+=1000/60);
    const poses=[];
    const render=d.renderer.render;
    // Sample simulation and rig transforms without submitting every frame to WebGL.
    d.renderer.render=()=>{};
    let firstIdle,firstAttack,firstGripClearance;
    try{
     for(let i=0;i<30;i++)step();
     const origin=d.player.pos.clone();
     before.splice(0,3,...d.camera.position.toArray());q.splice(0,4,...d.camera.quaternion.toArray());
     d.input.attackQueued=true;
     for(let t=0;t<120;t++){
      step();
      poses.push({t,tip:tip(),camera:d.camera.position.clone().sub(d.player.pos).add(origin).toArray(),q:d.camera.quaternion.toArray(),elbow:a.actor.B.forearm_right.getWorldPosition(new T.Vector3()).toArray()});
     }
     a.setThird(false);d.rig.reset(d.player);
     for(let i=0;i<30;i++)step();
     firstIdle={position:d.camera.position.toArray(),q:d.camera.quaternion.toArray()};
     firstGripClearance=gripClearance();
     d.input.attackQueued=true;
     let peak=-1;
     for(let i=0;i<120;i++){
      step();
      const rotation=d.camera.quaternion.angleTo(new T.Quaternion(...firstIdle.q));
      if(rotation>peak){peak=rotation;firstAttack={position:d.camera.position.toArray(),q:d.camera.quaternion.toArray()};}
     }
    }finally{d.renderer.render=render;}
    step();
    const firstArmOnly=a.actor.mesh.material.uniforms.uFirst.value===1&&Object.values(d.combat.view.hands).every(h=>!h.g.visible);
    function visibleArmVertices(){
     const mesh=a.actor.mesh,g=mesh.geometry;let count=0;d.camera.updateMatrixWorld(true);mesh.updateWorldMatrix(true,false);
     for(let i=0;i<g.attributes.position.count;i+=5){
      if(g.attributes.aArm.getX(i)<.6)continue;
      const p=mesh.applyBoneTransform(i,new T.Vector3().fromBufferAttribute(g.attributes.position,i)).applyMatrix4(mesh.matrixWorld).project(d.camera);
      if(Math.abs(p.x)<.95&&Math.abs(p.y)<.95&&Math.abs(p.z)<1)count++;
     }
     return count;
    }
    d.combat.swing=null;d.rig.reset(d.player);step();
    const visibleArms=visibleArmVertices();
    const wrist=a.actor.B.hand_right.getWorldPosition(new T.Vector3()).project(d.camera).toArray();
    d.combat.swing=null;a.setThird(true);step();
    await new Promise(resolve=>setTimeout(resolve,Math.max(0,clock-performance.now())));
    return{comparison:undefined,npc,profile:a.profile,created:d.Save.data.characterCreated,before,q,projectedBody,visibleArms,wrist,poses,idleTip,bladeRise,gripError,thirdGripClearance,firstGripClearance,firstIdle,firstAttack,firstArmOnly,rootPosition:root.position.toArray(),playerPosition:d.player.pos.toArray(),calls:d.renderer.info.render.calls};
   });
   await writeFile(`${root}/${label}-metrics.json`,JSON.stringify({...stats,comparison,errors},null,2));
   assert(stats.created&&stats.profile.body==='female'&&stats.profile.eye==='reference-round'&&stats.profile.glasses==='round');
   // The approved Kael population was doubled from 25 to 50; verify count and geometry independently.
   assert.equal(stats.npc.length,50,'Kael must retain its 50 registered residents');
   assert.equal(new Set(stats.npc.map(n=>n.id)).size,stats.npc.length,'NPC IDs must be unique');
   const invalidNpcGeometry=stats.npc.filter(n=>!(n.body===n.gender&&n.eye.startsWith('reference-')&&['sclera','lid','iris','highlight','crease'].every(layer=>n.eyeLayers.includes(layer))&&!n.legacyEye&&n.faceParts&&n.vertices>20000&&n.vertices<120000));
   assert.deepEqual(invalidNpcGeometry.map(({id,gender,body,features,vertices})=>({id,gender,body,features,vertices})),[],'NPCs must use optimized studio body/face');
   assert(stats.gripError<.0001,'Sword handle misses actual palm: '+stats.gripError);
   for(const [mode,d] of Object.entries({third:stats.thirdGripClearance,first:stats.firstGripClearance})){
    assert(d.thumb>.011&&d.thumb<.026,'Thumb misses sword handle ('+mode+'): '+JSON.stringify(d));
    assert(d.middle>.008&&d.middle<.027,'Fingers miss sword handle ('+mode+'): '+JSON.stringify(d));
   }
   assert(stats.bladeRise>.3,'The sword points into the wrist instead of away from the grip: '+stats.bladeRise);
   // Foot support shifts only the rendered height on this flat capture surface.
   assert.deepEqual([stats.rootPosition[0],stats.rootPosition[2]],[stats.playerPosition[0],stats.playerPosition[2]],'Body detached horizontally');
   assert(Math.abs(stats.rootPosition[1]-stats.playerPosition[1])<.04,'Unexpected vertical separation on flat ground');
   const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
   assert(stats.poses.some(p=>distance(p.tip,stats.idleTip)>.4),'Sword never made a real sweep: '+JSON.stringify({idleTip:stats.idleTip,poses:stats.poses.map(p=>({t:p.t,tip:p.tip,elbow:p.elbow}))}));
   assert(stats.poses.every(p=>distance(p.camera,stats.before)<.003&&distance(p.q,stats.q)<.00001),'3P camera follows attack recoil');
   assert(distance(stats.firstIdle.q,stats.firstAttack.q)>.01,'Original 1P recoil disappeared');
   assert(stats.firstArmOnly,'1P arms were not rendered from the real character');
   assert(stats.visibleArms>30,'Real skinned arms are outside the first-person viewport: '+JSON.stringify({visible:stats.visibleArms,wrist:stats.wrist,firstIdle:stats.firstIdle,player:stats.playerPosition}));
   assert(stats.wrist.every(v=>Math.abs(v)<1),'Equipped hand is outside the first-person viewport: '+JSON.stringify(stats.wrist));
   assert(stats.projectedBody.every(p=>Math.abs(p[1])<.9),'Third-person framing crops head or feet: '+JSON.stringify(stats.projectedBody));
   await page.screenshot({path:`${root}/${label}-third-person.png`,timeout:90000});
   await page.evaluate(()=>{
    const d=__dev,T=d.characterTypes,a=d.avatars;
    a.setThird(false);d.combat.swing=null;d.rig.reset(d.player);d.frame();
   });
   await page.screenshot({path:`${root}/${label}-first-person.png`,timeout:90000});
   // Front, three-quarter and side views of the actual in-game body with the selected face.
   for(const [angle,name] of [[0,'front'],[.65,'quarter'],[1.45,'side']]){
    await page.evaluate(angle=>{
     const d=__dev,a=d.avatars,T=d.characterTypes;a.setThird(true);a.update(0,1,d.combat);
     const target=d.player.pos.clone().add(new T.Vector3(0,1.4,0));
     const toward=new T.Vector3(Math.sin(angle)*1.7,.2,Math.cos(angle)*1.7).applyQuaternion(a.bodyRoot.quaternion);
     d.camera.position.copy(target).add(toward);d.camera.lookAt(target);d.renderer.render(d.scene,d.camera);
    },angle);
    await page.screenshot({path:`${root}/${label}-${name}.png`,timeout:90000});
   }
   await writeFile(`${root}/${label}-metrics.json`,JSON.stringify({...stats,comparison,errors},null,2));
   assert.deepEqual(errors,[],'Browser rendering errors');
   await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>!!window.__dev,undefined,{timeout:180000});
   const reload=await page.evaluate(()=>({open:__dev.avatars.isOpen,profile:__dev.avatars.profile}));
   assert(!reload.open&&reload.profile.body==='female'&&reload.profile.eye==='reference-round'&&reload.profile.glasses==='round','Character was not restored on reload');
   console.log('PASS',label,JSON.stringify({geometry:comparison,grip:stats.gripError,NPCs:stats.npc.length,calls:stats.calls}));
  }catch(e){await page.screenshot({path:`${root}/${label}-failure.png`}).catch(()=>{});throw e;}
  finally{await context.close();}
 }
}finally{await browser?.close();srv.kill();}

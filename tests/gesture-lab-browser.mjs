// Focused T7 smoke test; actual game, actual studio-v1 rig, actual picker.
// Screenshots are evidence for human review, not automatic aesthetic approval.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
const port=8796,home='http://127.0.0.1:'+port+'/';
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<80;i++){try{if((await fetch(home)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const context=await browser.newContext({viewport:{width:780,height:360},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',m=>{if(m.type()==='error'&&/Gesture (preview|props|lab initialization)|THREE\.WebGLProgram: Shader Error/.test(m.text()))errors.push(m.text());});
 await page.goto(home+'?motionLab=1',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>!!window.__dev?.avatars?.gestureLab,{},{timeout:180000});
 await page.evaluate(()=>{
  const d=window.__dev;d.renderer.setAnimationLoop(null);d.reset();d.frame();
  if(!d.player.onGround||!d.ui.travel.hidden)throw Error('Gesture lab unavailable');
  window.__gestureSmokeSave=localStorage.getItem('sernbeld.save.v1');
 });
 const open=async()=>{
  await page.locator('[data-gesture-library]').click();
  await page.waitForSelector('#gestureLabPicker[open] [data-gesture-id]',{timeout:30000});
 };
 // Wait for real JSON loading rather than checking the legacy button count.
 await open();
 assert.equal(await page.locator('#gestureLabPicker [data-gesture-id]').count(),124);
 await page.locator('#gestureLabPicker select[aria-label="행동 분류"]').selectOption('combat');
 await page.locator('#gestureLabPicker select[aria-label="기술 분야"]').selectOption('magic');
 await page.locator('#gestureLabPicker select[aria-label="무기 유형"]').selectOption('wand');
 assert.equal(await page.locator('#gestureLabPicker [data-gesture-id]').count(),7);
 await page.locator('#gestureLabPicker select[aria-label="행동 분류"]').selectOption('');
 await page.locator('#gestureLabPicker select[aria-label="기술 분야"]').selectOption('');
 await page.locator('#gestureLabPicker select[aria-label="무기 유형"]').selectOption('');
 const checked=[];
 mkdirSync('test-results',{recursive:true});
 for(const [id,frames,screenshot] of [
  ['claude.combat.slash',12,'sword'],
  ['claude.combat.gsweep',20,'greatsword'],
  ['claude.combat.bolt',18,'wand'],
  ['claude.combat.shot',18,'bow'],
  ['claude.combat.thunder',12,null],
  ['claude.social.talk1',55,'social'],
  ['claude.life.seatIdle',50,'seat'],
  ['claude.carry.walkBox',40,'carry'],
  ['claude.emotion.think',40,null],
  ['claude.food.drink',45,null],
  ['claude.combat.mend',35,'magic'],
  ['claude.combat.aegis',50,'aegis'],
  ['claude.reaction.hit.front.none',12,null]
 ]){
  if(!(await page.locator('#gestureLabPicker[open]').count()))await open();
  const type={'claude.combat.slash':'sword','claude.combat.gsweep':'greatsword','claude.combat.bolt':'wand','claude.combat.shot':'bow','claude.combat.thunder':'wand','claude.combat.mend':'wand','claude.combat.aegis':'wand'}[id];
  if(type)await page.locator('#gestureLabPicker select[aria-label="실제 무기 장착"]').selectOption(type);
  await page.locator('[data-gesture-id="'+id+'"]').click();
  if(type)await page.evaluate(id=>{const d=window.__dev,l=d.avatars.gestureLab;if(l.active||l.equippedSkill!==id)throw Error('Selection cast or did not equip');const w=l.weaponObject;if(!w?.visible)throw Error('Equipment not visible before cast');d.input.attackQueued=true;d.frame();if(l.active!==id||w!==l.weaponObject)throw Error('Attack input failed or replaced equipment');},id);
  const state=await page.evaluate(({id,frames})=>{
   const d=window.__dev,a=d.avatars.actor,lab=d.avatars.gestureLab,root=d.player.pos.clone();
   const pose=()=>a.bones.flatMap(b=>b.quaternion.toArray());
   const initial=pose();
   if(!lab.visuals)throw Error('Source visual initialization failed '+id);
   const expected={'claude.combat.slash':'sword','claude.combat.gsweep':'greatsword','claude.combat.bolt':'wand','claude.combat.shot':'bow','claude.combat.thunder':'wand','claude.combat.mend':'wand','claude.combat.aegis':'wand'}[id];
   if(expected){const w=a.group.getObjectByName('gesture-source-weapon');if(!w||w.userData.sourceWeapon!==expected||w.parent!==a.B[expected==='bow'?'hand_left':'hand_right']||!w.visible||!w.children.some(m=>m.isMesh&&m.geometry.attributes.position.count>0))throw Error('Source weapon missing or not held '+id);}
   if(lab.active!==id)throw Error('Gesture selection failed '+id+' active='+lab.active);
   let changed=false;
   for(let n=0;n<frames;n++){
    d.avatars.update(1/60,n/60,d.combat);
    const q=pose();if(q.some(x=>!Number.isFinite(x))||!a.B.pelvis.position.toArray().every(Number.isFinite))throw Error('Invalid rig transform '+id);
    if(q.some((x,i)=>Math.abs(x-initial[i])>.01))changed=true;
    if(!lab.active)throw Error('Unexpected preview termination '+id+' frame '+n);
   }
   if(!changed)throw Error('No pose change '+id);
   if(expected){
    const fx=d.scene.getObjectByName('gesture-world-effects');
    if(!fx||fx.parent!==d.scene||a.group.getObjectByName('gesture-world-effects'))throw Error('FX still owned by caster');
    const probe=id==='claude.combat.shot'?fx.getObjectByName('gesture-released-arrow'):
      id==='claude.combat.thunder'?fx.children.find(o=>o.isGroup&&o.children.some(m=>m.material?.uniforms?.tMap)):
      id==='claude.combat.aegis'?fx.getObjectByName('gesture-aegis-dome'):null;
    if(['claude.combat.shot','claude.combat.thunder','claude.combat.aegis'].includes(id)){
     if(!probe)throw Error('Missing transform regression probe '+id);
     const pos=a.group.position.clone(),rot=a.group.quaternion.clone(),renderPos=d.player.renderPos.clone();
     const world=probe.getWorldPosition(pos.clone()),delta=pos.clone().set(2,0,-3);
     const frame=fx.matrixWorld.clone();
     a.group.position.add(delta);a.group.rotateY(Math.PI/2);d.player.renderPos.add(delta);
     lab.update(0,d.combat);fx.updateWorldMatrix(true,true);
     const after=probe.getWorldPosition(pos.clone());
     if(!fx.matrixWorld.equals(frame))throw Error('World FX frame inherited caster transform '+id);
     if(id==='claude.combat.aegis'){
      if(Math.hypot(after.x-world.x,after.z-world.z)<1)throw Error('Explicit caster-bound shield did not follow');
     }else if(after.distanceTo(world)>1e-6)throw Error('Emitted FX moved with caster '+id);
     a.group.position.copy(pos);a.group.quaternion.copy(rot);d.player.renderPos.copy(renderPos);lab.update(0,d.combat);
    }
   }
   if(id==='claude.combat.aegis'){
    const dome=d.scene.getObjectByName('gesture-aegis-dome');
    const shell=dome?.children[0];
    if(!dome||!dome.visible||!shell?.visible||!(shell.material.uniforms.uForm.value>.95)||lab.visuals.fired!==1)throw Error('Aegis did not form');
   }
   if(id==='claude.combat.mend'&&(!lab.visuals.fired||!lab.visuals.effects))throw Error('Mend FX did not start');
   const movingCast=['claude.combat.slash','claude.combat.gsweep','claude.combat.bolt','claude.combat.thunder'].includes(id);
   if(!movingCast&&d.player.pos.distanceTo(root)>1e-8)throw Error('Stationary gesture moved physics root '+id);
   if(movingCast&&d.player.pos.distanceTo(root)>.25)throw Error('Gesture exceeded authored displacement '+id);
   if(d.avatars.mode!=='third')throw Error('Preview not third-person');
   d.avatars.applyThirdCamera(1/60,d.rig);d.renderer.render(d.scene,d.camera);
   return {id,changed,props:!!a.group.getObjectByName('gesture-preview-props')};
  },{id,frames});
  checked.push(state);
  if(screenshot)await page.screenshot({path:'test-results/gesture-'+screenshot+'.png'});
  if(id==='claude.combat.aegis')await page.evaluate(()=>{
   const d=window.__dev,a=d.avatars.actor,l=d.avatars.gestureLab,w=l.weaponObject;
   for(let n=0;n<60;n++)d.avatars.update(1/60,1+n/60,d.combat);
   if(l.active||l.weaponObject!==w||!d.scene.getObjectByName('gesture-aegis-dome'))throw Error('Aegis lost its tail after cast');
   for(let n=0;n<240;n++)d.avatars.update(1/60,2+n/60,d.combat);
   if(d.scene.getObjectByName('gesture-aegis-dome'))throw Error('Aegis did not expire');
  });
  await page.evaluate(()=>{const d=window.__dev;d.avatars.gestureLab.stop();d.avatars.update(1/60,0,d.combat);
   d.avatars.gestureLab.equipWeapon('none');if(d.avatars.actor.group.getObjectByName('gesture-preview-props')||d.avatars.actor.group.getObjectByName('gesture-source-weapon')||d.scene.getObjectByName('gesture-world-effects'))throw Error('Props leaked after unequip');});
 }
 // Quick loadout must use the same persistent equipment and real attack path
 // without opening the modal; switching weapons changes compatible buttons.
 await page.locator('[data-gesture-quick="wand"]').click();
 await page.locator('[data-gesture-quick-skill="claude.combat.aegis"]').click();
 assert.equal(await page.locator('#gestureLabPicker[open]').count(),0);
 assert.equal(await page.locator('[data-gesture-quick-skill="claude.combat.aegis"]').getAttribute('aria-pressed'),'true');
 await page.locator('[data-gesture-quick-skill="claude.combat.mend"]').click();
 assert.equal(await page.locator('[data-gesture-quick-skill="claude.combat.mend"]').getAttribute('aria-pressed'),'true');
 await page.evaluate(()=>{const l=window.__dev.avatars.gestureLab;if(l.active||l.equippedSkill!=='claude.combat.mend')throw Error('Quick selection did not equip or autoplayed');});
 await page.locator('[data-gesture-quick="sword"]').click();
 assert.equal(await page.locator('[data-gesture-quick-skill="claude.combat.mend"]').count(),0);
 await page.locator('[data-gesture-quick-skill="claude.combat.slash"]').click();
 assert.equal(await page.locator('#gestureLabPicker[open]').count(),0);
 const loadout=await page.evaluate(()=>{
  const d=window.__dev,l=d.avatars.gestureLab,w=l.weaponObject,record=l.equippedWeapon,initial=l.castCount;
  if(l.active||!w?.visible||!record||l.equippedSkill!=='claude.combat.slash')throw Error('Equip is not persistent or autoplayed');
  for(let k=0;k<2;k++){
   d.input.attackQueued=true;d.frame();if(l.active!=='claude.combat.slash')throw Error('Attack input not routed to equipped skill');
   for(let n=0;n<180;n++)d.avatars.update(1/60,n/60,d.combat);
   if(l.active||l.weaponObject!==w||!w.visible||l.equippedWeapon.id!==record.id)throw Error('Weapon disappeared or was replaced after cast');
  }
  if(l.castCount!==initial+2)throw Error('Recast failed');
  // Full authored dash persists at the physics root and at the camera anchor.
  d.reset();d.frame();
  if(!l.equipSkill('claude.combat.dash'))throw Error('Dash unavailable');
  const startRoot=d.player.pos.clone();
  d.input.attackQueued=true;d.frame();
  for(let n=0;n<150;n++)d.avatars.update(1/60,n/60,d.combat);
  const endRoot=d.player.pos.clone();
  if(l.active||Math.abs(endRoot.distanceTo(startRoot)-1.24)>.08)throw Error('Dash displacement was lost');
  if(d.player.renderPos.distanceTo(endRoot)>.08)throw Error('Camera render anchor missed dash displacement');
  d.avatars.applyThirdCamera(1/60,d.rig);
  if(d.camera.position.distanceTo(endRoot)>6)throw Error('Camera failed to follow dash');
  d.reset();d.frame();if(!l.equipSkill('claude.combat.slash'))throw Error('Slash unavailable');
  const a=d.avatars.actor, chest=a.B.ribcage;
  // Compare held weapon orientation in the chest frame, not world yaw.
  // The old speed gate fell straight back to the bare-hand walk pose.
  const relative=weapon=>chest.getWorldQuaternion(chest.quaternion.clone()).invert().multiply(weapon.getWorldQuaternion(weapon.quaternion.clone()));
  for(let n=0;n<60;n++)d.avatars.update(1/60,n/60,d.combat);
  const standing=relative(w);
  const before=a.B.pelvis.position.clone();
  d.player.vel.x=.8;d.avatars.update(1/60,1,d.combat);
  if(a.B.pelvis.position.distanceTo(before)*a.units>.045)throw Error('Abrupt stance-to-gait pelvis change');
  let legChanged=false;const initialLeg=a.B.thigh_left.quaternion.clone();
  for(let n=1;n<60;n++){
   d.avatars.update(1/60,1+n/60,d.combat);
   if(relative(w).angleTo(standing)>.55)throw Error('Walking lost equipped grip orientation');
   if(a.B.thigh_left.quaternion.angleTo(initialLeg)>.06)legChanged=true;
  }
  if(!legChanged)throw Error('Armed walk froze the legs');
  d.player.vel.x=0;
  for(let n=0;n<60;n++)d.avatars.update(1/60,2+n/60,d.combat);
  if(relative(w).angleTo(standing)>.15)throw Error('Armed gait did not settle to stance');
  if(l.weaponObject!==w||!w.visible)throw Error('Movement discarded weapon');
  // Stationary keyboard rotation uses the existing locomotion pivot.
  const p=d.player,prior={keyboard:p.keyboardSteering,facing:p.facingYaw};
  p.keyboardSteering=true;
  p.facingYaw=p.yaw;
  p.vel.x=p.vel.z=0;
  for(let n=0;n<60;n++)d.avatars.update(1/60,3+n/60,d.combat);
  const start=a.B.shin_left.quaternion.clone(),root=a.group.quaternion.clone();
  let pivotLeg=false;
  for(let n=0;n<60;n++){
   p.facingYaw+=.045;
   d.avatars.update(1/60,4+n/60,d.combat);
   if(a.B.shin_left.quaternion.angleTo(start)>.10)pivotLeg=true;
   if(relative(w).angleTo(standing)>.55)throw Error('Pivot lost equipped grip orientation');
  }
  if(a.group.quaternion.angleTo(root)<.6||!pivotLeg)throw Error('Armed stationary turn froze the legs');
  p.keyboardSteering=prior.keyboard;p.facingYaw=prior.facing;
  // Traversal presentation is evaluated even when the avatar traversal branch returns early.
  const oldSwim=p.swimming;p.swimming=true;
  for(let n=0;n<30;n++)d.avatars.update(1/60,6+n/60,d.combat);
  if(w.visible||l.weaponObject!==w||l.equippedWeapon.id!==record.id)throw Error('Swim carry lost ownership or failed to conceal');
  p.swimming=oldSwim;
  for(let n=0;n<60;n++)d.avatars.update(1/60,7+n/60,d.combat);
  if(!w.visible||l.weaponObject!==w)throw Error('Carry did not recover from swim');
  if(!l.equipSkill('claude.combat.backhand')||l.active||l.weaponObject!==w)throw Error('Skill swap replaced weapon or autoplayed');
  if(l.equipSkill('claude.combat.shot'))throw Error('Incompatible skill accepted');
  if(!l.equipWeapon('bow')||l.equippedSkill||l.weaponObject===w||l.weaponObject?.parent!==d.avatars.actor.B.hand_left||w.parent)throw Error('Weapon swap did not update equipment');
  if(!l.equipWeapon('none')||l.weaponObject||l.equippedWeapon||l.equippedSkill)throw Error('Unequip failed');
  return {recasts:2,identity:true,movement:true,compatibility:true,unequip:true};
 });
 // Actual bone-local wrist rotation, not just weapon mesh attachment.
 const wristEvidence=await page.evaluate(async()=>{
  const d=window.__dev,l=d.avatars.gestureLab,a=d.avatars.actor,p=d.player;
  const {gestureGripOrientation,gestureGripDirections}=await import('/src/entities/character/gesture-retarget.js');
  const {constrainWrist}=await import('/src/entities/character/avatar-motion.js');
  const T={Vector3:a.group.position.constructor,Quaternion:a.group.quaternion.constructor,Matrix4:a.group.matrix.constructor,Euler:a.group.rotation.constructor};
  const result=[];
  for(const [type,sides] of [['sword',['right']],['greatsword',['right','left']],['bow',['left']],['wand',['right']]]){
   if(!l.equipWeapon(type))throw Error('Carry equip failed '+type);
   p.vel.x=0;
   for(let i=0;i<40;i++)d.avatars.update(1/60,10+i/60,d.combat);
   const actor=d.avatars.actor;
   for(const side of sides){
    const hand=actor.B['hand_'+side],spec=actor.data.bones.find(b=>b.id==='hand_'+side).axes;
    const axes=spec.map(x=>({axis:new T.Vector3(...x.d).normalize(),min:x.min*Math.PI/180,max:x.max*Math.PI/180}));
    const g=new T.Vector3(0,1,0),e=new T.Vector3(0,0,1),q=gestureGripOrientation(T,actor,side,g,e),dir=gestureGripDirections(T,actor,side,q);
    if(dir.a.distanceTo(g)>1e-6||dir.b.distanceTo(e)>1e-6)throw Error('Source grip axis mapping '+type+' '+side);
    let maxResidual=0,maxAngle=0;
    for(let n=0;n<=20;n++){
     p.vel.x=n/20*(side==='left'&&type==='greatsword'?3:5);
     d.avatars.update(1/60,11+n/60,d.combat);
     const wrist=hand.quaternion.clone(),fit=constrainWrist(T,wrist,axes),error=wrist.angleTo(fit.rotation);
     if(!Number.isFinite(error)||error>.12)throw Error('Carry wrist outside anatomical manifold '+type+' '+side+' '+error);
     maxResidual=Math.max(maxResidual,error);maxAngle=Math.max(maxAngle,wrist.angleTo(new T.Quaternion()));
    }
    result.push({type,side,maxResidual,maxAngle});
   }
  }
  p.vel.x=0;l.equipWeapon('none');d.reset();d.frame();return result;
 });
 console.log('CARRY WRIST '+JSON.stringify(wristEvidence));
 await open();
 await page.locator('#gestureLabPicker select[aria-label="행동 분류"]').selectOption('sequence');
 assert.equal(await page.locator('#gestureLabPicker [data-gesture-sequence]').count(),6);
 await page.locator('[data-gesture-sequence="sequence.read"]').click();
 const sequence=await page.evaluate(()=>{
  const d=window.__dev,l=d.avatars.gestureLab,a=d.avatars.actor;
  const root=a.group.getObjectByName('gesture-preview-props'),seen=new Set();
  for(let n=0;n<100;n++){d.avatars.update(1/60,n/60,d.combat);seen.add(l.active);}
  if(!seen.has('claude.life.sit')||!seen.has('claude.life.read'))throw Error('Sit/read transition did not execute');
  if(root!==a.group.getObjectByName('gesture-preview-props'))throw Error('Seat props replaced between steps');
  const pausedAt=l.active;d.player.teleport(0,0,0,0);d.avatars.update(1/60,2,d.combat);
  if(l.active||a.group.getObjectByName('gesture-preview-props'))throw Error('Reset did not cancel sequence');
  if(localStorage.getItem('sernbeld.save.v1')!==window.__gestureSmokeSave)throw Error('Gesture preview changed main save');
  return {transition:pausedAt,propIdentity:true,reset:true};
 });
 assert.deepEqual(errors,[]);
 console.log('PASS gesture lab browser smoke '+JSON.stringify({checked,sequence,loadout}));
}finally{await browser?.close();server.kill();}

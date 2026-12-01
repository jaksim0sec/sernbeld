// Focused T7 smoke test; actual game, actual studio-v1 rig, actual picker.
// Screenshots are evidence for human review, not automatic aesthetic approval.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
import {completeCharacterCreation} from './character-start.mjs';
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
 // The vertically scrollable panel must preserve its child rows rather than
 // shrinking their touch targets to zero height on a short mobile viewport.
 for(const viewport of [{width:780,height:360},{width:390,height:844}]){
  await page.setViewportSize(viewport);
  const library=page.locator('[data-gesture-library]');
  const row=library.locator('..');
  assert((await row.boundingBox())?.height>=44,'Loadout row collapsed at '+JSON.stringify(viewport));
  await library.click({trial:true,timeout:5000});
 }
 await page.setViewportSize({width:780,height:360});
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
  // The animation loop is deliberately stopped: reset resources and refresh
  // the actual HUD frame before every independent visual fixture.
  await page.evaluate(()=>{const d=window.__dev;d.reset();d.frame();document.getElementById('statLabMana').value='10';});
  if(!(await page.locator('#gestureLabPicker[open]').count()))await open();
  const type={'claude.combat.slash':'sword','claude.combat.gsweep':'greatsword','claude.combat.bolt':'wand','claude.combat.shot':'bow','claude.combat.thunder':'wand','claude.combat.mend':'wand','claude.combat.aegis':'wand'}[id];
  if(type)await page.locator('#gestureLabPicker select[aria-label="실제 무기 장착"]').selectOption(type);
  await page.locator('[data-gesture-id="'+id+'"]').click();
  if(type)await page.evaluate(({id,type})=>{const d=window.__dev,l=d.avatars.gestureLab,p=d.player;const effectId=id.endsWith('.aegis')?'fx.shield':id.endsWith('.mend')?'fx.heal':null;if(l.active||(effectId?l.selectedEffectId!==effectId||l.equippedSkill!==null:l.equippedSkill!==id))throw Error('Selection cast or did not select '+id);const w=l.weaponObject;if(!w?.visible)throw Error('Equipment not visible before cast '+id);d.frame();const b=document.getElementById('motionLabCustomCast'),mp=p.stats.current('mana');if(b.disabled)throw Error('Cast control unexpectedly disabled '+id);document.getElementById('motionLabCustomCast').click();d.frame();if(l.active!==id||w!==l.weaponObject)throw Error('Attack input failed or replaced equipment '+JSON.stringify({id,active:l.active,disabled:b.disabled,ground:p.onGround,mode:p.mode,mp:p.stats.current('mana'),report:d.statReport()}));if(p.stats.current('mana')!==mp-(effectId?0:10))throw Error('Incorrect visual fixture mana cost '+id);},{id,type});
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
  await page.evaluate(()=>{const d=window.__dev;d.avatars.gestureLab.stop();d.avatars.update(1/60,0,d.combat);d.frame();
   d.avatars.gestureLab.equipWeapon('none');if(d.avatars.actor.group.getObjectByName('gesture-preview-props')||d.avatars.actor.group.getObjectByName('gesture-source-weapon')||d.scene.getObjectByName('gesture-world-effects'))throw Error('Props leaked after unequip');});
 }
 // Quick loadout must use the same persistent equipment and real attack path
 // without opening the modal; switching weapons changes compatible buttons.
 await page.locator('[data-gesture-quick="wand"]').click();
 await page.locator('[data-gesture-quick-effect="fx.shield"]').click();
 assert.equal(await page.locator('#gestureLabPicker[open]').count(),0);
 assert.equal(await page.locator('[data-gesture-quick-effect="fx.shield"]').getAttribute('aria-pressed'),'true');
 await page.locator('[data-gesture-quick-effect="fx.heal"]').click();
 assert.equal(await page.locator('[data-gesture-quick-effect="fx.heal"]').getAttribute('aria-pressed'),'true');
 await page.evaluate(()=>{const l=window.__dev.avatars.gestureLab;if(l.active||l.equippedSkill!==null||l.selectedEffectId!=='fx.heal')throw Error('Quick selection did not equip or autoplayed');});
 await page.locator('[data-gesture-quick="sword"]').click();
 assert.equal(await page.locator('[data-gesture-quick-effect="fx.heal"]').count(),0);
 await page.locator('[data-gesture-quick-skill="claude.combat.slash"][data-skill-fragment-id="sword.slash"]').click();
 assert.equal(await page.locator('[data-gesture-quick-skill="claude.combat.slash"] svg[data-skill-icon="sword.slash"]').count(),1);
 assert.equal(await page.locator('#gestureLabPicker[open]').count(),0);
 const loadout=await page.evaluate(()=>{
  const d=window.__dev,l=d.avatars.gestureLab,w=l.weaponObject,record=l.equippedWeapon,initial=l.castCount;
  if(l.active||!w?.visible||!record||l.equippedSkill!=='claude.combat.slash'||l.equippedFragmentId!=='sword.slash')throw Error('Canonical fragment equip is not persistent or autoplayed');
  d.reset();d.frame();document.getElementById('statLabMana').value='0';
  for(let k=0;k<2;k++){
   d.frame();document.getElementById('motionLabCustomCast').click();d.frame();if(l.active!=='claude.combat.slash')throw Error('Diagnostic cast input not routed to equipped skill');
   for(let n=0;n<180;n++)d.avatars.update(1/60,n/60,d.combat);
   if(l.active||l.weaponObject!==w||!w.visible||l.equippedWeapon.id!==record.id)throw Error('Weapon disappeared or was replaced after cast');
  }
  if(l.castCount!==initial+2)throw Error('Recast failed');
  // Full authored dash persists at the physics root and at the camera anchor.
  d.reset();d.frame();
  if(!l.equipSkill('claude.combat.dash'))throw Error('Dash unavailable');
  const startRoot=d.player.pos.clone();
  document.getElementById('motionLabCustomCast').click();d.frame();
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
  const p=d.player,prior={keyboard:p.keyboardSteering,facing:p.facingYaw,heading:p.heading};
  p.keyboardSteering=true;
  p.facingYaw=p.yaw;p.faceToward(p.yaw);
  p.vel.x=p.vel.z=0;
  for(let n=0;n<60;n++)d.avatars.update(1/60,3+n/60,d.combat);
  const start=a.B.shin_left.quaternion.clone(),root=a.group.quaternion.clone();
  let pivotLeg=false;
  for(let n=0;n<60;n++){
   p.faceToward(p.heading+.045);
   d.avatars.update(1/60,4+n/60,d.combat);
   if(a.B.shin_left.quaternion.angleTo(start)>.10)pivotLeg=true;
   if(relative(w).angleTo(standing)>.55)throw Error('Pivot lost equipped grip orientation');
  }
  if(a.group.quaternion.angleTo(root)<.6||!pivotLeg)throw Error('Armed stationary turn froze the legs');
  p.keyboardSteering=prior.keyboard;p.faceToward(prior.heading);p.facingYaw=prior.facing;
  // Traversal presentation is evaluated even when the avatar traversal branch returns early.
  const oldSwim=p.swimming;p.swimming=true;
  for(let n=0;n<30;n++)d.avatars.update(1/60,6+n/60,d.combat);
  if(w.visible||l.weaponObject!==w||l.equippedWeapon.id!==record.id)throw Error('Swim carry lost ownership or failed to conceal');
  p.swimming=oldSwim;
  for(let n=0;n<60;n++)d.avatars.update(1/60,7+n/60,d.combat);
  if(!w.visible||l.weaponObject!==w)throw Error('Carry did not recover from swim');
  if(!l.equipSkill('sword.backhand')||l.equippedFragmentId!=='sword.backhand'||l.active||l.weaponObject!==w)throw Error('Skill swap replaced weapon or autoplayed');
  if(l.equipSkill('claude.combat.shot'))throw Error('Incompatible skill accepted');
  if(!l.equipWeapon('bow')||l.equippedSkill||l.weaponObject===w||l.weaponObject?.parent!==d.avatars.actor.B.hand_left||w.parent)throw Error('Weapon swap did not update equipment');
  if(!l.equipWeapon('none')||l.weaponObject||l.equippedWeapon||l.equippedSkill)throw Error('Unequip failed');
  return {recasts:2,identity:true,movement:true,compatibility:true,unequip:true};
 });
 // Verify the actual skinned rig and held handle on both Studio bodies.
 const carryEvidence=await page.evaluate(async()=>{
  const d=window.__dev,l=d.avatars.gestureLab,p=d.player;
  const {gripFrame}=await import('/src/entities/character/avatar-motion.js');
  const savedProfile=d.avatars.actor.profile;
  const result=[];
  for(const body of ['male','female']){
   d.avatars.setProfile({...savedProfile,body});
   const a=d.avatars.actor;
   const T={Vector3:a.group.position.constructor,Quaternion:a.group.quaternion.constructor,Matrix4:a.group.matrix.constructor};
   const point=id=>a.B[id].getWorldPosition(new T.Vector3());
   for(const [type,side] of [['sword','right'],['greatsword','right'],['bow','left'],['wand','right']]){
    if(!l.equipWeapon(type))throw Error('Carry equip failed '+type);
    const weapon=l.weaponObject;
    if(weapon.parent!==a.B['hand_'+side])throw Error('Wrong carrying hand '+type);
    let wrist=0,bend=0,secondGrip=0,secondAxis=0;
    for(const speed of [0,.8,2,3.5,5,0]){
     p.vel.x=speed;
     for(let n=0;n<50;n++)d.avatars.update(1/60,11+n/60,d.combat);
     if(!weapon.visible||l.weaponObject!==weapon)throw Error('Gait lost the equipped weapon '+type);
     for(const handSide of type==='greatsword'&&speed<=2?['right','left']:[side]){
      const hand=a.B['hand_'+handSide],origin=point('hand_'+handSide);
      const forearm=origin.clone().sub(point('forearm_'+handSide));
      const handForward=point('middle_'+handSide+'_0').sub(origin);
      wrist=Math.max(wrist,hand.quaternion.angleTo(new T.Quaternion()));
      bend=Math.max(bend,forearm.angleTo(handForward));
     }
     if(type==='greatsword'&&speed<=2){
      const grip=gripFrame(T,a,'left'),hand=a.B.hand_left;
      const p=hand.localToWorld(grip.grip.clone()),expected=weapon.localToWorld(new T.Vector3(0,-.155,0));
      secondGrip=Math.max(secondGrip,p.distanceTo(expected));
      const shaft=weapon.getWorldQuaternion(new T.Quaternion());
      const palm=hand.getWorldQuaternion(new T.Quaternion()).multiply(grip.mount);
      secondAxis=Math.max(secondAxis,new T.Vector3(0,1,0).applyQuaternion(shaft).angleTo(new T.Vector3(0,1,0).applyQuaternion(palm)));
     }
    }
    if(!(wrist<.49&&bend<.36))throw Error('Carry wrist kink '+body+' '+type+' '+JSON.stringify({wrist,bend}));
    if(!(secondGrip<.018&&secondAxis<.08))throw Error('Support hand missed the handle '+body+' '+JSON.stringify({secondGrip,secondAxis}));
    result.push({body,type,wrist,bend,secondGrip,secondAxis});
   }
   l.equipWeapon('none');
  }
  d.avatars.setProfile(savedProfile);d.reset();d.frame();return result;
 });
 console.log('CARRY POSE '+JSON.stringify(carryEvidence));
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
 // The normal world mounts different assets and uses a camera-locked arm in 1P.
 await page.evaluate(()=>{
  const d=window.__dev,l=d.avatars.gestureLab,target=d.trainingTarget;
  d.reset();if(!d.labEntities.get('motion-lab:person')||!d.scene.getObjectByName('motion-lab-human-target'))throw Error('Human training target missing');
  d.player.teleport(6,-2.7,0,0);d.player.onGround=true;
  if(!l.equipWeapon('greatsword')||!l.equipSkill('claude.combat.gsweep'))throw Error('Training weapon setup failed');
  for(let i=0;i<60;i++)d.avatars.update(1/60,i/60,d.combat);
  if(!l.attack({mana:0}))throw Error('Training attack refused');
  if(!d.combat.castLocked)throw Error('An equipped cast must lock movement before its first pose update');
  for(let i=0;i<100;i++){d.avatars.update(1/60,1+i/60,d.combat);target.update(1/60);}
  if(target.state.hits!==1||target.state.z>=-4.1||target.combat.health()!==76)throw Error('Training target did not take damage exactly once');
  d.reset();if(target.state.hits||target.state.z!==-4||target.combat.health()!==100||d.playerHealth.health()!==100)throw Error('Training reset failed');
  // Use the real registered target as an attack source; player health,
  // reaction and world-space confirmed hit presentation must all update.
  d.player.teleport(6,-2.7,0,0);d.player.onGround=true;
  const cast=d.combatResolver.begin({sourceId:'motion-lab:person',damage:10,skillId:'test.counter'});
  const hit=d.combatResolver.area(cast,{x:6,y:.85,z:-4},1.55,{forward:{x:0,z:1},minDot:.55});
  if(hit.length!==1||d.playerHealth.health()!==90||d.combat.reaction?.hit.targetId!=='player'||!d.scene.getObjectByName('confirmed-combat-impact'))throw Error('Reciprocal combat pipeline failed');
  if(d.combatResolver.area(cast,{x:6,y:.85,z:-4},1.55).length||d.playerHealth.health()!==90)throw Error('Duplicate hit applied');
  d.reset();if(d.playerHealth.health()!==100||d.scene.getObjectByName('confirmed-combat-impact'))throw Error('Player combat reset failed');
  l.equipWeapon('none');
 });
 // Paid custom skill must hit the real registered target, spend once, and preserve the isolated save.
 await page.evaluate(async()=>{
  const d=window.__dev,p=d.player,target=d.trainingTarget;
  d.reset();p.teleport(6,-2.1,0,0);p.onGround=true;d.input.keys.clear();d.input.stick.x=d.input.stick.y=0;
  const mana=p.stats.current('mana'),sp=p.stats.current('stamina');
  const config={discipline:'physical',baseAction:'thrust',repeat:1,speed:1,power:1,manaInjection:10,energyDistribution:'even'};
  if(!document.getElementById('motionLabCustomCast')||!d.skills.start(config).ok)throw Error('Paid lab skill unavailable');
  if(p.stats.current('mana')!==mana-10||p.stats.current('stamina')!==sp-8||d.skills.start(config).ok)throw Error('Paid lab resource or busy gate failed');
  for(let i=0;i<36;i++){await new Promise(r=>setTimeout(r,20));d.frame();}
  const expected=100-10*Math.log2(3);
  if(target.state.hits!==1||Math.abs(target.combat.health()-expected)>1e-6||p.stats.current('mana')!==mana-10)throw Error('Paid lab contact did not commit exactly once '+JSON.stringify({hits:target.state.hits,hp:target.combat.health(),mana:p.stats.current('mana')}));
  d.reset();
 });
 // Numerical settings must work in the same lab instance, without reload or statLab URL.
 await page.evaluate(()=>{if(new URL(location.href).searchParams.has('statLab')||!window.__dev?.statLab||!document.getElementById('statLabMana')||!document.getElementById('motionLabSkillSource'))throw Error('Skill/stat test still split');});
 await page.evaluate(()=>{const d=window.__dev;d.renderer.setAnimationLoop(null);d.reset();d.frame();});
 await page.locator('[data-gesture-quick="sword"]').click();
 await page.locator('[data-gesture-quick-skill="claude.combat.slash"]').click();
 const statResults=await page.evaluate(()=>{
  const d=window.__dev,l=d.avatars.gestureLab,p=d.player,t=d.trainingTarget;
  const results=[];
  for(const [mana,nature] of [[0,'erosion'],[10,'focus'],[10,'erosion']]){
   d.reset();p.teleport(6,-2.7,0,0);p.onGround=true;d.frame();
   for(let i=0;i<60;i++)d.avatars.update(1/60,i/60,d.combat);
   const before=p.stats.current('mana'),weapon=l.weaponObject;
   document.getElementById('statLabMana').value=String(mana);
   document.getElementById('statLabNature').value=nature;
   document.getElementById('motionLabCustomCast').click();
   if(l.active!=='claude.combat.slash'||!weapon||l.weaponObject!==weapon||d.combat.swing)throw Error('Stat fixture replaced original weapon or clip');
   let trailColor=false;
   for(let i=0;i<110;i++){d.avatars.update(1/60,1+i/60,d.combat);t.update(1/60);
    if(mana&&l.active==='claude.combat.slash'&&i>8&&i<20){
     d.scene.traverse(o=>{const c=o.material?.uniforms?.uCol?.value;if(!c?.isColor)return;const expected=new c.constructor(nature==='focus'?'#65C9D8':'#E44959');const k=Math.max(c.r,c.g,c.b),e=Math.max(expected.r,expected.g,expected.b);if(k>0&&Math.abs(c.r/k-expected.r/e)+Math.abs(c.g/k-expected.g/e)+Math.abs(c.b/k-expected.b/e)<.03)trailColor=true;});
    }
   }
   if(mana&&!trailColor)throw Error('Authored slash palette did not reach shader uniforms: '+nature);
   const stage=d.statReport().stages[0],ap=14*(mana?Math.log2(3):1);
   if(!stage||stage.mana!==mana||Math.abs(stage.ap-ap)>1e-6||Math.abs(stage.damage-ap)>1e-6||t.state.hits!==1||Math.abs(t.combat.health()-(100-ap))>1e-6||p.stats.current('mana')!==before-mana)throw Error('Authored paid stat contact mismatch '+JSON.stringify({mana,stage,hp:t.combat.health(),hits:t.state.hits}));
   const impact=d.scene.getObjectByName('confirmed-combat-impact');
   if(!impact||stage.nature!==(mana?nature:null)||impact.userData.nature!==(mana?nature:'physical'))throw Error('Incorrect confirmed nature');
   const colors=impact.children.map(o=>o.material?.color?.getHexString()).filter(Boolean);
   if(mana&&!colors.includes(nature==='focus'?'65c9d8':'e44959'))throw Error('Confirmed impact color mismatch');
   results.push({...stage,shape:impact.userData.impactShape,parts:impact.children.length});
  }
  if(results[1].damage!==results[2].damage||results[1].shape!==results[2].shape||results[1].parts!==results[2].parts)throw Error('Nature changed gameplay or impact shape');
  return results;
 });
 console.log('STAT AUTHORED CAST '+JSON.stringify(statResults));
 // Temporary composer must use the real registered fragments and paid runner.
 await page.evaluate(()=>{const d=window.__dev;d.reset();d.frame();});
 await page.locator('#motionLabAddBlock').click();
 await page.locator('[data-lab-block="1"] [data-block-field="action"]').selectOption('sword.backhand');
 await page.locator('[aria-label="블록 2 위로"]').click();
 assert.equal(await page.locator('[data-lab-block="0"] [data-block-field="action"]').inputValue(),'sword.backhand');
 await page.locator('[aria-label="블록 1 복제"]').click();
 assert.equal(await page.locator('[data-lab-block]').count(),3);
 assert(await page.locator('#motionLabAddBlock').isDisabled());
 await page.locator('[aria-label="블록 2 삭제"]').click();
 assert.equal(await page.locator('[data-lab-block]').count(),2);
 await page.locator('#statLabMana').selectOption('10');
 const beforeEdit=await page.evaluate(()=>window.__dev.player.stats.current('mana'));
 await page.locator('[data-lab-block="0"] [data-block-field="share"]').fill('20');
 assert.equal(await page.locator('[data-lab-block="1"] [data-block-field="share"]').inputValue(),'80','shares auto-balance');
 assert.equal(await page.evaluate(()=>window.__dev.player.stats.current('mana')),beforeEdit,'editing spent mana');
 assert(await page.locator('[data-lab-block="0"] [data-block-field="action"] option[value="bow.shot"]').isDisabled(),'incompatible action selectable');
 for(const viewport of [{width:780,height:360},{width:390,height:844}]){
  await page.setViewportSize(viewport);
  await page.locator('[data-lab-block="1"] [data-block-field="manaNature"]').scrollIntoViewIfNeeded();
  const visible=await page.evaluate(()=>{const panel=document.getElementById('motionLabPreviews').getBoundingClientRect(),b=document.getElementById('motionLabCustomCast').getBoundingClientRect();return b.top>=panel.top-1&&b.bottom<=Math.min(panel.bottom,innerHeight)+1&&b.left>=0&&b.right<=innerWidth;});
  assert(visible,'cast button scrolled out of the panel');
 }
 await page.setViewportSize({width:780,height:360});
 await page.locator('#motionLabBalanceBlocks').click();
 assert.equal(await page.locator('[data-lab-block="0"] [data-block-field="share"]').inputValue(),'50');
 await page.locator('[data-lab-block="0"] [data-block-field="manaNature"]').selectOption('focus');
 await page.locator('[data-lab-block="1"] [data-block-field="manaNature"]').selectOption('erosion');
 const blockRun=await page.evaluate(async()=>{
  const d=window.__dev,l=d.avatars.gestureLab,p=d.player;d.reset();p.teleport(6,-2.7,0,0);p.onGround=true;d.frame();
  for(let i=0;i<60;i++)d.avatars.update(1/60,i/60,d.combat);
  const mp=p.stats.current('mana'),sp=p.stats.current('stamina'),weapon=l.weaponObject;
  document.getElementById('motionLabCustomCast').click();
  if(p.stats.current('mana')!==mp-10||p.stats.current('stamina')!==sp-16)throw Error('Composite resource debit failed '+JSON.stringify(d.statReport()));
  const clips=[];
  for(let i=0;i<300;i++){await new Promise(r=>setTimeout(r,20));d.frame();if(l.active&&clips.at(-1)!==l.active)clips.push(l.active);if(clips.length===2&&!l.active&&!document.getElementById('motionLabCustomCast').disabled)break;}
  if(clips.join(',')!=='claude.combat.backhand,claude.combat.slash'||l.weaponObject!==weapon||p.stats.current('mana')!==mp-10)throw Error('Block cast order or equipment mismatch '+JSON.stringify({clips,report:d.statReport()}));
  return {clips,report:d.statReport()};
 });
 console.log('LAB BLOCK COMPOSITION '+JSON.stringify(blockRun));

 // A paid rain can outlive its clip. A following zero-mana action must not
 // hide that earlier world FX, and each action must retain its own receipt.
 const mixedRun=await page.evaluate(async()=>{
  const d=window.__dev,l=d.avatars.gestureLab,p=d.player;
  d.reset();if(!l.equipWeapon('bow'))throw Error('Bow setup failed');
  p.teleport(6,-2.7,0,0);p.onGround=true;d.frame();
  for(let i=0;i<60;i++)d.avatars.update(1/60,i/60,d.combat);
  const group=d.scene.getObjectByName('gesture-world-effects');
  if(!group)throw Error('Missing world FX group');
  const initial=new Set(group.children),config={discipline:'physical',manaInjection:10,actions:[
   {action:'bow.rain',share:50,repeat:1,speed:1,power:1,manaNature:'focus'},
   {action:'bow.shot',share:0,repeat:1,speed:1,power:1},
   {action:'bow.pierce',share:50,repeat:1,speed:1,power:1,manaNature:'erosion'}]};
  const mp=p.stats.current('mana'),sp=p.stats.current('stamina'),res=d.skills.start(config);
  if(!res.ok||mp-p.stats.current('mana')!==10||sp-p.stats.current('stamina')!==24)throw Error('Mixed stage payment failed '+JSON.stringify(res));
  const clips=[];let oldMeshes=[],oldVisible=false;
  for(let i=0;i<400;i++){
   await new Promise(r=>setTimeout(r,20));d.frame();
   if(l.active&&clips.at(-1)!==l.active)clips.push(l.active);
   if(clips.length===1)oldMeshes=group.children.filter(o=>!initial.has(o)&&o.isMesh&&o.visible);
   if(l.active==='claude.combat.shot'&&oldMeshes.some(o=>o.parent===group&&o.visible))oldVisible=true;
   if(clips.length===3&&!l.active&&d.statReport().progress?.state==='finished')break;
  }
  const stages=d.statReport().stages;
  if(clips.join(',')!=='claude.combat.rain,claude.combat.shot,claude.combat.pierce'||stages.map(s=>s.mana).join(',')!=='5,0,5'||p.stats.current('mana')!==mp-10)throw Error('Mixed cast order or ownership failed '+JSON.stringify({clips,stages}));
  if(!oldVisible)throw Error('Earlier world FX hidden by neutral stage');
  return {clips,stages,oldVisible};
 });
 console.log('LAB MIXED STAGE FX '+JSON.stringify(mixedRun));
 await page.locator('#motionLabSkillSource').selectOption('equipped');

 await page.goto(home,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>!!window.__dev?.inventory,{},{timeout:180000});
 await completeCharacterCreation(page);
 const worldCarry=[];
 for(const viewport of [{width:780,height:360},{width:390,height:844}]){
  await page.setViewportSize(viewport);
  await page.waitForFunction(aspect=>Math.abs(__dev.camera.aspect-aspect)<.001,viewport.width/viewport.height);
  const checks=await page.evaluate(()=>{
   const d=window.__dev,a=d.avatars,T=d.characterTypes;
   d.renderer.setAnimationLoop(null);
   const places=Object.values(d.region.places).filter(p=>Array.isArray(p)&&p.length>=2).map(([x,z])=>[x+8,z+8]);
   for(let x=-800;x<=800;x+=80)for(let z=-800;z<=800;z+=80)places.push([x,z]);
   const clear=places.find(([x,z])=>{
    const ground=d.groundAt(x,z,400);
    return ground>2&&!d.collidersAt(x,z,5).some(o=>o.top>ground+.15&&o.bot<ground+2.5);
   });
   if(!clear)throw Error('No clear world carry test area');
   d.player.teleport(...clear,0,0);d.player.onGround=true;d.player.vel.set(0,0,0);
   d.rig.reset(d.player);d.rig.update(0,d.player);d.frame();
   let maxWrist=0,maxBend=0,maxScreen=0;
   for(const third of [true,false]){
    a.setThird(third);
    for(const body of ['male','female']){
     a.setProfile({body});
     for(const id of ['apprentice_sword','apprentice_dagger','woodcutter_axe'])for(const side of ['right','left']){
      for(const slot of ['right','left']){
       const current=d.inventory.equipped(slot);
       if(current)d.inventory.unequipDefinition(current.definitionId);
      }
      if(!d.inventory.count(id))d.inventory.add(id);
      if(!d.inventory.equipDefinition(id,side).ok)throw Error('Cannot equip '+id);
      for(let n=0;n<30;n++)a.update(1/60,n/60,d.combat);
      const point=name=>a.actor.B[name].getWorldPosition(new T.Vector3());
      const hand=a.actor.B['hand_'+side],weapon=a.handWeapons[side],wrist=point('hand_'+side);
      if(!weapon?.visible||weapon.parent!==hand)throw Error('Incorrect mount '+id+' '+side);
      maxWrist=Math.max(maxWrist,hand.quaternion.angleTo(new T.Quaternion()));
      maxBend=Math.max(maxBend,wrist.clone().sub(point('forearm_'+side)).angleTo(point('middle_'+side+'_0').sub(wrist)));
      if(!third)maxScreen=Math.max(maxScreen,...wrist.project(d.camera).toArray().map(Math.abs));
     }
    }
   }
   return {maxWrist,maxBend,maxScreen};
  });
  assert(checks.maxWrist<.4&&checks.maxBend<.4&&checks.maxScreen<1,JSON.stringify({viewport,checks}));
  worldCarry.push({viewport,...checks});
 }
 console.log('WORLD CARRY '+JSON.stringify(worldCarry));
 assert.deepEqual(errors,[]);
 console.log('PASS gesture lab browser smoke '+JSON.stringify({checked,sequence,loadout}));
}finally{await browser?.close();server.kill();}

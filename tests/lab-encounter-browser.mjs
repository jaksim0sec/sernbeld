import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {chromium} from 'playwright';

const port=8809,home='http://127.0.0.1:'+port+'/?motionLab=1';
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<100;i++){try{if((await fetch(home)).ok)break;}catch{}await new Promise(resolve=>setTimeout(resolve,50));}
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',msg=>{if(msg.type()==='error'&&/Gesture|Combat reaction|Shader Error/.test(msg.text()))errors.push(msg.text());});
 async function boot(){
  await page.goto(home);
  await page.waitForFunction(()=>window.__dev?.avatars?.gestureLab,{}, {timeout:120000});
  await page.evaluate(()=>{
   const d=window.__dev;d.renderer.setAnimationLoop(null);
   let now=performance.now();d.frame(now);
   const render=d.renderer.render.bind(d.renderer);
   d.renderer.render=()=>{};
   window.stepLab=(n,ms=1000/60)=>{for(let i=0;i<n;i++)d.frame(now+=ms);};
   window.renderLab=()=>render(d.scene,d.camera);
   window.measureDefeat=actor=>{
    const mesh=actor.mesh,point=actor.group.position.clone();
    const min=point.clone().set(Infinity,Infinity,Infinity),max=point.clone().set(-Infinity,-Infinity,-Infinity);
    let lowestBone='';
    actor.group.updateMatrixWorld(true);
    for(let i=0;i<mesh.geometry.attributes.position.count;i++){
     mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
     if(point.y<min.y)lowestBone=actor.bones[mesh.geometry.attributes.skinIndex.getX(i)]?.name;
     min.min(point);max.max(point);
    }
    const joints=Object.fromEntries(['pelvis','ribcage','head','upper_arm_left','upper_arm_right','foot_left','foot_right'].map(id=>[id,actor.B[id].getWorldPosition(point).y]));
    return {low:min.y,high:max.y,lowestBone,joints,span:Math.hypot(max.x-min.x,max.z-min.z),finite:actor.bones.every(b=>b.quaternion.toArray().every(Number.isFinite))};
   };
  });
 }
 const step=n=>page.evaluate(n=>window.stepLab(n),n);
 const status=page.locator('#motionLabCombatStatus'),cast=page.locator('#motionLabCustomCast');
 const combatButton=page.locator('#motionLabFight');
 const read=()=>page.evaluate(()=>{
  const d=window.__dev;
  return {hp:d.playerHealth.health(),reaction:d.combat.reaction?.record?.id,mp:d.player.stats.current('mana'),sp:d.player.stamina,
   opponents:d.opponents.map(e=>({name:e.profile.name,hp:e.combat.health(),mp:e.stats.current('mana'),casting:e.casting,reaction:e.reaction?.record?.id,age:e.reaction?.age})),stages:d.statReport().stages};
 });
 await boot();
 const boostResult=await page.evaluate(()=>{
  const d=window.__dev,s=d.player.stats,b=d.boosts;
  d.reset(true);
  const normal=d.combatResolver.begin({sourceId:'player',basePower:10}).attackPower;
  document.querySelector('#motionLabBoostMaster').click();
  const active=b.state,boosted=d.combatResolver.begin({sourceId:'player',basePower:10}).attackPower;
  const hp=s.current('health'),mp=s.current('mana'),sp=s.current('stamina');
  const p=d.player.pos,enemy=d.combatResolver.begin({sourceId:'motion-lab:person',damage:1000});
  d.combatResolver.area(enemy,{x:p.x,y:p.y+.85,z:p.z-.5},2);
  const blocked=s.current('health')===hp&&!d.combat.reaction;
  const paid=s.spend({mana:10,stamina:10});s.drainStamina(10);d.player.stamina=0;
  const free=paid&&s.current('mana')===mp&&s.current('stamina')===sp;
  const target=d.trainingTarget.state,cast=d.combatResolver.begin({sourceId:'player',basePower:10});
  const hits=d.combatResolver.area(cast,{x:target.x,y:target.y+.85,z:target.z},1.5);
  document.querySelector('#motionLabBoostMaster').click();
  const off=b.state,after=d.combatResolver.begin({sourceId:'player',basePower:10}).attackPower;
  const spent=s.spend({mana:10,stamina:10})&&s.current('mana')===mp-10&&s.current('stamina')===sp-10;
  d.reset(true);
  const q=d.player.pos,fatal=d.combatResolver.begin({sourceId:'motion-lab:person',damage:1000});
  d.combatResolver.area(fatal,{x:q.x,y:q.y+.85,z:q.z-.5},2);
  const defeated=d.combat.downed;
  document.querySelector('#motionLabBoostRecover').click();
  const revived=!d.combat.downed&&!d.combat.reaction&&s.current('health')===s.maximum('health');
  d.reset();
  return {normal,boosted,active,blocked,free,hit:hits.length,off,after,spent,defeated,revived};
 });
 assert(boostResult.boosted===boostResult.normal*1000&&boostResult.blocked&&boostResult.free&&boostResult.hit===1&&boostResult.after===boostResult.normal&&boostResult.spent&&boostResult.defeated&&boostResult.revived,JSON.stringify(boostResult));
 assert(boostResult.active.speed===2&&boostResult.active.fastCast&&boostResult.off.speed===1&&!boostResult.off.power);
 const movement=await page.evaluate(()=>{
  const d=window.__dev;
  const position=actor=>actor.group.position.clone();
  const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
  d.reset('encounter');window.stepLab(1);
  const warden=d.opponents[0],actor=warden.actor;
  const start=position(actor),startYaw=actor.group.rotation.y;
  // Along the front edge, beyond the old hard-coded z=3 cutoff.
  d.player.teleport(9,2.35,-Math.PI/2,0);
  window.stepLab(1);
  const turn=angle(startYaw,actor.group.rotation.y);
  window.stepLab(100);
  const pursuit=position(actor).distanceTo(start),engaged=d.encounterFlow.engaged;
  d.player.teleport(8,-5,0,0);window.stepLab(20);
  const grace=d.encounterFlow.engaged;
  window.stepLab(55);
  const outOfCombat=!d.encounterFlow.engaged&&d.opponents.every(e=>!e.casting);
  window.stepLab(210);
  const returned=position(actor).distanceTo(start);
  const chest=actor.B.ribcage.quaternion.clone(),idlePosition=position(actor);
  window.stepLab(33);
  const breathing=chest.angleTo(actor.B.ribcage.quaternion),idleTravel=position(actor).distanceTo(idlePosition);
  d.player.teleport(9,7.7,-Math.PI/2,0);window.stepLab(1);
  return {turn,pursuit,engaged,grace,outOfCombat,returned,breathing,idleTravel,reacquired:d.encounterFlow.engaged};
 });
 assert(movement.turn>.001&&movement.turn<.06,JSON.stringify(movement));
 assert(movement.engaged&&movement.pursuit>1&&movement.grace&&movement.outOfCombat,JSON.stringify(movement));
 assert(movement.returned<.18&&movement.breathing>.0002&&movement.idleTravel<.03&&movement.reacquired,JSON.stringify(movement));
 const playerDefeat=await page.evaluate(()=>{
  const d=window.__dev;
  d.reset(true);
  d.player.teleport(6,-2.7,0,0,4);
  const p=d.player.pos,cast=d.combatResolver.begin({sourceId:'motion-lab:person',damage:110});
  d.combatResolver.area(cast,{x:p.x,y:p.y+.85,z:p.z-.6},1.5);
  let sawAir=false,stoppedInAir=false;
  for(let i=0;i<150;i++){
   window.stepLab(1);
   if(!d.player.onGround){sawAir=true;stoppedInAir||=d.combat.reaction?.settled===true;}
  }
  const reaction=d.combat.reaction,actor=d.avatars.actor,first=window.measureDefeat(actor);
  window.stepLab(50);
  return {sawAir,stoppedInAir,grounded:d.player.onGround,settled:reaction?.settled,first,last:window.measureDefeat(actor)};
 });
 assert(playerDefeat.sawAir&&!playerDefeat.stoppedInAir&&playerDefeat.grounded&&playerDefeat.settled,JSON.stringify(playerDefeat));
 function onFloor(pose){
  assert(pose.finite&&pose.low>=-.035&&pose.low<.055&&pose.high<.55&&pose.span>1.35&&Math.max(...Object.values(pose.joints))<.225,JSON.stringify(pose));
 }
 onFloor(playerDefeat.first);onFloor(playerDefeat.last);
 assert(Math.abs(playerDefeat.first.low-playerDefeat.last.low)<.008,JSON.stringify(playerDefeat));
 mkdirSync('test-results',{recursive:true});
 await page.evaluate(()=>{
  const d=window.__dev,p=d.avatars.actor.B.pelvis.getWorldPosition(d.player.pos.clone());
  d.camera.position.set(p.x+2.9,p.y+2,p.z+2.2);d.camera.lookAt(p);document.getElementById('motionLabPreviews').hidden=true;window.renderLab();
 });
 await page.screenshot({path:'test-results/lab-defeat-player.png'});
 // Light and heavy hits deal damage without taking the player pose or stopping the combo.
 const liveCombo=await page.evaluate(async()=>{
  const d=window.__dev,l=d.avatars.gestureLab;
  d.reset(true);await l.load();l.equipWeapon('sword');window.stepLab(45);
  const plan={discipline:'physical',manaInjection:6,actions:[
   {action:'sword.slash',share:50,repeat:1,speed:1.25,power:1},
   {action:'thrust',share:0,repeat:1,speed:1,power:1},
   {action:'sword.backhand',share:50,repeat:2,speed:.75,power:1}]};
  const result=d.skills.start(plan);
  window.stepLab(10);
  const incoming=d.combatResolver.begin({sourceId:'motion-lab:person',damage:10});
  d.combatResolver.area(incoming,{x:6,y:.85,z:-4},2);
  window.stepLab(4);
  const heavy=d.combatResolver.begin({sourceId:'motion-lab:person',damage:24});
  d.combatResolver.area(heavy,{x:6,y:.85,z:-4},2);
  const poseAfterHeavy=d.avatars.gestureLab.active,reactionAfterHeavy=d.combat.reaction;
  window.stepLab(270);
  const report=d.statReport(),hp=d.playerHealth.health();
  d.reset(true);d.skills.start(plan);window.stepLab(2);
  const blast=d.combatResolver.begin({sourceId:'motion-lab:person',damage:40});
  d.combatResolver.area(blast,{x:6,y:.85,z:-4},2);
  const returned=d.player.stats.current('mana'),blastReaction=d.combat.reaction?.hit.reaction;
  window.stepLab(270);
  return {result,report,hp,poseAfterHeavy,reactionAfterHeavy,returned,blastReaction,interrupted:d.statReport()};
 });
 assert(liveCombo.result.ok&&liveCombo.hp===66&&liveCombo.poseAfterHeavy,JSON.stringify(liveCombo));
 assert.equal(liveCombo.reactionAfterHeavy,null);
 assert.equal(liveCombo.blastReaction,'blast');
 assert.deepEqual(liveCombo.report.stages.map(s=>[s.action,s.mana]),[['sword.slash',3],['thrust',0],['sword.backhand',2],['sword.backhand',1]],JSON.stringify(liveCombo));
 assert.equal(liveCombo.report.progress.state,'finished');
 assert.equal(liveCombo.interrupted.progress.state,'interrupted');
 assert.equal(liveCombo.interrupted.stages.length,1);
 assert.equal(liveCombo.returned,100,'An interrupted wind-up spends no mana');

 // Aim changes are committed only at stage boundaries, and a new stage
 // starts on the next frame once the accelerated authored recovery ends.
 const reaim=await page.evaluate(()=>{
  const d=__dev,lab=d.avatars.gestureLab;
  d.reset();lab.equipWeapon('sword');window.stepLab(45);
  const result=d.skills.start({discipline:'physical',manaInjection:0,actions:[
   {action:'sword.slash',share:25,repeat:1,speed:1,power:1},
   {action:'sword.backhand',share:75,repeat:3,speed:1,power:1}]});
  const stages=[],changes=[];let lastIndex=-1;
  for(let frame=0;frame<190&&d.combat.castLocked;frame++){
   window.stepLab(1);
   if(!lab.castActive)continue;
   const index=d.statReport().progress.index,heading=lab.castYaw;
   if(index!==lastIndex){stages.push({frame,heading});lastIndex=index;}
   changes[index]=Math.max(changes[index]??0,Math.abs(heading-stages[index].heading));
   if(frame===8)d.input.lookX=.62;
   // A direction held across a stage boundary redirects the next stage.
   if(index===1&&frame===stages[1].frame+4)d.input.keys.add('KeyD');
   if(index===2&&d.input.keys.has('KeyD')){d.input.keys.delete('KeyD');stages[2].held=Math.atan2(Math.cos(d.player.yaw),-Math.sin(d.player.yaw));}
  }
  d.input.keys.clear();
  const angle=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
  return {result,changes,frames:stages.slice(1).map((s,i)=>s.frame-stages[i].frame),
   turns:stages.slice(1).map((s,i)=>angle(s.heading,stages[i].heading)),held:stages[2]?angle(stages[2].heading,stages[2].held):null,progress:d.statReport().progress};
 });
 assert(reaim.result.ok&&reaim.progress.state==='finished'&&reaim.changes.every(n=>n<1e-8),JSON.stringify(reaim));
 // The redirected stage may stretch its wind-up for the larger turn.
 assert(reaim.frames[0]>=38&&reaim.frames[0]<=42&&reaim.frames[1]>=38&&reaim.frames[1]<=42&&reaim.frames[2]>=38&&reaim.frames[2]<=52,JSON.stringify(reaim));
 assert(Math.abs(reaim.turns[0]+.62)<.02&&Math.abs(reaim.held)<.05&&Math.abs(reaim.turns[2])<.01,JSON.stringify(reaim));

 const continuity=await page.evaluate(()=>{
  const d=__dev,p=d.player,a=d.avatars.actor,lab=d.avatars.gestureLab;
  const config={discipline:'physical',manaInjection:0,actions:[
   {action:'sword.dash',share:50,repeat:1,speed:1,power:1},
   {action:'sword.backhand',share:50,repeat:1,speed:1,power:1}]};
  const frameOrder=[],originals=[];
  for(const [object,method] of [[p,'look'],[p,'advance'],[d.combat,'update'],[d.avatars,'prepareFrame'],
    [d.rig,'update'],[d.avatars,'update'],[d.avatars,'applyThirdCamera']]){
   const original=object[method];originals.push([object,method,original]);
   object[method]=function(...args){
    frameOrder.push(object===p?method:object===d.combat?'combat':object===d.rig?'rig':method);
    return original.apply(this,args);
   };
  }
  const displacement=p.displaceCombat;
  let moves=0;
  p.displaceCombat=function(...args){moves++;return displacement.apply(this,args);};
  const results=[];
  try{
   for(const hz of [20,30,60,120]){
    d.reset();lab.equipWeapon('sword');window.stepLab(45);
    p.pitch=0;window.stepLab(8);
    const start=p.pos.clone(),startCamera=d.camera.position.clone();
    d.input.keys.add('KeyW');window.stepLab(8);
    const runIn=Math.hypot(p.vel.x,p.vel.z);
    const accepted=d.skills.start(config).ok;
    let maxMoves=0,boundary=null,last=null,maxAnchorError=0,index=-1,poseGap=0,shown=false,trace=[];
    for(let frame=0;frame<hz*4&&d.combat.castLocked;frame++){
     moves=0;frameOrder.length=0;
     window.stepLab(1,frame===4?94:1000/hz);
     maxMoves=Math.max(maxMoves,moves);
     if(moves)maxAnchorError=Math.max(maxAnchorError,Math.abs(d.rig.feetY-p.renderPos.y),
      Math.abs(d.camera.position.x-startCamera.x-(p.renderPos.x-start.x)),
      Math.abs(d.camera.position.z-startCamera.z-(p.renderPos.z-start.z)));
     const current=d.statReport().progress.index;
     if(shown&&current===0&&current===index&&!lab.castActive)poseGap++;
     if(current!==index||last?.active!==lab.active)trace.push({frame,current,active:lab.active,next:d.combat.skillRunner?.nextAction(),locked:d.combat.castLocked});
     shown||=lab.castActive;
     const pose={active:lab.active,shoulder:a.B.upper_arm_right.quaternion.clone(),hip:a.B.pelvis.position.clone(),
      weapon:lab.weaponObject.getWorldQuaternion(a.group.quaternion.clone())};
     if(last&&current!==index&&index===0)boundary={arm:pose.shoulder.angleTo(last.shoulder),
       hip:pose.hip.distanceTo(last.hip)*a.units,weapon:pose.weapon.angleTo(last.weapon)};
     last=pose;index=current;
    }
    d.input.keys.clear();window.stepLab(12);
    results.push({hz,accepted,maxMoves,maxAnchorError,runIn,boundary,poseGap,trace,
      travelled:p.pos.distanceTo(start),finished:d.statReport().progress.state,order:[...frameOrder.slice(-7)]});
   }
   d.reset();window.stepLab(2);
   const before=p.renderPos.clone(),view=d.camera.position.clone();
   d.playerHealth.receive({damage:38,origin:{x:before.x,y:before.y+.9,z:before.z+1.5}});
   moves=0;window.stepLab(1,1000/30);
   const knockback=p.renderPos.z-before.z,follow=d.camera.position.z-view.z;
   const impact={knockback,follow,dip:d.rig.thirdDip,age:d.combat.reaction?.age,moves};
   return {results,impact};
  }finally{
   d.input.keys.clear();p.displaceCombat=displacement;
   for(const [object,method,original] of originals)object[method]=original;
  }
 });
 for(const sample of continuity.results){
  assert(sample.accepted&&sample.runIn>.2&&sample.travelled>1&&sample.finished==='finished',JSON.stringify(sample));
  assert(sample.maxMoves===1&&sample.maxAnchorError<.045,JSON.stringify(sample));
  assert(sample.poseGap<=1&&sample.boundary?.arm<.95&&sample.boundary?.hip<.16&&sample.boundary?.weapon<1.15,JSON.stringify(sample));
  assert.deepEqual(sample.order,['look','advance','combat','prepareFrame','rig','update','applyThirdCamera']);
 }
 assert(continuity.impact.knockback<0&&Math.abs(continuity.impact.knockback-continuity.impact.follow)<.02&&continuity.impact.dip<-.002
   &&continuity.impact.moves===1&&Math.abs(continuity.impact.age-1/30)<.001,JSON.stringify(continuity.impact));
 console.log('COMBAT FRAME CONTINUITY '+JSON.stringify(continuity));

 const terrainCombat=await page.evaluate(()=>{
  const d=__dev,p=d.player,{wall,ledges}=d.fixtures;
  const face=wall.z+wall.depth/2,views=[];
  for(const third of [true,false]){
   d.reset();d.avatars.setThird(third,{persist:false});
   p.teleport(wall.x,face+1.5,Math.PI,0);
   window.stepLab(8);
   const start=p.pos.z,eye=d.camera.position.clone();
   d.playerHealth.receive({damage:38,origin:{x:p.pos.x,y:p.pos.y+.9,z:start+1.5}});
   window.stepLab(1);
   const hit={shift:p.pos.z-start,eye:d.camera.position.distanceTo(eye),dip:d.rig.thirdDip};
   let minCamera=d.camera.position.z,minPlayer=p.pos.z;
   for(let n=0;n<45;n++){
    window.stepLab(1);
    minCamera=Math.min(minCamera,d.camera.position.z);
    minPlayer=Math.min(minPlayer,p.pos.z);
   }
   views.push({third,hit,minCamera,minPlayer});
  }
  d.avatars.setThird(true,{persist:false});
  d.reset('encounter');
  const [warden,weaver]=d.opponents;
  for(let n=0;n<120;n++){
   warden.update(1/60,n/60,null);
   weaver.update(1/60,n/60,null);
  }
  const ledge=ledges.find(item=>item.id==='waist');
  const edge=ledge.z-ledge.depth/2;
  const low={x:ledge.x,y:0,z:edge-1.8},high={x:ledge.x,y:ledge.height,z:edge+.2};
  for(const enemy of d.opponents)enemy.actor.group.position.set(ledge.x,0,edge-1);
  const elevation={wardenLow:warden.attackReady(low),wardenHigh:warden.attackReady(high),weaverHigh:weaver.attackReady(high)};
  warden.actor.group.position.set(wall.x,0,face+1);
  const throughWall=warden.attackReady({x:wall.x,y:0,z:face-.4});
  d.reset();
  return {face,views,elevation,throughWall};
 });
 for(const view of terrainCombat.views){
  assert(view.hit.shift<0&&view.hit.eye>.001,JSON.stringify(view));
  assert(view.minPlayer>terrainCombat.face+.25&&view.minCamera>terrainCombat.face+.05,JSON.stringify(terrainCombat));
 }
 assert(terrainCombat.views[0].hit.dip<-.002,JSON.stringify(terrainCombat.views));
 assert.deepEqual(terrainCombat.elevation,{wardenLow:true,wardenHigh:false,weaverHigh:true});
 assert.equal(terrainCombat.throughWall,false);
 console.log('COMBAT TERRAIN AND WALL CAMERA '+JSON.stringify(terrainCombat));

 const airborne=await page.evaluate(()=>{
  const d=__dev,lab=d.avatars.gestureLab;
  const config={discipline:'physical',manaInjection:10,actions:[
   {action:'wand.bolt',share:60,repeat:1,speed:1,power:1},
   {action:'wand.nova',share:40,repeat:1,speed:1,power:1}]};
  function setup(){
   d.reset(true);lab.equipWeapon('wand');window.stepLab(50);
  }
  setup();
  d.input.jumpQueued=true;window.stepLab(5);
  const inAir=!d.player.onGround,result=d.skills.start(config);
  window.stepLab(13);
  const clip=lab.active,airborneAtClip=!d.player.onGround;
  window.stepLab(18);
  const cast=d.combatResolver.begin({sourceId:'motion-lab:person',damage:40});
  const p=d.player.pos;
  d.combatResolver.area(cast,{x:p.x,y:p.y+.85,z:p.z-.6},1.5);
  const remaining=d.player.stats.current('mana');
  setup();d.skills.start(config);window.stepLab(8);d.input.jumpQueued=true;window.stepLab(150);
  return {inAir,result,clip,airborneAtClip,remaining,throughJump:d.statReport()};

 });
 assert(airborne.inAir&&airborne.result.ok&&airborne.clip==='claude.combat.bolt'&&airborne.airborneAtClip,JSON.stringify(airborne));
 assert.equal(airborne.remaining,94,'Only the released bolt may consume MP');
 assert.deepEqual(airborne.throughJump.stages.map(s=>s.action),['wand.bolt','wand.nova']);
 assert.equal(airborne.throughJump.progress.state,'finished');
 const castMotion=await page.evaluate(()=>{
  const d=__dev,p=d.player,lab=d.avatars.gestureLab;
  const config={discipline:'physical',baseAction:'wand.nova',manaInjection:10,repeat:1,speed:1,power:1,energyDistribution:'even'};
  function run(heldInput){
   d.reset();lab.equipWeapon('wand');window.stepLab(50);
   d.input.keys.add('KeyW');window.stepLab(9);
   const runIn=Math.hypot(p.vel.x,p.vel.z);
   if(heldInput)d.input.keys.add('KeyA');
   else d.input.keys.clear();
   const result=d.skills.start(config),atStart=p.pos.clone(),heading=d.avatars.actor.group.quaternion.clone();
   const viewYaw=p.yaw,consumeLook=d.input.consumeLook;
   d.input.consumeLook=()=>{d.input.consumeLook=consumeLook;return {dx:.23,dy:0};};
   const path=[];
   let maxTurn=0,clippedFrames=0;
   while(d.combat.castLocked&&path.length<240){
    window.stepLab(1);
    if(lab.castActive)clippedFrames++;
    path.push([p.renderPos.x-atStart.x,p.renderPos.z-atStart.z]);
    maxTurn=Math.max(maxTurn,heading.angleTo(d.avatars.actor.group.quaternion));
   }
   const viewTurn=Math.abs(p.yaw-viewYaw),held=d.input.keys.has('KeyW')&&d.input.keys.has('KeyA');
   window.stepLab(12);d.input.keys.clear();
   return {result,runIn,path,maxTurn,clippedFrames,viewTurn,held,resumed:p.pos.distanceTo(atStart),
    resumedTurn:heading.angleTo(d.avatars.actor.group.quaternion),report:d.statReport()};
  }
  const idle=run(false),{path,...held}=run(true);
  return {...held,lockedFrames:path.length,idleFrames:idle.path.length,rootTravel:Math.max(...path.map(v=>Math.hypot(...v))),
   extraTravel:Math.max(...path.map(([x,z],i)=>{
    const [idleX,idleZ]=idle.path[Math.min(i,idle.path.length-1)];
    return Math.hypot(x-idleX,z-idleZ);
   }))};
 });
 assert(castMotion.result.ok&&castMotion.runIn>.5&&castMotion.clippedFrames>20&&castMotion.lockedFrames<240,JSON.stringify(castMotion));
 // Held movement shortens only the final recovery; it never adds travel while locked.
 assert(castMotion.lockedFrames<castMotion.idleFrames&&castMotion.lockedFrames>=castMotion.clippedFrames&&castMotion.rootTravel>.03&&castMotion.extraTravel<.005,JSON.stringify(castMotion));
 assert(castMotion.maxTurn<.015&&castMotion.viewTurn>.2,JSON.stringify(castMotion));
 assert(castMotion.held&&castMotion.resumed>.12&&castMotion.resumedTurn>.08,JSON.stringify(castMotion));
 assert.equal(castMotion.report.progress.state,'finished');
 await page.evaluate(()=>{
  const d=__dev;d.reset();d.player.swimming=true;d.input.attackQueued=true;
  d.player.advance=(()=>{const original=d.player.advance.bind(d.player);return (...args)=>{d.player.advance=original;};})();
  window.stepLab(1);
 });
 assert.equal(await page.evaluate(()=>!!(__dev.combat.swing||__dev.combat.castLocked)),false,'basic attack accepted while swimming');
 assert.equal(await page.evaluate(()=>__dev.player.stats.current('mana')),100,'swimming attack consumed mana');
 await page.evaluate(()=>{__dev.reset();window.stepLab(1);});
 const normalSave=await page.evaluate(()=>localStorage.getItem('sernbeld.save.v1'));
 assert.equal(await page.locator('#motionLabBlocks,#motionLabSkillSource,#statLabMana').count(),0);
 const settings=page.locator('#motionLabToggleSettings');
 if(await settings.getAttribute('aria-expanded')==='false')await settings.click();
 await page.locator('#motionLabEnemyCount').selectOption('4');
 await page.locator('#motionLabDifficulty').selectOption('hard');
 await page.locator('#motionLabEnemyHealth').fill('200');
 await combatButton.click();await step(1);
 const configured=await page.evaluate(()=>{const d=__dev;return {ids:d.opponents.map(e=>e.profile.id),hp:d.opponents.map(e=>e.stats.maximum('health')),power:d.opponents[0].profile.basePower,registered:d.labEntities.list({kind:'lab-opponent'}).length};});
 assert.equal(new Set(configured.ids).size,4);
 assert.deepEqual(configured.hp,[200,200,200,200]);assert.equal(configured.power,16*1.4);assert.equal(configured.registered,4);
 await settings.click();await page.locator('#motionLabEnemyCount').selectOption('2');await page.locator('#motionLabDifficulty').selectOption('normal');await page.locator('#motionLabEnemyHealth').fill('');
 await combatButton.click();await step(1);
 assert.deepEqual(await page.evaluate(()=>__dev.opponents.map(e=>e.stats.maximum('health'))),[78,62]);
 assert.equal(await page.evaluate(()=>__dev.labEntities.list({kind:'lab-opponent'}).length),2);
 await settings.click();
 await page.locator('[data-gesture-quick="wand"]').click();await step(40);
 await page.locator('[data-skill-fragment-id="wand.bloomcast"]').click();
 const castCombo=()=>page.evaluate(()=>__dev.skills.start({discipline:'physical',manaInjection:20,actions:[{action:'wand.bloomcast',share:95,repeat:1,speed:1,power:1},{action:'wand.bolt',share:5,repeat:1,speed:1,power:1}]}));
 await combatButton.click();await step(40);
 assert((await castCombo()).ok);await step(44);
 let snapshot=await read();
 assert.equal(snapshot.mp,80,JSON.stringify(snapshot));
 assert(snapshot.stages[0]?.targets===2,JSON.stringify(snapshot));
 await page.evaluate(()=>window.renderLab());
 await page.screenshot({path:'test-results/lab-encounter-splash.png'});

 // Consecutive hits still reduce HP while the stronger reaction progresses.
 const repeated=await page.evaluate(()=>{
  const d=__dev;
  d.reset('encounter');
  const enemy=d.opponents[0],resolver=d.combatResolver;
  const hit=damage=>{
   const {x,y,z}=enemy.actor.group.position;
   const cast=resolver.begin({sourceId:'player',damage});
   resolver.area(cast,{x,y:y+.85,z},.5);
  };
  hit(30);
  window.stepLab(12,1000/30);
  const hpBefore=enemy.combat.health(),reaction=enemy.reaction,age=reaction.age;
  hit(10);
  const hpAfter=enemy.combat.health(),continued=enemy.reaction===reaction&&enemy.reaction.age===age;
  hit(100);
  return {hpBefore,hpAfter,continued,age,defeated:enemy.combat.health()===0&&enemy.reaction.fatal};
 });
 assert.deepEqual({hpBefore:repeated.hpBefore,hpAfter:repeated.hpAfter,continued:repeated.continued,defeated:repeated.defeated},
  {hpBefore:48,hpAfter:38,continued:true,defeated:true});
 assert(repeated.age>0,JSON.stringify(repeated));
 console.log('PASS: follow-up damage during knockdown, reaction continuity and lethal override',JSON.stringify(repeated));

 const playerIntegration=await page.evaluate(()=>{
  const d=__dev,{player,combat,input}=d,lab=d.avatars.gestureLab,step=window.stepLab;
  const tapAttack=()=>document.getElementById('atk').dispatchEvent(
   new PointerEvent('pointerdown',{pointerType:'touch',pointerId:16,button:0,bubbles:true,cancelable:true}));
  d.reset(true);lab.equipWeapon('sword');step(45);
  input.dodgeQueued=performance.now();step(2);
  tapAttack();step(2);
  const dodgeOwnsMotion=!!player.dodge&&!combat.castLocked;
  step(25);tapAttack();step(2);
  const resumed=lab.active==='claude.combat.slash'&&!player.dodge;
  for(let i=0;i<80&&!d.trainingTarget.state.hits;i++)step(1);
  const impactTime=lab.castFrame?.elapsed;

  d.reset('encounter');step(2);
  const hit=damage=>{
   const p=player.pos,cast=d.combatResolver.begin({sourceId:d.opponents[0].profile.id,damage});
   d.combatResolver.area(cast,{x:p.x,y:p.y+.8,z:p.z},1);
  };
  hit(42);step(10);
  const reaction=combat.reaction,age=reaction.age;
  hit(8);step(1);
  const continued=combat.reaction===reaction&&reaction.age>age&&combat.hp===50;
  hit(100);
  const lethal=combat.downed&&combat.reaction?.fatal;

  d.reset(true);lab.equipWeapon('bow');
  const target=d.trainingTarget;
  player.teleport(target.state.x,target.state.z+9,0,-.4);step(45);
  tapAttack();
  let arrow;
  for(let i=0;i<90&&!arrow;i++){step(1);arrow=d.scene.getObjectByName('gesture-released-arrow');}
  const before=arrow?.position.clone();
  lab.equipWeapon('sword');player.yaw+=Math.PI;step(1);
  const flight=arrow?.parent&&arrow.position.z<before.z&&Math.abs(arrow.position.x-before.x)<.1;
  step(70);
  return {dodgeOwnsMotion,resumed,impactTime,continued,lethal,flight:!!flight,
   hits:target.state.hits,hit:target.hit?.skillId,cleared:!d.scene.getObjectByName('gesture-released-arrow')};
 });
 const {impactTime,...integration}=playerIntegration;
 assert(impactTime>=.2&&impactTime<=.22,JSON.stringify(playerIntegration));
 assert.deepEqual(integration,{dodgeOwnsMotion:true,resumed:true,continued:true,lethal:true,
  flight:true,hits:1,hit:'bow.shot',cleared:true});
 console.log('PASS: touch attack respects dodge, damage preserves player knockdown, released arrow survives aim and equipment changes');

 // Easy retains the original walk-escape contract and fixed ground cue.
 await page.evaluate(()=>{const el=document.getElementById('motionLabDifficulty');el.value='easy';el.onchange();});
 const escape=await page.evaluate(()=>{
  const d=__dev;
  d.reset('encounter');d.opponents[0].leave();
  const enemy=d.opponents[1],getCue=()=>d.scene.getObjectByName('combat-ground-windup');
  for(let n=0;n<300&&!getCue()?.visible;n++)window.stepLab(1);
  const cue=getCue(),start=d.player.pos.clone(),center=cue.position.clone(),radius=cue.scale.x,heading=enemy.actor.group.quaternion.clone();
  const lead=enemy.phase,enemyStart=enemy.actor.group.position.clone(),firstOpacity=cue.material.opacity;
  d.input.keys.add('KeyS');
  let frames=0,drift=0,turn=0,peakOpacity=firstOpacity;
  while(cue.visible&&frames<120){
   window.stepLab(1);frames++;
   drift=Math.max(drift,cue.position.distanceTo(center));
   peakOpacity=Math.max(peakOpacity,cue.material.opacity);
   turn=Math.max(turn,heading.angleTo(enemy.actor.group.quaternion));
  }
  d.input.keys.clear();
  while(enemy.phase==='release')window.stepLab(1);
  return {radius,lead,frames,drift,turn,phase:enemy.phase,hp:d.playerHealth.health(),startDistance:start.distanceTo(center),
   escaped:d.player.pos.distanceTo(center),enemyTravel:enemy.actor.group.position.distanceTo(enemyStart),y:center.y,
   firstOpacity,peakOpacity,warningLit:cue.visible};
 });
 assert(escape.lead==='windup'&&escape.startDistance<.15&&escape.y<.06,JSON.stringify(escape));
 assert(escape.frames>42&&escape.frames<120&&escape.drift<1e-6&&escape.turn<1e-5&&escape.enemyTravel<1e-5,JSON.stringify(escape));
 assert(escape.escaped>escape.radius+.28&&escape.hp===100&&escape.phase==='recovery',JSON.stringify(escape));
 assert(escape.peakOpacity>escape.firstOpacity+.15&&!escape.warningLit,JSON.stringify(escape));
 // On normal, compare the same committed cue under walk and sprint input.
 const pressure=await page.evaluate(()=>{
  const d=__dev,el=document.getElementById('motionLabDifficulty');
  el.value='normal';el.onchange();
  function attempt(sprint){
   d.reset('encounter');d.opponents[0].leave();
   const cue=()=>d.scene.getObjectByName('combat-ground-windup');
   for(let n=0;n<360&&!cue()?.visible;n++)window.stepLab(1);
   const ring=cue(),visible=!!ring?.visible;
   if(!visible)return {visible};
   const start=d.player.pos.clone(),center=ring.position.clone(),radius=ring.scale.x;
   d.input.keys.add('KeyS');if(sprint)d.input.keys.add('ShiftLeft');
   let frames=0;while(ring.visible&&frames<120){window.stepLab(1);frames++;}
   d.input.keys.clear();
   return {visible,frames,hp:d.playerHealth.health(),distance:d.player.pos.distanceTo(center),radius,startDistance:start.distanceTo(center)};
  }
  return {walk:attempt(false),sprint:attempt(true)};
 });
 assert(pressure.walk.visible&&pressure.sprint.visible&&pressure.walk.startDistance<.15&&pressure.sprint.startDistance<.15,JSON.stringify(pressure));
 assert(pressure.walk.hp<100&&pressure.sprint.hp===100&&pressure.sprint.distance>pressure.sprint.radius,JSON.stringify(pressure));
 assert(pressure.walk.frames<escape.frames,JSON.stringify({pressure,escape}));
 // Leave the distinct opponents enough time to telegraph and land their own skills.
 await combatButton.click();await step(1);
 await page.evaluate(()=>window.__dev.player.teleport(11,7.8,-Math.PI/2,0));
 let seen=new Set(),playerClips=new Set(),lost=false,peak=0;
 for(let i=0;i<24;i++){
  for(let frame=0;frame<30;frame+=5){await step(5);snapshot=await read();peak=Math.max(peak,snapshot.opponents.filter(e=>e.casting).length);}
  for(const e of snapshot.opponents)if(e.casting)seen.add(e.casting);
  if(snapshot.reaction)playerClips.add(snapshot.reaction);
  if(snapshot.hp===0){lost=true;break;}
 }
 assert(peak>=1&&peak<=2,'Normal encounter exceeded its threat budget');
 assert(seen.has('지반 파쇄')&&seen.has('잔뢰 낙인'),JSON.stringify([...seen]));
 assert(playerClips.size>0&&lost,JSON.stringify({snapshot,playerClips:[...playerClips]}));
 await step(120);
 assert.equal((await read()).hp,0,'Defeat must persist until the arena is restarted');
 assert((await status.textContent()).includes('패배'));

 await boot();
 assert.equal(await page.locator('#motionLabBlocks,#motionLabSkillSource').count(),0);
 await page.locator('[data-gesture-quick="wand"]').click();await step(40);
 await page.locator('[data-skill-fragment-id="wand.bloomcast"]').click();
 await combatButton.click();await step(40);
 await page.evaluate(()=>{for(const e of __dev.opponents)e.stats.applyHealth(5-e.combat.health());});
 assert((await castCombo()).ok);await step(60);
 assert((await status.textContent()).includes('승리'),JSON.stringify(await read()));
 const ashStarted=await page.evaluate(()=>{
  const d=__dev;
  for(let i=0;i<125;i++){
   window.stepLab(1);
   if(d.scene.getObjectByName('combat-defeat-ash'))return true;
  }
  return false;
 });
 assert(ashStarted,'Defeated opponents did not turn to ash');
 assert((await read()).opponents.every(e=>e.hp===0&&e.reaction?.includes('.blast.')&&e.age===1.5));
 const defeated=await page.evaluate(()=>__dev.opponents.map(({actor,reaction})=>({settled:reaction.settled,...window.measureDefeat(actor)})));
 for(const pose of defeated){assert(pose.settled);onFloor(pose);}
 await step(20);
 await page.evaluate(()=>{
  const d=window.__dev,p=d.opponents[1].actor.B.pelvis.getWorldPosition(d.player.pos.clone());
  d.camera.position.set(p.x+3.1,p.y+2.4,p.z-1.7);d.camera.lookAt(p);document.getElementById('motionLabPreviews').hidden=true;window.renderLab();
 });
 await page.screenshot({path:'test-results/lab-defeat-opponent.png'});
 await step(72);
 const loot=await page.evaluate(()=>{
  const d=__dev,group=d.scene.getObjectByName('combat-loot'),model=group.children[0];
  const result={bodiesGone:d.opponents.every(e=>!e.actor.group.visible),count:group.children.length,
   ashCleared:!d.scene.getObjectByName('combat-defeat-ash')};
  if(model){d.player.teleport(model.position.x,model.position.z+.6,0,-.4);window.stepLab(2);}
  return result;
 });
 assert.deepEqual(loot,{bodiesGone:true,count:2,ashCleared:true});
 await page.locator('#prompt').tap();
 await step(2);
 assert.equal(await page.evaluate(()=>__dev.scene.getObjectByName('combat-loot').children.length),1);
 assert.match(await page.locator('.toast-item').first().textContent(),/맑은 결정.*×1/);
 await combatButton.click();await step(2);
 assert.equal(await page.evaluate(()=>__dev.scene.getObjectByName('combat-loot').children.length),0);
 console.log('PASS: defeated opponents dissolve into ash and leave one collectible record each');
 console.log('PASS: pursuit across old boundary, eased facing, animated idle, disengagement and return, shared cast slot, airborne player landing and skinned ground clearance',JSON.stringify({movement,playerDefeat,defeated}));

 assert.equal(await page.evaluate(()=>localStorage.getItem('sernbeld.save.v1')),normalSave,'Lab altered the normal world save');
 assert.deepEqual(errors,[]);
 console.log('PASS: mixed four-stage combo through light and heavy hits, blast interruption, independent cast/recovery movement, no cast overlay, configurable enemy roster, keyboard/mobile casting');
}finally{await browser?.close();server.kill();}

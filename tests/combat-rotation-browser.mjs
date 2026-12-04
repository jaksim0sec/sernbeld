import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import {completeCharacterCreation} from './character-start.mjs';

const root=process.env.SERNBELD_ROTATION_ROOT??process.cwd();
const results=resolve(process.env.SERNBELD_ROTATION_RESULTS??'test-results/combat-rotation');
const port=process.env.SERNBELD_ROTATION_PORT??'8812';
const base='http://127.0.0.1:'+port+'/';
const server=spawn('python3',['-m','http.server',port,'--bind','127.0.0.1','--directory',root],{stdio:'ignore'});
const cases=[20,30,60,120].flatMap(hz=>[45,90,135,180].map(angle=>({hz,angle})));
const angularDistance=(a,b)=>2*Math.acos(Math.min(1,Math.abs(a.reduce((sum,x,i)=>sum+x*b[i],0))));
cases.push({hz:60,angle:90,wall:true});
const recordPreview=process.env.SERNBELD_ROTATION_RECORD==='1';
const replayCases=process.env.SERNBELD_ROTATION_PREVIEW_ONLY==='1'?cases.filter(c=>c.hz===30&&c.angle===180):cases;
let browser;
try{
 for(let i=0;i<100;i++){
  try{if((await fetch(base)).ok)break;}catch{}
  await new Promise(r=>setTimeout(r,50));
 }
 browser=await chromium.launch({executablePath:process.env.SERNBELD_CHROMIUM,headless:true,args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 mkdirSync(results,{recursive:true});
 const failures=[];
 const runtimes=process.env.SERNBELD_ROTATION_WORLD_ONLY==='1'?[false]:[true,false];
 for(const lab of runtimes){
  const viewport=recordPreview&&!lab?{width:640,height:480}:{width:800,height:600};
  const page=await browser.newPage({viewport,serviceWorkers:'block'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+(lab?'?motionLab=1':''),{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>Boolean(window.__dev?.avatars),{},{timeout:180000});
  if(!lab){
   await completeCharacterCreation(page);
   for(let i=0;i<6&&await page.locator('#intro').isVisible();i++)await page.locator('#intro').click();
  }
  await page.evaluate(async ({lab,recordPreview})=>{
   const d=window.__dev,p=d.player,a=d.avatars;
   d.renderer.setAnimationLoop(null);
   await a.loadAuthored();
   a.setThird(true,{persist:false});
   window.renderRotationTest=d.renderer.render.bind(d.renderer);
   d.renderer.render=()=>{};
   window.rotationClock=performance.now();
   d.frame(window.rotationClock);
   if(lab)a.gestureLab.equipWeapon('sword');
   else {
    if(recordPreview)d.graphics.set('low',false);
    d.Save.data.mastery.physicalControl=3;
    if(!d.inventory.count('training_sword'))d.inventory.add('training_sword',1);
    d.combat.equip('training_sword','right');
   }
   const clear=lab?[0,0]:Object.values(d.region.places).filter(v=>Array.isArray(v)&&v.length>=2)
    .map(([x,z])=>[x+8,z+8]).find(([x,z])=>{const y=d.groundAt(x,z,400);return y>2&&!d.collidersAt(x,z,5).some(o=>o.top>y+.15&&o.bot<y+2.5);});
   if(!clear)throw Error('No clear combat fixture');
   p.teleport(...clear,0,0);window.rotationFixture=clear;
   if(!lab){
    const {surfacePolicy}=await import('../src/core/world-placement.js');
    const [x,z]=clear,y=p.pos.y;
    // Use a real blocking wall in the active world. The old Kael coordinates
    // can now land on a climbable rock and test traversal instead of combat.
    d.placements.mount([{id:'combat-rotation-wall',physics:'solid',shape:{type:'box',size:[.5,4,8]},
     transform:{position:[x-6,y+1.5,z+2],rotation:[0,0,0],scale:[1,1,1]},
     policy:surfacePolicy({support:false})}]);
    window.rotationWallFixture=[x-4.7,z+2];
   }
  },{lab,recordPreview});
  const traces=[];
  for(const scenario of replayCases){
   const trace=await page.evaluate(async ({hz,angle,lab,wall,record})=>{
    const d=window.__dev,p=d.player,a=d.avatars,g=a.gestureLab,c=d.combat,actor=a.actor;
    const rows=[],contacts=[],frames=[];
    const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
    const world=obj=>obj.getWorldQuaternion(obj.quaternion.clone());
    const direction=q=>Math.atan2(2*(q.w*q.y+q.x*q.z),1-2*(q.y*q.y+q.x*q.x));
    const resolver=c.resolver;
    let commitment=0,rootWrites=0;
    const rootQ=actor.group.quaternion,rootChange=rootQ._onChangeCallback;
    rootQ._onChangeCallback=function(){rootWrites++;return rootChange.call(this);};
    const originalArea=resolver.area,originalBegin=resolver.begin;
    resolver.begin=function(options){
     const cast=originalBegin.call(this,options);
     if(cast&&options.sourceId==='player'&&options.receipt)commitment++;
     return cast;
    };
    resolver.area=function(cast,origin,radius,options){
     if(options?.forward){
      const yaw=Math.atan2(options.forward.x,options.forward.z);
      contacts.push({stage:cast.stageId,frame:rows.length,heading:yaw,rootYaw:direction(world(actor.group)),error:Math.abs(wrap(yaw-direction(world(actor.group))))});
     }
     return originalArea.apply(this,arguments);
    };
    function step(ms=1000/hz){rootWrites=0;d.frame(window.rotationClock+=ms);}
    function sample(dt,input){
     const q=world(actor.group),old=rows.at(-1),previous=old&&q.clone().fromArray(old.root);
     const distance=previous?q.angleTo(previous):0;
     const turnDt=Math.min(dt,.05);
     const yawStep=old?wrap(direction(q)-old.rootYaw):0;
     const omegaYaw=yawStep/dt,turnOmega=yawStep/turnDt;
     const weapon=lab?g.weaponObject:a.handWeapons.right;
     const heading=g.castYaw??(c.swing?.aimYaw==null?null:c.swing.aimYaw+Math.PI);
     rows.push({dt,turnDt,input:{event:input,yaw:p.yaw,pitch:p.pitch,keys:[...d.input.keys]},root:q.toArray(),
      rootYaw:direction(q),yawStep,distance,omega:distance/dt,omegaYaw,turnOmega,
      turnAlpha:old?(turnOmega-old.turnOmega)/((turnDt+old.turnDt)/2):0,
      alphaYaw:old?(omegaYaw-old.omegaYaw)/((dt+old.dt)/2):0,camera:world(d.camera).toArray(),writes:rootWrites,commitment,
      heading,pelvis:world(actor.B.pelvis).toArray(),torso:world(actor.B.ribcage).toArray(),weapon:weapon?world(weapon).toArray():null,
      animation:g.active??(c.swing?'legacy':actor._schoolyardMotion?.active??null),phase:g.castFrame?.phase??(g.recovering?'recovery':g.active?'cast':null),
      authority:a.rotationAuthority??(c.reaction?'reaction':g.active?'authored':c.swing?'legacy':a.mode),view:a.mode,visible:actor.group.visible});
     if(record&&(lab||frames.length<76)){
      window.renderRotationTest(d.scene,d.camera);
      frames.push(d.renderer.domElement.toDataURL('image/jpeg',.82).split(',')[1]);
     }
    }
    try{
     if(lab)d.reset();
     c.reaction=c.swing=null;c.queued=false;
     a.setThird(true,{persist:false});p.stats.reset();
     const place=wall?(lab?[d.fixtures.wall.x,d.fixtures.wall.z+d.fixtures.wall.depth/2+1.1]:window.rotationWallFixture):window.rotationFixture;
     p.teleport(...place,0,-.18);d.rig.reset(p);
     d.input.keys.clear();d.input.lookX=d.input.lookY=0;
     for(let i=0;i<55;i++)step(1000/60);
     if(record){
      document.querySelector('#hud')?.style.setProperty('visibility','hidden');
      const panel=document.querySelector('#motionLabPreviews');if(panel)panel.style.visibility='hidden';
     }
     const turn=angle*Math.PI/180;
     // Orbit independently while standing, then start the cast from the
     // stationary rendered heading. Keep keyboard input held through recovery.
     d.input.lookX=-turn;
     for(let i=0;i<12&&Math.abs(d.input.lookX)>1e-6;i++)step();
     sample(1/hz,'run-in');
     const actions=[{action:'sword.slash',share:25,repeat:1,speed:1.25,power:1},
      {action:'sword.backhand',share:75,repeat:3,speed:1.25,power:1}];
     const result=d.skills.start({discipline:'physical',manaInjection:0,actions});
     if(!result.ok)throw Error(JSON.stringify(result));
     let stage=0,stalledBoundary=false;
     if(!wall){d.input.keys.add('KeyW');d.input.keys.add('KeyD');}
     for(let i=0;i<hz*5&&(c.castLocked||i<1);i++){
      const stalled=i===4||stage===2&&!g.castActive&&!stalledBoundary;
      if(stalled&&i!==4)stalledBoundary=true;
      const ms=stalled?94:1000/hz;
      step(ms);sample(ms/1000,[...d.input.keys].join(','));
      if(g.castActive&&commitment>stage){
       stage=commitment;
       if(stage<=3)d.input.lookX=wrap(p.yaw-(turn+(stage%2?Math.PI-.08:.12)));
      }
     }
     for(let i=0;i<Math.ceil(hz*.5);i++){
      d.input.keys.add('KeyW');
      d.input.keys.add('KeyD');
      step();sample(1/hz,'W+D');
     }
     const comboFinished=!c.castLocked;
     d.input.keys.clear();
     const movementStart=p.pos.clone();
     for(let i=0;i<Math.ceil(hz*.14);i++){d.input.keys.add('KeyW');step();sample(1/hz,'recovery immediately to W');}
     const resumed=p.pos.distanceTo(movementStart);
     d.input.keys.clear();
     for(const [reaction,x,z] of [['hit',-1,1],['heavy',1,1],['blast',1,-1]]){
      p.yaw=wrap(p.yaw+1.4);p.faceToward(p.yaw);
      c.react({reaction,origin:{x:p.pos.x+x,y:p.pos.y+.9,z:p.pos.z+z}},'trace');
      for(let i=0;i<Math.ceil(hz*2.15);i++){
       if(i===2)d.input.keys.add('KeyW');
       step();sample(1/hz,reaction+'+W');
      }
      d.input.keys.clear();
     }
     if(!wall&&hz===60&&angle===180){
      // Cross the seam both ways in idle and toggle the real presentation
      // modes during a turn whose camera and body are facing different ways.
      for(const offset of [Math.PI-.06,-Math.PI+.06,Math.PI-.06,-Math.PI+.06]){
       p.faceToward(offset);p.yaw=offset;
       step();sample(1/hz,'cross ±π');
      }
      p.yaw=wrap(p.yaw+2.6);
      for(const third of [false,true]){
       a.setThird(third,{persist:false});
       for(let i=0;i<Math.ceil(hz*.24);i++){step();sample(1/hz,third?'to third person':'to first person');}
      }
     }
     return {rows,contacts,frames,finished:comboFinished,resumed};
    }finally{rootQ._onChangeCallback=rootChange;resolver.area=originalArea;resolver.begin=originalBegin;d.input.keys.clear();}
   },{...scenario,lab,record:recordPreview&&scenario.hz===30&&scenario.angle===180});
   const id=(lab?'lab':'world')+'-'+scenario.hz+'hz-'+scenario.angle+(scenario.wall?'-wall':'');
   const {frames,...traceData}=trace;
   writeFileSync(resolve(results,id+'.json'),JSON.stringify(traceData));
   if(frames.length){
    const dir=resolve(results,id);mkdirSync(dir,{recursive:true});
    frames.forEach((frame,i)=>writeFileSync(resolve(dir,String(i).padStart(4,'0')+'.jpg'),Buffer.from(frame,'base64')));
   }
   traces.push({id,...traceData});
   console.log(id+' '+JSON.stringify({maxFrame:Math.max(...trace.rows.map(r=>r.distance))*180/Math.PI,
    maxVelocity:Math.max(...trace.rows.map(r=>r.omega)),maxAcceleration:Math.max(...trace.rows.map(r=>Math.abs(r.turnAlpha))),
    contacts:trace.contacts.length,contactError:Math.max(0,...trace.contacts.map(r=>r.error))*180/Math.PI}));
  }
  for(const {id,finished,rows,contacts,resumed} of traces){
   if(!finished||new Set(contacts.map(c=>c.stage)).size!==4)failures.push(id+': combo did not complete all four contacts');
   if(rows.some(r=>Math.abs(r.yawStep)>3*Math.PI*r.turnDt+.001||r.distance>Math.hypot(3*Math.PI,2*Math.PI,2*Math.PI)*r.turnDt+.001))
    failures.push(id+': rendered root exceeded the angular speed limit');
   if(rows.some(r=>Math.abs(r.turnAlpha)>76))failures.push(id+': rendered yaw exceeded the acceleration limit');
   if(rows.some(r=>r.authority==='traversal'))failures.push(id+': fixture entered traversal instead of staying in combat locomotion');
   if(rows.some(r=>r.writes!==1))failures.push(id+': more than one root write in a frame');
   if(!id.endsWith('-wall')&&resumed<.02)failures.push(id+': held movement failed to resume');
   const headings=Map.groupBy(rows.filter(r=>r.heading!=null),r=>r.commitment);
   if([...headings.values()].some(stage=>stage.some(r=>Math.abs(r.heading-stage[0].heading)>1e-8)))
    failures.push(id+': an already committed action re-aimed mid-stage');
   if(contacts.some(r=>r.error>Math.PI/180))failures.push(id+': rendered root disagreed with committed melee geometry');
   const heading=rows[1].heading/2;
   const openingAngle=angularDistance(rows[0].root,[0,Math.sin(heading),0,Math.cos(heading)]);
   const intendedAngle=Number(id.split('-')[2])*Math.PI/180;
   if(Math.abs(openingAngle-intendedAngle)>.01)failures.push(id+': opening aim fixture missed its intended angle');
   const boundary=[];
   for(let i=1;i<rows.length;i++){
    const prior=rows[i-1],row=rows[i];
    if(prior.commitment===row.commitment)continue;
    boundary.push({pelvis:angularDistance(prior.pelvis,row.pelvis),torso:angularDistance(prior.torso,row.torso),
     weapon:angularDistance(prior.weapon,row.weapon),root:row.distance,dt:row.turnDt});
   }
   // Cut frames can whip the blade. At a stage handoff the first cubic
   // blend sample has a much smaller, frame-scaled envelope.
   if(boundary.some(b=>Math.max(b.pelvis,b.torso)>b.root+1.4*b.dt||
      b.weapon>Math.min(44,1+20500*b.dt*b.dt)*Math.PI/180))
    failures.push(id+': local pose stepped too far at an action boundary');
  }
  const targetLoss=await page.evaluate(lab=>{
   const d=__dev,p=d.player,a=d.avatars,c=d.combat,rig=a.actor.group,registry=lab?d.labEntities:d.entities;
   const resolver=c.resolver,oldArea=resolver.area,oldSegment=resolver.segment;
   const directions=[],jutters=[];
   let alive=true,defeatedAt=null,viewChanges=0;
   const targetId='rotation-test:temporary-opponent';
   if(lab)d.reset();
   c.reaction=c.swing=null;c.queued=false;p.stats.reset();
   a.setThird(true,{persist:false});p.teleport(...window.rotationFixture,0,0);
   const step=()=>d.frame(window.rotationClock+=1000/60);
   for(let i=0;i<45;i++)step();
   const {x,y,z}=p.pos;
   registry.register({id:targetId,kind:'rotation-test-fixture',region:registry.get('player').region,ref:{},
    capabilities:{combat:{team:'rotation-test-fixture',max:1,health:()=>alive?1:0,alive:()=>alive,
     body:()=>({x:x+.25,y,z:z-1.15,radius:.28,height:1.65}),
     receive(hit){defeatedAt=hit.stageId;alive=false;registry.remove(targetId);return true;}}}});
   resolver.area=function(cast,origin,radius,options){
    if(options?.forward&&!directions.some(s=>s.stage===cast.stageId)){
     directions.push({stage:cast.stageId,heading:Math.atan2(options.forward.x,options.forward.z),method:'area'});
    }
    return oldArea.apply(this,arguments);
   };
   resolver.segment=function(cast,from,to){
    if(cast.skillId==='custom.thrust')directions.push({stage:cast.stageId,heading:Math.atan2(to.x-from.x,to.z-from.z),method:'segment'});
    return oldSegment.apply(this,arguments);
   };
   try{
    const actions=['sword.slash','thrust','sword.backhand'].map((action,i)=>({action,share:[50,0,50][i],repeat:1,speed:1,power:1}));
    const accepted=d.skills.start({discipline:'physical',manaInjection:0,actions}).ok;
    let last=rig.getWorldQuaternion(rig.quaternion.clone());
    for(let i=0;i<240&&c.castLocked;i++){
     if(i===7||i===17){a.setThird(i===17,{persist:false});viewChanges++;}
     step();
     const q=rig.getWorldQuaternion(last.clone());
     jutters.push(q.angleTo(last));last=q;
    }
    return {accepted,alive,defeatedAt,directions,viewChanges,maxStep:Math.max(0,...jutters),finished:!c.castLocked};
   }finally{registry.remove(targetId);resolver.area=oldArea;resolver.segment=oldSegment;}
  },lab);
  writeFileSync(resolve(results,(lab?'lab':'world')+'-target-loss.json'),JSON.stringify(targetLoss));
  console.log((lab?'lab':'world')+' target loss and view handoff '+JSON.stringify(targetLoss));
  const {accepted,alive,defeatedAt,directions,maxStep,finished,viewChanges}=targetLoss;
  if(!accepted||alive||defeatedAt!==0||!finished||viewChanges!==2||directions.length!==3)
   failures.push((lab?'lab':'world')+': target loss or mixed-stage fixture failed');
  else if(Math.abs(directions[0].heading-Math.PI)<.1||directions.some(d=>Math.abs(d.heading-directions[0].heading)>.01))
   failures.push((lab?'lab':'world')+': subsequent stages lost their committed direction on defeat');
  if(maxStep>.25)failures.push((lab?'lab':'world')+': view handoff snapped the root');
  assert.deepEqual(errors,[]);
  await page.close();
 }
 assert.deepEqual(failures,[],'Rendered rotation regression');
 console.log('PASS browser: rendered player rotation and melee contact, motion lab and current world');
}finally{await browser?.close();server.kill();}

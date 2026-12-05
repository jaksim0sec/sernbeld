import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {completeCharacterCreation} from './character-start.mjs';

const port=Number(process.env.SERNELD_PORT??8897),url='http://127.0.0.1:'+port+'/',output=process.env.SERNELD_CAPTURE_DIR;
const storageKey='sernbeld.save.v1';
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<100;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(resolve=>setTimeout(resolve,60));}
 browser=await chromium.launch({headless:true,executablePath:process.env.SERNELD_CHROMIUM,
  args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:960,height:540},isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',m=>{if(m.type()==='error'&&/THREE.WebGLProgram|Shader Error/.test(m.text()))errors.push(m.text());});
 await page.goto(url);
 await page.waitForFunction(()=>!!window.__dev?.serneld,undefined,{timeout:120000});
 await completeCharacterCreation(page);
 for(let i=0;i<6&&await page.locator('#intro').isVisible();i++)await page.locator('#intro').tap();
 await page.locator('#intro').waitFor({state:'hidden'});
 if(output)await mkdir(output,{recursive:true});
 const start=await page.evaluate(async()=>{
  const d=__dev;d.renderer.setAnimationLoop(null);d.graphics.set('low');
  document.getElementById('toast').classList.remove('show');
  window.serneldFixture={
   d,unit:id=>d.serneld.units.get('serneld:'+id),r:d.combat.resolver,
   move(x,z,yaw=0){d.player.teleport(x,z,yaw,0,12);},
   run(seconds,dt=1/30,engaged=true){
    const pos=d.player.pos;
    for(let t=0;t<seconds;t+=dt){d.serneld.update(dt,t,engaged?{id:'player',x:pos.x,y:pos.y,z:pos.z}:null);d.combat.update(dt);}
   },
   hit(id,power=250,flank=false){
    const a=this.unit(id),b=a.combat.body(),c=this.r.begin({sourceId:'player',damage:power});
    const yaw=a.actor.group.rotation.y+(flank?Math.PI:0),x=Math.sin(yaw)*.75,z=Math.cos(yaw)*.75;
    return this.r.segment(c,{x:b.x+x,y:b.y+.65,z:b.z+z},{x:b.x-x,y:b.y+.65,z:b.z-z},.01)?.hit??null;
   },
   interact(x,z,pattern){
    this.move(x,z);d.explore.update();
    const c=d.explore.candidate;if(!c||!pattern.test(c.label))return {label:c?.label??null,pos:d.player.pos.toArray()};
    d.explore.interact();return true;
   },
   frame(){d.frame(performance.now()+100);}
  };
  const f=window.serneldFixture;
  d.clock.hour=13;d.clock.apply();f.move(12,-30);f.run(.15);
  const dormant=f.unit('scout-a').mode;
  f.move(11,-32.2,0);f.run(.13);const waking=f.unit('scout-a').mode;
  d.clock.hour=20;d.clock.apply();f.move(11,-33.65);
  const hp=d.combat.hp,events=[];
  const off=d.events.on('combat.hit',event=>events.push(event));
  f.run(2.35);off();
  const scoutHit=events.some(e=>e.sourceId==='serneld:scout-a'&&e.targetId==='player');
  f.move(13,-29.8);f.frame();
  const assets=await Promise.all(d.entities.list({kind:'skeleton'}).map(async e=>{
   const a=[...d.serneld.units.values()].find(a=>a.profile.id===e.id);
   const ready=await a.equipment.userData.assetReady;
   let bones=0,convertedBones=0,parts=0,convertedParts=0;
   a.actor.group.traverse(o=>{if(o.isMesh&&o.material?.name==='Bone vertex color'){
    bones++;if(o.material.userData.worldAssetMaterial)convertedBones++;
   }});
   a.equipment.traverse(o=>{if(o.isMesh&&o!==a.equipment){
    for(const m of [o.material].flat()){parts++;if(m.userData.worldAssetMaterial)convertedParts++;}
   }});
   return [e.id,ready,a.combat.body().y,bones,convertedBones,parts,convertedParts];
  }));
  const scout=f.unit('scout-a'),startZ=scout.combat.body().z;
  f.move(0,4);d.clock.hour=22;f.run(2.8);
  const marched=scout.combat.body().z>startZ+1;
  d.clock.hour=20;
  f.move(13,-29.8);f.frame();
  return {dormant,waking,damage:hp-d.combat.hp,scoutHit,marched,assets,units:d.serneld.units.size};
 });
 assert.equal(start.dormant,'dormant');assert.equal(start.waking,'rising');
 assert(start.scoutHit&&start.damage>0&&start.marched,JSON.stringify(start));
 assert.equal(start.units,3);
 assert(start.assets.every(([,ready,y,b,c,p,q])=>ready&&Math.abs(y-12)<.025&&b>0&&b===c&&p>0&&p===q),JSON.stringify(start.assets));
 if(output)await page.screenshot({path:output+'/field.png'});
 console.log('PASS live field ambush, night patrol and reference weapon loads',JSON.stringify(start));

 const trials=await page.evaluate(async()=>{
  const f=window.serneldFixture,{d}=f;
  d.player.stats.reset();
  // Focus the front scout and play a real player spell using a registered item.
  const victim=f.unit('scout-a'),owner='creature:'+victim.profile.id;
  victim.start();f.move(11,-32.4,0);
  const weapon=d.inventory.equipped('right',owner),before=victim.combat.body();
  f.hit('scout-a');f.run(2.65);
  const dead=!victim.combat.alive();
  const bodyGone=!victim.actor.group.visible;
  const ashes=d.scene.getObjectByName('combat-defeat-ash')!==undefined;
  const droppedBones=d.inventory.nearbyDrops(d.region.id,victim.combat.body(),1.8)
   .filter(drop=>drop.definitionId==='serneld_bone').map(drop=>drop.quantity);
  const loose=d.inventory.nearbyDrops(d.region.id,before,2).find(drop=>drop.recordId===weapon.id);
  const unarmed=loose&&victim.equipmentId===null&&!d.inventory.equipped('right',owner);
  const b=victim.combat.body();
  f.move(b.x,b.z+2.0);
  for(const side of ['left','right']){const e=d.inventory.equipped(side);if(e)d.combat.unequip(e.definitionId);}
  const book='skeleton_king_open_grimoire';
  d.inventory.add(book,1);const equip=d.inventory.equipDefinition(book,'right');
  await d.skills.loadAuthored();
  let elapsed=performance.now();
  for(let i=0;i<5;i++)d.frame(elapsed+=32);
  const result=d.skills.start({discipline:'physical',manaInjection:10,
   actions:[{action:'wand.reassemble',share:100,repeat:1,speed:1,power:1,manaNature:'circulation'}]});
  const events=[];
  const off1=d.events.on('combat.reanimate',event=>events.push(event));
  const off2=d.events.on('combat.hit',event=>events.push(event));
  for(let i=0;i<150;i++){const dt=1/30;d.combat.update(dt);d.avatars.update(dt,i*dt,d.combat);}
  const raised=victim.combat.team;
  // Let the unarmed ally recover the same sword record before testing offense.
  victim.actor.group.position.set(loose.point.x+.6,loose.point.y,loose.point.z);
  f.move(13,-20);f.run(1.25);
  const rearmed=d.inventory.equipped('right',owner)?.id===weapon.id&&victim.equipmentId===weapon.definitionId;
  const opponent=f.unit('scout-b');opponent.start();
  opponent.actor.group.position.set(14,12,-34);
  victim.actor.group.position.set(14,12,-35.2);
  f.unit('scout-c').actor.group.position.set(19,12,-44);
  f.move(14,-26);
  const trace=[];
  for(let i=0;i<5;i++){
   f.run(1);
   trace.push([victim,opponent].map(a=>({id:a.profile.id,mode:a.mode,hp:a.combat.health()})));
  }
  off1();off2();
  const fight=events.some(e=>e.sourceId?.startsWith('serneld:')&&e.targetId?.startsWith('serneld:'));
  const allyAttack=events.some(e=>e.sourceId===victim.profile.id&&e.targetId?.startsWith('serneld:'));
  return {dead,bodyGone,ashes,droppedBones,unarmed,rearmed,equip,result,raised,fight,allyAttack,trace,events:events.map(e=>[e.sourceId,e.targetId,e.damage??e.team]),assetState:d.avatars.equipment?.right?.userData.assetState,otherHp:opponent.combat.health()};
 });
 assert(trials.dead&&trials.unarmed&&trials.rearmed&&trials.equip.ok&&trials.result.ok&&trials.raised==='player'&&trials.fight&&trials.allyAttack,JSON.stringify(trials));
 assert(trials.bodyGone&&trials.ashes,JSON.stringify(trials));
 assert.deepEqual(trials.droppedBones,[2]);
 console.log('PASS paid grimoire cast, same-record scavenging and autonomous entity combat',JSON.stringify(trials.events));

 const field=await page.evaluate(()=>{
  const f=window.serneldFixture,{d}=f;
  d.ui.closeSpeech();
  const inscription=f.interact(15,-42.7,/율법/)&&d.serneld.state.books.includes('law');d.ui.closeSpeech();
  const retiredSites=[[30.5,-37.28],[-30,-31],[-36,27],[49,-36.3],[59,-33]].map(([x,z])=>{
   f.move(x,z);
   return d.serneld.candidate(d.player)?.label??null;
  });
  const retiredPlacements=['serneld-cave-wall-north','serneld-gate-door','serneld-camp-workbench','serneld-west-shrine-workbench','serneld-edge-camp-workbench'];
  const retiredMeshes=[];
  d.scene.traverse(o=>{if(/serneld-(carved|costume|habitat|preservation-eyes)/.test(o.name))retiredMeshes.push(o.name);});
  return {
   inscription,retiredSites,retiredMeshes,
   registered:d.entities.list({kind:'skeleton'}).map(e=>e.id).sort(),
   legacyPads:d.region.pads.filter(p=>p.id.startsWith('serneld-')),
   legacyCollision:retiredPlacements.some(d.placements.get),
   sanctuary:d.regions.isMounted('serneld-sanctuary'),
   region:d.collision.stats().regionId
  };
 });
 assert.equal(field.inscription,true);
 assert.deepEqual(field.retiredMeshes,[]);
 assert.deepEqual(field.retiredSites,[null,null,null,null,null]);
 assert.deepEqual(field.registered,['serneld:scout-a','serneld:scout-b','serneld:scout-c']);
 assert.deepEqual(field.legacyPads,[]);
 assert.equal(field.legacyCollision,false);
 assert.equal(field.sanctuary,false);
 assert.equal(field.region,'sernbeld-starter');
 console.log('PASS original scouts and field inscription, no camp or underground terrain, props, interactions or collision');

 const fieldLoot=await page.evaluate(()=>{
  const d=__dev,enemy=d.worldOpponents[0],render=d.renderer.render;
  d.player.stats.reset();
  d.renderer.render=()=>{};
  try{
   const body=enemy.combat.body(),before=d.inventory.count('clear_crystal');
   const cast=d.combat.resolver.begin({sourceId:'player',damage:500});
   d.combat.resolver.area(cast,{...body,y:body.y+.8},.5);
   let now=performance.now();
   for(let i=0;i<105;i++)d.frame(now+=1000/30);
   const fallen=enemy.combat.body();
   const drop=d.inventory.nearbyDrops(d.region.id,fallen,1).find(r=>r.definitionId==='clear_crystal');
   d.player.teleport(fallen.x,fallen.z+.6,0,-.4);
   for(let i=0;i<7;i++)d.frame(now+=1000/30);
   const mesh=d.scene.getObjectByName('loot:clear_crystal');
   if(!drop||!mesh)throw Error('Field loot '+JSON.stringify({hp:enemy.combat.health(),mode:enemy.mode,drop,mesh:!!mesh}));
   const prompt=document.getElementById('prompt'),shown=!prompt.hidden&&prompt.textContent.includes('맑은 결정');
   prompt.click();prompt.click();
   return {hidden:!enemy.actor.group.visible,shown,picked:d.inventory.count('clear_crystal')-before,removed:!mesh.parent,
    claimed:!!d.Save.data.worldItemClaims[enemy.profile.id+':'+d.clock.day]};
  }finally{d.renderer.render=render;}
 });
 assert.deepEqual(fieldLoot,{hidden:true,shown:true,picked:1,removed:true,claimed:true});
 console.log('PASS field enemy ashes and visible reward, actual pickup, duplicate guard and persisted receipt');

 // Check actual corrected terrain and collision for each candidate before mounting.
 const distribution=await page.evaluate(async()=>{
  const d=__dev,content=await import('/src/core/serneld-content.js');
  const sites=content.serneldGroupSites;
  const planned=sites.map(site=>({id:site.id,zone:site.zone,placement:d.serneld.placementFor(site)}));
  const checked=[];
  for(const id of ['plateau-west','plateau-sanctum','plateau-observatory','central-valley','southwest-outskirts']){
   const plan=planned.find(s=>s.id===id);
   if(!plan?.placement){checked.push({id,missing:true});continue;}
   const inspection=d.serneld.inspectionDestination(id);
   if(!inspection.ok){checked.push({id,missing:true,reason:inspection.reason});continue;}
   const point=inspection.destination;d.player.teleport(point.x,point.z,0,0,point.y);
   d.serneld.update(1/30,0,{id:'player',...d.player.pos});
   const group=d.serneld.groups.get(id);
   const members=group?.agents.map(a=>({id:a.profile.id,rank:a.profile.rank,faction:a.profile.faction,role:a.profile.roleTag,
    height:a.combat.body().height,hp:a.stats.maximum('health'),registered:d.entities.get(a.profile.id)?.ref===a.actor,
    finite:[a.combat.body().x,a.combat.body().y,a.combat.body().z].every(Number.isFinite)}))??[];
   checked.push({id,members,expected:plan.placement.roles.length});
  }
  return {plans:planned.map(p=>({id:p.id,zone:p.zone,count:p.placement?.roles.length??0})),checked,failed:[...d.serneld.failedSites]};
 });
 assert.equal(distribution.plans.length,14);
 assert(distribution.plans.every(p=>p.count>0),JSON.stringify(distribution));
 assert.equal(distribution.plans.filter(p=>p.zone==='ruins').reduce((n,p)=>n+p.count,0),72);
 assert.equal(distribution.plans.reduce((n,p)=>n+p.count,0),92);
 assert(distribution.checked.every(g=>!g.missing&&g.members.length===g.expected&&g.members.every(a=>a.registered&&a.finite)),JSON.stringify(distribution));
 assert.equal(new Set(distribution.checked.flatMap(g=>g.members.map(a=>a.rank))).size,3);
 assert(distribution.checked.some(g=>g.members.some(a=>a.role==='MAGE')));
 console.log('PASS terrain placement, lazy rank/faction registration and real combat capabilities',JSON.stringify(distribution.plans));

 const roster=await page.evaluate(()=>{
  const units=[...__dev.serneld.units.values()].filter(a=>a.profile.rank&&a.combat.alive());
  return [...new Map(units.map(a=>[a.profile.rank+':'+a.profile.roleTag,a.profile.id])).values()];
 });
 const rankedCombat=[],capturedRoles=new Set();
 for(const id of roster){
  const role=id.split(':')[3],capture=!!output&&!capturedRoles.has(role);
  const {png,...result}=await page.evaluate(async({id,capture})=>{
   const d=__dev,a=d.serneld.units.get(id),actor=a.actor,{roleTag,rank}=a.profile;
   const distance=roleTag==='SWORDSMAN'?1.05:3.4,arrows=roleTag==='ARCHER',hand=arrows?'left':'right';
   const point=actor.group.position,vector=point.clone(),dt=1/30,damage=[],actions=new Set(),cpu=[];
   const off=d.events.on('combat.hit',event=>{
    if(event.sourceId===id&&event.targetId==='player')damage.push(event.skillId);
   });
   let grip=0,turn=0,peakFootLift=0,frame=-1,png=null;
   try{
    a.start();
    const model=await a.equipment.userData.assetReady;
    const {x,z}=d.serneld.placementFor((await import('/src/core/serneld-content.js')).serneldGroupSites.find(site=>site.id==='central-valley')).roles[0];
    const y=d.groundAt(x,z,400);
    point.set(x,y,z);
    d.player.teleport(x,z+distance,0,0,d.groundAt(x,z+distance,400));
    d.player.stats.reset();d.combat.update(dt);
    const target={id:'player',...d.player.pos};
    for(let i=0;i<165;i++){
     const previousYaw=actor.group.rotation.y,started=performance.now();
     a.update(dt,i*dt,target,true,true);
     d.combat.update(dt);
     cpu.push(performance.now()-started);
     turn=Math.max(turn,Math.abs(Math.atan2(Math.sin(actor.group.rotation.y-previousYaw),Math.cos(actor.group.rotation.y-previousYaw))));
     if(a.actionId)actions.add(a.actionId);
     const held=a.equipment,anchor=actor.B['hand_'+hand];
     grip=Math.max(grip,held.localToWorld(vector.set(0,held.userData.handleY,0)).distanceTo(anchor.localToWorld(held.userData.grip.clone())));
     if(a.actionId){
      let low=Infinity;
      actor.group.updateWorldMatrix(true,true);
      for(const [mesh,at] of actor.supportPoints()){
       if(mesh.parent!==actor.B.foot_left&&mesh.parent!==actor.B.foot_right)continue;
       vector.copy(at).applyMatrix4(mesh.matrixWorld);
       low=Math.min(low,vector.y-d.playerFootSurface(vector.x,vector.z,point.y));
      }
      peakFootLift=Math.max(peakFootLift,Math.abs(low));
     }
     if(!png&&capture&&damage.length){
      d.camera.position.set(point.x+2.6,point.y+1.65,point.z+1.3);
      d.camera.lookAt(point.x,point.y+.73,point.z+.7);
      d.renderer.render(d.scene,d.camera);
      png=d.renderer.domElement.toDataURL().split(',')[1];
     }
     if(frame<0&&damage.length)frame=i;
    }
    cpu.sort((a,b)=>a-b);
    return {rank,roleTag,model,actions:[...actions],damage,grip,turn,peakFootLift,firstHitSeconds:frame*dt,cpuP95:cpu[Math.floor(cpu.length*.95)],png,
     ...(frame<0&&{body:a.combat.body(),target,mode:a.mode,ready:a.attackReady(target)})};
   }finally{off();a.start();}
  },{id,capture});
  if(png){
   capturedRoles.add(role);
   await writeFile(output+'/combat-'+role+'.png',Buffer.from(png,'base64'));
  }
  rankedCombat.push(result);
 }
 console.log('FIELD COMBAT MATRIX',JSON.stringify(rankedCombat));
 assert.equal(rankedCombat.length,7);
 assert(rankedCombat.every(a=>a.model&&a.damage.length&&a.damage.every(id=>a.actions.includes(id))&&
  a.grip<.004&&a.turn<.12&&a.peakFootLift<.16&&a.firstHitSeconds<4),JSON.stringify(rankedCombat));
 assert(['SWORDSMAN','ARCHER','MAGE'].every(role=>new Set(rankedCombat.filter(a=>a.roleTag===role).flatMap(a=>a.actions)).size>1));
 console.log('PASS ranked sword, bow and staff contacts with continuous turning and mounted grip');

 const worldFight=await page.evaluate(()=>{
  const f=window.serneldFixture,{d}=f;
  const group=d.serneld.groups.get('central-valley'),a=group.agents.find(a=>a.profile.rank==='low'&&a.profile.roleTag==='SWORDSMAN');
  const body=a.combat.body();d.player.stats.reset();
  d.player.teleport(body.x,body.z+1.5,0,0,body.y);
  const events=[],off=d.events.on('combat.hit',e=>events.push(e));
  f.run(4);
  const enemyHit=events.some(e=>e.sourceId?.startsWith('serneld:central-valley:')&&e.targetId==='player');
  const before=a.combat.body(),owner='creature:'+a.profile.id;
  const weapon=d.inventory.equipped('right',owner);
  const hit=f.hit(a.profile.id.slice('serneld:'.length));off();
  return {enemyHit,defeated:!!hit?.defeated,dead:!a.combat.alive(),dropped:!!weapon&&d.inventory.nearbyDrops(d.region.id,before,2).some(drop=>drop.recordId===weapon.id)};
 });
 assert(worldFight.enemyHit&&worldFight.defeated&&worldFight.dead&&worldFight.dropped,JSON.stringify(worldFight));
 console.log('PASS new squad actual combat, defeat and shared equipment drop',JSON.stringify(worldFight));



 const ritual=await page.evaluate(()=>{
  const f=window.serneldFixture,{d}=f,site=d.serneld.groups.get('plateau-observatory');
  const target=site.agents.find(a=>a.profile.roleTag==='SWORDSMAN');
  const mages=site.agents.filter(a=>a.profile.roleTag==='MAGE');
  const [first,second]=mages;
  const other=site.agents.filter(a=>a!==target&&!mages.includes(a));
  for(const unit of [...other,...mages.slice(2)])unit.leave();
  const initial=target.combat.body(),owner='creature:'+target.profile.id;
  const oldGear=d.inventory.equipped('right',owner);
  const short=id=>id.replace('serneld:','');
  const move=(x,z)=>d.player.teleport(x,z,0,0,d.groundAt(x,z,400));
  const stand=(a,x,z)=>{
   a.start();a.actor.group.position.set(x,d.groundAt(x,z,400),z);
  };
  const active=()=>mages.filter(a=>a.actionId==='wand.reassemble');
  const advance=(fn,seconds,engaged)=>{
   for(let i=0;i<Math.ceil(seconds*30);i++){
    f.run(1/30,1/30,engaged);
    if(fn())return i+1;
   }
   throw Error('Ritual deadline: '+JSON.stringify(mages.map(a=>[a.combat.alive(),a.actionId,a.mode,a.combat.body(),a.stats.current('mana')]))+
     ' target '+JSON.stringify(target.getState()));
  };
  const events=[],off=d.events.on('combat.reanimate',e=>events.push(e));
  d.player.stats.reset();
  move(initial.x,initial.z+7);
  // Settle one casualty while the group is disengaged, then allow two
  // same-squad casters to acquire the exact same ash location.
  first.leave();second.leave();
  f.hit(short(target.profile.id));
  f.run(2.5,1/30,false);
  const body=target.combat.body(),sameRecord=d.inventory.nearbyDrops(d.region.id,initial,3).find(r=>r.recordId===oldGear.id);
  const deadBefore=!target.combat.alive()&&!target.actor.group.visible;
  stand(first,body.x-1.6,body.z-1.5);
  stand(second,body.x+1.6,body.z-1.5);
  move(body.x+4,body.z-1.5);
  advance(()=>active().length===1,4,true);
  const caster=active()[0],competitor=mages.find(a=>a!==caster&&a.combat.alive());
  f.run(.96,1/30,true);
  const sigil=d.scene.getObjectByName('serneld-reassembly-sigil');
  const tether=d.scene.getObjectByName('serneld-reassembly-tether');
  const pose=target.actor.B.ribcage.position.clone();
  f.run(.22,1/30,true);
  const staged=!!sigil&&!!tether&&!target.combat.alive()&&target.actor.group.visible&&pose.distanceTo(target.actor.B.ribcage.position)>.005;
  const heldMana=caster.stats.current('mana'),heldStamina=caster.stats.current('stamina');
  const one=active().length===1;
  f.hit(short(caster.profile.id),1);
  const refund=caster.stats.current('mana')-heldMana;
  const staminaStayed=caster.stats.current('stamina')===heldStamina;
  const interrupted=!target.combat.alive()&&!target.actor.group.visible&&!sigil?.parent&&!caster.casting;
  caster.leave();
  move(body.x+8,body.z-1.5);
  const secondStart=advance(()=>active().includes(competitor),4,false);
  f.run(2.28,1/30,false);
  const beforeCommit=!target.combat.alive()&&events.length===0;
  const from=competitor.combat.body(),to=target.combat.body();
  d.camera.position.set((from.x+to.x)/2+2.6,Math.max(from.y,to.y)+1.55,(from.z+to.z)/2+2.8);
  d.camera.lookAt((from.x+to.x)/2,(from.y+to.y)/2+.65,(from.z+to.z)/2);
  d.renderer.render(d.scene,d.camera);
  window.ritualFixture={f,d,target,competitor,caster,advance,events,off,body,oldGear};
  return {deadBefore,sameRecord:!!sameRecord,staged,one,refund,staminaStayed,interrupted,beforeCommit,secondStart};
 });
 assert(ritual.deadBefore&&ritual.sameRecord&&ritual.staged&&ritual.one&&ritual.interrupted&&ritual.beforeCommit&&ritual.staminaStayed,JSON.stringify(ritual));
 assert.equal(ritual.refund,10);
 if(output)await page.screenshot({path:output+'/reassembly-channel.png'});

 const completed=await page.evaluate(()=>{
  const {f,d,target,competitor,advance,events,off,body,oldGear}=window.ritualFixture;
  const end=advance(()=>target.combat.alive(),1.1,false);
  off();
  const saved=d.Save.data.regionEntities[d.region.id][target.profile.id];
  const alive=target.combat.alive()&&target.combat.team!=='player';
  const stillLoose=d.inventory.nearbyDrops(d.region.id,body,3).some(r=>r.recordId===oldGear.id);
  const committed=competitor.stats.current('mana')<=30.01;
  const visualsCleared=!d.scene.getObjectByName('serneld-reassembly-sigil')&&!d.scene.getObjectByName('serneld-reassembly-tether');
  f.run(.28,1/30,false);d.renderer.render(d.scene,d.camera);
  return {alive,stillLoose,committed,visualsCleared,events,saved,end,caster:competitor.profile.id,death:target.profile.id};
 });
 assert(completed.alive&&completed.stillLoose&&completed.committed&&completed.visualsCleared&&completed.saved.hp>0&&completed.saved.raised===1,JSON.stringify(completed));
 assert.equal(completed.events.length,1);
 assert.equal(completed.events[0].sourceId,completed.caster);
 assert.equal(completed.events[0].targetId,completed.death);
 if(output)await page.screenshot({path:output+'/reassembly-rise.png'});
 console.log('PASS caster contention, visible reconstruction, impact interrupt/refund and committed out-of-combat resurrection',JSON.stringify({ritual,completed}));

 const persistence=await page.evaluate(key=>{
  const {f,d}=window.ritualFixture,dead=f.unit('scout-b');
  const id=dead.profile.id;
  d.player.stats.reset();
  if(dead.combat.alive()){
   const b=dead.combat.body();
   const cast=d.combat.resolver.begin({sourceId:'player',damage:500});
   d.combat.resolver.area(cast,{...b,y:b.y+.6},.2);
  }
  f.run(2.7,1/30,false);
  const before=dead.getState();
  f.move(0,3);
  d.clock.day+=2;d.clock.apply();
  f.run(11,1/15,false);
  const sameDay=dead.defeatDay===before.death?.day;
  const stillDead=!dead.combat.alive()&&!dead.actor.group.visible;
  const drops=d.inventory.nearbyDrops(d.region.id,dead.combat.body(),1).filter(r=>r.definitionId==='serneld_bone');
  const wrote=d.Save.write(),persisted=JSON.parse(localStorage.getItem(key));
  return {id,before,sameDay,stillDead,wrote,persisted:persisted?.regionEntities?.[d.region.id]?.[id],drops:drops.length};
 },storageKey);
 assert(persistence.sameDay&&persistence.stillDead&&persistence.wrote&&persistence.before.hp===0&&persistence.persisted?.hp===0,JSON.stringify(persistence));
 await page.reload();
 await page.waitForFunction(()=>!!window.__dev?.serneld,undefined,{timeout:120000});
 const reload=await page.evaluate(id=>{
  const d=__dev,dead=d.serneld.units.get(id);
  d.renderer.setAnimationLoop(null);
  d.serneld.update(1/30,0,null);
  return {hp:dead.combat.health(),visible:dead.actor.group.visible,day:dead.defeatDay,
   drops:d.inventory.nearbyDrops(d.region.id,dead.combat.body(),1).filter(r=>r.definitionId==='serneld_bone').length,
   ally:d.serneld.units.get('serneld:scout-a').combat.team};
 },persistence.id);
 assert.deepEqual(reload,{hp:0,visible:false,day:persistence.before.death.day,drops:persistence.drops,ally:'player'});
 console.log('PASS defeat and original reward receipt survive timer, day change and cold reload',JSON.stringify(reload));

 const savedRoom=await page.evaluate(()=>{
  const d=__dev;
  return {...d.Save.data,pos:[-140,12,-34],serneld:{...d.serneld.state,inSanctuary:true,
   wardenDefeated:true,isKingDefeated:true,books:['law','journal','throne']}};
 });
 assert.deepEqual(errors,[]);
 await page.close();

 // Migration is performed during boot, even if the optional encounter cannot load.
 const blocked=await browser.newPage({viewport:{width:960,height:540},serviceWorkers:'block'});
 await blocked.addInitScript(({storageKey,savedRoom})=>localStorage.setItem(storageKey,JSON.stringify(savedRoom)),{storageKey,savedRoom});
 await blocked.route('**/skeleton_guard_ivory.glb',route=>route.fulfill({status:404,body:'missing rig fixture'}));
 await blocked.goto(url);
 await blocked.waitForFunction(()=>window.__dev&&__dev.serneldLoad!=='loading',undefined,{timeout:120000});
 assert.equal(await blocked.evaluate(()=>__dev.serneldLoad),'failed');
 assert(await blocked.evaluate(storageKey=>{
  const d=__dev,persisted=JSON.parse(localStorage.getItem(storageKey));
  return Math.hypot(d.player.pos.x-d.region.spawn.x,d.player.pos.z-d.region.spawn.z)<.1&&
   d.entities.get('player')?.region==='sernbeld-starter'&&!d.regions.isMounted('serneld-sanctuary')&&
   d.Save.data.serneld.isKingDefeated&&!d.Save.data.serneld.inSanctuary&&persisted.serneld.inSanctuary===false&&
   persisted.pos[0]===d.region.spawn.x&&persisted.pos[2]===d.region.spawn.z&&persisted.serneld.books.length===3&&
   d.inventory.equipped('right')?.definitionId==='skeleton_king_open_grimoire'&&d.entities.list({kind:'resident'}).length>0;
 },storageKey));
 console.log('PASS legacy sanctuary save relocated and persisted with records and item intact when the rig is unavailable');
 await blocked.close();
}finally{await browser?.close();server.kill();}

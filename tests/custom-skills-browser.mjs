#!/usr/bin/env node
// Browser integration: a new player can live freely and v1 saves accept optional custom skills.
import assert from 'node:assert/strict';
import {completeCharacterCreation} from './character-start.mjs';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
const port=8798;
const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1','--directory',process.cwd()],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let browser;
try {
  let up=false;
  for(let i=0;i<80;i++){try{if((await fetch('http://127.0.0.1:'+port+'/index.html')).ok){up=true;break}}catch{} await sleep(120)}
  assert(up,'local server did not start');
  browser=await chromium.launch({headless:true,args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const context=await browser.newContext({viewport:{width:780,height:360}});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  await page.goto('http://127.0.0.1:'+port+'/index.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>!!window.__dev,undefined,{timeout:180000});
  await completeCharacterCreation(page);
  await page.evaluate(()=>{window.__dev.renderer.setAnimationLoop(null);window.__dev.frame();});
  const initial=await page.evaluate(()=>({
    guild:window.__dev.Guild.state.registered,
    goal:window.__dev.society.goal(),
    customSkills:window.__dev.skills?.library.list(),
    saveVersion:window.__dev.Save.data.v
  }));
  assert.equal(initial.saveVersion,1);
  assert.equal(initial.guild,false);
  assert(!/견습 등록|숙박비 마련|의뢰판에서 일거리 받기/.test(initial.goal),'starting goal imposes guild/lodging');
  assert.deepEqual(initial.customSkills,[]);
  const intro=[];
  for(let i=0;i<6&&await page.locator('#intro').isVisible();i++){
    intro.push(await page.locator('#introLine').textContent());
    await page.locator('#intro').click();
  }
  assert(intro.length>0,'expected first-time intro');
  assert(!intro.some(line=>/빚 문서|이름부터 올려야|조합에 가입/.test(line)),'intro imposes a mandatory origin');
  const result=await page.evaluate(()=>{
    const d=window.__dev;
    const config={discipline:'physical',baseAction:'thrust',repeat:2,speed:1.25,power:1,manaInjection:4,energyDistribution:'last'};
    const entry={id:'browser-thrust',name:'브라우저 찌르기',discipline:'physical',version:1,config};
    d.skills.library.put(entry);
    const compiled=d.skills.compile(config,{stamina:100,mana:20,maxMana:30,physicalControl:1,magicControl:0});
    return {steps:compiled.steps.length,cost:compiled.cost,stored:d.skills.library.get('browser-thrust'),version:d.Save.data.v};
  });
  assert.equal(result.steps,2);
  assert.equal(result.cost.mana,4);
  assert.equal(result.stored.name,'브라우저 찌르기');
  assert.equal(result.version,1);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>!!window.__dev,undefined,{timeout:180000});
  const recovered=await page.evaluate(()=>({saved:window.__dev.skills.library.get('browser-thrust'),version:window.__dev.Save.data.v,hasGuild:window.__dev.Guild.state.registered}));
  assert.deepEqual(recovered.saved,result.stored,'custom skill lost after reload');
  assert.equal(recovered.version,1);
  assert.equal(recovered.hasGuild,false);
  const frameOrder=await page.evaluate(async()=>{
    const d=__dev,p=d.player,settings=d.Save.data.settings,mode=d.avatars.mode;
    d.renderer.setAnimationLoop(null);await d.skills.loadAuthored();
    for(let i=0;i<60;i++)d.avatars.update(1/60,i/60,d.combat);
    const order=[],patches=[];
    const wrap=(object,method,label,observe)=>{
      const original=object[method];patches.push([object,method,original]);
      object[method]=function(...args){
        if(label!=='render'||args[0]===d.scene)order.push(label);
        const result=original.apply(this,args);observe?.(result,args);return result;
      };
    };
    const previous={view:settings.view,yaw:p.yaw,pitch:p.pitch,heading:p.heading};
    let looked=null,attack=null,npcCamera=false;
    d.avatars.setThird(true,{persist:false});
    settings.view='first'; // The active runtime view is the aim authority.
    d.input.lookX=.48;d.input.attackQueued=true;
    wrap(p,'look','look',()=>looked=p.yaw);
    wrap(d.combat,'attack','attack',()=>{if(d.combat.swing)attack=d.combat.swing.aimYaw;});
    const originalPrepare=d.avatars.prepareAuthored;patches.push([d.avatars,'prepareAuthored',originalPrepare]);
    d.avatars.prepareAuthored=function(intent){const take=intent.take;intent.take=function(){const value=take.call(this);attack=value.yaw;return value;};return originalPrepare.call(this,intent);};
    wrap(p,'advance','movement');
    wrap(d.combat,'update','combat');
    wrap(d.avatars,'prepareFrame','displacement');
    wrap(d.rig,'update','rig');
    wrap(d.avatars,'update','pose');
    wrap(d.avatars,'applyThirdCamera','camera');
    wrap(d.folk,'update','npc',(_result,args)=>npcCamera=args[4].distanceTo(d.camera.position)<1e-9);
    wrap(d.terrain,'update','terrain');
    wrap(d.renderer,'render','render');
    try{d.frame();}
    finally{
      for(const [object,method,original] of patches)object[method]=original;
      d.combat.cancelSkill('frame fixture cleanup');d.avatars.stopAuthored();d.combat.swing=null;d.combat.queued=false;
      d.avatars.setThird(mode==='third',{persist:false});
      settings.view=previous.view;p.yaw=previous.yaw;p.pitch=previous.pitch;p.faceToward(previous.heading);
    }
    return {order,looked,attack,npcCamera};
  });
  assert.deepEqual(frameOrder.order,['look','attack','movement','combat','displacement','rig','pose','camera','npc','terrain','render']);
  assert(frameOrder.npcCamera&&Number.isFinite(frameOrder.attack)&&Math.abs(frameOrder.looked-frameOrder.attack)<.001,JSON.stringify(frameOrder));
  console.log('WORLD COMBAT FRAME '+JSON.stringify(frameOrder));
  const authored=await page.evaluate(async()=>{
    const d=window.__dev;d.renderer.setAnimationLoop(null);await d.skills.loadAuthored();d.frame();
    if(!d.inventory.count('training_sword'))d.inventory.add('training_sword',1);
    d.combat.equip('training_sword','right');
    for(let i=0;i<60;i++)d.avatars.update(1/60,i/60,d.combat);
    const config={discipline:'physical',manaInjection:5,actions:[{action:'sword.slash',share:100,repeat:1,speed:1,power:1,manaNature:'erosion'}]};
    const actor=d.skills.actor(),sword=d.inventory.equipped('right');
    if(sword?.definitionId!=='training_sword')throw Error('Training sword fixture could not equip');
    const validation=d.skills.validate(config,actor);
    d.skills.library.put({id:'browser-authored',name:'검 기술',discipline:'physical',version:2,config});
    d.player.onGround=true;
    const before=d.player.stats.current('mana');
    const result=d.skills.start(config);
    let played=false,protectedHit=null;
    if(result.ok){for(let i=0;i<240;i++){
      d.combat.update(1/60);d.avatars.update(1/60,i/60,d.combat);
      played||=d.avatars.gestureLab?.active==='claude.combat.slash';
      if(played&&!protectedHit){
        const p=d.player,damage=d.combat.max*.24,hp=d.combat.hp;
        d.combat.hurt(damage,{origin:{x:p.pos.x,y:p.pos.y,z:p.pos.z+1},reaction:'heavy'});
        protectedHit={damageTaken:hp-d.combat.hp,damage,cast:d.combat.castLocked,reaction:d.combat.reaction};
        p.stats.resetHealth();
      }
    }}
    const after=d.player.stats.current('mana'),active=d.combat.skillRunner?.isActive();
    d.combat.unequip(sword.definitionId);d.avatars.update(1/60,5,d.combat);
    const denied=d.skills.start(config),afterDenied=d.player.stats.current('mana');
    return {validation,result,played,active,before,after,denied,afterDenied,protectedHit,saved:d.skills.library.get('browser-authored')};
  });
  assert.equal(authored.validation.ok,true);assert.equal(authored.result.ok,true);
  assert.equal(authored.played,true);assert.equal(authored.active,false);
  assert(authored.protectedHit.cast&&authored.protectedHit.reaction===null&&Math.abs(authored.protectedHit.damageTaken-authored.protectedHit.damage)<1e-6,JSON.stringify(authored.protectedHit));
  assert.equal(authored.before-authored.after,5);assert.equal(authored.denied.ok,false);assert.equal(authored.afterDenied,authored.after);
  assert.equal(authored.saved.config.actions[0].action,'sword.slash');
  // Every registered authored fragment must use actual inventory equipment, not the lab proxy.
  await page.waitForFunction(()=>!!window.__dev?.serneld,undefined,{timeout:120000});
  const allAuthored=await page.evaluate(async()=>{
    const d=window.__dev,{skillFragments}=await import('./src/core/skill-fragments.js');
    const equipment={sword:['training_sword','right'],greatsword:['training_greatsword','right'],bow:['training_bow','left'],wand:['training_wand','right']};
    const records=skillFragments.list().filter(f=>f.handlerId==='authored-combat');
    const report=[];
    d.avatars.setThird(true,{persist:false});
    const p=d.player;
    const places=Object.values(d.region.places).filter(v=>Array.isArray(v)&&v.length>=2).map(([x,z])=>[x+8,z+8]);
    for(let x=-800;x<=800;x+=80)for(let z=-800;z<=800;z+=80)places.push([x,z]);
    const clear=places.find(([x,z])=>{const ground=d.groundAt(x,z,400);return ground>2&&!d.collidersAt(x,z,5).some(o=>o.top>ground+.15&&o.bot<ground+2.5);});
    if(!clear)throw Error('No clear authored-cast fixture');
    const advance=(n)=>{for(let i=0;i<n;i++){d.combat.update(1/60);d.avatars.update(1/60,i/60,d.combat);}};
    for(const f of records){
      for(const side of ['left','right']){const e=d.inventory.equipped(side);if(e)d.combat.unequip(e.definitionId);}
      const [id,side]=equipment[f.weaponTypes[0]];
      if(!d.inventory.count(id))d.inventory.add(id,1);
      p.teleport(...clear,0,0);p.onGround=true;p.vel.set(0,0,0);
      d.rig.reset(p);d.rig.update(0,p);
      p.stats.reset();
      const config={discipline:'physical',manaInjection:Math.max(5,f.minManaPerStep),actions:[{action:f.id,share:100,repeat:1,speed:1,power:1}]};
      const saved=d.skills.library.put({id:'browser-fragment-'+f.id,name:f.name,discipline:'physical',version:2,config});
      const before=p.stats.current('mana');
      if(d.skills.start(config).ok||p.stats.current('mana')!==before)throw Error('Unequipped cast accepted '+f.id);
      d.combat.equip(id,side);
      advance(60);
      const weapon=d.avatars.handWeapons[side];
      if(d.inventory.equipped(side)?.definitionId!==id||!weapon?.visible||weapon.parent!==d.avatars.actor.B['hand_'+side])throw Error('Real equipment mount failed '+f.id);
      const validation=d.skills.validate(config,d.skills.actor());
      if(!validation.ok)throw Error('Actual equipment validation failed '+f.id+' '+JSON.stringify(validation));
      const plan=d.skills.compile(config,d.skills.actor());
      let casualty;
      if(f.effect==='reanimate'){
        const before=p.stats.current('mana');
        d.skills.start(saved.config);
        advance(60);
        if(d.avatars.gestureLab?.active||d.combat.skillRunner?.isActive()||p.stats.current('mana')!==before)
          throw Error('Ritual without a target did not cancel and refund');
        casualty=d.serneld.units.get('serneld:scout-a');
        casualty.start();
        const b=casualty.combat.body(),resolver=d.combat.resolver;
        resolver.area(resolver.begin({sourceId:'player',damage:500}),{...b,y:b.y+.65},.2);
        for(let i=0;i<90;i++)d.serneld.update(1/30,i/30,null);
        const ash=casualty.combat.body();
        if(casualty.combat.alive()||casualty.actor.group.visible)throw Error('Ritual fixture did not leave addressable ash');
        p.teleport(ash.x,ash.z+2,0,0);p.onGround=true;
        d.rig.reset(p);d.rig.update(0,p);
        p.stats.reset();
        advance(1);
      }
      const sp=p.stats.current('stamina'),mp=p.stats.current('mana');
      const result=d.skills.start(saved.config);
      if(!result.ok||mp-p.stats.current('mana')!==config.manaInjection||sp-p.stats.current('stamina')!==plan.cost.stamina)throw Error('Paid cast start failed '+f.id+' '+JSON.stringify(result));
      let played=d.avatars.gestureLab?.active===f.motionId;
      for(let i=0;i<Math.ceil(plan.duration*60)+120;i++){
        advance(1);played||=d.avatars.gestureLab?.active===f.motionId;
      }
      if(!played||d.combat.skillRunner?.isActive()||d.avatars.gestureLab?.active||mp-p.stats.current('mana')!==config.manaInjection||d.avatars.handWeapons[side]!==weapon)throw Error('Paid clip/cleanup/ownership failed '+f.id);
      if(casualty&&(!casualty.combat.alive()||casualty.combat.team!=='player'))throw Error('Paid ritual did not raise the casualty');
      report.push({id:f.id,weapon:id,mana:config.manaInjection,stamina:plan.cost.stamina,played});
    }
    return report;
  });
  assert.equal(allAuthored.length,17,'all authored fragments must be covered');
  assert.equal(new Set(allAuthored.map(f=>f.id)).size,17);
  console.log('AUTHORED INVENTORY CASTS '+JSON.stringify(allAuthored));
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>!!window.__dev,undefined,{timeout:180000});
  const savedFragments=await page.evaluate(()=>window.__dev.skills.library.list().filter(e=>e.id.startsWith('browser-fragment-')).map(e=>e.config.actions[0].action).sort());
  assert.deepEqual(savedFragments,allAuthored.map(e=>e.id).sort(),'registered authored skills lost after reload');
  assert.deepEqual(errors,[],'browser runtime errors');
  await context.close();
  console.log('PASS browser: free start, v1 save, compiled skill and reload persistence');
} finally {if(browser) await browser.close();server.kill();}

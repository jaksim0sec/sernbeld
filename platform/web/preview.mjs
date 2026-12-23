import {T,Loader} from './generated/three-gltf.mjs';
import {createTownChunks} from './town-chunks.mjs';
import {createInteriorPreview} from './interior-preview.mjs';
import {openAuthority} from './host.mjs';
import factory from './generated/authority_preview.mjs';
import {put,createReport,screenSize} from './dom.mjs';
import {loading} from './loading.mjs';
export const regionProfile=Object.freeze({
  "mode": "region",
  "starter": false,
  "outerRegion": true,
  "region": true,
  "town": true,
  "wand": false,
  "livePose": false,
  "fullPose": false,
  "pose": false,
  "isolated": false,
  "encounter": false,
  "world": true,
  "contentPath": "region-product/",
  "label": "Original full terrain grid",
  "saveKey": "sernbeld.authority.preview.v1.region.v6"
});
export async function startRuntime({profile,query=new URLSearchParams(),diagnostic=false,configureEntry=null,wasmBytes=null,saveStore=null}){
const status=document.querySelector('#status'),report=createReport(status,diagnostic);
const storage=saveStore??{setItem:(k,v)=>localStorage.setItem(k,v),getItem:k=>localStorage.getItem(k)};
try{
 const {mode,starter,outerRegion,region,town,wand,livePose,fullPose,pose,isolated,encounter,world,contentPath,label,saveKey}=profile;
 const dir=new URL('./generated/',import.meta.url),content=new URL(contentPath,dir);
 document.body.dataset.scene=mode??'v10';document.body.dataset.entry=diagnostic?'diagnostic':'region';
 configureEntry?.();
 const assets=region?new URL('town/',dir):content;
 const checked=async url=>{const r=await fetch(url);if(!r.ok)throw Error(url+' '+r.status);return r;};
 const [s,g]=await Promise.all([checked(new URL('scene.txt',content)).then(r=>r.text()),checked(new URL(world?'world.glb':'blacksmith.glb',assets)).then(r=>r.arrayBuffer())]);
 loading.step(.3);
 const host=await openAuthority(wasmBytes?()=>factory({wasmBinary:wasmBytes}):factory,s,g),scene=new T.Scene();scene.background=new T.Color('#a6b6b1');
 const render=new T.WebGLRenderer({antialias:true});render.debug.checkShaderErrors=diagnostic;render.setPixelRatio(Math.min(1.5,devicePixelRatio));document.body.prepend(render.domElement);
 const regionHorizon=region&&(outerRegion||query.get('render')!=='base');
 const camera=new T.PerspectiveCamera(52,1,regionHorizon?.2:.05,regionHorizon?14000:(starter||town)?320:100);
 const hemisphere=new T.HemisphereLight(0xffffff,0x8b8474,2);scene.add(hemisphere);const sun=new T.DirectionalLight(0xfff0d5,2);sun.position.set(6,10,5);scene.add(sun);
 loading.step(.42);const model=await new Promise((resolve,reject)=>new Loader().parse(g,'',resolve,reject));scene.add(model.scene);
 const sourceRender=(starter||town)&&(outerRegion||query.get('render')!=='base');
 const presentation=sourceRender?await (await import('./world-presentation.mjs')).openWorldPresentation(T,scene,render,camera,model,host,content,checked,sun,hemisphere,query.get('outerCull')!=='baseline'):null;
 const interior=town?createInteriorPreview(T,model,await checked(new URL('interior.json',assets)).then(r=>r.json()),host):null;
 loading.step(.58);
 let meshes=0;model.scene.traverse(o=>{if(o.isMesh)meshes++;});if(!meshes)throw Error('World contains no meshes');
 const ground=new T.Mesh(new T.PlaneGeometry(60,60),new T.MeshStandardMaterial({color:0x82927a}));ground.rotation.x=-Math.PI/2;if(!world)scene.add(ground);
 // Explicit body collision marker, not a replacement character asset.
 const marker=new T.Mesh(new T.CylinderGeometry(.35,.35,1.72,24,1,true),new T.MeshBasicMaterial({color:0xffdd88,wireframe:true}));scene.add(marker);
 const townData=town?await checked(new URL('scene.json',content)).then(r=>r.json()):null,targets=townData?.targets??[];
 const roadContent=region&&townData.roadTails?new URL('region/roads/',dir):null;
 let roadManifest=null;if(roadContent){const raw=await checked(new URL('manifest.json',roadContent)).then(r=>r.text());const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),b=>b.toString(16).padStart(2,'0')).join('');if(digest!==townData.roadTails.sha256)throw Error('Road tail manifest digest');roadManifest=JSON.parse(raw);if(roadManifest.version!==1||roadManifest.visualOnly!==true||roadManifest.chunks.length!==townData.roadTails.chunks||roadManifest.chunks.reduce((n,r)=>n+r.triangles,0)!==townData.roadTails.triangles)throw Error('Road tail registration mismatch');}
 const kitMode=query.get('kit');
// The verified combined region and standalone town use source materials.
// Explicit baseline retains identical authority and saves; older region routes stay unchanged.
const kitContent=town&&presentation&&(kitMode==='source'||kitMode==='candidate'||((mode==='town'||outerRegion)&&kitMode!=='baseline'))?new URL('town-kit/',dir):null;
 const kitManifest=kitContent?await checked(new URL('manifest.json',kitContent)).then(r=>r.json()):null;
 if(kitManifest&&(kitManifest.version!==1||kitManifest.visualOnly!==true||kitManifest.sourceSha256!==townData.assetSha256||!Array.isArray(kitManifest.chunks)||!kitManifest.chunks.length||!kitManifest.materials))throw Error('V10 kit candidate registration mismatch');
 const townSurfaces=town&&presentation?await (await import('./town-surfaces.mjs')).openTownSurfaces(T,kitContent??assets,checked,render,roadContent?[roadContent]:[],kitManifest?{sourceModel:model,recipes:kitManifest.materials,camera}:null):null;
 if(townSurfaces){presentation.attachTown(townSurfaces);await townSurfaces.mountSmithyGrounding(scene,assets,townData,camera);}
 const chunks=town?createTownChunks(Loader,scene,host,kitContent??assets,kitManifest?.chunks??townData.renderChunks,render,townSurfaces?.apply,outerRegion?{T,camera,enabled:query.get('townCull')!=='baseline'}:null):null;
 const roads=roadManifest?createTownChunks(Loader,scene,host,roadContent,roadManifest.chunks,render,townSurfaces?.apply):null;
 const adaptive=outerRegion&&query.get('lod')!=='baseline',pace=outerRegion?(await import('./graphics-pace.mjs')).openGraphicsPace({storage,key:saveKey+'.graphics',phone:presentation.phone,preset:presentation.graphics,forced:query.get('graphics')}):null,quality=adaptive?pace.quality:null;
 if(pace){presentation.applyGraphics(pace.quality);pace.watch(q=>presentation.applyGraphics(q));}
 const paced=adaptive&&query.get('dpr')!=='baseline',dprCap=()=>Math.min(devicePixelRatio||1,adaptive?pace.quality.dpr:1.5);let dprNow=dprCap(),viewWidth=0,viewHeight=0;render.setPixelRatio(dprNow);
 const regionTerrain=region?await (await import('./region-terrain.mjs')).createRegionTerrain(T,model,s,townData,320,presentation?.createCoarseNode,quality):null;
 regionTerrain?.update(host.state());
 // Presentation-only markers and inventory. C++ owns every transaction.
 const economyPanel=document.createElement('div'),economyButton=document.createElement('button'),gatherButton=document.createElement('button'),gatherMarkers=new Map();
 if(town){
  economyPanel.id='economy-panel';Object.assign(economyPanel.style,{position:'fixed',top:'70px',right:'12px',maxHeight:'50vh',overflow:'auto',background:'#17221dee',padding:'12px',display:'none',maxWidth:'min(340px,75vw)'});
  document.body.append(economyPanel);economyButton.textContent='Inventory / Trade';gatherButton.textContent='Gather';gatherButton.disabled=true;
  document.querySelector('#actions').append(economyButton,gatherButton);
  for(const n of townData.economy.nodes){const marker=new T.Mesh(new T.SphereGeometry(.23,8,6),new T.MeshStandardMaterial({color:n.item===1?0x769a62:0xa98e75}));marker.position.set(n.position[0]/1000,n.position[1]/1000+.23,n.position[2]/1000);scene.add(marker);gatherMarkers.set(n.id,marker);}
 }
 const bag=outerRegion?(await import('./region-hud.mjs')).renderEquipment:null;
 const itemName=id=>id===7?"유골 조각":townData?.economy.items[id-1]?.name??String(id);
 function refreshEconomy(){
  if(!town)return;const panelOpen=economyPanel.style.display!=='none',e=panelOpen?host.economy():host.gatherState();if(!e)return;
  for(const n of e.nodes)gatherMarkers.get(n[0]).visible=!!n[5];
  gatherButton.disabled=!e.gather;gatherButton.textContent=e.gather?'Gather · '+itemName(e.nodes.find(n=>n[0]===e.gather)[1]):'Gather';
  if(!panelOpen)return;
  const key=JSON.stringify([e.revision,e.offers,e.smith]);if(economyPanel.dataset.key===key)return;
  economyPanel.dataset.key=key;economyPanel.replaceChildren();
  const h=document.createElement('div');h.textContent=outerRegion?'가방 · 은화 '+e.silver:'Silver '+e.silver+' · Inventory';economyPanel.append(h);
  bag?.(economyPanel,e,(op,target,record,price)=>{
   const ok=host.economyCommand(e.revision,op,target,record,0,price);
   message=ok?'Trade complete':'Trade rejected';economyPanel.dataset.key='';refreshEconomy();
  });
  for(const [item,count,min,max,regrow] of e.knowledge??[]){
   const row=document.createElement('div');row.textContent=outerRegion?itemName(item)+' · 채집 '+count+'회':'Field knowledge · '+itemName(item)+' · '+count+' harvests · yield '+min+'–'+max+' · regrowth '+(regrow/60)+'s';economyPanel.append(row);
  }
  for(const [id,owner,item,quality,qty] of e.lots){
   const offers=e.offers.filter(o=>o[1]===item&&o[4]&&(owner===1?o[3]>0:o[0]===owner&&o[2]>0));
   if(owner!==1&&!offers.length)continue;
   const row=document.createElement('div');row.textContent=itemName(item)+' ×'+qty+' · Q'+quality+' ';
   for(const [npc,,buy,sell] of offers){
    const buying=owner!==1,price=buying?buy:sell,b=document.createElement('button');
    b.textContent=outerRegion?(buying?'구매 ':'판매 ')+price+' 은화':(buying?'Buy ':'Sell ')+price+' silver';b.onclick=()=>{message=host.economyCommand(e.revision,buying?2:3,npc,id,1,price)?'Trade complete':'Trade rejected';economyPanel.dataset.key='';refreshEconomy();};row.append(b);
   }
   economyPanel.append(row);
  }
 }
 economyButton.onclick=()=>{economyPanel.style.display=economyPanel.style.display==='none'?'block':'none';economyPanel.dataset.key='';refreshEconomy();};
 gatherButton.onclick=()=>{const e=host.gatherState();if(e?.gather){message=host.economyCommand(e.revision,1,e.gather)?'Gathered':'Gather rejected';refreshEconomy();}};
 let nextEconomyRefresh=0;
 const {resolveNpcAppearance}=town?await import('./src/entities/character/appearance.js'):{};
 const profiles=new Map(targets.filter(t=>t.kind===4).map(t=>{const def=townData.residents.find(n=>n.id===t.identity);return [t.id,{profile:resolveNpcAppearance(def.appearanceTitle?{...def,title:def.appearanceTitle}:def).character,scale:def.scale??1,resident:true,seed:t.id,uniform:/경비|경관|순찰/.test(def.title??'')?'officer-v1':null}];}));

 const residentViews=new Map();let residentLoading=false,disposed=false;
 const studioModule=world?await import('./studio-preview.mjs'):null;
 // At most four near-resident presentation rigs. Identity/position is owned by
 // C++; each named model uses the original stable appearance profile.
 async function updateResidents(p,dt){
  const placed=t=>{const q=fight?.overlay(t.id);return q?{...t,visible:!q.hidden,position:[q.x,q.y,q.z],vx:q.vx,vz:q.vz,face:q.yaw,row:q.row}:t;};
  const nearby=host.targets().filter(t=>t.kind===4).map(placed).filter(t=>t.visible).filter(t=>Math.hypot(t.position[0]-p[0],t.position[2]-p[2])<(residentViews.has(t.id)?29:25)).sort((a,b)=>Math.hypot(a.position[0]-p[0],a.position[2]-p[2])-(residentViews.has(a.id)?3:0)-Math.hypot(b.position[0]-p[0],b.position[2]-p[2])+(residentViews.has(b.id)?3:0)).slice(0,4);
  for(const [id,v] of residentViews)if(!nearby.some(t=>t.id===id)){v.actor.dispose();v.actor.group.removeFromParent();residentViews.delete(id);}
  for(const t of nearby){const v=residentViews.get(t.id);if(!v)continue;
   // Whoever is spoken to turns to face the player.
   let face=t.face??null;if(t.id===speaker){const yaw=v.actor.group.rotation.y,to=Math.atan2(p[0]-t.position[0],p[2]-t.position[2])-yaw;face=yaw+Math.atan2(Math.sin(to),Math.cos(to))*(1-Math.exp(-5*dt));}
   v.update([...t.position,p[3],0,t.vx,t.row?.[6]??0,t.vz,...(t.row?.slice(8)??[1,100,0,0,0])],dt,null,face);}
  if(!residentLoading){const t=nearby.find(t=>!residentViews.has(t.id));if(t){residentLoading=true;try{
    const v=await studioModule.openStudioPreview(T,scene,{...host,contacts:()=>fight?.overlay(t.id)?.surface?.contacts()??Array(34).fill(0),poseAction:()=>fight?.overlay(t.id)?.surface?.poseAction()??null},profiles.get(t.id));if(disposed){v.actor.dispose();return;}v.update([...t.position,p[3],0,t.vx,0,t.vz,1,100,0,0,0],0);residentViews.set(t.id,v);
   }finally{residentLoading=false;}}}
 }
 // Whoever is spoken to talks, and people nearby look at whom they meet.
 let speaker=null,speakUntil=0;const headAt=actor=>(actor.userHead??=new T.Vector3()).setFromMatrixPosition(actor.B.head.matrixWorld);
 const turnTo=(p,x,z,dt)=>{const yaw=studio.actor.group.rotation.y,to=Math.atan2(x-p[0],z-p[2])-yaw;return yaw+Math.atan2(Math.sin(to),Math.cos(to))*(1-Math.exp(-6*dt));};
 const faceViewer=(p,dt)=>hairMenu?.facing&&Math.hypot(p[5],p[7])<.12?turnTo(p,camera.position.x,camera.position.z,dt):null;
 // The player turns to the person spoken to, unless walking away.
 const facePartner=(p,dt)=>{
  const at=speaker===null?null:residentViews.get(speaker)?.actor.group.position;if(!at||Math.hypot(p[5],p[7])>.12)return null;
  return turnTo(p,at.x,at.z,dt);
 };
 const faces=(p,now,dt)=>{
  if(speaker!==null&&document.querySelector('#speech')?.hidden!==false&&dialogue.style.display==='none')speaker=null;
  let partner=null;
  for(const [id,v] of residentViews){
   const face=v.actor.face,q=v.actor.group.position,mine=id===speaker;if(!face)continue;
   const d=Math.hypot(q.x-p[0],q.z-p[2]);face.lookAt(studio&&(mine||d<3.6)?headAt(studio.actor):null);face.talk(mine&&now<speakUntil);face.turn(dt);v.speak(mine&&now<speakUntil);
   v.actor.setLOD(d<5?1:2);
   const mood=mine?'미소':'기본';if(face.expression!==mood)face.express(mood);if(mine)partner=v.actor;
  }
  if(partner||faces.partner)studio?.actor.face?.lookAt(partner?headAt(partner):null);faces.partner=partner;
 };
 const interaction=document.createElement('button');interaction.textContent='Interact';interaction.disabled=true;interaction.hidden=!town;document.querySelector('#actions').append(interaction);
 const dialogue=document.createElement('div');dialogue.id='town-dialogue';Object.assign(dialogue.style,{whiteSpace:'pre-line',background:'#17221dee',color:'white',position:'fixed',left:'12px',right:'12px',bottom:'145px',padding:'14px',display:'none'});document.body.append(dialogue);
 dialogue.onclick=()=>dialogue.style.display='none';
 // Someone who stepped aside is spoken to where they stand.
 const present=()=>{const moved=fight?.near(host.state());if(moved)return moved;const id=host.nearby(),q=id&&fight?.overlay(id);return q?0:id;};
 const converse=id=>{const moved=fight?.near(host.state())===id,line=moved?targets.find(t=>t.id===id)?.line:host.interact(id);return line?fight?.remark(id)??line:line;};
 interaction.onclick=()=>{
  if(outerRegion&&!fight?.near(host.state())){
   const e=host.economy();
   if(e.smith||e.vendorReach||e.workerReach){
    if(e.smith)host.economyCommand(e.revision,4,e.smith);
    if(!diagnostic){economyButton.click();return;}economyPanel.style.display='block';economyPanel.dataset.key='';refreshEconomy();return;
   }
  }
  const spoken=present(),result=converse(spoken);if(result){speaker=spoken;speakUntil=performance.now()+Math.min(6000,900+result.length*70);}
  if(result&&outerRegion&&!diagnostic){
   releaseInput();document.querySelector('#speech').hidden=false;
   document.querySelector('#speechName').textContent=interaction.textContent.replace('Interact · ','');
   for(const id of ['speechText','speechAnnouncement'])document.getElementById(id).textContent=result;
  }else if(result){dialogue.textContent=result;dialogue.style.display='block';}};
 loading.step(.7);
 const studio=world?await studioModule.openStudioPreview(T,scene,host,{equipment:(encounter||outerRegion)?{Loader,checked}:null}):null;
 const combat=encounter?await (await import('./encounter-preview.mjs')).openEncounterPreview(T,scene,host,content,checked,outerRegion):null;
 marker.visible=!studio;
 let showBounds=false;
 if(mode==='lab'){
  const toggle=document.createElement('button');
  toggle.textContent='Body bounds';
  toggle.onclick=()=>{showBounds=!showBounds;};
  document.querySelector('#actions').append(toggle);
 }
 // Initial diagnostic heading matches the original Player's yaw=0.
 // Keep view direction out of persistent authority state.
 let orbitYaw=0,restPitch=-.4,orbitPitch=restPitch,drag=null,moveTouch=null,stickX=0,stickY=0;
 const keys=new Set(),padPointers=new Map();let sprint=false,jump=false,message='',aimAssist=true,attackQueued=null,attackRequests=0,attackAccepted=0,lastAttackSource='';
 const held=(key,arrow)=>keys.has(key)||keys.has(arrow)||[...padPointers.values()].includes(key);
 const localMove=()=>[+held('d','arrowright')-+held('a','arrowleft')+stickX,+held('w','arrowup')-+held('s','arrowdown')+stickY];
 let assist=null;
 const worldMove=()=>host.viewDirection(assist?.basis(orbitYaw)??orbitYaw,...localMove());
 const stick=document.createElement('div'),knob=document.createElement('div');
 Object.assign(stick.style,{position:'fixed',width:'88px',height:'88px',border:'1px solid #fff8',borderRadius:'50%',background:'#17221d66',transform:'translate(-50%,-50%)',pointerEvents:'none',display:'none'});
 Object.assign(knob.style,{position:'absolute',width:'30px',height:'30px',left:'29px',top:'29px',borderRadius:'50%',background:'#fffc'});stick.append(knob);document.body.append(stick);
 const clearStick=()=>{moveTouch=null;stickX=stickY=0;stick.style.display='none';};
 render.domElement.style.touchAction='none';
 render.domElement.onpointerdown=e=>{
  render.domElement.setPointerCapture(e.pointerId);
  if(e.pointerType==='touch'&&e.clientX<innerWidth*.5&&!moveTouch){
   moveTouch=[e.pointerId,e.clientX,e.clientY];stick.style.left=e.clientX+'px';stick.style.top=e.clientY+'px';knob.style.transform='';stick.style.display='block';
  }else if(!drag)drag=[e.pointerId,e.clientX,e.clientY,performance.now(),0,e.pointerType,e.button];
 };
 render.domElement.onpointermove=e=>{
  if(moveTouch?.[0]===e.pointerId){
   const dx=e.clientX-moveTouch[1],dy=e.clientY-moveTouch[2],len=Math.hypot(dx,dy);
   const mag=Math.max(0,Math.min(1,(len-5)/39)),gain=len?mag/len:0,visual=len?Math.min(1,44/len):0;
   stickX=dx*gain;stickY=-dy*gain;knob.style.transform='translate('+dx*visual+'px,'+dy*visual+'px)';return;
  }
  if(drag?.[0]!==e.pointerId)return;
  assist?.look();orbitYaw-=(e.clientX-drag[1])*.006;orbitPitch=Math.max(-1.53,Math.min(1.53,orbitPitch-(e.clientY-drag[2])*.006));
  drag[4]+=Math.abs(e.clientX-drag[1])+Math.abs(e.clientY-drag[2]);drag[1]=e.clientX;drag[2]=e.clientY;if(encounter)host.aimInput(currentAim(false),aimAssist);
 };
 let fight=null;
 const queueAttack=source=>{if(fight){fight.book.clearInput();fight.action(1);return;}if(encounter)attackQueued??=source;};
 const endPointer=e=>{if(moveTouch?.[0]===e.pointerId)clearStick();if(drag?.[0]!==e.pointerId)return;
  const [,x,y,started,travel,kind,button]=drag;drag=null;
  // Original input contract: short non-touch click, not a camera drag or cancelled pointer.
  if(e.type==='pointerup'&&kind!=='touch'&&button===0&&travel+Math.abs(e.clientX-x)+Math.abs(e.clientY-y)<6&&performance.now()-started<350)queueAttack('mouse');
 };
 render.domElement.onpointerup=render.domElement.onpointercancel=render.domElement.onlostpointercapture=endPointer;
 function currentAim(held=true){const [x,z]=worldMove(),n=Math.hypot(x,z);if(held&&n>.3)return [x/n,0,z/n];const pitch=Math.max(-1.2,Math.min(1.2,orbitPitch-restPitch)),cp=Math.cos(pitch),[fx,fz]=host.viewDirection(orbitYaw,0,1);return [fx*cp,Math.sin(pitch),fz*cp];}
 if(wand){for(const [fragment,name] of [[2,'Nova (25 MP)'],[3,'Thunder (25 MP)']]){const b=document.createElement('button');b.textContent=name;b.onclick=()=>{message=host.aimedSkillCommand({mana:25,blocks:[[fragment,100,1,4,4,0,0]],direction:currentAim(),assist:aimAssist})?name+' accepted':name+' rejected';};document.querySelector('#actions').append(b);}}
 if(isolated){const b=document.createElement('button');b.id='aimed-combo';b.textContent='Aimed combo';b.onclick=()=>{message=host.aimedSkillCommand({blocks:[[1,50,1,4,3,0,0],[1,50,1,3,5,1,0]],direction:currentAim(),assist:aimAssist})?'Aimed accepted':'Aimed rejected';};document.querySelector('#actions').append(b);const assist=document.createElement('button');assist.textContent='Aim assist: On';assist.onclick=()=>{aimAssist=!aimAssist;assist.textContent='Aim assist: '+(aimAssist?'On':'Off');host.aimInput(currentAim(false),aimAssist);};document.querySelector('#actions').append(assist);}
 const requestDodge=()=>{if(fight)return fight.action(3);let [x,z]=worldMove();if(Math.hypot(x,z)<=.3)[x,z]=host.viewDirection(orbitYaw,0,-1);return host.dodge(x,-z);};
 if(isolated){const b=document.createElement('button');b.id='dodge';b.textContent='Dodge';b.onclick=()=>{message=requestDodge()?'Dodge requested':'Dodge rejected';};document.querySelector('#actions').append(b);}
 addEventListener('keydown',e=>{if(fight?.book.isOpen()||document.querySelector('#worldMap:not([hidden]),#bag:not([hidden]),#travel:not([hidden]),#speech:not([hidden])')||e.target?.closest?.('input, select, textarea, [contenteditable]'))return;const key=e.key.toLowerCase();keys.add(key);if(e.code==='KeyJ'&&!e.repeat)queueAttack('keyboard');if(key.startsWith('arrow'))e.preventDefault();if(e.code==='Space'&&!e.repeat){e.preventDefault();jump=true;}if((encounter||fight)&&(e.code==='ShiftLeft'||e.code==='ShiftRight')&&!e.repeat)requestDodge();});
 addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
 const releaseInput=()=>{keys.clear();padPointers.clear();jump=false;attackQueued=null;drag=null;clearStick();};
 addEventListener('blur',releaseInput);document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseInput();});
 for(const b of document.querySelectorAll('[data-key]')){b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);padPointers.set(e.pointerId,b.dataset.key);};b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>padPointers.delete(e.pointerId);}
 document.querySelector('#run').onclick=()=>{sprint=!sprint;document.querySelector('#run').textContent=sprint?'Walk':'Run';};document.querySelector('#jump').onclick=()=>{jump=true;};document.querySelector('#save').onclick=()=>{try{const world=host.save();storage.setItem(saveKey,world);if(fight)storage.setItem(saveKey+'.combat',JSON.stringify({world,combat:fight.snapshot()}));message='Saved';}catch(e){message=String(e);}};document.querySelector('#load').onclick=async()=>{try{const world=storage.getItem(saveKey)||'',restored=host.restore(world);if(restored&&fight){const saved=JSON.parse(storage.getItem(saveKey+'.combat')||'null');await fight.restore(saved?.world===world?saved.combat:null);}message=restored?'Restored':'No compatible save';if(restored){attackQueued=null;studio?.reset();assist?.reset();combat?.resetLiveEvidence();previousSim=null;acc=0;}economyPanel.dataset.key='';refreshEconomy();}catch(e){message=String(e);}};
 loading.step(.84);
 const hud=outerRegion?await (await import('./region-hud.mjs')).mountRegionHud({
  townData,regionTerrain,presentation,host,assets:await checked(new URL('hud.json',dir)).then(r=>r.json()),interaction,economyButton,gatherButton,
  notify:text=>message=text,jump:()=>{jump=true;},attack:()=>queueAttack('touch'),dodge:requestDodge,run:value=>{sprint=value;},collect:()=>host.encounterCommand(2),product:!diagnostic,releaseInput:()=>{releaseInput();sprint=false;}
 }):null;
 if(outerRegion&&!diagnostic){
  assist=(await import('./platform/web/sparring/view.mjs')).createViewAssist();
  fight=await (await import('./platform/web/sparring/world.mjs')).openWorldCombat({
  mark:hud.mark,notify:text=>message=text,
  T,render,scene,camera,host,studio,openStudioPreview:studioModule.openStudioPreview,equipment:{Loader,checked},releaseInput,aim:currentAim,storage,saveKey,
  residents:targets.filter(t=>t.kind===4),profileOf:id=>profiles.get(id)
  });
  loading.step(.92);await fight.prepare();
 }
 // The player's hair, and its choice in the product menu.
 const travel=document.querySelector('#travel'),drawer=travel?.querySelector('.system-menu-body');let hairMenu=null,taste=null;
 if(studio&&outerRegion&&!diagnostic){
  const hair=(await import('./player-look.mjs')).openPlayerHair(storage,saveKey+'.hair');
  studio.actor.setHair(hair.value,{near:true});hair.dress(studio.actor).catch(e=>console.warn('Outfit unavailable',e));if(drawer)hairMenu=Object.assign(hair,hair.mount(drawer,studio.actor,()=>!travel.hidden));
  taste=(await import('./camera-taste.mjs')).openCameraTaste(storage,saveKey+'.camera');const tilt=by=>{restPitch-=by;orbitPitch-=by;};tilt(taste.value.pitch*Math.PI/180);if(drawer){taste.mount(drawer,tilt);pace?.mount(drawer);}
 }
 loading.step(.96);
 let last=performance.now(),acc=0,previousSim=null,opened=0;
 // The curtain rises on a finished picture: the ground and the houses nearby.
 const reveal=now=>{opened||=now;if((!chunks||chunks.settled||now-opened>6000)&&now-opened>250)loading.done();};
 function frame(now){
  if(disposed)return;
  try{const frameDt=Math.min(.1,(now-last)/1000);acc=Math.min(.1,acc+frameDt);last=now;let p=host.state();
   if(assist){if(drag)assist.look();assist.input(...localMove(),orbitYaw);}
   while(acc>=1/60){if(attackQueued){lastAttackSource=attackQueued;attackQueued=null;attackRequests++;if(host.encounterCommand(1,0)){attackAccepted++;message='Attack accepted';}else message='Attack rejected';}previousSim=p;const [mx,mz]=worldMove();p=fight?fight.step(p,mx,mz,sprint||keys.has('shift'),jump):host.step(mx,-mz,sprint||keys.has('shift'),jump);jump=false;acc-=1/60;}
   const c=combat?host.encounter():null,roster=combat?host.encounterRoster():[];
   const dodge=encounter?host.dodgeState():null,reaction=encounter?host.reactionState():null,aim=encounter?host.aimState():null;
   const support=fullPose?host.encounterPoseSupport():0;
   const nearbyEnemy=outerRegion&&c&&Math.hypot(c[5]-p[0],c[7]-p[2])<65;
   const evaluated=livePose||nearbyEnemy?host.encounterLivePose():null;
   if(c)combat.update(p,c,frameDt,roster,host.encounterFocus(),dodge,reaction,pose?host.encounterPoseHeading():null,support,evaluated);
   const telling=status.dataset.ready!=='true'||report.due(now,message);
   if(telling&&(livePose||outerRegion))report.write({livePoseParts:evaluated?.[0]??0});
   if(telling&&fullPose)report.write({poseSupport:support});
   const playerPose=studio?.update(p,frameDt,c&&c[8]>=0&&(!aim?.[0]||aim[7]===1)?combat.swing(c[8]):fight?.swing()??null,aim?.[0]?Math.atan2(aim[2],aim[4]):c&&c[8]>=0?Math.atan2(c[5]-p[0],c[7]-p[2]):fight?.face??facePartner(p,frameDt)??faceViewer(p,frameDt),previousSim,Math.min(1,acc*60))??0;
   hairMenu?.update();fight?.render(p,frameDt);
   marker.position.set(p[0],p[1]+.86,p[2]);
   if(assist){
    const v=assist.update(frameDt,p,orbitYaw,fight?.focus(p)??null);orbitYaw=v.yaw;const f=taste?.frame(v)??v;host.frameCamera(f.boom,f.pivot,f.fov);
    if(Math.abs(camera.fov-f.fov)>1e-3){camera.fov=f.fov;camera.updateProjectionMatrix();}
   }
   const view=host.camera(orbitYaw,orbitPitch,screenSize.width/Math.max(1,screenSize.height),frameDt);camera.position.set(...view.slice(0,3));camera.lookAt(...view.slice(3,6));if(studio)studio.actor.group.visible=!view[7];marker.visible=!view[7]&&(!studio||showBounds);
   const nextDpr=paced?pace.update(frameDt):dprCap();
   if(nextDpr!==dprNow){dprNow=nextDpr;render.setPixelRatio(dprNow);viewWidth=0;}
   if(viewWidth!==screenSize.width||viewHeight!==screenSize.height){viewWidth=screenSize.width;viewHeight=screenSize.height;render.setSize(viewWidth,viewHeight);camera.aspect=viewWidth/viewHeight;camera.updateProjectionMatrix();}
   if(town){updateResidents(p,frameDt).catch(e=>{message='Resident presentation: '+String(e);});faces(p,now,frameDt);const id=present(),target=targets.find(t=>t.id===id);put(interaction,'disabled',!target);put(interaction,'textContent',target?'Interact · '+target.name:'Interact');if(!target)put(dialogue.style,'display','none');}
   const interiorMode=interior?.update(now/1000)??0;
   if(town&&now>=nextEconomyRefresh){refreshEconomy();nextEconomyRefresh=now+200;}
   regionTerrain?.update(p);chunks?.update(p);roads?.update(p);if(chunks?.error||roads?.error)message=chunks?.error||roads?.error;
   if(c&&telling){report.write({attackRequests:String(attackRequests),attackAccepted:String(attackAccepted),attackSource:lastAttackSource,aimActive:String(aim?.[0]??0),aimTarget:String(aim?.[1]??0),aimStage:String(aim?.[5]??0),approach:String(aim?.[6]??0),fragment:String(aim?.[7]??0),enemyTotalHp:String(roster.reduce((n,r)=>n+r[1],0)),reaction:String(reaction?.[0]??0),reactionAge:String(reaction?.[1]??0),reactionLocked:String(reaction?.[3]??0),dodgeTicks:String(dodge?.[0]??0),evading:String(dodge?.[1]??0),dodgeCooldown:String(dodge?.[2]??0),dodgeBuffer:String(dodge?.[3]??0)});const drop=roster.find(r=>r[0]===host.encounterFocus(2));report.write({actorCount:String(roster.length),livingCount:String(roster.filter(r=>r[1]>0).length),focusId:String(host.encounterFocus()),dropX:String(drop?.[3]??c[5]),dropZ:String(drop?.[5]??c[7]),pendingDrop:String(roster.filter(r=>r[1]===0&&!r[7]).length),hp:String(c[0]),mp:String(c[1]),enemyHp:String(c[3]),enemyX:String(c[5]),enemyZ:String(c[7]),playerPhase:String(c[8]),enemyPhase:String(c[9]),loot:String(c[10]),canAttack:String(c[11]),canMana:String(c[12]),canCollect:String(c[13]),enemyMeshes:String(combat.count)});}
   hud?.update(p,fight?[fight.player().hp]:c,orbitYaw,message);
   presentation?.update(p,orbitYaw,(chunks?.count??0)+(roads?.count??0));
   render.render(scene,camera);if(query.get('grade')!=='0')presentation?.finish();fight?.after();
   if(telling){
    if(studio?.equipped)report.write({playerEquipment:studio.equipped.ids,playerEquipmentDraws:studio.equipped.draws,playerEquipmentChanges:studio.equipped.changes,playerEquipmentRecords:studio.equipped.records,playerEquipmentActiveDraws:studio.equipped.activeDraws,playerEquipmentActiveChanges:studio.equipped.activeChanges});
    if(combat&&(livePose||outerRegion))report.write({liveActionDraws:combat.liveActionDraws,liveActionChanges:combat.liveActionChanges});
    report.write({outerTiles:String(presentation?.outer?.tiles??0),outerNear:String(presentation?.outer?.near??0),outerDraws:String(presentation?.outer?.draws??0),outerNearDraws:String(presentation?.outer?.nearDraws??0),outerSubmittedTriangles:String(presentation?.outer?.nearSubmittedTriangles??0),townSubmittedTriangles:String(chunks?.submittedTriangles??0),townSubmittedDraws:String(chunks?.submittedDraws??0),townSplitParts:String(chunks?.splitParts??0),cameraX:String(camera.position.x),cameraY:String(camera.position.y),cameraZ:String(camera.position.z),underwaterSurface:String(presentation?.underwaterSurface??-1e6),outerSeamTriangles:String(presentation?.outer?.seamTriangles??0),outerTriangles:String(presentation?.outer?.triangles??0),outerLoads:String(presentation?.outer?.loads??0),outerEvictions:String(presentation?.outer?.evictions??0),regionTiles:String(regionTerrain?.count??0),regionCoarseTiles:String(regionTerrain?.coarseCount??0),regionCoveredTiles:String(regionTerrain?.coveredTiles??0),regionTriangles:String(regionTerrain?.triangles??0),regionCached:String(regionTerrain?.cached??0),pixelRatio:String(render.getPixelRatio()),shadowResolution:String(presentation?.shadowResolution??0),sourceTreeRange:String(presentation?.treeRange??0),sourceRockRange:String(presentation?.rockRange??0),sourceFarTriangles:String(presentation?.farTriangles??0),riverMeshes:String(presentation?.riverMeshes??0),sourceTrees:String(presentation?.treeCount??0),nearTrees:String(presentation?.nearTrees??0),sourceRocks:String(presentation?.rockCount??0),highlandParts:String(presentation?.highlandParts??0),highlandMeshes:String(presentation?.highlandMeshes??0),highlandDraws:String(presentation?.highlandDraws??0),highlandMaterials:String(presentation?.highlandMaterials??0),grassBatches:String(presentation?.grassBatches??0),sourceRender:String(+!!presentation),sourceTextures:String(presentation?.textures??0),sourceTownMaterials:String(townSurfaces?.materialCount??0),smithyGroundingMeshes:String(townSurfaces?.groundingMeshes??0),smithyGroundingDraws:String(townSurfaces?.groundingDraws??0),sourceKitMaterials:String(townSurfaces?.kitMaterials??0),sourceKitTextures:String(townSurfaces?.kitTextures??0),sourceKitApplied:String(townSurfaces?.kitApplied??0),sourceKitDraws:String(townSurfaces?.kitDraws??0),sourceTownApplied:String(townSurfaces?.applied??0),roadChunks:String(roads?.count??0),roadChunkTotal:String(roads?.total??0),roadApplied:String(townSurfaces?.appliedExtra??0),worldLightSources:String(presentation?.lightSources??0),worldActiveLights:String(presentation?.lights??0),worldHour:String(presentation?.hour??0),worldDay:String(presentation?.day??0),ready:'true',rig:String(studio?.actor.bones.length??0),clothed:String(studio?1:0),pose:String(playerPose),visualY:String(studio?.diagnostics.visualY??p[1]),renderY:String(studio?.diagnostics.renderY??p[1]),wristGap:String(studio?.diagnostics.wristGap??0),plantedHands:String(studio?.diagnostics.plantedHands??0),tilt:String(studio?.diagnostics.tilt??0),traversalKind:studio?.diagnostics.kind??'',residents:String(residentViews.size),nearby:String(town?host.nearby():0),chunks:String(chunks?.count??0),chunkTotal:String(chunks?.total??0),chunkResidentBytes:String(chunks?.residentBytes??0),chunkWantedBytes:String(chunks?.wantedBytes??0),renderTriangles:String(render.info.render.triangles),gpuGeometries:String(render.info.memory.geometries),gpuTextures:String(render.info.memory.textures),chunkWanted:String(chunks?.wanted??0),chunkLoads:String(chunks?.loads??0),chunkEvictions:String(chunks?.evictions??0),chunkGpuGeometryReleases:String(chunks?.gpuGeometryReleases??0),chunkIds:chunks?.ids??'',interior:String(interiorMode),detailResident:String(+!!interior?.loaded),detailCount:String(interior?.count??0),ik:String(studio?.contactCount??0),meshes:String(meshes),tick:String(p[3]),x:String(p[0]),y:String(p[1]),z:String(p[2]),ground:String(p[8]),swim:String(p[10]),slide:String(p[11]),mantle:String(p[12]),sp:String(p[9]),fps:String(1/Math.max(frameDt,.000001)),drawCalls:String(render.info.render.calls),boom:String(view[6]),yaw:String(orbitYaw),message});status.textContent=label+' · C++/WASM · '+(p[12]===2?'climb':p[12]?'mantle':p[11]?'slide':p[10]?'swim':p[8]?'ground':'air')+'\n'+p.slice(0,3).map(n=>n.toFixed(2)).join(', ')+' | SP '+p[9].toFixed(1)+(mode==='lab'?' | FPS '+Math.round(1/Math.max(frameDt,.000001)):'')+' | tick '+p[3]+' | '+message;
   }
   if(loading.open)reveal(now);
   requestAnimationFrame(frame);
  }catch(e){status.dataset.ready='false';status.textContent=String(e);loading.fail(e);host.close();}
 }
 requestAnimationFrame(frame);addEventListener('pagehide',e=>{if(!e.persisted){disposed=true;chunks?.dispose();roads?.dispose();townSurfaces?.dispose();interior?.dispose();for(const v of residentViews.values())v.actor.dispose();studio?.equipped?.dispose();studio?.actor.dispose();combat?.dispose();regionTerrain?.dispose();presentation?.dispose();render.dispose();host.close();}});
}catch(e){status.dataset.ready='false';status.textContent=String(e);loading.fail(e);console.error(e);}

}
export function startRegion({wasmBytes,saveStore}={}){return startRuntime({profile:regionProfile,wasmBytes,saveStore});}

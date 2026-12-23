import {createTrainingDefinitions} from './src/entities/character/training-weapons.js';
import {createSerneldItems} from './src/core/serneld-content.js';
import {sourceMap} from './render/map.mjs';
import {put} from './dom.mjs';

const items={...createTrainingDefinitions(),...createSerneldItems()};

export function renderEquipment(panel,e,command){
 const action=(name,fn,disabled=false)=>{
  const b=document.createElement('button');b.textContent=name;b.disabled=disabled;b.onclick=fn;
  panel.append(b);
 };
 action('닫기',()=>panel.style.display='none');
 if(e.smith&&!e.equipment.some(row=>row[3]))action('대장간 물품 보기',()=>command(4,e.smith,0,0));
 for(const [record,id,slot,price] of e.equipment){
  const name=items[id]?.name??id;
  if(price)action(name+' · 구매 '+price+' 은화',()=>command(5,e.smith,record,price),price>e.silver);
  else action(name+(slot?' · 해제':' · 장착'),()=>command(slot?7:6,0,record,0));
 }
}

// Bind the original HUD controls to one shared region session.
// No simulation state or separate encounter inventory lives here.
export function mountRegionHud({townData,regionTerrain,presentation,host,assets,interaction,economyButton,gatherButton,attack,dodge,jump,notify,run,collect,product=false,releaseInput=()=>{}}){
 const el=id=>document.getElementById(id);
 const style=document.createElement('style');
 style.textContent=assets.styles+`
 #pad,#actions,#status[data-ready=true]{display:none}
 #world-actions{position:fixed;display:flex;gap:6px;right:14px;top:14px;align-items:center}
 #world-actions button,#context-action{padding:9px 14px;font-size:13px;color:white}
 #context-action{position:fixed;bottom:24%;left:50%;transform:translateX(-50%)}
 #route-map{position:fixed;top:var(--ui-top);left:var(--ui-edge);padding:0}
 #world-guide{position:fixed;top:calc(var(--ui-map-size) + var(--ui-top) + 6px);left:var(--ui-edge);color:white;text-shadow:0 1px 4px #122618,0 0 8px #152519;pointer-events:none;font-weight:600;line-height:1.6}
 #world-guide span{display:inline-block;margin-right:6px}
 #world-notice{position:fixed;top:16%;left:50%;transform:translateX(-50%);padding:7px 13px;pointer-events:none}
 #world-notice:empty{display:none}
 /* Blurring what lies behind each button means blurring a moving picture again
    every frame, eight times over. Phones get plain tinted glass. */
 @media(pointer:coarse){:root{--ui-glass-filter:none;--ui-glass-wash:rgba(34,46,46,.34)}}
 #worldMap[hidden],#mapTravelBtn[hidden]{display:none!important}
 #travel[hidden],#bag[hidden],#skillWorkbench[hidden]{display:none!important}
 #economy-panel,#town-dialogue{z-index:6}
 #economy-panel button:disabled{opacity:.5}
 #economy-panel button{margin:4px;display:block;padding:7px 12px;color:#fff;background:#ffffff1a}
 @media(max-width:600px){#world-guide{font-size:12px;left:10px}#world-actions{right:8px;top:9px;gap:3px}#world-actions button{padding:8px;font-size:12px}.hud-vitals{left:12px;transform:none}}
 `;
 document.head.append(style);
 if(product){
  el('jump').remove();
  document.querySelector('body > canvas').id='view';
  document.body.insertAdjacentHTML('beforeend',assets.icons+assets.controls+assets.worldMap);
  for(const id of ['atk','jump','sprint'])el(id).hidden=false;
  el('jump').onpointerdown=e=>{if(e.button===0){e.preventDefault();jump();}};
  el('jump').onclick=e=>{if(e.detail===0)jump();};
  document.body.insertAdjacentHTML('beforeend','<output id="world-notice" class="ui-hud-surface pill"></output><button id="context-action" class="ui-hud-surface pill" hidden></button>');
  economyButton.onclick=bindRegionBag(host,townData,assets.thumbnails,releaseInput,notify);
  el('speechDismiss').onclick=()=>el('speech').hidden=true;
  el('bagBtn').onclick=()=>economyButton.click();
  el('tpBtn').onclick=()=>{releaseInput();el('travel').hidden=false;};
  const close=()=>el('travel').hidden=true;
  el('travel').querySelector('.close').onclick=close;
  el('travel').querySelector('.system-menu-shade').onclick=close;
  for(const [id,text] of [['save','저장'],['load','불러오기']]){
   const button=el(id);button.textContent=text;button.className='pill hud-btn';
   button.title=text;button.className='system-menu-link';button.addEventListener('click',close);el('travel').querySelector('.system-menu-body').append(button);
  }
  el('perf').onclick=()=>el('perf').classList.toggle('min');
 }else{
 document.title='세른벨드';
 document.body.insertAdjacentHTML('beforeend',assets.icons+`
 <button id="${product?'hudMapOpen':'route-map'}" class="hud-map hud-map-button" ${product?'aria-controls="worldMap" aria-haspopup="dialog"':''} aria-label="${product?'전체 지도 열기':'안내 목적지 변경'}" title="${product?'전체 지도 열기 · M':'눌러서 목적지 변경'}">${assets.map}</button>
 <div id="world-guide"><span>↑</span><b></b><div></div></div>
 <div id="world-actions"></div><output id="world-notice" class="ui-hud-surface pill"></output>
 <div class="hud-vitals"><span class="hud-vitals-kicker">체력</span><div id="hp" class="hp"></div></div>
 <button id="context-action" class="ui-hud-surface pill" hidden></button>
 <button id="atk" aria-label="공격"></button><button id="sprint" aria-label="회피 및 달리기"></button>`);
 for(const [button,name] of [[economyButton,'가방'],[el('save'),'저장'],[el('load'),'불러오기']]){
  button.className='ui-hud-surface pill';button.textContent=name;el('world-actions').append(button);
 }
 for(const [id,icon,title] of [['jump','jump','점프 · Space'],['sprint','dodge','회피 및 달리기 · Shift'],['atk','attack','공격 · J']]){
  const b=el(id);b.className=id+' pill';b.title=title;b.setAttribute('aria-label',title);
  b.innerHTML='<svg class="hud-icon" viewBox="0 0 24 24"><use href="#hud-'+icon+'"/></svg>';
  document.body.append(b);
 }
 }
 document.title='세른벨드';
 const initial=host.state(),player={pos:{x:initial[0],z:initial[2]},yaw:0};
 const {map,fullMap}=sourceMap(el('miniMap'),townData,regionTerrain.heights,presentation.mapMask,host,product?player:null,releaseInput);
 const toggleMap=()=>{if(fullMap.isOpen())fullMap.close();else{releaseInput();fullMap.open();}};
 const routes=[null,...townData.economy.nodes.slice(0,1).map(n=>({...n,name:townData.economy.items[n.item-1].name})),
  ...[townData.economy.vendor,townData.economy.smith].map(id=>townData.targets.find(t=>t.id===id))];
 let route=0;
 if(product)el('hudMapOpen').onclick=toggleMap;
 else el('route-map').onclick=()=>{route=(route+1)%routes.length;map.lastDraw=-Infinity;};
 const sprint=el('sprint'),context=el('context-action'),guide=el('world-guide'),hp=el('hp');
 const cells=Array.from({length:10},()=>hp.appendChild(document.createElement('i')));
 // A second finger produces no click while the first one steers.
 el('atk').onpointerdown=e=>{if(e.button===0){e.preventDefault();attack();}};
 el('atk').onclick=e=>{if(e.detail===0)attack();};
 sprint.onpointerdown=e=>{sprint.setPointerCapture(e.pointerId);dodge();run(true);};
 sprint.onpointerup=sprint.onpointercancel=sprint.onlostpointercapture=()=>run(false);
 window.addEventListener('blur',()=>run(false));
 addEventListener('keydown',e=>{
  if(document.body.classList.contains('skill-editing'))return;
  if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.target.closest?.('input,textarea,[contenteditable]'))return;
  if(product&&e.code!=='Escape'&&(!el('speech').hidden||!el('travel').hidden||(!el('bag').hidden&&e.code!=='KeyI')))return;
  if(product&&e.code==='KeyM'){e.preventDefault();toggleMap();return;}
  if(fullMap?.isOpen()){if(e.code==='Escape')fullMap.close();return;}
  if(e.code==='KeyI')economyButton.click();
  if(e.code==='KeyE'&&!context.hidden)context.click();
  if(e.code==='Escape'){if(product){el('travel').hidden=true;el('bag').hidden=true;el('speech').hidden=true;}el('economy-panel').style.display='none';el('town-dialogue').style.display='none';}
 });
 let last='',timer,looted=false;
 function notice(text){
  clearTimeout(timer);el('world-notice').textContent=text;
  timer=setTimeout(()=>el('world-notice').textContent='',2200);
 }
 return {mark(name,x,z){if(fullMap)fullMap.target={name,x,z};},update(p,c,yaw,message){
  player.pos.x=p[0];player.pos.z=p[2];player.yaw=yaw;
  fullMap?.update(performance.now());
  const destination=product?(fullMap.target?{name:fullMap.target.name,position:[fullMap.target.x*1000,0,fullMap.target.z*1000]}:null):routes[route],pos=destination?.position;
  const x=pos?pos[0]/1000:(c?.[5]??p[0]),z=pos?pos[2]/1000:(c?.[7]??p[2]);
  const dx=x-p[0],dz=z-p[2],distance=Math.hypot(dx,dz);
  map.target=product||!c?(destination?{x,z}:null):!destination&&c[10]?null:{x,z};
  map.update({pos:{x:p[0],z:p[2]},yaw},performance.now());
  const time=Math.floor(presentation.hour*60);
  const clock=[Math.floor(time/60),time%60].map(n=>String(n).padStart(2,'0')).join(':');put(el('miniMapTime'),'textContent',clock);
  if(product){
   el('hudRail').classList.toggle('hud-rail--perf',!!destination);
   put(el('clock'),'textContent',clock);
   put(el('goal'),'textContent',destination?destination.name+' · '+Math.round(distance)+'m':'');
  }else{
  guide.firstElementChild.style.transform='rotate('+(Math.atan2(dx,-dz)+yaw)+'rad)';
  guide.firstElementChild.style.display=map.target?'inline-block':'none';
  guide.querySelector('b').textContent=destination?destination.name+' · '+Math.round(distance)+'m':product||!c?'지도 · M':c[10]?'유골 조각 × '+c[10]:(c[3]?'유골 검병':'전리품')+' · '+Math.round(distance)+'m';
  guide.lastElementChild.textContent=!c?'':!c[0]?'쓰러짐':product?'':Math.hypot(c[5]-p[0],c[7]-p[2])<25&&c[3]?'체력 '+Math.ceil(c[3])+' / '+c[4]:p[3]<600?'지도 눌러 목적지 변경':'';
  }
  hp.hidden=!c;
  if(c){
   hp.classList.toggle('full',c[0]>=100);
   cells.forEach((cell,i)=>cell.style.setProperty('--f',Math.max(0,Math.min(100,c[0]*10-i*100))+'%'));
  }
  const action=c?.[13]?collect:!gatherButton.disabled?()=>gatherButton.click():!interaction.disabled?()=>interaction.click():null;
  put(context,'hidden',!!(!action||product&&(!el('bag').hidden||!el('speech').hidden||!el('travel').hidden||!el('skillWorkbench').hidden)));context.onclick=action;
  if(action)put(context,'textContent','E  '+(c?.[13]?'유골 조각 줍기':!gatherButton.disabled?'채집':interaction.textContent.replace('Interact · ','대화 · ')));
  if(c?.[10]&&!looted)notice('유골 조각 × '+c?.[10]+' 획득');
  looted=!!c?.[10];
  if(message!==last){
   last=message;
   const label={Saved:'저장했어',Restored:'불러왔어','No compatible save':'불러올 저장이 없어',Gathered:'채집 완료','Trade complete':'가방을 갱신했어','Trade rejected':'지금은 할 수 없어'}[message]??(/^[가-힣]/.test(message)?message:null);
   if(label)notice(label);
  }
 }};
}

// Project the live ledger into the original catalog, detail and action elements.
export function bindRegionBag(host,content,thumbnails,releaseInput,notify){
 const bag=document.getElementById('bag'),q=s=>bag.querySelector(s);
 const grid=q('.bag-grid'),info=q('.bag-info'),buttons=q('.bag-detail .bag-actions');
 const node=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;};
 let filter='all',order='rarity',selected=null;
 function update(){
  if(bag.hidden)return;
  const e=host.economy(),rows=[];
  q('.currency-amount').textContent=e.silver;
  const trade=(...args)=>{notify(host.economyCommand(e.revision,...args)?'Trade complete':'Trade rejected');update();};
  for(const [record,id,slot,price] of e.equipment){
   const item=items[id];
   rows.push({key:'w'+record,id,record,name:item?.name??id,desc:item?.desc,kind:'weapon',slot,qty:1,
    actions:[[price?'구매 · '+price+' 은화':slot?'해제':'장착',()=>price?trade(5,e.smith,record,0,price):trade(slot?7:6,0,record,0,0),price>e.silver]]});
  }
  for(const [record,owner,item,quality,qty] of e.lots){
   const def=content.economy.items[item-1],actions=[];
   for(const [npc,,buy,sell] of e.offers.filter(o=>o[1]===item&&o[4]&&(owner===1?o[3]>0:o[0]===owner&&o[2]>0))){
    const purchase=owner!==1,price=purchase?buy:sell;
    actions.push([(purchase?'구매':'판매')+' · '+price+' 은화',()=>trade(purchase?2:3,npc,record,1,price),purchase&&price>e.silver]);
   }
   if(owner===1||actions.length)rows.push({key:'m'+record,record,id:def?.id,name:def?.name??item,qty,kind:'material',desc:'품질 '+quality,actions});
  }
  const visible=rows.filter(r=>filter==='all'||r.kind===filter);
  if(order==='recent')visible.sort((a,b)=>b.record-a.record);
  const image=r=>{
   const img=document.createElement('img');img.alt='';
   if(thumbnails[r.id])img.src=thumbnails[r.id];
   else if(items[r.id]?.icon?.svgPath)img.src='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="'+items[r.id].icon.svgPath+'" fill="none" stroke="#d8dee4" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>');
   return img;
  };
  grid.replaceChildren(...visible.map(r=>{
   const b=node('button','slot','');b.setAttribute('aria-pressed',String(selected===r.key));b.setAttribute('aria-label',r.name);
   b.append(image(r),node('span','bag-item-name',r.name),node('span','bag-item-count',r.qty));
   if(r.slot)b.append(node('span','bag-equipped','장착'));
   b.onclick=()=>{selected=r.key;bag.dataset.page='detail';update();};return b;
  }));
  q('.bag-empty').hidden=!!visible.length;
  const r=visible.find(v=>v.key===selected);
  q('.bag-detail-title').textContent=r?.name??'';
  info.replaceChildren();buttons.replaceChildren();buttons.hidden=true;
  if(!r){bag.dataset.page='list';info.append(node('p','','아이템을 선택해 줘.'));return;}
  const preview=node('div','bag-item-preview','');preview.append(image(r));
  info.append(preview,node('h3','',r.name),node('p','',r.desc??''));
  for(const [label,fn,disabled] of r.actions){
   const b=node('button','bag-primary',label);b.disabled=!!disabled;b.onclick=fn;buttons.hidden=false;buttons.append(b);
  }
 }
 q('.bag-back').onclick=()=>{if(bag.dataset.page==='detail'){selected=null;update();}else bag.hidden=true;};
 const options=q('#bagSortOptions');
 q('#bagSort').onclick=()=>{options.hidden=!options.hidden;q('#bagSort').setAttribute('aria-expanded',String(!options.hidden));};
 for(const b of bag.querySelectorAll('[data-ui-filter],[data-bag-sort]'))b.onclick=()=>{
  if(b.dataset.uiFilter)filter=b.dataset.uiFilter;
  else{order=b.dataset.bagSort;options.hidden=true;q('#bagSort').setAttribute('aria-expanded','false');}
  for(const n of b.parentElement.querySelectorAll('button'))n.setAttribute('aria-pressed',String(n===b));
  selected=null;update();
 };
 return ()=>{releaseInput();bag.hidden=!bag.hidden;selected=null;update();};
}

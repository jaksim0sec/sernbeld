import {createTrainingDefinitions} from './src/entities/character/training-weapons.js';
import {createSerneldItems} from './src/core/serneld-content.js';
import {createTownV14Layout,TOWN_V14_LAYOUT,TOWN_V14_YAW,townProject} from './src/world/town-v14.js';

// The packer inserts the original class here with its layout and terrain dependencies.
export function sourceMap(canvas,meta,heights,mask,host,player,onClose){
 const GRID_N=meta.nx,CFG={cell:meta.cell/1000,seaLevel:0},HALF=-meta.origin[0]/1000;
 const World={mask,surfaceProvider:{waterLevel:host.water}};
 function sampleClamped(x,z){
  const u=Math.max(0,Math.min(GRID_N-1,(x+HALF)/CFG.cell));
  const v=Math.max(0,Math.min(GRID_N-1,(z+HALF)/CFG.cell));
  const i=Math.min(GRID_N-2,Math.floor(u)),j=Math.min(GRID_N-2,Math.floor(v));
  const a=u-i,b=v-j,k=j*GRID_N+i,h=heights;
  return (a+b<=1?h[k]+a*(h[k+1]-h[k])+b*(h[k+GRID_N]-h[k]):
   h[k+GRID_N+1]+(1-a)*(h[k+GRID_N]-h[k+GRID_N+1])+(1-b)*(h[k+1]-h[k+GRID_N+1]))/1000;
 }
 // SOURCE_MINIMAP
 const region={name:'세른벨드',townV14:createTownV14Layout()};
 const map=new Minimap(canvas,region);
 if(!player)return {map,fullMap:null};
 // Use the same terrain and town geometry as the minimap. Other source overlays
 // and authoritative waypoint discovery/travel are not connected yet.
 World.kaelPaths=region.townV14.streets.map(s=>({pts:s.worldPts,width:s.w}));
 const BUILDINGS=map.townBuildings,TERRACES=[],SKYLINE_BUILDINGS=[],PIERS=[];
 // SOURCE_WORLD_MAP
 const fullMap=new WorldMapPanel({player,region,onClose,onTravel:()=>{}});
 fullMap.discovered=()=>[];
 fullMap.refreshList=()=>{
  fullMap.els.count.textContent='발견 기능 미연결';
  fullMap.els.list.textContent='웨이포인트 발견 기능은 아직 이식되지 않았어.';
 };
 fullMap.els.travel.hidden=true;
 fullMap.root.querySelector('.world-map-aside-footer').textContent='실제 지역 지형과 마을 도로를 표시해. 웨이포인트 발견과 빠른 이동은 아직 연결되지 않았어.';
 return {map,fullMap};
}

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
export function mountRegionHud({townData,regionTerrain,presentation,host,assets,interaction,economyButton,gatherButton,attack,dodge,run,collect,product=false,releaseInput=()=>{}}){
 const el=id=>document.getElementById(id);
 const style=document.createElement('style');
 style.textContent=assets.styles+`
 #pad,#actions,#status[data-ready=true]{display:none}
 #world-actions{position:fixed;display:flex;gap:6px;right:14px;top:14px;align-items:center}
 #world-actions button,#context-action{padding:9px 14px;font-size:13px;color:white}
 #context-action{position:fixed;bottom:24%;left:50%;transform:translateX(-50%)}
 #route-map,#hudMapOpen{position:fixed;top:var(--ui-top);left:var(--ui-edge);padding:0}
 #world-guide{position:fixed;top:calc(var(--ui-map-size) + var(--ui-top) + 6px);left:var(--ui-edge);color:white;text-shadow:0 1px 4px #122618,0 0 8px #152519;pointer-events:none;font-weight:600;line-height:1.6}
 #world-guide span{display:inline-block;margin-right:6px}
 #world-notice{position:fixed;top:16%;left:50%;transform:translateX(-50%);padding:7px 13px;pointer-events:none}
 #world-notice:empty{display:none}
 #worldMap[hidden],#mapTravelBtn[hidden]{display:none!important}
 #economy-panel,#town-dialogue{z-index:6}
 #economy-panel button:disabled{opacity:.5}
 #economy-panel button{margin:4px;display:block;padding:7px 12px;color:#fff;background:#ffffff1a}
 @media(max-width:600px){#world-guide{font-size:12px;left:10px}#world-actions{right:8px;top:9px;gap:3px}#world-actions button{padding:8px;font-size:12px}.hud-vitals{left:12px;transform:none}}
 `;
 document.head.append(style);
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
 if(product)document.body.insertAdjacentHTML('beforeend',assets.worldMap);
 const initial=host.state(),player={pos:{x:initial[0],z:initial[2]},yaw:0};
 const {map,fullMap}=sourceMap(el('miniMap'),townData,regionTerrain.heights,presentation.mapMask,host,product?player:null,releaseInput);
 const toggleMap=()=>{if(fullMap.isOpen())fullMap.close();else{releaseInput();fullMap.open();}};
 const routes=[null,...townData.economy.nodes.slice(0,1).map(n=>({...n,name:townData.economy.items[n.item-1].name})),
  ...['starter-vendor-01','starter-smith-01'].map(id=>townData.targets.find(t=>t.identity===id))];
 let route=0;
 if(product)el('hudMapOpen').onclick=toggleMap;
 else el('route-map').onclick=()=>{route=(route+1)%routes.length;map.lastDraw=-Infinity;};
 const sprint=el('sprint'),context=el('context-action'),guide=el('world-guide'),hp=el('hp');
 const cells=Array.from({length:10},()=>hp.appendChild(document.createElement('i')));
 el('atk').onclick=attack;
 sprint.onpointerdown=e=>{sprint.setPointerCapture(e.pointerId);dodge();run(true);};
 sprint.onpointerup=sprint.onpointercancel=sprint.onlostpointercapture=()=>run(false);
 window.addEventListener('blur',()=>run(false));
 addEventListener('keydown',e=>{
  if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.target.closest?.('input,textarea,[contenteditable]'))return;
  if(product&&e.code==='KeyM'){e.preventDefault();toggleMap();return;}
  if(fullMap?.isOpen()){if(e.code==='Escape')fullMap.close();return;}
  if(e.code==='KeyI')economyButton.click();
  if(e.code==='KeyE'&&!context.hidden)context.click();
  if(e.code==='Escape'){el('economy-panel').style.display='none';el('town-dialogue').style.display='none';}
 });
 let last='',timer,looted=false;
 function notice(text){
  clearTimeout(timer);el('world-notice').textContent=text;
  timer=setTimeout(()=>el('world-notice').textContent='',2200);
 }
 return {update(p,c,yaw,message){
  player.pos.x=p[0];player.pos.z=p[2];player.yaw=yaw;
  fullMap?.update(performance.now());
  const destination=product?(fullMap.target?{name:fullMap.target.name,position:[fullMap.target.x*1000,0,fullMap.target.z*1000]}:null):routes[route],pos=destination?.position;
  const x=pos?pos[0]/1000:(c?.[5]??p[0]),z=pos?pos[2]/1000:(c?.[7]??p[2]);
  const dx=x-p[0],dz=z-p[2],distance=Math.hypot(dx,dz);
  map.target=product||!c?(destination?{x,z}:null):!destination&&c[10]?null:{x,z};
  map.update({pos:{x:p[0],z:p[2]},yaw},performance.now());
  const time=Math.floor(presentation.hour*60);
  el('miniMapTime').textContent=[Math.floor(time/60),time%60].map(n=>String(n).padStart(2,'0')).join(':');
  guide.firstElementChild.style.transform='rotate('+(Math.atan2(dx,-dz)+yaw)+'rad)';
  guide.firstElementChild.style.display=map.target?'inline-block':'none';
  guide.querySelector('b').textContent=destination?destination.name+' · '+Math.round(distance)+'m':product||!c?'지도 · M':c[10]?'유골 조각 × '+c[10]:(c[3]?'유골 검병':'전리품')+' · '+Math.round(distance)+'m';
  guide.lastElementChild.textContent=!c?'':!c[0]?'쓰러짐':product?'':Math.hypot(c[5]-p[0],c[7]-p[2])<25&&c[3]?'체력 '+Math.ceil(c[3])+' / '+c[4]:p[3]<600?'지도 눌러 목적지 변경':'';
  hp.hidden=!c;
  if(c){
   hp.classList.toggle('full',c[0]>=100);
   cells.forEach((cell,i)=>cell.style.setProperty('--f',Math.max(0,Math.min(100,c[0]*10-i*100))+'%'));
  }
  const action=c?.[13]?collect:!gatherButton.disabled?()=>gatherButton.click():!interaction.disabled?()=>interaction.click():null;
  context.hidden=!action;context.onclick=action;
  if(action)context.textContent='E  '+(c?.[13]?'유골 조각 줍기':!gatherButton.disabled?'채집':interaction.textContent.replace('Interact · ','대화 · '));
  if(c?.[10]&&!looted)notice('유골 조각 × '+c?.[10]+' 획득');
  looted=!!c?.[10];
  if(message!==last){
   last=message;
   const label={Saved:'저장했어',Restored:'불러왔어','No compatible save':'불러올 저장이 없어',Gathered:'채집 완료','Trade complete':'가방을 갱신했어','Trade rejected':'지금은 할 수 없어'}[message];
   if(label)notice(label);
  }
 }};
}

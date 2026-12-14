// Bind the original HUD controls to one shared region session.
// No simulation state or separate encounter inventory lives here.
export function mountRegionHud({assets,interaction,economyButton,gatherButton,attack,dodge,run,collect}){
 const el=id=>document.getElementById(id);
 const style=document.createElement('style');
 style.textContent=assets.styles+`
 #pad,#actions,#status[data-ready=true]{display:none}
 #world-actions{position:fixed;display:flex;gap:6px;right:14px;top:14px;align-items:center}
 #world-actions button,#context-action{padding:9px 14px;font-size:13px;color:white}
 #context-action{position:fixed;bottom:24%;left:50%;transform:translateX(-50%)}
 #world-guide{position:fixed;top:15px;left:16px;color:white;text-shadow:0 1px 4px #122618,0 0 8px #152519;pointer-events:none;font-weight:600;line-height:1.6}
 #world-guide span{display:inline-block;margin-right:6px}
 #world-notice{position:fixed;top:16%;left:50%;transform:translateX(-50%);padding:7px 13px;pointer-events:none}
 #world-notice:empty{display:none}
 #economy-panel,#town-dialogue{z-index:6}
 #economy-panel button{padding:7px 12px;color:#fff;background:#ffffff1a}
 @media(max-width:600px){#world-guide{font-size:12px;top:9px;left:10px}#world-actions{right:8px;top:9px;gap:3px}#world-actions button{padding:8px;font-size:12px}.hud-vitals{left:12px;transform:none}}
 `;
 document.head.append(style);
 document.title='세른벨드';
 document.body.insertAdjacentHTML('beforeend',assets.icons+`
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
 const sprint=el('sprint'),context=el('context-action'),guide=el('world-guide'),hp=el('hp');
 const cells=Array.from({length:10},()=>hp.appendChild(document.createElement('i')));
 el('atk').onclick=attack;
 sprint.onpointerdown=e=>{sprint.setPointerCapture(e.pointerId);dodge();run(true);};
 sprint.onpointerup=sprint.onpointercancel=sprint.onlostpointercapture=()=>run(false);
 window.addEventListener('blur',()=>run(false));
 addEventListener('keydown',e=>{
  if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.target.closest?.('input,textarea,[contenteditable]'))return;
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
  const dx=c[5]-p[0],dz=c[7]-p[2],distance=Math.hypot(dx,dz);
  guide.firstElementChild.style.transform='rotate('+(Math.atan2(dx,-dz)+yaw)+'rad)';
  guide.firstElementChild.hidden=!!c[10];
  guide.querySelector('b').textContent=c[10]?'유골 조각 × '+c[10]:(c[3]?'유골 검병':'전리품')+' · '+Math.round(distance)+'m';
  guide.lastElementChild.textContent=!c[0]?'쓰러짐':distance<25&&c[3]?'체력 '+Math.ceil(c[3])+' / '+c[4]:'';
  hp.classList.toggle('full',c[0]>=100);
  cells.forEach((cell,i)=>cell.style.setProperty('--f',Math.max(0,Math.min(100,c[0]*10-i*100))+'%'));
  const action=c[13]?collect:!gatherButton.disabled?()=>gatherButton.click():!interaction.disabled?()=>interaction.click():null;
  context.hidden=!action;context.onclick=action;
  if(action)context.textContent='E  '+(c[13]?'유골 조각 줍기':!gatherButton.disabled?'채집':interaction.textContent.replace('Interact · ','대화 · '));
  if(c[10]&&!looted)notice('유골 조각 × '+c[10]+' 획득');
  looted=!!c[10];
  if(message!==last){
   last=message;
   const label={Saved:'저장했어',Restored:'불러왔어','No compatible save':'불러올 저장이 없어',Gathered:'채집 완료','Trade complete':'거래 완료'}[message];
   if(label)notice(label);
  }
 }};
}

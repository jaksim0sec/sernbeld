import {compileSkill} from '../core/skill-engine.js';
import {skillFragments,productionSkillFragment,skillFragmentGrade,skillFragmentIcon,cycleFragmentProfile} from '../core/skill-fragments.js';
import {manaNatureProfiles,resolveManaNature} from '../core/mana-natures.js';
import {replayHudClass} from './combat-hud-effects.js';
import {createSkillRunner} from '../core/skill-runner.js';
import {validateCycle,slotSkillConfig,slotMana,previewLegacyCycle} from '../core/skill-cycle.js';
import {MAX_SKILL_ACTIONS,makeOrbitGradient} from './skill-orbit-model.js';
const icon=id=>`<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="./assets/ui-icons.svg#${id}"></use></svg>`;
const point=(radius,angle)=>[180+radius*Math.cos(angle),180+radius*Math.sin(angle)];
function buildGeometry(svg) {
  const ticks=Array.from({length:48},(_,i)=>{
    const angle=i*Math.PI/24;
    return `<path d="M${point(i%4===0?153:157,angle)}L${point(163,angle)}"/>`;
  }).join('');
  const arcs=Array.from({length:4},(_,i)=>{
    const start=i*Math.PI/2-Math.PI/2+.1;
    return `<path d="M${point(171,start)}A171 171 0 0 1 ${point(171,start+1.37)}"/>`;
  }).join('');
  svg.innerHTML=`<g class="skill-heritage-ring"><circle cx="180" cy="180" r="166"/>
    <circle cx="180" cy="180" r="149"/><circle cx="180" cy="180" r="51"/>
    ${ticks}${arcs}
    <path d="M180 34 326 180 180 326 34 180Z"/>
    <path d="M180 70 275 235 85 235Z M180 290 85 125 275 125Z"/></g>
    <circle class="skill-orbit-well" cx="180" cy="180" r="110"/><circle class="skill-orbit-guide" cx="180" cy="180" r="110"/>
    <g class="skill-orbit-direction">${Array.from({length:MAX_SKILL_ACTIONS},(_,i)=>{
      const a=-Math.PI/2+(i+.5)*Math.PI*2/MAX_SKILL_ACTIONS;
      const [x,y]=point(110,a);
      return `<path d="M${x-3} ${y-3}l6 3-6 3" transform="rotate(${a*180/Math.PI+90} ${x} ${y})"/>`;
    }).join('')}</g>`;
}
function rune(id) {return skillFragmentIcon(id)||icon("ui-thrust");}
const actionName=id=>skillFragments.get(id)?.name??id;
// Pure insertion/reorder preview; slot objects retain their identity.
export function arrangeCycleSlots(items,slot,from,to){
  const order=items.slice();if(from!==null)order.splice(from,1);
  order.splice(Math.max(0,Math.min(to,order.length)),0,slot);return order;
}

export function createSkillWorkbench({fragments=skillFragments.list().filter(f=>f.handlerId==='authored-combat'&&cycleFragmentProfile(f.id)),library,canOpen,enter,leave,equipCycle,castCycle,cycleState,canCast=canOpen,canBuffer=()=>false,onBuffer=()=>{},isBusy=()=>false,inputStamp=()=>'',rhythm=false,describeNature=null,actor,context=()=>undefined,loadActions}) {
  const byId=id=>document.getElementById(id),panel=byId('skillWorkbench'),toolbar=byId('skillsBtn'),satellite=byId('skillSatellite'),stage=byId('skillStage'),core=byId('skillCore'),diagram=byId('skillDiagram'),ring=byId('skillManaRing'),slots=byId('skillSlots'),mini=byId('skillOptions'),preview=byId('skillPreview'),save=byId('skillSave'),status=byId('skillStatus'),close=byId('skillClose'),tools=save.parentElement;
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
  const button=(parent,cls,label,fn)=>{const b=el('button',cls,label);b.type='button';b.onclick=fn;parent.append(b);return b;};
  const field=(tag,label,type)=>{const n=el(tag,'skill-field');n.setAttribute('aria-label',label);if(type)n.type=type;return n;};
  const option=(target,value,label,disabled=false)=>{const o=el('option','',label);o.value=value;o.disabled=disabled;target.append(o);};
  const top=el('div','skill-cycle-library'),records=field('select','저장된 기술'),name=field('input','기술 이름','text');name.maxLength=64;name.placeholder='기술 이름';const weapon=button(top,'skill-weapon-pill','무기',()=>{recordMenu.hidden=!recordMenu.hidden;weapon.setAttribute('aria-expanded',String(!recordMenu.hidden));});
  weapon.setAttribute('aria-haspopup','true');weapon.setAttribute('aria-expanded','false');
  const recordMenu=el('div','skill-record-menu');recordMenu.hidden=true;
  records.setAttribute('aria-label','마법진 불러오기');name.hidden=true;
  recordMenu.append(el('strong','','마법진 불러오기'),records,name);button(recordMenu,'skill-cycle-text','새로 구성하기',()=>openRecord(null));top.append(recordMenu);stage.append(top);top.prepend(close);
  close.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  core.setAttribute('role','button');core.tabIndex=0;
  core.onclick=()=>{clearHold();selected=picker=-1;centerOpen=!centerOpen;hideMenu();render();};
  core.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();core.click();}};
  const hideMenu=()=>{recordMenu.hidden=true;weapon.setAttribute('aria-expanded','false');};
  const footer=el('div','skill-editor-footer');footer.append(status,tools);
  save.hidden=true;preview.innerHTML=icon('ui-play');preview.setAttribute('aria-label','마법진 실행 시험');preview.title='마법진 실행 시험';
  const pages=el('div','skill-cycle-pages'),pageLabel=el('span');
  const prev=button(pages,'skill-cycle-text','‹',()=>{clearHold();page--;selected=-1;picker=-1;centerOpen=false;render();});prev.setAttribute('aria-label','이전 슬롯 페이지');pages.append(pageLabel);
  const nextPage=button(pages,'skill-cycle-text','›',()=>{clearHold();page++;selected=-1;picker=-1;centerOpen=false;render();});nextPage.setAttribute('aria-label','다음 슬롯 페이지');stage.append(pages);
  const equip=button(tools,'skill-tool skill-primary','각인하기',()=>{if(!validate().ok||!context()?.equipmentKey)return;if(!savedMatches()&&!persistDraft())return;const result=equipCycle(id);if(result.ok)dismiss();else{status.hidden=false;status.value=result.reason;}});equip.id='skillEquip';
  const done=button(tools,'skill-tool skill-primary','완료하기',()=>closeInspector());done.id='skillSlotDone';
  const del=button(tools,'skill-tool skill-mini-remove','제거하기',()=>{if(!config.slots[selected])return;config.slots.splice(selected,1);closeInspector();});del.setAttribute('aria-label','선택한 행동 삭제');
  const remove=button(recordMenu,'skill-cycle-text','저장한 마법진 삭제',()=>{if(!id||!confirm('저장한 마법진을 삭제할까? 각인된 모든 무기에서도 해제돼.'))return;if(library.equippedCycle()?.id===id){const result=equipCycle(null);if(!result.ok){hideMenu();selected=picker=-1;centerOpen=true;render();status.hidden=false;status.value=result.reason;return;}}library.remove(id);openRecord(null);refreshHud();});
  const unequip=button(recordMenu,'skill-cycle-text','각인 해제',()=>{const result=equipCycle(null);hideMenu();selected=picker=-1;centerOpen=true;render();status.hidden=false;status.value=result.ok?'각인 해제 완료':result.reason;refreshHud();});
  let centerOpen=false,previewIndex=-1,previewPlans=[];
  let config={discipline:'physical',slots:[]},id=null,legacy=null,warnings=[],selected=-1,page=0,picker=-1,frame=0,opener=null,hold=null,drag=null,dragFinishedAt=-Infinity,queued=null,hudSignature='',feedback='',feedbackUntil=0;
  const slotNodes=new WeakMap(),emptyNodes=new Map();
  const PAGE_SIZE=MAX_SKILL_ACTIONS, pageCount=()=>Math.max(1,Math.ceil((config.slots.length+1)/PAGE_SIZE));
  const clone=x=>JSON.parse(JSON.stringify(x)),validate=()=>validateCycle(config,actor(),context());
  const savedMatches=()=>{const e=id&&library.get(id);return e?.version===3&&e.name===name.value.trim()&&JSON.stringify(e.config)===JSON.stringify(config);};
  const availableFragments=()=>fragments.filter(f=>productionSkillFragment(f.id,context()));
  let paletteFilter='compatible';
  const newSlot=fragmentId=>({fragmentId,manaPerRepeat:cycleFragmentProfile(fragmentId).minMana,repeat:1});
  const readOptions=()=>{records.replaceChildren();option(records,'','마법진 선택',true);const ctx=context();for(const e of library.list())if([1,2,3].includes(e.version)){
    const draft=e.version===3?e.config:previewLegacyCycle(e.config,actor(),ctx).config;
    const compatible=(!e.weaponType||e.weaponType===ctx?.weaponType)&&draft?.slots?.length&&draft.slots.every(s=>productionSkillFragment(s.fragmentId,ctx));
    option(records,e.id,e.name+(e.version===3?'':' (구형)'),!compatible&&e.id!==(legacy?.id??id));
  }records.value=legacy?.id??id??'';};
  function openRecord(record){
    clearHold();cancelPreview();id=null;legacy=null;warnings=[];selected=-1;page=0;picker=-1;centerOpen=false;hideMenu();
    if(record?.version===3){id=record.id;config=clone(record.config);name.value=record.name;}
    else if(record&&[1,2].includes(record.version)){legacy=record;const v=previewLegacyCycle(record.config,actor(),context());config=v.config??{discipline:'physical',slots:[]};warnings=v.errors;name.value=(record.name+' (순환)').slice(0,64);}
    else{config={discipline:'physical',slots:[]};name.value='';}
    readOptions();render();
  }
  records.onchange=()=>openRecord(library.get(records.value));name.oninput=()=>{equip.disabled=!validate().ok;};
  buildGeometry(diagram);
  const runner=createSkillRunner({spend:()=>true,onStep:(_,index)=>{status.value='실행 시험 · '+(previewIndex+1)+'번 슬롯 · '+(index+1)+'회';slots.querySelector('[data-slot="'+previewIndex+'"]')?.classList.add('is-firing');},onComplete:()=>{
    slots.querySelectorAll('.is-firing').forEach(n=>n.classList.remove('is-firing'));
    previewIndex++;
    if(previewIndex<previewPlans.length){page=Math.floor(previewIndex/PAGE_SIZE);renderPage();renderSlots();runner.start(previewPlans[previewIndex]);return;}
    previewPlans=[];previewIndex=-1;preview.classList.remove('playing');preview.disabled=!validate().ok;status.value='시험 완료 · 실제 MP 소비 없음';
  }});
  function cancelPreview(){previewPlans=[];previewIndex=-1;runner.cancel();cancelAnimationFrame(frame);preview.classList.remove('playing');slots.querySelectorAll('.is-firing').forEach(n=>n.classList.remove('is-firing'));}
  function clearHold(){
    const previous=drag,pointer=hold?.pointerId;
    if(previous?.pageTimer)clearTimeout(previous.pageTimer);
    hold=null;drag=null;previous?.ghost.remove();
    if(pointer!==undefined&&stage.hasPointerCapture?.(pointer))stage.releasePointerCapture(pointer);
  }
  function openPicker(index){
    clearHold();centerOpen=false;hideMenu();picker=Math.max(0,Math.min(index,config.slots.length));
    selected=-1;page=Math.floor(picker/PAGE_SIZE);render();
  }
  function proposedOrder(d,to){
    return arrangeCycleSlots(config.slots,d.slot,d.from,to);
  }
  function commitOrder(slot,from,to){
    if(from===null&&!availableFragments().some(f=>f.id===slot.fragmentId))return;
    config.slots=proposedOrder({slot,from},to);
    centerOpen=false;hideMenu();selected=config.slots.indexOf(slot);page=Math.floor(selected/PAGE_SIZE);
    picker=-1;render();
  }
  function insert(fragmentId,to){commitOrder(newSlot(fragmentId),null,to);}
  function move(from,to){
    if(!config.slots[from]||to<0||to>=config.slots.length)return;
    commitOrder(config.slots[from],from,to);
  }
  function beginPointer(e,slot,from){
    if(e.button!==0||hold||panel.hidden)return;
    hold={pointerId:e.pointerId,x:e.clientX,y:e.clientY,slot,from};
  }
  function position(node,local){
    const [x,y]=point(110,-Math.PI/2+local*Math.PI*2/PAGE_SIZE);
    node.style.left=x/360*100+'%';node.style.top=y/360*100+'%';
  }
  function targetAt(x,y){
    const rect=slots.getBoundingClientRect();
    let best=null,distance=Infinity;
    const last=drag?.from===null?config.slots.length:config.slots.length-1;
    for(let local=0;local<PAGE_SIZE;local++){
      const index=page*PAGE_SIZE+local;
      if(index>last)continue;
      const [sx,sy]=point(110,-Math.PI/2+local*Math.PI*2/PAGE_SIZE);
      const d=Math.hypot(x-rect.left-sx/360*rect.width,y-rect.top-sy/360*rect.height);
      if(d<distance){distance=d;best=index;}
    }
    return distance<=Math.max(29,rect.width*.125)?best:null;
  }
  function renderPage(){
    stage.classList.toggle('has-pages',pageCount()>1);pageLabel.textContent=(page+1)+' / '+pageCount();prev.disabled=page===0;nextPage.disabled=page===pageCount()-1;pages.hidden=pageCount()===1;
  }
  function dragPage(x,y){
    const inside=b=>{const r=b.getBoundingClientRect();return !b.disabled&&x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;};
    const direction=inside(prev)?-1:inside(nextPage)?1:0;
    if(direction===drag.pageDirection)return;
    clearTimeout(drag.pageTimer);drag.pageDirection=direction;
    if(direction)drag.pageTimer=setTimeout(()=>{
      if(!drag||drag.pageDirection!==direction)return;
      page=Math.max(0,Math.min(page+direction,pageCount()-1));
      drag.target=null;drag.pageDirection=0;renderPage();renderSlots();
    },420);
  }
  function pointerMove(e){
    if(hold?.pointerId!==e.pointerId)return;
    if(!drag){
      if(Math.hypot(e.clientX-hold.x,e.clientY-hold.y)<7)return;
      cancelPreview();
      const ghost=el('div','skill-cycle-ghost');ghost.innerHTML=rune(hold.slot.fragmentId);
      document.body.append(ghost);drag={...hold,ghost,target:null,pageDirection:0};
      stage.setPointerCapture?.(e.pointerId);
    }
    if(e.cancelable)e.preventDefault();
    drag.ghost.style.left=e.clientX+'px';drag.ghost.style.top=e.clientY+'px';
    dragPage(e.clientX,e.clientY);
    const target=targetAt(e.clientX,e.clientY);
    if(target!==drag.target){drag.target=target;renderSlots();}
  }
  function pointerEnd(e){
    if(hold?.pointerId!==e.pointerId)return;
    if(!drag){hold=null;return;}
    const d=drag,target=e.type==='pointerup'?targetAt(e.clientX,e.clientY):null;
    dragFinishedAt=performance.now();clearHold();
    if(target!==null&&(d.from!==null||availableFragments().some(f=>f.id===d.slot.fragmentId)))commitOrder(d.slot,d.from,target);
    else render();
  }
  function cancelDrag(){
    if(!hold&&!drag)return;
    if(drag)dragFinishedAt=performance.now();
    clearHold();if(!panel.hidden)render();
  }
  addEventListener('pointermove',pointerMove,{passive:false});
  addEventListener('pointerup',pointerEnd);
  addEventListener('pointercancel',pointerEnd);
  stage.addEventListener('lostpointercapture',e=>{if(e.target===stage&&hold?.pointerId===e.pointerId)cancelDrag();});
  addEventListener('blur',cancelDrag);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelDrag();});
  function renderSlots(){
    const order=drag&&drag.target!==null?proposedOrder(drag,drag.target):config.slots;
    const children=[];
    for(let local=0;local<PAGE_SIZE;local++){
      const index=page*PAGE_SIZE+local,slot=order[index],empty=!slot,cache=slot?slotNodes:emptyNodes,key=slot??index;
      let b=cache.get(key);
      if(!b){b=el('button','skill-slot');b.type='button';cache.set(key,b);}
      const isProposal=!!drag&&slot===drag.slot;
      const isSelected=!drag&&!empty&&selected===index;
      b.className='skill-slot'+(empty?' is-empty':'')+(isSelected?' is-selected':'')+(isProposal?' is-insertion-preview':'')+(picker===index?' is-picker-target':'');
      b.dataset.slot=String(index);position(b,local);
      if(slot){const grade=skillFragmentGrade(slot.fragmentId);if(grade){b.dataset.grade=grade.id;b.style.setProperty('--rar',grade.color);}}
      b.setAttribute('aria-label',empty?(index+1)+'번 행동 추가':(index+1)+'번 행동: '+actionName(slot.fragmentId)+', '+slotMana(slot)+' MP');
      b.setAttribute('aria-pressed',String(isSelected||(!drag&&picker===index)));
      const face=empty?'':rune(slot.fragmentId);
      const html='<span class="skill-slot-face">'+(empty?'':'<span class="skill-slot-mana" aria-hidden="true">'+slotMana(slot)+'</span>')+face+'</span>';
      if(b._slotHtml!==html){b.innerHTML=html;b._slotHtml=html;}
      b.disabled=empty&&index!==config.slots.length;
      b.onclick=()=>{
        if(performance.now()-dragFinishedAt<350)return;
        if(empty){openPicker(index);return;}
        centerOpen=false;hideMenu();picker=-1;selected=selected===index?-1:index;render();
      };
      b.onkeydown=e=>{if(!empty&&e.altKey&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();move(index,index+(e.key==='ArrowRight'?1:-1));}};
      b.onpointerdown=e=>{if(!empty)beginPointer(e,slot,index);};
      children.push(b);
    }
    // Keep surviving DOM nodes attached so left/top transitions animate the shift.
    for(const node of [...slots.children])if(!children.includes(node))node.remove();
    for(const node of children)if(node.parentNode!==slots)slots.append(node);
    if(!drag)children.forEach((node,i)=>{if(slots.children[i]!==node)slots.insertBefore(node,slots.children[i]??null);});
  }
  function closeInspector(){
    clearHold();const index=selected>=0?selected:picker;
    selected=picker=-1;centerOpen=false;render();
    slots.querySelector('[data-slot="'+index+'"]')?.focus({preventScroll:true});
  }
  function renderMini(){
    const s=config.slots[selected],choosing=picker>=0;
    const mode=choosing?'picker':s?'slot':centerOpen?'core':'idle';
    stage.dataset.editorMode=mode;core.setAttribute('aria-pressed',String(mode==='core'));
    mini.hidden=mode==='idle';stage.classList.toggle('is-inspecting',mode!=='idle');
    preview.hidden=equip.hidden=mode!=='core';done.hidden=del.hidden=mode!=='slot';tools.hidden=mode==='picker';
    mini.replaceChildren();if(mode==='idle')return;
    mini.setAttribute('aria-label',choosing?'스킬 진열대':s?'선택한 행동 상세 설정':'마법진 전체 설정');
    const sheetBar=el('div','skill-sheet-bar'),handle=button(sheetBar,'skill-sheet-handle','',closeInspector);
    handle.setAttribute('aria-label','상세 패널 접기');handle.innerHTML='<span class="skill-sheet-grip" aria-hidden="true"></span>';
    let swipe=null;
    handle.onpointerdown=e=>{if(e.button!==0)return;swipe={id:e.pointerId,y:e.clientY};handle.setPointerCapture?.(e.pointerId);};
    handle.onpointerup=e=>{if(swipe?.id!==e.pointerId)return;const distance=e.clientY-swipe.y;swipe=null;if(distance>45){e.preventDefault();closeInspector();}};
    handle.onpointercancel=()=>{swipe=null;};
    handle.onlostpointercapture=()=>{swipe=null;};
    const body=el('div','skill-sheet-content');mini.append(sheetBar,body,footer);
    if(mode==='core'){body.append(el('header','skill-palette-heading','마법진'),el('p','skill-core-description',config.slots.length?'기술 '+config.slots.length+'개 · 시계 방향으로 순환 실행':'빈 슬롯을 눌러 기술을 추가해 줘.'));return;}
    if(choosing){
      const heading=el('header','skill-palette-heading');
      heading.append(el('strong','','스킬 선택'));
      body.append(heading);
      const grid=el('div','skill-palette-grid');grid.setAttribute('role','group');grid.setAttribute('aria-label','사용 가능한 기술');
      const all=fragments;
      const compatible=new Set(availableFragments().map(f=>f.id));
      const filters=el('div','skill-palette-filter'),filter=field('select','기술 분류');
      for(const [value,label] of [['compatible','호환 기술'],['all','전체 기술'],['common','공통'],['sword','한손검'],['greatsword','대검'],['bow','활'],['wand','마법봉'],['hwando','환도'],['jochong','조총']])option(filter,value,label);
      filter.value=paletteFilter;filter.onchange=()=>{paletteFilter=filter.value;renderMini();};
      const visible=all.filter(f=>paletteFilter==='compatible'?compatible.has(f.id):paletteFilter==='all'?true:paletteFilter==='common'?!f.weaponTypes.length:f.weaponTypes.includes(paletteFilter));
      filters.append(filter,el('span','skill-palette-count',visible.length+'개'));body.append(filters);
      for(const f of visible){
        const tile=el('button','skill-palette-tile');tile.type='button';tile.dataset.fragmentId=f.id;
        const face=el('span','skill-palette-face');face.innerHTML=rune(f.id);
        const grade=skillFragmentGrade(f.id);if(grade){tile.dataset.grade=grade.id;tile.style.setProperty('--rar',grade.color);}
        tile.append(face,el('span','skill-palette-name',f.name));
        const enabled=compatible.has(f.id);
        tile.disabled=!enabled;
        tile.setAttribute('aria-label',f.name+(enabled?' 추가':' · 현재 사용 불가'));
        tile.title=f.name+' · 최소 '+cycleFragmentProfile(f.id).minMana+' MP'+(enabled?'':' · 현재 장비 또는 준비 상태와 호환되지 않음');
        tile.onpointerdown=e=>beginPointer(e,newSlot(f.id),null);
        tile.onclick=()=>{if(performance.now()-dragFinishedAt>=350)insert(f.id,picker);};
        grid.append(tile);
      }
      if(!visible.length)grid.append(el('p','skill-palette-empty',paletteFilter==='compatible'?'호환되는 기술이 없어. 장착한 무기 또는 기술 준비 상태를 확인해 줘.':'이 분류에 등록된 기술이 없어.'));
      body.append(grid);
      return;
    }
    const policy=cycleFragmentProfile(s.fragmentId),center=el('div','skill-mini-center skill-cycle-detail');
    const title=el('div','skill-detail-title'),glyph=el('span','skill-detail-glyph');glyph.innerHTML=rune(s.fragmentId);
    const titleText=el('div','skill-detail-heading');titleText.append(el('strong','',actionName(s.fragmentId)));
    title.append(glyph,titleText);
    center.append(title);
    const mana=field('input','회당 마나','number'),range=field('input','회당 마나 슬라이더','range');
    for(const control of [mana,range]){control.min=String(policy?.minMana??1);control.max=String(policy?.maxMana??100);control.step='1';control.value=String(s.manaPerRepeat);}
    const m=el('label','skill-detail-mana','회당 MP');m.append(mana);const limits=el('div','skill-range-limits');limits.append(el('span','',mana.min),el('span','',mana.max+' MP'));center.append(m,range,limits);
    const repeats=field('select','반복 횟수'),limit=Math.min(policy?.maxRepeat??1,1+actor().physicalControl);
    for(let i=1;i<=Math.max(s.repeat,limit);i++)option(repeats,String(i),i+'회',i>limit);
    repeats.value=String(s.repeat);const label=el('label','','반복');label.append(repeats);const settings=el('div','skill-detail-settings');settings.append(label);
    const nature=field('select','마력 성질');option(nature,'','기본 성질');
    for(const p of manaNatureProfiles)option(nature,p.id,p.name);
    nature.value=s.manaNature??'';const natureLabel=el('label','','마력 성질');natureLabel.append(nature);settings.append(natureLabel);center.append(settings);
    const tempo=field('select','박자');for(const [id,name] of [['','보통'],['quick','빠르게'],['gathered','모아서']])option(tempo,id,name);
    tempo.value=s.tempo==='steady'?'':s.tempo??'';const tempoLabel=el('label','','박자');tempoLabel.append(tempo);if(rhythm)settings.append(tempoLabel);
    const spread=field('select','마나 배분');option(spread,'','고르게');option(spread,'last','마지막에 집중');
    spread.value=s.focused?'last':'';const spreadLabel=el('label','','마나 배분');spreadLabel.append(spread);if(rhythm)settings.append(spreadLabel);
    const tempoNote=el('small','skill-nature-note'),spreadNote=el('small','skill-nature-note','남는 마나는 마지막 타격에 몰아');if(rhythm)center.append(tempoNote,spreadNote);
    const showTempo=()=>{
      tempoNote.textContent={quick:'40% 빠르고 위력은 20% 낮아',gathered:'잠시 모았다가 45% 강하게 쳐서 상대를 띄워'}[s.tempo]??'';tempoNote.hidden=!tempoNote.textContent;
      spreadLabel.hidden=s.repeat<2;spreadNote.hidden=s.repeat<2||!s.focused;
    };showTempo();
    const natureNote=describeNature?el('small','skill-nature-note'):null;if(natureNote)center.append(natureNote);
    const showNature=()=>{if(natureNote)natureNote.textContent=describeNature(resolveManaNature({natureId:s.manaNature||undefined,mana:1,motionId:skillFragments.get(s.fragmentId)?.motionId}).natureId);};showNature();
    const total=el('div','skill-detail-total'),totalValue=el('strong','',String(slotMana(s)));total.append(el('span','','슬롯 소모량'),totalValue,el('small','','MP'));center.append(total);
    function updateDetail(){
      cancelPreview();totalValue.textContent=String(slotMana(s));renderSlots();renderSummary();
    }
    range.oninput=()=>{s.manaPerRepeat=range.valueAsNumber;mana.value=range.value;updateDetail();};
    mana.onchange=()=>{if(Number.isFinite(mana.valueAsNumber)){s.manaPerRepeat=Math.max(Number(mana.min),Math.min(Number(mana.max),Math.round(mana.valueAsNumber)));}mana.value=range.value=String(s.manaPerRepeat);updateDetail();};
    repeats.onchange=()=>{s.repeat=Number(repeats.value);if(s.repeat<2)delete s.focused;showTempo();updateDetail();};
    tempo.onchange=()=>{if(tempo.value)s.tempo=tempo.value;else delete s.tempo;showTempo();updateDetail();};
    spread.onchange=()=>{if(spread.value)s.focused=true;else delete s.focused;showTempo();updateDetail();};
    nature.onchange=()=>{if(nature.value)s.manaNature=nature.value;else delete s.manaNature;showNature();updateDetail();};
    body.append(center);
  }
  function render(){
    cancelPreview();page=Math.max(0,Math.min(page,pageCount()-1));if(!config.slots[selected])selected=-1;
    renderPage();renderSlots();renderMini();renderSummary();
  }
  function renderSummary(){
    const v=validate(),used=config.slots.reduce((n,s)=>n+(Number.isFinite(slotMana(s))?slotMana(s):0),0),cap=v.capacity??0;
    const type=context()?.weaponType,types={sword:'한손검',greatsword:'대검',bow:'활',wand:'마법봉',hwando:'환도',jochong:'조총',spear:'장창',none:'맨손'};
    const weaponName=context()?.weaponName;
    weapon.replaceChildren(el('strong','',weaponName||types[type]||'무기'),...(weaponName&&types[type]&&weaponName!==types[type]?[el('small','',types[type])]:[]));
    core.querySelector('.skill-core-name').hidden=true;
    const capacityLabel=core.querySelector('.skill-core-total');capacityLabel.replaceChildren(el('strong','',String(used)),el('span','',' / '+cap));
    const progress=cap?Math.max(0,Math.min(30,used/cap*30)):0;
    core.querySelector('.skill-core-signature').innerHTML='<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="skill-core-guide" cx="60" cy="60" r="49"/><circle class="skill-core-guide" cx="60" cy="60" r="43"/>'+Array.from({length:30},(_,i)=>'<path class="skill-core-rune'+(i<Math.floor(progress)?' is-lit':'')+'" d="M60 4 63.2 11 60 16 56.8 11Z" transform="rotate('+(i*12)+' 60 60)"/>').join('')+'</svg>';
    core.setAttribute('aria-label','마법진 전체 설정 · '+used+' / '+cap+' MP');core.classList.toggle('is-over-capacity',used>cap);
    ring.style.setProperty('--skill-mana-gradient',makeOrbitGradient(config.slots.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE).map((s,i)=>({slot:i,share:cap?Math.min(100,slotMana(s)/cap*100):0}))));
    preview.disabled=!v.ok||runner.isActive();save.disabled=!v.ok;equip.disabled=!v.ok||!context()?.equipmentKey;remove.disabled=!id;unequip.disabled=!library.equippedCycle();save.classList.remove('saved','save-error');
    const errorText=e=>e.replace(/^slot (\d+): /,'$1번 슬롯: ').replace('unsupported action','현재 무기와 호환되지 않는 기술').replace('invalid mana','마나 범위를 확인해 줘').replace('invalid repeat','반복 횟수를 확인해 줘').replace('cycle capacity exceeded','구성 용량 초과').replace('mana exceeds maxMana','최대 MP 초과').replace('insufficient physicalControl for repeat','반복 조건 미충족');
    status.value=!config.slots.length?'':!v.ok?v.errors.map(errorText).join(' · '):legacy&&warnings.length?'구형 원본은 유지돼.':'';
    status.hidden=!status.value;
  }
  function persistDraft(){if(!validate().ok)return false;const label=name.value.trim()||actionName(config.slots[0].fragmentId)+' 조합';try{
    const nextId=(savedMatches()?id:null)??('cycle-'+(globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)));
    library.put({id:nextId,name:label,discipline:'physical',version:3,config});id=nextId;legacy=null;warnings=[];name.value=label;readOptions();refreshHud();return true;
  }catch(error){status.hidden=false;status.value='저장 실패 · '+error.message;return false;}}
  save.onclick=persistDraft;
  preview.onclick=()=>{if(!centerOpen||!validate().ok||runner.isActive())return;const a=actor(),plans=config.slots.map(s=>compileSkill(slotSkillConfig(s),{...a,mana:a.maxMana,stamina:Number.MAX_SAFE_INTEGER},context()));if(plans.some(p=>!p))return;cancelPreview();previewPlans=plans;previewIndex=0;page=0;renderPage();renderSlots();status.hidden=false;runner.start(plans[0]);preview.disabled=true;preview.classList.add('playing');let last=performance.now();const advance=now=>{runner.advance(Math.max(0,now-last)/1000);last=now;if(runner.isActive())frame=requestAnimationFrame(advance);};frame=requestAnimationFrame(advance);};
  let resourcesReady=false;
  function refreshHud(){const s=cycleState(),slot=s.current,next=s.next,required=slot?slotMana(slot):0,budget=actor(),invalid=s.validation&&!s.validation.ok,insufficient=slot&&budget.mana<required,reason=performance.now()<feedbackUntil?feedback:'';const availableMana=Math.floor(budget.mana),unavailable=!!slot&&(!canCast()||isBusy()&&!canBuffer());const signature=JSON.stringify([slot,next,s.cursor,invalid,insufficient,reason,availableMana,budget.maxMana,unavailable]);if(signature===hudSignature)return;hudSignature=signature;
    // Keep the icon and transient waves mounted across live MP updates.
    if(satellite.dataset.hudHasSlot!==String(!!slot)){
      satellite.dataset.hudHasSlot=String(!!slot);
      satellite.innerHTML=slot?icon('hud-skill')+'<span class="skill-cycle-mp"></span><span class="skill-cycle-next"></span>':icon('hud-plus');
    }
    if(slot){satellite.querySelector('.skill-cycle-next').textContent=reason||(invalid?'편집 필요':insufficient?'MP 부족':'다음 '+actionName(next.fragmentId));satellite.querySelector('.skill-cycle-mp').textContent=required+' MP · '+availableMana+'/'+budget.maxMana;}
    const funded=!!slot&&!invalid&&!insufficient;
    const progress=slot?(required>0?Math.max(0,Math.min(1,budget.mana/required)):1):0;
    const nature=slot&&required>0&&!invalid?resolveManaNature({natureId:slot.manaNature||undefined,mana:required,motionId:skillFragments.get(slot.fragmentId)?.motionId}):null;
    const hex=nature?.visualStyle?.primary??'#fafafa';
    const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(',');
    satellite.style.setProperty('--hud-el',rgb);
    satellite.style.setProperty('--hud-mana',String(progress));
    if(funded&&!resourcesReady&&!unavailable)replayHudClass(satellite,'hud-ready-pop',460);
    resourcesReady=funded;
    satellite.classList.toggle('hud-ready',funded&&!unavailable);
    satellite.dataset.mana=availableMana+'/'+budget.maxMana; satellite.classList.toggle('has-skill',!!slot);satellite.classList.toggle('is-unavailable',!!(invalid||insufficient||unavailable));satellite.setAttribute('aria-label',slot?actionName(slot.fragmentId)+' '+required+' MP 시전 · 현재 MP '+availableMana+'/'+budget.maxMana:'기술 만들기 · 현재 MP '+availableMana+'/'+budget.maxMana);satellite.title=(slot?actionName(slot.fragmentId)+' · 다음 '+actionName(next.fragmentId):'기술 만들기')+' · MP '+availableMana+'/'+budget.maxMana;}
  function open(event){if(!panel.hidden||!canOpen()||isBusy())return;opener=event?.currentTarget??toolbar;queued=null;enter();panel.hidden=false;document.body.classList.add('skill-editing');openRecord(library.equippedCycle()??null);if(loadActions)Promise.resolve().then(loadActions).then(()=>{if(!panel.hidden&&!hold){readOptions();render();}}).catch(()=>{status.value='행동을 불러오지 못했어';});close.focus({preventScroll:true});}
  function dismiss(){if(panel.hidden)return;clearHold();cancelPreview();hideMenu();panel.hidden=true;document.body.classList.remove('skill-editing');queued=null;leave();refreshHud();opener?.focus({preventScroll:true});}
  function stamp(){const s=cycleState();return JSON.stringify([inputStamp(),context()?.equipmentKey,s.cursor,s.config]);}
  function requestCast(){
    if(!panel.hidden)return;
    if(!canCast()){feedback='현재 상태에서 시전 불가';feedbackUntil=performance.now()+1000;refreshHud();replayHudClass(satellite,'hud-denied',320);return;}
    if(!cycleState().current){open();return;}
    const busy=isBusy();
    if(!busy||canBuffer()){queued={stamp:stamp()};if(busy)onBuffer();}
    else{feedback='동작 중';feedbackUntil=performance.now()+900;refreshHud();replayHudClass(satellite,'hud-denied',320);}
  }
  function clearInput(){queued=null;}
  function update(){
    if(queued){if(!canCast()||!panel.hidden||queued.stamp!==stamp())clearInput();else if(!isBusy()){clearInput();const waveColor=satellite.style.getPropertyValue('--hud-el')||'250,250,250';const result=castCycle();if(!result?.ok){feedback=result?.reason??'시전 불가';feedbackUntil=performance.now()+1800;replayHudClass(satellite,'hud-denied',320);}else{feedbackUntil=0;replayHudClass(satellite,'hud-cast',620);for(const second of [false,true]){const wave=el('span','hud-cast-wave'+(second?' second':''));wave.style.setProperty('--wave-el',waveColor);wave.setAttribute('aria-hidden','true');satellite.append(wave);setTimeout(()=>wave.remove(),1100);}}}}
  }
  addEventListener('blur',clearInput);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearInput();});
  toolbar.hidden=satellite.hidden=false;toolbar.onclick=open;close.onclick=dismiss;satellite.removeAttribute('aria-controls');satellite.removeAttribute('aria-haspopup');satellite.onpointerdown=e=>{if(e.button>0)return;e.preventDefault();requestCast();};satellite.onclick=e=>{if(e.detail===0)requestCast();};refreshHud();
  return {isOpen:()=>!panel.hidden,open,dismiss,requestCast,update,refreshHud,clearInput};
}

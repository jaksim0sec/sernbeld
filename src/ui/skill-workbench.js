import {compileSkill} from '../core/skill-engine.js';
import {skillFragments,productionSkillFragment,skillFragmentGrade,skillFragmentIcon,cycleFragmentProfile} from '../core/skill-fragments.js';
import {manaNatureProfiles} from '../core/mana-natures.js';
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

export function createSkillWorkbench({library,canOpen,enter,leave,equipCycle,castCycle,cycleState,canCast=canOpen,canBuffer=()=>false,isBusy=()=>false,inputStamp=()=>'',actor,context=()=>undefined,loadActions}) {
  const byId=id=>document.getElementById(id),panel=byId('skillWorkbench'),toolbar=byId('skillsBtn'),satellite=byId('skillSatellite'),stage=byId('skillStage'),core=byId('skillCore'),diagram=byId('skillDiagram'),ring=byId('skillManaRing'),slots=byId('skillSlots'),mini=byId('skillOptions'),preview=byId('skillPreview'),save=byId('skillSave'),status=byId('skillStatus'),close=byId('skillClose'),tools=save.parentElement;
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
  const button=(parent,cls,label,fn)=>{const b=el('button',cls,label);b.type='button';b.onclick=fn;parent.append(b);return b;};
  const field=(tag,label,type)=>{const n=el(tag,'skill-field');n.setAttribute('aria-label',label);if(type)n.type=type;return n;};
  const option=(target,value,label,disabled=false)=>{const o=el('option','',label);o.value=value;o.disabled=disabled;target.append(o);};
  const top=el('div','skill-cycle-library'),records=field('select','저장된 기술'),name=field('input','기술 이름','text');name.maxLength=64;name.placeholder='기술 이름';top.append(records,name);stage.append(top);
  const pages=el('div','skill-cycle-pages'),pageLabel=el('span');
  const prev=button(pages,'skill-cycle-text','‹',()=>{page--;selected=-1;render();});prev.setAttribute('aria-label','이전 슬롯 페이지');pages.append(pageLabel);
  const nextPage=button(pages,'skill-cycle-text','›',()=>{page++;selected=-1;render();});nextPage.setAttribute('aria-label','다음 슬롯 페이지');stage.append(pages);
  const equip=button(tools,'skill-tool','장착',()=>{if(!savedMatches()||!validate().ok)return;const result=equipCycle(id);if(result.ok)dismiss();else status.value=result.reason;});equip.id='skillEquip';
  const remove=button(tools,'skill-tool','삭제',()=>{if(!id||!confirm('저장한 기술을 삭제할까?'))return;if(library.equippedCycle()?.id===id){const result=equipCycle(null);if(!result.ok){status.value=result.reason;return;}}library.remove(id);openRecord(null);refreshHud();});
  const unequip=button(top,'skill-cycle-text','장착 해제',()=>{const result=equipCycle(null);render();status.value=result.ok?'장착 해제 완료':result.reason;refreshHud();});
  let config={discipline:'physical',slots:[]},id=null,legacy=null,warnings=[],selected=-1,page=0,frame=0,opener=null,hold=null,drag=null,dragFinishedAt=-Infinity,queued=null,hudSignature='',feedback='',feedbackUntil=0;
  const PAGE_SIZE=MAX_SKILL_ACTIONS, pageCount=()=>Math.max(1,Math.ceil((config.slots.length+1)/PAGE_SIZE));
  const clone=x=>JSON.parse(JSON.stringify(x)),validate=()=>validateCycle(config,actor(),context());
  const savedMatches=()=>{const e=id&&library.get(id);return e?.version===3&&e.name===name.value.trim()&&JSON.stringify(e.config)===JSON.stringify(config);};
  const defaultSlot=()=>{const f=skillFragments.list().find(f=>cycleFragmentProfile(f.id)&&productionSkillFragment(f.id,context()));return f?{fragmentId:f.id,manaPerRepeat:cycleFragmentProfile(f.id).minMana,repeat:1}:null;};
  const readOptions=()=>{records.replaceChildren();option(records,'','새 기술');for(const e of library.list())if([1,2,3].includes(e.version))option(records,e.id,e.name+(e.version===3?'':' (구형)'));records.value=legacy?.id??id??'';};
  function openRecord(record){
    cancelPreview();id=null;legacy=null;warnings=[];selected=-1;page=0;
    if(record?.version===3){id=record.id;config=clone(record.config);name.value=record.name;}
    else if(record&&[1,2].includes(record.version)){legacy=record;const v=previewLegacyCycle(record.config,actor(),context());config=v.config??{discipline:'physical',slots:[]};warnings=v.errors;name.value=(record.name+' (순환)').slice(0,64);}
    else{config={discipline:'physical',slots:[]};name.value='';}
    readOptions();render();
  }
  records.onchange=()=>openRecord(library.get(records.value));name.oninput=()=>{equip.disabled=!savedMatches()||!validate().ok;};
  buildGeometry(diagram);
  const runner=createSkillRunner({spend:()=>true,onStep:(_,index)=>{status.value='선택 슬롯 시험 · '+(index+1)+'회';slots.querySelector('[data-slot="'+selected+'"]')?.classList.add('is-firing');},onComplete:()=>{preview.classList.remove('playing');slots.querySelectorAll('.is-firing').forEach(n=>n.classList.remove('is-firing'));preview.disabled=false;status.value='시험 완료 · 실제 MP 소비 없음';}});
  function cancelPreview(){runner.cancel();cancelAnimationFrame(frame);preview.classList.remove('playing');slots.querySelectorAll('.is-firing').forEach(n=>n.classList.remove('is-firing'));}
  function clearHold(){if(hold)clearTimeout(hold.timer);hold=null;if(drag){drag.ghost.remove();drag=null;}slots.querySelectorAll('.is-drag-source,.is-drop-target').forEach(n=>n.classList.remove('is-drag-source','is-drop-target'));}
  function move(from,to){if(from<0||to<0||from>=config.slots.length||to>=config.slots.length)return;const [slot]=config.slots.splice(from,1);config.slots.splice(to,0,slot);selected=to;page=Math.floor(to/PAGE_SIZE);render();}
  function renderSlots(){
    const children=[];
    for(let local=0;local<PAGE_SIZE;local++){
      const index=page*PAGE_SIZE+local,slot=config.slots[index],empty=!slot,b=el('button','skill-slot'+(empty?' is-empty':'')+(selected===index?' is-selected':''));b.type='button';b.dataset.slot=String(index);
      const [x,y]=point(110,-Math.PI/2+local*Math.PI*2/PAGE_SIZE);b.style.left=x/360*100+'%';b.style.top=y/360*100+'%';
      if(slot){const grade=skillFragmentGrade(slot.fragmentId);if(grade){b.dataset.grade=grade.id;b.style.setProperty('--rar',grade.color);}}
      b.setAttribute('aria-label',empty?(index+1)+'번 행동 추가':(index+1)+'번 행동: '+actionName(slot.fragmentId)+', '+slotMana(slot)+' MP');b.setAttribute('aria-pressed',String(selected===index&&!empty));
      b.innerHTML='<span class="skill-slot-face">'+(empty?icon('ui-plus'):rune(slot.fragmentId))+'</span>'+(empty?'':'<span class="skill-slot-share">'+slotMana(slot)+' MP</span>');b.disabled=empty&&index!==config.slots.length;
      b.onclick=()=>{if(performance.now()-dragFinishedAt<450)return;if(empty){const s=defaultSlot();if(!s){status.value='먼저 사용할 무기를 장착해 줘';return;}config.slots.push(s);selected=index;}else selected=selected===index?-1:index;render();};
      b.onkeydown=e=>{if(!empty&&e.altKey&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();move(index,index+(e.key==='ArrowRight'?1:-1));}};
      b.onpointerdown=e=>{if(empty||e.button>0)return;clearHold();const {pointerId,clientX,clientY}=e;hold={pointerId,index,x:clientX,y:clientY,timer:setTimeout(()=>{if(hold?.pointerId!==pointerId)return;const ghost=b.cloneNode(true);ghost.className='skill-slot skill-drag-ghost';stage.append(ghost);drag={index,target:index,ghost};b.classList.add('is-drag-source');place(clientX,clientY);},380)};b.setPointerCapture?.(pointerId);};
      function place(x,y){if(!drag)return;const rect=stage.getBoundingClientRect();drag.ghost.style.left=x-rect.left+'px';drag.ghost.style.top=y-rect.top+'px';}
      b.onpointermove=e=>{if(hold?.pointerId!==e.pointerId)return;if(!drag&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>12){clearHold();return;}if(!drag)return;place(e.clientX,e.clientY);let distance=Infinity;for(const n of slots.querySelectorAll('.skill-slot:not(.is-empty)')){const rect=n.getBoundingClientRect(),d=Math.hypot(e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2);if(d<distance){distance=d;drag.target=Number(n.dataset.slot);}}slots.querySelectorAll('.is-drop-target').forEach(n=>n.classList.remove('is-drop-target'));slots.querySelector('[data-slot="'+drag.target+'"]')?.classList.add('is-drop-target');};
      b.onpointerup=e=>{if(hold?.pointerId!==e.pointerId)return;const d=drag;clearHold();if(d){dragFinishedAt=performance.now();move(d.index,d.target);}};b.onpointercancel=clearHold;b.onlostpointercapture=clearHold;children.push(b);
    }
    slots.replaceChildren(...children);
  }
  function renderMini(){
    const s=config.slots[selected];mini.hidden=!s;stage.classList.toggle('is-inspecting',!!s);mini.replaceChildren();if(!s)return;
    const policy=cycleFragmentProfile(s.fragmentId),center=el('div','skill-mini-center skill-cycle-detail');center.innerHTML=rune(s.fragmentId);center.append(el('strong','',actionName(s.fragmentId)));
    const action=field('select','행동 종류');for(const f of skillFragments.list())if(cycleFragmentProfile(f.id))option(action,f.id,f.name,!productionSkillFragment(f.id,context()));action.value=s.fragmentId;
    action.onchange=()=>{const p=cycleFragmentProfile(action.value);if(!p||!productionSkillFragment(action.value,context()))return;config.slots[selected]={fragmentId:action.value,manaPerRepeat:p.minMana,repeat:1,...(s.manaNature?{manaNature:s.manaNature}:{})};render();};center.append(action);
    const mana=field('input','회당 마나','number');mana.min=String(policy?.minMana??1);mana.max=String(policy?.maxMana??100);mana.step='1';mana.value=String(s.manaPerRepeat);mana.onchange=()=>{if(Number.isFinite(mana.valueAsNumber))s.manaPerRepeat=mana.valueAsNumber;render();};const m=el('label','','회당 MP');m.append(mana);center.append(m);
    const repeats=field('select','반복 횟수'),limit=Math.min(policy?.maxRepeat??1,1+actor().physicalControl);for(let i=1;i<=Math.max(s.repeat,limit);i++)option(repeats,String(i),i+'회',i>limit);repeats.value=String(s.repeat);repeats.onchange=()=>{s.repeat=Number(repeats.value);render();};const label=el('label','','반복');label.append(repeats);center.append(label);
    const nature=field('select','마력 성질');option(nature,'','기본 성질');for(const p of manaNatureProfiles)option(nature,p.id,p.name);nature.value=s.manaNature??'';nature.onchange=()=>{if(nature.value)s.manaNature=nature.value;else delete s.manaNature;render();};center.append(nature,el('small','','슬롯 '+slotMana(s)+' MP'));
    const order=el('div','skill-cycle-order'),left=button(order,'skill-cycle-text','‹',()=>move(selected,selected-1)),right=button(order,'skill-cycle-text','›',()=>move(selected,selected+1));left.disabled=selected===0;right.disabled=selected===config.slots.length-1;left.setAttribute('aria-label','이전 순서로 이동');right.setAttribute('aria-label','다음 순서로 이동');center.append(order);mini.append(center);
    const del=button(mini,'skill-mini-remove','',()=>{config.slots.splice(selected,1);selected=-1;render();});del.innerHTML=icon('ui-trash')+'<span>삭제</span>';del.setAttribute('aria-label','선택한 행동 삭제');
  }
  function render(){
    cancelPreview();page=Math.max(0,Math.min(page,pageCount()-1));if(!config.slots[selected])selected=-1;
    const v=validate(),used=v.used,cap=v.capacity??0;
    core.querySelector('.skill-core-name').textContent=config.slots.length?config.slots.length+'개 슬롯':'새 기술';core.querySelector('.skill-core-total').textContent=used+' / '+cap+' 용량';core.querySelector('.skill-core-signature').innerHTML='<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="22" fill="none" stroke="currentColor" opacity=".45"/></svg>';
    ring.style.setProperty('--skill-mana-gradient',makeOrbitGradient(config.slots.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE).map((s,i)=>({slot:i,share:cap?Math.min(100,slotMana(s)/cap*100):0}))));
    pageLabel.textContent=(page+1)+' / '+pageCount();prev.disabled=page===0;nextPage.disabled=page===pageCount()-1;pages.hidden=pageCount()===1;
    renderSlots();renderMini();preview.disabled=!v.ok||selected<0;save.disabled=!v.ok;equip.disabled=!savedMatches()||!v.ok;remove.disabled=!id;unequip.disabled=!library.equippedCycle();save.classList.remove('saved','save-error');
    status.value=legacy?'구형 원본 유지 · 새 회로로 저장 '+(v.ok?warnings.join(' · '):v.errors.join(' · ')):!config.slots.length?'＋ 슬롯 추가':v.ok?'구성 '+used+'/'+cap+' MP · 탭마다 다음 슬롯':v.errors.join(' · ');
  }
  save.onclick=()=>{if(!validate().ok)return;const label=name.value.trim()||actionName(config.slots[0].fragmentId)+' 회로';try{const nextId=(library.equippedCycle()?.id===id&&!savedMatches()?null:id)??('cycle-'+(globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)));library.put({id:nextId,name:label,discipline:'physical',version:3,config});id=nextId;legacy=null;warnings=[];name.value=label;readOptions();render();save.classList.add('saved');status.value='저장 완료 · 장착 버튼으로 적용';refreshHud();}catch(error){status.value='저장 실패 · '+error.message;}};
  preview.onclick=()=>{const s=config.slots[selected];if(!validate().ok||!s||runner.isActive())return;const a=actor(),plan=compileSkill(slotSkillConfig(s),{...a,mana:a.maxMana,stamina:Number.MAX_SAFE_INTEGER},context());if(!plan)return;cancelPreview();runner.start(plan);preview.disabled=true;preview.classList.add('playing');let last=performance.now();const advance=now=>{runner.advance(Math.max(0,now-last)/1000);last=now;if(runner.isActive())frame=requestAnimationFrame(advance);};frame=requestAnimationFrame(advance);};
  function refreshHud(){const s=cycleState(),slot=s.current,next=s.next,required=slot?slotMana(slot):0,budget=actor(),invalid=s.validation&&!s.validation.ok,insufficient=slot&&budget.mana<required,reason=performance.now()<feedbackUntil?feedback:'';const availableMana=Math.floor(budget.mana);const signature=JSON.stringify([slot,next,s.cursor,invalid,insufficient,reason,availableMana,budget.maxMana]);if(signature===hudSignature)return;hudSignature=signature;
    satellite.innerHTML=slot?rune(slot.fragmentId)+'<span class="skill-cycle-mp">'+required+' MP</span><span class="skill-cycle-next"></span>':icon('ui-plus');if(slot){satellite.querySelector('.skill-cycle-next').textContent=reason||(invalid?'편집 필요':insufficient?'MP 부족':'다음 '+actionName(next.fragmentId));satellite.querySelector('.skill-cycle-mp').textContent=required+' MP · '+availableMana+'/'+budget.maxMana;}
    satellite.dataset.mana=availableMana+'/'+budget.maxMana; satellite.classList.toggle('has-skill',!!slot);satellite.classList.toggle('is-unavailable',!!(invalid||insufficient));satellite.setAttribute('aria-label',slot?actionName(slot.fragmentId)+' '+required+' MP 시전 · 현재 MP '+availableMana+'/'+budget.maxMana:'기술 만들기 · 현재 MP '+availableMana+'/'+budget.maxMana);satellite.title=(slot?actionName(slot.fragmentId)+' · 다음 '+actionName(next.fragmentId):'기술 만들기')+' · MP '+availableMana+'/'+budget.maxMana;}
  function open(event){if(!panel.hidden||!canOpen()||isBusy())return;opener=event?.currentTarget??toolbar;queued=null;enter();panel.hidden=false;document.body.classList.add('skill-editing');openRecord(library.equippedCycle()??library.list().find(e=>e.version===3)??library.get('workbench-thrust')??library.list().find(e=>[1,2].includes(e.version)));if(loadActions)Promise.resolve().then(loadActions).then(()=>{if(!panel.hidden)render();}).catch(()=>{status.value='행동을 불러오지 못했어';});close.focus({preventScroll:true});}
  function dismiss(){if(panel.hidden)return;clearHold();cancelPreview();panel.hidden=true;document.body.classList.remove('skill-editing');queued=null;leave();refreshHud();opener?.focus({preventScroll:true});}
  function stamp(){const s=cycleState();return JSON.stringify([inputStamp(),context()?.equipmentKey,s.cursor,s.config]);}
  function requestCast(){
    if(!panel.hidden)return;
    if(!canCast()){feedback='현재 상태에서 시전 불가';feedbackUntil=performance.now()+1000;refreshHud();return;}
    if(!cycleState().current){open();return;}
    if(!isBusy()||canBuffer())queued={stamp:stamp()};
    else{feedback='동작 중';feedbackUntil=performance.now()+900;refreshHud();}
  }
  function clearInput(){queued=null;}
  function update(){
    if(queued){if(!canCast()||!panel.hidden||queued.stamp!==stamp())clearInput();else if(!isBusy()){clearInput();const result=castCycle();if(!result?.ok){feedback=result?.reason??'시전 불가';feedbackUntil=performance.now()+1800;}else feedbackUntil=0;}}
    refreshHud();
  }
  addEventListener('blur',clearInput);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearInput();});
  toolbar.hidden=satellite.hidden=false;toolbar.onclick=open;close.onclick=dismiss;satellite.removeAttribute('aria-controls');satellite.removeAttribute('aria-haspopup');satellite.onpointerdown=e=>{if(e.button>0)return;e.preventDefault();requestCast();};satellite.onclick=e=>{if(e.detail===0)requestCast();};refreshHud();
  return {isOpen:()=>!panel.hidden,open,dismiss,requestCast,update,refreshHud,clearInput};
}

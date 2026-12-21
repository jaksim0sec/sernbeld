import {T} from 'three';
import {createSession,skills,preset,records,byKey,natures,hz} from './session.mjs';
import {loadStudioSource,loadStudioLod} from '../../../src/entities/character/studio-source.js';
import {createStudioGeometry} from '../../../src/entities/character/studio-geometry.js';
import {createStudioModel} from '../../../src/entities/character/studio-model.js';
import {normalizeStudioCharacter} from '../../../src/entities/character/appearance.js';
import {createReferenceSampler} from '../../../src/entities/character/claude-motion-reference.js';
import {createGestureProps} from '../../../src/entities/character/gesture-props.js';
import {applyGestureTargets,captureGesturePose,blendGesturePose} from '../../../src/entities/character/gesture-retarget.js';
import {animatePlayer} from '../../../src/entities/character/avatar-motion.js';
import {createSourcePose} from '../source-pose.mjs';

const [d,src,lod]=await Promise.all([createSession(),loadStudioSource(),loadStudioLod()]);
src.lod=lod;
const factory=createStudioGeometry(src),scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.04,160);
const renderer=new T.WebGLRenderer({antialias:true});
document.body.append(renderer.domElement);
function resize(){
 renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
}
resize();window.addEventListener('resize',resize);
scene.background=new T.Color(0x9fb6c7);scene.fog=new T.FogExp2(0x9fb6c7,.055);
const sun=new T.DirectionalLight(0xffe8ba,2.3);sun.position.set(-5,8,-3);
scene.add(sun,new T.HemisphereLight(0xe7f4ff,0xa38a76,2));
function disk(geometry,color,y,opacity=1){
 const obj=new T.Mesh(geometry,new T.MeshBasicMaterial({color,transparent:opacity<1,opacity}));
 obj.rotation.x=-Math.PI/2;obj.position.y=y;scene.add(obj);return obj;
}
disk(new T.CircleGeometry(110,96),0x687882,0);
scene.add(new T.GridHelper(180,120,0x87929b,0x596a73));
for(const r of [2.4,4.8,5,9])disk(new T.RingGeometry(r,r+.028,128),0xdac9a2,.003);
for(let n=0;n<40;n++){
 const p=new T.Mesh(new T.CylinderGeometry(.4,.55,6,8),new T.MeshStandardMaterial({color:0x536777}));
 p.position.set(14*Math.cos(n*Math.PI/20),2,14*Math.sin(n*Math.PI/20));scene.add(p);
}
const samples=new Map(),$=q=>document.querySelector(q);
$('footer').textContent='';
const seats=[0,1].map(i=>{
 const actor=createStudioModel(T,factory,normalizeStudioCharacter({body:i?'male':'female'}));
 actor.setLOD(1);scene.add(actor.group);actor.group.updateMatrixWorld(true);
 const player={pos:actor.group.position,vel:new T.Vector3(),onGround:true,swimming:false,pitch:0,keyboardSteering:false,slide:null,stepRise:0};
 const {solveFoot}=createSourcePose(T,actor,{floor:()=>0},player);
 const shadow=disk(new T.CircleGeometry(.44,32),0x172332,.009,.42);
 const ring=disk(new T.RingGeometry(.46,.49,48),i?0x71e2dd:0xffbc7a,.01);
 const panel=document.createElement('section'),hud=document.createElement('section');
 $('header').append(hud);$('footer').append(panel);
 hud.innerHTML='<b>'+['01 · WASD','02 · ARROWS'][i]+'</b> <span></span><i><em></em></i><i><em></em></i><i><em></em></i><output></output>';
 panel.innerHTML='<select aria-label="Fragment">'+skills.map(f=>'<option>'+f.id+'</option>').join('')+'</select> MP<input type=number aria-label="Mana per release"> ×<select aria-label="Repeat"></select><br>';
 const [pick,count]=panel.querySelectorAll('select'),mp=panel.querySelector('input');
 const note=msg=>{hud.querySelector('output').textContent=msg;};
 function sync(){
  const slot=d.kit(i).slots[0],f=skills.find(f=>f.id===slot.fragmentId);
  pick.value=f.id;mp.min=f.minMana;mp.max=Math.min(f.maxMana,60);mp.value=slot.manaPerRepeat;
  count.innerHTML=Array.from({length:f.maxRepeat},(_,j)=>'<option>'+(j+1)+'</option>').join('');
  count.value=slot.repeat;
 }
 function equip(f,m=f.minMana,n=1){
  const ok=d.command('equip',i,f.weapon,[{...preset(f),manaPerRepeat:m,repeat:n}]);
  sync();if(!ok)note('Busy or over 60 MP capacity');
 }
 panel.addEventListener('change',e=>e.target.blur());
 pick.onchange=()=>equip(skills[pick.selectedIndex]);
 count.onchange=mp.onchange=()=>equip(skills[pick.selectedIndex],+mp.value,+count.value);
 function act(k){
  note(['','Locked','Busy','Check weapon','Low MP','Low stamina','Buffered'][d.command('action',i,k)]);
 }
 const keys=i?'JKL':'FGH';
 for(const [k,label] of ['Basic','Skill','Dodge'].entries()){
  const button=document.createElement('button');button.textContent=keys[k]+' · '+label;
  button.onclick=()=>act(k+1);panel.append(button);
 }
 let gear,weapon,previous='',lastTime=0,from,blend=0,casting=false;
 function clear(){gear?.dispose();gear=null;weapon=null;previous='';casting=false;note('');}
 function draw(s,dt){
  const w=d.kit(i).w,stance=records.get('claude.stance.'+w),move=byKey[s.id];
  const old=actor.group.position;
  if(dt)player.vel.set((s.x-old.x)/dt,0,(s.z-old.z)/dt);
  const moving=!s.id&&!s.stage&&!s.stun&&dt>0&&player.vel.length()>.01;
  actor.group.position.set(s.x,0,s.z);
  shadow.position.set(s.x,.009,s.z);ring.position.set(s.x,.01,s.z);
  actor.group.rotation.y=s.stage>=3?Math.atan2(-s.awayX,-s.awayZ):Math.atan2(s.fx,s.fz);
  actor.group.updateMatrixWorld(true);
  if(weapon!==w){
   clear();weapon=w;
   gear=createGestureProps(T,actor,stance,{quality:1,mana:1,persistent:true,getOrigin:()=>actor.group.position,getGround:()=>0,getCamera:()=>camera});
  }
  const type=s.stun&&!s.stage?'stun':['','hit','heavy','blast','blast'][s.stage];
  const side=s.stage>=3||type==='stun'?'front':['front','back','left','right'][s.side];
  const reaction=type&&records.get('claude.reaction.'+type+'.'+side+'.'+w);
  const attack=move&&(move.record||records.get('claude.combat.dash'));
  const clip=reaction||attack||stance;
  const time=reaction?s.age:move?s.time*(move.record?1:.3/move.release):(d.time/hz)%stance.duration;
  const start=move&&(!casting||s.time<lastTime);
  if(clip.id!==previous||start){
   from=previous?captureGesturePose(actor):null;blend=0;previous=clip.id;
  }
  if(casting&&(!move||start))gear.finish();
  if(start)gear.begin(attack,{mana:s.paid?Math.min(3,.5+s.paid/25):0,neutral:!s.paid,nature:natures[s.nature],quality:s.paid?1:0,
    aim:{forward:{x:s.fx,y:0,z:s.fz},feet:{x:s.tx,y:0,z:s.tz},place:p=>p}});
  casting=!!move;lastTime=s.time;
  if(!samples.has(clip))samples.set(clip,createReferenceSampler(clip));
  const ch=samples.get(clip)(time);
  if(clip!==stance){
   const p=Math.min(1,move?s.time/move.release:0);
   const dx=reaction?ch.hip[0]:clip.referenceEnd[0]*p;
   const dz=reaction?ch.hip[2]:clip.referenceEnd[1]*p;
   for(const point of [ch.hip,ch.lf,ch.rf]){
    point[0]-=dx;point[2]-=dz;
   }
  }
  if(moving){
   player.yaw=actor.group.rotation.y-Math.PI;
   animatePlayer(actor,Math.min(dt,.05),d.time/hz,player,null,{}, {runSpeed:7.5,gaitSpeed:Math.min(7.5,player.vel.length())});
  }
  applyGestureTargets(T,actor,ch,clip,solveFoot,{upperBodyOnly:moving});
  blend+=dt;blendGesturePose(actor,from,Math.max(0,1-blend/.1));
  actor.group.updateMatrixWorld(true);
  if(move)gear.update(s.time,dt);else gear.idle(dt);
  hud.querySelector('span').textContent=' HP '+Math.ceil(s.hp)+'   MP '+Math.floor(s.mp)+'   SP '+Math.floor(s.sp);
  hud.querySelectorAll('em').forEach((el,j)=>el.style.width=[s.hp,s.mp,s.sp][j]+'%');
  if(type)note((s.hp?type+' · '+['front','back','left','right'][s.side]:'KO')+'  −'+s.damage.toFixed(1));
  else if(move)note(move.id+' · '+s.hits+' hits');
  else if(s.dodge)note('Dodge');
 }
 return {draw,equip,act,keys,clear,sync};
});
const held=new Set();
function steer(){
 for(const [i,[l,r,u,b]] of [['A','D','W','S'],['ARROWLEFT','ARROWRIGHT','ARROWUP','ARROWDOWN']].entries())
  d.command('steer',i,held.has(u)-held.has(b),held.has(r)-held.has(l));
}
onkeydown=e=>{
 if(e.repeat||e.target.matches('input,select'))return;
 const k=e.key.toUpperCase();
 for(const a of seats)if(a.keys.includes(k)&&k.length===1)return a.act(a.keys.indexOf(k)+1);
 held.add(k);steer();
};
onkeyup=e=>{if(held.delete(e.key.toUpperCase()))steer();};
onblur=()=>{held.clear();steer();};
function reset(){
 held.clear();d.reset();seats.forEach((a,i)=>{a.clear();a.equip(skills[i?10:7]);});
}
$('#reset').onclick=reset;
let saved;
$('#save').onclick=()=>{saved=d.save();try{localStorage.sparring=saved;}catch{}$('#save').textContent='Saved';};
$('#restore').onclick=()=>{
 const data=saved||localStorage.sparring;if(!data)return;
 d.restore(data);held.clear();steer();seats.forEach(a=>{a.clear();a.sync();});
};
function advance(n){
 d.step(n);const a=d.state(0),b=d.state(1),x=(a.x+b.x)/2,z=(a.z+b.z)/2;
 const range=Math.max(4.9,(Math.hypot(a.x-b.x,a.z-b.z)+2)*1.8/camera.aspect);
 camera.position.set(x-range,1+range*.29,z+range*.22);camera.lookAt(x,.92,z);
 seats.forEach((v,i)=>v.draw(i?b:a,n/hz));renderer.render(scene,camera);
}
reset();advance(0);
window.lab={d,seats,skills,advance,reset,paused:false};
let last=performance.now(),acc=0;
function frame(now){
 if(!window.lab.paused){
  acc+=Math.min(.2,(now-last)/1000)*hz;
  if(acc>=1){advance(Math.floor(acc));acc%=1;}
 }
 last=now;requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

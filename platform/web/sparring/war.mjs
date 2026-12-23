// A battle in the open. The front (action/front.hpp) decides how it goes and
// plays it; this gives it ground, bodies and sound, and hands whoever the
// player comes near to the arena and back.
import {POSTS} from './battle.mjs';
import {createSurvey} from './ground.mjs';
import {bakeKind,createCrowd,playhead} from './crowd.mjs';
import {byKey,skills} from './session.mjs';
// Awake at once; real bodies drawn at once; how near counts as near.
const AWAKE=8,CLOSE=9,REAL=10,NEAR=6.5,CALM=.8;
const names=['x','y','z','fx','fz','vx','vz','id','time','stage','age','awayX','awayZ','side','lift','hp','hpMax','dodge','flung','hold'];
export function createWar({T,scene,host,d,cmd,camera,openFoe,closeFoe,place,drawFoe,makeView,foes,audio,impacts,flourish,notify,player,arm=async()=>{},disarm=()=>{}}){
 let war=null,busy=false;const spare={...host,floor:()=>0,water:()=>null,contacts:()=>Array(34).fill(0),poseAction:()=>null};
 const kinds=new Map(),sight=new T.Vector3();
 // Level, roomy ground ahead or beside, seen from its flank.
 function site(p,aim){
  let best=null;const yaw=Math.atan2(aim[0],aim[2]);
  for(const turn of [0,.5,-.5,1,-1,1.6,-1.6,2.4,-2.4,3.1]){
   const x=p[0]+Math.sin(yaw+turn)*20,z=p[2]+Math.cos(yaw+turn)*20;let free=0,y=null,low=1e9,high=-1e9;
   for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++){
    const px=x+a*7,pz=z+b*7,h=host.floor(px,pz,p[1]+9);if(h===null||Math.abs(h-p[1])>9)continue;
    const w=host.water(px,pz);if(w!==null&&w-h>.5)continue;
    const q=host.moveActor(px,h,pz,.02,0,.35,1.65);if(q[0]-px<.01)continue;
    free++;low=Math.min(low,h);high=Math.max(high,h);if(!a&&!b)y=h;
   }
   const score=free-Math.max(0,high-low-4)*2-Math.abs(turn)*2;if(y!==null&&free>30&&(!best||score>best.score))best={x,y,z,score};
  }
  return best;
 }
 async function kind(key,spec){
  if(kinds.has(key))return kinds.get(key);
  const f=await openFoe(spec,null,0,spare);f.preview.actor.group.visible=true;
  const view=makeView(f.preview,()=>0),moves=[...new Set(spec.patterns.map(p=>skills.find(s=>s.id===p.steps[0].fragment)?.key).filter(Boolean))];
  // Performed far below the world, out of everybody's sight.
  const parent=f.preview.actor.group.parent,stage=new T.Scene();stage.add(f.preview.actor.group);
  try{const k=await bakeKind(T,{preview:f.preview,view,weapon:spec.weapon,size:f.frame.size,moves});kinds.set(key,k);return k;}
  finally{parent?.add(f.preview.actor.group);closeFoe(f);}
 }
 async function start({name,sides,arm:lend,seed=1},p,aim){
  if(busy||war)return false;busy=true;
  try{
   const at=site(p,aim);if(!at){notify('여기는 전장을 펼치기에 좁아');return false;}
   notify('전장을 준비하는 중…');
   const survey=createSurvey(host,{x:at.x,y:at.y,z:at.z,half:42,cell:1});
   while(!survey.read(320))await new Promise(r=>setTimeout(r));
   const index=d.claim(survey);if(index<0)throw Error('No ground');
   const flank=Math.atan2(p[0]-at.x,p[2]-at.z),ax=Math.cos(flank),az=-Math.sin(flank),b=d.battle;
   if(!b.open({seed,x:at.x,z:at.z,ax,az,ground:index}))throw Error('Invalid field');
   const units=[],needs=new Map();
   for(const [side,s] of sides.entries()){
    const sign=side?1:-1,wide=Math.max(8,Math.min(17,Math.ceil(Math.sqrt(s.troops.reduce((n,t)=>n+t[1],0)*4.4))));let k=0;
    for(const [spec,n] of s.troops)for(let q=0;q<n;q++,k++){
     const across=((k%wide)-(wide-1)/2)*2+((k*37)%10-4.5)*.07,deep=14+Math.floor(k/wide)*2.3+((k*53)%10)*.08;
     const i=b.add(side,at.x+ax*sign*deep-az*across,at.z+az*sign*deep+ax*across,spec);b.face(i,-ax*sign,-az*sign);
     units[i]={spec,key:spec.id,side,memory:{air:0,beat:((i*61)%40)/10,step:0,dt:0},ground:null,row:0,last:0,mix:0,fade:1,calm:0};
     needs.set(spec.id,spec);
    }
   }
   const self=b.add(0,p[0],p[2],{health:100,basePower:13,speed:4,size:'human',grade:'high',wits:{},patterns:[{far:1.6,steps:[{fragment:'sword.slash'}]}]},true);
   await arm(lend);for(const [key,spec] of needs)await kind(key,spec);
   const pool=[];for(const [key,spec] of needs){const n=units.filter(u=>u?.key===key).length;for(let k=0;k<Math.min(n,spec.size==='large'?1:n>5?3:2);k++){const f=await openFoe({...spec,id:'war:'+key+':'+k},null);f.preview.actor.group.visible=false;f.key=key;f.unit=-1;pool.push(f);}}
   // Shown once far below, so that nothing has to be prepared in mid-fight.
   for(const f of pool){
    const still={x:at.x,y:at.y-900,z:at.z,fx:0,fz:1,hp:1,hpMax:1,id:0,time:0,remaining:0,stage:0,side:0,age:0,vx:0,vy:0,vz:0,awayX:0,awayZ:1,lift:0,flung:0,size:f.frame.size,hold:0,dodge:0,paid:0,nature:0,target:-1,tx:0,ty:0,tz:0,mode:2,team:1,stun:0,surge:0,act:0,tempo:0,answer:0};
    drawFoe(f,host.state(),1/60,still);await new Promise(r=>requestAnimationFrame(r));f.preview.actor.group.visible=false;
   }
   const groups=[0,1].map(side=>{const g=d.territory({x0:at.x-60,z0:at.z-60,x1:at.x+60,z1:at.z+60},side?3:4);d.war(g);return g;});
   war={name,sides,at,survey,units,self,pool,groups,crowds:new Map([...needs.keys()].map(k=>[k,createCrowd(T,scene,kinds.get(k),units.length)])),rows:b.rows(),age:0,ended:0,told:false};
   notify(name+' · '+sides[0].name+' 편에 섰어');return true;
  }catch(error){d.battle.end();notify('전장을 펼치지 못했어');throw error;}
  finally{busy=false;}
 }
 const free=key=>war.pool.find(f=>f.key===key&&f.unit<0);
 function take(f,i){f.unit=i;f.preview.reset();f.seen=null;f.vx=f.vz=0;f.windup=0;f.flung=undefined;f.view.clear();f.ash=0;f.dissolve.set(1);}
 function drop(f){f.unit=-1;f.preview.actor.group.visible=false;}
 // Into the arena, exactly as it stands.
 function wake(i){
  const r=war.rows[i],u=war.units[i];let f=war.pool.find(f=>f.unit===i);
  if(!f){f=free(u.key)??war.pool.filter(f=>f.key===u.key&&f.seat===undefined).sort((a,b)=>distance(b.unit)-distance(a.unit))[0];if(!f)return false;take(f,i);}
  f.ally=!u.side;f.group=war.groups[u.side];f.war=true;f.id='war:'+i;f.down=0;
  // On the ground, never inside it: a body that starts below the surface falls
  // through the world.
  const y=host.floor(r.x,r.z,Math.max(r.y,u.ground?.to??r.y)+1.2)??host.floor(r.x,r.z,400)??r.y;
  try{place(f,r.x,y,r.z,r.fx,r.fz);}catch{f.seat=undefined;return false;}
  cmd('wounded',f.seat,Math.max(1,r.hp));d.resume(f.seat,r);d.battle.away(i);u.calm=u.idle=0;return true;
 }
 function sleep(f){
  const s=d.state(f.seat),i=f.unit;d.battle.mirror(i,{...s,id:0,stage:s.hp<=0?4:0});
  d.battle.back(i,{vx:f.vx,vz:f.vz,strain:s.strain,age:s.hp<=0?s.age:0});
  cmd('dismiss',f.seat);foes.delete(f.id);f.seat=undefined;f.war=false;
 }
 // Beside the player, or only on the other side of a wall?
 const open=i=>{const r=war.rows[i],a=player(),dx=r.x-a.x,dy=r.y-a.y,dz=r.z-a.z,n=Math.hypot(dx,dy,dz);return n<.4||host.ray({x:a.x,y:a.y+1,z:a.z},{x:dx/n,y:dy/n,z:dz/n},n)>n*.95;};
 const distance=i=>i<0?1e9:Math.hypot(war.rows[i].x-player().x,war.rows[i].z-player().z);
 function step(){
  if(!war)return;
  const b=d.battle,a=player();war.age+=1/60;
  b.mirror(war.self,{...a,id:0},13*(1+a.momentum/400)*(a.surge>0?1.5:1));
  for(const f of war.pool)if(f.seat!==undefined)b.mirror(f.unit,d.state(f.seat));
  b.step();war.rows=b.rows();
  if(d.time%6===0){
   const reach=a.weapon===3||a.weapon===4?15:0,near=a.hp>0?NEAR:0,list=b.stirred(war.self,near,reach).filter(i=>i!==war.self).slice(0,AWAKE),on=new Set(list);
   for(const f of [...war.pool]){
    if(f.seat===undefined)continue;const s=d.state(f.seat),u=war.units[f.unit];
    u.calm=on.has(f.unit)&&s.foe>=0?0:u.calm+.1;
    // Nothing has come of it: the battle finds it somebody else.
    u.idle=s.id||s.stage||s.shield>0||distance(f.unit)<3&&open(f.unit)?0:(u.idle??0)+.1;const vain=u.idle>5;if(vain)u.rest=war.age+12;
    if(s.hp<=0?s.age>=1.45:(vain||u.calm>CALM)&&!s.stage&&!s.id&&!s.dodge&&!s.lift&&f.footed!==false)sleep(f);
   }
   let awake=war.pool.filter(f=>f.seat!==undefined).length;
   for(const i of list)if(awake<AWAKE&&POSTS[war.rows[i].post]!=='away'&&war.rows[i].hp>0&&!war.rows[i].lift&&!(war.units[i].rest>war.age)&&wake(i))awake++;
  }
  let heard=0;
  for(const h of b.blows()){
   const r=Math.hypot(h.x-a.x,h.z-a.z);if(r>30)continue;const at={x:h.x,y:h.y,z:h.z},w=war.units[h.source]?.spec.weapon;
   if(heard++<2)audio.play(h.stage?'impact':'parry',at,{weapon:w,wood:true,magic:w==='wand',reaction:['','hit','heavy','blast','fatal'][h.stage]});
   if(r<16){const q=war.rows[h.source];if(!h.stage)flourish.clash(h.x,h.y,h.z);else impacts.hit({quiet:true,damage:h.damage,share:h.damage/war.rows[h.target].hpMax,mana:0,skillId:byKey[h.move]?.id,nature:'',point:at,origin:{x:q.x,y:q.y+1,z:q.z},reaction:h.stage>2?'blast':'hit',castId:war.age});}
  }
  // Shots carry: heard across the field, each with its cloud.
  let volley=0;war.rows.forEach((r,i)=>{
   const u=war.units[i],fired=!!r.released&&r.id>0&&byKey[r.id]?.id==='jochong.jfire';if(!u||fired===!!u.fired)return;u.fired=fired;
   if(!fired||POSTS[r.post]==='away')return;const y=(u.ground?.y??r.y)+1.45;
   if(volley++<2)audio.play('shot',{x:r.x,y,z:r.z},.7);
   if(!war.pool.some(f=>f.unit===i))flourish.powder(r.x+r.fx*1.1,y,r.z+r.fz*1.1,r.fx,r.fz);
  });
  if(b.over>=0&&!war.told){war.told=true;notify(war.name+' · '+war.sides[b.over].name+' 쪽이 이겼어');}
  if(war.told&&!(war.pool.some(f=>f.seat!==undefined&&d.state(f.seat).stage)))war.ended+=1/60;
  // Out of sight it goes on by itself; the news of it still arrives.
  if(war.ended>9)end();
 }
 // The battle knows the ground by the metre. What is drawn stands on the real
 // one, asked again only after a step.
 function level(r,u,dt){
  const g=u.ground??={x:Infinity,z:0,to:r.y,y:null,sx:0,sz:0};
  if(Math.abs(r.x-g.x)+Math.abs(r.z-g.z)>.1){
   g.x=r.x;g.z=r.z;g.to=host.floor(r.x,r.z,r.y+1)??r.y;
   const h=(x,z)=>{const v=d.standing(r.x+x,r.z+z);return v>-1e8?v:r.y;};
   g.sx=Math.max(-.8,Math.min(.8,(h(.5,0)-h(-.5,0))));g.sz=Math.max(-.8,Math.min(.8,(h(0,.5)-h(0,-.5))));
  }
  g.y=g.y===null||Math.abs(g.to-g.y)>2.5?g.to:g.y+(g.to-g.y)*(1-Math.exp(-(g.to>g.y?26:18)*dt));return g;
 }
 const EDGE=33;
 function render(p,dt){
  if(!war)return;
  const rows=war.rows,eye=camera.position,ahead=camera.getWorldDirection(sight);war.beat=(war.beat??0)+1;
  for(const c of war.crowds.values())c.begin();
  // The nearest ones are real bodies, as many as there are.
  const near=[];rows.forEach((r,i)=>{if(i!==war.self&&POSTS[r.post]!=='gone'&&Math.hypot(r.x-eye.x,r.z-eye.z)<150)near.push([Math.hypot(r.x-eye.x,r.z-eye.z),i]);});near.sort((x,y)=>x[0]-y[0]);
  const want=new Set(near.filter(q=>q[0]<CLOSE).slice(0,Math.max(0,REAL-war.pool.filter(f=>f.seat!==undefined).length)).map(q=>q[1]));
  for(const f of war.pool)if(f.seat===undefined&&f.unit>=0&&!want.has(f.unit)&&(distance(f.unit)>CLOSE+2||POSTS[rows[f.unit].post]==='gone'))drop(f);
  for(const i of want)if(!war.pool.some(f=>f.unit===i)){const f=free(war.units[i].key);if(f)take(f,i);}
  const real=new Map(war.pool.filter(f=>f.unit>=0).map(f=>[f.unit,f]));
  for(const [far,i] of near){
   const r=rows[i],u=war.units[i],f=real.get(i);
   // The fallen fade away after a while.
   // Whoever runs is lost from sight before the field ends.
   u.fade=r.hp<=0?Math.max(0,1-Math.max(0,r.quiet-7)/1.2):POSTS[r.post]==='flee'?Math.max(0,Math.min(1,1-(Math.hypot(r.x-war.at.x,r.z-war.at.z)-EDGE)/4.5,(9-r.quiet)/1.5)):1;
   const g=f?.seat===undefined?level(r,u,dt):null;
   if(f){
    if(f.seat===undefined){
     if(u.fade<=0){drop(f);continue;}
     const s={side:0,remaining:r.id?1:0,paid:0,nature:0,target:r.foe,mode:r.id?4:r.stage?6:r.hp<=0?7:2,team:u.side,stun:0,surge:0,act:0,tempo:0,answer:0,size:f.frame.size};for(const k of names)s[k]=r[k];
     s.y=g.y;
     const q=rows[r.foe]??r;Object.assign(s,{tx:q.x,ty:q.y,tz:q.z,vy:r.climb});if(r.stage>=3){s.vx=r.flingX;s.vz=r.flingZ;}
     f.preview.actor.group.visible=true;f.x=r.x;f.y=g.y;f.z=r.z;
     // A little further off every other frame is enough.
     f.owed=(f.owed??0)+dt;if(far<6||(war.beat+i)%2){drawFoe(f,p,f.owed,s);f.owed=0;}f.dissolve.set(u.fade);
    }
    continue;
   }
   if(u.fade<=0||far>6&&(r.x-eye.x)*ahead.x+(r.z-eye.z)*ahead.z<-2)continue;
   const c=war.crowds.get(u.key),m=u.memory;m.dt=dt;
   const {clip,row}=playhead(c.kind.clips,{...r,size:c.kind.size??0},m);
   if(clip!==u.clip){u.last=u.row;u.mix=u.clip?1:0;u.clip=clip;}
   u.row=row;u.mix=Math.max(0,u.mix-dt/.16);
   c.add(far,r.x,g.y+(r.stage>=3?0:r.lift),r.z,r.stage>=3||r.hp<=0?Math.atan2(-r.awayX,-r.awayZ):Math.atan2(r.fx,r.fz),row,u.last,u.mix,u.fade,g.sx,g.sz);
  }
  for(const c of war.crowds.values())c.end();
 }
 function end(){
  if(!war)return;
  for(const f of war.pool){if(f.seat!==undefined){cmd('dismiss',f.seat);foes.delete(f.id);}closeFoe(f);}
  for(const c of war.crowds.values())c.dispose();
  for(const g of war.groups)d.disband(g);
  d.battle.end();war=null;disarm();
 }
 return {start,step,render,end,get on(){return !!war;},get busy(){return busy;},get field(){return war;},
  get state(){return war?{name:war.name,standing:[0,1].map(s=>d.battle.standing(s)),awake:war.pool.filter(f=>f.seat!==undefined).length,left:[0,1].map(s=>war.rows.filter((r,i)=>i!==war.self&&war.units[i].side===s&&r.hp>0&&POSTS[r.post]!=='gone').length)}:null;}};
}

// Residents around a fight. The schedule and the economy keep running in the
// world authority; this only decides where a body stands meanwhile and what it
// remembers. Everyone moves over the ground by the same rules as the player.
const BENDS=[.55,-.55,1.15,-1.15,1.7,-1.7],SIGHT=45,HEARING=400;
const rules={
 fight:{near:9,safe:14,speed:3.6},
 // Sparring is recognisable: people only make room and watch.
 spar:{near:3.6,safe:5.4,speed:1.7}
};
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const polite=line=>/(요|죠|니다)[.?!…]*$/.test(line??'');
export const isGuard=r=>r.title==='경비병';
// minute: world minutes since the start; a day holds 1440 of them.
const when=(from,to)=>{
 const days=Math.floor(to/1440)-Math.floor(from/1440);
 return days>1?'얼마 전':days===1?'어제':to-from<180?'아까':'오늘';
};
export function remarkText(r,news,minute,role){
 const w=when(news.minute,minute),{place}=news,soft=polite(r.line);
 if(news.result==='lost'){
  if(isGuard(r))return `${w} ${place}에서 쓰러졌다고 들었어. 혼자 버티지 말고 물러날 줄도 알아야지.`;
  return soft?`${w} ${place}에서 쓰러졌다면서요. 몸은 좀 괜찮아요?`:`${w} ${place}에서 쓰러졌다며. 몸은 좀 괜찮고?`;
 }
 if(isGuard(r)){
  if(role==='helped')return '둘이라 빨리 끝났군. 다음에도 소리가 들리면 가지.';
  if(role==='late')return '싸우는 소리를 듣고 달려왔는데 벌써 끝났군. 네가 한 거냐?';
  return `${w} ${place}에서 싸운 게 너냐? 덕분에 그쪽 길이 조용해졌어.`;
 }
 if(role==='seen')return soft?`${w} 싸우는 거 봤어요. 다친 데는 없어요?`:`${w} 싸우는 거 봤어. 다친 데는 없고?`;
 return soft?`${w} ${place}에서 싸운 게 당신이었군요. 그쪽 길이 조용해졌대요.`:`${w} ${place}에서 싸운 게 너냐? 그쪽 길이 조용해졌다더라.`;
}
const gossip=id=>(id*2654435761>>>0)%5<3;

export function createBystanders({host,residents,ray,visible=()=>true}){
 const byId=new Map(residents.map(r=>[r.id,r])),away=new Map();
 let news=[],guard=null,clock=0,rows=new Map(),quiet=0;
 const read=()=>{rows=new Map(host.targets().filter(t=>byId.has(t.id)).map(t=>[t.id,{x:t.position[0],y:t.position[1],z:t.position[2],visible:t.visible}]));};
 // One tick on foot. The ground decides how it gets over things; what stops it
 // is walked round, a little further out each time.
 const done=b=>{b?.body?.close();if(b)b.body=null;};
 function walk(b,dx,dz,speed,dt){
  const n=Math.hypot(dx,dz);if(n<1e-6)return false;
  if(!b.body){b.body=host.walker(b.x,b.y,b.z,{mantle:1.2});if(!b.body)return false;b.pace=0;}
  b.pace=Math.min(speed,(b.pace??0)+7*dt,n/dt);
  const turn=(b.detour=(b.detour??0)-dt)>0?b.bend:0,c=Math.cos(turn),s=Math.sin(turn);
  const q=b.body.walk((dx*c+dz*s)/n,(dz*c-dx*s)/n,b.pace),gone=Math.hypot(q[0]-b.x,q[2]-b.z);
  b.vx=(q[0]-b.x)/dt;b.vz=(q[2]-b.z)/dt;[b.x,b.y,b.z]=q;b.row=q;
  if(q[12]||gone>=b.pace*dt*.35){b.stuck=0;return true;}
  b.stuck=(b.stuck??0)+dt;b.tries=(b.tries??0)+1;
  if(b.tries%4===0){b.bend=BENDS[(b.tries/4+b.id)%BENDS.length|0];b.detour=.6;}
  return b.stuck<.5;
 }
 // Out of the player's sight only the distance matters.
 function travel(b,to,speed,dt,p){
  const dx=to.x-b.x,dz=to.z-b.z,n=Math.hypot(dx,dz);
  if(n<1e-6)return;
  const seen=Math.hypot(b.x-p[0],b.z-p[2])<SIGHT;
  if(seen&&(b.stuck??0)<1.2){walk(b,dx,dz,speed,dt);return;}
  done(b);const k=Math.min(1,speed*dt/n),x=b.x+dx*k,z=b.z+dz*k,y=host.floor(x,z,b.y+3)??host.floor(x,z,400)??b.y;
  b.vx=dx/n*speed;b.vz=dz/n*speed;Object.assign(b,{x,y,z});
  if(seen&&(b.glide=(b.glide??0)+dt)>.6)b.stuck=b.glide=0;
 }
 const nearest=(b,danger)=>danger.reduce((best,q)=>{const d=flat(b,q);return !best||d<best.d?{q,d}:best;},null);
 const look=(b,q)=>{b.vx=b.vz=b.pace=0;b.yaw=Math.atan2(q.x-b.x,q.z-b.z);};
 function make(id,at){return {id,x:at.x,y:at.y,z:at.z,vx:0,vz:0,yaw:null,trail:[],wait:0};}
 function avoid(b,danger,dt,p){
  const at=nearest(b,danger);
  if(at){
   const rule=rules[at.q.kind];b.wait=2+b.id%4*.6;
   if(b.calm?at.d<rule.near:at.d<rule.safe){
    b.calm=false;b.yaw=null;
    const last=b.trail.at(-1);if(!last||flat(last,b)>.6)b.trail.push({x:b.x,z:b.z});
    // Cornered: stay and keep watching.
    if(!walk(b,b.x-at.q.x,b.z-at.q.z,rule.speed,dt)&&b.stuck>.4)look(b,at.q);
   }else{b.calm=true;look(b,at.q);}
   return true;
  }
  if((b.wait-=dt)>0){b.vx=b.vz=0;return true;}
  b.yaw=null;
  const home=rows.get(b.id);
  if(!home?.visible||Math.hypot(b.x-p[0],b.z-p[2])>SIGHT)return false;
  // Back the way it came, then to wherever the day has moved on to.
  const next=b.trail.at(-1);
  if(next){if(flat(b,next)<.3||b.stuck>1){b.trail.pop();b.stuck=0;}else walk(b,next.x-b.x,next.z-b.z,1.6,dt);return true;}
  if(flat(b,home)<.12)return false;
  travel(b,home,1.6,dt,p);return true;
 }
 function patrol(danger,dt,p){
  const fight=danger.find(q=>q.kind==='fight'),spar=danger.find(q=>q.kind==='spar');
  if(!guard){
   const q=fight??spar;if(!q)return;
   const range=fight?HEARING:28;let best=null;
   for(const [id,at] of rows){
    const d=flat(at,q);if(at.visible&&isGuard(byId.get(id))&&d<range&&(!best||d<best.d))best={id,at,d};
   }
   if(!best)return;
   guard={...make(best.id,best.at),phase:fight?'run':'watch',wait:fight?1.2:.4,late:false,place:{x:q.x,z:q.z}};
   return;
  }
  const g=guard;
  if(fight&&g.phase!=='fight'){g.phase='run';g.place={x:fight.x,z:fight.z};}
  if(g.phase==='fight')return;
  if(!fight&&['run','join'].includes(g.phase))g.late=true;
  if(g.wait>0&&g.phase!=='look'){g.wait-=dt;g.vx=g.vz=0;return;}
  if(g.phase==='run'){
   const you={x:p[0],z:p[2]},to=fight??(flat(g.place,you)<60?you:g.place),d=flat(g,to);
   g.yaw=null;
   if(fight&&d<8&&Math.hypot(g.x-p[0],g.z-p[2])<SIGHT){g.phase='join';look(g,fight);return;}
   if(!fight&&d<2){g.phase='look';g.wait=14;return;}
   travel(g,to,Math.hypot(g.x-p[0],g.z-p[2])<SIGHT?5.4:7,dt,p);
  }else if(g.phase==='join'){
   if(!fight){g.phase='look';g.wait=14;}else look(g,fight);
  }else if(g.phase==='watch'){
   const at=nearest(g,danger);
   if(!at){g.phase='look';g.wait=2;return;}
   if(at.d>7){g.yaw=null;walk(g,at.q.x-g.x,at.q.z-g.z,2.2,dt);}
   else if(at.d<4){g.yaw=null;if(!walk(g,g.x-at.q.x,g.z-at.q.z,2,dt))look(g,at.q);}
   else look(g,at.q);
  }else if(g.phase==='look'){
   if(spar){g.phase='watch';return;}
   if((g.wait-=dt)<=0){g.phase='back';g.yaw=null;}else look(g,{x:p[0],z:p[2]});
  }else{
   const home=rows.get(g.id);
   if(!home?.visible||flat(g,home)<.12){done(guard);guard=null;return;}
   travel(g,home,Math.hypot(g.x-p[0],g.z-p[2])<SIGHT?2.4:7,dt,p);
  }
 }
 function step(dt,p,danger){
  quiet=danger.length?0:quiet+dt;
  if(quiet>1&&!away.size&&!guard)return;
  if(clock++%6===0){
   read();
   for(const [id,at] of rows){
    if(!at.visible||away.has(id)||guard?.id===id||isGuard(byId.get(id))||Math.hypot(at.x-p[0],at.z-p[2])>SIGHT)continue;
    const q=nearest(at,danger);
    if(q&&q.d<rules[q.q.kind].near&&Math.abs(q.q.y-at.y)<2.5&&ray([at.x,at.y+1.4,at.z],[q.q.x,q.q.y+1,q.q.z])>.97)away.set(id,make(id,at));
   }
  }
  for(const [id,b] of away)if(!avoid(b,danger,dt,p)){done(b);away.delete(id);}
  patrol(danger,dt,p);
 }
 // Who could see this place just now.
 function watchers(at){
  return [...away.values()].filter(b=>flat(b,at)<30).map(b=>b.id);
 }
 function report(entry){news.push({told:[],...entry});news=news.slice(-4);}
 function remark(id,minute){
  const r=byId.get(id);if(!r)return null;
  for(const n of [...news].reverse()){
   if(n.told.includes(id))continue;
   const role=n.helped===id?'helped':guard?.id===id&&guard.late?'late':n.seen.includes(id)?'seen':null;
   // Word needs an hour to go round, and not everyone brings it up.
   if(!role&&(minute-n.minute<60||!(isGuard(r)||gossip(id))))continue;
   n.told.push(id);return remarkText(r,n,minute,role);
  }
  return null;
 }
 return {step,watchers,report,remark,
  // null: the scheduled body is right. hidden: another view draws this person.
  overlay(id){
   const b=guard?.id===id?guard:away.get(id);
   return b?{x:b.x,y:b.y,z:b.z,vx:b.vx,vz:b.vz,yaw:b.yaw,row:b.body?b.row:null,surface:b.body?.host??null,hidden:b.phase==='fight'}:null;
  },
  // Nobody starts a conversation while blows are being exchanged.
  near(p,reach=2.4){
   let best=null;if(!quiet)return 0;
   for(const b of [...away.values(),...(guard&&guard.phase!=='fight'?[guard]:[])]){
    const d=Math.hypot(b.x-p[0],b.z-p[2]);if(Math.abs(b.y-p[1])<1.2&&d<(best?.d??reach))best={id:b.id,d};
   }
   return best?.id??0;
  },
  get joining(){return guard?.phase==='join'?guard:null;},
  joined(){if(guard){done(guard);guard.phase='fight';}},
  // The guard leaves the fight where its body stood.
  released(at){if(guard){Object.assign(guard,{x:at.x,y:at.y,z:at.z,vx:0,vz:0,phase:'look',wait:8,late:false});}},
  get guard(){return guard?.id??0;},
  save:()=>({news,guard:guard&&{id:guard.id,phase:guard.phase,late:guard.late,x:guard.x,y:guard.y,z:guard.z,wait:guard.wait,place:guard.place??null}}),
  restore(saved){
   for(const b of away.values())done(b);done(guard);away.clear();news=structuredClone(saved?.news??[]);
   const g=saved?.guard;guard=g&&byId.has(g.id)?{...make(g.id,g),...g}:null;clock=0;quiet=0;
  }};
}

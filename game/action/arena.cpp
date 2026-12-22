#include "game/action/arena.hpp"
#include <algorithm>
namespace sb::action {
namespace {
constexpr double tiny=1e-9;
double wrap(double a){return std::atan2(std::sin(a),std::cos(a));}
double heading(Vec v){return std::atan2(v.x,v.z);}
Vec facing(double yaw){return {std::sin(yaw),std::cos(yaw)};}
double ease(double x){x=std::clamp(x,0.,1.);return x*x*(3-2*x);}
}
double Move::progress(double t)const{
 if(curve.empty())return 0;
 const double index=std::min(t/curveStep,double(curve.size()-1));
 const auto i=std::size_t(index);
 return curve[i]+(curve[std::min(i+1,curve.size()-1)]-curve[i])*(index-double(i));
}
int classify(double maximum,double hp,double damage){
 if(hp<=0||damage<=0)return 0;
 if(damage>=hp)return 4;
 const double q=damage/((maximum+hp)/2);
 return q>=.35?3:q>=.15?2:1;
}
bool Arena::locked(const Seat& s)const{return s.hp<=0||s.stun>0||(s.stage&&s.age<responses[s.stage].lock);}
bool Arena::hostile(int a,int b)const{return a!=b&&seats[b].present&&seats[b].hp>0&&seats[a].team!=seats[b].team;}
void Arena::stop(Seat& s){
 if(s.paid){
  s.mp=std::min(s.mpMax,s.mp+s.paid*(s.remaining-int(s.released)));
  s.delay=s.mpWait;
 }
 s.id=s.remaining=s.paid=s.queued=0;s.t=0;s.released=false;s.struck=0;
}
void Arena::stun(int i,double duration){
 auto& s=seats.at(i);
 if(duration>0&&s.hp>0){if(s.id)stop(s);s.stun=duration;}
}
// Direction and optional approach are chosen once, when an action commits.
// The same heading drives the pose, the contact geometry and any projectile.
void Arena::aim(int i){
 auto& s=seats[i];const auto& m=moves[s.id];
 const bool melee=m.shape!=ray&&!m.targeted;
 s.slide={};s.target=-1;
 if(s.brain.on)s.target=hostile(i,0)?0:-1;
 else{
  if(s.input.length()>0)s.face=s.input;
  const double range=melee?reach(s)+tuning.magnet:std::max(m.range,tuning.rangedRange),limit=melee?tuning.meleeCos:tuning.rangedCos;
  double best=INFINITY;
  for(int j=0;j<int(seats.size());++j){
   const auto& b=seats[j];
   if(barrier||!hostile(i,j)||s.occluded>>j&1||std::abs(b.y-s.y)>tuning.vertical)continue;
   const Vec v=b.pos-s.pos;const double d=v.length(),flat=std::max(0.,d-b.radius);
   if(flat>range)continue;
   const double alignment=d>1e-6?v.dot(s.face)/d:1;
   const bool close=flat<=tuning.nearby;
   if(!close&&alignment<limit)continue;
   double score=(1-alignment)*1.4+flat/std::max(range,1e-6);
   if(close)score-=.25*(1-flat/tuning.nearby);
   if(s.brain.chosen==j+1)score-=tuning.sticky;
   if(score<best){best=score;s.target=j;}
  }
  if(s.target>=0)s.brain.chosen=s.target+1;
 }
 const double fallback=m.shape==ground?m.forward+m.forwardMana*charge(s.paid):m.range;
 s.aim=s.pos+s.face*fallback;s.aimY=s.y;
 if(s.target<0)return;
 const auto& b=seats[s.target];const Vec v=b.pos-s.pos;const double d=v.length();
 if(d>tiny)s.face=v.unit();
 if(melee&&!s.brain.on){
  const double wanted=std::max(0.,d-b.radius)-reach(s)*.78;
  if(wanted>.05)s.slide=s.face*std::max(0.,std::min(tuning.magnet,wanted)-std::max(0.,m.travel));
 }
 if(m.targeted||m.shape==ray){s.aim=s.pos+s.face*std::min(d,m.range);s.aimY=b.y;}
}
void Arena::begin(int i,Slot v,bool paid){
 auto& s=seats[i];const auto& m=moves[v.id];
 s.spDelay=s.spWait;s.mp=std::max(0.,s.mp-v.mp*v.count);s.sp=std::max(0.,s.sp-(paid?m.sp*v.count:0));
 s.committed=false;s.id=v.id;s.remaining=v.count;s.paid=v.mp;s.nature=v.nature;
 s.t=0;s.released=false;s.struck=0;aim(i);
}
int Arena::start(int i,bool paid){
 auto& s=seats.at(i);
 if(!s.present||locked(s)||s.dodge>0)return 1;
 if(s.id){
  if(!s.queued&&s.remaining==1&&s.t>=moves[s.id].recovery&&s.released){s.queued=paid?2:1;return 6;}
  return 2;
 }
 if(paid&&s.slots.empty())return 3;
 const Slot v=paid?s.slots[s.cursor]:Slot{s.basic,0,1,0};
 if(!v.id)return 3;
 const auto& m=moves[v.id];
 if(m.weapon&&m.weapon!=s.weapon)return 3;
 if(s.mp+tiny<v.mp*v.count)return 4;
 if(paid&&s.sp+tiny<m.sp*v.count)return 5;
 begin(i,v,paid);return 0;
}
void Arena::beginDodge(Seat& s){
 s.spDelay=s.spWait;s.dodge=tuning.roll;s.sp-=tuning.dodgeSP;s.buffer=0;s.cool=tuning.roll+tuning.cooldown;s.queued=0;
 s.slide=s.input.length()>0?s.input:s.face;s.left=s.pos;s.graced=false;
}
int Arena::dodge(int i){
 auto& s=seats.at(i);
 if(!s.present||s.hp<=0)return 1;
 if(s.sp<tuning.dodgeSP)return 5;
 if(s.id||locked(s)||s.cool>0){s.buffer=tuning.buffer;return 6;}
 beginDodge(s);return 0;
}
// A released projectile or delayed area is an independent world effect.
void Arena::release(int i){
 auto& s=seats[i];const auto& m=moves[s.id];
 s.released=true;++s.releases;
 if(s.paid&&!s.committed&&!s.slots.empty()){s.cursor=(s.cursor+1)%int(s.slots.size());s.committed=true;}
 if(m.shape==ground&&!m.targeted){s.aim=s.pos+s.face*m.range;s.aimY=s.y;}
 if(m.shape!=ray&&m.delay<=0)return;
 Shot q;q.owner=i;q.team=s.team;q.move=s.id;q.paid=s.paid;q.nature=s.nature;q.origin=s.pos;
 q.power=force(s);
 const double k=charge(s.paid);
 if(m.shape==ray){
  q.pos=q.from=s.pos+s.face*.35;q.dir=s.face;q.y=q.fromY=s.y+1.1;
  q.speed=m.speed+m.speedMana*k+m.speedInverse/(k>0?k:1);q.life=m.life+m.lifeMana*k;q.radius=m.radius+m.growth*k;
  if(s.target>=0){const double flat=(s.aim-q.pos).length();if(flat>.2)q.rise=std::clamp((s.aimY+.9-q.y)/flat,-1.2,1.2);}
 }else{q.area=true;q.pos=q.from=s.aim;q.y=q.fromY=s.aimY;q.delay=m.delay;q.radius=m.radius+m.growth*k;}
 shots.push_back(q);
}
bool Arena::advance(int i){
 auto& s=seats[i];const double dt=tuning.dt;
 auto decay=[&](double& v){v=std::max(0.,v-dt);if(v<tiny)v=0;};
 // Contact freeze stops this body's own clock only; the world keeps moving.
 if(s.hold>0){decay(s.hold);return false;}
 decay(s.spDelay);decay(s.cool);decay(s.stun);
 if(s.momentumDelay>0)decay(s.momentumDelay);else s.momentum=std::max(0.,s.momentum-tuning.momentumDecay*dt);
 if(s.stage){
  const auto& r=responses[s.stage];
  if(r.shove)s.pos=s.pos+s.away*(r.shove*(ease((s.age+dt)/r.time)-ease(s.age/r.time)));
  if(s.hp<=0){s.age=std::min(s.age+dt,r.duration);return false;}
  s.age+=dt;if(s.age>=r.duration)s.stage=0;
 }
 if(s.hp<=0)return false;
 if(s.hpRate>0&&s.hp<s.hpMax){
  if(s.hpDelay>0)decay(s.hpDelay);else s.hp=std::min(s.hpMax,s.hp+dt*s.hpRate);
 }
 if(!s.paid){
  if(s.delay>0)decay(s.delay);
  else s.mp=std::min(s.mpMax,s.mp+dt*s.mpRate);
 }
 if(s.buffer>0&&!s.id&&!locked(s)&&s.cool<=0&&s.sp>=tuning.dodgeSP)beginDodge(s);
 decay(s.buffer);
 if(s.dodge>0){
  const double before=s.dodge;decay(s.dodge);
  s.pos=s.pos+s.slide*(tuning.distance*(before*before-s.dodge*s.dodge)/(tuning.roll*tuning.roll));
  return false;
 }
 if(!s.id){
  if(s.spDelay<=0)s.sp=std::min(s.spMax,s.sp+dt*s.spRate);
  if(locked(s))return false;
  if(s.brain.on)s.pos=s.pos+s.brain.drive*dt;
  else if(s.input.length()>0){s.face=s.input;s.pos=s.pos+s.input*(tuning.walk*dt);}
  return false;
 }
 const auto& m=moves[s.id];
 const double before=s.t;
 const bool tail=before>=m.recovery;
 double rate=tail?(s.remaining==1&&(s.buffer>0||s.input.length()>0)?3.5:s.brain.on?1:1.25):1;
 // A hostile footprint leaves enough time to walk out of it.
 if(s.brain.on&&m.cue>=0&&before>=m.cue&&before<m.release){
  const double lead=m.release-m.cue;
  rate=lead/(lead+(m.radius+m.growth*charge(s.paid)+.35)/tuning.walk);
 }
 s.t+=dt*rate;
 auto progress=[&](double t){return std::min(1.,t/m.release);};
 if(!barrier)s.pos=s.pos+s.slide*(progress(s.t)-progress(before))+s.face*(m.travel*(m.progress(s.t)-m.progress(before)));
 if(!s.released&&s.t+tiny>=m.release)release(i);
 if(s.t+tiny>=m.duration){
  if(--s.remaining){s.t=0;s.released=false;s.struck=0;aim(i);}
  else{
   const int q=s.queued;s.released=false;stop(s);
   if(s.brain.on)++s.brain.order;
   if(q&&s.buffer<=0)start(i,q==2);
  }
  return false;
 }
 return s.released&&m.shape!=ray&&m.delay<=0&&s.t<m.end;
}
const Attack* Arena::pick(const Seat& s)const{
 const auto& a=s.brain.attacks;return a.empty()?nullptr:&a[s.brain.order%a.size()];
}
bool Arena::attackReady(const Seat& s,double distance)const{
 const auto* a=pick(s);
 return a&&s.hp>0&&!s.stage&&s.stun<=0&&!s.id&&s.brain.wait<=0&&s.mp+tiny>=a->mp&&distance<=a->range+1.15&&s.brain.sees;
}
bool Arena::canStart(const Seat& s,Vec v)const{
 const double d=v.length();
 return attackReady(s,d)&&d<=pick(s)->range&&(d<.04||std::abs(wrap(heading(v)-s.brain.yaw))<.28);
}
void Arena::steer(Seat& s,Vec v,double maximum){
 auto& b=s.brain;const double distance=v.length();
 b.drive={};if(distance<.035)return;
 const double desired=heading(v),speed=std::min(distance/tuning.dt,maximum);
 b.heading=b.steering?b.heading+wrap(desired-b.heading)*(1-std::exp(-11*tuning.dt)):desired;b.steering=true;
 // Keep a detour that worked for a moment before trying the straight line.
 constexpr double offsets[]={0,.58,-.58,1.18,-1.18,1.64};
 b.drive=facing(b.heading+offsets[b.probe]*b.strafe)*speed;
}
void Arena::think(int i,bool turn,bool may){
 auto& s=seats[i];auto& b=s.brain;const double dt=tuning.dt;
 if(s.hold>0)return;
 b.wait=std::max(0.,b.wait-dt);b.probeTime=std::max(0.,b.probeTime-dt);if(b.probeTime<=0)b.probe=0;
 b.drive={};
 auto rotate=[&](double to){
  const double delta=wrap(to-b.yaw),limit=3.4*dt;
  b.yaw=wrap(b.yaw+std::clamp(delta*(1-std::exp(-10*dt)),-limit,limit));s.face=facing(b.yaw);
 };
 if(s.hp<=0){b.mode=down;return;}
 if(s.stage||s.stun>0){b.mode=staggered;b.steering=false;b.yaw=heading(s.face);return;}
 const auto& group=groups[b.group];const auto& foe=seats[0];
 const bool engaged=group.engaged;
 if(s.id){
  const auto& m=moves[s.id];
  if(!engaged&&!s.released)stop(s);
  else{b.mode=s.t<m.end?casting:recovering;b.steering=false;return;}
 }
 if(!engaged){
  const Vec v=b.home-s.pos;
  if(v.length()>.12){b.mode=returning;rotate(heading(v));steer(s,v,b.speed);}
  else{b.mode=idle;b.steering=false;rotate(heading(b.homeFace));}
  return;
 }
 const Vec v=foe.pos-s.pos;const double distance=v.length(),to=distance>.03?heading(v):b.yaw;
 rotate(to);
 const auto* attack=pick(s);const double range=attack?attack->range:2;
 const bool press=turn||(foe.id&&foe.t>=moves[foe.id].recovery);
 const double off=press?range*b.keep:b.standby;
 if(may&&turn&&canStart(s,v)){
  s.face=v.unit();b.spent=true;b.wait=b.rest;b.mode=casting;b.steering=false;
  const auto a=*attack;begin(i,{a.id,a.mp,1,a.nature},a.mp>0);return;
 }
 if(distance>(press?std::max(off+.05,range*.9):off+.2)){
  b.mode=pursuit;steer(s,v*((distance-off)/distance),b.speed);
 }else{
  b.mode=guard;
  const double radial=std::clamp((distance-off)*1.3,-.8,.65),tangent=press?0:b.strafe*.8;
  const Vec ahead=facing(to),side{ahead.z,-ahead.x};
  steer(s,ahead*radial+side*tangent,b.speed);
 }
}
// Reservation permits approach; only the staggered starter may commit a cast.
void Arena::coordinate(){
 const double dt=tuning.dt;
 std::vector<char> may(seats.size());
 for(int g=0;g<int(groups.size());++g){
  auto& q=groups[g];if(!q.on)continue;
  const auto& foe=seats[0];
  auto inside=[&](double m){return foe.pos.x>=q.x0-m&&foe.pos.x<=q.x1+m&&foe.pos.z>=q.z0-m&&foe.pos.z<=q.z1+m;};
  if(!foe.present||foe.hp<=0){q.engaged=false;q.outside=0;}
  else if(!q.engaged){q.engaged=inside(0);q.outside=0;}
  else if(inside(2.5))q.outside=0;
  else if((q.outside+=dt)>=.8)q.engaged=false;
  std::vector<int> agents;
  for(int i=1;i<int(seats.size());++i)if(seats[i].present&&seats[i].brain.on&&seats[i].brain.group==g)agents.push_back(i);
  if(!q.engaged){q.wait=0;for(int i:agents)seats[i].brain.slotted=false;continue;}
  q.wait=std::max(0.,q.wait-dt);
  auto busy=[&](const Seat& s){return s.id&&s.t<moves[s.id].end;};
  int used=0;
  for(int i:agents){
   auto& s=seats[i];auto& b=s.brain;if(!b.slotted)continue;
   if(s.hp<=0||(!busy(s)&&(b.spent||b.lease<=dt))){b.slotted=false;if(q.limit==1)q.wait=std::max(q.wait,.45);}
   else{if(!busy(s))b.lease-=dt;++used;}
  }
  for(int k=0;k<int(agents.size())&&used<q.limit;++k){
   const int at=(q.next+k)%int(agents.size());auto& s=seats[agents[at]];
   if(s.brain.slotted||!attackReady(s,(foe.pos-s.pos).length()))continue;
   s.brain.spent=false;s.brain.slotted=true;s.brain.lease=2.4;q.next=(at+1)%int(agents.size());break;
  }
  if(q.wait<=0)for(int i:agents){
   auto& s=seats[i];if(!s.brain.slotted||s.brain.spent||!canStart(s,foe.pos-s.pos))continue;
   may[i]=1;q.wait=.45;break;
  }
 }
 for(int i=1;i<int(seats.size());++i)if(seats[i].present&&seats[i].brain.on)think(i,seats[i].brain.slotted,may[i]);
}
void Arena::separate(){
 auto solid=[](const Seat& s){return s.present&&s.hp>0&&s.dodge<=0&&s.stage<3;};
 for(std::size_t i=0;i<seats.size();++i)for(std::size_t j=i+1;j<seats.size();++j){
  auto &a=seats[i],&b=seats[j];if(!solid(a)||!solid(b)||std::abs(a.y-b.y)>1.5)continue;
  const Vec v=b.pos-a.pos;const double d=v.length(),overlap=a.radius+b.radius-d;if(overlap<=0)continue;
  const Vec n=d>tiny?v.unit():a.face;const double step=std::min(overlap,6*tuning.dt);
  // Autonomous bodies yield; a player is never displaced by contact alone.
  const double give=a.brain.on==b.brain.on?.5:b.brain.on?1:0;
  b.pos=b.pos+n*(step*give);a.pos=a.pos-n*(step*(1-give));
 }
}
void Arena::integrate(){
 coordinate();
 active_.assign(seats.size(),0);
 for(auto& q:shots){
  q.from=q.pos;q.fromY=q.y;
  if(q.area)q.delay-=tuning.dt;
  else{
   const double step=std::min(tuning.dt,q.life);
   q.pos=q.pos+q.dir*(q.speed*step);q.y+=q.rise*q.speed*step;q.life-=tuning.dt;
  }
 }
 for(int i=0;i<int(seats.size());++i)if(seats[i].present)active_[i]=advance(i);
 separate();
 for(auto& s:seats)if(s.brain.on)s.brain.asked=s.pos;
}
void Arena::settle(int i,double x,double y,double z){
 auto& s=seats.at(i);auto& b=s.brain;
 if(b.on&&b.drive.length()>0&&(Vec{x,z}-b.asked).length()>b.drive.length()*tuning.dt*.6){b.probe=(b.probe+1)%6;b.probeTime=.4;}
 s.pos={x,z};s.y=y;
}
// The body left the contact in time only if it would have been struck where
// the dodge began. One dodge earns momentum once, however many attacks it beats.
bool Arena::grace(int source,int target,int move,Vec from,double y){
 auto& b=seats[target];
 if(b.graced||tuning.roll-b.dodge>tuning.perfect+tiny)return false;
 b.graced=true;b.momentum=std::min(100.,b.momentum+tuning.gain);b.momentumDelay=tuning.momentumWait;
 b.hold=std::max(b.hold,.05);if(!moves[move].speed)seats[source].hold=std::max(seats[source].hold,.12);
 if(hits.size()<64)hits.push_back({source,target,0,move,0,0,++serial_,0,b.left.x,b.y+1,b.left.z,from.x,y,from.z});
 return true;
}
void Arena::damage(int source,int target,double power,int move,int paid,int nature,Vec from,double y,bool direct){
 auto& b=seats[target];
 const double amount=power*std::log2(2+paid*((intellect+10)/20)/10);
 const int stage=classify(b.hpMax,b.hp,amount);if(!stage)return;
 const Vec toward=b.pos-from;const double d=toward.length();
 const Vec point=d>b.radius?b.pos-toward.unit()*b.radius:b.pos;
 b.damage=amount;b.hp=std::max(0.,b.hp-amount);b.hpDelay=b.hpWait;++seats[source].hits;
 b.momentum=std::max(0.,b.momentum-responses[stage].momentum);
 const double weight=std::clamp(.35+.65*charge(paid),1.,2.4),hold=moves[move].stop>0?std::min(.13,moves[move].stop*weight+(stage>=3?.03:0)):0;
 b.hold=std::max(b.hold,hold);if(direct)seats[source].hold=std::max(seats[source].hold,hold);
 // A player's committed cast is only broken by a launch or a defeat.
 const bool guarded=b.id&&!b.brain.on&&stage<3;
 if(stage>b.stage&&!guarded){
  if(b.id)stop(b);
  b.dodge=b.buffer=0;b.queued=0;
  b.stage=stage;b.age=0;b.away=d>tiny?toward.unit():b.face*-1;
  const Vec incoming=b.away*-1;
  const double front=incoming.dot(b.face),side=incoming.x*b.face.z-incoming.z*b.face.x;
  b.side=std::abs(front)>=std::abs(side)?(front>=0?0:1):(side>=0?2:3);
  if(b.brain.on){b.brain.spent=true;b.brain.wait=std::max(b.brain.wait,.4);}
 }
 if(hits.size()<64)hits.push_back({source,target,stage,move,paid,nature,++serial_,amount,point.x,std::clamp(y,b.y+.5,b.y+1.5),point.z,from.x,y,from.z});
}
void Arena::resolve(){
 struct Contact {int source,target,move,paid,nature;double power;Vec from;double y;bool direct;};
 std::vector<Contact> found;
 auto open=[&](int team,int j){const auto& b=seats[j];return b.present&&b.hp>0&&b.team!=team;};
 auto evading=[&](int j){return seats[j].dodge>tuning.roll-tuning.evade+tiny;};
 for(int i=0;i<int(seats.size());++i){
  if(!active_.size()||!active_[i]||barrier)continue;
  auto& a=seats[i];if(!a.id)continue;
  const auto& m=moves[a.id];const double k=charge(a.paid),radius=m.radius+m.growth*k;
  if(!m.multiple&&a.struck)continue;
  int nearest=-1;double least=INFINITY;
  for(int j=0;j<int(seats.size());++j){
   const auto& b=seats[j];
   if(j==i||!open(a.team,j)||a.struck>>j&1||a.occluded>>j&1||std::abs(b.y-(m.shape==ground?a.aimY:a.y))>tuning.body)continue;
   double d=0;
   auto inside=[&](Vec at){
    const Vec v=at-(m.shape==ground?a.aim:a.pos);d=v.length();
    return m.shape==arc?d<=reach(a)+b.radius&&(d<1e-6||v.dot(a.face)>=d*m.dot):d<=radius+b.radius;
   };
   if(evading(j)){if(inside(b.left)&&grace(i,j,a.id,a.pos,a.y+.95))a.struck|=1u<<j;continue;}
   if(!inside(b.pos))continue;
   if(m.multiple){a.struck|=1u<<j;found.push_back({i,j,a.id,a.paid,a.nature,force(a),m.shape==ground?a.aim:a.pos,a.y+.95,true});}
   else if(d<least){least=d;nearest=j;}
  }
  if(nearest>=0){a.struck|=1u<<nearest;found.push_back({i,nearest,a.id,a.paid,a.nature,force(a),a.pos,a.y+.95,true});}
 }
 for(auto& q:shots){
  if(barrier){q.dead=true;continue;}
  if(q.dead)continue;
  const auto& m=moves[q.move];
  auto add=[&](int j,Vec from,double y){q.struck|=1u<<j;found.push_back({q.owner,j,q.move,q.paid,q.nature,q.power,from,y,false});};
  if(q.area){
   if(q.delay>tiny)continue;
   for(int j=0;j<int(seats.size());++j){
    const auto& b=seats[j];if(!open(q.team,j)||std::abs(b.y-q.y)>tuning.body)continue;
    const bool out=evading(j);
    if(((out?b.left:b.pos)-q.pos).length()>q.radius+b.radius)continue;
    if(out)grace(q.owner,j,q.move,q.pos,q.y+.95);else add(j,q.pos,q.y+.95);
   }
   q.dead=true;continue;
  }
  std::vector<std::pair<double,int>> order;
  const Vec step=q.pos-q.from;const double n=step.length();
  for(int j=0;j<int(seats.size());++j){
   const auto& b=seats[j];if(!open(q.team,j)||q.struck>>j&1)continue;
   const bool out=evading(j);const Vec v=(out?b.left:b.pos)-q.from;const double along=n>tiny?std::clamp(v.dot(step)/n,0.,n):0,y=q.fromY+q.rise*along;
   if((v-q.dir*along).length()<=b.radius+q.radius&&y>=b.y-.1&&y<=b.y+1.85){if(!out)order.push_back({along,j});else if(grace(q.owner,j,q.move,q.origin,y))q.struck|=1u<<j;}
  }
  std::sort(order.begin(),order.end());
  for(auto [along,j]:order){add(j,q.origin,q.fromY+q.rise*along);if(!m.multiple){q.dead=true;break;}}
  if(q.life<=0)q.dead=true;
 }
 // All contacts of a tick are read before any is applied: trades are fair.
 for(const auto& c:found)damage(c.source,c.target,c.power,c.move,c.paid,c.nature,c.from,c.y,c.direct);
 shots.erase(std::remove_if(shots.begin(),shots.end(),[](const Shot& q){return q.dead;}),shots.end());
 active_.assign(seats.size(),0);
}
void Arena::revive(int i,bool rising){
 auto& s=seats.at(i);
 s.id=s.remaining=s.paid=s.queued=0;s.t=0;s.released=false;s.struck=0;
 s.stage=0;s.age=s.stun=s.dodge=s.buffer=s.cool=s.hpDelay=s.damage=s.hold=s.momentum=s.momentumDelay=0;s.hp=s.hpMax;s.slide=s.input={};
 if(rising){s.stage=3;s.age=responses[4].duration;}
 auto& b=s.brain;b.slotted=b.spent=b.steering=false;b.drive={};b.probe=0;b.wait=b.opening;b.mode=idle;
 shots.erase(std::remove_if(shots.begin(),shots.end(),[&](const Shot& q){return q.owner==i;}),shots.end());
}
namespace {
struct Writer {
 std::vector<double> out;
 template<class T> void operator()(const T& v){out.push_back(double(v));}
 template<class T> void list(std::vector<T>& v){out.push_back(double(v.size()));}
};
struct Reader {
 const std::vector<double>& in;std::size_t at=0;bool good=true;
 double next(){if(!good||at>=in.size()||!std::isfinite(in[at])){good=false;return 0;}return in[at++];}
 double whole(double low,double high){const double x=next();if(x<low||x>high||x!=std::floor(x)){good=false;return 0;}return x;}
 void operator()(bool& v){v=whole(0,1)!=0;}
 void operator()(double& v){v=next();}
 void operator()(int& v){v=int(whole(-2147483647.,2147483647.));}
 void operator()(std::uint32_t& v){v=std::uint32_t(whole(0,4294967295.));}
 template<class T> void list(std::vector<T>& v){v.assign(std::size_t(whole(0,64)),T{});}
};
template<class V> void fields(V& f,Vec& v){f(v.x);f(v.z);}
template<class V> void fields(V& f,Brain& b){
 f(b.on);f(b.slotted);f(b.spent);f(b.sees);f(b.steering);f(b.group);f(b.mode);f(b.order);f(b.probe);f(b.chosen);
 for(Vec* v:{&b.home,&b.homeFace,&b.drive,&b.asked})fields(f,*v);
 for(double* v:{&b.standby,&b.keep,&b.strafe,&b.speed,&b.rest,&b.opening,&b.wait,&b.lease,&b.yaw,&b.heading,&b.probeTime})f(*v);
 f.list(b.attacks);for(auto& a:b.attacks){f(a.id);f(a.mp);f(a.nature);f(a.range);}
}
template<class V> void fields(V& f,Seat& s){
 f(s.present);f(s.committed);f(s.released);f(s.graced);f(s.hold);f(s.momentum);f(s.momentumDelay);
 for(int* v:{&s.team,&s.weapon,&s.basic,&s.cursor,&s.id,&s.remaining,&s.paid,&s.nature,&s.stage,&s.side,&s.hits,&s.releases,&s.queued,&s.target})f(*v);
 for(Vec* v:{&s.pos,&s.face,&s.input,&s.aim,&s.slide,&s.away,&s.left})fields(f,*v);
 for(double* v:{&s.y,&s.aimY,&s.radius,&s.spDelay,&s.hp,&s.mp,&s.sp,&s.t,&s.delay,&s.dodge,&s.buffer,&s.cool,&s.age,&s.damage,&s.stun,&s.hpDelay,
  &s.hpMax,&s.mpMax,&s.spMax,&s.mpRate,&s.mpWait,&s.spRate,&s.spWait,&s.hpRate,&s.hpWait,&s.power,&s.reach})f(*v);
 f(s.struck);f(s.occluded);
 f.list(s.slots);for(auto& q:s.slots){f(q.id);f(q.mp);f(q.count);f(q.nature);}
 fields(f,s.brain);
}
template<class V> void fields(V& f,Shot& q){
 for(int* v:{&q.owner,&q.team,&q.move,&q.paid,&q.nature})f(*v);
 f(q.area);f(q.dead);for(Vec* v:{&q.from,&q.pos,&q.dir,&q.origin})fields(f,*v);
 for(double* v:{&q.y,&q.fromY,&q.rise,&q.speed,&q.life,&q.radius,&q.delay,&q.power})f(*v);
 f(q.struck);
}
template<class V> void fields(V& f,Group& g){
 for(double* v:{&g.x0,&g.z0,&g.x1,&g.z1,&g.outside,&g.wait})f(*v);
 f(g.limit);f(g.next);f(g.on);f(g.engaged);
}
}
template<class V> void Arena::visit(V& f){
 f(serial_);
 f.list(seats);for(auto& s:seats)fields(f,s);
 f.list(shots);for(auto& q:shots)fields(f,q);
 f.list(groups);for(auto& g:groups)fields(f,g);
}
std::vector<double> Arena::save(){Writer w;visit(w);return std::move(w.out);}
bool Arena::load(const std::vector<double>& data){
 Arena next=*this;next.hits.clear();next.active_.clear();
 Reader r{data};next.visit(r);if(!r.good||r.at!=data.size())return false;
 const int n=int(next.moves.size()),count=int(next.seats.size());
 auto move=[&](int id){return id>=0&&id<n;};
 if(!count||count>32)return false;
 for(const auto& s:next.seats){
  if(!move(s.id)||!move(s.basic)||s.stage<0||s.stage>4||s.target<-1||s.target>=count||s.hpMax<=0||s.hp<0||s.hp>s.hpMax||s.radius<=0||s.momentum<0||s.momentum>100||
     s.cursor<0||(s.cursor&&s.cursor>=int(s.slots.size())))return false;
  for(const auto& q:s.slots)if(!q.id||!move(q.id)||q.count<1||q.mp<0)return false;
  if(s.brain.on&&(s.brain.group<0||s.brain.group>=int(next.groups.size())||s.brain.probe<0||s.brain.probe>5||s.brain.order<0))return false;
  for(const auto& a:s.brain.attacks)if(!a.id||!move(a.id))return false;
 }
 for(const auto& q:next.shots)if(q.owner<0||q.owner>=count||!q.move||!move(q.move))return false;
 *this=std::move(next);return true;
}
}

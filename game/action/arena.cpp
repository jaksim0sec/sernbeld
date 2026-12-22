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
 if(s.brain.on)s.target=s.brain.foe>=0&&hostile(i,s.brain.foe)?s.brain.foe:-1;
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
 s.t=0;s.released=s.spread=false;s.struck=0;++s.casts;aim(i);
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
 s.slide=s.input.length()>0?s.input:s.face;s.left=s.pos;s.graced=false;if(s.bind>0){s.bind=0;s.free=2;}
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
 decay(s.spDelay);decay(s.cool);decay(s.stun);decay(s.free);decay(s.wear);
 if(s.bind>0){decay(s.bind);if(!s.bind)s.free=2;}
 if(s.flow>0){decay(s.flow);if(s.hp>0)s.hp=std::min(s.hpMax,s.hp+2*(.5+recovery/20)*dt);}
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
  if(s.brain.on){if(s.bind<=0)s.pos=s.pos+s.brain.drive*dt;}
  else if(s.input.length()>0){s.face=s.input;if(s.bind<=0)s.pos=s.pos+s.input*(tuning.walk*dt);}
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
 if(s.brain.on&&before<m.release)rate/=s.brain.tell;
 s.t+=dt*rate;
 auto progress=[&](double t){return std::min(1.,t/m.release);};
 if(!barrier&&s.bind<=0)s.pos=s.pos+s.slide*(progress(s.t)-progress(before))+s.face*(m.travel*(m.progress(s.t)-m.progress(before)));
 if(!s.released&&s.t+tiny>=m.release)release(i);
 if(s.t+tiny>=m.duration){
  if(--s.remaining){s.t=0;s.released=s.spread=false;s.struck=0;aim(i);}
  else{
   const int q=s.queued;s.released=false;stop(s);
   if(q&&s.buffer<=0)start(i,q==2);
  }
  return false;
 }
 return s.released&&m.shape!=ray&&m.delay<=0&&s.t<m.end;
}
double Arena::roll(){
 dice_^=dice_<<13;dice_^=dice_>>17;dice_^=dice_<<5;
 return dice_/4294967296.;
}
// Nearest living enemy, holding on to the current one. Opponents that are not
// fighting are left alone, so an ally never provokes a quiet camp.
int Arena::quarry(int i)const{
 const auto& s=seats[i];int best=-1;double least=INFINITY;
 for(int j=0;j<int(seats.size());++j){
  if(!hostile(i,j))continue;
  const auto& b=seats[j];if(b.brain.on&&!groups[b.brain.group].engaged)continue;
  double d=(b.pos-s.pos).length();if(j==s.brain.foe)d*=.7;if(b.stage>=3)d+=2;
  if(d<least){least=d;best=j;}
 }
 return best;
}
const Pattern* Arena::pick(const Seat& s)const{
 const auto& b=s.brain;return b.plan>=0&&b.plan<int(b.patterns.size())?&b.patterns[b.plan]:nullptr;
}
// A one-time pattern whose health window has opened always comes first; the
// others are weighted, favouring those that fit the present distance.
void Arena::choose(int i,double distance){
 auto& s=seats[i];auto& b=s.brain;const int n=int(b.patterns.size());
 b.replan=1.2;b.step=0;b.plan=-1;if(!n)return;
 if(b.wits.ordered){b.plan=b.order%n;return;}
 const double health=s.hp/s.hpMax;std::vector<double> weight(n);double sum=0;
 for(int k=0;k<n;++k){
  const auto& p=b.patterns[k];
  if(p.steps.empty()||p.ready>0||(p.once&&p.used)||health<=p.low||health>p.high||s.mp+tiny<p.steps[0].mp)continue;
  if(p.once){b.plan=k;return;}
  weight[k]=p.weight*(distance<p.near?.15:distance>p.far?.5:1);sum+=weight[k];
 }
 if(sum<=0)return;
 double x=roll()*sum;
 for(int k=0;k<n;++k)if(weight[k]>0){b.plan=k;if((x-=weight[k])<0)return;}
}
bool Arena::attackReady(const Seat& s,double distance)const{
 const auto* p=pick(s);const auto& b=s.brain;
 return p&&s.hp>0&&!s.stage&&s.stun<=0&&!s.id&&s.dodge<=0&&b.wait<=0&&b.flee<=0&&b.shaken<=0&&
  s.mp+tiny>=p->steps[0].mp&&distance<=p->far+1.15&&b.sees&&b.foe>=0&&seats[b.foe].stage<3;
}
bool Arena::canStart(const Seat& s,Vec v)const{
 const double d=v.length();
 return attackReady(s,d)&&d<=pick(s)->far&&d>=pick(s)->near&&(d<.04||std::abs(wrap(heading(v)-s.brain.yaw))<.28);
}
// Execute the current step. Later steps keep the same turn until the string ends.
void Arena::perform(int i){
 auto& s=seats[i];auto& b=s.brain;auto& p=b.patterns[b.plan];const Step q=p.steps[b.step];
 if(s.mp+tiny<q.mp){conclude(s);return;}
 if(!b.step){p.used=true;p.ready=p.rest;}
 const auto& foe=seats[b.foe];const Vec v=s.pos-foe.pos;
 if(q.turn&&v.length()>tiny)s.face=(v*-1).unit();
 // An attack from outside the target's view announces itself longer.
 b.tell=q.tell+(foe.face.dot(v)<-.2*v.length()?.25:0);
 b.mode=casting;b.steering=false;
 if(++b.step<int(p.steps.size())){b.combo=true;b.gap=p.steps[b.step].gap;}
 else conclude(s);
 begin(i,{q.id,q.mp,1,q.nature},q.mp>0);
}
void Arena::conclude(Seat& s){
 auto& b=s.brain;b.combo=false;b.spent=true;b.wait=b.rest;b.waited=0;b.plan=-1;b.step=0;b.replan=0;++b.order;
}
// Notices a wind-up after its own reaction time and judges each cast once.
bool Arena::react(int i){
 auto& s=seats[i];auto& b=s.brain;const auto& w=b.wits;
 if(w.evade<=0||s.id||s.dodge>0||s.cool>0||b.alert>0||s.sp<tuning.dodgeSP)return false;
 for(int j=0;j<int(seats.size());++j){
  if(!hostile(i,j))continue;
  const auto& a=seats[j];if(!a.id||a.released||(b.judged==j&&b.judgedCast==a.casts))continue;
  const auto& m=moves[a.id];
  if(a.t<std::min(w.reaction,m.release*.7))continue;
  const Vec v=s.pos-a.pos;const double d=v.length();
  const bool heavy=a.paid>=w.threat||(a.paid&&m.shape>=ground);
  const bool near=a.target==i||(m.multiple&&d<=reach(a)+m.radius+m.growth*charge(a.paid)+1);
  if(!heavy||!near)continue;
  b.judged=j;b.judgedCast=a.casts;
  if(roll()>=w.evade)return false;
  const Vec away=d>tiny?v.unit():s.face*-1,side=Vec{away.z,-away.x}*(b.strafe<0?-1:1);
  s.input=(m.shape==radial?away:side+away*.5).unit();
  beginDodge(s);s.input={};b.alert=3;b.mode=guard;b.drive={};
  return true;
 }
 return false;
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
 auto& s=seats[i];auto& b=s.brain;const auto& w=b.wits;const double dt=tuning.dt;
 if(s.hold>0)return;
 for(double* v:{&b.wait,&b.probeTime,&b.replan,&b.shaken,&b.alert})*v=std::max(0.,*v-dt);
 for(auto& p:b.patterns)p.ready=std::max(0.,p.ready-dt);
 if(b.probeTime<=0)b.probe=0;
 b.drive={};
 auto rotate=[&](double to){
  const double delta=wrap(to-b.yaw),limit=3.4*dt;
  b.yaw=wrap(b.yaw+std::clamp(delta*(1-std::exp(-10*dt)),-limit,limit));s.face=facing(b.yaw);
 };
 if(s.hp<=0){b.mode=down;b.combo=false;return;}
 if(s.stage||s.stun>0){b.mode=staggered;b.steering=false;b.yaw=heading(s.face);return;}
 if(s.dodge>0)return;
 const auto& group=groups[b.group];
 const bool engaged=group.engaged&&b.foe>=0;
 if(s.id){
  const auto& m=moves[s.id];
  if(!engaged&&!s.released){stop(s);b.combo=false;}
  else{b.mode=s.t<m.end?casting:recovering;b.steering=false;b.yaw=heading(s.face);return;}
 }
 if(!engaged){
  b.combo=b.fled=false;b.plan=-1;b.flee=b.shaken=b.waited=0;
  const Vec v=b.home-s.pos;
  if(v.length()>.12){b.mode=returning;rotate(heading(v));steer(s,v,b.speed);}
  else{b.mode=idle;b.steering=false;rotate(heading(b.homeFace));}
  return;
 }
 b.waited=std::min(8.,b.waited+dt);
 const auto& foe=seats[b.foe];
 const Vec v=foe.pos-s.pos;const double distance=v.length(),to=distance>.03?heading(v):b.yaw;
 if(b.combo){
  const auto& p=b.patterns[b.plan];
  if(p.steps[b.step].turn)rotate(to);
  b.mode=casting;b.steering=false;
  if(foe.hp<=0||foe.stage>=3||distance>p.far+1.6)conclude(s);
  else if((b.gap-=dt)<=0)perform(i);
  return;
 }
 if(react(i))return;
 if(w.courage>0&&!b.fled&&s.hp<=s.hpMax*w.courage){b.fled=true;b.flee=4.5;}
 if(b.flee>0){
  b.flee=distance>11?0:std::max(0.,b.flee-dt);b.mode=fleeing;
  if(!b.flee)b.shaken=std::max(b.shaken,1.5);
  const bool strayed=s.pos.x<group.x0-6||s.pos.x>group.x1+6||s.pos.z<group.z0-6||s.pos.z>group.z1+6;
  const Vec away=v*(distance>tiny?-6/distance:0),path=strayed?b.home-s.pos:away;
  rotate(heading(path));steer(s,path,b.speed*1.55);return;
 }
 rotate(to);
 if(b.plan<0||(b.replan<=0&&!turn))choose(i,distance);
 const auto* plan=pick(s);const double range=plan?plan->far:b.standby;
 if(may&&turn&&canStart(s,v)){perform(i);return;}
 const bool press=b.shaken<=0&&plan&&(turn||(foe.id&&foe.t>=moves[foe.id].recovery));
 double off=press?std::max(range*b.keep,std::min(range,plan->near+.15)):b.standby+(b.shaken>0?1.8:0);
 if(!press&&w.kite>0)off=std::max(off,w.kite+.6);
 if(distance>(press?std::max(off+.05,range*.9):off+.2)){
  b.mode=pursuit;steer(s,v*((distance-off)/distance),b.speed);
 }else{
  b.mode=b.shaken>0?regrouping:guard;
  const Vec ahead=facing(to),side{ahead.z,-ahead.x};
  // Waiting opponents spread around the target instead of queueing behind it.
  double tangent=press?0:b.strafe*.8,least=.95;
  if(!press)for(int k=0;k<int(seats.size());++k){
   const auto& ally=seats[k];if(k==i||!ally.present||ally.hp<=0||!ally.brain.on||ally.brain.group!=b.group)continue;
   const double angle=std::abs(wrap(heading(s.pos-foe.pos)-heading(ally.pos-foe.pos)));
   if(angle<least){least=angle;tangent=side.dot(s.pos-ally.pos)>=0?.9:-.9;}
  }
  const double back=(w.kite>0&&distance<w.kite)||b.shaken>0?-1.3:-.8,radial=std::clamp((distance-off)*1.3,back,.65);
  steer(s,ahead*radial+side*tangent,b.speed);
 }
}
// Unspoken turns. A group shares an attack budget; whoever has waited longest,
// stands in view and is close goes next. Nobody piles on a fallen target, and
// lower ranks hold while their leader acts.
void Arena::coordinate(){
 const double dt=tuning.dt;const int n=int(seats.size());
 std::vector<char> may(n);
 for(int i=0;i<n;++i)if(seats[i].present&&seats[i].brain.on)seats[i].brain.foe=quarry(i);
 for(int g=0;g<int(groups.size());++g){
  auto& q=groups[g];if(!q.on)continue;
  std::vector<int> agents;
  for(int i=0;i<n;++i)if(seats[i].present&&seats[i].brain.on&&seats[i].brain.group==g)agents.push_back(i);
  bool within=false,near=false;
  if(!agents.empty())for(int j=0;j<n;++j){
   if(!hostile(agents[0],j)||(seats[j].brain.on&&!groups[seats[j].brain.group].engaged))continue;
   const Vec p=seats[j].pos;auto inside=[&](double m){return p.x>=q.x0-m&&p.x<=q.x1+m&&p.z>=q.z0-m&&p.z<=q.z1+m;};
   within|=inside(0);near|=inside(2.5);
  }
  if(!q.engaged){q.engaged=within;q.outside=0;}
  else if(near)q.outside=0;
  else{
   bool alive=false;for(int j=0;j<n&&!agents.empty();++j)alive|=hostile(agents[0],j)&&!seats[j].brain.on;
   if(!alive||(q.outside+=dt)>=.8){q.engaged=false;q.outside=0;}
  }
  if(!q.engaged){q.wait=0;for(int i:agents)seats[i].brain.slotted=false;continue;}
  for(int i:agents)if(seats[i].brain.foe<0)seats[i].brain.foe=quarry(i);
  q.wait=std::max(0.,q.wait-dt);
  auto busy=[&](const Seat& s){return s.brain.combo||(s.id&&s.t<moves[s.id].end);};
  auto offset=[&](const Seat& s){return s.brain.foe>=0?seats[s.brain.foe].pos-s.pos:Vec{1e9,0};};
  int used=0,leader=0;
  for(int i:agents){
   auto& s=seats[i];auto& b=s.brain;
   if(busy(s))leader=std::max(leader,b.wits.rank);
   if(!b.slotted)continue;
   if(s.hp<=0||(!busy(s)&&(b.spent||b.lease<=dt||b.flee>0||b.shaken>0))){b.slotted=false;if(q.limit==1)q.wait=std::max(q.wait,.45);}
   else{if(!busy(s))b.lease-=dt;used+=b.turn;}
  }
  int next=-1;double best=-INFINITY;
  for(int i:agents){
   auto& s=seats[i];auto& b=s.brain;const Vec v=offset(s);const double d=v.length();
   if(b.slotted||b.wits.rank<leader||!attackReady(s,d)||used+std::min(q.limit,pick(s)->cost)>q.limit)continue;
   const bool seen=seats[b.foe].face.dot(v*-1)>=-.2*d;
   const double score=b.waited*.5+seen-d*.15+b.wits.rank*2;
   if(score>best){best=score;next=i;}
  }
  if(next>=0){auto& b=seats[next].brain;b.spent=false;b.slotted=true;b.lease=2.4;b.turn=std::min(q.limit,pick(seats[next])->cost);}
  if(q.wait<=0){
   int first=-1;
   for(int i:agents){
    const auto& s=seats[i];if(!s.brain.slotted||s.brain.spent||s.brain.combo||s.brain.wits.rank<leader||!canStart(s,offset(s)))continue;
    if(first<0||s.brain.waited>seats[first].brain.waited)first=i;
   }
   if(first>=0){may[first]=1;q.wait=.45;}
  }
 }
 for(int i=0;i<n;++i)if(seats[i].present&&seats[i].brain.on)think(i,seats[i].brain.slotted,may[i]);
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
 b.graced=true;if(!b.brain.on){b.momentum=std::min(100.,b.momentum+tuning.gain);b.momentumDelay=tuning.momentumWait;}
 b.hold=std::max(b.hold,.05);if(!moves[move].speed)seats[source].hold=std::max(seats[source].hold,.12);
 if(hits.size()<64)hits.push_back({source,target,0,move,0,0,++serial_,0,0,b.left.x,b.y+1,b.left.z,from.x,y,from.z});
 return true;
}
double Arena::damage(const Contact& c){
 auto& b=seats[c.target];if(b.hp<=0)return 0;
 // A spread contact carries only its share of mana; the blow itself is not repeated.
 const double amount=c.power*(std::log2(2+c.mana*((intellect+10)/20)/10)-(c.link?1:0));
 const int stage=classify(b.hpMax,b.hp,amount);if(!stage)return 0;
 const Vec toward=b.pos-c.from;const double d=toward.length();
 const Vec point=d>b.radius?b.pos-toward.unit()*b.radius:b.pos;
 b.damage=amount;b.hp=std::max(0.,b.hp-amount);b.hpDelay=b.hpWait;++seats[c.source].hits;
 b.momentum=std::max(0.,b.momentum-responses[stage].momentum);
 const double weight=std::clamp(.35+.65*charge(c.paid),1.,2.4),hold=c.link?.02:moves[c.move].stop>0?std::min(.13,moves[c.move].stop*weight+(stage>=3?.03:0)):0;
 b.hold=std::max(b.hold,hold);if(c.direct)seats[c.source].hold=std::max(seats[c.source].hold,hold);
 // A player's committed cast is only broken by a launch or a defeat; poise lets
 // a large opponent keep acting through lighter reactions.
 const bool guarded=b.brain.on?stage<4&&stage<=b.brain.wits.poise:b.id&&stage<3;
 if(stage>b.stage&&!guarded){
  if(b.id)stop(b);
  b.dodge=b.buffer=0;b.queued=0;
  b.stage=stage;b.age=0;b.away=d>tiny?toward.unit():b.face*-1;
  const Vec incoming=b.away*-1;
  const double front=incoming.dot(b.face),side=incoming.x*b.face.z-incoming.z*b.face.x;
  b.side=std::abs(front)>=std::abs(side)?(front>=0?0:1):(side>=0?2:3);
  if(b.brain.on){b.brain.spent=true;b.brain.combo=false;b.brain.plan=-1;b.brain.wait=std::max(b.brain.wait,.4);}
 }
 if(seats[c.source].brain.on&&b.stage>=2){auto& g=groups[seats[c.source].brain.group];g.wait=std::max(g.wait,b.stage>=3?.9:.45);}
 if(b.brain.on&&b.hp<=0)for(auto& ally:seats)if(ally.present&&ally.hp>0&&ally.brain.on&&ally.brain.group==b.brain.group&&ally.brain.wits.regroup>0)
  ally.brain.shaken=std::max(ally.brain.shaken,ally.brain.wits.regroup*(.7+.6*roll()));
 if(hits.size()<64)hits.push_back({c.source,c.target,stage,c.move,c.paid,c.nature,++serial_,c.link,amount,point.x,std::clamp(c.y,b.y+.5,b.y+1.5),point.z,c.from.x,c.y,c.from.z});
 return amount;
}
// Burst and conduction divide the mana already paid between the first contact
// and nearby bodies. With nobody near, the first contact keeps all of it.
void Arena::spread(std::vector<Contact>& found){
 const std::size_t primary=found.size();
 for(std::size_t k=0;k<primary;++k){
  Contact c=found[k];const bool wide=effect(c.nature,c.paid,wave);
  if((!wide&&!effect(c.nature,c.paid,chain))||c.link)continue;
  const Nature& n=natures[c.nature];const double radius=n.radius+n.radiusMana*charge(c.paid);
  auto taken=[&](int j){for(const auto& q:found)if(q.source==c.source&&q.target==j)return true;return false;};
  auto open=[&](int j){const auto& b=seats[j];return b.present&&b.hp>0&&b.team!=seats[c.source].team&&b.dodge<=0&&!taken(j);};
  std::vector<std::pair<int,int>> links;int at=c.target;
  if(wide){for(int j=0;j<int(seats.size());++j)if(open(j)&&(seats[j].pos-seats[at].pos).length()<=radius+seats[j].radius)links.push_back({at,j});}
  else for(int jump=0;jump<n.jumps;++jump){
   int next=-1;double least=radius;
   for(int j=0;j<int(seats.size());++j){
    bool used=false;for(auto& l:links)used|=l.second==j;
    const double d=(seats[j].pos-seats[at].pos).length();if(!used&&open(j)&&d<=least){least=d;next=j;}
   }
   if(next<0)break;
   links.push_back({at,next});at=next;
  }
  if(links.empty())continue;
  const double total=c.mana*n.share;found[k].mana-=total;
  // Equal shares for a wave; each jump of a chain carries less than the last.
  double sum=0;for(std::size_t j=0;j<links.size();++j)sum+=wide?1:1./double(j+1);
  for(std::size_t j=0;j<links.size();++j){
   Contact q=c;q.target=links[j].second;q.from=seats[links[j].first].pos;q.y=seats[links[j].first].y+.95;q.direct=false;q.link=wide?wave:chain;
   q.mana=total*(wide?1:1./double(j+1))/sum;found.push_back(q);
  }
 }
}
// Lasting effects of the remaining natures; one per landed technique.
void Arena::linger(const Contact& c,double dealt){
 if(dealt<=0||c.link||c.paid<=0||c.nature<0||c.nature>=int(natures.size()))return;
 const Nature& n=natures[c.nature];auto &a=seats[c.source],&b=seats[c.target];
 const double time=n.duration+n.durationMana*charge(c.paid);
 if(n.effect==gather&&!a.spread&&!a.brain.on){a.momentum=std::min(100.,a.momentum+n.amount);a.momentumDelay=tuning.momentumWait;}
 else if(n.effect==bind&&b.hp>0&&b.free<=0&&b.bind<=0)b.bind=time;
 else if(n.effect==flow&&a.hp>0)a.flow=std::max(a.flow,time);
 else if(n.effect==wear&&b.hp>0){b.wear=std::max(b.wear,time);b.worn=n.amount;}
 a.spread=true;
}
void Arena::resolve(){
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
   if(m.multiple){a.struck|=1u<<j;found.push_back({i,j,a.id,a.paid,a.nature,force(a),m.shape==ground?a.aim:a.pos,a.y+.95,true,double(a.paid)});}
   else if(d<least){least=d;nearest=j;}
  }
  if(nearest>=0){a.struck|=1u<<nearest;found.push_back({i,nearest,a.id,a.paid,a.nature,force(a),a.pos,a.y+.95,true,double(a.paid)});}
 }
 for(auto& q:shots){
  if(barrier){q.dead=true;continue;}
  if(q.dead)continue;
  const auto& m=moves[q.move];
  auto add=[&](int j,Vec from,double y){q.struck|=1u<<j;found.push_back({q.owner,j,q.move,q.paid,q.nature,q.power,from,y,false,double(q.paid)});};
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
 spread(found);
 for(auto& c:found)linger(c,damage(c));
 shots.erase(std::remove_if(shots.begin(),shots.end(),[](const Shot& q){return q.dead;}),shots.end());
 active_.assign(seats.size(),0);
}
void Arena::revive(int i,bool rising){
 auto& s=seats.at(i);
 s.id=s.remaining=s.paid=s.queued=0;s.t=0;s.released=false;s.struck=0;
 s.stage=0;s.age=s.stun=s.dodge=s.buffer=s.cool=s.hpDelay=s.damage=s.hold=s.momentum=s.momentumDelay=s.bind=s.free=s.flow=s.wear=0;s.hp=s.hpMax;s.slide=s.input={};
 if(rising){s.stage=3;s.age=responses[4].duration;}
 auto& b=s.brain;b.slotted=b.spent=b.steering=b.combo=b.fled=false;b.drive={};b.probe=0;b.plan=-1;b.flee=b.shaken=b.alert=b.waited=0;for(auto& p:b.patterns){p.used=false;p.ready=0;}b.wait=b.opening;b.mode=idle;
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
 for(int* v:{&b.foe,&b.plan,&b.step,&b.judged,&b.judgedCast,&b.turn,&b.wits.poise,&b.wits.rank})f(*v);
 f(b.combo);f(b.fled);f(b.wits.ordered);
 for(double* v:{&b.gap,&b.tell,&b.replan,&b.waited,&b.flee,&b.shaken,&b.alert,&b.wits.reaction,&b.wits.evade,&b.wits.threat,&b.wits.courage,&b.wits.regroup,&b.wits.kite})f(*v);
 for(Vec* v:{&b.home,&b.homeFace,&b.drive,&b.asked})fields(f,*v);
 for(double* v:{&b.standby,&b.keep,&b.strafe,&b.speed,&b.rest,&b.opening,&b.wait,&b.lease,&b.yaw,&b.heading,&b.probeTime})f(*v);
 f.list(b.patterns);
 for(auto& p:b.patterns){
  for(double* v:{&p.near,&p.far,&p.low,&p.high,&p.weight,&p.rest,&p.ready})f(*v);
  f(p.cost);f(p.once);f(p.used);f.list(p.steps);
  for(auto& q:p.steps){f(q.id);f(q.mp);f(q.nature);f(q.tell);f(q.gap);f(q.turn);}
 }
}
template<class V> void fields(V& f,Seat& s){
 f(s.present);f(s.committed);f(s.released);f(s.graced);f(s.spread);f(s.casts);for(double* v:{&s.bind,&s.free,&s.flow,&s.wear,&s.worn})f(*v);f(s.hold);f(s.momentum);f(s.momentumDelay);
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
 f(q.area);f(q.dead);f(q.spread);for(Vec* v:{&q.from,&q.pos,&q.dir,&q.origin})fields(f,*v);
 for(double* v:{&q.y,&q.fromY,&q.rise,&q.speed,&q.life,&q.radius,&q.delay,&q.power})f(*v);
 f(q.struck);
}
template<class V> void fields(V& f,Group& g){
 for(double* v:{&g.x0,&g.z0,&g.x1,&g.z1,&g.outside,&g.wait})f(*v);
 f(g.limit);f(g.next);f(g.on);f(g.engaged);
}
}
template<class V> void Arena::visit(V& f){
 f(serial_);f(dice_);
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
 if(!count||count>32||!next.dice_)return false;
 for(const auto& s:next.seats){
  if(!move(s.id)||!move(s.basic)||s.stage<0||s.stage>4||s.target<-1||s.target>=count||s.hpMax<=0||s.hp<0||s.hp>s.hpMax||s.radius<=0||s.momentum<0||s.momentum>100||
     s.cursor<0||(s.cursor&&s.cursor>=int(s.slots.size())))return false;
  for(const auto& q:s.slots)if(!q.id||!move(q.id)||q.count<1||q.mp<0)return false;
  if(s.brain.on&&(s.brain.group<0||s.brain.group>=int(next.groups.size())||s.brain.probe<0||s.brain.probe>5||s.brain.order<0))return false;
  const auto& b=s.brain;
  for(const auto& p:b.patterns){
   if(p.steps.empty()||p.cost<1||!(p.far>0))return false;
   for(const auto& q:p.steps)if(!q.id||!move(q.id)||q.mp<0||!(q.tell>0))return false;
  }
  if(b.foe<-1||b.foe>=count||b.plan<-1||b.plan>=int(b.patterns.size())||b.step<0||!(b.tell>0)||
     (b.combo&&(b.plan<0||b.step>=int(b.patterns[b.plan].steps.size()))))return false;
 }
 for(const auto& q:next.shots)if(q.owner<0||q.owner>=count||!q.move||!move(q.move))return false;
 *this=std::move(next);return true;
}
}

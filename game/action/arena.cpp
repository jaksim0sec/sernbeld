#include "game/action/arena.hpp"
#include "game/action/pack.hpp"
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
void Stride::glide(Vec want,double agility,double dt){
 const Vec gap=want-vel;const double braking=want.dot(want)<vel.dot(vel)?1.5:1,most=9*agility*braking;
 Vec asked=gap*(9*agility);const double n=asked.length();if(n>most)asked=asked*(most/n);
 pull=pull+(asked-pull)*(1-std::exp(-16*agility*dt));
 const Vec step=pull*dt;
 if(step.dot(gap)>gap.dot(gap)){vel=want;pull={};}else vel=vel+step;
 if(want.length()<=0&&vel.length()<.03)halt();
}
double windup(double release,double t,double tell){
 if(tell<=1||release<=0)return 1/std::max(.1,tell);
 const double from=release*.42,to=release*.76;
 return t<from||t>=to?1:(to-from)/(to-from+(tell-1)*release);
}
int withstand(int stage,double share,const Wits& w,double& strain,bool& broke,bool& full){
 strain+=share;full=strain+tiny>=w.brace;
 if(w.brace>0&&full&&w.size>=large){broke=true;strain=0;return w.size==huge?2:3;}
 if(stage==3&&(!full||w.size==huge))return w.size==huge?1:2;
 return stage;
}
const Field* Arena::field(Vec p)const{for(const auto& f:grounds)if(f.covers(p))return &f;return nullptr;}
bool Arena::locked(const Seat& s)const{return s.hp<=0||s.stun>0||(s.stage&&s.age<responses[s.stage].lock);}
double Arena::pace(int i)const{
 const auto& s=seats[i];if(!s.brain.on)return 1;
 double k=1;
 for(const auto& b:seats)if(b.present&&b.hp>0&&b.team!=s.team){
  if(b.lull>0)k=std::min(k,s.brain.wits.rank>1?.6:.3);
  if(b.surge>0)k=std::min(k,s.brain.wits.rank>1?.8:.5);
 }
 return k;
}
// Momentum comes from contact with a living opponent, never from the air.
void Arena::drive(Seat& s,double gain){
 if(s.brain.on||s.surge>0||s.hp<=0)return;
 s.momentum=std::min(100.,s.momentum+gain);s.momentumDelay=tuning.momentumWait;
}
// Full momentum breaks out by itself. Lesser opponents nearby are staggered.
void Arena::ignite(int i){
 auto& s=seats[i];s.surge=tuning.surge;
 for(int j=0;j<int(seats.size());++j){
  auto& b=seats[j];if(!hostile(i,j)||!b.brain.on||b.stage>1||b.brain.wits.poise>1)continue;
  const Vec v=b.pos-s.pos;if(v.length()>5)continue;
  if(b.id)stop(b);
  b.stage=2;b.age=0;b.away=v.length()>tiny?v.unit():b.face*-1;b.side=0;b.thrown=1.6;b.brain.combo=false;b.brain.plan=-1;b.brain.spent=true;
 }
}
// A thrown body keeps the velocity of the blow: it flies, falls and skids until
// friction has used it up. A large body keeps its feet on the ground and topples.
void Arena::hurl(Seat& b,Vec away,double along,double up){
 const int size=b.brain.on?b.brain.wits.size:human;
 b.away=away;++b.flung;b.thrown=0;b.strain=0;
 if(size>=large){b.fling=away*std::min(along*.35,size==huge?.8:1.8);b.climb=0;return;}
 const double k=size==small?1.25:1;
 b.fling=away*(along*k);b.climb=up*k;b.lift=std::max(b.lift,.02);
}
// Knocked off its feet: a step or two back and down, never through the air.
void Arena::topple(Seat& b,Vec away,double share){
 b.away=away;++b.flung;b.thrown=0;b.strain=0;b.climb=0;
 const int size=b.brain.on?b.brain.wits.size:human;share=std::clamp(share,0.,1.);
 b.fling=away*(size==huge?.8:size==large?1.2+.8*share:2.3+1.6*share);
}
// What stands behind a blow: 0 a blade, 1 weight, 2 an explosion.
int Arena::impact(const Contact& c)const{
 if(c.link)return 0;
 const auto& a=seats[c.source];const int own=moves[c.move].blast;
 if((own==2&&c.paid>0)||(effect(c.nature,c.paid,wave)&&c.paid>=14)||(!a.brain.on&&a.surge>0&&c.lift>1))return 2;
 return own?1:0;
}
// A body in full flight knocks over whoever of its own side stands in the way.
void Arena::bowl(){
 for(auto& a:seats){
  if(!a.present||a.stage<3||a.hold>0||a.fling.length()<3||a.lift>1.3)continue;
  for(auto& b:seats){
   if(&a==&b||!b.present||b.hp<=0||!b.brain.on||b.team!=a.team||b.stage>1||b.lift>0||b.dodge>0||b.brain.wits.poise>1||std::abs(a.y-b.y)>1)continue;
   const Vec v=b.pos-a.pos;const double d=v.length();
   if(d>a.radius+b.radius+.12||v.dot(a.fling)<=0)continue;
   // Somebody big enough is a wall.
   if(b.brain.wits.size>=large){a.fling=a.fling*-.2;continue;}
   if(b.id)stop(b);
   const double speed=a.fling.length();const Vec away=(a.fling.unit()+v.unit()*.6).unit();
   b.dodge=b.buffer=0;b.side=0;b.brain.spent=true;b.brain.combo=false;b.brain.plan=-1;b.brain.wait=std::max(b.brain.wait,.6);
   if(speed>4.5){b.stage=3;b.age=.04;topple(b,away,.5);}
   else{b.stage=2;b.age=0;b.thrown=1.4;b.away=away;}
   a.fling=a.fling*.55;
  }
 }
}
// An upward blow. Every further one in the same fall lifts less.
void Arena::toss(Seat& b,int source,double pop,double push){
 if(b.id)stop(b);
 const Vec v=b.pos-seats[source].pos;
 const Vec away=v.length()>tiny?v.unit():b.face*-1;b.side=0;b.dodge=b.buffer=0;b.want=0;
 // About waist height: a body has weight. Every further blow holds it up for
 // less, and the fifth drives it down.
 const bool light=b.brain.on&&b.brain.wits.size==small;
 double up=pop*(light?1.1:.8)*std::pow(.86,b.juggle)*std::clamp(1.5-b.lift*.8,.3,1.);
 if(++b.juggle>(light?6:4)&&b.lift>.2){up=-9;push=1.2;}
 b.stage=b.hp>0?3:4;b.age=.04;hurl(b,away,push*2.6,up);
 if(b.brain.on){b.brain.spent=true;b.brain.combo=false;b.brain.plan=-1;b.brain.wait=std::max(b.brain.wait,.4);}
}
// A swing timed into an incoming one throws it back: no guard stance needed.
// Taps made in advance only continue the string.
bool Arena::deflect(int source,int target,Vec from){
 auto& b=seats[target];
 if(!fluid()||b.brain.on||b.parried||!b.timed||b.stage||moves[b.id].shape!=arc||!b.id||b.t>moves[b.id].release+.1)return false;
 const Vec v=from-b.pos;if(v.length()>tiny&&v.unit().dot(b.face)<.1)return false;
 b.parried=true;drive(b,20);b.hold=std::max(b.hold,.1);
 return source!=target;
}
bool Arena::hostile(int a,int b)const{return a!=b&&seats[b].present&&seats[b].hp>0&&seats[a].team!=seats[b].team;}
void Arena::stop(Seat& s){
 if(s.paid){
  if(s.focused){
   // Mana not yet released: the coming blows, the last holding the surplus.
   const Slot v{s.id,s.gatherMp,s.remainingAll,0,0,true};double back=0;
   for(int k=s.remaining-int(s.released);k>0;--k)back+=paid(v,k);
   s.mp=std::min(s.mpMax,s.mp+back);
  }else s.mp=std::min(s.mpMax,s.mp+s.paid*(s.remaining-int(s.released)));
  s.delay=s.mpWait;
 }
 s.id=s.remaining=s.paid=s.queued=0;s.t=0;s.released=false;s.struck=0;
 s.act=0;s.power_=s.rate=1;s.rise=0;s.pop=s.push=s.gather=s.soar=0;s.focused=s.parried=false;s.tempo=0;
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
   // The answer goes to whoever was evaded, wherever the dodge has led.
   const bool owed=s.rival==j+1&&flat<=range+2;
   if(flat>range&&!owed)continue;
   const double alignment=d>1e-6?v.dot(s.face)/d:1;
   const bool close=flat<=tuning.nearby;
   if(!close&&!owed&&alignment<limit)continue;
   double score=(1-alignment)*1.4+flat/std::max(range,1e-6);
   if(owed)score-=4;
   if(close)score-=.25*(1-flat/tuning.nearby);
   if(s.brain.chosen==j+1)score-=tuning.sticky;
   // Someone in the air is the obvious next target; someone lying down is not.
   if(b.lift>.2)score-=.4;else if(b.stage>=3)score+=.5;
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
 if(m.targeted||m.shape==ray){s.aim=s.pos+s.face*std::min(d,m.range);s.aimY=b.y+b.lift;}
 // Follow a tossed opponent up; the string keeps both there.
 if(!s.brain.on&&fluid()&&b.lift>.35&&melee)s.soar=std::clamp(b.lift*.85,.4,1.7);
}
// Mana of the blow that has this many repeats left, itself included.
int Arena::paid(const Slot& v,int remaining)const{
 if(!v.focused||v.count<2)return v.mp;
 const int least=moves[v.id].lo;return remaining>1?least:v.mp*v.count-least*(v.count-1);
}
void Arena::begin(int i,Slot v,bool paid,const Link* own){
 auto& s=seats[i];const auto& m=moves[v.id];
 s.spDelay=s.spWait;s.mp=std::max(0.,s.mp-v.mp*v.count);s.sp=std::max(0.,s.sp-(paid?m.sp*v.count:0));
 s.committed=false;s.id=v.id;s.remaining=s.remainingAll=v.count;s.gatherMp=v.mp;s.focused=paid&&v.focused&&v.count>1;s.paid=this->paid(v,v.count);s.nature=v.nature;
 s.shield=0;s.t=0;s.released=s.spread=s.parried=false;s.struck=0;++s.casts;s.want=0;s.soar=0;
 s.power_=own?own->power:v.tempo==1?.8:v.tempo==2?1.45:1;s.rate=own?own->rate:v.tempo==1?1.4:1;s.tempo=v.tempo;s.gather=v.tempo==2?.5:0;
 s.rise=own?own->lift:m.lift+(v.tempo==2);s.pop=own?own->pop:m.pop;s.push=own?own->push:.6;
 if(s.tempo==2&&s.rise&&!s.pop)s.pop=4.6;
 aim(i);
}
// Whether a new intent may take over the running action now. A string flows
// from its contact; a technique first finishes what the user paid for.
bool Arena::cancels(const Seat& s,int intent)const{
 const auto& m=moves[s.id];
 if(!s.id)return true;
 if(intent==evade)return s.act!=technique||(s.released&&s.remaining==1&&s.t>=m.end);
 if(!s.released||s.remaining>1)return false;
 return s.t>=(s.act!=technique&&intent==technique?std::min(m.end,m.cancel):m.cancel);
}
int Arena::start(int i,int intent,bool pressed){
 auto& s=seats.at(i);const bool flows=fluid()&&!s.brain.on;
 const bool pays=intent==technique;
 if(!s.present||s.hp<=0)return 1;
 // A pending technique or dodge is not replaced by further taps.
 auto later=[&]{if(intent==swing&&(s.want==technique||s.want==evade))return 6;s.want=intent;s.wantTime=tuning.patience;return 6;};
 if(flows){
  if(locked(s)||s.dodge>0)return s.stun>0||s.stage>=3?1:later();
  if(s.id&&!cancels(s,intent))return later();
 }else{
  if(locked(s)||s.dodge>0)return 1;
  if(s.id){
   if(!s.queued&&s.remaining==1&&s.t>=moves[s.id].recovery&&s.released){s.queued=pays?2:1;return 6;}
   return 2;
  }
 }
 if(pays&&s.slots.empty())return 3;
 bool bare=false;
 const Style* style=flows&&s.weapon<int(styles.size())&&!styles[s.weapon].string.empty()?&styles[s.weapon]:nullptr;
 const Link* own=nullptr;
 if(style&&!pays){
  if(intent==plunging&&style->plunge.id)own=&style->plunge;
  else if(s.answer>0&&style->counter.id)own=&style->counter;
  else if(intent==rushing&&style->rush.id&&s.linger<=0)own=&style->rush;
  else own=&style->string[std::size_t(s.linger>0?s.link:0)%style->string.size()];
  if(empty(s,own->id)&&own!=&style->counter){
   // Nothing to fire: whoever is within reach gets the other end of it.
   bool close=false;for(int j=0;j<int(seats.size());++j)close|=hostile(i,j)&&seats[j].hp>0&&(seats[j].pos-s.pos).length()<=2.4;
   if(!close||style->spare.empty())return 7;
   bare=true;own=&style->spare[std::size_t(s.linger>0?s.link:0)%style->spare.size()];
  }
 }
 if(intent==plunging&&(!style||own!=&style->plunge))return 3;
 const Slot v=pays?s.slots[s.cursor]:Slot{own?own->id:s.basic,0,1,0};
 if(!v.id)return 3;
 const auto& m=moves[v.id];
 if(m.weapon&&m.weapon!=s.weapon)return 3;
 if(s.mp+tiny<v.mp*v.count)return 4;
 if(pays&&s.sp+tiny<m.sp*v.count)return 5;
 if(s.id)stop(s);
 if(style&&!pays){
  const auto& line=bare?style->spare:style->string;const int n=int(line.size());
  // Openers and answers join the string at its second blow.
  s.link=own==&line[std::size_t(s.link)%std::size_t(n)]&&s.linger>0?(s.link+1)%n:1%n;
  if(own!=&style->counter)s.rival=0;
  s.answer=0;
 }else s.rival=0;
 begin(i,v,pays,own);s.rival=0;s.act=intent;s.timed=pressed;s.linger=tuning.open;s.fall=0;
 return 0;
}
void Arena::beginDodge(Seat& s){
 s.spDelay=s.spWait;s.dodge=tuning.roll;s.sp-=tuning.dodgeSP;s.buffer=0;s.cool=tuning.roll+tuning.cooldown;s.queued=0;
 s.slide=s.input.length()>0?s.input:s.face;s.left=s.pos;s.graced=false;s.want=0;s.climb=std::min(s.climb,-4.);if(s.bind>0){s.bind=0;s.free=2;}
}
int Arena::dodge(int i){
 auto& s=seats.at(i);
 if(!s.present||s.hp<=0)return 1;
 if(s.sp<tuning.dodgeSP)return 5;
 if((s.id&&(!fluid()||!cancels(s,evade)))||locked(s)||s.cool>0){s.buffer=tuning.buffer;return 6;}
 if(s.id)stop(s);
 beginDodge(s);return 0;
}
// A released projectile or delayed area is an independent world effect.
void Arena::release(int i){
 auto& s=seats[i];const auto& m=moves[s.id];
 s.released=true;++s.releases;
 if(m.spend>0&&!s.paid){s.load=0;s.loading=m.spend;}
 if(s.paid&&!s.committed&&!s.slots.empty()){s.cursor=(s.cursor+1)%int(s.slots.size());s.committed=true;}
 if(m.shape==ground&&!m.targeted){s.aim=s.pos+s.face*m.range;s.aimY=s.y;}
 if(m.shape!=ray&&m.delay<=0)return;
 Shot q;q.owner=i;q.team=s.team;q.move=s.id;q.paid=s.paid;q.nature=s.nature;q.origin=s.pos;
 q.power=force(s);q.lift=s.rise+(s.surge>0);q.pop=s.pop;q.push=s.push;
 const double k=charge(s.paid);
 if(m.shape==ray){
  q.pos=q.from=s.pos+s.face*.35;q.dir=s.face;q.y=q.fromY=s.y+s.lift+1.1;
  q.speed=m.speed+m.speedMana*k+m.speedInverse/(k>0?k:1);q.life=m.life+m.lifeMana*k;q.radius=m.radius+m.growth*k;
  if(s.target>=0){const double flat=(s.aim-q.pos).length();if(flat>.2)q.rise=std::clamp((s.aimY+.9-q.y)/flat,-1.2,1.2);}
 }else{q.area=true;q.pos=q.from=s.aim;q.y=q.fromY=s.aimY;q.delay=m.delay;q.radius=m.radius+m.growth*k;}
 shots.push_back(q);
}
bool Arena::advance(int i){
 auto& s=seats[i];s.pos0=s.pos;const double real=tuning.dt,dt=real*(fluid()?pace(i):1);
 auto decay=[&](double& v){v=std::max(0.,v-dt);if(v<tiny)v=0;};
 if(s.lull>0)decay(s.lull);
 if(s.surge>0){decay(s.surge);s.momentum=s.surge>0?100:0;}
 else if(fluid()&&!s.brain.on&&s.momentum>=100&&s.hp>0)ignite(i);
 // Contact freeze stops this body's own clock only; the world keeps moving.
 if(s.hold>0){decay(s.hold);return false;}
 if(!s.id)decay(s.linger);decay(s.answer);if(s.want){decay(s.wantTime);if(!s.wantTime)s.want=0;}
 decay(s.jolt);decay(s.open);decay(s.armour);if(s.shield>0)decay(s.shield);else if(s.stance>0)s.stance=std::max(0.,s.stance-tuning.footing*dt);
 if(s.press>0){decay(s.press);if(!s.press)s.blows=0;}
 decay(s.spDelay);decay(s.cool);decay(s.stun);decay(s.free);decay(s.wear);
 decay(s.calm);if(s.calm<=0&&s.strain>0)s.strain=std::max(0.,s.strain-tuning.composure*dt);
 if(s.bind>0){decay(s.bind);if(!s.bind)s.free=2;}
 if(s.flow>0){decay(s.flow);if(s.hp>0)s.hp=std::min(s.hpMax,s.hp+2*(.5+recovery/20)*dt);}
 if(s.momentumDelay>0)decay(s.momentumDelay);else s.momentum=std::max(0.,s.momentum-tuning.momentumDecay*dt);
 // Height. A body in the air waits for the ground before its reaction goes on.
 // Everything follows the same gravity; pursuing someone up is a jump.
 if(s.soar>0&&s.id){s.climb=std::max(s.climb,std::sqrt(2*tuning.gravity*std::max(.12,s.soar-s.lift)));s.soar=0;}
 if(s.lift>0||s.climb>0){
  s.climb-=tuning.gravity*dt;s.lift=std::max(0.,s.lift+s.climb*dt);
  if(s.lift<=0){s.lift=s.climb=0;if(s.stage>=3)s.age=std::max(s.age,.55);}
 }
 const double speed=s.fling.length();
 if(speed>0){
  s.pos=s.pos+s.fling*dt;
  const double left=s.lift>0?speed*(1-.25*dt):speed-tuning.skid*dt;
  s.fling=left>.05&&s.stage>=3?s.fling*(left/speed):Vec{};
 }
 const bool aloft=s.stage>=3&&(s.lift>0||s.climb>0);
 if(s.stage&&s.load<1)s.load=std::floor(s.load*3+tiny)/3;
 if(s.stage){
  const auto& r=responses[s.stage];
  if(r.shove&&!(fluid()&&s.stage>=3))s.pos=s.pos+s.away*(s.thrown*r.shove*(ease((s.age+dt)/r.time)-ease(s.age/r.time)));
  if(aloft){s.age=std::min(s.age+dt,.36);if(s.hp<=0)return false;return false;}
  if(s.hp<=0){s.age=std::min(s.age+dt,r.duration);return false;}
  s.age+=dt;if(s.age>=r.duration){s.stage=0;s.thrown=1;s.juggle=0;s.fling={};}
 }
 if(s.hp<=0)return false;
 if(s.hpRate>0&&s.hp<s.hpMax){
  if(s.hpDelay>0)decay(s.hpDelay);else s.hp=std::min(s.hpMax,s.hp+dt*s.hpRate);
 }
 if(!s.paid){
  if(s.delay>0)decay(s.delay);
  else s.mp=std::min(s.mpMax,s.mp+dt*s.mpRate);
 }
 if(s.buffer>0&&(!s.id||(fluid()&&!s.brain.on&&cancels(s,evade)))&&!locked(s)&&s.cool<=0&&s.sp>=tuning.dodgeSP){if(s.id)stop(s);beginDodge(s);}
 if(s.want&&!locked(s)&&s.dodge<=0&&cancels(s,s.want)){const int k=s.want;s.want=0;start(i,k,false);}
 decay(s.buffer);
 if(s.dodge>0){
  const double before=s.dodge;decay(s.dodge);
  s.pos=s.pos+s.slide*(tuning.distance*(before*before-s.dodge*s.dodge)/(tuning.roll*tuning.roll));
  return false;
 }
 if(!s.id){
  if(s.spDelay<=0)s.sp=std::min(s.spMax,s.sp+dt*s.spRate);
  if(locked(s))return false;
  if(s.load<1&&s.shield<=0){
   const bool moving=s.brain.on?s.brain.stride.vel.length()>.4:s.input.length()>0;
   s.load=s.loading>0?std::min(1.,s.load+dt/s.loading*(moving?.5:1)):1;
  }
  if(s.brain.on){
   auto& f=s.brain.stride;f.glide(s.bind<=0?s.brain.drive:Vec{},1.25-.45*std::min(1.,s.brain.wits.reaction/.4)-.12*std::max(0,s.brain.wits.size-1),dt);
   s.pos=s.pos+f.vel*dt;
  }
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
 if(!s.brain.on&&fluid()){
  // Steering away takes over as soon as the blow is done.
  if(s.input.length()>0&&!s.want&&s.buffer<=0&&s.remaining==1&&s.released&&before>=m.cancel){stop(s);return false;}
  rate=(tail?1.25:1)*s.rate*(s.surge>0?1.25:1);
  // Gathering holds the raised weapon, then lets go.
  const double raise=m.release*.45,ready=m.release*.75;
  if(s.gather>0&&before>=raise&&before<ready)rate=(ready-raise)/(ready-raise+s.gather);
  // A diving blow waits for the ground.
  if(s.act==plunging&&!s.grounded){s.fall+=dt;s.t=std::min(before+dt*rate,m.release*.8);return false;}
 }
 if(s.brain.on){
  if(before<m.release)rate*=windup(m.release,before,s.brain.tell);
  // The last step carries into the blow.
  auto& f=s.brain.stride;if(s.bind<=0)s.pos=s.pos+f.vel*dt;f.glide({},.8,dt);
 }
 s.t+=dt*rate;
 auto progress=[&](double t){return ease(t/m.release);};
 if(!barrier&&s.bind<=0)s.pos=s.pos+s.slide*(progress(s.t)-progress(before))+s.face*(m.travel*(m.progress(s.t)-m.progress(before)));
 if(!s.released&&s.t+tiny>=m.release)release(i);
 if(s.t+tiny>=m.duration){
  if(--s.remaining){s.t=0;s.released=s.spread=s.parried=false;s.struck=0;if(s.focused)s.paid=paid({s.id,s.gatherMp,s.remainingAll,0,0,true},s.remaining);aim(i);}
  else{
   const int q=s.queued;s.released=false;stop(s);
   if(q&&s.buffer<=0)start(i,q==2?technique:swing);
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
  // In a battle nobody is worth more than three.
  if(groups[s.brain.group].war){int on=0;for(int k=0;k<int(seats.size());++k)on+=k!=i&&seats[k].present&&seats[k].hp>0&&seats[k].team==s.team&&seats[k].brain.on&&seats[k].brain.foe==j;d+=on>2?6:1.2*on;}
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
  if(p.steps.empty()||p.ready>0||(p.once&&p.used)||health<=p.low||health>p.high||s.mp+tiny<p.steps[0].mp||empty(s,p.steps[0].id))continue;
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
  s.mp+tiny>=p->steps[0].mp&&!empty(s,p->steps[0].id)&&distance<=p->far+1.15&&b.sees&&b.foe>=0&&seats[b.foe].stage<3;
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
// Reads a swing that is meant for it. A weapon goes up in front of it, the more
// surely the longer it has been struck; explosions leave nothing to parry, and
// from behind nobody sees one coming. Struck again and again it breaks away.
void Arena::ward(int i){
 auto& s=seats[i];auto& b=s.brain;const auto& w=b.wits;
 if(!fluid()||s.hp<=0||s.id||s.dodge>0||s.stun>0||s.lift>0||s.open>0||s.stage>=3||(s.stage&&s.age<responses[s.stage].lock))return;
 if(s.stage&&w.nerve>0&&s.blows>=w.nerve&&b.backoff<=0&&s.cool<=0&&s.bind<=0&&s.sp>=tuning.dodgeSP&&b.foe>=0){
  const Vec v=s.pos-seats[b.foe].pos;const Vec away=v.length()>tiny?v.unit():s.face*-1;
  s.stage=0;s.blows=0;s.input=away;beginDodge(s);s.face=away*-1;s.input={};b.backoff=4;b.wait=std::min(b.wait,.35);b.mode=guard;return;
 }
 if(w.guard<=0)return;
 for(int j=0;j<int(seats.size());++j){
  if(!hostile(i,j))continue;
  const auto& a=seats[j];const auto& m=moves[a.id];
  if(!a.id||(a.released&&a.t>=m.end)||(b.readFoe==j&&b.readCast==a.casts))continue;
  if(m.shape>=ground&&a.paid)continue;
  const Vec v=s.pos-a.pos;const double d=v.length();
  if(m.shape==ray?a.target!=i:d>reach(a)+s.radius+1||v.dot(a.face)<.2*d)continue;
  if(d>tiny&&s.face.dot(v)>.3*d)continue;
  b.readFoe=j;b.readCast=a.casts;
  if(roll()>=w.guard*(.55+.2*std::min(s.blows,3)))continue;
  s.stage=0;s.thrown=1;s.shield=std::max(s.shield,tuning.shield);b.yaw=heading(s.face);
  return;
 }
}
// Out of a caught blow, straight back: its quickest string, hard to stop.
bool Arena::answer(int i,double distance){
 auto& s=seats[i];auto& b=s.brain;int best=-1;
 for(int k=0;k<int(b.patterns.size());++k){
  const auto& p=b.patterns[k];if(p.near>distance||p.far+.5<distance||p.cost>1||s.mp+tiny<p.steps[0].mp||p.steps[0].mp>0)continue;
  if(best<0||p.steps.size()<b.patterns[best].steps.size())best=k;
 }
 if(best<0||s.id||s.stage||!b.sees)return false;
 s.shield=0;b.riposte=0;b.plan=best;b.step=0;perform(i);b.tell=.9;s.armour=1;return true;
}
// Towards a point: round what is in the way, up to a ledge where there is no
// other way, slower uphill, and slowing down before it arrives.
void Arena::steer(int i,Vec v,double maximum){
 auto& s=seats[i];auto& b=s.brain;const double distance=v.length();
 b.drive={};if(distance<.035)return;
 double speed=std::min({distance/tuning.dt,maximum,std::sqrt(9*distance)});
 if(const Field* f=distance>.8?field(s.pos):nullptr){
  const Vec goal=s.pos+v;
  if(b.wayTime<=0||(b.way-s.pos).length()<.4){
   if(!f->covers(goal)||!f->route(s.pos,goal,b.wits.size>=huge?0:b.wits.size==large?1.1:1.5,b.way))b.way=goal;
   b.wayTime=.36+.02*(i%6);
  }
  if((b.way-s.pos).length()>.1)v=b.way-s.pos;
  speed*=std::clamp(1-.6*f->grade(s.pos,v),.5,1.12);
 }
 const double desired=heading(v);
 b.heading=b.steering?b.heading+wrap(desired-b.heading)*(1-std::exp(-11*tuning.dt)):desired;b.steering=true;
 // Keep a detour that worked for a moment before trying the straight line.
 constexpr double offsets[]={0,.58,-.58,1.18,-1.18,1.64};
 b.drive=facing(b.heading+offsets[b.probe]*b.strafe)*speed;
}
// Footwork while facing someone: settle, circle, slip in, give ground. The
// steps differ in length and speed, and each looks at the ground it leads to:
// higher is better, an edge or something closed is not taken.
void Arena::shuffle(int i,Vec v,double distance,double off){
 auto& s=seats[i];auto& b=s.brain;const auto& w=b.wits;const auto& foe=seats[b.foe];
 const Vec ahead=distance>.03?v*(1/distance):s.face,side{ahead.z,-ahead.x};
 const bool press=off<b.standby-.05&&b.shaken<=0;
 if(b.beat<=0){
  const double nerve=std::clamp(1.25-w.reaction,.7,1.1),x=roll();
  b.foot=x<.36?0:x<.76?1:x<.88&&w.kite<=0?2:3;if(press&&b.foot==1)b.foot=0;
  b.beat=(b.foot==0?.35+.7*roll():b.foot==1?.55+.95*roll():.2+.16*roll())/nerve;
  // Which way round: room and height, companions already there, own habit.
  double best=-INFINITY,pick=b.sway;const Field* f=field(s.pos);
  for(const double way:{1.,-1.}){
   const Vec to=s.pos+side*(1.7*way);double score=.45*b.strafe*way+.7*roll();
   if(f&&f->covers(to))score+=f->clear(s.pos,to)?1.3*std::clamp(f->height(to)-f->height(s.pos),-1.,1.):-4;
   for(int k=0;k<int(seats.size());++k){
    const auto& ally=seats[k];if(k==i||!ally.present||ally.hp<=0||ally.team!=s.team)continue;
    const Vec gap=ally.pos-to;if(gap.length()<1.9)score-=1.9-gap.length();
    if((ally.pos-foe.pos).length()<b.standby+1.5&&std::abs(wrap(heading(s.pos-foe.pos)-heading(ally.pos-foe.pos)))<.95&&side.dot(ally.pos-s.pos)*way>0)score-=1.6;
   }
   if(score>best){best=score;pick=way;}
  }
  b.sway=pick;
 }
 const double give=(w.kite>0&&distance<w.kite)||b.shaken>0?-1.3:-.85;
 double radial=std::clamp((distance-off)*1.6,give,.7),tangent=0;
 if(b.foot==0)tangent=.16*b.sway;
 else if(b.foot==1)tangent=.62*b.sway;
 else if(b.foot==2&&!press){if(distance>off-.7)radial=.95;}
 else if(b.foot==3&&!press){radial=std::min(radial,-.6);tangent=.3*b.sway;}
 if(b.shaken>0){radial=std::clamp((distance-off)*2,-1.6,.4);tangent=.25*b.sway;}
 Vec go=ahead*radial+side*tangent;
 if(const Field* f=field(s.pos);f&&go.length()>.2&&!f->clear(s.pos,s.pos+go.unit()*.9)){
  // Backed against an edge or a wall: slide along it, or stand.
  const Vec along=side*(b.sway*.6);go=f->clear(s.pos,s.pos+along.unit()*.9)?along:Vec{};if(go.length()<=0)b.sway=-b.sway;
 }
 b.drive=go*std::min(1.,b.speed/2);b.steering=false;
 if(!field(s.pos)&&b.probe)steer(i,go,b.speed);
}
void Arena::think(int i,bool turn,bool may){
 auto& s=seats[i];auto& b=s.brain;const auto& w=b.wits;const double dt=tuning.dt*(fluid()?pace(i):1);
 if(s.hold>0)return;
 // Lesser opponents lose their nerve before an overwhelming one.
 if(b.foe>=0&&seats[b.foe].surge>0&&w.rank<1)b.shaken=std::max(b.shaken,.35);
 for(double* v:{&b.wait,&b.probeTime,&b.replan,&b.alert,&b.wayTime,&b.beat,&b.backoff})*v=std::max(0.,*v-dt);
 if(!s.stage)b.shaken=std::max(0.,b.shaken-dt);
 for(auto& p:b.patterns)p.ready=std::max(0.,p.ready-dt);
 if(b.probeTime<=0)b.probe=0;
 b.drive={};
 auto rotate=[&](double to){
  // The turn is started and stopped like any other movement.
  const double quick=13-3*std::max(0,w.size-1);
  b.turning+=(quick*quick*wrap(to-b.yaw)-1.85*quick*b.turning)*dt;b.turning=std::clamp(b.turning,-7.5,7.5);
  b.yaw=wrap(b.yaw+b.turning*dt);s.face=facing(b.yaw);
 };
 if(s.hp<=0){b.mode=down;b.combo=false;return;}
 if(b.riposte<=0)ward(i);
 if(s.stage||s.stun>0){b.riposte=0;b.mode=staggered;b.steering=false;b.stride.halt();b.turning=0;b.yaw=heading(s.face);return;}
 if(s.dodge>0)return;
 const auto& group=groups[b.group];
 const bool engaged=group.engaged&&b.foe>=0;
 if(s.id){
  const auto& m=moves[s.id];
  if(!engaged&&!s.released){stop(s);b.combo=false;}
  else{b.mode=s.t<m.end?casting:recovering;b.steering=false;b.turning=0;b.yaw=heading(s.face);return;}
 }
 if(!engaged){
  b.combo=b.fled=false;b.plan=-1;b.flee=b.shaken=b.waited=0;
  const Vec v=b.home-s.pos;
  if(v.length()>.12){b.mode=returning;rotate(b.stride.vel.length()>.4?heading(b.stride.vel):heading(v));steer(i,v,b.speed);}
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
 if(b.riposte>0){rotate(to);b.mode=guard;if((b.riposte-=dt)<=0&&!answer(i,distance))b.riposte=0;return;}
 if(s.shield>0&&b.flee<=0){
  // Behind its weapon it faces whoever swings and hardly moves. When its turn
  // comes it strikes out of the guard, between two blows.
  if(may&&turn&&s.jolt<=.12&&s.grounded&&b.plan>=0&&canStart(s,v)){perform(i);s.armour=.5;return;}
  if(b.plan<0||b.replan<=0)choose(i,distance);
  rotate(to);b.mode=guard;b.steering=false;b.drive=v*(distance>tiny?-.35/distance:0);return;
 }
 if(w.courage>0&&!b.fled&&s.hp<=s.hpMax*w.courage){b.fled=true;b.flee=groups[b.group].leash>0?2.4:4.5;}
 if(b.flee>0){
  b.flee=distance>(group.leash>0?7:11)?0:std::max(0.,b.flee-dt);b.mode=fleeing;
  if(!b.flee)b.shaken=std::max(b.shaken,1.5);
  const bool strayed=s.pos.x<group.x0-6||s.pos.x>group.x1+6||s.pos.z<group.z0-6||s.pos.z>group.z1+6;
  const Vec away=v*(distance>tiny?-6/distance:0),path=strayed?b.home-s.pos:away;
  rotate(heading(b.stride.vel.length()>.5?b.stride.vel:path));steer(i,path,b.speed*1.7);return;
 }
 rotate(to);
 if(b.plan<0||(b.replan<=0&&!turn))choose(i,distance);
 const auto* plan=pick(s);const double range=plan?plan->far:b.standby;
 if(may&&turn&&s.grounded&&canStart(s,v)){perform(i);return;}
 const bool press=b.shaken<=0&&plan&&(turn||(foe.id&&foe.t>=moves[foe.id].recovery));
 double off=press?std::max(range*b.keep,std::min(range,plan->near+.15)):b.standby+(b.shaken>0?1.8:0);
 if(!press&&w.kite>0)off=std::max(off,w.kite+.6);
 // Something in the way: closer, until it can see whom it fights.
 if(!b.sees&&b.shaken<=0&&b.waited>1.5)off=std::min(off,std::max(1.1,plan?plan->near+.3:1.1));
 if(distance>(press?std::max(off+.05,range*.9):off+.2)){
  // From afar it runs, and falls into a walk before it is in reach.
  b.mode=pursuit;steer(i,v*((distance-off)/distance),b.speed*(1+1.1*ease((distance-off-1.4)/3)));
 }else{
  b.mode=b.shaken>0?regrouping:guard;shuffle(i,v,distance,off);
 }
 // With room enough it stands to load.
 if(s.load<1&&distance>3.4){b.drive={};b.steering=false;b.mode=guard;}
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
  bool within=q.war,near=q.war;
  if(!agents.empty()&&!q.war)for(int j=0;j<n;++j){
   if(!hostile(agents[0],j)||(seats[j].brain.on&&!groups[seats[j].brain.group].engaged))continue;
   const Vec p=seats[j].pos;auto inside=[&](double m){return p.x>=q.x0-m&&p.x<=q.x1+m&&p.z>=q.z0-m&&p.z<=q.z1+m;};
   within|=inside(0);near|=inside(2.5);
   // Whoever is being fought is not let go at a line on the ground.
   if(!near&&q.leash>0&&inside(q.leash))for(int i:agents)near|=seats[i].hp>0&&(seats[i].pos-p).length()<9;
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
 // A large body topples where it stands and still takes up its place.
 auto solid=[](const Seat& s){return s.present&&s.hp>0&&s.dodge<=0&&(s.stage<3||(s.brain.on&&s.brain.wits.size>=large))&&s.lift<.3;};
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
  q.from=q.pos;q.fromY=q.y;const double dt=tuning.dt*(fluid()?pace(q.owner):1);
  if(q.area)q.delay-=dt;
  else{
   const double step=std::min(dt,q.life);
   q.pos=q.pos+q.dir*(q.speed*step);q.y+=q.rise*q.speed*step;q.life-=dt;
  }
 }
 for(int i=0;i<int(seats.size());++i)if(seats[i].present)active_[i]=advance(i);
 separate();if(fluid())bowl();
 for(auto& s:seats)if(s.brain.on||s.stage>=3)s.brain.asked=s.pos;
}
void Arena::settle(int i,double x,double y,double z){
 auto& s=seats.at(i);auto& b=s.brain;
 if(b.on&&b.stride.vel.length()>.3&&(Vec{x,z}-b.asked).length()>b.stride.vel.length()*tuning.dt*.6){
  b.probe=(b.probe+1)%6;b.probeTime=.4;
  // Whatever stopped it has also taken its speed.
  const Vec gone=(Vec{x,z}-s.pos0)*(1/tuning.dt);if(gone.length()<b.stride.vel.length())b.stride.vel=b.stride.vel*.4+gone*.6;
 }
 // Something solid in the way sends a thrown body back.
 if(s.stage>=3&&s.fling.length()>1.5&&(Vec{x,z}-b.asked).length()>s.fling.length()*tuning.dt*.6){s.fling=s.fling*-.3;++s.flung;}
 s.pos={x,z};s.y=y;
}
// The body left the contact in time only if it would have been struck where
// the dodge began. One dodge earns momentum once, however many attacks it beats.
bool Arena::grace(int source,int target,int move,Vec from,double y){
 auto& b=seats[target];
 if(b.graced||tuning.roll-b.dodge>tuning.perfect+tiny)return false;
 b.graced=true;drive(b,tuning.gain);if(fluid()&&!b.brain.on){b.answer=tuning.answer;b.rival=source+1;b.lull=.55;}
 b.hold=std::max(b.hold,.05);if(!moves[move].speed)seats[source].hold=std::max(seats[source].hold,.12);
 if(hits.size()<64)hits.push_back({source,target,0,move,0,0,++serial_,0,0,b.left.x,b.y+1,b.left.z,from.x,y,from.z});
 return true;
}
double Arena::damage(const Contact& c){
 auto& b=seats[c.target];if(b.hp<=0)return 0;
 // A spread contact carries only its share of mana; the blow itself is not repeated.
 double amount=c.power*(std::log2(2+c.mana*((intellect+10)/20)/10)-(c.link?1:0));
 const int behind=impact(c);
 if(b.brain.on){auto& g=groups[b.brain.group];if(!g.engaged&&g.leash>0){g.engaged=true;g.outside=-4;}}
 if(fluid()&&b.shield>0&&!c.link&&!b.stage){
  const Vec in=(c.direct?seats[c.source].pos:c.from)-b.pos;
  if(in.length()<=tiny||in.unit().dot(b.face)>.15){
   if(behind<2&&!moves[c.move].spend)return block(c,amount);
   // No weapon stops an explosion or a ball.
   b.shield=b.stance=0;b.open=tuning.opened;
  }
 }
 if(b.open>0)amount*=1.3;
 int stage=classify(b.hpMax,b.hp,amount);if(!stage)return 0;
 // Falling is earned against the body's own health: what it has taken since it
 // last fell counts, so a hardened or a large one gives way in its own time.
 const Wits& w=b.brain.wits;bool broke=false,full=true;
 if(fluid()&&b.brain.on&&stage<4&&b.stage<3){
  b.calm=tuning.respite;stage=withstand(stage,amount/b.hpMax,w,b.strain,broke,full);
 }
 // A slam may land behind the body it strikes; the body still goes away from
 // whoever swung.
 const Vec toward=b.pos-(c.direct?seats[c.source].pos:c.from);const double d=toward.length();
 const Vec point=d>b.radius?b.pos-toward.unit()*b.radius:b.pos;
 b.damage=amount;b.hp=std::max(0.,b.hp-amount);b.hpDelay=b.hpWait;++seats[c.source].hits;
 if(b.surge<=0)b.momentum=std::max(0.,b.momentum-responses[stage].momentum);
 const bool flows=fluid()&&!seats[c.source].brain.on;
 if(flows)drive(seats[c.source],(c.link?1:c.paid?5:3)+(b.hp<=0?10:0));
 const double weight=std::clamp(.35+.65*charge(c.paid),1.,2.4),hold=c.link?.02:moves[c.move].stop>0?std::min(.13,moves[c.move].stop*weight+(stage>=3?.03:0)):0;
 b.hold=std::max(b.hold,hold);if(c.direct)seats[c.source].hold=std::max(seats[c.source].hold,hold);
 // A player's committed cast is only broken by a launch or a defeat; poise lets
 // a large opponent keep acting through lighter reactions.
 // An opponent's swing, once it is really coming, is not stopped by a light blow.
 const bool set=fluid()&&b.brain.on&&((b.armour>0&&stage<3)||(b.id&&stage<2&&!b.released&&b.t>moves[b.id].release*.45));
 const bool guarded=b.brain.on?stage<4&&!broke&&(stage<=w.poise||set):b.id&&stage<(b.surge>0||b.tempo==2?4:3);
 // A light body goes up; one already in the air is kept there.
 // Of the grown ones only an explosion lifts anybody off the ground.
 const bool air=b.lift>0||b.climb>0,flies=behind==2||(b.brain.on&&w.size==small);
 const bool tossed=flows&&b.brain.on&&!c.link&&w.size<large&&(air||(flies&&b.juggle<8&&c.pop>0&&c.lift>(full?0:1)));
 if(flows&&!tossed&&!c.link&&c.lift>0&&stage==1&&full)stage=2;
 if(b.brain.on&&!c.link&&stage<3){++b.blows;b.press=1.4;}
 // How far follows the damage: a string keeps its target near, a great blow
 // sends it away.
 const double far=stage>=3?.9+.9*std::clamp(amount/b.hpMax,0.,1.):0;
 if(tossed)toss(b,c.source,air&&c.pop<=0?3.1:c.pop,std::max(far,b.hp<=0?1.1:air?.3:c.push));
 else if((stage>b.stage||broke)&&!guarded){
  if(b.id)stop(b);
  b.dodge=b.buffer=0;b.queued=0;
  b.stage=stage;b.age=0;b.thrown=flows&&stage<3?1+c.push*.5:1;b.away=d>tiny?toward.unit():b.face*-1;
  // A great or a final blow knocks the body down; an explosion throws it.
  if(fluid()&&stage>=3){const double k=std::clamp(amount/b.hpMax,0.,1.);b.age=.04;if(flies)hurl(b,b.away,3.2+2.2*k,2.4+1.4*k);else topple(b,b.away,k);}
  const Vec incoming=b.away*-1;
  const double front=incoming.dot(b.face),side=incoming.x*b.face.z-incoming.z*b.face.x;
  b.side=std::abs(front)>=std::abs(side)?(front>=0?0:1):(side>=0?2:3);
  if(b.brain.on){b.brain.spent=true;b.brain.combo=false;b.brain.plan=-1;b.brain.wait=std::max(b.brain.wait,.4);}
 }
 if(seats[c.source].brain.on&&b.stage>=2){auto& g=groups[seats[c.source].brain.group];g.wait=std::max(g.wait,b.stage>=3?.9:.45);}
 // Those beside it give way for a moment. In a battle somebody always falls.
 if(b.brain.on&&b.hp<=0&&!groups[b.brain.group].war)for(auto& ally:seats)if(ally.present&&ally.hp>0&&ally.brain.on&&ally.brain.group==b.brain.group&&ally.brain.wits.regroup>0&&(ally.pos-b.pos).length()<6)
  ally.brain.shaken=std::max(ally.brain.shaken,ally.brain.wits.regroup*(.7+.6*roll()));
 if(hits.size()<64)hits.push_back({c.source,c.target,tossed?std::max(stage,3):stage,c.move,c.paid,c.nature,++serial_,c.link,amount,point.x,std::clamp(c.y,b.y+b.lift+.5,b.y+b.lift+1.5),point.z,c.from.x,c.y,c.from.z});
 return amount;
}
// The weapon takes the blow. A little comes through and every one costs footing,
// great ones and techniques far more; with none left the guard is torn open.
double Arena::block(const Contact& c,double amount){
 auto &b=seats[c.target],&a=seats[c.source];auto& mind=b.brain;const Wits& w=mind.wits;
 const Vec v=b.pos-(c.direct?a.pos:c.from);const Vec away=v.length()>tiny?v.unit():b.face*-1;
 const double heavy=(c.lift>0?1.7:1)*(c.paid?1.4+.2*charge(c.paid):1);
 b.stance+=(tuning.toll+1.2*amount/b.hpMax)*heavy/std::max(.1,w.stance);++a.hits;
 const bool torn=b.stance>=1;
 const double dealt=torn?amount*.6:std::min(amount*.12,std::max(0.,b.hp-1));
 b.damage=dealt;b.hp=std::max(0.,b.hp-dealt);b.hpDelay=b.hpWait;
 const double hold=torn?.12:.045;b.hold=std::max(b.hold,hold);if(c.direct)a.hold=std::max(a.hold,hold);
 int stage=0;
 if(torn){
  if(b.id)stop(b);
  b.shield=b.stance=b.armour=0;b.blows=0;b.open=tuning.opened;b.stage=stage=b.hp>0?2:4;b.age=0;b.thrown=1.4;b.away=away;b.side=0;
  if(stage==4){b.age=.04;topple(b,away,.4);}
  if(mind.on){mind.spent=true;mind.combo=false;mind.plan=-1;mind.riposte=0;mind.wait=std::max(mind.wait,.8);}
  if(fluid())drive(a,15);
 }else{
  b.jolt=.24;b.shield=std::max(b.shield,.42);mind.stride.vel=away*(1.1+.5*heavy);
  if(fluid())drive(a,1);
  if(mind.on&&w.riposte>0&&mind.riposte<=0&&roll()<w.riposte)mind.riposte=.16;
 }
 if(hits.size()<64)hits.push_back({c.source,c.target,stage,c.move,c.paid,c.nature,++serial_,torn?shatter:Clash::block,dealt,b.pos.x-away.x*b.radius*1.3,b.y+1.2,b.pos.z-away.z*b.radius*1.3,a.pos.x,c.y,a.pos.z});
 return dealt;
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
   Contact q=c;q.lift=0;q.pop=0;q.target=links[j].second;q.from=seats[links[j].first].pos;q.y=seats[links[j].first].y+.95;q.direct=false;q.link=wide?wave:chain;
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
 std::vector<Contact> found;std::vector<std::pair<int,int>> clashes;
 auto open=[&](int team,int j){const auto& b=seats[j];return b.present&&b.hp>0&&b.team!=team;};
 auto evading=[&](int j){return seats[j].dodge>tuning.roll-tuning.evade+tiny;};
 for(int i=0;i<int(seats.size());++i){
  if(!active_.size()||!active_[i]||barrier)continue;
  auto& a=seats[i];if(!a.id)continue;
  const auto& m=moves[a.id];const double k=charge(a.paid),wide=a.surge>0?1.25:a.tempo==2?1.15:1,radius=(m.radius+m.growth*k)*wide;
  // Weapon strings sweep everyone in front of them.
  const bool multiple=m.multiple||(fluid()&&!a.brain.on&&a.act!=technique)||a.surge>0;
  const int lift=a.rise+(a.surge>0);const double pop=a.pop>0?a.pop:a.surge>0&&a.rise?4.2:0;
  if(!multiple&&a.struck)continue;
  int nearest=-1;double least=INFINITY;
  for(int j=0;j<int(seats.size());++j){
   const auto& b=seats[j];
   if(j==i||!open(a.team,j)||a.struck>>j&1||a.occluded>>j&1||std::abs(b.y-(m.shape==ground?a.aimY-(a.target>=0?seats[a.target].lift:0):a.y))>tuning.body)continue;
   double d=0;
   auto inside=[&](Vec at){
    const Vec v=at-(m.shape==ground?a.aim:a.pos);d=v.length();
    return m.shape==arc?d<=reach(a)*wide+b.radius&&(d<1e-6||v.dot(a.face)>=d*m.dot):d<=radius+b.radius;
   };
   if(evading(j)){if(inside(b.left)&&grace(i,j,a.id,a.pos,a.y+.95))a.struck|=1u<<j;continue;}
   if(!inside(b.pos))continue;
   if(m.shape==arc&&a.brain.on&&deflect(i,j,a.pos)){
    a.struck=~0u;clashes.push_back({i,j});
    if(hits.size()<64)hits.push_back({j,i,0,b.id,0,0,++serial_,parry,0,(a.pos.x+b.pos.x)*.5,b.y+1.15,(a.pos.z+b.pos.z)*.5,b.pos.x,b.y+1,b.pos.z});
    break;
   }
   if(multiple){a.struck|=1u<<j;found.push_back({i,j,a.id,a.paid,a.nature,force(a),m.shape==ground?a.aim:a.pos,a.y+a.lift+.95,true,double(a.paid),0,lift,pop,a.push});}
   else if(d<least){least=d;nearest=j;}
  }
  if(nearest>=0){a.struck|=1u<<nearest;found.push_back({i,nearest,a.id,a.paid,a.nature,force(a),a.pos,a.y+a.lift+.95,true,double(a.paid),0,lift,pop,a.push});}
 }
 for(auto& q:shots){
  if(barrier){q.dead=true;continue;}
  if(q.dead)continue;
  const auto& m=moves[q.move];
  auto add=[&](int j,Vec from,double y){q.struck|=1u<<j;found.push_back({q.owner,j,q.move,q.paid,q.nature,q.power,from,y,false,double(q.paid),0,q.lift,q.pop,q.push});};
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
   if((v-q.dir*along).length()<=b.radius+q.radius&&y>=b.y+b.lift-.1&&y<=b.y+b.lift+1.85){if(!out)order.push_back({along,j});else if(grace(q.owner,j,q.move,q.origin,y))q.struck|=1u<<j;}
  }
  std::sort(order.begin(),order.end());
  if(!order.empty()&&seats[q.owner].brain.on&&deflect(q.owner,order[0].second,q.from)){
   // Struck back at whoever sent it.
   auto& b=seats[order[0].second];const Vec home=seats[q.owner].pos-b.pos;
   if(hits.size()<64)hits.push_back({order[0].second,q.owner,0,b.id,0,0,++serial_,reflect,0,q.pos.x,q.y,q.pos.z,b.pos.x,b.y+1,b.pos.z});
   q.pos=b.pos+b.face*.5;q.dir=home.length()>tiny?home.unit():q.dir*-1;q.rise=0;q.y=b.y+1.1;q.owner=order[0].second;q.team=b.team;q.speed=std::max(9.,q.speed*1.2);q.life=1.2;q.struck=0;q.power*=1.3;q.turned=true;q.lift=1;q.pop=3.6;q.push=.6;
   continue;
  }
  for(auto [along,j]:order){add(j,q.origin,q.fromY+q.rise*along);if(!m.multiple){q.dead=true;break;}}
  if(q.life<=0)q.dead=true;
 }
 // All contacts of a tick are read before any is applied: trades are fair.
 spread(found);
 for(auto& c:found)linger(c,damage(c));
 // A parried body is thrown open; only a great one merely stops.
 for(auto [i,j]:clashes){
  auto& a=seats[i];if(a.hp<=0||a.stage>=3)continue;
  a.hold=std::max(a.hold,.14);
  if(a.brain.wits.poise>2)continue;
  if(a.id)stop(a);
  const Vec v=a.pos-seats[j].pos;
  a.stage=2;a.age=0;a.thrown=1.2;a.away=v.length()>tiny?v.unit():a.face*-1;a.side=0;
  a.brain.combo=false;a.brain.plan=-1;a.brain.spent=true;a.brain.wait=std::max(a.brain.wait,1.3);
 }
 shots.erase(std::remove_if(shots.begin(),shots.end(),[](const Shot& q){return q.dead;}),shots.end());
 active_.assign(seats.size(),0);
}
void Arena::revive(int i,bool rising){
 auto& s=seats.at(i);
 s.id=s.remaining=s.paid=s.queued=0;s.t=0;s.released=false;s.struck=0;
 s.stage=0;s.age=s.stun=s.dodge=s.buffer=s.cool=s.hpDelay=s.damage=s.hold=s.momentum=s.momentumDelay=s.bind=s.free=s.flow=s.wear=s.linger=s.wantTime=s.gather=s.lift=s.climb=s.soar=s.answer=s.lull=s.surge=s.fall=s.loading=s.strain=s.calm=s.shield=s.jolt=s.stance=s.open=s.armour=s.press=0;s.blows=0;s.act=s.link=s.want=s.tempo=s.rise=s.juggle=s.rival=s.flung=0;s.fling={};s.focused=s.parried=s.timed=false;s.power_=s.rate=s.thrown=s.load=1;s.hp=s.hpMax;s.slide=s.input={};
 if(rising){s.stage=3;s.age=responses[4].duration;}
 auto& b=s.brain;b.slotted=b.spent=b.steering=b.combo=b.fled=false;b.riposte=b.backoff=0;b.readFoe=-1;b.drive={};b.stride.halt();b.wayTime=b.beat=b.turning=0;b.probe=0;b.plan=-1;b.flee=b.shaken=b.alert=b.waited=0;for(auto& p:b.patterns){p.used=false;p.ready=0;}b.wait=b.opening;b.mode=idle;
 shots.erase(std::remove_if(shots.begin(),shots.end(),[&](const Shot& q){return q.owner==i;}),shots.end());
}
namespace {
template<class V> void fields(V& f,Brain& b){
 f(b.on);f(b.slotted);f(b.spent);f(b.sees);f(b.steering);f(b.group);f(b.mode);f(b.order);f(b.probe);f(b.chosen);
 for(int* v:{&b.foe,&b.plan,&b.step,&b.judged,&b.judgedCast,&b.turn,&b.wits.poise,&b.wits.rank,&b.wits.size,&b.wits.nerve,&b.readFoe,&b.readCast})f(*v);
 f(b.combo);f(b.fled);f(b.wits.ordered);
 for(double* v:{&b.gap,&b.tell,&b.replan,&b.waited,&b.flee,&b.shaken,&b.alert,&b.wits.reaction,&b.wits.evade,&b.wits.threat,&b.wits.courage,&b.wits.regroup,&b.wits.kite,&b.wits.brace,&b.wits.guard,&b.wits.stance,&b.wits.riposte,&b.riposte,&b.backoff})f(*v);
 for(Vec* v:{&b.home,&b.homeFace,&b.drive,&b.asked})fields(f,*v);
 for(Vec* v:{&b.stride.vel,&b.stride.pull,&b.way})fields(f,*v);
 for(double* v:{&b.wayTime,&b.beat,&b.sway,&b.turning})f(*v);
 f(b.foot);
 for(double* v:{&b.standby,&b.keep,&b.strafe,&b.speed,&b.rest,&b.opening,&b.wait,&b.lease,&b.yaw,&b.heading,&b.probeTime})f(*v);
 f.list(b.patterns);
 for(auto& p:b.patterns){
  for(double* v:{&p.near,&p.far,&p.low,&p.high,&p.weight,&p.rest,&p.ready})f(*v);
  f(p.cost);f(p.once);f(p.used);f.list(p.steps);
  for(auto& q:p.steps){f(q.id);f(q.mp);f(q.nature);f(q.tell);f(q.gap);f(q.turn);}
 }
}
template<class V> void fields(V& f,Seat& s){
 for(int* v:{&s.act,&s.link,&s.want,&s.tempo,&s.rise,&s.juggle,&s.gatherMp,&s.remainingAll,&s.rival,&s.flung})f(*v);
 f(s.focused);f(s.parried);f(s.grounded);f(s.timed);
 for(double* v:{&s.linger,&s.wantTime,&s.power_,&s.rate,&s.pop,&s.push,&s.gather,&s.lift,&s.climb,&s.soar,&s.thrown,&s.answer,&s.lull,&s.surge,&s.fall,&s.strain,&s.calm,&s.shield,&s.jolt,&s.stance,&s.open,&s.armour,&s.press,&s.load,&s.loading})f(*v);f(s.blows);
 fields(f,s.fling);
 f(s.present);f(s.committed);f(s.released);f(s.graced);f(s.spread);f(s.casts);for(double* v:{&s.bind,&s.free,&s.flow,&s.wear,&s.worn})f(*v);f(s.hold);f(s.momentum);f(s.momentumDelay);
 for(int* v:{&s.team,&s.weapon,&s.basic,&s.cursor,&s.id,&s.remaining,&s.paid,&s.nature,&s.stage,&s.side,&s.hits,&s.releases,&s.queued,&s.target})f(*v);
 for(Vec* v:{&s.pos,&s.face,&s.input,&s.aim,&s.slide,&s.away,&s.left})fields(f,*v);
 for(double* v:{&s.y,&s.aimY,&s.radius,&s.spDelay,&s.hp,&s.mp,&s.sp,&s.t,&s.delay,&s.dodge,&s.buffer,&s.cool,&s.age,&s.damage,&s.stun,&s.hpDelay,
  &s.hpMax,&s.mpMax,&s.spMax,&s.mpRate,&s.mpWait,&s.spRate,&s.spWait,&s.hpRate,&s.hpWait,&s.power,&s.reach})f(*v);
 f(s.struck);f(s.occluded);
 f.list(s.slots);for(auto& q:s.slots){f(q.id);f(q.mp);f(q.count);f(q.nature);f(q.tempo);f(q.focused);}
 fields(f,s.brain);
}
template<class V> void fields(V& f,Shot& q){
 for(int* v:{&q.owner,&q.team,&q.move,&q.paid,&q.nature})f(*v);
 f(q.area);f(q.dead);f(q.spread);f(q.turned);f(q.lift);f(q.pop);f(q.push);for(Vec* v:{&q.from,&q.pos,&q.dir,&q.origin})fields(f,*v);
 for(double* v:{&q.y,&q.fromY,&q.rise,&q.speed,&q.life,&q.radius,&q.delay,&q.power})f(*v);
 f(q.struck);
}
template<class V> void fields(V& f,Group& g){
 for(double* v:{&g.x0,&g.z0,&g.x1,&g.z1,&g.outside,&g.wait,&g.leash})f(*v);
 f(g.limit);f(g.next);f(g.on);f(g.engaged);f(g.war);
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
  if(!move(s.id)||!move(s.basic)||s.stage<0||s.stage>4||s.target<-1||s.target>=count||s.hpMax<=0||s.hp<0||s.hp>s.hpMax||s.radius<=0||s.momentum<0||s.momentum>100||s.act<0||s.act>5||s.want<0||s.want>5||s.link<0||s.link>15||s.lift<0||s.lift>8||!(s.rate>0)||s.strain<0||s.brain.wits.size<small||s.brain.wits.size>huge||!(s.brain.wits.brace>=0)||s.brain.wits.brace>1||
     s.cursor<0||(s.cursor&&s.cursor>=int(s.slots.size())))return false;
  for(const auto& q:s.slots)if(!q.id||!move(q.id)||q.count<1||q.mp<0||q.tempo<0||q.tempo>2)return false;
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

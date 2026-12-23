#include "game/action/front.hpp"
#include "game/action/pack.hpp"
#include <algorithm>
namespace sb::action {
namespace {
constexpr double reachOut=9; // metres over which companions count
double wrap(double a){return std::atan2(std::sin(a),std::cos(a));}
double heading(Vec v){return std::atan2(v.x,v.z);}
Vec facing(double yaw){return {std::sin(yaw),std::cos(yaw)};}
double ease(double x){x=std::clamp(x,0.,1.);return x*x*(3-2*x);}
double far(const Fighter& f){double most=0;for(const auto& k:f.kit)most=std::max(most,k.far);return most;}
}
double Front::roll(){dice_^=dice_<<13;dice_^=dice_>>17;dice_^=dice_<<5;return dice_/4294967296.;}
void Front::open(std::uint32_t seed,Vec centre,Vec axis){
 fighters.clear();blows.clear();clock=survey_=still_=0;over=-1;centre_=centre;axis_=axis.unit();
 dice_=(seed*2654435761u)^2463534242u;if(!dice_)dice_=1;
}
double Front::might(const Fighter& f)const{
 return f.hp<=0?0:std::sqrt(f.hp*f.power)*(1+.12*f.grade)*(f.post==Post::flee?.2:1);
}
double Front::standing(int side)const{
 double now=0,all=0;
 for(const auto& f:fighters)if(f.side==side&&!f.outside){all+=std::sqrt(f.hpMax*f.power)*(1+.12*f.grade);if(standing_(f))now+=might(f);}
 return all>0?now/all:0;
}
// The whole of it: strength, companions, height, footing, weapon, and a swing
// of fortune that is different for each pair and drifts with time.
double Front::advantage(int i,int j)const{
 const auto &a=fighters[i],&b=fighters[j];
 const double self=std::log(std::max(1.,might(a))/std::max(1.,might(b)));
 const double height=std::clamp((a.y-b.y)/1.4,-1.,1.);
 const double uphill=ground.covers(a.pos)?std::clamp(ground.grade(a.pos,b.pos-a.pos),-.6,.6):0;
 // Reach helps while there is room; pressed close, the quicker weapon does.
 const double gap=(b.pos-a.pos).length(),longer=std::clamp((far(a)-far(b))/3,-1.,1.);
 const double weapon=gap>2.2?longer:-.4*longer;
 const double fortune=std::sin(clock*.43+i*2.399+j*.71)*std::sin(clock*.17+i*.37-j*1.93);
 return 1.05*self+.7*(a.edge-b.edge)*.5+.75*height-.4*uphill+.45*weapon+.55*fortune;
}
void Front::survey(){
 const int n=int(fighters.size());crowd_.assign(n,0);
 for(const auto& f:fighters)if(f.foe>=0&&standing_(f))++crowd_[f.foe];
 double left[2]{standing(0),standing(1)};
 for(auto& f:fighters){
  if(f.hp<=0||f.post==Post::gone)continue;
  double ours=0,theirs=0;
  for(const auto& o:fighters){
   if(!standing_(o))continue;
   const double d=(o.pos-f.pos).length();if(d>reachOut*2.6)continue;
   (o.side==f.side?ours:theirs)+=might(o)*std::exp(-d*d/(2*reachOut*reachOut));
  }
  f.edge=std::log((ours+12)/(theirs+12));
  if(f.outside||f.post==Post::away||f.post==Post::flee)continue;
  // Dread grows where the line gives way, and with each of one's own who falls.
  const double hurt=1-f.hp/f.hpMax,lost=1-left[f.side&1];
  const double push=-.4*f.edge+.7*lost+.3*hurt-.74-.22*f.grade-f.courage;
  f.dread=std::clamp(f.dread+.5*push,0.,2.);
  if(f.dread>=1||(left[f.side&1]<.17&&left[1-(f.side&1)]>.3&&f.grade<3)){f.post=Post::flee;f.quiet=0;f.wayTime=0;f.foe=-1;f.id=0;f.beat=0;}
 }
 // Two remnants that cannot reach each other do not stand there for ever.
 // Nor does an even one go on into the night.
 if(over<0&&(still_>18||clock>150)){const int s=standing(0)<standing(1)?0:1;for(auto& f:fighters)if(f.side==s&&standing_(f)&&!f.outside&&f.post!=Post::away){f.post=Post::flee;f.quiet=0;f.wayTime=0;f.foe=-1;f.id=0;}still_=0;}
 if(over<0)for(int s=0;s<2;++s){
  bool any=false,other=false;
  for(const auto& f:fighters)if(standing_(f)&&!f.outside)(f.side==s?any:other)=true;
  if(!any&&other)over=1-s;
 }
}
void Front::choose(int i){
 auto& f=fighters[i];f.think=.5+.4*roll();
 int best=-1;double least=INFINITY;
 for(int j=0;j<int(fighters.size());++j){
  const auto& o=fighters[j];if(o.side==f.side||o.hp<=0||o.post==Post::gone||o.post==Post::flee)continue;
  double d=(o.pos-f.pos).length();
  // Whoever fights in the arena is dealt with there; from here it can only be
  // surrounded. Nobody waits beside it while somebody else is free.
  if(o.outside||o.post==Post::away)d+=40;
  const int on=crowd_[j]-(f.foe==j);
  // Straight ahead before across, and somebody free before somebody pressed.
  d+=std::abs((o.pos-f.pos).dot({axis_.z,-axis_.x}))*.5+(on>1?7+on:on*2.6);if(f.foe==j)d-=2.2;if(o.stage>=3)d+=1.5;if(f.shun==j)d+=25;
  if(d<least){least=d;best=j;}
 }
 if(best!=f.foe){if(f.foe>=0&&f.foe<int(crowd_.size()))--crowd_[f.foe];if(best>=0)++crowd_[best];f.foe=best;f.wait=std::max(f.wait,.25+.5*roll());}
 f.odds=best>=0?advantage(i,best):0;
}
// Where the feet go. The field's surveyed ground is all it looks at.
void Front::move(int i){
 auto& f=fighters[i];const double dt=tuning->dt;
 Vec want;double look=f.yaw,quick=1;
 if(f.post==Post::rest){look=f.yaw;}
 else if(f.post==Post::flee){
  Vec out=f.home-centre_;out=(out.length()>.1?out.unit():axis_)*44+centre_-f.pos;
  // Round what is in the way like anybody else, and after a while just away.
  f.quiet+=dt;f.wayTime-=dt;if(f.wayTime<=0||(f.way-f.pos).length()<.4){const Vec to=ground.inside(f.pos+out.unit()*11);if(!ground.route(f.pos,to,f.build.size>=large?1.1:1.5,f.way))f.way=to;f.wayTime=.6+.03*(i%9);}
  if((f.way-f.pos).length()>.1)out=f.way-f.pos;
  want=out.unit()*(f.speed*1.9);look=heading(want);quick=1.1;
  // Out of the fight at the edge of the known ground, never beyond it.
  if(f.quiet>9||(f.pos-centre_).length()>38||!ground.covers(f.pos+want.unit()*1.5))f.post=Post::gone;
 }else if(f.foe>=0){
  const auto& o=fighters[f.foe];const Vec v=o.pos-f.pos;const double d=v.length();
  // With enough on that one already, stand off as the second line and wait.
  const bool aside=o.outside||o.post==Post::away,spare=(aside||crowd_[f.foe]>2)&&far(f)<3&&(aside||d>2.2);
  const double hold=spare?4.6+.5*(i%3):std::max(f.radius+o.radius+.35,far(f)*(f.kit.empty()?1:f.kit[0].far>3?.8:.84));
  // Two lines first walk towards each other; whoever is close enough runs in.
  const bool charge=d<13||f.beat<0;
  look=d>.05?heading(v):f.yaw;
  if(d>hold+.3){
   const double run=charge?1+1.05*ease((d-hold-.8)/3):.82;
   Vec to=o.pos-v*(hold*.95/std::max(d,.01));
   if(!charge)to=f.pos+axis_*(f.side?-6:6); // keeps its place in the line
   if(ground.covers(f.pos)&&(to-f.pos).length()>.8){
    f.wayTime-=dt;
    if(f.wayTime<=0||(f.way-f.pos).length()<.4){if(!ground.covers(to)||!ground.route(f.pos,to,f.build.size>=large?1.1:1.5,f.way)){f.way=to;f.shun=f.foe;f.think=0;}f.wayTime=.5+.03*(i%9);}
    if((f.way-f.pos).length()>.1)to=f.way;
   }
   const Vec go=to-f.pos;want=go.unit()*std::min(f.speed*run*std::clamp(1-.6*ground.grade(f.pos,go),.5,1.12),std::sqrt(9*std::max(.05,(d-hold))));
  }else{
   // In reach: the same footwork as in the arena, without anybody choosing it.
   if((f.beat-=dt)<=0){const double x=roll();f.foot=x<.45?0:x<.8?1:2;f.beat=.35+.8*roll();f.sway=roll()<.5?-1:1;}
   const Vec ahead=d>.05?v*(1/d):f.face,side{ahead.z,-ahead.x};
   want=ahead*std::clamp((d-hold*.97)*1.6,-.8,.5)+side*(f.foot==0?.12*f.sway:f.foot==1?.55*f.sway:.25*f.sway)+(f.foot==2?ahead*-.45:Vec{});
  }
 }
 // Room for one another.
 for(int k=0;k<int(fighters.size());++k){
  const auto& o=fighters[k];if(k==i||o.hp<=0||o.post==Post::gone||o.stage>=3)continue;
  const Vec gap=f.pos-o.pos;const double room=f.radius+o.radius+(o.side==f.side?1.15:k==f.foe||o.foe==i?.2:.75),d=gap.length();
  if(d<room)want=want+(d>1e-6?gap*(1/d):Vec{f.face.z,-f.face.x})*((room-d)*3);
 }
 f.stride.glide(want,.95*quick,dt);
 const double brisk=12-3*std::max(0,f.build.size-1);
 f.turning+=(brisk*brisk*wrap(look-f.yaw)-1.85*brisk*f.turning)*dt;f.turning=std::clamp(f.turning,-7.5,7.5);
 f.yaw=wrap(f.yaw+f.turning*dt);f.face=facing(f.yaw);
}
void Front::begin(int i){
 auto& f=fighters[i];const auto& o=fighters[f.foe];const double d=(o.pos-f.pos).length();
 double sum=0;for(const auto& k:f.kit)sum+=d<=k.far+.25&&d>=k.near-.2?k.weight:0;
 if(sum<=0)return;
 double x=roll()*sum;int id=0;
 for(const auto& k:f.kit)if(d<=k.far+.25&&d>=k.near-.2){id=k.move;if((x-=k.weight)<0)break;}
 f.odds=advantage(i,f.foe);
 f.id=id;f.t=0;f.released=false;f.flight=0;f.tell=1.1+.2*roll();
 // The outcome is known when the swing starts; both only have to play it.
 const bool open=o.stage>0||o.id;
 const double chance=std::clamp(1/(1+std::exp(-(1.15*f.odds+.25)))+(open?.22:0)-(open?0:.25*o.evade),.08,.95),y=roll();
 f.verdict=y<chance?1:(*moves)[id].speed>0||roll()<.55?0:2;
 // Most blows are measured; now and then one is thrown with everything.
 f.blow=f.power*(.94+.12*roll())*(roll()<.17?2.1:.8)*((*moves)[id].spend>0?1.7:1);
}
// What the strike does, by the arena's own rules of health and build.
void Front::land(int i){
 auto& f=fighters[i];auto& o=fighters[f.foe];const auto& m=(*moves)[f.id];
 if(o.hp<=0||o.post==Post::away||o.post==Post::gone||f.verdict==0)return;
 const Vec v=o.pos-f.pos;if(v.length()>std::max(m.range,far(f))+1.4)return;
 const Vec away=v.length()>1e-6?v.unit():f.face;
 if(f.verdict==2){
  // Thrown back: the attacker stands open.
  if(blows.size()<64)blows.push_back({f.foe,i,0,f.id,0,(f.pos.x+o.pos.x)*.5,o.y+1.15,(f.pos.z+o.pos.z)*.5});
  f.id=0;f.stage=2;f.age=0;f.away=away*-1;f.wait=1+.6*roll();f.hold=.1;o.hold=.06;o.wait=std::min(o.wait,.12);
  return;
 }
 int stage=classify(o.hpMax,o.hp,f.blow);if(!stage)return;
 bool broke=false,full=true;
 if(stage<4&&o.stage<3){o.calm=tuning->respite;stage=withstand(stage,f.blow/o.hpMax,o.build,o.strain,broke,full);}
 const double share=std::clamp(f.blow/o.hpMax,0.,1.);
 o.hp=std::max(0.,o.hp-f.blow);++f.hits;f.hold=.05;o.hold=.06;
 if(blows.size()<64)blows.push_back({i,f.foe,stage,f.id,f.blow,o.pos.x-away.x*o.radius,o.y+o.lift+1.1,o.pos.z-away.z*o.radius});
 if(!(stage>o.stage||broke)||(stage<4&&!broke&&stage<=o.poise))return;
 o.id=0;o.stage=stage;o.age=0;o.away=away;o.wait=std::max(o.wait,.35+.4*roll());o.stride.halt();
 const double front=-away.dot(o.face),across=-(away.x*o.face.z-away.z*o.face.x);
 o.side_=std::abs(front)>=std::abs(across)?(front>=0?0:1):(across>=0?2:3);
 if(stage>=3){
  o.age=.04;++o.flung;o.strain=0;
  if(o.build.size>=large){o.fling=away*1.6;o.climb=0;}
  else if(m.blast==2||o.build.size==small){const double k=o.build.size==small?1.25:1;o.fling=away*((3.2+2.2*share)*k);o.climb=(2.4+1.4*share)*k;o.lift=std::max(o.lift,.02);}
  else{o.fling=away*(2.3+1.6*share);o.climb=0;}
 }
}
void Front::exchange(int i){
 auto& f=fighters[i];const double dt=tuning->dt;const auto& m=(*moves)[f.id];
 auto& o=fighters[f.foe<0?i:f.foe];const double before=f.t;
 f.t+=dt*(before<m.release?windup(m.release,before,f.tell):1);
 // Steps in with the blow, but not through the other one.
 if(f.foe>=0){
  const Vec v=o.pos-f.pos;const double room=v.length()-f.radius-o.radius-.25;
  const double gain=std::min(std::max(0.,room),std::max(0.,m.travel*(m.progress(f.t)-m.progress(before))));
  f.pos=f.pos+f.face*gain;
  // Reads the blow a moment early: slips aside just as it arrives.
  if(!f.released&&f.verdict==0&&f.t>=m.release-.13&&o.dodge<=0&&o.hp>0&&!o.stage&&!o.id&&o.post!=Post::away){o.dodge=tuning->roll*.8;const Vec a=v.unit();o.slip=(Vec{a.z,-a.x}*(o.sway<0?-1:1)+a*.45).unit();}
 }
 f.stride.glide({},.8,dt);f.pos=f.pos+f.stride.vel*dt;
 if(!f.released&&f.t>=m.release){
  f.released=true;
  const double way=f.foe>=0?(o.pos-f.pos).length():0;
  f.flight=m.speed>0?way/std::max(4.,m.speed+m.speedInverse):m.delay;
  if(f.flight<=dt&&f.foe>=0){f.flight=0;land(i);}
 }else if(f.flight>0&&(f.flight-=dt)<=0){f.flight=0;if(f.foe>=0)land(i);}
 if(f.id&&f.t>=m.duration){f.id=0;f.wait=m.spend+(.9+1.5*roll())*std::exp(-.3*std::clamp(f.odds,-1.5,1.5));}
}
// Reactions, flight and the ground under a body: the arena's own numbers.
void Front::body(int i){
 auto& f=fighters[i];const double dt=tuning->dt;
 if(f.calm>0)f.calm-=dt;else if(f.strain>0)f.strain=std::max(0.,f.strain-tuning->composure*dt);
 if(f.lift>0||f.climb>0){f.climb-=tuning->gravity*dt;f.lift=std::max(0.,f.lift+f.climb*dt);if(f.lift<=0){f.lift=f.climb=0;f.age=std::max(f.age,.55);}}
 const double speed=f.fling.length();
 if(speed>0){f.pos=f.pos+f.fling*dt;const double left=f.lift>0?speed*(1-.25*dt):speed-tuning->skid*dt;f.fling=left>.05&&f.stage>=3?f.fling*(left/speed):Vec{};}
 if(!f.stage)return;
 const auto& r=responses[f.stage];
 if(r.shove&&f.stage<3)f.pos=f.pos+f.away*(r.shove*(ease((f.age+dt)/r.time)-ease(f.age/r.time)));
 if(f.lift>0||f.climb>0)f.age=std::min(f.age+dt,.36);
 else if(f.hp<=0)f.age=std::min(f.age+dt,r.duration);
 else{f.age+=dt;if(f.age>=r.duration){f.stage=0;f.fling={};f.yaw=heading(f.face);}}
}
void Front::step(){
 const double dt=tuning->dt;clock+=dt;still_+=dt;
 for(const auto& f:fighters)if(f.hp>0&&!f.outside&&(f.stage||f.id)){still_=0;break;}
 if((survey_-=dt)<=0||crowd_.size()!=fighters.size()){survey_=.5;survey();}
 for(int i=0;i<int(fighters.size());++i){
  auto& f=fighters[i];if(f.outside||f.post==Post::away||f.post==Post::gone)continue;
  const Vec from=f.pos;
  if(f.hold>0){f.hold=std::max(0.,f.hold-dt);continue;}
  if(f.hp<=0||f.stage){body(i);if(f.hp<=0)f.quiet+=dt;}
  else if(f.dodge>0){
   const double was=f.dodge,all=tuning->roll*.8;f.dodge=std::max(0.,f.dodge-dt);
   f.pos=f.pos+f.slip*(tuning->distance*.55*(was*was-f.dodge*f.dodge)/(all*all));if(!f.dodge)f.wait=std::min(f.wait,.2);
  }else{
   body(i);
   if(over>=0&&f.side==over&&f.post!=Post::rest){f.post=Post::rest;f.foe=-1;}
   if(f.post==Post::march||f.post==Post::face){if((f.think-=dt)<=0||f.foe<0||fighters[f.foe].hp<=0||!standing_(fighters[f.foe]))if(!f.id)choose(i);}
   if(f.id)exchange(i);
   else{
    move(i);f.pos=f.pos+f.stride.vel*dt;f.wait=std::max(0.,f.wait-dt);
    if(f.foe>=0&&f.post!=Post::flee&&f.post!=Post::rest){
     const auto& o=fighters[f.foe];const Vec v=o.pos-f.pos;const double d=v.length();
     f.post=d<4?Post::face:Post::march;
     int busy=0;for(const auto& k:fighters)busy+=k.foe==f.foe&&k.side==f.side&&k.id&&!k.released;
     if(f.wait<=0&&d<=far(f)+.2&&o.stage<3&&o.post!=Post::away&&!o.outside&&busy<2&&std::abs(o.y-f.y)<1.3&&std::abs(wrap(heading(v)-f.yaw))<.3)begin(i);
    }
   }
  }
  // Closed ground, a cliff and the edge of what is known stop a body or let it
  // slide along; a drop is taken, a ledge only as high as it can pull up.
  if(!ground.covers(from))f.pos=ground.inside(f.pos);
  else{
   const double manage=f.stage||f.lift>0?.3:f.build.size>=huge?.3:f.build.size>=large?1.1:1.5;
   if(!ground.passes(from,f.pos,manage)){
    const Vec x{f.pos.x,from.z},z{from.x,f.pos.z};
    if(ground.passes(from,x,manage))f.pos=x;else if(ground.passes(from,z,manage))f.pos=z;else f.pos=from;
    f.fling=f.fling*.5;f.wayTime=0;
   }
  }
  const double floor=ground.height(f.pos),rise=floor-f.y;
  f.y+=rise*(1-std::exp(-(std::abs(rise)>.45?9:22)*dt));
 }
}
std::vector<int> Front::stirred(int self,double near,double range)const{
 std::vector<std::pair<double,int>> found;const auto& p=fighters.at(self);
 auto take=[&](int i,double score){for(auto& q:found)if(q.second==i){q.first=std::min(q.first,score);return;}found.push_back({score,i});};
 for(int i=0;i<int(fighters.size());++i){
  const auto& f=fighters[i];if(i==self||f.outside||f.hp<=0||f.post==Post::gone)continue;
  const Vec v=f.pos-p.pos;const double d=v.length();
  // One's own only while there is somebody to fight: the battle leads the rest on.
  if(f.side==p.side){bool met=false;for(const auto& o:fighters)met|=o.side!=f.side&&!o.outside&&o.hp>0&&o.post!=Post::gone&&o.post!=Post::flee&&(o.pos-f.pos).length()<7;if(!met)continue;}
  // Close by, or in the line of a far weapon.
  if(d<near)take(i,d);
  else if(f.side!=p.side&&d<range&&v.dot(p.face)>.9*d)take(i,near+d);
 }
 // Whoever an awake body is fighting has to be awake as well, as long as the
 // player is anywhere near: beyond that the battle goes on by itself.
 for(int i=0;i<int(fighters.size());++i){
  const auto& f=fighters[i];if(f.post!=Post::away||f.outside||f.hp<=0||(f.pos-p.pos).length()>near+2)continue;
  int one=-1;double least=4.5;
  for(int j=0;j<int(fighters.size());++j){const auto& o=fighters[j];if(o.side==f.side||o.outside||o.hp<=0||o.post==Post::gone||o.post==Post::flee)continue;const double d=(o.pos-f.pos).length();if(d<least){least=d;one=j;}}
  if(one>=0)take(one,near+least*.5+(fighters[one].pos-p.pos).length()*.3);
 }
 std::sort(found.begin(),found.end());std::vector<int> out;for(auto& q:found)out.push_back(q.second);return out;
}
namespace {
template<class V> void fields(V& f,Fighter& s){
 for(int* v:{&s.shun,&s.side,&s.grade,&s.build.size,&s.foe,&s.id,&s.verdict,&s.stage,&s.side_,&s.flung,&s.foot,&s.hits})f(*v);
 int post=int(s.post);f(post);s.post=Post(std::clamp(post,0,5));f(s.outside);f(s.released);
 for(Vec* v:{&s.pos,&s.face,&s.home,&s.stride.vel,&s.stride.pull,&s.away,&s.fling,&s.slip,&s.way})sb::action::fields(f,*v);
 for(double* v:{&s.power,&s.speed,&s.radius,&s.poise,&s.evade,&s.courage,&s.build.brace,&s.y,&s.yaw,&s.turning,&s.hp,&s.hpMax,&s.t,&s.tell,&s.blow,&s.flight,&s.age,&s.lift,&s.climb,&s.strain,&s.calm,&s.hold,&s.dodge,&s.wait,&s.think,&s.beat,&s.sway,&s.edge,&s.odds,&s.dread,&s.quiet,&s.wayTime})f(*v);
 f.list(s.kit);for(auto& k:s.kit){f(k.move);f(k.weight);f(k.near);f(k.far);}
}
}
template<class V> void Front::visit(V& f){
 f(dice_);f(clock);f(survey_);f(still_);f(over);sb::action::fields(f,centre_);sb::action::fields(f,axis_);
 f.list(crowd_);for(auto& n:crowd_)f(n);
 f.list(fighters);for(auto& s:fighters)fields(f,s);
}
std::vector<double> Front::save(){Writer w;visit(w);return std::move(w.out);}
bool Front::load(const std::vector<double>& data){
 Front next=*this;next.blows.clear();Reader r{data};r.most=512;next.visit(r);
 if(!r.good||r.at!=data.size()||!next.dice_)return false;
 const int n=int(next.fighters.size()),m=int(moves->size());
 for(const auto& f:next.fighters){
  if(f.shun<-1||f.shun>=n||f.foe<-1||f.foe>=n||f.id<0||f.id>=m||f.stage<0||f.stage>4||!(f.hpMax>0)||f.hp<0||f.hp>f.hpMax||f.side<0||f.side>1||f.build.size<0||f.build.size>3)return false;
  for(const auto& k:f.kit)if(k.move<=0||k.move>=m)return false;
 }
 *this=std::move(next);return true;
}
}

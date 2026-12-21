// Two symmetric human seats. No renderer, asset names, AI or encounter dependencies.
#include <algorithm>
#include <array>
#include <cmath>
#include <vector>
#include <emscripten/emscripten.h>
using namespace std;
#define API extern "C" EMSCRIPTEN_KEEPALIVE
namespace {
enum Shape { Arc, Ray, Ground, Radial };
struct Move {
 int weapon,shape,lo,hi,limit;
 double power,sp,reach,range,radius,growth,dot,duration,release,end,recovery,travel;
 vector<double> curve;
 double progress(double t)const{
  if(curve.empty())return 0;
  double index=min(t/dtStep,double(curve.size()-1));
  size_t i=size_t(index);
  return curve[i]+(curve[min(i+1,curve.size()-1)]-curve[i])*(index-i);
 }
 double dtStep=1;
};
struct Slot {int id,mp,count,nature;};
struct Vec {
 double x=0,z=0;
 Vec operator+(Vec b)const{return {x+b.x,z+b.z};}
 Vec operator-(Vec b)const{return {x-b.x,z-b.z};}
 Vec operator*(double k)const{return {x*k,z*k};}
 double dot(Vec b)const{return x*b.x+z*b.z;}
 double length()const{return hypot(x,z);}
 Vec unit()const{return length()?*this*(1/length()):Vec{};}
};
struct Seat {
 Vec pos,face,input,aim,slide,away;
 vector<Slot> slots;
 int weapon=0,basic=0,cursor=0,id=0,remaining=0,paid=0,nature=0,stage=0,side=0,hits=0,releases=0,queued=0;
 bool committed=false,released=false,connected=false;
 double spDelay=0,hp=0,mp=0,sp=0,t=0,delay=0,dodge=0,buffer=0,cool=0,age=0,damage=0,stun=0;
};
array<Seat,2> seats;
vector<Move> moves(1);
vector<Slot> draft;
struct Reaction {double duration,lock,shove,time;};
array<Reaction,5> reaction;
double dt,magnet,nearby,meleeCos,rangedCos,rangedRange,roll,evade,distanceCost,dodgeSP,bufferTime,cooldown,walk;
double intellect,recovery,maximum,capacity,hpMax,spMax;
int mastery;
bool blocked=false;
void stop(Seat& s){
 if(s.paid){
  s.mp=min(maximum,s.mp+s.paid*(s.remaining-int(s.released)));
  s.delay=1.2;
 }
 s.id=s.remaining=s.paid=s.queued=0;s.t=0;s.released=s.connected=false;
}
bool locked(const Seat& s){return s.hp<=0||s.stun>0||(s.stage&&s.age<reaction[s.stage].lock);}
void aim(Seat& s,const Seat& b){
 const auto& m=moves[s.id];
 Vec delta=b.pos-s.pos;
 double d=delta.length();
 bool melee=m.shape==Arc;
 if(s.input.length())s.face=s.input;
 double range=melee?m.reach+magnet:rangedRange;
 if(!blocked&&d>0&&d<=range&&(d<=nearby||delta.unit().dot(s.face)>=(melee?meleeCos:rangedCos))){
  s.face=delta.unit();
  if(melee&&d-m.reach*.78>.05)s.slide=s.face*max(0.,min(magnet,d-m.reach*.78)-max(0.,m.travel));
 }else s.slide={};
 s.aim=s.pos+s.face*min(d,m.range);
}
int start(Seat& s,const Seat& b,bool paid){
 if(locked(s)||s.dodge>0)return 1;
 if(s.id){
  if(!s.queued&&s.remaining==1&&s.t>=moves[s.id].recovery&&s.released){s.queued=paid?2:1;return 6;}
  return 2;
 }
 if(paid&&s.slots.empty())return 3;
 Slot v=paid?s.slots[s.cursor]:Slot{s.basic,0,1,0};
 if(!v.id)return 3;
 auto& m=moves[v.id];
 if(m.weapon&&m.weapon!=s.weapon)return 3;
 if(s.mp+1e-9<v.mp*v.count)return 4;
 if(s.sp+1e-9<m.sp*v.count)return 5;
 s.spDelay=.8;s.mp=max(0.,s.mp-v.mp*v.count);s.sp=max(0.,s.sp-m.sp*v.count);
 s.committed=false;s.id=v.id;s.remaining=v.count;s.paid=v.mp;s.nature=v.nature;
 s.t=0;s.released=s.connected=false;s.slide={};aim(s,b);return 0;
}
void beginDodge(Seat& s){
 s.spDelay=.8;s.dodge=roll;s.sp-=dodgeSP;s.buffer=0;s.cool=roll+cooldown;s.queued=0;
 s.slide=s.input.length()?s.input:s.face;
}
double ease(double x){x=clamp(x,0.,1.);return x*x*(3-2*x);}
bool advance(Seat& s,const Seat& other){
 auto decay=[](double& v){v=max(0.,v-dt);if(v<1e-9)v=0;};
 decay(s.spDelay);decay(s.cool);decay(s.stun);
 if(s.stage){
  auto r=reaction[s.stage];
  if(r.shove)s.pos=s.pos+s.away*(r.shove*(ease((s.age+dt)/r.time)-ease(s.age/r.time)));
  if(s.hp<=0){s.age=min(s.age+dt,r.duration);return false;}
  s.age+=dt;if(s.age>=r.duration)s.stage=0;
 }
 if(!s.paid){
  if(s.delay>0)decay(s.delay);
  else s.mp=min(maximum,s.mp+dt*5*(.5+recovery/20));
 }
 if(s.buffer>0&&!s.id&&!locked(s)&&!s.cool&&s.sp>=dodgeSP)beginDodge(s);
 decay(s.buffer);
 if(s.dodge>0){
  double before=s.dodge;decay(s.dodge);
  s.pos=s.pos+s.slide*(distanceCost*(before*before-s.dodge*s.dodge)/(roll*roll));
  return false;
 }
 if(!s.id){
  if(!s.spDelay)s.sp=min(spMax,s.sp+dt*25);
  if(!locked(s)&&s.input.length()){s.face=s.input;s.pos=s.pos+s.input*(walk*dt);}
  return false;
 }
 auto& m=moves[s.id];
 double before=s.t;
 bool tail=before>=m.recovery;
 s.t+=dt*(tail?(s.remaining==1&&(s.buffer>0||s.input.length())?3.5:1.25):1);
 auto progress=[&](double t){return min(1.,t/m.release);};
 if(!blocked)s.pos=s.pos+s.slide*(progress(s.t)-progress(before))+s.face*(m.travel*(m.progress(s.t)-m.progress(before)));
 if(!s.released&&s.t+1e-9>=m.release){
  s.released=true;++s.releases;
  if(s.paid&&!s.committed){s.cursor=(s.cursor+1)%s.slots.size();s.committed=true;}
 }
 if(s.t+1e-9>=m.duration){
  if(--s.remaining){
   s.t=0;s.connected=s.released=false;s.slide={};aim(s,other);
  }else{
   int q=s.queued;s.released=false;stop(s);
   if(q&&!s.buffer)start(s,other,q==2);
  }
  return false;
 }
 return s.released&&!s.connected&&s.t<m.end;
}
bool contact(const Seat& a,const Seat& b){
 if(blocked||b.hp<=0||b.dodge>roll-evade+1e-9)return false;
 const auto& m=moves[a.id];Vec v=b.pos-a.pos;
 double d=v.length(),along=v.dot(a.face);
 double radius=m.radius+m.growth*min(3.,.5+a.paid/25.);
 switch(m.shape){
 case Arc:return d<=m.reach&&(!d||along>=d*m.dot);
 case Ray:return along>=0&&along<=m.range&&abs(v.x*a.face.z-v.z*a.face.x)<=radius;
 case Ground:return (b.pos-a.aim).length()<=radius;
 case Radial:return d<=radius;
 }
 return false;
}
}
API int classify(double maxHP,double hp,double damage){
 if(hp<=0||damage<=0)return 0;
 if(damage>=hp)return 4;
 double q=damage/((maxHP+hp)/2);
 return q>=.35?3:q>=.15?2:1;
}
API void controls(double tick,double glide,double close,double melee,double ranged,double range,double duration,double inv,double distance,double cost,double buffer,double cd,double speed){
 dt=tick;magnet=glide;nearby=close;meleeCos=melee;rangedCos=ranged;rangedRange=range;
 roll=duration;evade=inv;distanceCost=distance;dodgeSP=cost;bufferTime=buffer;cooldown=cd;walk=speed;
}
API void response(int i,double duration,double lock,double shove,double time){reaction.at(i)={duration,lock,shove,time};}
API int define(int weapon,int shape,int lo,int hi,int limit,double power,double sp,double reach,double range,double radius,double growth,double dot,double duration,double release,double end,double tail,double travel){
 moves.push_back({weapon,shape,lo,hi,limit,power,sp,reach,range,radius,growth,dot,duration,release,end,tail,travel});
 return moves.size()-1;
}
API void rootSample(int id,double progress){
 auto& m=moves.at(id);m.curve.push_back(progress);m.dtStep=dt;
}
API void stamina(int i,double value){seats.at(i).sp=clamp(value,0.,spMax);}
API void anchor(int i,double x,double z,double fx,double fz){
 auto& s=seats.at(i);s.pos={x,z};
 if(!s.id&&!locked(s)&&hypot(fx,fz)>0)s.face=Vec{fx,fz}.unit();
}
API void reset(double I,double R,int control,double health,double stamina,double separation){
 intellect=I;recovery=R;mastery=control;maximum=50+5*I;capacity=floor(40+2*I);hpMax=health;spMax=stamina;
 seats={};blocked=false;draft.clear();
 for(int i:{0,1}){auto& s=seats[i];s.pos={0,(i?1:-1)*separation/2};s.face={0,i?-1.:1.};s.hp=health;s.mp=maximum;s.sp=stamina;}
}
API void clearSlots(){draft.clear();}
API int slot(int id,int mp,int count,int nature){
 if(id<=0||id>=int(moves.size()))return 0;
 auto& m=moves[id];
 if(mp<m.lo||mp>m.hi||mp<=0||count<1||count>min(m.limit,1+mastery)||nature<0)return 0;
 draft.push_back({id,mp,count,nature});return 1;
}
API int unarmed(int i,int basic){
 auto& s=seats.at(i);
 if(s.id||s.dodge||locked(s)||basic<=0||basic>=int(moves.size()))return 0;
 s.weapon=0;s.basic=basic;s.slots.clear();s.cursor=0;return 1;
}
API int equip(int i,int weapon,int basic){
 auto& s=seats.at(i);
 if(s.id||s.dodge||locked(s)||basic<=0||basic>=int(moves.size())||moves[basic].weapon!=weapon||draft.empty())return 0;
 int sum=0;
 for(auto v:draft){
  if((moves[v.id].weapon&&moves[v.id].weapon!=weapon)||v.mp*v.count>maximum)return 0;
  sum+=v.mp*v.count;if(sum>capacity)return 0;
 }
 s.slots=draft;s.weapon=weapon;s.basic=basic;s.cursor=0;return 1;
}
API void steer(int i,double x,double z){seats.at(i).input=Vec{x,z}.unit();}
API void statusStun(int i,double duration){auto& s=seats.at(i);if(duration>0&&s.hp>0){if(s.id)stop(s);s.stun=duration;}}
API void barrier(int enabled){blocked=enabled;}
API int action(int i,int mode){
 auto& s=seats.at(i);
 if(mode!=3)return start(s,seats.at(1-i),mode==2);
 if(s.hp<=0)return 1;
 if(s.sp<dodgeSP)return 5;
 if(s.id||locked(s)||s.cool){s.buffer=bufferTime;return 6;}
 beginDodge(s);return 0;
}
bool active[2];
API void integrate(){
 for(int i:{0,1})active[i]=advance(seats[i],seats[1-i]);
}
API void resolveHits(){
 bool hit[2];double damage[2]={};
 for(int i:{0,1}){
  auto& a=seats[i];auto& b=seats[1-i];
  hit[i]=active[i]&&contact(a,b);
  if(hit[i]){
   a.connected=true;++a.hits;
   damage[i]=moves[a.id].power*log2(2+a.paid*((intellect+10)/20)/10);
  }
 }
 for(int i:{0,1})if(hit[i]){
  auto& a=seats[i];auto& b=seats[1-i];
  int stage=classify(hpMax,b.hp,damage[i]);
  b.damage=damage[i];b.hp=max(0.,b.hp-damage[i]);
  if(stage>=3&&b.id)stop(b);
  if(stage>b.stage){
   b.stage=stage;b.age=0;b.away=(b.pos-a.pos).unit();
   auto incoming=b.away*(-1);
   double front=incoming.dot(b.face),side=incoming.x*b.face.z-incoming.z*b.face.x;
   b.side=abs(front)>=abs(side)?(front>=0?0:1):(side>=0?2:3);
  }
 }
}
API void tick(){integrate();resolveHits();}
API double value(int i,int field){
 auto& s=seats.at(i);
 double row[]={s.pos.x,s.pos.z,s.face.x,s.face.z,s.hp,s.mp,s.sp,double(s.cursor),double(s.id),s.t,double(s.stage),double(s.side),s.age,double(s.hits),double(s.releases),s.dodge,s.damage,double(s.nature),double(s.paid),s.aim.x,s.aim.z,s.delay,double(s.remaining),double(s.weapon),s.buffer,s.away.x,s.away.z,s.stun};
 return row[field];
}

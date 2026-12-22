#pragma once
// Portable combat authority: any number of combatants, autonomous opponents,
// travelling projectiles and exact snapshots. No renderer, asset name, platform
// header or world geometry. The host moves bodies through its own collision
// and reports accepted positions, sight lines and projectile obstruction.
#include <cmath>
#include <cstdint>
#include <vector>
namespace sb::action {
struct Vec {
 double x=0,z=0;
 Vec operator+(Vec b)const{return {x+b.x,z+b.z};}
 Vec operator-(Vec b)const{return {x-b.x,z-b.z};}
 Vec operator*(double k)const{return {x*k,z*k};}
 double dot(Vec b)const{return x*b.x+z*b.z;}
 double length()const{return std::hypot(x,z);}
 Vec unit()const{const double n=length();return n>0?*this*(1/n):Vec{};}
};
enum Shape:int {arc,ray,ground,radial};
struct Move {
 int weapon=0,shape=0,lo=0,hi=0,limit=0;
 double power=0,sp=0,reach=0,range=0,radius=0,growth=0,dot=0,duration=0,release=0,end=0,recovery=0,travel=0;
 // Delivery: strikes several targets, places its centre on a target, flies at
 // speed+speedMana*m+speedInverse/m for life+lifeMana*m, or lands after delay.
 bool multiple=false,targeted=false;
 double stop=0; // contact freeze in seconds before mana scaling
 double speed=0,speedMana=0,speedInverse=0,life=0,lifeMana=0,delay=0,cue=-1,forward=0,forwardMana=0;
 std::vector<double> curve;
 double curveStep=1;
 double progress(double)const;
};
struct Slot {int id=0,mp=0,count=0,nature=0;};
struct Tuning {
 double dt=1/60.,magnet=0,nearby=0,meleeCos=0,rangedCos=0,rangedRange=0,roll=0,evade=0,distance=0,dodgeSP=0,buffer=0,cooldown=0,walk=0;
 double sticky=.35,vertical=2.4,body=1.9;
 // A dodge begun this shortly before contact is a perfect one. Momentum gain,
 // its rest before decay and the per-second decay at willpower 10.
 double perfect=.16,gain=50,momentumWait=6,momentumDecay=8;
};
struct Response {double duration=0,lock=0,shove=0,time=0,momentum=0;};
// Representative action of one mana nature. Mana spent on a spread is taken from
// the striking contact, never added; none of these stuns or launches by itself.
enum Effect:int {plain,gather,wave,chain,bind,flow,wear};
struct Nature {int effect=0,jumps=0;double share=0,radius=0,radiusMana=0,duration=0,durationMana=0,amount=0;};
// Opponent behaviour is data. A pattern is a string of one or more actions with
// conditions, so an ordinary swing and a boss phase use the same machinery.
struct Step {int id=0,mp=0,nature=0;double tell=1,gap=0;bool turn=true;};
struct Pattern {
 double near=0,far=0,low=0,high=1,weight=1,rest=0,ready=0; // distance and health window
 int cost=1; // share of the group's simultaneous attack budget
 bool once=false,used=false;
 std::vector<Step> steps;
};
struct Wits {
 double reaction=.3,evade=0,threat=12; // seconds to notice, chance to dodge, mana worth dodging
 double courage=0,regroup=0,kite=0;    // flee below, retreat after an ally falls, preferred gap
 int poise=0,rank=0;                   // reactions shrugged off; leaders take precedence
 bool ordered=false;                   // cycle patterns instead of choosing
};
enum Mode:int {idle,returning,pursuit,guard,casting,recovering,staggered,down,fleeing,regrouping};
struct Brain {
 bool on=false,slotted=false,spent=false,sees=true;
 int group=0,mode=idle,order=0,probe=0,chosen=0,foe=-1,plan=-1,step=0,judged=-1,judgedCast=0,turn=1;
 bool combo=false,fled=false;
 double gap=0,tell=1,replan=0,waited=0,flee=0,shaken=0,alert=0;
 Wits wits;
 Vec home,homeFace{0,1},drive,asked;
 double standby=0,keep=.85,strafe=1,speed=0,rest=0,opening=0,wait=0,lease=0,yaw=0,heading=0,probeTime=0;
 bool steering=false;
 std::vector<Pattern> patterns;
};
struct Seat {
 bool present=true;
 int team=0;
 Vec pos,face{0,1},input,aim,slide,away,left; // left: where the dodge began
 double y=0,aimY=0,radius=.35;
 std::vector<Slot> slots;
 int weapon=0,basic=0,cursor=0,id=0,remaining=0,paid=0,nature=0,stage=0,side=0,hits=0,releases=0,queued=0,target=-1,casts=0;
 bool committed=false,released=false,graced=false,spread=false;
 double bind=0,free=0,flow=0,wear=0,worn=0; // bound, bind immunity, renewal, weakened and by how much
 double hold=0,momentum=0,momentumDelay=0;
 double spDelay=0,hp=0,mp=0,sp=0,t=0,delay=0,dodge=0,buffer=0,cool=0,age=0,damage=0,stun=0,hpDelay=0;
 double hpMax=0,mpMax=0,spMax=0,mpRate=0,mpWait=0,spRate=0,spWait=0,hpRate=0,hpWait=0,power=0,reach=0;
 std::uint32_t struck=0,occluded=0;
 Brain brain;
};
struct Shot {
 int owner=0,team=0,move=0,paid=0,nature=0;
 bool area=false,dead=false,spread=false;
 Vec from,pos,dir,origin;
 double y=0,fromY=0,rise=0,speed=0,life=0,radius=0,delay=0,power=0;
 std::uint32_t struck=0;
};
// Shared engagement boundary with a bounded number of attackers at once.
struct Group {
 double x0=0,z0=0,x1=0,z1=0,outside=0,wait=0;
 int limit=2,next=0;
 bool on=false,engaged=false;
};
// Stage 0 is a perfect dodge: no damage was dealt. link names a spread effect.
struct Hit {int source=0,target=0,stage=0,move=0,paid=0,nature=0,serial=0,link=0;double damage=0,x=0,y=0,z=0,ox=0,oy=0,oz=0;};
int classify(double maximum,double hp,double damage);
class Arena {
public:
 Tuning tuning;
 std::vector<Move> moves=std::vector<Move>(1);
 std::vector<Seat> seats;
 std::vector<Shot> shots;
 std::vector<Group> groups;
 std::vector<Hit> hits;
 Response responses[5];
 std::vector<Nature> natures;
 std::vector<Slot> draft;
 double intellect=10,recovery=10,capacity=60;
 int mastery=0;
 bool barrier=false;
 bool locked(const Seat&)const;
 bool hostile(int,int)const;
 int start(int,bool paid);
 int dodge(int);
 void seed(std::uint32_t value){dice_=(value*2654435761u)^2463534242u;if(!dice_)dice_=1;}
 void stop(Seat&);
 void stun(int,double);
 void integrate();
 void resolve();
 void settle(int,double x,double y,double z);
 // Rising plays the launch recovery from the ground instead of a cut.
 void revive(int,bool rising=false);
 double reach(const Seat& s)const{return s.reach>0?s.reach:moves[s.id].reach;}
 std::vector<double> save();
 bool load(const std::vector<double>&);
private:
 struct Contact {int source=0,target=0,move=0,paid=0,nature=0;double power=0;Vec from;double y=0;bool direct=false;double mana=0;int link=0;};
 int serial_=0;
 std::uint32_t dice_=2463534242u;
 std::vector<char> active_;
 double charge(int paid)const{return paid?std::fmin(3.,.5+paid/25.):0;}
 void begin(int,Slot,bool paid);
 void aim(int);
 void beginDodge(Seat&);
 bool advance(int);
 void release(int);
 void separate();
 double roll();
 int quarry(int)const;
 void choose(int,double distance);
 bool react(int);
 void perform(int);
 void conclude(Seat&);
 bool effect(int nature,int paid,int kind)const{return paid>0&&nature>=0&&nature<int(natures.size())&&natures[nature].effect==kind;}
 void spread(std::vector<Contact>&);
 void linger(const Contact&,double dealt);
 void think(int,bool turn,bool may);
 void coordinate();
 void steer(Seat&,Vec,double maximum);
 const Pattern* pick(const Seat&)const;
 bool attackReady(const Seat&,double distance)const;
 bool canStart(const Seat&,Vec offset)const;
 double force(const Seat& s)const{return (s.power>0?s.power:moves[s.id].power)*(1+s.momentum/400)*(s.wear>0?1-s.worn:1);}
 double damage(const Contact&);
 bool grace(int source,int target,int move,Vec from,double y);
 template<class V> void visit(V&);
};
}

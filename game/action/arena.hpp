#pragma once
// Portable combat authority: any number of combatants, autonomous opponents,
// travelling projectiles and exact snapshots. No renderer, asset name, platform
// header or world geometry. The host moves bodies through its own collision
// and reports accepted positions, sight lines and projectile obstruction.
#include "game/action/field.hpp"
#include <cmath>
#include <cstdint>
#include <vector>
namespace sb::action {
enum Shape:int {arc,ray,ground,radial};
struct Move {
 int weapon=0,shape=0,lo=0,hi=0,limit=0;
 double power=0,sp=0,reach=0,range=0,radius=0,growth=0,dot=0,duration=0,release=0,end=0,recovery=0,travel=0;
 // Delivery: strikes several targets, places its centre on a target, flies at
 // speed+speedMana*m+speedInverse/m for life+lifeMana*m, or lands after delay.
 bool multiple=false,targeted=false;
 double cancel=0; // from here another action may take over
 int lift=0;double pop=0; // strength and speed of an upward blow
 double stop=0; // contact freeze in seconds before mana scaling
 double spend=0; // a shot: one at a time, and seconds to load the next. No weapon parries it
 int blast=0;   // 2: an explosion once mana is paid; nothing else takes a grown body off the ground
 double speed=0,speedMana=0,speedInverse=0,life=0,lifeMana=0,delay=0,cue=-1,forward=0,forwardMana=0;
 std::vector<double> curve;
 double curveStep=1;
 double progress(double)const;
};
// Tempo is the user's own rhythm: 1 quick and light, 2 gathered and heavy.
// focused puts the least mana in every repeat but the last, which takes the rest.
struct Slot {int id=0,mp=0,count=0,nature=0,tempo=0;bool focused=false;};
// One blow of a weapon's own string. It reuses a move with its own weight.
struct Link {int id=0;double power=1,rate=1;int lift=0;double pop=0,push=0;};
// Everything a weapon does without a technique. spare: its blows while the shot
// of the string is not loaded.
struct Style {std::vector<Link> string,spare;Link counter,rush,plunge;};
enum Intent:int {none,swing,technique,evade,rushing,plunging};
struct Tuning {
 double dt=1/60.,magnet=0,nearby=0,meleeCos=0,rangedCos=0,rangedRange=0,roll=0,evade=0,distance=0,dodgeSP=0,buffer=0,cooldown=0,walk=0;
 double sticky=.35,vertical=2.4,body=1.9;
 // A dodge begun this shortly before contact is a perfect one. Momentum gain,
 // its rest before decay and the per-second decay at willpower 10.
 double perfect=.16,gain=50,momentumWait=6,momentumDecay=8;
 // Flow: how long an early press waits, how long a string stays open, the
 // answer after a perfect dodge, the overwhelming state at full momentum.
 double patience=.4,open=.9,answer=1.2,surge=5,gravity=18,skid=9;
 // Left alone this long, a body stands firm again at this share per second.
 double respite=5,composure=.08;
 // Guard: how long a raised weapon stays up, what a blow costs it at least,
 // how fast footing returns, and how long a broken guard leaves a body open.
 double shield=.62,toll=.16,footing=.3,opened=1.5;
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
// Small and human-sized bodies are thrown. A large one falls over where it
// stands; a huge one never falls while it lives, it only loses its balance.
enum Size:int {small,human,large,huge};
struct Wits {
 double reaction=.3,evade=0,threat=12; // seconds to notice, chance to dodge, mana worth dodging
 double courage=0,regroup=0,kite=0;    // flee below, retreat after an ally falls, preferred gap
 int poise=0,rank=0;                   // reactions shrugged off; leaders take precedence
 int size=1;                           // Size: whether blows throw, topple or only shake it
 double brace=0;                       // share of its own health it takes before it falls; 0 falls at any great blow
 bool ordered=false;                   // cycle patterns instead of choosing
 double guard=0,stance=1,riposte=0;    // chance to put its weapon in the way, how much that takes, chance to answer
 int nerve=0;                          // light blows in a row before it breaks away; 0 never does
};
// How a body moves on foot: speed is built up and shed, never switched. The
// pull itself takes a moment, so starts and turns have weight.
struct Stride {Vec vel,pull;void glide(Vec want,double agility,double dt);void halt(){vel=pull={};}};
// A wind-up is drawn quickly, held high and let go: only the hold gets longer.
double windup(double release,double t,double tell);
// What a blow of this share does to a body of this build; see Wits.
int withstand(int stage,double share,const Wits&,double& strain,bool& broke,bool& full);
enum Mode:int {idle,returning,pursuit,guard,casting,recovering,staggered,down,fleeing,regrouping};
struct Brain {
 bool on=false,slotted=false,spent=false,sees=true;
 int group=0,mode=idle,order=0,probe=0,chosen=0,foe=-1,plan=-1,step=0,judged=-1,judgedCast=0,turn=1;
 bool combo=false,fled=false;
 double gap=0,tell=1,replan=0,waited=0,flee=0,shaken=0,alert=0;
 int readFoe=-1,readCast=0;double riposte=0,backoff=0; // the swing it last read; an answer about to come; rest between hops
 Wits wits;
 Vec home,homeFace{0,1},drive,asked;
 // On foot: the way being taken, the present step of the footwork, turning.
 Stride stride;Vec way;double wayTime=0,beat=0,sway=1,turning=0;int foot=0;
 double standby=0,keep=.85,strafe=1,speed=0,rest=0,opening=0,wait=0,lease=0,yaw=0,heading=0,probeTime=0;
 bool steering=false;
 std::vector<Pattern> patterns;
};
struct Seat {
 bool present=true;
 int team=0;
 Vec pos0; // where this tick began; not part of a save
 Vec pos,face{0,1},input,aim,slide,away,left; // left: where the dodge began
 double y=0,aimY=0,radius=.35;
 std::vector<Slot> slots;
 int weapon=0,basic=0,cursor=0,id=0,remaining=0,paid=0,nature=0,stage=0,side=0,hits=0,releases=0,queued=0,target=-1,casts=0;
 bool committed=false,released=false,graced=false,spread=false;
 double bind=0,free=0,flow=0,wear=0,worn=0; // bound, bind immunity, renewal, weakened and by how much
 double hold=0,momentum=0,momentumDelay=0;
 // Flow. act is what the current move was asked as; the rest of the line holds
 // the string position, an early press and the current blow's own weight.
 int act=0,link=0,want=0,tempo=0,rise=0,juggle=0,gatherMp=0,remainingAll=0,rival=0,flung=0; // rival: whose blow was just evaded, +1
 bool focused=false,parried=false,grounded=true,timed=false; // timed: begun by the press itself, not by an early one
 double linger=0,wantTime=0,power_=1,rate=1,pop=0,push=0,gather=0;
 double lift=0,climb=0,soar=0,thrown=1; // height, vertical speed, pursuit height, shove factor
 double answer=0,lull=0,surge=0,fall=0;
 double strain=0,calm=0; // share of its health taken since it last fell; time left unhurt before it recovers
 // Guard. shield: time the weapon stays up; jolt: a blow just caught; stance:
 // how far it is worn down; open: guard broken; armour: goes through light blows.
 double shield=0,jolt=0,stance=0,open=0,armour=0,press=0;int blows=0; // blows taken in a row, and how long they still count as one
 // Loading goes on by itself between actions: faster standing still than on the
 // move, and a hit undoes the step at hand.
 double load=1,loading=0;
 Vec fling; // a thrown body's own ground velocity; flung counts the blows that gave it one
 double spDelay=0,hp=0,mp=0,sp=0,t=0,delay=0,dodge=0,buffer=0,cool=0,age=0,damage=0,stun=0,hpDelay=0;
 double hpMax=0,mpMax=0,spMax=0,mpRate=0,mpWait=0,spRate=0,spWait=0,hpRate=0,hpWait=0,power=0,reach=0;
 std::uint32_t struck=0,occluded=0;
 Brain brain;
};
struct Shot {
 int owner=0,team=0,move=0,paid=0,nature=0,lift=0;
 double pop=0,push=0;
 bool area=false,dead=false,spread=false,turned=false;
 Vec from,pos,dir,origin;
 double y=0,fromY=0,rise=0,speed=0,life=0,radius=0,delay=0,power=0;
 std::uint32_t struck=0;
};
// Shared engagement boundary with a bounded number of attackers at once.
struct Group {
 double x0=0,z0=0,x1=0,z1=0,outside=0,wait=0;
 int limit=2,next=0;
 bool on=false,engaged=false;
 bool war=false; // two hosts: fights whoever is hostile, wherever
 double leash=0; // follows a fight this far beyond its ground while it is close to it
};
// Stage 0 dealt no damage: a perfect dodge, or link parry/reflect. A block lets
// a little through, a broken guard more. Other links name a spread effect.
enum Clash:int {parry=7,reflect=8,block=9,shatter=10};
struct Hit {int source=0,target=0,stage=0,move=0,paid=0,nature=0,serial=0,link=0;double damage=0,x=0,y=0,z=0,ox=0,oy=0,oz=0;};
int classify(double maximum,double hp,double damage);
class Arena {
public:
 Tuning tuning;
 std::vector<Move> moves=std::vector<Move>(1);
 std::vector<Seat> seats;
 std::vector<Shot> shots;
 std::vector<Group> groups;
 std::vector<Field> grounds; // surveyed ground, provided again by the host after a load
 const Field* field(Vec)const;
 std::vector<Hit> hits;
 Response responses[5];
 std::vector<Nature> natures;
 std::vector<Style> styles; // by weapon; empty keeps single, uninterrupted actions
 std::vector<Slot> draft;
 double intellect=10,recovery=10,capacity=60;
 int mastery=0;
 bool barrier=false;
 bool locked(const Seat&)const;
 bool fluid()const{return !styles.empty();}
 // Own share of time: a perfect dodge and full momentum slow only the others.
 double pace(int)const;
 void drive(Seat&,double);
 bool hostile(int,int)const;
 int start(int,int intent,bool pressed=true);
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
 struct Contact {int source=0,target=0,move=0,paid=0,nature=0;double power=0;Vec from;double y=0;bool direct=false;double mana=0;int link=0;int lift=0;double pop=0,push=0;};
 int serial_=0;
 std::uint32_t dice_=2463534242u;
 std::vector<char> active_;
 double charge(int paid)const{return paid?std::fmin(3.,.5+paid/25.):0;}
 void begin(int,Slot,bool paid,const Link* =nullptr);
 int paid(const Slot&,int remaining)const;
 bool cancels(const Seat&,int intent)const;
 void ignite(int);
 void hurl(Seat&,Vec away,double along,double up);
 void topple(Seat&,Vec away,double share);
 void bowl();
 void toss(Seat&,int source,double pop,double push);
 bool deflect(int source,int target,Vec from);
 void aim(int);
 void beginDodge(Seat&);
 bool advance(int);
 void release(int);
 void separate();
 double roll();
 int quarry(int)const;
 void choose(int,double distance);
 bool react(int);
 void ward(int);
 bool answer(int,double distance);
 int impact(const Contact&)const;
 double block(const Contact&,double amount);
 void perform(int);
 void conclude(Seat&);
 bool effect(int nature,int paid,int kind)const{return paid>0&&nature>=0&&nature<int(natures.size())&&natures[nature].effect==kind;}
 void spread(std::vector<Contact>&);
 void linger(const Contact&,double dealt);
 void think(int,bool turn,bool may);
 void coordinate();
 void steer(int,Vec,double maximum);
 void shuffle(int,Vec to,double distance,double off);
 const Pattern* pick(const Seat&)const;
 bool attackReady(const Seat&,double distance)const;
 bool empty(const Seat& s,int id)const{return moves[id].spend>0&&s.load<1;}
 bool canStart(const Seat&,Vec offset)const;
 // A ball counts for more than its bearer's other blows.
 double force(const Seat& s)const{return (s.power>0?s.power:moves[s.id].power)*s.power_*(s.brain.on&&moves[s.id].spend>0?1.7:1)*(1+s.momentum/400)*(s.wear>0?1-s.worn:1);}
 double damage(const Contact&);
 bool grace(int source,int target,int move,Vec from,double y);
 template<class V> void visit(V&);
};
}

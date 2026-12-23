#pragma once
// A battle of many. One function of the field, not many minds, decides how it
// goes: who stands where, how strong, how high, with what in hand and with whom
// beside them. Each pair then plays out the exchange that follows from it, with
// the arena's own moves, reactions, health and ground, so what is seen really
// happens. Nobody in here weighs a situation.
//
// Whoever is touched by something outside the function, above all the player,
// is handed to the arena, thinks and fights there, and comes back with the
// health it has left. The player is one more fighter in the function.
//
// It reads numbers only (power, reach, health, build), never a technique, so a
// new weapon or skill needs no change here.
#include "game/action/arena.hpp"
#include <vector>
namespace sb::action {
enum class Post:int {march,face,flee,rest,away,gone}; // away: fights in the arena, or is the player
struct Strike {int move=0;double weight=1,near=0,far=1.5;};
struct Fighter {
 int side=0,grade=0;
 double power=10,speed=2,radius=.33,poise=0,evade=0,courage=0;
 Wits build; // size and brace only
 std::vector<Strike> kit;
 // State
 Post post=Post::march;
 bool outside=false; // the player: moved and hurt by the arena alone
 Vec pos,face{0,1},home;
 Stride stride;
 double y=0,yaw=0,turning=0,hp=1,hpMax=1;
 int shun=-1; // no way led to this one
 int foe=-1,id=0,verdict=0,stage=0,side_=0,flung=0,foot=0,hits=0;
 bool released=false;
 double t=0,tell=1,blow=0,flight=0,age=0,lift=0,climb=0,strain=0,calm=0,hold=0,dodge=0,wait=0,think=0,beat=0,sway=1,edge=0,odds=0,dread=0,quiet=0;
 Vec away,fling,slip,way;double wayTime=0;
};
struct Blow {int source=0,target=0,stage=0,move=0;double damage=0,x=0,y=0,z=0;};
class Front {
public:
 const std::vector<Move>* moves=nullptr;
 const Response* responses=nullptr;
 const Tuning* tuning=nullptr;
 Field ground;
 std::vector<Fighter> fighters;
 std::vector<Blow> blows;
 double clock=0;
 int over=-1; // the side that holds the field, once it is decided
 void open(std::uint32_t seed,Vec centre,Vec axis);
 void step();
 // Standing of a fighter against another, in even odds: 0 is a fair fight.
 double advantage(int,int)const;
 double might(const Fighter&)const;
 // Share of a side still in the field, by might.
 double standing(int side)const;
 // Those the player's presence reaches, nearest first.
 std::vector<int> stirred(int self,double near,double range)const;
 std::vector<double> save();
 bool load(const std::vector<double>&);
private:
 Vec centre_,axis_{0,1};
 std::uint32_t dice_=2463534242u;
 double survey_=0,still_=0; // time since anybody was struck
 std::vector<int> crowd_; // how many press each fighter
 double roll();
 void survey();
 void choose(int);
 void move(int);
 void exchange(int);
 void begin(int);
 void land(int);
 void body(int);
 bool standing_(const Fighter& f)const{return f.hp>0&&f.post!=Post::gone&&f.post!=Post::flee;}
 template<class V> void visit(V&);
};
}

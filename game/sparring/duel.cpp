// WebAssembly binding of the shared combat authority. Rules live in game/action.
#include "game/action/arena.hpp"
#include "game/action/front.hpp"
#include <algorithm>
#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
#define API extern "C" EMSCRIPTEN_KEEPALIVE
#else
#define API extern "C"
#endif
using namespace sb::action;
namespace {
Arena arena;
Front front;
std::vector<double> field_rows,field_saved,field_incoming;
std::vector<int> field_stirred;
Fighter& fighter(int i){return front.fighters.at(std::size_t(i));}
std::vector<double> saved,incoming;
Seat& at(int i){return arena.seats.at(std::size_t(i));}
bool ready(int i,int basic){
 const auto& s=at(i);
 return !s.id&&s.dodge<=0&&!arena.locked(s)&&basic>0&&basic<int(arena.moves.size());
}
}
API int classify(double maximum,double hp,double damage){return sb::action::classify(maximum,hp,damage);}
API void controls(double tick,double glide,double close,double melee,double ranged,double range,double duration,double inv,double distance,double cost,double buffer,double cd,double speed,double sticky,double vertical){
 auto& t=arena.tuning;
 t.dt=tick;t.magnet=glide;t.nearby=close;t.meleeCos=melee;t.rangedCos=ranged;t.rangedRange=range;
 t.roll=duration;t.evade=inv;t.distance=distance;t.dodgeSP=cost;t.buffer=buffer;t.cooldown=cd;t.walk=speed;t.sticky=sticky;t.vertical=vertical;
}
API void response(int i,double duration,double lock,double shove,double time,double momentum){if(i>0&&i<5)arena.responses[i]={duration,lock,shove,time,momentum};}
API int define(int weapon,int shape,int lo,int hi,int limit,double power,double sp,double reach,double range,double radius,double growth,double dot,double duration,double release,double end,double tail,double travel){
 Move m;m.weapon=weapon;m.shape=shape;m.lo=lo;m.hi=hi;m.limit=limit;m.power=power;m.sp=sp;m.reach=reach;m.range=range;m.radius=radius;m.growth=growth;
 m.dot=dot;m.duration=duration;m.release=release;m.end=end;m.recovery=tail;m.travel=travel;
 arena.moves.push_back(m);return int(arena.moves.size())-1;
}
API void deliver(int id,int multiple,int targeted,double speed,double speedMana,double speedInverse,double life,double lifeMana,double delay,double cue,double forward,double forwardMana,double stop){
 auto& m=arena.moves.at(std::size_t(id));
 m.multiple=multiple;m.targeted=targeted;m.speed=speed;m.speedMana=speedMana;m.speedInverse=speedInverse;m.life=life;m.lifeMana=lifeMana;
 m.delay=delay;m.cue=cue;m.forward=forward;m.forwardMana=forwardMana;m.stop=stop;
}
API void flow(int id,double cancel,int lift,double pop){auto& m=arena.moves.at(std::size_t(id));m.cancel=cancel;m.lift=lift;m.pop=pop;}
API void spend(int id,double seconds){arena.moves.at(std::size_t(id)).spend=std::max(0.,seconds);}
API void blast(int id,int kind){arena.moves.at(std::size_t(id)).blast=std::clamp(kind,0,2);}
// kind: 0 next blow of the string, 1 answer after a perfect dodge, 2 running, 3 diving,
// 4 next blow with nothing loaded.
API int style(int weapon,int kind,int id,double power,double rate,int lift,double pop,double push){
 if(weapon<0||weapon>15||id<=0||id>=int(arena.moves.size())||power<=0||rate<.5||rate>3||lift<0||pop<0||push<0)return 0;
 if(int(arena.styles.size())<=weapon)arena.styles.resize(std::size_t(weapon)+1);
 auto& s=arena.styles[std::size_t(weapon)];const Link l{id,power,rate,lift,pop,push};
 if(kind==0||kind==4){auto& line=kind?s.spare:s.string;if(line.size()>=8)return 0;line.push_back(l);}else (kind==1?s.counter:kind==2?s.rush:s.plunge)=l;
 return 1;
}
API void grounded(int i,int on){at(i).grounded=on;}
API void physique(int i,int size,double brace){auto& w=at(i).brain.wits;w.size=std::clamp(size,int(small),int(huge));w.brace=std::clamp(brace,0.,1.);}
// Surveyed ground: cells by row, height, standing room and links to +x and +z.
API int survey(double x0,double z0,double cell,int nx,int nz){
 if(!(cell>.2&&cell<8)||nx<2||nz<2||nx*nz>16384||arena.grounds.size()>=8)return -1;
 Field f;f.x0=x0;f.z0=z0;f.cell=cell;f.nx=nx;f.nz=nz;const auto n=std::size_t(nx*nz);
 f.top.assign(n,0);f.open.assign(n,0);f.east.assign(n,0);f.south.assign(n,0);arena.grounds.push_back(std::move(f));return int(arena.grounds.size())-1;
}
API void surveyed(int k,int i,double top,int open,int east,int south){
 auto& f=arena.grounds.at(std::size_t(k));const auto at=std::size_t(i);
 f.top.at(at)=float(top);f.open.at(at)=open!=0;f.east.at(at)=std::uint8_t(std::clamp(east,0,2));f.south.at(at)=std::uint8_t(std::clamp(south,0,2));
}
API void forget(){arena.grounds.clear();}
API double standing(double x,double z){const auto* f=arena.field({x,z});return f?f->height({x,z}):-1e9;}
API void war(int g){arena.groups.at(std::size_t(g)).war=true;}
// A body that was fighting elsewhere goes on where it was.
API void resume(int i,int id,double t,int stage,double age,double ax,double az,double vx,double vz,double strain){
 auto& s=at(i);if(id<0||id>=int(arena.moves.size())||stage<0||stage>4)return;
 if(stage){s.stage=stage;s.age=age;s.away=Vec{ax,az}.unit();}
 else if(id){s.id=id;s.remaining=s.remainingAll=1;s.t=t;s.released=t>=arena.moves[std::size_t(id)].release;s.struck=s.released?~0u:0u;++s.casts;s.brain.spent=true;}
 s.brain.stride.vel={vx,vz};s.strain=strain;s.brain.yaw=std::atan2(s.face.x,s.face.z);
}
API void rootSample(int id,double progress){auto& m=arena.moves.at(std::size_t(id));m.curve.push_back(progress);m.curveStep=arena.tuning.dt;}
API void reset(double I,double R,int control){
 arena.intellect=I;arena.recovery=R;arena.mastery=control;arena.capacity=std::floor(40+2*I);
 arena.barrier=false;arena.seats.clear();arena.shots.clear();arena.groups.clear();arena.hits.clear();arena.draft.clear();
}
API int enlist(int team,double x,double y,double z,double fx,double fz,double radius,double health,double stamina){
 Seat s;s.team=team;s.pos={x,z};s.y=y;s.face=Vec{fx,fz}.unit();if(s.face.length()<=0)s.face={0,1};
 s.radius=radius;s.hp=s.hpMax=health;s.sp=s.spMax=stamina;
 s.mp=s.mpMax=50+5*arena.intellect;s.mpRate=5*(.5+arena.recovery/20);s.mpWait=1.2;s.spRate=25;s.spWait=.8;
 for(std::size_t i=0;i<arena.seats.size();++i)if(!arena.seats[i].present){arena.seats[i]=s;return int(i);}
 if(arena.seats.size()>=32)return -1;
 arena.seats.push_back(s);return int(arena.seats.size())-1;
}
API void dismiss(int i){
 at(i)=Seat{};at(i).present=false;at(i).hpMax=1;
 for(auto& q:arena.shots)if(q.owner==i)q.dead=true;
}
API void vital(int i,double mana,double manaRate,double manaWait,double staminaRate,double staminaWait,double healthRate,double healthWait){
 auto& s=at(i);
 if(mana>0){s.mpMax=mana;s.mp=std::min(s.mp,mana);s.mpRate=manaRate;s.mpWait=manaWait;s.spRate=staminaRate;s.spWait=staminaWait;}
 s.hpRate=healthRate;s.hpWait=healthWait;
}
API int territory(double x0,double z0,double x1,double z1,int limit){
 Group g;g.on=true;g.x0=x0;g.z0=z0;g.x1=x1;g.z1=z1;g.limit=limit;
 for(std::size_t i=0;i<arena.groups.size();++i)if(!arena.groups[i].on){arena.groups[i]=g;return int(i);}
 arena.groups.push_back(g);return int(arena.groups.size())-1;
}
API void disband(int g){arena.groups.at(std::size_t(g)).on=arena.groups[std::size_t(g)].engaged=false;}
API int engaged(int g){return arena.groups.at(std::size_t(g)).engaged;}
API void command(int i,int group,double standby,double keep,double strafe,double speed,double rest,double opening,double power,double reach){
 auto& s=at(i);auto& b=s.brain;b=Brain{};
 b.on=true;b.group=group;b.home=s.pos;b.homeFace=s.face;b.yaw=std::atan2(s.face.x,s.face.z);
 b.standby=standby;b.keep=keep;b.strafe=strafe;b.speed=speed;b.rest=rest;b.opening=b.wait=opening;s.power=power;s.reach=reach;
}
API void nature(int i,int effect,int jumps,double share,double radius,double radiusMana,double duration,double durationMana,double amount){
 if(i<0||i>15)return;
 if(int(arena.natures.size())<=i)arena.natures.resize(std::size_t(i)+1);
 arena.natures[std::size_t(i)]={effect,jumps,share,radius,radiusMana,duration,durationMana,amount};
}
API void seed(unsigned value){arena.seed(value);}
API void wits(int i,double reaction,double evade,double threat,double courage,double regroup,double kite,int poise,int rank,int ordered){
 at(i).brain.wits={reaction,evade,threat,courage,regroup,kite,poise,rank,human,0,ordered!=0};
}
API void defence(int i,double guard,double stance,double riposte,int nerve){
 auto& w=at(i).brain.wits;w.guard=std::clamp(guard,0.,1.);w.stance=std::clamp(stance,.1,20.);w.riposte=std::clamp(riposte,0.,1.);w.nerve=std::max(0,nerve);
}
API void leash(int g,double metres){arena.groups.at(std::size_t(g)).leash=std::clamp(metres,0.,200.);}
API int pattern(int i,double near,double far,double low,double high,double weight,double rest,int cost,int once){
 auto& b=at(i).brain;
 if(!b.on||b.patterns.size()>=24||near<0||far<=near||low<0||high<=low||weight<=0||rest<0||cost<1)return -1;
 Pattern p;p.near=near;p.far=far;p.low=low;p.high=high;p.weight=weight;p.rest=rest;p.cost=cost;p.once=once;
 b.patterns.push_back(p);return int(b.patterns.size())-1;
}
API int patternStep(int i,int k,int id,int mp,int nature,double tell,double gap,int turn){
 auto& b=at(i).brain;
 if(id<=0||id>=int(arena.moves.size())||mp<0||nature<0||tell<.5||tell>4||gap<0||k<0||k>=int(b.patterns.size())||b.patterns[std::size_t(k)].steps.size()>=12)return 0;
 b.patterns[std::size_t(k)].steps.push_back({id,mp,nature,tell,gap,turn!=0});return 1;
}
API void sees(int i,int clear){at(i).brain.sees=clear;}
API void occlude(int i,int j,int hidden){auto& m=at(i).occluded;if(hidden)m|=1u<<j;else m&=~(1u<<j);}
API void stamina(int i,double value){at(i).sp=std::clamp(value,0.,at(i).spMax);}
API void anchor(int i,double x,double y,double z,double fx,double fz){
 auto& s=at(i);s.pos={x,z};s.y=y;
 if(!s.id&&!arena.locked(s)&&std::hypot(fx,fz)>0)s.face=Vec{fx,fz}.unit();
}
API void clearSlots(){arena.draft.clear();}
API int slot(int id,int mp,int count,int nature,int tempo,int focused){
 if(id<=0||id>=int(arena.moves.size()))return 0;
 const auto& m=arena.moves[std::size_t(id)];
 if(mp<m.lo||mp>m.hi||mp<=0||count<1||count>std::min(m.limit,1+arena.mastery)||nature<0||tempo<0||tempo>2)return 0;
 arena.draft.push_back({id,mp,count,nature,tempo,focused!=0});return 1;
}
API int unarmed(int i,int basic){
 if(!ready(i,basic))return 0;
 auto& s=at(i);s.weapon=0;s.basic=basic;s.slots.clear();s.cursor=0;return 1;
}
API int equip(int i,int weapon,int basic){
 if(!ready(i,basic)||arena.moves[std::size_t(basic)].weapon!=weapon||arena.draft.empty())return 0;
 auto& s=at(i);int sum=0;
 for(auto v:arena.draft){
  const auto& m=arena.moves[std::size_t(v.id)];
  if((m.weapon&&m.weapon!=weapon)||v.mp*v.count>s.mpMax)return 0;
  sum+=v.mp*v.count;if(sum>arena.capacity)return 0;
 }
 s.slots=arena.draft;if(s.weapon!=weapon)s.load=1;s.weapon=weapon;s.basic=basic;s.cursor=0;return 1;
}
API void steer(int i,double x,double z){at(i).input=Vec{x,z}.unit();}
API void statusStun(int i,double duration){arena.stun(i,duration);}
API void barrier(int enabled){arena.barrier=enabled;}
API int action(int i,int mode){return mode==3?arena.dodge(i):arena.start(i,mode);}
API void integrate(){arena.integrate();}
API void settle(int i,double x,double y,double z){arena.settle(i,x,y,z);}
API void resolveHits(){arena.resolve();}
API void tick(){arena.integrate();arena.resolve();}
API void revive(int i,int rising){arena.revive(i,rising);}
// Reopen a persisted combatant. Zero restores a finished defeat.
API void wounded(int i,double hp){
 auto& s=at(i);s.hp=std::clamp(hp,0.,s.hpMax);
 if(s.hp<=0){s.stage=4;s.age=arena.responses[4].duration;s.away=s.face*-1;}
}
API int count(int kind){return int(kind==0?arena.seats.size():kind==1?arena.shots.size():arena.hits.size());}
API double shot(int k,int field){
 const auto& q=arena.shots.at(std::size_t(k));
 const double row[]={q.from.x,q.fromY,q.from.z,q.pos.x,q.y,q.pos.z,double(q.area),double(q.owner),double(q.move),double(q.turned)};
 return row[field];
}
// The host found world geometry before the projectile's next position.
API void clip(int k,double fraction){
 auto& q=arena.shots.at(std::size_t(k));
 q.pos=q.from+(q.pos-q.from)*fraction;q.y=q.fromY+(q.y-q.fromY)*fraction;q.life=0;
}
API double hit(int k,int field){
 const auto& h=arena.hits.at(std::size_t(k));
 const double row[]={double(h.source),double(h.target),double(h.stage),h.damage,h.x,h.y,h.z,h.ox,h.oy,h.oz,double(h.move),double(h.paid),double(h.nature),double(h.serial),double(h.link)};
 return row[field];
}
API void clearHits(){arena.hits.clear();}
API int saveSize(){saved=arena.save();return int(saved.size());}
API double saveValue(int k){return saved.at(std::size_t(k));}
API void loadBegin(){incoming.clear();}
API void loadValue(double v){incoming.push_back(v);}
API int loadEnd(){return arena.load(incoming);}
API double value(int i,int field){
 const auto& s=at(i);
 const double row[]={s.pos.x,s.pos.z,s.face.x,s.face.z,s.hp,s.mp,s.sp,double(s.cursor),double(s.id),s.t,double(s.stage),double(s.side),s.age,double(s.hits),double(s.releases),s.dodge,s.damage,double(s.nature),double(s.paid),s.aim.x,s.aim.z,s.delay,double(s.remaining),double(s.weapon),s.buffer,s.away.x,s.away.z,s.stun,
  s.y,s.hpMax,double(s.team),double(s.target),double(s.present),s.radius,s.brain.on?double(s.brain.mode):-1.,s.mpMax,s.aimY,s.hold,s.momentum,s.bind,s.flow,s.wear,double(s.brain.foe),double(s.brain.combo),s.lift,double(s.act),double(s.link),s.surge,s.lull,s.answer,double(s.tempo),s.gather,double(s.juggle),s.rate,s.linger,double(s.flung),s.fling.x,s.climb,s.fling.z,double(s.brain.wits.size),s.brain.wits.brace,s.strain,s.shield,s.jolt,s.stance,s.open,s.armour,s.load};
 return row[field];
}
// The battle of many (action/front.hpp) beside the arena, on its rules.
API int battle(unsigned seed,double x,double z,double ax,double az,int ground){
 if(ground<0||ground>=int(arena.grounds.size()))return 0;
 front.moves=&arena.moves;front.responses=arena.responses;front.tuning=&arena.tuning;
 front.ground=arena.grounds[std::size_t(ground)];front.open(seed,{x,z},{ax,az});return 1;
}
API int muster(int side,int grade,double hp,double power,double speed,double radius,int size,double brace,double poise,double evade,double courage,double x,double z,int outside){
 if(side<0||side>1||front.fighters.size()>=256||!(hp>0&&power>0))return -1;
 Fighter f;f.side=side;f.grade=grade;f.hp=f.hpMax=hp;f.power=power;f.speed=speed;f.radius=radius;f.poise=poise;f.evade=evade;f.courage=courage;
 f.build.size=std::clamp(size,0,3);f.build.brace=brace;f.pos=f.home={x,z};f.outside=outside!=0;if(outside)f.post=Post::away;
 f.y=front.ground.height(f.pos);front.fighters.push_back(f);return int(front.fighters.size())-1;
}
API int armed(int i,int move,double weight,double near,double far){
 if(move<=0||move>=int(arena.moves.size())||!(weight>0&&far>near))return 0;
 fighter(i).kit.push_back({move,weight,near,far});return 1;
}
API void battleFace(int i,double fx,double fz){auto& f=fighter(i);f.face=Vec{fx,fz}.unit();f.yaw=std::atan2(fx,fz);}
API void battleStep(){front.step();}
API int battleCount(int what){return what==0?int(front.fighters.size()):what==1?int(front.blows.size()):front.over;}
API double battleStanding(int side){return front.standing(side);}
// 28 numbers a fighter.
API const double* battleRows(){
 field_rows.clear();
 for(const auto& f:front.fighters)for(double v:{f.pos.x,f.y,f.pos.z,f.face.x,f.face.z,f.stride.vel.x,f.stride.vel.z,double(f.id),f.t,double(f.stage),f.age,f.away.x,f.away.z,double(f.side_),f.lift,f.hp,f.hpMax,f.dodge,double(int(f.post)),double(f.flung),double(f.foe),f.fling.x,f.climb,f.fling.z,f.hold,f.strain,f.quiet,double(f.released)})field_rows.push_back(v);
 return field_rows.data();
}
API int battleStir(int self,double near,double range){field_stirred=front.stirred(self,near,range);return int(field_stirred.size());}
API int battleStirred(int k){return field_stirred.at(std::size_t(k));}
// Out into the arena; what happens to it there is copied back every tick.
API void battleAway(int i){auto& f=fighter(i);f.post=Post::away;f.id=f.stage=0;f.stride.halt();f.lift=f.climb=f.dodge=0;}
API void battleMirror(int i,double x,double y,double z,double fx,double fz,double hp,int stage,int id,double power){
 auto& f=fighter(i);f.pos={x,z};f.y=y;f.face=Vec{fx,fz}.unit();f.hp=std::clamp(hp,0.,f.hpMax);f.stage=stage;f.id=id;f.released=false;if(power>0)f.power=power;
}
API void battleBack(int i,double vx,double vz,double strain,double age){
 auto& f=fighter(i);f.post=Post::march;f.id=0;f.yaw=std::atan2(f.face.x,f.face.z);f.turning=0;f.stride.vel={vx,vz};f.strain=strain;f.age=age;f.think=f.wait=0;f.foe=-1;
 if(f.hp<=0){f.stage=4;}else f.stage=0;
}
API double battleBlow(int k,int field){const auto& b=front.blows.at(std::size_t(k));const double row[]={double(b.source),double(b.target),double(b.stage),double(b.move),b.damage,b.x,b.y,b.z};return row[field];}
API void battleClear(){front.blows.clear();}
API void battleEnd(){front.fighters.clear();front.blows.clear();front.over=-1;}
API int battleSaveSize(){field_saved=front.save();return int(field_saved.size());}
API double battleSaveValue(int k){return field_saved.at(std::size_t(k));}
API void battleLoadBegin(){field_incoming.clear();}
API void battleLoadValue(double v){field_incoming.push_back(v);}
API int battleLoadEnd(){return front.load(field_incoming);}

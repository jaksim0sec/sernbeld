#include "game/application/session.hpp"
#include "game/world/surfaces.hpp"
#include "game/character/camera.hpp"
#include <cmath>
#include <algorithm>
#include <limits>
#include <stdexcept>
namespace sb {
namespace {
bool in_range(std::int32_t v) {return v>=-position_limit&&v<=position_limit;}
}
Session::Session(Scene scene,std::uint64_t seed,std::uint64_t secret)
    :scene_(std::move(scene)),seed_(seed),secret_(secret),ledger_(scene_.economy) {
    movement_.x=std::int64_t(scene_.spawn_x)*1000;movement_.z=std::int64_t(scene_.spawn_z)*1000;
    movement_.y=std::llround(terrain_at(scene_,scene_.spawn_x/1000.,scene_.spawn_z/1000.).height*micro);
    entities_.put({player_id,0,player_id,1,1,scene_.spawn_x,millimetres(movement_.y),scene_.spawn_z,true});
    entities_.put({smithy_id,0,0,2,1,0,0,0,true});
    // Generated diagnostic marker; fixed stable identity and independently keyed world seed.
    auto x=static_cast<int>(random_at(seed_,3,1,0)%2001)-1000;
    entities_.put({3,0,0,3,1,x,0,8000,true});
    for(const auto& t:scene_.targets)entities_.put({t.id,0,0,t.kind,1,t.x,t.y,t.z,true});
}
void Session::mark(Entity row) {row.revision=++revision_;entities_.put(row);}
Result Session::step(Move m) {
    if(m.actor!=player_id||!find(m.actor))return Result::invalid_actor;
    if(m.tick!=tick_)return Result::stale_tick;
    if(m.x < -axis_scale||m.x>axis_scale||m.z < -axis_scale||m.z>axis_scale)return Result::invalid_input;
    if(tick_==UINT64_MAX||revision_==UINT64_MAX)return Result::limit;
    Entity p=*find(m.actor);
    advance_locomotion(scene_,movement_,m);
    p.x=millimetres(movement_.x);p.y=millimetres(movement_.y);p.z=millimetres(movement_.z);
    ++tick_;if(scene_.economy.enabled())economy_tick();
    const auto old=find(m.actor);
    if(p.x!=old->x||p.y!=old->y||p.z!=old->z)mark(p);
    return Result::accepted;
}
ResidentView Session::target_view(const TownTarget& t)const{
 const auto& c=scene_.economy;
 if(t.id!=c.worker||!ledger_.job())return resident_at(scene_,t,tick_);
 const auto elapsed=tick_-ledger_.job();
 const auto progress=std::min(c.distance.back(),elapsed*2250/tick_hz);
 const uint64_t d=ledger_.stage()?c.distance.back()-std::min(c.distance.back(),(elapsed-c.travel_ticks)*2250/tick_hz):progress;
 size_t k=std::upper_bound(c.distance.begin(),c.distance.end(),d)-c.distance.begin();
 if(k>=c.route.size())k=c.route.size()-1;
 const auto& a=c.route[k-1];const auto& b=c.route[k];const double len=double(c.distance[k]-c.distance[k-1]),u=double(d-c.distance[k-1])/len;
 const double x=(a[0]+(b[0]-a[0])*u)/1000.,z=(a[2]+(b[2]-a[2])*u)/1000.,sign=ledger_.stage()?-1.:1.;
 return {x,terrain_at(scene_,x,z).height,z,(b[0]-a[0])*2.25*sign/len,(b[2]-a[2])*2.25*sign/len,3,true};
}
void Session::economy_tick(){
 const auto& c=scene_.economy;
 const auto target=[&](Id id)->const TownTarget&{return *std::find_if(scene_.targets.begin(),scene_.targets.end(),[&](const auto& t){return t.id==id;});};
 if(ledger_.job()){
  auto elapsed=tick_-ledger_.job();
  if(!ledger_.stage()&&elapsed>=c.travel_ticks){
   auto v=resident_at(scene_,target(c.vendor),tick_);auto p=c.route.back();
   ledger_.acquire(c,v.mode==2&&std::hypot(v.x-p[0]/1000.,v.z-p[2]/1000.)<=4.);
  }
  if(elapsed>=2*c.travel_ticks)ledger_.finish(c);
  return;
 }
 if(tick_%tick_hz||!c.travel_ticks)return;
 const auto w=resident_at(scene_,target(c.worker),tick_),v=resident_at(scene_,target(c.vendor),tick_);
 if(w.mode!=2||v.mode!=2)return;
 const auto a=c.route.front(),b=c.route.back();
 if(std::hypot(w.x-a[0]/1000.,w.z-a[2]/1000.)>.01||std::hypot(v.x-b[0]/1000.,v.z-b[2]/1000.)>4.)return;
 constexpr uint64_t day=1440*60;
 const auto now=(tick_%day+480*60)%day;
 for(const auto& s:scene_.schedules)if(s.id==c.worker||s.id==c.vendor){
  auto next=day;for(const auto& e:s.events)if(e.minute*60>now){next=e.minute*60;break;}
  if(next-now<2*c.travel_ticks)return;
 }
 ledger_.start_job(c,tick_);
}
Id Session::nearby_gather()const{
 if(!scene_.economy.enabled()||movement_.swimming||movement_.mantle.source||movement_.climb.source||!movement_.ground)return 0;
 Id best=0;double nearest=2.600001;
 for(const auto& n:scene_.economy.nodes)if(ledger_.available(n.id,tick_)){
  const auto dx=n.p[0]/1000.-movement_.x/double(micro),dz=n.p[2]/1000.-movement_.z/double(micro),dy=n.p[1]/1000.-movement_.y/double(micro);
  const auto d=std::hypot(dx,dz);if(d>=nearest||std::abs(dy)>1.)continue;
  Point3 a{movement_.x/double(micro),movement_.y/double(micro)+1.43,movement_.z/double(micro)},dir{dx,dy-.9,dz};
  const auto len=std::hypot(std::hypot(dir[0],dir[2]),dir[1]);
  if(len>.01){for(auto& q:dir)q/=len;if(camera_ray(scene_,a,dir,len)<len-.05)continue;}
  nearest=d;best=n.id;
 }return best;
}
bool Session::economy_command(Id actor,uint64_t tick,uint32_t revision,unsigned op,Id target,uint32_t lot,unsigned quantity,unsigned price){
 const auto& c=scene_.economy;
 if(!c.enabled()||actor!=player_id||tick!=tick_||revision!=ledger_.revision())return false;
 if(op==1){
  if(lot||quantity||price||target!=nearby_gather()||!target)return false;
  for(const auto& n:c.nodes)if(n.id==target)return ledger_.gather(n,tick_,secret_);
  return false;
 }
 if(op!=2&&op!=3)return false;
 const auto* recipient=interact(actor,tick,target);if(!recipient)return false;
 if(target==c.worker&&target_view(*recipient).mode!=2)return false;
 return ledger_.trade(c,target,op==2,lot,quantity,price);
}
const TownTarget* Session::interact(Id actor,std::uint64_t tick,Id id)const {
    if(actor!=player_id||tick!=tick_||!find(actor)||!find(id)||movement_.swimming||movement_.climb.source||movement_.mantle.source)return nullptr;
    auto it=std::find_if(scene_.targets.begin(),scene_.targets.end(),[&](const auto& t){return t.id==id;});
    if(it==scene_.targets.end())return nullptr;
    const Point3 a{movement_.x/double(micro),movement_.y/double(micro)+1.43,movement_.z/double(micro)};
    const auto v=target_view(*it);if(!v.visible)return nullptr;
    const Point3 q{v.x,v.y+1.43,v.z};
    Point3 d{q[0]-a[0],q[1]-a[1],q[2]-a[2]};
    const double distance=std::hypot(std::hypot(d[0],d[2]),d[1]);
    if(distance>3.0||std::abs(d[1])>1.0)return nullptr;
    if(distance>.05){for(auto& n:d)n/=distance;if(camera_ray(scene_,a,d,distance)<distance-.05)return nullptr;}
    return &*it;
}
const TownTarget* Session::nearby_target()const{
    const TownTarget* best=nullptr;double nearest=1e9;
    for(const auto& t:scene_.targets){
        const auto v=target_view(t);if(!v.visible)continue;
        const auto d=std::hypot(movement_.x/double(micro)-v.x,movement_.z/double(micro)-v.z);
        if(d<nearest&&interact(player_id,tick_,t.id)){best=&t;nearest=d;}
    }return best;
}
Id Session::spawn_fixture(std::int32_t x,std::int32_t z) {
    if(!in_range(x)||!in_range(z)||next_id_==UINT64_MAX||revision_==UINT64_MAX||entities_.rows().size()>=4096)return 0;
    auto id=next_id_++;mark({id,0,0,3,1,x,0,z,true});return id;
}
bool Session::erase_fixture(Id id) {
    auto p=find(id);if(!p||p->definition!=3||revision_==UINT64_MAX)return false;
    auto row=*p;row.alive=false;mark(row);return true;
}
std::uint64_t Session::draw(Id id,std::uint32_t domain) {
    if(!find(id)||domain<1||domain>16)throw std::invalid_argument("invalid authority stream");
    auto& count=counters_[{id,domain}];
    if(count==UINT64_MAX)throw std::overflow_error("rng exhausted");
    return random_at(secret_,id,domain,count++);
}
}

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
    :scene_(std::move(scene)),seed_(seed),secret_(secret) {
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
    ++tick_;
    const auto old=find(m.actor);
    if(p.x!=old->x||p.y!=old->y||p.z!=old->z)mark(p);
    return Result::accepted;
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

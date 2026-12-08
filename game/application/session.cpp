#include "game/application/session.hpp"
#include <algorithm>
#include <limits>
#include <stdexcept>
namespace sb {
namespace {
bool in_range(std::int32_t v) {return v>=-position_limit&&v<=position_limit;}
std::uint64_t isqrt(std::uint64_t n) {
    std::uint64_t lo=0,hi=n+1;
    while(hi-lo>1) {auto m=lo+(hi-lo)/2;if(m<=n/m)lo=m;else hi=m;}
    return lo;
}
bool overlaps(std::int32_t x,std::int32_t z,const Box& b) {
    constexpr int radius=300;
    return x+radius>b.minx&&x-radius<b.maxx&&z+radius>b.minz&&z-radius<b.maxz;
}
// Bounded flat-ground V10 proxy fixture, not the legacy traversal implementation.
bool walk(const Scene& s,Entity& p,int x,int z) {
    if(!in_range(x)||!in_range(z)) return false;
    int floor=0;
    for(auto& b:s.boxes)
        if(overlaps(x,z,b)&&b.maxy<=p.y+350&&b.maxy>floor)floor=b.maxy;
    for(auto& b:s.boxes)
        if(overlaps(x,z,b)&&b.maxy>floor&&b.miny<floor+1720)return false;
    p.x=x;p.z=z;p.y=floor;return true;
}
}
Session::Session(Scene scene,std::uint64_t seed,std::uint64_t secret)
    :scene_(std::move(scene)),seed_(seed),secret_(secret) {
    entities_.put({player_id,0,player_id,1,1,0,0,6000,true});
    entities_.put({smithy_id,0,0,2,1,0,0,0,true});
    // Generated diagnostic marker; fixed stable identity and independently keyed world seed.
    auto x=static_cast<int>(random_at(seed_,3,1,0)%2001)-1000;
    entities_.put({3,0,0,3,1,x,0,8000,true});
}
void Session::mark(Entity row) {row.revision=++revision_;entities_.put(row);}
Result Session::step(Move m) {
    if(m.actor!=player_id||!find(m.actor))return Result::invalid_actor;
    if(m.tick!=tick_)return Result::stale_tick;
    if(m.x < -axis_scale||m.x>axis_scale||m.z < -axis_scale||m.z>axis_scale)return Result::invalid_input;
    if(tick_==UINT64_MAX||revision_==UINT64_MAX)return Result::limit;
    Entity p=*find(m.actor);
    const auto sum=std::uint64_t(std::int64_t(m.x)*m.x+std::int64_t(m.z)*m.z);
    auto n=std::max<std::uint64_t>(axis_scale,isqrt(sum)+(isqrt(sum)*isqrt(sum)<sum?1:0));
    const auto speed=m.run?7500:2600;
    auto dx=static_cast<int>(std::int64_t(m.x)*speed/(std::int64_t(n)*tick_hz));
    auto dz=static_cast<int>(-std::int64_t(m.z)*speed/(std::int64_t(n)*tick_hz));
    // Axis fallback only when full motion is blocked; no claim of acceleration/stamina parity.
    if(!walk(scene_,p,p.x+dx,p.z+dz)) {
        walk(scene_,p,p.x+dx,p.z);
        walk(scene_,p,p.x,p.z+dz);
    }
    ++tick_;
    const auto old=find(m.actor);
    if(p.x!=old->x||p.y!=old->y||p.z!=old->z)mark(p);
    return Result::accepted;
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

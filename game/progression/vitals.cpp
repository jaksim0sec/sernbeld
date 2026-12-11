#include "game/progression/vitals.hpp"
#include "game/world/locomotion.hpp"
#include <algorithm>
#include <limits>
#include <istream>
#include <ostream>
namespace sb {
std::array<std::int64_t,3> PlayerProfile::maxima()const{
    std::array<std::int64_t,3> m{60LL*resource_unit+4LL*attributes[0],
        50LL*resource_unit+5LL*attributes[2],
        60LL*resource_unit+2LL*attributes[0]+2LL*attributes[3]};
    for(unsigned i=0;i<m.size();++i)if(overrides[i])m[i]=overrides[i];
    return m;
}
bool PlayerProfile::valid()const{
    for(auto a:attributes)if(a<0)return false;
    for(auto x:overrides)if(x<0)return false;
    for(auto x:maxima())if(x<=0||x>std::numeric_limits<std::int32_t>::max())return false;
    return true;
}
bool PlayerProfile::is_default()const{
    const PlayerProfile d;
    return attributes==d.attributes&&overrides==d.overrides&&!physical_control&&!magic_control;
}
bool PlayerVitals::set_profile(Locomotion& m,const PlayerProfile& p){
    if(!p.valid())return false;
    profile_=p;health_=std::min(health_,max_health());mana_=std::min(mana_,max_mana());
    if(mana_==max_mana())mana_fraction_=0;
    m.stamina_max=max_stamina();m.stamina=std::min(m.stamina,m.stamina_max);
    return true;
}
void PlayerVitals::write_profile(std::ostream& out)const{
    if(profile_.is_default()&&!mana_fraction_)return;
    out<<"SBPROFILE1";for(auto x:profile_.attributes)out<<" "<<x;
    for(auto x:profile_.overrides)out<<" "<<x;
    out<<" "<<profile_.physical_control<<" "<<profile_.magic_control<<" "<<mana_fraction_<<"\n";
}
bool PlayerVitals::read_profile(std::istream& in,Locomotion& m){
    PlayerProfile p;unsigned fraction;
    for(auto& x:p.attributes)if(!(in>>x))return false;
    for(auto& x:p.overrides)if(!(in>>x))return false;
    if(!(in>>p.physical_control>>p.magic_control>>fraction)||fraction>=240||
        (p.is_default()&&!fraction)||!p.valid())return false;
    profile_=p;mana_fraction_=fraction;
    // A missing SBVITAL1 means full HP/MP for this effective profile.
    // The following legacy locomotion row still owns current SP.
    health_=max_health();mana_=max_mana();m.stamina_max=max_stamina();
    return true;
}
bool PlayerVitals::spend(Locomotion& m,std::int32_t mana,std::int32_t stamina){
    if(!alive()||mana<0||stamina<0||mana>mana_||stamina>m.stamina)return false;
    if(mana){mana_-=mana;mana_wait_=72;}
    if(stamina){m.stamina-=stamina;m.wait=48;if(!m.stamina)m.exhausted=true;}
    return true;
}
std::int32_t PlayerVitals::lose_health(std::int32_t amount){
    if(amount<=0||!alive())return 0;
    const auto lost=std::min(health_,amount);health_-=lost;health_wait_=360;return lost;
}
void PlayerVitals::add_momentum(std::int32_t amount){
    if(amount>0&&alive())momentum_+=std::min(resource_max-momentum_,amount);
}
void PlayerVitals::restore_mana(std::int32_t amount){if(amount>0){mana_+=std::min(max_mana()-mana_,amount);if(mana_==max_mana())mana_fraction_=0;}}
void PlayerVitals::tick(bool mana_active){
    if(!alive())return;
    // createCyclePlayerStats fixes HP recovery at 4/s and SP at 25/s.
    // MP is 5*(.5+recovery/20)/s. The original player adapter does
    // not enable the generic momentum decay policy.
    if(health_wait_)--health_wait_;else health_+=std::min(max_health()-health_,8);
    if(mana_active)mana_wait_=72;else if(mana_wait_)--mana_wait_;
    else if(mana_<max_mana()){
        const std::int64_t amount=1200LL+profile_.attributes[1]+mana_fraction_;
        mana_+=static_cast<std::int32_t>(std::min<std::int64_t>(max_mana()-mana_,amount/240));
        mana_fraction_=mana_==max_mana()?0:static_cast<unsigned>(amount%240);
    }
}
bool PlayerVitals::pristine()const{
    return health_==max_health()&&mana_==max_mana()&&!momentum_&&!health_wait_&&!mana_wait_&&!mana_fraction_;
}
void PlayerVitals::write(std::ostream& out)const{
    if(!pristine())out<<"SBVITAL1 "<<health_<<" "<<mana_<<" "<<momentum_<<" "<<health_wait_<<" "<<mana_wait_<<"\n";
}
bool PlayerVitals::read(std::istream& in){
    PlayerVitals candidate=*this;
    if(!(in>>candidate.health_>>candidate.mana_>>candidate.momentum_>>candidate.health_wait_>>candidate.mana_wait_)||
       candidate.health_<0||candidate.health_>candidate.max_health()||candidate.mana_<0||candidate.mana_>candidate.max_mana()||
       (candidate.mana_==candidate.max_mana()&&candidate.mana_fraction_)||
       candidate.momentum_<0||candidate.momentum_>resource_max||candidate.health_wait_>360||candidate.mana_wait_>72||
       candidate.pristine())return false;
    *this=candidate;return true;
}
}

#include "game/progression/vitals.hpp"
#include "game/world/locomotion.hpp"
#include <algorithm>
#include <istream>
#include <ostream>
namespace sb {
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
void PlayerVitals::restore_mana(std::int32_t amount){if(amount>0)mana_+=std::min(resource_max-mana_,amount);}
void PlayerVitals::tick(bool mana_active){
    if(!alive())return;
    // Original default player: HP 4/s after 6s, MP 5/s after 1.2s,
    // momentum decay 160/(10+willpower)=8/s at default willpower 10.
    if(health_wait_)--health_wait_;else health_=std::min(resource_max,health_+8);
    // A paid cast holds the original recovery delay through its final tick.
    if(mana_active)mana_wait_=72;else if(mana_wait_)--mana_wait_;else mana_=std::min(resource_max,mana_+10);
    momentum_=std::max(0,momentum_-16);
}
bool PlayerVitals::pristine()const{
    return health_==resource_max&&mana_==resource_max&&!momentum_&&!health_wait_&&!mana_wait_;
}
void PlayerVitals::write(std::ostream& out)const{
    if(!pristine())out<<"SBVITAL1 "<<health_<<" "<<mana_<<" "<<momentum_<<" "<<health_wait_<<" "<<mana_wait_<<"\n";
}
bool PlayerVitals::read(std::istream& in){
    PlayerVitals candidate;
    if(!(in>>candidate.health_>>candidate.mana_>>candidate.momentum_>>candidate.health_wait_>>candidate.mana_wait_)||
       candidate.health_<0||candidate.health_>resource_max||candidate.mana_<0||candidate.mana_>resource_max||
       candidate.momentum_<0||candidate.momentum_>resource_max||candidate.health_wait_>360||candidate.mana_wait_>72||
       candidate.pristine())return false;
    *this=candidate;return true;
}
}

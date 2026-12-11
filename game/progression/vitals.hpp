#pragma once
#include <cstdint>
#include <array>
#include <iosfwd>
namespace sb {
struct Locomotion;
// Default original player profile: 100 HP/MP/SP, 0 momentum, attributes 10.
// SP remains exclusively in Locomotion (1/120 unit); the other resources
// use the same integer unit. No new progression or balance policy.
constexpr std::int32_t resource_unit=120,resource_max=100*resource_unit;
// Attributes, overrides and resources share the existing 1/120 unit.
// Zero override means the original derived maximum. The storage range,
// not a new gameplay attribute cap, is enforced before accepting a profile.
struct PlayerProfile {
    std::array<std::int32_t,5> attributes{1200,1200,1200,1200,1200}; // vitality, recovery, intellect, willpower, luck
    std::array<std::int32_t,3> overrides{}; // HP, MP, SP
    unsigned physical_control=0,magic_control=0;
    std::array<std::int64_t,3> maxima() const;
    bool valid() const;
    bool is_default() const;
};
class PlayerVitals {
    PlayerProfile profile_;
    // Remainder of the original MP recovery rate in 1/240 resource units.
    unsigned mana_fraction_=0;
    std::int32_t health_=resource_max,mana_=resource_max,momentum_=0;
    std::uint32_t health_wait_=0,mana_wait_=0;
public:
    const PlayerProfile& profile() const{return profile_;}
    std::int32_t max_health()const{return static_cast<std::int32_t>(profile_.maxima()[0]);}
    std::int32_t max_mana()const{return static_cast<std::int32_t>(profile_.maxima()[1]);}
    std::int32_t max_stamina()const{return static_cast<std::int32_t>(profile_.maxima()[2]);}
    double intellect()const{return profile_.attributes[2]/double(resource_unit);}
    bool set_profile(Locomotion&,const PlayerProfile&);
    void write_profile(std::ostream&)const;
    bool read_profile(std::istream&,Locomotion&);
    std::int32_t health()const{return health_;}
    std::int32_t mana()const{return mana_;}
    std::int32_t momentum()const{return momentum_;}
    bool alive()const{return health_>0;}
    // Trusted skill executor supplies validated costs, never a host request.
    bool spend(Locomotion&,std::int32_t mana,std::int32_t stamina);
    std::int32_t lose_health(std::int32_t);
    void add_momentum(std::int32_t);
    void restore_mana(std::int32_t);
    void tick(bool mana_active=false);
    bool pristine()const;
    void write(std::ostream&)const;
    bool read(std::istream&);
};
}

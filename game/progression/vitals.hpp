#pragma once
#include <cstdint>
#include <iosfwd>
namespace sb {
struct Locomotion;
// Default original player profile: 100 HP/MP/SP, 0 momentum, attributes 10.
// SP remains exclusively in Locomotion (1/120 unit); the other resources
// use the same integer unit. No new progression or balance policy.
constexpr std::int32_t resource_unit=120,resource_max=100*resource_unit;
class PlayerVitals {
    std::int32_t health_=resource_max,mana_=resource_max,momentum_=0;
    std::uint32_t health_wait_=0,mana_wait_=0;
public:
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

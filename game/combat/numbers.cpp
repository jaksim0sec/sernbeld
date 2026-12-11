#include "game/combat/numbers.hpp"
#include "game/progression/vitals.hpp"
#include <algorithm>
#include <cmath>
#include <limits>
namespace sb {
std::optional<std::int32_t> attack_power(double base,std::int32_t mana,double intellect,std::int32_t momentum){
    if(!std::isfinite(base)||!std::isfinite(intellect)||base<0||mana<0||intellect<0||momentum<0||momentum>resource_max)return std::nullopt;
    const double factor=mana==0?1.:std::log2(2.+(mana/double(resource_unit))*((double(intellect)+10.)/20.)/10.);
    const double power=base*factor*(1.+momentum/(400.*resource_unit));
    if(!std::isfinite(power)||power>std::numeric_limits<std::int32_t>::max())return std::nullopt;
    return static_cast<std::int32_t>(std::llround(power));
}
std::optional<DamageResult> damage_result(std::int32_t damage,std::int32_t hp,std::int32_t maximum){
    if(damage<0||hp<0||maximum<=0||hp>maximum)return std::nullopt;
    const auto lost=std::min(damage,hp);
    Reaction r=Reaction::none;
    if(lost){
        const std::int64_t lhs=40LL*damage,sum=std::int64_t(maximum)+hp;
        r=damage>=hp?Reaction::fatal:lhs>=7*sum?Reaction::blast:lhs>=3*sum?Reaction::heavy:Reaction::hit;
    }
    return DamageResult{lost,hp-lost,r};
}
}

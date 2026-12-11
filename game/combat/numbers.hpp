#pragma once
#include <cstdint>
#include <optional>
namespace sb {
// Pure numeric subset of src/core/combat-numbers.js. Inputs and results
// are in 1/120 resource units except intellect (attribute units). Base power
// may include a fractional fixed-point unit before final damage rounding.
// No new critical or mitigation policy is enabled here.
enum class Reaction {none,hit,heavy,blast,fatal};
struct DamageResult {
    std::int32_t damage=0,remaining=0;
    Reaction reaction=Reaction::none;
};
std::optional<std::int32_t> attack_power(double base,std::int32_t mana,double intellect,std::int32_t momentum);
std::optional<DamageResult> damage_result(std::int32_t damage,std::int32_t hp,std::int32_t maximum);
}

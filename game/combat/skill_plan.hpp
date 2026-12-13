#pragma once
#include <array>
#include <cstdint>
#include <optional>
#include <vector>
namespace sb {
// Immutable definition is supplied by the registered executor, not by the host.
// Timings in milliseconds; speed and power are quarters (3,4,5).
struct SkillFragment {
    unsigned id=0,stamina=0,start_ms=0,interval_ms=0,recovery_ms=0,min_mana=0;
};
struct SkillBlock {
    unsigned fragment=0,share=0,repeat=0,speed=0,power=0,slot=0,nature=0;
};
struct SkillConfig {
    unsigned count=0,mana=0;
    bool last_only=false;
    std::array<SkillBlock,3> blocks{};
};
struct SkillActor {
    unsigned stamina=0,mana=0,max_mana=0,physical_control=0;
};
struct SkillStage {
    unsigned at=0,fragment=0,power=0,speed=0,mana=0,nature=0,action_index=0,begin=0,cue=0; // absolute ground-cue tick, zero for actions without a cue
};
struct SkillPlan {
    unsigned duration=0,stamina=0,mana=0;
    std::vector<SkillStage> stages;
    bool source_split=false; // Only when a legacy save would rebuild different allocations.
};
enum class ManaSplit { source, legacy_save };
std::optional<SkillPlan> compile_skill(const SkillConfig&,const SkillActor&,const std::vector<SkillFragment>&,ManaSplit=ManaSplit::source);
SkillConfig single_thrust(unsigned mana);
// Stable IDs: 1 procedural thrust; 2 authored Nova; 3 authored Thunder.
// A nonzero equipment profile is provided by immutable scene data, not a cast.
const std::vector<SkillFragment>& encounter_skill_catalog(unsigned equipment=0);
inline constexpr unsigned training_wand_profile=1,nova_fragment=2,thunder_fragment=3;
double authored_mana_scale(unsigned mana);
// Source authored forward root progress, sampled in committed tick time.
double authored_root_distance(unsigned fragment,unsigned tick,unsigned speed);
}

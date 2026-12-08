#pragma once
#include "game/contracts/authority.hpp"
#include "game/combat/skill_plan.hpp"
#include <cstdint>
#include <string>
#include <iosfwd>
namespace sb {
constexpr Id encounter_actor=4;
constexpr unsigned encounter_bone_item=7;
// Source-authored single creature and bounded terrain slice. Immutable
// definition is exported from the original site, profile and motion assets.
struct EncounterDefinition {
    std::string identity;
    std::int32_t x=0,y=0,z=0,minx=0,minz=0,maxx=0,maxz=0;
    std::int32_t health=0,speed=0,range=0,power=0,height=0;
    std::uint32_t opening=0,contact=0,duration=0,cooldown=0;
    std::int32_t player_power=0,player_range=0,player_cost=0;
    std::uint32_t player_contact=0,player_duration=0;
    bool enabled()const{return !identity.empty();}
};
struct EncounterState {
    std::int32_t health=0;
    std::uint64_t player_start=0,enemy_start=0,enemy_ready=0;
    // Zero means idle; timestamps use tick+1 so tick zero is representable.
    bool player_resolved=false,enemy_resolved=false;
    std::int32_t paid_mana=0;
    bool collected=false;
    // Empty config preserves SBENCOUNTER1 for the legacy single-thrust UI.
    // The compiled plan is derived from validated configuration on restore.
    SkillConfig config;
    SkillPlan plan;
    unsigned cast_duration(const EncounterDefinition& d)const{return config.count?plan.duration:d.player_duration;}
    double visual_phase(std::uint64_t tick,const EncounterDefinition&)const;
    void write(std::ostream&)const;
    bool read(std::istream&,const EncounterDefinition&,std::uint64_t tick);
};
}

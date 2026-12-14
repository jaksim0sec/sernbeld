#pragma once
#include "game/contracts/authority.hpp"
#include "game/combat/skill_plan.hpp"
#include "game/character/encounter_gait.hpp"
#include "game/character/encounter_pose.hpp"
#include <memory>
#include <optional>
#include <cstdint>
#include <array>
#include <string>
#include <iosfwd>
#include <vector>
namespace sb {
constexpr Id encounter_actor=4;
constexpr unsigned encounter_bone_item=7;
// Immutable actor definition exported from an original source profile and placement.
struct EncounterActorDefinition {
    std::string identity;
    std::int32_t x=0,y=0,z=0;
    std::int32_t health=0,speed=0,range=0,power=0,height=0;
    std::uint32_t opening=0,contact=0,duration=0,cooldown=0;
    std::int32_t radius=230;
};
struct EncounterDefinition : EncounterActorDefinition {
    std::int32_t minx=0,minz=0,maxx=0,maxz=0;
    std::vector<EncounterActorDefinition> others;
    std::int32_t player_power=0,player_range=0,player_cost=0;
    std::uint32_t player_contact=0,player_duration=0;
    // Immutable preview loadout; production inventory integration remains separate.
    unsigned equipment=0;
    // Optional immutable authored rig samples (actor-local micrometres).
    std::vector<std::array<std::int32_t,6>> pose_contact;
    std::vector<std::array<std::int32_t,2>> pose_root; // cumulative requested local micrometres
    // Pre-support local ankle XZ and lowest sole Y per side, then pelvis parent Y scale (millionths).
    std::vector<std::array<std::int32_t,7>> pose_support;
    std::shared_ptr<const EncounterPoseModel> live_pose_model;
    std::vector<EncounterRigidPart> live_pose_parts;
    bool enabled()const{return !identity.empty();}
    Id roster_end()const{return enabled()?encounter_actor+1+others.size():encounter_actor;}
    const EncounterActorDefinition* definition(Id id)const{
        if(id<encounter_actor||id>=roster_end())return nullptr;
        return id==encounter_actor?static_cast<const EncounterActorDefinition*>(this):&others[id-encounter_actor-1];
    }
};
// Source slash fixture uses the authored active phase, not one contact tick.
struct Scene;
// Source supportFeet adjustment relative to flat pose, evaluated at actual world terrain.
double encounter_pose_support(const Scene&,std::array<double,3> actor,std::array<double,3> heading,std::uint64_t elapsed);
unsigned encounter_contact_end(const EncounterActorDefinition&);
bool encounter_contact_active(const EncounterActorDefinition&,std::uint64_t elapsed);
struct EncounterEnemyState {
    std::int32_t health=0;
    std::uint64_t enemy_start=0,enemy_ready=0;
    bool enemy_resolved=false,collected=false;
    // Optional committed orientation for the sampled source pose scene.
    // Zero pair retains the pre-heading checkpoint behavior.
    std::int32_t pose_heading_x=0,pose_heading_z=0;
    // Live source clock and prior-update admission inputs. Old checkpoints
    // without these inputs remain readable; no invented pre-cast history.
    std::optional<EncounterGait> gait,gait_entry;
    bool has_pose_heading()const{return pose_heading_x||pose_heading_z;}
    void clear_pose_heading(){pose_heading_x=pose_heading_z=0;gait_entry.reset();}
    bool valid(const EncounterActorDefinition&,std::uint64_t tick)const;
};
struct CastWeapon {
    // Unbound means the historical immutable preview loadout.
    bool bound=false;
    std::uint32_t record=0;
    std::int32_t power=0,reach=0;
    unsigned catalog=0;
};
struct EncounterState : EncounterEnemyState {
    std::uint64_t player_start=0;
    // Zero means idle; timestamps use tick+1 so tick zero is representable.
    bool player_resolved=false;
    std::int32_t paid_mana=0;
    // Empty config preserves SBENCOUNTER1 for the legacy single-thrust UI.
    // The compiled plan is derived from validated configuration on restore.
    SkillConfig config;
    SkillPlan plan;
    CastWeapon weapon;
    unsigned released_mask=0;
    unsigned scheduled_mask(std::uint64_t tick)const;
    unsigned unreleased_mana()const;
    bool authored()const;
    unsigned cast_duration(const EncounterDefinition& d)const{return config.count?plan.duration:d.player_duration;}
    double visual_phase(std::uint64_t tick,const EncounterDefinition&)const;
    void write(std::ostream&,std::uint64_t tick)const;
    bool read(std::istream&,const EncounterDefinition&,std::uint64_t tick,SkillActor actor={100,100,100,0});
};
}

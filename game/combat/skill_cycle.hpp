#pragma once
#include "game/combat/skill_plan.hpp"
#include <cstdint>
#include <istream>
#include <optional>
#include <ostream>
#include <vector>
namespace sb {
// Source src/core/skill-cycle.js. A cycle selects the next paid slot only;
// payment, timing, contact and refunds stay with the paid stage executor.
// Fragment IDs follow encounter_skill_catalog: 1 thrust, 2 Nova, 3 Thunder.
struct CycleSlot {
    unsigned fragment=0,mana_per_repeat=0,repeat=0,nature=0;
    unsigned mana()const{return mana_per_repeat*repeat;}
    bool operator==(const CycleSlot& o)const{return fragment==o.fragment&&mana_per_repeat==o.mana_per_repeat&&repeat==o.repeat&&nature==o.nature;}
};
// Source cycleFragmentProfile: provisional paid-cycle bounds per fragment.
struct CyclePolicy {unsigned min_mana=0,max_mana=0,max_repeat=0;};
std::optional<CyclePolicy> cycle_fragment_profile(unsigned fragment);
// Source cycleCapacity: floor(40 + 2 * intellect), intellect in 1/120 units.
unsigned cycle_capacity(std::int32_t intellect_units);
// Live actor projection used by validateCycle (source cycleActorFromStats).
struct CycleActor {std::int32_t max_mana=0,intellect=0;unsigned physical_control=0;};
// Stored validation (source validateStoredCycle) has no actor or weapon context.
bool valid_stored_cycle(const std::vector<CycleSlot>&);
// Live validation (source validateCycle): production fragment for the current
// equipment catalog, per-slot max mana, mastery repeat limit and capacity.
bool valid_live_cycle(const std::vector<CycleSlot>&,const CycleActor&,const std::vector<SkillFragment>& catalog);
// Source slotSkillConfig: one physical block, speed/power 1, even distribution.
SkillConfig cycle_slot_config(const CycleSlot&);
bool same_skill_config(const SkillConfig&,const SkillConfig&);
struct SkillCycle {
    std::vector<CycleSlot> slots;
    unsigned cursor=0;
    // The active paid plan was started by cast() and therefore has a release
    // callback: unreleased mana is refunded at completion (source createPaidRunner).
    bool casting=false;
    bool equipped()const{return !slots.empty();}
    // Slot that started the active cast. The cursor advances once at the
    // first committed release, so a released cast points one slot ahead.
    unsigned casting_index(unsigned released_mask)const{
        return released_mask?unsigned((cursor+slots.size()-1)%slots.size()):cursor;
    }
    void write(std::ostream&)const;
    bool read(std::istream&);
};
}

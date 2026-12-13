#pragma once
#include "game/combat/skill_plan.hpp"
#include <cstdint>
#include <map>
#include <string>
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
// A legacy draft preserves the rational cost even when it needs editing.
// Only a warning-free, live-valid draft exposes ready-to-bind slots.
struct LegacyCycleSlot {
    unsigned fragment,total_mana,repeat,nature;
    bool last_only,reset_modifiers;
    bool uneven()const{return repeat&&total_mana%repeat;}
};
struct LegacyCyclePreview {
    std::vector<LegacyCycleSlot> draft;
    std::vector<CycleSlot> ready;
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
// Source gameplay worldEquipment model accepted as a cycle equipment context:
// 1 sword, 2 greatsword, 3 bow, 4 wand. Zero: the item gives no equipment key.
unsigned cycle_weapon_type(const std::string& definition);
// Source skill-library compatible(): every slot fragment allows the weapon type.
bool cycle_compatible(const std::vector<CycleSlot>&,unsigned weapon_type);
// Source SkillLibrary.equippedSkillCycles + Combat.cycleFor. A cycle is bound
// to one durable weapon record (the source equipmentKey). The loaded cycle is
// reloaded, with its cursor reset, whenever the bound entry for the current
// equipment key changes and no paid plan is active.
struct CycleEntry {
    std::u16string id,name;
    unsigned type=0;
    std::vector<CycleSlot> slots;
};
bool valid_cycle_entry(const CycleEntry&);
struct CycleBinding {
    std::size_t entry=0; // 1-based in insertion order, zero for an anonymous SBCYCLE1 binding.
    std::vector<CycleSlot> direct;
};
struct SkillCycle {
    std::vector<CycleEntry> entries;
    std::map<std::uint32_t,CycleBinding> bindings;
    // Weapon record whose bound cycle is loaded; zero means no loaded cycle.
    std::uint32_t loaded=0;
    unsigned cursor=0;
    // The active paid plan was started by cast() and therefore has a release
    // callback: unreleased mana is refunded at completion (source createPaidRunner).
    bool casting=false;
    bool equipped()const{return loaded!=0;}
    const std::vector<CycleSlot>& slots()const{
        const auto& b=bindings.at(loaded);
        return b.entry?entries.at(b.entry-1).slots:b.direct;
    }
    // Slot that started the active cast. The cursor advances once at the
    // first committed release, so a released cast points one slot ahead.
    unsigned casting_index(unsigned released_mask)const{
        const auto n=slots().size();
        return released_mask?unsigned((cursor+n-1)%n):cursor;
    }
    void write(std::ostream&)const;
    // Structural read; record ownership and weapon types are checked by Session.
    bool read(std::istream&,std::size_t weapon_count,bool named);
};
}

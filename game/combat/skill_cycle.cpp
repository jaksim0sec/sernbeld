#include "game/combat/skill_cycle.hpp"
#include "game/progression/vitals.hpp"
#include <algorithm>
#include <limits>
namespace sb {
namespace {
// Representation bound for canonical restore only. Live validation is
// bounded by the source capacity rule; the source has no separate slot cap.
constexpr std::size_t max_cycle_slots=1024;
constexpr unsigned max_nature=6;
}
std::optional<CyclePolicy> cycle_fragment_profile(unsigned fragment){
    // skill-fragments.js cycleProfiles: thrust, wand.nova, wand.thunder.
    switch(fragment){
        case 1:return CyclePolicy{4,12,3};
        case nova_fragment:return CyclePolicy{38,65,1};
        case thunder_fragment:return CyclePolicy{28,55,1};
        default:return std::nullopt;
    }
}
unsigned cycle_capacity(std::int32_t intellect){
    if(intellect<0)return 0;
    // floor(40 + 2 * intellect / resource_unit) without a binary float step.
    return 40u+unsigned(std::int64_t(intellect)*2/resource_unit);
}
namespace {
bool valid_slot(const CycleSlot& s){
    const auto p=cycle_fragment_profile(s.fragment);
    return p&&s.mana_per_repeat>=p->min_mana&&s.mana_per_repeat<=p->max_mana&&
           s.repeat>=1&&s.repeat<=p->max_repeat&&s.nature<=max_nature;
}
}
bool valid_stored_cycle(const std::vector<CycleSlot>& slots){
    return !slots.empty()&&slots.size()<=max_cycle_slots&&std::all_of(slots.begin(),slots.end(),valid_slot);
}
bool valid_live_cycle(const std::vector<CycleSlot>& slots,const CycleActor& actor,const std::vector<SkillFragment>& catalog){
    if(!valid_stored_cycle(slots)||actor.max_mana<0||actor.intellect<0)return false;
    const unsigned repeat_limit=std::min(3u,1u+std::min(2u,actor.physical_control));
    std::uint64_t used=0;
    for(const auto& s:slots){
        if(std::none_of(catalog.begin(),catalog.end(),[&](const auto& f){return f.id==s.fragment;}))return false;
        const std::int64_t cost=std::int64_t(s.mana())*resource_unit;
        if(cost>actor.max_mana||s.repeat>repeat_limit)return false;
        used+=s.mana();
    }
    return used<=cycle_capacity(actor.intellect);
}
SkillConfig cycle_slot_config(const CycleSlot& s){
    SkillConfig c;c.count=1;c.mana=s.mana();c.last_only=false;
    c.blocks[0]={s.fragment,100,s.repeat,4,4,0,s.nature};
    return c;
}
bool same_skill_config(const SkillConfig& a,const SkillConfig& b){
    if(a.count!=b.count||a.mana!=b.mana||a.last_only!=b.last_only)return false;
    for(unsigned i=0;i<a.blocks.size();++i){
        const auto& x=a.blocks[i];const auto& y=b.blocks[i];
        if(x.fragment!=y.fragment||x.share!=y.share||x.repeat!=y.repeat||x.speed!=y.speed||
           x.power!=y.power||x.slot!=y.slot||x.nature!=y.nature)return false;
    }
    return true;
}
unsigned cycle_weapon_type(const std::string& d){
    if(d=="training_sword"||d=="skeleton_soldier_sword")return 1;
    if(d=="training_greatsword")return 2;
    if(d=="training_bow"||d=="skeleton_archer_bow")return 3;
    if(d=="training_wand"||d=="skeleton_mage_staff"||d=="skeleton_king_open_grimoire")return 4;
    return 0;
}
bool cycle_compatible(const std::vector<CycleSlot>& slots,unsigned type){
    // skill-fragments.js weaponTypes: thrust [], wand.nova/wand.thunder ["wand"].
    return type&&std::all_of(slots.begin(),slots.end(),[&](const auto& s){return s.fragment==1||type==4;});
}
void SkillCycle::write(std::ostream& out)const{
    if(bindings.empty())return;
    out<<"SBCYCLE1 "<<bindings.size()<<" "<<loaded<<" "<<cursor<<" "<<casting<<"\n";
    for(const auto& [record,slots]:bindings){
        out<<record<<" "<<slots.size();
        for(const auto& s:slots)out<<" "<<s.fragment<<" "<<s.mana_per_repeat<<" "<<s.repeat<<" "<<s.nature;
        out<<"\n";
    }
}
bool SkillCycle::read(std::istream& in,std::size_t weapon_count){
    std::size_t count=0;SkillCycle next;
    if(!(in>>count>>next.loaded>>next.cursor>>next.casting)||!count||count>weapon_count)return false;
    for(std::size_t i=0;i<count;++i){
        std::uint32_t record;std::size_t n;
        if(!(in>>record>>n)||!record||!n||n>max_cycle_slots||(!next.bindings.empty()&&record<=next.bindings.rbegin()->first))return false;
        std::vector<CycleSlot> slots(n);
        for(auto& s:slots)if(!(in>>s.fragment>>s.mana_per_repeat>>s.repeat>>s.nature))return false;
        if(!valid_stored_cycle(slots))return false;
        next.bindings.emplace(record,std::move(slots));
    }
    if(next.loaded?(!next.bindings.count(next.loaded)||next.cursor>=next.bindings.at(next.loaded).size()):(next.cursor||next.casting))return false;
    *this=std::move(next);return true;
}
}

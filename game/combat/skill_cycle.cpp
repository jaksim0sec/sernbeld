#include "game/combat/skill_cycle.hpp"
#include "game/progression/vitals.hpp"
#include <algorithm>
#include <set>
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
namespace {
// JS length is UTF-16 code units. Decimal units keep canonical saves ASCII,
// including names with spaces, quotes, newlines and supplementary characters.
void write_text(std::ostream& out,const std::u16string& text){
    out<<text.size();
    for(auto c:text)out<<" "<<unsigned(c);
}
bool read_text(std::istream& in,std::u16string& text){
    unsigned n;if(!(in>>n)||!n||n>64)return false;
    text.resize(n);
    for(auto& c:text){unsigned unit;if(!(in>>unit)||unit>65535)return false;c=char16_t(unit);}
    return true;
}
void write_slots(std::ostream& out,const std::vector<CycleSlot>& slots){
    out<<slots.size();
    for(const auto& s:slots)out<<" "<<s.fragment<<" "<<s.mana_per_repeat<<" "<<s.repeat<<" "<<s.nature;
    out<<"\n";
}
bool read_slots(std::istream& in,std::vector<CycleSlot>& slots){
    std::size_t n;if(!(in>>n)||!n||n>max_cycle_slots)return false;
    slots.resize(n);
    for(auto& s:slots)if(!(in>>s.fragment>>s.mana_per_repeat>>s.repeat>>s.nature))return false;
    return valid_stored_cycle(slots);
}
}
bool valid_cycle_entry(const CycleEntry& e){
    constexpr auto spaces=u" \t\r\n\v\f\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff";
    return !e.id.empty()&&e.id.size()<=64&&e.id!=u"__proto__"&&e.name.size()<=64&&
        e.name.find_first_not_of(spaces)!=std::u16string::npos&&valid_stored_cycle(e.slots)&&
        e.type<=4&&cycle_compatible(e.slots,e.type);
}
void SkillCycle::write(std::ostream& out)const{
    if(entries.empty()&&bindings.empty())return;
    if(entries.empty())out<<"SBCYCLE1 ";
    else{
        out<<"SBCYCLE2 "<<entries.size()<<"\n";
        for(const auto& e:entries){
            write_text(out,e.id);out<<" ";write_text(out,e.name);out<<" "<<e.type<<" ";write_slots(out,e.slots);
        }
    }
    out<<bindings.size()<<" "<<loaded<<" "<<cursor<<" "<<casting<<"\n";
    for(const auto& [record,b]:bindings){
        out<<record<<" ";
        if(!entries.empty())out<<b.entry<<(b.entry?"\n":" ");
        if(!b.entry)write_slots(out,b.direct);
    }
}
bool SkillCycle::read(std::istream& in,std::size_t weapon_count,bool named){
    std::size_t count=0;SkillCycle next;
    if(named){
        std::set<std::u16string> ids;
        if(!(in>>count)||!count)return false;
        for(std::size_t i=0;i<count;++i){
            CycleEntry e;
            if(!read_text(in,e.id)||!ids.insert(e.id).second||!read_text(in,e.name)||
               !(in>>e.type)||!read_slots(in,e.slots)||!valid_cycle_entry(e))return false;
            next.entries.push_back(std::move(e));
        }
    }
    if(!(in>>count>>next.loaded>>next.cursor>>next.casting)||(!count&&!named)||count>weapon_count)return false;
    for(std::size_t i=0;i<count;++i){
        std::uint32_t record;CycleBinding b;
        if(!(in>>record)||!record||(!next.bindings.empty()&&record<=next.bindings.rbegin()->first))return false;
        if(named&&(!(in>>b.entry)||b.entry>next.entries.size()))return false;
        if(!b.entry&&!read_slots(in,b.direct))return false;
        next.bindings.emplace(record,std::move(b));
    }
    if(next.loaded?(!next.bindings.count(next.loaded)||next.cursor>=next.slots().size()):(next.cursor||next.casting))return false;
    *this=std::move(next);return true;
}
}

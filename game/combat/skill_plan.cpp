#include "game/combat/skill_plan.hpp"
#include <algorithm>
#include <numeric>
namespace sb {
namespace {
unsigned ceil_div(unsigned n,unsigned d){return (n+d-1)/d;}
}
const std::vector<SkillFragment>& encounter_skill_catalog(unsigned equipment){
    // Current registered procedural executor only. Source conformance fixture
    // checks these definitions against skill-fragments.js / skill-engine.js.
    static const std::vector<SkillFragment> catalog{{1,8,300,450,250,0}};
    // Source authored duration = Recover start + remainder / 1.25.
    // At is the effect release event; begin is the original runner's step.
    // Interval and start+recovery both equal the compressed clip duration.
    static const std::vector<SkillFragment> wand{{1,8,300,450,250,0},{nova_fragment,8,410,1284,874,1},{thunder_fragment,8,420,1160,740,1}};
    return equipment==training_wand_profile?wand:catalog;
}
double authored_mana_scale(unsigned mana){return mana?std::min(3.,.5+mana/25.):0.;}
SkillConfig single_thrust(unsigned mana){
    SkillConfig c;c.count=1;c.mana=mana;c.blocks[0]={1,100,1,4,4,0,0};return c;
}
std::optional<SkillPlan> compile_skill(const SkillConfig& c,const SkillActor& actor,const std::vector<SkillFragment>& catalog){
    if(!c.count||c.count>3||c.mana>actor.mana||c.mana>actor.max_mana||c.mana>100||
       (c.last_only&&c.count!=1))return std::nullopt;
    std::array<const SkillFragment*,3> fragments{};
    std::array<unsigned,3> alloc{},remainder{},priority{0,1,2};
    unsigned share=0,allocated=0,used_slots=0;
    SkillPlan p;p.mana=c.mana;
    for(unsigned i=0;i<c.count;++i){
        const auto& b=c.blocks[i];
        if(!b.fragment||b.share>100||!b.repeat||b.repeat>std::min(3u,1u+std::min(actor.physical_control,2u))||
           b.speed<3||b.speed>5||b.power<3||b.power>5||(!actor.physical_control&&b.speed>4)||
           b.slot>=3||(used_slots&(1u<<b.slot))||b.nature>6)return std::nullopt;
        used_slots|=1u<<b.slot;share+=b.share;
        const auto it=std::find_if(catalog.begin(),catalog.end(),[&](auto f){return f.id==b.fragment;});
        if(it==catalog.end()||it->stamina>100||it->start_ms>10000||!it->interval_ms||
           it->interval_ms>10000||!it->recovery_ms||it->recovery_ms>10000||it->min_mana>100)return std::nullopt;
        fragments[i]=&*it;
        p.stamina+=ceil_div(it->stamina*b.repeat*b.power*b.speed*b.speed,64);
        alloc[i]=c.mana*b.share/100;remainder[i]=c.mana*b.share%100;allocated+=alloc[i];
    }
    if(share!=100||p.stamina>actor.stamina)return std::nullopt;
    std::stable_sort(priority.begin(),priority.begin()+c.count,[&](auto a,auto b){return remainder[a]>remainder[b];});
    for(unsigned i=0;i<c.mana-allocated;++i)++alloc[priority[i]];
    // 1/15 ms is exactly divisible by every supported quarter-speed ratio.
    // Round only at the committed tick boundary, not each block separately.
    unsigned offset=0;
    for(unsigned i=0;i<c.count;++i){
        const auto& b=c.blocks[i];const auto& f=*fragments[i];const unsigned scale=60/b.speed;
        if(alloc[i]<f.min_mana*b.repeat||(c.last_only&&b.repeat>1&&f.min_mana))return std::nullopt;
        for(unsigned j=0;j<b.repeat;++j){
            const auto mana=c.last_only?(j+1==b.repeat?alloc[i]:0):alloc[i]/b.repeat+(j<alloc[i]%b.repeat);
            const auto at=ceil_div((offset+(f.start_ms+f.interval_ms*j)*scale)*60,15000);
            if(!p.stages.empty()&&at<=p.stages.back().at)return std::nullopt;
            const auto begin=ceil_div((offset+f.interval_ms*j*scale)*60,15000);
            p.stages.push_back({at,b.fragment,b.power,b.speed,mana,b.nature,i,begin});
        }
        offset+=(f.start_ms+f.interval_ms*(b.repeat-1)+f.recovery_ms)*scale;
    }
    p.duration=ceil_div(offset*60,15000);
    if(p.stages.empty()||p.duration<=p.stages.back().at)return std::nullopt;
    return p;
}
}

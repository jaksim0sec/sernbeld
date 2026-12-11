#include "game/combat/skill_plan.hpp"
#include <algorithm>
#include <numeric>
#include <limits>
#include "game/progression/vitals.hpp"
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
namespace {
struct RootKey {double t,z;unsigned ease;};
constexpr RootKey nova_keys[]={{0,0,1},{.28,0,1},{.4,.06,0},{.62,.06,2},{1.05,.04,1},{1.45,.04,1}};
constexpr RootKey thunder_keys[]={{0,0,1},{.3,-.02,1},{.42,.1,0},{.58,.11,2},{1.3,.12,1}};
double sample_root(const RootKey* k,unsigned n,double t){
    if(t<=k[0].t)return k[0].z;if(t>=k[n-1].t)return k[n-1].z;
    unsigned i=0;while(i<n-2&&t>k[i+1].t)++i;
    const auto& a=k[i?i-1:i];const auto& b=k[i];const auto& c=k[i+1];const auto& d=k[std::min(i+2,n-1)];
    const double dt=c.t-b.t;double u=(t-b.t)/dt;
    if(c.ease==1)u=u*u*(3-2*u);else if(c.ease==2)u=1-(1-u)*(1-u);
    double m1=&a==&b?0:(c.z-a.z)/(c.t-a.t)*dt,m2=&d==&c?0:(d.z-b.z)/(d.t-b.t)*dt;
    if((b.z-a.z)*(c.z-b.z)<=0)m1=0;
    if((c.z-b.z)*(d.z-c.z)<=0)m2=0;
    const double u2=u*u,u3=u2*u;
    return (2*u3-3*u2+1)*b.z+(u3-2*u2+u)*m1+(-2*u3+3*u2)*c.z+(u3-u2)*m2;
}
}
double authored_root_distance(unsigned fragment,unsigned tick,unsigned speed){
    if((fragment!=nova_fragment&&fragment!=thunder_fragment)||speed<3||speed>5||!tick)return 0;
    const bool nova=fragment==nova_fragment;const auto* keys=nova?nova_keys:thunder_keys;
    const unsigned count=nova?6:5;const double duration=nova?1.45:1.3,recovery=nova?.62:.6,end=nova?.04:.12;
    // Monotonic projection of the original hip track onto referenceEnd.
    // Recompute from the bounded authored clock, so no mutable pose-dependent
    // state or additional save field is needed. Hip lag is -.035 seconds.
    const double effective=recovery+(duration-recovery)/1.25;
    if(tick*speed/240.>=effective)return end;
    double progress=0;
    for(unsigned i=1;i<=tick;++i){
        double t=i*speed/240.;
        if(t>recovery)t=recovery+(t-recovery)*1.25;
        progress=std::max(progress,std::clamp(sample_root(keys,count,std::min(duration,t+.035)),0.,end));
    }
    return progress;
}
SkillConfig single_thrust(unsigned mana){
    SkillConfig c;c.count=1;c.mana=mana;c.blocks[0]={1,100,1,4,4,0,0};return c;
}
std::optional<SkillPlan> compile_skill(const SkillConfig& c,const SkillActor& actor,const std::vector<SkillFragment>& catalog){
    if(!c.count||c.count>3||c.mana>actor.mana||c.mana>actor.max_mana||c.mana>unsigned(std::numeric_limits<std::int32_t>::max()/resource_unit)||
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

#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <istream>
#include <ostream>
namespace sb {
// Fixed-point continuation state of source lab-combatant / skeleton-rig.
// This is the live input to pose evaluation, not a baked pose or bone snapshot.
struct EncounterGait {
    static constexpr double scale=100000000.;
    static constexpr double pi=3.14159265358979323846;
    static std::int64_t q(double v){return std::llround(v*scale);}
    static double value(std::int64_t v){return v/scale;}
    static double wrap(double a){return std::atan2(std::sin(a),std::cos(a));}
    std::uint64_t age=0;
    bool guard=false;
    std::int64_t visible=0,moving=0,phase=0,look=0,rib_look=0,yaw=-157079633;
    void advance(double speed,double heading,bool turning,bool guarding){
        constexpr double dt=1./60.;
        double a=value(yaw),gaze=0;
        if(turning){
            const double step=std::clamp(wrap(heading-a)*(1-std::exp(-10*dt)),-3.4*dt,3.4*dt);
            a=wrap(a+step);gaze=wrap(heading-a);
        }
        const double v=value(visible)+(speed-value(visible))*(1-std::exp(-12*dt));
        const double m=value(moving)+(std::min(1.,v/1.55)-value(moving))*(1-std::exp(-11*dt));
        const double p=std::fmod(value(phase)+v*dt*2*pi/std::clamp(.9+.55*v,1.2,3.8)*1.7,2*pi);
        const double l=value(look)+(gaze-value(look))*(1-std::exp(-15*dt));
        const double r=value(rib_look)+(l-value(rib_look))*(1-std::exp(-5*dt));
        ++age;guard=guarding;visible=q(v);moving=q(m);phase=q(p);look=q(l);rib_look=q(r);yaw=q(a);
    }
    bool valid(std::uint64_t tick)const{
        const auto bound=q(pi);
        return age<=tick&&visible>=0&&visible<=q(6)&&moving>=0&&moving<=q(1)&&phase>=0&&phase<=q(2*pi)&&
            look>=-bound&&look<=bound&&rib_look>=-bound&&rib_look<=bound&&yaw>=-bound&&yaw<=bound;
    }
    bool operator==(const EncounterGait& o)const{
        return age==o.age&&guard==o.guard&&visible==o.visible&&moving==o.moving&&phase==o.phase&&look==o.look&&rib_look==o.rib_look&&yaw==o.yaw;
    }
    void write(std::ostream& out)const{out<<age<<" "<<guard<<" "<<visible<<" "<<moving<<" "<<phase<<" "<<look<<" "<<rib_look<<" "<<yaw;}
    bool read(std::istream& in,std::uint64_t tick){
        EncounterGait g;
        if(!(in>>g.age>>g.guard>>g.visible>>g.moving>>g.phase>>g.look>>g.rib_look>>g.yaw)||!g.valid(tick))return false;
        *this=g;return true;
    }
};
}

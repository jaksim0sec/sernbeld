#pragma once
#include "game/contracts/authority.hpp"
#include <algorithm>
#include <array>
#include <cmath>
#include <istream>
#include <ostream>
namespace sb {
// Aim input is an abstract unit direction supplied by the game controls.
// Quantized values, not host-supplied target coordinates or displacement.
struct AimInput {
    int x=0,y=0,z=0;
    bool assist=false;
    bool valid()const{
        return x>=-1000000&&x<=1000000&&y>=-1000000&&y<=1000000&&z>=-1000000&&z<=1000000&&
            (x||y||z);
    }
};
inline double approach_distance(double distance,double reach){
    const double wanted=distance-reach*.78;
    return wanted<=.05?0:std::min(wanted,3.2);
}
inline double approach_duration(double distance){return std::clamp(.1+distance*.045,.12,.24);}
struct AimCast {
    bool active=false;
    unsigned stage=0,elapsed=0;
    AimInput direction{},pending{};
    bool has_pending=false;
    Id target=0;
    int glide_x=0,glide_z=0; // micrometres
    unsigned duration_us=0;
    bool ground_mark=false,ground_pending=false; // cue not yet dispatched
    int mark_x=0,mark_y=0,mark_z=0; // millimetres, committed area center
    bool nova_ground=false,nova_ground_ready=false;
    int nova_ground_mm=0; // authored castGround sampled at first update
    void clear_mark(){ground_mark=ground_pending=false;mark_x=mark_y=mark_z=0;}
    void dispatch_ground_cue(){if(ground_pending){ground_pending=false;ground_mark=true;}}
    void set_direction(double x,double y,double z){
        const auto n=std::hypot(std::hypot(x,y),z);
        if(n>1e-9)direction={int(std::lround(x/n*1000000)),int(std::lround(y/n*1000000)),int(std::lround(z/n*1000000)),false};
    }
    void begin_glide(double x,double z){
        glide_x=int(std::lround(x*1000000));glide_z=int(std::lround(z*1000000));elapsed=0;
        const double n=std::hypot(double(glide_x),double(glide_z))/1000000.;
        duration_us=n>=.05?unsigned(std::lround(approach_duration(n)*1000000)):0;
        if(!duration_us)glide_x=glide_z=0;
    }
    bool gliding()const{return duration_us&&double(elapsed)*1000000./60.<duration_us;}
    std::array<double,2> advance(){
        if(!gliding())return {};
        const auto eased=[&](unsigned t){
            const double u=std::min(1.,double(t)*1000000./(60.*duration_us));
            return 1.-(1.-u)*(1.-u)*(1.-u);
        };
        const double f=eased(elapsed+1)-eased(elapsed);++elapsed;
        return {glide_x/1000000.*f,glide_z/1000000.*f};
    }
    bool valid()const{
        if((nova_ground&&(ground_mark||ground_pending))||(!nova_ground&&(nova_ground_ready||nova_ground_mm))||(!nova_ground_ready&&nova_ground_mm)||std::abs(double(nova_ground_mm))>1000000)return false;
        if((ground_mark&&ground_pending)||(!(ground_mark||ground_pending)&&(mark_x||mark_y||mark_z))||((ground_mark||ground_pending)&&(std::abs(double(mark_x))>1000000||std::abs(double(mark_z))>1000000||mark_y<-1000000||mark_y>1000000)))return false;
        if(!active||!direction.valid()||direction.assist||stage>=9||elapsed>15||
           (has_pending?!pending.valid():(pending.x||pending.y||pending.z||pending.assist)))return false;
        const double n=std::hypot(std::hypot(double(direction.x),double(direction.y)),double(direction.z));
        if(std::abs(n-1000000.)>2.)return false;
        const double distance=std::hypot(double(glide_x),double(glide_z))/1000000.;
        if(distance>3.200002)return false;
        if(!duration_us)return !elapsed&&!glide_x&&!glide_z;
        return target&&distance>=.049999&&duration_us==unsigned(std::lround(approach_duration(distance)*1000000))&&
            elapsed<=unsigned(std::ceil(duration_us*60./1000000.));
    }
    void write(std::ostream& o)const{
        if(active)o<<(nova_ground?"SBAIM4 ":ground_pending?"SBAIM3 ":ground_mark?"SBAIM2 ":"SBAIM1 ")<<stage<<" "<<target<<" "<<direction.x<<" "<<direction.y<<" "<<direction.z<<" "
          <<glide_x<<" "<<glide_z<<" "<<duration_us<<" "<<elapsed<<" "<<has_pending<<" "
          <<pending.x<<" "<<pending.y<<" "<<pending.z<<" "<<pending.assist;
        if(active){if(ground_mark||ground_pending)o<<" "<<mark_x<<" "<<mark_y<<" "<<mark_z;if(nova_ground)o<<" "<<nova_ground_ready<<" "<<nova_ground_mm;o<<"\n";}
    }
    bool read(std::istream& in,bool marked=false,bool pending_cue=false,bool nova=false){
        AimCast a;a.active=true;
        if(!(in>>a.stage>>a.target>>a.direction.x>>a.direction.y>>a.direction.z>>a.glide_x>>a.glide_z>>a.duration_us>>a.elapsed
             >>a.has_pending>>a.pending.x>>a.pending.y>>a.pending.z>>a.pending.assist))return false;
        a.ground_mark=marked;a.ground_pending=pending_cue;if((marked||pending_cue)&&!(in>>a.mark_x>>a.mark_y>>a.mark_z))return false;
        a.nova_ground=nova;if(nova&&!(in>>a.nova_ground_ready>>a.nova_ground_mm))return false;
        if(!a.valid())return false;
        *this=a;return true;
    }
};
}

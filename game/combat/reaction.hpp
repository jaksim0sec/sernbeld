#pragma once
#include "game/combat/numbers.hpp"
#include <algorithm>
#include <cmath>
#include <istream>
#include <ostream>
namespace sb {
// Unarmed player source records (claude-v1/reactions.json) and
// combat-reaction.js policy. Fixed-tick age; no renderer-owned lock.
struct CombatReaction {
    Reaction kind=Reaction::none;
    unsigned age=0;
    int x=0,z=0; // normalized movement intent (world z inverted)
    bool active()const{return kind!=Reaction::none;}
    bool fatal()const{return kind==Reaction::fatal;}
    bool launch()const{return kind==Reaction::blast||fatal();}
    static bool interrupts(Reaction r){return r==Reaction::blast||r==Reaction::fatal;}
    bool accepts(Reaction r)const{return r!=Reaction::none&&(!active()||unsigned(r)>unsigned(kind));}
    unsigned duration()const{
        switch(kind){case Reaction::hit:return 38;case Reaction::heavy:return 75;case Reaction::blast:return 198;case Reaction::fatal:return 90;default:return 0;}
    }
    unsigned lock_ticks()const{return launch()?duration():kind==Reaction::heavy?30:kind==Reaction::hit?10:0;}
    bool locked()const{return active()&&(fatal()||age<lock_ticks());}
    void start(Reaction r,int dx,int dz){kind=r;age=0;x=dx;z=dz;}
    double age_seconds()const{return std::min(double(age)/60.,kind==Reaction::hit?.62:double(duration())/60.);}
    unsigned next_age(bool grounded)const{
        if(!active())return 0;
        return std::max(age,std::min(age+1,launch()&&!grounded?38u:duration()));
    }
    double displacement(unsigned next)const{
        const double shove=launch()?1.62:kind==Reaction::heavy?.32:0.;
        const double time=launch()?.74:.5;
        const auto smooth=[&](unsigned n){const double t=std::clamp(double(n)/60./time,0.,1.);return t*t*(3-2*t);};
        return shove*(smooth(next)-smooth(age));
    }
    void advance(unsigned next){age=next;if(active()&&!fatal()&&age>=duration())*this={};}
    bool valid()const{
        if(!active())return !age&&!x&&!z;
        return unsigned(kind)<=unsigned(Reaction::fatal)&&x>=-1000&&x<=1000&&z>=-1000&&z<=1000&&
            (x||z)&&(fatal()?age<=duration():age<duration());
    }
    void write(std::ostream& out)const{if(active())out<<"SBREACTION1 "<<unsigned(kind)<<" "<<age<<" "<<x<<" "<<z<<"\n";}
    bool read(std::istream& in){
        CombatReaction next;unsigned r;
        if(!(in>>r>>next.age>>next.x>>next.z)||!r||r>unsigned(Reaction::fatal))return false;
        next.kind=Reaction(r);if(!next.valid())return false;*this=next;return true;
    }
};
}

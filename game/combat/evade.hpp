#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <istream>
#include <ostream>
namespace sb {
// Source combat-control.js DODGE. At 60Hz, integrate the exact curve through
// the last fractional tick instead of extending its displacement.
struct DodgeState {
    static constexpr unsigned duration_ticks=20, cooldown_ticks=8, buffer_ticks=18;
    unsigned remaining=0,cooldown=0,buffer=0;
    int x=0,z=0,queued_x=0,queued_z=0;
    static bool direction(int x,int z){return x>=-1000&&x<=1000&&z>=-1000&&z<=1000&&(x||z);}
    bool active()const{return remaining!=0;}
    bool evading()const{return active()&&double(duration_ticks-remaining)/60.<.24;}
    bool pristine()const{return !remaining&&!cooldown&&!buffer&&!x&&!z&&!queued_x&&!queued_z;}
    void queue(int dx,int dz){buffer=buffer_ticks;queued_x=dx;queued_z=dz;}
    void clear_queue(){buffer=0;queued_x=queued_z=0;}
    void start(int dx,int dz){remaining=duration_ticks;x=dx;z=dz;clear_queue();}
    void stop(){remaining=0;x=z=0;cooldown=cooldown_ticks;}
    double speed()const{
        if(!remaining)return 0;
        const double t=double(duration_ticks-remaining)/60.,end=std::min(.32,t+1./60.);
        const auto distance=[](double t){return 3.4*(2*t/.32-(t/.32)*(t/.32));};
        return std::max(0.,60.*(distance(end)-distance(t)));
    }
    bool valid()const{
        return remaining<duration_ticks&&cooldown<=cooldown_ticks&&buffer<=buffer_ticks&&
            (!remaining||!cooldown)&&(remaining?direction(x,z):!x&&!z)&&
            (buffer?direction(queued_x,queued_z):!queued_x&&!queued_z);
    }
    void write(std::ostream& out)const{
        if(!pristine())out<<"SBDODGE1 "<<remaining<<" "<<cooldown<<" "<<buffer<<" "<<x<<" "<<z<<" "<<queued_x<<" "<<queued_z<<"\n";
    }
    bool read(std::istream& in){
        DodgeState next;
        if(!(in>>next.remaining>>next.cooldown>>next.buffer>>next.x>>next.z>>next.queued_x>>next.queued_z)||!next.valid()||next.pristine())return false;
        *this=next;return true;
    }
};
}

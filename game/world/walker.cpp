#include "game/world/walker.hpp"
#include <algorithm>
#include <cmath>
namespace sb {
namespace {
bool acting(const Locomotion& m){return m.mesh_action||m.climb.source||m.mantle.source;}
void rest(Locomotion& m){m.stamina=m.stamina_max;m.exhausted=false;m.wait=0;}
Move command(double x,double z,std::uint64_t tick){
    const double n=std::hypot(x,z);
    return {0,tick,n>0?std::int32_t(std::lround(x/n*1000)):0,n>0?std::int32_t(std::lround(-z/n*1000)):0,false,false};
}
void drift(Locomotion& m,double vx,double vz){
    const auto p=m.position_metres(),v=m.velocity_metres();
    m.continuous=std::array<double,6>{p[0],p[1],p[2],vx,v[1],vz};
    m.vx=std::llround(vx*micro);m.vz=std::llround(vz*micro);
}
}
Way way(const Walker& w){
    const auto& m=w.body;
    if(m.mesh_action)return m.mesh_action->kind==1||m.mesh_action->kind==4?Way::mantle:Way::climb;
    if(m.climb.source)return Way::climb;
    if(m.mantle.source)return Way::mantle;
    return m.swimming?Way::swim:m.sliding?Way::slide:m.ground?Way::walk:Way::air;
}
void place(Walker& w,double x,double y,double z){
    Locomotion m;m.x=std::llround(x*micro);m.y=std::llround(y*micro);m.z=std::llround(z*micro);
    m.continuous=std::array<double,6>{x,y,z,0,0,0};w.body=m;
}
void walk(const Scene& s,Walker& w,Intent in,std::uint64_t tick){
    auto& m=w.body;rest(m);
    if(acting(m)){
        // Up the face it holds; the end of a mantle needs no command.
        const auto* a=m.mesh_action?&*m.mesh_action:nullptr;
        advance_locomotion(s,m,a?command(-a->nx,-a->nz,tick):command(in.x,in.z,tick));return;
    }
    const auto move=command(in.x,in.z,tick);const double pace=std::max(0.,in.speed);
    if(!(w.build.mantle>0))m.auto_retry=std::max(m.auto_retry,2u);
    const Locomotion before=m;
    advance_locomotion(s,m,pace>1e-6?move:command(0,0,tick),-1,pace);
    if(!acting(m)&&w.build.climb>0&&in.rise>=w.build.climb&&m.ground&&pace>.4&&tick%10==0){
        // Its goal is above and a wall stands in the way: take hold of it, as a
        // player does by jumping at it.
        const auto p=before.position_metres(),q=m.position_metres();
        if(std::hypot(q[0]-p[0],q[2]-p[2])<pace/60*.35){
            Locomotion grab=m;auto jump=move;jump.jump=true;advance_locomotion(s,grab,jump);
            if(acting(grab)){m=grab;return;}
        }
    }
    if(!m.mesh_action)return;
    const auto& a=*m.mesh_action;const double rise=a.to[1]-a.from[1];
    const bool may=a.kind==1||a.kind==4?rise<=w.build.mantle:w.build.climb>0&&in.rise>=w.build.climb;
    if(may)return;
    // Beyond this body: it stays below and looks for another way for a while.
    m=before;m.auto_retry=45;
    advance_locomotion(s,m,move,-1,pace);
}
void shove(const Scene& s,Walker& w,double dx,double dz,std::uint64_t tick){
    auto& m=w.body;rest(m);
    if(acting(m)){advance_locomotion(s,m,command(-dx,-dz,tick));return;}
    if(m.ground&&!m.swimming&&!m.sliding){displace_combat(s,m,dx,dz);drift(m,0,0);}
    else drift(m,dx*60,dz*60);
    advance_locomotion(s,m,command(0,0,tick));
}
void release(Walker& w){
    auto& m=w.body;if(!acting(m))return;
    const auto p=m.position_metres();const auto build=w.build;place(w,p[0],p[1],p[2]);w.build=build;
    w.body.ground=false;w.body.auto_retry=60;
}
}

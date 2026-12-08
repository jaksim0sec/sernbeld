#include "game/world/locomotion.hpp"
#include "game/world/surfaces.hpp"
#include <limits>
#include <algorithm>
#include <cmath>
#include <vector>
namespace sb {
namespace {
constexpr double dt=1./60., radius=.35, body=1.72, skin=.002, step=.48;
constexpr double grade=1.19175359259421, swim_in=1.3, swim_out=1.05, float_feet=1.32;
constexpr double bound=position_limit/1000.;
struct V {double x,y,z;};
struct Hit {double x,z,depth;size_t id;};
struct Aabb {double x0,y0,z0,x1,y1,z1;};
Aabb metres(const Box& b){return {b.minx/1000.,b.miny/1000.,b.minz/1000.,b.maxx/1000.,b.maxy/1000.,b.maxz/1000.};}
bool contact(const Aabb& b,double x,double z,Hit& h){
    double dx=x-std::clamp(x,b.x0,b.x1),dz=z-std::clamp(z,b.z0,b.z1);
    const auto d=std::hypot(dx,dz);
    if(d>1e-8){h.depth=radius-d;if(h.depth<=skin)return false;h.x=dx/d;h.z=dz/d;}
    else{
        auto a=std::min(x-b.x0,b.x1-x),c=std::min(z-b.z0,b.z1-z);
        if(a<c){h.x=x<(b.x0+b.x1)/2?-1:1;h.z=0;h.depth=radius+a;}
        else{h.x=0;h.z=z<(b.z0+b.z1)/2?-1:1;h.depth=radius+c;}
    }
    return true;
}
double floor_at(const Scene& s,double x,double z,double max){
    const auto terrain=terrain_at(s,x,z).height;
    double y=terrain<=max+skin?terrain:-std::numeric_limits<double>::infinity();
    for(const auto& box:s.boxes){auto b=metres(box);Hit h{};if(b.y1<=max+skin&&b.y1>y&&contact(b,x,z,h))y=b.y1;}
    return y;
}
double ceiling(const Scene& s,V p,double target){
    for(const auto& box:s.boxes){auto b=metres(box);Hit h{};
        if(b.y0>=p.y+body-skin&&b.y0<=target+body&&contact(b,p.x,p.z,h))
            target=std::min(target,b.y0-body-skin);
    }
    return std::max(p.y,target);
}
std::vector<Hit> contacts(const Scene& s,V p){
    std::vector<Hit> out;
    for(size_t i=0;i<s.boxes.size();++i){auto b=metres(s.boxes[i]);Hit h{0,0,0,i};
        if(b.y1>p.y+skin&&b.y0<p.y+body-skin&&contact(b,p.x,p.z,h))out.push_back(h);
    }
    return out;
}
struct Candidate {V p;std::vector<Hit> hits;};
Candidate candidate(const Scene& s,V p,double dx,double dz,bool ground,bool swimming){
    V q{std::clamp(p.x+dx,-bound,bound),p.y,std::clamp(p.z+dz,-bound,bound)};
    auto f=floor_at(s,q.x,q.z,p.y+step+skin);
    const auto water=water_at(s,q.x,q.z);
    const bool exit=swimming&&f>=p.y-skin&&f<=p.y+step+skin&&(!water||water->surface-f<=float_feet);
    const auto maxrise=ground||exit?step:0.;
    const auto t=terrain_at(s,q.x,q.z);
    const auto steep=std::hypot(t.gx,t.gz);
    if(t.height>p.y+maxrise+skin||
       (ground&&std::abs(t.height-f)<skin&&std::abs(p.y-terrain_at(s,p.x,p.z).height)<.04&&
        steep>grade&&dx*t.gx+dz*t.gz>1e-8)){
        const auto n=std::hypot(dx,dz);
        return {q,{{steep>1e-6?-t.gx/steep:(n?-dx/n:0),steep>1e-6?-t.gz/steep:(n?-dz/n:0),
            std::max(skin,t.height-p.y),s.boxes.size()}}};
    }
    if(ground||exit){
        if(f>p.y+skin){
            if(ceiling(s,p,f)<f-skin){auto n=std::hypot(dx,dz);return {q,{{n?-dx/n:0,n?-dz/n:0,f-p.y,s.boxes.size()}}};}
            q.y=f;
        }
    }
    auto hits=contacts(s,q);
    if(!hits.empty()){
        auto prior=contacts(s,{p.x,q.y,p.z});
        hits.erase(std::remove_if(hits.begin(),hits.end(),[&](const Hit& h){
            return std::any_of(prior.begin(),prior.end(),[&](const Hit& a){return a.id==h.id&&h.depth<a.depth-1e-5;});
        }),hits.end());
    }
    return {q,std::move(hits)};
}
// Legacy vector clipping with seven bisection probes and four passes;
// no axis-wise fallback or injected depenetration velocity.
void sweep(const Scene& s,V& p,V& v,double mx,double mz,bool ground,bool swimming){
    for(int pass=0;pass<4&&std::hypot(mx,mz)>=1e-7;++pass){
        auto c=candidate(s,p,mx,mz,ground,swimming);
        if(c.hits.empty()){p=c.p;return;}
        double lo=0,hi=1;
        for(int j=0;j<7;++j){auto mid=(lo+hi)*.5;if(candidate(s,p,mx*mid,mz*mid,ground,swimming).hits.empty())lo=mid;else hi=mid;}
        auto hit=candidate(s,p,mx*hi,mz*hi,ground,swimming);
        if(lo>1e-4){auto ok=candidate(s,p,mx*lo,mz*lo,ground,swimming);if(ok.hits.empty())p=ok.p;}
        mx*=1-lo;mz*=1-lo;
        auto before=std::hypot(mx,mz);
        for(int k=0;k<2;++k)for(const auto& h:hit.hits){
            auto d=mx*h.x+mz*h.z;if(d<0){mx-=d*h.x;mz-=d*h.z;}
            auto dot=v.x*h.x+v.z*h.z;if(dot<0){v.x-=dot*h.x;v.z-=dot*h.z;}
        }
        if(std::hypot(mx,mz)>=before-1e-7)break;
    }
}
double unquant(std::int64_t n){return static_cast<double>(n)/micro;}
std::int64_t quant(double n){return std::llround(n*micro);}
}
std::int32_t millimetres(std::int64_t n){return static_cast<std::int32_t>(n>=0?(n+500)/1000:(n-500)/1000);}
bool valid_locomotion(const Locomotion& m){
    constexpr auto lim=std::int64_t(position_limit)*1000;
    return m.x>=-lim&&m.x<=lim&&m.z>=-lim&&m.z<=lim&&m.y>=-lim&&m.y<=lim&&
        m.vx>=-7500001&&m.vx<=7500001&&m.vz>=-7500001&&m.vz<=7500001&&m.vy>=-45000000&&m.vy<=7000000&&
        m.stamina>=0&&m.stamina<=12000&&m.wait>=0&&m.wait<=48&&(!m.ground||m.vy==0)&&(!m.swimming||!m.ground);
}
void advance_locomotion(const Scene& s,Locomotion& m,Move cmd){
    V p{unquant(m.x),unquant(m.y),unquant(m.z)},v{unquant(m.vx),unquant(m.vy),unquant(m.vz)};
    const double rawx=cmd.x/1000.,rawz=cmd.z/1000.,mag=std::hypot(rawx,rawz);
    const bool running=cmd.run&&mag>.1&&(m.swimming||!m.exhausted);
    const double speed=m.swimming?(running?3.6:2.6):(running?7.5:2.6),n=std::max(1.,mag);
    // 1-exp(-12/60) ground / 1-exp(-2.5/60) air, explicitly fixed at 60Hz.
    const double blend=m.swimming?.06449301496838222:m.ground?.18126924692201818:.04081054289086181;
    v.x+=(rawx/n*speed-v.x)*blend;v.z+=(-rawz/n*speed-v.z)*blend;
    if(mag<.02&&std::hypot(v.x,v.z)<.025)v.x=v.z=0;
    if(cmd.jump&&m.ground&&!m.swimming){v.y=7;m.ground=false;}
    const bool sprinted=running&&m.ground&&!m.swimming;const V start=p;
    const int count=std::max(1,static_cast<int>(std::ceil(std::hypot(v.x,v.z)*dt/.09)));
    for(int i=0;i<count;++i)sweep(s,p,v,v.x*dt/count,v.z*dt/count,m.ground,m.swimming);
    const auto water=water_at(s,p.x,p.z);
    const auto bottom=water?floor_at(s,p.x,p.z,std::max(p.y+skin,std::min(water->surface-.01,p.y+step))):0.;
    const auto depth=water?water->surface-std::max(water->bottom,bottom):0.;
    if(!m.swimming&&water&&depth>swim_in&&p.y<=water->surface-float_feet+(m.ground?-.03:.05))m.swimming=true;
    if(m.swimming&&(!water||depth<=swim_out)){
        m.swimming=false;
        auto support=floor_at(s,p.x,p.z,p.y+skin);
        if(std::abs(support-p.y)<=skin){m.ground=true;v.y=0;}
    }
    if(m.swimming){
        // Same bob phase as legacy fixed-tick simTime; not presentation time.
        const double target=water->surface-float_feet+std::sin((double(cmd.tick)+1)*dt*2.1)*.025;
        v.y+=((target-p.y)*6-v.y)*.12482668095705252;
        if(cmd.jump)v.y=2.2;
        const auto next=p.y+v.y*dt;
        if(next>p.y)p.y=ceiling(s,p,next);
        else{p.y=std::max(next,floor_at(s,p.x,p.z,p.y+skin));if(p.y>next)v.y=0;}
        if(p.y<next-skin)v.y=0;
        m.ground=false;
    }else{
    const bool was_ground=m.ground;
    if(!was_ground)v.y=std::max(-45.,v.y-24*dt);
    if(v.y>0){
        auto next=p.y+v.y*dt;p.y=ceiling(s,p,next);if(p.y<next-skin)v.y=0;m.ground=false;
    }else{
        auto f=floor_at(s,p.x,p.z,p.y+skin),gap=p.y-f;
        if(was_ground&&gap>=-skin&&gap<=step){p.y=f;v.y=0;m.ground=true;}
        else{
            if(was_ground)v.y=-24*dt;
            auto next=p.y+v.y*dt;
            if(next<=f&&f<=p.y+skin){p.y=f;v.y=0;m.ground=true;}
            else{p.y=std::max(-bound,next);m.ground=false;}
        }
    }
    }
    if(sprinted&&!m.swimming&&std::hypot(p.x-start.x,p.z-start.z)>.1*dt){
        m.stamina=std::max(0,m.stamina-25);m.wait=48;if(!m.stamina)m.exhausted=true;
    }else if(m.stamina<12000){
        if(m.wait>0)--m.wait;else m.stamina=std::min(12000,m.stamina+50);
        if(m.stamina>=3600)m.exhausted=false;
    }
    m.x=quant(p.x);m.y=quant(p.y);m.z=quant(p.z);m.vx=quant(v.x);m.vy=quant(v.y);m.vz=quant(v.z);
}
}

#include "game/character/limb_ik.hpp"
#include <cmath>
#include <algorithm>
namespace sb {
namespace {
Vec3 add(Vec3 a,Vec3 b,double s=1){for(int i=0;i<3;i++)a[i]+=b[i]*s;return a;}
double dot(Vec3 a,Vec3 b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
Vec3 scale(Vec3 a,double s){for(auto& v:a)v*=s;return a;}
double norm(Vec3 a){return std::sqrt(dot(a,a));}
Vec3 unit(Vec3 a){auto l=norm(a);return l>1e-9?scale(a,1/l):Vec3{};}
Vec3 cross(Vec3 a,Vec3 b){return {a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]};}
Quat turn(Vec3 a,Vec3 b){
    a=unit(a);b=unit(b);auto d=dot(a,b);
    if(d<-.999999){auto axis=unit(cross(a,std::abs(a[0])<.8?Vec3{1,0,0}:Vec3{0,1,0}));return {axis[0],axis[1],axis[2],0};}
    auto c=cross(a,b);auto l=std::sqrt(dot(c,c)+(1+d)*(1+d));if(l<1e-9)return {0,0,0,1};
    return {c[0]/l,c[1]/l,c[2]/l,(1+d)/l};
}
Vec3 rotate(Quat q,Vec3 v){Vec3 a{q[0],q[1],q[2]};auto t=scale(cross(a,v),2);return add(add(v,t,q[3]),cross(a,t));}
}
LimbSolution solve_limb(Vec3 root,Vec3 middle,Vec3 end,Vec3 target,Vec3 pole,double weight){
    LimbSolution r;
    for(auto p:{root,middle,end,target,pole})for(auto v:p)if(!std::isfinite(v))return r;
    if(!std::isfinite(weight))return r;
    auto upper=add(middle,root,-1),lower=add(end,middle,-1);double l1=norm(upper),l2=norm(lower);
    if(l1<.01||l2<.01||l1>2||l2>2)return r;
    auto goal=add(end,add(target,end,-1),std::clamp(weight,0.,1.)),delta=add(goal,root,-1);
    auto dist=norm(delta);if(dist<1e-8)return r;
    auto dir=unit(delta);
    double d=std::clamp(dist,std::abs(l1-l2)+.001,l1+l2-.001);
    auto bend=add(pole,dir,-dot(pole,dir));
    if(norm(bend)<1e-6)bend=add(upper,dir,-dot(upper,dir));
    if(norm(bend)<1e-6)bend=cross(dir,std::abs(dir[1])<.9?Vec3{0,1,0}:Vec3{1,0,0});
    bend=unit(bend);
    const auto along=(d*d+l1*l1-l2*l2)/(2*d);
    auto knee=add(scale(dir,along),bend,std::sqrt(std::max(0.,l1*l1-along*along)));
    r.upper=turn(upper,knee);
    r.lower=turn(rotate(r.upper,lower),add(scale(dir,d),knee,-1));
    r.error=std::abs(dist-d);r.valid=true;return r;
}
}

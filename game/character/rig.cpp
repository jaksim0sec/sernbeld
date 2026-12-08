#include "game/character/rig.hpp"
#include <cmath>
#include <functional>
#include <stdexcept>
#include <set>
namespace sb {
namespace {
Vec3 add(Vec3 a,Vec3 b){for(int i=0;i<3;++i)a[i]+=b[i];return a;}
Vec3 sub(Vec3 a,Vec3 b){for(int i=0;i<3;++i)a[i]-=b[i];return a;}
Vec3 rotate(Quat q,Vec3 p){
    Vec3 u{q[0],q[1],q[2]};
    Vec3 t{2*(u[1]*p[2]-u[2]*p[1]),2*(u[2]*p[0]-u[0]*p[2]),2*(u[0]*p[1]-u[1]*p[0])};
    return {p[0]+q[3]*t[0]+u[1]*t[2]-u[2]*t[1],p[1]+q[3]*t[1]+u[2]*t[0]-u[0]*t[2],p[2]+q[3]*t[2]+u[0]*t[1]-u[1]*t[0]};
}
Quat multiply(Quat a,Quat b){
    return {a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],
            a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]};
}
}
bool read_rig(std::istream& in,Rig& out){
    Rig r;std::string version;size_t count;
    if(!(in>>version>>r.source>>r.body>>count)||version!="SBRIG1"||count!=47||
       r.source.size()!=64||r.source.find_first_not_of("0123456789abcdef")!=std::string::npos||(r.body!="male"&&r.body!="female"))return false;
    std::set<std::string> ids;
    for(size_t i=0;i<count;++i){
        RigBone b;
        if(!(in>>b.id>>b.parent>>b.pivot[0]>>b.pivot[1]>>b.pivot[2])||b.id.empty()||b.id.size()>80||
            !ids.insert(b.id).second||b.parent< -1||b.parent>=int(count)||b.parent==int(i))return false;
        for(auto v:b.pivot)if(!std::isfinite(v)||std::abs(v)>10)return false;
        r.bones.push_back(b);
    }
    std::vector<BoneFrame> world;std::vector<Quat> rest(count,Quat{0,0,0,1});
    if(!evaluate_pose(r,rest,world))return false;
    in>>std::ws;if(!in.eof())return false;
    out=std::move(r);return true;
}
bool evaluate_pose(const Rig& r,const std::vector<Quat>& local,std::vector<BoneFrame>& world){
    const auto n=r.bones.size();if(n!=47||local.size()!=n)return false;
    std::vector<BoneFrame> frames(n);std::vector<int> state(n);
    std::function<bool(size_t)> visit=[&](size_t i){
        if(state[i]==2)return true;if(state[i]==1)return false;state[i]=1;
        auto q=local[i];double norm=0;for(auto v:q){if(!std::isfinite(v))return false;norm+=v*v;}
        if(std::abs(norm-1)>1e-5)return false;
        const auto& b=r.bones[i];
        if(b.parent< -1||b.parent>=int(n))return false;
        if(b.parent>=0){if(!visit(b.parent))return false;
            const auto& p=frames[b.parent];frames[i]={add(p.position,rotate(p.rotation,sub(b.pivot,r.bones[b.parent].pivot))),multiply(p.rotation,q)};
        }else frames[i]={b.pivot,q};
        state[i]=2;return true;
    };
    for(size_t i=0;i<n;++i)if(!visit(i))return false;
    world=std::move(frames);return true;
}
Vec3 skin_vertex(const Rig& r,const std::vector<BoneFrame>& world,Vec3 rest,const std::array<unsigned,4>& joints,const std::array<unsigned,4>& weights){
    Vec3 result{};
    if(world.size()!=r.bones.size())throw std::invalid_argument("pose size");
    for(size_t i=0;i<4;++i){
        if(joints[i]>=r.bones.size()||weights[i]>255)throw std::invalid_argument("skin attribute");
        const auto j=joints[i];const auto p=add(world[j].position,rotate(world[j].rotation,sub(rest,r.bones[j].pivot)));
        for(int k=0;k<3;++k)result[k]+=p[k]*weights[i]/255.;
    }
    return result;
}
}

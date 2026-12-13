#include "game/combat/contact.hpp"
#include <algorithm>
#include <cmath>
namespace sb {
namespace {
constexpr double pi=3.14159265358979323846;
bool valid(CombatPoint p){return std::all_of(p.begin(),p.end(),[](double v){return std::isfinite(v);});}
bool valid(const CombatBody& b){return b.id&&valid(b.feet)&&std::isfinite(b.height)&&std::isfinite(b.radius)&&b.height>0&&b.radius>0;}
CombatPoint delta(CombatPoint a,CombatPoint b){return {b[0]-a[0],b[1]-a[1],b[2]-a[2]};}
CombatPoint at(CombatPoint a,CombatPoint d,double t){return {a[0]+d[0]*t,a[1]+d[1]*t,a[2]+d[2]*t};}
double dot(CombatPoint a,CombatPoint b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
double length(CombatPoint a){return std::hypot(std::hypot(a[0],a[1]),a[2]);}
std::optional<double> radial_entry(CombatPoint offset,CombatPoint d,double radius){
    const auto a=dot(d,d),b=dot(offset,d),c=dot(offset,offset)-radius*radius;
    if(c<=0)return 0;
    if(a<1e-12)return {};
    const auto discriminant=b*b-a*c;if(discriminant<0)return {};
    const auto t=(-b-std::sqrt(discriminant))/a;
    return t>=0&&t<=1?std::optional<double>(t):std::nullopt;
}
double wall(const CombatRay& ray,CombatPoint from,CombatPoint d,double n){
    if(n<=1e-7)return n;for(auto& v:d)v/=n;
    const double r=ray?ray(from,d,n):n;return std::isfinite(r)?std::clamp(r,0.,n):0.;
}
void nearest(std::vector<CombatContact>& out,CombatContact c){
    const auto it=std::find_if(out.begin(),out.end(),[&](const auto& v){return v.id==c.id;});
    if(it==out.end())out.push_back(c);else if(c.distance<it->distance)*it=c;
}
void order(std::vector<CombatContact>& out){
    // Equal contacts retain registry enumeration order, as in the source.
    std::stable_sort(out.begin(),out.end(),[](auto a,auto b){return a.distance<b.distance;});
}
}
CombatPoint nova_contact_origin(CombatPoint actor,double cast_ground,CombatPoint heading){
    const double n=std::hypot(heading[0],heading[2]);
    if(n>1e-6){actor[0]+=.1*heading[0]/n;actor[2]+=.1*heading[2]/n;}
    actor[1]=cast_ground+.03+.8;
    return actor;
}
double pose_support_delta(const PoseSupportSample& s,double left,double right){
    if(!s[6])return 0;
    const double l=s[2]/1e6,r=s[5]/1e6;
    const auto shift=[](double low){return std::clamp(-low,-.075,.11);};
    return (shift(std::min(l-left,r-right))-shift(std::min(l,r)))*s[6]/1e6;
}
std::vector<CombatContact> sampled_pose_contacts(const PoseContactSample& previous,const PoseContactSample& current,CombatPoint actor,CombatPoint heading,double low,double high,const std::vector<CombatBody>& bodies,const CombatRay& ray,std::optional<CombatPoint> previous_actor){
    const double n=std::hypot(heading[0],heading[2]);
    if(n<1e-9||low<0||high>1||low>high)return {};
    const auto world=[&](unsigned j,double t){
        const auto mix=[&](unsigned k){return (previous[j+k]+(current[j+k]-double(previous[j+k]))*t)/1e6;};
        const double x=mix(0),y=mix(1),z=mix(2);
        const auto root=previous_actor?at(*previous_actor,delta(*previous_actor,actor),t):actor;
        return CombatPoint{root[0]+(x*heading[2]+z*heading[0])/n,root[1]+y,root[2]+(-x*heading[0]+z*heading[2])/n};
    };
    const auto a=world(0,low),b=world(3,low),c=world(0,high),d=world(3,high);
    const auto steps=std::max(1,int(std::ceil(std::max(length(delta(a,c)),length(delta(b,d)))/.085)));
    for(int i=0;i<=steps;++i){
        const double t=double(i)/steps;
        const auto base=at(a,delta(a,c),t),tip=at(b,delta(b,d),t);
        const auto hits=segment_contacts(base,tip,.075,bodies,ray);
        if(!hits.empty())return hits;
    }
    return {};
}
std::optional<double> capsule_entry(CombatPoint from,CombatPoint d,const CombatBody& b,double padding){
    if(!valid(from)||!valid(d)||!valid(b)||!std::isfinite(padding)||padding<0)return {};
    const auto r=std::min(b.radius,b.height*.5),radius=r+padding,low=b.feet[1]+r,high=b.feet[1]+b.height-r;
    auto side=radial_entry({from[0]-b.feet[0],0,from[2]-b.feet[2]},{d[0],0,d[2]},radius);
    std::optional<double> first;
    if(side){const auto y=from[1]+d[1]*(*side);if(y>=low&&y<=high)first=side;}
    for(const double y:{low,high}){
        auto t=radial_entry(delta({b.feet[0],y,b.feet[2]},from),d,radius);
        if(t&&(!first||*t<*first))first=t;
    }
    return first;
}
std::optional<CombatPoint> area_contact(CombatPoint origin,double radius,double vertical,const CombatBody& b,std::optional<CombatPoint> forward,double min_dot){
    if(!valid(origin)||!valid(b)||!std::isfinite(radius)||radius<=0||!std::isfinite(vertical)||vertical<0||
       (forward&&!valid(*forward))||!std::isfinite(min_dot))return {};
    const auto r=std::min(b.radius,b.height*.5),low=b.feet[1]+r,high=b.feet[1]+b.height-r;
    const auto dx=b.feet[0]-origin[0],dz=b.feet[2]-origin[2],distance=std::hypot(dx,dz);
    if(distance>radius+r)return {};
    if(forward&&distance>1e-6){const auto f=std::hypot((*forward)[0],(*forward)[2]);if(f<1e-6||(dx*(*forward)[0]+dz*(*forward)[2])/(distance*f)<min_dot)return {};}
    const auto axis_y=std::clamp(origin[1],low,high),y=std::clamp(axis_y,origin[1]-vertical,origin[1]+vertical);
    const auto gap=axis_y-y,radial_gap=std::max(0.,distance-radius);
    if(gap*gap+radial_gap*radial_gap>r*r+1e-10)return {};
    const auto slice=std::sqrt(std::max(0.,r*r-gap*gap)),t=distance>slice?(distance-slice)/distance:0.;
    return CombatPoint{origin[0]+dx*t,y,origin[2]+dz*t};
}
std::vector<CombatContact> segment_contacts(CombatPoint from,CombatPoint to,double padding,const std::vector<CombatBody>& bodies,const CombatRay& ray){
    std::vector<CombatContact> out;if(!valid(from)||!valid(to)||!std::isfinite(padding)||padding<0)return out;
    const auto d=delta(from,to);const auto n=length(d);if(n<1e-7)return out;const auto w=wall(ray,from,d,n);
    for(const auto& b:bodies)if(auto k=capsule_entry(from,d,b,padding);k&&*k*n<=w+1e-7)nearest(out,{b.id,at(from,d,*k),*k*n});
    order(out);return out;
}
std::vector<CombatContact> area_contacts(CombatPoint origin,double radius,double vertical,const std::vector<CombatBody>& bodies,const CombatRay& ray,std::optional<CombatPoint> forward,double min_dot,AreaContactMode mode){
    std::vector<CombatContact> out;
    const auto visible=[&](const CombatBody& b)->std::optional<CombatContact>{
        const auto p=area_contact(origin,radius,vertical,b,forward,min_dot);
        if(!p)return {};
        const auto d=delta(origin,*p);const auto n=length(d);
        if(n>1e-6&&wall(ray,origin,d,n)<n-.04)return {};
        return CombatContact{b.id,*p,n};
    };
    if(mode==AreaContactMode::source_multiple){
        // The source resolver walks registry order, not distance order.
        // An occluded first hurtbox may fall through to another hurtbox of that target.
        std::vector<Id> visited;
        for(const auto& target:bodies){
            if(std::find(visited.begin(),visited.end(),target.id)!=visited.end())continue;
            visited.push_back(target.id);
            for(const auto& b:bodies)if(b.id==target.id)if(auto c=visible(b)){
                out.push_back(*c);break;
            }
        }
        return out;
    }
    for(const auto& b:bodies)if(auto c=visible(b))nearest(out,*c);
    order(out);return out;
}
std::optional<CombatTarget> select_combat_target(const std::vector<CombatBody>& candidates,CombatPoint origin,CombatPoint intent,double range,double half_angle,double close_range,Id preferred){
    if(!valid(origin)||!valid(intent)||!std::isfinite(range)||range<=0||!std::isfinite(half_angle)||!std::isfinite(close_range)||close_range<=0)return {};
    const auto il=std::hypot(intent[0],intent[2]),ix=il>1e-6?intent[0]/il:0.,iz=il>1e-6?intent[2]/il:0.,cos_limit=std::cos(half_angle*pi/180);
    std::optional<CombatTarget> best;
    for(const auto& b:candidates){
        if(!valid(b))continue;
        const auto dx=b.feet[0]-origin[0],dz=b.feet[2]-origin[2],dy=b.feet[1]+b.height*.52-origin[1],n=std::hypot(dx,dz);
        const auto flat=std::max(0.,n-b.radius);
        if(flat>range||std::abs(dy)>2.4)continue;
        const auto alignment=n>1e-6&&il>1e-6?(dx*ix+dz*iz)/n:1.;
        const bool close=flat<=close_range;if(!close&&alignment<cos_limit)continue;
        auto score=(1-alignment)*1.4+flat/std::max(range,1e-6);
        if(close)score-=.25*(1-flat/close_range);if(preferred&&b.id==preferred)score-=.35;
        if(!best||score<best->score)best=CombatTarget{b.id,{b.feet[0],b.feet[1]+b.height*.52,b.feet[2]},b.feet,score,flat,b.radius};
    }
    return best;
}
}

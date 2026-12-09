#include "game/world/mesh_collision.hpp"
#include <algorithm>
#include <cmath>
#include <functional>
#include <limits>
#include <map>
#include <numeric>
extern "C" int sb_query(const double*,int,const double*,std::int32_t*,int);
namespace sb {
namespace {
constexpr double eps=1e-9,skin=.002,grade=1.19175359259421;
using P=std::array<double,2>;using Poly=std::vector<Point3>;
double cross(P a,P b,P c){return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);}
double plane(const MeshFace& f,double x,double z){const auto& p=f.points[0];return p[1]-(f.normal[0]*(x-p[0])+f.normal[2]*(z-p[2]))/f.normal[1];}
bool contains(const MeshFace& f,double x,double z){
    P p{x,z};bool positive=false,negative=false;
    for(int i=0;i<3;++i){const auto& a=f.points[i];const auto& b=f.points[(i+1)%3];auto c=cross({a[0],a[2]},{b[0],b[2]},p);positive|=c>eps;negative|=c< -eps;}
    return !(positive&&negative);
}
Poly clip(const Poly& p,double y,bool above){
    Poly out;
    for(size_t i=0;i<p.size();++i){auto a=p[i],b=p[(i+1)%p.size()];const double da=a[1]-y,db=b[1]-y;const bool ia=above?da>=0:da<=0,ib=above?db>=0:db<=0;
        if(ia)out.push_back(a);if(ia!=ib){auto t=da/(da-db);out.push_back({a[0]+(b[0]-a[0])*t,y,a[2]+(b[2]-a[2])*t});}}
    return out;
}
std::vector<P> hull(const Poly& p){
    std::vector<P> a;for(auto& v:p)a.push_back({v[0],v[2]});
    std::sort(a.begin(),a.end());a.erase(std::unique(a.begin(),a.end(),[](P x,P y){return std::hypot(x[0]-y[0],x[1]-y[1])<eps;}),a.end());
    if(a.size()<3)return a;
    auto half=[](const std::vector<P>& ps){std::vector<P> h;for(auto p:ps){while(h.size()>=2&&cross(h[h.size()-2],h.back(),p)<=eps)h.pop_back();h.push_back(p);}return h;};
    auto lower=half(a);std::reverse(a.begin(),a.end());auto upper=half(a);lower.pop_back();upper.pop_back();lower.insert(lower.end(),upper.begin(),upper.end());return lower;
}
struct Nearest {P point,normal;double distance;bool inside;};
Nearest closest(const std::vector<P>& p,double x,double z){
    Nearest r{{x,z},{1,0},std::numeric_limits<double>::infinity(),p.size()>=3};
    for(size_t i=0;i<p.size();++i){auto a=p[i],b=p[(i+1)%p.size()];double dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz;
        const auto t=l?std::clamp(((x-a[0])*dx+(z-a[1])*dz)/l,0.,1.):0.;
        P q{a[0]+dx*t,a[1]+dz*t};auto d=std::hypot(x-q[0],z-q[1]);
        if(d<r.distance){r.distance=d;r.point=q;auto len=std::sqrt(l);r.normal=len?P{dz/len,-dx/len}:P{1,0};}
        if(cross(a,b,{x,z})< -eps)r.inside=false;
    }
    return r;
}
bool disk(const Poly& poly,double x,double z,double radius){
    auto h=hull(poly);if(h.empty())return false;auto n=closest(h,x,z);return n.inside||n.distance<=radius+eps;
}
}
bool MeshCollision::build(){
    nodes.clear();if(faces.size()>100000)return false;
    for(auto& f:faces){
        auto a=f.points[0],b=f.points[1],c=f.points[2];Point3 u{},v{};
        for(int i=0;i<3;++i){u[i]=b[i]-a[i];v[i]=c[i]-a[i];f.bounds[i]=std::min({a[i],b[i],c[i]});f.bounds[i+3]=std::max({a[i],b[i],c[i]});}
        f.normal={u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]};
        auto l=std::hypot(std::hypot(f.normal[0],f.normal[1]),f.normal[2]);if(l<eps||!std::isfinite(l))return false;for(auto& n:f.normal)n/=l;
    }
    // Group faces by authored source and evaluate the original closedTopology:
    // every undirected edge used exactly twice, once in each direction.
    sources.clear();face_source.assign(faces.size(),0);
    {
        std::vector<std::pair<std::uint32_t,std::uint32_t>> index;
        auto find=[&](std::uint32_t id)->std::uint32_t{
            for(auto& [k,v]:index)if(k==id)return v;
            index.push_back({id,std::uint32_t(sources.size())});sources.push_back({});sources.back().id=id;return std::uint32_t(sources.size()-1);
        };
        for(size_t i=0;i<faces.size();++i){
            auto k=find(faces[i].source);face_source[i]=k;auto& s=sources[k];
            if(s.faces.empty())s.bounds=faces[i].bounds;
            else for(int a=0;a<3;++a){s.bounds[a]=std::min(s.bounds[a],faces[i].bounds[a]);s.bounds[a+3]=std::max(s.bounds[a+3],faces[i].bounds[a+3]);}
            s.faces.push_back(std::int32_t(i));s.support|=faces[i].support;s.traverse|=faces[i].traverse;
        }
        face_rank.assign(faces.size(),0);std::uint32_t rank=0;
        using Key=std::array<std::int64_t,3>;
        for(auto& s:sources){
            std::map<std::pair<Key,Key>,std::array<int,2>> edges;
            for(auto i:s.faces)for(int e=0;e<3;++e){
                const auto& p=faces[i].points[e];const auto& q=faces[i].points[(e+1)%3];
                Key a{std::llround(p[0]*1000),std::llround(p[1]*1000),std::llround(p[2]*1000)},b{std::llround(q[0]*1000),std::llround(q[1]*1000),std::llround(q[2]*1000)};
                auto& n=edges[a<b?std::make_pair(a,b):std::make_pair(b,a)];++n[0];n[1]+=a<b?1:-1;
            }
            s.closed=!edges.empty()&&std::all_of(edges.begin(),edges.end(),[](const auto& e){return e.second[0]==2&&e.second[1]==0;});
            // Replicate buildFaceTree (stable centroid sort on the longest axis,
            // median split, leaves of at most 8) to obtain the visit order.
            std::function<void(std::vector<std::int32_t>)> tree=[&](std::vector<std::int32_t> ids){
                Bounds3 b=faces[ids[0]].bounds;
                for(auto i:ids)for(int a=0;a<3;++a){b[a]=std::min(b[a],faces[i].bounds[a]);b[a+3]=std::max(b[a+3],faces[i].bounds[a+3]);}
                if(ids.size()<=8){for(auto i:ids)face_rank[i]=rank++;return;}
                int axis=0;for(int a=1;a<3;++a)if(b[a+3]-b[a]>b[axis+3]-b[axis])axis=a;
                std::stable_sort(ids.begin(),ids.end(),[&](auto x,auto y){return (faces[x].bounds[axis]+faces[x].bounds[axis+3])-(faces[y].bounds[axis]+faces[y].bounds[axis+3])<0;});
                const auto mid=ids.size()>>1;
                tree(std::vector<std::int32_t>(ids.begin(),ids.begin()+mid));tree(std::vector<std::int32_t>(ids.begin()+mid,ids.end()));
            };
            tree(s.faces);
            // Original bounds carry a 1e-7 registration margin.
            for(int a=0;a<3;++a){s.bounds[a]-=1e-7;s.bounds[a+3]+=1e-7;}
        }
    }
    if(faces.empty())return true;
    std::vector<size_t> ids(faces.size());std::iota(ids.begin(),ids.end(),0);
    std::function<void(size_t,size_t)> visit=[&](size_t a,size_t b){
        Bounds3 box=faces[ids[a]].bounds;
        for(size_t i=a+1;i<b;++i)for(int k=0;k<3;++k){box[k]=std::min(box[k],faces[ids[i]].bounds[k]);box[k+3]=std::max(box[k+3],faces[ids[i]].bounds[k+3]);}
        size_t at=nodes.size();nodes.insert(nodes.end(),box.begin(),box.end());nodes.push_back(0);nodes.push_back(-1);
        if(b-a==1)nodes[at+7]=double(ids[a]);else{
            int axis=0;for(int k=1;k<3;++k)if(box[k+3]-box[k]>box[axis+3]-box[axis])axis=k;
            auto mid=a+(b-a)/2;std::nth_element(ids.begin()+a,ids.begin()+mid,ids.begin()+b,[&](auto i,auto j){const auto& x=faces[i].bounds;const auto& y=faces[j].bounds;auto ci=x[axis]+x[axis+3],cj=y[axis]+y[axis+3];return ci==cj?i<j:ci<cj;});
            visit(a,mid);visit(mid,b);
        }
        nodes[at+6]=double(nodes.size()/8);
    };visit(0,ids.size());return true;
}
std::vector<std::int32_t> MeshCollision::query(const Bounds3& box)const{
    if(nodes.empty())return {};
    // First count grows from a small local buffer only if dense geometry requires it.
    std::vector<std::int32_t> out(std::min<size_t>(64,faces.size()));
    int n=sb_query(nodes.data(),int(nodes.size()/8),box.data(),out.data(),int(out.size()));
    if(n<0){out.resize(faces.size());n=sb_query(nodes.data(),int(nodes.size()/8),box.data(),out.data(),int(out.size()));}
    if(n<0)return {};out.resize(n);std::sort(out.begin(),out.end());return out;
}
std::optional<MeshSupport> MeshCollision::support(double x,double z,double max)const{
    std::optional<MeshSupport> best;
    for(auto i:query({x,-1001.,z,x,max+skin,z})){
        const auto& f=faces[i];if(!f.support||f.normal[1]<=eps||!contains(f,x,z))continue;
        auto y=plane(f,x,z);auto gx=-f.normal[0]/f.normal[1],gz=-f.normal[2]/f.normal[1];
        if(y>max+skin)continue;
        if(!best||y>best->y+eps||(std::abs(y-best->y)<=eps&&std::hypot(gx,gz)>std::hypot(best->gx,best->gz)))best=MeshSupport{y,gx,gz,f.source};
    }return best;
}
std::vector<MeshContact> MeshCollision::contacts(double x,double z,double y,double r,double h)const{
    std::vector<MeshContact> out;
    for(auto i:query({x-r,y+skin,z-r,x+r,y+h-skin,z+r})){
        const auto& f=faces[i];if(f.bounds[4]<=y+skin||f.bounds[1]>=y+h-skin)continue;
        if(f.support&&f.normal[1]>eps){
            const auto k=std::hypot(f.normal[0],f.normal[2])/f.normal[1];
            const auto at=plane(f,x,z);if(y>=at-.004)continue;
            // Permit a connected walkable seam, not a disconnected shelf.
            if(k<=grade){auto top=support(x,z,y+.004);if(top&&top->source==f.source&&std::abs(top->y-y)<=.004&&at-y<=grade*r+.004){
                auto nearest=closest(hull(Poly(f.points.begin(),f.points.end())),x,z);
                if(nearest.distance<=r&&std::abs(plane(f,nearest.point[0],nearest.point[1])-y)<=grade*nearest.distance+.004)continue;
            }}
        }
        auto poly=clip(clip(Poly(f.points.begin(),f.points.end()),y+skin,true),y+h-skin,false);
        auto points=hull(poly);if(points.empty())continue;auto n=closest(points,x,z);
        double depth=n.inside?r+n.distance:r-n.distance;if(depth<=skin)continue;
        auto normal=n.normal;
        if(!n.inside&&n.distance>eps)normal={(x-n.point[0])/n.distance,(z-n.point[1])/n.distance};
        else if(points.size()<3&&std::hypot(f.normal[0],f.normal[2])>eps){auto l=std::hypot(f.normal[0],f.normal[2]);normal={f.normal[0]/l,f.normal[2]/l};}
        out.push_back({normal[0],normal[1],depth,size_t(i)});
    }return out;
}
std::optional<MeshHold> MeshCollision::hold(std::uint32_t source,Point3 o,Point3 d,double reach)const{
    Bounds3 box{};for(int k=0;k<3;k++){auto t=o[k]+reach*d[k];box[k]=std::min(o[k],t)-eps;box[k+3]=std::max(o[k],t)+eps;}
    std::optional<MeshHold> best;double nearest=reach+eps;
    auto sub=[](Point3 a,Point3 b){for(int k=0;k<3;k++)a[k]-=b[k];return a;};
    auto cross3=[](Point3 a,Point3 b){return Point3{a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]};};
    auto dot=[](Point3 a,Point3 b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];};
    for(auto i:query(box)){
        const auto& f=faces[i];if(!f.traverse||(source&&f.source!=source)||dot(f.normal,d)>-.1)continue;
        auto e1=sub(f.points[1],f.points[0]),e2=sub(f.points[2],f.points[0]),h=cross3(d,e2);
        auto det=dot(e1,h);if(std::abs(det)<eps)continue;
        auto s=sub(o,f.points[0]);auto u=dot(s,h)/det;if(u< -eps||u>1+eps)continue;
        auto q=cross3(s,e1);auto v=dot(d,q)/det;if(v< -eps||u+v>1+eps)continue;
        auto t=dot(e2,q)/det;if(t< -eps||t>=nearest)continue;
        nearest=t;auto p=o;for(int k=0;k<3;k++)p[k]+=t*d[k];best=MeshHold{p,f.normal,size_t(i)};
    }return best;
}
double MeshCollision::ceiling(double x,double z,double y,double target,double r,double h)const{
    const auto from=y+h-skin,to=target+h;
    for(auto i:query({x-r,from,z-r,x+r,to,z+r})){
        const auto& f=faces[i];if(f.support?f.normal[1]>=-eps:std::abs(f.normal[1])<eps)continue;
        auto p=clip(Poly(f.points.begin(),f.points.end()),from,true);
        auto lo=std::max(from,f.bounds[1]),hi=std::min(target+h,f.bounds[4]);
        if(hi<lo||!disk(clip(p,hi,false),x,z,r))continue;
        for(int j=0;j<24;++j){auto mid=(lo+hi)*.5;if(disk(clip(p,mid,false),x,z,r))hi=mid;else lo=mid;}
        target=std::min(target,hi-h-skin);
    }return std::max(y,target);
}
}

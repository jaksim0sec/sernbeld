#include "game/world/locomotion.hpp"
#include "game/world/surfaces.hpp"
#include "game/world/world_collision.hpp"
#include <limits>
#include <algorithm>
#include <cmath>
#include <vector>
#ifdef SB_LOCOMOTION_DIAGNOSTICS
#include <cstdio>
#endif
namespace sb {
#ifdef SB_LOCOMOTION_DIAGNOSTICS
static int diagnostic_tick=-1;
// Probe-only experiment: use the same production solver but carry its raw
// binary64 result into the next ordinary tick instead of the integer projection.
// Mask 1=position, 2=velocity; never enabled in production builds.
static double* diagnostic_continuous=nullptr;
static unsigned diagnostic_continuous_mask=0;
void set_locomotion_continuous_state(double* state,unsigned mask){
    diagnostic_continuous=state;diagnostic_continuous_mask=mask;
}
void set_locomotion_diagnostic_tick(int tick){diagnostic_tick=tick;}
#endif
namespace {
constexpr double dt=1./60., radius=.35, body=1.72, skin=.002, step=.48;
constexpr double grade=1.19175359259421, swim_in=1.3, swim_out=1.05, float_feet=1.32;
constexpr double vertical_bound=position_limit/1000.;
double horizontal_bound(const Scene& s){return s.horizontal_limit_mm()/1000.;}
double axis_bound(const Scene& s,unsigned i){return i==1?vertical_bound:horizontal_bound(s);}
struct V {double x,y,z;};
namespace ts=traversal_search;
ts::Key search_key(const Locomotion& m,V p,ts::Attempt kind,double dx,double dz){
    // Scene data is immutable within one Session. Every committed action
    // resets the work, so the retained action identity cannot go stale.
    return {double(kind),p.x,p.y,p.z,dx,dz,double(m.ground),double(m.swimming),double(m.sliding),double(m.exhausted)};
}
template<class F> auto search_attempt(Locomotion& m,V p,ts::Attempt kind,double dx,double dz,std::uint64_t tick,F&& build)->decltype(build()){
    return ts::attempt(m.search,m.search_stats,search_key(m,p,kind,dx,dz),tick,std::forward<F>(build));
}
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
    if(auto c=highland_support(s,x,z,max,radius);c&&*c>y)y=*c;
    if(auto c=collision::cylinder_support(s,x,z,max,radius);c&&*c>y)y=*c;
    if(auto m=s.mesh.support(x,z,max);m&&m->y>y)y=m->y;
    return y;
}
double ceiling(const Scene& s,V p,double target){return collision::ceiling(s,p.x,p.z,p.y,target,radius,body);}
std::vector<collision::Contact> contacts(const Scene& s,V p,const V* from=nullptr){
    const double f[2]={from?from->x:0,from?from->z:0};
    return collision::contacts(s,p.x,p.z,p.y,radius,body,from?f:nullptr);
}
// Original playerSteepGround for the shared scene (no roofs/stairs): exact
// mesh slope first, then the exact terrain triangle at an actual terrain floor.
struct Steep {bool steep=false;double ux=0,uz=0,k=0;};
Steep steep_ground(const Scene& s,double x,double z,double floor){
    if(!std::isfinite(floor))return {};
    auto m=collision::mesh_slope(s,x,z,floor);
    if(m.present)return m.walk?Steep{}:Steep{true,m.slope.ux,m.slope.uz,m.slope.k};
    const auto t=terrain_at(s,x,z);if(std::abs(floor-t.height)>skin)return {};
    const auto k=std::hypot(t.gx,t.gz);return k>grade?Steep{true,t.gx/k,t.gz/k,k}:Steep{};
}
// Original groundSlope: mesh, then an exact terrain support not covered by a
// level registered box top at the same foot point.
Steep ground_slope(const Scene& s,double x,double z,double floor){
    if(!std::isfinite(floor))return {};
    auto m=collision::mesh_slope(s,x,z,floor);
    if(m.present)return m.walk?Steep{}:Steep{true,m.slope.ux,m.slope.uz,m.slope.k};
    const auto t=terrain_at(s,x,z);if(std::abs(t.height-floor)>skin)return {};
    // staticSupport(x,z,floor,0): radius-zero point inside a box top.
    double solid=-std::numeric_limits<double>::infinity();
    for(const auto& box:s.boxes){auto b=metres(box);if(b.y1<=floor+skin&&b.y1>solid&&x>=b.x0&&x<=b.x1&&z>=b.z0&&z<=b.z1)solid=b.y1;}
    if(auto c=highland_support(s,x,z,floor,0);c&&*c>solid)solid=*c;
    if(auto c=collision::cylinder_support(s,x,z,floor,0);c&&*c>solid)solid=*c;
    if(auto m2=s.mesh.support(x,z,floor);m2&&m2->y>solid)solid=m2->y;
    if(std::abs(solid-floor)<=skin)return {};
    const auto k=std::hypot(t.gx,t.gz);return k>grade?Steep{true,t.gx/k,t.gz/k,k}:Steep{};
}
// Original swimExitSupport.
std::optional<double> swim_exit(const Scene& s,double x,double z,double y){
    const double limit=y+step+skin,f=floor_at(s,x,z,limit);
    if(!std::isfinite(f)||f<y-skin||f>limit||steep_ground(s,x,z,f).steep)return {};
    const auto w=water_at(s,x,z);
    if(!w||w->surface-f<=float_feet)return f;
    return {};
}
struct Candidate {V p;std::vector<collision::Contact> hits;};
#ifdef SB_LOCOMOTION_DIAGNOSTICS
void diag_number(double n){if(std::isfinite(n))std::fprintf(stderr,"%.17g",n);else std::fprintf(stderr,"null");}
Candidate trace_candidate(const char* reason,V p,double dx,double dz,double limit,double terrain,double f,Candidate result){
    if(diagnostic_tick>=0){
        std::fprintf(stderr,"SB_DIAG {\"tick\":%d,\"kind\":\"candidate\",\"reason\":\"%s\",\"origin\":[%.17g,%.17g,%.17g],\"delta\":[%.17g,%.17g],\"limit\":",diagnostic_tick,reason,p.x,p.y,p.z,dx,dz);
        diag_number(limit);std::fprintf(stderr,",\"terrain\":");diag_number(terrain);std::fprintf(stderr,",\"floor\":");diag_number(f);
        std::fprintf(stderr,",\"target\":[%.17g,%.17g,%.17g],\"contacts\":[",result.p.x,result.p.y,result.p.z);
        for(size_t i=0;i<result.hits.size();++i){
            const auto& h=result.hits[i];
            std::fprintf(stderr,"%s{\"kind\":%d,\"index\":%u,\"nx\":%.17g,\"nz\":%.17g,\"depth\":%.17g,\"toi\":%.17g}",i?",":"",int(h.collider.kind),h.collider.index,h.nx,h.nz,h.depth,h.toi);
        }
        std::fprintf(stderr,"]}\n");
    }
    return result;
}
#define SB_CANDIDATE(reason,...) trace_candidate(reason,p,dx,dz,limit,terrain,f,__VA_ARGS__)
#define SB_BISECT(lo,hi) do { if(diagnostic_tick>=0)std::fprintf(stderr,"SB_DIAG {\"tick\":%d,\"kind\":\"bisect\",\"lo\":%.17g,\"hi\":%.17g}\n",diagnostic_tick,lo,hi); }while(false)
#else
#define SB_CANDIDATE(reason,...) (__VA_ARGS__)
#define SB_BISECT(lo,hi) do {}while(false)
#endif
collision::Contact blocker(double nx,double nz,double depth){collision::Contact c;c.nx=nx;c.nz=nz;c.depth=depth;return c;}
// Port of Player.candidate() (gameplay.part.js) in its original order:
// pre-rise mesh boundary sweep, terrain barrier, step admission (mesh grade,
// exact ground grade, discontinuity), headroom, endpoint overlap with the
// decreasing-overlap rule, then the continuous static-primitive sweep.
Candidate candidate(const Scene& s,V p,double dx,double dz,bool ground,bool swimming){
    const double bound=horizontal_bound(s);
    V q{std::clamp(p.x+dx,-bound,bound),p.y,std::clamp(p.z+dz,-bound,bound)};
    if(s.bounded&&!s.outer_region){
        // Finite exported tile only; not an original behaviour.
        const auto& t=s.terrain;
        q.x=std::clamp(q.x,t.x/1000.+radius,(t.x+std::int64_t(t.nx-1)*t.cell)/1000.-radius);
        q.z=std::clamp(q.z,t.z/1000.+radius,(t.z+std::int64_t(t.nz-1)*t.cell)/1000.-radius);
    }
    const double mx=q.x-p.x,mz=q.z-p.z;
    const auto exit_floor=swimming?swim_exit(s,q.x,q.z,p.y):std::nullopt;
    const double maxrise=(ground&&!swimming)||exit_floor?step:0.;
    const double limit=p.y+maxrise+skin,terrain=terrain_at(s,q.x,q.z).height;
    const double f=floor_at(s,q.x,q.z,limit);
    collision::MoveContext move{maxrise>0,f,std::isfinite(f)};
    auto side=collision::boundary_sweep(s,p.x,p.z,p.y,mx,mz,radius,body,&move);
    if(!side.empty())return SB_CANDIDATE("boundary",Candidate{q,std::move(side)});
    if(terrain>limit){
        // Authored lab patch edges stand in for original vertical boundary faces.
        for(const auto& r:s.patches){
            if(q.x>=r.minx/1000.&&q.x<r.maxx/1000.&&q.z>=r.minz/1000.&&q.z<r.maxz/1000.){
                if(p.x<r.minx/1000.)return SB_CANDIDATE("terrain-edge",Candidate{q,{blocker(-1,0,terrain-limit)}});
                if(p.x>=r.maxx/1000.)return SB_CANDIDATE("terrain-edge",Candidate{q,{blocker(1,0,terrain-limit)}});
                if(p.z<r.minz/1000.)return SB_CANDIDATE("terrain-edge",Candidate{q,{blocker(0,-1,terrain-limit)}});
                if(p.z>=r.maxz/1000.)return SB_CANDIDATE("terrain-edge",Candidate{q,{blocker(0,1,terrain-limit)}});
            }
        }
        const double len=std::hypot(dx,dz),ex=.07;
        auto T=[&](double x,double z){return terrain_at(s,x,z).height;};
        double nx=T(q.x-ex,q.z)-T(q.x+ex,q.z),nz=T(q.x,q.z-ex)-T(q.x,q.z+ex),n=std::hypot(nx,nz);
        if(n<1e-6){nx=-dx;nz=-dz;n=len?len:1;}
        return SB_CANDIDATE("terrain",Candidate{q,{blocker(nx/n,nz/n,terrain-limit)}});
    }
    double y=p.y;
    if(maxrise>0&&f>y+skin){
        const double rise=f-y,len=std::hypot(dx,dz);
        auto mesh=collision::mesh_slope(s,q.x,q.z,f);
        if(mesh.present&&!mesh.walk&&dx*mesh.slope.ux+dz*mesh.slope.uz>1e-8)return SB_CANDIDATE("mesh-grade",Candidate{q,{blocker(-mesh.slope.ux,-mesh.slope.uz,rise)}});
        const double current=terrain_at(s,p.x,p.z).height;
        if(std::abs(f-terrain)<skin&&std::abs(p.y-current)<.04){
            auto exact=ground_slope(s,q.x,q.z,f);
            if(exact.steep&&dx*exact.ux+dz*exact.uz>1e-8)return SB_CANDIDATE("ground-grade",Candidate{q,{blocker(-exact.ux,-exact.uz,rise)}});
            if(rise>len*grade+1e-5){
                const double e=.035;auto T=[&](double x,double z){return terrain_at(s,x,z).height;};
                const double gx=T(q.x-e,q.z)-T(q.x+e,q.z),gz=T(q.x,q.z-e)-T(q.x,q.z+e),n=std::hypot(gx,gz),l=len?len:1;
                return SB_CANDIDATE("rise",Candidate{q,{blocker(n>1e-6?gx/n:-dx/l,n>1e-6?gz/n:-dz/l,rise)}});
            }
        }
        if(ceiling(s,p,f)<f-skin){const double l=len?len:1;return SB_CANDIDATE("ceiling",Candidate{q,{blocker(-dx/l,-dz/l,rise)}});}
        y=f;
    }
    q.y=y;
    auto hits=contacts(s,q,&p);
    // Existing overlap may only decrease (same collider identity).
    if(!hits.empty()){
        auto prior=contacts(s,{p.x,y,p.z});
        hits.erase(std::remove_if(hits.begin(),hits.end(),[&](const collision::Contact& h){
            return std::any_of(prior.begin(),prior.end(),[&](const collision::Contact& a){return a.collider==h.collider&&h.depth<a.depth-1e-5;});
        }),hits.end());
        if(!hits.empty())return SB_CANDIDATE("overlap",Candidate{q,std::move(hits)});
    }
    // A grazing corner may have been crossed even though the endpoint is clear.
    auto swept=collision::static_sweep(s,p.x,p.z,y,mx,mz,radius,body);
    if(!swept.empty())return SB_CANDIDATE("static-sweep",Candidate{q,std::move(swept)});
    return SB_CANDIDATE("clear",Candidate{q,{}});
}
// Legacy vector clipping with seven bisection probes and four passes;
// no axis-wise fallback or injected depenetration velocity.
bool sweep(const Scene& s,V& p,V& v,double mx,double mz,bool ground,bool swimming,double ux,double uz){
    bool directed=false;
    for(int pass=0;pass<4&&std::hypot(mx,mz)>=1e-7;++pass){
        auto c=candidate(s,p,mx,mz,ground,swimming);
        if(c.hits.empty()){p=c.p;return directed;}
        double lo=0,hi=1;
        for(int j=0;j<7;++j){auto mid=(lo+hi)*.5;if(candidate(s,p,mx*mid,mz*mid,ground,swimming).hits.empty())lo=mid;else hi=mid;}
        SB_BISECT(lo,hi);
        auto hit=candidate(s,p,mx*hi,mz*hi,ground,swimming);
        for(const auto& h:hit.hits)directed|=-(ux*h.nx+uz*h.nz)>=.65;
        if(lo>1e-4){auto ok=candidate(s,p,mx*lo,mz*lo,ground,swimming);if(ok.hits.empty())p=ok.p;}
        mx*=1-lo;mz*=1-lo;
        auto before=std::hypot(mx,mz);
        for(int k=0;k<2;++k)for(const auto& h:hit.hits){
            auto d=mx*h.nx+mz*h.nz;if(d<0){mx-=d*h.nx;mz-=d*h.nz;}
            auto dot=v.x*h.nx+v.z*h.nz;if(dot<0){v.x-=dot*h.nx;v.z-=dot*h.nz;}
        }
        if(std::hypot(mx,mz)>=before-1e-7)break;
    }
    return directed;
}
// Only exact planar box tops qualify in this first traversal increment.
// No implicit climbing on V10 proxy boxes, mesh faces or unregistered geometry.
bool clear_body_uncached(const Scene& s,V p){
    if(s.bounded&&!s.outer_region){const auto& t=s.terrain;if(p.x<t.x/1000.+radius-skin||p.x>(t.x+std::int64_t(t.nx-1)*t.cell)/1000.-radius+skin||p.z<t.z/1000.+radius-skin||p.z>(t.z+std::int64_t(t.nz-1)*t.cell)/1000.-radius+skin)return false;}
    return std::abs(p.x)<horizontal_bound(s)&&std::abs(p.z)<horizontal_bound(s)&&p.y>=terrain_at(s,p.x,p.z).height-skin&&contacts(s,p).empty();
}
bool clear_body(const Scene& s,V p){return ts::memo({ts::clear,p.x,p.y,p.z},[&]{return clear_body_uncached(s,p);});}
double ease(double a,double b,double t){auto u=std::clamp((t-a)/(b-a),0.,1.);return u*u*(3-2*u);}
double unquant(std::int64_t n){return static_cast<double>(n)/micro;}
std::int64_t quant(double n){return std::llround(n*micro);}
double duration(const Mantle& a){return 1.02+(a.ty-a.y)/double(micro)*.17;}
V mantle_body(const Mantle& a,double t){
    const V from{unquant(a.x),unquant(a.y),unquant(a.z)},to{unquant(a.tx),unquant(a.ty),unquant(a.tz)};
    const V approach{unquant(a.ax),from.y,unquant(a.az)};
    if(t<.25){auto u=ease(0,.25,t);return {from.x+(approach.x-from.x)*u,from.y,from.z+(approach.z-from.z)*u};}
    const auto cross=ease(.63,.92,t),lift=ease(.25,.63,t),settle=ease(.92,1,t),over=to.y+.045;
    return {approach.x+(to.x-approach.x)*cross,approach.y+(over-approach.y)*lift+(to.y-over)*settle,approach.z+(to.z-approach.z)*cross};
}
constexpr std::uint32_t mesh_flag=0x80000000u;
const MeshFace* traversal_face(const Scene& s,std::uint32_t id){
    if(!(id&mesh_flag))return nullptr;auto i=(id&~mesh_flag);
    if(!i||i>s.mesh.face_count()||!s.mesh.face(i-1).traverse)return nullptr;return &s.mesh.face(i-1);
}
V mesh_normal(const MeshFace& f){auto k=std::hypot(f.normal[0],f.normal[2]);return k>1e-8?V{f.normal[0]/k,0,f.normal[2]/k}:V{0,0,0};}
std::optional<MeshHold> wall_hold(const Scene& s,const MeshFace& f,V root,double lateral,double y){
    auto n=mesh_normal(f);if(std::hypot(n.x,n.z)<.9)return {};
    // Ray only along this source's outward normal, starting outside the body.
    auto h=s.mesh.hold(f.source,{root.x+n.x*.35+n.z*lateral,y,root.z+n.z*.35-n.x*lateral},{-n.x,0,-n.z},1.25);
    if(!h||h->normal[0]*n.x+h->normal[2]*n.z<.50)return {};
    return h;
}
bool mesh_landing(const Scene& s,const MeshFace& face,V to){
    for(auto [x,z]:{std::pair<double,double>{0,0},{radius,0},{-radius,0},{0,radius},{0,-radius}}){
        auto h=s.mesh.support(to.x+x,to.z+z,to.y+.20);
        if(!h||h->source!=face.source||std::hypot(h->gx,h->gz)>grade||std::abs(h->y-to.y)>.18)return false;
    }return true;
}
bool mesh_mantle_path(const Scene& s,const Mantle& a){
    const auto* face=traversal_face(s,a.source);if(!face)return false;auto n=mesh_normal(*face);
    V from{unquant(a.x),unquant(a.y),unquant(a.z)},to{unquant(a.tx),unquant(a.ty),unquant(a.tz)};
    V approach{unquant(a.ax),from.y,unquant(a.az)};
    double rise=to.y-from.y;if(rise<.20||rise>body+.002||!mesh_landing(s,*face,to))return false;
    // The two palms must actually hit the same source near its crest.
    auto h=wall_hold(s,*face,approach,0,std::min(to.y-.03,from.y+1.48));if(!h)return false;
    auto gap=(from.x-h->point[0])*n.x+(from.z-h->point[2])*n.z;
    if(gap<radius-skin||gap>radius+.19+skin||std::hypot(approach.x-h->point[0]-n.x*.368,approach.z-h->point[2]-n.z*.368)>skin*2||std::abs((approach.x-from.x)*n.z-(approach.z-from.z)*n.x)>.55)return false;
    if(std::hypot(to.x-h->point[0]+n.x*.385,to.z-h->point[2]+n.z*.385)>skin*2)return false;
    for(double side:{-.195,.195})if(!wall_hold(s,*face,approach,side,to.y-.03))return false;
    const int probes=std::max(32,int(std::ceil(duration(a)*60))*2);
    for(int i=0;i<=probes;i++)if(!clear_body(s,mantle_body(a,double(i)/probes)))return false;
    return true;
}
bool mantle_path(const Scene& s,const Mantle& a){
    if(a.source&mesh_flag)return mesh_mantle_path(s,a);
    if(!a.source||a.source>s.boxes.size()||!s.boxes[a.source-1].climbable)return false;
    const auto box=metres(s.boxes[a.source-1]);
    const V to{unquant(a.tx),unquant(a.ty),unquant(a.tz)};
    const double rise=unquant(a.ty-a.y);
    if(rise<.20||rise>body+.002||std::abs(to.y-box.y1)>skin||
       to.x<box.x0+radius-skin||to.x>box.x1-radius+skin||to.z<box.z0+radius-skin||to.z>box.z1-radius+skin||
       std::abs(floor_at(s,to.x,to.z,to.y+skin)-to.y)>skin*2)return false;
    // Bound the saved path to a real face and local reach, not arbitrary world coordinates.
    const double fx=unquant(a.x),fz=unquant(a.z),ax=unquant(a.ax),az=unquant(a.az);
    bool faceValid=false;
    for(int i=0;i<4;++i){
        const double nx=i==0?-1:i==1?1:0,nz=i==2?-1:i==3?1:0;
        const double x=nx<0?box.x0:nx>0?box.x1:to.x,z=nz<0?box.z0:nz>0?box.z1:to.z;
        const auto gap=(fx-x)*nx+(fz-z)*nz;
        if(gap<radius-skin||gap>radius+.19+skin)continue;
        if(std::hypot(ax-x-nx*.368,az-z-nz*.368)>1e-5||std::hypot(to.x-x+nx*.385,to.z-z+nz*.385)>1e-5)continue;
        if(std::abs((fx-x)*nz-(fz-z)*nx)>1e-5)continue;
        faceValid=true;break;
    }
    if(!faceValid)return false;
    const auto count=std::max(16,int(std::ceil(std::hypot(std::hypot(unquant(a.tx-a.x),rise),unquant(a.tz-a.z))/.045)));
    // Validate every committed tick as well as spatial path samples.
    const int probes=std::max(count,int(std::ceil(duration(a)*60))*2);
    for(int i=0;i<=probes;++i)if(!clear_body(s,mantle_body(a,double(i)/probes)))return false;
    return true;
}
bool begin_mantle(const Scene& s,Locomotion& m,V p,double dx,double dz,bool intent,bool legacy_mesh=true,double* distance=nullptr){
    auto mag=std::hypot(dx,dz);if(mag<=.24||m.sliding)return false;dx/=mag;dz/=mag;
    Mantle best;double nearest=1e9;
    for(size_t i=0;i<s.boxes.size();++i){
        if(!s.boxes[i].climbable)continue;
        const auto b=metres(s.boxes[i]);const double rise=b.y1-p.y;
        if(b.y0>p.y+.42||rise<=(m.ground?step+.006:.20)||rise>body+.002)continue;
        for(int face=0;face<4;++face){
            const double nx=face==0?-1:face==1?1:0,nz=face==2?-1:face==3?1:0;
            const double x=nx<0?b.x0:nx>0?b.x1:p.x,z=nz<0?b.z0:nz>0?b.z1:p.z;
            const auto gap=(p.x-x)*nx+(p.z-z)*nz;
            if(gap<radius-skin||gap>radius+.19||gap>=nearest||-(dx*nx+dz*nz)<(intent?.40:.65))continue;
            // Both palm anchors and full foot ring must fit on this same face.
            if((nx&&(z<b.z0+radius||z>b.z1-radius))||(nz&&(x<b.x0+radius||x>b.x1-radius)))continue;
            Mantle a{static_cast<std::uint32_t>(i+1),0,quant(p.x),quant(p.y),quant(p.z),
                quant(x+nx*.368),quant(z+nz*.368),quant(x-nx*.385),quant(b.y1),quant(z-nz*.385)};
            if(m.swimming){auto w=water_at(s,unquant(a.tx),unquant(a.tz));if(w&&w->surface-b.y1>swim_out)continue;}
            if(mantle_path(s,a)){best=a;nearest=gap;}
        }
    }
    // Mesh-only ledges use the actual hit feature, not a generated box.
    if(legacy_mesh)if(auto hit=s.mesh.hold(0,{p.x,p.y+.24,p.z},{dx,0,dz},radius+.19)){
        const auto& face=s.mesh.face(hit->feature);auto n=mesh_normal(face);
        if(-(dx*n.x+dz*n.z)>=(intent?.40:.65)){
            for(double shift:{0.,.16,-.16,.32,-.32,.48,-.48}){
                V aligned{p.x+n.z*shift,p.y,p.z-n.x*shift};
                auto h=s.mesh.support(hit->point[0]+n.z*shift-n.x*.385,hit->point[2]-n.x*shift-n.z*.385,p.y+body);
                if(!h||h->source!=face.source||h->y-p.y<=(m.ground?step+.006:.20)||h->y-p.y>body+.002)continue;
                auto near=wall_hold(s,face,aligned,0,std::min(h->y-.03,p.y+1.48));if(!near)continue;
                auto x=near->point[0],z=near->point[2];double gap=(p.x-x)*n.x+(p.z-z)*n.z;
                Mantle a{mesh_flag|std::uint32_t(hit->feature+1),0,quant(p.x),quant(p.y),quant(p.z),quant(x+n.x*.368),quant(z+n.z*.368),quant(x-n.x*.385),quant(h->y),quant(z-n.z*.385)};
                if(gap<nearest&&mantle_path(s,a)){best=a;nearest=gap;break;}
            }
        }
    }
    if(!best.source)return false;
    if(distance)*distance=nearest;
    m.x=quant(p.x);m.y=quant(p.y);m.z=quant(p.z);
    m.continuous.reset();m.vx=m.vy=m.vz=0;m.ground=m.swimming=m.sliding=false;m.mantle=best;m.grab=0;return true;
}
// Legacy primitive-wall latch and sequential climbs. Explicit grab intent
// is required for tall walls; each action checks two hands/two feet, body
// clearance and a bounded path before it can commit.
V face_normal(unsigned face){return {face==0?-1.:face==1?1.:0.,0,face==2?-1.:face==3?1.:0.};}
V face_point(const Aabb& b,unsigned face,V p){auto n=face_normal(face);return {n.x<0?b.x0:n.x>0?b.x1:p.x,p.y,n.z<0?b.z0:n.z>0?b.z1:p.z};}
V climb_body(const Climb& c,double t){
    auto u=c.ticks==18?ease(0,1,t):ease(.26,1,t);
    return {(c.x+(c.tx-c.x)*u)/micro,(c.y+(c.ty-c.y)*u)/micro,(c.z+(c.tz-c.z)*u)/micro};
}
bool holds(const Aabb& b,unsigned face,V p,unsigned lead){
    const auto n=face_normal(face),f=face_point(b,face,p);
    const auto gap=(p.x-f.x)*n.x+(p.z-f.z)*n.z;
    if(std::abs(gap-.368)>skin)return false;
    for(int side:{-1,1}){
        const double reach=1.46+((side==(lead?1:-1))?.12:-.10);
        const double hand=std::min(p.y+reach,b.y1-.03);
        const double foot=std::max(p.y+((side==(lead?1:-1))?.15:.36),std::min(b.y0+.03,p.y+.45));
        if(hand<b.y0||hand<p.y+.72||foot>b.y1-.002||foot<b.y0)return false;
        const auto inside=[&](double lateral){auto x=f.x+n.z*lateral,z=f.z-n.x*lateral;
            return x>=b.x0-skin&&x<=b.x1+skin&&z>=b.z0-skin&&z<=b.z1+skin;};
        if(!inside(side*.195)||!inside(side*.110))return false;
    }
    return true;
}
V climb_normal(const Scene& s,const Climb& c){
    if(auto f=traversal_face(s,c.source))return mesh_normal(*f);return face_normal(c.face);
}
bool mesh_holds(const Scene& s,const MeshFace& face,V p,unsigned lead){
    auto n=mesh_normal(face);auto center=wall_hold(s,face,p,0,p.y+.20);
    if(!center||std::abs((p.x-center->point[0])*n.x+(p.z-center->point[2])*n.z-.368)>skin*2)return false;
    for(int side:{-1,1}){
        bool hand=false,foot=false;double want=p.y+1.46+(side==(lead?1:-1)?.12:-.10);
        for(double drop:{0.,.14,.28,.42,.56,.70,.84})if(want-drop>=p.y+.72&&wall_hold(s,face,p,side*.195,want-drop)){hand=true;break;}
        for(double dy:{.15,.36,.48,.60})if(wall_hold(s,face,p,side*.110,p.y+dy)){foot=true;break;}
        if(!hand||!foot)return false;
    }return true;
}
bool climb_path(const Scene& s,const Climb& c){
    if(c.source&mesh_flag){
        auto* face=traversal_face(s,c.source);
        if(!face||c.face!=0||c.lead>1||c.boost>1||(c.ticks!=18&&c.ticks!=28&&c.ticks!=21)||c.elapsed>c.ticks)return false;
        V a{unquant(c.x),unquant(c.y),unquant(c.z)},b{unquant(c.tx),unquant(c.ty),unquant(c.tz)};
        if(!mesh_holds(s,*face,b,c.lead))return false;
        if(c.ticks==18){if(std::abs(b.y-a.y)>skin||std::hypot(b.x-a.x,b.z-a.z)>.21)return false;}
        else if(!mesh_holds(s,*face,a,1-c.lead)||std::hypot(b.x-a.x,b.z-a.z)>.65||std::abs(b.y-a.y)>(c.boost?.451:.301))return false;
        for(unsigned i=0;i<=c.ticks*2;++i)if(!clear_body(s,climb_body(c,double(i)/(c.ticks*2))))return false;
        return true;
    }
    if(!c.source||c.source>s.boxes.size()||!s.boxes[c.source-1].climbable||c.face>3||c.lead>1||c.boost>1||
       (c.ticks!=18&&c.ticks!=28&&c.ticks!=21)||c.elapsed>c.ticks)return false;
    auto b=metres(s.boxes[c.source-1]);V a{unquant(c.x),unquant(c.y),unquant(c.z)},z{unquant(c.tx),unquant(c.ty),unquant(c.tz)};
    if(!holds(b,c.face,z,c.lead))return false;
    if(c.ticks==18){auto n=face_normal(c.face),f=face_point(b,c.face,a);auto gap=(a.x-f.x)*n.x+(a.z-f.z)*n.z;
        if(gap<radius-skin||gap>radius+.19+skin||std::abs(z.y-a.y)>skin||std::hypot(z.x-a.x,z.z-a.z)>.21)return false;
    }else{
        if(!holds(b,c.face,a,1-c.lead)||std::hypot(z.x-a.x,z.z-a.z)>.301||std::abs(z.y-a.y)>(c.boost?.451:.301))return false;
    }
    for(unsigned i=0;i<=c.ticks*2;++i)if(!clear_body(s,climb_body(c,double(i)/(c.ticks*2))))return false;
    return true;
}
bool latch(const Scene& s,Locomotion& m,V p,double dx,double dz,bool legacy_mesh=true,double* distance=nullptr){
    if(m.exhausted||m.sliding)return false;
    auto mag=std::hypot(dx,dz);if(mag<=.24)return false;dx/=mag;dz/=mag;
    Climb best;double closest=1e9;
    for(size_t i=0;i<s.boxes.size();++i){
        if(!s.boxes[i].climbable)continue;auto b=metres(s.boxes[i]);
        if(b.y1-p.y<=body+.002||b.y0>p.y+.42)continue;
        for(unsigned face=0;face<4;++face){
            auto n=face_normal(face),f=face_point(b,face,p);auto gap=(p.x-f.x)*n.x+(p.z-f.z)*n.z;
            if(gap<radius-skin||gap>radius+.19||gap>=closest||-(dx*n.x+dz*n.z)<.40)continue;
            Climb c{std::uint32_t(i+1),face,0,18,0,0,quant(p.x),quant(p.y),quant(p.z),quant(f.x+n.x*.368),quant(p.y),quant(f.z+n.z*.368)};
            if(climb_path(s,c)){best=c;closest=gap;}
        }
    }
    if(legacy_mesh)if(auto hit=s.mesh.hold(0,{p.x,p.y+.20,p.z},{dx,0,dz},radius+.19)){
        const auto& face=s.mesh.face(hit->feature);auto n=mesh_normal(face);
        auto gap=(p.x-hit->point[0])*n.x+(p.z-hit->point[2])*n.z;
        if(gap>=radius-skin&&gap<=radius+.19&&gap<closest&&-(dx*n.x+dz*n.z)>=.40){
            Climb c{mesh_flag|std::uint32_t(hit->feature+1),0,0,18,0,0,quant(p.x),quant(p.y),quant(p.z),quant(hit->point[0]+n.x*.368),quant(p.y),quant(hit->point[2]+n.z*.368)};
            if(climb_path(s,c)){best=c;closest=gap;}
        }
    }
    if(!best.source)return false;
    if(distance)*distance=closest;
    m.x=quant(p.x);m.y=quant(p.y);m.z=quant(p.z);
    m.continuous.reset();m.climb=best;m.grab=0;m.ground=m.swimming=m.sliding=false;m.vx=m.vy=m.vz=0;return true;
}
void release_climb(const Scene& s,Locomotion& m){
    m.continuous.reset();
    auto n=climb_normal(s,m.climb);m.climb={};m.climb_drain=0;m.grab=0;m.vx=quant(n.x*.9);m.vz=quant(n.z*.9);m.vy=-250000;
}
void advance_climb(const Scene& s,Locomotion& m,Move cmd){
    m.continuous.reset();
    auto& c=m.climb;auto n=climb_normal(s,c);
    const double dx=cmd.x/1000.,dz=-cmd.z/1000.,up=-(dx*n.x+dz*n.z),side=dx*n.z-dz*n.x;
    const bool wantBoost=cmd.jump||m.climb_drain>0;
    if(cmd.jump)m.climb_drain=48;else if(m.climb_drain>0)--m.climb_drain;
    if(up<-.65&&-up>std::abs(side)&&!wantBoost){release_climb(s,m);return;}
    // 6.5 stamina/s = 13 units/tick in the existing 1/120 SP unit.
    m.stamina=std::max(0,m.stamina-13);m.wait=48;
    if(!m.stamina){m.exhausted=true;release_climb(s,m);return;}
    if(c.elapsed<c.ticks){
        ++c.elapsed;auto p=climb_body(c,double(c.elapsed)/c.ticks);
        if(!clear_body(s,p)){release_climb(s,m);return;}
        m.x=quant(p.x);m.y=quant(p.y);m.z=quant(p.z);
        if(c.elapsed<c.ticks)return;
    }
    if(std::abs(up)<=.20&&std::abs(side)<=.20&&!wantBoost)return;
    const V p{unquant(m.x),unquant(m.y),unquant(m.z)};const auto* mesh=traversal_face(s,c.source);
    const double crest=mesh?1.53:metres(s.boxes[c.source-1]).y1-p.y;
    if((up>.20||wantBoost)&&crest<=1.53&&crest>=.20){
        // Crest is the same fully validated original mantle path.
        auto old=c;c={};
        if(begin_mantle(s,m,p,-n.x,-n.z,true)){m.climb_drain=0;return;}
        c=old;
    }
    const bool boost=wantBoost&&up>=-.20&&m.stamina>1225;
    const double amount=boost?.45:.30;
    const double mag=std::hypot(up,side);
    const double rise=boost?amount:std::abs(up)>.20?amount*up/std::max(.20,mag):0.;
    const double across=boost?0.:std::abs(side)>.20?.30*side/std::max(.20,mag):0.;
    if(std::abs(rise)<1e-6&&std::abs(across)<1e-6)return;
    for(double factor:{1.,.6666666667,.4}){
        V to{p.x+n.z*across*factor,p.y+rise*factor,p.z-n.x*across*factor};
        if(mesh){
            auto h=wall_hold(s,*mesh,to,0,to.y+.20);if(!h)continue;
            to.x=h->point[0]+n.x*.368;to.z=h->point[2]+n.z*.368;
        }
        Climb next{c.source,c.face,0,boost?21u:28u,1-c.lead,boost?1u:0u,quant(p.x),quant(p.y),quant(p.z),quant(to.x),quant(to.y),quant(to.z)};
        if(climb_path(s,next)){if(boost){m.stamina-=960;m.climb_drain=0;}c=next;return;}
    }
}
void advance_mantle(const Scene& s,Locomotion& m){
    m.continuous.reset();
    auto& a=m.mantle;
    const double t=std::min(1.,(++a.elapsed)*dt/duration(a));
    const auto p=mantle_body(a,t);
    if(!clear_body(s,p)){a={};m.vy=-250000;return;}
    m.x=quant(p.x);m.y=quant(p.y);m.z=quant(p.z);
    if(t>=1){m.ground=true;a={};}
}

// Original source mesh planner, against immutable registered geometry.
// The source's mutable registration/revision and bounded memo continuation
// are separate from these geometric/action semantics (see TRACE).
constexpr double wall_gap=.368,reach=.19,cos_slide=.6427876096865394;
constexpr double infinite=std::numeric_limits<double>::infinity();
V v3(const Point3& p){return {p[0],p[1],p[2]};}
Point3 point(V p){return {p.x,p.y,p.z};}
Point3 across(const MeshTraversal& a,double side,double along,double y){
    return {a.x+a.nz*side-a.nx*along,y,a.z-a.nx*side-a.nz*along};
}
std::uint32_t mesh_source(const Scene& s,const MeshTraversal& a){
    return a.feature&&a.feature<=s.mesh.face_count()?s.mesh.face(a.feature-1).source:0;
}
// Keep the historical box feature namespace and append immutable authored
// analytic instances. No legacy index or serialized action changes.
struct TraversalPrimitive {
    Aabb bounds{};double cx=0,cz=0,hx=0,hz=0,c=1,s=0;
    bool cylinder=false,climbable=false,authored=false;
};
std::size_t primitive_count(const Scene& s){return s.boxes.size()+s.highland_primitives.size();}
std::optional<TraversalPrimitive> traversal_box(const Scene& s,std::uint32_t feature){
    if(!box_traversal_feature(feature))return {};
    const auto index=feature&~box_traversal_flag;
    if(!index||index>primitive_count(s))return {};
    if(index<=s.boxes.size()){
        const auto& box=s.boxes[index-1];const auto b=metres(box);
        return TraversalPrimitive{b,(b.x0+b.x1)/2,(b.z0+b.z1)/2,(b.x1-b.x0)/2,(b.z1-b.z0)/2,1,0,false,box.climbable,false};
    }
    const auto& o=s.highland_primitives[index-s.boxes.size()-1];
    return TraversalPrimitive{{o.x-o.hx,o.bottom,o.z-o.hz,o.x+o.hx,o.top,o.z+o.hz},o.x,o.z,o.hx,o.hz,o.c,o.s,o.cylinder,!o.walking_only&&(!o.cylinder||o.hx>=.3),true};
}
std::uint32_t primitive_feature(std::size_t i){return box_traversal_flag|std::uint32_t(i+1);}
std::array<double,2> primitive_local(const TraversalPrimitive& b,double x,double z){
    const auto dx=x-b.cx,dz=z-b.cz;return {dx*b.c-dz*b.s,dx*b.s+dz*b.c};
}
Point3 primitive_world(const TraversalPrimitive& b,double x,double z,double y){
    return {b.cx+x*b.c+z*b.s,y,b.cz-x*b.s+z*b.c};
}
bool primitive_inside(const TraversalPrimitive& b,double x,double z,double margin=0){
    if(!b.authored)return x>=b.bounds.x0-margin&&x<=b.bounds.x1+margin&&z>=b.bounds.z0-margin&&z<=b.bounds.z1+margin;
    const auto q=primitive_local(b,x,z);
    return b.cylinder?std::hypot(q[0],q[1])<=b.hx+margin:std::abs(q[0])<=b.hx+margin&&std::abs(q[1])<=b.hz+margin;
}
Point3 primitive_point(const TraversalPrimitive& b,const MeshTraversal& a,double side,double y,Point3& n){
    if(!b.cylinder){n={a.nx,0,a.nz};return across(a,side,0,y);}
    const double t=side/b.hx,c=std::cos(t),s=std::sin(t);
    n={a.nx*c+a.nz*s,0,a.nz*c-a.nx*s};
    return {b.cx+n[0]*b.hx,y,b.cz+n[2]*b.hx};
}
std::uint64_t surface_key(const Scene& s,std::uint32_t feature){
    if(feature==terrain_traversal_feature)return 0;
    if(traversal_box(s,feature))return (std::uint64_t(1)<<32)|feature;
    return feature&&feature<=s.mesh.face_count()?s.mesh.face(feature-1).source:0;
}
bool box_inside(const Aabb& b,double x,double z,double margin=0){
    return x>=b.x0-margin&&x<=b.x1+margin&&z>=b.z0-margin&&z<=b.z1+margin;
}
std::optional<Hit> box_touch(const Aabb& b,double x,double z,double r){
    // Original axis-aligned playerContact (scene boxes have no yaw).
    const double cx=(b.x0+b.x1)/2,cz=(b.z0+b.z1)/2,hx=(b.x1-b.x0)/2,hz=(b.z1-b.z0)/2;
    const double lx=x-cx,lz=z-cz;
    double dx=lx-std::clamp(lx,-hx,hx),dz=lz-std::clamp(lz,-hz,hz),d=std::hypot(dx,dz),depth=r-d;
    if(d>1e-8){if(depth<=skin)return {};dx/=d;dz/=d;}
    else{const double a=hx-std::abs(lx),c=hz-std::abs(lz);
        if(a<c){dx=lx<0?-1:1;dz=0;depth=r+a;}else{dx=0;dz=lz<0?-1:1;depth=r+c;}}
    return Hit{dx,dz,depth,0};
}
std::optional<Hit> primitive_touch(const TraversalPrimitive& b,double x,double z,double r){
    if(!b.authored)return box_touch(b.bounds,x,z,r);
    const auto q=primitive_local(b,x,z);const double lx=q[0],lz=q[1];
    if(b.cylinder){const double d=std::hypot(lx,lz),depth=b.hx+r-d;if(depth<=skin)return {};return Hit{d>1e-8?lx/d:1,d>1e-8?lz/d:0,depth,0};}
    double dx=lx-std::clamp(lx,-b.hx,b.hx),dz=lz-std::clamp(lz,-b.hz,b.hz),d=std::hypot(dx,dz),depth=r-d;
    if(d>1e-8){if(depth<=skin)return {};dx/=d;dz/=d;}
    else{const double a=b.hx-std::abs(lx),c=b.hz-std::abs(lz);
        if(a<c){dx=lx<0?-1:1;dz=0;depth=r+a;}else{dx=0;dz=lz<0?-1:1;depth=r+c;}}
    return Hit{dx*b.c+dz*b.s,-dx*b.s+dz*b.c,depth,0};
}
std::optional<collision::ClimbFace> box_face(const Scene& s,const MeshTraversal& a,double side,double y){
    const auto box=traversal_box(s,a.feature);if(!box||!box->climbable)return {};
    const auto b=box->bounds;Point3 n{};const auto p=primitive_point(*box,a,side,y,n);
    if(y<b.y0||y>b.y1||!primitive_inside(*box,p[0]-n[0]*.012,p[2]-n[2]*.012)||terrain_at(s,p[0]+n[0]*.045,p[2]+n[2]*.045).height>y+.015)return {};
    return collision::ClimbFace{p,n,0,infinite,std::size_t(a.feature-1)};
}
double point_floor(const Scene& s,double x,double z,double maximum){
    double y=terrain_at(s,x,z).height;if(y>maximum+skin)y=-infinite;
    for(const auto& box:s.boxes){const auto b=metres(box);if(b.y1<=maximum+skin&&b.y1>y&&box_inside(b,x,z))y=b.y1;}
    if(auto c=highland_support(s,x,z,maximum,0);c&&*c>y)y=*c;
    if(auto c=collision::cylinder_support(s,x,z,maximum,0);c&&*c>y)y=*c;
    if(auto top=collision::mesh_traversal_support(s,x,z,maximum,-infinite);top&&top->point[1]>y)y=top->point[1];
    return y;
}
double terrain_grade(const Scene& s,const MeshTraversal& a,double along,double side=0){
    const auto near=across(a,side,along-.055,0),far=across(a,side,along+.055,0);
    return (terrain_at(s,far[0],far[2]).height-terrain_at(s,near[0],near[2]).height)/.11;
}
// Original traversalFaceAtUncached terrain adapter: directed horizontal
// ray, 24 intervals, ten bisections, then local grade rejection. Do not
// replace the authored heightfield with a generated wall or mesh proxy.
std::optional<collision::ClimbFace> terrain_face(const Scene& s,const MeshTraversal& a,double side,double y,double hint){
    const auto height=[&](double along){const auto p=across(a,side,along,0);return terrain_at(s,p[0],p[2]).height;};
    double lo=hint-.48,low=height(lo);
    for(int i=1;i<=24;++i){
        double hi=hint-.48+i*.12,high=height(hi);
        if(low<=y&&high>=y&&high-low>.02){
            for(int j=0;j<10;++j){const double mid=(lo+hi)*.5;if(height(mid)<y)lo=mid;else hi=mid;}
            const double along=(lo+hi)*.5,g=terrain_grade(s,a,along,side);
            if(g<grade-.04)return {};
            const double l=std::hypot(g,1.);
            auto p=across(a,side,along,height(along));
            return collision::ClimbFace{p,{a.nx*g/l,1/l,a.nz*g/l},along,g,std::size_t(terrain_traversal_feature-1)};
        }
        lo=hi;low=high;
    }
    return {};
}
std::optional<collision::ClimbFace> face_at_uncached(const Scene& s,const MeshTraversal& a,double side,double y,double hint){
    if(a.feature==terrain_traversal_feature)return terrain_face(s,a,side,y,hint);
    if(box_traversal_feature(a.feature)){
        if(auto h=box_face(s,a,side,y))return h;
        for(const auto& lower:a.lower){MeshTraversal f;f.feature=lower.feature;f.x=lower.x;f.z=lower.z;f.nx=lower.nx;f.nz=lower.nz;if(auto h=box_face(s,f,side,y))return h;}
        return {};
    }
    const auto q=across(a,side,0,y);
    return collision::mesh_climb_face(s,mesh_source(s,a),q[0],q[2],y,-a.nx,-a.nz,hint-.65,hint+1.55);
}
std::optional<collision::ClimbFace> face_at(const Scene& s,const MeshTraversal& a,double side,double y,double hint){
    const auto feature=box_traversal_feature(a.feature)||a.feature==terrain_traversal_feature?a.feature:mesh_source(s,a);
    ts::Key key{ts::hold,double(feature),double(box_traversal_feature(a.feature)),a.x,a.z,a.nx,a.nz,side,y,hint};
    for(const auto& f:a.lower)key.insert(key.end(),{double(f.feature),f.x,f.z,f.nx,f.nz});
    return ts::memo(std::move(key),[&]{return face_at_uncached(s,a,side,y,hint);});
}
MeshAnchor anchor(const collision::ClimbFace& h){return {std::uint32_t(h.feature+1),h.point,h.normal};}
MeshAnchor anchor(const collision::MantlePoint& h){return {std::uint32_t(h.feature+1),h.point,h.normal};}
double horizontal(const Point3& a,const Point3& b){return std::hypot(a[0]-b[0],a[2]-b[2]);}
double distance3(const Point3& a,const Point3& b){return std::hypot(horizontal(a,b),a[1]-b[1]);}
bool inclined_reach(const MeshTraversal& a,const Point3& root,const MeshAnchor& hold,double tilt,bool retained=false){
    const double dx=hold.point[0]-root[0],dy=hold.point[1]-root[1],dz=hold.point[2]-root[2];
    const double sn=std::sin(tilt),cs=std::cos(tilt),outward=dx*a.nx+dz*a.nz;
    if(hold.normal[1]>cos_slide&&std::hypot(dx,dz)>.85)return false;
    return dy*cs-outward*sn>=(retained?.80:1.10)&&
           std::hypot(dx+a.nx*1.35*sn,dz+a.nz*1.35*sn)<=.85;
}
// Original meshCoplanarClimbFace: adjacent source search in registration
// order, signed interval and nearest absolute offset. Mixed primitive/mesh
// transfer is still a distinct adapter; a real primitive candidate retains
// its source precedence rather than silently falling through to a mesh.
std::optional<collision::ClimbFace> mesh_coplanar_uncached(const Scene& s,double x,double z,double y,double nx,double nz){
    constexpr double eps=.003;
    for(std::size_t i=0;i<s.boxes.size();++i){
        const auto& b=s.boxes[i];if(!b.climbable)continue;
        const auto a=metres(b);if(y<a.y0-1e-8||y>a.y1+1e-8)continue;
        const bool on_x=std::abs(nx)>.9999&&std::abs(nz)<.015&&
            std::abs(x-(nx<0?a.x0:a.x1))<=eps&&z>=a.z0-1e-8&&z<=a.z1+1e-8;
        const bool on_z=std::abs(nz)>.9999&&std::abs(nx)<.015&&
            std::abs(z-(nz<0?a.z0:a.z1))<=eps&&x>=a.x0-1e-8&&x<=a.x1+1e-8;
        if(on_x||on_z){
            const double px=on_x?(nx<0?a.x0:a.x1):x,pz=on_z?(nz<0?a.z0:a.z1):z;
            const double mx=on_x?(nx<0?-1.:1.):0.,mz=on_z?(nz<0?-1.:1.):0.;
            if(terrain_at(s,px+mx*.045,pz+mz*.045).height>y+.015)continue;
            return collision::ClimbFace{{px,y,pz},{mx,0,mz},0,infinite,std::size_t((box_traversal_flag|std::uint32_t(i+1))-1)};
        }
    }
    for(std::size_t i=s.boxes.size();i<primitive_count(s);++i){
        const auto b=traversal_box(s,primitive_feature(i));if(!b||b->cylinder||!b->climbable||y<b->bounds.y0-1e-8||y>b->bounds.y1+1e-8)continue;
        const auto q=primitive_local(*b,x,z);const double u=nx*b->c-nz*b->s,v=nx*b->s+nz*b->c;
        const bool on_x=std::abs(u)>.9999&&std::abs(v)<.015&&std::abs(q[0]-(u<0?-b->hx:b->hx))<=eps&&std::abs(q[1])<=b->hz+1e-8;
        const bool on_z=std::abs(v)>.9999&&std::abs(u)<.015&&std::abs(q[1]-(v<0?-b->hz:b->hz))<=eps&&std::abs(q[0])<=b->hx+1e-8;
        if(!on_x&&!on_z)continue;
        const double sign=(on_x?u:v)<0?-1.:1.,mx=sign*(on_x?b->c:b->s),mz=sign*(on_x?-b->s:b->c);
        const auto p=primitive_world(*b,on_x?sign*b->hx:q[0],on_x?q[1]:sign*b->hz,y);
        if(terrain_at(s,p[0]+mx*.045,p[2]+mz*.045).height>y+.015)continue;
        return collision::ClimbFace{p,{mx,0,mz},0,infinite,std::size_t(primitive_feature(i)-1)};
    }
    std::optional<collision::ClimbFace> best;
    for(auto k:s.mesh.source_candidates({x-eps,y-1e-7,z-eps,x+eps,y+1e-7,z+eps})){
        const auto& source=s.mesh.source_at(k);const auto& b=source.bounds;
        if(!source.support||!source.traverse||x<b[0]-eps||x>b[3]+eps||z<b[2]-eps||z>b[5]+eps||y<b[1]-1e-7||y>b[4]+1e-7)continue;
        auto hit=collision::mesh_climb_face(s,source.id,x,z,y,-nx,-nz,-eps,eps);
        if(!hit||std::abs(hit->normal[1])>.000001||hit->normal[0]*nx+hit->normal[2]*nz<.9999)continue;
        if(!best||std::abs(hit->along)<std::abs(best->along))best=hit;
    }
    return best;
}
std::optional<collision::ClimbFace> mesh_coplanar_at(const Scene& s,double x,double z,double y,double nx,double nz){
    return ts::memo({ts::coplanar,x,z,y,nx,nz},[&]{return mesh_coplanar_uncached(s,x,z,y,nx,nz);});
}
bool mesh_contacts_at(const Scene& s,MeshTraversal& a,int lead,int moving=-1,bool* crossed=nullptr,std::uint64_t old_source=0){
    const auto& root=a.to;const double y=root[1],scale=std::cos(a.tilt);
    const bool terrain=a.feature==terrain_traversal_feature;
    const auto primitive=traversal_box(s,a.feature);
    const bool has_root=(!terrain&&!primitive)||crossed;
    const bool inclined=std::abs(a.tilt)>1e-6;
    const auto resolve=[&](double side,double y){
        if(!crossed)return face_at(s,a,side,y,a.along);
        const auto q=across(a,side,0,y);
        auto h=mesh_coplanar_at(s,q[0],q[2],y,a.nx,a.nz);
        if(h&&surface_key(s,std::uint32_t(h->feature+1))!=old_source)*crossed=true;
        return h;
    };
    for(int i=0;i<2;++i){
        const int sign=i==0?-1:1;const bool hand=moving<0||moving==i,foot=moving<0||moving!=i;
        if(hand){
            double want=y+(1.46+(sign==lead?.12:-.10))*scale;
            if(primitive&&!crossed)want=std::min(want,primitive->bounds.y1-.03);
            MeshAnchor h{};
            for(double drop:{0.,.14,.28,.42,.56,.70,.84,.98}){
                if(a.steep_side&&want-drop<y+.94)break;
                auto f=resolve(sign*.195,want-drop);if(!f)continue;
                auto c=anchor(*f);
                if(inclined?inclined_reach(a,root,c,a.tilt):!has_root||horizontal(root,c.point)<=.85){h=c;break;}
            }
            if(!h.feature)return false;a.holds[i]=h;
        }
        if(foot){
            double want=y+(a.steep_side?(sign==lead?.46:.52):(sign==lead?.15:.36))*scale;
            if(primitive&&!crossed)want=std::max(want,std::min(primitive->bounds.y0+.03,want+.3));
            MeshAnchor h{};
            for(double offset:{0.,.12,.24,-.12,.36}){
                if(!has_root&&offset!=0)break;
                auto f=resolve(sign*.110,want+offset);
                if(f&&(!has_root||horizontal(root,f->point)<=.85)){h=anchor(*f);break;}
            }
            if(!h.feature)return false;a.holds[2+i]=h;
        }
    }
    return true;
}
V entry_body(const MeshTraversal& a,V target,double t){
    const auto from=v3(a.from);
    if(!a.entry_via)return {from.x+(target.x-from.x)*t,from.y+(target.y-from.y)*t,from.z+(target.z-from.z)*t};
    const auto via=v3(*a.entry_via);
    const double first=distance3(a.from,*a.entry_via),last=distance3(*a.entry_via,point(target));
    const double split=first/(first+last);
    const bool before=t<split;const auto f=before?from:via,g=before?via:target;
    const auto u=before?ease(0,split,t):ease(split,1,t);
    return {f.x+(g.x-f.x)*u,f.y+(g.y-f.y)*u,f.z+(g.z-f.z)*u};
}
V mesh_action_body(const MeshTraversal& a,double t){
    const auto from=v3(a.from),to=v3(a.to);
    if(a.kind==1){
        const auto approach=a.approach?v3(*a.approach):from;
        if(t<.25){
            auto p=entry_body(a,approach,ease(approach.y<from.y?.06:0.,.25,t));
            p.y=from.y+(approach.y-from.y)*ease(0,.10,t);return p;
        }
        const auto lift=ease(.25,.63,t),cross=ease(.63,.92,t),settle=ease(.92,1,t);
        return {approach.x+(to.x-approach.x)*cross,approach.y+(a.over-approach.y)*lift+(to.y-a.over)*settle,approach.z+(to.z-approach.z)*cross};
    }
    if(a.kind==4){
        const auto u=ease(a.lift_first?.53:.31,1,t);
        return {from.x+(to.x-from.x)*u,from.y+(a.over-from.y)*ease(0,a.lift_first?.51:.67,t)-(a.over-to.y)*ease(a.lift_first?.91:.75,1,t),from.z+(to.z-from.z)*u};
    }
    if(a.kind==2&&a.entry_via)return entry_body(a,to,t);
    const auto u=a.kind==3?ease(.26,1,t):ease(0,1,t);
    return {from.x+(to.x-from.x)*u,from.y+(to.y-from.y)*u,from.z+(to.z-from.z)*u};
}
bool mesh_action_landing(const Scene& s,const MeshTraversal& a){
    const auto p=v3(a.to);
    const auto h=point_floor(s,p.x,p.z,p.y+skin);
    return std::isfinite(h)&&std::abs(h-p.y)<=skin*2&&!steep_ground(s,p.x,p.z,p.y).steep;
}
bool mesh_action_path(const Scene& s,const MeshTraversal& a){
    const int n=std::max(16,int(std::ceil(distance3(a.from,a.to)/.045)));
    for(int i=1;i<=n;++i)if(!clear_body(s,mesh_action_body(a,double(i)/n)))return false;
    // Also validate actual 60 Hz positions, not just spatial samples.
    for(unsigned i=1;i<=unsigned(std::ceil(a.duration/dt));++i)
        if(!clear_body_uncached(s,mesh_action_body(a,std::min(1.,i*dt/a.duration))))return false;
    return (a.kind!=1&&a.kind!=4)||mesh_action_landing(s,a);
}
bool retained_pair(const MeshTraversal& a){
    const int moving=int(a.moving),hand=1-moving,foot=2+moving;
    const bool inclined=std::abs(a.tilt)>1e-6;
    if(inclined&&!inclined_reach(a,a.to,a.holds[hand],a.tilt,true))return false;
    if(a.feature!=terrain_traversal_feature&&((!inclined&&horizontal(a.to,a.holds[hand].point)>.85)||horizontal(a.to,a.holds[foot].point)>.85))return false;
    if(a.steep_side){
        const auto& h=a.holds[hand].point;
        const double side=(h[0]-a.to[0])*a.nz-(h[2]-a.to[2])*a.nx;
        if(h[1]<a.to[1]+.91||std::abs(side-(moving==0?.14:-.14))>.31)return false;
    }
    return true;
}
std::optional<MeshTraversal> mesh_pose(const Scene& s,MeshTraversal frame,const collision::ClimbFace& face,double y,int lead,int moving=-1){
    frame.along=face.along;
    const double base=std::atan(1/face.grade);double profile=base;
    if(!frame.steep_side)for(double height:{1.26,1.10,.94}){
        if(auto upper=face_at(s,frame,0,y+height,frame.along)){
            profile=std::clamp(std::atan2(upper->along-frame.along,height),-.38,.75);break;
        }
    }
    for(double gap:{wall_gap,wall_gap+.08,wall_gap+.16,wall_gap+.24,wall_gap+.32}){
        auto a=frame;a.to={face.point[0]+a.nx*gap,y,face.point[2]+a.nz*gap};
        if(!clear_body(s,v3(a.to)))continue;
        a.tilt=base;
        if(profile!=base)for(double mix:{1.,.75,.50,.25}){
            const double candidate=base+mix*(profile-base);bool safe=true;
            for(double h:{.63,.91,1.19,1.48,1.63}){
                const double rise=h*std::cos(candidate),lean=h*std::sin(candidate);
                const double x=a.to[0]-a.nx*lean,z=a.to[2]-a.nz*lean,bot=y+rise-.12;
                if(!ts::memo({ts::lean_clear,x,z,bot},[&]{
                    const auto hits=collision::contacts(s,x,z,bot,.15,.24);
                    return std::none_of(hits.begin(),hits.end(),[](const auto& c){return c.collider.kind!=collision::Kind::box;});
                })){safe=false;break;}
            }
            if(safe){a.tilt=candidate;break;}
        }
        if(mesh_contacts_at(s,a,lead,moving)&&(moving<0||retained_pair(a))&&mesh_action_path(s,a))return a;
    }
    return {};
}
std::optional<MeshTraversal> mesh_latch(const Scene& s,V p,const collision::MeshEntry& e,double dx,double dz,bool automatic){
    MeshTraversal a;a.kind=2;a.feature=std::uint32_t(e.face+1);a.from=point(p);a.x=p.x;a.z=p.z;a.duration=.30;a.moving=1;
    const bool vertical=std::abs(e.normal[1])<1e-8;
    const double h=std::hypot(e.normal[0],e.normal[2]);if(h<1e-8)return {};
    a.nx=vertical?e.normal[0]:-dx;a.nz=vertical?e.normal[2]:-dz;
    bool sloped_top=false;
    if(vertical){
        const auto q=across(a,0,radius+reach+skin,p.y);
        auto top=collision::mesh_traversal_support(s,q[0],q[2],infinite,-infinite);
        if(top&&s.mesh.face(top->feature).source==e.source){
            sloped_top=top->normal[1]<.9999;a.steep_side=top->normal[1]<cos_slide;
        }
    }
    auto attempt=[&](MeshTraversal frame)->std::optional<MeshTraversal>{
        for(double rise:{.12,.24,.36,.48,.60}){
            auto f=face_at(s,frame,0,p.y+rise,0);
            if(!f||f->grade<grade-.04||(automatic&&!sloped_top&&std::abs(f->normal[1])<.17364817766693041)||f->along<0||f->along>radius+reach+.3)continue;
            if(auto pose=mesh_pose(s,frame,*f,p.y+rise,1))return pose;
        }
        return {};
    };
    const double incidence=-(e.normal[0]*dx+e.normal[2]*dz)/h;
    if(!automatic&&!vertical&&incidence>=.40&&incidence<.98){
        auto b=a;b.nx=e.normal[0]/h;b.nz=e.normal[2]/h;if(auto pose=attempt(b))return pose;
    }
    return attempt(a);
}
std::optional<MeshTraversal> mesh_mantle(const Scene& s,V p,const collision::MeshEntry& e,double dx,double dz,double min_rise,bool swimming){
    std::optional<MeshTraversal> accepted;
    collision::visit_mesh_mantle_plans(s,e,p.x,p.z,p.y,dx,dz,radius,body,min_rise,reach,[&](const auto& plan){
        MeshTraversal a;a.kind=1;a.feature=std::uint32_t(e.face+1);a.x=p.x;a.z=p.z;a.nx=plan.nx;a.nz=plan.nz;
        a.from=point(p);a.to=plan.stand.point;a.over=plan.over;a.duration=1.02+(a.to[1]-p.y)*.17;
        for(int i=0;i<2;++i)a.holds[i]=anchor(plan.hands[i]);
        if(swimming){auto w=water_at(s,a.to[0],a.to[2]);if(w&&w->surface-a.to[1]>swim_out)return false;}
        if(!mesh_action_path(s,a))return false;
        accepted=a;return true;
    });
    return accepted;
}

std::optional<Point3> primitive_entry_via(const MeshTraversal& a,const Point3& from){
    const double px=from[0]-a.x,pz=from[2]-a.z,lift=wall_gap-(px*a.nx+pz*a.nz);
    if(lift<=.002||std::abs(px*a.nz-pz*a.nx)<=.002)return {};
    return Point3{from[0]+a.nx*lift,from[1],from[2]+a.nz*lift};
}
std::vector<MeshTraversal> primitive_faces(const Scene& s,std::size_t index,V p,double dx,double dz,double margin,bool alternates,double alignment){
    const auto b=traversal_box(s,primitive_feature(index));if(!b||!b->climbable)return {};
    const double cx=b->cx,cz=b->cz,hx=b->hx,hz=b->hz;
    if(b->cylinder){
        auto h=primitive_touch(*b,p.x,p.z,radius+reach);if(!h||-(dx*h->x+dz*h->z)<alignment)return {};
        MeshTraversal a;a.feature=primitive_feature(index);a.nx=h->x;a.nz=h->z;a.x=cx+hx*a.nx;a.z=cz+hx*a.nz;
        return {a};
    }
    const auto local=primitive_local(*b,p.x,p.z);const double lx=local[0],lz=local[1];
    struct Choice{double travel;MeshTraversal a;};std::vector<Choice> candidates;
    for(int axis:{0,1}){
        const double normal=axis==0?lx:lz,extent=axis==0?hx:hz,tangent=axis==0?lz:lx,half=axis==0?hz:hx;
        if(std::abs(normal)<extent-.002||half<margin)continue;
        const double sign=normal<0?-1.:1.,side=std::clamp(tangent,-half+margin,half-margin);
        const double nx=b->authored?sign*(axis==0?b->c:b->s):(axis==0?sign:0.),nz=b->authored?sign*(axis==0?-b->s:b->c):(axis==1?sign:0.);
        if(-(dx*nx+dz*nz)<alignment)continue;
        std::vector<double> offsets{side};
        if(alternates)for(double v:{-half+margin,half-margin})if(std::find(offsets.begin(),offsets.end(),v)==offsets.end())offsets.push_back(v);
        for(double off:offsets){
            MeshTraversal a;a.feature=primitive_feature(index);const double u=axis==0?sign*extent:off,v=axis==0?off:sign*extent;const auto q=primitive_world(*b,u,v,0);a.x=b->authored?q[0]:cx+u;a.z=b->authored?q[2]:cz+v;a.nx=nx;a.nz=nz;
            const double travel=std::hypot(a.x+nx*wall_gap-p.x,a.z+nz*wall_gap-p.z);
            if(travel<=radius+.195+reach)candidates.push_back({travel,a});
        }
    }
    std::stable_sort(candidates.begin(),candidates.end(),[](const auto& a,const auto& b){return a.travel<b.travel;});
    std::vector<MeshTraversal> out;for(auto& c:candidates)out.push_back(c.a);return out;
}
Point3 primitive_stance(const Scene& s,const MeshTraversal& a){
    auto q=across(a,0,radius+.035,0);const auto b=traversal_box(s,a.feature);
    return ts::memo({ts::stance,double(a.feature),b->bounds.y1,q[0],q[2]},[&]{q[1]=std::max(b->bounds.y1,terrain_at(s,q[0],q[2]).height);return q;});
}
std::optional<MeshAnchor> shared_box_lip(const Scene& s,const MeshTraversal& a,double side,double stand,double from){
    const auto q=across(a,side,0,0);
    for(std::size_t i=0;i<primitive_count(s);++i){
        const auto box=traversal_box(s,primitive_feature(i));if(!box||box->cylinder||!box->climbable)continue;
        const auto b=box->bounds;if(std::abs(b.y1-stand)>.24||b.y1-from>1.53||b.y1<from+.15)continue;
        auto h=mesh_coplanar_at(s,q[0],q[2],b.y1-.003,a.nx,a.nz);
        if(!h||h->feature+1!=(box_traversal_flag|std::uint32_t(i+1)))continue;
        const double x=h->point[0]-a.nx*.012,z=h->point[2]-a.nz*.012;
        if(terrain_at(s,x,z).height>b.y1+.015)continue;
        bool blocked=false;for(std::size_t j=0;j<primitive_count(s);++j)if(i!=j){const auto o=traversal_box(s,primitive_feature(j));if(primitive_inside(*o,x,z)&&o->bounds.y0<b.y1+.015&&o->bounds.y1>b.y1+.015){blocked=true;break;}}
        if(blocked)continue;
        return MeshAnchor{std::uint32_t(h->feature+1),{h->point[0],b.y1,h->point[2]},{0,1,0}};
    }
    return {};
}
std::optional<MeshTraversal> primitive_mantle(const Scene& s,MeshTraversal a,V p,const MeshTraversal* previous=nullptr,bool shared=false){
    const auto box=traversal_box(s,a.feature);if(!box||!box->climbable)return {};
    const auto b=box->bounds;const auto stand=primitive_stance(s,a);const double rise=stand[1]-p.y;
    if(rise>body+.002||rise<.20||stand[1]-b.y1>1.2||steep_ground(s,stand[0],stand[2],stand[1]).steep)return {};
    if(!primitive_inside(*box,stand[0],stand[2],-radius+.004)){
        for(int i=0;i<8;++i){const double t=i*3.141592653589793/4,x=stand[0]+std::cos(t)*radius*.8,z=stand[2]+std::sin(t)*radius*.8;
            if(!ts::memo({ts::box_ring,x,z,stand[1]},[&]{
                const auto h=point_floor(s,x,z,stand[1]+.24);
                return std::isfinite(h)&&std::abs(h-stand[1])<=.24&&!steep_ground(s,x,z,h).steep;
            }))return {};
        }
    }
    a.kind=1;a.from=point(p);a.to=stand;a.holds={};a.previous=previous?previous->holds:std::array<MeshAnchor,4>{};a.tilt=0;a.old_tilt=previous?previous->tilt:0;
    a.approach=Point3{a.x+a.nx*wall_gap,p.y,a.z+a.nz*wall_gap};a.entry_via=box->cylinder?std::nullopt:primitive_entry_via(a,a.from);a.over=stand[1]+.045;a.duration=1.02+rise*.17;a.boost=false;a.pull=false;
    for(int i=0;i<2;++i){
        const double side=i==0?-.195:.195;
        if(shared){auto h=shared_box_lip(s,a,side,stand[1],p.y);if(!h)return {};a.holds[i]=*h;continue;}
        auto h=box_face(s,a,side,b.y1);if(!h)return {};
        auto q=h->point;q[1]=std::max(b.y1,terrain_at(s,q[0]-h->normal[0]*.03,q[2]-h->normal[2]*.03).height);
        a.holds[i]={a.feature,q,{0,1,0}};
    }
    if(mesh_action_path(s,a))return a;return {};
}
std::optional<MeshTraversal> primitive_entry(const Scene& s,std::size_t index,V p,double dx,double dz,double alignment,bool automatic,bool mantle_only,bool exhausted,bool swimming){
    const auto box=traversal_box(s,primitive_feature(index));if(!box)return {};const auto b=box->bounds;
    auto faces=primitive_faces(s,index,p,dx,dz,radius+.035,false,alignment);
    auto alternate=primitive_faces(s,index,p,dx,dz,.20,true,alignment);
    for(auto a:alternate)if(std::none_of(faces.begin(),faces.end(),[&](const auto& q){return a.x==q.x&&a.z==q.z&&a.nx==q.nx&&a.nz==q.nz;}))faces.push_back(a);
    for(auto a:faces)if(primitive_stance(s,a)[1]-p.y<=body){
        if(auto m=primitive_mantle(s,a,p)){
            if(swimming){auto w=water_at(s,m->to[0],m->to[2]);if(w&&w->surface-m->to[1]>swim_out)continue;}
            return m;
        }
    }
    if(automatic||mantle_only||exhausted)return {};
    for(bool shared:{false,true}){
        if(shared&&box->cylinder)continue;
        for(auto a:primitive_faces(s,index,p,dx,dz,shared?0.:.20,false,alignment)){
            if(b.y1-p.y<=body+.002)continue;
            a.kind=2;a.from=point(p);a.to={a.x+a.nx*wall_gap,p.y,a.z+a.nz*wall_gap};a.duration=.30;a.moving=1;
            a.entry_via=box->cylinder?std::nullopt:primitive_entry_via(a,a.from);
            bool crossed=false;
            if(mesh_contacts_at(s,a,1,-1,shared?&crossed:nullptr,surface_key(s,a.feature))&&mesh_action_path(s,a))return a;
        }
    }
    return {};
}


struct Overhead {double bottom,top;std::uint32_t feature;};
std::optional<Overhead> traversal_overhead_uncached(const Scene& s,double x,double z,double lo,double hi,double r){
    std::optional<Overhead> best;
    for(std::size_t i=0;i<s.boxes.size();++i){
        const auto b=metres(s.boxes[i]);if(b.y0<lo||b.y0>hi)continue;
        if(r==0?!box_inside(b,x,z):!box_touch(b,x,z,r))continue;
        if(!best||b.y0<best->bottom)best=Overhead{b.y0,b.y1,box_traversal_flag|std::uint32_t(i+1)};
    }
    for(std::size_t i=s.boxes.size();i<primitive_count(s);++i){const auto b=traversal_box(s,primitive_feature(i));if(b->bounds.y0<lo||b->bounds.y0>hi)continue;if(r==0?!primitive_inside(*b,x,z):!primitive_touch(*b,x,z,r))continue;if(!best||b->bounds.y0<best->bottom)best=Overhead{b->bounds.y0,b->bounds.y1,primitive_feature(i)};}
    return best;
}
std::optional<Overhead> traversal_overhead(const Scene& s,double x,double z,double lo,double hi,double r=0){
    return ts::memo({ts::overhead,x,z,lo,hi,r},[&]{return traversal_overhead_uncached(s,x,z,lo,hi,r);});
}
double traversal_stand_uncached(const Scene& s,double x,double z,double lo,double hi){
    double y=-infinite;const auto terrain=terrain_at(s,x,z).height;
    if(terrain>=lo&&terrain<=hi)y=terrain;
    for(const auto& box:s.boxes){const auto b=metres(box);if(b.y1>=lo&&b.y1<=hi&&b.y1>y&&box_inside(b,x,z))y=b.y1;}
    for(const auto& o:s.highland_primitives){const auto b=traversal_box(s,primitive_feature(s.boxes.size()+(&o-s.highland_primitives.data())));if(o.top>=lo&&o.top<=hi&&o.top>y&&primitive_inside(*b,x,z))y=o.top;}
    return y;
}
double traversal_stand_at(const Scene& s,double x,double z,double lo,double hi){
    return ts::memo({ts::stand,x,z,lo,hi},[&]{return traversal_stand_uncached(s,x,z,lo,hi);});
}
// Original traversalPull. The current shared Scene can supply authored
// solid slab boxes; explicit analytical roof slabs are a separate geometry
// registration adapter, not approximated by invisible new walls here.
std::optional<MeshTraversal> traversal_pull(const Scene& s,V p,double wx,double wz,double nx,double nz,double edge,double top,const MeshTraversal* previous,double swing_y){
    MeshTraversal a=previous?*previous:MeshTraversal{};
    a.kind=1;a.from=point(p);a.holds={};a.previous=previous?previous->holds:std::array<MeshAnchor,4>{};
    a.old_tilt=previous?previous->tilt:0;a.tilt=0;a.boost=false;a.pull=true;a.entry_via.reset();
    if(!previous){a.x=wx;a.z=wz;a.nx=nx;a.nz=nz;}
    for(int i=0;i<2;++i){
        const double sign=i==0?-1:1,hx=wx+nx*(edge-.02)+nz*sign*.195,hz=wz+nz*(edge-.02)-nx*sign*.195;
        auto hold=traversal_overhead(s,hx,hz,top-1.2,top+.05);
        if(!hold||std::abs(hold->top-top)>.35)return {};
        a.holds[i]={hold->feature,{hx,hold->top,hz},{0,1,0}};
    }
    if(std::max(a.holds[0].point[1],a.holds[1].point[1])-swing_y>2.32)return {};
    if(!previous)a.feature=a.holds[0].feature;
    a.approach=Point3{wx+nx*(edge+radius+.03),swing_y,wz+nz*(edge+radius+.03)};
    for(int k=0;k<10;++k){
        const double d=edge-(radius+.035)-k*.1,sx=wx+nx*d,sz=wz+nz*d;
        const auto stand=traversal_stand_at(s,sx,sz,top-.5,top+1);
        if(!std::isfinite(stand)||steep_ground(s,sx,sz,stand).steep||!clear_body(s,{sx,stand,sz}))continue;
        a.to={sx,stand,sz};
        for(double lift:{.05,.4,.75}){
            a.over=std::max(stand,top)+lift;a.duration=1.08+(a.over-p.y)*.19;
            if(mesh_action_path(s,a))return a;
        }
        return {};
    }
    return {};
}
std::optional<MeshTraversal> ledge_ahead(const Scene& s,V p,double dx,double dz){
    for(double d=radius+.04;d<=radius+.55;d+=.05){
        auto hit=traversal_overhead(s,p.x+dx*d,p.z+dz*d,p.y+body*.5,p.y+2.32);
        if(!hit)continue;
        if(hit->top-p.y>2.32)return {};
        auto a=traversal_pull(s,p,p.x+dx*(d-.025),p.z+dz*(d-.025),-dx,-dz,0,hit->top,nullptr,p.y);
        if(!a)return {};
        a->approach=point(p);
        return mesh_action_path(s,*a)?a:std::nullopt;
    }
    return {};
}
struct OverhangPlan {bool blocked=false;std::optional<double> approach;std::optional<MeshTraversal> action;};
OverhangPlan primitive_overhang(const Scene& s,const MeshTraversal& old){
    const auto p=old.to;const double head=p[1]+body;
    auto under=traversal_overhead(s,p[0],p[2],head-.01,head+.30+.15,radius);
    if(!under)return {};
    if(under->bottom-head>.06)return {false,under->bottom-head-.02,{}};
    const double wx=old.x,wz=old.z,nx=old.nx,nz=old.nz;
    double edge=-1,top=under->top,low=under->bottom;
    for(double d=.05;d<=1.05+.051;d+=.05){
        auto hit=traversal_overhead(s,wx+nx*d,wz+nz*d,under->bottom-.5,under->bottom+1.2);
        if(!hit)break;
        edge=d;top=hit->top;
        for(double side:{-radius,radius})if(auto h=traversal_overhead(s,wx+nx*d+nz*side,wz+nz*d-nx*side,under->bottom-.5,under->bottom+1.2))low=std::min(low,h->bottom);
        low=std::min(low,hit->bottom);
    }
    if(edge<0||edge>1.05)return {true,{},{}};
    double lo=edge,hi=edge+.05;
    for(int i=0;i<8;++i){const auto mid=(lo+hi)/2;if(traversal_overhead(s,wx+nx*mid,wz+nz*mid,under->bottom-.5,under->bottom+1.2)){lo=mid;edge=mid;}else hi=mid;}
    return {false,{},traversal_pull(s,v3(p),wx,wz,nx,nz,edge,top,&old,std::min(p[1],low-body-.03))};
}

void project_mesh_action(Locomotion& m,const MeshTraversal& a,unsigned elapsed){
    const auto tag=mesh_flag|a.feature;
    if(a.kind==1||a.kind==4){
        m.climb={};m.climb_drain=0;
        m.mantle={tag,elapsed,quant(a.from[0]),quant(a.from[1]),quant(a.from[2]),quant(a.from[0]),quant(a.from[2]),quant(a.to[0]),quant(a.to[1]),quant(a.to[2])};
    }else{
        m.mantle={};
        m.climb={tag,0,elapsed,unsigned(std::ceil(a.duration/dt)),a.moving,unsigned(a.boost),quant(a.from[0]),quant(a.from[1]),quant(a.from[2]),quant(a.to[0]),quant(a.to[1]),quant(a.to[2])};
    }
}
void commit_mesh_action(Locomotion& m,MeshTraversal a){
    if(!m.mesh_action)m.clear_lateral();
    m.x=quant(a.from[0]);m.y=quant(a.from[1]);m.z=quant(a.from[2]);
    m.vx=m.vy=m.vz=0;m.ground=m.swimming=m.sliding=false;m.grab=0;m.continuous.reset();
    project_mesh_action(m,a,0);m.mesh_action=std::move(a);m.search.reset();
}
bool mesh_entry(const Scene& s,Locomotion& m,V p,double dx,double dz,bool automatic,bool mantle_only=false){
    const double mag=std::hypot(dx,dz);if(mag<=.24)return false;
    dx/=mag;dz/=mag;
    const auto entries=collision::mesh_traversal_entries(s,p.x,p.z,p.y,dx,dz,radius,body,reach,automatic?.65:.40);
    const double alignment=automatic?.65:.40,min_rise=m.ground&&!m.sliding?step+.006:.20;
    struct Choice{double d;std::size_t index;int type;};
    std::vector<Choice> choices;
    // Stable order exactly follows the source: mesh mantle, primitive,
    // then mesh climb. Each primitive builds all its incident face offers.
    for(std::size_t i=0;i<entries.size();++i)choices.push_back({radius+entries[i].toi*reach,i,0});
    const auto primitives=ts::memo({ts::primitive_candidates,p.x,p.z,radius+reach},[&]{
        std::vector<std::size_t> out;
        for(std::size_t i=0;i<primitive_count(s);++i)if(traversal_box(s,primitive_feature(i))->climbable)out.push_back(i);
        return out;
    });
    for(auto i:primitives){
        const auto box=traversal_box(s,primitive_feature(i));
        const auto b=box->bounds;if(b.y0>p.y+.42||b.y1-p.y<=min_rise)continue;
        if(auto h=primitive_touch(*box,p.x,p.z,radius+reach))choices.push_back({radius+reach-h->depth,i,1});
    }
    if(!mantle_only&&!m.exhausted)for(std::size_t i=0;i<entries.size();++i)choices.push_back({radius+entries[i].toi*reach+.001,i,2});
    std::stable_sort(choices.begin(),choices.end(),[](auto a,auto b){return a.d<b.d;});
    for(auto c:choices){
        std::optional<MeshTraversal> a;
        if(c.type==0)a=mesh_mantle(s,p,entries[c.index],dx,dz,min_rise,m.swimming);
        else if(c.type==1)a=primitive_entry(s,c.index,p,dx,dz,alignment,automatic,mantle_only,m.exhausted,m.swimming);
        else a=mesh_latch(s,p,entries[c.index],dx,dz,automatic);
        if(a){commit_mesh_action(m,*a);return true;}
    }
    // Original analytical terrain fallback, after all solid candidates.
    // Sliding uphill is a valid entry, whereas near-vertical automatic
    // terrain latches are excluded by the original 80 degree threshold.
    if(!mantle_only&&!m.exhausted){
        MeshTraversal a;a.kind=2;a.feature=terrain_traversal_feature;a.from=point(p);
        a.x=p.x;a.z=p.z;a.nx=-dx;a.nz=-dz;a.along=.16;a.duration=.30;a.moving=1;
        const auto g=terrain_grade(s,a,a.along);
        if(g>=grade&&(!automatic||g<std::tan(80*3.141592653589793/180))){
            const auto foot=across(a,0,a.along,0);const double y=terrain_at(s,foot[0],foot[2]).height;
            if(y-p.y>=.09&&y-p.y<=.65){
                a.tilt=std::atan(1/g);a.to={foot[0]+a.nx*wall_gap,y,foot[2]+a.nz*wall_gap};
                if(mesh_contacts_at(s,a,1)&&mesh_action_path(s,a)){commit_mesh_action(m,a);return true;}
            }
        }
    }
    if(!automatic&&!mantle_only){
        if(auto a=ledge_ahead(s,p,dx,dz)){
            if(m.swimming){auto w=water_at(s,a->to[0],a->to[2]);if(w&&w->surface-a->to[1]>swim_out)return false;}
            commit_mesh_action(m,*a);return true;
        }
    }
    return false;
}
std::optional<MeshTraversal> mesh_step(const Scene& s,const MeshTraversal& old,double rise,double side,int lead,bool boost=false){
    auto a=old;a.kind=3;a.from=old.to;a.previous=old.holds;a.old_tilt=old.tilt;a.moving=1-old.moving;a.boost=boost;a.duration=boost?.34:.46;
    a.x+=a.nz*side;a.z-=a.nx*side;a.approach.reset();a.entry_via.reset();a.pull=false;
    const double y=a.from[1]+rise;
    if(box_traversal_feature(a.feature)){
        if(const auto b=traversal_box(s,a.feature);b&&b->cylinder){Point3 n{};const auto q=primitive_point(*b,old,side*b->hx/(b->hx+wall_gap),y,n);a.x=q[0];a.z=q[2];a.nx=n[0];a.nz=n[2];}
        a.along=a.tilt=0;a.to={a.x+a.nx*wall_gap,y,a.z+a.nz*wall_gap};
        if(mesh_contacts_at(s,a,lead,int(a.moving))&&retained_pair(a)&&mesh_action_path(s,a))return a;return {};
    }
    auto face=face_at(s,a,0,y,old.along);if(!face)return {};
    if(a.feature==terrain_traversal_feature){
        a.along=face->along;a.tilt=std::atan(1/face->grade);
        a.to={face->point[0]+a.nx*wall_gap,face->point[1],face->point[2]+a.nz*wall_gap};
        if(mesh_contacts_at(s,a,lead,int(a.moving))&&retained_pair(a)&&mesh_action_path(s,a))return a;
        return {};
    }
    if(side!=0){
        const double h=std::hypot(face->normal[0],face->normal[2]);if(h<1e-8)return {};
        const double agreement=(face->normal[0]*old.nx+face->normal[2]*old.nz)/h;
        if(agreement<.60||std::abs(face->along-old.along)>std::abs(side)+.025)return {};
        if(agreement<.999){a.x=face->point[0];a.z=face->point[2];a.nx=face->normal[0]/h;a.nz=face->normal[2]/h;face->along=0;face->grade=h/std::max(face->normal[1],1e-8);}
    }
    return mesh_pose(s,a,*face,y,lead,int(a.moving));
}
std::optional<MeshTraversal> mesh_coplanar_step(const Scene& s,const MeshTraversal& old,double rise,double side,int lead,bool boost=false){
    if(old.feature==terrain_traversal_feature||std::abs(old.tilt)>.025)return {};
    if(const auto b=traversal_box(s,old.feature);b&&b->cylinder)return {};
    const auto origin=across(old,0,old.along,old.to[1]);
    const double dx=old.nz*side,dz=-old.nx*side;
    const int count=std::max(1,int(std::ceil(std::hypot(side,rise)/.025)));
    const auto old_source=surface_key(s,old.feature);
    bool crossed=false;std::optional<collision::ClimbFace> face;
    for(int i=0;i<=count;++i){
        const double t=double(i)/count;
        face=mesh_coplanar_at(s,origin[0]+dx*t,origin[2]+dz*t,old.to[1]+rise*t+.40,old.nx,old.nz);
        if(!face)return {};
        crossed|=surface_key(s,std::uint32_t(face->feature+1))!=old_source;
    }
    auto a=old;a.kind=3;a.from=old.to;a.previous=old.holds;a.old_tilt=old.tilt;
    a.feature=std::uint32_t(face->feature+1);a.lower.clear();a.approach.reset();a.entry_via.reset();a.pull=false;a.x=face->point[0];a.z=face->point[2];a.nx=face->normal[0];a.nz=face->normal[2];a.along=0;a.tilt=0;a.steep_side=false;
    a.moving=1-old.moving;a.boost=boost;a.duration=boost?.34:.46;
    a.to={a.x+a.nx*wall_gap,old.to[1]+rise,a.z+a.nz*wall_gap};
    if(!mesh_contacts_at(s,a,lead,int(a.moving),&crossed,old_source)||!crossed||!retained_pair(a)||!mesh_action_path(s,a))return {};
    return a;
}
std::optional<MeshTraversal> mesh_side_step(const Scene& s,const MeshTraversal& old,double rise,double side,int lead){
    if(auto a=mesh_step(s,old,rise,side,lead))return a;
    return mesh_coplanar_step(s,old,rise,side,lead);
}
std::optional<MeshTraversal> mesh_crest(const Scene& s,const MeshTraversal& old,double side){
    const auto source=mesh_source(s,old);const auto p=old.to;
    const double spread=radius*.8*grade+.005;
    for(double d:{.28,.42,.56,.70,.84,.98,1.12}){
        auto q=across(old,side,old.along+d,p[1]);
        auto hit=ts::memo({ts::crest_center,q[0],q[2],p[1]},[&]{return collision::mesh_traversal_support(s,q[0],q[2],p[1]+1.53,p[1]-.13);});
        if(!hit||s.mesh.face(hit->feature).source!=source||hit->point[1]<p[1]-.13||steep_ground(s,q[0],q[2],hit->point[1]).steep)continue;
        const double y=hit->point[1];if(y-p[1]>1.2&&hit->normal[1]<.9999)continue;
        auto gr=[](const auto& h){return std::hypot(h.normal[0],h.normal[2])/h.normal[1];};
        double high=y,maxgrade=gr(*hit);bool supported=true;
        for(int i=0;i<8;++i){
            const double t=i*3.141592653589793/4;
            const double x=q[0]+std::cos(t)*radius*.8,z=q[2]+std::sin(t)*radius*.8;
            auto h=ts::memo({ts::crest_support,x,z,y},[&]{return collision::mesh_traversal_support(s,x,z,y+spread,y-spread);});
            if(!h||s.mesh.face(h->feature).source!=source||std::abs(h->point[1]-y)>spread||h->normal[1]<cos_slide){supported=false;break;}
            high=std::max(high,h->point[1]);maxgrade=std::max(maxgrade,gr(*h));
        }
        if(!supported)continue;
        MeshTraversal a=old;a.from=p;a.to=hit->point;a.previous=old.holds;a.holds={};a.tilt=0;a.old_tilt=old.tilt;a.boost=false;
        if(hit->normal[1]>=.9999&&y-p[1]>=.20&&y-p[1]<=1.53){
            bool hands=true;
            for(int i=0;i<2;++i){
                const double lateral=(i==0?-.195:.195)+side*.45;
                auto hq=across(old,lateral,old.along+.025,y);
                auto lip=ts::memo({ts::crest_lip,hq[0],hq[2],y},[&]{return collision::mesh_traversal_support(s,hq[0],hq[2],y+.008,y-.32);});
                auto hold=lip?face_at(s,old,lateral,lip->point[1]-.003,old.along):std::nullopt;
                if(!lip||s.mesh.face(lip->feature).source!=source||!hold||std::abs(hold->normal[1])>1e-8||horizontal(p,hold->point)>.66){hands=false;break;}
                // Preserve exact vertical hold feature; use the source lip
                // normal for presentation (point lies 3 mm above face query).
                a.holds[i]=anchor(*hold);a.holds[i].point[1]=lip->point[1];a.holds[i].normal=lip->normal;
            }
            if(hands){a.kind=1;a.over=y+.045;a.duration=1.02+(y-p[1])*.17;if(mesh_action_path(s,a))return a;}
        }
        a.holds={};a.kind=4;a.duration=.72;
        for(bool lift:{false,true}){
            a.lift_first=lift;a.over=(lift?high+radius*.2*maxgrade:y)+.06;
            if(mesh_action_path(s,a))return a;
        }
    }
    return {};
}

std::optional<MeshTraversal> primitive_handoff(const Scene& s,const MeshTraversal& old){
    const auto current=traversal_box(s,old.feature);if(!current)return {};
    double nearest=infinite;std::optional<MeshTraversal> best;
    const auto p=old.to;
    for(std::size_t i=0;i<primitive_count(s);++i){
        const auto box=traversal_box(s,primitive_feature(i));if(primitive_feature(i)==old.feature||!box->climbable)continue;
        // Retain exact millimetre comparison for the historical boxes.
        if(!current->authored&&!box->authored){const auto& a=s.boxes[(old.feature&~box_traversal_flag)-1];const auto& b=s.boxes[i];if(b.miny<a.maxy-60||b.miny>a.maxy+120||b.maxy<=a.maxy+300)continue;}
        else if(box->bounds.y0<current->bounds.y1-.06||box->bounds.y0>current->bounds.y1+.12||box->bounds.y1<=current->bounds.y1+.3)continue;
        auto c=primitive_touch(*box,p[0],p[2],radius+.6);
        if(!c||c->x*old.nx+c->z*old.nz<.8)continue;
        const double d=radius+.6-c->depth;if(d<radius-.02||d>=nearest)continue;
        auto a=old;a.feature=box_traversal_flag|std::uint32_t(i+1);a.nx=c->x;a.nz=c->z;a.x=p[0]-c->x*d;a.z=p[2]-c->z*d;
        a.lower.insert(a.lower.begin(),{old.feature,old.x,old.z,old.nx,old.nz});
        best=a;nearest=d;
    }
    return best;
}
std::optional<MeshTraversal> primitive_climb_step(const Scene& s,const MeshTraversal& old,MeshTraversal frame,Point3 to,bool boost){
    frame.kind=3;frame.from=old.to;frame.to=to;frame.holds=old.holds;frame.previous=old.holds;frame.old_tilt=old.tilt;frame.tilt=frame.along=0;
    frame.moving=1-old.moving;frame.boost=boost;frame.duration=boost?.34:.46;
    frame.approach.reset();frame.entry_via.reset();frame.pull=false;
    if(mesh_contacts_at(s,frame,frame.moving==0?-1:1,int(frame.moving))&&retained_pair(frame)&&mesh_action_path(s,frame))return frame;
    return {};
}
std::optional<MeshTraversal> primitive_next(const Scene& s,const MeshTraversal& old,bool boost){
    const auto p=old.to;const auto box=traversal_box(s,old.feature);if(!box)return {};
    if(primitive_stance(s,old)[1]-p[1]<=1.53){
        if(auto a=primitive_mantle(s,old,v3(p),&old))return a;
        if(!box->cylinder)for(double side:{0.,.09,-.09,.18,-.18,.27,-.27,.34,-.34}){
            const double y=std::min(p[1]+.10,box->bounds.y1-.003);
            const int n=std::max(1,int(std::ceil(std::abs(side)/.025)));
            std::optional<collision::ClimbFace> hit;
            for(int i=0;i<=n;++i){
                const auto q=across(old,side*i/n,0,y);hit=mesh_coplanar_at(s,q[0],q[2],y,old.nx,old.nz);
                if(!hit||!box_traversal_feature(std::uint32_t(hit->feature+1))){hit.reset();break;}
            }
            if(hit){auto a=old;a.feature=std::uint32_t(hit->feature+1);a.x=hit->point[0];a.z=hit->point[2];a.nx=hit->normal[0];a.nz=hit->normal[2];a.lower.clear();
                if(auto m=primitive_mantle(s,a,v3(p),&old,true);m&&m->to[1]-p[1]<=1.53)return m;}
        }
    }
    auto overhead=primitive_overhang(s,old);
    if(overhead.action)return overhead.action;
    if(overhead.blocked)return {};
    const double max_rise=boost?.45:.30,rise=std::min(max_rise,overhead.approach.value_or(max_rise));auto to=p;to[1]+=rise;
    auto direct=primitive_climb_step(s,old,old,to,boost);
    auto next=direct?std::nullopt:primitive_handoff(s,old);
    auto frame=next?*next:old;
    const Point3 preferred{frame.x+frame.nx*wall_gap,to[1],frame.z+frame.nz*wall_gap};
    if(preferred!=to)if(auto a=primitive_climb_step(s,old,frame,preferred,boost))return a;
    if(!next&&direct)return direct;
    if(auto a=primitive_climb_step(s,old,frame,to,boost))return a;
    if(auto a=mesh_coplanar_step(s,old,rise,0,old.moving==0?1:-1,boost))return a;
    return boost?primitive_next(s,old,false):std::nullopt;
}

std::optional<MeshTraversal> mesh_next(const Scene& s,const MeshTraversal& old,bool boost){
    if(box_traversal_feature(old.feature))return primitive_next(s,old,boost);
    if(old.feature==terrain_traversal_feature){
        const auto p=old.to;
        for(double ahead:{.28,.42,.56,.70,.84,.98}){
            const double at=old.along+ahead;const auto q=across(old,0,at,p[1]);
            const auto top=point_floor(s,q[0],q[2],p[1]+.96);
            if(!std::isfinite(top)||top<p[1]-.13||top>p[1]+.96||steep_ground(s,q[0],q[2],top).steep)continue;
            bool flat=false;
            for(const auto& box:s.boxes){const auto b=metres(box);if(q[0]>=b.x0&&q[0]<=b.x1&&q[2]>=b.z0&&q[2]<=b.z1&&std::abs(b.y1-top)<=skin){flat=true;break;}}
            if(!flat){
                bool steep=false;
                for(double offset:{-.10,0.,.10})if(std::abs(terrain_grade(s,old,at+offset))>grade-.06){steep=true;break;}
                if(steep)continue;
            }
            auto a=old;a.kind=4;a.from=p;a.to={q[0],top,q[2]};a.previous=old.holds;a.holds={};
            a.old_tilt=old.tilt;a.tilt=0;a.boost=false;a.duration=.56;a.lift_first=false;a.over=top+.06;
            if(mesh_action_path(s,a))return a;
            if(flat){a.duration=.72;a.lift_first=true;if(mesh_action_path(s,a))return a;}
        }
        const auto rises=boost?std::vector<double>{.45,.30,.20,.12}:std::vector<double>{.30,.20,.12};
        for(double rise:rises)if(auto a=mesh_step(s,old,rise,0,old.moving==0?1:-1,boost))return a;
        return {};
    }
    if(auto crest=mesh_crest(s,old,0))return crest;
    const int lead=old.moving==0?1:-1;
    const auto rises=boost?std::vector<double>{.45,.30,.20,.12}:std::vector<double>{.30,.20,.12};
    for(double rise:rises){if(auto a=mesh_step(s,old,rise,0,lead,boost))return a;if(auto a=mesh_coplanar_step(s,old,rise,0,lead,boost))return a;}
    for(double side:{.18,-.18,.34,-.34})if(auto a=mesh_crest(s,old,side))return a;
    const auto edge=across(old,0,old.along+.16,old.to[1]);
    auto here=ts::memo({ts::side_top,edge[0],edge[2]},[&]{return collision::mesh_traversal_support(s,edge[0],edge[2],infinite,-infinite);});
    if(here&&s.mesh.face(here->feature).source==mesh_source(s,old)&&here->point[1]-old.to[1]<1.68){
        double high=here->point[1];int dir=0;
        for(int sign:{-1,1}){auto q=across(old,sign*.32,old.along+.16,old.to[1]);auto top=ts::memo({ts::side_top,q[0],q[2]},[&]{return collision::mesh_traversal_support(s,q[0],q[2],infinite,-infinite);});
            if(top&&s.mesh.face(top->feature).source==mesh_source(s,old)&&top->point[1]>high+.035){high=top->point[1];dir=sign;}}
        if(dir)for(double rise:{.12,0.})for(double stride:{.30,.16,.09})if(auto a=mesh_side_step(s,old,rise,dir*stride,dir))return a;
    }
    return {};
}
void commit_position(const Scene& s,Locomotion& m,V p);
std::optional<MeshTraversal> mesh_followup(const Scene& s,const MeshTraversal& a,ts::Attempt kind,double x,double z){
    auto lateral=[&](int dir)->std::optional<MeshTraversal>{
        for(double stride:{.30,.16,.09}){if(auto step=mesh_side_step(s,a,0,dir*stride,dir))return step;if(box_traversal_feature(a.feature)||a.feature==terrain_traversal_feature)break;}return {};
    };
    auto vertical=[&](bool up)->std::optional<MeshTraversal>{return up?mesh_next(s,a,false):mesh_side_step(s,a,-.30,0,a.moving==0?1:-1);};
    if(kind==ts::boost)return mesh_next(s,a,true);
    if(kind==ts::side)return lateral(int(x));
    if(kind==ts::up||kind==ts::down)return vertical(kind==ts::up);
    if(kind==ts::diagonal){
        const double angle=std::abs(z);const int dir=int(x);
        const double stride=.30*std::sin(angle),rise=(z>0?1:-1)*.30*std::cos(angle);
        for(double scale:{1.,.65,.4})if(auto step=mesh_side_step(s,a,rise*scale,dir*stride*scale,dir))return step;
        const bool prefer_side=angle>3.141592653589793/4;
        auto step=prefer_side?lateral(dir):vertical(z>0);
        return step?step:prefer_side?vertical(z>0):lateral(dir);
    }
    return {};
}
void advance_mesh_action(const Scene& s,Locomotion& m,Move cmd){
    auto a=*m.mesh_action;const bool climbing=a.kind==2||a.kind==3;
    unsigned elapsed=climbing?m.climb.elapsed:m.mantle.elapsed;
    const double dx=cmd.x/1000.,dz=-cmd.z/1000.,up=-(dx*a.nx+dz*a.nz),side=dx*a.nz-dz*a.nx;
    const double mag=std::min(1.,std::hypot(dx,dz));
    if(mag<=.24){m.auto_suppressed=false;m.auto_retry=0;}
    // Original Player.climbSide remains until the command changes or the
    // complete traversal ends, including mesh-to-box handoff and crest.
    const double held=std::hypot(double(m.lateral_x),double(m.lateral_z));
    const double actual=std::hypot(double(cmd.x),double(cmd.z));
    if(m.lateral_dir&&(mag<.35||!held||!actual||
       (double(m.lateral_x)*cmd.x+double(m.lateral_z)*cmd.z)/(held*actual)<.87))m.clear_lateral();
    if(climbing){
        if(a.feature!=terrain_traversal_feature&&!box_traversal_feature(a.feature)&&!m.lateral_dir&&std::abs(side)>.35&&std::abs(side)>std::abs(up)&&std::abs(up)<.20){
            m.lateral_dir=side>0?1:-1;m.lateral_x=cmd.x;m.lateral_z=cmd.z;
        }
        if(cmd.jump)m.climb_drain=47;else if(m.climb_drain>0)--m.climb_drain;
        m.stamina=std::max(0,m.stamina-13);m.wait=48;if(!m.stamina)m.exhausted=true;
        if((!m.lateral_dir&&up<-.65&&-up>std::abs(side)&&!m.climb_drain&&!(a.boost&&elapsed*dt<a.duration))||m.exhausted){
            if(!m.exhausted)m.auto_suppressed=true;
            m.mesh_action.reset();m.search.reset();m.clear_lateral();m.climb={};m.climb_drain=0;m.vx=quant(a.nx*.9);m.vz=quant(a.nz*.9);m.vy=-250000;return;
        }
    }
    elapsed=std::min(elapsed+1,unsigned(std::ceil(a.duration/dt)));
    const double t=std::min(1.,elapsed*dt/a.duration);
    const auto p=mesh_action_body(a,t);
    if(!clear_body(s,p)){m.mesh_action.reset();m.search.reset();m.clear_lateral();m.climb={};m.mantle={};m.climb_drain=0;m.vy=-250000;return;}
    m.x=quant(p.x);m.y=quant(p.y);m.z=quant(p.z);project_mesh_action(m,a,elapsed);
    if(t<1)return;
    if(!climbing){
        m.mesh_action.reset();m.search.reset();m.clear_lateral();m.mantle={};m.ground=mesh_action_landing(s,a);
        m.vy=m.ground?0:-250000;
        commit_position(s,m,p);m.continuous=std::array<double,6>{p.x,p.y,p.z,0,m.ground?0.:-.25,0};
        // Maintain the ordinary position projection contract.
        return;
    }
    if(m.climb_drain&&m.stamina>1225){
        auto next=search_attempt(m,p,ts::boost,-a.nx,-a.nz,cmd.tick,[&]{return mesh_next(s,a,true);});
        if(m.search.pending)return;
        m.climb_drain=0;
        if(next){m.stamina-=960;commit_mesh_action(m,*next);return;}
    }
    const double vertical=std::abs(up)>.20?up:0;
    ts::Attempt kind=ts::up;double qx=0,qz=0;bool requested=true;
    if(m.lateral_dir){kind=ts::side;qx=m.lateral_dir;}
    else if(vertical&&std::abs(side)>.20){
        const double pi=3.141592653589793,angle=std::round(std::atan2(std::abs(side),std::abs(vertical))*12/pi)*pi/12;
        kind=ts::diagonal;qx=side>0?1:-1;qz=(vertical>0?1:-1)*angle;
    }else if(std::abs(side)>.35&&std::abs(side)>up){kind=ts::side;qx=side>0?1:-1;}
    else if(vertical)kind=vertical>0?ts::up:ts::down;
    else requested=false;
    std::optional<MeshTraversal> next;
    if(requested)next=search_attempt(m,p,kind,qx,qz,cmd.tick,[&]{return mesh_followup(s,a,kind,qx,qz);});
    else m.search.reset();
    if(next)commit_mesh_action(m,*next);
}
bool anchor_valid(const Scene& s,const MeshAnchor& h,std::uint64_t source){
    if(!h.feature)return h.point==Point3{}&&h.normal==Point3{};
    for(unsigned i=0;i<3;++i)if(!std::isfinite(h.point[i])||std::abs(h.point[i])>axis_bound(s,i)+.01)return false;
    for(double x:h.normal)if(!std::isfinite(x)||std::abs(x)>1.000001)return false;
    const double len=std::hypot(std::hypot(h.normal[0],h.normal[1]),h.normal[2]);if(std::abs(len-1)>1e-6)return false;
    if(h.feature==terrain_traversal_feature){
        if(source||h.normal[1]<=0||std::abs(terrain_at(s,h.point[0],h.point[2]).height-h.point[1])>1e-7)return false;
        const double horizontal=std::hypot(h.normal[0],h.normal[2]);if(horizontal<1e-8)return false;
        MeshTraversal a;a.x=h.point[0];a.z=h.point[2];a.nx=h.normal[0]/horizontal;a.nz=h.normal[2]/horizontal;
        const double g=terrain_grade(s,a,0);
        return g>=grade-.04&&std::abs(g-horizontal/h.normal[1])<1e-6;
    }
    if(const auto box=traversal_box(s,h.feature)){
        if(source&&surface_key(s,h.feature)!=source)return false;
        const auto b=box->bounds;const auto& p=h.point;const auto& n=h.normal;
        if(!primitive_inside(*box,p[0],p[2],1e-7))return false;
        if(n==Point3{0,1,0}){
            return std::abs(p[1]-b.y1)<=1e-7||
                (p[1]>=b.y1&&std::abs(p[1]-terrain_at(s,p[0],p[2]).height)<=.10);
        }
        if(!box->climbable||p[1]<b.y0-1e-7||p[1]>b.y1+1e-7||n[1]!=0)return false;
        if(box->authored){const auto q=primitive_local(*box,p[0],p[2]);const double u=n[0]*box->c-n[2]*box->s,v=n[0]*box->s+n[2]*box->c;
            if(box->cylinder)return std::hypot(q[0]-u*box->hx,q[1]-v*box->hx)<=1e-7;
            return (std::abs(std::abs(u)-1)<=1e-7&&std::abs(v)<=1e-7&&std::abs(q[0]-u*box->hx)<=1e-7)||(std::abs(std::abs(v)-1)<=1e-7&&std::abs(u)<=1e-7&&std::abs(q[1]-v*box->hz)<=1e-7);}
        return (std::abs(n[0])==1&&n[2]==0&&std::abs(p[0]-(n[0]<0?b.x0:b.x1))<=1e-7)||
               (std::abs(n[2])==1&&n[0]==0&&std::abs(p[2]-(n[2]<0?b.z0:b.z1))<=1e-7);
    }
    if(h.feature>s.mesh.face_count())return false;
    const auto& f=s.mesh.face(h.feature-1);if((source&&f.source!=source)||!f.traverse)return false;
    // A crest palm is 3 mm above its vertical hold query; all other
    // contacts lie on their actual feature. Do not trust arbitrary anchors.
    Point3 p=h.point;
    const bool lip=h.normal!=f.normal;
    if(lip){if(std::abs(f.normal[1])>1e-8||h.normal[1]<.35)return false;p[1]-=.003;}
    double plane=0;for(int i=0;i<3;++i)plane+=(p[i]-f.points[0][i])*f.normal[i];
    if(std::abs(plane)>1e-6)return false;
    for(int i=0;i<3;++i){
        const auto& a=f.points[i];const auto& b=f.points[(i+1)%3];
        const Point3 u{b[0]-a[0],b[1]-a[1],b[2]-a[2]},v{p[0]-a[0],p[1]-a[1],p[2]-a[2]};
        const Point3 c{u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]};
        if(c[0]*f.normal[0]+c[1]*f.normal[1]+c[2]*f.normal[2]<-1e-7)return false;
    }
    return true;
}

// Commit a continuous position to the micrometre state contract without
// rounding the body into an obstacle it was resolved clear of: if the nearest
// micrometre point overlaps where the continuous point did not, use the first
// clear neighbouring micrometre point (fixed order; deterministic).
void commit_position(const Scene& s,Locomotion& m,V p){
    m.y=quant(p.y);
    const std::int64_t x=quant(p.x),z=quant(p.z);
    auto at=[&](std::int64_t qx,std::int64_t qz){return V{unquant(qx),unquant(m.y),unquant(qz)};};
    if(contacts(s,at(x,z)).empty()||!contacts(s,{p.x,unquant(m.y),p.z}).empty()){m.x=x;m.z=z;return;}
    const std::int64_t fx=std::int64_t(std::floor(p.x*micro)),fz=std::int64_t(std::floor(p.z*micro));
    for(auto [cx,cz]:{std::pair<std::int64_t,std::int64_t>{fx,fz},{fx+1,fz},{fx,fz+1},{fx+1,fz+1}})
        if(contacts(s,at(cx,cz)).empty()){m.x=cx;m.z=cz;return;}
    m.x=x;m.z=z;
}
SurfaceSample steep_at(const Scene& s,V p,double support){
    auto t=terrain_at(s,p.x,p.z);
    if(auto m=s.mesh.support(p.x,p.z,support+skin);m&&std::abs(m->y-support)<=skin)t={m->y,m->gx,m->gz};
    if(std::abs(t.height-support)>skin||std::hypot(t.gx,t.gz)<=grade)return {};
    return t;
}

}
double presentation_floor(const Scene& s,double x,double z,double maximum){return point_floor(s,x,z,maximum);}
TraversalFrame traversal_frame(const Scene& s,const Locomotion& m){
    TraversalFrame frame{};
    auto set=[&](int i,V p,V n,double weight){frame.contacts[i]={{p.x,p.y,p.z},{n.x,n.y,n.z},std::clamp(weight,0.,1.)};};
    if(m.mesh_action){
        const auto& a=*m.mesh_action;const bool climbing=a.kind==2||a.kind==3;
        frame.mode=climbing?2:1;frame.nx=a.nx;frame.nz=a.nz;frame.from_y=a.from[1];frame.to_y=a.to[1];
        frame.phase=std::min(1.,(climbing?m.climb.elapsed:m.mantle.elapsed)*dt/a.duration);
        for(int i=0;i<4;++i){
            if(!a.holds[i].feature)continue;
            auto p=a.holds[i].point,n=a.holds[i].normal;double weight=1;
            const bool hand=i<2;
            if(a.kind==2)weight=hand?ease((i%2)*.04,.83+(i%2)*.13,frame.phase):ease(.04+(i%2)*.05,.88+(i%2)*.10,frame.phase);
            else if(a.kind==3&&a.previous[i].feature){
                const bool moving=hand?i==int(a.moving):i-2!=int(a.moving);
                const double t=moving?(hand?ease(.035,.55,frame.phase):ease(.36,.94,frame.phase)):0.;
                for(int k=0;k<3;++k){p[k]=a.previous[i].point[k]+(p[k]-a.previous[i].point[k])*t;n[k]=a.previous[i].normal[k]+(n[k]-a.previous[i].normal[k])*t;}
                const double l=std::hypot(std::hypot(n[0],n[1]),n[2]);if(l>1e-8)for(double& x:n)x/=l;
                if(moving)for(int k=0;k<3;++k)p[k]+=n[k]*std::sin(t*3.141592653589793)*(hand?.13:.14);
            }else if(a.kind==1)weight=ease((i%2)*.04,.21+(i%2)*.04,frame.phase)*(1-ease(.59+(i%2)*.038,.79+(i%2)*.052,frame.phase));
            set(i,v3(p),v3(n),weight);
        }
        return frame;
    }
    if(m.climb.source){
        auto& c=m.climb;auto n=climb_normal(s,c);frame.mode=2;frame.from_y=unquant(c.y);frame.to_y=unquant(c.ty);frame.nx=n.x;frame.nz=n.z;frame.phase=double(c.elapsed)/c.ticks;
        auto sample=[&](V p,unsigned lead,int i,bool hand)->std::optional<MeshHold>{
            int sign=i==0?-1:1;double side=sign*(hand?.195:.110);
            double y=p.y+(hand?1.46+(sign==(lead?1:-1)?.12:-.10):(sign==(lead?1:-1)?.15:.36));
            if(auto face=traversal_face(s,c.source)){
                if(hand){for(double drop:{0.,.14,.28,.42,.56,.70,.84})if(y-drop>=p.y+.72){auto h=wall_hold(s,*face,p,side,y-drop);if(h)return h;}}
                else for(double dy:{.15,.36,.48,.60}){auto h=wall_hold(s,*face,p,side,p.y+dy);if(h)return h;}
                return {};
            }
            auto b=metres(s.boxes[c.source-1]);auto f=face_point(b,c.face,p);
            y=hand?std::min(y,b.y1-.03):std::max(y,std::min(b.y0+.03,p.y+.45));
            return MeshHold{{f.x+n.z*side,y,f.z-n.x*side},{n.x,0,n.z},0};
        };
        V from{unquant(c.x),unquant(c.y),unquant(c.z)},to{unquant(c.tx),unquant(c.ty),unquant(c.tz)};
        for(int i=0;i<2;i++)for(bool hand:{true,false}){
            auto goal=sample(to,c.lead,i,hand);if(!goal)continue;
            double weight=1;auto point=goal->point,normal=goal->normal;
            if(c.ticks==18)weight=hand?ease(i*.04,.83+i*.13,frame.phase):ease(.04+i*.05,.88+i*.10,frame.phase);
            else if(auto previous=sample(from,1-c.lead,i,hand)){
                const bool moving=hand?i==int(c.lead):i!=int(c.lead);
                const auto t=moving?(hand?ease(.035,.55,frame.phase):ease(.36,.94,frame.phase)):ease(.65,1,frame.phase);
                for(int k=0;k<3;k++){point[k]=previous->point[k]+(goal->point[k]-previous->point[k])*t;normal[k]=previous->normal[k]+(goal->normal[k]-previous->normal[k])*t;}
                auto l=std::hypot(std::hypot(normal[0],normal[1]),normal[2]);if(l>1e-8)for(auto& v:normal)v/=l;
                if(moving){auto lift=std::sin(t*3.141592653589793)*(hand?.13:.14);for(int k=0;k<3;k++)point[k]+=normal[k]*lift;}
            }
            set((hand?0:2)+i,{point[0],point[1],point[2]},{normal[0],normal[1],normal[2]},weight);
        }
    }else if(m.mantle.source){
        auto& a=m.mantle;V to{unquant(a.tx),unquant(a.ty),unquant(a.tz)},from{unquant(a.x),unquant(a.y),unquant(a.z)},approach{unquant(a.ax),from.y,unquant(a.az)};
        auto dx=approach.x-to.x,dz=approach.z-to.z,len=std::hypot(dx,dz);if(len<1e-8)return frame;
        V n{dx/len,0,dz/len};frame.mode=1;frame.from_y=from.y;frame.to_y=to.y;frame.nx=n.x;frame.nz=n.z;frame.phase=std::min(1.,a.elapsed*dt/duration(a));
        for(int i=0;i<2;i++){
            int sign=i==0?-1:1;double lateral=sign*.195;
            V h{approach.x-n.x*.393+n.z*lateral,to.y,approach.z-n.z*.393-n.x*lateral};
            // Lip point is on the committed source's upper surface.
            if(auto face=traversal_face(s,a.source)){
                auto top=s.mesh.support(h.x,h.z,to.y+.20);if(!top||top->source!=face->source)continue;h.y=top->y;
            }
            set(i,h,{0,1,0},ease(i*.04,.21+i*.04,frame.phase)*(1-ease(.59+i*.038,.79+i*.052,frame.phase)));
            V start{from.x+n.z*sign*.105,from.y,from.z-n.x*sign*.105},end{to.x+n.z*sign*.105,to.y,to.z-n.x*sign*.105};
            const auto f=floor_at(s,start.x,start.z,start.y+skin);if(std::isfinite(f))start.y=f;
            const auto top=floor_at(s,end.x,end.z,end.y+skin);if(std::isfinite(top))end.y=top;
            const auto t=ease(.38+i*.09,.94+i*.02,frame.phase);
            set(i+2,{start.x+(end.x-start.x)*t,start.y+(end.y-start.y)*t+std::sin(t*3.141592653589793)*.16,start.z+(end.z-start.z)*t},{0,1,0},1-ease(.95,1,frame.phase));
        }
    }return frame;
}
std::int32_t millimetres(std::int64_t n){return static_cast<std::int32_t>(n>=0?(n+500)/1000:(n-500)/1000);}
std::array<std::int32_t,3> Locomotion::position_mm()const{return {millimetres(x),millimetres(y),millimetres(z)};}
bool valid_locomotion(const Locomotion& m,bool active_dodge,std::int32_t horizontal_limit_mm){
    const auto lim=std::int64_t(horizontal_limit_mm)*1000;
    constexpr auto ylim=std::int64_t(position_limit)*1000;
    const auto horizontal_limit=active_dodge?22000000:11500000;
    return m.x>=-lim&&m.x<=lim&&m.z>=-lim&&m.z<=lim&&m.y>=-ylim&&m.y<=ylim&&
        m.vx>=-horizontal_limit&&m.vx<=horizontal_limit&&m.vz>=-horizontal_limit&&m.vz<=horizontal_limit&&m.vy>=-45000000&&m.vy<=7000000&&
        m.stamina_max>0&&m.stamina>=0&&m.stamina<=m.stamina_max&&m.wait>=0&&m.wait<=48&&(!m.ground||m.vy==0)&&(!m.swimming||!m.ground)&&(!m.sliding||(!m.ground&&!m.swimming));
}
bool valid_mantle(const Scene& s,const Locomotion& m){
    if(m.mesh_action)return valid_mesh_traversal(s,m);
    const auto& a=m.mantle;
    if(!a.source)return !a.elapsed&&!a.x&&!a.y&&!a.z&&!a.ax&&!a.az&&!a.tx&&!a.ty&&!a.tz;
    const auto lim=std::int64_t(s.horizontal_limit_mm())*1000;
    constexpr auto ylim=std::int64_t(position_limit)*1000;
    for(auto v:{a.x,a.z,a.ax,a.az,a.tx,a.tz})if(v< -lim||v>lim)return false;
    for(auto v:{a.y,a.ty})if(v< -ylim||v>ylim)return false;
    if(m.ground||m.swimming||m.sliding||m.vx||m.vy||m.vz||!mantle_path(s,a)||a.elapsed*dt>=duration(a))return false;
    auto p=mantle_body(a,a.elapsed*dt/duration(a));
    return std::abs(m.x-quant(p.x))<=1&&std::abs(m.y-quant(p.y))<=1&&std::abs(m.z-quant(p.z))<=1;
}
bool valid_climb(const Scene& s,const Locomotion& m){
    if(m.mesh_action)return valid_mesh_traversal(s,m);
    const auto& c=m.climb;
    if(m.grab>36||m.climb_drain<0||m.climb_drain>48)return false;
    if(!c.source)return !c.face&&!c.elapsed&&!c.ticks&&!c.lead&&!c.boost&&!c.x&&!c.y&&!c.z&&!c.tx&&!c.ty&&!c.tz&&!m.climb_drain;
    if(m.mantle.source||m.ground||m.swimming||m.sliding||m.vx||m.vy||m.vz||m.grab||!climb_path(s,c))return false;
    auto p=climb_body(c,double(c.elapsed)/c.ticks);
    return std::abs(m.x-quant(p.x))<=1&&std::abs(m.y-quant(p.y))<=1&&std::abs(m.z-quant(p.z))<=1;
}
bool restore_traversal_search(const Scene& s,Locomotion& m,std::uint64_t tick,unsigned cached){
    auto& w=m.search;
    if(w.key.size()!=10||cached>ts::memo_limit)return false;
    for(double x:w.key)if(!std::isfinite(x))return false;
    const auto& k=w.key;
    if(k[0]<ts::grab||k[0]>ts::down||std::floor(k[0])!=k[0])return false;
    for(int i=1;i<=3;++i)if(std::abs(k[i])>axis_bound(s,i-1)+.01)return false;
    for(int i=6;i<10;++i)if(k[i]!=0&&k[i]!=1)return false;
    const auto kind=static_cast<ts::Attempt>(int(k[0]));
    const bool entry=kind<=ts::swim_exit;
    if(entry){if(m.mesh_action||std::abs(std::hypot(k[4],k[5])-1)>1e-9)return false;}
    else{
        if(!m.mesh_action||(m.mesh_action->kind!=2&&m.mesh_action->kind!=3))return false;
        const auto& a=*m.mesh_action;
        const auto root=mesh_action_body(a,1.);
        if(k[1]!=root.x||k[2]!=root.y||k[3]!=root.z)return false;
        if(kind==ts::boost&&(k[4]!=-a.nx||k[5]!=-a.nz))return false;
        if(kind==ts::side&&(std::abs(k[4])!=1||k[5]!=0))return false;
        if(kind==ts::diagonal&&(std::abs(k[4])!=1||std::abs(k[5])>1.570796326794897))return false;
        if((kind==ts::up||kind==ts::down)&&(k[4]!=0||k[5]!=0))return false;
    }
    if(!w.pending){
        // Expired failed work is harmless, but a save may not extend retry time.
        return !cached&&w.failed_until&&
            (w.failed_until<=tick||w.failed_until-tick<=ts::retry_ticks);
    }
    if(w.failed_until)return false;
    // Re-run only the recorded prefix outside the simulation tick. Results
    // are recalculated from bound immutable geometry, so forged cache values
    // cannot bypass collision/hold validation. A zero-length prefix is valid
    // if an earlier attempt consumed this tick's entire shared budget.
    Locomotion scratch=m;scratch.search.reset();
    scratch.ground=bool(k[6]);scratch.swimming=bool(k[7]);scratch.sliding=bool(k[8]);scratch.exhausted=bool(k[9]);
    ts::Stats stats;ts::Context context{w,stats,cached};ts::Scope scope(context);
    try{
        if(entry)mesh_entry(s,scratch,{k[1],k[2],k[3]},k[4],k[5],kind==ts::automatic||kind==ts::swim_exit,kind==ts::swim_exit);
        else mesh_followup(s,*m.mesh_action,kind,k[4],k[5]);
    }catch(const ts::Defer&){
        return w.memo.size()==cached&&stats.tick_queries==cached;
    }
    return false; // Prefix cannot contain a completed or exhausted search.
}
bool valid_mesh_traversal(const Scene& s,const Locomotion& m){
    if(m.auto_retry>8||m.lateral_dir< -1||m.lateral_dir>1||std::abs(std::int64_t(m.lateral_x))>1000||std::abs(std::int64_t(m.lateral_z))>1000)return false;
    if(m.lateral_dir){if(!m.mesh_action||m.mesh_action->feature==terrain_traversal_feature||std::hypot(double(m.lateral_x),double(m.lateral_z))<350)return false;}
    else if(m.lateral_x||m.lateral_z)return false;
    if(!m.mesh_action)return true;
    const auto& a=*m.mesh_action;const auto source=surface_key(s,a.feature);
    const bool terrain=a.feature==terrain_traversal_feature;const auto primitive=traversal_box(s,a.feature);
    if((!terrain&&!primitive&&(!source||!s.mesh.face(a.feature-1).traverse||!s.mesh.face(a.feature-1).support))||(primitive&&!primitive->climbable&&!a.pull)||(terrain&&a.kind==1)||a.kind<1||a.kind>4||a.moving>1||m.ground||m.swimming||m.sliding||m.vx||m.vy||m.vz||m.grab||m.continuous||m.climb_drain<0||m.climb_drain>48)return false;
    for(double n:{a.x,a.z,a.nx,a.nz,a.along,a.tilt,a.old_tilt,a.over,a.duration})if(!std::isfinite(n))return false;
    const auto bound=horizontal_bound(s);
    for(auto p:{a.from,a.to})for(unsigned i=0;i<3;++i)if(!std::isfinite(p[i])||std::abs(p[i])>axis_bound(s,i))return false;
    if(std::abs(a.x)>bound||std::abs(a.z)>bound||std::abs(std::hypot(a.nx,a.nz)-1)>1e-6||std::abs(a.along)>4||std::abs(a.tilt)>1.6||std::abs(a.old_tilt)>1.6||std::abs(a.over)>vertical_bound+2||distance3(a.from,a.to)>(a.pull?4.5:3.1))return false;
    const bool climbing=a.kind==2||a.kind==3;
    if(a.lower.size()>primitive_count(s)||(!primitive&&!a.lower.empty())||(!primitive&&(a.approach||a.entry_via||a.pull)))return false;
    for(const auto& low:a.lower){
        const auto b=traversal_box(s,low.feature);if(!b||!b->climbable||!std::isfinite(low.x)||!std::isfinite(low.z)||std::abs(low.x)>bound||std::abs(low.z)>bound||std::abs(std::hypot(low.nx,low.nz)-1)>1e-6)return false;
    }
    for(const auto* v:{&a.approach,&a.entry_via})if(*v){
        for(unsigned i=0;i<3;++i)if(!std::isfinite((**v)[i])||std::abs((**v)[i])>axis_bound(s,i))return false;
        if(distance3(a.from,**v)>2.5)return false;
    }
    if(a.entry_via&&((a.kind!=1&&a.kind!=2)||(primitive&&primitive->cylinder)))return false;
    if(a.approach&&a.kind!=1)return false;
    if(a.pull){
        if(a.kind!=1||!a.approach||a.entry_via||!primitive||a.over<a.to[1]||a.over-a.from[1]>3.4)return false;
        if(!a.holds[0].feature||!a.holds[1].feature)return false;
        const auto high=std::max(a.holds[0].point[1],a.holds[1].point[1]);
        if(high-(*a.approach)[1]>2.32+1e-8||a.over>std::max(high,a.to[1])+.75+1e-8)return false;
        for(int i=0;i<2;++i)if(!traversal_box(s,a.holds[i].feature)||a.holds[i].normal!=Point3{0,1,0})return false;
    }
    const double duration=a.kind==1?(a.pull?1.08+(a.over-a.from[1])*.19:1.02+(a.to[1]-a.from[1])*.17):a.kind==2?.30:a.kind==3?(a.boost?.34:.46):terrain&&!a.lift_first?.56:.72;
    if(a.duration!=duration||duration<=0||duration>(a.pull?1.73:1.4)||(!climbing&&m.climb_drain))return false;
    for(int i=0;i<4;++i){
        if((a.holds[i].feature&&(a.holds[i].feature==terrain_traversal_feature)!=terrain)||(a.previous[i].feature&&(a.previous[i].feature==terrain_traversal_feature)!=terrain))return false;
        if(!anchor_valid(s,a.holds[i],climbing||primitive?0:source)||!anchor_valid(s,a.previous[i],0))return false;
        if(a.previous[i].feature&&distance3(a.from,a.previous[i].point)>2.7)return false;
        if(climbing&&a.holds[i].feature){
            const auto& h=a.holds[i];
            const bool hand=i<2,retained=a.kind==3&&(hand?i==int(1-a.moving):i-2==int(a.moving));
            if(hand&&std::abs(a.tilt)>1e-6){if(!inclined_reach(a,a.to,h,a.tilt,retained))return false;}
            else if(!terrain&&horizontal(a.to,h.point)>.85)return false;
            if(distance3(a.to,h.point)>2.7)return false;
            if(!terrain&&surface_key(s,h.feature)!=source&&!retained){
                const bool lower=std::any_of(a.lower.begin(),a.lower.end(),[&](const auto& f){return f.feature==h.feature;});
                if(!lower){
                if(std::abs(a.tilt)>.025||std::abs(h.normal[1])>1e-6||h.normal[0]*a.nx+h.normal[2]*a.nz<.9999)return false;
                const auto center=across(a,0,a.along,h.point[1]);
                if(std::abs((h.point[0]-center[0])*a.nx+(h.point[2]-center[2])*a.nz)>.006)return false;
                }
            }
        }
        if((climbing||(a.kind==1&&i<2))&&!a.holds[i].feature)return false;
        if(a.kind==3&&!a.previous[i].feature)return false;
    }
    if(a.kind==3){
        if(!retained_pair(a))return false;
        for(unsigned i:{1-a.moving,2+a.moving}){
            const auto& h=a.holds[i];const auto& p=a.previous[i];
            if(h.feature!=p.feature||h.point!=p.point||h.normal!=p.normal)return false;
        }
    }
    const auto elapsed=climbing?m.climb.elapsed:m.mantle.elapsed;
    if(elapsed>unsigned(std::ceil(duration/dt))||(!climbing&&elapsed*dt>=duration))return false;
    Locomotion expected;project_mesh_action(expected,a,elapsed);
    const auto& c=m.climb;const auto& d=expected.climb;const auto& b=m.mantle;const auto& e=expected.mantle;
    if(c.source!=d.source||c.face!=d.face||c.elapsed!=d.elapsed||c.ticks!=d.ticks||c.lead!=d.lead||c.boost!=d.boost||c.x!=d.x||c.y!=d.y||c.z!=d.z||c.tx!=d.tx||c.ty!=d.ty||c.tz!=d.tz||
       b.source!=e.source||b.elapsed!=e.elapsed||b.x!=e.x||b.y!=e.y||b.z!=e.z||b.ax!=e.ax||b.az!=e.az||b.tx!=e.tx||b.ty!=e.ty||b.tz!=e.tz)return false;
    const auto p=mesh_action_body(a,std::min(1.,elapsed*dt/duration));
    return m.x==quant(p.x)&&m.y==quant(p.y)&&m.z==quant(p.z)&&mesh_action_path(s,a);
}
// Validate the saved physical state before it can become authoritative.
bool valid_continuous(const Scene& s,const Locomotion& m){
    if(!m.continuous)return true;
    if(m.climb.source||m.mantle.source)return false;
    const auto& a=*m.continuous;
    for(double x:a)if(!std::isfinite(x))return false;
    for(int i=0;i<3;++i)if(std::abs(a[i])>axis_bound(s,i)+1e-6)return false;
    if(std::abs(a[3])>22.000001||std::abs(a[5])>22.000001||a[4]<-45.000001||a[4]>7.000001||(m.ground&&a[4]!=0))return false;
    Locomotion projected=m;commit_position(s,projected,{a[0],a[1],a[2]});
    return projected.x==m.x&&projected.y==m.y&&projected.z==m.z&&
           quant(a[3])==m.vx&&quant(a[4])==m.vy&&quant(a[5])==m.vz;
}
void limit_horizontal_velocity(Locomotion& m,double limit){
    auto v=m.velocity_metres();
    v[0]=std::clamp(v[0],-limit,limit);v[2]=std::clamp(v[2],-limit,limit);
    m.vx=quant(v[0]);m.vz=quant(v[2]);
    if(m.continuous){(*m.continuous)[3]=v[0];(*m.continuous)[5]=v[2];}
}
void displace_combat(const Scene& s,Locomotion& m,double dx,double dz){
    if(!m.ground||m.swimming||m.sliding||m.climb.source||m.mantle.source)return;
    const auto distance=std::hypot(dx,dz);if(!std::isfinite(distance)||distance<=1e-8||distance>3.200002)return;
    const auto root=m.position_metres(),velocity=m.velocity_metres();
    V p{root[0],root[1],root[2]},v{velocity[0],velocity[1],velocity[2]};
    const auto count=std::max(1,int(std::ceil(distance/.09)));
    for(int i=0;i<count;++i)sweep(s,p,v,dx/count,dz/count,m.ground,m.swimming,dx/distance,dz/distance);
    commit_position(s,m,p);m.vx=quant(v.x);m.vy=quant(v.y);m.vz=quant(v.z);
    m.continuous=std::array<double,6>{p.x,p.y,p.z,v.x,v.y,v.z};
}
void advance_locomotion(const Scene& s,Locomotion& m,Move cmd,double forced_speed,double pace){
    m.search_stats.begin_tick();
    const bool dodging=forced_speed>=0;
    if(cmd.jump||dodging)m.search.reset();
    if(m.mesh_action){advance_mesh_action(s,m,cmd);return;}
    if(m.climb.source){advance_climb(s,m,cmd);return;}
    if(m.mantle.source){advance_mantle(s,m);return;}
    const auto root=m.position_metres(),velocity=m.velocity_metres();
    V p{root[0],root[1],root[2]},v{velocity[0],velocity[1],velocity[2]};
#ifdef SB_LOCOMOTION_DIAGNOSTICS
    if(diagnostic_continuous){
        auto* d=diagnostic_continuous;
        p=diagnostic_continuous_mask&1u?V{d[0],d[1],d[2]}:V{unquant(m.x),unquant(m.y),unquant(m.z)};
        v=diagnostic_continuous_mask&2u?V{d[3],d[4],d[5]}:V{unquant(m.vx),unquant(m.vy),unquant(m.vz)};
    }
#endif
    const double rawx=cmd.x/1000.,rawz=cmd.z/1000.,mag=std::hypot(rawx,rawz);
    // A reversed entry intent may move away without invoking the planner.
    // Discard that abandoned memo immediately; exact root/state matching
    // still occurs at the next actual search after horizontal sweeping.
    if(mag>.24&&m.search.key.size()==10&&m.search.key[0]<=ts::swim_exit&&
       (m.search.key[4]!=rawx/mag||m.search.key[5]!=-rawz/mag))m.search.reset();
    if(dodging||mag<=.24||(!cmd.jump&&m.ground&&!m.sliding))m.grab=0;
    else if(m.grab)--m.grab;
    if(cmd.jump&&mag>.24)m.grab=36;
    bool legacy_control=false;
#ifdef SB_LOCOMOTION_DIAGNOSTICS
    legacy_control=diagnostic_continuous!=nullptr;
#endif
    if(!legacy_control){if(m.auto_retry)--m.auto_retry;if(mag<=.24){m.auto_retry=0;m.auto_suppressed=false;m.search.reset();}}
    if(!dodging&&m.grab&&(legacy_control?(begin_mantle(s,m,p,rawx,-rawz,true)||latch(s,m,p,rawx,-rawz)):search_attempt(m,p,ts::grab,rawx/mag,-rawz/mag,cmd.tick,[&]{return mesh_entry(s,m,p,rawx/mag,-rawz/mag,false);} ))){m.grab=0;return;}
    const bool running=!dodging&&cmd.run&&mag>.1&&(m.swimming||!m.exhausted);
    const double speed=pace>=0?pace:m.swimming?(running?3.6:2.6):(running?7.5:2.6),n=std::max(1.,mag);
    // 1-exp(-12/60) ground / 1-exp(-2.5/60) air, explicitly fixed at 60Hz.
    const double blend=m.swimming?.06449301496838222:m.ground?(pace>=0?1.:.18126924692201818):.04081054289086181;
    if(m.sliding){
        auto t=steep_at(s,p,p.y);const auto k=std::hypot(t.gx,t.gz);
        if(k>grade){
            const double ux=t.gx/k,uz=t.gz/k,cx=-uz,cz=ux;
            auto across=v.x*cx+v.z*cz,down=-(v.x*ux+v.z*uz);
            across+=(rawx/n*speed*cx-rawz/n*speed*cz-across)*blend;
            down=std::clamp(down+24*.9*k/(1+k*k)*dt,0.,8.);
            v.x=cx*across-ux*down;v.z=cz*across-uz*down;
        }else m.sliding=false;
    }else if(dodging){v.x=mag?rawx/mag*forced_speed:0;v.z=mag?-rawz/mag*forced_speed:0;}
    else{v.x+=(rawx/n*speed-v.x)*blend;v.z+=(-rawz/n*speed-v.z)*blend;}
    if(mag<.02&&std::hypot(v.x,v.z)<.025)v.x=v.z=0;
    if(cmd.jump&&m.ground&&!m.swimming&&!m.sliding){v.y=7;m.ground=false;}
    const bool sprinted=running&&m.ground&&!m.swimming;const V start=p;
    const int count=std::max(1,static_cast<int>(std::ceil(std::hypot(v.x,v.z)*dt/.09)));
    bool directed=false;
    for(int i=0;i<count;++i)directed|=sweep(s,p,v,v.x*dt/count,v.z*dt/count,m.ground,m.swimming,mag?rawx/mag:0,mag?-rawz/mag:0);
    if(legacy_control){
        if(!dodging&&!cmd.jump&&mag>.24&&directed&&begin_mantle(s,m,p,rawx,-rawz,false))return;
    }else if(!dodging&&!m.auto_suppressed&&!m.auto_retry&&mag>.24){
        const auto slope=m.sliding?steep_at(s,p,p.y):SurfaceSample{};
        const double k=std::hypot(slope.gx,slope.gz);
        const bool uphill=m.sliding&&k>grade&&(rawx*slope.gx-rawz*slope.gz)/(mag*k)>=.65;
        if((m.swimming&&directed)||(!cmd.jump&&!m.swimming&&(directed||uphill))){
            m.auto_retry=8;
            const auto kind=m.swimming?ts::swim_exit:m.ground||m.sliding?ts::automatic:ts::air_contact;
            if(search_attempt(m,p,kind,rawx/mag,-rawz/mag,cmd.tick,[&]{return mesh_entry(s,m,p,rawx/mag,-rawz/mag,m.swimming||m.ground||m.sliding,m.swimming);}))return;
            if(m.search.pending)m.auto_retry=0;
        }
    }
    const auto water=water_at(s,p.x,p.z);
    const auto bottom=water?floor_at(s,p.x,p.z,std::max(p.y+skin,std::min(water->surface-.01,p.y+step))):0.;
    const auto depth=water?water->surface-std::max(water->bottom,bottom):0.;
    if(!m.swimming&&water&&depth>swim_in&&p.y<=water->surface-float_feet+(m.ground?-.03:.05))m.swimming=true;
    if(m.swimming&&(!water||depth<=swim_out)){
        m.swimming=false;
        auto support=floor_at(s,p.x,p.z,p.y+skin);
        if(std::isfinite(support)&&std::abs(support-p.y)<=skin&&!steep_ground(s,p.x,p.z,support).steep){m.ground=true;v.y=0;}
    }
    if(m.swimming){
        // Same bob phase as legacy fixed-tick simTime; not presentation time.
        const double target=water->surface-float_feet+std::sin((double(cmd.tick)+1)*dt*2.1)*.025;
        v.y+=((target-p.y)*6-v.y)*.12482668095705252;
        if(cmd.jump)v.y=2.2;
        const auto next=p.y+v.y*dt;
        if(next>p.y)p.y=ceiling(s,p,next);
        else{
            const auto support=floor_at(s,p.x,p.z,p.y+skin);
            const auto obstruction=collision::mesh_descent(s,p.x,p.z,p.y,next,radius);
            p.y=std::max({next,support,obstruction?*obstruction:-std::numeric_limits<double>::infinity()});
            if(p.y>next||obstruction)v.y=0;
        }
        if(p.y<next-skin)v.y=0;
        m.ground=false;m.sliding=false;
    }else{
    // Original Player.walk vertical phase: ground snapping only for a
    // previously grounded actor; block-only mesh faces arrest descent
    // without granting ground; steep landings enter a slide.
    const bool was_ground=m.ground,was_sliding=m.sliding;
    m.sliding=false;
    if(!was_ground)v.y=std::max(-45.,v.y-24*dt);
    if(v.y>0){
        auto next=p.y+v.y*dt;p.y=ceiling(s,p,next);if(p.y<next-skin)v.y=0;m.ground=false;
    }else{
        const auto f=floor_at(s,p.x,p.z,p.y+skin),gap=p.y-f;
        const auto steep=steep_ground(s,p.x,p.z,f);
        const bool snap=was_ground&&!steep.steep&&gap>=-skin&&gap<=step;
        const auto snap_block=snap?collision::mesh_descent(s,p.x,p.z,p.y,f,radius):std::nullopt;
        if(snap&&!(snap_block&&*snap_block>f+skin)){p.y=f;v.y=0;m.ground=true;}
        else{
            if(was_ground)v.y=-24*dt;
            const auto next=p.y+v.y*dt;
            const auto obstruction=collision::mesh_descent(s,p.x,p.z,p.y,next,radius);
            if(obstruction&&*obstruction>f+skin){p.y=*obstruction;v.y=0;m.ground=false;}
            else if(std::isfinite(f)&&next<=f&&f<=p.y+skin){
                p.y=f;
                if(steep.steep){const auto up=v.x*steep.ux+v.z*steep.uz;if(up>0){v.x-=up*steep.ux;v.z-=up*steep.uz;}v.y=std::max(-45.,(v.x*steep.ux+v.z*steep.uz)*steep.k);m.sliding=true;m.ground=false;}
                else{v.y=0;m.ground=true;}
            }
            else{p.y=std::max(-vertical_bound,next);m.ground=false;}
        }
    }
    (void)was_sliding;
    }
    if(sprinted&&!m.swimming&&std::hypot(p.x-start.x,p.z-start.z)>.1*dt){
        m.stamina=std::max(0,m.stamina-25);m.wait=48;if(!m.stamina)m.exhausted=true;
    }else if(m.stamina<m.stamina_max){
        if(m.wait>0)--m.wait;else m.stamina+=std::min(m.stamina_max-m.stamina,50);
        if(m.stamina>=3600)m.exhausted=false;
    }
    commit_position(s,m,p);m.vx=quant(v.x);m.vy=quant(v.y);m.vz=quant(v.z);
    m.continuous=std::array<double,6>{p.x,p.y,p.z,v.x,v.y,v.z};
#ifdef SB_LOCOMOTION_DIAGNOSTICS
    if(diagnostic_continuous){
        auto* d=diagnostic_continuous;
        d[0]=p.x;d[1]=p.y;d[2]=p.z;d[3]=v.x;d[4]=v.y;d[5]=v.z;
    }
    if(diagnostic_tick>=0)std::fprintf(stderr,"SB_DIAG {\"tick\":%d,\"kind\":\"commit\",\"raw\":[%.17g,%.17g,%.17g],\"committed\":[%.17g,%.17g,%.17g]}\n",diagnostic_tick,p.x,p.y,p.z,unquant(m.x),unquant(m.y),unquant(m.z));
#endif
}
}

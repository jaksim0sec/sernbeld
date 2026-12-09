// Conformance probe: exposes the shared C++ collision queries and locomotion
// to tests/shared-runtime/world-collision-conformance.mjs, which evaluates the
// ORIGINAL src/core/world-collision-runtime.js and the original Player on the
// same scene geometry. Test-only executable; no gameplay entry point.
#include "game/world/world_collision.hpp"
#include "game/world/locomotion.hpp"
#include "game/world/surfaces.hpp"
#include <cmath>
#include <cstdio>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
using namespace sb;
namespace sb { void set_locomotion_diagnostic_tick(int); void set_locomotion_continuous_state(double*,unsigned); }
static void print_state(const Locomotion& m){
    std::printf("%.17g %.17g %.17g %.17g %.17g %.17g %d %d %d %d %d %d %u %d\n",
        m.x/1e6,m.y/1e6,m.z/1e6,m.vx/1e6,m.vy/1e6,m.vz/1e6,int(m.ground),int(m.swimming),int(m.sliding),
        m.stamina,m.wait,int(m.exhausted),m.grab,m.mantle.source?1:m.climb.source?2:0);
}
static void print_point(const Point3& p){std::printf("[%.17g,%.17g,%.17g]",p[0],p[1],p[2]);}
static void print_mantle_point(const collision::MantlePoint& p){
    std::printf("{\"point\":");print_point(p.point);std::printf(",\"normal\":");print_point(p.normal);std::printf("}");
}
static void print(const std::vector<collision::Contact>& v){
    std::printf("%zu",v.size());
    for(auto& c:v)std::printf(" %.17g %.17g %.17g %.17g %d %u",c.nx,c.nz,c.depth,c.toi,int(c.collider.kind),c.collider.index);
    std::printf("\n");
}
int main(int argc,char** argv){
    if(argc!=2){std::cerr<<"usage: collision_probe scene.txt < commands\n";return 2;}
    Scene s;std::ifstream in(argv[1]);std::string diag;
    if(!read_scene(in,s,&diag)){std::cerr<<diag<<"\n";return 1;}
    std::string line;
    while(std::getline(std::cin,line)){
        std::istringstream q(line);std::string op;q>>op;
        if(op=="dump"){
            std::printf("{\"bounded\":%d,\"spawn\":[%d,%d],\"boxes\":[",int(s.bounded),s.spawn_x,s.spawn_z);
            for(size_t i=0;i<s.boxes.size();++i){auto& b=s.boxes[i];std::printf("%s[%d,%d,%d,%d,%d,%d,%d]",i?",":"",b.minx,b.miny,b.minz,b.maxx,b.maxy,b.maxz,int(b.climbable));}
            std::printf("],\"faces\":[");
            for(size_t i=0;i<s.mesh.faces.size();++i){auto& f=s.mesh.faces[i];std::printf("%s[%u,%d,%d",i?",":"",f.source,int(f.support),int(f.traverse));
                for(auto& p:f.points)for(auto c:p)std::printf(",%lld",(long long)std::llround(c*1000));std::printf("]");}
            std::printf("],\"sources\":[");
            for(size_t i=0;i<s.mesh.sources.size();++i)std::printf("%s[%u,%d]",i?",":"",s.mesh.sources[i].id,int(s.mesh.sources[i].closed));
            auto& t=s.terrain;std::printf("],\"terrain\":{\"x\":%d,\"z\":%d,\"cell\":%d,\"nx\":%u,\"nz\":%u,\"heights\":[",t.x,t.z,t.cell,t.nx,t.nz);
            for(size_t i=0;i<t.heights.size();++i)std::printf("%s%d",i?",":"",t.heights[i]);
            std::printf("]},\"patches\":[");
            for(size_t i=0;i<s.patches.size();++i){auto& p=s.patches[i];std::printf("%s[%d,%d,%d,%d,%d,%d,%d]",i?",":"",p.minx,p.minz,p.maxx,p.maxz,p.h0,p.h1,p.axis);}
            std::printf("],\"water\":[");
            for(size_t i=0;i<s.water.size();++i){auto& w=s.water[i];std::printf("%s[%d,%d,%d,%d,%d]",i?",":"",w.minx,w.minz,w.maxx,w.maxz,w.surface);}
            std::printf("]}\n");
        }else if(op=="C"){double x,z,y,fx,fz;int has;q>>x>>z>>y>>fx>>fz>>has;double f[2]={fx,fz};print(collision::contacts(s,x,z,y,.35,1.72,has?f:nullptr));}
        else if(op=="S"){double x,z,y,dx,dz,floor;int g,fin;q>>x>>z>>y>>dx>>dz>>g>>fin>>floor;collision::MoveContext m{bool(g),floor,bool(fin)};print(collision::boundary_sweep(s,x,z,y,dx,dz,.35,1.72,&m));}
        else if(op=="T"){double x,z,y,dx,dz;q>>x>>z>>y>>dx>>dz;print(collision::static_sweep(s,x,z,y,dx,dz,.35,1.72));}
        else if(op=="D"){double x,z,y,t;q>>x>>z>>y>>t;auto r=collision::mesh_descent(s,x,z,y,t,.35);if(r)std::printf("1 %.17g\n",*r);else std::printf("0\n");}
        else if(op=="H"){double x,z,y,t;q>>x>>z>>y>>t;std::printf("%.17g\n",collision::ceiling(s,x,z,y,t,.35,1.72));}
        else if(op=="L"){double x,z,f;q>>x>>z>>f;auto m=collision::mesh_slope(s,x,z,f);std::printf("%d %d %.17g %.17g %.17g\n",int(m.present),int(m.walk),m.slope.ux,m.slope.uz,m.slope.k);}
        else if(op=="K"){
            unsigned source;double x,z,y,dx,dz,lo,hi;q>>source>>x>>z>>y>>dx>>dz>>lo>>hi;if(!q)return 2;
            auto c=collision::mesh_climb_face(s,source,x,z,y,dx,dz,lo,hi);
            if(!c)std::printf("null\n");else{
                std::printf("{\"point\":");print_point(c->point);std::printf(",\"normal\":");print_point(c->normal);
                std::printf(",\"along\":%.17g,\"grade\":%.17g}\n",c->along,c->grade);
            }
        }
        else if(op=="E"){
            double x,z,y,dx,dz,r,h,reach,alignment,step;q>>x>>z>>y>>dx>>dz>>r>>h>>reach>>alignment>>step;if(!q)return 2;
            auto entries=collision::mesh_traversal_entries(s,x,z,y,dx,dz,r,h,reach,alignment);
            std::printf("[");
            for(std::size_t i=0;i<entries.size();++i){
                const auto& e=entries[i];
                std::printf("%s{\"source\":%u,\"toi\":%.17g,\"normal\":",i?",":"",e.source,e.toi);print_point(e.normal);
                std::printf(",\"mantles\":[");
                auto plans=collision::mesh_mantle_plans(s,e,x,z,y,dx,dz,r,h,step,reach);
                for(std::size_t j=0;j<plans.size();++j){
                    const auto& p=plans[j];std::printf("%s{\"nx\":%.17g,\"nz\":%.17g,\"over\":%.17g,\"stand\":",j?",":"",p.nx,p.nz,p.over);
                    print_mantle_point(p.stand);std::printf(",\"hands\":[");print_mantle_point(p.hands[0]);std::printf(",");print_mantle_point(p.hands[1]);std::printf("]}");
                }
                std::printf("]}");
            }
            std::printf("]\n");
        }
        else if(op=="M"){
            double x,z,y,dx,dz,r,h,reach,alignment,step;q>>x>>z>>y>>dx>>dz>>r>>h>>reach>>alignment>>step;if(!q)return 2;
            auto entries=collision::mesh_traversal_entries(s,x,z,y,dx,dz,r,h,reach,alignment);
            std::size_t full=0,lazy=0,positive=0;bool equal=true;
            for(const auto& e:entries){
                std::optional<collision::MantlePlan> first,early;
                collision::visit_mesh_mantle_plans(s,e,x,z,y,dx,dz,r,h,step,reach,[&](const auto& p){if(!first)first=p;return false;},&full);
                collision::visit_mesh_mantle_plans(s,e,x,z,y,dx,dz,r,h,step,reach,[&](const auto& p){early=p;return true;},&lazy);
                if(bool(first)!=bool(early))equal=false;
                if(first&&early){
                    ++positive;
                    equal&=first->source==early->source&&first->toi==early->toi&&first->nx==early->nx&&first->nz==early->nz&&first->over==early->over&&first->stand.point==early->stand.point&&first->stand.normal==early->stand.normal&&first->stand.feature==early->stand.feature;
                    for(int i=0;i<2;++i)equal&=first->hands[i].point==early->hands[i].point&&first->hands[i].normal==early->hands[i].normal&&first->hands[i].feature==early->hands[i].feature;
                }
            }
            std::printf("{\"full\":%zu,\"lazy\":%zu,\"positive\":%zu,\"equal\":%d}\n",full,lazy,positive,int(equal));
        }
        else if(op=="V"){
            // Full integrated traversal trace, including root, source identity,
            // signed surface frame and actual stored anchor points.
            double x,y,z;int g,n;q>>x>>y>>z>>g>>n;
            if(!q||n<1||n>3000)return 2;
            Locomotion m;m.x=std::llround(x*micro);m.y=std::llround(y*micro);m.z=std::llround(z*micro);
            m.ground=g;m.continuous=std::array<double,6>{x,y,z,0,0,0};
            std::printf("[");
            for(int i=0;i<n;++i){
                double mx,mz;int run,jump;q>>mx>>mz>>run>>jump;if(!q)return 2;
                advance_locomotion(s,m,Move{1,std::uint64_t(i),std::int32_t(std::lround(mx*1000)),std::int32_t(std::lround(mz*1000)),bool(run),bool(jump)});
                std::printf("%s{\"root\":",i?",":"");print_point(m.position_metres());
                std::printf(",\"ground\":%d,\"stamina\":%d,\"lateral\":%d,\"search\":{\"queries\":%u,\"hits\":%llu,\"deferred\":%llu,\"failedSkips\":%llu,\"pending\":%d,\"memo\":%zu},\"action\":",int(m.ground),m.stamina,m.lateral_dir,m.search_stats.tick_queries,(unsigned long long)m.search_stats.hits,(unsigned long long)m.search_stats.deferred,(unsigned long long)m.search_stats.failed_skips,int(m.search.pending),m.search.memo.size());
                if(!m.mesh_action)std::printf("null");
                else{
                    const auto& a=*m.mesh_action;auto f=traversal_frame(s,m);
                    std::printf("{\"kind\":%u,\"source\":%u,\"phase\":%.17g,\"nx\":%.17g,\"nz\":%.17g,\"along\":%.17g,\"tilt\":%.17g,\"to\":",a.kind,a.feature==terrain_traversal_feature?0u:box_traversal_feature(a.feature)?a.feature:s.mesh.faces[a.feature-1].source,f.phase,a.nx,a.nz,a.along,a.tilt);
                    print_point(a.to);std::printf(",\"holds\":[");
                    for(int j=0;j<4;++j){if(j)std::printf(",");const auto& h=a.holds[j];if(!h.feature)std::printf("null");else print_point(h.point);}
                    std::printf("]}");
                }
                std::printf("}");
            }
            std::printf("]\n");
        }
        else if(op=="U"){
            // Ordinary movement only, with selective raw-state carry. Stop
            // at traversal entry; this does not replace the production gate.
            unsigned mask;double state[6]={};int n;
            q>>mask>>state[0]>>state[1]>>state[2]>>n;
            if(!q||mask>3||n<1||n>10000)return 2;
            Locomotion m;m.x=std::llround(state[0]*micro);m.y=std::llround(state[1]*micro);m.z=std::llround(state[2]*micro);
            set_locomotion_diagnostic_tick(-1);
            for(int i=0;i<n;++i){
                double mx,mz;int run,jump;q>>mx>>mz>>run>>jump;if(!q)return 2;
                set_locomotion_continuous_state(state,mask);
                advance_locomotion(s,m,Move{1,std::uint64_t(i),std::int32_t(std::lround(mx*1000)),std::int32_t(std::lround(mz*1000)),bool(run),bool(jump)});
                if(!(mask&1u)||m.mantle.source||m.climb.source){state[0]=m.x/1e6;state[1]=m.y/1e6;state[2]=m.z/1e6;}
                if(!(mask&2u)||m.mantle.source||m.climb.source){state[3]=m.vx/1e6;state[4]=m.vy/1e6;state[5]=m.vz/1e6;}
                std::printf("%s%.17g %.17g %.17g %.17g %.17g %.17g %d %d %d %d",i?" ":"",state[0],state[1],state[2],state[3],state[4],state[5],int(m.ground),int(m.swimming),int(m.sliding),m.mantle.source?1:m.climb.source?2:0);
                if(m.mantle.source||m.climb.source)break;
            }
            set_locomotion_continuous_state(nullptr,0);std::printf("\n");
        }
        else if(op=="F"){
            // Independent full-state trajectory; explicit state for subsequent lockstep.
            double x,y,z;int n;q>>x>>y>>z>>n;Locomotion m;
            m.x=std::llround(x*micro);m.y=std::llround(y*micro);m.z=std::llround(z*micro);
            double fixed_control[6]={};set_locomotion_continuous_state(fixed_control,0);
            print_state(m);
            for(int i=0;i<n;++i){
                double mx,mz;int run,jump;q>>mx>>mz>>run>>jump;
                set_locomotion_diagnostic_tick(i);
                advance_locomotion(s,m,Move{1,std::uint64_t(i),std::int32_t(std::lround(mx*1000)),std::int32_t(std::lround(mz*1000)),bool(run),bool(jump)});
                print_state(m);
                if(m.mantle.source||m.climb.source)break;
            }
            set_locomotion_continuous_state(nullptr,0);set_locomotion_diagnostic_tick(-1);
        }
        else if(op=="Q"){
            // Explicit non-traversal state, then one command. No hidden prior native state.
            double x,y,z,vx,vy,vz,mx,mz;int g,sw,sl,st,wait,ex,run,jump;unsigned grab;unsigned long long tick;
            q>>x>>y>>z>>vx>>vy>>vz>>g>>sw>>sl>>st>>wait>>ex>>grab>>mx>>mz>>run>>jump>>tick;
            if(!q){std::cerr<<"malformed Q command\n";return 2;}
            Locomotion m;m.x=std::llround(x*micro);m.y=std::llround(y*micro);m.z=std::llround(z*micro);
            m.vx=std::llround(vx*micro);m.vy=std::llround(vy*micro);m.vz=std::llround(vz*micro);
            m.ground=g;m.swimming=sw;m.sliding=sl;m.stamina=st;m.wait=wait;m.exhausted=ex;m.grab=grab;
            set_locomotion_diagnostic_tick(-1);double fixed_control[6]={};set_locomotion_continuous_state(fixed_control,0);
            advance_locomotion(s,m,Move{1,tick,std::int32_t(std::lround(mx*1000)),std::int32_t(std::lround(mz*1000)),bool(run),bool(jump)});
            set_locomotion_continuous_state(nullptr,0);print_state(m);
        }
        else if(op=="P"){
            // One tick from an explicit state: x y z vx vy vz ground swim slide stamina mx mz run jump tick
            double x,y,z,vx,vy,vz,mx,mz;int g,sw,sl,st,run,jump;unsigned long long tick;q>>x>>y>>z>>vx>>vy>>vz>>g>>sw>>sl>>st>>mx>>mz>>run>>jump>>tick;
            Locomotion m;m.x=std::llround(x*micro);m.y=std::llround(y*micro);m.z=std::llround(z*micro);m.vx=std::llround(vx*micro);m.vy=std::llround(vy*micro);m.vz=std::llround(vz*micro);
            m.ground=g;m.swimming=sw;m.sliding=sl;m.stamina=st;
            advance_locomotion(s,m,Move{1,tick,std::int32_t(std::lround(mx*1000)),std::int32_t(std::lround(mz*1000)),bool(run),bool(jump)});
            std::printf("%.9g %.9g %.9g %.9g %.9g %.9g %d %d %d %d\n",m.x/1e6,m.y/1e6,m.z/1e6,m.vx/1e6,m.vy/1e6,m.vz/1e6,int(m.ground),int(m.swimming),int(m.sliding),m.mantle.source?1:m.climb.source?2:0);
        }
        else if(op=="R"){
            // R x y z n  followed by n moves "mx mz run jump" on the same line.
            double x,y,z;int n;q>>x>>y>>z>>n;Locomotion m;m.x=std::llround(x*micro);m.y=std::llround(y*micro);m.z=std::llround(z*micro);m.ground=true;
            m.continuous=std::array<double,6>{x,y,z,0,0,0};
            for(int i=0;i<n;++i){double mx,mz;int run,jump;q>>mx>>mz>>run>>jump;
                advance_locomotion(s,m,Move{1,std::uint64_t(i),std::int32_t(std::lround(mx*1000)),std::int32_t(std::lround(mz*1000)),bool(run),bool(jump)});
                const auto root=m.position_metres();
                std::printf("%s%.17g %.17g %.17g %d %d %d %d",i?" ":"",root[0],root[1],root[2],int(m.ground),int(m.swimming),int(m.sliding),m.mantle.source?1:m.climb.source?2:0);
            }
            std::printf("\n");
        }
        std::fflush(stdout);
    }
}

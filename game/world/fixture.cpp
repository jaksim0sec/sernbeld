#include "game/world/fixture.hpp"
#include "game/world/outer_source.hpp"
#include "game/world/world_collision.hpp"
#include <algorithm>
#include <array>
#include <iomanip>
#include <set>
#include <cmath>
namespace sb {
std::vector<std::uint32_t> cylinder_candidates(const Scene& s,double x0,double z0,double x1,double z1){
    std::vector<std::uint32_t> ids;if(s.cylinder_grid.empty())return ids;
    const double limit=s.horizontal_limit_mm()/1000.+24;
    if(!std::isfinite(x0)||!std::isfinite(z0)||!std::isfinite(x1)||!std::isfinite(z1)||x0>x1||z0>z1||x1<-limit||z1<-limit||x0>limit||z0>limit)return ids;
    x0=std::max(x0,-limit);z0=std::max(z0,-limit);x1=std::min(x1,limit);z1=std::min(z1,limit);
    for(int x=int(std::floor(x0/cylinder_cell));x<=int(std::floor(x1/cylinder_cell));++x)
        for(int z=int(std::floor(z0/cylinder_cell));z<=int(std::floor(z1/cylinder_cell));++z){
            auto it=s.cylinder_grid.find({x,z});if(it!=s.cylinder_grid.end())ids.insert(ids.end(),it->second.begin(),it->second.end());
        }
    std::sort(ids.begin(),ids.end());ids.erase(std::unique(ids.begin(),ids.end()),ids.end());return ids;
}
// Keep this source-geometry helper independent of the replaceable collision
// translation unit. The historical conformance baseline links its own
// world_collision.cpp against the current Scene/locomotion contracts.
std::optional<double> collision::cylinder_support(const Scene& s,double x,double z,double maximum,double radius){
    std::optional<double> out;
    for(auto i:cylinder_candidates(s,x-radius,z-radius,x+radius,z+radius)){
        const auto& c=s.cylinders[i];const double top=c.y1/1000.,r=c.r/1000.;
        if(top>maximum+skin||(out&&top<=*out))continue;
        const double d=std::hypot(x-c.x/1000.,z-c.z/1000.);
        if(radius==0?d<=r:r+radius-d>skin)out=top;
    }
    return out;
}
std::vector<std::uint32_t> highland_candidates(const Scene& s,double x0,double z0,double x1,double z1){
    std::vector<std::uint32_t> out;
    if(!std::isfinite(x0)||!std::isfinite(z0)||!std::isfinite(x1)||!std::isfinite(z1)||x0>x1||z0>z1)return out;
    for(std::size_t i=0;i<s.highland_primitives.size();++i){
        const auto& o=s.highland_primitives[i];
        const auto r=(o.cylinder?o.hx:std::hypot(o.hx,o.hz))+1e-7;
        if(o.x+r>=x0&&o.x-r<=x1&&o.z+r>=z0&&o.z-r<=z1)out.push_back(std::uint32_t(i));
    }
    return out;
}
std::optional<double> highland_support(const Scene& s,double x,double z,double maximum,double radius){
    std::optional<double> out;
    for(auto i:highland_candidates(s,x-radius,z-radius,x+radius,z+radius)){
        const auto& o=s.highland_primitives[i];if(o.top>maximum+collision::skin||(out&&o.top<=*out))continue;
        const double dx=x-o.x,dz=z-o.z;
        bool hit=false;
        if(o.cylinder){const double d=std::hypot(dx,dz);hit=radius==0?d<=o.hx:o.hx+radius-d>collision::skin;}
        else {
            const double lx=dx*o.c-dz*o.s,lz=dx*o.s+dz*o.c;
            if(radius==0)hit=std::abs(lx)<=o.hx&&std::abs(lz)<=o.hz;
            else {const double d=std::hypot(lx-std::clamp(lx,-o.hx,o.hx),lz-std::clamp(lz,-o.hz,o.hz));hit=d<=1e-8||radius-d>collision::skin;}
        }
        if(hit)out=o.top;
    }
    return out;
}
bool read_scene(std::istream& in,Scene& out,std::string* diagnostic) {
    Scene s; std::string tag; unsigned n=0;
    auto fail=[&](int line){if(diagnostic)*diagnostic="scene "+tag+" rejected at fixture.cpp:"+std::to_string(line)+", count="+std::to_string(n)+", grid="+std::to_string(s.terrain.nx)+"x"+std::to_string(s.terrain.nz)+", faces="+std::to_string(s.mesh.faces.size())+", targets="+std::to_string(s.targets.size())+", schedules="+std::to_string(s.schedules.size());return false;};
    // Single wire format. Geometry uses the same fields in labs and worlds.
    std::string bounds;
    bool terrain=false,residents=false,integrated=false;
    if(!(in>>tag>>s.content>>s.asset_bytes>>n>>bounds>>terrain>>residents>>integrated>>s.diagnostic)||
       tag!="SBSCENE16"||(bounds!="local"&&bounds!="region"&&bounds!="outer")||
       s.content.size()!=64 || s.content.find_first_not_of("0123456789abcdef")!=std::string::npos ||
       s.asset_bytes<20 || s.asset_bytes>32u*1024*1024 || n>256 ||
       (!terrain&&(!n||residents))||(!residents&&bounds!="local")||
       (integrated&&bounds!="outer"))return fail(__LINE__);
    const bool full_region=bounds!="local";
    s.full_region=full_region;s.outer_region=bounds=="outer";
    const auto xz=full_region?source_grid_position_limit:position_limit;
    const auto playable=s.horizontal_limit_mm();
    for(unsigned i=0;i<n;++i) {
        Box b{};
        if(!(in>>b.minx>>b.miny>>b.minz>>b.maxx>>b.maxy>>b.maxz)) return fail(__LINE__);
        const std::int32_t vals[]={b.minx,b.miny,b.minz,b.maxx,b.maxy,b.maxz};
        for(unsigned j=0;j<6;++j){const auto limit=j%3==1?position_limit:xz;if(vals[j]<-limit||vals[j]>limit)return fail(__LINE__);}
        if(b.minx>=b.maxx||b.miny>=b.maxy||b.minz>=b.maxz) return fail(__LINE__);
        if(!(in>>b.climbable))return fail(__LINE__);
        s.boxes.push_back(b);
    }
    if(terrain){
        auto& t=s.terrain;
        const unsigned axis_cap=full_region?1025u:residents?256u:128u;
        const unsigned grid_cap=full_region?1025u*1025u:(axis_cap==256u?65536u:8192u);
        if(!(in>>t.x>>t.z>>t.cell>>t.nx>>t.nz)||t.cell<10||t.cell>100000||
           t.nx<2||t.nz<2||t.nx>axis_cap||t.nz>axis_cap||std::uint64_t(t.nx)*t.nz>grid_cap||
           t.x< -xz||t.z< -xz||std::int64_t(t.x)+std::int64_t(t.nx-1)*t.cell>xz||
           std::int64_t(t.z)+std::int64_t(t.nz-1)*t.cell>xz||
           (full_region&&(t.x!=-xz||t.z!=-xz||t.cell!=2500||t.nx!=1025||t.nz!=1025)))return fail(__LINE__);
        t.heights.reserve(std::size_t(t.nx)*t.nz);
        for(std::uint32_t i=0;i<t.nx*t.nz;++i){std::int32_t h;if(!(in>>h)||h< -1000000||h>1000000)return fail(__LINE__);t.heights.push_back(h);}
        if(!(in>>n)||n>64)return fail(__LINE__);
        for(unsigned i=0;i<n;++i){Water w{};if(!(in>>w.minx>>w.minz>>w.maxx>>w.maxz>>w.surface)||
            w.minx< -playable||w.minz< -playable||w.maxx>playable||w.maxz>playable||
            w.minx>=w.maxx||w.minz>=w.maxz||w.surface< -1000000||w.surface>1000000)return fail(__LINE__);
            s.water.push_back(w);}
    }
    if(terrain){
        if(!(in>>s.spawn_x>>s.spawn_z>>n)||n>128||s.spawn_x< -playable||s.spawn_x>playable||s.spawn_z< -playable||s.spawn_z>playable)return fail(__LINE__);
        if(!(in>>s.bounded))return fail(__LINE__);
        if(full_region&&!s.bounded)return fail(__LINE__);
        if(s.bounded&&!s.outer_region){const auto& t=s.terrain;const auto maxx=std::int64_t(t.x)+std::int64_t(t.nx-1)*t.cell,maxz=std::int64_t(t.z)+std::int64_t(t.nz-1)*t.cell;
            if(s.spawn_x<t.x+350||s.spawn_x>maxx-350||s.spawn_z<t.z+350||s.spawn_z>maxz-350)return fail(__LINE__);}
        for(unsigned i=0;i<n;++i){
            SurfacePatch p{};
            if(!(in>>p.minx>>p.minz>>p.maxx>>p.maxz>>p.h0>>p.h1>>p.axis)||
               p.minx>=p.maxx||p.minz>=p.maxz||p.minx< -xz||p.minz< -xz||
               p.maxx>xz||p.maxz>xz||p.h0< -1000000||p.h0>1000000||
               p.h1< -1000000||p.h1>1000000||p.axis<0||p.axis>1)return fail(__LINE__);
            s.patches.push_back(p);
        }
    }
    if(terrain){
        if(!(in>>n)||n>100000)return fail(__LINE__);s.mesh.faces.reserve(n);
        for(unsigned i=0;i<n;++i){
            MeshFace f{};if(!(in>>f.source>>f.support)||!f.source)return fail(__LINE__);
            if(!(in>>f.traverse))return fail(__LINE__);
            for(auto& point:f.points)for(unsigned j=0;j<3;++j){std::int32_t mm;const auto limit=j==1?position_limit:xz;if(!(in>>mm)||mm< -limit||mm>limit)return fail(__LINE__);point[j]=mm/1000.;}
            s.mesh.faces.push_back(f);
        }
        if(!s.mesh.build())return fail(__LINE__);
    }
    if(residents){
        if(!(in>>n)||n>512||!s.bounded)return fail(__LINE__);
        std::set<std::string> names;
        for(unsigned i=0;i<n;++i){
            TownTarget t;
            if(!(in>>t.id>>t.kind>>t.x>>t.y>>t.z>>std::quoted(t.identity)>>std::quoted(t.name)>>std::quoted(t.title)>>std::quoted(t.line))||
               t.id!=10001+i||(t.kind!=2&&t.kind!=4)||t.identity.empty()||t.identity.size()>128||!names.insert(t.identity).second||
               t.name.empty()||t.name.size()>256||t.title.size()>256||t.line.size()>1024||
               t.x<s.terrain.x||t.z<s.terrain.z||t.x>std::int64_t(s.terrain.x)+std::int64_t(s.terrain.nx-1)*s.terrain.cell||t.z>std::int64_t(s.terrain.z)+std::int64_t(s.terrain.nz-1)*s.terrain.cell||
               t.y< -1000000||t.y>1000000)return fail(__LINE__);
            s.targets.push_back(std::move(t));
        }
    }
    if(residents){
        if(!(in>>n)||n>512)return fail(__LINE__);
        std::set<std::uint32_t> ids;
        for(unsigned i=0;i<n;++i){
            ResidentSchedule r;unsigned count;
            if(!(in>>r.id>>count)||count<1||count>48||!ids.insert(r.id).second||
                std::none_of(s.targets.begin(),s.targets.end(),[&](const auto& t){return t.id==r.id&&t.kind==4;}))return fail(__LINE__);
            for(unsigned j=0;j<count;++j){
                ResidentEvent e;unsigned points;
                if(!(in>>e.minute>>e.mode>>points)||e.minute>=1440||e.mode>2||!points||points>4096||
                    (!j&&e.minute!=0)||(j&&e.minute<=r.events.back().minute))return fail(__LINE__);
                for(unsigned k=0;k<points;++k){
                    std::array<std::int32_t,3> p{};
                    if(!(in>>p[0]>>p[1]>>p[2])||p[0]<s.terrain.x||p[2]<s.terrain.z||p[0]>std::int64_t(s.terrain.x)+std::int64_t(s.terrain.nx-1)*s.terrain.cell||p[2]>std::int64_t(s.terrain.z)+std::int64_t(s.terrain.nz-1)*s.terrain.cell||p[1]< -1000000||p[1]>1000000)return fail(__LINE__);
                    std::uint64_t dist=0;if(k){auto& a=e.route.back();dist=std::llround(std::hypot(double(p[0])-a[0],double(p[2])-a[2]));if(!dist||dist>400000)return fail(__LINE__);dist+=e.distance.back();}
                    e.route.push_back(p);e.distance.push_back(dist);
                }
                r.events.push_back(std::move(e));
            }
            for(size_t j=0;j<r.events.size();++j){
                auto& e=r.events[j];auto& prior=r.events[(j+r.events.size()-1)%r.events.size()];
                if(e.route.front()!=prior.route.back())return fail(__LINE__);
                auto next=j+1<r.events.size()?r.events[j+1].minute:1440u;
                if(e.distance.back()>std::uint64_t(next-e.minute)*2250){
                    fail(__LINE__);
                    if(diagnostic)*diagnostic+="; resident="+std::to_string(r.id)+", minute="+std::to_string(e.minute)+", next="+std::to_string(next)+", distance_mm="+std::to_string(e.distance.back());
                    return false;
                }
            }
            s.schedules.push_back(std::move(r));
        }
        if(ids.size()!=std::count_if(s.targets.begin(),s.targets.end(),[](const auto& t){return t.kind==4;}))return fail(__LINE__);
    }
    if(residents){
        auto& c=s.economy;
        std::string schema;
        auto resident=[&](Id id){return std::any_of(s.targets.begin(),s.targets.end(),[&](const auto& t){return t.id==id&&t.kind==4;});};
        if(!(in>>schema>>c.vendor>>c.worker>>c.smith>>c.player_silver>>c.vendor_silver>>c.worker_silver>>c.batch
             >>c.primary_input>>c.primary_output>>c.primary_ticks>>c.product_price>>c.item_count)||
           schema!="SBECONOMY1"||!resident(c.vendor)||!resident(c.worker)||!resident(c.smith)||
           c.vendor==c.worker||c.smith==c.worker||c.smith==c.vendor||c.player_silver>10000||
           c.vendor_silver>10000||c.worker_silver>10000||!c.batch||c.batch>1000||
           !c.item_count||c.item_count>c.max_items||!c.primary_input||c.primary_input>c.item_count||
           !c.primary_output||c.primary_output>c.item_count||c.primary_input==c.primary_output||
           !c.primary_ticks||c.primary_ticks>3600||!c.product_price||c.product_price>1000)return fail(__LINE__);
        for(unsigned i=1;i<=c.item_count;++i)
            if(!(in>>c.value[i]>>c.traded[i])||!c.value[i]||c.value[i]>1000)return fail(__LINE__);

        auto point=[&](std::array<int32_t,3>& p){return bool(in>>p[0]>>p[1]>>p[2])&&p[0]>=s.terrain.x&&p[2]>=s.terrain.z&&p[0]<=std::int64_t(s.terrain.x)+std::int64_t(s.terrain.nx-1)*s.terrain.cell&&p[2]<=std::int64_t(s.terrain.z)+std::int64_t(s.terrain.nz-1)*s.terrain.cell&&p[1]>=-1000000&&p[1]<=1000000;};
        if(!(in>>n)||n>4096)return fail(__LINE__);
        for(unsigned i=0;i<n;++i){GatherNode g;if(!(in>>g.id>>g.item)||!g.id||!g.item||g.item>c.item_count||std::any_of(c.nodes.begin(),c.nodes.end(),[&](const auto& a){return a.id==g.id;})||!point(g.p)||!(in>>g.min>>g.max>>g.respawn)||!g.min||g.min>g.max||g.max>16||!g.respawn||g.respawn>86400*tick_hz)return fail(__LINE__);c.nodes.push_back(g);}
        if(!(in>>n)||n<2||n>4096)return fail(__LINE__);
        for(unsigned i=0;i<n;++i){std::array<int32_t,3> p{};if(!point(p))return fail(__LINE__);uint64_t length=0;if(i){auto a=c.route.back();length=std::llround(std::hypot(double(p[0])-a[0],double(p[2])-a[2]));if(!length||length>400000)return fail(__LINE__);length+=c.distance.back();}c.route.push_back(p);c.distance.push_back(length);}
        c.travel_ticks=(c.distance.back()*tick_hz+2249)/2250;
        auto work=[&](Id id){for(const auto& r:s.schedules)if(r.id==id)for(const auto& e:r.events)if(e.mode==2)return e.route.back();return std::array<int32_t,3>{};};
        const auto vendor=work(c.vendor),end=c.route.back();
        if(c.route.front()!=work(c.worker)||std::hypot(double(vendor[0])-end[0],double(vendor[2])-end[2])>4000||c.travel_ticks>21600)return fail(__LINE__);
        c.register_primary();
        {
            unsigned count=0;if(!(in>>count)||count>256)return fail(__LINE__);

            for(unsigned i=0;i<count;++i){
                ProductionPlan plan;unsigned points=0;
                if(!(in>>plan.actor>>plan.peer>>plan.node>>plan.kind>>plan.input>>plan.output>>plan.price>>plan.capital>>plan.product_price>>plan.work_ticks>>points)||!resident(plan.actor)||plan.actor==c.vendor||plan.actor==plan.peer||plan.kind>5||plan.input>c.item_count||!plan.output||plan.output>c.item_count||plan.price>2000||plan.capital>10000||plan.product_price>1000||plan.work_ticks>3600||!points||points>4096)return fail(__LINE__);
                for(unsigned k=0;k<points;++k){std::array<int32_t,3> a{};if(!point(a))return fail(__LINE__);uint64_t length=0;if(k){const auto b=plan.route.back();length=std::llround(std::hypot(double(a[0])-b[0],double(a[2])-b[2]));if(!length||length>400000)return fail(__LINE__);length+=plan.distance.back();}plan.route.push_back(a);plan.distance.push_back(length);}
                plan.travel_ticks=(plan.distance.back()*tick_hz+2249)/2250;
                if(plan.route.front()!=work(plan.actor)||plan.travel_ticks>21600||(!plan.travel_ticks&&plan.kind!=3))return fail(__LINE__);
                const auto dst=plan.route.back();
                if(plan.kind==0||plan.kind==2||plan.kind==4||plan.kind==5){
                    if(!resident(plan.peer)||!plan.input||plan.node||std::hypot(double(work(plan.peer)[0])-dst[0],double(work(plan.peer)[2])-dst[2])>4000)return fail(__LINE__);
                    if(plan.kind==0&&(!plan.price||plan.input==plan.output||!plan.product_price))return fail(__LINE__);
                    if(plan.kind==2&&plan.price)return fail(__LINE__);
                    if(plan.kind>=4&&(plan.input!=plan.output||plan.price||plan.product_price||
                        (plan.kind==5&&plan.peer!=c.vendor)))return fail(__LINE__);

                }else if(plan.kind==1){
                    auto node=std::find_if(c.nodes.begin(),c.nodes.end(),[&](const auto& g){return g.id==plan.node;});
                    if(node==c.nodes.end()||node->item!=plan.output||plan.peer||plan.input||plan.price||std::hypot(double(node->p[0])-dst[0],double(node->p[2])-dst[2])>2600)return fail(__LINE__);
                }else if(plan.peer||plan.node||!plan.input||plan.input==plan.output||plan.travel_ticks||!plan.work_ticks||!plan.product_price)return fail(__LINE__);
                c.plans.push_back(std::move(plan));
            }
            for(const auto& p:c.plans)if(p.kind==4||p.kind==5){
                auto related=[&](unsigned kind,Id actor){return std::any_of(c.plans.begin(),c.plans.end(),[&](const auto& q){
                    return q.kind==kind&&q.actor==actor&&q.output==p.output;
                });};
                if(p.kind==4&&(!related(1,p.peer)||!related(5,p.actor)))return fail(__LINE__);
                if(p.kind==5&&!related(4,p.actor))return fail(__LINE__);
            }
            {

                std::string block;unsigned rows=0;
                if(!(in>>block>>rows)||block!="SBRECIPE1"||rows>c.item_count)return fail(__LINE__);
                std::array<bool,EconomyConfig::max_items+1> seen{};
                for(unsigned i=0;i<rows;++i){
                    EconomyConfig::RecipeFact row;
                    if(!(in>>row.output>>row.recipe>>row.place)||!row.output||row.output>c.item_count||
                       seen[row.output]||row.recipe.empty()||row.place.empty())return fail(__LINE__);
                    seen[row.output]=true;
                    c.recipes.push_back(std::move(row));
                }
                for(const auto& p:c.plans)
                    if((p.kind==0||p.kind==3)&&!seen[p.output])return fail(__LINE__);
            }
            auto& policy=c.policy;
            if(!(in>>schema>>policy.cook)||schema!="SBSCHEDULE1"||!resident(policy.cook))return fail(__LINE__);
            std::set<std::string> bindings;
            for(auto field:{&policy.input_id,&policy.safe,&policy.blocked,&policy.market,&policy.pickup,&policy.assistant,&policy.partner,&policy.travel,&policy.purchase,&policy.purchase_policy,&policy.cooperate,&policy.produce,&policy.restock_policy,&policy.offer_policy,&policy.restock,&policy.list_goods,&policy.rest,&policy.craft,&policy.trade,&policy.supply_need,&policy.vendor_need,&policy.memorial,&policy.cook_action}){
                if(!(in>>*field)||field->empty()||field->size()>128||
                   field->find_first_not_of("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_:-")!=std::string::npos||
                   !bindings.insert(*field).second)return fail(__LINE__);
            }
            if(!(in>>policy.open>>policy.close>>policy.extended>>policy.break_start>>policy.break_end)||
               policy.open>=policy.close||policy.close>policy.extended||policy.extended>1440||
               policy.break_start>=policy.break_end||policy.break_end>1440)return fail(__LINE__);
            for(auto rate:{&policy.duty,&policy.fatigue,&policy.supply,&policy.base,&policy.trade_weight,
                           &policy.craft_weight,&policy.rest_weight}){
                if(!(in>>*rate)||!std::isfinite(*rate)||*rate<0||*rate>100)return fail(__LINE__);
            }
            in>>std::ws;
            if(!in.eof()){
                const auto pos=in.tellg();std::string extension;
                if(!(in>>extension))return fail(__LINE__);
                if(extension=="SBJOINT1"){
                    auto& joint=s.source_joint;unsigned points;
                    if(!(in>>joint.assistant>>joint.carpenter>>joint.assistant_start>>joint.assistant_end>>joint.carpenter_start>>joint.carpenter_end>>points)||
                       !resident(joint.assistant)||!resident(joint.carpenter)||joint.assistant==joint.carpenter||
                       joint.assistant_start>=joint.assistant_end||joint.assistant_end>1440||joint.carpenter_start>=joint.carpenter_end||joint.carpenter_end>1440||
                       points<2||points>4096)return fail(__LINE__);
                    uint64_t length=0;
                    for(unsigned i=0;i<points;++i){
                        std::array<int32_t,3> q{};if(!point(q))return fail(__LINE__);
                        if(i){const auto a=joint.route.back();const auto d=std::llround(std::hypot(double(q[0])-a[0],double(q[2])-a[2]));if(d<=0||d>400000)return fail(__LINE__);length+=d;}
                        joint.route.push_back(q);
                    }
                    const auto peer=work(joint.carpenter),q=joint.route.back();
                    const auto d=std::hypot(double(q[0])-peer[0],double(q[2])-peer[2]);
                    if(joint.route.front()!=work(joint.assistant)||length>810000||d<1000||d>4000)return fail(__LINE__);
                }else{in.clear();in.seekg(pos);if(!in)return fail(__LINE__);}
            }
        }
    }
    in>>std::ws;
    if(full_region&&!in.eof()){
        // Only the full sampled region accepts this bounded, immutable source
        // water extension. It does not change legacy rectangles or scene rows.
        std::string extension;
        if(!(in>>extension>>n)||extension!="SBRIVER1"||!n||n>20000)return fail(__LINE__);
        s.river_faces.reserve(n);
        for(unsigned i=0;i<n;++i){
            RiverTriangle face{};
            for(auto& point:face.points)for(unsigned k=0;k<3;++k){
                std::int32_t mm;const auto limit=k==1?position_limit:xz;
                if(!(in>>mm)||mm<-limit||mm>limit)return fail(__LINE__);
                point[k]=mm/1000.;
            }
            const auto& a=face.points[0];const auto& b=face.points[1];const auto& c=face.points[2];
            const double det=(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]);
            const double x0=std::min({a[0],b[0],c[0]}),x1=std::max({a[0],b[0],c[0]}),
                         z0=std::min({a[2],b[2],c[2]}),z1=std::max({a[2],b[2],c[2]});
            if(std::abs(det)<1e-8||x1-x0>80||z1-z0>80)return fail(__LINE__);
            s.river_faces.push_back(face);
            for(int x=int(std::floor(x0/river_cell));x<=int(std::floor(x1/river_cell));++x)
                for(int z=int(std::floor(z0/river_cell));z<=int(std::floor(z1/river_cell));++z)
                    s.river_grid[{x,z}].push_back(i);
        }
        in>>std::ws;
        if(!in.eof()){
            // Source vegetation extension follows SBRIVER1, in region scenes.
            if(!(in>>extension>>n)||extension!="SBNATURE1"||!n||n>30000)return fail(__LINE__);
            s.cylinders.reserve(n);
            for(unsigned i=0;i<n;++i){
                Cylinder c{};
                if(!(in>>c.x>>c.z>>c.r>>c.y0>>c.y1)||c.r<=0||c.r>10000||c.y0<-position_limit||c.y1>position_limit||c.y0>=c.y1||
                   std::int64_t(c.x)-c.r<-xz||std::int64_t(c.x)+c.r>xz||std::int64_t(c.z)-c.r<-xz||std::int64_t(c.z)+c.r>xz)return fail(__LINE__);
                s.cylinders.push_back(c);
                for(int x=int(std::floor((c.x-c.r)/1000./cylinder_cell));x<=int(std::floor((c.x+c.r)/1000./cylinder_cell));++x)
                    for(int z=int(std::floor((c.z-c.r)/1000./cylinder_cell));z<=int(std::floor((c.z+c.r)/1000./cylinder_cell));++z)
                        s.cylinder_grid[{x,z}].push_back(i);
            }
            in>>std::ws;
            if(!in.eof()){
                unsigned variants=0,count=0;
                if(!(in>>extension))return fail(__LINE__);
                if(extension=="SBHIGHLAND1"){
                    unsigned meshes=0;if(!(in>>meshes)||!meshes||meshes>1000)return fail(__LINE__);
                    std::uint32_t previous=799999;
                    std::set<std::uint32_t> used;for(const auto& source:s.mesh.sources)used.insert(source.id);
                    for(unsigned k=0;k<meshes;++k){
                        std::uint32_t source;unsigned vertices,triangles;
                        if(!(in>>source>>vertices>>triangles)||source<=previous||source>=1000000||used.count(source)||
                           !vertices||vertices>20000||!triangles||triangles>20000||s.mesh.faces.size()+triangles>100000)return fail(__LINE__);
                        previous=source;std::vector<Point3> points(vertices);
                        for(auto& point:points)for(unsigned a=0;a<3;++a){const double limit=a==1?position_limit/1000.:xz/1000.;
                            if(!(in>>point[a])||!std::isfinite(point[a])||std::abs(point[a])>limit)return fail(__LINE__);
                        }
                        for(unsigned i=0;i<triangles;++i){
                            MeshFace face;face.source=source;face.support=face.traverse=true;
                            for(auto& point:face.points){unsigned j;if(!(in>>j)||j>=vertices)return fail(__LINE__);point=points[j];}
                            s.mesh.faces.push_back(face);
                        }
                    }
                    if(!s.mesh.build()||!(in>>extension))return fail(__LINE__);
                    if(extension=="SBHPRIM1"){
                        unsigned count=0;if(!(in>>count)||!count||count>1000)return fail(__LINE__);
                        std::uint32_t previous=799999;std::set<std::uint32_t> meshIds;for(const auto& source:s.mesh.sources)meshIds.insert(source.id);
                        for(unsigned i=0;i<count;++i){
                            HighlandPrimitive o;unsigned kind;
                            if(!(in>>o.source>>kind>>o.x>>o.z>>o.hx>>o.hz>>o.c>>o.s>>o.bottom>>o.top)||kind>1||o.source<=previous||o.source>=1000000||meshIds.count(o.source))return fail(__LINE__);
                            o.cylinder=kind==1;previous=o.source;
                            const double lim=xz/1000.;for(auto v:{o.x,o.z,o.hx,o.hz,o.c,o.s,o.bottom,o.top})if(!std::isfinite(v))return fail(__LINE__);
                            if(o.hx<=0||o.hz<=0||o.hx>60||o.hz>60||o.bottom>=o.top||o.bottom<-1000||o.top>1000||std::abs(o.c*o.c+o.s*o.s-1)>1e-12||(o.cylinder&&(o.hx!=o.hz||o.c!=1||o.s!=0)))return fail(__LINE__);
                            const double radius=o.cylinder?o.hx:std::hypot(o.hx,o.hz);
                            if(std::abs(o.x)+radius>lim||std::abs(o.z)+radius>lim)return fail(__LINE__);
                            s.highland_primitives.push_back(o);
                        }
                        if(!(in>>extension))return fail(__LINE__);
                    }
                }
                if(extension=="SBWALKBOX1"){
                    unsigned count=0;std::set<std::uint32_t> ids;
                    if(!s.outer_region||!(in>>s.previous_content>>count)||s.previous_content.size()!=64||s.previous_content==s.content||
                       s.previous_content.find_first_not_of("0123456789abcdef")!=std::string::npos||!count||count>2000)return fail(__LINE__);
                    for(const auto& p:s.highland_primitives)ids.insert(p.source);
                    for(const auto& src:s.mesh.sources)ids.insert(src.id);
                    for(unsigned i=0;i<count;++i){
                        HighlandPrimitive p;std::uint32_t mesh=0;p.walking_only=true;
                        if(!(in>>p.source>>mesh>>p.x>>p.z>>p.hx>>p.hz>>p.c>>p.s>>p.bottom>>p.top)||
                           p.source<900000||p.source>=1000000||!ids.insert(p.source).second)return fail(__LINE__);
                        for(double v:{p.x,p.z,p.hx,p.hz,p.c,p.s,p.bottom,p.top})if(!std::isfinite(v))return fail(__LINE__);
                        if(p.hx<=0||p.hz<=0||p.hx>60||p.hz>60||p.bottom>=p.top||p.bottom<-1000||p.top>1000||
                           std::abs(p.c*p.c+p.s*p.s-1)>1e-12||std::abs(p.x)+std::hypot(p.hx,p.hz)>1280||std::abs(p.z)+std::hypot(p.hx,p.hz)>1280)return fail(__LINE__);
                        if(mesh){
                            const auto it=std::find_if(s.mesh.sources.begin(),s.mesh.sources.end(),[&](const auto& a){return a.id==mesh;});
                            if(it==s.mesh.sources.end()||!it->closed||!it->support||it->faces.size()!=12||!s.walking_mesh_sources.insert(mesh).second)return fail(__LINE__);
                            // Validate every registered original face vertex against
                            // the authored box, allowing only mm export quantization.
                            for(auto fi:it->faces)for(const auto& v:s.mesh.faces[fi].points){
                                const double dx=v[0]-p.x,dz=v[2]-p.z;
                                if(std::abs(std::abs(dx*p.c-dz*p.s)-p.hx)>.002||
                                   std::abs(std::abs(dx*p.s+dz*p.c)-p.hz)>.002||
                                   std::min(std::abs(v[1]-p.bottom),std::abs(v[1]-p.top))>.002)return fail(__LINE__);
                            }
                        }else if(p.top-p.bottom>8||p.hz>.5)return fail(__LINE__);
                        s.highland_primitives.push_back(p);
                    }
                    if(!(in>>extension))return fail(__LINE__);
                }
                if(extension!="SBROCK1"||!(in>>variants>>count)||!variants||variants>4||!count||count>10000)return fail(__LINE__);
                std::vector<RockPrototype> prototypes(variants);std::vector<RockInstance> rocks(count);
                for(auto& proto:prototypes){
                    if(!(in>>n)||!n||n>128)return fail(__LINE__);proto.triangles.resize(n);
                    for(auto& tri:proto.triangles)for(auto& point:tri)for(auto& v:point)if(!(in>>v))return fail(__LINE__);
                }
                for(auto& rock:rocks){if(!(in>>rock.source>>rock.variant>>rock.count))return fail(__LINE__);for(auto& v:rock.matrix)if(!(in>>v))return fail(__LINE__);}
                if(!s.mesh.register_rocks(std::move(prototypes),std::move(rocks),xz/1000.))return fail(__LINE__);
                in>>std::ws;
                if(s.outer_region){
                    auto source=std::make_shared<outer_source::Source>();
                    if(!outer_source::read(in,*source))return fail(__LINE__);
                    s.outer=std::move(source);
                }
                if(!integrated&&!in.eof())return fail(__LINE__);
            }
        }
    }
    const auto region_predecessor=s.previous_content;
    if(integrated){
        std::string marker;
        auto& prior=s.region_without_encounter;
        if(!s.outer||!s.economy.enabled()||!(in>>marker>>prior)||marker!="SBWORLD1"||
           prior.size()!=64||prior==s.content||prior==region_predecessor||
           prior.find_first_not_of("0123456789abcdef")!=std::string::npos)return fail(__LINE__);
    }
    if(!in.eof()){
        std::string extension;auto& e=s.encounter;
        if((residents&&!integrated)||!s.bounded||!(in>>extension)||extension!="SBENCOUNTER1"||
           !(in>>std::quoted(e.identity)>>e.x>>e.y>>e.z>>e.minx>>e.minz>>e.maxx>>e.maxz>>
             e.health>>e.speed>>e.range>>e.power>>e.height>>e.opening>>e.contact>>e.duration>>e.cooldown>>
             e.player_power>>e.player_range>>e.player_cost>>e.player_contact>>e.player_duration)||
           e.identity.rfind("serneld:",0)!=0||e.identity.size()>128||
           e.minx<s.terrain.x||e.minz<s.terrain.z||e.maxx>std::int64_t(s.terrain.x)+std::int64_t(s.terrain.nx-1)*s.terrain.cell||
           e.maxz>std::int64_t(s.terrain.z)+std::int64_t(s.terrain.nz-1)*s.terrain.cell||
           e.minx>=e.maxx||e.minz>=e.maxz||e.x<e.minx||e.x>e.maxx||e.z<e.minz||e.z>e.maxz||
           e.y<120||e.y>1000000||e.health<=0||e.health>120000||e.speed<=0||e.speed>6000||
           e.range<=0||e.range>3000||e.power<=0||e.power>12000||e.height<500||e.height>3000||
           e.opening>600||!e.contact||e.duration<=e.contact||e.duration>600||e.cooldown>600||
           e.player_power<=0||e.player_power>12000||e.player_range<=0||e.player_range>3000||
           e.player_cost<=0||e.player_cost>12000||!e.player_contact||e.player_duration<=e.player_contact||e.player_duration>600)return fail(__LINE__);
        // Diagnostic rewards occupy a distinct slot after the content catalog.
        if(s.economy.item_count>=s.economy.max_items)return fail(__LINE__);
        s.economy.reward_owner=encounter_actor;
        s.economy.item_count=s.economy.enabled()?s.economy.item_count+1:encounter_bone_item;
        in>>std::ws;
        if(!in.eof()){
            const auto pos=in.tellg();if(!(in>>extension))return fail(__LINE__);
            if(extension=="SBPOSECONTACT1"||extension=="SBPOSECONTACT2"){in.clear();in.seekg(pos);}
            else{
            unsigned count=0;if(!(in>>count)||extension!="SBROSTER1"||!count||count>15)return fail(__LINE__);
            for(unsigned i=0;i<count;++i){
                EncounterActorDefinition a;
                if(!(in>>std::quoted(a.identity)>>a.x>>a.y>>a.z>>a.health>>a.speed>>a.range>>a.power>>a.height>>a.radius>>a.opening>>a.contact>>a.duration>>a.cooldown)||
                   a.identity.rfind("serneld:",0)!=0||a.identity.size()>128||a.identity==e.identity||
                   a.x<e.minx||a.x>e.maxx||a.z<e.minz||a.z>e.maxz||a.y<120||a.y>1000000||
                   a.health<=0||a.health>120000||a.speed<=0||a.speed>6000||a.range<=0||a.range>3000||a.power<=0||a.power>12000||a.height<500||a.height>3000||a.radius<=0||a.radius>1000||
                   a.opening>600||!a.contact||a.duration<=a.contact||a.duration>600||a.cooldown>600)return fail(__LINE__);
                for(const auto& b:e.others)if(b.identity==a.identity)return fail(__LINE__);
                e.others.push_back(std::move(a));s.economy.additional_reward_owners.push_back(encounter_actor+1+i);
            }
            }
        }
        in>>std::ws;
        if(!in.eof()){
            if(!(in>>extension))return fail(__LINE__);
            if(extension=="SBEQUIP1"){
                if(!(in>>e.equipment)||e.equipment!=training_wand_profile)return fail(__LINE__);
                in>>std::ws;if(!in.eof())return fail(__LINE__);
            }else if(extension=="SBPOSECONTACT1"||extension=="SBPOSECONTACT2"){
                // The opt-in trial is bound to its source clip and distinct
                // immutable scene identity. Historical scenes stay unchanged.
                unsigned count;
                if(!e.others.empty()||e.contact!=9||e.duration!=44||!(in>>count)||count!=23)return fail(__LINE__);
                e.pose_contact.resize(count);
                for(auto& sample:e.pose_contact)for(auto& v:sample)
                    if(!(in>>v)||v<-4000000||v>4000000)return fail(__LINE__);
                if(extension=="SBPOSECONTACT2"){
                    if(!(in>>count)||count!=e.duration+1)return fail(__LINE__);
                    e.pose_root.resize(count);
                    for(auto& sample:e.pose_root)for(auto& v:sample)if(!(in>>v)||v<-1000000||v>1000000)return fail(__LINE__);
                    if(e.pose_root.front()[0]||e.pose_root.front()[1])return fail(__LINE__);
                    for(unsigned i=1;i<count;++i)if(std::hypot(double(e.pose_root[i][0]-e.pose_root[i-1][0]),double(e.pose_root[i][1]-e.pose_root[i-1][1]))>100000)return fail(__LINE__);
                    in>>std::ws;
                    if(!in.eof()){
                        if(!(in>>extension>>s.previous_content>>count)||extension!="SBPOSESUPPORT1"||count!=e.duration+1||s.previous_content.size()!=64||s.previous_content==s.content||s.previous_content.find_first_not_of("0123456789abcdef")!=std::string::npos)return fail(__LINE__);
                        e.pose_support.resize(count);
                        for(unsigned i=0;i<count;++i){
                            for(auto& v:e.pose_support[i])if(!(in>>v)||v<-4000000||v>4000000)return fail(__LINE__);
                            if(!i){for(auto v:e.pose_support[i])if(v)return fail(__LINE__);}
                            else if(e.pose_support[i][6]<=0||e.pose_support[i][6]>4000000)return fail(__LINE__);
                        }
                        in>>std::ws;
                        if(!in.eof()){
                            if(!(in>>extension)||(extension!="SBPOSELIVE1"&&extension!="SBPOSELIVE2"))return fail(__LINE__);
                            if(extension=="SBPOSELIVE2"){
                                if(!(in>>s.live_pose_legacy>>s.live_pose_previous))return fail(__LINE__);
                                const auto valid_identity=[&](const std::string& id){return id.size()==64&&id!=s.content&&id!=s.previous_content&&id.find_first_not_of("0123456789abcdef")==std::string::npos;};
                                if(!valid_identity(s.live_pose_legacy)||!valid_identity(s.live_pose_previous)||s.live_pose_legacy==s.live_pose_previous)return fail(__LINE__);
                            }
                            if(!(in>>count)||!count||count>128)return fail(__LINE__);
                            e.live_pose_parts.resize(count);
                            for(auto& part:e.live_pose_parts){
                                if(!(in>>part.joint)||part.joint>=encounter_joints)return fail(__LINE__);
                                for(auto& v:part.local)if(!(in>>v)||!std::isfinite(v)||std::abs(v)>10)return fail(__LINE__);
                                if(std::abs(part.local[3])+std::abs(part.local[7])+std::abs(part.local[11])>1e-8||std::abs(part.local[15]-1)>1e-8)return fail(__LINE__);
                            }
                            in>>std::ws;const auto model_pos=in.tellg();std::string model_tag;
                            if(!(in>>model_tag))return fail(__LINE__);
                            if(model_tag=="SBPOSEGEAR1"){
                                DurableWeapon baseline;
                                if(extension!="SBPOSELIVE2"||!(in>>s.live_pose_fixture_weapon)||
                                   !source_training_baseline(s.live_pose_fixture_weapon,baseline))return fail(__LINE__);
                                // Equipment changes the initial canonical state. Never
                                // import an unarmed predecessor into this isolated trial.
                                s.previous_content.clear();s.live_pose_legacy.clear();s.live_pose_previous.clear();
                            }else{in.clear();in.seekg(model_pos);if(!in)return fail(__LINE__);}
                            auto model=std::make_shared<EncounterPoseModel>();if(!read_encounter_pose_model(in,*model))return fail(__LINE__);
                            e.live_pose_model=std::move(model);
                        }
                    }
                }
            }else return fail(__LINE__);
        }
    }
    in>>std::ws;if(!in.eof()) return fail(__LINE__);
    if(s.outer_region&&(!s.outer||s.water.size()!=1||s.water[0].minx!=-playable||s.water[0].minz!=-playable||s.water[0].maxx!=playable||s.water[0].maxz!=playable||s.water[0].surface!=0))return fail(__LINE__);
    if(integrated){
        // Never accept a pose-only checkpoint as a region save.
        if(!s.encounter.live_pose_model||!s.live_pose_fixture_weapon.empty()||!s.encounter.others.empty())return fail(__LINE__);
        s.previous_content=region_predecessor;
        s.live_pose_legacy.clear();s.live_pose_previous.clear();
    }
    out=std::move(s);return true;
}
bool validate_glb(std::istream& in,std::uint32_t expected) {
    auto u32=[&](std::uint32_t& v) {
        unsigned char b[4]; if(!in.read(reinterpret_cast<char*>(b),4)) return false;
        v=std::uint32_t(b[0])|(std::uint32_t(b[1])<<8)|(std::uint32_t(b[2])<<16)|(std::uint32_t(b[3])<<24);return true;
    };
    std::uint32_t magic,version,size;
    if(!u32(magic)||!u32(version)||!u32(size)||magic!=0x46546c67||version!=2||size!=expected||size<20) return false;
    std::uint32_t used=12; bool json=false,bin=false; std::array<char,4096> buf{};
    while(used<size) {
        std::uint32_t n,type;
        if(size-used<8||!u32(n)||!u32(type)||n%4||n>size-used-8) return false;
        if(!json) {if(type!=0x4e4f534a||!n)return false;json=true;}
        else if(type==0x004e4942) {if(bin)return false;bin=true;}
        for(auto left=n;left;) {auto take=std::min<std::uint32_t>(left,buf.size());if(!in.read(buf.data(),take))return false;left-=take;}
        used+=8+n;
    }
    return json&&bin&&in.peek()==std::char_traits<char>::eof();
}
}

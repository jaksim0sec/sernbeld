#include "game/world/resident_schedule.hpp"
#include "game/world/surfaces.hpp"
#include <algorithm>
#include <cmath>
namespace sb {
ResidentView resident_at(const Scene& s,const TownTarget& t,std::uint64_t tick){
    ResidentView view{t.x/1000.,t.y/1000.,t.z/1000.};
    auto it=std::find_if(s.schedules.begin(),s.schedules.end(),[&](const auto& r){return r.id==t.id;});
    if(it==s.schedules.end())return view;
    constexpr std::uint64_t day=1440*60;
    const auto now=(tick%day+480*60)%day;
    auto event=it->events.begin();
    for(auto i=event;i!=it->events.end()&&i->minute*60<=now;++i)event=i;
    const auto elapsed=now-event->minute*60;
    // Integer travel progress in mm; 2.25 m per real second.
    const std::uint64_t progress=elapsed*2250/60;
    auto position=[&](const auto& p){view.x=p[0]/1000.;view.y=p[1]/1000.;view.z=p[2]/1000.;};
    if(progress>=event->distance.back()){
        position(event->route.back());view.mode=event->mode;view.visible=event->mode!=0;return view;
    }
    auto k=std::upper_bound(event->distance.begin(),event->distance.end(),progress)-event->distance.begin();
    const auto& a=event->route[k-1];const auto& b=event->route[k];
    const double distance=event->distance[k]-event->distance[k-1],u=double(progress-event->distance[k-1])/distance;
    view.x=(a[0]+(b[0]-a[0])*u)/1000.;view.z=(a[2]+(b[2]-a[2])*u)/1000.;
    // Use the current actual terrain triangle, not a straight y ramp over
    // a sequence of terrain cells. Logical route remains shared.
    view.y=terrain_at(s,view.x,view.z).height;
    view.vx=(b[0]-a[0])*2.25/distance;view.vz=(b[2]-a[2])*2.25/distance;
    view.mode=3;view.visible=true;return view;
}
}

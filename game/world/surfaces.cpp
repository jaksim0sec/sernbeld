#include "game/world/surfaces.hpp"
#include <cmath>
namespace sb {
SurfaceSample terrain_at(const Scene& s,double x,double z){
    for(auto it=s.patches.rbegin();it!=s.patches.rend();++it){
        const auto& p=*it;
        if(x<p.minx/1000.||x>=p.maxx/1000.||z<p.minz/1000.||z>=p.maxz/1000.)continue;
        const auto a=(p.axis?p.minz:p.minx)/1000.,b=(p.axis?p.maxz:p.maxx)/1000.;
        const auto g=(p.h1-p.h0)/1000./(b-a);
        return {p.h0/1000.+((p.axis?z:x)-a)*g,p.axis?0:g,p.axis?g:0};
    }
    const auto& t=s.terrain;
    if(t.nx<2||t.nz<2||t.heights.size()!=std::size_t(t.nx)*t.nz||t.cell<=0)return {};
    const double cell=t.cell/1000.,gx=(x-t.x/1000.)/cell,gz=(z-t.z/1000.)/cell;
    if(gx<0||gz<0||gx>=t.nx-1||gz>=t.nz-1)return {};
    const auto i=static_cast<std::uint32_t>(gx),j=static_cast<std::uint32_t>(gz),k=j*t.nx+i;
    const double u=gx-i,v=gz-j,a=t.heights[k]/1000.,b=t.heights[k+1]/1000.,c=t.heights[k+t.nx]/1000.,d=t.heights[k+t.nx+1]/1000.;
    if(u+v<=1)return {a+(b-a)*u+(c-a)*v,(b-a)/cell,(c-a)/cell};
    return {d+(c-d)*(1-u)+(b-d)*(1-v),(d-c)/cell,(d-b)/cell};
}
std::optional<WaterSample> water_at(const Scene& s,double x,double z){
    const auto bottom=terrain_at(s,x,z).height;std::optional<WaterSample> out;
    for(auto& w:s.water)if(x>=w.minx/1000.&&x<w.maxx/1000.&&z>=w.minz/1000.&&z<w.maxz/1000.&&w.surface/1000.>bottom){
        const double surface=w.surface/1000.;
        if(!out||surface>out->surface)out=WaterSample{surface,bottom};
    }
    return out;
}
}

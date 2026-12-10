#include "game/world/surfaces.hpp"
#include "game/world/outer_source.hpp"
#include <cmath>
namespace sb {
namespace {
SurfaceSample grid_terrain(const Scene& s,double x,double z){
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
bool uses_outer(const Scene& s,double x,double z){
    return bool(s.outer)&&std::isfinite(x)&&std::isfinite(z)&&(x< -1280||x>=1280||z< -1280||z>=1280);
}
}
double terrain_height(const Scene& s,double x,double z){
    return uses_outer(s,x,z)?s.outer->height(x,z):grid_terrain(s,x,z).height;
}
SurfaceSample terrain_at(const Scene& s,double x,double z){
    if(!uses_outer(s,x,z))return grid_terrain(s,x,z);
    // Outside the registered triangles the original Player uses +/- .04m
    // finite differences against the procedural height (including seams).
    constexpr double e=.04;
    return {s.outer->height(x,z),(terrain_height(s,x+e,z)-terrain_height(s,x-e,z))/(2*e),(terrain_height(s,x,z+e)-terrain_height(s,x,z-e))/(2*e)};
}
std::optional<WaterSample> water_at(const Scene& s,double x,double z){
    const auto bottom=terrain_height(s,x,z);std::optional<WaterSample> out;
    for(auto& w:s.water)if(x>=w.minx/1000.&&(x<w.maxx/1000.||(s.outer_region&&x==w.maxx/1000.))&&z>=w.minz/1000.&&(z<w.maxz/1000.||(s.outer_region&&z==w.maxz/1000.))&&w.surface/1000.>bottom){
        const double surface=w.surface/1000.;
        if(!out||surface>out->surface)out=WaterSample{surface,bottom};
    }
    if(!s.river_faces.empty()&&std::isfinite(x)&&std::isfinite(z)&&
       std::abs(x)<=s.horizontal_limit_mm()/1000.&&std::abs(z)<=s.horizontal_limit_mm()/1000.){
        const auto it=s.river_grid.find({int(std::floor(x/river_cell)),int(std::floor(z/river_cell))});
        if(it!=s.river_grid.end())for(auto id:it->second){
            const auto& t=s.river_faces[id].points;const auto& a=t[0];const auto& b=t[1];const auto& c=t[2];
            const double bx=b[0]-a[0],bz=b[2]-a[2],cx=c[0]-a[0],cz=c[2]-a[2],dx=x-a[0],dz=z-a[2];
            const double inv=1./(bx*cz-bz*cx),u=(dx*cz-dz*cx)*inv,v=(bx*dz-bz*dx)*inv;
            if(u>=-1e-7&&v>=-1e-7&&u+v<=1+1e-7){
                const double surface=a[1]+u*(b[1]-a[1])+v*(c[1]-a[1]);
                // Original source sea level = 0; only positive river
                // surfaces above the registered terrain are water.
                if(surface>0&&surface>bottom&&(!out||surface>out->surface))out=WaterSample{surface,bottom};
            }
        }
    }
    return out;
}
}

#pragma once
#include "game/world/fixture.hpp"
#include "game/contracts/authority.hpp"
namespace sb {
// Existing Player ground/water subset; mantle, full mesh and rig pending.
// Micrometres and micrometres/sec at the committed boundary; collision uses
// double precision metres. Stamina units are 1/120, delay is integral ticks.
struct Mantle {
    // Immutable box index, or high-bit tagged mesh feature (1-based); zero means no action.
    std::uint32_t source=0,elapsed=0;
    std::int64_t x=0,y=0,z=0,ax=0,az=0,tx=0,ty=0,tz=0;
};
struct Climb {
    // One immutable primitive face; actual root path and four hold locations
    // are derived from its geometry, not an unconstrained vertical velocity.
    std::uint32_t source=0,face=0,elapsed=0,ticks=0,lead=0,boost=0;
    std::int64_t x=0,y=0,z=0,tx=0,ty=0,tz=0;
};
struct Locomotion {
    std::int64_t x=0,y=0,z=6000000,vx=0,vy=0,vz=0;
    std::int32_t stamina=12000,wait=0;
    bool ground=true,exhausted=false,swimming=false,sliding=false;
    Mantle mantle;
    Climb climb;
    std::uint32_t grab=0;
    std::int32_t climb_drain=0;
};
struct TraversalContact {Point3 point{},normal{};double weight=0;};
struct TraversalFrame {int mode=0;double phase=0,nx=0,nz=0,from_y=0,to_y=0;std::array<TraversalContact,4> contacts{};};
TraversalFrame traversal_frame(const Scene&,const Locomotion&);
constexpr std::int64_t micro=1000000;
// Forced horizontal speed is an internal committed action, never host input.
void advance_locomotion(const Scene&,Locomotion&,Move,double forced_speed=-1);
// Swept positional displacement, independent of ordinary velocity.
void displace_combat(const Scene&,Locomotion&,double dx,double dz);
bool valid_locomotion(const Locomotion&,bool active_dodge=false);
bool valid_climb(const Scene&,const Locomotion&);
bool valid_mantle(const Scene&,const Locomotion&);
std::int32_t millimetres(std::int64_t);
}

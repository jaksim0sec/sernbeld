#pragma once
#include "game/world/fixture.hpp"
#include "game/contracts/authority.hpp"
namespace sb {
// Existing Player ground/water subset; mantle, full mesh and rig pending.
// Micrometres and micrometres/sec at the committed boundary; collision uses
// double precision metres. Stamina units are 1/120, delay is integral ticks.
struct Locomotion {
    std::int64_t x=0,y=0,z=6000000,vx=0,vy=0,vz=0;
    std::int32_t stamina=12000,wait=0;
    bool ground=true,exhausted=false,swimming=false;
};
constexpr std::int64_t micro=1000000;
void advance_locomotion(const Scene&,Locomotion&,Move);
bool valid_locomotion(const Locomotion&);
std::int32_t millimetres(std::int64_t);
}

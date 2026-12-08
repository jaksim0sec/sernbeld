#pragma once
#include "game/world/fixture.hpp"
namespace sb {
// Original clock: one in-game minute per real second; start at 08:00.
// Analytic state derived from committed simulation tick and immutable
// route data. Rendering residency never affects time or movement.
struct ResidentView {double x=0,y=0,z=0,vx=0,vz=0;std::uint32_t mode=1;bool visible=true;};
ResidentView resident_at(const Scene&,const TownTarget&,std::uint64_t tick);
}

#pragma once
#include "game/world/locomotion.hpp"
namespace sb {
// One way over the ground for every body. The player's own movement solver
// already owns walking, steps, falling, sliding, mantling, climbing and
// swimming together with where hands and feet go. A walker lends that solver
// to anybody else: whoever steers it, resident, opponent or battle, only says
// where it wants to go and how fast. The ground decides which action it takes.
struct Build {
    double mantle=1.6; // highest ledge it pulls itself onto; 0 stays on foot
    double climb=0;    // climbs a face when its goal is at least this much higher; 0 never
};
struct Intent {double x=0,z=0,speed=0,rise=0;}; // direction, metres/second, height of the goal above it
enum class Way:int {walk,mantle,climb,swim,slide,air};
struct Walker {Locomotion body;Build build;};
Way way(const Walker&);
void place(Walker&,double x,double y,double z);
void walk(const Scene&,Walker&,Intent,std::uint64_t tick);
// Displacement that is not its own: a blow, a lunge. Edges are fallen from.
void shove(const Scene&,Walker&,double dx,double dz,std::uint64_t tick);
// Loses its hold.
void release(Walker&);
}

#pragma once
// The ground of one fight as steering sees it. The host surveys the real scene
// once; nobody asks the scene again to choose a way. Free of any world format.
#include "game/action/vec.hpp"
#include <cstdint>
#include <vector>
namespace sb::action {
enum class Pass:std::uint8_t {shut,walk,ledge}; // between neighbours: nothing, a walk, a drop or a pull-up
struct Field {
 double x0=0,z0=0,cell=1;
 int nx=0,nz=0;
 std::vector<float> top;            // height by cell centre
 std::vector<std::uint8_t> open,east,south; // standing room; links towards +x and +z
 bool covers(Vec)const;
 double height(Vec)const;           // smooth between cells that connect
 double grade(Vec at,Vec along)const; // rise per metre straight ahead
 int cellAt(Vec)const;
 Vec centre(int)const;
 Pass link(int from,int side)const; // sides 0 +x, 1 -x, 2 +z, 3 -z
 // Straight line on foot, without a ledge or anything closed on it.
 bool clear(Vec from,Vec to)const;
 // One small step: may a body that pulls itself up this far take it?
 bool passes(Vec from,Vec to,double mantle)const;
 // The nearest point that is still known.
 Vec inside(Vec)const;
 // Next point towards a goal for a body that manages this ledge: the goal
 // itself in the open, a corner on the way round, or the far side of a ledge.
 // False when there is no way at all.
 bool route(Vec from,Vec to,double mantle,Vec& next)const;
};
}

#pragma once
#include "game/character/rig.hpp"
namespace sb {
struct LimbSolution {Quat upper{0,0,0,1},lower{0,0,0,1};double error=0;bool valid=false;};
// Two rotations in the input coordinate frame, first upper then lower.
// The solver clamps reach, preserves bone length and uses an explicit pole.
LimbSolution solve_limb(Vec3 root,Vec3 middle,Vec3 end,Vec3 target,Vec3 pole,double weight);
}

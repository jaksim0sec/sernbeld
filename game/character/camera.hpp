#pragma once
#include "game/world/fixture.hpp"
#include "game/world/locomotion.hpp"
namespace sb {
// Presentation-only state. Never serialized or used for game-rule decisions.
struct CameraView {Point3 eye{},target{};double boom=0,aim_y=0;bool fallback=false,initialized=false;};
double camera_ray(const Scene&,Point3 origin,Point3 direction,double length);
CameraView third_person_camera(const Scene&,const Locomotion&,CameraView previous,double yaw,double pitch,double aspect,double dt,bool reset);
}
